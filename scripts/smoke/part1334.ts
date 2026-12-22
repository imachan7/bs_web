// smoke パート1334（BSC16-u05：F13 grantTeams の whileCombined。issue #1069）
import { assert, createGame, createInstance, destroySpirit, effectiveBp, fireStepTriggers, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeConstraints, matchesTarget, ownTeamAtLeast } from "../../shared/rules"

const HOST = "BS01-002" // ロクケラトプス（チームなし）
const PENTAN = "BSC16-031" // きぐるみペンタン

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => HOST)
    s.players.p2.deck = Array.from({ length: 40 }, () => HOST)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F13 効く: 合体中はホストが両チームを持つ ===")
{
    const s = game("f13-combined")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(PENTAN, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", host, { team: "シャイニーハーツ" }), "ホストはシャイニーハーツを持つ")
    assert(matchesTarget(s, "p1", host, { team: "アブソリューツ" }), "ホストはアブソリューツを持つ")
    assert(ownTeamAtLeast(s, "p1", { team: "シャイニーハーツ", count: 1 }), "チーム体数にも数える（シャイニーハーツ）")
    assert(ownTeamAtLeast(s, "p1", { team: "アブソリューツ", count: 1 }), "チーム体数にも数える（アブソリューツ）")
}

console.log("=== F13 効かない: スピリット状態・分離後は持たない ===")
{
    const s = game("f13-spirit-state")
    const alone = put(s, "p1", PENTAN, 1)
    assert(!matchesTarget(s, "p1", alone, { team: "シャイニーハーツ" }), "スピリット状態のきぐるみペンタンは与えない")
    assert(!ownTeamAtLeast(s, "p1", { team: "アブソリューツ", count: 1 }), "スピリット状態ではチーム体数に入らない")
}
{
    const s = game("f13-separated")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(PENTAN, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", host, { team: "シャイニーハーツ" }), "合体中は持つ（分離前）")
    // 分離：ブレイヴをスピリット状態へ戻す
    s.players.p1.field.combinedBraves = s.players.p1.field.combinedBraves.filter((b) => b.instanceId !== brave.instanceId)
    delete (brave as { braveCombined?: true }).braveCombined
    brave.cores = 1
    host.braveRefs = []
    s.players.p1.field.spirits.push(brave)
    refreshLevelAsOverrides(s)
    assert(!matchesTarget(s, "p1", host, { team: "シャイニーハーツ" }), "分離したらホストは持たない")
    assert(!matchesTarget(s, "p1", brave, { team: "アブソリューツ" }), "分離したブレイヴ自身も持たない")
}


console.log("=== BSC16-033-1 私服6種類で相手スピリットからブロックされない（coverage） ===")
{
    const SHIFUKU = ["BSC16-001", "BSC16-003", "BSC16-005", "BSC16-007", "BSC16-009", "BSC16-010"]
    const s = game("bsc16-033-six")
    s.phase = "attack"
    const nexus = createInstance("BSC16-033", s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    const spirits = SHIFUKU.map((id) => put(s, "p1", id, 1))
    refreshLevelAsOverrides(s)
    assert(activeConstraints(s, "p1", spirits[0]!).some((c) => c.type === "unblockableBy" && c.opponentOnly === true), "私服6種類ではブロックされない制約が付く")
}
{
    const SHIFUKU = ["BSC16-001", "BSC16-003", "BSC16-005", "BSC16-007", "BSC16-009"]
    const s = game("bsc16-033-five")
    s.phase = "attack"
    const nexus = createInstance("BSC16-033", s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    const spirits = SHIFUKU.map((id) => put(s, "p1", id, 1))
    refreshLevelAsOverrides(s)
    assert(!activeConstraints(s, "p1", spirits[0]!).some((c) => c.type === "unblockableBy"), "私服5種類では付かない")
}

console.log("=== BSC16-034-2 衣装10種類でスタートステップに勝利する（coverage） ===")
{
    const ISHOU = ["BSC16-002", "BSC16-004", "BSC16-006", "BSC16-008", "BSC16-011", "BSC16-013", "BSC16-015", "BSC18-001", "BSC18-002", "BSC18-003"]
    const s = game("bsc16-034-ten")
    const nexus = createInstance("BSC16-034", s.turn, 1)
    s.players.p1.field.nexuses.push(nexus)
    for (const id of ISHOU) put(s, "p1", id, 1)
    refreshLevelAsOverrides(s)
    s.phase = "start"
    fireStepTriggers(s, "start")
    assert(s.winner === "p1", "衣装10種類で勝利する")
}
{
    const ISHOU = ["BSC16-002", "BSC16-004", "BSC16-006", "BSC16-008", "BSC16-011", "BSC16-013", "BSC16-015", "BSC18-001", "BSC18-002"]
    const s = game("bsc16-034-nine")
    const nexus = createInstance("BSC16-034", s.turn, 1)
    s.players.p1.field.nexuses.push(nexus)
    for (const id of ISHOU) put(s, "p1", id, 1)
    refreshLevelAsOverrides(s)
    s.phase = "start"
    fireStepTriggers(s, "start")
    assert(s.pendingChoice === null && !s.winner, "衣装9種類では発動しない")
}


function run035(seed: string) {
    const s = game(seed)
    s.phase = "attack"
    const nexus = createInstance("BSC16-035", s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    const tired = put(s, "p1", "BSC16-001", 3)
    const target = put(s, "p1", HOST, 1)
    refreshLevelAsOverrides(s)
    s.interactiveTargets = true
    resolveAction(s, "p1", nexus, {
        type: "pay",
        cost: { type: "exhaust", side: "own", autoPickMaxBp: true, count: 1, filter: { family: ["私服", "衣装"] } },
        then: { type: "timedEffect", content: [{ type: "bp", amount: 1, amountCounter: { lastTargetBp: true } }], duration: "battle", side: "own", count: 1 },
    })
    for (let i = 0; i < 5 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: target.instanceId })
        else break
    }
    assert(s.pendingChoice === null, "選択が全部解消する")
    assert(tired.isRested === true, "私服のスピリットが疲労する")
    return { s, tired, target }
}

console.log("=== BSC16-035-1 疲労させたスピリットのBPぶん上がり、増減に追従する ===")
{
    const { s, tired, target } = run035("bsc16-035-bp")
    assert(effectiveBp(s, "p1", target) === 1000 + 3000, "疲労させたスピリットのBPぶん上がる")
    tired.tempBpBuff = 2000
    assert(effectiveBp(s, "p1", target) === 1000 + 5000, "疲労させたスピリットのBPの増減に追従する")
}

console.log("=== BSC16-035-1 疲労させたスピリットが場を離れたら、増えたBPは0になる ===")
{
    const { s, tired, target } = run035("bsc16-035-leave")
    tired.tempBpBuff = 2000
    assert(effectiveBp(s, "p1", target) === 1000 + 5000, "場を離れる前は疲労させたスピリットのBPぶん上がっている")
    destroySpirit(s, "p1", tired.instanceId, "destroy")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === tired.instanceId), "疲労させたスピリットが場を離れる")
    assert(effectiveBp(s, "p1", target) === 1000, "場を離れたら増えたBPは0になる")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", target) === 1000, "写しを作り直しても0のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1334）")
