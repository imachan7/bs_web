// お気に入りリスト。デッキを組むたびに汎用カードを探さなくて済むよう、名前を付けたリスト（「白 汎用」など）をブラウザに保存する
// 保存デッキ（savedDecks.svelte.ts）と同じ流儀。カードは複数のリストに入れられる
import { showToast } from "./toast.svelte"
import { tr } from "../../../../shared/i18n"

const FAVORITE_LISTS_KEY = "bsweb:favoriteLists"
// 単一リストだった頃のキー。あれば「お気に入り」リストとして引き継ぐ
const LEGACY_FAVORITES_KEY = "bsweb:favoriteCards"

export interface FavoriteList {
    id: string
    name: string
    cards: string[]
}

function read(): FavoriteList[] {
    try {
        const raw = localStorage.getItem(FAVORITE_LISTS_KEY)
        if (raw) {
            const parsed = JSON.parse(raw)
            if (!Array.isArray(parsed)) return []
            return parsed.filter(
                (l): l is FavoriteList =>
                    typeof l === "object" && l !== null && typeof l.id === "string" && typeof l.name === "string" && Array.isArray(l.cards),
            )
        }
        const legacy = localStorage.getItem(LEGACY_FAVORITES_KEY)
        if (legacy) {
            const cards = JSON.parse(legacy)
            if (Array.isArray(cards) && cards.length > 0) {
                return [{ id: "legacy", name: "お気に入り", cards: cards.filter((id): id is string => typeof id === "string") }]
            }
        }
        return []
    } catch {
        return []
    }
}

export const favoriteLists = $state<{ list: FavoriteList[] }>({ list: read() })

// 別タブで付けた分を巻き込まないよう、操作のたびに読み直してから書く
function update(change: (lists: FavoriteList[]) => void): void {
    const lists = read()
    change(lists)
    localStorage.setItem(FAVORITE_LISTS_KEY, JSON.stringify(lists))
    favoriteLists.list = lists
}

export function isFavorite(cardId: string): boolean {
    return favoriteLists.list.some((l) => l.cards.includes(cardId))
}

export function isInFavoriteList(listId: string, cardId: string): boolean {
    return favoriteLists.list.find((l) => l.id === listId)?.cards.includes(cardId) === true
}

export function favoriteCardCount(): number {
    return new Set(favoriteLists.list.flatMap((l) => l.cards)).size
}

export function toggleInList(listId: string, cardId: string): void {
    update((lists) => {
        const target = lists.find((l) => l.id === listId)
        if (!target) return
        const i = target.cards.indexOf(cardId)
        if (i >= 0) target.cards.splice(i, 1)
        else target.cards.push(cardId)
    })
}

// リストを作る。cardId を渡すとそのカードを入れた状態で作る。作れたら id を返す（呼び出し側が追加先に選ぶ）
export function createFavoriteList(name: string, cardId?: string): string | null {
    const trimmed = name.trim()
    if (trimmed === "") return null
    if (read().some((l) => l.name === trimmed)) {
        showToast(tr`同名のリストが既にあります`)
        return null
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    update((lists) => {
        lists.push({ id, name: trimmed, cards: cardId ? [cardId] : [] })
    })
    showToast(tr`リスト「${trimmed}」を作りました`)
    return id
}

export function renameFavoriteList(id: string, name: string): void {
    const trimmed = name.trim()
    if (trimmed === "") return
    if (read().some((l) => l.id !== id && l.name === trimmed)) return showToast(tr`同名のリストが既にあります`)
    update((lists) => {
        const target = lists.find((l) => l.id === id)
        if (target) target.name = trimmed
    })
}

export function deleteFavoriteList(id: string): void {
    update((lists) => {
        const i = lists.findIndex((l) => l.id === id)
        if (i >= 0) lists.splice(i, 1)
    })
}

// リスト選択シートの対象。シートは App 直下で描く（タイルの中で描くとタイルの重なり順に閉じ込められ、
// 後ろのタイルや詳細ポップアップより下に出てしまう。2026-12-20）
export const favoritePicker = $state<{ target: { cardId: string; cardName: string } | null }>({ target: null })

export function openFavoritePicker(cardId: string, cardName: string): void {
    favoritePicker.target = { cardId, cardName }
}

export function closeFavoritePicker(): void {
    favoritePicker.target = null
}
