// 手札からカードをゲームから除外する共通入口（G50-11・BS50-044）。
// 除外の経路（moveCards・tegamotoFaceDown）をここへ寄せ、相手の効果による除外なら
// ownHandOrTegamotoLostByOpponentEffect を1回起こす
import type { GameState, PlayerId } from "../../type"
import { notifyHandOrTegamotoLostByOpponentEffect } from "../fieldEventTriggers"

export function excludeCardsFromHand(
    state: GameState,
    holderPid: PlayerId,
    effectOwnerPid: PlayerId | null,
    cardIds: readonly string[],
): void {
    if (cardIds.length === 0) return
    state.players[holderPid].excludedCards.push(...cardIds)
    if (effectOwnerPid !== null && effectOwnerPid !== holderPid) {
        notifyHandOrTegamotoLostByOpponentEffect(state, holderPid, [...cardIds])
    }
}
