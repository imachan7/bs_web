// smoke パート1691（SD36 u01：F1 summonConditionUltimatesAsSpirits selfOnly・F2 summonConditionIgnore exhaustSelf。#1687）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonConditionIgnoreExhaustSources } from "../../server/src/logic/summonGate"

const BEETLE = "SD36-002" // ビートルゴン（赤/緑・アルティメット・コスト3）
const DUSK = "SD36-003" // 闇騎士ダスクドラゴン（赤/緑・アルティメット・コスト6、召喚条件：自分のライフ3以下）
const JASHIN = "SD36-005" // 邪神域（赤・ネクサス・コスト4）
const NEED_RED = "SD25-005" // アルティメット・シュリケラプトル（赤・コスト5、召喚条件：自分の赤スピリット1体以上）
const NEED_RED2 = "TEST-SD36-RED2"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

CARD_DB.set(NEED_RED2, {
    ...getCard(NEED_RED),
    cardId: NEED_RED2,
    summonCondition: { count: { ownSpirits: { color: "red" } }, atLeast: 2 },
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BEETLE).name === "ビートルゴン" && getCard(BEETLE).type === "ultimate", "SD36-002はビートルゴン")
    assert(getCard(DUSK).name === "闇騎士ダスクドラゴン" && getCard(DUSK).type === "ultimate", "SD36-003は闇騎士ダスクドラゴン")
    assert(getCard(JASHIN).name === "邪神域" && getCard(JASHIN).type === "nexus", "SD36-005は邪神域")
    assert(getCard(NEED_RED).name === "アルティメット・シュリケラプトル", "SD25-005はアルティメット・シュリケラプトル")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F1: 自スピリット0体でもビートルゴン自身を赤スピリット1体と数えて召喚できる（Q19750） ===")
{
    const s = game("f1-works")
    putUltimate(s, "p1", BEETLE, 1)
    s.players.p1.hand = [NEED_RED]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `1a: 召喚できる（err=${err}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === NEED_RED), "1b: シュリケラプトルが場に出た")
}

console.log("=== 2. F1: 他のアルティメットまではスピリットに数えない ===")
{
    const s = game("f1-self-only")
    putUltimate(s, "p1", BEETLE, 1)
    putUltimate(s, "p1", DUSK, 1)
    s.players.p1.hand = [NEED_RED2]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err !== null, "2a: 赤スピリット2体以上は満たせず召喚できない")
    assert(s.players.p1.hand.includes(NEED_RED2), "2b: 手札に残る")
}

console.log("=== 3. F2: Lv2の邪神域を疲労させて召喚条件を無視して召喚できる ===")
{
    const s = game("f2-works")
    const nexus = putNexus(s, "p1", JASHIN, 1)
    s.players.p1.life = 5
    s.players.p1.hand = [DUSK]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `3a: ライフ5でも召喚できる（err=${err}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === DUSK), "3b: ダスクドラゴンが場に出た")
    assert(nexus.isRested, "3c: 邪神域は疲労した")
}

console.log("=== 4. F2: 邪神域が既に疲労済みなら無視できない／バースト・魂状態は対象外（Q24211・Q24213） ===")
{
    const s = game("f2-rested")
    const nexus = putNexus(s, "p1", JASHIN, 1)
    nexus.isRested = true
    s.players.p1.life = 5
    s.players.p1.hand = [DUSK]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err !== null, "4a: 疲労済みなら召喚できない")
    assert(s.players.p1.hand.includes(DUSK), "4b: 手札に残る")

    const s2 = game("f2-zones")
    putNexus(s2, "p1", JASHIN, 1)
    s2.players.p1.life = 5
    assert(summonConditionIgnoreExhaustSources(s2, "p1", getCard(DUSK), "hand").length === 1, "4c: 手札からは候補になる")
    assert(summonConditionIgnoreExhaustSources(s2, "p1", getCard(DUSK), "burst").length === 0, "4d: バースト召喚は対象外")
    assert(summonConditionIgnoreExhaustSources(s2, "p1", getCard(DUSK), "tegamoto").length === 0, "4e: 魂状態（手元）は対象外")
}

console.log("=== 5. F2: 邪神域が2枚あるときは選んだ方が疲労する（2026-12-20 ユーザー確認） ===")
{
    const s = game("f2-choose")
    s.interactiveTargets = true
    const first = putNexus(s, "p1", JASHIN, 1)
    const second = putNexus(s, "p1", JASHIN, 1)
    s.players.p1.life = 5
    s.players.p1.hand = [DUSK]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `5a: 召喚の宣言は通る（err=${err}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2, "5b: 疲労させる邪神域を選ぶ待ちになる")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err2 === null, `5c: 選択に答えられる（err=${err2}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === DUSK), "5d: ダスクドラゴンが場に出た")
    assert(second.isRested && !first.isRested, "5e: 選んだ2枚目だけが疲労した")
}

console.log("すべてのチェックに合格しました 🎉（part1691）")
