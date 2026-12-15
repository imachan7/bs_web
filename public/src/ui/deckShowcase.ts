// PCロビー用のグラフィカル・デッキ選択（選択中デッキケースのプレビュー＋デッキ一覧モーダル＋表紙カード変更）
// 裏側の <select id="deck-select"> / <select id="ai-opp-deck-select"> と完全同期するため、既存の対戦開始処理は一切壊さない
import type { CardData, Color } from "../../../server/src/type"
import { COLOR_LABELS } from "../../../data/constants"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { CUSTOM_DECK_PREFIX, HIDDEN_RANDOM_DECK_LABEL, HIDDEN_RANDOM_DECK_VALUE, deckRecipes, loadSavedDecks, showStarterDecks } from "./lobby"
import { getDeckCover, parseStarterLabel, setDeckCover, summarizeDeck, SYMBOL_IMG, type DeckVisualSummary } from "./deckVisuals"
import { deckEraIndex, decksInEraRange, eraLabel, eraRangeOptions, groupByEra, parseEraRange, pickRandomDeck, type EraRange } from "../deckEra"

type TargetSelectId = "deck-select" | "ai-opp-deck-select"
type PickerTab = "all" | "custom" | "starter"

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
let activeTab: PickerTab = "all"
let activeColor: Color | null = null
let searchText = ""
let coverEditingDeck: DeckEntry | null = null
// AIデッキ「開始まで不明ランダム」（#1281）。有効中は抽選せず、開始時に resolveAiDeckValueForStart が引く
let hiddenRandomActive = false
let hiddenRandomPrevValue = ""

const COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

export function setShowcaseCards(cards: CardData[]): void {
    cardMap = new Map(cards.map((c) => [c.cardId, c]))
}

function lookupCard(cardId: string): CardData | undefined {
    return cardMap.get(cardId)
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
            code: "マイデッキ",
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
                summary: summarizeDeck(recipe.cards, lookupCard),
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
    if (s.types.spirit > 0) parts.push(`スピ ${s.types.spirit}`)
    if (s.types.ultimate > 0) parts.push(`アル ${s.types.ultimate}`)
    if (s.types.brave > 0) parts.push(`ブレ ${s.types.brave}`)
    if (s.types.nexus > 0) parts.push(`ネク ${s.types.nexus}`)
    if (s.types.magic > 0) parts.push(`マジ ${s.types.magic}`)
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

    const era = document.createElement("span")
    era.className = "deck-case-era"
    era.textContent = eraLabel(entry.eraIndex)
    era.title = "環境区分（入っているカードのうち最も新しい編）"
    topRow.appendChild(era)

    const count = document.createElement("span")
    count.className = `deck-case-count${summary.valid ? "" : " invalid"}`
    count.textContent = summary.valid ? `${summary.total}枚` : `${summary.total}枚（不足）`
    topRow.appendChild(count)
    cover.appendChild(topRow)

    // バトスピ属性シンボル群
    const syms = document.createElement("div")
    syms.className = "deck-case-symbols"
    for (const slice of summary.colors.slice(0, 3)) {
        const icon = document.createElement("img")
        icon.src = SYMBOL_IMG[slice.color]
        icon.alt = COLOR_LABELS[slice.color]
        icon.title = `${COLOR_LABELS[slice.color]} ${slice.pct}%`
        syms.appendChild(icon)
    }
    cover.appendChild(syms)

    // 切り札ラベル＆カード名
    if (summary.aceCard) {
        const ace = document.createElement("div")
        ace.className = "deck-case-ace"
        const aceTag = document.createElement("span")
        aceTag.className = "deck-case-ace-tag"
        aceTag.textContent = summary.isManualCover ? "表紙" : "切り札"
        const aceName = document.createElement("span")
        aceName.className = "deck-case-ace-name"
        aceName.textContent = summary.aceCard.name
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
        seg.title = `${COLOR_LABELS[s.color]} ${s.count}枚 (${s.pct}%)`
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
        empty.textContent = "デッキを読み込み中…"
        host.appendChild(empty)
        return
    }

    const card = document.createElement("button")
    card.type = "button"
    card.className = "deck-showcase-card"
    card.title = "クリックしてデッキ一覧から選ぶ"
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
    action.textContent = "デッキを変更する ▸"
    body.append(title, meta, action)

    card.append(cover, cbar, body)
    host.appendChild(card)
}

// AI対戦欄の相手デッキ選択プレビューボタンを更新
function renderAiDeckTrigger(): void {
    const btn = document.getElementById("ai-deck-visual-btn")
    const select = document.getElementById("ai-opp-deck-select") as HTMLSelectElement | null
    if (!btn || !select) return
    btn.replaceChildren()
    if (hiddenRandomActive) {
        const dot = document.createElement("span")
        dot.className = "ai-deck-dot"
        dot.style.background = "var(--text-muted, #888)"
        const era = document.createElement("span")
        era.className = "ai-deck-era"
        era.textContent = hiddenRandomRangeLabel()
        const name = document.createElement("span")
        name.className = "ai-deck-name"
        name.textContent = "？？？"
        const arrow = document.createElement("span")
        arrow.className = "ai-deck-arrow"
        arrow.textContent = "▾"
        btn.append(dot, era, name, arrow)
        return
    }
    const entries = collectEntries("ai-opp-deck-select")
    const current = entries.find((e) => e.value === select.value) ?? entries[0]
    if (!current) {
        btn.textContent = "AIのデッキを選ぶ"
        return
    }
    const dot = document.createElement("span")
    dot.className = "ai-deck-dot"
    dot.style.background = `var(--c-${current.summary.primaryColor})`
    const code = document.createElement("span")
    code.className = "ai-deck-code"
    code.textContent = current.code
    const era = document.createElement("span")
    era.className = "ai-deck-era"
    era.textContent = eraLabel(current.eraIndex)
    const name = document.createElement("span")
    name.className = "ai-deck-name"
    name.textContent = current.title
    const arrow = document.createElement("span")
    arrow.className = "ai-deck-arrow"
    arrow.textContent = "▾"
    btn.append(dot, code, era, name, arrow)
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
    modal.setAttribute("aria-label", "デッキ選択")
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
    coverEditingDeck = null
    const entries = collectEntries(targetId)
    const hasCustom = entries.some((e) => e.kind === "custom")
    if (!hasCustom && activeTab === "custom") activeTab = "all"
    const backdrop = ensureModal()
    backdrop.classList.remove("hidden")
    renderModalBody()
}

function closeDeckPicker(): void {
    coverEditingDeck = null
    document.getElementById("pc-deck-picker-backdrop")?.classList.add("hidden")
}

function renderCoverPicker(modal: HTMLElement, entry: DeckEntry): void {
    const head = document.createElement("div")
    head.className = "dp-head"
    const title = document.createElement("div")
    title.className = "dp-title"
    title.textContent = `表紙カードを選ぶ：${entry.title}`
    const actions = document.createElement("div")
    actions.className = "dp-head-actions"

    const resetBtn = document.createElement("button")
    resetBtn.type = "button"
    resetBtn.className = "dp-btn"
    resetBtn.textContent = "自動選出に戻す"
    resetBtn.addEventListener("click", () => {
        setDeckCover(entry.rawName, null)
        coverEditingDeck = null
        refreshLobbyDeckShowcase()
        renderModalBody()
    })

    const backBtn = document.createElement("button")
    backBtn.type = "button"
    backBtn.className = "dp-btn"
    backBtn.textContent = "一覧に戻る"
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
            img.alt = item.card.name
            img.loading = "lazy"
            img.onload = () => tile.classList.add("has-art")
            img.onerror = () => img.remove()
            tile.appendChild(img)
        }
        const label = document.createElement("div")
        label.className = "dp-cover-label"
        label.textContent = `${item.card.name}（×${item.count}）`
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
    title.textContent = activeTarget === "ai-opp-deck-select" ? "AIのデッキを選ぶ" : "使用するデッキを選ぶ"

    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.className = "dp-close"
    closeBtn.textContent = "閉じる"
    closeBtn.addEventListener("click", closeDeckPicker)
    head.append(title, closeBtn)

    // ツールバー（タブ・色絞り込み・検索）
    const tools = document.createElement("div")
    tools.className = "dp-tools"

    const tabs = document.createElement("div")
    tabs.className = "dp-tabs"
    const tabDefs: [PickerTab, string][] = [
        ["all", `すべて（${entries.length}）`],
        ["custom", `マイデッキ（${customCount}）`],
        ["starter", `構築済み（${starterCount}）`],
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
        b.textContent = COLOR_LABELS[c]
        b.addEventListener("click", () => {
            activeColor = activeColor === c ? null : c
            renderModalBody()
        })
        colors.appendChild(b)
    }

    const search = document.createElement("input")
    search.type = "search"
    search.className = "dp-search"
    search.placeholder = "デッキ名・切り札で検索"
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
    const card = document.createElement("div")
    card.className = `deck-case${entry.value === selectedValue ? " is-selected" : ""}${entry.summary.valid ? "" : " is-invalid"}`

    const mainBtn = document.createElement("button")
    mainBtn.type = "button"
    mainBtn.className = "deck-case-select"
    mainBtn.disabled = !entry.summary.valid
    mainBtn.addEventListener("click", () => {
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

    // 自作デッキには「表紙変更」「編集」の補助操作を添える
    if (entry.kind === "custom") {
        const foot = document.createElement("div")
        foot.className = "deck-case-foot"
        const coverBtn = document.createElement("button")
        coverBtn.type = "button"
        coverBtn.className = "deck-case-subbtn"
        coverBtn.textContent = "表紙変更"
        coverBtn.addEventListener("click", () => {
            coverEditingDeck = entry
            renderModalBody()
        })
        const editLink = document.createElement("a")
        editLink.className = "deck-case-subbtn"
        editLink.href = `/deck.html?deck=${encodeURIComponent(entry.rawName)}`
        editLink.textContent = "編集する"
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
            const hay = `${e.code} ${e.title} ${e.summary.aceCard?.name ?? ""}`.toLowerCase()
            if (!hay.includes(q)) return false
        }
        return true
    })

    container.replaceChildren()
    if (filtered.length === 0) {
        const empty = document.createElement("div")
        empty.className = "dp-empty"
        empty.textContent = activeTab === "custom"
            ? "保存されたマイデッキがありません。「デッキを作る・直す」から作成できます。"
            : "条件に合うデッキが見つかりません。"
        container.appendChild(empty)
        return
    }

    // 環境区分（編）ごとの見出しで区分けする。見出しは古い順、「その他」は最後
    for (const group of groupByEra(filtered, (e) => e.eraIndex)) {
        const heading = document.createElement("div")
        heading.className = "dp-era-heading"
        heading.textContent = `${group.heading}（${group.items.length}）`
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
    if (aiSelect && !document.getElementById("ai-deck-visual-btn")) {
        const btn = document.createElement("button")
        btn.type = "button"
        btn.id = "ai-deck-visual-btn"
        btn.addEventListener("click", () => openDeckPicker("ai-opp-deck-select"))
        aiSelect.after(btn)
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

// AI対戦欄の「開始まで不明ランダム」（#1281）。範囲（全区分／〜○○編／○○編のみ）を選んで押すと
// 不明ランダムが有効になり、実際のデッキは対戦開始時に抽選する。有効中はケース・セレクト・
// 保存値のどこにも実際のデッキ名を出さない。もう一度押すか手動で選び直すと解除される
function hiddenRandomRange(): EraRange {
    const rangeSelect = document.getElementById("ai-deck-random-range") as HTMLSelectElement | null
    return parseEraRange(rangeSelect?.value ?? "all")
}

function hiddenRandomRangeLabel(): string {
    const rangeSelect = document.getElementById("ai-deck-random-range") as HTMLSelectElement | null
    return rangeSelect?.selectedOptions[0]?.textContent ?? "全区分"
}

function hiddenRandomCandidates(): DeckEntry[] {
    const range = hiddenRandomRange()
    return decksInEraRange(collectEntries("ai-opp-deck-select").filter((e) => e.summary.valid), range)
}

function updateHiddenRandomUi(noteText?: string): void {
    const randomBtn = document.getElementById("ai-deck-random-btn") as HTMLButtonElement | null
    const note = document.getElementById("ai-deck-random-note")
    if (randomBtn) {
        randomBtn.setAttribute("aria-pressed", hiddenRandomActive ? "true" : "false")
        randomBtn.classList.toggle("is-active", hiddenRandomActive)
    }
    if (note && noteText !== undefined) note.textContent = noteText
    refreshLobbyDeckShowcase()
}

function removeHiddenRandomOption(select: HTMLSelectElement): void {
    for (const o of Array.from(select.options)) if (o.value === HIDDEN_RANDOM_DECK_VALUE) o.remove()
}

function setHiddenRandom(on: boolean): void {
    const select = document.getElementById("ai-opp-deck-select") as HTMLSelectElement | null
    if (!select) return
    if (on) {
        const count = hiddenRandomCandidates().length
        if (count === 0) {
            updateHiddenRandomUi("この範囲に選べるデッキがありません")
            return
        }
        if (!hiddenRandomActive) hiddenRandomPrevValue = select.value
        hiddenRandomActive = true
        if (!Array.from(select.options).some((o) => o.value === HIDDEN_RANDOM_DECK_VALUE)) {
            const option = document.createElement("option")
            option.value = HIDDEN_RANDOM_DECK_VALUE
            option.textContent = HIDDEN_RANDOM_DECK_LABEL
            select.prepend(option)
        }
        // change は発火させない（保存値に実際のデッキも目印も残さない）
        select.value = HIDDEN_RANDOM_DECK_VALUE
        updateHiddenRandomUi(`対戦開始時に抽選します（候補${count}件）。もう一度押すかデッキを選び直すと解除されます`)
    } else {
        const wasActive = hiddenRandomActive
        hiddenRandomActive = false
        if (wasActive && select.value === HIDDEN_RANDOM_DECK_VALUE) {
            const restore = Array.from(select.options).find((o) => o.value === hiddenRandomPrevValue && !o.disabled)
            select.value = restore?.value ?? Array.from(select.options).find((o) => !o.disabled && o.value !== HIDDEN_RANDOM_DECK_VALUE)?.value ?? ""
        }
        removeHiddenRandomOption(select)
        updateHiddenRandomUi("")
    }
}

// 対戦開始時に呼ぶ。不明ランダム有効中はその場で抽選してデッキ値を返し（セレクト・保存値は書き換えない）、
// 候補が無ければ null。無効中はセレクトの現在値をそのまま返す
export function resolveAiDeckValueForStart(): string | null {
    const select = document.getElementById("ai-opp-deck-select") as HTMLSelectElement | null
    if (!hiddenRandomActive) {
        const value = select?.value ?? null
        return value === HIDDEN_RANDOM_DECK_VALUE ? null : value
    }
    const picked = pickRandomDeck(hiddenRandomCandidates(), { kind: "all" }, "")
    if (!picked) {
        updateHiddenRandomUi("この範囲に選べるデッキがありません")
        return null
    }
    return picked.value
}

function installAiDeckRandom(): void {
    const rangeSelect = document.getElementById("ai-deck-random-range") as HTMLSelectElement | null
    const randomBtn = document.getElementById("ai-deck-random-btn") as HTMLButtonElement | null
    if (!rangeSelect || !randomBtn || rangeSelect.dataset.installed) return
    rangeSelect.dataset.installed = "1"
    for (const opt of eraRangeOptions()) {
        const o = document.createElement("option")
        o.value = opt.value
        o.textContent = opt.label
        rangeSelect.appendChild(o)
    }
    randomBtn.addEventListener("click", () => setHiddenRandom(!hiddenRandomActive))
    rangeSelect.addEventListener("change", () => {
        if (!hiddenRandomActive) return
        const count = hiddenRandomCandidates().length
        if (count === 0) {
            // 開始時に失敗しないよう、候補0件の範囲へ変えた時点で解除して知らせる
            setHiddenRandom(false)
            updateHiddenRandomUi("この範囲に選べるデッキがありません")
            return
        }
        updateHiddenRandomUi(`対戦開始時に抽選します（候補${count}件）。もう一度押すかデッキを選び直すと解除されます`)
    })
    // 手動でデッキを選び直したら不明ランダムは解除（目印への変更は自分でやった分なので除く）
    document.getElementById("ai-opp-deck-select")?.addEventListener("change", (e) => {
        const select = e.target as HTMLSelectElement
        if (hiddenRandomActive && select.value !== HIDDEN_RANDOM_DECK_VALUE) {
            hiddenRandomActive = false
            removeHiddenRandomOption(select)
            updateHiddenRandomUi("")
        }
    })
}
