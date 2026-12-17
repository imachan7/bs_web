// ロビーの「禁止・制限」選択と一覧モーダル（#1292。設計は docs/design/BANLIST_ERA.md）
import { ERAS } from "../../../shared/deckEra"
import { banlistsFromApi, isNoRegulation, NO_REGULATION, setBanlists, type Regulation } from "../../../shared/rules/regulation"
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
}

let banlistEras: BanlistEraData[] = []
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

// 保存文字列は今のまま（"none" / "era:<n>"）。時代1つの選択は to＝その時代・banlist ありとして送る（#1483。画面は後で広げる）
function encodeRegulation(reg: Regulation): string {
    return isNoRegulation(reg) ? "none" : `era:${reg.to}`
}

function decodeRegulation(raw: string | null): Regulation {
    if (!raw || raw === "none") return NO_REGULATION
    const m = /^era:(\d+)$/.exec(raw)
    if (!m) return NO_REGULATION
    const era = Number(m[1])
    if (Number.isInteger(era) && era >= 0 && era < ERAS.length) return { from: null, to: era, banlist: true }
    return NO_REGULATION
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
        }]
    })
}

export function currentRegulation(): Regulation {
    const select = document.getElementById("regulation-select") as HTMLSelectElement | null
    if (select && select.options.length > 0) return decodeRegulation(select.value)
    return selectedRegulation
}

export function installRegulationUi(): void {
    const select = document.getElementById("regulation-select") as HTMLSelectElement | null
    if (select && !select.dataset.installed) {
        select.dataset.installed = "1"
        select.replaceChildren()
        const noneOpt = document.createElement("option")
        noneOpt.value = "none"
        noneOpt.textContent = "制限なし"
        select.appendChild(noneOpt)
        ERAS.forEach((era, i) => {
            const opt = document.createElement("option")
            opt.value = `era:${i}`
            opt.textContent = era.heading
            select.appendChild(opt)
        })
        selectedRegulation = decodeRegulation(readStore(REGULATION_STORAGE_KEY))
        select.value = encodeRegulation(selectedRegulation)
        select.addEventListener("change", () => {
            selectedRegulation = decodeRegulation(select.value)
            writeStore(REGULATION_STORAGE_KEY, encodeRegulation(selectedRegulation))
        })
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
    const period = data.from && data.to ? `${formatDate(data.from)}〜${formatDate(data.to)}` : ""
    const rev = `第${data.rev}回改定`
    return period ? `${period}・${rev}` : rev
}

function hidePreview(): void {
    activePreviewCardId = null
    hideEffectTooltip()
}

function createCardButton(name: string, cardId: string | undefined): HTMLButtonElement {
    const btn = document.createElement("button")
    btn.type = "button"
    btn.className = "bl-card-btn"
    btn.textContent = name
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
    h.textContent = `${headingText}（${rows.length}）`
    sec.appendChild(h)

    if (rows.length === 0) {
        const empty = document.createElement("p")
        empty.className = "bl-empty"
        empty.textContent = "なし"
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
    modal.setAttribute("aria-label", "禁止・制限一覧")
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
    closeTop.setAttribute("aria-label", "閉じる")
    closeTop.textContent = "×"
    closeTop.addEventListener("click", closeBanlistModal)

    const body = document.createElement("div")
    body.className = "bl-body"

    if (isNoRegulation(reg)) {
        title.textContent = "制限なし"
        meta.textContent = "現行の通常ルール"
        const note = document.createElement("p")
        note.className = "bl-note"
        note.textContent = "禁止：冥犬ケルル・ベロスのみ、制限なし"
        body.appendChild(note)
        const list = document.createElement("div")
        list.className = "bl-card-list"
        list.appendChild(createCardButton("冥犬ケルル・ベロス", KERUBEROTH_CARD_ID))
        body.appendChild(list)
    } else {
        const era = banlistEras.find((e) => e.era === reg.to)
        const heading = era?.heading ?? (reg.to === null ? undefined : ERAS[reg.to]?.heading) ?? "時代指定"
        title.textContent = heading
        if (era) {
            meta.textContent = formatPeriodMeta(era)
            body.appendChild(createSection("禁止", era.banned))
            body.appendChild(createSection("制限＜1＞", era.limit1))
        } else {
            meta.textContent = ""
            const empty = document.createElement("p")
            empty.className = "bl-note"
            empty.textContent = `${heading}の禁止・制限データを読み込めませんでした`
            body.appendChild(empty)
        }
    }

    titleWrap.append(title)
    if (meta.textContent) titleWrap.append(meta)
    head.append(titleWrap, closeTop)

    // スマホでは片手で届く画面下側に閉じるボタンを置く（CLAUDE.md「UI の原則」）
    const foot = document.createElement("div")
    foot.className = "bl-foot"
    const closeBottom = document.createElement("button")
    closeBottom.type = "button"
    closeBottom.className = "bl-close-bottom"
    closeBottom.setAttribute("aria-label", "閉じる")
    closeBottom.textContent = "×"
    closeBottom.addEventListener("click", closeBanlistModal)
    foot.appendChild(closeBottom)

    modal.replaceChildren(head, body, foot)
    backdrop.classList.remove("hidden")
}

export function closeBanlistModal(): void {
    hidePreview()
    document.getElementById("banlist-modal-backdrop")?.classList.add("hidden")
}
