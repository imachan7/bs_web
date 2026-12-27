// smoke パート1424（BS33 u12：F25 toTegamoto のオープン表示／F27 ネクサス自身の破壊時に手札へ戻る経路）
import {
    resolveAction,
    assert,
    createGame,
    createInstance,
    destroyNexus,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { vanishNexus } from "../../server/src/logic/removal"
import { soulCoreInReserve } from "../../server/src/logic/soulCore"

const LAGOON = "BS33-066" // No.15 ニューラグーン（白・ネクサス・コスト3）
const FUTSUNOMITAMA = "BS33-067" // 機巧戦艦フツノミタマ（白・ネクサス・コスト6）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const OTHER_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LAGOON).name === "No.15 ニューラグーン" && getCard(LAGOON).type === "nexus", "BS33-066はNo.15 ニューラグーン")
    assert(getCard(FUTSUNOMITAMA).name === "機巧戦艦フツノミタマ" && getCard(FUTSUNOMITAMA).type === "nexus", "BS33-067は機巧戦艦フツノミタマ")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット")
    assert(getCard(OTHER_NEXUS).name === "燃えさかる戦場" && getCard(OTHER_NEXUS).type === "nexus", "BS01-098はネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F25 動く場面: メインステップ開始時にアルティメットをオープンして手元に置き1ドロー ===")
{
    const s = game("f25-ok")
    putNexus(s, "p1", LAGOON, 0)
    s.players.p1.hand = [ULTIMATE]
    const beforeDeck = s.players.p1.deck.length
    const beforeEvents = s.events.length

    s.phase = "main"
    fireStepTriggers(s, "main")

    const revealEv = s.events.slice(beforeEvents).find((ev) => ev.type === "reveal")
    assert(revealEv !== undefined && revealEv.type === "reveal" && revealEv.pid === "p1" && revealEv.cardIds.includes(ULTIMATE), "アルティメットのオープン表示イベントが出る")
    assert(s.players.p1.tegamoto.includes(ULTIMATE), "アルティメットが手元に置かれる")
    assert(viewFor(s, { kind: "player", pid: "p2" }).players.p1.tegamoto.includes(ULTIMATE), "相手視点からも手元のカードが見える")
    assert(s.players.p1.deck.length === beforeDeck - 1 && s.players.p1.hand.length === 1, "1枚ドローしている")
}

console.log("=== 2. F25 動かない場面: 手札にアルティメットが無ければオープンもドローもしない ===")
{
    const s = game("f25-ng")
    putNexus(s, "p1", LAGOON, 0)
    s.players.p1.hand = [VANILLA]
    const beforeDeck = s.players.p1.deck.length
    const beforeEvents = s.events.length

    s.phase = "main"
    fireStepTriggers(s, "main")

    const revealEv = s.events.slice(beforeEvents).find((ev) => ev.type === "reveal")
    assert(revealEv === undefined, "オープン表示イベントは出ない")
    assert(s.players.p1.tegamoto.length === 0, "手元に置かれない")
    assert(s.players.p1.deck.length === beforeDeck, "ドローしない")
}

console.log("=== 3. F27 動く場面（ソウルコアあり）: Lv2で相手の効果により破壊されると手札に戻りソウルコアはリザーブへ ===")
{
    const s = game("f27-ok-soulcore")
    const nx = putNexus(s, "p1", FUTSUNOMITAMA, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: nx.instanceId }
    nx.soulCoreOn = true
    s.players.p1.hand = []
    const beforeReserve = s.players.p1.reserve

    destroyNexus(s, "p1", nx.instanceId, { sourcePid: "p2", sourceType: "magic" })

    assert(s.players.p1.field.nexuses.length === 0, "場から離れる")
    assert(s.players.p1.hand.includes(FUTSUNOMITAMA), "トラッシュへ行かず手札に戻る")
    assert(!s.players.p1.trashCards.includes(FUTSUNOMITAMA), "トラッシュには置かれない")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアはリザーブへ退避する")
    assert(s.players.p1.reserve === beforeReserve + 1, "乗っていたコアはリザーブへ戻る")
}

console.log("=== 4. F27 動く場面: Lv2で自分の効果により破壊されても手札に戻る ===")
{
    const s = game("f27-ok-own")
    const nx = putNexus(s, "p1", FUTSUNOMITAMA, 1)
    s.players.p1.hand = []

    destroyNexus(s, "p1", nx.instanceId, { sourcePid: "p1", sourceType: "magic" })

    assert(s.players.p1.hand.includes(FUTSUNOMITAMA), "自分の効果で破壊されても手札に戻る")
    assert(!s.players.p1.trashCards.includes(FUTSUNOMITAMA), "トラッシュには置かれない")
}

console.log("=== 5. F27 動かない場面①: Lv1で破壊されたときはトラッシュへ行く ===")
{
    const s = game("f27-ng-lv1")
    const nx = putNexus(s, "p1", FUTSUNOMITAMA, 0)
    s.players.p1.hand = []

    destroyNexus(s, "p1", nx.instanceId, { sourcePid: "p2", sourceType: "magic" })

    assert(!s.players.p1.hand.includes(FUTSUNOMITAMA), "Lv1では手札に戻らない")
    assert(s.players.p1.trashCards.includes(FUTSUNOMITAMA), "トラッシュへ行く")
}

console.log("=== 6. F27 動かない場面②: 別の自分のネクサスが破壊されても自身は手札に戻らない ===")
{
    const s = game("f27-ng-other")
    const nx = putNexus(s, "p1", FUTSUNOMITAMA, 1)
    const other = putNexus(s, "p1", OTHER_NEXUS, 0)
    s.players.p1.hand = []

    destroyNexus(s, "p1", other.instanceId, { sourcePid: "p2", sourceType: "magic" })

    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === nx.instanceId), "別のネクサスの破壊では場に残る")
    assert(!s.players.p1.hand.includes(FUTSUNOMITAMA), "自身は手札に戻らない")
    assert(s.players.p1.trashCards.includes(OTHER_NEXUS), "別のネクサスはトラッシュへ行く")
}

console.log("=== 7. F27 動かない場面③: Lv2でも消滅したときは手札に戻らない ===")
{
    const s = game("f27-ng-vanish")
    const nx = putNexus(s, "p1", FUTSUNOMITAMA, 1)
    s.players.p1.hand = []

    vanishNexus(s, "p1", nx.instanceId)

    assert(!s.players.p1.hand.includes(FUTSUNOMITAMA), "消滅では手札に戻らない")
    assert(s.players.p1.trashCards.includes(FUTSUNOMITAMA), "消滅時はトラッシュへ行く")
}

console.log("=== BS33-067 お互い、ボイドからライフにコアを増やせない（専用の場面。ほかの効果の総当たりでたまたま動くのに頼らない） ===")
for (const withNexus of [true, false]) {
    const s = createGame("bs33-067", { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    if (withNexus) s.players.p1.field.nexuses.push(createInstance("BS33-067", 1, 0))
    refreshLevelAsOverrides(s)
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].life = 3
        resolveAction(s, pid, null, { type: "placeCores", from: "void", to: "life", count: 1 })
        assert(s.players[pid].life === (withNexus ? 3 : 4), `BS33-067：${withNexus ? "いる間は増えない" : "いなければ増える"}（${pid} ライフ${s.players[pid].life}）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1424）")
