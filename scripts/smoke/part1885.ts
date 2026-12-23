// smoke パート1885（#1949: AI が同じ盤面で同じ手を繰り返して400手を超える）
// 断ると元の選択に戻る形を、同じ召喚選択の再開フレームを積んで再現する。
// 盤面が変わらないまま同じ選択が何度も提示されても、AI は有限手数で止まること。
import { assert, createGame, createInstance, getCard, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"

const AKAONIGHT = "BS37-031" // 辛騎士アカオナイト（緑・スピリット・コスト4）
const VANILLA = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AKAONIGHT).name === "辛騎士アカオナイト" && getCard(AKAONIGHT).type === "spirit", "アカオナイト")
}

function game(): GameState {
    const s = createGame("ai-loop-guard", { p1: "AI", p2: "人" }, { p1: "green", p2: "red" } as never)
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [AKAONIGHT]
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    // 維持コアを賄えない盤面（リザーブ0・場はLv1維持ちょうど）
    s.players.p1.field.spirits.push(createInstance(VANILLA, s.turn, getCard(VANILLA).levels[0]!.cores))
    s.players.p1.reserve = 0
    s.players.p2.reserve = 0
    return s
}

console.log("=== 1. 同じ選択が繰り返し提示されても有限手数で止まる ===")
{
    const s = game()
    const action = { type: "summon", from: "hand", declinable: true } as const
    // 断るたびに同じ選択へ戻る形の再現として、同じ召喚アクションの再開フレームを積む
    s.resumeStack = Array.from({ length: 60 }, () => ({
        kind: "action" as const,
        selfInstanceId: null,
        actorPid: "p1" as const,
        action,
    }))
    s.pendingChoice = {
        pid: "p1",
        kind: "card",
        prompt: "召喚するカードを選んでください",
        candidates: [],
        cardZone: "hand",
        cardOwner: "p1",
        cardIndices: [0],
        optional: true,
        resolveOnSkip: true,
        action,
        selfInstanceId: null,
    }
    const acted = pumpAiSync(s, "p1", 50)
    assert(acted < 50, `50手以内に止まる（${acted}手）`)
    assert(s.players.p1.hand.length === 1, "賄えないアカオナイトは召喚されない")
}

console.log("=== 2. 通常の手は繰り返し回避に掛からない ===")
{
    const s = game()
    s.players.p1.reserve = 10
    s.players.p1.hand = [VANILLA]
    const acted = pumpAiSync(s, "p1", 50)
    assert(acted < 50, `50手以内に止まる（${acted}手）`)
    assert(s.phase !== "main" || s.pendingChoice !== null, "メインステップを進められる")
}
