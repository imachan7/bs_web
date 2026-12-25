// 操作の突き合わせ監査（audit-client-server-parity.ts）で使う盤面と場面の共通ビルダー
import { placeNexusOnField } from "../server/src/logic/nexusZone"
import { createGame, createInstance } from "../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../server/src/logic/EffectModules"
import { loadAllCards } from "../data/loadCards"
import type { Color, GameState, Phase, PlayerId } from "../server/src/type"

export interface AuditCardRow {
    cardId: string
    name: string
    type?: string
    colors?: Color[]
    cost?: number
    symbol?: Color[]
    flash?: boolean
    family?: string[]
    levels?: { level?: number; cores?: number; bp?: number }[]
    effects?: Record<string, unknown>[]
}

export const ALL_AUDIT_CARDS = loadAllCards() as unknown as AuditCardRow[]
export const ALL_AUDIT_CARD_IDS = ALL_AUDIT_CARDS.map((c) => c.cardId)

export interface Situation {
    label: string
    phase: Phase
    ownTurn: boolean
    battle: boolean
    flash: boolean
    priority: boolean
}

export const SITUATIONS: Situation[] = [
    { label: "自分のメインステップ", phase: "main", ownTurn: true, battle: false, flash: false, priority: true },
    { label: "相手のメインステップ", phase: "main", ownTurn: false, battle: false, flash: false, priority: false },
    { label: "自分のアタックステップ・フラッシュ・優先権あり", phase: "attack", ownTurn: true, battle: true, flash: true, priority: true },
    { label: "自分のアタックステップ・フラッシュ・優先権なし", phase: "attack", ownTurn: true, battle: true, flash: true, priority: false },
    { label: "相手のアタックステップ・フラッシュ・優先権あり", phase: "attack", ownTurn: false, battle: true, flash: true, priority: true },
    { label: "相手のアタックステップ・フラッシュ・優先権なし", phase: "attack", ownTurn: false, battle: true, flash: true, priority: false },
    { label: "自分のアタックステップ・フラッシュ外", phase: "attack", ownTurn: true, battle: true, flash: false, priority: true },
]

export type SoulCoreLoc = "reserve" | "instance" | "life"

export interface AuditBoardOpts {
    sit: Situation
    candidates: boolean
    soulLoc: SoulCoreLoc
    extraHandCardIds?: string[]
    extraTegamotoCardIds?: string[]
    extraTrashCardIds?: string[]
    supportGrant?: "handBurst" | "trashSummon" | "none"
    fieldCard?: AuditCardRow
}

const SIX_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 6色の軽減シンボルを揃えるための低コスト・単純なスピリットをカードプールから選ぶ
const COLOR_SYMBOL_CARDS: string[] = SIX_COLORS.map((color) => {
    const picked =
        ALL_AUDIT_CARDS.find(
            (c) =>
                c.type === "spirit" &&
                (c.colors ?? []).includes(color) &&
                (c.symbol ?? []).includes(color) &&
                (c.effects ?? []).length === 0,
        ) ??
        ALL_AUDIT_CARDS.find(
            (c) => c.type === "spirit" && (c.colors ?? []).includes(color) && (c.symbol ?? []).includes(color),
        )
    return picked?.cardId ?? "BS01-001"
})

// 【光芒】持ちアタッカー（handBurstEffectGrant の条件用）
const KOBO_ATTACKER_ID =
    ALL_AUDIT_CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).some((e) => e["kind"] === "keyword" && e["keyword"] === "kobo"))?.cardId ??
    "BS01-001"

// 候補あり盤面で場に置く代表的な自分・相手カード（アルティメット・ブレイヴ・ネクサス・【煌臨】/入れ替え対象）
const SAMPLE_ULTIMATE_ID = ALL_AUDIT_CARDS.find((c) => c.type === "ultimate")?.cardId
const SAMPLE_BRAVE_ID = ALL_AUDIT_CARDS.find((c) => c.type === "brave")?.cardId
const SAMPLE_NEXUS_ID = ALL_AUDIT_CARDS.find((c) => c.type === "nexus")?.cardId
const SAMPLE_GODZEX_ID = ALL_AUDIT_CARDS.find((c) => c.type === "spirit" && c.name.includes("ゴッド・ゼクス"))?.cardId
const SAMPLE_JUKKAN5_ID = ALL_AUDIT_CARDS.find((c) => c.type === "spirit" && (c.family ?? []).includes("十冠") && (c.cost ?? 0) >= 5)?.cardId
const SAMPLE_KODO5_ID = ALL_AUDIT_CARDS.find((c) => c.type === "spirit" && (c.family ?? []).includes("光導") && (c.cost ?? 0) >= 5)?.cardId

// 検査対象のプレイヤーは常に p2 に固定する
export const AUDIT_ME: PlayerId = "p2"
export const AUDIT_OPP: PlayerId = "p1"

function maxLevelCores(card: AuditCardRow): number {
    return Math.max(...(card.levels ?? [{ cores: 1 }]).map((l) => l.cores ?? 1), 1)
}

export function buildAuditBoard(tag: string, opts: AuditBoardOpts): { state: GameState; fieldInstanceId: string | null } {
    const state: GameState = createGame(`parity-${tag}`, { p1: "A", p2: "B" }, { p1: "red", p2: "red" })
    const me = AUDIT_ME
    const opp = AUDIT_OPP
    for (const pid of [opp, me] as const) {
        const player = state.players[pid]
        player.deck = Array.from({ length: 40 }, () => "BS01-001")
        player.hand = []
        player.tegamoto = []
        player.trashCards = []
    }
    state.players[me].hand = [...(opts.extraHandCardIds ?? [])]
    state.players[me].tegamoto = [...(opts.extraTegamotoCardIds ?? [])]
    state.players[me].trashCards = [...(opts.extraTrashCardIds ?? [])]

    state.phase = opts.sit.phase
    state.turnPlayer = opts.sit.ownTurn ? me : opp
    state.players[opp].reserve = 20
    state.players[me].reserve = 30
    state.players[me].trashCores = 6

    // バーストもセットしておく（コストにバースト破棄を要求する効果のため）
    state.players[me].burst = "SD06-013"
    state.players[me].burstSet = true
    state.players[me].burstSetThisTurn = false

    let fieldInstanceId: string | null = null
    if (opts.fieldCard) {
        const inst = createInstance(opts.fieldCard.cardId, state.turn, maxLevelCores(opts.fieldCard))
        if (opts.fieldCard.type === "nexus") placeNexusOnField(state.players[me], inst)
        else state.players[me].field.spirits.push(inst)
        fieldInstanceId = inst.instanceId
    }

    if (opts.candidates) {
        // 6色の軽減シンボル（各色1体）
        for (const cid of COLOR_SYMBOL_CARDS) {
            state.players[me].field.spirits.push(createInstance(cid, state.turn, 2))
        }
        // 代表的な相手スピリット・ネクサス
        state.players[opp].field.spirits.push(createInstance("BS01-001", state.turn, 2))
        if (SAMPLE_NEXUS_ID) {
            state.players[me].field.nexuses.push(createInstance(SAMPLE_NEXUS_ID, state.turn, 1))
            state.players[opp].field.nexuses.push(createInstance(SAMPLE_NEXUS_ID, state.turn, 1))
        }
        if (SAMPLE_BRAVE_ID) {
            state.players[me].field.spirits.push(createInstance(SAMPLE_BRAVE_ID, state.turn, 1))
        }
        if (SAMPLE_ULTIMATE_ID) {
            state.players[me].field.spirits.push(createInstance(SAMPLE_ULTIMATE_ID, state.turn, 4))
        }
        for (const extraId of [SAMPLE_GODZEX_ID, SAMPLE_JUKKAN5_ID, SAMPLE_KODO5_ID]) {
            if (extraId) state.players[me].field.spirits.push(createInstance(extraId, state.turn, 3))
        }
    }

    // 支援カードの配置（handBurstEffectGrant / trashSummonGrant）
    if (opts.supportGrant === "handBurst") {
        // BS17-043（Lv2）は【光芒】持ちのアタック中に手札のバースト効果を発揮可能にする
        state.players[me].field.spirits.push(createInstance("BS17-043", state.turn, 3))
    } else if (opts.supportGrant === "trashSummon") {
        // BS31-088（Lv2）は自分のメインステップで呪鬼スピリットのトラッシュ召喚を許可する
        state.players[me].field.spirits.push(createInstance("BS31-088", state.turn, 3))
    }

    // ソウルコアの配置
    if (opts.soulLoc === "reserve") {
        state.players[me].soulCore = { zone: "reserve" }
    } else if (opts.soulLoc === "life") {
        state.players[me].soulCore = { zone: "life" }
    } else {
        const target = state.players[me].field.spirits[0]
        if (target) {
            target.cores = Math.max(target.cores, 2)
            state.players[me].soulCore = { zone: "instance", instanceId: target.instanceId }
        } else {
            const holder = createInstance("BS01-001", state.turn, 2)
            state.players[me].field.spirits.push(holder)
            state.players[me].soulCore = { zone: "instance", instanceId: holder.instanceId }
        }
    }

    refreshLevelAsOverrides(state)

    if (opts.sit.battle) {
        const atkPid: PlayerId = state.turnPlayer
        const atkCardId = opts.supportGrant === "handBurst" && atkPid === me ? KOBO_ATTACKER_ID : "BS01-001"
        const atk = createInstance(atkCardId, state.turn, 3)
        state.players[atkPid].field.spirits.push(atk)
        refreshLevelAsOverrides(state)
        state.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null } as never
    }

    state.isFlashTiming = opts.sit.flash
    state.priorityPlayer = opts.sit.priority ? me : opp
    return { state, fieldInstanceId }
}

// 従来の起動能力監査用（候補あり盤面では全カードを手札・手元・トラッシュに入れる）
export function buildActivatedAuditBoard(card: AuditCardRow, sit: Situation, candidates: boolean): { state: GameState; instanceId: string } {
    const built = buildAuditBoard(card.cardId, {
        sit,
        candidates,
        soulLoc: "reserve",
        fieldCard: card,
        extraHandCardIds: candidates ? [...ALL_AUDIT_CARD_IDS] : [],
        extraTegamotoCardIds: candidates ? [...ALL_AUDIT_CARD_IDS] : [],
        extraTrashCardIds: candidates ? [...ALL_AUDIT_CARD_IDS] : [],
    })
    return { state: built.state, instanceId: built.fieldInstanceId! }
}
