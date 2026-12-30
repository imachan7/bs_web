// smoke パート1541（#917：デッキ共有画像 PNG 1200×760 の生成とクリップボード処理）
// サーバー側 /api/deck-image/<payload>.png の白地・1200×760・下部グラフ描画・404・noindex・immutable、
// #992 の OG 画像（1200×630・#faf8f2）が変わっていないこと、クライアント側コピー関数のフォールバックを確かめる
import * as fs from "node:fs"
import * as http from "node:http"
import * as os from "node:os"
import * as path from "node:path"
import express from "express"
import sharp from "sharp"
import { assert, asyncPart } from "./helpers"
import { encodeDeckString } from "../../public/src/deck/logic/deckLink"
import { copyDeckImageToClipboard, deckImageUrl } from "../../public/src/deck/state/deckImage.svelte"
import {
    OG_HEIGHT,
    OG_WIDTH,
    registerDeckOgRoutes,
    renderDeckOgPng,
    renderDeckSharePng,
    SHARE_HEIGHT,
    SHARE_WIDTH,
} from "../../server/src/deckOgImage"

assert(deckImageUrl("2.abcDEF_-123") === "/api/deck-image/2.abcDEF_-123.png", "deckImageUrl が同一オリジン PNG URL を返す")

asyncPart((async () => {
    let failures = 0
    const check = (cond: boolean, label: string): void => {
        if (!cond) failures++
        assert(cond, label)
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bs-share-img-"))
    let server: http.Server | null = null
    try {
        // 画像があるカード1枚だけ実ファイルを用意し、他は灰色タイルになる形で確かめる
        const mdDir = path.join(tmp, "imgs", "cards", "md", "BS01")
        fs.mkdirSync(mdDir, { recursive: true })
        await sharp({ create: { width: 144, height: 202, channels: 3, background: "#3366cc" } })
            .webp()
            .toFile(path.join(mdDir, "BS01-001.webp"))
        const deckHtml = fs.readFileSync(path.join(__dirname, "..", "..", "public", "deck.html"), "utf-8")

        const payload = await encodeDeckString([
            {
                name: "共有テストデッキ",
                cards: { "BS01-001": 3, "BS30-X06": 2, "BS11-057": 2, "BS01-124": 3, "BS04-082": 2 },
            },
        ])

        // 共有画像の生成（1200×760・白地・下部にコスト棒グラフと色内訳が描画される）
        const sharePng = await renderDeckSharePng(payload, path.join(tmp, "imgs", "cards", "md"))
        check(sharePng !== null, "payload から共有画像 PNG が生成できる")
        if (sharePng) {
            const meta = await sharp(sharePng).metadata()
            check(
                meta.format === "png" && meta.width === SHARE_WIDTH && meta.height === SHARE_HEIGHT,
                `共有画像が PNG ${SHARE_WIDTH}×${SHARE_HEIGHT} になっている`,
            )
            const { data, info } = await sharp(sharePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
            const pixel = (x: number, y: number): [number, number, number] => {
                const i = (y * info.width + x) * info.channels
                return [data[i]!, data[i + 1]!, data[i + 2]!]
            }
            const [br, bg, bb] = pixel(4, SHARE_HEIGHT - 4)
            check(br === 255 && bg === 255 && bb === 255, "共有画像の背景が白（#ffffff）になっている")

            // 下部フッター領域（左＝コスト棒グラフ、右＝色内訳）に白以外の描画があること（倍率から座標を計算）
            const scale = SHARE_WIDTH / 1200
            const hasInk = (x0: number, y0: number, x1: number, y1: number): boolean => {
                const sx0 = Math.round(x0 * scale)
                const sy0 = Math.round(y0 * scale)
                const sx1 = Math.round(x1 * scale)
                const sy1 = Math.round(y1 * scale)
                const step = Math.max(2, Math.round(2 * scale))
                for (let y = sy0; y < sy1; y += step) {
                    for (let x = sx0; x < sx1; x += step) {
                        const [r, g, b] = pixel(x, y)
                        if (r < 240 || g < 240 || b < 240) return true
                    }
                }
                return false
            }
            check(hasInk(20, 640, 730, 750), "左下にコスト棒グラフが描画されている")
            check(hasInk(760, 640, 1180, 750), "右下に色の内訳が描画されている")
        }

        // #992 の OG 画像（JPEG 品質85・2400×1260・#faf8f2 背景）
        const ogImg = await renderDeckOgPng(payload, path.join(tmp, "imgs", "cards", "md"))
        check(ogImg !== null, "OG 画像も変わらず生成できる")
        if (ogImg) {
            const meta = await sharp(ogImg).metadata()
            check(meta.format === "jpeg" && meta.width === OG_WIDTH && meta.height === OG_HEIGHT, `OG 画像は JPEG ${OG_WIDTH}×${OG_HEIGHT}`)
            const { data, info } = await sharp(ogImg).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
            const i = ((OG_HEIGHT - 4) * info.width + 4) * info.channels
            // JPEG 圧縮で数単位ずれるため許容誤差 ±4 で確認
            check(
                Math.abs(data[i]! - 250) <= 4 && Math.abs(data[i + 1]! - 248) <= 4 && Math.abs(data[i + 2]! - 242) <= 4,
                "OG 画像の背景は #faf8f2 付近のまま",
            )
        }

        check((await renderDeckSharePng("2.!!!", tmp)) === null, "形の違う payload は共有画像を作らない")
        check((await renderDeckSharePng("2.AAAA", tmp)) === null, "展開できない payload は共有画像を作らない")

        // 実ルート（/api/deck-image/:payload.png の 200・404・noindex・immutable キャッシュ）
        const app = express()
        registerDeckOgRoutes(app, { publicDir: tmp, deckHtml: () => deckHtml })
        server = app.listen(0, "127.0.0.1")
        await new Promise<void>((resolve) => server!.once("listening", resolve))
        const port = (server.address() as { port: number }).port
        const get = (p: string): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> =>
            new Promise((resolve, reject) => {
                http.get(`http://127.0.0.1:${port}${p}`, (res) => {
                    const chunks: Buffer[] = []
                    res.on("data", (c: Buffer) => chunks.push(c))
                    res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }))
                }).on("error", reject)
            })

        const res = await get(`/api/deck-image/${payload}.png`)
        check(res.status === 200 && res.headers["content-type"]?.includes("image/png") === true, "/api/deck-image/<payload>.png が PNG を返す")
        check(res.headers["x-robots-tag"] === "noindex", "共有画像の応答に X-Robots-Tag: noindex が付く")
        check((res.headers["cache-control"] ?? "").includes("immutable"), "共有画像は immutable キャッシュになる")
        const resMeta = await sharp(res.body).metadata()
        check(resMeta.width === SHARE_WIDTH && resMeta.height === SHARE_HEIGHT, `ルート経由の共有画像も ${SHARE_WIDTH}×${SHARE_HEIGHT}`)

        const bad = await get("/api/deck-image/2.AAAA.png")
        check(bad.status === 404 && bad.headers["x-robots-tag"] === "noindex", "読めない payload の共有画像は 404＋noindex")

        // クライアント側コピー関数：ClipboardItem 非対応環境では unsupported＋Blob を返す／取得失敗は fetch_failed
        const dummyBlob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })
        const unsup = await copyDeckImageToClipboard(async () => dummyBlob)
        check(!unsup.ok && unsup.reason === "unsupported" && unsup.blob === dummyBlob, "ClipboardItem 非対応時は unsupported と Blob を返す")
        const fetchErr = await copyDeckImageToClipboard(async () => {
            throw new Error("network")
        })
        check(!fetchErr.ok && fetchErr.reason === "fetch_failed" && fetchErr.blob === null, "取得失敗時は fetch_failed を返す")
    } catch (e) {
        failures++
        console.error("  ❌ part1541 で例外", e)
    } finally {
        server?.close()
        fs.rmSync(tmp, { recursive: true, force: true })
    }
    if (failures > 0) process.exitCode = 1
})())

console.log("すべてのチェックに合格しました 🎉（part1541）")
