// 効果文の表示用の補足。カードデータ（印刷どおりの文面）は書き換えず、画面に出すときだけ補う

// 節の切り出しはサーバー側の通知（見出しの特定）とも共有するため shared に置き、ここから出す
export { effectSections, isEffectBadgeOnlyLine } from "../../shared/rules/effectSections"

export type EffectBadgeKind =
    | "keyword"
    | "seal"
    | "brave"
    | "burst"
    | "sburst"
    | "utrigger"
    | "condition"
    | "accel"

export type EffectSegment =
    | { text: string; note?: undefined; badge?: undefined }
    | { text: string; note: true; badge?: undefined }
    | { text: string; badge: EffectBadgeKind; note?: undefined }

const BURST_HEAD = /^【S?バースト/
const NEXT_BLOCK = /^(Lv[1-5]|フラッシュ|メイン|【)/
const SUMMON_OR_DEPLOY = /(召喚|配置)する/g
const KEYWORD_BADGE = /【([^】]+)】/g
const BRAVE_BADGE = /^(?:左|右)?合体[時中](?:\/(?:左|右)?合体[時中])*$/
const UTRIGGER_BADGE = /^[WX]?Uトリガー$/

// 【…】の中の文字だけで札の種類を決める（実物カードの印刷に対応）
export function effectBadgeKind(text: string): EffectBadgeKind {
    const head = text.split(/[：:]/)[0]!
    if (head.includes("封印")) return "seal"
    if (BRAVE_BADGE.test(text)) return "brave"
    if (text.startsWith("Sバースト")) return "sburst"
    if (text.startsWith("バースト") && !text.startsWith("バースト転召")) return "burst"
    if (UTRIGGER_BADGE.test(text)) return "utrigger"
    if (text.startsWith("召喚条件")) return "condition"
    if (text.startsWith("アクセル")) return "accel"
    return "keyword"
}

function splitKeywords(text: string): EffectSegment[] {
    const out: EffectSegment[] = []
    let last = 0
    for (const m of text.matchAll(KEYWORD_BADGE)) {
        if (m.index > last) out.push({ text: text.slice(last, m.index) })
        const label = m[1]!
        out.push({ text: label, badge: effectBadgeKind(label) })
        last = m.index + m[0].length
    }
    if (last < text.length) out.push({ text: text.slice(last) })
    return out
}

// 文字列中の【…】を種別ごとの札 HTML に変える（innerHTML に入れるためエスケープ必須）
export function effectInlineHtml(text: string, escape: (s: string) => string): string {
    return splitKeywords(text)
        .map((s) => (s.badge !== undefined ? `<span class="kwb kwb-${s.badge}">${escape(s.text)}</span>` : escape(s.text)))
        .join("")
}

// バースト効果の「召喚する／配置する」は、「コストを支払わずに」と書かれていなくても無償
// （ブロックアイコン《1》までのカード。いま実装しているカードはすべて該当。docs/design/BURST.md。2026-09-28 ユーザー確認）
export function effectLineSegments(effect: string): EffectSegment[][] {
    let inBurst = false
    return effect.split("\n").map((line) => {
        if (BURST_HEAD.test(line)) {
            inBurst = true
            return splitKeywords(line)
        }
        if (NEXT_BLOCK.test(line)) inBurst = false
        if (!inBurst || line.includes("コストを支払わずに")) return splitKeywords(line)
        const out: EffectSegment[] = []
        let last = 0
        for (const m of line.matchAll(SUMMON_OR_DEPLOY)) {
            out.push(...splitKeywords(line.slice(last, m.index)), { text: "コストを支払わずに", note: true })
            last = m.index
        }
        out.push(...splitKeywords(line.slice(last)))
        return out
    })
}

// 【バースト：条件】／【Sバースト：条件】の条件部分。見出しが無ければ空
export function burstConditionText(effect: string): string {
    const m = effect.match(/【S?バースト[：:]([^】]+)】/)
    return m ? m[1]!.trim() : ""
}

// バーストの効果文から、【バースト…】／【Sバースト…】の行と、その直後の本文（次の見出し行の手前まで）だけを取り出す。
// 見出しが無ければ効果文全体。本文にも「Lv1のスピリット」「【神速】/【暴風】を持つ」のような行があるので、
// 見出しは「Lv1･Lv2『」「Lv2：フラッシュ」「【合体時】Lv2」の形だけを見る
export function burstEffectSection(effect: string): string {
    const lines = effect.split("\n")
    const start = lines.findIndex((l) => BURST_HEAD.test(l))
    if (start === -1) return effect
    let end = start + 1
    while (end < lines.length && !/^(Lv\d(･Lv\d)*($|『|：|【)|【[^】]*】($|Lv|『)|『|メイン：|フラッシュ：)/.test(lines[end] ?? "")) end++
    return lines.slice(start, end).join("\n")
}
