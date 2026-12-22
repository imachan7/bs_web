// smoke パート1199（EX13 プロモ u10：EX13-04-1 のシンボル2つ以上のアタック制限、EX13-08-1 の「疲労させたとき召喚」）
import { act, assert, createGame, createInstance, fireSummonTrigger, getCard, refreshLevelAsOverrides, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"

const TELE = "EX13-04"
const HURRICANE = "EX13-08"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TELE).name === "衛星ロボ テレスコード" && getCard(TELE).type === "spirit", "TELEはテレスコード")
    assert(getCard(HURRICANE).name === "風龍シャイニング・ドラゴン・ハリケーン" && getCard(HURRICANE).cost === 6, "HURRICANEはハリケーン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.interactiveTargets = true
    return s
}

const withSymbols = (n: number, skip: string[] = []) => ALL_CARDS.filter((c) => c.type === "spirit" && c.symbol.length === n && c.cardId !== TELE && !skip.includes(c.cardId))

// 先にアタックするスピリット（firstSymbols）と、次にアタックするスピリット（secondSymbols）。2体目のアタックの結果を返す
function secondAttack(seed: string, firstSymbols: number, secondSymbols: number): string | null {
    const s = game(seed)
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "endTurn" })
    s.players.p1.field.spirits.push(createInstance(TELE, s.turn, 1))
    const c1 = withSymbols(firstSymbols)[0]!.cardId
    const c2 = withSymbols(secondSymbols, [c1])[0]!.cardId
    const a1 = createInstance(c1, s.turn, 1)
    const a2 = createInstance(c2, s.turn, 1)
    s.players.p1.field.spirits.push(a1, a2)
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "1体目のアタックはできる")
    act(s, "p2", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    return act(s, "p1", { type: "attack", instanceId: a2.instanceId })
}

console.log("=== EX13-04-1 シンボル2つ以上は陣営全体で合計1回 ===")
{
    assert(secondAttack("tele-22", 2, 2) !== null, "シンボル2つの1体目がアタックしたら、別のシンボル2つの2体目は断られる")
    assert(secondAttack("tele-32", 3, 2) !== null, "シンボル3つの後のシンボル2つも断られる")
    assert(secondAttack("tele-11", 1, 1) === null, "シンボル1つのスピリットは何体でもアタックできる")
    assert(secondAttack("tele-12", 1, 2) === null, "シンボル1つがアタックした後のシンボル2つはアタックできる")

    // 相手の記録は別：p1 のアタックの記録は p2 に付かず、ターンが替われば p2 は自分の1回をアタックできる
    const s = game("tele-opp")
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "endTurn" })
    s.players.p1.field.spirits.push(createInstance(TELE, s.turn, 1))
    const mine = createInstance(withSymbols(2)[0]!.cardId, s.turn, 1)
    s.players.p1.field.spirits.push(mine)
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: mine.instanceId })
    assert(s.players.p2.maxAttackSymbolsThisTurn === undefined, "相手側には記録が付かない")
    act(s, "p2", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    act(s, "p1", { type: "endTurn" })
    const foe = createInstance(withSymbols(2)[0]!.cardId, s.turn, 1)
    s.players.p2.field.spirits.push(foe)
    refreshLevelAsOverrides(s)
    act(s, "p2", { type: "nextPhase" })
    assert(act(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "相手のターンには相手が1回アタックできる")
}

function summonScene(seed: string, targetRested: boolean) {
    const s = game(seed)
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "endTurn" })
    const me = createInstance(HURRICANE, s.turn, 5)
    s.players.p1.field.spirits.push(me)
    const foe = createInstance(VANILLA, s.turn, 1)
    foe.isRested = targetRested
    s.players.p2.field.spirits.push(foe)
    s.players.p1.hand.push(createInstance(VANILLA, s.turn, 0).cardId)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", me)
    return s
}

console.log("=== EX13-08-1 疲労させたら手札のコスト3以下を召喚できる／すでに疲労状態なら召喚できない ===")
{
    const s = summonScene("hur-ok", false)
    const pc = s.pendingChoice
    assert(s.players.p2.field.spirits[0]!.isRested === true, "回復状態の相手スピリットが疲労した")
    assert(pc !== undefined && pc !== null, "疲労させたので無償召喚の確認が出る")
    const s2 = summonScene("hur-ng", true)
    assert(s2.players.p2.field.spirits[0]!.isRested === true, "選んだ相手はすでに疲労状態のまま")
    assert(s2.pendingChoice === undefined || s2.pendingChoice === null, "疲労させていないので無償召喚の確認は出ない")
    assert(s2.players.p1.field.spirits.length === 1, "召喚されていない")
}

console.log("すべてのチェックに合格しました 🎉（part1199）")
