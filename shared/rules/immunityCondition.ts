// kind:"immunityGrant" の condition 判定（#1523 PR4）。判定の呼び出しは constraints.ts の
// 免疫付与の走査1か所。constraints.ts が行数上限（2000行）に近いため、判定だけを分けた。
// 末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
import type { CardInstance, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { unknownCondition } from "../unknownCondition"
import { countAuraCounter, countSpiritsWeighted } from "./bp"
import { matchingGrandwalkers } from "./grandwalker"
import { spiritHasKeywordOrLabel } from "./keywordState"
import { hostsOf, instHasCost } from "./level"
import { countNexusesWeighted } from "./nexusCount"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { fieldCandidates, matchesTarget } from "./targetFilter"
import { combatants, countedSpirits } from "./tenshin"

export function immunityGrantConditionMet(
    board: Board,
    ownerPid: PlayerId,
    source: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "immunityGrant" }>["condition"]>,
): boolean {
    const player = board.players[ownerPid]
    if ("selfRested" in cond) {
        // BS25-038-1：回復状態の間だけ破壊を防ぐ（判定は破壊の瞬間の状態）
        return source.isRested === cond.selfRested
    } else if ("selfHasSoulCore" in cond) {
        // ソロパート（BSC23-001-2）：発生源自身に[ソウルコア]が置かれている間だけ防ぐ。
        // entryActive でも読まれるが、同じ判定の二重確認になるだけ
        return selfHasSoulCore(board, source)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(board, ownerPid, cond.soulCoreIn)
    } else if ("ownHandAtMost" in cond) {
        return (player.handCount ?? player.hand?.length ?? 0) <= cond.ownHandAtMost
    } else if ("ownHasKeyword" in cond) {
        // BS28-010：指定キーワードを持つ自分のスピリットがいる間だけ防ぐ（checkAuraCondition の同名軸と同じ判定）
        const keyword = cond.ownHasKeyword
        return countedSpirits(player).some((s) => spiritHasKeywordOrLabel(board, ownerPid, s, keyword))
    } else if ("ownCostCountAtLeast" in cond) {
        const { cost, count } = cond.ownCostCountAtLeast
        // 場のスピリットのコストを条件にする判定なので、道化師クランの付与コストも見る（instHasCost）
        const matchCount = countSpiritsWeighted(
            board,
            ownerPid,
            ownerPid,
            (s) => instHasCost(s, cost),
            card(source.cardId).type,
        )
        return matchCount >= count
    } else if ("ownSpiritMatches" in cond) {
        const f = cond.ownSpiritMatches
        const pool = f.kinds === undefined || f.kinds.includes("spirit") ? (f.kinds?.includes("ultimate") ? combatants(player) : countedSpirits(player)) : player.field.ultimates
        return pool.some((s) => matchesTarget(board, ownerPid, s, f))
    } else if ("grandwalkers" in cond) {
        const host = source.braveCombined === true ? (hostsOf(player, source)[0] ?? source) : source
        return matchingGrandwalkers(board, ownerPid, cond.grandwalkers, host).length > 0
    } else if ("count" in cond) {
        return countAuraCounter(board, ownerPid, cond.count, source) >= cond.atLeast
    } else if ("ownNexusAtLeast" in cond) {
        // 創界神ネクサスも「自分のネクサス」として数える（Q618・Q635・countNexusesWeighted は referencedNexuses を使う）
        return countNexusesWeighted(board, ownerPid, undefined, card(source.cardId).type) >= cond.ownNexusAtLeast
    }
    const _exhaustive: never = cond
    return unknownCondition("immunityGrant", _exhaustive)
}
