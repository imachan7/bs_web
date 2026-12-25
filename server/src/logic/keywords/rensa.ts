// 【連鎖】の節の印（markRensa）、連鎖開始時のシンボル数スナップショット（applyRensaSymbolSnapshot）、節を発揮したことの誘発（ownKeywordActivated）
import type { CardInstance, Color, EffectAction, GameState, PlayerId, SymbolMark } from "../../type"
import { countSymbols } from "../../../../shared/rules/symbols"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

const RENSA_SYMBOLS: readonly SymbolMark[] = ["red", "purple", "green", "white", "yellow", "blue", "ultimate", "god"]

// Q6267：2段以上の【連鎖】の開始時点の自分の各色・究極シンボル数を控え、配下の if（rensa:true）へ引数で運ぶ。
// 1段目の解決中に増減したシンボルを2段目以降の条件判定に含めない
export function applyRensaSymbolSnapshot(state: GameState, owner: PlayerId, actions: EffectAction[]): EffectAction[] {
    const snapshot: Partial<Record<SymbolMark, number>> = {}
    for (const mark of RENSA_SYMBOLS) {
        snapshot[mark] = countSymbols(state.players[owner], [mark])
    }
    const attach = (action: EffectAction): EffectAction => {
        if (action.type === "if" && action.rensa === true && action.rensaSymbolSnapshot === undefined) {
            return { ...action, rensaSymbolSnapshot: snapshot }
        }
        return action
    }
    return actions.map(attach)
}

// 【連鎖】の節の中のアクションすべてに rensa を付ける。選択待ちで中断しても、再開用の action（{...action}）が印を運ぶ。
// 古の魔王城（Q23568）が、解決中の対象選択を【連鎖】の部分と見分けるのに読む
export function markRensa(action: EffectAction): EffectAction {
    const walk = (v: unknown): unknown =>
        Array.isArray(v) ? v.map(walk)
        : v !== null && typeof v === "object"
            ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]).concat("type" in v ? [["rensa", true]] : []))
            : v
    return walk(action) as EffectAction
}

// 節を解決し終えた直後（選択待ちから再開した後でも sequence の続きとして）呼ばれる
export function fireRensaActivated(state: GameState, pid: PlayerId, self: CardInstance | null, color: Color, drawFrom: number): void {
    if (self === null) return
    const drew = (state.drawCount?.[pid] ?? 0) > drawFrom
    fireFieldEventTriggers(state, pid, "ownKeywordActivated", { pid, inst: self }, undefined, undefined, undefined, {
        keyword: "rensa",
        rensaColor: color,
        ...(drew ? { rensaDrew: true } : {}),
    })
}
