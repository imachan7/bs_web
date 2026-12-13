// smoke パート1374（BS31 u12 / F12：ownLifeNotLostThisTurn 040-2・F1＋onBattleEnd wasAttacker：044-2）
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

const SAIUN = "BS31-040" // 機巧武者サイウン（白・コスト3・Lv2:2コア/Lv3:4コア）
const USUGANE = "BS31-044" // 源氏八騎 薄金ストライカー（白・コスト5・Lv2:2コア）
const HIKAZU = "BS31-041" // 源氏八騎 日数ディフェンダー（白・コスト3・「源氏」スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SAIUN).name === "機巧武者サイウン" && getCard(SAIUN).type === "spirit", "SAIUNは機巧武者サイウン")
    assert(getCard(USUGANE).name === "源氏八騎 薄金ストライカー" && getCard(USUGANE).type === "spirit", "USUGANEは源氏八騎 薄金ストライカー")
    assert(getCard(HIKAZU).name === "源氏八騎 日数ディフェンダー" && getCard(HIKAZU).name.includes("源氏"), "HIKAZUは名前に源氏を含むスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

function advanceToOpponentMain(s: GameState): void {
    // p1 のメイン → アタック → ターン終了で p2 のメインステップへ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1アタックステップへ")
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "p1ターン終了してp2メインステップへ")
    assert(s.turnPlayer === "p2" && s.phase === "main", "p2のメインステップになっている")
}

console.log("=== 1. F12 動く（ライフが減っていない相手のエンドステップ：通常1個・ソウルコアあり3個） ===")
{
    // 1a: ソウルコアなし → 1個
    const s1 = game("case1a-f12-normal")
    s1.players.p1.soulCore = { zone: "reserve" }
    const saiun1 = putSpirit(s1, "p1", SAIUN, 2) // Lv2
    advanceToOpponentMain(s1)
    assert(handleAction(s1, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
    assert(handleAction(s1, "p2", { type: "endTurn" }) === null, "p2ターン終了（エンドステップ経由）")
    assert(saiun1.cores === 3, `ライフが減っていない相手のエンドステップで1個置かれる（実測: ${saiun1.cores}）`)

    // 1b: ソウルコアあり → 合計3個（1+2）
    const s2 = game("case1b-f12-soulcore")
    const saiun2 = putSpirit(s2, "p1", SAIUN, 2) // Lv2
    putSoulCoreOn(s2, "p1", saiun2)
    advanceToOpponentMain(s2)
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
    assert(handleAction(s2, "p2", { type: "endTurn" }) === null, "p2ターン終了（エンドステップ経由）")
    assert(saiun2.cores === 5, `ソウルコアが置かれていれば合計3個置かれる（実測: ${saiun2.cores}）`)
}

console.log("=== 2. F12 動かない（そのターンに自分のライフが減っていた／減った後に増えて戻っても不発） ===")
{
    const s = game("case2-f12-life-lost")
    const saiun = putSpirit(s, "p1", SAIUN, 2) // Lv2
    putSoulCoreOn(s, "p1", saiun)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    advanceToOpponentMain(s)
    // p2 アタックステップで p1 のライフを減らす
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス(p1)")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス(p2)")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.lifeLostThisTurn?.p1 === true, "p1のライフ減少が記録されている")
    // 減った後に元の数に戻しても「減っていなかった」にはならない（Q5297）
    s.players.p1.life += 1
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "p2ターン終了（エンドステップ経由）")
    assert(saiun.cores === 2, `ライフが減っていたターンはソウルコアがあってもコアを置かない（実測: ${saiun.cores}）`)
}

console.log("=== 3. F1＋onBattleEnd wasAttacker 動く（ソウルコアありで「源氏」がバトル終了時に回復・ターン1回） ===")
{
    const s = game("case3-044-2-works")
    const usugane = putSpirit(s, "p1", USUGANE, 2) // Lv2
    putSoulCoreOn(s, "p1", usugane)
    const hikazu = putSpirit(s, "p1", HIKAZU, 1)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    // 1回目のアタック
    assert(handleAction(s, "p1", { type: "attack", instanceId: hikazu.instanceId }) === null, "源氏スピリットが1回目アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス(p1)")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバトル終了")
    assert(hikazu.isRested === false, "バトル終了時に付与効果で回復する")

    // 2回目のアタック（ターンに1回のため回復しない）
    assert(handleAction(s, "p1", { type: "attack", instanceId: hikazu.instanceId }) === null, "回復したので2回目アタックできる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス(p1)")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けて2回目バトル終了")
    assert(hikazu.isRested === true, "ターンに1回のため2回目のバトル終了時は回復しない")
}

console.log("=== 4. F1＋onBattleEnd wasAttacker 動かない（ソウルコア無し／ブロッカー時） ===")
{
    // 4a: ソウルコアが薄金ストライカーに置かれていない
    const s1 = game("case4a-044-2-no-soulcore")
    s1.players.p1.soulCore = { zone: "reserve" }
    putSpirit(s1, "p1", USUGANE, 2) // Lv2 だがソウルコア無し
    const hikazu1 = putSpirit(s1, "p1", HIKAZU, 1)

    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: hikazu1.instanceId }) === null, "アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "パス(p2)")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "パス(p1)")
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(hikazu1.isRested === true, "ソウルコアが無いため付与されず回復しない")

    // 4b: ブロッカーとしてバトル終了しても回復しない（相手ターン＋wasAttacker=false）
    const s2 = game("case4b-044-2-blocker")
    const usugane2 = putSpirit(s2, "p1", USUGANE, 2)
    putSoulCoreOn(s2, "p1", usugane2)
    const hikazu2 = putSpirit(s2, "p1", HIKAZU, 2) // Lv2 BP6000
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1) // BP1000
    advanceToOpponentMain(s2)
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2がアタック")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス(p1)")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス(p2)")
    declareBlock(s2, "p1", hikazu2.instanceId)
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス(p1)")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス(p2)")
    assert(hikazu2.isRested === true, "ブロックしたバトル終了時は回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1374）")
