// smoke パート1357（#1099：合体スピリットの任意効果の確認に、効果を持つブレイヴのカードが出る。
// ブレイヴの効果は合体ホストを self として誘発するが、確認の発生源カードは持ち主のブレイヴ）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart} from "./helpers"
import type { GameState, PlayerId} from "./helpers"

const BRAVE = "BS11-058" // 神弓鳥ペリュトーン（ブレイヴ・合体条件コスト5以上・『合体アタック時』オープンできる）
const HOST = "BS01-016" // スケルトン・ジョウ（スピリット・コスト5・Lv1ではアタック時効果なし）
const SPIRIT = "BS02-006" // プテラトマホーク（スピリット・コスト4・Lv1『アタック時』同じBPの相手1体を破壊できる）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
assert(getCard(BRAVE).name === "神弓鳥ペリュトーン" && getCard(BRAVE).type === "brave", "BRAVEは神弓鳥ペリュトーン（ブレイヴ）")
assert(getCard(HOST).name === "スケルトン・ジョウ" && getCard(HOST).type === "spirit" && getCard(HOST).cost === 5, "HOSTはコスト5のスピリット")
assert(getCard(SPIRIT).name === "プテラトマホーク" && getCard(SPIRIT).type === "spirit", "SPIRITはプテラトマホーク（スピリット）")
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
s.interactiveTargets = true
runTurnStart(s)
s.turn = 3
s.players.p1.reserve = 10
s.players.p2.reserve = 10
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

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string): void {
const brave = createInstance(braveId, s.turn, 0)
s.players[pid].field.combinedBraves.push(brave)
host.braveRefs = [{ slot: "single", instanceId: brave.instanceId}]
refreshLevelAsOverrides(s)
}

console.log("=== 合体アタック時：ブレイヴの任意効果の確認はブレイヴのカード ===")
{
const s = game("brave-confirm-source")
const host = put(s, "p1", HOST, 1) // Lv1：ホスト自身のアタック時効果は無い
combine(s, "p1", host, BRAVE)
put(s, "p2", VANILLA)
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "attack", instanceId: host.instanceId}) === null, "合体スピリットでアタック")
const pc = s.pendingChoice
assert(pc!== null && pc.confirm === true, `任意効果の確認が出る（実際 ${JSON.stringify(pc?.prompt)}）`)
assert(pc?.sourceCardId === BRAVE, `確認の発生源カードはブレイヴ（実際 ${pc?.sourceCardId}）`)
assert(pc?.prompt.includes("神弓鳥ペリュトーン") === true, `確認の文言はブレイヴ名（実際 ${pc?.prompt}）`)
}

console.log("=== 合体していないスピリット自身の任意効果の確認はスピリットのカード ===")
{
const s = game("spirit-confirm-source")
const spirit = put(s, "p1", SPIRIT, 1) // Lv1 BP2000
put(s, "p2", SPIRIT, 1) // 同じBP2000の相手
assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
assert(act(s, "p1", { type: "attack", instanceId: spirit.instanceId}) === null, "スピリットでアタック")
const pc = s.pendingChoice
assert(pc!== null && pc.confirm === true, `任意効果の確認が出る（実際 ${JSON.stringify(pc?.prompt)}）`)
assert(pc?.sourceCardId === SPIRIT, `確認の発生源カードはスピリット自身（実際 ${pc?.sourceCardId}）`)
assert(pc?.prompt.includes("プテラトマホーク") === true, `確認の文言はスピリット名（実際 ${pc?.prompt}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1357）")
