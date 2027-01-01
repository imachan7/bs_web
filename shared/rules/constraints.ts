// 制約・免疫・期間つき効果の読み取り（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { grantedZoneNames, matchesPick } from "./cardPick"
import { nexusInstances, referencedNexuses } from "./grandwalker"
import { millSourceMatchesExcept, type DeckMillSource } from "./deckMillBlock"
import { cardIsType } from "./magicAs"
import { countNexusesWeighted } from "./nexusCount"
import { noteCoverage } from "../coverage"
import { isOpponentSpiritSuppressedDuringSummon, type SummonSuppressionContext } from "./summonSuppression"

import type { ConstraintDef, EffectDef, PlayerRuleDef, GlobalConstraintDef, CardData, CardInstance, CardType, Color, BurstEvent, Keyword, PlayerId, SymbolMark, TimedContent, TimedRecord, TriggerEvent, ResolvedTargetFilter } from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { attackStepUnavailable } from "./attackStepGate"
import { battleSides, isAttacking } from "./battleSides"
import { isEndStepLocked } from "./endStepLock"
import { checkAuraCondition, countAuraCounter, countSpiritsWeighted, effectiveBp } from "./bp"
import { hostsForWhileCombined } from "./imajin"
import { braveKindRules } from "./braveKind"
import { isSagaBrave } from "./sagaBrave"
import { braveConditionIgnored } from "./braveIgnore"
import { cardHasFamily, hasFamilyOtherThan, matchesFamilyFilter, spiritHasFamily, spiritHasKeyword } from "./keywordState"
import { isOnlyColor, instKind, hostsOf, hasKeyword, instColors, bravesOf, lentSpiritsOf, cardHasColor, colorlessWhenAttacking, combinedBraveColorsOk, currentLevel, effectSources, effectSurvivesSuppression, instAllCosts, instEffectsSuppressed, instHasColor, instHasCost, instIsCombined, instIsVanilla, isVirtualSource, battlerOwnerOf, battlers } from "./level"
import { continuousNegatedFor, effectActiveOnBoard, entryActive, whileEntryHolds } from "./effectStop"
import { handIgnoresBan, opponentCantUseHandCardsActive } from "./handImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { immunityGrantConditionMet } from "./immunityCondition"
import { rensaIgnoresCondition } from "./rensa"
import { boardResistanceAgainst, continuousEffectReaches, hasUntargetableConstraint } from "./resistance"
import { isWaiting } from "./waiting"
import { handSizeOf } from "./symbols"
import { ownFieldSymbolColors } from "../cost"
import { cardNameContains, instMatchesCostFilter, matchesTarget, resolveSelfRelative } from "./targetFilter"
import { lifeGuardBounds } from "./lifeGuard"
import { uTriggerHittingNow } from "./uTrigger"
import { combatants, countedSpirits, isTenshin } from "./tenshin"
export { hasArmorAgainst, hasCostArmorAgainst, hasHeavyArmorAgainst, hasSuperArmorAgainst, hasSuperHeavyArmorAgainst, heavyArmorColorsOf, hasBraveImmuneAgainst } from "./armor"

// ---- 制約・免疫 ----

// 指定インスタンスが現在レベルで持つ制約定義の一覧（RuleValidator の validateBlock が参照する）
// 制約と、それを出している発生源の instanceId の組。
// 「ターンに1回」を**発生源ごと**に数える処理（BS07ブリシンガメンの首飾りLv2）が必要とする。
// 同名ネクサスを2枚置けば2回使えるのが正しいので、どの1枚が出した制約かを区別できないといけない
export interface ConstraintWithSource {
    constraint: ConstraintDef
    sourceInstanceId: string
    effectId?: string
    // constraintGrant の alsoJumetsugekiCost（Q4730：この制約の持ち主が【呪滅撃】のコストで置くライフのコアもボイドへ）を
    // 付与元の効果から写した印。lifeDamageToVoid の付与だけが付き得る
    alsoJumetsugekiCost?: true
}

// 制約だけが要る呼び出し（大多数）はこちら。判定の本体は activeConstraintsWithSource に1本化してある
// fromOpponent：相手から与えられた制約（constraintGrant の opponentAll）も含めるか。耐性の判定の内側は false で呼ぶ
// （自分が持つ耐性だけを見る。相手の制約が届くかの判定が耐性を読み、耐性がまた相手の制約を読むと回り続けるため）
// 制約の発生源インスタンスIDからカード種別を引く（F53A-8：ignoreSourceTypes の判定用）
export function sourceCardTypeOf(board: Board, pid: PlayerId, sourceInstanceId: string): CardType | undefined {
    const p = board.players[pid]
    const own = [...battlers(p), ...nexusInstances(p), ...p.field.combinedBraves, ...p.field.magics].find(
        (s) => s.instanceId === sourceInstanceId,
    )
    if (own) return card(own.cardId).type
    const opp = board.players[pid === "p1" ? "p2" : "p1"]
    const other = [...battlers(opp), ...nexusInstances(opp), ...opp.field.combinedBraves, ...opp.field.magics].find(
        (s) => s.instanceId === sourceInstanceId,
    )
    return other ? card(other.cardId).type : undefined
}

export function activeConstraints(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    fromOpponent = true,
): ConstraintDef[] {
    return activeConstraintsWithSource(board, pid, inst, fromOpponent).map((e) => e.constraint)
}

// このホストに、このブレイヴを合体できないか（cantCombine の読み所はすべてここを通る）。
// onlySagaBrave の絞り込みがあるときは神話ブレイヴだけ通す（BS50-013）
export function cantCombineWithBrave(board: Board, pid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    return activeConstraints(board, pid, host).some(
        (c) => c.type === "cantCombine" && (c.onlySagaBrave !== true || !isSagaBrave(braveCardId)),
    )
}

export function activeConstraintsWithSource(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    fromOpponent = true,
): ConstraintWithSource[] {
    // 「持つ効果すべては発揮されない」個体は自前制約と原則の継続付与を止めるが、変身・アタック許可系（asSpiritCantCombine/allowImajinAttack/noExhaustOnAttack）は残す（BS38-RVX06）
    const selfSuppressed = instEffectsSuppressed(inst)
    const level = currentLevel(inst).level
    // 合体しているブレイヴの constraint も、ホストが出す制約としてここに合流させる
    // （合体スピリットは1体として振る舞う。BS10バズーカ・アームズ：canBlockUnblockable）
    const own = (selfSuppressed ? [inst] : [inst, ...bravesOf(board.players[pid], inst), ...lentSpiritsOf(board.players[pid], inst)])
        .flatMap((src) =>
            card(src.cardId)
                .effects.filter(
                    (e) =>
                        e.kind === "constraint" &&
                        effectSurvivesSuppression(inst, e) &&
                        effectActiveOnBoard(board, pid, src, e, src === inst ? level : currentLevel(src).level, inst) &&
                        (e.whileSpirit !== true || src === inst) &&
                        // whileOwnBurstSet：発生源の持ち主が自分のバーストをセットしている間だけ有効（docs/design/BURST.md）
                        (e.whileOwnBurstSet !== true || board.players[pid].burstSet) &&
                        // BS15共通器：condition／phaseTurn（aura.condition／aura.phaseTurnと同じ判定式。BS15-060バンディット・アームズ）
                        (e.condition === undefined || (e.keyword === "rensa" && rensaIgnoresCondition(board, pid, inst)) || checkAuraCondition(board, pid, e.condition, inst, undefined, { keyword: e.keyword })) &&
                        (e.phaseTurn === undefined || (board.phase === e.phaseTurn.phase && (e.phaseTurn.turn === "both" || (e.phaseTurn.turn === "own") === (pid === board.turnPlayer)))) &&
                        (e.turn === undefined || e.turn === "both" || (e.turn === "own") === (pid === board.turnPlayer)),
                )
                .map((e) => { noteCoverage(e, "constraint"); return (e as { constraint: ConstraintDef }).constraint }),
        )
        // cantAttack の条件つき（BS04鎧装獣ヘイズ・ルーン：相手のフィールドに赤のスピリットが
        // **いない間**だけアタックできない）。条件を満たさなくなったら制約自体を外す
        // 「自分のフィールドにネクサスが1つだけある間」（BS11-027 海戦機ニヨルド）。
        // 条件を満たさなければ制約自体を外す
        .filter((c) => {
            const whileCount =
                (c.type === "cantAttack" || c.type === "immuneToEffects") ? c.whileOwnNexusCount : undefined
            if (whileCount === undefined) return true
            return countNexusesWeighted(board, pid) === whileCount
        })
        // 26RBS03-046：自分のフィールドに指定系統のスピリットがいない間だけ（自身も数える）
        .filter((c) => {
            if (c.type !== "cantAttack") return true
            if (c.whileNoOwnFamilySpirit !== undefined) {
                const fam = c.whileNoOwnFamilySpirit
                if (countedSpirits(board.players[pid]).some((s) => spiritHasFamily(board, pid, s, fam))) return false
            }
            return true
        })
        .filter((c) => {
            if (c.type !== "cantAttack") return true
            const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
            if (c.unlessOpponentHasColorSpirit !== undefined) {
                const color = c.unlessOpponentHasColorSpirit
                if (countedSpirits(board.players[oppPid]).some((s) => instHasColor(s, color))) return false
            }
            if (c.unlessOpponentHasColorSpiritOrUltimate !== undefined) {
                const color = c.unlessOpponentHasColorSpiritOrUltimate
                if (combatants(board.players[oppPid]).some((s) => instHasColor(s, color))) return false
            }
            return true
        })
        .filter((c) => {
            if (c.type !== "cantAttack" || c.ifCorePlacedByNonOwnEffectThisTurn !== true) return true
            return inst.corePlacedByNonOwnEffectTurn === board.turn
        })
        // unblockableBy の条件つき（BS03鷹人ホークアイLv2：自分のフィールドに紫のネクサスがあるとき
        // だけブロックされない）。条件を満たさない間は制約自体を外す
        .filter((c) => {
            if (c.type !== "unblockableBy" || c.requireOwnFieldColorNexus === undefined) return true
            const color = c.requireOwnFieldColorNexus
            return referencedNexuses(board.players[pid]).some((n) => instHasColor(n, color))
        })
        // unblockableBy の条件つきその2（BS05幻獣王リーンLv3：自分のコスト2のスピリットが3体以上いる間だけ）。
        // 場のスピリットのコストを条件にする判定なので、道化師クランの付与コストも見る（instHasCost）
        .filter((c) => {
            if (c.type !== "unblockableBy" || c.requireOwnCostCountAtLeast === undefined) return true
            const { cost, count } = c.requireOwnCostCountAtLeast
            // この制約は判定対象のスピリット自身が持つ kind:"constraint" なので、数える側の発生源はスピリット
            return countSpiritsWeighted(board, pid, pid, (s) => instHasCost(s, cost), "spirit") >= count
        })
    // constraintGrant：持ち主フィールドの発生源から、ownAll/ownAllNexuses/filter/phaseTurn条件に合致する制約を合成する
    const granted: ConstraintWithSource[] = inst.asSpiritCantCombine === true ? [{ constraint: { type: "cantCombine" }, sourceInstanceId: inst.instanceId }] : []
    const isNexus = board.players[pid].field.nexuses.includes(inst)
    const isGrandwalker = board.players[pid].field.grandwalkers.includes(inst)
    const sources = effectSources(board, pid)
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "constraintGrant") continue
            if (selfSuppressed && effect.constraint.type !== "allowImajinAttack" && effect.constraint.type !== "noExhaustOnAttack") continue
            if (effect.target === "opponentAll") continue
            if (effect.target === "ownAllNexuses") {
                if (!isNexus) continue
            } else if (effect.target === "ownAllGrandwalkers") {
                if (!isGrandwalker) continue
            } else {
                if (isNexus) continue
                if (isGrandwalker && !isTenshin(inst)) continue
            }
            if (effect.lentOnly && !isVirtualSource(source)) continue
            // 【合体時】は entryActive が見る（BS30-X08-4 の付与も通す）
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, pid, source)) && !checkAuraCondition(board, pid, effect.condition, source, card(source.cardId).type, { keyword: effect.keyword })) continue
            if (effect.filter && !grantFilterMatches(board, pid, inst, effect.filter, source.instanceId)) continue
            // keywordFilter（【激突】など）だけ filter に移していない。matchesTarget はラベル系を現在Lvで見るため挙動が変わる
            if (effect.keywordFilter && !spiritHasKeyword(board, pid, inst, effect.keywordFilter)) continue
            if (effect.phaseTurn) {
                const { phase, turn } = effect.phaseTurn
                if (board.phase !== phase) continue
                if (turn === "own" && pid !== board.turnPlayer) continue
                if (turn === "opponent" && pid === board.turnPlayer) continue
            }
            // AuraDef.turnと同じ意味：フェーズを問わずturn条件のみで絞る（phaseTurnのphase必須版とは別軸）
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && pid === board.turnPlayer) continue
            if (!combinedBraveColorsOk(board.players[pid], source, effect.combinedBraveColors)) continue
            noteCoverage(effect, "constraintGrant")
            granted.push({ constraint: effect.constraint, sourceInstanceId: source.instanceId, effectId: effect.id, ...(effect.alsoJumetsugekiCost === true ? { alsoJumetsugekiCost: true } : {}) })
        }
    }
    // target:"opponentAll"（N9）：発生源の持ち主から見て相手の側（pid）に効く制約。
    // phaseTurn・turn は効果文どおり発生源の持ち主（oppPid）基準で判定する
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    for (const source of fromOpponent && !selfSuppressed ? effectSources(board, oppPid) : []) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "constraintGrant" || effect.target !== "opponentAll") continue
            if (continuousNegatedFor(board, inst, source.instanceId, effect.id)) continue // N10
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, oppPid, source, effect, sourceLevel)) continue
            if (effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, oppPid, source)) && !checkAuraCondition(board, oppPid, effect.condition, source, card(source.cardId).type, { keyword: effect.keyword })) continue
            if (effect.filter && !matchesTarget(board, pid, inst, effect.filter, source.instanceId)) continue
            if (effect.keywordFilter && !spiritHasKeyword(board, pid, inst, effect.keywordFilter)) continue
            if (effect.phaseTurn) {
                const { phase, turn } = effect.phaseTurn
                if (board.phase !== phase) continue
                if (turn === "own" && oppPid !== board.turnPlayer) continue
                if (turn === "opponent" && oppPid === board.turnPlayer) continue
            }
            if (effect.turn === "own" && oppPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && oppPid === board.turnPlayer) continue
            if (!combinedBraveColorsOk(board.players[oppPid], source, effect.combinedBraveColors)) continue
            // 【装甲】などで防げる（天眼機神ディアリーン Lv3 の強制アタック。Q686 と同じ形）
            if (!continuousEffectReaches(board, pid, inst, { pid: oppPid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
            noteCoverage(effect, "constraintGrant")
            granted.push({ constraint: effect.constraint, sourceInstanceId: source.instanceId, ...(effect.alsoJumetsugekiCost === true ? { alsoJumetsugekiCost: true } : {}) })
        }
    }
    // tenshoCoreSubstitute の familyFilter/costFilter 指定（BS12-061剣の誕生地）：
    // 他の発生源（ネクサス等）が「対象スピリットの絞り込み」つきでこの制約を**own（kind:"constraint"）として**
    // 宣言している場合、そのスピリットの【転召】置換として合流させる。疲労するのは対象スピリットではなく
    // **宣言した発生源自身**（EffectModules.tenshoAfterTargetTriggerがsourceInstanceIdを見て判定する）
    for (const source of selfSuppressed ? [] : sources) {
        if (source.instanceId === inst.instanceId) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "constraint") continue
            if (effect.constraint.type !== "tenshoCoreSubstitute") continue
            const { familyFilter, costFilter } = effect.constraint
            if (familyFilter === undefined && costFilter === undefined) continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (familyFilter !== undefined && !matchesFamilyFilter(board, pid, inst, familyFilter)) continue
            if (costFilter !== undefined && !instHasCost(inst, costFilter)) continue
            noteCoverage(effect, "constraint")
            granted.push({ sourceInstanceId: source.instanceId, constraint: effect.constraint })
        }
    }
    // constraintSuppression（BS04獣使いドヴェルグ）：持ち主のフィールドの発生源が、対象スピリットの
    // 指定タイプの制約を発揮させない。合成結果から最後に取り除く
    const suppressed = new Set<ConstraintDef["type"]>()
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "constraintSuppression") continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && pid === board.turnPlayer) continue
            if (effect.nameContains !== undefined && !cardNameContains(inst, effect.nameContains)) continue
            noteCoverage(effect, "constraintSuppression")
            suppressed.add(effect.constraintType)
        }
    }
    // 自分自身が持つ制約（kind:"constraint"）の発生源はその個体自身
    const all: ConstraintWithSource[] = [
        ...own.map((c) => ({ constraint: c, sourceInstanceId: inst.instanceId })),
        ...granted,
    ]
    if (suppressed.size === 0) return all
    return all.filter((e) => !suppressed.has(e.constraint.type))
}
// 軽減シンボルの付与（reductionGrant）を、種別 sourceType の発生源からは行えないか
export function noReductionGrantFrom(board: Board, sourceType: CardType): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "noReductionGrantToHand") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.constraint.sourceTypes.includes(sourceType)) return true
            }
        }
    }
    return false
}

// ⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
// 効果が届くかを判定したい箇所は resistanceAgainst（サーバー）か boardResistanceAgainst を通すこと。
export function isUntargetableByOpponent(inst: CardInstance): boolean {
    // 判定本体は hasUntargetableConstraint に一本化してある（同じ走査を2つ持つと、
    // 実行時カバレッジの計測点が二重になるうえ、片方だけ直す事故が起きる）
    return inst.immuneToOpponentThisTurn === true || hasUntargetableConstraint(inst)
}
// constraintGrant の filter。BP の条件は「BPを見る → BPを増減する効果を受けるか → 耐性の付与の条件がBPを見る」と輪になるので、
// 確かめている間に同じ個体・同じ発生源へ戻ったら、その付与は無いものとして BP を出す（BS26-025）
const grantFilterInFlight = new Set<string>()
function grantFilterMatches(board: Board, pid: PlayerId, inst: CardInstance, filter: ResolvedTargetFilter, sourceInstanceId: string): boolean {
    if (filter.maxBp === undefined && filter.minBp === undefined) return matchesTarget(board, pid, inst, filter, sourceInstanceId)
    const key = `${inst.instanceId}|${sourceInstanceId}`
    if (grantFilterInFlight.has(key)) return false
    grantFilterInFlight.add(key)
    try {
        return matchesTarget(board, pid, inst, filter, sourceInstanceId)
    } finally {
        grantFilterInFlight.delete(key)
    }
}

// BS18-052：手札・トラッシュにあるスピリットカード自身の効果を止めるか（2026-10-23 ユーザー確認）。
// 止めるのは「そのカード自身の効果の発揮」だけで、効果を持つこと自体は変わらない
// （「【不死】を持つ」の参照や、他の効果から受ける効果は止めない）。
// ブレイヴ・マジック・ネクサスはスピリットカードではないので対象外。召喚コストを払う通常の召喚は止めない
export function zoneSpiritEffectsDisabled(board: Board, cardId: string): boolean {
    return card(cardId).type === "spirit" && hasGlobalConstraint(board, "handTrashSpiritEffectsDisabled")
}
// PX19：トラッシュのカードが効果を受けない／自身の効果を使えない（Q18473・Q18475）。トラッシュの枚数やシンボルを数えるだけの参照は止めない
export function trashFrozen(board: Board, trashOwnerPid?: PlayerId, cardId?: string): boolean {
    return hasGlobalConstraint(board, "trashFrozen", (e, srcPid) => e.constraint.type === "trashFrozen" && (!e.constraint.opponentOnly || (trashOwnerPid !== undefined && trashOwnerPid !== srcPid)) && (e.constraint.cardTypes === undefined || (cardId !== undefined && e.constraint.cardTypes.includes(card(cardId).type))))
}
// トラッシュにあるカード自身の効果の発揮を止めるか。トラッシュだけで効く呼び出し元は zoneSpiritEffectsDisabled ではなくこちらを使う
export function trashCardEffectsDisabled(board: Board, cardId: string, trashOwnerPid?: PlayerId): boolean {
    if (zoneSpiritEffectsDisabled(board, cardId) || trashFrozen(board, trashOwnerPid, cardId)) return true
    if (trashOwnerPid !== undefined) {
        return timedPlayerRules(board, trashOwnerPid).some(
            (r) =>
                r.type === "trashCardsImmuneForPid" &&
                r.disableEffects === true &&
                matchesPick(cardId, r.pick, undefined, undefined, board, trashOwnerPid, "other"),
        )
    }
    return false
}
// 効果のコストとして疲労させられないか（BS23-071。Q22553）。スピリットだけが対象で、アタック・ブロック宣言の疲労はここを通らない
export function costExhaustLocked(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return board.players[pid].field.spirits.includes(inst) && hasGlobalConstraint(board, "noExhaustByEffect")
}
// BS09-063花の宮殿Lv2：発生源の持ち主から見た相手のネクサスは疲労させられない。
// ownerPid のネクサスを疲労させてよいかを返す（【強襲】の疲労元・氷壁のネクサス支払い・召喚コストのネクサス疲労が見る）
export function canExhaustNexus(board: Board, ownerPid: PlayerId): boolean {
    const opp: PlayerId = ownerPid === "p1" ? "p2" : "p1"
    return !hasGlobalConstraint(
        board,
        "opponentNexusesUnexhaustable",
        (effect, sourcePid) =>
            sourcePid === opp &&
            (effect.constraint.type !== "opponentNexusesUnexhaustable" ||
                effect.constraint.phase === undefined ||
                board.phase === effect.constraint.phase),
    )
}
// 手札にあるカード自身のキーワード（【神速】【烈神速】）を行使できるか。持っているかの参照には hasKeyword を使うこと
export function ownHandKeyword(board: Board, cardId: string, keyword: Keyword): boolean {
    return hasKeyword(cardId, keyword) && !zoneSpiritEffectsDisabled(board, cardId)
}
// whileSelfAttacking の判定。合体中のブレイヴが発生源のときは、合体先のホストがアタッカーなら自分のアタック中とみなす
export function selfIsAttacking(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    if (!board.battle) return false
    if (isAttacking(board, inst.instanceId)) return true
    return hostsOf(board.players[pid], inst).some((h) => isAttacking(board, h.instanceId))
}
// WS-14（SD49-005-3）：ブロック宣言後にフラッシュタイミング（フラッシュ②）を飛ばす制約が効いているか。
// designatedBlock＝指定アタック・ブロッカー指定・強制ブロックなど指定する効果によるブロックか
export function postBlockFlashSkipped(board: Board, designatedBlock: boolean): boolean {
    return hasGlobalConstraint(
        board,
        "skipPostBlockFlash",
        (effect, sourcePid) =>
            effect.constraint.type === "skipPostBlockFlash" &&
            globalConstraintWindowOpen(board, effect, sourcePid) &&
            (!effect.constraint.excludeDesignatedBlock || !designatedBlock),
    )
}
// match：型ごとの追加の絞り込み（発生源の持ち主 pid とエントリを受ける）。発生源が効いているかの判定はここ1か所
export function hasGlobalConstraint(
    board: Board,
    type: GlobalConstraintDef["type"],
    match?: (effect: Extract<EffectDef, { kind: "globalConstraint" }>, sourcePid: PlayerId, source: CardInstance) => boolean,
): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        // effectSources()：このターンだけの仮想発生源（マジックが貸した継続効果。BS02グレートウォール）も含める
        for (const inst of effectSources(board, pid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== type) continue
                if (!entryActive(board, pid, inst, effect, level)) continue
                // whileOwnBurstSet：発生源の持ち主が自分のバーストをセットしている間だけ有効（docs/design/BURST.md）
                if (effect.whileOwnBurstSet === true && !board.players[pid].burstSet) continue
                if (effect.whileSelfAttacking === true && !selfIsAttacking(board, pid, inst)) continue
                if (effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, pid, inst)) && !checkAuraCondition(board, pid, effect.condition, inst, card(inst.cardId).type, { keyword: effect.keyword })) continue
                if (match && !match(effect, pid, inst)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// globalConstraint "noCoresToGrandwalker"（G47-12・BS47-055）：お互い、創界神ネクサスにコアを置けない状態か。
// 回復状態・メインステップ・Lv等の条件はすべてエントリ直下の condition/phase/turn/levels で判定する
export function grandwalkerCorePlacementBlocked(board: Board): boolean {
    return hasGlobalConstraint(board, "noCoresToGrandwalker", (effect, sourcePid) => globalConstraintWindowOpen(board, effect, sourcePid))
}

// globalConstraint "noOwnBurstDiscard"（BS33-041・P16-15）：pid のバーストが破棄されない状態か。
// 破棄アクション（discardBurstOf）だけでなく、自分で上書きセットする経路も同じ判定で止める（Q17994）
export function ownBurstDiscardBlocked(board: Board, pid: PlayerId): boolean {
    return hasGlobalConstraint(board, "noOwnBurstDiscard", (effect, sourcePid) =>
        sourcePid === pid &&
        (effect.phase === undefined || board.phase === effect.phase) &&
        (effect.turn === undefined || effect.turn === "both" || (effect.turn === "own") === (sourcePid === board.turnPlayer)),
    )
}

// globalConstraint "singleCoreCantAct"：コアがちょうど1個のスピリット／アルティメットはアタック・ブロックできない。
// 発生源の色・種別に対する装甲／耐性（continuousEffectReaches）を見る（BSC22-105-1）。
// coresAfter：アタック通行料を支払った後のコア数で見る場合（Q23614）に渡す
export function instSingleCoreCantAct(board: Board, ownerPid: PlayerId, inst: CardInstance, coresAfter = inst.cores): boolean {
    if (coresAfter !== 1) return false
    return hasGlobalConstraint(board, "singleCoreCantAct", (effect, pid, source) => {
        if (effect.phase !== undefined && board.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) return false
        return continuousEffectReaches(board, ownerPid, inst, {
            pid,
            type: card(source.cardId).type,
            colors: instColors(source),
            instanceId: source.instanceId,
            cardId: source.cardId,
        })
    })
}

// globalConstraint "effectDrawCap"（BS29-068 翡翠の老木／BS45-XX02 創界神オシリス／F49-12 BS49-030）：
// drawingPid が1回の効果の発揮で引ける上限。side:"opponent" は drawingPid の相手のものだけ、side:"both" は両陣営を見る。
// sourceColors 指定時はドロー発生源がそのいずれかの色を含むときだけ適用する（プレイヤー対象のため装甲では防げない：Q7793）。
// 複数あれば最も厳しい（小さい）max を返す。無ければ undefined。
// 派生効果は別枠（#877 の回答③）：派生のドローは別の effectId で数えるので、ここでは上限だけを返す
export function effectDrawCapFor(board: Board, drawingPid: PlayerId, sourceColors?: readonly Color[]): number | undefined {
    let cap: number | undefined
    for (const holderPid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, holderPid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type !== "effectDrawCap") continue
                if (c.side === "opponent" && holderPid === drawingPid) continue
                if (c.sourceColors !== undefined && !(sourceColors ?? []).some((col) => c.sourceColors!.includes(col))) continue
                if (!entryActive(board, holderPid, inst, effect, level)) continue
                noteCoverage(effect, "globalConstraint")
                cap = cap === undefined ? c.max : Math.min(cap, c.max)
            }
        }
    }
    return cap
}

// BS24-X08：noDeckMill の発生源が、相手のコストmaxCost以下のフィールドのスピリット/ネクサスなら打ち消す。
// トラッシュ・手元で発揮する効果（Q19121・Q19122）と、発揮済みでターンの間だけ効くもの（Q19116）は対象外
function noDeckMillSuppressedByCost(board: Board, sourcePid: PlayerId, source: CardInstance): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (pid === sourcePid) continue // 「相手のスピリット/ネクサス」だけ
        for (const inst of effectSources(board, pid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "noDeckMillSuppression") continue
                if (!entryActive(board, pid, inst, effect, level)) continue
                const p = board.players[sourcePid]
                if (!p.field.spirits.includes(source) && !nexusInstances(p).includes(source)) continue
                if (!instMatchesCostFilter(source, { max: effect.maxCost })) continue
                noteCoverage(effect, "noDeckMillSuppression")
                return true
            }
        }
    }
    return false
}

// pid のデッキが破棄できないか（globalConstraint／このターンの playerRule の noDeckMill）。mill・コスト・【粉砕】の判定はここ1か所。
export function deckMillBlockedByRule(board: Board, pid: PlayerId, byOpponent: boolean, millSource?: DeckMillSource): boolean {
    if (timedPlayerRules(board, pid).some((r) => r.type === "noDeckMill" && (r.by !== "opponent" || byOpponent))) return true
    return hasGlobalConstraint(board, "noDeckMill", (effect, sourcePid, source) => {
        const c = effect.constraint
        if (c.type !== "noDeckMill") return false
        if (c.side === "own" && sourcePid !== pid) return false
        if (c.by === "opponent" && !byOpponent) return false
        if (effect.phase !== undefined && effect.phase !== board.phase) return false
        if (c.whileSourceDeployedTurnOnly && source.summonedTurn !== board.turn) return false
        if (c.exceptSource !== undefined && !millSourceMatchesExcept(board, c.exceptSource, millSource)) return false
        if (noDeckMillSuppressedByCost(board, sourcePid, source)) return false
        return true
    })
}

const hostHasActiveXU = (board: Board, pid: PlayerId, host: CardInstance): boolean =>
    card(host.cardId).effects.some((e) => e.kind === "triggered" && e.action.type === "uTrigger" && (e.action.xu?.length ?? 0) > 0 && entryActive(board, pid, host, e, currentLevel(host).level))

// 合体スピリット／アルティメットのコストに足すブレイヴ分を value として扱うか（BS22-050 の継続・BS22-054 の期間つき・BS30-X08-3 の value:2）。
// refreshLevelAsOverrides が braveComposite を組むときに読む。
// 全体版（selfOnly でない globalConstraint・timedEffect の content）はどれも「合体スピリットの
// ブレイヴすべて」対象（BS22-050・BS22-054・SD24-010・SD24-016）なので、合体アルティメットの
// ブレイヴには効かない（確定規則：合体アルティメットのブレイヴは「合体スピリットのブレイヴ」に
// 当たらない。Q358〜Q364）。ホストがアルティメットのときは全体版を当てない。これで X08 の
// selfOnly value:2 と全体版の value:0 が同じホストに重なることはなく（selfOnly はブレイヴ1枚に
// 1つ）、重なったときに小さいほうを採る分岐は置かない。
// selfOnly の【合体時】（SD26-X02・BS29-063・BS29-X07・SD28-X02・BS30-X08）も、エントリをそのまま
// entryActive に渡す。呼び出し側（braveCompositeOf）は合体しているブレイヴだけを渡すうえ、
// refreshLevelAsOverrides は組み直しの前に braveCombined を立てるので、entryActive の
// 【合体時】ゲートは組み直しの呼び出し時点（ループ前・ループ後・合体条件の確かめ直し）で
// 答えが変わらない。whileCombined を外して渡すと、braveCombined が立った後で
// combinedBraveEntryOk がそのエントリを不発にして値を見失う（SD26-X02 の合体コストが
// 5→10 になり Uトリガーの当たりが変わる）。外してはいけない
export function braveCostAsFor(board: Board, hostPid: PlayerId, brave?: { instanceId: string }, host?: CardInstance): number | undefined {
    const hostIsUltimate = host !== undefined && instKind(host) === "ultimate"
    let value: number | undefined
    if (!hostIsUltimate) {
        for (const r of board.timedEffects) {
            if (r.target.kind !== "player" || r.target.pid !== hostPid) continue
            for (const c of r.content) if (c.type === "braveCostAs") value = c.value
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, pid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "braveCostAs") continue
                // selfOnly は braveCompositeOf に渡されたブレイヴ1枚ぶんだけ（SD26-X02）
                if (effect.constraint.selfOnly && inst.instanceId !== brave?.instanceId) continue
                // 全体版は合体スピリットのブレイヴだけ（ホストがアルティメットなら当てない）
                if (!effect.constraint.selfOnly && hostIsUltimate) continue
                if (effect.constraint.unlessHostHasXU && host !== undefined && hostHasActiveXU(board, hostPid, host)) continue
                if (!entryActive(board, pid, inst, effect, level)) continue
                noteCoverage(effect, "globalConstraint")
                value = effect.constraint.value
            }
        }
    }
    return value
}

// 「合体時BP+」を0にする制約（braveBpBonusZero）が、hostPid の合体スピリットに掛かっているか
export function braveBpBonusZeroFor(board: Board, hostPid: PlayerId): boolean {
    const onField = (id: string): boolean => (["p1", "p2"] as PlayerId[]).some((p) => [...board.players[p].field.spirits, ...board.players[p].field.combinedBraves].some((i) => i.instanceId === id))
    for (const r of board.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== hostPid || !r.content.some((c) => c.type === "braveBpBonusZero")) continue
        if (r.sourceInstanceId !== undefined && !onField(r.sourceInstanceId)) continue
        return true
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, pid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "braveBpBonusZero") continue
                if (effect.constraint.side === "opponent" && pid === hostPid) continue
                if (effect.turn === "own" && board.turnPlayer !== pid) continue // 見出し『自分のターン』（BS23-008）
                if (!entryActive(board, pid, inst, effect, level)) continue
                if (effect.whileOwnBurstSet === true && !board.players[pid].burstSet) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// 手札破棄の関門（BS11-065 満天の牧草地Lv1-2「お互い、手札を破棄できない」）。
// pid は破棄しようとしている本人（両陣営に効く制約なので現状は参照しないが、片側限定の制約が
// 増えたときのために引数を持たせてある）。手札破棄は約18種のアクションに散っているため、
// 共通ヘルパー化はせず各ハンドラの先頭でこの述語を見て早期リターンする形にする
export function canDiscardHand(board: Board, pid: PlayerId): boolean {
    if (board.phase === "main" && hasGlobalConstraint(board, "noHandDiscardInMain")) return false
    // BS15-052天蒼元帥チョウハッカイ：お互い、効果では手札を破棄できない（ステップを問わない）。
    // 今ある手札の破棄はすべて効果か、効果が与えた払い方・効果が要求するもの（ビクティム・ブロックのコスト。10-30 ユーザー決定）
    if (hasGlobalConstraint(board, "noHandDiscardByEffect")) return false
    return true
}
// pid は「ブレイヴをスピリット状態にできない」側か（BS11-X02 滅神星龍ダークヴルム・ノヴァLv3）。
// 発生源の持ち主から見た相手だけに効くので、pid 以外のフィールドの発生源を見る
export function cantSpiritStateBrave(board: Board, pid: PlayerId): boolean {
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        if (owner === pid) continue
        for (const inst of effectSources(board, owner)) {
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "opponentCantSpiritStateBrave") continue
                if (!entryActive(board, owner, inst, effect, currentLevel(inst).level)) continue
                return true
            }
        }
    }
    return false
}

// globalConstraint "opponentBraveConditionMinCost"（BS21-X06 Lv2）：hostOwnerPid の側のブレイヴの合体条件に足される「コストN以上」。
// 元の条件に加えて満たす必要がある（2026-11-06 ユーザー確認）。複数の発生源があれば最も高い値。
// そのブレイヴの合体条件を無視できるホストは元の条件ごと無視するので足さない。braveCardId 省略時は
// 無視の有無だけを見る（分離の入口 braveConditionGate がホスト単位で先に聞く経路。ブレイヴごとの
// 最終判定は matchesBraveCondition が braveCardId を渡して行う）
export function braveExtraMinCostFor(
    board: Board,
    hostOwnerPid: PlayerId,
    host: CardInstance,
    braveCardId?: string,
): { minCost: number; sourceOwner: PlayerId } | null {
    if (braveCardId !== undefined ? braveConditionIgnored(board, hostOwnerPid, host, braveCardId) : activeConstraints(board, hostOwnerPid, host).some((c) => c.type === "ignoreBraveCondition")) return null
    let found: { minCost: number; sourceOwner: PlayerId } | null = null
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        if (owner === hostOwnerPid) continue
        for (const inst of effectSources(board, owner)) {
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentBraveConditionMinCost") continue
                if (!entryActive(board, owner, inst, effect, currentLevel(inst).level)) continue
                noteCoverage(effect, "globalConstraint")
                if (found === null || effect.constraint.minCost > found.minCost) found = { minCost: effect.constraint.minCost, sourceOwner: owner }
            }
        }
    }
    return found
}

// リフレッシュステップで合体していないスピリットを1体しか回復できないか（両陣営の発生源を見る。回復の禁止は cantRefresh.ts）
export function refreshRestrictionsFor(board: Board): { onlyOneUncombined: boolean } {
    const result = { onlyOneUncombined: false }
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, owner)) {
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (!entryActive(board, owner, inst, effect, currentLevel(inst).level)) continue
                if (effect.constraint.type === "refreshOnlyOneUncombined") result.onlyOneUncombined = true
            }
        }
    }
    return result
}

// F61（BSC24-X05-1）・F52A-2（BS52-015_B）：リフレッシュステップの手順でトラッシュのコアをリザーブに戻す処理を止める継続制約。
// 同ステップ中の効果によるコア戻しは止めない（手順側の refreshStepCore だけが呼ぶ）。
// 複数あるときは "all" を優先し、なければ "soulCore"、該当なしなら null を返す
export function refreshTrashCoreReturnBlocked(board: Board, pid: PlayerId): "all" | "soulCore" | null {
    let soulCoreOnly = false
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "noRefreshTrashCoreReturn") continue
                if (!entryActive(board, sourcePid, source, effect, level)) continue
                if (effect.constraint.side !== "both" && sourcePid === pid) continue
                if (effect.phase !== undefined && effect.phase !== board.phase) continue
                if (effect.turn === "own" && board.turnPlayer !== sourcePid) continue
                if (effect.turn === "opponent" && board.turnPlayer === sourcePid) continue
                noteCoverage(effect, "globalConstraint")
                if (effect.constraint.scope === "all") return "all"
                soulCoreOnly = true
            }
        }
    }
    return soulCoreOnly ? "soulCore" : null
}

// F3435-18（BSC35-027）：リフレッシュステップの手順でトラッシュのコアをリザーブに戻せない個数の合計。
// 発生源ごとに maxPerSource を上限として数え、複数あれば合計する（Q12386）。効果による戻しは止めない（Q12385）
export function refreshTrashCoreReturnMinusFor(board: Board, pid: PlayerId): number {
    let total = 0
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "refreshTrashCoreReturnMinus") continue
                if (!entryActive(board, sourcePid, source, effect, level)) continue
                if (effect.constraint.side !== "both" && sourcePid === pid) continue
                if (effect.phase !== undefined && effect.phase !== board.phase) continue
                if (effect.turn === "own" && board.turnPlayer !== sourcePid) continue
                if (effect.turn === "opponent" && board.turnPlayer === sourcePid) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, sourcePid, effect.condition, source, card(source.cardId).type)) continue
                noteCoverage(effect, "globalConstraint")
                // Q12382：「スピリット1体につき」の効果では2体数え（spiritCountWeight）を使わないため countingSourceType を渡さない
                const raw = countAuraCounter(board, sourcePid, effect.constraint.counter, source)
                total += Math.max(0, Math.min(effect.constraint.maxPerSource, raw))
            }
        }
    }
    return total
}

// フィールド全体制約 costCantAct（両陣営）：コストがmaxCost以下（またはcostsに完全一致）のスピリットは
// アタック/ブロックができない（BS05白夜の虚空Lv1=maxCost1、青嵐の虚空Lv1=maxCost2、BS02グレートウォール=costs[6,8]）。
// hasGlobalConstraintの単純boolean判定と異なり、具体的なしきい値を比較する必要があるため専用の判定関数にする。
// このconst自体は単一のコスト値を受け取る低レベル判定。場のインスタンスに対して呼ぶ場合は
// 付与コストも考慮する instCostCantAct を使うこと
export function costCantAct(board: Board, cost: number): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        // effectSources()：このターンだけの仮想発生源（マジックが貸した継続効果）も含める
        for (const inst of effectSources(board, pid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "costCantAct") continue
                if (!entryActive(board, pid, inst, effect, level)) continue
                const { maxCost, costs } = effect.constraint
                if (costs !== undefined ? costs.includes(cost) : maxCost !== undefined && cost <= maxCost) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// フィールド上のインスタンスに対する「全体制約による行動不可」判定。実コストに加えて、道化師クランの
// tempAlsoCosts／alsoCostsContinuous（「コストNとしても扱う」）のいずれかが該当すれば行動不可とする。
// **コスト条件（costCantAct）に加えてレベル条件（levelCantAct）も見る**
// （アタック可否／ブロック可否／mustAttack対象判定はこちらを使うこと。名前は歴史的にコスト由来だが、
//  サーバーとクライアントの唯一の入口なので、新しい行動不可の軸はここへ足して両者を同時に揃える）
export function instCostCantAct(board: Board, inst: CardInstance): boolean {
    if (instAllCosts(inst).some((cost) => costCantAct(board, cost))) return true
    if (levelCantAct(board, currentLevel(inst).level)) return true
    const instPid = battlerOwnerOf(board, inst)
    if (instPid !== undefined) {
        const opp = instPid === "p1" ? "p2" : "p1"
        for (const source of effectSources(board, opp)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "filterCantAct") continue
                if (!entryActive(board, opp, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === opp)) continue
                if (!continuousEffectReaches(board, instPid, inst, { pid: opp, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                if (matchesTarget(board, instPid, inst, effect.constraint.filter)) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// 「スピリットはアタックできない」と書いた効果はアルティメットに当たらない（ULTIMATE_PLAN B1）。minCost はコスト○以上。includeUltimate が真のときだけアルティメットも制限対象（kinds に "ultimate" を含む発生源。BS29-038）
function costBlocksAttack(inst: CardInstance, costs: number[], minCost: number | undefined, includeUltimate = false): boolean {
    if (instKind(inst) === "ultimate" && !includeUltimate) return false
    return instAllCosts(inst).some((cost) => costs.includes(cost) || (minCost !== undefined && cost >= minCost))
}

// BS12-X05戦神乙女ヴィエルジェ：発生源の持ち主から見た**相手**のスピリットのうち、コストが
// 配列のいずれかと完全一致するものはアタックできない（ブロックは可能。片側限定。cantSpiritStateBraveと同じ
// 「相手側だけを見る」パターン）
export function instCantAttackByOpponentCost(board: Board, attackerPid: PlayerId, inst: CardInstance): boolean {
    const opp = attackerPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            const constraint = effect.constraint
            if (constraint.type !== "opponentCantAttackByCost" && constraint.type !== "opponentCantAttackByCores") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            // phase/turn指定時は発生源の持ち主(opp)基準でのステップ限定（BS14-053オリンピアの天使ハギトLv2：『相手のアタックステップ』＝opp視点では"opponent"）
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (
                effect.turn !== undefined &&
                effect.turn !== "both" &&
                (effect.turn === "own") !== (board.turnPlayer === opp)
            )
                continue
            if (!continuousEffectReaches(board, attackerPid, inst, { pid: opp, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue // 継続制約も装甲・耐性で受けない個体には効かない（F47-32）
            if (constraint.type === "opponentCantAttackByCores" ? inst.cores === constraint.cores : costBlocksAttack(inst, constraint.costs, constraint.minCost, constraint.kinds !== undefined && constraint.kinds.includes("ultimate"))) {
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// 期間つき効果（playerRule "cantAttackByCostForPid"）：コストが配列のいずれかと一致するこのプレイヤーの
// スピリットはアタックできない（ブロックは可能。globalConstraint opponentCantAttackByCost と同じ判定の期間つき版）
export function timedCantAttackByCost(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return timedPlayerRules(board, pid).some((r) => r.type === "cantAttackByCostForPid" && costBlocksAttack(inst, r.costs, r.minCost))
}

// 器AW：globalConstraint "cantAttackByCost"（両陣営）：コストが配列のいずれかと完全一致するスピリットは
// 持ち主を問わずアタックできない（ブロックは可能。opponentCantAttackByCostの両陣営版。BS13-035オリンピアの天使オク）
export function instCantAttackByCost(board: Board, inst: CardInstance): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "cantAttackByCost") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                // phase/turn指定時は発生源の持ち主(pid)基準でのステップ限定（instCantAttackByOpponentCostと同じ読み）
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (
                    effect.turn !== undefined &&
                    effect.turn !== "both" &&
                    (effect.turn === "own") !== (board.turnPlayer === pid)
                )
                    continue
                const instType = card(inst.cardId).type
                if (instType !== "spirit" && instType !== "ultimate") continue
                if (!constraint.kinds.includes(instType)) continue
                const instPid = battlerOwnerOf(board, inst)
                if (instPid !== undefined && !continuousEffectReaches(board, instPid, inst, { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue // F47-32
                if (costBlocksAttack(inst, constraint.costs, constraint.minCost, instType === "ultimate")) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// globalConstraint "cantBlockByCost"（両陣営）：コストが配列のいずれかと完全一致するスピリットは
// 持ち主を問わずブロックできない（アタックは可能。instCantAttackByCostのブロック版。BS17-071）
export function instCantBlockByCost(board: Board, inst: CardInstance): boolean {
    const costsOfBlocker = instAllCosts(inst)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "cantBlockByCost" && constraint.type !== "opponentCantBlockByCost") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (constraint.type === "opponentCantBlockByCost") {
                    if (battlers(board.players[pid]).some((s) => s.instanceId === inst.instanceId)) continue
                    if (effect.phase !== undefined && board.phase !== effect.phase) continue
                    if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                }
                const instPid = battlerOwnerOf(board, inst)
                if (instPid !== undefined && !continuousEffectReaches(board, instPid, inst, { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue // F47-32
                if (costsOfBlocker.some((cost) => constraint.costs.includes(cost))) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// 器BM：globalConstraint "attackRequiresCoreToll"（両陣営）：コストがmaxCost以下のスピリットが
// アタックするとき、持ち主のリザーブのコア1個を持ち主のトラッシュに置かなければアタックできない。
// instCantAttackByCostと同じ両陣営走査だが、こちらは「不可」でなく「要求」を返す判定なので専用関数にする
// （BS13-043鳥人イカロッシュ）
export function instAttackRequiresCoreToll(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    const targets = coInsts && coInsts.length > 0 ? [inst, ...coInsts] : [inst]
    const counted = new Set<string>()
    let total = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "attackRequiresCoreToll") continue
                if (constraint.from === "self") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                // side:"opponent"指定時は発生源の持ち主(pid)から見た相手のアタックだけ
                if (constraint.side === "opponent" && attackerPid === pid) continue
                // phase/turn指定時は発生源の持ち主(pid)基準（attackPayTollCountと同じ読み）
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                const maxCost = constraint.maxCost
                const matches = targets.some(
                    (t) =>
                        (maxCost === undefined || instAllCosts(t).some((cost) => cost <= maxCost)) &&
                        (constraint.filter === undefined || matchesTarget(board, attackerPid, t, constraint.filter, source.instanceId)),
                )
                if (!matches) continue
                if (constraint.noStack) { const k = `${pid}:${card(source.cardId).name}`; if (counted.has(k)) continue; counted.add(k) }
                // 重複する（Q22609・Q24150・Q16650・Q3300）。noStack:true のときは同じカード名で1回のみ（WSB-12・BS49-085）。2体同時アタックは効果1つにつき1回（Q23003）
                noteCoverage(effect, "globalConstraint")
                total += constraint.count ?? 1
            }
        }
    }
    return total
}

// アタック／ブロックの宣言で、その個体自身のコアをトラッシュに置く個数（attackRequiresCoreToll from:"self"・blockRequiresSelfCoreToll）。
// 効果ごとに数える（Q4928）。既定は【装甲】などで効果が届かない個体は0（Q4927）。
// blockIfImmune:true のときは効果を受けない個体はコアを置けないため宣言不可（blocked:true、BSC22-105・Q23613）
function selfCoreTollCheck(board: Board, actorPid: PlayerId, inst: CardInstance, act: "attack" | "block"): { count: number; voidCount: number; blocked: boolean } {
    let count = 0
    let voidCount = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type !== "attackRequiresCoreToll" && c.type !== "blockRequiresSelfCoreToll") continue
                if (act === "attack" ? c.type !== "attackRequiresCoreToll" || c.from !== "self" : c.type !== "blockRequiresSelfCoreToll") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (c.side === "opponent" && actorPid === pid) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                if (c.filter !== undefined && !matchesTarget(board, actorPid, inst, c.filter, source.instanceId)) continue
                // Q28727：【転神】中の創界神ネクサスはスピリット対象のコア移動を受けないため、トラッシュへ置けず宣言不可
                if (isTenshin(inst)) {
                    noteCoverage(effect, "globalConstraint")
                    return { count: 0, voidCount: 0, blocked: true }
                }
                const reaches = continuousEffectReaches(board, actorPid, inst, { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })
                if (!reaches) {
                    if (c.type === "attackRequiresCoreToll" && c.blockIfImmune === true) {
                        noteCoverage(effect, "globalConstraint")
                        return { count: 0, voidCount: 0, blocked: true }
                    }
                    continue
                }
                noteCoverage(effect, "globalConstraint")
                const n = c.count ?? 1
                if (c.nonSoulToVoidWhen !== undefined && board.players[pid].trashCards.some((cid) => card(cid).name === c.nonSoulToVoidWhen!.ownTrashHasName)) {
                    voidCount += n
                } else {
                    count += n
                }
            }
        }
    }
    return { count, voidCount, blocked: false }
}
export const attackSelfCoreTollCheck = (board: Board, attackerPid: PlayerId, inst: CardInstance): { count: number; voidCount: number; blocked: boolean } => selfCoreTollCheck(board, attackerPid, inst, "attack")
export const blockSelfCoreTollCheck = (board: Board, blockerPid: PlayerId, inst: CardInstance): { count: number; voidCount: number; blocked: boolean } => selfCoreTollCheck(board, blockerPid, inst, "block")
export const attackSelfCoreToll = (board: Board, attackerPid: PlayerId, inst: CardInstance): number => {
    const r = selfCoreTollCheck(board, attackerPid, inst, "attack")
    return r.count + r.voidCount
}
export const blockSelfCoreToll = (board: Board, blockerPid: PlayerId, inst: CardInstance): number => {
    const r = selfCoreTollCheck(board, blockerPid, inst, "block")
    return r.count + r.voidCount
}

// 期間つきプレイヤールール attackBlockSelfCoreToVoidToll。
// プレイヤーと個体の両方を対象にし、効果を受けない個体はコアをボイドに置けないため宣言不可（Q25451）
export function selfCoreToVoidToll(board: Board, actorPid: PlayerId, inst: CardInstance): { count: number; blocked: boolean } {
    const kind = instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    let count = 0
    for (const r of board.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== actorPid) continue
        for (const c of r.content) {
            if (c.type !== "playerRule" || c.rule.type !== "attackBlockSelfCoreToVoidToll") continue
            if (c.activeWhile !== undefined && handSizeOf(board.players[actorPid]) < c.activeWhile.handAtLeast) continue
            if (c.rule.kinds !== undefined && !c.rule.kinds.includes(kind)) continue
            // Q28727：【転神】中の創界神ネクサスはコアをボイドに置けないため宣言不可
            if (isTenshin(inst)) return { count: 0, blocked: true }
            const reaches = continuousEffectReaches(board, actorPid, inst, {
                pid: r.ownerPid,
                type: r.sourceType,
                colors: r.sourceColors,
                instanceId: r.sourceInstanceId,
                cardId: r.sourceCardId,
            })
            if (!reaches) return { count: 0, blocked: true }
            count += c.rule.count ?? 1
        }
    }
    return { count, blocked: false }
}

// attackPayToll（26RSD06-011）：発生源の持ち主から見た相手のスピリットが、アタックのためにリザーブからトラッシュへ置くコア数。
// 〔重複不可〕は同じカード名の発生源を1回分に数える
export function attackPayTollCount(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    const sourcePid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const levels = coInsts && coInsts.length > 0 ? [currentLevel(inst).level, ...coInsts.map((c) => currentLevel(c).level)] : [currentLevel(inst).level]
    const counted = new Set<string>()
    let total = 0
    for (const source of effectSources(board, sourcePid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackPayToll") continue
            if (!entryActive(board, sourcePid, source, effect, sourceLevel)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "opponent" && board.turnPlayer === sourcePid) continue
            if (effect.turn === "own" && board.turnPlayer !== sourcePid) continue
            if (!levels.includes(effect.constraint.attackerLevel)) continue
            if (effect.constraint.noStack) {
                const key = card(source.cardId).name
                if (counted.has(key)) continue
                counted.add(key)
            }
            total += effect.constraint.count
        }
    }
    return total
}

// アタックの宣言でリザーブからトラッシュへ置くコアの合計（attackRequiresCoreToll の1個と attackPayToll）
export function attackTollTotal(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    return instAttackRequiresCoreToll(board, attackerPid, inst, coInsts) + attackPayTollCount(board, attackerPid, inst, coInsts)
}

// 器BV：globalConstraint "cantAttackIfFewOwnSpirits"（両陣営それぞれ独立に判定）：
// attackerPid のフィールドのスピリット数がatMost体以下ならアタックできない（BS13-071巨人港）
export function instCantAttackByFewOwnSpirits(board: Board, attackerPid: PlayerId, inst: CardInstance): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "cantAttackIfFewOwnSpirits") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (countedSpirits(board.players[attackerPid]).length <= constraint.atMost) return true
            }
        }
    }
    return false
}

// BS51-X09（Q23051）：発生源の持ち主自身に効く「カード名に exceptNameContains を含まないカードは手札に戻せない」
export function ownCantReturnFromTrashToHand(board: Board, pid: PlayerId, cardId: string): boolean {
    const names = [card(cardId).name, ...grantedZoneNames(board, pid, cardId)]
    return effectSources(board, pid).some((inst) =>
        card(inst.cardId).effects.some((effect) =>
            effect.kind === "globalConstraint" &&
            effect.constraint.type === "ownCantReturnFromTrashToHand" &&
            !names.some((n) => n.includes((effect.constraint as { exceptNameContains: string }).exceptNameContains)) &&
            entryActive(board, pid, inst, effect, currentLevel(inst).level),
        ),
    )
}

// 器BO：globalConstraint "opponentCantReturnFromTrashToHand"。pid は「トラッシュから手札に戻そうとしている本人」。
// cantSpiritStateBraveと同じ「発生源の持ち主から見た相手だけに効く」パターン（BS13-044吟遊詩人のオルフェLv2）
export function opponentCantReturnFromTrashToHand(board: Board, pid: PlayerId): boolean {
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        if (owner === pid) continue
        for (const inst of effectSources(board, owner)) {
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "opponentCantReturnFromTrashToHand") continue
                if (!entryActive(board, owner, inst, effect, currentLevel(inst).level)) continue
                return true
            }
        }
    }
    return false
}

// フィールド全体制約 levelCantAct（両陣営）：currentLevel が指定リストに含まれるスピリットは
// アタックとブロックができない（costCantAct のレベル版。BS07腐りゆく湖沼Lv2＝Lv1）
export function levelCantAct(board: Board, level: number): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, pid)) {
            const sourceLevel = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "levelCantAct") continue
                if (!entryActive(board, pid, inst, effect, sourceLevel)) continue
                if (effect.constraint.levels.includes(level)) return true
            }
        }
    }
    return false
}

// このアタックで、防御側のライフが1回に減る**上限**を返す唯一の入口。
// 0＝減らない／Infinity＝制限なし。実際の減少量は Math.min(アタッカーのシンボル数, max)。
//
// **「減るか／減らないか」ではなく値で返す**のが要点（2026-08-16 ユーザー提案）。
// 「〇しか減らない」「減らない」は lifeGuard の max として合流する。今後この種の効果が増えてもここに集まる。
// クライアントが「このアタックはライフに通るか」を判定するのにも使える（純粋な述語なので shared に置ける）。
//
// ⚠️ **副作用のあるものはここに入れない**。
//    六花の司書長サーガ（ライフの代わりにデッキを破棄する）と、GameState 依存の
//    hasLifeDamageNegate は、呼び出し側（GameEngine.resolveLifeDamage）が別に見る
export function lifeDamageLimit(
    board: Board,
    defenderPid: PlayerId,
    attacker: CardInstance,
): { max: number; reduce: number; reason?: string } {
    // 硝子の女神フレイア／ミストカーテン：このアタッカーのダメージそのものが打ち消されている
    if (attacker.lifeDamageNegatedFor === defenderPid) {
        return { max: 0, reduce: 0, reason: "このアタックのライフダメージは打ち消されている" }
    }
    // BS08空帝竜騎プラチナム：アタッカーの実効BPが発生源以下なら減らない
    if (protectedByBpUpToSelf(board, defenderPid, attacker)) {
        return { max: 0, reduce: 0, reason: "BP条件によりライフが減らない" }
    }
    const q: LifeLossQuery = { pid: defenderPid, amount: Number.POSITIVE_INFINITY, cause: "attack", actorPid: defenderPid === "p1" ? "p2" : "p1", sourceInstance: attacker }
    // 不減・下限・1回／スピリット1体ごとの上限は lifeGuard が持ち、lifeLossAllowed が畳む。amount 無限＝「いくつまで減らせるか」
    const max = lifeLossAllowed(board, q)
    const { reduce } = lifeGuardBounds(board, q)
    if (max === 0) return { max, reduce, reason: "このターンはライフが減らない" }
    if (Number.isFinite(max)) return { max, reduce, reason: `このターンはライフが${max}しか減らない` }
    return { max, reduce }
}


export interface LifeLossQuery {
    pid: PlayerId // ライフが減る側
    amount: number // 減らしたい量（上限を調べるだけなら Infinity）
    cause: "attack" | "effect" | "cost"
    actorPid: PlayerId
    sourceType?: CardType | undefined
    extraSourceTypes?: CardType[] | undefined
    sourceInstance?: CardInstance | undefined // アタッカー、または効果・コストの発生源。スピリットのときだけ「1体から」の上限に数える
    floor?: number | undefined // この効果だけの下限（neverZero）
}

// ライフを減らす処理の制限を1か所に集めた問い合わせ。0〜amount の「減らせる量」を返す。
// アタックだけの制限（打ち消し・コスト条件・BP条件・1回あたりの上限）は lifeDamageLimit が持つ。
// 原因を問わず効く扱いは EFFECT_GATE §4 の 4（2026-10-30 ユーザー確認）
export function lifeLossAllowed(board: Board, q: LifeLossQuery): number {
    const { pid } = q
    if (q.actorPid !== pid && cantReduceOpponentLife(board, q.sourceInstance)) return 0
    // noLifeDamage の includeEffects（BS19-106）：減らしに来た効果の発生源が「アタック/効果では減らない」を
    // 指定されたスピリットそのもののときは減らせない
    if (q.cause === "effect" && q.actorPid !== pid && q.sourceInstance?.lifeDamageEffectsNegatedFor === pid) return 0
    const guard = lifeGuardBounds(board, q)
    const base = Number.isFinite(q.amount) ? Math.max(0, q.amount - guard.reduce) : q.amount
    let allowed = Math.min(base, guard.max)
    let floor = Math.max(q.floor ?? 0, guard.floor)
    // 「このネクサスをトラッシュに置くことで0を回避」型は、ライフを払って0にするコストだけは止める（COST_MODEL §9）
    if (q.cause === "cost") floor = Math.max(floor, ownLifeFloorByCostSelfToTrash(board, pid))
    if (floor > 0) allowed = Math.min(allowed, Math.max(0, board.players[pid].life - floor))
    // 期間つきの「自分のライフはそれから N しか減らされない」（26RBS03-079）。lifeGuard の per:"spirit" と同じ lifeDealtThisTurn で数える
    const spirit = q.sourceInstance && instKind(q.sourceInstance) === "spirit" ? q.sourceInstance : undefined
    if (spirit?.lifeCapThisTurn !== undefined) allowed = Math.min(allowed, Math.max(0, spirit.lifeCapThisTurn - (spirit.lifeDealtThisTurn?.[pid] ?? 0)))
    return allowed
}

// ownLifeFloor（costSelfToTrash 版。BS14-084）：ダメージ計算の時点で下限として効くと、コストを払わずに0回避が成立してしまうので、
// ライフを払って0にするコストだけを止める。実際の0回避は tryOwnLifeFloorByCost が life<=0 の判定直後に任意コスト付きで処理する
function ownLifeFloorByCostSelfToTrash(board: Board, pid: PlayerId): number {
    let floor = 0
    for (const source of effectSources(board, pid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "ownLifeFloor") continue
            if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
            floor = Math.max(floor, effect.constraint.floor)
        }
    }
    return floor
}

// BS11-X06 Lv3「このスピリットが回復状態の間、相手のライフを減らせない」は『このスピリットのアタック時』の効果なので、
// 効くのは発生源の個体自身がアタック中（バトルのアタッカー）で回復状態のときだけ（2026-11-24 ユーザー確認。公式 Q3069）。
// 同じプレイヤーの別スピリットのアタックや、アタック中でないときの効果ダメージは止めない。アタック中は原因（アタック/効果）を問わない
export function cantReduceOpponentLife(board: Board, source: CardInstance | undefined): boolean {
    if (!source || source.isRested || !isAttacking(board, source.instanceId)) return false
    return card(source.cardId).effects.some(
        (effect) =>
            effect.kind === "globalConstraint" &&
            effect.constraint.type === "cantReduceOpponentLifeWhileSelfRefreshed" &&
            entryActive(board, battlerOwnerOf(board, source), source, effect, currentLevel(source).level),
    )
}

// このターンだけの強制アタック（timedEffect の内容 mustAttack。指定先なしの通常強制のみ）が、恒久的な constraint:"mustAttack" と同じ扱いで掛かっているか
export function mustAttackThisTurn(board: Board, _pid: PlayerId, inst: CardInstance): boolean {
    return timedContentsOn(board, inst).some((c) => c.type === "mustAttack" && c.targetInstanceId === undefined)
}

// 「このステップの最初に必ずアタックする」（until:"firstAttack"）を受けているか。受けている間は他のスピリットでアタックできない
export function mustAttackFirst(board: Board, inst: CardInstance): boolean {
    return board.timedEffects.some(
        (r) =>
            r.until === "firstAttack" &&
            r.target.kind === "instance" &&
            r.target.instanceId === inst.instanceId &&
            r.content.some((c) => c.type === "mustAttack"),
    )
}

// このターンだけの疲労状態ブロック許可（timedEffect の内容 canBlockWhileRested。constraint:"canBlockWhileRested" のターン付与版）
export function canBlockWhileRestedThisTurn(board: Board, _pid: PlayerId, inst: CardInstance): boolean {
    return timedContentsOn(board, inst).some((c) => c.type === "canBlockWhileRested")
}

// constraint:"protectOwnLifeByBpUpToSelf"（BS08空帝竜騎プラチナム）：ブロックされなかったアタッカーの
// 実効BPが、defenderPid の場にいるこの制約持ちスピリット自身の実効BP以下のとき、そのアタックでは
// defenderPid のライフが減らない（片側のみ）。ライフダメージ直前（resolveLifeDamage）から呼ぶ
export function protectedByBpUpToSelf(
    board: Board,
    defenderPid: PlayerId,
    attacker: CardInstance,
): boolean {
    const attackerPid: PlayerId = battlerOwnerOf(board, attacker)
    const attackerBp = effectiveBp(board, attackerPid, attacker)
    return board.players[defenderPid].field.spirits.some(
        (inst) =>
            attackerBp <= effectiveBp(board, defenderPid, inst) &&
            activeConstraints(board, defenderPid, inst).some((c) => c.type === "protectOwnLifeByBpUpToSelf"),
    )
}

// フィールド全体制約 noOpponentTriggerByColor（片側のみ）：発生源の持ち主から見た**相手**の、
// 指定色のスピリットの、指定した『〇〇時』効果は発揮されない（SD01-031 朝焼け岬Lv2＝紫の『召喚時』『破壊時』）。
// ownerPid はこれから誘発しようとしているスピリットの持ち主。その**相手**のフィールドだけを走査する。
// fireTrigger の入口から呼ぶため、封じられるのは『』でカテゴライズされた効果（kind:"triggered"）だけで、
// ネクサスの常在効果による reviveOnDestroy は対象にならない（docs/design/CONJUNCTION.md）
export function noOpponentTriggerByColor(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    event: TriggerEvent,
): boolean {
    // BS15共通器：bothSides指定のエントリは、発生源がinst自身と同じ陣営にあっても効く
    // （主語の無い効果文＝両陣営対象。BS15-072渦巻く大海峡Lv2）。既定（bothSidesなし）は従来どおり
    // 「ownerPidから見た相手」の発生源だけを見る
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const isOpponentSide = pid !== ownerPid
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "noOpponentTriggerByColor") continue
                if (!isOpponentSide && effect.constraint.bothSides !== true) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.whileOwnBurstSet === true && !board.players[pid].burstSet) continue
                if (!effect.constraint.triggers.includes(event)) continue
                if (effect.constraint.color !== undefined && !instHasColor(inst, effect.constraint.color)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// フィールド全体制約 noSummonTriggerByCost（両陣営）：コストがmaxCost以下のスピリットの
// 『このスピリットの召喚時』効果は発揮されない（BS08共鳴する音叉の塔）。召喚時トリガーの発火直前に判定する
export function noSummonTriggerByCost(board: Board, inst: CardInstance, instOwnerPid?: PlayerId, nexusDeploy = false): boolean {
    // 器AU：endStepLock("summonTrigger")（BS13-081）
    if (!nexusDeploy && isEndStepLocked(board, "summonTrigger")) return true
    const isUltimate = instKind(inst) === "ultimate"
    const isBrave = card(inst.cardId).type === "brave"
    const costs = instAllCosts(inst)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            if (!nexusDeploy && instOwnerPid !== undefined && isOpponentSpiritSuppressedDuringSummon(board, instOwnerPid, card(inst.cardId), pid, source, undefined, "afterSummon")) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "noSummonTriggerByCost") continue
                const c = effect.constraint
                if (nexusDeploy && c.includeNexusDeploy !== true && c.nexusMaxCost === undefined) continue
                if (!nexusDeploy && ((c.excludeUltimate === true && isUltimate) || (c.excludeBrave === true && isBrave))) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (c.side === "opponent" && (instOwnerPid === undefined || instOwnerPid === pid)) continue
                if ((effect.phase !== undefined && board.phase !== effect.phase) || (effect.turn === "own" && pid !== board.turnPlayer) || (effect.turn === "opponent" && pid === board.turnPlayer)) continue
                // colors（BS42-078-1）と相手の耐性（合体ブレイヴは合体先：Q22815）
                if (c.colors !== undefined && !instColors(inst).some((col) => c.colors!.includes(col))) continue
                if (!nexusDeploy && instOwnerPid !== undefined && pid !== instOwnerPid) {
                    const src = { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId }
                    const targets = isBrave && inst.braveCombined ? hostsOf(board.players[instOwnerPid], inst) : [inst]
                    if (targets.length > 0 && targets.every((t) => !continuousEffectReaches(board, instOwnerPid, t, src))) continue
                }
                if (c.hasFamilyOtherThan !== undefined && (nexusDeploy || instKind(inst) !== "spirit" || instOwnerPid === undefined || !hasFamilyOtherThan(board, instOwnerPid, inst, c.hasFamilyOtherThan))) continue
                const cap = nexusDeploy ? c.nexusMaxCost : c.maxCost
                if (cap === undefined || costs.some((cost) => cost <= cap)) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// フィールド全体制約 noReductionBySummonCost：本来のコストがmaxCost以下のスピリットカードを
// 召喚するとき、軽減シンボルによるコスト軽減ができなくなる（BS08超時空重力炉・BS32-034ハクドウトカゲ）。
// side:"opponent" なら発生源の持ち主から見た相手だけ、省略・"both" なら両陣営。
// **カード静的なコスト**（軽減前の値）で判定する。effectiveCost（shared/cost.ts）から呼ぶ
export function noReductionBySummonCost(board: Board, staticCost: number, summonerPid: PlayerId | undefined, cardData: CardData | undefined, suppCtx: SummonSuppressionContext | undefined, fromHand: boolean): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            if (summonerPid !== undefined && cardData !== undefined && isOpponentSpiritSuppressedDuringSummon(board, summonerPid, cardData, pid, source, suppCtx)) continue
            if (summonerPid !== undefined && pid !== summonerPid && handIgnoresBan(board, summonerPid, fromHand, pid, card(source.cardId).type, cardData?.cardId)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "noReductionBySummonCost") continue
                if (cardData !== undefined && !effect.constraint.cardTypes.includes(cardData.type)) continue
                if (
                    cardData !== undefined &&
                    effect.constraint.familyExclude !== null &&
                    (summonerPid !== undefined
                        ? cardHasFamily(board, summonerPid, cardData, effect.constraint.familyExclude)
                        : [effect.constraint.familyExclude].flat().some((f) => cardData.family.includes(f)))
                ) {
                    continue
                }
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                if (effect.constraint.side === "opponent" && summonerPid === pid) continue
                if (staticCost <= effect.constraint.maxCost) {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    return false
}

// フィールド全体制約 handReductionVoid（両陣営）：手札にあるカードの軽減シンボルを無いものとして扱う。
// 印刷の軽減シンボルだけでなく、効果で付与された軽減シンボルも対象（2026-12-09 ユーザー確認。BS29-069・BS19-078）。
// 対象のカードについて、すべての発生源の excludeSymbols に共通して含まれるシンボルだけを返す。
// 対象外のときは null を返す（呼び出し側はそのまま通す）。effectiveCost（shared/cost.ts）から呼ぶ
export function handReductionVoidFor(board: Board, cardData: CardData, summonerPid: PlayerId | undefined, suppCtx: SummonSuppressionContext | undefined): SymbolMark[] | null {
    let kept: SymbolMark[] | null = null
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            if (summonerPid !== undefined && isOpponentSpiritSuppressedDuringSummon(board, summonerPid, cardData, pid, source, suppCtx)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "handReductionVoid") continue
                if (!effect.constraint.cardTypes.includes(cardData.type)) continue
                if (cardData.cost > effect.constraint.maxPrintedCost) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                // エントリに区間の指定（phase / turn）があれば、その区間でだけ効く（noSummonTriggerByCost と同じ見方）
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                // 計測点：このカードにこの制約が掛かった（印刷＋付与の軽減シンボルを落とす）
                noteCoverage(effect, "globalConstraint")
                const excludes: SymbolMark[] = effect.constraint.excludeSymbols
                kept = kept === null ? [...excludes] : kept.filter((s) => excludes.includes(s))
            }
        }
    }
    return kept
}

export { hasMagicImmunity, hasBounceImmunity, cantBounceActive, hasDestroyImmunity, hasTimedEffectDestroyImmunity, ownBounceImmunityNegated, ownBounceImmunityNegatedForPid } from "./immunity"

// この個体にいま掛かっている期間つき効果の内容（docs/design/TIMED_EFFECTS.md）。1体指定と「すべて」の両方を追加順に返す。
// 「すべて」は判定のたびに照合するので、効果の解決後に場に出たスピリットにも効く（2026-09-24 ユーザー確認）
export function hasTimedUnblockable(board: Board, inst: CardInstance): boolean {
    return timedContentsOn(board, inst).some((c) => c.type === "unblockable")
}

export function timedContentsOn(board: Board, inst: CardInstance): TimedContent[] {
    return timedRecordsOn(board, inst).flatMap((r) => r.content)
}

// この個体（アルティメット）に掛かっている uTriggerDestroyBpBonus の合計。destroyBpThresholdBonus の期間つき版（SJ14-27-3）。
// 数値で書かれた上限のときだけ乗る（forUltimate と同じ条件は呼び出し側で見る）
export function uTriggerDestroyBpBonusOn(board: Board, inst: CardInstance | undefined): number {
    if (inst === undefined) return 0
    return timedContentsOn(board, inst).reduce((n, c) => (c.type === "uTriggerDestroyBpBonus" ? n + c.amount : n), 0)
}

// 「ネクサスすべて」「創界神ネクサスすべて」に掛ける期間つきルールの、対象になる置き場。ネクサスに掛けるルールでなければ undefined
export function nexusRuleZone(player: Board["players"][PlayerId], content: Board["timedEffects"][number]["content"]): CardInstance[] | undefined {
    const c = content.find((x) => (x.type === "level" || x.type === "levelCostUp") && x.nexus !== undefined)
    if (c === undefined) return undefined
    return c.type === "level" && c.nexus === "grandwalker" ? player.field.grandwalkers : player.field.nexuses
}

// 記録を出した側（ownerPid）が要る判定のために、当たった記録そのものを記録順で返す
// resist：相手の「すべて」の記録を、この個体の【装甲】などで防げるなら外す（バキュームシンボル。2026-11-12）。
// 耐性の判定の内側（付与された【装甲】を読む timedKeywords）は false で呼ぶ（回り続けないため）
// pick：当たり判定（matchesTarget）より前に記録を絞る。キーワードを読む経路（timedKeywords）が
// 当たり判定の中で自分を呼び直して無限に回るのを、キーワードを含まない記録について止める（BSC05-028）
export function timedRecordsOn(
    board: Board,
    inst: CardInstance,
    resist = true,
    pick?: (r: Board["timedEffects"][number]) => boolean,
): Board["timedEffects"] {
    const p1 = board.players.p1.field
    const pid: PlayerId = p1.spirits.includes(inst) || nexusInstances(board.players.p1).includes(inst) || p1.ultimates.includes(inst) ? "p1" : "p2"
    // 「〜のスピリットすべて」の記録はスピリットにだけ当たる（ネクサスは1体指定の記録か、levelCostUp／level の nexus 指定でだけ受ける）。
    // アルティメットも当たる：kinds の絞り込みは matchesTarget（既定は spirit のみ）が担うので、
    // kinds に ultimate を含まない既存の記録の到達範囲は変わらない（BS29-051-3/051-4 が初の「すべて」＋ultimate 記録）。
    const isSpirit = board.players[pid].field.spirits.includes(inst)
    const isUltimate = board.players[pid].field.ultimates.includes(inst)
    return board.timedEffects.filter((r) => {
        // N10：その個体への適用だけ無効化された記録は当たらない
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === board.turn)) return false
        if (pick && !pick(r)) return false
        if (!whileEntryHolds(board, r)) return false
        if (r.whileCondition !== undefined && !checkAuraCondition(board, r.ownerPid, r.whileCondition)) return false
        const t = r.target
        return t.kind === "instance"
            ? t.instanceId === inst.instanceId
            : t.kind === "braveHost"
              ? bravesOf(board.players[pid], inst).some((b) => b.instanceId === t.braveInstanceId)
              : t.kind === "rule" &&
                (nexusRuleZone(board.players[pid], r.content)?.includes(inst) ?? (isSpirit || isUltimate)) &&
                (t.pid === undefined || t.pid === pid) &&
                matchesTarget(board, pid, inst, t.filter, t.selfInstanceId) &&
                (!resist || continuousEffectReaches(board, pid, inst, { pid: r.ownerPid, type: r.sourceType, colors: r.sourceColors, ...(r.sourceInstanceId !== undefined ? { instanceId: r.sourceInstanceId } : {}), ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}), ...(r.pierce !== undefined ? { pierce: r.pierce } : {}) }))
    })
}

// この個体に期間つき効果で与えられたキーワード（colors＝【装甲】の色、sourceMaxCost＝【PS装甲】【弾幕】の上限コスト）
export function timedKeywords(board: Board, inst: CardInstance): { keyword: Keyword; colors?: Color[]; sourceMaxCost?: number; count?: number }[] {
    return timedRecordsOn(board, inst, false, (r) => r.content.some((c) => c.type === "keyword"))
        .flatMap((r) => r.content)
        .flatMap((c) => (c.type === "keyword" ? [c] : []))
}

// このプレイヤーに掛かっている期間つき効果の記録
// fromHand：手札のカードを使えるかを見るとき true（handIgnoresBan）
export function timedRecordsFor(board: Board, pid: PlayerId, fromHand = false, cardId?: string): TimedRecord[] {
    const open = isBeforeBlockWindow(board)
    return board.timedEffects.filter((r) =>
        r.target.kind === "player" && r.target.pid === pid && (r.until !== "beforeBlock" || open) && (r.until !== "firstAttackBattle" || (board.battle !== null && board.attacksThisTurn === 1)) && (r.until !== "nextOpponentTurn" || board.turnPlayer !== r.ownerPid) && whileEntryHolds(board, r) && (r.whileCondition === undefined || checkAuraCondition(board, r.ownerPid, r.whileCondition)) && !handIgnoresBan(board, pid, fromHand, r.ownerPid, r.sourceType, cardId),
    )
}

// このプレイヤーに掛かっている期間つき効果の内容
// fromHand：手札のカードを使えるかを見るとき true（handIgnoresBan）
export function timedContentsFor(board: Board, pid: PlayerId, fromHand = false, cardId?: string): TimedContent[] {
    return timedRecordsFor(board, pid, fromHand, cardId).flatMap((r) => r.content)
}

// ブロック宣言前のフラッシュタイミングか。ブロックされずにライフで受ける場合はその場でバトルが終わるので、
// battle があって blockerInstanceId が空の間がそのまま「ブロック前」になる
export function isBeforeBlockWindow(board: Board): boolean {
    return !!board.battle && board.battle.blockerInstanceId === null
}

// 手札のカードを使えない制約（cantUseHandCardsForPid・battleLockWhileBattling の lock:"handCards"）に掛かるか。
// 掛かるなら理由、掛からなければ null。手札のカードを使う入口（画面・サーバー）はすべてここを呼ぶ
export function handCardBanned(board: Board, pid: PlayerId, cardId: string): string | null {
    const data = card(cardId)
    const immuneEntry = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : data.effects.find((e) => e.kind === "handUseBanImmune")
    if (
        battleLockedByConstraint(board, pid, "handCards", cardId, true) ||
        opponentCantUseHandCardsActive(board, pid, cardId) ||
        board.effectHandBans?.some((b) => b.targetPid === pid && !handIgnoresBan(board, pid, true, b.ownerPid, b.sourceType, cardId)) === true
    ) {
        if (immuneEntry !== undefined) {
            noteCoverage(immuneEntry, "handUseBanImmune")
        } else {
            return "効果により、手札のカードを使用できません"
        }
    }
    for (const { rule, ownerPid } of timedPlayerRulesWithOwner(board, pid, true, cardId)) {
        if (rule.type !== "cantUseHandCardsForPid") continue
        if (rule.cardType !== undefined && !cardIsType(board, pid, data, rule.cardType)) continue
        if (rule.minCost !== undefined && data.cost < rule.minCost) continue
        if (rule.costs !== undefined && !rule.costs.includes(data.cost)) continue
        if (rule.allowedOnlyColor !== undefined && isOnlyColor(data.colors, rule.allowedOnlyColor)) continue
        // bannedColors は置く時点（timedEffect.ts）で"last"を具体色へ解決済みなので、ここでは配列のみ来る
        if (Array.isArray(rule.bannedColors) && !rule.bannedColors.some((col) => data.colors.includes(col))) continue
        if (immuneEntry !== undefined && ownerPid !== pid) {
            noteCoverage(immuneEntry, "handUseBanImmune")
            continue
        }
        return "効果により、このカードは使えません"
    }
    return null
}

// kind:"castRestriction" の使用時間帯制限（F47-35：BSC32-010・BSC32-040 等）。手札使用・効果使用のどちらからも呼ぶ
export function magicCastRestrictionDenial(board: Board, pid: PlayerId, cardId: string): string | null {
    for (const e of card(cardId).effects) {
        if (e.kind !== "castRestriction") continue
        if (e.notInMainStep && board.phase === "main") {
            noteCoverage(e, "castRestriction")
            return "このカードはメインステップでは使用できない"
        }
        if (e.usablePhaseTurn !== undefined) {
            const pt = e.usablePhaseTurn
            const turnOk = pt.turn === "both" || (pt.turn === "own" ? board.turnPlayer === pid : board.turnPlayer !== pid)
            if (board.phase !== pt.phase || !turnOk) {
                noteCoverage(e, "castRestriction")
                return "このマジックはいまのステップでは使用できません"
            }
        }
    }
    return null
}

// 「本来のコストを支払わなければ使用できない」（F47-35：BSC32-010・BSC32-040）。無償化・ソウルコア1個支払い・効果による無償使用を止める（通常の軽減は可）
export function magicMustPayOriginalCost(cardData: { effects: readonly { kind: string; mustPayOriginalCost?: true }[] }): boolean {
    return cardData.effects.some((e) => {
        if (e.kind !== "castRestriction" || e.mustPayOriginalCost !== true) return false
        noteCoverage(e, "castRestriction")
        return true
    })
}

// useWindow:"beforeBlock" および castRestriction のマジックを、いまの場面で使えるか。使えないなら理由
export function magicUseWindowDenial(board: Board, pid: PlayerId, cardId: string, useTiming: "main" | "flash"): string | null {
    const castDenial = magicCastRestrictionDenial(board, pid, cardId)
    if (castDenial !== null) return castDenial
    const entries = card(cardId).effects.filter((e) => e.kind === "magic" && e.timing === useTiming)
    if (entries.length === 0 || !entries.every((e) => e.kind === "magic" && e.useWindow === "beforeBlock")) return null
    const attackerPid = combatants(board.players.p1).some((s) => isAttacking(board, s.instanceId)) ? "p1" : "p2"
    if (!isBeforeBlockWindow(board) || attackerPid === pid) return "このマジックは相手のアタックのブロック前のフラッシュタイミングでしか使用できません"
    return null
}

// このプレイヤーに掛かっている「このターンの間」の制約
export function timedPlayerRules(board: Board, pid: PlayerId, fromHand = false, cardId?: string): PlayerRuleDef[] {
    return timedPlayerRulesWithOwner(board, pid, fromHand, cardId).map((r) => r.rule)
}

// ownerPid＝その制約を掛けた側（「相手の〜効果を受けない」の判定に使う）
export function timedPlayerRulesWithOwner(board: Board, pid: PlayerId, fromHand = false, cardId?: string): { rule: PlayerRuleDef; ownerPid: PlayerId }[] {
    return timedRecordsFor(board, pid, fromHand, cardId).flatMap((r) =>
        r.content.flatMap((c) =>
            c.type === "playerRule" && (c.activeWhile === undefined || handSizeOf(board.players[pid]) >= c.activeWhile.handAtLeast) ? [{ rule: c.rule, ownerPid: r.ownerPid }] : [],
        ),
    )
}

// このバトルの解決方法（比べるもの・勝敗の逆転）
export function timedBattleContents(board: Board): TimedContent[] {
    return board.timedEffects.flatMap((r) => (r.target.kind === "battle" ? r.content : []))
}

// globalConstraint "battleLockWhileBattling"：holderPid が lock を封じられているか。発生源（合体中のブレイヴはホスト）が
// 現在のバトルの role である間だけ。見る側は発生源の持ち主の相手（holderPid の相手側の発生源を走査する）
export function battleLockedByConstraint(board: Board, holderPid: PlayerId, lock: "burst" | "magic" | "flash" | "handCards" | "tegamotoCards" | "handAndTegamoto" | "accel" | "magicOrAccel", cardId?: string, fromHand = false, faceDown = false): boolean {
    if (!board.battle) return false
    const opp: PlayerId = holderPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "battleLockWhileBattling") continue
            const c = effect.constraint
            const lockMatches =
                c.lock === lock ||
                (c.lock === "magicOrAccel" && (lock === "magic" || lock === "accel")) ||
                (c.lock === "handAndTegamoto" && (lock === "handCards" || lock === "tegamotoCards"))
            if (!lockMatches) continue
            if (c.fromHandOnly && !fromHand) continue // 手札にあるカードの使用だけを止める（BS39-047-2。手元・トラッシュからは使える）
            if (handIgnoresBan(board, holderPid, fromHand, opp, card(source.cardId).type, cardId)) continue
            if (lock === "tegamotoCards" || (lock === "handAndTegamoto" && !fromHand)) {
                if (faceDown ? tegamotoImmuneFor(board, holderPid, opp, { kind: "card", faceDown: true }) : cardId !== undefined && tegamotoImmuneFor(board, holderPid, opp, { kind: "card", cardId, faceDown: false })) continue
            }
            if (c.colors !== undefined && (cardId === undefined || !card(cardId).colors.some((col) => c.colors!.includes(col)))) continue
            if (c.uTriggerHitting !== undefined) {
                if (!uTriggerHittingNow(board, opp, c.uTriggerHitting) || !entryActive(board, opp, source, effect, level)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
            const bodies = c.ownBattler !== undefined
                ? combatants(board.players[opp]).filter((b) => (isAttacking(board, b.instanceId) || battleBlockerIds(board.battle).includes(b.instanceId)) && matchesTarget(board, opp, b, c.ownBattler))
                : (() => {
                      const hosts = hostsForWhileCombined(board.players[opp], source, effect.whileCombined)
                      return hosts.length > 0 ? hosts : [source]
                  })()
            const body = bodies.find((b) => {
                const isAttacker = isAttacking(board, b.instanceId)
                const isBlocker = battleBlockerIds(board.battle).includes(b.instanceId)
                return c.role === "attacker" ? isAttacker : c.role === "blocker" ? isBlocker : isAttacker || isBlocker
            })
            if (body === undefined) continue
            if (!entryActive(board, opp, source, effect, level, c.ownBattler === undefined && body !== source ? body : undefined)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// soulCoreToTrashBlocked は shared/rules/soulCoreTrashBlock.ts へ切り出し（WSB-5）
export { soulCoreFromTrashBlocked, soulCoreToTrashBlocked } from "./soulCoreTrashBlock"

// プレイヤーを対象に「このバトルの間、フラッシュ効果を使えない」が掛かっているか（BSC22-X03-2・Q11775〜Q11777）。
// プレイヤー対象なので手札が相手の効果を受けない耐性を貫通する（handIgnoresBan を通さない）
export function timedAllFlashLocked(board: Board, pid: PlayerId): boolean {
    const open = isBeforeBlockWindow(board)
    return board.timedEffects.some((r) =>
        r.target.kind === "player" && r.target.pid === pid && (r.until !== "beforeBlock" || open) && (r.until !== "firstAttackBattle" || (board.battle !== null && board.attacksThisTurn === 1)) && whileEntryHolds(board, r) && (r.whileCondition === undefined || checkAuraCondition(board, r.ownerPid, r.whileCondition)) && r.content.some((c) => c.type === "battleLock" && c.lock === "allFlash"),
    )
}

// 期間つき効果で、このバトルの間フラッシュで手札のカードを使えないか。
// ignoreAllFlash＝「フラッシュ効果を使えない」（allFlash）だけを除く。見出しの無いフラッシュ召喚
// （flashEffect:false。BS53-X04 Q8430）はフラッシュ効果ではないので allFlash では止まらない。「フラッシュで手札の
// カードを使えない」（flash）は従来どおり止める
export function timedFlashLocked(board: Board, pid: PlayerId, fromHand = false, cardId?: string, ignoreAllFlash = false): boolean {
    if (!ignoreAllFlash && timedAllFlashLocked(board, pid)) return true
    return timedContentsFor(board, pid, fromHand, cardId).some((c) => c.type === "battleLock" && c.lock === "flash") || battleLockedByConstraint(board, pid, "flash", cardId, fromHand)
}

// globalConstraint "burstMagicBanByOwnNexusCost"（BS32-052-2）：holderPid の相手の発生源が有効な間、
// 禁止されるコストの集合（発生源の持ち主のフィールドのネクサスの今のコスト。疲労状態も数え、
// 多色ネクサスでも集合なので二重に数えない）。読み手は burstActivationForbidden と magicColorBanned の2つ。
// fromHand はマジック側だけ（手札のカードが相手の効果を受けない状態では、その発生源の禁止を受けない。
// magicOnlyOwnFieldSymbolColors の枝と同じ扱い）
function burstMagicBannedCosts(
    board: Board,
    holderPid: PlayerId,
    fromHand = false,
): { costs: Set<number>; effects: Extract<EffectDef, { kind: "globalConstraint" }>[] } {
    const opp: PlayerId = holderPid === "p1" ? "p2" : "p1"
    const costs = new Set<number>()
    const effects: Extract<EffectDef, { kind: "globalConstraint" }>[] = []
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "burstMagicBanByOwnNexusCost") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (!globalConstraintWindowOpen(board, effect, opp)) continue
            if (handIgnoresBan(board, holderPid, fromHand, opp, card(source.cardId).type)) continue
            effects.push(effect)
            for (const nexus of referencedNexuses(board.players[opp])) {
                for (const c of instAllCosts(nexus)) costs.add(c)
            }
        }
    }
    return { costs, effects }
}

// このマジックが使用禁止なら、その理由の軸（色かコストか）。色とコストの両方に掛かるときは色を返す
// （拒否文言は色で止まったときだけ元の「この色のマジックは使用できません」にし、コストで止まった
// ときだけ新しい文言にする。#1207 差し戻し3）。cost は印刷コスト
export function magicUseBanKind(board: Board, pid: PlayerId, colors: Color[], cost?: number, fromHand = false): "color" | "cost" | null {
    const foe: PlayerId = pid === "p1" ? "p2" : "p1"
    // globalConstraint "magicOnlyOwnFieldSymbolColors"（BS19-112）：それぞれの自分のフィールドのシンボルと
    // 同じ色のマジックしか使えない。両陣営に効くので、ここから見た自分側（pid）のフィールドで判定する
    if (hasGlobalConstraint(board, "magicOnlyOwnFieldSymbolColors", (_e, srcPid, src) => !handIgnoresBan(board, pid, fromHand, srcPid, card(src.cardId).type)) && !colors.some((c) => ownFieldSymbolColors(board, pid).has(c))) return "color"
    const rules = timedPlayerRules(board, pid, fromHand)
    if (rules.some((r) => {
        if (r.type !== "cantUseMagicForPid") return false
        if (Array.isArray(r.colors) && r.colors.some((c) => colors.includes(c))) return true
        return r.allowColors === "opponentFieldSymbols" && !colors.some((c) => ownFieldSymbolColors(board, pid).has(c))
    })) return "color"
    // globalConstraint "burstMagicBanByOwnNexusCost"（BS32-052-2）：相手のネクサスの今のコストと
    // 同じ印刷コストのマジックカードは使用できない
    if (cost !== undefined) {
        const banned = burstMagicBannedCosts(board, pid, fromHand)
        if (banned.costs.has(cost)) {
            for (const effect of banned.effects) noteCoverage(effect, "globalConstraint")
            return "cost"
        }
    }
    if (cost !== undefined && rules.some((r) => {
        if (r.type !== "cantUseMagicForPid") return false
        if (r.maxCost !== undefined && cost <= r.maxCost) return true
        if (r.costs === undefined) return false
        const banned = r.costs === "ownerRestedNexuses" ? referencedNexuses(board.players[foe]).filter((n) => n.isRested).map((n) => card(n.cardId).cost) : r.costs
        return banned.includes(cost)
    })) return "cost"
    return null
}

// 期間つき効果で、このマジックの色・コストが使用禁止か（cantUseMagicForPid。手札・手元・トラッシュなど使用元は問わない）
// 色・コストの禁止は使うたびに見る（ユーザー確認 2026-10-31）。cost は印刷コスト
export function magicColorBanned(board: Board, pid: PlayerId, colors: Color[], cost?: number, fromHand = false): boolean {
    return magicUseBanKind(board, pid, colors, cost, fromHand) !== null
}

// 期間つき効果で、このバトルの間マジックを使用できないか（BS16-X06）。バースト発動は「使用」ではない。
// flashMagic は「フラッシュタイミングで」の分だけ止める（アタック宣言直後などの【トリガーカウンター】は止めない）
export function timedMagicLocked(board: Board, pid: PlayerId, fromHand = false, cardId?: string): boolean {
    return timedContentsFor(board, pid, fromHand, cardId).some((c) => c.type === "battleLock" && (c.lock === "magic" || (c.lock === "flashMagic" && board.isFlashTiming))) || battleLockedByConstraint(board, pid, "magic", cardId, fromHand)
}

// 期間つき効果でアタック／ブロックできないか
export function cantActByTimed(board: Board, inst: CardInstance, act: "attack" | "block" = "attack"): boolean {
    const needed = act === "attack" ? "cantAttack" : "cantBlock"
    return timedContentsOn(board, inst).some((c) => c.type === needed)
}


// globalConstraint の phase／turn 窓。turn は発生源の持ち主(ownerPid)基準
export function globalConstraintWindowOpen(board: Board, effect: { phase?: string; turn?: "own" | "opponent" | "both" }, ownerPid: PlayerId, phase: string = board.phase): boolean {
    if (effect.phase !== undefined && phase !== effect.phase) return false
    if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === ownerPid)) return false
    return true
}

// globalConstraint "noBurstActivationByEvent"／"noBurstActivationByColor"：holderPid のバーストが発動できないか。
// burstCardId は色の軸（noBurstActivationByColor・battleLock colors）の判定に使う。省略時は色の軸を見ない
export function burstActivationForbidden(board: Board, holderPid: PlayerId, event: BurstEvent, burstCardId?: string, destroyedBp?: number, ignoreOpponentProhibition = false): boolean {
    const opp: PlayerId = holderPid === "p1" ? "p2" : "p1"
    if (!ignoreOpponentProhibition) {
        if (battleLockedByConstraint(board, holderPid, "burst", burstCardId)) return true
        // globalConstraint "burstMagicBanByOwnNexusCost"（BS32-052-2）：相手のネクサスの今のコストと
        // 同じ印刷コストのバーストは発動できない（burstCardId が渡されない呼び出しでは見ない）
        if (burstCardId !== undefined) {
            const banned = burstMagicBannedCosts(board, holderPid)
            if (banned.costs.has(card(burstCardId).cost)) {
                for (const effect of banned.effects) noteCoverage(effect, "globalConstraint")
                return true
            }
        }
        for (const source of effectSources(board, opp)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type === "noBurstActivation") {
                    if (!entryActive(board, opp, source, effect, level)) continue
                    if (!globalConstraintWindowOpen(board, effect, opp)) continue
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.type === "noBurstActivationByEvent") {
                    if (!c.events.includes(event) || !entryActive(board, opp, source, effect, level)) continue
                    if (!globalConstraintWindowOpen(board, effect, opp)) continue
                    if (c.destroyedMaxBp !== undefined && (destroyedBp === undefined || destroyedBp > c.destroyedMaxBp)) continue
                    if (c.whileOwnAttackerFamily !== undefined) {
                        const matched = board.battle && battleSides(board).attackerPid === opp && combatants(board.players[opp]).some((s) => isAttacking(board, s.instanceId) && matchesFamilyFilter(board, opp, s, c.whileOwnAttackerFamily!))
                        if (!matched) continue
                    }
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.type === "noBurstActivationByColor") {
                    if (!entryActive(board, opp, source, effect, level)) continue
                    if (!globalConstraintWindowOpen(board, effect, opp)) continue
                    if (burstCardId === undefined || !card(burstCardId).colors.some((col) => c.colors.includes(col))) continue
                    if (c.whileOwnAttackerKeyword !== undefined) {
                        const matched = board.battle && battleSides(board).attackerPid === opp && combatants(board.players[opp]).some((s) => isAttacking(board, s.instanceId) && spiritHasKeyword(board, opp, s, c.whileOwnAttackerKeyword!))
                        if (!matched) continue
                    }
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.type === "burstOnlyOwnFieldSymbolColors") {
                    if (!entryActive(board, opp, source, effect, level)) continue
                    if (!globalConstraintWindowOpen(board, effect, opp)) continue
                    // 色の軸はバーストカード自身の色。burstCardId が渡せない場面では判定できないので見ない
                    if (burstCardId === undefined || card(burstCardId).colors.some((col) => ownFieldSymbolColors(board, holderPid).has(col))) continue
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
            }
        }
    }
    // bothSides（「お互いは発動できない」。BS24-003。2026-11-23 表）：発生源の持ち主自身のバーストも、
    // 同じ出来事・同じBP絞り込みで止める。上の走査は持ち主から見た相手の発生源しか見ないため、ここで別に見る
    for (const source of effectSources(board, holderPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            const c = effect.constraint
            if (c.type !== "noBurstActivationByEvent" || !c.bothSides) continue
            if (!c.events.includes(event) || !entryActive(board, holderPid, source, effect, level)) continue
            if (!globalConstraintWindowOpen(board, effect, holderPid)) continue
            if (c.destroyedMaxBp !== undefined && (destroyedBp === undefined || destroyedBp > c.destroyedMaxBp)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// globalConstraint "attackEffectsToll"（BS20-072 Lv2）：attackerPid の今回のアタックに効いているか。
// 効果窓（phase／turn）は発生源の持ち主基準。アタックした側がコアを置くかは攻撃側の選択なので、ここでは効いているかだけを返す
export function attackEffectsTollActive(board: Board, attackerPid: PlayerId): boolean {
    const opp: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackEffectsToll") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (!globalConstraintWindowOpen(board, effect, opp)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// globalConstraint "opponentMustAttackOnce"：pid がアタックを1回もしていないのに、アタックを強いられているか。
// メインからのターン終了でもアタックステップは必ず来るので、窓の phase は "attack" として数える
// 「可能ならば」は canDeclare（実際のアタック宣言が通るか。サーバーは validateAttack）で判定する。指定先の絞り込み・指定不可・コア不足の拒否もこれで含まれ、詰みを作らない
export function mustAttackOnceBlocksEnd(board: Board, pid: PlayerId, canDeclare: (inst: CardInstance, targetId?: string) => boolean): boolean {
    if (board.attacksThisTurn > 0 || board.turn === 1 || (board as { extraMainStep?: boolean; secondMainStep?: boolean }).extraMainStep || (board as { secondMainStep?: boolean }).secondMainStep || attackStepUnavailable(board, pid)) return false
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    let hit: unknown = null
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        hit = card(source.cardId).effects.find(
            (e) =>
                e.kind === "globalConstraint" &&
                e.constraint.type === "opponentMustAttackOnce" &&
                entryActive(board, opp, source, e, level) &&
                globalConstraintWindowOpen(board, e, opp, "attack"),
        )
        if (hit) break
    }
    if (!hit) return false
    const declarable = combatants(board.players[pid]).some(
        (s) => canDeclare(s) || mustBeAttackTargetIds(board, pid, s).some((t) => canDeclare(s, t)),
    )
    if (!declarable) return false
    noteCoverage(hit, "globalConstraint")
    return true
}

// アタッカー側の期間つき効果（TimedContent blockableWhileRested。BS35-X03【飛翔】、Q5829・Q5830）により、
// 相手は疲労状態のスピリット/アルティメットでもブロックできるか。
// 「回復状態でないとブロックできない」ルールを変更する効果のため耐性（【超装甲：緑】等）を見ない
export function attackerAllowsRestedBlock(
    board: Board,
    blockerPid: PlayerId,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): boolean {
    if (!attackerInst || blockerPid === attackerPid) return false
    return timedContentsOn(board, attackerInst).some((c) => c.type === "blockableWhileRested")
}

// ブロックのルール変更（制約 blockersMustBeRested。BS32-018-2、Q5392）がこのブロッカーに効いているか。
// アタッカー側の制約で、相手側のスピリット（スピリット状態のブレイヴ含む）にだけ効く。アルティメットは対象外。
// ブロック成立時の回復（GameEngine.exhaustDeclaredBlocker）も同じ判定を読む
export function blockersMustBeRestedActive(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
): boolean {
    if (!attackerInst || blockerPid === attackerPid) return false
    if (instKind(blockerInst) === "ultimate") return false
    return activeConstraints(board, attackerPid, attackerInst).some((c) => c.type === "blockersMustBeRested")
}

// 個体に今効いている『ブロックできない』効果の理由（無ければ null）。
// 回復の絞り込み（TargetFilter.hasCantBlock）と無効化（negateOwnBlockConstraintForPid）の双方がここを1か所で読む。
export function cantBlockEffectReason(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid?: PlayerId,
    attackerInst?: CardInstance,
    opts?: { matchAnyLowerBp?: boolean; skipOwnConstraints?: boolean },
): string | null {
    // 期間つき効果でブロックできない（1体指定・「すべて」とも）
    if (cantActByTimed(board, blockerInst, "block")) {
        return "このスピリットは効果によりブロックできません"
    }
    if (instCantBlockByCost(board, blockerInst)) {
        return "このスピリットはコストによりブロックできません"
    }
    if (!opts?.skipOwnConstraints) {
        const blockerConstraints = activeConstraints(board, blockerPid, blockerInst)
        if (blockerConstraints.some((c) => c.type === "cantBlock")) {
            return "このスピリットはブロックできません"
        }
        if (blockerConstraints.some((c) => c.type === "cantBlockLowerBp")) {
            if (
                opts?.matchAnyLowerBp ||
                (attackerInst &&
                    attackerPid !== undefined &&
                    effectiveBp(board, attackerPid, attackerInst) < effectiveBp(board, blockerPid, blockerInst))
            ) {
                return "BPの低いスピリットはブロックできません"
            }
        }
    }
    return null
}

// ブロッカー側の「ブロックできない」理由（無ければ null）。canBlock（shared/block.ts）の前半。
// アタッカー側の「ブロックされない」（unblockableReason）は含まない。指定アタックの指定可否
// （Q320：ブロックできないスピリットは指定できない）もここを通す。
// mustBeAttackTargets からも読むため shared/block.ts ではなくこちらに置く（import の循環回避）
export function cantBlockReason(
    board: Board,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid: PlayerId,
    attackerInst: CardInstance | undefined,
    opts?: { ignoreRested?: boolean },
): string | null {
    // 異魔神ブレイヴはスピリット状態でブロックできない（効果ではないため打ち消せない。Q571）
    if (!braveKindRules(blockerInst.cardId).blocks) return "異魔神ブレイヴはスピリット状態でブロックできません"
    // ブロッカー側の制約（cantBlock / cantBlockLowerBp）。
    // バーストファイアで無効化されている場合はこれらのチェックをスキップする
    const blockerConstraints = activeConstraints(board, blockerPid, blockerInst)
    // ブロックのルール変更（blockersMustBeRested。Q5392）：回復状態ではブロックできず、疲労状態でブロックできる。
    // ルール変更なので「ブロックされない」を乗り越える効果（canBlockUnblockable 等）でも、ignoreRested でも解けない。
    // 指定アタックでは回復状態が候補から外れ、疲労状態は指定できる（Q320）
    const mustBeRested = blockersMustBeRestedActive(board, blockerPid, blockerInst, attackerPid, attackerInst)
    if (mustBeRested && !blockerInst.isRested) {
        return "回復状態のスピリットではブロックできません"
    }
    if (blockerInst.isRested && !opts?.ignoreRested) {
        const canBlockRested =
            mustBeRested ||
            attackerAllowsRestedBlock(board, blockerPid, attackerPid, attackerInst) ||
            blockerConstraints.some((c) => {
                if (c.type !== "canBlockWhileRested") return false
                if (c.filter === undefined) return true
                // 「自身のコスト以下」などの self はブロッカー（P063）
                return attackerInst !== undefined && matchesTarget(board, attackerPid, attackerInst, resolveSelfRelative(c.filter, blockerInst), blockerInst.instanceId)
            }) || canBlockWhileRestedThisTurn(board, blockerPid, blockerInst)
        if (!canBlockRested) return "疲労しているためブロックできません"
    }
    // 自分のスピリットすべての『ブロックできない』効果を無効にする（BSC22-119。アルティメットは対象外）
    const negatedAll =
        instKind(blockerInst) !== "ultimate" &&
        timedPlayerRules(board, blockerPid).some((r) => r.type === "negateOwnBlockConstraintForPid")
    if (!negatedAll) {
        const reason = cantBlockEffectReason(board, blockerPid, blockerInst, attackerPid, attackerInst, {
            skipOwnConstraints: blockerInst.blockConstraintNegatedThisTurn,
        })
        if (reason !== null) return reason
    }
    return null
}

// このアタッカーをこの個体でブロックするのに支払いが要るか（Q330：支払いが要るブロックでは
// 指定アタックできない）。期間つき blockCost と制約 blockPayCost・blockReserveToTrash・
// blockExhaustSpirit を見る。ブロックする側の種類で変わるもの（lifeCoreToReserve の
// ultimateOnly＝BS26-016 はアルティメットでブロックするときだけ）は、その個体に掛かるときだけ数える
// （validateBlock・finishBlockDeclaration の絞り込みと同じ）。blockRequiresCount は支払いではないので見ない
export function blockPaymentRequired(
    board: Board,
    attackerPid: PlayerId,
    attackerInst: CardInstance,
    blockerInst: CardInstance,
): boolean {
    for (const c of timedContentsOn(board, attackerInst)) {
        if (c.type !== "blockCost") continue
        if ((c.cost === "lifeCoreToReserve" || c.cost === "lifeCoreToVoid") && c.ultimateOnly && instKind(blockerInst) !== "ultimate") continue
        return true
    }
    return activeConstraints(board, attackerPid, attackerInst).some(
        (c) => c.type === "blockPayCost" || c.type === "blockReserveToTrash" || c.type === "blockExhaustSpirit" || c.type === "blockSpiritAllCoresToTrash",
    )
}

// constraint "mustBeAttackTarget"：attacker に効いている指定先と、その制約の組。
// アタッカーの絞り込みは書かれた軸だけを見る（BS18-035 はコスト下限のみ、BS31-048-3 はBP上限＋スピリットのみ）
function mustBeAttackTargets(
    board: Board,
    attackerPid: PlayerId,
    attacker: CardInstance,
): { source: CardInstance; constraint: Extract<ConstraintDef, { type: "mustBeAttackTarget" }> }[] {
    const opp: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const attackerKind = instKind(attacker) === "ultimate" ? "ultimate" : "spirit"
    const out: { source: CardInstance; constraint: Extract<ConstraintDef, { type: "mustBeAttackTarget" }> }[] = []
    for (const s of board.players[opp].field.spirits) {
        // 発生源がブロックできない／ブロックに支払いが要って指定できない間は、その縛りを数えない
        // （Q5308：ブロックできなくしたらアタックしなくてもよくなる。Q320・Q330 で指定できない
        // 指定先を縛りに残すと、指定も通常のアタックもできない詰みになる。疲労は理由にしない）
        if (cantBlockReason(board, opp, s, attackerPid, attacker, { ignoreRested: true }) !== null) continue
        if (blockPaymentRequired(board, attackerPid, attacker, s)) continue
        // アタッカーに向けた効果なので、アタッカーの装甲などで防げる（バッファロング・ビル。Q683 の指定アタックと同じ形）
        if (!continuousEffectReaches(board, attackerPid, attacker, { pid: opp, type: card(s.cardId).type, colors: instColors(s), instanceId: s.instanceId, cardId: s.cardId })) continue
        for (const c of activeConstraints(board, opp, s)) {
            if (c.type !== "mustBeAttackTarget") continue
            if (c.attackerMinCost !== undefined && !instMatchesCostFilter(attacker, { min: c.attackerMinCost })) continue
            if (c.attackerMaxBp !== undefined && effectiveBp(board, attackerPid, attacker) > c.attackerMaxBp) continue
            if (c.attackerKinds !== undefined && !c.attackerKinds.includes(attackerKind)) continue
            out.push({ source: s, constraint: c })
        }
    }
    return out
}

// timedEffect の内容 mustAttack（targetInstanceId 付き。BSC21-008-1）：「可能なら指定先へアタックしなければならない」。
// 指定先が場を離れた・アタックの対象にできない（待機中・ブロック不可・ブロック支払い要）ときは強制が消える（2026-12-17 確定）。
// 指定先の耐性は見ない：指定させているのは指定先自身の効果で、アタックする側の効果ではない（CB07-024 は「相手のスピリットの効果を受けない」と一緒に持つ）
function timedMustAttackTargetIds(board: Board, attackerPid: PlayerId, attacker: CardInstance): string[] {
    const opp: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const ids: string[] = []
    for (const c of timedContentsOn(board, attacker)) {
        if (c.type !== "mustAttack" || c.targetInstanceId === undefined) continue
        const s = board.players[opp].field.spirits.find((x) => x.instanceId === c.targetInstanceId)
        if (!s || isWaiting(s)) continue
        if (cantBlockReason(board, opp, s, attackerPid, attacker, { ignoreRested: true }) !== null) continue
        if (blockPaymentRequired(board, attackerPid, attacker, s)) continue
        if (!ids.includes(s.instanceId)) ids.push(s.instanceId)
    }
    return ids
}

// constraint "mustBeAttackTarget" ＋ timedEffect mustAttack(targetInstanceId)：attacker がアタックするとき指定しなければならない相手スピリットの instanceId（無ければ空）
export function mustBeAttackTargetIds(board: Board, attackerPid: PlayerId, attacker: CardInstance): string[] {
    return [
        ...new Set([
            ...mustBeAttackTargets(board, attackerPid, attacker).map((t) => t.source.instanceId),
            ...timedMustAttackTargetIds(board, attackerPid, attacker),
        ]),
    ]
}

// mustBeAttackTarget の mandatoryAttack（BS31-048-3）＋ timedEffect mustAttack(targetInstanceId)（BSC21-008-1）：「可能ならアタックしなければならない」指定先。
// 発生源がブロックできない／ブロックに支払いが要って指定できない間は強制が解ける（Q5308）のは
// mustBeAttackTargets／timedMustAttackTargetIds 側で除いてある。maxBp は指定アタック無効化の判定用（Q5309）
export function mandatoryAttackTargets(
    board: Board,
    attackerPid: PlayerId,
    attacker: CardInstance,
): { instanceId: string; maxBp?: number }[] {
    const out: { instanceId: string; maxBp?: number }[] = []
    for (const t of mustBeAttackTargets(board, attackerPid, attacker)) {
        if (t.constraint.mandatoryAttack !== true) continue
        out.push({ instanceId: t.source.instanceId, ...(t.constraint.attackerMaxBp !== undefined ? { maxBp: t.constraint.attackerMaxBp } : {}) })
    }
    for (const id of timedMustAttackTargetIds(board, attackerPid, attacker)) {
        if (!out.some((t) => t.instanceId === id)) out.push({ instanceId: id })
    }
    return out
}
