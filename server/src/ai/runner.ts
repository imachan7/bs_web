// 対戦中の AI を動かすループ。
//
// 人間が1手打つ → 配信 → ここが呼ばれ、AI が打てる手が無くなるまで1手ずつ進める。
// 1手ごとに間隔を空けて配信するので、人間側の画面では AI の手が順に流れて見える。
//
// 無限ループへの備えを3つ持つ:
//   1. サーバーに弾かれた手は覚えて避ける（同じ手を選び続けて止まるのを防ぐ）
//   2. 同じ盤面で同じ手を打ちすぎない（#1949。断ると元の選択に戻る形など、
//      弾かれはしないが盤面が進まない手を選び続けるのを防ぐ）。自分から始めた手は相手の手番を挟んでも覚えておく
//   3. 1回の起動で打てる手数に上限を置く（超えたら AI を降参させて対戦を終わらせる）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, GameState, PlayerId, PlayerState } from "../type"
import { handleAction } from "../logic/GameEngine"
import { decideAiAction, moveKey, type AiMove } from "./index"
import type { AiPolicy } from "./policy"

// 1手ごとの間隔。人間側が AI の動きを1手ずつ追えるだけの間を空ける。
// BS_AI_DELAY_MS で上書きできる（E2E を待たせないため。0 にすれば間を空けずに指す）
const configuredDelay = Number(process.env.BS_AI_DELAY_MS)
export const AI_STEP_DELAY_MS = Number.isFinite(configuredDelay) && configuredDelay >= 0 ? configuredDelay : 450

// 1回の起動で AI が打てる手数の上限。
// 「打っても盤面が進まない手」を選び続けたときに、サーバーを回し続けないための安全弁。
// 通常の1ターンは多くても数十手なので、これに掛かる時点で AI かエンジンの異常
const MAX_ACTIONS_PER_PUMP = 400

// 連続で弾かれた手をこの数だけ覚える。これを超えたら打ち切る
const MAX_CONSECUTIVE_ERRORS = 8

export interface AiPumpOptions {
    // ルームがまだ生きているか（相手が切断したら false を返して AI を止める）
    isActive: () => boolean
    // AI が1手打つたびに呼ぶ。実装は両者への状態配信
    onStateChanged: () => void
    // AI が異常で打ち切ったときの通知（対戦ログではなくサーバーログ向け）
    onGiveUp?: (message: string, stack?: string) => void
    // テストから同期実行するためのフック。既定は setTimeout（実対戦）
    delayMs?: number
}

// ---- 同じ所を回り続けないための記録（#1949） ----
// 「効果コストの支払いを断ると盤面が変わらず元の選択に戻る」ような形では、
// AI が同じカードを選び直して同じ所を回り続け、1手番で400手を超えて降参した。
// 弾かれた手の記録（rejected）は1手通ると消えるので、それとは別に、
// 手を打つ前の盤面と打った手の組をこの起動の間だけ数え、同じ盤面で同じ手を
// MAX_SAME_MOVE 回打ったら避けて次の候補にする。
//
// 盤面の写しに入れるのは、両者の手札・場・コア・デッキ枚数・ステップ・選択待ち内容。
// ログ・通し番号（eventSeq・soulCorePlacedSeq 等）・ターン中の記録（召喚回数等）は
// 入れない。回るたびに増える欄を入れると、同じ所に戻っても別盤面に見えて検出できない。
// 再開スタックも入れない（残りの繰り返し回数だけが違う再提示でも、同じ手を
// 選び直す形は回っているとみなす）。

type PlayedMoves = Map<string, Map<string, number>>

// 同じ盤面で同じ手をこの回数まで打つ。同じ形の選択が続けて出るだけの正当な場面もあるので、1回では避けない
const MAX_SAME_MOVE = 3

// 自分から始めた手（効果の起動など）は、起動をまたいで対戦の間ずっと覚える。
// 「効果を起動 → 何も起きない・支払いを断る → 相手がパス → また起動」のように相手の手番を挟むと、
// 起動の間だけの記録では毎回消え、相手がパスするたびに同じ効果を出し続けた（SD48-009・SD52-014）。
// 盤面が前とまったく同じなら前回は何も変わらなかったということなので、この回数で避ける。
// パスと選択の答えは数えない：相手が同じことを繰り返したとき、CPU が答えを変えさせられてしまう
const MAX_SAME_VOLUNTARY_MOVE = 2
const voluntaryMoves = new WeakMap<GameState, Map<PlayerId, { turn: number; played: PlayedMoves }>>()

function voluntaryPlayed(state: GameState, pid: PlayerId): PlayedMoves {
    const byPid = voluntaryMoves.get(state) ?? new Map<PlayerId, { turn: number; played: PlayedMoves }>()
    voluntaryMoves.set(state, byPid)
    const memo = byPid.get(pid)
    if (memo !== undefined && memo.turn === state.turn) return memo.played
    // 盤面の写しにはターンが入るので、前のターンの記録はもう当たらない
    const played: PlayedMoves = new Map()
    byPid.set(pid, { turn: state.turn, played })
    return played
}

const isVoluntary = (move: AiMove): boolean => move.action.type !== "pass" && move.action.type !== "endTurn" && move.action.type !== "resolveChoice"

function countMove(played: PlayedMoves, key: string, move: AiMove): void {
    const counts = played.get(key) ?? new Map<string, number>()
    counts.set(moveKey(move), (counts.get(moveKey(move)) ?? 0) + 1)
    played.set(key, counts)
}

const tiredMoves = (played: PlayedMoves, key: string, max: number): string[] => [...(played.get(key) ?? [])].filter(([, n]) => n >= max).map(([k]) => k)

// 選択待ち内容の安定した文字列化。キー順に依らず、通し番号らしい欄は落とす
function stableChoiceKey(value: unknown): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
    if (Array.isArray(value)) return `[${value.map(stableChoiceKey).join(",")}]`
    const entries = Object.entries(value as Record<string, unknown>)
        // recordScope / effectId は効果ごとに採番される UUID で、同じ選択が
        // 提示し直されるたびに変わる。入れると同じ所に戻っても別盤面に見える
        .filter(([k, v]) => v !== undefined && !/(seq|Seq)$/.test(k) && k !== "recordScope" && k !== "effectId")
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableChoiceKey(v)}`).join(",")}}`
}

function instanceKey(inst: CardInstance): string {
    return [
        inst.instanceId,
        inst.cardId,
        inst.cores,
        inst.isRested ? 1 : 0,
        inst.heavyRested ? 1 : 0,
        inst.tempBpBuff,
        inst.battleBpBuff ?? 0,
        inst.soulCoreOn ? 1 : 0,
        (inst.braveRefs ?? []).map((r) => `${r.slot}:${r.instanceId}`).join(","),
        (inst.underCards ?? []).join(","),
        (inst.kourinOrigins ?? []).join(","),
    ].join("|")
}

function playerKey(p: PlayerState): string {
    const field = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves, ...p.field.magics]
    return [
        p.life,
        p.reserve,
        p.trashCores,
        p.deck.length,
        p.hand.join(","),
        p.trashCards.join(","),
        p.excludedCards.join(","),
        p.tegamoto.join(","),
        p.tegamotoFaceDown.join(","),
        p.kimeraCards.join(","),
        p.burst ?? "",
        p.burstSet ? 1 : 0,
        p.soulCore ? stableChoiceKey(p.soulCore) : "",
        field.map(instanceKey).join(";"),
    ].join("/")
}

function boardKey(state: GameState): string {
    const battle = state.battle
        ? [state.battle.attackerInstanceId, state.battle.blockerInstanceId ?? "", state.battle.coBlockerInstanceId ?? "", (state.battle.pendingBlockerIds ?? []).join(",")].join("|")
        : ""
    return [
        state.turn,
        state.turnPlayer,
        state.phase,
        state.priorityPlayer,
        state.isFlashTiming ? 1 : 0,
        battle,
        playerKey(state.players.p1),
        playerKey(state.players.p2),
        state.pendingChoice ? stableChoiceKey(state.pendingChoice) : "",
    ].join("#")
}

// 同じ盤面で打ちすぎた手を避けて次の手を選び、打った手として数える。
// 避けた結果どの手も残らないときは、避けずに選ぶ：手が無い（null）と返すと人間の入力待ちとして止まり、
// AI が答える番の選択が残ったまま対戦が固まる。それでも進まないときは手数の上限が終わらせる
function nextMove(state: GameState, pid: PlayerId, rejected: ReadonlySet<string>, played: PlayedMoves, policy?: AiPolicy): AiMove | null {
    const key = boardKey(state)
    const voluntary = voluntaryPlayed(state, pid)
    const tired = [...tiredMoves(played, key, MAX_SAME_MOVE), ...tiredMoves(voluntary, key, MAX_SAME_VOLUNTARY_MOVE)]
    const move =
        (tired.length > 0 ? decideAiAction(state, pid, new Set([...rejected, ...tired]), policy) : null) ??
        decideAiAction(state, pid, rejected, policy)
    if (move) {
        countMove(played, key, move)
        if (isVoluntary(move)) countMove(voluntary, key, move)
    }
    return move
}

// 同じ対戦で AI ループが二重に走らないようにする。
// 人間の action と AI 自身の action の両方から pumpAi が呼ばれうるため
const pumping = new WeakSet<GameState>()

// AI が打てる手が無くなるまで1手ずつ進める。すでに走っていれば何もしない
export function pumpAi(state: GameState, aiPid: PlayerId, opts: AiPumpOptions): void {
    if (pumping.has(state)) return
    pumping.add(state)

    const delay = opts.delayMs ?? AI_STEP_DELAY_MS
    let acted = 0
    const rejected = new Set<string>()
    const played: PlayedMoves = new Map()

    const finish = (): void => {
        pumping.delete(state)
    }

    // 配信（onStateChanged）の中で例外が起きても、ここでは落とさない。
    // 配信の例外で印が残ると、その対戦の AI が二度と動かなくなる（#2186）
    const notifyStateChanged = (): void => {
        try {
            opts.onStateChanged()
        } catch {
            // 知らせる先で落ちた分は、降参の知らせ（onGiveUp）で伝える
        }
    }

    // 異常で打ち切るときの終わらせ方。知らせ・降参・配信のどれで例外が起きても、
    // 二重起動の印は必ず外す（残ると次回の pumpAi が何もせず対戦が固まる。#2186）
    const giveUp = (message: string, stack?: string): void => {
        try {
            opts.onGiveUp?.(message, stack)
        } catch {
            // 知らせ先の例外で終わらせ方自体を止めない
        }
        try {
            handleAction(state, aiPid, { type: "surrender" })
        } catch {
            // 降参自体が例外でも、印を外して対戦を固まらせない
        }
        notifyStateChanged()
        finish()
    }

    const step = (): void => {
        try {
            if (!opts.isActive() || state.winner) {
                finish()
                return
            }
            const move = nextMove(state, aiPid, rejected, played)
            if (!move) {
                // AI の手番ではない＝人間の入力待ち。次に人間が打ったらまた呼ばれる
                finish()
                return
            }
            if (acted >= MAX_ACTIONS_PER_PUMP) {
                giveUp(`AIが1手番で${MAX_ACTIONS_PER_PUMP}手を超えました。対戦を終了します`)
                return
            }

            const error = handleAction(state, aiPid, move.action)
            acted++
            if (error) {
                // 列挙は validateXxx を通しているのでここへは来ない想定。来たらその手を避けて選び直す
                rejected.add(moveKey(move))
                if (rejected.size >= MAX_CONSECUTIVE_ERRORS) {
                    giveUp(`AIの手が続けて拒否されました（最後の理由: ${error}）。対戦を終了します`)
                    return
                }
                // 盤面は変わっていないので、配信せずに次の候補をすぐ試す
                step()
                return
            }
            // 1手通ったら、避けていた手の記録は捨てる（盤面が変われば通ることがある）
            rejected.clear()
            opts.onStateChanged()
            setTimeout(step, delay)
        } catch (e) {
            // 手の決定・適用・配信の例外で印を残さない。続行はせず降参させて対戦を終わらせる（#2186）
            giveUp(`AIの処理で例外が起きました（${e instanceof Error ? e.message : String(e)}）。対戦を終了します`, e instanceof Error ? e.stack : undefined)
        }
    }

    setTimeout(step, delay)
}

// テスト用：間隔を空けずに、AI が打てなくなるまでその場で進める。
// 打った手数を返す（smoke から AI 対 AI の自己対戦を回すのに使う）
// onMove は手を打つ直前に呼ばれ、戻した関数が打った直後に結果（null＝受理）つきで呼ばれる（ai:bench の無意味手の計測用）
export function pumpAiSync(
    state: GameState,
    aiPid: PlayerId,
    maxActions = MAX_ACTIONS_PER_PUMP,
    onMove?: (move: AiMove, state: GameState) => ((error: string | null) => void) | void,
    policies?: Partial<Record<PlayerId, AiPolicy>>,
): number {
    let acted = 0
    const rejected = new Set<string>()
    const played: PlayedMoves = new Map()
    while (acted < maxActions && !state.winner) {
        const move = nextMove(state, aiPid, rejected, played, policies?.[aiPid])
        if (!move) break
        const after = onMove?.(move, state)
        const error = handleAction(state, aiPid, move.action)
        if (after) after(error)
        if (error) {
            rejected.add(moveKey(move))
            if (rejected.size >= MAX_CONSECUTIVE_ERRORS) break
            continue
        }
        rejected.clear()
        acted++
    }
    return acted
}
