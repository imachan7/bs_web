// 常時BP修正（オーラ）と実効BP、数を数えるときの重み（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { grandwalkerCoreTotal, matchingGrandwalkers, referencedNexuses } from "./grandwalker"
import { boardCountOf } from "./count"
import { countOwnFieldByName } from "./fieldNameCount"
import { hasArmorNamedEffect } from "./armor"
import { continuousEffectReaches } from "./resistance"
import { reductionColorCount } from "./symbols"
import { battlers, hostsOf, selfHostOf } from "./level"
import { attackingIds, isAttacking } from "./battleSides"
import { combatants, countedSpirits, isTenshin, tenshinBattlers } from "./tenshin"
import { uTriggerHittingNow } from "./uTrigger"
import { noteCoverage } from "../coverage"
import { unknownCondition } from "../unknownCondition"

import type {
    AuraCondition,
    AuraCounter,
    AuraDef,
    CardInstance,
    CardPick,
    CardType,
    Color,
    FamilyFilter,
    PlayerId,
    ResolvedTargetFilter,
    TargetFilter,
    WhileCombined,
} from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { tegamotoFaceDownCountOf } from "../board"
import { card } from "../cardDb"
import { bofuCountFor, matchesFamilyFilter, spiritHasFamily, spiritHasKeywordOrLabel, targetArmorColorCount } from "./keywordState"
import { combinedGateOk, continuousNegatedFor, entryActive, whileEntryHolds } from "./effectStop"
import { braveBothSlotsMet } from "./imajin"
import { firesAs, headingRewritesOn } from "./effectHeading"
import { triggerStopped } from "./triggerSuppression"
import { grantReaches } from "./lend"
import { bravesOf, braveBpBonus, instColors, currentLevel, effectActiveAtLevel, effectSources, effectSourcesWithTrash, instAllCosts, instFamilies, instHasColor, instHasCost, instIsCombined, instIsVanilla, instKind, instTeams, isOnlyColor, isSpiritOnField, isVirtualSource, opponentFieldColorCount, ownAllBattlersHaveFamily, ownAllHaveFamily, ownAllNexusesHaveFamily, ownAllHaveTeam, ownAllSpiritsHaveFamily, ownDistinctTeamSpiritCount, ownFamilyNameKindsAtLeast, ownFieldOnlyColor, ownTeamAtLeast, battlerOwnerOf, spiritCountWeight } from "./level"
import { isSagaBrave } from "./sagaBrave"
import { countSymbols, handPlusTegamotoSizeOf, tegamotoSizeOf, handSizeOf, instanceSymbolCount, ownCardsOnlyColor, ownFieldOnlySymbolColor, ownSymbolColorCount } from "./symbols"
import { rokutenSymbolColorCount } from "./rokuten"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { cardNameContains, cardNameIs, countedCandidates, fieldCandidates, instMatchesCostFilter, isCombinedWithSymbollessBrave, matchesTarget } from "./targetFilter"
import { countTegamotoCards, countTrashCards, matchesPick } from "./cardPick"
import { countNexusesWeighted } from "./nexusCount"

// ---- 常時BP修正（オーラ）と実効BP ----

// オーラのカウンタを、発生源の持ち主（sourcePid）基準で数える。
// "targetArmorColors" のみ対象（targetInst）基準（発生源ではない）のため、呼び出し側から渡す
// ownerPid のフィールドで predicate に合うスピリットを、上記の重みつきで数える。
// **効果が「スピリットの数を数える」箇所はすべてこれを通すこと**（素の .filter().length を使わない）。
// ゲームのルールとしての数え上げ（フィールドに置けるスピリット数の上限など）は対象外なので従来どおり
export function countSpiritsWeighted(
    board: Board,
    countingPid: PlayerId,
    ownerPid: PlayerId,
    predicate: (inst: CardInstance) => boolean = () => true,
    countingSourceType?: CardType,
    filter?: { kinds?: ("spirit" | "ultimate")[] },
): number {
    let total = 0
    for (const s of countedCandidates(board.players[ownerPid], filter)) {
        if (!predicate(s)) continue
        total += spiritCountWeight(board, countingPid, ownerPid, s, countingSourceType)
    }
    return total
}

// 自分のブレイヴすべてを数える（スピリット状態＋合体中。合体先がスピリット・アルティメット・創界神ネクサスのいずれも数える）。
// サーバー（EffectCounter）と共有判定（AuraCounter）の両方から呼ぶ1か所（WSB-1）
export function countOwnBraves(
    board: Board,
    pid: PlayerId,
    spec: { symbolCount?: number; family?: FamilyFilter; color?: Color; onlyColor?: Color; sagaOnly?: true; nameContains?: string },
): number {
    const player = board.players[pid]
    const braves = [
        ...player.field.spirits.filter((s) => card(s.cardId).type === "brave"),
        ...player.field.combinedBraves,
    ]
    return braves.filter(
        (b) =>
            (spec.symbolCount === undefined || instanceSymbolCount(b) === spec.symbolCount) &&
            (spec.family === undefined || [spec.family].flat().some((f) => card(b.cardId).family.includes(f))) &&
            (spec.color === undefined || instColors(b).includes(spec.color)) &&
            (spec.onlyColor === undefined || isOnlyColor(instColors(b), spec.onlyColor)) &&
            (spec.sagaOnly !== true || isSagaBrave(b.cardId)) &&
            (spec.nameContains === undefined || cardNameContains(b, spec.nameContains)),
    ).length
}

// 対象個体（合体中のブレイヴが発生源のときはホスト）に合体しているブレイヴの数。
// サーバー（EffectCounter）と共有判定（AuraCounter）の両方から呼ぶ1か所（F0911-16）
export function countSelfBraves(
    board: Board,
    ownerPid: PlayerId,
    targetInst: CardInstance | undefined | null,
    nameContains?: string,
): number {
    if (!targetInst) return 0
    const player = board.players[ownerPid]
    const host = selfHostOf(player, targetInst)
    const braves = bravesOf(player, host)
    if (nameContains === undefined) return braves.length
    return braves.filter((b) => cardNameContains(b, nameContains)).length
}

// F55A-20（BS55-037・Q8647）：指定2色の自スピリットの重複なし最大ペア数（多色1体は片方にのみ使用）
export function countOwnColorPairs(board: Board, ownerPid: PlayerId, colorA: Color, colorB: Color, countingSourceType?: CardType): number {
    // 「2体分として数える」スピリットも数に入るよう、ほかの体数と同じ入口で数える
    const count = (pred: (s: CardInstance) => boolean) => countSpiritsWeighted(board, ownerPid, ownerPid, pred, countingSourceType)
    const both = count((s) => instHasColor(s, colorA) && instHasColor(s, colorB))
    const aOnly = count((s) => instHasColor(s, colorA)) - both
    const bOnly = count((s) => instHasColor(s, colorB)) - both
    const base = Math.min(aOnly, bOnly)
    const rem = Math.abs(aOnly - bOnly)
    const fill = Math.min(both, rem)
    const extra = Math.floor((both - fill) / 2)
    return base + fill + extra
}

export function countAuraCounter(
    board: Board,
    sourcePid: PlayerId,
    counter: AuraCounter,
    targetInst?: CardInstance,
    countingSourceType?: CardType, // 数えている効果の発生源の種別（spiritCountWeight の限定に使う）
): number {
    if (counter === "ownCount") return boardCountOf(board, sourcePid)
    if (counter === "ownReserve") return board.players[sourcePid].reserve
    if (counter === "bothReserve") return board.players.p1.reserve + board.players.p2.reserve
    if (counter === "ownLife") return board.players[sourcePid].life
    if (counter === "opponentLife") return board.players[sourcePid === "p1" ? "p2" : "p1"].life
    if (typeof counter === "object" && "ownCountPer" in counter) return Math.floor(boardCountOf(board, sourcePid) / counter.ownCountPer)
    if (counter === "ownHand") return handSizeOf(board.players[sourcePid])
    if (counter === "opponentHand") return handSizeOf(board.players[sourcePid === "p1" ? "p2" : "p1"])
    if (counter === "ownHandPlusTegamoto") return handPlusTegamotoSizeOf(board.players[sourcePid])
    if (counter === "opponentHandPlusTegamoto") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return handSizeOf(board.players[opp]) + (tegamotoImmuneFor(board, opp, sourcePid, { kind: "count" }) ? 0 : tegamotoSizeOf(board.players[opp]))
    }
    if (counter === "opponentTegamoto") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return tegamotoImmuneFor(board, opp, sourcePid, { kind: "count" }) ? 0 : tegamotoSizeOf(board.players[opp])
    }
    if (typeof counter === "object" && "minus" in counter) {
        const [a, b] = counter.minus
        return countAuraCounter(board, sourcePid, a, targetInst, countingSourceType) - countAuraCounter(board, sourcePid, b, targetInst, countingSourceType)
    }
    if (typeof counter === "object" && "div" in counter) {
        const [a, d] = counter.div
        return Math.floor(countAuraCounter(board, sourcePid, a, targetInst, countingSourceType) / d)
    }
    if (typeof counter === "object" && "ownBraves" in counter) {
        return countOwnBraves(board, sourcePid, counter.ownBraves)
    }
    if (counter === "selfBraveCount") return countSelfBraves(board, sourcePid, targetInst)
    if (typeof counter === "object" && "selfBraveCount" in counter) {
        return countSelfBraves(board, sourcePid, targetInst, counter.selfBraveCount.nameContains)
    }
    if (counter === "ownTegamotoFaceDown") return tegamotoFaceDownCountOf(board.players[sourcePid])
    if (counter === "ownNexuses") return countNexusesWeighted(board, sourcePid, undefined, countingSourceType)
    if (counter === "allNexuses") {
        return (
            countNexusesWeighted(board, "p1", undefined, countingSourceType) +
            countNexusesWeighted(board, "p2", undefined, countingSourceType)
        )
    }
    if (counter === "ownExhausted") {
        return countSpiritsWeighted(board, sourcePid, sourcePid, (s) => s.isRested, countingSourceType)
    }
    if (counter === "opponentSpirits") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return countSpiritsWeighted(board, sourcePid, opp, () => true, countingSourceType)
    }
    if (counter === "opponentFieldColors") return opponentFieldColorCount(board, sourcePid)
    if (counter === "opponentFieldSpiritColors") return opponentFieldColorCount(board, sourcePid, true)
    if (counter === "ownSymbolColors") return ownSymbolColorCount(board.players[sourcePid])
    if (counter === "ownDistinctTeamSpirits") return ownDistinctTeamSpiritCount(board, sourcePid)
    if (counter === "exhaustedEnemies") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return countSpiritsWeighted(board, sourcePid, opp, (s) => s.isRested, countingSourceType)
    }
    if (counter === "ownRestedNexuses") return countNexusesWeighted(board, sourcePid, (n) => n.isRested, countingSourceType)
    if (counter === "targetSymbols") return targetInst ? instanceSymbolCount(targetInst) : 0
    // counted.ts の同名軸（対象を選んだ後に数える版）と同じく重み付けしない素の件数（サーバー側の既存実装に合わせる）
    if (counter === "targetSameFamilyOwn") {
        if (!targetInst) return 0
        const families = instFamilies(targetInst)
        return countedSpirits(board.players[sourcePid]).filter((s) => families.some((f) => spiritHasFamily(board, sourcePid, s, f))).length
    }
    if (counter === "targetBofuCount") return targetInst ? bofuCountFor(board, battlerOwnerOf(board, targetInst), targetInst) : 0
    if (counter === "targetArmorColors") {
        return targetInst ? targetArmorColorCount(board, targetInst) : 0
    }
    if (counter === "readyEnemies") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return countSpiritsWeighted(board, sourcePid, opp, (s) => !s.isRested, countingSourceType)
    }
    if (counter === "ownTrashCores") {
        return board.players[sourcePid].trashCores
    }
    if (counter === "opponentTrashCores") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return board.players[opp].trashCores
    }
    if (counter === "opponentReserveTrashCores") {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return board.players[opp].reserve + board.players[opp].trashCores
    }
    if (counter === "ownBraveSpirits") {
        return board.players[sourcePid].field.spirits.filter((s) => card(s.cardId).type === "brave").length
    }
    if (counter === "ownRestedUltimatesBpSum") {
        return board.players[sourcePid].field.ultimates.filter((u) => u.isRested).reduce((sum, u) => sum + effectiveBp(board, sourcePid, u), 0)
    }
    if (typeof counter === "object" && "anyFamily" in counter) {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        const hit = (pid: PlayerId) => countSpiritsWeighted(board, sourcePid, pid, (s) => matchesFamilyFilter(board, pid, s, counter.anyFamily), countingSourceType)
        return hit(sourcePid) + hit(opp)
    }
    // selfCores／battlingOpponent* は timedEffect／aura の target:"self" 経由でのみ使うため、targetInst は常に発生源自身
    if (typeof counter === "object" && "bpOfInstance" in counter) {
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const found = combatants(board.players[pid]).find((s) => s.instanceId === counter.bpOfInstance)
            if (found) return effectiveBp(board, pid, found)
        }
        return 0
    }
    if (counter === "selfCores") return targetInst?.cores ?? 0
    if (counter === "targetCores") return targetInst?.cores ?? 0
    if (counter === "battlingOpponentSymbols" || counter === "battlingOpponentCombinedSymbols") {
        if (!board.battle || !targetInst) return 0
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        const otherIds =
            board.battle.attackerInstanceId === targetInst.instanceId
                ? battleBlockerIds(board.battle)
                : [board.battle.attackerInstanceId]
        const otherInsts = combatants(board.players[opp]).filter((s) => otherIds.includes(s.instanceId))
        if (otherInsts.length === 0) return 0
        if (counter === "battlingOpponentCombinedSymbols" && !otherInsts.some((s) => instIsCombined(s))) return 0
        return otherInsts.reduce((sum, s) => sum + instanceSymbolCount(s), 0)
    }
    // **対象自身**の軽減シンボル数（カード静的な reduction の個数。SD01-038 エメラルドブースト）。
    // targetArmorColors と同じく発生源ではなく対象基準
    if (counter === "targetReductionSymbols") {
        return targetInst ? card(targetInst.cardId).reduction.length : 0
    }
    if (counter === "ownExTrashReductionSpirits") {
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => card(s.cardId).effects.some((e) => e.kind === "exTrashReduction"),
            countingSourceType,
        )
    }
    // { ownNameIncludes: string }：発生源自身を含む自分フィールドで、カード名に指定文字列を含むスピリット数
    if ("ownNameIncludes" in counter) {
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => cardNameContains(s, counter.ownNameIncludes),
            countingSourceType,
        )
    }
    // { ownCost: number }：発生源自身を含む自分フィールドの指定コストのスピリット数（BS06細剣の猫騎士ケット・シー）
    if ("ownCost" in counter) {
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => instHasCost(s, counter.ownCost),
            countingSourceType,
        )
    }
    // { ownColor: Color }：発生源自身を含む自分フィールドの指定色スピリット数（BS14-041バスター・フェンリルキャノン）
    if ("ownColor" in counter) {
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => instHasColor(s, counter.ownColor),
            countingSourceType,
        )
    }
    // { ownColorPairs: [Color, Color] }：指定2色の自スピリットの重複なし最大ペア数（多色1体は片方にのみ使用：Q8647。F55A-20・BS55-037）
    if ("ownColorPairs" in counter) {
        return countOwnColorPairs(board, sourcePid, counter.ownColorPairs[0], counter.ownColorPairs[1], countingSourceType)
    }
    // { anyNameIncludes: string }：両陣営のフィールドで、カード名に指定文字列を含むスピリット数
    if ("anyNameIncludes" in counter) {
        return (
            countSpiritsWeighted(board, sourcePid, "p1", (s) => cardNameContains(s, counter.anyNameIncludes), countingSourceType) +
            countSpiritsWeighted(board, sourcePid, "p2", (s) => cardNameContains(s, counter.anyNameIncludes), countingSourceType)
        )
    }
    // { ownNexusColor: Color }：自分フィールドの指定色ネクサス数
    if ("ownNexusColor" in counter) {
        return countNexusesWeighted(board, sourcePid, (n) => instHasColor(n, counter.ownNexusColor), countingSourceType)
    }
    // { ownKeyword: Keyword }：自分フィールドで指定キーワードを持つスピリット数
    if ("ownKeyword" in counter) {
        const keywords = Array.isArray(counter.ownKeyword) ? counter.ownKeyword : [counter.ownKeyword]
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => keywords.some((k) => spiritHasKeywordOrLabel(board, sourcePid, s, k)),
            countingSourceType,
        )
    }
    if ("ownSpiritsMatching" in counter) {
        const filter = counter.ownSpiritsMatching as unknown as ResolvedTargetFilter
        // filter.kinds に "ultimate" があればアルティメットも数える（ULTIMATE_PLAN B7。BS24-046）
        // otherThanTarget＝対象自身（target:"self" のオーラでは発生源）を数えない（ownFamily と同じ。BS30-006-3「このスピリット以外の」）
        return countSpiritsWeighted(board, sourcePid, sourcePid, (s) => !(counter.otherThanTarget && s === targetInst) && matchesTarget(board, sourcePid, s, filter), countingSourceType, filter.kinds !== undefined ? { kinds: filter.kinds } : undefined)
    }
    if ("ownSpirits" in counter) {
        const filter = counter.ownSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(board, sourcePid, sourcePid, (s) => matchesTarget(board, sourcePid, s, filter), countingSourceType, filter.kinds !== undefined ? { kinds: filter.kinds } : undefined)
    }
    if ("opponentSpirits" in counter) {
        const filter = counter.opponentSpirits as unknown as ResolvedTargetFilter
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return countSpiritsWeighted(board, sourcePid, opp, (s) => matchesTarget(board, opp, s, filter), countingSourceType, filter.kinds !== undefined ? { kinds: filter.kinds } : undefined)
    }
    if ("ownFieldMagics" in counter) {
        return countFieldMagics(board, sourcePid, counter.ownFieldMagics)
    }
    if ("ownFieldName" in counter) {
        return countOwnFieldByName(board, sourcePid, counter.ownFieldName)
    }
    if ("ownTegamotoCards" in counter) {
        return countTegamotoCards(board, sourcePid, counter.ownTegamotoCards)
    }
    if ("ownTrashCards" in counter) {
        const n = countTrashCards(board, sourcePid, counter.ownTrashCards)
        return counter.per !== undefined && counter.per > 1 ? Math.floor(n / counter.per) : n
    }
    if ("ownDistinctNameSpirits" in counter) {
        const filter = counter.ownDistinctNameSpirits as unknown as ResolvedTargetFilter
        const names = new Set<string>()
        for (const s of countedCandidates(board.players[sourcePid], filter)) {
            if (!matchesTarget(board, sourcePid, s, filter)) continue
            names.add(card(s.cardId).name)
        }
        return names.size
    }
    // { enemyCost: {max,min} }：相手フィールドのコスト条件を満たすスピリット数
    if ("enemyCost" in counter) {
        const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return countSpiritsWeighted(board, sourcePid, opp, (s) => instMatchesCostFilter(s, counter.enemyCost), countingSourceType)
    }
    // { grandwalkers: GrandwalkerPick }：条件に合う創界神ネクサスの数（EffectCounter の同名軸と同じ判定。B35-3）
    if ("grandwalkers" in counter) {
        return matchingGrandwalkers(board, sourcePid, counter.grandwalkers).length
    }
    if ("grandwalkerCores" in counter) return grandwalkerCoreTotal(board, sourcePid, counter.grandwalkerCores)
    if ("opponentNexuses" in counter) {
        return countOpponentNexuses(board, sourcePid, counter.opponentNexuses, targetInst?.instanceId, countingSourceType)
    }
    // { ownTeam: string }：発生源自身を含む自分フィールドの指定チーム（CardData.team）所属スピリット数。
    // 数え方は level.ts の ownTeamAtLeast と同じ（grantTeams で付与されたチームも数える。instTeams）
    if ("ownTeam" in counter) {
        return countSpiritsWeighted(
            board,
            sourcePid,
            sourcePid,
            (s) => instTeams(board, sourcePid, s).includes(counter.ownTeam),
            countingSourceType,
        )
    }
    // { ownFamily: FamilyFilter }：発生源自身を含む自分フィールドのスピリット数（familyGrant による付与も含む。配列＝いずれかの系統でOR）
    return countSpiritsWeighted(
        board,
        sourcePid,
        sourcePid,
        (s) => !(counter.otherThanTarget && s === targetInst) && matchesFamilyFilter(board, sourcePid, s, counter.ownFamily),
        countingSourceType,
    )
}
// 絞り込みに合う相手のネクサス（通常・創界神・創界石すべて）の数（AuraCounter・EffectCounter で共用。BS55-065）
export function countOpponentNexuses(
    board: Board,
    sourcePid: PlayerId,
    filter: TargetFilter,
    selfInstanceId?: string,
    countingSourceType?: CardType,
): number {
    const opp: PlayerId = sourcePid === "p1" ? "p2" : "p1"
    const resolved = filter as unknown as ResolvedTargetFilter
    return countNexusesWeighted(board, opp, (n) => matchesTarget(board, opp, n, resolved, selfInstanceId), countingSourceType)
}

// 自分フィールドに残っているマジック（field.magics）で pick に合う枚数（AuraCounter・EffectCounter で共用。F48-11）
export function countFieldMagics(board: Board, pid: PlayerId, pick: CardPick): number {
    return board.players[pid].field.magics.filter((m) => matchesPick(m.cardId, pick, undefined, undefined, board, pid)).length
}

// オーラの発動条件を、発生源の持ち主（sourcePid）基準で判定する
// F44-18（BS44-053 Lv3）：自分のスピリットすべての【闇奥義・地獄/天獄】の条件（ownCardsOnlyColor）を無視する
export function isYamiOugiKeyword(keyword: string | undefined): boolean {
    return keyword === "yamiOugiJigoku" || keyword === "yamiOugiTengoku"
}

export function yamiOugiConditionIgnored(board: Board, pid: PlayerId): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "globalConstraint" || e.constraint.type !== "ignoreYamiOugiCondition") continue
            if (!effectActiveAtLevel(e.levels, level)) continue
            if (e.condition && !checkAuraCondition(board, pid, e.condition, source)) continue
            noteCoverage(e, "globalConstraint")
            return true
        }
    }
    return false
}

// F46-5：自分のフィールドにカード名に nameContains を含む指定種別の個体があるか（BS46-RV001・069・RV002）
export function ownFieldNameIncludes(
    board: Board,
    ownerPid: PlayerId,
    spec: { nameContains: string; kinds: ("spirit" | "ultimate" | "brave" | "nexus")[] },
): boolean {
    const player = board.players[ownerPid]
    const list: CardInstance[] = []
    if (spec.kinds.includes("spirit")) list.push(...countedSpirits(player))
    if (spec.kinds.includes("ultimate")) list.push(...player.field.ultimates)
    if (spec.kinds.includes("brave")) {
        list.push(...player.field.spirits.filter((s) => card(s.cardId).type === "brave"), ...player.field.combinedBraves)
    }
    if (spec.kinds.includes("nexus")) list.push(...referencedNexuses(player))
    return list.some((inst) => cardNameContains(inst, spec.nameContains))
}

export function checkAuraCondition(
    board: Board,
    sourcePid: PlayerId,
    condition: AuraCondition,
    sourceInst?: CardInstance,
    countingSourceType?: CardType, // F25：条件の数え方に重みを通すときの発生源種別（sourceInst があればそちら）
    opts?: { duringIkkidachi?: true; duringBattleCompare?: true; keyword?: string | undefined; targetInst?: CardInstance | undefined }, // 一騎打／バトルのBP比べの中だけ true、keyword は【闇奥義】条件無視の判定用（呼び出し側が明示する）、targetInst はオーラ適用先個体
): boolean {
    const srcType = countingSourceType ?? (sourceInst ? card(sourceInst.cardId).type : undefined)
    const player = board.players[sourcePid]
    if (typeof condition === "object" && "ownCreationStone" in condition) {
        return player.field.creationStones.some((cs) => condition.ownCreationStone.color === "any" || instHasColor(cs, condition.ownCreationStone.color))
    }
    if (typeof condition === "object" && "anyOf" in condition) return condition.anyOf.some((c) => checkAuraCondition(board, sourcePid, c, sourceInst, countingSourceType, opts))
    if (typeof condition === "object" && "allOf" in condition) return condition.allOf.every((c) => checkAuraCondition(board, sourcePid, c, sourceInst, countingSourceType, opts))
    if (typeof condition === "object" && "duringIkkidachi" in condition) return opts?.duringIkkidachi === true
    if (typeof condition === "object" && "duringBattleCompare" in condition) return opts?.duringBattleCompare === true
    if (typeof condition === "object" && "selfInBattle" in condition) {
        const battling = sourceInst !== undefined && (isAttacking(board, sourceInst.instanceId) || battleBlockerIds(board.battle).includes(sourceInst.instanceId))
        return battling === condition.selfInBattle
    }
    if (typeof condition === "object" && "not" in condition) return !checkAuraCondition(board, sourcePid, condition.not, sourceInst, countingSourceType, opts)
    if (typeof condition === "object" && "selfNotCombined" in condition) return sourceInst !== undefined && !instIsCombined(sourceInst)
    if (typeof condition === "object" && "selfRested" in condition) return sourceInst !== undefined && sourceInst.isRested === condition.selfRested
    if (typeof condition === "object" && "otherOwnRefreshedSpirit" in condition) {
        return countedSpirits(player).some((s) => !s.isRested && s.instanceId !== opts?.targetInst?.instanceId && (instKind(s) === "spirit" || isTenshin(s)))
    }
    if (typeof condition === "object" && "selfBpAtMost" in condition) return sourceInst !== undefined && effectiveBp(board, sourcePid, sourceInst) <= condition.selfBpAtMost
    if (typeof condition === "object" && "selfBpAtLeast" in condition) return sourceInst !== undefined && effectiveBp(board, sourcePid, sourceInst) >= condition.selfBpAtLeast
    if (condition === "ownReserveNotEmpty") return player.reserve >= 1
    if (typeof condition === "object" && "selfHasSoulCore" in condition) return selfHasSoulCore(board, sourceInst)
    if (typeof condition === "object" && "soulCoreIn" in condition) return soulCoreInZone(board, sourcePid, condition.soulCoreIn)
    if (typeof condition === "object" && "braveBothSlots" in condition) return braveBothSlotsMet(board, sourcePid, sourceInst, condition.braveBothSlots)
    if (typeof condition === "object" && "combinedWithSymbollessBrave" in condition) return sourceInst !== undefined && isCombinedWithSymbollessBrave(board, sourcePid, sourceInst)
    if (typeof condition === "object" && "selfMatches" in condition) {
        if (sourceInst === undefined) return false
        const hosts = hostsOf(player, sourceInst)
        const targets = hosts.length > 0 ? hosts : [sourceInst]
        return targets.some((t) => matchesTarget(board, sourcePid, t, condition.selfMatches))
    }
    if (typeof condition === "object" && "firstBattleOfTurn" in condition) return board.attacksThisTurn === 1
    if (typeof condition === "object" && "ownAttacksAtLeast" in condition) return board.turnPlayer === sourcePid && board.attacksThisTurn >= condition.ownAttacksAtLeast
    if (condition === "opponentAttackerRefreshed") {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return combatants(board.players[oppPid]).some((s) => isAttacking(board, s.instanceId) && !s.isRested)
    }
    if (typeof condition === "object" && "ownAttackerMatches" in condition) {
        if (!board.battle) return false
        const filter = condition.ownAttackerMatches as unknown as ResolvedTargetFilter
        const pool = countedCandidates(player, filter)
        return pool.some((s) => isAttacking(board, s.instanceId) && matchesTarget(board, sourcePid, s, filter, sourceInst?.instanceId))
    }
    if (typeof condition === "object" && "ownInBattleMatches" in condition) {
        const battle = board.battle
        if (!battle) return false
        const filter = condition.ownInBattleMatches as unknown as ResolvedTargetFilter
        const ids = [...attackingIds(board), ...(battle.blockerInstanceId !== null ? [battle.blockerInstanceId] : [])]
        if (ids.length === 0) return false
        const pool = countedCandidates(player, filter)
        return pool.some((s) => ids.includes(s.instanceId) && matchesTarget(board, sourcePid, s, filter, sourceInst?.instanceId))
    }
    // "hasOwnBurstSet"：自分がバーストエリアにカードをセットしている間（docs/design/BURST.md）。
    // 文字列リテラル判定は "in" 演算子より前に置く（プリミティブに in を使うと例外になる）
    if (condition === "hasOwnBurstSet") return player.burstSet
    if ("ownTrashAllColor" in condition) {
        return player.trashCards.length > 0 && player.trashCards.every((cardId) => card(cardId).colors.includes(condition.ownTrashAllColor))
    }
    // { ownTrashOnlyColor: Color }：自分のトラッシュにあるカードがこの色だけの間（トラッシュ0枚は空虚な真で成立。BS14-003スカートゥース）
    if ("ownTrashOnlyColor" in condition) {
        return player.trashCards.every((cardId) => card(cardId).colors.includes(condition.ownTrashOnlyColor))
    }
    // BS15共通器：持ち主から見た相手フィールドの色の種類数がこれ以上
    if ("opponentFieldColorsAtLeast" in condition) {
        return opponentFieldColorCount(board, sourcePid, condition.spiritsOnly === true) >= condition.opponentFieldColorsAtLeast
    }
    // BS15共通器：自分フィールドが指定色1色だけの間
    if ("ownFieldOnlyColor" in condition) {
        return ownFieldOnlyColor(board, sourcePid, condition.ownFieldOnlyColor, condition.spiritsOnly === true)
    }
    if ("ownFieldOnlySymbolColor" in condition) {
        return ownFieldOnlySymbolColor(board, sourcePid, condition.ownFieldOnlySymbolColor)
    }
    if ("ownCardsOnlyColor" in condition) {
        if (srcType === "spirit" && isYamiOugiKeyword(opts?.keyword) && yamiOugiConditionIgnored(board, sourcePid)) return true
        return ownCardsOnlyColor(board, sourcePid, condition.ownCardsOnlyColor)
    }
    // BS15共通器：発生源の持ち主から見た相手がバーストをセットしている間（false指定時はセットしていない間）
    if ("opponentBurstSet" in condition) {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return board.players[oppPid].burstSet === condition.opponentBurstSet
    }
    // { ownTeamAtLeast: { team, count, restedOnly } }：自分フィールドに指定チーム（CardData.team）所属の
    // スピリットがcount体以上いる間（26系ジェーン・ボゥ）。restedOnly指定時は疲労状態の個体だけを数える。
    // 判定は level.ts の ownTeamAtLeast に一本化（triggered/if/step/activated の条件系と共有）
    if ("ownTeamAtLeast" in condition) {
        return ownTeamAtLeast(board, sourcePid, condition.ownTeamAtLeast, srcType)
    }
    // { ownAllHaveTeam: string }：自分のフィールドのスピリット/ネクサスが1体以上あり、そのすべてが
    // 指定チーム（CardData.team）に所属する間（26系「自分のスピリット/ネクサスすべてが【X】を持つなら」）。
    // 条件系（triggered等）のownAllHaveTeamと同じ判定
    if ("ownAllHaveTeam" in condition) {
        return ownAllHaveTeam(board, sourcePid, condition.ownAllHaveTeam)
    }
    if ("ownSpiritMatches" in condition) {
        const filter = condition.ownSpiritMatches as unknown as ResolvedTargetFilter
        const pool = countedCandidates(player, filter)
        return pool.some((s) => matchesTarget(board, sourcePid, s, filter, sourceInst?.instanceId))
    }
    if ("opponentSpiritMatches" in condition) {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        const filter = condition.opponentSpiritMatches as unknown as ResolvedTargetFilter
        return countedSpirits(board.players[oppPid]).some((s) => matchesTarget(board, sourcePid, s, filter))
    }
    if ("opponentCardMatches" in condition) {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        const opp = board.players[oppPid]
        const { kinds, family, printedCostIn } = condition.opponentCardMatches
        const pool: CardInstance[] = []
        if (kinds.includes("spirit")) pool.push(...countedSpirits(opp))
        if (kinds.includes("brave")) {
            for (const s of countedSpirits(opp)) if (card(s.cardId).type === "brave" && !pool.includes(s)) pool.push(s)
            pool.push(...opp.field.combinedBraves.filter((b) => b.waiting === undefined))
        }
        if (kinds.includes("nexus")) pool.push(...referencedNexuses(opp))
        return pool.some((inst) => printedCostIn.includes(card(inst.cardId).cost) && matchesFamilyFilter(board, oppPid, inst, family))
    }
    if ("ownEffectVanishedOpponentSpirit" in condition) {
        return board.oppSpiritRemovedByEffectThisTurn?.[sourcePid]?.includes("vanish") === true
    }
    if ("ownVanillaSpiritsAtLeast" in condition) {
        return countSpiritsWeighted(board, sourcePid, sourcePid, (s) => instIsVanilla(s), srcType) >= condition.ownVanillaSpiritsAtLeast
    }
    if ("allOwnNexusesHaveColor" in condition) {
        return referencedNexuses(player).every((n) => instHasColor(n, condition.allOwnNexusesHaveColor))
    }
    if ("allOwnNexusesHaveFamily" in condition) {
        return ownAllNexusesHaveFamily(board, sourcePid, condition.allOwnNexusesHaveFamily)
    }
    if ("ownNexusCountExactly" in condition) {
        return countNexusesWeighted(board, sourcePid, undefined, srcType) === condition.ownNexusCountExactly
    }
    if ("ownFamilyCountAtLeast" in condition) {
        const { family, count } = condition.ownFamilyCountAtLeast
        // F25：条件の数え方にも「2体と数える」重みを通す（triggered/step 側の同名軸と同じ）
        return countSpiritsWeighted(board, sourcePid, sourcePid, (s) => matchesFamilyFilter(board, sourcePid, s, family), srcType) >= count
    }
    if ("ownFamilyNameKindsAtLeast" in condition) {
        return ownFamilyNameKindsAtLeast(board, sourcePid, condition.ownFamilyNameKindsAtLeast)
    }
    if ("ownDistinctTeamSpiritsAtLeast" in condition) {
        return ownDistinctTeamSpiritCount(board, sourcePid) >= condition.ownDistinctTeamSpiritsAtLeast
    }
    if ("ownNexusAtLeast" in condition) {
        return countNexusesWeighted(board, sourcePid, undefined, srcType) >= condition.ownNexusAtLeast
    }
    if ("ownNexusColorAtLeast" in condition) {
        const { color, count } = condition.ownNexusColorAtLeast
        return countNexusesWeighted(board, sourcePid, (n) => instHasColor(n, color), srcType) >= count
    }
    if ("grandwalkers" in condition) {
        const host = sourceInst !== undefined ? selfHostOf(player, sourceInst) : undefined
        return matchingGrandwalkers(board, sourcePid, condition.grandwalkers, host).length > 0
    }
    if ("ownUltimateAtLeast" in condition) {
        const { ownUltimateAtLeast, color } = condition
        return player.field.ultimates.filter((u) => color === undefined || instHasColor(u, color)).length >= ownUltimateAtLeast
    }
    if ("phaseTurn" in condition) {
        if (board.phase !== condition.phaseTurn.phase) return false
        if (condition.phaseTurn.turn === "own") return board.turnPlayer === sourcePid
        if (condition.phaseTurn.turn === "opponent") return board.turnPlayer !== sourcePid
        return true
    }
    // { ownFieldHasAllNames: string[] }：指定したカード名すべてが1体ずつ揃っている間（スピリット・アルティメット・ネクサス対象。名前の完全一致）
    if ("ownFieldHasAllNames" in condition) {
        const names = new Set([...player.field.spirits, ...player.field.ultimates, ...referencedNexuses(player)].map((s) => card(s.cardId).name))
        return condition.ownFieldHasAllNames.every((n) => names.has(n))
    }
    if ("ownFieldNameIncludes" in condition) {
        return ownFieldNameIncludes(board, sourcePid, condition.ownFieldNameIncludes)
    }
    if ("ownSpiritsCoverNames" in condition) {
        const { names: needles, filter } = condition.ownSpiritsCoverNames
        const pool = countedSpirits(player).filter((s) => matchesTarget(board, sourcePid, s, filter as unknown as ResolvedTargetFilter))
        const slotCands = needles.map((n) => pool.filter((s) => cardNameContains(s, n)).map((s) => s.instanceId))
        const canMatch = (idx: number, used: Set<string>): boolean => {
            if (idx >= slotCands.length) return true
            for (const id of slotCands[idx]!) {
                if (used.has(id)) continue
                used.add(id)
                if (canMatch(idx + 1, used)) return true
                used.delete(id)
            }
            return false
        }
        return canMatch(0, new Set())
    }
    if ("ownFieldNameAtLeast" in condition) {
        const cond = condition.ownFieldNameAtLeast
        const n = countedSpirits(player).filter((sp) =>
            cond.nameIs !== undefined ? cardNameIs(sp, cond.nameIs) : cond.nameContains !== undefined && cardNameContains(sp, cond.nameContains),
        ).length
        return n >= cond.count
    }
    if ("selfSpiritCores" in condition) {
        if (sourceInst === undefined) return false
        const cores = (hostsOf(player, sourceInst)[0] ?? sourceInst).cores
        return cores >= (condition.selfSpiritCores.atLeast ?? 0) && cores <= (condition.selfSpiritCores.atMost ?? Infinity)
    }
    if ("ownColorSymbolsAtLeast" in condition) {
        return countSymbols(player, [condition.ownColorSymbolsAtLeast.color]) >= condition.ownColorSymbolsAtLeast.count
    }
    if ("ownSymbolColorsAtLeast" in condition) {
        const colors = opts?.keyword === "rokutenRensha" ? rokutenSymbolColorCount(board, sourcePid) : ownSymbolColorCount(player)
        return colors >= condition.ownSymbolColorsAtLeast
    }
    if ("ownAllSpiritsHaveFamily" in condition) {
        return ownAllSpiritsHaveFamily(board, sourcePid, condition.ownAllSpiritsHaveFamily, condition.costIn)
    }
    if ("ownAllHaveFamily" in condition) {
        return ownAllHaveFamily(board, sourcePid, condition.ownAllHaveFamily)
    }
    if ("ownAllBattlersHaveFamily" in condition) {
        return ownAllBattlersHaveFamily(board, sourcePid, condition.ownAllBattlersHaveFamily)
    }
    if ("hasOwnColor" in condition) {
        // 「自分の場に◯色のカードがあるか」＝**盤面の存在**を問う判定（分類B）なので、
        // effectSources ではなく field を直接見る。仮想発生源（マジックが貸した継続効果）を
        // 含めると、場に赤のカードが1枚も無いのに赤のマジックを貸しただけで成立してしまう
        // （TURN_EFFECT_SOURCES.md §1。同じ関数の中でも、外側のオーラ発生源探索はAで、この条件はB）
        const all = [...player.field.spirits, ...referencedNexuses(player)]
        return all.some((inst) => instHasColor(inst, condition.hasOwnColor))
    }
    if ("hasOwnColorSpirit" in condition) {
        return countedSpirits(player).some((s) => instHasColor(s, condition.hasOwnColorSpirit))
    }
    // { ownHasKeyword: Keyword }：自分フィールドに指定キーワード持ちのスピリットがいる（一時付与・継続付与も考慮）
    if ("ownHasKeyword" in condition) {
        return countedSpirits(player).some((s) =>
            spiritHasKeywordOrLabel(board, sourcePid, s, condition.ownHasKeyword),
        )
    }
    // { keywordSpirit: { side, keyword } }：指定陣営に指定キーワード持ちのスピリットがいる（「《煌臨》を持つスピリットがいる間」＝both、「自分の〜」＝own）
    if ("keywordSpirit" in condition) {
        const { side, keyword } = condition.keywordSpirit
        const pids: PlayerId[] =
            side === "own" ? [sourcePid] : side === "opponent" ? [sourcePid === "p1" ? "p2" : "p1"] : ["p1", "p2"]
        return pids.some((p) => countedSpirits(board.players[p]).some((s) => spiritHasKeywordOrLabel(board, p, s, keyword)))
    }
    // { ownLifeAtMost: number }：自分のライフ（コア数）がこの値以下（BS06鉄拳のカクタスガルー）
    if ("ownLifeAtMost" in condition) {
        return player.life <= condition.ownLifeAtMost
    }
    if ("ownLifeExactly" in condition) {
        return player.life === condition.ownLifeExactly
    }
    if ("ownHandAtMost" in condition) {
        return handSizeOf(player) <= condition.ownHandAtMost
    }
    // { opponentHandAtLeast: number }：相手の手札枚数がこれ以上（BS08ブラックウガルルムLv2）
    if ("opponentHandAtLeast" in condition) {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return handSizeOf(board.players[oppPid]) >= condition.opponentHandAtLeast
    }
    if ("uTriggerHitting" in condition) return uTriggerHittingNow(board, sourcePid, condition.uTriggerHitting)
    if ("maxOwnSpirits" in condition) {
        return countedSpirits(player).length <= condition.maxOwnSpirits
    }
    // 持ち主側の当事者ではなく、相手側の当事者（アタッカーかブロッカーのうち sourcePid が持たない方）を見る
    if ("battleOpponentMatches" in condition) {
        if (!board.battle) return false
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        // 【連刃】では相手側の当事者が2体いる。どれか1体が絞り込みに合えばよい
        const oppInsts = combatants(board.players[oppPid]).filter(
            (s) => isAttacking(board, s.instanceId) || battleBlockerIds(board.battle).includes(s.instanceId),
        )
        return oppInsts.some((oppInst) => matchesTarget(board, oppPid, oppInst, condition.battleOpponentMatches, sourceInst?.instanceId))
    }
    if ("ownFieldMagicTypeTag" in condition) {
        return player.field.magics.some((m) => card(m.cardId).typeTags?.includes(condition.ownFieldMagicTypeTag))
    }
    // { hasOwnFamily: FamilyFilter }：発生源自身を含んでよい（配列＝いずれかの系統でOR。BS05黄道の虚空）
    if ("hasOwnFamily" in condition) {
        return countedSpirits(player).some((s) =>
            matchesFamilyFilter(board, sourcePid, s, condition.hasOwnFamily),
        )
    }
    if ("opponentHasArmorNamed" in condition) {
        const oppPid: PlayerId = sourcePid === "p1" ? "p2" : "p1"
        return combatants(board.players[oppPid]).some((s) => hasArmorNamedEffect(board, s))
    }
    if ("selfAttacking" in condition) {
        if (sourceInst === undefined) return false
        const hosts = hostsOf(player, sourceInst)
        return hosts.length > 0 ? hosts.some((h) => isAttacking(board, h.instanceId)) : isAttacking(board, sourceInst.instanceId)
    }
    if ("count" in condition) {
        const n = countAuraCounter(board, sourcePid, condition.count, sourceInst, srcType)
        return (condition.atLeast === undefined || n >= condition.atLeast) && (condition.atMost === undefined || n <= condition.atMost)
    }
    if ("ownTrashDistinctNamesAtLeast" in condition) {
        const names = new Set<string>()
        for (const cid of player.trashCards) {
            if (!matchesPick(cid, condition.ownTrashDistinctNamesAtLeast.pick, undefined, undefined, board, sourcePid, "trash")) continue
            names.add(card(cid).name)
        }
        return names.size >= condition.ownTrashDistinctNamesAtLeast.count
    }
    const _exhaustive: never = condition
    return unknownCondition("aura", _exhaustive)
}

// 見出し（書き換え後の側を含む）の間だけ効く。アタックシフト等は firesAs で側が増える
function headingActiveOn(board: Board, ownerPid: PlayerId, inst: CardInstance, heading: "attack" | "block" | "battle", entry?: { id: string; whileCombined?: WhileCombined }): boolean {
    if (heading === "battle") {
        const isBattling = isAttacking(board, inst.instanceId) || battleBlockerIds(board.battle).includes(inst.instanceId)
        return isBattling && !triggerStopped(board, ownerPid, inst, "onBattleStart")
    }
    const sides = firesAs({ ...(entry && { id: entry.id, whileCombined: entry.whileCombined }), trigger: heading === "attack" ? "onAttack" : "onBlock" }, headingRewritesOn(board, ownerPid, inst))
    const battle = board.battle
    if (!battle) return false
    // 「『〜時』効果は発揮されない」は印刷された見出しで照合する（書き換えで別の側に効いても止めない。Q24751）
    if (triggerStopped(board, ownerPid, inst, heading === "attack" ? "onAttack" : "onBlock")) return false
    return (sides.includes("attack") && isAttacking(board, inst.instanceId)) || (sides.includes("block") && battleBlockerIds(battle).includes(inst.instanceId))
}
// オーラ1件が対象インスタンス（targetOwnerPid が持ち主）に効くか判定する
export function auraAppliesTo(
    board: Board,
    sourcePid: PlayerId,
    sourceInst: CardInstance,
    aura: AuraDef,
    targetOwnerPid: PlayerId,
    targetInst: CardInstance,
    entry?: { id: string; whileCombined?: WhileCombined }, // 見出しが『合体アタック時』かを見分けるため
): boolean {
    // phaseTurn は target を問わず適用する（アルカナプリンス・オベロ：target:"self" での使用）
    if (aura.phaseTurn) {
        if (board.phase !== aura.phaseTurn.phase) return false
        if (aura.phaseTurn.turn === "own" && sourcePid !== board.turnPlayer) return false
        if (aura.phaseTurn.turn === "opponent" && sourcePid === board.turnPlayer) return false
    }
    // turn はフェーズを問わない版（『自分のターン』のようにステップ不問の継続効果。target を問わず適用。BS10-079そびえる机山群Lv1）
    if (aura.turn) {
        if (aura.turn === "own" && sourcePid !== board.turnPlayer) return false
        if (aura.turn === "opponent" && sourcePid === board.turnPlayer) return false
    }
    if (aura.target === "self") {
        if (aura.heading !== undefined && !headingActiveOn(board, targetOwnerPid, targetInst, aura.heading, entry)) return false
        // filter は self でも効く（バトル中限定の軸。2026-08-16 SD02-009 で self では無視されていた不具合が判明）
        if (aura.filter && !matchesTarget(board, targetOwnerPid, targetInst, aura.filter, sourceInst.instanceId)) return false
        // 合体中のブレイヴが【合体時】で言う「このスピリット」はホストを指す（BRAVE.md §12.3。BS14-070ダイヤドカリ）
        if (sourceInst.instanceId === targetInst.instanceId) return true
        if (!(targetInst.braveRefs?.some((r) => r.instanceId === sourceInst.instanceId) ?? false) && sourceInst.lentImajinHostId !== targetInst.instanceId && sourceInst.lentSpiritHostId !== targetInst.instanceId) return false
        return entry === undefined || combinedGateOk(board, sourcePid, sourceInst, entry, targetInst)
    }
    // target === "chosenInstance"：targetChoiceLendThisTurn で選んだ1体だけ（発生源は仮想発生源）
    if (aura.target === "chosenInstance") {
        if (aura.filter && !matchesTarget(board, targetOwnerPid, targetInst, aura.filter, sourceInst.instanceId)) return false
        return sourceInst.lentChoiceInstanceId === targetInst.instanceId
    }
    // target === "ownAll" / "opponentAll"：持ち主または相手のスピリットすべて（ネクサスは対象外）
    if (aura.target === "opponentAll" ? sourcePid === targetOwnerPid : sourcePid !== targetOwnerPid) return false
    const inField = fieldCandidates(board.players[targetOwnerPid], aura.filter).some((s) => s.instanceId === targetInst.instanceId)
    // Q17044：【転神】していない創界神ネクサスは BP を持たないため BP+ されない
    const inGrandwalkers = aura.alsoGrandwalkers === true && tenshinBattlers(board.players[targetOwnerPid]).some((s) => s.instanceId === targetInst.instanceId)
    if (!inField && !inGrandwalkers) return false
    if (aura.filter && !matchesTarget(board, targetOwnerPid, targetInst, aura.filter, sourceInst.instanceId)) return false
    if (aura.refreshedOnly === true && targetInst.isRested) return false
    if (aura.summonedByFilter !== undefined && targetInst.summonedBy !== aura.summonedByFilter) {
        return false
    }
    // 軽減シンボルの色数（BS09-003角竜人ドラケンLv2＝「軽減シンボルを2色以上持つ」）。
    // 軽減はカード固有の情報なので、付与色（timedColors）ではなくカード静的な reduction を 6色のみ数える（Q22719）
    if (aura.reductionColorsAtLeast !== undefined && reductionColorCount(targetInst.cardId) < aura.reductionColorsAtLeast) {
        return false
    }
    const costMax = aura.costMaxFilter
    if (costMax !== undefined && !instAllCosts(targetInst).some((cost) => cost <= costMax)) {
        return false
    }
    // teamFilter（26系グリーンウェーブステージ：指定チーム（CardData.team）所属のスピリットのみ）
    if (aura.teamFilter !== undefined && !(card(targetInst.cardId).team ?? []).includes(aura.teamFilter)) {
        return false
    }
    if (aura.keishoFilter && !card(targetInst.cardId).effects.some((e) => e.kind === "exTrashReduction")) return false
    return true
}
// オーラ1件の増加量（発生源の持ち主 sourcePid 基準でカウンタ・条件を評価する）。
// targetInst は "targetArmorColors"（対象基準のカウンタ。アイシクルアサルト）でのみ使う
export function auraAmount(
    board: Board,
    sourcePid: PlayerId,
    aura: AuraDef,
    targetInst?: CardInstance,
    sourceType?: CardType, // オーラの発生源の種別（数え上げの限定に使う。呼び出し元が発生源インスタンスから求めて渡す）
    sourceInst?: CardInstance,
    opts?: { duringIkkidachi?: true; duringBattleCompare?: true },
): number {
    if (aura.condition && !checkAuraCondition(board, sourcePid, aura.condition, sourceInst, undefined, { ...opts, targetInst })) {
        return 0
    }
    let amount = 0
    if (aura.amountPer !== undefined && aura.counter !== undefined) {
        amount += aura.amountPer * countAuraCounter(board, sourcePid, aura.counter, targetInst, sourceType)
    }
    if (aura.amount !== undefined) {
        amount += aura.amount
    }
    return amount
}
// 「BPを+する」効果が、effectOwnerPid（効果を出す側）にとって発揮されない状態か
// （kind:"bpBuffSuppression"。BS04古代闘技場Lv1「相手のスピリット/ネクサス/マジックの『BPを+する』効果は発揮されない」）。
// 発生源の持ち主から見た**相手**に効くため、opponent 側のフィールドに有効な発生源があるかを見る。
// BP増加アクション（buff.ts のレジストリ）・BP増加オーラ（下の effectiveBp）・magicBuffBonus の3経路が参照する
export function isBpBuffSuppressed(board: Board, effectOwnerPid: PlayerId): boolean {
    const sourcePid: PlayerId = effectOwnerPid === "p1" ? "p2" : "p1"
    // 抑止する側の発生源は「場に実在するもの」で判定する（貸与された仮想発生源も効果を出す側なので effectSources を使う）
    for (const source of effectSources(board, sourcePid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "bpBuffSuppression") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, sourcePid, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
            noteCoverage(effect, "bpBuffSuppression")
            return true
        }
    }
    return false
}

// 常時のBP増減（オーラ）を1つずつ onAmount へ渡す。effectiveBp の合算と receivesBpPlus が同じ判定を通る
function eachBpAura(board: Board, ownerPid: PlayerId, inst: CardInstance, onAmount: (amount: number, sourceKey: { instanceId: string; effectId: string }) => void, opts?: { duringIkkidachi?: true; duringBattleCompare?: true }): void {
    const uniqueSeen = new Set<string>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        // 古代闘技場Lv1：この陣営の「BPを+する」効果は発揮されない。オーラは1体ぶんずつ加算されるため、
        // 加算値が正のものだけを落とす（BP-のオーラは抑止の対象外。現データに負のBPオーラは無い）
        const bpBuffSuppressed = isBpBuffSuppressed(board, pid)
        const sources = effectSourcesWithTrash(board, pid, "aura:bp")
        for (const source of sources) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "aura" || effect.aura.type !== "bp") continue
                if (continuousNegatedFor(board, inst, source.instanceId, effect.id)) continue // N10
                // 【合体時】：発生源が合体しているときだけ発揮する
                // whileOwnBurstSet：発生源の持ち主が自分のバーストをセットしている間だけ有効（docs/design/BURST.md。BS14-019シュテン・ドーガLv2）
                if (effect.whileOwnBurstSet === true && !board.players[pid].burstSet) continue
                // lentOnly：仮想発生源（マジックが lendSelfThisTurn で貸した効果）からのみ有効。
                // 実在するスピリット/ネクサスがたまたま同じ効果エントリを持っていても恒久化させない
                if (effect.aura.lentOnly && !isVirtualSource(source)) continue
                // 発生源のレベル判定は素の currentLevel を使う（effectiveBp の再帰を避ける）
                const sourceLevel = currentLevel(source).level
                if (!entryActive(board, pid, source, effect, sourceLevel)) continue
                if (!auraAppliesTo(board, pid, source, effect.aura, ownerPid, inst, effect)) {
                    continue
                }
                // 相手から当てる常時のBP増減は、【装甲】などで防げる（continuousEffectReaches。2026-11-12）
                if (!continuousEffectReaches(board, ownerPid, inst, { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                if (effect.uniqueByName) {
                    const key = `${pid}|${card(source.cardId).name}|${effect.id}`
                    if (uniqueSeen.has(key)) continue
                    uniqueSeen.add(key)
                }
                const amount = auraAmount(board, pid, effect.aura, inst, card(source.cardId).type, source, opts)
                if (bpBuffSuppressed && amount > 0) continue
                noteCoverage(effect, "aura")
                onAmount(amount, { instanceId: source.instanceId, effectId: effect.id })
            }
        }
    }
    eachLentBpAura(board, ownerPid, inst, onAmount, opts)
}

// 貸されたブレイヴの見出しつき常時効果（BS23-031 の lendFrom:"sourceBraves"）。「このスピリット」は貸された個体。
// lendFrom:"self" は借り手自身のブレイヴなので、合体経由の通常の経路で効く
function eachLentBpAura(board: Board, ownerPid: PlayerId, inst: CardInstance, onAmount: (amount: number, sourceKey: { instanceId: string; effectId: string }) => void, opts?: { duringIkkidachi?: true; duringBattleCompare?: true }): void {
    const player = board.players[ownerPid]
    const suppressed = isBpBuffSuppressed(board, ownerPid)
    for (const source of effectSources(board, ownerPid)) {
        for (const grant of card(source.cardId).effects) {
            if (grant.kind !== "effectGrant" || grant.lendFrom !== "sourceBraves") continue
            if (!grantReaches(board, ownerPid, source, grant, inst)) continue
            const lv = currentLevel(source).level
            for (const holder of bravesOf(player, source)) {
                for (const effect of card(holder.cardId).effects) {
                    if (effect.kind !== "aura" || effect.aura.type !== "bp" || effect.aura.heading !== "attack" || effect.whileCombined === undefined) continue
                    if (!combinedGateOk(board, ownerPid, holder, effect, source)) continue
                    if (effect.levels !== null && !effect.levels.includes(lv)) continue
                    if (!auraAppliesTo(board, ownerPid, inst, effect.aura, ownerPid, inst, effect)) continue
                    const amount = auraAmount(board, ownerPid, effect.aura, inst, card(holder.cardId).type, inst, opts)
                    if (suppressed && amount > 0) continue
                    noteCoverage(grant, "effectGrant")
                    onAmount(amount, { instanceId: holder.instanceId, effectId: effect.id })
                }
            }
        }
    }
}

// その時点で対象に働いている常時BP増減（オーラ）の発生源一覧。bpSet の解決時に1回だけ控える
export function activeBpAuraKeys(board: Board, ownerPid: PlayerId, inst: CardInstance): { instanceId: string; effectId: string }[] {
    const keys: { instanceId: string; effectId: string }[] = []
    eachBpAura(board, ownerPid, inst, (_amount, key) => {
        keys.push(key)
    })
    return keys
}

// 実効BP：基礎BP（tempBpBuff加算済み）に、両陣営の常時BP修正（オーラ）を加算した値。
// 戦闘のBP比較・BPを条件にした対象選択はすべてこの値を使う（レベル判定・維持コアは対象外）。
export function effectiveBp(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    opts?: { duringIkkidachi?: true; duringBattleCompare?: true; ignoreBraveBp?: true }, // 一騎打／バトルのBP比べ／合体ブレイヴのBP+無視だけが渡す
): number {
    // 発生源の実効BPへの完全固定（bpEqualizeFamily の fixed:true。Q5686：受けた側へのBP修正や合体BP+を上乗せしない）
    if (inst.bpFixedContinuous !== undefined) return Math.max(0, inst.bpFixedContinuous)
    const bpSet = inst.timedBpSet
    if (bpSet !== undefined) {
        // Lv を指定しない「BPを◯にする」（RULES_BATSPI_WIKI §5.1）：解決前の BP+・オーラ・合体ブレイヴ BP+ は乗せず、後から乗る分だけ足す
        let total =
            bpSet.amount +
            inst.tempBpBuff +
            (inst.battleBpBuff ?? 0) +
            (opts?.ignoreBraveBp ? 0 : braveBpBonus(board, board.players[ownerPid], inst, bpSet.priorBraveIds))
        eachBpAura(board, ownerPid, inst, (amount, key) => {
            if (bpSet.priorAuras.some((p) => p.instanceId === key.instanceId && p.effectId === key.effectId)) return
            total += amount
        }, opts)
        return Math.max(0, total + timedRuleBp(board, ownerPid, inst))
    }
    // 「Lv◯BPを◯として扱う」は Lv の BP を置き換える：ブレイヴの合体時BP+ は含めて置き換わり（足さない）、
    // 効果による BP+ とオーラは掛かった前後を問わず上に乗る（Q3630・Q3632・Q18859。2026-09-25 ユーザー確認）。
    // 重なったら このバトル限定＞継続の同値化（百地ダイル）＞継続（X011）の順で1つだけ見る
    const battleBpAs = inst.battleBpAs !== undefined && inst.battleBpAs.levels.includes(currentLevel(inst).level) ? inst.battleBpAs.amount : undefined
    const contBpAs = inst.bpAsContinuous !== undefined && (inst.bpAsContinuous.levels === undefined || inst.bpAsContinuous.levels.includes(currentLevel(inst).level)) ? inst.bpAsContinuous.amount : undefined
    const lvBpAs = battleBpAs ?? inst.bpEqualizeContinuous ?? contBpAs
    // currentLevel(...).bp は tempBpBuff/battleBpBuff を加算済みなので、置き換えるときはそれを足し直す
    // 【転神】中の創界神ネクサスは Lv によらず tenshin.bp を基礎 BP とする（Q1170・Q1179）
    let total =
        lvBpAs !== undefined
            ? lvBpAs + inst.tempBpBuff + (inst.battleBpBuff ?? 0)
            : inst.tenshin !== undefined
              ? inst.tenshin.bp + inst.tempBpBuff + (inst.battleBpBuff ?? 0) + (opts?.ignoreBraveBp ? 0 : braveBpBonus(board, board.players[ownerPid], inst))
              : currentLevel(inst).bp + (opts?.ignoreBraveBp ? 0 : braveBpBonus(board, board.players[ownerPid], inst))
    eachBpAura(board, ownerPid, inst, (amount) => {
        total += amount
    }, opts)
    // BPは0未満にならない（0として扱う）
    return Math.max(0, total + timedRuleBp(board, ownerPid, inst))
}

// 「BPを+する」効果を受けているか（26RBS02-007）。期間つき・常時（オーラ）・自分自身の効果のどれでもよい。
// BP-で打ち消されて実効BPが上がっていなくても、正のBP+を1つでも受けていれば真（2026-10-11 ユーザー確認）。
// 古代闘技場で発揮されないBP+は受けていない扱い（eachBpAura が落とす）。ブレイヴの合体時BP+は含めない
export function receivesBpPlus(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    let plus = false
    eachBpAura(board, ownerPid, inst, (amount) => {
        if (amount > 0) plus = true
    })
    if (plus) return true
    for (const r of board.timedEffects) {
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === board.turn)) continue // N10
        const t = r.target
        const hit = (t.kind === "instance" && t.instanceId === inst.instanceId) || (t.kind === "rule" && (t.pid === undefined || t.pid === ownerPid) && matchesTarget(board, ownerPid, inst, t.filter, t.selfInstanceId))
        if (!hit) continue
        if (!whileEntryHolds(board, r)) continue
        for (const x of r.content) {
            if (x.type !== "bp") continue
            if (x.amountCounter === undefined ? x.amount > 0 : x.amount * countAuraCounter(board, r.ownerPid, x.amountCounter as AuraCounter, inst) > 0) return true
        }
    }
    return false
}

// 「BP-効果」を受けているか（F54B-13・BS54-041・Q8520）。期間つき・常時（オーラ）のどちらでもよく、
// BP+効果と併用されて実効BPが元々のBP以上になっていても、負のBP修正が1つでも掛かっていれば真
export function receivesBpMinus(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    let minus = false
    eachBpAura(board, ownerPid, inst, (amount) => {
        if (amount < 0) minus = true
    })
    if (minus) return true
    for (const r of board.timedEffects) {
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === board.turn)) continue
        const t = r.target
        const hit =
            (t.kind === "instance" && t.instanceId === inst.instanceId) ||
            (t.kind === "rule" && !board.players[ownerPid].field.grandwalkers.includes(inst) && (t.pid === undefined || t.pid === ownerPid) && matchesTarget(board, ownerPid, inst, t.filter, t.selfInstanceId))
        if (!hit) continue
        if (!whileEntryHolds(board, r)) continue
        for (const x of r.content) {
            if (x.type !== "bp") continue
            if (x.amountCounter === undefined ? x.amount < 0 : x.amount * countAuraCounter(board, r.ownerPid, x.amountCounter as AuraCounter, inst, r.sourceType) < 0) return true
        }
    }
    return false
}

// 全体ルール（timedEffect の all:true）の BP 増減。対象も量も計算のたびに判定し直す
// （解決後に場に出たスピリットにも効き、「1体につき」の数も変わる。2026-09-24 ユーザー確認）。
// 古代闘技場の抑止はここでは見ない：発揮を止める効果は、発揮し終わって続いている効果を止めない（置くときだけ見る）
export function timedRuleBp(board: Board, ownerPid: PlayerId, inst: CardInstance): number {
    let total = 0
    for (const r of board.timedEffects) {
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === board.turn)) continue // N10
        // BP を扱わない記録は照合しない（照合は実効BPを読むので、BP の条件つきのルール（シンボル喪失など）があると堂々巡りになる）
        if (!r.content.some((x) => x.type === "bp" || x.type === "bpSet")) continue
        const t = r.target
        // 1体への一定量は写し（tempBpBuff・battleBpBuff）に入っているので、ここでは「1体につき」の量だけ
        const onInstance = t.kind === "instance" && t.instanceId === inst.instanceId
        // スピリット対象の全体ルール BP 増減は【転神】中の創界神ネクサスには当たらない（Q8052）
        const byRule =
            t.kind === "rule" &&
            !board.players[ownerPid].field.grandwalkers.includes(inst) &&
            (t.pid === undefined || t.pid === ownerPid) &&
            matchesTarget(board, ownerPid, inst, t.filter, t.selfInstanceId)
        if (!onInstance && !byRule) continue
        if (!whileEntryHolds(board, r)) continue
        for (const x of r.content) {
            if (x.type === "bpSet") {
                total = 0
                continue
            }
            // whileEntry の記録は一定量も写し（battleBpBuff）に入れず、ここで読む（有効かどうかを読むたびに見るため）
            if (x.type !== "bp" || (onInstance && x.amountCounter === undefined && r.whileEntry === undefined)) continue
            total += x.amountCounter === undefined ? x.amount : x.amount * countAuraCounter(board, r.ownerPid, x.amountCounter as AuraCounter, inst, r.sourceType)
        }
    }
    return total
}
