// smoke パート1411（#1222：妖華吸血爪で相手スピリットのコア合計より多く手札を
// 破棄するとコア除去の選択が確定できず進行不可）。
// removeCores の target:"spread" で要求数が取り除ける総数を超えるとき、
// サーバーが提示する残り個数（coreSpread.remaining）は取り除ける総数までに抑えられ、
// その個数を取り切れば選択が終わることを確かめる。
import { act, assert, createGame, createInstance, getCard, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { spreadCapOf, spreadPlanTotal, stepSpreadPlan } from "../../public/src/ui/coreSpreadDock"
import { setCardDb } from "../../public/src/renderer"
import { loadAllCards } from "../../data/loadCards"
import { setCardLookup } from "../../shared/cardDb"

const CLAW = "BS15-076" // 妖華吸血爪
const VANILLA = "BS01-002" // ロクケラトプス

function setup(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.spirits.push(createInstance(VANILLA, s.turn, 2))
    s.players.p2.field.spirits.push(createInstance(VANILLA, s.turn, 2))
    s.players.p2.trashCores = 0
    return s
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(CLAW).name === "妖華吸血爪", "CLAW確認")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
}

console.log("=== コア合計4個に5個要求: 残りは4個と提示され、取り切れば終わる ===")
{
    const s = setup("1222-over-total")
    const [a, b] = s.players.p2.field.spirits.map((x) => x.instanceId)
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "spread", count: 5 }
    resolveAction(s, "p1", createInstance(CLAW, s.turn, 1), action)
    const cs = s.pendingChoice?.coreSpread
    assert(cs !== undefined, "coreSpread が付く")
    assert(cs?.remaining === 4, `残りは取り除ける総数4までに抑えられる（実際: ${String(cs?.remaining)}）`)
    assert((s.pendingChoice?.prompt ?? "").includes("（あと4個）"), "プロンプトもあと4個")
    // ドックで予定できる最大（2+2=4）と残りが一致するので「確定する」が有効になる。
    // 候補が1体だけになったら残りは自動で取り切る（従来どおり）
    for (const id of [a!, b!, a!, b!]) {
        if (s.pendingChoice === null) break
        assert(act(s, "p1", { type: "resolveChoice", instanceId: id }) === null, "1個ずつ取り除く")
    }
    assert(s.pendingChoice === null, "4個取り切れば選択が終わる（5個目は要求されない）")
    assert(s.players.p2.field.spirits.length === 0, "コア0の2体は消滅する")
    assert(s.players.p2.trashCores === 4, "トラッシュのコアは4個増える")
}

console.log("=== 床で取り除ける数が減る場合も残りはその総数まで ===")
{
    const s = setup("1222-floor")
    const [a, b] = s.players.p2.field.spirits.map((x) => x.instanceId)
    // leaveAtLeast:1 なら各体から1個ずつ、合計2個しか取り除けない
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "spread", count: 5, leaveAtLeast: 1 }
    resolveAction(s, "p1", createInstance(CLAW, s.turn, 1), action)
    assert(s.pendingChoice?.coreSpread?.remaining === 2, `残りは2個（実際: ${String(s.pendingChoice?.coreSpread?.remaining)}）`)
    for (const id of [a!, b!]) {
        if (s.pendingChoice === null) break
        assert(act(s, "p1", { type: "resolveChoice", instanceId: id }) === null, "1個ずつ取り除く")
    }
    assert(s.pendingChoice === null, "2個取り切れば選択が終わる")
    assert(s.players.p2.field.spirits.every((x) => x.cores === 1), "各体に1個残る")
    assert(s.players.p2.trashCores === 2, "トラッシュのコアは2個増える")
}

console.log("=== 要求数が取り除ける総数以下なら従来どおり ===")
{
    const s = setup("1222-under-total")
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "spread", count: 3 }
    resolveAction(s, "p1", createInstance(CLAW, s.turn, 1), action)
    assert(s.pendingChoice?.coreSpread?.total === 3 && s.pendingChoice?.coreSpread?.remaining === 3, "total=3・remaining=3")
}

// ドックの予定は実行可能な組み合わせだけ積める（#1222 レビュー対応）。
// 取り元の残りコア数だけの制限だと、床や分散の体数上限で実行できない予定が積めて
// 自動送信が途中で止まってしまう。サーバーが送る caps / newBodyLimit で限る
setCardDb(loadAllCards())

console.log("=== ドック予定: 床がある体には床込みの上限までしか積めない ===")
{
    const s = setup("1222-dock-floor")
    const [a, b] = s.players.p2.field.spirits.map((x) => x.instanceId)
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "spread", count: 5, leaveAtLeast: 1 }
    resolveAction(s, "p1", createInstance(CLAW, s.turn, 1), action)
    const pc = s.pendingChoice
    assert(pc !== null && pc.coreSpread?.remaining === 2, "残りは2個と提示される")
    if (pc === null) throw new Error("spread の選択が出ていない")
    assert(spreadCapOf(pc, a!)?.max === 1 && spreadCapOf(pc, b!)?.max === 1, "上限は床込みで各1個")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    let plan = stepSpreadPlan(view, pc, null, a!, 1)
    assert(spreadPlanTotal(plan) === 1, "1体目に1個予定できる")
    plan = stepSpreadPlan(view, pc, plan, a!, 1)
    assert(spreadPlanTotal(plan) === 1, "同じ体に2個目は予定できない（床）")
    plan = stepSpreadPlan(view, pc, plan, b!, 1)
    assert(spreadPlanTotal(plan) === 2, "2体目に1個予定して残り2個ちょうどになる")
}

console.log("=== ドック予定: 分散の体数上限を超えて新しい体に積めない ===")
{
    const s = setup("1222-dock-body-cap")
    const [a, b] = s.players.p2.field.spirits.map((x) => x.instanceId)
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "spread", count: 5, targets: 1 }
    resolveAction(s, "p1", createInstance(CLAW, s.turn, 1), action)
    const pc = s.pendingChoice
    assert(pc !== null && pc.coreSpread?.remaining === 2, "残りは1体ぶんの2個と提示される")
    assert(pc?.coreSpread?.newBodyLimit === 1, "新規体の残り枠は1")
    if (pc === null) throw new Error("spread の選択が出ていない")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    let plan = stepSpreadPlan(view, pc, null, a!, 1)
    plan = stepSpreadPlan(view, pc, plan, b!, 1)
    assert(spreadPlanTotal(plan) === 1, "2体目には予定できない（体数上限）")
    plan = stepSpreadPlan(view, pc, plan, a!, 1)
    assert(spreadPlanTotal(plan) === 2, "同じ体なら上限まで予定できる")
}

// setCardDb が共有ルール層の参照先をクライアントのマスタへ替えるので、サーバー側へ戻す（part1307 と同じ）
setCardLookup(getCard)

console.log("すべてのチェックに合格しました 🎉（part1411）")
