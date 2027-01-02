// サーバー／クライアント共有のブロック可否判定。
//
// サーバー（RuleValidator.validateBlock）は「バトルが発生しているか」「優先権があるか」など
// 進行状態の前提を先に検証してからこの関数を呼び、クライアント（renderer）は
// ブロック可能ハイライトの判定に同じ関数を使う。
// エラー理由の文字列を返し、ブロック可能なら null を返す（サーバーはその文字列をそのまま拒否理由に使う）。
import type { CardInstance, CardType, Color, EffectDef, PlayerId } from "../server/src/type"
import type { Board } from "./board"
import { coreRemovalAllowed, normalCoresOn, normalReserveOf } from "./rules/coreGate"
import { battleSides } from "./rules/battleSides"
import { countAuraCounter } from "./rules/bp"
import { blockSelfCoreTollCheck, globalConstraintWindowOpen, selfCoreToVoidToll, soulCoreToTrashBlocked } from "./rules/constraints"
import { entryActive } from "./rules/effectStop"
import { noteCoverage } from "./coverage"
import { exhaustBoardResistance, spiritExhaustDenial, type ExhaustCause } from "./rules/exhaustGate"
import { instKind, instMinLevelCores } from "./rules/level"
import { countedSpirits, findCombatant } from "./rules/tenshin"
import { ALL_ARMOR_NAMES } from "./rules/pierce"
import { card } from "./cardDb"
import { COLOR_LABELS } from "../data/constants"
import {
    activeConstraints,
    activeConstraintsWithSource,
    battlers,
    boardResistanceAgainst,
    matchesTarget,
    resolveSelfRelative,
    timedPlayerRules,
    timedContentsOn,
    timedRecordsOn,
    currentLevel,
    effectiveBp,
    hasGlobalConstraint,
    instAllCosts,
    instCostCantAct,
    instSingleCoreCantAct,
    instHasColor,
    instHasTriggerEffect,
    instHasCost,
    instColors,
    colorlessWhenAttacking,
    bravesOf,
    instIsCombined,
    instIsVanilla,
    instMatchesCostFilter,
    matchesFamilyFilter,
    KEYWORDS,
    spiritHasKeyword,
    directAttackFilter,
    cantBlockReason,
    blockPaymentRequired,
    effectSources,
    type DirectAttackFilter,
} from "./rules"

// このアタッカーをブロックするのに必要なブロッカーの体数（blockRequiresCount）。
// 通常は1。BS10-X03巨蟹武神キャンサードのように「スピリット2体でないとブロックできない」制約が
// 効いている間は2以上を返す。複数ある場合はいちばん厳しい（多い）ものを採る
// スピリットでブロックするときの条件なので、アルティメットは ultimateCount（省略時1）体でよい（Q494）。blocker 省略時はスピリットとして数える
export function blockRequiredCount(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
    blocker?: CardInstance,
): number {
    if (!attackerInst) return 1
    let required = 1
    const isUltimate = blocker !== undefined && instKind(blocker) === "ultimate"
    for (const c of activeConstraints(board, attackerPid, attackerInst)) {
        if (c.type !== "blockRequiresCount") continue
        // Lv合計の形は体数が固定でない。宣言を貯める経路に入るよう2を返し、成立は blockMinLevelSum で判定する
        const n = c.minLevelSum !== undefined ? 2 : isUltimate ? (c.ultimateCount ?? 1) : c.count
        if (n > required) required = n
    }
    // 期間つき版（Uトリガーのヒット効果で「このアタックの間だけ」掛かる BS24-066・BS24-067）
    for (const c of timedContentsOn(board, attackerInst)) {
        if (c.type !== "blockRequiresCount") continue
        const n = isUltimate ? c.ultimateCount : c.spiritCount
        if (n > required) required = n
    }
    return required
}

// このアタッカーをブロックするのに必要なブロッカーのLv合計（blockRequiresCount の minLevelSum）。
// 無ければ undefined。複数ある場合はいちばん厳しい（多い）ものを採る（BSC23-014-3）
export function blockMinLevelSum(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): number | undefined {
    if (!attackerInst) return undefined
    let sum: number | undefined
    for (const c of activeConstraints(board, attackerPid, attackerInst)) {
        if (c.type !== "blockRequiresCount" || c.minLevelSum === undefined) continue
        if (sum === undefined || c.minLevelSum > sum) sum = c.minLevelSum
    }
    return sum
}

// このアタッカーをブロックするのに払うコスト（制約 blockPayCost の合計）。
// 〔重複不可〕は noStackId ごとに1回分だけ数える
export function blockPayCost(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): number {
    if (!attackerInst) return 0
    const counted = new Set<string>()
    let total = 0
    for (const { constraint: c } of activeConstraintsWithSource(board, attackerPid, attackerInst)) {
        if (c.type !== "blockPayCost") continue
        if (c.noStackId !== undefined) {
            if (counted.has(c.noStackId)) continue
            counted.add(c.noStackId)
        }
        total += c.count
    }
    return total
}

// このアタッカーをブロックするのにリザーブから置くコアの数（トラッシュ行き・ボイド行き別。制約 blockReserveToTrash）
export function blockReserveTollCounts(board: Board, attackerPid: PlayerId, attackerInst: CardInstance | undefined): { trash: number; void: number } {
    if (!attackerInst) return { trash: 0, void: 0 }
    let trash = 0
    let toVoid = 0
    for (const c of activeConstraints(board, attackerPid, attackerInst)) {
        if (c.type !== "blockReserveToTrash") continue
        if (c.to === "void") toVoid += c.count
        else trash += c.count
    }
    return { trash, void: toVoid }
}

// このアタッカーをブロックするのにリザーブから置くコアの合計数（トラッシュ行き＋ボイド行き。制約 blockReserveToTrash）
export function blockReserveToTrashCount(board: Board, attackerPid: PlayerId, attackerInst: CardInstance | undefined): number {
    const counts = blockReserveTollCounts(board, attackerPid, attackerInst)
    return counts.trash + counts.void
}

// ブロック時のリザーブ支払い（常在 blockReserveToTrash＋期間つき blockCost reserveCoreToTrash）が足りるかの共通判定。
// ボイド行きには[ソウルコア]を置けないため通常コアだけで足りる必要があり、合計も通常コア／総リザーブで足りる必要がある。
// サーバー（RuleValidator）と画面（canBlock）の双方から呼ぶ（WSB-2）
export function blockReserveTollReason(
    board: Board,
    blockerPid: PlayerId,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): string | null {
    const timedTrash = attackerInst
        ? timedContentsOn(board, attackerInst).reduce((n, c) => n + (c.type === "blockCost" && c.cost === "reserveCoreToTrash" ? c.count : 0), 0)
        : 0
    const tolls = blockReserveTollCounts(board, attackerPid, attackerInst)
    const trashTotal = timedTrash + tolls.trash
    const voidTotal = tolls.void
    if (trashTotal === 0 && voidTotal === 0) return null
    const p = board.players[blockerPid]
    const normal = normalReserveOf(p)
    if (voidTotal > 0 && normal < voidTotal) {
        return `ボイドに置けるリザーブのコアが${String(voidTotal)}個ないためブロックできません`
    }
    const totalNeed = trashTotal + voidTotal
    const totalPayable = soulCoreToTrashBlocked(board, blockerPid) ? normal : p.reserve
    if (totalPayable < totalNeed) {
        return `リザーブのコアが${String(totalNeed)}個ないためブロックできません`
    }
    return null
}

// blockCost fieldCoreToTrash（BS25-015）の合計個数。ブロックの追加コストなので、義務ブロックの判定でも
// 「支払いが要るブロックは強制できない」の側に数える
export function blockFieldCoreTollCount(board: Board, attackerInst: CardInstance | undefined): number {
    if (!attackerInst) return 0
    return timedRecordsOn(board, attackerInst).reduce((n, r) => n + r.content.reduce((m, c) => m + (c.type === "blockCost" && c.cost === "fieldCoreToTrash" ? c.count : 0), 0), 0)
}

type TimedRecord = Board["timedEffects"][number]

// ブロック時の「自分のスピリット1体破壊」の1体ぶんの明細（期間つき timedContent blockCost destroyOwnSpirit と
// 常在制約 blockDestroyOwnSpirit の両方から作る。CB05-054-e3 Q13232〜Q13236）
export type BlockDestroyToll = {
    ownerPid: PlayerId
    sourceType?: CardType
    sourceColors?: Color[]
    sourceInstanceId?: string
    combinedOnly?: true
    includeUltimates?: true
}

// blockCost destroyOwnSpirit／常在制約 blockDestroyOwnSpirit の「破壊1体ぶん」を count だけ並べたもの。
// 発生源ごとに別の破壊として1体ずつ払う（ザンデ・ミリオン2体なら2体。2026-11-24 ユーザー確認・#700）。破壊の帰属はそれぞれの発生源
export function blockDestroyTolls(board: Board, attackerInst: CardInstance | undefined): BlockDestroyToll[] {
    if (!attackerInst) return []
    const fromTimed: BlockDestroyToll[] = timedRecordsOn(board, attackerInst).flatMap((r) =>
        r.content.flatMap((c) =>
            c.type === "blockCost" && c.cost === "destroyOwnSpirit"
                ? Array.from({ length: c.count }, () => ({
                      ownerPid: r.ownerPid,
                      ...(r.sourceType !== undefined ? { sourceType: r.sourceType } : {}),
                      ...(r.sourceColors !== undefined ? { sourceColors: r.sourceColors } : {}),
                      ...(r.sourceInstanceId !== undefined ? { sourceInstanceId: r.sourceInstanceId } : {}),
                      ...(c.combinedOnly ? { combinedOnly: true as const } : {}),
                      ...(c.includeUltimates ? { includeUltimates: true as const } : {}),
                  }))
                : [],
        ),
    )
    const attackerOwner: PlayerId | undefined =
        findCombatant(board.players.p1, attackerInst.instanceId) !== undefined
            ? "p1"
            : findCombatant(board.players.p2, attackerInst.instanceId) !== undefined
              ? "p2"
              : undefined
    const fromConstraints: BlockDestroyToll[] =
        attackerOwner === undefined
            ? []
            : activeConstraintsWithSource(board, attackerOwner, attackerInst).flatMap(({ constraint: c, sourceInstanceId }) => {
                  if (c.type !== "blockDestroyOwnSpirit") return []
                  const source = effectSources(board, attackerOwner).find((s) => s.instanceId === sourceInstanceId)
                  return Array.from({ length: c.count }, () => ({
                      ownerPid: attackerOwner,
                      ...(source !== undefined ? { sourceType: card(source.cardId).type, sourceColors: instColors(source) } : {}),
                      sourceInstanceId,
                  }))
              })
    // C15A-15（CB15-028・Q14429〜Q14432）：場の常在 globalConstraint "blockDestroyOwnSpirit"
    const fromGlobal: BlockDestroyToll[] = []
    if (attackerOwner !== undefined) {
        for (const source of effectSources(board, attackerOwner)) {
            const level = currentLevel(source).level
            const srcType = card(source.cardId).type
            const srcColors = instColors(source)
            for (const e of card(source.cardId).effects) {
                if (e.kind !== "globalConstraint" || e.constraint.type !== "blockDestroyOwnSpirit") continue
                if (!entryActive(board, attackerOwner, source, e, level)) continue
                noteCoverage(e, "globalConstraint")
                for (let k = 0; k < e.constraint.count; k++) {
                    fromGlobal.push({
                        ownerPid: attackerOwner,
                        sourceType: srcType,
                        sourceColors: srcColors,
                        sourceInstanceId: source.instanceId,
                    })
                }
            }
        }
    }
    return [...fromTimed, ...fromConstraints, ...fromGlobal]
}

// 破壊コストの明細から combinedOnly / includeUltimates を読む
export function blockDestroyCostOf(rec: BlockDestroyToll): Pick<BlockDestroyToll, "combinedOnly" | "includeUltimates"> {
    return {
        ...(rec.combinedOnly ? { combinedOnly: true as const } : {}),
        ...(rec.includeUltimates ? { includeUltimates: true as const } : {}),
    }
}

// blockCost destroyOwnSpirit／blockDestroyOwnSpirit で破壊できるスピリット。破壊はアタッカー側の効果なので、【装甲】などで効果を受けない個体は選べず、
// 1体もいなければブロックできない（BS22-X02 Q4430〜Q4432・CB05-054 Q13233〜Q13236）。選ぶのは防御側で効果の対象指定ではないので scope は area とした。
// combinedOnly＝合体しているものだけ（X05-2）。includeUltimates＝アルティメットも候補に入れる（X05-2）
export function blockDestroyCandidates(board: Board, blockerPid: PlayerId, blockerInstanceId: string, rec: BlockDestroyToll): CardInstance[] {
    const cost = blockDestroyCostOf(rec)
    const pool =
        cost.includeUltimates === true
            ? [...board.players[blockerPid].field.spirits, ...board.players[blockerPid].field.ultimates]
            : board.players[blockerPid].field.spirits
    return pool.filter(
        (sp) =>
            sp.instanceId !== blockerInstanceId &&
            (cost.combinedOnly !== true || instIsCombined(sp)) &&
            boardResistanceAgainst(board, blockerPid, sp, {
                op: "destroy",
                scope: "area",
                actorPid: rec.ownerPid,
                ...(rec.sourceType !== undefined ? { sourceType: rec.sourceType } : {}),
                ...(rec.sourceColors !== undefined ? { sourceColors: rec.sourceColors } : {}),
            }) === null,
    )
}

export function blockDestroyPayable(board: Board, blockerPid: PlayerId, blockerInstanceId: string, attackerInst: CardInstance | undefined): boolean {
    const tolls = blockDestroyTolls(board, attackerInst)
    if (tolls.length === 0) return true
    const pools = tolls.map((rec) => blockDestroyCandidates(board, blockerPid, blockerInstanceId, rec))
    const union = new Set(pools.flatMap((pool) => pool.map((sp) => sp.instanceId)))
    return !pools.some((pool) => pool.length === 0) && union.size >= tolls.length
}

// blockCost heavyExhaustOwnSpirit の「重疲労1体ぶん」を、記録の count だけ並べたもの（destroyOwnSpirit と同じ形。BS42-034-2）
export function blockHeavyExhaustTolls(board: Board, attackerInst: CardInstance | undefined): TimedRecord[] {
    if (!attackerInst) return []
    return timedRecordsOn(board, attackerInst).flatMap((r) =>
        r.content.flatMap((c) => (c.type === "blockCost" && c.cost === "heavyExhaustOwnSpirit" ? Array.from({ length: c.count }, () => r) : [])),
    )
}

export function blockHeavyExhaustRequired(board: Board, attackerInst: CardInstance | undefined): boolean {
    return blockHeavyExhaustTolls(board, attackerInst).length > 0
}

// blockCost heavyExhaustOwnSpirit で重疲労させられるスピリット。ブロックするスピリット自身は除き、
// すでに重疲労状態のものは選べない（疲労状態のものは重疲労できる）。重疲労はアタッカー側の効果として
// 耐性・疲労禁止を見る（blockExhaustSpirit の候補判定と同じ。選ぶのは防御側なので scope は area）
export function blockHeavyExhaustCandidates(board: Board, blockerPid: PlayerId, blockerInstanceId: string, rec: TimedRecord): CardInstance[] {
    const cause: ExhaustCause = {
        kind: "effect",
        source: {
            actorPid: rec.ownerPid,
            sourceType: rec.sourceType,
            sourceColors: rec.sourceColors,
            sourceInstanceId: rec.sourceInstanceId,
            sourceCardId: rec.sourceCardId,
            extraSourceTypes: undefined,
            scope: "area",
            pierce: null,
        },
    }
    return board.players[blockerPid].field.spirits.filter(
        (sp) =>
            sp.instanceId !== blockerInstanceId &&
            !sp.heavyRested &&
            spiritExhaustDenial(board, blockerPid, sp, cause) === null &&
            exhaustBoardResistance(board, blockerPid, sp, cause) === null,
    )
}

// 重疲労の支払いが全部まかなえるか（発生源ごとに候補がいて、候補の和集合が支払い数に足りるか。destroyOwnSpirit と同じ数え方）
export function blockHeavyExhaustPayable(board: Board, blockerPid: PlayerId, blockerInstanceId: string, attackerInst: CardInstance | undefined): boolean {
    const tolls = blockHeavyExhaustTolls(board, attackerInst)
    if (tolls.length === 0) return true
    const pools = tolls.map((rec) => blockHeavyExhaustCandidates(board, blockerPid, blockerInstanceId, rec))
    const union = new Set(pools.flatMap((pool) => pool.map((sp) => sp.instanceId)))
    return pools.every((pool) => pool.length > 0) && union.size >= tolls.length
}

// blockCost spiritCoreToVoid／spiritCoreToTrash の「スピリットのコア1個ぶん」。rec は発生源の記録
export interface SpiritCoreMoveToll {
    rec: TimedRecord
    to: "void" | "trash"
}

// 記録の count だけ並べる。同じ内容から出た分は同じ参照（BS43-X02・Q7028〜Q7031。CB02-018・019・Q12917・Q12918）
export function blockSpiritCoreMoveTolls(board: Board, attackerInst: CardInstance | undefined): SpiritCoreMoveToll[] {
    if (!attackerInst) return []
    return timedRecordsOn(board, attackerInst).flatMap((rec) =>
        rec.content.flatMap((c) => {
            if (c.type !== "blockCost" || (c.cost !== "spiritCoreToVoid" && c.cost !== "spiritCoreToTrash")) return []
            const toll: SpiritCoreMoveToll = { rec, to: c.cost === "spiritCoreToVoid" ? "void" : "trash" }
            return Array.from({ length: c.count }, () => toll)
        }),
    )
}

export function blockSpiritCoreMoveRequired(board: Board, attackerInst: CardInstance | undefined): boolean {
    return blockSpiritCoreMoveTolls(board, attackerInst).length > 0
}

// 1体のスピリットから払えるコアの最大個数。[ソウルコア]はボイドに置けず（トラッシュには置ける）、ブロックするスピリット自身は消滅できない（Lv1維持コア以上を残す。Q7029）。
// 発生源の効果を受けないスピリット（【重装甲：紫】等）からは払えない（Q7030・Q7031）
export function blockSpiritCoreMoveCapacity(
    board: Board,
    blockerPid: PlayerId,
    blockerInstanceId: string,
    sp: CardInstance,
    toll: SpiritCoreMoveToll,
): number {
    const { rec, to } = toll
    if (
        boardResistanceAgainst(board, blockerPid, sp, {
            op: "coreRemove",
            scope: "area",
            actorPid: rec.ownerPid,
            ...(rec.sourceType !== undefined ? { sourceType: rec.sourceType } : {}),
            ...(rec.sourceColors !== undefined ? { sourceColors: rec.sourceColors } : {}),
            ...(rec.sourceInstanceId !== undefined ? { sourceInstanceId: rec.sourceInstanceId } : {}),
            ...(rec.sourceCardId !== undefined ? { sourceCardId: rec.sourceCardId } : {}),
        }) !== null
    ) {
        return 0
    }
    const movable = to === "void" || (to === "trash" && soulCoreToTrashBlocked(board, blockerPid)) ? normalCoresOn(board.players[blockerPid], sp) : sp.cores
    const keep = sp.instanceId === blockerInstanceId ? instMinLevelCores(sp) : 0
    const maxRemovable = Math.min(movable, Math.max(0, sp.cores - keep))
    if (maxRemovable <= 0) return 0
    return coreRemovalAllowed(board, {
        ownerPid: blockerPid,
        target: sp,
        amount: maxRemovable,
        cause: "effect",
        actorPid: rec.ownerPid,
        ...(rec.sourceType !== undefined ? { sourceType: rec.sourceType } : {}),
        ...(to === "void" || (to === "trash" && soulCoreToTrashBlocked(board, blockerPid)) ? { soulMode: "normalOnly" as const } : {}),
    })
}

export function blockSpiritCoreMoveCandidates(
    board: Board,
    blockerPid: PlayerId,
    blockerInstanceId: string,
    toll: SpiritCoreMoveToll,
): CardInstance[] {
    return board.players[blockerPid].field.spirits.filter(
        (sp) => blockSpiritCoreMoveCapacity(board, blockerPid, blockerInstanceId, sp, toll) >= 1,
    )
}

// 支払いが全部まかなえるか（画面・サーバー・AI で同じ関数を読む）
export function blockSpiritCoreMovePayable(
    board: Board,
    blockerPid: PlayerId,
    blockerInstanceId: string,
    attackerInst: CardInstance | undefined,
): boolean {
    const tolls = blockSpiritCoreMoveTolls(board, attackerInst)
    if (tolls.length === 0) return true
    const spirits = board.players[blockerPid].field.spirits
    // 同じ発生源ごとに必要数を満たせるか、かつ全スピリットの供給上限の合計が総必要数に足りるかを見る
    const needs = new Map<SpiritCoreMoveToll, number>()
    for (const toll of tolls) needs.set(toll, (needs.get(toll) ?? 0) + 1)
    for (const [toll, need] of needs) {
        const sum = spirits.reduce((n, sp) => n + blockSpiritCoreMoveCapacity(board, blockerPid, blockerInstanceId, sp, toll), 0)
        if (sum < need) return false
    }
    const maxPerSpirit = spirits.reduce(
        (n, sp) => n + Math.max(0, ...[...needs.keys()].map((toll) => blockSpiritCoreMoveCapacity(board, blockerPid, blockerInstanceId, sp, toll))),
        0,
    )
    return maxPerSpirit >= tolls.length
}

// C15B-5（CB15-049・Q14491〜Q14494）：globalConstraint "blockExhaustOwnSpirit" の有効な発生源一覧
function activeBlockExhaustOwnSpiritSources(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance,
): { source: CardInstance; effect: Extract<EffectDef, { kind: "globalConstraint" }>; count: number }[] {
    const out: { source: CardInstance; effect: Extract<EffectDef, { kind: "globalConstraint" }>; count: number }[] = []
    for (const source of effectSources(board, attackerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "blockExhaustOwnSpirit") continue
            if (!entryActive(board, attackerPid, source, effect, level)) continue
            if (!globalConstraintWindowOpen(board, effect, attackerPid)) continue
            if (!matchesTarget(board, attackerPid, attackerInst, effect.constraint.attackerFilter, source.instanceId)) continue
            out.push({ source, effect, count: effect.constraint.count })
        }
    }
    return out
}

// このアタッカーをブロックするのに、ブロックするスピリット以外の回復状態のスピリット1体を疲労させる必要があるか（制約 blockExhaustSpirit・C15B-5 blockExhaustOwnSpirit）
export function blockExhaustSpiritRequired(board: Board, attackerPid: PlayerId, attackerInst: CardInstance | undefined): boolean {
    if (!attackerInst) return false
    if (activeConstraints(board, attackerPid, attackerInst).some((c) => c.type === "blockExhaustSpirit")) return true
    const globals = activeBlockExhaustOwnSpiritSources(board, attackerPid, attackerInst)
    for (const g of globals) noteCoverage(g.effect, "globalConstraint")
    return globals.length > 0
}

// 制約 blockExhaustSpirit / blockExhaustOwnSpirit で疲労コストとして選べる自分のスピリット一覧。
// blockExhaustSpirit は発生源の効果を受けない個体（【装甲】【超装甲】等）も選べない（Q11955）。
// blockExhaustOwnSpirit（C15B-5）はプレイヤー対象のため【超装甲】等を貫通し、「疲労しない」効果（spiritExhaustDenial）だけを見る（Q14492・Q14493）
export function blockExhaustSpiritCandidates(
    board: Board,
    blockerPid: PlayerId,
    blockerInstanceId: string,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): CardInstance[] {
    if (!attackerInst) return []
    const sources = activeConstraintsWithSource(board, attackerPid, attackerInst)
        .filter((e) => e.constraint.type === "blockExhaustSpirit")
        .map((e) => effectSources(board, attackerPid).find((s) => s.instanceId === e.sourceInstanceId))
    const globals = activeBlockExhaustOwnSpiritSources(board, attackerPid, attackerInst)
    if (sources.length === 0 && globals.length === 0) return []
    return board.players[blockerPid].field.spirits.filter((sp) => {
        if (sp.instanceId === blockerInstanceId || sp.isRested) return false
        const makeCause = (source: CardInstance | undefined): ExhaustCause => ({
            kind: "effect",
            source: {
                actorPid: attackerPid,
                sourceType: source !== undefined ? card(source.cardId).type : undefined,
                sourceColors: source !== undefined ? instColors(source) : undefined,
                sourceInstanceId: source?.instanceId,
                sourceCardId: source?.cardId,
                extraSourceTypes: undefined,
                scope: "area",
                pierce: null,
            },
        })
        if (!sources.every((source) => {
            const cause = makeCause(source)
            return spiritExhaustDenial(board, blockerPid, sp, cause) === null && exhaustBoardResistance(board, blockerPid, sp, cause) === null
        })) return false
        return globals.every(({ source }) => spiritExhaustDenial(board, blockerPid, sp, makeCause(source)) === null)
    })
}

// 制約 blockSpiritAllCoresToTrash の「支払い1回ぶん」を、効いている制約の数だけ並べたもの（発生源・個数つき）。
// 耐性の判定は発生源（付与したスピリット）で行うため、発生源の個体IDを運ぶ（BS37-X02 Q6066／SD34-010 Q16810・Q16811）
export function blockSpiritCoreTolls(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): { sourceInstanceId: string; count?: number }[] {
    if (!attackerInst) return []
    return activeConstraintsWithSource(board, attackerPid, attackerInst)
        .filter((e) => e.constraint.type === "blockSpiritAllCoresToTrash")
        .map((e) => ({
            sourceInstanceId: e.sourceInstanceId,
            ...(e.constraint.type === "blockSpiritAllCoresToTrash" && e.constraint.count !== undefined ? { count: e.constraint.count } : {}),
        }))
}

export function blockSpiritCoreRequired(board: Board, attackerPid: PlayerId, attackerInst: CardInstance | undefined): boolean {
    return blockSpiritCoreTolls(board, attackerPid, attackerInst).length > 0
}

// blockSpiritAllCoresToTrash でコアをトラッシュに置けるスピリット。
// コアすべて（count 省略）ではブロックするスピリット自身は除く（消滅してブロック不成立になるため）。
// count 指定時は、ブロックするスピリット自身でも Lv1 維持コア以上が残るなら支払元にできる。
// 発生源の効果を受けない個体（装甲・超装甲など）と、必要数を取り除けない個体（コア保護・下限）は選べない（Q6066・Q16810・Q16811）
export function blockSpiritCoreCandidates(
    board: Board,
    blockerPid: PlayerId,
    blockerInstanceId: string,
    attackerPid: PlayerId,
    toll: { sourceInstanceId: string; count?: number },
): CardInstance[] {
    const source = effectSources(board, attackerPid).find((s) => s.instanceId === toll.sourceInstanceId)
    return board.players[blockerPid].field.spirits.filter((sp) => {
        const need = toll.count ?? sp.cores
        if (need <= 0 || sp.cores < need) return false
        if (soulCoreToTrashBlocked(board, blockerPid) && normalCoresOn(board.players[blockerPid], sp) < need) return false
        if (sp.instanceId === blockerInstanceId && (toll.count === undefined || sp.cores - toll.count < instMinLevelCores(sp))) return false
        return (
            boardResistanceAgainst(board, blockerPid, sp, {
                op: "coreRemove",
                scope: "area",
                actorPid: attackerPid,
                ...(source !== undefined
                    ? { sourceType: card(source.cardId).type, sourceColors: instColors(source), sourceInstanceId: source.instanceId, sourceCardId: source.cardId }
                    : {}),
            }) === null &&
            coreRemovalAllowed(board, {
                ownerPid: blockerPid,
                target: sp,
                amount: need,
                cause: "effect",
                actorPid: attackerPid,
                ...(source !== undefined ? { sourceType: card(source.cardId).type } : {}),
            }) >= need
        )
    })
}

// ブロック自身のコア代償（blockRequiresSelfCoreToll・selfCoreToVoidToll・Q13447 消滅不可）の共有判定。
// 画面（canBlock）とサーバー（RuleValidator.validateBlock）が同じ関数を読む
export function blockSelfCoreTollReason(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
): string | null {
    const selfToll = blockSelfCoreTollCheck(board, blockerPid, blockerInst)
    if (selfToll.blocked) {
        return "コアをトラッシュに置けないためブロックできません"
    }
    if (
        selfToll.count > 0 &&
        ((soulCoreToTrashBlocked(board, blockerPid) ? normalCoresOn(board.players[blockerPid], blockerInst) : blockerInst.cores) < selfToll.count ||
            coreRemovalAllowed(board, { ownerPid: blockerPid, target: blockerInst, amount: selfToll.count, cause: "cost", actorPid: blockerPid }) < selfToll.count)
    ) {
        return `自分のコアが${String(selfToll.count)}個置けないためブロックできません`
    }
    const voidToll = selfCoreToVoidToll(board, blockerPid, blockerInst)
    if (voidToll.blocked) {
        return "効果を受けないためコアをボイドに置けずブロックできません"
    }
    const totalVoidToll = selfToll.voidCount + voidToll.count
    if (
        totalVoidToll > 0 &&
        (normalCoresOn(board.players[blockerPid], blockerInst) < totalVoidToll ||
            blockerInst.cores < selfToll.count + totalVoidToll ||
            coreRemovalAllowed(board, { ownerPid: blockerPid, target: blockerInst, amount: totalVoidToll, cause: "cost", actorPid: blockerPid, soulMode: "normalOnly" }) < totalVoidToll)
    ) {
        return `ボイドに置けるコアが${String(totalVoidToll)}個ないためブロックできません`
    }
    // Q13447：コアを置くと消滅するスピリットではブロックできない
    if ((selfToll.count > 0 || selfToll.voidCount > 0) && blockerInst.cores - selfToll.count - totalVoidToll < instMinLevelCores(blockerInst)) {
        return "コアを置くと消滅するためブロックできません"
    }
    return null
}

export function canBlock(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
    // ignoreRested：強制ブロック(exhaustAndForceBlock)は疲労させた直後の個体が宣言するので、疲労は理由にしない
    opts?: { ignoreRested?: boolean },
): string | null {
    return (
        cantBlockReason(board, blockerPid, blockerInst, attackerPid, attackerInst, opts) ??
        // ブロック自身のコア代償（CB07-016・Q13447 等。RuleValidator と画面で共有）
        blockSelfCoreTollReason(board, blockerPid, blockerInst) ??
        // 制約 blockReserveToTrash（トラッシュ／ボイド行き）＋期間つき reserveCoreToTrash（RuleValidator と画面で共有。WSB-2）
        (attackerInst !== undefined ? blockReserveTollReason(board, blockerPid, attackerPid, attackerInst) : null) ??
        // アタッカー側の制約（unblockableBy）
        unblockableReason(board, blockerPid, blockerInst, attackerPid, attackerInst) ??
        // 制約 blockExhaustSpirit：発生源の効果で疲労させられる回復スピリットが他にいなければブロックできない（RuleValidator と画面で共有。Q11955）
        (attackerInst !== undefined &&
        blockExhaustSpiritRequired(board, attackerPid, attackerInst) &&
        blockExhaustSpiritCandidates(board, blockerPid, blockerInst.instanceId, attackerPid, attackerInst).length === 0
            ? "疲労させるスピリットがいないためブロックできません"
            : null) ??
        // blockCost destroyOwnSpirit／blockDestroyOwnSpirit：ブロックする個体以外に破壊できる自分のスピリットが足りなければブロックできない（CB05-054・CB15-028 Q14430）
        (attackerInst !== undefined && !blockDestroyPayable(board, blockerPid, blockerInst.instanceId, attackerInst)
            ? "破壊できるスピリットがいないためブロックできません"
            : null) ??
        // blockCost heavyExhaustOwnSpirit：重疲労できる自分のスピリットが足りなければブロックできない（BS42-034-2）
        (attackerInst !== undefined && !blockHeavyExhaustPayable(board, blockerPid, blockerInst.instanceId, attackerInst)
            ? "重疲労させるスピリットがいないためブロックできません"
            : null) ??
        // blockCost spiritCoreToVoid／spiritCoreToTrash：払えるスピリットのコアが足りなければブロックできない（BS43-X02・Q7029〜Q7031。CB02-018・Q12917・Q12918）
        (attackerInst !== undefined && !blockSpiritCoreMovePayable(board, blockerPid, blockerInst.instanceId, attackerInst)
            ? "ブロックのために置くスピリットのコアが足りないためブロックできません"
            : null) ??
        // blockRequiresCount ultimateForbidden:true（BS46-X03・Q7524）：アルティメットでは何体いてもブロックできない
        (attackerInst !== undefined &&
        instKind(blockerInst) === "ultimate" &&
        activeConstraints(board, attackerPid, attackerInst).some((c) => c.type === "blockRequiresCount" && c.ultimateForbidden === true)
            ? "アルティメットではブロックできません"
            : null)
    )
}

// 「ブロックされない」で blockerInst が attackerInst をブロックできない理由（無ければ null）。
// canBlock の後半の切り出し。指定アタックの無効化判定（BS31-048-3 Q5309）もここを通す
export function unblockableReason(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): string | null {
    // レッドウォール使用中は、ブロック側がこのターン「ブロックされない」効果を無視できる
    // BS09-049炎蜥蜴クトゥグマ：このスピリットは「ブロックされない」効果を持つ相手もブロックできる
    // （継続的な制約・ターン限定の印のどちらも乗り越える。2026-08-14 ユーザー確認）
    const ignoresUnblockable =
        activeConstraints(board, blockerPid, blockerInst).some((c) => c.type === "canBlockUnblockable") ||
        timedContentsOn(board, blockerInst).some((c) => c.type === "canBlockUnblockable")
    if (attackerInst && !ignoresUnblockable && !timedPlayerRules(board, blockerPid).some((c) => c.type === "ignoreUnblockableForPid")) {
        // 期間つき効果の「ブロックされない」（1体・すべて・ブレイヴのホスト）。from があればそれに合う相手からだけ
        for (const c of timedContentsOn(board, attackerInst)) {
            if (c.type !== "unblockable") continue
            if (c.opponentOnly && blockerPid === attackerPid) continue
            // 「相手のスピリットが1体もいない間」だけ効く条件（BS25-059）。ブロック宣言のたびに見直す
            if (c.whileOpponentSpiritsNone === true && countedSpirits(board.players[attackerPid === "p1" ? "p2" : "p1"]).length > 0) continue
            // 「数えた値が atLeast 以上の間」だけ効く（BSC34-013-3。ブロック宣言のたびに見直す）。数えるのはアタッカー側の陣営
            if (c.activeWhile !== undefined && countAuraCounter(board, attackerPid, c.activeWhile.count, attackerInst) < c.activeWhile.atLeast) continue
            if (c.fromLowerLevelSelf && !(currentLevel(blockerInst).level < currentLevel(attackerInst).level)) continue
            if (c.fromMaxCostSelf && !(Math.min(...instAllCosts(blockerInst)) <= Math.max(...instAllCosts(attackerInst)))) continue
            if (c.fromMaxCoresSelf && !(blockerInst.cores <= attackerInst.cores)) continue
            if (c.from === undefined) return "このスピリットはブロックされません"
            if (matchesTarget(board, blockerPid, blockerInst, c.from)) return "このスピリットはこの相手にブロックされません"
        }
        for (const c of activeConstraints(board, attackerPid, attackerInst)) {
            if (c.type !== "unblockableBy") continue
            if (c.opponentOnly && blockerPid === attackerPid) continue
            // filter が無い unblockableBy は「すべてにブロックされない」（require* は有効かどうかの条件で、ブロッカーの絞り込みではない）。__eid は coverage:effects が足す計測用の印
            // 「[ソウルコア]が置かれていないスピリットにブロックされない」は filter:{hasSoulCore:false} で書く（部品 B）
            if (Object.keys(c).every((k) => k === "type" || k === "__eid" || k.startsWith("require"))) return "このスピリットはブロックされません"
            // filter と fromMaxBpSelf / fromMaxCoresSelf を併記したら両方に合うブロッカーだけを止める（AND）。
            // 期間つき unblockable が fromMaxBpSelf を from.maxBp に畳んで AND になるのと同じ読みで、
            // 「このスピリットのBP以下の相手のスピリットから」（BSC24-029-2）・「コアの数以下の相手のスピリットから」（CB09-045-3）の種別絞り込みに使う
            const filterOk =
                c.filter === undefined || matchesTarget(board, blockerPid, blockerInst, resolveSelfRelative(c.filter, attackerInst, board), attackerInst.instanceId)
            const bpOk = !c.fromMaxBpSelf || effectiveBp(board, blockerPid, blockerInst) <= effectiveBp(board, attackerPid, attackerInst)
            const coresOk = !c.fromMaxCoresSelf || blockerInst.cores <= attackerInst.cores
            if ((c.filter !== undefined || c.fromMaxBpSelf || c.fromMaxCoresSelf) && filterOk && bpOk && coresOk) {
                return "このスピリットはこの相手にブロックされません"
            }
            if (c.exceptHighestBpSpirit) {
                // Q22724・Q22726：相手のアルティメットは不可。疲労した最高BPスピリットも母数に含める
                if (instKind(blockerInst) === "ultimate") {
                    return "このスピリットは最もBPの高い相手のスピリットにしかブロックされません"
                }
                const oppSpirits = countedSpirits(board.players[blockerPid])
                if (oppSpirits.length === 0) {
                    return "このスピリットは最もBPの高い相手のスピリットにしかブロックされません"
                }
                const maxBp = Math.max(...oppSpirits.map((s) => effectiveBp(board, blockerPid, s)))
                if (effectiveBp(board, blockerPid, blockerInst) < maxBp) {
                    return "このスピリットは最もBPの高い相手のスピリットにしかブロックされません"
                }
            }
        }
    }
    return null
}

// 指定アタック（canDirectAttack）の対象条件に、指定された相手スピリットが合致するか。
// サーバー（validateAttack）は拒否理由の文字列を、クライアントは対象ハイライトの可否を
// この同一実装から得る（合致すれば null）。targetMinBp判定にはBoardと対象の持ち主pidが必要
export function matchesDirectedAttackFilter(
    filter: DirectAttackFilter,
    target: CardInstance,
    board: Board,
    targetPid: PlayerId,
    // 指定する側（アタッカー）。渡すと**その効果を受けない個体は指定できない**
    // （2026-09-06 ユーザー確認：指定アタックは【装甲】/【重装甲】で防がれ、指定できない）
    attacker?: { pid: PlayerId; inst: CardInstance },
): string | null {
    // 守る側の効果で指定させている個体（onlyInstanceIds）は、アタッカーの効果で指定されるのではないので耐性を見ない（CB07-024・BSC21-008）
    const eligibilityError = (cand: CardInstance): string | null => {
        if (attacker && !filter.onlyInstanceIds?.includes(cand.instanceId)) {
            const resisted = boardResistanceAgainst(board, targetPid, cand, {
                actorPid: attacker.pid,
                op: "other",
                scope: "targeted",
                sourceType: card(attacker.inst.cardId).type,
                sourceColors: colorlessWhenAttacking(board, attacker.pid, attacker.inst) ? [] : instColors(attacker.inst),
                ...(filter.ignoresArmor ? { pierce: { notStoppedBy: ALL_ARMOR_NAMES } } : {}),
            })
            if (resisted) return "このスピリットは効果を受けないため指定できません"
        }
        // 「ブロックできない」スピリットは指定できない（Q320・Q331。「できない」効果が優先）。
        // 疲労は理由にしない。アタッカー側の「ブロックされない」はここでは見ない（従来どおり指定できる）
        if (cantBlockReason(board, targetPid, cand, attacker?.pid ?? targetPid, attacker?.inst, { ignoreRested: true }) !== null) {
            return "このスピリットはブロックできないため指定できません"
        }
        // ブロックに支払いが要るアタッカーは指定できない（Q330「相手のスピリットはブロックできない状態なので、指定アタックできません」）
        if (attacker && blockPaymentRequired(board, attacker.pid, attacker.inst, cand)) {
            return "このアタッカーはブロックに支払いが必要なため指定できません"
        }
        return null
    }
    const selfErr = eligibilityError(target)
    if (selfErr !== null) return selfErr
    if (instKind(target) === "ultimate" && !filter.includeUltimate) return "アルティメットは指定できません"
    if (filter.ultimateOnly && instKind(target) !== "ultimate") return "アルティメットしか指定できません"
    if (filter.onlyInstanceIds && !filter.onlyInstanceIds.includes(target.instanceId)) {
        return "相手の効果により、指定されたスピリットしか指定できません"
    }
    // BS12-008 グランド・ドラグキャッスル：相手のフィールドで最もBPの高いスピリットしか指定できない
    if (filter.targetHighestBp) {
        const maxBp = Math.max(
            ...board.players[targetPid].field.spirits.map((s) => effectiveBp(board, targetPid, s)),
        )
        if (effectiveBp(board, targetPid, target) < maxBp) {
            return "最もBPの高いスピリットしか指定できません"
        }
    }
    // CB07-041 ヴィカラーラモン・CB13-040（Q14189）：ブロックできない・効果を受けないスピリットを除いて最もコストの高いスピリットのみ指定できる（同値が複数ならどれも指定できる）
    if (filter.targetHighestCost) {
        const eligible = board.players[targetPid].field.spirits.filter((s) => eligibilityError(s) === null)
        if (eligible.length > 0) {
            const maxCost = Math.max(...eligible.flatMap((s) => instAllCosts(s)))
            if (Math.max(...instAllCosts(target)) < maxCost) {
                return "最もコストの高いスピリットしか指定できません"
            }
        }
    }
    // FCB08-17（CB08-065・Q13619）：ブロックできない・効果を受けないスピリットを除いて最もコストの低いスピリットのみ指定できる
    if (filter.targetLowestCost) {
        const eligible = board.players[targetPid].field.spirits.filter((s) => eligibilityError(s) === null)
        if (eligible.length > 0) {
            const minCost = Math.min(...eligible.flatMap((s) => instAllCosts(s)))
            if (Math.min(...instAllCosts(target)) > minCost) {
                return "最もコストの低いスピリットしか指定できません"
            }
        }
    }
    // BS11-X02 滅神星龍ダークヴルム・ノヴァ：相手の**合体スピリット**しか指定できない
    if (filter.targetCombinedOnly && !instIsCombined(target)) {
        return "相手の合体スピリットしか指定できません"
    }
    if (filter.targetFilter === "rested" && !target.isRested) return "疲労状態のスピリットしか指定できません"
    if (filter.targetFilter === "singleCore" && target.cores !== 1) return "コア1個のスピリットしか指定できません"
    if (filter.targetFilter === "recovered" && target.isRested) return "回復状態のスピリットしか指定できません"
    if (filter.targetFilter === "hasSummonTrigger" && !instHasTriggerEffect(target, "onSummon")) return "『召喚時』効果を持つスピリットしか指定できません"
    if (
        filter.targetMinBp !== undefined &&
        effectiveBp(board, targetPid, target) < filter.targetMinBp
    ) {
        return `BP${filter.targetMinBp}以上のスピリットしか指定できません`
    }
    // targetMinBp の鏡（BS24-079：BP6000以下のみ指定できる）
    if (
        filter.targetMaxBp !== undefined &&
        effectiveBp(board, targetPid, target) > filter.targetMaxBp
    ) {
        return `BP${filter.targetMaxBp}以下のスピリットしか指定できません`
    }
    if (
        filter.targetMinCores !== undefined &&
        target.cores < filter.targetMinCores
    ) {
        return `コア${filter.targetMinCores}個以上のスピリットしか指定できません`
    }
    if (
        filter.targetMaxCores !== undefined &&
        target.cores > filter.targetMaxCores
    ) {
        return `コア${filter.targetMaxCores}個以下のスピリットしか指定できません`
    }
    // BS05天焦がす大聖火Lv2：コスト5以上のみ指定できる（道化師クランの付与コストも見る）
    if (
        filter.targetMinCost !== undefined &&
        !instMatchesCostFilter(target, { min: filter.targetMinCost })
    ) {
        return `コスト${filter.targetMinCost}以上のスピリットしか指定できません`
    }
    // EX006輝星龍ジークヴルム・デネブ：コスト4以下のみ指定できる（付与コストも見る）
    if (
        filter.targetMaxCost !== undefined &&
        !instMatchesCostFilter(target, { max: filter.targetMaxCost })
    ) {
        return `コスト${filter.targetMaxCost}以下のスピリットしか指定できません`
    }
    return null
}

// 必ず指定アタック（canDirectAttack.mandatory。X13-13）の指定先候補：指定できる相手のスピリット。mandatory でなければ空。
// 候補が1体でもあれば、指定せずにアタックすることは拒否される（validateAttack）。AI の合法手もこの候補から指定アタックを作る
export function mandatoryDirectAttackTargetIds(board: Board, pid: PlayerId, inst: CardInstance): string[] {
    const filter = directAttackFilter(board, pid, inst)
    if (!filter?.mandatory) return []
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    return board.players[oppPid].field.spirits
        .filter((t) => matchesDirectedAttackFilter(filter, t, board, oppPid, { pid, inst }) === null)
        .map((t) => t.instanceId)
}

// BS31-004-1 で指定され、いまブロックできる防御側の個体 ID 列（宣言済みの個体は除く）。
// 疲労状態は理由にしない。指定個体が全員ブロックできなくなったら空＝指定は消えたものとして扱う。
// サーバー（RuleValidator.designatedBlockers）とクライアント（infoPanels.activeDesignatedBlockerIds）の双方から呼ぶ
export function designatedBlockerIds(board: Board, defenderPid: PlayerId, attackerPid: PlayerId): string[] {
    const ids = board.battle?.designatedBlockerIds ?? []
    if (ids.length === 0 || !board.battle) return []
    const attacker = findCombatant(board.players[attackerPid], board.battle.attackerInstanceId)
    const declared = board.battle.pendingBlockerIds ?? []
    return ids.filter((id) => {
        if (declared.includes(id)) return false
        const sp = battlers(board.players[defenderPid]).find((s) => s.instanceId === id)
        if (!sp) return false
        return (
            currentLevel(sp).level >= 1 &&
            !instCostCantAct(board, sp) &&
            !instSingleCoreCantAct(board, defenderPid, sp) &&
            canBlock(board, defenderPid, sp, attackerPid, attacker, { ignoreRested: true }) === null
        )
    })
}

// 「可能なら必ずブロックする」義務の共通判定（期間つき timedContent mustBlock と常在 constraint mustBlock）。
// designated＝その個体でしかブロックできない（期間つき。26RSD03-007）。
// anyBlock＝ブロック自体が必須だが、ほかの回復スピリットでブロックしてもよい（常在。BSC26-041・Q12003）。
// どちらも、いまその個体でブロックできるときだけ義務が掛かる。ブロックに追加の支払いが要る間は
// 支払いが任意なので強制しない。サーバー（RuleValidator）と画面（infoPanels）の双方から呼ぶ
export function mustBlockDuty(
    board: Board,
    defenderPid: PlayerId,
): { designatedIds: string[]; anyBlockIds: string[] } {
    const empty = { designatedIds: [], anyBlockIds: [] }
    if (!board.battle) return empty
    const { attackerPid } = battleSides(board)
    const attacker = findCombatant(board.players[attackerPid], board.battle.attackerInstanceId)
    if (
        blockPayCost(board, attackerPid, attacker) > 0 ||
        blockReserveToTrashCount(board, attackerPid, attacker) > 0 ||
        blockFieldCoreTollCount(board, attacker) > 0 ||
        blockExhaustSpiritRequired(board, attackerPid, attacker) ||
        blockHeavyExhaustRequired(board, attacker) ||
        blockSpiritCoreRequired(board, attackerPid, attacker) ||
        blockSpiritCoreMoveRequired(board, attacker)
    ) {
        return empty
    }
    const canBlockNow = (s: CardInstance): boolean =>
        currentLevel(s).level >= 1 &&
        !instCostCantAct(board, s) &&
        canBlock(board, defenderPid, s, attackerPid, attacker) === null
    const defenders = battlers(board.players[defenderPid])
    return {
        designatedIds: defenders
            .filter((s) => timedContentsOn(board, s).some((c) => c.type === "mustBlock") && canBlockNow(s))
            .map((s) => s.instanceId),
        anyBlockIds: defenders
            .filter(
                (s) =>
                    activeConstraints(board, defenderPid, s).some((c) => c.type === "mustBlock") && canBlockNow(s),
            )
            .map((s) => s.instanceId),
    }
}
