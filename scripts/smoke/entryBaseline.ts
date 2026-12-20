// 効果エントリの件数を数字で固定する代わりに、基準ファイルの id と照らす検査。
// カードを足して増える分では落ちず、基準にある id が消えたときだけ落ちる
// （移行でエントリが消えないことを守るのが目的で、件数そのものではない）。
// 1つのエントリに同じ形が2か所ある場合は id を2回並べ、個数まで比べる。
import * as fs from "node:fs"
import * as path from "node:path"
import { assert } from "./helpers"

export function checkEntryBaseline(label: string, ids: string[], fileName: string, updateEnv: string, partFile: string): void {
    const baselinePath = path.join(__dirname, "..", "..", "data", fileName)
    const now = [...ids].sort()
    if (process.env[updateEnv] === "1") {
        fs.writeFileSync(baselinePath, JSON.stringify(now, null, 2) + "\n")
        console.log(`  基準を更新しました（${now.length}件）`)
        return
    }
    const base = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as string[]
    const remaining = new Map<string, number>()
    for (const id of now) remaining.set(id, (remaining.get(id) ?? 0) + 1)
    const gone: string[] = []
    for (const id of base) {
        const left = remaining.get(id) ?? 0
        if (left === 0) gone.push(id)
        else remaining.set(id, left - 1)
    }
    assert(gone.length === 0, `${label} の基準エントリがすべて残っている（消えた: ${gone.join(" ")}。基準の作り直しは ${updateEnv}=1 npx tsx scripts/smoke/${partFile}）`)
}
