// 表示の言葉の切り替え（docs/design/LOCALIZATION.md）。訳すのは画面に出すときだけで、判定・選択の答え・保存には使わない。
// 原文の日本語をそのまま鍵にする：tr`あと${n}枚` の鍵は「あと{0}枚」。訳が無ければ日本語を出す

export type Lang = "ja" | "en"
export interface LangData {
    ui: Record<string, string>
    cards: Record<string, { name: string; effect: string }> // effect が "" なら英文が無い（日本語を出す）
    messages: Record<string, string> // サーバーが作る文の型 → 英語
}

let current: Lang = "ja"
let data: LangData | null = null

export function setLang(lang: Lang, loaded: LangData | null): void {
    current = loaded === null ? "ja" : lang
    data = current === "ja" ? null : loaded
    patterns = null
    namesInEnglish = new Map()
    translated.clear()
}

export const lang = (): Lang => current

export const messageKey = (strings: readonly string[]): string => strings.reduce((key, s, i) => `${key}{${i - 1}}${s}`)

export function tr(strings: TemplateStringsArray, ...values: (string | number)[]): string {
    const fill = data?.ui[messageKey(strings)]
    if (fill === undefined) return strings.reduce((out, s, i) => out + String(values[i - 1]) + s)
    return fill.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)]))
}

// 表に入っている文字（色の名前など）を引く。検査は集められないので、表の側を MESSAGE_TABLES（scripts/i18n-check.ts）に載せる
export const trText = (text: string): string => data?.ui[text] ?? text

export const cardName = (card: { cardId: string; name: string; deckName?: string }): string => data?.cards[card.cardId]?.name ?? card.deckName ?? card.name

export function cardText(card: { cardId: string; effect: string }): string {
    return data?.cards[card.cardId]?.effect || card.effect
}

// ── サーバーが作った文（ログ・案内・断る理由） ──
// サーバーは日本語の文だけを送り、型の番号を持たない。画面に出すときに、コードから集めた型と照らして訳す。
// 表示だけに使う（訳した文で判断しない）。型に合わない文は日本語のまま出る

const JAPANESE = /[ぁ-んァ-ヶ一-龠]/

interface MessagePattern {
    fill: string
    regex: RegExp
    probe: string // 型の中で一番長い、値でない部分。これを含まない文は照らすまでもない
    weight: number // 値でない部分の長さ。いくつも合うときは、一番長い（細かい）型を取る
}

let patterns: MessagePattern[] | null = null
let namesInEnglish = new Map<string, string>()
const translated = new Map<string, string>()

// 英語名はカード番号で持っているので、文の中の日本語名から引けるようにする。カードの一覧を読んだあとに呼ぶ
export function registerCardNames(cards: readonly { cardId: string; name: string }[]): void {
    if (data === null) return
    namesInEnglish = new Map(cards.flatMap((c) => (data!.cards[c.cardId] ? [[c.name, data!.cards[c.cardId]!.name] as const] : [])))
    translated.clear()
    nameRegex = null
}

function compile(template: string, fill: string): MessagePattern {
    const literals = template.split(/\{\d+\}/)
    const escaped = literals.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    return {
        fill,
        regex: new RegExp(`^${escaped.join("([\\s\\S]*?)")}$`),
        probe: literals.reduce((a, b) => (b.length > a.length ? b : a), ""),
        weight: literals.join("").length,
    }
}

// 案内の欄は、カード名を見出しに出すので「カード名：」を外した残りを渡してくる。「{0}：〜」の型は、頭の無い文にも合うようにする
function withoutSource(template: string, fill: string): MessagePattern[] {
    if (!template.startsWith("{0}：") || !fill.startsWith("{0}: ") || fill.indexOf("{0}", 1) !== -1) return []
    const p = compile(template.slice("{0}：".length), fill.slice("{0}: ".length))
    return [{ ...p, regex: new RegExp(p.regex.source.replace("^", "^()")) }] // 番号をずらさないため、{0} の所を空にする
}

// カード名は「・」や「の」を含むので、型に合わせる前に印へ置き換え、最後に英語名へ戻す
let nameRegex: RegExp | null = null
const NAME_MARK = /\uE000(\d+)\uE001/g

export function trMessage(text: string): string {
    if (data === null || !JAPANESE.test(text)) return text
    const names: string[] = []
    nameRegex ??= new RegExp([...namesInEnglish.keys()].filter((n) => n.length >= 3).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "(?!)", "g")
    const marked = data.messages[text] !== undefined || data.ui[text] !== undefined ? text : text.replace(nameRegex, (n) => `\uE000${names.push(namesInEnglish.get(n)!) - 1}\uE001`)
    const result = trPart(marked, 0)
    // 1か所も訳せなかった文は、記号も名前もそのまま日本語で出す
    return result === marked && names.length === 0 ? text : westernPunctuation(result).replace(NAME_MARK, (_, i: string) => names[Number(i)]!)
}

function trPart(text: string, depth: number): string {
    if (data === null || !JAPANESE.test(text)) return text
    const known = translated.get(text)
    if (known !== undefined) return known
    const whole = namesInEnglish.get(text) ?? data.messages[text] ?? data.ui[text]
    if (whole !== undefined) return whole
    patterns ??= Object.entries(data.messages)
        .filter(([k]) => /\{\d+\}/.test(k))
        .flatMap(([k, v]) => [compile(k, v), ...withoutSource(k, v)])
        .sort((a, b) => b.weight - a.weight)
    const result = depth > 4 ? text : byPattern(text, depth, patterns.filter((p) => p.weight >= 4)) ?? bySegments(text, depth) ?? byPattern(text, depth, patterns.filter((p) => p.weight < 4)) ?? byList(text, depth) ?? text
    if (translated.size > 5000) translated.clear()
    translated.set(text, result)
    return result
}

const untranslated = (parts: readonly string[]): number => parts.filter((x) => JAPANESE.test(x)).length

function byPattern(text: string, depth: number, candidates: readonly MessagePattern[]): string | null {
    for (const p of candidates) {
        if (!text.includes(p.probe)) continue
        const m = p.regex.exec(text)
        if (m === null) continue
        const parts = m.slice(1).map((part) => trPart(part, depth + 1))
        // 「{0}の{1}」のような短い型は、知らない文にも合ってしまう。中身がほとんど訳せないときは、語順だけ崩れるので使わない（プレイヤー名の1つは日本語でよい）
        if (p.weight < 4 && untranslated(parts) > (parts.length > 1 ? 1 : 0)) continue
        return p.fill.replace(/\{(\d+)\}/g, (_, i: string) => parts[Number(i)]!)
    }
    return null
}

// 「〜：〜」「〜（〜）」は、文を後から継ぎ足して作られるので、切って別々に訳す。片方も訳せなければ切らない
function bySegments(text: string, depth: number): string | null {
    const m = /^([\s\S]+?)：([\s\S]+)$/.exec(text) ?? /^([\s\S]+)（([^（）]+)）$/.exec(text)
    if (m === null) return null
    const parts = [trPart(m[1]!, depth + 1), trPart(m[2]!, depth + 1)]
    if (untranslated(parts) === 2) return null
    return text.endsWith("）") && !text.startsWith(`${m[1]}：`) ? `${parts[0]} (${parts[1]})` : `${parts[0]}: ${parts[1]}`
}

// 「A・B」「A、B」のように並べた名前は、1つずつ引く
function byList(text: string, depth: number): string | null {
    const sep = ["、", "・", "/", " "].find((c) => text.includes(c))
    if (sep === undefined) return null
    return text.split(sep).map((part) => trPart(part, depth + 1)).join(sep)
}

// 訳した文に残る日本語の記号を、英語の形にそろえる
const PUNCTUATION: [RegExp, string][] = [[/「([^「」]*)」/g, '"$1"'], [/『([^『』]*)』/g, '"$1"'], [/（/g, " ("], [/）/g, ")"], [/：\s*/g, ": "], [/[、・]/g, ", "], [/。/g, ". "], [/ {2,}/g, " "], [/\s+$/, ""]]
const westernPunctuation = (text: string): string => PUNCTUATION.reduce((out, [from, to]) => out.replace(from, to), text)
