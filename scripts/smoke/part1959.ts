// smoke パート1959（「〜1つにつき、相手のスピリット1体のコアN個」は1体だけから取る。Q24625・Q3893・Q24988・Q4932）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TIGER = "BS16-017" // 黄煙虎（霊獣1体につき、相手のスピリット1体のコア1個をリザーブへ）
assert(getCard(TIGER).name === "黄煙虎", "黄煙虎")

console.log("=== 霊獣2体：選んだ1体からコア2個を取り、もう1体からは取らない ===")
{
    const s = createGame("t1959", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 3
    const self = createInstance(TIGER, s.turn, 1)
    s.players.p1.field.spirits.push(self, createInstance(TIGER, s.turn, 1))
    const a = createInstance(VANILLA, s.turn, 3)
    const b = createInstance(VANILLA, s.turn, 3)
    s.players.p2.field.spirits.push(a, b)
    const reserve = s.players.p2.reserve
    const effect = getCard(TIGER).effects.find((e) => e.id === "BS16-017-e1") as { action: EffectAction }
    resolveAction(s, "p1", self, effect.action)
    assert(!!s.pendingChoice, "取るスピリットを選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: b.instanceId }) === null, "bを選ぶ")
    assert(!s.pendingChoice, "2体目は選ばない")
    assert(b.cores === 1 && a.cores === 3, "bからコア2個を取り、aはそのまま")
    assert(s.players.p2.reserve === reserve + 2, "相手のリザーブに2個")
}

console.log("=== 闇騎士ラモラック：コア1個の相手しかいなければ、手札は1枚しか破棄できない（Q3894） ===")
{
    const RAMORAK = "BS18-012"
    assert(getCard(RAMORAK).name === "闇騎士ラモラック", "闇騎士ラモラック")
    const s = createGame("t1959b", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    const self = createInstance(RAMORAK, s.turn, 1)
    s.players.p1.field.spirits.push(self)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.field.spirits.push(createInstance(VANILLA, s.turn, 1), createInstance(VANILLA, s.turn, 1))
    const effect = getCard(RAMORAK).effects.find((e) => e.id === "BS18-012-e1") as { action: EffectAction }
    resolveAction(s, "p1", self, effect.action)
    assert(s.players.p1.hand.length === 2, "破棄したのは1枚")
    assert(s.players.p2.field.spirits.length === 1, "消滅したのは1体だけ")
}

console.log("=== 同じ文のカードは全部「1体だけから」で書いてある ===")
{
    const text = /につき、?[^。、]*相手の[^。、]{1,24}1体のコア\d+個/
    const cards = loadAllCards().filter((c) => text.test(c.effect ?? ""))
    assert(cards.length >= 15, `同じ文のカードを見つけている（${cards.length}枚）`)
    for (const c of cards) {
        // リザーブからまとめて取る効果（BSC20-X02 の後半）は別の文
        // 数えない固定の除去（「相手のスピリットのコア1個を〜」。BS46-RV002 の2つ目の効果）も別の文
        const bad = c.effects.filter((e) => !("action" in e && e.action?.type === "removeCores" && e.action.countCounter === undefined) && /"type":"removeCores"(?:(?!"type":"removeCores"|"from":\["reserve"\]).)*"target":"spread"/.test(JSON.stringify(e)))
        assert(bad.length === 0, `${c.cardId} ${c.name}：複数体に分けない`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1959）")
