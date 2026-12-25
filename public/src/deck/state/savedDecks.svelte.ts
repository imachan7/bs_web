// ブラウザ保存のデッキ。キーと形はロビー（ui/lobby.ts）と旧デッキ画面が読むので変えない
import { cardOf, deck, deckCards, nameLimit, replaceDeck } from "./deck.svelte"
import { showToast } from "./toast.svelte"
import { deleteDeckCover, getDeckCover, renameDeckCover, setDeckCover } from "../../ui/deckVisuals"
import { validateImport } from "../logic/deckImport"
import { planShelfImport, type DeckLinkEntry } from "../logic/deckLink"
import { lang, tr } from "../../../../shared/i18n"

// 表紙カード変更をリアクティブに反映するためのカウンタ
export const coverEpoch = $state({ n: 0 })

export function deckCoverOf(deckName: string): string | null {
    void coverEpoch.n
    return getDeckCover(deckName)
}

export function updateDeckCover(deckName: string, cardId: string | null): void {
    const trimmed = deckName.trim()
    if (!trimmed) return showToast(tr`先にデッキ名を入力してください`)
    setDeckCover(trimmed, cardId)
    coverEpoch.n++
    showToast(cardId ? tr`「${trimmed}」の表紙カードを設定しました` : tr`「${trimmed}」の表紙を自動選出に戻しました`)
}

// ui/lobby.ts の DECK_STORAGE_KEY と同じ値。lobby.ts は main.ts を巻き込むので import しない
const DECK_STORAGE_KEY = "bsweb:decks"

export interface SavedDeck {
    name: string
    cards: Record<string, number>
    updatedAt: string
}

function read(): SavedDeck[] {
    try {
        const raw = localStorage.getItem(DECK_STORAGE_KEY)
        if (!raw) return []
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        return parsed.filter(
            (d): d is SavedDeck =>
                typeof d === "object" && d !== null && typeof d.name === "string" && typeof d.cards === "object" && d.cards !== null,
        )
    } catch {
        return []
    }
}

export const saved = $state<{ list: SavedDeck[] }>({ list: read() })

// 別タブで保存した分を巻き込まないよう、操作のたびに読み直してから書く
function update(change: (decks: SavedDeck[]) => void): void {
    const decks = read()
    change(decks)
    localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(decks))
    saved.list = decks
}

export function saveCurrentDeck(): void {
    const name = deck.name.trim()
    if (name === "") return showToast(tr`デッキ名を入力してください`)
    if (deckCards.size === 0) return showToast(tr`デッキが空です`)
    const entry: SavedDeck = { name, cards: Object.fromEntries(deckCards), updatedAt: new Date().toISOString() }
    let overwritten = false
    update((decks) => {
        const index = decks.findIndex((d) => d.name === name)
        overwritten = index >= 0
        if (overwritten) decks[index] = entry
        else decks.push(entry)
    })
    showToast(overwritten ? tr`「${name}」を上書き保存しました` : tr`「${name}」を保存しました`)
}

// 棚への一括追加（リンク／文字列からの移行用 #943）。呼び出し側で検証してから渡す
export function addSavedDecks(entries: DeckLinkEntry[]): void {
    if (entries.length === 0) return
    const now = new Date().toISOString()
    update((decks) => {
        for (const e of entries) decks.push({ name: e.name, cards: { ...e.cards }, updatedAt: now })
    })
}

export interface ShelfImportReport {
    added: string[]
    skipped: string[]
    renamed: { from: string; to: string }[]
    errors: string[]
}

// リンク／文字列で受け取ったデッキを棚へまとめて足す（#943）
// 1件ずつ validateImport を通し、通ったものだけを足す（1件の不正で全部は止めない）
// 同名の扱いは planShelfImport（同じなら飛ばす・違えば「（2）」を付ける・上書きしない）
export function importDecksToShelf(entries: DeckLinkEntry[]): ShelfImportReport {
    const errors: string[] = []
    const valid: DeckLinkEntry[] = []
    for (const entry of entries) {
        const r = validateImport({ name: entry.name, cards: entry.cards }, cardOf, nameLimit)
        if (r.errors.length > 0) {
            errors.push(...r.errors.map((m) => tr`「${entry.name}」: ${m}`))
            continue
        }
        valid.push({ name: r.name, cards: r.cards })
    }
    const plan = planShelfImport(saved.list, valid)
    addSavedDecks(plan.add)
    const report: ShelfImportReport = { added: plan.add.map((d) => d.name), skipped: plan.skipped, renamed: plan.renamed, errors }
    const parts = [tr`${report.added.length}件をマイデッキ棚に追加しました`]
    if (report.skipped.length > 0) parts.push(tr`同じもの${report.skipped.length}件は飛ばしました`)
    if (report.renamed.length > 0) parts.push(tr`${report.renamed.length}件は名前を変えて追加しました`)
    showToast(parts.join(lang() === "en" ? " " : "。"))
    if (errors.length > 0) showToast(tr`${errors.length}件の問題があり、一部を追加できませんでした`)
    return report
}

export function loadSaved(name: string): void {
    const found = read().find((d) => d.name === name)
    if (!found) return showToast(tr`デッキが見つかりません: ${name}`)
    replaceDeck(found.cards, found.name)
    showToast(tr`「${name}」を読み込みました`)
}

export function deleteSaved(name: string): void {
    update((decks) => {
        const i = decks.findIndex((d) => d.name === name)
        if (i >= 0) decks.splice(i, 1)
    })
    deleteDeckCover(name)
    coverEpoch.n++
    showToast(tr`「${name}」を削除しました`)
}

export function duplicateSaved(source: SavedDeck): void {
    const name = `${source.name}のコピー`
    update((decks) => {
        const rest = decks.filter((d) => d.name !== name)
        rest.push({ name, cards: { ...source.cards }, updatedAt: new Date().toISOString() })
        decks.splice(0, decks.length, ...rest)
    })
    const cover = getDeckCover(source.name)
    if (cover) {
        setDeckCover(name, cover)
        coverEpoch.n++
    }
    showToast(tr`「${name}」として複製しました`)
}

export function renameSaved(oldName: string, newName: string): void {
    if (!newName || newName === oldName) return
    if (read().some((d) => d.name === newName)) return showToast(tr`同名のデッキが既に存在します`)
    update((decks) => {
        const target = decks.find((d) => d.name === oldName)
        if (target) target.name = newName
    })
    renameDeckCover(oldName, newName)
    coverEpoch.n++
    // 編集中のデッキなら名前欄も追従させる（古い名前のまま保存すると別のデッキができてしまう）
    if (deck.name.trim() === oldName) deck.name = newName
    showToast(tr`名前を変更しました`)
}
