// 画面の文言の訳を照らす（docs/design/LOCALIZATION.md §3）。
// 落とすもの：{0} の過不足・使われていない訳。訳の無いものは数と一覧を出すだけ（画面では日本語が出る）。
//   npm run i18n:check          … 照合
//   npm run i18n:check -- --list … 訳の無い文を {"原文": ""} の形で全部出す（訳す人に渡す）
import * as fs from "node:fs"
import * as path from "node:path"
import { CARD_TYPE_LABELS, PHASE_LABELS, SYMBOL_LABELS } from "../data/constants"
import { ERA_MARK_LABELS, NOTE_LABELS } from "../public/src/deck/logic/cardInfo"
import { FAMILY_GROUPS } from "../public/src/deck/logic/families"
import { SERIES_LABELS, SERIES_ROWS } from "../public/src/deck/logic/series"
import { THEME_LABELS } from "../public/src/deck/logic/theme"
import { BAN_STATUS_TEXT } from "../public/src/ui/banTimeline"
import { PC_THEME_LABELS } from "../public/src/ui/pcThemeSwitcher"
import { AFTER_ERA_LABEL, ERAS, OTHER_ERA_LABEL } from "../shared/deckEra"
import { FIXED_CHOICES } from "../shared/fixedChoices"
import { collectMessages } from "./i18n-messages"
import { KEYWORD_REGISTRY } from "../shared/keywords"

const ROOT = path.resolve(__dirname, "..")
// 画面で trText に渡す表。中身はどれも訳が要る
const EXTRA_TEXT_KEYWORDS = ["バースト", "Uトリガー", "Sバースト", "クリティカルヒット", "ダブルヒット"]
const EXTRA_REGULATION_TEXTS = ["禁止・制限の指定が不正です"]
// lobby.ts は main.ts（ブラウザ専用）を読むので、お知らせのカテゴリ名だけここに並べる
const CHANGELOG_CATEGORIES = ["バグ修正", "UI改善", "機能追加", "お知らせ", "更新"]
// vfx/common.ts も renderer.ts（ブラウザ専用）を読むので、カットインの称号だけここに並べる
const VFX_CALLSIGNS = [
    "超星覚醒", "滅神降臨", "超星覇龍", "幻龍神降臨", "紅白聖皇", "覇王龍臨", "龍皇降臨",
    "光龍騎神", "太陽星龍", "星龍極臨", "聖剣輝臨", "覇王開眼", "滅龍帝臨", "終焉騎神",
    "月光覚醒", "機神降臨", "魔界七将", "甲獣咆哮", "疾風天帝", "天界降臨", "巨兵起動",
    "闘神降臨", "覇王降臨", "紅蓮降臨", "冥府顕現", "疾風飛来", "白銀起動", "聖域降臨",
    "蒼海顕現", "切り札降臨",
]
const KEYWORD_VFX_CAPTIONS = Object.values(KEYWORD_REGISTRY).flatMap((e) => ("vfx" in e && e.vfx ? [e.vfx.caption] : []))
const ERA_HEADINGS = [...ERAS.map((e) => e.heading), AFTER_ERA_LABEL, OTHER_ERA_LABEL, "真・転醒編"]
const MESSAGE_TABLES: Record<string, string>[] = [
    Object.fromEntries(FIXED_CHOICES.map((c) => [c, c])),
    SYMBOL_LABELS,
    CARD_TYPE_LABELS,
    { grandwalker: "創界神ネクサス" },
    THEME_LABELS,
    PHASE_LABELS,
    NOTE_LABELS,
    ERA_MARK_LABELS,
    Object.fromEntries(FAMILY_GROUPS),
    SERIES_LABELS,
    Object.fromEntries(SERIES_ROWS.map((r) => [r, r])),
    Object.fromEntries(ERA_HEADINGS.map((h) => [h, h])),
    Object.fromEntries(Object.values(KEYWORD_REGISTRY).map((e) => [e.label, e.label])),
    Object.fromEntries(KEYWORD_VFX_CAPTIONS.map((c) => [c, c])),
    Object.fromEntries(VFX_CALLSIGNS.map((c) => [c, c])),
    Object.fromEntries(EXTRA_TEXT_KEYWORDS.map((k) => [k, k])),
    Object.fromEntries(EXTRA_REGULATION_TEXTS.map((t) => [t, t])),
    BAN_STATUS_TEXT,
    Object.fromEntries(CHANGELOG_CATEGORIES.map((c) => [c, c])),
    PC_THEME_LABELS,
]
const CSS_TEXTS = 11
const files = (dir: string): string[] =>
    fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(ts|svelte)$/.test(e.name) ? [`${dir}/${e.name}`] : []))

// tr`…` の中を読み、${…} を {0} {1} に置き換えた鍵にする。${…} の中の入れ子のテンプレートは飛ばす
export function keysIn(source: string): string[] {
    const keys: string[] = []
    for (const m of source.matchAll(/(?<![\w$.])tr`/g)) {
        let i = m.index + m[0].length
        let key = ""
        let n = 0
        for (; source[i] !== "`"; i++) {
            if (i >= source.length) throw new Error(`tr\` が閉じていない: ${key.slice(0, 40)}`)
            if (source[i] === "\\") {
                i++
                key += source[i] === "n" ? "\n" : source[i]
            } else if (source.startsWith("${", i)) {
                i = skipExpression(source, i + 2)
                key += `{${n++}}`
            } else key += source[i]
        }
        keys.push(key)
    }
    return keys
}

function skipExpression(source: string, start: number): number {
    for (let i = start, depth = 0; i < source.length; i++) {
        const c = source[i]
        if (c === "`") {
            for (i++; source[i] !== "`"; i++) {
                if (source[i] === "\\") i++
                else if (source.startsWith("${", i)) i = skipExpression(source, i + 2)
            }
        } else if (c === '"' || c === "'") {
            for (i++; source[i] !== c; i++) if (source[i] === "\\") i++
        } else if (c === "{") depth++
        else if (c === "}" && depth-- === 0) return i
    }
    throw new Error("${ が閉じていない")
}

const holes = (s: string): string => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join()

export function compare(keys: Iterable<string>, ui: Record<string, string>): { missing: string[]; unused: string[]; holes: string[] } {
    const used = new Set(keys)
    return {
        missing: [...used].filter((k) => ui[k] === undefined),
        unused: Object.keys(ui).filter((k) => !used.has(k)),
        holes: Object.entries(ui).filter(([k, v]) => holes(k) !== holes(v)).map(([k, v]) => `${k} → ${v}`),
    }
}

if (process.argv[1]?.endsWith("i18n-check.ts")) {
    const keys = [...files("public/src"), ...files("shared")].flatMap((f) => keysIn(fs.readFileSync(path.join(ROOT, f), "utf-8").replace(/^\s*\/\/.*$/gm, "")))
    keys.push(...MESSAGE_TABLES.flatMap((t) => Object.values(t)))
    for (const name of ["index.html", "deck.html", "bugreport.html"]) {
        for (const m of fs.readFileSync(path.join(ROOT, "public", name), "utf-8").matchAll(/\bdata-t(?=[\s>])[^>]*>([^<]*)</g)) keys.push(m[1]!.trim())
    }
    const ui = JSON.parse(fs.readFileSync(path.join(ROOT, "data/i18n/en/ui.json"), "utf-8")) as Record<string, string>
    const serverMessages = JSON.parse(fs.readFileSync(path.join(ROOT, "data/i18n/en/messages.json"), "utf-8")) as Record<string, string>
    const plain = (text: string): string => text.toLowerCase().replaceAll("-", " ")
    const r = compare(keys, ui)
    const messages = compare(collectMessages(), serverMessages)
    if (process.argv.includes("--messages")) console.log(JSON.stringify(Object.fromEntries(messages.missing.map((k) => [k, ""])), null, 2))
    else if (process.argv.includes("--list")) console.log(JSON.stringify(Object.fromEntries(r.missing.map((k) => [k, ""])), null, 2))
    else {
        console.log(`画面の文言 ${new Set(keys).size} 件（訳の無いもの ${r.missing.length} 件）`)
        // サーバーの文は、カードを足すたびに増える。訳が無くても日本語で出るので、数だけ出す。使われなくなった訳も落とさない（文を直すたびに CI が止まるため）
        console.log(`サーバーの文 訳の無いもの ${messages.missing.length} 件・使われていない訳 ${messages.unused.length} 件`)
        // 【転召】などの言い方は ui.json の表で決まっている（カードの英文で検算済み）。文の中で別の言い方をしていたら落とす（12-25、訳した76か所で推測の言い方になっていた）
        const keywordClash = Object.entries(serverMessages).filter(([k, v]) => [...k.matchAll(/【([^】{}：:]+)[】：:]/g)].some(([, word]) => ui[word!] !== undefined && !plain(v).includes(plain(ui[word!]!))))
        for (const [k, v] of keywordClash) console.log(`❌ キーワードの訳が ui.json と違う: ${k} → ${v}`)
        for (const k of messages.holes) console.log(`❌ {0} の過不足（サーバーの文）: ${k}`)
        for (const k of r.unused) console.log(`❌ 使われていない訳: ${k}`)
        for (const k of r.holes) console.log(`❌ {0} の過不足: ${k}`)
        // CSS の content に直に書いた日本語は tr を通らないので、lang-en.css の差し替えと数を照らす（中身を見る は2つのテーマで同じ差し替え）
        const cssDir = path.join(ROOT, "public/css")
        const japanese = new Set(fs.readdirSync(cssDir).flatMap((f) => [...fs.readFileSync(path.join(cssDir, f), "utf-8").matchAll(/content:([^;]*[ぁ-んァ-ヶ一-龠][^;]*);/g)].map((m) => m[1]!.trim())))
        const replaced = [...fs.readFileSync(path.join(cssDir, "lang-en.css"), "utf-8").matchAll(/content:/g)].length
        if (japanese.size !== CSS_TEXTS) console.log(`❌ CSS の content の日本語が ${CSS_TEXTS} → ${japanese.size} 種に変わった。public/css/lang-en.css も直してから CSS_TEXTS を合わせる`)
        console.log(`CSS の文字 ${japanese.size} 種・差し替え ${replaced} 件`)
        if (r.unused.length + r.holes.length + messages.holes.length + keywordClash.length > 0 || japanese.size !== CSS_TEXTS) process.exit(1)
    }
}
