// アタック宣言・ブロック激突・ライフダメージ・効果発動タグ・フェーズ帯
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { cardName as displayCardName, tr, trText } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { ATTACK_CHECK_KEYWORDS, COLOR_HEX, VfxMode, activeAttackRibbonTimer, activePhaseRibbonTimer } from "./common"
import { PASSIVE_KEYWORDS, detectKeywordFromText, playKeywordVfx } from "./keywords"
import { VfxChainTone, cardElementById, centerInBoard, currentVfxMode, ensureLayers, primaryColorOf, resolveAceSpec } from "./queue"
import { resolveLeaveOrigin } from "./removal"
import { findSampleCard } from "./sync"
import { sideWord } from "../spectate"

// 6. アタック宣言・ブロック激突・ライフダメージ・効果発動タグ・フェーズ帯
// ---------------------------------------------------------------------------
export function playAttackDeclaration(view: GameView, mode: VfxMode): void {
    const battle = view.battle
    if (!battle) return
    const layers = ensureLayers()
    if (!layers) return

    const attackerPid = view.turnPlayer
    const isMine = attackerPid === view.you
    const attacker = view.players[attackerPid].field.spirits.find((s) => s.instanceId === battle.attackerInstanceId)
        ?? view.players[attackerPid].field.ultimates.find((s) => s.instanceId === battle.attackerInstanceId)
    if (!attacker) return

    const card = master(attacker.cardId)
    const color = primaryColorOf(attacker, card)
    const hex = COLOR_HEX[color]
    const bp = effectiveBp(view, attackerPid, attacker)
    const symCount = instanceSymbolUnits(attacker).length
    const isAce = resolveAceSpec(card, getAllDeckCoverIds()) !== null

    const attackerEl = cardElementById(attacker.instanceId)
    if (attackerEl) {
        const lungeCls = isMine ? "vfx-lunge-up" : "vfx-lunge-down"
        attackerEl.classList.remove("vfx-lunge-up", "vfx-lunge-down")
        void attackerEl.offsetWidth
        attackerEl.classList.add(lungeCls)
        window.setTimeout(() => attackerEl.classList.remove(lungeCls), 460)
    }

    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const mustBlock = !battle.directedTargetInstanceId && blockObligationReason(view, defenderPid) !== null
    if (!mustBlock) {
        const targetEl = battle.directedTargetInstanceId
            ? cardElementById(battle.directedTargetInstanceId)
            : document.getElementById(isMine ? "mat-life-opp" : "mat-life-self")

        const from = attackerEl ? centerInBoard(attackerEl) : null
        const to = targetEl ? centerInBoard(targetEl) : null
        if (from && to) {
            drawAttackVector(layers.svg, from.x, from.y, to.x, to.y, hex, isAce)
        }
    }

    // アタッカーが【激突】等の攻撃キーワードを現在レベルで持つ場合、専用キーワード演出を発火
    for (const kw of ATTACK_CHECK_KEYWORDS) {
        if (spiritHasKeyword(view, attackerPid, attacker, kw)) {
            playKeywordVfx(kw, displayCardName(card), isMine, mode, attacker.instanceId)
            break
        }
    }

    if (mode === "minimal") return

    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    if (activeAttackRibbonTimer.current !== null) {
        window.clearTimeout(activeAttackRibbonTimer.current)
        activeAttackRibbonTimer.current = null
    }

    const ribbon = document.createElement("div")
    ribbon.className = `pc-vfx-attack-ribbon ${isMine ? "mine" : "opp"}${isAce ? " ace" : ""}`
    ribbon.style.setProperty("--vfx-c1", hex)

    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-ribbon-sym"

    const tag = document.createElement("span")
    tag.className = "pc-vfx-attack-tag"
    tag.textContent = battle.directed ? tr`指定アタック` : isAce ? tr`エースアタック` : tr`アタック宣言`

    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = displayCardName(card)

    const stats = document.createElement("span")
    stats.className = "pc-vfx-attack-bp"
    stats.textContent = symCount >= 2 ? tr`BP ${bp.toLocaleString()}  /  シンボル ${symCount}` : `BP ${bp.toLocaleString()}`

    ribbon.append(sym, tag, name, stats)
    layers.overlay.appendChild(ribbon)

    activeAttackRibbonTimer.current = window.setTimeout(() => {
        ribbon.remove()
        activeAttackRibbonTimer.current = null
    }, 1200)
}

export function drawAttackVector(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorHex: string,
    isAce: boolean,
): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", isAce ? "pc-vfx-vector ace" : "pc-vfx-vector")

    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    if (len < 12) return
    const angle = Math.atan2(dy, dx)

    const line = document.createElementNS(ns, "line")
    line.setAttribute("x1", String(x1))
    line.setAttribute("y1", String(y1))
    line.setAttribute("x2", String(x2))
    line.setAttribute("y2", String(y2))
    line.setAttribute("stroke", colorHex)
    line.setAttribute("stroke-width", isAce ? "4" : "2.5")
    line.setAttribute("stroke-linecap", "square")
    line.style.setProperty("--vfx-len", String(Math.ceil(len)))
    line.setAttribute("class", "pc-vfx-beam-line")
    g.appendChild(line)

    if (isAce) {
        const core = document.createElementNS(ns, "line")
        core.setAttribute("x1", String(x1))
        core.setAttribute("y1", String(y1))
        core.setAttribute("x2", String(x2))
        core.setAttribute("y2", String(y2))
        core.setAttribute("stroke", "#F4D58D")
        core.setAttribute("stroke-width", "1.5")
        core.style.setProperty("--vfx-len", String(Math.ceil(len)))
        core.setAttribute("class", "pc-vfx-beam-line")
        g.appendChild(core)
    }

    const headLen = isAce ? 18 : 13
    const headSpread = 0.42
    const p1x = x2 - headLen * Math.cos(angle - headSpread)
    const p1y = y2 - headLen * Math.sin(angle - headSpread)
    const p2x = x2 - headLen * Math.cos(angle + headSpread)
    const p2y = y2 - headLen * Math.sin(angle + headSpread)
    const arrow = document.createElementNS(ns, "polygon")
    arrow.setAttribute("points", `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`)
    arrow.setAttribute("fill", isAce ? "#F4D58D" : colorHex)
    arrow.setAttribute("stroke", colorHex)
    arrow.setAttribute("stroke-width", "1")
    arrow.setAttribute("class", "pc-vfx-beam-head")
    g.appendChild(arrow)

    const r = isAce ? 20 : 14
    const diamond = document.createElementNS(ns, "polygon")
    diamond.setAttribute("points", `${x2},${y2 - r} ${x2 + r},${y2} ${x2},${y2 + r} ${x2 - r},${y2}`)
    diamond.setAttribute("fill", "none")
    diamond.setAttribute("stroke", isAce ? "#F4D58D" : colorHex)
    diamond.setAttribute("stroke-width", isAce ? "2.5" : "2")
    diamond.setAttribute("class", "pc-vfx-beam-impact")
    g.appendChild(diamond)

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 750)
}

export function playBlockClash(view: GameView, mode: VfxMode): void {
    const battle = view.battle
    if (!battle || !battle.blockerInstanceId) return
    const layers = ensureLayers()
    if (!layers) return

    const attackerPid = view.turnPlayer
    const defenderPid: PlayerId = battle.blockerPid ?? (attackerPid === "p1" ? "p2" : "p1")
    const attacker = view.players[attackerPid].field.spirits.find((s) => s.instanceId === battle.attackerInstanceId)
        ?? view.players[attackerPid].field.ultimates.find((s) => s.instanceId === battle.attackerInstanceId)
    const blocker = view.players[defenderPid].field.spirits.find((s) => s.instanceId === battle.blockerInstanceId)
        ?? view.players[defenderPid].field.ultimates.find((s) => s.instanceId === battle.blockerInstanceId)
    if (!attacker || !blocker) return

    const blockerEl = cardElementById(blocker.instanceId)
    const attackerEl = cardElementById(attacker.instanceId)
    if (blockerEl) {
        blockerEl.classList.remove("vfx-block-guard")
        void blockerEl.offsetWidth
        blockerEl.classList.add("vfx-block-guard")
        window.setTimeout(() => blockerEl.classList.remove("vfx-block-guard"), 480)
    }

    const pA = attackerEl ? centerInBoard(attackerEl) : null
    const pB = blockerEl ? centerInBoard(blockerEl) : null
    if (pB) {
        const cx = pA ? (pA.x + pB.x) / 2 : pB.x
        const cy = pA ? (pA.y + pB.y) / 2 : pB.y
        const spark = document.createElement("div")
        spark.className = "pc-vfx-clash-spark"
        spark.style.left = `${cx}px`
        spark.style.top = `${cy}px`
        layers.overlay.appendChild(spark)
        window.setTimeout(() => spark.remove(), 550)
    }

    if (mode === "minimal") return

    const atkCard = master(attacker.cardId)
    const blkCard = master(blocker.cardId)
    const atkBp = effectiveBp(view, attackerPid, attacker)
    const blkBp = effectiveBp(view, defenderPid, blocker)

    layers.overlay.querySelector(".pc-vfx-clash-plate")?.remove()
    const plate = document.createElement("div")
    plate.className = "pc-vfx-clash-plate"

    const left = document.createElement("div")
    left.className = `pc-vfx-clash-side${atkBp >= blkBp ? " win" : ""}`
    left.innerHTML = `<span class="pc-vfx-clash-role">${tr`アタック`}</span><strong class="pc-vfx-clash-bp">${atkBp.toLocaleString()}</strong><span class="pc-vfx-clash-name"></span>`
    left.querySelector(".pc-vfx-clash-name")!.textContent = displayCardName(atkCard)

    const vs = document.createElement("div")
    vs.className = "pc-vfx-clash-vs"
    vs.textContent = "VS"

    const right = document.createElement("div")
    right.className = `pc-vfx-clash-side${blkBp >= atkBp ? " win" : ""}`
    right.innerHTML = `<span class="pc-vfx-clash-role">${tr`ブロック`}</span><strong class="pc-vfx-clash-bp">${blkBp.toLocaleString()}</strong><span class="pc-vfx-clash-name"></span>`
    right.querySelector(".pc-vfx-clash-name")!.textContent = displayCardName(blkCard)

    plate.append(left, vs, right)
    layers.overlay.appendChild(plate)
    window.setTimeout(() => plate.remove(), 1150)
}

export function playLifeDamageVfx(view: GameView, pid: PlayerId, amount: number): void {
    const layers = ensureLayers()
    if (!layers) return

    const isMine = pid === view.you
    const pod = document.getElementById(isMine ? "mat-life-self" : "mat-life-opp")
    if (pod) {
        pod.classList.remove("vfx-life-hit")
        void pod.offsetWidth
        pod.classList.add("vfx-life-hit")
        window.setTimeout(() => pod.classList.remove("vfx-life-hit"), 560)

        const pos = centerInBoard(pod)
        if (pos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring life-dmg"
            ring.style.left = `${pos.x}px`
            ring.style.top = `${pos.y}px`
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 680)

            const pop = document.createElement("div")
            pop.className = "pc-vfx-life-pop"
            pop.style.left = `${pos.x}px`
            pop.style.top = `${pos.y}px`
            pop.textContent = `-${amount}`
            layers.overlay.appendChild(pop)
            window.setTimeout(() => pop.remove(), 980)
        }
    }

    if (isMine && currentVfxMode() === "on") {
        const game = document.getElementById("game")
        if (game) {
            game.classList.remove("vfx-board-hit")
            void game.offsetWidth
            game.classList.add("vfx-board-hit")
            window.setTimeout(() => game.classList.remove("vfx-board-hit"), 420)
        }
    }
}

export function showPhaseRibbon(
    label: string,
    sub: string,
    tone: "mine" | "opp" | "attack" | "burst",
    centered = false,
): void {
    const layers = ensureLayers()
    if (!layers) return

    layers.overlay.querySelector(".pc-vfx-phase-ribbon")?.remove()
    if (activePhaseRibbonTimer.current !== null) {
        window.clearTimeout(activePhaseRibbonTimer.current)
        activePhaseRibbonTimer.current = null
    }

    const el = document.createElement("div")
    el.className = `pc-vfx-phase-ribbon tone-${tone} ${centered ? "is-center" : "is-top"}`

    const main = document.createElement("span")
    main.className = "pc-vfx-phase-main"
    main.textContent = label

    if (sub) {
        const subEl = document.createElement("span")
        subEl.className = "pc-vfx-phase-sub"
        subEl.textContent = sub
        el.append(subEl, main)
    } else {
        el.append(main)
    }

    layers.overlay.appendChild(el)
    activePhaseRibbonTimer.current = window.setTimeout(() => {
        el.remove()
        activePhaseRibbonTimer.current = null
    }, 1050)
}

export interface EffectMeta {
    badge: string
    plateLabel: string
    tone: VfxChainTone
    kw: Keyword | null
    showPlateWhenMissing: boolean
    isMajorTrigger?: boolean
}

export function classifyEffectEvent(heading: string, trigger?: string): EffectMeta {
    const kw = detectKeywordFromText(heading)
    if (kw && !PASSIVE_KEYWORDS.has(kw)) {
        const tone: VfxChainTone =
            kw === "soku" || kw === "soulSoku" || kw === "resshinsoku" || kw === "bofu" || kw === "bunshin" ? "green"
                : kw === "fushi" || kw === "jugeki" || kw === "jumetsugeki" ? "purple"
                    : kw === "funsai" || kw === "daifunsai" || kw === "hyoheki" ? "blue"
                        : "gold"
        const label = trText(KEYWORDS[kw].label)
        return {
            badge: label,
            plateLabel: `【${label}】`,
            tone,
            kw,
            showPlateWhenMissing: true,
        }
    }
    if (heading.includes("破壊時") || trigger === "onDestroy") {
        return { badge: tr`破壊時効果`, plateLabel: tr`破壊時効果 発揮`, tone: "purple", kw: null, showPlateWhenMissing: true, isMajorTrigger: true }
    }
    if (heading.includes("消滅時")) {
        return { badge: tr`消滅時効果`, plateLabel: tr`消滅時効果 発揮`, tone: "blue", kw: null, showPlateWhenMissing: true, isMajorTrigger: true }
    }
    if (heading.includes("召喚時") || trigger === "onSummon") {
        return { badge: tr`召喚時効果`, plateLabel: tr`召喚時効果 発揮`, tone: "gold", kw: null, showPlateWhenMissing: true, isMajorTrigger: true }
    }
    if (heading.includes("配置時")) {
        return { badge: tr`配置時効果`, plateLabel: tr`配置時効果 発揮`, tone: "gold", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("アタック時") || trigger === "onAttack") {
        return { badge: tr`アタック時`, plateLabel: tr`アタック時効果`, tone: "crimson", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("ブロック時") || trigger === "onBlock") {
        return { badge: tr`ブロック時`, plateLabel: tr`ブロック時効果`, tone: "blue", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("合体時")) {
        return { badge: tr`合体時効果`, plateLabel: tr`合体時効果`, tone: "gold", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("バトル時")) {
        return { badge: tr`バトル時`, plateLabel: tr`バトル時効果`, tone: "crimson", kw: null, showPlateWhenMissing: true }
    }
    return { badge: tr`効果発動`, plateLabel: tr`効果発揮`, tone: "gold", kw: null, showPlateWhenMissing: true }
}

// 破壊時・消滅時など既に盤面から消えたカード（または重要な誘発効果）のための中央コンパクト効果発揮プレート
export function playEffectPlateVfx(
    card: CardData | null,
    cardName: string,
    badgeLabel: string,
    isMine: boolean,
    colorHex: string,
    detailText?: string,
    origin?: { x: number; y: number } | null,
): void {
    const layers = ensureLayers()
    if (!layers) return

    if (origin) {
        const ring = document.createElement("div")
        ring.className = "pc-vfx-ring"
        ring.style.left = `${origin.x}px`
        ring.style.top = `${origin.y}px`
        ring.style.setProperty("--vfx-color", colorHex)
        layers.overlay.appendChild(ring)
        window.setTimeout(() => ring.remove(), 620)
    }

    layers.overlay.querySelector(".pc-vfx-effect-plate")?.remove()
    const plate = document.createElement("div")
    plate.className = "pc-vfx-effect-plate"
    plate.style.setProperty("--vfx-color", colorHex)

    const artUrl = card ? cardImageUrl(card.cardId, "md") : null
    if (artUrl) {
        const artBox = document.createElement("div")
        artBox.className = "pc-vfx-effect-plate-art"
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => artBox.remove()
        artBox.appendChild(img)
        plate.appendChild(artBox)
    }

    const body = document.createElement("div")
    body.className = "pc-vfx-effect-plate-body"

    const head = document.createElement("div")
    head.className = "pc-vfx-effect-plate-head"

    const badge = document.createElement("span")
    badge.className = "pc-vfx-effect-plate-badge"
    badge.textContent = badgeLabel

    const owner = document.createElement("span")
    owner.className = "pc-vfx-effect-plate-owner"
    const who = sideWord(isMine, tr`あなた`)
    owner.textContent = who === tr`あなた` ? tr`あなたの効果` : tr`${who}の効果`

    head.append(badge, owner)

    const name = document.createElement("div")
    name.className = "pc-vfx-effect-plate-name"
    name.textContent = cardName

    body.append(head, name)

    if (detailText) {
        const sub = document.createElement("div")
        sub.className = "pc-vfx-effect-plate-sub"
        sub.textContent = detailText
        body.appendChild(sub)
    }

    plate.appendChild(body)
    // 結果の行が多いほど長く出す（行を読めるように。1行ごとに0.7秒。動きの長さも合わせる）
    const lifeMs = 1600 + 700 * Math.max(0, (detailText?.split("\n").length ?? 1) - 1)
    plate.style.animationDuration = `${lifeMs}ms`
    layers.overlay.appendChild(plate)
    window.setTimeout(() => plate.remove(), lifeMs + 30)
}

// ドロー演出（デッキ→手札への光カード軌跡＋枚数ポップ）
export function playDrawVfx(isMine: boolean, count: number): void {
    const layers = ensureLayers()
    if (!layers || count <= 0) return

    const deckEl = document.getElementById(isMine ? "mat-deck-self" : "mat-deck-opp")
    const handEl = isMine
        ? document.getElementById("hand")
        : (document.querySelector<HTMLElement>("#opponent-area .opp-hand-area") ?? document.getElementById("opp-info"))
    const from = deckEl ? centerInBoard(deckEl) : null
    const to = handEl ? centerInBoard(handEl) : (from ? { x: window.innerWidth * 0.5, y: isMine ? window.innerHeight - 40 : 40 } : null)

    if (from && to) {
        const flyCount = Math.min(count, 3)
        for (let i = 0; i < flyCount; i++) {
            const card = document.createElement("div")
            card.className = "pc-vfx-draw-card"
            card.style.setProperty("--sx", `${from.x}px`)
            card.style.setProperty("--sy", `${from.y}px`)
            card.style.setProperty("--ex", `${to.x + (i - 1) * 20}px`)
            card.style.setProperty("--ey", `${to.y}px`)
            card.style.animationDelay = `${i * 85}ms`
            layers.overlay.appendChild(card)
            window.setTimeout(() => card.remove(), 740 + i * 85)
        }
        const pop = document.createElement("div")
        pop.className = "pc-vfx-draw-pop"
        pop.style.left = `${from.x}px`
        pop.style.top = `${Math.max(28, from.y - 24)}px`
        pop.textContent = tr`+${count}枚ドロー`
        layers.overlay.appendChild(pop)
        window.setTimeout(() => pop.remove(), 920)
    }
}

// カードオープン演出（デッキトップやバースト公開を中央へコンパクト展開）
export function playRevealCardsVfx(cardIds: readonly string[], isMine: boolean): void {
    const layers = ensureLayers()
    if (!layers || cardIds.length === 0) return

    layers.overlay.querySelector(".pc-vfx-reveal-stage")?.remove()
    const stage = document.createElement("div")
    stage.className = "pc-vfx-reveal-stage"

    const head = document.createElement("div")
    head.className = "pc-vfx-reveal-head"
    head.textContent = tr`${sideWord(isMine, tr`あなた`)}のカードオープン（${cardIds.length}枚）`

    const row = document.createElement("div")
    row.className = "pc-vfx-reveal-row"
    for (const cid of cardIds.slice(0, 4)) {
        const card = findSampleCard([cid])
        const slot = document.createElement("div")
        slot.className = "pc-vfx-reveal-card"
        const url = card ? cardImageUrl(card.cardId, "md") : null
        const label = card ? displayCardName(card) : cid
        if (url) {
            const img = document.createElement("img")
            img.src = url
            img.alt = label
            img.onerror = () => {
                img.remove()
                const fb = document.createElement("span")
                fb.className = "pc-vfx-reveal-fallback"
                fb.textContent = label
                slot.appendChild(fb)
            }
            slot.appendChild(img)
        } else {
            const fb = document.createElement("span")
            fb.className = "pc-vfx-reveal-fallback"
            fb.textContent = label
            slot.appendChild(fb)
        }
        row.appendChild(slot)
    }

    stage.append(head, row)
    layers.overlay.appendChild(stage)
    window.setTimeout(() => stage.remove(), 1340)
}

export function playCardEffectTrigger(
    view: GameView,
    ev: Extract<GameEvent, { type: "effect" }>,
    mode: VfxMode,
    detailText?: string,
    fallbackOrigin?: { x: number; y: number } | null,
): boolean {
    const layers = ensureLayers()
    if (!layers) return false

    const card = master(ev.cardId)
    const heading = ev.heading ?? ""
    const isMine = ev.pid === view.you
    const meta = classifyEffectEvent(heading, ev.trigger)

    if (meta.kw) {
        playKeywordVfx(meta.kw, displayCardName(card), isMine, mode, ev.instanceId, heading)
        return true
    }

    const color = card.colors[0] ?? "red"
    const hex = COLOR_HEX[color]
    const cardEl = ev.instanceId ? cardElementById(ev.instanceId) : null

    if (cardEl) {
        cardEl.classList.remove("vfx-effect-pulse")
        void cardEl.offsetWidth
        cardEl.classList.add("vfx-effect-pulse")
        cardEl.style.setProperty("--vfx-color", hex)
        window.setTimeout(() => cardEl.classList.remove("vfx-effect-pulse"), 720)

        const pos = centerInBoard(cardEl)
        if (pos) {
            const tag = document.createElement("div")
            tag.className = "pc-vfx-effect-tag"
            tag.style.left = `${pos.x}px`
            tag.style.top = `${Math.max(24, pos.y - pos.rect.height / 2 - 6)}px`
            tag.style.setProperty("--vfx-color", hex)
            tag.textContent = meta.badge
            layers.overlay.appendChild(tag)
            window.setTimeout(() => tag.remove(), 1100)
        }
        // 召喚時・破壊時などの重要誘発はカードタグに加えてコンパクトプレートでも視認させる
        // 結果の行がある効果も出す（効果の結果は別の通知を出さず、この札で見せる）
        if (mode === "on" && (meta.isMajorTrigger === true || detailText !== undefined)) {
            playEffectPlateVfx(card, displayCardName(card), meta.plateLabel, isMine, hex, detailText)
        }
        return false
    }

    // 破壊時効果など既に盤面から離れたカード：消えた位置のリング＋中央コンパクト効果プレートを必ず出す
    if (mode !== "off") {
        const origin = fallbackOrigin ?? resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
        playEffectPlateVfx(card, displayCardName(card), meta.plateLabel, isMine, hex, detailText, origin)
    }
    return false
}

// ---------------------------------------------------------------------------
