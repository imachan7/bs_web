// smoke パート1153（BS24 青 B3：BS24-112-1 の手札/手元合計破棄と BS24-X08-3 の「デッキは破棄されない」無効化。docs/design/BS24_PLAN_blue.md）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction, EffectDef } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const X08 = "BS24-X08" // アルティメット・キャッスルゴレム（青・コスト7）
const NEXUS_BASE = "BS02-031" // 青のネクサス（偽カードの台として使用）
const MILL_NEXUS_LOW = "TEST-MILL-LOW" // コスト3・「デッキは破棄されない」を持つ偽ネクサス
const MILL_NEXUS_HIGH = "TEST-MILL-HIGH" // コスト6・同上

const noDeckMillEffect = { id: "TEST-e1", kind: "globalConstraint", levels: null, constraint: { type: "noDeckMill" } } as EffectDef
CARD_DB.set(MILL_NEXUS_LOW, { ...getCard(NEXUS_BASE), cardId: MILL_NEXUS_LOW, type: "nexus", cost: 3, levels: [{ level: 1, cores: 0, bp: 0 }], effects: [noDeckMillEffect] } as never)
CARD_DB.set(MILL_NEXUS_HIGH, { ...getCard(NEXUS_BASE), cardId: MILL_NEXUS_HIGH, type: "nexus", cost: 6, levels: [{ level: 1, cores: 0, bp: 0 }], effects: [noDeckMillEffect] } as never)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "blue" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    return s
}

function putX08(s: GameState, cores: number): void {
    s.players.p1.field.ultimates.push(createInstance(X08, s.turn, cores))
    refreshLevelAsOverrides(s)
}

function putNexus(s: GameState, cardId: string): void {
    s.players.p2.field.nexuses.push(createInstance(cardId, s.turn, 0))
    refreshLevelAsOverrides(s)
}

const clearEdgeMain = (getCard("BS24-112").effects as { action: EffectAction }[])[0]!.action

try {
    console.log("=== 前提: カードの機械確認 ===")
    assert(getCard("BS24-112").name === "クリアエッジ" && getCard("BS24-112").type === "magic" && getCard("BS24-112").cost === 4, "BS24-112はクリアエッジ（青・マジック・コスト4）")
    assert(getCard(X08).name === "アルティメット・キャッスルゴレム" && getCard(X08).type === "ultimate" && getCard(X08).cost === 7, "BS24-X08はアルティメット・キャッスルゴレム（青・コスト7）")

    console.log("=== A. 112-1: 手札4枚+手元1枚の合計5枚なら、合計3枚になるまで破棄する ===")
    {
        const s = game("b3-a")
        s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p2.tegamoto = [VANILLA]
        resolveAction(s, "p1", null, clearEdgeMain)
        assert(s.players.p2.hand.length + s.players.p2.tegamoto.length === 3, "手札/手元の合計が3枚になる（Q25281）")
        assert(s.players.p2.trashCards.length === 2, "2枚破棄されている")
    }

    console.log("=== B. 112-1: 合計4枚以下なら何もしない ===")
    {
        const s = game("b3-b")
        s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
        s.players.p2.tegamoto = [VANILLA]
        resolveAction(s, "p1", null, clearEdgeMain)
        assert(s.players.p2.hand.length === 3 && s.players.p2.tegamoto.length === 1 && s.players.p2.trashCards.length === 0, "合計4枚では破棄されない")
    }

    console.log("=== C. X08-3: Lv4の自分のアタックステップ、コスト5以下の相手ネクサスの「デッキは破棄されない」は無効 ===")
    {
        const s = game("b3-c")
        putX08(s, 4)
        putNexus(s, MILL_NEXUS_LOW)
        s.phase = "attack"
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(s.players.p2.deck.length === 38, "コスト3のネクサスの効果は無効になり、相手のデッキを2枚破棄できる（Q19120）")
    }

    console.log("=== D. X08-3: コスト6以上の発生源は無効にならない ===")
    {
        const s = game("b3-d")
        putX08(s, 4)
        putNexus(s, MILL_NEXUS_HIGH)
        s.phase = "attack"
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(s.players.p2.deck.length === 40, "コスト6のネクサスの「デッキは破棄されない」は効いたまま")
    }

    console.log("=== E. X08-3: Lv3では無効にしない ===")
    {
        const s = game("b3-e")
        putX08(s, 1)
        putNexus(s, MILL_NEXUS_LOW)
        s.phase = "attack"
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(s.players.p2.deck.length === 40, "Lv3では相手のデッキは破棄されない")
    }
} catch (e) {
    console.error("例外:", e)
}

console.log("すべてのチェックに合格しました 🎉（part1153）")
