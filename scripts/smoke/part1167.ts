// smoke パート1167（BS24 黄 Y2：071 のバトル終了時の自壊とUトリガーの破壊されない・072 のヒット札コスト以下のブロックされない・094 のドロー倍化の払い。
// docs/design/BS24_PLAN_yellow.md の 071-2・071-3・072-2・094-2）
import { assert, act, createGame, createInstance, getCard, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const U071 = "BS24-071" // アルティメット・コリスタル（黄・アルティメット・コスト3・Lv3 BP7000）
const U072 = "BS24-072" // アルティメット・エンジュ（黄・アルティメット・コスト4・Lv3 BP8000）
const N094 = "BS24-094" // 封印されし魔導書図書館（黄・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST2 = "BS01-003" // テラノセイバー（コスト2。Uトリガーのヒット札用）
const COST3 = "BS01-010" // チャクラムバット（コスト3・BP1000。ブロック側用）
const DRAW_MAGIC = "BS01-135" // パワーオーラ（マジック・コスト3・フラッシュで1枚ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(U071).name === "アルティメット・コリスタル" && getCard(U071).type === "ultimate" && getCard(U071).cost === 3, "U071はコスト3のアルティメット")
    assert(getCard(U072).name === "アルティメット・エンジュ" && getCard(U072).cost === 4, "U072はコスト4")
    assert(getCard(N094).name === "封印されし魔導書図書館" && getCard(N094).type === "nexus", "N094はネクサス")
    assert(getCard(VANILLA).cost === 1 && getCard(COST2).cost === 2 && getCard(COST3).cost === 3, "コスト1/2/3の札")
    assert(getCard(DRAW_MAGIC).name === "パワーオーラ" && getCard(DRAW_MAGIC).type === "magic", "DRAW_MAGICはマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}

// フラッシュタイミングを両者パスで閉じる（優先権の持ち主から）
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && !s.pendingChoice) {
        if (act(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

console.log("=== 1. 071-2/071-3 動く: ヒットしてブロックされず、バトル終了時の自壊を破壊されないが防ぐ ===")
{
    const s = game("y2-071-hit-unblocked")
    const ult = put(s, "p1", U071, 1)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)] // Uトリガーのコスト1 → ヒット
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コリスタルでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 4, "ライフが1減った")
    assert(s.players.p1.field.ultimates.includes(ult), "ヒットしていればバトル終了時の自壊を防いで残る")
    assert(ult.isRested, "アタックで疲労している")
    assert(s.players.p2.trashCards.includes(VANILLA), "Uトリガーで置いた札がトラッシュにある")
}

console.log("=== 2. 071-2 動かない: ヒットしなければバトル終了時に自壊する ===")
{
    const s = game("y2-071-miss")
    const ult = put(s, "p1", U071, 1)
    s.players.p2.deck = [U071, ...Array.from({ length: 39 }, () => VANILLA)] // Uトリガーのコスト3 → ヒットしない
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コリスタルでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!s.players.p1.field.ultimates.includes(ult), "ヒットしなければバトル終了時に破壊される")
    assert(s.players.p1.trashCards.includes(U071), "自壊してトラッシュへ行く")
}

console.log("=== 3. 071-3 動く: ヒットしていればBP比べで負けても破壊されない ===")
{
    const s = game("y2-071-hit-blocked")
    const ult = put(s, "p1", U071, 1)
    const blk = put(s, "p2", U072, 1) // BP8000 でブロック
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コリスタルでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "エンジュでブロック")
    closeFlash(s)
    assert(s.players.p1.field.ultimates.includes(ult), "BP比べで負けても破壊されない")
    assert(s.players.p2.field.ultimates.includes(blk), "ブロッカーは残る")
}

console.log("=== 4. 072-2 動く: ヒット札コスト2ならコスト2以下の相手にブロックされない ===")
{
    const s = game("y2-072-hit")
    const ult = put(s, "p1", U072, 1)
    const small = createInstance(VANILLA, s.turn, 1)
    const big = createInstance(COST3, s.turn, 1)
    s.players.p2.field.spirits.push(small, big)
    s.players.p2.deck = [COST2, ...Array.from({ length: 39 }, () => VANILLA)] // Uトリガーのコスト2 → ヒット
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "エンジュでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: small.instanceId }) !== null, "コスト1のスピリットにはブロックされない")
    assert(act(s, "p2", { type: "block", instanceId: big.instanceId }) === null, "コスト3のスピリットはブロックできる")
    closeFlash(s)
    assert(s.players.p2.trashCards.includes(COST3), "BP比べでブロッカーが破壊された")
    assert(s.players.p1.field.ultimates.includes(ult), "エンジュは残る")
}

console.log("=== 5. 072-2 動かない: ヒットしなければコスト1の相手にもブロックされる ===")
{
    const s = game("y2-072-miss")
    const ult = put(s, "p1", U072, 1)
    const small = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(small)
    s.players.p2.deck = [U072, ...Array.from({ length: 39 }, () => VANILLA)] // Uトリガーのコスト4 → ヒットしない
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "エンジュでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: small.instanceId }) === null, "ヒットしなければコスト1にもブロックされる")
    closeFlash(s)
    assert(s.players.p2.trashCards.includes(VANILLA), "ブロッカーはBP比べで破壊された")
}

console.log("=== 6. 094-2 動く: 自分のマジックのドローをネクサスの疲労で払って倍にする ===")
{
    const s = game("y2-094-pay")
    const atk = createInstance(VANILLA, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    const nexus = createInstance(N094, s.turn, 1) // コア1 → Lv2
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.hand = [DRAW_MAGIC]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュでパワーオーラ")
    takeLifeAndResolve(s, "p2")
    assert(nexus.isRested, "ドローを倍にするためにネクサスを疲労させた")
    assert(s.players.p1.hand.length === 2, "1枚ドローが倍になって2枚引けた")
    assert(s.players.p1.deck.length === 38, "デッキから2枚減った")
}

console.log("=== 7. 094-2 動かない: ネクサスが疲労済みなら倍にならない ===")
{
    const s = game("y2-094-rested")
    const atk = createInstance(VANILLA, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    const nexus = createInstance(N094, s.turn, 1)
    nexus.isRested = true
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.hand = [DRAW_MAGIC]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュでパワーオーラ")
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 1, "疲労済みなら1枚のまま")
    assert(s.players.p1.deck.length === 39, "デッキから1枚しか減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1167）")
