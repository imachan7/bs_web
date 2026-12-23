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

// 同じ選択を n 回続けて提示する
function repeated(s: GameState, n: number, optional: boolean): void {
    const action = { type: "summon", from: "hand", ...(optional ? { declinable: true as const } : {}) } as const
    s.resumeStack = Array.from({ length: n }, () => ({ kind: "action" as const, selfInstanceId: null, actorPid: "p1" as const, action }))
    s.pendingChoice = {
        pid: "p1",
        kind: "card",
        prompt: "召喚するカードを選んでください",
        candidates: [],
        cardZone: "hand",
        cardOwner: "p1",
        cardIndices: [0],
        optional,
        ...(optional ? { resolveOnSkip: true as const } : {}),
        action,
        selfInstanceId: null,
    }
}

console.log("=== 1. 断ると同じ選択に戻る形でも、答え終わるまで進む（途中で黙って止まらない） ===")
{
    const s = game()
    repeated(s, 12, true)
    const acted = pumpAiSync(s, "p1", 60)
    assert(acted < 60, `有限の手数で終わる（${acted}手）`)
    assert(s.pendingChoice === null, "AI が答える番の選択を残したまま止まらない")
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
console.log("=== 3. 必須の選択で、払えないカードしか無くても答える ===")
{
    const s = game()
    repeated(s, 1, true)
    s.pendingChoice!.optional = false
    delete s.pendingChoice!.resolveOnSkip
    pumpAiSync(s, "p1", 60)
    assert(s.pendingChoice === null, "必須の選択を残したまま止まらない")
}
console.log("すべてのチェックに合格しました 🎉（part1885）")
