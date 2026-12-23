// Worker 用の data/loadCards の差し替え（scripts/build-ai-worker.mjs が束ねるときに入れ替える）。
// エンジンは読み込まれた時点でカードを同期で要求するので、同期の XHR で取る（Worker の中なので画面は止まらない）
import type { CardData } from "../../../server/src/type"

// 版ずれの検出（#1949）。デプロイ前に開いたタブでは、カードデータは
// immutable キャッシュから旧版が返り、aiWorker.js はキャッシュに無ければ
// 新版が返ることがある。新コード＋旧データでは、必須化された欄が欠けた
// アクションを踏んだ対戦途中で例外になる（実例: removeCores.from が
// undefined で .includes が落ちた）。対戦開始前にここで止め、
// main.ts の Worker 起動失敗（サーバー AI へのフォールバック）に倒す。
// ここに並べるのは「欠けると無条件に参照して落ちる」欄だけ。
// 必須欄を増やして無条件参照するコードを足したら、ここにも足すこと
const REQUIRED_ACTION_FIELDS: Record<string, { field: string; ok: (v: unknown) => boolean }> = {
    removeCores: { field: "from", ok: (v) => Array.isArray(v) },
    lifeCrush: { field: "dest", ok: (v) => typeof v === "string" },
    lifeCoresBySymbolDiff: { field: "dest", ok: (v) => typeof v === "string" },
}

export function assertCardDataCurrent(cards: CardData[]): void {
    const visit = (cardId: string, value: unknown): void => {
        if (value === null || typeof value !== "object") return
        if (Array.isArray(value)) {
            for (const v of value) visit(cardId, v)
            return
        }
        const obj = value as Record<string, unknown>
        const req = typeof obj.type === "string" ? REQUIRED_ACTION_FIELDS[obj.type] : undefined
        if (req && !req.ok(obj[req.field])) {
            throw new Error(
                `カードデータが古い可能性があります（${cardId} の ${String(obj.type)}.${req.field} がありません）。ページを再読み込みしてください`,
            )
        }
        for (const v of Object.values(obj)) visit(cardId, v)
    }
    for (const card of cards) visit(card.cardId, card.effects ?? [])
}

export function loadAllCards(): CardData[] {
    const xhr = new XMLHttpRequest()
    // main.ts が Worker の URL に付けて渡した、版つきのカードデータの URL（無ければ版なし）。ビルド時の確認には location が無い
    const url = new URLSearchParams(self.location?.search ?? "").get("cards") ?? "/api/cards"
    xhr.open("GET", url, false)
    xhr.send()
    if (xhr.status !== 200) throw new Error(`カードデータを取得できませんでした（${xhr.status}）`)
    const cards = JSON.parse(xhr.responseText) as CardData[]
    assertCardDataCurrent(cards)
    return cards
}
