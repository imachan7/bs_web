// smoke パート78（効果の無効化・読み替え層 その1）
//
//   - BS05-075 ブレイブチャージ: action "attackTriggersAsBlockThisTurn"
//     （CardInstance.attackTriggersAsBlockThisTurn。『アタック時』効果を『ブロック時』にも発揮する）
//   - BS04-086 古代闘技場 Lv1: kind "bpBuffSuppression"
//     （相手の「BPを+する」効果を発揮させない。BP増加アクション＝buff.ts のレジストリ包み込み、
//      BP増加オーラ＝effectiveBp のオーラ走査、の2経路をふさぐ）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    resolveAction,
    timedHas,
    endTurn,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { fireTrigger } from "../../server/src/logic/EffectModules"

function setup(seed: string, p1Color: string, p2Color: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: p1Color, p2: p2Color })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

// 常時効果（見出しつき）はバトルの配役を見るので、誘発を直接起こす代わりに配役を作る
function asBlocker(s: GameState, inst: { instanceId: string }): void {
    s.battle = { attackerInstanceId: "x", blockerInstanceId: inst.instanceId, directed: false }
}
function asAttacker(s: GameState, inst: { instanceId: string }): void {
    s.battle = { attackerInstanceId: inst.instanceId, blockerInstanceId: null, directed: false }
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

console.log("=== BS05-075 ブレイブチャージ：『アタック時』効果が『ブロック時』に発揮されるようになる ===")
{
    const s = setup("bravecharge-test", "green", "red")
    // BS01-004 ドラグノ偵察兵 Lv1：『このスピリットのアタック時』に自身をBP+2000（誘発はこれ1つだけ）
    const spirit = put(s, "p1", "BS01-004", 1)
    const before = effectiveBp(s, "p1", spirit)

    asBlocker(s, spirit)
    assert(
        effectiveBp(s, "p1", spirit) === before,
        "通常はブロック時に『アタック時』効果は発揮されない",
    )

    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "triggerSwap", from: "onAttack" }], duration: "turn", side: "own" }, spirit.instanceId, undefined, "magic")
    assert(timedHas(s, spirit, "triggerSwap"), "対象に読み替えフラグが立つ")

    asBlocker(s, spirit)
    const afterBlock = effectiveBp(s, "p1", spirit)
    assert(afterBlock > before, "読み替え後はブロック時に『アタック時』効果が発揮される")

    // 書き換えは「追加」で、元の『アタック時』でも発揮する（Q24677。2026-11-13 ユーザー確定）
    asAttacker(s, spirit)
    assert(
        effectiveBp(s, "p1", spirit) > before,
        "『アタック時』にも引き続き発揮する（追加）",
    )

    endTurn(s)
    assert(
        !timedHas(s, spirit, "triggerSwap"),
        "ターン終了で読み替えフラグがリセットされる",
    )
}

console.log("--- 対象を取らなかった場合（自分のスピリットがいない）は不発 ---")
{
    const s = setup("bravecharge-notarget-test", "green", "red")
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "triggerSwap", from: "onAttack" }], duration: "turn", side: "own" }, undefined, undefined, "magic")
    assert(s.winner === null, "対象不在でもエラーにならず続行する")
}

console.log("=== BS04-086 古代闘技場 Lv1：自分のアタックステップ中、相手の「BPを+する」効果は発揮されない ===")
{
    const s = setup("arena-bpsuppress-test", "blue", "red")
    const arena = createInstance("BS04-086", s.turn, 0) // 古代闘技場 Lv1（維持コア0）
    s.players.p1.field.nexuses.push(arena)
    const enemy = put(s, "p2", "BS01-001", 1) // ゴラドン（相手のスピリット）
    const base = effectiveBp(s, "p2", enemy)

    // メインステップ（抑止の窓の外）では相手のBP+効果はそのまま通る
    resolveAction(s, "p2", null, { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", side: "own", count: 1 }, enemy.instanceId, undefined, "magic")
    assert(effectiveBp(s, "p2", enemy) === base + 3000, "メインステップでは相手のBP+効果は通る")

    s.phase = "attack" // 自分（p1）のアタックステップ＝闘技場の抑止が効く窓
    const inWindow = effectiveBp(s, "p2", enemy)
    resolveAction(s, "p2", null, { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", side: "own", count: 1 }, enemy.instanceId, undefined, "magic")
    assert(
        effectiveBp(s, "p2", enemy) === inWindow,
        "自分のアタックステップ中は相手のBP増加アクションが発揮されない",
    )

    // 自分（闘技場の持ち主）のBP+効果は抑止されない
    const mine = put(s, "p1", "BS01-001", 1)
    const mineBase = effectiveBp(s, "p1", mine)
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "bp", amount: 2000 }], duration: "turn", side: "own", count: 1 }, mine.instanceId, undefined, "magic")
    assert(effectiveBp(s, "p1", mine) === mineBase + 2000, "持ち主自身のBP+効果は抑止されない")
}

console.log("--- BP増加オーラ（相手のネクサス/スピリット由来）も抑止される ---")
{
    const s = setup("arena-aura-test", "blue", "purple")
    const enemy = put(s, "p2", "BS01-031", 1) // デス・ハーデス（紫のバニラスピリット）
    // BS01-102 主無き古城 Lv1：持ち主の紫のスピリットすべてをBP+1000（phaseTurn 指定なし＝常時）
    const buffNexus = createInstance("BS01-102", s.turn, 0)
    s.players.p2.field.nexuses.push(buffNexus)
    const buffed = effectiveBp(s, "p2", enemy)

    const arena = createInstance("BS04-086", s.turn, 0)
    s.players.p1.field.nexuses.push(arena)
    assert(effectiveBp(s, "p2", enemy) === buffed, "メインステップ中はオーラも通常どおり乗る")

    s.phase = "attack"
    assert(
        effectiveBp(s, "p2", enemy) < buffed,
        "自分のアタックステップ中は相手のBP増加オーラも発揮されない",
    )

    endTurn(s) // p2 のターンへ（闘技場の turn:"own" が外れる）
    s.phase = "attack"
    assert(effectiveBp(s, "p2", enemy) === buffed, "相手のターンのアタックステップでは抑止されない")
}
