// カード画像の配信漏れ検査（npm run validate:images）。
// 本番で見える弾（data/released-sets.json）の全 cardId について、本番配信先（GCS バケット）の md 画像が HTTP 200 を返すかを
// HEAD で確認し、抜けがあれば終了コード 1 で止める。
// 公開前の弾は見ない：画像は弾の公開と一緒に上げるため（2026-12-19 ユーザー決定）。弾を一覧に足す PR で必ず検査に掛かる。
// 公式に画像が無いと分かっているカードは data/card-images-missing.json に理由つきで登録して除外する。
import fs from "node:fs"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { loadAllCards, loadReleasedCards } from "../data/loadCards"
import { cardSetDir } from "../public/src/cardArt"

const BASE_URL = "https://storage.googleapis.com/bs-web-card-images/md"
const MISSING_LIST_PATH = path.resolve(__dirname, "../data/card-images-missing.json")
const CONCURRENCY = 32
const TIMEOUT_MS = 10_000
const MAX_RETRIES = 2

type CheckOutcome =
    | { kind: "ok" }
    | { kind: "missing"; status: number }
    | { kind: "networkError"; detail: string }

function loadMissingList(): Map<string, string> {
    if (!fs.existsSync(MISSING_LIST_PATH)) return new Map()
    const raw = JSON.parse(fs.readFileSync(MISSING_LIST_PATH, "utf-8")) as unknown
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        throw new Error(`${MISSING_LIST_PATH} は { "cardId": "理由" } のオブジェクト形式で書いてください`)
    }
    const map = new Map<string, string>()
    for (const [cardId, reason] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof reason !== "string" || reason.trim() === "") {
            throw new Error(`${MISSING_LIST_PATH}: ${cardId} に理由が書かれていません`)
        }
        map.set(cardId, reason)
    }
    return map
}

function imageUrl(cardId: string): string {
    return `${BASE_URL}/${cardSetDir(cardId)}/${cardId}.webp`
}

async function headImage(url: string): Promise<CheckOutcome> {
    let lastDetail = ""
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const res = await fetch(url, {
                method: "HEAD",
                signal: AbortSignal.timeout(TIMEOUT_MS),
            })
            if (res.status === 200) return { kind: "ok" }
            if (res.status === 404) return { kind: "missing", status: res.status }
            // 429 / 5xx は一時的な通信・サーバー側の不調として再試行する
            lastDetail = `HTTP ${res.status}`
            if (res.status !== 429 && res.status < 500) {
                return { kind: "networkError", detail: lastDetail }
            }
        } catch (err) {
            const name = err instanceof Error ? err.name : ""
            const msg = err instanceof Error ? err.message : String(err)
            lastDetail = name === "TimeoutError" || name === "AbortError" ? `タイムアウト（${TIMEOUT_MS}ms）` : msg
        }
        if (attempt < MAX_RETRIES) {
            await setTimeout(500 * (attempt + 1))
        }
    }
    return { kind: "networkError", detail: lastDetail }
}

async function main(): Promise<void> {
    const startedAt = Date.now()
    const cards = loadReleasedCards(true)
    const hidden = loadAllCards().length - cards.length
    if (hidden > 0) console.log(`公開前の弾の ${hidden} 枚は検査していません（data/released-sets.json に足すと検査します）`)
    const excludedMap = loadMissingList()
    const missing: { cardId: string; name: string; url: string }[] = []
    const staleExcluded: { cardId: string; name: string; reason: string; url: string }[] = []
    const networkErrors: { cardId: string; name: string; detail: string; url: string }[] = []
    let okCount = 0
    let excludedCount = 0

    let cursor = 0
    async function worker(): Promise<void> {
        while (cursor < cards.length) {
            const card = cards[cursor++]!
            const url = imageUrl(card.cardId)
            const outcome = await headImage(url)
            const excludedReason = excludedMap.get(card.cardId)

            if (outcome.kind === "ok") {
                if (excludedReason !== undefined) {
                    staleExcluded.push({ cardId: card.cardId, name: card.name, reason: excludedReason, url })
                } else {
                    okCount++
                }
            } else if (outcome.kind === "missing") {
                if (excludedReason !== undefined) {
                    excludedCount++
                } else {
                    missing.push({ cardId: card.cardId, name: card.name, url })
                }
            } else {
                networkErrors.push({ cardId: card.cardId, name: card.name, detail: outcome.detail, url })
            }
        }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, cards.length) }, () => worker())
    await Promise.all(workers)

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(
        `カード画像検査: 全 ${cards.length} 枚（配信済み ${okCount} / 既知除外 ${excludedCount} / 抜け ${missing.length} / 除外表に不要 ${staleExcluded.length} / 通信エラー ${networkErrors.length} / ${elapsedSec}秒）`,
    )

    if (missing.length > 0) {
        console.error(`\n❌ 画像の抜けが見つかりました（${missing.length} 枚）:`)
        for (const m of missing) {
            console.error(`  ${m.cardId}  ${m.name}  (${m.url})`)
        }
    }

    if (staleExcluded.length > 0) {
        console.error(`\n❌ 除外表（data/card-images-missing.json）に載っているのに画像があります。除外表から消してください（${staleExcluded.length} 枚）:`)
        for (const s of staleExcluded) {
            console.error(`  ${s.cardId}  ${s.name}  [理由: ${s.reason}]  (${s.url})`)
        }
    }

    if (networkErrors.length > 0) {
        console.error(`\n⚠️ 通信エラー（タイムアウト・接続失敗など。画像の抜けとは別です：${networkErrors.length} 件）:`)
        for (const e of networkErrors.slice(0, 50)) {
            console.error(`  ${e.cardId}  ${e.name}  [${e.detail}]  (${e.url})`)
        }
        if (networkErrors.length > 50) {
            console.error(`  ...ほか ${networkErrors.length - 50} 件`)
        }
    }

    if (missing.length > 0 || staleExcluded.length > 0 || networkErrors.length > 0) {
        process.exitCode = 1
        return
    }
    console.log("✅ すべてのカード画像が配信されています")
}

main().catch((err) => {
    console.error("カード画像検査で想定外のエラーが発生しました:", err)
    process.exit(1)
})
