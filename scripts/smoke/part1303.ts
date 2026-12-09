// smoke パート1303（#888：BS29-048 のヒット効果と hitBonus の whileEntry BP+5000 が
// 上書き合わず、クリティカルヒットで +10000 になる。同じエントリの再発火では重ならない）
import {
    act,
    assert,
    bpBuffOf,
    createGame,
    createInstance,
    declareBlock,
    fireTrigger,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・スピリット）
const MAGIC2 = "BS02-088" // クロスファイア（赤・マジック・コスト2）
const S048 = "BS29-048" // アルティメット・シリマナイト

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言が通る")
}
// BS29-048-e1 の whileEntry 記録（BP+）の slot 一覧
function entryBpSlots(s: GameState): number[] {
    return s.timedEffects
        .filter((r) => r.whileEntry?.effectId === "BS29-048-e1" && r.content[0]?.type === "bp")
        .map((r) => r.whileEntry?.slot ?? -1)
        .sort((a, b) => a - b)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(S048).name === "アルティメット・シリマナイト", "048はアルティメット・シリマナイト")
    assert(getCard(VANILLA).type === "spirit" && getCard(VANILLA).cost === 1, "ロクケラトプスはスピリット・コスト1")
    assert(getCard(MAGIC2).type === "magic" && getCard(MAGIC2).cost === 2, "クロスファイアはマジック・コスト2")
}

console.log("=== 1. 動く：ヒット札がスピリットなら hit と hitBonus で BP+10000 ===")
{
    const s = game("part1303-hit-spirit")
    s.turnPlayer = "p2"
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    const sil = put(s, "p1", S048, 1)
    const attacker = put(s, "p2", VANILLA, 1)
    attack(s, "p2", attacker)
    assert(declareBlock(s, "p1", sil.instanceId) === null, "シリマナイトでブロックできる")
    assert(bpBuffOf(s, sil) === 10000, "ヒット効果と hitBonus で BP+10000")
    assert(JSON.stringify(entryBpSlots(s)) === JSON.stringify([0, 1]), "hit と hitBonus は別の slot の記録（0 と 1）")
    assert(s.players.p2.deck.length === 39, "ブロック時Uトリガーが札を1枚置いた")
}

console.log("=== 2. 動かない：ヒット札がスピリットでないときは hit だけで BP+5000 ===")
{
    const s = game("part1303-hit-magic")
    s.turnPlayer = "p2"
    s.players.p2.deck = [MAGIC2, ...Array.from({ length: 39 }, () => VANILLA)]
    const sil = put(s, "p1", S048, 1)
    const attacker = put(s, "p2", VANILLA, 1)
    attack(s, "p2", attacker)
    assert(declareBlock(s, "p1", sil.instanceId) === null, "シリマナイトでブロックできる")
    assert(bpBuffOf(s, sil) === 5000, "ヒット効果のBP+5000だけが付いた")
    assert(JSON.stringify(entryBpSlots(s)) === JSON.stringify([0]), "hit だけが記録される（slot 0）")
    assert(s.players.p2.deck.length === 39, "ブロック時Uトリガーが札を1枚置いた")
}

console.log("=== 3. 同じエントリの再発火では重ならない ===")
{
    const s = game("part1303-refire")
    s.turnPlayer = "p2"
    s.players.p2.deck = [VANILLA, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    const sil = put(s, "p1", S048, 1)
    const attacker = put(s, "p2", VANILLA, 1)
    attack(s, "p2", attacker)
    assert(declareBlock(s, "p1", sil.instanceId) === null, "シリマナイトでブロックできる")
    assert(bpBuffOf(s, sil) === 10000, "1回目の発火で BP+10000")
    // 同じバトルの中で同じエントリをもう1度発火させる（合体アタックの繰り返しなど、同じ手が
    // 2回解決される場面の再現）。2回目はデッキの次の札（スピリット）を置いて再度ヒットする
    fireTrigger(s, "p1", sil, "onBlock", "blocker")
    assert(bpBuffOf(s, sil) === 10000, "同じエントリの再発火でも BP+10000 のまま（重ならない）")
    assert(JSON.stringify(entryBpSlots(s)) === JSON.stringify([0, 1]), "再発火後も記録は slot 0・1 の2件だけ")
    assert(s.players.p2.deck.length === 38, "Uトリガーが札を2枚置いた")
}

console.log("すべてのチェックに合格しました 🎉（part1303）")
