// smoke パート1286（デッキビルダーの弾の絞り込みの枠：BS・SD・BSC 以外は頭の英字ごとに1つにまとめる）
import { assert } from "./helpers"
import { seriesGroupOf } from "../../public/src/deck/logic/series"

console.log("=== 弾の絞り込みの枠 ===")
{
    const cases: [string, string][] = [
        ["PB12-003", "PB@2"], ["PB13-001", "PB@3"], ["EX13-01", "EX@3"], ["GX12-01", "GX@2"], ["P13-001", "P@3"], ["PX01", "PX@0"],
        ["X003A", "X@0"], ["SJ12-01", "SJ@2"], ["CP14-X13", "CP@4"], ["BS28-001", "BS28"], ["SD27-001", "SD27"], ["BSC05-001", "BSC05"],
    ]
    for (const [id, want] of cases) assert(seriesGroupOf(id) === want, `${id} の枠は ${want}`)
}

console.log("すべてのチェックに合格しました 🎉（part1286）")
