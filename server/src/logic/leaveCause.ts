// 「このスピリットを消滅/破壊した相手のスピリット/アルティメット」「〜したマジック」の割り出し（CB01-008）。
// 待機に入る時点で WaitingState.leaveCause に控え、誘発を集めるときに action と対象へ入れて運ぶ
import { battlers, instKind } from "../../../shared/rules"
import { grantedFamilies } from "./removal"
import type { CardInstance, DestroyContext, EffectDef, GameState, PlayerId } from "../type"
import type { LeaveCause } from "../types/leaveCause"

type FieldEventEntry = Extract<EffectDef, { kind: "fieldEvent" }>

export function leaveCauseOf(state: GameState, ownerPid: PlayerId, context: DestroyContext | undefined): LeaveCause | undefined {
    if (context?.battle !== undefined) {
        const instanceId = context.battleOpponent?.instanceId ?? context.battle.jugekiBy
        return context.sourcePid === ownerPid || instanceId === undefined ? undefined : { kind: "battler", instanceId }
    }
    const current = state.currentEffectSource
    // 消滅（コアの取り除き）の文脈は発生源を持たないので、解決中の効果で見る
    const source =
        context?.sourcePid !== undefined
            ? { pid: context.sourcePid, type: context.sourceType, instanceId: context.sourceInstanceId, cardId: context.sourceCardId }
            : current
    if (source === undefined || source.pid === ownerPid) return undefined
    if (source.type === "magic") {
        if (source.cardId === undefined || current?.pid !== source.pid || current.cardId !== source.cardId) return undefined
        const slot = current.magicSlot ?? (current.burst === true ? "burst" : undefined)
        return slot === undefined ? undefined : { kind: "magic", cardId: source.cardId, slot }
    }
    // 異魔神ブレイヴで合体先が2体のときは先頭の1体（どちらが原因かを決める裁定が無い）
    const inst = battlers(state.players[source.pid]).find(
        (s) => s.instanceId === source.instanceId || (s.braveRefs ?? []).some((r) => r.instanceId === source.instanceId),
    )
    return inst === undefined ? undefined : { kind: "battler", instanceId: inst.instanceId }
}

// Q23045：相手のフィールドにいるスピリットの効果かバトルで離れるときの、そのスピリットの今の系統。
// バースト効果と、ブレイヴ・ネクサス・マジック・手札のカードの効果は含まない
export function byOpponentSpiritOf(state: GameState, ownerPid: PlayerId, context: DestroyContext | undefined): { families: string[] } | undefined {
    const current = state.currentEffectSource
    let pid: PlayerId | undefined
    let instanceId: string | undefined
    if (context?.battle !== undefined) {
        pid = context.sourcePid
        instanceId = context.battleOpponent?.instanceId ?? context.battle.jugekiBy
    } else {
        if ((context?.sourceType ?? current?.type) !== "spirit" || current?.burst === true) return undefined
        pid = context?.sourcePid ?? current?.pid
        instanceId = context?.sourceInstanceId ?? current?.instanceId
    }
    if (pid === undefined || pid === ownerPid) return undefined
    const inst = battlers(state.players[pid]).find((s) => s.instanceId === instanceId)
    if (inst === undefined || instKind(inst) !== "spirit") return undefined
    return { families: grantedFamilies(state, pid, inst) }
}

// 「相手によってフィールドを離れる」＝相手の効果・バトルのBP比べ・相手による消滅。自分の効果で離れた場合は含まない
export function leftByOpponent(ownerPid: PlayerId, context: DestroyContext | undefined): boolean {
    return (context?.sourcePid !== undefined && context.sourcePid !== ownerPid) || context?.battle !== undefined || context?.vanishedByOpponent === true
}

export function leaveCauseOn(inst: CardInstance | undefined): LeaveCause | undefined {
    return inst?.waiting?.kind === "destroy" || inst?.waiting?.kind === "vanish" ? inst.waiting.leaveCause : undefined
}

export function causeBattlerId(inst: CardInstance | undefined): string | undefined {
    const cause = leaveCauseOn(inst)
    return cause?.kind === "battler" ? cause.instanceId : undefined
}

// 発揮し直すマジックを action に入れる（選択待ち・再開を挟んでも一緒に運ばれる）
export function bindCauseMagic(effect: FieldEventEntry, inst: CardInstance | undefined): FieldEventEntry {
    if (effect.action.type !== "repeatCauseMagicEffect") return effect
    const cause = leaveCauseOn(inst)
    return cause?.kind === "magic" ? { ...effect, action: { ...effect.action, cause } } : effect
}
