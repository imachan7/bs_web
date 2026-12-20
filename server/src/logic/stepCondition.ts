// ステップ誘発（kind:"step"）の条件判定。stepTriggers.ts の fireStepTriggers から切り出した（#1523 PR2）。
// 末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { getCard, opponentOf } from "./GameState"
import { unknownCondition } from "../../../shared/unknownCondition"
import {
    battlers,
    braveBothSlotsMet,
    cardHasColor,
    cardNameContains,
    countSpiritsWeighted,
    countSymbols,
    effectiveBp,
    instHasColor,
    instMatchesCostFilter,
    matchesFamilyFilter,
    ownAllHaveFamily,
    ownAllHaveTeam,
    ownFieldOnlyColor,
    ownTeamAtLeast,
} from "../../../shared/rules"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { keishoExcludedTeamAtLeast } from "../../../shared/rules/soulCore"

// inst＝発生源（合体中のブレイヴのこともある）。refreshedInstanceIds はリフレッシュステップで
// 実際に回復したインスタンスの集合（selfWasRefreshedThisStep の判定。渡されないステップでは undefined）
export function stepConditionMet(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "step"}>["condition"]>,
    refreshedInstanceIds: Set<string> | undefined,
): boolean {
    const player = state.players[pid]
    if (cond === "handNotGreaterThanOpponent") {
        // 主無き古城Lv2：お互いの手札の枚数が同じか、相手の方が多いとき
        return player.hand.length <= state.players[opponentOf(pid)].hand.length
    } else if (cond === "selfWasRefreshedThisStep") {
        return refreshedInstanceIds?.has(inst.instanceId) === true
    } else if ("ownSymbolColorAtLeast" in cond) {
        // ハートレス・ティンLv2：自分のフィールドの指定色シンボルが count 個以上、かつ
        // noAttacksThisTurn 指定時はこのターンまだ1度もアタックが行われていないときのみ発火
        const { color, count} = cond.ownSymbolColorAtLeast
        // シンボルの数え方は countSymbols に一本化する（2026-08-20）。
        // symbolFix による固定・バウンス待機の除外・「◯色としても扱う」で得た色も見る
        if (countSymbols(player, [color]) < count) return false
        if (cond.noAttacksThisTurn && state.attacksThisTurn > 0) return false
        return true
    } else if ("ownColorTotalAtLeast" in cond) {
        // 道化師クラン：自分のフィールドに指定色のスピリット+ネクサスが合計count以上あるときのみ発火
        const { color, count} = cond.ownColorTotalAtLeast
        const instances = [...battlers(player),...player.field.nexuses]
        return instances.filter((s) => instHasColor(s, color)).length >= count
    } else if ("ownFamilyCountAtLeast" in cond) {
        // 王蛇の住処：自分のフィールドに指定系統（配列＝OR）のスピリットがcount体以上いるときのみ発火
        const { family, count} = cond.ownFamilyCountAtLeast
        const total = countSpiritsWeighted(
            state,
            pid,
            pid,
            (s) => matchesFamilyFilter(state, pid, s, family),
            getCard(inst.cardId).type,
        )
        return total >= count
    } else if ("ownHandAtLeast" in cond) {
        // 水蛇シーサーペンタ：持ち主の手札が指定枚数以上のときのみ発火（Lvごとに閾値が変わる）
        return player.hand.length >= cond.ownHandAtLeast
    } else if ("opponentDeckNotEmpty" in cond) {
        // BS09-058魔本収められし書架Lv2：相手のデッキが0枚のときは発揮しない
        return state.players[opponentOf(pid)].deck.length > 0
    } else if ("ownTrashOnlyColor" in cond) {
        // BS14-024ツチピッグLv1-2：トラッシュにあるカードが指定色だけのときのみ（0枚は満たさない）
        const wantColor = cond.ownTrashOnlyColor
        const trash = player.trashCards
        return trash.length > 0 && trash.every((id) => cardHasColor(getCard(id), wantColor))
    } else if ("ownSpiritMinCost" in cond) {
        // BS09-032飛鋼獣ゲイル・フォッカー：コストが指定値以上の自分のスピリットが1体でもいるときのみ
        return player.field.spirits.some((s) => instMatchesCostFilter(s, { min: cond.ownSpiritMinCost}))
    } else if ("ownSpiritMinBp" in cond) {
        // BS09-015獄獣ガシャベルス：実効BPが指定値以上の自分のスピリットが1体でもいるときのみ発火
        return player.field.spirits.some((s) => effectiveBp(state, pid, s) >= cond.ownSpiritMinBp)
    } else if ("ownRefreshedSpiritsAtLeast" in cond) {
        // 紫水晶の森Lv2：自分のフィールドに回復状態のスピリットが指定体数以上いるときのみ発火
        const refreshed = countSpiritsWeighted(state, pid, pid, (s) =>!s.isRested, getCard(inst.cardId).type)
        return refreshed >= cond.ownRefreshedSpiritsAtLeast
    } else if ("ownBurstSet" in cond) {
        // SD06-009キジ・トリアLv2：自分がバーストをセットしている／していない間だけ発火
        return player.burstSet === cond.ownBurstSet
    } else if ("opponentBurstSet" in cond) {
        // BS15-065大河と絶壁Lv2：相手がバーストをセットしている／していない間だけ発火
        return state.players[opponentOf(pid)].burstSet === cond.opponentBurstSet
    } else if ("noAttacksThisTurn" in cond) {
        // BS15-067雪の結晶樹：このターンまだ1度もアタックが行われていないときのみ発火
        return state.attacksThisTurn === 0
    } else if ("ownNameIncludesCountAtLeast" in cond) {
        // 郵便ペンタン：カード名にいずれかの文字列を含む自分のスピリットが合計count体以上いるときのみ発火
        const { names, count} = cond.ownNameIncludesCountAtLeast
        const total = countSpiritsWeighted(
            state,
            pid,
            pid,
            (s) => names.some((n) => cardNameContains(s, n)),
            getCard(inst.cardId).type,
        )
        return total >= count
    } else if ("ownAllHaveTeam" in cond) {
        // 26系「自分のスピリット/ネクサスすべてがを持つなら」（step軸。triggeredの条件判定と同じ）
        return ownAllHaveTeam(state, pid, cond.ownAllHaveTeam)
    } else if ("ownAllHaveFamily" in cond) {
        return ownAllHaveFamily(state, pid, cond.ownAllHaveFamily)
    } else if ("ownTeamAtLeast" in cond) {
        // 26系「を持つ自分のスピリットがN体以上いるなら」：
        // AuraCondition.ownTeamAtLeastと同じ判定（発火元インスタンス自身も数に入る）
        return ownTeamAtLeast(state, pid, cond.ownTeamAtLeast, getCard(inst.cardId).type)
    } else if ("selfHasSoulCore" in cond) {
        return selfHasSoulCore(state, inst)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(state, pid, cond.soulCoreIn)
    } else if ("ownKeishoExcludedTeamAtLeast" in cond) {
        // 26系「この継召でを持つカードをN枚以上除外していたなら」（step軸。triggeredの条件判定と同じ）
        return keishoExcludedTeamAtLeast(state, cond.ownKeishoExcludedTeamAtLeast)
    } else if ("summonedBy" in cond) {
        // 26系「で召喚されているか」など（step軸。triggeredの条件判定と同じ。発生源自身の召喚経路と突合）
        return inst.summonedBy === cond.summonedBy
    } else if ("ownFieldOnlyColor" in cond) {
        return ownFieldOnlyColor(state, pid, cond.ownFieldOnlyColor, cond.spiritsOnly === true)
    } else if ("braveBothSlots" in cond) {
        return braveBothSlotsMet(state, pid, inst, cond.braveBothSlots)
    } else if ("ownFieldMagicTypeTag" in cond) {
        return player.field.magics.some((m) => getCard(m.cardId).typeTags?.includes(cond.ownFieldMagicTypeTag))
    }
    const _exhaustive: never = cond
    return unknownCondition("step", _exhaustive)
}
