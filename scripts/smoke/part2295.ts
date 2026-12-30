// smoke パート2295（「創界神◯◯のコアN個を」は、同名の創界神ネクサスから合わせて出せる。Q1165・GRANDWALKER_PARTS §1）
import { assert, createGame, getCard, handleAction, putOnField, runTurnStart } from "./helpers"

const BIND = "BS47-099" // バインディングホルス（緑・マジック・コスト4）
const HORUS = "BS47-X07" // 創界神ホルス（緑・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

assert(getCard(BIND).name === "バインディングホルス" && getCard(HORUS).name === "創界神ホルス", "カードの確認")

function cast(cores: [number, number]) {
    const s = createGame(`gw-core-share-${cores}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p1.hand = [BIND]
    const horus = cores.map((n) => putOnField(s, "p1", HORUS, n))
    const foe = putOnField(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "バインディングホルスを使用した")
    for (let i = 0; s.pendingChoice !== null && i < 12; i++) {
        const pc = s.pendingChoice
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0]! } : { option: pc.options![0]! }) })
        assert(err === null, `選択に答えた（${pc.prompt}）`)
    }
    return { left: horus.map((h) => h.cores), returned: !s.players.p2.field.spirits.includes(foe) }
}

const both = cast([1, 1])
assert(both.returned && both.left.every((n) => n === 0), `コア1個ずつの2つから合わせて2個出し、相手のスピリットを手札に戻す（残り${both.left}）`)
const short = cast([1, 0])
assert(!short.returned && short.left[0] === 1, `合わせて1個しか無ければ払えない（残り${short.left}）`)

console.log("すべてのチェックに合格しました 🎉（part2295）")
