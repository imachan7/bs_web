// smoke パート1571（#1563：でオープンされたカード自身の節 openedBy と
// オープン中のコストの扱い keywordRevealCostAs。docs/design/TWELVE_GODS.md §4.2 A・B）
// - immediate：Sバーストが発動し、そのカードはで召喚されない（同じチームのときだけ）
// - option：条件外のコストでも「手札に加える」を選べる／で option のカードと
// 条件に合うカードが同時に召喚される
// - keywordRevealCostAs：条件外のコストのカードが、扱うコストで召喚できる
// （openedBy timing:"costAs" は入れるカードが無いため場面なし。同じ判定関数を通る）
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

const FRIEND_ABSOLU = "BSC28-011" // ［学園制服］リゼ・クロムウェル（黄・詩姫、アブソリューツ。Lv2-3アタック時）
const FRIEND_SHINY = "BSC28-002" // ［学園制服］グリーフィア・ダルク（黄・詩姫、シャイニーハーツ。Lv2アタック時）
const S_BURST = "BSC28-016" // ［ネクストディーバ］フリーダ・ライファ（黄・コスト9・詩姫、アブソリューツ。同じチームのでSバースト即発動）
const OPTION_HAND = "BSC28-038" // ［学園制服］フーガ・リン（黄・コスト1・詩姫。自分ので手札に加えられる）
const ZOUSHOKU = "BS35-045" // 果物人ストロ・ベリィ（黄・漂精。召喚時）
const OPTION_NEXUS = "BS39-064" // No.14 ゴッドアップルリバー（黄・ネクサス。で無償配置できる）
const HYOSEI = "BS01-006" // メラット（黄・コスト2・漂精）
const COST_AS_SOURCE = "BSC28-034" // ［学園制服］セフィ・アリエス（黄・詩姫、プリティアニマルズ。Lv1-3、Lv2-3でプリティアニマルズはコスト3扱い）
const PRETTY_COST2 = "BSC28-033" // ［学園制服］ダイヤ・ルーン（黄・コスト2・詩姫、プリティアニマルズ／トワイライトゴシック）
const X02 = "BSC28-X02" // ［烈火の戦国姫］バンリ・ソラ（黄・詩姫。Lv2-3アタック時、相手2体をデッキの上と下に1体ずつ戻す）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(FRIEND_ABSOLU).team?.includes("アブソリューツ") === true, "FRIEND_ABSOLUはアブソリューツ")
assert(getCard(FRIEND_SHINY).team?.includes("シャイニーハーツ") === true, "FRIEND_SHINYはシャイニーハーツ")
assert(getCard(S_BURST).cost === 9 && getCard(S_BURST).team?.includes("アブソリューツ") === true, "S_BURSTはコスト9のアブソリューツ")
assert(getCard(OPTION_HAND).cost === 1 && getCard(OPTION_HAND).family.includes("詩姫"), "OPTION_HANDはコスト1の詩姫")
assert(getCard(OPTION_NEXUS).type === "nexus", "OPTION_NEXUSはネクサス")
assert(getCard(HYOSEI).cost === 2 && getCard(HYOSEI).family.includes("漂精"), "HYOSEIはコスト2の漂精")
assert(getCard(PRETTY_COST2).cost === 2 && getCard(PRETTY_COST2).team?.includes("プリティアニマルズ") === true, "PRETTY_COST2はコスト2のプリティアニマルズ")
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, deckTop: string[]): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "yellow", p2: "purple"})
s.interactiveTargets = true
runTurnStart(s)
s.turn = 3
s.phase = "attack"
s.turnPlayer = "p1"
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

// 選択待ちを先頭の候補・選択肢で答えて空にする（置くコアの数・対象選択など）
function settle(s: GameState, label: string): void {
for (let i = 0; i < 20 && s.pendingChoice!== null; i++) {
const pc = s.pendingChoice
const answer =
pc.kind === "option"
? { type: "resolveChoice" as const, option: pc.options![0]!}
: pc.kind === "card"
? { type: "resolveChoice" as const, cardIndex: pc.cardIndices![0]!}
: { type: "resolveChoice" as const, instanceId: pc.candidates[0]!}
assert(handleAction(s, "p1", answer) === null, `${label}: 選択に答える（${pc.prompt}）`)
}
assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

console.log("=== 1. immediate：同じチームのでSバーストが発動し、疲労状態で召喚される ===")
{
const s = game("1571-immediate", [S_BURST])
const me = put(s, "p1", FRIEND_ABSOLU, 2) // Lv2
put(s, "p2", VANILLA, 1)
fireTrigger(s, "p1", me, "onAttack")
activate(s, "1")
settle(s, "1")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === S_BURST)
assert(summoned!== undefined, "1: Sバーストで召喚された")
assert(summoned!.isRested === true, "1: 疲労状態で召喚された")
assert(summoned!.summonedBy!== "friend", "1: の召喚ではない")
assert(!s.players.p1.trashCards.includes(S_BURST), "1: 破棄されていない")
assert(!s.players.p2.field.spirits.some((i) => i.cardId === VANILLA), "1: BP8000以下の相手スピリットが手札に戻った")
assert(s.players.p2.hand.includes(VANILLA), "1: 戻ったカードは相手の手札にある")
}

console.log("=== 2. immediate：チームが違うでは発動せず、条件外なので破棄される ===")
{
const s = game("1571-immediate-other-team", [S_BURST])
const me = put(s, "p1", FRIEND_SHINY, 2) // Lv2、シャイニーハーツ
fireTrigger(s, "p1", me, "onAttack")
activate(s, "2")
settle(s, "2")
assert(!s.players.p1.field.spirits.some((i) => i.cardId === S_BURST), "2: 召喚されない")
assert(s.players.p1.trashCards.includes(S_BURST), "2: 破棄された")
}

console.log("=== 3. option：条件外のコストでも「手札に加える」を選べる ===")
{
const s = game("1571-option-hand", [OPTION_HAND])
const me = put(s, "p1", FRIEND_SHINY, 2) // 、コスト1は条件外
fireTrigger(s, "p1", me, "onAttack")
activate(s, "3")
const pc = s.pendingChoice
assert(pc?.kind === "option", "3: オープンしたカードの扱いの選択が出る")
const label = pc!.options!.find((o) => o.includes("手札に加える"))
assert(label!== undefined, "3: 手札に加える選択肢がある")
assert(!pc!.options!.some((o) => o.includes("召喚する")), "3: 条件外なので召喚の選択肢は無い")
assert(handleAction(s, "p1", { type: "resolveChoice", option: label!}) === null, "3: 手札に加えるを選ぶ")
settle(s, "3")
assert(s.players.p1.hand.includes(OPTION_HAND), "3: 手札に加わった")
assert(!s.players.p1.trashCards.includes(OPTION_HAND), "3: 破棄されていない")
}

console.log("=== 4. option：で option のネクサスと条件に合うスピリットが同時に場に出る ===")
{
const s = game("1571-zoushoku-simultaneous", [OPTION_NEXUS, HYOSEI])
const me = put(s, "p1", ZOUSHOKU, 1)
fireSummonTrigger(s, "p1", me)
activate(s, "4")
const pc = s.pendingChoice
assert(pc?.kind === "option", "4: オープンしたカードの扱いの選択が出る")
const label = pc!.options!.find((o) => o.includes("同時"))
assert(label!== undefined, "4: 同時の選択肢がある")
assert(handleAction(s, "p1", { type: "resolveChoice", option: label!}) === null, "4: 同時を選ぶ")
settle(s, "4")
assert(s.players.p1.field.nexuses.some((i) => i.cardId === OPTION_NEXUS), "4: ネクサスが配置された")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === HYOSEI)
assert(summoned!== undefined && summoned.summonedBy === "zoushoku", "4: 条件に合うスピリットも召喚された")
assert(!s.players.p1.trashCards.includes(OPTION_NEXUS) &&!s.players.p1.trashCards.includes(HYOSEI), "4: どちらも破棄されていない")
}

console.log("=== 5. keywordRevealCostAs：コスト2のプリティアニマルズがコスト3扱いでに合う ===")
{
const s = game("1571-cost-as", [PRETTY_COST2])
const me = put(s, "p1", COST_AS_SOURCE, 2) // Lv2（コスト扱いはLv2-3）
fireTrigger(s, "p1", me, "onAttack")
activate(s, "5")
const pc = s.pendingChoice
assert(pc?.kind === "option", "5: オープンしたカードの扱いの選択が出る（option 節もある）")
const label = pc!.options!.find((o) => o.includes("召喚する"))
assert(label!== undefined, "5: 扱うコストで条件に合い、召喚の選択肢がある")
assert(handleAction(s, "p1", { type: "resolveChoice", option: label!}) === null, "5: 召喚を選ぶ")
settle(s, "5")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === PRETTY_COST2)
assert(summoned!== undefined && summoned.summonedBy === "friend", "5: で召喚された")
assert(summoned!.isRested === true, "5: 疲労状態で召喚された")
}

console.log("=== 6. keywordRevealCostAs：Lv1ではコスト扱いが効かず、召喚の選択肢が出ない ===")
{
const s = game("1571-cost-as-off", [PRETTY_COST2])
const me = put(s, "p1", COST_AS_SOURCE, 1) // Lv1
fireTrigger(s, "p1", me, "onAttack")
activate(s, "6")
const pc = s.pendingChoice
assert(pc?.kind === "option", "6: option 節の選択は出る")
assert(!pc!.options!.some((o) => o.includes("召喚する")), "6: コスト2は条件外で召喚の選択肢が無い")
assert(handleAction(s, "p1", { type: "resolveChoice"}) === null, "6: 選ばずに終える")
settle(s, "6")
assert(s.players.p1.trashCards.includes(PRETTY_COST2), "6: 破棄された")
}


console.log("=== 7. BSC28-X02：相手が1体だけのとき、上か下かを使う人が選べる（下を選ぶ） ===")
{
const s = game("1571-x02-one", [])
const me = put(s, "p1", X02, 3) // Lv2
put(s, "p2", HYOSEI, 1)
fireTrigger(s, "p1", me, "onAttack")
const pc = s.pendingChoice
assert(pc?.kind === "option", "7: 上か下かの選択が出る")
assert(pc!.options!.includes("デッキの上") && pc!.options!.includes("デッキの下"), "7: 上・下の両方の選択肢がある")
assert(handleAction(s, "p1", { type: "resolveChoice", option: "デッキの下"}) === null, "7: 下を選ぶ")
settle(s, "7")
assert(!s.players.p2.field.spirits.some((i) => i.cardId === HYOSEI), "7: 相手スピリットが場から戻った")
assert(s.players.p2.deck[s.players.p2.deck.length - 1] === HYOSEI, "7: デッキの一番下に戻った")
assert(s.players.p2.deck[0] !== HYOSEI, "7: デッキの上には戻っていない")
}

console.log("=== 8. BSC28-X02：相手2体は上／下の割り当てを選んで同時に戻す ===")
{
const s = game("1571-x02-two", [])
const me = put(s, "p1", X02, 3) // Lv2
put(s, "p2", HYOSEI, 1)
put(s, "p2", PRETTY_COST2, 1)
fireTrigger(s, "p1", me, "onAttack")
const pc = s.pendingChoice
assert(pc !== null && pc.kind !== "option", "8: まず対象選択が出る（上か下かの二択ではない）")
const top = pc!.candidates.find((id) => s.players.p2.field.spirits.find((i) => i.instanceId === id)?.cardId === HYOSEI)
assert(top !== undefined, "8: 上に戻す体を選べる")
assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: top!}) === null, "8: 上に戻す体を選ぶ")
settle(s, "8")
assert(s.players.p2.field.spirits.length === 0, "8: 2体とも場から戻った")
assert(s.players.p2.deck[0] === HYOSEI, "8: 選んだ体がデッキの上に戻った")
assert(s.players.p2.deck[s.players.p2.deck.length - 1] === PRETTY_COST2, "8: 残りの体がデッキの下に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part1571）")
