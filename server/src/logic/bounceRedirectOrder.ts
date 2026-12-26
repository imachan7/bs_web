// 手札行きがデッキの下へ振り替わった分（opponentBounceToDeckBottom）の順番選択。
// removal.ts の flushBounces が「戻ったとき」系の誘発より前にここへ聞き、選び終えたら後半へ戻る。
// 同時に複数戻るときのデッキの下の順番は戻す効果を使った人が決める（2026-12-13 ユーザー確認）。
// 選ぶ人とデッキの持ち主が同じ組ごとに聞き、組の並びは待機を集めた順にする。
// 既に順番が決まっている分（order／rank）は聞き直さない
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { findBattler, suspend } from "./GameState"
import { battlers } from "../../../shared/rules"
import type { CardInstance, GameState, PendingChoice, PlayerId } from "../type"

export type BounceRedirectOrderInfo = NonNullable<PendingChoice["bounceRedirectOrder"]>

export function suspendBounceRedirectOrder(state: GameState, info: BounceRedirectOrderInfo): void {
    const pos = info.current.to === "deckTop" ? "上" : "下"
    const cardIdOf = (id: string): string =>
        [...battlers(state.players.p1), ...battlers(state.players.p2), ...nexusInstances(state.players.p1), ...nexusInstances(state.players.p2)]
            .find((inst) => inst.instanceId === id)?.cardId ?? ""
    suspend(state, {
        pid: info.current.chooser,
        kind: "target",
        prompt: `デッキの${pos}に戻す順番を選んでください（${info.current.remaining.length}体）`,
        candidates: [...info.current.remaining],
        orderPick: { keys: [...info.current.remaining], cardIds: info.current.remaining.map(cardIdOf) },
        optional: false,
        bounceRedirectOrder: info,
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

function mergeBounceRedirectOrder(sequence: string[], completed: BounceRedirectOrderInfo["completed"]): string[] {
    let result = [...sequence]
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        const chosen = completed.filter((g) => g.ownerPid === ownerPid).flatMap((g) => g.ids)
        if (chosen.length === 0) continue
        const chosenSet = new Set(chosen)
        const at = result.findIndex((id) => chosenSet.has(id))
        result = result.filter((id) => !chosenSet.has(id))
        result.splice(at === -1 ? result.length : at, 0, ...chosen)
    }
    return result
}

// 順番選択への答え。選び終えたら「戻ったとき」系の誘発と移動（flushBounces の後半）へ進む
export function applyBounceRedirectOrderChoice(
    state: GameState,
    pending: PendingChoice,
    order: string[] | undefined,
    flushAfterOrder: (state: GameState, fresh: { pid: PlayerId; inst: CardInstance }[], order: string[]) => void,
): string | null {
    const info = pending.bounceRedirectOrder
    // 順番は1回で全部受ける（#1784。並べ替えの検証は choice.ts が済ませている）
    if (!info || order === undefined) return "選択できない対象です"
    state.pendingChoice = null
    const picked = [...info.current.picked, ...order.filter((id) => info.current.remaining.includes(id))]
    const completed = [...info.completed, { ownerPid: info.current.ownerPid, ids: picked }]
    const [next, ...rest] = info.groups
    if (next) {
        suspendBounceRedirectOrder(state, {
            ...info,
            groups: rest,
            current: { chooser: next.chooser, ownerPid: next.ownerPid, ...(next.to ? { to: next.to } : {}), remaining: [...next.ids], picked: [] },
            completed,
        })
        return null
    }
    const fresh: { pid: PlayerId; inst: CardInstance }[] = []
    for (const id of info.freshIds) {
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const inst = findBattler(state.players[pid], id)
            if (inst?.waiting?.kind === "return" && inst.waiting.resolving !== true) fresh.push({ pid, inst })
        }
    }
    flushAfterOrder(state, fresh, mergeBounceRedirectOrder(info.sequence, completed))
    return null
}

