// 対象プレイヤーの手札（先に非公開）とフィールド（スピリット/アルティメット/ネクサスを待機状態）を
// 戻される側が順番を決めてデッキの下に戻す（BS32-029-2・Q5410・Q5412・Q29480）
import type { ActionHandler, ActionRegistry } from "./types"
import { attemptOf } from "./filter"
import { flushBounces, markBounce, resistanceAgainst } from "../EffectModules"
import { getCard, log, suspend } from "../GameState"
import { markNexusBounce } from "../returnMoveOrder"
import { redirectedTargetId, settleTargets } from "../designation"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { isWaiting } from "../../../../shared/rules/waiting"
import { battlers } from "../../../../shared/rules"
import { takeManyFromHand } from "../zones/hand"

const returnFieldAndHandToDeckBottomHandler: ActionHandler<"returnFieldAndHandToDeckBottom"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, chosenOrder } = ctx
    const targetPid = action.targetPid ?? opp
    const player = state.players[targetPid]
    const attempt = attemptOf(ctx, "bounce", "area")

    // Step 0: 手札を戻す前に、フィールドの対象について付け替え／【影武者】を解決する（Q5411・Q955）。
    // 手札は対象にとる効果ではないため、付け替えても手札自体は Step 1 で通常どおりデッキの下に戻る（Q961）
    let fieldLimitIds: string[] | undefined = action.picked && !action.picked.settled ? action.picked.ids : undefined
    let nextPicked = action.picked
    if (action.pickedHandIndices === undefined && fieldLimitIds === undefined) {
        const allFieldIds = [
            ...battlers(player).filter((inst) => !isWaiting(inst)).map((inst) => inst.instanceId),
            ...player.field.nexuses.filter((inst) => !isWaiting(inst)).map((inst) => inst.instanceId),
        ]
        const settled = settleTargets(ctx, action, allFieldIds, allFieldIds, attempt)
        if (settled === null) return
        const redirected = redirectedTargetId(ctx, action) !== undefined
        if (redirected) {
            fieldLimitIds = settled
            nextPicked = { ids: settled, passed: [], failed: [], ...(action.picked?.redirectedTo !== undefined ? { redirectedTo: action.picked.redirectedTo } : {}) }
        }
    }

    // Step 1: 手札は待機状態がないため、先に非公開で戻される側が順番を決めてデッキの下に戻す（Q29480）
    const handImmune = targetPid !== owner && handImmuneFor(state, targetPid, srcType)
    if (handImmune) {
        if (player.hand.length > 0) log(state, `${sourceName}：${player.name}の手札は効果を受けなかった。`)
    } else if (player.hand.length > 0) {
        const immuneHandIds = targetPid !== owner ? player.hand.filter((id) => handCardSelfImmune(state, targetPid, id)) : []
        if (immuneHandIds.length > 0) {
            log(state, `${sourceName}：${player.name}は相手の効果を受けない手札「${immuneHandIds.map((id) => getCard(id).name).join("、")}」を公開した。`)
        }
        // 手札の順番は1回で全部受ける（#1784。先に選んだカードが下寄り）
        const picked = chosenOrder !== undefined ? chosenOrder.map(Number).filter((i) => i >= 0 && i < player.hand.length && !(targetPid !== owner && handCardSelfImmune(state, targetPid, player.hand[i]!))) : (action.pickedHandIndices ?? [])
        const remaining = player.hand.map((_, i) => i).filter((i) => !picked.includes(i) && !(targetPid !== owner && handCardSelfImmune(state, targetPid, player.hand[i]!)))
        if (chosenOrder === undefined && state.interactiveTargets && remaining.length >= 2) {
            suspend(state, {
                pid: targetPid,
                kind: "card",
                prompt: `${sourceName}：デッキの下に戻す手札の順番を選んでください（${picked.length + remaining.length}枚）`,
                candidates: [],
                cardZone: "hand",
                cardOwner: targetPid,
                cardIndices: remaining,
                orderPick: { keys: remaining.map(String), cardIds: remaining.map((i) => player.hand[i]!) },
                optional: false,
                action: { ...action, targetPid, pickedHandIndices: picked, ...(nextPicked !== undefined ? { picked: nextPicked } : {}) },
                selfInstanceId: self ? self.instanceId : null,
                ...(targetPid !== owner ? { actorPid: owner } : {}),
            })
            return
        }
        const finalIndices = [...picked, ...remaining]
        if (finalIndices.length > 0) {
            const movedIds = finalIndices.map((i) => player.hand[i]!)
            takeManyFromHand(state, targetPid, finalIndices)
            for (const id of movedIds) player.deck.push(id)
            log(state, `${player.name}は手札${movedIds.length}枚をデッキの下に戻した。`)
        }
    }

    // Step 2: フィールドのスピリット/アルティメット/ネクサスを戻す待機状態にする。
    // 待機時誘発の解決後に残ったカードを戻される側が順番を決めてデッキの下へ戻す（Q29480）
    for (const inst of battlers(player)) {
        if (isWaiting(inst)) continue
        if (fieldLimitIds !== undefined && !fieldLimitIds.includes(inst.instanceId)) continue
        const resisted = resistanceAgainst(state, targetPid, inst, attempt)
        if (resisted) {
            log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
            continue
        }
        markBounce(state, targetPid, inst, "deckBottom", sourceName, { orderAfterTriggers: true, orderChooser: targetPid })
    }
    for (const inst of player.field.nexuses) {
        if (isWaiting(inst)) continue
        if (fieldLimitIds !== undefined && !fieldLimitIds.includes(inst.instanceId)) continue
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
