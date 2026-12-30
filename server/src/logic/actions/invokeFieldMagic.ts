// F48-10（BS48-056 神華の妖精女王マリーゴールド）・F1012-24（CB10-073 ミラーワールド）：
// 自分のフィールドにあるマジックカード1枚（source:"fieldMagic"）またはオープン中のマジックカード1枚（source:"revealed"）の
// メイン/フラッシュ効果1つを、コストを支払わずに発揮する（「使用」ではない）。
// 【強奪】と同じ collectCastChoices / stripMoveFromTrash で効果だけ解決する。
// source:"fieldMagic" はカードをフィールドから動かさず、thenMayReturnToHand があれば発揮後に手札に戻すか聞く。
// source:"revealed" は①発揮するか（メイン/フラッシュの選択を含む）を決め、②残ったカードを restTo へ移動し、
// ③この効果の解決直後に選んだマジック効果を発揮する（Q23816）。

import type { CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { getCard, log, pushResumeFrames, suspend } from "../GameState"
import { collectCastChoices } from "../keywords/godatsu"
import { chargeEffectFlashUse } from "../flashUseTax"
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
    flashTaxPaid = false,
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

    if (picked.isFlash) {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: flashTaxPaid,
            again: {
                type: "invokeFieldMagicEffectResume",
                stage: "pickTiming",
                instanceId: inst.instanceId,
                ...(thenMayReturnToHand ? { thenMayReturnToHand: true as const } : {}),
                flashTaxPaid: true,
                flashTaxChoiceLabel: picked.label,
            },
            selfInstanceId: self ? self.instanceId : null,
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        })
        if (tax !== "go") return
    }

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

function finishRevealedAndRun(
    ctx: ActionCtx,
    restTo: "hand",
    cardId: string | null,
    choiceLabel: string | undefined,
): void {
    const { state, owner, self, sourceName } = ctx
    // ③残ったカードを手札に加える
    ctx.resolve({ type: "moveCards", from: "revealed", dest: restTo, count: "all" })
    if (cardId === null || choiceLabel === undefined) return
    // ④この効果の解決直後に、選んだメイン/フラッシュ効果を発揮する（Q23816）
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                action: { type: "invokeFieldMagicEffectResume", stage: "runDeferred", cardId, choiceLabel },
            },
        ])
        return
    }
    const picked = collectCastChoices(state, owner, cardId, false, sourceName).find((c) => c.label === choiceLabel)
    if (!picked) return
    if (picked.isFlash) {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: false,
            again: { type: "invokeFieldMagicEffectResume", stage: "runDeferred", cardId, choiceLabel, flashTaxPaid: true },
            selfInstanceId: self ? self.instanceId : null,
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        })
        if (tax !== "go") return
    }
    picked.run(state, owner)
}

const invokeFieldMagicEffectHandler: ActionHandler<"invokeFieldMagicEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (action.source === "revealed") {
        const revealedIds = state.revealedCards?.cardIds ?? []
        const cands = revealedIds.filter(
            (cardId) =>
                matchesPick(cardId, action.filter, undefined, ctx.sourceCardId ?? self?.cardId, state, owner, self, "revealed") &&
                collectCastChoices(state, owner, cardId, false).length > 0,
        )
        if (cands.length === 0) {
            finishRevealedAndRun(ctx, action.restTo, null, undefined)
            return
        }
        const targetCardId = cands[0]!
        const choices = collectCastChoices(state, owner, targetCardId, false, sourceName)
        if (state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：オープンした「${getCard(targetCardId).name}」の効果をコストを支払わずに発揮しますか？`,
                candidates: [],
                options: choices.map((c) => c.label),
                optional: true,
                resolveOnSkip: true,
                action: { type: "invokeFieldMagicEffectResume", stage: "confirmRevealed", cardId: targetCardId, restTo: action.restTo },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        finishRevealedAndRun(ctx, action.restTo, targetCardId, choices[0]!.label)
        return
    }

    if (action.source !== "fieldMagic") {
        const _exhaustive: never = action
        throw new Error(`invokeFieldMagicEffect: 想定外の source: ${JSON.stringify(_exhaustive)}`)
    }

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
    switch (action.stage) {
        case "pickTiming": {
            const inst = state.players[owner].field.magics.find((m) => m.instanceId === action.instanceId)
            if (!inst) return
            runFieldMagicEffect(ctx, inst, action.thenMayReturnToHand === true, chosenOption ?? action.flashTaxChoiceLabel, action.flashTaxPaid === true)
            return
        }
        case "returnToHand":
            handleReturnToHand(state, owner, self, action.instanceId, sourceName, chosenOption)
            return
        case "confirmRevealed":
            finishRevealedAndRun(ctx, action.restTo, chosenOption !== undefined ? action.cardId : null, chosenOption)
            return
        case "runDeferred": {
            const picked = collectCastChoices(state, owner, action.cardId, false, sourceName).find((c) => c.label === action.choiceLabel)
            if (!picked) return
            if (picked.isFlash) {
                const tax = chargeEffectFlashUse(state, owner, {
                    paid: action.flashTaxPaid === true,
                    again: { type: "invokeFieldMagicEffectResume", stage: "runDeferred", cardId: action.cardId, choiceLabel: action.choiceLabel, flashTaxPaid: true },
                    selfInstanceId: self ? self.instanceId : null,
                    ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                })
                if (tax !== "go") return
            }
            picked.run(state, owner)
            return
        }
        default: {
            const _exhaustive: never = action
            throw new Error(`invokeFieldMagicEffectResume: 想定外の stage: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

const handlers = {
    invokeFieldMagicEffect: invokeFieldMagicEffectHandler,
    invokeFieldMagicEffectResume: invokeFieldMagicEffectResumeHandler,
} satisfies Partial<ActionRegistry>

export default handlers
