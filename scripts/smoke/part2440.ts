// smoke パート2440（転醒編 BS54 u01：BS54-002・004・005・014・019・023・026・029・030・035・036）
import {
    act,
    assert,
    createGame,
    enableSoulCore,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
    summary,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveCost, handAbilityEffectiveCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FLASH_MAGIC = "BS01-127" // キラーテレスコープ（紫・コスト4・フラッシュ）
const ACCEL = "BS37-004" // スピノスレッガー（赤・コスト4・【アクセル】持ち）
const ARES = "BS49-X08" // 創界神アレス（緑・創界神ネクサス）
const LEAF_JAMMER = "BS53-072" // リーフジャマー（緑・コスト6・マジック）
const YELLOW_WORLD = "BS53-TX04" // 黄の世界（黄・転醒ネクサス）
const LUCIFELD = "BS53-X02" // 冥醒王ルシフェルド（紫・起幻/醒皇/冥主）
const RYUUKISHI = "BS52-016" // 竜騎士ヴァレンバラン（紫・竜騎士）
const KAKUJIN = "BS52-026" // 殻闘士ノコギリアームド（緑・殻人）

const C002 = "BS54-002" // 雷の四天王ドラゴン・ザ・ツナ
const C004 = "BS54-004" // ブレーノドサウルス
const C005 = "BS54-005" // ランスアノール
const C014 = "BS54-014" // 竜騎士ウルリッヒ
const C019 = "BS54-019" // ガスノーベア
const C023 = "BS54-023" // 西の大樹ワーズワース
const C026 = "BS54-026" // 甲殻騎士ポルテリー
const C029 = "BS54-029" // 大樹獣カルマ・カラマ
const C030 = "BS54-030" // 黒き刃のジャガーディウス
const C035 = "BS54-035" // スノーフレークサーベル
const C036 = "BS54-036" // ワルキューレ・スリマ

// テスト用補助カード登録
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

const T_BP5000 = regCard({
    cardId: "TEST-P2440-BP5K", name: "テストBP5000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
})
const T_BP6000 = regCard({
    cardId: "TEST-P2440-BP6K", name: "テストBP6000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
})
const T_BP10000 = regCard({
    cardId: "TEST-P2440-BP10K", name: "テストBP10000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 10000 }],
})
const T_IMMUNE_ALL = regCard({
    cardId: "TEST-P2440-IMM", name: "テスト完全耐性", type: "spirit", colors: ["white"],
    effects: [{ id: "TEST-P2440-IMM-e1", kind: "constraint", levels: [1, 2], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "nexus", "magic", "ultimate"] } }] as CardData["effects"],
})
const T_NORMAL_NEXUS = regCard({
    cardId: "TEST-P2440-NEX", name: "テスト通常ネクサス", type: "nexus", colors: ["red"],
})
const T_ULT_VANILLA = regCard({
    cardId: "TEST-P2440-ULT", name: "テストアルティメット", type: "ultimate", colors: ["red"], cost: 6,
})
const T_ULT_ONSUMMON = regCard({
    cardId: "TEST-P2440-ULTSUM", name: "テスト召喚時U", type: "ultimate", colors: ["red"], cost: 6,
    effects: [{ id: "TEST-P2440-ULTSUM-e1", kind: "triggered", trigger: "onSummon", levels: [3], action: { type: "draw", count: 1 } }] as CardData["effects"],
})
const T_SP_ONSUMMON = regCard({
    cardId: "TEST-P2440-SPSUM", name: "テスト召喚時S", type: "spirit", colors: ["red"], cost: 2,
    effects: [{ id: "TEST-P2440-SPSUM-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2], action: { type: "draw", count: 1 } }] as CardData["effects"],
})
const T_BRAVE_ONSUMMON = regCard({
    cardId: "TEST-P2440-BRVSUM", name: "テスト召喚時ブレイヴ", type: "brave", colors: ["white"], cost: 4,
    braveCondition: { minCost: 3 },
    effects: [{ id: "TEST-P2440-BRVSUM-e1", kind: "triggered", trigger: "onSummon", levels: [1], action: { type: "draw", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_EXHAUST = regCard({
    cardId: "TEST-P2440-EXHMAG", name: "テスト疲労マジック", type: "magic", colors: ["green"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-EXHMAG-e1", kind: "magic", timing: "flash", action: { type: "exhaust", all: true } }] as CardData["effects"],
})
const T_MAGIC_DESTROY = regCard({
    cardId: "TEST-P2440-DSTMAG", name: "テスト破壊マジック", type: "magic", colors: ["red"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-DSTMAG-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_BOUNCE = regCard({
    cardId: "TEST-P2440-BNCMAG", name: "テストバウンスマジック", type: "magic", colors: ["white"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-BNCMAG-e1", kind: "magic", timing: "flash", action: { type: "return", to: "hand", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_VANISH = regCard({
    cardId: "TEST-P2440-VANMAG", name: "テスト消滅マジック", type: "magic", colors: ["purple"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-VANMAG-e1", kind: "magic", timing: "flash", action: { type: "removeCores", from: ["spirit"], count: 5, to: "reserve", target: "one" } }] as CardData["effects"],
})
const T_MAGIC_BURST_DISCARD = regCard({
    cardId: "TEST-P2440-BRSDIS", name: "テストバースト破棄マジック", type: "magic", colors: ["red"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-BRSDIS-e1", kind: "magic", timing: "flash", action: { type: "discard", from: "burst", side: "opponent", count: 1 } }] as CardData["effects"],
})
const T_MAGIC_GW_REMOVE = regCard({
    cardId: "TEST-P2440-GWREM", name: "テスト創界神コア除去マジック", type: "magic", colors: ["purple"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-GWREM-e1", kind: "magic", timing: "flash", action: { type: "removeCores", from: ["grandwalker"], count: 1, to: "void", target: "one" } }] as CardData["effects"],
})
const T_MAGIC_SELF_DESTROY = regCard({
    cardId: "TEST-P2440-SLFDST", name: "テスト自壊マジック", type: "magic", colors: ["red"], cost: 1, flash: true,
    effects: [{ id: "TEST-P2440-SLFDST-e1", kind: "magic", timing: "flash", action: { type: "destroy", side: "own", count: 1 } }] as CardData["effects"],
})
const T_JUMU = regCard({
    cardId: "TEST-P2440-JUMU", name: "テスト樹魔スピリット", type: "spirit", colors: ["green"], family: ["樹魔"],
})
const T_GREEN_MULTI = regCard({
    cardId: "TEST-P2440-GRNM", name: "テスト緑赤スピリット", type: "spirit", colors: ["green", "red"], family: ["樹魔"],
})
const T_KIJIN = regCard({
    cardId: "TEST-P2440-KIJIN", name: "テスト機人", type: "spirit", colors: ["white"], family: ["機人"],
})
const T_HIME = regCard({
    cardId: "TEST-P2440-HIME", name: "テスト氷姫", type: "spirit", colors: ["white"], family: ["氷姫"],
})
const T_SEIOU_GRANT = regCard({
    cardId: "TEST-P2440-SEIG", name: "テスト醒皇付与", type: "nexus", colors: ["white"],
    effects: [{ id: "TEST-P2440-SEIG-e1", kind: "familyGrant", levels: [1, 2], target: "ownAll", family: "醒皇" }] as CardData["effects"],
})
const T_SP_DESTROYER = regCard({
    cardId: "TEST-P2440-SPDST", name: "テスト破壊スピリット", type: "spirit", colors: ["red"],
    effects: [{ id: "TEST-P2440-SPDST-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2], action: { type: "destroy", count: 1 } }] as CardData["effects"],
})
const T_NEX_DESTROYER = regCard({
    cardId: "TEST-P2440-NEXDST", name: "テスト破壊ネクサス", type: "nexus", colors: ["red"],
    effects: [{ id: "TEST-P2440-NEXDST-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2], action: { type: "destroy", count: 1 } }] as CardData["effects"],
})
const T_ULT_DESTROYER = regCard({
    cardId: "TEST-P2440-ULTDST", name: "テスト破壊U", type: "ultimate", colors: ["red"], cost: 6,
    effects: [{ id: "TEST-P2440-ULTDST-e1", kind: "triggered", trigger: "onSummon", levels: [3], action: { type: "destroy", count: 1 } }] as CardData["effects"],
})
const T_BRV_DESTROYER = regCard({
    cardId: "TEST-P2440-BRVDST", name: "テスト破壊ブレイヴ", type: "brave", colors: ["red"], cost: 4,
    braveCondition: { minCost: 3 },
    effects: [{ id: "TEST-P2440-BRVDST-e1", kind: "triggered", trigger: "onSummon", levels: [1], action: { type: "destroy", count: 1 } }] as CardData["effects"],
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
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function endBattle(s: GameState): void {
    for (let i = 0; i < 10 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
        if (handleAction(s, def, { type: "takeLife" }) === null) continue
        break
    }
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 前提: 対象11枚と補助カードの機械確認 ===")
{
    assert(getCard(C002).name === "雷の四天王ドラゴン・ザ・ツナ", "BS54-002")
    assert(getCard(C004).name === "ブレーノドサウルス", "BS54-004")
    assert(getCard(C005).name === "ランスアノール", "BS54-005")
    assert(getCard(C014).name === "竜騎士ウルリッヒ", "BS54-014")
    assert(getCard(C019).name === "ガスノーベア", "BS54-019")
    assert(getCard(C023).name === "西の大樹ワーズワース", "BS54-023")
    assert(getCard(C026).name === "甲殻騎士ポルテリー", "BS54-026")
    assert(getCard(C029).name === "大樹獣カルマ・カラマ", "BS54-029")
    assert(getCard(C030).name === "黒き刃のジャガーディウス", "BS54-030")
    assert(getCard(C035).name === "スノーフレークサーベル", "BS54-035")
    assert(getCard(C036).name === "ワルキューレ・スリマ", "BS54-036")
    assert(getCard(ARES).name === "創界神アレス" && getCard(LEAF_JAMMER).name === "リーフジャマー", "補助カード")
}

// =========================================================================
// 1. BS54-002 雷の四天王ドラゴン・ザ・ツナ（Q8480）
// =========================================================================
console.log("=== 1. BS54-002 雷の四天王ドラゴン・ザ・ツナ ===")
{
    // 1-1: 指定アタック（回復・疲労どちらも可、Q8480）＋カウント1以上でBP+3000
    const s = game("bs54-002-direct")
    s.players.p1.count = 1
    const tsuna1 = putOnField(s, "p1", C002, 1) // Lv1 BP3000
    const tsuna2 = putOnField(s, "p1", C002, 1)
    const oppRef = putOnField(s, "p2", VANILLA, 1)
    const oppRest = putOnField(s, "p2", VANILLA, 1)
    oppRest.isRested = true
    const oppUlt = putOnField(s, "p2", T_ULT_VANILLA, 1)
    const oppImm = putOnField(s, "p2", T_IMMUNE_ALL, 1)
    s.phase = "attack"

    // 動かない：アルティメットや効果を受けないスピリットは指定できない
    assert(act(s, "p1", { type: "attack", instanceId: tsuna1.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) !== null, "002-e1a: 相手アルティメットは指定不可")
    assert(act(s, "p1", { type: "attack", instanceId: tsuna1.instanceId, targetSpiritInstanceId: oppImm.instanceId }) !== null, "002-e1a: 効果を受けない相手スピリットは指定不可")

    // 動く：回復状態の相手スピリットに指定アタック＋BP+3000
    assert(act(s, "p1", { type: "attack", instanceId: tsuna1.instanceId, targetSpiritInstanceId: oppRef.instanceId }) === null, "002-e1a(Q8480): 回復相手スピリットへ指定アタック可")
    assert(effectiveBp(s, "p1", tsuna1) === 6000, "002-e1b: カウント1以上でバトル中BP+3000 (3000->6000)")
    endBattle(s)
    assert(effectiveBp(s, "p1", tsuna1) === 3000, "002-e1b: バトル終了後BPが元に戻る")

    // 動く：疲労状態の相手スピリットにも指定アタック可（Q8480）
    assert(act(s, "p1", { type: "attack", instanceId: tsuna2.instanceId, targetSpiritInstanceId: oppRest.instanceId }) === null, "002-e1a(Q8480): 疲労相手スピリットへ指定アタック可")
    endBattle(s)
}
{
    // 1-2: 通常アタックでもカウント1以上ならBP+3000、カウント0では増えない
    const s = game("bs54-002-normal-bp")
    const tsuna0 = putOnField(s, "p1", C002, 1)
    const tsuna1 = putOnField(s, "p1", C002, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: tsuna0.instanceId }) === null, "002-e1b: カウント0で通常アタック")
    assert(effectiveBp(s, "p1", tsuna0) === 3000, "002-e1b 動かない: カウント0ではBP増えない")
    endBattle(s)

    s.players.p1.count = 1
    assert(act(s, "p1", { type: "attack", instanceId: tsuna1.instanceId }) === null, "002-e1b: カウント1で通常アタック")
    assert(effectiveBp(s, "p1", tsuna1) === 6000, "002-e1b 動く: 通常アタックでもBP+3000")
}
{
    // 1-3: Lv2アタック時・ソウルコアありで手札4枚までドロー
    const s = game("bs54-002-draw")
    enableSoulCore(s)
    const tsunaLv2 = putOnField(s, "p1", C002, 3) // Lv2
    putSoulCoreOn(s, "p1", tsunaLv2)
    s.players.p1.hand = [VANILLA] // 手札1枚
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: tsunaLv2.instanceId }) === null, "002-e2: Lv2ソウルコアありアタック")
    assert(s.players.p1.hand.length === 4, `002-e2 動く: 手札1枚→4枚(3枚ドロー) 実際=${s.players.p1.hand.length}`)

    // 動かない：手札4枚以上では引かない
    const s4 = game("bs54-002-draw-full")
    enableSoulCore(s4)
    const t4 = putOnField(s4, "p1", C002, 3)
    putSoulCoreOn(s4, "p1", t4)
    s4.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const deckBefore = s4.players.p1.deck.length
    s4.phase = "attack"
    assert(act(s4, "p1", { type: "attack", instanceId: t4.instanceId }) === null, "002-e2: 手札4枚でアタック")
    assert(s4.players.p1.hand.length === 4 && s4.players.p1.deck.length === deckBefore, "002-e2 動かない: 手札4枚以上では引かない")

    // 動かない：ソウルコアなし・Lv1では不発
    const sNoSc = game("bs54-002-nosc")
    enableSoulCore(sNoSc)
    const tNoSc = putOnField(sNoSc, "p1", C002, 3) // ソウルコアは tLv1 上
    const tLv1 = putOnField(sNoSc, "p1", C002, 1) // Lv1
    putSoulCoreOn(sNoSc, "p1", tLv1)
    sNoSc.players.p1.hand = [VANILLA]
    sNoSc.phase = "attack"
    assert(act(sNoSc, "p1", { type: "attack", instanceId: tNoSc.instanceId }) === null, "002-e2: ソウルコアなしLv2アタック")
    assert(sNoSc.players.p1.hand.length === 1, "002-e2 動かない: ソウルコアなしでは引かない")
    endBattle(sNoSc)
    assert(act(sNoSc, "p1", { type: "attack", instanceId: tLv1.instanceId }) === null, "002-e2: ソウルコアありLv1アタック")
    assert(sNoSc.players.p1.hand.length === 1, "002-e2 動かない: Lv1では引かない")
}

// =========================================================================
// 2. BS54-004 ブレーノドサウルス
// =========================================================================
console.log("=== 2. BS54-004 ブレーノドサウルス ===")
{
    // 2-1: 召喚時 BP5000以下破壊、転醒ネクサスなしではBP6000不可
    const s = game("bs54-004-no-tensei")
    putOnField(s, "p1", T_NORMAL_NEXUS, 0) // 通常ネクサスだけでは+5000されない
    const e5 = putOnField(s, "p2", T_BP5000, 1)
    const e6 = putOnField(s, "p2", T_BP6000, 1)
    s.players.p1.hand = [C004]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "004-e1: 転醒ネクサスなしで召喚")
    assert(!onField(s, "p2", e5.instanceId), "004-e1 動く: BP5000以下は破壊")
    assert(onField(s, "p2", e6.instanceId), "004-e1 動かない: 転醒ネクサスなしでBP6000は破壊されない")

    // 2-2: 転醒ネクサス（BS53-TX04 黄の世界）ありでBP10000破壊
    const s2 = game("bs54-004-with-tensei")
    putOnField(s2, "p1", YELLOW_WORLD, 0)
    const e10 = putOnField(s2, "p2", T_BP10000, 1)
    s2.players.p1.hand = [C004]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "004-e1: 転醒ネクサスありで召喚")
    assert(!onField(s2, "p2", e10.instanceId), "004-e1 動く: 転醒ネクサスありでBP10000を破壊")

    // 2-3: Lv2 カウント1につきBP+3000
    const s3 = game("bs54-004-aura")
    const brLv1 = putOnField(s3, "p1", C004, 1) // Lv1 BP3000
    const brLv2 = putOnField(s3, "p1", C004, 3) // Lv2 BP5000
    assert(effectiveBp(s3, "p1", brLv2) === 5000, "004-e2 動かない: カウント0では+0")
    s3.players.p1.count = 2
    assert(effectiveBp(s3, "p1", brLv2) === 11000, "004-e2 動く: Lv2カウント2でBP+6000 (5000->11000)")
    assert(effectiveBp(s3, "p1", brLv1) === 3000, "004-e2 動かない: Lv1では加算されない")
}

// =========================================================================
// 3. BS54-005 ランスアノール
// =========================================================================
console.log("=== 3. BS54-005 ランスアノール ===")
{
    // 3-1: 召喚時 相手アルティメット1体破壊（スピリットは不可）
    const s = game("bs54-005-summon")
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    const oppUlt = putOnField(s, "p2", T_ULT_VANILLA, 1)
    s.players.p1.hand = [C005]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "005-e1: 召喚")
    assert(!onField(s, "p2", oppUlt.instanceId), "005-e1 動く: 相手アルティメット破壊")
    assert(onField(s, "p2", oppSp.instanceId), "005-e1 動かない: 相手スピリットは対象外")

    // 3-2: Lv1/Lv2/Lv3 アタック時（e2: BP5000以下破壊、e3: Lv3 1ドロー）
    const s2 = game("bs54-005-attack")
    const lv1 = putOnField(s2, "p1", C005, 1) // Lv1
    const lv2 = putOnField(s2, "p1", C005, 2) // Lv2
    const lv3 = putOnField(s2, "p1", C005, 4) // Lv3
    const e5 = putOnField(s2, "p2", T_BP5000, 1)
    const e6 = putOnField(s2, "p2", T_BP6000, 1)
    s2.phase = "attack"

    assert(act(s2, "p1", { type: "attack", instanceId: lv1.instanceId }) === null, "005: Lv1アタック")
    assert(onField(s2, "p2", e5.instanceId) && s2.players.p1.hand.length === 0, "005-e2/e3 動かない: Lv1では破壊もドローも不発")
    endBattle(s2)

    assert(act(s2, "p1", { type: "attack", instanceId: lv2.instanceId }) === null, "005: Lv2アタック")
    assert(!onField(s2, "p2", e5.instanceId) && onField(s2, "p2", e6.instanceId), "005-e2 動く/動かない: Lv2でBP5000破壊・BP6000残存")
    assert(s2.players.p1.hand.length === 0, "005-e3 動かない: Lv2ではドロー不発")
    endBattle(s2)

    assert(act(s2, "p1", { type: "attack", instanceId: lv3.instanceId }) === null, "005: Lv3アタック")
    assert(s2.players.p1.hand.length === 1, "005-e3 動く: Lv3アタック時1ドロー")
}

// =========================================================================
// 4. BS54-014 竜騎士ウルリッヒ（Q8491）
// =========================================================================
console.log("=== 4. BS54-014 竜騎士ウルリッヒ ===")
{
    // 4-1: 相手スピリットのアタック中フラッシュで召喚→アタッカーからコア2個リザーブ＆同名2枚目は不可（Q8491）
    const s = game("bs54-014-flash-sp")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putOnField(s, "p2", VANILLA, 2)
    const oppAtk2 = putOnField(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C014, C014]

    // 動かない：アタック宣言前のフラッシュでは召喚不可
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-014-e1" } }) !== null, "014-e1 動かない: アタック宣言前は不可")

    // 相手アタック宣言→p1フラッシュで召喚
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック宣言")
    assert((s.priorityPlayer as PlayerId) === "p1", "p1にフラッシュ優先権")
    const resBefore = s.players.p2.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-014-e1" } }) === null, "014-e1 動く: 相手スピリットアタック中フラッシュ召喚")
    assert(!onField(s, "p2", oppAtk.instanceId), "014-e1 動く: コア2個の相手アタッカーがコア除去で消滅")
    assert(s.players.p2.reserve === resBefore + 2, "014-e1 動く: コア2個が相手リザーブへ")

    // 動かない（Q8491）：同名2枚目は同じターンに出せない
    endBattle(s)
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk2.instanceId }) === null, "p2の2体目アタック")
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-014-e1" } }) !== null, "014-e1(Q8491) 動かない: 同名2枚目は同ターン不可")
}
{
    // 4-2: 相手アルティメットのアタック中でも召喚して2個リザーブへ＆自分アタックステップは不可
    const s = game("bs54-014-flash-ult")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const oppUlt = putOnField(s, "p2", T_ULT_VANILLA, 3)
    s.players.p1.hand = [C014]
    assert(act(s, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "p2アルティメットアタック")
    const resBefore = s.players.p2.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-014-e1" } }) === null, "014-e1 動く: 相手アルティメットアタック中フラッシュ召喚")
    assert(oppUlt.cores === 1 && s.players.p2.reserve === resBefore + 2, "014-e1 動く: 相手アルティメットからコア2個リザーブへ")

    const sOwn = game("bs54-014-own-turn")
    const myAtk = putOnField(sOwn, "p1", VANILLA, 1)
    sOwn.players.p1.hand = [C014]
    sOwn.phase = "attack"
    assert(act(sOwn, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "p1アタック")
    handleAction(sOwn, "p2", { type: "pass" })
    assert(act(sOwn, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-014-e1" } }) !== null, "014-e1 動かない: 自分アタックステップでは不可")
}
{
    // 4-3: Lv1・Lv2「竜騎士」スピリットは相手の効果で疲労しない（アタック疲労・非竜騎士は疲労する）
    const s = game("bs54-014-no-exhaust")
    const ulrich = putOnField(s, "p1", C014, 1)
    const allyDragon = putOnField(s, "p1", RYUUKISHI, 1)
    const allyOther = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.hand = [T_MAGIC_EXHAUST]
    s.phase = "attack"
    const dummy = putOnField(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "p1アタック")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2疲労マジック")
    assert(!ulrich.isRested && !allyDragon.isRested, "014-e2 動く: ウルリッヒと他の竜騎士は相手効果で疲労しない")
    assert(allyOther.isRested, "014-e2 動かない: 竜騎士を含まないスピリットは疲労する")
    endBattle(s)
    // アタック宣言による疲労は通常どおり
    assert(act(s, "p1", { type: "attack", instanceId: ulrich.instanceId }) === null, "014-e2: ウルリッヒ自身のアタック宣言")
    assert(ulrich.isRested, "014-e2 動かない: アタック宣言では通常どおり疲労する")
}

// =========================================================================
// 5. BS54-019 ガスノーベア（Q8497, Q8498）
// =========================================================================
console.log("=== 5. BS54-019 ガスノーベア ===")
{
    // 5-1: セット中自分で破棄するとき手札に戻せる（Q8498）／相手効果破棄では戻せない
    const s = game("bs54-019-burst-return")
    s.players.p1.burst = C019
    s.players.p1.hand = [C030]
    assert(act(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "019-e1(Q8498): 新バーストをセットして旧バーストを自分で破棄")
    assert(s.players.p1.hand.includes(C019) && !s.players.p1.trashCards.includes(C019), "019-e1(Q8498) 動く: 自分で破棄したガスノーベアが手札に戻る")

    const sOpp = game("bs54-019-burst-opp-discard")
    sOpp.players.p1.burst = C019
    sOpp.turnPlayer = "p2"
    sOpp.priorityPlayer = "p2"
    sOpp.players.p2.hand = [T_MAGIC_BURST_DISCARD]
    assert(act(sOpp, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2が相手バースト破棄マジック使用")
    assert(!sOpp.players.p1.hand.includes(C019) && sOpp.players.p1.trashCards.includes(C019), "019-e1 動かない: 相手効果による破棄では手札に戻らずトラッシュへ")
}
{
    // 5-2: 【バースト：相手の『このスピリットの召喚時』発揮後】2ドロー＋無償召喚（Q8497）
    const s = game("bs54-019-burst-trig")
    s.players.p1.burst = C019
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_SP_ONSUMMON]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "019-e2(Q8497): 相手スピリット召喚時効果発揮")
    assert(s.players.p1.hand.length === 2, `019-e2 動く: バーストで2ドロー 実際=${s.players.p1.hand.length}`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C019), "019-e2 動く: ガスノーベアが無償召喚される")

    // 動かない：アルティメット・ブレイヴの召喚時では発動しない
    const sUlt = game("bs54-019-burst-ult")
    sUlt.players.p1.burst = C019
    sUlt.turnPlayer = "p2"
    sUlt.priorityPlayer = "p2"
    sUlt.players.p2.hand = [T_ULT_ONSUMMON, T_BRAVE_ONSUMMON]
    putOnField(sUlt, "p2", VANILLA, 1) // 召喚条件用
    assert(act(sUlt, "p2", { type: "summon", handIndex: 0 }) === null, "相手U召喚")
    assert(sUlt.players.p1.burst === C019, "019-e2 動かない: アルティメット召喚時では発動しない")
    assert(act(sUlt, "p2", { type: "summon", handIndex: 0 }) === null, "相手ブレイヴ召喚")
    assert(sUlt.players.p1.burst === C019, "019-e2 動かない: ブレイヴ召喚時では発動しない")
}
{
    // 5-3: Lv2・Lv3アタック/ブロック時 疲労状態の相手スピリット1体破壊
    const s = game("bs54-019-atk-blk")
    const bearLv1 = putOnField(s, "p1", C019, 1)
    const bearLv2 = putOnField(s, "p1", C019, 2)
    const oppRest1 = putOnField(s, "p2", VANILLA, 1)
    oppRest1.isRested = true
    const oppRef = putOnField(s, "p2", VANILLA, 1)
    const oppUltRest = putOnField(s, "p2", T_ULT_VANILLA, 1)
    oppUltRest.isRested = true
    s.phase = "attack"

    // Lv1アタック→不発
    assert(act(s, "p1", { type: "attack", instanceId: bearLv1.instanceId }) === null, "019: Lv1アタック")
    assert(onField(s, "p2", oppRest1.instanceId), "019-e3a 動かない: Lv1では不発")
    endBattle(s)

    // Lv2アタック→疲労スピリット破壊（回復スピリット・疲労Uは対象外）
    assert(act(s, "p1", { type: "attack", instanceId: bearLv2.instanceId }) === null, "019-e3a: Lv2アタック")
    assert(!onField(s, "p2", oppRest1.instanceId), "019-e3a 動く: Lv2アタック時で疲労相手スピリット破壊")
    assert(onField(s, "p2", oppRef.instanceId) && onField(s, "p2", oppUltRest.instanceId), "019-e3a 動かない: 回復相手・疲労Uは対象外")
    endBattle(s)

    // Lv2ブロック時（e3b）
    const sBlk = game("bs54-019-blk")
    const blocker = putOnField(sBlk, "p1", C019, 2)
    const oppAtk = putOnField(sBlk, "p2", VANILLA, 1)
    const oppRest2 = putOnField(sBlk, "p2", VANILLA, 1)
    oppRest2.isRested = true
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    sBlk.phase = "attack"
    assert(act(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "019-e3b: Lv2ブロック")
    assert(!onField(sBlk, "p2", oppRest2.instanceId) || !onField(sBlk, "p2", oppAtk.instanceId), "019-e3b 動く: ブロック時に疲労相手スピリットを破壊")
}

// =========================================================================
// 6. BS54-023 西の大樹ワーズワース
// =========================================================================
console.log("=== 6. BS54-023 西の大樹ワーズワース ===")
{
    // 6-1: 召喚時 3枚オープン→別名「樹魔」スピリット1枚手札・残り破棄
    const s = game("bs54-023-open-hit")
    s.players.p1.deck = [C023, T_JUMU, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    s.players.p1.hand = [C023]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "023-e1: 召喚して3枚オープン")
    assert(s.players.p1.hand.includes(T_JUMU) && s.players.p1.hand.length === 1, "023-e1 動く: 別名樹魔スピリット1枚を手札へ")
    assert(s.players.p1.trashCards.includes(C023) && s.players.p1.trashCards.includes(VANILLA), "023-e1 動く: 同名と非樹魔は破棄")

    // 動かない：同名ワーズワースと非樹魔のみなら0枚回収で3枚とも破棄
    const sMiss = game("bs54-023-open-miss")
    sMiss.players.p1.deck = [C023, VANILLA, LEAF_JAMMER, ...Array.from({ length: 10 }, () => VANILLA)]
    sMiss.players.p1.hand = [C023]
    assert(act(sMiss, "p1", { type: "summon", handIndex: 0 }) === null, "023-e1: 該当なし3枚オープン")
    assert(sMiss.players.p1.hand.length === 0 && sMiss.players.p1.trashCards.length === 3, "023-e1 動かない: 同名・非樹魔は回収されず3枚破棄")

    // 対話あり：任意オープンを断ればデッキは減らない
    const sOpt = game("bs54-023-open-decline", true)
    sOpt.players.p1.deck = [T_JUMU, VANILLA, VANILLA, VANILLA]
    sOpt.players.p1.hand = [C023]
    assert(act(sOpt, "p1", { type: "summon", handIndex: 0 }) === null, "023-e1 対話召喚")
    assert(sOpt.pendingChoice !== null, "023-e1 対話あり: 任意実行の確認が出る")
    assert(handleAction(sOpt, "p1", { type: "resolveChoice" }) === null, "023-e1: オープンを断る")
    assert(sOpt.players.p1.deck.length === 4 && sOpt.players.p1.trashCards.length === 0, "023-e1 動かない: 断ればデッキは減らない")
}
{
    // 6-2: Lv2 自分アタックステップ開始時 自己疲労→トラッシュの「ジャマー」マジック1枚回収
    const s = game("bs54-023-step-ok")
    const ww = putOnField(s, "p1", C023, 3) // Lv2
    s.players.p1.trashCards = [LEAF_JAMMER, FLASH_MAGIC]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "023-e2: アタックステップへ")
    assert(ww.isRested, "023-e2 動く: 自身が疲労する")
    assert(s.players.p1.hand.includes(LEAF_JAMMER) && !s.players.p1.hand.includes(FLASH_MAGIC), "023-e2 動く: トラッシュのジャマーマジック1枚回収")

    // 動かない：Lv1／すでに疲労中／トラッシュに対象なし
    const sNg = game("bs54-023-step-ng")
    const wwLv1 = putOnField(sNg, "p1", C023, 1) // Lv1
    const wwRest = putOnField(sNg, "p1", C023, 3)
    wwRest.isRested = true
    sNg.players.p1.trashCards = [LEAF_JAMMER]
    assert(act(sNg, "p1", { type: "nextPhase" }) === null, "023-e2: Lv1と疲労中のみでアタックステップへ")
    assert(!wwLv1.isRested && sNg.players.p1.hand.length === 0, "023-e2 動かない: Lv1・疲労中では回収しない")

    const sNoTarget = game("bs54-023-step-notarget")
    const wwNo = putOnField(sNoTarget, "p1", C023, 3)
    sNoTarget.players.p1.trashCards = [FLASH_MAGIC]
    assert(act(sNoTarget, "p1", { type: "nextPhase" }) === null, "023-e2: ジャマーなしでアタックステップへ")
    assert(!wwNo.isRested && sNoTarget.players.p1.hand.length === 0, "023-e2 動かない: 対象なしでは疲労せず不発")
}

// =========================================================================
// 7. BS54-026 甲殻騎士ポルテリー
// =========================================================================
console.log("=== 7. BS54-026 甲殻騎士ポ��テリー ===")
{
    // 7-1: 全員「殻人」の間、創界神アレスと回復中の自身は相手の効果を受けない
    const s = game("bs54-026-immune")
    const port = putOnField(s, "p1", C026, 1)
    putOnField(s, "p1", KAKUJIN, 1)
    const ares = putOnField(s, "p1", ARES, 2)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_MAGIC_DESTROY, T_MAGIC_GW_REMOVE]
    // ポルテリーは回復中・全員殻人→破壊マジック対象にできず、創界神コア除去も効かない
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: port.instanceId }) !== null, "026-e1b 動く: 回復中のポルテリーは相手効果の対象にできない")
    assert(onField(s, "p1", port.instanceId), "026-e1b 動く: 回復中のポルテリーは場に残る")
    assert(act(s, "p2", { type: "castMagic", handIndex: 1, timing: "flash" }) === null, "026-e1a: 創界神アレスへ相手コア除去")
    assert(ares.cores === 2, "026-e1a 動く: 全員殻人の間、創界神アレスは相手効果を受けない")

    // ポルテリー疲労→自身の耐性のみ失効、アレスの耐性は維持
    port.isRested = true
    s.players.p2.hand = [T_MAGIC_GW_REMOVE, T_MAGIC_DESTROY]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "026-e1a: 疲労中にアレスへコア除去")
    assert(ares.cores === 2, "026-e1a 動く: ポルテリーが疲労してもアレスの耐性は維持")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: port.instanceId }) === null, "026-e1b: 疲労中ポルテリーへ破壊マジック")
    assert(!onField(s, "p1", port.instanceId), "026-e1b 動かない: 疲労すると自身の耐性は失効")

    // 非殻人スピリットが場にいると両方失効
    const sMix = game("bs54-026-mixed")
    const port2 = putOnField(sMix, "p1", C026, 1)
    putOnField(sMix, "p1", VANILLA, 1) // 非殻人
    const ares2 = putOnField(sMix, "p1", ARES, 2)
    sMix.turnPlayer = "p2"
    sMix.priorityPlayer = "p2"
    sMix.players.p2.hand = [T_MAGIC_GW_REMOVE, T_MAGIC_DESTROY]
    assert(act(sMix, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "026-e1a: 非殻人ありでアレスへコア除去")
    assert(ares2.cores === 1, "026-e1a 動かない: 非殻人がいるとアレスの耐性失効")
    assert(act(sMix, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: port2.instanceId }) === null, "026-e1b: 非殻人ありでポルテリーへ破壊")
    assert(!onField(sMix, "p1", port2.instanceId), "026-e1b 動かない: 非殻人がいると自身の耐性も失効")
}
{
    // 7-2: Lv2アタック時 殻人数ぶん相手スピリット疲労（Lv1・相手アルティメットは不可）
    const s = game("bs54-026-exhaust")
    const portLv1 = putOnField(s, "p1", C026, 1)
    const portLv2 = putOnField(s, "p1", C026, 3)
    putOnField(s, "p1", KAKUJIN, 1) // 殻人計3体
    const o1 = putOnField(s, "p2", VANILLA, 1)
    const o2 = putOnField(s, "p2", VANILLA, 1)
    const o3 = putOnField(s, "p2", VANILLA, 1)
    const oUlt = putOnField(s, "p2", T_ULT_VANILLA, 1)
    s.phase = "attack"

    assert(act(s, "p1", { type: "attack", instanceId: portLv1.instanceId }) === null, "026: Lv1アタック")
    assert(!o1.isRested && !o2.isRested && !o3.isRested, "026-e2 動かない: Lv1では不発")
    endBattle(s)

    assert(act(s, "p1", { type: "attack", instanceId: portLv2.instanceId }) === null, "026-e2: Lv2アタック")
    assert(o1.isRested && o2.isRested && o3.isRested, "026-e2 動く: 殻人3体で相手スピリット3体を疲労")
    assert(!oUlt.isRested, "026-e2 動かない: 相手アルティメットは疲労しない")
}

// =========================================================================
// 8. BS54-029 大樹獣カルマ・カラマ
// =========================================================================
console.log("=== 8. BS54-029 大樹獣カルマ・カラマ ===")
{
    // 8-1: 召喚時ボイドからコア2個を緑1色スピリットに置く（対話ありで2体に1個ずつ配分可・多色不可）
    const s = game("bs54-029-summon-spread", true)
    const grnMono = putOnField(s, "p1", T_JUMU, 1)
    const grnMulti = putOnField(s, "p1", T_GREEN_MULTI, 1)
    s.players.p1.hand = [C029]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "029-e1: 対話召喚")
    const karma = s.players.p1.field.spirits.find((i) => i.cardId === C029)!
    assert(s.pendingChoice !== null, "029-e1 対話あり: 置き先選択が出る")
    assert(!s.pendingChoice!.candidates.includes(grnMulti.instanceId), "029-e1 動かない: 緑赤の多色スピリットは候補に入らない")
    assert(s.pendingChoice!.candidates.includes(grnMono.instanceId) && s.pendingChoice!.candidates.includes(karma.instanceId), "029-e1 動く: 緑1色2体が候補")
    // 1個目を grnMono、2個目を karma に分けて置く
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: grnMono.instanceId }) === null, "029-e1: 1個目を別緑1色へ")
    assert(s.pendingChoice !== null, "029-e1: 2個目の選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: karma.instanceId }) === null, "029-e1: 2個目を自身へ")
    assert(grnMono.cores === 2 && karma.cores === 2 && grnMulti.cores === 1, "029-e1 動く: 2体に1個ずつ分けて置けた")
}
{
    // 8-2: アタック時ボイドからコア1個を緑1色スピリットに置く（多色不可）
    const s = game("bs54-029-attack-core", true)
    const karma = putOnField(s, "p1", C029, 1)
    const grnMulti = putOnField(s, "p1", T_GREEN_MULTI, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: karma.instanceId }) === null, "029-e2: アタック")
    // 緑1色は karma だけなので自動で1個置かれ、多色には置かれない
    assert(karma.cores === 2 && grnMulti.cores === 1, "029-e2 動く/動かない: 緑1色に1個、多色には置けない")
}
{
    // 8-3: Lv2・Lv3アタックで相手ライフ減少時、樹魔3体につき相手ライフ2個をトラッシュへ
    const s3 = game("bs54-029-lifecrush-3")
    const karma = putOnField(s3, "p1", C029, 3) // Lv2 (樹魔1)
    putOnField(s3, "p1", T_JUMU, 1) // 樹魔2
    putOnField(s3, "p1", T_JUMU, 1) // 樹魔3
    s3.players.p2.life = 5
    s3.players.p2.trashCores = 0
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: karma.instanceId }) === null, "029-e3: 樹魔3体でアタック")
    finishFlash(s3)
    assert(act(s3, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(s3.players.p2.life === 2 && s3.players.p2.trashCores === 2, `029-e3 動く: 樹魔3体で追加2個トラッシュ (life=${s3.players.p2.life}, trashCores=${s3.players.p2.trashCores})`)

    // 樹魔6体なら追加4個トラッシュへ
    const s6 = game("bs54-029-lifecrush-6")
    const karma6 = putOnField(s6, "p1", C029, 3)
    for (let i = 0; i < 5; i++) putOnField(s6, "p1", T_JUMU, 1)
    s6.players.p2.life = 6
    s6.players.p2.trashCores = 0
    s6.phase = "attack"
    assert(act(s6, "p1", { type: "attack", instanceId: karma6.instanceId }) === null, "029-e3: 樹魔6体でアタック")
    finishFlash(s6)
    assert(act(s6, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(s6.players.p2.life === 1 && s6.players.p2.trashCores === 4, `029-e3 動く: 樹魔6体で追加4個トラッシュ (life=${s6.players.p2.life}, trashCores=${s6.players.p2.trashCores})`)

    // 動かない：樹魔2体以下・Lv1・ブロックされたとき
    const s2 = game("bs54-029-lifecrush-2")
    const karma2 = putOnField(s2, "p1", C029, 3)
    putOnField(s2, "p1", T_JUMU, 1) // 計2体
    s2.players.p2.life = 5
    s2.players.p2.trashCores = 0
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: karma2.instanceId }) === null, "029-e3: 樹魔2体アタック")
    finishFlash(s2)
    assert(act(s2, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(s2.players.p2.life === 4 && s2.players.p2.trashCores === 0, "029-e3 動かない: 樹魔2体以下では追加0個")

    const sLv1 = game("bs54-029-lifecrush-lv1")
    const karma1 = putOnField(sLv1, "p1", C029, 1) // Lv1 (アタック時e2で+1されて2個だがLv2は3個なのでLv1維持)
    putOnField(sLv1, "p1", T_JUMU, 1)
    putOnField(sLv1, "p1", T_JUMU, 1)
    sLv1.players.p2.life = 5
    sLv1.players.p2.trashCores = 0
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: karma1.instanceId }) === null, "029-e3: Lv1アタック")
    finishFlash(sLv1)
    assert(act(sLv1, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(sLv1.players.p2.life === 4 && sLv1.players.p2.trashCores === 0, "029-e3 動かない: Lv1では不発")

    // ブロックされてライフが減らなければ不発
    const sBlk = game("bs54-029-lifecrush-blocked")
    const karmaB = putOnField(sBlk, "p1", C029, 3)
    putOnField(sBlk, "p1", T_JUMU, 1)
    putOnField(sBlk, "p1", T_JUMU, 1)
    const oppBlk = putOnField(sBlk, "p2", VANILLA, 1)
    sBlk.players.p2.life = 5
    sBlk.players.p2.trashCores = 0
    sBlk.phase = "attack"
    assert(act(sBlk, "p1", { type: "attack", instanceId: karmaB.instanceId }) === null, "029-e3: 樹魔3体アタック(ブロックされる)")
    finishFlash(sBlk)
    assert(act(sBlk, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "p2ブロック")
    endBattle(sBlk)
    assert(sBlk.players.p2.life === 5 && sBlk.players.p2.trashCores === 0, "029-e3 動かない: ブロックされてライフ減少なしでは不発")
}

// =========================================================================
// 9. BS54-030 黒き刃のジャガーディウス（Q8506）
// =========================================================================
console.log("=== 9. BS54-030 黒き刃のジャガーディウス ===")
{
    // 9-1: 相手スピリット召喚時・手札4枚・カウント2以下 → 無償召喚＋1枚ランダム破棄
    const s = game("bs54-030-burst-c2")
    s.players.p1.burst = C030
    s.players.p1.count = 2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_SP_ONSUMMON, VANILLA, VANILLA, VANILLA] // 召喚で手札3→召喚時1ドローで4枚
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "030-e1(Q8506): 相手スピリット召喚時")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C030), "030-e1 動く: 無償召喚される")
    assert(s.players.p2.hand.length === 3 && s.players.p2.trashCards.length === 1, `030-e1 動く: カウント2以下・手札4枚で1枚破棄 (hand=${s.players.p2.hand.length})`)

    // 9-2: 相手アルティメット召喚時・手札4枚・カウント3以上 → 無償召喚＋2枚ランダム破棄
    const s3 = game("bs54-030-burst-c3")
    s3.players.p1.burst = C030
    s3.players.p1.count = 3
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    putOnField(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [T_ULT_ONSUMMON, VANILLA, VANILLA, VANILLA] // 召喚で3→1ドローで4枚
    assert(act(s3, "p2", { type: "summon", handIndex: 0 }) === null, "030-e1: 相手アルティメット召喚時")
    assert(s3.players.p1.field.spirits.some((i) => i.cardId === C030), "030-e1 動く: アルティメット召喚時でも発動・無償召喚")
    assert(s3.players.p2.hand.length === 2 && s3.players.p2.trashCards.length === 2, `030-e1 動く: カウント3以上で2枚破棄 (hand=${s3.players.p2.hand.length})`)

    // 動かない：相手手札3枚以下では破棄しない／ブレイヴの召喚時では発動しない
    const sLow = game("bs54-030-burst-lowhand")
    sLow.players.p1.burst = C030
    sLow.players.p1.count = 3
    sLow.turnPlayer = "p2"
    sLow.priorityPlayer = "p2"
    sLow.players.p2.hand = [T_SP_ONSUMMON, VANILLA, VANILLA] // 召喚で2→1ドローで3枚
    assert(act(sLow, "p2", { type: "summon", handIndex: 0 }) === null, "030-e1: 相手手札3枚で召喚")
    assert(sLow.players.p1.field.spirits.some((i) => i.cardId === C030), "030-e1: 召喚はされる")
    assert(sLow.players.p2.hand.length === 3 && sLow.players.p2.trashCards.length === 0, "030-e1 動かない: 手札3枚以下では破棄しない")

    const sBrv = game("bs54-030-burst-brave")
    sBrv.players.p1.burst = C030
    sBrv.turnPlayer = "p2"
    sBrv.priorityPlayer = "p2"
    sBrv.players.p2.hand = [T_BRAVE_ONSUMMON]
    assert(act(sBrv, "p2", { type: "summon", handIndex: 0 }) === null, "相手ブレイヴ召喚")
    assert(sBrv.players.p1.burst === C030, "030-e1 動かない: ブレイヴの召喚時では発動しない")
}
{
    // 9-3: Lv2アタック/ブロック時 ターン1回回復
    const s = game("bs54-030-refresh")
    const jagLv1 = putOnField(s, "p1", C030, 1)
    const jagLv2 = putOnField(s, "p1", C030, 3)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: jagLv1.instanceId }) === null, "030: Lv1アタック")
    assert(jagLv1.isRested, "030-e2a 動かない: Lv1では回復しない")
    endBattle(s)

    assert(act(s, "p1", { type: "attack", instanceId: jagLv2.instanceId }) === null, "030-e2a: Lv2 1回目アタック")
    assert(!jagLv2.isRested, "030-e2a 動く: 1回目アタックで回復")
    endBattle(s)

    assert(act(s, "p1", { type: "attack", instanceId: jagLv2.instanceId }) === null, "030-e2a: Lv2 2回目アタック")
    assert(jagLv2.isRested, "030-e2a 動かない: 同ターン2回目は回復しない")

    // ブロック時（e2b）
    const sBlk = game("bs54-030-blk-refresh")
    const jagB = putOnField(sBlk, "p1", C030, 3)
    const oppA = putOnField(sBlk, "p2", VANILLA, 1)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    sBlk.phase = "attack"
    assert(act(sBlk, "p2", { type: "attack", instanceId: oppA.instanceId }) === null, "p2アタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p1", { type: "block", instanceId: jagB.instanceId }) === null, "030-e2b: Lv2ブロック")
    assert(!jagB.isRested, "030-e2b 動く: ブロック時に1回回復")
}

// =========================================================================
// 10. BS54-035 スノーフレークサーベル（Q8511）
// =========================================================================
console.log("=== 10. BS54-035 スノーフレークサーベル ===")
{
    // 10-1: 相手の破壊・バトル破壊・バウンスでデッキ上5枚除外して疲労状態で残る（合体ブレイヴ維持）
    const s = game("bs54-035-leave-ok")
    const sf = putOnField(s, "p1", C035, 1)
    const brv = putOnField(s, "p1", T_BRAVE_ONSUMMON, 1)
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: brv.instanceId, hostInstanceId: sf.instanceId }) === null, "035: ブレイヴ合体")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_MAGIC_DESTROY, T_MAGIC_BOUNCE]
    const deck0 = s.players.p1.deck.length

    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sf.instanceId }) === null, "035-e1: 相手破壊マジック")
    assert(onField(s, "p1", sf.instanceId) && sf.isRested && (sf.braveRefs?.length ?? 0) === 1, "035-e1 動く: 相手破壊に対し疲労状態で残り合体ブレイヴも維持")
    assert(s.players.p1.deck.length === deck0 - 5 && s.players.p1.excludedCards.length === 5, "035-e1 動く: デッキ上5枚がゲームから除外される")

    // バウンスでも残る
    sf.isRested = false
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sf.instanceId }) === null, "035-e1: 相手バウンスマジック")
    assert(onField(s, "p1", sf.instanceId) && sf.isRested && s.players.p1.excludedCards.length === 10, "035-e1 動く: 相手バウンスでも5枚除外して疲労状態で残る")

    // バトル破壊でも残る
    const sBat = game("bs54-035-battle-destroy")
    const sfBat = putOnField(sBat, "p1", C035, 1) // BP5000
    const oppBig = putOnField(sBat, "p2", T_BP10000, 1) // BP10000
    sBat.phase = "attack"
    assert(act(sBat, "p1", { type: "attack", instanceId: sfBat.instanceId }) === null, "035-e1: バトルでアタック")
    finishFlash(sBat)
    assert(act(sBat, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "p2 BP10000でブロック")
    endBattle(sBat)
    assert(onField(sBat, "p1", sfBat.instanceId) && sfBat.isRested && sBat.players.p1.excludedCards.length === 5, "035-e1 動く: バトル破壊でも5枚除外して疲労状態で残る")

    // 動かない（Q8511）：消滅時はデッキも減らず残れない
    const sVan = game("bs54-035-vanish")
    const sfV = putOnField(sVan, "p1", C035, 1)
    sVan.turnPlayer = "p2"
    sVan.priorityPlayer = "p2"
    sVan.players.p2.hand = [T_MAGIC_VANISH]
    const dVan = sVan.players.p1.deck.length
    assert(act(sVan, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sfV.instanceId }) === null, "035-e1(Q8511): 相手コア除去で消滅")
    assert(!onField(sVan, "p1", sfV.instanceId) && sVan.players.p1.deck.length === dVan && sVan.players.p1.excludedCards.length === 0, "035-e1(Q8511) 動かない: 消滅時は5枚除外もできず残れない")

    // 動かない：デッキ4枚以下では使えない
    const sShort = game("bs54-035-short-deck")
    const sfS = putOnField(sShort, "p1", C035, 1)
    sShort.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    sShort.turnPlayer = "p2"
    sShort.priorityPlayer = "p2"
    sShort.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(sShort, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sfS.instanceId }) === null, "035-e1: デッキ4枚で相手破壊")
    assert(!onField(sShort, "p1", sfS.instanceId) && sShort.players.p1.deck.length === 4 && sShort.players.p1.excludedCards.length === 0, "035-e1 動かない: デッキ4枚以下では除外できず残れない")

    // 動かない：自分の効果による破壊では使えない
    const sSelf = game("bs54-035-self-destroy")
    const sfSelf = putOnField(sSelf, "p1", C035, 1)
    sSelf.players.p1.hand = [T_MAGIC_SELF_DESTROY]
    assert(act(sSelf, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sfSelf.instanceId }) === null, "035-e1: 自分の効果で破壊")
    assert(!onField(sSelf, "p1", sfSelf.instanceId) && sSelf.players.p1.excludedCards.length === 0, "035-e1 動かない: 自分の効果による破壊では残れない")
}
{
    // 10-2: Lv2自分アタックステップ、自身または「醒皇」アタック中にお互いの手札/手元マジック/【アクセル】コスト+5
    // 併せて shared/rules/bp.ts 修正検証：自身に「醒皇」が付与されていても二重加算されず+5
    const s = game("bs54-035-costmod")
    const sfLv2 = putOnField(s, "p1", C035, 3) // Lv2
    const seiou = putOnField(s, "p1", LUCIFELD, 1) // 醒皇
    const other = putOnField(s, "p1", VANILLA, 1) // 非醒皇
    const magicCard = getCard(FLASH_MAGIC)
    const accelCard = getCard(ACCEL)
    const accelDef = accelCard.effects.find((e): e is Extract<CardData["effects"][number], { kind: "handActivated" }> => e.kind === "handActivated")!
    if (!("pay" in accelDef.cost)) throw new Error("accel pay missing")
    const accelPay = accelDef.cost.pay
    const accelRed = accelDef.cost.reduction ?? []
    const baseP1Magic = effectiveCost(s, "p1", magicCard)
    const baseP2Magic = effectiveCost(s, "p2", magicCard)
    const baseP1Accel = handAbilityEffectiveCost(s, "p1", accelPay, accelRed, accelCard, "hand", "accel")
    const baseP2AccelTega = handAbilityEffectiveCost(s, "p2", accelPay, accelRed, accelCard, "tegamoto", "accel")
    s.phase = "attack"

    // 非醒皇アタック中は+0
    assert(act(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "035: 非醒皇アタック")
    assert(effectiveCost(s, "p1", magicCard) === baseP1Magic && effectiveCost(s, "p2", magicCard) === baseP2Magic, "035-e2 動かない: 非醒皇アタック中は+0")
    endBattle(s)

    // 自身アタック中：お互いの手札/手元マジック・アクセルが+5（トラッシュは+0）
    assert(act(s, "p1", { type: "attack", instanceId: sfLv2.instanceId }) === null, "035-e2a: 自身アタック")
    assert(effectiveCost(s, "p1", magicCard) === baseP1Magic + 5, "035-e2a 動く: 自分手札マジック+5")
    assert(effectiveCost(s, "p2", magicCard) === baseP2Magic + 5, "035-e2a 動く: 相手手札マジック+5")
    assert(effectiveCost(s, "p1", magicCard, false, [], false, false, false, "tegamoto") === baseP1Magic + 5, "035-e2a 動く: 手元マジック+5")
    assert(effectiveCost(s, "p1", magicCard, false, [], false, false, false, "trash") === baseP1Magic, "035-e2a 動かない: トラッシュマジックには掛からない")
    assert(handAbilityEffectiveCost(s, "p1", accelPay, accelRed, accelCard, "hand", "accel") === baseP1Accel + 5, "035-e2a 動く: 自分手札アクセル+5")
    assert(handAbilityEffectiveCost(s, "p2", accelPay, accelRed, accelCard, "tegamoto", "accel") === baseP2AccelTega + 5, "035-e2a 動く: 相手手元アクセル+5")
    endBattle(s)

    // 他の「醒皇」アタック中も+5（e2b）
    assert(act(s, "p1", { type: "attack", instanceId: seiou.instanceId }) === null, "035-e2b: 醒皇アタック")
    assert(effectiveCost(s, "p2", magicCard) === baseP2Magic + 5, "035-e2b 動く: 他の醒皇アタック中も+5")
    endBattle(s)

    // Lv1では不発
    const sLv1 = game("bs54-035-lv1")
    const sfLv1 = putOnField(sLv1, "p1", C035, 1)
    const baseLv1 = effectiveCost(sLv1, "p2", magicCard)
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: sfLv1.instanceId }) === null, "035: Lv1アタック")
    assert(effectiveCost(sLv1, "p2", magicCard) === baseLv1, "035-e2 動かない: Lv1では不発")

    // 自身に「醒皇」付与して自身がアタックしても二重加算されず+5（bp.ts excludeSelf 修正確認）
    const sDup = game("bs54-035-no-double")
    const sfDup = putOnField(sDup, "p1", C035, 3)
    putOnField(sDup, "p1", T_SEIOU_GRANT, 0) // 自分の全スピリットに「醒皇」付与
    const baseDup = effectiveCost(sDup, "p2", magicCard)
    sDup.phase = "attack"
    assert(act(sDup, "p1", { type: "attack", instanceId: sfDup.instanceId }) === null, "035-e2a/e2b: 醒皇付与された自身でアタック")
    assert(effectiveCost(sDup, "p2", magicCard) === baseDup + 5, `035-e2 動く: 自身に醒皇付与時も二重加算せず+5 (実際=${effectiveCost(sDup, "p2", magicCard) - baseDup})`)
}

// =========================================================================
// 11. BS54-036 ワルキューレ・スリマ
// =========================================================================
console.log("=== 11. BS54-036 ワルキューレ・スリマ ===")
{
    // 11-1: 召喚時ボイドから1個ずつ自身と他の機人/氷姫1体に置く
    const s = game("bs54-036-summon-pair")
    const kijin = putOnField(s, "p1", T_KIJIN, 1)
    const other = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C036]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "036-e1: 他の機人がいる状態で召喚")
    const slima = s.players.p1.field.spirits.find((i) => i.cardId === C036)!
    assert(slima.cores === 2 && kijin.cores === 2 && other.cores === 1, "036-e1 動く: 自身と別機人に1個ずつ")

    // 他に機人/氷姫がいなければ自身に1個だけ（自身に2個は不可）
    const sAlone = game("bs54-036-summon-alone")
    const otherA = putOnField(sAlone, "p1", VANILLA, 1)
    sAlone.players.p1.hand = [C036]
    assert(act(sAlone, "p1", { type: "summon", handIndex: 0 }) === null, "036-e1: 他に機人/氷姫なしで召喚")
    const slimaA = sAlone.players.p1.field.spirits.find((i) => i.cardId === C036)!
    assert(slimaA.cores === 2 && otherA.cores === 1, "036-e1 動かない: 自身に2個は置けず自身1個のみ・非機人にも置かない")

    // 氷姫も対象
    const sHime = game("bs54-036-summon-hime")
    const hime = putOnField(sHime, "p1", T_HIME, 1)
    sHime.players.p1.hand = [C036]
    assert(act(sHime, "p1", { type: "summon", handIndex: 0 }) === null, "036-e1: 氷姫がいる状態で召喚")
    assert(hime.cores === 2, "036-e1 動く: 氷姫にも1個置かれる")
}
{
    // 11-2: 相手スピリット/ネクサスの効果を受けない（マジック/ブレイヴ/アルティメットは受ける）
    const s = game("bs54-036-immune")
    const slima = putOnField(s, "p1", C036, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [T_SP_DESTROYER, T_NEX_DESTROYER]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "036-e2: 相手スピリット破壊効果")
    assert(onField(s, "p1", slima.instanceId), "036-e2 動く: 相手スピリットの効果を受けない")
    // ネクサス効果（fireTrigger経由で検証）
    const oppNex = putOnField(s, "p2", T_NEX_DESTROYER, 0)
    fireTrigger(s, "p2", oppNex, "onSummon")
    assert(onField(s, "p1", slima.instanceId), "036-e2 動く: 相手ネクサスの効果を受けない")

    // マジック・アルティメット・ブレイヴの効果は受ける
    const sMag = game("bs54-036-hit-magic")
    const slM = putOnField(sMag, "p1", C036, 1)
    sMag.turnPlayer = "p2"
    sMag.priorityPlayer = "p2"
    sMag.players.p2.hand = [T_MAGIC_DESTROY]
    assert(act(sMag, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: slM.instanceId }) === null, "036-e2: 相手マジック")
    assert(!onField(sMag, "p1", slM.instanceId), "036-e2 動かない: 相手マジックの効果は受ける")

    const sUlt = game("bs54-036-hit-ult")
    const slU = putOnField(sUlt, "p1", C036, 1)
    sUlt.turnPlayer = "p2"
    sUlt.priorityPlayer = "p2"
    putOnField(sUlt, "p2", VANILLA, 1)
    sUlt.players.p2.hand = [T_ULT_DESTROYER]
    assert(act(sUlt, "p2", { type: "summon", handIndex: 0 }) === null, "036-e2: 相手アルティメット")
    assert(!onField(sUlt, "p1", slU.instanceId), "036-e2 動かない: 相手アルティメットの効果は受ける")

    const sBrv = game("bs54-036-hit-brv")
    const slB = putOnField(sBrv, "p1", C036, 1)
    sBrv.turnPlayer = "p2"
    sBrv.priorityPlayer = "p2"
    sBrv.players.p2.hand = [T_BRV_DESTROYER]
    assert(act(sBrv, "p2", { type: "summon", handIndex: 0 }) === null, "036-e2: 相手ブレイヴ")
    assert(!onField(sBrv, "p1", slB.instanceId), "036-e2 動かない: 相手ブレイヴの効果は受ける")
}
{
    // 11-3: Lv2・Lv3 相手アタックステップ・フラッシュでターン1回回復
    const s = game("bs54-036-flash-refresh")
    const slLv1 = putOnField(s, "p1", C036, 1)
    const slLv2 = putOnField(s, "p1", C036, 2)
    slLv1.isRested = true
    slLv2.isRested = true
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック")
    assert((s.priorityPlayer as PlayerId) === "p1", "p1フラッシュ")

    // Lv1では使えない
    assert(act(s, "p1", { type: "activateAbility", instanceId: slLv1.instanceId, effectId: "BS54-036-e3" }) !== null, "036-e3 動かない: Lv1では不可")
    // Lv2で1回回復できる
    assert(act(s, "p1", { type: "activateAbility", instanceId: slLv2.instanceId, effectId: "BS54-036-e3" }) === null, "036-e3 動く: 相手アタックステップフラッシュで回復")
    assert(!slLv2.isRested, "036-e3 動く: 回復状態になる")
    // 同ターン2回目は不可
    slLv2.isRested = true
    handleAction(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: slLv2.instanceId, effectId: "BS54-036-e3" }) !== null, "036-e3 動かない: 同ターン2回目は不可")

    // 自分アタックステップでは不可
    const sOwn = game("bs54-036-own-flash")
    const slO = putOnField(sOwn, "p1", C036, 2)
    slO.isRested = true
    const myAtk = putOnField(sOwn, "p1", VANILLA, 1)
    sOwn.phase = "attack"
    assert(act(sOwn, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "p1アタック")
    handleAction(sOwn, "p2", { type: "pass" })
    assert(act(sOwn, "p1", { type: "activateAbility", instanceId: slO.instanceId, effectId: "BS54-036-e3" }) !== null, "036-e3 動かない: 自分アタックステップでは不可")
}

summary()
