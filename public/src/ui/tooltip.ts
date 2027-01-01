// カードにホバーしたときの効果ツールチップ
import { SYMBOL_LABELS } from "../../../data/constants"
import { cardName, cardText, tr, trText } from "../../../shared/i18n"
import { effectLineSegments, effectSegmentHtml } from "../effectText"
import { isEffectBadgeOnlyLine } from "../../../shared/rules/effectSections"
import { master, COLOR_SYMBOLS, escapeHtml } from "../renderer"
import { hoverArt } from "../cardArt"
import { braveStackOf, cardStatesOf } from "./fieldCard"

// battle-mobile.css の #effect-tooltip の max-height で引いている値と同じ
const DOCK_RESERVE = 160

export let currentHoverCard: HTMLElement | null = null

// カードの絵を大きく出す（スマホの長押しと同じ表示）。下の欄の絵を押したとき（ui/cardDock.ts）にも使う
let showLarge: (card: HTMLElement) => void = () => {}
export function showCardLarge(card: HTMLElement): void {
    showLarge(card)
}
export function cardLargeShown(): boolean {
    const tip = document.getElementById("effect-tooltip")
    return tip !== null && !tip.classList.contains("hidden") && tip.classList.contains("with-art")
}

// 効果を出す対象。.tip-card は選択待ちのカードの選択肢・発生源の表示（2026-11-12 ユーザー要望）
// .brave-ops button は合体の操作ボタンに載せている間、対象のブレイヴに説明と橙の枠を切り替える
const TIP_SELECTOR = ".brave-ops button[data-brave-card-id], .card, .brave-combined, .log-card-name, .tip-card"

let highlightedBrave: HTMLElement | null = null
function clearBraveHighlight(): void {
    if (highlightedBrave) {
        highlightedBrave.classList.remove("brave-op-hover")
        highlightedBrave = null
    }
}
function highlightBrave(instanceId: string | undefined): void {
    clearBraveHighlight()
    if (!instanceId) return
    const el = document.querySelector<HTMLElement>(
        `.brave-combined[data-instance-id="${instanceId}"], .brave-combined[data-brave-instance-id="${instanceId}"]`,
    )
    if (el) {
        el.classList.add("brave-op-hover")
        highlightedBrave = el
    }
}

// 支払いモード中はホバーの効果ツールチップを出さない（2026-10-06 ユーザー要望。
// コスト支払いでフィールドをクリックするときにチラつくため）
let effectTooltipSuppressed = false
export function suppressEffectTooltip(on: boolean): void {
    effectTooltipSuppressed = on
}

/** ツールチップを非表示にし、ホバー追跡をリセットする */
export function hideEffectTooltip(): void {
    const tip = document.getElementById("effect-tooltip")
    if (tip) {
        tip.classList.add("hidden")
        tip.classList.remove("interactive")
    }
    clearBraveHighlight()
    currentHoverCard = null
}

export function setupEffectTooltip(onFieldAction?: (btn: HTMLElement) => void): void {
    const tip = document.createElement("div")
    tip.id = "effect-tooltip"
    tip.classList.add("hidden")
    document.body.appendChild(tip)
    let hideTimer = 0
    const cancelHide = (): void => {
        if (hideTimer) {
            window.clearTimeout(hideTimer)
            hideTimer = 0
        }
    }

    let lastShownCard: HTMLElement | null = null
    let lastShownLongPress = false

    // longPress：スマホの長押し。カードの絵を大きく出し、吹き出しを画面の真ん中に置く（2026-11-25 ユーザー要望）
    const showFor = (card: HTMLElement, longPress = false, overrideCardId?: string): void => {
        cancelHide()
        const braveCardId = card.dataset.braveCardId
        const baseCardId = braveCardId || card.dataset.cardId
        const cardId = overrideCardId ?? baseCardId
        if (!cardId) return
        lastShownCard = card
        lastShownLongPress = longPress
        if (braveCardId) highlightBrave(card.dataset.braveInstanceId)
        else clearBraveHighlight()
        const m = master(cardId)
        
        tip.innerHTML = ""
        tip.classList.remove("interactive")
        const art = hoverArt(cardId, longPress)
        tip.classList.toggle("with-art", art !== null)
        if (art) tip.appendChild(art)
        const titleArea = document.createElement("div")
        titleArea.style.display = "flex"
        titleArea.style.alignItems = "center"
        titleArea.style.gap = "8px"
        titleArea.style.marginBottom = "6px"
        titleArea.style.borderBottom = "1px solid #333"
        titleArea.style.paddingBottom = "4px"

        const title = document.createElement("div")
        title.className = "tooltip-name"
        title.textContent = cardName(m)
        title.style.margin = "0"
        title.style.borderBottom = "none"
        title.style.paddingBottom = "0"
        titleArea.appendChild(title)
        const otherFaceId = m.face === "front" ? m.backFace : m.face === "back" ? m.frontFace : null
        if (otherFaceId) {
            const flipBtn = document.createElement("button")
            flipBtn.type = "button"
            flipBtn.className = "tooltip-flip-btn"
            flipBtn.dataset.flipCardId = otherFaceId
            flipBtn.textContent = m.face === "front" ? tr`裏を見る` : tr`表を見る`
            titleArea.appendChild(flipBtn)
            tip.classList.add("interactive")
        }
        tip.appendChild(titleArea)

        // 場のカードに付いている状態（発動中・疲労不可・アタック不可・スピリット化中・六天）をすべて文で出す
        const states = cardStatesOf(card)
        if (states.length > 0) {
            const section = document.createElement("div")
            section.className = "tooltip-state-section"
            for (const st of states) {
                const line = document.createElement("div")
                line.className = "tooltip-state-line"
                line.textContent = tr`${st.label}：${st.desc}`
                section.appendChild(line)
            }
            tip.appendChild(section)
        }

        // 3つ以上合体したブレイヴの一覧（PC ホバー時は分離・交換の操作も各行に置く。#985）
        const stack = braveStackOf(card)
        const isMobile = window.matchMedia("(max-width: 768px)").matches
        if (stack.length >= 3) {
            const section = document.createElement("div")
            section.className = "tooltip-brave-section"
            const heading = document.createElement("div")
            heading.className = "tooltip-brave-heading"
            heading.textContent = tr`合体中のブレイヴ（${stack.length}）`
            section.appendChild(heading)
            const list = document.createElement("div")
            list.className = "tooltip-brave-list"
            let hasActions = false
            for (const entry of stack) {
                const row = document.createElement("div")
                row.className = "tooltip-brave-row"
                const dots = document.createElement("span")
                dots.className = "brave-stack-dots"
                for (const c of entry.colors) {
                    const dot = document.createElement("span")
                    dot.className = `brave-color-dot bg-dot-${c}`
                    dots.appendChild(dot)
                }
                const bName = document.createElement("span")
                bName.className = "tooltip-brave-name"
                bName.textContent = entry.name
                row.append(dots, bName)
                if (!longPress && !isMobile && (entry.detachBtn || entry.exchangeBtn || entry.combineBtn)) {
                    const acts = document.createElement("span")
                    acts.className = "tooltip-brave-actions"
                    if (entry.detachBtn) {
                        const btn = document.createElement("button")
                        btn.type = "button"
                        btn.className = "tooltip-brave-btn"
                        btn.dataset.detach = entry.instanceId
                        btn.textContent = tr`分離`
                        btn.title = entry.detachBtn.title
                        acts.appendChild(btn)
                        hasActions = true
                    }
                    if (entry.exchangeBtn) {
                        const btn = document.createElement("button")
                        btn.type = "button"
                        btn.className = "tooltip-brave-btn"
                        btn.dataset.exchange = entry.instanceId
                        btn.textContent = tr`交換`
                        btn.title = entry.exchangeBtn.title
                        acts.appendChild(btn)
                        hasActions = true
                    }
                    if (entry.combineBtn) {
                        const btn = document.createElement("button")
                        btn.type = "button"
                        btn.className = "tooltip-brave-btn"
                        btn.dataset.combine = entry.instanceId
                        btn.textContent = tr`合体`
                        btn.title = entry.combineBtn.title
                        acts.appendChild(btn)
                        hasActions = true
                    }
                    row.appendChild(acts)
                }
                list.appendChild(row)
            }
            section.appendChild(list)
            tip.appendChild(section)
            if (hasActions) tip.classList.add("interactive")
        }
        
        if (m.family && m.family.length > 0) {
            const fam = document.createElement("div")
            fam.className = "tooltip-family"
            fam.textContent = tr`系統: ${m.family.map(trText).join(" / ")}`
            fam.style.fontSize = "11px"
            fam.style.color = "var(--text-muted)"
            fam.style.marginBottom = "6px"
            tip.appendChild(fam)
        }
        
        const costArea = document.createElement("div")
        costArea.style.display = "flex"
        costArea.style.gap = "8px"
        costArea.style.alignItems = "center"
        costArea.style.marginBottom = "8px"
        costArea.style.fontSize = "12px"
        
        const costEl = document.createElement("div")
        costEl.textContent = tr`コスト: ${m.cost}`
        costArea.appendChild(costEl)

        const redEl = document.createElement("div")
        redEl.style.display = "flex"
        redEl.style.alignItems = "center"
        redEl.style.gap = "2px"
        if (m.reduction.length === 0) {
            redEl.textContent = tr`軽減: なし`
        } else {
            redEl.textContent = `${tr`軽減:`} `
            m.reduction.forEach(r => {
                const icon = document.createElement("span")
                icon.className = `sym-icon bg-${r}`
                icon.dataset.colorLabel = r === "ultimate" || r === "god" ? trText(SYMBOL_LABELS[r]) : (COLOR_SYMBOLS[r] ? trText(COLOR_SYMBOLS[r]) : "")
                redEl.appendChild(icon)
            })
        }
        costArea.appendChild(redEl)

        const symbolEl = document.createElement("div")
        symbolEl.style.display = "flex"
        symbolEl.style.alignItems = "center"
        symbolEl.style.gap = "2px"
        if (m.symbol && m.symbol.length > 0) {
            symbolEl.textContent = `${tr`シンボル:`} `
            m.symbol.forEach(symColor => {
                const icon = document.createElement("span")
                icon.className = `sym-icon bg-${symColor}`
                if (symColor === "ultimate" || symColor === "god") icon.dataset.colorLabel = trText(SYMBOL_LABELS[symColor])
                symbolEl.appendChild(icon)
            })
        } else {
            symbolEl.textContent = tr`シンボル: なし`
        }
        costArea.appendChild(symbolEl)
        // EXシンボル（26系。《継召》でトラッシュから除外して召喚コストの軽減に使える）
        if (m.symbolEx === true) {
            const exEl = document.createElement("div")
            exEl.textContent = tr`EXシンボル`
            exEl.style.background = "#eab308"
            exEl.style.color = "#000"
            exEl.style.fontWeight = "700"
            exEl.style.fontSize = "10px"
            exEl.style.padding = "1px 6px"
            exEl.style.borderRadius = "8px"
            costArea.appendChild(exEl)
        }
        tip.appendChild(costArea)
        
        if (m.levels && m.levels.length > 0) {
            const lvArea = document.createElement("div")
            lvArea.style.marginBottom = "8px"
            lvArea.style.fontSize = "11px"
            lvArea.style.color = "#94a3b8"
            
            m.levels.forEach(lv => {
                const lvLine = document.createElement("div")
                lvLine.textContent = (m.type === "spirit" || m.type === "ultimate") && lv.bp !== undefined
                    ? tr`Lv${lv.level} (維持コア${lv.cores}) BP ${lv.bp}`
                    : tr`Lv${lv.level} (維持コア${lv.cores})`
                lvArea.appendChild(lvLine)
            })
            tip.appendChild(lvArea)
        }
        
        if (m.effect) {
            // 行頭が「Lv1」「Lv2」「Lv3」「フラッシュ」の行と、【封印時】のように札だけの行は
            // 見出しとして強調表示する（札だけの行が前の節の続きに見えないように。#1761。innerHTMLのためエスケープ必須）
            const eff = document.createElement("div")
            const effect = cardText(m)
            const lines = effect.split("\n")
            const noteTitle = escapeHtml(tr`補足：バースト効果の召喚・配置はコストを支払わない（カードには書かれていない）`)
            eff.innerHTML = effectLineSegments(effect, m.colors)
                .map((segments, i) => {
                    const line = lines[i]!
                    const escaped = segments
                        .map((s) =>
                            s.note
                                ? `<span class="effect-note" title="${noteTitle}">${escapeHtml(s.text)}</span>`
                                : effectSegmentHtml(s, escapeHtml),
                        )
                        .join("")
                    const isHighlight = /^(Lv[123]|LV[123]|フラッシュ|Flash|Main)/.test(line) || isEffectBadgeOnlyLine(line)
                    return `<div class="tooltip-effect-line${isHighlight ? " tooltip-effect-highlight" : ""}">${escaped}</div>`
                })
                .join("")
            tip.appendChild(eff)
        } else {
            const vanilla = document.createElement("div")
            vanilla.textContent = tr`（効果なし）`
            vanilla.style.fontStyle = "italic"
            vanilla.style.color = "var(--text-muted)"
            tip.appendChild(vanilla)
        }
        
        tip.style.maxHeight = ""
        tip.classList.remove("hidden")
        // PC のコア増減（Lv）のボタンはカードの右の外に出る（合体中はさらに外）。説明がそれを覆わないよう、ボタンの場所もカードの一部として避ける（2026-12-11 ユーザー指摘）
        const anchor = braveCardId ? (card.closest<HTMLElement>(".card") ?? card) : card
        const rect = withCoreButtons(anchor)
        const tipRect = tip.getBoundingClientRect()
        const vw = window.innerWidth
        const vh = window.innerHeight
        const margin = 8
        const gap = 8

        const mobile = window.matchMedia("(max-width: 768px)").matches
        tip.classList.toggle("touch-art", mobile && art !== null)

        let top = rect.top - tipRect.height - gap
        let left = rect.left + rect.width / 2 - tipRect.width / 2

        if (mobile && art !== null) {
            // 絵を出すと高くなりカードの近くに置けないので、画面の真ん中に置く。入らなければ中を指でスクロールする
            const h = Math.min(tipRect.height, vh - 16)
            tip.style.maxHeight = `${h}px`
            top = Math.max(margin, (vh - h) / 2)
            left = (vw - tipRect.width) / 2
        } else if (mobile) {
            // カードを隠さないよう、上と下の空いている広い側に置き、入りきらなければその側の高さに縮めて中をスクロールさせる
            const limit = vh - DOCK_RESERVE
            const roomAbove = Math.min(rect.top, limit) - gap - 4
            const roomBelow = limit - rect.bottom - gap
            const h = Math.min(tipRect.height, Math.max(roomAbove, roomBelow))
            tip.style.maxHeight = `${Math.max(80, h)}px`
            top = roomAbove >= tipRect.height || roomAbove >= roomBelow ? Math.min(rect.top, limit) - gap - h : rect.bottom + gap
            top = Math.max(4, top)
        } else {
            // PC: 画面内に必ず全体が収まるように配置を決める（上 → 下 → 右横 → 左横 → 画面内クランプ）
            const tipH = Math.min(tipRect.height, vh - margin * 2)
            const tipW = tipRect.width
            tip.style.maxHeight = `${vh - margin * 2}px`

            const fitsAbove = rect.top - gap - tipH >= margin
            const fitsBelow = rect.bottom + gap + tipH <= vh - margin
            const fitsRight = rect.right + gap + tipW <= vw - margin
            const fitsLeft = rect.left - gap - tipW >= margin

            if (fitsAbove) {
                top = rect.top - tipH - gap
            } else if (fitsBelow) {
                top = rect.bottom + gap
            } else if (fitsRight) {
                // 上下どちらにも収まらない長文カードは、カードの横に出して画面縦いっぱいに全文を見せる
                left = rect.right + gap
                top = Math.max(margin, Math.min(rect.top + rect.height / 2 - tipH / 2, vh - tipH - margin))
            } else if (fitsLeft) {
                left = rect.left - tipW - gap
                top = Math.max(margin, Math.min(rect.top + rect.height / 2 - tipH / 2, vh - tipH - margin))
            } else {
                // 画面幅も狭い場合は広い側へ寄せつつ必ず上下クランプして見切れを防ぐ
                const roomAbove = rect.top - margin
                const roomBelow = vh - rect.bottom - margin
                top = roomAbove >= roomBelow ? rect.top - tipH - gap : rect.bottom + gap
                top = Math.max(margin, Math.min(top, vh - tipH - margin))
            }
        }
        left = Math.max(margin, Math.min(left, vw - tipRect.width - margin))
        top = Math.max(4, Math.min(top, vh - Math.min(tipRect.height, vh - 8) - 4))
        tip.style.top = `${top}px`
        tip.style.left = `${left}px`
    }

    showLarge = (card) => showFor(card, true)

    // PC: ホバーで表示・カードから離れたら消す。分離・交換ボタンを含む一覧が出ているときは
    // 吹き出しの上へカーソルを移せるよう少し猶予を置く
    tip.addEventListener("mouseenter", cancelHide)
    tip.addEventListener("mouseleave", () => {
        if (tip.classList.contains("interactive")) hideEffectTooltip()
    })
    document.addEventListener("mouseover", (e) => {
        if (effectTooltipSuppressed) return // 支払いモード中は出さない
        // スマホのタップでも mouseover が合成されて詳細が盤面を覆っていた（2026-12-21 ユーザー指摘）。
        // ホバーできない環境では mouseover で出さず、詳細は長押しだけにする
        if (window.matchMedia("(hover: none)").matches) return
        const card = (e.target as HTMLElement).closest<HTMLElement>(TIP_SELECTOR)
        if (card && card !== currentHoverCard) {
            currentHoverCard = card
            showFor(card)
        }
    })
    document.addEventListener("mouseout", (e) => {
        // セレクタは合体ブレイヴを足した側（このブランチ）、関数名は hideEffectTooltip へ
        // 改名された側（origin/main の再描画時クリア）を採る。**どちらも必要**
        const from = (e.target as HTMLElement).closest(TIP_SELECTOR)
        const related = e.relatedTarget as HTMLElement | null
        const to = related?.closest?.(TIP_SELECTOR)
        if (from && from !== to) {
            if (tip.classList.contains("interactive")) {
                if (related && tip.contains(related)) return
                cancelHide()
                hideTimer = window.setTimeout(() => hideEffectTooltip(), 180)
            } else {
                hideEffectTooltip()
            }
        }
    })

    // スマホ: 長押し（500ms）で表示。指を離しても表示は残し、次のタップで消す。
    // 長押し後のタップがカードの操作（アタック等）として誤発火しないよう、直後のクリックを1回握りつぶす
    let pressTimer = 0
    let longPressed = false
    // 押し始めた位置。Android は置いているだけの指でも細かい移動を知らせるので、この幅までは動いていないとみなす
    const PRESS_SLOP = 10
    let press: { x: number; y: number; show: () => void } | null = null
    document.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "touch") return
        // 吹き出しは中をスクロールできるので、触れただけでは閉じない（押すと閉じる）
        if (tip.contains(e.target as Node)) return
        const card = (e.target as HTMLElement).closest<HTMLElement>(TIP_SELECTOR)
        window.clearTimeout(pressTimer)
        if (!card) {
            hideEffectTooltip()
            return
        }
        const show = (): void => {
            cancelPress()
            longPressed = true
            showFor(card, true)
        }
        press = { x: e.clientX, y: e.clientY, show }
        pressTimer = window.setTimeout(show, 500)
    })
    const cancelPress = (): void => {
        window.clearTimeout(pressTimer)
        press = null
    }
    document.addEventListener("pointermove", (e) => {
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS_SLOP) cancelPress()
    })
    document.addEventListener("pointercancel", cancelPress)
    document.addEventListener("pointerup", cancelPress)
    document.addEventListener(
        "click",
        (e) => {
            if (longPressed) {
                longPressed = false
                if (!tip.contains(e.target as Node)) {
                    e.preventDefault()
                    e.stopPropagation()
                    return
                }
            }
            // 左右合体中の異魔神の絵／帯（.imajin-bridge）は押したときも説明を出す（PC/スマホ共通）
            const imajin = (e.target as HTMLElement).closest<HTMLElement>(".imajin-bridge .brave-combined")
            if (imajin) {
                e.stopPropagation()
                showFor(imajin, true)
            }
        },
        true,
    )
    tip.addEventListener("click", (e) => {
        const flipBtn = (e.target as HTMLElement).closest<HTMLElement>("[data-flip-card-id]")
        if (flipBtn && lastShownCard) {
            e.stopPropagation()
            showFor(lastShownCard, lastShownLongPress, flipBtn.dataset.flipCardId)
            return
        }
        const actionBtn = (e.target as HTMLElement).closest<HTMLElement>("[data-detach], [data-exchange], [data-combine]")
        if (actionBtn && onFieldAction) {
            e.stopPropagation()
            hideEffectTooltip()
            onFieldAction(actionBtn)
            return
        }
        hideEffectTooltip()
    })
    // 長押しでOSのコンテキストメニュー（テキスト選択等）が出るのを抑止
    document.addEventListener("contextmenu", (e) => {
        // Android はこちらの500msより先に長押しのメニューを出すことがある。先に来たら、その時点で長押しとして扱う
        press?.show()
        if (longPressed) e.preventDefault()
    })
}

function withCoreButtons(card: HTMLElement): DOMRect {
    const r = card.getBoundingClientRect()
    const btns = card.querySelector<HTMLElement>(":scope > .core-buttons")?.getBoundingClientRect()
    if (!btns || btns.width === 0) return r
    const left = Math.min(r.left, btns.left)
    const top = Math.min(r.top, btns.top)
    return new DOMRect(left, top, Math.max(r.right, btns.right) - left, Math.max(r.bottom, btns.bottom) - top)
}
