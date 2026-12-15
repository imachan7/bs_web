// 色別に実装した弾を1ファイル（data/cards/<弾>.json）へ結合する。使い方: npx tsx scripts/merge-set.ts BS15
//
// **なぜ分けているか**: 色ごとのバッチで実装するとき、同じ JSON を複数のエージェントが
// 同時に書くと壊れる。そこで各バッチは data/cards/<弾>-<色>.json に自分のぶんだけ書く。
// loadAllCards() は data/cards 配下の .json をすべて読むので、この状態でも検証コマンドは通る。
// 全色が揃ったらこのスクリプトで1つにまとめ、色別ファイルは消す
// （デッキビルダーのプール表示順が data/cards の並びに依存しているため、
//  最終形は Wiki の掲載順＝data/staging/<弾>.json の並びに揃える）。
import * as fs from "node:fs"
import * as path from "node:path"
import type { CardData } from "../server/src/type"

const set = process.argv[2]
if (!set) {
    console.log("使い方: npx tsx scripts/merge-set.ts BS15")
    process.exit(1)
}
const CARDS = path.resolve(__dirname, "../data/cards")
const STAGING = path.resolve(__dirname, "../data/staging")
const order = (JSON.parse(fs.readFileSync(path.join(STAGING, `${set}.json`), "utf-8")) as CardData[]).map(
    (c) => c.cardId,
)

const byId = new Map<string, CardData>()
// 色別（<弾>-red.json）でも、表記のまとまりの単位別（<弾>-u01.json）でもよい。足りないカードは下の「無い cardId」に出る
const fragments = fs
    .readdirSync(CARDS)
    .filter((f) => f.startsWith(`${set}-`) && f.endsWith(".json"))
    .map((f) => path.join(CARDS, f))
for (const p of fragments) for (const c of JSON.parse(fs.readFileSync(p, "utf-8")) as CardData[]) byId.set(c.cardId, c)

// 他の弾のファイルに既にある cardId は取り込まない（重複すると loadAllCards が2枚返す。BS14 の SD06-007）
const existing = new Set<string>()
for (const f of fs.readdirSync(CARDS)) {
    if (!f.endsWith(".json") || f.startsWith(`${set}-`) || f === `${set}.json`) continue
    for (const c of JSON.parse(fs.readFileSync(path.join(CARDS, f), "utf-8")) as CardData[]) existing.add(c.cardId)
}
const unknown = [...byId.keys()].filter((id) => !order.includes(id))
if (unknown.length > 0) console.log(`⚠️ staging に無い cardId: ${unknown.join(", ")}`)
// staging に無いカード（分割ファイルに同居する他弾のカードなど）も、staging の並びの後ろに
// 分割ファイルでの出現順で入れる。入れないと分割ファイルの削除でカードが黙って消える
const merged = [...order, ...unknown].filter((id) => !existing.has(id) && byId.has(id)).map((id) => byId.get(id)!)
const notImplemented = order.filter((id) => !existing.has(id) && !byId.has(id))
if (notImplemented.length > 0) console.log(`⚠️ 分割ファイルに無い cardId: ${notImplemented.join(", ")}`)

fs.writeFileSync(path.join(CARDS, `${set}.json`), `${JSON.stringify(merged, null, 1)}\n`, "utf-8")
for (const p of fragments) fs.unlinkSync(p)
console.log(`${merged.length}枚を data/cards/${set}.json に結合し、分割ファイル${fragments.length}件を削除しました`)
