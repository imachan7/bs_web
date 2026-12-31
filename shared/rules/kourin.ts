// 《煌臨》（kind:"kourin"）の共通判定（docs/design/KOURIN.md §4）。
// サーバー（logic/keywords/kourin.ts）・画面（handUsageOptions）・AI が同じ関数を通る。
// 5つの軸（条件・[ソウルコア]・重ねる先・いつ・どこから）は互いに独立で、
// その回の重ね方（KourinMode）を引数で受けて判定する。省略時の既定は作らない。
import { flashUseDenial } from "./flashUse"
import type {
    CardInstance,
    Color,
    EffectDef,
    KourinExtraOriginPick,
    KourinMode,
    KourinOnto,
    PlayerId,
    ResolvedTargetFilter,
    TargetFilter,
} from "../../server/src/type"
import type { Board } from "../board"
import { noteCoverage } from "../coverage"
import { card } from "../cardDb"
import { isAttacking } from "./battleSides"
import { checkHandFlashTimingError, checkMainTimingError } from "../magicTiming"
import { handCardBanned, lifeLossAllowed, soulCoreToTrashBlocked, timedPlayerRules, trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "./constraints"
import { tegamotoCardsBanned } from "./tegamotoBan"
import { tegamotoGrantedAllows } from "./tegamotoUseGrant"
import { coreIntakeRefused } from "./coreIntake"
import { grandwalkerTakeableCores } from "./grandwalker"
import { coreRemovalAllowed } from "./coreGate"
import { handIgnoresBan } from "./handImmunity"
import { judgeKourinSoul, kourinSoulPlace, kourinSoulTreatment } from "./kourinSoul"
import { entryActive } from "./effectStop"
import { matchesPick } from "./cardPick"
import { instKind, battlers, cardHasColor, currentLevel, effectSources, instBaseCost, instColors, isTrashCardProtected } from "./level"
import { boardResistanceAgainst } from "./resistance"
import { globalConstraintsOf, isCantSummonOrKourinSuppressed, printedSummonConditionMet } from "./summonGate"
import { cardNameContains, matchesCostFilter, matchesTarget, trashCardNameMatches } from "./targetFilter"
import { isWaiting } from "./waiting"

export type KourinEffect = Extract<EffectDef, { kind: "kourin" }>

export interface KourinCheckOk {
    effect: KourinEffect
    candidates: CardInstance[]
    // [ソウルコア]の動かす先（judgeKourinSoul の結果。動かさない扱いは null）
    soulMoveTo: "trash" | "removed" | "life" | "spirit" | null
}

// 重ねるカードが、重ねられる側の許可・制限の filter に合うか。
// filter はカード静的な絞り込み（色・系統・コスト・名前等）を TargetFilter で書く。
// 場の個体ではないので、BP・Lv・疲労等の個体の軸はここでは読まない
function kourinCardMatches(kourinCardId: string, filter: TargetFilter): boolean {
    const c = card(kourinCardId)
    if (filter.color !== undefined) {
        const colors = [filter.color].flat()
        if (!colors.some((col) => cardHasColor(c, col))) return false
    }
    if (filter.family !== undefined) {
        const families = [filter.family].flat()
        if (!families.some((f) => c.family.includes(f))) return false
    }
    if (filter.cost !== undefined && !matchesCostFilter(c.cost, filter.cost)) return false
    if (filter.nameContains !== undefined) {
        const needles = [filter.nameContains].flat()
        if (!needles.some((n) => c.name.includes(n))) return false
    }
    if (filter.nameIs !== undefined && c.name !== filter.nameIs) return false
    return true
}

// 重ねられる側の個体が持つ許可・制限（kind:"kourinOntoGrant"）のうち、
// 現在Lvで有効なものを返す。効果が止められている個体では働かない
function ontoGrantsOf(board: Board, pid: PlayerId, target: CardInstance): Extract<EffectDef, { kind: "kourinOntoGrant" }>[] {
    const level = currentLevel(target).level
    return card(target.cardId).effects.filter(
        (e): e is Extract<EffectDef, { kind: "kourinOntoGrant" }> =>
            e.kind === "kourinOntoGrant" && entryActive(board, pid, target, e, level),
    )
}

function phaseTurnMatches(
    board: Board,
    pid: PlayerId,
    phaseTurn: { phase: string; turn: "own" | "opponent" | "both" },
): boolean {
    if (phaseTurn.phase !== "any" && board.phase !== phaseTurn.phase) return false
    if (phaseTurn.turn === "own" && board.turnPlayer !== pid) return false
    if (phaseTurn.turn === "opponent" && board.turnPlayer === pid) return false
    return true
}

// 重ねられる側の許可（onto:"self"）が、いまのステップ・コア数・重ねるカードで使えるか。
// BS43-085「Lv2『お互いのアタックステップ』コア1個以上のこのネクサスに系統：「武装」を」
// の3軸（phaseTurn / minCores / filter）をここで全部見る（#2007 u08）
function selfGrantApplicable(
    board: Board,
    pid: PlayerId,
    target: CardInstance,
    grant: Extract<EffectDef, { kind: "kourinOntoGrant" }>["grant"],
    kourinCardId: string,
): boolean {
    if (grant.onto !== "self") return false
    if (!kourinCardMatches(kourinCardId, grant.filter)) return false
    if (grant.phaseTurn !== "any" && !phaseTurnMatches(board, pid, grant.phaseTurn)) return false
    if (target.cores < grant.minCores) return false
    return true
}

// 重ねるカード側の許可（このカードは filter に合う自分のネクサスにも重ねられる）
function kourinCardNexusGrant(kourinCardId: string): TargetFilter | null {
    for (const e of card(kourinCardId).effects) {
        if (e.kind === "kourinOntoGrant" && e.grant.onto === "nexus") return e.grant.filter
    }
    return null
}

// F0911-2（CB09-006・010）：自分のスピリットすべてが filter に合うカードの煌臨元になるとき、
// [ソウルコア]のかわりにそのスピリットの通常のコア1個をトラッシュに置ける効果の一覧
export function ownAllNormalCorePayGrants(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
): (Extract<EffectDef, { kind: "kourinOntoGrant" }> & { grant: { onto: "ownAllNormalCorePay" } })[] {
    const hits: (Extract<EffectDef, { kind: "kourinOntoGrant" }> & { grant: { onto: "ownAllNormalCorePay" } })[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "kourinOntoGrant" || e.grant.onto !== "ownAllNormalCorePay") continue
            if (!entryActive(board, pid, source, e, level)) continue
            if (e.grant.phaseTurn !== "any" && !phaseTurnMatches(board, pid, e.grant.phaseTurn)) continue
            if (!kourinCardMatches(kourinCardId, e.grant.filter)) continue
            hits.push(e as Extract<EffectDef, { kind: "kourinOntoGrant" }> & { grant: { onto: "ownAllNormalCorePay" } })
        }
    }
    return hits
}

export function hasOwnAllNormalCorePay(board: Board, pid: PlayerId, kourinCardId: string): boolean {
    return ownAllNormalCorePayGrants(board, pid, kourinCardId).length > 0
}

// F0911-2：そのスピリットから通常のコア1個をトラッシュに置けるか（[ソウルコア]だけのスピリットは不可）
function targetHasRemovableNormalCore(board: Board, pid: PlayerId, target: CardInstance): boolean {
    if (instKind(target) !== "spirit") return false
    const soul = board.players[pid].soulCore
    const soulOnTarget = soul?.zone === "instance" && soul.instanceId === target.instanceId ? 1 : 0
    if (target.cores - soulOnTarget < 1) return false
    return (
        coreRemovalAllowed(board, {
            ownerPid: pid,
            target,
            amount: 1,
            cause: "cost",
            actorPid: pid,
            soulMode: "normalOnly",
        }) >= 1
    )
}

// F0911-7（CB09-030）：下に重ねる追加煌臨元カードの候補キー
export function kourinExtraOriginKey(pick: KourinExtraOriginPick): string {
    return pick.zone === "field" ? `field:${pick.instanceId}` : `${pick.zone}:${pick.index}`
}

// F0911-7：1枠に対する候補一覧（重ねる先・重ねるこのカード・使用済みキーを除く）
function kourinExtraOriginCandidatesForSlot(
    board: Board,
    pid: PlayerId,
    zones: ("field" | "trash" | "hand" | "tegamoto")[],
    slot: { nameContains: string },
    excludeCard: { from: KourinMode["from"]; cardId: string },
    targetInstanceId: string,
    usedKeys: ReadonlySet<string>,
): KourinExtraOriginPick[] {
    const player = board.players[pid]
    const out: KourinExtraOriginPick[] = []
    for (const z of zones) {
        if (z === "field") {
            const pools: { kind: "spirit" | "ultimate" | "nexus" | "magic"; list: CardInstance[] }[] = [
                { kind: "spirit", list: player.field.spirits },
                { kind: "ultimate", list: player.field.ultimates },
                { kind: "nexus", list: player.field.nexuses },
                { kind: "magic", list: player.field.magics ?? [] },
            ]
            for (const pool of pools) {
                for (const inst of pool.list) {
                    if (inst.instanceId === targetInstanceId) continue
                    if (isWaiting(inst) || inst.bunshinOf !== undefined) continue
                    if (!cardNameContains(inst, slot.nameContains)) continue
                    const pick: KourinExtraOriginPick = { zone: "field", fieldKind: pool.kind, instanceId: inst.instanceId, cardId: inst.cardId }
                    if (usedKeys.has(kourinExtraOriginKey(pick))) continue
                    out.push(pick)
                }
            }
        } else {
            const list = z === "hand" ? (player.hand ?? []) : z === "tegamoto" ? player.tegamoto : player.trashCards
            let skippedSelf = false
            for (let i = 0; i < list.length; i++) {
                const cid = list[i]!
                if (!skippedSelf && excludeCard.from === z && cid === excludeCard.cardId) {
                    skippedSelf = true
                    continue
                }
                if (z === "trash" && isTrashCardProtected(cid, board, pid, pid, excludeCard.cardId)) continue
                const named =
                    matchesPick(cid, { nameIncludes: slot.nameContains }, undefined, undefined, board, pid) ||
                    (z === "trash" && trashCardNameMatches(cid, slot.nameContains, board))
                if (!named) continue
                const pick: KourinExtraOriginPick = { zone: z, index: i, cardId: cid }
                if (usedKeys.has(kourinExtraOriginKey(pick))) continue
                out.push(pick)
            }
        }
    }
    return out
}

// F0911-7：slotIndex 以降の全枠を重複なく埋められるか（1枚で両方を兼ねない）
function canFillExtraOrigins(
    board: Board,
    pid: PlayerId,
    extraOrigins: NonNullable<KourinEffect["extraOrigins"]>,
    excludeCard: { from: KourinMode["from"]; cardId: string },
    targetInstanceId: string,
    slotIndex = 0,
    usedKeys: Set<string> = new Set(),
): boolean {
    if (slotIndex >= extraOrigins.slots.length) return true
    const cands = kourinExtraOriginCandidatesForSlot(
        board, pid, extraOrigins.zones, extraOrigins.slots[slotIndex]!, excludeCard, targetInstanceId, usedKeys,
    )
    for (const c of cands) {
        const k = kourinExtraOriginKey(c)
        usedKeys.add(k)
        const ok = canFillExtraOrigins(board, pid, extraOrigins, excludeCard, targetInstanceId, slotIndex + 1, usedKeys)
        usedKeys.delete(k)
        if (ok) return true
    }
    return false
}

// F0911-7：現在の枠で選んだあとも残りの枠を埋められる候補だけを返す
export function kourinExtraOriginViableCandidates(
    board: Board,
    pid: PlayerId,
    extraOrigins: NonNullable<KourinEffect["extraOrigins"]>,
    excludeCard: { from: KourinMode["from"]; cardId: string },
    targetInstanceId: string,
    slotIndex: number,
    picked: KourinExtraOriginPick[],
): KourinExtraOriginPick[] {
    const usedKeys = new Set(picked.map(kourinExtraOriginKey))
    const cands = kourinExtraOriginCandidatesForSlot(
        board, pid, extraOrigins.zones, extraOrigins.slots[slotIndex]!, excludeCard, targetInstanceId, usedKeys,
    )
    return cands.filter((c) => {
        const k = kourinExtraOriginKey(c)
        usedKeys.add(k)
        const ok = canFillExtraOrigins(board, pid, extraOrigins, excludeCard, targetInstanceId, slotIndex + 1, usedKeys)
        usedKeys.delete(k)
        return ok
    })
}

// F0911-29（CB11-X01・X02）＋ SD41-007-2：soulWhen の条件（領域・ライフ・重ね先）を満たすか
export function soulWhenApplicable(
    board: Board,
    pid: PlayerId,
    effect: KourinEffect,
    mode: KourinMode,
    target: CardInstance,
): boolean {
    const sw = effect.soulWhen
    if (sw === undefined) return false
    if (mode.soul !== "asPrinted" && mode.soul !== sw.soul) return false
    if (sw.from !== undefined && mode.from !== sw.from) return false
    if (sw.ownLifeAtMost !== undefined && board.players[pid].life > sw.ownLifeAtMost) return false
    return matchesTarget(board, pid, target, sw.onto)
}

// 重ねるカード側の許可（このカードは自分のフィールドのマジックカードにも重ねられる。F3435-11・BSC34-X05）
export function kourinCardFieldMagicGrant(
    kourinCardId: string,
): (Extract<EffectDef, { kind: "kourinOntoGrant" }> & { grant: { onto: "fieldMagic"; requireReserveCore: true } }) | null {
    for (const e of card(kourinCardId).effects) {
        if (e.kind === "kourinOntoGrant" && e.grant.onto === "fieldMagic") {
            return e as Extract<EffectDef, { kind: "kourinOntoGrant" }> & { grant: { onto: "fieldMagic"; requireReserveCore: true } }
        }
    }
    return null
}

// F4：この個体を重ねる先にするとき、持ち主が選べるコスト扱いの一覧（本来のコストは含めない）。
// target:"self" は重ねる先自身の効果、target:"ownAll" は自分の場の発生源（ネクサス等）から
// 自分のスピリットすべてへの効果（BS43-087）。ステップ・「アタックしている間」・
// 重ねるカードの絞り込みを全部満たすものだけ。選んだコストはその《煌臨》の条件判定の間だけ効く（Q6361）
export function kourinTargetCostOptions(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    target: CardInstance,
): { cost: number; effect: Extract<EffectDef, { kind: "kourinTargetCostAs" }> }[] {
    const hits: Extract<EffectDef, { kind: "kourinTargetCostAs" }>[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "kourinTargetCostAs") continue
            if (!entryActive(board, pid, source, e, level)) continue
            if (e.costAs.target === "self" && source.instanceId !== target.instanceId) continue
            if (e.costAs.target === "ownAll" && (instKind(target) !== "spirit" || !matchesTarget(board, pid, target, e.costAs.targetFilter as unknown as ResolvedTargetFilter))) continue
            if (e.costAs.phaseTurn !== null && !phaseTurnMatches(board, pid, e.costAs.phaseTurn)) continue
            if (e.costAs.whileAttacking && !isAttacking(board, source.instanceId)) continue
            if (!kourinCardMatches(kourinCardId, e.costAs.kourinCardFilter)) continue
            hits.push(e)
        }
    }
    // 「+N する」は発生源の数だけ重なり、「Nにできる」を選んだ値にも足す（087 が2枚なら+4、007 と 087 なら 6+2）
    const add = hits.reduce((n, e) => n + ("add" in e.costAs.cost ? e.costAs.cost.add : 0), 0)
    const options = hits.map((e) => ({ cost: ("set" in e.costAs.cost ? e.costAs.cost.set : instBaseCost(target)) + add, effect: e }))
    return options
}

// 条件（filter）の判定。F4 のコスト扱いを選んだ場合は、そのコストで置き換えて見る
// （併記ではない。本来のコスト・合体ブレイヴぶんは残らない）。
// 持ち主が選ぶ形なので、本来のコストか選べるコスト扱いのどれかで条件を満たせば重ねられる
function exactColorsMatch(a: readonly Color[], b: readonly Color[]): boolean {
    const sa = new Set(a)
    const sb = new Set(b)
    if (sa.size !== sb.size) return false
    for (const c of sa) if (!sb.has(c)) return false
    return true
}

// 印刷の重ねる先の種類（onto）に、対象の種類が入るか。spiritOrUltimate はスピリットとアルティメットの両方（BSC34-X02-1）
function ontoAccepts(onto: KourinOnto, targetType: string): boolean {
    if (onto === "spiritOrUltimate") return targetType === "spirit" || targetType === "ultimate"
    return targetType === onto
}

function matchesKourinCondition(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    target: CardInstance,
    filter: TargetFilter,
    // 重ねる先の種類は onto が正で filter.kinds は書かない（§4.5）。
    // 許可で広がった先（ネクサス・ブレイヴ）では実際の重ね先の種類で補う（§7.3）
    targetKind: "spirit" | "ultimate",
    ignoreBraveCost = false,
): boolean {
    const baseFilter: TargetFilter =
        ignoreBraveCost && targetKind === "spirit" && card(target.cardId).type !== "brave" && filter.cost !== undefined
            ? (() => {
                  const { cost, ...rest } = filter
                  return { ...rest, costIgnoringBraves: cost }
              })()
            : filter
    const withKinds: TargetFilter = baseFilter.kinds === undefined ? { ...baseFilter, kinds: [targetKind] } : baseFilter
    if (matchesTarget(board, pid, target, withKinds as unknown as ResolvedTargetFilter)) return true
    if (filter.cost === undefined) return false
    const options = kourinTargetCostOptions(board, pid, kourinCardId, target)
    if (options.length === 0) return false
    // コスト以外の軸は本来の姿で見る。cost 軸だけ外して判定し、コストは選んだ値で見る
    const { cost: _cost, ...rest } = withKinds
    if (!matchesTarget(board, pid, target, rest as unknown as ResolvedTargetFilter)) return false
    const hit = options.filter((o) => matchesCostFilter(o.cost, filter.cost!))
    const ok = hit.length > 0
    if (ok) {
        for (const o of hit) noteCoverage(o.effect, "kourinTargetCostAs")
    }
    return ok
}

// この個体に《煌臨》を重ねられるか（§4.2 の重ねる先の判定。1つの関数にまとめる）。
// 条件（filter）の判定もここで合わせるが、軸は独立：condition:"ignore" でも
// 重ねる先の種類・許可・制限は残り、重ねる先が広がっても条件は残る
export function canKourinOnto(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    effect: KourinEffect,
    mode: KourinMode,
    target: CardInstance,
    // 破壊待機中の個体へ重ねて残る形（BS40-052）だけが allowWaitingTarget を立てる。
    // skipSoulWhenIgnoreCondition は「soulWhen の条件無視を使わずに通常条件を満たすか」の確認用（F0911-29）
    opts?: { allowWaitingTarget?: true; skipSoulWhenIgnoreCondition?: true },
): boolean {
    if (isWaiting(target) && opts?.allowWaitingTarget !== true) return false
    // 分身・スピリットとして扱っているネクサス・ブレイヴは重ねられない（Q1047。
    // ネクサスへの許可があっても、スピリットとして扱っているネクサスには重ねられない。Q6597）
    if (target.bunshinOf !== undefined) return false
    if (target.asSpiritThisTurn !== undefined) return false

    const targetType = card(target.cardId).type
    const grants = ontoGrantsOf(board, pid, target)
    // 重ねるカードの制限は、条件を無視する効果でも無視できない（Q13001）
    for (const g of grants) {
        if (g.grant.onto === "restrictCard") {
            if (!kourinCardMatches(kourinCardId, g.grant.filter)) return false
            noteCoverage(g, "kourinOntoGrant")
        }
    }

    if (targetType === "spirit" || targetType === "ultimate" || targetType === "brave") {
        // 印刷された重ねる先の種類と合うときだけ。条件を無視しても広がらない（Q6463）。
        // スピリット状態のブレイヴは印刷の種類に合わないので、重ねられる側の許可が要る
        // （合体中のブレイヴは候補の母集団に入らない）
        if (!ontoAccepts(effect.onto, targetType)) {
            const allowed = grants.filter((g) => selfGrantApplicable(board, pid, target, g.grant, kourinCardId))
            if (allowed.length === 0) return false
            for (const g of allowed) noteCoverage(g, "kourinOntoGrant")
        }
    } else if (targetType === "nexus") {
        // ネクサスへは許可が要る。重ねるカード側（filter はネクサスへの絞り込み）と
        // ネクサス側（filter は重ねるカードへの絞り込み）のどちらか一方で足りる。
        // 「アルティメットに」と書かれたカードも、ネクサス側の許可があれば重ねられる（Q22839）
        const cardGrant = kourinCardNexusGrant(kourinCardId)
        const byCard =
            cardGrant !== null && matchesTarget(board, pid, target, cardGrant as unknown as ResolvedTargetFilter)
        const byTarget = grants.filter((g) => selfGrantApplicable(board, pid, target, g.grant, kourinCardId))
        if (!byCard && byTarget.length === 0) return false
        for (const g of byTarget) noteCoverage(g, "kourinOntoGrant")
        if (byCard) {
            for (const e of card(kourinCardId).effects) {
                if (e.kind === "kourinOntoGrant" && e.grant.onto === "nexus") noteCoverage(e, "kourinOntoGrant")
            }
        }
    } else if (targetType === "magic") {
        // フィールドのマジックカードへは重ねるカード側の許可が必要（F3435-11。BSC34-X05・Q12348）。
        // 手札以外からは重ねられず、requireReserveCore 時はリザーブにコアが1個以上必要
        if (mode.from !== "hand") return false
        const fmGrant = kourinCardFieldMagicGrant(kourinCardId)
        if (fmGrant === null) return false
        if (fmGrant.grant.requireReserveCore && board.players[pid].reserve < 1) return false
        noteCoverage(fmGrant, "kourinOntoGrant")
    } else {
        return false
    }

    // 一切の効果を受けない（自分の効果も受けない）スピリットは重ねられない（Q1046）
    const kourinCard = card(kourinCardId)
    if (
        boardResistanceAgainst(board, pid, target, {
            op: "other",
            scope: "targeted",
            actorPid: pid,
            sourceColors: kourinCard.colors,
            sourceType: kourinCard.type,
            sourceCardId: kourinCardId,
        }) !== null
    ) {
        return false
    }

    // G45-14（BS45-058 Lv2・BS45-090 Lv1-2）：《煌臨》の色完全一致・対象種別・メインステップ禁止・ブレイヴコスト無視。
    // 手札/手元の《煌臨》カードと煌臨元の双方が耐性を持つ場合のみ通過（Q7387・Q22875）。
    // 手札・手元・効果による《煌臨》すべてが canKourinOnto を通るため1か所で止まる
    let restrictIgnoreBraveCost = false
    for (const p of ["p1", "p2"] as const) {
        for (const { effect: gc, inst: gcInst } of globalConstraintsOf(board, p, "kourinRestrict", true)) {
            if (isCantSummonOrKourinSuppressed(board, p, gcInst)) continue
            if (gc.phase !== undefined && board.phase !== gc.phase) continue
            if (gc.turn !== undefined && gc.turn !== "both" && (gc.turn === "own") !== (board.turnPlayer === p)) continue
            const gcCard = card(gcInst.cardId)
            const cardImmune = handIgnoresBan(board, pid, mode.from === "hand", p, gcCard.type, kourinCardId)
            const targetImmune =
                boardResistanceAgainst(board, pid, target, {
                    op: "other",
                    scope: "area",
                    actorPid: p,
                    sourceColors: gcCard.colors,
                    sourceType: gcCard.type,
                    sourceCardId: gcInst.cardId,
                }) !== null
            if (cardImmune && targetImmune) continue
            noteCoverage(gc, "globalConstraint")
            if (gc.constraint.forbidMainStep && board.phase === "main") return false
            const ontoKind = targetType === "brave" ? "spirit" : targetType
            if ((ontoKind !== "spirit" && ontoKind !== "nexus") || !gc.constraint.allowedOnto.includes(ontoKind)) return false
            if (!exactColorsMatch(kourinCard.colors, instColors(target))) return false
            if (gc.constraint.ignoreBraveCost) restrictIgnoreBraveCost = true
        }
    }
    // FC5-6（CB05-055 Lv1-2 ダークタワー）：《煌臨》禁止（《神煌臨》も《煌臨》として止まる：BSC33 Q12310）。
    // 手札・トラッシュ・効果による《煌臨》すべてが canKourinOnto を通るため1か所で止まる。
    // 手札と《煌臨》対象の両方がこの効果を受けない場合のみ通過（Q23751）
    for (const p of ["p1", "p2"] as const) {
        for (const { effect: gc, inst: gcInst } of globalConstraintsOf(board, p, "noKourin", true)) {
            if (isCantSummonOrKourinSuppressed(board, p, gcInst)) continue
            if (gc.phase !== undefined && board.phase !== gc.phase) continue
            if (gc.turn !== undefined && gc.turn !== "both" && (gc.turn === "own") !== (board.turnPlayer === p)) continue
            if (gc.constraint.side === "opponent" && p === pid) continue
            const gcCard = card(gcInst.cardId)
            const cardImmune = handIgnoresBan(board, pid, mode.from === "hand", p, gcCard.type, kourinCardId)
            const targetImmune =
                boardResistanceAgainst(board, pid, target, {
                    op: "other",
                    scope: "area",
                    actorPid: p,
                    sourceColors: gcCard.colors,
                    sourceType: gcCard.type,
                    sourceCardId: gcInst.cardId,
                }) !== null
            if (cardImmune && targetImmune) continue
            noteCoverage(gc, "globalConstraint")
            return false
        }
    }

    // 条件。ignore は条件だけを外す。replace はもとの条件を残さず書き換える（Q22826）。
    // 重ねられる側の許可に付いた条件無視（BS43-085）も条件だけを外す
    if (mode.condition === "ignore") return true
    // F0911-29（CB11-X01・X02）：soulWhen に ignoreCondition:true があるとき、
    // この重ね方（ライフ条件・重ね先条件を満たす）だけ色・コスト条件を無視する（種類・タイミング・制限は上で判定済み）
    if (
        opts?.skipSoulWhenIgnoreCondition !== true &&
        effect.soulWhen?.ignoreCondition === true &&
        soulWhenApplicable(board, pid, effect, mode, target)
    ) {
        return true
    }
    // F47-1（BS47-012）：重ねるカード自身が持つ対象限定の条件無視（種類・[ソウルコア]・タイミング・制限は上で判定済み）
    if (
        effect.ignoreConditionOnto !== undefined &&
        matchesTarget(board, pid, target, effect.ignoreConditionOnto as unknown as ResolvedTargetFilter)
    ) {
        return true
    }
    const conditionIgnoreGrants = grants.filter(
        (g) =>
            g.grant.onto === "self" &&
            g.grant.conditionIgnoreWhen !== null &&
            selfGrantApplicable(board, pid, target, g.grant, kourinCardId) &&
            matchesTarget(board, pid, target, g.grant.conditionIgnoreWhen as unknown as ResolvedTargetFilter),
    )
    if (conditionIgnoreGrants.length > 0) {
        for (const g of conditionIgnoreGrants) noteCoverage(g, "kourinOntoGrant")
        return true
    }
    // F6：煌臨元になるとき条件を無視できる（BS40-CP01〜03）。条件だけを外し、
    // 重ねる先の種類（上で判定済み）・[ソウルコア]・重ねるカードの制限は残る（Q6463）
    const ignoreGrants = grants.filter(
        (g) => g.grant.onto === "ignoreCondition" && kourinCardMatches(kourinCardId, g.grant.cardFilter),
    )
    if (ignoreGrants.length > 0) {
        for (const g of ignoreGrants) noteCoverage(g, "kourinOntoGrant")
        return true
    }
    // 【召喚/煌臨条件】は、書き換えた条件（replace・kourinConditionReplace）で重ねるときも残る
    if (effect.requireSummonCondition === true && !printedSummonConditionMet(board, pid, kourinCard)) return false
    const targetKind = targetType === "ultimate" ? "ultimate" : "spirit"
    const filter = mode.condition === "asPrinted" ? effect.filter : mode.condition.replace
    if (matchesKourinCondition(board, pid, kourinCardId, target, filter, targetKind, restrictIgnoreBraveCost)) return true
    // 場の継続効果による《煌臨》条件の書き換え（F-W5。BS41-RV007-1 等）。
    // 「できる」なので、もとの条件か書き換えた条件のどちらかに合えば重ねられる。
    // 重ねる先の種類・[ソウルコア]・重ねるカードの制限は上で判定済みで、そのまま残る
    for (const source of effectSources(board, pid)) {
        const srcLevel = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "kourinConditionReplace") continue
            if (!entryActive(board, pid, source, e, srcLevel)) continue
            if (!matchesPick(kourinCardId, e.cardPick, undefined, source.cardId, board, pid)) continue
            if (matchesKourinCondition(board, pid, kourinCardId, target, e.condition, targetKind, restrictIgnoreBraveCost)) {
                noteCoverage(e, "kourinConditionReplace")
                return true
            }
        }
    }
    return false
}

// 重ねる先の候補の母集団。印刷された種類に加え、許可で重ねられるネクサス・
// スピリット状態のブレイヴ・フィールドのマジックカードも母集団に入れて、canKourinOnto で絞る
function kourinCandidatePool(board: Board, pid: PlayerId): CardInstance[] {
    const player = board.players[pid]
    return [...battlers(player), ...player.field.nexuses, ...(player.field.magics ?? [])]
}

// BS43-002：この個体へ重ねるとき、手札を破棄して[ソウルコア]をトラッシュに置いたものと
// して扱える効果。現在Lvで有効で、効果文のステップに合うものだけ。
// 手札の枚数・[ソウルコア]の場所の判定は kourinCheckCard / stackKourin が見る
export function kourinSoulByHandDiscardEffect(
    board: Board,
    pid: PlayerId,
    target: CardInstance,
): Extract<EffectDef, { kind: "kourinSoulByHandDiscard" }> | null {
    const level = currentLevel(target).level
    for (const e of card(target.cardId).effects) {
        if (e.kind !== "kourinSoulByHandDiscard") continue
        if (!entryActive(board, pid, target, e, level)) continue
        if (!phaseTurnMatches(board, pid, e.phaseTurn)) continue
        return e
    }
    return null
}

// その回の重ね方で、このカードを重ねられるか。cardId は重ねるカード、
// targetInstanceId を渡すとその個体に重ねられるかだけを見る。
// どこから（mode.from）の実在確認は呼び出し側（手札の添字・トラッシュ等）が持ち、
// ここでは手札使用の制限（handCardBanned）とステップ・フラッシュのタイミングを見る
export function kourinCheckCard(
    board: Board,
    pid: PlayerId,
    cardId: string,
    mode: KourinMode,
    targetInstanceId?: string,
    opts?: { allowWaitingTarget?: true },
): KourinCheckOk | string {
    if (mode.from === "hand") {
        const banned = handCardBanned(board, pid, cardId)
        if (banned) return banned
    } else if (mode.from === "tegamoto") {
        const banned = tegamotoCardsBanned(board, pid, cardId)
        if (banned) return banned
    }
    // F45-2（BS45-007）：CardPick で絞る召喚/《煌臨》禁止（alsoBanKourin:true）。
    // 提示時点の印刷コスト等（matchesPick）で判定し、手札保護（handIgnoresBan）を尊重する（Q7317・Q7318）
    for (const p of ["p1", "p2"] as const) {
        for (const { effect: gc, inst } of globalConstraintsOf(board, p, "cantSummonPick", true)) {
            if (gc.constraint.alsoBanKourin !== true) continue
            if (gc.phase !== undefined && board.phase !== gc.phase) continue
            if (gc.turn !== undefined && gc.turn !== "both" && (gc.turn === "own") !== (board.turnPlayer === p)) continue
            if (gc.constraint.side === "opponent" && p === pid) continue
            if (gc.constraint.fromHandOnly === true && mode.from !== "hand") continue
            if (!matchesPick(cardId, gc.constraint.pick, undefined, undefined, board, pid)) continue
            if (handIgnoresBan(board, pid, mode.from === "hand", p, card(inst.cardId).type, cardId)) continue
            noteCoverage(gc, "globalConstraint")
            return "効果により、このカードは煌臨できません"
        }
    }
    const cardData = card(cardId)
    const effectsDisabled =
        mode.from === "trash" ? trashCardEffectsDisabled(board, cardId, pid) : zoneSpiritEffectsDisabled(board, cardId)
    const effect = effectsDisabled
        ? undefined
        : cardData.effects.find((e): e is KourinEffect => e.kind === "kourin")
    if (!effect) return "このカードは《煌臨》を持ちません"
    // 効果による《煌臨》もここを通る（Q11777）
    const flashDenial = flashUseDenial(board, pid)
    if (flashDenial) return flashDenial

    // いつ。効果で《煌臨》するときは、カードに書かれたステップとフラッシュの
    // タイミングを見ない（条件と[ソウルコア]は見る。Q6566・Q6902・Q12121）。
    // F0911-10（CB09-040）：印刷されたタイミングに合わないときも、重ねられる側の許可（onto:"self" の allowTiming）が
    // 今のステップ・タイミングを許していれば、その個体だけを候補に通す（[ソウルコア]・条件は通常どおり。Q13728・Q13729）
    let timingGrantedIds: Set<string> | null = null
    const timingGrantedEffects = new Map<string, Extract<EffectDef, { kind: "kourinOntoGrant" }>[]>()
    if (mode.timing === "asPrinted" || mode.timing === "stepStart") {
        if (mode.from === "hand" && !effect.from.includes("hand")) {
            return "このカードは手札から煌臨できません"
        }
        if (mode.from === "tegamoto" && !effect.from.includes("tegamoto") && !tegamotoGrantedAllows(board, pid, cardId, "kourin")) {
            return "このカードは手元から煌臨できません"
        }
        if (mode.from === "trash" && !effect.from.includes("trash")) {
            return "このカードはトラッシュから煌臨できません"
        }
        // F51-32（BS51-028）：置き場所ごとの《煌臨》条件（例：トラッシュからは自分のライフが3以下の間だけ）
        if (mode.from === "hand" || mode.from === "tegamoto" || mode.from === "trash") {
            const fromCond = effect.fromCondition?.[mode.from]
            if (fromCond !== undefined && board.players[pid].life > fromCond.ownLifeAtMost) {
                return `自分のライフが${fromCond.ownLifeAtMost}以下でないため煌臨できません`
            }
        }
        let printedTimingErr: string | null = null
        // ステップ開始時（BS43-010）はフラッシュ・メインでは重ねられず、通常の《煌臨》は
        // ステップ開始時の誘発では重ねられない。入口が違えば候補にしない（#2007 u08）
        if (mode.timing === "asPrinted" && effect.window.timing !== "flash" && effect.window.timing !== "main") {
            printedTimingErr = "このカードはフラッシュでは煌臨できません"
        } else if (mode.timing === "stepStart" && effect.window.timing !== "stepStart") {
            printedTimingErr = "このカードはステップ開始時には煌臨できません"
        } else if (effect.window.phase !== "any" && board.phase !== effect.window.phase) {
            printedTimingErr = "このステップでは煌臨できません"
        } else if (
            (effect.window.turn === "own" && board.turnPlayer !== pid) ||
            (effect.window.turn === "opponent" && board.turnPlayer === pid)
        ) {
            printedTimingErr = "このターンでは煌臨できません"
        } else if (mode.timing === "asPrinted" && (mode.from === "hand" || mode.from === "tegamoto" || mode.from === "trash")) {
            if (effect.window.timing === "main") {
                printedTimingErr = checkMainTimingError(board, pid)
            } else {
                // 『自分のターン』（phase:"any"）は自分のメインステップでも重ねられる（BS43-X01）。
                // バトル中でなければフラッシュタイミングの優先権は要らない（handActivated の flash と同じ扱い）
                const ownMain = effect.window.phase === "any" && !board.battle && board.phase === "main" && board.turnPlayer === pid
                if (!ownMain) {
                    printedTimingErr = checkHandFlashTimingError(board, pid, cardData.type, mode.from === "hand", cardId)
                }
            }
        }
        if (printedTimingErr !== null) {
            if (mode.timing === "asPrinted" && (mode.from === "hand" || mode.from === "tegamoto" || mode.from === "trash")) {
                const granted = new Set<string>()
                for (const s of kourinCandidatePool(board, pid)) {
                    const matched = ontoGrantsOf(board, pid, s).filter((g) => {
                        if (g.grant.onto !== "self" || g.grant.allowTiming === undefined) return false
                        if (!selfGrantApplicable(board, pid, s, g.grant, cardId)) return false
                        return g.grant.allowTiming === "main"
                            ? checkMainTimingError(board, pid) === null
                            : checkHandFlashTimingError(board, pid, cardData.type, mode.from === "hand", cardId) === null
                    })
                    if (matched.length > 0) {
                        granted.add(s.instanceId)
                        timingGrantedEffects.set(s.instanceId, matched)
                    }
                }
                if (granted.size > 0) {
                    timingGrantedIds = granted
                } else {
                    return printedTimingErr
                }
            } else {
                return printedTimingErr
            }
        }
    }

    // [ソウルコア]の扱い（§4.1 の表。judgeKourinSoul が単一の判定）。
    // soulWhen に一致する重ね先があるときは、通常どおりトラッシュへ置けなくても soulWhen.soul（keep/treatAsPlaced）で重ねられる（SD41-007-2・CB11-X01/X02）
    // G46-31（BS46-XX01）：[ソウルコア]を使って《煌臨》できない間は trash/exclude/keep を禁止し、treatAsPlaced（「置いたものとして」）と創界神コアによる《神煌臨》のみ通す（Q19523・Q19524）
    if (mode.soul === "lifeToVoid") {
        if (effect.altPayLifeToVoid === undefined || mode.from !== effect.altPayLifeToVoid.from) {
            return "このカードはライフのコアをボイドに置いて煌臨できません"
        }
        const normalLife = board.players[pid].life - (board.players[pid].soulCore?.zone === "life" ? 1 : 0)
        if (normalLife < 1) {
            return "ライフにボイドへ置けるコアがないため煌臨できません"
        }
        if (lifeLossAllowed(board, { pid, amount: 1, cause: "cost", actorPid: pid, sourceType: cardData.type, sourceInstance: undefined }) < 1) {
            return "ライフを減らせないため煌臨できません"
        }
    }
    const normalCorePayGrants = mode.soul === "targetCoreToTrash" ? ownAllNormalCorePayGrants(board, pid, cardId) : []
    if (mode.soul === "targetCoreToTrash") {
        if (effect.soul !== "trash" || normalCorePayGrants.length === 0) {
            return "このカードは煌臨元スピリットのコアで煌臨できません"
        }
    }
    // 《超煌臨》（G51-24・Q1082）：ソウルコアをトラッシュに置く効果がないため、
    // 「トラッシュに置かずに／置いたものとして」やトラッシュに置くかわりの払い方は使えない
    if (effect.kourinKind === "super") {
        if (mode.soul !== "asPrinted") {
            return "《超煌臨》はこの支払い方では発揮できません"
        }
        if (superKourinSoulDestSpirits(board, pid, effect.soul.toOwnSpirit).length === 0) {
            return "[ソウルコア]を置く対象の自分のスピリットがいないため超煌臨できません"
        }
    }
    const soulCoreKourinBanned = timedPlayerRules(board, pid).some((r) => r.type === "forbidSoulCoreKourin")
    const place = kourinSoulPlace(board.players[pid].soulCore)
    const baseTreatment = kourinSoulTreatment(effect.soul, mode)
    const baseSoulRaw = judgeKourinSoul(place, baseTreatment)
    // [ソウルコア]を使って煌臨できない（BS46-XX01）／場のコアを取り除けない間は、ソウルコアでは払えない。
    // F1012-16（CB10-048・Q13911）：lifeToVoid も[ソウルコア]がトラッシュに置ける状態でなければ使えない。
    // F0911-2（CB09-006/010・Q13665・Q13671）：targetCoreToTrash も[ソウルコア]がトラッシュに置ける状態でなければ使えない
    const needsTrashableSoul = baseSoulRaw.moveTo === "trash" || baseTreatment === "lifeToVoid" || baseTreatment === "targetCoreToTrash"
    const baseSoul =
        (soulCoreKourinBanned && baseTreatment !== "treatAsPlaced") ||
        // opponentNoSoulCoreToTrash（BS49-073・BS51-075）：トラッシュ行きの扱いだけ止める（keep／treatAsPlaced／ライフ／除外／創界神コア／超煌臨は可）
        (baseSoulRaw.ok && needsTrashableSoul && soulCoreToTrashBlocked(board, pid)) ||
        (baseSoulRaw.ok && !canMoveKourinSoulFromField(board, pid, baseTreatment === "lifeToVoid" || baseTreatment === "targetCoreToTrash" ? "trash" : baseSoulRaw.moveTo))
            ? { ok: false as const, moveTo: null }
            : baseSoulRaw
    const canSoulWhenOn = (s: CardInstance): boolean => {
        const sw = effect.soulWhen
        if (sw === undefined) return false
        if (soulCoreKourinBanned && sw.soul !== "treatAsPlaced") return false
        if (!soulWhenApplicable(board, pid, effect, mode, s)) return false
        return judgeKourinSoul(place, sw.soul).ok
    }
    const onlyBySoulWhen = (s: CardInstance): boolean =>
        effect.soulWhen?.ignoreCondition === true &&
        soulWhenApplicable(board, pid, effect, mode, s) &&
        !canKourinOnto(board, pid, cardId, effect, mode, s, { ...opts, skipSoulWhenIgnoreCondition: true })
    // BS43-002：手札破棄で「トラッシュに置いたものとして」扱える先。
    // 重ねるカード自身は破棄に数えない（手札から重ねる回は1枚分を引く）。
    // トラッシュに置く印刷のときだけ（除外する印刷の代わりにはならない）
    const handAvailable = (board.players[pid].hand?.length ?? 0) - (mode.from === "hand" ? 1 : 0)
    const canDiscardOn = (s: CardInstance): boolean => {
        if (mode.soul !== "asPrinted" || effect.soul !== "trash") return false
        const e = kourinSoulByHandDiscardEffect(board, pid, s)
        if (!e || handAvailable < e.discardCount) return false
        return judgeKourinSoul(place, "treatAsPlaced").ok
    }
    // G46-20：《神煌臨》／《檀黎斗神煌臨》（FCB08-11）の創界神コア支払い。
    // 効果で「[ソウルコア]を置かずに／置いたものとして」《煌臨》するときは創界神コアは動かせない（Q1082）。
    // 「[ソウルコア]を使って《煌臨》できない」（BS46-XX01）の間も創界神コアでの《神煌臨》はできる（Q19523）
    const godNexusName = effect.kourinKind !== "normal" && effect.kourinKind !== "super" && effect.kourinKind.type === "kuroto" ? effect.kourinKind.nexusNameContains : undefined
    const canGodCore =
        effect.kourinKind !== "normal" &&
        effect.kourinKind !== "super" &&
        mode.soul === "asPrinted" &&
        canGodKourinPay(board, pid, cardId, effect.kourinKind.coreTo, godNexusName)

    // 【煌封印】でライフに置く代替（トラッシュに置けない間も重ねられる。fuuinDenial と同じ条件）
    const canLifeOn = (s: CardInstance): boolean => {
        if (mode.soul !== "asPrinted" || effect.soul !== "trash") return false
        if (kourinSoulToLifeEffect(board, pid, s) === null) return false
        if (!judgeKourinSoul(place, "life").ok) return false
        if (timedPlayerRules(board, pid).some((r) => r.type === "noFuuinForPid")) return false
        const soul = board.players[pid].soulCore
        if (soul?.zone === "instance") {
            const fromInst = battlers(board.players[pid]).find((x) => x.instanceId === soul.instanceId)
            if (fromInst !== undefined && coreRemovalAllowed(board, { ownerPid: pid, target: fromInst, amount: 1, cause: "effect", actorPid: pid, soulMode: "soulOnly" }) < 1) return false
        }
        return true
    }
    const candidates = kourinCandidatePool(board, pid).filter((s) => {
        if (timingGrantedIds !== null && !timingGrantedIds.has(s.instanceId)) return false
        if (mode.soul === "targetCoreToTrash" && !targetHasRemovableNormalCore(board, pid, s)) return false
        if (!canKourinOnto(board, pid, cardId, effect, mode, s, opts)) return false
        if (onlyBySoulWhen(s)) {
            if (!canSoulWhenOn(s)) return false
        } else if (!(baseSoul.ok || canSoulWhenOn(s) || canDiscardOn(s) || canLifeOn(s) || canGodCore)) {
            return false
        }
        // F0911-7（CB09-030）：下に重ねるカードの枠が重複なくそろわなければ《煌臨》できない
        if (
            effect.extraOrigins !== undefined &&
            !canFillExtraOrigins(board, pid, effect.extraOrigins, { from: mode.from, cardId }, s.instanceId)
        ) {
            return false
        }
        return true
    })
    if (!baseSoul.ok && !canGodCore && candidates.length === 0) {
        return effect.kourinKind === "super"
            ? "[ソウルコア]の扱いの条件を満たさないため超煌臨できません"
            : effect.kourinKind !== "normal"
              ? effect.kourinKind.type === "kuroto"
                  ? "[ソウルコア]または対象の創界神ネクサスのコアの条件を満たさないため檀黎斗神煌臨できません"
                  : "[ソウルコア]または創界神ネクサスのコアの条件を満たさないため神煌臨できません"
              : "[ソウルコア]の扱いの条件を満たさないため煌臨できません"
    }
    if (targetInstanceId !== undefined) {
        if (!candidates.some((s) => s.instanceId === targetInstanceId)) {
            return "煌臨できる対象ではありません"
        }
    } else if (candidates.length === 0) {
        return "煌臨できる自分のスピリットがいません"
    }
    const targetInst = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined
    if (timingGrantedIds !== null) {
        const toMark = targetInst !== undefined ? [targetInst] : candidates
        for (const s of toMark) {
            for (const g of timingGrantedEffects.get(s.instanceId) ?? []) noteCoverage(g, "kourinOntoGrant")
        }
    }
    const soulMoveTo =
        targetInst !== undefined && onlyBySoulWhen(targetInst)
            ? null
            : baseSoul.ok
              ? baseSoul.moveTo
              : targetInst !== undefined && canSoulWhenOn(targetInst)
                ? null
                : baseSoul.moveTo
    return { effect, candidates, soulMoveTo }
}

// 場のスピリット／アルティメット上の[ソウルコア]を《煌臨》の支払い（trash/life）で取り除けるか。
// リザーブからの移動や、keep/treatAsPlaced（動かさない）は対象外
export function canMoveKourinSoulFromField(board: Board, pid: PlayerId, moveTo: "trash" | "life" | "removed" | "spirit" | null): boolean {
    if (moveTo === null) return true
    const soul = board.players[pid].soulCore
    if (soul?.zone !== "instance") return true
    const fromInst = battlers(board.players[pid]).find((s) => s.instanceId === soul.instanceId)
    if (fromInst === undefined) return true
    return (
        coreRemovalAllowed(board, {
            ownerPid: pid,
            target: fromInst,
            amount: 1,
            cause: "cost",
            actorPid: pid,
            soulMode: "soulOnly",
        }) >= 1
    )
}

// 手札（from:"tegamoto" 時は手元、from:"trash" 時はトラッシュ）のカードを通常の重ね方（全部印刷どおり）で《煌臨》できるか。
// 画面・AI・サーバーの手札／手元／トラッシュ入口が使う
export function kourinCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId?: string,
    from: "hand" | "tegamoto" | "trash" = "hand",
    payLifeToVoid?: true,
    payTargetCore?: true,
): KourinCheckOk | string {
    const cardId =
        from === "tegamoto"
            ? board.players[pid].tegamoto[handIndex]
            : from === "trash"
              ? board.players[pid].trashCards[handIndex]
              : board.players[pid].hand?.[handIndex]
    if (cardId === undefined) {
        return from === "tegamoto" ? "手元にカードがありません" : from === "trash" ? "トラッシュにカードがありません" : "手札にカードがありません"
    }
    return kourinCheckCard(board, pid, cardId, {
        from,
        soul: payTargetCore ? "targetCoreToTrash" : payLifeToVoid ? "lifeToVoid" : "asPrinted",
        condition: "asPrinted",
        timing: "asPrinted",
    }, targetInstanceId)
}

// 《神煌臨》（G46-20）／《檀黎斗神煌臨》（FCB08-11）：コア1個を取れる自分の創界神ネクサス一覧
export function godKourinSourceGrandwalkers(board: Board, pid: PlayerId, nexusNameContains?: string): CardInstance[] {
    const player = board.players[pid]
    return (player.field.grandwalkers ?? []).filter(
        (g) =>
            !isWaiting(g) &&
            (nexusNameContains === undefined || card(g.cardId).name.includes(nexusNameContains)) &&
            grandwalkerTakeableCores(board, pid, g, "ownSpirit", pid) >= 1,
    )
}

// 《神煌臨》（G46-20）：創界神ネクサスのコア1個を置けるスピリット一覧。
// coreTo:"ownSpirit"（BS46-X05）は自分のスピリットのみ、coreTo:"anySpirit"（BS46-X01）は自他不問。
// 相手スピリットには効果耐性とコア増加拒否を確認する
export function godKourinDestSpirits(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    coreTo: "ownSpirit" | "anySpirit",
): { pid: PlayerId; inst: CardInstance }[] {
    const out: { pid: PlayerId; inst: CardInstance }[] = []
    for (const s of board.players[pid].field.spirits) {
        if (isWaiting(s) || coreIntakeRefused(s)) continue
        out.push({ pid, inst: s })
    }
    if (coreTo === "anySpirit") {
        const opp: PlayerId = pid === "p1" ? "p2" : "p1"
        const c = card(kourinCardId)
        for (const s of board.players[opp].field.spirits) {
            if (isWaiting(s) || coreIntakeRefused(s)) continue
            if (
                boardResistanceAgainst(board, opp, s, {
                    op: "other",
                    scope: "targeted",
                    actorPid: pid,
                    sourceColors: c.colors,
                    sourceType: c.type,
                    sourceCardId: kourinCardId,
                }) !== null
            ) {
                continue
            }
            out.push({ pid: opp, inst: s })
        }
    }
    return out
}

export function canGodKourinPay(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    coreTo: "ownSpirit" | "anySpirit",
    nexusNameContains?: string,
): boolean {
    return godKourinSourceGrandwalkers(board, pid, nexusNameContains).length > 0 && godKourinDestSpirits(board, pid, kourinCardId, coreTo).length > 0
}

// 《超煌臨》（G51-24）：リザーブ/トラッシュの[ソウルコア]を置ける自分のスピリット一覧（重ねる先と同じでも違ってもよい。Q8169）
export function superKourinSoulDestSpirits(board: Board, pid: PlayerId, filter: TargetFilter): CardInstance[] {
    const resolved = filter as unknown as ResolvedTargetFilter
    return board.players[pid].field.spirits.filter((s) => !isWaiting(s) && !coreIntakeRefused(s) && matchesTarget(board, pid, s, resolved))
}

// 【煌臨中】：煌臨元カードが1枚以上ある間（Q1041）、または期間つきで【煌臨中】として扱う間（Q7906）
export function instIsKourin(inst: CardInstance): boolean {
    return (inst.kourinOrigins?.length ?? 0) > 0 || inst.timedCountsAsKourin === true
}

// 重ねた直後に維持コア不足で消滅するか（AI の候補除外用。煌臨自体はルール上可能）。
// [ソウルコア]を動かさない扱い（keep・treatAsPlaced）では、重ねる先の上の
// [ソウルコア]も残るので差し引かない
export function kourinWouldDeplete(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    target: CardInstance,
    mode: KourinMode,
): boolean {
    const effect = card(kourinCardId).effects.find((e): e is KourinEffect => e.kind === "kourin")
    const canKeep = effect !== undefined && soulWhenApplicable(board, pid, effect, mode, target)
    const moveTo = effect && !canKeep
        ? judgeKourinSoul(kourinSoulPlace(board.players[pid].soulCore), kourinSoulTreatment(effect.soul, mode)).moveTo
        : null
    const soul = board.players[pid].soulCore
    const soulOnTarget = soul !== null && soul !== undefined && soul.zone === "instance" && soul.instanceId === target.instanceId
    const baseMinCores = card(kourinCardId).levels[0]?.cores ?? 1
    const lv1Cost = target.levelCostLv1LockContinuous ?? (baseMinCores + (target.levelCostBonusContinuous ?? 0))
    // 場のマジックへは重ねる前にリザーブのコア1個以上を置く（F3435-11）。[ソウルコア]がリザーブにあって
    // それをトラッシュへ移すなら、場マジックに残せる最大コアは reserve - 1
    if (card(target.cardId).type === "magic") {
        const soulInReserve = soul !== null && soul !== undefined && soul.zone === "reserve"
        const maxPlaceable = board.players[pid].reserve - (moveTo !== null && soulInReserve ? 1 : 0)
        return maxPlaceable < lv1Cost
    }
    const targetCoreCost = mode.soul === "targetCoreToTrash" ? 1 : moveTo !== null && soulOnTarget ? 1 : 0
    const coresAfter = target.cores - targetCoreCost
    return coresAfter < lv1Cost
}

// 【煌封印】（F5。BS40-CP01〜03）：この個体へ重ねるとき、[ソウルコア]をライフに
// 置く選択を出せる効果。現在Lvで有効で、効果文のステップに合うものだけ。
// 置き先を聞くかどうか（印刷・[ソウルコア]の場所・《封印》の禁止）は
// logic/keywords/kourin.ts の stackKourin が §6 の条件で見る
export function kourinSoulToLifeEffect(
    board: Board,
    pid: PlayerId,
    target: CardInstance,
): Extract<EffectDef, { kind: "kourinSoulToLife" }> | null {
    const level = currentLevel(target).level
    for (const e of card(target.cardId).effects) {
        if (e.kind !== "kourinSoulToLife") continue
        if (!entryActive(board, pid, target, e, level)) continue
        if (board.phase !== e.phaseTurn.phase) continue
        if (e.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
        if (e.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
        return e
    }
    return null
}
