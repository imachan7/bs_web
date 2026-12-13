// 対象プレイヤーの手札（先に非公開）とフィールド（スピリット/アルティメット/ネクサスを待機状態）を
// 戻される側が順番を決めてデッキの下に戻す（BS32-029-2・Q5410・Q5412・Q29480）
import type { ActionHandler, ActionRegistry } from "./types"
import { attemptOf } from "./filter"
import { flushBounces, markBounce, resistanceAgainst } from "../EffectModules"
import { getCard, log, suspend } from "../GameState"
import { markNexusBounce } from "../returnMoveOrder"
import { handImmuneFor } from "../../../../shared/rules/handImmunity"
import { isWaiting } from "../../../../shared/rules/waiting"
import { battlers } from "../../../../shared/rules"

const returnFieldAndHandToDeckBottomHandler: ActionHandler<"returnFieldAndHandToDeckBottom"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, chosenCardIndex } = ctx
    const targetPid = action.targetPid ?? opp
    const player = state.players[targetPid]

    // Step 1: 手札は待機状態がないため、先に非公開で戻される側が順番を決めてデッキの下に戻す（Q29480）
    const handImmune = targetPid !== owner && handImmuneFor(state, targetPid, srcType)
    if (handImmune) {
        if (player.hand.length > 0) log(state, `${sourceName}：${player.name}の手札は効果を受けなかった。`)
    } else if (player.hand.length > 0) {
        const picked = chosenCardIndex !== undefined ? [...(action.pickedHandIndices ?? []), chosenCardIndex] : (action.pickedHandIndices ?? [])
        const remaining = player.hand.map((_, i) => i).filter((i) => !picked.includes(i))
        if (state.interactiveTargets && remaining.length >= 2) {
            suspend(state, {
                pid: targetPid,
                kind: "card",
                prompt: `${sourceName}：デッキの下に戻す手札の順番を選んでください（${picked.length + 1}/${player.hand.length}枚目）`,
                candidates: [],
                cardZone: "hand",
                cardOwner: targetPid,
                cardIndices: remaining,
                optional: false,
                action: { ...action, targetPid, pickedHandIndices: picked },
                selfInstanceId: self ? self.instanceId : null,
                ...(targetPid !== owner ? { actorPid: owner } : {}),
            })
            return
        }
        const finalIndices = [...picked, ...remaining]
        const movedIds = finalIndices.map((i) => player.hand[i]!)
        for (const i of [...finalIndices].sort((a, b) => b - a)) player.hand.splice(i, 1)
        for (const id of movedIds) player.deck.push(id)
        log(state, `${player.name}は手札${movedIds.length}枚をデッキの下に戻した。`)
    }

    // Step 2: フィールドのスピリット/アルティメット/ネクサスを戻す待機状態にする。
    // 待機時誘発の解決後に残ったカードを戻される側が順番を決めてデッキの下へ戻す（Q29480）
    const attempt = attemptOf(ctx, "bounce", "area")
    for (const inst of battlers(player)) {
        if (isWaiting(inst)) continue
        const resisted = resistanceAgainst(state, targetPid, inst, attempt)
        if (resisted) {
            log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
            continue
        }
        markBounce(state, targetPid, inst, "deckBottom", sourceName, { orderAfterTriggers: true, orderChooser: targetPid })
    }
    for (const inst of player.field.nexuses) {
        if (isWaiting(inst)) continue
        const resisted = resistanceAgainst(state, targetPid, inst, attempt)
        if (resisted) {
            log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
            continue
        }
        markNexusBounce(state, targetPid, inst, "deckBottom", { orderAfterTriggers: true, orderChooser: targetPid })
    }
    flushBounces(state)
}

const handlers = {
    returnFieldAndHandToDeckBottom: returnFieldAndHandToDeckBottomHandler,
} satisfies Partial<ActionRegistry>

export default handlers
