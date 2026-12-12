// smoke パート1333（BSC16-u04：F11 braveName・F12 attackStepEffectsDisabled（turn:"opponent"）。issue #1064）
import { act, assert, createGame, createInstance, effectiveBp, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { matchesTarget } from "../../shared/rules"
import { entryActive } from "../../shared/rules/effectStop"

const HOST = "BS01-002" // ロクケラトプス
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ）
const CATOREA = "BSC16-028" // 歌姫カトレア
const ALMA = "BS02-043" // アルマ・ジール（Lv2『相手のアタックステップ』白すべてBP+1000）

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

console.log("=== 前提: 023-2 のデータが braveName で書かれている ===")
{
    const e2 = getCard("BSC16-023").effects.find((e) => e.id === "BSC16-023-e2")
    assert(e2 !== undefined && e2.kind === "aura" && e2.aura.filter?.braveName === "きぐるみペンタン", "023-e2 は braveName:きぐるみペンタン")
}

console.log("=== F11 効く: 名前の合うブレイヴと合体中は当たる ===")
{
    const s = game("f11-match")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(BRAVE, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", host, { braveName: "剣鎧竜バスター・ドラゴン" }), "合体ブレイヴの名前が合えば当たる")
}

console.log("=== F11 効かない: 違う名前のブレイヴ・合体していないものは当たらない ===")
{
    const s = game("f11-no-match")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(BRAVE, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    const alone = put(s, "p1", HOST, 1)
    refreshLevelAsOverrides(s)
    assert(!matchesTarget(s, "p1", host, { braveName: "きぐるみペンタン" }), "別名のブレイヴと合体中は当たらない")
    assert(!matchesTarget(s, "p1", alone, { braveName: "剣鎧竜バスター・ドラゴン" }), "合体していないスピリットは当たらない")
}

console.log("=== F11 実場面: 023-2 の BP+3000 が合体中スピリットに乗る ===")
{
    // きぐるみペンタン（BSC16-031）未実装のため、既存ブレイヴに名前扱いを付けて合体させる
    const s = game("f11-aura")
    put(s, "p1", "BSC16-023", 2) // Lv2
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(BRAVE, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    brave.namesAsContinuous = ["きぐるみペンタン"]
    const mainBp = effectiveBp(s, "p1", host)
    s.phase = "attack"
    assert(effectiveBp(s, "p1", host) === mainBp + 3000, "アタックステップで合体中スピリットがBP+3000")
}

console.log("=== F12 効く: 指定した相手の『相手のアタックステップ』効果が発揮しない ===")
{
    const s = game("f12-stop")
    put(s, "p1", CATOREA, 2) // Lv2
    const alma = put(s, "p2", ALMA, 3) // Lv2 BP7000
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", alma) === 8000, "指定前は相手のアタックステップでBP+1000")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ（028-2 がステップ開始時に指定する）")
    assert((s.phase as string) === "attack", "アタックステップに入った")
    assert(effectiveBp(s, "p2", alma) === 7000, "指定後は『相手のアタックステップ』のBP+が止まる")
    assert(
        s.timedEffects.some((r) => r.content.some((c) => c.type === "suppressTrigger" && c.trigger === "onBlock")),
        "『このスピリットのブロック時』側の suppressTrigger も記録される",
    )
    assert(
        !entryActive(s, "p2", alma, { levels: [2], phaseTurn: { phase: "attack", turn: "opponent" } }, 2),
        "『相手のアタックステップ』のエントリは発揮されない",
    )
    s.turnPlayer = "p2" // 自分のアタックステップの時間帯にして見る（entryActive は有効時間帯も見る）
    assert(
        entryActive(s, "p2", alma, { levels: [2], phaseTurn: { phase: "attack", turn: "own" } }, 2),
        "『自分のアタックステップ』のエントリは止まらない",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1333）")
