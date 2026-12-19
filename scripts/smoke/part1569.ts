// smoke パート1569（#1553：継続効果の condition.soulCoreIn を kind ごとに封印中／封印なしで確かめる）
// 対象 kind: reviveOnDestroy・symbolAddGrant・keywordGrant・keyword・familyGrant・immunityGrant・
// symbolFix・costMod（加算／置換）・costDelta・extraStepAfterAttackStep・triggerSuppression・braveImmuneGrant
import {
act,
assert,
createGame,
createInstance,
destroySpirit,
effectiveCost,
enableSoulCore,
getCard,
refreshLevelAsOverrides,
runTurnStart,
spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { hasBounceImmunity, hasSuperArmorAgainst} from "../../shared/rules/constraints"
import { isTriggerSuppressed} from "../../shared/rules/triggerSuppression"
import { CARD_DB} from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const READIA = "BS35-005" // 甲の使徒レーディア（赤・十冠/皇獣）
const DRAFT = "BS38-075" // ドラフティングコール（黄マジック・コスト5）
const TEST = "TEST-SOULCOREIN-1569"
const TEST_STEP = "TEST-SOULCOREIN-STEP-1569"
const S = { soulCoreIn: { whose: "own", zone: "life"}} as const

CARD_DB.set(TEST, {
...getCard(VANILLA),
cardId: TEST,
name: "テスト用封印継続スピリット",
levels: [{ level: 1, cores: 1, bp: 1000}],
effects: [
{ id: "TEST-1569-e1", kind: "symbolAddGrant", levels: [1], target: "self", color: "white", condition: S},
{ id: "TEST-1569-e2", kind: "symbolFix", levels: [1], target: "self", count: 2, color: "blue", condition: S},
{ id: "TEST-1569-e3", kind: "costDelta", levels: [1], target: "self", setTo: 2, condition: S},
{ id: "TEST-1569-e4", kind: "braveImmuneGrant", levels: [1], target: "self", scope: "matchArmorColors", condition: S},
{ id: "TEST-1569-e5", kind: "familyGrant", levels: [1], target: "self", family: "十冠", condition: S},
{ id: "TEST-1569-e6", kind: "immunityGrant", levels: [1], target: "self", against: "bounce", toDeck: true, condition: S},
{ id: "TEST-1569-e7", kind: "keyword", keyword: "superArmor", levels: [1], colors: ["purple"], condition: S},
{ id: "TEST-1569-e8", kind: "keywordGrant", levels: [1], keyword: "superArmor", target: "ownAll", colors: ["green"], condition: S},
{ id: "TEST-1569-e9", kind: "costMod", levels: [1], amount: 2, colorFilter: "red", condition: S},
{ id: "TEST-1569-e10", kind: "triggerSuppression", levels: [1], trigger: "onDestroy", affectedSide: "both", kinds: ["spirit"], condition: S},
],
} as never)
CARD_DB.set(TEST_STEP, {
...getCard(VANILLA),
cardId: TEST_STEP,
name: "テスト用封印追加ステップスピリット",
levels: [{ level: 1, cores: 1, bp: 1000}],
effects: [
{ id: "TEST-STEP-1569-e1", kind: "extraStepAfterAttackStep", levels: [1], fixedStep: "refresh", condition: S},
],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(READIA).name === "甲の使徒レーディア" && getCard(READIA).family.includes("十冠"), "READIAは甲の使徒レーディア")
assert(getCard(DRAFT).name === "ドラフティングコール" && getCard(DRAFT).type === "magic" && getCard(DRAFT).cost === 5, "DRAFTはコスト5のマジック")
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLAは効果なし")
}

function game(seed: string, sealed: boolean): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
s.interactiveTargets = false
runTurnStart(s)
s.turn = 3
enableSoulCore(s)
s.players.p1.reserve = 10
s.players.p2.reserve = 10
s.players.p1.life = 5
s.players.p2.life = 5
s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
s.players.p1.soulCore = sealed? { zone: "life"}: { zone: "reserve"}
return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
const inst = createInstance(cardId, s.turn - 1, cores)
s.players[pid].field.spirits.push(inst)
refreshLevelAsOverrides(s)
return inst
}

for (const sealed of [true, false]) {
const label = sealed? "封印中": "封印なし"
console.log(`=== 1. 継続 kind 群（${label}） ===`)
const s = game(`1569-continuous-${sealed}`, sealed)
const me = put(s, "p1", TEST, 1)
const ally = put(s, "p1", VANILLA, 1)
refreshLevelAsOverrides(s)
assert((me.symbolsAddedContinuous?.length?? 0) === (sealed? 1: 0), `symbolAddGrant は${label}で${sealed? "効く": "効かない"}`)
assert((me.symbolsOverrideContinuous?.length?? 0) === (sealed? 2: 0), `symbolFix は${label}で${sealed? "効く": "効かない"}`)
assert((me.costAsContinuous?? null) === (sealed? 2: null), `costDelta は${label}で${sealed? "効く": "効かない"}`)
assert((me.braveImmuneMatchArmorColors ?? false) === sealed, `braveImmuneGrant は${label}で${sealed? "効く": "効かない"}`)
assert(spiritHasFamily(s, "p1", me, "十冠") === sealed, `familyGrant は${label}で${sealed? "効く": "効かない"}`)
assert(hasBounceImmunity(s, "p1", me, "spirit", "deck") === sealed, `immunityGrant は${label}で${sealed? "効く": "効かない"}`)
assert(hasSuperArmorAgainst(s, me, ["purple"]) === sealed, `keywordは${label}で${sealed? "効く": "効かない"}`)
assert(hasSuperArmorAgainst(s, ally, ["green"]) === sealed, `keywordGrantは${label}で${sealed? "効く": "効かない"}`)
assert(isTriggerSuppressed(s, "p1", "onDestroy", "spirit") === sealed, `triggerSuppression は${label}で${sealed? "効く": "効かない"}`)
// costMod 加算：赤カード（ロクケラトプス コスト1、軽減赤1・場の赤シンボルで0）に+2
const cost = effectiveCost(s, "p1", getCard(VANILLA), false, [], false, true, false, undefined)
assert(cost === (sealed? 2: 0), `costMod 加算は${label}で${sealed? "効く": "効かない"}（cost=${cost}）`)
// costMod 置換（scope:"self"）：ドラフティングコールは封印中コスト3扱い（軽減は適用しない）
s.players.p1.hand = [DRAFT]
const draftCost = effectiveCost(s, "p1", getCard(DRAFT), false, [], false, true, false, undefined)
assert(draftCost === (sealed? 3: 5), `costMod 置換は${label}で${sealed? "効く": "効かない"}（cost=${draftCost}）`)
}

for (const sealed of [true, false]) {
const label = sealed? "封印中": "封印なし"
console.log(`=== 2. reviveOnDestroy（${label}） ===`)
const s = game(`1569-revive-${sealed}`, sealed)
put(s, "p1", READIA, 1)
const ally = put(s, "p1", READIA, 1)
destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit"})
assert(s.players.p1.field.spirits.includes(ally) === sealed, `reviveOnDestroy は${label}で${sealed? "疲労で残る": "残らない"}`)
if (sealed) assert(ally.isRested === true, "残った個体は疲労状態")
}

for (const sealed of [true, false]) {
const label = sealed? "封印中": "封印なし"
console.log(`=== 3. extraStepAfterAttackStep（${label}） ===`)
const s = game(`1569-step-${sealed}`, sealed)
const me = put(s, "p1", TEST_STEP, 1)
me.isRested = true
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ移れる")
assert(act(s, "p1", { type: "endTurn"}) === null, "ターン終了が通る")
assert(((me.isRested as boolean) === false) === sealed, `追加リフレッシュステップは${label}で${sealed? "行われる": "行われない"}`)
}

console.log("すべてのチェックに合格しました 🎉（part1569）")
