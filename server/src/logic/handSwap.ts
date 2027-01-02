// 手札・使用中カードと場のスピリットの非召喚入れ替え（kind:"handSwapWithField"・BS35-XX02、および【チェンジ】・SD42）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バースト・召喚制限を通さない（Q5852・Q1137）。
// 元の個体（instanceId）を場に残して cardId だけ差し替えることで、コア（ソウルコア含む）・
// 合体ブレイヴ（異魔神含む）・受けていた期間つき効果・バトル参加を引き継ぐ（Q5846〜Q5851・Q1137）。
// 煌臨元カードも元のスピリットと一緒に手札に戻す（Q1138）。
// 入れ替え後のコア不足による消滅・合体条件喪失による分離は handleAction 末尾の settleRuleProcessing が担う。
import { FROM_HAND } from "../../../shared/rules/handCardTax"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { clearUsedRecordsOnCardSwap } from "./oncePerTurn"
import { noteCoverage } from "../../../shared/coverage"
import { matchesPick } from "../../../shared/rules/cardPick"
import { canSwapWithFieldSpirit, handSwapCheck, swapWithHandCheck, type HandSwapEffect, type SwapWithHandEffect } from "../../../shared/rules/handSwap"
import { handCardUseTaxDenial } from "../../../shared/rules/handCardTax"
import { payHandCardUseTax } from "./effectTax"
import { cardSelfCantReturnOrSwap } from "../../../shared/rules/cardSelfImmunity"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel, handCardBanned, instColors, instKind, tegamotoCardsBanned, trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { unknownCondition } from "../../../shared/unknownCondition"
import type { CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { COST_PAYMENT, heldEffectId, holdDerived } from "./derivedSettle"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { effectPayLabel, isFreeSummonByNameUsed, resolveHandFreeSummon } from "./handFreeSummon"
import { getCard, log, opponentOf, pushSameEffectContinuation, suspend } from "./GameState"
import { moveKourinOriginsTo } from "./keywords/kourin"
import { runKansouHandSwapWithField } from "./keywords/kansou"
import { refreshLevelAsOverrides } from "./state/continuous"
import { clearCardSwapTimedEffects } from "./state/timedCardSwap"
import { requestChoice } from "./targeting"
import { putToTrash, takeFromTrash, trashTakeableByEffect } from "./zones/trash"
import { takeFromHand, addToHand } from "./zones/hand"

// 入れ替えで場に出たカードの取り元（手札・トラッシュ・手元・オープン・煌臨元）。
// F1012-10（alsoOnSwapFrom）は手札/トラッシュからの入れ替えだけで発揮し、手元・デッキ等からは発揮しない
export type SwapFromZone = "hand" | "trash" | "tegamoto" | "revealed" | "kourinOrigin"

// 場のスピリット target の cardId を incomingCardId へ差し替え、元のカードと煌臨元カードを oldDest（取り元と同じ置き場）へ移す。
// posture・oldDest・fromZone はすべて必須（posture："keep"＝状態維持／"refreshed"＝【チェンジ】の回復状態、oldDest："hand"＝手札／"trash"＝トラッシュ）
export function swapCardWithFieldSpirit(
    state: GameState,
    pid: PlayerId,
    incomingCardId: string,
    target: CardInstance,
    posture: "keep" | "refreshed",
    oldDest: "hand" | "trash" | "stayForCombine",
    fromZone: SwapFromZone,
): { oldCardId: string } {
    const player = state.players[pid]
    const oldCardId = target.cardId
    const oldZoneCardId = target.faceDownCardId ?? zoneCardId(target)
    // FCB08-19（CB08-072-2）：ネクサスを【チェンジ】の入れ替え対象にしたときはネクサス領域からスピリット領域へ移す（コア・ソウルコアは個体ごと引き継ぐ）
    const nexusIdx = player.field.nexuses.findIndex((n) => n.instanceId === target.instanceId)
    if (nexusIdx !== -1) {
        player.field.nexuses.splice(nexusIdx, 1)
        player.field.spirits.push(target)
    }
    if (oldDest === "hand") {
        // 入れ替えでは手札は増えたことにならないので、知らせない（公式 Q1230・Q12302。煌臨元カードも同じ）
        addToHand(state, pid, [oldZoneCardId], { noGainReason: "swap" })
        moveKourinOriginsTo(state, pid, target, "hand", "swap")
    } else if (oldDest === "trash") {
        putToTrash(state, pid, oldZoneCardId)
        moveKourinOriginsTo(state, pid, target, "trash")
    } else if (oldDest !== "stayForCombine") {
        unknownCondition("swapCardWithFieldSpirit.oldDest", oldDest)
    }
    delete target.faceDownCardId
    delete target.faceDownReturnRules
    delete target.faceDownCantCombine
    delete target.faceDownReturnAtEachEndStep
    target.cardId = incomingCardId

    if (posture === "refreshed") {
        target.isRested = false
        delete target.heavyRested
    } else if (posture !== "keep") {
        unknownCondition("swapCardWithFieldSpirit.posture", posture)
    }

    clearUsedRecordsOnCardSwap(target, oldCardId)
    delete target.noOnSummon
    delete target.deckSideCores

    clearCardSwapTimedEffects(state, target.instanceId)
    refreshLevelAsOverrides(state)
    notifySwapped(state, pid, target, fromZone)
    return { oldCardId }
}

// 自分のスピリットが入れ替わって場に出たとき、手札/トラッシュ/手元の「召喚/配置できる」すべて（CB07-051・FCB07-12・CB06-074）
export function ownSpiritSwappedInHandItems(state: GameState, pid: PlayerId, swappedInst: CardInstance, fromZone: "hand" | "trash" = "hand"): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const queuedUniqueNames = new Set<string>()
    const scanZone = (zone: "hand" | "trash" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritSwappedIn")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownSpiritSwappedIn") continue
            if (!effect.zones.includes(zone)) continue
            if (effect.fromZone !== undefined && effect.fromZone !== fromZone) continue
            if (!matchesTarget(state, pid, swappedInst, effect.subjectFilter)) continue
            if (effect.oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) continue
            if (effect.uniqueByName) {
                const name = getCard(cardId).name
                if (queuedUniqueNames.has(name)) continue
                queuedUniqueNames.add(name)
            }
            noteCoverage(effect, "freeSummonFromHand")
            items.push({
                key: `handFreeSummonOn:ownSpiritSwappedIn:${zone}:${pid}:${cardId}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                frame: {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay: effect.pay, ...(effect.oncePerTurnByName ? { oncePerTurnByName: true } : {}) },
                },
                run: () => resolveHandFreeSummon(state, pid, cardId, effect.pay, undefined, undefined, zone, undefined, undefined, undefined, effect.oncePerTurnByName),
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("trash", state.players[pid].trashCards)
    scanZone("tegamoto", state.players[pid].tegamoto)
    return items
}

// F1012-10（CB10-025・CB10-031）：手札/トラッシュから入れ替わって場に出たスピリット自身の
// 「この効果はこのスピリットが手札/トラッシュから入れ替わったときにも発揮する」付き onSummon 効果。
// 召喚ではないので召喚反応・召喚制限・召喚時封じには乗せず、入れ替えた効果の解決後に派生効果（settleDerived）として発揮する
function swappedInOnSummonItems(state: GameState, pid: PlayerId, target: CardInstance, fromZone: SwapFromZone): CollectedTrigger[] {
    if (fromZone !== "hand" && fromZone !== "trash") return []
    const level = currentLevel(target).level
    const items: CollectedTrigger[] = []
    for (const effect of getCard(target.cardId).effects) {
        if (effect.kind !== "triggered" || (effect.trigger !== "onSummon" && effect.trigger !== "onAttack")) continue
        if (!effect.alsoOnSwapFrom?.includes(fromZone)) continue
        if (!entryActive(state, pid, target, effect, level)) continue
        noteCoverage(effect, "triggered")
        items.push({
            key: `swappedInOnSummon:${pid}:${target.instanceId}:${effect.id}`,
            label: `${getCard(target.cardId).name}（入れ替え時）`,
            frame: {
                kind: "action",
                actorPid: pid,
                selfInstanceId: target.instanceId,
                action: effect.action,
                sourceCardId: target.cardId,
                sourceColors: instColors(target),
                sourceType: instKind(target),
                sourceInstanceId: target.instanceId,
                effectDefId: effect.id,
                ...(effect.levels !== null ? { levelRecheck: { instanceId: target.instanceId, effectId: effect.id } } : {}),
            },
            run: () => {},
        })
    }
    return items
}

// 「相手のスピリットが入れ替わったとき」（CB04-031-1）。入れ替えの途中では解決せず、入れ替えた効果（「〜その後」の続きも含む）を
// 解決し終えてから解決する。手札からの操作・起動の入れ替えは効果の外で起きるので、行動の終わりに流れる列へ積む
function notifySwapped(state: GameState, pid: PlayerId, target: CardInstance, fromZone: SwapFromZone): void {
    const items: CollectedTrigger[] = []
    fireFieldEventTriggers(state, opponentOf(pid), "opponentSpiritSwapped", { pid, inst: target }, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
    items.push(...ownSpiritSwappedInHandItems(state, pid, target, fromZone === "trash" ? "trash" : "hand"))
    items.push(...swappedInOnSummonItems(state, pid, target, fromZone))
    if (items.length > 0) holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
}

function applyHandSwap(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effect: HandSwapEffect,
    target: CardInstance,
): void {
    if (effect.keyword === "kansou" || effect.cost !== undefined || effect.turnLimit !== undefined) {
        runKansouHandSwapWithField(state, pid, handIndex, effect, target)
        return
    }
    const player = state.players[pid]
    const handCardId = player.hand[handIndex]
    if (handCardId === undefined) return
    noteCoverage(effect, "handSwapWithField")

    takeFromHand(state, pid, handIndex)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, handCardId, target, "keep", "hand", "hand")

    log(
        state,
        `${player.name}は手札の${getCard(handCardId).name}を${getCard(oldCardId).name}と入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

export function doHandSwapWithField(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    targetInstanceId?: string,
): string | null {
    const checked = handSwapCheck(state, pid, handIndex, effectId, targetInstanceId)
    if (typeof checked === "string") return checked
    const swapUsage = getCard(state.players[pid].hand[handIndex]!).type === "spirit" ? "spiritEffect" : "normal"
    const handTaxErr = handCardUseTaxDenial(state, pid, 0, FROM_HAND, swapUsage, 0)
    if (handTaxErr) return handTaxErr
    payHandCardUseTax(state, pid, FROM_HAND, swapUsage)

    const player = state.players[pid]
    const cardId = player.hand[handIndex]!
    if (targetInstanceId !== undefined) {
        const target = checked.candidates.find((s) => s.instanceId === targetInstanceId)!
        applyHandSwap(state, pid, handIndex, checked.effect, target)
        passFlash(state, pid)
        return null
    }

    if (state.interactiveTargets && checked.candidates.length >= 2) {
        requestChoice(
            state,
            pid,
            `${getCard(cardId).name}：入れ替える自分のスピリットを選んでください`,
            checked.candidates.map((s) => s.instanceId),
            false,
            { type: "handSwapWithFieldInternal", handIndex, effectId },
            null,
        )
        passFlash(state, pid)
        return null
    }

    applyHandSwap(state, pid, handIndex, checked.effect, checked.candidates[0]!)
    passFlash(state, pid)
    return null
}

export const handSwapWithFieldInternalHandler: ActionHandler<"handSwapWithFieldInternal"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    if (targetInstanceId === undefined) return
    const player = state.players[owner]
    const cardId = player.hand[action.handIndex]
    if (cardId === undefined) return
    const effect = getCard(cardId).effects.find(
        (e): e is HandSwapEffect => e.kind === "handSwapWithField" && e.id === action.effectId,
    )
    if (!effect) return
    const target = player.field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target) return
    applyHandSwap(state, owner, action.handIndex, effect, target)
}

// 場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）。
// 手札候補が2枚以上で対話モードならカード選択で中断し、答えは swapWithHandInternal で受ける。
// 入れ替えが成立したら then（追加効果）と発生源カードIDを返し、解決は呼び出し側
// （doActivateAbility の resolveAction／再開ハンドラの ctx.resolve）が行う。
// 中断したときは "asked"、成立しなかったときは null
export type SwapWithHandResult = { then: EffectAction; sourceCardId: string; inst: CardInstance } | "asked" | null
export type SwapWithHandResolver = (action: EffectAction, inst: CardInstance, sourceCardId: string) => void

function applySwapWithHand(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: SwapWithHandEffect,
    handIndex: number,
): SwapWithHandResult {
    const player = state.players[pid]
    const handCardId = player.hand[handIndex]
    if (handCardId === undefined) return null
    const sourceCardId = inst.cardId
    noteCoverage(effect, "swapWithHand")
    takeFromHand(state, pid, handIndex)
    const posture = effect.refreshed === true ? "refreshed" : "keep"
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, handCardId, inst, posture, "hand", "hand")
    const postureText = posture === "refreshed" ? "回復状態で" : ""
    log(
        state,
        `${player.name}は${getCard(oldCardId).name}を手札の${getCard(handCardId).name}と${postureText}入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
    // キーワードラベルを持つ入れ替え（【NT-D】等）は解決完了後に ownKeywordActivated を1回出す（doActivateAbility と同型）
    const after: EffectAction[] = effect.keyword !== undefined
        ? [{ type: "settleDerived" }, { type: "keywordActivatedInternal", keyword: effect.keyword, source: structuredClone(inst), effectId: effect.id }]
        : []
    const followUps: EffectAction[] = [...(effect.then !== undefined ? [effect.then] : []), ...after]
    if (followUps.length === 0) return null
    const combined: EffectAction = followUps.length === 1 ? followUps[0]! : { type: "sequence", actions: followUps }
    return { then: combined, sourceCardId, inst }
}

function runSwapWithHand(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: SwapWithHandEffect,
    handIndex: number,
    resolve: SwapWithHandResolver,
): SwapWithHandResult {
    // 【NT-D】の「このとき」効果は入れ替えより先に解決する（Q1246・Q17213・Q17215）
    if (effect.beforeSwap !== undefined) {
        const sourceCardId = inst.cardId
        resolve(effect.beforeSwap, inst, sourceCardId)
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{
                kind: "action",
                actorPid: pid,
                action: { type: "swapWithHandInternal", instanceId: inst.instanceId, effectId: effect.id, handIndex, beforeDone: true },
                selfInstanceId: inst.instanceId,
                sourceCardId,
                sourceColors: getCard(sourceCardId).colors,
                sourceType: "spirit",
            }])
            return "asked"
        }
        if (!state.players[pid].field.spirits.some((s) => s.instanceId === inst.instanceId)) return null
    }
    return applySwapWithHand(state, pid, inst, effect, handIndex)
}

export function doSwapWithHand(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: SwapWithHandEffect,
    handIndices: number[],
    resolve: SwapWithHandResolver,
): SwapWithHandResult {
    if (state.interactiveTargets && handIndices.length >= 2) {
        suspend(state, {
            pid,
            kind: "card",
            prompt: `${getCard(inst.cardId).name}：入れ替える手札のカードを選んでください`,
            candidates: [],
            cardZone: "hand",
            cardOwner: pid,
            cardIndices: handIndices,
            optional: true,
            action: { type: "swapWithHandInternal", instanceId: inst.instanceId, effectId: effect.id },
            selfInstanceId: inst.instanceId,
            sourceCardId: inst.cardId,
            effectSource: { type: "spirit", colors: getCard(inst.cardId).colors, instanceId: inst.instanceId },
        })
        return "asked"
    }
    return runSwapWithHand(state, pid, inst, effect, handIndices[0]!, resolve)
}

export const swapWithHandInternalHandler: ActionHandler<"swapWithHandInternal"> = (ctx, action) => {
    const { state, owner, chosenCardIndex } = ctx
    const handIndex = action.handIndex ?? chosenCardIndex
    if (handIndex === undefined) return
    const player = state.players[owner]
    const inst = player.field.spirits.find((s) => s.instanceId === action.instanceId)
    if (!inst) return
    // 選択の間に盤面が変わっていたら、共通判定で確かめ直して候補外なら入れ替えない
    // beforeSwap 完了後の再開は、beforeSwap 自身が条件のシンボル2つ以上スピリットを破壊していることがあるので条件は再確認しない
    const checked = swapWithHandCheck(state, owner, inst, action.effectId, { resume: true, ...(action.beforeDone === true ? { skipCondition: true as const } : {}) })
    if (typeof checked === "string" || !checked.handIndices.includes(handIndex)) return
    const result = action.beforeDone === true
        ? applySwapWithHand(state, owner, inst, checked.effect, handIndex)
        : runSwapWithHand(state, owner, inst, checked.effect, handIndex, (act, targetInst, sourceCardId) =>
              ctx.resolve(act, {
                  self: targetInst,
                  sourceColors: getCard(sourceCardId).colors,
                  sourceType: "spirit",
                  sourceCardId,
              }),
          )
    if (result !== null && result !== "asked") {
        ctx.resolve(result.then, {
            self: result.inst,
            sourceColors: getCard(result.sourceCardId).colors,
            sourceType: "spirit",
            sourceCardId: result.sourceCardId,
        })
    }
}

// 効果アクションから呼ぶ、このスピリットと手札/トラッシュのカードの入れ替え（FC4-10・CB04-057、F49-10・BS49-020）。
// 元のスピリット（と煌臨元）は取り元と同じ置き場へ移す（手札→手札、トラッシュ→トラッシュ。2026-12-25 ユーザー確認）。
function applySwapSelfWithZone(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    zone: "hand" | "trash",
    cardId: string,
    posture: "keep" | "refreshed",
): void {
    const player = state.players[pid]
    if (zone === "hand") {
        const idx = player.hand.indexOf(cardId)
        if (idx === -1) return
        takeFromHand(state, pid, idx)
    } else if (zone === "trash") {
        const idx = player.trashCards.indexOf(cardId)
        if (idx === -1) return
        if (takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: inst.cardId }) === null) return
    } else {
        unknownCondition("applySwapSelfWithZone.zone", zone)
        return
    }
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, inst, posture, zone, zone)
    const zoneLabel = zone === "hand" ? "手札" : "トラッシュ"
    const destText = zone === "hand" ? "手札に戻した" : "トラッシュに置いた"
    const postureText = posture === "refreshed" ? "回復状態で" : ""
    log(
        state,
        `${player.name}は${getCard(oldCardId).name}を${zoneLabel}の${getCard(cardId).name}と${postureText}入れ替え、${getCard(oldCardId).name}を${destText}。`,
    )
}

export const swapSelfWithZoneHandler: ActionHandler<"swapSelfWithZone"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    const player = state.players[owner]
    if (!self || !player.field.spirits.some((s) => s.instanceId === self.instanceId)) return
    const sourceCardId = ctx.sourceCardId ?? self.cardId
    const entries: { zone: "hand" | "trash"; cardId: string }[] = []
    const seen = new Set<string>()
    for (const zone of action.zones) {
        if (zone !== "hand" && zone !== "trash") {
            unknownCondition("swapSelfWithZone.zone", zone)
            continue
        }
        if (!canSwapWithFieldSpirit(state, owner, self, {}, { sourceCardId, isChange: false, oldDest: zone })) continue
        const list = zone === "hand" ? player.hand : player.trashCards
        for (const cardId of list) {
            if (zone === "trash" && (!trashTakeableByEffect(state, cardId, owner, owner, sourceCardId) || cardSelfCantReturnOrSwap(cardId, "trash", "swap"))) continue
            if (!matchesPick(cardId, action.pick, undefined, sourceCardId, state, owner, zone === "hand" ? "hand" : "other")) continue
            const key = `${zone}:${cardId}`
            if (seen.has(key)) continue
            seen.add(key)
            entries.push({ zone, cardId })
        }
    }
    if (entries.length === 0) {
        log(state, `${sourceName}：入れ替えられるカードがなかった。`)
        return
    }
    const posture = action.refreshed === true ? "refreshed" : "keep"
    if (!state.interactiveTargets || entries.length === 1) {
        applySwapSelfWithZone(state, owner, self, entries[0]!.zone, entries[0]!.cardId, posture)
        return
    }
    suspend(state, {
        pid: owner,
        kind: "option",
        prompt: `${sourceName}：入れ替えるカードを選んでください`,
        candidates: [],
        options: entries.map((e, i) => `${i + 1}. ${getCard(e.cardId).name}（${e.zone === "hand" ? "手札" : "トラッシュ"}）`),
        optionCards: entries.map((e) => ({ cardId: e.cardId, zone: e.zone })),
        optional: true,
        skipLabel: "入れ替えない",
        action: { type: "swapSelfWithZoneInternal", targetInstanceId: self.instanceId, sourceCardId, entries, ...(action.refreshed ? { refreshed: true as const } : {}) },
        selfInstanceId: self.instanceId,
        sourceCardId,
        effectSource: { type: "spirit", colors: getCard(sourceCardId).colors, instanceId: self.instanceId },
    })
}

export const swapSelfWithZoneInternalHandler: ActionHandler<"swapSelfWithZoneInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption === undefined) return
    const match = /^(\d+)\.\s/.exec(chosenOption)
    const entry = match ? action.entries[Number(match[1]) - 1] : undefined
    if (!entry) return
    const inst = state.players[owner].field.spirits.find((s) => s.instanceId === action.targetInstanceId)
    if (!inst) return
    if (!canSwapWithFieldSpirit(state, owner, inst, {}, { sourceCardId: action.sourceCardId, isChange: false, oldDest: entry.zone })) return
    applySwapSelfWithZone(state, owner, inst, entry.zone, entry.cardId, action.refreshed === true ? "refreshed" : "keep")
}
