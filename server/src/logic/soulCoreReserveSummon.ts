// 自分のリザーブに[ソウルコア]が置かれたときの手札召喚（freeSummonFromHand.event:"ownSoulCoreToReserve"。CB09-037-1・Q13717・Q13718）。
// 原因を問わずアタックステップ中にリザーブへ[ソウルコア]が移った経路からここを呼ぶ
import type { GameState, PlayerId } from "../type"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard, pushResumeFrames } from "./GameState"
import { heldEffectId } from "./derivedSettle"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import { resolveCollected } from "./fieldEventTriggers"
import { canPayHandSummon, effectPayLabel, handSummonMinMaintain, resolveHandFreeSummon } from "./handFreeSummon"

// 自分のリザーブに[ソウルコア]が置かれたとき、手札にある ownSoulCoreToReserve を列用の項目にして返す。
// 手札に2枚あれば1回の出来事でそれぞれ聞く（key に手札の位置を付けて1枚ずつ並べる）
export function ownSoulCoreToReserveHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSoulCoreToReserve")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownSoulCoreToReserve") continue
        if (state.phase !== effect.phaseTurn.phase) continue
        if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
        if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
        // 1コスト（＋維持コア）を払えず召喚できないときは聞かない
        if (!canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOwnSoulCoreToReserve:${pid}:${cardId}:${i}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 破壊確定・バウンス確定など、CollectedTrigger の列に並べる形へ変換する
export function ownSoulCoreToReserveCollectedTriggers(state: GameState, pids: readonly PlayerId[]): CollectedTrigger[] {
    const unique = [...new Set(pids)]
    const items: CollectedTrigger[] = []
    for (const pid of unique) {
        for (const extra of ownSoulCoreToReserveHandItems(state, pid)) {
            const act = extra.action
            if (act.type !== "resolveHandFreeSummon") continue
            items.push({
                key: extra.key,
                mergeKey: extra.key,
                label: extra.label,
                frame: { kind: "action", selfInstanceId: null, actorPid: pid, action: act },
                run: () => resolveHandFreeSummon(state, pid, act.cardId, act.pay, undefined, "hand"),
            })
        }
    }
    return items
}

// 離脱・コア除去・創界神など、fieldEvent の外でリザーブへ[ソウルコア]が移ったときの入口。
// 効果の中なら出口（settleDerived）まで遅らせて mergeKey で重複をまとめる。
// 選択待ちの最中なら再開フレームを積んで、前の手順が終わってから聞く
export function resolveOwnSoulCoreToReserveHandItems(state: GameState, pids: readonly PlayerId[]): void {
    if (state.winner || pids.length === 0) return
    const unique = [...new Set(pids)]
    if (heldEffectId(state) !== undefined) {
        const items = ownSoulCoreToReserveCollectedTriggers(state, unique)
        if (items.length > 0) resolveCollected(state, items)
        return
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: null,
                action: { type: "resolveOwnSoulCoreToReserve", pids: unique },
            },
        ])
        return
    }
    const items = ownSoulCoreToReserveCollectedTriggers(state, unique)
    if (items.length === 0) return
    resolveCollected(state, items)
}

export function resolveOwnSoulCoreToReserveHandler(ctx: Parameters<ActionHandler<"resolveOwnSoulCoreToReserve">>[0], action: Parameters<ActionHandler<"resolveOwnSoulCoreToReserve">>[1]): void {
    resolveOwnSoulCoreToReserveHandItems(ctx.state, action.pids)
}
