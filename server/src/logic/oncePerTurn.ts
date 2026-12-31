// 「ターンに1回」の記録。誘発・ステップ・起動・マジック無効・マジックで共有する。
// 「ターンに1回、Aする。」は個体ごと（既定）、「Aする。この効果はターンに1回しか使えない。」は
// プレイヤーごと・カード名ごと（onceScope:"name"。2026-10-01 ユーザー提供のルール）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { sagaOnceHost } from "../../../shared/rules/sagaBrave"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard } from "./GameState"

export type OnceSlot = "triggeredUsedTurn" | "stepUsedTurn" | "activatedUsedTurn" | "magicNegateUsedTurn"
type OnceEffect = { id: string; onceScope?: "name" }

// 同じカードの別個体・再召喚・別版でも同名なら同じ枠になるよう、cardId でなく名前で引く
export function onceNameKey(cardId: string, effectId: string): string {
    return getCard(cardId).name + effectId.slice(effectId.lastIndexOf("-e"))
}

// 個体を持たないマジック用。常に名前で数える
export function isOnceNameUsed(state: GameState, pid: PlayerId, cardId: string, effectId: string): boolean {
    return state.players[pid].onceByNameUsed?.[onceNameKey(cardId, effectId)] === state.turn
}

export function markOnceNameUsed(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    ;(state.players[pid].onceByNameUsed ??= {})[onceNameKey(cardId, effectId)] = state.turn
}

export function ownerPidOfInstance(state: GameState, inst: CardInstance): PlayerId | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        const lent = state.players[pid].turnVirtualInstances
        if (f.spirits.includes(inst) || f.ultimates.includes(inst) || nexusInstances(state.players[pid]).includes(inst) || f.combinedBraves.includes(inst) || lent.includes(inst)) return pid
        const id = inst.instanceId
        if ([...f.spirits, ...f.ultimates, ...nexusInstances(state.players[pid]), ...f.combinedBraves, ...lent].some((x) => x.instanceId === id)) return pid
    }
    return undefined
}

export function isOnceUsed(state: GameState, pid: PlayerId, inst: CardInstance, effect: OnceEffect, slot: OnceSlot): boolean {
    if (effect.onceScope === "name") return state.players[pid].onceByNameUsed?.[onceNameKey(inst.cardId, effect.id)] === state.turn
    if (slot === "magicNegateUsedTurn") return inst.magicNegateUsedTurn === state.turn
    if (inst[slot]?.[effect.id] === state.turn) return true
    const sh = sagaOnceHost(state.players[pid], inst, effect.id)
    return sh !== undefined && sh.host[slot]?.[sh.key] === state.turn
}

// 「ターンにN回まで」（maxPerTurn）。このターンに発揮した回数
export function usedCountThisTurn(state: GameState, inst: CardInstance, effectId: string): number {
    const rec = inst.triggeredUsedCount?.[effectId]
    return rec !== undefined && rec.turn === state.turn ? rec.count : 0
}

export function markUsedOnceThisTurn(state: GameState, inst: CardInstance, effectId: string): void {
    const rec = inst.triggeredUsedCount?.[effectId]
    ;(inst.triggeredUsedCount ??= {})[effectId] = { turn: state.turn, count: rec !== undefined && rec.turn === state.turn ? rec.count + 1 : 1 }
}

// 「ターンにN回まで」の名前スコープ版（activated の maxPerTurn＋onceScope:"name"）。キーは onceNameKey と同じ
export function usedNameCountThisTurn(state: GameState, pid: PlayerId, cardId: string, effectId: string): number {
    const rec = state.players[pid].onceByNameUsedCount?.[onceNameKey(cardId, effectId)]
    return rec !== undefined && rec.turn === state.turn ? rec.count : 0
}

export function markNameUsedOnceThisTurn(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    const key = onceNameKey(cardId, effectId)
    const rec = state.players[pid].onceByNameUsedCount?.[key]
    ;(state.players[pid].onceByNameUsedCount ??= {})[key] = { turn: state.turn, count: rec !== undefined && rec.turn === state.turn ? rec.count + 1 : 1 }
}

export function markOnceUsed(state: GameState, pid: PlayerId, inst: CardInstance, effect: OnceEffect, slot: OnceSlot): void {
    if (effect.onceScope === "name") {
        ;(state.players[pid].onceByNameUsed ??= {})[onceNameKey(inst.cardId, effect.id)] = state.turn
    } else if (slot === "magicNegateUsedTurn") {
        inst.magicNegateUsedTurn = state.turn
    } else {
        inst[slot] = { ...(inst[slot] ?? {}), [effect.id]: state.turn }
        const sh = sagaOnceHost(state.players[pid], inst, effect.id)
        if (sh !== undefined) sh.host[slot] = { ...(sh.host[slot] ?? {}), [sh.key]: state.turn }
    }
}

// 解決の直前に枠を取る。名前スコープの効果は集める時点では記録せず、ここで取る
// （同名の1体目が払えず不発なら枠を戻し、2体目が使えるようにするため）
export function claimOnce(state: GameState, pid: PlayerId, inst: CardInstance, effect: OnceEffect, slot: OnceSlot): boolean {
    if (isOnceUsed(state, pid, inst, effect, slot)) return false
    markOnceUsed(state, pid, inst, effect, slot)
    return true
}

// 発揮しなかったと分かったときの巻き戻し。発生源が場を離れて持ち主を引けない場合は戻せない（名前の枠は消費されたまま）
export function revertOnceUsed(state: GameState, inst: CardInstance, effectId: string, slot: OnceSlot): void {
    const baseId = effectId.includes("@") ? effectId.slice(0, effectId.indexOf("@")) : effectId
    const effect = getCard(inst.cardId).effects.find((e) => e.id === baseId)
    if (effect && "onceScope" in effect && effect.onceScope === "name") {
        const pid = ownerPidOfInstance(state, inst)
        const used = pid && state.players[pid].onceByNameUsed
        if (used) delete used[onceNameKey(inst.cardId, effectId)]
    } else if (slot === "magicNegateUsedTurn") {
        delete inst.magicNegateUsedTurn
    } else {
        if (inst[slot]) {
            const rest = { ...inst[slot] }
            delete rest[effectId]
            inst[slot] = rest
        }
        // 神話ブレイヴの合体先に付けた記録も消す（markOnceUsed と対）
        const pid = ownerPidOfInstance(state, inst)
        const sh = pid !== undefined ? sagaOnceHost(state.players[pid], inst, effectId) : undefined
        if (sh !== undefined && sh.host[slot]) {
            const rest = { ...sh.host[slot] }
            delete rest[sh.key]
            sh.host[slot] = rest
        }
    }
}

// 〔バトル1回〕（kind:"activated" の oncePerBattle）。上のターン単位の枠とは別にバトル単位で数え、
// clearBattle で消える（バトルが終われば次のバトルでもう一度使える）
export function isOncePerBattleUsed(state: GameState, inst: CardInstance, effectId: string): boolean {
    return state.activatedUsedBattle?.[`${inst.instanceId}/${effectId}`] === true
}

export function markOncePerBattleUsed(state: GameState, inst: CardInstance, effectId: string): void {
    ;(state.activatedUsedBattle ??= {})[`${inst.instanceId}/${effectId}`] = true
}

export function revertOncePerBattleUsed(state: GameState, inst: CardInstance, effectId: string): void {
    if (!state.activatedUsedBattle) return
    delete state.activatedUsedBattle[`${inst.instanceId}/${effectId}`]
}

// 《煌臨》・入れ替えでカードが替わっても同じスピリットなので、同じカードの「ターンに1回」は使用済みのまま（Q14041・Q14049）。
// 効果 id で引く記録（activatedUsedTurn・triggeredUsedTurn・triggeredUsedCount・stepUsedTurn）は、別のカードの効果とは
// 混ざらないので触らない。id を持たない記録だけ、別のカードに替わったときに外す
export function clearUsedRecordsOnCardSwap(inst: CardInstance, oldCardId: string): void {
    if (inst.cardId === oldCardId) return
    delete inst.magicNegateUsedTurn
    delete inst.reviveOnDestroyUsedTurn
    delete inst.reviveOnDestroyUsedCount
    delete inst.sokuFreeSummonUsedTurn
    delete inst.magicFreeUseTurn
    delete inst.magicFreeUseCount
    delete inst.kyoshuUsed
}
