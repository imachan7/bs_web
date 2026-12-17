// smoke パート1542（BS02-073 皇帝アンプルール：後から配置された相手のネクサスもそのターンLv1として扱う。issue #1454）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const EMPEROR = "BS02-073" // 皇帝アンプルール（黄・スピリット・コスト6・Lv3コア6）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3・Lv1コア0／Lv2コア2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const emp = getCard(EMPEROR)
    assert(emp.name === "皇帝アンプルール" && emp.type === "spirit" && emp.colors.includes("yellow"), "EMPERORは皇帝アンプルール")
    const nex = getCard(NEXUS)
    assert(nex.name === "燃えさかる戦場" && nex.type === "nexus" && nex.cost === 3, "NEXUSは燃えさかる戦場")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "start"
    s.players.p1.reserve = 5
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 動く：皇帝アンプルールの効果後に相手が配置したネクサスもそのターンはLv1として扱う ===")
{
    const s = game("late-nexus-lv1")
    const emperor = createInstance(EMPEROR, s.turn, 6) // Lv3
    s.players.p1.field.spirits.push(emperor)
    const existing = createInstance(NEXUS, s.turn, 2) // 本来Lv2（pay成立用の既存ネクサス）
    s.players.p2.field.nexuses.push(existing)
    s.players.p2.hand = [NEXUS]
    refreshLevelAsOverrides(s)

    fireStepTriggers(s, "start")
    assert(s.players.p1.reserve === 4, "リザーブのコア1個をボイドに置いて発揮した")
    assert(currentLevel(existing).level === 1, "発揮時点の相手ネクサスはLv1として扱われる")

    // 同じターンのメインステップに相手がネクサスをコア2個（本来Lv2）で配置する
    s.phase = "main"
    const err = act(s, "p2", { type: "setNexus", handIndex: 0, cores: 2 })
    assert(err === null, `相手が後からネクサスを配置できた（err=${String(err)}）`)
    const deployed = s.players.p2.field.nexuses[1]
    assert(deployed !== undefined && deployed.cores === 2, "後から配置されたネクサスにコア2個が置かれている")
    assert(currentLevel(deployed!).level === 1, "後から配置された相手のネクサスもこのターンの間Lv1として扱われる")
}

console.log("=== 2. 動かない：次のターンになると本来のLvに戻る ===")
{
    const s = game("next-turn-restored")
    const emperor = createInstance(EMPEROR, s.turn, 6)
    s.players.p1.field.spirits.push(emperor)
    const existing = createInstance(NEXUS, s.turn, 2)
    s.players.p2.field.nexuses.push(existing)
    s.players.p2.hand = [NEXUS]
    refreshLevelAsOverrides(s)

    fireStepTriggers(s, "start")
    s.phase = "main"
    assert(act(s, "p2", { type: "setNexus", handIndex: 0, cores: 2 }) === null, "後からネクサスを配置")
    const deployed = s.players.p2.field.nexuses[1]!
    assert(currentLevel(deployed).level === 1, "このターン中はLv1として扱われる")

    // 再発火を避けるためアンプルールを退場させてターン終了
    s.players.p1.field.spirits = []
    assert(act(s, "p2", { type: "endTurn" }) === null, "ターンを終了")
    assert(currentLevel(existing).level === 2, "次のターンは既存の相手ネクサスが本来のLv2に戻る")
    assert(currentLevel(deployed).level === 2, "次のターンは後から配置された相手ネクサスも本来のLv2に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1542）")
