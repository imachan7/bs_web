// 復活（reviveOnDestroy）の確認・コスト対象の選択待ちをプレイヤーへ出す処理。
// revive.ts の tryReviveOnDestroy から呼ばれる（revive.ts へ依存しない一方向）。
import type { LifeCoreDest } from "./lifeCores"
import type { CardInstance, DestroyContext, EffectDef, GameState, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"

// 「破壊される代わりに復活**できる**」の確認を保留リストへ積む。
// 破壊はこの時点では行わない（対象は場に残ったまま）。承認・拒否は handleAction の末尾で確認したあと、
// applyReviveConfirm / declineReviveConfirm が決着させる
export function queueReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effectId: string,
    sourceInstanceId: string,
    context?: DestroyContext,
): void {
    ;(state.pendingReviveConfirms ??= []).push({
        pid: ownerPid,
        instanceId: inst.instanceId,
        effectId,
        sourceInstanceId,
        ...(context ? { context } : {}),
    })
    log(
        state,
        `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、破壊される代わりに復活するか確認を待っている。`,
    )
}

// 確認の文と、画面が効果文を出すカード。残す効果を持つカードを頭に置く（残される側の名前と効果文を出していて、
// 何の効果か分からなかった。2026-12-27 ユーザー指摘）
export function reviveConfirmSource(inst: CardInstance, source: CardInstance, vanished: boolean): { prompt: string; sourceCardId: string } {
    const target = inst.instanceId === source.instanceId ? "" : `${getCard(inst.cardId).name}を、`
    return {
        prompt: `${getCard(source.cardId).name}：${target}${vanished ? "ボイドからコア1個を置いて、消滅せず疲労状態でフィールドに残しますか？" : "破壊される代わりに復活させますか？"}`,
        sourceCardId: source.cardId,
    }
}

// 「破壊される代わりに復活**できる**」の確認を**その場で**出す（保留リストに積まない）。
// 破壊はこの時点では行わない（対象は場に残ったまま）。答えが返ったら
// applyReviveConfirm / declineReviveConfirm が決着させる。docs/design/RESUME_STACK.md §7
export function suspendReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effectId: string,
    source: CardInstance,
    context?: DestroyContext,
): void {
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        ...reviveConfirmSource(inst, source, context?.vanishedByOpponent === true),
        candidates: [],
        options: ["復活させる"],
        optional: true,
        confirm: true,
        reviveConfirm: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId,
            sourceInstanceId: source.instanceId,
            ...(context ? { context } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
}

// 「フィールドに残る」のコストの「使う1体／1つ／1枚」を持ち主に選ばせる選択待ち。
// 復活の確認に「復活させる」と答えたあと（applyReviveConfirm の中）で立つ。
// 答えは applyReviveCostPick が受け、コストを払って復活を確定させる
export function suspendReviveCostPick(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    instanceIds: string[] | undefined,
    cardIndices: number[] | undefined,
    prompt: string,
    cardZone: "hand" | "trash" = "hand",
    pickedCardIndices?: number[],
): "pending" {
    suspend(state, {
        pid: ownerPid,
        kind: instanceIds !== undefined ? "target" : "card",
        prompt,
        candidates: instanceIds ?? [],
        ...(cardIndices !== undefined ? { cardZone, cardOwner: ownerPid, cardIndices } : {}),
        // pickMany の効果は、1体だけのときも破棄の選択を複数体のときと同じトグル＋確定にそろえる
        ...(cardIndices !== undefined && effect.pickMany
            ? { selectedCardIndices: [], counter: { label: "破棄する", current: 0, max: 1 }, skipLabel: "これで破棄する", optional: true }
            : { optional: false }),
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            ...(pickedCardIndices ? { pickedCardIndices } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
        sourceCardId: (source ?? inst).cardId, // 残す効果を持つカード（破壊されるスピリット自身とは限らない）
    })
    return "pending"
}

// ライフからコアを外すコストの[ソウルコア]選択待ち（reviveCostPick.costOptions を再利用）。
// 選ぶのはライフの持ち主（chooserPid。呪滅撃は相手）で、reviveCostPick.pid は復活主体（ownerPid）のまま運ぶ
export function suspendReviveLifeSoulChoice(
    state: GameState,
    ownerPid: PlayerId,
    chooserPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    dest: LifeCoreDest,
): "pending" {
    const costOptions =
        dest === "redirectedVoid"
            ? [
                  { label: "[ソウルコア]は残す（通常コアをボイドへ）", soulFromLife: false },
                  { label: "[ソウルコア]を含める（リザーブへ）", soulFromLife: true },
              ]
            : dest === "redirectedVoidOrTrash"
              ? [
                    { label: "[ソウルコア]は残す（通常コアをボイドへ）", soulFromLife: false },
                    { label: "[ソウルコア]を含める（トラッシュへ）", soulFromLife: true },
                ]
              : [
                  { label: "[ソウルコア]は残す", soulFromLife: false },
                  { label: "[ソウルコア]を含める", soulFromLife: true },
              ]
    suspend(state, {
        pid: chooserPid,
        kind: "option",
        prompt: `${getCard((source ?? inst).cardId).name}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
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
        sourceCardId: (source ?? inst).cardId, // 残す効果を持つカード（破壊されるスピリット自身とは限らない）
    })
    return "pending"
}

// F52A-6（Q23130）：破壊時の cost.voidOneToSelf / cost.voidOneToLife / alsoVoidCoreToReserve / alsoVoidCoreToRevived に対して任意の voidCoreGainToDraw でかわりにドローするかを選ぶ
export function suspendReviveVoidCoreDrawChoice(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    replacerCardId: string,
    replacerEffectId: string,
    drawCount: number,
    afterCostPaid?: true,
    willDeplete = false,
): "pending" {
    const drawBase = `かわりに${drawCount}枚ドローする`
    const costOptions = [
        { label: willDeplete ? `${drawBase}（消滅します）` : drawBase, replaceVoidCoreWithDraw: true, ...(afterCostPaid ? { afterCostPaid: true as const } : {}) },
        { label: "コアを増やす", replaceVoidCoreWithDraw: false, ...(afterCostPaid ? { afterCostPaid: true as const } : {}) },
    ]
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: `${getCard(replacerCardId).name}：ボイドからコアを置くかわりに、デッキから${drawCount}枚ドローしますか？`,
        candidates: [],
        options: costOptions.map((o) => o.label),
        optional: false,
        sourceCardId: replacerCardId,
        effectDefId: replacerEffectId,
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
        optionCards: costOptions.map((o) => ("cardId" in o ? { cardId: o.cardId, zone: "tegamoto" as const } : null)),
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
        sourceCardId: (source ?? inst).cardId, // 残す効果を持つカード（破壊されるスピリット自身とは限らない）
    })
    return "pending"
}
