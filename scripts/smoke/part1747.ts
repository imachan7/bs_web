// smoke パート1747（数字の置き換え／加算の同型走査で確定したもの）
// - BS17-067／BS21-071「シンボルをNつにする」は置き換えで、追加シンボルがあってもNつ
// - SD01-003「覚醒／激突がいる間BP+1000」は両方いても+1000だけ
// - BS04-071／BS08-X34「このスピリットの粉砕+N」は他のスピリットの粉砕に乗らない
// - BS09-073「スピリットすべてはLv2BPを使用する」はLv3でもLv2BP
// - BS17-023「コスト3以下の自分のスピリットすべて」はアルティメットに効かない
// - BS02-033 magicBuffBonus は全体対象の緑マジックでも乗る
import { act, assert, createGame, createInstance, effectiveBp, getCard, giveTimed, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { resolveFunsai } from "../../server/src/logic/keywords/funsai"
import { battleBp } from "../../server/src/logic/stepTriggers"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.deck = Array.from({ length: 40 }, () => "BS01-002")
        p.trashCards = []
    }
    return s
}

function putSpirit(s: GameState, cardId: string, cores: number, pid: PlayerId = "p1") {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function putNexus(s: GameState, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players.p1.field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS17-067").name === "凍えるフィヨルド", "BS17-067は凍えるフィヨルド")
    assert(getCard("BS21-071").name === "四雲庵", "BS21-071は四雲庵")
    assert(getCard("SD01-003").name === "アンキラーザウルス", "SD01-003はアンキラーザウルス")
    assert(getCard("BS04-071").name === "スチーム・ゴレム", "BS04-071はスチーム・ゴレム")
    assert(getCard("BS09-073").name === "オンザエッジ", "BS09-073はオンザエッジ")
    assert(getCard("BS17-023").name === "ジェーンバード", "BS17-023はジェーンバード")
    assert(getCard("BS02-033").name === "騎獣スレイプホース", "BS02-033は騎獣スレイプホース")
}

console.log("=== 1. BS17-067：追加シンボルがあってもブレイヴ召喚時の白シンボルは2つ ===")
{
    const s = game("symbol-set-1")
    const nexus = putNexus(s, "BS17-067", 0)
    giveTimed(s, nexus, { type: "symbolAdd", color: "white", count: 1 })
    refreshLevelAsOverrides(s)
    const brave = getCard("BS16-058")
    assert(effectiveCost(s, "p1", brave) === 3, "白2つぶんだけ軽減されコスト3")
}

console.log("=== 2. BS21-071：追加シンボルがあってもコスト7以上召喚時の黄シンボルは3つ ===")
{
    const s = game("symbol-set-2")
    const nexus = putNexus(s, "BS21-071", 1)
    giveTimed(s, nexus, { type: "symbolAdd", color: "yellow", count: 1 })
    refreshLevelAsOverrides(s)
    const spirit8 = getCard("BS02-075")
    assert(spirit8.cost === 8, "BS02-075はコスト8")
    assert(effectiveCost(s, "p1", spirit8) === 5, "黄3つぶんだけ軽減されコスト5")
}

console.log("=== 3. SD01-003：覚醒と激突が両方いてもBP+1000だけ ===")
{
    const s = game("or-aura")
    const ankylo = putSpirit(s, "SD01-003", 1)
    putSpirit(s, "BS01-013", 1)
    putSpirit(s, "BS06-003", 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(effectiveBp(s, "p1", ankylo) === 3000, "BP+1000だけ（3000）")
}

console.log("=== 4. BS04-071：他のスピリットの粉砕に+が乗らない ===")
{
    const s = game("funsai-self")
    const self = putSpirit(s, "BS04-071", 4)
    const other = putSpirit(s, "BS03-076", 1)
    refreshLevelAsOverrides(s)
    resolveFunsai(s, "p1", other)
    assert(s.players.p2.trashCards.length === 1, "他のスピリットはLv1ぶんの1枚だけ破棄")
    resolveFunsai(s, "p1", self)
    assert(s.players.p2.trashCards.length === 1 + 3, "自身はLv2+1で3枚破棄")
}

console.log("=== 5. BS09-073：Lv3スピリットもバトルではLv2BP ===")
{
    const s = game("battle-bp-level")
    const lv3 = putSpirit(s, "SD01-003", 3)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", null, { type: "lendSelfThisTurn" }, undefined, undefined, "magic", undefined, undefined, "BS09-073")
    assert(battleBp(s, "p1", lv3) === 3000, "Lv3でもLv2BP3000で比べる")
}

console.log("=== 6. BS17-023：コスト3以下のアルティメットには効かない ===")
{
    const s = game("battle-bp-ultimate")
    putSpirit(s, "BS17-023", 1)
    const ult = putSpirit(s, "BS24-065", 1)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(battleBp(s, "p1", ult) === 4000, "アルティメットは本来のBP4000")
}

console.log("=== 7. BS02-033：全体対象の緑マジックでもさらに+2000 ===")
{
    const s = game("magic-buff-all")
    const sleipnir = putSpirit(s, "BS02-033", 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    resolveAction(
        s,
        "p1",
        null,
        { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", all: true, side: "own" },
        undefined,
        ["green"],
        "magic",
    )
    assert(effectiveBp(s, "p1", sleipnir) === 3000 + 3000 + 2000, "全体+3000にさらに+2000（計8000）")
}

console.log("すべてのチェックに合格しました（part1747）")
