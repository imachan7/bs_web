// ブロックの追加コスト（blockCost の discardHand・discardMagic・excludeHand・lifeCoreToTrash 等）の検証・重複排除・選択待ち・解決（#1719・F55A-14）
import { battleSides, canDiscardHand, findCombatant, instKind, isMagicCard, timedContentsOn } from "../../../shared/rules"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { handCardImmuneFor } from "../../../shared/rules/handImmunity"
import type { CardInstance, GameState, PlayerId, TimedContent } from "../type"
import { getCard, log, suspend } from "./GameState"
import { normalLifeOf } from "./lifeCores"
import { canPayLife, lifeCostQuery } from "./lifeGate"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { takeFromHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

type BlockCostContent = Extract<TimedContent, { type: "blockCost" }>
type BlockHandTollKind = "discardHand" | "discardMagic" | "excludeHand"

// noStackId を持つ blockCost は同一IDにつき最初の1件だけ適用する（F55A-14・BS55-018 の〔重複不可〕）
export function activeBlockCosts(state: GameState, costAttacker: CardInstance | undefined): BlockCostContent[] {
    if (!costAttacker) return []
    const out: BlockCostContent[] = []
    const seen = new Set<string>()
    for (const c of timedContentsOn(state, costAttacker)) {
        if (c.type !== "blockCost") continue
        if (c.noStackId !== undefined) {
            if (seen.has(c.noStackId)) continue
            seen.add(c.noStackId)
        }
        out.push(c)
    }
    return out
}

// RuleValidator.validateBlock から呼ぶ blockCost の支払い可否検証（lifeCoreToTrash・excludeHand・noStackId を一括処理）
export function validateBlockCostTolls(
    state: GameState,
    pid: PlayerId,
    attackerPid: PlayerId,
    inst: CardInstance,
    costAttacker: CardInstance | undefined,
): { error: string | null; fieldCoreToll: number } {
    let fieldCoreToll = 0
    const srcType = costAttacker ? getCard(costAttacker.cardId).type : undefined
    for (const c of activeBlockCosts(state, costAttacker)) {
        if (c.cost === "destroyOwnSpirit" || c.cost === "heavyExhaustOwnSpirit" || c.cost === "spiritCoreToVoid" || c.cost === "spiritCoreToTrash" || c.cost === "reserveCoreToTrash") continue
        if ((c.cost === "lifeCoreToReserve" || c.cost === "lifeCoreToVoid" || c.cost === "lifeCoreToTrash") && (!c.ultimateOnly || instKind(inst) === "ultimate")) {
            const availLife =
                c.cost === "lifeCoreToVoid" || (c.cost === "lifeCoreToTrash" && soulCoreToTrashBlocked(state, pid))
                    ? normalLifeOf(state, pid)
                    : state.players[pid].life
            if (availLife < c.count || !canPayLife(state, lifeCostQuery(pid, c.count, null, attackerPid))) {
                return { error: "ライフのコアが足りないためブロックできません", fieldCoreToll }
            }
        }
        if (c.cost === "fieldCoreToTrash") fieldCoreToll += c.count
        if (c.cost === "discardHand" && (state.players[pid].hand.length < c.count || !canDiscardHand(state, pid))) {
            return { error: "手札を破棄できないためブロックできません", fieldCoreToll }
        }
        if (c.cost === "discardMagic" && !canDiscardHand(state, pid)) {
            return { error: "手札を破棄できないためブロックできません", fieldCoreToll }
        }
        if (c.cost === "discardMagic" && state.players[pid].hand.filter((id) => isMagicCard(getCard(id), "hand", state, pid)).length < c.count) {
            return { error: "手札にマジックカードがないためブロックできません", fieldCoreToll }
        }
        // F55A-14（BS55-018・Q8611）：手札耐性があるカードは除外できないため候補から外して枚数を確認する
        if (c.cost === "excludeHand") {
            const excludable = state.players[pid].hand.filter((id) => !handCardImmuneFor(state, pid, id, srcType)).length
            if (excludable < c.count) {
                return { error: "除外できる手札が足りないためブロックできません", fieldCoreToll }
            }
        }
    }
    return { error: null, fieldCoreToll }
}

function collectBlockDiscardTolls(state: GameState, pid: PlayerId, declaredBlockers: CardInstance[]): BlockHandTollKind[] {
    if (!state.battle) return []
    const { attackerPid } = battleSides(state)
    const out: BlockHandTollKind[] = []
    for (const _declared of declaredBlockers) {
        const costAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
        for (const c of activeBlockCosts(state, costAttacker)) {
            if (c.cost !== "discardHand" && c.cost !== "discardMagic" && c.cost !== "excludeHand") continue
            for (let i = 0; i < c.count; i++) out.push(c.cost)
        }
    }
    return out
}

function discardCandidates(state: GameState, pid: PlayerId, kind: BlockHandTollKind, picked: number[]): number[] {
    const hand = state.players[pid].hand
    const srcType = state.battle
        ? (() => {
              const a = findCombatant(state.players[battleSides(state).attackerPid], state.battle.attackerInstanceId)
              return a ? getCard(a.cardId).type : undefined
          })()
        : undefined
    const out: number[] = []
    for (let i = 0; i < hand.length; i++) {
        if (picked.includes(i)) continue
        if (kind === "excludeHand") {
            if (!handCardImmuneFor(state, pid, hand[i]!, srcType)) out.push(i)
            continue
        }
        if (kind === "discardHand" || isMagicCard(getCard(hand[i]!), "hand", state, pid)) out.push(i)
    }
    return out
}

// 対話時に、ブロックの追加コストで破棄/除外する手札を選ぶ余地があれば選択待ちを立てて true を返す。
// 選ぶ余地が無い（候補数 <= 残りの必要枚数）ときは聞かずに pickedHandIndices へ自動で詰めて次へ進む
export function askBlockDiscardIfNeeded(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    directed: boolean,
    coBlockerInstanceId: string | undefined,
    declaredBlockers: CardInstance[],
    soulAnswers: boolean[],
    pickedHandIndices: number[],
): boolean {
    if (!state.interactiveTargets) return false
    const tolls = collectBlockDiscardTolls(state, pid, declaredBlockers)
    for (let i = pickedHandIndices.length; i < tolls.length; i++) {
        const kind = tolls[i]!
        const candidates = discardCandidates(state, pid, kind, pickedHandIndices)
        if (candidates.length === 0) break
        const need = kind === "discardMagic"
            ? tolls.slice(i).filter((k) => k === "discardMagic").length
            : kind === "excludeHand"
              ? tolls.slice(i).filter((k) => k === "excludeHand").length
              : tolls.length - i
        if (candidates.length <= need) {
            pickedHandIndices.push(candidates[0]!)
            continue
        }
        const verb = kind === "excludeHand" ? "ゲームから除外する" : "破棄する"
        const label = kind === "discardMagic" ? "マジックカード" : "手札"
        const prompt = tolls.length > 1
            ? `ブロックのコストとして${verb}${label}を選んでください（${String(i + 1)}/${String(tolls.length)}枚目）`
            : `ブロックのコストとして${verb}${label}を選んでください`
        suspend(state, {
            pid,
            kind: "card",
            cardZone: "hand",
            cardIndices: candidates,
            prompt,
            candidates: [],
            optional: false,
            blockDiscardPick: {
                blockerPid: pid,
                instanceId,
                directed,
                ...(coBlockerInstanceId !== undefined ? { coBlockerInstanceId } : {}),
                soulAnswers,
                pickedHandIndices: [...pickedHandIndices],
            },
            action: { type: "noop" },
            selfInstanceId: instanceId,
        })
        return true
    }
    return false
}

// 選んだ（または非対話で自動決定した）手札をまとめて破棄/除外する。元のインデックスがずれないよう降順で抜く
export function applyBlockDiscardTolls(
    state: GameState,
    pid: PlayerId,
    declaredBlockers: CardInstance[],
    pickedHandIndices?: number[],
): void {
    const tolls = collectBlockDiscardTolls(state, pid, declaredBlockers)
    if (tolls.length === 0) return
    const blockerPlayer = state.players[pid]
    const indices = pickedHandIndices ? [...pickedHandIndices] : []
    for (let i = indices.length; i < tolls.length; i++) {
        const candidates = discardCandidates(state, pid, tolls[i]!, indices)
        if (candidates.length === 0) break
        indices.push(candidates[0]!)
    }
    const pairs: { idx: number; kind: BlockHandTollKind }[] = []
    for (let i = 0; i < indices.length; i++) {
        const idx = indices[i]!
        if (blockerPlayer.hand[idx] !== undefined) pairs.push({ idx, kind: tolls[i] ?? "discardHand" })
    }
    const discardedIds: string[] = []
    for (const { idx, kind } of pairs) {
        const cardId = blockerPlayer.hand[idx]!
        if (kind === "excludeHand") {
            blockerPlayer.excludedCards.push(cardId)
            log(state, `${blockerPlayer.name}はブロックのため手札の${getCard(cardId).name}をゲームから除外した。`)
        } else {
            putToTrash(state, pid, cardId)
            discardedIds.push(cardId)
            log(state, `${blockerPlayer.name}はブロックのため手札の${getCard(cardId).name}を破棄した。`)
        }
    }
    for (const idx of [...pairs.map((p) => p.idx)].sort((a, b) => b - a)) {
        takeFromHand(state, pid, idx)
    }
    if (discardedIds.length > 0) {
        notifyCardsPutToTrashByEffect(state, pid, discardedIds.map((cardId) => ({ cardId, from: "hand" as const })))
    }
}
