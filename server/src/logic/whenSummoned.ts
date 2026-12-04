// 「この効果で〜が召喚されたとき」（summon.whenSummoned）。召喚できたカードが条件に合うとき、召喚されたカードの『召喚時』と
// 同じ列に、発生源の誘発として並べる（2026-12-03 ユーザー：ターンプレイヤーが順を決める。効果の中の召喚は出口の列 derivedItems に積む）
import type { CardInstance, EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import { getCard } from "./GameState"
import { heldEffectId, holdDerived } from "./derivedSettle"
import { runActionFrame } from "./choice"
import { matchesPick } from "./actions/revealAction"

type WhenSummoned = NonNullable<Extract<EffectAction, { type: "summon"; from: "hand" }>["whenSummoned"]>

export function whenSummonedApplies(w: WhenSummoned, summonedCardId: string): boolean {
    return w.familyFilter === undefined || matchesPick(summonedCardId, { family: w.familyFilter })
}

export function queueWhenSummoned(state: GameState, owner: PlayerId, self: CardInstance, sourceName: string, w: WhenSummoned): void {
    const effectId = heldEffectId(state)
    const frame: Extract<ResumeFrame, { kind: "action" }> = {
        kind: "action",
        selfInstanceId: self.instanceId,
        actorPid: owner,
        action: w.action,
        sourceInstanceId: self.instanceId,
        ...(effectId !== undefined ? { effectId, levelRecheck: { instanceId: self.instanceId, effectId } } : {}),
        ...(w.optional ? { confirmPrompt: `${sourceName}：召喚されたことで続きの効果を発揮しますか？` } : {}),
    }
    // 効果の外なら召喚時の列も先に解決済みなので、その場で解決する
    if (effectId === undefined) {
        runActionFrame(state, owner, frame)
        return
    }
    holdDerived(state, effectId, [{
        key: `${owner}:${self.cardId}:whenSummoned`,
        label: `${state.players[owner].name}の${getCard(self.cardId).name}`,
        frame,
        run: () => runActionFrame(state, owner, frame),
    }])
}
