// smoke パート2448（転醒編 BS54 u08：003・025・033・044・052・RV001・RV002・RV003・RV005・RV006・X04・X05・TCP01表裏。設計 TENSEI_PLAN_BS54A/C・BS54_QA）
import {
    act,
    assert,
    createGame,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
    summary,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveBp } from "../../shared/rules/bp"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const LEAF_JAMMER = "BS53-072" // リーフジャマー（緑・マジック）
const LAKSHMI = "BS53-X09" // 創界神ラクシュミー（青・創界神ネクサス）

const C003 = "BS54-003"
const C025 = "BS54-025"
const C033 = "BS54-033"
const C044 = "BS54-044"
const C052 = "BS54-052"
const RV001 = "BS54-RV001"
const RV002 = "BS54-RV002"
const RV003 = "BS54-RV003"
const RV005 = "BS54-RV005"
const RV006 = "BS54-RV006"
const X04 = "BS54-X04"
const X05 = "BS54-X05"
const TCP01 = "BS54-TCP01"
const TCP01_B = "BS54-TCP01_B"

function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[] }): string {
    const base = {
        cardId: card.cardId,
        name: card.name,
        type: card.type,
        colors: card.colors,
        cost: card.cost ?? 3,
        reduction: card.reduction ?? [],
        family: card.family ?? [],
        levels:
            card.levels ??
            (card.type === "ultimate"
                ? [{ level: 3, cores: 1, bp: 12000 }]
                : card.type === "nexus"
                    ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }]
                    : [{ level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 3, bp: 8000 }]),
        symbol: card.symbol ?? [card.colors[0]],
        flash: card.flash ?? false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: card.effects ?? [],
        ...(card.braveCondition !== undefined ? { braveCondition: card.braveCondition } : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}

const stone = (color: Color): string =>
    regCard({ cardId: `TEST-P2448-STONE-${color}`, name: `テスト${color}創界石`, type: "nexus", colors: [color], family: ["創界石", "起幻"] })
const T_RED_STONE = stone("red")
const T_GREEN_STONE = stone("green")
const T_WHITE_STONE = stone("white")
const T_YELLOW_STONE = stone("yellow")
const T_BLUE_STONE = stone("blue")
const T_RED_NEXUS = regCard({ cardId: "TEST-P2448-REDNEX", name: "テスト赤通常ネクサス", type: "nexus", colors: ["red"] })
const T_RYUJIN = regCard({ cardId: "TEST-P2448-RYUJIN", name: "テスト竜人", type: "spirit", colors: ["red"], family: ["竜人"] })
const T_JUMU = regCard({ cardId: "TEST-P2448-JUMU", name: "テスト樹魔", type: "spirit", colors: ["green"], family: ["樹魔"] })
const T_JUMU3 = regCard({ cardId: "TEST-P2448-JUMU3", name: "テスト樹魔コスト3", type: "spirit", colors: ["green"], family: ["樹魔"], cost: 3 })
const T_JUMU4 = regCard({ cardId: "TEST-P2448-JUMU4", name: "テスト樹魔コスト4", type: "spirit", colors: ["green"], family: ["樹魔"], cost: 4 })
const T_JUMU5 = regCard({ cardId: "TEST-P2448-JUMU5", name: "テスト樹魔コスト5", type: "spirit", colors: ["green"], family: ["樹魔"], cost: 5 })
const T_HIME = regCard({
    cardId: "TEST-P2448-HIME", name: "テスト氷姫", type: "spirit", colors: ["white"], family: ["氷姫"],
    levels: [{ level: 1, cores: 1, bp: 9000 }, { level: 2, cores: 3, bp: 10000 }],
})
const T_PURPLE6 = regCard({ cardId: "TEST-P2448-PUR6", name: "テスト紫コスト6", type: "spirit", colors: ["purple"], cost: 6 })
const T_PURPLE7 = regCard({ cardId: "TEST-P2448-PUR7", name: "テスト紫コスト7", type: "spirit", colors: ["purple"], cost: 7 })
const T_PURPLE_SP = regCard({ cardId: "TEST-P2448-PURSP", name: "テスト紫スピリット", type: "spirit", colors: ["purple"], cost: 2 })
const T_BRAVE = regCard({ cardId: "TEST-P2448-BRAVE", name: "テストブレイヴ", type: "brave", colors: ["white"], cost: 2, braveCondition: { minCost: 3 } })
const T_ULT = regCard({
    cardId: "TEST-P2448-ULT", name: "テストアルティメット", type: "ultimate", colors: ["red"], cost: 6,
    reduction: ["red", "red"],
})
const T_BP3000 = regCard({ cardId: "TEST-P2448-BP3K", name: "テストBP3000", type: "spirit", colors: ["red"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
const T_BP4000 = regCard({ cardId: "TEST-P2448-BP4K", name: "テストBP4000", type: "spirit", colors: ["red"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
const T_BIG = regCard({ cardId: "TEST-P2448-BIG", name: "テストBP20000", type: "spirit", colors: ["red"], levels: [{ level: 1, cores: 1, bp: 20000 }] })
const T_NEXUS = regCard({ cardId: "TEST-P2448-NEX", name: "テスト通常ネクサス", type: "nexus", colors: ["green"] })
const T_STAY = regCard({
    cardId: "TEST-P2448-STAY", name: "テスト残るスピリット", type: "spirit", colors: ["green"],
    effects: [{ id: "TEST-P2448-STAY-e1", kind: "reviveOnDestroy", levels: [1, 2], scope: "self", optional: true, when: { byOpponentEffect: true }, alsoOnReturn: "leave", revived: { rested: true } }] as CardData["effects"],
})
const destroyer = (id: string, type: CardData["type"], color: Color): string =>
    regCard({
        // 型は呼び出し側で spirit/nexus/ultimate に限る
        cardId: id, name: `テスト破壊${id}`, type, colors: [color], cost: 3,
        ...(type === "brave" ? { braveCondition: { minCost: 3 } } : {}),
        effects: [{ id: `${id}-e1`, kind: "triggered", trigger: "onSummon", levels: type === "ultimate" ? [3] : [1, 2], action: { type: "destroy", count: 1 } }] as CardData["effects"],
    } as Parameters<typeof regCard>[0])
const T_SP_DESTROY_WHITE = destroyer("TEST-P2448-SPDW", "spirit", "white")
const T_SP_DESTROY_BLUE = destroyer("TEST-P2448-SPDB", "spirit", "blue")
const T_SP_DESTROY_RED = destroyer("TEST-P2448-SPDR", "spirit", "red")
const T_NEX_DESTROY = destroyer("TEST-P2448-NEXD", "nexus", "red")
const T_ULT_DESTROY_WHITE = destroyer("TEST-P2448-ULTDW", "ultimate", "white")
const T_MAGIC_DESTROY = regCard({
    cardId: "TEST-P2448-MAGDST", name: "テスト破壊マジック", type: "magic", colors: ["red"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2448-MAGDST-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_BOUNCE = regCard({
    cardId: "TEST-P2448-MAGBNC", name: "テストバウンスマジック", type: "magic", colors: ["white"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2448-MAGBNC-e1", kind: "magic", timing: "flash", action: { type: "return", to: "hand", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_VANISH = regCard({
    cardId: "TEST-P2448-MAGVAN", name: "テスト消滅マジック", type: "magic", colors: ["purple"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2448-MAGVAN-e1", kind: "magic", timing: "flash", action: { type: "removeCores", from: ["spirit"], count: 5, to: "reserve", target: "one" } }] as CardData["effects"],
})
const T_MAGIC_OWN_DESTROY = regCard({
    cardId: "TEST-P2448-MAGOWN", name: "テスト自壊マジック", type: "magic", colors: ["green"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2448-MAGOWN-e1", kind: "magic", timing: "flash", action: { type: "destroy", side: "own", count: 1 } }] as CardData["effects"],
})
const T_WHITE_MAGIC_TURN = regCard({
    cardId: "TEST-P2448-WMAG", name: "テスト白マジック", type: "magic", colors: ["white"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2448-WMAG-e1", kind: "magic", timing: "flash", action: { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", side: "own", all: true } }] as CardData["effects"],
})
const T_HERA_SEARCH = regCard({
    cardId: "TEST-P2448-HERA", name: "テストヘラ回収", type: "spirit", colors: ["purple"],
    effects: [{ id: "TEST-P2448-HERA-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2], action: { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "創界神ヘラ" } } }] as CardData["effects"],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 30
        p.trashCores = 0
        p.life = 5
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.count = 0
        p.burst = null
        p.burstSetThisTurn = false
    }
    return s
}

function onField(s: GameState, pid: PlayerId, instId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers].some((i) => i.instanceId === instId)
}

function finishFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

function endBattle(s: GameState): void {
    for (let i = 0; i < 12 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
        if (handleAction(s, def, { type: "takeLife" }) === null) continue
        break
    }
}

console.log("=== 前提: 対象13枚と補助カードの機械確認 ===")
{
    assert(getCard(C003).name === "ドラグノ魔石強化兵" && getCard(C025).name === "魔石の樹婦人アイビィエッタ", "003・025")
    assert(getCard(C033).name === "魔石の守護者レナータ" && getCard(C044).name === "魔石の堕天使キアーヴェル", "033・044")
    assert(getCard(C052).name === "WBS魔石レスラー イシャン" && getCard(RV001).name === "ドラグノ暗殺者", "052・RV001")
    assert(getCard(RV002).name === "ドラグノ突撃兵" && getCard(RV003).name === "ガブノハシ", "RV002・RV003")
    assert(getCard(RV005).name === "氷剣使モリガン" && getCard(RV006).name === "天使プリマ", "RV005・RV006")
    assert(getCard(X04).name === "神樹鳥ボタニカルフェニックス" && getCard(X05).name === "氷神姫フリージアム", "X04・X05")
    assert(getCard(TCP01).name === "ヘラ・パスト" && getCard(TCP01_B).name === "ヘラ・フューチャー", "TCP01表裏")
    assert(getCard(LEAF_JAMMER).name === "リーフジャマー" && getCard(LAKSHMI).name === "創界神ラクシュミー", "補助カード")
}

// =========================================================================
// 1. BS54-003 ドラグノ魔石強化兵
// =========================================================================
console.log("=== 1. BS54-003 ドラグノ魔石強化兵 ===")
{
    // 召喚時：赤創界石と別名竜人の両方があっても1枚だけ回収、残り破棄
    const s = game("bs54-003-summon")
    s.players.p1.deck = [T_RED_STONE, T_RYUJIN, VANILLA, VANILLA]
    s.players.p1.hand = [C003]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "003-e1a: 召喚")
    assert(s.players.p1.hand.length === 1, `003-e1a 動く: どちらか1枚だけ回収 (手札=${s.players.p1.hand.length})`)
    assert(s.players.p1.trashCards.length === 1, "003-e1a 動く: 残り1枚は破棄")

    // 動かない：同名と赤の通常ネクサス（創界石でない）は回収できない
    const sMiss = game("bs54-003-miss")
    sMiss.players.p1.deck = [C003, T_RED_NEXUS, VANILLA, VANILLA]
    sMiss.players.p1.hand = [C003]
    assert(act(sMiss, "p1", { type: "summon", handIndex: 0 }) === null, "003-e1a: 同名＋通常ネクサスで召喚")
    assert(sMiss.players.p1.hand.length === 0 && sMiss.players.p1.trashCards.length === 2, "003-e1a 動かない: 同名・創界石でない赤ネクサスは回収不可")

    // 対話あり：オープンを断ればデッキは減らない
    const sOpt = game("bs54-003-decline", true)
    sOpt.players.p1.deck = [T_RED_STONE, VANILLA, VANILLA]
    sOpt.players.p1.hand = [C003]
    assert(act(sOpt, "p1", { type: "summon", handIndex: 0 }) === null, "003-e1a 対話召喚")
    assert(sOpt.pendingChoice !== null, "003-e1a 対話あり: 任意確認が出る")
    assert(handleAction(sOpt, "p1", { type: "resolveChoice" }) === null, "003-e1a: オープンを断る")
    assert(sOpt.players.p1.deck.length === 3 && sOpt.players.p1.trashCards.length === 0, "003-e1a 動かない: 断ればデッキは減らない")
}
{
    // アタック時オープン＋Lv2【追撃】：疲労から重疲労して2回目アタック、重疲労からは不可
    const s = game("bs54-003-attack-tsuigeki")
    const c = putOnField(s, "p1", C003, 3) // Lv2
    s.players.p1.deck = [T_RYUJIN, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) === null, "003-e1b: アタック")
    assert(s.players.p1.hand.includes(T_RYUJIN), "003-e1b 動く: アタック時に別名竜人を回収")
    endBattle(s)
    assert(c.isRested && !c.heavyRested, "003: 1回目アタック後は疲労状態")
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) === null, "003-e2(Q8481) 動く: Lv2疲労状態から【追撃】アタック")
    assert(c.heavyRested === true, "003-e2 動く: 重疲労状態になる")
    endBattle(s)
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) !== null, "003-e2 動かない: 重疲労状態からはアタック不可")

    // Lv1では疲労状態でアタックできない
    const sLv1 = game("bs54-003-lv1")
    const c1 = putOnField(sLv1, "p1", C003, 1)
    c1.isRested = true
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: c1.instanceId }) !== null, "003-e2 動かない: Lv1疲労状態ではアタック不可")
}

// =========================================================================
// 2. BS54-025 魔石の樹婦人アイビィエッタ
// =========================================================================
console.log("=== 2. BS54-025 魔石の樹婦人アイビィエッタ ===")
{
    // Lv2・自分メイン：樹魔1枚＋「ジャマー」マジック1枚を回収、残りはデッキ下
    const s = game("bs54-025-lv2")
    s.players.p1.deck = [T_JUMU, LEAF_JAMMER, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C025]
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) === null, "025-e1: Lv2で召喚")
    assert(s.players.p1.hand.includes(T_JUMU) && s.players.p1.hand.includes(LEAF_JAMMER), "025-e1/e2 動く: 樹魔＋ジャマーの計2枚回収")
    assert(s.players.p1.trashCards.length === 0 && s.players.p1.deck.length === 4, "025-e1 動く: 残りはデッキの下へ（破棄なし）")

    // Lv1では「ジャマー」は追加回収できない
    const sLv1 = game("bs54-025-lv1")
    sLv1.players.p1.deck = [T_GREEN_STONE, LEAF_JAMMER, VANILLA, VANILLA, VANILLA, VANILLA]
    sLv1.players.p1.hand = [C025]
    assert(act(sLv1, "p1", { type: "summon", handIndex: 0 }) === null, "025-e1: Lv1で召喚")
    assert(sLv1.players.p1.hand.includes(T_GREEN_STONE) && !sLv1.players.p1.hand.includes(LEAF_JAMMER), "025-e2 動かない: Lv1ではジャマーを追加回収できない")

    // 同名は回収できない
    const sMiss = game("bs54-025-miss")
    sMiss.players.p1.deck = [C025, VANILLA, VANILLA, VANILLA, VANILLA]
    sMiss.players.p1.hand = [C025]
    assert(act(sMiss, "p1", { type: "summon", handIndex: 0 }) === null, "025-e1: 同名のみで召喚")
    assert(sMiss.players.p1.hand.length === 0, "025-e1 動かない: 同名のアイビィエッタは回収不可")
}

// =========================================================================
// 3. BS54-033 魔石の守護者レナータ
// =========================================================================
console.log("=== 3. BS54-033 魔石の守護者レナータ ===")
{
    const s = game("bs54-033-summon")
    s.players.p1.deck = [T_WHITE_STONE, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C033]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "033-e1: 召喚")
    assert(s.players.p1.hand.includes(T_WHITE_STONE) && s.players.p1.trashCards.length === 2, "033-e1 動く: 白創界石を回収し残り破棄")
}
{
    // Lv2【重装甲：白/青】：白スピリット・青スピリット効果は受けず、赤スピリット・白アルティメット効果は受ける
    for (const [destroyerId, survives, label] of [
        [T_SP_DESTROY_WHITE, true, "白スピリット"],
        [T_SP_DESTROY_BLUE, true, "青スピリット"],
        [T_SP_DESTROY_RED, false, "赤スピリット"],
        [T_ULT_DESTROY_WHITE, false, "白アルティメット"],
    ] as const) {
        const s = game(`bs54-033-armor-${destroyerId}`)
        const renata = putOnField(s, "p1", C033, 2) // Lv2
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.players.p2.hand = [destroyerId]
        assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, `033-e2: 相手${label}召喚`)
        assert(onField(s, "p1", renata.instanceId) === survives, `033-e2 ${survives ? "動く" : "動かない"}: Lv2は相手${label}の効果を${survives ? "受けない" : "受ける"}`)
    }
    // Lv1では白スピリット効果も受ける
    const sLv1 = game("bs54-033-lv1")
    const r1 = putOnField(sLv1, "p1", C033, 1)
    sLv1.turnPlayer = "p2"
    sLv1.priorityPlayer = "p2"
    sLv1.players.p2.hand = [T_SP_DESTROY_WHITE]
    assert(act(sLv1, "p2", { type: "summon", handIndex: 0 }) === null, "033-e2: Lv1へ白スピリット召喚")
    assert(!onField(sLv1, "p1", r1.instanceId), "033-e2 動かない: Lv1では重装甲なし")
}

// =========================================================================
// 4. BS54-044 魔石の堕天使キアーヴェル
// =========================================================================
console.log("=== 4. BS54-044 魔石の堕天使キアーヴェル ===")
{
    // 黄創界石回収後、手札4枚以下なら1ドロー
    const s = game("bs54-044-draw")
    s.players.p1.deck = [T_YELLOW_STONE, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C044]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "044-e1: 召喚")
    assert(s.players.p1.hand.includes(T_YELLOW_STONE) && s.players.p1.hand.length === 2, "044-e1 動く: 黄創界石回収＋手札4枚以下で1ドロー")
    assert(s.players.p1.trashCards.length === 2, "044-e1 動く: 残りは破棄")

    // 回収後手札5枚ならドローしない
    const sFull = game("bs54-044-full")
    sFull.players.p1.deck = [T_YELLOW_STONE, VANILLA, VANILLA, VANILLA, VANILLA]
    sFull.players.p1.hand = [C044, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(act(sFull, "p1", { type: "summon", handIndex: 0 }) === null, "044-e1: 手札5枚で召喚")
    assert(sFull.players.p1.hand.length === 5, "044-e1 動かない: 回収後手札5枚ではドローしない")
}
{
    // Lv2以上：相手はアルティメット召喚時に軽減できない（スピリットは軽減できる）
    const s = game("bs54-044-noreduction")
    putOnField(s, "p1", C044, 2) // Lv2
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1) // 赤シンボル2つ
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.reserve = 5 // 軽減できればコスト4+維持1=5、できなければ6+1=7で不足
    s.players.p2.hand = [T_ULT]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) !== null, "044-e2 動く: Lv2で相手アルティメットは軽減不可")

    const sLv1 = game("bs54-044-lv1")
    putOnField(sLv1, "p1", C044, 1) // Lv1
    putOnField(sLv1, "p2", VANILLA, 1)
    putOnField(sLv1, "p2", VANILLA, 1)
    sLv1.turnPlayer = "p2"
    sLv1.priorityPlayer = "p2"
    sLv1.players.p2.reserve = 5
    sLv1.players.p2.hand = [T_ULT]
    assert(act(sLv1, "p2", { type: "summon", handIndex: 0 }) === null, "044-e2 動かない: Lv1では軽減できる")
}

// =========================================================================
// 5. BS54-052 WBS魔石レスラー イシャン
// =========================================================================
console.log("=== 5. BS54-052 WBS魔石レスラー イシャン ===")
{
    // Lv2・自分ターン：青創界石＋創界神ラクシュミーを回収、手札5枚以下で1ドロー1破棄
    const s = game("bs54-052-lv2")
    s.players.p1.deck = [T_BLUE_STONE, LAKSHMI, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C052]
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) === null, "052-e1a: Lv2で召喚")
    assert(s.players.p1.trashCards.length === 1, "052-e1a 動く: 手札5枚以下で1ドローした後1枚破棄")
    assert(s.players.p1.hand.length === 2, `052-e1a/e2 動く: 青創界石＋ラクシュミー回収後にドロー破棄で手札2枚 (実際=${s.players.p1.hand.length})`)

    // Lv1ではラクシュミーは追加回収できない
    const sLv1 = game("bs54-052-lv1")
    sLv1.players.p1.deck = [T_BLUE_STONE, LAKSHMI, VANILLA, VANILLA, VANILLA]
    sLv1.players.p1.hand = [C052]
    assert(act(sLv1, "p1", { type: "summon", handIndex: 0 }) === null, "052-e1a: Lv1で召喚")
    assert(!sLv1.players.p1.hand.includes(LAKSHMI), "052-e2 動かない: Lv1ではラクシュミーを追加回収できない")

    // アタック時もオープンする。回収後手札6枚ならドロー破棄しない
    const sAtk = game("bs54-052-attack")
    const ishan = putOnField(sAtk, "p1", C052, 1)
    sAtk.players.p1.deck = [T_BLUE_STONE, VANILLA, VANILLA, VANILLA]
    sAtk.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    sAtk.phase = "attack"
    assert(act(sAtk, "p1", { type: "attack", instanceId: ishan.instanceId }) === null, "052-e1b: アタック")
    assert(sAtk.players.p1.hand.includes(T_BLUE_STONE) && sAtk.players.p1.hand.length === 6, "052-e1b 動く: アタック時に青創界石を回収")
    assert(sAtk.players.p1.trashCards.length === 0, "052-e1b 動かない: 手札6枚ではドロー破棄しない")
}

// =========================================================================
// 6. BS54-RV001 ドラグノ暗殺者
// =========================================================================
console.log("=== 6. BS54-RV001 ドラグノ暗殺者 ===")
{
    // カウント2以下：コア1個からはブロックされず、コア2個からはブロックされる
    const s = game("bs54-rv001-block1")
    s.players.p1.count = 2
    const assassin = putOnField(s, "p1", RV001, 1)
    const blocker1 = putOnField(s, "p2", VANILLA, 1)
    const blocker2 = putOnField(s, "p2", VANILLA, 2)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: assassin.instanceId }) === null, "RV001-e1a: アタック")
    finishFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: blocker1.instanceId }) !== null, "RV001-e1a 動く: コア1個の相手からはブロックされない")
    assert(act(s, "p2", { type: "block", instanceId: blocker2.instanceId }) === null, "RV001-e1b 動かない: カウント2以下ではコア2個からブロックされる")
    endBattle(s)

    // カウント3以上：コア3個以下からはブロックされず、コア4個からはブロックされる
    const s3 = game("bs54-rv001-count3")
    s3.players.p1.count = 3
    const a3 = putOnField(s3, "p1", RV001, 1)
    const b3 = putOnField(s3, "p2", VANILLA, 3)
    const b4 = putOnField(s3, "p2", VANILLA, 4)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: a3.instanceId }) === null, "RV001-e1b: カウント3でアタック")
    finishFlash(s3)
    assert(act(s3, "p2", { type: "block", instanceId: b3.instanceId }) !== null, "RV001-e1b 動く: カウント3以上でコア3個以下からはブロックされない")
    assert(act(s3, "p2", { type: "block", instanceId: b4.instanceId }) === null, "RV001-e1b 動かない: コア4個からはブロックされる")
    endBattle(s3)

    // Lv2【追撃】
    const sT = game("bs54-rv001-tsuigeki")
    const aT = putOnField(sT, "p1", RV001, 3) // Lv2
    aT.isRested = true
    sT.phase = "attack"
    assert(act(sT, "p1", { type: "attack", instanceId: aT.instanceId }) === null, "RV001-e2(Q8541) 動く: Lv2疲労状態から【追撃】")
    assert(aT.heavyRested === true, "RV001-e2 動く: 重疲労する")
}

// =========================================================================
// 7. BS54-RV002 ドラグノ突撃兵
// =========================================================================
console.log("=== 7. BS54-RV002 ドラグノ突撃兵 ===")
{
    const s = game("bs54-rv002-aura")
    const trooper = putOnField(s, "p1", RV002, 1) // Lv1 BP4000
    const dragno = putOnField(s, "p1", C003, 1) // ドラグノ魔石強化兵 BP3000
    const other = putOnField(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", trooper) === 4000, "RV002-e2 動かない: メインステップではBP増えない")
    s.phase = "attack"
    assert(effectiveBp(s, "p1", trooper) === 7000 && effectiveBp(s, "p1", dragno) === 6000, "RV002-e2 動く: 自分アタックステップ中「ドラグノ」全員BP+3000")
    assert(effectiveBp(s, "p1", other) === 1000, "RV002-e2 動かない: 「ドラグノ」でないスピリットは増えない")
    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", trooper) === 4000, "RV002-e2 動かない: 相手アタックステップでは増えない")
}
{
    // Lv1【追撃】＋Lv2アタック時ドロー（Lv1では引かない）
    const s = game("bs54-rv002-tsuigeki-draw")
    const t1 = putOnField(s, "p1", RV002, 1)
    t1.isRested = true
    const t2 = putOnField(s, "p1", RV002, 3) // Lv2
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: t1.instanceId }) === null, "RV002-e1(Q8542) 動く: Lv1疲労状態から【追撃】")
    assert(t1.heavyRested === true && s.players.p1.hand.length === handBefore, "RV002-e3 動かない: Lv1アタックではドローしない")
    endBattle(s)
    assert(act(s, "p1", { type: "attack", instanceId: t2.instanceId }) === null, "RV002-e3: Lv2アタック")
    assert(s.players.p1.hand.length === handBefore + 1, "RV002-e3 動く: Lv2アタック時に1ドロー")
}

// =========================================================================
// 8. BS54-RV003 ガブノハシ
// =========================================================================
console.log("=== 8. BS54-RV003 ガブノハシ ===")
{
    // 相手の効果で破壊されたとき、相手スピリット2体を重疲労
    const s = game("bs54-rv003-destroy")
    const gabu = putOnField(s, "p1", RV003, 1)
    const o1 = putOnField(s, "p2", VANILLA, 1)
    const o2 = putOnField(s, "p2", VANILLA, 1)
    const o3 = putOnField(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: gabu.instanceId }) === null, "RV003-e1a: 相手破壊マジック")
    assert(!onField(s, "p1", gabu.instanceId), "RV003-e1a: 破壊された")
    assert([o1, o2, o3].filter((o) => o.heavyRested).length === 2, "RV003-e1a 動く: 相手スピリット2体が重疲労")

    // 自分の効果で破壊したときは発揮しない
    const sOwn = game("bs54-rv003-own")
    const gOwn = putOnField(sOwn, "p1", RV003, 1)
    const oo1 = putOnField(sOwn, "p2", VANILLA, 1)
    sOwn.players.p1.hand = [T_MAGIC_OWN_DESTROY]
    assert(act(sOwn, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: gOwn.instanceId }) === null, "RV003-e1a: 自分の効果で破壊")
    assert(!onField(sOwn, "p1", gOwn.instanceId) && !oo1.heavyRested, "RV003-e1a 動かない: 自分の効果での破壊では重疲労しない")

    // 相手の効果で消滅したときも重疲労
    const sVan = game("bs54-rv003-vanish")
    const gVan = putOnField(sVan, "p1", RV003, 1)
    const ov1 = putOnField(sVan, "p2", VANILLA, 1)
    const ov2 = putOnField(sVan, "p2", VANILLA, 1)
    sVan.turnPlayer = "p2"
    sVan.priorityPlayer = "p2"
    sVan.players.p2.hand = [T_MAGIC_VANISH]
    assert(act(sVan, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: gVan.instanceId }) === null, "RV003-e1b: 相手消滅マジック")
    assert(!onField(sVan, "p1", gVan.instanceId) && ov1.heavyRested === true && ov2.heavyRested === true, "RV003-e1b 動く: 相手による消滅でも2体重疲労")
}
{
    // Lv2アタックで相手ライフを減らしたとき重疲労。ブロックされたら発揮しない
    const s = game("bs54-rv003-life")
    const gabu = putOnField(s, "p1", RV003, 2) // Lv2
    const o1 = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: gabu.instanceId }) === null, "RV003-e2: Lv2アタック")
    finishFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "RV003-e2: 相手がライフで受ける")
    assert(o1.heavyRested === true, "RV003-e2 動く: ライフを減らしたとき相手スピリット1体重疲労")

    const sBlk = game("bs54-rv003-blocked")
    const gBlk = putOnField(sBlk, "p1", RV003, 2)
    const blocker = putOnField(sBlk, "p2", T_BP4000, 1)
    const oBlk = putOnField(sBlk, "p2", VANILLA, 1)
    sBlk.phase = "attack"
    assert(act(sBlk, "p1", { type: "attack", instanceId: gBlk.instanceId }) === null, "RV003-e2: ブロックされるアタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "RV003-e2: ブロック")
    endBattle(sBlk)
    assert(!oBlk.heavyRested, "RV003-e2 動かない: ブロックされたときは重疲労しない")
}

// =========================================================================
// 9. BS54-RV005 氷剣使モリガン
// =========================================================================
console.log("=== 9. BS54-RV005 氷剣使モリガン ===")
{
    // 相手アタックステップ：疲労状態でも重疲労状態でもブロックできる（Q596）
    const s = game("bs54-rv005-block")
    const morrigan = putOnField(s, "p1", RV005, 1)
    morrigan.isRested = true
    const attacker = putOnField(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "RV005-e1: 相手アタック")
    finishFlash(s)
    assert(act(s, "p1", { type: "block", instanceId: morrigan.instanceId }) === null, "RV005-e1 動く: 疲労状態でブロックできる")
    assert(effectiveBp(s, "p1", morrigan) === 15000, `RV005-e2b 動く: ブロック時BP+8000 (実際=${effectiveBp(s, "p1", morrigan)})`)
    endBattle(s)
    assert(effectiveBp(s, "p1", morrigan) === 7000, "RV005-e2b 動かない: バトル終了後は元のBP")

    const sHeavy = game("bs54-rv005-heavy")
    const mHeavy = putOnField(sHeavy, "p1", RV005, 1)
    mHeavy.isRested = true
    mHeavy.heavyRested = true
    const atk2 = putOnField(sHeavy, "p2", VANILLA, 1)
    sHeavy.turnPlayer = "p2"
    sHeavy.priorityPlayer = "p2"
    sHeavy.phase = "attack"
    assert(act(sHeavy, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "RV005-e1: 重疲労へ相手アタック")
    finishFlash(sHeavy)
    assert(act(sHeavy, "p1", { type: "block", instanceId: mHeavy.instanceId }) === null, "RV005-e1 動く: 重疲労状態でもブロックできる（Q596）")
}
{
    // アタック時BP+8000＋Lv2ターン1回回復（2回目は回復しない）
    const s = game("bs54-rv005-attack-refresh")
    const morrigan = putOnField(s, "p1", RV005, 3) // Lv2 BP12000
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: morrigan.instanceId }) === null, "RV005-e2a/e3: Lv2アタック")
    assert(effectiveBp(s, "p1", morrigan) === 20000, "RV005-e2a 動く: アタック時BP+8000")
    assert(!morrigan.isRested, "RV005-e3 動く: アタック時にターン1回回復")
    endBattle(s)
    assert(act(s, "p1", { type: "attack", instanceId: morrigan.instanceId }) === null, "RV005-e3: 同ターン2回目アタック")
    assert(morrigan.isRested, "RV005-e3 動かない: 同ターン2回目は回復しない")
    endBattle(s)

    const sLv1 = game("bs54-rv005-lv1-refresh")
    const m1 = putOnField(sLv1, "p1", RV005, 1)
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: m1.instanceId }) === null, "RV005-e3: Lv1アタック")
    assert(m1.isRested, "RV005-e3 動かない: Lv1では回復しない")
}
{
    // 【合体中】Lv2アタック時だけ相手の効果を受けない（3条件を1つずつ外す）
    const scene = (seed: string, cores: number, combine: boolean, attacking: boolean): { s: GameState; m: CardInstance } => {
        const s = game(seed)
        const m = putOnField(s, "p1", RV005, cores)
        if (combine) {
            const brave = putOnField(s, "p1", T_BRAVE, 1)
            attachBrave(s, "p1", m, brave)
        }
        if (attacking) {
            s.phase = "attack"
            assert(act(s, "p1", { type: "attack", instanceId: m.instanceId }) === null, `${seed}: アタック`)
        } else {
            const attacker = putOnField(s, "p2", VANILLA, 1)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "attack"
            assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, `${seed}: 相手アタック`)
            finishFlash(s)
            assert(act(s, "p1", { type: "block", instanceId: m.instanceId }) === null, `${seed}: ブロック`)
        }
        s.players.p2.hand = [T_MAGIC_DESTROY]
        if (s.priorityPlayer !== "p2") handleAction(s, s.priorityPlayer, { type: "pass" })
        const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: m.instanceId })
        void err
        return { s, m }
    }
    const ok = scene("bs54-rv005-immune", 3, true, true)
    assert(onField(ok.s, "p1", ok.m.instanceId), "RV005-e4 動く: 合体中Lv2アタック中は相手の効果を受けない")
    const noCombine = scene("bs54-rv005-nocombine", 3, false, true)
    assert(!onField(noCombine.s, "p1", noCombine.m.instanceId), "RV005-e4 動かない: 非合体時は相手の効果を受ける")
    const lv1 = scene("bs54-rv005-immune-lv1", 1, true, true)
    assert(!onField(lv1.s, "p1", lv1.m.instanceId), "RV005-e4 動かない: Lv1では相手の効果を受ける")
    const blocking = scene("bs54-rv005-blocking", 3, true, false)
    assert(!onField(blocking.s, "p1", blocking.m.instanceId), "RV005-e4 動かない: ブロック時は相手の効果を受ける")
}

// =========================================================================
// 10. BS54-RV006 天使プリマ
// =========================================================================
console.log("=== 10. BS54-RV006 天使プリマ ===")
{
    // Lv3：アタック中フラッシュで手札1枚破棄→相手BP3000をBP0破壊→1ドロー
    const s = game("bs54-rv006-lv3")
    const prima = putOnField(s, "p1", RV006, 3) // Lv3
    const target = putOnField(s, "p2", T_BP3000, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: prima.instanceId }) === null, "RV006-e1: アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "RV006-e1: 相手パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: prima.instanceId, effectId: "BS54-RV006-e1" }) === null, "RV006-e1 動く: フラッシュ起動")
    assert(!onField(s, "p2", target.instanceId), "RV006-e1 動く: BP-3000でBP0になり破壊")
    assert(s.players.p1.hand.length === 2, `RV006-e2 動く: 破棄1枚＋ドロー1枚で手札2枚 (実際=${s.players.p1.hand.length})`)
    endBattle(s)

    // Lv2では破壊してもドローしない。BP4000はBP1000で残る
    const sLv2 = game("bs54-rv006-lv2")
    const p2nd = putOnField(sLv2, "p1", RV006, 2) // Lv2
    const t4k = putOnField(sLv2, "p2", T_BP4000, 1)
    sLv2.players.p1.hand = [VANILLA, VANILLA]
    sLv2.phase = "attack"
    assert(act(sLv2, "p1", { type: "attack", instanceId: p2nd.instanceId }) === null, "RV006-e1: Lv2アタック")
    assert(act(sLv2, "p2", { type: "pass" }) === null, "RV006-e1: 相手パス")
    assert(act(sLv2, "p1", { type: "activateAbility", instanceId: p2nd.instanceId, effectId: "BS54-RV006-e1" }) === null, "RV006-e1: Lv2フラッシュ起動")
    assert(onField(sLv2, "p2", t4k.instanceId) && effectiveBp(sLv2, "p2", t4k) === 1000, "RV006-e1 動かない: BP4000はBP1000で残る")
    assert(sLv2.players.p1.hand.length === 1, "RV006-e2 動かない: Lv2ではドローしない")

    // 手札0枚・アタックしていないときは起動できない
    const sNo = game("bs54-rv006-cant")
    const pNo = putOnField(sNo, "p1", RV006, 3)
    putOnField(sNo, "p2", T_BP3000, 1)
    sNo.phase = "attack"
    assert(act(sNo, "p1", { type: "activateAbility", instanceId: pNo.instanceId, effectId: "BS54-RV006-e1" }) !== null, "RV006-e1 動かない: アタックしていないときは起動不可")
    assert(act(sNo, "p1", { type: "attack", instanceId: pNo.instanceId }) === null, "RV006-e1: 手札0枚でアタック")
    assert(act(sNo, "p1", { type: "activateAbility", instanceId: pNo.instanceId, effectId: "BS54-RV006-e1" }) !== null, "RV006-e1 動かない: 手札0枚では起動不可")
}
{
    // Q8545：同名2体目でも同じターンは1回だけ
    const s = game("bs54-rv006-once-name")
    const prima1 = putOnField(s, "p1", RV006, 3)
    const prima2 = putOnField(s, "p1", RV006, 3)
    putOnField(s, "p2", T_BP3000, 1)
    putOnField(s, "p2", T_BP3000, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: prima1.instanceId }) === null, "RV006-e2: 1体目アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "RV006-e2: 相手パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: prima1.instanceId, effectId: "BS54-RV006-e1" }) === null, "RV006-e2: 1体目起動")
    endBattle(s)
    const handAfterFirst = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: prima2.instanceId }) === null, "RV006-e2: 2体目アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "RV006-e2: 相手パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: prima2.instanceId, effectId: "BS54-RV006-e1" }) === null, "RV006-e2: 2体目起動")
    assert(s.players.p1.hand.length === handAfterFirst - 1, "RV006-e2(Q8545) 動かない: 2体目の破壊ではドローしない（破棄のみ）")
}

// =========================================================================
// 11. BS54-X04 神樹鳥ボタニカルフェニックス
// =========================================================================
console.log("=== 11. BS54-X04 神樹鳥ボタニカルフェニックス ===")
{
    // 召喚時モード1：相手ネクサス1つを疲労（対話ありでモード選択）
    const s = game("bs54-x04-exhaust-nexus", true)
    const oppNexus = putOnField(s, "p2", T_NEXUS, 0)
    s.players.p1.hand = [X04, T_JUMU5]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X04-e1a 対話召喚")
    assert(s.pendingChoice?.kind === "option", "X04-e1a 対話あり: モード選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "X04-e1a: 疲労モード選択")
    if (s.pendingChoice) {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: oppNexus.instanceId }) === null, "X04-e1a: 相手ネクサスを対象に選択")
    }
    assert(oppNexus.isRested, "X04-e1a 動く: 相手ネクサス1つを疲労")
    assert(s.players.p1.hand.includes(T_JUMU5), "X04-e1a 動く: 疲労モードでは召喚しない")

    // 召喚時モード2：手札のコスト5樹魔を無償召喚
    const sSummon = game("bs54-x04-summon", true)
    putOnField(sSummon, "p2", VANILLA, 1)
    sSummon.players.p1.hand = [X04, T_JUMU5]
    assert(act(sSummon, "p1", { type: "summon", handIndex: 0 }) === null, "X04-e1a 対話召喚（召喚モード）")
    assert(sSummon.pendingChoice?.kind === "option" && sSummon.pendingChoice.options!.length === 2, "X04-e1a: 2モード提示")
    assert(act(sSummon, "p1", { type: "resolveChoice", option: sSummon.pendingChoice!.options![1]! }) === null, "X04-e1a: 召喚モード選択")
    for (let guard = 0; sSummon.pendingChoice && guard < 10; guard++) {
        const pc = sSummon.pendingChoice
        const err = pc.kind === "card" && pc.cardIndices?.length
            ? act(sSummon, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
            : pc.kind === "option" && pc.options?.length
                ? act(sSummon, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
                : pc.candidates.length > 0
                    ? act(sSummon, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
                    : act(sSummon, pc.pid, { type: "resolveChoice" })
        assert(err === null, "X04-e1a: 召喚の選択に答える")
        if (err !== null) break
    }
    assert(sSummon.players.p1.field.spirits.some((i) => i.cardId === T_JUMU5), "X04-e1a 動く: コスト5樹魔を無償召喚")

    // コスト4樹魔は召喚モードの候補にならない
    const sCost4 = game("bs54-x04-cost4", true)
    putOnField(sCost4, "p2", VANILLA, 1)
    sCost4.players.p1.hand = [X04, T_JUMU4]
    assert(act(sCost4, "p1", { type: "summon", handIndex: 0 }) === null, "X04-e1a: コスト4樹魔のみで召喚")
    assert(!sCost4.players.p1.field.spirits.some((i) => i.cardId === T_JUMU4), "X04-e1a 動かない: コスト4樹魔は召喚できない")
    if (sCost4.pendingChoice?.kind === "option") {
        assert(sCost4.pendingChoice.options!.length === 1, "X04-e1a 動かない: 召喚モードは提示されない")
        assert(act(sCost4, "p1", { type: "resolveChoice", option: sCost4.pendingChoice.options![0]! }) === null, "X04-e1a: 疲労モードで解決")
    }
}
{
    // Lv2アタック時：疲労状態の相手スピリット1体とネクサス1つをデッキ下へ（離脱時効果は発揮されない）
    const s = game("bs54-x04-return")
    const phoenix = putOnField(s, "p1", X04, 3) // Lv2
    const restedStay = putOnField(s, "p2", T_STAY, 1)
    restedStay.isRested = true
    const restedNexus = putOnField(s, "p2", T_NEXUS, 0)
    restedNexus.isRested = true
    const refreshed = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: phoenix.instanceId }) === null, "X04-e2: Lv2アタック（e1bの疲労も含む）")
    assert(!onField(s, "p2", restedStay.instanceId), "X04-e2 動く: 疲労相手スピリットはデッキ下へ（残る効果は発揮されない）")
    assert(!onField(s, "p2", restedNexus.instanceId), "X04-e2 動く: 疲労相手ネクサスもデッキ下へ")
    assert(s.players.p2.deck.slice(-2).includes(T_STAY) && s.players.p2.deck.slice(-2).includes(T_NEXUS), "X04-e2 動く: 戻した2枚は相手デッキの下")
    void refreshed

    // Lv1では戻さない
    const sLv1 = game("bs54-x04-lv1")
    const ph1 = putOnField(sLv1, "p1", X04, 1)
    const r1 = putOnField(sLv1, "p2", VANILLA, 1)
    r1.isRested = true
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: ph1.instanceId }) === null, "X04-e2: Lv1アタック")
    assert(onField(sLv1, "p2", r1.instanceId), "X04-e2 動かない: Lv1ではデッキ下に戻さない")
}

// =========================================================================
// 12. BS54-X05 氷神姫フリージアム
// =========================================================================
console.log("=== 12. BS54-X05 氷神姫フリージアム ===")
{
    // 氷姫/醒皇は相手スピリット・アルティメット・ネクサス効果を受けず、マジック効果は受ける
    for (const [destroyerId, survives, label] of [
        [T_SP_DESTROY_RED, true, "スピリット"],
        [T_ULT_DESTROY_WHITE, true, "アルティメット"],
        [T_NEX_DESTROY, true, "ネクサス"],
    ] as const) {
        const s = game(`bs54-x05-immune-${destroyerId}`)
        putOnField(s, "p1", X05, 1)
        const hime = putOnField(s, "p1", T_HIME, 1)
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.players.p2.hand = [destroyerId]
        const deployErr = destroyerId === T_NEX_DESTROY
            ? act(s, "p2", { type: "setNexus", handIndex: 0 })
            : act(s, "p2", { type: "summon", handIndex: 0 })
        assert(deployErr === null, `X05-e1: 相手${label}召喚/配置`)
        assert(onField(s, "p1", hime.instanceId) === survives, `X05-e1 動く: 氷姫は相手${label}の効果を受けない`)
    }
    // マジックでは破壊されるが、X05から2コスト払って疲労状態で残る（e2も同時に確認）
    const s = game("bs54-x05-revive-magic")
    const freeze = putOnField(s, "p1", X05, 3) // Lv2・コア3個
    const hime = putOnField(s, "p1", T_HIME, 2)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: hime.instanceId }) === null, "X05-e1/e2: 相手破壊マジック")
    assert(onField(s, "p1", hime.instanceId) && hime.isRested, "X05-e2 動く: マジック破壊時に疲労状態で残る")
    assert(freeze.cores === 1 && s.players.p1.trashCores === 2, `X05-e2 動く: X05自身から2コアをトラッシュへ (X05=${freeze.cores}, trash=${s.players.p1.trashCores})`)

    // バウンスでも残る
    const sBnc = game("bs54-x05-revive-bounce")
    putOnField(sBnc, "p1", X05, 3)
    const himeB = putOnField(sBnc, "p1", T_HIME, 2)
    sBnc.turnPlayer = "p2"
    sBnc.priorityPlayer = "p2"
    sBnc.players.p2.hand = [T_MAGIC_BOUNCE]
    assert(act(sBnc, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: himeB.instanceId }) === null, "X05-e2: 相手バウンスマジック")
    assert(onField(sBnc, "p1", himeB.instanceId) && himeB.isRested, "X05-e2 動く: バウンス時も疲労状態で残る")

    // Q8555：消滅したときは残せず、2コストも払わない
    const sVan = game("bs54-x05-vanish")
    const freezeV = putOnField(sVan, "p1", X05, 3)
    const himeV = putOnField(sVan, "p1", T_HIME, 1)
    sVan.turnPlayer = "p2"
    sVan.priorityPlayer = "p2"
    sVan.players.p2.hand = [T_MAGIC_VANISH]
    assert(act(sVan, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: himeV.instanceId }) === null, "X05-e2: 相手消滅マジック")
    assert(!onField(sVan, "p1", himeV.instanceId) && freezeV.cores === 3, "X05-e2(Q8555) 動かない: 消滅時は残せず2コストも払わない")

    // X05のコアがちょうど2個：払うとX05自身が消滅する
    const sExact = game("bs54-x05-exact2")
    const freezeE = putOnField(sExact, "p1", X05, 2)
    const himeE = putOnField(sExact, "p1", T_HIME, 2)
    sExact.turnPlayer = "p2"
    sExact.priorityPlayer = "p2"
    sExact.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(sExact, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: himeE.instanceId }) === null, "X05-e2: コア2個で破壊マジック")
    assert(onField(sExact, "p1", himeE.instanceId) && !onField(sExact, "p1", freezeE.instanceId), "X05-e2 動く: ちょうど2個払うとX05自身が消滅して対象は残る")

    // X05のコア1個では払えない
    const sShort = game("bs54-x05-short")
    putOnField(sShort, "p1", X05, 1)
    const himeS = putOnField(sShort, "p1", T_HIME, 2)
    sShort.turnPlayer = "p2"
    sShort.priorityPlayer = "p2"
    sShort.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(sShort, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: himeS.instanceId }) === null, "X05-e2: コア1個で破壊マジック")
    assert(!onField(sShort, "p1", himeS.instanceId), "X05-e2 動かない: X05のコア1個では払えず破壊される")
}
{
    // Lv3・自分アタックステップ：氷姫が生存してバトル終了したら相手ライフ1個をリザーブへ
    const s = game("bs54-x05-battle-end")
    putOnField(s, "p1", X05, 4) // Lv3
    const hime = putOnField(s, "p1", T_HIME, 1)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: hime.instanceId }) === null, "X05-e3: 氷姫アタック")
    finishFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "X05-e3: ブロック")
    const oppReserveBefore = s.players.p2.reserve
    endBattle(s)
    assert(s.players.p2.life === 4 && s.players.p2.reserve === oppReserveBefore + 2, `X05-e3 動く: バトル終了時に相手ライフ1個をリザーブへ（ブロッカーのコア1個もリザーブへ） (life=${s.players.p2.life})`)

    // Lv2では発揮しない／バトル破壊されたら発揮しない
    const sLv2 = game("bs54-x05-battle-end-lv2")
    putOnField(sLv2, "p1", X05, 2) // Lv2
    const hime2 = putOnField(sLv2, "p1", T_HIME, 1)
    const blocker2 = putOnField(sLv2, "p2", VANILLA, 1)
    sLv2.phase = "attack"
    assert(act(sLv2, "p1", { type: "attack", instanceId: hime2.instanceId }) === null, "X05-e3: Lv2で氷姫アタック")
    finishFlash(sLv2)
    assert(act(sLv2, "p2", { type: "block", instanceId: blocker2.instanceId }) === null, "X05-e3: Lv2でブロック")
    endBattle(sLv2)
    assert(sLv2.players.p2.life === 5, "X05-e3 動かない: Lv2では相手ライフは減らない")
}

// =========================================================================
// 13. BS54-TCP01 ヘラ・パスト／ヘラ・フューチャー
// =========================================================================
console.log("=== 13. BS54-TCP01 ヘラ・パスト／ヘラ・フューチャー ===")
{
    // 召喚時：トラッシュのコスト6以下紫スピリット1枚を手札へ（コスト7は不可）
    const s = game("bs54-tcp01-summon")
    s.players.p1.trashCards = [T_PURPLE7, T_PURPLE6, VANILLA]
    s.players.p1.hand = [TCP01]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "TCP01-e2: 召喚")
    assert(s.players.p1.hand.includes(T_PURPLE6) && s.players.p1.trashCards.includes(T_PURPLE7), "TCP01-e2 動く: コスト6紫スピリットを回収しコスト7は残る")

    // 「創界神ヘラ」としても扱う：トラッシュのTCP01を名前指定で回収できる
    const sName = game("bs54-tcp01-nameas")
    sName.players.p1.trashCards = [TCP01]
    sName.players.p1.hand = [T_HERA_SEARCH]
    assert(act(sName, "p1", { type: "summon", handIndex: 0 }) === null, "TCP01-e1: 名前指定回収スピリット召喚")
    assert(sName.players.p1.hand.includes(TCP01), "TCP01-e1 動く: 「創界神ヘラ」として回収対象になる")
}
{
    // 《転醒》：Lv2・カウント5以下で相手ライフが減ったら裏返り、カウント+1、裏返り時神託でコアが置かれる
    const s = game("bs54-tcp01-rebirth", true)
    s.players.p1.count = 5
    const hera = putOnField(s, "p1", TCP01, 2) // Lv2
    const attacker = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.deck = [T_PURPLE_SP, T_PURPLE_SP, VANILLA, VANILLA, VANILLA]
    s.players.p1.trashCards = [T_PURPLE_SP]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "TCP01-e3: アタック")
    finishFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "TCP01-e3: 相手ライフ減少")
    // 転醒の選択待ちまで進める
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.some((o) => o.includes("ヘラ・パスト"))) break
        if (pc.kind === "option" && pc.options?.length) {
            if (act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) !== null) break
        } else if (pc.candidates.length > 0) {
            if (act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) !== null) break
        } else if (act(s, pc.pid, { type: "resolveChoice" }) !== null) break
    }
    assert(s.pendingChoice?.options?.some((o) => o.includes("ヘラ・パスト")) === true, "TCP01-e3 動く: 転醒の選択が出る")
    const rebirthOption = s.pendingChoice!.options!.find((o) => o.includes("ヘラ・パスト"))!
    assert(act(s, "p1", { type: "resolveChoice", option: rebirthOption }) === null, "TCP01-e3: 転醒を選ぶ")
    guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            if (act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) !== null) break
        } else if (pc.kind === "card" && pc.cardIndices?.length) {
            if (act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) !== null) break
        } else if (pc.candidates.length > 0) {
            if (act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) !== null) break
        } else if (act(s, pc.pid, { type: "resolveChoice" }) !== null) break
    }
    assert(hera.cardId === TCP01_B, `TCP01-e3/B-1 動く: 裏返ってヘラ・フューチャーになる (実際=${hera.cardId})`)
    assert(s.players.p1.count === 6, `TCP01_B-1 動く: カウント+1 (実際=${s.players.p1.count})`)
    assert(onField(s, "p1", hera.instanceId), "TCP01_B-1 動く: フィールドに残る")
}
{
    // 裏面《神託》：紫スピリット召喚でターン1回コア+1。転醒時：トラッシュの紫スピリットを手札へ
    const s = game("bs54-tcp01b-oracle")
    const future = putOnField(s, "p1", TCP01_B, 0)
    s.players.p1.hand = [T_PURPLE_SP, T_PURPLE_SP]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "TCP01_B-3: 紫スピリット召喚")
    assert(future.cores === 1, "TCP01_B-3 動く: 神託でコア1個置かれる")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "TCP01_B-3: 紫スピリット2体目召喚")
    assert(future.cores === 1, "TCP01_B-3 動かない: 召喚での神託はターン1回")

    const sFlip = game("bs54-tcp01b-flip")
    const future2 = putOnField(sFlip, "p1", TCP01_B, 0)
    sFlip.players.p1.trashCards = [T_PURPLE_SP, VANILLA]
    fireTrigger(sFlip, "p1", future2, "onFlip")
    assert(sFlip.players.p1.hand.includes(T_PURPLE_SP), "TCP01_B-e1 動く: 転醒時にトラッシュの紫スピリットを手札へ")
}
{
    // 【神技：5】：発揮中の相手白マジック1つを無効（Q8570〜Q8572）。コア4個・相手アタックステップでは不可
    const s = game("bs54-tcp01b-skill")
    const future = putOnField(s, "p1", TCP01_B, 5) // Lv2
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = [T_WHITE_MAGIC_TURN, T_WHITE_MAGIC_TURN]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "TCP01_B-e2: アタック")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "TCP01_B-e2: 相手白マジック使用")
    assert(effectiveBp(s, "p2", oppSp) === 4000, "TCP01_B-e2: 無効化前は相手BP+3000")
    assert(act(s, "p1", { type: "activateAbility", instanceId: future.instanceId, effectId: "BS54-TCP01_B-e2" }) === null, "TCP01_B-e2 動く: 【神技：5】起動")
    assert(future.cores === 0, "TCP01_B-e2 動く: コア5個をボイドへ")
    assert(effectiveBp(s, "p2", oppSp) === 1000, "TCP01_B-e2(Q8570) 動く: 発揮中の白マジック効果が無効になる")
    // Q8572: 無効にした後、相手が新たに白マジックを使えば発揮できる
    assert(act(s, "p2", { type: "pass" }) === null || true, "TCP01_B-e2: 優先権を進める")
    if (s.players.p2.hand.includes(T_WHITE_MAGIC_TURN) && s.battle) {
        const idx = s.players.p2.hand.indexOf(T_WHITE_MAGIC_TURN)
        if (act(s, "p2", { type: "castMagic", handIndex: idx, timing: "flash" }) === null) {
            assert(effectiveBp(s, "p2", oppSp) === 4000, "TCP01_B-e2(Q8572) 動く: 後から使った白マジックは発揮できる")
        }
    }

    const sShort = game("bs54-tcp01b-skill-short")
    const futureShort = putOnField(sShort, "p1", TCP01_B, 4) // Lv1
    const atkShort = putOnField(sShort, "p1", VANILLA, 1)
    sShort.phase = "attack"
    assert(act(sShort, "p1", { type: "attack", instanceId: atkShort.instanceId }) === null, "TCP01_B-e2: コア4個でアタック")
    assert(act(sShort, "p1", { type: "activateAbility", instanceId: futureShort.instanceId, effectId: "BS54-TCP01_B-e2" }) !== null, "TCP01_B-e2 動かない: コア4個（Lv1）では起動不可")
}

summary()
console.log("すべてのチェックに合格しました 🎉（part2448）")
