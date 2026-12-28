// 場全体に掛かるライフ支払い条件（globalConstraint.type === "lifeToll"）の共有判定（BS42-003・BS42-009・SD40-001）
import { nexusInstances } from "./grandwalker"
import type { CardInstance, GlobalConstraintDef, PlayerId } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card as cardDataOf } from "../cardDb"
import { noteCoverage } from "../coverage"
import { matchesPick } from "./cardPick"
import { entryActive } from "./effectStop"
import { handIgnoresBan } from "./handImmunity"
import { battlers, currentLevel, effectSources, instColors } from "./level"
import { continuousEffectReaches } from "./resistance"

type LifeTollConstraint = Extract<GlobalConstraintDef, { type: "lifeToll" }>

export interface LifeTollRequirement {
    srcPid: PlayerId
    sourceInstanceId: string
    sourceName: string
    count: number
    noBurst: boolean
    perCard?: boolean
}

// ライフにある通常のコアの数（[ソウルコア]はボイドに置けないため除く。Q16881）
export function normalLifeOfBoard(board: Board, pid: PlayerId): number {
    const player = board.players[pid]
    return player.soulCore?.zone === "life" ? Math.max(0, player.life - 1) : player.life
}

export function lifeTollTotalCount(reqs: readonly LifeTollRequirement[]): number {
    return reqs.reduce((sum, r) => sum + r.count, 0)
}

function activeLifeTolls<G extends LifeTollConstraint["gate"]>(board: Board, gate: G) {
    const out: { srcPid: PlayerId; source: CardInstance; effect: Parameters<typeof noteCoverage>[0]; constraint: Extract<LifeTollConstraint, { gate: G }> }[] = []
    for (const srcPid of ["p1", "p2"] as const) {
        for (const source of effectSources(board, srcPid)) {
            const level = currentLevel(source).level
            for (const effect of cardDataOf(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "lifeToll") continue
                if (effect.constraint.gate !== gate) continue
                if (!entryActive(board, srcPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === srcPid)) continue
                out.push({ srcPid, source, effect, constraint: effect.constraint as Extract<LifeTollConstraint, { gate: G }> })
            }
        }
    }
    return out
}

// 召喚時/配置時効果（『このスピリット/ブレイヴの召喚時』『このネクサスの配置時』）を発揮するときに必要なライフ支払い一覧。
// アルティメットの『召喚時』は対象外。相手の効果によるものは、効果を発揮する個体自身が耐性を持てば免除（Q6682）。
export function lifeTollRequirementsForSummonEffect(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    isNexus: boolean,
): LifeTollRequirement[] {
    const instCard = cardDataOf(inst.cardId)
    if (!isNexus && instCard.type === "ultimate") return []
    const out: LifeTollRequirement[] = []
    for (const { srcPid, source, effect, constraint } of activeLifeTolls(board, "summonEffect")) {
        if (constraint.side === "opponent" && srcPid === ownerPid) continue
        if (constraint.pick !== undefined && !matchesPick(inst.cardId, constraint.pick, undefined, undefined, board, ownerPid)) continue
        if (srcPid !== ownerPid) {
            const src = {
                pid: srcPid,
                type: cardDataOf(source.cardId).type,
                colors: instColors(source),
                instanceId: source.instanceId,
                cardId: source.cardId,
            }
            if (!continuousEffectReaches(board, ownerPid, inst, src)) continue
        }
        noteCoverage(effect, "globalConstraint")
        out.push({
            srcPid,
            sourceInstanceId: source.instanceId,
            sourceName: cardDataOf(source.cardId).name,
            count: constraint.count,
            noBurst: constraint.noBurst,
        })
    }
    return out
}

function findFieldInstanceOnBoard(board: Board, pid: PlayerId, instanceId: string): CardInstance | undefined {
    const field = board.players[pid].field
    return (
        battlers(board.players[pid]).find((sp) => sp.instanceId === instanceId) ??
        nexusInstances(board.players[pid]).find((n) => n.instanceId === instanceId) ??
        field.combinedBraves.find((b) => b.instanceId === instanceId)
    )
}

// 召喚するときに必要なライフ支払い一覧（SD40-001・BS48-085）。
// Q16882：通常召喚は手札カードが相手の効果を受けないなら免除。
// 効果召喚は、召喚するカードと効果の発生源の**両方**が相手の効果を受けないときだけ免除（Q22966・Q22967）。
export function lifeTollRequirementsForSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    opts: { from: string; cause: "normal" | "effect"; effectSource?: EffectSourceContext | undefined; paidSourceIds?: readonly string[] | undefined },
): LifeTollRequirement[] {
    const out: LifeTollRequirement[] = []
    for (const { srcPid, source, effect, constraint } of activeLifeTolls(board, "summon")) {
        if (constraint.side === "opponent" && srcPid === pid) continue
        if (constraint.excludeBurst === true && (opts.from === "burst" || opts.effectSource?.burst === true)) continue
        if (!constraint.perCard && opts.paidSourceIds?.includes(source.instanceId)) continue
        if (constraint.pick !== undefined && !matchesPick(cardId, constraint.pick, undefined, undefined, board, pid)) continue
        if (srcPid !== pid) {
            const srcType = cardDataOf(source.cardId).type
            const src = {
                pid: srcPid,
                type: srcType,
                colors: instColors(source),
                instanceId: source.instanceId,
                cardId: source.cardId,
            }
            const cardImmune = handIgnoresBan(board, pid, opts.from === "hand", srcPid, srcType, cardId)
            if (opts.cause === "normal") {
                if (cardImmune) continue
            } else {
                const effInst =
                    opts.effectSource?.instanceId !== undefined
                        ? findFieldInstanceOnBoard(board, opts.effectSource.pid, opts.effectSource.instanceId)
                        : undefined
                const effectSourceImmune =
                    effInst !== undefined && !continuousEffectReaches(board, opts.effectSource!.pid, effInst, src)
                if (cardImmune && effectSourceImmune) continue
            }
        }
        noteCoverage(effect, "globalConstraint")
        out.push({
            srcPid,
            sourceInstanceId: source.instanceId,
            sourceName: cardDataOf(source.cardId).name,
            count: constraint.count,
            noBurst: constraint.noBurst,
            perCard: constraint.perCard,
        })
    }
    return out
}

// 召喚前の可否判定（summonDenial が呼ぶ）：通常のライフコアが足りなければ召喚不可（Q16881）
export function lifeTollSummonDenial(
    board: Board,
    pid: PlayerId,
    cardId: string,
    opts: { from: string; cause: "normal" | "effect"; effectSource?: EffectSourceContext | undefined; paidSourceIds?: readonly string[] | undefined },
): string | null {
    const reqs = lifeTollRequirementsForSummon(board, pid, cardId, opts)
    const total = lifeTollTotalCount(reqs)
    if (total === 0) return null
    if (normalLifeOfBoard(board, pid) < total) {
        return `効果により、ライフのコア${total}個をボイドに置けなければ召喚できません`
    }
    return null
}
