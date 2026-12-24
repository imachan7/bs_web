// smoke パート1818（操作の突き合わせ監査：setBurstDenial の共有・handUseDenials の付与と UI 一致）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { setBurstDenial } from "../../shared/rules/setBurst"
import { validateSetBurst } from "../../server/src/logic/RuleValidator"

const GX_CARDS = ["GX12-01", "GX21", "GX22", "GX23", "GX24", "GX26"]
const NORMAL_BURST = "SD06-013"

console.log("=== 前提: カードの機械確認 ===")
for (const cid of GX_CARDS) {
    assert(getCard(cid).effects.some((e) => e.kind === "burst"), `${cid} はバースト持ち`)
}
assert(getCard(NORMAL_BURST).effects.some((e) => e.kind === "burst"), `${NORMAL_BURST} はバースト持ち`)

function setupMain(seed: string, cardId: string) {
    const s = createGame(seed, { p1: "A", p2: "B" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.isFlashTiming = false
    s.players.p2.reserve = 10
    s.players.p2.burstSetThisTurn = false
    s.players.p2.hand = [cardId]
    return s
}

console.log("=== GX 限定カードは UI(setBurstDenial) も サーバーも不可 ===")
for (const cid of GX_CARDS) {
    const s = setupMain(`p1818-${cid}`, cid)
    const view = viewFor(s, { kind: "player", pid: "p2" })
    const uiDenial = setBurstDenial(view as never, "p2", 0)
    const validatorDenial = validateSetBurst(s, "p2", 0)
    const engineErr = handleAction(s, "p2", { type: "setBurst", handIndex: 0 })
    assert(uiDenial !== null, `${cid}: UI の setBurstDenial が理由を返す`)
    assert(uiDenial === validatorDenial, `${cid}: UI と validateSetBurst が同じ理由`)
    assert(engineErr !== null, `${cid}: エンジンも拒否する`)
}

console.log("=== 通常のバーストカードは UI も サーバーも可 ===")
{
    const s = setupMain("p1818-normal", NORMAL_BURST)
    const view = viewFor(s, { kind: "player", pid: "p2" })
    assert(setBurstDenial(view as never, "p2", 0) === null, "通常バースト: UI でセット可")
    assert(validateSetBurst(s, "p2", 0) === null, "通常バースト: validateSetBurst が null")
    assert(handleAction(s, "p2", { type: "setBurst", handIndex: 0 }) === null, "通常バースト: エンジン受理")
}

console.log("=== ターンに1回制限は UI も サーバーも不可 ===")
{
    const s = setupMain("p1818-once", NORMAL_BURST)
    s.players.p2.burstSetThisTurn = true
    const view = viewFor(s, { kind: "player", pid: "p2" })
    assert(setBurstDenial(view as never, "p2", 0) !== null, "2回目: UI で不可")
    assert(handleAction(s, "p2", { type: "setBurst", handIndex: 0 }) !== null, "2回目: エンジン拒否")
}

console.log("=== 対象がいないマジックは handUsageOptions で不可理由つき、対象が出ると使える ===")
{
    const MAGIC_ID = "BS01-114" // バスタースピア（相手ネクサス1つを破壊）
    const s = setupMain("p1818-magic-target", MAGIC_ID)
    s.players.p1.field.nexuses = []
    const vNoTarget = viewFor(s, { kind: "player", pid: "p2" })
    const optNoTarget = handUsageOptions(vNoTarget as never, "p2", 0).find((o) => o.kind === "magic")
    assert(optNoTarget !== undefined, "対象なしマジック: 選択肢が出る")
    assert(!optNoTarget!.usable && !optNoTarget!.usableField, "対象なしマジック: usable=false")
    assert(typeof optNoTarget!.denial === "string" && optNoTarget!.denial.includes("対象がいない"), "対象なしマジック: 対象なしの理由がつく")
    assert(handleAction(structuredClone(s), "p2", { type: "castMagic", handIndex: 0, timing: optNoTarget!.timing }) !== null, "対象なしマジック: エンジンも拒否")

    // 相手の view には handUseDenials が漏れない（自分の手札情報を含まない）
    const oppView = viewFor(s, { kind: "player", pid: "p1" })
    assert(oppView.handUseDenials === undefined, "相手の view には handUseDenials が入らない")

    // 相手ネクサスを場に置くと使えるようになる
    s.players.p1.field.nexuses.push(createInstance("BS01-101", s.turn, 1))
    const vWithTarget = viewFor(s, { kind: "player", pid: "p2" })
    const optWithTarget = handUsageOptions(vWithTarget as never, "p2", 0).find((o) => o.kind === "magic")
    assert(optWithTarget !== undefined && optWithTarget.usable, "対象ありマジック: usable=true になる")
    assert(optWithTarget!.denial === null, "対象ありマジック: denial が消える")
    assert(handleAction(structuredClone(s), "p2", { type: "castMagic", handIndex: 0, timing: optWithTarget!.timing }) === null, "対象ありマジック: エンジン受理")
}

console.log("=== 【転召】候補がいないと不可理由つき、コスト5以上の自分スピリットが出ると使える ===")
{
    const TENSHO_ID = "BS04-010"
    const s = setupMain("p1818-tensho", TENSHO_ID)
    s.players.p2.field.spirits = []
    const vNoHost = viewFor(s, { kind: "player", pid: "p2" })
    const optNoHost = handUsageOptions(vNoHost as never, "p2", 0).find((o) => o.kind === "summon")
    assert(optNoHost !== undefined && !optNoHost.usable && !optNoHost.usableField, "転召候補なし: usable=false")
    assert(typeof optNoHost!.denial === "string" && optNoHost!.denial.includes("転召"), "転召候補なし: 転召の理由がつく")
    assert(handleAction(structuredClone(s), "p2", { type: "summon", handIndex: 0 }) !== null, "転召候補なし: エンジンも拒否")

    // コスト5以上の自分スピリットを場に置くと召喚可能になる
    s.players.p2.field.spirits.push(createInstance(TENSHO_ID, s.turn, 2))
    const vWithHost = viewFor(s, { kind: "player", pid: "p2" })
    const optWithHost = handUsageOptions(vWithHost as never, "p2", 0).find((o) => o.kind === "summon")
    assert(optWithHost !== undefined && optWithHost.usable, "転召候補あり: usable=true になる")
    assert(optWithHost!.denial === null, "転召候補あり: denial が消える")
}

console.log("=== 時の違い（自ターン不可・メインステップ不可）も handUsageOptions で理由つき不可 ===")
{
    const sOwnTurn = setupMain("p1818-not-own-turn", "BS12-080")
    const vOwnTurn = viewFor(sOwnTurn, { kind: "player", pid: "p2" })
    const optOwnTurn = handUsageOptions(vOwnTurn as never, "p2", 0).find((o) => o.kind === "magic")
    assert(optOwnTurn !== undefined && !optOwnTurn.usable && !optOwnTurn.usableField, "BS12-080: 自分のターンは usable=false")
    assert(typeof optOwnTurn!.denial === "string" && optOwnTurn!.denial.includes("自分のターン"), "BS12-080: 自ターン不可の理由がつく")

    const sNotMain = setupMain("p1818-not-main", "BS02-097")
    const vNotMain = viewFor(sNotMain, { kind: "player", pid: "p2" })
    const optNotMain = handUsageOptions(vNotMain as never, "p2", 0).find((o) => o.kind === "magic")
    assert(optNotMain !== undefined && !optNotMain.usable && !optNotMain.usableField, "BS02-097: メインステップは usable=false")
    assert(typeof optNotMain!.denial === "string" && optNotMain!.denial.includes("メインステップ"), "BS02-097: メイン不可の理由がつく")
}

console.log("=== 解決待ち中（pendingChoice）は handUseDenials を出さない ===")
{
    const s = setupMain("p1818-pending", "BS01-118")
    s.pendingChoice = {
        pid: "p2",
        kind: "option",
        candidates: [],
        prompt: "確認",
        optional: true,
        action: { type: "noop" },
        selfInstanceId: null,
    }
    const vPending = viewFor(s, { kind: "player", pid: "p2" })
    assert(vPending.handUseDenials === undefined, "選択待ち中は handUseDenials を送らない")
}

console.log("part1818 完了")
