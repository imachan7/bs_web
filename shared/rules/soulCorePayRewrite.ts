// 系統：「詩姫」を持つ自分のスピリットの「このスピリットの[ソウルコア]をトラッシュに置く」効果を
// 「Nコスト支払う」に変更できる継続効果（F3435-21・BSC35-X02・Q12433）の共通判定。
// pay（サーバー・共有判定＝画面選択肢含む）・magicNegate・keywordRevealCostMod がすべてこの1関数を読む
import type { Board } from "../board"
import type { CardData, CardInstance, EffectAction, PlayerId } from "../../server/src/type"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources, instKind } from "./level"
import { matchesTarget } from "./targetFilter"
import { costPayPlan } from "./coreGate"

export type SelfSoulCoreToTrashRewriteOption = {
    source: CardInstance
    effect: Extract<CardData["effects"][number], { kind: "selfSoulCoreToTrashRewrite" }>
    payCost: number
}

// 「このスピリットの[ソウルコア]をトラッシュに置く」コスト（pay の moveSoulCore from:"self" to:"trash"）か
export function isSelfSoulCoreToTrashCost(cost: EffectAction): boolean {
    return cost.type === "moveSoulCore" && cost.from === "self" && cost.to === "trash"
}

// 対象スピリットの「このスピリットの[ソウルコア]をトラッシュに置く」を「Nコスト支払う」に変更できる効果を探す。
// 発生源がスピリットでない場合（アルティメット・ネクサス等）や、《煌臨》のような自スピリット指定以外の経路は対象外（Q12433）
export function selfSoulCoreToTrashRewriteOption(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
): SelfSoulCoreToTrashRewriteOption | null {
    if (self === null || instKind(self) !== "spirit") return null
    let best: SelfSoulCoreToTrashRewriteOption | null = null
    for (const src of effectSources(board, owner)) {
        const lv = currentLevel(src).level
        for (const e of card(src.cardId).effects) {
            if (e.kind !== "selfSoulCoreToTrashRewrite") continue
            if (!entryActive(board, owner, src, e, lv)) continue
            if (e.phase !== undefined && board.phase !== e.phase) continue
            if (e.turn === "own" && owner !== board.turnPlayer) continue
            if (e.turn === "opponent" && owner === board.turnPlayer) continue
            if (!matchesTarget(board, owner, self, e.filter, src.instanceId)) continue
            if (best === null || e.payCost < best.payCost) {
                best = { source: src, effect: e, payCost: e.payCost }
            }
        }
    }
    return best
}

// 変更先の「Nコスト支払う」が現在支払えるか（リザーブ＋フィールドのコアから払える。Q12433）
export function canPayRewrittenSoulCoreCost(
    board: Board,
    owner: PlayerId,
    payCost: number,
): boolean {
    return costPayPlan(board, owner, payCost, undefined, false) !== null
}
