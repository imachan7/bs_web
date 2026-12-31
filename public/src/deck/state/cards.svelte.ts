// カードと注記の読み込み。読み込み後は変わらないので、$state は読み込み完了の合図（loaded）だけに使う
import type { CardData } from "../../../../server/src/type"
import { isTokenCard, setCardLookup } from "../../../../shared/cardDb"
import { isBackFace } from "../../../../shared/rules/cardFace"
import { banlistsFromApi, setBanlists } from "../../../../shared/rules/regulation"
import { assetUrl } from "../../assetUrl"
import { buildMentionedFamilies } from "../logic/families"
import { buildMentionedKeywords, type FilterKeyword } from "../logic/keywords"
import { NOTE_LABELS, type NoteStatus } from "../logic/cardInfo"
import { tr } from "../../../../shared/i18n"

export { NOTE_LABELS, type NoteStatus }
export interface CardNote {
    status: NoteStatus
    note: string
}

export const cardStore = $state<{
    loaded: boolean
    banlistLoaded: boolean
    error: string
    cards: CardData[]
    notes: Record<string, CardNote>
    mentionedFamilies: Map<string, Set<string>>
    mentionedKeywords: Map<string, Set<FilterKeyword>>
}>({ loaded: false, banlistLoaded: false, error: "", cards: [], notes: {}, mentionedFamilies: new Map(), mentionedKeywords: new Map() })

export async function loadCards(): Promise<void> {
    // card-notes.json・/api/banlist・/api/cards は互いに依存しないので並列に取得する。注記と禁止・制限は無くても動く
    const notesPromise = fetch("/data/card-notes.json")
        .then(async (res) => {
            if (res.ok) cardStore.notes = ((await res.json()).notes ?? {}) as Record<string, CardNote>
        })
        .catch((e) => console.warn("card-notes.json の取得に失敗", e))
    const banlistPromise = fetch("/api/banlist")
        .then(async (res) => {
            if (!res.ok) return
            const parsed = banlistsFromApi(await res.json())
            if (parsed.length === 0) return
            setBanlists(parsed)
            cardStore.banlistLoaded = true
        })
        .catch((e) => console.warn("/api/banlist の取得に失敗", e))
    // ?staging は取り込み途中のカード（data/staging）を出す確認用
    const useStaging = new URLSearchParams(location.search).has("staging")
    const cardsPromise = fetch(useStaging ? "/api/staging-cards" : assetUrl("/api/cards"))
    try {
        const [, , res] = await Promise.all([notesPromise, banlistPromise, cardsPromise])
        if (!res.ok) throw new Error(String(res.status))
        const allCards = (await res.json()) as CardData[]
        const allMap = new Map(allCards.map((c) => [c.cardId, c]))
        // 表のカードから裏面の名前を引けるよう、参照先には裏面も含める（一覧・検索からは外す）
        setCardLookup((id) => {
            const found = allMap.get(id)
            if (!found) throw new Error(`存在しないカードID: ${id}`)
            return found
        })
        // トークンと裏面はデッキに入れられないので出さない
        const cards = allCards.filter((c) => !isTokenCard(c.cardId) && !isBackFace(c))
        cards.sort((a, b) => a.cardId.localeCompare(b.cardId))
        cardStore.mentionedFamilies = buildMentionedFamilies(cards)
        cardStore.mentionedKeywords = buildMentionedKeywords(cards)
        cardStore.cards = cards
        cardStore.loaded = true
    } catch (e) {
        console.error(e)
        cardStore.error = tr`カードデータの取得に失敗しました`
    }
}
