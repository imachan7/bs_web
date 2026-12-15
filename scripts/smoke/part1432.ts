// smoke パート1432（#1261：フォースクローク BS32-079 のバースト event 誤記 ownLifeLost→ownLifeDamaged。
// ライフ減少の通常条件で発動することと、validate-cards が許可外の burst event を落とすこと）
import {
    assert,
    createGame,
    createInstance,
    fireFieldEventTriggers,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { validateCards } from "../validate-cards"

const FORCECLOAK = "BS32-079" // フォースクローク（白・コスト5・マジック。Sバースト：自分のライフ減少後）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.reserve = 0 // thenPay のフラッシュは払えない形にして、バースト本体だけ見る
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): void {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
}

console.log("=== 前提: カードの機械確認 ===")
{
    const card = getCard(FORCECLOAK)
    assert(card.name === "フォースクローク" && card.type === "magic", "079はフォースクローク")
    const burst = card.effects.find((e) => e.kind === "burst")
    assert(burst?.kind === "burst" && burst.event === "ownLifeDamaged" && burst.sBurst === true, "079のバースト条件は ownLifeDamaged（Sバースト）")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
}

console.log("=== 1. ライフ減少（ownLifeLost の発火形）で通常条件のまま発動し、相手スピリット1体が手札に戻る ===")
{
    const s = game("case1")
    put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", FORCECLOAK)
    // ライフ減少の発火点と同じ形（burstCheck が ownLifeDamaged へ読み替える経路）
    fireFieldEventTriggers(s, "p1", "ownLifeLost", undefined, undefined, undefined, undefined, { lifeReduced: 1 })
    assert(s.players.p1.burst === null, "バーストが発動してスロットが空く")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが場を離れる")
    assert(s.players.p2.hand.includes(VANILLA), "相手スピリットが手札に戻る")
    assert(s.players.p1.trashCards.includes(FORCECLOAK), "発動したカードはトラッシュへ行く（thenPay は払えず不発）")
    // 通常条件では「起導で発動していたら」のブロックされない付与は付かない
    const unblockable = (s.timedEffects ?? []).some((r) => r.content.some((c) => c.type === "unblockable"))
    assert(!unblockable, "通常条件ではブロックされない付与は置かれない")
}

console.log("=== 2. validate-cards が許可外の burst event（ownLifeLost）を落とす ===")
{
    const card = getCard(FORCECLOAK)
    assert(validateCards([card]).length === 0, "実データは検査を通る")
    const broken = structuredClone(card)
    const burst = broken.effects.find((e) => e.kind === "burst")
    if (burst?.kind === "burst") (burst as { event: string }).event = "ownLifeLost"
    const issues = validateCards([broken])
    assert(issues.some((i) => i.message.includes("ownLifeLost")), `ownLifeLost を落とす（実際: ${issues.map((i) => i.message).join(" / ")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1432）")
