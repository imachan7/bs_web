// smoke パート1572（#1564：の修飾 C・E・H。
// C keywordRevealCount＝オープン枚数+1、E keywordRevealRest＝残りの行き先置き換え、
// H keywordSummonRefreshed＝回復状態で召喚。docs/design/TWELVE_GODS.md §4.2）
import {
assert,
createGame,
createInstance,
enableSoulCore,
fireSummonTrigger,
fireTrigger,
getCard,
handleAction,
refreshLevelAsOverrides,
runTurnStart,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"

const NEXUS = "BS35-082" // No.19 マウンテンペアー（黄ネクサス。Lv2・ソウルコアで+1）
const ZOUSHOKU = "BS35-045" // 果物人ストロ・ベリィ（黄・コスト1・漂精。Lv1･Lv2召喚時）
const CP01 = "BSC28-CP01" // ［謎の転校生］サワエル（黄・コスト3・詩姫。Lv2で残りをデッキ上へ戻せる）
const BANRI = "BSC28-006" // ［学園制服］バンリ・ソラ（黄・コスト5・詩姫。Lv2で回復状態で召喚）
const COST5 = "BS24-045" // 歌姫ココ（黄・スピリット・コスト5・詩姫）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(NEXUS).name === "No.19 マウンテンペアー" && getCard(NEXUS).type === "nexus", "NEXUSはマウンテンペアー")
assert(getCard(ZOUSHOKU).family.includes("漂精"), "ZOUSHOKUは漂精")
assert(getCard(CP01).name === "［謎の転校生］サワエル" && getCard(CP01).family.includes("詩姫"), "CP01はサワエル")
assert(getCard(BANRI).name === "［学園制服］バンリ・ソラ" && getCard(BANRI).family.includes("詩姫"), "BANRIはバンリ・ソラ")
assert(getCard(COST5).cost === 5 && getCard(COST5).family.includes("詩姫") && getCard(COST5).type === "spirit", "COST5はコスト5の詩姫スピリット")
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
const zone = getCard(cardId).type === "nexus"? s.players[pid].field.nexuses: s.players[pid].field.spirits
zone.push(inst)
refreshLevelAsOverrides(s)
return inst
}

function activate(s: GameState, label: string): void {
assert(s.pendingChoice?.kind === "option", `${label}: 発動確認が出る`)
assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, `${label}: 発動を承認`)
}

function settle(s: GameState, label: string): void {
for (let i = 0; i < 10 && s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"); i++) {
assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]!}) === null, `${label}: 置くコアは最小で答える`)
}
assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

console.log("=== C-1. Lv2ネクサスにソウルコアがあればは3枚オープン ===")
{
const s = game("1572-count-soul", [VANILLA, VANILLA, VANILLA])
enableSoulCore(s)
const nexus = put(s, "p1", NEXUS, 2) // Lv2
s.players.p1.soulCore = { zone: "instance", instanceId: nexus.instanceId}
const me = put(s, "p1", ZOUSHOKU, 1)
fireSummonTrigger(s, "p1", me)
activate(s, "C-1")
settle(s, "C-1")
assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 3, "C-1: 3枚オープンされ残り3枚が破棄された")
}

console.log("=== C-2. ソウルコアが無ければは2枚オープン ===")
{
const s = game("1572-count-nosoul", [VANILLA, VANILLA, VANILLA])
put(s, "p1", NEXUS, 2)
const me = put(s, "p1", ZOUSHOKU, 1)
fireSummonTrigger(s, "p1", me)
activate(s, "C-2")
settle(s, "C-2")
assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "C-2: 2枚オープンされ残り2枚が破棄された")
}

console.log("=== E-1. 残りをデッキの上に戻すを選べる ===")
{
const s = game("1572-rest-top", [VANILLA])
s.phase = "attack"
const me = put(s, "p1", CP01, 2) // Lv2
fireTrigger(s, "p1", me, "onAttack")
activate(s, "E-1")
assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?? []).includes("デッキの上に戻す"), "E-1: 残りの行き先の確認が出る")
assert(handleAction(s, "p1", { type: "resolveChoice", option: "デッキの上に戻す"}) === null, "E-1: デッキの上に戻すを選ぶ")
settle(s, "E-1")
assert(s.players.p1.deck[0] === VANILLA, "E-1: オープンされたカードがデッキの上に戻った")
assert(!s.players.p1.trashCards.includes(VANILLA), "E-1: 破棄されていない")
}

console.log("=== E-2. 選ばなければ破棄される ===")
{
const s = game("1572-rest-trash", [VANILLA])
s.phase = "attack"
const me = put(s, "p1", CP01, 2)
fireTrigger(s, "p1", me, "onAttack")
activate(s, "E-2")
assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?? []).includes("破棄する"), "E-2: 残りの行き先の確認が出る")
assert(handleAction(s, "p1", { type: "resolveChoice", option: "破棄する"}) === null, "E-2: 破棄するを選ぶ")
settle(s, "E-2")
assert(s.players.p1.trashCards.includes(VANILLA), "E-2: オープンされたカードは破棄された")
}

console.log("=== H-1. Lv2・自分のアタックステップでは回復状態で召喚される ===")
{
const s = game("1572-refreshed", [COST5])
s.phase = "attack"
const me = put(s, "p1", BANRI, 2) // Lv2
fireTrigger(s, "p1", me, "onAttack")
activate(s, "H-1")
const pc = s.pendingChoice
assert(pc?.kind === "card", "H-1: オープンしたカードの選択が出ている")
assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc!.cardIndices![0]!}) === null, "H-1: 候補を選ぶ")
settle(s, "H-1")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === COST5)
assert(summoned!== undefined, "H-1: コスト5の詩姫が召喚された")
assert(summoned!.isRested === false, "H-1: 回復状態で召喚された")
}

console.log("=== H-2. Lv1なら疲労状態で召喚される ===")
{
const s = game("1572-exhausted", [COST5])
s.phase = "attack"
const me = put(s, "p1", BANRI, 1) // Lv1
fireTrigger(s, "p1", me, "onAttack")
activate(s, "H-2")
const pc = s.pendingChoice
assert(pc?.kind === "card", "H-2: オープンしたカードの選択が出ている")
assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc!.cardIndices![0]!}) === null, "H-2: 候補を選ぶ")
settle(s, "H-2")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === COST5)
assert(summoned!== undefined, "H-2: コスト5の詩姫が召喚された")
assert(summoned!.isRested === true, "H-2: 疲労状態で召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1572）")
