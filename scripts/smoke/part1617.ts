// smoke パート1617（BS37-064 ナマケル・BS37-065 巨人王子バラタ・BS37-CP01・BS37-CP02 と新部品 deckMillBonus。docs/design/FUUIN_REMAINING_A.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const NAMAKERU = "BS37-064" // ナマケル（青・スピリット・コスト4）
const BARATA = "BS37-065" // 巨人王子バラタ（青・スピリット・コスト4）
const REVOL = "BS37-CP01" // 加速戦士リボル・レッド（赤・スピリット・コスト4）
const GALE = "BS37-CP02" // 加速戦士ゲイル・グリーン（緑・スピリット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ACCEL_1 = "BS37-004" // スピノスレッガー（スピリット・【アクセル】持ち）
const ACCEL_2 = "BS37-005" // 壬獣アクセルエッジ（スピリット・【アクセル】持ち）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NAMAKERU).name === "ナマケル" && getCard(NAMAKERU).type === "spirit", "BS37-064はナマケル")
    assert(getCard(BARATA).name === "巨人王子バラタ" && getCard(BARATA).type === "spirit", "BS37-065は巨人王子バラタ")
    assert(getCard(REVOL).name === "加速戦士リボル・レッド" && getCard(REVOL).type === "spirit", "BS37-CP01は加速戦士リボル・レッド")
    assert(getCard(GALE).name === "加速戦士ゲイル・グリーン" && getCard(GALE).type === "spirit", "BS37-CP02は加速戦士ゲイル・グリーン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ACCEL_1).name === "スピノスレッガー" && getCard(ACCEL_2).name === "壬獣アクセルエッジ", "アクセル持ち2種")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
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

console.log("=== 1. BS37-064 ナマケル（deckMillBonus）：成立・重複不可・一般破棄 ===")
{
    const s = game("namakeru-hit")
    put(s, "p1", NAMAKERU, 4) // Lv2
    s.players.p1.tegamoto.push(ACCEL_1, ACCEL_2, VANILLA) // アクセル2枚＋非アクセル1枚
    s.players.p2.tegamoto.push(ACCEL_1) // 相手手元は数えない

    const oppDeckBefore = s.players.p2.deck.length
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(oppDeckBefore - s.players.p2.deck.length === 3, `Lv2エンド時1枚+手元アクセル2枚=3枚破棄（実際=${oppDeckBefore - s.players.p2.deck.length}）`)

    // 重複不可：2体目のナマケルを置いても +2 のまま（+4 にならない）
    put(s, "p1", NAMAKERU, 1) // Lv1
    const oppDeckBefore2 = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(oppDeckBefore2 - s.players.p2.deck.length === 4, `重複不可で2+2=4枚破棄（実際=${oppDeckBefore2 - s.players.p2.deck.length}）`)
}

console.log("=== 2. BS37-064 ナマケル（deckMillBonus）：不成立（手元アクセル0・自分デッキ破棄） ===")
{
    const s = game("namakeru-miss")
    put(s, "p1", NAMAKERU, 4) // Lv2
    s.players.p1.tegamoto.push(VANILLA) // 非アクセルのみ
    s.players.p2.tegamoto.push(ACCEL_1, ACCEL_2) // 相手手元のみ

    const oppDeckBefore = s.players.p2.deck.length
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(oppDeckBefore - s.players.p2.deck.length === 1, `手元アクセル0なら素の1枚破棄（実際=${oppDeckBefore - s.players.p2.deck.length}）`)

    // 自分のデッキ破棄には加算されない
    s.players.p1.tegamoto.push(ACCEL_1, ACCEL_2)
    const ownDeckBefore = s.players.p1.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(ownDeckBefore - s.players.p1.deck.length === 1, `自分デッキ破棄には加算されない（実際=${ownDeckBefore - s.players.p1.deck.length}）`)
}

console.log("=== 3. BS37-065 巨人王子バラタ（AuraCounter ownTegamotoCards）：成立・不成立 ===")
{
    const s = game("barata-hit")
    const b = put(s, "p1", BARATA, 1) // Lv1 素BP 5000
    assert(effectiveBp(s, "p1", b) === 5000, `手元0ならBP5000（実際=${effectiveBp(s, "p1", b)}）`)

    s.players.p1.tegamoto.push(ACCEL_1, ACCEL_2, VANILLA)
    s.players.p2.tegamoto.push(ACCEL_1)
    assert(effectiveBp(s, "p1", b) === 11000, `手元アクセル2枚でBP+6000→11000（実際=${effectiveBp(s, "p1", b)}）`)
}

console.log("=== 4. BS37-CP01 加速戦士リボル・レッド：メインアクセル・アタック時ドロー ===")
{
    // メイン【アクセル】
    const s = game("cp01-accel")
    s.phase = "main"
    s.players.p1.hand = [REVOL]
    // デッキ上3枚（先頭がデッキトップ）：ACCEL_1, VANILLA, ACCEL_2
    s.players.p1.deck = [ACCEL_1, VANILLA, ACCEL_2, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-CP01-e1" })
    assert(s.players.p1.tegamoto.includes(REVOL), "アクセル発揮後、自身は手元へ置かれる")
    assert(s.players.p1.hand.includes(ACCEL_1) && s.players.p1.hand.includes(ACCEL_2), "オープンしたアクセル2枚を手札に加える")
    assert(s.players.p1.hand.length === 2, `手札は加えた2枚のみ（実際=${s.players.p1.hand.length}）`)
    assert(s.players.p1.deck.length === 3, `残り1枚はデッキ下へ戻る（デッキ枚数=${s.players.p1.deck.length}）`)

    // Lv2 アタック時：両陣営で同名除外して2種類→2枚ドロー
    const s2 = game("cp01-atk")
    const r1 = put(s2, "p1", REVOL, 3) // Lv2
    put(s2, "p1", REVOL, 1) // 同名
    put(s2, "p2", GALE, 1) // 相手側に別名の加速戦士
    const handBefore = s2.players.p1.hand.length
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: r1.instanceId })
    assert(s2.players.p1.hand.length === handBefore + 2, `両陣営で異なるカード名2種類→2枚ドロー（増分=${s2.players.p1.hand.length - handBefore}）`)

    // Lv1 アタック時はドローしない
    const s3 = game("cp01-atk-lv1")
    const rLv1 = put(s3, "p1", REVOL, 1) // Lv1
    const handBefore3 = s3.players.p1.hand.length
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: rLv1.instanceId })
    assert(s3.players.p1.hand.length === handBefore3, `Lv1ではアタック時ドローしない（増分=${s3.players.p1.hand.length - handBefore3}）`)
}

console.log("=== 5. BS37-CP02 加速戦士ゲイル・グリーン：メインアクセル・召喚時コア追加 ===")
{
    // メイン【アクセル】
    const s = game("cp02-accel")
    s.phase = "main"
    s.players.p1.hand = [GALE]
    s.players.p1.deck = [VANILLA, ACCEL_1, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-CP02-e1" })
    assert(s.players.p1.tegamoto.includes(GALE), "CP02アクセル発揮後、自身は手元へ置かれる")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ACCEL_1, "オープンしたアクセル1枚のみ手札に加える")

    // 召喚時：相手に別名の加速戦士1体＋召喚した自身で2種類→ボイドからコア2個
    const s2 = game("cp02-summon")
    s2.phase = "main"
    put(s2, "p2", REVOL, 1)
    s2.players.p1.hand = [GALE]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const summoned = s2.players.p1.field.spirits.find((x) => x.cardId === GALE)!
    assert(summoned.cores === 1 + 2, `両陣営で2種類→初期1+ボイド2=3コア（実際=${summoned.cores}）`)

    // 召喚時（同名重複）：自分の場に同名CP02が既にいても1種類→ボイドからコア1個のみ
    const s3 = game("cp02-summon-dup")
    s3.phase = "main"
    put(s3, "p1", GALE, 1)
    s3.players.p1.hand = [GALE]
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const summoned3 = s3.players.p1.field.spirits[s3.players.p1.field.spirits.length - 1]!
    assert(summoned3.cores === 1 + 1, `同名2体でも1種類→初期1+ボイド1=2コア（実際=${summoned3.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1617）")
