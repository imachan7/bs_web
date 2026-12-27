// カード1枚から導く表示用の値
import type { CardData, BraveCondition, BraveConditionTerm } from "../../../../server/src/type"
import { COLOR_LABELS } from "../../../../data/constants"
import { KEYWORD_REGISTRY } from "../../../../shared/keywords"
import { lang, tr, trText } from "../../../../shared/i18n"

export type NoteStatus = "unimplemented" | "partial" | "simplified"
export const NOTE_LABELS: Record<NoteStatus, string> = { unimplemented: "未実装", partial: "一部未実装", simplified: "簡略化" }

export type EraMark = "out" | "banned" | "limit1" | "limit2" | "limit20"
export const ERA_MARK_LABELS: Record<EraMark, string> = { out: "時代外", banned: "禁止", limit1: "制限1", limit2: "制限2", limit20: "制限20" }

// スピリット状態の最高レベルBP（ネクサス・マジックは null）。ブレイヴもスピリット状態のBPを表示する
export function maxBp(card: CardData): number | null {
    if ((card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") || card.levels.length === 0) return null
    return Math.max(...card.levels.map((lv) => lv.bp))
}

// 合体条件1件分の表示文言。軸を落とすと「コスト3以下」等がメタ行から消えるので全軸を出す（#1717）
function braveConditionTermText(term: BraveConditionTerm): string {
    const parts: string[] = []
    if (term.kind !== undefined) {
        const kinds = Array.isArray(term.kind) ? term.kind : [term.kind]
        parts.push(kinds.map((k) => trText(k === "ultimate" ? "アルティメット" : "スピリット")).join("/"))
    }
    if (term.family !== undefined) parts.push(tr`系統：「${trText(term.family)}」`)
    if (term.familyAll !== undefined) parts.push(term.familyAll.map((f) => tr`系統：「${trText(f)}」`).join("＆"))
    if (term.minCost !== undefined) parts.push(tr`コスト${term.minCost}以上`)
    if (term.maxCost !== undefined) parts.push(tr`コスト${term.maxCost}以下`)
    if (term.minSymbols !== undefined) parts.push(tr`シンボル${term.minSymbols}つ以上`)
    if (term.symbolColor !== undefined) parts.push(tr`${trText(COLOR_LABELS[term.symbolColor])}のシンボルを持つ`)
    if (term.color !== undefined) parts.push(trText(COLOR_LABELS[term.color]))
    if (term.cardName !== undefined) parts.push(tr`「${term.cardName}」`)
    if (term.vanilla) parts.push(tr`効果の記述を持たないスピリット`)
    if (term.keyword !== undefined) parts.push(tr`【${trText(KEYWORD_REGISTRY[term.keyword].label)}】を持つ`)
    return parts.join(lang() === "en" ? ", " : "・")
}

// 合体条件の表示文言（例: "系統：「神星」" "コスト3以上" "「○○」" "効果の記述を持たないスピリット"）
export function braveConditionText(condition: BraveCondition): string {
    const terms = Array.isArray(condition) ? condition : [condition]
    return terms.map(braveConditionTermText).filter((t) => t !== "").join(" / ")
}

// 異魔神ブレイヴの左右の合体条件（braveSlots）。左右が同じなら1回だけ書く
export function braveSlotsText(slots: NonNullable<CardData["braveSlots"]>): string {
    const left = braveConditionText(slots.left)
    const right = braveConditionText(slots.right)
    return left === right ? tr`左右とも${left}` : tr`左 ${left} / 右 ${right}`
}

// 合体時に加算されるBP（braveLevels の最高値。cores は常に0なので levels は1件想定）
export function braveBpGain(card: CardData): number | null {
    if (card.type !== "brave" || !card.braveLevels || card.braveLevels.length === 0) return null
    return Math.max(...card.braveLevels.map((lv) => lv.bp))
}
