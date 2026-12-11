// smoke パート1350（#989：デッキ共有リンク /d/<payload> の紹介絵と og: 差し込み）
// payload → PNG（1200×630）、読めない payload で 404、/d/ の HTML に og:image と
// X-Robots-Tag: noindex が入ることを、実ルートを立てて HTTP で確かめる。
// 生成は非同期なので、失敗はこのパート内で数えて process.exitCode に反映する（part1323 と同じ）
import * as fs from "node:fs"
import * as http from "node:http"
import * as os from "node:os"
import * as path from "node:path"
import express from "express"
import sharp from "sharp"
import { assert } from "./helpers"
import { encodeDeckString, extractDeckLinkPayload } from "../../public/src/deck/logic/deckLink"
import { buildDeckPageHtml, OG_HEIGHT, OG_WIDTH, registerDeckOgRoutes, renderDeckOgPng } from "../../server/src/deckOgImage"

// 貼られた /d/ リンクからも payload を取り出せる（同期で済む分）
const probe = extractDeckLinkPayload("https://bs-web-battle.app/d/2.abcDEF_-123")
assert(probe?.kind === "d" && probe.payload === "2.abcDEF_-123", "/d/ リンクから payload を取り出せる")

void (async () => {
    let failures = 0
    const check = (cond: boolean, label: string): void => {
        if (!cond) failures++
        assert(cond, label)
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bs-og-"))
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
                name: "テスト「<デッキ>」",
                cards: { "BS01-001": 3, "BS30-X06": 2, "BS11-057": 2, "BS01-124": 3, "BS04-082": 2 },
            },
        ])

        // 絵の生成そのもの
        const png = await renderDeckOgPng(payload, path.join(tmp, "imgs", "cards", "md"))
        check(png !== null, "payload から絵が生成できる")
        if (png) {
            const meta = await sharp(png).metadata()
            check(meta.format === "png" && meta.width === OG_WIDTH && meta.height === OG_HEIGHT, `PNG ${OG_WIDTH}×${OG_HEIGHT} になっている`)
        }
        check((await renderDeckOgPng("2.!!!", tmp)) === null, "形の違う payload は絵を作らない")
        check((await renderDeckOgPng("2.AAAA", tmp)) === null, "展開できない payload は絵を作らない")

        // og: 差し込み（デッキ名はエスケープされる）
        const html = buildDeckPageHtml(deckHtml, payload, "テスト「<デッキ>」")
        check(html.includes(`property="og:image" content="https://bs-web-battle.app/og/d/${payload}.png"`), "og:image が絶対 URL で入る")
        check(html.includes('name="twitter:card" content="summary_large_image"'), "twitter:card が入る")
        check(html.includes("デッキ「テスト「&lt;デッキ&gt;」」｜バトスピWeb対戦"), "og:title のデッキ名がエスケープされる")
        check(buildDeckPageHtml(deckHtml, payload, null) === deckHtml, "読めない payload では元の HTML のまま")

        // 実ルート（404・noindex・immutable キャッシュ）
        const app = express()
        registerDeckOgRoutes(app, { publicDir: tmp, deckHtml: () => deckHtml })
        server = app.listen(0)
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

        const og = await get(`/og/d/${payload}.png`)
        check(og.status === 200 && og.headers["content-type"]?.includes("image/png") === true, "/og/d/<payload>.png が PNG を返す")
        check(og.headers["x-robots-tag"] === "noindex", "絵の応答に X-Robots-Tag: noindex が付く")
        check((og.headers["cache-control"] ?? "").includes("immutable"), "絵は immutable キャッシュになる")
        const ogMeta = await sharp(og.body).metadata()
        check(ogMeta.width === OG_WIDTH && ogMeta.height === OG_HEIGHT, "ルート経由の絵も 1200×630")

        const bad = await get("/og/d/2.AAAA.png")
        check(bad.status === 404, "読めない payload の絵は 404")
        check(bad.headers["x-robots-tag"] === "noindex", "404 でも noindex が付く")

        const page = await get(`/d/${payload}`)
        const pageHtml = page.body.toString("utf-8")
        check(page.status === 200 && pageHtml.includes("og:image"), "/d/<payload> の HTML に og:image が入る")
        check(page.headers["x-robots-tag"] === "noindex", "/d/ の応答に X-Robots-Tag: noindex が付く")

        const badPage = await get("/d/2.AAAA")
        check(badPage.status === 200 && !badPage.body.toString("utf-8").includes("og:image"), "読めない /d/ は絵なしで deck.html を返す")
    } catch (e) {
        failures++
        console.error("  ❌ part1350 で例外", e)
    } finally {
        server?.close()
        fs.rmSync(tmp, { recursive: true, force: true })
    }
    if (failures > 0) process.exitCode = 1
})()

console.log("すべてのチェックに合格しました 🎉（part1350）")
