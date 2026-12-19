// 手札の表示
import { handToggleTarget, markSelected } from "../handToggleChoice"
import type { GameView } from "../../../server/src/type"
import { CARD_TYPE_LABELS, COLOR_LABELS } from "../../../data/constants"
import { canCastMagicBySoulCoreOnly, cantSummonByCostDenial, effectiveCost, handAbilityEffectiveCost, hasMagicRestriction, magicSurcharge, ownFieldSymbolColors, selfMillDeckSpec, summonSurcharge } from "../../../shared/cost"
import { attachCardArt } from "../cardArt"
import { ownHandKeyword, zoneSpiritEffectsDisabled, flashHandSummonKind, hasKeyword, burstSetCoresRequired, timedFlashLocked, timedMagicLocked, magicColorBanned, isFlashLockedFor, handCardBanned, onlyUsableDenial, magicUseWindowDenial, isMagicCard, magicEffectsOf } from "../../../shared/rules"
import { handBurstEffectDenial } from "../../../shared/handBurstEffect"
import { minLevelCores } from "../../../shared/rules/activation"
import { payableFieldCores, payingAltPay } from "./paying"
import { deferredStatOffset } from "./deferredStats"
import { master, UiState, $ } from "../renderer"

export function renderHand(view: GameView, ui: UiState): void {
    const handEl = $("hand")
    handEl.innerHTML = ""
    const rawHand = view.players[view.you].hand
    if (!rawHand) return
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

    groupedHand.forEach((g, cardId) => {
        handEl.appendChild(handCardEl(view, ui, cardId, g.indices[0]!, "hand", g, handChoiceIndices))
    })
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
    // フラッシュ中で自分が優先権を持つとき（攻撃側・防御側どちらでも使用可）
    const inFlash =
        !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you
    // ディバインチェイン等でこのバトルの間フラッシュの手札使用を封じられているか
    const flashLocked = timedFlashLocked(view, view.you, isHand)
    const reserve = view.players[view.you].reserve
    const soulInReserve = view.players[view.you].soulCore?.zone === "reserve"

    {
        const m = master(cardId)
        const flashKind = flashHandSummonKind(view, view.you, cardId)
        const isSoulSoku = flashKind === "soulSoku"
        const soulSokuSurcharge = isSoulSoku ? summonSurcharge(view, view.you, m) : 0
        const soulSokuReady = isSoulSoku && soulInReserve
        const costOrigin = zone === "tegamoto" ? "tegamoto" : undefined
        const cost = isSoulSoku ? 1 + soulSokuSurcharge : effectiveCost(view, view.you, m, false, [], false, true, false, costOrigin)
        // 置くコアはいちばん低いレベルのぶん（アルティメットは Lv3 から。Lv1 で数えるとアルティメットの置くコアが0になり、
        // 足りないのに使える表示になっていた。2026-12-02 ユーザー指摘）。サーバーの召喚と同じ minLevelCores
        const minLv = m.levels.reduce<(typeof m.levels)[number] | undefined>((best, l) => (best === undefined || l.level < best.level ? l : best), undefined)
        const need = cost + minLevelCores(m)
        const flashSummonable = flashKind === "soku" || soulSokuReady

        // 【烈神速】：トラッシュのコア5個以上ならコストを支払わず召喚できる（BS16-X03）。
        // コストはトラッシュのコアから賄うので、reserve >= need の判定は通さない
        const resshinsokuReady =
            m.type === "spirit" &&
            ownHandKeyword(view, cardId, "resshinsoku") &&
            view.players[view.you].trashCores >= 5

        const isMagic = isMagicCard(m, zone, view, view.you)
        const magicEffs = isMagic ? magicEffectsOf(m, view, view.you) : []
        const hasFlashMagic = isMagic && (m.flash || magicEffs.some((e) => e.timing === "flash"))
        const hasMainMagic = isMagic && magicEffs.some((e) => e.timing === "main")
        const magicCost = isMagic ? effectiveCost(view, view.you, m, false, [], false, isHand, false, costOrigin, undefined, true) : cost

        // 力奪う凱旋門：相手フィールドに発生源があれば、自分のフィールドのシンボル色と一致しない
        // 色のマジックは使用不可（クリック自体は可能だが usable ハイライトからは除外する）
        const magicColorLocked =
            isMagic &&
            hasMagicRestriction(view, view.you, "colorLockOpponent", isHand) &&
            !m.colors.some((c) => ownFieldSymbolColors(view, view.you).has(c))
        // battleLock "magic"（BS16-X06）：メイン・フラッシュとも使用不可（バースト発動は別経路なので掛からない）
        const handBanned = isHand && handCardBanned(view, view.you, cardId) !== null
        const magicBattleLocked =
            isMagic &&
            (timedMagicLocked(view, view.you, isHand, cardId) ||
                magicColorBanned(view, view.you, m.colors, m.cost, isHand) ||
                handBanned ||
                (inFlash && isFlashLockedFor(view, view.you, "magic", isHand)) ||
                magicUseWindowDenial(view, view.you, cardId, "flash") !== null)

        const fieldCores = payableFieldCores(view, cardId)
        // F12（BS33-019-1）：デッキ破棄でコストが下がるカードは最大破棄時のコストで召喚可否を見る
        const millSpec = m.type === "spirit" || m.type === "brave" || m.type === "ultimate" ? selfMillDeckSpec(view, view.you, m) : null
        const maxMill = millSpec ? Math.min(millSpec.maxCount, view.players[view.you].deckCount) : 0
        const minCostWithMill = maxMill > 0 ? effectiveCost(view, view.you, m, false, [], false, isHand, false, costOrigin, undefined, false, false, maxMill) : cost
        const minNeedWithMill = minCostWithMill + minLevelCores(m)
        const summonTimingValid =
            myMainFree ||
            (inFlash && !flashLocked && (flashSummonable || resshinsokuReady))
        const summonStateOk =
            m.type !== "magic" &&
            !view.pendingChoice &&
            !handBanned &&
            !(isHand && view.summonConditionUnmet?.includes(cardId)) &&
            onlyUsableDenial(view, view.you, cardId) === null &&
            cantSummonByCostDenial(view, view.you, m, "hand") === null &&
            summonTimingValid
        const summonUsable =
            summonStateOk &&
            (resshinsokuReady ||
                (isSoulSoku ? soulSokuReady && reserve - 1 >= soulSokuSurcharge + minLevelCores(m) : reserve >= minNeedWithMill))
        const summonUsableField =
            summonStateOk &&
            !summonUsable &&
            (isSoulSoku
                ? soulSokuReady && reserve - 1 >= minLevelCores(m) && reserve - 1 + fieldCores >= soulSokuSurcharge + minLevelCores(m)
                : reserve + fieldCores >= minNeedWithMill)

        const magicTimingValid =
            isMagic &&
            ((myMainFree && (hasMainMagic || hasFlashMagic || m.type === "magic")) ||
                (inFlash && !flashLocked && hasFlashMagic))
        const magicStateOk =
            isMagic &&
            !view.pendingChoice &&
            onlyUsableDenial(view, view.you, cardId) === null &&
            !magicColorLocked &&
            !magicBattleLocked &&
            magicTimingValid
        const soulCoreOnlyReady =
            isMagic &&
            canCastMagicBySoulCoreOnly(view, view.you, m) &&
            (view.players[view.you].soulCore?.zone === "reserve" || view.players[view.you].soulCore?.zone === "instance")
        const soulSurcharge = soulCoreOnlyReady ? magicSurcharge(view, view.you, m) : 0
        const normalRes = reserve - (view.players[view.you].soulCore?.zone === "reserve" ? 1 : 0)
        const magicUsable = magicStateOk && (reserve >= magicCost || (soulCoreOnlyReady && normalRes >= soulSurcharge))
        const magicUsableField = magicStateOk && !magicUsable && (reserve + fieldCores >= magicCost)

        const isUsableState = m.type === "magic" ? magicStateOk : (summonStateOk || magicStateOk)
        const usable = m.type === "magic" ? magicUsable : (summonUsable || magicUsable)
        const usableField = !usable && (m.type === "magic" ? magicUsableField : (summonUsableField || magicUsableField))
        const magicOnlyView = m.type === "magic" || (!summonStateOk && magicStateOk)
        const dispCost = magicOnlyView ? magicCost : cost
        const dispNeed = magicOnlyView ? magicCost : need
        const dispMinNeed = magicOnlyView ? magicCost : minNeedWithMill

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
        attachCardArt(el, cardId, m.name)
        
        if (summonUsable || summonUsableField) el.dataset.summonUsable = "1"
        if (magicUsable || magicUsableField) el.dataset.magicUsable = "1"

        // スマホの欄に出す、必要なコアと払える元の見比べ（手札のカードは小さく「盤面コア必要」のバッジを隠している。2026-11-25 ユーザー指摘）
        if (isUsableState && (dispNeed > 0 || magicOnlyView)) {
            if (dispNeed === 0) {
                el.dataset.payInfo = dispCost < m.cost ? `コスト 0（軽減後・元 ${m.cost}）` : "コスト 0"
            } else {
                const lvPart = minLv && minLv.cores > 0 && !magicOnlyView ? `＋Lv${minLv.level}の${minLv.cores}` : ""
                const fromField = Math.max(0, dispMinNeed - reserve)
                // 場のコアは、リザーブで足りないときだけ出す（足りるときに場の合計を出しても見比べに要らない）
                const fieldPart = reserve >= dispMinNeed ? "" : usableField ? ` → 場から${fromField}` : `・場 ${fieldCores}`
                const millPart = !magicOnlyView && maxMill > 0 && minCostWithMill < cost ? `（破棄で最大コスト${minCostWithMill}）` : ""
                el.dataset.payInfo = `必要 ${dispNeed}（コスト${dispCost}${lvPart}）${millPart}／ リザーブ ${reserve}${fieldPart}`
            }
        }
        if (usable) el.classList.add("usable", "clickable")
        else if (usableField) {
            el.classList.add("usable-field", "clickable")
            const badge = document.createElement("div")
            badge.className = "field-req-badge"
            badge.textContent = "盤面コア必要"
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
        const selectingTegamoto = (ui.paying ?? ui.soulCoreOnlySelect ?? ui.exReductionSelect)?.fromTegamoto === true
        const selectedHandIndex = !isHand || selectingTegamoto ? null :
            ui.paying?.handIndex ??
            ui.soulCoreOnlySelect?.handIndex ??
            ui.magicConfirm?.handIndex ??
            ui.exReductionSelect?.handIndex ??
            ui.targeting?.handIndex ?? null
        if (selectedHandIndex !== null && g.indices.includes(selectedHandIndex)) {
            el.classList.add("selected")
        }
        if (!isHand && selectingTegamoto && (ui.paying ?? ui.soulCoreOnlySelect ?? ui.exReductionSelect)?.handIndex === index) {
            el.classList.add("selected")
        }

        // 支払いモードで「破棄してコストに充てる」ために選んだ手札（BS08ビクティム）。
        // 手札は同名カードをまとめて表示しているので、この束から何枚選ばれているかを出す
        if (isHand && ui.paying !== null) {
            const picked = g.indices.filter((i) => ui.paying!.discardHandIndices.includes(i)).length
            if (picked > 0) {
                el.classList.add("pay-discard")
                const badge = document.createElement("div")
                badge.className = "pay-discard-badge"
                badge.textContent = `🗑${picked}`
                el.appendChild(badge)
            }
            // 破棄に選べる手札（＝召喚するカード自身以外）はクリックできると分かるようにする
            if (payingAltPay(view, ui.paying).kind === "handDiscard" && (ui.paying.fromTegamoto === true || !g.indices.includes(ui.paying.handIndex))) {
                el.classList.add("clickable")
                el.classList.remove("unusable")
            }
        }

        const costBadge = document.createElement("div")
        costBadge.className = `cost-badge cost-${m.type}`
        // 軽減前のコストは出さず、軽減されているときだけバッジを緑にする（2026-10-04 ユーザー指示）
        if (cost < m.cost) costBadge.classList.add("discounted")
        costBadge.textContent = String(cost)
        el.appendChild(costBadge)

        const typeLabel =
            CARD_TYPE_LABELS[m.type]

        const name = document.createElement("div")
        name.className = "name"
        name.textContent = m.name
        el.appendChild(name)

        const reductionCounts: Record<string, number> = {}
        for (const c of m.reduction) {
            reductionCounts[c] = (reductionCounts[c] || 0) + 1
        }
        const reductionText = Object.entries(reductionCounts)
            .map(([c, count]) => `${c === "ultimate" ? "極" : COLOR_LABELS[c as keyof typeof COLOR_LABELS]}${count}`)
            .join("")

        const stats = document.createElement("div")
        stats.className = "stats"
        stats.textContent = `${m.colors.map((c) => COLOR_LABELS[c]).join("・")}/${typeLabel}`
        el.appendChild(stats)

        if (reductionText) {
            const reductionEl = document.createElement("div")
            reductionEl.className = "stats"
            reductionEl.textContent = `軽減:${reductionText}`
            el.appendChild(reductionEl)
        }

        if (m.levels.length > 0) {
            const bp = document.createElement("div")
            bp.className = "stats"
            bp.innerHTML = m.levels
                .filter((l) => l.bp > 0)
                .map((l) => `Lv${l.level}(${l.cores}):${l.bp}`)
                .join("<br>")
            el.appendChild(bp)
        }

        if (!m.effect) {
            const vanilla = document.createElement("div")
            vanilla.className = "stats"
            vanilla.style.fontStyle = "italic"
            vanilla.style.color = "var(--text-muted)"
            vanilla.textContent = "（効果なし）"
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
            const burstSetThisTurn = view.players[view.you].burstSetThisTurn
            // BS16-067氷聖女の塔Lv2：相手の効果でリザーブのコアが足りなければセットできない
            const burstCoresRequired = burstSetCoresRequired(view, view.you)
            const burstCoresShort = burstCoresRequired > 0 && view.players[view.you].reserve < burstCoresRequired
            const canSetBurst = myMainFree && !view.pendingChoice && !burstSetThisTurn && !burstCoresShort
            const badge = document.createElement("button")
            badge.className = "burst-set-badge" + (canSetBurst ? "" : " disabled")
            badge.dataset.burstSet = String(index)
            badge.textContent = "バーストセット"
            badge.title = burstSetThisTurn
                ? "このターンはすでにバーストをセットしています"
                : burstCoresShort
                  ? `相手の効果により、セットにはリザーブのコアが${burstCoresRequired}個必要です`
                  : "バーストエリアに伏せてセットする"
            badge.disabled = !canSetBurst
            el.appendChild(badge)
        }

        const handAbility = !isHand || zoneSpiritEffectsDisabled(view, cardId) ? undefined : m.effects.find((e) => e.kind === "handActivated")
        if (handAbility && handAbility.kind === "handActivated") {
            const phaseOk = handAbility.phase === undefined || view.phase === handAbility.phase
            const timingOk =
                !handBanned &&
                (handAbility.timing === "main"
                    ? myMainFree
                    : inFlash && !isFlashLockedFor(view, view.you, m.type, true))
            if ("pay" in handAbility.cost) {
                if (timingOk && phaseOk) {
                    const abilityCost = handAbilityEffectiveCost(view, view.you, handAbility.cost.pay, handAbility.cost.reduction, m)
                    const canUseAbility = !view.pendingChoice && reserve + fieldCores >= abilityCost
                    const badge = document.createElement("button")
                    badge.className = "hand-ability-badge" + (canUseAbility ? "" : " disabled")
                    badge.dataset.handAbility = String(index)
                    badge.dataset.handAbilityEffectId = handAbility.id
                    badge.textContent = "効果を使う"
                    badge.title = `コスト${abilityCost}を支払って効果を使用する`
                    badge.disabled = !canUseAbility
                    el.appendChild(badge)
                }
            } else {
                const canUseAbility = timingOk && phaseOk && !view.pendingChoice
                const badge = document.createElement("button")
                badge.className = "hand-ability-badge" + (canUseAbility ? "" : " disabled")
                badge.dataset.handAbility = String(index)
                badge.dataset.handAbilityEffectId = handAbility.id
                badge.textContent = "効果を使う"
                badge.title = "手札のこのカードを破棄して効果を発動する"
                badge.disabled = !canUseAbility
                el.appendChild(badge)
            }
        }

        // 手札のバースト効果を使うボタン（handBurstEffectGrant）。通常の使用とは別操作で、使える場面でだけ出す
        if (isHand && handBurstEffectDenial(view, view.you, cardId) === null) {
            const canUse = !view.pendingChoice && reserve + fieldCores >= cost
            const badge = document.createElement("button")
            badge.className = "hand-ability-badge" + (canUse ? "" : " disabled")
            badge.dataset.handBurstEffect = String(index)
            badge.textContent = "バースト効果を使う"
            badge.title = `コスト${cost}を支払い、バースト条件を無視してバースト効果を発揮する`
            badge.disabled = !canUse
            el.appendChild(badge)
        }

        return el
    }
}
