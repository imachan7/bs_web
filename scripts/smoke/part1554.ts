// smoke パート1554（十二神皇編の部品 #1503：moveSoulCore to:"life"・封印中の条件・封印した出来事・optional確認）
// 規則は docs/design/TWELVE_GODS_GENERIC_QA.md Q988〜994。実カードはまだ無いのでテスト用カードで確かめる
import {
assert,
createGame,
createInstance,
enableSoulCore,
getCard,
handleAction,
refreshLevelAsOverrides,
resolveAction,
runTurnStart,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { effectiveBp} from "../../shared/rules"
import { CARD_DB} from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FUUIN_SP = "TEST-FUUIN-1554"

CARD_DB.set(FUUIN_SP, {
...getCard(VANILLA),
cardId: FUUIN_SP,
name: "テスト用封印スピリット",
levels: [
{ level: 1, cores: 1, bp: 1000},
{ level: 2, cores: 3, bp: 3000},
],
effects: [
{
// 自分の《封印》の効果発揮後、ボイドからコア1個をリザーブに置く（出来事が出たことの観測用）
id: "TEST-FUUIN-1554-e1",
kind: "fieldEvent",
event: "ownKeywordActivated",
keywordActivatedFilter: "fuuin",
subjectFilter: { kinds: ["spirit"]},
levels: null,
action: { type: "placeCores", from: "void", to: "reserve", count: 1},
},
{
// このスピリットはBP+5000（ソウルコアが自分のライフにある間だけ）
id: "TEST-FUUIN-1554-e2",
kind: "aura",
levels: null,
aura: {
type: "bp",
target: "self",
amount: 5000,
condition: { soulCoreIn: { whose: "own", zone: "life"}},
},
},
],
})

function game(seed: string, interactive = false): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
s.interactiveTargets = interactive
runTurnStart(s)
s.turn = 3
enableSoulCore(s) // 両者リザーブにソウルコア（数値に含む）
s.players.p1.reserve = 10
s.players.p2.reserve = 10
s.players.p1.life = 5
s.players.p2.life = 5
s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
const inst = createInstance(cardId, s.turn, cores)
s.players[pid].field.spirits.push(inst)
if (withSoul) {
s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId}
inst.soulCoreOn = true
}
refreshLevelAsOverrides(s)
return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
assert(getCard(FUUIN_SP).name === "テスト用封印スピリット", "テスト用カードが登録されている")
}

console.log("=== 1. スピリットの上のソウルコアを封印（ライフ+1・コア-1・所在life・出来事・封印中が効く） ===")
{
const s = game("fuuin-basic")
const me = put(s, "p1", FUUIN_SP, 3, true) // Lv2・ソウルコア含む3個
assert(effectiveBp(s, "p1", me) === 3000, "封印前はが効かずBP3000")
resolveAction(s, "p1", me, { type: "moveSoulCore", from: "field", to: "life", optional: true})
assert(s.players.p1.life === 6, `ライフが6になる（実際=${s.players.p1.life}）`)
assert(me.cores === 2, `個体のコアが2個になる（実際=${me.cores}）`)
assert(s.players.p1.soulCore?.zone === "life", "ソウルコアの所在がlife")
assert(s.players.p1.reserve === 11, `封印した出来事でリザーブ+1（実際=${s.players.p1.reserve}）`)
assert(effectiveBp(s, "p1", me) === 6000, `封印後はでLv1 BP1000+5000=6000（実際=${effectiveBp(s, "p1", me)}）`)
}

console.log("=== 2. ソウルコア1個だけの個体が自身を消滅させながら封印（Q993・消滅した個体が主体の出来事） ===")
{
const s = game("fuuin-vanish")
const me = put(s, "p1", FUUIN_SP, 1, true) // ソウルコア1個だけ
put(s, "p1", FUUIN_SP, 1) // 出来事の聞き手（消滅する個体自身は場にいないため）
resolveAction(s, "p1", me, { type: "moveSoulCore", from: "self", to: "life", optional: true})
assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "封印した個体は消滅している")
assert(s.players.p1.life === 6, `ライフが6になる（実際=${s.players.p1.life}）`)
assert(s.players.p1.soulCore?.zone === "life", "ソウルコアはライフにある")
assert(s.players.p1.reserve === 11, `消滅した個体が主体の出来事が出てリザーブ+1（実際=${s.players.p1.reserve}）`)
}

console.log("=== 3. 相手のソウルコアが相手のライフにあっても自分のは効かない ===")
{
const s = game("fuuin-opponent")
const me = put(s, "p1", FUUIN_SP, 1)
s.players.p2.soulCore = { zone: "life"}
s.players.p2.life = 6
assert(effectiveBp(s, "p1", me) === 1000, `自分のソウルコアがライフに無いのでBP1000のまま（実際=${effectiveBp(s, "p1", me)}）`)
}

console.log("=== 4. ライフへ通常コアを置く効果ではソウルコアは動かない ===")
{
const s = game("fuuin-normal-cores")
// ソウルコアはリザーブ（reserve10に含む）。リザーブからライフへ10個置こうとしても通常コア9個だけが動く
resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "life", count: 10})
assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
assert(s.players.p1.reserve === 1, `リザーブはソウルコア1個だけ残る（実際=${s.players.p1.reserve}）`)
assert(s.players.p1.life === 14, `ライフは通常コア9個ぶん増えて14（実際=${s.players.p1.life}）`)
}

console.log("=== 5. optional の確認を断ると動かない／受けると封印する（Q988・対話あり） ===")
{
const s = game("fuuin-decline", true)
const me = put(s, "p1", FUUIN_SP, 3, true)
resolveAction(s, "p1", me, { type: "moveSoulCore", from: "field", to: "life", optional: true})
assert(s.pendingChoice?.kind === "option", "置くかどうかの確認が出る")
assert(s.players.p1.life === 5 && me.cores === 3, "確認の間はまだ動いていない")
    handleAction(s, "p1", { type: "resolveChoice", option: "\u3010\u5c01\u5370\u3011\u3057\u306a\u3044" })
assert(s.players.p1.life === 5 && me.cores === 3, "断ったらライフもコアも変わらない")
assert(s.players.p1.soulCore?.zone === "instance", "ソウルコアは個体の上に残る")
assert(s.players.p1.reserve === 10, "出来事も出ない")

resolveAction(s, "p1", me, { type: "moveSoulCore", from: "field", to: "life", optional: true})
assert(s.pendingChoice?.kind === "option", "もう一度確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "\u3010\u5c01\u5370\u3011\u3059\u308b" })
assert(s.players.p1.life === 6 && me.cores === 2, "受けたら封印が進む")
assert(s.players.p1.soulCore?.zone === "life", "ソウルコアの所在がlife")
assert(s.players.p1.reserve === 11, "出来事が出てリザーブ+1")
}

console.log("=== 6. 既にライフにあるソウルコアは再封印できない ===")
{
const s = game("fuuin-again")
const me = put(s, "p1", FUUIN_SP, 3, true)
resolveAction(s, "p1", me, { type: "moveSoulCore", from: "field", to: "life", optional: true})
assert(s.players.p1.life === 6 && s.players.p1.reserve === 11, "1回目の封印が済んでいる")
resolveAction(s, "p1", me, { type: "moveSoulCore", to: "life", optional: true})
assert(s.players.p1.life === 6, "2回目はライフが増えない")
assert(s.players.p1.reserve === 11, "2回目は出来事も出ない")
}

console.log("すべてのチェックに合格しました 🎉（part1554）")
