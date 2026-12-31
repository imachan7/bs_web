// smoke パート2320：《煌臨》・入れ替えで同じカードに替わっても「ターンに1回」は使用済みのまま（Q14041・Q14049）
import { assert, createGame, fireTrigger, getCard, handleAction, putOnField, runTurnStart } from "./helpers"
import { isOnceUsed } from "../../server/src/logic/oncePerTurn"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"

const DONNER = "BS40-043" // アタック/ブロック時、ターンに1回回復・煌臨：武装
const VANILLA = "BS01-002"
const DUKE = "CB07-X01" // 「ターンに1回」の起動能力・煌臨：赤

function game(seed: string) {
    const s = createGame(seed, { p1: "A", p2: "B" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.interactiveTargets = false
    s.players.p1.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

{
    assert(getCard(DONNER).name === "雷神機ドンナー" && getCard(DUKE).name === "デュークモン", "カードの確認")
}
{
    const s = game("once-kourin")
    const me = putOnField(s, "p1", DONNER, 2)
    s.players.p1.hand = [DONNER]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(!me.isRested, "前提: 1回目は回復した")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }) === null, "同じカードを煌臨")
    assert(me.kourinOrigins?.length === 1, "前提: 重なった")
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    assert(me.isRested, "Q14049: 別のカードでも同じスピリットなので、もう回復しない")
    s.turn += 1
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    assert(!me.isRested, "次のターンは回復する")
}
{
    const s = game("once-swap")
    const me = putOnField(s, "p1", DONNER, 2)
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    assert(!me.isRested, "前提: 1回目は回復した")
    me.activatedUsedTurn = { "CB07-X01-e3": s.turn }
    me.kyoshuUsed = { turn: s.turn, count: 1 }
    swapCardWithFieldSpirit(s, "p1", DONNER, me, "refreshed", "hand", "hand")
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    assert(me.isRested, "Q14041: 同じカードと入れ替えても、もう回復しない")
    assert(me.kyoshuUsed !== undefined, "【強襲】の回数も同じカードなら残る")
    // 別のカードの「ターンに1回」は、替わった後の分として新しく使える
    swapCardWithFieldSpirit(s, "p1", VANILLA, me, "refreshed", "hand", "hand")
    assert(me.kyoshuUsed === undefined, "別のカードに替わったら【強襲】の回数は数え直す")
    swapCardWithFieldSpirit(s, "p1", DUKE, me, "refreshed", "hand", "hand")
    assert(isOnceUsed(s, "p1", me, { id: "CB07-X01-e3" }, "activatedUsedTurn"), "起動能力の「ターンに1回」も使用済みのまま")
    assert(!isOnceUsed(s, "p1", me, { id: "CB07-X01-e2" }, "triggeredUsedTurn"), "使っていない効果は使える")
}
console.log("すべてのチェックに合格しました 🎉（part2320）")
