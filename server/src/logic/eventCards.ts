// 出来事で動いた札（破壊されたカード・Uトリガーで置かれたカード）を、moveCards.onlyEventCard の候補に運ぶ。
// 札の一覧は action に入れて渡す（中断・フレームを挟んでも一緒に運ばれる）
import type { EffectAction } from "../type"

export function withEventCards(a: EffectAction, ids: string[]): EffectAction {
    if (a.type === "moveCards" && a.onlyEventCard) return { ...a, onlyCardIds: ids }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withEventCards(x, ids)) }
    return a
}

// 「このバースト発動時に増えた相手のカード1枚につき」。増えた枚数は宣言に載せて運び、適用の直前に count へ書き換える
export function withBurstEventCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if (a.type === "placeCores" && a.countCounter === "burstEventCount") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n }
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withBurstEventCount(x, n)) }
    return a
}
