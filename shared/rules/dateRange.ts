// 実世界の月日の条件（「3月1日～5月31日の間」）。判定の入口はこの1つで、サーバーも画面も inDateRange だけを使う。
// 日付は対戦を作るとき（createGame）に日本標準時で1回だけ決め、途中で日が変わっても変えない（state.matchDate）。

export type MonthDay = { month: number; day: number }
export type DateRange = { start: MonthDay; end: MonthDay }

const key = (d: MonthDay): number => d.month * 100 + d.day

// start > end の範囲は年またぎ（12/1〜2/29）。2/29 はうるう年でない年には存在しない日付なので、
// 2/28 までが範囲に入る（比較が月日の大小だけで済み、特別扱いは要らない）
export function inDateRange(date: MonthDay, range: DateRange): boolean {
    const v = key(date)
    const from = key(range.start)
    const to = key(range.end)
    return from <= to ? v >= from && v <= to : v >= from || v <= to
}

// 日本標準時（UTC+9。夏時間なし）の月日
export function japanMonthDay(now: Date = new Date()): MonthDay {
    const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000)
    return { month: jst.getUTCMonth() + 1, day: jst.getUTCDate() }
}
