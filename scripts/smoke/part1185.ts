// smoke パート1185（BS22-X04 黒皇機獣ダークネス・グリフォン：「ターンに1回、回復する」に続く【連鎖】は、ターンに1回の制限を受けず毎回発揮する。2026-12-04 ユーザー指摘）
import { assert, createGame, createInstance, fireTrigger, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GRIFFON = "BS22-X04" // 黒皇機獣ダークネス・グリフォン（白・コスト8）
const PURPLE = "BS01-031" // デス・ハーデス（紫・効果なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRIFFON).name === "黒皇機獣ダークネス・グリフォン", "GRIFFONはダークネス・グリフォン")
    assert(getCard(PURPLE).name === "デス・ハーデス" && getCard(PURPLE).symbol.includes("purple"), "PURPLEは紫シンボルのデス・ハーデス")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
    assert(getCard("BS10-062").name === "砲凰竜フェニック・キャノン" && getCard("BS10-062").type === "brave", "BRAVEは砲凰竜フェニック・キャノン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（合体条件：コスト3以上）

// 合体の条件判定は通さず状態を直接組む
function combine(s: GameState, host: ReturnType<typeof createInstance>): void {
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

const oppCores = (s: GameState) => s.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)

console.log("=== 1. 紫シンボルあり：2回目のアタックでも【連鎖】は発揮し、回復は1回目だけ ===")
{
    const s = game("griffon1")
    const g = put(s, "p1", GRIFFON, 2)
    combine(s, g)
    put(s, "p1", PURPLE, 1)
    put(s, "p2", VANILLA, 5)
    g.isRested = true
    fireTrigger(s, "p1", g, "onAttack", "attacker")
    assert(!g.isRested, "1回目：回復する")
    assert(oppCores(s) === 3, `1回目：相手のスピリットのコアが2個トラッシュへ（残り ${oppCores(s)}）`)
    g.isRested = true
    fireTrigger(s, "p1", g, "onAttack", "attacker")
    assert(g.isRested === true, "2回目：ターンに1回なので回復しない")
    assert(oppCores(s) === 1, `2回目：【連鎖】はターンに1回の制限を受けず、もう2個トラッシュへ（残り ${oppCores(s)}）`)
}

console.log("=== 2. 紫シンボルなし：回復はするが【連鎖】は発揮しない ===")
{
    const s = game("griffon2")
    const g = put(s, "p1", GRIFFON, 2)
    combine(s, g)
    put(s, "p2", VANILLA, 5)
    g.isRested = true
    fireTrigger(s, "p1", g, "onAttack", "attacker")
    assert(!g.isRested, "回復する")
    assert(oppCores(s) === 5, "紫シンボルが無いので相手のコアは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1185）")
