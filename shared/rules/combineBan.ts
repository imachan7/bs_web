// 場全体に掛かる合体禁止（globalConstraint.type === "combineBan"）の判定（BS42-004・SD41-RVX01）
import { noteCoverage } from "../coverage"
import type { CardInstance, GlobalConstraintDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { matchesPick } from "./cardPick"
import { entryActive } from "./effectStop"
import { handIgnoresBan } from "./handImmunity"
import { instKind, currentLevel, effectSources, instColors } from "./level"
import { continuousEffectReaches } from "./resistance"

type CombineBanConstraint = Extract<GlobalConstraintDef, { type: "combineBan" }>

interface ActiveCombineBan {
    srcPid: PlayerId
    source: CardInstance
    effect: { kind: "globalConstraint"; constraint: CombineBanConstraint }
    constraint: CombineBanConstraint
}

function activeCombineBans(board: Board): ActiveCombineBan[] {
    const out: ActiveCombineBan[] = []
    for (const srcPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, srcPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "combineBan") continue
                if (!entryActive(board, srcPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === srcPid)) continue
                out.push({ srcPid, source, effect: effect as ActiveCombineBan["effect"], constraint: effect.constraint })
            }
        }
    }
    return out
}

function matchesCombineBanTarget(
    board: Board,
    srcPid: PlayerId,
    constraint: CombineBanConstraint,
    targetPid: PlayerId,
    host: CardInstance,
    braveCardId: string,
): boolean {
    if ("host" in constraint.scope) {
        if (constraint.scope.host !== "opponentSpirits") {
            const exhaustive: never = constraint.scope.host
            throw new Error(`未対応の combineBan.scope.host: ${String(exhaustive)}`)
        }
        return srcPid !== targetPid && instKind(host) === "spirit"
    }
    return matchesPick(braveCardId, constraint.scope.brave, undefined, undefined, board, targetPid)
}

// 新規合体が combineBan で禁じられているか。
// Q6687・Q6688：相手の効果による合体禁止は、合体先のホストとブレイヴの**両方**がその効果を受けないときだけ無視できる
// （合体前に【合体時】の装甲はまだ発揮していないため、ホスト側は合体前の耐性だけで見る）
export function isCombineBanned(
    board: Board,
    targetPid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    braveInst?: CardInstance,
    fromHand = true,
): boolean {
    for (const { srcPid, source, effect, constraint } of activeCombineBans(board)) {
        if (!matchesCombineBanTarget(board, srcPid, constraint, targetPid, host, braveCardId)) continue
        if (srcPid !== targetPid) {
            const src = {
                pid: srcPid,
                type: card(source.cardId).type,
                colors: instColors(source),
                instanceId: source.instanceId,
                cardId: source.cardId,
            }
            const hostImmune = !continuousEffectReaches(board, targetPid, host, src)
            const braveImmune =
                braveInst !== undefined
                    ? !continuousEffectReaches(board, targetPid, braveInst, src)
                    : handIgnoresBan(board, targetPid, fromHand, srcPid, src.type, braveCardId)
            if (hostImmune && braveImmune) continue
        }
        noteCoverage(effect, "globalConstraint")
        return true
    }
    return false
}

// すでに成立している合体が combineBan により分離すべきか。
// Q6685：合体スピリット（ホスト）が相手の効果を受けなければ分離しない（【合体時】の耐性も含む）
export function isExistingCombineBanned(
    board: Board,
    targetPid: PlayerId,
    host: CardInstance,
    brave: CardInstance,
): boolean {
    for (const { srcPid, source, effect, constraint } of activeCombineBans(board)) {
        if (!matchesCombineBanTarget(board, srcPid, constraint, targetPid, host, brave.cardId)) continue
        if (srcPid !== targetPid) {
            const src = {
                pid: srcPid,
                type: card(source.cardId).type,
                colors: instColors(source),
                instanceId: source.instanceId,
                cardId: source.cardId,
            }
            if (!continuousEffectReaches(board, targetPid, host, src)) continue
        }
        noteCoverage(effect, "globalConstraint")
        return true
    }
    return false
}
