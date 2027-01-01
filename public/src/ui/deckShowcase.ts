// PCロビー用のグラフィカル・デッキ選択（選択中デッキケースのプレビュー＋デッキ一覧モーダル＋表紙カード変更）
// 裏側の <select id="deck-select"> / <select id="ai-opp-deck-select"> と完全同期するため、既存の対戦開始処理は一切壊さない
import type { CardData, Color } from "../../../server/src/type"
import { COLOR_LABELS } from "../../../data/constants"
import { isBackFace } from "../../../shared/rules/cardFace"
import { cardName, tr, trMessage, trText } from "../../../shared/i18n"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { CUSTOM_DECK_PREFIX, deckRecipes, loadSavedDecks, showStarterDecks } from "./lobby"
import { getDeckCover, parseStarterLabel, setDeckCover, summarizeDeck, SYMBOL_IMG, type DeckVisualSummary } from "./deckVisuals"
import {
    deckEraIndex,
    ERAS,
    eraRangeOptions,
    eraRangeValue,
    groupByEra,
    parseEraRange,
    pickRandomDeck,
    randomCandidates,
    type RandomScopeSettings,
} from "../../../shared/deckEra"
import { decksPassingRegulation, isNoRegulation, NO_REGULATION, regulationLabel, type Regulation } from "../../../shared/rules/regulation"

type TargetSelectId = "deck-select" | "ai-opp-deck-select"
type PickerTab = "all" | "custom" | "starter"
// single: デッキを1つ選ぶ通常の選択。randomScope: ランダム対戦の候補デッキを複数選ぶ（#1285）
type PickerMode = "single" | "randomScope"

interface DeckEntry {
    value: string
    kind: "custom" | "starter"
    code: string
    title: string
    rawName: string
    cards: Record<string, number>
    eraIndex: number | null
    summary: DeckVisualSummary
}

let cardMap = new Map<string, CardData>()
let activeTarget: TargetSelectId = "deck-select"
let pickerMode: PickerMode = "single"
let activeTab: PickerTab = "all"
let activeColor: Color | null = null
let searchText = ""
let coverEditingDeck: DeckEntry | null = null

const COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

export function setShowcaseCards(cards: CardData[]): void {
    cardMap = new Map(cards.filter((c) => !isBackFace(c)).map((c) => [c.cardId, c]))
}

function lookupCard(cardId: string): CardData | undefined {
    return cardMap.get(cardId)
}

// ランダム対戦の範囲指定（#1285）。トグル・選択デッキ・編範囲を保存して次回も使う
const AI_RANDOM_SCOPE_KEY = "bsweb:aiRandomScope"

interface AiRandomScopeState extends RandomScopeSettings {
    selectedValues: string[]
    rangeValue: string
}

let aiRandomScope: AiRandomScopeState = {
    selectedOnly: false,
    selectedValues: [],
    rangeValue: "all",
}

function loadAiRandomScope(): void {
    try {
        const raw = localStorage.getItem(AI_RANDOM_SCOPE_KEY)
        if (!raw) return
        const parsed = JSON.parse(raw) as Partial<AiRandomScopeState>
        aiRandomScope = {
            selectedOnly: parsed.selectedOnly === true,
            selectedValues: Array.isArray(parsed.selectedValues)
                ? parsed.selectedValues.filter((v): v is string => typeof v === "string")
                : [],
            rangeValue: typeof parsed.rangeValue === "string" ? parsed.rangeValue : "all",
        }
    } catch {
        // 読めなければ既定値のまま
    }
}

function saveAiRandomScope(): void {
    try {
        localStorage.setItem(AI_RANDOM_SCOPE_KEY, JSON.stringify(aiRandomScope))
    } catch {
        // 覚えられないだけで動作には影響しない
    }
}

// 現在の範囲指定での抽選候補（使用可能なデッキだけ）
function currentRandomCandidates(): DeckEntry[] {
    return randomCandidates(
        collectEntries("ai-opp-deck-select").filter((e) => e.summary.valid),
        parseEraRange(aiRandomScope.rangeValue),
        aiRandomScope,
    )
}

function collectEntries(targetId: TargetSelectId): DeckEntry[] {
    const entries: DeckEntry[] = []
    const saved = loadSavedDecks()
    const hasUsableCustom = saved.some((d) => Object.values(d.cards).reduce((a, b) => a + b, 0) >= 40)
    const includeStarters = targetId === "ai-opp-deck-select" || showStarterDecks() || !hasUsableCustom

    for (const d of saved) {
        const cover = getDeckCover(d.name)
        entries.push({
            value: `${CUSTOM_DECK_PREFIX}${d.name}`,
            kind: "custom",
            code: tr`マイデッキ`,
            title: d.name,
            rawName: d.name,
            cards: d.cards,
            eraIndex: deckEraIndex(d.cards),
            summary: summarizeDeck(d.cards, lookupCard, cover),
        })
    }

    if (includeStarters) {
        for (const [key, recipe] of Object.entries(deckRecipes).sort(([a], [b]) => a.localeCompare(b))) {
            const parsed = parseStarterLabel(key, recipe.label)
            entries.push({
                value: key,
                kind: "starter",
                code: parsed.code,
                title: parsed.title,
                rawName: parsed.title,
                cards: recipe.cards,
                eraIndex: deckEraIndex(recipe.cards),
                summary: { ...summarizeDeck(recipe.cards, lookupCard, recipe.cover), isManualCover: false },
            })
        }
    }
    return entries
}

function selectDeckValue(targetId: TargetSelectId, value: string): void {
    const select = document.getElementById(targetId) as HTMLSelectElement | null
    if (!select) return
    const opt = Array.from(select.options).find((o) => o.value === value && !o.disabled)
    if (!opt) return
    select.value = value
    select.dispatchEvent(new Event("change", { bubbles: true }))
    refreshLobbyDeckShowcase()
}

function buildTypeMeta(s: DeckVisualSummary): string {
    const parts: string[] = []
    if (s.types.spirit > 0) parts.push(tr`スピ ${s.types.spirit}`)
    if (s.types.ultimate > 0) parts.push(tr`アル ${s.types.ultimate}`)
    if (s.types.brave > 0) parts.push(tr`ブレ ${s.types.brave}`)
    if (s.types.nexus > 0) parts.push(tr`ネク ${s.types.nexus}`)
    if (s.types.magic > 0) parts.push(tr`マジ ${s.types.magic}`)
    return parts.join(" / ")
}

function createDeckCaseCover(entry: DeckEntry): HTMLDivElement {
    const { summary } = entry
    const cover = document.createElement("div")
    cover.className = "deck-case-cover"
    cover.style.setProperty("--dc-main", `var(--c-${summary.primaryColor})`)
    cover.style.setProperty("--dc-sub", `var(--c-${summary.secondaryColor})`)

    // パッケージの背景イラスト（画像有効時は切り札のカードイラスト、無効時は属性エンブレム＆切り札名）
    // パッケージは幅いっぱい×136px に切り抜いて出すので、md（幅144px）では引き伸ばされて粗い。lg を使う
    const artUrl = summary.aceCard ? cardImageUrl(summary.aceCard.cardId, "lg") : null
    if (artUrl) {
        const img = document.createElement("img")
        img.className = "deck-case-art"
        img.src = artUrl
        img.alt = ""
        img.loading = "lazy"
        img.onload = () => cover.classList.add("has-art")
        img.onerror = () => img.remove()
        cover.appendChild(img)
    }

    const topRow = document.createElement("div")
    topRow.className = "deck-case-top"
    const code = document.createElement("span")
    code.className = `deck-case-code ${entry.kind}`
    code.textContent = entry.code
    topRow.appendChild(code)

    const count = document.createElement("span")
    count.className = `deck-case-count${summary.valid ? "" : " invalid"}`
    count.textContent = summary.valid ? tr`${summary.total}枚` : tr`${summary.total}枚（不足）`
    topRow.appendChild(count)
    cover.appendChild(topRow)

    // バトスピ属性シンボル群
    const syms = document.createElement("div")
    syms.className = "deck-case-symbols"
    for (const slice of summary.colors.slice(0, 3)) {
        const icon = document.createElement("img")
        icon.src = SYMBOL_IMG[slice.color]
        icon.alt = trText(COLOR_LABELS[slice.color])
        icon.title = tr`${trText(COLOR_LABELS[slice.color])} ${slice.pct}%`
        syms.appendChild(icon)
    }
    cover.appendChild(syms)

    // 切り札ラベル＆カード名
    if (summary.aceCard) {
        const ace = document.createElement("div")
        ace.className = "deck-case-ace"
        const aceTag = document.createElement("span")
        aceTag.className = "deck-case-ace-tag"
        aceTag.textContent = summary.isManualCover ? tr`表紙` : tr`切り札`
        const aceName = document.createElement("span")
        aceName.className = "deck-case-ace-name"
        aceName.textContent = cardName(summary.aceCard)
        ace.append(aceTag, aceName)
        cover.appendChild(ace)
    }

    return cover
}

function createColorBar(summary: DeckVisualSummary): HTMLDivElement {
    const bar = document.createElement("div")
    bar.className = "deck-case-cbar"
    for (const s of summary.colors) {
        const seg = document.createElement("span")
        seg.style.flex = String(s.count)
        seg.style.background = `var(--c-${s.color})`
        seg.title = tr`${trText(COLOR_LABELS[s.color])} ${s.count}枚 (${s.pct}%)`
        bar.appendChild(seg)
    }
    return bar
}

// 左レールの「現在選択中のデッキ」グラフィカルプレビュー＋変更ボタンを描画
function renderSelectedPreview(): void {
    const host = document.getElementById("lobby-deck-showcase")
    const select = document.getElementById("deck-select") as HTMLSelectElement | null
    if (!host || !select) return

    const entries = collectEntries("deck-select")
    const current = entries.find((e) => e.value === select.value) ?? entries[0]
    host.replaceChildren()

    if (!current) {
        const empty = document.createElement("div")
        empty.className = "deck-showcase-empty"
        empty.textContent = tr`デッキを読み込み中…`
        host.appendChild(empty)
        return
    }

    const card = document.createElement("button")
    card.type = "button"
    card.className = "deck-showcase-card"
    card.title = tr`クリックしてデッキ一覧から選ぶ`
    card.addEventListener("click", () => openDeckPicker("deck-select"))

    const cover = createDeckCaseCover(current)
    const cbar = createColorBar(current.summary)

    const body = document.createElement("div")
    body.className = "deck-showcase-body"
    const title = document.createElement("div")
    title.className = "deck-showcase-title"
    title.textContent = current.title
    const meta = document.createElement("div")
    meta.className = "deck-showcase-meta"
    meta.textContent = buildTypeMeta(current.summary)
    const action = document.createElement("div")
    action.className = "deck-showcase-cta"
    action.textContent = tr`デッキを変更する ▸`
    body.append(title, meta, action)

    card.append(cover, cbar, body)
    host.appendChild(card)
}

// AI対戦欄の相手デッキ選択プレビューボタンを更新。
// 名前を先頭に置いて折り返し表示し、前置き（マイデッキ／商品番号）で名前が切れないようにする（#1281）。
// 編バッジは出さない（編は棚の見出しとランダム対戦の範囲で使う）
function renderAiDeckTrigger(): void {
    const btn = document.getElementById("ai-deck-visual-btn")
    const select = document.getElementById("ai-opp-deck-select") as HTMLSelectElement | null
    if (!btn || !select) return
    const entries = collectEntries("ai-opp-deck-select")
    const current = entries.find((e) => e.value === select.value) ?? entries[0]
    btn.replaceChildren()
    if (!current) {
        btn.textContent = tr`AIのデッキを選ぶ`
        return
    }
    btn.title = tr`${current.title}（${current.code}）`
    const dot = document.createElement("span")
    dot.className = "ai-deck-dot"
    dot.style.background = `var(--c-${current.summary.primaryColor})`
    const name = document.createElement("span")
    name.className = "ai-deck-name"
    name.textContent = current.title
    const code = document.createElement("span")
    code.className = "ai-deck-code"
    code.textContent = current.code
    const arrow = document.createElement("span")
    arrow.className = "ai-deck-arrow"
    arrow.textContent = "▾"
    btn.append(dot, name, code, arrow)
}

function ensureModal(): HTMLDivElement {
    let backdrop = document.getElementById("pc-deck-picker-backdrop") as HTMLDivElement | null
    if (backdrop) return backdrop

    backdrop = document.createElement("div")
    backdrop.id = "pc-deck-picker-backdrop"
    backdrop.className = "hidden"
    backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeDeckPicker()
    })

    const modal = document.createElement("div")
    modal.id = "pc-deck-picker-modal"
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-label", tr`デッキ選択`)
    backdrop.appendChild(modal)

    document.body.appendChild(backdrop)
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !backdrop!.classList.contains("hidden")) {
            if (coverEditingDeck) {
                coverEditingDeck = null
                renderModalBody()
            } else {
                closeDeckPicker()
            }
        }
    })
    return backdrop
}

export function openDeckPicker(targetId: TargetSelectId): void {
    activeTarget = targetId
    pickerMode = "single"
    coverEditingDeck = null
    const entries = collectEntries(targetId)
    const hasCustom = entries.some((e) => e.kind === "custom")
    if (!hasCustom && activeTab === "custom") activeTab = "all"
    const backdrop = ensureModal()
    backdrop.classList.remove("hidden")
    renderModalBody()
}

// ランダム対戦の候補デッキを複数選ぶ（#1285）。マイデッキ・構築済みの両方から選べる
function openRandomScopePicker(): void {
    activeTarget = "ai-opp-deck-select"
    pickerMode = "randomScope"
    coverEditingDeck = null
    const entries = collectEntries(activeTarget)
    const hasCustom = entries.some((e) => e.kind === "custom")
    if (!hasCustom && activeTab === "custom") activeTab = "all"
    const backdrop = ensureModal()
    backdrop.classList.remove("hidden")
    renderModalBody()
}

function closeDeckPicker(): void {
    coverEditingDeck = null
    document.getElementById("pc-deck-picker-backdrop")?.classList.add("hidden")
    if (pickerMode === "randomScope") updateAiRandomScopeUI()
}

function renderCoverPicker(modal: HTMLElement, entry: DeckEntry): void {
    const head = document.createElement("div")
    head.className = "dp-head"
    const title = document.createElement("div")
    title.className = "dp-title"
    title.textContent = tr`表紙カードを選ぶ：${entry.title}`
    const actions = document.createElement("div")
    actions.className = "dp-head-actions"

    const resetBtn = document.createElement("button")
    resetBtn.type = "button"
    resetBtn.className = "dp-btn"
    resetBtn.textContent = tr`自動選出に戻す`
    resetBtn.addEventListener("click", () => {
        setDeckCover(entry.rawName, null)
        coverEditingDeck = null
        refreshLobbyDeckShowcase()
        renderModalBody()
    })

    const backBtn = document.createElement("button")
    backBtn.type = "button"
    backBtn.className = "dp-btn"
    backBtn.textContent = tr`一覧に戻る`
    backBtn.addEventListener("click", () => {
        coverEditingDeck = null
        renderModalBody()
    })

    actions.append(resetBtn, backBtn)
    head.append(title, actions)

    const grid = document.createElement("div")
    grid.className = "dp-cover-grid"
    const currentCover = getDeckCover(entry.rawName)

    const uniqueCards = Object.entries(entry.cards)
        .filter(([, n]) => n > 0)
        .map(([cardId, count]) => ({ card: lookupCard(cardId), cardId, count }))
        .filter((x): x is { card: CardData; cardId: string; count: number } => x.card !== undefined)
        .sort((a, b) => b.card.cost - a.card.cost || a.cardId.localeCompare(b.cardId))

    for (const item of uniqueCards) {
        const tile = document.createElement("button")
        tile.type = "button"
        tile.className = `dp-cover-tile${currentCover === item.cardId ? " selected" : ""}`
        tile.style.setProperty("--dc-main", `var(--c-${item.card.colors[0]})`)
        const url = cardImageUrl(item.cardId, "md")
        if (url) {
            const img = document.createElement("img")
            img.src = url
            img.srcset = cardImageSrcset(item.cardId) ?? ""
            img.alt = cardName(item.card)
            img.loading = "lazy"
            img.onload = () => tile.classList.add("has-art")
            img.onerror = () => img.remove()
            tile.appendChild(img)
        }
        const label = document.createElement("div")
        label.className = "dp-cover-label"
        label.textContent = tr`${cardName(item.card)}（×${item.count}）`
        tile.appendChild(label)
        tile.addEventListener("click", () => {
            setDeckCover(entry.rawName, item.cardId)
            coverEditingDeck = null
            refreshLobbyDeckShowcase()
            renderModalBody()
        })
        grid.appendChild(tile)
    }

    modal.replaceChildren(head, grid)
}

function renderModalBody(): void {
    const modal = document.getElementById("pc-deck-picker-modal")
    if (!modal) return

    if (coverEditingDeck) {
        renderCoverPicker(modal, coverEditingDeck)
        return
    }

    const entries = collectEntries(activeTarget)
    const select = document.getElementById(activeTarget) as HTMLSelectElement | null
    const selectedValue = select?.value ?? ""
    const customCount = entries.filter((e) => e.kind === "custom").length
    const starterCount = entries.filter((e) => e.kind === "starter").length

    // ヘッダー
    const head = document.createElement("div")
    head.className = "dp-head"
    const title = document.createElement("div")
    title.className = "dp-title"
    title.textContent = pickerMode === "randomScope"
        ? tr`ランダム対戦の候補デッキを選ぶ（${aiRandomScope.selectedValues.length}件選択中）`
        : activeTarget === "ai-opp-deck-select" ? tr`AIのデッキを選ぶ` : tr`使用するデッキを選ぶ`

    const headActions = document.createElement("div")
    headActions.className = "dp-head-actions"
    if (pickerMode === "randomScope") {
        const allBtn = document.createElement("button")
        allBtn.type = "button"
        allBtn.className = "dp-btn"
        allBtn.textContent = tr`すべて選択`
        allBtn.addEventListener("click", () => {
            aiRandomScope.selectedValues = entries.filter((e) => e.summary.valid).map((e) => e.value)
            saveAiRandomScope()
            renderModalBody()
        })
        const clearBtn = document.createElement("button")
        clearBtn.type = "button"
        clearBtn.className = "dp-btn"
        clearBtn.textContent = tr`すべて解除`
        clearBtn.addEventListener("click", () => {
            aiRandomScope.selectedValues = []
            saveAiRandomScope()
            renderModalBody()
        })
        headActions.append(allBtn, clearBtn)
    }
    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.className = "dp-close"
    closeBtn.textContent = tr`閉じる`
    closeBtn.addEventListener("click", closeDeckPicker)
    headActions.appendChild(closeBtn)
    head.append(title, headActions)

    // ツールバー（タブ・色絞り込み・検索）
    const tools = document.createElement("div")
    tools.className = "dp-tools"

    const tabs = document.createElement("div")
    tabs.className = "dp-tabs"
    const tabDefs: [PickerTab, string][] = [
        ["all", tr`すべて（${entries.length}）`],
        ["custom", tr`マイデッキ（${customCount}）`],
        ["starter", tr`構築済み（${starterCount}）`],
    ]
    for (const [id, label] of tabDefs) {
        const b = document.createElement("button")
        b.type = "button"
        b.className = `dp-tab${activeTab === id ? " active" : ""}`
        b.textContent = label
        b.addEventListener("click", () => {
            activeTab = id
            renderModalBody()
        })
        tabs.appendChild(b)
    }

    const colors = document.createElement("div")
    colors.className = "dp-colors"
    for (const c of COLORS) {
        const b = document.createElement("button")
        b.type = "button"
        b.className = `dp-color chip-${c}${activeColor === c ? " active" : ""}`
        b.textContent = trText(COLOR_LABELS[c])
        b.addEventListener("click", () => {
            activeColor = activeColor === c ? null : c
            renderModalBody()
        })
        colors.appendChild(b)
    }

    const search = document.createElement("input")
    search.type = "search"
    search.className = "dp-search"
    search.placeholder = tr`デッキ名・切り札で検索`
    search.value = searchText
    search.addEventListener("input", () => {
        searchText = search.value
        renderModalGrid(gridWrap, entries, selectedValue)
    })

    tools.append(tabs, colors, search)

    const gridWrap = document.createElement("div")
    gridWrap.className = "dp-grid-wrap"
    renderModalGrid(gridWrap, entries, selectedValue)

    modal.replaceChildren(head, tools, gridWrap)
}

function createDeckCaseCard(entry: DeckEntry, selectedValue: string): HTMLDivElement {
    const inScope = pickerMode === "randomScope" && aiRandomScope.selectedValues.includes(entry.value)
    const isSelected = pickerMode === "randomScope" ? inScope : entry.value === selectedValue
    const card = document.createElement("div")
    card.className = `deck-case${isSelected ? " is-selected" : ""}${entry.summary.valid ? "" : " is-invalid"}`
    card.dataset.deckValue = entry.value

    const mainBtn = document.createElement("button")
    mainBtn.type = "button"
    mainBtn.className = "deck-case-select"
    mainBtn.disabled = !entry.summary.valid
    mainBtn.setAttribute("aria-pressed", String(isSelected))
    mainBtn.addEventListener("click", () => {
        if (pickerMode === "randomScope") {
            // 候補への追加／除外を切り替える。モーダルは開いたまま続けて選べる（スクロール位置は保つ）
            aiRandomScope.selectedValues = inScope
                ? aiRandomScope.selectedValues.filter((v) => v !== entry.value)
                : [...aiRandomScope.selectedValues, entry.value]
            saveAiRandomScope()
            const wrap = document.querySelector(".dp-grid-wrap")
            const scrollTop = wrap?.scrollTop ?? 0
            renderModalBody()
            const nextWrap = document.querySelector(".dp-grid-wrap")
            if (nextWrap) nextWrap.scrollTop = scrollTop
            return
        }
        selectDeckValue(activeTarget, entry.value)
        closeDeckPicker()
    })

    const cover = createDeckCaseCover(entry)
    const cbar = createColorBar(entry.summary)
    const info = document.createElement("div")
    info.className = "deck-case-info"

    const title = document.createElement("div")
    title.className = "deck-case-title"
    title.textContent = entry.title

    const meta = document.createElement("div")
    meta.className = "deck-case-meta"
    meta.textContent = buildTypeMeta(entry.summary)

    info.append(title, meta)
    mainBtn.append(cover, cbar, info)
    card.appendChild(mainBtn)

    if (inScope) {
        const check = document.createElement("span")
        check.className = "deck-case-check"
        check.textContent = tr`✓ 候補`
        card.appendChild(check)
    }

    // 自作デッキには「表紙変更」「編集」の補助操作を添える（候補選択モードでは出さない）
    if (entry.kind === "custom" && pickerMode === "single") {
        const foot = document.createElement("div")
        foot.className = "deck-case-foot"
        const coverBtn = document.createElement("button")
        coverBtn.type = "button"
        coverBtn.className = "deck-case-subbtn"
        coverBtn.textContent = tr`表紙変更`
        coverBtn.addEventListener("click", () => {
            coverEditingDeck = entry
            renderModalBody()
        })
        const editLink = document.createElement("a")
        editLink.className = "deck-case-subbtn"
        editLink.href = `/deck.html?deck=${encodeURIComponent(entry.rawName)}`
        editLink.textContent = tr`編集する`
        foot.append(coverBtn, editLink)
        card.appendChild(foot)
    }

    return card
}

function renderModalGrid(container: HTMLElement, allEntries: DeckEntry[], selectedValue: string): void {
    const q = searchText.trim().toLowerCase()
    const filtered = allEntries.filter((e) => {
        if (activeTab === "custom" && e.kind !== "custom") return false
        if (activeTab === "starter" && e.kind !== "starter") return false
        if (activeColor !== null && !e.summary.colors.some((s) => s.color === activeColor && s.pct >= 15)) return false
        if (q !== "") {
            const ace = e.summary.aceCard ? `${e.summary.aceCard.name} ${cardName(e.summary.aceCard)}` : ""
            const hay = `${e.code} ${e.title} ${ace}`.toLowerCase()
            if (!hay.includes(q)) return false
        }
        return true
    })

    container.replaceChildren()
    if (filtered.length === 0) {
        const empty = document.createElement("div")
        empty.className = "dp-empty"
        empty.textContent = activeTab === "custom"
            ? tr`保存されたマイデッキがありません。「デッキを作る・直す」から作成できます。`
            : tr`条件に合うデッキが見つかりません。`
        container.appendChild(empty)
        return
    }

    // 環境区分（編）ごとの見出しで区分けする。見出しは古い順、「その他」は最後
    for (const group of groupByEra(filtered, (e) => e.eraIndex)) {
        const heading = document.createElement("div")
        heading.className = "dp-era-heading"
        heading.textContent = tr`${trText(group.heading)}（${group.items.length}）`
        container.appendChild(heading)
        const grid = document.createElement("div")
        grid.className = "dp-grid"
        for (const entry of group.items) grid.appendChild(createDeckCaseCard(entry, selectedValue))
        container.appendChild(grid)
    }
}

export function refreshLobbyDeckShowcase(): void {
    renderSelectedPreview()
    renderAiDeckTrigger()
    updateAiRandomScopeUI()
}

export function installLobbyDeckShowcase(): void {
    // 左レールに選択中デッキのグラフィカルプレビュー枠を差し込む
    const playerBar = document.querySelector(".lobby-player")
    const deckField = playerBar?.querySelector(".lobby-field-deck")
    if (playerBar && deckField && !document.getElementById("lobby-deck-showcase")) {
        const showcase = document.createElement("div")
        showcase.id = "lobby-deck-showcase"
        deckField.after(showcase)
    }

    // AI対戦欄にグラフィカル選択ボタンを差し込む
    const aiSelect = document.getElementById("ai-opp-deck-select")
    if (aiSelect) {
        aiSelect.setAttribute("aria-label", tr`AIのデッキ`)
        if (!document.getElementById("ai-deck-visual-btn")) {
            const btn = document.createElement("button")
            btn.type = "button"
            btn.id = "ai-deck-visual-btn"
            btn.addEventListener("click", () => openDeckPicker("ai-opp-deck-select"))
            aiSelect.after(btn)
        }
    }

    installAiDeckRandom()

    // 既存のセレクト変更・ストレージ変更・合言葉入力に追従する
    for (const id of ["deck-select", "ai-opp-deck-select"]) {
        document.getElementById(id)?.addEventListener("change", () => refreshLobbyDeckShowcase())
    }
    for (const box of document.querySelectorAll<HTMLInputElement>("input[data-show-starters]")) {
        box.addEventListener("change", () => refreshLobbyDeckShowcase())
    }

    refreshLobbyDeckShowcase()
}

// AI対戦欄の「ランダム対戦する」（#1281）。範囲（全区分／〜○○編／○○編のみ）を選んで押すと、
// その場で使用可能なデッキ（オリジナル40枚以上＋スタート）から抽選して対戦開始する。
// 押すまでデッキは決まっていないので、開始まで何のデッキか分からない。
// 編範囲とは別に「選択したデッキだけを相手にする」指定もできる（#1285）：
// 有効にするとデッキ棚のウィンドウで候補にチェックを付け、その集合からのみ抽選する。
// 設定は保存して次回も使う
function installAiDeckRandom(): void {
    const rangeSelect = document.getElementById("ai-deck-random-range") as HTMLSelectElement | null
    if (!rangeSelect || rangeSelect.dataset.installed) return
    rangeSelect.dataset.installed = "1"
    rangeSelect.setAttribute("aria-label", tr`ランダム対戦の範囲（環境区分）`)
    loadAiRandomScope()
    for (const opt of eraRangeOptions()) {
        const o = document.createElement("option")
        o.value = opt.value
        const parsed = parseEraRange(opt.value)
        o.textContent = parsed.kind === "all"
            ? tr`全区分`
            : parsed.kind === "upTo"
              ? tr`〜${trText(ERAS[parsed.eraIndex]!.heading)}`
              : tr`${trText(ERAS[parsed.eraIndex]!.heading)}のみ`
        rangeSelect.appendChild(o)
    }
    rangeSelect.value = eraRangeValue(parseEraRange(aiRandomScope.rangeValue))
    rangeSelect.addEventListener("change", () => {
        aiRandomScope.rangeValue = rangeSelect.value
        saveAiRandomScope()
        clearAiRandomNote()
        updateAiRandomScopeUI()
    })

    const bindCheck = (id: string, apply: (checked: boolean) => void) => {
        document.getElementById(id)?.addEventListener("change", (e) => {
            apply((e.target as HTMLInputElement).checked)
            saveAiRandomScope()
            clearAiRandomNote()
            updateAiRandomScopeUI()
        })
    }
    bindCheck("ai-random-selected-only", (checked) => {
        aiRandomScope.selectedOnly = checked
        // 有効にしたらデッキ棚のウィンドウを出して、そこで候補にチェックを付ける
        if (checked) openRandomScopePicker()
    })
    document.getElementById("ai-random-pick-btn")?.addEventListener("click", openRandomScopePicker)

    updateAiRandomScopeUI()
}

function clearAiRandomNote(): void {
    const note = document.getElementById("ai-deck-random-note")
    if (note) note.textContent = ""
}

// 範囲指定の表示を現在の設定・候補に合わせる（候補件数、選択件数、使えない指定の無効化）
function updateAiRandomScopeUI(): void {
    const rangeSelect = document.getElementById("ai-deck-random-range") as HTMLSelectElement | null
    if (!rangeSelect) return
    const setCheck = (id: string, checked: boolean, disabled: boolean) => {
        const box = document.getElementById(id) as HTMLInputElement | null
        if (!box) return
        box.checked = checked
        box.disabled = disabled
    }
    // 「選択したデッキだけ」のときは明示選択が候補のすべて。編範囲は効かないので無効化して見せる
    rangeSelect.disabled = aiRandomScope.selectedOnly
    setCheck("ai-random-selected-only", aiRandomScope.selectedOnly, false)
    const pickBtn = document.getElementById("ai-random-pick-btn")
    if (pickBtn) pickBtn.textContent = tr`候補デッキを選ぶ（${aiRandomScope.selectedValues.length}件選択中）`
    const count = document.getElementById("ai-deck-random-count")
    if (count) count.textContent = tr`候補 ${currentRandomCandidates().length}件`
}

// 「ランダム対戦する」を押したときに呼ぶ。範囲内から抽選したデッキ値を返す。
// 候補が無ければ開始せず、欄の下に理由が分かる表示を出して null を返す（セレクト・保存値は書き換えない）
export function pickRandomAiDeckValue(regulation: Regulation = NO_REGULATION): string | null {
    const note = document.getElementById("ai-deck-random-note")
    // 時代指定時は、その時代の禁止・制限を通るデッキだけから抽選する（判定は shared。#1292）
    const candidates = decksPassingRegulation(currentRandomCandidates(), regulation)
    const picked = pickRandomDeck(candidates, { kind: "all" }, "")
    if (!picked) {
        if (note) {
            note.textContent = !isNoRegulation(regulation)
                ? tr`${trMessage(regulationLabel(regulation))}を通るデッキが候補にありません`
                : aiRandomScope.selectedOnly
                  ? aiRandomScope.selectedValues.length === 0
                      ? tr`候補デッキが選ばれていません。「候補デッキを選ぶ」から選んでください`
                      : tr`選択したデッキに使えるものがありません（40枚未満・削除済みなど）`
                  : tr`この範囲に選べるデッキがありません`
        }
        return null
    }
    if (note) note.textContent = ""
    return picked.value
}
