// F48-10（BS48-056 神華の妖精女王マリーゴールド）：自分のフィールドにあるマジックカード1枚の
// メイン/フラッシュ効果1つを、コストを支払わずに発揮する（「使用」ではない）。
// カードはフィールドから動かさず【強奪】と同じ collectCastChoices / stripMoveFromTrash で効果だけ解決する。
// 発揮後に thenMayReturnToHand があれば、まだフィールドにある場合に限って手札に戻すか聞き、
// 戻すときは zones/fieldMagic.ts の returnFieldMagicToHand（moveFromFieldMagic と同じ道）を使う。

import type { CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { getCard, log, pushResumeFrames, suspend } from "../GameState"
import { collectCastChoices } from "../keywords/godatsu"
import { matchesPick } from "./revealAction"
import { requestChoice } from "../targeting"
import { returnFieldMagicToHand } from "../zones/fieldMagic"
import { recordMoved } from "../record"

export function invokeFieldMagicCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "invokeFieldMagicEffect" }>,
    selfCardId?: string,
): CardInstance[] {
    return state.players[owner].field.magics.filter(
        (m) =>
            matchesPick(m.cardId, action.filter, undefined, selfCardId, state, owner) &&
            collectCastChoices(state, owner, m.cardId, false).length > 0,
    )
}

function handleReturnToHand(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    instanceId: string,
    sourceName: string,
    chosenOption?: string,
): void {
    // 効果の途中でそのカードがフィールドを離れていたら聞かない
    const inst = state.players[owner].field.magics.find((m) => m.instanceId === instanceId)
    if (!inst) return
    if (chosenOption === undefined && state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：「${getCard(inst.cardId).name}」を手札に戻しますか？`,
            [],
            false,
            { type: "invokeFieldMagicEffectResume", stage: "returnToHand", instanceId },
            self,
            "option",
            ["手札に戻す", "戻さない"],
        )
        return
    }
    if (chosenOption === "戻さない") return
    if (returnFieldMagicToHand(state, owner, inst, sourceName)) {
        recordMoved(state, [inst.cardId])
    }
}

function runFieldMagicEffect(
    ctx: ActionCtx,
    inst: CardInstance,
    thenMayReturnToHand: boolean,
    chosenOption?: string,
): void {
    const { state, owner, self, sourceName } = ctx
    const choices = collectCastChoices(state, owner, inst.cardId, false, sourceName)
    if (choices.length === 0) return

    if (choices.length >= 2 && chosenOption === undefined && state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：「${getCard(inst.cardId).name}」のどちらの効果を発揮しますか？`,
            [],
            false,
            {
                type: "invokeFieldMagicEffectResume",
                stage: "pickTiming",
                instanceId: inst.instanceId,
                ...(thenMayReturnToHand ? { thenMayReturnToHand: true as const } : {}),
            },
            self,
            "option",
            choices.map((c) => c.label),
        )
        return
    }

    const picked = chosenOption !== undefined ? choices.find((c) => c.label === chosenOption) : choices[0]
    if (!picked) return

    // カードはフィールドに置いたまま効果だけ発揮する
    picked.run(state, owner)

    if (!thenMayReturnToHand) return
    const returnAct: EffectAction = {
        type: "invokeFieldMagicEffectResume",
        stage: "returnToHand",
        instanceId: inst.instanceId,
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                action: returnAct,
            },
        ])
        return
    }
    handleReturnToHand(state, owner, self, inst.instanceId, sourceName)
}

const invokeFieldMagicEffectHandler: ActionHandler<"invokeFieldMagicEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const cands = invokeFieldMagicCandidates(state, owner, action, ctx.sourceCardId ?? self?.cardId)
    if (cands.length === 0) {
        log(state, `${sourceName}：効果を発揮できるマジックカードがなかった。`)
        return
    }

    if (targetInstanceId !== undefined) {
        const chosen = cands.find((m) => m.instanceId === targetInstanceId)
        if (!chosen) return
        runFieldMagicEffect(ctx, chosen, action.thenMayReturnToHand === true)
        return
    }

    if (state.interactiveTargets) {
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：コストを支払わずに効果を発揮するマジックカードを選んでください（選ばない場合は発揮しません）`,
            candidates: cands.map((m) => m.instanceId),
            optional: true,
            action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }

    // 非対話：コストが最も高いものを自動選択（同コストは後から置かれた方。moveFromFieldMagic と同じ）
    const best = cands.reduce((b, m) => (getCard(m.cardId).cost >= getCard(b.cardId).cost ? m : b))
    runFieldMagicEffect(ctx, best, action.thenMayReturnToHand === true)
}

const invokeFieldMagicEffectResumeHandler: ActionHandler<"invokeFieldMagicEffectResume"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (action.stage === "pickTiming") {
        const inst = state.players[owner].field.magics.find((m) => m.instanceId === action.instanceId)
        if (!inst) return
        runFieldMagicEffect(ctx, inst, action.thenMayReturnToHand === true, chosenOption)
        return
    }
    if (action.stage === "returnToHand") {
        handleReturnToHand(state, owner, self, action.instanceId, sourceName, chosenOption)
    }
}

const handlers = {
    invokeFieldMagicEffect: invokeFieldMagicEffectHandler,
    invokeFieldMagicEffectResume: invokeFieldMagicEffectResumeHandler,
} satisfies Partial<ActionRegistry>

export default handlers
