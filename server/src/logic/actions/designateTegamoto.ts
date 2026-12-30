// F1012-29（CB12-011-2）：手元の表向きカード1枚を動かさずに指定し、lastMoved に載せる。
// 後続の destroy（filter.maxCostAsLast 等）が直前に指定したカードのコストを参照する。
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, suspend } from "../GameState"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import { recordMoved } from "../record"

const designateTegamotoCardHandler: ActionHandler<"designateTegamotoCard"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, chosenCardIndex } = ctx
    const zonePid = action.side === "opponent" ? opp : owner
    const zone = state.players[zonePid].tegamoto
    const candidates = zone
        .map((cardId, i) => ({ cardId, i }))
        .filter(({ cardId }) => !tegamotoImmuneFor(state, zonePid, owner, { kind: "card", cardId, faceDown: false }))
        .map(({ i }) => i)

    if (candidates.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：指定できる手元のカードがなかった。`)
        return
    }

    const commit = (idx: number): void => {
        const cardId = zone[idx]
        if (cardId === undefined) {
            recordMoved(state, [])
            return
        }
        recordMoved(state, [cardId])
        log(state, `${sourceName}：${state.players[zonePid].name}の手元の「${getCard(cardId).name}」（コスト${getCard(cardId).cost}）を指定した。`)
    }

    if (chosenCardIndex !== undefined) {
        if (candidates.includes(chosenCardIndex)) commit(chosenCardIndex)
        else recordMoved(state, [])
        return
    }

    if (candidates.length === 1) {
        commit(candidates[0]!)
        return
    }

    if (state.interactiveTargets) {
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: `${sourceName}：指定する${state.players[zonePid].name}の手元のカードを選んでください`,
            candidates: [],
            cardZone: "tegamoto",
            cardOwner: zonePid,
            cardIndices: candidates,
            optional: false,
            action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }

    // 非対話：コストが最も高いカードを選ぶ（後続の maxCostAsLast の範囲が最大になる）
    const best = candidates.reduce((b, i) => (getCard(zone[i]!).cost > getCard(zone[b]!).cost ? i : b), candidates[0]!)
    commit(best)
}

const handlers = {
    designateTegamotoCard: designateTegamotoCardHandler,
} satisfies Partial<ActionRegistry>

export default handlers
