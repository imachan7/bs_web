// 相手の行動で誘発する、手札・トラッシュにあるカード自身の召喚・使用・《煌臨》（event が opponent… のもの）。
// 提示・確認・支払い・召喚の共通処理は handFreeSummon.ts に残し、ここは収集だけを持つ（#2309 で分割）
import { instKind, isOnlyColor, handCardBanned, matchesTarget, tegamotoCardsBanned, timedFlashLocked, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { matchesPick } from "../../../shared/rules/cardPick"
import { trashCardEffectsDisabled } from "../../../shared/rules/constraints"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectDef, EffectPay, GameState, KourinMode, PlayerId, ResumeFrame } from "../type"
import type { MagicUsedDecision, PresentedHandCard } from "../types/choice"
import type { ActionHandler } from "./actions/types"
import { findBattler, getCard, log, opponentOf, pushResumeFrames, resolveInOrder, suspend } from "./GameState"
import { hasDerivedForEffect, settleDerived } from "./derivedSettle"
import type { CollectedTrigger } from "./blockDeclared"
import { queueHandReduced, type FieldEventExtraItem, type LifeLossCause } from "./fieldEventTriggers"
import { effectMagicUseDenial, useMagicByEffect } from "./magic/effectUse"
import { chargeEffectFlashUse } from "./flashUseTax"
import { bounceableOppSpiritsForHandCard, canPayHandSummon, effectPayLabel, handSummonMinMaintain, resolveHandFreeSummon } from "./handFreeSummon"
import { isOnceNameUsed, markOnceNameUsed, onceNameKey } from "./oncePerTurn"

// 自分のスピリットの効果で相手のスピリット/アルティメットが消滅したとき、
// 手札の「コストを支払わずに召喚できる」すべて（BS38-016）
export function opponentVanishedByOwnEffectHandItems(
    state: GameState,
    victimPid: PlayerId,
    vanished: CardInstance,
    sourceInstanceId: string | undefined,
): FieldEventExtraItem[] {
    if (sourceInstanceId === undefined) return []
    const oppPid = opponentOf(victimPid)
    const src = findBattler(state.players[oppPid], sourceInstanceId)
    if (!src || instKind(src) !== "spirit") return []
    const vanishedType = instKind(vanished) === "ultimate" ? "ultimate" : "spirit"
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSpiritVanishedByOwnEffect")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentSpiritVanishedByOwnEffect") continue
        if (!effect.subjectKinds.includes(vanishedType)) continue
        if (!matchesTarget(state, oppPid, src, effect.sourceFilter, src.instanceId)) continue
        if (!canPayHandSummon(state, oppPid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, oppPid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${vanished.waiting?.event ?? ""}:${oppPid}:${cardId}:${nth}`,
            key: `handFreeSummonOnOppVanish:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: oppPid,
        })
    }
    return items
}

// 相手の『このスピリットの煌臨時』効果が発揮したとき（finishSummonEffect の S3 通知と同じ時点。BS45-040-1・Q7356）。
// 相手のスピリット1体を手札に戻すことで pay の方法で召喚できる手札のカードすべてを列に並べる
export function opponentKourinEffectResolvedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    for (const cardId of player.hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentKourinEffectResolved")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentKourinEffectResolved") continue
        if (effect.cost.kind === "returnOpponentSpiritToHand" && bounceableOppSpiritsForHandCard(state, pid, cardId, "hand").length === 0) continue
        if (!canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOppKourinResolved:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, returnOpponentSpiritAsCost: true },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// ステップ開始時に手札にあった分だけ集める（そのステップで引いた分は使えない。Q12160）。
// 煌臨条件・[ソウルコア]の置き先はカードに書かれたとおり（Q12157）
export function opponentEndStepHandKourinItems(
    state: GameState,
): { pid: PlayerId; cardId: string; effectId: string; mode: KourinMode; occurrence: number }[] {
    const pid = opponentOf(state.turnPlayer)
    const items: { pid: PlayerId; cardId: string; effectId: string; mode: KourinMode; occurrence: number }[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "opponentEndStep",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "opponentEndStep") continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode) === "string") continue
        const occurrence = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({ pid, cardId, effectId: effect.id, mode: effect.mode, occurrence })
    }
    return items
}

// 相手の効果でスピリットが召喚されたとき、手札の「コストを支払わずに使用できる」マジックすべて（BS43-090-1）。
// 召喚された側の『召喚時』と同じ列に混ぜる（Q25554）
export function opponentEffectSpiritSummonedHandMagicItems(state: GameState, holderPid: PlayerId): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "opponentEffectSpiritSummoned",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent") continue
        items.push({
            key: `handFreeMagicOnOppEffectSummon:${holderPid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い使用）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            },
            run: () => resolveHandFreeMagicAsk(state, holderPid, cardId, effect.id),
        })
    }
    return items
}

// 指定系統を持つ自分のスピリットが相手によってフィールドを離れたとき（離れた後。割り込みではない。Q26678）、
// 手札の「コストを支払わずに使用できる」マジックすべて（F5558-21。SD58-014・Q26678・Q26679）
export function ownSpiritLeftByOpponentHandMagicItems(
    state: GameState,
    holderPid: PlayerId,
    leftSpiritFamilies: readonly string[],
): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const seenOnceNames = new Set<string>()
    for (const cardId of state.players[holderPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "ownSpiritLeftByOpponent",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent" || effect.event !== "ownSpiritLeftByOpponent") continue
        const famMatch = Array.isArray(effect.subjectFamily)
            ? effect.subjectFamily.some((f) => leftSpiritFamilies.includes(f))
            : leftSpiritFamilies.includes(effect.subjectFamily)
        if (!famMatch) continue
        if (effect.oncePerTurnByName && isOnceNameUsed(state, holderPid, cardId, effect.id)) continue
        if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
        if (effect.oncePerTurnByName) {
            const nameKey = onceNameKey(cardId, effect.id)
            if (seenOnceNames.has(nameKey)) continue
            seenOnceNames.add(nameKey)
        }
        items.push({
            key: `handFreeMagicOnOwnSpiritLeftByOpp:${holderPid}:${cardId}:${items.length}`,
            label: `${card.name}（手札からのコスト不払い使用）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            },
            run: () => resolveHandFreeMagicAsk(state, holderPid, cardId, effect.id),
        })
    }
    return items
}

export function resolveOwnSpiritLeftByOpponentHandMagic(
    state: GameState,
    holderPid: PlayerId,
    leftSpiritFamilies: readonly string[],
): void {
    const items = ownSpiritLeftByOpponentHandMagicItems(state, holderPid, leftSpiritFamilies)
    if (items.length === 0) return
    if (state.pendingChoice) {
        pushResumeFrames(state, items.map((x) => x.frame))
        return
    }
    resolveInOrder(state, items, {
        resolve: (item) => item.run(),
        frame: (item) => item.frame,
        askOrder: { pid: holderPid, label: (item) => item.label, key: (item) => item.key },
    })
}

// 相手によって自分のライフが減ったとき（減った後。ownLifeLost の列に混ぜる。F5558-9：SD56-RV008・SD56-RV009）、
// 手札の「コストを支払わずに使用できる」マジックすべて。ライフ0で決着したとき・自分の効果やコストで減ったときは並べない
function matchesRequireOwnTrash(
    state: GameState,
    pid: PlayerId,
    effect: Extract<EffectDef, { kind: "freeMagicFromHandOnEvent"; event: "ownLifeLostByOpponent" | "opponentKaihouActivated" }>,
): boolean {
    if (effect.requireOwnTrashOnlyColor === null) return true
    return state.players[pid].trashCards.some((cid) => {
        const c = getCard(cid)
        return isOnlyColor(c.colors, effect.requireOwnTrashOnlyColor) && (effect.requireOwnTrashCardType === null || c.type === effect.requireOwnTrashCardType)
    })
}

export function ownLifeLostByOpponentHandMagicItems(
    state: GameState,
    holderPid: PlayerId,
    cause: LifeLossCause | undefined,
): FieldEventExtraItem[] {
    if (state.winner !== null || state.players[holderPid].life <= 0) return []
    const byOpponent = cause !== undefined && cause.pid !== holderPid && cause.kind !== "cost"
    if (!byOpponent) return []
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "ownLifeLostByOpponent",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent" || effect.event !== "ownLifeLostByOpponent") continue
        if (effect.ownLifeAtMost !== undefined && state.players[holderPid].life > effect.ownLifeAtMost) continue
        if (!matchesRequireOwnTrash(state, holderPid, effect)) continue
        if (timedFlashLocked(state, holderPid, true, cardId)) continue
        if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
        if (!card.effects.some((e) => e.kind === "magic" && e.timing === "flash")) continue
        items.push({
            key: `handFreeMagicOnOwnLifeLostByOpp:${holderPid}:${cardId}:${items.length}`,
            label: `${card.name}（手札からのコスト不払い使用）`,
            action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            selfInstanceId: null,
            actorPid: holderPid,
        })
    }
    return items
}

// F52B-11（BS52-076・Q25701〜Q25702）：相手が効果名に「界放」を含む効果を発揮したとき（コア移動0個でも可）、
// その効果の解決後・派生効果の列に混ぜる手札の無償使用マジック（ターンプレイヤーが解決順を決める）
export function opponentKaihouActivatedHandMagicItems(
    state: GameState,
    actorPid: PlayerId,
): CollectedTrigger[] {
    if (state.winner !== null) return []
    const holderPid = opponentOf(actorPid)
    const items: CollectedTrigger[] = []
    for (let i = 0; i < state.players[holderPid].hand.length; i++) {
        const cardId = state.players[holderPid].hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "opponentKaihouActivated",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent" || effect.event !== "opponentKaihouActivated") continue
        if (!matchesRequireOwnTrash(state, holderPid, effect)) continue
        if (timedFlashLocked(state, holderPid, true, cardId)) continue
        if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
        if (!card.effects.some((e) => e.kind === "magic" && e.timing === "flash")) continue
        const key = `handFreeMagicOnOppKaihou:${holderPid}:${cardId}:${i}`
        items.push({
            key,
            mergeKey: key,
            label: `${card.name}（手札からのコスト不払い使用）`,
            run: () => resolveHandFreeMagicAsk(state, holderPid, cardId, effect.id),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            },
        })
    }
    return items
}

// C13B-11（CB13-076・Q26312）：相手のスピリットがアタックしたとき、アタック時効果より先にただちに無償使用できる手札マジック
export function opponentSpiritAttackedHandMagicItems(
    state: GameState,
    attackerPid: PlayerId,
): CollectedTrigger[] {
    if (state.winner !== null) return []
    const holderPid = opponentOf(attackerPid)
    const items: CollectedTrigger[] = []
    for (let i = 0; i < state.players[holderPid].hand.length; i++) {
        const cardId = state.players[holderPid].hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "opponentSpiritAttacked",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent" || effect.event !== "opponentSpiritAttacked") continue
        if (timedFlashLocked(state, holderPid, true, cardId)) continue
        if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
        if (!card.effects.some((e) => e.kind === "magic" && e.timing === "flash")) continue
        const key = `handFreeMagicOnOppSpiritAttack:${holderPid}:${cardId}:${i}`
        items.push({
            key,
            mergeKey: key,
            label: `${card.name}（手札からのコスト不払い使用）`,
            run: () => resolveHandFreeMagicAsk(state, holderPid, cardId, effect.id),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            },
        })
    }
    return items
}

// 手札の無償使用マジック1枚分の任意確認。使う場合は resolveHandFreeMagic ハンドラ（magic/effectUse.ts）が使用手続きへ進める
export function resolveHandFreeMagicAsk(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (state.winner !== null) return
    if (!state.players[pid].hand.includes(cardId)) return
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeMagicFromHandOnEvent" && e.id === effectId)
    if (effect?.kind === "freeMagicFromHandOnEvent" && effect.oncePerTurnByName === true && isOnceNameUsed(state, pid, cardId, effectId)) return
    if (effect?.kind === "freeMagicFromHandOnEvent" && (effect.event === "ownLifeLostByOpponent" || effect.event === "opponentKaihouActivated") && !matchesRequireOwnTrash(state, pid, effect)) return
    if (timedFlashLocked(state, pid, true, cardId)) return
    if (effectMagicUseDenial(state, pid, card, "flash", undefined, true) !== null) return
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${card.name}をコストを支払わずに使用しますか？`,
            candidates: [],
            options: ["使用する", "使用しない"],
            optional: false,
            action: { type: "resolveHandFreeMagic", pid, cardId, effectId },
            selfInstanceId: null,
            sourceCardId: cardId,
            effectDefId: effectId,
        })
        return
    }
    useHandFreeMagic(state, pid, cardId, effectId)
}

// 手札の無償使用マジックを使う（使用の制限を受け、無効化・使用時の誘発も通常の使用と同じ）
export function useHandFreeMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string, flashTaxPaid = false): void {
    if (state.winner !== null) return
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeMagicFromHandOnEvent" && e.id === effectId)
    if (effect?.kind === "freeMagicFromHandOnEvent" && effect.oncePerTurnByName === true && isOnceNameUsed(state, pid, cardId, effectId)) return
    if (effect?.kind === "freeMagicFromHandOnEvent" && (effect.event === "ownLifeLostByOpponent" || effect.event === "opponentKaihouActivated") && !matchesRequireOwnTrash(state, pid, effect)) return
    if (handCardBanned(state, pid, cardId) !== null) return
    if (timedFlashLocked(state, pid, true, cardId)) return
    if (effectMagicUseDenial(state, pid, card, "flash", undefined, true) !== null) return
    const tax = chargeEffectFlashUse(state, pid, {
        paid: flashTaxPaid,
        again: { type: "resolveHandFreeMagic", pid, cardId, effectId, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: cardId,
    })
    if (tax !== "go") return
    if (effect) noteCoverage(effect, "freeMagicFromHandOnEvent")
    if (effect?.kind === "freeMagicFromHandOnEvent" && effect.oncePerTurnByName === true) {
        markOnceNameUsed(state, pid, cardId, effectId)
    }
    player.hand.splice(handIndex, 1)
    queueHandReduced(state, pid, 1)
    log(state, `${player.name}は手札の${card.name}をコストを支払わずに使用した。`)
    useMagicByEffect(state, pid, cardId, "flash", false, undefined, false, undefined, undefined, true)
}

export const resolveHandFreeMagicHandler: ActionHandler<"resolveHandFreeMagic"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (action.flashTaxPaid === true) {
        useHandFreeMagic(state, action.pid, action.cardId, action.effectId, true)
        return
    }
    if (chosenOption === undefined) {
        resolveHandFreeMagicAsk(state, action.pid, action.cardId, action.effectId)
        return
    }
    if (chosenOption !== "使用する") {
        log(state, `${getCard(action.cardId).name}は使用しなかった。`)
        return
    }
    useHandFreeMagic(state, action.pid, action.cardId, action.effectId)
}

export function opponentBraveSummonedHandItems(state: GameState, oppPid: PlayerId, braveInst?: CardInstance, braveFamilies?: string[]): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentBraveSummoned")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentBraveSummoned") continue
        if (effect.excludeFamily !== undefined && braveFamilies?.includes(effect.excludeFamily)) continue
        const destroyBraveInstanceId = effect.destroysEventBrave && braveInst !== undefined ? braveInst.instanceId : undefined
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOppBrave:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            frame: { kind: "action", selfInstanceId: null, actorPid: oppPid, action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay, ...(destroyBraveInstanceId !== undefined ? { destroyBraveInstanceId } : {}) } },
            run: () => resolveHandFreeSummon(state, oppPid, cardId, effect.pay, undefined, undefined, "hand", destroyBraveInstanceId),
        })
    }
    return items
}

// 相手のスピリット/アルティメットが召喚された/《煌臨》したとき、手札・トラッシュの
// 「コストを支払わずに召喚できる」すべて（CB01-028・Q12838：複数枚あればそれぞれ召喚できる）。
// 召喚された側の『召喚時』、または《煌臨》した側の『煌臨時』と同じ列に並べる
function collectOpponentBattlerSummonedOrKourined(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
    isKourin = false,
): { cardId: string; zone: "hand" | "trash" | "tegamoto"; pay: EffectPay; label: string }[] {
    const hits: { cardId: string; zone: "hand" | "trash" | "tegamoto"; pay: EffectPay; label: string }[] = []
    const scanZone = (zone: "hand" | "trash" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, oppPid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, oppPid)) continue
            if (zone === "tegamoto" && tegamotoCardsBanned(state, oppPid, cardId) !== null) continue
            const effect = getCard(cardId).effects.find(
                (e): e is Extract<EffectDef, { kind: "freeSummonFromHand"; event: "opponentBattlerSummonedOrKourined" }> =>
                    e.kind === "freeSummonFromHand" && e.event === "opponentBattlerSummonedOrKourined",
            )
            if (!effect) continue
            if (isKourin && effect.excludeKourin === true) continue
            if (!effect.zones.includes(zone)) continue
            if (!effect.kinds.includes(subjectKind)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && oppPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && oppPid === state.turnPlayer) continue
            }
            if (!canPayHandSummon(state, oppPid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, oppPid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            hits.push({
                cardId,
                zone,
                pay: effect.pay,
                label: effectPayLabel(cardId, zone, effect.pay),
            })
        }
    }
    scanZone("hand", state.players[oppPid].hand)
    scanZone("trash", state.players[oppPid].trashCards)
    scanZone("tegamoto", state.players[oppPid].tegamoto)
    return hits
}

export function opponentBattlerSummonedOrKourinedHandItems(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
): CollectedTrigger[] {
    const hits = collectOpponentBattlerSummonedOrKourined(state, oppPid, subjectKind, false)
    return hits.map((h, idx) => ({
        key: `handFreeSummonOnOppBattler:${h.zone}:${oppPid}:${h.cardId}:${idx}`,
        label: h.label,
        frame: {
            kind: "action",
            selfInstanceId: null,
            actorPid: oppPid,
            action: { type: "resolveHandFreeSummon", pid: oppPid, cardId: h.cardId, zone: h.zone, pay: h.pay },
        },
        run: () => resolveHandFreeSummon(state, oppPid, h.cardId, h.pay, undefined, undefined, h.zone),
    }))
}

export function opponentBattlerSummonedOrKourinedHandExtraItems(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
): FieldEventExtraItem[] {
    const hits = collectOpponentBattlerSummonedOrKourined(state, oppPid, subjectKind, true)
    return hits.map((h, idx) => ({
        key: `handFreeSummonOnOppBattlerKourin:${h.zone}:${oppPid}:${h.cardId}:${idx}`,
        label: h.label,
        action: { type: "resolveHandFreeSummon", pid: oppPid, cardId: h.cardId, zone: h.zone, pay: h.pay },
        selfInstanceId: null,
        actorPid: oppPid,
    }))
}

// バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札の「ただちに召喚できる」すべて（BS41-069・Q6600）。
// 召喚された側の『召喚時』の列より前に確認・解決する
export function opponentSpiritFreeSummonedHandItems(state: GameState, oppPid: PlayerId): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSpiritFreeSummoned")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentSpiritFreeSummoned") continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then
        items.push({
            key: `handFreeSummonOnOppSpiritFree:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            frame: { kind: "action", selfInstanceId: null, actorPid: oppPid, action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay, ...(then !== undefined ? { then } : {}) } },
            run: () => resolveHandFreeSummon(state, oppPid, cardId, effect.pay, then),
        })
    }
    return items
}

// 相手のバースト発動後（効果解決終了後。Q11697）、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent opponentBurstActivated の extraItems として、場の誘発と同じ列に混ぜる（F7・BSC20-X03）
export function opponentBurstActivatedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentBurstActivated")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOpponentBurstActivated:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function matchesSoulCoreTrashedHandCard(state: GameState, holderPid: PlayerId, handCardId: string): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId) || handCardBanned(state, holderPid, handCardId) !== null) return null
    const effect = getCard(handCardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSoulCoreTrashed")
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    return effect
}

// 相手の[ソウルコア]が相手のトラッシュに置かれたとき、派生効果の解決前に手札の該当カードを提示する（BS34-X03-1・Q5740）
export function presentSoulCoreTrashedHandCards(state: GameState, trashedPid: PlayerId): PresentedHandCard[] {
    const holderPid = opponentOf(trashedPid)
    const counts = new Map<string, number>()
    for (const cardId of state.players[holderPid].hand) {
        const effect = matchesSoulCoreTrashedHandCard(state, holderPid, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        counts.set(cardId, (counts.get(cardId) ?? 0) + 1)
    }
    const presented: PresentedHandCard[] = []
    for (const [cardId, count] of counts) {
        presented.push({ cardId, count })
        const name = getCard(cardId).name
        log(state, count > 1 ? `${name}を提示した（${count}枚）。` : `${name}を提示した。`)
    }
    return presented
}

// 相手の[ソウルコア]が相手のトラッシュに置かれたとき、手札から召喚できるカードすべて（BS34-X03-1・Q5733）
export function soulCoreTrashedHandItems(
    state: GameState,
    trashedPid: PlayerId,
    presented?: PresentedHandCard[],
): MagicUsedDecision["opponent"] {
    const holderPid = opponentOf(trashedPid)
    const items: MagicUsedDecision["opponent"] = []
    const pushItem = (cardId: string, pay: EffectPay) => {
        items.push({
            key: `handFreeSummonOnSoulCoreTrashed:${holderPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeSummon", pid: holderPid, cardId, pay },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesSoulCoreTrashedHandCard(state, holderPid, entry.cardId)
            if (!effect) continue
            const inHand = state.players[holderPid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId, effect.pay)
        }
        return items
    }
    for (const cardId of state.players[holderPid].hand) {
        const effect = matchesSoulCoreTrashedHandCard(state, holderPid, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId, effect.pay)
    }
    return items
}

export function presentSoulCoreTrashedHandCardsForPids(
    state: GameState,
    trashedPids: PlayerId[],
): Partial<Record<PlayerId, PresentedHandCard[]>> | undefined {
    const unique = [...new Set(trashedPids)]
    const byPid: Partial<Record<PlayerId, PresentedHandCard[]>> = {}
    let any = false
    for (const pid of unique) {
        const cards = presentSoulCoreTrashedHandCards(state, pid)
        if (cards.length > 0) {
            byPid[pid] = cards
            any = true
        }
    }
    return any ? byPid : undefined
}

export function resolveSoulCoreTrashedHandItems(
    state: GameState,
    trashedPids: PlayerId[],
    presentedByPid?: Partial<Record<PlayerId, PresentedHandCard[]>>,
): void {
    if (state.winner) return
    const pids = [...new Set(trashedPids)]
    const items = pids.flatMap((pid) => soulCoreTrashedHandItems(state, pid, presentedByPid?.[pid]))
    if (items.length === 0) return
    resolveInOrder(state, items, {
        resolve: (i) => {
            if (i.frame.kind === "action" && i.frame.action.type === "resolveHandFreeSummon") {
                resolveHandFreeSummon(state, i.frame.action.pid, i.frame.action.cardId, i.frame.action.pay)
            }
        },
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

// 効果・起導・召喚などの出口で、派生効果の前に手札の該当カードを提示し、派生効果解決後に召喚する（Q5740）
export const resolveSoulCoreTrashedAfterEffectHandler: ActionHandler<"resolveSoulCoreTrashedAfterEffect"> = (ctx, action) => {
    const { state } = ctx
    if (state.winner) return
    if (action.settled === true) {
        resolveSoulCoreTrashedHandItems(state, action.trashedPids, action.presentedByPid)
        return
    }
    const hasDerived = hasDerivedForEffect(state, action.effectId)
    const presentedByPid = hasDerived ? presentSoulCoreTrashedHandCardsForPids(state, action.trashedPids) : undefined
    if (hasDerived) {
        settleDerived(state, action.effectId, undefined, true)
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: null,
                    action: {
                        type: "resolveSoulCoreTrashedAfterEffect",
                        trashedPids: action.trashedPids,
                        effectId: action.effectId,
                        settled: true,
                        ...(presentedByPid !== undefined ? { presentedByPid } : {}),
                    },
                },
            ])
            return
        }
    }
    resolveSoulCoreTrashedHandItems(state, action.trashedPids, presentedByPid)
}

// 効果の途中で中断したとき、その効果の最後のフレームの後ろに resolveSoulCoreTrashedAfterEffect を積む（既存フレームがあれば trashedPids へ合流）
export function queueSoulCoreTrashedAfterEffect(state: GameState, effectId: string, pids: PlayerId[]): void {
    if (pids.length === 0) return
    const existing = state.resumeStack.find(
        (f): f is Extract<ResumeFrame, { kind: "action" }> =>
            f.kind === "action" && f.action.type === "resolveSoulCoreTrashedAfterEffect" && f.action.effectId === effectId,
    )
    if (existing && existing.action.type === "resolveSoulCoreTrashedAfterEffect") {
        existing.action.trashedPids = [...new Set([...existing.action.trashedPids, ...pids])]
        return
    }
    let insertAt = 0
    for (let i = state.resumeStack.length - 1; i >= 0; i--) {
        const f = state.resumeStack[i]
        if (
            f &&
            ((f.kind === "action" && f.effectId === effectId) ||
                (f.kind === "burstFinish" && !f.trashReturnOnly && f.settleEffectId === effectId) ||
                (f.kind === "destroyBatch" && f.context?.effectId === effectId) ||
                (f.kind === "kagemushaStep" && f.effectId === effectId) ||
                (f.kind === "coreRemoveRedirectStep" && f.resume.effectId === effectId))
        ) {
            insertAt = i + 1
            break
        }
    }
    state.resumeStack.splice(insertAt, 0, {
        kind: "action",
        selfInstanceId: null,
        action: { type: "resolveSoulCoreTrashedAfterEffect", trashedPids: [...new Set(pids)], effectId },
    })
}

// 効果が最後まで終わった側で、同じ effectId の積み済みフレームを取り除いてその trashedPids を返す
export function takeQueuedSoulCoreTrashedPids(state: GameState, effectId: string): PlayerId[] {
    const pids: PlayerId[] = []
    for (let i = state.resumeStack.length - 1; i >= 0; i--) {
        const f = state.resumeStack[i]
        if (f?.kind === "action" && f.action.type === "resolveSoulCoreTrashedAfterEffect" && f.action.effectId === effectId) {
            pids.unshift(...f.action.trashedPids)
            state.resumeStack.splice(i, 1)
        }
    }
    return [...new Set(pids)]
}


// アタック宣言時点で確定した、相手アタック誘発召喚（opponentBattlerAttacked）の候補1枚分。
// 【粉砕】や「ただちに」バーストで手札／トラッシュへ来た札を入れないため、宣言時点で
// BattleState へ写して運び、アタック時効果の列を作る時点で項目化する（Q8053・S10）
export type OpponentBattlerAttackedCandidate = {
    pid: PlayerId
    cardId: string
    effectId: string
    zone: "hand" | "trash"
    occurrence: number
}

export function opponentBattlerAttackedCandidates(state: GameState, attackerPid: PlayerId, attacker: CardInstance, coAttackers: readonly CardInstance[] = []): OpponentBattlerAttackedCandidate[] {
    const pid = opponentOf(attackerPid)
    const player = state.players[pid]
    const candidates: OpponentBattlerAttackedCandidate[] = []
    const seen: Record<string, number> = {}
    const targets = [attacker, ...coAttackers]
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]): void => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentBattlerAttacked")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentBattlerAttacked") continue
            if (!effect.zones.includes(zone)) continue
            if (!targets.some((a) => matchesTarget(state, attackerPid, a, effect.subject))) continue
            const seenKey = `${zone}:${cardId}`
            const occurrence = (seen[seenKey] = (seen[seenKey] ?? 0) + 1)
            candidates.push({ pid, cardId, effectId: effect.id, zone, occurrence })
        }
    }
    scanZone("hand", player.hand)
    scanZone("trash", player.trashCards)
    return candidates
}

// 宣言時点で確定した候補をアタック時効果の列の項目にする。支払えない候補は列に入れない
// （解決順の候補に手札の存在だけが残らないようにする）。集め直し（#1090）には入れないので、
// 解決中にトラッシュへ落ちた同名は出ない
export function opponentBattlerAttackedItems(state: GameState, candidates: readonly OpponentBattlerAttackedCandidate[]): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cand of candidates) {
        const effect = getCard(cand.cardId).effects.find((e) => e.id === cand.effectId)
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentBattlerAttacked") continue
        const zoneList = cand.zone === "trash" ? state.players[cand.pid].trashCards : state.players[cand.pid].hand
        if (zoneList.filter((id) => id === cand.cardId).length < cand.occurrence) continue
        if (!canPayHandSummon(state, cand.pid, getCard(cand.cardId), cand.zone, effect.pay, handSummonMinMaintain(state, cand.pid, getCard(cand.cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then
        const ignoreSummonCondition = effect.ignoreSummonCondition
        items.push({
            key: `handFreeSummonOnOppBattlerAttacked:${cand.pid}:${cand.zone}:${cand.cardId}:${cand.occurrence}`,
            label: effectPayLabel(cand.cardId, cand.zone, effect.pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: cand.pid,
                action: {
                    type: "resolveHandFreeSummon",
                    pid: cand.pid,
                    cardId: cand.cardId,
                    zone: cand.zone,
                    pay: effect.pay,
                    ...(then !== undefined ? { then } : {}),
                    summonedBy: cand.cardId,
                    ...(ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
                },
            },
            run: () => resolveHandFreeSummon(state, cand.pid, cand.cardId, effect.pay, then, undefined, cand.zone, undefined, undefined, undefined, undefined, cand.cardId, ignoreSummonCondition),
        })
    }
    return items
}

// セットしている自分のバーストが相手によって破棄されたとき、手札／トラッシュの
// 「コストを支払わずに召喚できる」すべて（S10・BS50-011-1）。
// fieldEvent ownBurstDiscardedByOpponent の extraItems として、場の誘発と同じ列に混ぜる
export function ownBurstDiscardedHandItems(state: GameState, pid: PlayerId, discardedCardIds: readonly string[]): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    const seen: Record<string, number> = {}
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]): void => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownBurstDiscardedByOpponent")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownBurstDiscardedByOpponent") continue
            if (!effect.zones.includes(zone)) continue
            if (!discardedCardIds.some((id) => matchesPick(id, effect.burstPick, undefined, undefined, state, pid))) continue
            if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            const seenKey = `${zone}:${cardId}`
            const nth = (seen[seenKey] = (seen[seenKey] ?? 0) + 1)
            const then = effect.then
            items.push({
                key: `handFreeSummonOnOwnBurstDiscarded:${pid}:${zone}:${cardId}:${nth}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                action: {
                    type: "resolveHandFreeSummon",
                    pid,
                    cardId,
                    zone,
                    pay: effect.pay,
                    ...(then !== undefined ? { then } : {}),
                },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    }
    scanZone("hand", player.hand)
    scanZone("trash", player.trashCards)
    return items
}

// 相手がバースト効果以外で1コストも支払わずにスピリットを召喚したとき、手札／トラッシュの
// 「召喚できる」すべて（S10・BS51-055-1。Q8093・Q8094）。
// 召喚されたスピリットの『召喚時』と同じ列に並べる（「ただちに」ではない）
export function opponentSummonedWithoutPayingHandItems(state: GameState, pid: PlayerId): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const player = state.players[pid]
    const seen: Record<string, number> = {}
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]): void => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSummonedWithoutPaying")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentSummonedWithoutPaying") continue
            if (!effect.zones.includes(zone)) continue
            if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            const seenKey = `${zone}:${cardId}`
            const nth = (seen[seenKey] = (seen[seenKey] ?? 0) + 1)
            const then = effect.then
            items.push({
                key: `handFreeSummonOnOppSummonedWithoutPaying:${pid}:${zone}:${cardId}:${nth}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                frame: {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: {
                        type: "resolveHandFreeSummon",
                        pid,
                        cardId,
                        zone,
                        pay: effect.pay,
                        ...(then !== undefined ? { then } : {}),
                    },
                },
                run: () => resolveHandFreeSummon(state, pid, cardId, effect.pay, then, undefined, zone),
            })
        }
    }
    scanZone("hand", player.hand)
    scanZone("trash", player.trashCards)
    return items
}
