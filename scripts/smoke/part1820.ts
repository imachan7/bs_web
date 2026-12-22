// smoke パート1820（BSC25 u01：BSC25-009 大戦龍ウォーモンガーの battleWon 発火確認）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BSC25-009" // 大戦龍ウォーモンガー（赤・スピリット・コスト7・古竜）
const BRAVE = "BSC25-033" // 恐竜魔神（赤・ブレイヴ・コスト6・合体条件コスト4以上）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "大戦龍ウォーモンガー" && getCard(TARGET).type === "spirit", "TARGETは大戦龍ウォーモンガー")
    assert(getCard(BRAVE).name === "恐竜魔神" && getCard(BRAVE).type === "brave", "BRAVEは恐竜魔神")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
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

function closeFlash(s: GameState): void {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. 成立する場面：合体時Lv2で古竜がBPを比べ相手スピリットだけを破壊すると相手ライフ2個をリザーブへ ===")
{
    const s = game("bsc25-009-win")
    const me = put(s, "p1", TARGET, 3)
    const brave = put(s, "p1", BRAVE, 0)
    handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: me.instanceId })

    const opp = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    declareBlock(s, "p2", opp.instanceId)
    closeFlash(s)

    assert(s.players.p2.life === lifeBefore - 2, "相手のライフが2減る")
    assert(s.players.p2.reserve === reserveBefore + 3, "破壊された相手スピリットのコア1個＋ライフのコア2個がリザーブへ置かれる")
}

console.log("=== 2. 成立しない場面：合体していないときは発火しない ===")
{
    const s = game("bsc25-009-not-combined")
    const me = put(s, "p1", TARGET, 3)
    const opp = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    declareBlock(s, "p2", opp.instanceId)
    closeFlash(s)

    assert(s.players.p2.life === lifeBefore, "合体していないので相手のライフは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1820）")
