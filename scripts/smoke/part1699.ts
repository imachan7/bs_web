// smoke パート1699（BS38-049：召喚条件「自分のバーストがセットされている」・EffectCounter ownSetBursts）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { summonConditionMet } from "../../server/src/logic/summonGate"

const TARGET = "BS38-049" // アルティメット・ムラマサ・ドラゴン（赤・アルティメット・コスト6）
const BURST = "BS38-067" // イビルフレイム（赤・マジック・Sバースト持ち）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "アルティメット・ムラマサ・ドラゴン" && getCard(TARGET).type === "ultimate" && getCard(TARGET).cost === 6, "TARGETはBS38-049")
    assert(getCard(BURST).name === "イビルフレイム" && getCard(BURST).type === "magic", "BURSTはBS38-067")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [TARGET]
    return s
}

console.log("=== 1. 動く場面: 自分のバーストがセットされているとき召喚できる ===")
{
    const s = game("case1")
    placeBurst(s, "p1", BURST)
    assert(summonConditionMet(s, "p1", getCard(TARGET)) === true, "自分のバーストセットありで召喚条件を満たす")
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === TARGET), "BS38-049 がフィールドに召喚された")
    assert(s.players.p1.hand.length === 0, "手札から BS38-049 が減った")
}

console.log("=== 2. 動かない場面: 自分のバーストがセットされていないとき召喚できない ===")
{
    const s = game("case2")
    placeBurst(s, "p2", BURST)
    assert(summonConditionMet(s, "p1", getCard(TARGET)) === false, "自分のバースト未セットでは召喚条件を満たさない（相手のみセット）")
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.ultimates.length === 0, "BS38-049 は召喚されない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === TARGET, "手札に BS38-049 が残っている")
}

console.log("すべてのチェックに合格しました 🎉（part1699）")
