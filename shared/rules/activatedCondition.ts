// 起動能力の発動条件（ActivatedCondition 全14軸）の判定（#1529 PR3）。
// サーバーの受理（RuleValidator.validateActivateAbility）とクライアントのボタン表示
// （activation.ts の activatableAbilitiesOf）が同じこの関数を呼ぶ。以前はクライアントが
// 5軸だけの部分判定を持ち、残り7軸は素通りだった（ボタンが出てサーバーに拒否される形）。
// 理由の文言はサーバーがそのまま返し、クライアントは null かどうかだけを見る。
// 材料はすべて Board（公開情報）で足りる（keishoExcludedCardIds は #1529 PR2 で追加済み）。
import type { ActivatedCondition, CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { unknownConditionReason } from "../unknownCondition"
import { braveBothSlotsMet } from "./imajin"
import { isAttacking } from "./battleSides"
import { checkAuraCondition, countSpiritsWeighted, ownFieldNameIncludes } from "./bp"
import { referencedNexuses } from "./grandwalker"
import { matchesFamilyFilter } from "./keywordState"
import { instHasColor, ownAllBattlersHaveFamily, ownAllHaveFamily, ownAllHaveTeam, ownTeamAtLeast } from "./level"
import { keishoExcludedTeamAtLeast, selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { refreshByEffectDenial } from "./cantRefresh"
import { cardNameIs, matchesTarget } from "./targetFilter"
import { findCombatant } from "./tenshin"

// source＝効果を持つカード、host＝レベル・バトル参加・疲労を見るカード
// （合体中のブレイヴの起動能力ではホスト、それ以外は source 自身）。
// 条件を満たせば null、満たさなければ拒否理由を返す
export function activatedConditionDenial(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    host: CardInstance,
    cond: ActivatedCondition,
): string | null {
    if (cond === "selfInBattle") {
        if (
            !board.battle ||
            (!isAttacking(board, host.instanceId) &&
                board.battle.blockerInstanceId !== host.instanceId)
        ) {
            return "このスピリットはバトルに参加していません"
        }
        return null
    }
    if (cond === "selfAttacking") {
        if (!isAttacking(board, host.instanceId)) {
            return "このスピリットのアタック中しか発動できません"
        }
        return null
    }
    if (cond === "selfBlocking") {
        if (!board.battle || board.battle.blockerInstanceId !== host.instanceId) {
            return "このスピリットのブロック中しか発動できません"
        }
        return null
    }
    if ("ownAllHaveTeam" in cond) {
        return ownAllHaveTeam(board, pid, cond.ownAllHaveTeam) ? null : "自分のスピリット/ネクサスすべてが指定チームを持っていません"
    }
    if ("ownAllHaveFamily" in cond) {
        return ownAllHaveFamily(board, pid, cond.ownAllHaveFamily) ? null : "自分のスピリット/ネクサスすべてが指定系統を持っていません"
    }
    if ("ownAllBattlersHaveFamily" in cond) {
        return ownAllBattlersHaveFamily(board, pid, cond.ownAllBattlersHaveFamily) ? null : "自分のスピリット/アルティメットすべてが指定系統を持っていません"
    }
    if ("ownTeamAtLeast" in cond) {
        return ownTeamAtLeast(board, pid, cond.ownTeamAtLeast, card(source.cardId).type) ? null : "条件となるチーム所属の自分のスピリットが足りません"
    }
    if ("ownFamilyCountAtLeast" in cond) {
        const { family, count, color } = cond.ownFamilyCountAtLeast
        return countSpiritsWeighted(board, pid, pid, (s) => matchesFamilyFilter(board, pid, s, family) && (color === undefined || instHasColor(s, color)), card(source.cardId).type) >= count ? null : "条件となる系統の自分のスピリットが足りません"
    }
    if ("selfHasSoulCore" in cond) {
        return selfHasSoulCore(board, source) ? null : "このカードに[ソウルコア]が置かれていません"
    }
    if ("soulCoreIn" in cond) {
        return soulCoreInZone(board, pid, cond.soulCoreIn) ? null : "[ソウルコア]が条件の場所にありません"
    }
    if ("ownKeishoExcludedTeamAtLeast" in cond) {
        return keishoExcludedTeamAtLeast(board, cond.ownKeishoExcludedTeamAtLeast) ? null : "この継召で除外したチーム所属カードが条件に足りません"
    }
    if ("selfRested" in cond) {
        return source.isRested ? null : "この効果は疲労状態のときしか使えません"
    }
    if ("selfRefreshableByEffect" in cond) {
        return refreshByEffectDenial(board, pid, host, card(source.cardId).type)
    }
    if ("summonedBy" in cond) {
        return source.summonedBy === cond.summonedBy ? null : "このスピリットはこの効果が要求する経路で召喚されていません"
    }
    if ("braveBothSlots" in cond) {
        return braveBothSlotsMet(board, pid, source, cond.braveBothSlots) ? null : "異魔神ブレイヴの左右の合体元が条件を満たしていません"
    }
    if ("ownLifeAtMost" in cond) {
        return board.players[pid].life <= cond.ownLifeAtMost ? null : `自分のライフが${cond.ownLifeAtMost}以下のときしか発動できません`
    }
    if ("ownAttackerMatches" in cond) {
        if (!board.battle || board.turnPlayer !== pid) return "自分のスピリットのアタック中しか発動できません"
        const attackers = [
            findCombatant(board.players[pid], board.battle.attackerInstanceId),
            ...(board.battle.coAttackerInstanceIds ?? []).map((id) => findCombatant(board.players[pid], id)),
        ].filter((s): s is CardInstance => s !== undefined)
        return attackers.some((attacker) => matchesTarget(board, pid, attacker, cond.ownAttackerMatches, host.instanceId))
            ? null
            : "条件を満たす自分のスピリットがアタックしていません"
    }
    if ("ownNameCountAtMost" in cond) {
        const { name, count } = cond.ownNameCountAtMost
        const p = board.players[pid]
        const fieldAll = [...p.field.spirits, ...p.field.ultimates, ...referencedNexuses(p), ...p.field.combinedBraves]
        const matched = fieldAll.filter((inst) => cardNameIs(inst, name)).length
        return matched <= count ? null : `自分のフィールドの「${name}」が${count}体以下のときしか発動できません`
    }
    if ("ownGrandwalkersAtMost" in cond) {
        const count = cond.ownGrandwalkersAtMost
        const n = board.players[pid].field.grandwalkers.length
        return n <= count ? null : `自分の創界神ネクサスが${count}つ以下のときしか発動できません`
    }
    if ("ownFieldNameIncludes" in cond) {
        return cond.ownFieldNameIncludes.every((name) => ownFieldNameIncludes(board, pid, { nameContains: name, kinds: ["spirit"] }))
            ? null
            : "条件となるカード名を含む自分のスピリットがそろっていません"
    }
    if ("anyOf" in cond) {
        return cond.anyOf.some((c) => activatedConditionDenial(board, pid, source, host, c) === null)
            ? null
            : "この効果は発動の条件を満たしていません"
    }
    if ("count" in cond) {
        return checkAuraCondition(board, pid, cond, source) ? null : "この効果は発動の条件を満たしていません"
    }
    const _exhaustive: never = cond
    return unknownConditionReason("activated", _exhaustive)
}

// 起動効果・【神技】の condition（単一または allOf）を共通で判定する（通常の起動と usableGrandwalkerSkills の両方が呼ぶ。Q24235）
export function activatedConditionsDenial(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    host: CardInstance,
    condition: ActivatedCondition | { allOf: ActivatedCondition[] } | undefined,
): string | null {
    if (condition === undefined) return null
    const conds = typeof condition === "object" && "allOf" in condition ? condition.allOf : [condition]
    for (const cond of conds) {
        const denial = activatedConditionDenial(board, pid, source, host, cond)
        if (denial !== null) return denial
    }
    return null
}
