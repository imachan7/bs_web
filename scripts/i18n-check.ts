// 画面の文言の訳を照らす（docs/design/LOCALIZATION.md §3）。
// 落とすもの：{0} の過不足・使われていない訳。訳の無いものは数と一覧を出すだけ（画面では日本語が出る）。
//   npm run i18n:check          … 照合
//   npm run i18n:check -- --list … 訳の無い文を {"原文": ""} の形で全部出す（訳す人に渡す）
import * as fs from "node:fs"
import * as path from "node:path"
import { CARD_TYPE_LABELS, COLOR_LABELS } from "../data/constants"
import { ERA_MARK_LABELS, NOTE_LABELS } from "../public/src/deck/logic/cardInfo"
import { FAMILY_GROUPS } from "../public/src/deck/logic/families"
import { SERIES_LABELS, SERIES_ROWS } from "../public/src/deck/logic/series"
import { BAN_STATUS_TEXT } from "../public/src/ui/banTimeline"
import { PC_THEME_LABELS } from "../public/src/ui/pcThemeSwitcher"
import { AFTER_ERA_LABEL, ERAS, OTHER_ERA_LABEL } from "../shared/deckEra"
import { KEYWORD_REGISTRY } from "../shared/keywords"

const ROOT = path.resolve(__dirname, "..")
// 画面で trText に渡す表。中身はどれも訳が要る
const EXTRA_TEXT_KEYWORDS = ["バースト", "Uトリガー", "Sバースト", "クリティカルヒット", "ダブルヒット"]
const EXTRA_REGULATION_TEXTS = ["禁止・制限の指定が不正です"]
// lobby.ts は main.ts（ブラウザ専用）を読むので、お知らせのカテゴリ名だけここに並べる
const CHANGELOG_CATEGORIES = ["バグ修正", "UI改善", "機能追加", "お知らせ", "更新"]
const ERA_HEADINGS = [...ERAS.map((e) => e.heading), AFTER_ERA_LABEL, OTHER_ERA_LABEL, "真・転醒編"]
const MESSAGE_TABLES: Record<string, string>[] = [
    COLOR_LABELS,
    CARD_TYPE_LABELS,
    NOTE_LABELS,
    ERA_MARK_LABELS,
    Object.fromEntries(FAMILY_GROUPS),
    SERIES_LABELS,
    Object.fromEntries(SERIES_ROWS.map((r) => [r, r])),
    Object.fromEntries(ERA_HEADINGS.map((h) => [h, h])),
    Object.fromEntries(Object.values(KEYWORD_REGISTRY).map((e) => [e.label, e.label])),
    Object.fromEntries(EXTRA_TEXT_KEYWORDS.map((k) => [k, k])),
    Object.fromEntries(EXTRA_REGULATION_TEXTS.map((t) => [t, t])),
    BAN_STATUS_TEXT,
    Object.fromEntries(CHANGELOG_CATEGORIES.map((c) => [c, c])),
    PC_THEME_LABELS,
]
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
    const r = compare(keys, JSON.parse(fs.readFileSync(path.join(ROOT, "data/i18n/en/ui.json"), "utf-8")))
    if (process.argv.includes("--list")) console.log(JSON.stringify(Object.fromEntries(r.missing.map((k) => [k, ""])), null, 2))
    else {
        console.log(`画面の文言 ${new Set(keys).size} 件（訳の無いもの ${r.missing.length} 件）`)
        for (const k of r.unused) console.log(`❌ 使われていない訳: ${k}`)
        for (const k of r.holes) console.log(`❌ {0} の過不足: ${k}`)
        if (r.unused.length + r.holes.length > 0) process.exit(1)
    }
}
