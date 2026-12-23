// 《煌臨》（kind:"kourin"）の共通判定（docs/design/KOURIN.md §2）。
// サーバー（logic/keywords/kourin.ts）・画面（handUsageOptions）・AI が同じ関数を通る。
import type { CardInstance, EffectDef, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkHandFlashTimingError } from "../magicTiming"
import { handCardBanned, zoneSpiritEffectsDisabled } from "./constraints"
import { battlers } from "./level"
import { boardResistanceAgainst } from "./resistance"
import { matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"

export type KourinEffect = Extract<EffectDef, { kind: "kourin" }>

export interface KourinCheckOk {
    effect: KourinEffect
    candidates: CardInstance[]
}

// この個体に《煌臨》を重ねられるか（Q1046・Q1047）
function canKourinOnto(
    board: Board,
    pid: PlayerId,
    kourinCardId: string,
    effect: KourinEffect,
    target: CardInstance,
): boolean {
    if (isWaiting(target)) return false
    // 分身・スピリットとして扱っているネクサス・ブレイヴは重ねられない（Q1047）
    if (target.bunshinOf !== undefined) return false
    if (target.asSpiritThisTurn !== undefined) return false
    const targetType = card(target.cardId).type
    const allowUltimate = effect.filter.kinds?.includes("ultimate") === true
    if (targetType !== "spirit" && !(allowUltimate && targetType === "ultimate")) return false
    // 一切の効果を受けない（自分の効果も受けない）スピリットは重ねられない（Q1046）
    const kourinCard = card(kourinCardId)
    if (
        boardResistanceAgainst(board, pid, target, {
            op: "other",
            scope: "targeted",
            actorPid: pid,
            sourceColors: kourinCard.colors,
            sourceType: kourinCard.type,
            sourceCardId: kourinCardId,
        }) !== null
    ) {
        return false
    }
    return matchesTarget(board, pid, target, effect.filter as unknown as ResolvedTargetFilter)
}

export function kourinCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId?: string,
): KourinCheckOk | string {
    const player = board.players[pid]
    const cardId = player.hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const banned = handCardBanned(board, pid, cardId)
    if (banned) return banned
    const cardData = card(cardId)
    const effect = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : cardData.effects.find((e): e is KourinEffect => e.kind === "kourin")
    if (!effect) return "このカードは《煌臨》を持ちません"

    if (board.phase !== effect.window.phase) return "このステップでは煌臨できません"
    if (
        (effect.window.turn === "own" && board.turnPlayer !== pid) ||
        (effect.window.turn === "opponent" && board.turnPlayer === pid)
    ) {
        return "このターンでは煌臨できません"
    }
    const flashErr = checkHandFlashTimingError(board, pid, cardData.type, true, cardId)
    if (flashErr) return flashErr

    // [ソウルコア]は自分のフィールド・リザーブ・ライフのどこにあっても使える。トラッシュ・除外は不可（Q1031・Q1069）
    const soul = player.soulCore
    if (soul === null || soul === undefined || (soul.zone !== "instance" && soul.zone !== "reserve" && soul.zone !== "life")) {
        return "[ソウルコア]がフィールド・リザーブ・ライフにないため煌臨できません"
    }

    const pool = effect.filter.kinds?.includes("ultimate") ? battlers(player) : player.field.spirits
    const candidates = pool.filter((s) => canKourinOnto(board, pid, cardId, effect, s))
    if (targetInstanceId !== undefined) {
        if (!candidates.some((s) => s.instanceId === targetInstanceId)) {
            return "煌臨できる対象のスピリットではありません"
        }
    } else if (candidates.length === 0) {
        return "煌臨できる自分のスピリットがいません"
    }
    return { effect, candidates }
}

// 【煌臨中】：煌臨元カードが1枚以上ある間（Q1041）
export function instIsKourin(inst: CardInstance): boolean {
    return (inst.kourinOrigins?.length ?? 0) > 0
}

// 重ねた直後に維持コア不足で消滅するか（AI の候補除外用。煌臨自体はルール上可能）
export function kourinWouldDeplete(board: Board, pid: PlayerId, kourinCardId: string, target: CardInstance): boolean {
    const soul = board.players[pid].soulCore
    const soulOnTarget = soul !== null && soul !== undefined && soul.zone === "instance" && soul.instanceId === target.instanceId
    const coresAfter = target.cores - (soulOnTarget ? 1 : 0)
    const baseMinCores = card(kourinCardId).levels[0]?.cores ?? 1
    const lv1Cost = target.levelCostLv1LockContinuous ?? (baseMinCores + (target.levelCostBonusContinuous ?? 0))
    return coresAfter < lv1Cost
}
