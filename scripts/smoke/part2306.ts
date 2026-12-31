// smoke パート2306（超煌臨編 gw3 の2枚：CB12-019・CB11-019。docs/design/REST_GW_PLAN.md の該当節）
import { assert, createGame, createInstance, endTurn, getCard, handleAction, placeBurst, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ROCKING = "CB12-019" // 仮面ライダー1型 ロッキングホッパー（緑・紫/コスト6・仮面）
const ZERO_ONE = "CB10-042" // 仮面ライダーゼロワン（緑・コスト3・BP2000）
const NEXUS_11 = "CB11-019" // 八神 太一（赤の創界神ネクサス）
const SABER_LEO = "CB05-007" // サーベルレオモン（赤・究極体・コスト7）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ROCKING).name === "仮面ライダー1型 ロッキングホッパー" && getCard(ROCKING).type === "spirit", "ROCKINGはスピリット")
    assert(getCard(ZERO_ONE).name === "仮面ライダーゼロワン" && getCard(ZERO_ONE).colors[0] === "green", "ZERO_ONEは名前に「ゼロワン」を含む緑")
    assert(getCard(NEXUS_11).name === "八神 太一" && getCard(NEXUS_11).nexusKind === "grandwalker", "NEXUS_11は創界神ネクサス")
    assert(getCard(SABER_LEO).colors[0] === "red" && getCard(SABER_LEO).family?.includes("究極体") === true, "SABER_LEOは赤の究極体")
    assert(getCard(HIGH_BP).levels[0] !== undefined && getCard(VANILLA).cost === 1, "HIGH_BPとVANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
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

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CB12-019-2：相手の効果で離れたとき、「ゼロワン」を含む自分のスピリットにボイドからコア2個 ===")
{
    const s = game("rocking-1")
    const rk = put(s, "p1", ROCKING, 3)
    const zero = put(s, "p1", ZERO_ONE, 1)
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1 }, rk.instanceId)
    assert(!s.players.p1.field.spirits.includes(rk), "相手の効果で破壊された")
    assert(zero.cores === 3, "ゼロワンのスピリットにボイドからコア2個")
}
{
    const s = game("rocking-2")
    const rk = put(s, "p1", ROCKING, 3)
    const zero = put(s, "p1", ZERO_ONE, 1)
    const nx = putGw(s, "p1", NEXUS_11, 0)
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1 }, rk.instanceId)
    assert(zero.cores + nx.cores === 3, "ゼロワンのスピリットか創界神ネクサスの1つにだけコア2個（合計で2個）")
    assert(zero.cores === 3 && nx.cores === 0, "両方に置かれてはいない（同時にどちらかへ2個だけ）")
}
{
    const s = game("rocking-3")
    const rk = put(s, "p1", ROCKING, 3)
    const zero = put(s, "p1", ZERO_ONE, 1)
    resolveAction(s, "p1", rk, { type: "destroy", side: "own", count: 1 }, rk.instanceId)
    assert(!s.players.p1.field.spirits.includes(rk), "自分の効果で自分が破壊された")
    assert(zero.cores === 1, "自分の効果で離れたときはコアを置かない")
}
{
    const s = game("rocking-4")
    const rk = put(s, "p1", ROCKING, 3)
    const zero = put(s, "p1", ZERO_ONE, 1)
    rk.isRested = false
    const blocker = put(s, "p2", HIGH_BP, 1)
    s.phase = "attack"
    const r1 = handleAction(s, "p1", { type: "attack", instanceId: rk.instanceId })
    assert(r1 === null, `ロッキングホッパーのアタック（${String(r1)}）`)
    // アタックのフラッシュタイミングを、双方がパスして流してからブロックする
    let r2: unknown = "未実行"
    for (let i = 0; i < 6 && r2 !== null; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
        r2 = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    }
    assert(r2 === null, `BP10000でブロック（${String(r2)}）`)
    for (let i = 0; i < 8 && s.pendingChoice === null && !s.winner; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    assert(!s.players.p1.field.spirits.includes(rk), "BP比べでロッキングホッパーが破壊された")
    assert(zero.cores === 3, "相手によるBP比べの破壊でも発揮（Q14064）")
}

console.log("=== 2. CB11-019【神技】：そのターンの間、自分の数値指定のBP破壊の上限が+5000 ===")
{
    const s = game("nexus11-1")
    const nx = putGw(s, "p1", NEXUS_11, 5)
    const target = put(s, "p2", HIGH_BP, 1)
    resolveAction(s, "p1", nx, { type: "timedEffect", duration: "turn", side: "own", content: [{ type: "playerRule", rule: { type: "destroyBpThresholdBonusForPid", amount: 5000 } }] })
    resolveAction(s, "p1", nx, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!s.players.p2.field.spirits.includes(target), "上限+5000で、BP10000のスピリットをBP5000以下の破壊で破壊できる")
}
{
    const s = game("nexus11-2")
    const target = put(s, "p2", HIGH_BP, 1)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s.players.p2.field.spirits.includes(target), "上限が+5000されていなければ破壊できない")
}
{
    const s = game("nexus11-3")
    const nx = putGw(s, "p1", NEXUS_11, 5)
    const mine = put(s, "p1", HIGH_BP, 1)
    resolveAction(s, "p1", nx, { type: "timedEffect", duration: "turn", side: "own", content: [{ type: "playerRule", rule: { type: "destroyBpThresholdBonusForPid", amount: 5000 } }] })
    const foeSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foeSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s.players.p1.field.spirits.includes(mine), "相手の効果には乗らない（相手が破壊する側なら上限は上がらない）")
}

console.log("=== 3. CB11-019【神域】：自分のアタックステップに相手のスピリットを破壊したとき、究極体の赤/紫を回復 ===")
{
    const s = game("nexus11-4")
    const nx = putGw(s, "p1", NEXUS_11, 5)
    const leo = put(s, "p1", SABER_LEO, 1)
    leo.isRested = true
    const target = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    resolveAction(s, "p1", nx, { type: "destroy", count: 1 }, target.instanceId)
    if (s.pendingChoice !== null) answerOptional(s, true)
    assert(!s.players.p2.field.spirits.includes(target), "相手のスピリットを破壊")
    assert(!leo.isRested, "究極体の赤のスピリットが回復")
}
{
    const s = game("nexus11-5")
    const nx = putGw(s, "p1", NEXUS_11, 4)
    const leo = put(s, "p1", SABER_LEO, 1)
    leo.isRested = true
    const target = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    resolveAction(s, "p1", nx, { type: "destroy", count: 1 }, target.instanceId)
    if (s.pendingChoice !== null) answerOptional(s, true)
    assert(leo.isRested === true, "Lv1（コア4個）では起きない")
}
{
    const s = game("nexus11-6")
    const nx = putGw(s, "p1", NEXUS_11, 5)
    const leo = put(s, "p1", SABER_LEO, 1)
    leo.isRested = true
    const target = put(s, "p2", VANILLA, 1)
    s.phase = "main"
    s.turnPlayer = "p1"
    resolveAction(s, "p1", nx, { type: "destroy", count: 1 }, target.instanceId)
    if (s.pendingChoice !== null) answerOptional(s, true)
    assert(leo.isRested === true, "自分のアタックステップ以外では起きない")
}

console.log("=== 4. CB11-019【神技：3】：コア3個を払って1枚ドローし、上限+5000はそのターンだけ ===")
{
    const s = game("nexus11-7")
    const nx = putGw(s, "p1", NEXUS_11, 4)
    const target = put(s, "p2", HIGH_BP, 1)
    const deck = s.players.p1.deck.length
    const skill = () => handleAction(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB11-019-e3" })
    const err = skill()
    assert(err === null, `メインステップに起動できる（${String(err)}）`)
    assert(nx.cores === 1 && s.players.p1.deck.length === deck - 1, "コア3個をボイドに置いて1枚ドロー")
    nx.cores = 4
    assert(skill() !== null, "ターンに1回だけ")
    endTurn(s)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s.players.p2.field.spirits.includes(target), "ターンが終わると上限は元に戻る")
}

console.log("=== 5. CB12-019【バースト】：相手2体を重疲労させてから召喚する ===")
{
    const s = game("rocking-5")
    const e1 = put(s, "p2", VANILLA, 1)
    const e2 = put(s, "p2", HIGH_BP, 1)
    placeBurst(s, "p1", ROCKING)
    resolveAction(s, "p2", e1, { type: "lifeCrush", count: 1, dest: "reserve" })
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) answerOptional(s, true)
    assert(e1.heavyRested === true && e2.heavyRested === true, "相手の2体が重疲労")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ROCKING), "このカードを召喚")
}
console.log("すべてのチェックに合格しました 🎉（part2306）")

function answerOptional(s: GameState, accept: boolean): void {
    const pc = s.pendingChoice
    if (pc === null) return
    if (accept) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] } as never)
    else handleAction(s, pc.pid, { type: "resolveChoice" })
}
void endTurn
