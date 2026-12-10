// 出来事で動いた札（破壊されたカード・Uトリガーで置かれたカード）を、moveCards.onlyEventCard の候補に運ぶ。
// 札の一覧は action に入れて渡す（中断・フレームを挟んでも一緒に運ばれる）
import type { EffectAction } from "../type"

export function withEventCards(a: EffectAction, ids: string[]): EffectAction {
    if (a.type === "moveCards" && a.onlyEventCard) return { ...a, onlyCardIds: ids }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withEventCards(x, ids)) }
    return a
}

// 「このバースト発動時に増えた相手のカード1枚につき」。増えた枚数は宣言に載せて運び、適用の直前に count へ書き換える。
// countCounter:"burstEventCount" を持つ action 一般が対象（placeCores＝SD28-014、return＝BS30-079-1）
export function withBurstEventCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if ("countCounter" in a && a.countCounter === "burstEventCount") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n } as EffectAction
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withBurstEventCount(x, n)) }
    if (a.type === "if") return { ...a, then: withBurstEventCount(a.then, n), ...(a.else ? { else: withBurstEventCount(a.else, n) } : {}) }
    return a
}

// 「減ったライフ1つにつき、1枚ドロー」。減った数は eventInfo に載せて運び、適用の直前に draw の count へ書き換える。
// ドローは1回でN枚（draw() を N 回呼ぶと opponentDrewByEffect・ownDrew がN回発揮される。Q22566。BS24-090）
export function withLifeReducedCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if (a.type === "draw" && a.countCounter === "lifeReducedThisEvent") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n }
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withLifeReducedCount(x, n)) }
    return a
}

// 「破壊されたスピリットのコストと同じ枚数」。コストは eventInfo に載せて運び、適用の直前に discard の count へ書き換える。
// if の中の discard にも届く（同じ出来事の中だけで使う）
export function withEventSubjectCost(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if (a.type === "discard" && a.countCounter === "eventSubjectCost") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n }
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withEventSubjectCost(x, n)) }
    if (a.type === "if") return { ...a, then: withEventSubjectCost(a.then, n), ...(a.else ? { else: withEventSubjectCost(a.else, n) } : {}) }
    return a
}
