// activateBurstIgnoringCondition の共有成立判定（shared/rules/payResolve.ts から呼ぶ。BS47-XX03 等）
import type { CardInstance, EffectAction, PlayerId } from "../../server/src/type"
import type { Board, BurstEffectSuppression } from "../board"
import { card } from "../cardDb"
import { zoneCardCostAs } from "../cost"
import { matchesPick } from "./cardPick"
import { burstActivationForbidden } from "./constraints"
import { instColors } from "./level"

export function canActivateBurstIgnoringConditionShared(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "activateBurstIgnoringCondition" }>,
    burstBlocked?: (burstCardId: string) => boolean,
    self?: CardInstance | null,
): boolean {
    const { maxCostAsPaid: _mc, sameColorAsPaid: _sc, ...rest } = action.filter ?? {}
    const hand = board.players[owner].hand ?? []
    const handOk = hand.some(
        (id) => card(id).effects.some((e) => e.kind === "burst") && matchesPick(id, { ...rest, hasBurst: true }, zoneCardCostAs(board, owner, card(id), "hand"), undefined, board, owner, "hand"),
    )
    if (action.from === "hand") return handOk
    if (action.from !== "set" && action.from !== "handOrSet") return false
    const burstId = (board.players[owner] as { burst?: string | null }).burst
    const checkBlocked = (id: string, event: Extract<ReturnType<typeof card>["effects"][number], { kind: "burst" }>["event"]): boolean => {
        const sup = action.from === "set" ? action.suppressOpponentUntilAfterBurst : undefined
        const run = (): boolean => (burstBlocked ? burstBlocked(id) : burstActivationForbidden(board, owner, event, id))
        if (sup === undefined) return run()
        // F5558-3（SD56-CP01・Q24290）：発動と同時に掛かる相手の効果発揮停止を見込んだうえで発動可否を判定する
        const selfCard = self ? card(self.cardId) : undefined
        const temp: BurstEffectSuppression = {
            id: "__preview__",
            stopperPid: owner,
            cardTypes: sup.cardTypes,
            maxCost: sup.maxCost,
            ...(self && selfCard ? { source: { type: selfCard.type, colors: instColors(self), instanceId: self.instanceId, cardId: self.cardId } } : {}),
        }
        const prev = board.burstEffectSuppressions
        board.burstEffectSuppressions = prev ? [...prev, temp] : [temp]
        try {
            return run()
        } finally {
            if (prev === undefined) delete board.burstEffectSuppressions
            else board.burstEffectSuppressions = prev
        }
    }
    const setOk =
        burstId === undefined
            ? board.players[owner].burstSet
            : burstId !== null &&
              (() => {
                  const burstEffect = card(burstId).effects.find((e) => e.kind === "burst")
                  return burstEffect !== undefined && matchesPick(burstId, rest) && !checkBlocked(burstId, burstEffect.event)
              })()
    return action.from === "handOrSet" ? handOk || setOk : setOk
}
