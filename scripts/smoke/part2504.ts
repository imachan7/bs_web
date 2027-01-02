// smoke パート2504：「コアを置くことで、かわりに〜」（pay に else がある効果）は、払うかどうかを必ず選べる。
// 2027-01-02：BS55-070 反魂ノ黄泉路を使うと、創界神のコア5個が聞かれずにボイドへ送られていた
import { assert, createGame, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import { markPayConfirmed } from "../../server/src/logic/actions/pay"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002"
const YOMIJI = "BS55-070" // 反魂ノ黄泉路
const GRAN = "BS51-X01" // 天照龍神グラン・テラス
const gwOf = (name: string): string => ALL_CARDS.find((c) => c.name === name && c.nexusKind === "grandwalker")!.cardId
const IZA = gwOf("創界神イザナギ＆イザナミ")
const AMATERASU = gwOf("創界神アマテラス")
const yomi = (min: number, max: number): string =>
    ALL_CARDS.find((c) => c.type === "spirit" && /黄泉|神産/.test(c.name) && c.cost >= min && c.cost <= max && c.face !== "back")!.cardId
const LOW = yomi(0, 4)
const HIGH = yomi(5, 8)

function game(phase: "main" | "attack"): GameState {
    const s = createGame("g2504", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    s.interactiveTargets = true
    s.players.p1.hand = []
    s.players.p1.reserve = 15
    return s
}
// 最初の確認に pay のとおり答え、あとは1つ目を選んで進める。最初の確認の文を返す
function settle(s: GameState, pay: boolean): string {
    let asked = ""
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const isPay = c.confirm === true && c.prompt.includes("置きますか")
        if (isPay) asked = c.prompt
        const err = handleAction(s, c.pid, isPay && !pay ? { type: "resolveChoice" }
            : c.options?.length ? { type: "resolveChoice", option: c.options[0]! }
            : c.candidates.length > 0 ? { type: "resolveChoice", instanceId: c.candidates[0]! }
            : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        if (err !== null) throw new Error(`${c.prompt}: ${err}`)
    }
    assert(s.pendingChoice === null, "選択がすべて終わる")
    return asked
}

console.log("=== BS55-070 反魂ノ黄泉路：コア5個を置くかを選べる ===")
for (const [cores, pay, trash, summoned, left] of [ // left は、召喚したスピリットの【神託】で増える1個を含む
    [6, true, [HIGH], HIGH, 2],
    [6, false, [LOW, HIGH], LOW, 7],
    [4, false, [LOW, HIGH], LOW, 5], // コアが足りない：聞かずに、コスト4以下のほう
] as const) {
    const s = game("main")
    const gw = putOnField(s, "p1", IZA, cores)
    s.players.p1.hand = [YOMIJI]
    s.players.p1.trashCards = [...trash]
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `使える（${err}）`)
    const asked = settle(s, pay)
    const label = `コア${cores}個・${cores < 5 ? "足りない" : pay ? "置く" : "置かない"}`
    assert((asked !== "") === cores >= 5, `${label}：置くかを${cores >= 5 ? "聞かれる" : "聞かれない"}（${asked}）`)
    assert(gw.cores === left, `${label}：創界神のコアは${left}個（実際 ${gw.cores}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === summoned), `${label}：${getCard(summoned).name}（コスト${getCard(summoned).cost}）を召喚できる`)
    if (!pay) assert(!s.players.p1.field.spirits.some((x) => x.cardId === HIGH), `${label}：コスト5以上は召喚できない`)
}

console.log("=== BS51-X01 グラン・テラス：界放しなければ、破壊だけで回復しない ===")
for (const pay of [true, false]) {
    const s = game("attack")
    putOnField(s, "p1", AMATERASU, 2)
    const me = putOnField(s, "p1", GRAN, 3)
    putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    const deck = s.players.p2.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    const asked = settle(s, pay)
    assert(asked.includes("創界神アマテラスのコア1個") && asked.includes("置かないときは"), `何を置くのか、置かないとどうなるかが出る（${asked}）`)
    assert(me.isRested === !pay && s.players.p2.deck.length - deck === (pay ? 1 : 0), pay ? "界放する：デッキの下に戻し、回復する" : "界放しない：デッキの下に戻さず、回復もしない")
    assert(s.players.p2.field.spirits.length === 0, pay ? "戻した1体は場にいない" : "BP20000以下の1体を破壊する")
}

console.log("=== 全カード：払わないときの効果がある支払いは、使うと決めただけでは承諾済みにならない ===")
{
    let n = 0
    const bad: string[] = []
    const walk = (v: unknown, id: string): void => {
        if (v === null || typeof v !== "object") return
        const o = v as Record<string, unknown>
        if (o.type === "pay" && o.else !== undefined) {
            n++
            if (o.confirmed === true) bad.push(id)
        }
        for (const x of Object.values(o)) walk(x, id)
    }
    for (const c of ALL_CARDS) for (const e of c.effects) if ("action" in e && e.action) walk(markPayConfirmed(e.action as EffectAction), c.cardId)
    assert(n >= 10 && bad.length === 0, `${n}か所すべて、解決のときに聞く（${bad.join("・")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2504）")
