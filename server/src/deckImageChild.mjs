// 共有画像の貼り合わせだけをする別プログラム（deckOgImage.ts が1枚ごとに立ち上げ、作り終えたら終わる）。
// 画像の作業用メモリは Node の外で取られ、作り終えても OS へ返らない。対戦と同じプログラムで作っていたため、
// 1枚で130MB増えて本番が固まった（2026-12-27）。終了させれば必ず全部返る。
// 標準入力で JSON を受け取り、標準出力に画像を書く。エンジンやカードデータは読まない（起動を軽く保つ）
import sharp from "sharp"

sharp.cache(false)
sharp.concurrency(1)

const chunks = []
for await (const c of process.stdin) chunks.push(c)
const job = JSON.parse(Buffer.concat(chunks).toString("utf-8"))

const overlays = []
const tiles = []
for (const card of job.cards) {
    let art = null
    if (card.file) {
        try {
            art = await sharp(card.file).resize(card.width, card.height, { fit: "cover" }).png({ compressionLevel: 1 }).toBuffer()
        } catch {
            art = null // 壊れた画像は灰色タイルに落とす
        }
    }
    if (art) overlays.push({ input: art, left: card.left, top: card.top })
    else tiles.push(card.tile)
}
const composed = sharp(Buffer.from(job.baseHead + tiles.join("") + job.baseTail)).composite([
    ...overlays,
    { input: Buffer.from(job.overlay), left: 0, top: 0 },
])
const out = job.format === "jpeg" ? await composed.jpeg({ quality: 85 }).toBuffer() : await composed.png({ compressionLevel: 9 }).toBuffer()
process.stdout.write(out)
