// smoke パート1177（BS19-X01 スターブレード・ドラゴン：「最もBPの高い相手のスピリット1体を破壊する」の候補が最大BPだけになるか。2026-12-03 ユーザー指摘）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const STAR = "BS19-X01"
const LOW = "BS01-002" // ロクケラトプス（Lv1 BP1000）
const MID = "BS01-005" // アイバーン（Lv1 BP2000）
const HIGH = "BS01-031" // デス・ハーデス（Lv1 BP4000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STAR).name.includes("スターブレード"), "STARはスターブレード・ドラゴン")
    assert(getCard(LOW).name === "ロクケラトプス" && getCard(MID).name === "アイバーン" && getCard(HIGH).name === "デス・ハーデス", "バニラ3種")
}

function game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 1)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const action = getCard(STAR).effects.find((e) => e.id === "BS19-X01-e1")!
const destroyAction = (action as { action: Parameters<typeof resolveAction>[3] }).action

console.log("=== 1. 最大BPが1体だけ：その1体だけが破壊される ===")
{
    const s = game("c1", false)
    const me = put(s, "p1", STAR)
    put(s, "p2", LOW); put(s, "p2", MID); const high = put(s, "p2", HIGH)
    resolveAction(s, "p1", me, destroyAction)
    const ids = s.players.p2.field.spirits.map((x) => x.cardId)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === high.instanceId), "BP4000 のデス・ハーデスが破壊される")
    assert(ids.includes(LOW) && ids.includes(MID), "BP1000・2000 は残る")
}

console.log("=== 2. 対話：候補は最大BPのスピリットだけ（同値2体なら2体） ===")
{
    const s = game("c2", true)
    const me = put(s, "p1", STAR)
    const low = put(s, "p2", LOW); const mid = put(s, "p2", MID); const h1 = put(s, "p2", HIGH); const h2 = put(s, "p2", HIGH)
    resolveAction(s, "p1", me, destroyAction)
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.length === 2 && cands.includes(h1.instanceId) && cands.includes(h2.instanceId), `候補は BP4000 の2体だけ（実際：${cands.length}体）`)
    assert(!cands.includes(low.instanceId) && !cands.includes(mid.instanceId), "BP1000・2000 は候補に出ない")
    assert(s.pendingChoice?.pid === "p1", "同値の中から選ぶのは効果を使った側")
}

console.log("すべてのチェックに合格しました 🎉（part1177）")
