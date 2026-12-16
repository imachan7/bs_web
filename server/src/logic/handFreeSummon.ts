// 手札のカード自身が誘発してコストを支払わずに召喚できる効果（kind:"freeSummonFromHand"）の監視
import { matchesTarget, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, CardInstance, CardType, EffectAction, EffectDef, GameState, PendingChoice, PlayerId, ResumeFrame } from "../type"
import type { MagicUsedDecision, PresentedHandCard } from "../types/choice"
import type { ActionHandler } from "./actions/types"
import { findBattler, getCard, log, opponentOf, pushResumeFrames, resolveInOrder, summonMinCores, suspend } from "./GameState"
import { hasDerivedForEffect, settleDerived } from "./derivedSettle"
import { braveCombineCandidates } from "../../../shared/summon"
import { effectiveCost } from "../../../shared/cost"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import type { CollectedTrigger } from "./blockDeclared"
import { summonPayPlan } from "./summonCores"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "./summon"
import { returnSpiritToHand } from "./removal"
import { withCoresGainedCount } from "./eventCards"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import { canPayFreeSummonSurcharge, surchargeOwed } from "./summonSurcharge"
import { matchesPick } from "./actions/revealAction"

// 相手の効果でボイドからコアが増えたとき、手札の「コストを支払わずに召喚できる」すべて（Q5531・Q5537・Q27214）
export function coresGainedFromVoidHandItems(state: GameState, pid: PlayerId, gained: number): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "coresGainedFromVoid")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then === undefined ? undefined : withCoresGainedCount(effect.then, gained)
        items.push({
            key: `handFreeSummonOnCoresGained:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 【覚醒】で自分のスピリットが消滅したとき、手札の「コストを支払わずに召喚できる」すべて（Q5512）
export function awakenVanishHandItems(state: GameState, pid: PlayerId, vanished: CardInstance): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritVanishedByAwaken")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        if (!canPayFreeSummonSurcharge(state, pid, getCard(cardId), summonMinCores(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${vanished.waiting?.event ?? ""}:${pid}:${cardId}:${nth}`,
            key: `handFreeSummonOnAwakenVanish:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function matchesMagicUsedHandCard(
    state: GameState,
    pid: PlayerId,
    magicCard: CardData,
    handCardId: string,
): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId)) return null
    const effect = getCard(handCardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownMagicUsed")
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    if (effect.phase !== undefined && state.phase !== effect.phase) return null
    if (effect.turn === "own" && pid !== state.turnPlayer) return null
    if (effect.turn === "opponent" && pid === state.turnPlayer) return null
    if (effect.magicPick && !matchesPick(magicCard.cardId, effect.magicPick)) return null
    return effect
}

// マジック本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（Q5582）
export function presentMagicUsedHandCards(state: GameState, pid: PlayerId, card: CardData): PresentedHandCard[] {
    const counts = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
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

// 自分のマジック使用の効果発揮後に手札から召喚できるカードすべて（Q5581・Q5582）。
// 派生効果があるときは派生効果の解決前に提示したカードだけを候補にする（2026-12-14 ユーザー確認：派生効果のドローで引いたカードは召喚できない）
export function magicUsedHandItems(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    presented?: PresentedHandCard[],
): MagicUsedDecision["own"] {
    const items: MagicUsedDecision["own"] = []
    const pushItem = (cardId: string) => {
        items.push({
            key: `handFreeSummonOnMagicUsed:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandFreeSummon", pid, cardId },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesMagicUsedHandCard(state, pid, card, entry.cardId)
            if (!effect) continue
            const inHand = state.players[pid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId)
        }
        return items
    }
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId)
    }
    return items
}

// 手札のカード自身が持つ「相手のスピリットの効果で手札から破棄されたとき、コストを支払わずに召喚できる」。
// 破棄されてトラッシュに置かれた直後に呼ぶ。true なら、呼び出し側はトラッシュからそのカードを取り除いてある前提で進む
export function tryFreeSummonOnHandDiscard(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    sourceType: CardType | undefined,
    sourcePid: PlayerId,
): boolean {
    if (sourceType !== "spirit" || sourcePid === targetPid) return false
    if (state.pendingChoice || state.winner) return false
    if (zoneSpiritEffectsDisabled(state, cardId)) return false
    const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnDiscardedByOpponent")
    if (!effect) return false
    const player = state.players[targetPid]
    if (!canPayFreeSummonSurcharge(state, targetPid, getCard(cardId), summonMinCores(state, targetPid, getCard(cardId)))) return false
    const index = player.trashCards.lastIndexOf(cardId)
    if (index === -1) return false
    noteCoverage(effect, "freeSummonFromHandOnDiscardedByOpponent")
    if (state.interactiveTargets) {
        suspend(state, {
            pid: targetPid,
            kind: "option",
            prompt: `${getCard(cardId).name}：破棄されたこのカードを、コストを支払わずに召喚しますか？`,
            candidates: [],
            options: ["召喚する"],
            optional: true,
            confirm: true,
            trashFreeSummon: { pid: targetPid, cardId, trashIndex: index },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return true
    }
    summonFreeFromTrashIndex(state, targetPid, getCard(cardId).name, index)
    return true
}

// ownLifeDamaged の発火点から呼ぶ。実対戦では確認を出し、非対話では自動で召喚する
export function tryHandFreeSummonOnLifeDamaged(state: GameState, pid: PlayerId): void {
    if (state.pendingChoice || state.winner) return
    const player = state.players[pid]
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]
        if (cardId === undefined) continue
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnLifeDamaged")
        if (!effect || effect.kind !== "freeSummonFromHandOnLifeDamaged") continue
        if (effect.phaseTurn) {
            // phase 省略＝ステップ不問（turn 条件だけ見る）
            if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
            if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
        }
        // condition：この関数はライフが減った後に呼ばれるので、減った後のライフで判定される
        if (effect.condition && player.life > effect.condition.ownLifeAtMost) continue
        // 維持コアを置けないなら召喚できないので、確認自体を出さない
        if (!canPayFreeSummonSurcharge(state, pid, getCard(cardId), summonMinCores(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHandOnLifeDamaged")
        if (state.interactiveTargets) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(cardId).name}：手札からコストを支払わずに召喚しますか？`,
                candidates: [],
                options: ["召喚する"],
                optional: true,
                confirm: true,
                handFreeSummon: { pid, cardId },
                action: { type: "noop" },
                selfInstanceId: null,
            })
            return
        }
        summonFreeFromHandIndex(state, pid, getCard(cardId).name, i)
        return
    }
}

// 確認を出したあとに手札/トラッシュから失われていた場合やコストのアタッカーが場を離れていた場合は何もしない
export function applyHandFreeSummon(
    state: GameState,
    info: NonNullable<PendingChoice["handFreeSummon"]>,
): void {
    const zoneList = info.zone === "trash" ? state.players[info.pid].trashCards : state.players[info.pid].hand
    const index = zoneList.indexOf(info.cardId)
    if (index === -1) {
        if (info.remainingZoneCandidates?.length) declineHandFreeSummon(state, info)
        return
    }
    if (info.returnAttackerAsCost && info.attackerInstanceId !== undefined) {
        const attacker = findBattler(state.players[info.pid], info.attackerInstanceId)
        if (!attacker) {
            if (info.remainingZoneCandidates?.length) declineHandFreeSummon(state, info)
            return
        }
        const ok = returnSpiritToHand(state, info.pid, attacker, getCard(info.cardId).name)
        if (!ok || findBattler(state.players[info.pid], info.attackerInstanceId) !== undefined) {
            if (info.remainingZoneCandidates?.length) declineHandFreeSummon(state, info)
            return
        }
    }
    if (info.zone === "trash") {
        const trashIndex = state.players[info.pid].trashCards.indexOf(info.cardId)
        if (trashIndex === -1) return
        summonFreeFromTrashIndex(state, info.pid, getCard(info.cardId).name, trashIndex)
        return
    }
    // 有償版（コスト◯として召喚できる。BS30-X02-1）：支払いは summonFreeFromHandIndex の payCost 経路
    if (info.cost !== undefined) {
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { payCost: true, costOverride: info.cost, ...(info.then !== undefined ? { then: info.then } : {}) })
        return
    }
    // ブレイヴは効果による召喚と同じ合体先の選択（選ばなければスピリット状態）。選択の解決は summon{from:"hand"} の combineHandIndex が受ける
    if (getCard(info.cardId).type === "brave" && state.interactiveTargets) {
        const hosts = braveCombineCandidates(state, info.pid, info.cardId)
        if (hosts.length > 0) {
            suspend(state, {
                pid: info.pid,
                kind: "target",
                prompt: `${getCard(info.cardId).name}を合体させるスピリットを選んでください（選ばない場合は単体で召喚します）`,
                candidates: hosts,
                optional: true,
                resolveOnSkip: true,
                action: { type: "summon", from: "hand", bravesOnly: true, combineHandIndex: index },
                selfInstanceId: null,
            })
            return
        }
    }
    summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, info.then !== undefined ? { then: info.then } : undefined)
}

function askNextZoneFreeSummon(
    state: GameState,
    candidates: NonNullable<NonNullable<PendingChoice["handFreeSummon"]>["remainingZoneCandidates"]>,
): void {
    const [head, ...rest] = candidates
    if (!head) return
    const card = getCard(head.cardId)
    const zoneLabel = head.zone === "trash" ? "トラッシュ" : "手札"
    suspend(state, {
        pid: head.pid,
        kind: "option",
        prompt: `${card.name}：${zoneLabel}からコストを支払わずに召喚しますか？`,
        candidates: [],
        options: ["召喚する"],
        optional: true,
        confirm: true,
        handFreeSummon: {
            ...head,
            ...(rest.length > 0 ? { remainingZoneCandidates: rest } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

export function declineHandFreeSummon(
    state: GameState,
    info: NonNullable<PendingChoice["handFreeSummon"]>,
): void {
    if (info.remainingZoneCandidates?.length) {
        askNextZoneFreeSummon(state, info.remainingZoneCandidates)
    }
}

// 自分のスピリットのアタック終了時（生存しているアタッカー）、手札/トラッシュの「アタック終了時〜召喚する」を確認する（BS34-XX02-1）
export function tryAttackEndedZoneFreeSummon(state: GameState, pid: PlayerId, attacker: CardInstance): void {
    if (state.pendingChoice || state.winner) return
    type Cand = NonNullable<NonNullable<PendingChoice["handFreeSummon"]>["remainingZoneCandidates"]>[number]
    const candidates: Cand[] = []
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownAttackEnded")
            if (!effect || effect.kind !== "freeSummonFromHand") continue
            const zones = effect.zones ?? ["hand"]
            if (!zones.includes(zone)) continue
            if (effect.attackerFilter !== undefined && !matchesTarget(state, pid, attacker, effect.attackerFilter)) continue
            noteCoverage(effect, "freeSummonFromHand")
            candidates.push({
                pid,
                cardId,
                zone,
                attackerInstanceId: attacker.instanceId,
                ...(effect.returnAttackerAsCost ? { returnAttackerAsCost: true as const } : {}),
                ...(effect.oncePerEvent ? { oncePerEvent: true as const } : {}),
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("trash", state.players[pid].trashCards)
    if (candidates.length === 0) return
    if (state.interactiveTargets) {
        askNextZoneFreeSummon(state, candidates)
        return
    }
    applyHandFreeSummon(state, candidates[0]!)
}

// 自分の召喚をきっかけにした、手札の「召喚できる」すべて（1枚ずつ列に並ぶ。Q19150）。
// summonedFamilies は when:"braveSummoned" のとき召喚されたブレイヴの系統（引数で運ぶ。#935 論点3）
export function ownSummonedHandItems(state: GameState, pid: PlayerId, when: "ultimateSummoned" | "shoraiSummoned" | "braveSummoned" | "ownEffectSpiritOrBraveSummoned", summonedFamilies?: string[]): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnOwnSummoned" && e.when === when)
        if (!effect || effect.kind !== "freeSummonFromHandOnOwnSummoned") continue
        if (effect.familyFilter !== undefined) {
            const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
            if (!wanted.some((f) => (summonedFamilies ?? []).includes(f))) continue
        }
        noteCoverage(effect, "freeSummonFromHandOnOwnSummoned")
        items.push({
            key: `handFreeSummonOn:${when}:${pid}:${cardId}`,
            label: effect.cost !== undefined ? `${getCard(cardId).name}（手札からコスト${effect.cost}として召喚）` : `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            frame: { kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "resolveHandFreeSummon", pid, cardId, ...(effect.cost !== undefined ? { cost: effect.cost } : {}) } },
            run: () => resolveHandFreeSummon(state, pid, cardId, effect.cost),
        })
    }
    return items
}

// 自分のUトリガーがガードされたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownUTriggerGuarded の extraItems として、ガードされた側の誘発と同じ列に混ぜる
export function uTriggerGuardedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownUTriggerGuarded")
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnUTriggerGuarded:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 自分の「相手へのデッキ破棄効果」で相手のデッキが破棄されたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。Q18344）。
// fieldEvent opponentDeckMilled の extraItems として、破棄を起こした側の誘発と同じ列に混ぜる
export function deckMillHandItems(state: GameState, pid: PlayerId, milledCardIds: string[]): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnOwnDeckMill")
        if (!effect || effect.kind !== "freeSummonFromHandOnOwnDeckMill") continue
        // F22：破棄されたカードの絞り込みは印刷だけで判定する（バースト効果の有無も印刷で決まる）
        if (effect.milledPick !== undefined && !milledCardIds.some((id) => matchesPick(id, effect.milledPick))) continue
        noteCoverage(effect, "freeSummonFromHandOnOwnDeckMill")
        items.push({
            key: `handFreeSummonOnDeckMill:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 破壊で誘発した効果の列に並んだ「〜が破壊されたとき召喚できる」1枚分（有償版は cost つき。BS30-X02-1）。
// 実対戦では確認を出し、非対話では自動で召喚する
export function resolveHandFreeSummon(state: GameState, pid: PlayerId, cardId: string, cost?: number, then?: EffectAction): void {
    if (state.pendingChoice || state.winner) return
    const index = state.players[pid].hand.indexOf(cardId)
    if (index === -1) return
    const card = getCard(cardId)
    if (cost !== undefined) {
        // 有償版：コスト◯として（軽減はさらに効く。Q5251）＋置くコア＋ボイドの通行料を賄えなければ確認自体を出さない
        const need = effectiveCost(state, pid, card, false, [], false, true, false, undefined, cost) + summonMinCores(state, pid, card) + summonVoidToll(state, card) + surchargeOwed(state, pid, card, false)
        if (summonPayPlan(state, pid, need) === null) return
    } else if (!canPayFreeSummonSurcharge(state, pid, card, summonMinCores(state, pid, card))) return
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: cost !== undefined ? `${card.name}：手札からコスト${cost}として召喚しますか？` : `${card.name}：手札からコストを支払わずに召喚しますか？`,
            candidates: [],
            options: ["召喚する"],
            optional: true,
            confirm: true,
            handFreeSummon: { pid, cardId, ...(cost !== undefined ? { cost } : {}), ...(then !== undefined ? { then } : {}) },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return
    }
    if (cost !== undefined) summonFreeFromHandIndex(state, pid, card.name, index, undefined, { payCost: true, costOverride: cost, ...(then !== undefined ? { then } : {}) })
    else summonFreeFromHandIndex(state, pid, card.name, index, undefined, then !== undefined ? { then } : undefined)
}

function matchesSoulCoreTrashedHandCard(state: GameState, holderPid: PlayerId, handCardId: string): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId)) return null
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
    const pushItem = (cardId: string) => {
        items.push({
            key: `handFreeSummonOnSoulCoreTrashed:${holderPid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeSummon", pid: holderPid, cardId },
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
            for (let i = 0; i < usable; i++) pushItem(entry.cardId)
        }
        return items
    }
    for (const cardId of state.players[holderPid].hand) {
        const effect = matchesSoulCoreTrashedHandCard(state, holderPid, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId)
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
                resolveHandFreeSummon(state, i.frame.action.pid, i.frame.action.cardId)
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
        if (f && ((f.kind === "action" && f.effectId === effectId) || (f.kind === "destroyBatch" && f.context?.effectId === effectId) || (f.kind === "kagemushaStep" && f.effectId === effectId))) {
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
