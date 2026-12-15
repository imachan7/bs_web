// smoke パート1450（SD32 u04：F2 costMod mode:"set" の cardName 完全一致・F3 TargetFilter の minColors 軸）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { setCardLookup } from "../../shared/cardDb"
import { zoneCardCostAs } from "../../shared/cost"

setCardLookup(getCard)

const ICHIBAN = "SD32-002" // イチバンスピアー（白・コスト2・スピリット）
const ITEKAZE = "SD32-004" // 機巧武者イテカゼ（白・コスト6・スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤単色・コスト1・Lv1 BP1000）

function fixture(id: string, patch: Record<string, unknown>): void {
    const base = getCard(VANILLA)
    CARD_DB.set(id, { ...base, cardId: id, name: `場面用${id}`, effects: [], ...patch } as never)
}

fixture("TEST1450-GOD", {
    name: "天魔王ゴッド・ゼクス",
    cost: 10,
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    reduction: ["white", "red", "purple"],
    symbol: ["white"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
})
fixture("TEST1450-GOD-SUB", {
    name: "天魔王ゴッド・ゼクス -破ノ型-",
    cost: 10,
    colors: ["white"],
    reduction: ["white"],
    symbol: ["white"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ICHIBAN).name === "イチバンスピアー" && getCard(ICHIBAN).type === "spirit", "ICHIBANはSD32-002")
    assert(getCard(ITEKAZE).name === "機巧武者イテカゼ" && getCard(ITEKAZE).type === "spirit", "ITEKAZEはSD32-004")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).colors.length === 1 && getCard(VANILLA).colors[0] === "red", "VANILLAは赤単色")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "purple" })
    s.interactiveTargets = false
    enableSoulCore(s)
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

console.log("=== 1. F2 動く場面：cardName 完全一致で手札のコスト6化＋軽減（Q16773） ===")
{
    const s = game("f2-hit")
    put(s, "p1", ICHIBAN, 1)
    assert(zoneCardCostAs(s, "p1", getCard("TEST1450-GOD"), "hand") === 6, "手札の「天魔王ゴッド・ゼクス」はコスト6になる")
    assert(effectiveCost(s, "p1", getCard("TEST1450-GOD")) === 5, "コスト6からイチバンスピアーの1シンボル軽減で5になる")
}

console.log("=== 2. F2 動かない場面：部分一致だけの別名カードはコスト置換されない ===")
{
    const s = game("f2-miss")
    put(s, "p1", ICHIBAN, 1)
    assert(zoneCardCostAs(s, "p1", getCard("TEST1450-GOD-SUB"), "hand") === undefined, "部分一致だけの別名カードは置換されない")
    assert(effectiveCost(s, "p1", getCard("TEST1450-GOD-SUB")) === 9, "元コスト10から白軽減1で9のまま")
}

console.log("=== 3. F3 動く場面：minColors: 2 で colorAs 込み3色のイテカゼ自身が BP+3000（Q16779） ===")
{
    const s = game("f3-hit")
    const itekaze = put(s, "p1", ITEKAZE, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: itekaze.instanceId })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", itekaze) === 9000, "Lv2・ソウルコアありで3色のイテカゼ自身は6000+3000=9000")
}

console.log("=== 4. F3 動かない場面：単色スピリットは minColors: 2 を満たさず BP+3000 されない ===")
{
    const s = game("f3-miss")
    const itekaze = put(s, "p1", ITEKAZE, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: itekaze.instanceId })
    const mono = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", mono) === 1000, "赤単色のロクケラトプスはBP1000のまま上がらない")
}

CARD_DB.delete("TEST1450-GOD")
CARD_DB.delete("TEST1450-GOD-SUB")
console.log("すべてのチェックに合格しました 🎉（part1450）")
