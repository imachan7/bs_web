// （BS19。色ごとに1種・同じ記述は重なる：Q754・Q755）。
// keyword エントリの kyoka 欄が効果の種類（赤=bpDestroy・紫=coreRemove・緑=exhaust・白=refresh・黄=bpMinus・青=deckMill）。
// カードの色ではなく効果の種類で効くので、既存の弾の効果（マジック・ネクサス・バーストも）にも乗る（Q758）
import { entryActive } from "./effectStop"
import { checkAuraCondition } from "./bp"
import { noteCoverage } from "../coverage"
import type { CardType, PlayerId} from "../../server/src/type"
import type { Board} from "../board"
import { card} from "../cardDb"
import { currentLevel, effectSources, instEffectsSuppressed, battlers} from "./level"
import { hasGlobalConstraint} from "./constraints"
import { continuousKeywordGrantCount} from "./keywordState"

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
            total += effect.amount
        }
    }
    return total
}
