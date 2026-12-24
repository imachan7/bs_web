// 《煌臨》（kind:"kourin"）の共通判定（docs/design/KOURIN.md §4）。
// サーバー（logic/keywords/kourin.ts）・画面（handUsageOptions）・AI が同じ関数を通る。
// 5つの軸（条件・[ソウルコア]・重ねる先・いつ・どこから）は互いに独立で、
// その回の重ね方（KourinMode）を引数で受けて判定する。省略時の既定は作らない。
import type {
    CardInstance,
    EffectDef,
    KourinMode,
    PlayerId,
    ResolvedTargetFilter,
    TargetFilter,
} from "../../server/src/type"
import type { Board } from "../board"
import { noteCoverage } from "../coverage"
import { card } from "../cardDb"
import { checkHandFlashTimingError } from "../magicTiming"
import { handCardBanned, zoneSpiritEffectsDisabled } from "./constraints"
import { judgeKourinSoul, kourinSoulPlace, kourinSoulTreatment } from "./kourinSoul"
import { entryActive } from "./effectStop"
import { matchesPick } from "./cardPick"
import { battlers, cardHasColor, currentLevel, effectSources } from "./level"
import { boardResistanceAgainst } from "./resistance"
import { matchesCostFilter, matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"

export type KourinEffect = Extract<EffectDef, { kind: "kourin" }>

export interface KourinCheckOk {
    effect: KourinEffect
    candidates: CardInstance[]
    // [ソウルコア]の動かす先（judgeKourinSoul の結果。動かさない扱いは null）
    soulMoveTo: "trash" | "removed" | "life" | null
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

// 重ねるカード側の許可（このカードは filter に合う自分のネクサスにも重ねられる）
function kourinCardNexusGrant(kourinCardId: string): TargetFilter | null {
    for (const e of card(kourinCardId).effects) {
        if (e.kind === "kourinOntoGrant" && e.grant.onto === "nexus") return e.grant.filter
    }
    return null
}

// F4：この個体を重ねる先にするとき、持ち主が選べるコスト扱いの一覧（本来のコストは含めない）。
// 自分が《煌臨》するとき・効果文のステップ・重ねるカードの色の制限を全部満たすものだけ。
// 選んだコストはその《煌臨》の条件判定の間だけ効く（Q6361）
export function kourinTargetCostOptions(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    target: CardInstance,
): number[] {
    const level = currentLevel(target).level
    const costs: number[] = []
    for (const e of card(target.cardId).effects) {
        if (e.kind !== "kourinTargetCostAs") continue
        if (!entryActive(board, pid, target, e, level)) continue
        const { phaseTurn, kourinCardColors } = e.costAs
        if (board.phase !== phaseTurn.phase) continue
        if (phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
        if (phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
        if (
            kourinCardColors !== "any" &&
            !kourinCardColors.some((col) => cardHasColor(card(kourinCardId), col))
        ) {
            continue
        }
        if (!costs.includes(e.costAs.cost)) costs.push(e.costAs.cost)
    }
    return costs
}

// 条件（filter）の判定。F4 のコスト扱いを選んだ場合は、そのコストで置き換えて見る
// （併記ではない。本来のコスト・合体ブレイヴぶんは残らない）。
// 持ち主が選ぶ形なので、本来のコストか選べるコスト扱いのどれかで条件を満たせば重ねられる
function matchesKourinCondition(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    target: CardInstance,
    filter: TargetFilter,
    // 重ねる先の種類は onto が正で filter.kinds は書かない（§4.5）。
    // 許可で広がった先（ネクサス・ブレイヴ）では実際の重ね先の種類で補う（§7.3）
    targetKind: "spirit" | "ultimate",
): boolean {
    const withKinds: TargetFilter = filter.kinds === undefined ? { ...filter, kinds: [targetKind] } : filter
    if (matchesTarget(board, pid, target, withKinds as unknown as ResolvedTargetFilter)) return true
    if (filter.cost === undefined) return false
    const options = kourinTargetCostOptions(board, pid, kourinCardId, target)
    if (options.length === 0) return false
    // コスト以外の軸は本来の姿で見る。cost 軸だけ外して判定し、コストは選んだ値で見る
    const { cost: _cost, ...rest } = withKinds
    if (!matchesTarget(board, pid, target, rest as unknown as ResolvedTargetFilter)) return false
    const ok = options.some((c) => matchesCostFilter(c, filter.cost))
    if (ok) {
        for (const e of card(target.cardId).effects) {
            if (e.kind === "kourinTargetCostAs" && options.includes(e.costAs.cost)) {
                noteCoverage(e, "kourinTargetCostAs")
            }
        }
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
    // 破壊待機中の個体へ重ねて残る形（BS40-052）だけが立てる。待機の解除は呼び出し側
    opts?: { allowWaitingTarget?: true },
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
        if (targetType !== effect.onto) {
            const allowed = grants.filter(
                (g) => g.grant.onto === "self" && kourinCardMatches(kourinCardId, g.grant.filter),
            )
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
        const byTarget = grants.filter(
            (g) => g.grant.onto === "self" && kourinCardMatches(kourinCardId, g.grant.filter),
        )
        if (!byCard && byTarget.length === 0) return false
        for (const g of byTarget) noteCoverage(g, "kourinOntoGrant")
        if (byCard) {
            for (const e of card(kourinCardId).effects) {
                if (e.kind === "kourinOntoGrant" && e.grant.onto === "nexus") noteCoverage(e, "kourinOntoGrant")
            }
        }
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

    // 条件。ignore は条件だけを外す。replace はもとの条件を残さず書き換える（Q22826）。
    // 重ねられる側の許可に付いた条件無視（BS43-085）も条件だけを外す
    if (mode.condition === "ignore") return true
    const conditionIgnoredByTarget = grants.some(
        (g) =>
            g.grant.onto === "self" &&
            g.grant.conditionIgnoreWhen !== undefined &&
            kourinCardMatches(kourinCardId, g.grant.filter) &&
            matchesTarget(board, pid, target, g.grant.conditionIgnoreWhen as unknown as ResolvedTargetFilter),
    )
    if (conditionIgnoredByTarget) return true
    // F6：煌臨元になるとき条件を無視できる（BS40-CP01〜03）。条件だけを外し、
    // 重ねる先の種類（上で判定済み）・[ソウルコア]・重ねるカードの制限は残る（Q6463）
    const ignoreGrants = grants.filter((g) => g.grant.onto === "ignoreCondition")
    if (ignoreGrants.length > 0) {
        for (const g of ignoreGrants) noteCoverage(g, "kourinOntoGrant")
        return true
    }
    const targetKind = targetType === "ultimate" ? "ultimate" : "spirit"
    const filter = mode.condition === "asPrinted" ? effect.filter : mode.condition.replace
    if (matchesKourinCondition(board, pid, kourinCardId, target, filter, targetKind)) return true
    // 場の継続効果による《煌臨》条件の書き換え（F-W5。BS41-RV007-1 等）。
    // 「できる」なので、もとの条件か書き換えた条件のどちらかに合えば重ねられる。
    // 重ねる先の種類・[ソウルコア]・重ねるカードの制限は上で判定済みで、そのまま残る
    for (const source of effectSources(board, pid)) {
        const srcLevel = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "kourinConditionReplace") continue
            if (!entryActive(board, pid, source, e, srcLevel)) continue
            if (!matchesPick(kourinCardId, e.cardPick, undefined, source.cardId, board, pid)) continue
            if (matchesKourinCondition(board, pid, kourinCardId, target, e.condition, targetKind)) {
                noteCoverage(e, "kourinConditionReplace")
                return true
            }
        }
    }
    return false
}

// 重ねる先の候補の母集団。印刷された種類に加え、許可で重ねられるネクサス・
// スピリット状態のブレイヴも母集団に入れて、canKourinOnto で絞る
function kourinCandidatePool(board: Board, pid: PlayerId): CardInstance[] {
    const player = board.players[pid]
    return [...battlers(player), ...player.field.nexuses]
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
    }
    const cardData = card(cardId)
    const effect = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : cardData.effects.find((e): e is KourinEffect => e.kind === "kourin")
    if (!effect) return "このカードは《煌臨》を持ちません"

    // いつ。効果で《煌臨》するときは、カードに書かれたステップとフラッシュの
    // タイミングを見ない（条件と[ソウルコア]は見る。Q6566・Q6902・Q12121）
    if (mode.timing === "asPrinted") {
        if (mode.from === "tegamoto" && effect.alsoFromTegamoto !== true) {
            return "このカードは手元から煌臨できません"
        }
        if (board.phase !== effect.window.phase) return "このステップでは煌臨できません"
        if (
            (effect.window.turn === "own" && board.turnPlayer !== pid) ||
            (effect.window.turn === "opponent" && board.turnPlayer === pid)
        ) {
            return "このターンでは煌臨できません"
        }
        if (mode.from === "hand" || mode.from === "tegamoto") {
            const flashErr = checkHandFlashTimingError(board, pid, cardData.type, true, cardId)
            if (flashErr) return flashErr
        }
    }

    // [ソウルコア]の扱い（§4.1 の表。judgeKourinSoul が単一の判定）。
    // soulWhen に一致する重ね先があるときは、通常どおりトラッシュへ置けなくても soulWhen.soul（keep）で重ねられる（SD41-007-2）
    const place = kourinSoulPlace(board.players[pid].soulCore)
    const baseSoul = judgeKourinSoul(place, kourinSoulTreatment(effect.soul, mode))
    const canKeepOn = (s: CardInstance): boolean =>
        mode.soul === "asPrinted" &&
        effect.soulWhen !== undefined &&
        matchesTarget(board, pid, s, effect.soulWhen.onto) &&
        judgeKourinSoul(place, effect.soulWhen.soul).ok

    const candidates = kourinCandidatePool(board, pid).filter((s) =>
        canKourinOnto(board, pid, cardId, effect, mode, s, opts) &&
        (baseSoul.ok || canKeepOn(s)),
    )
    if (!baseSoul.ok && candidates.length === 0) {
        return "[ソウルコア]の扱いの条件を満たさないため煌臨できません"
    }
    if (targetInstanceId !== undefined) {
        if (!candidates.some((s) => s.instanceId === targetInstanceId)) {
            return "煌臨できる対象ではありません"
        }
    } else if (candidates.length === 0) {
        return "煌臨できる自分のスピリットがいません"
    }
    const targetInst = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined
    const soulMoveTo = baseSoul.ok ? baseSoul.moveTo : (targetInst && canKeepOn(targetInst) ? null : baseSoul.moveTo)
    return { effect, candidates, soulMoveTo }
}

// 手札（from:"tegamoto" 時は手元）のカードを通常の重ね方（全部印刷どおり）で《煌臨》できるか。
// 画面・AI・サーバーの手札／手元入口が使う
export function kourinCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId?: string,
    from: "hand" | "tegamoto" = "hand",
): KourinCheckOk | string {
    const cardId = from === "tegamoto" ? board.players[pid].tegamoto[handIndex] : board.players[pid].hand?.[handIndex]
    if (cardId === undefined) return from === "tegamoto" ? "手元にカードがありません" : "手札にカードがありません"
    return kourinCheckCard(board, pid, cardId, {
        from,
        soul: "asPrinted",
        condition: "asPrinted",
        timing: "asPrinted",
    }, targetInstanceId)
}

// 【煌臨中】：煌臨元カードが1枚以上ある間（Q1041）
export function instIsKourin(inst: CardInstance): boolean {
    return (inst.kourinOrigins?.length ?? 0) > 0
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
    const canKeep =
        effect?.soulWhen !== undefined &&
        mode.soul === "asPrinted" &&
        matchesTarget(board, pid, target, effect.soulWhen.onto)
    const moveTo = effect && !canKeep
        ? judgeKourinSoul(kourinSoulPlace(board.players[pid].soulCore), kourinSoulTreatment(effect.soul, mode)).moveTo
        : null
    const soul = board.players[pid].soulCore
    const soulOnTarget = soul !== null && soul !== undefined && soul.zone === "instance" && soul.instanceId === target.instanceId
    const coresAfter = target.cores - (moveTo !== null && soulOnTarget ? 1 : 0)
    const baseMinCores = card(kourinCardId).levels[0]?.cores ?? 1
    const lv1Cost = target.levelCostLv1LockContinuous ?? (baseMinCores + (target.levelCostBonusContinuous ?? 0))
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
