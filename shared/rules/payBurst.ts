// activateBurstIgnoringCondition の共有成立判定（shared/rules/payResolve.ts から呼ぶ。BS47-XX03 等）
import type { EffectAction, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { zoneCardCostAs } from "../cost"
import { matchesPick } from "./cardPick"
import { burstActivationForbidden } from "./constraints"

export function canActivateBurstIgnoringConditionShared(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "activateBurstIgnoringCondition" }>,
    burstBlocked?: (burstCardId: string) => boolean,
): boolean {
    const { maxCostAsPaid: _mc, sameColorAsPaid: _sc, ...rest } = action.filter ?? {}
    const hand = board.players[owner].hand ?? []
    const handOk = hand.some(
        (id) => card(id).effects.some((e) => e.kind === "burst") && matchesPick(id, { ...rest, hasBurst: true }, zoneCardCostAs(board, owner, card(id), "hand"), undefined, board, owner, "hand"),
    )
    if (action.from === "hand") return handOk
    if (action.from !== "set" && action.from !== "handOrSet") return false
    const burstId = (board.players[owner] as { burst?: string | null }).burst
    const setOk =
        burstId === undefined
            ? board.players[owner].burstSet
            : burstId !== null &&
              (() => {
                  const burstEffect = card(burstId).effects.find((e) => e.kind === "burst")
                  return burstEffect !== undefined && matchesPick(burstId, rest) && !(burstBlocked ? burstBlocked(burstId) : burstActivationForbidden(board, owner, burstEffect.event, burstId))
              })()
    return action.from === "handOrSet" ? handOk || setOk : setOk
}
