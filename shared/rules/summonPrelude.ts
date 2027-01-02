// 概念: kind:"summonPrelude"（召喚コスト支払いの前に破壊・疲労する対象を支払いと一緒に選び、結果で召喚コストを下げる。N3：BS39-023-1・BS39-040-1）
import { grandwalkerPaySourcesAvailable, nexusInstances } from "./grandwalker"
import type { CardInstance, Color, EffectDef, PaySource, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { SummonPreludeTarget } from "../../server/src/types/gameAction"
import type { Board, EffectSourceContext } from "../board"
import { card } from "../cardDb"
import { effectiveCost, summonSurcharge } from "../cost"
import { entryActive } from "./effectStop"
import { exhaustBoardResistance, spiritExhaustDenial, type ExhaustCause } from "./exhaustGate"
import { battlers, cardMatchesSummonPick, currentLevel, effectSources, instBaseCost, instColors, isTrashCardProtected } from "./level"
import { untargetableAgainst } from "./resistance"
import { destroyDenial, ownSideDestroyCandidates, pickEnemyCandidates, targetableSpirits } from "./targetCandidates"
import { matchesTarget } from "./targetFilter"
import { handGainDenial } from "./handGate"
import { canDiscardHand } from "./constraints"
import { matchesPick } from "./cardPick"
import { checkAuraCondition } from "./bp"

export type { SummonPreludeTarget }
export type SummonPreludeEffect = Extract<EffectDef, { kind: "summonPrelude" }>

// 召喚するカードの出どころ（どの置き場の何番目か。#2559）。
// 手元の番号を手札の番号として読み替えないため、置き場と番号を組で運ぶ。
// handCopyIndex はサーバーが手元のカードを手札末尾へ一時的に写したときの、その写しの手札内位置
// （破棄候補から写しだけを外し、本物の手札の同名カードは候補に残すため）
export type SummonOrigin =
    | { zone: "hand"; index: number }
    | { zone: "tegamoto"; index: number; handCopyIndex?: number }
    | { zone: "tegamotoFaceDown"; index: number; handCopyIndex?: number }

export type SummonPreludeEntry = {
    effect: SummonPreludeEffect
    sourceInstanceId: string | null
    sourceCardId: string
}

export type SummonPreludeSpec = {
    effectId: string
    sourceInstanceId: string | null
    sourceCardId: string
    sourceName: string
    op: "destroy" | "exhaust" | "moveCards" | "placeCores" | "discard" | "takeGrandwalkerCores" | "fillAllReduction"
    side: "own" | "opponent"
    candidateIds: string[]
    minCount: number
    maxCount: number
    requiredCores?: number // op:"takeGrandwalkerCores" で合計ちょうど選ぶ必要があるコア数
    takeableById?: Record<string, number> // op:"takeGrandwalkerCores" で各創界神ネクサスから取り除けるコア数上限
    optional: boolean
    reduceBy: SummonPreludeEffect["reduceBy"]
    effect: SummonPreludeEffect
    prompt: string
}

// プレイヤー pid が cardId を召喚するときに発動する summonPrelude の一覧（手札の自身効果→場の発生源の順）
export function activeSummonPreludes(board: Board, pid: PlayerId, cardId: string, origin?: SummonOrigin): SummonPreludeEntry[] {
    const summoned = card(cardId)
    const out: SummonPreludeEntry[] = []
    // 裏向きの手元にある間は、そのカード自身の「手元にある間」効果は使えない（Q653）。
    // 場の発生源の効果（scope:"field"）は召喚するカードの置き場と関係ないのでそのまま
    for (const effect of origin?.zone === "tegamotoFaceDown" ? [] : summoned.effects) {
        if (effect.kind !== "summonPrelude" || effect.scope !== "self") continue
        if (effect.fromHandOnly === true && origin?.zone !== "hand") continue
        out.push({ effect, sourceInstanceId: null, sourceCardId: cardId })
    }
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonPrelude" || effect.scope !== "field") continue
            if (effect.oncePerTurn) {
                if (effect.onceScope === "name") {
                    if (board.players[pid].onceByNameUsed?.[card(source.cardId).name + effect.id.slice(effect.id.lastIndexOf("-e"))] === board.turn) continue
                } else {
                    if (source.summonPreludeUsedTurn?.[effect.id] === board.turn) continue
                }
            }
            if (effect.reduceBy.kind === "fillAllReduction") {
                if (summoned.reduction.length === 0) continue
                if (origin?.zone !== "hand") continue
            }
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (effect.phaseTurn.phase !== board.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if ("condition" in effect && effect.condition !== undefined && !checkAuraCondition(board, pid, effect.condition, source)) continue
            if (!cardMatchesSummonPick(summoned, effect.pick, board, pid)) continue
            out.push({ effect, sourceInstanceId: source.instanceId, sourceCardId: source.cardId })
        }
    }
    return out
}

// 発生源の種別・色・個体を解決する（候補判定・耐性判定・実行のすべてで共通）
function preludeSourceInfo(
    board: Board,
    pid: PlayerId,
    sourceCardId: string,
    sourceInstanceId: string | null,
): { sourceCard: ReturnType<typeof card>; sourceColors: Color[]; sourceInst: CardInstance | null } {
    const sourceCard = card(sourceCardId)
    const sourceInst =
        sourceInstanceId === null
            ? null
            : battlers(board.players[pid]).find((b) => b.instanceId === sourceInstanceId) ??
              nexusInstances(board.players[pid]).find((n) => n.instanceId === sourceInstanceId) ??
              null
    const sourceColors = sourceInst ? instColors(sourceInst) : sourceCard.colors
    return { sourceCard, sourceColors, sourceInst }
}

// 召喚前の疲労効果（BS39-023 等）の ExhaustCause を組み立てる（軽減判定と実行で同じ原因を使う）
export function preludeExhaustCause(
    board: Board,
    pid: PlayerId,
    spec: Pick<SummonPreludeSpec, "sourceCardId" | "sourceInstanceId">,
): ExhaustCause {
    const { sourceCard, sourceColors, sourceInst } = preludeSourceInfo(board, pid, spec.sourceCardId, spec.sourceInstanceId)
    return {
        kind: "effect",
        source: {
            actorPid: pid,
            sourceType: sourceCard.type,
            sourceColors,
            sourceInstanceId: sourceInst?.instanceId,
            sourceCardId: spec.sourceCardId,
            extraSourceTypes: undefined,
            scope: "targeted",
            pierce: null,
        },
        // コスト支払いによる回避（targetNegate・exhaustPreventByPay）は doSummon で盤面を動かす前に確認済みのため、実行時は再判定しない
        skipPrevention: true,
    }
}

// 選んだ相手が「この効果で疲労する」か（すでに疲労済み・装甲・相手の効果で疲労しない等で防がれるなら false＝軽減0）
export function summonPreludeExhaustEffective(
    board: Board,
    pid: PlayerId,
    spec: Pick<SummonPreludeSpec, "sourceCardId" | "sourceInstanceId">,
    targetPid: PlayerId,
    inst: CardInstance,
): boolean {
    if (inst.isRested) return false
    const cause = preludeExhaustCause(board, pid, spec)
    if (spiritExhaustDenial(board, targetPid, inst, cause) !== null) return false
    if (exhaustBoardResistance(board, targetPid, inst, cause) !== null) return false
    return true
}

// 各 summonPrelude 効果の候補個体・選べる数・案内文を1か所で組み立てる（画面とサーバー共用）
// 候補が0体の効果は選ぶ必要がないため含めない（BS39-023：相手がいなければ通常どおり）
export function summonPreludeSpecs(board: Board, pid: PlayerId, cardId: string, origin?: SummonOrigin): SummonPreludeSpec[] {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    const specs: SummonPreludeSpec[] = []
    for (const entry of activeSummonPreludes(board, pid, cardId, origin)) {
        const { effect, sourceInstanceId, sourceCardId } = entry
        const { sourceCard, sourceColors, sourceInst } = preludeSourceInfo(board, pid, sourceCardId, sourceInstanceId)
        const sourceName = sourceCard.name
        if (effect.reduceBy.kind === "fillAllReduction") {
            if (sourceInstanceId === null) continue
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "fillAllReduction",
                side: "own",
                candidateIds: [sourceInstanceId],
                minCount: 0,
                maxCount: 1,
                optional: true,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：軽減シンボルすべてを満たしますか？（ターンに1回）`,
            })
            continue
        }
        const action = effect.action
        if (action === undefined) continue
        if (action.type === "destroy") {
            const side: "own" | "opponent" = action.side === "own" ? "own" : "opponent"
            const targetPid = side === "own" ? pid : oppPid
            const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
            // 既存の destroy 候補関数を使い、破壊できない・効果を受けない個体を候補から外す
            const baseCandidates =
                side === "own"
                    ? ownSideDestroyCandidates(board, pid, sourceInstanceId ?? undefined, filter)
                    : pickEnemyCandidates(board, oppPid, Infinity, (s) => matchesTarget(board, pid, s, filter), sourceColors, sourceCard.type, "destroy", filter)
            const candidates = baseCandidates.filter(
                (s) =>
                    destroyDenial(board, {
                        ownerPid: targetPid,
                        target: s,
                        cause: "effect",
                        actorPid: pid,
                        sourceType: sourceCard.type,
                        sourceColors,
                    }) === null,
            )
            if (candidates.length === 0) continue
            const rawMax = typeof action.count === "number" ? action.count : candidates.length
            const maxCount = Math.min(rawMax, candidates.length)
            const optional = action.upTo === true
            const minCount = optional ? 0 : maxCount
            const sideLabel = side === "own" ? "自分" : "相手"
            const countLabel = optional ? `${rawMax}体まで` : `${maxCount}体`
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "destroy",
                side,
                candidateIds: candidates.map((s) => s.instanceId),
                minCount,
                maxCount,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：破壊する${sideLabel}のスピリットを選んでください（${countLabel}）`,
            })
        } else if (action.type === "exhaust") {
            const side: "own" | "opponent" = action.side === "own" ? "own" : "opponent"
            const targetPid = side === "own" ? pid : oppPid
            const filter = action.filter as ResolvedTargetFilter | undefined
            // 「対象にならない」スピリットだけ候補から外す（装甲・疲労耐性・疲労済みは候補に残し、選んでも軽減0）
            const targetAttempt = {
                op: "exhaust" as const,
                scope: "targeted" as const,
                actorPid: pid,
                sourceType: sourceCard.type,
                sourceColors,
                ...(sourceInstanceId !== null ? { sourceInstanceId } : {}),
                sourceCardId,
            }
            const candidates = targetableSpirits(
                board,
                targetPid,
                (s) =>
                    (filter === undefined || matchesTarget(board, pid, s, filter)) &&
                    untargetableAgainst(board, targetPid, s, targetAttempt) === null,
                filter,
            )
            if (candidates.length === 0) continue
            const rawMax = typeof action.count === "number" ? action.count : 1
            const maxCount = Math.min(rawMax, candidates.length)
            const optional = action.upTo === true
            const minCount = optional ? 0 : maxCount
            const sideLabel = side === "own" ? "自分" : "相手"
            const countLabel = optional ? `${rawMax}体まで` : `${maxCount}体`
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "exhaust",
                side,
                candidateIds: candidates.map((s) => s.instanceId),
                minCount,
                maxCount,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：疲労させる${sideLabel}のスピリットを選んでください（${countLabel}）`,
            })
        } else if (action.type === "moveCards") {
            // トラッシュから手札へ戻す形（BSC26-018）とゲームから除外する形（BS53-053）。候補はトラッシュの位置で運ぶ（同名複数を区別する）
            if (action.from !== "trash" || (action.dest !== "hand" && action.dest !== "excluded")) {
                throw new Error(`未対応の summonPrelude moveCards: ${action.from} -> ${action.dest}`)
            }
            const toHand = action.dest === "hand"
            // 手札を増やせない・トラッシュから戻せないときは「ことで」が成り立たないので選ばせない
            if (toHand && handGainDenial(board, { pid, from: "trash", cause: "effect", srcColors: card(sourceCardId).colors, cardId: null }) !== null) continue
            const trash = board.players[pid].trashCards
            const candidates = trash.flatMap((cardId, i) =>
                matchesPick(cardId, action.pick, undefined, sourceCardId, board, pid) && !isTrashCardProtected(cardId, board, pid, pid, sourceCardId) && (!toHand || !handGainDenial(board, { pid, from: "trash", cause: "effect", cardId }))
                    ? [`trash:${i}`]
                    : [],
            )
            if (candidates.length === 0) continue
            const rawMax = typeof action.count === "number" ? action.count : candidates.length
            const maxCount = Math.min(rawMax, candidates.length)
            const optional = action.upTo === true
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "moveCards",
                side: "own",
                candidateIds: candidates,
                minCount: optional ? 0 : maxCount,
                maxCount,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：${toHand ? "手札に戻す" : "ゲームから除外する"}トラッシュのカードを選んでください（${optional ? `${rawMax}枚まで` : `${maxCount}枚`}）`,
            })
        } else if (action.type === "placeCores") {
            // 自分のライフのコアを指定個数トラッシュに置く形だけ（BS43-RV004-1）。任意（0か1）で、ライフが足りなければ候補にしない
            if (action.from !== "life" || action.to !== "trash" || typeof action.count !== "number" || action.count <= 0) {
                throw new Error(`未対応の summonPrelude placeCores: ${String(action.from)} -> ${String(action.to)}`)
            }
            if (board.players[pid].life < action.count) continue
            const optional = action.upTo === true
            const amountLabel = effect.reduceBy.kind === "fixed" ? `（コスト-${effect.reduceBy.amount}）` : ""
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "placeCores",
                side: "own",
                candidateIds: ["life:1"],
                minCount: optional ? 0 : 1,
                maxCount: 1,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：自分のライフのコア${action.count}個をトラッシュに置きますか？${amountLabel}`,
            })
        } else if (action.type === "discard") {
            // 自分の手札を破棄する形だけ（BS46-10thX03）。召喚するカード自身は候補から外す
            if (action.from !== "hand" || action.side !== "own") {
                throw new Error(`未対応の summonPrelude discard: from=${String(action.from)} side=${String(action.side)}`)
            }
            if (!canDiscardHand(board, pid)) continue
            const hand = board.players[pid].hand ?? []
            const skipIndex = origin === undefined ? hand.indexOf(cardId) : origin.zone === "hand" ? origin.index : (origin.handCopyIndex ?? -1)
            const candidates = hand.flatMap((_, i) => (i === skipIndex ? [] : [`hand:${i}`]))
            if (candidates.length === 0) continue
            const rawMax = typeof action.count === "number" ? action.count : candidates.length
            const maxCount = Math.min(rawMax, candidates.length)
            const optional = "upTo" in action && action.upTo === true
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "discard",
                side: "own",
                candidateIds: candidates,
                minCount: optional ? 0 : maxCount,
                maxCount,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：破棄する手札を選んでください（${optional ? `${rawMax}枚まで` : `${maxCount}枚`}）`,
            })
        } else if (action.type === "takeGrandwalkerCores") {
            // 相手の創界神ネクサスのコアを指定個数ボイドに置く形
            if (action.pick.side !== "opponent" || action.to !== "void" || action.share !== "spread" || typeof action.count !== "number" || action.count <= 0) {
                throw new Error(`未対応の summonPrelude takeGrandwalkerCores: ${JSON.stringify(action)}`)
            }
            const effectSource: EffectSourceContext = {
                pid,
                type: sourceCard.type,
                colors: sourceColors,
                ...(sourceInstanceId !== null ? { instanceId: sourceInstanceId } : {}),
                cardId: sourceCardId,
            }
            const avail = grandwalkerPaySourcesAvailable(board, pid, action, sourceInst, effectSource)
            if (avail.total < action.count) continue
            const candidateIds: string[] = []
            const takeableById: Record<string, number> = {}
            for (let i = 0; i < avail.matches.length; i++) {
                const takeable = avail.takeables[i] ?? 0
                if (takeable <= 0) continue
                const id = avail.matches[i]!.inst.instanceId
                candidateIds.push(id)
                takeableById[id] = takeable
            }
            if (candidateIds.length === 0) continue
            const optional = action.optional === true || action.upTo === true
            const costLabel = effect.reduceBy.kind === "setCost" ? `（コスト${effect.reduceBy.cost}にする）` : ""
            specs.push({
                effectId: effect.id,
                sourceInstanceId,
                sourceCardId,
                sourceName,
                op: "takeGrandwalkerCores",
                side: "opponent",
                candidateIds,
                minCount: optional ? 0 : 1,
                maxCount: candidateIds.length,
                requiredCores: action.count,
                takeableById,
                optional,
                reduceBy: effect.reduceBy,
                effect,
                prompt: `${sourceName}：相手の創界神ネクサスのコア${action.count}個をボイドに置きますか？${costLabel}`,
            })
        } else {
            throw new Error(`未対応の summonPrelude action.type: ${action.type}`)
        }
    }
    return specs
}

export function preludeTargetOf(
    spec: Pick<SummonPreludeSpec, "effectId" | "sourceInstanceId">,
    targets: SummonPreludeTarget[] | undefined,
): string[] {
    if (!targets) return []
    const found = targets.find((t) => t.effectId === spec.effectId && (t.sourceInstanceId ?? null) === spec.sourceInstanceId)
    return found ? found.instanceIds : []
}

export function preludeCoreAllocationsOf(
    spec: Pick<SummonPreludeSpec, "effectId" | "sourceInstanceId">,
    targets: SummonPreludeTarget[] | undefined,
): { instanceId: string; count: number }[] {
    if (!targets) return []
    const found = targets.find((t) => t.effectId === spec.effectId && (t.sourceInstanceId ?? null) === spec.sourceInstanceId)
    return found?.coreAllocations ?? []
}

// preludeTargets の妥当性検証（候補に入っているか・数の範囲・重複なし）
export function validateSummonPreludeTargets(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): string | null {
    const specs = summonPreludeSpecs(board, pid, cardId, origin)
    if (targets !== undefined) {
        const seenKeys = new Set<string>()
        for (const t of targets) {
            const key = `${t.effectId}::${t.sourceInstanceId ?? ""}`
            if (seenKeys.has(key)) return "召喚前の効果の対象が重複して指定されています"
            seenKeys.add(key)
            const matched = specs.some((s) => s.effectId === t.effectId && s.sourceInstanceId === (t.sourceInstanceId ?? null))
            if (!matched && (t.instanceIds.length > 0 || (t.coreAllocations?.length ?? 0) > 0)) return "指定した召喚前の効果は発動できません"
        }
    }
    const ownDestroySeen = new Set<string>()
    for (const spec of specs) {
        const ids = preludeTargetOf(spec, targets)
        if (spec.op === "takeGrandwalkerCores") {
            if (ids.length > 0) return "創界神ネクサスのコア配分は coreAllocations で指定してください"
            const allocs = preludeCoreAllocationsOf(spec, targets)
            const req = spec.requiredCores ?? 0
            if (allocs.length === 0) {
                if (!spec.optional) return `${spec.sourceName}：相手の創界神ネクサスのコアを合計${req}個選んでください`
                continue
            }
            let total = 0
            const seen = new Set<string>()
            for (const a of allocs) {
                if (!Number.isInteger(a.count) || a.count <= 0) return "創界神ネクサスから取り除くコア数は1以上の整数で指定してください"
                if (seen.has(a.instanceId)) return "同じ創界神ネクサスを重複して指定しています"
                seen.add(a.instanceId)
                const max = spec.takeableById?.[a.instanceId] ?? 0
                if (max <= 0) return "指定した創界神ネクサスからはコアを取り除けません"
                if (a.count > max) return "指定した創界神ネクサスの取り除けるコア数を超えています"
                total += a.count
            }
            if (total !== req) return `${spec.sourceName}：相手の創界神ネクサスのコアを合計${req}個選んでください`
            continue
        }
        const isCardOp = spec.op === "moveCards" || spec.op === "discard"
        if (ids.length < spec.minCount) {
            return `${spec.sourceName}：対象を${spec.minCount}${isCardOp ? "枚" : "体"}選んでください`
        }
        if (ids.length > spec.maxCount) {
            return `${spec.sourceName}：選べる対象は${spec.maxCount}${isCardOp ? "枚" : "体"}までです`
        }
        const seen = new Set<string>()
        for (const id of ids) {
            if (seen.has(id)) return isCardOp ? "同じカードを重複して指定しています" : "同じスピリットを重複して指定しています"
            seen.add(id)
            if (!spec.candidateIds.includes(id)) return isCardOp ? "指定したカードはこの効果の対象にできません" : "指定したスピリットはこの効果の対象にできません"
            if (spec.op === "destroy" && spec.side === "own") {
                if (ownDestroySeen.has(id)) return "同じスピリットを重複して破壊対象に指定しています"
                ownDestroySeen.add(id)
            }
        }
    }
    return null
}

export function preludeTargetKey(
    spec: Pick<SummonPreludeSpec, "effectId" | "sourceInstanceId">,
    targetInstanceId: string,
): string {
    return `${spec.effectId}::${spec.sourceInstanceId ?? ""}::${targetInstanceId}`
}

// 選んだ preludeTargets によって召喚コストを置き換える値（reduceBy.kind:"setCost"。無ければ undefined）
export function summonPreludeSetCost(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): number | undefined {
    let result: number | undefined
    for (const spec of summonPreludeSpecs(board, pid, cardId, origin)) {
        if (spec.reduceBy.kind !== "setCost") continue
        const satisfied =
            spec.op === "takeGrandwalkerCores"
                ? preludeCoreAllocationsOf(spec, targets).reduce((sum, a) => sum + a.count, 0) === (spec.requiredCores ?? 0)
                : preludeTargetOf(spec, targets).length > 0
        if (!satisfied) continue
        result = result === undefined ? spec.reduceBy.cost : Math.min(result, spec.reduceBy.cost)
    }
    return result
}

// 効果による手札召喚の事前判定向け：onFreeSummon:"ask" で選べる setCost 型の召喚前代価があればその最小コストを返す
export function freeSummonPreludeSetCost(board: Board, pid: PlayerId, cardId: string): number | undefined {
    let result: number | undefined
    for (const spec of summonPreludeSpecs(board, pid, cardId, { zone: "hand", index: -1 })) {
        if (spec.effect.onFreeSummon !== "ask" || spec.reduceBy.kind !== "setCost") continue
        result = result === undefined ? spec.reduceBy.cost : Math.min(result, spec.reduceBy.cost)
    }
    return result
}

// 選んだ preludeTargets に「軽減シンボルすべてを満たす」（fillAllReduction）が含まれるか
export function summonPreludeFillAllReduction(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): boolean {
    for (const spec of summonPreludeSpecs(board, pid, cardId, origin)) {
        if (spec.reduceBy.kind !== "fillAllReduction") continue
        if (preludeTargetOf(spec, targets).length > 0) return true
    }
    return false
}

// 選んだ preludeTargets によって下がる召喚コストの合計
export function summonPreludeReduction(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    preventedKeys?: ReadonlySet<string>,
    origin?: SummonOrigin,
): number {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    let total = 0
    for (const spec of summonPreludeSpecs(board, pid, cardId, origin)) {
        if (spec.reduceBy.kind === "setCost" || spec.reduceBy.kind === "fillAllReduction") continue
        const ids = preludeTargetOf(spec, targets)
        if (ids.length === 0) continue
        if (spec.reduceBy.kind === "perCount") {
            const effective = preventedKeys ? ids.filter((id) => !preventedKeys.has(preludeTargetKey(spec, id))) : ids
            total += effective.length * spec.reduceBy.amount
        } else if (spec.reduceBy.kind === "targetCost") {
            const targetPid = spec.side === "own" ? pid : oppPid
            const spirits = board.players[targetPid].field.spirits
            const src = spec.reduceBy.source
            for (const id of ids) {
                if (preventedKeys?.has(preludeTargetKey(spec, id))) continue
                const inst = spirits.find((s) => s.instanceId === id)
                if (!inst) continue
                const effective =
                    src === "exhausted"
                        ? spec.op === "exhaust" && summonPreludeExhaustEffective(board, pid, spec, targetPid, inst)
                        : src === "destroyed"
                          ? spec.op === "destroy"
                          : (() => {
                                const _exhaustive: never = src
                                throw new Error(`未対応の summonPrelude targetCost.source: ${String(_exhaustive)}`)
                            })()
                if (effective) {
                    total += instBaseCost(inst) * spec.reduceBy.perCost
                }
            }
        } else if (spec.reduceBy.kind === "fixed") {
            total += spec.reduceBy.amount
        } else {
            const _exhaustive: never = spec.reduceBy
            throw new Error(`未対応の summonPrelude reduceBy: ${JSON.stringify(_exhaustive)}`)
        }
    }
    return total
}

// 召喚前の破壊対象として選ばれた自分のスピリットの ID 集合
export function summonPreludeDestroyIds(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): Set<string> {
    const out = new Set<string>()
    for (const spec of summonPreludeSpecs(board, pid, cardId, origin)) {
        if (spec.op !== "destroy" || spec.side !== "own") continue
        for (const id of preludeTargetOf(spec, targets)) out.add(id)
    }
    return out
}

// 召喚前の破壊によってリザーブに戻るコア数（通常コアとソウルコア有無）
export function summonPreludeReturnedCores(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): { normal: number; soul: boolean } {
    const destroyIds = summonPreludeDestroyIds(board, pid, cardId, targets, origin)
    if (destroyIds.size === 0) return { normal: 0, soul: false }
    const player = board.players[pid]
    let normal = 0
    let soul = false
    for (const sp of player.field.spirits) {
        if (!destroyIds.has(sp.instanceId)) continue
        const hasSoul = player.soulCore?.zone === "instance" && player.soulCore.instanceId === sp.instanceId
        if (hasSoul) {
            soul = true
            normal += Math.max(0, sp.cores - 1)
        } else {
            normal += sp.cores
        }
    }
    return { normal, soul }
}

// 破壊対象を盤面から除いた浅いコピー（破壊が支払いより先のため、軽減シンボルは破壊後の盤面で数える）
export function boardAfterPreludeDestroy(board: Board, pid: PlayerId, destroyIds: ReadonlySet<string>): Board {
    if (destroyIds.size === 0) return board
    const player = board.players[pid]
    return {
        ...board,
        players: {
            ...board.players,
            [pid]: {
                ...player,
                field: {
                    ...player.field,
                    spirits: player.field.spirits.filter((s) => !destroyIds.has(s.instanceId)),
                },
            },
        },
    }
}

export type SummonCostWithPreludeOpts = {
    exReductionSymbols?: Color[]
    fromHand?: boolean
    origin?: "deck" | "trash" | "tegamoto" | "tegamotoFaceDown"
    costOverride?: number
    millDeckCount?: number
    flashTrashExcludeCount?: number
    viaShinsoku?: boolean
    preventedKeys?: ReadonlySet<string>
    summonOrigin?: SummonOrigin
    excludeSymbolIds?: ReadonlySet<string>
    flashSummonEffectId?: string
}

// 出どころが渡されていないとき：手札からの召喚として呼ばれていれば手札（番号は不明）、それ以外は置き場なし（手札限定の効果は出ない）
function preludeOriginOf(opts: SummonCostWithPreludeOpts): SummonOrigin | undefined {
    if (opts.summonOrigin !== undefined) return opts.summonOrigin
    return opts.origin === undefined && opts.fromHand !== false ? { zone: "hand", index: -1 } : undefined
}

// preludeTargets を反映した召喚コスト（破壊後の盤面で軽減を計算し、軽減後コストから prelude 分を引く。余分コストは下回らない）
export function summonCostWithPrelude(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    opts: SummonCostWithPreludeOpts = {},
): number {
    const cardData = card(cardId)
    const origin = preludeOriginOf(opts)
    const destroyIds = summonPreludeDestroyIds(board, pid, cardId, targets, origin)
    const afterBoard = boardAfterPreludeDestroy(board, pid, destroyIds)
    const setCost = summonPreludeSetCost(board, pid, cardId, targets, origin)
    const mergedCostOverride =
        setCost === undefined
            ? opts.costOverride
            : opts.costOverride === undefined
              ? setCost
              : Math.min(opts.costOverride, setCost)
    const forceFullReduction = summonPreludeFillAllReduction(board, pid, cardId, targets, origin)
    const eff = effectiveCost(
        afterBoard,
        pid,
        cardData,
        false,
        opts.exReductionSymbols ?? [],
        false,
        opts.fromHand ?? true,
        forceFullReduction,
        opts.origin,
        mergedCostOverride,
        false,
        false,
        opts.millDeckCount ?? 0,
        undefined,
        undefined,
        opts.flashTrashExcludeCount ?? 0,
        opts.viaShinsoku === true,
        opts.excludeSymbolIds,
        opts.flashSummonEffectId,
    )
    const discount = summonPreludeReduction(board, pid, cardId, targets, opts.preventedKeys, origin)
    if (discount <= 0) return eff
    const surcharge = summonSurcharge(afterBoard, pid, cardData, false, [], undefined)
    return Math.max(surcharge, eff - discount)
}

// takeGrandwalkerCores の既定配分（先頭候補から requiredCores 個を割り振る。事前見積もり・AI向け）
export function defaultGrandwalkerCoreAllocations(spec: SummonPreludeSpec): { instanceId: string; count: number }[] {
    let rem = spec.requiredCores ?? 0
    const out: { instanceId: string; count: number }[] = []
    for (const id of spec.candidateIds) {
        if (rem <= 0) break
        const avail = spec.takeableById?.[id] ?? 0
        if (avail <= 0) continue
        const take = Math.min(rem, avail)
        out.push({ instanceId: id, count: take })
        rem -= take
    }
    return rem === 0 ? out : []
}

// 手札使用可否の事前見積もり用（handUsageOptions）：最大軽減を選んだときの最小コスト
export function minCostWithSummonPrelude(
    board: Board,
    pid: PlayerId,
    cardId: string,
    opts: SummonCostWithPreludeOpts = {},
): number {
    const origin = preludeOriginOf(opts)
    const specs = summonPreludeSpecs(board, pid, cardId, origin)
    if (specs.length === 0) return summonCostWithPrelude(board, pid, cardId, undefined, opts)
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    const bestTargets: SummonPreludeTarget[] = []
    for (const spec of specs) {
        if (spec.reduceBy.kind === "setCost") {
            if (spec.op === "takeGrandwalkerCores") {
                const allocs = defaultGrandwalkerCoreAllocations(spec)
                if (allocs.length > 0) {
                    bestTargets.push({
                        effectId: spec.effectId,
                        ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                        instanceIds: [],
                        coreAllocations: allocs,
                    })
                }
            } else {
                bestTargets.push({
                    effectId: spec.effectId,
                    ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                    instanceIds: spec.candidateIds.slice(0, spec.maxCount),
                })
            }
        } else if (spec.reduceBy.kind === "perCount" || spec.reduceBy.kind === "fixed" || spec.reduceBy.kind === "fillAllReduction") {
            const ids = spec.candidateIds.slice(0, spec.maxCount)
            bestTargets.push({
                effectId: spec.effectId,
                ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                instanceIds: ids,
            })
        } else if (spec.reduceBy.kind === "targetCost") {
            const targetPid = spec.side === "own" ? pid : oppPid
            const spirits = board.players[targetPid].field.spirits
            const src = spec.reduceBy.source
            const costIfEffective = (s: CardInstance | undefined): number => {
                if (!s) return -1
                if (src === "exhausted") return spec.op === "exhaust" && summonPreludeExhaustEffective(board, pid, spec, targetPid, s) ? instBaseCost(s) : -1
                if (src === "destroyed") return spec.op === "destroy" ? instBaseCost(s) : -1
                const _exhaustive: never = src
                throw new Error(`未対応の summonPrelude targetCost.source: ${String(_exhaustive)}`)
            }
            const ranked = [...spec.candidateIds].sort((a, b) => {
                const sa = spirits.find((s) => s.instanceId === a)
                const sb = spirits.find((s) => s.instanceId === b)
                return costIfEffective(sb) - costIfEffective(sa)
            })
            bestTargets.push({
                effectId: spec.effectId,
                ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                instanceIds: ranked.slice(0, spec.maxCount),
            })
        } else {
            const _exhaustive: never = spec.reduceBy
            throw new Error(`未対応の summonPrelude reduceBy: ${JSON.stringify(_exhaustive)}`)
        }
    }
    return summonCostWithPrelude(board, pid, cardId, bestTargets, opts)
}

// validateSummon 向け：preludeTargets の検証・破壊対象と paySources の重複確認・返還コア・軽減後コスト計算をまとめて返す
export function validateSummonPreludeForSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    targets: SummonPreludeTarget[] | undefined,
    paySources: PaySource[] | undefined,
    costOpts: SummonCostWithPreludeOpts,
    origin?: SummonOrigin,
): { error: string } | { destroyIds: Set<string>; returned: { normal: number; soul: boolean }; cost: number } {
    const error = validateSummonPreludeTargets(board, pid, cardId, targets, origin)
    if (error) return { error }
    const destroyIds = summonPreludeDestroyIds(board, pid, cardId, targets, origin)
    if (destroyIds.size > 0 && (paySources ?? []).some((src) => destroyIds.has(src.instanceId))) {
        return { error: "召喚前の破壊対象に選んだスピリットは支払い元に使えません" }
    }
    return {
        destroyIds,
        returned: summonPreludeReturnedCores(board, pid, cardId, targets, origin),
        cost: summonCostWithPrelude(board, pid, cardId, targets, { ...costOpts, ...(origin !== undefined ? { summonOrigin: origin } : {}) }),
    }
}
