// PC版バトル演出システム（特定スピリット召喚カットイン・アタック宣言・ブロック衝突・ライフダメージ・フェーズ帯）
// サーバー変更なし・クライアントの GameView 差分と GameEvent のみで駆動する
// 非ブロッキング（pointer-events: none）・PC幅（>=1100px）限定・表示設定で「通常 / 控えめ / なし」切替可

import type { CardData, CardInstance, Color, GameEvent, GameView, PlayerId } from "../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../data/constants"
import { effectiveBp, instColors, instanceSymbolUnits } from "../../../shared/rules"
import { cardImageUrl } from "../cardArt"
import { master } from "../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "./deckVisuals"

export type VfxMode = "on" | "minimal" | "off"

interface SignatureSpec {
    callSign: string
    subtitle: string
    accent?: "gold" | "crimson" | "violet" | "emerald" | "silver" | "amber" | "azure"
}

// 代表的な名スピリット・切り札向けの専用称号（カード名の部分一致・完全一致で判定）
// 上から優先マッチするため、固有の強い進化系・派生系を先に並べる
const SIGNATURE_PATTERNS: ReadonlyArray<{ match: (card: CardData) => boolean; spec: SignatureSpec }> = [
    { match: (c) => c.name.includes("ジークヴルム・ノヴァ"), spec: { callSign: "超星覚醒", subtitle: "超神星龍 降臨", accent: "crimson" } },
    { match: (c) => c.name.includes("ダークヴルム・ノヴァ"), spec: { callSign: "滅神降臨", subtitle: "滅神星龍 覚醒", accent: "violet" } },
    { match: (c) => c.name.includes("ヤマトヴルム・ノヴァ"), spec: { callSign: "超星覇龍", subtitle: "覇王ノヴァ 降臨", accent: "crimson" } },
    { match: (c) => c.name.includes("アマテラス"), spec: { callSign: "幻龍神降臨", subtitle: "天照神威", accent: "gold" } },
    { match: (c) => c.name.includes("聖皇ジークフリーデン"), spec: { callSign: "紅白聖皇", subtitle: "双極龍帝 降臨", accent: "gold" } },
    { match: (c) => c.name.includes("ジーク・ヤマト・フリード") || c.name.includes("ジーク・スサノ・フリード"), spec: { callSign: "覇王龍臨", subtitle: "覇王覚醒", accent: "crimson" } },
    { match: (c) => c.name.includes("ジークフリード"), spec: { callSign: "龍皇降臨", subtitle: "紅蓮の龍皇", accent: "crimson" } },
    { match: (c) => c.name.includes("サジット・アポロドラゴン"), spec: { callSign: "光龍騎神", subtitle: "光導十二宮 顕現", accent: "gold" } },
    { match: (c) => c.name.includes("アポロドラゴン"), spec: { callSign: "太陽星龍", subtitle: "光導星龍 降臨", accent: "crimson" } },
    { match: (c) => c.name.includes("ガイ・アスラ"), spec: { callSign: "星龍極臨", subtitle: "幻羅星龍 降臨", accent: "crimson" } },
    { match: (c) => c.name.includes("シャイニング・ドラゴン"), spec: { callSign: "聖剣輝臨", subtitle: "輝龍覚醒", accent: "gold" } },
    { match: (c) => c.name.includes("ロード・ドラゴン"), spec: { callSign: "覇王開眼", subtitle: "覇王龍 降臨", accent: "crimson" } },
    { match: (c) => c.name.includes("ジエンド・ドラゴニス"), spec: { callSign: "滅龍帝臨", subtitle: "終焉の龍帝", accent: "crimson" } },
    { match: (c) => c.name.includes("ラグナ・ロック"), spec: { callSign: "終焉騎神", subtitle: "機獣終焉 降臨", accent: "silver" } },
    { match: (c) => c.name.includes("ストライクヴルム") || c.name.includes("ストライク・ジークヴルム"), spec: { callSign: "月光覚醒", subtitle: "白銀星龍 降臨", accent: "silver" } },
    { match: (c) => c.name.includes("オーディーン") || c.name.includes("グラン・ウォーデン") || c.name.includes("ヴァルハランス"), spec: { callSign: "機神降臨", subtitle: "白銀要塞 起動", accent: "silver" } },
    { match: (c) => c.name.includes("魔界七将"), spec: { callSign: "魔界七将", subtitle: "冥府の将 顕現", accent: "violet" } },
    { match: (c) => c.name.includes("キングタウロス") || c.name.includes("デスタウロス") || c.name.includes("ブラックタウロス"), spec: { callSign: "甲獣咆哮", subtitle: "殻蟲大公 降臨", accent: "emerald" } },
    { match: (c) => c.name.includes("ホウオウガ") || c.name.includes("ビャク・ガロウ") || c.name.includes("セイリュービ"), spec: { callSign: "疾風天帝", subtitle: "蒼嵐神速 飛来", accent: "emerald" } },
    { match: (c) => c.name.includes("大天使") || c.name.includes("堕天使ミカファール") || c.name.includes("幻獣王リーン"), spec: { callSign: "天界降臨", subtitle: "聖域の光翼", accent: "amber" } },
    { match: (c) => c.name.includes("キャッスル・ゴレム") || c.name.includes("オリハルコン・ゴレム") || c.name.includes("サイゴード・ゴレム"), spec: { callSign: "巨兵起動", subtitle: "機動要塞 展開", accent: "azure" } },
    { match: (c) => c.name.includes("タイタス") || c.name.includes("アレクサンダー"), spec: { callSign: "闘神降臨", subtitle: "蒼海巨人 顕現", accent: "azure" } },
    { match: (c) => c.name.includes("覇王"), spec: { callSign: "覇王降臨", subtitle: "覇王カード 顕現", accent: "gold" } },
]

const COLOR_CALLSIGN: Record<Color, string> = {
    red: "紅蓮降臨",
    purple: "冥府顕現",
    green: "疾風飛来",
    white: "白銀起動",
    yellow: "聖域降臨",
    blue: "蒼海顕現",
}

const COLOR_HEX: Record<Color, string> = {
    red: "#C83B2B",
    purple: "#7C45A8",
    green: "#2F8C4C",
    white: "#C7D0D8",
    yellow: "#D4A63B",
    blue: "#2E75B6",
}

interface VfxSnapshot {
    initialized: boolean
    turn: number
    phase: string
    logLen: number
    fieldIds: Set<string>
    battleKey: string | null
    blockerId: string | null
}

let snap: VfxSnapshot = {
    initialized: false,
    turn: 0,
    phase: "",
    logLen: 0,
    fieldIds: new Set(),
    battleKey: null,
    blockerId: null,
}

let activeCutinTimer: number | null = null
let activeAttackRibbonTimer: number | null = null
let activePhaseRibbonTimer: number | null = null

function currentVfxMode(): VfxMode {
    const raw = document.documentElement.dataset.vfx
    if (raw === "minimal" || raw === "off") return raw
    return "on"
}

function isPcVfxEnabled(): boolean {
    if (typeof window === "undefined") return false
    if (currentVfxMode() === "off") return false
    if (!window.matchMedia("(min-width: 1100px)").matches) return false
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    return true
}

function ensureLayers(): { overlay: HTMLDivElement; svg: SVGSVGElement } | null {
    // #game は相手陣地・自分陣地の両方を包む最上位コンテナ（#board だと下側陣地がクリップされる）
    const host = document.getElementById("game")
    if (!host) return null
    let overlay = document.getElementById("pc-vfx-layer") as HTMLDivElement | null
    if (!overlay) {
        overlay = document.createElement("div")
        overlay.id = "pc-vfx-layer"
        overlay.setAttribute("aria-hidden", "true")
        host.appendChild(overlay)
    }
    let svg = document.getElementById("pc-vfx-svg") as SVGSVGElement | null
    if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
        svg.id = "pc-vfx-svg"
        svg.setAttribute("aria-hidden", "true")
        overlay.appendChild(svg)
    }
    return { overlay, svg }
}

// 盤面全フィールドのインスタンスを収集する
function collectFieldInstances(view: GameView): Array<{ pid: PlayerId; inst: CardInstance; kind: "spirit" | "ultimate" | "nexus" | "brave" }> {
    const out: Array<{ pid: PlayerId; inst: CardInstance; kind: "spirit" | "ultimate" | "nexus" | "brave" }> = []
    for (const pid of ["p1", "p2"] as const) {
        const f = view.players[pid].field
        for (const inst of f.spirits) out.push({ pid, inst, kind: "spirit" })
        for (const inst of f.ultimates) out.push({ pid, inst, kind: "ultimate" })
        for (const inst of f.nexuses) out.push({ pid, inst, kind: "nexus" })
        for (const inst of f.combinedBraves) out.push({ pid, inst, kind: "brave" })
    }
    return out
}

// 切り札カットイン対象かどうかを判定し、称号情報を返す
function resolveAceSpec(card: CardData, manualCovers: Set<string>): SignatureSpec | null {
    const rarity = card.rarity.trim().toUpperCase()
    const isHighRarity = rarity === "XX" || rarity === "X" || rarity === "PX" || rarity === "CX"
    const isBigM = rarity === "M" && card.cost >= 6 && (card.type === "spirit" || card.type === "ultimate")
    const isCover = manualCovers.has(card.cardId)

    for (const entry of SIGNATURE_PATTERNS) {
        if (entry.match(card)) {
            if (isHighRarity || isCover || card.type === "ultimate" || card.cost >= 5) {
                return entry.spec
            }
        }
    }
    if (card.type === "ultimate") {
        return { callSign: "アルティメット降臨", subtitle: "究極体 召喚", accent: "gold" }
    }
    if (isCover) {
        return { callSign: "切り札降臨", subtitle: "デッキエース 召喚", accent: "gold" }
    }
    if (isHighRarity) {
        const primary = card.colors[0] ?? "red"
        const subtitle =
            card.type === "brave"
                ? `${rarity}レア ブレイヴ召喚`
                : card.type === "nexus"
                    ? `${rarity}レア ネクサス配置`
                    : `${rarity}レア 降臨`
        return { callSign: COLOR_CALLSIGN[primary], subtitle, accent: "gold" }
    }
    if (isBigM) {
        const primary = card.colors[0] ?? "red"
        return { callSign: COLOR_CALLSIGN[primary], subtitle: "マスターレア 召喚" }
    }
    return null
}

function primaryColorOf(inst: CardInstance, card: CardData): Color {
    const cols = instColors(inst)
    return cols[0] ?? card.colors[0] ?? "red"
}

function secondaryColorOf(inst: CardInstance, card: CardData): Color {
    const cols = instColors(inst)
    return cols[1] ?? card.colors[1] ?? cols[0] ?? card.colors[0] ?? "red"
}

function cardElementById(instanceId: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`.card[data-instance-id="${CSS.escape(instanceId)}"]`)
}

// 盤面要素の相対座標（#pc-vfx-layer 基準）を取得する
function centerInBoard(el: Element): { x: number; y: number; rect: DOMRect } | null {
    const layer = document.getElementById("pc-vfx-layer") ?? document.getElementById("game")
    if (!layer) return null
    const br = layer.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) return null
    return {
        x: r.left - br.left + r.width / 2,
        y: r.top - br.top + r.height / 2,
        rect: r,
    }
}

// 通常召喚・配置の着地衝撃波（カード本体への軽量バウンド＋属性リング）
function playLandingPulse(instanceId: string, color: Color, isAce: boolean): void {
    const layers = ensureLayers()
    const cardEl = cardElementById(instanceId)
    if (!layers || !cardEl) return

    cardEl.classList.remove("vfx-card-summon", "vfx-card-summon-ace")
    void cardEl.offsetWidth
    cardEl.classList.add(isAce ? "vfx-card-summon-ace" : "vfx-card-summon")
    window.setTimeout(() => cardEl.classList.remove("vfx-card-summon", "vfx-card-summon-ace"), isAce ? 900 : 450)

    const pos = centerInBoard(cardEl)
    if (!pos) return

    const ring = document.createElement("div")
    ring.className = isAce ? "pc-vfx-ring ace" : "pc-vfx-ring"
    ring.style.left = `${pos.x}px`
    ring.style.top = `${pos.y}px`
    ring.style.setProperty("--vfx-color", COLOR_HEX[color])
    layers.overlay.appendChild(ring)
    window.setTimeout(() => ring.remove(), isAce ? 950 : 520)
}

// 特定スピリット・Xレア・表紙カード召喚時の水平カットイン帯
function showAceSummonCutin(
    view: GameView,
    pid: PlayerId,
    inst: CardInstance,
    card: CardData,
    spec: SignatureSpec,
    isMine: boolean,
): void {
    const layers = ensureLayers()
    if (!layers) return

    // 既存のカットインがあれば差し替え（連続召喚でも重ならない）
    layers.overlay.querySelector(".pc-vfx-cutin")?.remove()
    if (activeCutinTimer !== null) {
        window.clearTimeout(activeCutinTimer)
        activeCutinTimer = null
    }

    const c1 = primaryColorOf(inst, card)
    const c2 = secondaryColorOf(inst, card)
    const bp = card.type === "spirit" || card.type === "ultimate" ? effectiveBp(view, pid, inst) : null
    const artUrl = cardImageUrl(card.cardId, "lg")

    const wrap = document.createElement("div")
    wrap.className = `pc-vfx-cutin ${isMine ? "mine" : "opp"}${spec.accent ? ` accent-${spec.accent}` : ""}`
    wrap.style.setProperty("--vfx-c1", COLOR_HEX[c1])
    wrap.style.setProperty("--vfx-c2", COLOR_HEX[c2])

    // 背景バンド本体
    const band = document.createElement("div")
    band.className = "pc-vfx-cutin-band"

    // 左：カードアート（解放時）または属性クレスト紋章（テキスト表示時でも映える）
    const visual = document.createElement("div")
    visual.className = "pc-vfx-cutin-visual"
    if (artUrl) {
        const frame = document.createElement("div")
        frame.className = "pc-vfx-cutin-art-frame"
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            frame.remove()
            visual.appendChild(buildSymbolCrest(c1, card.rarity))
        }
        frame.appendChild(img)
        visual.appendChild(frame)
    } else {
        visual.appendChild(buildSymbolCrest(c1, card.rarity))
    }

    // 中央〜右：称号・カード名・スペック
    const copy = document.createElement("div")
    copy.className = "pc-vfx-cutin-copy"

    const meta = document.createElement("div")
    meta.className = "pc-vfx-cutin-meta"

    const sideBadge = document.createElement("span")
    sideBadge.className = "pc-vfx-side-badge"
    sideBadge.textContent = isMine ? "あなたの召喚" : "相手の召喚"

    const callsign = document.createElement("span")
    callsign.className = "pc-vfx-callsign"
    callsign.textContent = spec.callSign

    const rarityChip = document.createElement("span")
    rarityChip.className = "pc-vfx-rarity"
    rarityChip.textContent = card.rarity.toUpperCase()

    meta.append(sideBadge, callsign, rarityChip)

    const title = document.createElement("div")
    title.className = "pc-vfx-cutin-name"
    title.textContent = card.name

    const specs = document.createElement("div")
    specs.className = "pc-vfx-cutin-specs"
    const specParts: string[] = [
        `${CARD_TYPE_LABELS[card.type]}`,
        `コスト ${card.cost}`,
    ]
    if (bp !== null) specParts.push(`BP ${bp.toLocaleString()}`)
    if (card.family.length > 0) specParts.push(card.family.slice(0, 2).join("・"))
    specs.textContent = specParts.join("  /  ")

    copy.append(meta, title, specs)
    band.append(visual, copy)
    wrap.appendChild(band)
    layers.overlay.appendChild(wrap)

    activeCutinTimer = window.setTimeout(() => {
        wrap.remove()
        activeCutinTimer = null
    }, 1550)
}

function buildSymbolCrest(color: Color, rarity: string): HTMLElement {
    const crest = document.createElement("div")
    crest.className = "pc-vfx-crest"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-crest-tag"
    tag.textContent = rarity.toUpperCase()
    crest.append(sym, tag)
    return crest
}

// アタック宣言演出（カード踏み込み＋SVG攻撃軌跡＋アタック宣言帯）
function playAttackDeclaration(view: GameView, mode: VfxMode): void {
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

    // 1. アタッカーカードの踏み込みモーション
    const attackerEl = cardElementById(attacker.instanceId)
    if (attackerEl) {
        const lungeCls = isMine ? "vfx-lunge-up" : "vfx-lunge-down"
        attackerEl.classList.remove("vfx-lunge-up", "vfx-lunge-down")
        void attackerEl.offsetWidth
        attackerEl.classList.add(lungeCls)
        window.setTimeout(() => attackerEl.classList.remove(lungeCls), 460)
    }

    // 2. 攻撃先（指定アタック対象スピリット or 相手のライフポッド）への SVG 斬撃軌跡
    const targetEl = battle.directedTargetInstanceId
        ? cardElementById(battle.directedTargetInstanceId)
        : document.getElementById(isMine ? "mat-life-opp" : "mat-life-self")

    const from = attackerEl ? centerInBoard(attackerEl) : null
    const to = targetEl ? centerInBoard(targetEl) : null
    if (from && to) {
        drawAttackVector(layers.svg, from.x, from.y, to.x, to.y, hex, isAce)
    }

    if (mode === "minimal") return

    // 3. コンパクトなアタック宣言スリット帯
    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    if (activeAttackRibbonTimer !== null) {
        window.clearTimeout(activeAttackRibbonTimer)
        activeAttackRibbonTimer = null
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
    tag.textContent = battle.directed ? "指定アタック" : isAce ? "エースアタック" : "アタック宣言"

    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = card.name

    const stats = document.createElement("span")
    stats.className = "pc-vfx-attack-bp"
    stats.textContent = symCount >= 2 ? `BP ${bp.toLocaleString()}  /  シンボル ${symCount}` : `BP ${bp.toLocaleString()}`

    ribbon.append(sym, tag, name, stats)
    layers.overlay.appendChild(ribbon)

    activeAttackRibbonTimer = window.setTimeout(() => {
        ribbon.remove()
        activeAttackRibbonTimer = null
    }, 1200)
}

// SVGでアタッカー→対象への鋭い軌跡ライン＆着弾菱形フラッシュを描画
function drawAttackVector(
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

    // 主軌跡ライン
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

    // エース時は金色の細芯を重ねる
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

    // 先端の矢じり（鋭角ポリゴン）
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

    // 着弾点の幾何学ダイヤ衝撃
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

// ブロック宣言＆BP激突演出
function playBlockClash(view: GameView, mode: VfxMode): void {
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

    // 衝突ポイントのX字スパーク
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

    // BP対決プレート
    const atkCard = master(attacker.cardId)
    const blkCard = master(blocker.cardId)
    const atkBp = effectiveBp(view, attackerPid, attacker)
    const blkBp = effectiveBp(view, defenderPid, blocker)

    layers.overlay.querySelector(".pc-vfx-clash-plate")?.remove()
    const plate = document.createElement("div")
    plate.className = "pc-vfx-clash-plate"

    const left = document.createElement("div")
    left.className = `pc-vfx-clash-side${atkBp >= blkBp ? " win" : ""}`
    left.innerHTML = `<span class="pc-vfx-clash-role">アタック</span><strong class="pc-vfx-clash-bp">${atkBp.toLocaleString()}</strong><span class="pc-vfx-clash-name"></span>`
    left.querySelector(".pc-vfx-clash-name")!.textContent = atkCard.name

    const vs = document.createElement("div")
    vs.className = "pc-vfx-clash-vs"
    vs.textContent = "VS"

    const right = document.createElement("div")
    right.className = `pc-vfx-clash-side${blkBp >= atkBp ? " win" : ""}`
    right.innerHTML = `<span class="pc-vfx-clash-role">ブロック</span><strong class="pc-vfx-clash-bp">${blkBp.toLocaleString()}</strong><span class="pc-vfx-clash-name"></span>`
    right.querySelector(".pc-vfx-clash-name")!.textContent = blkCard.name

    plate.append(left, vs, right)
    layers.overlay.appendChild(plate)
    window.setTimeout(() => plate.remove(), 1150)
}

// ライフダメージ衝撃演出（ライフポッド振動＋衝撃波＋「-N」ダメージ浮上）
function playLifeDamageVfx(view: GameView, pid: PlayerId, amount: number): void {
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

    // 自分のライフ減少時は画面外周に一瞬の紅枠フラッシュ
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

// ターン開始・アタックステップ突入のスリム帯
function showPhaseRibbon(label: string, sub: string, tone: "mine" | "opp" | "attack"): void {
    const layers = ensureLayers()
    if (!layers) return

    layers.overlay.querySelector(".pc-vfx-phase-ribbon")?.remove()
    if (activePhaseRibbonTimer !== null) {
        window.clearTimeout(activePhaseRibbonTimer)
        activePhaseRibbonTimer = null
    }

    const el = document.createElement("div")
    el.className = `pc-vfx-phase-ribbon tone-${tone}`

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
    activePhaseRibbonTimer = window.setTimeout(() => {
        el.remove()
        activePhaseRibbonTimer = null
    }, 900)
}

// スピリット等の効果発動（アタック時・召喚時・ブロック時等）を盤面の該当カード上で視覚化する
function playCardEffectTrigger(ev: Extract<GameEvent, { type: "effect" }>): void {
    const layers = ensureLayers()
    if (!layers || !ev.instanceId) return

    const cardEl = cardElementById(ev.instanceId)
    if (!cardEl) return

    const card = master(ev.cardId)
    const color = card.colors[0] ?? "red"
    const hex = COLOR_HEX[color]

    cardEl.classList.remove("vfx-effect-pulse")
    void cardEl.offsetWidth
    cardEl.classList.add("vfx-effect-pulse")
    cardEl.style.setProperty("--vfx-color", hex)
    window.setTimeout(() => cardEl.classList.remove("vfx-effect-pulse"), 720)

    const pos = centerInBoard(cardEl)
    if (!pos) return

    // 見出しから短い発動ラベルを抽出する
    const heading = ev.heading ?? ""
    let label = "効果発動"
    if (heading.includes("アタック時") || ev.trigger === "onAttack") label = "アタック時効果"
    else if (heading.includes("召喚時") || ev.trigger === "onSummon") label = "召喚時効果"
    else if (heading.includes("ブロック時") || ev.trigger === "onBlock") label = "ブロック時効果"
    else if (heading.includes("破壊時") || ev.trigger === "onDestroy") label = "破壊時効果"
    else if (heading.includes("バトル時")) label = "バトル時効果"
    else if (heading.includes("配置時")) label = "配置時効果"

    const tag = document.createElement("div")
    tag.className = "pc-vfx-effect-tag"
    tag.style.left = `${pos.x}px`
    tag.style.top = `${Math.max(24, pos.y - pos.rect.height / 2 - 6)}px`
    tag.style.setProperty("--vfx-color", hex)
    tag.textContent = label
    layers.overlay.appendChild(tag)
    window.setTimeout(() => tag.remove(), 1100)
}

// バースト発動のフラッシュ帯
function playBurstCutin(view: GameView, ev: Extract<GameEvent, { type: "burst" }>): void {
    const layers = ensureLayers()
    if (!layers) return
    const isMine = ev.pid === view.you
    const card = ev.cardId ? master(ev.cardId) : null
    const color: Color = card?.colors[0] ?? "red"

    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    const ribbon = document.createElement("div")
    ribbon.className = `pc-vfx-attack-ribbon burst ${isMine ? "mine" : "opp"}`
    ribbon.style.setProperty("--vfx-c1", COLOR_HEX[color])

    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-ribbon-sym"

    const tag = document.createElement("span")
    tag.className = "pc-vfx-attack-tag"
    tag.textContent = isMine ? "バースト発動" : "相手バースト発動"

    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = ev.cardName

    ribbon.append(sym, tag, name)
    layers.overlay.appendChild(ribbon)
    window.setTimeout(() => ribbon.remove(), 1350)
}

export function resetBattleVfx(): void {
    snap = {
        initialized: false,
        turn: 0,
        phase: "",
        logLen: 0,
        fieldIds: new Set(),
        battleKey: null,
        blockerId: null,
    }
    document.getElementById("pc-vfx-layer")?.remove()
}

// 表示設定パネルから即時プレビューできる試写関数（実戦と同じコンポーネントで再生する）
export function previewBattleVfx(kind: "summon" | "attack"): void {
    if (!window.matchMedia("(min-width: 1100px)").matches) return
    const layers = ensureLayers()
    if (!layers) return

    if (kind === "summon") {
        const sampleIds = ["BS09-X35", "BS01-X01", "BS13-X01", "BS14-X01", "BS06-X22", "BS10-X04"]
        let card: CardData | null = null
        for (const id of sampleIds) {
            try {
                card = master(id)
                break
            } catch {
                // 次の候補へ
            }
        }
        if (!card) return
        const spec = resolveAceSpec(card, new Set()) ?? { callSign: "龍皇降臨", subtitle: "Xレア 降臨", accent: "gold" as const }
        const artUrl = cardImageUrl(card.cardId, "lg")
        const c1 = card.colors[0] ?? "red"
        const c2 = card.colors[1] ?? c1
        const maxBp = card.levels.length > 0 ? Math.max(...card.levels.map((l) => l.bp)) : null

        layers.overlay.querySelector(".pc-vfx-cutin")?.remove()
        if (activeCutinTimer !== null) {
            window.clearTimeout(activeCutinTimer)
            activeCutinTimer = null
        }

        const wrap = document.createElement("div")
        wrap.className = `pc-vfx-cutin mine${spec.accent ? ` accent-${spec.accent}` : ""}`
        wrap.style.setProperty("--vfx-c1", COLOR_HEX[c1])
        wrap.style.setProperty("--vfx-c2", COLOR_HEX[c2])

        const band = document.createElement("div")
        band.className = "pc-vfx-cutin-band"

        const visual = document.createElement("div")
        visual.className = "pc-vfx-cutin-visual"
        if (artUrl) {
            const frame = document.createElement("div")
            frame.className = "pc-vfx-cutin-art-frame"
            const img = document.createElement("img")
            img.src = artUrl
            img.alt = ""
            img.onerror = () => {
                frame.remove()
                visual.appendChild(buildSymbolCrest(c1, card!.rarity))
            }
            frame.appendChild(img)
            visual.appendChild(frame)
        } else {
            visual.appendChild(buildSymbolCrest(c1, card.rarity))
        }

        const copy = document.createElement("div")
        copy.className = "pc-vfx-cutin-copy"
        const meta = document.createElement("div")
        meta.className = "pc-vfx-cutin-meta"
        const sideBadge = document.createElement("span")
        sideBadge.className = "pc-vfx-side-badge"
        sideBadge.textContent = "演出試写"
        const callsign = document.createElement("span")
        callsign.className = "pc-vfx-callsign"
        callsign.textContent = spec.callSign
        const rarityChip = document.createElement("span")
        rarityChip.className = "pc-vfx-rarity"
        rarityChip.textContent = card.rarity.toUpperCase()
        meta.append(sideBadge, callsign, rarityChip)

        const title = document.createElement("div")
        title.className = "pc-vfx-cutin-name"
        title.textContent = card.name

        const specs = document.createElement("div")
        specs.className = "pc-vfx-cutin-specs"
        const parts = [CARD_TYPE_LABELS[card.type], `コスト ${card.cost}`]
        if (maxBp !== null) parts.push(`最大BP ${maxBp.toLocaleString()}`)
        if (card.family.length > 0) parts.push(card.family.slice(0, 2).join("・"))
        specs.textContent = parts.join("  /  ")

        copy.append(meta, title, specs)
        band.append(visual, copy)
        wrap.appendChild(band)
        layers.overlay.appendChild(wrap)

        activeCutinTimer = window.setTimeout(() => {
            wrap.remove()
            activeCutinTimer = null
        }, 1550)
        return
    }

    // アタック軌跡＋宣言帯の試写
    const myCard = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.getElementById("my-spirits")
    const oppLife = document.getElementById("mat-life-opp") ?? document.getElementById("opponent-area")
    const from = myCard ? centerInBoard(myCard) : null
    const to = oppLife ? centerInBoard(oppLife) : null
    if (from && to) {
        drawAttackVector(layers.svg, from.x, from.y, to.x, to.y, COLOR_HEX.red, true)
    }

    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    if (activeAttackRibbonTimer !== null) {
        window.clearTimeout(activeAttackRibbonTimer)
        activeAttackRibbonTimer = null
    }
    const ribbon = document.createElement("div")
    ribbon.className = "pc-vfx-attack-ribbon mine ace"
    ribbon.style.setProperty("--vfx-c1", COLOR_HEX.red)
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG.red
    sym.alt = ""
    sym.className = "pc-vfx-ribbon-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-attack-tag"
    tag.textContent = "エースアタック"
    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = "超神星龍ジークヴルム・ノヴァ"
    const stats = document.createElement("span")
    stats.className = "pc-vfx-attack-bp"
    stats.textContent = "BP 15,000  /  シンボル 2"
    ribbon.append(sym, tag, name, stats)
    layers.overlay.appendChild(ribbon)
    activeAttackRibbonTimer = window.setTimeout(() => {
        ribbon.remove()
        activeAttackRibbonTimer = null
    }, 1200)
}

// renderer.ts の render() 末尾（フィールドDOM描画完了後）から毎回呼ぶ
export function syncBattleVfx(view: GameView, newEvents: GameEvent[]): void {
    const allInsts = collectFieldInstances(view)
    const currentFieldIds = new Set(allInsts.map((x) => x.inst.instanceId))
    const currentBattleKey = view.battle ? `${view.turn}:${view.battle.attackerInstanceId}` : null
    const currentBlockerId = view.battle?.blockerInstanceId ?? null

    // 新しい対戦に切り替わったら前回スナップショットを破棄する
    const isNewMatch =
        !snap.initialized ||
        (view.turn === 1 && snap.turn > 1) ||
        view.log.length < snap.logLen

    if (isNewMatch) {
        snap = {
            initialized: true,
            turn: view.turn,
            phase: view.phase,
            logLen: view.log.length,
            fieldIds: currentFieldIds,
            battleKey: currentBattleKey,
            blockerId: currentBlockerId,
        }
        // 新規対戦の開幕ターン帯だけ表示する
        if (isPcVfxEnabled() && currentVfxMode() === "on" && view.turn === 1 && !view.winner) {
            const mine = view.turnPlayer === view.you
            showPhaseRibbon(mine ? "あなたのターン" : "相手のターン", `ターン ${view.turn}`, mine ? "mine" : "opp")
        }
        return
    }

    const enabled = isPcVfxEnabled()
    const mode = currentVfxMode()

    if (enabled && !view.winner) {
        let majorCutinShown = false

        // 1. 新規召喚・配置の検出（前回スナップショットに無かった instanceId）
        const newlyEntered = allInsts.filter((item) => !snap.fieldIds.has(item.inst.instanceId))
        if (newlyEntered.length > 0) {
            const manualCovers = getAllDeckCoverIds()
            // 複数同時に出た場合は一番格の高い切り札をカットイン代表にする
            let aceCandidate: { item: (typeof newlyEntered)[number]; card: CardData; spec: SignatureSpec } | null = null
            for (const item of newlyEntered) {
                const card = master(item.inst.cardId)
                const spec = resolveAceSpec(card, manualCovers)
                const color = primaryColorOf(item.inst, card)
                playLandingPulse(item.inst.instanceId, color, spec !== null)
                if (spec !== null && (!aceCandidate || card.cost >= aceCandidate.card.cost)) {
                    aceCandidate = { item, card, spec }
                }
            }
            if (aceCandidate && mode === "on") {
                showAceSummonCutin(
                    view,
                    aceCandidate.item.pid,
                    aceCandidate.item.inst,
                    aceCandidate.card,
                    aceCandidate.spec,
                    aceCandidate.item.pid === view.you,
                )
                majorCutinShown = true
            }
        }

        // 2. アタック宣言の検出
        if (currentBattleKey !== null && currentBattleKey !== snap.battleKey) {
            playAttackDeclaration(view, mode)
            majorCutinShown = true
        }

        // 3. ブロック宣言・BP激突の検出
        if (currentBlockerId !== null && currentBlockerId !== snap.blockerId) {
            playBlockClash(view, mode)
            majorCutinShown = true
        }

        // 4. ライフダメージ・効果発動・バースト発動イベント
        for (const ev of newEvents) {
            if (ev.type === "lifeDamage" && ev.amount > 0) {
                playLifeDamageVfx(view, ev.pid, ev.amount)
            } else if (ev.type === "effect" && ev.instanceId) {
                playCardEffectTrigger(ev)
            } else if (ev.type === "burst" && mode === "on") {
                playBurstCutin(view, ev)
                majorCutinShown = true
            }
        }

        // 5. ターン切替 / アタックステップ突入帯（重要カットインと重ならないときのみ）
        if (mode === "on" && !majorCutinShown) {
            if (view.turn !== snap.turn) {
                const mine = view.turnPlayer === view.you
                showPhaseRibbon(mine ? "あなたのターン" : "相手のターン", `ターン ${view.turn}`, mine ? "mine" : "opp")
            } else if (view.phase === "attack" && snap.phase !== "attack") {
                showPhaseRibbon("アタックステップ", view.turnPlayer === view.you ? "攻撃フェイズ" : "防御フェイズ", "attack")
            }
        }
    }

    snap = {
        initialized: true,
        turn: view.turn,
        phase: view.phase,
        logLen: view.log.length,
        fieldIds: currentFieldIds,
        battleKey: currentBattleKey,
        blockerId: currentBlockerId,
    }
}
