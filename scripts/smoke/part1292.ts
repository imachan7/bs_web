// smoke パート1292（BS29-006 メギド・ドラゴン：BP合計の範囲で破壊する効果が、種別の絞り込み〔アルティメットだけ〕を守る）
import { assert, createGame, createInstance, effectiveBp, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const MEGID = "BS29-006"
const ULT = "BS24-072" // アルティメット・エンジュ
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MEGID).name === "メギド・ドラゴン" && getCard(MEGID).type === "spirit", "MEGIDはメギド・ドラゴン")
    assert(getCard(ULT).name === "アルティメット・エンジュ" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

const destroyAction = (getCard(MEGID).effects!.find((e) => e.id === "BS29-006-e1") as unknown as { action: { actions: EffectAction[] } }).action.actions[0]!

function game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    return s
}

function setup(s: GameState) {
    const me = createInstance(MEGID, s.turn, 1)
    s.players.p1.field.spirits.push(me)
    const u = createInstance(ULT, s.turn, 3)
    s.players.p2.field.ultimates.push(u)
    const sp = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(sp)
    refreshLevelAsOverrides(s)
    return { me, u, sp }
}
const onField = (s: GameState, pid: PlayerId, id: string) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((c) => c.instanceId === id)

console.log("=== 1. 自動で選ぶとき、アルティメットだけを破壊する ===")
{
    const s = game("auto", false)
    const { me, u, sp } = setup(s)
    assert(effectiveBp(s, "p2", u) <= 13000, "前提：アルティメットのBPは13000以下")
    resolveAction(s, "p1", me, destroyAction)
    assert(!onField(s, "p2", u.instanceId), "アルティメットは破壊された")
    assert(onField(s, "p2", sp.instanceId), "スピリットは破壊されない")
}

console.log("=== 2. 対話で選ぶとき、候補はアルティメットだけ ===")
{
    const s = game("interactive", true)
    const { me, u, sp } = setup(s)
    resolveAction(s, "p1", me, destroyAction)
    const c = s.pendingChoice as { candidates?: string[]; prompt?: string } | null
    assert(c?.candidates?.includes(u.instanceId) === true, "アルティメットは候補に入る")
    assert(c?.candidates?.includes(sp.instanceId) === false, "スピリットは候補に入らない")
    assert(c?.prompt?.includes("アルティメット") === true, "案内はアルティメットを選ばせる文面")
}

console.log("すべてのチェックに合格しました 🎉（part1292）")
