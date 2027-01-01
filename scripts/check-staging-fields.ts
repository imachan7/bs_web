// staging（Wiki 取得の素データ）と実装データの、効果以外の項目の突き合わせ検査。
//
// **なぜ必要か**: 効果以外の項目（名前・コスト・Lv/BP・シンボル等）は
// scripts/fetch_wiki_cards.py が Wiki から取得して data/staging/*.json に出す。
// 実装データ側で手入力し直すとズレが入り込む（実例：SD03-011 鎧殻竜グラウン・ギラスは
// staging もカード画像もシンボル無しなのに、実装データだけ赤シンボルが入り、
// 合体するとシンボルが増えていた。#1346）。
// 効果の構造化（effects）だけが人手の作業で、それ以外は staging から機械的に入れる。
// その前提が崩れていないかをここで止める。
//
// 判定：staging に完全なエントリ（type 等を持つもの）が1つでもあり、
// そのどれか1つと検査項目がすべて一致すれば合格。
// 再録セット（bsc-pre/）の staging はレアリティ・制限表記が印刷時期で違うことがあるため、
// 「どれか1つと一致」で見る。どれとも一致しない場合は、最もズレの少ないエントリとの差分を出す。
// 意図的な例外は下の ALLOWLIST に理由付きでだけ入れる。例外が不要になったら検査が落とす。
//
// staging が無いカード（BS01〜BS04 等）は検査対象外。件数だけ出す。
// staging にだけあるカード（未実装の弾など）も対象外。
//
// 単体実行: npm run validate:staging
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { nexusBraveConditionOf } from "./nexusBraveCondition"

// 効果以外の項目。fetch_wiki_cards.py が出す項目＋staging 側にだけある任意項目
// （braveLevels 等は staging エントリに在るときだけ見る）
export const FIELDS = [
    "name",
    "type",
    "colors",
    "cost",
    "reduction",
    "family",
    "levels",
    "symbol",
    "flash",
    "rarity",
    "limited",
    "effect",
    "braveLevels",
    "braveCondition",
    "summonConditionText",
    "onlyUsableBy",
    "limitCount",
] as const

// 意図的な例外（cardId＋項目）。理由は「どちらが正しいか確認した根拠」を書く。
// ここに無いズレは、実装データか staging のどちらかが間違っているので落とす
const ALLOWLIST: { cardId: string; field: string; reason: string }[] = [
    {
        cardId: "CP14-01",
        field: "symbol",
        reason: "staging（631.json）は [] だがカード画像に極シンボルがあり、実装の [\"ultimate\"] が正しい",
    },
    {
        cardId: "BS01-138",
        field: "rarity",
        reason: "staging は BSC07 再録時の \"C,U\"、実装は初出の \"C\"",
    },
    {
        cardId: "BS02-097",
        field: "limited",
        reason: "staging は BSC09 再録時の制限表記 true、実装は現在の false",
    },
    {
        cardId: "BS04-096",
        field: "limited",
        reason: "staging は BSC10 再録時の制限表記 true、実装は現在の false",
    },
    {
        cardId: "BS17-065",
        field: "effect",
        reason: "staging は改行位置がずれていて、カード画像の文面は実装側と一致する",
    },
    {
        cardId: "BS26-X05",
        field: "effect",
        reason: "staging は旧文、実装側が現行の文面",
    },
    {
        cardId: "BS39-XX01",
        field: "effect",
        reason: "staging は取り込み時に「《煌臨：》」の語が落ちているため、公式表記「フラッシュ《煌臨：十冠＆コスト5以上》『お互いのアタックステップ』」に直した",
    },
    {
        cardId: "BS39-XX02",
        field: "effect",
        reason: "staging は取り込み時に「《煌臨：》」「【煌臨中】」の語が落ちているため、公式表記「フラッシュ《煌臨：光導＆コスト5以上》『お互いのアタックステップ』」「【煌臨中】Lv2･Lv3」に直した",
    },
]

export type Entry = { file: string; card: Record<string, unknown> }

export function stagingEntries(): Map<string, Entry[]> {
    const root = path.resolve(__dirname, "..", "data", "staging")
    const byId = new Map<string, Entry[]>()
    const walk = (dir: string) => {
        for (const name of fs.readdirSync(dir).sort()) {
            const p = path.join(dir, name)
            if (fs.statSync(p).isDirectory()) {
                walk(p)
                continue
            }
            if (!name.endsWith(".json")) continue
            const data = JSON.parse(fs.readFileSync(p, "utf-8")) as unknown
            const cards = Array.isArray(data) ? data : []
            for (const card of cards as Record<string, unknown>[]) {
                if (typeof card?.cardId !== "string") continue
                const rel = path.relative(path.resolve(__dirname, ".."), p)
                const list = byId.get(card.cardId) ?? []
                list.push({ file: rel, card })
                byId.set(card.cardId, list)
            }
        }
    }
    walk(root)
    return byId
}

// JSON のキー順はファイルごとに違う（levels の level/cores/bp の並び等）ので、
// キーを並べ替えてから比べる
function canonical(v: unknown): string {
    if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`
    if (v !== null && typeof v === "object") {
        const o = v as Record<string, unknown>
        return `{${Object.keys(o)
            .sort()
            .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
            .join(",")}}`
    }
    return JSON.stringify(v) ?? "undefined"
}
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)

function main() {
    const impl = new Map(loadAllCards().map((c) => [c.cardId, c as unknown as Record<string, unknown>]))
    const staging = stagingEntries()
    const allow = new Map(ALLOWLIST.map((a) => [`${a.cardId}:${a.field}`, a]))
    const usedAllow = new Set<string>()
    const errors: string[] = []
    let checked = 0
    let unchecked = 0
    let incompleteOnly = 0

    for (const [cardId, card] of impl) {
        const stagingId =
            card.face === "front"
                ? `${cardId}(A)`
                : card.face === "back" && typeof card.frontFace === "string"
                    ? `${card.frontFace}(B)`
                    : cardId
        const rawEntries = staging.get(stagingId) ?? staging.get(cardId) ?? []
        const entries = rawEntries.filter((e) => typeof e.card.type === "string")
        if (entries.length === 0) {
            if (rawEntries.length > 0) incompleteOnly++
            else unchecked++
            continue
        }
        checked++
        // エントリごとにズレた項目を数え、最も少ないものを代表にする
        let best: { entry: Entry; diffs: { field: string; staging: unknown; impl: unknown }[] } | undefined
        for (const entry of entries) {
            const diffs = FIELDS.filter((f) => f in entry.card && !same(entry.card[f], card[f])).map((f) => ({
                field: f,
                staging: entry.card[f],
                impl: card[f],
            }))
            if (best === undefined || diffs.length < best.diffs.length) best = { entry, diffs }
            if (diffs.length === 0) break
        }
        // 系統を名前で絞ると、どの創界神ネクサスにも合体できない（BS50-075。2026-12-30）
        const nexusText = best!.entry.card.nexusBraveConditionText
        const nexusBrave = typeof nexusText === "string" ? nexusBraveConditionOf(nexusText) : undefined
        if (!same(nexusBrave, card.nexusBraveCondition)) {
            errors.push(`${cardId} ${String(card.name)} の nexusBraveCondition が合体条件「${String(nexusText)}」と違う: ${JSON.stringify(nexusBrave)} のはずが ${JSON.stringify(card.nexusBraveCondition)}`)
        }
        for (const d of best!.diffs) {
            const key = `${cardId}:${d.field}`
            if (allow.has(key)) {
                usedAllow.add(key)
                continue
            }
            errors.push(
                `${cardId} ${String(card.name)} の ${d.field} が staging（${best!.entry.file}）と違う: ` +
                    `staging=${JSON.stringify(d.staging)} 実装=${JSON.stringify(d.impl)}`,
            )
        }
    }

    for (const a of ALLOWLIST) {
        if (!usedAllow.has(`${a.cardId}:${a.field}`)) {
            errors.push(
                `許可リストの ${a.cardId} の ${a.field} はもうズレていない。scripts/check-staging-fields.ts から消すこと（理由: ${a.reason}）`,
            )
        }
    }

    console.log(
        `staging 突き合わせ: 検査 ${checked}枚 / staging無しで対象外 ${unchecked}枚 / 不完全な staging のみ ${incompleteOnly}枚`,
    )
    if (errors.length > 0) {
        console.error(`❌ 効果以外の項目が staging とズレています（${errors.length}件）`)
        for (const e of errors) console.error(`  ${e}`)
        console.error("直し方: 実装データを staging に合わせるか、staging が間違っている根拠（カード画像等）を許可リストに理由付きで書く")
        process.exit(1)
    }
    console.log("✅ 効果以外の項目は staging と一致しています")
}

if (require.main === module) main()
