// smoke パート2326（CB10-XX01 仮面ライダーオーディン。設計: docs/design/REST_PARTS_gw20.md）
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import {
    assert,
    createGame,
    effectiveCost,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const ODIN = "CB10-XX01" // 仮面ライダーオーディン（6色・コスト13・仮面/戦騎）
const MASK_ONLY = "CB10-003" // 仮面ライダーカブト ライダーフォーム ［3］（系統：仮面のみ）
const MASK_SENKI = "CB10-005" // 仮面ライダー龍騎（系統：仮面・戦騎）
const ARMOR = "BS14-035" // ラクーンガード（Lv2【重装甲：白】）
const FLOOR = "BS47-027" // 天星12宮 樹星獣セフィロ・シープ（相手の効果でコア1個以下にならない）
const GW = "BS47-X07" // 創界神ホルス（創界神ネクサス）
const KAGEMUSHA = "BS32-031" // 機巧武者S23（【影武者】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ODIN).name === "仮面ライダーオーディン" && getCard(ODIN).colors.length === 6, "ODINは6色")
    assert(getCard(MASK_ONLY).family.includes("仮面") && !getCard(MASK_ONLY).family.includes("戦騎"), "MASK_ONLY確認")
    assert(getCard(MASK_SENKI).family.includes("仮面") && getCard(MASK_SENKI).family.includes("戦騎"), "MASK_SENKI確認")
    assert(getCard(ARMOR).name === "ラクーンガード", "ARMOR確認")
    assert(getCard(FLOOR).name === "天星12宮 樹星獣セフィロ・シープ", "FLOOR確認")
    assert(getCard(GW).name === "創界神ホルス", "GW確認")
    assert(getCard(KAGEMUSHA).name === "機巧武者S23", "KAGEMUSHA確認")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function total4Zones(s: GameState, pid: "p1" | "p2"): number {
    const p = s.players[pid]
    return (
        p.field.grandwalkers.reduce((a, g) => a + g.cores, 0) +
        p.field.spirits.reduce((a, sp) => a + sp.cores, 0) +
        p.field.ultimates.reduce((a, u) => a + u.cores, 0) +
        p.field.nexuses.reduce((a, n) => a + n.cores, 0) +
        p.reserve +
        p.trashCores
    )
}

const TIME_VENT_ACTION = getCard(ODIN).effects.find((e) => e.id === "CB10-XX01-e3")!

console.log("=== 1. e1：トラッシュの系統「仮面」かつ「戦騎」1枚につきコスト-1 ===")
{
    const s = game("e1-cost")
    s.players.p1.trashCards = [MASK_SENKI, MASK_SENKI, MASK_SENKI, MASK_ONLY, MASK_ONLY, VANILLA]
    const cost = effectiveCost(s, "p1", getCard(ODIN))
    assert(cost === 10, `仮面＆戦騎3枚でコスト13→10（実際: ${cost}）`)
}

console.log("=== 2. e2：アタック時、相手のスピリット1体をデッキの上に戻す ===")
{
    const s = game("e2-bounce")
    const odin = putOnField(s, "p1", ODIN, 1) // Lv1なのでe3は不発
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: odin.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリットが場から離れる")
    assert(s.players.p2.deck[0] === VANILLA, "デッキの一番上に戻っている")
}

console.log("=== 3. e3【タイムベント】：Q13966耐性・コア下限貫通／ソウルコア残存／消滅／ライフ非計上 ===")
{
    const s = game("e3-q13966")
    const odin = putOnField(s, "p1", ODIN, 2)
    s.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)

    // 相手盤面：重装甲：白（Lv2・4コア）＋コア3個以下にならない（4コア）＋創界神（2コア）＋リザーブ3（うちソウルコア1）＋トラッシュ2＝計15コア、ライフ5
    const armorSp = putOnField(s, "p2", ARMOR, 4)
    const floorSp = putOnField(s, "p2", FLOOR, 4)
    const gw = putOnField(s, "p2", GW, 2)
    s.players.p2.reserve = 3
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 2
    s.players.p2.life = 5

    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s, "p1", odin, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }

    assert(s.players.p1.excludedCards.length === 11, `仮面11枚が除外される（実際: ${s.players.p1.excludedCards.length}）`)
    assert(total4Zones(s, "p2") === 4, `相手の4領域合計コアが4個になる（実際: ${total4Zones(s, "p2")}）`)
    assert(s.players.p2.soulCore?.zone === "reserve" && s.players.p2.reserve >= 1, "ソウルコアはボイドに行かずリザーブに残る")
    assert(s.players.p2.life === 5, "ライフは数えず減らない")
    assert(gw.cores === 0, "創界神のコアもボイドへ置かれる")
    assert(armorSp.cores < 4, `重装甲：白を貫通してコアが減る（残: ${armorSp.cores}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === floorSp.instanceId), "コア3個以下にならないを貫通して0個になり消滅する")
}

console.log("=== 4. e3：合計4個以下／仮面10枚以下では発揮できず11枚も除外されない ===")
{
    // 4個以下（ライフ5は数えない）
    const s1 = game("e3-le4")
    const odin1 = putOnField(s1, "p1", ODIN, 2)
    s1.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)
    putOnField(s1, "p2", VANILLA, 1)
    s1.players.p2.reserve = 2
    s1.players.p2.trashCores = 1
    s1.players.p2.life = 5
    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s1, "p1", odin1, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }
    assert(s1.players.p1.excludedCards.length === 0, "合計4個以下では11枚除外されない")
    assert(total4Zones(s1, "p2") === 4, "コア数は変わらない")

    // 仮面10枚以下
    const s2 = game("e3-short10")
    const odin2 = putOnField(s2, "p1", ODIN, 2)
    s2.players.p1.trashCards = Array.from({ length: 10 }, () => MASK_ONLY)
    putOnField(s2, "p2", VANILLA, 5)
    s2.players.p2.reserve = 5
    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s2, "p1", odin2, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }
    assert(s2.players.p1.excludedCards.length === 0, "仮面10枚では除外されない")
    assert(total4Zones(s2, "p2") === 10, "コア数は変わらない")
}

console.log("=== 5. e3：Q13967【影武者】で対象変更→合計4個にできず全体が不発・11枚も除外されない ===")
{
    const s = game("e3-q13967", true)
    const odin = putOnField(s, "p1", ODIN, 2)
    s.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)

    // 相手盤面：ソウルコア付きスピリットA（5コア）＋スピリットB（2コア）＋リザーブ5、手札に【影武者】
    const spA = putOnField(s, "p2", VANILLA, 5)
    s.players.p2.soulCore = { zone: "instance", instanceId: spA.instanceId }
    spA.soulCoreOn = true
    putOnField(s, "p2", VANILLA, 2)
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 0
    s.players.p2.hand = [KAGEMUSHA]

    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s, "p1", odin, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }

    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "代価支払い前に相手へ【影武者】の確認が出る")
    assert(s.players.p1.excludedCards.length === 0, "【影武者】確認時点ではまだ11枚除外されていない")

    // 相手が【影武者】を選んで召喚する（手札の機巧武者S23）
    const kageOpt = s.pendingChoice!.options?.find((o) => o.includes("機巧武者S23"))
    assert(kageOpt !== undefined, `【影武者】選択肢がある（options: ${JSON.stringify(s.pendingChoice!.options)}）`)
    handleAction(s, "p2", { type: "resolveChoice", option: kageOpt! })

    // 召喚時の追加選択があれば自動で進める
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pid = s.pendingChoice.pid
        const moves = enumerateLegalMoves(s, pid)
        assert(moves.length > 0, "待機中の合法手が1つ以上ある")
        handleAction(s, pid, moves[0]!.action)
    }

    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KAGEMUSHA), "【影武者】で機巧武者S23が召喚された")
    assert(s.players.p1.excludedCards.length === 0, "Q13967：対象変更後に合計4個にできないため11枚も除外されない")
    assert(spA.cores === 5, "対象外のスピリットAのコアは減らない")
}

console.log("=== 6. e3：対話モード＆AI合法手で止まらず合計4個に収束する ===")
{
    const s = game("e3-ai-loop", true)
    const odin = putOnField(s, "p1", ODIN, 2)
    s.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)
    putOnField(s, "p2", VANILLA, 3)
    putOnField(s, "p2", GW, 2)
    s.players.p2.reserve = 3
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 2

    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s, "p1", odin, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }

    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "option", "相手が残すコアを選ぶ選択待ちに入る")
    let steps = 0
    while (s.pendingChoice && steps++ < 20) {
        const pid = s.pendingChoice.pid
        const moves = enumerateLegalMoves(s, pid)
        assert(moves.length > 0, `AI合法手が空でない（step ${steps}）`)
        handleAction(s, pid, moves[0]!.action)
    }
    assert(s.pendingChoice === null, "選択待ちが最後まで解消する")
    assert(s.players.p1.excludedCards.length === 11, "仮面11枚が除外された")
    assert(total4Zones(s, "p2") === 4, `相手の4領域合計コアが4個になる（実際: ${total4Zones(s, "p2")}）`)
    assert(s.players.p2.soulCore?.zone === "reserve", "ソウルコアが残っている")
}

console.log("=== 7. e3：創界神ネクサスから取られた数だけ BS47-013 が誘発し、全部減らし終えた後に解決する ===")
{
    const s = game("e3-gw-event")
    const odin = putOnField(s, "p1", ODIN, 6)
    s.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)
    assert(getCard("BS47-013").name === "ガスタートル" && getCard("BS44-X08").name === "創界神オシリス", "カード確認")
    const turtle = putOnField(s, "p2", "BS47-013", 4)
    const osiris = putOnField(s, "p2", "BS44-X08", 2)
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    const before = s.players.p1.trashCores
    if (TIME_VENT_ACTION.kind === "triggered") {
        resolveAction(s, "p1", odin, TIME_VENT_ACTION.action, undefined, getCard(ODIN).colors, "spirit", undefined, undefined, ODIN)
    }
    assert(turtle.cores === 4 && osiris.cores === 0, `ガスタートル4個を残し創界神から2個（${turtle.cores}, ${osiris.cores}）`)
    assert(s.players.p1.trashCores - before === 2, `2個ぶん誘発する（実際: ${s.players.p1.trashCores - before}）`)
}

console.log("=== 8. e3：実際のアタックの操作で発揮する ===")
{
    const s = game("e3-attack")
    const odin = putOnField(s, "p1", ODIN, 2)
    s.players.p1.trashCards = Array.from({ length: 11 }, () => MASK_ONLY)
    s.players.p2.reserve = 9
    s.players.p2.trashCores = 3
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: odin.instanceId }) === null, "アタックできる")
    assert(s.players.p1.excludedCards.length === 11, "仮面11枚が除外される")
    assert(total4Zones(s, "p2") === 4, `合計4個になる（実際: ${total4Zones(s, "p2")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2326）")
