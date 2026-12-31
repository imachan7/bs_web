// デッキアーキタイプ・カード役割・軽減連鎖・アタック順序を判断する戦術層（GameView のみ参照）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardData, CardInstance, Color, EffectAction, GameView, Keyword, PlayerId } from "../type"
import { getCard } from "../logic/GameState"
import { effectiveCost } from "../../../shared/cost"
import { canBlock } from "../../../shared/block"
import {
    instKind,
    activeConstraints,
    battleSides,
    battlers,
    bravesOf,
    countSymbols,
    currentLevel,
    effectActiveAtLevel,
    hasKeyword,
    imajinSwapTargetSlot,
    instEffectsSuppressed,
    instHasTriggerEffect,
    instIsCombined,
    instMinLevelCores,
    instanceSymbolCount,
    isImajinBrave,
    isMagicCard,
    isVanillaCard,
    matchesBraveCondition,
    minLevelCoresOf,
    onlyColors,
    spiritHasKeyword,
    spiritHasKeywordOrLabel,
} from "../../../shared/rules"
import { braveLevelOf, combinedBraveEntryOk } from "../../../shared/rules/level"
import { grantedZoneNames } from "../../../shared/rules/cardPick"
import { braveCombineCandidates, braveExchangeMode } from "../../../shared/summon"
import { handUseDenialKey } from "../../../shared/rules/handUsage"
import { combinedGateOk } from "../../../shared/rules/effectStop"
import type { AiMove } from "./legalMoves"
import { anyNode, tagsOfAction } from "./moveTags"
import { canWinCombatAgainstBlockers, combatBp, otherPlayer, planTacticalAttacks } from "./damageCalc"
import { actionHasValidTargets } from "./smartFilter"

export type DeckArchetype = "deckout" | "ultimate" | "spell_combo" | "control" | "aggro" | "midrange"

export type DeckPlan = {
    archetype: DeckArchetype
    neededReductionColors: Map<Color, number>
    protectLastSeedSpirit: boolean
    hasKyoshu: boolean
    pendingBraveCards: CardData[]
}

export type InstanceRole = "system" | "wall" | "attacker" | "enabler"

const OFFENSE_KEYWORDS: readonly Keyword[] = [
    "kyoshu",
    "funsai",
    "daifunsai",
    "clash",
    "bofu",
    "seimei",
    "shinseimei",
    "jugeki",
    "jumetsugeki",
]

const SYSTEM_EFFECT_KINDS = new Set([
    "globalConstraint",
    "fieldEvent",
    "step",
    "reductionGrant",
    "costMod",
    "keywordGrant",
    "immunityGrant",
    "constraintGrant",
    "reviveOnDestroy",
    "destroyAsMaxLevelGrant",
])

function isDeckoutCard(card: CardData): boolean {
    if (hasKeyword(card.cardId, "funsai") || hasKeyword(card.cardId, "daifunsai")) return true
    if (card.effects.some((e) => e.kind === "funsaiBonus")) return true
    return anyNode(card.effects, (x) => x.type === "discard" && x.from === "deck" && x.side === "opponent")
}

function isUltimateCoreCard(card: CardData): boolean {
    if (card.type === "ultimate" || card.summonCondition !== undefined) return true
    if (card.symbol.includes("ultimate") || card.reduction.includes("ultimate")) return true
    return anyNode(
        card.effects,
        (x) =>
            x.when === "ultimateSummoned" ||
            x.ownUltimateAttacking === true ||
            x.ownUltimateCountAtLeast !== undefined ||
            x.ownUltimateAtLeast !== undefined ||
            x.event === "ownUltimateBattled" ||
            x.type === "uTrigger",
    )
}

function isControlCard(card: CardData): boolean {
    if (
        hasKeyword(card.cardId, "armor") ||
        hasKeyword(card.cardId, "heavyArmor") ||
        hasKeyword(card.cardId, "superArmor") ||
        hasKeyword(card.cardId, "superHeavyArmor")
    ) {
        return true
    }
    return anyNode(
        card.effects,
        (x) =>
            x.type === "canBlockWhileRested" ||
            (x.type === "return" && x.side !== "own" && x.target !== "self" && x.target !== "selfBrave" && x.target !== "ownBrave") ||
            (x.type === "removeCores" && x.side !== "own"),
    )
}

function countColorReduction(card: CardData): Map<Color, number> {
    const counts = new Map<Color, number>()
    for (const col of onlyColors(card.reduction)) {
        counts.set(col, (counts.get(col) ?? 0) + 1)
    }
    return counts
}

export function analyzeDeckPlan(view: GameView, me: PlayerId): DeckPlan {
    const mine = view.players[me]
    const visibleIds: string[] = [
        ...(mine.hand ?? []),
        ...mine.tegamoto,
        ...(mine.burst ? [mine.burst] : []),
        ...mine.field.spirits.map((s) => s.cardId),
        ...mine.field.ultimates.map((u) => u.cardId),
        ...nexusInstances(mine).map((n) => n.cardId),
        ...mine.field.combinedBraves.map((b) => b.cardId),
        ...mine.field.magics.map((m) => m.cardId),
        ...mine.trashCards,
    ]
    const visible = visibleIds.map(getCard)

    let deckoutCount = 0
    let hasUltimate = false
    let magicCount = 0
    let hasOwnMagicUsed = false
    let controlCount = 0
    let costSum = 0
    let battlerCount = 0
    let lowCostBattlerCount = 0

    for (const c of visible) {
        costSum += c.cost
        if (isDeckoutCard(c)) deckoutCount++
        if (isUltimateCoreCard(c)) hasUltimate = true
        if (isMagicCard(c, "hand")) magicCount++
        if (c.effects.some((e) => e.kind === "fieldEvent" && e.event === "ownMagicUsed")) hasOwnMagicUsed = true
        if (isControlCard(c)) controlCount++
        if (c.type === "spirit" || c.type === "ultimate" || c.type === "brave") {
            battlerCount++
            if (c.cost <= 3) lowCostBattlerCount++
        }
    }

    const total = Math.max(1, visible.length)
    const avgCost = costSum / total
    let archetype: DeckArchetype = "midrange"
    if (deckoutCount >= 2) archetype = "deckout"
    else if (hasUltimate) archetype = "ultimate"
    else if ((magicCount >= 3 && magicCount / total >= 0.35) || hasOwnMagicUsed) archetype = "spell_combo"
    else if (controlCount >= 3 && controlCount / total >= 0.25 && avgCost >= 3.4) archetype = "control"
    else if (battlerCount >= 3 && lowCostBattlerCount / battlerCount >= 0.6) archetype = "aggro"

    const neededReductionColors = new Map<Color, number>()
    for (const cardId of mine.hand ?? []) {
        const card = getCard(cardId)
        if (effectiveCost(view, me, card) <= 0) continue
        for (const [col, need] of countColorReduction(card)) {
            if (need > countSymbols(mine, [col], true, false, card)) {
                neededReductionColors.set(col, (neededReductionColors.get(col) ?? 0) + 1)
            }
        }
    }

    const protectLastSeedSpirit =
        mine.field.spirits.length === 1 &&
        (mine.hand ?? []).some((id) => {
            const c = getCard(id)
            return c.type === "ultimate" || hasKeyword(id, "tensho")
        })

    const hasKyoshu =
        (mine.hand ?? []).some((id) => hasKeyword(id, "kyoshu")) ||
        battlers(mine).some((b) => spiritHasKeyword(view, me, b, "kyoshu"))

    const pendingBraveCards = (mine.hand ?? []).map(getCard).filter((c) => c.type === "brave")

    return {
        archetype,
        neededReductionColors,
        protectLastSeedSpirit,
        hasKyoshu,
        pendingBraveCards,
    }
}

export function classifyInstanceRole(view: GameView, me: PlayerId, inst: CardInstance): InstanceRole {
    const mine = view.players[me]
    const card = getCard(inst.cardId)
    const lv = currentLevel(inst).level
    const suppressed = instEffectsSuppressed(inst)

    let hasAttackTrig = false
    let hasUTrig = false
    if (!suppressed) {
        for (const src of [inst, ...bravesOf(mine, inst)]) {
            if (instEffectsSuppressed(src)) continue
            const srcLv = src === inst ? lv : braveLevelOf(inst, src)
            for (const e of getCard(src.cardId).effects) {
                const levels = (e as { levels?: number[] | null }).levels ?? null
                if (!effectActiveAtLevel(levels, srcLv)) continue
                const gated = e as { whileCombined?: true | "left" | "right" }
                if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
                if (e.kind === "triggered" && e.trigger === "onAttack") hasAttackTrig = true
                if ("action" in e && anyNode(e.action, (x) => x.type === "uTrigger")) hasUTrig = true
            }
        }
    }

    const isAttackSpecialist =
        instanceSymbolCount(inst) >= 2 ||
        instIsCombined(inst) ||
        instKind(inst) === "ultimate" ||
        (!suppressed &&
            (hasAttackTrig ||
                hasUTrig ||
                OFFENSE_KEYWORDS.some((kw) => spiritHasKeywordOrLabel(view, me, inst, kw))))

    if (!isAttackSpecialist && !suppressed) {
        const hasSystem = card.effects.some((e) => {
            const levels = (e as { levels?: number[] | null }).levels ?? null
            const activeNowOrUp = levels === null || levels.some((l) => l >= lv)
            if (!activeNowOrUp) return false
            return SYSTEM_EFFECT_KINDS.has(e.kind) || (e.kind === "aura" && e.aura.target === "ownAll")
        })
        if (hasSystem) return "system"

        const hasWall =
            activeConstraints(view, me, inst).some((c) => c.type === "canBlockWhileRested") ||
            instHasTriggerEffect(inst, "onBlock") ||
            spiritHasKeyword(view, me, inst, "heavyArmor") ||
            spiritHasKeyword(view, me, inst, "superArmor") ||
            spiritHasKeyword(view, me, inst, "superHeavyArmor")
        if (hasWall) return "wall"
    }

    return isAttackSpecialist ? "attacker" : "enabler"
}

function spendablePoolCores(view: GameView, me: PlayerId): number {
    const mine = view.players[me]
    const fieldSpare =
        battlers(mine).reduce((s, b) => s + Math.max(0, b.cores - instMinLevelCores(b)), 0) +
        mine.field.nexuses.reduce((s, n) => s + n.cores, 0)
    return mine.reserve + fieldSpare
}

export function matchesBraveHostStatic(view: GameView, me: PlayerId, host: CardData, brave: CardData): boolean {
    if (host.type !== "spirit" && host.type !== "ultimate") return false
    const cond = brave.braveCondition
    if (!cond) return false
    const terms = Array.isArray(cond) ? cond : [cond]
    return terms.some((t) => {
        const kinds = t.kind === undefined ? ["spirit"] : Array.isArray(t.kind) ? t.kind : [t.kind]
        if (!kinds.includes(host.type)) return false
        if (t.family !== undefined && !host.family.includes(t.family)) return false
        if (t.minCost !== undefined && host.cost < t.minCost) return false
        if (t.maxCost !== undefined && host.cost > t.maxCost) return false
        if (t.minSymbols !== undefined && host.symbol.length < t.minSymbols) return false
        if (t.symbolColor !== undefined && !host.symbol.includes(t.symbolColor)) return false
        if (t.color !== undefined && !host.colors.includes(t.color)) return false
        if (t.onlyColor !== undefined && !(host.colors.length === 1 && host.colors[0] === t.onlyColor)) return false
        if (t.cardName !== undefined && !host.name.includes(t.cardName) && !grantedZoneNames(view, me, host.cardId).some((g) => g.includes(t.cardName!))) return false
        if (t.vanilla === true && !isVanillaCard(host)) return false
        if (t.keyword !== undefined && !hasKeyword(host.cardId, t.keyword)) return false
        return true
    })
}

function canPlayAnotherHandCardAfter(
    view: GameView,
    me: PlayerId,
    excludeHandIndex: number,
    playedCard: CardData,
    remCores: number,
): boolean {
    if (remCores < 0) return false
    const mine = view.players[me]
    const hand = mine.hand ?? []
    const addedByColor = new Map<Color, number>()
    for (const col of onlyColors(playedCard.symbol)) {
        addedByColor.set(col, (addedByColor.get(col) ?? 0) + 1)
    }

    for (let i = 0; i < hand.length; i++) {
        if (i === excludeHandIndex) continue
        const other = getCard(hand[i]!)
        if (other.type === "magic") continue
        if (
            other.type === "ultimate" &&
            view.handUseDenials?.[handUseDenialKey("hand", i, { kind: "summon", mode: { kind: "normal" } })] &&
            playedCard.type !== "spirit"
        ) {
            continue
        }
        let cost = effectiveCost(view, me, other)
        if (cost > 0 && addedByColor.size > 0) {
            for (const [col, add] of addedByColor) {
                const need = countColorReduction(other).get(col) ?? 0
                const have = countSymbols(mine, [col], true, false, other)
                const extraRed = Math.min(add, Math.max(0, need - have))
                cost = Math.max(0, cost - extraRed)
            }
        }
        let minMaintain = 0
        if (other.type === "spirit" || other.type === "ultimate") {
            minMaintain = minLevelCoresOf(other.levels)
        } else if (other.type === "brave") {
            const hasHost =
                (playedCard.type === "spirit" || playedCard.type === "ultimate") && matchesBraveHostStatic(view, me, playedCard, other)
            minMaintain = hasHost ? 0 : minLevelCoresOf(other.levels)
        }
        if (remCores >= cost + minMaintain) return true
    }
    return false
}

function braveHostAptitudeBonus(view: GameView, me: PlayerId, host: CardInstance | undefined): number {
    if (!host) return 0
    let bonus = 0
    if (getCard(host.cardId).effects.some((e) => "whileCombined" in e && e.whileCombined !== undefined)) {
        bonus += 12
    }
    const role = classifyInstanceRole(view, me, host)
    if (!host.isRested && (role === "attacker" || instKind(host) === "ultimate")) {
        bonus += 10
    } else if (role === "system") {
        bonus -= 8
    }
    return bonus
}

function reductionSynergyBonus(
    view: GameView,
    me: PlayerId,
    card: CardData,
    fromHand: boolean,
    plan: DeckPlan,
): number {
    let totalBenefit = 0
    const selfEffCost = effectiveCost(view, me, card, false, [], false, fromHand)
    const selfNeeds = fromHand && selfEffCost > 0 ? countColorReduction(card) : null
    for (const col of new Set(onlyColors(card.symbol))) {
        let count = plan.neededReductionColors.get(col) ?? 0
        if (selfNeeds) {
            const need = selfNeeds.get(col) ?? 0
            if (need > countSymbols(view.players[me], [col], true, false, card)) {
                count = Math.max(0, count - 1)
            }
        }
        totalBenefit += count
    }
    return Math.min(12, totalBenefit * 4)
}

function awakenBattleUnlockAtLevel(card: CardData, beforeLv: number, afterLv: number): boolean {
    return card.effects.some((e) => {
        const levels = (e as { levels?: number[] | null }).levels ?? null
        if (effectActiveAtLevel(levels, beforeLv) || !effectActiveAtLevel(levels, afterLv)) return false
        if (e.kind === "aura" || e.kind === "battleWon") return true
        if (
            e.kind === "triggered" &&
            (e.trigger === "onAttack" ||
                e.trigger === "onBlock" ||
                e.trigger === "onBattleStart" ||
                e.trigger === "onBattleWin" ||
                e.trigger === "onBattleDestroy" ||
                e.trigger === "onBattleResolve" ||
                e.trigger === "onBattleEnd")
        ) {
            return true
        }
        return e.kind === "keyword" && OFFENSE_KEYWORDS.includes(e.keyword)
    })
}

export function scoreTacticalMove(
    view: GameView,
    me: PlayerId,
    move: AiMove,
    plan: DeckPlan,
    allMoves: AiMove[],
): number | null {
    const action = move.action
    const mine = view.players[me]

    if (action.type === "combineBrave") {
        const host = battlers(mine).find((b) => b.instanceId === action.hostInstanceId)
        return 72 + braveHostAptitudeBonus(view, me, host)
    }

    // 分離・交換・左右入れ替え（#1716）はどれも可逆な手なので、合体（72）のような固定の高得点にすると
    // 往復を繰り返してメインステップが終わらない。盤面の適性が上がるときだけ「アタックステップへ進む」
    // （20）より上にし、上がらない手は 0（ターン終了の 5 より下）にして選ばせない
    if (action.type === "exchangeBrave") {
        // 入れ替え（swap）は両ホストともブレイヴを持ち続けるので適性の差が出ない。最小限として選ばない
        if (braveExchangeMode(view, me, action.braveInstanceId, action.toInstanceId) !== "move") return 0
        const from = battlers(mine).find((b) => (b.braveRefs ?? []).some((r) => r.instanceId === action.braveInstanceId))
        const to = battlers(mine).find((b) => b.instanceId === action.toInstanceId)
        // 移り先は合体した後の姿で適性を見る（合体前は役割判定でアタッカーにならないホストが多い）
        const toCombined = to && (to.braveRefs ?? []).length === 0
            ? { ...to, braveRefs: [{ slot: "single" as const, instanceId: action.braveInstanceId }] }
            : to
        const diff = braveHostAptitudeBonus(view, me, toCombined) - braveHostAptitudeBonus(view, me, from)
        return diff > 0 ? 60 + diff : 0
    }

    if (action.type === "detachBrave") {
        const brave = mine.field.combinedBraves.find((b) => b.instanceId === action.braveInstanceId)
        const host = battlers(mine).find((b) => (b.braveRefs ?? []).some((r) => r.instanceId === action.braveInstanceId))
        if (!brave || !host || host.isRested || isImajinBrave(brave.cardId)) return 0
        // 分離してもすぐ合体し直せる盤面では、合体（72）が分離の直後に選ばれて往復する。
        // どこにも合体し直せないときだけ、スピリット状態の体数を増やす手として選ぶ
        const recombine = braveCombineCandidates(view, me, brave.cardId).length > 0 || matchesBraveCondition(view, me, host, brave.cardId)
        return recombine ? 0 : 65
    }

    if (action.type === "swapImajinSlot") {
        const brave = mine.field.combinedBraves.find((b) => b.instanceId === action.braveInstanceId)
        const host = battlers(mine).find((b) => (b.braveRefs ?? []).some((r) => r.instanceId === action.braveInstanceId))
        const target = imajinSwapTargetSlot(view, me, action.braveInstanceId)
        if (!brave || !host || target === null) return 0
        const current = (host.braveRefs ?? []).find((r) => r.instanceId === action.braveInstanceId)?.slot
        const level = currentLevel(host).level
        const slotEffects = (slot: string | undefined) =>
            getCard(brave.cardId).effects.filter(
                (e) => "whileCombined" in e && e.whileCombined === slot && effectActiveAtLevel((e as { levels?: number[] | null }).levels ?? null, level),
            ).length
        return slotEffects(target) > slotEffects(current) ? 60 : 0
    }

    if (action.type === "awaken") {
        if (!view.battle) return 15
        const target = battlers(mine).find((b) => b.instanceId === action.instanceId)
        if (!target) return 15
        const { attackerPid, defenderPid } = battleSides(view)
        const iAttack = attackerPid === me
        const myBattleId = iAttack ? view.battle.attackerInstanceId : view.battle.blockerInstanceId
        if (target.instanceId !== myBattleId) return 15

        const beforeLv = currentLevel(target).level
        const afterLv = currentLevel({ ...target, cores: target.cores + action.count }).level
        if (afterLv <= beforeLv) return 15

        const oppPid = iAttack ? (view.battle.blockerPid ?? defenderPid) : attackerPid
        const oppBattleId = iAttack ? view.battle.blockerInstanceId : view.battle.attackerInstanceId
        const oppBattler = oppBattleId ? battlers(view.players[oppPid]).find((b) => b.instanceId === oppBattleId) : undefined
        if (oppBattler) {
            const role = iAttack ? "attacker" : "blocker"
            const oppRole = iAttack ? "blocker" : "attacker"
            const bpBefore = combatBp(view, me, target, role)
            const bpAfter = combatBp(view, me, target, role, afterLv)
            const oppBp = combatBp(view, oppPid, oppBattler, oppRole)
            if ((bpBefore < oppBp && bpAfter >= oppBp) || (bpBefore === oppBp && bpAfter > oppBp)) {
                return 122
            }
        }
        if (awakenBattleUnlockAtLevel(getCard(target.cardId), beforeLv, afterLv)) {
            return 85
        }
        return 15
    }

    if (action.type === "setNexus") {
        const fromHand = action.from !== "trash" && !action.fromTegamoto && !action.fromTegamotoFaceDown
        const cardId = action.from === "trash" ? mine.trashCards[action.trashIndex] : action.fromTegamotoFaceDown ? mine.tegamotoFaceDown?.[action.handIndex] : action.fromTegamoto ? mine.tegamoto[action.handIndex] : mine.hand?.[action.handIndex]
        if (!cardId) return 0
        const card = getCard(cardId)
        const minLv = Math.min(...card.levels.map((l) => l.level))
        const lv = action.level ?? minLv
        const lvCores = card.levels.find((l) => l.level === lv)?.cores ?? 0
        const payCost = effectiveCost(view, me, card, false, [], false, true, false, action.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : action.fromTegamoto === true ? "tegamoto" : undefined) + lvCores
        const remCores = spendablePoolCores(view, me) - payCost

        let score = 64 + reductionSynergyBonus(view, me, card, fromHand, plan)
        const canChain = canPlayAnotherHandCardAfter(view, me, fromHand ? action.handIndex : -1, card, remCores)
        if (canChain) {
            // 同ターンに後続カードを出せるなら 0 コアの Lv1 配置を優先（余りコアは後段の corePlan が Lv2 へ上げる）
            score += lv === minLv ? 24 : 16
        } else if (lv > minLv) {
            const unlocks = card.effects.some((e) => {
                const lvls = (e as { levels?: number[] | null }).levels ?? null
                return !effectActiveAtLevel(lvls, minLv) && effectActiveAtLevel(lvls, lv)
            })
            if (unlocks) score += 6
        }

        if (view.turn === 1 && card.symbol.length > 0) score += 18
        if (plan.hasKyoshu) score += 18

        const hasStrongNexusEffect = card.effects.some((e) => {
            const lvls = (e as { levels?: number[] | null }).levels ?? null
            if (!effectActiveAtLevel(lvls, lv)) return false
            if (e.kind === "globalConstraint" || e.kind === "immunityGrant" || e.kind === "constraintGrant") return true
            if ("action" in e) {
                return anyNode(
                    e.action as EffectAction,
                    (x) =>
                        (x.type === "draw" && x.side !== "opponent") ||
                        (x.type === "placeCores" && (x.from === "void" || (Array.isArray(x.from) && x.from.includes("void")))),
                )
            }
            return false
        })
        if (hasStrongNexusEffect) score += 10

        const hasBlocker = battlers(mine).some(
            (b) => !b.isRested || activeConstraints(view, me, b).some((c) => c.type === "canBlockWhileRested"),
        )
        if (!hasBlocker && mine.life <= 2) score -= 18

        return score
    }

    if (action.type === "summon") {
        const fromHand = !action.fromTegamoto && !action.fromTegamotoFaceDown
        const cardId = action.fromTegamotoFaceDown ? mine.tegamotoFaceDown?.[action.handIndex] : action.fromTegamoto ? mine.tegamoto[action.handIndex] : mine.hand?.[action.handIndex]
        if (!cardId) return 0
        const card = getCard(cardId)
        const minLv = Math.min(...card.levels.map((l) => l.level))
        const lv = action.level ?? minLv
        const lvDef = card.levels.find((l) => l.level === lv)
        const bp = lvDef ? lvDef.bp : 0
        const isDirectBrave = action.braveTargetInstanceId !== undefined

        if (card.type === "brave" && !isDirectBrave && card.symbol.length === 0) {
            const hasDirectOpt = allMoves.some(
                (m) =>
                    m.action.type === "summon" &&
                    m.action.handIndex === action.handIndex &&
                    m.action.fromTegamoto === action.fromTegamoto &&
                    m.action.fromTegamotoFaceDown === action.fromTegamotoFaceDown &&
                    m.action.braveTargetInstanceId !== undefined,
            )
            if (hasDirectOpt) return 62
        }

        let score = 80 + bp / 1000 + card.symbol.length * 6 + (card.type === "ultimate" ? 10 : 0)

        if (isDirectBrave) {
            const host = battlers(mine).find((b) => b.instanceId === action.braveTargetInstanceId)
            score += 14 + braveHostAptitudeBonus(view, me, host)
        }

        const hasEffectiveOnSummon = card.effects.some(
            (e) =>
                e.kind === "triggered" &&
                e.trigger === "onSummon" &&
                effectActiveAtLevel(e.levels, lv) &&
                actionHasValidTargets(view, me, [e.action]),
        )
        if (hasEffectiveOnSummon) score += 16

        score += reductionSynergyBonus(view, me, card, fromHand, plan)

        const lvCores = isDirectBrave ? 0 : (lvDef?.cores ?? 1)
        const totalPool = spendablePoolCores(view, me)
        const effCost = effectiveCost(view, me, card, false, [], false, fromHand, false, action.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : action.fromTegamoto === true ? "tegamoto" : undefined, undefined, false, false, action.millDeckCount ?? 0)
        const remCores = totalPool - (effCost + lvCores)

        if (fromHand && !isDirectBrave) {
            const sameCardMoves = allMoves.filter(
                (m) =>
                    m.action.type === "summon" &&
                    m.action.handIndex === action.handIndex &&
                    !m.action.fromTegamoto &&
                    m.action.braveTargetInstanceId === undefined,
            )
            const maxLv = sameCardMoves.reduce((mx, m) => Math.max(mx, (m.action as { level?: number }).level ?? minLv), lv)
            if (lv < maxLv) {
                const maxLvCores = card.levels.find((l) => l.level === maxLv)?.cores ?? lvCores
                const remAtMax = totalPool - (effCost + maxLvCores)
                if (
                    canPlayAnotherHandCardAfter(view, me, action.handIndex, card, remCores) &&
                    !canPlayAnotherHandCardAfter(view, me, action.handIndex, card, remAtMax)
                ) {
                    score += 14
                }
            }
        }

        if (
            (card.type === "spirit" || card.type === "ultimate") &&
            plan.pendingBraveCards.some((brave) => matchesBraveHostStatic(view, me, card, brave))
        ) {
            score += 8
        }

        return score
    }

    return null
}

function isMillOrUtilityAttacker(view: GameView, me: PlayerId, inst: CardInstance): boolean {
    if (
        spiritHasKeywordOrLabel(view, me, inst, "funsai") ||
        spiritHasKeywordOrLabel(view, me, inst, "daifunsai") ||
        spiritHasKeywordOrLabel(view, me, inst, "kyoshu")
    ) {
        return true
    }
    if (instEffectsSuppressed(inst)) return false
    const mine = view.players[me]
    const lv = currentLevel(inst).level
    for (const src of [inst, ...bravesOf(mine, inst)]) {
        if (instEffectsSuppressed(src)) continue
        const srcLv = src === inst ? lv : braveLevelOf(inst, src)
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "triggered" || e.trigger !== "onAttack") continue
            if (!effectActiveAtLevel(e.levels, srcLv)) continue
            if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, inst, e)) continue
            if (
                anyNode(
                    e.action,
                    (x) =>
                        (x.type === "discard" && x.from === "deck" && x.side === "opponent") ||
                        (x.type === "draw" && x.side !== "opponent") ||
                        (x.type === "placeCores" && (x.from === "void" || (Array.isArray(x.from) && x.from.includes("void")))),
                )
            ) {
                return true
            }
        }
    }
    return false
}

function hasAnyOnAttackEffect(view: GameView, me: PlayerId, inst: CardInstance): boolean {
    if (instEffectsSuppressed(inst)) return false
    const mine = view.players[me]
    const lv = currentLevel(inst).level
    for (const src of [inst, ...bravesOf(mine, inst)]) {
        if (instEffectsSuppressed(src)) continue
        const srcLv = src === inst ? lv : braveLevelOf(inst, src)
        for (const e of getCard(src.cardId).effects) {
            if (e.kind === "triggered" && (e.trigger === "onAttack" || e.trigger === "onBattleStart") && effectActiveAtLevel(e.levels, srcLv)) {
                if (combinedBraveEntryOk(src, e) && combinedGateOk(view, me, inst, e)) return true
            }
        }
    }
    return false
}

const ATTACK_BENEFIT_FIELD_EVENTS = new Set([
    "ownSpiritAttacked",
    "anySpiritAttacked",
    "ownUltimateBattled",
    "opponentLifeLost",
])

// アタック自体がライフ減少以外のアドバンテージ（ドロー・コアブースト・除去・Uトリガー・粉砕・盤面強制交換など）を生むか
function hasIntrinsicAttackGain(view: GameView, me: PlayerId, inst: CardInstance, moves: AiMove[]): boolean {
    if (isMillOrUtilityAttacker(view, me, inst)) return true
    if (
        spiritHasKeywordOrLabel(view, me, inst, "seimei") ||
        spiritHasKeywordOrLabel(view, me, inst, "shinseimei")
    ) {
        return true
    }

    const opp = otherPlayer(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const oppHasReady = battlers(theirs).some((b) => !b.isRested)

    if (
        oppHasReady &&
        (spiritHasKeywordOrLabel(view, me, inst, "clash") ||
            spiritHasKeywordOrLabel(view, me, inst, "jugeki") ||
            spiritHasKeywordOrLabel(view, me, inst, "jumetsugeki") ||
            spiritHasKeywordOrLabel(view, me, inst, "bofu"))
    ) {
        return true
    }

    if (
        moves.some(
            (m) =>
                m.action.type === "attack" &&
                m.action.instanceId === inst.instanceId &&
                m.action.targetSpiritInstanceId !== undefined,
        )
    ) {
        return true
    }

    if (!instEffectsSuppressed(inst)) {
        const lv = currentLevel(inst).level
        for (const src of [inst, ...bravesOf(mine, inst)]) {
            if (instEffectsSuppressed(src)) continue
            const srcLv = src === inst ? lv : braveLevelOf(inst, src)
            for (const e of getCard(src.cardId).effects) {
                const levels = (e as { levels?: number[] | null }).levels ?? null
                if (!effectActiveAtLevel(levels, srcLv)) continue
                const gated = e as { whileCombined?: true | "left" | "right" }
                if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
                if (e.kind === "mustBlockGrant" && oppHasReady) return true
                if (e.kind === "battleWon" && oppHasReady) return true
                if (e.kind !== "triggered" || (e.trigger !== "onAttack" && e.trigger !== "onBattleStart")) continue
                if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === view.turn) continue

                const nonSelfBp = anyNode(e.action, (x) => {
                    if (x.type === "sequence" || x.type === "simultaneous" || x.type === "if" || x.type === "pay") return false
                    if (x.type === "timedEffect" && (x.target === "self" || x.side === "own")) {
                        const cs = Array.isArray(x.content) ? (x.content as { type?: string }[]) : []
                        return cs.some((c) => c.type !== "bp")
                    }
                    return true
                })
                if (nonSelfBp) return true
            }
        }
    }

    for (const src of [...battlers(mine), ...nexusInstances(mine), ...mine.field.magics]) {
        if (instEffectsSuppressed(src)) continue
        const srcLv = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "fieldEvent" || !ATTACK_BENEFIT_FIELD_EVENTS.has(e.event)) continue
            if (!effectActiveAtLevel(e.levels, srcLv)) continue
            return true
        }
    }

    return false
}

// 自軍の最大シンボル数（場の個体＋手札の合体可能シンボルブレイヴによる到達見込み）。
// 例：3シンボル持ちがいれば相手ライフ3以下（特に2以下）でライフ受け不能＝毎回チャンプブロック強要になる
function maxFinisherSymbolCount(view: GameView, me: PlayerId, plan: DeckPlan): number {
    const mine = view.players[me]
    let maxSym = 1
    for (const b of battlers(mine)) {
        const s = instanceSymbolCount(b)
        if (s > maxSym) maxSym = s
        if (plan.pendingBraveCards.length > 0 && !instIsCombined(b)) {
            const hostCard = getCard(b.cardId)
            for (const brave of plan.pendingBraveCards) {
                if (brave.symbol.length > 0 && matchesBraveHostStatic(view, me, hostCard, brave)) {
                    maxSym = Math.max(maxSym, s + brave.symbol.length)
                }
            }
        }
    }
    return maxSym
}

function attackOrderScore(
    view: GameView,
    me: PlayerId,
    inst: CardInstance,
    move: AiMove,
    hasMultiSymbolInWave: boolean,
    maxWaveSym: number,
): number {
    const mine = view.players[me]
    const opp = otherPlayer(me)
    const theirs = view.players[opp]
    const lv = currentLevel(inst).level
    const suppressed = instEffectsSuppressed(inst)
    let vanguard = false
    let breaker = false
    let engine = false

    if (!suppressed) {
        for (const src of [inst, ...bravesOf(mine, inst)]) {
            if (instEffectsSuppressed(src)) continue
            const srcLv = src === inst ? lv : braveLevelOf(inst, src)
            for (const e of getCard(src.cardId).effects) {
                const levels = (e as { levels?: number[] | null }).levels ?? null
                if (!effectActiveAtLevel(levels, srcLv)) continue
                const gated = e as { whileCombined?: true | "left" | "right" }
                if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
                if (e.kind === "mustBlockGrant") breaker = true
                if (e.kind !== "triggered" || (e.trigger !== "onAttack" && e.trigger !== "onBattleStart")) continue
                if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === view.turn) continue

                const tags = tagsOfAction([e.action]).tags
                if (
                    tags.includes("removal") ||
                    anyNode(
                        e.action,
                        (x) =>
                            (x.type === "draw" && x.side !== "opponent") ||
                            (x.type === "placeCores" && (x.from === "void" || (Array.isArray(x.from) && x.from.includes("void")))) ||
                            x.type === "bpBuffAll" ||
                            (x.type === "timedEffect" && x.side === "own" && x.all === true),
                    )
                ) {
                    vanguard = true
                }
                if (
                    anyNode(
                        e.action,
                        (x) =>
                            x.type === "uTrigger" ||
                            x.type === "refresh" ||
                            (x.type === "discard" && x.from === "deck" && x.side === "opponent"),
                    )
                ) {
                    engine = true
                }
            }
        }
        if (
            spiritHasKeywordOrLabel(view, me, inst, "clash") ||
            activeConstraints(view, me, inst).some((c) => c.type === "canDirectAttack")
        ) {
            breaker = true
        }
        if (
            spiritHasKeywordOrLabel(view, me, inst, "funsai") ||
            spiritHasKeywordOrLabel(view, me, inst, "daifunsai") ||
            spiritHasKeywordOrLabel(view, me, inst, "kyoshu")
        ) {
            engine = true
        }
    }

    let score = 100
    if (vanguard) score += 35
    else if (breaker) score += 22
    else if (engine) score += 15

    const sym = instanceSymbolCount(inst)
    const myBp = combatBp(view, me, inst, "attacker")
    const oppHasBlocker = battlers(theirs).some((b) => canBlock(view, opp, b, me, inst) === null)
    const winsAllBlockers = canWinCombatAgainstBlockers(view, me, inst)

    // 複数シンボル持ちと単シンボル持ちが並んでおり相手にブロッカーがいる場合：
    // 相手ライフがまだ多シンボルの一撃圏外（theirs.life > maxWaveSym）なら、単シンボルから先に殴って
    // 「チャンプブロックで壁を吐かせるか、ライフ受けさせて多シンボルのブロック強要ライン（例：3シンボルに対しライフ2〜3以下）へ落とすか」を迫る
    if (hasMultiSymbolInWave && oppHasBlocker && !vanguard) {
        if (theirs.life > maxWaveSym) {
            score += sym === 1 ? 16 : -6
        } else if (sym >= 2 && theirs.life <= sym) {
            score += 12
        }
    } else {
        score += sym * 2
    }

    // 相手の大型壁を頭数優位で突破するウェーブでは、壁に止められても被害が最小の軽量個体から先に突入させて壁を寝かせる
    if (!winsAllBlockers && oppHasBlocker && !vanguard && !breaker) {
        score -= getCard(inst.cardId).cost * 2 + myBp / 2500
    } else {
        score += myBp / 5000
    }

    const targetId = move.action.type === "attack" ? move.action.targetSpiritInstanceId : undefined
    if (targetId !== undefined) {
        const target = battlers(theirs).find((b) => b.instanceId === targetId)
        if (target) {
            const oppBp = combatBp(view, opp, target, "blocker")
            score += myBp > oppBp ? oppBp / 2000 : -20
        }
    }
    return score
}

export function pickStrategicAttack(
    view: GameView,
    me: PlayerId,
    moves: AiMove[],
    plan: DeckPlan,
): AiMove | null {
    const attacks = moves.filter((m) => m.action.type === "attack")
    if (attacks.length === 0) return null

    const attackerIds = [...new Set(attacks.map((m) => (m.action as { instanceId: string }).instanceId))]
    const tactical = planTacticalAttacks(view, me, attackerIds)
    const allowedIds = new Set(tactical.allowed)

    if (!tactical.lethal && !tactical.desperate) {
        const mine = view.players[me]
        const opp = otherPlayer(me)
        const theirs = view.players[opp]
        const oppThreat = (theirs.handCount ?? theirs.hand?.length ?? 0) > 0 || theirs.reserve > 0 || battlers(theirs).length > 0

        if (plan.protectLastSeedSpirit && mine.field.spirits.length === 1 && oppThreat) {
            allowedIds.delete(mine.field.spirits[0]!.instanceId)
        }

        const hasNonSystem = [...allowedIds].some((id) => {
            const inst = battlers(mine).find((b) => b.instanceId === id)
            return inst !== undefined && classifyInstanceRole(view, me, inst) !== "system"
        })
        if (hasNonSystem && oppThreat) {
            for (const id of [...allowedIds]) {
                const inst = battlers(mine).find((b) => b.instanceId === id)
                if (inst && classifyInstanceRole(view, me, inst) === "system" && combatBp(view, me, inst, "attacker") <= 5000) {
                    allowedIds.delete(id)
                }
            }
        }

        // デッキ破棄プランでは、相手の残り山札が少なくデッキアウト勝ちが見えている終盤（山札12枚以下・相手ライフ3以上）のみ非破棄小物の1点小突きを控える
        if (plan.archetype === "deckout" && theirs.deckCount <= 12 && theirs.life >= 3) {
            const hasMillOnBoard = battlers(mine).some((b) => isMillOrUtilityAttacker(view, me, b))
            if (hasMillOnBoard) {
                for (const id of [...allowedIds]) {
                    const inst = battlers(mine).find((b) => b.instanceId === id)
                    if (
                        inst &&
                        !isMillOrUtilityAttacker(view, me, inst) &&
                        instanceSymbolCount(inst) <= 1 &&
                        !hasAnyOnAttackEffect(view, me, inst)
                    ) {
                        allowedIds.delete(id)
                    }
                }
            }
        }

        // 序盤の少数盤面で、複数シンボルのブロック強要ラインにも届かずアタック時メリットも無い単発1点小突きだけは、
        // 手札を抱えてコアが枯渇している相手への無償のコア供給＋バースト誘発になるため温存する（盤面が並んだ中盤以降は二択強要を優先し止めない）
        const canEndTurn = moves.some((m) => m.action.type === "endTurn")
        if (canEndTurn && allowedIds.size > 0 && view.turn <= 4 && battlers(mine).length <= 2) {
            const oppHand = theirs.handCount ?? theirs.hand?.length ?? 0
            const oppLiquidCores = theirs.reserve + theirs.trashCores
            const totalAllowedSymbols = [...allowedIds].reduce((sum, id) => {
                const b = battlers(mine).find((x) => x.instanceId === id)
                return sum + (b ? instanceSymbolCount(b) : 0)
            }, 0)
            const finisherSyms = maxFinisherSymbolCount(view, me, plan)
            const reachesBlockForceLine = finisherSyms >= 2 && theirs.life - totalAllowedSymbols <= finisherSyms

            if (
                !reachesBlockForceLine &&
                totalAllowedSymbols === 1 &&
                theirs.life >= 4 &&
                oppLiquidCores <= 1 &&
                (oppHand >= 3 || (theirs.burstSet && oppHand >= 2))
            ) {
                for (const id of [...allowedIds]) {
                    const inst = battlers(mine).find((b) => b.instanceId === id)
                    if (!inst || instanceSymbolCount(inst) > 1 || getCard(inst.cardId).cost >= 5) continue
                    if (hasIntrinsicAttackGain(view, me, inst, attacks)) continue
                    allowedIds.delete(id)
                }
            }
        }
    }

    const allowedAttacks = attacks.filter((m) => allowedIds.has((m.action as { instanceId: string }).instanceId))
    if (allowedAttacks.length === 0) return null

    const mine = view.players[me]
    const allowedUnits = [...allowedIds]
        .map((id) => battlers(mine).find((b) => b.instanceId === id))
        .filter((b): b is CardInstance => b !== undefined)
    const maxWaveSym = allowedUnits.reduce((m, b) => Math.max(m, instanceSymbolCount(b)), 1)
    const hasMultiSymbolInWave = maxWaveSym >= 2 && allowedUnits.some((b) => instanceSymbolCount(b) === 1)

    let best: AiMove | null = null
    let bestScore = Number.NEGATIVE_INFINITY
    for (const m of allowedAttacks) {
        const inst = battlers(mine).find((b) => b.instanceId === (m.action as { instanceId: string }).instanceId)
        if (!inst) continue
        const score = attackOrderScore(view, me, inst, m, hasMultiSymbolInWave, maxWaveSym)
        if (score > bestScore) {
            best = m
            bestScore = score
        }
    }
    return best
}
