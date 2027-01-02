// C15B-14（CB15-074 サバイブ）：自分の条件に合うスピリット1体を手札に戻すことで、手札にある「戻したスピリットのカード名」と指定の言葉の両方を
// カード名に含むスピリットカード1枚を、コストを支払わずに召喚する。
// ここでするのは「どのスピリットを戻すか」だけ。戻す・召喚するのは、【進化】などと同じ共通の処理（pay の return → moveCards の summon）に任せる
// （場から直接抜くと、合体中のブレイヴを残すかの確認・「手札に戻ったとき」・煌臨元カードの行き先が抜ける。2027-01-02）
import { instPrimaryName, matchesTarget } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import type { CardPick } from "../../type"
import { requestActivationConfirm, requestChoice, resolveAction } from "../EffectModules"
import { log } from "../GameState"
import { targetableSpirits } from "../targeting"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionHandler, ActionRegistry } from "./types"

const returnSpiritAndSummonByNameHandler: ActionHandler<"returnSpiritAndSummonByName"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, srcColors, srcType } = ctx
    const filter = normalizeFilter(ctx, { filter: action.returnFilter })
    if (filter === SELF_REQUIRED) return
    const pickFor = (name: string): CardPick => ({ cardType: "spirit", nameIncludesAll: [name, action.summonAlsoIncludes] })
    // 召喚できるカードが手札にあるスピリットだけを選べる（戻すことで召喚する効果なので、召喚できないなら戻せない）
    const eligible = targetableSpirits(
        state,
        owner,
        (s) => matchesTarget(state, owner, s, filter, self?.instanceId) && state.players[owner].hand.some((id) => matchesPick(id, pickFor(instPrimaryName(s)), undefined, undefined, state, owner, "hand")),
    )
    if (eligible.length === 0) {
        log(state, `${sourceName}：手札に戻して召喚できる組み合わせがなかった。`)
        return
    }
    if (action.optional && state.interactiveTargets && !action.confirmed) {
        requestActivationConfirm(state, owner, `${sourceName}：自分のスピリット1体を手札に戻して「${action.summonAlsoIncludes}」を召喚しますか？`, { ...action, confirmed: true }, self, undefined, { sourceCardId })
        return
    }
    if (ctx.targetInstanceId === undefined && state.interactiveTargets && eligible.length >= 2) {
        requestChoice(state, owner, `${sourceName}：手札に戻す自分のスピリット1体を選んでください`, eligible.map((s) => s.instanceId), false, { ...action, confirmed: true }, self)
        return
    }
    const chosen = eligible.find((s) => s.instanceId === ctx.targetInstanceId) ?? eligible[0]!
    resolveAction(
        state,
        owner,
        chosen,
        {
            type: "pay",
            costOnly: true,
            cost: { type: "return", to: "hand", target: "self" },
            then: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: pickFor(instPrimaryName(chosen)) },
        },
        undefined,
        srcColors,
        srcType,
        undefined,
        undefined,
        sourceCardId,
    )
}

export default {
    returnSpiritAndSummonByName: returnSpiritAndSummonByNameHandler,
} satisfies Partial<ActionRegistry>
