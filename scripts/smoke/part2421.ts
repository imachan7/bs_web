// smoke パート2421（「青以外の〜」は青1色ではないもの。青を含む多色も入る。Q5349・Q8271・Q23089・2027-01-01 ユーザー確認）
import { assert, createGame, getCard, putOnField, resolveAction, runTurnStart, type GameState } from "./helpers"
import { coreGainAllowed } from "../../server/src/logic/coreGainCap"
import { handGainDenial } from "../../server/src/logic/handGate"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { handCardBanned } from "../../shared/rules/constraints"
import { summonExhausted } from "../../shared/rules/activation"
import { hasMagicColorBan } from "../../shared/rules/magicRestriction"
import { matchesTarget } from "../../shared/rules/targetFilter"
import { cantActByTimed } from "../../shared/rules"
import type { Color } from "../../server/src/type"

const base = getCard("BS01-002")
const made = (id: string, colors: Color[], extra: object = {}): string => {
    CARD_DB.set(id, { ...base, cardId: id, name: id, colors, effects: [], effect: "", ...extra } as never)
    return id
}
const SP = (colors: Color[]): string => made(`T2421-${colors.join("") || "none"}`, colors)
const MG = (colors: Color[]): string => made(`T2421M-${colors.join("")}`, colors, { type: "magic", levels: [] })

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "A", p2: "B" }, { p1: "blue", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}
const actionOf = (id: string, effectId: string) => {
    const e = getCard(id).effects.find((x) => x.id === effectId)
    if (e === undefined || !("action" in e)) throw new Error(effectId)
    return e.action
}

console.log("=== 1. BS15-082・BS47-RV005「黄以外は、アタック/ブロックできない」 ===")
for (const [card, effect] of [["BS15-082", "BS15-082-e2"], ["BS47-RV005", "BS47-RV005-e2"]] as const) {
    const s = game(`2421-${card}`)
    const mono = putOnField(s, "p2", SP(["yellow"]))
    const multi = putOnField(s, "p2", SP(["yellow", "red"]))
    const red = putOnField(s, "p2", SP(["red"]))
    resolveAction(s, "p1", null, actionOf(card, effect), undefined, ["yellow"], "magic", undefined, undefined, card)
    assert(!cantActByTimed(s, mono), `${card}: 黄1色はアタックできる`)
    assert(cantActByTimed(s, multi) && cantActByTimed(s, red), `${card}: 黄/赤と赤はアタックできない`)
}

console.log("=== 2. BS11-082「黄以外の手札のカードを使えない」 ===")
{
    const s = game("2421-bs11")
    resolveAction(s, "p1", null, actionOf("BS11-082", "BS11-082-e2"), undefined, ["yellow"], "magic", undefined, undefined, "BS11-082")
    assert(handCardBanned(s, "p2", MG(["yellow"])) === null, "BS11-082: 黄1色は使える")
    assert(handCardBanned(s, "p2", MG(["yellow", "blue"])) !== null, "BS11-082: 黄/青は使えない")
}

console.log("=== 3. BS35-065「青以外のマジックカードを使用できない」／BS35-026「緑以外のスピリットは疲労状態で召喚」 ===")
{
    const s = game("2421-bs35")
    const e = getCard("BS35-065").effects.find((x) => x.id === "BS35-065-e2")!
    made("T2421-ban", ["blue"], { effects: [{ ...e, levels: null, condition: undefined, phase: undefined, turn: undefined }] })
    putOnField(s, "p1", "T2421-ban")
    assert(!hasMagicColorBan(s, getCard(MG(["blue"])), "p2"), "BS35-065: 青1色は使える")
    assert(hasMagicColorBan(s, getCard(MG(["blue", "red"])), "p2"), "BS35-065: 青/赤は使えない")
    putOnField(s, "p1", "BS35-026", 2)
    const by = { actorPid: "p2" as const }
    assert(!summonExhausted(s, getCard(SP(["green"])), "p2", by), "BS35-026: 緑1色は回復状態で召喚")
    assert(summonExhausted(s, getCard(SP(["green", "white"])), "p2", by), "BS35-026: 緑/白は疲労状態で召喚")
}

console.log("=== 4. BS33-XX02「青以外の効果では増やせない」「青以外のスピリットすべてを破壊」 ===")
{
    const s = game("2421-xx02")
    putOnField(s, "p1", "BS33-XX02", getCard("BS33-XX02").levels[0]!.cores)
    refreshLevelAsOverrides(s)
    const gain = (srcColors: Color[]) => coreGainAllowed(s, { pid: "p1", from: "void", to: "reserve", count: 1, srcColors })
    assert(gain(["blue"]) === 1 && gain(["blue", "green"]) === 0, "BS33-XX02: ボイドからのコアは、青1色の効果だけで増やせる")
    const draw = (srcColors: Color[]) => handGainDenial(s, { pid: "p1", from: "deck", cause: "effect", srcColors, cardId: null } as never)
    assert(draw(["blue"]) === null && draw(["blue", "green"]) !== null, "BS33-XX02: ドローは、青1色の効果だけでできる")
    const f = { kinds: ["spirit", "ultimate"] as ("spirit" | "ultimate")[], notOnlyColor: "blue" as const }
    assert(JSON.stringify(actionOf("BS33-XX02", "BS33-XX02-e3")).includes('"notOnlyColor":"blue"'), "BS33-XX02-e3 は notOnlyColor で書いてある")
    assert(!matchesTarget(s, "p2", putOnField(s, "p2", SP(["blue"])), f) && matchesTarget(s, "p2", putOnField(s, "p2", SP(["blue", "red"])), f), "BS33-XX02: 青1色は残り、青/赤は破壊される")
}

console.log("=== 5. BS33-019「効果で紫以外を召喚するとき5コスト余分」 ===")
for (const [colors, ok] of [[["purple"], true], [["purple", "green"], false]] as [Color[], boolean][]) {
    const s = game(`2421-019-${colors.length}`)
    putOnField(s, "p2", "BS33-019", 2)
    const id = SP(colors)
    s.players.p1.hand = [id]
    s.players.p1.reserve = 1 // 維持コアだけ
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === id) === ok, `BS33-019: ${colors.join("/")} は余分のコスト${ok ? "なしで召喚できる" : "を払えず召喚できない"}`)
}

console.log("=== 6. BS36-054「青以外のカードのとき、そのバーストを破棄」／BS04-X13「赤のスピリット以外の」は今までどおり ===")
for (const [colors, kept] of [[["blue"], true], [["blue", "red"], false]] as [Color[], boolean][]) {
    const s = game(`2421-054-${colors.length}`)
    s.interactiveTargets = false
    s.players.p2.burst = SP(colors)
    s.players.p2.burstSet = true
    const self = putOnField(s, "p1", "BS36-054", 3)
    resolveAction(s, "p1", self, actionOf("BS36-054", "BS36-054-e2"))
    assert((s.players.p2.burst !== null) === kept, `BS36-054: ${colors.join("/")} のバーストは${kept ? "残る" : "破棄される"}`)
}
{
    const s = game("2421-x13")
    const multi = putOnField(s, "p2", SP(["red", "blue"]))
    assert(JSON.stringify(getCard("BS04-X13").effects).includes('"colorExclude":"red"') && !matchesTarget(s, "p2", multi, { colorExclude: "red" }), "BS04-X13: 赤/青は「赤のスピリット」なので破壊されない")
}
console.log("すべてのチェックに合格しました 🎉（part2421）")
