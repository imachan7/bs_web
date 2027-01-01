// 創界石ネクサスの《解封》（docs/design/TENSEI_LATTER.md §1）。
// 条件はカードの必須欄 unseal に書き、いつ・何個置くか（常にボイドから1個）はここだけに書く。
// ボイドからのコア増加阻害で止まらず（Q1384）、ボイドからのコア増加誘発も起こさない（Q1385）。
import {
    cardNameContains,
    instAllCosts,
    instEffectsSuppressed,
    instKind,
    instNonContinuousEffectsSuppressed,
    spiritHasFamily,
} from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CollectedTrigger } from "../blockDeclared"
import type { CardInstance, GameState, PlayerId, UnsealFrontFilter, UnsealWhen } from "../../type"
import { heldEffectId, holdDerived } from "../derivedSettle"
import { resolveAction } from "../EffectModules"
import { resolveCollected, type FieldEventExtraItem } from "../fieldEventTriggers"
import { findInstanceAnywhere, getCard, log, pushResumeFrames } from "../GameState"
import { notifyOwnCoresReached } from "../rebirth"
import { lastBurstSummonedOf } from "../record"
import { requestActivationConfirm } from "../targeting"

function unsealOf(stone: CardInstance): UnsealWhen {
    const unseal = getCard(stone.cardId).unseal
    if (unseal === undefined) throw new Error(`《解封》を持たないカードが創界石ネクサスの置き場にある: ${stone.cardId}`)
    return unseal
}

// 効果発揮不可中は《解封》も止まる（Q1399）。共通ルール自体は止まらない（Q1398）
function unsealActive(stone: CardInstance): boolean {
    return stone.waiting === undefined && !instEffectsSuppressed(stone) && !instNonContinuousEffectsSuppressed(stone)
}

function matchesFrontFilter(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    filter: UnsealFrontFilter,
    minCost: number,
): boolean {
    if (!instAllCosts(inst).some((c) => c >= minCost)) return false
    if (filter.family !== undefined) return spiritHasFamily(state, pid, inst, filter.family)
    if (filter.nameIncludes !== undefined) return cardNameContains(inst, filter.nameIncludes)
    const _never: never = filter
    throw new Error(`想定外の UnsealFrontFilter: ${JSON.stringify(_never)}`)
}

function itemOf(state: GameState, pid: PlayerId, stone: CardInstance): FieldEventExtraItem {
    return {
        key: `unseal:${pid}:${stone.cardId}`,
        label: `${state.players[pid].name}の${getCard(stone.cardId).name}《解封》`,
        action: { type: "unsealTrigger" },
        selfInstanceId: stone.instanceId,
        actorPid: pid,
    }
}

// 召喚・転醒・アタック・ライフ減少の列へ積む形（同じ創界石は1つの解決で1個まで：Q1394・Q23208）
export function collectUnseal(state: GameState, items: FieldEventExtraItem[]): CollectedTrigger[] {
    return items.map((item) => ({
        key: item.key,
        label: item.label,
        frame: { kind: "action", selfInstanceId: item.selfInstanceId, actorPid: item.actorPid, action: item.action },
        mergeKey: `unseal:${item.selfInstanceId}`,
        run: () =>
            resolveAction(
                state,
                item.actorPid,
                item.selfInstanceId === null ? null : (findInstanceAnywhere(state, item.selfInstanceId) ?? null),
                item.action,
            ),
    }))
}

// 1. 召喚（summonOrFlip）：同時に2体召喚しても創界石1つにつき1個（Q1394）。創界石の配置と同時に召喚した分は置けない（Q1393）
export function unsealSummonItems(
    state: GameState,
    pid: PlayerId,
    arrived: CardInstance[],
    placedTogether: string[],
): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const stone of state.players[pid].field.creationStones) {
        if (placedTogether.includes(stone.instanceId) || !unsealActive(stone)) continue
        const unseal = unsealOf(stone)
        if (unseal.on !== "summonOrFlip") continue
        const hit = arrived.some(
            (inst) =>
                inst.instanceId !== stone.instanceId &&
                instKind(inst) === "spirit" &&
                matchesFrontFilter(state, pid, inst, unseal.filter, unseal.minCost),
        )
        if (hit) out.push(itemOf(state, pid, stone))
    }
    return out
}

// 2. 転醒（summonOrFlip）：条件は裏返る前の面（flippedFrom）で判定する（Q1313・Q1400）
export function unsealFlipItems(state: GameState, pid: PlayerId, flippedFrom: CardInstance): FieldEventExtraItem[] {
    if (getCard(flippedFrom.cardId).type !== "spirit") return []
    const out: FieldEventExtraItem[] = []
    for (const stone of state.players[pid].field.creationStones) {
        if (stone.instanceId === flippedFrom.instanceId || !unsealActive(stone)) continue
        const unseal = unsealOf(stone)
        if (unseal.on !== "summonOrFlip") continue
        if (matchesFrontFilter(state, pid, flippedFrom, unseal.filter, unseal.minCost)) {
            out.push(itemOf(state, pid, stone))
        }
    }
    return out
}

// 3. アタック（attack）
export function unsealAttackItems(state: GameState, pid: PlayerId, attacker: CardInstance): FieldEventExtraItem[] {
    if (instKind(attacker) !== "spirit") return []
    const out: FieldEventExtraItem[] = []
    for (const stone of state.players[pid].field.creationStones) {
        if (!unsealActive(stone)) continue
        const unseal = unsealOf(stone)
        if (unseal.on !== "attack") continue
        if (matchesFrontFilter(state, pid, attacker, unseal.filter, unseal.minCost)) {
            out.push(itemOf(state, pid, stone))
        }
    }
    return out
}

// 4. ライフ減少（lifeReduced）
export function unsealLifeReducedItems(state: GameState, sides: readonly PlayerId[]): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const pid of sides) {
        for (const stone of state.players[pid].field.creationStones) {
            if (!unsealActive(stone)) continue
            const unseal = unsealOf(stone)
            if (unseal.on !== "lifeReduced") continue
            out.push(itemOf(state, pid, stone))
        }
    }
    return out
}

// フィールドにいる自分のスピリットの効果か（Q1401・Q1402）。
// 召喚前バースト・【アクセル】・『このブレイヴの召喚時』は満たさない。バースト召喚後のドロー／コア増加は満たす（Q1401）
function fieldSpiritEffectSource(state: GameState): { pid: PlayerId; inst: CardInstance } | null {
    const src = state.currentEffectSource
    if (src === undefined || src.type !== "spirit") return null
    const player = state.players[src.pid]
    if (src.instanceId !== undefined) {
        const inst = player.field.spirits.find((s) => s.instanceId === src.instanceId)
        return inst !== undefined ? { pid: src.pid, inst } : null
    }
    if (src.burst === true) {
        const burstId = lastBurstSummonedOf(state)
        if (burstId === undefined) return null
        const inst = player.field.spirits.find((s) => s.instanceId === burstId)
        return inst !== undefined ? { pid: src.pid, inst } : null
    }
    return null
}

function notifyBySpiritEffect(state: GameState, kind: "drawBySpirit" | "voidCoreBySpirit"): void {
    if (state.winner) return
    const src = fieldSpiritEffectSource(state)
    if (src === null) return
    const extras: FieldEventExtraItem[] = []
    for (const stone of state.players[src.pid].field.creationStones) {
        if (!unsealActive(stone)) continue
        const unseal = unsealOf(stone)
        if (unseal.on !== kind) continue
        if (!spiritHasFamily(state, src.pid, src.inst, unseal.family)) continue
        extras.push(itemOf(state, src.pid, stone))
    }
    if (extras.length === 0) return
    const collected = collectUnseal(state, extras)
    const held = heldEffectId(state)
    if (held !== undefined) {
        holdDerived(state, held, collected)
    } else if (state.pendingChoice) {
        pushResumeFrames(state, collected.map((i) => i.frame))
    } else {
        resolveCollected(state, collected)
    }
}

// 5a. 場のスピリットによるドロー（drawBySpirit：相手がドローした場合も満たす Q1403）
export function notifyUnsealDraw(state: GameState): void {
    notifyBySpiritEffect(state, "drawBySpirit")
}

// 5b. 場のスピリットによるボイドからのコア増加（voidCoreBySpirit：創界神/創界石は対象外 Q1397、1効果2回は1個 Q23208、相手増加も可 Q1403）
export function notifyUnsealVoidCore(state: GameState): void {
    notifyBySpiritEffect(state, "voidCoreBySpirit")
}

const unsealTriggerHandler: ActionHandler<"unsealTrigger"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (self === null || !state.players[owner].field.creationStones.includes(self) || !unsealActive(self)) return
    const name = getCard(self.cardId).name
    if (state.interactiveTargets && state.players[owner].oracleMode === "ask" && action.confirmed !== true) {
        requestActivationConfirm(
            state,
            owner,
            `${name}《解封》：ボイドからコア1個を置きますか？`,
            { ...action, confirmed: true },
            self,
            undefined,
            undefined,
            "置く",
        )
        return
    }
    // 《解封》はボイド増加阻害で止まらず（Q1384）、ボイド増加誘発も起こさない（Q1385）
    self.cores += 1
    log(state, `${name}《解封》：ボイドからコア1個を置いた。（${self.cores}個）`)
    notifyOwnCoresReached(state, owner, self)
}

const handlers: Pick<ActionRegistry, "unsealTrigger"> = {
    unsealTrigger: unsealTriggerHandler,
}

export default handlers
