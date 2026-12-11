// smoke パート1352（#945：BS16-068 のシンボル固定がブレイヴ召喚でも読まれる）
// 効果文は「自分がスピリットカード/ブレイヴカードを召喚するとき、このネクサスのシンボルを
// 白のシンボル3つにする」。pick の無い刻印はスピリット召喚でしか読まれなかったため、
// summonedPick {cardType:["spirit","brave"]} を付けて直す。
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolCount } from "../../shared/rules"

const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const STAIRS = "BS16-068" // イ・ケダヤンの階段山脈（ネクサス・白シンボル1つ。Lv2『自分のメインステップ』）
const GRAVITY = "BS08-062" // 超時空重力炉（効果文はスピリットカードのみ。Lv2 で白3つ固定）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, ...extra })
    return id
}
// 軽減の確認用カード（コスト6・白の軽減シンボル3つ）
const WHITE_SPIRIT = vanilla("TEST-945-WSP", 6, {
    colors: ["white"], levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"], reduction: ["white", "white", "white"], effects: [],
})
const WHITE_BRAVE = vanilla("TEST-945-WBR", 6, {
    type: "brave", colors: ["white"], levels: [{ level: 1, cores: 0, bp: 2000 }],
    symbol: ["white"], reduction: ["white", "white", "white"], effects: [],
})
const WHITE_ULT = vanilla("TEST-945-WULT", 6, {
    type: "ultimate", colors: ["white"], levels: [{ level: 3, cores: 1, bp: 6000 }],
    symbol: ["ultimate"], reduction: ["white", "white", "white"], effects: [],
})
const WHITE_MAGIC = vanilla("TEST-945-WMAG", 6, {
    type: "magic", colors: ["white"], levels: [], symbol: [],
    reduction: ["white", "white", "white"], effects: [],
})

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function scene(seed: string, nexus: string): { s: GameState; inst: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    const inst = put(s, "p1", nexus, 1) // Lv2
    return { s, inst }
}

console.log("=== BS16-068 Lv2：スピリット／ブレイヴカードの召喚でシンボルが白3つに固定される ===")
{
    const { s, inst } = scene("945-stairs", STAIRS)
    assert(instanceSymbolCount(inst) === 1, "通常のシンボル数は白1つのまま")
    assert(effectiveCost(s, "p1", getCard(WHITE_SPIRIT)) === 3, `白のスピリットカードは白3つぶん軽減（実際 ${effectiveCost(s, "p1", getCard(WHITE_SPIRIT))}）`)
    assert(effectiveCost(s, "p1", getCard(WHITE_BRAVE)) === 3, `白のブレイヴカードも白3つぶん軽減（実際 ${effectiveCost(s, "p1", getCard(WHITE_BRAVE))}）`)
    assert(instanceSymbolCount(inst) === 1, "召喚の計算の外では白1つに戻る")
}

console.log("=== BS16-068 Lv2：アルティメット・マジック・メインステップ以外では固定しない ===")
{
    const { s } = scene("945-stairs-miss", STAIRS)
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 5, "白のアルティメットカードでは固定しない")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC)) === 5, "白のマジックの使用では固定しない")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(WHITE_BRAVE)) === 5, "自分のアタックステップでは固定しない")
    s.phase = "main"
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(WHITE_BRAVE)) === 5, "相手のターンでは固定しない")
}

console.log("=== BS16-068 Lv1：固定しない ===")
{
    const s = createGame("945-stairs-lv1", { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    put(s, "p1", STAIRS, 0) // Lv1
    assert(effectiveCost(s, "p1", getCard(WHITE_BRAVE)) === 5, "Lv1 ではブレイヴ召喚でも固定しない")
}

console.log("=== BS08-062（効果文はスピリットカードのみ）：ブレイヴ召喚では固定しないまま ===")
{
    const { s } = scene("945-gravity", GRAVITY)
    assert(effectiveCost(s, "p1", getCard(WHITE_SPIRIT)) === 3, "白のスピリットカードでは白3つに固定される（従来どおり）")
    assert(effectiveCost(s, "p1", getCard(WHITE_BRAVE)) === 5, "白のブレイヴカードでは固定されない（効果文どおり）")
}

console.log("すべてのチェックに合格しました 🎉（part1352）")
