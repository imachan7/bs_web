// 誘発（kind:"triggered"）の条件判定。triggers.ts の fireTrigger から切り出した（#1523 PR2）。
// 末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる。
// 貸与された誘発（lendFrom）もここを通す（#1532 C-7）。貸与時の「このスピリット」は
// 借りて実際にアタックした個体（selfInstance）で読む（selfHasBraveNamed の従来の読み方）。
import { matchingGrandwalkers, referencedNexuses } from "../../../shared/rules/grandwalker"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { SummonedFrom } from "../types/cardInstance"
import { currentLevel, findInstanceAnywhere, getCard, opponentOf } from "./GameState"
import { destroyContextOf } from "../../../shared/rules/waiting"
import { unknownCondition } from "../../../shared/unknownCondition"
import {
    instKind,
    battlers,
    combatants,
    countedSpirits,
    findCombatantAny,
    braveBothSlotsMet,
    bravesOf,
    cardNameContains,
    effectiveBp,
    isAttacking,
    countedCandidates,
    instColors,
    instFamilies,
    instHasColor,
    instMatchesCostFilter,
    isCombinedWithSymbollessBrave,
    matchesTarget,
    opponentFieldColorCount,
    ownAllHaveFamily,
    ownAllHaveTeam,
    ownFamilyNameKindsAtLeast,
    hostOnlyColorIgnoringBraves,
    ownFieldNameIncludes,
    ownFieldOnlyColor,
    ownFieldOnlySelfAndNamed,
    ownTeamAtLeast,
} from "../../../shared/rules"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { isYamiOugiKeyword, yamiOugiConditionIgnored } from "../../../shared/rules/bp"
import { ownCardsOnlyColor } from "../../../shared/rules/symbols"
import { inDateRange } from "../../../shared/rules/dateRange"
import { countSymbols, countTrashColorSymbols, ownFieldOnlySymbolColor, ownTrashOnlySymbolColor } from "../../../shared/rules/symbols"
import { findSpiritAny } from "./EffectModules"
import { isOwnOracleTarget } from "./grandwalker/oracle"
import { keishoExcludedTeamAtLeast } from "../../../shared/rules/soulCore"
import { countOf } from "./count"

// 出来事の事実。渡されない経路では undefined＝その事実は無い、として判定する。
// 欄自体は必須にして、呼び出し側が渡し忘れたら型検査で止める
export interface TriggeredConditionCtx {
    targetInstanceId: string | undefined // onBlock＝アタッカー、onBlocked＝ブロッカー
    byFushi: boolean | undefined // その召喚が【不死】によるものか
    byOpponent: boolean | undefined // 相手によって破壊／消滅したか
    leftByOpponent?: boolean | undefined // 相手の効果またはバトルでフィールドを離れたか（onLeaveField の selfLeftByOpponent が読む。onLeaveField 以外の経路は渡さない）
    blockedByDirectedTarget: boolean | undefined // 指定アタックの指定先によるブロックか
    paidOriginalCost: boolean | undefined // 軽減・無償・コスト変更なしで本来のコストを支払って召喚したか（BS37-XX01）
    paidCost?: boolean | undefined // コストを支払って召喚したか（軽減0支払い・1コスト支払い召喚も含む。無償召喚は除く。BS44-048）
    keyword?: string | undefined // 効果エントリの keyword（【闇奥義】条件無視が他の効果に波及しないよう判定に使う）
}

// 発生源（または self）の召喚元が一致するか（triggered.condition と IfCond の双方で共用）
export function instSummonedFrom(inst: CardInstance | null, from: SummonedFrom): boolean {
    return inst?.summonedFrom === from
}

// src＝その効果エントリを持っているカードの個体（合体中のブレイヴのこともある）。
// selfInstance＝「このスピリット」（合体スピリットはホスト）。level は selfInstance の判定用 Lv
export function triggeredConditionMet(
    state: GameState,
    owner: PlayerId,
    src: CardInstance,
    selfInstance: CardInstance,
    level: number,
    cond: NonNullable<Extract<EffectDef, { kind: "triggered"}>["condition"]>,
    ctx: TriggeredConditionCtx,
): boolean {
    if (cond === "selfWasAttacker") {
        // 26系【地鳴】の『アタック中』窓: selfがこのバトルのアタッカーのときだけ発火
        return isAttacking(state, selfInstance.instanceId)
    }
    // blockedByDirectedTarget（onBlocked／onBattleEnd。BS30-X01-2 後半・BS35-009-1）と selfHasSoulCore は、
    // ほかの軸と組み合わせても単独で書いても効くよう、条件の分岐の連なりより前に独立して判定する。
    // 指定先が場を離れて通常のアタックに戻った場合は directed が立たないので付かない
    if ("blockedByDirectedTarget" in cond && ctx.blockedByDirectedTarget !== true) return false
    if ("selfHasSoulCore" in cond && !selfHasSoulCore(state, src)) return false
    if ("soulCoreIn" in cond && !soulCoreInZone(state, owner, cond.soulCoreIn)) return false
    if ("opponentNexusColorsAtLeast" in cond) {
        // 溶海竜プレシオスLv3：持ち主から見て相手フィールドのネクサスの色数（重複除く）が
        // opponentNexusColorsAtLeast 以上のときのみ発火
        const oppNexuses = referencedNexuses(state.players[opponentOf(owner)])
        const colors = new Set(oppNexuses.flatMap((n) => instColors(n)))
        return colors.size >= cond.opponentNexusColorsAtLeast
    } else if ("ownSpiritMatches" in cond) {
        const filter = cond.ownSpiritMatches
        const pool = countedCandidates(state.players[owner], filter)
        return pool.some((s) => matchesTarget(state, owner, s, filter, src.instanceId))
    } else if ("anySideSpiritMatches" in cond) {
        const filter = cond.anySideSpiritMatches
        return (["p1", "p2"] as PlayerId[]).some((p) => {
            const pool = countedCandidates(state.players[p], filter)
            return pool.some((s) => matchesTarget(state, owner, s, filter, src.instanceId))
        })
    } else if ("ownFieldHasColorNexus" in cond) {
        // 天使キュリオ：発生源の持ち主のフィールドに指定色のネクサスがあるときのみ発火
        return referencedNexuses(state.players[owner]).some((n) => instHasColor(n, cond.ownFieldHasColorNexus))
    } else if ("ownNexusHasFamily" in cond) {
        return referencedNexuses(state.players[owner]).some((n) => instFamilies(n).includes(cond.ownNexusHasFamily))
    } else if ("grandwalkers" in cond) {
        return matchingGrandwalkers(state, owner, cond.grandwalkers, selfInstance).length > 0
    } else if ("selfNotOwnOracleTarget" in cond) {
        return !isOwnOracleTarget(state, owner, selfInstance)
    } else if ("targetSameLevelAsSelf" in cond) {
        // 剣竜ステゴラーサウルス：ブロックしてきたスピリット（targetInstanceId）のLvが
        // selfのLvと同じときのみ発火（未指定/不在なら発火しない）
        if (ctx.targetInstanceId === undefined) return false
        const target = findInstanceAnywhere(state, ctx.targetInstanceId)
        if (!target) return false
        return currentLevel(target).level === level
    } else if ("firstAttackOfTurn" in cond) {
        // ダックル：そのターンの最初のアタックのときのみ発火（doAttackが宣言時に加算する）
        return state.attacksThisTurn === 1
    } else if ("lastFunsaiHasNexus" in cond) {
        // 伝説巨人ジュード：直前ので破棄したカードの中にネクサスカードがあったときのみ発火
        return (state.lastFunsai?.nexuses?? 0) > 0
    } else if ("lastFunsaiHasSpirit" in cond) {
        // 爆砕巨人ダグラスLv2-3：直前ので破棄したカードの中にスピリットカードがあったときのみ発火
        return (state.lastFunsai?.spirits?? 0) > 0
    } else if ("targetMinBp" in cond) {
        // 鍵鎚のヴァルグリンドLv2：ブロックしたスピリット（targetInstanceId）の実効BPがこれ以上のときのみ発火
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return effectiveBp(state, found.pid, found.inst) >= cond.targetMinBp
    } else if ("targetBlockedMaxBp" in cond) {
        // SD01-024 人馬機兵アトリーズLv2：ブロックしたスピリット（targetInstanceId）の実効BPが
        // これ以下のときのみ発火（targetMinBp の鏡）
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return effectiveBp(state, found.pid, found.inst) <= cond.targetBlockedMaxBp
    } else if ("targetHasColor" in cond) {
        // 鉄蠍竜スコルド・ゴランLv3：ブロックしたスピリット（targetInstanceId）がこの色を持つときのみ発火
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return instHasColor(found.inst, cond.targetHasColor)
    } else if ("targetMaxCost" in cond) {
        // 激神皇カタストロフドラゴンLv3：ブロックしたスピリット（targetInstanceId）のコストがこれ以下のときのみ発火
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return instMatchesCostFilter(found.inst, { max: cond.targetMaxCost})
    } else if ("targetMinCost" in cond) {
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return instMatchesCostFilter(found.inst, { min: cond.targetMinCost})
    } else if ("targetNotMaxLevel" in cond) {
        // BS07神帝獣スフィン・クロスLv3：ブロックしたスピリット（targetInstanceId）が
        // そのカードの最高Lvに達していないときのみ発火
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        const maxLevel = getCard(found.inst.cardId).levels.reduce(
            (max, lv) => Math.max(max, lv.level),
            0,
        )
        return currentLevel(found.inst).level < maxLevel
    } else if ("battleLoserMaxCost" in cond) {
        // BS07天刃の勇者ヴォルザLv2：直前のバトルで破壊した相手のコストがこれ以下のときのみ。
        // resolveBattle が onBattleWin を発火させるのは「BP比較で相手だけを破壊した」枝で、
        // その直前に lastBattleDestroyedCost を必ず記録している。よって値は常に有効で、
        // **0 を「未記録」と読み替えてはいけない**（コスト0のスピリットが実在する）
        return state.lastBattleDestroyedCost <= cond.battleLoserMaxCost
    } else if ("opponentHandAtLeast" in cond) {
        // BS08ボクルガー：発生源の持ち主から見た相手の手札枚数がこれ以上のときのみ発火。
        // サーバー内部のstate.players[opp].handは常に実配列（隠匿マスクはviewFor変換時のみ）
        return state.players[opponentOf(owner)].hand.length >= cond.opponentHandAtLeast
    } else if ("ownHandAtLeast" in cond) {
        return state.players[owner].hand.length >= cond.ownHandAtLeast
    } else if ("ownHandAtMost" in cond) {
        return state.players[owner].hand.length <= cond.ownHandAtMost
    } else if ("ownCountAtLeast" in cond) {
        return countOf(state, owner) >= cond.ownCountAtLeast
    } else if ("bothFieldsHaveMinBpSpirit" in cond) {
        // BS11-008 爆竜ドラゴニックベアード：お互いのフィールドにBP10000以上のスピリットがいるとき
        const min = cond.bothFieldsHaveMinBpSpirit
        const has = (p: PlayerId) =>
        countedSpirits(state.players[p]).some((sp) => effectiveBp(state, p, sp) >= min)
        return has("p1") && has("p2")
    } else if ("battleOpponentMatches" in cond) {
        const battle = state.battle
        if (!battle) return false
        if (battle.coAttackerInstanceIds?.includes(src.instanceId)) return false
        const otherId =
            battle.attackerInstanceId === src.instanceId
                ? battle.blockerInstanceId
                : battle.attackerInstanceId
        if (!otherId) return false
        const other = findCombatantAny(state, otherId)
        if (!other) return false
        if (!matchesTarget(state, other.pid, other.inst, cond.battleOpponentMatches, src.instanceId)) return false
        if (cond.battleOpponentMatches.highestBp) {
            const pool = countedSpirits(state.players[other.pid])
            if (pool.length === 0) return false
            const maxBp = Math.max(...pool.map((s) => effectiveBp(state, other.pid, s)))
            if (effectiveBp(state, other.pid, other.inst) < maxBp) return false
        }
        return true
    } else if ("requirePrevAttackerCombined" in cond) {
        // BS10-047赤ずきん妖精ルージュLv3：直前のアタック宣言が発生源の持ち主自身の
        // 合体スピリットによるものだったときのみ発火（doAttackがスライドさせるprevAttackerCombinedPid）
        return state.prevAttackerCombinedPid === owner
    } else if ("ownLifeAtMost" in cond) {
        // BS12-X05戦神乙女ヴィエルジェ：発生源の持ち主のライフがこの数以下のときのみ発火
        return state.players[owner].life <= cond.ownLifeAtMost
    } else if ("selfHasBraveNamed" in cond) {
        // 「このスピリット」は selfInstance（合体スピリット＝ホスト）で読む。貸与時も借りた側
        const wanted = cond.selfHasBraveNamed
        return bravesOf(state.players[owner], selfInstance).some((b) => getCard(b.cardId).name === wanted)
    } else if ("selfHasBraveFamily" in cond) {
        const f = cond.selfHasBraveFamily
        const wanted = Array.isArray(f)? f: [f]
        return bravesOf(state.players[owner], selfInstance).some((b) => getCard(b.cardId).family.some((x) => wanted.includes(x)))
    } else if ("selfSummonedByFushi" in cond) {
        // BS13-014闇騎士アグラヴェイン：その召喚がによるものだったときのみ発火
        return ctx.byFushi === true
    } else if ("selfDestroyedByOwnEffect" in cond) {
        const dc = destroyContextOf(selfInstance)
        const want = cond.selfDestroyedByOwnEffect.sourceFamily
        const fams = dc?.sourceCardId !== undefined? getCard(dc.sourceCardId).family: []
        return dc !== undefined && dc.battle === undefined && dc.sourcePid === owner && (Array.isArray(want)? want: [want]).some((f) => fams.includes(f))
    } else if ("selfDestroyedByUltimate" in cond) {
        const dc = destroyContextOf(selfInstance)
        if (dc?.sourcePid === undefined || dc.sourcePid === owner) return false
        return dc.battle !== undefined ? dc.battle.byUltimate === true : dc.sourceType === "ultimate"
    } else if ("selfDestroyedByOpponent" in cond) {
        // BS13-010スカルザード：相手によって破壊されたときのみ発火
        return ctx.byOpponent === true
    } else if ("selfVanishedByOpponent" in cond) {
        // BS25-020フーガ：相手の効果でコアが0個になった消滅のときのみ発火（消滅待機の byOpponent で運ぶ）
        return ctx.byOpponent === true
    } else if ("selfLeftByOpponent" in cond) {
        // CB12-019（Q14064）：相手の効果・バトルのBP比べで離れるとき（バトル破壊を含む）
        return ctx.leftByOpponent === true
    } else if ("selfLeftByOpponentEffect" in cond) {
        // PX18-01（FP18-15・Q18543）：相手の効果で破壊・消滅・手札/デッキ戻しで離れるときのみ発火
        return ctx.byOpponent === true
    } else if ("ownNameIncludesCountAtLeast" in cond) {
        // BS07マカロニペンタン：持ち主のフィールドに[皇帝アンプルール]/[女帝ペンプレス]がいるときのみ発火
        const { names, count} = cond.ownNameIncludesCountAtLeast
        const total = countedSpirits(state.players[owner]).filter((s) =>
            names.some((n) => cardNameContains(s, n)),
        ).length
        return total >= count
    } else if ("ownNexusNameKindsAtLeast" in cond) {
        // 器BQ：カード名にnameContainsを含む自分のネクサスの「異なるカード名の種類数」（同名は1種類）
        // がcount以上のときのみ発火（BS13-048古代戦艦アルゴ・ゴレム：「古代戦艦」が4種類）
        const { nameContains, count} = cond.ownNexusNameKindsAtLeast
        const kinds = new Set(
            referencedNexuses(state.players[owner])
            .filter((n) => cardNameContains(n, nameContains))
            .map((n) => getCard(n.cardId).name),
        )
        return kinds.size >= count
    } else if ("ownFieldNameIncludes" in cond) {
        return ownFieldNameIncludes(state, owner, cond.ownFieldNameIncludes)
    } else if ("ownFamilyNameKindsAtLeast" in cond) {
        // F14：指定系統の自分のスピリットの異なるカード名の種類数（BSC16-X01-3）
        return ownFamilyNameKindsAtLeast(state, owner, cond.ownFamilyNameKindsAtLeast)
    } else if ("ownBurstSet" in cond) {
        // 発生源の持ち主が自分のバーストエリアにカードをセットしている間だけ発火（docs/design/BURST.md）。
        // false指定時は**セットしていない**間だけ発火（SD06-009キジ・トリアLv2）
        return state.players[owner].burstSet === cond.ownBurstSet
    } else if ("opponentBurstSet" in cond) {
        return state.players[opponentOf(owner)].burstSet === cond.opponentBurstSet
    } else if ("opponentFieldColorsAtLeast" in cond) {
        // BS15共通器：持ち主から見た相手フィールドの色の種類数がこれ以上のときのみ発火
        const { opponentFieldColorsAtLeast, spiritsOnly} = cond
        return opponentFieldColorCount(state, owner, spiritsOnly === true) >= opponentFieldColorsAtLeast
    } else if ("ownFieldOnlySelfAndNamed" in cond) {
        return ownFieldOnlySelfAndNamed(state, owner, selfInstance, cond.ownFieldOnlySelfAndNamed.nameContains)
    } else if ("ownFieldOnlyColor" in cond) {
        // BS15共通器：発生源の持ち主のフィールドが指定色1色だけのときのみ発火
        const { ownFieldOnlyColor: color, spiritsOnly} = cond
        return ownFieldOnlyColor(state, owner, color, spiritsOnly === true)
    } else if ("hostOnlyColorIgnoringBraves" in cond) {
        // F3435-28（SJ19-04）：合体元自身（selfInstance）がちょうどこの1色（Q21836・Q21837）
        return hostOnlyColorIgnoringBraves(selfInstance, cond.hostOnlyColorIgnoringBraves)
    } else if ("ownCardsOnlyColor" in cond) {
        // 【闇奥義・天獄】（BS42-X02-3）：指定ゾーンのカードがすべて指定色のみで合計 minCount 枚以上。
        // BS44-053 Lv3（ignoreYamiOugiCondition）が場にあれば自分のスピリットの【闇奥義】の条件だけを無視する（Q7232・Q7233）
        if (selfInstance !== null && instKind(selfInstance) === "spirit" && isYamiOugiKeyword(ctx.keyword) && yamiOugiConditionIgnored(state, owner)) return true
        return ownCardsOnlyColor(state, owner, cond.ownCardsOnlyColor)
    } else if ("ownFieldOnlySymbolColor" in cond) {
        // 【輝石奥義・天】（F10）：シンボルが指定色だけ＋その色が count 個以上（Q6468・Q6469）
        return (
            ownFieldOnlySymbolColor(state, owner, cond.ownFieldOnlySymbolColor) &&
            countSymbols(state.players[owner], [cond.ownColorSymbolsAtLeast.color]) >= cond.ownColorSymbolsAtLeast.count
        )
    } else if ("ownOtherColorSymbolsAtLeast" in cond) {
        // F46-19（BS46-062）：発生源自身を除いた自分のフィールド（ネクサス・手元シンボル含む）の指定色シンボル数
        const exclude = new Set<string>([src.instanceId])
        return countSymbols(state.players[owner], [cond.ownOtherColorSymbolsAtLeast.color], false, false, undefined, exclude) >= cond.ownOtherColorSymbolsAtLeast.count
    } else if ("ownTrashOnlySymbolColor" in cond) {
        // 【輝石奥義・地】（BS41-CP02）：トラッシュの印刷シンボルが指定色だけ＋その色が count 個以上（Q6662）
        return (
            ownTrashOnlySymbolColor(state, owner, cond.ownTrashOnlySymbolColor) &&
            countTrashColorSymbols(state, owner, cond.ownTrashColorSymbolsAtLeast.color) >= cond.ownTrashColorSymbolsAtLeast.count
        )
    } else if ("ownAllHaveTeam" in cond) {
        // 26系「自分のスピリット/ネクサスすべてがを持つなら」：
        // 1体以上いて全員が指定チーム（CardData.team）所属のときのみ発火。0体では不成立
        return ownAllHaveTeam(state, owner, cond.ownAllHaveTeam)
    } else if ("ownAllHaveFamily" in cond) {
        return ownAllHaveFamily(state, owner, cond.ownAllHaveFamily)
    } else if ("ownTeamAtLeast" in cond) {
        // 26系「を持つ自分のスピリットがN体以上いるなら」：
        // AuraCondition.ownTeamAtLeastと同じ判定（restedOnly指定時は疲労状態の個体だけを数える）
        return ownTeamAtLeast(state, owner, cond.ownTeamAtLeast, getCard(src.cardId).type)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(state, owner, cond.soulCoreIn)
    } else if ("ownKeishoExcludedTeamAtLeast" in cond) {
        // 26系「この継召でを持つカードをN枚以上除外していたなら」：
        // 直近の《継召》で除外したカード（keishoExcludedCardIds）で判定する
        return keishoExcludedTeamAtLeast(state, cond.ownKeishoExcludedTeamAtLeast)
    } else if ("summonedBy" in cond) {
        // 26系「で召喚していたなら」：発生源自身（src）の召喚経路が一致するときのみ発火。
        // thisTurn:true は召喚されたターン限定（F3435-25・BSC35-XXA01・Q12448）
        if (src.summonedBy !== cond.summonedBy) return false
        return cond.thisTurn !== true || src.summonedTurn === state.turn
    } else if ("braveBothSlots" in cond) {
        return braveBothSlotsMet(state, owner, src, cond.braveBothSlots)
    } else if ("combinedWithSymbollessBrave" in cond) {
        return isCombinedWithSymbollessBrave(state, owner, selfInstance)
    } else if ("paidOriginalCost" in cond) {
        return ctx.paidOriginalCost === true
    } else if ("paidCost" in cond) {
        return ctx.paidCost === true
    } else if ("dateRange" in cond) {
        return inDateRange(state.matchDate, cond.dateRange)
    } else if ("selfSummonedFrom" in cond) {
        return instSummonedFrom(src, cond.selfSummonedFrom)
    } else if ("blockedByDirectedTarget" in cond || "selfHasSoulCore" in cond) {
        // 単独形は上の独立判定で済んでいる（併記形は battleOpponentMatches の分岐で判定済み）
        return true
    }
    const _exhaustive: never = cond
    return unknownCondition("triggered", _exhaustive)
}
