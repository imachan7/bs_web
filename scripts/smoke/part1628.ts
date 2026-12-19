// smoke パート1628（#1620 moveSoulCore の置き先の種別 destKind）
//   効果文「スピリットに置く」ではネクサスが置き先候補に入らない（サーバー・shared 両方）。
//   「スピリットかネクサスに置く」（BSC22-025 要塞龍ギガ）は従来どおり両方に入る。
import { assert, createGame, createInstance, enableSoulCore, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { moveSoulCoreDestinationCandidates } from "../../server/src/logic/actions/soulCoreEffects"
import { canPayResolve } from "../../server/src/logic/actions/pay"
import { moveSoulCoreDestinationCandidatesShared } from "../../shared/rules/payResolve"

const ISLAND = "BS32-063" // No.32 アイランドルート（ネクサス。Lv2 でソウルコアをスピリットに置くことで相手のコア2個をリザーブへ）
const GIGA = "BSC22-025" // 要塞龍ギガ（赤・スピリット・コスト8。Lv2 でソウルコアをスピリットかネクサスに置ける）
const ONIMARU = "BS32-056" // 炎龍刀オニマル（ブレイヴ。トラッシュのソウルコアを赤1色のスピリットに置くことで回復）
const SKYSCRAPER = "BS12-063" // 旅団の摩天楼（ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ISLAND).name === "No.32 アイランドルート" && getCard(ISLAND).type === "nexus", "ISLANDはネクサス")
    assert(getCard(GIGA).name === "要塞龍ギガ" && getCard(GIGA).type === "spirit" && getCard(GIGA).cost === 8, "GIGA")
    assert(getCard(ONIMARU).name === "炎龍刀オニマル" && getCard(ONIMARU).type === "brave", "ONIMARUはブレイヴ")
    assert(getCard(SKYSCRAPER).name === "旅団の摩天楼" && getCard(SKYSCRAPER).type === "nexus", "SKYSCRAPERはネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
    }
    enableSoulCore(s)
    return s
}
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 2) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
// カードデータの効果エントリから moveSoulCore を含む action を取り出す（データの destKind ごと使う）
function effectAction(cardId: string, effectId: string) {
    const e = getCard(cardId).effects.find((x) => x.id === effectId)
    if (!e || !("action" in e)) throw new Error(`${effectId} が無い`)
    return e.action
}

console.log("=== 1. アイランドルート: 自分のスピリット0体・ネクサスのみでは発動できない（本報告の盤面） ===")
{
    const s = game("1628a")
    const island = putNexus(s, "p1", ISLAND, 3) // Lv2（3コア）
    putNexus(s, "p1", SKYSCRAPER, 2)
    const foe = putSpirit(s, "p2", VANILLA, 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: island.instanceId })
    const pay = effectAction(ISLAND, "BS32-063-e2")
    const cost = (pay as unknown as { cost: Extract<EffectAction, { type: "moveSoulCore" }> }).cost
    assert(moveSoulCoreDestinationCandidates(s, "p1", island, cost).length === 0, "サーバー候補にネクサスが入らない")
    assert(moveSoulCoreDestinationCandidatesShared(s, "p1", island, cost).length === 0, "shared候補にネクサスが入らない")
    assert(!canPayResolve(s, "p1", island, cost, undefined, "nexus"), "payのcost成立判定も不成立（発動できない）")
    resolveAction(s, "p1", island, pay as never)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === island.instanceId, "ソウルコアは動かない")
    assert(foe.cores === 3, "相手のコアも減らない")
}

console.log("=== 2. アイランドルート: 自分のスピリットがいれば候補はスピリットだけ、移動できる ===")
{
    const s = game("1628b")
    const island = putNexus(s, "p1", ISLAND, 3)
    putNexus(s, "p1", SKYSCRAPER, 2)
    const ally = putSpirit(s, "p1", VANILLA, 2)
    const foe = putSpirit(s, "p2", VANILLA, 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: island.instanceId })
    const pay = effectAction(ISLAND, "BS32-063-e2")
    const cost = (pay as unknown as { cost: Extract<EffectAction, { type: "moveSoulCore" }> }).cost
    const cands = moveSoulCoreDestinationCandidates(s, "p1", island, cost)
    assert(cands.length === 1 && cands[0]?.instanceId === ally.instanceId, "候補は自分のスピリットだけ（ネクサスは出ない）")
    assert(canPayResolve(s, "p1", island, cost, undefined, "nexus"), "payのcost成立判定は成立")
    resolveAction(s, "p1", island, pay as never)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ally.instanceId, "ソウルコアがスピリットへ移る")
    assert(foe.cores === 1, "相手スピリットのコア2個がリザーブへ")
}

console.log("=== 3. 要塞龍ギガ: 「スピリットかネクサス」は従来どおり両方に置ける ===")
{
    const s = game("1628c")
    const giga = putSpirit(s, "p1", GIGA, 3) // Lv2
    const nexus = putNexus(s, "p1", SKYSCRAPER, 2)
    const ally = putSpirit(s, "p1", VANILLA, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: giga.instanceId })
    const action = effectAction(GIGA, "BSC22-025-e2")
    const cands = moveSoulCoreDestinationCandidates(s, "p1", giga, action as never)
    assert(
        cands.some((c) => c.instanceId === ally.instanceId) && cands.some((c) => c.instanceId === nexus.instanceId),
        "候補にスピリットとネクサスの両方が入る",
    )
    assert(
        moveSoulCoreDestinationCandidatesShared(s, "p1", giga, action as never).some((c) => c.instanceId === nexus.instanceId),
        "shared候補にもネクサスが入る",
    )
    // 置き先がネクサスだけの盤面（ギガ自身がソウルコアの載り先）でも実際に移せる
    s.players.p1.field.spirits = [giga]
    resolveAction(s, "p1", giga, action as never)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === nexus.instanceId, "ネクサスへ移せる")
}

console.log("=== 4. 同型代表（BS32-056 kinds 省略だった形）: 赤1色のスピリットだけが候補 ===")
{
    const s = game("1628d")
    const ally = putSpirit(s, "p1", VANILLA, 2) // 赤1色
    putNexus(s, "p1", SKYSCRAPER, 2)
    moveSoulCore(s.players.p1, { zone: "trash" })
    const pay = effectAction(ONIMARU, "BS32-056-e2")
    const cost = (pay as unknown as { cost: Extract<EffectAction, { type: "moveSoulCore" }> }).cost
    const cands = moveSoulCoreDestinationCandidates(s, "p1", ally, cost)
    assert(cands.length === 1 && cands[0]?.instanceId === ally.instanceId, "候補は赤1色のスピリットだけ（ネクサスは出ない）")
}

console.log("すべてのチェックに合格しました 🎉（part1628）")
