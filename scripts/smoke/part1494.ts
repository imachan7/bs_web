// smoke パート1494（BSC20_24 u22：BSC22-078 姫械マーニのソウルコア有無、BSC22-081 銀燐竜ニーズホッグの Lv2 疲労ブロック）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MANI = "BSC22-078" // 姫械マーニ（白・スピリット・コスト2）
const NIDHOGG = "BSC22-081" // 銀燐竜ニーズホッグ（白・スピリット・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MANI).name === "姫械マーニ" && getCard(MANI).type === "spirit", "MANIは姫械マーニ")
    assert(getCard(NIDHOGG).name === "銀燐竜ニーズホッグ" && getCard(NIDHOGG).type === "spirit", "NIDHOGGは銀燐竜ニーズホッグ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. BSC22-078 姫械マーニ：ソウルコアありでアタック（BP+3000＋トラッシュから3個リザーブへ） ===")
{
    const s = game("u22-078-soul")
    const mani = put(s, "p1", MANI, 1)
    putSoulCoreOn(s, "p1", mani)
    s.players.p1.trashCores = 5
    const beforeReserve = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: mani.instanceId })
    assert(effectiveBp(s, "p1", mani) === 4000, "アタック中BP+3000（1000→4000）")
    assert(s.players.p1.trashCores === 2, "トラッシュのコアが3個減る（5→2）")
    assert(s.players.p1.reserve === beforeReserve + 3, "リザーブのコアが3個増える")
}

console.log("=== 2. BSC22-078 姫械マーニ：ソウルコアあり・トラッシュ不足（2個）ならあるだけリザーブへ ===")
{
    const s = game("u22-078-short")
    const mani = put(s, "p1", MANI, 1)
    putSoulCoreOn(s, "p1", mani)
    s.players.p1.trashCores = 2
    const beforeReserve = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: mani.instanceId })
    assert(s.players.p1.trashCores === 0, "トラッシュのコア2個をすべて移動（2→0）")
    assert(s.players.p1.reserve === beforeReserve + 2, "リザーブに2個だけ増える")
}

console.log("=== 3. BSC22-078 姫械マーニ：ソウルコアなしではコアが動かない ===")
{
    const s = game("u22-078-nosoul")
    const mani = put(s, "p1", MANI, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCores = 5
    const beforeReserve = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: mani.instanceId })
    assert(effectiveBp(s, "p1", mani) === 4000, "ソウルコアなしでもアタック中BP+3000は効く")
    assert(s.players.p1.trashCores === 5, "ソウルコアなしではトラッシュから動かない")
    assert(s.players.p1.reserve === beforeReserve, "ソウルコアなしではリザーブは増えない")
}

console.log("=== 4. BSC22-081 銀燐竜ニーズホッグ：Lv2は疲労状態でブロックでき、ブロック中BP+5000 ===")
{
    const s = game("u22-081-lv2")
    const atk = put(s, "p1", VANILLA, 1)
    const def = put(s, "p2", NIDHOGG, 2) // Lv2（2コア・BP3000）
    def.isRested = true
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const res = handleAction(s, "p2", { type: "block", instanceId: def.instanceId })
    assert(res === null, "Lv2は疲労状態でも相手アタックをブロックできる")
    assert(effectiveBp(s, "p2", def) === 8000, "ブロック中BP+5000（3000→8000）")
}

console.log("=== 5. BSC22-081 銀燐竜ニーズホッグ：Lv1は疲労状態でブロックできない ===")
{
    const s = game("u22-081-lv1")
    const atk = put(s, "p1", VANILLA, 1)
    const def = put(s, "p2", NIDHOGG, 1) // Lv1（1コア）
    def.isRested = true
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const res = handleAction(s, "p2", { type: "block", instanceId: def.instanceId })
    assert(res !== null, "Lv1は疲労状態でブロックできない")
}

console.log("すべてのチェックに合格しました 🎉（part1494）")
