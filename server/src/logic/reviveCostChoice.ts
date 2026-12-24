// 「フィールドに残る」のコスト選択待ち（reviveCostPick.costOptions を使う2形。revive.ts から切り出し）
import type { CardInstance, DestroyContext, EffectDef, GameState, PlayerId } from "../type"
import { getCard, suspend } from "./GameState"

// トラッシュのコアをリザーブへ移すコストの[ソウルコア]選択待ち（reviveCostPick.costOptions を再利用。F31-10）
export function suspendReviveTrashSoulChoice(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
): "pending" {
    const costOptions = [
        { label: "[ソウルコア]は残す（通常コアをリザーブへ）", soulFromTrash: false },
        { label: "[ソウルコア]をリザーブへ置く", soulFromTrash: true },
    ]
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: `${getCard((source ?? inst).cardId).name}：トラッシュのコアをリザーブへ置く際、[ソウルコア]を含めますか？`,
        candidates: [],
        options: costOptions.map((o) => o.label),
        optional: false,
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            costOptions,
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return "pending"
}

// alsoFromTegamoto のコストで、破棄元（手札／手元のマジック名）を選ばせる。手元は同名を1つにまとめる
export function suspendReviveCostOption(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    hasHand: boolean,
    tegamotoCardIds: string[],
): "pending" {
    const costOptions = [
        ...(hasHand ? [{ label: "手札から1枚を破棄" }] : []),
        ...tegamotoCardIds.map((cardId) => ({ label: `手元の《${getCard(cardId).name}》を破棄`, cardId })),
    ]
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: `${getCard((source ?? inst).cardId).name}：破棄するカードを選んでください`,
        candidates: [],
        options: costOptions.map((o) => o.label),
        optional: false,
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            costOptions,
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return "pending"
}

