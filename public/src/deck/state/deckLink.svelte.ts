// リンク（#d= / #ds=）と貼り付け文字列からのデッキ読み込み（#943）。結果の表示は linkImportResult に集め、DeckIo が出す
// 読み込みはすべて棚への追加（上書きしない）。#d= も #ds= と同じく planShelfImport で棚へ足し、
// 足した（同じものが棚にあればそれの）先頭のデッキを編集中のデッキとして開く（2026-12-10 ユーザー指示）
import { importDecksToShelf, loadSaved, saved } from "./savedDecks.svelte"
import { decodeDeckString, extractDeckLinkPayload, sameDeckCards, type DeckLinkEntry } from "../logic/deckLink"
import { tr } from "../../../../shared/i18n"

export const linkImportResult = $state<{ errors: string[]; warnings: string[] }>({ errors: [], warnings: [] })

function setResult(errors: string[], warnings: string[]): void {
    linkImportResult.errors = errors
    linkImportResult.warnings = warnings
}

export function deckLinkUrl(payload: string, kind: "d" | "ds"): string {
    // 1デッキは /d/<payload>（Discord 等で紹介絵が出る。#989）。棚ごとは従来どおり #ds=
    return kind === "d" ? `${location.origin}/d/${payload}` : `${location.origin}${location.pathname}#ds=${payload}`
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text)
        return true
    } catch {
        return false
    }
}

// リンク／文字列のテキストを読み込む。#d= も #ds= も文字列そのままも、すべて棚へまとめて追加する
// confirmShelf: リンクを開いただけのときは、棚へ足す前に確認する（貼り付け欄のボタンからなら押下が確認の代わり）
export async function importFromDeckLinkText(text: string, opts: { confirmShelf: boolean }): Promise<boolean> {
    const found = extractDeckLinkPayload(text)
    if (!found) {
        setResult([tr`デッキのリンク／文字列として読めませんでした`], [])
        return false
    }
    let entries: DeckLinkEntry[]
    try {
        entries = await decodeDeckString(found.payload)
    } catch (e) {
        setResult([e instanceof Error ? e.message : tr`デッキ文字列が読めませんでした`], [])
        return false
    }
    if (entries.length === 0) {
        setResult([tr`デッキが入っていませんでした`], [])
        return false
    }
    // #d= は先頭の1件だけを棚へ足す（#ds=・文字列そのままは全部）
    const targets = found.kind === "d" ? [entries[0]!] : entries
    if (opts.confirmShelf && !confirm(tr`${targets.length}件のデッキをマイデッキ棚に追加して、「${targets[0]!.name}」を開きますか？`)) return false
    const report = importDecksToShelf(targets)
    setResult(report.errors, [])
    // 名前が重なって「（2）」を付けた／同じものがあって飛ばした場合も、中身が同じ棚のデッキを開く
    const first = targets[0]!
    const opened = saved.list.find((d) => (d.name === first.name || d.name.startsWith(`${first.name}（`)) && sameDeckCards(d.cards, first.cards))
    if (opened) loadSaved(opened.name)
    return report.errors.length === 0
}

// ページを開いたときの /d/<payload> と #d= / #ds= を処理する。該当があれば true
// 二重読み込みを防ぐため、判定したら内容の成否によらずアドレス欄を /deck.html に戻す
// 呼び出しはカード読み込み完了後（App.svelte）なので、/d/ 経路でも読み込み前の取りこぼしは無い
export function consumeLocationHashDeckLink(): boolean {
    const pathPayload = /^\/d\/(.+)$/.exec(location.pathname)?.[1]
    if (pathPayload !== undefined) {
        history.replaceState(null, "", "/deck.html" + location.search)
        void importFromDeckLinkText(`#d=${decodeURIComponent(pathPayload)}`, { confirmShelf: true })
        return true
    }
    const hash = location.hash
    if (!hash.startsWith("#d=") && !hash.startsWith("#ds=")) return false
    history.replaceState(null, "", location.pathname + location.search)
    void importFromDeckLinkText(hash, { confirmShelf: true })
    return true
}
