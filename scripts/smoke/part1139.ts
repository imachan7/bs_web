// smoke パート1139（#776 / #777 の回帰テスト）
// #776: BS15-X01 ムサシード・アシュライガーのバースト条件（targetBpAtLeast）が、実アタック経路では
// targetInstanceId が渡らず常に不成立だった。part331 は fireFieldEventTriggers へ直接 ID を渡すため
// 検出できないので、ここでは handleAction の実アタック経路を通して確認する。
// #777: BS11-013 グラシャハウンドの軽減付与（対象はトラッシュののみ）が手札召喚にも効いていた。
// reductionGrant に zone を持たせ、コスト計算時のゾーンと一致するときだけ付与する。
import {
act,
assert,
createGame,
createInstance,
effectiveBp,
getCard,
refreshLevelAsOverrides,
runTurnStart,
takeLifeAndResolve,
} from "./helpers"
import type { GameState} from "./helpers"
import { placeBurst} from "../../server/src/logic/EffectModules"
import { effectiveCost, reductionGrantSymbols} from "../../shared/cost"

function game(seed: string): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
runTurnStart(s)
s.players.p1.reserve = 20
s.players.p2.reserve = 20
return s
}

console.log("=== #776 ムサシード：BP5000のアタック後に実アタック経路でバースト召喚される ===")
{
const s = game("p1139-776")
placeBurst(s, "p1", "BS15-X01")
const attacker = createInstance("BS17-005", s.turn, 3) // ドラグ・クリシュナー Lv2 = BP5000
s.players.p2.field.spirits.push(attacker)
refreshLevelAsOverrides(s)
assert(effectiveBp(s, "p2", attacker) === 5000, "前提：クリシュナーはBP5000")
assert(act(s, "p1", { type: "endTurn"}) === null, "p1のターンを終了")
assert(act(s, "p2", { type: "nextPhase"}) === null, "p2はアタックステップへ")
assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId}) === null, "クリシュナーでアタック")
assert(takeLifeAndResolve(s, "p1") === null, "p1はライフで受ける")
const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS15-X01")
assert(summoned!== undefined, "BP5000のアタック後、ムサシードがコストを支払わずに召喚された")
if (summoned) assert(summoned.tempBpBuff === 3000, "召喚後、このターンの間BP+3000した")
}

console.log("=== #776 ムサシード：BP5000未満のアタックでは発動しない ===")
{
const s = game("p1139-776-low")
placeBurst(s, "p1", "BS15-X01")
const attacker = createInstance("BS01-001", s.turn, 1) // Lv1 BP1000
s.players.p2.field.spirits.push(attacker)
refreshLevelAsOverrides(s)
assert(effectiveBp(s, "p2", attacker) < 5000, "前提：アタッカーはBP5000未満")
assert(act(s, "p1", { type: "endTurn"}) === null, "p1のターンを終了")
assert(act(s, "p2", { type: "nextPhase"}) === null, "p2はアタックステップへ")
assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId}) === null, "アタック")
assert(takeLifeAndResolve(s, "p1") === null, "p1はライフで受ける")
assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS15-X01"), "BP5000未満なら召喚されない")
}

console.log("=== #777 グラシャハウンド：軽減付与はトラッシュのだけに効く ===")
{
const s = game("p1139-777")
const grasha = createInstance("BS11-013", s.turn, 1) // Lv1
s.players.p1.field.spirits.push(grasha)
refreshLevelAsOverrides(s)
const gahelis = getCard("BS11-010") // 闇騎士ガヘリス：コスト2・軽減なし・
assert(effectiveCost(s, "p1", gahelis) === 2, "手札からの召喚では付与は効かずコスト2")
assert(effectiveCost(s, "p1", gahelis, false, [], false, false) === 1, "トラッシュからの召喚では付与が効いてコスト1")
assert(reductionGrantSymbols(s, "p1", gahelis).extra.length === 0, "手札文脈では追加シンボルなし")
assert(reductionGrantSymbols(s, "p1", gahelis, false).extra.join(",") === "purple", "トラッシュ文脈では紫シンボルが付与される")
}
