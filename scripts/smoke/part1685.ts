// smoke パート1685（BS37 u03：N2 accelCostMod・F2 alsoOnReturnByOpponent。#1679）
import {
assert,
createGame,
createInstance,
getCard,
refreshLevelAsOverrides,
runTurnStart,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { attachBrave} from "../../server/src/logic/brave"
import { flushBounces, markBounce} from "../../server/src/logic/bounce"
import { handAbilityEffectiveCost} from "../../shared/cost"

const SHEEP = "BS37-047" // グロリアス・シープ -機人モード-（白・コスト10）
const SHEEP_X = "BS35-X04" // 未の十二神皇グロリアス・シープ
const ELEPHANT = "BS37-077" // 象魔神（青・ブレイヴ・コスト4）
const HOST = "BS37-046" // 巨神機スライド・ゲルム（白・コスト7）
const ACCEL = "BS37-026" // ロードバシリー（緑・3(2)）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(SHEEP).name === "グロリアス・シープ -機人モード-" && getCard(SHEEP).cost === 10, "BS37-047はグロリアス・シープ -機人モード-")
assert(getCard(SHEEP_X).name === "未の十二神皇グロリアス・シープ", "BS35-X04は未の十二神皇グロリアス・シープ")
assert(getCard(ELEPHANT).name === "象魔神" && getCard(ELEPHANT).type === "brave", "BS37-077は象魔神")
assert(getCard(HOST).cost === 7, "BS37-046はコスト7")
}

function game(seed: string): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "white", p2: "purple"})
s.interactiveTargets = false
runTurnStart(s)
s.turn = 3
s.players.p1.reserve = 10
s.players.p2.reserve = 10
s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
const inst = createInstance(cardId, s.turn, cores)
s.players[pid].field.spirits.push(inst)
refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N2: 左合体ホストのアタック中だけ手札が-1 ===")
{
const s = game("accel-cost-mod")
const host = put(s, "p1", HOST, 1)
const brave = createInstance(ELEPHANT, s.turn, 0)
attachBrave(s, "p1", host, brave, { slot: "left"})
const accel = getCard(ACCEL)
// アタックしていない間は効かない
assert(handAbilityEffectiveCost(s, "p1", 3, ["green"], accel) === 3, "1a: アタック前は3のまま")
s.phase = "attack"
s.turnPlayer = "p1"
s.battle = { attackerInstanceId: host.instanceId, blockerInstanceId: null, directed: false}
assert(handAbilityEffectiveCost(s, "p1", 3, ["green"], accel) === 2, "1b: 左合体ホストのアタック中は2")
// 相手の手札には効かない
assert(handAbilityEffectiveCost(s, "p2", 3, ["green"], accel) === 3, "1c: 相手には効かない")
}

console.log("=== 2. N2: 右合体では効かない ===")
{
const s = game("accel-cost-mod-right")
const host = put(s, "p1", HOST, 1)
const brave = createInstance(ELEPHANT, s.turn, 0)
attachBrave(s, "p1", host, brave, { slot: "right"})
s.phase = "attack"
s.turnPlayer = "p1"
s.battle = { attackerInstanceId: host.instanceId, blockerInstanceId: null, directed: false}
assert(handAbilityEffectiveCost(s, "p1", 3, ["green"], getCard(ACCEL)) === 3, "2: 右合体では3のまま")
}

console.log("=== 3. F2: 相手の効果でグロリアス・シープが戻るとき手札から無償召喚 ===")
{
const s = game("return-free-summon")
const sheep = put(s, "p1", SHEEP_X, 1)
s.players.p1.hand = [SHEEP]
s.currentEffectSource = { pid: "p2", type: "magic", colors: ["purple"]}
markBounce(s, "p1", sheep, "hand")
s.currentEffectSource = undefined as never
flushBounces(s)
assert(s.players.p1.field.spirits.some((i) => i.cardId === SHEEP), "3a: BS37-047が無償召喚される")
assert(s.players.p1.hand.includes(SHEEP_X), "3b: 戻されたスピリットは手札へ")
}

console.log("=== 4. F2: 自分の効果で戻すときは召喚できない ===")
{
const s = game("return-free-summon-own")
const sheep = put(s, "p1", SHEEP_X, 1)
s.players.p1.hand = [SHEEP]
s.currentEffectSource = { pid: "p1", type: "magic", colors: ["white"]}
markBounce(s, "p1", sheep, "hand")
s.currentEffectSource = undefined as never
flushBounces(s)
assert(!s.players.p1.field.spirits.some((i) => i.cardId === SHEEP), "4: 自分の効果では召喚されない")
assert(s.players.p1.hand.includes(SHEEP), "4b: BS37-047は手札に残る")
}

console.log("=== 5. F2: 名前が合わないスピリットが戻っても召喚できない ===")
{
const s = game("return-free-summon-name")
const vanilla = put(s, "p1", VANILLA, 1)
s.players.p1.hand = [SHEEP]
s.currentEffectSource = { pid: "p2", type: "magic", colors: ["purple"]}
markBounce(s, "p1", vanilla, "deckBottom")
s.currentEffectSource = undefined as never
flushBounces(s)
assert(!s.players.p1.field.spirits.some((i) => i.cardId === SHEEP), "5: 名前不一致では召喚されない")
}

console.log("すべてのチェックに合格しました 🎉（part1685）")
