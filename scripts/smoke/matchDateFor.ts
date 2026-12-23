// 全カードの火入れ（fireAll・part197）の盤面に入れる日付。効果が dateRange の条件を持つカードは、その期間の初日にする
// （実行した日の日付で効果が動いたり動かなかったりして、カバレッジと smoke が日によって揺れるのを防ぐ）
import type { MonthDay } from "../../shared/rules/dateRange"

function firstRangeStart(node: unknown): MonthDay | null {
    if (node === null || typeof node !== "object") return null
    const range = (node as { dateRange?: { start?: MonthDay } }).dateRange
    if (range?.start !== undefined) return range.start
    for (const v of Object.values(node)) {
        const found = firstRangeStart(v)
        if (found !== null) return found
    }
    return null
}

// 期間つきの効果が無いカードは null（日付を変えない）
export function matchDateFor(effects: unknown): MonthDay | null {
    return firstRangeStart(effects)
}
