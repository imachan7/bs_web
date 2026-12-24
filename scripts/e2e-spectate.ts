// 実サーバーに対戦者2人と観戦者をつなぎ、観戦を通しで確認する（docs/design/SPECTATE.md「確かめること」）
// 使い方: PORT=3114 SPECTATE_RESULT_MS=1500 IDLE_DISCONNECT_MS=3000 npx tsx server/src/index.ts を起動してから
//         PORT=3114 npx tsx scripts/e2e-spectate.ts
// （2つの待ち時間は、決着後と全員切断のあとに観戦者を帰すまでを短くするため。付けなくても通るが1分ほど延びる）
import { io, type Socket } from "socket.io-client"
import type { GameView, PlayerId } from "../server/src/type"

const PORT = Number(process.env.PORT ?? 3114)
const URL = `http://localhost:${PORT}`
const DECKS = { p1: "sd01_blazing", p2: "sd04_deathcross" }
// 全員切断の片付けは、設定を付けないと60秒おき
const SWEEP_TIMEOUT_MS = 70_000

let failed = 0
function assert(cond: boolean, label: string): void {
    if (cond) console.log(`  ✅ ${label}`)
    else {
        failed++
        console.error(`  ❌ ${label}`)
    }
}

interface Client {
    socket: Socket
    // 届いたものを古い順に1件取り出す。無ければ待つ
    next: <T = GameView>(event: string, timeoutMs?: number) => Promise<T>
    // たまっている分を捨てる
    clear: (event: string) => void
    pending: (event: string) => number
}

const EVENTS = ["state", "spectators", "spectateEnded", "spectateNotice", "errorMessage", "roomFull", "joined", "disconnect"]

function open(name: string, playerRef?: string): Client {
    const socket = io(URL, { transports: ["websocket"], reconnection: false, ...(playerRef ? { auth: { playerRef } } : {}) })
    const queues = new Map<string, unknown[]>(EVENTS.map((e) => [e, []]))
    const waiters = new Map<string, (v: unknown) => void>()
    for (const event of EVENTS) {
        socket.on(event, (payload: unknown) => {
            const w = waiters.get(event)
            if (w) {
                waiters.delete(event)
                w(payload)
            } else queues.get(event)!.push(payload)
        })
    }
    return {
        socket,
        next: <T,>(event: string, timeoutMs = 8000) =>
            new Promise<T>((resolve, reject) => {
                const queue = queues.get(event)!
                if (queue.length > 0) return resolve(queue.shift() as T)
                const timer = setTimeout(() => {
                    waiters.delete(event)
                    reject(new Error(`${name}: ${event} が届きませんでした`))
                }, timeoutMs)
                waiters.set(event, (v) => {
                    clearTimeout(timer)
                    resolve(v as T)
                })
            }),
        clear: (event) => queues.set(event, []),
        pending: (event) => queues.get(event)!.length,
    }
}

async function wait(pool: string, ticket?: string): Promise<{ ticket?: string; roomId?: string; spectate?: string }> {
    const res = await fetch(`${URL}/api/match/wait`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pool, deck: DECKS.p1, ...(ticket ? { ticket } : {}) }) })
    return (await res.json()) as { ticket?: string; roomId?: string; spectate?: string }
}

type Table = { roomId: string; names: Record<PlayerId, string>; turn: number; spectators: number }
async function tables(): Promise<Table[]> {
    return ((await (await fetch(`${URL}/api/lobby`)).json()) as { tables: Table[] }).tables
}

interface Match {
    roomId: string
    p1: Client
    p2: Client
    v1: GameView
}

// 待ち合わせ（画面と同じ入口）で2人を組ませて、対戦を始める
async function startMatch(pool: string): Promise<Match> {
    await wait(pool)
    const { roomId } = await wait(pool)
    if (!roomId) throw new Error(`組まれませんでした: ${pool}`)
    const p1 = open("アキラ", `ref-p1-${roomId}`.padEnd(20, "x").slice(0, 64))
    p1.socket.emit("join", { roomId, name: "アキラ", deck: DECKS.p1 })
    await p1.next("joined")
    const p2 = open("ユウキ", `ref-p2-${roomId}`.padEnd(20, "x").slice(0, 64))
    p2.socket.emit("join", { roomId, name: "ユウキ", deck: DECKS.p2 })
    await p2.next("joined")
    const [v1] = await Promise.all([p1.next("state"), p2.next("state")])
    return { roomId, p1, p2, v1 }
}

async function main(): Promise<void> {
    console.log("=== 1. ロビーの一覧から入る。合言葉ルームは一覧に出ない ===")
    const m = await startMatch("random")
    const { p1, p2 } = m
    const secret = await startMatch("room:ひみつ")
    const listed = await tables()
    const row = listed.find((t) => t.roomId === m.roomId)
    assert(row !== undefined && row.names.p1 === "アキラ" && row.names.p2 === "ユウキ" && row.turn === 1 && row.spectators === 0, "対戦中の卓が、名前・ターン・観戦の人数つきで一覧に出る")
    assert(!listed.some((t) => t.roomId === secret.roomId), "合言葉ルームは一覧に出ない")

    // 盤面を動かさずに配信だけを起こす（席に戻る操作）。観戦者がいない今のデータを、あとで比べる
    const redeliver = async (watcher?: Client): Promise<string> => {
        p1.clear("state")
        p2.clear("state")
        p1.socket.emit("resume")
        const [a, b] = await Promise.all([p1.next("state"), p2.next("state")])
        // 観戦者がいるときは、戻った本人に人数、観戦者に「戻りました」も届く。あとの節に残さない
        if (watcher) {
            await Promise.all([p1.next("spectators"), watcher.next("spectateNotice")])
            watcher.clear("state")
        }
        return JSON.stringify([a, b])
    }
    const before = await redeliver()

    const w = open("観戦者")
    w.socket.emit("spectate", { roomId: m.roomId })
    const s1 = await w.next("state")
    assert(s1.spectating === true && s1.you === "p1", "観戦に入ると、すぐ盤面が届く（下側は p1）")
    assert(s1.players.p1.hand === null && s1.players.p2.hand === null && s1.players.p1.handCount > 0, "最初は両方の手札が裏向き")
    const [n1, n2] = await Promise.all([p1.next<{ count: number; showing: boolean }>("spectators"), p2.next<{ count: number; showing: boolean }>("spectators")])
    assert(n1.count === 1 && n2.count === 1 && !n1.showing && !n2.showing, "対戦者の両方に「観戦1人・見せていない」が届く")
    assert((await tables()).find((t) => t.roomId === m.roomId)?.spectators === 1, "一覧の人数も1人になる")

    console.log("=== 2. 観戦者の操作は断られ、盤面は変わらない ===")
    for (const action of [{ type: "endTurn" }, { type: "nextPhase" }, { type: "surrender" }]) {
        w.socket.emit("action", action)
        const msg = await w.next<string>("errorMessage")
        assert(msg === "ゲームが開始されていません", `${action.type} は断られる（${msg}）`)
    }
    w.socket.emit("showHandToSpectators", true)
    assert((await redeliver(w)) === before, "観戦者がいて、操作を送られても、対戦者に届くデータは1文字も変わらない")

    console.log("=== 3. 上下の入れ替え ===")
    w.socket.emit("swapSide")
    assert((await w.next("state")).you === "p2", "下側が p2 になる")
    w.socket.emit("swapSide")
    assert((await w.next("state")).you === "p1", "もう一度で p1 に戻る")

    console.log("=== 4. 手札を見せる／見せない ===")
    p1.socket.emit("showHandToSpectators", true)
    const shown = await w.next("state")
    assert(shown.players.p1.hand?.length === shown.players.p1.handCount && shown.players.p2.hand === null, "見せると答えた p1 の手札だけが届く")
    assert((await p1.next<{ showing: boolean }>("spectators")).showing === true && p2.pending("spectators") === 0, "答えた本人にだけ「見せている」が返る")
    assert((await redeliver(w)) === before, "見せていても、対戦者（相手）に届くデータは変わらない")
    p1.socket.emit("showHandToSpectators", false)
    assert((await w.next("state")).players.p1.hand === null, "見せないに戻すと、次の配信から届かない")
    await p1.next("spectators")

    console.log("=== 5. 対戦が進むと観戦者にも届く ===")
    const actor = m.v1.turnPlayer === "p1" ? p1 : p2
    actor.socket.emit("action", { type: "endTurn" })
    const moved = await w.next("state")
    assert(moved.turn === 2 && moved.turnPlayer !== m.v1.turnPlayer, "ターン終了が観戦者にも届く")

    console.log("=== 6. 合言葉ルームは、同じ合言葉を入れた人にだけ案内する ===")
    const waiting = await wait("room:ひみつ")
    assert(waiting.spectate === secret.roomId && waiting.ticket !== undefined, "同じ合言葉で待つと、待ちは続いたまま観戦の案内が返る")
    assert((await wait("room:ちがう合言葉")).spectate === undefined, "違う合言葉には案内しない")
    const third = open("ミナ")
    third.socket.emit("join", { roomId: secret.roomId, name: "ミナ", deck: DECKS.p1 })
    const full = await third.next<{ roomId: string; canSpectate: boolean }>("roomFull")
    assert(full.roomId === secret.roomId && full.canSpectate === true && third.pending("errorMessage") === 0, "満員の部屋に入ろうとすると、エラーではなく roomFull が返る")
    third.socket.emit("spectate", { roomId: full.roomId })
    assert((await third.next("state")).spectating === true, "そのまま観戦に入れる")

    console.log("=== 7. 対戦者の切断と再接続。観戦者は残り、続きが届く ===")
    p2.socket.disconnect()
    assert((await w.next<string>("spectateNotice")).includes("ユウキ"), "切れたことが、名前つきで観戦者に伝わる")
    const p2b = open("ユウキ", `ref-p2-${m.roomId}`.padEnd(20, "x").slice(0, 64))
    w.clear("state")
    p2b.socket.emit("resume")
    assert((await p2b.next("state")).you === "p2" && (await p2b.next<{ count: number }>("spectators")).count === 1, "戻った対戦者に、盤面と観戦の人数が届く")
    assert((await w.next("state")).spectating === true && (await w.next<string>("spectateNotice")).includes("戻りました"), "観戦者にも盤面と「戻りました」が届く")

    console.log("=== 8. 観戦をやめる・タブを閉じる ===")
    const w2 = open("観戦者2")
    p1.clear("spectators")
    w2.socket.emit("spectate", { roomId: m.roomId })
    await w2.next("state")
    assert((await p1.next<{ count: number }>("spectators")).count === 2, "2人目が入ると2人")
    w2.socket.emit("stopSpectate")
    assert((await p1.next<{ count: number }>("spectators")).count === 1, "やめると1人")
    w2.socket.emit("spectate", { roomId: m.roomId })
    await p1.next("spectators")
    w2.socket.disconnect()
    assert((await p1.next<{ count: number }>("spectators")).count === 1, "タブを閉じても1人に戻る")

    console.log("=== 9. 決着：結果が届いてから接続が切れ、部屋も片付く ===")
    w.clear("state")
    p1.socket.emit("action", { type: "surrender" })
    assert((await w.next("state")).winner === "p2", "決着が観戦者にも届く")
    assert((await w.next<{ message: string | null }>("spectateEnded", 15_000)).message === null, "少しあとに観戦の終わりが届く")
    assert((await w.next<string>("disconnect")) === "io server disconnect", "サーバーから接続が切れる")
    assert(!(await tables()).some((t) => t.roomId === m.roomId), "決着した卓は一覧から消える")
    const late = open("遅れてきた人")
    late.socket.emit("spectate", { roomId: m.roomId })
    assert((await late.next<{ message: string | null }>("spectateEnded")).message !== null, "決着した卓には入れない")

    console.log("=== 10. 対戦者が2人とも切れた卓に、観戦者が取り残されない ===")
    secret.p1.socket.disconnect()
    secret.p2.socket.disconnect()
    assert(((await third.next<{ message: string | null }>("spectateEnded", SWEEP_TIMEOUT_MS)).message ?? "") !== "", "理由つきで観戦が終わる")
    assert((await third.next<string>("disconnect")) === "io server disconnect", "サーバーから接続が切れる")

    console.log("")
    if (failed > 0) {
        console.error(`${failed}件の失敗があります`)
        process.exit(1)
    }
    console.log("観戦の E2E に合格しました 🎉")
    process.exit(0)
}

main().catch((e) => {
    console.error(e)
    process.exit(1)
})
