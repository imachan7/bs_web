// smoke パート922（ブロック時の BP+ は常時効果＝ブロックしている間、いまの Lv で見る。旧：同時発揮の列で後回しにした誘発は解決時点の Lv で見直す（公式Q2717。2026-11-13）。
// Lv が下がれば止まる規則（2026-12-04 確定）で、スフィアロイドを先に解決しても BP+2000 は残らない）
import { act, assert, createGame, createInstance, currentLevel, declareBlock, effectiveBp, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const LUTE = "BS09-045" // 光輝の勇者皇リュート（自分のスピリットをブロックした相手を Lv1 として扱う）
const ATTACKER = "BS01-002" // ロクケラトプス
const SPHERE = "BS02-037" // スフィアロイド（Lv2『このスピリットのブロック時』BP+2000。Lv1 1000／Lv2 2000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LUTE).name === "光輝の勇者皇リュート", "LUTEは光輝の勇者皇リュート")
    assert(getCard(ATTACKER).name === "ロクケラトプス", "ATTACKERはロクケラトプス")
    const sphere = getCard(SPHERE)
    assert(sphere.name === "スフィアロイド" && sphere.effects.some((e) => e.kind === "aura" && e.aura.filter?.blocking === true && JSON.stringify(e.levels) === "[2]"), "SPHEREはLv2だけのブロック中BP+を持つ")
}

function blockScene(interactive: boolean): { s: GameState; sphere: ReturnType<typeof createInstance> } {
    const s = createGame("q2717", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "white" })
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.field.spirits.push(createInstance(LUTE, s.turn, 1))
    const atk = createInstance(ATTACKER, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    const sphere = createInstance(SPHERE, s.turn, 2)
    s.players.p2.field.spirits.push(sphere)
    refreshLevelAsOverrides(s)
    assert(currentLevel(sphere).level === 2, "ブロック前のスフィアロイドは Lv2")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
    assert(declareBlock(s, "p2", sphere.instanceId) === null, "ブロックできる")
    return { s, sphere }
}

console.log("=== 1. リュートがブロック時に Lv1 にすると、スフィアロイドの Lv2 だけのブロック中 BP+2000 は止まる（Q2717 の後の規則） ===")
{
    const { s, sphere } = blockScene(false)
    assert(s.pendingChoice === null, "ブロック時の誘発はリュートだけなので解決順は聞かない")
    assert(currentLevel(sphere).level === 1, "スフィアロイドは Lv1 として扱う")
    assert(effectiveBp(s, "p2", sphere) === 1000, "Lv2 の BP+2000 は効かない（Lv1 の BP1000 のまま）")
}

console.log("=== 2. 対照：リュートがいなければ、Lv2 のブロック中 BP+2000 が効く ===")
{
    const s = createGame("q2717-ctl", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = createInstance(ATTACKER, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    const sphere = createInstance(SPHERE, s.turn, 2)
    s.players.p2.field.spirits.push(sphere)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
    assert(declareBlock(s, "p2", sphere.instanceId) === null, "ブロックできる")
    assert(effectiveBp(s, "p2", sphere) === 4000, "Lv2 の BP2000 ＋ ブロック中 BP+2000")
}

console.log("すべてのチェックに合格しました 🎉（part922）")
