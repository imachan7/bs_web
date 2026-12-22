// smoke パート1314（BS30 u07：F13 combineLimit perColor・F14 costDelta amountCounter・028-1 付与誘発の selfDestroyedByOpponent）
// 新しく足した部品だけを確かめる（既存の部品だけの節は書かない。#938）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { canCombineBraveCount } from "../../shared/summon"
import { instBaseCost } from "../../shared/rules"

const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE_BASE = "BS11-057" // バタホルン（黄のブレイヴ。色だけ変えた写しを作る）
const X06 = "BS30-X06" // アルティメット・アヴリエル（X06-2 1色につき1つ）
const YONAGUNI = "BS30-032" // 紅蝶の魔女ヨナグニ（032-1 黄のスピリット1体につき相手のアルティメットすべてコスト-1）
const MAIEL = "BS30-049" // 剣舞の巫女マイエル（049-3 天霊1体につき自身コスト+1。Lv4･Lv5）
const ASIA = "BS30-028" // 歌う調査員アーシア（028-1 調査員すべてに『相手による破壊時』ドローを与える）
const INVESTIGATOR = "BS30-002" // 調査員オッザニア（系統：調査員）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
const braveOf = (id: string, colors: ("red" | "purple" | "green" | "white" | "yellow" | "blue")[]): string => {
    CARD_DB.set(id, { ...getCard(BRAVE_BASE), cardId: id, colors, symbol: [colors[0]!], effects: [] })
    return id
}
const RED_BRAVE = braveOf("TEST-U07-B-RED", ["red"])
const PURPLE_BRAVE = braveOf("TEST-U07-B-PURPLE", ["purple"])
const GREEN_BRAVE = braveOf("TEST-U07-B-GREEN", ["green"])
const WHITE_BRAVE = braveOf("TEST-U07-B-WHITE", ["white"])
const YELLOW_BRAVE = braveOf("TEST-U07-B-YELLOW", ["yellow"])
const BLUE_BRAVE = braveOf("TEST-U07-B-BLUE", ["blue"])
const BLUE_GREEN_BRAVE = braveOf("TEST-U07-B-BG", ["blue", "green"])

const YELLOW_SPIRIT = vanilla("TEST-U07-YSP", 3, { colors: ["yellow"], symbol: ["yellow"] })
const RED_SPIRIT = vanilla("TEST-U07-RSP", 3, { colors: ["red"], symbol: ["red"] })
const YELLOW_ULT = vanilla("TEST-U07-YULT", 7, {
    type: "ultimate", colors: ["yellow"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"],
})
const OPP_ULT = vanilla("TEST-U07-OULT", 7, {
    type: "ultimate", colors: ["red"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"],
})
const TENREI_SPIRIT = vanilla("TEST-U07-TENREI", 3, { colors: ["yellow"], symbol: ["yellow"], family: ["天霊"] })
const PLAIN_SPIRIT = vanilla("TEST-U07-PLAIN", 3, { colors: ["yellow"], symbol: ["yellow"], family: ["護将"] })

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F13 動く：X06 は赤・黄の上に紫・緑・白・青も合体できる（最大6つ） ===")
{
    const s = game("u07-f13-ok")
    const x06 = put(s, "p1", X06, 1) // Lv3
    attachBrave(s, "p1", x06, createInstance(RED_BRAVE, s.turn, 0))
    attachBrave(s, "p1", x06, createInstance(YELLOW_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    for (const b of [PURPLE_BRAVE, GREEN_BRAVE, WHITE_BRAVE, BLUE_BRAVE]) {
        assert(canCombineBraveCount(s, "p1", x06, b), `${getCard(b).colors[0]}のブレイヴも合体できる`)
    }
    attachBrave(s, "p1", x06, createInstance(PURPLE_BRAVE, s.turn, 0))
    attachBrave(s, "p1", x06, createInstance(GREEN_BRAVE, s.turn, 0))
    attachBrave(s, "p1", x06, createInstance(WHITE_BRAVE, s.turn, 0))
    attachBrave(s, "p1", x06, createInstance(BLUE_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(!canCombineBraveCount(s, "p1", x06, RED_BRAVE), "6つ合体したら7つ目は合体できない")
}

console.log("=== F13 動かない：同じ色の2つ目は合体できない。多色は両方の色を埋める（Q19415） ===")
{
    const s = game("u07-f13-same")
    const x06 = put(s, "p1", X06, 1)
    attachBrave(s, "p1", x06, createInstance(YELLOW_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(!canCombineBraveCount(s, "p1", x06, YELLOW_BRAVE), "黄と合体中に別の黄は合体できない")
    assert(canCombineBraveCount(s, "p1", x06, RED_BRAVE), "赤なら合体できる")

    const t = game("u07-f13-multi")
    const x06t = put(t, "p1", X06, 1)
    attachBrave(t, "p1", x06t, createInstance(BLUE_GREEN_BRAVE, t.turn, 0))
    refreshLevelAsOverrides(t)
    assert(!canCombineBraveCount(t, "p1", x06t, BLUE_BRAVE), "青・緑のブレイヴと合体中は青を合体できない（Q19415）")
    assert(!canCombineBraveCount(t, "p1", x06t, GREEN_BRAVE), "青・緑のブレイヴと合体中は緑を合体できない（Q19415）")
    assert(canCombineBraveCount(t, "p1", x06t, RED_BRAVE), "赤なら合体できる（Q19415）")
}

console.log("=== F14 動く：032-1 黄のスピリット2体で相手のアルティメットのコスト-2。増減に追従する ===")
{
    const s = game("u07-f14-032")
    put(s, "p1", YONAGUNI, 1) // 黄のスピリット（自身も数える）
    const yellow = put(s, "p1", YELLOW_SPIRIT, 1)
    put(s, "p1", RED_SPIRIT, 1) // 黄でないので数えない
    put(s, "p1", YELLOW_ULT, 1) // 黄のアルティメットは数えない
    const oppUlt = put(s, "p2", OPP_ULT, 1)
    const oppSpirit = put(s, "p2", RED_SPIRIT, 1)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(oppUlt) === 5, `相手のアルティメットはコスト7-2=5（実際 ${instBaseCost(oppUlt)}）`)
    assert(instBaseCost(oppSpirit) === 3, "相手のスピリットのコストは下がらない")
    // 黄のスピリットが減ると追従する
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== yellow.instanceId)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(oppUlt) === 6, `黄のスピリットが1体だけならコスト7-1=6（実際 ${instBaseCost(oppUlt)}）`)
}

console.log("=== F14 動く／動かない：049-3 Lv4 で天霊が自分だけならコスト6、3体なら8。Lv3 では働かない ===")
{
    const s = game("u07-f14-049")
    const maiel = put(s, "p1", MAIEL, 2) // Lv4
    refreshLevelAsOverrides(s)
    assert(instBaseCost(maiel) === 6, `天霊が自分1体だけならコスト5+1=6（実際 ${instBaseCost(maiel)}）`)
    put(s, "p1", TENREI_SPIRIT, 1)
    put(s, "p1", TENREI_SPIRIT, 1)
    put(s, "p1", PLAIN_SPIRIT, 1) // 天霊でないので数えない
    put(s, "p2", TENREI_SPIRIT, 1) // 相手の天霊は数えない
    refreshLevelAsOverrides(s)
    assert(instBaseCost(maiel) === 8, `天霊3体ならコスト5+3=8（実際 ${instBaseCost(maiel)}）`)

    const t = game("u07-f14-049-lv3")
    const maiel3 = put(t, "p1", MAIEL, 1) // Lv3
    put(t, "p1", TENREI_SPIRIT, 1)
    refreshLevelAsOverrides(t)
    assert(instBaseCost(maiel3) === 5, `Lv3 では+1されない（実際 ${instBaseCost(maiel3)}）`)
}

console.log("=== 028-1 動く：調査員が相手によって破壊されると1枚引く。自分の効果では引かない ===")
{
    const s = game("u07-028-opp")
    put(s, "p1", ASIA, 1)
    const inv = put(s, "p1", INVESTIGATOR, 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", inv.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === handBefore + 1, "相手の効果で破壊されて1枚引く")

    const t = game("u07-028-own")
    put(t, "p1", ASIA, 1)
    const inv2 = put(t, "p1", INVESTIGATOR, 1)
    const handBefore2 = t.players.p1.hand.length
    destroySpirit(t, "p1", inv2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(t.players.p1.hand.length === handBefore2, "自分の効果での破壊では引かない")
}

console.log("すべてのチェックに合格しました 🎉（part1314）")
