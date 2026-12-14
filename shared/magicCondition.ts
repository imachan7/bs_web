// マジックの条件。condition（「〜とき、〜する」＝解決の時点で見る）と useCondition（「この効果は〜ないと使えない」＝使う前に見る）が
// 同じ軸を使う（2026-09-26 ユーザー確認：そもそも使えないものは使用条件、条件を満たすと効果が出るものは解決時の条件）
import type { MagicCondition, PlayerId } from "../server/src/type"
import { battleBlockerIds } from "../server/src/type"
import type { Board } from "./board"
import { card } from "./cardDb"
import { countSpiritsWeighted, instanceSymbolCount, instHasColor, opponentFieldColorCount, spiritHasFamily } from "./rules"
import { ownFieldSymbolColors } from "./cost"

// 満たしていれば null、満たしていなければ理由の文を返す
export function magicConditionFailure(board: Board, owner: PlayerId, cond: MagicCondition): string | null {
    const field = board.players[owner].field
    if ("ownFamilyCountAtLeast" in cond) {
        const { family, count, kinds } = cond.ownFamilyCountAtLeast
        const total = countSpiritsWeighted(
            board,
            owner,
            owner,
            (s) => spiritHasFamily(board, owner, s, family),
            "magic",
            kinds !== undefined ? { kinds } : undefined,
        )
        const kindName = kinds?.length === 1 && kinds[0] === "ultimate" ? "アルティメット" : "スピリット"
        return total < count ? `系統「${family}」を持つ${kindName}が${count}体未満` : null
    }
    if ("ownFieldHasMinSymbolSpirit" in cond) {
        const min = cond.ownFieldHasMinSymbolSpirit
        return field.spirits.some((s) => instanceSymbolCount(s) >= min) ? null : `シンボル${min}個以上を持つスピリットがいない`
    }
    if ("all" in cond) {
        for (const c of cond.all) {
            const failure = magicConditionFailure(board, owner, c)
            if (failure !== null) return failure
        }
        return null
    }
    if ("ownBattlingSpiritHasFamily" in cond) {
        const b = board.battle
        const ids = [b?.attackerInstanceId, ...battleBlockerIds(b)]
        return field.spirits.some((s) => ids.includes(s.instanceId) && spiritHasFamily(board, owner, s, cond.ownBattlingSpiritHasFamily)) ? null : `バトルしている系統「${cond.ownBattlingSpiritHasFamily}」の自分のスピリットがいない`
    }
    if ("ownHandHasCardType" in cond) {
        return (board.players[owner].hand ?? []).some((id) => card(id).type === cond.ownHandHasCardType) ? null : "手札に該当するカードがない"
    }
    if ("ownSpiritIsBlocking" in cond) {
        const blockerIds = battleBlockerIds(board.battle)
        return blockerIds.length > 0 && field.spirits.some((s) => blockerIds.includes(s.instanceId)) ? null : "自分のスピリットがブロックしていない"
    }
    if ("bothFieldsHaveNexus" in cond) {
        return board.players.p1.field.nexuses.length > 0 && board.players.p2.field.nexuses.length > 0 ? null : "どちらかのフィールドにネクサスがない"
    }
    if ("ownSpiritCountAtLeast" in cond) {
        return field.spirits.length >= cond.ownSpiritCountAtLeast ? null : `自分のスピリットが${cond.ownSpiritCountAtLeast}体未満`
    }
    if ("opponentSpiritCountAtLeast" in cond) {
        const opp = board.players[owner === "p1" ? "p2" : "p1"].field.spirits.length
        return opp >= cond.opponentSpiritCountAtLeast ? null : `相手のスピリットが${cond.opponentSpiritCountAtLeast}体未満`
    }
    if ("ownFieldHasColorSpirits" in cond) {
        return cond.ownFieldHasColorSpirits.every((c) => field.spirits.some((s) => instHasColor(s, c))) ? null : "必要な色のスピリットがそろっていない"
    }
    if ("ownFieldHasAllNames" in cond) {
        // cardId ではなく名前の完全一致
        const names = new Set(field.spirits.map((s) => card(s.cardId).name))
        return cond.ownFieldHasAllNames.every((n) => names.has(n)) ? null : "指定されたスピリットがフィールドにそろっていない"
    }
    if ("ownNameIncludesCountAtLeast" in cond) {
        const { names, count } = cond.ownNameIncludesCountAtLeast
        const matched = field.spirits.filter((s) => names.some((n) => card(s.cardId).name.includes(n))).length
        return matched >= count ? null : `カード名に「${names.join("」か「")}」と入っているスピリットがいない`
    }
    if ("opponentFieldColorsAtLeast" in cond) {
        const { opponentFieldColorsAtLeast: min, spiritsOnly } = cond
        return opponentFieldColorCount(board, owner, spiritsOnly) >= min ? null : `相手のフィールドの色が${min}色未満`
    }
    if ("ownUltimateCountAtLeast" in cond) {
        return field.ultimates.length >= cond.ownUltimateCountAtLeast ? null : `自分のアルティメットが${cond.ownUltimateCountAtLeast}体未満`
    }
    if ("ownUltimateAttacking" in cond) {
        const attackerId = board.battle?.attackerInstanceId
        return attackerId != null && field.ultimates.some((s) => s.instanceId === attackerId) ? null : "自分のアルティメットがアタックしていない"
    }
    if ("ownBurstSet" in cond) {
        return board.players[owner].burstSet ? null : "自分のバーストがセットされていない"
    }
    if ("ownAttackerBeforeBlockHasFamily" in cond) {
        const b = board.battle
        const attackerId = b?.attackerInstanceId
        return b != null && attackerId != null && battleBlockerIds(b).length === 0 && !b.flashOneClosed && field.spirits.some((s) => s.instanceId === attackerId && spiritHasFamily(board, owner, s, cond.ownAttackerBeforeBlockHasFamily))
            ? null
            : `ブロック宣言前でアタックしている系統「${cond.ownAttackerBeforeBlockHasFamily}」の自分のスピリットがいない`
    }
    // 数え方は shared/cost.ts の ownFieldSymbolColors に一本化してある（軽減計算とそろえるため。2026-08-20）
    if ("ownFieldSymbolColorsAtLeast" in cond) {
        return ownFieldSymbolColors(board, owner).size >= cond.ownFieldSymbolColorsAtLeast ? null : `シンボルの色が${cond.ownFieldSymbolColorsAtLeast}色未満`
    }
    // ここまで来た条件は magicConditionFailure が知らない形。黙って不成立にせず名前を出す（#910）
    return `知らないマジック条件「${Object.keys(cond).join("、")}」`
}

// magicConditionFailure が読む MagicCondition の形の一覧。validate:cards がここから
// マジックの condition／useCondition を照合する（magicConditionUnknownKeys）。
// 新しい分岐を magicConditionFailure に足したら、対応するキーをここにも足すこと。
// 忘れると validate:cards が正しいデータを落とす。
// （BS28-073・075・076：{ ownBurstSet: true } は MagicCondition の書き方ではなく、
//  知らない形は末尾の ownFieldSymbolColorsAtLeast へ落ちて無言で不成立になっていた。#910）
const MAGIC_CONDITION_KEYS = new Set([
    "ownFamilyCountAtLeast", "ownFieldHasMinSymbolSpirit", "ownFieldSymbolColorsAtLeast",
    "bothFieldsHaveNexus", "all", "ownBattlingSpiritHasFamily", "ownHandHasCardType",
    "ownSpiritIsBlocking", "ownSpiritCountAtLeast", "opponentSpiritCountAtLeast",
    "ownFieldHasColorSpirits", "ownFieldHasAllNames", "ownNameIncludesCountAtLeast",
    "opponentFieldColorsAtLeast", "ownUltimateAttacking", "ownUltimateCountAtLeast",
    "ownBurstSet", "ownAttackerBeforeBlockHasFamily",
])
// 同じ分岐が読む添えキー（型のオプショナル欄）。分岐の主キーと一緒に書いてよい
const MAGIC_CONDITION_COMPANION_KEYS: Record<string, string[]> = {
    opponentFieldColorsAtLeast: ["spiritsOnly"],
}

// MagicCondition の値のうち magicConditionFailure が知らない形を、場所つきのキー名で返す。
// 知らない形は magicConditionFailure の末尾へ落ちて無言で不成立になるため、
// validate:cards がこの関数でカードデータを落とす。再帰は all の中も見る。
export function magicConditionUnknownKeys(condition: unknown, path = "condition"): string[] {
    if (typeof condition !== "object" || condition === null || Array.isArray(condition)) {
        return [`${path}:(object ではない)`]
    }
    const keys = Object.keys(condition)
    if (keys.length === 0) return [`${path}:(空の条件)`]
    const main = keys.filter((k) => MAGIC_CONDITION_KEYS.has(k))
    if (main.length === 0) return keys.map((k) => `${path}.${k}`)
    const allowed = new Set(main)
    for (const k of main) for (const c of MAGIC_CONDITION_COMPANION_KEYS[k] ?? []) allowed.add(c)
    const bad: string[] = keys.filter((k) => !allowed.has(k)).map((k) => `${path}.${k}`)
    const obj = condition as Record<string, unknown>
    if (Array.isArray(obj.all)) {
        obj.all.forEach((child, i) => bad.push(...magicConditionUnknownKeys(child, `${path}.all[${i}]`)))
    }
    return bad
}
