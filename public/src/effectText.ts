// 効果文の表示用の補足。カードデータ（印刷どおりの文面）は書き換えず、画面に出すときだけ補う

import type { Color } from "../../server/src/type"
import { COLOR_LABELS, SYMBOL_LABELS } from "../../data/constants"
import { cardText, lang, trText } from "../../shared/i18n"
import { SYMBOL_IMG } from "./ui/deckVisuals"

// 節の切り出しはサーバー側の通知（見出しの特定）とも共有するため shared に置き、ここから出す
export { effectSections, isEffectBadgeOnlyLine } from "../../shared/rules/effectSections"

// 効果文の一部の節だけを切り出す箇所用：英語では節の数が合わず別の節が出るため全文を出す
export function displayEffectSection(card: { cardId: string; effect: string }, slice: (jaEffect: string) => string): string {
    return lang() === "en" ? cardText(card) : slice(card.effect)
}

export type EffectBadgeKind =
    | "keyword"
    | "seal"
    | "brave"
    | "burst"
    | "sburst"
    | "utrigger"
    | "condition"
    | "accel"
    | "kourin" // 赤いギザギザの札
    | "kourin-cond" // 《煌臨：条件》の条件（黒い帯に黄色の文字。札の右に続く）
    | "oracle" // 《神託》《解封》：緑の渦の札（印刷が同じ。BS44-X07・BS54-061 ほか10枚で確認）
    | "oracle-cond" // 《神託》〔条件〕の条件（黒地に緑の線の帯に黄色の文字。札の右に続く）
    | "rebirth" // 《転醒》《零転醒》《六天転醒》：まん中で青と赤に分かれた札を、橙と水色の輪で囲む
    | "rebirth-cond" // 《転醒：条件》の条件（赤から青への帯に白い文字。注釈の「(転醒は同時に使えない)」も同じ帯に入る）
    | "change" // 【チェンジ】の札
    | "change-cost" // 【チェンジ：コスト4[赤]…】のコストと軽減シンボル（黒から赤への帯。札の右に続く）

export type EffectSegment =
    | { text: string; note?: undefined; badge?: undefined; symbols?: undefined }
    | { text: string; note: true; badge?: undefined; symbols?: undefined }
    | { text: string; badge: Exclude<EffectBadgeKind, "change-cost">; note?: undefined; symbols?: undefined }
    | { text: string; badge: "change-cost"; symbols: (Color | "god")[]; note?: undefined } // 帯の中にシンボルの絵も入る
    | { text: string; symbols: (Color | "god")[]; note?: undefined; badge?: undefined } // 軽減シンボルの絵。text は元の「(黄1青1)」「(赤2神1)」

const BURST_HEAD = /^【S?バースト/
const NEXT_BLOCK = /^(Lv[1-5]|フラッシュ|メイン|【)/
const SUMMON_OR_DEPLOY = /(召喚|配置)する/g
// 《煌臨》《神託》《転醒》《封印》系は《》で書かれる。《赤シンボル》などほかの《》は札にしない
const KEYWORD_BADGE = /【([^】]+)】|《(煌臨)(?:[：:]([^》]+))?》|《([^》]*封印[^》]*)》|《(神託|解封)》((?:〔[^〕]*〕)+)?|《((?:零|六天)?転醒)(?:[：:]([^》]+))?》(\(転醒は同時に使えない\))?/g
const BRAVE_BADGE = /^(?:左|右)?合体[時中](?:\/(?:左|右)?合体[時中])*$/
const UTRIGGER_BADGE = /^[WX]?Uトリガー$/

// 英語の効果文の札（docs/design/LOCALIZATION.md §5）。長い言葉を先に見る
const ENGLISH_BADGES: [string, Exclude<EffectBadgeKind, "change-cost">][] = [
    ["Soul Burst", "sburst"], ["Burst", "burst"], ["When Braved", "brave"], ["While Braved", "brave"], ["Ultimate Trigger", "utrigger"], ["Double Ultimate Trigger", "utrigger"], ["Triple Ultimate Trigger", "utrigger"], ["Cross Ultimate Trigger", "utrigger"], ["Octa Ultimate Trigger", "utrigger"],
    ["Summon Condition", "condition"], ["Accel", "accel"], ["Change", "change"], ["Advent", "kourin"], ["Core Charge", "oracle"], ["Seal", "seal"], ["During Seal", "seal"],
]

// 【…】の中の文字だけで札の種類を決める（実物カードの印刷に対応）
export function effectBadgeKind(text: string): Exclude<EffectBadgeKind, "change-cost"> {
    const head = text.split(/[：:]/)[0]!
    const en = ENGLISH_BADGES.find(([word]) => text.startsWith(word))
    if (en) return en[1]
    if (head.includes("封印")) return "seal"
    if (BRAVE_BADGE.test(text)) return "brave"
    if (text.startsWith("Sバースト")) return "sburst"
    if (text.startsWith("バースト") && !text.startsWith("バースト転召")) return "burst"
    if (UTRIGGER_BADGE.test(text)) return "utrigger"
    if (text.startsWith("召喚条件")) return "condition"
    if (text.startsWith("アクセル")) return "accel"
    if (text.startsWith("チェンジ")) return "change"
    return "keyword"
}

const ACCEL_COST = /^アクセル[：:](コスト\d+)(\(.*\))$/

// 【アクセル：コスト3(黄1青1)】／(赤2神1)／(2) の軽減。数だけの (2) はそのカードの色で数える。(0) は色によらず軽減なし。色が決まらないものは undefined
function accelReduction(paren: string, cardColors: readonly Color[] | undefined): (Color | "god")[] | undefined {
    const inner = paren.slice(1, -1)
    if (/^\d+$/.test(inner)) return Number(inner) === 0 ? [] : cardColors?.length === 1 ? Array<Color>(Number(inner)).fill(cardColors[0]!) : undefined
    const out: (Color | "god")[] = []
    const rest = inner.replace(/([赤紫緑白黄青神])(\d+)/g, (_, label: string, n: string) => {
        const mark: Color | "god" = label === "神"
            ? "god"
            : (Object.keys(COLOR_LABELS) as Color[]).find((c) => COLOR_LABELS[c] === label)!
        out.push(...Array<Color | "god">(Number(n)).fill(mark))
        return ""
    })
    return rest === "" ? out : undefined
}

const CHANGE_COST = /^チェンジ[：:](コスト\d+)\(?((?:\[[赤紫緑白黄青]\])+)(?:[赤紫緑白黄青]\d+)*\)?$/

// [赤][白] の並びを色にする
function bracketColors(text: string): Color[] {
    return [...text.matchAll(/\[(.)\]/g)].map((m) => (Object.keys(COLOR_LABELS) as Color[]).find((c) => COLOR_LABELS[c] === m[1])!)
}

function splitKeywords(text: string, cardColors?: readonly Color[]): EffectSegment[] {
    const out: EffectSegment[] = []
    let last = 0
    for (const m of text.matchAll(KEYWORD_BADGE)) {
        if (m.index > last) out.push({ text: text.slice(last, m.index) })
        if (m[2] !== undefined) {
            out.push({ text: m[2], badge: "kourin" })
            if (m[3] !== undefined) out.push({ text: m[3], badge: "kourin-cond" })
            last = m.index + m[0].length
            continue
        }
        if (m[5] !== undefined) {
            out.push({ text: m[5], badge: "oracle" })
            if (m[6] !== undefined) out.push({ text: m[6], badge: "oracle-cond" })
            last = m.index + m[0].length
            continue
        }
        if (m[7] !== undefined) {
            out.push({ text: m[7], badge: "rebirth" })
            if (m[8] !== undefined) out.push({ text: m[8] + (m[9] ?? ""), badge: "rebirth-cond" })
            last = m.index + m[0].length
            continue
        }
        const label = m[1] ?? m[4]!
        // アクセルは実物の印刷と同じく、札は「アクセル」だけにして、コストと軽減シンボルをその後ろに並べる
        const change = CHANGE_COST.exec(label)
        if (change) {
            out.push({ text: "チェンジ", badge: "change" }, { text: change[1]!, badge: "change-cost", symbols: bracketColors(change[2]!) })
            last = m.index + m[0].length
            continue
        }
        const accel = ACCEL_COST.exec(label)
        const symbols = accel ? accelReduction(accel[2]!, cardColors) : undefined
        if (accel && symbols) out.push({ text: "アクセル", badge: "accel" }, { text: accel[1]! }, { text: accel[2]!, symbols })
        else out.push({ text: label, badge: effectBadgeKind(label) })
        last = m.index + m[0].length
    }
    if (last < text.length) out.push({ text: text.slice(last) })
    return out
}

// 札・軽減シンボル・ただの文字を HTML に変える（innerHTML に入れるためエスケープ必須）。note は出す側が扱う
export function effectSegmentHtml(s: EffectSegment, escape: (s: string) => string): string {
    const symbols = s.symbols?.map((c) => `<img class="effect-sym" src="${SYMBOL_IMG[c]}" alt="${trText(SYMBOL_LABELS[c])}">`).join("")
    if (s.badge !== undefined) return `<span class="kwb kwb-${s.badge}">${escape(s.text)}${symbols ?? ""}</span>`
    if (symbols !== undefined) return symbols
    return escape(s.text)
}

// 文字列中の【…】を種別ごとの札 HTML に変える。cardColors は、その文が載っているカードの色
export function effectInlineHtml(text: string, escape: (s: string) => string, cardColors?: readonly Color[]): string {
    return splitKeywords(text, cardColors).map((s) => effectSegmentHtml(s, escape)).join("")
}

// バースト効果の「召喚する／配置する」は、「コストを支払わずに」と書かれていなくても無償
// （ブロックアイコン《1》までのカード。いま実装しているカードはすべて該当。docs/design/BURST.md。2026-09-28 ユーザー確認）
export function effectLineSegments(effect: string, cardColors?: readonly Color[]): EffectSegment[][] {
    let inBurst = false
    return effect.split("\n").map((line) => {
        if (BURST_HEAD.test(line)) {
            inBurst = true
            return splitKeywords(line, cardColors)
        }
        if (NEXT_BLOCK.test(line)) inBurst = false
        if (!inBurst || line.includes("コストを支払わずに")) return splitKeywords(line, cardColors)
        const out: EffectSegment[] = []
        let last = 0
        for (const m of line.matchAll(SUMMON_OR_DEPLOY)) {
            out.push(...splitKeywords(line.slice(last, m.index), cardColors), { text: "コストを支払わずに", note: true })
            last = m.index
        }
        out.push(...splitKeywords(line.slice(last), cardColors))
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
