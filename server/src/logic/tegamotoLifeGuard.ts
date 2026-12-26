// 相手による自分のライフ減少をコスト支払い（手元破棄・手札破棄・デッキ上破棄）で防ぐ置換ガードの共通出口。
// - kind:"tegamotoLifeDamageGuard"（BS37-049・055・CP03）：相手の効果によるライフ減少時、手元から破棄（Q6031・Q6038・Q6093）
// - kind:"beforeOwnLifeDamagedFromHand"（BS38-073）：相手の効果によるライフ減少時、手札から破棄して減少を上限以下に抑え、直後にコストを払ってフラッシュ効果を発揮（Q25489）
// - kind:"lifeDamageDeckMillGuard"（BS35-X04）：相手によるライフ減少時（アタック・効果の両方）、デッキ上 N 枚破棄（Q5832）
import type { CardInstance, EffectAction, EffectDef, GameState, OptionCard, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { noteCoverage } from "../../../shared/coverage"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { effectiveCost } from "../../../shared/cost"
import { battlers, effectSources, handCardBanned, tegamotoCardsBanned, timedAllFlashLocked, timedFlashLocked } from "../../../shared/rules"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { entryActive } from "../../../shared/rules/effectStop"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import { returnSpiritToDeckBottom } from "./bounce"
import { bounceDenial } from "./bounceGate"
import { costSpendableField } from "./coreGate"
import { currentLevel, getCard, log, pushResumeFrames } from "./GameState"
import { applyMoveKourinOrigin } from "./keywords/kourin"
import { effectMagicUseDenial, useMagicByEffect } from "./magic/effectUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { summonFreeFromHandIndex } from "./summon"
import { summonDenial } from "./summonGate"
import { requestChoice } from "./targeting"
import { millAllowed, millDeck } from "./zones/mill"
import { tryLifeLossRevealGuard } from "./lifeGate"

const DECLINE_DISCARD = "破棄しない（ライフを減らす）"
const DECLINE_USE = "使わない（ライフを減らす）"
const DECLINE_SUMMON = "召喚しない（ライフを減らす）"
const isDeclineOption = (opt: string | undefined): boolean => opt === undefined || opt === DECLINE_DISCARD || opt === DECLINE_USE || opt === DECLINE_SUMMON
const declineOptionFor = (candidates: GuardCandidate[]): string =>
    candidates.every((c) => c.kind === "freeMagic")
        ? DECLINE_USE
        : candidates.every((c) => c.kind === "handSummon")
          ? DECLINE_SUMMON
          : DECLINE_DISCARD

export type HandLifeGuardThenPay = { pid: PlayerId; cardId: string; timing: "flash" | "main" }

export type EffectLifeGuardResult =
    | { kind: "guarded" }
    | { kind: "proceed" }
    | { kind: "asked" }
    | { kind: "usedMagic" }
    | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay }

type GuardCandidate =
    | { kind: "tegamoto"; index: number; cardId: string; name: string; label: string }
    | {
          kind: "handDiscard"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode?: never }>
          name: string
          label: string
      }
    | {
          kind: "handSummon"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode: "summon" }>
          name: string
          label: string
      }
    | {
          kind: "freeMagic"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "freeMagicOnLifeLoss" }>
          name: string
          label: string
      }
    | {
          kind: "deckMill"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; millCount: number }>
          name: string
          label: string
      }
    | {
          kind: "selfToDeckBottom"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "selfToDeckBottom" }>
          name: string
          label: string
      }
    | {
          kind: "discardSelfKourinOrigin"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "discardSelfKourinOrigin" }>
          name: string
          label: string
      }

// blocked には、守る効果はあるのにデッキを破棄できず使えない理由を入れる（何も出ないと不具合に見える。2026-12-23 報告）
function guardCandidates(
    state: GameState,
    targetPid: PlayerId,
    cause: "effect" | "attack",
    plannedLoss: number,
    byOpponent: boolean,
    blocked: string[],
): GuardCandidate[] {
    const player = state.players[targetPid]
    const list: GuardCandidate[] = []
    // BS41-091（freeMagicOnLifeLoss）：自分の効果で自分のライフが3以上減るときも使える（Q29691）
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]!
        if (handCardBanned(state, targetPid, cardId) !== null) continue
        const data = getCard(cardId)
        const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "freeMagicOnLifeLoss" }> => e.kind === "freeMagicOnLifeLoss")
        if (!effect || plannedLoss < effect.minLoss) continue
        if (timedFlashLocked(state, targetPid, true, cardId)) continue
        if (effectMagicUseDenial(state, targetPid, data, "flash", undefined, true) !== null) continue
        if (!data.effects.some((e) => e.kind === "magic" && e.timing === "flash")) continue
        list.push({ kind: "freeMagic", index: i, cardId, effect, name: data.name, label: `手札の${data.name}をコストを支払わずに使用する` })
    }
    if (!byOpponent) return list
    if (cause === "effect") {
        for (let i = 0; i < player.tegamoto.length; i++) {
            const cardId = player.tegamoto[i]!
            if (tegamotoCardsBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard")) continue
            list.push({ kind: "tegamoto", index: i, cardId, name: data.name, label: `手元の${data.name}を破棄してライフを守る` })
        }
        for (let i = 0; i < player.hand.length; i++) {
            const cardId = player.hand[i]!
            if (handCardBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode?: never }> => e.kind === "beforeOwnLifeDamagedFromHand" && e.mode === undefined)
            if (!effect) continue
            const label =
                effect.maxDamage <= 0
                    ? `手札の${data.name}を破棄してライフを守る`
                    : `手札の${data.name}を破棄してライフ減少を${effect.maxDamage}に抑える`
            list.push({ kind: "handDiscard", index: i, cardId, effect, name: data.name, label })
        }
    }
    // BS44-048（beforeOwnLifeDamagedFromHand mode:"summon"）：相手によって自分のライフが1度に minLoss 以上減るとき、手札から pay で召喚してライフ減少を防ぐ（Q7227・Q7228）
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]!
        if (handCardBanned(state, targetPid, cardId) !== null) continue
        const data = getCard(cardId)
        const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode: "summon" }> => e.kind === "beforeOwnLifeDamagedFromHand" && e.mode === "summon")
        if (!effect || plannedLoss < effect.minLoss) continue
        if (effect.ownTrashMonoColor !== undefined) {
            if (player.trashCards.length === 0) continue
            const mono = effect.ownTrashMonoColor
            if (!player.trashCards.every((tid) => { const cs = getCard(tid).colors; return cs.length === 1 && cs[0] === mono })) continue
        }
        const paid = isEffectPayPaid(effect.pay)
        if (summonDenial(state, { pid: targetPid, cardId, from: "hand", cause: "effect", ...(paid ? { paid: true as const } : {}) }) !== null) continue
        const { cost } = resolveEffectPay(state, targetPid, data, effect.pay, { fromHand: true, effectSummon: true, effectSourceColors: data.colors })
        if (player.reserve + costSpendableField(state, targetPid) < summonMinCores(state, targetPid, data) + cost + summonVoidToll(state, data, targetPid)) continue
        list.push({ kind: "handSummon", index: i, cardId, effect, name: data.name, label: `手札の${data.name}をコスト${cost}支払って召喚しライフを守る` })
    }
    for (const source of effectSources(state, targetPid)) {
        const level = currentLevel(source).level
        const data = getCard(source.cardId)
        for (const effect of data.effects) {
            if (effect.kind !== "lifeDamageDeckMillGuard") continue
            if (effect.byAttackOnly && cause !== "attack") continue
            if (!entryActive(state, targetPid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && targetPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && targetPid === state.turnPlayer) continue
            }
            if (effect.cost === "selfToDeckBottom") {
                if (!battlers(player).some((s) => s.instanceId === source.instanceId)) continue
                if (bounceDenial(state, targetPid, source, "deckBottom", true) !== null) continue
                list.push({
                    kind: "selfToDeckBottom",
                    source,
                    effect,
                    name: data.name,
                    label: `${data.name}：このスピリットをデッキの下に戻してライフを守る`,
                })
                continue
            }
            if (effect.cost === "discardSelfKourinOrigin") {
                if ((source.kourinOrigins?.length ?? 0) < 1) continue
                list.push({
                    kind: "discardSelfKourinOrigin",
                    source,
                    effect,
                    name: data.name,
                    label: `${data.name}：このスピリットの煌臨元カード1枚を破棄してライフを守る`,
                })
                continue
            }
            // 「〜することで」のコスト支払いなので、指定枚数を破棄できなければ選べない（COST_MODEL）
            if (player.deck.length < effect.millCount) {
                blocked.push(`${data.name}：デッキが${effect.millCount}枚未満のため、ライフを守れない。`)
                continue
            }
            if (millAllowed(state, { pid: targetPid, count: effect.millCount, actorPid: targetPid, sourceType: data.type }) < effect.millCount) {
                blocked.push(`${data.name}：効果によりデッキを${effect.millCount}枚破棄できないため、ライフを守れない。`)
                continue
            }
            list.push({
                kind: "deckMill",
                source,
                effect,
                name: data.name,
                label: `${data.name}：デッキ上${effect.millCount}枚を破棄してライフを守る`,
            })
        }
    }
    return list
}

// ライフが減る直前に使える守り方。1つも無く、デッキを破棄できないのが理由なら、ログに出す
function usableGuards(state: GameState, targetPid: PlayerId, cause: "effect" | "attack", plannedLoss: number, byOpponent: boolean): GuardCandidate[] {
    const blocked: string[] = []
    const list = guardCandidates(state, targetPid, cause, plannedLoss, byOpponent, blocked)
    if (list.length === 0) for (const reason of new Set(blocked)) log(state, reason)
    return list
}

function applyGuardCandidate(
    state: GameState,
    targetPid: PlayerId,
    c: GuardCandidate,
): { kind: "none" } | { kind: "guarded" } | { kind: "usedMagic" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay } {
    const player = state.players[targetPid]
    if (c.kind === "freeMagic") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        noteCoverage(c.effect, "freeMagicOnLifeLoss")
        player.hand.splice(c.index, 1)
        log(state, `${player.name}は手札の${c.name}をコストを支払わずに使用した。`)
        useMagicByEffect(state, targetPid, cardId, "flash", false, undefined, false, undefined, undefined, true)
        return { kind: "usedMagic" }
    }
    if (c.kind === "tegamoto") {
        const cardId = player.tegamoto[c.index]
        if (cardId === undefined) return { kind: "none" }
        const data = getCard(cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard")
        if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
        player.tegamoto.splice(c.index, 1)
        player.trashCards.push(cardId)
        log(state, `${player.name}は手元の${data.name}を破棄し、効果によるライフの減少を防いだ。`)
        notifyCardsPutToTrashByEffect(state, targetPid, [{ cardId, from: "tegamoto" }])
        return { kind: "guarded" }
    }
    if (c.kind === "handSummon") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        noteCoverage(c.effect, "beforeOwnLifeDamagedFromHand")
        log(state, `${player.name}は手札の${c.name}を召喚してライフの減少を防いだ。`)
        summonFreeFromHandIndex(state, targetPid, c.name, c.index, undefined, { effectPay: c.effect.pay, effectSourceColors: getCard(cardId).colors })
        return { kind: "guarded" }
    }
    if (c.kind === "handDiscard") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        noteCoverage(c.effect, "beforeOwnLifeDamagedFromHand")
        player.hand.splice(c.index, 1)
        player.trashCards.push(cardId)
        notifyCardsPutToTrashByEffect(state, targetPid, [{ cardId, from: "hand" }])
        if (c.effect.maxDamage <= 0) {
            log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を防いだ。`)
        } else {
            log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を${c.effect.maxDamage}に抑えた。`)
        }
        const thenPay: HandLifeGuardThenPay | undefined =
            c.effect.thenPay !== "none" ? { pid: targetPid, cardId, timing: c.effect.thenPay } : undefined
        if (c.effect.maxDamage <= 0) {
            finishHandLifeGuardThenPay(state, thenPay)
            return { kind: "guarded" }
        }
        return { kind: "capped", maxDamage: c.effect.maxDamage, ...(thenPay ? { thenPay } : {}) }
    }
    if (c.kind === "selfToDeckBottom") {
        if (!battlers(player).some((s) => s.instanceId === c.source.instanceId)) return { kind: "none" }
        if (bounceDenial(state, targetPid, c.source, "deckBottom", true) !== null) return { kind: "none" }
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        returnSpiritToDeckBottom(state, targetPid, c.source, c.name)
        log(state, `${player.name}は${c.name}をデッキの下に戻し、ライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    if (c.kind === "discardSelfKourinOrigin") {
        if ((c.source.kourinOrigins?.length ?? 0) < 1) return { kind: "none" }
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        const res = applyMoveKourinOrigin({
            state,
            owner: targetPid,
            self: c.source,
            eventTargetId: undefined,
            action: {
                type: "moveKourinOrigin",
                source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
                dest: { to: "trash" },
                asCost: true,
            },
            sourceName: c.name,
            srcType: getCard(c.source.cardId).type,
            srcInstanceId: c.source.instanceId,
            asCost: true,
        })
        if (res.status === "failed") return { kind: "none" }
        log(state, `${player.name}は${c.name}の煌臨元カード1枚を破棄し、ライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    noteCoverage(c.effect, "lifeDamageDeckMillGuard")
    const milled = millDeck(state, targetPid, c.effect.millCount, targetPid, {
        sourceType: getCard(c.source.cardId).type,
        sourceInstanceId: c.source.instanceId,
        sourceCardId: c.source.cardId,
    })
    if (milled < c.effect.millCount) return { kind: "none" }
    log(state, `${player.name}は${c.name}の効果でデッキを上から${milled}枚破棄し、ライフの減少を防いだ。`)
    return { kind: "guarded" }
}

function guardCardOf(c: GuardCandidate): OptionCard {
    switch (c.kind) {
        case "tegamoto":
            return { cardId: c.cardId, zone: "tegamoto", note: "手元から破棄" }
        case "handDiscard":
            return { cardId: c.cardId, zone: "hand", note: "手札から破棄" }
        case "handSummon":
            return { cardId: c.cardId, zone: "hand", note: "手札から召喚" }
        case "freeMagic":
            return { cardId: c.cardId, zone: "hand", note: "使用する" }
        case "deckMill":
            return { cardId: c.source.cardId, zone: "field", note: `デッキ${c.effect.millCount}枚を破棄` }
        case "selfToDeckBottom":
            return { cardId: c.source.cardId, zone: "field", note: "デッキの下に戻す" }
        case "discardSelfKourinOrigin":
            return { cardId: c.source.cardId, zone: "field", note: "煌臨元を破棄" }
    }
}

// 守り方が1つだけのときは、はい・いいえの確認なので、カードから選ぶ欄にしない（CARD_PICK.md §2.2）
function buildOptions(candidates: GuardCandidate[]): { options: string[]; extra: { sourceCardId: string; optionCards?: (OptionCard | null)[] } } {
    const distinct = candidates.filter((c, i) => candidates.findIndex((x) => x.label === c.label) === i)
    return {
        options: [...distinct.map((c) => c.label), declineOptionFor(candidates)],
        extra: { sourceCardId: guardCardOf(distinct[0]!).cardId, ...(distinct.length > 1 ? { optionCards: [...distinct.map(guardCardOf), null] } : {}) },
    }
}

// 確認の文の頭に出す名前。減らす側でなく、守る効果を持つカードを出す（何の効果で聞かれているか分かるように。2026-12-23 報告）
function guardNames(candidates: GuardCandidate[]): string {
    return [...new Set(candidates.map((c) => c.name))].join("・")
}

// 守り方の判定済みの印を外す。手札のマジックを使った後（usedMagic）に、呼び出し側が同じ効果を最初からやり直すときに使う
export function withoutGuardDecided<A extends { tegamotoGuardDecided?: true }>(action: A): A {
    const copy = { ...action }
    delete copy.tegamotoGuardDecided
    return copy
}

function toEffectGuardResult(
    state: GameState,
    actorPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    res: { kind: "none" } | { kind: "guarded" } | { kind: "usedMagic" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay },
): EffectLifeGuardResult {
    if (res.kind === "none") return { kind: "proceed" }
    if (res.kind === "usedMagic" && state.pendingChoice !== null) {
        // マジックの解決が済んだら、減る数と残りの守り方を求め直す（判定済みの印を外して同じ効果をやり直す）
        pushResumeFrames(state, [{ kind: "action", actorPid, selfInstanceId: self ? self.instanceId : null, action: withoutGuardDecided(action) }])
        return { kind: "asked" }
    }
    return res
}

// 効果で targetPid のライフが減る直前に呼ぶ。
// 戻り値: guarded=減少を無効にした / capped=減少上限を抑えた / usedMagic=マジックを解決したので、呼び出し側が最初からやり直す / proceed=そのまま減らす / asked=持ち主に聞いて中断した
export function tegamotoLifeDamageGuardDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
    plannedLoss: number,
): EffectLifeGuardResult {
    // 後段の[ソウルコア]選択からの再入時は、ガード判定はすでに通過済み
    if ("soulChoiceTarget" in action && action.soulChoiceTarget === "life") return { kind: "proceed" }
    if (action.tegamotoGuardDecided !== true && actorPid !== targetPid && tryLifeLossRevealGuard(state, targetPid, actorPid)) {
        return { kind: "guarded" }
    }
    const candidates = usableGuards(state, targetPid, "effect", plannedLoss, actorPid !== targetPid)
    if (candidates.length === 0) return { kind: "proceed" }
    if (action.tegamotoGuardDecided === true) {
        if (isDeclineOption(chosenOption)) return { kind: "proceed" }
        const hit = candidates.find((c) => chosenOption === c.label)
        if (!hit) return { kind: "proceed" }
        return toEffectGuardResult(state, actorPid, action, self, applyGuardCandidate(state, targetPid, hit))
    }
    if (!state.interactiveTargets) {
        return toEffectGuardResult(state, actorPid, action, self, applyGuardCandidate(state, targetPid, candidates[0]!))
    }
    const guard = buildOptions(candidates)
    requestChoice(
        state,
        actorPid,
        `${guardNames(candidates)}：${sourceName}の効果によるライフの減少を防ぎますか？`,
        [],
        false,
        { ...action, tegamotoGuardDecided: true },
        self,
        "option",
        guard.options,
        targetPid,
        undefined,
        guard.extra,
    )
    return { kind: "asked" }
}

// 非対話の一括ループ用（voidGainedCores）
export function tryTegamotoLifeDamageGuard(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    plannedLoss: number,
): { kind: "guarded" } | { kind: "usedMagic" } | { kind: "proceed" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay } {
    if (actorPid !== targetPid && tryLifeLossRevealGuard(state, targetPid, actorPid)) return { kind: "guarded" }
    const candidates = usableGuards(state, targetPid, "effect", plannedLoss, actorPid !== targetPid)
    if (candidates.length === 0) return { kind: "proceed" }
    const res = applyGuardCandidate(state, targetPid, candidates[0]!)
    return res.kind === "none" ? { kind: "proceed" } : res
}

// 相手のアタックで defenderPid のライフが減る直前に呼ぶ（battleResolve.ts）。
// 戻り値: "guarded"=減少を無効にした / "usedMagic"=マジックを解決したので、呼び出し側が聞き直す / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
export function attackLifeDamageGuardDecision(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    plannedLoss: number,
): "guarded" | "usedMagic" | "proceed" | "asked" {
    if (attackerPid !== defenderPid && tryLifeLossRevealGuard(state, defenderPid, attackerPid)) return "guarded"
    const candidates = usableGuards(state, defenderPid, "attack", plannedLoss, true)
    if (candidates.length === 0) return "proceed"
    if (!state.interactiveTargets) {
        const res = applyGuardCandidate(state, defenderPid, candidates[0]!)
        if (res.kind === "guarded") return "guarded"
        if (res.kind === "usedMagic") return "usedMagic"
        return "proceed"
    }
    const guard = buildOptions(candidates)
    requestChoice(
        state,
        attackerPid,
        `${guardNames(candidates)}：${getCard(attacker.cardId).name}のアタックによるライフの減少を防ぎますか？`,
        [],
        false,
        { type: "applyAttackLifeDamageGuardInternal", attackerPid, attackerInstanceId: attacker.instanceId },
        candidates.map((c) => ("source" in c ? c.source : null)).find((s) => s !== null) ?? null,
        "option",
        guard.options,
        defenderPid,
        undefined,
        guard.extra,
    )
    return "asked"
}

// アタックによるライフ減少の置換ガード選択からの再開用（battleResolve.ts）
export function resolveAttackLifeDamageGuardChoice(
    state: GameState,
    defenderPid: PlayerId,
    chosenOption: string | undefined,
    plannedLoss: number,
): "guarded" | "usedMagic" | "proceed" {
    if (isDeclineOption(chosenOption)) return "proceed"
    const candidates = guardCandidates(state, defenderPid, "attack", plannedLoss, true, [])
    const hit = candidates.find((c) => chosenOption === c.label)
    if (!hit) return "proceed"
    const res = applyGuardCandidate(state, defenderPid, hit)
    if (res.kind === "guarded") return "guarded"
    if (res.kind === "usedMagic") return "usedMagic"
    return "proceed"
}

function runHandLifeGuardThenPay(state: GameState, thenPay: HandLifeGuardThenPay, chosenOption: string | undefined): void {
    const { pid, cardId, timing } = thenPay
    if (state.winner) return
    const card = getCard(cardId)
    if (timing === "flash" && timedAllFlashLocked(state, pid)) {
        log(state, `${card.name}：効果により、このバトルの間フラッシュ効果を発揮できない。`)
        return
    }
    const entry = card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === timing)
    if (!entry) return
    const cost = effectiveCost(state, pid, card, false, [], false, false)
    if (!canPayMagicCost(state, pid, cost)) {
        log(state, `${card.name}：コストのコアが足りないため発揮しなかった。`)
        return
    }
    if (state.interactiveTargets && chosenOption === undefined) {
        const timingLabel = timing === "main" ? "メイン" : "フラッシュ"
        requestChoice(
            state,
            pid,
            `${card.name}：コスト${cost}を支払って${timingLabel}効果を発揮しますか？`,
            [],
            true,
            { type: "handLifeGuardThenPay", pid, cardId, timing },
            null,
            "option",
            [`コスト${cost}を支払って発揮する`],
            pid,
        )
        return
    }
    payMagicCostThenResolve(state, pid, cardId, cost, entry.action, { usedVia: "handLifeGuard" })
}

// ライフ減少が上限に抑えられた直後に呼ぶ。選択待ち中なら resumeStack に積み、そうでなければ即座に実行する
export function finishHandLifeGuardThenPay(state: GameState, thenPay: HandLifeGuardThenPay | undefined): void {
    if (!thenPay || state.winner) return
    if (state.pendingChoice !== null) {
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: thenPay.pid,
                selfInstanceId: null,
                action: { type: "handLifeGuardThenPay", pid: thenPay.pid, cardId: thenPay.cardId, timing: thenPay.timing },
            },
        ])
        return
    }
    runHandLifeGuardThenPay(state, thenPay, undefined)
}

// beforeOwnLifeDamagedFromHand（BS38-073）で手札から破棄した直後、コストを支払ってフラッシュ/メイン効果を発揮する
export const handLifeGuardThenPayHandler: ActionHandler<"handLifeGuardThenPay"> = (ctx, action) => {
    runHandLifeGuardThenPay(ctx.state, action, ctx.chosenOption)
}
