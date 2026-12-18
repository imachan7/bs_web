// smoke パート1555（十二神皇編の残りの部品 #1514：hasAccel の絞り込み・
// 手元を数える counter・手元かトラッシュから手札へ戻す moveCards・効果発揮後の出来事）
// 規則は docs/design/TWELVE_GODS_GENERIC_QA.md Q1006。実カードはテスト用カードで確かめる
import {
assert,
createGame,
createInstance,
getCard,
handleAction,
refreshLevelAsOverrides,
resolveAction,
runTurnStart,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { CARD_DB} from "../../server/src/logic/GameState"
import { setCardLookup} from "../../shared/cardDb"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1552 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・赤シンボル1・バニラ）
const FLASH_MAGIC = "BS01-121" // フレイムダンス（赤・マジック・フラッシュ）

const ACCEL_DRAW = "TEST-ACCEL-1555-DRAW"
const ACCEL_DRAW_EID = "TEST-ACCEL-1555-DRAW-e1"
const ACCEL_PAY = "TEST-ACCEL-1555-PAY"
const ACCEL_PAY_EID = "TEST-ACCEL-1555-PAY-e1"
const DISCARD_SELF = "TEST-ACCEL-1555-DISCARD"
const LISTENER = "TEST-ACCEL-1555-LISTENER"

function registerTestCards(): void {
const redBase = getCard(VANILLA)
const accelAction: EffectAction = {
type: "sequence",
actions: [
{ type: "draw", count: 1},
{ type: "settleDerived"},
{ type: "redirectUsedMagic", to: "tegamoto"},
],
}
CARD_DB.set(ACCEL_DRAW, {
...redBase,
cardId: ACCEL_DRAW,
name: "テスト用アクセル・ドロー1555",
cost: 6,
reduction: ["red", "red", "red"],
effects: [
{
id: ACCEL_DRAW_EID,
kind: "handActivated",
timing: "flash",
cost: { pay: 4, reduction: ["red", "red"]},
asSpiritEffect: true,
action: accelAction,
},
],
})
CARD_DB.set(ACCEL_PAY, {
...redBase,
cardId: ACCEL_PAY,
name: "テスト用アクセル・破壊ドロー1555",
cost: 5,
reduction: ["red", "red"],
effects: [
{
id: ACCEL_PAY_EID,
kind: "handActivated",
timing: "flash",
cost: { pay: 3, reduction: ["red"]},
asSpiritEffect: true,
action: {
type: "pay",
cost: { type: "destroy", count: 1},
then: accelAction,
},
},
],
})
// discardSelf 型の手札使用効果はアクセルではない（hasAccel で数えない）
CARD_DB.set(DISCARD_SELF, {
...redBase,
cardId: DISCARD_SELF,
name: "テスト用手札破棄1555",
effects: [
{
id: "TEST-ACCEL-1555-DISCARD-e1",
kind: "handActivated",
timing: "flash",
cost: { discardSelf: true},
action: { type: "draw", count: 1},
},
],
})
// 自分のアクセルの効果発揮後、1枚ドロー（出来事が出たことの観測用）
CARD_DB.set(LISTENER, {
...redBase,
cardId: LISTENER,
name: "テスト用アクセル聞き手1555",
effects: [
{
id: "TEST-ACCEL-1555-LISTENER-e1",
kind: "fieldEvent",
event: "ownKeywordActivated",
keywordActivatedFilter: "accel",
levels: null,
action: { type: "draw", count: 1},
},
],
})
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
assert(getCard(FLASH_MAGIC).name === "フレイムダンス" && getCard(FLASH_MAGIC).type === "magic", "FLASH_MAGICはマジック")
assert(getCard(LISTENER).name === "テスト用アクセル聞き手1555", "テスト用カードが登録されている")
}

function game(seed: string, interactive = false): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
s.interactiveTargets = interactive
runTurnStart(s)
s.turn = 3
s.players.p1.reserve = 10
s.players.p2.reserve = 10
s.players.p1.hand = []
s.players.p2.hand = []
s.players.p1.field.spirits = []
s.players.p2.field.spirits = []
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

function enterBattleFlash(s: GameState): void {
const attacker = put(s, "p1", VANILLA, 1)
assert(handleAction(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId}) === null, "アタック宣言")
assert(handleAction(s, "p2", { type: "pass"}) === null, "p2がフラッシュをパスしてp1へ")
assert(s.isFlashTiming && s.priorityPlayer === "p1", "p1のフラッシュタイミングに入っている")
}

console.log("=== 1. 手元のアクセル持ちを数える（ownTegamotoCards＋hasAccel） ===")
{
const s = game("accel1555-count")
// アクセル持ち2枚・持たない1枚・discardSelf型1枚
s.players.p1.tegamoto = [ACCEL_DRAW, ACCEL_PAY, VANILLA, DISCARD_SELF]
const deckBefore = s.players.p1.deck.length
resolveAction(s, "p1", null, {
type: "draw",
count: 1,
countCounter: { ownTegamotoCards: { hasAccel: true}},
})
assert(s.players.p1.deck.length === deckBefore - 2, `1: 手元のアクセル持ち2枚ぶんドロー（残デッキ=${s.players.p1.deck.length}）`)
assert(s.players.p1.hand.length === 2, "1: 手札が2枚増えている")
}

console.log("=== 2. アクセルを使って手元へ → 効果発揮後の誘発が出る／マジックの手元置きでは出ない ===")
{
const s = game("accel1555-fire")
put(s, "p1", LISTENER, 1)
enterBattleFlash(s)
s.players.p1.hand = [ACCEL_DRAW]
const deckBefore = s.players.p1.deck.length
assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_DRAW_EID}) === null, "2: アクセル使用成功")
assert(s.players.p1.tegamoto.includes(ACCEL_DRAW), "2: 使ったカードが手元にある")
// 本体の1枚＋聞き手の誘発1枚
assert(s.players.p1.deck.length === deckBefore - 2, `2: 本体と誘発で2枚ドロー（残デッキ=${s.players.p1.deck.length}）`)
assert(s.players.p1.hand.length === 2, "2: 手札が2枚")

// マジックを手元へ置く経路（redirectUsedMagic）では誘発が出ない
const s2 = game("accel1555-magic")
put(s2, "p1", LISTENER, 1)
s2.magicsInUse = [{ id: "test-magic-use", pid: "p1", cardId: FLASH_MAGIC}]
const deckBefore2 = s2.players.p1.deck.length
resolveAction(s2, "p1", null, { type: "redirectUsedMagic", to: "tegamoto", magicUseId: "test-magic-use"})
assert(s2.players.p1.tegamoto.includes(FLASH_MAGIC), "2: マジックが手元に置かれている")
assert(s2.players.p1.deck.length === deckBefore2 && s2.players.p1.hand.length === 0, "2: マジックの手元置きでは誘発が出ない")
}

console.log("=== 3. 「〜することで」を断ってトラッシュへ → 誘発が出ない（Q1006・対話あり） ===")
{
const s = game("accel1555-decline", true)
put(s, "p1", LISTENER, 1)
enterBattleFlash(s)
put(s, "p2", VANILLA, 1)
s.players.p1.hand = [ACCEL_PAY]
const deckBefore = s.players.p1.deck.length
assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_PAY_EID}) === null, "3: 使用宣言は通る")
assert(s.pendingChoice!== null && s.pendingChoice.confirm === true, "3: 「〜することで」の発動確認が出る")
assert(handleAction(s, "p1", { type: "resolveChoice"}) === null, "3: 確認を断る（スキップ）")
assert(s.pendingChoice === null, "3: 選択待ち解消")
assert(!s.players.p1.tegamoto.includes(ACCEL_PAY), "3: 手元に置かれない")
assert(s.players.p1.trashCards.includes(ACCEL_PAY), "3: トラッシュに置かれる")
assert(s.players.p1.deck.length === deckBefore && s.players.p1.hand.length === 0, "3: ドローも誘発も無い")
}

console.log("=== 4. 手元かトラッシュのアクセル持ちを手札に戻す（BS37-018の形） ===")
{
// 4a: 両方にある（非対話は手元優先）
const s = game("accel1555-recover-a")
s.players.p1.tegamoto = [ACCEL_DRAW]
s.players.p1.trashCards = [ACCEL_PAY, VANILLA]
resolveAction(s, "p1", null, {
type: "moveCards",
from: "tegamoto",
alsoFrom: "trash",
count: 1,
dest: "hand",
pick: { hasAccel: true},
})
assert(s.players.p1.hand.includes(ACCEL_DRAW), "4a: 手元のアクセル持ちが手札に戻った")
assert(s.players.p1.tegamoto.length === 0 && s.players.p1.trashCards.includes(ACCEL_PAY), "4a: トラッシュ側はそのまま")

// 4b: 手元に無くトラッシュだけにある
const s2 = game("accel1555-recover-b")
s2.players.p1.tegamoto = [VANILLA]
s2.players.p1.trashCards = [ACCEL_PAY]
resolveAction(s2, "p1", null, {
type: "moveCards",
from: "tegamoto",
alsoFrom: "trash",
count: 1,
dest: "hand",
pick: { hasAccel: true},
})
assert(s2.players.p1.hand.includes(ACCEL_PAY), "4b: トラッシュのアクセル持ちが手札に戻った")
assert(s2.players.p1.tegamoto.includes(VANILLA), "4b: 手元の対象外はそのまま")

// 4c: 対話ありで両方にある → ゾーンを聞き、トラッシュを選んで再開
const s3 = game("accel1555-recover-c", true)
s3.players.p1.tegamoto = [ACCEL_DRAW]
s3.players.p1.trashCards = [ACCEL_PAY]
resolveAction(s3, "p1", null, {
type: "moveCards",
from: "tegamoto",
alsoFrom: "trash",
count: 1,
dest: "hand",
pick: { hasAccel: true},
})
assert(s3.pendingChoice!== null && s3.pendingChoice.kind === "option", "4c: ゾーン選択が出る")
assert(handleAction(s3, "p1", { type: "resolveChoice", option: "トラッシュから選ぶ"}) === null, "4c: トラッシュを選んで再開")
assert(s3.pendingChoice === null, "4c: 選択待ち解消")
assert(s3.players.p1.hand.includes(ACCEL_PAY), "4c: トラッシュのアクセル持ちが手札に戻った")
assert(s3.players.p1.tegamoto.includes(ACCEL_DRAW), "4c: 手元側はそのまま")
}

console.log("すべてのチェックに合格しました 🎉（part1555）")
