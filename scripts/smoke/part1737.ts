// smoke パート1737（SD34-001 クリスタニードル：複数が同時に破壊されたとき、それぞれの破壊時効果で相手ネクサスを1つずつ破壊する）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"

const TARGET = "SD34-001" // クリスタニードル（紫・コスト0）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS1 = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const NEXUS2 = "BS01-099" // 百識の谷（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "クリスタニードル" && getCard(TARGET).type === "spirit" && getCard(TARGET).cost === 0, "TARGETはクリスタニードル")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(NEXUS1).type === "nexus" && getCard(NEXUS2).type === "nexus", "NEXUS1/2はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 1)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerAll(s: GameState): void {
    for (let guard = 0; guard < 20 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            break
        }
    }
}

console.log("=== 0. 1体だけ破壊されたとき、相手ネクサス1つが破壊される（自動選択） ===")
{
    const s = game("case0")
    const a = put(s, "p1", TARGET, 1)
    putNexus(s, "p2", NEXUS1)
    putNexus(s, "p2", NEXUS2)
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p2.field.nexuses.length === 1, "相手ネクサス1つが破壊される")
}

console.log("=== 1. 2体が同時に破壊されたとき、相手ネクサス2つが破壊される（自動選択） ===")
{
    const s = game("case1")
    const a = put(s, "p1", TARGET, 1)
    const b = put(s, "p1", TARGET, 1)
    putNexus(s, "p2", NEXUS1)
    putNexus(s, "p2", NEXUS2)
    destroyTargetsBatch(s, "p2", [
        { pid: "p1", instanceId: a.instanceId },
        { pid: "p1", instanceId: b.instanceId },
    ], { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサス2つとも破壊される")
}

console.log("=== 2. 2体が同時に破壊されたとき、対象選択に答えてネクサス2つが破壊される（対話あり） ===")
{
    const s = game("case2", true)
    const a = put(s, "p1", TARGET, 1)
    const b = put(s, "p1", TARGET, 1)
    putNexus(s, "p2", NEXUS1)
    putNexus(s, "p2", NEXUS2)
    destroyTargetsBatch(s, "p2", [
        { pid: "p1", instanceId: a.instanceId },
        { pid: "p1", instanceId: b.instanceId },
    ], { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    assert(s.pendingChoice === null, "選択待ちがすべて解消している")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサス2つとも破壊される")
}

console.log("=== 3. 自分の効果で2体が同時に破壊されたときは発揮しない ===")
{
    const s = game("case3")
    const a = put(s, "p1", TARGET, 1)
    const b = put(s, "p1", TARGET, 1)
    putNexus(s, "p2", NEXUS1)
    putNexus(s, "p2", NEXUS2)
    destroyTargetsBatch(s, "p1", [
        { pid: "p1", instanceId: a.instanceId },
        { pid: "p1", instanceId: b.instanceId },
    ], { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.field.nexuses.length === 2, "相手ネクサスは破壊されない")
    assert(s.players.p1.field.spirits.length === 0, "2体ともトラッシュへ行く")
}

console.log("=== 4. 相手ネクサスが1つだけのとき、2体同時破壊でもその1つだけ破壊される ===")
{
    const s = game("case4", true)
    const a = put(s, "p1", TARGET, 1)
    const b = put(s, "p1", TARGET, 1)
    putNexus(s, "p2", NEXUS1)
    destroyTargetsBatch(s, "p2", [
        { pid: "p1", instanceId: a.instanceId },
        { pid: "p1", instanceId: b.instanceId },
    ], { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    assert(s.pendingChoice === null, "選択待ちがすべて解消している")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサス1つが破壊される")
    assert(s.players.p1.field.spirits.length === 0, "2体ともトラッシュへ行く")
}

console.log("すべてのチェックに合格しました 🎉（part1737）")
