// （BS19。色ごとに1種・同じ記述は重なる：Q754・Q755）。
// keyword エントリの kyoka 欄が効果の種類（赤=bpDestroy・紫=coreRemove・緑=exhaust・白=refresh・黄=bpMinus・青=deckMill）。
// カードの色ではなく効果の種類で効くので、既存の弾の効果（マジック・ネクサス・バーストも）にも乗る（Q758）
import { entryActive } from "./effectStop"
import { checkAuraCondition, countAuraCounter } from "./bp"
import { noteCoverage } from "../coverage"
import type { CardInstance, CardType, EffectDef, PlayerId } from "../../server/src/type"
import type { Board} from "../board"
import { card} from "../cardDb"
import { currentLevel, effectSources, instEffectsSuppressed, instKind, battlers} from "./level"
import { hasGlobalConstraint} from "./constraints"
import { continuousKeywordGrantCount} from "./keywordState"
import { matchesTarget } from "./targetFilter"

// の対象になる効果の種類（effectDef.ts の keyword エントリの kyoka 欄と同じ値）
export type KyokaKind = "bpDestroy" | "coreRemove" | "exhaust" | "refresh" | "bpMinus" | "deckMill"

// 効果の使用者（発生源の持ち主）pid の（種類 kind）の数。effectSources＝発生源のうち
// Lv・whileCombined を満たし、効果が止められていないもの（仮想発生源も含む）
// srcType が ultimate のとき、exceptUltimate の（「アルティメット以外の自分の…」）は数えない
export function kyokaBonus(board: Board, pid: PlayerId, kind: KyokaKind, srcType?: CardType): number {
// BS21-053 Lv2：発生源の持ち主の相手のは発揮されない
if (hasGlobalConstraint(board, "opponentKyokaSuppressed", (_e, srcPid) => srcPid!== pid)) return 0
let total = 0
for (const source of effectSources(board, pid)) {
const level = currentLevel(source).level
for (const effect of card(source.cardId).effects) {
if (effect.kind!== "keyword" || effect.keyword!== "kyoka" || effect.kyoka!== kind) continue
if (effect.exceptUltimate && srcType === "ultimate") continue
if (!entryActive(board, pid, source, effect, level)) continue
noteCoverage(effect, "keyword")
total++
}
}
// 継続付与（keywordGrant）で与えられた：付与先1体につき1つ。同じ付与が複数あっても1体1つに丸める
for (const target of battlers(board.players[pid])) {
if (instEffectsSuppressed(target)) continue
if (continuousKeywordGrantCount(board, pid, target, "kyoka", kind, srcType === "ultimate") > 0) total++
}
return total
}

// 自分の「BP-効果」への上乗せの合計（【強化】（黄）×1000＋bpMinusBonus の amount 合計）。
// 読むのは actions/buff.ts（bpMinus）と actions/timedEffect.ts（bp の負の量）の2か所だけ。
// bpMinusBonus は【強化】ではないので opponentKyokaSuppressed では止まらない
export function bpMinusBonusTotal(board: Board, pid: PlayerId, srcType?: CardType): number {
    let total = kyokaBonus(board, pid, "bpMinus", srcType) * 1000
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "bpMinusBonus") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.condition !== undefined && !checkAuraCondition(board, pid, effect.condition, source)) continue
            noteCoverage(effect, "bpMinusBonus")
            total += effect.counter !== undefined ? countAuraCounter(board, pid, effect.counter, source, srcType) * effect.amount : effect.amount
        }
    }
    return total
}

// 【強化】ではない「コア除去効果」の個数加算（F54B-4・BS54-015）。
// opponentKyokaSuppressed には掛からない。行き先 dest（リザーブ→トラッシュ置換後の実際の行き先）が
// effect.to に含まれるときだけ加算する。合体中ブレイヴが self ならホスト個体へ揃えて判定する
export function coreRemoveBonusTotal(
    board: Board,
    pid: PlayerId,
    dest: "reserve" | "trash" | "void" | "life",
    sourceInst?: CardInstance | null,
): number {
    if (dest !== "reserve" && dest !== "trash") return 0
    const hostId = sourceInst?.braveCombined === true
        ? (battlers(board.players[pid]).find((b) => b.braveRefs?.some((r) => r.instanceId === sourceInst.instanceId))?.instanceId ?? sourceInst.instanceId)
        : sourceInst?.instanceId
    let total = 0
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "coreRemoveBonus") continue
            if (effect.scope !== "self") continue
            if (!effect.to.includes(dest)) continue
            if (hostId === undefined || source.instanceId !== hostId) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.condition !== undefined && !checkAuraCondition(board, pid, effect.condition, source)) continue
            noteCoverage(effect, "coreRemoveBonus")
            total += effect.amount
        }
    }
    return total
}

export interface OptionalCoreRemoveBonusEntry {
    cardId: string
    effectId: string
    name: string
    amount: number
    key: string
    effect: Extract<EffectDef, { kind: "coreRemoveBonus"; scope: "ownAll" }>
}

// F54B-4 拡張（BS55-024・Q8633）：任意かつ同名ターン1回の coreRemoveBonus（scope:"ownAll"）候補一覧。
// 同名で1回なので同じカード名＋効果番号は重複排除して返す。使わなければターン1回を消費しない
export function optionalCoreRemoveBonuses(
    board: Board,
    pid: PlayerId,
    dest: "reserve" | "trash" | "void" | "life",
    sourceInst?: CardInstance | null,
): OptionalCoreRemoveBonusEntry[] {
    if (dest !== "reserve" && dest !== "trash") return []
    if (sourceInst == null) return []
    const hostInst = sourceInst.braveCombined === true
        ? (battlers(board.players[pid]).find((b) => b.braveRefs?.some((r) => r.instanceId === sourceInst.instanceId)) ?? sourceInst)
        : sourceInst
    if (instKind(hostInst) !== "spirit") return []
    const me = board.players[pid]
    const seen = new Set<string>()
    const out: OptionalCoreRemoveBonusEntry[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "coreRemoveBonus" || effect.scope !== "ownAll") continue
            if (!effect.to.includes(dest)) continue
            if (board.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
            if (effect.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.condition !== undefined && !checkAuraCondition(board, pid, effect.condition, source)) continue
            if (!matchesTarget(board, pid, hostInst, effect.sourceFilter)) continue
            const name = card(source.cardId).name
            const key = name + effect.id.slice(effect.id.lastIndexOf("-e"))
            if (seen.has(key)) continue
            if (me.onceByNameUsed?.[key] === board.turn) continue
            seen.add(key)
            out.push({ cardId: source.cardId, effectId: effect.id, name, amount: effect.amount, key, effect })
        }
    }
    return out
}
