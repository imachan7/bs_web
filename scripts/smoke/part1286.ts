// smoke パート1286（デッキビルダーの弾の絞り込みの枠：BS・SD・BSC 以外は頭の英字ごとに1つにまとめる）
import { assert } from "./helpers"
import { seriesGroupOf } from "../../public/src/deck/logic/series"

console.log("=== 弾の絞り込みの枠 ===")
{
    const cases: [string, string][] = [
        ["PB12-003", "PB"], ["PB13-001", "PB"], ["EX13-01", "EX"], ["GX12-01", "GX"], ["P13-001", "P"], ["PX01", "PX"],
        ["X003A", "X"], ["SJ12-01", "SJ"], ["CP14-X13", "CP"], ["BS28-001", "BS28"], ["SD27-001", "SD27"], ["BSC05-001", "BSC05"],
    ]
    for (const [id, want] of cases) assert(seriesGroupOf(id) === want, `${id} の枠は ${want}`)
}

console.log("すべてのチェックに合格しました 🎉（part1286）")
