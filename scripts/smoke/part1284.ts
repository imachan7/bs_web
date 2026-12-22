// smoke パート1284（#827：「合体スピリット1体のブレイヴすべて」を体を選ぶ分岐でも全部壊す件）
// destroyBraveHandler は allBraves を allHosts 分岐でしか読まず、
// 体を1つ選ぶ分岐はブレイヴを1つ選ばせて1つだけ壊していた。
// allBraves があるときはブレイヴを選ばせず、そのホストのブレイヴすべてを同時に壊す
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { CardInstance, EffectAction } from "../../server/src/type"

const HOUND = "BS28-013" // ファントムハウンド（紫・コスト3。フラッシュで自身を破壊し、相手の合体スピリット1体のブレイヴすべてを破壊）
const VAN = "BS01-002" // ロクケラトプス
const HOST = "SD01-007" // スティラホーン（赤・コスト5・効果なし）。ブレイヴの合体条件コスト4以上を満たす
const PANDA = "BS21-063" // ぐるみパンダ（黄ブレイヴ・コスト4）
const PTERA = "BS21-056" // プテラノストーン（ブレイヴ・コスト5）
const EAGLE = "BS21-055" // ゴルニック・イーグル（ブレイヴ・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HOUND).name === "ファントムハウンド" && getCard(HOUND).type === "spirit" && getCard(HOUND).cost === 3, "BS28-013はファントムハウンド（スピリット・コスト3）")
    assert(getCard(PANDA).type === "brave" && getCard(PTERA).type === "brave" && getCard(EAGLE).type === "brave", "3枚ともブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}
// 相手（p2）の合体スピリット：ホストにブレイヴを合体させる
function hostWith(s: GameState, host: string, braves: string[]): CardInstance {
    const h = createInstance(host, s.turn - 1, 3)
    s.players.p2.field.spirits.push(h)
    h.braveRefs = braves.map((b, i) => {
        const inst = createInstance(b, s.turn - 1, 0)
        inst.braveCombined = true
        s.players.p2.field.combinedBraves.push(inst)
        return { slot: i === 0 ? "single" : "double", instanceId: inst.instanceId } as never
    })
    refreshLevelAsOverrides(s)
    return h
}
const houndAction = (): EffectAction => (getCard(HOUND).effects!.find((e) => e.id === "BS28-013-e1") as { action: EffectAction }).action

console.log("=== 1. BS28-013：合体スピリット1体のブレイヴ2つが両方破壊される（ホストは残る） ===")
{
    const s = game("hound-2braves")
    const h = hostWith(s, HOST, [PANDA, PTERA])
    const hound = createInstance(HOUND, s.turn - 1, 1)
    s.players.p1.field.spirits.push(hound)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", hound, houndAction())
    assert(s.players.p2.field.combinedBraves.length === 0, "相手のブレイヴは2つとも破壊された")
    assert(h.braveRefs === undefined && s.players.p2.field.spirits.includes(h), "ホストは場に残る")
    assert(!s.players.p1.field.spirits.includes(hound), "ファントムハウンドはコストで破壊された")
    assert(s.pendingChoice === null, "ブレイヴの選択は出ない")
}

console.log("=== 2. allBraves の無い既存の「ブレイヴ1つを破壊」は、2つ合体していても1つだけ ===")
{
    const s = game("one-brave")
    const h = hostWith(s, HOST, [PANDA, EAGLE])
    resolveAction(s, "p1", null, { type: "destroyBrave" }, undefined, undefined, "magic")
    assert(s.players.p2.field.combinedBraves.length === 1, "ブレイヴは1つだけ破壊された")
    assert(h.braveRefs?.length === 1 && s.players.p2.field.spirits.includes(h), "ホストはブレイヴ1つ付きで場に残る")
}

console.log("=== 3. BS28-013：合体スピリットが2体いるとき、選んだ1体のブレイヴだけが両方破壊される ===")
{
    const s = game("hound-choose-host")
    s.interactiveTargets = true
    const a = hostWith(s, HOST, [PANDA, PTERA])
    const b = hostWith(s, HOST, [EAGLE])
    const hound = createInstance(HOUND, s.turn - 1, 1)
    s.players.p1.field.spirits.push(hound)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", hound, houndAction())
    // 対話ありでは、まず自身を破壊するコストの確認が出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.includes("発動する") === true, "コストの確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p1" && pc.kind === "target" && pc.candidates.length === 2, "使用者 p1 が2体の合体スピリットから選ぶ")
    assert(s.players.p2.field.combinedBraves.length === 3, "選ぶまで破壊されない")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "1体目を選ぶ")
    assert(s.pendingChoice === null, "ブレイヴの選択は出ない")
    assert(s.players.p2.field.combinedBraves.map((x) => x.cardId).join() === EAGLE, "選んだ1体目のブレイヴ2つだけ破壊され、2体目のイーグルは残る")
    assert(a.braveRefs === undefined && b.braveRefs?.length === 1, "選んだホストはブレイヴ無しで残り、選ばなかったホストはそのまま")
}
console.log("すべてのチェックに合格しました 🎉（part1284）")
