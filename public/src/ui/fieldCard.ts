// フィールドのスピリット・ネクサス1枚の表示（コア・レベル・ボタン）
import { coreIcon } from "./coreIcon"
import { activeRebirthInstanceId, isCardPicked } from "./cardPickPanel"
import type { CardData, CardInstance, Color, GameView, PlayerId } from "../../../server/src/type"
import { COLOR_LABELS } from "../../../data/constants"
import { braveCombineCandidates, braveExchangeTargets, canDetachBrave } from "../../../shared/summon"
import { attachCardArt, cardImageUrl, preserveImages } from "../cardArt"
import {activeConstraints, attackingIds, battleSides, isAttacking, canAttackInCurrentPosture, cantActByTimed, instCantAttack, instCostCantAct, instSingleCoreCantAct, effectiveBp, minLevelCores, effectActiveAtLevel, boardResistanceAgainst, bravesOf, battlers, findCombatant, instanceSymbolFaces, instColors, instBaseCost, canSwapImajinSlot, ownSymbolColorCount, stepConditionMet, checkAuraCondition, imajinDualSwapHosts, isImajinBrave} from "../../../shared/rules"
import { payingCardId, payingPreludeSpecs, paySourceSplitOf, spendableNormals } from "./paying"
import { preludeTargetOf } from "../../../shared/rules/summonPrelude"
import { soulCoreRemovableOn, payReducing, soulCoreSelectableOn, syncPayDelta, usableOn } from "./payStages"
import { coreAllocCanMove } from "./coreAllocSheet"
import { plannedOf } from "./coreSpreadDock"
import { master, COLOR_SYMBOLS, levelOf, canBlockAttacker, canAwaken, activatableAbilities, UiState, matchesDirectedAttackFilter, $ } from "../renderer"
import { activeDesignatedBlockerIds } from "./infoPanels"
import { coreLockedNote, domainButtons, nexusRow, showsInSpiritZone, skillButtons, spiritRow } from "./grandwalkerCard"
import { nexusKindRules } from "../../../shared/rules/grandwalker"
import { cardName, tr, trMessage, trText } from "../../../shared/i18n"
import { isFlipHidden } from "./vfx/rebirth"

// スマホはカードの操作ボタンをカードに付けず、下の欄（ui/cardDock.ts）がここから読んで出す。カードに付けて CSS で隠すと、
// 隠しが #game の中でしか効かず、消滅・破壊の演出でカードを写したときにボタンまで写っていた（2026-11-25 ユーザー指摘）。
// カードの要素ごとに持つので、描き直すと古い操作は要素と一緒に消える。brave は分離・交換のときの、どのブレイヴか
// 読み込み時に window を触ると、ブラウザの無い smoke（renderer を読み込む part）が落ちるので、使う時点で判定する
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }
export interface DockAction { btn: HTMLButtonElement; brave?: string }
const dockActions = new WeakMap<HTMLElement, DockAction[]>()
function el2(tag: string, className: string, text: string): HTMLElement {
    const e = document.createElement(tag)
    e.className = className
    e.textContent = text
    return e
}

// 創界石ネクサスが《転醒》するのに要るコアの数。創界石でなければ null
function unsealNeedOf(m: CardData): number | null {
    if (m.nexusKind !== "creationStone") return null
    for (const r of m.rebirth ?? []) for (const w of r.when) if (w.on === "ownCoresReached") return w.count
    return null
}

export function dockActionsOf(card: HTMLElement): DockAction[] {
    return dockActions.get(card) ?? []
}
// 3つ以上合体したブレイヴの一覧（PC はツールチップ、スマホは下の欄 cardDock で中身と分離・交換を出す）
export interface BraveStackEntry {
    instanceId: string
    cardId: string
    name: string
    colors: Color[]
    detachBtn?: HTMLButtonElement
    exchangeBtn?: HTMLButtonElement
    combineBtn?: HTMLButtonElement
}
const braveStacks = new WeakMap<HTMLElement, BraveStackEntry[]>()
export function braveStackOf(card: HTMLElement): BraveStackEntry[] {
    return braveStacks.get(card) ?? []
}
export interface CardStateEntry {
    kind: "step-active" | "kimera-material" | "unexhaustable" | "cant-attack" | "as-spirit" | "rokuten" | "kourin" | "under" | "deck-side"
    label: string
    shortLabel?: string
    desc: string
    kourinOriginsOf?: string // 押すと煌臨元カードの一覧を開くスピリットの instanceId
    kimeraMaterialOf?: PlayerId // 押すと置いたカード（素材）の一覧を開く持ち主の PlayerId
    kimeraHostInstanceId?: string // 押したスピリット自身の instanceId（獲得中の印を出す判定用。カオスでは省略）
    kimeraGainedActive?: boolean // このターンの間に効果とシンボルを得ているとき true（札の色を明るくする）
}
const STATE_ORDER: Record<CardStateEntry["kind"], number> = {
    "step-active": 0,
    "kimera-material": 1,
    kourin: 2,
    under: 3,
    "deck-side": 4,
    rokuten: 5,
    "as-spirit": 6,
    "cant-attack": 7,
    unexhaustable: 8,
}
const kimeraCardUseCache = new Map<string, boolean>()
// 置いたカード（kimeraCards）を置く・参照する効果を持つカードか（番号を画面に書かず、効果データから決める）
function usesKimeraCards(card: CardData): boolean {
    const cached = kimeraCardUseCache.get(card.cardId)
    if (cached !== undefined) return cached
    let found = false
    const stack: unknown[] = [...card.effects]
    while (stack.length > 0 && !found) {
        const cur = stack.pop()
        if (cur === null || typeof cur !== "object") continue
        const o = cur as Record<string, unknown>
        if (o.type === "gainPlacedSpiritEffects" || (o.type === "moveCards" && o.dest === "kimeraCards")) {
            found = true
            break
        }
        for (const v of Object.values(o)) {
            if (Array.isArray(v)) stack.push(...v)
            else if (v !== null && typeof v === "object") stack.push(v)
        }
    }
    kimeraCardUseCache.set(card.cardId, found)
    return found
}
const cardStates = new WeakMap<HTMLElement, CardStateEntry[]>()
export function cardStatesOf(card: HTMLElement): CardStateEntry[] {
    return cardStates.get(card) ?? []
}
function stateBadgesEl(states: CardStateEntry[]): HTMLElement {
    const wrap = document.createElement("div")
    wrap.className = "state-badges"
    wrap.title = states.map((s) => `${s.label}：${s.desc}`).join("\n")
    const shown = states.length >= 3 ? states.slice(0, 2) : states
    for (const s of shown) {
        const badge = document.createElement("div")
        // デッキ横のコアは「下のカードの枚数」の札と同じ見た目・置き場所にする
        badge.className = `state-badge state-${s.kind === "deck-side" ? "under" : s.kind}`
        badge.textContent = s.label
        if (s.kourinOriginsOf !== undefined) {
            badge.dataset.kourinOrigins = s.kourinOriginsOf
            badge.dataset.label = s.shortLabel ?? s.label.replace("臨元", "") // スマホは幅が狭いので「煌2」
        }
        if (s.kimeraMaterialOf !== undefined) {
            badge.dataset.kimeraMaterial = s.kimeraMaterialOf
            if (s.kimeraHostInstanceId !== undefined) badge.dataset.kimeraHost = s.kimeraHostInstanceId
            if (s.kimeraGainedActive) badge.classList.add("is-gained")
            badge.dataset.label = s.shortLabel ?? s.label
        }
        if (s.kind === "under") {
            badge.dataset.label = s.label
            badge.dataset.short = s.shortLabel ?? s.label.replace("刃", "") // 一番小さい画面の相手側
        }
        if (s.kind === "deck-side") {
            badge.dataset.label = badge.dataset.short = s.shortLabel ?? s.label.replace("デッキ", "") // スマホは「横3」
        }
        wrap.appendChild(badge)
    }
    if (states.length >= 3) {
        const more = document.createElement("div")
        more.className = "state-badge state-more"
        more.textContent = `+${states.length - 2}`
        wrap.appendChild(more)
    }
    return wrap
}
function attachActivateBadge(el: HTMLElement, view: GameView, inst: CardInstance): void {
    const abilities = activatableAbilities(view, view.you, inst)
    if (abilities.length === 1) {
        const activatable = abilities[0]!
        const badge = document.createElement("button")
        badge.className = "activate-badge"
        // 【合体時】の起動能力はブレイヴが持つので、起動対象はそのブレイヴの instanceId になる
        badge.dataset.activate = activatable.instanceId ?? inst.instanceId
        badge.dataset.effect = activatable.effectId
        badge.textContent = tr`起動`
        badge.title = trMessage(activatable.costLabel)
        offer(el, badge, (b) => cardActions(el).appendChild(b))
    } else if (abilities.length >= 2) {
        const badge = document.createElement("button")
        badge.className = "activate-badge"
        badge.dataset.activateChoice = inst.instanceId
        badge.textContent = tr`起動`
        badge.title = tr`発動できる効果が複数あります。クリックして選ぶ`
        offer(el, badge, (b) => cardActions(el).appendChild(b))
    }
    const rf = view.rebirthFlash?.find((r) => r.rebirth.instanceId === inst.instanceId)
    if (rf !== undefined) {
        const badge = document.createElement("button")
        badge.className = "activate-badge"
        badge.dataset.rebirthFlash = inst.instanceId
        const isZero = rf.rebirth.rebirthName === "零転醒"
        badge.textContent = isZero ? tr`零転醒` : tr`転醒`
        badge.title = isZero ? tr`フラッシュタイミングの《零転醒》を使う` : tr`フラッシュタイミングの《転醒》を使う`
        offer(el, badge, (b) => cardActions(el).appendChild(b))
    }
}
// PC の合体スピリット左側に並べるブレイヴ操作の列（分離・交換・合体）。
// 1枚なら縦にボタンを並べ、2枚以上はブレイヴ1枚につき1行（色の丸＋操作）を braveStacks の順で並べる。
// 2枚以上のときは「分離」「交換」「合体」の各列を縦にそろえ、無いボタンの位置は同じ幅の空枠を置く
function braveOpsEl(entries: BraveStackEntry[]): HTMLElement {
    const ops = document.createElement("div")
    const isMulti = entries.length >= 2
    ops.className = isMulti ? "brave-ops brave-ops-multi" : "brave-ops"
    ops.dataset.count = String(entries.length)
    const hasDetach = entries.some((e) => e.detachBtn !== undefined)
    const hasExchange = entries.some((e) => e.exchangeBtn !== undefined)
    const hasCombine = entries.some((e) => e.combineBtn !== undefined)
    const tagBtn = (btn: HTMLButtonElement | undefined, entry: BraveStackEntry): HTMLButtonElement | undefined => {
        if (!btn) return undefined
        btn.dataset.braveCardId = entry.cardId
        btn.dataset.braveInstanceId = entry.instanceId
        return btn
    }
    const spacer = (label: string): HTMLSpanElement => {
        const sp = document.createElement("span")
        sp.className = "brave-op-spacer"
        sp.setAttribute("aria-hidden", "true")
        sp.textContent = label
        return sp
    }
    for (const entry of entries) {
        const detachBtn = tagBtn(entry.detachBtn, entry)
        const exchangeBtn = tagBtn(entry.exchangeBtn, entry)
        const combineBtn = tagBtn(entry.combineBtn, entry)
        const btns = [detachBtn, exchangeBtn, combineBtn].filter((b): b is HTMLButtonElement => b !== undefined)
        if (btns.length === 0) continue
        if (!isMulti) {
            ops.append(...btns)
            continue
        }
        const row = document.createElement("div")
        row.className = "brave-op-row"
        row.title = entry.name
        const dots = document.createElement("span")
        dots.className = "brave-stack-dots"
        for (const c of entry.colors) {
            const dot = document.createElement("span")
            dot.className = `brave-color-dot bg-dot-${c}`
            dots.appendChild(dot)
        }
        row.appendChild(dots)
        if (hasDetach) row.appendChild(detachBtn ?? spacer(tr`分離`))
        if (hasExchange) row.appendChild(exchangeBtn ?? spacer(tr`交換`))
        if (hasCombine) row.appendChild(combineBtn ?? spacer(tr`合体`))
        ops.appendChild(row)
    }
    return ops
}
function attachBraveOps(card: HTMLElement, entries: BraveStackEntry[]): void {
    if (mobile.matches) return
    const active = entries.filter((e) => e.detachBtn || e.exchangeBtn || e.combineBtn)
    if (active.length === 0) return
    card.appendChild(braveOpsEl(active))
}
// 異魔神ブレイヴの2体目の合体（#1714）：空いた枠に入れる候補があるときだけ「合体」を作る。
// 候補は braveInstanceId を渡して空いた枠の条件に絞る（埋まった側だけ満たすホストを出さない）
function secondCombineBtn(view: GameView, brave: CardInstance): HTMLButtonElement | undefined {
    if (!isImajinBrave(brave.cardId) || braveCombineCandidates(view, view.you, brave.cardId, { braveInstanceId: brave.instanceId }).length === 0) return undefined
    const btn = document.createElement("button")
    btn.dataset.combine = brave.instanceId
    btn.textContent = tr`合体`
    btn.title = tr`もう1体のスピリットにも合体する（空いた枠の条件を満たすスピリットを選ぶ）`
    return btn
}
function makeBraveEntry(brave: CardInstance): BraveStackEntry {
    const bm = master(brave.cardId)
    return {
        instanceId: brave.instanceId,
        cardId: brave.cardId,
        name: cardName(bm),
        colors: DISPLAY_ORDER.filter((c) => bm.colors.includes(c)),
    }
}
// PC はカードの上（attach の場所）に付け、スマホは下の欄へ渡す
function offer(card: HTMLElement, btn: HTMLButtonElement, attach: (b: HTMLButtonElement) => void, brave?: string): void {
    if (!mobile.matches) {
        attach(btn)
        return
    }
    dockActions.set(card, [...dockActionsOf(card), brave === undefined ? { btn } : { btn, brave }])
}
function offerCoreButtons(card: HTMLElement, btns: HTMLElement, attach: (b: HTMLElement) => void): void {
    if (mobile.matches) for (const b of btns.querySelectorAll("button")) offer(card, b, () => {})
    else attach(btns)
}

function instanceIdOf(el: HTMLElement): string | undefined {
    if (el.dataset.instanceId !== undefined) return el.dataset.instanceId
    if (el.dataset.imajinGroup !== undefined) return el.dataset.imajinGroup
    return el.querySelector<HTMLElement>(":scope > .card[data-instance-id]")?.dataset.instanceId
}

function syncElementAttrs(prev: HTMLElement, next: HTMLElement): void {
    prev.className = next.className
    const nextStyle = next.getAttribute("style")
    if (nextStyle === null) prev.removeAttribute("style")
    else prev.setAttribute("style", nextStyle)
    const nextTitle = next.getAttribute("title")
    if (nextTitle === null) prev.removeAttribute("title")
    else prev.setAttribute("title", nextTitle)
    for (const k of Object.keys(prev.dataset)) if (!(k in next.dataset)) delete prev.dataset[k]
    for (const [k, v] of Object.entries(next.dataset)) if (v !== undefined) prev.dataset[k] = v
}

function patchCoreButtons(prevBtns: HTMLElement, nextBtns: HTMLElement): void {
    syncElementAttrs(prevBtns, nextBtns)
    const keyOf = (el: Element): string | undefined => {
        if (!(el instanceof HTMLButtonElement)) return undefined
        if (el.dataset.core !== undefined) return el.dataset.core
        if (el.dataset.soulswap !== undefined) return "soulswap"
        return undefined
    }
    const prevByKey = new Map<string, HTMLButtonElement>()
    for (const child of prevBtns.children) {
        const key = keyOf(child)
        if (key !== undefined) prevByKey.set(key, child as HTMLButtonElement)
    }
    const desired: HTMLElement[] = []
    for (const child of [...nextBtns.children]) {
        const key = keyOf(child)
        if (key !== undefined) {
            const reused = prevByKey.get(key)
            if (reused) {
                prevByKey.delete(key)
                syncElementAttrs(reused, child as HTMLElement)
                reused.replaceChildren(...child.childNodes) // ソウルコアのボタンは画像を含むので、文字だけを写さない
                reused.disabled = (child as HTMLButtonElement).disabled
                desired.push(reused)
                continue
            }
        }
        desired.push(child as HTMLElement)
    }
    for (const stale of prevByKey.values()) stale.remove()
    for (let i = 0; i < desired.length; i++) {
        const node = desired[i]!
        if (prevBtns.children[i] !== node) prevBtns.insertBefore(node, prevBtns.children[i] ?? null)
    }
}

function patchCardInPlace(prev: HTMLElement, next: HTMLElement): void {
    // 中身は作り直すが、カード画像の <img> だけは旧要素を使い回す（作り直すとちらつく。#1592）
    preserveImages(prev, next)
    syncElementAttrs(prev, next)
    const da = dockActions.get(next)
    if (da) dockActions.set(prev, da)
    else dockActions.delete(prev)
    const bs = braveStacks.get(next)
    if (bs) braveStacks.set(prev, bs)
    else braveStacks.delete(prev)
    const cs = cardStates.get(next)
    if (cs) cardStates.set(prev, cs)
    else cardStates.delete(prev)

    const prevBtns = prev.querySelector<HTMLElement>(":scope > .core-buttons")
    const nextBtns = next.querySelector<HTMLElement>(":scope > .core-buttons")
    if (prevBtns && nextBtns) {
        // .core-buttons と中の ＋／− ボタンを DOM から抜かずに更新し、ホバー状態を保つ
        patchCoreButtons(prevBtns, nextBtns)
        for (const child of [...prev.childNodes]) if (child !== prevBtns) prev.removeChild(child)
        let seenBtns = false
        for (const child of [...next.childNodes]) {
            if (child === nextBtns) {
                seenBtns = true
                continue
            }
            if (!seenBtns) prev.insertBefore(child, prevBtns)
            else prev.appendChild(child)
        }
        return
    }
    prev.replaceChildren(...next.childNodes)
}

function patchFieldItem(prev: HTMLElement, next: HTMLElement): HTMLElement {
    const prevGroup = prev.classList.contains("imajin-group")
    const nextGroup = next.classList.contains("imajin-group")
    if (prevGroup !== nextGroup) return next
    if (prevGroup) {
        syncElementAttrs(prev, next)
        const prevChildren = [...prev.children] as HTMLElement[]
        const nextChildren = [...next.children] as HTMLElement[]
        if (
            prevChildren.length === 2 &&
            nextChildren.length === 2 &&
            prevChildren[0]!.dataset.instanceId === nextChildren[0]!.dataset.instanceId &&
            prevChildren[1]!.dataset.instanceId === nextChildren[1]!.dataset.instanceId
        ) {
            patchCardInPlace(prevChildren[0]!, nextChildren[0]!)
            patchCardInPlace(prevChildren[1]!, nextChildren[1]!)
            return prev
        }
        preserveImages(prev, next)
        prev.replaceChildren(...nextChildren)
        return prev
    }
    const prevSlot = prev.classList.contains("nexus-slot")
    const nextSlot = next.classList.contains("nexus-slot")
    if (prevSlot !== nextSlot) return next
    if (prevSlot) {
        syncElementAttrs(prev, next)
        const prevCard = prev.querySelector<HTMLElement>(":scope > .card")
        const nextCard = next.querySelector<HTMLElement>(":scope > .card")
        if (!prevCard || !nextCard) return next
        patchCardInPlace(prevCard, nextCard)
        const prevBtns = prev.querySelector<HTMLElement>(":scope > .core-buttons")
        const nextBtns = next.querySelector<HTMLElement>(":scope > .core-buttons")
        if (prevBtns && nextBtns) patchCoreButtons(prevBtns, nextBtns)
        else if (nextBtns) prev.appendChild(nextBtns)
        else if (prevBtns) prevBtns.remove()
        return prev
    }
    patchCardInPlace(prev, next)
    return prev
}

// 同じ instanceId のカードは DOM 要素を作り直さず中身だけ同期する（コア増減 ＋／− 連打で :hover が外れないように）
function reconcileFieldZone(zone: HTMLElement, nextItems: HTMLElement[]): void {
    const existing = new Map<string, HTMLElement>()
    for (const child of [...zone.children]) {
        const el = child as HTMLElement
        const id = instanceIdOf(el)
        if (id !== undefined && !existing.has(id)) existing.set(id, el)
        else el.remove()
    }
    const finalItems: HTMLElement[] = []
    for (const next of nextItems) {
        const id = instanceIdOf(next)
        const prev = id !== undefined ? existing.get(id) : undefined
        if (prev && id !== undefined) {
            existing.delete(id)
            const patched = patchFieldItem(prev, next)
            if (patched !== prev) prev.remove()
            finalItems.push(patched)
        } else {
            finalItems.push(next)
        }
    }
    for (const stale of existing.values()) stale.remove()
    for (let i = 0; i < finalItems.length; i++) {
        const node = finalItems[i]!
        if (zone.children[i] !== node) zone.insertBefore(node, zone.children[i] ?? null)
    }
}

function imajinBridgeEl(brave: CardInstance, candidate = false): HTMLElement {
    const bm = master(brave.cardId)
    const box = document.createElement("div")
    box.className = "brave-combined-box imajin-bridge"
    const row = document.createElement("div")
    row.className = "brave-combined has-brave-art"
    row.dataset.braveInstanceId = brave.instanceId
    row.dataset.cardId = brave.cardId
    if (candidate) row.classList.add("targetable", "clickable")
    row.title = tr`左右合体中: ${cardName(bm)}`
    row.style.setProperty("--c-main", `var(--c-${bm.colors[0]})`)
    row.style.setProperty("--c-sub", `var(--c-${bm.colors[bm.colors.length > 1 ? 1 : 0]})`)
    row.style.setProperty("--frame", frameGradient(displayOrder(instColors(brave))))
    const nameEl = document.createElement("span")
    nameEl.className = "brave-name"
    nameEl.textContent = cardName(bm)
    row.appendChild(nameEl)
    const artUrl = cardImageUrl(brave.cardId)
    if (artUrl !== null) {
        const art = document.createElement("img")
        art.className = "brave-art"
        art.alt = ""
        art.src = artUrl
        art.onerror = () => art.remove()
        row.appendChild(art)
    }
    box.appendChild(row)
    return box
}

export function renderField(
    spiritZoneId: string,
    nexusZoneId: string,
    view: GameView,
    ui: UiState,
    pid: PlayerId,
    isMine: boolean,
): void {
    const player = view.players[pid]
    const spiritZone = $(spiritZoneId)
    const nexusZone = $(nexusZoneId)

    const spirits = spiritRow(player)
    // 左右両方に合体中の異魔神ブレイヴ（同じ実体を left/right の2体が参照）を検出し、
    // 場で [左スピリット][異魔神1枚][右スピリット] のひとまとまりとして並べる
    const dualByHost = new Map<string, { brave: CardInstance; leftHost: CardInstance; rightHost: CardInstance }>()
    const dualBraveIds = new Set<string>()
    for (const brave of player.field.combinedBraves ?? []) {
        let leftHost: CardInstance | undefined
        let rightHost: CardInstance | undefined
        for (const sp of spirits) {
            const ref = (sp.braveRefs ?? []).find((r) => r.instanceId === brave.instanceId)
            if (ref?.slot === "left") leftHost = sp
            else if (ref?.slot === "right") rightHost = sp
        }
        if (leftHost && rightHost && leftHost.instanceId !== rightHost.instanceId) {
            const group = { brave, leftHost, rightHost }
            dualBraveIds.add(brave.instanceId)
            dualByHost.set(leftHost.instanceId, group)
            dualByHost.set(rightHost.instanceId, group)
        }
    }
    const emittedDual = new Set<string>()
    const nextSpirits: HTMLElement[] = []
    for (const inst of spirits) {
        const dual = dualByHost.get(inst.instanceId)
        if (dual) {
            if (emittedDual.has(dual.brave.instanceId)) continue
            emittedDual.add(dual.brave.instanceId)
            const groupEl = document.createElement("div")
            groupEl.className = "imajin-group"
            groupEl.dataset.imajinGroup = `imajin:${dual.brave.instanceId}`
            const leftEl = fieldCardEl(view, ui, dual.leftHost, isMine, pid, false, dualBraveIds)
            leftEl.classList.add("imajin-host-left")
            const bridge = imajinBridgeEl(dual.brave, view.pendingChoice?.pid === view.you && (view.pendingChoice.candidates ?? []).includes(dual.brave.instanceId))
            leftEl.appendChild(bridge)
            const rightEl = fieldCardEl(view, ui, dual.rightHost, isMine, pid, false, dualBraveIds)
            // 左右合体中の任意分離・交換（§6.4）。PC・スマホとも左右それぞれのスピリットに「分離」「交換」を出し、
            // 押したスピリットの側だけを対象にする（2026-12-22 利用者決定）。PC はスピリット左側の .brave-ops に出す
            const canManipulateBrave = isMine && view.turnPlayer === view.you && view.phase === "main" && !view.battle && view.pendingChoice === null
            if (canManipulateBrave) {
                const braveName = cardName(master(dual.brave.cardId))
                for (const [hostEl, host, other] of [[leftEl, dual.leftHost, dual.rightHost], [rightEl, dual.rightHost, dual.leftHost]] as const) {
                    const entry = makeBraveEntry(dual.brave)
                    if (canDetachBrave(view, view.you, dual.brave.instanceId, host.instanceId)) {
                        const btn = document.createElement("button")
                        btn.dataset.detach = dual.brave.instanceId
                        btn.dataset.detachHost = host.instanceId
                        btn.textContent = tr`分離`
                        btn.title = tr`${cardName(master(host.cardId))}からだけ分離する（${cardName(master(other.cardId))}とは合体したまま）`
                        entry.detachBtn = btn
                        if (mobile.matches) offer(hostEl, btn, () => {}, braveName)
                    }
                    const canExchange = braveExchangeTargets(view, view.you, dual.brave.instanceId, host.instanceId).length > 0
                        || imajinDualSwapHosts(view, view.you, dual.brave.instanceId) !== null
                    if (canExchange) {
                        const btn = document.createElement("button")
                        btn.dataset.exchangeSide = dual.brave.instanceId
                        btn.dataset.exchangeFromHost = host.instanceId
                        btn.textContent = tr`交換`
                        btn.title = tr`${cardName(master(host.cardId))}側を交換する（交換先に${cardName(master(other.cardId))}を選ぶと左右が入れ替わる）`
                        entry.exchangeBtn = btn
                        if (mobile.matches) offer(hostEl, btn, () => {}, braveName)
                    }
                    attachBraveOps(hostEl, [entry])
                }
            }
            rightEl.classList.add("imajin-host-right")
            groupEl.append(leftEl, rightEl)
            nextSpirits.push(groupEl)
            continue
        }
        nextSpirits.push(fieldCardEl(view, ui, inst, isMine, pid))
    }
    const nextNexuses = [
        ...nexusRow(player.field).map((inst) => fieldCardEl(view, ui, inst, isMine, pid, true)),
        // 場に残るマジック（BS19-099 等）。コア移動にはならないので絵と名前だけ出す。選択待ちの候補（moveCards from:"fieldMagic"。BSC18-008）のときだけ
        // 印を付ける（押すとネクサス置き場のクリックが tryResolveChoice へ渡す）
        ...(player.field.magics ?? []).map((inst) =>
            fieldMagicEl(
                inst,
                pid === view.you,
                view.pendingChoice?.candidates.includes(inst.instanceId) === true ||
                    (pid === view.you && ui.kourinSelect !== null && ui.kourinSelect.candidateIds.includes(inst.instanceId)),
            ),
        ),
    ]
    reconcileFieldZone(spiritZone, nextSpirits)
    reconcileFieldZone(nexusZone, nextNexuses)
}

function fieldMagicEl(inst: CardInstance, isMine: boolean, candidate: boolean): HTMLElement {
    const m = master(inst.cardId)
    const el = document.createElement("div")
    el.className = "card field-magic"
    el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
    el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
    el.dataset.instanceId = inst.instanceId
    el.dataset.cardId = inst.cardId
    el.dataset.side = isMine ? "mine" : "opp"
    if (candidate) el.classList.add("targetable", "clickable")
    el.appendChild(cornerBadge(tr`場のマジック`, "#6a1b9a"))
    attachCardArt(el, inst.cardId, m.name)
    const name = document.createElement("div")
    name.className = "name"
    name.textContent = cardName(m)
    el.appendChild(name)
    return el
}

function cornerBadge(text: string, color: string): HTMLElement {
    const badge = document.createElement("div")
    badge.textContent = text
    Object.assign(badge.style, {
        position: "absolute", top: "-6px", right: "-6px", background: color, color: "white", fontSize: "10px",
        padding: "2px 6px", borderRadius: "4px", boxShadow: "0 1px 3px rgba(0,0,0,0.5)", zIndex: "2", pointerEvents: "none",
    })
    return badge
}

// コア移動ボタン（+/−、および各レベルへのショートカット）。スピリットとネクサスで共用する
export function coreButtonsEl(
    instanceId: string,
    currentCores: number,
    levels: { level: number, cores: number }[],
    // [ソウルコア]の置き/戻し・交換ボタンを出すか（メインステップの自分フィールドのみ渡す）
    soulOpts?: { soulHere: boolean; soulInReserve: boolean; canSoulSwap?: boolean },
): HTMLElement {
    const btns = document.createElement("div")
    btns.className = "core-buttons"

    const removeBtn = document.createElement("button")
    removeBtn.dataset.core = "remove"
    removeBtn.dataset.instanceId = instanceId
    removeBtn.textContent = "−"
    removeBtn.title = tr`コアを1個リザーブへ戻す`
    btns.appendChild(removeBtn)

    // この個体の[ソウルコア]をリザーブへ戻す（§8.4：文字ではなくソウルコア画像＋−）
    if (soulOpts?.soulHere) {
        const soulRemoveBtn = document.createElement("button")
        soulRemoveBtn.dataset.core = "remove-soul"
        soulRemoveBtn.dataset.instanceId = instanceId
        soulRemoveBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`ソウルコア`}">−`
        soulRemoveBtn.title = tr`[ソウルコア]をリザーブへ戻す`
        btns.appendChild(soulRemoveBtn)
    }

    // レベルごとのショートカットボタン
    for (const lv of levels) {
        if (lv.cores <= 0) continue // コア0個のレベル（基本ないが念のため）はスキップ
        const isCurrentLv = currentCores >= lv.cores && (levels.find(l => l.level === lv.level + 1)?.cores || Infinity) > currentCores
        if (isCurrentLv) {
            continue // 現在のレベルのボタンは表示しない
        }
        
        const lvBtn = document.createElement("button")
        lvBtn.dataset.core = `set-${lv.cores}`
        lvBtn.dataset.currentCores = String(currentCores)
        lvBtn.dataset.instanceId = instanceId
        lvBtn.className = `lv-btn lv-color-${lv.level}`
        lvBtn.textContent = `Lv${lv.level}`
        lvBtn.title = tr`コアを${lv.cores}個（Lv${lv.level}）にする`
        btns.appendChild(lvBtn)
    }

    const addBtn = document.createElement("button")
    addBtn.dataset.core = "add"
    addBtn.dataset.instanceId = instanceId
    addBtn.textContent = "＋"
    addBtn.title = tr`リザーブからコアを1個置く`
    btns.appendChild(addBtn)

    // リザーブの[ソウルコア]をこの個体に置く（§8.4：文字ではなくソウルコア画像＋＋）
    if (soulOpts?.soulInReserve) {
        const soulAddBtn = document.createElement("button")
        soulAddBtn.dataset.core = "add-soul"
        soulAddBtn.dataset.instanceId = instanceId
        soulAddBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`ソウルコア`}">＋`
        soulAddBtn.title = tr`リザーブの[ソウルコア]をこの個体に置く`
        btns.appendChild(soulAddBtn)
    }

    // [ソウルコア]の1:1交換（§1.4・メインステップのみ）：コア操作の列の一番下に置く
    if (soulOpts?.canSoulSwap) {
        const swapBtn = document.createElement("button")
        swapBtn.className = "soul-swap-badge"
        swapBtn.dataset.soulswap = instanceId
        swapBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="">⇄${tr`交換`}`
        swapBtn.setAttribute("aria-label", tr`魂交換`)
        swapBtn.title = tr`この個体の[ソウルコア]と、他の個体の通常コア1個を同時に交換する`
        btns.appendChild(swapBtn)
    }

    return btns
}

// 数値の前の見出し（BP・コア）。スマホでは幅が足りないので CSS で隠す（シンボルのアイコンと重ならない並びにするため。battle-mobile.css）
function labelEl(text: string): HTMLElement {
    return Object.assign(document.createElement("span"), { className: "stat-label", textContent: text })
}

export function fieldCardEl(
    view: GameView,
    ui: UiState,
    inst: CardInstance,
    isMine: boolean, // 操作のボタンを出すか（観戦中は下側でも false）。絵の向きは ownerPid で決める
    ownerPid: PlayerId,
    isNexus = false,
    suppressBraveIds?: ReadonlySet<string>,
): HTMLElement {
    const m = master(inst.cardId)
    const { level } = levelOf(inst)
    const bp = effectiveBp(view, ownerPid, inst)
    const myTurn = view.turnPlayer === view.you
    const myMainFree = myTurn && view.phase === "main" && !view.battle
    const sides = view.battle ? battleSides(view) : null
    const isDefender = sides !== null && sides.defenderPid === view.you
    // 防御側の応答（ブロック）が可能か：フラッシュタイミングの外（フラッシュ①終了後）でのみ行える
    const canDefend = isDefender && !view.isFlashTiming
    // ブロック判定用：現在のバトルのアタッカー（同時アタックなら2枚。どちらかをブロックできれば押せる）
    const attackers = sides ? attackingIds(view).flatMap((id) => findCombatant(view.players[sides.attackerPid], id) ?? []) : []

    const el = document.createElement("div")
    el.className = m.type === "ultimate" ? "card ultimate" : "card"
    if (m.nexusKind === "grandwalker") el.classList.add("grandwalker")
    el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
    el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
    // 縁は**今の色**（合体したブレイヴ・付与された色を含む）。多色はカードの周りを等分に塗り分ける
    //（下から時計回りなので、2色は左半分・右半分。6色でもどの辺にも複数の色が出る）
    el.style.setProperty("--frame", frameGradient(displayOrder(instColors(inst))))
    if (inst.isRested) el.classList.add("rested")
    if (inst.heavyRested) el.classList.add("heavy-rested")
    el.dataset.instanceId = inst.instanceId
    el.dataset.cardId = inst.cardId
    el.dataset.side = ownerPid === view.you ? "mine" : "opp"
    if (isFlipHidden(inst.instanceId)) {
        el.classList.add("vfx-rebirth-hidden")
    }
    if (view.cardPick && view.cardPick.cards.some((c) => c.rebirth?.instanceId === inst.instanceId)) {
        el.classList.add("rebirth-candidate")
        if (activeRebirthInstanceId(view.cardPick) === inst.instanceId) el.classList.add("rebirth-focus")
    }

    // 現在のフェーズで発動しているステップ効果があるか。step:"each"（【呪縛】）は全ステップ、
    // condition（soulCoreIn 等）はサーバーの発火判定と同じ stepConditionMet で見る（#1717）。
    // selfWasRefreshedThisStep だけは判定材料（このステップで回復した個体）が配信されないので、
    // 不成立と決めつけず従来どおり出す
    const hasActiveStepEffect = m.effects.some((e) => {
        if (e.kind !== "step") return false
        if (e.step !== view.phase && e.step !== "each") return false
        const isOwnerTurn = view.turnPlayer === ownerPid
        if (e.turn === "own" && !isOwnerTurn) return false
        if (e.turn === "opponent" && isOwnerTurn) return false
        if (!effectActiveAtLevel(e.levels, level)) return false
        if (e.condition === undefined || e.condition === "selfWasRefreshedThisStep") return true
        return stepConditionMet(view, ownerPid, inst, e.condition, undefined)
    })
    const states: CardStateEntry[] = []
    if (hasActiveStepEffect) {
        el.classList.add("step-active")
        states.push({ kind: "step-active", label: tr`発動中`, desc: tr`現在のステップで発動中の効果がある` })
    }

    // 【六天連鎖】は条件を満たして効いているときだけ「六天」と出す（#1717。封印はライフの
    // ソウルコアで分かるので札は出さない）。効いているかは効果文から推し量らず、効果データの
    // 条件を共有層の判定（checkAuraCondition / ownSymbolColorCount）で読む
    const rokutenActive = m.effects.some((e) => {
        if (!("keyword" in e) || e.keyword !== "rokutenRensha") return false
        if ("levels" in e && !effectActiveAtLevel(e.levels, level)) return false
        if ("condition" in e && e.condition !== undefined && typeof e.condition === "object" && "ownSymbolColorsAtLeast" in e.condition) {
            return checkAuraCondition(view, ownerPid, e.condition, inst)
        }
        // 誘発型は action の if（count: "ownSymbolColors"）に条件が入る
        const stack: unknown[] = ["action" in e ? e.action : undefined]
        while (stack.length > 0) {
            const a = stack.pop()
            if (a === null || typeof a !== "object") continue
            const o = a as Record<string, unknown>
            const cond = o.cond as Record<string, unknown> | undefined
            if (o.type === "if" && cond?.count === "ownSymbolColors" && typeof cond.atLeast === "number") {
                return ownSymbolColorCount(view.players[ownerPid]) >= cond.atLeast
            }
            for (const v of Object.values(o)) {
                if (Array.isArray(v)) stack.push(...v)
                else if (v !== null && typeof v === "object") stack.push(v)
            }
        }
        return false
    })
    if (rokutenActive) {
        states.push({ kind: "rokuten", label: tr`六天`, desc: tr`【六天連鎖】の条件を満たしている` })
    }

    if (inst.asSpiritThisTurn) {
        states.push({ kind: "as-spirit", label: tr`スピリット化中`, desc: tr`このターン、スピリットとして扱っている` })
    }
    if (showsInSpiritZone(inst)) {
        states.push({ kind: "as-spirit", label: tr`転神`, desc: tr`【転神】中：スピリットとしても扱う` })
    }

    // 期間つき効果でアタック不可（ピュアエリクサー等で回復した個体・「〜すべてはアタックできない」）
    if (!isNexus && cantActByTimed(view, inst)) {
        states.push({ kind: "cant-attack", label: tr`アタック不可`, desc: tr`このターン、アタックできない` })
    }

    // 合体しているブレイヴ。実体は field.combinedBraves にいて braveRefs で参照されており、
    // 単独のカードとして場に並ばない（BRAVE.md §2.3）ので、ホストのカードの中に名前とLvを出す。
    // BP・シンボル・コストは既に合体後の値が effectiveBp などから出ている
    if (!isNexus || m.nexusKind === "grandwalker") {
        const braves = bravesOf(view.players[ownerPid], inst).filter((b) => !suppressBraveIds?.has(b.instanceId))
        const canManipulateBrave = isMine && myTurn && view.phase === "main" && !view.battle && view.pendingChoice === null
        // 選択候補のブレイヴがいる間は、3つ以上でも1枚ずつの行で出す（候補を押せるように。SD39-014）
        const braveCandidate = view.pendingChoice?.pid === view.you && braves.some((b) => (view.pendingChoice?.candidates ?? []).includes(b.instanceId))
        if (braves.length >= 3 && !braveCandidate) {
            // 3つ以上合体：1枚の札にまとめてカードの幅に収め、隣のカードに重ねない（#985）。
            // 中身の一覧と分離・交換は PC は左側の .brave-ops とツールチップ、スマホは下の欄（cardDock）に出す
            el.classList.add("has-brave-stack")
            const uniqueColors = DISPLAY_ORDER.filter((c) => braves.some((b) => master(b.cardId).colors.includes(c)))
            const entries: BraveStackEntry[] = braves.map((brave) => {
                const bm = master(brave.cardId)
                const entry = makeBraveEntry(brave)
                if (canManipulateBrave) {
                    if (canDetachBrave(view, view.you, brave.instanceId)) {
                        const need = minLevelCores(bm)
                        const detachBtn = document.createElement("button")
                        detachBtn.dataset.detach = brave.instanceId
                        detachBtn.textContent = tr`分離`
                        detachBtn.title = tr`分離してスピリット状態にする（コア${need}個が必要）`
                        entry.detachBtn = detachBtn
                    }
                    if (braveExchangeTargets(view, view.you, brave.instanceId).length > 0) {
                        const exBtn = document.createElement("button")
                        exBtn.dataset.exchange = brave.instanceId
                        exBtn.textContent = tr`交換`
                        exBtn.title = tr`別のスピリットに合体させ直す（コアは動かない）`
                        entry.exchangeBtn = exBtn
                    }
                    const comb = secondCombineBtn(view, brave)
                    if (comb) entry.combineBtn = comb
                }
                return entry
            })
            braveStacks.set(el, entries)
            attachBraveOps(el, entries)

            const badge = document.createElement("div")
            badge.className = "brave-stack-badge"
            badge.dataset.count = String(braves.length)
            badge.dataset.colors = String(uniqueColors.length)
            badge.title = tr`合体ブレイヴ×${braves.length}: ${entries.map((e) => e.name).join(" / ")}`
            const dots = document.createElement("span")
            dots.className = "brave-stack-dots"
            for (const c of uniqueColors) {
                const dot = document.createElement("span")
                dot.className = `brave-color-dot bg-dot-${c}`
                dots.appendChild(dot)
            }
            const label = document.createElement("span")
            label.className = "brave-stack-label"
            label.textContent = tr`ブレイヴ`
            const count = document.createElement("span")
            count.className = "brave-stack-count"
            count.textContent = `×${braves.length}`
            badge.append(dots, label, count)
            el.appendChild(badge)
        } else if (braves.length > 0) {
            // ホストの**右へ半分ずらして重ねる**（BRAVE.md §6.4。実物の合体の見た目に寄せる）。
            // ずらしたぶんの幅は has-brave の margin-right で確保する（隣のカードと重ならないように）
            el.classList.add("has-brave")
            const box = document.createElement("div")
            box.className = "brave-combined-box"
            const entries: BraveStackEntry[] = []
            for (const brave of braves) {
                const row = document.createElement("div")
                row.className = "brave-combined has-brave-art"
                row.dataset.instanceId = brave.instanceId
                row.dataset.cardId = brave.cardId
                if (view.pendingChoice?.pid === view.you && (view.pendingChoice.candidates ?? []).includes(brave.instanceId)) {
                    row.classList.add("targetable", "clickable")
                }
                if (view.pendingChoice?.pid === view.you && view.pendingChoice.selectedIds?.includes(brave.instanceId)) {
                    row.classList.add("choice-selected")
                    const badge = document.createElement("div")
                    badge.className = "choice-selected-badge"
                    badge.textContent = "✓"
                    badge.setAttribute("aria-label", tr`選択中`)
                    row.appendChild(badge)
                }
                const braveMaster = master(brave.cardId)
                row.style.setProperty("--c-main", `var(--c-${braveMaster.colors[0]})`)
                row.style.setProperty("--c-sub", `var(--c-${braveMaster.colors[braveMaster.colors.length > 1 ? 1 : 0]})`)
                const braveName = cardName(braveMaster)
                // はみ出す幅は40pxしかないので、名前は**縦書き**で出す（日本語はこの向きで読める）。
                // 収まらない分は省略されるので、フル名は title 属性で見せる。
                // レベルは出さない（合体中のブレイヴのレベルはホストのコア数で決まるので、
                // ホストのカードが出している Lv 表示と二重になる。2026-09-02 ユーザー指示）
                const nameEl = document.createElement("span")
                nameEl.className = "brave-name"
                nameEl.textContent = braveName
                row.appendChild(nameEl)
                // 配置は画像ありの1つにそろえ、絵が読めなければ名前の板が見える（2026-12-22 利用者決定）
                const artUrl = cardImageUrl(brave.cardId)
                if (artUrl !== null) {
                    const art = document.createElement("img")
                    art.className = "brave-art"
                    art.alt = ""
                    art.src = artUrl
                    art.onerror = () => art.remove()
                    row.appendChild(art)
                }
                const slot = (inst.braveRefs ?? []).find((r) => r.instanceId === brave.instanceId)?.slot
                if (slot === "left" || slot === "right") {
                    row.dataset.braveSlot = slot
                    box.classList.add("has-imajin-single")
                    if (slot === "right") el.classList.add("has-brave-left")
                }
                row.title = slot === "left" ? tr`左合体中: ${braveName}` : slot === "right" ? tr`右合体中: ${braveName}` : tr`合体中: ${braveName}`
                const entry = makeBraveEntry(brave)
                // メインステップの任意分離（§6.4）。自分のブレイヴだけ、自分のメインステップに出す（判定はサーバーと共有）
                if (canManipulateBrave) {
                    if (canDetachBrave(view, view.you, brave.instanceId)) {
                        const need = minLevelCores(master(brave.cardId))
                        const btn = document.createElement("button")
                        btn.dataset.detach = brave.instanceId
                        btn.textContent = tr`分離`
                        btn.title = tr`分離してスピリット状態にする（コア${need}個が必要）`
                        entry.detachBtn = btn
                        if (mobile.matches) offer(el, btn, () => {}, braveName)
                    }
                    const canSwapSelf = canSwapImajinSlot(view, view.you, brave.instanceId)
                    if (braveExchangeTargets(view, view.you, brave.instanceId).length > 0 || canSwapSelf) {
                        const ex = document.createElement("button")
                        ex.dataset.exchange = brave.instanceId
                        ex.textContent = tr`交換`
                        ex.title = canSwapSelf
                            ? tr`別のスピリットに合体させ直す（${cardName(master(inst.cardId))}をもう一度押すと、左右が入れ替わる）`
                            : tr`別のスピリットに合体させ直す（コアは動かない）`
                        entry.exchangeBtn = ex
                        if (mobile.matches) offer(el, ex, () => {}, braveName)
                    }
                    const comb = secondCombineBtn(view, brave)
                    if (comb) {
                        entry.combineBtn = comb
                        if (mobile.matches) offer(el, comb, () => {}, braveName)
                    }
                }
                entries.push(entry)
                box.appendChild(row)
            }
            el.appendChild(box)
            if (entries.length >= 2) braveStacks.set(el, entries)
            attachBraveOps(el, entries)
        }
    }

    let unexhaustable = false
    if (isNexus && view.phase === "attack") {
        const otherPid = Object.keys(view.players).find(id => id !== ownerPid) as PlayerId
        if (otherPid) {
            const otherNexuses = view.players[otherPid].field.nexuses
            for (const n of otherNexuses) {
                if (n.cardId === "BS09-063" && levelOf(n).level >= 2) {
                    unexhaustable = true
                    break
                }
            }
        }
    }
    if (unexhaustable) {
        el.classList.add("unexhaustable")
        states.push({ kind: "unexhaustable", label: tr`疲労不可`, desc: tr`アタックステップ中、疲労できない` })
    }
    // 煌臨元カードは公開情報で、相手のものも見られる（Q1068）。3つ以上で畳まれても残るよう先頭に置く
    const kourinOrigins = inst.kourinOrigins ?? []
    if (kourinOrigins.length > 0) {
        states.unshift({ kind: "kourin", label: tr`煌臨元${kourinOrigins.length}`, shortLabel: tr`煌${kourinOrigins.length}`, desc: tr`${kourinOrigins.map((id) => cardName(master(id))).join("・")}（押すと一覧）`, kourinOriginsOf: inst.instanceId })
        // 下に重なっているカードの端を2枚まで見せる（【煌臨中】＝煌臨元カードが1枚以上ある間。Q1041）
        el.classList.add("has-kourin-under")
        kourinOrigins.slice(0, 2).forEach((id, i) => {
            const edge = document.createElement("div")
            edge.className = `kourin-under kourin-under-${i + 1} ${master(id).colors[0] ?? ""}`
            el.appendChild(edge)
        })
    }
    // 【毒刃】などで下に裏向きで置いたカード。枚数だけ届く。煌臨元カードではない（Q1042）ので、端は見せず札だけにする
    const under = inst.underCards?.length ?? inst.underCount ?? 0
    if (under > 0) {
        // 自分で自分の下に置くカード（placeUnderSelf）以外は、下に置かれるのは【毒刃】だけ
        const isSelfUnder = JSON.stringify(m.effects).includes('"placeUnderSelf"')
        states.splice(kourinOrigins.length > 0 ? 1 : 0, 0, {
            kind: "under",
            label: isSelfUnder ? tr`裏${under}` : tr`毒刃${under}`,
            shortLabel: isSelfUnder ? tr`裏${under}` : tr`毒${under}`,
            desc: tr`下に裏向きのカードが${under}枚（煌臨元カードではない）`,
        })
    }
    if (inst.deckSideCores !== undefined && inst.deckSideCores > 0) {
        states.push({ kind: "deck-side", label: tr`デッキ横${inst.deckSideCores}`, shortLabel: tr`横${inst.deckSideCores}`, desc: tr`このカードがデッキの横に置いたコアが${inst.deckSideCores}個` })
    }
    // フィールドに置いたカード（素材）。公開情報で両者に出す。
    // このターンの間に効果とシンボルを得ているスピリットでは札の色を明るくし、説明にも枚数を出す。
    // 置いたカードが0枚のときやキマイラガン以外の引き継ぎ先スピリット（Q18807）では、得ている枚数を出す。
    const gainedCards = isNexus
        ? []
        : view.players[ownerPid].turnVirtualInstances
              .filter((v) => v.lentSpiritHostId === inst.instanceId)
              .map((v) => v.cardId)
    const kimeraCards = view.players[ownerPid].kimeraCards
    const isKimeraUser = usesKimeraCards(m)
    if ((isKimeraUser && kimeraCards.length > 0) || gainedCards.length > 0) {
        const badgeCount = isKimeraUser && kimeraCards.length > 0 ? kimeraCards.length : gainedCards.length
        const shownIds = isKimeraUser && kimeraCards.length > 0 ? kimeraCards : gainedCards
        const desc = gainedCards.length > 0
            ? tr`このターンの間、${gainedCards.length}枚の効果とシンボルを得ている（押すと一覧）`
            : tr`${shownIds.map((id) => cardName(master(id))).join("・")}（押すと一覧）`
        states.push({
            kind: "kimera-material",
            label: tr`素材${badgeCount}`,
            shortLabel: tr`素${badgeCount}`,
            desc,
            kimeraMaterialOf: ownerPid,
            ...(isNexus ? {} : { kimeraHostInstanceId: inst.instanceId }),
            kimeraGainedActive: gainedCards.length > 0,
        })
    }
    if (states.length > 0) {
        states.sort((a, b) => STATE_ORDER[a.kind] - STATE_ORDER[b.kind])
        cardStates.set(el, states)
        el.appendChild(stateBadgesEl(states))
    }

    attachCardArt(el, inst.cardId, m.name)

    const name = document.createElement("div")
    name.className = "name"
    name.textContent = cardName(m)
    el.appendChild(name)

    // Lv・BP・コア数は .card-overlay にまとめる。画像表示のときは疲労で回転しても
    // 正位置のまま読めるよう、この枠だけ逆回転させる（CSS）。画像なしなら display:contents で素通し
    const overlay = document.createElement("div")
    overlay.className = "card-overlay"
    const stats = document.createElement("div")
    stats.className = "stats"
    const lvEl = document.createElement("span")
    lvEl.className = `stat-lv lv-color-${level}`
    lvEl.textContent = `Lv${level}`
    stats.appendChild(lvEl)
    if (!isNexus) {
        const bpEl = document.createElement("span")
        bpEl.className = "stat-bp"
        bpEl.append(labelEl("BP"), `${bp}${inst.tempBpBuff ? "↑" : ""}`)
        stats.append(" ", bpEl)
    }
    overlay.appendChild(stats)

    // コストバッジを左上に表示
    const costBadge = document.createElement("div")
    costBadge.className = `cost-badge cost-${m.type}`
    // 合体中はブレイヴのコストを足した値（instBaseCost。効果の「コスト◯以下」と同じ値）
    costBadge.textContent = String(instBaseCost(inst))
    el.appendChild(costBadge)

    const cores = document.createElement("div")
    cores.className = "cores"
    const soulOnThis =
        view.players[ownerPid].soulCore?.zone === "instance" &&
        view.players[ownerPid].soulCore.instanceId === inst.instanceId
    // 支払いモード中は支払い後のコア数を並記する（PC は「コア 4→2」、スマホは下の .spread-core-delta で「4→2」を出す）
    const payAssigned = ui.paying?.assigned[inst.instanceId] ?? 0
    const paySoulHere = ui.paying?.soulPayInstanceId === inst.instanceId ? 1 : 0
    const afterPay = inst.cores - payAssigned - paySoulHere
    cores.append(coreIcon(), labelEl(`${tr`コア`} `), `${inst.cores}${!mobile.matches && afterPay !== inst.cores ? `→${afterPay}` : ""}`)
    // 創界石ネクサスは「たまった数/裏返すのに要る数」と、その数だけの玉を出す（docs/design/TENSEI_LATTER.md §6）
    const unsealNeed = unsealNeedOf(m)
    if (unsealNeed !== null) {
        el.classList.add("creation-stone")
        if (inst.cores >= unsealNeed) el.classList.add("unseal-full")
        cores.replaceChildren(el2("span", "unseal-count", `${inst.cores}/${unsealNeed}`))
        cores.title = tr`《解封》でたまったコア${inst.cores}個（${unsealNeed}個以上で転醒できる）`
        const gauge = document.createElement("div")
        gauge.className = "unseal-gauge"
        for (let i = 0; i < unsealNeed; i++) gauge.appendChild(el2("i", i < inst.cores ? "on" : "", ""))
        el.appendChild(gauge)
    }
    overlay.appendChild(cores)
    el.appendChild(overlay)
    // §8.4：数字は合計（ソウルコア込み）。印はカードに重ねるこの1つだけにする（数字の横にも添えると2個載っているように見えた。2026-12-13 ユーザー決定）
    if (soulOnThis) {
        const soulBadge = document.createElement("div")
        soulBadge.className = "soul-core-badge"
        soulBadge.title = tr`[ソウルコア]`
        el.appendChild(soulBadge)
    }

    const symbolsDiv = document.createElement("div")
    symbolsDiv.className = "symbols"
    // シンボル1つずつの面（色・神・極、付与色と合体中ブレイヴの分込み）を共通の入口から読む（#2546。
    // ホストの印刷シンボルだけ数えると、神シンボルを持つブレイヴの合体分が表示から漏れる）。
    // 「◯色としても扱う」ときは、神とその色のどちらか1つとして数える1つの丸になる
    const symbols: SymbolFace[][] = instanceSymbolFaces(inst).map((u) => [
        ...(u.includes("god") ? ["god" as const] : []),
        ...(u.includes("ultimate") ? ["ultimate" as const] : []),
        ...displayOrder(u.filter((x): x is Color => x !== "god" && x !== "ultimate")),
    ])
    const totalSymbols = symbols.length
    // シンボル2つ以上は列が左へ伸びてコア数・Lv・BP に被るので、下部に余白を空ける（#1283。CSS の .has-multi-symbols）
    if (totalSymbols >= 2) el.classList.add("has-multi-symbols")
    if (totalSymbols >= 5) {
        // シンボルが5つ以上は「シンボル×数」にまとめてカードの幅に収める（#985）
        el.classList.add("has-compact-symbols")
        symbolsDiv.classList.add("symbols-compact")
        const symColors: SymbolFace[] = [...new Set(symbols.flat())]
        if (symColors.length > 0) {
            symbolsDiv.appendChild(symbolIcon(symColors))
        }
        const countEl = document.createElement("span")
        countEl.className = "sym-count"
        countEl.textContent = `×${totalSymbols}`
        symbolsDiv.appendChild(countEl)
        const parts: string[] = []
        const ultimateMarks = symbols.filter((u) => u.includes("ultimate")).length
        if (ultimateMarks > 0) parts.push(tr`極${ultimateMarks}`)
        const godMarks = symbols.filter((u) => u.includes("god")).length
        if (godMarks > 0) parts.push(tr`神${godMarks}`)
        const colorlessMarks = symbols.filter((u) => u.length === 0).length
        if (colorlessMarks > 0) parts.push(tr`無色${colorlessMarks}`)
        for (const c of DISPLAY_ORDER) {
            const n = symbols.filter((u) => u.includes(c)).length
            if (n > 0) parts.push(`${trText(COLOR_LABELS[c])}${n}`)
        }
        symbolsDiv.title = parts.length > 0 ? tr`シンボル×${totalSymbols}（${parts.join("・")}）` : tr`シンボル×${totalSymbols}`
    } else {
        if (totalSymbols === 0) {
            symbolsDiv.textContent = tr`無`
            symbolsDiv.style.color = "var(--text-muted)"
            symbolsDiv.style.fontSize = "10px"
        }
        symbols.forEach((colors) => symbolsDiv.appendChild(symbolIcon(colors)))
    }
    el.appendChild(symbolsDiv)



    if (isAttacking(view, inst.instanceId)) {
        el.classList.add("attacker-mark")
    }
    if (!view.battle?.blockerInstanceId && view.battle?.designatedBlockerIds?.includes(inst.instanceId)) {
        el.classList.add("designated-blocker")
        const badge = document.createElement("div")
        badge.className = "designated-blocker-badge"
        badge.textContent = tr`ブロック指定`
        el.appendChild(badge)
    }

    // 効果解決中の選択待ち（自分宛）：候補なら最優先でハイライトし、他の操作モードは無視する。
    // ただし**選択の解決として支払い中**（起動効果の召喚コストをフィールドのコアから払う（2026-08-23）・効果のコストや効果による召喚・配置を払う）のときは、
    // コアの割り当てを続けられるよう下の支払いモードへ通す（効果による召喚・配置で、取れるスピリットが光っていなかった。2026-11-25）
    // 選択の待ちの間に支払っているのは、どれも選択の解決のための支払い（起動効果の召喚・効果のコスト・効果による召喚・ブレイヴを残す）。ブレイヴを残すが抜けていて光っていなかった（2026-11-25）
    const payingForChoice = ui.paying !== null
    if (view.pendingChoice && view.pendingChoice.pid === view.you && !payingForChoice) {
        const dist = view.pendingChoice.distributeCores
        if (dist?.destinations.includes(inst.instanceId)) {
            if (coreAllocCanMove(view.pendingChoice, ui.coreAlloc ?? {})) el.classList.add("targetable", "clickable")
            const n = ui.coreAlloc?.[inst.instanceId] ?? 0
            if (n > 0) {
                if (mobile.matches) {
                    const delta = document.createElement("span")
                    delta.className = "spread-core-delta"
                    delta.textContent = `→${inst.cores + n}`
                    cores.appendChild(delta)
                } else {
                    const badge = document.createElement("div")
                    badge.className = "pay-badge alloc-badge"
                    badge.textContent = `+${n}`
                    cardActions(el).appendChild(badge)
                }
            }
            // PC はカードの上に −／＋ を出す（右上の欄に置き先ごとの行を足すと、置き先が増えるたびに下へ伸びた。2026-11-28 ユーザー指摘）。スマホは CSS で隠す
            const step = document.createElement("div")
            step.className = "alloc-step"
            const btn = (label: string, delta: number, disabled: boolean): HTMLButtonElement => {
                const b = document.createElement("button")
                b.textContent = label
                b.dataset.alloc = inst.instanceId
                b.dataset.delta = String(delta)
                b.disabled = disabled
                return b
            }
            const count = document.createElement("span")
            count.textContent = `+${n}`
            step.append(btn("−", -1, n <= 0), count, btn("＋", 1, !coreAllocCanMove(view.pendingChoice, ui.coreAlloc ?? {})))
            cardActions(el).appendChild(step)
        }
        if (view.pendingChoice.candidates.includes(inst.instanceId)) {
            el.classList.add("targetable", "clickable")
        }
        // コア取り除き spread：ここから取った数（＋ドックでためた予定）を残りの数で出す（#927）。
        // スマホではコアの行の中に「→残り」を並べる（#928 レビュー 17:03）。「◆2 −1」だと
        // カード幅 38px に入りきらず右下の色シンボルに当たり、予定の暗い黄土色も背景に沈んだ。
        // 「→1」は文字数が少なくシンボルに当たらない。カードの外に出さないので隣や下の
        // カードに隠れない。PC は従来どおり cardActions のバッジ
        const spread = view.pendingChoice.coreSpread
        if (spread) {
            const pickedN = spread.picked.find((p) => p.id === inst.instanceId)?.count ?? 0
            const plannedN = plannedOf(ui, view.pendingChoice, inst.instanceId)
            if (pickedN + plannedN > 0) {
                if (mobile.matches) {
                    const delta = document.createElement("span")
                    delta.className = "spread-core-delta" + (plannedN > 0 ? " planned" : "")
                    delta.textContent = `→${inst.cores - (pickedN + plannedN)}`
                    cores.appendChild(delta)
                } else {
                    const badge = document.createElement("div")
                    badge.className = "pay-badge spread-badge" + (plannedN > 0 ? " planned" : "")
                    badge.textContent = `−${pickedN + plannedN}`
                    cardActions(el).appendChild(badge)
                }
                if (pickedN > 0) el.classList.add("spread-picked")
            }
        }
        // トグル選択・複数順次選択（pickTargets）で、いま選ばれているもの。
        // 順次選択では選択済みを candidates から外すため、candidates の外で判定する
        if (view.pendingChoice.selectedIds?.includes(inst.instanceId) || (view.cardPick && isCardPicked(view.cardPick, inst.instanceId))) {
            el.classList.add("choice-selected")
            const badge = document.createElement("div")
            badge.className = "choice-selected-badge"
            badge.textContent = "✓"
            badge.setAttribute("aria-label", tr`選択中`)
            el.appendChild(badge)
        }
        if (view.pendingChoice.renjinSecondBlocker?.firstBlockerInstanceId === inst.instanceId) {
            el.classList.add("choice-selected")
            const badge = document.createElement("div")
            badge.className = "designated-blocker-badge"
            badge.textContent = tr`1体目`
            el.appendChild(badge)
        }
        if (view.pendingChoice.blockerDesignate?.pickedIds.includes(inst.instanceId)) {
            el.classList.add("choice-selected")
            const badge = document.createElement("div")
            badge.className = "designated-blocker-badge"
            badge.textContent = tr`指定済`
            el.appendChild(badge)
        }
        return el
    }

    const coresMovable = nexusKindRules(inst.cardId).coresMovable
    if (!coresMovable && isNexus) {
        if (!isMine) return el
        if (ui.combineBrave !== null && ui.combineBrave.candidateIds.includes(inst.instanceId)) {
            el.classList.add("targetable", "clickable")
        }
        if (ui.braveSummonSelect !== null && ui.braveSummonSelect.candidateIds.includes(inst.instanceId)) {
            el.classList.add("targetable")
        }
        // 【音速】（#2525）の支払い中は、候補の創界神ネクサスをスピリットのコアと同じ操作で押せる
        if (ui.paying !== null) {
            const split = paySourceSplitOf(ui.paying, inst.instanceId)
            const normals = usableOn(view, ui.paying, inst)
            syncPayDelta(el, cores, inst.cores, split, "field")
            if (split.normal < normals) el.classList.add("targetable", "clickable")
            return el
        }
        const note = coreLockedNote(view, ui.paying !== null)
        if (note !== null) el.dataset.coreNote = note
        if (ui.paying === null) for (const btn of [...skillButtons(view, inst, mobile.matches), ...domainButtons(view, inst)]) offer(el, btn, (b) => cardActions(el).appendChild(b))
        return el
    }
    if (isNexus) {
        // コア取り除き spread：ここから取った数（＋ドックでためた予定）を残りの数で出す（#927）。
        // スピリットと同じ見た目（→残り）で、リザーブ／トラッシュの印とそろえる（#928 方針変更）。
        // スマホではコアの行の中に「→残り」を並べる（#928 レビュー 17:03）。カードの外に出さない。
        // PC は従来どおり cardActions のバッジ
        if (view.pendingChoice?.coreSpread && view.pendingChoice.pid === view.you && !payingForChoice) {
            const spread = view.pendingChoice.coreSpread
            const pickedN = spread.picked.find((p) => p.id === inst.instanceId)?.count ?? 0
            const plannedN = plannedOf(ui, view.pendingChoice, inst.instanceId)
            if (pickedN + plannedN > 0) {
                if (mobile.matches) {
                    const delta = document.createElement("span")
                    delta.className = "spread-core-delta" + (plannedN > 0 ? " planned" : "")
                    delta.textContent = `→${inst.cores - (pickedN + plannedN)}`
                    cores.appendChild(delta)
                } else {
                    const badge = document.createElement("div")
                    badge.className = "pay-badge spread-badge" + (plannedN > 0 ? " planned" : "")
                    badge.textContent = `−${pickedN + plannedN}`
                    cardActions(el).appendChild(badge)
                }
                if (pickedN > 0) el.classList.add("spread-picked")
            }
        }
        // ネクサスの起動能力（BS11-067 白き楯の長城Lv2＝コアを払ってバトル終了）。
        // 判定はスピリットと同じ共有層（activatableAbilities）に任せる
        if (isMine) attachActivateBadge(el, view, inst)
        // 支払いモード中：自分のネクサス上のコアも支払いに割り当てられる
        if (isMine && ui.paying !== null) {
            const split = paySourceSplitOf(ui.paying, inst.instanceId)
            // 案B-inside: coresには[ソウルコア]が含まれる。[ソウルコア]は専用ボタンで支払うため、
            // クリック割り当ての上限は通常コア数にする（2026-10-06）
            const normals = Math.min(spendableNormals(view, inst), usableOn(view, ui.paying, inst))
            syncPayDelta(el, cores, inst.cores, split, "field")
            if (split.normal < normals) {
                el.classList.add("targetable", "clickable")
            }
            const soulPayHere = split.soul > 0
            // §8.4：ソウルコアは通常のコアとは別の札として出し、この段で支払い元として選べるときだけ表示する
            const stage = ui.paying.step
            const canSelectSoul =
                stage !== undefined
                    ? soulCoreSelectableOn(view, ui.paying, inst.instanceId)
                    : soulOnThis && (soulPayHere || soulCoreRemovableOn(view, ui.paying, inst.instanceId))
            if (canSelectSoul) {
                const soulBtn = document.createElement("button")
                soulBtn.className = "soul-pay-badge"
                soulBtn.dataset.soulpay = inst.instanceId
                const payMode = soulPayHere ? (ui.paying.soulPayMode ?? "cost") : "none"
                if (payMode === "cost") {
                    soulBtn.classList.add("active")
                    soulBtn.title = tr`この個体の[ソウルコア]をコスト支払いに使う（クリックで解除）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`使う`}`
                } else if (payMode === "maintain") {
                    soulBtn.classList.add("active", "maintain")
                    soulBtn.title = tr`この個体の[ソウルコア]を置くコアに使う（クリックで解除）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`置く`}`
                } else {
                    soulBtn.title = tr`この個体の[ソウルコア]を支払いに使う（クリックで選択）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`使わない`}`
                }
                el.appendChild(soulBtn)
            }
            return el
        }
        // コア移動ボタン（メインステップのみ）。ネクサスもコアを置いてレベルを上げ下げできる。
        // ⚠️ ネクサスは clip-path で六角形に切り抜いているため、カード要素の**子**に置くと
        // ボタンごとクリップされて消える（「−」が見えない・「+」が押しにくい原因）。
        // クリップされないラッパーの直下へ、カードと**兄弟**として置く
        if (isMine && myMainFree && !view.pendingChoice) {
            const levelsToUse = inst.asSpiritThisTurn?.levels ?? m.levels
            const btns = coreButtonsEl(inst.instanceId, inst.cores, levelsToUse, {
                soulHere: soulOnThis,
                soulInReserve: view.players[view.you].soulCore?.zone === "reserve",
                canSoulSwap: soulOnThis && ui.paying === null,
            })
            if (mobile.matches) {
                offerCoreButtons(el, btns, () => {})
                return el
            }
            const slot = document.createElement("div")
            slot.className = "nexus-slot"
            slot.append(el, btns)
            return slot
        }
        return el
    }

    // フラッシュ中で自分が優先権を持つか（覚醒可否の判定に使用）
    const inFlash =
        !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you

    if (isMine) {
        // 選択待ち中（自分・相手いずれか宛）は自分側の操作UIをすべて抑止する
        // （自分宛のときはこの関数はここに到達する前に既にreturn済み。ここに来るのは
        // 「相手宛のpendingChoice」または「pendingChoiceなし」のケースのみ）。
        // 選択の解決として支払い中のときだけは、下の支払いモードへ通す（2026-08-23）
        if (view.pendingChoice && !payingForChoice) {
            return el
        }
        // 支払いモード中：割り当て済みコア数をバッジ表示し、割り当て可能なら強調表示のみ行う
        // （他の操作（コア移動・アタック・覚醒等）と競合しないよう、ここで処理を打ち切る）
        if (ui.paying !== null) {
            if (!coresMovable) {
                const note = coreLockedNote(view, true)
                if (note !== null) el.dataset.coreNote = note
                return el
            }
            const split = paySourceSplitOf(ui.paying, inst.instanceId)
            // 案B-inside: coresには[ソウルコア]が含まれる。[ソウルコア]は専用ボタンで支払うため、
            // クリック割り当ての上限は通常コア数にする（2026-10-06）
            const normals = Math.min(spendableNormals(view, inst), usableOn(view, ui.paying, inst))
            syncPayDelta(el, cores, inst.cores, split, "field")
            if (split.normal < normals) {
                el.classList.add("targetable", "clickable")
            }
            if (ui.paying.step === "cost") {
                const ownPreludes = payingPreludeSpecs(view, ui.paying).filter((s) => s.side === "own")
                if (payReducing(view, ui.paying) && ownPreludes.some((s) => s.candidateIds.includes(inst.instanceId))) {
                    el.classList.add("targetable", "clickable")
                }
                if (ownPreludes.some((s) => preludeTargetOf(s, ui.paying!.preludeTargets).includes(inst.instanceId))) {
                    el.classList.add("choice-selected")
                    const badge = document.createElement("div")
                    badge.className = "choice-selected-badge"
                    badge.textContent = "✓"
                    badge.setAttribute("aria-label", tr`選択中`)
                    el.appendChild(badge)
                }
            }
            const soulPayHere = split.soul > 0
            // §8.4：ソウルコアは通常のコアとは別の札として出し、この段で支払い元として選べるときだけ表示する
            const stage = ui.paying.step
            const canSelectSoul =
                stage !== undefined
                    ? soulCoreSelectableOn(view, ui.paying, inst.instanceId)
                    : soulOnThis && (soulPayHere || soulCoreRemovableOn(view, ui.paying, inst.instanceId))
            if (canSelectSoul) {
                const soulBtn = document.createElement("button")
                soulBtn.className = "soul-pay-badge"
                soulBtn.dataset.soulpay = inst.instanceId
                const payMode = soulPayHere ? (ui.paying.soulPayMode ?? "cost") : "none"
                if (payMode === "cost") {
                    soulBtn.classList.add("active")
                    soulBtn.title = tr`この個体の[ソウルコア]をコスト支払いに使う（クリックで解除）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`使う`}`
                } else if (payMode === "maintain") {
                    soulBtn.classList.add("active", "maintain")
                    soulBtn.title = tr`この個体の[ソウルコア]を置くコアに使う（クリックで解除）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`置く`}`
                } else {
                    soulBtn.title = tr`この個体の[ソウルコア]を支払いに使う（クリックで選択）`
                    soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`使わない`}`
                }
                el.appendChild(soulBtn)
            }
            return el
        }
        // 覚醒モード中：移動先を強調し、他の自分スピリットを移動元候補として表示
        if (ui.awakenTarget !== null) {
            if (inst.instanceId === ui.awakenTarget) {
                el.classList.add("choice-selected", "clickable")
            } else if (coresMovable && inst.cores >= 1) {
                el.classList.add("targetable", "clickable")
            }
            return el
        }
        if (ui.coAttack !== null || ui.blockTarget !== null) {
            if (inst.instanceId === (ui.coAttack?.attackerInstanceId ?? ui.blockTarget?.blockerInstanceId) || ui.coAttack?.coAttackerInstanceIds.includes(inst.instanceId)) el.classList.add("choice-selected")
            else if (ui.coAttack?.candidateIds.includes(inst.instanceId)) el.classList.add("targetable", "clickable")
            return el
        }
        // 指定アタックの対象選択モード中：他の操作（ブロック・対象選択・覚醒等）を抑止する
        if (ui.directedAttack !== null) {
            if (inst.instanceId === ui.directedAttack.attackerInstanceId) {
                el.classList.add("choice-selected")
            }
            return el
        }
        // 入れ替え召喚の対象選択中
        if (ui.battleSwapSummon !== null) {
            if (ui.battleSwapSummon.substituteInstanceIds.includes(inst.instanceId)) {
                el.classList.add("targetable", "clickable")
            }
            return el
        }
        // 対象選択中（自分側）
        if (coresMovable && ui.targeting?.side === "self") el.classList.add("targetable", "clickable")
        // 覚醒可能（フラッシュ中で優先権あり）：バッジのクリックで覚醒モード開始
        if (inFlash && canAwaken(view, inst)) {
            const badge = document.createElement("button")
            badge.className = "awaken-badge"
            badge.dataset.awaken = inst.instanceId
            badge.textContent = tr`覚醒可能`
            badge.title = tr`クリックしてコアの移動元を選ぶ`
            offer(el, badge, (b) => cardActions(el).appendChild(b))
        }
        // メインステップの任意合体（BRAVE.md §6.4）：スピリット状態のブレイヴにだけ「合体」を出す。
        // 候補の列挙は braveCombineCandidates に一本化する（サーバーの受理条件と同じ実装）
        if (myTurn && view.phase === "main" && !view.battle && master(inst.cardId).type === "brave") {
            const candidates = braveCombineCandidates(view, view.you, inst.cardId, { braveInstanceId: inst.instanceId })
            if (candidates.length > 0) {
                const badge = document.createElement("button")
                badge.className = "combine-badge"
                badge.dataset.combine = inst.instanceId
                badge.textContent = tr`合体`
                badge.title = tr`クリックして合体先のスピリットを選ぶ（このブレイヴのコアはリザーブへ戻る）`
                offer(el, badge, (b) => cardActions(el).appendChild(b))
            }
        }
        // 任意合体・交換モード中：合体先・交換先に選べるスピリットを、ほかの対象選択と同じ
        // 水色の枠（targetable）で強調する（2026-12-21 ユーザー指示）
        if (ui.combineBrave !== null && ui.combineBrave.candidateIds.includes(inst.instanceId)) {
            el.classList.add("targetable", "clickable")
        }
        // ブレイヴ召喚の合体先選択中：合体先に選べるスピリットを .targetable で強調する
        if (ui.braveSummonSelect !== null && ui.braveSummonSelect.candidateIds.includes(inst.instanceId)) {
            el.classList.add("targetable")
        }
        // 《煌臨》の相手選択中：煌臨元に選べるスピリットを .targetable で強調する
        if (ui.kourinSelect !== null && ui.kourinSelect.candidateIds.includes(inst.instanceId)) {
            el.classList.add("targetable", "clickable")
        }
        // 起動能力（フラッシュ中のバトル／自分のメインステップで任意発動）：バッジのクリックで発動。
        // 出す条件は共有層の activatableAbilities が一手に判定する（サーバーの受理条件と同じ実装）。
        // 複数発動可能なら（合体ブレイヴのぶん＋ホスト自身のぶん）、押してから選ばせる（#772）
        if (!coresMovable) {
            const note = coreLockedNote(view, false)
            if (note !== null) el.dataset.coreNote = note
            for (const btn of [...skillButtons(view, inst, mobile.matches), ...domainButtons(view, inst)]) offer(el, btn, (b) => cardActions(el).appendChild(b))
        } else {
            attachActivateBadge(el, view, inst)
        }
        // フィールド全体制約（魔帝の墓標）：コア1個しか置いていないスピリット／アルティメットはアタック/ブロック不可（装甲判定込み）
        const singleCoreLocked = instSingleCoreCantAct(view, ownerPid, inst)
        // このスピリットはアタックできない（カイザレオン大帝Lv1・スピリット状態の異魔神ブレイヴ。サーバー validateAttack と共有）
        const cantAttack = instCantAttack(view, ownerPid, inst)
        // このターンの間だけの全体制約（ヘビィゲート）：コストがmaxCost以下のスピリットはアタック/ブロック不可
        // フィールド全体制約（BS05白夜の虚空／青嵐の虚空／BS02グレートウォール）：コスト条件に合うスピリットはアタック/ブロック不可
        // （道化師クランの付与コストも考慮する instCostCantAct を使う）
        const costLocked = cantActByTimed(view, inst) || instCostCantAct(view, inst)
        // アタック可能（先攻1ターン目はアタック禁止。疲労状態でも【追撃】なら重疲労アタック可）
        if (
            myTurn &&
            view.phase === "attack" &&
            view.turn !== 1 &&
            !view.battle &&
            canAttackInCurrentPosture(view, ownerPid, inst) &&
            !singleCoreLocked &&
            !cantAttack &&
            !costLocked &&
            level >= 1
        ) {
            el.classList.add("clickable", "usable")
        }
        // ブロック可能（cantBlock / cantBlockLowerBp / unblockableBy / singleCoreCantAct の制約を反映）。
        // BS31-004-1 でブロッカーが指定されているときは、指定個体だけがブロック可能（疲労・アルティメット可）で、
        // それ以外はブロック不可として暗く見せる
        const designated = canDefend && !view.battle?.blockerInstanceId ? activeDesignatedBlockerIds(view, ownerPid) : []
        const isDesignated = designated.includes(inst.instanceId)
        if (designated.length > 0 && !isDesignated) {
            el.classList.add("block-locked")
        } else if (
            canDefend &&
            !view.battle?.blockerInstanceId &&
            !isAttacking(view, inst.instanceId) &&
            !singleCoreLocked &&
            !costLocked &&
            level >= 1 &&
            (m.type !== "ultimate" || isDesignated) &&
            (!sides || attackers.length === 0 || attackers.some((attacker) => canBlockAttacker(view, ownerPid, inst, sides.attackerPid, attacker, isDesignated ? { ignoreRested: true } : undefined)))
        ) {
            el.classList.add("clickable", "usable")
        }
        // [ソウルコア]の1:1交換モード中: 交換相手（通常コア1個以上の自分の個体）をハイライト
        if (coresMovable && ui.soulSwapSelect !== null && ui.soulSwapSelect.fromInstanceId !== inst.instanceId && inst.cores >= 1) {
            el.classList.add("targetable", "clickable")
        }
        // コア移動ボタン（メインステップのみ）＋[ソウルコア]の置き/戻し・1:1交換
        if (coresMovable && myMainFree) {
            const levelsToUse = inst.asSpiritThisTurn?.levels ?? m.levels
            offerCoreButtons(el, coreButtonsEl(inst.instanceId, inst.cores, levelsToUse, {
                soulHere: soulOnThis,
                soulInReserve: view.players[view.you].soulCore?.zone === "reserve",
                canSoulSwap: view.pendingChoice === null && soulOnThis && ui.paying === null,
            }), (b) => el.appendChild(b))
        }
    } else {
        // 支払いモード中：summonPrelude（相手スピリットの疲労など）の対象を強調・選択表示する
        if (ui.paying !== null) {
            if (ui.paying.step === "cost") {
                const oppPreludes = payingPreludeSpecs(view, ui.paying).filter((s) => s.side === "opponent")
                if (payReducing(view, ui.paying) && oppPreludes.some((s) => s.candidateIds.includes(inst.instanceId))) {
                    el.classList.add("targetable", "clickable")
                }
                if (oppPreludes.some((s) => preludeTargetOf(s, ui.paying!.preludeTargets).includes(inst.instanceId))) {
                    el.classList.add("choice-selected")
                    const badge = document.createElement("div")
                    badge.className = "choice-selected-badge"
                    badge.textContent = "✓"
                    badge.setAttribute("aria-label", tr`選択中`)
                    el.appendChild(badge)
                }
            }
            return el
        }
        if (ui.blockTarget !== null) {
            if (ui.blockTarget.attackerIds.includes(inst.instanceId)) el.classList.add("targetable", "clickable")
            return el
        }
        // 指定アタックの対象選択モード中：フィルタに合う相手スピリットのみ選択可能
        if (ui.directedAttack !== null) {
            const attackerInst = findCombatant(view.players[view.you], ui.directedAttack.attackerInstanceId)
            const attacker = attackerInst ? { pid: view.you, inst: attackerInst } : undefined
            if (matchesDirectedAttackFilter(ui.directedAttack.filter, inst, view, ownerPid, attacker)) {
                el.classList.add("targetable", "clickable")
            }
            return el
        }
        // 対象選択中（相手側）。耐性の判定は共有層に一本化されている（サーバーとまったく同じ表を通る）
        if (coresMovable && ui.targeting?.side === "opponent") {
            const usingCardId = view.players[view.you].hand?.[ui.targeting.handIndex]
            const usingColors = usingCardId ? master(usingCardId).colors : undefined
            const resisted = boardResistanceAgainst(view, ownerPid, inst, {
                op: "other",
                scope: "targeted",
                actorPid: view.you,
                sourceType: "magic",
                ...(usingColors ? { sourceColors: usingColors } : {}),
            })
            if (!resisted) el.classList.add("targetable", "clickable")
        }
    }

    return el
}

// 縁とシンボルで色を並べる順。固定順にして、同じ色の組み合わせは同じ見た目にする。
// 白と紫は見分けにくいので隣り合わせない（2026-11-13 ユーザー指示）。縁もシンボルも一周つながるので、端どうしも隣とみなす。
// 2〜3色はどう並べても隣になるので固定順のまま
const DISPLAY_ORDER: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
function displayOrder(colors: readonly Color[]): Color[] {
    const ordered = DISPLAY_ORDER.filter((c) => colors.includes(c))
    const p = ordered.indexOf("purple")
    const w = ordered.indexOf("white")
    const n = ordered.length
    if (n < 4 || p < 0 || w < 0 || (Math.abs(p - w) !== 1 && Math.abs(p - w) !== n - 1)) return ordered
    const others = ordered.filter((c) => c !== "purple" && c !== "white")
    return ["purple", others[0]!, "white", ...others.slice(1)]
}

// 色の列を、カードの周りに等分した円錐グラデーションにする（色が無ければ灰色）。
// 境目は線にせず、前後 BLUR% ずつ隣の色と混ぜてぼかす。下の継ぎ目（0%＝100%）も最後と最初の色の中間でつなぐ
const FRAME_BLUR = 4
function frameGradient(colors: readonly string[]): string {
    if (colors.length === 0) return "linear-gradient(#555, #555)"
    if (colors.length === 1) return `linear-gradient(var(--c-${colors[0]}), var(--c-${colors[0]}))`
    const step = 100 / colors.length
    const blur = Math.min(FRAME_BLUR, step / 4)
    const seam = `color-mix(in srgb, var(--c-${colors[colors.length - 1]}), var(--c-${colors[0]}))`
    const stops = colors.map((c, i) => `var(--c-${c}) ${i * step + blur}% ${(i + 1) * step - blur}%`)
    return `conic-gradient(from 180deg, ${seam} 0%, ${stops.join(", ")}, ${seam} 100%)`
}

// シンボル1つ。どれか1色として数えられるシンボル（「◯色としても扱う」）は、1つの丸を中心から角度で等分して描く。
// 右上（-45°）から時計回りに切るので、2色は右上→左下の斜めの線で半分になる
type SymbolFace = Color | "god" | "ultimate"
function symbolIcon(colors: SymbolFace[]): HTMLElement {
    const sym = document.createElement("span")
    if (colors.length === 0) {
        // 無色シンボル（無色化中・色の決まらない追加分）。数はあるので灰色の丸で出す
        sym.className = "sym-icon bg-colorless"
        sym.dataset.colorLabel = ""
        sym.title = tr`無色シンボル`
        return sym
    }
    if (colors.length === 1) {
        sym.className = `sym-icon bg-${colors[0]}`
        sym.dataset.colorLabel = colors[0] === "god" || colors[0] === "ultimate" ? "" : COLOR_SYMBOLS[colors[0]!] || ""
        if (colors[0] === "ultimate") sym.title = tr`極シンボル`
        return sym
    }
    sym.className = `sym-icon sym-either${colors.length === 2 ? " two" : ""}`
    sym.title = tr`${colors.map((c) => (c === "god" ? tr`神` : c === "ultimate" ? tr`極` : trText(COLOR_LABELS[c]))).join(tr`または`)}のシンボル1つとして数える`
    const sweep = 360 / colors.length
    colors.forEach((c, i) => {
        const part = document.createElement("span")
        part.className = `sym-icon bg-${c}`
        part.style.clipPath = wedge(-45 + i * sweep, -45 + (i + 1) * sweep)
        sym.appendChild(part)
    })
    return sym
}

// 中心から from°〜to°（0°＝右、時計回り）の扇形。半径は丸の外まで取り、弧は15°ごとの折れ線で近似する
function wedge(from: number, to: number): string {
    const point = (deg: number) => {
        const r = (deg * Math.PI) / 180
        return `${(50 + 75 * Math.cos(r)).toFixed(1)}% ${(50 + 75 * Math.sin(r)).toFixed(1)}%`
    }
    const pts = ["50% 50%"]
    for (let d = from; d < to; d += 15) pts.push(point(d))
    pts.push(point(to))
    return `polygon(${pts.join(", ")})`
}

// カードの操作ボタン（起動・支払い・覚醒・合体）を並べる行。カードの下に置き、BP やコアの表示に重ねない
// （角に重ねる作りだとスマホで「コア」の表示を隠し、合体したブレイヴの箱にも隠れた。2026-11-24 ユーザー指摘）
function cardActions(el: HTMLElement): HTMLElement {
    let row = el.querySelector<HTMLElement>(":scope > .card-actions")
    if (!row) {
        row = document.createElement("div")
        row.className = "card-actions"
        el.appendChild(row)
    }
    return row
}
