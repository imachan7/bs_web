// smoke パート190（全効果エントリの火入れ＝総当たり）
//
// `npm run coverage:effects` が「**カードデータに書いてあるのに一度も発火していない**」と
// 報告する効果エントリを、まとめて潰すためのドライバ。盤面作りと発火の手順は fireAll.ts。
//
// **1枚ずつ挙動を検証するテストではない**（それは他のパートの仕事）。
// ここが見るのは「どのカードの、どの効果エントリも、**現実的な盤面で例外を出さずに解決しきる**」こと:
//   - 例外が出ない
//   - 選択待ち（pendingChoice）が残らない
//   - カードの総数が変わらない（保存則）
// カバレッジの穴を埋めるついでに、めったに触られないカードのクラッシュを拾う網になる。
import { assert } from "./helpers"
import { fireAll } from "./fireAll"

// SMOKE_SHARD=i/n が指定されたときは、全カード総当たりも i 番目の組だけ回す（part190 が単独で最長になるのを防ぐ）
function parseShard(raw: string | undefined): { index: number; total: number } | undefined {
    if (raw === undefined || raw.trim() === "") return undefined
    const m = /^(\d+)\/(\d+)$/.exec(raw.trim())
    if (!m) throw new Error(`SMOKE_SHARD の形式が不正です（"i/n" の形で指定してください）: ${raw}`)
    const index = Number(m[1])
    const total = Number(m[2])
    if (total < 1 || index < 1 || index > total) {
        throw new Error(`SMOKE_SHARD の範囲が不正です（1 <= i <= n にしてください）: ${raw}`)
    }
    return { index, total }
}

const { fired, crashed, crashes } = fireAll({}, parseShard(process.env.SMOKE_SHARD))
for (const c of crashes) assert(false, `火入れで失敗: ${c}`)
assert(crashed === 0, `全カードの火入れが通る（発火${fired}回／失敗${crashed}件）`)
