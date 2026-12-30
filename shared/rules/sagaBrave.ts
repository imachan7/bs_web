// 神話ブレイヴの判定・創界神ネクサスとの合体条件・合体先の振り分け（docs/design/SAGA_BRAVE.md）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { card } from "../cardDb"
import { braveKindRules } from "./braveKind"
import { matchesGrandwalker } from "./grandwalker"
import { battlers, hostsOf, matchesBraveCondition } from "./level"

// 神話ブレイヴかどうかは種類の表で決める（系統「神話」からは推し量らない。Q29236）
export function isSagaBrave(cardId: string): boolean {
    return braveKindRules(cardId).combinesGrandwalker
}

// この個体が場の創界神ネクサス（field.grandwalkers）にいるか
export function isGrandwalkerHost(player: BoardPlayer, inst: CardInstance): boolean {
    return player.field.grandwalkers.some((g) => g.instanceId === inst.instanceId)
}

// 合体先になり得る場の個体すべて（スピリット・アルティメット・創界神ネクサス）。
// 創界神ネクサスが場に無ければ battlers と同じ配列を返す
export function allBraveHosts(player: BoardPlayer): CardInstance[] {
    return player.field.grandwalkers.length === 0 ? battlers(player) : [...battlers(player), ...player.field.grandwalkers]
}

// この合体中ブレイヴが創界神ネクサスと合体しているか（Q1209・Q1210）
export function isCombinedWithGrandwalker(player: BoardPlayer, brave: CardInstance): boolean {
    return player.field.grandwalkers.some((gw) => (gw.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))
}

// 創界神ネクサスと合体中のブレイヴを除いた合体中ブレイヴ一覧。
// 「相手のブレイヴ1つを破壊する」等の対象にする箇所は必ずここを通す（Q1209）
export function nonGrandwalkerCombinedBraves(player: BoardPlayer): CardInstance[] {
    if (player.field.grandwalkers.length === 0) return player.field.combinedBraves
    return player.field.combinedBraves.filter((b) => !isCombinedWithGrandwalker(player, b))
}

// 神話ブレイヴが創界神ネクサス host の合体条件（nexusBraveCondition）を満たすか（Q1202・Q1203）。
// サーバーと画面の両方がここを読む。ignoreOwnBrave=true は交換時に今合体しているブレイヴの色等を除いて判定する（Q71）
export function matchesNexusBraveCondition(
    board: Board,
    pid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    ignoreOwnBrave = false,
): boolean {
    if (!braveKindRules(braveCardId).combinesGrandwalker) return false
    const cond = card(braveCardId).nexusBraveCondition
    if (cond === undefined) return false
    if (!isGrandwalkerHost(board.players[pid], host)) return false
    let target: CardInstance = host
    if (ignoreOwnBrave && host.braveComposite !== undefined) {
        const { braveComposite: _omit, ...rest } = host
        target = rest
    }
    return matchesGrandwalker(board, pid, target, cond)
}

// スピリット・アルティメット・創界神ネクサスのどれに対しても使える合体条件の共通入口（Q1203・Q1212）
export function matchesAnyBraveCondition(
    board: Board,
    pid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    ignoreOwnBrave = false,
    ignoreExtraMinCost = false,
): boolean {
    if (isGrandwalkerHost(board.players[pid], host)) {
        return matchesNexusBraveCondition(board, pid, host, braveCardId, ignoreOwnBrave)
    }
    return matchesBraveCondition(board, pid, host, braveCardId, ignoreOwnBrave, ignoreExtraMinCost)
}

// Q1210：創界神ネクサスへ直接合体した神話ブレイヴは、「『このブレイヴの召喚時』効果は発揮しない」を受けない
export function ignoresSummonTriggerByCostOnGrandwalker(board: Board, inst: CardInstance, ownerPid?: PlayerId): boolean {
    return ownerPid !== undefined && card(inst.cardId).type === "brave" && inst.braveCombined === true && isCombinedWithGrandwalker(board.players[ownerPid], inst)
}

// 神話ブレイヴが創界神ネクサスに合体しているとき、「ターンに1回」の記録の置き場（Q20715）。
// 同じカード名のブレイヴを同じ創界神ネクサスに2つ合体しても1回に数えるため、合体先の記録も見る。
// キーは server/src/logic/oncePerTurn.ts の onceNameKey と同じ作り（カード名＋効果 id の -e 以降）
export function sagaOnceHost(player: BoardPlayer, brave: CardInstance, effectId: string): { host: CardInstance; key: string } | undefined {
    if (brave.braveCombined !== true) return undefined
    const host = hostsOf(player, brave).find((h) => isGrandwalkerHost(player, h))
    if (host === undefined) return undefined
    return { host, key: card(brave.cardId).name + effectId.slice(effectId.lastIndexOf("-e")) }
}
