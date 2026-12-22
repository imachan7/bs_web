// smoke パート1140（#771 の回帰テスト）
// の途中でブレイヴを「残す」支払いが、召喚中のスピリットの維持コア（未引き落とし）のぶんまで
// 使えてしまい、リザーブが -1 になっていた。召喚中は確保分（placeSummon フレームの reserveDelta）を
// 支払い判定（payableCores / validatePaySources / autoPaySources）で差し引いて見る。
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides} from "./helpers"
import type { GameState} from "./helpers"

const ARK = "BS09-009" // 烈火の勇者皇アーク（コスト6・赤軽減あり）
const HOST = "BS01-005" // アイバーン（転召の対象になる合体ホスト）
const BRAVE = "BS12-055" // ゲッコ・グライダー（維持コア1）
const VAN = "BS01-002" // ロクケラトプス（支払い元に使う別スピリット）

function build(seed: string, reserve: number): { s: GameState; vanId: string} {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "red"})
s.turn = 3
s.turnPlayer = "p1"
s.priorityPlayer = "p1"
s.phase = "main"
s.interactiveTargets = true
const p1 = s.players.p1
p1.life = 5
p1.reserve = reserve
p1.hand = [ARK]
p1.deck = Array.from({ length: 40}, () => VAN)
p1.trashCards = []
p1.field.nexuses = []
p1.field.combinedBraves = []
p1.burst = null
p1.burstSet = false
p1.soulCore = null
const host = createInstance(HOST, s.turn - 1, 2)
const van = createInstance(VAN, s.turn - 1, 3)
p1.field.spirits = [host, van]
const brave = createInstance(BRAVE, s.turn, 0)
p1.field.combinedBraves.push(brave)
host.braveRefs = [{ slot: "single", instanceId: brave.instanceId}]
const p2 = s.players.p2
p2.life = 5
p2.reserve = 10
p2.hand = []
p2.deck = Array.from({ length: 40}, () => VAN)
p2.trashCards = []
p2.field.nexuses = []
p2.field.combinedBraves = []
p2.burst = null
p2.burstSet = false
p2.soulCore = null
p2.field.spirits = []
refreshLevelAsOverrides(s)
return { s, vanId: van.instanceId}
}

// リザーブ5 = 軽減後コスト4 + 維持1 でちょうど。転召時点のリザーブ1は全額が維持コアの確保分
console.log("=== #771 転召のブレイヴ残し：支払い元なしの「残す」はフィールドのコアから自動で払う ===")
{
const { s} = build("p1140-771-auto", 5)
assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "アークを召喚")
assert(s.pendingChoice?.braveKeep!== undefined, "ブレイヴを残すか聞かれる")
assert(s.players.p1.reserve === 1, "転召時点のリザーブは1（全額が維持コアの確保分）")
assert(act(s, "p1", { type: "resolveChoice", option: "残す"}) === null, "「残す」を選べる")
const p1 = s.players.p1
assert(p1.reserve === 0, "最終リザーブは0（負数にならない）")
const brave = p1.field.spirits.find((x) => x.cardId === BRAVE)
assert(brave!== undefined && brave.cores === 1, "ブレイヴはコア1個で残った")
const van = p1.field.spirits.find((x) => x.cardId === VAN)
assert(van!== undefined && van.cores === 2, "「残す」支払いはロクケラトプスのコアから払われた")
assert(p1.field.spirits.some((x) => x.cardId === ARK), "アークも場に出た")
}

console.log("=== #771 リザーブ払いを指定した「残す」は拒否される ===")
{
const { s, vanId} = build("p1140-771", 5)
assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "アークを召喚")
assert(s.pendingChoice?.braveKeep!== undefined, "ブレイヴを残すか聞かれる")
assert(act(s, "p1", { type: "resolveChoice", option: "残す", paySources: []})!== null, "リザーブ払いだけの「残す」は拒否される")
assert(s.players.p1.reserve === 1, "拒否されてもリザーブは変わらない")
assert(s.pendingChoice?.braveKeep!== undefined, "確認はまだ開いている")
assert(act(s, "p1", { type: "resolveChoice", option: "残す", paySources: [{ instanceId: vanId, count: 1}]}) === null, "フィールドのコアで払えば残せる")
const p1 = s.players.p1
assert(p1.reserve === 0, "最終リザーブは0（負数にならない）")
const brave = p1.field.spirits.find((x) => x.cardId === BRAVE)
assert(brave!== undefined && brave.cores === 1, "ブレイヴはコア1個で残った")
assert(p1.field.spirits.some((x) => x.cardId === ARK), "アークも場に出た")
}

console.log("=== #771 残さない場合もリザーブは0で収まる ===")
{
const { s} = build("p1140-771-decline", 5)
assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "アークを召喚")
assert(s.pendingChoice?.braveKeep!== undefined, "ブレイヴを残すか聞かれる")
assert(act(s, "p1", { type: "resolveChoice"}) === null, "残さない")
const p1 = s.players.p1
assert(p1.reserve === 0, "最終リザーブは0")
assert(!p1.field.spirits.some((x) => x.cardId === BRAVE), "ブレイヴは残らない")
assert(p1.field.spirits.some((x) => x.cardId === ARK), "アークは場に出た")
}
