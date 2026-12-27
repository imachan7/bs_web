// smoke パート1657（#1641：疲労・コア除去の入口で耐性まで判定する／#1629）
// 原因を必須の判別共用体にし、効果のとき入口が盤面耐性を見る。候補側の絞り込みは残す（二重判定）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    hasKeyword,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { exhaustSpirit } from "../../server/src/logic/state/exhaust"
import { removeCores } from "../../server/src/logic/coreRemoval"
import type { ExhaustCause } from "../../server/src/logic/exhaustGate"
import type { CoreRemovalCause } from "../../server/src/logic/coreRemoval"

const HEAVY_PURPLE = "BS12-027" // 近衛機クリザンテMk-VIII（Lv1･Lv2）
const ARMOR_YELLOW = "BS05-028" // アーメットクラブ（Lv1・BP4000）
const WATCHEENO = "BS24-040" // ウォッチーノ（黄・破壊時、BP5000以下の相手1体を疲労させることで残る）
const VANILLA = "BS01-002" // ロクケラトプス（赤・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HEAVY_PURPLE).name === "近衛機クリザンテMk-VIII" && hasKeyword(HEAVY_PURPLE, "heavyArmor"), "HEAVY_PURPLEは持ち")
    assert(getCard(ARMOR_YELLOW).name === "アーメットクラブ" && hasKeyword(ARMOR_YELLOW, "armor"), "ARMOR_YELLOWは持ち")
    assert(getCard(WATCHEENO).name === "ウォッチーノ" && getCard(WATCHEENO).colors.includes("yellow"), "WATCHEENOは黄のウォッチーノ")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

// p2 の紫スピリットの効果による疲労（対象指定／範囲）
const purpleExhaust = (scope: "targeted" | "area"): ExhaustCause => ({
    kind: "effect",
    source: {
        actorPid: "p2",
        sourceType: "spirit",
        sourceColors: ["purple"],
        sourceInstanceId: undefined,
        sourceCardId: undefined,
        extraSourceTypes: undefined,
        scope,
        pierce: null,
    },
})

const purpleCoreRemove = (scope: "targeted" | "area"): CoreRemovalCause => ({
    kind: "effect",
    actorPid: "p2",
    sourceType: "spirit",
    sourceColors: ["purple"],
    sourceInstanceId: undefined,
    sourceCardId: undefined,
    extraSourceTypes: undefined,
    scope,
})

console.log("=== 1. 疲労の入口：は対象指定でも範囲でも疲労しない ===")
{
    const s = game("exhaust-targeted")
    const target = put(s, "p1", HEAVY_PURPLE)
    assert(exhaustSpirit(s, "p1", target, purpleExhaust("targeted")) === false && !target.isRested, "対象指定の紫の効果では疲労しない")
}
{
    const s = game("exhaust-area")
    const target = put(s, "p1", HEAVY_PURPLE)
    assert(exhaustSpirit(s, "p1", target, purpleExhaust("area")) === false && !target.isRested, "範囲の紫の効果でも疲労しない")
}
{
    const s = game("exhaust-vanilla")
    const target = put(s, "p1", VANILLA)
    assert(exhaustSpirit(s, "p1", target, purpleExhaust("targeted")) === true && target.isRested, "装甲なしは疲労する")
}
{
    // 宣言・コストは相手限定の耐性を通さない（原因の型で明示される）
    const s = game("exhaust-declaration")
    const target = put(s, "p1", HEAVY_PURPLE)
    assert(exhaustSpirit(s, "p1", target, { kind: "declaration", actorPid: "p1" }) === true && target.isRested, "宣言の疲労は装甲で止まらない")
}

console.log("=== 2. コア除去の入口：からは効果でコアを取り除けない ===")
{
    const s = game("core-targeted")
    const target = put(s, "p1", HEAVY_PURPLE, 3)
    assert(removeCores(s, "p1", target, 2, purpleCoreRemove("targeted")) === 0 && target.cores === 3, "対象指定の紫の効果ではコアが減らない")
}
{
    const s = game("core-area")
    const target = put(s, "p1", HEAVY_PURPLE, 3)
    assert(removeCores(s, "p1", target, 2, purpleCoreRemove("area")) === 0 && target.cores === 3, "範囲の紫の効果でもコアが減らない")
}
{
    const s = game("core-vanilla")
    const target = put(s, "p1", VANILLA, 3)
    assert(removeCores(s, "p1", target, 2, purpleCoreRemove("targeted")) === 2 && target.cores === 1, "装甲なしはコアを取り除ける")
}

console.log("=== 3. #1629：ウォッチーノの復活コストはを疲労させられない ===")
{
    const s = game("revive-armor")
    const me = put(s, "p1", WATCHEENO)
    const foe = put(s, "p2", ARMOR_YELLOW)
    destroySpirit(s, "p1", me.instanceId)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "疲労させられる相手がいなければ払えず破壊される")
    assert(!foe.isRested, "持ちは疲労しない")
}
{
    const s = game("revive-vanilla")
    const me = put(s, "p1", WATCHEENO)
    const foe = put(s, "p2", VANILLA)
    destroySpirit(s, "p1", me.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "ウォッチーノは疲労状態でフィールドに残る")
    assert(foe.isRested, "装甲なしの相手は疲労させられた")
}

console.log("すべてのチェックに合格しました 🎉（part1657）")
