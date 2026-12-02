// smoke パート1159（「このターンの間、〜すべてをBP+N」を lendSelfThisTurn＋lentOnly オーラへ書き直した件。
// SEMANTICS_AUDIT §3.12：解決より後に場に出たスピリットにも効く。BS03-006 の「スピリット1体」は両陣営から選ぶ）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    endTurn,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const OVIRA = "BS06-001" // オヴィラプト（赤・コスト2・地竜）『召喚時』地竜すべてBP+1000
const ROKU = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const GORA = "BS01-001" // ゴラドン（赤・コスト1・爬獣・バニラ）
const SHORETSU = "BS16-078" // 翔烈降臨（緑マジック）フラッシュ：自分のスピリットすべてBP+2000
const RANKA = "BS03-006" // ランカフォリンクス（赤・コスト4）Lv2『アタック時』同じBPのスピリット1体を破壊
const IGUANA = "BS06-002" // イグアナイフ（赤・爬獣・バニラ）Lv3 BP5000

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OVIRA).name === "オヴィラプト" && getCard(OVIRA).type === "spirit", "OVIRAはオヴィラプト")
    assert(getCard(ROKU).name === "ロクケラトプス" && getCard(ROKU).family.includes("地竜"), "ROKUは地竜のバニラ")
    assert(getCard(GORA).name === "ゴラドン" && !getCard(GORA).family.includes("地竜"), "GORAは地竜でないバニラ")
    assert(getCard(SHORETSU).name === "翔烈降臨" && getCard(SHORETSU).type === "magic", "SHORETSUはマジック")
    assert(getCard(RANKA).name === "ランカフォリンクス" && getCard(RANKA).levels[1]!.bp === 5000, "RANKAはLv2 BP5000")
    assert(getCard(IGUANA).name === "イグアナイフ" && getCard(IGUANA).levels[2]!.bp === 5000, "IGUANAはLv3 BP5000")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => GORA)
    s.players.p2.deck = Array.from({ length: 40 }, () => GORA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS06-001 オヴィラプト『召喚時』：地竜絞り込み＋後から出た個体にも効く ===")
{
    const s = game("case1")
    const gora = put(s, "p1", GORA, 1) // 地竜でない自分のスピリット
    const oppRoku = put(s, "p2", ROKU, 1) // 相手の地竜
    const ovira = put(s, "p1", OVIRA, 1) // 地竜（自分も対象）
    fireSummonTrigger(s, "p1", ovira)
    assert(effectiveBp(s, "p1", ovira) === 2000, "解決時点にいた地竜（自分自身）はBP+1000")
    assert(effectiveBp(s, "p1", gora) === 1000, "地竜でない自分のスピリットは上がらない")
    assert(effectiveBp(s, "p2", oppRoku) === 1000, "相手の地竜は上がらない")
    const later = put(s, "p1", ROKU, 1) // 解決より後に場に出た地竜
    assert(effectiveBp(s, "p1", later) === 2000, "解決より後に場に出た地竜もBP+1000")
    endTurn(s)
    assert(effectiveBp(s, "p1", later) === 1000 && effectiveBp(s, "p1", ovira) === 1000, "次のターンには上がっていない")
}

console.log("=== 2. BS16-078 翔烈降臨（マジック）：フラッシュで自分すべてBP+2000 ===")
{
    const s = game("case2")
    const gora = put(s, "p1", GORA, 1)
    const oppGora = put(s, "p2", GORA, 1)
    resolveAction(s, "p1", null, { type: "lendSelfThisTurn" }, undefined, ["green"], "magic", undefined, undefined, SHORETSU)
    assert(effectiveBp(s, "p1", gora) === 3000, "解決時点にいた自分のスピリットはBP+2000")
    assert(effectiveBp(s, "p2", oppGora) === 1000, "相手のスピリットは上がらない")
    const later = put(s, "p1", GORA, 1)
    assert(effectiveBp(s, "p1", later) === 3000, "解決より後に場に出た自分のスピリットもBP+2000")
    endTurn(s)
    assert(effectiveBp(s, "p1", later) === 1000 && effectiveBp(s, "p1", gora) === 1000, "次のターンには上がっていない")
}

console.log("=== 3. BS03-006 ランカフォリンクス：同じBPの「スピリット1体」は両陣営から選べる ===")
{
    const s = game("case3", true)
    const ranka = put(s, "p1", RANKA, 4) // Lv2 BP5000
    const ownIguana = put(s, "p1", IGUANA, 3) // 自分の BP5000
    const oppIguana = put(s, "p2", IGUANA, 3) // 相手の BP5000
    const oppGora = put(s, "p2", GORA, 1) // BP1000（対象外）
    fireTrigger(s, "p1", ranka, "onAttack", "attacker")
    let pending = s.pendingChoice
    assert(pending !== null && pending.kind === "option", "任意の誘発なのでまず発動するかを聞かれる")
    handleAction(s, "p1", { type: "resolveChoice", option: pending!.options![0]! }) // 発動する
    pending = s.pendingChoice
    assert(pending !== null, "破壊するスピリットの選択を求められる")
    const target = pending!
    assert(target.candidates.includes(ownIguana.instanceId), "自分のスピリットも候補に入る")
    assert(target.candidates.includes(oppIguana.instanceId), "相手のスピリットも候補に入る")
    assert(!target.candidates.includes(oppGora.instanceId), "BPが違うスピリットは候補に入らない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ownIguana.instanceId })
    assert(!s.players.p1.field.spirits.includes(ownIguana), "自分のスピリットを対象に選べて破壊される")
    assert(s.players.p2.field.spirits.includes(oppIguana), "選ばなかった相手のスピリットは残る")
}

console.log("すべてのチェックに合格しました 🎉（part1159）")
