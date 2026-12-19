// 手札と場のスピリットの非召喚入れ替え（kind:"handSwapWithField"。BS35-XX02）の共通判定。
// サーバー（logic/handSwap.ts）と画面（handUsageOptions）の両方がここを通る。
import type { CardInstance, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkHandFlashTimingError } from "../magicTiming"
import { handCardBanned, zoneSpiritEffectsDisabled } from "./constraints"
import { matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"

export type HandSwapEffect = Extract<EffectDef, { kind: "handSwapWithField" }>

export interface HandSwapCheckOk {
    effect: HandSwapEffect
    candidates: CardInstance[]
}

export function handSwapCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    effectId?: string,
    targetInstanceId?: string,
): HandSwapCheckOk | string {
    const player = board.players[pid]
    const cardId = player.hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const banned = handCardBanned(board, pid, cardId)
    if (banned) return banned
    const cardData = card(cardId)
    const effect = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : cardData.effects.find(
              (e): e is HandSwapEffect =>
                  e.kind === "handSwapWithField" && (effectId === undefined || e.id === effectId),
          )
    if (!effect) return "このカードは入れ替えできません"

    if (board.phase !== effect.phaseTurn.phase) return "このステップでは使用できません"
    if (
        (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) ||
        (effect.phaseTurn.turn === "opponent" && board.turnPlayer === pid)
    ) {
        return "このターンでは使用できません"
    }
    const flashErr = checkHandFlashTimingError(board, pid, cardData.type, true)
    if (flashErr) return flashErr

    const candidates = player.field.spirits.filter(
        (s) => !isWaiting(s) && matchesTarget(board, pid, s, effect.targetFilter),
    )
    if (targetInstanceId !== undefined) {
        if (!candidates.some((s) => s.instanceId === targetInstanceId)) {
            return "入れ替え対象のスピリットが見つかりません"
        }
    } else if (candidates.length === 0) {
        return "入れ替えられる自分のスピリットがいません"
    }
    return { effect, candidates }
}
