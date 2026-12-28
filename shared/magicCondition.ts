// マジックの条件。condition（「〜とき、〜する」＝解決の時点で見る）と useCondition（「この効果は〜ないと使えない」＝使う前に見る）が
// 同じ軸を使う（2026-09-26 ユーザー確認：そもそも使えないものは使用条件、条件を満たすと効果が出るものは解決時の条件）
import { referencedNexuses } from "./rules/grandwalker"
import type { MagicCondition, PlayerId } from "../server/src/type"
import { battleBlockerIds } from "../server/src/type"
import type { Board } from "./board"
import { card } from "./cardDb"
import { countSpiritsWeighted, countedSpirits, instanceSymbolCount, instHasColor, opponentFieldColorCount, spiritHasFamily } from "./rules"
import { ownFieldSymbolColors, zoneCardCostAs } from "./cost"
import { unknownConditionReason } from "./unknownCondition"

// 満たしていれば null、満たしていなければ理由の文を返す
export function magicConditionFailure(board: Board, owner: PlayerId, cond: MagicCondition): string | null {
    const field = board.players[owner].field
    const spirits = countedSpirits(board.players[owner])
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
        return spirits.some((s) => instanceSymbolCount(s) >= min) ? null : `シンボル${min}個以上を持つスピリットがいない`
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
        return spirits.some((s) => ids.includes(s.instanceId) && spiritHasFamily(board, owner, s, cond.ownBattlingSpiritHasFamily)) ? null : `バトルしている系統「${cond.ownBattlingSpiritHasFamily}」の自分のスピリットがいない`
    }
    if ("ownHandHasCardType" in cond) {
        return (board.players[owner].hand ?? []).some((id) => card(id).type === cond.ownHandHasCardType) ? null : "手札に該当するカードがない"
    }
    if ("ownSpiritIsBlocking" in cond) {
        const blockerIds = battleBlockerIds(board.battle)
        return blockerIds.length > 0 && spirits.some((s) => blockerIds.includes(s.instanceId)) ? null : "自分のスピリットがブロックしていない"
    }
    if ("bothFieldsHaveNexus" in cond) {
        return referencedNexuses(board.players.p1).length > 0 && referencedNexuses(board.players.p2).length > 0 ? null : "どちらかのフィールドにネクサスがない"
    }
    if ("ownSpiritCountAtLeast" in cond) {
        return spirits.length >= cond.ownSpiritCountAtLeast ? null : `自分のスピリットが${cond.ownSpiritCountAtLeast}体未満`
    }
    if ("opponentSpiritCountAtLeast" in cond) {
        const opp = countedSpirits(board.players[owner === "p1" ? "p2" : "p1"]).length
        return opp >= cond.opponentSpiritCountAtLeast ? null : `相手のスピリットが${cond.opponentSpiritCountAtLeast}体未満`
    }
    if ("ownFieldHasColorSpirits" in cond) {
        return cond.ownFieldHasColorSpirits.every((c) => spirits.some((s) => instHasColor(s, c))) ? null : "必要な色のスピリットがそろっていない"
    }
    if ("ownFieldHasAllNames" in cond) {
        // cardId ではなく名前の完全一致
        const names = new Set(spirits.map((s) => card(s.cardId).name))
        return cond.ownFieldHasAllNames.every((n) => names.has(n)) ? null : "指定されたスピリットがフィールドにそろっていない"
    }
    if ("ownNameIncludesCountAtLeast" in cond) {
        const { names, count } = cond.ownNameIncludesCountAtLeast
        const matched = spirits.filter((s) => names.some((n) => card(s.cardId).name.includes(n))).length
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
        return b != null && attackerId != null && battleBlockerIds(b).length === 0 && !b.flashOneClosed && spirits.some((s) => s.instanceId === attackerId && spiritHasFamily(board, owner, s, cond.ownAttackerBeforeBlockHasFamily))
            ? null
            : `ブロック宣言前でアタックしている系統「${cond.ownAttackerBeforeBlockHasFamily}」の自分のスピリットがいない`
    }
    // 数え方は shared/cost.ts の ownFieldSymbolColors に一本化してある（軽減計算とそろえるため。2026-08-20）
    if ("ownFieldSymbolColorsAtLeast" in cond) {
        return ownFieldSymbolColors(board, owner).size >= cond.ownFieldSymbolColorsAtLeast ? null : `シンボルの色が${cond.ownFieldSymbolColorsAtLeast}色未満`
    }
    if ("ownTegamotoCostGroupCounts" in cond) {
        const { family, counts } = cond.ownTegamotoCostGroupCounts
        const byCost = new Map<number, number>()
        for (const id of board.players[owner].tegamoto) {
            const c = card(id)
            if (!c.family.includes(family)) continue
            const cost = zoneCardCostAs(board, owner, c, "tegamoto") ?? c.cost
            byCost.set(cost, (byCost.get(cost) ?? 0) + 1)
        }
        const sizes = [...byCost.values()].sort((a, b) => b - a)
        const needed = [...counts].sort((a, b) => b - a)
        const ok = sizes.length >= needed.length && needed.every((req, i) => (sizes[i] ?? 0) >= req)
        return ok ? null : `手元に系統「${family}」の異なるコストの組（${needed.join("枚・")}枚）が揃っていない`
    }
    const _exhaustive: never = cond
    return unknownConditionReason("magic", _exhaustive)
}
