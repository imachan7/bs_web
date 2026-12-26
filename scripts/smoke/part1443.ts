// smoke パート1443（#1294：処理順の表の行IDの形。CP・XX・SD の行を道具が落とさないこと）
import { PLAN_ROW_ID } from "../rules-check"
import { assert } from "./helpers"

console.log("=== 1. 受ける形 ===")
for (const id of ["001-1", "X01-1", "CP01-1", "XX01-1", "SD31-001-1", "10thX01-1", "10thXX01-2"]) {
    const m = `| ${id} | 「効果文」：読み |`.match(PLAN_ROW_ID)
    assert(m?.[1] === id, `${id} を受ける`)
}

console.log("=== 2. 受けない形 ===")
for (const line of ["| 単位 | カード | 部品 |", "| # | 読み（処理順） | テスト |", "| 部品名 | 使う節 | 組み方 |", "| 001 | 番号だけ |"]) {
    assert(!PLAN_ROW_ID.test(line), `見出し行を受けない: ${line}`)
}

console.log("すべてのチェックに合格しました 🎉（part1443）")
