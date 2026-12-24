// smoke パート1937（「自分の〇〇のスピリットが召喚されたとき」は、発生源自身の召喚では出ない。CONFIRMED_RULES 2026-12-03）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameAction } from "../../server/src/type"

const NAGA = "BS13-016" // 呪王ドラゴナーガ（系統「妖蛇」の自分のスピリットが召喚されたとき1枚ドロー。自身も妖蛇）
const HORNET = "BS16-022" // マー・バチョウ（『お互いのアタックステップ』で「このスピリットが」召喚されたとき。自身の召喚で出る）

console.log("=== 自分自身の召喚では「召喚されたとき」が出ない ===")
assert(getCard(NAGA).name === "呪王ドラゴナーガ" && getCard(NAGA).family.includes("妖蛇"), "カードの確認")
assert(getCard(HORNET).effects.some((e) => e.kind === "fieldEvent" && e.event === "ownSpiritSummoned" && e.eventTargetIsSelf === true), "「このスピリットが」のカードには印がある")
for (const already of [false, true]) {
    const s = createGame(`1937-${already}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    const p = s.players.p1
    p.reserve = 20
    p.field.spirits = already ? [createInstance(NAGA, 1, 1)] : []
    p.hand = [NAGA]
    refreshLevelAsOverrides(s)
    const deck = p.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    assert(p.deck.length === deck - (already ? 1 : 0), already ? "先に場にいた1体だけが1枚ドローする" : "自分自身の召喚ではドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1937）")
