// smoke パート1583（BSC18-028 ディアナ・フルール：効果召喚で置くコアはフィールドのコアも使える）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart} from "./helpers"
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
