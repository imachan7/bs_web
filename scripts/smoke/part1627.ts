// smoke パート1627（#1614：BS38-039 blockerMinCost／BS38-046 symbolFix kinds／BS38-064 costDelta combinedOnly／
// BS39-047 battleLockWhileBattling fromHandOnly。docs/design/FUUIN_REMAINING_B.md §1）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instAllCosts, instanceSymbolCount, timedMagicLocked } from "../../shared/rules"

const JUGGLING = "BS38-039" // 壬の道化ジャグリンガリアン（黄・コスト8・漂精・Lv2は2コア）
const DRILL = "BS38-046" // 丁の爆獣ドリルサイクラッシャー（青・コスト6・爆蒼・Lv2は2コア）
const WISDOM = "BS38-064" // No.39 ハイウィズダム（黄・ネクサス・コスト3・Lv2は1コア）
const DOBER = "BS39-047" // 庚戌将ドーベルドッグ（青・コスト8・十冠・Lv2は3コア）
const PENTAN = "BS37-049" // レーシングペンタン（黄・コスト2・漂精）
const CANDY = "BS06-055" // コットン・キャンデル（黄・コスト4）
const METAL = "BS01-008" // メタルバーン（赤・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const BAKUSO = "BS37-063" // 己の爆獣ヨロイサイダー（爆蒼）
const BRAVE = "BS19-076" // ジャッククリ（黄・ブレイヴ・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JUGGLING).name === "壬の道化ジャグリンガリアン" && getCard(JUGGLING).family.includes("漂精"), "BS38-039 は漂精")
    assert(getCard(DRILL).name === "丁の爆獣ドリルサイクラッシャー" && getCard(DRILL).family.includes("爆蒼"), "BS38-046 は爆蒼")
    assert(getCard(WISDOM).name === "No.39 ハイウィズダム" && getCard(WISDOM).type === "nexus", "BS38-064 はネクサス")
    assert(getCard(DOBER).name === "庚戌将ドーベルドッグ" && getCard(DOBER).family.includes("十冠"), "BS39-047 は十冠")
    assert(getCard(PENTAN).family.includes("漂精") && getCard(CANDY).cost === 4 && getCard(METAL).cost === 3, "漂精・コスト4・コスト3の脇役")
    assert(getCard(BAKUSO).family.includes("爆蒼") && getCard(BRAVE).type === "brave", "爆蒼とブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    const first = s.priorityPlayer
    const second: PlayerId = first === "p1" ? "p2" : "p1"
    assert(handleAction(s, first, { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, second, { type: "pass" }) === null, "フラッシュパス2")
}

console.log("=== 1. blockerMinCost：コスト4以上のブロッカーはブロックされなかった扱い ===")
{
    const s = game("mincost-hit")
    put(s, "p1", JUGGLING, 2) // Lv2
    const attacker = put(s, "p1", PENTAN, 1)
    const blocker = put(s, "p2", CANDY, 1) // コスト4
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore - 1, "BPを比べずライフが1減る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "ブロッカーは破壊されない")
}

console.log("=== 2. blockerMinCost：コスト3のブロッカーは通常どおりBPを比べる ===")
{
    const s = game("mincost-miss")
    put(s, "p1", JUGGLING, 2)
    const attacker = put(s, "p1", PENTAN, 1) // BP1000
    const blocker = put(s, "p2", METAL, 1) // コスト3・BP3000
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore, "ライフは減らない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === attacker.instanceId), "BP比べでアタッカーが破壊される")
}

console.log("=== 3. symbolFix kinds：爆蒼のスピリットとアルティメット置き場の個体が青2つになる ===")
{
    const s = game("symbolfix-kinds")
    s.players.p1.soulCore = { zone: "life" }
    put(s, "p1", DRILL, 2) // Lv2・自身も爆蒼
    const ally = put(s, "p1", BAKUSO, 1)
    // 爆蒼のアルティメットは未収録のため、爆蒼個体をアルティメット置き場に置いて kinds の読みだけを確かめる
    const ult = createInstance(BAKUSO, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    const other = put(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ally) === 2 && ally.symbolsOverrideContinuous?.join() === "blue,blue", "爆蒼スピリットは青2つ")
    assert(instanceSymbolCount(ult) === 2 && ult.symbolsOverrideContinuous?.join() === "blue,blue", "爆蒼アルティメットも青2つ")
    assert(other.symbolsOverrideContinuous === undefined, "爆蒼でない個体は変わらない")
}

console.log("=== 4. costDelta combinedOnly：合体スピリットだけコスト2になる ===")
{
    const s = game("combined-only")
    put(s, "p1", WISDOM, 1) // Lv2
    const host = put(s, "p1", CANDY, 1) // コスト4
    const solo = put(s, "p1", METAL, 1) // コスト3
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(instAllCosts(host).includes(2), "合体スピリットはコスト2として扱う")
    assert(!instAllCosts(solo).includes(2), "合体していないスピリットはコスト2にならない")
}

console.log("=== 5. fromHandOnly：手札のマジックだけ止まり、手元・トラッシュからは止まらない ===")
{
    const s = game("from-hand-only")
    s.players.p1.soulCore = { zone: "life" }
    const attacker = put(s, "p1", DOBER, 3) // Lv2・十冠
    put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "十冠がアタック")
    assert(timedMagicLocked(s, "p2", true) === true, "相手は手札のマジックを使用できない")
    assert(timedMagicLocked(s, "p2", false) === false, "手札以外（手元・トラッシュ）からのマジックは止まらない")
}

console.log("すべてのチェックに合格しました 🎉（part1627）")
