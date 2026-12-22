// smoke パート1437（#1264：光翼之太刀 BS33-078 でアルティメットを選んでも効果が発揮されない。
// designate で確定した対象を timedEffect target:"lastTargets" が受けるとき、filter に kinds が
// 無いと matchesTarget の既定 ["spirit"] でアルティメットが落ちていた。placeLastTargets で
// kinds 未指定時は種別で弾かないようにした。同型の BS28-078（バーストセット中のアルティメット指定）も確認）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState } from "./helpers"

const KOUYOKU = "BS33-078" // 光翼之太刀（白マジック・コスト3。自分のスピリット/アルティメット1体をBP+3000し、疲労状態でブロックできる）
const MIST_BARRAGE = "BS28-078" // ミストバラッジ（白マジック・コスト2。バーストセット中は相手のスピリット/アルティメットを指定できる）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（Lv3・BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ。Lv1・BP1000）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KOUYOKU).name === "光翼之太刀" && getCard(KOUYOKU).type === "magic", "BS33-078は光翼之太刀")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
}

console.log("=== 1. 光翼之太刀で自分のアルティメットを選ぶとBP+3000と疲労ブロックが付く ===")
{
    const s = game("kouyoku-ultimate")
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ult) === 6000, `使用前はBP6000（実際: ${effectiveBp(s, "p1", ult)}）`)
    s.players.p1.hand = [KOUYOKU]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `光翼之太刀を使用できる（実際: ${err}）`)
    assert(effectiveBp(s, "p1", ult) === 9000, `アルティメットがBP+3000される（実際: ${effectiveBp(s, "p1", ult)}）`)
    assert(timedHas(s, ult, "canBlockWhileRested"), "アルティメットに疲労状態ブロックが付く")
}

console.log("=== 2. 光翼之太刀で自分のスピリットを選んだ場合は従来どおり両方付く ===")
{
    const s = game("kouyoku-spirit")
    const spirit = createInstance(VANILLA, s.turn, 1)
    s.players.p1.field.spirits.push(spirit)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [KOUYOKU]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `光翼之太刀を使用できる（実際: ${err}）`)
    assert(effectiveBp(s, "p1", spirit) === 4000, `スピリットがBP+3000される（実際: ${effectiveBp(s, "p1", spirit)}）`)
    assert(timedHas(s, spirit, "canBlockWhileRested"), "スピリットに疲労状態ブロックが付く")
}

console.log("=== 3. 同型: ミストバラッジで相手のアルティメットを指定するとライフを減らせなくなる ===")
{
    const s = game("mist-barrage-ultimate")
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    placeBurst(s, "p1", VANILLA)
    s.players.p1.hand = [MIST_BARRAGE]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `ミストバラッジを使用できる（実際: ${err}）`)
    assert(timedHas(s, ult, "noLifeDamage"), "相手アルティメットにライフを減らせない効果が付く")
}

console.log("すべてのチェックに合格しました 🎉（part1437）")
