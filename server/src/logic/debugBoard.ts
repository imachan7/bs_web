// デバッグ用の盤面差し替え（2026-08-16 ユーザー要望）。
//
// 「盤面と手札と相手のカードを用意して、実際に動かして確かめたい」ための仕組み。
// **ローカル実行時だけ**有効にする（公開サーバーで他人の対戦を書き換えられないようにするため。
// 有効判定は server/src/index.ts 側）。
//
// 進行中のゲームの状態を、渡された盤面で上書きする。対戦画面は既存のものをそのまま使えるよう、
// 状態の形だけを差し替えて通常の配信（broadcastState）に載せる。
import { nexusKindRules } from "../../../shared/rules/grandwalker"
import { currentLevel } from "../../../shared/rules/level"
import { CARD_DB, createInstance, getCard } from "./GameState"
import { refreshLevelAsOverrides } from "./EffectModules"
import { attachBrave } from "./brave"
import { recordTimed } from "./state/continuous"
import { clearDeckFaceUp } from "./zones/deckFaceUp"
import type { CardData, CardInstance, GameState, Phase, PlayerId } from "../type"

// 場に置く1体の指定。cores を省略するとLv1に必要なコア数（最低でも1個）
export type DebugBraveSpec = string | { cardId: string; slot?: "left" | "right" | "single"; sharedKey?: string }
export interface DebugInstance {
    cardId: string
    cores?: number
    isRested?: boolean
    heavyRested?: boolean
    kourinOrigins?: string[] // 煌臨元カード（先頭が一番上）
    underCards?: string[] // 下に裏向きで置いたカード（【毒刃】など）
    deckSideCores?: number // この個体のデッキの横のコア（CB01-X04）
    braves?: DebugBraveSpec[] // 合体させるブレイヴ（スピリット・アルティメット・創界神ネクサス。attachBrave を通すので合体時の誘発も起きる）
    tenshin?: CardInstance["tenshin"] // 【転神】中の状態（画面点検・試作用）
    lentSpiritCards?: string[] // このターンの間、効果とシンボルを得ているスピリットカード（SJ19-02 の画面点検用）
}

export interface DebugPlayerBoard {
    name?: string
    life?: number
    reserve?: number
    trashCores?: number
    hand?: string[]
    deck?: string[] // 先頭がデッキトップ。**省略時は現状維持**（引くカードを固定したいときだけ書く）
    trashCards?: string[]
    excludedCards?: string[] // 除外ゾーン（#1717 の表示確認用）
    deckFaceUp?: number[] // デッキの中で表向きの位置（0始まり。deck と一緒に書く）
    tegamoto?: string[]
    tegamotoFaceDown?: string[]
    kimeraCards?: string[]
    burst?: string | null // セットしておくバーストのカードID（null で外す）
    soulCore?: "reserve" | "trash" | "life" | null // ソウルコアの位置（省略時は現状維持。life は【封印中】の表示確認用、null で無し）
    field?: {
        spirits?: DebugInstance[]
        ultimates?: DebugInstance[]
        nexuses?: DebugInstance[]
        grandwalkers?: DebugInstance[]
    }
}

export interface DebugBoard {
    turn?: number
    turnPlayer?: PlayerId
    phase?: Phase
    swappedStepsPid?: PlayerId | null
    players?: Partial<Record<PlayerId, DebugPlayerBoard>>
    debugCards?: CardData[] // 点検用の仮カード（ローカル DEBUG_TOOLS 専用）
}

const PHASES: Phase[] = ["start", "core", "draw", "refresh", "main", "attack", "end"]

// そのカードのLv1に必要なコア数（levels[0].cores。最低1個。配置のときにコアを置けない種類は0個）
function defaultCores(cardId: string): number {
    if (!nexusKindRules(cardId).coresMovable) return 0
    const lv1 = getCard(cardId).levels?.[0]
    return Math.max(1, lv1?.cores ?? 1)
}

// 存在しない cardId を弾く（打ち間違いを黙って通すと、盤面が静かに欠ける）
function checkCardIds(ids: string[] | undefined, where: string): string | null {
    for (const id of ids ?? []) {
        try {
            getCard(id)
        } catch {
            return `${where}に存在しないカードIDがあります: ${id}`
        }
    }
    return null
}

function toInstances(specs: DebugInstance[] | undefined, turn: number): CardInstance[] {
    return (specs ?? []).map((spec) => {
        const inst = createInstance(spec.cardId, turn, spec.cores ?? defaultCores(spec.cardId))
        if (spec.isRested || spec.heavyRested) inst.isRested = true
        if (spec.heavyRested) inst.heavyRested = true
        if (spec.kourinOrigins) inst.kourinOrigins = [...spec.kourinOrigins]
        if (spec.underCards) inst.underCards = [...spec.underCards]
        if (spec.deckSideCores !== undefined) inst.deckSideCores = spec.deckSideCores
        if (spec.tenshin !== undefined) inst.tenshin = { ...spec.tenshin }
        return inst
    })
}

// 盤面を適用する。問題があればエラーメッセージ、成功なら null を返す。
// **指定した項目だけ**を上書きする（省略した項目は現状のまま）
export function applyDebugBoard(state: GameState, board: DebugBoard): string | null {
    for (const c of board.debugCards ?? []) CARD_DB.set(c.cardId, c)
    if (board.phase !== undefined && !PHASES.includes(board.phase)) {
        return `不明なフェーズです: ${board.phase}`
    }
    if (board.turnPlayer !== undefined && board.turnPlayer !== "p1" && board.turnPlayer !== "p2") {
        return `不明な手番です: ${String(board.turnPlayer)}`
    }
    if (board.swappedStepsPid !== undefined && board.swappedStepsPid !== null && board.swappedStepsPid !== "p1" && board.swappedStepsPid !== "p2") {
        return `不明な入れ替え対象です: ${String(board.swappedStepsPid)}`
    }
    const braveCardIdOf = (b: DebugBraveSpec): string => (typeof b === "string" ? b : b.cardId)
    // 先に**全部**検証してから書き込む（途中で失敗して盤面が半端に壊れるのを防ぐ）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const spec = board.players?.[pid]
        if (!spec) continue
        for (const [zone, ids] of [
            ["手札", spec.hand],
            ["デッキ", spec.deck],
            ["トラッシュ", spec.trashCards],
            ["除外", spec.excludedCards],
            ["手元", spec.tegamoto],
            ["裏向きの手元", spec.tegamotoFaceDown],
            ["フィールドに置いたカード", spec.kimeraCards],
            ["バースト", spec.burst ? [spec.burst] : undefined],
        ] as const) {
            const err = checkCardIds(ids, `${pid}の${zone}`)
            if (err) return err
        }
        const err =
            checkCardIds(spec.field?.spirits?.map((s) => s.cardId), `${pid}のフィールド（スピリット）`) ??
            checkCardIds(spec.field?.spirits?.flatMap((s) => (s.braves ?? []).map(braveCardIdOf)), `${pid}のフィールド（ブレイヴ）`) ??
            checkCardIds(spec.field?.spirits?.flatMap((s) => s.lentSpiritCards ?? []), `${pid}のフィールド（得ているカード）`) ??
            checkCardIds(spec.field?.ultimates?.map((s) => s.cardId), `${pid}のフィールド（アルティメット）`) ??
            checkCardIds(spec.field?.ultimates?.flatMap((s) => (s.braves ?? []).map(braveCardIdOf)), `${pid}のフィールド（ブレイヴ）`) ??
            checkCardIds(spec.field?.nexuses?.map((s) => s.cardId), `${pid}のフィールド（ネクサス）`) ??
            checkCardIds(spec.field?.grandwalkers?.map((s) => s.cardId), `${pid}のフィールド（創界神ネクサス）`) ??
            checkCardIds(spec.field?.grandwalkers?.flatMap((s) => (s.braves ?? []).map(braveCardIdOf)), `${pid}のフィールド（ブレイヴ）`)
        if (err) return err
        // 置き場を取り違えると、種類の決まりが外れた盤面になる
        for (const zone of ["nexuses", "grandwalkers"] as const) {
            const wrong = spec.field?.[zone]?.find((s) => nexusKindRules(s.cardId).zone !== zone)
            if (wrong) return `${pid}のフィールド（${zone}）に置けないカードがあります: ${wrong.cardId}`
        }
        for (const [label, v] of [
            ["ライフ", spec.life],
            ["リザーブ", spec.reserve],
            ["トラッシュのコア", spec.trashCores],
        ] as const) {
            if (v !== undefined && (!Number.isFinite(v) || v < 0)) return `${pid}の${label}が不正です: ${String(v)}`
        }
    }

    if (board.turn !== undefined) state.turn = board.turn
    if (board.turnPlayer !== undefined) state.turnPlayer = board.turnPlayer
    if (board.phase !== undefined) state.phase = board.phase
    // 差し替えの前に、進行中の割り込み・バトルを畳む（古い選択待ちが残ると操作できなくなる）
    state.pendingChoice = null
    state.resumeStack = []
    state.battle = null
    state.isFlashTiming = false
    state.priorityPlayer = state.turnPlayer
    state.winner = null
    if (board.swappedStepsPid !== undefined) state.swappedStepsPid = board.swappedStepsPid

    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const spec = board.players?.[pid]
        if (!spec) continue
        const p = state.players[pid]
        if (spec.name !== undefined) p.name = spec.name
        if (spec.life !== undefined) p.life = spec.life
        if (spec.reserve !== undefined) p.reserve = spec.reserve
        if (spec.trashCores !== undefined) p.trashCores = spec.trashCores
        if (spec.soulCore !== undefined) p.soulCore = spec.soulCore === null ? null : { zone: spec.soulCore }
        if (spec.hand !== undefined) p.hand = [...spec.hand]
        if (spec.deck !== undefined) {
            p.deck = [...spec.deck]
            clearDeckFaceUp(p)
        }
        if (spec.trashCards !== undefined) p.trashCards = [...spec.trashCards]
        if (spec.excludedCards !== undefined) p.excludedCards = [...spec.excludedCards]
        if (spec.deckFaceUp !== undefined) {
            const valid = [...new Set(spec.deckFaceUp.filter((i) => Number.isInteger(i) && i >= 0 && i < p.deck.length))].sort((a, b) => a - b)
            if (valid.length === 0) delete p.deckFaceUp
            else p.deckFaceUp = valid
        }
        if (spec.tegamoto !== undefined) {
            p.tegamoto = [...spec.tegamoto]
        }
        if (spec.tegamotoFaceDown !== undefined) {
            p.tegamotoFaceDown = [...spec.tegamotoFaceDown]
        }
        if (spec.kimeraCards !== undefined) {
            p.kimeraCards = [...spec.kimeraCards]
        }
        if (spec.burst !== undefined) {
            p.burst = spec.burst
            p.burstSet = spec.burst !== null
            delete p.burstRevealedCardId
        }
        if (spec.field !== undefined) {
            p.field.spirits = toInstances(spec.field.spirits, state.turn)
            p.field.ultimates = toInstances(spec.field.ultimates, state.turn)
            p.field.nexuses = toInstances(spec.field.nexuses, state.turn)
            p.field.grandwalkers = toInstances(spec.field.grandwalkers, state.turn)
            p.field.combinedBraves = []
            const sharedBraves = new Map<string, CardInstance>()
            const attachDebugBrave = (host: CardInstance, b: DebugBraveSpec): void => {
                const cardId = braveCardIdOf(b)
                const slot = typeof b === "string" ? undefined : b.slot
                const key = typeof b === "string" ? undefined : b.sharedKey
                const existing = key !== undefined ? sharedBraves.get(key) : undefined
                const inst = existing ?? createInstance(cardId, state.turn, 0)
                if (key !== undefined && !existing) sharedBraves.set(key, inst)
                attachBrave(state, pid, host, inst, slot !== undefined ? { slot } : undefined)
            }
            ;(spec.field.spirits ?? []).forEach((s, i) => {
                for (const b of s.braves ?? []) attachDebugBrave(p.field.spirits[i]!, b)
            })
            ;(spec.field.ultimates ?? []).forEach((s, i) => {
                for (const b of s.braves ?? []) attachDebugBrave(p.field.ultimates[i]!, b)
            })
            ;(spec.field.grandwalkers ?? []).forEach((s, i) => {
                for (const b of s.braves ?? []) attachDebugBrave(p.field.grandwalkers[i]!, b)
            })
        }
        // このターン限定の効果は盤面と噛み合わなくなるので落とす
        p.turnVirtualInstances = []
        p.gameVirtualInstances = []
        delete p.tempHandKeywordGrants
        if (spec.field?.spirits) {
            spec.field.spirits.forEach((s, i) => {
                const host = p.field.spirits[i]
                if (!host || !s.lentSpiritCards?.length) return
                const hostLevel = currentLevel(host).level
                for (const cardId of s.lentSpiritCards) {
                    const c = getCard(cardId)
                    const v = createInstance(cardId, state.turn, 0)
                    v.lentSpiritHostId = host.instanceId
                    v.lentHostLevel = hostLevel
                    p.turnVirtualInstances.push(v)
                    if (c.symbol.length > 0) {
                        recordTimed(state, {
                            ownerPid: pid,
                            target: { kind: "instance", instanceId: host.instanceId },
                            until: "turn",
                            sourceCardId: host.cardId,
                            sourceInstanceId: v.instanceId,
                            content: c.symbol.map((color) => ({ type: "symbolAdd" as const, color })),
                        })
                    }
                }
            })
        }
    }
    refreshLevelAsOverrides(state)
    state.log.push("【デバッグ】盤面を差し替えました。")
    return null
}
