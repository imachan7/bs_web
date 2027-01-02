// 効果文の「〜1つにつき」「〜の数」を数える（EffectModules.ts から切り出し。使う側は従来どおり EffectModules から import できる）
import { grandwalkerCoreTotal, matchingGrandwalkers, referencedNexuses } from "../../../shared/rules/grandwalker"
import { countAllFieldCards } from "../../../shared/rules/allFieldCards"
import { countOwnFieldByName } from "../../../shared/rules/fieldNameCount"
import { isSagaBrave } from "../../../shared/rules/sagaBrave"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { noteCoverage } from "../../../shared/coverage"
import { chimeiBase, chimeiBonus } from "./keywords/chimei"
import type { CardInstance, CardType, Color, EffectCounter, GameState, PlayerId, ResolvedTargetFilter } from "../type"
import { imajinPartnerHost, battlers, combatants, countedSpirits, fieldCandidates, findCombatantAny, isAttacking, isMagicCard } from "../../../shared/rules"
import { currentLevel, findInstanceAnywhere, getCard, findBattler, opponentOf } from "./GameState"
import { countOf } from "./count"
import { matchesPick } from "./actions/revealAction"
import { countZoneCards } from "./zoneCardCount"
import { countSymbols, handPlusTegamotoSizeOf, ownCardsWithColorCount, ownFieldSymbolUnits, tegamotoSizeOf } from "../../../shared/rules/symbols"
import { tegamotoImmuneFor } from "../../../shared/rules/tegamotoImmunity"
import { countOpponentNexuses, countOwnColorPairs, countSelfBraves } from "../../../shared/rules/bp"
import { countAuraCounter, countNexusesWeighted, countOwnBraves, countSpiritsWeighted, effectActiveAtLevel, effectiveBp, instanceSymbolCount, instBaseCost, instColors, instHasColor, cardNameContains, matchesTarget, instMatchesCostFilter, spiritHasFamily, spiritHasKeywordOrLabel, instIsCombined, fieldColorCount, ownSymbolColorCount, ownSpiritSymbolColorCount, ownDistinctTeamSpiritCount } from "../../../shared/rules"
import { lastCoresCount, lastDestroyedCountOf, lastDestroyedLevelOf, lastDestroyedSymbolsOf, lastGrandwalkerCoresOf, lastPlacedCoresByInstanceOf, lastPlacedCoresOf, lastSummonedOf, lastDrawnCount, lastEmptiedSpiritsOf, lastVanishedOf, lastLeftCostOf, lastMovedCount, lastMovedOf, lastNexusCostOf, lastTargetsOf } from "./record"
import { countExhaustedEnemies, findSpiritAny } from "./EffectModules"

// selfBuff / timedEffect の bp / voidCoreToSelf / draw / coreGain 共通のカウンタ集計。数える側の基準：
// readyEnemies / exhaustedEnemies / opponentHand は相手（opponentOf(owner)）、ownReserve / ownNexuses / ownExhausted / ownOtherSpirits / { ownFamily } / { ownNameIncludes } は自分（owner）のフィールド、
// allNexuses は両者、selfCoresAtDestruction は self（破壊時点のコア数を destroySpirit が記録済み）、lastBattleDestroyedCores は state 直下の記録値
export function countEffectCounter(
    state: GameState,
    owner: PlayerId,
    opp: PlayerId,
    self: CardInstance | null,
    counter: EffectCounter,
    // 数えている効果の発生源の種別（ActionHandler の ctx.srcType をそのまま渡す）。
    // 「自分のスピリット/マジックの効果で数えるとき」のような限定（シーサーズ／スリーカード）の判定に使う
    sourceType?: CardType,
    // 発動したバーストの解決中だけ自分のライフをこの値として扱う（BS34-006-1）
    treatOwnLifeAs?: number,
): number {
    if (counter === "ownCount") return countOf(state, owner)
    if (counter === "ownAttacksThisTurn") return state.turnPlayer === owner ? state.attacksThisTurn : 0
    if (counter === "readyEnemies") {
        return countSpiritsWeighted(state, owner, opp, (s) => !s.isRested, sourceType)
    }
    if (counter === "exhaustedEnemies") return countExhaustedEnemies(state, owner, opp, sourceType)
    if (counter === "opponentHand") return state.players[opp].hand.length
    if (counter === "ownHandPlusTegamoto") return handPlusTegamotoSizeOf(state.players[owner])
    if (counter === "opponentHandPlusTegamoto") return state.players[opp].hand.length + (tegamotoImmuneFor(state, opp, owner, { kind: "count" }) ? 0 : tegamotoSizeOf(state.players[opp]))
    if (counter === "opponentTegamoto") return tegamotoImmuneFor(state, opp, owner, { kind: "count" }) ? 0 : tegamotoSizeOf(state.players[opp])
    if (counter === "ownTegamotoFaceDown") return state.players[owner].tegamotoFaceDown.length
    if (counter === "ownHand") return state.players[owner].hand.length
    if (counter === "ownDeck") return state.players[owner].deck.length
    if (counter === "ownSetBursts") return state.players[owner].burstSet ? 1 : 0
    if (counter === "topKourinOriginCost") return self?.kourinOrigins?.[0] ? getCard(self.kourinOrigins[0]).cost : 0
    if (counter === "ownSpiritsCostTotal") return combatants(state.players[owner]).reduce((n, s) => n + getCard(s.cardId).cost, 0)
    if (counter === "lastDestroyedChimei") return lastMovedOf(state).filter((id) => chimeiBase(id) > 0).reduce((n, id) => n + chimeiBase(id) + chimeiBonus(state, owner), 0)
    if (counter === "ownOtherSpirits") {
        return countSpiritsWeighted(state, owner, owner, (s) => s.instanceId !== self?.instanceId, sourceType)
    }
    if (counter === "ownReserve") return state.players[owner].reserve
    if (counter === "keishoExcludedCount") return state.keishoExcludedCardIds?.length ?? 0
    if (counter === "selfBp") return self ? effectiveBp(state, owner, self) : 0
    if (counter === "imajinPartnerBp") {
        if (!self) return 0
        const partner = imajinPartnerHost(state.players[owner], self)
        return partner ? effectiveBp(state, owner, partner) : 0
    }
    if (typeof counter === "object" && "keishoExcludedFamily" in counter) {
        return (state.keishoExcludedCardIds ?? []).filter((id) => getCard(id).family.some((f) => counter.keishoExcludedFamily.includes(f))).length
    }
    if (counter === "opponentUnderCardsTotal") return combatants(state.players[opp]).reduce((n, s) => n + (s.underCards?.length ?? 0), 0)
    if (counter === "opponentReserve") return state.players[opp].reserve
    if (counter === "ownLife") {
        const as = treatOwnLifeAs ?? (self === null && state.currentEffectSource?.burst === true && state.currentEffectSource.pid === owner ? state.currentEffectSource.treatOwnLifeAs : undefined)
        return as ?? state.players[owner].life
    }
    if (counter === "opponentLife") return state.players[opp].life
    if (counter === "opponentFieldColors") return fieldColorCount(state, opp)
    if (counter === "opponentFieldColorsWithUltimates") return fieldColorCount(state, opp, false, true)
    if (counter === "opponentFieldSpiritColors") return fieldColorCount(state, opp, true)
    if (counter === "ownMonoColorSpiritDistinctColors") {
        const monoColors = new Set<Color>()
        for (const s of countedSpirits(state.players[owner])) {
            const c = instColors(s)
            if (c.length === 1) monoColors.add(c[0]!)
        }
        return monoColors.size
    }
    if (counter === "ownFieldSpiritColors") return fieldColorCount(state, owner, true)
    if (counter === "opponentFieldSymbols") return ownFieldSymbolUnits(state.players[opp]).length
    if (counter === "ownSymbolColors") return ownSymbolColorCount(state.players[owner])
    if (counter === "ownDistinctTeamSpirits") return ownDistinctTeamSpiritCount(state, owner)
    if (typeof counter === "object" && "ownSpiritSymbolColors" in counter) {
        return ownSpiritSymbolColorCount(state, owner, counter.ownSpiritSymbolColors)
    }
    if (counter === "boundCount") return 0
    if (counter === "selfBraveCount") return countSelfBraves(state, owner, self)
    if (typeof counter === "object" && "selfBraveCount" in counter) {
        return countSelfBraves(state, owner, self, counter.selfBraveCount.nameContains)
    }
    if (counter === "ownNexuses") return countNexusesWeighted(state, owner, undefined, sourceType)
    if (counter === "ownAllFieldCards") return countAllFieldCards(state, owner)
    if (counter === "bothAllFieldCards") return countAllFieldCards(state, "p1") + countAllFieldCards(state, "p2")
    if (typeof counter === "object" && "waitingEventSubjects" in counter) {
        if (!Array.isArray(counter.waitingEventSubjects)) return 0
        if (counter.vanished === true) return counter.waitingEventSubjects.length
        return counter.waitingEventSubjects.filter((id) => isTrashWaiting(findInstanceAnywhere(state, id))).length
    }
    if (counter === "allNexuses") {
        return (
            countNexusesWeighted(state, "p1", undefined, sourceType) +
            countNexusesWeighted(state, "p2", undefined, sourceType)
        )
    }
    if (counter === "ownExhausted") {
        return countSpiritsWeighted(state, owner, owner, (s) => s.isRested, sourceType)
    }
    if (counter === "allExhausted") {
        // 両陣営の疲労スピリット数の合計
        return (
            countSpiritsWeighted(state, owner, owner, (s) => s.isRested, sourceType) +
            countExhaustedEnemies(state, owner, opp, sourceType)
        )
    }
    if (counter === "selfCoresAtDestruction") return self?.coresAtDestruction ?? 0
    if (counter === "lastBattleDestroyedCores") return state.lastBattleDestroyedCores
    if (counter === "lastBattleDestroyedBp") return state.lastBattleDestroyedBp
    if (counter === "lastBattleDestroyedCost") return state.lastBattleDestroyedCost
    // 26系【地鳴】の減算: このバトルでブロックした相手のスピリットカードのうち、バトル終了時点で
    // 防御側のトラッシュにあったカードのコスト合計（ブロックされていなければ0）
    if (counter === "lastBattleBlockerTrashCost") return state.lastBattleBlockerTrashCost
    if (counter === "destroyedThisBattle") return state.battle?.destroyedBattlersBy?.[owner] ?? 0
    // 減算算術の被減数になる定数（【地鳴：N】のN）
    if (typeof counter === "object" && "const" in counter) return counter.const
    // selfBofuCount：self の【暴風】静的 keyword の指定数のみ（ボーナス・ブレイヴ合流は見ない）。bofuCountFor（実効指定数）とは別軸
    if (counter === "selfBofuCount") {
        if (!self) return 0
        const level = currentLevel(self).level
        const entry = getCard(self.cardId).effects.find(
            (e) => e.kind === "keyword" && e.keyword === "bofu" && effectActiveAtLevel(e.levels, level),
        )
        const bofuCount = entry && entry.kind === "keyword" ? (entry.count ?? 1) : 0
        if (entry && bofuCount > 0) noteCoverage(entry, "keyword")
        return bofuCount
    }
    if (counter === "ownTrashCores") return state.players[owner].trashCores
    if (counter === "opponentTrashCores") return state.players[opp].trashCores
    if (counter === "opponentTrashCards") return state.players[opp].trashCards.length
    if (counter === "selfSymbols") {
        if (!self) return 0
        // 合体中のブレイヴが発生源のときは、**合体スピリット全体**のシンボル数を数える（合体中は1体として扱う。2026-09-02 ユーザー確認）。
        // ホスト側が発生源のときは instanceSymbolCount がブレイヴぶんを含んでいるので変わらない
        if (self.braveCombined) {
            for (const p of ["p1", "p2"] as const) {
                const host = combatants(state.players[p]).find((sp) =>
                    (sp.braveRefs ?? []).some((r) => r.instanceId === self.instanceId),
                )
                if (host) return instanceSymbolCount(host)
            }
        }
        return instanceSymbolCount(self)
    }
    if (counter === "selfLevel") return self ? currentLevel(self).level : 0
    // 合体中のブレイヴが self のときは合体スピリット（ホスト）のコストを数える（合体スピリットは1体）
    if (counter === "selfCost") {
        if (!self) return 0
        if (self.braveCombined) {
            for (const p of ["p1", "p2"] as const) {
                const host = combatants(state.players[p]).find((sp) =>
                    (sp.braveRefs ?? []).some((r) => r.instanceId === self.instanceId),
                )
                if (host) return instBaseCost(host)
            }
        }
        return instBaseCost(self)
    }
    if (counter === "burstEventCost") return state.burstEventCost ?? 0
    if (counter === "burstEventCount") return 0 // 適用の直前に count へ書き換え済み（withBurstEventCount）。ここへ来るのは宣言に枚数が載らなかった経路だけ
    if (counter === "fieldEventCount") return 0 // 適用の直前に count へ書き換え済み（withFieldEventCount）。ここへ来るのは出来事の外で書かれた経路だけ
    if (counter === "burstEventCostTotal") return 0 // 適用の直前に count へ書き換え済み（withBurstDestroyed）。ここへ来るのは members が載らなかった経路だけ
    if (counter === "eventSubjectCost") return 0 // 適用の直前に count へ書き換え済み（withEventSubjectCost）
    if (counter === "openedCostTotal") return 0 // 適用の直前に count へ書き換え済み（withOpenedCostTotal）。ここへ来るのは出来事の外で書かれた経路だけ
    if (counter === "lifeReducedThisEvent") return 0 // 適用の直前に count へ書き換え済み（withLifeReducedCount）。ここへ来るのは eventInfo に減少数が載らなかった経路だけ
    if (counter === "coresGainedThisEvent") return 0 // 適用の直前に count へ書き換え済み（withCoresGainedCount）。ここへ来るのは増加数が載らなかった経路だけ
    if (counter === "blockerCost") {
        const b = state.battle?.blockerInstanceId
        const f = b ? findCombatantAny(state, b) : undefined
        return f ? instBaseCost(f.inst) : 0
    }
    if (counter === "attackerCost") {
        const a = state.battle?.attackerInstanceId
        const f = a ? findSpiritAny(state, a) : undefined
        return f ? instBaseCost(f.inst) : 0
    }
    if (counter === "lastMoved") return lastMovedCount(state)
    if (typeof counter === "object" && "lastMoved" in counter) {
        return lastMovedOf(state).filter((id) => matchesPick(id, counter.lastMoved, lastLeftCostOf(state, id))).length
    }
    if (counter === "lastSummonedCount") return lastSummonedOf(state).length
    if (counter === "lastDestroyedCount") return lastDestroyedCountOf(state)
    if (counter === "lastDestroyedSymbols") return lastDestroyedSymbolsOf(state)
    if (counter === "lastDestroyedLevel") return lastDestroyedLevelOf(state)
    if (counter === "lastTargetCount") return lastTargetsOf(state).length
    if (counter === "lastCores") return lastCoresCount(state)
    if (counter === "lastPlacedCores") return lastPlacedCoresOf(state)
    if (typeof counter === "object" && "lastPlacedCores" in counter) {
        const byInst = lastPlacedCoresByInstanceOf(state)
        let total = 0
        for (const [id, n] of Object.entries(byInst)) {
            if (n <= 0) continue
            const found = findCombatantAny(state, id)
            if (found && matchesTarget(state, found.pid, found.inst, counter.lastPlacedCores, self?.instanceId)) {
                total += n
            }
        }
        return total
    }
    if (counter === "lastGrandwalkerCores") return lastGrandwalkerCoresOf(state)
    if (typeof counter === "object" && "grandwalkers" in counter) {
        const found = matchingGrandwalkers(state, owner, counter.grandwalkers)
        return counter.distinctByName ? new Set(found.map((m) => getCard(m.inst.cardId).name)).size : found.length
    }
    if (typeof counter === "object" && "grandwalkerCores" in counter) return grandwalkerCoreTotal(state, owner, counter.grandwalkerCores)
    if (counter === "lastEmptiedSpirits") return lastEmptiedSpiritsOf(state)
    if (counter === "lastDrawn") return lastDrawnCount(state)
    if (counter === "lastNexusCost") return lastNexusCostOf(state)
    if (counter === "lastBp") {
        return lastTargetsOf(state).reduce((n, id) => {
            const f = findSpiritAny(state, id)
            return n + (f ? effectiveBp(state, f.pid, f.inst) : 0)
        }, 0)
    }
    if (counter === "bothNexusColors") return new Set([...referencedNexuses(state.players.p1), ...referencedNexuses(state.players.p2)].flatMap(instColors)).size
    // 場から離れたカードは離れたときのコスト（増減込み。2026-10-08 ユーザー確認）
    if (counter === "lastCost") return lastMovedOf(state).reduce((n, id) => n + (lastLeftCostOf(state, id) ?? getCard(id).cost), 0)
    // F24（BS31-113）：種別で絞った lastCost。スピリット状態のブレイヴはスピリット、ネクサス・マジックはどちらにも入らない
    if (typeof counter === "object" && "lastCost" in counter) {
        return lastMovedOf(state).reduce((n, id) => {
            const t = getCard(id).type
            const kind = t === "ultimate" ? "ultimate" : t === "spirit" || t === "brave" ? "spirit" : undefined
            return kind !== undefined && counter.lastCost.kinds.includes(kind) ? n + (lastLeftCostOf(state, id) ?? getCard(id).cost) : n
        }, 0)
    }
    if (typeof counter === "object" && "div" in counter) {
        const [a, d] = counter.div
        return Math.floor(countEffectCounter(state, owner, opp, self, a, sourceType, treatOwnLifeAs) / d)
    }
    if (typeof counter === "object" && "plus" in counter) {
        const [a, n] = counter.plus
        return countEffectCounter(state, owner, opp, self, a, sourceType, treatOwnLifeAs) + (typeof n === "number" ? n : countEffectCounter(state, owner, opp, self, n, sourceType, treatOwnLifeAs))
    }
    if (typeof counter === "object" && "minus" in counter) {
        const [a, b] = counter.minus
        return Math.max(0, countEffectCounter(state, owner, opp, self, a, sourceType, treatOwnLifeAs) - countEffectCounter(state, owner, opp, self, b, sourceType, treatOwnLifeAs))
    }
    if (counter === "ownReserveBattlerCores") {
        const p = state.players[owner]
        return p.reserve + combatants(p).reduce((n, i) => n + i.cores, 0)
    }
    if (counter === "ownCoresTotal" || counter === "opponentCoresTotal") {
        const p = state.players[counter === "ownCoresTotal" ? owner : opp]
        const onField = [...combatants(p), ...p.field.nexuses, ...p.field.combinedBraves].reduce((n, i) => n + i.cores, 0)
        return onField + p.reserve + p.trashCores
    }
    if (counter === "ownFieldCores") {
        const p = state.players[owner]
        return [...combatants(p), ...p.field.nexuses, ...p.field.combinedBraves].reduce((n, i) => n + i.cores, 0)
    }
    if (counter === "selfCores") return self?.cores ?? 0
    // targetSymbols：対象を選んだ後に logic/counted.ts が数えるため、このカウンタが直接ここに来ることは無い（フォールスルー防止のプレースホルダ）
    if (counter === "targetSymbols") return 0
    // targetSameFamilyOwn も同様（logic/counted.ts が対象を選んだ後に数える）
    if (counter === "targetSameFamilyOwn" || counter === "targetBofuCount") return 0
    if (counter === "uTriggerHits") throw new Error("uTriggerHits は uTrigger の外では使えない")
    if (counter === "uTriggerHitCardCost") throw new Error("uTriggerHitCardCost は uTrigger の外では使えない")
    if (counter === "uTriggerAttackerCost") throw new Error("uTriggerAttackerCost は uTrigger の外では使えない")
    if (counter === "restedEnemyNexuses") {
        return countNexusesWeighted(state, opp, (n) => n.isRested, sourceType)
    }
    if (counter === "ownRestedNexuses") {
        return countNexusesWeighted(state, owner, (n) => n.isRested, sourceType)
    }
    // 直前の【粉砕】で破棄した総枚数／うちスピリットカードの枚数（resolveFunsai が記録）
    if (counter === "lastFunsaiTotal") return state.lastFunsai?.total ?? 0
    if (counter === "lastFunsaiSpirits") return state.lastFunsai?.spirits ?? 0
    if (counter === "lastMilledMagic") return state.lastDeckMill?.cardIds.filter((id) => isMagicCard(getCard(id), "trash", state, owner)).length ?? 0
    if (counter === "lastMilledCost") return state.lastDeckMill?.cardIds.reduce((sum, id) => sum + getCard(id).cost, 0) ?? 0
    // F7（BS31-019-2）：直前の破棄のうち pick に合う枚数。破棄が0枚のときは空の記録で上書き
    // されている（millDeck）ので、前の破棄を数えない
    if (typeof counter === "object" && "lastMilled" in counter) {
        return state.lastDeckMill?.cardIds.filter((id) => matchesPick(id, counter.lastMilled)).length ?? 0
    }
    if (typeof counter === "object" && "revealed" in counter) {
        return state.revealedCards?.cardIds.filter((id) => matchesPick(id, counter.revealed)).length ?? 0
    }
    if (counter === "ownCombinedSpirits") {
        return countedSpirits(state.players[owner]).filter((s) => instIsCombined(s)).length
    }
    if (counter === "ownCombinedBraves") {
        // 効果文は「合体スピリットのブレイヴ」（P047）。合体アルティメットのブレイヴは入らない（B13）
        return countedSpirits(state.players[owner]).reduce((n, s) => n + (s.braveRefs?.length ?? 0), 0)
    }
    if (counter === "ownBraveSpirits") {
        return state.players[owner].field.spirits.filter((s) => getCard(s.cardId).type === "brave").length
    }
    // { ownBraves }：スピリット状態のブレイヴ＋合体中のブレイヴすべて（合体先がスピリット・アルティメット・創界神ネクサスすべて数える）。
    // 共有の countOwnBraves に1本化（WSB-1）
    if (typeof counter === "object" && "ownBraves" in counter) {
        return countOwnBraves(state, owner, counter.ownBraves)
    }
    // battlingOpponentCombinedSymbols：self が参加しているバトルの相手側が合体スピリットのときだけそのシンボル数
    if (counter === "battlingOpponentCombinedSymbols") {
        if (!state.battle || !self || state.battle.coAttackerInstanceIds?.includes(self.instanceId)) return 0
        const otherId =
            state.battle.attackerInstanceId === self.instanceId
                ? state.battle.blockerInstanceId
                : state.battle.attackerInstanceId
        if (!otherId) return 0
        const otherInst = findBattler(state.players[opp], otherId)
        if (!otherInst || !instIsCombined(otherInst)) return 0
        return instanceSymbolCount(otherInst)
    }
    // battlingOpponentSymbols：battlingOpponentCombinedSymbols の合体限定を外した版
    if (counter === "battlingOpponentSymbols") {
        if (!state.battle || !self || state.battle.coAttackerInstanceIds?.includes(self.instanceId)) return 0
        const otherId =
            state.battle.attackerInstanceId === self.instanceId
                ? state.battle.blockerInstanceId
                : state.battle.attackerInstanceId
        if (!otherId) return 0
        const otherInst = findBattler(state.players[opp], otherId)
        return otherInst ? instanceSymbolCount(otherInst) : 0
    }
    if ("ownKeyword" in counter) {
        const keywords = Array.isArray(counter.ownKeyword) ? counter.ownKeyword : [counter.ownKeyword]
        return countSpiritsWeighted(
            state,
            owner,
            owner,
            (s) => keywords.some((k) => spiritHasKeywordOrLabel(state, owner, s, k)),
            sourceType,
        )
    }
    if ("opponentSpirits" in counter) {
        const filter = counter.opponentSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(state, owner, opp, (s) => matchesTarget(state, opp, s, filter), sourceType, filter)
    }
    if ("opponentHandCards" in counter || "opponentTrashCards" in counter || "ownTrashCards" in counter || "ownTrashDistinctNames" in counter || "ownTegamotoCards" in counter || "opponentTegamotoCards" in counter || "selfKourinOrigins" in counter || "allFieldKourinOrigins" in counter || "ownFieldMagics" in counter) {
        return countZoneCards(state, owner, opp, self, counter)
    }
    // { ownCardsWithColor }：自分のフィールド・トラッシュ等の、指定色を1色でも含むカードの枚数（G50-32・BS50-X01。Q7985）
    if ("ownCardsWithColor" in counter) {
        return ownCardsWithColorCount(state, owner, counter.ownCardsWithColor)
    }
    if ("ownFieldName" in counter) {
        return countOwnFieldByName(state, owner, counter.ownFieldName)
    }
    if ("ownFieldCards" in counter) {
        const filter = counter.ownFieldCards as unknown as ResolvedTargetFilter
        const f = state.players[owner].field
        return [...f.spirits, ...referencedNexuses(state.players[owner])].filter((x) => matchesTarget(state, owner, x, filter, self?.instanceId)).length
    }
    if ("ownFieldCostTotal" in counter) {
        const filter = counter.ownFieldCostTotal as unknown as ResolvedTargetFilter
        return fieldCandidates(state.players[owner], filter)
            .filter((s) => matchesTarget(state, owner, s, filter, self?.instanceId))
            .reduce((n, s) => n + instBaseCost(s), 0)
    }
    if ("lastVanished" in counter) {
        const { hadSoulCore, ...rest } = counter.lastVanished
        const filter = rest as unknown as ResolvedTargetFilter
        return lastVanishedOf(state).filter((id) => {
            const f = findSpiritAny(state, id)
            if (!f) return false
            if (hadSoulCore !== undefined) {
                const had = f.inst.waiting?.kind === "vanish" && f.inst.waiting.soulCoreAtLeave === true
                if (had !== hadSoulCore) return false
            }
            return matchesTarget(state, f.pid, f.inst, filter, self?.instanceId)
        }).length
    }
    if ("ownSpirits" in counter) {
        const filter = counter.ownSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(state, owner, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), sourceType, filter)
    }
    if ("ownNexuses" in counter) {
        const filter = counter.ownNexuses as unknown as ResolvedTargetFilter
        return countNexusesWeighted(state, owner, (n) => matchesTarget(state, owner, n, filter, self?.instanceId), sourceType)
    }
    if ("opponentNexuses" in counter) {
        return countOpponentNexuses(state, owner, counter.opponentNexuses, self?.instanceId, sourceType)
    }
    if ("distinctNameSpirits" in counter) {
        const filter = counter.distinctNameSpirits as unknown as ResolvedTargetFilter
        const names = new Set<string>()
        for (const p of ["p1", "p2"] as const) {
            for (const s of fieldCandidates(state.players[p], filter)) {
                if (!matchesTarget(state, p, s, filter, self?.instanceId)) continue
                names.add(getCard(s.cardId).name)
            }
        }
        return names.size
    }
    if ("ownDistinctNameSpirits" in counter) {
        const filter = counter.ownDistinctNameSpirits as unknown as ResolvedTargetFilter
        const names = new Set<string>()
        for (const s of fieldCandidates(state.players[owner], filter)) {
            if (!matchesTarget(state, owner, s, filter, self?.instanceId)) continue
            names.add(getCard(s.cardId).name)
        }
        return names.size
    }
    if ("ownNameIncludes" in counter) {
        return countSpiritsWeighted(
            state,
            owner,
            owner,
            (s) => cardNameContains(s, counter.ownNameIncludes),
            sourceType,
        )
    }
    // { anyNameIncludes: string }：ownNameIncludes の両陣営版
    if ("anyNameIncludes" in counter) {
        return (
            countSpiritsWeighted(state, owner, "p1", (s) => cardNameContains(s, counter.anyNameIncludes), sourceType) +
            countSpiritsWeighted(state, owner, "p2", (s) => cardNameContains(s, counter.anyNameIncludes), sourceType)
        )
    }
    if ("ownColor" in counter) {
        return countSpiritsWeighted(state, owner, owner, (s) => instHasColor(s, counter.ownColor), sourceType)
    }
    if ("ownColorPairs" in counter) {
        return countOwnColorPairs(state, owner, counter.ownColorPairs[0], counter.ownColorPairs[1], sourceType)
    }
    // { enemyCost: {max,min} }：道化師クランの付与コストも見る（instMatchesCostFilter）
    if ("enemyCost" in counter) {
        return countSpiritsWeighted(
            state,
            owner,
            opp,
            (s) => instMatchesCostFilter(s, counter.enemyCost),
            sourceType,
        )
    }
    // timedEffect の target:"self" は置くときに束縛するので、ここへ来るのは解決時に1回だけ数える経路（countOnce など）
    if ("lastTargetBp" in counter) return countEffectCounter(state, owner, opp, self, "lastBp", sourceType)
    if ("ownAttackerBp" in counter) {
        if (!state.battle) return 0
        const filter = counter.ownAttackerBp as unknown as ResolvedTargetFilter
        const atks = fieldCandidates(state.players[owner], filter).filter((s) => isAttacking(state, s.instanceId) && matchesTarget(state, owner, s, filter, self?.instanceId))
        return atks.length === 0 ? 0 : Math.max(...atks.map((atk) => effectiveBp(state, owner, atk)))
    }
    if ("bpOfInstance" in counter) return countAuraCounter(state, owner, counter)
    if ("kidoBurstRemovedOpponentSpirits" in counter) {
        const id = counter.kidoBurstRemovedOpponentSpirits
        return typeof id === "string" ? (state.kidoBurstRemovedCounts?.[id] ?? 0) : 0
    }
    if ("ownNexusColor" in counter) {
        return countNexusesWeighted(state, owner, (n) => instHasColor(n, counter.ownNexusColor), sourceType)
    }
    // { ownNexusNameIncludes }：同名重複もそのまま数える
    if ("ownNexusNameIncludes" in counter) {
        return countNexusesWeighted(state, owner, (n) => cardNameContains(n, counter.ownNexusNameIncludes), sourceType)
    }
    // { ownColorSymbols: Color }：**ネクサスのシンボルも数える**（2026-08-20 修正。以前は field.spirits だけを見ていて取りこぼしていた）。
    // 軽減計算と同じ countSymbols に寄せることで、symbolFix によるシンボル固定・バウンス待機の除外・付与色（colorAs / tempColors）の扱いも揃う
    if ("ownColorSymbols" in counter) {
        return countSymbols(state.players[owner], [counter.ownColorSymbols])
    }
    // { ownFamily }：familyGrant による付与も含む。配列＝いずれかの系統でOR
    // （onDestroy等で発火する場合、selfはこの時点ですでにフィールドから除去済みのため含まれない）
    const wantedFamilies = Array.isArray(counter.ownFamily) ? counter.ownFamily : [counter.ownFamily]
    return countedSpirits(state.players[owner]).filter((s) =>
        wantedFamilies.some((f) => spiritHasFamily(state, owner, s, f)),
    ).length
}
