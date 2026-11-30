// PC版バトル演出システム
// - 特定スピリット・Xレア・表紙カードの召喚カットイン＋着地衝撃波
// - マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カットイン）
// - バースト発動演出（バースト枠衝撃波＋専用バースト開放カットイン）
// - キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒・転召・不死・連鎖・強化・抜刀・分身等）
// - 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
// - アタック宣言軌跡・ブロックBP激突・ライフダメージ衝撃・ターン/ステップ帯
// サーバー変更なし・クライアントの GameView 差分と GameEvent のみで駆動する

import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../data/constants"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../shared/rules"
import { cardImageUrl } from "../cardArt"
import { master } from "../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "./deckVisuals"
import { blockObligationReason } from "./infoPanels"

export type VfxMode = "on" | "minimal" | "off"
export type PreviewVfxKind = "summon" | "attack" | "magic" | "burst" | "keyword" | "removal"

interface SignatureSpec {
    callSign: string
    subtitle: string
    accent?: "gold" | "crimson" | "violet" | "emerald" | "silver" | "amber" | "azure"
}

// 代表的な名スピリット・切り札向けの専用称号（上から優先マッチ）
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

// キーワードごとの専用演出スタイル定義
type KeywordVisualStyle =
    | "clash"
    | "ambush"
    | "batto"
    | "speed"
    | "gale"
    | "curse"
    | "crush"
    | "awaken"
    | "holy"
    | "assault"
    | "shield"
    | "radiance"
    | "soul"
    | "chain"

interface KeywordVfxSpec {
    label: string
    caption: string
    color: string
    style: KeywordVisualStyle
}

const KEYWORD_VFX_MAP: Record<Keyword, KeywordVfxSpec> = {
    clash: { label: "激突", caption: "相手は可能ならブロック", color: "#D9432F", style: "clash" },
    soku: { label: "神速", caption: "手札から急襲召喚", color: "#2FA85A", style: "ambush" },
    resshinsoku: { label: "烈神速", caption: "手札から烈風急襲", color: "#36C269", style: "ambush" },
    bofu: { label: "暴風", caption: "疾風疲労", color: "#2F9E5A", style: "gale" },
    jugeki: { label: "呪撃", caption: "バトル後 破壊の呪い", color: "#8F4FC4", style: "curse" },
    jumetsugeki: { label: "呪滅撃", caption: "ライフ貫通の呪い", color: "#A24FD4", style: "curse" },
    funsai: { label: "粉砕", caption: "相手デッキ破棄", color: "#2F80C7", style: "crush" },
    daifunsai: { label: "大粉砕", caption: "大規模デッキ破棄", color: "#3695E6", style: "crush" },
    awaken: { label: "覚醒", caption: "コア集結", color: "#D94A32", style: "awaken" },
    superAwaken: { label: "超覚醒", caption: "コア集結・回復", color: "#E6A635", style: "awaken" },
    reawaken: { label: "Re覚醒", caption: "再覚醒", color: "#D95638", style: "awaken" },
    seimei: { label: "聖命", caption: "ライフ回復", color: "#E0B642", style: "holy" },
    kyoshu: { label: "強襲", caption: "ネクサス疲労で回復", color: "#D9662F", style: "assault" },
    armor: { label: "装甲", caption: "指定色の効果無効", color: "#C6D3DE", style: "shield" },
    heavyArmor: { label: "重装甲", caption: "指定色の効果完全無効", color: "#DCE6EF", style: "shield" },
    hyoheki: { label: "氷壁", caption: "相手マジック無効", color: "#88C5E8", style: "shield" },
    kobo: { label: "光芒", caption: "使用マジック回収", color: "#E8C24E", style: "radiance" },
    makobo: { label: "魔光芒", caption: "魔力のマジック回収", color: "#B57AE0", style: "radiance" },
    tensho: { label: "転召", caption: "魂の継承召喚", color: "#C78B36", style: "soul" },
    burstTensho: { label: "バースト転召", caption: "バースト継承召喚", color: "#D95A3A", style: "soul" },
    fushi: { label: "不死", caption: "トラッシュからの蘇生", color: "#8C4CC2", style: "soul" },
    rensa: { label: "連鎖", caption: "混色シンボル連動", color: "#D4A64A", style: "chain" },
    kyoka: { label: "強化", caption: "BP破壊上限・効果増幅", color: "#D95932", style: "awaken" },
    batto: { label: "抜刀", caption: "一閃・ブレイヴ展開", color: "#E2B857", style: "batto" },
    bunshin: { label: "分身", caption: "分身スピリット展開", color: "#36A868", style: "speed" },
    meisai: { label: "迷彩", caption: "対象選択耐性", color: "#6A9E7D", style: "shield" },
    zofuku: { label: "増幅", caption: "効果増幅", color: "#D95A38", style: "awaken" },
    suiryu: { label: "水流", caption: "蒼海効果発動", color: "#3286CC", style: "crush" },
    chimei: { label: "地鳴", caption: "大地振動", color: "#B87A3A", style: "clash" },
    soryo: { label: "操霊", caption: "冥界の霊力操作", color: "#8A4EC2", style: "curse" },
    majutsu: { label: "魔述", caption: "魔導詠唱", color: "#D9B042", style: "radiance" },
    kyoso: { label: "響走", caption: "疾走連動", color: "#32A663", style: "speed" },
    fchange: { label: "Fチェンジ", caption: "フラッシュ交代", color: "#D4A64A", style: "speed" },
    levelup: { label: "レベルアップ", caption: "レベル上限解放", color: "#E2B857", style: "awaken" },
}

// 攻撃宣言時に自動検出すべき代表的な攻撃系キーワード（優先度順）
// ※【強襲】はコスト（ネクサス疲労）を支払って解決した瞬間に専用検出で発火させるためここには入れない
const ATTACK_CHECK_KEYWORDS: readonly Keyword[] = [
    "clash",
    "daifunsai",
    "funsai",
    "bofu",
    "seimei",
    "jumetsugeki",
    "jugeki",
    "batto",
    "rensa",
    "makobo",
    "kobo",
]

// ラベル長降順でログ・見出しからキーワード名を照合するテーブル
const KEYWORD_LABEL_LOOKUP: ReadonlyArray<{ kw: Keyword; label: string }> = (Object.keys(KEYWORDS) as Keyword[])
    .map((kw) => ({ kw, label: KEYWORDS[kw].label }))
    .sort((a, b) => b.label.length - a.label.length)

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

// バースト発動時の6色別ビジュアルパレット（覇王アニメ風の光柱・放射閃光・破片カラー）
interface BurstColorTheme {
    main: string
    bright: string
    deep: string
    mid: string
    stripe: string
    callSign: string
}

const BURST_COLOR_THEME: Record<Color, BurstColorTheme> = {
    red: {
        main: "#E03A24",
        bright: "#FFB15E",
        deep: "#240807",
        mid: "#42110E",
        stripe: "rgba(232, 74, 46, 0.22)",
        callSign: "紅蓮バースト",
    },
    purple: {
        main: "#9345DE",
        bright: "#DF9EFF",
        deep: "#180926",
        mid: "#31124D",
        stripe: "rgba(155, 82, 230, 0.22)",
        callSign: "冥紫バースト",
    },
    green: {
        main: "#27AD54",
        bright: "#96F5B0",
        deep: "#081F11",
        mid: "#113D22",
        stripe: "rgba(52, 204, 106, 0.2)",
        callSign: "疾風バースト",
    },
    white: {
        main: "#C2D8E8",
        bright: "#F7FCFF",
        deep: "#121C26",
        mid: "#233545",
        stripe: "rgba(206, 228, 245, 0.18)",
        callSign: "白銀バースト",
    },
    yellow: {
        main: "#E5B429",
        bright: "#FFF3A8",
        deep: "#241B05",
        mid: "#45330B",
        stripe: "rgba(238, 194, 56, 0.22)",
        callSign: "聖光バースト",
    },
    blue: {
        main: "#267FE0",
        bright: "#8AD0FF",
        deep: "#07182E",
        mid: "#10325C",
        stripe: "rgba(54, 146, 240, 0.22)",
        callSign: "蒼海バースト",
    },
}

interface CachedCardRect {
    x: number
    y: number
    w: number
    h: number
    color: Color
    name: string
    pid: PlayerId
}

interface VfxSnapshot {
    initialized: boolean
    turn: number
    phase: string
    logLen: number
    fieldIds: Set<string>
    restedIds: Set<string>
    battleKey: string | null
    blockerId: string | null
    cardRects: Map<string, CachedCardRect>
}

let snap: VfxSnapshot = {
    initialized: false,
    turn: 0,
    phase: "",
    logLen: 0,
    fieldIds: new Set(),
    restedIds: new Set(),
    battleKey: null,
    blockerId: null,
    cardRects: new Map(),
}

let activeCutinTimer: number | null = null
let activeAttackRibbonTimer: number | null = null
let activePhaseRibbonTimer: number | null = null
let activeKeywordBannerTimer: number | null = null

// ---------------------------------------------------------------------------
// 0. 連続自動処理の順次再生キュー＆「処理の流れ」チェーン・トラッカー
//    - ほぼ全ての演出・ゲームイベントをこのキュー経由で順番に再生する
//    - 進行中のキューがある間に派生イベントが届いたら上書きせず末尾に追記する
// ---------------------------------------------------------------------------
type VfxChainTone = "gold" | "crimson" | "blue" | "purple" | "green" | "neutral"

interface VfxQueueStep {
    badge: string
    label: string
    detail?: string | undefined
    tone: VfxChainTone
    holdMs: number
    derived?: boolean | undefined
    deferChoice?: boolean | undefined
    run: () => void
}

const MAX_VFX_QUEUE_STEPS = 10
let vfxQueueSteps: VfxQueueStep[] = []
let vfxQueueIndex = -1
let vfxQueueCompleted = false
let vfxQueueTimer: number | null = null
let vfxChainDismissTimer: number | null = null
const vfxIdleListeners: Array<() => void> = []

function notifyVfxQueueIdle(): void {
    if (vfxIdleListeners.length === 0) return
    const cbs = vfxIdleListeners.splice(0, vfxIdleListeners.length)
    for (const cb of cbs) cb()
}

// 現在の演出キューが再生中か（AI戦の次状態反映を演出完了まで待つために使う）
export function isVfxQueueBusy(): boolean {
    return !vfxQueueCompleted && vfxQueueSteps.length > 0 && vfxQueueIndex >= 0 && vfxQueueIndex < vfxQueueSteps.length
}

// 演出キューが完走またはスキップで終了した瞬間に1回呼ばれるコールバックを登録
export function onVfxQueueIdle(cb: () => void): void {
    if (!isVfxQueueBusy()) {
        cb()
        return
    }
    vfxIdleListeners.push(cb)
}

function setChoiceDefer(active: boolean): void {
    document.getElementById("game")?.classList.toggle("vfx-choice-defer", active)
}

function stopVfxQueue(notifyIdle = true): void {
    if (vfxQueueTimer !== null) {
        window.clearTimeout(vfxQueueTimer)
        vfxQueueTimer = null
    }
    if (vfxChainDismissTimer !== null) {
        window.clearTimeout(vfxChainDismissTimer)
        vfxChainDismissTimer = null
    }
    vfxQueueSteps = []
    vfxQueueIndex = -1
    vfxQueueCompleted = false
    setChoiceDefer(false)
    document.getElementById("pc-vfx-chain-tracker")?.remove()
    if (notifyIdle) notifyVfxQueueIdle()
}

function buildChainItemEl(step: VfxQueueStep, idx: number): HTMLLIElement {
    const li = document.createElement("li")
    li.className = `pc-vfx-chain-item tone-${step.tone} is-pending${step.derived ? " is-derived" : ""}`
    li.dataset.idx = String(idx)

    if (step.derived) {
        const arrow = document.createElement("span")
        arrow.className = "pc-vfx-chain-branch"
        arrow.textContent = "↳"
        li.appendChild(arrow)
    }

    const num = document.createElement("span")
    num.className = "pc-vfx-chain-num"
    num.textContent = String(idx + 1)

    const badge = document.createElement("span")
    badge.className = "pc-vfx-chain-badge"
    badge.textContent = step.badge

    const textWrap = document.createElement("span")
    textWrap.className = "pc-vfx-chain-text"

    const label = document.createElement("span")
    label.className = "pc-vfx-chain-label"
    label.textContent = step.label
    textWrap.appendChild(label)

    if (step.detail) {
        const detail = document.createElement("span")
        detail.className = "pc-vfx-chain-detail"
        detail.textContent = step.detail
        textWrap.appendChild(detail)
    }

    const bar = document.createElement("span")
    bar.className = "pc-vfx-chain-bar"
    bar.style.setProperty("--hold-ms", `${step.holdMs}ms`)

    li.append(num, badge, textWrap, bar)
    return li
}

function renderChainTracker(): HTMLElement | null {
    const host = document.getElementById("game")
    if (!host) return null
    document.getElementById("pc-vfx-chain-tracker")?.remove()

    const box = document.createElement("aside")
    box.id = "pc-vfx-chain-tracker"
    box.className = "pc-vfx-chain-tracker"
    box.setAttribute("aria-live", "polite")

    const head = document.createElement("div")
    head.className = "pc-vfx-chain-head"

    const title = document.createElement("span")
    title.className = "pc-vfx-chain-title"
    title.textContent = "処理の流れ"

    const count = document.createElement("span")
    count.className = "pc-vfx-chain-count"
    count.textContent = `1 / ${vfxQueueSteps.length}`

    const nextBtn = document.createElement("button")
    nextBtn.type = "button"
    nextBtn.className = "pc-vfx-chain-btn"
    nextBtn.textContent = "次へ"
    nextBtn.addEventListener("click", () => advanceVfxQueue())

    const skipBtn = document.createElement("button")
    skipBtn.type = "button"
    skipBtn.className = "pc-vfx-chain-btn ghost"
    skipBtn.textContent = "スキップ"
    skipBtn.addEventListener("click", () => stopVfxQueue())

    head.append(title, count, nextBtn, skipBtn)

    const list = document.createElement("ol")
    list.className = "pc-vfx-chain-list"
    vfxQueueSteps.forEach((step, idx) => {
        list.appendChild(buildChainItemEl(step, idx))
    })

    box.append(head, list)
    host.appendChild(box)
    return box
}

function updateChainTrackerUI(doneAll: boolean): void {
    const box = document.getElementById("pc-vfx-chain-tracker")
    if (!box) return
    const total = vfxQueueSteps.length
    const countEl = box.querySelector(".pc-vfx-chain-count")
    if (countEl) {
        countEl.textContent = doneAll ? `解決完了 (${total}件)` : `${Math.min(vfxQueueIndex + 1, total)} / ${total}`
    }
    box.classList.toggle("is-complete", doneAll)
    const nextBtn = box.querySelector<HTMLButtonElement>(".pc-vfx-chain-btn:not(.ghost)")
    if (nextBtn) nextBtn.style.display = doneAll ? "none" : ""
    const skipBtn = box.querySelector<HTMLButtonElement>(".pc-vfx-chain-btn.ghost")
    if (skipBtn) skipBtn.textContent = doneAll ? "閉じる" : "スキップ"

    const items = box.querySelectorAll<HTMLLIElement>(".pc-vfx-chain-item")
    items.forEach((li, idx) => {
        li.classList.remove("is-done", "is-active", "is-pending")
        if (doneAll || idx < vfxQueueIndex) {
            li.classList.add("is-done")
        } else if (idx === vfxQueueIndex) {
            li.classList.add("is-active")
            li.scrollIntoView({ block: "nearest", behavior: "smooth" })
        } else {
            li.classList.add("is-pending")
        }
    })
}

function advanceVfxQueue(): void {
    if (vfxQueueTimer !== null) {
        window.clearTimeout(vfxQueueTimer)
        vfxQueueTimer = null
    }
    vfxQueueIndex++
    if (vfxQueueIndex >= vfxQueueSteps.length) {
        vfxQueueCompleted = true
        setChoiceDefer(false)
        updateChainTrackerUI(true)
        notifyVfxQueueIdle()
        if (vfxChainDismissTimer !== null) window.clearTimeout(vfxChainDismissTimer)
        vfxChainDismissTimer = window.setTimeout(() => stopVfxQueue(false), 2400)
        return
    }
    vfxQueueCompleted = false
    const step = vfxQueueSteps[vfxQueueIndex]!
    // 残りのステップに deferChoice（Uトリガー判定・バースト・マジック等）があれば、その判定が終わるまで選択UIを伏せてネタバレを防ぐ
    const stillDeferring = vfxQueueSteps.slice(vfxQueueIndex).some((s) => s.deferChoice === true)
    setChoiceDefer(stillDeferring)
    updateChainTrackerUI(false)
    step.run()

    vfxQueueTimer = window.setTimeout(() => advanceVfxQueue(), step.holdMs)
}

// 演出ステップをキューに投入する。
// replace=false（既定）のとき、未完走のキューが動いていれば上書きせず末尾へ派生ステップとして継ぎ足す。
function enqueueVfxSteps(steps: VfxQueueStep[], replace = false): void {
    if (steps.length === 0) return

    const canAppend = !replace && !vfxQueueCompleted && vfxQueueSteps.length > 0 && vfxQueueIndex >= 0 && vfxQueueIndex < vfxQueueSteps.length
    if (canAppend) {
        const room = Math.max(0, MAX_VFX_QUEUE_STEPS - vfxQueueSteps.length)
        const toAdd = steps.slice(0, room).map((s) => ({ ...s, derived: s.derived ?? true }))
        if (toAdd.length === 0) return

        const startIdx = vfxQueueSteps.length
        vfxQueueSteps.push(...toAdd)

        const existingBox = document.getElementById("pc-vfx-chain-tracker")
        if (!existingBox) {
            // 単発実行中だったところに派生イベントが繋がった：ここでトラッカーを展開する
            renderChainTracker()
        } else {
            const list = existingBox.querySelector(".pc-vfx-chain-list")
            if (list) {
                toAdd.forEach((s, i) => list.appendChild(buildChainItemEl(s, startIdx + i)))
            }
        }
        updateChainTrackerUI(false)
        return
    }

    stopVfxQueue(false)
    vfxQueueSteps = steps.slice(0, MAX_VFX_QUEUE_STEPS)
    vfxQueueIndex = -1
    vfxQueueCompleted = false
    if (vfxQueueSteps.length >= 2) {
        renderChainTracker()
    }
    advanceVfxQueue()
}

function playVfxQueue(steps: VfxQueueStep[]): void {
    enqueueVfxSteps(steps, true)
}

function currentVfxMode(): VfxMode {
    const raw = document.documentElement.dataset.vfx
    if (raw === "minimal" || raw === "off") return raw
    return "on"
}

function isPcVfxEnabled(): boolean {
    if (typeof window === "undefined") return false
    if (currentVfxMode() === "off") return false
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    return true
}

function ensureLayers(): { overlay: HTMLDivElement; svg: SVGSVGElement } | null {
    // #game は相手陣地・自分陣地の両方を包む最上位コンテナ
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

// 現在のフィールド上カード位置をスナップショット記録（次フレームで破壊/バウンスされた際の発生座標に使う）
function captureCardRects(allInsts: ReturnType<typeof collectFieldInstances>): Map<string, CachedCardRect> {
    const map = new Map<string, CachedCardRect>()
    for (const item of allInsts) {
        const el = cardElementById(item.inst.instanceId)
        if (!el) continue
        const pos = centerInBoard(el)
        if (!pos) continue
        const card = master(item.inst.cardId)
        map.set(item.inst.instanceId, {
            x: pos.x,
            y: pos.y,
            w: pos.rect.width,
            h: pos.rect.height,
            color: primaryColorOf(item.inst, card),
            name: card.name,
            pid: item.pid,
        })
    }
    return map
}

function clearActiveCenterCutin(overlay: HTMLDivElement): void {
    overlay.querySelector(".pc-vfx-cutin")?.remove()
    overlay.querySelector(".pc-vfx-magic-stage")?.remove()
    overlay.querySelector(".pc-vfx-burst-stage")?.remove()
    overlay.querySelector(".pc-vfx-ut-stage")?.remove()
    if (activeCutinTimer !== null) {
        window.clearTimeout(activeCutinTimer)
        activeCutinTimer = null
    }
}

// ---------------------------------------------------------------------------
// 1. 召喚・着地演出
// ---------------------------------------------------------------------------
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

function showAceSummonCutin(
    card: CardData,
    c1: Color,
    c2: Color,
    bp: number | null,
    spec: SignatureSpec,
    sideLabel: string,
    isMine: boolean,
): void {
    const layers = ensureLayers()
    if (!layers) return
    clearActiveCenterCutin(layers.overlay)

    const artUrl = cardImageUrl(card.cardId, "lg")
    const wrap = document.createElement("div")
    wrap.className = `pc-vfx-cutin ${isMine ? "mine" : "opp"}${spec.accent ? ` accent-${spec.accent}` : ""}`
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
            visual.appendChild(buildSymbolCrest(c1, card.rarity))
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
    sideBadge.textContent = sideLabel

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
    const specParts: string[] = [CARD_TYPE_LABELS[card.type], `コスト ${card.cost}`]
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

function buildSymbolCrest(color: Color, tagText: string): HTMLElement {
    const crest = document.createElement("div")
    crest.className = "pc-vfx-crest"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-crest-tag"
    tag.textContent = tagText.toUpperCase()
    crest.append(sym, tag)
    return crest
}

// ---------------------------------------------------------------------------
// 2. マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カード詠唱）
// ---------------------------------------------------------------------------
function playMagicCastVfx(
    card: CardData | null,
    cardName: string,
    timing: "main" | "flash" | "triggerCounter" | undefined,
    isMine: boolean,
    mode: VfxMode,
    fromBurst = false,
): void {
    const layers = ensureLayers()
    if (!layers) return

    const color: Color = card?.colors[0] ?? "red"
    const c2: Color = card?.colors[1] ?? color
    const hex = COLOR_HEX[color]
    const isFlash = timing === "flash" || timing === "triggerCounter"
    const isTriggerCounter = timing === "triggerCounter"

    // 幾何学魔法陣リング（minimalでも中央に一瞬展開して視認性を確保）
    const seal = document.createElement("div")
    seal.className = `pc-vfx-magic-seal ${isFlash ? "flash" : "main"}`
    seal.style.setProperty("--vfx-c1", hex)
    layers.overlay.appendChild(seal)
    window.setTimeout(() => seal.remove(), 900)

    if (mode === "minimal") return

    clearActiveCenterCutin(layers.overlay)

    const stage = document.createElement("div")
    stage.className = `pc-vfx-magic-stage ${isFlash ? "timing-flash" : "timing-main"} ${isMine ? "mine" : "opp"}`
    stage.style.setProperty("--vfx-c1", hex)
    stage.style.setProperty("--vfx-c2", COLOR_HEX[c2])

    // フラッシュ使用時は横に走る鋭い閃光スリットを追加
    if (isFlash) {
        const flashLine = document.createElement("div")
        flashLine.className = "pc-vfx-flash-beam"
        stage.appendChild(flashLine)
    }

    const plate = document.createElement("div")
    plate.className = "pc-vfx-magic-plate"

    const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
    const visual = document.createElement("div")
    visual.className = "pc-vfx-magic-visual"
    if (artUrl) {
        const frame = document.createElement("div")
        frame.className = "pc-vfx-magic-art-frame"
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            frame.remove()
            visual.appendChild(buildMagicSealCrest(color, isFlash))
        }
        frame.appendChild(img)
        visual.appendChild(frame)
    } else {
        visual.appendChild(buildMagicSealCrest(color, isFlash))
    }

    const copy = document.createElement("div")
    copy.className = "pc-vfx-magic-copy"

    const head = document.createElement("div")
    head.className = "pc-vfx-magic-meta"

    const timingImg = document.createElement("img")
    timingImg.className = "pc-vfx-timing-img"
    timingImg.src = isFlash ? "/imgs/timing/flash.png" : "/imgs/timing/main.png"
    timingImg.alt = isFlash ? "フラッシュ" : "メイン"

    const sideBadge = document.createElement("span")
    sideBadge.className = "pc-vfx-side-badge"
    sideBadge.textContent = isMine ? "あなたのマジック" : "相手のマジック"

    const kindBadge = document.createElement("span")
    kindBadge.className = "pc-vfx-magic-kind"
    kindBadge.textContent = isTriggerCounter
        ? "トリガーカウンター発動"
        : fromBurst
            ? (isFlash ? "バースト後・フラッシュ発揮" : "バースト後・メイン発揮")
            : (isFlash ? "フラッシュ発動" : "メインマジック発動")

    head.append(timingImg, sideBadge, kindBadge)

    const title = document.createElement("div")
    title.className = "pc-vfx-magic-name"
    title.textContent = cardName

    const sub = document.createElement("div")
    sub.className = "pc-vfx-magic-sub"
    const summary = extractMagicSummary(card, isTriggerCounter ? "flash" : timing)
    sub.textContent = card
        ? `コスト ${card.cost}${summary ? `  /  ${summary}` : ""}`
        : summary

    copy.append(head, title, sub)
    plate.append(visual, copy)
    stage.appendChild(plate)
    layers.overlay.appendChild(stage)

    activeCutinTimer = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer = null
    }, 1350)
}

function buildMagicSealCrest(color: Color, isFlash: boolean): HTMLElement {
    const box = document.createElement("div")
    box.className = `pc-vfx-magic-crest ${isFlash ? "flash" : "main"}`
    const outer = document.createElement("div")
    outer.className = "pc-vfx-magic-crest-diamond"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    box.append(outer, sym)
    return box
}

function extractMagicSummary(card: CardData | null, timing: "main" | "flash" | undefined): string {
    if (!card?.effect) return ""
    const text = card.effect
    const marker = timing === "flash" ? "フラッシュ：" : timing === "main" ? "メイン：" : ""
    const idx = marker ? text.indexOf(marker) : -1
    const body = (idx >= 0 ? text.slice(idx + marker.length) : text).replace(/\s+/g, " ").trim()
    return body.length > 46 ? `${body.slice(0, 46)}…` : body
}

// ---------------------------------------------------------------------------
// 3. バースト発動演出（裏向きカードの周囲に属性色の波動が広がる → 裏返る → カード画像と名前を表示）
// ---------------------------------------------------------------------------
function playBurstActivationVfx(
    card: CardData | null,
    cardName: string,
    isMine: boolean,
    mode: VfxMode,
    overrideColor?: Color,
): void {
    const layers = ensureLayers()
    if (!layers) return

    const color: Color = overrideColor ?? card?.colors[0] ?? "red"
    const theme = BURST_COLOR_THEME[color]

    // 1. バースト枠からの属性カラー波紋＆枠フラッシュ
    const burstZone = document.getElementById(isMine ? "my-burst" : "opp-burst")
    if (burstZone) {
        burstZone.style.setProperty("--vfx-b-main", theme.main)
        burstZone.style.setProperty("--vfx-b-bright", theme.bright)
        burstZone.classList.remove("vfx-burst-erupt")
        void burstZone.offsetWidth
        burstZone.classList.add("vfx-burst-erupt")
        window.setTimeout(() => burstZone.classList.remove("vfx-burst-erupt"), 850)

        const pos = centerInBoard(burstZone)
        if (pos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring burst-open"
            ring.style.left = `${pos.x}px`
            ring.style.top = `${pos.y}px`
            ring.style.setProperty("--vfx-b-main", theme.main)
            ring.style.setProperty("--vfx-b-bright", theme.bright)
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 880)
        }
    }

    if (mode === "minimal") return

    // 2. カード単体フォーカスのバースト反転演出（光柱や全幅帯は使わず、カード周囲の属性波動→反転→カード＆名前表示）
    clearActiveCenterCutin(layers.overlay)

    const stage = document.createElement("div")
    stage.className = `pc-vfx-burst-stage color-${color} ${isMine ? "mine" : "opp"}`
    stage.style.setProperty("--vfx-b-main", theme.main)
    stage.style.setProperty("--vfx-b-bright", theme.bright)
    stage.style.setProperty("--vfx-b-deep", theme.deep)
    stage.style.setProperty("--vfx-b-mid", theme.mid)
    stage.style.setProperty("--vfx-b-stripe", theme.stripe)

    const center = document.createElement("div")
    center.className = "pc-vfx-burst-center"

    // カード周囲に広がる属性色の演出レイヤー（裏向きカードの外縁から幾重にも広がる波動＋反転時の弾け）
    const cardWrap = document.createElement("div")
    cardWrap.className = "pc-vfx-burst-card-wrap"

    const aura1 = document.createElement("div")
    aura1.className = "pc-vfx-burst-aura wave-1"
    const aura2 = document.createElement("div")
    aura2.className = "pc-vfx-burst-aura wave-2"
    const aura3 = document.createElement("div")
    aura3.className = "pc-vfx-burst-aura wave-3"
    const corona = document.createElement("div")
    corona.className = "pc-vfx-burst-corona"
    const popRing = document.createElement("div")
    popRing.className = "pc-vfx-burst-flip-pop"

    // 小さく現れて回転しながら広がる、属性色の複雑なデジタル格子円盤（広がり切ったところでカードが裏返る）
    const gridDisc = document.createElement("div")
    gridDisc.className = "pc-vfx-burst-grid"
    const outerImg = document.createElement("img")
    outerImg.className = "pc-vfx-burst-grid-img outer"
    outerImg.alt = ""
    outerImg.src = getBurstGridTexture(color, "outer")
    const innerImg = document.createElement("img")
    innerImg.className = "pc-vfx-burst-grid-img inner"
    innerImg.alt = ""
    innerImg.src = getBurstGridTexture(color, "inner")
    gridDisc.append(outerImg, innerImg)

    cardWrap.append(gridDisc, aura1, aura2, aura3, corona, popRing, buildBurstFlipCard(card, cardName, color))

    // 反転後にカード下へすっきり出るカード名プレート
    const caption = document.createElement("div")
    caption.className = "pc-vfx-burst-caption"

    const meta = document.createElement("div")
    meta.className = "pc-vfx-burst-meta"

    const icon = document.createElement("img")
    icon.className = "pc-vfx-timing-img"
    icon.src = "/imgs/timing/burst.png"
    icon.alt = "バースト"

    const tag = document.createElement("span")
    tag.className = "pc-vfx-burst-tag"
    tag.textContent = isMine ? "バースト発動" : "相手バースト発動"

    meta.append(icon, tag)

    const cond = extractBurstCondition(card)
    if (cond) {
        const condEl = document.createElement("span")
        condEl.className = "pc-vfx-burst-cond"
        condEl.textContent = cond
        meta.appendChild(condEl)
    }

    const title = document.createElement("div")
    title.className = "pc-vfx-burst-name"
    title.textContent = cardName

    const sub = document.createElement("div")
    sub.className = "pc-vfx-burst-sub"
    sub.textContent = card ? `${CARD_TYPE_LABELS[card.type]}  /  コスト ${card.cost}` : "伏せカード開放"

    caption.append(meta, title, sub)
    center.append(cardWrap, caption)
    stage.appendChild(center)
    layers.overlay.appendChild(stage)

    activeCutinTimer = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer = null
    }, 2250)
}

// バースト用の高密度デジタル格子円盤を Canvas でプロシージャル生成して色別キャッシュする
const burstGridTextureCache = new Map<string, string>()

function seededRng(seed: number): () => number {
    let s = seed >>> 0
    return () => {
        s = (s + 0x6D2B79F5) >>> 0
        let t = Math.imul(s ^ (s >>> 15), 1 | s)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function getBurstGridTexture(color: Color, layer: "outer" | "inner"): string {
    const key = `${color}:${layer}`
    const cached = burstGridTextureCache.get(key)
    if (cached) return cached

    const theme = BURST_COLOR_THEME[color]
    const size = layer === "outer" ? 512 : 340
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    if (!ctx) return ""

    const rng = seededRng(layer === "outer" ? 0x5B2A91F3 : 0x9C4E12B7)
    const gridN = layer === "outer" ? 40 : 28
    const cell = size / gridN
    const mid = (gridN - 1) / 2
    const baseR = gridN * (layer === "outer" ? 0.452 : 0.435)

    // 1. 不揃いな階段状の円形ビットマップマスクを構築（外縁が細かな矩形の段差でギザギザになる）
    const mask: boolean[][] = Array.from({ length: gridN }, () => Array<boolean>(gridN).fill(false))
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            const dx = gx - mid
            const dy = gy - mid
            const dist = Math.hypot(dx, dy)
            const ang = Math.atan2(dy, dx)
            // 角度ごとの多周波うねり＋セル単位の揺らぎで非対称なピクセル円輪郭を作る
            const wave =
                Math.sin(ang * 7 + 0.4) * 0.95 +
                Math.cos(ang * 13 - 1.1) * 0.65 +
                Math.sin(ang * 19 + 2.3) * 0.45 +
                (rng() - 0.5) * 1.15
            if (dist <= baseR + wave) {
                mask[gy]![gx] = true
            }
        }
    }

    // 階段状シルエットのクリッピングパスを作成
    ctx.save()
    ctx.beginPath()
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            if (mask[gy]![gx]) {
                ctx.rect(gx * cell, gy * cell, cell + 0.35, cell + 0.35)
            }
        }
    }
    ctx.clip()

    // 2. 下地の暗色グラデーション（中央がやや明るく、中周に暗めのリング帯、外周にかけて再び濃密）
    if (layer === "outer") {
        const bg = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.5)
        bg.addColorStop(0, theme.mid)
        bg.addColorStop(0.36, theme.deep)
        bg.addColorStop(0.54, "#080507")
        bg.addColorStop(0.76, theme.mid)
        bg.addColorStop(1, theme.deep)
        ctx.globalAlpha = 0.88
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, size, size)
    }

    // 以降は加算合成で重なる格子線・ドット・交点が自然に発光するように描く
    ctx.globalCompositeOperation = "lighter"

    // 3. ランダムな矩形ブロックの微光パネル＆高密度マイクロドット・マトリクス（参考画像の細かな点描感）
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            if (!mask[gy]![gx]) continue
            const distRatio = Math.hypot(gx - mid, gy - mid) / baseR
            const x0 = gx * cell
            const y0 = gy * cell

            // わずかに光るデータブロック面（外周ほど密度高め）
            const blockChance = distRatio > 0.62 ? 0.34 : distRatio > 0.42 ? 0.14 : 0.2
            if (rng() < blockChance) {
                ctx.fillStyle = rng() < 0.25 ? theme.bright : theme.main
                ctx.globalAlpha = (layer === "outer" ? 0.08 : 0.05) + rng() * 0.14
                ctx.fillRect(x0 + 1, y0 + 1, cell - 2, cell - 2)
            }

            // マス内部の3×3 / 4×4マイクロドット点描
            const dotChance = layer === "outer" ? (distRatio > 0.55 ? 0.56 : 0.34) : 0.26
            if (rng() < dotChance) {
                const sub = rng() < 0.55 ? 4 : 3
                const step = cell / sub
                ctx.fillStyle = rng() < 0.22 ? theme.bright : theme.main
                ctx.globalAlpha = 0.18 + rng() * 0.36
                for (let sy = 0; sy < sub; sy++) {
                    for (let sx = 0; sx < sub; sx++) {
                        if (rng() < 0.72) {
                            ctx.fillRect(x0 + sx * step + 1.2, y0 + sy * step + 1.2, 1.35, 1.35)
                        }
                    }
                }
            }
        }
    }

    // 4. 規則的なコア格子線（中央～全体に走るメイン格子）
    for (let i = 1; i < gridN; i++) {
        const pos = i * cell
        const norm = Math.abs(i - mid) / baseR
        const isMajor = i % 2 === 0
        ctx.strokeStyle = isMajor ? theme.main : theme.bright
        ctx.lineWidth = isMajor ? 1.35 : 0.7
        ctx.globalAlpha = layer === "outer"
            ? (norm < 0.42 ? 0.58 : norm < 0.6 ? 0.3 : 0.46)
            : 0.28

        ctx.beginPath()
        ctx.moveTo(0, pos)
        ctx.lineTo(size, pos)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(pos, 0)
        ctx.lineTo(pos, size)
        ctx.stroke()
    }

    // 5. 不規則な多層直交ライン（密集した配線束・部分的な細線・強弱のついた水平/垂直コード）
    const lineCount = layer === "outer" ? 130 : 54
    for (let k = 0; k < lineCount; k++) {
        const horizontal = k % 2 === 0
        // 外周寄り・ランダム位置に配線を密集させる
        const t = rng()
        const pos = t * size
        const spanStart = rng() < 0.45 ? 0 : rng() * size * 0.45
        const spanEnd = rng() < 0.45 ? size : size - rng() * size * 0.45
        if (spanEnd - spanStart < size * 0.18) continue

        const isHot = rng() < 0.18
        ctx.strokeStyle = isHot ? theme.bright : theme.main
        ctx.lineWidth = isHot ? 1.6 : 0.65 + rng() * 0.95
        ctx.globalAlpha = (isHot ? 0.48 : 0.16) + rng() * 0.34

        ctx.beginPath()
        if (horizontal) {
            ctx.moveTo(spanStart, pos)
            ctx.lineTo(spanEnd, pos)
        } else {
            ctx.moveTo(pos, spanStart)
            ctx.lineTo(pos, spanEnd)
        }
        ctx.stroke()

        // 25%の確率で数px隣に細い平行ラインを重ねて回路バス感を出す
        if (rng() < 0.28) {
            const offset = (rng() < 0.5 ? 2.5 : 4.2) * (rng() < 0.5 ? 1 : -1)
            ctx.lineWidth = 0.65
            ctx.globalAlpha *= 0.65
            ctx.beginPath()
            if (horizontal) {
                ctx.moveTo(spanStart, pos + offset)
                ctx.lineTo(spanEnd, pos + offset)
            } else {
                ctx.moveTo(pos + offset, spanStart)
                ctx.lineTo(pos + offset, spanEnd)
            }
            ctx.stroke()
        }
    }

    // 6. 中央～外周の明るい格子交点スパーク（白熱した交差ハイライト）
    const sparkCount = layer === "outer" ? 110 : 36
    for (let s = 0; s < sparkCount; s++) {
        const gx = Math.floor(rng() * (gridN - 2)) + 1
        const gy = Math.floor(rng() * (gridN - 2)) + 1
        if (!mask[gy]![gx]) continue
        const px = gx * cell
        const py = gy * cell
        const arm = 3 + rng() * 6
        ctx.strokeStyle = rng() < 0.35 ? "#FFFFFF" : theme.bright
        ctx.lineWidth = 1.1
        ctx.globalAlpha = 0.32 + rng() * 0.42
        ctx.beginPath()
        ctx.moveTo(px - arm, py)
        ctx.lineTo(px + arm, py)
        ctx.moveTo(px, py - arm)
        ctx.lineTo(px, py + arm)
        ctx.stroke()
    }

    // 7. 中央の暗い八角リング調の奥行きコントラスト（参考画像の中心周囲のリング構造）
    if (layer === "outer") {
        ctx.globalCompositeOperation = "source-over"
        const ringGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.16, size / 2, size / 2, size * 0.34)
        ringGrad.addColorStop(0, "rgba(0,0,0,0)")
        ringGrad.addColorStop(0.55, "rgba(0,0,0,0.34)")
        ringGrad.addColorStop(1, "rgba(0,0,0,0)")
        ctx.fillStyle = ringGrad
        ctx.fillRect(0, 0, size, size)
    }

    ctx.restore()

    // 8. 階段状シルエットの露出外縁を鮮やかに縁取り発光させる
    if (layer === "outer") {
        ctx.save()
        ctx.globalCompositeOperation = "lighter"
        ctx.strokeStyle = theme.bright
        ctx.lineWidth = 1.8
        ctx.shadowColor = theme.main
        ctx.shadowBlur = 10
        ctx.globalAlpha = 0.92
        ctx.beginPath()
        for (let gy = 0; gy < gridN; gy++) {
            for (let gx = 0; gx < gridN; gx++) {
                if (!mask[gy]![gx]) continue
                const x0 = gx * cell
                const y0 = gy * cell
                const x1 = x0 + cell
                const y1 = y0 + cell
                if (gy === 0 || !mask[gy - 1]![gx]) {
                    ctx.moveTo(x0, y0)
                    ctx.lineTo(x1, y0)
                }
                if (gy === gridN - 1 || !mask[gy + 1]![gx]) {
                    ctx.moveTo(x0, y1)
                    ctx.lineTo(x1, y1)
                }
                if (gx === 0 || !mask[gy]![gx - 1]) {
                    ctx.moveTo(x0, y0)
                    ctx.lineTo(x0, y1)
                }
                if (gx === gridN - 1 || !mask[gy]![gx + 1]) {
                    ctx.moveTo(x1, y0)
                    ctx.lineTo(x1, y1)
                }
            }
        }
        ctx.stroke()
        ctx.restore()
    }

    const url = canvas.toDataURL("image/png")
    burstGridTextureCache.set(key, url)
    return url
}

// 裏面（/imgs/card-back.jpg）から表面（カード画像 or 属性クレスト面）へ高速3D回転して開くカード要素
function buildBurstFlipCard(card: CardData | null, cardName: string, color: Color): HTMLElement {
    const scene = document.createElement("div")
    scene.className = "pc-vfx-burst-flip-scene"

    const inner = document.createElement("div")
    inner.className = "pc-vfx-burst-flip-card"

    // 裏面（セット状態のバトスピカード裏）
    const back = document.createElement("div")
    back.className = "pc-vfx-burst-face back"
    const backImg = document.createElement("img")
    backImg.src = "/imgs/card-back.jpg"
    backImg.alt = ""
    back.appendChild(backImg)

    // 表面（アート解放時は実カード絵、未解放時は属性シンボル紋章カード）
    const front = document.createElement("div")
    front.className = "pc-vfx-burst-face front"
    const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
    if (artUrl) {
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            img.remove()
            front.appendChild(buildBurstCrestFace(color, cardName))
        }
        front.appendChild(img)
    } else {
        front.appendChild(buildBurstCrestFace(color, cardName))
    }

    inner.append(back, front)
    scene.appendChild(inner)
    return scene
}

function buildBurstCrestFace(color: Color, cardName: string): HTMLElement {
    const crest = document.createElement("div")
    crest.className = "pc-vfx-burst-crest"
    const topTag = document.createElement("span")
    topTag.className = "pc-vfx-burst-crest-tag"
    topTag.textContent = "BURST"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    const label = document.createElement("span")
    label.className = "pc-vfx-burst-crest-name"
    label.textContent = cardName
    crest.append(topTag, sym, label)
    return crest
}

function extractBurstCondition(card: CardData | null): string {
    if (!card?.effect) return ""
    const m = card.effect.match(/【バースト[：:]([^】]+)】/)
    return m ? m[1]!.trim() : ""
}

// ---------------------------------------------------------------------------
// 3.5 アルティメットトリガー（Uトリガー）専用演出（ロックオン → デッキトップ3D反転＆コスト比較 → ヒット／ガード判定）
// ---------------------------------------------------------------------------
interface UTriggerPlacedItem {
    cardId: string
    cost: number
    hit: "hit" | "miss" | "guard"
}

function playUltimateTriggerVfx(
    ultimateName: string,
    ultimateCost: number,
    placed: readonly UTriggerPlacedItem[],
    actorIsMine: boolean,
    mode: VfxMode,
    guarded = false,
): void {
    const layers = ensureLayers()
    if (!layers) return

    // 1. 相手デッキ枠へロックオン衝撃リング（防御側デッキからめくる表現）
    const defDeck = document.getElementById(actorIsMine ? "mat-deck-opp" : "mat-deck-self")
    if (defDeck) {
        defDeck.classList.remove("vfx-deck-mill")
        void defDeck.offsetWidth
        defDeck.classList.add("vfx-deck-mill")
        window.setTimeout(() => defDeck.classList.remove("vfx-deck-mill"), 640)
        const dPos = centerInBoard(defDeck)
        if (dPos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring ut-lock"
            ring.style.left = `${dPos.x}px`
            ring.style.top = `${dPos.y}px`
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 820)
        }
    }

    if (mode === "minimal") return

    clearActiveCenterCutin(layers.overlay)

    const hitCount = placed.filter((p) => p.hit === "hit").length
    const hasGuard = guarded || placed.some((p) => p.hit === "guard")
    const overall: "hit" | "guard" | "miss" = hasGuard ? "guard" : hitCount > 0 ? "hit" : "miss"

    const stage = document.createElement("div")
    stage.className = `pc-vfx-ut-stage outcome-${overall}${placed.length >= 2 ? " multi" : ""}`

    // 上部ヘッダー（アルティメット名＋判定コスト）
    const head = document.createElement("div")
    head.className = "pc-vfx-ut-head"

    const badge = document.createElement("span")
    badge.className = "pc-vfx-ut-badge"
    badge.textContent = "アルティメットトリガー"

    const uName = document.createElement("span")
    uName.className = "pc-vfx-ut-uname"
    uName.textContent = ultimateName

    const uCost = document.createElement("span")
    uCost.className = "pc-vfx-ut-ucost"
    uCost.textContent = `判定コスト ${ultimateCost}`

    head.append(badge, uName, uCost)

    // 中央：めくられるデッキトップカード群（裏→表 3D反転＋ロックオン照準＋コスト比較）
    const cardsRow = document.createElement("div")
    cardsRow.className = "pc-vfx-ut-cards"

    placed.forEach((item, idx) => {
        const card = findSampleCard([item.cardId])
        const color: Color = card?.colors[0] ?? "red"
        const itemOutcome: "hit" | "guard" | "miss" = guarded ? "guard" : item.hit

        const slot = document.createElement("div")
        slot.className = `pc-vfx-ut-slot slot-${itemOutcome}`
        slot.style.setProperty("--ut-delay", `${idx * 120}ms`)

        // ロックオン照準枠（反転直前に締まる）
        const reticle = document.createElement("div")
        reticle.className = "pc-vfx-ut-reticle"

        // 裏→表3D反転カード
        const flipWrap = document.createElement("div")
        flipWrap.className = "pc-vfx-ut-card-wrap"

        const back = document.createElement("div")
        back.className = "pc-vfx-ut-face back"
        const backImg = document.createElement("img")
        backImg.src = "/imgs/card-back.jpg"
        backImg.alt = ""
        back.appendChild(backImg)

        const front = document.createElement("div")
        front.className = "pc-vfx-ut-face front"
        const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
        if (artUrl) {
            const img = document.createElement("img")
            img.src = artUrl
            img.alt = ""
            img.onerror = () => {
                img.remove()
                front.appendChild(buildUtFallbackFace(color, card?.name ?? item.cardId, item.cost))
            }
            front.appendChild(img)
        } else {
            front.appendChild(buildUtFallbackFace(color, card?.name ?? item.cardId, item.cost))
        }

        flipWrap.append(back, front)

        // コスト比較バー
        const compare = document.createElement("div")
        compare.className = `pc-vfx-ut-compare outcome-${itemOutcome}`
        compare.textContent =
            itemOutcome === "hit"
                ? `コスト ${item.cost} ＜ ${ultimateCost}`
                : itemOutcome === "guard"
                    ? `コスト ${item.cost} ガード`
                    : `コスト ${item.cost} ≧ ${ultimateCost}`

        slot.append(reticle, flipWrap, compare)
        cardsRow.appendChild(slot)
    })

    // 下部：最終判定スタンプ（ヒット！ / ガード！ / ヒットしない）＋衝撃閃光
    const verdict = document.createElement("div")
    verdict.className = `pc-vfx-ut-verdict outcome-${overall}`

    const verdictFlash = document.createElement("div")
    verdictFlash.className = "pc-vfx-ut-verdict-flash"

    const verdictMain = document.createElement("div")
    verdictMain.className = "pc-vfx-ut-verdict-main"
    verdictMain.textContent =
        overall === "hit"
            ? (hitCount >= 2 ? `ヒット！ ×${hitCount}` : "ヒット！")
            : overall === "guard"
                ? "ガード！"
                : "ヒットしない"

    const verdictSub = document.createElement("div")
    verdictSub.className = "pc-vfx-ut-verdict-sub"
    verdictSub.textContent =
        overall === "hit"
            ? "クリティカルヒット効果発揮"
            : guarded
                ? "トリガーカウンターによりガード"
                : overall === "guard"
                    ? "アルティメットトリガーをガード"
                    : "コスト条件を満たさず不発"

    verdict.append(verdictFlash, verdictMain, verdictSub)

    stage.append(head, cardsRow, verdict)
    layers.overlay.appendChild(stage)

    activeCutinTimer = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer = null
    }, 2480)
}

function buildUtFallbackFace(color: Color, cardName: string, cost: number): HTMLElement {
    const box = document.createElement("div")
    box.className = "pc-vfx-ut-fallback"
    box.style.setProperty("--vfx-color", COLOR_HEX[color])

    const costChip = document.createElement("span")
    costChip.className = "pc-vfx-ut-fallback-cost"
    costChip.textContent = `コスト ${cost}`

    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"

    const name = document.createElement("span")
    name.className = "pc-vfx-ut-fallback-name"
    name.textContent = cardName

    box.append(costChip, sym, name)
    return box
}

// ---------------------------------------------------------------------------
// 4. キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒 等）
// ---------------------------------------------------------------------------
function detectKeywordFromText(text: string): Keyword | null {
    if (!text.includes("【")) return null
    for (const { kw, label } of KEYWORD_LABEL_LOOKUP) {
        if (text.includes(`【${label}】`) || text.includes(`【${label}：`) || text.includes(`【${label}:`)) {
            return kw
        }
    }
    return null
}

// 常在効果キーワードは発動演出を出さない
const PASSIVE_KEYWORDS = new Set<Keyword>(["armor", "heavyArmor", "meisai"])

function playKeywordVfx(
    kw: Keyword,
    sourceName: string,
    actorIsMine: boolean,
    mode: VfxMode,
    sourceInstanceId?: string,
    explicitHeading?: string,
    originInstanceId?: string,
): void {
    if (PASSIVE_KEYWORDS.has(kw)) return
    const layers = ensureLayers()
    if (!layers) return

    const spec = KEYWORD_VFX_MAP[kw]
    const cardEl = sourceInstanceId ? cardElementById(sourceInstanceId) : null
    const cardPos = cardEl ? centerInBoard(cardEl) : null

    // 1. 発動元カードのハイライト＆専用モーション
    if (cardEl) {
        const cls = `vfx-kw-card-${spec.style}`
        cardEl.classList.remove(cls)
        void cardEl.offsetWidth
        cardEl.classList.add(cls)
        cardEl.style.setProperty("--vfx-kw-color", spec.color)
        window.setTimeout(() => cardEl.classList.remove(cls), 820)
    }

    // 2. キーワード種別ごとの盤面専用エフェクト
    switch (spec.style) {
        case "clash": {
            // 【激突】：相手スピリット欄へ強制ロックの紅枠フラッシュ＋交差衝撃波
            const oppZone = document.getElementById(actorIsMine ? "opp-spirits" : "my-spirits")
            if (oppZone) {
                oppZone.classList.remove("vfx-zone-clash")
                void oppZone.offsetWidth
                oppZone.classList.add("vfx-zone-clash")
                window.setTimeout(() => oppZone.classList.remove("vfx-zone-clash"), 850)
                const zPos = centerInBoard(oppZone)
                if (zPos) {
                    const mark = document.createElement("div")
                    mark.className = "pc-vfx-kw-clash-lock"
                    mark.style.left = `${zPos.x}px`
                    mark.style.top = `${zPos.y}px`
                    layers.overlay.appendChild(mark)
                    window.setTimeout(() => mark.remove(), 920)
                }
            }
            break
        }
        case "ambush": {
            // 【神速】【烈神速】：手札から盤面へ一気に割り込んで突然着地する急襲演出
            const handEl = actorIsMine
                ? document.getElementById("hand")
                : (document.querySelector("#opponent-area .opp-hand-area") ?? document.getElementById("opp-info"))
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const origin = handEl ? centerInBoard(handEl) : (dest ? { x: dest.x, y: actorIsMine ? window.innerHeight - 40 : 40 } : null)

            if (origin && dest) {
                // 手札→着地点への鋭い疾風軌跡（SVG）
                drawSokuZipTrail(layers.svg, origin.x, origin.y, dest.x, dest.y, spec.color)

                // 手札から飛び出す残像カード3枚（時間差で一気に盤面へ割り込む）
                for (let i = 0; i < 3; i++) {
                    const phantom = document.createElement("div")
                    phantom.className = `pc-vfx-soku-phantom trail-${i}`
                    phantom.style.setProperty("--vfx-kw-color", spec.color)
                    phantom.style.setProperty("--sx", `${origin.x}px`)
                    phantom.style.setProperty("--sy", `${origin.y}px`)
                    phantom.style.setProperty("--ex", `${dest.x}px`)
                    phantom.style.setProperty("--ey", `${dest.y}px`)
                    layers.overlay.appendChild(phantom)
                    window.setTimeout(() => phantom.remove(), 580)
                }

                // 着地瞬間の割り込み衝撃（十字閃光＋衝撃ダイヤ＋水平風切り線）
                const impact = document.createElement("div")
                impact.className = "pc-vfx-soku-impact"
                impact.style.left = `${dest.x}px`
                impact.style.top = `${dest.y}px`
                impact.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(impact)
                window.setTimeout(() => impact.remove(), 760)
            }
            break
        }
        case "batto": {
            // 【抜刀】：実物の刀は描かず、鯉口の閃光→一直線に伸びる白刃の光条→刃先の煌めきをエフェクトのみで表現
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const target = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const cx = target ? target.x : window.innerWidth * 0.5
            const cy = target ? target.y : window.innerHeight * 0.52

            const stage = buildBattoDrawEffect(cx, cy)
            layers.overlay.appendChild(stage)
            window.setTimeout(() => stage.remove(), 980)
            break
        }
        case "speed": {
            // 【分身】【響走】【Fチェンジ】：高速スピードスラッシュ線
            const slash = document.createElement("div")
            slash.className = "pc-vfx-kw-speed-lines"
            slash.style.setProperty("--vfx-kw-color", spec.color)
            if (cardPos) slash.style.top = `${cardPos.y}px`
            layers.overlay.appendChild(slash)
            window.setTimeout(() => slash.remove(), 680)
            break
        }
        case "gale": {
            // 【暴風】：相手スピリット欄を翠の渦巻き疾風が吹き抜け、スピリットを煽って疲労させる演出
            const targetZone = document.getElementById(actorIsMine ? "opp-spirits" : "my-spirits")
            const zPos = targetZone ? centerInBoard(targetZone) : null
            if (zPos) {
                drawBofuVortexSvg(layers.svg, zPos.x, zPos.y, Math.max(420, zPos.rect.width * 0.92))
            }
            if (targetZone) {
                const cards = targetZone.querySelectorAll<HTMLElement>(".card")
                cards.forEach((el, idx) => {
                    el.classList.remove("vfx-bofu-blown")
                    void el.offsetWidth
                    el.style.animationDelay = `${idx * 55}ms`
                    el.classList.add("vfx-bofu-blown")
                    window.setTimeout(() => {
                        el.classList.remove("vfx-bofu-blown")
                        el.style.animationDelay = ""
                    }, 760)
                })
            }
            break
        }
        case "curse": {
            // 【呪撃】【呪滅撃】【操霊】：紫黒の十字呪印スラッシュ
            const cx = cardPos ? cardPos.x : window.innerWidth / 2
            const cy = cardPos ? cardPos.y : window.innerHeight * 0.43
            const curse = document.createElement("div")
            curse.className = "pc-vfx-kw-curse"
            curse.style.left = `${cx}px`
            curse.style.top = `${cy}px`
            layers.overlay.appendChild(curse)
            window.setTimeout(() => curse.remove(), 820)
            break
        }
        case "crush": {
            // 【粉砕】【大粉砕】【水流】：相手デッキに蒼い粉砕ショック枠
            const oppDeck = document.getElementById(actorIsMine ? "mat-deck-opp" : "mat-deck-self")
            if (oppDeck) {
                oppDeck.classList.remove("vfx-deck-mill")
                void oppDeck.offsetWidth
                oppDeck.classList.add("vfx-deck-mill")
                window.setTimeout(() => oppDeck.classList.remove("vfx-deck-mill"), 700)
                const dPos = centerInBoard(oppDeck)
                if (dPos) {
                    const shatter = document.createElement("div")
                    shatter.className = "pc-vfx-kw-crush"
                    shatter.style.left = `${dPos.x}px`
                    shatter.style.top = `${dPos.y}px`
                    layers.overlay.appendChild(shatter)
                    window.setTimeout(() => shatter.remove(), 780)
                }
            }
            break
        }
        case "awaken": {
            // 【覚醒】【超覚醒】【Re覚醒】【強化】：リザーブ＆盤面から光のコア粒が飛来・収束 → 紅金の覚醒バースト
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const reserveEl = document.getElementById(actorIsMine ? "mat-reserve-self" : "mat-reserve-opp")
            const resPos = reserveEl ? centerInBoard(reserveEl) : null

            if (dest) {
                const sources: Array<{ x: number; y: number }> = []
                if (resPos) {
                    sources.push(
                        { x: resPos.x - 16, y: resPos.y - 6 },
                        { x: resPos.x + 12, y: resPos.y + 8 },
                        { x: resPos.x - 4, y: resPos.y + 14 },
                        { x: resPos.x + 18, y: resPos.y - 10 },
                    )
                }
                // 周囲のフィールドからもコア粒を集結させる
                sources.push(
                    { x: dest.x - 155, y: dest.y + 34 },
                    { x: dest.x + 150, y: dest.y + 28 },
                    { x: dest.x + 115, y: dest.y - 46 },
                )

                if (resPos) {
                    drawCurvedReturnArc(layers.svg, resPos.x, resPos.y, dest.x, dest.y, "#F0C96A", "deck")
                }

                sources.forEach((src, i) => {
                    const orb = document.createElement("div")
                    orb.className = "pc-vfx-awaken-orb"
                    orb.style.setProperty("--sx", `${src.x}px`)
                    orb.style.setProperty("--sy", `${src.y}px`)
                    orb.style.setProperty("--ex", `${dest.x}px`)
                    orb.style.setProperty("--ey", `${dest.y}px`)
                    orb.style.animationDelay = `${i * 34}ms`
                    layers.overlay.appendChild(orb)
                    window.setTimeout(() => orb.remove(), 760)
                })

                // コア集結の瞬間に立ち上る紅金の収束柱＋衝撃リング
                const pillar = document.createElement("div")
                pillar.className = "pc-vfx-kw-awaken"
                pillar.style.left = `${dest.x}px`
                pillar.style.top = `${dest.y}px`
                pillar.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(pillar)
                window.setTimeout(() => pillar.remove(), 980)

                const burst = document.createElement("div")
                burst.className = "pc-vfx-awaken-burst"
                burst.style.left = `${dest.x}px`
                burst.style.top = `${dest.y}px`
                burst.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(burst)
                window.setTimeout(() => burst.remove(), 960)
            }
            break
        }
        case "holy": {
            // 【聖命】：発動元→自分のライフポッドへの金色回復軌跡＋光輪＋「+1 ライフ回復」浮上
            const myLife = document.getElementById(actorIsMine ? "mat-life-self" : "mat-life-opp")
            const lPos = myLife ? centerInBoard(myLife) : null
            const srcPos = cardPos ?? (() => {
                const area = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                return area ? centerInBoard(area) : null
            })()
            if (myLife) {
                myLife.classList.remove("vfx-life-heal")
                void myLife.offsetWidth
                myLife.classList.add("vfx-life-heal")
                window.setTimeout(() => myLife.classList.remove("vfx-life-heal"), 820)
            }
            if (srcPos && lPos) {
                drawCurvedReturnArc(layers.svg, srcPos.x, srcPos.y, lPos.x, lPos.y, "#F0CB5A", "deck")
            }
            if (lPos) {
                const halo = document.createElement("div")
                halo.className = "pc-vfx-kw-holy"
                halo.style.left = `${lPos.x}px`
                halo.style.top = `${lPos.y}px`
                layers.overlay.appendChild(halo)
                window.setTimeout(() => halo.remove(), 920)

                const pop = document.createElement("div")
                pop.className = "pc-vfx-life-heal-pop"
                pop.style.left = `${lPos.x}px`
                pop.style.top = `${lPos.y}px`
                pop.textContent = "+1 聖命"
                layers.overlay.appendChild(pop)
                window.setTimeout(() => pop.remove(), 1100)
            }
            break
        }
        case "assault": {
            // 【強襲】：コストで疲労させたネクサスから、回復したスピリットへ紅金のエネルギービーム＆光粒が移る演出
            const spiritZone = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const nexusZone = document.getElementById(actorIsMine ? "my-nexuses" : "opp-nexuses")
            const dest = cardPos ?? (spiritZone ? centerInBoard(spiritZone) : null)
            const nexusEl =
                (originInstanceId ? cardElementById(originInstanceId) : null) ??
                nexusZone?.querySelector<HTMLElement>(".card.rested") ??
                nexusZone?.querySelector<HTMLElement>(".card") ??
                nexusZone
            const origin = nexusEl ? centerInBoard(nexusEl) : null

            if (origin && dest) {
                // 1. ネクサス側のエネルギー放出リング
                const srcPulse = document.createElement("div")
                srcPulse.className = "pc-vfx-kyoshu-source"
                srcPulse.style.left = `${origin.x}px`
                srcPulse.style.top = `${origin.y}px`
                layers.overlay.appendChild(srcPulse)
                window.setTimeout(() => srcPulse.remove(), 680)

                // 2. ネクサス → スピリットへの2重エネルギービーム（紅炎オーラ＋白金コア）
                drawKyoshuEnergyBeam(layers.svg, origin.x, origin.y, dest.x, dest.y)

                // 3. ビームに沿って駆け上がる高輝度エネルギー光球4粒
                for (let i = 0; i < 4; i++) {
                    const orb = document.createElement("div")
                    orb.className = "pc-vfx-kyoshu-orb"
                    orb.style.setProperty("--sx", `${origin.x}px`)
                    orb.style.setProperty("--sy", `${origin.y}px`)
                    orb.style.setProperty("--ex", `${dest.x}px`)
                    orb.style.setProperty("--ey", `${dest.y}px`)
                    orb.style.animationDelay = `${i * 55}ms`
                    layers.overlay.appendChild(orb)
                    window.setTimeout(() => orb.remove(), 680 + i * 55)
                }
            }

            // 4. スピリット着弾＆回復バースト＋二重回復リング
            if (dest) {
                const burst = document.createElement("div")
                burst.className = "pc-vfx-kyoshu-burst"
                burst.style.left = `${dest.x}px`
                burst.style.top = `${dest.y}px`
                layers.overlay.appendChild(burst)
                window.setTimeout(() => burst.remove(), 920)

                const ring = document.createElement("div")
                ring.className = "pc-vfx-kw-assault"
                ring.style.left = `${dest.x}px`
                ring.style.top = `${dest.y}px`
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 860)
            }
            break
        }
        case "shield": {
            // 【装甲】【重装甲】【氷壁】【迷彩】：白銀の六角防壁プレート
            const target = cardPos ?? (() => {
                const area = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                return area ? centerInBoard(area) : null
            })()
            if (target) {
                const shield = document.createElement("div")
                shield.className = "pc-vfx-kw-shield"
                shield.style.left = `${target.x}px`
                shield.style.top = `${target.y}px`
                shield.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(shield)
                window.setTimeout(() => shield.remove(), 820)
            }
            break
        }
        case "soul": {
            if (kw === "fushi") {
                // 【不死】：自分のトラッシュから紫の霊火＆カード残像が這い上がって蘇生する演出
                const trashEl = document.getElementById(actorIsMine ? "mat-trash-self" : "mat-trash-opp")
                const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                const tPos = trashEl ? centerInBoard(trashEl) : null
                const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)

                if (trashEl) {
                    trashEl.classList.remove("vfx-trash-revive")
                    void trashEl.offsetWidth
                    trashEl.classList.add("vfx-trash-revive")
                    window.setTimeout(() => trashEl.classList.remove("vfx-trash-revive"), 860)
                }
                if (tPos) {
                    // トラッシュから立ち昇る紫の霊火（5発）
                    for (let i = 0; i < 5; i++) {
                        const wisp = document.createElement("div")
                        wisp.className = "pc-vfx-fushi-wisp"
                        wisp.style.left = `${tPos.x + (i - 2) * 18}px`
                        wisp.style.top = `${tPos.y}px`
                        wisp.style.animationDelay = `${i * 55}ms`
                        layers.overlay.appendChild(wisp)
                        window.setTimeout(() => wisp.remove(), 860)
                    }
                }
                if (tPos && dest) {
                    drawCurvedReturnArc(layers.svg, tPos.x, tPos.y, dest.x, dest.y, "#B366F0", "bounce")
                    const phantom = document.createElement("div")
                    phantom.className = "pc-vfx-fushi-phantom"
                    phantom.style.setProperty("--sx", `${tPos.x}px`)
                    phantom.style.setProperty("--sy", `${tPos.y}px`)
                    phantom.style.setProperty("--ex", `${dest.x}px`)
                    phantom.style.setProperty("--ey", `${dest.y}px`)
                    layers.overlay.appendChild(phantom)
                    window.setTimeout(() => phantom.remove(), 820)
                }
                if (dest) {
                    const seal = document.createElement("div")
                    seal.className = "pc-vfx-fushi-seal"
                    seal.style.left = `${dest.x}px`
                    seal.style.top = `${dest.y}px`
                    layers.overlay.appendChild(seal)
                    window.setTimeout(() => seal.remove(), 960)
                }
                break
            }
            if (cardPos) {
                const ring = document.createElement("div")
                ring.className = "pc-vfx-ring ace"
                ring.style.left = `${cardPos.x}px`
                ring.style.top = `${cardPos.y}px`
                ring.style.setProperty("--vfx-color", spec.color)
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 800)
            }
            break
        }
        case "radiance":
        case "chain": {
            if (cardPos) {
                const ring = document.createElement("div")
                ring.className = "pc-vfx-ring ace"
                ring.style.left = `${cardPos.x}px`
                ring.style.top = `${cardPos.y}px`
                ring.style.setProperty("--vfx-color", spec.color)
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 800)
            }
            break
        }
    }

    if (mode === "minimal") return

    // 3. キーワード専用スタンプ帯（アタック帯と重ならないよう上下に分離配置）
    layers.overlay.querySelector(".pc-vfx-kw-banner")?.remove()
    if (activeKeywordBannerTimer !== null) {
        window.clearTimeout(activeKeywordBannerTimer)
        activeKeywordBannerTimer = null
    }

    const banner = document.createElement("div")
    banner.className = `pc-vfx-kw-banner style-${spec.style}`
    banner.style.setProperty("--vfx-kw-color", spec.color)

    // 見出しに「【暴風：2】」のような数値がある場合はそのまま見せる
    const exactMatch = explicitHeading?.match(new RegExp(`【${spec.label}(?:[：:][^】]+)?】`))
    const badgeText = exactMatch ? exactMatch[0] : `【${spec.label}】`

    const badge = document.createElement("span")
    badge.className = "pc-vfx-kw-badge"
    badge.textContent = badgeText

    const caption = document.createElement("span")
    caption.className = "pc-vfx-kw-caption"
    caption.textContent = spec.caption

    const src = document.createElement("span")
    src.className = "pc-vfx-kw-source"
    src.textContent = sourceName

    banner.append(badge, caption, src)
    layers.overlay.appendChild(banner)

    activeKeywordBannerTimer = window.setTimeout(() => {
        banner.remove()
        activeKeywordBannerTimer = null
    }, 1250)
}

// ---------------------------------------------------------------------------
// 5. 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
// ---------------------------------------------------------------------------
function resolveLeaveOrigin(instanceId: string | undefined, pid: PlayerId, isMine: boolean): { x: number; y: number; color: Color } | null {
    if (instanceId) {
        const cached = snap.cardRects.get(instanceId)
        if (cached) return { x: cached.x, y: cached.y, color: cached.color }
        const slot = document.querySelector<HTMLElement>(`.leave-slot[data-slot="${CSS.escape(instanceId)}"]`)
        const pos = slot ? centerInBoard(slot) : null
        if (pos) return { x: pos.x, y: pos.y, color: "red" }
        const cardEl = cardElementById(instanceId)
        const cPos = cardEl ? centerInBoard(cardEl) : null
        if (cPos) return { x: cPos.x, y: cPos.y, color: "red" }
    }
    const zone = document.getElementById(isMine ? "my-spirits" : "opp-spirits")
    const pos = zone ? centerInBoard(zone) : null
    if (!pos) return null
    return { x: pos.x, y: pos.y, color: pid === "p1" ? "red" : "blue" }
}

function playDestroyVfx(origin: { x: number; y: number }, cardName: string, vanish: boolean): void {
    const layers = ensureLayers()
    if (!layers) return

    if (vanish) {
        // 消滅：蒼白の収束粒子＆垂直消散ライン
        const vfx = document.createElement("div")
        vfx.className = "pc-vfx-vanish"
        vfx.style.left = `${origin.x}px`
        vfx.style.top = `${origin.y}px`
        layers.overlay.appendChild(vfx)
        window.setTimeout(() => vfx.remove(), 820)

        spawnActionTag(layers.overlay, origin.x, origin.y, "消滅", cardName, "vanish")
        return
    }

    // 破壊：紅金の鋭利なX字斬撃＋破砕ショックリング
    const slash = document.createElement("div")
    slash.className = "pc-vfx-destroy-slash"
    slash.style.left = `${origin.x}px`
    slash.style.top = `${origin.y}px`
    layers.overlay.appendChild(slash)
    window.setTimeout(() => slash.remove(), 760)

    const ring = document.createElement("div")
    ring.className = "pc-vfx-ring life-dmg"
    ring.style.left = `${origin.x}px`
    ring.style.top = `${origin.y}px`
    layers.overlay.appendChild(ring)
    window.setTimeout(() => ring.remove(), 680)

    spawnActionTag(layers.overlay, origin.x, origin.y, "破壊", cardName, "destroy")
}

function playBounceToHandVfx(origin: { x: number; y: number }, cardName: string, ownerIsMine: boolean): void {
    const layers = ensureLayers()
    if (!layers) return

    const handEl = ownerIsMine
        ? document.getElementById("hand")
        : (document.querySelector("#opponent-area .opp-hand-area") ?? document.getElementById("opp-info"))
    const dest = handEl ? centerInBoard(handEl) : null

    // 起点の蒼白バウンス波紋
    const ripple = document.createElement("div")
    ripple.className = "pc-vfx-bounce-ripple"
    ripple.style.left = `${origin.x}px`
    ripple.style.top = `${origin.y}px`
    layers.overlay.appendChild(ripple)
    window.setTimeout(() => ripple.remove(), 720)

    // 起点 → 持ち主の手札への曲線バウンス軌跡
    if (dest) {
        drawCurvedReturnArc(layers.svg, origin.x, origin.y, dest.x, dest.y, "#6AC4E8", "bounce")
    }

    spawnActionTag(layers.overlay, origin.x, origin.y, "手札へ戻す", cardName, "bounce")
}

function playReturnToDeckVfx(
    origin: { x: number; y: number },
    cardName: string,
    ownerIsMine: boolean,
    position: "top" | "bottom",
): void {
    const layers = ensureLayers()
    if (!layers) return

    const deckEl = document.getElementById(ownerIsMine ? "mat-deck-self" : "mat-deck-opp")
    const dest = deckEl ? centerInBoard(deckEl) : null

    if (dest) {
        drawCurvedReturnArc(layers.svg, origin.x, origin.y, dest.x, dest.y, "#D4A64A", "deck")
        const ring = document.createElement("div")
        ring.className = "pc-vfx-ring"
        ring.style.left = `${dest.x}px`
        ring.style.top = `${dest.y}px`
        ring.style.setProperty("--vfx-color", "#D4A64A")
        layers.overlay.appendChild(ring)
        window.setTimeout(() => ring.remove(), 620)
    }

    spawnActionTag(
        layers.overlay,
        origin.x,
        origin.y,
        position === "top" ? "デッキ上へ" : "デッキ下へ",
        cardName,
        "deck",
    )
}

function playDeckMillVfx(ownerIsMine: boolean, count: number): void {
    const layers = ensureLayers()
    if (!layers) return

    const deckEl = document.getElementById(ownerIsMine ? "mat-deck-self" : "mat-deck-opp")
    const trashEl = document.getElementById(ownerIsMine ? "mat-trash-self" : "mat-trash-opp")
    if (deckEl) {
        deckEl.classList.remove("vfx-deck-mill")
        void deckEl.offsetWidth
        deckEl.classList.add("vfx-deck-mill")
        window.setTimeout(() => deckEl.classList.remove("vfx-deck-mill"), 640)
    }
    const from = deckEl ? centerInBoard(deckEl) : null
    const to = trashEl ? centerInBoard(trashEl) : null
    if (from && to) {
        drawCurvedReturnArc(layers.svg, from.x, from.y, to.x, to.y, "#4B97E0", "mill")
    }
    if (from) {
        spawnActionTag(layers.overlay, from.x, from.y, `デッキ破棄 ×${count}`, "", "mill")
    }
}

function spawnActionTag(
    overlay: HTMLDivElement,
    x: number,
    y: number,
    verb: string,
    cardName: string,
    kind: "destroy" | "vanish" | "bounce" | "deck" | "mill",
): void {
    const tag = document.createElement("div")
    tag.className = `pc-vfx-action-tag kind-${kind}`
    tag.style.left = `${x}px`
    tag.style.top = `${y}px`

    const v = document.createElement("span")
    v.className = "pc-vfx-action-verb"
    v.textContent = verb
    tag.appendChild(v)

    if (cardName) {
        const n = document.createElement("span")
        n.className = "pc-vfx-action-name"
        n.textContent = cardName
        tag.appendChild(n)
    }
    overlay.appendChild(tag)
    window.setTimeout(() => tag.remove(), 1100)
}

function drawSokuZipTrail(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorHex: string,
): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", "pc-vfx-soku-trail")

    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 16) return
    const nx = -dy / dist
    const ny = dx / dist

    // メインの鋭い稲妻風ジグザグ疾風ライン（手札→フィールドへ一直線に割り込む）
    const p1x = x1 + dx * 0.34 + nx * 18
    const p1y = y1 + dy * 0.34 + ny * 18
    const p2x = x1 + dx * 0.68 - nx * 14
    const p2y = y1 + dy * 0.68 - ny * 14
    const approxLen = Math.ceil(dist * 1.2)

    const outer = document.createElementNS(ns, "path")
    outer.setAttribute("d", `M ${x1} ${y1} L ${p1x} ${p1y} L ${p2x} ${p2y} L ${x2} ${y2}`)
    outer.setAttribute("fill", "none")
    outer.setAttribute("stroke", colorHex)
    outer.setAttribute("stroke-width", "7")
    outer.setAttribute("stroke-linecap", "square")
    outer.setAttribute("opacity", "0.75")
    outer.style.setProperty("--vfx-len", String(approxLen))
    outer.setAttribute("class", "pc-vfx-soku-path")
    g.appendChild(outer)

    const core = document.createElementNS(ns, "path")
    core.setAttribute("d", `M ${x1} ${y1} L ${p1x} ${p1y} L ${p2x} ${p2y} L ${x2} ${y2}`)
    core.setAttribute("fill", "none")
    core.setAttribute("stroke", "#D9FFE6")
    core.setAttribute("stroke-width", "2.4")
    core.setAttribute("stroke-linecap", "square")
    core.style.setProperty("--vfx-len", String(approxLen))
    core.setAttribute("class", "pc-vfx-soku-path")
    g.appendChild(core)

    // 脇を走る2本のスピード風切り線
    for (const side of [-1, 1]) {
        const sub = document.createElementNS(ns, "line")
        sub.setAttribute("x1", String(x1 + nx * 24 * side))
        sub.setAttribute("y1", String(y1 + ny * 24 * side))
        sub.setAttribute("x2", String(x2 + nx * 10 * side))
        sub.setAttribute("y2", String(y2 + ny * 10 * side))
        sub.setAttribute("stroke", "#8CF5B2")
        sub.setAttribute("stroke-width", "1.5")
        sub.setAttribute("opacity", "0.7")
        sub.style.setProperty("--vfx-len", String(approxLen))
        sub.setAttribute("class", "pc-vfx-soku-path")
        g.appendChild(sub)
    }

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 620)
}

// 【抜刀】：実物の刀を描かず、鯉口の閃光リング → 軸に沿って一直線に引き抜かれる白銀・金色の光条 → 抜刀気流のみで表現
function buildBattoDrawEffect(cx: number, cy: number): HTMLElement {
    const stage = document.createElement("div")
    stage.className = "pc-vfx-batto-stage"
    stage.style.left = `${cx}px`
    stage.style.top = `${cy}px`

    // 1. 左端（鯉口点）で「カチン」と開く十字閃光＆縦リング
    const koiguchi = document.createElement("div")
    koiguchi.className = "pc-vfx-batto-koiguchi"
    const koiguchiRing = document.createElement("div")
    koiguchiRing.className = "pc-vfx-batto-koiguchi-ring"

    // 2. 鯉口点から右へ一直線に引き抜かれて伸びる白刃の光条（本体＋金色オーラ＋走る白銀ハイライト）
    const beamTrack = document.createElement("div")
    beamTrack.className = "pc-vfx-batto-beam-track"
    const beamAura = document.createElement("div")
    beamAura.className = "pc-vfx-batto-beam-aura"
    const beamCore = document.createElement("div")
    beamCore.className = "pc-vfx-batto-beam-core"
    const beamSheen = document.createElement("div")
    beamSheen.className = "pc-vfx-batto-beam-sheen"
    beamTrack.append(beamAura, beamCore, beamSheen)

    // 3. 引き抜く軸に沿って前後へ走る細い気流・火花スリット（上下2本）
    const windTop = document.createElement("div")
    windTop.className = "pc-vfx-batto-wind top"
    const windBot = document.createElement("div")
    windBot.className = "pc-vfx-batto-wind bot"

    // 4. 抜き切った先端で一瞬弾ける切っ先フラッシュ
    const tipFlash = document.createElement("div")
    tipFlash.className = "pc-vfx-batto-tip-flash"

    stage.append(koiguchiRing, koiguchi, windTop, windBot, beamTrack, tipFlash)
    return stage
}

// 【暴風】：相手スピリット欄を横切る翠の渦巻き疾風リボン（SVG）
function drawBofuVortexSvg(svg: SVGSVGElement, cx: number, cy: number, width: number): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", "pc-vfx-bofu-svg")

    const halfW = width / 2
    const xL = cx - halfW
    const xR = cx + halfW
    const len = Math.ceil(width * 1.45)

    const ribbons: ReadonlyArray<{ d: string; color: string; w: number; delay: string }> = [
        {
            d: `M ${xL} ${cy + 26} C ${cx - halfW * 0.45} ${cy - 68}, ${cx + halfW * 0.1} ${cy + 64}, ${xR} ${cy - 28}`,
            color: "#29B35C",
            w: 11,
            delay: "0s",
        },
        {
            d: `M ${xL + 18} ${cy - 22} C ${cx - halfW * 0.25} ${cy + 62}, ${cx + halfW * 0.35} ${cy - 64}, ${xR - 12} ${cy + 20}`,
            color: "#7AF2A6",
            w: 5.5,
            delay: "0.06s",
        },
        {
            d: `M ${xL - 10} ${cy} C ${cx - halfW * 0.35} ${cy - 44}, ${cx + halfW * 0.25} ${cy + 44}, ${xR + 10} ${cy - 6}`,
            color: "#E4FFF0",
            w: 2.6,
            delay: "0.11s",
        },
    ]

    for (const r of ribbons) {
        const p = document.createElementNS(ns, "path")
        p.setAttribute("d", r.d)
        p.setAttribute("fill", "none")
        p.setAttribute("stroke", r.color)
        p.setAttribute("stroke-width", String(r.w))
        p.setAttribute("stroke-linecap", "round")
        p.style.setProperty("--vfx-len", String(len))
        p.style.animationDelay = r.delay
        p.setAttribute("class", "pc-vfx-bofu-ribbon")
        g.appendChild(p)
    }

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 860)
}

function drawCurvedReturnArc(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorHex: string,
    kind: "bounce" | "deck" | "mill",
): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", `pc-vfx-return-arc kind-${kind}`)

    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 12) return

    // 曲線コントロール点（緩やかな放物線）
    const bend = Math.min(90, dist * 0.24)
    const cx = mx - (dy / dist) * bend * 0.45
    const cy = my + (dx / dist) * bend * 0.45

    const path = document.createElementNS(ns, "path")
    path.setAttribute("d", `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`)
    path.setAttribute("fill", "none")
    path.setAttribute("stroke", colorHex)
    path.setAttribute("stroke-width", "3")
    path.setAttribute("stroke-linecap", "square")
    const approxLen = Math.ceil(dist * 1.25)
    path.style.setProperty("--vfx-len", String(approxLen))
    path.setAttribute("class", "pc-vfx-arc-path")
    g.appendChild(path)

    // 先端の矢じり（接線方向 = 制御点→終点）
    const angle = Math.atan2(y2 - cy, x2 - cx)
    const headLen = 13
    const spread = 0.46
    const p1x = x2 - headLen * Math.cos(angle - spread)
    const p1y = y2 - headLen * Math.sin(angle - spread)
    const p2x = x2 - headLen * Math.cos(angle + spread)
    const p2y = y2 - headLen * Math.sin(angle + spread)
    const arrow = document.createElementNS(ns, "polygon")
    arrow.setAttribute("points", `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`)
    arrow.setAttribute("fill", colorHex)
    arrow.setAttribute("class", "pc-vfx-beam-head")
    g.appendChild(arrow)

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 820)
}

// 【強襲】：疲労させたネクサスから回復したスピリットへ走る紅金エネルギービーム（SVG）
function drawKyoshuEnergyBeam(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
): void {
    const ns = "http://www.w3.org/2000/svg"
    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 10) return

    const g = document.createElementNS(ns, "g")
    // わずかに弧を描くエネルギー流路
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const nx = -dy / dist
    const ny = dx / dist
    const bend = Math.min(46, Math.max(18, dist * 0.16)) * (dx >= 0 ? -1 : 1)
    const cx = mx + nx * bend
    const cy = my + ny * bend
    const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
    const approxLen = Math.ceil(dist * 1.2)

    const aura = document.createElementNS(ns, "path")
    aura.setAttribute("d", d)
    aura.setAttribute("fill", "none")
    aura.setAttribute("stroke", "#E85527")
    aura.setAttribute("stroke-width", "8")
    aura.setAttribute("stroke-linecap", "round")
    aura.setAttribute("stroke-opacity", "0.62")
    aura.style.setProperty("--vfx-len", String(approxLen))
    aura.setAttribute("class", "pc-vfx-kyoshu-beam-aura")

    const core = document.createElementNS(ns, "path")
    core.setAttribute("d", d)
    core.setAttribute("fill", "none")
    core.setAttribute("stroke", "#FFF3B0")
    core.setAttribute("stroke-width", "3")
    core.setAttribute("stroke-linecap", "round")
    core.style.setProperty("--vfx-len", String(approxLen))
    core.setAttribute("class", "pc-vfx-kyoshu-beam-core")

    g.append(aura, core)
    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 780)
}

// ---------------------------------------------------------------------------
// 6. アタック宣言・ブロック激突・ライフダメージ・効果発動タグ・フェーズ帯
// ---------------------------------------------------------------------------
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
            playKeywordVfx(kw, card.name, isMine, mode, attacker.instanceId)
            break
        }
    }

    if (mode === "minimal") return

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

interface EffectMeta {
    badge: string
    plateLabel: string
    tone: VfxChainTone
    kw: Keyword | null
    showPlateWhenMissing: boolean
}

function classifyEffectEvent(heading: string, trigger?: string): EffectMeta {
    const kw = detectKeywordFromText(heading)
    if (kw && !PASSIVE_KEYWORDS.has(kw)) {
        const tone: VfxChainTone =
            kw === "soku" || kw === "resshinsoku" || kw === "bofu" || kw === "bunshin" ? "green"
                : kw === "fushi" || kw === "jugeki" || kw === "jumetsugeki" ? "purple"
                    : kw === "funsai" || kw === "daifunsai" || kw === "hyoheki" ? "blue"
                        : "gold"
        return {
            badge: KEYWORDS[kw].label,
            plateLabel: `【${KEYWORDS[kw].label}】`,
            tone,
            kw,
            showPlateWhenMissing: true,
        }
    }
    if (heading.includes("破壊時") || trigger === "onDestroy") {
        return { badge: "破壊時効果", plateLabel: "破壊時効果 発揮", tone: "purple", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("消滅時")) {
        return { badge: "消滅時効果", plateLabel: "消滅時効果 発揮", tone: "blue", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("召喚時") || trigger === "onSummon") {
        return { badge: "召喚時効果", plateLabel: "召喚時効果 発揮", tone: "gold", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("配置時")) {
        return { badge: "配置時効果", plateLabel: "配置時効果 発揮", tone: "gold", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("アタック時") || trigger === "onAttack") {
        return { badge: "アタック時", plateLabel: "アタック時効果", tone: "crimson", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("ブロック時") || trigger === "onBlock") {
        return { badge: "ブロック時", plateLabel: "ブロック時効果", tone: "blue", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("合体時")) {
        return { badge: "合体時効果", plateLabel: "合体時効果", tone: "gold", kw: null, showPlateWhenMissing: true }
    }
    if (heading.includes("バトル時")) {
        return { badge: "バトル時", plateLabel: "バトル時効果", tone: "crimson", kw: null, showPlateWhenMissing: true }
    }
    return { badge: "効果発動", plateLabel: "効果発揮", tone: "gold", kw: null, showPlateWhenMissing: true }
}

// 破壊時・消滅時など既に盤面から消えたカード（または重要な誘発効果）のための中央コンパクト効果発揮プレート
function playEffectPlateVfx(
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
    owner.textContent = isMine ? "あなたの効果" : "相手の効果"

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
    layers.overlay.appendChild(plate)
    window.setTimeout(() => plate.remove(), 1280)
}

// ドロー演出（デッキ→手札への光カード軌跡＋枚数ポップ）
function playDrawVfx(isMine: boolean, count: number): void {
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
        pop.textContent = `+${count}枚ドロー`
        layers.overlay.appendChild(pop)
        window.setTimeout(() => pop.remove(), 920)
    }
}

// カードオープン演出（デッキトップやバースト公開を中央へコンパクト展開）
function playRevealCardsVfx(cardIds: readonly string[], isMine: boolean): void {
    const layers = ensureLayers()
    if (!layers || cardIds.length === 0) return

    layers.overlay.querySelector(".pc-vfx-reveal-stage")?.remove()
    const stage = document.createElement("div")
    stage.className = "pc-vfx-reveal-stage"

    const head = document.createElement("div")
    head.className = "pc-vfx-reveal-head"
    head.textContent = `${isMine ? "あなた" : "相手"}のカードオープン（${cardIds.length}枚）`

    const row = document.createElement("div")
    row.className = "pc-vfx-reveal-row"
    for (const cid of cardIds.slice(0, 4)) {
        const card = findSampleCard([cid])
        const slot = document.createElement("div")
        slot.className = "pc-vfx-reveal-card"
        const url = card ? cardImageUrl(card.cardId, "md") : null
        if (url) {
            const img = document.createElement("img")
            img.src = url
            img.alt = card?.name ?? cid
            img.onerror = () => {
                img.remove()
                const fb = document.createElement("span")
                fb.className = "pc-vfx-reveal-fallback"
                fb.textContent = card?.name ?? cid
                slot.appendChild(fb)
            }
            slot.appendChild(img)
        } else {
            const fb = document.createElement("span")
            fb.className = "pc-vfx-reveal-fallback"
            fb.textContent = card?.name ?? cid
            slot.appendChild(fb)
        }
        row.appendChild(slot)
    }

    stage.append(head, row)
    layers.overlay.appendChild(stage)
    window.setTimeout(() => stage.remove(), 1340)
}

function playCardEffectTrigger(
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
        playKeywordVfx(meta.kw, card.name, isMine, mode, ev.instanceId, heading)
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
        if (mode === "on" && (meta.badge === "破壊時効果" || meta.badge === "消滅時効果" || meta.badge === "召喚時効果")) {
            playEffectPlateVfx(card, card.name, meta.plateLabel, isMine, hex, detailText)
        }
        return false
    }

    // 破壊時効果など既に盤面から離れたカード：消えた位置のリング＋中央コンパクト効果プレートを必ず出す
    if (mode !== "off") {
        const origin = fallbackOrigin ?? resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
        playEffectPlateVfx(card, card.name, meta.plateLabel, isMine, hex, detailText, origin)
    }
    return false
}

// ---------------------------------------------------------------------------
// 7. リセット・試写・メイン同期エントリポイント
// ---------------------------------------------------------------------------
export function resetBattleVfx(): void {
    stopVfxQueue()
    snap = {
        initialized: false,
        turn: 0,
        phase: "",
        logLen: 0,
        fieldIds: new Set(),
        restedIds: new Set(),
        battleKey: null,
        blockerId: null,
        cardRects: new Map(),
    }
    document.getElementById("pc-vfx-layer")?.remove()
}

function findSampleCard(ids: string[]): CardData | null {
    for (const id of ids) {
        try {
            return master(id)
        } catch {
            // 次の候補へ
        }
    }
    return null
}

// 表示設定パネル・演出テストパネルから個別再生できるデモ実行関数（実戦と同じ関数で再生する）
export function previewBattleVfx(kind: string): void {
    const layers = ensureLayers()
    if (!layers) return

    // --- 連続自動処理（チェーン順次再生デモ） ---
    if (kind === "chain-magic-destroy") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        const magicCard = findSampleCard(["BS01-118", "SD01-033", "BS02-093"])
        const destroyedCard = findSampleCard(["BS01-040", "BS01-034", "BS02-025", "SD01-011"])
        const dName = destroyedCard?.name ?? "スケルトン・ヴァイパー"
        playVfxQueue([
            {
                badge: "マジック",
                label: magicCard?.name ?? "フレイムテンペスト",
                detail: "BP3000以下の相手スピリットを破壊",
                tone: "gold",
                holdMs: 1280,
                run: () => playMagicCastVfx(magicCard, magicCard?.name ?? "フレイムテンペスト", "main", true, "on"),
            },
            {
                badge: "破壊",
                label: dName,
                tone: "crimson",
                holdMs: 840,
                derived: true,
                run: () => playDestroyVfx(oppPos(), dName, false),
            },
            {
                badge: "破壊時効果",
                label: dName,
                detail: "デッキから1枚ドローする",
                tone: "purple",
                holdMs: 1240,
                derived: true,
                run: () => playEffectPlateVfx(destroyedCard, dName, "破壊時効果 発揮", false, COLOR_HEX.purple, "デッキから1枚ドローする", oppPos()),
            },
            {
                badge: "ドロー",
                label: "相手 +1枚",
                tone: "blue",
                holdMs: 860,
                derived: true,
                run: () => playDrawVfx(false, 1),
            },
        ])
        return
    }
    if (kind === "chain-summon") {
        const aceCard = findSampleCard(["BS09-X35", "BS01-X01"])
        const revealIds = ["BS01-001", "SD01-033", "BS14-099"]
        playVfxQueue([
            {
                badge: "召喚",
                label: aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ",
                tone: "gold",
                holdMs: 1400,
                run: () => {
                    if (aceCard) {
                        const spec = resolveAceSpec(aceCard, new Set()) ?? { callSign: "Xレア降臨", subtitle: "切り札召喚", accent: "gold" as const }
                        const maxBp = aceCard.levels.length > 0 ? Math.max(...aceCard.levels.map((l) => l.bp)) : null
                        showAceSummonCutin(aceCard, aceCard.colors[0] ?? "red", aceCard.colors[1] ?? "red", maxBp, spec, "あなたの召喚", true)
                    }
                },
            },
            {
                badge: "召喚時効果",
                label: aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ",
                detail: "デッキの上から3枚オープン",
                tone: "gold",
                holdMs: 1200,
                derived: true,
                run: () => playEffectPlateVfx(aceCard, aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ", "召喚時効果 発揮", true, COLOR_HEX.red, "デッキの上から3枚オープン"),
            },
            {
                badge: "オープン",
                label: "デッキから3枚公開",
                tone: "gold",
                holdMs: 1280,
                derived: true,
                run: () => playRevealCardsVfx(revealIds, true),
            },
            {
                badge: "ドロー",
                label: "自分 +2枚",
                tone: "blue",
                holdMs: 840,
                derived: true,
                run: () => playDrawVfx(true, 2),
            },
        ])
        return
    }
    if (kind === "chain-demo") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        const revealed = findSampleCard(["SD19-001", "BS01-001"])
        const burstCard = findSampleCard(["BS14-X01", "BS16-X01", "SD06-X01"])
        playVfxQueue([
            {
                badge: "Uトリガー",
                label: "アルティメット・ジークフリード（ヒット）",
                tone: "gold",
                holdMs: 2150,
                run: () => playUltimateTriggerVfx(
                    "アルティメット・ジークフリード",
                    6,
                    [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "hit" }],
                    true,
                    "on",
                    false,
                ),
            },
            {
                badge: "破壊",
                label: "要塞皇オーディーン",
                tone: "crimson",
                holdMs: 900,
                derived: true,
                run: () => playDestroyVfx(oppPos(), "要塞皇オーディーン", false),
            },
            {
                badge: "バースト",
                label: burstCard?.name ?? "龍の覇王ジーク・ヤマト・フリード",
                tone: "crimson",
                holdMs: 2100,
                derived: true,
                run: () => playBurstActivationVfx(burstCard, burstCard?.name ?? "龍の覇王ジーク・ヤマト・フリード", false, "on", "red"),
            },
            {
                badge: "ライフ",
                label: "相手ライフ -1",
                tone: "crimson",
                holdMs: 950,
                derived: true,
                run: () => previewBattleVfx("life-opp"),
            },
        ])
        return
    }
    if (kind === "chain-combo") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        playVfxQueue([
            {
                badge: "神速",
                label: "天帝ホウオウガ（手札から急襲）",
                tone: "green",
                holdMs: 1050,
                run: () => playKeywordVfx("soku", "天帝ホウオウガ", true, "on"),
            },
            {
                badge: "暴風",
                label: "剣王獣ビャク・ガロウ（疲労）",
                tone: "green",
                holdMs: 1000,
                derived: true,
                run: () => playKeywordVfx("bofu", "剣王獣ビャク・ガロウ", true, "on"),
            },
            {
                badge: "手札戻し",
                label: "要塞皇オーディーン",
                tone: "blue",
                holdMs: 950,
                derived: true,
                run: () => playBounceToHandVfx(oppPos(), "要塞皇オーディーン", false),
            },
        ])
        return
    }
    if (kind === "effect-destroy") {
        const card = findSampleCard(["BS01-040", "BS01-034", "BS02-025"])
        playEffectPlateVfx(card, card?.name ?? "スケルトン・ヴァイパー", "破壊時効果 発揮", false, COLOR_HEX.purple, "デッキから1枚ドローする")
        return
    }
    if (kind === "draw-vfx") {
        playDrawVfx(true, 2)
        return
    }
    if (kind === "reveal-vfx") {
        playRevealCardsVfx(["BS01-001", "SD01-033", "BS14-099"], true)
        return
    }

    // --- 召喚カットイン（各色・名スピリット別） ---
    const summonMap: Record<string, { ids: string[]; fallbackColor: Color; fallbackName: string }> = {
        summon: { ids: ["BS09-X35", "BS01-X01"], fallbackColor: "red", fallbackName: "超神星龍ジークヴルム・ノヴァ" },
        "summon-nova": { ids: ["BS09-X35"], fallbackColor: "red", fallbackName: "超神星龍ジークヴルム・ノヴァ" },
        "summon-darknova": { ids: ["BS11-X02", "BS06-X22"], fallbackColor: "purple", fallbackName: "滅神星龍ダークヴルム・ノヴァ" },
        "summon-hououga": { ids: ["BS06-X23", "BS01-X03"], fallbackColor: "green", fallbackName: "天帝ホウオウガ" },
        "summon-ragna": { ids: ["BS09-X37", "BS10-X04"], fallbackColor: "white", fallbackName: "終焉の騎神ラグナ・ロック" },
        "summon-mika": { ids: ["BS02-X08", "BS05-X17"], fallbackColor: "yellow", fallbackName: "大天使ミカファール" },
        "summon-castle": { ids: ["BS04-X16", "BS03-X12"], fallbackColor: "blue", fallbackName: "機動要塞キャッスル・ゴレム" },
        "summon-yamato": { ids: ["BS14-X01", "BS16-X01"], fallbackColor: "red", fallbackName: "龍の覇王ジーク・ヤマト・フリード" },
    }
    if (kind in summonMap) {
        const entry = summonMap[kind]!
        const card = findSampleCard(entry.ids)
        if (card) {
            const spec = resolveAceSpec(card, new Set()) ?? { callSign: "Xレア降臨", subtitle: "切り札召喚", accent: "gold" as const }
            const maxBp = card.levels.length > 0 ? Math.max(...card.levels.map((l) => l.bp)) : null
            showAceSummonCutin(card, card.colors[0] ?? entry.fallbackColor, card.colors[1] ?? card.colors[0] ?? entry.fallbackColor, maxBp, spec, "演出テスト", true)
        }
        return
    }

    if (kind === "summon-normal") {
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        if (myCard?.dataset.instanceId) {
            playLandingPulse(myCard.dataset.instanceId, "red", false)
            return
        }
        const zone = document.getElementById("my-spirits")
        const pos = zone ? centerInBoard(zone) : null
        if (pos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring"
            ring.style.left = `${pos.x}px`
            ring.style.top = `${pos.y}px`
            ring.style.setProperty("--vfx-color", COLOR_HEX.red)
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 520)
        }
        return
    }

    // --- マジック・バースト ---
    if (kind === "magic" || kind === "magic-flash") {
        const card = findSampleCard(["BS14-099", "SD01-039", "BS01-144"])
        playMagicCastVfx(card, card?.name ?? "絶甲氷盾", "flash", true, "on")
        return
    }
    if (kind === "magic-main") {
        const card = findSampleCard(["SD01-033", "BS01-118", "SD01-034"])
        playMagicCastVfx(card, card?.name ?? "ヴィクトリーファイア", "main", true, "on")
        return
    }
    if (kind === "burst" || kind === "burst-mine" || kind === "burst-red") {
        const card = findSampleCard(["BS14-X01", "BS16-X01", "SD06-X01", "BS14-091"])
        playBurstActivationVfx(card, card?.name ?? "龍の覇王ジーク・ヤマト・フリード", true, "on", "red")
        return
    }
    if (kind === "burst-purple") {
        const card = findSampleCard(["BS14-X02", "BS14-096", "BS14-095", "BS14-020"])
        playBurstActivationVfx(card, card?.name ?? "呪の覇王カオティック・セイメイ", true, "on", "purple")
        return
    }
    if (kind === "burst-green") {
        const card = findSampleCard(["BS14-X03", "BS14-099", "BS14-030"])
        playBurstActivationVfx(card, card?.name ?? "風の覇王ドルクス・ウシワカ", true, "on", "green")
        return
    }
    if (kind === "burst-white") {
        const card = findSampleCard(["BS14-X04", "SD06-016", "BS14-103", "BS14-105"])
        playBurstActivationVfx(card, card?.name ?? "氷の覇王ミブロック・バラガン", true, "on", "white")
        return
    }
    if (kind === "burst-yellow") {
        const card = findSampleCard(["BS15-X05", "BS14-055", "BS14-107"])
        playBurstActivationVfx(card, card?.name ?? "光の覇王ルナアーク・カグヤ", true, "on", "yellow")
        return
    }
    if (kind === "burst-blue") {
        const card = findSampleCard(["BS15-X06", "BS14-061", "BS14-112"])
        playBurstActivationVfx(card, card?.name ?? "鉄の覇王サイゴード・ゴレム", true, "on", "blue")
        return
    }
    if (kind === "burst-opp") {
        const card = findSampleCard(["BS14-X04", "BS14-103", "BS14-X01"])
        playBurstActivationVfx(card, card?.name ?? "氷の覇王ミブロック・バラガン", false, "on")
        return
    }
    if (kind === "burst-magic") {
        const card = findSampleCard(["SD06-016", "BS14-103", "BS14-099"])
        playMagicCastVfx(card, card?.name ?? "絶甲氷盾", "flash", true, "on", true)
        return
    }

    // --- アルティメットトリガー（ヒット / ヒットしない / ガード / Wトリガー） ---
    if (kind === "ut-hit") {
        const revealed = findSampleCard(["SD19-001", "BS01-001", "SD01-001"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "hit" }],
            true,
            "on",
            false,
        )
        return
    }
    if (kind === "ut-miss") {
        const revealed = findSampleCard(["BS09-X35", "BS01-X01", "SD19-X01"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS09-X35", cost: revealed?.cost ?? 8, hit: "miss" }],
            true,
            "on",
            false,
        )
        return
    }
    if (kind === "ut-guard") {
        const revealed = findSampleCard(["SD19-001", "BS01-001", "SD01-001"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "guard" }],
            true,
            "on",
            true,
        )
        return
    }
    if (kind === "ut-double") {
        const c1 = findSampleCard(["SD19-001", "BS01-001"])
        const c2 = findSampleCard(["BS09-X35", "BS01-X01"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [
                { cardId: c1?.cardId ?? "BS01-001", cost: c1?.cost ?? 3, hit: "hit" },
                { cardId: c2?.cardId ?? "BS09-X35", cost: c2?.cost ?? 8, hit: "miss" },
            ],
            true,
            "on",
            false,
        )
        return
    }

    // --- キーワード個別再生（kw:<keyword>） ---
    if (kind === "keyword") {
        playKeywordVfx("clash", "龍星皇メテオヴルム", true, "on", undefined, "【激突】")
        return
    }
    if (kind.startsWith("kw:")) {
        const kw = kind.slice(3) as Keyword
        if (kw in KEYWORD_VFX_MAP) {
            const sampleNames: Partial<Record<Keyword, string>> = {
                clash: "龍星皇メテオヴルム",
                soku: "天帝ホウオウガ",
                bofu: "剣王獣ビャク・ガロウ",
                jugeki: "魔界七将デスペラード",
                funsai: "機動要塞キャッスル・ゴレム",
                daifunsai: "機動要塞キャッスル・ゴレム",
                awaken: "龍皇ジークフリード",
                superAwaken: "超神星龍ジークヴルム・ノヴァ",
                seimei: "幻獣王リーン",
                kyoshu: "巨人大帝アレクサンダー",
                hyoheki: "鎧神機ヴァルハランス",
                kobo: "大天使イスフィール",
                tensho: "魔龍帝ジークフリード",
                fushi: "魔界七将ベルゼビート",
                rensa: "輝龍シャイニング・ドラゴン",
                kyoka: "龍の覇王ジーク・ヤマト・フリード",
                batto: "光輝龍皇シャイニング・ドラゴン・アーク",
                bunshin: "烈の覇王セイリュービ",
            }
            const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
            playKeywordVfx(kw, sampleNames[kw] ?? KEYWORD_VFX_MAP[kw].label, true, "on", myCard?.dataset.instanceId)
        }
        return
    }

    // --- 破壊・消滅・バウンス・デッキ戻し・デッキ破棄 ---
    const oppTargetPos = (): { x: number; y: number } => {
        const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
        const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
        return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
    }
    if (kind === "removal") {
        const pos = oppTargetPos()
        playDestroyVfx({ x: pos.x - 190, y: pos.y }, "サンプル破壊スピリット", false)
        playDestroyVfx({ x: pos.x, y: pos.y }, "サンプル消滅スピリット", true)
        playBounceToHandVfx({ x: pos.x + 190, y: pos.y }, "サンプルバウンススピリット", false)
        return
    }
    if (kind === "removal-destroy") {
        playDestroyVfx(oppTargetPos(), "龍皇ジークフリード", false)
        return
    }
    if (kind === "removal-vanish") {
        playDestroyVfx(oppTargetPos(), "ボーン・ドッグ", true)
        return
    }
    if (kind === "removal-bounce") {
        playBounceToHandVfx(oppTargetPos(), "要塞皇オーディーン", false)
        return
    }
    if (kind === "removal-deck-top") {
        playReturnToDeckVfx(oppTargetPos(), "天帝ホウオウガ", false, "top")
        return
    }
    if (kind === "removal-deck-bottom") {
        playReturnToDeckVfx(oppTargetPos(), "巨神機トール", false, "bottom")
        return
    }
    if (kind === "removal-mill") {
        playDeckMillVfx(false, 5)
        return
    }

    // --- バトル・ライフ・効果タグ・フェーズ帯 ---
    if (kind === "block-clash") {
        const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        const pA = myCard ? centerInBoard(myCard) : centerInBoard(document.getElementById("my-spirits")!)
        const pB = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
        if (oppCard) {
            oppCard.classList.remove("vfx-block-guard")
            void oppCard.offsetWidth
            oppCard.classList.add("vfx-block-guard")
            window.setTimeout(() => oppCard.classList.remove("vfx-block-guard"), 480)
        }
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
        layers.overlay.querySelector(".pc-vfx-clash-plate")?.remove()
        const plate = document.createElement("div")
        plate.className = "pc-vfx-clash-plate"
        plate.innerHTML =
            `<div class="pc-vfx-clash-side win"><span class="pc-vfx-clash-role">アタック</span><strong class="pc-vfx-clash-bp">15,000</strong><span class="pc-vfx-clash-name">超神星龍ジークヴルム・ノヴァ</span></div>` +
            `<div class="pc-vfx-clash-vs">VS</div>` +
            `<div class="pc-vfx-clash-side"><span class="pc-vfx-clash-role">ブロック</span><strong class="pc-vfx-clash-bp">10,000</strong><span class="pc-vfx-clash-name">要塞皇オーディーン</span></div>`
        layers.overlay.appendChild(plate)
        window.setTimeout(() => plate.remove(), 1150)
        return
    }

    if (kind === "life-opp" || kind === "life-self") {
        const isMine = kind === "life-self"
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
                pop.textContent = "-1"
                layers.overlay.appendChild(pop)
                window.setTimeout(() => pop.remove(), 980)
            }
        }
        if (isMine) {
            const game = document.getElementById("game")
            if (game) {
                game.classList.remove("vfx-board-hit")
                void game.offsetWidth
                game.classList.add("vfx-board-hit")
                window.setTimeout(() => game.classList.remove("vfx-board-hit"), 420)
            }
        }
        return
    }

    if (kind === "effect-trigger") {
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        const pos = myCard ? centerInBoard(myCard) : centerInBoard(document.getElementById("my-spirits")!)
        if (myCard) {
            myCard.classList.remove("vfx-effect-pulse")
            void myCard.offsetWidth
            myCard.classList.add("vfx-effect-pulse")
            myCard.style.setProperty("--vfx-color", COLOR_HEX.red)
            window.setTimeout(() => myCard.classList.remove("vfx-effect-pulse"), 720)
        }
        if (pos) {
            const tag = document.createElement("div")
            tag.className = "pc-vfx-effect-tag"
            tag.style.left = `${pos.x}px`
            tag.style.top = `${Math.max(24, pos.y - 40)}px`
            tag.style.setProperty("--vfx-color", COLOR_HEX.red)
            tag.textContent = "アタック時効果"
            layers.overlay.appendChild(tag)
            window.setTimeout(() => tag.remove(), 1100)
        }
        return
    }

    if (kind === "phase-turn") {
        showPhaseRibbon("あなたのターン", "ターン 4", "mine")
        return
    }
    if (kind === "phase-attack") {
        showPhaseRibbon("アタックステップ", "攻撃フェイズ", "attack")
        return
    }

    // --- アタック宣言（通常 / エース） ---
    const isAceAtk = kind !== "attack-normal"
    const myCard = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.getElementById("my-spirits")
    const oppLife = document.getElementById("mat-life-opp") ?? document.getElementById("opponent-area")
    const from = myCard ? centerInBoard(myCard) : null
    const to = oppLife ? centerInBoard(oppLife) : null
    if (myCard?.classList.contains("card")) {
        myCard.classList.remove("vfx-lunge-up")
        void myCard.offsetWidth
        myCard.classList.add("vfx-lunge-up")
        window.setTimeout(() => myCard.classList.remove("vfx-lunge-up"), 460)
    }
    if (from && to) {
        drawAttackVector(layers.svg, from.x, from.y, to.x, to.y, isAceAtk ? COLOR_HEX.red : COLOR_HEX.blue, isAceAtk)
    }

    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    if (activeAttackRibbonTimer !== null) {
        window.clearTimeout(activeAttackRibbonTimer)
        activeAttackRibbonTimer = null
    }
    const ribbon = document.createElement("div")
    ribbon.className = `pc-vfx-attack-ribbon mine${isAceAtk ? " ace" : ""}`
    ribbon.style.setProperty("--vfx-c1", isAceAtk ? COLOR_HEX.red : COLOR_HEX.blue)
    const sym = document.createElement("img")
    sym.src = isAceAtk ? SYMBOL_IMG.red : SYMBOL_IMG.blue
    sym.alt = ""
    sym.className = "pc-vfx-ribbon-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-attack-tag"
    tag.textContent = isAceAtk ? "エースアタック" : "アタック宣言"
    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = isAceAtk ? "超神星龍ジークヴルム・ノヴァ" : "ライト・ブレイドラ"
    const stats = document.createElement("span")
    stats.className = "pc-vfx-attack-bp"
    stats.textContent = isAceAtk ? "BP 15,000  /  シンボル 2" : "BP 3,000"
    ribbon.append(sym, tag, name, stats)
    layers.overlay.appendChild(ribbon)
    activeAttackRibbonTimer = window.setTimeout(() => {
        ribbon.remove()
        activeAttackRibbonTimer = null
    }, 1200)
}

// ---------------------------------------------------------------------------
// 8. PC専用「演出テストパネル」（開いたまま各演出をワンクリックで連続再生できる）
// ---------------------------------------------------------------------------
interface StudioSection {
    title: string
    items: ReadonlyArray<{ id: string; label: string; tone?: string }>
}

const STUDIO_SECTIONS: readonly StudioSection[] = [
    {
        title: "連続自動処理（順番再生）",
        items: [
            { id: "chain-magic-destroy", label: "4連続：マジック→破壊→破壊時→ドロー", tone: "purple" },
            { id: "chain-demo", label: "4連続：UT→破壊→バースト→被弾", tone: "gold" },
            { id: "chain-summon", label: "4連続：召喚→召喚時→オープン→ドロー", tone: "gold" },
            { id: "chain-combo", label: "3連続：神速→暴風→手札戻し", tone: "green" },
        ],
    },
    {
        title: "召喚カットイン",
        items: [
            { id: "summon-nova", label: "ジークヴルム・ノヴァ", tone: "red" },
            { id: "summon-darknova", label: "ダークヴルム・ノヴァ", tone: "purple" },
            { id: "summon-hououga", label: "天帝ホウオウガ", tone: "green" },
            { id: "summon-ragna", label: "ラグナ・ロック", tone: "white" },
            { id: "summon-mika", label: "大天使ミカファール", tone: "yellow" },
            { id: "summon-castle", label: "キャッスル・ゴレム", tone: "blue" },
            { id: "summon-yamato", label: "ヤマト・フリード", tone: "red" },
            { id: "summon-normal", label: "通常召喚リング" },
        ],
    },
    {
        title: "バースト発動（6色別）",
        items: [
            { id: "burst-red", label: "バースト：赤", tone: "red" },
            { id: "burst-purple", label: "バースト：紫", tone: "purple" },
            { id: "burst-green", label: "バースト：緑", tone: "green" },
            { id: "burst-white", label: "バースト：白", tone: "white" },
            { id: "burst-yellow", label: "バースト：黄", tone: "yellow" },
            { id: "burst-blue", label: "バースト：青", tone: "blue" },
            { id: "burst-opp", label: "相手バースト発動", tone: "white" },
            { id: "burst-magic", label: "バースト後マジック", tone: "gold" },
        ],
    },
    {
        title: "アルティメットトリガー",
        items: [
            { id: "ut-hit", label: "UT：ヒット", tone: "gold" },
            { id: "ut-miss", label: "UT：ヒットしない", tone: "white" },
            { id: "ut-guard", label: "UT：ガード", tone: "blue" },
            { id: "ut-double", label: "UT：2枚めくり", tone: "crimson" },
        ],
    },
    {
        title: "マジック",
        items: [
            { id: "magic-flash", label: "フラッシュマジック", tone: "gold" },
            { id: "magic-main", label: "メインマジック", tone: "red" },
        ],
    },
    {
        title: "アタック・バトル・被弾",
        items: [
            { id: "attack-normal", label: "通常アタック" },
            { id: "attack", label: "エースアタック", tone: "gold" },
            { id: "block-clash", label: "ブロック＆BP激突", tone: "gold" },
            { id: "effect-trigger", label: "アタック時効果タグ" },
            { id: "life-opp", label: "相手ライフ -1", tone: "crimson" },
            { id: "life-self", label: "自分ライフ -1", tone: "crimson" },
            { id: "phase-turn", label: "ターン開始帯" },
            { id: "phase-attack", label: "アタックステップ帯", tone: "crimson" },
        ],
    },
    {
        title: "キーワード効果",
        items: [
            { id: "kw:clash", label: "【激突】", tone: "red" },
            { id: "kw:soku", label: "【神速】", tone: "green" },
            { id: "kw:batto", label: "【抜刀】", tone: "gold" },
            { id: "kw:bofu", label: "【暴風】", tone: "green" },
            { id: "kw:funsai", label: "【粉砕】", tone: "blue" },
            { id: "kw:awaken", label: "【覚醒】", tone: "red" },
            { id: "kw:superAwaken", label: "【超覚醒】", tone: "gold" },
            { id: "kw:fushi", label: "【不死】", tone: "purple" },
            { id: "kw:jugeki", label: "【呪撃】", tone: "purple" },
            { id: "kw:seimei", label: "【聖命】", tone: "yellow" },
            { id: "kw:kyoshu", label: "【強襲】", tone: "red" },
            { id: "kw:hyoheki", label: "【氷壁】", tone: "white" },
            { id: "kw:kobo", label: "【光芒】", tone: "yellow" },
            { id: "kw:tensho", label: "【転召】", tone: "gold" },
            { id: "kw:rensa", label: "【連鎖】", tone: "gold" },
            { id: "kw:kyoka", label: "【強化】", tone: "red" },
            { id: "kw:bunshin", label: "【分身】", tone: "green" },
        ],
    },
    {
        title: "破壊・消滅・領域移動・ドロー",
        items: [
            { id: "removal-destroy", label: "破壊（X字斬撃）", tone: "crimson" },
            { id: "removal-vanish", label: "消滅（破線消散）", tone: "blue" },
            { id: "effect-destroy", label: "破壊時効果プレート", tone: "purple" },
            { id: "removal-bounce", label: "手札に戻す", tone: "blue" },
            { id: "removal-deck-top", label: "デッキ上へ戻す", tone: "gold" },
            { id: "removal-deck-bottom", label: "デッキ下へ戻す", tone: "gold" },
            { id: "removal-mill", label: "デッキ破棄 ×5", tone: "blue" },
            { id: "draw-vfx", label: "ドロー (+2枚)", tone: "blue" },
            { id: "reveal-vfx", label: "カードオープン (×3)", tone: "gold" },
        ],
    },
]

export function toggleVfxTestPanel(forceOpen?: boolean): void {
    const panel = ensureVfxTestPanel()
    if (!panel) return
    const nextOpen = forceOpen ?? panel.classList.contains("hidden")
    panel.classList.toggle("hidden", !nextOpen)
    if (nextOpen) {
        document.getElementById("status-bar")?.classList.remove("menu-open")
        document.getElementById("btn-status-menu")?.setAttribute("aria-expanded", "false")
    }
    const btn = document.getElementById("btn-vfx-studio")
    if (btn) btn.setAttribute("aria-expanded", String(nextOpen))
}

let studioAutoHideTimer: number | null = null
let studioAutoHideEnabled = true

// 演出再生中、テストパネルを一時的に退避して盤面の隅（自分のライフ・バースト枠等）まで完全に視認できるようにする
function flashHideStudioForDemo(kind: string): void {
    if (!studioAutoHideEnabled) return
    const panel = document.getElementById("pc-vfx-studio")
    if (!panel || panel.classList.contains("hidden")) return
    const duration =
        kind === "chain-demo" ? 6200
            : kind === "chain-magic-destroy" ? 4400
                : kind === "chain-summon" ? 4900
                    : kind === "chain-combo" ? 3150
                        : kind.startsWith("ut-") ? 2500
                            : kind.startsWith("burst") ? 2280
                                : kind.startsWith("summon") && kind !== "summon-normal" ? 1600
                                    : kind.startsWith("magic") ? 1400
                                        : 1250
    panel.classList.add("playing-hidden")
    if (studioAutoHideTimer !== null) window.clearTimeout(studioAutoHideTimer)
    studioAutoHideTimer = window.setTimeout(() => {
        panel.classList.remove("playing-hidden")
        studioAutoHideTimer = null
    }, duration)
}

function ensureVfxTestPanel(): HTMLElement | null {
    const host = document.getElementById("game")
    if (!host) return null
    let panel = document.getElementById("pc-vfx-studio") as HTMLElement | null
    if (panel) return panel

    panel = document.createElement("aside")
    panel.id = "pc-vfx-studio"
    panel.className = "pc-vfx-studio hidden"
    panel.setAttribute("aria-label", "バトル演出テストパネル")

    const header = document.createElement("div")
    header.className = "pc-vfx-studio-head"

    const heading = document.createElement("div")
    heading.className = "pc-vfx-studio-title"
    heading.textContent = "演出テスト"

    const sideBtn = document.createElement("button")
    sideBtn.type = "button"
    sideBtn.className = "pc-vfx-studio-mini"
    sideBtn.textContent = "右へ"
    sideBtn.title = "パネルを左右に切り替え"
    sideBtn.addEventListener("click", () => {
        const right = panel!.classList.toggle("dock-right")
        sideBtn.textContent = right ? "左へ" : "右へ"
    })

    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.className = "pc-vfx-studio-close"
    closeBtn.setAttribute("aria-label", "演出テストを閉じる")
    closeBtn.textContent = "×"
    closeBtn.addEventListener("click", () => toggleVfxTestPanel(false))

    header.append(heading, sideBtn, closeBtn)

    // 再生中にパネルを自動退避するスイッチ（左端のライフ・バースト演出を遮らないため既定ON）
    const optBar = document.createElement("label")
    optBar.className = "pc-vfx-studio-opt"
    const chk = document.createElement("input")
    chk.type = "checkbox"
    chk.checked = true
    chk.addEventListener("change", () => {
        studioAutoHideEnabled = chk.checked
        if (!studioAutoHideEnabled) panel!.classList.remove("playing-hidden")
    })
    const optText = document.createElement("span")
    optText.textContent = "再生中だけパネルを隠して全体を見る"
    optBar.append(chk, optText)

    const body = document.createElement("div")
    body.className = "pc-vfx-studio-body"

    for (const sec of STUDIO_SECTIONS) {
        const group = document.createElement("section")
        group.className = "pc-vfx-studio-group"

        const h = document.createElement("h3")
        h.textContent = sec.title
        group.appendChild(h)

        const grid = document.createElement("div")
        grid.className = "pc-vfx-studio-grid"
        for (const item of sec.items) {
            const b = document.createElement("button")
            b.type = "button"
            b.className = `pc-vfx-studio-btn${item.tone ? ` tone-${item.tone}` : ""}`
            b.dataset.vfxDemo = item.id
            b.textContent = item.label
            b.addEventListener("click", () => {
                flashHideStudioForDemo(item.id)
                previewBattleVfx(item.id)
            })
            grid.appendChild(b)
        }
        group.appendChild(grid)
        body.appendChild(group)
    }

    panel.append(header, optBar, body)
    host.appendChild(panel)
    return panel
}

export function installVfxTestPanel(): void {
    const toggleBtn = document.getElementById("btn-vfx-studio")
    toggleBtn?.addEventListener("click", () => toggleVfxTestPanel())

    const openFromSettings = document.getElementById("btn-open-vfx-studio")
    openFromSettings?.addEventListener("click", () => {
        document.getElementById("display-settings")?.classList.add("hidden")
        document.getElementById("btn-display-settings")?.setAttribute("aria-expanded", "false")
        toggleVfxTestPanel(true)
    })
}

// renderer.ts の render() 末尾（フィールドDOM描画完了後）から毎回呼ぶ
export function syncBattleVfx(view: GameView, newEvents: GameEvent[]): void {
    const allInsts = collectFieldInstances(view)
    const currentFieldIds = new Set(allInsts.map((x) => x.inst.instanceId))
    const currentRestedIds = new Set(allInsts.filter((x) => x.inst.isRested).map((x) => x.inst.instanceId))
    const currentBattleKey = view.battle ? `${view.turn}:${view.battle.attackerInstanceId}` : null
    const currentBlockerId = view.battle?.blockerInstanceId ?? null

    const isNewMatch =
        !snap.initialized ||
        (view.turn === 1 && snap.turn > 1) ||
        view.log.length < snap.logLen

    if (isNewMatch) {
        const rects = captureCardRects(allInsts)
        snap = {
            initialized: true,
            turn: view.turn,
            phase: view.phase,
            logLen: view.log.length,
            fieldIds: currentFieldIds,
            restedIds: currentRestedIds,
            battleKey: currentBattleKey,
            blockerId: currentBlockerId,
            cardRects: rects,
        }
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
        let keywordShownThisFrame = false
        const queue: VfxQueueStep[] = []
        // 破壊された個体の直前座標を同フレーム内の「破壊時効果」でも使えるよう記憶しておく
        const destroyedOrigins = new Map<string, { x: number; y: number }>()
        const markDerived = (): boolean => queue.length > 0

        // effect イベントの logAt から直後のログ1行目を要約として拾う
        const extractLogDetail = (logAt: number): string | undefined => {
            const first = view.logTotal - view.log.length
            const idx = Math.max(0, logAt - first)
            const line = view.log[idx]
            if (!line) return undefined
            const trimmed = line.trim()
            return trimmed.length > 34 ? `${trimmed.slice(0, 33)}…` : trimmed
        }

        // 1. 新規召喚・配置の検出（エースはカットイン、通常召喚・配置も着地演出としてキューに載せる）
        const newlyEntered = allInsts.filter((item) => !snap.fieldIds.has(item.inst.instanceId))
        if (newlyEntered.length > 0) {
            const manualCovers = getAllDeckCoverIds()
            let aceCandidate: { item: (typeof newlyEntered)[number]; card: CardData; spec: SignatureSpec } | null = null
            const normalEntered: Array<{ item: (typeof newlyEntered)[number]; card: CardData; color: Color }> = []
            for (const item of newlyEntered) {
                const card = master(item.inst.cardId)
                const spec = resolveAceSpec(card, manualCovers)
                const color = primaryColorOf(item.inst, card)
                if (spec !== null && (!aceCandidate || card.cost >= aceCandidate.card.cost)) {
                    aceCandidate = { item, card, spec }
                } else {
                    normalEntered.push({ item, card, color })
                }
            }
            if (aceCandidate && mode === "on") {
                const c = aceCandidate.card
                const bp = c.type === "spirit" || c.type === "ultimate" ? effectiveBp(view, aceCandidate.item.pid, aceCandidate.item.inst) : null
                const isMine = aceCandidate.item.pid === view.you
                const c1 = primaryColorOf(aceCandidate.item.inst, c)
                const c2 = secondaryColorOf(aceCandidate.item.inst, c)
                const spec = aceCandidate.spec
                const instId = aceCandidate.item.inst.instanceId
                queue.push({
                    badge: "召喚",
                    label: c.name,
                    tone: "gold",
                    holdMs: 1350,
                    run: () => {
                        playLandingPulse(instId, c1, true)
                        showAceSummonCutin(c, c1, c2, bp, spec, isMine ? "あなたの召喚" : "相手の召喚", isMine)
                    },
                })
                majorCutinShown = true
            }
            for (const entry of normalEntered) {
                const instId = entry.item.inst.instanceId
                const isNexus = entry.card.type === "nexus"
                queue.push({
                    badge: isNexus ? "配置" : "召喚",
                    label: entry.card.name,
                    tone: isNexus ? "blue" : "gold",
                    holdMs: 560,
                    derived: markDerived(),
                    run: () => playLandingPulse(instId, entry.color, false),
                })
            }
        }

        // 2. アタック宣言の検出
        if (currentBattleKey !== null && currentBattleKey !== snap.battleKey) {
            const attackerPid = view.turnPlayer
            const atkInst = view.battle
                ? (view.players[attackerPid].field.spirits.find((s) => s.instanceId === view.battle!.attackerInstanceId)
                    ?? view.players[attackerPid].field.ultimates.find((s) => s.instanceId === view.battle!.attackerInstanceId))
                : undefined
            const atkName = atkInst ? master(atkInst.cardId).name : "アタック宣言"
            queue.push({
                badge: "アタック",
                label: atkName,
                tone: "crimson",
                holdMs: 920,
                run: () => playAttackDeclaration(view, mode),
            })
            majorCutinShown = true
        }

        // 3. ブロック宣言・BP激突の検出
        if (currentBlockerId !== null && currentBlockerId !== snap.blockerId) {
            queue.push({
                badge: "ブロック",
                label: "BP激突",
                tone: "gold",
                holdMs: 980,
                run: () => playBlockClash(view, mode),
            })
            majorCutinShown = true
        }

        // 4. ゲームイベント別演出を発生順にキュー積載（マジック→破壊→破壊時効果→ドロー等の派生連鎖を順番に可視化）
        const hasNonDrawEvents = newEvents.some((e) => e.type !== "draw") || queue.length > 0
        for (const ev of newEvents) {
            const isMine = ev.pid === view.you
            switch (ev.type) {
                case "magic": {
                    const card = ev.cardId ? master(ev.cardId) : null
                    const isCounter = ev.timing === "triggerCounter"
                    queue.push({
                        badge: isCounter ? "Tカウンター" : ev.timing === "flash" ? "フラッシュ" : "マジック",
                        label: ev.cardName,
                        detail: extractLogDetail(ev.logAt),
                        tone: isCounter ? "blue" : "gold",
                        holdMs: 1200,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playMagicCastVfx(card, ev.cardName, ev.timing, isMine, mode, false),
                    })
                    majorCutinShown = true
                    break
                }
                case "burst": {
                    const card = ev.cardId ? master(ev.cardId) : null
                    queue.push({
                        badge: "バースト",
                        label: ev.cardName,
                        tone: "crimson",
                        holdMs: 2050,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playBurstActivationVfx(card, ev.cardName, isMine, mode),
                    })
                    majorCutinShown = true
                    break
                }
                case "burstMagicEffect": {
                    const card = master(ev.cardId)
                    queue.push({
                        badge: "バースト効果",
                        label: ev.cardName,
                        detail: extractLogDetail(ev.logAt),
                        tone: "gold",
                        holdMs: 1200,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playMagicCastVfx(card, ev.cardName, ev.timing, isMine, mode, true),
                    })
                    majorCutinShown = true
                    break
                }
                case "uTrigger": {
                    const hitCount = ev.placed.filter((p) => p.hit === "hit").length
                    const verdictTag = ev.guarded ? "ガード" : hitCount > 0 ? "ヒット" : "不発"
                    queue.push({
                        badge: "Uトリガー",
                        label: `${ev.ultimateName}（${verdictTag}）`,
                        tone: ev.guarded ? "blue" : hitCount > 0 ? "gold" : "neutral",
                        holdMs: 2560,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playUltimateTriggerVfx(ev.ultimateName, ev.ultimateCost, ev.placed, isMine, mode, ev.guarded === true),
                    })
                    majorCutinShown = true
                    break
                }
                case "destroy": {
                    const origin = resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
                    if (origin) {
                        if (ev.instanceId) destroyedOrigins.set(ev.instanceId, origin)
                        const vanish = ev.vanish === true
                        queue.push({
                            badge: vanish ? "消滅" : "破壊",
                            label: ev.cardName,
                            tone: vanish ? "blue" : "crimson",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => playDestroyVfx(origin, ev.cardName, vanish),
                        })
                    }
                    break
                }
                case "returnToHand": {
                    const origin = resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
                    if (origin) {
                        queue.push({
                            badge: "手札戻し",
                            label: ev.cardName,
                            tone: "blue",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => playBounceToHandVfx(origin, ev.cardName, isMine),
                        })
                    }
                    break
                }
                case "returnToDeck": {
                    const origin = resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
                    if (origin) {
                        queue.push({
                            badge: ev.position === "top" ? "デッキ上" : "デッキ下",
                            label: ev.cardName,
                            tone: "gold",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => playReturnToDeckVfx(origin, ev.cardName, isMine, ev.position),
                        })
                    }
                    break
                }
                case "mill": {
                    if (ev.cardIds.length > 0) {
                        const cnt = ev.cardIds.length
                        queue.push({
                            badge: "デッキ破棄",
                            label: `${isMine ? "自分" : "相手"} ${cnt}枚`,
                            tone: "blue",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => playDeckMillVfx(isMine, cnt),
                        })
                    }
                    break
                }
                case "lifeDamage": {
                    if (ev.amount > 0) {
                        const amt = ev.amount
                        queue.push({
                            badge: "ライフ",
                            label: `${isMine ? "自分" : "相手"} -${amt}`,
                            tone: "crimson",
                            holdMs: 800,
                            derived: markDerived(),
                            run: () => playLifeDamageVfx(view, ev.pid, amt),
                        })
                    }
                    break
                }
                case "draw": {
                    if (ev.count > 0) {
                        // ドローステップの通常1枚ドロー単発は静かに流し、効果や複数枚ドロー・派生チェーンではキューに載せる
                        const isPlainTurnDraw = !hasNonDrawEvents && ev.count === 1 && view.phase === "draw"
                        if (!isPlainTurnDraw) {
                            const cnt = ev.count
                            queue.push({
                                badge: "ドロー",
                                label: `${isMine ? "自分" : "相手"} +${cnt}枚`,
                                tone: "blue",
                                holdMs: 720,
                                derived: markDerived(),
                                run: () => playDrawVfx(isMine, cnt),
                            })
                        }
                    }
                    break
                }
                case "reveal": {
                    if (ev.cardIds.length > 0) {
                        const ids = [...ev.cardIds]
                        queue.push({
                            badge: "オープン",
                            label: `${isMine ? "自分" : "相手"} ${ids.length}枚公開`,
                            tone: "gold",
                            holdMs: 1180,
                            derived: markDerived(),
                            run: () => playRevealCardsVfx(ids, isMine),
                        })
                    }
                    break
                }
                case "effect": {
                    const heading = ev.heading ?? ""
                    const meta = classifyEffectEvent(heading, ev.trigger)
                    // 【強襲】はコスト（ネクサス疲労）を払って解決した瞬間に下の専用検出でネクサス→スピリットのエネルギー移送を出すため、
                    // 発動確認／コスト選択の段階では演出を出さない
                    if (meta.kw === "kyoshu") {
                        break
                    }
                    if (meta.kw) keywordShownThisFrame = true
                    const detail = extractLogDetail(ev.logAt)
                    const fallbackOrigin = ev.instanceId ? (destroyedOrigins.get(ev.instanceId) ?? null) : null
                    const isPlateEffect =
                        meta.badge === "破壊時効果" ||
                        meta.badge === "消滅時効果" ||
                        meta.badge === "召喚時効果" ||
                        !ev.instanceId ||
                        !cardElementById(ev.instanceId)
                    queue.push({
                        badge: meta.badge,
                        label: ev.cardName,
                        detail,
                        tone: meta.tone,
                        holdMs: isPlateEffect ? 1150 : 880,
                        derived: markDerived(),
                        run: () => { playCardEffectTrigger(view, ev, mode, detail, fallbackOrigin) },
                    })
                    break
                }
                default:
                    break
            }
        }

        // 4.5 【強襲】のコスト支払い完了検出：新たに疲労したネクサス＋同じ陣営の【強襲】スピリット回復が起きた瞬間に
        //     そのネクサスから回復したスピリットへエネルギービームを飛ばす
        const newlyRestedNexuses = allInsts.filter(
            (item) => item.kind === "nexus" && item.inst.isRested && !snap.restedIds.has(item.inst.instanceId),
        )
        if (newlyRestedNexuses.length > 0) {
            const addedLogText = view.log.length > snap.logLen ? view.log.slice(snap.logLen).join("\n") : ""
            for (const nex of newlyRestedNexuses) {
                const refreshedKyoshu = allInsts.find(
                    (item) =>
                        item.pid === nex.pid &&
                        (item.kind === "spirit" || item.kind === "ultimate") &&
                        !item.inst.isRested &&
                        spiritHasKeyword(view, item.pid, item.inst, "kyoshu") &&
                        (snap.restedIds.has(item.inst.instanceId) ||
                            view.battle?.attackerInstanceId === item.inst.instanceId ||
                            addedLogText.includes("回復")),
                )
                if (refreshedKyoshu) {
                    const spCard = master(refreshedKyoshu.inst.cardId)
                    const nexCard = master(nex.inst.cardId)
                    const isMine = refreshedKyoshu.pid === view.you
                    queue.push({
                        badge: "強襲",
                        label: spCard.name,
                        detail: `${nexCard.name}を疲労させて回復`,
                        tone: "crimson",
                        holdMs: 960,
                        derived: markDerived(),
                        run: () => playKeywordVfx("kyoshu", spCard.name, isMine, mode, refreshedKyoshu.inst.instanceId, "【強襲】", nex.inst.instanceId),
                    })
                    keywordShownThisFrame = true
                    break
                }
            }
        }

        // 5. ログ差分から、個別 effect イベントを経由しないキーワード発動（【呪撃】【光芒】【超覚醒】【転召】【氷壁】【分身】【神速】等）を拾う
        if (!keywordShownThisFrame && view.log.length > snap.logLen) {
            const addedLogs = view.log.slice(snap.logLen)
            for (const line of addedLogs) {
                // 不発メッセージは演出を出さない
                if (line.includes("いなかった") || line.includes("しなかった") || line.includes("できなかった") || line.includes("持たない")) continue
                const kw = detectKeywordFromText(line)
                if (!kw || PASSIVE_KEYWORDS.has(kw) || kw === "kyoshu") continue
                const myName = view.players[view.you].name
                const actorIsMine = myName ? line.includes(myName) : view.turnPlayer === view.you
                const srcName = line.split(/[：:の]/)[0]?.replace(/【[^】]+】/g, "").trim() || KEYWORDS[kw].label
                queue.push({
                    badge: KEYWORDS[kw].label,
                    label: srcName,
                    tone: kw === "soku" || kw === "bofu" ? "green" : kw === "fushi" || kw === "jugeki" ? "purple" : "gold",
                    holdMs: 900,
                    derived: markDerived(),
                    run: () => playKeywordVfx(kw, srcName, actorIsMine, mode),
                })
                keywordShownThisFrame = true
                break
            }
        }

        if (queue.length > 0) {
            enqueueVfxSteps(queue, false)
        }

        // 6. ターン切替 / アタックステップ突入帯（重要カットインと重ならないときのみ）
        if (mode === "on" && !majorCutinShown && queue.length === 0) {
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
        restedIds: currentRestedIds,
        battleKey: currentBattleKey,
        blockerId: currentBlockerId,
        cardRects: captureCardRects(allInsts),
    }
}
