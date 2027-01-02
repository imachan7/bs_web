// 手札の増減の唯一の口。
// 手札から取り出すときは必ず queueHandReduced を呼び、手札に加えるときは handGainDenial の確認と notifyHandGained を行う。
// 入れ替え（公式 Q1230・Q12302）や提示戻しなど「増えた／減ったことにしない」経路は、理由（noGainReason / noReduceReason）を明示して通す。
// hand.splice / hand.push / hand.pop / hand.shift / hand.unshift を直接書かない（smoke part2498 が server/src/logic 全体を grep して落とす）。
import type { HandGainQuery } from "../../../../shared/rules/handGate"
import type { CardType, Color, GameState, PlayerId } from "../../type"
import { handGainDenial, recordEffectHandGain } from "../handGate"
import { noteLedger } from "../zoneLedger"

export type HandGainNotifier = (
    state: GameState,
    gainerPid: PlayerId,
    count: number,
    effectPid?: PlayerId,
    burstForbiddenFor?: PlayerId,
    cause?: { causePid: PlayerId; causeType?: CardType; causeExtraTypes?: CardType[]; causeColors?: Color[]; causeCardId?: string },
    suppressFieldTriggersFor?: PlayerId,
) => void

let handGainNotifier: HandGainNotifier | null = null

export function registerHandGainNotifier(fn: HandGainNotifier): void {
    handGainNotifier = fn
}

// 破棄・使用・召喚・配置・デッキ戻し・手元置き・カードの下置き等、手札が減る経路すべてから無条件に呼ぶ。
// 同じ効果の中でドロー後に破棄して結果的に枚数が減っていなくても、手札から離れた時点で積む（Q6301・Q6302）
export function queueHandReduced(state: GameState, pid: PlayerId, count = 1): void {
    if (count < 1 || state.winner) return
    noteLedger("handReduced", pid, count)
    ;(state.pendingHandReducedQueue ??= []).push({ pid, count })
}

// 破壊の確定で手札に加わった分（BS33-028-2）の「手札が増えた」出来事を列へ積む。
export function queueHandGained(state: GameState, pid: PlayerId, cause: { causePid: PlayerId; causeType: CardType; causeColors: Color[] }): void {
    noteLedger("handGained", pid, 1)
    ;(state.pendingHandGainedQueue ??= []).push({ pid, count: 1, ...cause })
}

export type HandNoReduceReason =
    | "tempProxy" // 手元召喚の一時写しを取り消す・手元から消費する（手札のカードではない）
    | "revealToInspect" // 公開ゾーンへ一時移動して選ばせ、残りを手札へ戻す（選ばれた分だけ queueHandReduced する）
    | "setup" // デバッグ盤面構築・ゲームやり直し

export type HandNoGainReason =
    | "swap" // 【チェンジ】【換装】などの入れ替え（公式 Q1230・Q12302：手札は増えたことにならない）
    | "restoreRevealed" // 提示しただけのカード・使用不発のカードを元に戻す
    | "tempProxy" // 手元召喚で doSummon へ渡す一時写し（すぐ抜く）
    | "setup" // 初期手札配布・デバッグ盤面構築・ゲームやり直し

export interface HandTakeOpts {
    noReduceReason?: HandNoReduceReason
}

export type AddToHandOpts =
    | {
          noGainReason: HandNoGainReason
      }
    | {
          noGainReason?: undefined
          // handGainDenial の判定に使う問い合わせ。"checked" は呼び出し側で直前に判定済み（候補絞り込みや一括戻り等）
          gate: (HandGainQuery extends infer Q ? (Q extends { pid: PlayerId } ? Omit<Q, "pid"> : never) : never) | "checked"
          // 効果による手札増加上限（recordEffectHandGain）に数えるか（省略時は gate が "checked" でなく cause==="effect" なら true）
          recordEffectGain?: boolean
          // notifyHandGained に渡す追加引数
          effectPid?: PlayerId | undefined
          // 関数なら、手札に加えた後に求める（BS51-024「2枚ドローする。その後、手札が6枚以下のとき」）
          burstForbiddenFor?: PlayerId | (() => PlayerId | undefined) | undefined
          cause?: { causePid: PlayerId; causeType?: CardType; causeExtraTypes?: CardType[]; causeColors?: Color[]; causeCardId?: string } | undefined
          suppressFieldTriggersFor?: PlayerId | undefined
          // 破壊確定後の遅延通知（BS33-028-2 等）
          deferCause?: { causePid: PlayerId; causeType: CardType; causeColors: Color[] } | undefined
          // hand.push の直後・notifyHandGained の直前に走らせる処理（draw のログ・ドロー誘発など）
          beforeNotify?: (() => void) | undefined
      }

// 手札の index のカード1枚を取り出して返す。範囲外なら null。
// noReduceReason を指定しない限り queueHandReduced を必ず呼ぶ。
export function takeFromHand(state: GameState, pid: PlayerId, index: number, opts?: HandTakeOpts): string | null {
    const hand = state.players[pid].hand
    if (index < 0 || index >= hand.length) return null
    const [cardId] = hand.splice(index, 1)
    if (cardId === undefined) return null
    if (opts?.noReduceReason === undefined) {
        queueHandReduced(state, pid, 1)
    }
    return cardId
}

// 手札から複数位置（重複無視）のカードを取り出し、渡された順で返す。
export function takeManyFromHand(state: GameState, pid: PlayerId, indices: readonly number[], opts?: HandTakeOpts): string[] {
    const hand = state.players[pid].hand
    const seen = new Set<number>()
    const valid: number[] = []
    for (const idx of indices) {
        if (idx >= 0 && idx < hand.length && !seen.has(idx)) {
            seen.add(idx)
            valid.push(idx)
        }
    }
    if (valid.length === 0) return []
    const taken = valid.map((idx) => hand[idx]!)
    for (const idx of [...valid].sort((a, b) => b - a)) {
        hand.splice(idx, 1)
    }
    if (opts?.noReduceReason === undefined) {
        queueHandReduced(state, pid, taken.length)
    }
    return taken
}

// 手札のカードすべてを取り出して返す。
export function takeAllFromHand(state: GameState, pid: PlayerId, opts?: HandTakeOpts): string[] {
    const hand = state.players[pid].hand
    if (hand.length === 0) return []
    const taken = hand.splice(0)
    if (opts?.noReduceReason === undefined) {
        queueHandReduced(state, pid, taken.length)
    }
    return taken
}

// 手札から最初に見つかった cardId 1枚を取り出す。見つかれば true。
export function takeCardFromHand(state: GameState, pid: PlayerId, cardId: string, opts?: HandTakeOpts): boolean {
    const idx = state.players[pid].hand.indexOf(cardId)
    if (idx === -1) return false
    takeFromHand(state, pid, idx, opts)
    return true
}

// 手札にカードを加える。
// noGainReason がある場合は「増えたことにならない」移動として notifyHandGained を呼ばず、
// 入れ替え／提示戻しなら帳簿にだけ印を付ける。
// 通常経路は gate の確認・recordEffectHandGain・notifyHandGained（または deferCause で queueHandGained）を中で行う。
export function addToHand(state: GameState, pid: PlayerId, cardIds: readonly string[], opts: AddToHandOpts): string[] {
    if (cardIds.length === 0) return []
    const hand = state.players[pid].hand
    if (opts.noGainReason !== undefined) {
        hand.push(...cardIds)
        if (opts.noGainReason === "swap" || opts.noGainReason === "restoreRevealed") {
            noteLedger("handGained", pid, cardIds.length)
        }
        return [...cardIds]
    }
    if (opts.gate !== "checked") {
        if (handGainDenial(state, { pid, ...opts.gate } as HandGainQuery) !== null) return []
    }
    hand.push(...cardIds)
    const shouldRecord = opts.recordEffectGain ?? (opts.gate !== "checked" && opts.gate.cause === "effect")
    if (shouldRecord) recordEffectHandGain(state, pid, cardIds.length)
    opts.beforeNotify?.()
    if (opts.deferCause !== undefined) {
        for (let i = 0; i < cardIds.length; i++) {
            queueHandGained(state, pid, opts.deferCause)
        }
    } else {
        handGainNotifier?.(
            state,
            pid,
            cardIds.length,
            opts.effectPid,
            typeof opts.burstForbiddenFor === "function" ? opts.burstForbiddenFor() : opts.burstForbiddenFor,
            opts.cause,
            opts.suppressFieldTriggersFor,
        )
    }
    return [...cardIds]
}

// 使用不発などで抜いた直後のカード1枚を元の位置へ戻す（増減なし）
export function restoreHandCardAt(state: GameState, pid: PlayerId, index: number, cardId: string): void {
    state.players[pid].hand.splice(index, 0, cardId)
}

// 初期配布・やり直し・デバッグ盤面構築で手札を丸ごと置き換える（通知・帳簿なし）
export function setHandForSetup(state: GameState, pid: PlayerId, cardIds: readonly string[]): void {
    state.players[pid].hand = [...cardIds]
}
