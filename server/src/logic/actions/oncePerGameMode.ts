// F5253-10（BS52-045 Q8227）：chooseActionMode の枝単位「ゲーム中に1回（同名）」判定と記録
import type { CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import { getCard } from "../GameState"
import { markPays } from "./pay"

type ActionMode = Extract<EffectAction, { type: "chooseActionMode" }>["modes"][number]

export function modeAllowedOncePerGame(state: GameState, owner: PlayerId, self: CardInstance | null, sourceCardId: string | undefined, mode: ActionMode): boolean {
    if (mode.oncePerGameByName !== true) return true
    const cardId = self?.cardId ?? sourceCardId
    if (cardId === undefined) return true
    return !(state.players[owner].usedOncePerGameNames ?? []).includes(getCard(cardId).name)
}

export function applyOncePerGameMode(state: GameState, owner: PlayerId, self: CardInstance | null, sourceCardId: string | undefined, mode: ActionMode): EffectAction[] {
    if (mode.oncePerGameByName !== true) return mode.actions
    const cardId = self?.cardId ?? sourceCardId
    if (cardId === undefined) return mode.actions
    const name = getCard(cardId).name
    const names = state.players[owner].usedOncePerGameNames ?? []
    if (!names.includes(name)) state.players[owner].usedOncePerGameNames = [...names, name]
    return mode.actions.map((a) => markPays(a, { onceRevert: { instanceId: self?.instanceId ?? "", effectId: "", oncePerGameName: { pid: owner, name } } }))
}
