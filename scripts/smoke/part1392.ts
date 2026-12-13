// smoke パート1392（BS32 u03：canDirectAttack.targetMaxCores・onMilledFromDeck.by:"anyEffect"）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { zoneCardCostAs } from "../../shared/cost"

const SHUKAI = "BS32-013" // 式鬼神シュウカイ（紫・スピリット・コスト4）
const SHIENKO = "BS32-016" // 紫煙虎（紫・スピリット・コスト6）
const ETERNAL = "CP14-X01R" // 不滅龍エターナル・ドラゴニス（赤・スピリット・コスト7。by:"opponentEffect"）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHUKAI).name === "式鬼神シュウカイ" && getCard(SHUKAI).type === "spirit", "SHUKAIは式鬼神シュウカイ")
    assert(getCard(SHIENKO).name === "紫煙虎" && getCard(SHIENKO).type === "spirit", "SHIENKOは紫煙虎")
    assert(getCard(ETERNAL).name === "不滅龍エターナル・ドラゴニス" && getCard(ETERNAL).type === "spirit", "ETERNALは不滅龍エターナル・ドラゴニス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

console.log("=== 1. canDirectAttack.targetMaxCores：コア2個は指定でき、コア3個は指定できない ===")
{
    const s = game("case1")
    const me = put(s, "p1", SHUKAI, 1)
    const opp2 = put(s, "p2", VANILLA, 2)
    const opp3 = put(s, "p2", VANILLA, 3)
    handleAction(s, "p1", { type: "nextPhase" })

    const r3 = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: opp3.instanceId })
    assert(r3 !== null, "コア3個の相手スピリットは指定アタックできない")
    assert(r3?.includes("コア2個以下") === true, "コア2個以下の案内が出る")

    const r2 = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: opp2.instanceId })
    assert(r2 === null, "コア2個の相手スピリットは指定アタックできる")
    assert(s.battle?.blockerInstanceId === opp2.instanceId, "指定したコア2個の相手スピリットがブロッカーに確定する")
}

console.log("=== 2. onMilledFromDeck.by:\"anyEffect\"：自分の効果で破棄されたとき 016 は召喚でき、opponentEffect の既存カードは発揮しない ===")
{
    const s = game("case2")
    s.players.p1.deck = [SHIENKO, ETERNAL, ...Array.from({ length: 20 }, () => VANILLA)]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 2 })

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIENKO), "自分の効果で破棄された紫煙虎は召喚される")
    assert(!s.players.p1.trashCards.includes(SHIENKO), "召喚された紫煙虎はトラッシュに残らない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === ETERNAL), "by:opponentEffectのカードは自分の効果では召喚されない")
    assert(s.players.p1.trashCards.includes(ETERNAL), "発揮しなかったCP14-X01Rはトラッシュに残る")
}

console.log("=== 3. onMilledFromDeck.by:\"anyEffect\"：相手の効果で破棄されたときも 016 を召喚できる ===")
{
    const s = game("case3")
    s.players.p1.deck = [SHIENKO, ...Array.from({ length: 20 }, () => VANILLA)]
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 1 })

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIENKO), "相手の効果で破棄された紫煙虎も召喚される")
    assert(!s.players.p1.trashCards.includes(SHIENKO), "召喚された紫煙虎はトラッシュに残らない")
}

console.log("=== 4. 013 はトラッシュにある間だけコスト2として扱う ===")
{
    const s = game("case4")
    const card = getCard(SHUKAI)
    const trash = zoneCardCostAs(s, "p1", card, "trash") ?? card.cost
    const hand = zoneCardCostAs(s, "p1", card, "hand") ?? card.cost
    assert(trash === 2, "トラッシュではコスト2")
    assert(hand === 4, "手札ではコスト4のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1392）")
