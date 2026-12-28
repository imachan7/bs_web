// 手札の表示
import { handToggleTarget, markSelected } from "../handToggleChoice"
import type { GameView, SymbolMark } from "../../../server/src/type"
import { CARD_TYPE_LABELS, COLOR_LABELS, SYMBOL_LABELS } from "../../../data/constants"
import { cardName, lang, tr, trMessage, trText } from "../../../shared/i18n"
import { attachCardArt, preserveImages } from "../cardArt"
import { setBurstDenial } from "../../../shared/rules/setBurst"
import { handUsageOptions, tegamotoUsageOptions } from "../../../shared/rules/handUsage"
import { minLevelCores } from "../../../shared/rules/activation"
import { flashSummonOwnCost } from "../../../shared/rules/flashSummon"
import { payableFieldCores } from "./paying"
import { deferredStatOffset } from "./deferredStats"
import { master, UiState, $ } from "../renderer"
import { spectatedHandEls } from "./spectate"

export function renderHand(view: GameView, ui: UiState): void {
    const handEl = $("hand")
    const rawHand = view.players[view.you].hand
    if (view.spectating) {
        const shown = Math.max(0, view.players[view.you].handCount - deferredStatOffset(view.you, "hand"))
        const next = document.createElement("div")
        next.append(...spectatedHandEls(rawHand?.slice(0, shown) ?? null, shown))
        preserveImages(handEl, next)
        handEl.replaceChildren(...next.childNodes)
        return
    }
    if (!rawHand) {
        handEl.innerHTML = ""
        return
    }
    // ドロー演出の順番が来るまで、新しく引いた末尾のカードを手札に表示しない（#1500）
    const hiddenDrawn = deferredStatOffset(view.you, "hand")
    const hand = hiddenDrawn > 0 ? rawHand.slice(0, Math.max(0, rawHand.length - hiddenDrawn)) : rawHand

    // 効果解決中の選択待ち（自分宛・kind:"card"・cardZone:"hand"）：候補インデックスをハイライトする
    const handChoiceIndices =
        view.pendingChoice &&
        view.pendingChoice.pid === view.you &&
        view.pendingChoice.kind === "card" &&
        view.pendingChoice.cardZone === "hand"
            ? new Set(view.pendingChoice.cardIndices ?? [])
            : null

    const groupedHand = new Map<string, { count: number, indices: number[] }>()
    hand.forEach((cardId, index) => {
        if (!groupedHand.has(cardId)) {
            groupedHand.set(cardId, { count: 0, indices: [] })
        }
        const g = groupedHand.get(cardId)!
        g.count++
        g.indices.push(index)
    })

    const next = document.createElement("div")
    groupedHand.forEach((g, cardId) => {
        next.appendChild(handCardEl(view, ui, cardId, g.indices[0]!, "hand", g, handChoiceIndices))
    })
    // カード画像の <img> は旧要素を使い回す（作り直すとちらつく。#1592）
    preserveImages(handEl, next)
    handEl.replaceChildren(...next.childNodes)
}

// 手札・手元で同じ札（コスト・使える印・神速など）を出す。zone が "tegamoto" のときは
// 手札だけに効く判定（手札の使用禁止・手札の選択待ち・手札破棄の支払い・手札から使う効果ボタン）を掛けない（#760）
export function handCardEl(
    view: GameView,
    ui: UiState,
    cardId: string,
    index: number,
    zone: "hand" | "tegamoto",
    group?: { count: number, indices: number[] },
    handChoiceIndices: Set<number> | null = null,
): HTMLElement {
    const isHand = zone === "hand"
    const g = group ?? { count: 1, indices: [index] }
    const myTurn = view.turnPlayer === view.you
    const myMainFree = myTurn && view.phase === "main" && !view.battle
    const reserve = view.players[view.you].reserve

    {
        const m = master(cardId)
        const minLv = m.levels.reduce<(typeof m.levels)[number] | undefined>((best, l) => (best === undefined || l.level < best.level ? l : best), undefined)
        const fieldCores = payableFieldCores(view, cardId, zone)

        // 手札は handUsageOptions、手元は tegamotoUsageOptions の一覧だけを見て光り・必要コアを決める
        const usageOpts = isHand
            ? handUsageOptions(view, view.you, index, {
                  fieldCores,
                  pendingChoice: !!view.pendingChoice,
              })
            : tegamotoUsageOptions(view, view.you, index, {
                  fieldCores,
                  pendingChoice: !!view.pendingChoice,
              })
        const okOpts = usageOpts.filter((o) => o.denial === null)
        const isUsableState = okOpts.length > 0
        const usable = usageOpts.some((o) => o.usable)
        const usableField = !usable && usageOpts.some((o) => o.usableField)
        // 必要コアは、いま払える使い方のものを出す。召喚は払えずアクセルだけ使えるのに、召喚の必要コアが出ていた（SD47-004。2026-12-27 ユーザー指摘）
        const payable = okOpts.filter((o) => o.usable || o.usableField)
        const primaryOpt = payable.find((o) => o.kind === "summon") ?? payable[0] ?? okOpts.find((o) => o.kind === "summon") ?? okOpts[0]
        const summonOpt = usageOpts.find((o) => o.kind === "summon")
        const cost = summonOpt?.cost ?? usageOpts[0]?.cost ?? m.cost
        const summonPrimary = primaryOpt?.kind === "summon"
        const magicOnlyView = primaryOpt?.kind === "magic"
        const abilityPayOnly = primaryOpt?.kind === "handAbility" && primaryOpt.cost !== undefined
        const dispCost = primaryOpt?.cost ?? cost
        const dispNeed = primaryOpt?.need ?? cost + minLevelCores(m)
        const dispMinNeed = primaryOpt?.minNeed ?? dispNeed
        const minCostWithMill = summonPrimary && dispMinNeed < dispNeed ? dispMinNeed - minLevelCores(m) : dispCost

        let targetable = false
        let activeIndex = index
        const toggle = isHand && handChoiceIndices ? handToggleTarget(g.indices, handChoiceIndices, view) : null
        if (toggle?.target !== undefined) {
            targetable = true
            activeIndex = toggle.target
        }

        const el = document.createElement("div")
        el.className = "card"
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        if (isHand) el.dataset.handIndex = String(activeIndex)
        else el.dataset.tegamotoIndex = String(index)
        el.dataset.cardId = cardId
        attachCardArt(el, cardId, cardName(m))

        // スマホの欄に出す、必要なコアと払える元の見比べ（手札のカードは小さく「盤面コア必要」のバッジを隠している。2026-11-25 ユーザー指摘）
        if (isUsableState && (dispNeed > 0 || magicOnlyView || abilityPayOnly)) {
            if (dispNeed === 0) {
                const baseTotal = summonPrimary ? (flashSummonOwnCost(view, view.you, cardId, isHand ? "hand" : "tegamoto")?.total ?? m.cost) : m.cost
                el.dataset.payInfo = dispCost < baseTotal ? tr`コスト 0（軽減後・元 ${baseTotal}）` : tr`コスト 0`
            } else {
                const lvPart = minLv && minLv.cores > 0 && summonPrimary ? tr`＋Lv${minLv.level}の${minLv.cores}` : ""
                const fromField = Math.max(0, dispMinNeed - reserve)
                // 場のコアは、リザーブで足りないときだけ出す（足りるときに場の合計を出しても見比べに要らない）
                const fieldPart = reserve >= dispMinNeed ? "" : usableField ? tr` → 場から${fromField}` : tr`・場 ${fieldCores}`
                const millPart = summonPrimary && minCostWithMill < dispCost ? tr`（破棄で最大コスト${minCostWithMill}）` : ""
                const usePart = abilityPayOnly && primaryOpt !== undefined ? `${trMessage(primaryOpt.label)}：` : ""
                el.dataset.payInfo = usePart + tr`必要 ${dispNeed}（コスト${dispCost}${lvPart}）${millPart}／ リザーブ ${reserve}${fieldPart}`
            }
        }
        if (usable) el.classList.add("usable", "clickable")
        else if (usableField) {
            el.classList.add("usable-field", "clickable")
            const badge = document.createElement("div")
            badge.className = "field-req-badge"
            badge.textContent = tr`盤面コア必要`
            el.appendChild(badge)
        }
        else {
            el.classList.add("unusable")
            // 出せる場面なのにコアだけが足りないときは、欄の「召喚」を押せない形で残して足りない数を出す（コストと Lv1 の維持コアの合計で見る。2026-11-25 ユーザー指摘）
            if (isUsableState) el.dataset.short = String(dispMinNeed - reserve - fieldCores)
        }

        if (targetable) {
            el.classList.add("targetable", "clickable")
            el.classList.remove("unusable")
        }
        markSelected(el, toggle?.selected ?? 0)

        // 召喚・配置・マジック使用のために選択されたカードをハイライト
        // 手元から出しているときは、手札の同じ添字のカードを光らせない
        const selectingTegamoto = (ui.paying ?? ui.soulCoreOnlySelect ?? ui.exReductionSelect ?? ui.kourinSelect)?.fromTegamoto === true
        const selectingTrash = ui.paying?.fromTrash === true || ui.kourinSelect?.fromTrash === true
        const selectedHandIndex = !isHand || selectingTegamoto || selectingTrash ? null :
            ui.paying?.handIndex ??
            ui.soulCoreOnlySelect?.handIndex ??
            ui.magicConfirm?.handIndex ??
            ui.kourinSelect?.handIndex ??
            ui.exReductionSelect?.handIndex ??
            ui.targeting?.handIndex ?? null
        if (selectedHandIndex !== null && g.indices.includes(selectedHandIndex)) {
            el.classList.add("selected")
        }
        if (!isHand && selectingTegamoto && (ui.paying ?? ui.soulCoreOnlySelect ?? ui.exReductionSelect ?? ui.kourinSelect)?.handIndex === index) {
            el.classList.add("selected")
        }

        // 支払いモードで「破棄してコストに充てる」ために選んだ手札（BS08ビクティム）。
        // 手札は同名カードをまとめて表示しているので、この束から何枚選ばれているかを出す
        if (isHand && ui.paying !== null) {
            const picked = g.indices.filter((i) => ui.paying!.discardHandIndices.includes(i) || ui.paying!.extraDiscardHandIndices?.includes(i)).length
            if (picked > 0) {
                el.classList.add("pay-discard")
                const badge = document.createElement("div")
                badge.className = "pay-discard-badge"
                badge.textContent = `🗑${picked}`
                el.appendChild(badge)
            }
        }

        // 召喚の追加コストで破棄する手札を選んでいる間は、候補だけを光らせる
        if (ui.extraDiscardPick !== null) {
            const eligible = isHand && g.indices.some((i) => ui.extraDiscardPick!.eligible.includes(i))
            el.classList.toggle("targetable", eligible)
            el.classList.toggle("clickable", eligible)
            el.classList.toggle("unusable", !eligible)
            markSelected(el, isHand ? g.indices.filter((i) => ui.extraDiscardPick!.picked.includes(i)).length : 0)
        }

        const costBadge = document.createElement("div")
        costBadge.className = `cost-badge cost-${m.type}`
        // 軽減前のコストは出さず、軽減されているときだけバッジを緑にする（2026-10-04 ユーザー指示）
        if (cost < m.cost) costBadge.classList.add("discounted")
        costBadge.textContent = String(cost)
        el.appendChild(costBadge)

        const typeLabel =
            trText(CARD_TYPE_LABELS[m.type])

        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        el.appendChild(name)

        const reductionCounts: Record<string, number> = {}
        for (const c of m.reduction) {
            reductionCounts[c] = (reductionCounts[c] || 0) + 1
        }
        const reductionText = Object.entries(reductionCounts)
            .map(([c, count]) => `${trText(SYMBOL_LABELS[c as SymbolMark])}${count}`)
            .join("")

        const stats = document.createElement("div")
        stats.className = "stats"
        stats.textContent = `${m.colors.map((c) => trText(COLOR_LABELS[c])).join(lang() === "en" ? "/" : "・")}/${typeLabel}`
        el.appendChild(stats)

        if (reductionText) {
            const reductionEl = document.createElement("div")
            reductionEl.className = "stats"
            reductionEl.textContent = tr`軽減:${reductionText}`
            el.appendChild(reductionEl)
        }

        if (m.levels.length > 0) {
            const bp = document.createElement("div")
            bp.className = "stats"
            bp.innerHTML = m.levels
                .filter((l) => l.bp > 0)
                .map((l) => tr`Lv${l.level}(${l.cores}):${l.bp}`)
                .join("<br>")
            el.appendChild(bp)
        }

        if (!m.effect) {
            const vanilla = document.createElement("div")
            vanilla.className = "stats"
            vanilla.style.fontStyle = "italic"
            vanilla.style.color = "var(--text-muted)"
            vanilla.textContent = tr`（効果なし）`
            el.appendChild(vanilla)
        }

        if (g.count > 1) {
            const badge = document.createElement("div")
            badge.className = "count-badge"
            badge.textContent = `x${g.count}`
            el.appendChild(badge)
        }

        // バーストセットボタン（docs/design/BURST.md）：kind:"burst"を持つカードにだけ出す。
        // 通常のカード種別ごとの使い方（召喚・配置・使用）とは別枠の操作なので、
        // カード本体のクリックとは独立したバッジボタンとして重ねる
        if (isHand && m.effects.some((e) => e.kind === "burst")) {
            const denial = view.pendingChoice ? tr`選択待ち中です` : setBurstDenial(view, view.you, index)
            const canSetBurst = denial === null
            const badge = document.createElement("button")
            badge.className = "burst-set-badge" + (canSetBurst ? "" : " disabled")
            badge.dataset.burstSet = String(index)
            badge.textContent = tr`バーストセット`
            badge.title = denial !== null ? trMessage(denial) : tr`バーストエリアに伏せてセットする`
            badge.disabled = !canSetBurst
            el.appendChild(badge)
        }

        return el
    }
}
