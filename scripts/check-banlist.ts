// 禁止・制限データ（data/banlist/rev<NN>.json）の検査（#1292。設計は docs/design/BANLIST_ERA.md）。
//
// 指定はカード名なので、表記ゆれがあると黙って取りこぼす（禁止のはずが効かない）。
// 全カード名が data/cards のどれかに当たること、時代→改定の対応にある6回分が揃うこと、
// 同じ名前が複数区分に重ならないことをここで落とす。
// 制限＜2＞・禁止ペアは使う6回分とも0件で欄を持たない決まりなので、知らない欄が出たら落とす
// （判定を作らずにデータだけ増える形を防ぐ。出てきたら判定と一緒に足す）
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { ERA_REVISIONS } from "../shared/rules/regulation"

const BANLIST_DIR = path.resolve(__dirname, "../data/banlist")
const KNOWN_FIELDS = new Set(["rev", "from", "to", "banned", "limit1"])

function main(): void {
    const errors: string[] = []
    const cardNames = new Set(loadAllCards().map((c) => c.name))
    const files = fs.readdirSync(BANLIST_DIR).filter((f) => f.endsWith(".json")).sort()
    const expected = ERA_REVISIONS.filter((rev) => rev !== null).map((rev) => `rev${String(rev).padStart(2, "0")}.json`)
    for (const file of expected) {
        if (!files.includes(file)) errors.push(`${file} がありません（時代→改定の対応にある改定）`)
    }
    let names = 0
    for (const file of files) {
        if (!expected.includes(file)) errors.push(`${file} は時代→改定の対応に無い改定です`)
        const data = JSON.parse(fs.readFileSync(path.join(BANLIST_DIR, file), "utf-8")) as Record<string, unknown>
        for (const field of Object.keys(data)) {
            if (!KNOWN_FIELDS.has(field)) errors.push(`${file}: 知らない欄 ${field}（判定を作るときに一緒に足すこと）`)
        }
        const rev = Number(/^rev(\d+)\.json$/.exec(file)?.[1])
        if (data.rev !== rev) errors.push(`${file}: rev がファイル名と違います（${String(data.rev)}）`)
        const seen = new Map<string, string>()
        for (const field of ["banned", "limit1"] as const) {
            const rows = data[field]
            if (!Array.isArray(rows) || rows.some((r) => typeof r !== "string")) {
                errors.push(`${file}: ${field} はカード名の列であること`)
                continue
            }
            for (const name of rows as string[]) {
                names++
                if (!cardNames.has(name)) errors.push(`${file}: ${field} の「${name}」は data/cards のどれにも当たりません`)
                const before = seen.get(name)
                if (before) errors.push(`${file}: 「${name}」が ${before} と ${field} に重なっています`)
                seen.set(name, field)
            }
        }
    }
    if (errors.length > 0) {
        console.error(`❌ 禁止・制限データに問題があります（${errors.length}件）`)
        for (const e of errors) console.error(`  ${e}`)
        process.exit(1)
    }
    console.log(`✅ 禁止・制限データ: ${files.length}改定・カード名${names}件すべて data/cards に当たります`)
}

if (require.main === module) main()
