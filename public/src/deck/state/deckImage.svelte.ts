// デッキ共有画像（PNG）の取得・クリップボードコピー・保存（#917）
// 画像生成はサーバー（/api/deck-image/<payload>.png）で行い、クライアントは同一オリジンで取得する

export type CopyDeckImageResult =
    | { ok: true }
    | { ok: false; reason: "unsupported" | "failed"; blob: Blob }
    | { ok: false; reason: "fetch_failed"; blob: null }

export function deckImageUrl(payload: string): string {
    return `/api/deck-image/${payload}.png`
}

export async function fetchDeckImageBlob(payload: string): Promise<Blob> {
    const res = await fetch(deckImageUrl(payload))
    if (!res.ok) throw new Error(`デッキ画像の取得に失敗しました (${res.status})`)
    return res.blob()
}

// Safari ではクリックと同期的に navigator.clipboard.write を呼ばないとユーザー操作扱いが切れるため、
// Blob の Promise を直接 ClipboardItem に渡す
export async function copyDeckImageToClipboard(getBlob: () => Promise<Blob>): Promise<CopyDeckImageResult> {
    const canWrite =
        typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.write === "function" &&
        typeof ClipboardItem === "function"
    if (!canWrite) {
        try {
            const blob = await getBlob()
            return { ok: false, reason: "unsupported", blob }
        } catch {
            return { ok: false, reason: "fetch_failed", blob: null }
        }
    }
    let fetched: Blob | null = null
    const blobPromise = getBlob().then((b) => {
        fetched = b
        return b
    })
    try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })])
        return { ok: true }
    } catch {
        try {
            const blob = fetched ?? (await blobPromise)
            return { ok: false, reason: "failed", blob }
        } catch {
            return { ok: false, reason: "fetch_failed", blob: null }
        }
    }
}

export function downloadDeckImage(blob: Blob, deckName: string): void {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${deckName}.png`
    a.click()
    URL.revokeObjectURL(url)
}
