// if アクションの条件（IfCond）の判定。actions/control.ts から切り出した（#1523）。
// 末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
import { checkAuraCondition } from "../../../shared/rules/bp"
import { instHasColor, instKind } from "../../../shared/rules/level"
import { canonicalCardName, instPrimaryName } from "../../../shared/rules/targetFilter"
import { zoneCardCostAs } from "../../../shared/cost"
import type { ActionCtx } from "./actions/types"
import { normalizeFilter, SELF_REQUIRED } from "./actions/filter"
import { matchesPick } from "./actions/revealAction"
import { countEffectCounter, findSpiritAny } from "./EffectModules"
import { findInstanceAnywhere, getCard } from "./GameState"
import { lastAllTargetedDiscardedOf, lastEmptiedSpiritsOf, lastLeftBpOf, lastLeftCombinedOf, lastLeftCostOf, lastMovedOf, lastMovedSoulCoreToTrashOf, lastRevealedAddedToHandOf, lastTargetsOf } from "./record"
import { normalTrashOf } from "./soulCore"
import { keishoExcludedTeamAtLeast } from "../../../shared/rules/soulCore"
import type { CardPick, Color, EffectAction, GameState, PlayerId, SymbolMark } from "../type"
import { braveBothSlotsMet, battleSides, combinedSpiritSymbolColors, effectiveBp, hostOnlyColorIgnoringBraves, instColors, instFamilies, matchesTarget, ownAllBattlersHaveFamily, ownAllHaveFamily, ownAllHaveTeam, ownAllNexusesHaveFamily, ownAllSpiritsHaveFamily, ownFamilyNameKindsAtLeast, ownTeamAtLeast, spiritHasKeyword } from "../../../shared/rules"
import { ownImajinHasTwoSpirits } from "../../../shared/rules/imajin"
import { matchingGrandwalkers, referencedNexuses } from "../../../shared/rules/grandwalker"
import { findCombatant } from "../../../shared/rules/tenshin"
import { rensaIgnoresCondition } from "../../../shared/rules/rensa"
import { rokutenSymbolColorCount } from "../../../shared/rules/rokuten"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { uTriggerHittingNow } from "../../../shared/rules/uTrigger"
import { isYamiOugiKeyword, yamiOugiConditionIgnored } from "../../../shared/rules/bp"
import { ownCardsOnlyColor, ownFieldSymbolsOnly } from "../../../shared/rules/symbols"
import { unknownCondition } from "../../../shared/unknownCondition"
import { instSummonedFrom } from "./triggeredCondition"
import { rewrittenLastCostIn } from "./deckMillBonus"

// FW1-8（BS48-071）：cond.last／lastAll の costIn にコスト一覧の書き換えを通す
function lastPick(ctx: ActionCtx, pick: CardPick): CardPick {
    const rewritten = rewrittenLastCostIn(ctx.state, ctx.owner, ctx.self === null ? undefined : getCard(ctx.self.cardId).name, pick.costIn)
    return rewritten === undefined ? pick : { ...pick, costIn: rewritten }
}

// if の条件判定。ifHandler と、AI の「払って発揮するか」の判断（server/src/ai/legalMoves.ts）が共用する
export function ifCondMet(
    ctx: ActionCtx,
    cond: Extract<EffectAction, { type: "if" }>["cond"],
    rensaSymbolSnapshot?: Partial<Record<SymbolMark, number>>,
): boolean {
    const { state, owner, self, srcType } = ctx
    return cond === undefined
        ? true
        : "ownCreationStone" in cond
        ? state.players[owner].field.creationStones.some((cs) => cond.ownCreationStone.color === "any" || instHasColor(cs, cond.ownCreationStone.color))
        : "allOf" in cond
        ? cond.allOf.every((c) => ifCondMet(ctx, c, rensaSymbolSnapshot))
        : "anyOf" in cond
        ? cond.anyOf.some((c) => ifCondMet(ctx, c, rensaSymbolSnapshot))
        : "lastEmptied" in cond
        ? lastEmptiedSpiritsOf(state) > 0
        : "lastMovedSoulCoreToTrash" in cond
        ? lastMovedSoulCoreToTrashOf(state)
        : "lastAllTargetedDiscarded" in cond
        ? lastAllTargetedDiscardedOf(state)
        : "revealedAddedToHand" in cond
        ? lastRevealedAddedToHandOf(state, cond.revealedAddedToHand)
        : "lastCombined" in cond
        ? lastLeftCombinedOf(state)
        : "last" in cond
        ? lastMovedOf(state).some((id) => matchesPick(id, lastPick(ctx, cond.last), lastLeftCostOf(state, id)))
        : "lastAll" in cond
          ? lastMovedOf(state).length > 0 && lastMovedOf(state).every((id) => matchesPick(id, lastPick(ctx, cond.lastAll), lastLeftCostOf(state, id))) // 0枚は不成立
          : "lastMatchesEach" in cond
          ? lastMovedMatchesEach(state, cond.lastMatchesEach)
          : "ownFieldDistinctColors" in cond
          ? ownFieldDistinctColorsMet(state, owner, cond.ownFieldDistinctColors.kinds, cond.ownFieldDistinctColors.colors)
          : "ownCardsOnlyColor" in cond
          ? (self !== null && instKind(self) === "spirit" && isYamiOugiKeyword(cond.keyword) && yamiOugiConditionIgnored(state, owner)) ||
            ownCardsOnlyColor(state, owner, cond.ownCardsOnlyColor)
          : "ownAllHaveTeam" in cond
          ? ownAllHaveTeam(state, owner, cond.ownAllHaveTeam)
          : "ownAllBattlersHaveFamily" in cond
          ? ownAllBattlersHaveFamily(state, owner, cond.ownAllBattlersHaveFamily)
          : "ownAllHaveFamily" in cond
          ? ownAllHaveFamily(state, owner, cond.ownAllHaveFamily)
          : "ownAllHaveKeyword" in cond
          ? state.players[owner].field.spirits.length > 0 && state.players[owner].field.spirits.every((sp) => cond.ownAllHaveKeyword.some((k) => spiritHasKeyword(state, owner, sp, k)))
          : "ownFieldSymbolsOnly" in cond
          ? ownFieldSymbolsOnly(state, owner, cond.ownFieldSymbolsOnly)
          : "ownTeamAtLeast" in cond
          ? ownTeamAtLeast(state, owner, cond.ownTeamAtLeast, srcType)
          : "ownFamilyNameKindsAtLeast" in cond
          ? ownFamilyNameKindsAtLeast(state, owner, cond.ownFamilyNameKindsAtLeast)
          : "selfHasSoulCore" in cond
          ? ctx.soulCoreAtLeave === true || selfHasSoulCore(state, self) // 破壊／消滅の時点で置かれていた分も当たる（BS31-021-1。印はその誘発の解決中だけ ctx に載る）
          : "soulCoreIn" in cond
          ? soulCoreInZone(state, owner, cond.soulCoreIn)
          : "ownKeishoExcludedTeamAtLeast" in cond
          ? keishoExcludedTeamAtLeast(state, cond.ownKeishoExcludedTeamAtLeast)
          : "ownAttackStepNow" in cond
          ? state.phase === "attack" && state.turnPlayer === owner
          : "keishoUsedForSummon" in cond
          ? (state.keishoExcludedCardIds?.length ?? 0) > 0
          : "selfBpAtLeast" in cond
          ? self !== null && effectiveBp(state, owner, self) >= cond.selfBpAtLeast
          : "paidWithSoulCore" in cond
          ? ctx.paidWithSoulCore === true
          : "ownAllSpiritsHaveFamily" in cond
          ? ownAllSpiritsHaveFamily(state, owner, cond.ownAllSpiritsHaveFamily, cond.costIn)
          : "ownAllNexusesHaveFamily" in cond
          ? ownAllNexusesHaveFamily(state, owner, cond.ownAllNexusesHaveFamily)
          : "ownNexusHasFamily" in cond
          ? referencedNexuses(state.players[owner]).some((n) => instFamilies(n).includes(cond.ownNexusHasFamily))
          : "ownSpiritDestroyedByBattleThisTurn" in cond
          ? state.ownSpiritDestroyedByBattleThisTurn?.[owner] === true
          : "ownSpiritDestroyedThisTurn" in cond
          ? state.ownSpiritDestroyedThisTurn?.[owner] === true
          : "ownEffectDestroyedOwnSpirit" in cond
          ? state.ownSpiritDestroyedByOwnEffectColors?.[owner]?.includes(cond.ownEffectDestroyedOwnSpirit.color) === true
          : "ownEffectRemovedOpponentSpirit" in cond
          ? cond.ownEffectRemovedOpponentSpirit.kinds.some((k) => state.oppSpiritRemovedByEffectThisTurn?.[owner]?.includes(cond.ownEffectRemovedOpponentSpirit.spiritMagicOnly ? `sm:${k}` : k) === true)
          : "ownEffectDestroyedOwnOnDestroySpirit" in cond
          ? state.ownSpiritWithOnDestroyDestroyedByOwnEffect?.[owner] === true
          : "selfRested" in cond
          ? self !== null && self.isRested === cond.selfRested
          : "blockedAttacker" in cond
          ? ((t, f) => t !== null && f !== SELF_REQUIRED && matchesTarget(state, t.pid, t.inst, f, self?.instanceId))(
                state.battle?.attackerInstanceId && state.battle.blockerInstanceId === self?.instanceId
                    ? (findSpiritAny(state, state.battle.attackerInstanceId) ??
                          (() => {
                              const { attackerPid } = battleSides(state)
                              const attackerInst = findCombatant(state.players[attackerPid], state.battle!.attackerInstanceId!)
                              return attackerInst !== undefined ? { pid: attackerPid, inst: attackerInst } : null
                          })())
                    : null,
                normalizeFilter(ctx, { filter: cond.blockedAttacker }),
            )
          : "selfSymbolColor" in cond
          ? self !== null && combinedSpiritSymbolColors(state, owner, self).includes(cond.selfSymbolColor)
          : "hostOnlyColorIgnoringBraves" in cond
          ? self !== null && hostOnlyColorIgnoringBraves(self, cond.hostOnlyColorIgnoringBraves)
          : "braveBothSlots" in cond
          ? ((src) => src !== null && braveBothSlotsMet(state, owner, src, cond.braveBothSlots))(
                ctx.srcInstanceId ? (findInstanceAnywhere(state, ctx.srcInstanceId) ?? self) : self,
            )
          : "ownImajinHasTwoSpirits" in cond
          ? ownImajinHasTwoSpirits(state, owner)
          : "lastTargetsShareBrave" in cond
          ? lastTargetsShareBrave(state)
          : "selfBlocked" in cond
          ? state.battle !== undefined && state.battle !== null && state.battle.attackerInstanceId === self?.instanceId && state.battle.blockerInstanceId !== null
          : "ownTurn" in cond
          ? state.turnPlayer === owner
          : "opponentTurn" in cond
          ? state.turnPlayer !== owner
          : "opponentMainStepNow" in cond
          ? state.phase === "main" && state.turnPlayer !== owner
          : "ownMainStepNow" in cond
          ? state.phase === "main" && state.turnPlayer === owner
          : "opponentAttackStepNow" in cond
          ? state.phase === "attack" && state.turnPlayer !== owner
          : "magicUsedVia" in cond
          ? (ctx.usedVia ?? state.magicUsedVia) === cond.magicUsedVia
          : "fromGrandwalkerSkill" in cond
          ? cond.fromGrandwalkerSkill === true
              ? ctx.fromGrandwalkerSkill !== undefined
              : ctx.fromGrandwalkerSkill === cond.fromGrandwalkerSkill
          : "firstBlockOfTurn" in cond
          ? state.blocksThisTurn === 1
          : "firstBattleOfTurn" in cond
          ? state.attacksThisTurn === 1
          : "firstTurnOfGame" in cond
          ? state.turn === 1
          : "ownBurstSet" in cond
          ? state.players[owner].burstSet === cond.ownBurstSet
          : "opponentBurstSet" in cond
          ? state.players[owner === "p1" ? "p2" : "p1"].burstSet === cond.opponentBurstSet
          : "ownLifeLostThisTurn" in cond
          ? state.lifeLostThisTurn?.[owner] === true
          : "ownLifeNotLostThisTurn" in cond
          ? state.lifeLostThisTurn?.[owner] !== true
          : "opponentLifeNotLostThisTurn" in cond
          ? state.lifeLostThisTurn?.[owner === "p1" ? "p2" : "p1"] !== true
          : "ownMagicUsedThisTurn" in cond
          ? (state.magicIdsUsedThisTurn?.[owner] ?? []).some((id) => matchesPick(id, cond.ownMagicUsedThisTurn))
          : "selfNameIs" in cond
          ? self !== null && matchesTarget(state, owner, self, { nameIs: cond.selfNameIs })
          : "self" in cond
          ? ((f) => self !== null && f !== SELF_REQUIRED && matchesTarget(state, owner, self, f, self.instanceId))(normalizeFilter(ctx, { filter: cond.self }))
          : "uTriggerHitting" in cond
          ? ((f) => f !== SELF_REQUIRED && uTriggerHittingNow(state, owner, f))(normalizeFilter(ctx, { filter: cond.uTriggerHitting }))
          : "selfSummonedBy" in cond
          ? self?.summonedBy === cond.selfSummonedBy
          : "selfSummonedByEffect" in cond
          ? cond.selfSummonedByEffect === "own"
              ? self?.summonedByEffectActor === owner
              : self?.summonedByEffectActor !== undefined
          : "ownSpiritsCoverNames" in cond
          ? checkAuraCondition(state, owner, cond)
          : "selfSummonedByOwnCardName" in cond
          ? (() => {
                if (self?.summonedByEffectActor !== owner) return false
                if (self.summonedByEffectSourceId !== undefined) {
                    const srcInst = findInstanceAnywhere(state, self.summonedByEffectSourceId)
                    if (srcInst !== undefined) {
                        if (canonicalCardName(instPrimaryName(srcInst)) === cond.selfSummonedByOwnCardName) return true
                        if ((srcInst.namesAsContinuous ?? []).some((n) => canonicalCardName(n) === cond.selfSummonedByOwnCardName)) return true
                        return false
                    }
                }
                const srcCardId = self.summonedByEffectSourceCardId
                return srcCardId !== undefined && canonicalCardName(getCard(srcCardId).name) === cond.selfSummonedByOwnCardName
            })()
          : "selfSummonedFrom" in cond
          ? instSummonedFrom(self, cond.selfSummonedFrom)
          : "lastBuffed" in cond
          ? ((t, f) => t !== null && f !== SELF_REQUIRED && matchesTarget(state, t.pid, t.inst, f, self?.instanceId))(
                state.lastBpBuffTargetId !== undefined ? findSpiritAny(state, state.lastBpBuffTargetId) : null,
                normalizeFilter(ctx, { filter: cond.lastBuffed }),
            )
          : "lastTargetMatches" in cond
          ? ((f) => f !== SELF_REQUIRED && lastTargetsOf(state).some((id) => {
                const t = findSpiritAny(state, id)
                return t !== null && matchesTarget(state, t.pid, t.inst, f, self?.instanceId)
            }))(normalizeFilter(ctx, { filter: cond.lastTargetMatches }))
          : "lastLeftBpAtLeast" in cond
          ? lastMovedOf(state).some((id) => {
                const bp = lastLeftBpOf(state, id)
                return bp !== undefined && bp >= cond.lastLeftBpAtLeast
            })
          : "lastTargetGrandwalker" in cond
          ? (() => {
                const ids = new Set(lastTargetsOf(state))
                return matchingGrandwalkers(state, owner, cond.lastTargetGrandwalker).some((g) => ids.has(g.inst.instanceId))
            })()
          : "lastPlacedOnSelf" in cond
          ? self !== null && lastTargetsOf(state).includes(self.instanceId)
          : "event" in cond
          ? "destroyedColor" in cond.event
              ? (state.burstEventColors ?? []).includes(cond.event.destroyedColor)
              : ((t) => t !== undefined && effectiveBp(state, t.pid, t.inst) >= (cond.event as { targetBpAtLeast: number }).targetBpAtLeast)(
                    ctx.targetInstanceId ? findSpiritAny(state, ctx.targetInstanceId) ?? undefined : undefined,
                )
          : "uTriggerHitCost" in cond
          ? false // uTrigger の withUTriggerHits が置く時点で真偽に解決済み（ここに来たのは解決前の誤用）
          : "uTriggerHitCard" in cond
          ? false // withCounterHitCost が置く時点で真偽に解決済み（ここに来たのは解決前の誤用）
          : "burstSummonSourceType" in cond
          ? false // バースト適用の直前に withBurstSummonSourceType が真偽に解決済み（ここに来たのは出来事の無い発動・誤用）
          : "burstActivatedVia" in cond
          ? false // バースト適用の直前に withBurstActivatedVia が真偽に解決済み（ここに来たのは起導でない発動・誤用）
          : "lifeReducedAtLeast" in cond
          ? false // 適用の直前に withLifeReducedCount が真偽に解決済み（ここに来たのはライフ減少の出来事の外・誤用）
          : "burstEventCountAtLeast" in cond
          ? false // 適用の直前に withBurstEventCount が真偽に解決済み（ここに来たのはバースト出来事の外・誤用）
          : "stackedOnto" in cond
          ? false // 適用の直前に withStackedOnto が真偽に解決済み（ここに来たのは『煌臨時』誘発の外・誤用）
          : "ownTegamotoSameCostAtLeast" in cond
          ? ownTegamotoSameCostAtLeast(state, owner, cond.ownTegamotoSameCostAtLeast)
          : "opponentTrashNonSoulCoreAtLeast" in cond
          ? normalTrashOf(state.players[ctx.opp]) >= cond.opponentTrashNonSoulCoreAtLeast
          : "burstActivatedFromHand" in cond
          ? false // バースト適用の直前に withBurstActivatedFromHand が真偽に解決済み（ここに来たのは誤用）
          : "burstDestroyed" in cond
          ? false // バースト適用の直前に withBurstDestroyed が真偽に解決済み（ここに来たのは出来事の無い発動・誤用）
          : "burstColor" in cond
          ? false // ownBurstActivated の発火時に withBurstColor が真偽に解決済み（ここに来たのは出来事の無い発動・誤用。BS33-025-2）
          : "count" in cond
          ? self !== null && typeof cond.count === "object" && "ownColorSymbols" in cond.count && rensaIgnoresCondition(state, owner, self)
              ? true // 【連鎖】の条件無視（SD11-X02【合体時】）：合体中のブレイヴが rensaIgnoreCondition を持つなら、シンボル条件を満た扱いにする
              : ((n) => (cond.atLeast === undefined || n >= cond.atLeast) && (cond.atMost === undefined || n <= cond.atMost))(
                    typeof cond.count === "object" && "ownColorSymbols" in cond.count && rensaSymbolSnapshot?.[cond.count.ownColorSymbols] !== undefined
                        ? rensaSymbolSnapshot[cond.count.ownColorSymbols]!
                        : cond.count === "ownSymbolColors" && !isNonRokutenEffect(state)
                        ? rokutenSymbolColorCount(state, owner)
                        : countEffectCounter(state, owner, ctx.opp, self, cond.count, srcType, ctx.treatOwnLifeAs),
                )
          : unknownCondition("if", cond)
}

// 解決中の効果が明示的に【六天連鎖】以外の効果（keyword !== "rokutenRensha"）なら、rokutenColorBonus を足さない（Q24300）
function isNonRokutenEffect(state: GameState): boolean {
    const src = state.currentEffectSource
    if (src?.cardId === undefined || src.effectDefId === undefined) return false
    const def = getCard(src.cardId).effects.find((e) => e.id === src.effectDefId)
    return def !== undefined && (!("keyword" in def) || def.keyword !== "rokutenRensha")
}

// 直前の placeCores などでコアを置いたスピリット2体が同じブレイヴと合体しているか（BSC25 F8・BSC25-022）
function lastTargetsShareBrave(state: GameState): boolean {
    const ids = lastTargetsOf(state)
    if (ids.length !== 2 || ids[0] === ids[1]) return false
    const first = findSpiritAny(state, ids[0]!)
    const second = findSpiritAny(state, ids[1]!)
    if (!first || !second) return false
    const firstBraves = (first.inst.braveRefs ?? []).map((r) => r.instanceId)
    return (second.inst.braveRefs ?? []).some((r) => firstBraves.includes(r.instanceId))
}

// 自分の手元にコストが同じカードが min 枚以上あるか（BS42-054-1）
function ownTegamotoSameCostAtLeast(state: GameState, owner: PlayerId, min: number): boolean {
    const counts = new Map<number, number>()
    for (const cardId of state.players[owner].tegamoto) {
        const card = getCard(cardId)
        const cost = zoneCardCostAs(state, owner, card, "tegamoto") ?? card.cost
        const next = (counts.get(cost) ?? 0) + 1
        if (next >= min) return true
        counts.set(cost, next)
    }
    return false
}

// F49-24（BS49-067 Q7835）：直前の移動（lastMoved）に、各 CardPick に重複なく1枚ずつ対応させられるカードが含まれるか（二部マッチング）
function lastMovedMatchesEach(state: GameState, picks: readonly CardPick[]): boolean {
    const moved = lastMovedOf(state)
    if (picks.length === 0 || moved.length < picks.length) return false
    const used = new Array<boolean>(moved.length).fill(false)
    const dfs = (pickIdx: number): boolean => {
        if (pickIdx === picks.length) return true
        const pick = picks[pickIdx]!
        for (let i = 0; i < moved.length; i++) {
            if (used[i]) continue
            const id = moved[i]!
            if (!matchesPick(id, pick, lastLeftCostOf(state, id))) continue
            used[i] = true
            if (dfs(pickIdx + 1)) return true
            used[i] = false
        }
        return false
    }
    return dfs(0)
}

// F5558-12（SD57-RV004 Q26673・Q26674）：指定種別の自分の場の個体を、指定の各色に重複なく1体/1つずつ割り当てられるか（二部マッチング）
function ownFieldDistinctColorsMet(state: GameState, owner: PlayerId, kinds: readonly ("spirit" | "nexus")[], colors: readonly Color[]): boolean {
    const player = state.players[owner]
    const candidates = [
        ...(kinds.includes("spirit") ? player.field.spirits : []),
        ...(kinds.includes("nexus") ? referencedNexuses(player) : []),
    ]
    if (colors.length === 0 || candidates.length < colors.length) return false
    const candColors = candidates.map((inst) => instColors(inst))
    const matchedColor = new Map<number, number>()
    const tryAssign = (colorIdx: number, visited: Set<number>): boolean => {
        const color = colors[colorIdx]!
        for (let i = 0; i < candColors.length; i++) {
            if (visited.has(i) || !candColors[i]!.includes(color)) continue
            visited.add(i)
            const prev = matchedColor.get(i)
            if (prev === undefined || tryAssign(prev, visited)) {
                matchedColor.set(i, colorIdx)
                return true
            }
        }
        return false
    }
    for (let c = 0; c < colors.length; c++) {
        if (!tryAssign(c, new Set())) return false
    }
    return true
}
