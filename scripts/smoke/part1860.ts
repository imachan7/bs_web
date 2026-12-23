// moveCards の alsoFrom（手札/トラッシュ）は、合計で N 枚までを両方から選べる（Q6375 と同じ形。BS38-036）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const MOUSE = "BS38-036"
const FAIRY = "BS01-083"
const HOST = "BS01-002"
assert(getCard(MOUSE).name === "丙の道化トラペイズマウス" && getCard(FAIRY).name === "ラビクリスタ" && getCard(FAIRY).family.includes("漂精"), "前提：カードの一致")
const effect = getCard(MOUSE).effects.find((e) => e.id === "BS38-036-e2")
if (effect?.kind !== "triggered") throw new Error("BS38-036-e2 は誘発")
const action = effect.action

function start(seed: string, hand: number, trash: number, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.players.p1.reserve = 10
    s.players.p1.hand = Array.from({ length: hand }, () => FAIRY)
    s.players.p1.trashCards = Array.from({ length: trash }, () => FAIRY)
    const host = createInstance(HOST, s.turn, 1)
    s.players.p1.field.spirits = [host]
    resolveAction(s, "p1", host, action)
    return s
}
const summoned = (s: GameState): number => s.players.p1.field.spirits.filter((x) => x.cardId === FAIRY).length
// 場所・カード・置くコアに答える。zones に並べた順で場所を選び、尽きたら選ばずに終える
function answer(s: GameState, zones: string[]): string[] {
    const asked: string[] = []
    for (let i = 0; s.pendingChoice && i < 20; i++) {
        const pc = s.pendingChoice
        const zone = pc.kind === "option" && pc.options?.some((o) => o.endsWith("から選ぶ")) === true
        if (zone) asked.push(pc.prompt)
        const pick = zone ? zones.shift() : undefined
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(zone ? (pick !== undefined ? { option: `${pick}から選ぶ` } : {}) : pc.kind === "card" ? { cardIndex: pc.cardIndices![0]! } : pc.options ? { option: pc.options[0]! } : {}),
        })
        assert(err === null, `答えが通る: ${String(err)}`)
    }
    return asked
}

console.log("=== 手札1枚・トラッシュ1枚から、合わせて2枚を召喚できる ===")
{
    const s = start("a1860", 1, 1)
    answer(s, ["手札"])
    assert(summoned(s) === 2, `手札とトラッシュから1枚ずつ: ${String(summoned(s))}`)
    assert(!s.players.p1.hand.includes(FAIRY) && !s.players.p1.trashCards.includes(FAIRY), "両方から出ている")
}
console.log("=== 1枚ごとに場所を選び直し、2枚で終わる ===")
{
    const s = start("b1860", 2, 2)
    const asked = answer(s, ["トラッシュ", "手札"])
    assert(asked.length === 2 && summoned(s) === 2, `場所を2回選んで2枚: ${String(asked.length)}回・${String(summoned(s))}枚`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "1枚ずつ減る")
}
console.log("=== 1枚召喚したあと、選ばずに終えられる ===")
{
    const s = start("c1860", 2, 2)
    answer(s, ["手札"])
    assert(summoned(s) === 1 && s.pendingChoice === null, `1枚で終わる: ${String(summoned(s))}`)
}
console.log("=== 自動（AI）でも両方から召喚する ===")
{
    const s = start("d1860", 1, 1, false)
    assert(summoned(s) === 2, `自動で2枚: ${String(summoned(s))}`)
}
console.log("すべてのチェックに合格しました 🎉（part1860）")
