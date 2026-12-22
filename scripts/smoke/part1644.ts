// smoke パート1644（#1627：大蛇の城門の疲労がを素通りする）
// exhaustOnManualCoreAdd の疲労は発生源の効果なので、装甲系統・効果耐性を判定する
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    hasKeyword,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GATE = "BS19-083" // 大蛇の城門（紫・ネクサス）
const HEAVY_PURPLE = "BS12-027" // 近衛機クリザンテMk-VIII
const ARMOR_PURPLE = "BS02-045" // 装甲機竜ファーブニル
const SUPER_PURPLE = "BS28-030" // メカトリス
const HEAVY_WHITE = "BS12-028" // セイルフィッシュ
const VANILLA = "BS01-002" // ロクケラトプス（バニラ）
const BEDROOM = "BS02-078" // 夢魔の寝所（同型の exhaustOnManualCoreAdd）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GATE).name === "大蛇の城門" && getCard(GATE).type === "nexus", "GATEは大蛇の城門（ネクサス）")
    assert(getCard(HEAVY_PURPLE).name === "近衛機クリザンテMk-VIII" && hasKeyword(HEAVY_PURPLE, "heavyArmor"), "HEAVY_PURPLEは持ち")
    assert(getCard(ARMOR_PURPLE).name === "装甲機竜ファーブニル" && hasKeyword(ARMOR_PURPLE, "armor"), "ARMOR_PURPLEは持ち")
    assert(getCard(SUPER_PURPLE).name === "メカトリス" && hasKeyword(SUPER_PURPLE, "superArmor"), "SUPER_PURPLEは持ち")
    assert(getCard(HEAVY_WHITE).name === "セイルフィッシュ" && hasKeyword(HEAVY_WHITE, "heavyArmor"), "HEAVY_WHITEは持ち")
    assert(getCard(BEDROOM).name === "夢魔の寝所" && getCard(BEDROOM).type === "nexus", "BEDROOMは夢魔の寝所（ネクサス）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 相手（p2）の大蛇の城門の下で、p1が自分のスピリットへ手動でコアを1個置く
function addCoreUnderGate(seed: string, cardId: string): boolean {
    const s = game(seed)
    putNexus(s, "p2", GATE)
    const target = putSpirit(s, "p1", cardId)
    assert(act(s, "p1", { type: "moveCore", instanceId: target.instanceId, direction: "add" }) === null, "コアを置ける")
    return target.isRested
}

console.log("=== 1. 装甲系統（紫）は大蛇の城門で疲労しない ===")
{
    assert(addCoreUnderGate("heavy-purple", HEAVY_PURPLE) === false, "持ちは疲労しない")
    assert(addCoreUnderGate("armor-purple", ARMOR_PURPLE) === false, "持ちは疲労しない")
    assert(addCoreUnderGate("super-purple", SUPER_PURPLE) === false, "持ちは疲労しない")
}

console.log("=== 2. 装甲の色が合わない／装甲なしは疲労する ===")
{
    assert(addCoreUnderGate("heavy-white", HEAVY_WHITE) === true, "持ちは紫の効果で疲労する")
    assert(addCoreUnderGate("vanilla", VANILLA) === true, "装甲なしは疲労する")
}

console.log("=== 3. 同型（夢魔の寝所）でも装甲が効く ===")
{
    // 夢魔の寝所は紫ネクサス。手動でコアを置いたときの疲労も同じ経路
    const s = game("bedroom")
    putNexus(s, "p2", BEDROOM)
    const target = putSpirit(s, "p1", HEAVY_PURPLE)
    assert(act(s, "p1", { type: "moveCore", instanceId: target.instanceId, direction: "add" }) === null, "コアを置ける")
    assert(target.isRested === false, "持ちは夢魔の寝所でも疲労しない")
}

console.log("=== 4. 同型（召喚時疲労付与）でも装甲が効く ===")
{
    // 天使長ファニム（黄・BS06-060）疲労中：相手の召喚スピリットは疲労するが、【装甲：黄】持ちは受けない
    const s = game("fanim")
    const fanim = putSpirit(s, "p2", "BS06-060", 2)
    fanim.isRested = true
    s.players.p1.hand = ["BS05-028"] // アーメットクラブ【装甲：黄】
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "装甲持ちを召喚できる")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === "BS05-028")!
    assert(summoned.isRested === false, "装甲持ちは召喚時に疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1644）")
