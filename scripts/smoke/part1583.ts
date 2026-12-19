// smoke パート1583（BSC18-028 ディアナ・フルール：効果召喚で置くコアはフィールドのコアも使える）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart} from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import type { CardInstance, GameState, PlayerId} from "./helpers"

const DIANA = "BSC18-028" // ディアナ・フルール（Lv2 コア2）
const DIANA_X = "BSC18-X02" // ［漆黒の女神］ディアナ・フルール（衣装・Lv3 コア3）
const ANGEL = "BSC18-043" // いたずらエンジェル（歌）
const VANILLA = "BS01-002" // ロクケラトプス（バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(DIANA).name === "ディアナ・フルール" && getCard(DIANA).type === "spirit", "028 はディアナ・フルール")
assert(getCard(DIANA_X).name.includes("ディアナ・フルール") && getCard(DIANA_X).family.includes("衣装"), "X02 は衣装のディアナ・フルール")
assert(getCard(ANGEL).typeTags?.includes("歌") === true, "043 は")
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA はロクケラトプス")
}

function game(seed: string): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "yellow", p2: "red"})
s.interactiveTargets = true
runTurnStart(s)
s.turn = 3
s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
const inst = createInstance(cardId, s.turn, cores)
s.players[pid].field.spirits.push(inst)
refreshLevelAsOverrides(s)
return inst
}

console.log("=== リザーブ0でも、他のスピリットのコアで置くコアを賄える ===")
{
const s = game("diana-field-cores")
put(s, "p1", DIANA, 2)
const payer = put(s, "p1", VANILLA, 4)
const song = createInstance(ANGEL, s.turn, 0)
s.players.p1.field.magics.push(song)
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(s.pendingChoice?.options?.includes("発動する") === true, "発動確認が出る")
assert(act(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, "発動する")
assert(s.pendingChoice?.options?.includes("コア3個（Lv3）") === true, `フィールドのコアでLv3まで選べる（実際: ${s.pendingChoice?.options}）`)
assert(
act(s, "p1", { type: "resolveChoice", option: "コア3個（Lv3）", paySources: [{ instanceId: payer.instanceId, count: 3}]}) === null,
"他のスピリットのコア3個で払う",
)
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
assert(summoned?.cores === 3, `［漆黒の女神］がコア3個で召喚された（実際: ${summoned?.cores}）`)
assert(payer.cores === 1, `払ったスピリットのコアが1個残る（実際: ${payer.cores}）`)
assert(s.players.p1.deck[s.players.p1.deck.length - 1] === DIANA, "このスピリットはデッキの下へ")
}

console.log("=== 自身のコアは Lv2 を維持する範囲で使える（Lv1 まで下がる取り方は選べない） ===")
{
const s = game("diana-source-keep")
const diana = put(s, "p1", DIANA, 5)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, "発動する")
assert(s.pendingChoice?.options?.includes("コア3個（Lv3）") === true, `自身のコア5個からLv2維持の2個を残して3個まで置ける（実際: ${s.pendingChoice?.options}）`)
assert(s.pendingChoice?.options?.includes("コア4個（Lv3）") !== true, "Lv1まで下がる4個置きは選べない")
assert(
act(s, "p1", { type: "resolveChoice", option: "コア3個（Lv3）", paySources: [{ instanceId: diana.instanceId, count: 3}]}) === null,
"自身のコア3個で払う",
)
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
assert(summoned?.cores === 3, `［漆黒の女神］がコア3個で召喚された（実際: ${summoned?.cores}）`)
assert(s.players.p1.reserve === 2, `戻ったこのスピリットに残っていた2個がリザーブへ（実際: ${s.players.p1.reserve}）`)
assert(s.players.p1.deck[s.players.p1.deck.length - 1] === DIANA, "このスピリットはデッキの下へ")
}

console.log("=== Lv1 まで下がる支払いはサーバーが拒否する ===")
{
const s = game("diana-source-keep-reject")
const diana = put(s, "p1", DIANA, 3)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 1
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, "発動する")
assert(s.pendingChoice?.options?.includes("コア2個（Lv2）") === true, `自身1個＋リザーブ1個で2個置ける（実際: ${s.pendingChoice?.options}）`)
const rejected = act(s, "p1", { type: "resolveChoice", option: "コア2個（Lv2）", paySources: [{ instanceId: diana.instanceId, count: 2}]})
assert(rejected !== null && s.pendingChoice !== null, `自身のコア2個（Lv1まで下がる）は拒否される（実際: ${rejected}）`)
assert(
act(s, "p1", { type: "resolveChoice", option: "コア2個（Lv2）", paySources: [{ instanceId: diana.instanceId, count: 1}]}) === null,
"自身1個＋リザーブ1個なら通る",
)
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
assert(summoned?.cores === 2, `［漆黒の女神］がコア2個で召喚された（実際: ${summoned?.cores}）`)
assert(s.players.p1.reserve === 2, `残った2個がリザーブへ（実際: ${s.players.p1.reserve}）`)
}

console.log("=== 自身のコアしか無く Lv2 維持で置けないときは召喚できない ===")
{
const s = game("diana-source-keep-short")
put(s, "p1", DIANA, 2)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, "発動する")
assert(!s.players.p1.field.spirits.some((i) => i.cardId === DIANA_X), "置くコアを賄えず召喚できない")
assert(s.players.p1.deck[s.players.p1.deck.length - 1] === DIANA, "このスピリットはデッキの下へ戻る")
assert(s.players.p1.reserve === 2, `このスピリットのコア2個がリザーブへ（実際: ${s.players.p1.reserve}）`)
}

console.log("=== 非対話でも下限が効く（他スピリット優先・自身は維持範囲まで） ===")
{
const s = game("diana-source-keep-auto")
s.interactiveTargets = false
put(s, "p1", DIANA, 2)
const payer = put(s, "p1", VANILLA, 4)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
assert(summoned?.cores === 1, `非対話でも召喚できる（実際: ${summoned?.cores}）`)
assert(payer.cores === 3, `置くコアは他スピリットから取る（実際: ${payer.cores}）`)
assert(s.players.p1.reserve === 2, `このスピリットのコア2個はそのままリザーブへ（実際: ${s.players.p1.reserve}）`)
}
{
const s = game("diana-source-keep-auto-self")
s.interactiveTargets = false
put(s, "p1", DIANA, 5)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
assert(summoned?.cores === 1, `自身のコアでも維持範囲で召喚できる（実際: ${summoned?.cores}）`)
assert(s.players.p1.reserve === 4, `残り4個がリザーブへ（実際: ${s.players.p1.reserve}）`)
}

console.log("=== AI の支払い計画でも自身のコアを Lv1 まで下げない ===")
{
const s = game("diana-source-keep-ai")
const diana = put(s, "p1", DIANA, 4)
const payer = put(s, "p1", VANILLA, 2)
s.players.p1.field.magics.push(createInstance(ANGEL, s.turn, 0))
s.players.p1.hand = [DIANA_X]
s.players.p1.reserve = 0
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "resolveChoice", option: "発動する"}) === null, "発動する")
const move = enumerateLegalMoves(s, "p1").map((m) => m.action).find((a) => a.type === "resolveChoice" && a.option === "コア3個（Lv3）")
const fromDiana = move?.type === "resolveChoice" ? move.paySources?.find((x) => x.instanceId === diana.instanceId)?.count ?? 0 : -1
const fromPayer = move?.type === "resolveChoice" ? move.paySources?.find((x) => x.instanceId === payer.instanceId)?.count ?? 0 : -1
assert(fromDiana === 2 && fromPayer === 1, `AIは自身から2個まで・残りは他スピリットから払う（実際: ${JSON.stringify(move)}）`)
}
