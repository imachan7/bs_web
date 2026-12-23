// smoke パート1783（十二神皇編：コア除去でスピリット/アルティメットのアルティメット対象漏れ）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RV028 = "BS38-RV028" // 血塗られた魔具（紫・ネクサス・コスト4）
const RV007 = "BS38-RV007" // 大水蛇ハイドロゲン（紫・スピリット・コスト6・十冠）
const RVX02 = "BS38-RVX02" // 魔羯邪神シュタイン・ボルグ（紫・スピリット・コスト6・神皇）
const RV005 = "BS39-RV005" // ジャイナガン（紫・スピリット・コスト4）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3:1/Lv4:3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RV028).name === "血塗られた魔具" && getCard(RV028).type === "nexus", "RV028は血塗られた魔具")
    assert(getCard(RV007).name === "大水蛇ハイドロゲン" && getCard(RV007).type === "spirit", "RV007は大水蛇ハイドロゲン")
    assert(getCard(RVX02).name === "魔羯邪神シュタイン・ボルグ" && getCard(RVX02).type === "spirit", "RVX02は魔羯邪神シュタイン・ボルグ")
    assert(getCard(RV005).name === "ジャイナガン" && getCard(RV005).type === "spirit", "RV005はジャイナガン")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS38-RV028-e1: コア2個以下のアルティメットがアタックしたときコアすべてをトラッシュ ===")
{
    const s = game("rv028-ult")
    putNexus(s, "p2", RV028, 1)
    const ult = putUltimate(s, "p1", ULT, 2)
    const beforeTrash = s.players.p1.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(s.players.p1.field.ultimates.length === 0, "RV028-e1: アタックしたアルティメットのコアすべてが除かれ消滅")
    assert(s.players.p1.trashCores === beforeTrash + 2, "RV028-e1: 除かれたコア2個が持ち主のトラッシュに置かれる")
}

console.log("=== 2. BS38-RV007-e2: 召喚時に相手のアルティメットのコアをリザーブに置く（ネクサスは対象外） ===")
{
    const s = game("rv007-ult")
    const ult = putUltimate(s, "p2", ULT, 3)
    const nx = putNexus(s, "p2", RV028, 1)
    s.players.p1.hand = [RV007]
    const beforeReserve = s.players.p2.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(ult.cores === 2, `RV007-e2: 相手のアルティメットのコアが1個減る（実際=${ult.cores}）`)
    assert(s.players.p2.reserve === beforeReserve + 1, "RV007-e2: 相手のリザーブが1増える")
    assert(nx.cores === 1, "RV007-e2: ネクサスのコアは減らない")
}

console.log("=== 3. BS38-RVX02-e3: 神皇アタック時に相手のアルティメットのコア1個をトラッシュ ===")
{
    const s = game("rvx02-ult-normal")
    const rvx02 = putSpirit(s, "p1", RVX02, 3)
    const ult = putUltimate(s, "p2", ULT, 3)
    const beforeTrash = s.players.p2.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: rvx02.instanceId })
    assert(ult.cores === 2, `RVX02-e3(通常): 相手のアルティメットのコアが1個減る（実際=${ult.cores}）`)
    assert(s.players.p2.trashCores === beforeTrash + 1, "RVX02-e3(通常): 相手のトラッシュが1増える")
}

console.log("=== 4. BS38-RVX02-e3(封印中): 神皇アタック時に相手のアルティメットの通常コア1個をボイド ===")
{
    const s = game("rvx02-ult-fuin")
    enableSoulCore(s)
    s.players.p1.soulCore = { zone: "life" }
    const rvx02 = putSpirit(s, "p1", RVX02, 3)
    const ult = putUltimate(s, "p2", ULT, 3)
    const beforeTrash = s.players.p2.trashCores
    const beforeReserve = s.players.p2.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: rvx02.instanceId })
    assert(ult.cores === 2, `RVX02-e3(封印中): 相手のアルティメットのコアが1個減る（実際=${ult.cores}）`)
    assert(s.players.p2.trashCores === beforeTrash && s.players.p2.reserve === beforeReserve, "RVX02-e3(封印中): 通常コアはボイドに置かれる")
}

console.log("=== 5. BS39-RV005-e2: 破壊時に相手のアルティメット1体のコア2個をリザーブに置く ===")
{
    const s = game("rv005-ult")
    const me = putSpirit(s, "p1", RV005, 1)
    const ult = putUltimate(s, "p2", ULT, 4)
    const beforeReserve = s.players.p2.reserve
    destroySpirit(s, "p1", me.instanceId)
    assert(ult.cores === 2, `RV005-e2: 相手のアルティメットのコアが2個減る（実際=${ult.cores}）`)
    assert(s.players.p2.reserve === beforeReserve + 2, "RV005-e2: 相手のリザーブが2増える")
}

console.log("すべてのチェックに合格しました 🎉（part1783）")
