// 概念: 手札・トラッシュの「帳簿」（検査用。BS_DEBUG_CHECKS=1 のときだけ働く）。
// 手札が増える・減る、トラッシュに置かれる処理は何十か所にも分かれていて、どこかで知らせ（notifyHandGained など）を呼び忘れると、
// それをきっかけにする効果やバーストが働かない。効果を1つ解決しきるごとに、実際に動いた枚数と知らせた枚数を突き合わせて、足りない道筋を見つける。
// 2027-01-02、バトルの終わり方で同じ形の抜けが見つかったのを機に作った（ユーザーの依頼「同じように違う経路を通っている例を探して」）
import type { GameState, PlayerId } from "../type"

export type LedgerKind = "handGained" | "handReduced" | "trashGained"
const LABEL: Record<LedgerKind, string> = { handGained: "手札が増えた", handReduced: "手札が減った", trashGained: "トラッシュに置かれた" }
const DEBUG_CHECKS = process.env.BS_DEBUG_CHECKS === "1"
const PIDS = ["p1", "p2"] as const

type Count = Map<string, number>
interface Base {
    state: GameState
    turn: number
    hand: Record<PlayerId, Count>
    trash: Record<PlayerId, Count>
}
let base: Base | null = null
let told: Record<string, number> = {}
let found: string[] = []

const countOf = (ids: readonly string[]): Count => ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<string, number>())
const take = (s: GameState): Base => ({
    state: s,
    turn: s.turn,
    hand: { p1: countOf(s.players.p1.hand), p2: countOf(s.players.p2.hand) },
    trash: { p1: countOf(s.players.p1.trashCards), p2: countOf(s.players.p2.trashCards) },
})
// b にあって a に無い枚数（同じカードどうしは打ち消す）
const more = (a: Count, b: Count): string[] => [...b].flatMap(([id, n]) => Array<string>(Math.max(0, n - (a.get(id) ?? 0))).fill(id))
const settled = (s: GameState): boolean => s.pendingChoice === null && s.resumeStack.length === 0 && (s.declaredBursts?.length ?? 0) === 0 && (s.magicsInUse?.length ?? 0) === 0

// 知らせを出す関数から呼ぶ
export function noteLedger(kind: LedgerKind, pid: PlayerId, count: number): void {
    if (DEBUG_CHECKS) told[`${kind}:${pid}`] = (told[`${kind}:${pid}`] ?? 0) + count
}

// handleAction の入口から呼ぶ。解決待ちの途中でなければ、ここを新しい基準にする（テストが盤面を直接書き換えた分は数えない）
export function openLedger(state: GameState): void {
    if (!DEBUG_CHECKS || (base !== null && base.state === state && !settled(state))) return
    base = take(state)
    told = {}
}

// handleAction の出口から呼ぶ。解決しきったところで突き合わせる
export function closeLedger(state: GameState, action: string): void {
    if (!DEBUG_CHECKS || base === null || state.winner || !settled(state)) return
    const now = take(state)
    for (const pid of PIDS) {
        const moved: Record<LedgerKind, string[]> = {
            handGained: more(base.hand[pid], now.hand[pid]),
            handReduced: more(now.hand[pid], base.hand[pid]),
            trashGained: more(base.trash[pid], now.trash[pid]),
        }
        for (const kind of Object.keys(moved) as LedgerKind[]) {
            const ids = moved[kind]
            const n = told[`${kind}:${pid}`] ?? 0
            if (ids.length > n) found.push(`${LABEL[kind]}のに知らせていない：${ids.length}枚のうち${n}枚（${action}・${ids.slice(0, 3).join("・")}。直前のログ：${state.log.slice(-2).join(" / ")}）`)
        }
    }
    base = null
    told = {}
}

// ゲーム全体の再開（BS10-X06 ロロ等）は手札増減の出来事ではないので基準を消す
export function resetLedger(): void {
    base = null
    told = {}
}

export function takeLedger(): string[] {
    const out = found
    found = []
    return out
}
