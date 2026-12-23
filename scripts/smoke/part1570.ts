// smoke パート1570（#1557：の疲労状態で召喚（moveCards.exhausted）と
// CardPick.costIn をオープンしたカードからの召喚で読むこと、は疲労しないこと。
// docs/design/TWELVE_GODS.md §4.1）
import {
assert,
createGame,
createInstance,
fireSummonTrigger,
fireTrigger,
getCard,
handleAction,
refreshLevelAsOverrides,
runTurnStart,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"

const FRIEND = "BSC28-002" // ［学園制服］グリーフィア・ダルク（黄・コスト4・詩姫/制服/衣装。Lv2アタック時）
const COST4 = "BS24-043" // 歌姫マリカ（黄・スピリット・コスト4・詩姫）
const COST3 = "BS24-042" // 歌姫アーシア（黄・スピリット・コスト3・詩姫）
const ZOUSHOKU = "BS35-045" // 果物人ストロ・ベリィ（黄・コスト1・漂精。Lv1･Lv2召喚時）
const HYOSEI = "BS01-006" // メラット（黄・スピリット・コスト2・漂精）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(FRIEND).name === "［学園制服］グリーフィア・ダルク" && getCard(FRIEND).family.includes("詩姫"), "FRIENDはグリーフィア・ダルク")
assert(getCard(COST4).cost === 4 && getCard(COST4).family.includes("詩姫") && getCard(COST4).type === "spirit", "COST4はコスト4の詩姫スピリット")
assert(getCard(COST3).cost === 3 && getCard(COST3).family.includes("詩姫") && getCard(COST3).type === "spirit", "COST3はコスト3の詩姫スピリット")
assert(getCard(ZOUSHOKU).name === "果物人ストロ・ベリィ" && getCard(ZOUSHOKU).family.includes("漂精"), "ZOUSHOKUは果物人ストロ・ベリィ")
assert(getCard(HYOSEI).cost === 2 && getCard(HYOSEI).family.includes("漂精") && getCard(HYOSEI).type === "spirit", "HYOSEIはコスト2の漂精スピリット")
}

function game(seed: string, deckTop: string[]): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "yellow", p2: "purple"})
s.interactiveTargets = true
runTurnStart(s)
s.turn = 3
s.players.p1.reserve = 10
s.players.p2.reserve = 10
s.players.p1.deck = [...deckTop,...Array.from({ length: 40}, () => VANILLA)]
s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
const inst = createInstance(cardId, s.turn, cores)
s.players[pid].field.spirits.push(inst)
refreshLevelAsOverrides(s)
return inst
}

// 任意効果の発動確認に「発動する」で答える
function activate(s: GameState, label: string): void {
assert(s.pendingChoice?.kind === "option", `${label}: 発動確認が出る`)
assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, `${label}: 発動を承認`)
}

// オープンしたカードの選択で先頭の候補を選ぶ（候補は1枚のはず）
function chooseRevealed(s: GameState, label: string): void {
const pc = s.pendingChoice
assert(pc?.kind === "card", `${label}: オープンしたカードの選択が出ている`)
assert((pc?.cardIndices?? []).length === 1, `${label}: 候補は1枚`)
assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc!.cardIndices![0]!}) === null, `${label}: 候補を選ぶ`)
}

// 召喚したスピリットへ置くコアの数の選択に最小で答えて、選択待ちを空にする
function settle(s: GameState, label: string): void {
for (let i = 0; i < 10 && s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"); i++) {
assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]!}) === null, `${label}: 置くコアは最小で答える`)
}
assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

console.log("=== 1. コスト4（costIn [2,4,8]）は疲労状態で召喚される ===")
{
const s = game("1570-friend-cost4", [COST4])
const me = put(s, "p1", FRIEND, 2) // Lv2
fireTrigger(s, "p1", me, "onAttack")
activate(s, "1")
chooseRevealed(s, "1")
settle(s, "1")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === COST4)
assert(summoned!== undefined, "1: コスト4の詩姫が召喚された")
assert(summoned!.isRested === true, "1: 疲労状態で召喚された")
assert(summoned!.summonedBy === "friend", "1: 召喚経路は friend")
assert(!s.players.p1.trashCards.includes(COST4), "1: 破棄されていない")
}

console.log("=== 2. コスト3は costIn [2,4,8] の候補に出ず破棄される ===")
{
const s = game("1570-friend-cost3", [COST3])
const me = put(s, "p1", FRIEND, 2)
fireTrigger(s, "p1", me, "onAttack")
activate(s, "2")
// 候補が無いのでカード選択は出ず、残り破棄まで進む（選択待ちが残る場合は断る）
if (s.pendingChoice?.kind === "card") {
assert((s.pendingChoice.cardIndices?? []).length === 0, "2: コスト3は候補に出ない")
assert(handleAction(s, "p1", { type: "resolveChoice"}) === null, "2: 選ばずに終える")
}
settle(s, "2")
assert(!s.players.p1.field.spirits.some((i) => i.cardId === COST3), "2: コスト3は召喚されない")
assert(s.players.p1.trashCards.includes(COST3), "2: コスト3は破棄された")
}

console.log("=== 3. exhausted なしは回復状態で召喚され、残りは破棄される ===")
{
const s = game("1570-zoushoku", [HYOSEI, VANILLA])
const me = put(s, "p1", ZOUSHOKU, 1)
fireSummonTrigger(s, "p1", me)
activate(s, "3")
chooseRevealed(s, "3")
settle(s, "3")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === HYOSEI)
assert(summoned!== undefined, "3: コスト2の漂精が召喚された")
assert(summoned!.isRested === false, "3: 回復状態で召喚された")
assert(summoned!.summonedBy === "zoushoku", "3: 召喚経路は zoushoku")
assert(s.players.p1.trashCards.includes(VANILLA), "3: 残りのカードは破棄された")
}

console.log("すべてのチェックに合格しました 🎉（part1570）")
