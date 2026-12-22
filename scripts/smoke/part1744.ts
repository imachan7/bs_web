// smoke パート1744（#1744: トゥルース・エデン召喚後、コアが足りないとAIが召喚選択を繰り返す）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"

const X07 = "BS23-X07" // 真・裁きの神剣トゥルース・エデン（赤・ブレイヴ・コスト6）
const SWORD_SPIRIT = "BS23-002" // 恐竜剣聖ドラコレックス（剣使）
const SWORD_BRAVE = "BS23-055" // 太陽剣カーディナル・サン（剣刃）
const HOST = "BS01-031" // デス・ハーデス
const WEAK = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X07).name === "真・裁きの神剣トゥルース・エデン" && getCard(X07).type === "brave", "X07")
    assert(getCard(SWORD_SPIRIT).family.includes("剣使") && getCard(SWORD_BRAVE).family.includes("剣刃"), "剣使・剣刃")
}

function game(reserve: number): GameState {
    const s = createGame("truth-eden-" + reserve, { p1: "AI", p2: "人" }, { p1: "red", p2: "red" } as never)
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [X07, SWORD_SPIRIT, SWORD_BRAVE]
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => WEAK)
    s.players.p2.deck = Array.from({ length: 40 }, () => WEAK)
    s.players.p1.field.spirits.push(createInstance(HOST, s.turn, 1))
    s.players.p1.reserve = reserve
    return s
}

console.log("=== 1. 召喚後にリザーブ0: AIが選択を繰り返さず進む ===")
{
    const s = game(6)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "X07を召喚")
    assert(s.players.p1.reserve === 0 && s.pendingChoice?.pid === "p1", "召喚するカードの選択待ち")
    const acted = pumpAiSync(s, "p1", 50)
    assert(acted < 50, `50手以内に止まる（${acted}手）`)
    assert(s.pendingChoice === null || s.pendingChoice.pid !== "p1", "AIの選択待ちが残っていない")
    assert(s.players.p1.hand.length === 2, "置くコアが無いので手札の2枚は召喚されない")
}

console.log("=== 2. 召喚後にリザーブ1: 1枚だけ召喚して進む ===")
{
    const s = game(7)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "X07を召喚")
    const acted = pumpAiSync(s, "p1", 50)
    assert(acted < 50, `50手以内に止まる（${acted}手）`)
    assert(s.pendingChoice === null || s.pendingChoice.pid !== "p1", "AIの選択待ちが残っていない")
    assert(s.players.p1.hand.length === 1, "コア1個で1枚だけ召喚される")
}
