// 「〜することで〜する」の汎用の器（COST_MODEL.md §1）。cost・thenとも書いてある数どおりに
// 解決できるときだけ発揮する。判定を通すのはこのファイルだけの責務で、実際の解決は
// 各typeの既存ハンドラへ resolveInOrder 経由でそのまま委譲する（sequenceと同じ frame の作り方）。
import { hasPendingHostUTrigger } from "./pendingHostUTrigger"
import { hasNegatableSymbolTarget } from "./negateOneSymbol"
import { resolveChoshinkaPresent } from "./keywordPresent"
import { resolveChooseOneCost } from "./chooseOneCost"
import { containsTenshinAction } from "../grandwalker/tenshin"
import { heavyExhaustableGrandwalkers, nexusInstances } from "../../../../shared/rules/grandwalker"
import { isAttacking } from "../../../../shared/rules/battleSides"
import { nonGrandwalkerCombinedBraves } from "../../../../shared/rules/sagaBrave"
import { burstActivationBlockedFor, burstCardIgnoresEffects, markSummonEffectResolved } from "../keywords/burst"
import { costExhaustLocked, nexusRuleZone, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { bounceDenial } from "../bounceGate"
import { fieldCandidates } from "../../../../shared/rules/targetFilter"
import type { EffectAttempt } from "../../../../shared/rules/resistance"
import { entryActive } from "../../../../shared/rules/effectStop"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { millAllowed } from "../zones/mill"
import { coreGainAllowed } from "../coreGainCap"
import type { CardData, CardInstance, CardType, Color, EffectAction, GameState, PlaceCoresGatherAction, PlayerId, ResolvedTargetFilter, ResumeFrame } from "../../type"
import { findBattler, findInstanceAnywhere, getCard, log, summonMinCores, opponentOf, pushSameEffectContinuation, resolveInOrder } from "../GameState"
import type { CollectedTrigger } from "../blockDeclared"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { revertDestroyGroupUsage, revertOncePerTurn } from "../triggers"
import { isOnceUsed, markOnceUsed } from "../oncePerTurn"
import { canExhaustNexus, costPayPlan, payAutoPlan, refreshLevelAsOverrides } from "../EffectModules"
import { currentLevel } from "../GameState"
import { burstTenshoUnpayable } from "../keywords/tensho"
import { instMinLevelCores, suspend } from "../GameState"
import { exhaustNexus } from "../state/exhaust"
import { kyoshuAlternativePays, kyoshuIncludesGrandwalker, kyoshuLimitOf, kyoshuUsedOf, setKyoshuUsed } from "../keywords/kyoshu"
import { resolveSoulDriveAltPay, soulDriveAltPayCandidates } from "./soulDriveAltPay"
import { canPaySelfSoulCoreRewrite, resolveSelfSoulCorePayRewrite } from "./soulCorePayRewrite"
import { destroyBraveHostCandidates } from "../braveTargetGate"
import { canPayLife, lifeCostQuery, lifeLossAllowed } from "../lifeGate"
import { normalLifeOf } from "../lifeCores"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { instKind, cardIsType, canDiscardHand, hasNexusEffectImmunity, instBaseCost, instColors, matchesTarget, noteHeldKeyword, bravesOf, refreshBlocked, refreshBlockedByRule, refreshByEffectDenial, battlers, timedPlayerRules, directAttackFilterOf, mustBeAttackTargetIds, ownBurstDiscardBlocked } from "../../../../shared/rules"
import { matchesDirectedAttackFilter } from "../../../../shared/block"
import { budgetDestroyHasTarget, destroyCandidateCountForPay, destroyNexusCandidateCountForPay, ownSideDestroyCandidates, reviveLastDestroyedNexusBlockReason } from "./destroy"
import { ownBraveCandidates, ownSideBounceCandidates, returnToDeckTopCandidateCountForPay, returnToHandCandidateCountForPay, returnToTegamotoCandidateCountForPay } from "./bounce"
import { removeCoresAchievableCountForPay, removeCoresKyokaBonus } from "./removeCores"
import { moveCoresFromSpiritPayable } from "./moveCoresFromSpirit"
import { kyokaBonus } from "../keywords/kyoka"
import { canLineUp } from "../keywords/myUnit"
import { bindActivationLevel, fireSoulDrivesHasCandidate } from "../keywords/soulDrive"
import { availableFromSource, canMoveSoulFromZone, isLegacyPlaceCores, gainTo, placeCoresPoolCandidates } from "./placeCores"
import { gatherPayable } from "./placeCoresGather"
import { refreshOneOwnCandidates } from "./exhaustRefresh"
import { summonFromHandFreeCandidateMatches, summonZoneCards, summonZones } from "../summon"
import { kourinOriginPayable, kourinOriginPositioned } from "../../../../shared/rules/kourinOrigin"
import { summonDenial } from "../summonGate"
import { fieldCoresSpendable, moveCardCandidates, moveCardsPayable } from "./moveCardsCandidates"
import { moveSoulCoreDestinationCandidates, moveSoulCoreFromFilterOk, swapLifeSoulCoreWithSelfCoreAllowed } from "./soulCoreEffects"
import { fuuinDenial } from "../keywords/fuuinGate"
import { usableGrandwalkerDomains, usableGrandwalkerSkills, withSkillActivated } from "../grandwalker/skill"
import { grandwalkerDomainCandidates, grandwalkerSkillCandidates } from "../grandwalker/payCandidates"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { payConfirmText } from "./payConfirm"
import { UNPAYABLE_REASONS, costReasonOf, destroyUnpayableReason, moveCardsUnpayableReason, summonUnpayableReason, unpayableLine } from "./payReason"
import { combineOwnBraveFilteredCandidates, combineOwnBraveHostIds } from "./braveActions"
import { braveCombineOntoSelfCandidates } from "../../../../shared/rules/activation"
import { normalReserveOf } from "../soulCore"
import { bofuCountFor, countEffectCounter, findSpiritAny, isResisted, millCapBonusFor, resistanceAgainst } from "../EffectModules"
import { pickEnemyByBp, pickEnemyCandidates, requestActivationConfirm, requestChoice, targetableSpirits } from "../targeting"
import { countedAmount } from "../counted"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { fireEffectHasCandidate } from "./fireEffect"
import { currentRecordScope, lastDestroyedCountOf, lastMovedOf, lastTargetsOf, newRecordScope, recordDestroyedCount, recordMoved, recordTargets, withMovedProbe } from "../record"
import { matchesPick } from "./revealAction"
import { needsPaidSpirit, paidValuesOf, bindPaidValues, paidSpiritCandidates, needsPaidSource, bindPaidSourceCost, paidSourceInstance, needsPaidDestination, bindPaidDestination, paidDestinationCandidates } from "./payPaidValues"
import { zoneCardCostAs } from "../../../../shared/cost"
import { deckDiscardKyokaCount } from "./mill"
import { moveSoulCoreAllowed, soulCoreOnInstance } from "../soulCore"
import { lastBurstAction } from "./repeatBurst"
import { grantedTargetKinds } from "../targetKindsGrant"
import { ownHandDiscardModFor } from "./drawDiscard"
import { weightedHandDiscardPayable } from "./weightedHandDiscard"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { handGainDenial } from "../../../../shared/rules/handGate"
import { kaihouCoreTreatedAsPaid } from "../../../../shared/rules/kaihou"
import { resolveKaihouPayAsPlaced } from "./payKaihou"
import { isBurstSetDiscardImmune } from "../../../../shared/rules/level"
import { pierces } from "../../../../shared/rules/pierce"
import { cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import { magicFreeUseCandidates } from "./tegamoto"
import { useMagicFromHandCandidates } from "./useMagicFromHand"
import { kourinByEffectViable } from "../keywords/kourinByEffect"
import { isMoveKourinOriginAdd, moveKourinOriginAddPayable } from "../keywords/kourinAdd"
import { useAccelViable } from "../keywords/accelUse"
import { changeFreeCandidates } from "../keywords/change"
import {
    canPayResolveShared,
    effectCostDiscountNexusShared,
    isReserveTollShared,
    judgePayShared,
    payActionSupportedForShared,
    unpayableReasonShared,
    viableModeIndexesShared,
    type PayJudgeContext,
} from "../../../../shared/rules/payResolve"
import { canActivateBurstIgnoringConditionShared } from "../../../../shared/rules/payBurst"
import { isImajinBrave } from "../../../../shared/rules/imajin"
import { effectSources } from "../../../../shared/rules/level"
import { destroyDenial } from "../../../../shared/rules/targetCandidates"
import { minTrashReturnCountForSummon } from "../../../../shared/rules/presentHandAbility"
import { isWaiting } from "../../../../shared/rules/waiting"
import type { Board } from "../../../../shared/board"

// 手札・バースト・手元の破棄が払えるか（判定表の discard から呼ぶ）
function discardPayable(state: GameState, owner: PlayerId, action: Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>, srcColors: Color[] | undefined, srcType: CardType | undefined): boolean {
    if (action.side === "either") {
        const opp = opponentOf(owner)
        const ownN =
            state.players[owner].tegamoto.filter((id) => !tegamotoImmuneFor(state, owner, owner, { kind: "card", cardId: id, faceDown: false })).length +
            state.players[owner].tegamotoFaceDown.length
        const oppN =
            state.players[opp].tegamoto.filter((id) => !tegamotoImmuneFor(state, opp, owner, { kind: "card", cardId: id, faceDown: false })).length +
            (tegamotoImmuneFor(state, opp, owner, { kind: "card", faceDown: true }) ? 0 : state.players[opp].tegamotoFaceDown.length)
        return ownN + oppN >= action.count
    }
    const pids: PlayerId[] =
        action.side === "both" ? [owner, opponentOf(owner)] : [action.forcedTargetPid ?? (action.side === "own" ? owner : opponentOf(owner))]
    return pids.every((pid) => {
        const p = state.players[pid]
        if (action.from === "burst") {
            // discardBurstOf と同じ判定（効果を受けない・破棄されないバーストでは「ことで」の支払いも不可。Q20699）
            const cardId = p.burst
            if (cardId === null) return false
            if (!pierces(action.pierce, null) && burstCardIgnoresEffects(state, pid, cardId, owner)) return false
            if (action.dest === "hand") return handGainDenial(state, { pid, from: "other", cause: "effect" }) === null
            if (pid !== owner && isBurstSetDiscardImmune(state, pid, cardId)) return false
            if (ownBurstDiscardBlocked(state, pid)) return false
            return true
        }
        if (action.from === "tegamoto") {
            const faceDownAllowed = action.pick === undefined && !action.faceUpOnly && !tegamotoImmuneFor(state, pid, owner, { kind: "card", faceDown: true })
            if (action.count === "all") {
                if (p.tegamoto.some((id) => (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid)) && tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false }))) return false
                if (action.pick === undefined && !action.faceUpOnly && p.tegamotoFaceDown.length > 0 && !faceDownAllowed) return false
            }
            const tegN =
                (action.faceDownOnly === true ? 0 : p.tegamoto.filter((id) => !tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false }) && (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid))).length) +
                (faceDownAllowed ? p.tegamotoFaceDown.length : 0)
            return tegN >= (typeof action.count === "number" ? action.count : 1)
        }
        // 相手の手札が効果を受けない状態なら手札は破棄できないので「ことで」が成立しない（BS30-083-1。#968）。
        // 自分の手札（pid === owner）は自分の効果では防がない。手元もカード自身耐性・場の手元耐性（tegamotoImmuneFor）を見る
        const handImmune = pid !== owner && handImmuneFor(state, pid, srcType)
        if (action.from === "handAndTegamoto") {
            const handCount = handImmune ? 0 : p.hand.filter((id) => !(pid !== owner && handCardSelfImmune(state, pid, id))).length
            const tegCount =
                p.tegamoto.filter((id) => !tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false })).length +
                (tegamotoImmuneFor(state, pid, owner, { kind: "card", faceDown: true }) ? 0 : p.tegamotoFaceDown.length)
            return handCount + tegCount >= 1
        }
        if (handImmune) return false
        if (action.weighted !== undefined) return weightedHandDiscardPayable(state, pid, action, srcColors, srcType)
        if (action.downToOrLess !== undefined) {
            return p.hand.some((id) => !(pid !== owner && handCardSelfImmune(state, pid, id))) && canDiscardHand(state, pid)
        }
        if (action.count === "all") {
            // Q6451：「手札すべてを破棄することで」は手札に相手の効果を受けないカードがあればすべて破棄できないため不成立
            if (pid !== owner && p.hand.some((id) => handCardSelfImmune(state, pid, id))) return false
            return p.hand.length >= 1 && canDiscardHand(state, pid)
        }
        const n = p.hand.filter((id) =>
            (action.cardTypeFilter === undefined || cardIsType(state, pid, getCard(id), action.cardTypeFilter)) &&
            (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid, undefined, "hand")) &&
            !(pid !== owner && !action.random && handCardSelfImmune(state, pid, id)),
        ).length
        const need = action.count ?? 1
        // ownHandDiscardMod（BS28-071-2）：破棄される側が効果の持ち主のときだけ count − 減算。0 以下なら払えない（Q22641）。count:"all"・downTo は減らさない
        if (typeof action.count === "number" && action.downTo === undefined && pid === owner) {
            const effective = need - ownHandDiscardModFor(state, owner, srcColors, srcType)
            return effective > 0 && n >= effective
        }
        return n >= need
    })
}

// 判定表に載っている type だけが pay の cost/then に書ける（scripts/validate-cards.ts が突き合わせる）
export const PAYABLE_TYPES = [
    "draw", "discard", "setBurstFromHand", "timedEffect",
    "bpMinus", "destroy", "return", "returnToBurst", "removeCores", "refresh", "refreshGrandwalkers",
    "exhaust",
    "placeCores", "summon",
    "moveCards", "destroyBlockerAfterBattle",
    "lifeCrush", "protectLifeByCostThisTurn",
    "negateLifeDamageFromTarget", "toTegamoto", "lendSelfThisTurn", "gainPlacedSpiritEffects",
    "peekOpponentHand", "revealHandCard", "sequence", "if", "simultaneous", "moveSoulCore", "swapLifeSoulCoreWithSelfCore", "treatAsUnblocked", "skipBpCompare", "skipDrawStep", "renjin", "heavyExhaust", "peekOpponentBurst", "repeatBurstEffect",
    "discardUnder", "moveKourinOrigin", "endAttackStepAfterBattle", "endBattle", "destroyBrave", "removeOneOfAnyType", "activateBurstIgnoringCondition",
    "remainOnFieldSelf", "revealOpen", "peekOwnDeckTop", "openBothSummon", "combineOwnBrave", "skipHostUTrigger", "lineUp", "loseGame", "fireSoulDrives",
    "magicFreeUseFromHandOrTegamoto", "useMagicFromHand", "directAttack", "negateOpponentEffectsOnOwnOne", "moveCoresFromSpirit", "fireEffect", "extraTurnAfterThis", "swapOpponentSteps", "useAccel", "useChangeFree", "fireLastMovedTrigger", "excludeDeckAndTrash",
    "grandwalkerCores", "placeGrandwalkerCores", "takeGrandwalkerCores", "destroyGrandwalker", "useGrandwalkerSkill", "useGrandwalkerDomain", "discardAndFireSummonAsSkill", "tenshin", "chooseActionMode", "chooseOneCost", "returnLastUsedMagicToHand", "addDrawStepCount", "redirectUsedMagic", "endCurrentStep", "mirrorNextOpponentSteps", "replaceNextOwnSteps", "suppressOpponentEffectsAndBurstsInternal", "negateActiveMagicOrAccel", "negateOneSymbol", "pay",
] as const

type Checker = (state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction, srcColors: Color[] | undefined, srcType: CardType | undefined, eventTarget?: string) => boolean

function summonFromHandPayable(state: GameState, owner: PlayerId, self: CardInstance | null, action: Extract<EffectAction, { type: "summon"; from: "hand" }>, srcType: CardType | undefined): boolean {
    // F9：候補の置き場（手札／手元／トラッシュ）を全部読む。手元だけに候補がいても成立する
    const candidates = summonZones(action).flatMap((zone) =>
        summonZoneCards(state, owner, zone).filter((id) => summonFromHandFreeCandidateMatches(state, owner, self, action, id, zone)),
    )
    if (action.countCounter === undefined) return candidates.length > 0
    // 払ったコアの数ぶん召喚できるか。召喚先に置くコアは、払った後に残るリザーブから出す（記録は pay の探索中の仮の値）
    const n = countedAmount(state, owner, opponentOf(owner), self, action.count ?? 1, action.countCounter, srcType)
    if (n === 0) return false
    if (candidates.length < n) return false
    const maintain = candidates.map((id) => summonMinCores(state, owner, getCard(id))).sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0)
    return state.players[owner].reserve - n >= maintain
}

const CHECKERS: Partial<Record<EffectAction["type"], Checker>> = {
    addDrawStepCount: () => true,
    suppressOpponentEffectsAndBurstsInternal: () => true,
    negateActiveMagicOrAccel: () => true,
    pay: (state, owner, self, action, srcColors, srcType, eventTarget) => action.type === "pay" && judgePay(state, owner, self, action, srcColors, srcType, eventTarget).reason === null,
    negateOneSymbol: (state, owner, self, action) => action.type === "negateOneSymbol" && hasNegatableSymbolTarget(state, owner, self, action),
    tenshin: (state, owner, self) => self !== null && state.players[owner].field.grandwalkers.some((g) => g.instanceId === self.instanceId),
    draw: (state, owner, self, action, _srcColors, srcType) => {
        if (action.type !== "draw") return false
        const count =
            action.countCounter !== undefined
                ? countedAmount(state, owner, opponentOf(owner), self, action.count ?? 1, action.countCounter, srcType)
                : action.count
        // 解決した枚数が 0 ならドローは成立しない（BS28-025-1：相手の手札 0 枚で pay 全体が不発になる）。
        // side:"opponent"（BS30-083-1）は相手のデッキを見る（相手のデッキが足りなければ破棄もしない）
        const drawer = action.side === "opponent" ? opponentOf(owner) : owner
        return count >= 1 && state.players[drawer].deck.length >= count
    },
    // revealOpen：デッキが1枚以上あればオープンできる（見える分だけ開くので、count ちょうどは要求しない。BS28-034-1。
    // countCounter でも同じ。BS23-074・BS17-041 はデッキが足りなくても使える）
    revealOpen: (state, owner, _self, action) => {
        if (action.type !== "revealOpen") return false
        return state.players[owner].deck.length >= 1
    },
    peekOwnDeckTop: (state, owner) => state.players[owner].deck.length >= 1,
    // openBothSummon：お互いのデッキから1枚ずつオープンする。片方でも0枚なら不成立（COST_MODEL §1）
    openBothSummon: (state, owner, _self, action) => {
        if (action.type !== "openBothSummon") return false
        return state.players[owner].deck.length >= 1 && state.players[opponentOf(owner)].deck.length >= 1
    },
    toTegamoto: (state, owner, _self, action) => {
        if (action.type !== "toTegamoto") return false
        if ("side" in action) return state.players[opponentOf(owner)].hand.length >= action.count
        return action.count === "any" || state.players[owner].hand.filter((id) => matchesPick(id, action.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), undefined, state, owner, undefined, "hand")).length >= action.count
    },
    // バースト条件を無視して発動：セット中のバーストが、filter の盤面に依らない軸（種類・名前など）に合うこと。
    // 払ったスピリットとの関係（maxCostAsPaid・sameColorAsPaid）は、pay が払う個体を選んで値に置き換えてから見る（payHandler）
    activateBurstIgnoringCondition: (state, owner, self, action) =>
        action.type === "activateBurstIgnoringCondition" &&
        canActivateBurstIgnoringConditionShared(state, owner, action, (burstCardId) => burstActivationBlockedFor(state, owner, burstCardId), self),
    // 【マイユニット】：発生源がフィールドにいて、並べられる自分のスピリットが count 体いること
    lineUp: (state, owner, self, action) => action.type === "lineUp" && canLineUp(state, owner, self, action),
    lendSelfThisTurn: () => true,
    // gainPlacedSpiritEffects（SJ19-02）：置いたカードが count 枚以上ないと完全に解決できないため、1枚以下では2枚の支払いを聞かない
    gainPlacedSpiritEffects: (state, owner, self, action) =>
        action.type === "gainPlacedSpiritEffects" &&
        self !== null &&
        state.players[owner].field.spirits.some((s) => s.instanceId === self.instanceId) &&
        state.players[owner].kimeraCards.length >= action.count,
    // 『破壊時』の中で破壊を取り消して残る（BS25-009）：発生源自身が破壊待機中のときだけ払える
    remainOnFieldSelf: (_state, _owner, self) => self !== null && (self.waiting?.kind === "destroy" || self.waiting?.kind === "vanish"),
    // skipHostUTrigger（BS29-055-3・059-3）：合体中のブレイヴのホストの Uトリガーが待機していること。
    // 先に解決されてしまったら払えない（Q19363）。自動解決ではホストが先に解決するので払えない
    skipHostUTrigger: (state, owner, self, action) => {
        if (action.type !== "skipHostUTrigger") return false
        return hasPendingHostUTrigger(state, owner, self)
    },
    // 「このバトルが終了したとき、アタックステップを終了する」は予約するだけなので、いつでも成立する（SD10-015）
    endAttackStepAfterBattle: () => true,
    // 「このターン終了後、『自分のターン』をもう1回行う」は予約するだけなので、いつでも成立する（BS41-X01【連覇】）
    extraTurnAfterThis: () => true,
    // G47-22（BS47-X04）：次の相手のステップを同じように行う予約はいつでも成立する
    mirrorNextOpponentSteps: () => true,
    // FP18-16（PX18-02）：次の自分のターンのステップ変更予約はいつでも成立する
    replaceNextOwnSteps: () => true,
    // G47-25（BS47-X08）：スタートステップ終了後の追加アタックステップ予約はいつでも成立する
    extraAttackStepAfterStart: () => true,
    // 創界神ヘラ【神技：4】：破棄は任意のため常に成立する（Q22915）
    discardAndFireSummonAsSkill: () => true,
    // 「次の【煌革命】までの間、相手はリフレッシュステップとアタックステップを入れ替えて行う」（BS42-X05-3）
    swapOpponentSteps: () => true,
    // バトルをただちに終了させる：バトル中のときだけ成立する（BSC22-094-1）
    endBattle: (state) => state.battle !== null,
    // peekOpponentHand：相手の手札が1枚以上あるか
    peekOpponentHand: (state, owner) => state.players[opponentOf(owner)].hand.length >= 1,
    // godatsu：【強奪】相手の手札が1枚以上あるか
    godatsu: (state, owner) => state.players[opponentOf(owner)].hand.length >= 1,
    godatsuResume: () => true,
    invokeFieldMagicEffect: (state, owner, self, action) =>
        action.type === "invokeFieldMagicEffect" &&
        state.players[owner].field.magics.some(
            (m) =>
                matchesPick(m.cardId, action.filter, undefined, self?.cardId, state, owner) &&
                getCard(m.cardId).effects.some((e) => e.kind === "magic" && (e.timing === "main" || e.timing === "flash")),
        ),
    invokeFieldMagicEffectResume: () => true,
    peekOpponentBurst: (state, owner) => state.players[opponentOf(owner)].burst !== null,
    revealHandCard: (state, owner, self, action) => action.type === "revealHandCard" && state.players[owner].hand.some((id) => matchesPick(id, action.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), self?.cardId, state, owner, undefined, "hand")),
    // 繰り返すバースト効果の中身が、いま解決できるとき（選べる対象がなければ偽）
    repeatBurstEffect: (state, owner, self, _action, srcColors, srcType) => {
        const last = lastBurstAction(state, owner)
        return last !== null && canPayResolve(state, owner, null, last.action, srcColors, srcType)
    },
    // if：条件が成り立たないことは「解決できない」ではない（then の中身は条件が成り立ったときだけ見る側の責任）。
    // ただし oncePerTurn をすでに使い切っている場合や、cond が無い無条件枠で then が解決できない場合は不成立（BS37-010）
    if: (state, owner, self, action, srcColors, srcType, eventTarget) => {
        if (action.type !== "if") return false
        if (action.oncePerTurn !== undefined && self !== null && isOnceUsed(state, owner, self, { id: action.oncePerTurn }, "triggeredUsedTurn")) {
            return false
        }
        if (action.cond === undefined) return canPayResolve(state, owner, self, action.then, srcColors, srcType, eventTarget)
        return true
    },
    // 勝利（BSC18-040-3「コア10個をボイドに置くことで、自分はゲームに勝利する」）：常に対象なしで解決できる
    loseGame: () => true,
    // settleDerived：区切り自体はいつでも置ける（BS28-034/083 の pay の then に含む。判定表に無いと canPayResolve が偽になる）
    settleDerived: () => true,
    // changeSwapInternal：【チェンジ】の「ことで」で pay.then の後ろに載せる入れ替え（CB06-055・CB04-048）
    changeSwapInternal: () => true,
    // この効果発揮後の行き先なので、払えるかの判定には関わらない（COST_MODEL の A と B は効果の本体）
    redirectUsedMagic: (state, owner, _self, action) => {
        if (action.type !== "redirectUsedMagic") return false
        if (action.to !== "hand") return true
        return action.magicUseId !== undefined && (state.magicsInUse ?? []).some((e) => e.id === action.magicUseId && e.pid === owner && e.dest === undefined)
    },
    endCurrentStep: () => true,
    // soulDriveActivated：ソウルドライブの発揮を伝える内部専用（pay が then の後ろに積む）
    soulDriveActivated: () => true,
    // fuuinActivated：封印の発揮を伝える内部専用（moveSoulCore ハンドラが移動・消滅の後ろに積む）
    fuuinActivated: () => true,
    // reviveFinishInternal：reviveOnDestroy.cost.action の pay 完了後に場に残す内部専用（reviveCostHelpers）
    reviveFinishInternal: () => true,
    // grandwalkerSkillActivated：【神技】の発揮を伝える内部専用（pay が then の後ろに積む）
    grandwalkerSkillActivated: () => true,
    useGrandwalkerSkill: (state, owner, _self, action) => {
        if (action.type !== "useGrandwalkerSkill" || action.targetGrandwalkerId === undefined) return false
        const gw = state.players[owner].field.grandwalkers.find((g) => g.instanceId === action.targetGrandwalkerId)
        return gw !== undefined && usableGrandwalkerSkills(state, owner, gw, 0, canPayResolve, action.treatedCount).length > 0
    },
    useGrandwalkerDomain: (state, owner, _self, action, _srcColors, _srcType, eventTargetId) => {
        if (action.type !== "useGrandwalkerDomain" || action.targetGrandwalkerId === undefined) return false
        const gw = state.players[owner].field.grandwalkers.find((g) => g.instanceId === action.targetGrandwalkerId)
        return gw !== undefined && usableGrandwalkerDomains(state, owner, gw, 0, action, eventTargetId, canPayResolve).length > 0
    },
    // applyAttackLifeDamageInternal：アタックによるライフ減少の[ソウルコア]選択の再開専用（battleResolve.ts）
    applyAttackLifeDamageInternal: () => true,
    chooseCoAttackLifeOrderInternal: () => true,
    // applyAttackLifeDamageGuardInternal：アタックによるライフ減少の置換ガード選択の再開専用（battleResolve.ts）
    applyAttackLifeDamageGuardInternal: () => true,
    // accelActivated：アクセルの発揮を伝える内部専用（redirectUsedMagic ハンドラが手元置きの後ろに積む）
    accelActivated: () => true,
    // accelRepeatAfter：アクセルのもう1度発揮の内部専用（handAbility.ts）
    accelRepeatAfter: () => true,
    // addOpenedToHand：オープンされたカードの任意手札回収の内部専用（revealAction.ts）
    addOpenedToHand: () => true,
    // declareRevealedAccel／resolveRevealedAccel：オープン【アクセル】の宣言と発揮の内部専用（F47-27。keywords/revealedAccel.ts）
    declareRevealedAccel: () => true,
    resolveRevealedAccel: () => true,
    // offerTrashToHand：トラッシュに置かれたカードの任意手札回収の内部専用（zones/mill.ts）
    offerTrashToHand: () => true,
    // offerDeckBottomToTegamoto：デッキ下戻し時の任意手元置きの内部専用（zones/deckBottomToTegamoto.ts）
    offerDeckBottomToTegamoto: () => true,
    onHandDiscardedOrToTegamotoInternal: () => true,
    offerHandDiscardSelfToTegamoto: () => true,
    // resolveCoreStepReplace：コアステップ置き換えの選択待ち再開専用（coreStepControl.ts）
    resolveCoreStepReplace: () => true,
    // keywordActivatedInternal：起動効果の解決完了を伝える内部専用（doActivateAbility が末尾に積む）
    keywordActivatedInternal: () => true,
    // resolveSoulCoreTrashedAfterEffect：内部専用
    resolveSoulCoreTrashedAfterEffect: () => true,
    // resolveOwnSoulCoreToReserve：内部専用
    resolveOwnSoulCoreToReserve: () => true,
    // voidKaihouPlacedCoresInternal：内部専用（F5253-1）
    voidKaihouPlacedCoresInternal: () => true,
    // fireSoulDrives：発揮できる他のアルティメットが1体以上いなければ発動できない（Q19438・確定規則）
    fireSoulDrives: (state, owner, self, action) =>
        action.type === "fireSoulDrives" && fireSoulDrivesHasCandidate(state, owner, action, self),
    // fireEffect：発揮できる効果を持つ候補がいなければ発動できない（BSC28-031。Q12058 の逆側も同じ）
    fireEffect: (state, owner, _self, action) =>
        action.type === "fireEffect" && fireEffectHasCandidate(state, owner, action),
    // keywordRepeatWrap/After/Fire：内部専用（キーワード解決の包みと、もう1度の判定）
    keywordRepeatWrap: () => true,
    keywordRepeatAfter: () => true,
    keywordRepeatFire: () => true,
    // voidCoreEffectRepeatInternal：内部専用（ボイドからのコア増加によるもう1度の判定）
    voidCoreEffectRepeatInternal: () => true,
    // destroyBrave：side:"own" は発生源（self＝ホスト）に cardId のブレイヴが合体していれば支払える。
    // 相手側（省略形）は hostKinds・filter・耐性を満たす破壊可能な合体ブレイヴがあるか
    destroyBrave: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "destroyBrave") return false
        if (action.side === "own") {
            return self !== null && bravesOf(state.players[owner], self).some((b) => b.cardId === action.cardId)
        }
        const scope = action.allHosts ? "area" : "targeted"
        const braveFilter = action.filter as ResolvedTargetFilter | undefined
        const opp = opponentOf(owner)
        const probeCtx = { state, owner, opp, self, srcColors, srcType }
        if (destroyBraveHostCandidates(probeCtx, scope, braveFilter, opp, action.hostKinds).length > 0) return true
        return action.side === "both" && destroyBraveHostCandidates(probeCtx, scope, braveFilter, owner, action.hostKinds).length > 0
    },
    // removeOneOfAnyType（types:["brave"]・mode:"destroy"）：BS47-002 等
    removeOneOfAnyType: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "removeOneOfAnyType" || action.mode !== "destroy" || action.types?.length !== 1 || action.types[0] !== "brave") return false
        const opp = opponentOf(owner), oppPlayer = state.players[opp]
        const attempt = {
            op: "destroy" as const, scope: (action.all === true ? "area" : "targeted") as "area" | "targeted",
            actorPid: owner, probing: true as const,
            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
            ...(self !== null ? { sourceInstanceId: self.instanceId, sourceCardId: self.cardId } : {}),
        }
        const imajinMatch = (c: CardInstance): boolean => action.imajinOnly !== true || isImajinBrave(c.cardId)
        const spiritBraves = targetableSpirits(state, opp, (sp) =>
            getCard(sp.cardId).type === "brave" && !isWaiting(sp) && imajinMatch(sp) &&
            resistanceAgainst(state, opp, sp, attempt) === null &&
            destroyDenial(state, { cause: "effect", ownerPid: opp, target: sp, actorPid: owner, ...(srcColors !== undefined ? { sourceColors: srcColors } : {}), ...(srcType !== undefined ? { sourceType: srcType } : {}) }) === null,
        )
        const combinedBraves = nonGrandwalkerCombinedBraves(oppPlayer).filter((b) => {
            if (isWaiting(b) || !imajinMatch(b)) return false
            const hosts = battlers(oppPlayer).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === b.instanceId))
            if ((hosts.length > 0 ? hosts : [b]).some((h) => resistanceAgainst(state, opp, h, attempt) !== null)) return false
            if (hosts.some((h) => getCard(h.cardId).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "combinedBraveIndestructible" && entryActive(state, opp, h, e, currentLevel(h).level)))) return false
            if (effectSources(state, opp).some((src) => getCard(src.cardId).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "ownBraveIndestructibleByOpponent" && getCard(b.cardId).family.includes(e.constraint.family) && entryActive(state, opp, src, e, currentLevel(src).level)))) return false
            return true
        })
        const need = action.countCounter !== undefined ? countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType) : (action.count ?? 1)
        return need >= 1 && spiritBraves.length + combinedBraves.length >= need
    },
    // sequence：中身のアクションすべてが成立するときだけ成立（一般則どおり「書いてある数どおり」全部）
    sequence: (state, owner, self, action, srcColors, srcType, eventTarget) => {
        if (action.type !== "sequence") return false
        // revealOpen より後ろの手はオープンした中身で決まるので、revealOpen まで見る（BSC18-015-2：デッキ0枚なら成立しない）
        const open = action.actions.findIndex((a) => a.type === "revealOpen")
        const head = open < 0 ? action.actions : action.actions.slice(0, open + 1)
        return head.every((a, i) => {
            if (i > 0 && (a.type === "destroy" || a.type === "placeCores") && a.filter?.lastTarget === true) return true
            // 2手目以降の remainOnFieldSelf（「〜することで〜する。そうしたとき、フィールドに残る」BS35-021 / Q5784）：
            // 先行アクションが解決できれば支払え、破壊/消滅待機中でなければ残存だけ no-op になる
            if (i > 0 && a.type === "remainOnFieldSelf") return true
            return canPayResolve(state, owner, self, a, srcColors, srcType, eventTarget)
        })
    },
    // simultaneous：中の全部が成立するとき。自分自身を壊す組では、同じ個体を相手方の destroy の候補に数えない
    simultaneous: (state, owner, self, action, srcColors, srcType, eventTarget) => {
        if (action.type !== "simultaneous") return false
        const withSelf = action.actions.some((a) => a.type === "destroy" && a.target === "self")
        return action.actions.every((a) => {
            if (withSelf && a.type === "destroy" && a.side === "own" && a.count !== "any" && self) {
                const filter = { ...(a.filter ?? {}) } as unknown as ResolvedTargetFilter
                const n = state.players[owner].field.spirits.filter((s) => s.instanceId !== self.instanceId && matchesTarget(state, owner, s, filter, self.instanceId)).length
                return n >= (a.count ?? 1)
            }
            return canPayResolve(state, owner, self, a, srcColors, srcType, eventTarget)
        })
    },
    chooseOneCost: (state, owner, self, action, srcColors, srcType, eventTarget) => {
        if (action.type !== "chooseOneCost") return false
        return action.options.length > 0 && action.options.some((o) => canPayResolve(state, owner, self, o.cost, srcColors, srcType, eventTarget))
    },
    moveSoulCore: (state, owner, self, action) => {
        if (action.type !== "moveSoulCore") return false
        if (action.side === "opponent") return moveSoulCoreAllowed(state.players[opponentOf(owner)].soulCore, action.from, action.to, undefined)
        const player = state.players[owner]
        if (!moveSoulCoreAllowed(player.soulCore, action.from, action.to, self?.instanceId)) return false
        if (action.to === "trash" && soulCoreToTrashBlocked(state, owner)) return false
        if (player.soulCore?.zone === "life" && (player.life < 1 || !canPayLife(state, lifeCostQuery(owner, 1, self)))) return false
        if (!moveSoulCoreFromFilterOk(state, owner, self, action.fromFilter)) return false
        // 《封印》できない間はライフへ置くコストも払えない（F33。「することで」は両方解決できるときだけ）
        if (action.to === "life" && fuuinDenial(state, owner) !== null) return false
        if (action.to !== "instance") return true
        // 行き先の個体が1体でもあること（ハンドラと同じ候補）
        return moveSoulCoreDestinationCandidates(state, owner, self, action).length > 0
    },
    swapLifeSoulCoreWithSelfCore: (state, owner, self, action) =>
        action.type === "swapLifeSoulCoreWithSelfCore" && swapLifeSoulCoreWithSelfCoreAllowed(state.players[owner], self),
    // combineOwnBrave：合体させられるブレイヴと合体先の組が1つでもあること
    // （ブレイヴの候補はハンドラと同じ combineOwnBraveCandidates で見る）。
    // hostSelf は発生源自身への合体だけを見る。通常形はブレイヴごとに合体先候補があるか
    combineOwnBrave: (state, owner, self, action) => {
        if (action.type !== "combineOwnBrave") return false
        if (action.hostSelf) return self !== null && braveCombineOntoSelfCandidates(state, owner, self, action).length > 0
        return combineOwnBraveFilteredCandidates(state, owner, action).some((sp) => combineOwnBraveHostIds(state, owner, sp, action, self).length > 0)
    },
    // discardUnder：発生源のスピリットの下に count 枚あること（BS19-X02）
    discardUnder: (state, owner, self, action) => action.type === "discardUnder" && self !== null && (self.underCards?.length ?? 0) >= action.count,
    // moveKourinOrigin：候補が枚数ぶんあること。召喚行きは召喚できる候補で数える
    moveKourinOrigin: (state, owner, self, action, _srcColors, srcType, eventTarget) =>
        action.type === "moveKourinOrigin" &&
        (isMoveKourinOriginAdd(action)
            // 足す形を cost にする（BS43-008）。取り元と足す先が実在するときだけ払える
            ? moveKourinOriginAddPayable(state, owner, self, action, srcType, self?.instanceId, eventTarget)
            : action.source.from === "kourinOrigin" &&
              kourinOriginPayable(state, owner, self, eventTarget, action.source, action.dest, srcType, self?.instanceId) &&
              (action.dest.to !== "summonFree" ||
                  kourinOriginPositioned(state, owner, self, eventTarget, action.source, action.dest, srcType, self?.instanceId).some(
                      (c) => summonDenial(state, { pid: owner, cardId: c.cardId, from: "kourinOrigin", cause: "effect" }) === null,
                  ))),
    setBurstFromHand: (state, owner, self, action) => {
        if (action.type !== "setBurstFromHand") return false
        const p = state.players[owner]
        // 「自分のバーストは破棄されない」間は上書きセットもできない（Q17994。P16-15）
        if (p.burstSet && ownBurstDiscardBlocked(state, owner)) return false
        // 「バーストをセットできない」記録（F11。BS40-CP03）では効果によるセットもできない
        if (timedPlayerRules(state, owner).some((r) => r.type === "noBurstSetForPid")) return false
        const cards = action.from === "revealed" ? (state.revealedCards?.cardIds ?? []) : action.from === "tegamoto" ? p.tegamoto : action.from === "trash" ? p.trashCards : action.from === "handAndTegamoto" ? [...p.hand, ...p.tegamoto] : p.hand
        return cards.some((cardId) =>
            getCard(cardId).effects.some((e) => e.kind === "burst") &&
            matchesPick(cardId, action.pick, undefined, self?.cardId, state, owner),
        )
    },
    // 自分自身に置くものは自分が場にいること。プレイヤーに掛ける制約（playerRule／battleLock）は対象を要らないので常に成立
    // target 未指定（相手のスピリットを指定する書き方）は、filter に合う相手のスピリットが count 体（数でなければ1体）以上いること
    timedEffect: (state, owner, self, action, srcColors, srcType, eventTarget) => {
        if (action.type !== "timedEffect") return false
        if (action.target === "self" || action.target === "braveHost") return self !== null
        if (action.target === "lastBuffed") return state.lastBpBuffTargetId !== undefined && findSpiritAny(state, state.lastBpBuffTargetId) !== null
        // 直前に選んだ個体が記録済みなら、その個体がいるかで決める（BS45-RV010。相手のスピリットを探していた）。
        // 使う前の判定やコストの側で決まる形では記録がまだ無いので、下の filter での判定に進む
        if (action.target === "lastTargets") {
            const ids = state.lastTargets?.[currentRecordScope(state)]
            if (ids !== undefined) return ids.some((id) => findSpiritAny(state, id) !== null)
        }
        // target:"event"（BS29-080-1）：解決中の出来事の主語がいること。主語が渡されていない経路では確かめられないので成立とする
        if (action.target === "event") return eventTarget !== undefined ? findSpiritAny(state, eventTarget) !== null : true
        if (action.content.every((c) => c.type === "playerRule" || c.type === "battleLock" || c.type === "braveBpBonusZero" || c.type === "braveCostAs" || c.type === "trashCoreReturnCap" || c.type === "trashCoreReturnMinus")) return true
        const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
        const inKidoBurst = (action as { kidoBurst?: true }).kidoBurst === true
        if (filter.kinds === undefined) {
            const alsoKinds = grantedTargetKinds(state, owner, self, false, false, inKidoBurst)
            if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
        } else if (inKidoBurst && filter.kinds.includes("spirit")) {
            const alsoKinds = grantedTargetKinds(state, owner, self, false, true, true)
            if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
        }
        const pids = action.side === "own" ? [owner] : action.side === "both" ? [owner, opponentOf(owner)] : [opponentOf(owner)]
        // ネクサス対象のルール（level／levelCostUp の nexus:true）はスピリットでなくネクサスを数える（BS02-073）
        if (nexusRuleZone(state.players[owner], action.content) !== undefined) {
            const need = typeof action.count === "number" ? Math.max(1, action.count) : 1
            const found = pids.reduce(
                (n, pid) => n + nexusRuleZone(state.players[pid], action.content)!.filter((nx) => matchesTarget(state, pid, nx, filter, self?.instanceId)).length,
                0,
            )
            return found >= need
        }
        // 相手側は【装甲】・指定不可を除いて数える（使用の時点で、相手が【装甲】持ちだけなら使えない）。
        // 数の書かれた N 体は N 体いなければ使えない（BSC18-X03-1。Q11625）
        const need = typeof action.count === "number" ? Math.max(1, action.count) : 1
        const found = pids.reduce((n, pid) => n + (pid === owner
            ? fieldCandidates(state.players[pid], filter).filter((s) => matchesTarget(state, pid, s, filter, self?.instanceId)).length
            : pickEnemyCandidates(state, pid, owner, Infinity, (s) => matchesTarget(state, pid, s, filter, self?.instanceId), srcColors, srcType, "other", filter).length), 0)
        return found >= need
    },
    bpMinus: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "bpMinus") return false
        const opp = opponentOf(owner)
        const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
        const inKidoBurst = (action as { kidoBurst?: true }).kidoBurst === true
        if (filter.kinds === undefined) {
            const alsoKinds = grantedTargetKinds(state, owner, self, false, false, inKidoBurst)
            if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
        } else if (inKidoBurst && filter.kinds.includes("spirit")) {
            const alsoKinds = grantedTargetKinds(state, owner, self, false, true, true)
            if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
        }
        if (action.all) {
            return targetableSpirits(state, opp, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), filter).length > 0
        }
        const need = action.countCounter !== undefined ? countEffectCounter(state, owner, opp, self, action.countCounter, srcType) : (action.count ?? 1)
        if (need <= 0) return false
        return pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter).length >= need
    },
    destroy: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "destroy") return false
        // 予算つきは、予算に収まる相手のスピリットが1体以上いること
        if (action.budget) return budgetDestroyHasTarget(state, owner, self, action, srcColors, srcType)
        // ネクサス自身も自分自身として払える
        if (action.target === "self") return self !== null && [...battlers(state.players[owner]), ...nexusInstances(state.players[owner])].some((s) => s.instanceId === self.instanceId)
        if (action.nexus === "only") return action.count === "any" || destroyNexusCandidateCountForPay(state, owner, action, srcType) >= (action.count ?? 1)
        return action.count === "any" || destroyCandidateCountForPay(state, owner, self?.instanceId, action, srcColors, srcType) >= (action.count ?? 1)
    },
    return: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "return") return false
        if (action.to === "tegamoto") {
            if (action.target === "self") {
                return self !== null && battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId) && bounceDenial(state, owner, self, "tegamoto", true) === null
            }
            const need = action.upTo === true ? 1 : action.count
            return returnToTegamotoCandidateCountForPay(state, owner, self?.instanceId, action, srcColors, srcType) >= need
        }
        if (action.to === "trash" || action.to === "excluded") {
            return self !== null && battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId) && bounceDenial(state, owner, self, action.to, true) === null
        }
        if (action.to !== "hand") {
            if ((action.to === "deckBottom" || action.to === "deckTop") && action.target === "self") return self !== null && battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId) && bounceDenial(state, owner, self, action.to, true) === null
            // 相手のバーストをデッキの下に戻すコスト（BS43-CP02-4）：バーストが無ければ払えない
            if (action.to === "deckBottom" && action.target === "opponentBurst") {
                const opp = opponentOf(owner)
                const burstCardId = state.players[opp].burst
                return burstCardId !== null && !burstCardIgnoresEffects(state, opp, burstCardId, owner)
            }
            // count:"any"（F15）は1体以上戻せれば成立（上限は anyCapacity が後半と合わせて決める）。
            // countCounter は数えた体数どおり戻せること（画面側 payResolve と同じ。0体なら発揮できない。BS48-XX02）
            const need = "countCounter" in action && typeof action.countCounter === "object" && action.countCounter !== null && "ownSpirits" in action.countCounter ? countedAmount(state, owner, opponentOf(owner), self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType, action.to === "deckBottom" ? action.countMax : undefined) : (typeof action.count === "number" ? action.count : 1)
            return need >= 1 && returnToDeckTopCandidateCountForPay(state, owner, self?.instanceId, action, srcColors, srcType) >= need
        }
        if (action.costBudget !== undefined) return true
        // 戻らないスピリットは戻すコストの候補から外す（cantBounce）。この表はマジックの対象の有無にも使うので、相手を戻す形には掛けない
        if (action.target === "self") {
            if (self === null) return false
            if (state.players[owner].field.nexuses.some((n) => n.instanceId === self.instanceId)) return true
            return battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId) && bounceDenial(state, owner, self, "hand", true) === null
        }
        if (action.target === "selfBrave") return self !== null && (self.braveRefs?.length ?? 0) >= 1
        if (action.target === "ownBrave") return ownBraveCandidates(state, owner, self, action.filter).length >= (action.count ?? 1)
        // countCounter（PB13-02 の lastDestroyedCount 等）は数えた体数どおり戻せること。
        // pay の「好きなだけ」上限探索では probe が仮の破壊数を入れるので、後半を解決しきれる数で頭打ちになる
        const need = action.countCounter !== undefined ? countedAmount(state, owner, opponentOf(owner), self, action.count ?? 1, action.countCounter, srcType) : (action.count ?? 1)
        return returnToHandCandidateCountForPay(state, owner, self?.instanceId, action, srcColors, srcType) >= need
    },
    returnOwnNexusToDeckBottom: (state, owner, self, action) => {
        if (action.type !== "returnOwnNexusToDeckBottom") return false
        const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
        return state.players[owner].field.nexuses.some((n) => matchesTarget(state, owner, n, filter, self?.instanceId))
    },
    // removeCores.ts の removeCoresAchievableCountForPay に判定を委譲（候補の集め方は本ハンドラと共用）
    removeCores: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "removeCores") return false
        if (action.count === "any") return true
        const achievable = removeCoresAchievableCountForPay(state, owner, self, action, srcColors, srcType)
        if (typeof action.count !== "number") {
            // targets 体ぶんの「すべて」は、その体数がいなければ払えない。minCount があれば最低個数も満たすこと（BS40-070 F18）
            const min = action.count === "all" && action.minCount !== undefined ? action.minCount : 1
            const spirits = state.players[action.side === "own" ? owner : opponentOf(owner)].field.spirits.length
            return achievable >= min && (action.targets === undefined || spirits >= action.targets)
        }
        const need = (action.countCounter !== undefined ? countedAmount(state, owner, opponentOf(owner), self, action.count, action.countCounter, srcType, action.countMax) : action.count) + removeCoresKyokaBonus(state, owner, action, srcType, undefined, self, self?.cardId)
        return achievable >= need
    },
    treatAsUnblocked: (state) => (state.battle?.blockerInstanceId ?? null) !== null,
    skipBpCompare: (state) => state.battle !== null,
    // 「ドローするかわりに〜できる」の、ドローしない側（BSC29-011）。まだドローしていないドローステップでだけ成り立つ
    skipDrawStep: (state) => state.phase === "draw" && state.drawStepSkipped !== true,
    // 【連刃】：自分のアタック中で、まだブロックが確定していないときだけ成立（BS31-X01）
    renjin: (state, _owner, self) => self !== null && state.battle !== null && isAttacking(state, self.instanceId) && state.battle.blockerInstanceId === null,
    // 指定アタック：複数指定や真・連刃（maxTargets/kinds/allowRested）ではアタック中かつ指定できる相手が1体以上いるときだけ成立（Q5725・Q5726）。
    // 2体同時アタックでは指定アタックは1体のみ（Q23000）
    directAttack: (state, owner, self, action) => {
        if (action.type !== "directAttack") return false
        if (state.battle?.coAttack === true && state.battle.directedTargetInstanceId !== undefined && !action.allowRedesignate) return false
        if (action.maxTargets === undefined && action.kinds === undefined && action.allowRested === undefined) return true
        if (self === null || state.battle === null || !isAttacking(state, self.instanceId) || state.battle.blockerInstanceId !== null) return false
        const opp = opponentOf(owner)
        const filter = directAttackFilterOf(action.constraint, mustBeAttackTargetIds(state, owner, self))
        const kinds = action.kinds ?? (filter.includeUltimate ? ["spirit", "ultimate"] : ["spirit"])
        return battlers(state.players[opp]).some((t) => {
            const cardType = getCard(t.cardId).type
            if (!kinds.includes(cardType === "ultimate" ? "ultimate" : "spirit")) return false
            return matchesDirectedAttackFilter(filter, t, state, opp, { pid: owner, inst: self }) === null
        })
    },
    // exhaust：target:"self"（発生源自身が回復状態か）／side:"own"（自分の場に条件に合う回復状態の個体がcount体以上いるか）
    exhaust: (state, owner, self, action, _srcColors, srcType) => {
        if (action.type !== "exhaust") return false
        if (action.target === "self") return self !== null && !self.isRested && !costExhaustLocked(state, owner, self)
        if (action.count === "any") return true
        if (action.fieldMagicOnly) {
            const filter = action.filter as unknown as ResolvedTargetFilter | undefined
            return (
                state.players[owner].field.magics.filter(
                    (m) => !m.isRested && (filter === undefined || matchesTarget(state, owner, m, filter, self?.instanceId)),
                ).length >= (action.count ?? 1)
            )
        }
        if (action.nexusOnly) {
            const filter = action.filter as unknown as ResolvedTargetFilter | undefined
            const player = state.players[owner]
            const gws = action.excludeGrandwalkerIds ? player.field.grandwalkers.filter((n) => !action.excludeGrandwalkerIds!.includes(n.instanceId)) : player.field.grandwalkers
            const pool = action.grandwalkerOnly ? gws : action.includeGrandwalker ? [...player.field.nexuses, ...gws] : player.field.nexuses
            return (
                !hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst) &&
                canExhaustNexus(state, owner) &&
                pool.filter((n) => !n.isRested && (filter === undefined || matchesTarget(state, owner, n, filter, self?.instanceId))).length >= (action.count ?? 1)
            )
        }
        // 「効果では疲労しない」（BS19-099・BS23-071）はコストとしての疲労も止める（2026-11-09 ユーザー確認。Q22553）
        if (action.side === "own") {
            const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
            const count = fieldCandidates(state.players[owner], filter).filter(
                (s) => !s.isRested && !costExhaustLocked(state, owner, s) && matchesTarget(state, owner, s, filter, self?.instanceId),
            ).length
            return count >= (action.count ?? 1)
        }
        // 相手を疲労させる（then に置く書き方）：相手が数どおりいなければ発揮しない（COST_MODEL §1）。
        // 疲労状態も対象に選べる（確定規則298行目）。疲労耐性は見ない（耐性で減る分は解決時に任せる）
        const need = action.countFromBofu
            ? (self ? bofuCountFor(state, owner, self) : 0)
            : (action.countCounter !== undefined
              ? countedAmount(state, owner, opponentOf(owner), self, action.count ?? 1, action.countCounter, srcType)
              : (action.count ?? 1)) + (action.anySide || action.nexus || action.all ? 0 : kyokaBonus(state, owner, "exhaust", srcType))
        if (need <= 0) return false
        const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
        const opp = opponentOf(owner)
        return fieldCandidates(state.players[opp], filter).filter((s) => !costExhaustLocked(state, opp, s) && matchesTarget(state, opp, s, filter, self?.instanceId)).length >= need
    },
    // discard：from ごとに「破棄できるものがあるか」（COST_MODEL §1。手札が0枚なら不発）。デッキは side 側に count 枚（countCounter があれば数えた値）以上あり、止められていないか
    discard: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "discard") return false
        if (action.from !== "deck") return discardPayable(state, owner, action, srcColors, srcType)
        const count = deckDiscardKyokaCount(
            state, owner, action,
            action.countCounter !== undefined
                ? countedAmount(
                      state, owner, opponentOf(owner), self, action.count ?? 1, action.countCounter, srcType,
                      action.countMax !== undefined ? action.countMax + millCapBonusFor(state, owner) : undefined,
                  )
                : action.count,
            srcType,
            self ? { cardId: self.cardId, inst: self } : {},
        )
        const targetPid = action.side === "own" ? owner : opponentOf(owner)
        // asMany（「可能な限り」）・upTo（「N枚まで」）：1枚以上破棄できれば成立する（Q5327。BS31-070-2・BSC32-020）
        if (action.asMany || action.upTo) return state.players[targetPid].deck.length >= 1 && millAllowed(state, { pid: targetPid, count: 1, actorPid: owner, sourceType: srcType, sourceCardId: self?.cardId, sourceInstanceId: self?.instanceId }) >= 1
        return state.players[targetPid].deck.length >= count && millAllowed(state, { pid: targetPid, count, actorPid: owner, sourceType: srcType, sourceCardId: self?.cardId, sourceInstanceId: self?.instanceId }) >= count
    },
    // refresh：self は疲労状態で回復できるとき（refreshByEffectDenial）。それ以外は条件に合う自分のスピリットが1体以上（回復状態も選べる。確定規則298行目。exhaustRefresh.ts の既定経路のみ。
    // eventTargetOnly／all／anySide を pay の then に書くケースは想定しない）
    // heavyExhaust：重疲労させられる相手のスピリット（重疲労でない・絞り込みに合う・耐性で弾かれない）が1体以上いるか
    heavyExhaust: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "heavyExhaust") return false
        const ctx = { state, owner, self, targetInstanceId: undefined } as ActionCtx
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return false
        const opp = opponentOf(owner)
        if (pickEnemyCandidates(state, opp, owner, Infinity, (s) => !s.heavyRested && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "exhaust", filter, action.pierce ?? undefined).length >= 1) return true
        const attempt: EffectAttempt = { op: "exhaust", scope: "targeted", actorPid: owner, probing: true, ...(srcType ? { sourceType: srcType } : {}), ...(srcColors ? { sourceColors: srcColors } : {}), ...(action.pierce !== null ? { pierce: action.pierce } : {}) }
        return action.alsoGrandwalkers === true && heavyExhaustableGrandwalkers(state, opp, (g) => isResisted(state, opp, g, attempt)).length >= 1
    },
    // 回復禁止（cantRefresh）で回復できない個体は数えない（BS23-X04。Q4606「回復できなければバーストも破棄できない」）
    refresh: (state, owner, self, action, _srcColors, srcType, eventTarget) => {
        if (action.type !== "refresh") return false
        const refreshable = (s: CardInstance) => srcType === undefined || !refreshBlockedByRule(state, owner, s, { by: "effect", sourceType: srcType })
        if (action.filter?.lastTarget === true) return true
        if (action.target === "self") return self !== null && refreshByEffectDenial(state, owner, self, srcType, action.pierce) === null
        if (action.eventTargetOnly) {
            return eventTarget !== undefined && state.players[owner].field.spirits.some((s) => s.instanceId === eventTarget && refreshByEffectDenial(state, owner, s, srcType) === null)
        }
        // eventTargets を束縛した all（同時に疲労した自分のアルティメットの回復）は、束縛先に疲労状態の個体がいれば払える
        if (action.all) {
            const ids = (action.filter as { instanceIn?: string[] } | undefined)?.instanceIn
            return ids !== undefined && battlers(state.players[owner]).some((s) => ids.includes(s.instanceId) && s.isRested && refreshable(s))
        }
        const ctx = { state, owner, self, targetInstanceId: undefined } as ActionCtx
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return false
        return refreshOneOwnCandidates(state, owner, self, filter).some(refreshable)
    },
    refreshGrandwalkers: (state, owner, self, action, _srcColors, srcType) =>
        action.type === "refreshGrandwalkers" && matchingGrandwalkers(state, owner, action.pick, self).some((m) => !refreshBlocked(state, m.pid, m.inst, srcType)),
    // placeCores：置き先（target self/one/all）があり、止める効果（coreGainAllowed・
    // ライフ専用ガード）に当たらず、取り元（reserve/trash/self/field）にcount個以上あるか
    placeCores: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "placeCores") return false
        if (!isLegacyPlaceCores(action)) return gatherPayable({ state, owner, self } as ActionCtx, action as PlaceCoresGatherAction)
        // 置く数が決まる形は、黒き聖杯・魂の海塔の上限まで含めて全部置けるときだけ（Q3721・Q22432）
        const downToNeed = action.from === "life" && action.downTo !== undefined ? state.players[owner].life - action.downTo : undefined
        if (downToNeed !== undefined && (downToNeed <= 0 || !canPayLife(state, lifeCostQuery(owner, downToNeed, self)))) return false
        const need = action.upTo === true ? 0
            : downToNeed !== undefined ? downToNeed
            : action.to === "life" && action.fillTo !== undefined ? Math.max(0, action.fillTo - state.players[owner].life)
            : action.countCounter !== undefined && typeof action.count === "number" ? countedAmount(state, owner, opponentOf(owner), self, action.count, action.countCounter, srcType, action.countMax)
            : typeof action.count === "number" ? action.count : 1
        if (need > 0 && coreGainAllowed(state, { pid: owner, from: action.from, to: gainTo(action.to), count: need, srcType, srcColors }) < need) return false
        if (action.to === "spirit" || action.to === "nexus") {
            if (action.target === "self") {
                if (!self) return false
                const onField = [...battlers(state.players[owner]), ...nexusInstances(state.players[owner])].includes(self)
                if (!onField) return false
            } else {
                const ctx = { state, owner, self, targetInstanceId: undefined } as ActionCtx
                const candidates = placeCoresPoolCandidates(ctx, action)
                // targets 体に1個ずつ置く形は、その体数がいなければコストを完全に払えない（「ことで」の完全解決）
                if (candidates === SELF_REQUIRED || candidates.length < (action.target === "all" ? 1 : (action.targets ?? 1))) return false
            }
        }
        if (action.from === "life" && downToNeed === undefined) {
            if (need > 0 && (state.players[owner].life < need || !canPayLife(state, lifeCostQuery(owner, need, self)))) return false
        }
        if (action.from === "reserve" || action.from === "trash" || action.from === "self" || action.from === "field") {
            if (need > 0 && typeof action.count === "number" && availableFromSource(state, owner, action.from, self, srcType, undefined, canMoveSoulFromZone(action, state, owner)) < action.count) return false
        }
        return true
    },
    // summon{from:"hand"}：条件に合い実際に召喚できる（payCost指定時は支払い可否も含む）手札のスピリットが1枚以上
    // summon{from:"burst"}：発動中のバーストが召喚できる種類で、召喚に必要なコアがある。バースト以外の文脈では常に偽
    // （payCost 付きの追加コストはここでは見ない簡略化）
    summon: (state, owner, self, action, srcColors, srcType) => {
        if (action.type !== "summon") return false
        if (action.from === "hand") return summonFromHandPayable(state, owner, self, action, srcType)
        const cardId = state.players[owner].burst
        if (cardId === null) return false
        const card = getCard(cardId)
        if (card.type === "nexus") return true
        if (card.type !== "spirit" && card.type !== "brave") return false
        return (
            summonDenial(state, { pid: owner, cardId, from: "burst", cause: "effect", viaBurstAction: true, mayCombine: true }) === null &&
            !burstTenshoUnpayable(state, owner, card) &&
            canPayFreeSummonSurcharge(state, owner, card, summonMinCores(state, owner, card), true, false, undefined, card.colors, undefined)
        )
    },
    resetSelfBurst: (state, owner, _self, action) => {
        if (action.type !== "resetSelfBurst") return false
        const cost = typeof action.pay === "object" && "fixed" in action.pay ? action.pay.fixed : 0
        return cost === 0 || costPayPlan(state, owner, cost, undefined, false) !== null
    },
    moveCards: (state, owner, self, action, srcColors, srcType) => action.type === "moveCards" && moveCardsPayable(state, owner, self, action, srcType, srcColors),
    moveCoresFromSpirit: (state, owner, self, action, srcColors, srcType) => action.type === "moveCoresFromSpirit" && moveCoresFromSpiritPayable(state, owner, self, action, srcColors, srcType),
    // destroyBlockerAfterBattle：バトル中でブロックしたスピリットが場にいる（ハンドラの前提と揃える）
    destroyBlockerAfterBattle: (state, owner, self, action) => {
        if (action.type !== "destroyBlockerAfterBattle") return false
        if (!self) return false
        const battle = state.battle
        const blockerId = battle?.blockerInstanceId ?? undefined
        if (!battle || blockerId === undefined) return false
        const found = findSpiritAny(state, blockerId)
        if (!found || found.pid === owner) return false
        return true
    },
    // lifeCrush：相手のライフがcount以上で、ライフを減らす制限（lifeLossAllowed）でも指定数ぶん減らせる（Q7666）
    lifeCrush: (state, owner, self, action, _srcColors, srcType) => {
        if (action.type !== "lifeCrush") return false
        const opp = opponentOf(owner)
        if (action.count === undefined) throw new Error("lifeCrush: declared が未置換のまま解決された")
        const count =
            action.countCounter !== undefined
                ? countedAmount(state, owner, opp, self, action.count || 1, action.countCounter, srcType)
                : action.count
        if (count <= 0) return false
        const availableLife = action.dest === "void" ? normalLifeOf(state, opp) : state.players[opp].life
        const allowed = lifeLossAllowed(state, { pid: opp, amount: count, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined, floor: action.neverZero ? 1 : 0 })
        return action.upTo ? availableLife >= 1 && allowed > 0 : availableLife >= count && allowed >= count
    },
    // negateLifeDamageFromTarget：印を置く相手（対象未指定なら pickEnemyByBp の自動選択と同じ候補）が存在する
    negateLifeDamageFromTarget: (state, owner, _self, action, srcColors, srcType) => {
        if (action.type !== "negateLifeDamageFromTarget") return false
        if (action.filter !== undefined) {
            const f = { ...action.filter } as unknown as ResolvedTargetFilter
            return pickEnemyCandidates(state, opponentOf(owner), owner, Infinity, (s) => matchesTarget(state, owner, s, f, _self?.instanceId), srcColors, srcType).length > 0
        }
        return pickEnemyByBp(state, opponentOf(owner), owner, Infinity, undefined, srcColors, srcType) !== null
    },
    // negateOpponentEffectsOnOwnOne：自分のスピリット/アルティメットが1体以上（N10）
    negateOpponentEffectsOnOwnOne: (state, owner, _self, action) =>
        action.type === "negateOpponentEffectsOnOwnOne" &&
        state.players[owner].field.spirits.length + state.players[owner].field.ultimates.length > 0,
    // magicFreeUseFromHandOrTegamoto：手札/手元にコストを支払わずに使用できるマジックカードが1枚以上（F14。tegamoto.ts の候補抽出と共用）
    magicFreeUseFromHandOrTegamoto: (state, owner, _self, action) =>
        action.type === "magicFreeUseFromHandOrTegamoto" && magicFreeUseCandidates(state, owner, action).all.length > 0,
    // useMagicFromHand：手札にコストを支払って使用できるマジックカードが1枚以上（F5253-21）
    useMagicFromHand: (state, owner, _self, action) =>
        action.type === "useMagicFromHand" && useMagicFromHandCandidates(state, owner, action).length > 0,
    // kourinByEffect：1通り以上《煌臨》できるカードと重ね先の組がある（BS41 u09）
    kourinByEffect: (state, owner, self, action, _srcColors, _srcType, eventTarget) =>
        action.type === "kourinByEffect" && kourinByEffectViable(state, owner, self, action, eventTarget),
    // useAccel：効果で発揮・使用できる【アクセル】が1つ以上ある（BS42-X05-2）
    useAccel: (state, owner, self, action) =>
        action.type === "useAccel" && useAccelViable(state, owner, self, action),
    // useChangeFree：コストを支払わずに使用できる【チェンジ】が1枚以上ある（CB04-069-2）
    useChangeFree: (state, owner, self, action) =>
        action.type === "useChangeFree" && changeFreeCandidates(state, owner, self, action).length > 0,
}

// cost が「好きなだけ」のとき払える最大数（それ以外は undefined）
const anyCapacity = (state: GameState, owner: PlayerId, self: CardInstance | null, cost: EffectAction): number | undefined => {
    if (cost.type === "removeCores" && cost.count === "any") {
        return removeCoresAchievableCountForPay(state, owner, self, cost, undefined, undefined)
    }
    // moveCards の「好きなだけ」（count:"all"＋upTo）：いま動かせる枚数
    if (cost.type === "moveCards" && cost.upTo && typeof cost.count === "number" && cost.from === "hand" && cost.dest === "trash") {
        if (!canDiscardHand(state, owner)) return 0
        return Math.min(cost.count, moveCardCandidates(state, owner, opponentOf(owner), cost, undefined, self?.cardId).length)
    }
    if (cost.type === "moveCards" && cost.count === "all" && cost.upTo) {
        if (cost.from === "hand" && cost.dest === "trash" && !canDiscardHand(state, owner)) return 0
        return moveCardCandidates(state, owner, opponentOf(owner), cost, undefined, self?.cardId).length
    }
    // return の「好きなだけ」（F15。BSC16-039-1）：自分の場で filter に合う候補の体数。
    // 後半は払った体数ぶんオープンするので、デッキ枚数でも抑える（戻すスピリットは待機のままなのでデッキには入っていない）
    if (cost.type === "return" && cost.to === "deckBottom" && cost.count === "any" && cost.side === "own") {
        const candidates = ownSideBounceCandidates(state, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "deckTop").length
        return Math.min(candidates, state.players[owner].deck.length)
    }
    // destroy の「好きなだけ」（BS32-074-1・PB13-02）：自分の候補の体数。後半を解決しきれる数は
    // judgePay が probe（lastDestroyedCount）で絞る。破壊するスピリット自身はまだトラッシュに
    // 入っていないので、074 の後半の候補（トラッシュのスピリットカード）には数えられない（Q25428）
    if (cost.type === "destroy" && cost.side === "own" && cost.count === "any") {
        return ownSideDestroyCandidates(state, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter).length
    }
    if (cost.type === "toTegamoto" && cost.count === "any") {
        return Math.min(state.players[owner].hand.filter((id) => matchesPick(id, cost.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), undefined, state, owner, undefined, "hand")).length, cost.upTo ?? Infinity)
    }
    if (cost.type === "takeGrandwalkerCores" && cost.upTo === true) {
        const matches = matchingGrandwalkers(state, owner, cost.pick, self)
        if (matches.length === 0) return 0
        const takeables = matches.map((m) => grandwalkerTakeableCores(state, m.pid, m.inst, cost.to, owner, state.currentEffectSource))
        const maxByShare = cost.share === "spread" ? takeables.reduce((a, b) => a + b, 0) : Math.max(...takeables)
        return cost.count === "all" ? maxByShare : Math.min(cost.count, maxByShare)
    }
    return undefined
}

// 共有判定へ渡すサーバー文脈（解決中の一時状態と記録・継続効果の作り直しはサーバーが持つ。#1529 PR2）
function payJudgeCtx(state: GameState, owner: PlayerId, srcType: CardType | undefined, eventTarget?: string, activated = false): PayJudgeContext {
    return {
        ...(activated || state.currentEffectSource === undefined ? {} : { effectSource: state.currentEffectSource }),
        ...(eventTarget !== undefined ? { eventTarget } : {}),
        refreshContinuous: (board: Board) => refreshLevelAsOverrides(board as GameState),
        counted: (counter, self, base, countMax) => countedAmount(state, owner, opponentOf(owner), self, base, counter, srcType, countMax),
        movedProbe: (max, fn) => withMovedProbe(max, fn),
        burstBlocked: (burstCardId) => burstActivationBlockedFor(state, owner, burstCardId),
    }
}

// 判定表に無い type、または判定に落ちた場合は false。
// 起動 pay に現れる type の共有範囲は shared/rules/payResolve.ts が唯一の判定で、
// 範囲外（記録・相手の手札内容等を読む形）だけサーバー従来の判定表へ戻る
export const canPayResolve = (
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    eventTarget?: string,
): boolean => {
    if (payActionSupportedForShared(action, true) && !(action.type === "discard" && action.from === "deck")) {
        return canPayResolveShared(state, owner, self, action, srcColors, srcType, payJudgeCtx(state, owner, srcType, eventTarget))
    }
    const checker = CHECKERS[action.type]
    if (!checker) return false
    return checker(state, owner, self, action, srcColors, srcType, eventTarget)
}

// 成立しない最初の cost／then の理由を「〜ため」に続く形で返す。全部成立するなら null
export function unpayableReason(
    state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction,
    srcColors: Color[] | undefined, srcType: CardType | undefined, eventTarget?: string,
): string | null {
    if (payActionSupportedForShared(action, true) && !(action.type === "discard" && action.from === "deck")) {
        return unpayableReasonShared(state, owner, self, action, srcColors, srcType, payJudgeCtx(state, owner, srcType, eventTarget))
    }
    if (canPayResolve(state, owner, self, action, srcColors, srcType, eventTarget)) return null
    if (action.type === "sequence" || (action.type === "simultaneous" && !action.actions.some((a) => a.type === "destroy" && a.target === "self"))) {
        for (const a of action.actions) {
            const r = unpayableReason(state, owner, self, a, srcColors, srcType, eventTarget)
            if (r !== null) return r
        }
    }
    if (action.type === "if") {
        if (action.oncePerTurn !== undefined && self !== null && isOnceUsed(state, owner, self, { id: action.oncePerTurn }, "triggeredUsedTurn")) {
            return "このターンはすでに使っている"
        }
        if (action.cond === undefined) return unpayableReason(state, owner, self, action.then, srcColors, srcType, eventTarget)
    }
    if (action.type === "exhaust") {
        if (action.target === "self") return "このスピリットが疲労している"
        if (action.fieldMagicOnly) return "疲労させられる自分のフィールドのマジックカードがない"
        if (action.nexusOnly) return "疲労させられる自分のネクサスがない"
        return action.side === "own" ? "疲労させられる自分のスピリットがいない" : "疲労させられる相手のスピリットが指定数いない"
    }
    if (action.type === "moveCards") return moveCardsUnpayableReason(action)
    if (action.type === "destroy") return destroyUnpayableReason(action)
    if (action.type === "return" && action.to === "hand") return "手札に戻すスピリットがいない"
    if (action.type === "summon" && action.from === "hand") return summonUnpayableReason(action)
    return UNPAYABLE_REASONS[action.type] ?? "条件を満たさない"
}

// 【強襲】/【大強襲】/【超強襲】のネクサス疲労のコストか（代替支払い kyoshuAlternativePayGrant が効くのはこの形だけ。Q7115）
function isSoulDrivePay(action: Extract<EffectAction, { type: "pay" }>): boolean {
    return action.cost.type === "moveSoulCore" && action.cost.to === "removed"
}

function isKyoshuNexusPay(
    action: Extract<EffectAction, { type: "pay" }>,
): action is Extract<EffectAction, { type: "pay" }> & { limitByKeyword: "kyoshu" | "daikyoshu" | "chokyoshu" } {
    return action.limitByKeyword !== undefined && action.cost.type === "exhaust" && action.cost.nexusOnly === true
}

// 代替支払いのうち今払えるもの（発生源を self として cost の成立を見る。
// moveCards はトラッシュのネクサスカードの有無と手札を増やせない状態を、exhaust self は
// 「効果では疲労しない」も含めて既存の判定が見る）
function kyoshuPayableAlternatives(state: GameState, owner: PlayerId, action: Extract<EffectAction, { type: "pay" }>) {
    if (!isKyoshuNexusPay(action)) return []
    return kyoshuAlternativePays(state, owner, action.limitByKeyword).filter(({ source, effect }) =>
        canPayResolve(state, owner, source, effect.cost, instColors(source), getCard(source.cardId).type),
    )
}

// 代替 cost が発生源自身を対象にするか（P055 の exhaust target:"self"）。同じ文言の付与が複数あるとき、
// どちらで払うかで結果が変わるのはこの形だけなので、発生源の選択を聞くのはこのときだけ（#1207 差し戻し1）
function kyoshuCostTargetsSelf(cost: EffectAction): boolean {
    return "target" in cost && cost.target === "self"
}

// then が cost で動いたカードのコスト（sameCostAsLast／maxCostAsLast）を読むとき、cost で選べるカードを then が解決できるものに絞る
// （COST_MODEL §1：両方が完全に解決できるときだけ。cost を払った後でないと記録が無いので、then の判定は記録なしでは通らない）。
// 対応は then が相手のスピリットを destroy する形、cost が手札を見せる／自分のスピリットを破壊する形だけ
function narrowCostByLastRecord(state: GameState, owner: PlayerId, self: CardInstance | null, action: Extract<EffectAction, { type: "pay" }>, cost: EffectAction): EffectAction | "none" | null {
    const then = action.then
    // 「コスト合計がN以上になるように破壊」の下限は、相手のスピリットのコスト合計で頭打ち（Q24868）。相手0体なら払えない（Q4）
    if (then.type === "destroy" && typeof then.budget?.atLeast === "number") {
        if (cost.type !== "destroy" || cost.side !== "own") return null
        const oppSpirits = state.players[opponentOf(owner)].field.spirits
        if (oppSpirits.length === 0) return "none"
        const sum = oppSpirits.reduce((s, sp) => s + instBaseCost(sp), 0)
        return { ...cost, filter: { ...cost.filter, cost: { ...cost.filter?.cost, max: sum } } }
    }
    if (then.type !== "destroy" || then.side === "own" || then.filter === undefined) return null
    const same = then.filter.sameCostAsLast === true
    if (!same && then.filter.maxCostAsLast !== true) return null
    const opp = opponentOf(owner)
    const oppTargets = then.filter.kinds?.includes("ultimate") ? [...state.players[opp].field.spirits, ...state.players[opp].field.ultimates] : state.players[opp].field.spirits
    const costs = oppTargets
        .filter((s) => matchesTarget(state, opp, s, then.filter as unknown as ResolvedTargetFilter, self?.instanceId))
        .map((s) => instBaseCost(s))
    if (costs.length === 0) return "none"
    const axis = same ? { in: [...new Set(costs)] } : { min: Math.min(...costs) }
    if (cost.type === "revealHandCard") {
        const pick = cost.pick ?? {}
        return { ...cost, pick: same ? { ...pick, costIn: axis.in! } : { ...pick, cost: { ...(typeof pick.cost === "object" ? pick.cost : {}), min: axis.min! } } }
    }
    if (cost.type === "destroy" && cost.side === "own") {
        return { ...cost, filter: { ...cost.filter, cost: { ...cost.filter?.cost, ...axis } } }
    }
    return null
}

// pay の成立判定の本体（payHandler と skipUnpayablePay が共有する）。好きなだけ払う cost は then を解決しきれる最大数までしか選べない
// （2026-09-27 ユーザー確認）。skipThen：then を見ない（イベント対象が呼び出し側で分からないとき）
function coreCostVanishesSelf(
    state: GameState, owner: PlayerId, self: CardInstance, cost: EffectAction, srcType: CardType | undefined,
): boolean {
    if (cost.type === "moveSoulCore") {
        return soulCoreOnInstance(state.players[owner], self.instanceId) && self.cores - 1 < instMinLevelCores(self)
    }
    if (cost.type === "removeCores" && cost.target === "self" && cost.side === "own") {
        if (cost.count === "all") return true
        if (typeof cost.count === "number") {
            const need = cost.countCounter !== undefined
                ? countedAmount(state, owner, opponentOf(owner), self, cost.count, cost.countCounter, srcType)
                : cost.count
            return self.cores - need < instMinLevelCores(self)
        }
    }
    return false
}

// F37（BS34-060-2）：「ソウルコアを自分のトラッシュに置いたものとして発揮する」期間つきルールに当てはまるか
function soulCoreToTrashTreatedAsPaid(state: GameState, owner: PlayerId, self: CardInstance | null, cost: EffectAction): boolean {
    if (cost.type !== "moveSoulCore" || cost.to !== "trash" || self === null) return false
    const card = getCard(self.cardId)
    if (instKind(self) !== "spirit") return false
    return timedPlayerRules(state, owner).some((r) => r.type === "treatSoulCorePaidToTrashForPid" && card.name.includes(r.nameContains))
}

function judgePay(
    state: GameState, owner: PlayerId, self: CardInstance | null, action: Extract<EffectAction, { type: "pay" }>,
    srcColors: Color[] | undefined, srcType: CardType | undefined, eventTargetId?: string, skipThen = false, activated = false,
): { cost: EffectAction; reason: string | null } {
    // 共有範囲（起動 pay の type・形）は共有判定が唯一の実装。強襲・ソウルドライブの代替支払いと範囲外だけ従来判定
    if (
        !isKyoshuNexusPay(action) &&
        !isSoulDrivePay(action) &&
        !action.grandwalkerCoresTreatedAsPaid &&
        payActionSupportedForShared(action.cost, true) &&
        payActionSupportedForShared(action.then, true)
    ) {
        return judgePayShared(state, owner, self, action, srcColors, srcType, payJudgeCtx(state, owner, srcType, eventTargetId, activated), skipThen)
    }
    // コストの破壊は、破壊されないネクサスを候補から外す（Q1711）。印は払う側のハンドラも読む
    let c: EffectAction =
        action.cost.type === "destroy" && action.cost.nexus === "only"
            ? { ...action.cost, asCost: true }
            : action.cost.type === "moveKourinOrigin"
              ? { ...action.cost, asCost: true }
              : action.cost
    const narrowed = narrowCostByLastRecord(state, owner, self, action, c)
    if (narrowed !== null) {
        if (narrowed === "none") return { cost: c, reason: action.then.type === "activateBurstIgnoringCondition" ? "発動できるバーストがない" : "破壊する相手のスピリットがいない" }
        c = narrowed
        skipThen = true
    }
    if (action.costOnly) skipThen = true
    // revealOpen をコストにするとき、then はオープンした中身で決まるため事前判定しない（skipThen と同じ扱い。BS28-034-1）
    if (action.cost.type === "revealOpen") skipThen = true
    if (isKyoshuNexusPay(action) && self !== null && c.type === "exhaust" && c.nexusOnly) {
        const gwInc = kyoshuIncludesGrandwalker(state, owner, self, action.limitByKeyword)
        if (gwInc !== null) {
            c = gwInc.excludeIds.length > 0 ? { ...c, includeGrandwalker: true, excludeGrandwalkerIds: gwInc.excludeIds } : { ...c, includeGrandwalker: true }
        }
    }
    // 【小界放】等で【神技】を「コアをボイドに置いたものとして」発揮するとき、コストが
    // sequence（grandwalkerCores＋手札破棄等、BS45-X07【神技：3】）でも grandwalkerCores 分は
    // 判定・支払いの両方から外す。残りのコスト（手札破棄等）は通常どおり払う
    if (action.grandwalkerCoresTreatedAsPaid === true && c.type === "sequence") {
        const rest = c.actions.filter((a) => a.type !== "grandwalkerCores")
        c = rest.length === 0 ? { type: "noop" } : { ...c, actions: rest }
    }
    const soulPaidAsIf = soulCoreToTrashTreatedAsPaid(state, owner, self, c)
    const kaihouPaidAsIf = kaihouCoreTreatedAsPaid(state, owner, c)
    const canPaySoulRewrite = canPaySelfSoulCoreRewrite(state, owner, self, c, soulPaidAsIf)
    const gwSkillPaidAsIf = action.grandwalkerCoresTreatedAsPaid === true && c.type === "grandwalkerCores"
    // 「Nコスト支払う」はリザーブ＋フィールドのコアから払える。疲労で肩代わりできるネクサスがあれば、その分は払う数から引く
    if (soulPaidAsIf || gwSkillPaidAsIf || kaihouPaidAsIf) {
        // コアを置いたものとして扱うのでコストの成立判定は不要
    } else if (isReserveToll(c)) {
        const assist = effectCostDiscountNexus(state, owner, self?.cardId)
        if (costPayPlan(state, owner, Math.max(0, c.count - (assist?.amount ?? 0)), undefined, false) === null) return { cost: c, reason: UNPAYABLE_REASONS.removeCores ?? "コアが足りない" }
    } else if (isKyoshuNexusPay(action) && action.kyoshuPayVia !== undefined && action.kyoshuPayVia !== "nexus" && !("pickLabel" in action.kyoshuPayVia)) {
        // 支払い方を選んだ後の再判定（#1205 承認時の注意1）：選んだ代替が今も払えなければ不発。
        // 強襲の回数はこの判定を通った後にだけ減らす（payHandler）
        const via = action.kyoshuPayVia
        const grant = kyoshuAlternativePays(state, owner, action.limitByKeyword).find(
            ({ source, effect }) => source.instanceId === via.instanceId && effect.id === via.effectId,
        )
        if (!grant) return { cost: c, reason: "強襲の代替支払いが使えない" }
        const altReason = unpayableReason(state, owner, grant.source, grant.effect.cost, instColors(grant.source), getCard(grant.source.cardId).type)
        if (altReason !== null) return { cost: c, reason: altReason }
    } else if (isSoulDrivePay(action) && action.soulDrivePayVia !== undefined && action.soulDrivePayVia !== "soulCore") {
        const viaId = action.soulDrivePayVia.instanceId
        const alt = soulDriveAltPayCandidates(state, owner, self).find((a) => a.source.instanceId === viaId)
        if (!alt) return { cost: c, reason: "ソウルドライブの代替支払いが使えない" }
    } else {
        // 強襲・ソウルドライブは通常コストか代替支払いのどちらかが払えれば成立する。
        // どちらも払えなければ通常 cost の理由で不発にする
        const costReason = unpayableReason(state, owner, self, c, srcColors, srcType)
        const hasSoulDriveAlt = isSoulDrivePay(action) && action.soulDrivePayVia !== "soulCore" && soulDriveAltPayCandidates(state, owner, self).length > 0
        if (costReason !== null && !canPaySoulRewrite && !hasSoulDriveAlt && (action.kyoshuPayVia === "nexus" || kyoshuPayableAlternatives(state, owner, action).length === 0)) {
            return { cost: c, reason: costReason }
        }
    }
    // コアを動かして自身が消滅しても発揮はできるが、then が自身にだけ掛かるときは掛ける相手がいなくなるので払えない（F14）
    if (!skipThen && !soulPaidAsIf && !canPaySoulRewrite && self && coreCostVanishesSelf(state, owner, self, c, srcType) && (action.then.type === "renjin" || ("target" in action.then && action.then.target === "self"))) {
        return { cost: c, reason: "効果を受けるこのスピリットが消滅する" }
    }
    // 「この効果発揮後、〜することで、この効果をもう1度だけ発揮する」：払った後の Lv が thenLevels を満たさなければ払えない（BS34-046-2）
    if (!skipThen && !soulPaidAsIf && !canPaySoulRewrite && self && action.thenLevels !== undefined) {
        const delta = c.type === "moveSoulCore" && soulCoreOnInstance(state.players[owner], self.instanceId) ? 1 : 0
        const lvAfter = currentLevel({ ...self, cores: Math.max(0, self.cores - delta) }).level
        if (!action.thenLevels.includes(lvAfter)) {
            return { cost: c, reason: "コストを支払うと効果を発揮できるLvを満たさなくなる" }
        }
    }
    // then がソウルコアの置き先を要るとき：置き先候補のうち then を解決できる組が1つでもあれば成立
    if (needsPaidDestination(action.then) && !skipThen) {
        const ok = paidDestinationCandidates(state, owner, self, c, action.then, srcColors, srcType, eventTargetId).length > 0
        return {
            cost: c,
            reason: ok ? null : action.then.type === "destroy" ? "破壊する相手のスピリットがいない" : action.then.type === "refresh" ? "回復させる対象がいない" : "条件を満たすスピリットがいない",
        }
    }
    // then がソウルコアの移し元のコストを要るとき：移し元の今のコストを上限にして then が解決できるかを見る
    if (needsPaidSource(action.then) && !skipThen) {
        const src = paidSourceInstance(state, owner, self, c)
        const ok = src !== undefined && canPayResolve(state, owner, self, bindPaidSourceCost(action.then, instBaseCost(src)), srcColors, srcType, eventTargetId)
        return {
            cost: c,
            reason: ok ? null : action.then.type === "destroy" ? "破壊する相手のスピリットがいない" : "条件を満たすスピリットがいない",
        }
    }
    // cost の combineOwnBrave で合体させたホストを then の refresh(filter.lastTarget) へ渡す形（BSC25-049）。
    // 回復できない効果（cantRefresh）を受けたホストは選べない（Q26174。疲労状態の限定は cost.hostFilter.rested で行う）
    if (!skipThen && c.type === "combineOwnBrave" && action.then.type === "refresh" && action.then.filter?.lastTarget === true) {
        const refreshable = (s: CardInstance) => srcType === undefined || !refreshBlockedByRule(state, owner, s, { by: "effect", sourceType: srcType })
        const hostIdSet = new Set<string>()
        for (const brave of combineOwnBraveFilteredCandidates(state, owner, c)) {
            for (const hostId of combineOwnBraveHostIds(state, owner, brave, c, self)) {
                const host = battlers(state.players[owner]).find((sp) => sp.instanceId === hostId)
                if (host !== undefined && refreshable(host)) hostIdSet.add(hostId)
            }
        }
        const hostIds = [...hostIdSet]
        if (hostIds.length === 0) return { cost: c, reason: "回復させる対象がいない" }
        return {
            cost: {
                ...c,
                hostFilter: {
                    ...c.hostFilter,
                    instanceIn: c.hostFilter?.instanceIn !== undefined ? c.hostFilter.instanceIn.filter((id) => hostIdSet.has(id)) : hostIds,
                },
            },
            reason: null,
        }
    }
    // then が払ったスピリットの値を要るとき：払える個体のうち then を解決できるものが1体でもいれば成立（値は解決時に入る）
    if (needsPaidSpirit(action.then) && !skipThen) {
        const ok = paidSpiritCandidates(state, owner, self, c, action.then, srcColors, srcType).length > 0
        return { cost: c, reason: ok ? null : action.then.type === "activateBurstIgnoringCondition" ? "発動できるバーストがない" : "条件を満たすスピリットがいない" }
    }
    // takeGrandwalkerCores(share:"one") → useGrandwalkerSkill：コア移動後の Lv で発揮できる【神技】がある創界神が1つ以上あれば成立
    if (c.type === "takeGrandwalkerCores" && c.share === "one" && action.then.type === "useGrandwalkerSkill" && !skipThen) {
        const ok = grandwalkerSkillCandidates(state, owner, self, c, srcType, action.then.treatedCount).length > 0
        return { cost: c, reason: ok ? null : "【神技】を発揮できる創界神ネクサスがいない" }
    }
    // takeGrandwalkerCores(share:"one") → useGrandwalkerDomain：コア移動後の Lv で発揮できる【神域】がある創界神が1つ以上あれば成立（FP18-1）
    if (c.type === "takeGrandwalkerCores" && c.share === "one" && action.then.type === "useGrandwalkerDomain" && !skipThen) {
        const ok = grandwalkerDomainCandidates(state, owner, self, c, action.then, eventTargetId, srcType).length > 0
        return { cost: c, reason: ok ? null : "【神域】を発揮できる創界神ネクサスがいない" }
    }
    // cost の moveCards(trash→hand, upTo+minCount) → then の summon(minusPerLastMoved)（CB05-054-e1）：
    // 召喚コストを払える最小の戻し枚数を求め、対話時にそれ未満で打ち切れないよう minCount を引き上げる
    if (
        !skipThen &&
        c.type === "moveCards" &&
        c.from === "trash" &&
        c.dest === "hand" &&
        c.upTo === true &&
        "minCount" in c &&
        c.minCount !== undefined &&
        action.then.type === "moveCards" &&
        (action.then.dest === "summon" || action.then.dest === "summonOrPlace") &&
        typeof action.then.pay === "object" &&
        "minusPerLastMoved" in action.then.pay
    ) {
        const targetCardId = action.then.onlyCardIds?.[0] ?? self?.cardId
        if (targetCardId === undefined) return { cost: c, reason: "条件を満たさない" }
        const minNeeded = minTrashReturnCountForSummon(state, owner, targetCardId, c, action.then)
        if (minNeeded === null) return { cost: c, reason: "召喚に必要なコアが足りません" }
        return { cost: { ...c, minCount: Math.max(c.minCount, minNeeded) }, reason: null }
    }
    // cost の moveSoulCore(to:"instance") でソウルコアを置いたスピリットに then の timedEffect(target:"lastTargets") を掛ける形（BS46-CP02-e2）
    if (
        !skipThen &&
        action.then.type === "timedEffect" &&
        action.then.target === "lastTargets" &&
        ((c.type === "moveSoulCore" && c.to === "instance") ||
            (c.type === "sequence" && c.actions.some((x) => x.type === "moveSoulCore" && x.to === "instance")))
    ) {
        return { cost: c, reason: null }
    }
    // 自分のデッキ破棄＋自分のドローの「ことで」同時処理（Q23110・BS52-X07）
    if (!skipThen && c.type === "discard" && c.from === "deck" && c.side === "own" && !c.asMany && !c.upTo && c.countCounter === undefined && action.then.type === "draw" && action.then.side !== "opponent" && action.then.countCounter === undefined && state.players[owner].deck.length < c.count + action.then.count) return { cost: c, reason: "デッキの枚数が足りない" }
    const thenReason = (): string | null => skipThen ? null : unpayableReason(state, owner, self, action.then, srcColors, srcType, eventTargetId)
    const capacity = anyCapacity(state, owner, self, c)
    if (capacity === undefined) return { cost: c, reason: thenReason() }
    if (skipThen) return { cost: c, reason: null }
    const thenOk = (): boolean => canPayResolve(state, owner, self, action.then, srcColors, srcType, eventTargetId)
    let max = capacity
    const minProbe = c.type === "takeGrandwalkerCores" ? 1 : 0
    while (max >= minProbe && !withMovedProbe(max, thenOk)) max--
    if (max < minProbe) return { cost: c, reason: thenReason() ?? "条件を満たさない" }
    c = (c.type === "moveCards" && c.dest !== "kimeraCards") || c.type === "takeGrandwalkerCores" ? { ...c, count: max } : ({ ...c, anyMax: max } as EffectAction)
    return { cost: c, reason: null }
}

// 使用・起動の前に、最上位の pay が成立するかを見る（理由は「〜ため」に続く形。成立するなら null）。self はマジックなら null
// else がある pay は、コストを払えない・断ったときも else 側を解決できるので、コスト不足で使用不可にしない（BS49-092 等）
export function unpayablePayReason(state: GameState, owner: PlayerId, action: Extract<EffectAction, { type: "pay" }>, source: CardData, self: CardInstance | null = null, activated = false): string | null {
    if (action.else !== undefined) return null
    const skipThen = JSON.stringify(action.then).includes('"eventTargetOnly"') || JSON.stringify(action.then).includes('"destroyedGroup"')
    const colors = self !== null && source.nexusKind === "grandwalker" ? instColors(self) : source.colors
    return judgePay(state, owner, self, action, colors, source.type, undefined, skipThen, activated).reason
}

// chooseActionMode viableOnly（「Aする。または、Bする」）の提示絞り用。成立するモードの番号を返す。
// pay 1つだけのモードは judgePay（cost と then の両方）、それ以外は canPayResolve で見る
// （BSC15-X01 の支払い選択を、BSC16-036・038 の「または／かわりに」へ一般化）
export function viableModeIndexes(
    state: GameState, owner: PlayerId, self: CardInstance | null,
    action: Extract<EffectAction, { type: "chooseActionMode" }>,
    srcColors: Color[] | undefined, srcType: CardType | undefined,
): number[] | null {
    if (!action.viableOnly) return null
    if (action.modes.every((m) => m.actions.every((a) => a.type === "pay" ? payActionSupportedForShared(a.cost, true) && payActionSupportedForShared(a.then, true) : payActionSupportedForShared(a, true)))) {
        return viableModeIndexesShared(state, owner, self, action, srcColors, srcType, payJudgeCtx(state, owner, srcType))
    }
    return action.modes.flatMap((m, i) => {
        const modeColors = m.colorless ? [] : srcColors
        const only = m.actions.length === 1 ? m.actions[0]! : null
        const ok = only?.type === "pay"
            ? judgePay(state, owner, self, only, modeColors, srcType).reason === null
            : canPayResolve(state, owner, self, { type: "sequence", actions: m.actions }, modeColors, srcType)
        return ok ? [i] : []
    })
}

// 任意（optional）の誘発が出す「発動しますか？」の前に呼ぶ。最上位が pay で成立しないなら、確認を出さずに理由つきで不発にして true を返す
// （2026-10-02 ユーザー確認）。イベント対象を then に使う書き方は対象がここでは分からないので、cost だけを見る
// onceRevert の巻き戻し一式：「ターンに1回」と「ゲームに1回：同名」の両方を戻す
function revertOnceRevert(state: GameState, once: { instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string } }): void {
    const src = findInstanceAnywhere(state, once.instanceId)
    if (src) revertOncePerTurn(state, src, once.effectId)
    revertDestroyGroupUsage(state, once.instanceId, once.effectId)
    if (once.oncePerGameName) {
        const p = state.players[once.oncePerGameName.pid]
        if (p.usedOncePerGameNames) p.usedOncePerGameNames = p.usedOncePerGameNames.filter((n) => n !== once.oncePerGameName!.name)
    }
}

export function skipUnpayablePay(state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction, sourceName: string): boolean {
    // if（cond なし＝oncePerTurn の枠だけ）で包んだ pay（LM18-05・FP18-3）：使用済み・払えないなら確認を出さない
    if (action.type === "if" && action.cond === undefined) {
        if (action.oncePerTurn !== undefined && self !== null && isOnceUsed(state, owner, self, { id: action.oncePerTurn, ...(action.onceScope ? { onceScope: action.onceScope } : {}) }, "triggeredUsedTurn")) {
            log(state, `${sourceName}：このターンはすでに使っている。`)
            state.effectFizzled = true
            return true
        }
        return skipUnpayablePay(state, owner, self, action.then, sourceName)
    }
    // コストを中で払う action（pay に移していないもの）も、払えないなら確認を出さない
    if (action.type === "reviveLastDestroyedNexus") {
        const reason = reviveLastDestroyedNexusBlockReason(state, owner, self, action)
        if (reason === null) return false
        log(state, unpayableLine(sourceName, reason))
        state.effectFizzled = true
        const once = (action as { onceRevert?: { instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string } } }).onceRevert
        if (once) revertOnceRevert(state, once)
        return true
    }
    // 「〜できる」の召喚は、召喚できるカードが1枚もないなら確認を出さない（2026-10-02 ユーザー決定の「発動できないなら聞かない」。
    // 判定を書いたのはこの2種と pay だけ）
    const isSummonOne = (a: EffectAction): boolean => (a.type === "summon" && a.from === "hand") || (a.type === "moveCards" && a.dest === "summon")
    // 手札/トラッシュのように置き場ごとに1つずつ書いたモード選択（P14-X05）は、どのモードも召喚できないときだけ確認を出さない
    const modes = action.type === "chooseActionMode" && action.modes.every((m) => m.actions.length === 1 && isSummonOne(m.actions[0]!)) ? action.modes.map((m) => m.actions[0]!) : null
    if (modes !== null) {
        const srcType = self ? getCard(self.cardId).type : undefined
        if (modes.some((m) => canPayResolve(state, owner, self, m, undefined, srcType))) return false
        log(state, unpayableLine(sourceName, costReasonOf(modes[0]!)))
        state.effectFizzled = true
        return true
    }
    if (isSummonOne(action)) {
        const srcType = self ? getCard(self.cardId).type : undefined
        if (canPayResolve(state, owner, self, action, undefined, srcType)) return false
        log(state, unpayableLine(sourceName, costReasonOf(action)))
        state.effectFizzled = true
        return true
    }
    if (action.type === "kourinByEffect" && !kourinByEffectViable(state, owner, self, action)) {
        log(state, unpayableLine(sourceName, costReasonOf(action)))
        state.effectFizzled = true
        return true
    }
    // モード選択（chooseActionMode viableOnly）：どのモードも成立しなければ確認を出さず不発
    if (action.type === "chooseActionMode" && action.viableOnly) {
        const srcColors = self ? instColors(self) : undefined
        const srcType = self ? getCard(self.cardId).type : undefined
        const payable = viableModeIndexes(state, owner, self, action, srcColors, srcType)
        if (payable === null || payable.length > 0) return false
        const first = action.modes[0]?.actions[0]
        const reason = first?.type === "pay" ? judgePay(state, owner, self, first, srcColors, srcType).reason : null
        log(state, unpayableLine(sourceName, reason ?? "コストを支払えない"))
        state.effectFizzled = true
        return true
    }
    if (action.type !== "pay" || action.confirmed || action.else !== undefined) return false
    const skipThen = JSON.stringify(action.then).includes('"eventTargetOnly"') || JSON.stringify(action.then).includes('"destroyedGroup"')
    const srcColors = self ? instColors(self) : undefined
    const srcType = self ? getCard(self.cardId).type : undefined
    const reason = judgePay(state, owner, self, action, srcColors, srcType, undefined, skipThen).reason
    if (reason === null) return false
    log(state, unpayableLine(sourceName, reason))
    state.effectFizzled = true
    if (action.onceRevert) revertOnceRevert(state, action.onceRevert)
    return true
}

// 木の中の pay すべてに内部欄を付けた写しを返す（元は変えない）。
// confirmed：発動の確認（マジック使用・起動・バースト・任意効果）を済ませた経路から入る action に掛け、二重に聞かないようにする（COST_MODEL.md §10）
// onceRevert：確認を断った／押したが不発のとき「ターンに1回」の消費を戻す先（2026-10-01 ユーザー確認）。消費した側（誘発の解決）が付ける
// skipRevealOpenConfirmed：revealOpen をコストにする pay だけ confirmed を付けない。バースト発動の確認ではオープンを済ませたことにせず、
// 解決時に「オープンするか」を聞く（BS28-034-1）。requestActivationConfirm 経由の再入では skip しない（confirmed を付けないと確認が無限に繰り返す）
export function markPays(
    action: EffectAction,
    fields: { confirmed?: true; grandwalkerCoresTreatedAsPaid?: true; onceRevert?: { instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string } } },
    skipRevealOpenConfirmed = false,
): EffectAction {
    // lead：使うと決めた時点で払うことも決まる、先頭の pay か。sequence の2つ目以降と pay の then の中は別の選択なので、確認済みにせず解決のときに聞く
    // （「さらに、〜することで」が聞かれずに払われていた。BS45-RV010。2026-12-27）
    const walk = (v: unknown, lead: boolean): unknown => {
        if (Array.isArray(v)) return v.map((x) => walk(x, lead))
        if (v !== null && typeof v === "object") {
            const out: Record<string, unknown> = {}
            const isPay = (v as { type?: unknown }).type === "pay"
            for (const [k, x] of Object.entries(v)) {
                // modes は選んだこと自体が払う決定なので、中の先頭は確認済みにする（BSC30-X04）
                out[k] = k === "actions" && Array.isArray(x) ? x.map((a, i) => walk(a, lead && i === 0)) : walk(x, k === "modes" || (lead && !(isPay && k === "then")))
            }
            if (isPay && ((out.tax === undefined && out.confirmAtResolve !== true && out.chooser !== "opponent") || out.confirmed === true)) {
                const cost = out.cost as { type?: string; count?: unknown } | undefined
                const { confirmed, ...rest } = fields
                // 「好きなだけ」は0個を選べば払わずに済むので、重ねて聞かない
                const decided = lead || cost?.count === "any" || out.confirmed === true
                if (!(skipRevealOpenConfirmed && cost?.type === "revealOpen")) Object.assign(out, rest, decided && confirmed ? { confirmed } : {})
            }
            return out
        }
        return v
    }
    return walk(action, true) as EffectAction
}

export function markPayConfirmed(action: EffectAction): EffectAction {
    return markPays(action, { confirmed: true }, true)
}

export function markGrandwalkerCoresTreatedAsPaid(action: EffectAction): EffectAction {
    return markPays(action, { confirmed: true, grandwalkerCoresTreatedAsPaid: true }, true)
}

// 発生源（sourceCardId）が team を持つ効果の「Nコスト支払う」を、疲労して肩代わりできるネクサス（〔重複不可〕なので回復状態の先頭の1つだけ）
export function effectCostDiscountNexus(state: GameState, owner: PlayerId, sourceCardId: string | undefined): { nexus: CardInstance; amount: number } | null {
    return effectCostDiscountNexusShared(state, owner, sourceCardId)
}

// 「Nコスト支払う」の形（リザーブからトラッシュへ決まった数）だけが肩代わりの対象
const isReserveToll = isReserveTollShared

// pay.oncePerTurn の枠の键となる効果 idを、発生源カードの効果木からこの pay と同じ cost/then の節を探して得る
// ブレイヴが付ける効果は発生源（self）がホストなので、合体しているブレイヴのカードの効果木も探す
function oncePayEffectId(cardIds: string[], action: Extract<EffectAction, { type: "pay" }>): string | undefined {
    // 解決中に足す印（【連鎖】の rensa、アタック時の効果の fromOnAttack）は形に入れない（データ側には無い）
    const shapeOf = (cost: unknown, then: unknown) => JSON.stringify({ cost, then }, (k, x) => (k === "rensa" || k === "fromOnAttack" ? undefined : x))
    const shape = shapeOf(action.cost, action.then)
    for (const effect of cardIds.flatMap((id) => getCard(id).effects)) {
        let hit = false
        const walk = (v: unknown): void => {
            if (hit || v === null || typeof v !== "object") return
            if (Array.isArray(v)) {
                for (const x of v) walk(x)
                return
            }
            const o = v as Record<string, unknown>
            if (o["type"] === "pay" && o["oncePerTurn"] === true && shapeOf(o["cost"], o["then"]) === shape) {
                hit = true
                return
            }
            for (const x of Object.values(o)) walk(x)
        }
        walk(effect)
        if (hit) return effect.id
    }
    return undefined
}

const payHandler: ActionHandler<"pay"> = (ctx, action) => {
    const { state, owner, self, srcColors, srcType, sourceName, sourceCardId } = ctx
    // 「そのスピリット」＝イベント対象は then にだけ渡す（cost は自分の場から払うもの）。確認で止まると ctx から落ちるので行動に持たせる
    const kyoshuAlt = isKyoshuNexusPay(action)
    const paidMode = needsPaidSpirit(action.then)
    const destinationMode = needsPaidDestination(action.then)
    const sourceMode = needsPaidSource(action.then)
    const grandwalkerSkillMode = action.cost.type === "takeGrandwalkerCores" && action.cost.share === "one" && action.then.type === "useGrandwalkerSkill"
    const grandwalkerDomainMode = action.cost.type === "takeGrandwalkerCores" && action.cost.share === "one" && action.then.type === "useGrandwalkerDomain"
    // 置き先を選ぶ再入では ctx.targetInstanceId が選んだ置き先なので、イベント対象と混ぜない
    const eventTargetId = action.eventTargetId ?? (kyoshuAlt || paidMode || destinationMode || grandwalkerSkillMode || action.paidChoosing === true ? undefined : ctx.targetInstanceId)
    const fizzle = (message: string): void => {
        log(state, message)
        state.effectFizzled = true
        // 確認を挟んで再開した後の不発は、誘発側の effectFizzled の巻き戻しが既に通り過ぎているのでここで戻す
        if (action.onceRevert) revertOnceRevert(state, action.onceRevert)
    }
    // FC2-1b（beforeKeywordPay）：割り込みの解決後に再開したとき、発生源が消滅等で場を離れていれば不発（CB02-057-4 Q12996）
    if (action.beforeKeywordPayDone === true && (!self || !findBattler(state.players[owner], self.instanceId) || self.waiting?.kind === "destroy" || self.waiting?.kind === "vanish")) {
        fizzle(`${sourceName}：発生源が場を離れたため効果を発揮できなかった。`)
        return
    }
    // 【強襲】/【大強襲】：回数切れは確認も出さず何も起きない。払えない場合は一般則（下の judge）で確認の前に不発にする
    let kyoshuUsed = 0
    const kyoshuKw = action.limitByKeyword === "kyoshu" || action.limitByKeyword === "daikyoshu" ? action.limitByKeyword : undefined
    const kyoshuLabel = kyoshuKw === "daikyoshu" ? "大強襲" : "強襲"
    if (kyoshuKw !== undefined) {
        const limit = self ? kyoshuLimitOf(state, owner, self, kyoshuKw) : 0
        kyoshuUsed = self ? kyoshuUsedOf(state, self, kyoshuKw) : 0
        if (!self || kyoshuUsed >= limit) {
            log(state, `${sourceName}：【${kyoshuLabel}】を発動できる状態でないため何もしなかった。`)
            return
        }
    }
    // pay.oncePerTurn（BS21_PLAN §2 の5）：【強襲】と同じ中身だが【強襲】として数えない回数制限。
    // 枠は発生源の個体×効果 id で数える。効果 id は action には載らないので、カードの効果木から
    // この pay と同じ cost/then の節を探して得る（確認の再入や markPays で action は写しになるが
    // cost/then の中身と键順は変わらない）
    let payOnceKey: string | undefined
    if (action.oncePerTurn === true) {
        payOnceKey = oncePayEffectId(
            [ctx.sourceCardId ?? self?.cardId, ...(self ? bravesOf(state.players[owner], self).map((b) => b.cardId) : [])].filter((id): id is string => id !== undefined),
            action,
        )
        if (!self || payOnceKey === undefined || isOnceUsed(state, owner, self, { id: payOnceKey }, "triggeredUsedTurn")) {
            log(state, `${sourceName}：ターンに1回までのため発動しなかった。`)
            return
        }
    }
    // 確認で「発動する」を押した後の不発は、発動した扱い（【相手の『召喚時』発揮後】が反応する。2026-10-03 ユーザー確認）。
    // ただし支払い待ちを断ったとき（#1118）は発動しなかった扱いに戻すので、付ける前の値を控える
    const summonWasResolved = self ? state.summonEffectSources?.find((src) => src.instanceId === self.instanceId)?.resolved : undefined
    if (action.confirmed && self) markSummonEffectResolved(state, self)
    // 税（effectTax.ts）の確認文・不発ログは、税の発生源と、効果を止められるカードの名前で出す
    const unpaidLine = (reason: string): string =>
        action.tax ? `${action.tax.source}：${reason}ため、${action.tax.target}の効果を発揮できなかった。` : unpayableLine(sourceName, reason)
    let cost = action.cost
    // 強襲の支払い方の選択結果。option 選択の答えは文言で来る（文言は付与の種類ごとに1つにまとめる）。
    // 同じ文言の付与が2つ以上あり cost が発生源自身を対象にする（P055）ときは、続けて発生源を
    // 対象選択で聞く（kyoshuPickLabel）。答えは kyoshuPayVia（instanceId/effectId）に入れて運ぶ。
    // トラッシュのカードを戻す BS32-051 のように結果が同じものは先頭の付与で払う（#1207 差し戻し1）
    let kyoshuVia: "nexus" | { instanceId: string; effectId: string } | undefined =
        action.kyoshuPayVia === undefined || action.kyoshuPayVia === "nexus" || !("pickLabel" in action.kyoshuPayVia)
            ? action.kyoshuPayVia
            : undefined
    let kyoshuPickLabel: string | undefined
    if (kyoshuAlt && action.kyoshuPayVia !== undefined && action.kyoshuPayVia !== "nexus" && "pickLabel" in action.kyoshuPayVia) {
        // 発生源の選択から戻ってきた：選んだ個体の付与で払う
        const label = action.kyoshuPayVia.pickLabel
        const grant = kyoshuAlternativePays(state, owner, action.limitByKeyword).find(
            ({ source, effect }) => effect.payLabel === label && source.instanceId === ctx.targetInstanceId,
        )
        if (grant) kyoshuVia = { instanceId: grant.source.instanceId, effectId: grant.effect.id }
        else kyoshuPickLabel = label
    }
    if (kyoshuAlt && kyoshuVia === undefined && kyoshuPickLabel === undefined && ctx.chosenOption !== undefined) {
        if (ctx.chosenOption === "ネクサスを疲労させる") kyoshuVia = "nexus"
        else {
            const grants = kyoshuPayableAlternatives(state, owner, action).filter(({ effect }) => effect.payLabel === ctx.chosenOption)
            const first = grants[0]
            if (first) {
                if (grants.length >= 2 && grants.every(({ effect }) => kyoshuCostTargetsSelf(effect.cost)) && state.interactiveTargets) {
                    kyoshuPickLabel = ctx.chosenOption
                } else {
                    kyoshuVia = { instanceId: first.source.instanceId, effectId: first.effect.id }
                }
            }
        }
    }
    const judge = () => {
        const { kyoshuPayVia: _via, ...rest } = action
        return judgePay(state, owner, self, kyoshuVia === undefined ? rest : { ...rest, kyoshuPayVia: kyoshuVia }, srcColors, srcType, eventTargetId)
    }
    // 聞く前に成立しないなら確認を出さずに不発（2026-10-02 ユーザー確認。COST_MODEL §10 の「払えなくても確認は出る」を改訂）。
    // confirmed は発動の確認を済ませた経路なので、ここでは不発にしても確認の後の不発として扱う
    if (state.interactiveTargets && !action.confirmed) {
        const pre = judge()
        if (pre.reason !== null) {
            if (action.else !== undefined) {
                ctx.resolve(action.else)
                return
            }
            fizzle(unpaidLine(pre.reason))
            return
        }
        // 税・confirmAtResolve・chooser:"opponent" は外側の markPays では確認済みにならないので、ここで自分に印を付ける（対象つきのマジックでも同じ）
        const resume = { ...action, ...(eventTargetId !== undefined ? { eventTargetId } : {}), ...(action.tax || action.confirmAtResolve || action.chooser === "opponent" ? { confirmed: true as const } : {}) }
        const { prompt, accept } = payConfirmText(state, owner, sourceName, action, soulCoreToTrashTreatedAsPaid(state, owner, self, action.cost))
        requestActivationConfirm(
            state,
            owner,
            prompt,
            resume,
            self,
            action.onceRevert,
            {
                sourceCardId,
                ...(action.chooser === "opponent" ? { chooserPid: opponentOf(owner) } : {}),
                ...(action.else !== undefined ? { declineAction: action.else } : {}),
            },
            accept,
        )
        return
    }
    const verdict = judge()
    if (verdict.reason !== null) {
        if (action.else !== undefined) {
            ctx.resolve(action.else)
            return
        }
        fizzle(unpaidLine(verdict.reason))
        return
    }
    // FC2-1b：キーワード付き pay のコスト実行直前に割り込み（beforeKeywordPay）を発火する（CB02-057-4 Q12996・Q12997）
    if (action.resolvedKeyword !== undefined && action.beforeKeywordPayDone !== true && self !== null) {
        const oppPid = opponentOf(owner)
        const beforeItems: CollectedTrigger[] = []
        fireFieldEventTriggers(state, oppPid, "beforeKeywordPay", { pid: owner, inst: self }, undefined, self.instanceId, undefined, { keyword: action.resolvedKeyword }, undefined, undefined, undefined, true, beforeItems)
        fireFieldEventTriggers(state, owner, "beforeKeywordPay", { pid: owner, inst: self }, undefined, self.instanceId, undefined, { keyword: action.resolvedKeyword }, undefined, undefined, undefined, true, beforeItems)
        if (beforeItems.length > 0) {
            const resumePay: ResumeFrame = {
                kind: "action",
                selfInstanceId: self.instanceId,
                actorPid: owner,
                action: { ...action, confirmed: true, beforeKeywordPayDone: true },
                ...(sourceCardId !== undefined ? { sourceCardId } : {}),
                ...(eventTargetId !== undefined ? { targetInstanceId: eventTargetId } : {}),
                ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
            }
            const settleFrame: ResumeFrame = {
                kind: "action",
                selfInstanceId: null,
                actorPid: owner,
                action: { type: "settleDerived" },
            }
            resolveInOrder(state, beforeItems, {
                skip: (i) => i.skip?.() === true,
                resolve: (i) => i.run(),
                frame: (i) => i.frame,
                askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
            })
            if (state.winner) return
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [settleFrame, resumePay])
                return
            }
            ctx.resolve({ type: "settleDerived" })
            if (state.winner) return
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [resumePay])
                return
            }
            const alive = findBattler(state.players[owner], self.instanceId)
            if (!alive || alive.waiting?.kind === "destroy" || alive.waiting?.kind === "vanish") {
                fizzle(`${sourceName}：発生源が場を離れたため効果を発揮できなかった。`)
                return
            }
        }
    }
    // F0911-27：【超進化】で提示時効果（ownKeywordPresented）を持つスピリットは、①提示 → ②提示時効果 → ③戻す → ④提示したカードだけを召喚
    let presentedCardId = action.presentedCardId
    let presentedSummonGrants = action.presentedSummonGrants ?? []
    if (action.presentedDone === true && presentedCardId !== undefined && !state.players[owner].hand.includes(presentedCardId)) {
        fizzle(`${sourceName}：提示したカードが手札にないため召喚できなかった。`)
        return
    }
    const presentRes = resolveChoshinkaPresent(ctx, action, eventTargetId)
    if (presentRes.status === "pending") return
    if (presentRes.status === "fizzle") {
        fizzle(presentRes.message)
        return
    }
    if (presentRes.status === "proceed") {
        presentedCardId = presentRes.presentedCardId
        presentedSummonGrants = presentRes.grants
    }
    cost = verdict.cost
    if (cost.type === "chooseOneCost") {
        const picked = resolveChooseOneCost(ctx, action, cost, (c) => canPayResolve(state, owner, self, c, srcColors, srcType, eventTargetId))
        if (picked.status === "pending") return
        if (picked.status === "unpayable") {
            fizzle(unpaidLine("コストを支払えない"))
            return
        }
        cost =
            picked.cost.type === "moveKourinOrigin"
                ? { ...picked.cost, asCost: true }
                : picked.cost.type === "destroy" && picked.cost.nexus === "only"
                  ? { ...picked.cost, asCost: true }
                  : picked.cost
    }
    if (kyoshuKw !== undefined && cost.type === "exhaust") cost = { ...cost, viaKyoshu: true }
    const soulPaidAsIf = soulCoreToTrashTreatedAsPaid(state, owner, self, cost)
    const gwSkillPaidAsIf = action.grandwalkerCoresTreatedAsPaid === true && cost.type === "grandwalkerCores"
    const kaihouRes = resolveKaihouPayAsPlaced(ctx, action, cost, unpayableReason(state, owner, self, cost, srcColors, srcType) === null)
    if (kaihouRes === "paused") return
    let tollCovered = soulPaidAsIf || gwSkillPaidAsIf || kaihouRes === "paid"
    if (soulPaidAsIf) log(state, `${sourceName}：ソウルコアをトラッシュに置いたものとして効果を発揮した。`)
    // 強襲の支払い方を決める。払える方法が複数あれば option 選択で聞き、答えは kyoshuPayVia で運ぶ。
    // 非対話時は通常のネクサス疲労を優先し、払えなければ先頭の代替を使う。
    // 代替を選んだら cost を代替 cost に差し替え、発生源（altSource）を self として解決する
    let altSource: CardInstance | undefined
    if (kyoshuAlt) {
        const alternatives = kyoshuPayableAlternatives(state, owner, action)
        const nexusPayable = canPayResolve(state, owner, self, cost, srcColors, srcType)
        if (kyoshuVia === undefined && kyoshuPickLabel === undefined) {
            // 文言は付与の種類ごとに1つにまとめる（BS32-051 が2体いても1つ。#1207 差し戻し1）
            const labels = [...new Set([...(nexusPayable ? ["ネクサスを疲労させる"] : []), ...alternatives.map(({ effect }) => effect.payLabel)])]
            if (labels.length > 1 && state.interactiveTargets) {
                requestChoice(state, owner, `${sourceName}：【${kyoshuLabel}】のコストの支払い方を選んでください`, [], false, { ...action, confirmed: true }, self, "option", labels)
                return
            }
            const first = alternatives[0]
            if (nexusPayable || !first) {
                kyoshuVia = "nexus"
            } else {
                // 払える方法が代替1種類だけでも、発生源自身を対象にする付与が複数あれば発生源を選ぶ
                const grants = alternatives.filter(({ effect }) => effect.payLabel === first.effect.payLabel)
                if (grants.length >= 2 && grants.every(({ effect }) => kyoshuCostTargetsSelf(effect.cost)) && state.interactiveTargets) {
                    kyoshuPickLabel = first.effect.payLabel
                } else {
                    kyoshuVia = { instanceId: first.source.instanceId, effectId: first.effect.id }
                }
            }
        }
        if (kyoshuVia === undefined && kyoshuPickLabel !== undefined) {
            const grants = alternatives.filter(({ effect }) => effect.payLabel === kyoshuPickLabel)
            const first = grants[0]
            if (grants.length >= 2) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：【強襲】のコストを払うカードを選んでください`,
                    grants.map(({ source }) => source.instanceId),
                    false,
                    { ...action, confirmed: true, kyoshuPayVia: { pickLabel: kyoshuPickLabel } },
                    self,
                )
                return
            }
            // 選択の間に付与が1つ以下に減っていたら、その1つ（無ければネクサス）で払う
            kyoshuVia = first ? { instanceId: first.source.instanceId, effectId: first.effect.id } : "nexus"
        }
        if (kyoshuVia !== undefined && kyoshuVia !== "nexus") {
            const via = kyoshuVia
            const grant = alternatives.find(({ source, effect }) => source.instanceId === via.instanceId && effect.id === via.effectId)
            if (!grant) {
                // judge を通った直後なので通常は来ない。来たら回数を減らさず不発にする
                fizzle(unpaidLine("強襲の代替支払いが使えない"))
                return
            }
            altSource = grant.source
            cost = grant.effect.cost
        }
    }
    if (!tollCovered) {
        const scRw = resolveSelfSoulCorePayRewrite(state, owner, self, cost, sourceName, unpayableReason(state, owner, self, cost, srcColors, srcType) === null, ctx.chosenOption)
        if (scRw.status === "ask") return requestChoice(state, owner, `${sourceName}：コストの支払い方を選んでください`, [], false, { ...action, confirmed: true }, self, "option", scRw.labels)
        if (scRw.status === "rewritten") cost = scRw.cost
    }
    const assist = isReserveToll(cost) ? effectCostDiscountNexus(state, owner, ctx.sourceCardId) : null
    // 【ソウルドライブ】の代替支払い（FP18-4・LM18-10・Q24483〜Q24485）
    let sdSkillSource: CardInstance | undefined
    if (isSoulDrivePay(action)) {
        const sdRes = resolveSoulDriveAltPay(state, owner, self, action, unpayableReason(state, owner, self, cost, srcColors, srcType) === null, ctx.chosenOption)
        if (sdRes.status === "ask") {
            requestChoice(state, owner, `${sourceName}：【ソウルドライブ】のコストの支払い方を選んでください`, [], false, { ...action, confirmed: true }, self, "option", sdRes.labels)
            return
        }
        if (sdRes.status === "fizzle") {
            fizzle(unpaidLine(sdRes.reason))
            return
        }
        if (sdRes.status === "paid") {
            tollCovered = true
            cost = { type: "noop" }
            sdSkillSource = sdRes.skillSource
        }
    }
    let assistExhaustedId: string | undefined
    if (assist && isReserveToll(cost)) {
        if (ctx.chosenOption === undefined && state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：${getCard(assist.nexus.cardId).name}を疲労させて${assist.amount}コスト支払ったものとして扱いますか？`, [], false, { ...action, confirmed: true }, self, "option", ["疲労して肩代わりする", "しない"])
            return
        }
        if (ctx.chosenOption === undefined || ctx.chosenOption === "疲労して肩代わりする") {
            exhaustNexus(state, owner, assist.nexus, { kind: "cost", actorPid: owner, sourceType: srcType })
            assistExhaustedId = assist.nexus.instanceId
            log(state, `${getCard(assist.nexus.cardId).name}を疲労させ、${assist.amount}コスト支払ったものとして扱った。`)
            // 肩代わりで0コストになったら払わない
            const left = cost.count - assist.amount
            if (left <= 0) tollCovered = true
            else cost = { ...cost, count: left }
        }
    }
    if (kyoshuKw !== undefined && self) noteHeldKeyword(state, owner, self, kyoshuKw)
    if (kyoshuKw !== undefined && self) setKyoshuUsed(state, self, kyoshuKw, kyoshuUsed + 1)
    // 「Nコスト支払う」はフィールドのコアからも払える（リザーブだけでは足りないとき・対話で選べるとき）
    if (!tollCovered && isReserveToll(cost) && cost.count > 0) {
        const need = cost.count
        const player = state.players[owner]
        const sourceCardId = ctx.sourceCardId ?? self?.cardId
        const soulSelectable = player.soulCore != null && player.soulCore.zone !== "trash" && player.soulCore.zone !== "removed"
        const mustChoose = soulSelectable || fieldCoresSpendable(state, owner).length > 0 || normalReserveOf(player) < need
        if (state.interactiveTargets && mustChoose && sourceCardId !== undefined) {
            suspend(state, {
                pid: owner,
                kind: "option",
                candidates: [],
                prompt: `${sourceName}：${need}コストを支払ってください`,
                options: ["支払う"],
                optional: true,
                skipLabel: "発動しない",
                action: action.then,
                selfInstanceId: self ? self.instanceId : null,
                effectSource: { ...(srcType !== undefined ? { type: srcType } : {}), ...(srcColors !== undefined ? { colors: [...srcColors] } : {}) },
                effectCostPay: {
                    pid: owner,
                    need,
                    sourceCardId,
                    ...(eventTargetId !== undefined ? { targetInstanceId: eventTargetId } : {}),
                    decline: {
                        ...(action.onceRevert ? { revertOnce: action.onceRevert } : {}),
                        ...(kyoshuKw !== undefined && self ? { kyoshu: { instanceId: self.instanceId, used: kyoshuUsed, ...(kyoshuKw !== "kyoshu" ? { keyword: kyoshuKw } : {}) } } : {}),
                        ...(assistExhaustedId !== undefined ? { assistNexusInstanceId: assistExhaustedId } : {}),
                        ...(action.confirmed && self && !summonWasResolved ? { restoreSummonEffectInstanceId: self.instanceId } : {}),
                    },
                },
            })
            return
        }
        if (normalReserveOf(player) < need) {
            const plan = costPayPlan(state, owner, need, undefined, false)
            if (plan === null) {
                fizzle(unpayableLine(sourceName, UNPAYABLE_REASONS.removeCores ?? "コアが足りない"))
                return
            }
            payAutoPlan(state, owner, need, 0, plan)
            log(state, `${sourceName}：${need}コストを支払った。`)
            tollCovered = true
        }
    }
    // 払うスピリットの値を then に入れる（BS11-076・X13-17-e3）。払う個体は pay が先に選び、cost にはその個体を明示して渡す
    let then = action.then
    let paidId: string | undefined
    if (paidMode) {
        const cands = paidSpiritCandidates(state, owner, self, cost, action.then, srcColors, srcType)
        const chosen = action.paidChoosing === true ? cands.find((i) => i.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && cands.length >= 2 && state.interactiveTargets) {
            const paidPrompt = cost.type === "destroy" && cost.side === undefined ? `${sourceName}：破壊する相手のスピリットを選んでください` : `${sourceName}：コストとして支払うスピリットを選んでください`
            requestChoice(state, owner, paidPrompt, cands.map((i) => i.instanceId), false, { ...action, confirmed: true, paidChoosing: true }, self)
            return
        }
        const paid = chosen ?? cands[0]
        if (paid === undefined) {
            fizzle(unpaidLine("条件を満たすスピリットがいない"))
            return
        }
        paidId = paid.instanceId
        then = bindPaidValues(action.then, paidValuesOf(state, owner, paid))
    }
    // ソウルコアの置き先を then に入れる（BS32-062-2・067-2）。置き先は pay が先に選び、
    // cost にはその個体を明示して渡す（moveSoulCore ハンドラで選び直さない）
    if (destinationMode) {
        const cands = paidDestinationCandidates(state, owner, self, cost, action.then, srcColors, srcType, eventTargetId)
        const chosen = action.paidChoosing === true ? cands.find((i) => i.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && cands.length >= 2 && state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：ソウルコアを置く対象を選んでください`, cands.map((i) => i.instanceId), false, { ...action, confirmed: true, paidChoosing: true }, self)
            return
        }
        const dest = chosen ?? cands[0]
        if (dest === undefined) {
            fizzle(unpaidLine(action.then.type === "destroy" ? "破壊する相手のスピリットがいない" : "回復させる対象がいない"))
            return
        }
        paidId = dest.instanceId
        then = bindPaidDestination(action.then, dest.instanceId)
    }
    if (sourceMode) {
        const src = paidSourceInstance(state, owner, self, cost)
        if (src === undefined) {
            fizzle(unpaidLine("移せる[ソウルコア]がない"))
            return
        }
        then = bindPaidSourceCost(action.then, instBaseCost(src))
    }
    if (grandwalkerSkillMode && cost.type === "takeGrandwalkerCores" && action.then.type === "useGrandwalkerSkill") {
        const cands = grandwalkerSkillCandidates(state, owner, self, cost, srcType, action.then.treatedCount)
        const chosen = action.paidChoosing === true ? cands.find((i) => i.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && cands.length >= 2 && state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：コアを使う創界神ネクサスを選んでください`, cands.map((i) => i.instanceId), false, { ...action, confirmed: true, paidChoosing: true }, self)
            return
        }
        const gw = chosen ?? cands[0]
        if (gw === undefined) {
            fizzle(unpaidLine("【神技】を発揮できる創界神ネクサスがいない"))
            return
        }
        paidId = gw.instanceId
        then = { ...action.then, targetGrandwalkerId: gw.instanceId }
    }
    if (grandwalkerDomainMode && cost.type === "takeGrandwalkerCores" && action.then.type === "useGrandwalkerDomain") {
        const cands = grandwalkerDomainCandidates(state, owner, self, cost, action.then, eventTargetId, srcType)
        const chosen = action.paidChoosing === true ? cands.find((i) => i.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && cands.length >= 2 && state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを使う創界神ネクサスを選んでください`,
                cands.map((i) => i.instanceId),
                false,
                { ...action, confirmed: true, paidChoosing: true, ...(eventTargetId !== undefined ? { eventTargetId } : {}) },
                self,
            )
            return
        }
        const gw = chosen ?? cands[0]
        if (gw === undefined) {
            fizzle(unpaidLine("【神域】を発揮できる創界神ネクサスがいない"))
            return
        }
        paidId = gw.instanceId
        then = { ...action.then, targetGrandwalkerId: gw.instanceId }
    }
    // ソウルドライブ（cost が [ソウルコア] のゲームからの除外）：then と派生効果まで解決し終えた後に
    // 「自分のソウルドライブの効果発揮後」（BS33-021-2）を起こす。断った・払えなかった経路はここへ来ない。
    // 発生源は除外で消滅しても主体として渡せるよう写しを action に入れる（Q983）
    // 発揮時点のLvと色を束縛して then へ運ぶ（Q19432：コスト支払いによるLv低下・無色解除・消滅の前の値で解決する）
    const boundColors: Color[] | undefined =
        action.bindSourceAtActivation === true && self !== null
            ? [...(srcColors ?? instColors(self))]
            : undefined
    if (action.bindSourceAtActivation === true && self !== null) {
        then = bindActivationLevel(then, currentLevel(self).level)
    }
    if (isSoulDrivePay(action) && self !== null) {
        then = { type: "sequence", actions: [then, { type: "settleDerived" }, { type: "soulDriveActivated", source: structuredClone(self) }] }
    }
    if (sdSkillSource !== undefined) {
        then = { type: "sequence", keepScope: true, actions: [then, { type: "settleDerived" }, { type: "grandwalkerSkillActivated", source: sdSkillSource }] }
    }
    then = withSkillActivated(cost, then, self)
    if (action.tax && state.burstTaxUnpaid) state.burstTaxUnpaid--
    // コストを払って then に進む直前で「ターンに1回」の枠を取る（断った場合はここへ来ない＝消費しない）
    if (action.oncePerTurn === true && self && payOnceKey !== undefined) markOnceUsed(state, owner, self, { id: payOnceKey }, "triggeredUsedTurn")
    const outerTargets = lastTargetsOf(state)
    const outerDestroyedCount = lastDestroyedCountOf(state)
    const outerMoved = lastMovedOf(state)
    const scope = newRecordScope()
    if (outerDestroyedCount > 0) recordDestroyedCount(state, outerDestroyedCount, scope)
    if (outerMoved.length > 0) recordMoved(state, outerMoved, scope)
    if (then.type === "moveCards" && then.lastMovedOnly === true && then.onlyCardIds === undefined) {
        const { lastMovedOnly: _lm, ...thenRest } = then
        then = { ...thenRest, onlyCardIds: outerMoved } as EffectAction
    }
    if (presentedCardId !== undefined && then.type === "moveCards" && then.dest === "summon") {
        then = {
            ...then,
            onlyCardIds: [presentedCardId],
            presentedSingleCard: true,
            ...(presentedSummonGrants.length > 0 ? { presentedSummonGrants } : {}),
        }
    }
    const resolvedCost: EffectAction =
        cost.type === "combineOwnBrave" && cost.braveFromLastTarget === true && cost.braveFromLastTargetIds === undefined
            ? { ...cost, braveFromLastTargetIds: outerTargets }
            : cost.type === "grandwalkerCores" && containsTenshinAction(action.then)
              ? { ...cost, forTenshin: true }
              : cost
    // then には「そのスピリット」（イベント対象）、cost には払うと決めた個体を明示する
    const targetOf = (a: EffectAction): string | undefined => (a === then ? eventTargetId : a === resolvedCost ? paidId : undefined)
    // 【マイユニット】は並べたあと B を解き、そのあと「並べたとき」を発火するので、B は lineUp に渡して解かせる
    if (resolvedCost.type === "lineUp") {
        ctx.resolve({ ...resolvedCost, andThen: then, ...(eventTargetId !== undefined ? { eventTargetId } : {}) })
        return
    }
    // コストの placeCores に ifSoulCorePlaced があるとき、ソウルコア誘発は then の後に解決するため andThen で渡す
    if (!tollCovered && resolvedCost.type === "placeCores" && resolvedCost.ifSoulCorePlaced !== undefined) {
        ctx.resolve(
            { ...resolvedCost, andThen: then, ...(eventTargetId !== undefined ? { eventTargetId } : {}) },
            paidId !== undefined ? { targetInstanceId: paidId } : undefined,
        )
        return
    }
    // 強襲の代替 cost だけ発生源（altSource）を self として解決する（exhaust target:"self" は P055 自身、
    // moveCards の発生源は BS32-051）。then は強襲したスピリット（self）のまま
    const selfOf = (a: EffectAction): CardInstance | null => (a === resolvedCost && altSource !== undefined ? altSource : self)
    resolveInOrder(state, tollCovered ? [then] : [resolvedCost, then], {
        resolve: (a) => {
            state.recordScope = scope
            // cost が lastTargets を書いていないときだけ、pay より前に記録された対象（BS45-RV010 の回復させたスピリット等）を then へ引き継ぐ
            if (a === then && outerTargets.length > 0 && state.lastTargets?.[scope] === undefined) {
                recordTargets(state, outerTargets)
            }
            const target = targetOf(a)
            const aSelf = selfOf(a)
            ctx.resolve(a, {
                ...(target !== undefined ? { targetInstanceId: target } : {}),
                ...(aSelf !== self ? { self: aSelf } : {}),
                ...(a === then && boundColors !== undefined ? { sourceColors: boundColors } : {}),
            })
        },
        frame: (a) => {
            const aSelf = selfOf(a)
            const useBound = a === then && boundColors !== undefined
            const aColors = useBound ? boundColors : aSelf !== self && aSelf ? instColors(aSelf) : srcColors
            const aType = aSelf !== self && aSelf ? getCard(aSelf.cardId).type : srcType
            return {
                kind: "action" as const,
                selfInstanceId: aSelf ? aSelf.instanceId : null,
                action: a,
                actorPid: owner,
                recordScope: scope,
                ...(a === then && outerTargets.length > 0 ? { fallbackLastTargets: outerTargets } : {}),
                ...(aSelf === self && sourceCardId !== undefined ? { sourceCardId } : {}),
                ...(targetOf(a) !== undefined ? { targetInstanceId: targetOf(a)! } : {}),
                ...(aColors !== undefined ? { sourceColors: aColors } : {}),
                ...(useBound ? { sourceColorsBound: true as const } : {}),
                ...(aType !== undefined ? { sourceType: aType } : {}),
            }
        },
    })
}

const handlers = {
    pay: payHandler,
} satisfies Partial<ActionRegistry>

export default handlers
