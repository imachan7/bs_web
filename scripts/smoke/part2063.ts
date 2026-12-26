// smoke パート2063（オープンした中から1枚を動かしたあとの「〜したとき」は、実際に動かしたカードだけを見る）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const CALL = "BS24-098" // ジャッジメントコール
const JUDGE = "BS24-X01" // 断罪の滅龍ジャッジメント・ドラゴニス（滅龍）
const OTHER = "BS20-007" // スレイヴ・ガイアスラ（滅龍）
const REI = "P17-18" // レイ・オーバ
const SHINY = "BSC16-004" // 【シャイニーハーツ】のスピリット
const ANDA = "BSC25-003" // 丙の黒皇馬アンダルーシャ
const LIPI = "BSC25-010" // 丙の白皇馬リピッツナー（皇獣）
const BEAST = "SD06-003" // ワン・ケンゴー（皇獣）

function game(deck: string[]): GameState {
    const s = createGame("p2063", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = true
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p1.reserve = 10
    s.players.p1.deck = [...deck, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.field.spirits = [createInstance(VANILLA, 1, 1)]
    return s
}

// 効果の本体を解決し、立った選択に answer で答える（"skip" は選ばない）
function play(s: GameState, sourceId: string, effectId: string, answer: (prompt: string, kind: string) => string | "skip" | undefined) {
    const self = createInstance(sourceId, 1, 1)
    self.isRested = true
    const card = getCard(sourceId)
    if (card.type === "spirit") s.players.p1.field.spirits.push(self)
    const effect = card.effects.find((e) => e.id === effectId) as unknown as { action: EffectAction }
    resolveAction(s, "p1", card.type === "spirit" ? self : null, effect.action, { sourceCardId: sourceId } as never)
    for (let i = 0; i < 15 && s.pendingChoice !== null; i++) {
        const c = s.pendingChoice
        const a = c.orderPick !== undefined ? undefined : answer(c.prompt, c.kind)
        const err = a === "skip"
            ? handleAction(s, c.pid, { type: "resolveChoice" })
            : c.orderPick !== undefined
              ? handleAction(s, c.pid, { type: "resolveChoice", order: c.orderPick.keys })
              : c.kind === "card"
                ? handleAction(s, c.pid, { type: "resolveChoice", cardIndex: a !== undefined ? s.revealedCards!.cardIds.indexOf(a) : c.cardIndices![0]! })
                : c.kind === "option"
                  ? handleAction(s, c.pid, { type: "resolveChoice", option: c.options![0]! })
                  : handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        if (err !== null) throw new Error(`${c.prompt}：${err}`)
    }
    return self
}

console.log("=== 1. BS24-098：手札に加えたカードだけを見る ===")
{
    const s = game([JUDGE, OTHER])
    play(s, CALL, "BS24-098-e1", (_p, kind) => (kind === "card" ? OTHER : undefined))
    assert(s.players.p1.hand.includes(OTHER) && s.players.p2.field.spirits.length === 1, "ジャッジメントがめくれていても、別の滅龍を加えたら破壊しない")
    const s2 = game([JUDGE, OTHER])
    play(s2, CALL, "BS24-098-e1", (_p, kind) => (kind === "card" ? JUDGE : undefined))
    assert(s2.players.p1.hand.includes(JUDGE) && s2.players.p2.field.spirits.length === 0, "ジャッジメントを加えたら破壊する")
}

console.log("=== 2. P17-18：召喚したときだけ回復する ===")
{
    const s = game([SHINY])
    const rei = play(s, REI, "P17-18-e1", (_p, kind) => (kind === "card" ? "skip" : undefined))
    assert(rei.isRested && s.players.p1.field.spirits.length === 1, "カードを選ばなければ回復しない")
    const s2 = game([SHINY])
    let asked = false
    const rei2 = play(s2, REI, "P17-18-e1", (p, kind) => {
        if (kind === "option" && p.includes("コア")) {
            asked = true
            return "skip"
        }
        return kind === "card" ? SHINY : undefined
    })
    assert(asked && rei2.isRested && s2.players.p1.field.spirits.length === 1, `置くコアを選ぶところで召喚をやめたら回復しない（聞かれた：${asked}）`)
    const s3 = game([SHINY])
    const rei3 = play(s3, REI, "P17-18-e1", (_p, kind) => (kind === "card" ? SHINY : undefined))
    assert(!rei3.isRested && s3.players.p1.field.spirits.length === 2, "召喚したら回復する")
}

console.log("=== 3. BSC25-003：召喚するか、手札に加えるかのどちらか1枚 ===")
{
    const s = game([LIPI, BEAST])
    play(s, ANDA, "BSC25-003-e1", (p, kind) => (kind === "card" ? (p.includes("召喚") ? "skip" : BEAST) : undefined))
    assert(s.players.p1.hand.join() === BEAST && s.players.p1.field.spirits.length === 1, "召喚しなければ1枚を手札に加える")
    const s2 = game([LIPI, BEAST])
    play(s2, ANDA, "BSC25-003-e1", (p, kind) => (kind === "card" ? (p.includes("召喚") ? LIPI : BEAST) : undefined))
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.field.spirits.some((x) => x.cardId === LIPI), "召喚したら手札には加えない")
}

console.log("すべてのチェックに合格しました 🎉（part2063）")
