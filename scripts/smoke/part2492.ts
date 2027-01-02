// smoke パート2492：「［2］」付きのカードは、ゲーム中は番号の無いカードと同じ名前として扱い、
// デッキには別のカードとして3枚ずつ入れられる（公式Q&A Q13270・Q13284・Q14531 ほか）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { ALL_CARDS, validateDeckCards } from "../../server/src/logic/GameState"
import { cardName } from "../../shared/i18n"
import type { GameState, PlayerId } from "./helpers"

const AGUMON = ALL_CARDS.find((c) => c.name === "アグモン" && c.deckName === undefined)!.cardId
const AGUMON2 = "SD45-001" // アグモン ［2］
const GABUMON = "CB02-011" // 自分のカード名：「アグモン」がいるとき、オープンするカードを3枚にする
const MASKED = "CB09-002" // 【キャストオフ】カード名：「仮面ライダーカブト ライダーフォーム」を召喚する
const RIDER3 = "CB10-003" // 仮面ライダーカブト ライダーフォーム ［3］
const VANILLA = "BS01-002" // ロクケラトプス

function mk(): GameState {
    const s = createGame("g2492", { p1: "A", p2: "B" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.phase = "main"
    s.turn = 3
    s.turnPlayer = "p1"
    s.interactiveTargets = true
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function drain(s: GameState, done: () => boolean = () => false): void {
    for (let i = 0; i < 30 && s.pendingChoice && !done(); i++) {
        const c = s.pendingChoice
        const err =
            c.kind === "option"
                ? handleAction(s, c.pid, { type: "resolveChoice", option: c.options![0]! })
                : c.candidates.length > 0
                  ? handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
                  : handleAction(s, c.pid, { type: "resolveChoice", cardIndex: 0 })
        if (err !== null) throw new Error(`選択を進められない: ${err}（${c.prompt}）`)
    }
    if (s.pendingChoice && !done()) throw new Error("選択が終わらない")
}

console.log("=== 名前：ゲーム中は元の名前・表示とデッキは印刷の名前 ===")
{
    assert(getCard(AGUMON2).name === "アグモン" && getCard(AGUMON2).deckName === "アグモン ［2］", "SD45-001 はゲーム中「アグモン」")
    assert(cardName(getCard(AGUMON2)) === "アグモン ［2］", "画面の表示は印刷の名前")
    assert(!ALL_CARDS.some((c) => /［\d+］$/.test(c.name)), "番号の付いた名前のまま残るカードは無い")
    assert(getCard("CB13-001").name === "ドラッツェ［袖付き］" && getCard("CB13-001").deckName === undefined, "数字でない［］は名前の一部")
}

console.log("=== デッキ：3枚＋3枚は入る・同じカードの4枚目は入らない ===")
{
    const rest = Object.fromEntries(ALL_CARDS.filter((c) => c.cardId.startsWith("BS01-0") && c.type === "spirit").slice(0, 14).map((c) => [c.cardId, 3]))
    assert(validateDeckCards({ ...rest, [AGUMON]: 3, [AGUMON2]: 3 }) === null, "アグモン3枚＋アグモン［2］3枚は入れられる")
    const over = validateDeckCards({ ...rest, [AGUMON2]: 4 })
    assert(over !== null && over.includes("アグモン ［2］"), "アグモン［2］4枚は入れられない（文は印刷の名前）")
}

console.log("=== CB02-011：カード名「アグモン」がいるときの枚数 ===")
for (const [ally, want] of [[AGUMON, 3], [AGUMON2, 3], [VANILLA, 2]] as const) {
    const s = mk()
    put(s, "p1", ally, 1)
    s.players.p1.hand = [GABUMON]
    s.players.p1.reserve = 10
    s.players.p1.deck = Array<string>(20).fill(VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, `${ally}：ガブモンを召喚`)
    drain(s)
    assert(s.players.p1.deck.length === 20 - want, `${getCard(ally).deckName ?? getCard(ally).name}がいるとき ${want}枚オープン（残り${s.players.p1.deck.length}）`)
}

console.log("=== CB09-002【キャストオフ】：［3］のライダーフォームを召喚できる ===")
{
    const s = mk()
    const masked = put(s, "p1", MASKED, getCard(MASKED).levels[1]!.cores)
    s.players.p1.hand = [RIDER3]
    s.players.p1.reserve = 5
    s.players.p1.deck = Array<string>(20).fill(VANILLA)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: masked.instanceId }) === null, "アタック")
    drain(s, () => s.players.p1.field.spirits.some((x) => x.cardId === RIDER3))
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RIDER3), "ライダーフォーム［3］が召喚された")
    // 手札に戻すカードは、召喚したカードの『召喚時』を使うか決めた後に場を離れる
    const declined = handleAction(s, "p1", { type: "resolveChoice" })
    if (declined !== null) throw new Error(`召喚時を断れない: ${declined}`)
    assert(s.players.p1.hand.includes(MASKED), "マスクドフォームは手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part2492）")
