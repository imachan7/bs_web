// smoke パート1360（#1113：合体中ブレイヴの fieldEvent 効果の通知は、ホストではなくブレイヴのカードで出る。
// BS12-053 オオヅツナナフシ【合体中】相手がドローしたとき、このスピリットは回復する）
import { act, assert, createGame, createInstance, draw, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BRAVE = "BS12-053" // オオヅツナナフシ（ブレイヴ・合体条件コスト3以上・【合体中】相手がドローしたとき回復）
const HOST = "BS30-037" // 異海獣アビスシャーク（スピリット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE2 = "BS11-058" // 神弓鳥ペリュトーン（ブレイヴ・合体条件コスト5以上・『合体アタック時』オープンできる）
const HOST2 = "BS01-016" // スケルトン・ジョウ（スピリット・コスト5・Lv1ではアタック時効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BRAVE).name === "オオヅツナナフシ" && getCard(BRAVE).type === "brave", "BRAVEはオオヅツナナフシ（ブレイヴ）")
    assert(getCard(HOST).name === "異海獣アビスシャーク" && getCard(HOST).type === "spirit" && getCard(HOST).cost === 4, "HOSTはコスト4のスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BRAVE2).name === "神弓鳥ペリュトーン" && getCard(BRAVE2).type === "brave", "BRAVE2は神弓鳥ペリュトーン（ブレイヴ）")
    assert(getCard(HOST2).name === "スケルトン・ジョウ" && getCard(HOST2).type === "spirit" && getCard(HOST2).cost === 5, "HOST2はコスト5のスピリット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

const effectNotices = (s: GameState) => s.events.filter((e) => e.type === "effect")

console.log("=== 合体中：相手のドローで回復し、通知はブレイヴのカード1件だけ ===")
{
    const s = game("brave-notice-source")
    const host = put(s, "p1", HOST, 1)
    combine(s, "p1", host, BRAVE)
    host.isRested = true
    s.events.length = 0
    draw(s, "p2", 1)
    assert((host.isRested as boolean) === false, "合体スピリットが回復する")
    const notices = effectNotices(s)
    assert(notices.length === 1, `効果の通知は1件だけ（実際 ${notices.length}件: ${JSON.stringify(notices)}）`)
    assert(notices[0]?.cardId === BRAVE, `通知の発生源カードはブレイヴ（実際 ${notices[0]?.cardId}）`)
}

console.log("=== 合体していないブレイヴ単体では発揮せず、通知も出ない ===")
{
    const s = game("brave-not-combined")
    const brave = put(s, "p1", BRAVE, 1)
    brave.isRested = true
    s.events.length = 0
    draw(s, "p2", 1)
    assert((brave.isRested as boolean) === true, "回復しない")
    assert(effectNotices(s).length === 0, `効果の通知は出ない（実際 ${JSON.stringify(effectNotices(s))}）`)
}

console.log("=== 合体アタック時：確認して発動したブレイヴの任意効果の通知はブレイヴのカード ===")
{
    const s = game("brave-triggered-notice")
    s.interactiveTargets = true
    const host = put(s, "p1", HOST2, 1)
    combine(s, "p1", host, BRAVE2)
    put(s, "p2", VANILLA)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    s.events.length = 0
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    assert(s.pendingChoice?.confirm === true, `任意効果の確認が出る（実際 ${JSON.stringify(s.pendingChoice?.prompt)}）`)
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    const notices = effectNotices(s)
    assert(notices.length === 1, `効果の通知は1件だけ（実際 ${notices.length}件: ${JSON.stringify(notices)}）`)
    assert(notices[0]?.cardId === BRAVE2, `通知の発生源カードはブレイヴ（実際 ${notices[0]?.cardId}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1360）")
