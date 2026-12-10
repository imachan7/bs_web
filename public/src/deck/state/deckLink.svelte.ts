// リンク（#d= / #ds=）と貼り付け文字列からのデッキ読み込み（#943）。結果の表示は linkImportResult に集め、DeckIo が出す
import { cardOf, nameLimit, replaceDeck } from "./deck.svelte"
import { importDecksToShelf } from "./savedDecks.svelte"
import { showToast } from "./toast.svelte"
import { validateImport } from "../logic/deckImport"
import { decodeDeckString, extractDeckLinkPayload, type DeckLinkEntry } from "../logic/deckLink"

export const linkImportResult = $state<{ errors: string[]; warnings: string[] }>({ errors: [], warnings: [] })

function setResult(errors: string[], warnings: string[]): void {
    linkImportResult.errors = errors
    linkImportResult.warnings = warnings
}

export function deckLinkUrl(payload: string, kind: "d" | "ds"): string {
    return `${location.origin}${location.pathname}#${kind}=${payload}`
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text)
        return true
    } catch {
        return false
    }
}

// デッキ1つ分のリンク先読み込み。JSON 読み込みと同じく編集中のデッキを差し替える
export function importSingleDeckLinkEntry(entry: DeckLinkEntry): boolean {
    const r = validateImport({ name: entry.name, cards: entry.cards }, cardOf, nameLimit)
    if (r.errors.length > 0) {
        setResult(r.errors, [])
        showToast("リンクのデッキを読み込めませんでした")
        return false
    }
    replaceDeck(r.cards, r.name)
    setResult([], r.warnings)
    showToast(`「${r.name}」をリンクから読み込みました`)
    return true
}

// リンク／文字列のテキストを読み込む。#d= はデッキ1つをビルダーへ、#ds= と文字列そのままは棚へまとめて追加
// confirmShelf: リンクを開いただけのときは、棚へ足す前に確認する（貼り付け欄のボタンからなら押下が確認の代わり）
export async function importFromDeckLinkText(text: string, opts: { confirmShelf: boolean }): Promise<boolean> {
    const found = extractDeckLinkPayload(text)
    if (!found) {
        setResult(["デッキのリンク／文字列として読めませんでした"], [])
        return false
    }
    let entries: DeckLinkEntry[]
    try {
        entries = await decodeDeckString(found.payload)
    } catch (e) {
        setResult([e instanceof Error ? e.message : "デッキ文字列が読めませんでした"], [])
        return false
    }
    if (entries.length === 0) {
        setResult(["デッキが入っていませんでした"], [])
        return false
    }
    if (found.kind === "d") return importSingleDeckLinkEntry(entries[0]!)
    if (opts.confirmShelf && !confirm(`${entries.length}件のデッキをマイデッキ棚に追加しますか？`)) return false
    const report = importDecksToShelf(entries)
    setResult(report.errors, [])
    return report.errors.length === 0
}

// ページを開いたときの #d= / #ds= を処理する。該当があれば true
// 二重読み込みを防ぐため、判定したら内容の成否によらず #… をアドレス欄から消す
export function consumeLocationHashDeckLink(): boolean {
    const hash = location.hash
    if (!hash.startsWith("#d=") && !hash.startsWith("#ds=")) return false
    history.replaceState(null, "", location.pathname + location.search)
    void importFromDeckLinkText(hash, { confirmShelf: true })
    return true
}
