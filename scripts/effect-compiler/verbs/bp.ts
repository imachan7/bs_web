// 効果文コンパイラ ⑤-動詞：BP+N／BP-N する（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 「[期間][対象]をBP+Nする。」を timedEffect として読む。手書きデータの形そのまま：
// content [{type:"bp", amount:N}]、対象は target:"self"／side（anySide は side:"both"）／all・filter、
// count は書かない（開発用の弾の BP 付与 24件中24件が count 無し）。
// 期間の語が書かれていない BP 付与はここでは決めず null（『アタック時』などはバトルの間だが、
// 見出しを見ないここでは決められない。TIMED_EFFECTS §4・#489。決めるのは lower）。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

// 読み取りの本体（verb.bp 規則と下の外部期間の入口で共有。期間の値だけ差し替える）
function matchBp(prefix: NonNullable<ReturnType<typeof readPrefix>>, duration: "turn" | "battle"): EffectAction | null {
    const t = prefix.target
    if (!t) return null
    if (t.ref !== undefined) return null
    const m = prefix.rest.replace(/^、/, "").match(/^BP\+(\d+)する。$/)
    if (!m) return null
    const amount = Number(m[1])
    const bp = prefix.amount?.countCounter ? { type: "bp" as const, amount, amountCounter: prefix.amount.countCounter } : { type: "bp" as const, amount }
    const action: EffectAction = { type: "timedEffect", content: [bp], duration }
    if (t.target === "self") action.target = "self"
    else if (t.anySide) action.side = "both"
    else if (t.side) action.side = t.side
    if (t.all) action.all = true
    if (t.filter) action.filter = t.filter
    return action
}

const RULES: VerbRule[] = [
    {
        id: "verb.bp",
        source:
            "TIMED_EFFECTS §4（期間つき効果）。BP 付与は手書きデータの timedEffect content {type:\"bp\"}。欄の形は開発用の弾の「1節だけのエントリ」24件の手書き（count 無し・anySide→side:\"both\"・target:\"self\"）",
        example: { cardId: "BS01-133", text: "このターンの間、スピリット1体をBP+2000する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if ("kind" in prefix.duration) return null // 期間の語が無ければ lower が見出しで決める
            const action = matchBp(prefix, prefix.duration.duration)
            return action ? { action } : null
        },
    },
]

const EXTENDED_BP_RULES: VerbRule[] = [
    {
        id: "verb.bpMinus",
        source: "BS19 以降の「このターンの間、相手のスピリット(N体/すべて)をBP-Nする。」（BS19-049・BS19-109・BS19-X05・BS39-X05）の手書きが bpMinus",
        example: { cardId: "BS19-049", text: "このターンの間、相手のスピリット1体をBP-2000する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if ("kind" in prefix.duration || prefix.duration.duration !== "turn") return null
            const t = prefix.target
            if (!t || t.ref !== undefined || t.target !== undefined || t.side !== undefined || t.anySide) return null
            const m = prefix.rest.replace(/^、/, "").match(/^BP-(\d+)する。$/)
            if (!m) return null
            const action: Extract<EffectAction, { type: "bpMinus" }> = { type: "bpMinus", amount: Number(m[1]) }
            if (t.all) {
                if (prefix.amount?.countCounter) return null // 動的な全体BP-は lendSelfThisTurn + aura で書く（BS35-X05）
                action.all = true
            } else {
                if (t.count === undefined) return null
                action.count = t.count
            }
            if (t.filter) action.filter = t.filter
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
]

export const BP_RULES: VerbRule[] = RULES

export const parseBp = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = [...RULES, ...EXTENDED_BP_RULES].map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}

// 期間を外から渡す入口（lower が使う）。見出しが『このスピリットのアタック時』などバトル中の
// 見出しのとき、期間の語が本文に書かれていない BP 付与はバトルが終わるまで（TIMED_EFFECTS §4。
// 2026-10-01・2026-10-02 ユーザー確認。#489 の間違いの元）。期間の語が節に書かれている場合は
// この入口を使わない（既存の verb.bp 規則が読む）
export const parseBpWithExternalDuration = (clause: string, ctx: ParseContext, duration: "turn" | "battle"): Parsed<EffectAction> | null => {
    const prefix = readPrefix(clause, ctx)
    if (!prefix) return null
    if (!("kind" in prefix.duration)) return null
    const action = matchBp(prefix, duration)
    if (!action) return null
    return { value: action, rest: "", consumed: clause.length, rule: "verb.bp.battleByHeading" }
}
