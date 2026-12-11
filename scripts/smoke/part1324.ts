// smoke パート1324（#984：デッキの下に戻す効果が countCounter を読まず常に1体しか戻せなかった）
// returnToDeck が countCounter を解決していなかったため、BS30-X06 アルティメット・アヴリエル
// 「このアルティメットのシンボル1つにつき…デッキの下に戻す」が合体しても1体だけだった。
// 同じ形の BS24-047 翼獣ウィングベヒモス（ベヒモス1体につき）も合わせて確かめる。
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import type { EffectAction } from "../../server/src/type"

const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ、Lv1）
const BRAVE_BASE = "BS11-057" // バタホルン（黄のブレイヴ。色だけ変えた写しを作る）
const X06 = "BS30-X06" // アルティメット・アヴリエル（シンボルは極1つ、合体で増える）
const BEHEMOTH = "BS24-047" // 翼獣ウィングベヒモス

const braveOf = (id: string, color: "red" | "blue"): string => {
    CARD_DB.set(id, { ...getCard(BRAVE_BASE), cardId: id, colors: [color], symbol: [color], effects: [] })
    return id
}
const RED_BRAVE = braveOf("TEST-984-B-RED", "red")
const BLUE_BRAVE = braveOf("TEST-984-B-BLUE", "blue")
const BEHEMOTH2 = "TEST-984-BEHEMOTH2"
CARD_DB.set(BEHEMOTH2, { ...getCard(BASE), cardId: BEHEMOTH2, name: "テスト・ベヒモス", effects: [] })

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

// アヴリエルの Uトリガーヒット時の return（データからそのまま取る）
function avrielHitAction(): EffectAction {
    const e2 = getCard(X06).effects.find((e) => e.id === "BS30-X06-e2")
    if (!e2 || e2.kind !== "triggered" || e2.action.type !== "uTrigger") throw new Error("BS30-X06-e2 が見つからない")
    return e2.action.hit[0]!
}

console.log("=== 動く：アヴリエルがブレイヴ2つと合体（シンボル3つ）なら3体デッキの下に戻す ===")
{
    const s = game("984-avriel-3")
    const x06 = put(s, "p1", X06, 2) // Lv4
    attachBrave(s, "p1", x06, createInstance(RED_BRAVE, s.turn, 0))
    attachBrave(s, "p1", x06, createInstance(BLUE_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", x06, avrielHitAction())
    assert(s.players.p2.field.spirits.length === 0, `相手のスピリット3体すべて戻る（実際は残り${s.players.p2.field.spirits.length}体）`)
    assert(s.players.p2.deck.length === deckBefore + 3, `相手のデッキが3枚増える（実際は${s.players.p2.deck.length - deckBefore}枚増）`)
}

console.log("=== 動かない側：合体なし（シンボル1つ）なら1体だけ戻す ===")
{
    const s = game("984-avriel-1")
    const x06 = put(s, "p1", X06, 2) // Lv4
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    resolveAction(s, "p1", x06, avrielHitAction())
    assert(s.players.p2.field.spirits.length === 2, `相手のスピリットは2体残る（実際は残り${s.players.p2.field.spirits.length}体）`)
}

console.log("=== 動く：ウィングベヒモスはベヒモス2体なら2体デッキの下に戻す ===")
{
    const s = game("984-behemoth-2")
    const self = put(s, "p1", BEHEMOTH, 1)
    put(s, "p1", BEHEMOTH2, 1)
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    put(s, "p2", BASE, 1)
    const e1 = getCard(BEHEMOTH).effects.find((e) => e.id === "BS24-047-e1")
    if (!e1 || e1.kind !== "fieldEvent") throw new Error("BS24-047-e1 が見つからない")
    resolveAction(s, "p1", self, e1.action)
    assert(s.players.p2.field.spirits.length === 1, `相手のスピリットは1体残る（実際は残り${s.players.p2.field.spirits.length}体）`)
}

console.log("=== 動かない側：カウンタが0なら何も戻さない ===")
{
    const s = game("984-zero")
    const self = put(s, "p1", BASE, 1)
    put(s, "p2", BASE, 1)
    resolveAction(s, "p1", self, {
        type: "return",
        to: "deckBottom",
        count: 1,
        countCounter: { ownSpirits: { nameContains: "存在しない名前" } },
    })
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットは戻らない")
}

console.log("すべてのチェックに合格しました 🎉（part1324）")
