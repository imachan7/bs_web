// PC版バトル演出システム
// - 特定スピリット・Xレア・表紙カードの召喚カットイン＋着地衝撃波
// - マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カットイン）
// - バースト発動演出（バースト枠衝撃波＋専用バースト開放カットイン）
// - キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒・転召・不死・連鎖・強化・抜刀・分身等）
// - 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
// - アタック宣言軌跡・ブロックBP激突・ライフダメージ衝撃・ターン/ステップ帯
// サーバー変更なし・クライアントの GameView 差分と GameEvent のみで駆動する

import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId, SoulCoreLocation } from "../../../../server/src/type"
import { KEYWORD_REGISTRY, type KeywordVisualStyle } from "../../../../shared/keywords"
export type { KeywordVisualStyle }
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"

export type VfxMode = "on" | "minimal" | "off"
export type PreviewVfxKind = "summon" | "attack" | "magic" | "burst" | "keyword" | "removal"

export interface SignatureSpec {
    callSign: string
    subtitle: string
    accent?: "gold" | "crimson" | "violet" | "emerald" | "silver" | "amber" | "azure"
    emblem?: string
}

// 代表的な名スピリット・切り札向けの専用称号（上から優先マッチ）
export const SIGNATURE_PATTERNS: ReadonlyArray<{ match: (card: CardData) => boolean; spec: SignatureSpec }> = [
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

export interface KeywordVfxSpec {
    label: string
    caption: string
    color: string
    style: KeywordVisualStyle
}

// KEYWORD_REGISTRY の vfx 付き項目から導出（帯を持たないキーワードは含めない）
export const KEYWORD_VFX_MAP: Partial<Record<Keyword, KeywordVfxSpec>> = Object.fromEntries(
    (Object.keys(KEYWORD_REGISTRY) as Keyword[]).flatMap((id) => {
        const entry = KEYWORD_REGISTRY[id]
        return "vfx" in entry && entry.vfx ? [[id, { label: entry.label, ...entry.vfx }]] : []
    }),
)

// 攻撃宣言の時点で演出を出すキーワード（優先度順）。アタック宣言そのもので効果が出るものだけ。
// 【呪撃】【呪滅撃】（ブロックされてバトルの後）・【聖命】（ライフを減らしたとき）・【光芒】（バトル終了時）などは、
// 持っているだけで出すと発揮していないのに演出が出る（2026-12-02 ユーザー指摘）。発揮したときのログで出す（sync.ts の 5）
// ※【強襲】はコスト（ネクサス疲労）を支払って解決した瞬間に専用検出で発火させるためここには入れない
export const ATTACK_CHECK_KEYWORDS: readonly Keyword[] = [
    "clash",
    "daifunsai",
    "funsai",
    "bofu",
]

// ラベル長降順でログ・見出しからキーワード名を照合するテーブル
export const KEYWORD_LABEL_LOOKUP: ReadonlyArray<{ kw: Keyword; label: string }> = (Object.keys(KEYWORDS) as Keyword[])
    .map((kw) => ({ kw, label: KEYWORDS[kw].label }))
    .sort((a, b) => b.label.length - a.label.length)

export const COLOR_CALLSIGN: Record<Color, string> = {
    red: "紅蓮降臨",
    purple: "冥府顕現",
    green: "疾風飛来",
    white: "白銀起動",
    yellow: "聖域降臨",
    blue: "蒼海顕現",
}

export const COLOR_HEX: Record<Color, string> = {
    red: "#C83B2B",
    purple: "#7C45A8",
    green: "#2F8C4C",
    white: "#C7D0D8",
    yellow: "#D4A63B",
    blue: "#2E75B6",
}

// バースト発動時の6色別ビジュアルパレット（覇王アニメ風の光柱・放射閃光・破片カラー）
export interface BurstColorTheme {
    main: string
    bright: string
    deep: string
    mid: string
    stripe: string
    callSign: string
}

export const BURST_COLOR_THEME: Record<Color, BurstColorTheme> = {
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

export interface CachedCardRect {
    x: number
    y: number
    w: number
    h: number
    color: Color
    name: string
    pid: PlayerId
}

export interface CardStateSnap {
    cores: number
    lv: number
    bp: number | null
    rested: boolean
    heavyRested: boolean
}

export interface VfxSnapshot {
    initialized: boolean
    turn: number
    phase: string
    logLen: number
    fieldIds: Set<string>
    restedIds: Set<string>
    cardStates: Map<string, CardStateSnap>
    pendingChoiceKey: string | null
    pendingChoiceIsEffect: boolean
    battleKey: string | null
    blockerId: string | null
    cardRects: Map<string, CachedCardRect>
    burstSet: Record<PlayerId, boolean>
    burstCardId: Record<PlayerId, string | null>
    burstRevealed: Record<PlayerId, boolean>
    trashLen: Record<PlayerId, number>
    soulCore: Record<PlayerId, SoulCoreLocation | null>
}

export const snap: { current: VfxSnapshot } = {
    current: {
        initialized: false,
        turn: 0,
        phase: "",
        logLen: 0,
        fieldIds: new Set(),
        restedIds: new Set(),
        cardStates: new Map(),
        pendingChoiceKey: null,
        pendingChoiceIsEffect: false,
        battleKey: null,
        blockerId: null,
        cardRects: new Map(),
        burstSet: { p1: false, p2: false },
        burstCardId: { p1: null, p2: null },
        burstRevealed: { p1: false, p2: false },
        trashLen: { p1: 0, p2: 0 },
        soulCore: { p1: null, p2: null },
    },
}

export const activeCutinTimer: { current: number | null } = { current: null }
export const activeAttackRibbonTimer: { current: number | null } = { current: null }
export const activePhaseRibbonTimer: { current: number | null } = { current: null }
export const activeKeywordBannerTimer: { current: number | null } = { current: null }

// ---------------------------------------------------------------------------
