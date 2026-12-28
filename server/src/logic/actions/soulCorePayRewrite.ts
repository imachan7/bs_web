// F3435-21（BSC35-X02・Q12433）：pay の「このスピリットの[ソウルコア]をトラッシュに置く」コストを
// 「Nコスト支払う」へ書き換える処理（pay.ts から 1 呼び出しで使う）
import type { CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { canPayRewrittenSoulCoreCost, isSelfSoulCoreToTrashCost, selfSoulCoreToTrashRewriteOption } from "../../../../shared/rules/soulCorePayRewrite"
import { getCard, log } from "../GameState"

export type SoulCorePayRewriteResult =
    | { status: "none" }
    | { status: "ask"; labels: string[] }
    | { status: "rewritten"; cost: EffectAction }

export function canPaySelfSoulCoreRewrite(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    cost: EffectAction,
    soulPaidAsIf: boolean,
): boolean {
    if (soulPaidAsIf || !isSelfSoulCoreToTrashCost(cost)) return false
    const opt = selfSoulCoreToTrashRewriteOption(state, owner, self)
    return opt !== null && canPayRewrittenSoulCoreCost(state, owner, opt.payCost)
}

export function resolveSelfSoulCorePayRewrite(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    cost: EffectAction,
    sourceName: string,
    soulPayable: boolean,
    chosenOption: string | undefined,
): SoulCorePayRewriteResult {
    if (!isSelfSoulCoreToTrashCost(cost)) return { status: "none" }
    const rewrite = selfSoulCoreToTrashRewriteOption(state, owner, self)
    if (rewrite === null) return { status: "none" }
    const costPayable = canPayRewrittenSoulCoreCost(state, owner, rewrite.payCost)
    const soulLabel = "[ソウルコア]をトラッシュに置く"
    const costLabel = `${rewrite.payCost}コスト支払う`
    let via: "soulCore" | "cost" | undefined
    if (chosenOption === soulLabel) via = "soulCore"
    else if (chosenOption === costLabel) via = "cost"
    if (via === undefined) {
        if (soulPayable && costPayable && state.interactiveTargets) return { status: "ask", labels: [soulLabel, costLabel] }
        via = soulPayable ? "soulCore" : costPayable ? "cost" : "soulCore"
    }
    if (via !== "cost") return { status: "none" }
    noteCoverage(rewrite.effect, "selfSoulCoreToTrashRewrite")
    log(state, `${getCard(rewrite.source.cardId).name}の効果で、${sourceName}の支払いを${rewrite.payCost}コスト支払いに変更した。`)
    return { status: "rewritten", cost: { type: "removeCores", from: ["reserve"], count: rewrite.payCost, to: "trash" } }
}
