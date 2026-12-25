// ロビーの「対戦の条件」選択（から・まで・禁止・制限）と一覧モーダル（#1292・#1483。設計は docs/design/BANLIST_ERA.md）
import { ERAS } from "../../../shared/deckEra"
import { cardName, tr, trText } from "../../../shared/i18n"
import { renderBanTimeline, type BanHistoryView } from "./banTimeline"
import { banlistsFromApi, eraHasBanlist, NO_REGULATION, parseRegulation, setBanlists, type Regulation } from "../../../shared/rules/regulation"
import { cardLargeShown, hideEffectTooltip, showCardLarge } from "./tooltip"

const REGULATION_STORAGE_KEY = "bsweb:regulation"
const KERUBEROTH_CARD_ID = "BS02-063"

export interface BanlistCardEntry {
    name: string
    cardIds: string[]
}

export interface BanlistEraData {
    era: number
    heading: string
    rev: number
    from: string
    to: string
    banned: BanlistCardEntry[]
    limit1: BanlistCardEntry[]
    limit20: BanlistCardEntry[]
}

let banlistEras: BanlistEraData[] = []
let banHistory: BanHistoryView | null = null
let timelineOpen = false
let selectedRegulation: Regulation = NO_REGULATION
let activePreviewCardId: string | null = null

function readStore(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

function writeStore(key: string, value: string): void {
    try {
        localStorage.setItem(key, value)
    } catch {
        // 保存できない環境では画面を開いている間だけ保持する
    }
}

// 保存は新しい形の JSON。古い "none"・"era:<n>" も parseRegulation を通して新しい形に読み替える（#1483）
function encodeRegulation(reg: Regulation): string {
    return JSON.stringify(reg)
}

function decodeRegulation(raw: string | null): Regulation {
    if (!raw) return NO_REGULATION
    if (raw === "none") {
        const parsed = parseRegulation({ kind: "none" })
        return "regulation" in parsed ? parsed.regulation : NO_REGULATION
    }
    const legacyEra = /^era:(\d+)$/.exec(raw)
    if (legacyEra) {
        const parsed = parseRegulation({ kind: "era", era: Number(legacyEra[1]) })
        return "regulation" in parsed ? parsed.regulation : NO_REGULATION
    }
    try {
        const parsed = parseRegulation(JSON.parse(raw))
        return "regulation" in parsed ? parsed.regulation : NO_REGULATION
    } catch {
        return NO_REGULATION
    }
}

function parseRows(rows: unknown): BanlistCardEntry[] {
    if (!Array.isArray(rows)) return []
    return rows.flatMap((r) => {
        const obj = r as { name?: unknown; cardIds?: unknown }
        if (typeof obj?.name !== "string") return []
        const cardIds = Array.isArray(obj.cardIds)
            ? obj.cardIds.filter((id): id is string => typeof id === "string")
            : []
        return [{ name: obj.name, cardIds }]
    })
}

// GET /api/banlist の応答を受け取り、一覧表示用データと shared の判定データの両方を更新する
export function setBanlistApiData(data: unknown): void {
    banHistory = (data as { history?: BanHistoryView } | null)?.history ?? null
    setBanlists(banlistsFromApi(data))
    const eras = (data as { eras?: unknown })?.eras
    if (!Array.isArray(eras)) {
        banlistEras = []
        return
    }
    banlistEras = eras.flatMap((e) => {
        const row = e as {
            era?: unknown
            heading?: unknown
            rev?: unknown
            from?: unknown
            to?: unknown
            banned?: unknown
            limit1?: unknown
            limit20?: unknown
        }
        if (typeof row?.era !== "number" || typeof row.rev !== "number") return []
        return [{
            era: row.era,
            heading: typeof row.heading === "string" ? row.heading : (ERAS[row.era]?.heading ?? ""),
            rev: row.rev,
            from: typeof row.from === "string" ? row.from : "",
            to: typeof row.to === "string" ? row.to : "",
            banned: parseRows(row.banned),
            limit1: parseRows(row.limit1),
            limit20: parseRows(row.limit20),
        }]
    })
    // 「あり」の選択肢に改定の回を出すため、読み込み後に描き直す
    if (regulationControlEls()) syncRegulationControls(currentRegulation())
}

function parseEraSelectValue(value: string): number | null {
    if (value === "") return null
    const n = Number(value)
    return Number.isInteger(n) && n >= 0 && n < ERAS.length ? n : null
}

function regulationControlEls(): {
    fromSel: HTMLSelectElement
    toSel: HTMLSelectElement
    banlistSel: HTMLSelectElement
    note: HTMLElement | null
} | null {
    const fromSel = document.getElementById("regulation-from") as HTMLSelectElement | null
    const toSel = document.getElementById("regulation-to") as HTMLSelectElement | null
    const banlistSel = document.getElementById("regulation-banlist") as HTMLSelectElement | null
    if (!fromSel || !toSel || !banlistSel) return null
    return { fromSel, toSel, banlistSel, note: document.getElementById("regulation-banlist-note") }
}

function populateEraSelect(select: HTMLSelectElement): void {
    select.replaceChildren()
    const noneOpt = document.createElement("option")
    noneOpt.value = ""
    noneOpt.textContent = tr`指定なし`
    select.appendChild(noneOpt)
    ERAS.forEach((era, i) => {
        const opt = document.createElement("option")
        opt.value = String(i)
        opt.textContent = trText(era.heading)
        select.appendChild(opt)
    })
}

function readRegulationFromControls(): Regulation | null {
    const els = regulationControlEls()
    if (!els || els.fromSel.options.length === 0 || els.toSel.options.length === 0) return null
    const from = parseEraSelectValue(els.fromSel.value)
    const to = parseEraSelectValue(els.toSel.value)
    const banlist = to !== null && eraHasBanlist(to) && els.banlistSel.value === "1"
    const parsed = parseRegulation({ from, to, banlist })
    return "regulation" in parsed ? parsed.regulation : selectedRegulation
}

function syncRegulationControls(reg: Regulation): void {
    const els = regulationControlEls()
    if (!els) return
    els.fromSel.value = reg.from === null ? "" : String(reg.from)
    els.toSel.value = reg.to === null ? "" : String(reg.to)
    // from > to になる時代は選べなくする
    for (const opt of Array.from(els.fromSel.options)) {
        if (opt.value === "") {
            opt.disabled = false
            continue
        }
        opt.disabled = reg.to !== null && Number(opt.value) > reg.to
    }
    for (const opt of Array.from(els.toSel.options)) {
        if (opt.value === "") {
            opt.disabled = false
            continue
        }
        opt.disabled = reg.from !== null && Number(opt.value) < reg.from
    }
    const canBanlist = reg.to !== null && eraHasBanlist(reg.to)
    // 「あり」で使う改定は「まで」の時代のもの。どの時代の禁止・制限かを選択肢の文で見せる（2026-12-18 ユーザー「わかりやすく」）
    const yesOpt = els.banlistSel.querySelector<HTMLOptionElement>('option[value="1"]')
    if (yesOpt) {
        const heading = reg.to === null ? undefined : ERAS[reg.to]?.heading
        const rev = banlistEras.find((e) => e.era === reg.to)?.rev
        yesOpt.textContent = heading ? tr`あり（${trText(heading)}）` : tr`あり`
    }
    els.banlistSel.disabled = !canBanlist
    els.banlistSel.value = canBanlist && reg.banlist ? "1" : "0"
    if (els.note) {
        if (canBanlist && reg.banlist) {
            const heading = trText(ERAS[reg.to]?.heading ?? "")
            const rev = banlistEras.find((e) => e.era === reg.to)?.rev
            els.note.textContent = rev
                ? tr`${heading}の終わり（第${rev}回の改定）の禁止・制限を使います`
                : tr`${heading}の終わりの禁止・制限を使います`
            els.note.classList.remove("hidden")
        } else if (canBanlist) {
            els.note.textContent = ""
            els.note.classList.add("hidden")
        } else {
            els.note.textContent = reg.to === null ? tr`「まで」を選ぶと禁止・制限を指定できます` : tr`${trText(ERAS[reg.to]?.heading ?? "")}の禁止・制限の一覧はまだありません`
            els.note.classList.remove("hidden")
        }
    }
}

export function currentRegulation(): Regulation {
    return readRegulationFromControls() ?? selectedRegulation
}

export function installRegulationUi(): void {
    const els = regulationControlEls()
    if (els && !els.fromSel.dataset.installed) {
        els.fromSel.dataset.installed = "1"
        els.fromSel.setAttribute("aria-label", tr`開始時代（から）`)
        els.toSel.setAttribute("aria-label", tr`終了時代（まで）`)
        els.banlistSel.setAttribute("aria-label", tr`禁止・制限`)
        populateEraSelect(els.fromSel)
        populateEraSelect(els.toSel)
        selectedRegulation = decodeRegulation(readStore(REGULATION_STORAGE_KEY))
        syncRegulationControls(selectedRegulation)

        const onChange = () => {
            const from = parseEraSelectValue(els.fromSel.value)
            const to = parseEraSelectValue(els.toSel.value)
            // 「まで」が指定なしなら禁止・制限はなしに固定。from > to は disabled で防ぐが万一も補正する
            const nextRaw =
                from !== null && to !== null && from > to
                    ? selectedRegulation
                    : to === null
                      ? { from, to: null, banlist: false }
                      : { from, to, banlist: els.banlistSel.value === "1" }
            const parsed = parseRegulation(nextRaw)
            selectedRegulation = "regulation" in parsed ? parsed.regulation : NO_REGULATION
            syncRegulationControls(selectedRegulation)
            writeStore(REGULATION_STORAGE_KEY, encodeRegulation(selectedRegulation))
        }
        els.fromSel.addEventListener("change", onChange)
        els.toSel.addEventListener("change", onChange)
        els.banlistSel.addEventListener("change", onChange)
    }

    const listBtn = document.getElementById("regulation-list-btn")
    if (listBtn && !listBtn.dataset.installed) {
        listBtn.dataset.installed = "1"
        listBtn.addEventListener("click", () => openBanlistModal())
    }
}

function formatDate(iso: string): string {
    return iso.replace(/-/g, "/")
}

function formatPeriodMeta(data: BanlistEraData): string {
    const period = data.from && data.to ? tr`${formatDate(data.from)}〜${formatDate(data.to)}` : ""
    return period ? tr`${period}・第${data.rev}回改定` : tr`第${data.rev}回改定`
}

function hidePreview(): void {
    activePreviewCardId = null
    hideEffectTooltip()
}

function createCardButton(name: string, cardId: string | undefined): HTMLButtonElement {
    const btn = document.createElement("button")
    btn.type = "button"
    btn.className = "bl-card-btn"
    btn.textContent = cardId ? cardName({ cardId, name }) : name
    if (cardId) {
        btn.dataset.cardId = cardId
        btn.addEventListener("click", (e) => {
            e.stopPropagation()
            if (cardLargeShown() && activePreviewCardId === cardId) {
                hidePreview()
                return
            }
            activePreviewCardId = cardId
            showCardLarge(btn)
        })
    } else {
        btn.disabled = true
    }
    return btn
}

function createSection(headingText: string, rows: readonly BanlistCardEntry[]): HTMLElement {
    const sec = document.createElement("section")
    sec.className = "bl-section"
    const h = document.createElement("h3")
    h.className = "bl-section-head"
    h.textContent = tr`${headingText}（${rows.length}）`
    sec.appendChild(h)

    if (rows.length === 0) {
        const empty = document.createElement("p")
        empty.className = "bl-empty"
        empty.textContent = tr`なし`
        sec.appendChild(empty)
        return sec
    }

    const list = document.createElement("div")
    list.className = "bl-card-list"
    for (const row of rows) {
        list.appendChild(createCardButton(row.name, row.cardIds[0]))
    }
    sec.appendChild(list)
    return sec
}

function ensureModal(): HTMLDivElement {
    let backdrop = document.getElementById("banlist-modal-backdrop") as HTMLDivElement | null
    if (backdrop) return backdrop

    backdrop = document.createElement("div")
    backdrop.id = "banlist-modal-backdrop"
    backdrop.className = "hidden"
    backdrop.addEventListener("click", (e) => {
        if (e.target !== backdrop) return
        if (cardLargeShown()) {
            hidePreview()
            return
        }
        closeBanlistModal()
    })

    const modal = document.createElement("div")
    modal.id = "banlist-modal"
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-label", tr`禁止・制限一覧`)
    modal.addEventListener("click", (e) => {
        if (!(e.target as HTMLElement).closest(".bl-card-btn")) hidePreview()
    })
    backdrop.appendChild(modal)

    document.body.appendChild(backdrop)
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape" || backdrop!.classList.contains("hidden")) return
        if (cardLargeShown()) {
            hidePreview()
            return
        }
        closeBanlistModal()
    })
    return backdrop
}

export function openBanlistModal(): void {
    const backdrop = ensureModal()
    const modal = document.getElementById("banlist-modal")
    if (!modal) return
    hidePreview()

    const reg = currentRegulation()
    const head = document.createElement("div")
    head.className = "bl-head"

    const titleWrap = document.createElement("div")
    titleWrap.className = "bl-title-wrap"

    const title = document.createElement("div")
    title.className = "bl-title"

    const meta = document.createElement("div")
    meta.className = "bl-meta"

    const closeTop = document.createElement("button")
    closeTop.type = "button"
    closeTop.className = "bl-close-top"
    closeTop.setAttribute("aria-label", tr`閉じる`)
    closeTop.textContent = "×"
    closeTop.addEventListener("click", closeBanlistModal)

    const body = document.createElement("div")
    body.className = "bl-body"

    const tabs = banHistory === null ? null : createTabs()
    if (timelineOpen && banHistory !== null) {
        title.textContent = tr`禁止・制限の年表`
        meta.textContent = tr`発売日と、改定で入ったカード・外れたカード`
    } else if (reg.to === null) {
        title.textContent = tr`制限なし`
        meta.textContent = tr`現行の通常ルール`
        const note = document.createElement("p")
        note.className = "bl-note"
        note.textContent = tr`禁止：${cardName({ cardId: KERUBEROTH_CARD_ID, name: "冥犬ケルル・ベロス" })}のみ、制限なし`
        body.appendChild(note)
        const list = document.createElement("div")
        list.className = "bl-card-list"
        list.appendChild(createCardButton("冥犬ケルル・ベロス", KERUBEROTH_CARD_ID))
        body.appendChild(list)
    } else {
        const era = banlistEras.find((e) => e.era === reg.to)
        const rawHeading = era?.heading ?? ERAS[reg.to]?.heading
        const heading = rawHeading ? trText(rawHeading) : tr`時代指定`
        title.textContent = heading
        if (era) {
            meta.textContent = formatPeriodMeta(era)
            body.appendChild(createSection(tr`禁止`, era.banned))
            body.appendChild(createSection(tr`制限＜1＞`, era.limit1))
            if (era.limit20.length > 0) body.appendChild(createSection(tr`制限＜20＞`, era.limit20))
        } else {
            meta.textContent = ""
            const empty = document.createElement("p")
            empty.className = "bl-note"
            empty.textContent = eraHasBanlist(reg.to) ? tr`${heading}の禁止・制限データを読み込めませんでした` : tr`${heading}の禁止・制限の一覧はまだありません`
            body.appendChild(empty)
        }
    }

    titleWrap.append(title)
    if (meta.textContent) titleWrap.append(meta)
    if (tabs) titleWrap.append(tabs)
    head.append(titleWrap, closeTop)

    // スマホでは片手で届く画面下側に閉じるボタンを置く（CLAUDE.md「UI の原則」）
    const foot = document.createElement("div")
    foot.className = "bl-foot"
    const closeBottom = document.createElement("button")
    closeBottom.type = "button"
    closeBottom.className = "bl-close-bottom"
    closeBottom.setAttribute("aria-label", tr`閉じる`)
    closeBottom.textContent = "×"
    closeBottom.addEventListener("click", closeBanlistModal)
    foot.appendChild(closeBottom)

    modal.replaceChildren(head, body, foot)
    backdrop.classList.remove("hidden")
    // 開いてから描く（選んでいる時代の見出しまで送るのに、場所が決まっている必要がある）
    if (timelineOpen && banHistory !== null) renderBanTimeline(body, banHistory, reg.to, createCardButton)
}

function createTabs(): HTMLElement {
    const wrap = document.createElement("div")
    wrap.className = "bl-tabs"
    for (const [text, timeline] of [[tr`この時代の一覧`, false], [tr`年表`, true]] as const) {
        const b = document.createElement("button")
        b.type = "button"
        b.textContent = text
        b.setAttribute("aria-pressed", String(timelineOpen === timeline))
        b.addEventListener("click", () => {
            timelineOpen = timeline
            openBanlistModal()
        })
        wrap.append(b)
    }
    return wrap
}

export function closeBanlistModal(): void {
    hidePreview()
    document.getElementById("banlist-modal-backdrop")?.classList.add("hidden")
}
