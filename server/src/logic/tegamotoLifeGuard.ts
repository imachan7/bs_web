// 相手による自分のライフ減少をコスト支払い（手元破棄・手札破棄・デッキ上破棄）で防ぐ置換ガードの共通出口。
// - kind:"tegamotoLifeDamageGuard"（BS37-049・055・CP03）：相手の効果によるライフ減少時、手元から破棄（Q6031・Q6038・Q6093）
// - kind:"beforeOwnLifeDamagedFromHand"（BS38-073）：相手の効果によるライフ減少時、手札から破棄して減少を上限以下に抑え、直後にコストを払ってフラッシュ効果を発揮（Q25489）
// - kind:"lifeDamageDeckMillGuard"（BS35-X04）：相手によるライフ減少時（アタック・効果の両方）、デッキ上 N 枚破棄（Q5832）
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { noteCoverage } from "../../../shared/coverage"
import { effectiveCost } from "../../../shared/cost"
import { battlers, effectSources, handCardBanned, timedAllFlashLocked } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { returnSpiritToDeckBottom } from "./bounce"
import { bounceDenial } from "./bounceGate"
import { currentLevel, getCard, log, pushResumeFrames } from "./GameState"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { requestChoice } from "./targeting"
import { millAllowed, millDeck } from "./zones/mill"

const DECLINE_OPTION = "破棄しない（ライフを減らす）"

export type HandLifeGuardThenPay = { pid: PlayerId; cardId: string; timing: "flash" | "main" }

export type EffectLifeGuardResult =
    | { kind: "guarded" }
    | { kind: "proceed" }
    | { kind: "asked" }
    | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay }

type GuardCandidate =
    | { kind: "tegamoto"; index: number; cardId: string; name: string; label: string }
    | {
          kind: "handDiscard"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand" }>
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

// blocked には、守る効果はあるのにデッキを破棄できず使えない理由を入れる（何も出ないと不具合に見える。2026-12-23 報告）
function guardCandidates(state: GameState, targetPid: PlayerId, cause: "effect" | "attack", blocked: string[]): GuardCandidate[] {
    const player = state.players[targetPid]
    const list: GuardCandidate[] = []
    if (cause === "effect") {
        for (let i = 0; i < player.tegamoto.length; i++) {
            const cardId = player.tegamoto[i]!
            const data = getCard(cardId)
            if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard")) continue
            list.push({ kind: "tegamoto", index: i, cardId, name: data.name, label: `手元の${data.name}を破棄してライフを守る` })
        }
        for (let i = 0; i < player.hand.length; i++) {
            const cardId = player.hand[i]!
            if (handCardBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand" }> => e.kind === "beforeOwnLifeDamagedFromHand")
            if (!effect) continue
            const label =
                effect.maxDamage <= 0
                    ? `手札の${data.name}を破棄してライフを守る`
                    : `手札の${data.name}を破棄してライフ減少を${effect.maxDamage}に抑える`
            list.push({ kind: "handDiscard", index: i, cardId, effect, name: data.name, label })
        }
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
function usableGuards(state: GameState, targetPid: PlayerId, cause: "effect" | "attack"): GuardCandidate[] {
    const blocked: string[] = []
    const list = guardCandidates(state, targetPid, cause, blocked)
    if (list.length === 0) for (const reason of new Set(blocked)) log(state, reason)
    return list
}

function applyGuardCandidate(state: GameState, targetPid: PlayerId, c: GuardCandidate): { kind: "none" } | { kind: "guarded" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay } {
    const player = state.players[targetPid]
    if (c.kind === "tegamoto") {
        const cardId = player.tegamoto[c.index]
        if (cardId === undefined) return { kind: "none" }
        const data = getCard(cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard")
        if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
        player.tegamoto.splice(c.index, 1)
        player.trashCards.push(cardId)
        log(state, `${player.name}は手元の${data.name}を破棄し、効果によるライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    if (c.kind === "handDiscard") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        noteCoverage(c.effect, "beforeOwnLifeDamagedFromHand")
        player.hand.splice(c.index, 1)
        player.trashCards.push(cardId)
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

function buildOptions(candidates: GuardCandidate[]): string[] {
    const seen = new Set<string>()
    const options: string[] = []
    for (const c of candidates) {
        if (seen.has(c.label)) continue
        seen.add(c.label)
        options.push(c.label)
    }
    options.push(DECLINE_OPTION)
    return options
}

// 確認の文の頭に出す名前。減らす側でなく、守る効果を持つカードを出す（何の効果で聞かれているか分かるように。2026-12-23 報告）
function guardNames(candidates: GuardCandidate[]): string {
    return [...new Set(candidates.map((c) => c.name))].join("・")
}

function toEffectGuardResult(res: { kind: "none" } | { kind: "guarded" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay }): EffectLifeGuardResult {
    return res.kind === "none" ? { kind: "proceed" } : res
}

// 相手の効果で targetPid のライフが減る直前に呼ぶ。
// 戻り値: guarded=減少を無効にした / capped=減少上限を抑えた / proceed=そのまま減らす / asked=持ち主に聞いて中断した
export function tegamotoLifeDamageGuardDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
): EffectLifeGuardResult {
    if (actorPid === targetPid) return { kind: "proceed" }
    // 後段の[ソウルコア]選択からの再入時は、ガード判定はすでに通過済み
    if ("soulChoiceTarget" in action && action.soulChoiceTarget === "life") return { kind: "proceed" }
    const candidates = usableGuards(state, targetPid, "effect")
    if (candidates.length === 0) return { kind: "proceed" }
    if (action.tegamotoGuardDecided === true) {
        if (chosenOption === undefined || chosenOption === DECLINE_OPTION) return { kind: "proceed" }
        const hit = candidates.find((c) => chosenOption === c.label)
        if (!hit) return { kind: "proceed" }
        return toEffectGuardResult(applyGuardCandidate(state, targetPid, hit))
    }
    if (!state.interactiveTargets) {
        return toEffectGuardResult(applyGuardCandidate(state, targetPid, candidates[0]!))
    }
    requestChoice(
        state,
        actorPid,
        `${guardNames(candidates)}：${sourceName}の効果によるライフの減少を防ぎますか？`,
        [],
        false,
        { ...action, tegamotoGuardDecided: true },
        self,
        "option",
        buildOptions(candidates),
        targetPid,
    )
    return { kind: "asked" }
}

// 非対話の一括ループ用（voidGainedCores）
export function tryTegamotoLifeDamageGuard(state: GameState, actorPid: PlayerId, targetPid: PlayerId): { kind: "guarded" } | { kind: "proceed" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay } {
    if (actorPid === targetPid) return { kind: "proceed" }
    const candidates = usableGuards(state, targetPid, "effect")
    if (candidates.length === 0) return { kind: "proceed" }
    const res = applyGuardCandidate(state, targetPid, candidates[0]!)
    return res.kind === "none" ? { kind: "proceed" } : res
}

// 相手のアタックで defenderPid のライフが減る直前に呼ぶ（battleResolve.ts）。
// 戻り値: "guarded"=デッキ破棄で減少を無効にした / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
export function attackLifeDamageGuardDecision(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
): "guarded" | "proceed" | "asked" {
    const candidates = usableGuards(state, defenderPid, "attack")
    if (candidates.length === 0) return "proceed"
    if (!state.interactiveTargets) {
        return applyGuardCandidate(state, defenderPid, candidates[0]!).kind === "guarded" ? "guarded" : "proceed"
    }
    requestChoice(
        state,
        attackerPid,
        `${guardNames(candidates)}：${getCard(attacker.cardId).name}のアタックによるライフの減少を防ぎますか？`,
        [],
        false,
        { type: "applyAttackLifeDamageGuardInternal", attackerPid, attackerInstanceId: attacker.instanceId },
        candidates.map((c) => ("source" in c ? c.source : null)).find((s) => s !== null) ?? null,
        "option",
        buildOptions(candidates),
        defenderPid,
    )
    return "asked"
}

// アタックによるライフ減少の置換ガード選択からの再開用（battleResolve.ts）
export function resolveAttackLifeDamageGuardChoice(
    state: GameState,
    defenderPid: PlayerId,
    chosenOption: string | undefined,
): boolean {
    if (chosenOption === undefined || chosenOption === DECLINE_OPTION) return false
    const candidates = guardCandidates(state, defenderPid, "attack", [])
    const hit = candidates.find((c) => chosenOption === c.label)
    if (!hit) return false
    return applyGuardCandidate(state, defenderPid, hit).kind === "guarded"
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
