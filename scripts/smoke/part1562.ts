// smoke パート1562（#1529 PR2：起動 pay の成立判定を shared 化し、ボタンとサーバーを一致させる）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbility } from "../../shared/rules/activation"
import { activatedPayUnsupportedReason } from "../../shared/rules/payResolve"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"

const TOKIZANE = "BS32-027" // 風魔上忍トキザネ（緑・スピリット・コスト6）
const HOUND = "BS28-013" // ファントムハウンド（紫・スピリット・コスト3）
const MOUNTAIN = "BS32-062" // No.6 マウンテンシェイプ（赤・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TOKIZANE).name === "風魔上忍トキザネ" && getCard(TOKIZANE).type === "spirit" && getCard(TOKIZANE).cost === 6, "TOKIZANEは風魔上忍トキザネ")
    assert(getCard(HOUND).name === "ファントムハウンド" && getCard(HOUND).type === "spirit" && getCard(HOUND).cost === 3, "HOUNDはファントムハウンド")
    assert(getCard(MOUNTAIN).name === "No.6 マウンテンシェイプ" && getCard(MOUNTAIN).type === "nexus" && getCard(MOUNTAIN).cost === 4, "MOUNTAINはNo.6 マウンテンシェイプ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.battle = null
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function battle(s: GameState, attacker: ReturnType<typeof createInstance>): void {
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null } as never
    refreshLevelAsOverrides(s)
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// ボタン（クライアント）とサーバー検証が同じ答えかを見る
function parity(s: GameState, inst: ReturnType<typeof createInstance>, effectId: string, expected: boolean, label: string): void {
    const button = activatableAbility(viewFor(s, { kind: "player", pid: "p1" }), "p1", viewFor(s, { kind: "player", pid: "p1" }).players.p1.field.spirits.find((x) => x.instanceId === inst.instanceId) ?? viewFor(s, { kind: "player", pid: "p1" }).players.p1.field.nexuses.find((x) => x.instanceId === inst.instanceId)!)
    const server = validateActivateAbility(s, "p1", inst.instanceId, effectId)
    assert((button?.effectId === effectId) === expected, `${label}：ボタンは${expected ? "出る" : "出ない"}`)
    assert((server === null) === expected, `${label}：サーバーは${expected ? "受理" : "拒否"}（${server ?? "受理"}）`)
}

console.log("=== 1. return self → refresh（BS32-027）：戻る自身しか回復対象がいなければ起動できない ===")
{
    const s = game("tokizane-alone")
    const me = put(s, "p1", TOKIZANE, 3) // Lv2
    battle(s, me)
    parity(s, me, "BS32-027-e2", false, "自身だけ")
}
{
    const s = game("tokizane-ally")
    const me = put(s, "p1", TOKIZANE, 3)
    battle(s, put(s, "p1", VANILLA, 1))
    parity(s, me, "BS32-027-e2", true, "味方がいる")
}

console.log("=== 2. destroy self → destroyBrave（BS28-013）：合体ブレイヴがいなければ起動できない ===")
{
    const s = game("hound-none")
    const me = put(s, "p1", HOUND, 1)
    put(s, "p2", VANILLA, 1)
    battle(s, me)
    parity(s, me, "BS28-013-e1", false, "合体ブレイヴなし")
}
{
    const s = game("hound-brave")
    const me = put(s, "p1", HOUND, 1)
    const host = put(s, "p2", VANILLA, 1)
    const brave = createInstance("BSC21-005", s.turn, 1) // 妖刀ムラサメ（ブレイヴ）
    s.players.p2.field.combinedBraves.push(brave)
    host.braveRefs = [{ instanceId: brave.instanceId }] as never
    battle(s, me)
    parity(s, me, "BS28-013-e1", true, "合体ブレイヴあり")
}

console.log("=== 3. moveSoulCore → destroy maxBpOfPaidDestination（BS32-062）：置き先のBP以下がなければ起動できない ===")
function mountainGame(seed: string, withTarget: boolean): { s: GameState; nexus: ReturnType<typeof createInstance> } {
    const s = game(seed)
    const nexus = createInstance(MOUNTAIN, s.turn, 3) // Lv2（2個）＋ソウルコア1個
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.soulCore = { zone: "instance", instanceId: nexus.instanceId }
    nexus.soulCoreOn = true
    const dest = put(s, "p1", HOUND, 1) // 置き先（BP2000）
    const atk = withTarget ? put(s, "p2", HOUND, 1) : put(s, "p2", VANILLA, 3) // BP4000＝置き先より上
    s.turnPlayer = "p2" // 相手のアタックステップ
    battle(s, atk)
    void dest
    return { s, nexus }
}
{
    const { s, nexus } = mountainGame("mountain-none", false)
    parity(s, nexus, "BS32-062-e2", false, "破壊対象なし")
}
{
    const { s, nexus } = mountainGame("mountain-target", true)
    parity(s, nexus, "BS32-062-e2", true, "破壊対象あり")
}

console.log("=== 4. 共有範囲外の起動 pay は validate で落ちる形（activatedPayUnsupportedReason） ===")
{
    assert(
        activatedPayUnsupportedReason({ type: "pay", cost: { type: "exhaust", target: "self" }, then: { type: "lifeCrush", dest: "reserve", count: 1 } } as never) !== null,
        "then が範囲外 type なら理由が返る",
    )
    assert(
        activatedPayUnsupportedReason({ type: "pay", cost: { type: "exhaust", target: "self" }, then: { type: "draw", count: 1, countCounter: "ownLife" } } as never) !== null,
        "countCounter 付きは理由が返る",
    )
    assert(
        activatedPayUnsupportedReason({ type: "pay", cost: { type: "exhaust", target: "self" }, then: { type: "draw", count: 1 } }) === null,
        "範囲内なら null",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1562）")
