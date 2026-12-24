// 煌臨元カード自身の効果（N2。BS40-RV004・BS40-XX01）。
// 破棄の唯一の入口である moveKourinOrigin（kourin.ts）から呼ぶ。
// - when:"discardingByHost"：破棄される前に複数枚分として扱うか判定する（Q6459）
// - when:"discardedByHost"：破棄された後に派生効果として解決する（CONFIRMED_RULES §2）
import { noteCoverage } from "../../../../shared/coverage"
import { randomId } from "../../../../shared/randomId"
import { instColors } from "../../../../shared/rules"
import type { CardInstance, CardType, Color, EffectDef, GameState, PlayerId } from "../../type"
import type { CollectedTrigger } from "../blockDeclared"
import { runActionFrame } from "../choice"
import { COST_PAYMENT, heldEffectId, holdDerived } from "../derivedSettle"
import { getCard, setWaitingEvent } from "../GameState"

export type KourinOriginCountAsEffect = Extract<EffectDef, { kind: "kourinOriginEffect"; when: "discardingByHost" }>
export type KourinOriginDiscardedEffect = Extract<EffectDef, { kind: "kourinOriginEffect"; when: "discardedByHost" | "discardedByOwnEffect" }>

// このカードに【煌臨中】のスピリット自身の効果か（別個体の効果・マジック/ネクサス効果・場を離れる同行は偽）
function isHostSpiritEffect(host: CardInstance, self: CardInstance | null, srcType: CardType | undefined): boolean {
    return (
        srcType === "spirit" &&
        self !== null &&
        self.instanceId === host.instanceId &&
        getCard(host.cardId).type === "spirit"
    )
}

function hostMatchesColors(host: CardInstance, hostColors: Color[] | "any"): boolean {
    if (hostColors === "any") return true
    const colors = instColors(host)
    return hostColors.some((c) => colors.includes(c))
}

// 破棄される前に「N枚分として扱う」効果（BS40-XX01-1）を探す。コストとしての破棄は対象外（BS40_PLAN_blue.md）
export function findKourinOriginCountAsEffect(
    host: CardInstance,
    originCardId: string,
    self: CardInstance | null,
    srcType: CardType | undefined,
    asCost: boolean,
): KourinOriginCountAsEffect | undefined {
    if (asCost || !isHostSpiritEffect(host, self, srcType)) return undefined
    const card = getCard(originCardId)
    for (const effect of card.effects) {
        if (effect.kind !== "kourinOriginEffect" || effect.when !== "discardingByHost") continue
        if (!hostMatchesColors(host, effect.hostColors)) continue
        return effect
    }
    return undefined
}

// 破棄された後に発揮する煌臨元カード自身の効果（BS40-RV004-1・BS41-RV003-1）を派生として積む。コストとしての破棄も含む
export function notifyKourinOriginDiscarded(
    state: GameState,
    hostOwnerPid: PlayerId,
    host: CardInstance,
    originCardId: string,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
): void {
    if (state.winner) return
    const byHost = isHostSpiritEffect(host, self, srcType)
    const byOwnEffect = actorPid === hostOwnerPid
    if (!byHost && !byOwnEffect) return
    const card = getCard(originCardId)
    const items: CollectedTrigger[] = []
    for (const effect of card.effects) {
        if (effect.kind !== "kourinOriginEffect") continue
        if (effect.when === "discardedByHost") {
            if (!byHost) continue
        } else if (effect.when === "discardedByOwnEffect") {
            if (!byOwnEffect) continue
        } else {
            continue
        }
        if (!hostMatchesColors(host, effect.hostColors)) continue
        noteCoverage(effect, "kourinOriginEffect")
        const frame = {
            kind: "action" as const,
            actorPid: hostOwnerPid,
            selfInstanceId: null,
            action: effect.action,
            sourceCardId: originCardId,
            sourceType: card.type,
            sourceColors: [...card.colors],
            sourceColorsBound: true as const,
            logText: `${state.players[hostOwnerPid].name}の煌臨元カード「${card.name}」の効果が発動した。`,
        }
        items.push({
            key: `kourinOrigin:${host.instanceId}:${originCardId}:${effect.id}:${randomId()}`,
            label: `${state.players[hostOwnerPid].name}の${card.name}`,
            frame,
            run: () => {
                runActionFrame(state, hostOwnerPid, frame)
                setWaitingEvent(state, undefined)
            },
        })
    }
    if (items.length === 0) return
    holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
}
