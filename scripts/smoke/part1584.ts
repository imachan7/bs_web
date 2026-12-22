// smoke パート1584（#1590：相手の手札増加バーストの確認を挟んでも、マジックの残りエントリは使用者の効果として解決する）
// 宣言は条件の時点・適用は効果を最後まで解決してから（BURST.md §1.4）。
// 残りエントリのフレームに actorPid が無く、確認に答えた相手の効果として破棄が解決されていた。
import { assert, createGame, getCard, handleAction, placeBurst, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const STRONG_DRAW = "SD02-017" // ストロングドロー（青マジック・コスト3。メイン：3枚ドローした後、手札2枚を破棄）
const BURST = "SD28-014" // エグゾーストエンド（緑マジック。増えた枚数ぶんボイドからリザーブへ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STRONG_DRAW).name === "ストロングドロー" && getCard(STRONG_DRAW).type === "magic", "SD02-017はストロングドロー")
    assert(getCard(BURST).name === "エグゾーストエンド" && getCard(BURST).type === "magic", "SD28-014はエグゾーストエンド")
    assert(getCard(VANILLA).name === "ロクケラトプス", "BS01-002はロクケラトプス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "green" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [STRONG_DRAW]
    // 相手の手札にもカードを置く：実行者が替わると、こちらの手札が破棄されてしまう
    s.players.p2.hand = [VANILLA, VANILLA]
    placeBurst(s, "p2", BURST)
    return s
}

// 選択待ちに順に答える。バースト宣言は activate、thenPay は断る、破棄は先頭を選ぶ
function drive(s: GameState, activate: boolean): string[] {
    const prompts: string[] = []
    for (let i = 0; i < 16 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        prompts.push(`${pc.pid}:${pc.prompt}`)
        if (pc.burstActivate) {
            handleAction(s, pc.pid, activate ? { type: "resolveChoice", option: "発動する" } : { type: "resolveChoice" })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            // thenPay の確認などは断る
            handleAction(s, pc.pid, { type: "resolveChoice" })
        }
    }
    return prompts
}

console.log("=== 1. バーストを発動する：破棄は使用者の手札から2枚、適用は破棄の後 ===")
{
    const s = game("burst-yes")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ストロングドローを使用できる")
    assert(s.pendingChoice?.burstActivate?.cardId === BURST, "ドロー直後に相手のバースト宣言確認が出る（宣言は条件の時点）")
    assert(s.players.p1.hand.length === 3, "確認の時点ではまだ破棄していない（手札3枚）")
    const prompts = drive(s, true)
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(prompts.some((p) => p.startsWith("p1:") && p.includes("破棄するカード")), "破棄の選択は使用者に聞かれる")
    assert(s.players.p1.hand.length === 1, `使用者の手札は3枚引いて2枚破棄で1枚（実際 ${s.players.p1.hand.length}）`)
    assert(s.players.p2.hand.length === 2, "相手の手札は破棄されない")
    assert(s.players.p2.reserve === 13, `バースト適用で増えた3枚ぶんリザーブへ（実際 ${s.players.p2.reserve}）`)
    const log = s.log.join("\n")
    assert(log.indexOf("手札からロクケラトプスを破棄した") < log.indexOf("ボイドからコア3個"), "破棄の後にバーストが適用される")
}

console.log("=== 2. バーストを発動しない：破棄は通常どおり起きる ===")
{
    const s = game("burst-no")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ストロングドローを使用できる")
    drive(s, false)
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p1.hand.length === 1, `使用者の手札は1枚（実際 ${s.players.p1.hand.length}）`)
    assert(s.players.p2.hand.length === 2, "相手の手札は破棄されない")
    assert(s.players.p2.reserve === 10 && s.players.p2.burst === BURST, "バーストは発動せずセットしたまま")
}


console.log("=== 3. 別エントリのマジック（エクストラドロー）でも残りは使用者の効果 ===")
{
    const s = game("extra-draw")
    s.players.p1.hand = ["SD01-034"] // エクストラドロー（メイン：2枚ドロー。その後1枚オープンし赤スピリットなら手札へ）
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "エクストラドローを使用できる")
    assert(s.pendingChoice?.burstActivate?.cardId === BURST, "ドロー直後に相手のバースト宣言確認が出る")
    drive(s, false)
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p1.hand.length === 3, `使用者は2枚引いてオープンした赤スピリットも手札へ（実際 ${s.players.p1.hand.length}）`)
    assert(s.players.p2.hand.length === 2, "相手の手札は増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1584）")
