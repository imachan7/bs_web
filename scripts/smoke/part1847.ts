// smoke パート1847（P16-03 春のお花見日和：効果による召喚・【神速】でも疲労状態で召喚するかを選べる。
// 「そうしたとき」は召喚時効果より前に解決する。2026-12-23 ユーザー確認）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonFreeFromHandIndex } from "../../server/src/logic/EffectModules"

const SPRING = "P16-03" // 春のお花見日和（緑・ネクサス）
const EMERALD = "BS01-063" // エメラルドシーザー（緑・コスト4。召喚時：相手のスピリット1体を疲労）
const SOKU_GREEN = "BS01-053" // リーヴォルフ（緑・コスト2・【神速】）
const PURPLE_SP = "BS01-028" // スカルデビル（紫・コスト1）
const RED_SP = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const YES = "疲労状態で召喚する"
const NO = "疲労状態で召喚しない"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SPRING).name === "春のお花見日和" && getCard(SPRING).type === "nexus", "SPRINGは春のお花見日和")
    assert(getCard(EMERALD).name === "エメラルドシーザー" && getCard(EMERALD).colors.join() === "green" && getCard(EMERALD).cost === 4, "EMERALDは緑コスト4")
    assert(getCard(SOKU_GREEN).name === "リーヴォルフ" && getCard(SOKU_GREEN).colors.join() === "green", "SOKU_GREENは緑")
    assert(getCard(PURPLE_SP).colors.join() === "purple" && getCard(RED_SP).colors.join() === "red", "紫・赤")
}

function game(seed: string, date: { month: number; day: number }, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.matchDate = date
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number, kind: "spirits" | "nexuses" = "spirits"): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[kind].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 春のお花見日和・手札の緑スピリット・相手のスピリット2体（疲労対象が選択待ちになる）
function setup(seed: string, date = { month: 4, day: 10 }, interactive = true, handCard = EMERALD) {
    const s = game(seed, date, interactive)
    const nexus = put(s, "p1", SPRING, 1, "nexuses")
    s.players.p1.hand = [handCard]
    const oppA = put(s, "p2", RED_SP, 1)
    const oppB = put(s, "p2", RED_SP, 1)
    return { s, nexus, oppA, oppB }
}

// 効果による召喚。置くコアの数の選択（対話あり）には既定で答える
function freeSummon(s: GameState): void {
    summonFreeFromHandIndex(s, "p1", "テスト", 0)
    if (s.pendingChoice?.prompt.includes("置くコアの数") === true) answerCoreLevel(s, "p1")
}

const spiritOf = (s: GameState, cardId: string) => s.players.p1.field.spirits.find((x) => x.cardId === cardId)

console.log("=== 1. 効果による召喚（コストを支払わずに召喚）：選んだら疲労状態。そうしたとき→召喚時効果の順 ===")
{
    const { s, nexus, oppA, oppB } = setup("p1847-effect-yes")
    freeSummon(s)
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.options?.includes(YES) === true, "持ち主に「疲労状態で召喚しますか」が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: YES }) === null, "疲労状態で召喚すると答える")
    assert(spiritOf(s, EMERALD)?.isRested === true, "召喚されたスピリットは疲労状態")
    const first = s.pendingChoice
    assert(first !== null && first.selfInstanceId === nexus.instanceId, "最初の選択待ちは「そうしたとき」（春のお花見日和）の疲労")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(oppA.isRested === true && oppB.isRested === false, "そうしたときで選んだ1体が疲労する")
    const second = s.pendingChoice
    assert(second !== null && second.selfInstanceId === spiritOf(s, EMERALD)?.instanceId, "次の選択待ちは召喚時効果（エメラルドシーザー）")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId })
    assert(oppB.isRested === true && s.pendingChoice === null, "召喚時効果も解決して選択待ちは残らない")
}

console.log("=== 2. 効果による召喚：選ばなければ回復状態・「そうしたとき」は起きない ===")
{
    const { s, oppA, oppB } = setup("p1847-effect-no")
    freeSummon(s)
    handleAction(s, "p1", { type: "resolveChoice", option: NO })
    assert(spiritOf(s, EMERALD)?.isRested === false, "回復状態で召喚される")
    assert(oppA.isRested === false && oppB.isRested === false, "相手は疲労しない")
    const pending = s.pendingChoice
    assert(pending !== null && pending.selfInstanceId === spiritOf(s, EMERALD)?.instanceId, "召喚時効果の選択待ちへ進む")
}

console.log("=== 3. 【神速】の召喚でも選べる ===")
{
    const { s, oppA, oppB } = setup("p1847-soku", { month: 4, day: 10 }, true, SOKU_GREEN)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err === null, `【神速】で召喚できる (${String(err)})`)
    assert(s.pendingChoice?.options?.includes(YES) === true, "【神速】の召喚でも疲労状態にするかが出る")
    handleAction(s, "p1", { type: "resolveChoice", option: YES })
    assert(spiritOf(s, SOKU_GREEN)?.isRested === true, "疲労状態で召喚される")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(oppA.isRested === true && oppB.isRested === false, "そうしたときの疲労が起きる")
}

console.log("=== 4. 聞かない場面：期間外・緑以外・相手のターン・対話なし ===")
{
    const out = setup("p1847-out", { month: 6, day: 1 })
    freeSummon(out.s)
    assert(out.s.pendingChoice?.options?.includes(YES) !== true, "期間外は聞かない")
    const purple = setup("p1847-purple", { month: 4, day: 10 }, true, PURPLE_SP)
    freeSummon(purple.s)
    assert(purple.s.pendingChoice === null && spiritOf(purple.s, PURPLE_SP)?.isRested === false, "緑以外は聞かない")
    const opp = setup("p1847-oppturn")
    opp.s.turnPlayer = "p2"
    freeSummon(opp.s)
    assert(opp.s.pendingChoice?.options?.includes(YES) !== true, "相手のターンは聞かない")
    const auto = setup("p1847-auto", { month: 4, day: 10 }, false)
    freeSummon(auto.s)
    assert(spiritOf(auto.s, EMERALD)?.isRested === false, "対話なしは「いいえ」（回復状態）")
}

console.log("=== 5. ふつうの召喚は使い方の一覧で選び、2回聞かれない。「そうしたとき」は召喚時効果より前 ===")
{
    const { s, nexus, oppA, oppB } = setup("p1847-normal-yes")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } }) === null, "疲労状態で召喚する")
    assert(spiritOf(s, EMERALD)?.isRested === true, "疲労状態")
    const first = s.pendingChoice
    assert(first !== null && first.options?.includes(YES) !== true && first.selfInstanceId === nexus.instanceId, "聞き直されず、最初の選択待ちは「そうしたとき」")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    const second = s.pendingChoice
    assert(second !== null && second.selfInstanceId === spiritOf(s, EMERALD)?.instanceId, "次が召喚時効果")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId })
    const n = setup("p1847-normal-no")
    assert(handleAction(n.s, "p1", { type: "summon", handIndex: 0 }) === null, "通常の召喚")
    assert(n.s.pendingChoice?.options?.includes(YES) !== true, "通常の召喚を選んだときは聞かれない")
    assert(spiritOf(n.s, EMERALD)?.isRested === false && n.oppA.isRested === false, "回復状態で、相手は疲労しない")
}
console.log("すべてのチェックに合格しました 🎉（part1847）")
