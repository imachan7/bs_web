// smoke パート1443（BS15-039 僧侶ペンタン：step.condition.ownFieldOnlyColor の成立・不成立）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS15-039" // 僧侶ペンタン（黄・スピリット・コスト2・Lv2コア3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "僧侶ペンタン" && getCard(TARGET).type === "spirit" && getCard(TARGET).colors.includes("yellow"), "TARGETはBS15-039僧侶ペンタン（黄スピリット）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).colors.includes("red"), "VANILLAは赤スピリット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2" // 相手のスタートステップ（p1 視点で opponent）
    s.phase = "start"
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 3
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

console.log("=== 1. 成立する場面：自分の場に黄のスピリットのみ → トラッシュのコア2個がリザーブへ ===")
{
    const s = game("case1")
    put(s, "p1", TARGET, 3) // Lv2
    fireStepTriggers(s, "start")
    assert(s.players.p1.trashCores === 1, `トラッシュコアは3→1（実測: ${s.players.p1.trashCores}）`)
    assert(s.players.p1.reserve === 12, `リザーブは10→12（実測: ${s.players.p1.reserve}）`)
}

console.log("=== 2. 成立しない場面：自分の場に他色（赤）のスピリットが混在 → コア移動しない ===")
{
    const s = game("case2")
    put(s, "p1", TARGET, 3) // Lv2
    put(s, "p1", VANILLA, 1) // 赤スピリットが混在
    fireStepTriggers(s, "start")
    assert(s.players.p1.trashCores === 3, `他色混在時はトラッシュコア3のまま（実測: ${s.players.p1.trashCores}）`)
    assert(s.players.p1.reserve === 10, `他色混在時はリザーブ10のまま（実測: ${s.players.p1.reserve}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1445）")
