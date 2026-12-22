// smoke パート1726（BS37-049・BS33-044：timedEffect symbolSet の side:"opponent" 明示形が相手の場を見る。#1720）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const PENTAN = "BS37-049" // レーシングペンタン（黄・スピリット・コスト2）
const TOFU = "BS33-044" // 豆腐ボーイ（黄・スピリット・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PENTAN).name === "レーシングペンタン" && getCard(PENTAN).type === "spirit", "PENTANはレーシングペンタン")
    assert(getCard(TOFU).name === "豆腐ボーイ" && getCard(TOFU).type === "spirit", "TOFUは豆腐ボーイ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// カードデータの timedEffect をそのまま解決する（BS37-049 は sequence の先頭、BS33-044 は magic の action）
function resolveSymbolSet(s: GameState, src: ReturnType<typeof createInstance>, cardId: string): void {
    const entry = getCard(cardId).effects.find((e) => JSON.stringify(e).includes('"symbolSet"'))
    const action = entry && "action" in entry ? entry.action : undefined
    const timed = action?.type === "sequence" ? action.actions[0] : action
    assert(timed?.type === "timedEffect", `${cardId} の symbolSet を取り出せる`)
    if (timed?.type === "timedEffect") resolveAction(s, "p1", src, timed)
}

console.log("=== 1. BS37-049: 自分の場が空でも相手1体にシンボル0が掛かる ===")
{
    const s = game("pentan-opp-only")
    const src = put(s, "p1", PENTAN, 1)
    s.players.p1.field.spirits = []
    const enemy = put(s, "p2", VANILLA, 1)
    resolveSymbolSet(s, src, PENTAN)
    assert(timedHas(s, enemy, "symbolSet"), "相手スピリットにシンボル0が掛かる")
}

console.log("=== 2. BS37-049: 自分のスピリットがいても自分の場には掛からない ===")
{
    const s = game("pentan-own-present")
    const src = put(s, "p1", PENTAN, 1)
    const own = put(s, "p1", VANILLA, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    resolveSymbolSet(s, src, PENTAN)
    assert(timedHas(s, enemy, "symbolSet"), "相手スピリットに掛かる")
    assert(!timedHas(s, own, "symbolSet"), "自分のスピリットには掛からない")
}

console.log("=== 3. BS37-049: 対話モードで相手2体から対象選択が出る ===")
{
    const s = game("pentan-interactive", true)
    const src = put(s, "p1", PENTAN, 1)
    const enemy1 = put(s, "p2", VANILLA, 1)
    const enemy2 = put(s, "p2", VANILLA, 1)
    resolveSymbolSet(s, src, PENTAN)
    assert(s.pendingChoice !== null, "対象選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy2.instanceId }) === null, "2体目を選んで再開")
    assert(s.pendingChoice === null, "選択待ちが解消")
    assert(timedHas(s, enemy2, "symbolSet"), "選んだ相手に掛かる")
    assert(!timedHas(s, enemy1, "symbolSet"), "選ばなかった相手には掛からない")
}

console.log("=== 4. BS33-044: 相手1体にシンボル0が掛かる（同型） ===")
{
    const s = game("tofu-opp")
    const src = put(s, "p1", TOFU, 1)
    const own = put(s, "p1", VANILLA, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    resolveSymbolSet(s, src, TOFU)
    assert(timedHas(s, enemy, "symbolSet"), "相手スピリットに掛かる")
    assert(!timedHas(s, own, "symbolSet"), "自分のスピリットには掛からない")
}

console.log("すべてのチェックに合格しました 🎉（part1726）")
