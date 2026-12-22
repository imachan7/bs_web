// smoke パート1222（『バトル時』の期間なし BP+ は、アタック・ブロックしている間だけ効く。aura の heading:"battle" と firstBattleOfTurn）
import { assert, createGame, createInstance, effectiveBp, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const BLASTER = "SJ14-11"
const TRICERA = "BS24-007"
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(BLASTER).name === "セイクリッド・ブラスター" && getCard(TRICERA).name === "スチーム・トリケラ", "カード名")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, level: number): CardInstance {
    const inst = createInstance(cardId, s.turn, getCard(cardId).levels.find((l) => l.level === level)!.cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const fight = (s: GameState, attacker: CardInstance, blocker: CardInstance | null): void => {
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: blocker?.instanceId ?? null, directed: false } as never
}

console.log("=== heading:battle：アタック中もブロック中も効き、バトルしていなければ効かない ===")
{
    const s = game("battle-heading")
    const me = put(s, "p1", BLASTER, 1)
    const ally = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    const base = effectiveBp(s, "p1", me)
    fight(s, me, null)
    assert(effectiveBp(s, "p1", me) === base + 2000, "アタック中（ブロック前）はBP+2000")
    fight(s, foe, me)
    assert(effectiveBp(s, "p1", me) === base + 2000, "ブロック中はBP+2000")
    fight(s, ally, foe)
    assert(effectiveBp(s, "p1", me) === base, "ほかのスピリットのバトルでは増えない")
    s.battle = null as never
    assert(effectiveBp(s, "p1", me) === base, "バトルが終われば戻る")
}

console.log("=== firstBattleOfTurn：最初のバトルだけ。ブロック側でも効く ===")
{
    const s = game("first-battle")
    const me = put(s, "p1", TRICERA, 2)
    const foe = put(s, "p2", VANILLA, 1)
    const base = effectiveBp(s, "p1", me)
    s.attacksThisTurn = 1
    fight(s, me, null)
    assert(effectiveBp(s, "p1", me) === base + 6000, "最初のアタックはBP+6000")
    s.turnPlayer = "p2"
    fight(s, foe, me)
    assert(effectiveBp(s, "p1", me) === base + 6000, "相手のターンの最初のバトルでブロックしてもBP+6000")
    s.attacksThisTurn = 2
    assert(effectiveBp(s, "p1", me) === base, "2回目のバトルでは増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1222）")
