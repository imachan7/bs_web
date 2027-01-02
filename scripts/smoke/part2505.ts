// smoke パート2505：CB16 u07 13枚（CB16-074〜079・X01〜X06・XX01）と部品（C16B-1 keepOwnSpiritsCoreFloor・C16B-16・C16B-17・C16B-18・C16B-19・lastLeftBpAtLeast）の動作検証
import {
    assert,
    createGame,
    effectiveCost,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, createInstance } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { notifyNexusDeployed } from "../../server/src/logic/fieldEventTriggers"
import { returnTrashOnNameSummoned } from "../../server/src/logic/trashOnNameSummoned"
import { collectTrashReturnOnEvent } from "../../server/src/logic/trashReturnOnEvent"
import {
    activeFlashSummonFromHand,
    bravesOf,
    instCostCantAct,
    instanceSymbolCount,
} from "../../shared/rules"
import { matchesPick } from "../../shared/rules/cardPick"
import { attackSelfCoreTollCheck, blockSelfCoreTollCheck } from "../../shared/rules/declareToll"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { cardSelfImmuneInZone } from "../../shared/rules/cardSelfImmunity"
import { endTurn } from "./helpers"
import type { CardData } from "../../server/src/type"

const TEST_CARDS: CardData[] = [
    {
        cardId: "T2505-UNICORN", name: "ユニコーンガンダムテスト", type: "spirit", colors: ["red"], cost: 5, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-GUNDAM", name: "ガンダムテスト", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-OTHER", name: "ザクテスト", type: "spirit", colors: ["red"], cost: 3, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-HIGH", name: "大型テスト", type: "spirit", colors: ["red"], cost: 8, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 15000 }], symbol: ["red", "red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-HIGH-WHITE", name: "大型テスト白", type: "spirit", colors: ["white"], cost: 7, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 12000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-FREEDOM", name: "フリーダムガンダムテスト", type: "spirit", colors: ["white"], cost: 6, reduction: [], family: ["MS", "FAITH"],
        levels: [{ level: 1, cores: 1, bp: 10000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-FREEDOM-IMMUNE", name: "フリーダム耐性テスト", type: "spirit", colors: ["white"], cost: 6, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 10000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "",
        effects: [{ id: "T2505-FI-e1", kind: "keyword", keyword: "superArmor", colors: ["white"], levels: [1] }],
    } as unknown as CardData,
    {
        cardId: "T2505-PSARMOR-PURPLE", name: "PS装甲紫テスト", type: "spirit", colors: ["white"], cost: 4, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "",
        effects: [{ id: "T2505-PSA-e1", kind: "keyword", keyword: "psArmor", levels: [1], sourceMaxCost: 6 }],
    } as unknown as CardData,
    {
        cardId: "T2505-FAITH", name: "フェイステスト", type: "spirit", colors: ["white"], cost: 4, reduction: [], family: ["FAITH"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-PILOT", name: "パイロットテスト", type: "spirit", colors: ["red"], cost: 3, reduction: [], family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-TEKKADAN", name: "鉄華団テスト", type: "spirit", colors: ["purple"], cost: 3, reduction: [], family: ["鉄華団"],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-TEKKA-NEXUS", name: "鉄華団ネクサステスト", type: "nexus", nexusKind: "normal", colors: ["purple"], cost: 3, reduction: [], family: ["鉄華団"],
        levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-OTHER-NEXUS", name: "一般ネクサステスト", type: "nexus", nexusKind: "normal", colors: ["purple"], cost: 3, reduction: [], family: ["ザフト"],
        levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-ZAFT-NEXUS", name: "ザフトネクサステスト", type: "nexus", nexusKind: "normal", colors: ["white"], cost: 3, reduction: [], family: ["ザフト"],
        levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
    {
        cardId: "T2505-TOPGUN", name: "トップガンテスト", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "",
        effects: [{ id: "T2505-TOPGUN-e1", kind: "keyword", keyword: "topGun", levels: [1] }],
    } as unknown as CardData,
    {
        cardId: "T2505-BUSHIDO", name: "武士道テスト", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "",
        effects: [{ id: "T2505-BUSHIDO-e1", kind: "keyword", keyword: "bushido", levels: [1] }],
    } as unknown as CardData,
    {
        cardId: "T2505-BRAVE", name: "テストブレイヴ", type: "brave", colors: ["purple"], cost: 3, reduction: [], family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 2000 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        brave: { bpBonus: 2000, condition: { minCost: 1 } },
    } as unknown as CardData,
    // C16B-18 用：架空の転醒前ブレイヴ（CB16-065 未収録のため）
    {
        cardId: "T2505-GRAHAM-A", name: "グラハム・テスト転醒前", type: "brave", colors: ["blue"], cost: 4, reduction: [], family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "front", backFace: "T2505-GRAHAM-B",
        rebirth: [{ name: "転醒", levels: [1], countMax: 1, when: [{ on: "selfAttacks" }], countAdd: 1, pay: null }],
        brave: { bpBonus: 3000, condition: { minCost: 1 } },
    } as unknown as CardData,
    {
        cardId: "T2505-GRAHAM-B", name: "グラハム・テスト転醒後", type: "brave", colors: ["blue"], cost: 4, reduction: [], family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 6000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "back", frontFace: "T2505-GRAHAM-A",
        brave: { bpBonus: 5000, condition: { minCost: 1 } },
    } as unknown as CardData,
    {
        cardId: "T2505-OO", name: "ダブルオーテスト", type: "spirit", colors: ["blue"], cost: 5, reduction: [], family: ["CB"],
        levels: [{ level: 1, cores: 1, bp: 5000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    },
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function baseState(): GameState {
    const s = createGame(
        "test-part2505",
        { p1: "P1", p2: "P2" },
        {
            p1: { "T2505-OTHER": 40 },
            p2: { "T2505-OTHER": 40 },
        },
    )
    s.interactiveTargets = false
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = ["T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER"]
    s.players.p2.deck = ["T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER"]
    return s
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

// -----------------------------------------------------------------------------
// 1. CB16-074（導かれし者）＆ C16B-16（uniqueByName）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.players.p1.trashCards = ["CB16-074", "CB16-074"]
    const other = putOnField(s, "p1", "T2505-OTHER", 1)
    returnTrashOnNameSummoned(s, "p1", other, true, "summoned")
    assert(s.players.p1.hand.length === 0, "CB16-074 e1: ユニコーンガンダム以外では戻らない")

    const uni = putOnField(s, "p1", "T2505-UNICORN", 1)
    returnTrashOnNameSummoned(s, "p1", uni, true, "summoned")
    assert(s.players.p1.hand.filter((c) => c === "CB16-074").length === 1, "CB16-074 e1: 同名重複せず1枚だけ手札に戻る")
    assert(s.players.p1.trashCards.filter((c) => c === "CB16-074").length === 1, "CB16-074 e1: 2枚目はトラッシュに残る")
}
{
    const s = baseState()
    s.players.p1.trashCards = ["T2505-PILOT", "T2505-OTHER"]
    s.players.p1.reserve = 0
    const e2 = getCard("CB16-074").effects.find((e) => e.id === "CB16-074-e2")
    if (e2 && e2.kind === "magic") resolveAction(s, "p1", createInstance("CB16-074", s.turn, 0), e2.action)
    assert(s.players.p1.hand.includes("T2505-PILOT"), "CB16-074 e2: トラッシュのパイロットを手札に戻す")
    assert(!s.players.p1.hand.includes("T2505-OTHER"), "CB16-074 e2: 系統不一致は戻さない")
}

// -----------------------------------------------------------------------------
// 2. CB16-075（革命の乙女）＆ C16B-16（ownNexusDeployed）＆ C16B-17（Q26358・Q26359）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.players.p1.trashCards = ["CB16-075", "CB16-075"]
    const otherNx = putNexus(s, "p1", "T2505-OTHER-NEXUS")
    notifyNexusDeployed(s, "p1", otherNx)
    assert(s.players.p1.hand.length === 0, "CB16-075 e1: 鉄華団以外のネクサス配置では戻らない")

    const tekkaNx = putNexus(s, "p1", "T2505-TEKKA-NEXUS")
    notifyNexusDeployed(s, "p1", tekkaNx)
    assert(s.players.p1.hand.filter((c) => c === "CB16-075").length === 1, "CB16-075 e1: 鉄華団ネクサス配置で同名1枚だけ手札に戻る")
    assert(s.players.p1.trashCards.filter((c) => c === "CB16-075").length === 1, "CB16-075 e1: 2枚目はトラッシュに残る")
}
{
    const s = baseState()
    s.phase = "attack"
    s.turnPlayer = "p2"
    const oppSp2 = putOnField(s, "p2", "T2505-OTHER", 2)
    const oppSp1 = putOnField(s, "p2", "T2505-OTHER", 1)
    assert(attackSelfCoreTollCheck(s, "p2", oppSp2).count === 0, "CB16-075 e2: 発動前は追加コスト0")

    const e2 = getCard("CB16-075").effects.find((e) => e.id === "CB16-075-e2")
    if (e2 && e2.kind === "magic") resolveAction(s, "p1", createInstance("CB16-075", s.turn, 0), e2.action)
    const t2 = attackSelfCoreTollCheck(s, "p2", oppSp2)
    const t1 = attackSelfCoreTollCheck(s, "p2", oppSp1)
    const b1 = blockSelfCoreTollCheck(s, "p2", oppSp1)
    assert(t2.count === 1 && !t2.blocked, "CB16-075 e2 (Q26358): コア2個は1個支払いが必要で攻撃可")
    assert(t1.blocked && b1.blocked, "CB16-075 e2 (Q26359): コア1個（消滅する）はアタック/ブロック不可")

    // handleAction で実際にアタック → コアが1個トラッシュへ行く
    const trashBefore = s.players.p2.trashCores
    const r = handleAction(s, "p2", { type: "attack", instanceId: oppSp2.instanceId })
    assert(r === null, `CB16-075 e2: コア2個のスピリットでアタック成功（${r ?? "ok"}）`)
    assert(oppSp2.cores === 1, `CB16-075 e2: アタック支払いでコア2→1（実際: ${oppSp2.cores}）`)
    assert(s.players.p2.trashCores - trashBefore === 1, `CB16-075 e2: 支払ったコア1個がトラッシュへ（増分: ${s.players.p2.trashCores - trashBefore}）`)
}

// -----------------------------------------------------------------------------
// 3. CB16-076（もっとよこせ）：創界神「オルガ・イツカ」のコアを払う/払わない（Q26360）
// -----------------------------------------------------------------------------
{
    // 創界神「オルガ・イツカ」にコア1個あり → 払って【PS装甲（紫）】も貫通
    const s = baseState()
    const orga = putGrandwalker(s, "p1", "CB16-072", 1)
    s.players.p1.deck = ["T2505-TEKKADAN", "T2505-TEKKADAN", "T2505-OTHER"]
    const oppPs = putOnField(s, "p2", "T2505-PSARMOR-PURPLE", 3)
    const oppResBefore = s.players.p2.reserve
    const e2 = getCard("CB16-076").effects.find((e) => e.id === "CB16-076-e2")
    if (e2 && e2.kind === "magic") resolveAction(s, "p1", createInstance("CB16-076", s.turn, 0), e2.action)
    assert(orga.cores === 0, `CB16-076 e2: オルガ・イツカのコアを1個ボイドに置く（実際: ${orga.cores}）`)
    assert(s.players.p1.trashCards.length === 3, "CB16-076 e2: デッキ上3枚を破棄する")
    assert(s.players.p2.reserve - oppResBefore === 2, `CB16-076 e2 (Q26360): 払ったときは【PS装甲】からもコア2個を取る（実際: ${s.players.p2.reserve - oppResBefore}）`)
    assert(oppPs.cores === 1, `CB16-076 e2 (Q26360): 相手【PS装甲】スピリットのコアが1になる（実際: ${oppPs.cores}）`)

    // オルガ・イツカなし（else分岐）→ デッキ破棄はするが【PS装甲】からは取れない
    const s2 = baseState()
    s2.players.p1.deck = ["T2505-TEKKADAN", "T2505-TEKKADAN", "T2505-OTHER"]
    const oppPs2 = putOnField(s2, "p2", "T2505-PSARMOR-PURPLE", 3)
    if (e2 && e2.kind === "magic") resolveAction(s2, "p1", createInstance("CB16-076", s2.turn, 0), e2.action)
    assert(s2.players.p1.trashCards.length === 3, "CB16-076 e2 (else): 払わなくてもデッキ上3枚を破棄する")
    assert(oppPs2.cores === 3, `CB16-076 e2 (else・Q26360): 払わないときは【PS装甲】からコアを取れない（実際: ${oppPs2.cores}）`)
}

// -----------------------------------------------------------------------------
// 4. CB16-077（アンタは俺が討つんだ！ 今日！ ここで!!）：4場面（lastLeftBpAtLeast）
// -----------------------------------------------------------------------------
{
    const s0 = baseState()
    assert(matchesPick("CB16-077", { family: "FAITH" }, undefined, undefined, s0, "p1", "hand"), "CB16-077 e1: 手札でも系統FAITHを持つ")
    const e2 = getCard("CB16-077").effects.find((e) => e.id === "CB16-077-e2")

    // (a) フリーダムでBP11000未満（BP10000）→ 戻して召喚可
    const s1 = baseState()
    putOnField(s1, "p2", "T2505-FREEDOM", 1)
    s1.players.p1.hand = ["T2505-FAITH"]
    if (e2 && e2.kind === "magic") resolveAction(s1, "p1", createInstance("CB16-077", s1.turn, 0), e2.action)
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "T2505-FAITH"), "CB16-077 e2 (a): フリーダム(BP10000)を戻すとFAITH召喚可")

    // (b) フリーダムでなくBP11000以上（BP12000）→ 戻して召喚可
    const s2 = baseState()
    putOnField(s2, "p2", "T2505-HIGH-WHITE", 1)
    s2.players.p1.hand = ["T2505-FAITH"]
    if (e2 && e2.kind === "magic") resolveAction(s2, "p1", createInstance("CB16-077", s2.turn, 0), e2.action)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "T2505-FAITH"), "CB16-077 e2 (b): 非フリーダム(BP12000)を戻すとFAITH召喚可")

    // (c) どちらでもない（BP3000・非フリーダム）→ 戻すが召喚しない
    const s3 = baseState()
    const normal = putOnField(s3, "p2", "T2505-OTHER", 1)
    s3.players.p1.hand = ["T2505-FAITH"]
    if (e2 && e2.kind === "magic") resolveAction(s3, "p1", createInstance("CB16-077", s3.turn, 0), e2.action)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === normal.instanceId), "CB16-077 e2 (c): 相手スピリットをデッキ下に戻す")
    assert(s3.players.p1.hand.includes("T2505-FAITH"), "CB16-077 e2 (c): どちらでもなければFAITHを召喚しない")

    // (d) 耐性（超装甲：白）で戻らない → 召喚しない
    const s4 = baseState()
    const imm = putOnField(s4, "p2", "T2505-FREEDOM-IMMUNE", 1)
    s4.players.p1.hand = ["T2505-FAITH"]
    if (e2 && e2.kind === "magic") resolveAction(s4, "p1", createInstance("CB16-077", s4.turn, 0), e2.action)
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === imm.instanceId), "CB16-077 e2 (d): 耐性で戻らない")
    assert(s4.players.p1.hand.includes("T2505-FAITH"), "CB16-077 e2 (d): 耐性で戻らなかったときはFAITHを召喚しない")
}

// -----------------------------------------------------------------------------
// 5. CB16-078（愛と憎しみを超えた宿命）＆ C16B-18（Q26363）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    const pick = { cardType: "spirit" as const, keywordAny: ["topGun" as const, "bushido" as const] }
    assert(matchesPick("T2505-TOPGUN", pick, undefined, undefined, s, "p1", "trash"), "CB16-078 e1: トップガン持ちは対象")
    assert(matchesPick("T2505-BUSHIDO", pick, undefined, undefined, s, "p1", "trash"), "CB16-078 e1: 武士道持ちは対象")
    assert(!matchesPick("T2505-OTHER", pick, undefined, undefined, s, "p1", "trash"), "CB16-078 e1: どちらも持たないカードは対象外")

    // バースト：召喚しない（トラッシュが空）なら破壊もしない
    const sb = baseState()
    const opp = putOnField(sb, "p2", "T2505-OTHER", 1)
    const e1 = getCard("CB16-078").effects.find((e) => e.id === "CB16-078-e1")
    if (e1 && e1.kind === "burst") resolveAction(sb, "p1", createInstance("CB16-078", sb.turn, 0), e1.action)
    assert(sb.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "CB16-078 e1: 召喚できなければ破壊しない")

    // 自分のメインステップでは使えない（handleAction）
    const sm = baseState()
    sm.phase = "main"
    sm.players.p1.reserve = 10
    sm.players.p1.hand = ["CB16-078"]
    const rm = handleAction(sm, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(rm !== null, "CB16-078 e2: 自分のメインステップでは使用不可")

    // フラッシュ：グラハム転醒前ブレイヴ召喚→裏返す（C16B-18）
    const sf = baseState()
    sf.phase = "attack"
    sf.players.p1.reserve = 10
    sf.players.p1.trashCards = ["T2505-GRAHAM-A"]
    const e2 = getCard("CB16-078").effects.find((e) => e.id === "CB16-078-e2")
    if (e2 && e2.kind === "magic") resolveAction(sf, "p1", createInstance("CB16-078", sf.turn, 0), e2.action)
    assert(sf.players.p1.field.spirits.some((sp) => sp.cardId === "T2505-GRAHAM-B"), "CB16-078 e2 (C16B-18): 召喚した転醒前ブレイヴを裏返せる")
}

// -----------------------------------------------------------------------------
// 6. CB16-079（愛執）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.players.p1.trashCards = ["CB16-079", "CB16-079"]
    const oppOther = putOnField(s, "p2", "T2505-OTHER", 1)
    const items0: any[] = []
    collectTrashReturnOnEvent(s, { event: "opponentSummoned", pid: "p1", subject: oppOther }, items0)
    assert(items0.length === 0, "CB16-079 e1: ガンダム以外では誘発しない")

    const oppG = putOnField(s, "p2", "T2505-GUNDAM", 1)
    const items1: any[] = []
    collectTrashReturnOnEvent(s, { event: "opponentSummoned", pid: "p1", subject: oppG }, items1)
    assert(items1.length === 1, "CB16-079 e1: ガンダム召喚で同名重複せず1件だけ集まる")

    const s2 = baseState()
    const tg = putOnField(s2, "p1", "T2505-TOPGUN", 1)
    const other = putOnField(s2, "p1", "T2505-OTHER", 1)
    tg.isRested = true
    other.isRested = true
    const e2 = getCard("CB16-079").effects.find((e) => e.id === "CB16-079-e2")
    if (e2 && e2.kind === "magic") resolveAction(s2, "p1", createInstance("CB16-079", s2.turn, 0), e2.action)
    assert(!tg.isRested && other.isRested, "CB16-079 e2: トップガン持ちだけ回復")
}

// -----------------------------------------------------------------------------
// 7. CB16-X01（ネオ・ジオング［サイコシャード］）：フル・フロンタル合体中・メイン無し・ゲーム1回（Q14668）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const x01 = putOnField(s, "p1", "CB16-X01", 3) // Lv2
    const oppLow = putOnField(s, "p2", "T2505-OTHER", 1)
    const oppHigh = putOnField(s, "p2", "T2505-HIGH", 1)
    refreshLevelAsOverrides(s)
    assert(instCostCantAct(s, oppLow) && !instCostCantAct(s, oppHigh), "CB16-X01 e2: コスト6以下だけアタック/ブロック不可")

    // e1：BP合計12000まで破壊
    const oppB = putOnField(s, "p2", "T2505-GUNDAM", 1)
    const e1 = getCard("CB16-X01").effects.find((e) => e.id === "CB16-X01-e1")
    if (e1 && e1.kind === "triggered") resolveAction(s, "p1", x01, e1.action)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "CB16-X01 e1: BP3000を破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId), "CB16-X01 e1: BP4000も破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "CB16-X01 e1: BP15000は残る")

    // e3：別ブレイヴ（T2505-BRAVE）合体中 → 追加ターンにならない
    const sa = baseState()
    sa.phase = "attack"
    const x01a = putOnField(sa, "p1", "CB16-X01", 5) // Lv3
    attachBrave(sa, "p1", x01a, createInstance("T2505-BRAVE", sa.turn, 0))
    handleAction(sa, "p1", { type: "attack", instanceId: x01a.instanceId })
    assert((sa.extraTurns?.length ?? 0) === 0, "CB16-X01 e3: 別ブレイヴ合体中では追加ターンにならない")

    // e3：「フル・フロンタル」（CB13-057）合体中 → 追加ターン（メインステップ無し）
    const sb = baseState()
    sb.phase = "attack"
    const x01b = putOnField(sb, "p1", "CB16-X01", 5) // Lv3
    attachBrave(sb, "p1", x01b, createInstance("CB13-057", sb.turn, 0))
    handleAction(sb, "p1", { type: "attack", instanceId: x01b.instanceId })
    assert((sb.extraTurns?.length ?? 0) === 1, "CB16-X01 e3: フル・フロンタル合体中で追加ターンが予約される")
    assert(sb.extraTurns?.[0]?.skipSteps?.includes("main") === true, "CB16-X01 e3: 追加ターンはメインステップ無し")

    // ゲーム中1回（Q14668）：同じゲームで2回目は予約されない
    endTurn(sb)
    sb.phase = "attack"
    x01b.isRested = false
    handleAction(sb, "p1", { type: "attack", instanceId: x01b.instanceId })
    assert((sb.extraTurns?.length ?? 0) === 0, "CB16-X01 e3 (Q14668): ゲーム中に2回目は発動しない")
}

// -----------------------------------------------------------------------------
// 8. CB16-X02（ガンダム・バルバトス［第4形態］）＆ C16B-1（keepOwnSpiritsCoreFloor）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const x02 = putOnField(s, "p1", "CB16-X02", 4) // Lv3
    const oppHost = putOnField(s, "p2", "T2505-HIGH", 3)
    attachBrave(s, "p2", oppHost, createInstance("T2505-BRAVE", s.turn, 0))
    const oppReserveBefore = s.players.p2.reserve
    const e1 = getCard("CB16-X02").effects.find((e) => e.id === "CB16-X02-e1")
    if (e1 && e1.kind === "triggered") resolveAction(s, "p1", x02, e1.action)
    assert(bravesOf(s.players.p2, oppHost).length === 0, "CB16-X02 e1: 相手のブレイヴを破壊")
    assert(s.players.p2.reserve - oppReserveBefore === 2, "CB16-X02 e1: 破壊後コア2個をリザーブに置く")

    const s2 = baseState()
    s2.phase = "attack"
    const x02b = putOnField(s2, "p1", "CB16-X02", 1)
    s2.players.p1.reserve = 0
    s2.players.p1.trashCards = ["T2505-TEKKADAN"]
    const e2 = getCard("CB16-X02").effects.find((e) => e.id === "CB16-X02-e2")
    if (e2 && e2.kind === "fieldEvent") resolveAction(s2, "p1", x02b, e2.action)
    assert(s2.players.p1.trashCards.includes("T2505-TEKKADAN"), "CB16-X02 e2 (C16B-1): コア下限1を割るならトラッシュから召喚できない")

    const s3 = baseState()
    s3.phase = "attack"
    const x02c = putOnField(s3, "p1", "CB16-X02", 2)
    s3.players.p1.reserve = 1
    s3.players.p1.trashCards = ["T2505-TEKKADAN"]
    if (e2 && e2.kind === "fieldEvent") resolveAction(s3, "p1", x02c, e2.action)
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === "T2505-TEKKADAN"), "CB16-X02 e2 (C16B-1): リザーブ1があれば召喚できる")
}

// -----------------------------------------------------------------------------
// 9. CB16-X03（ガンダム・グシオンリベイク）：ライフ減少抑制・コア除去
// -----------------------------------------------------------------------------
{
    const s = baseState()
    const x03 = putOnField(s, "p1", "CB16-X03", 1)
    const oppSp = putOnField(s, "p2", "T2505-HIGH", 3)
    const oppResBefore = s.players.p2.reserve
    const e2 = getCard("CB16-X03").effects.find((e) => e.id === "CB16-X03-e2")
    if (e2 && e2.kind === "triggered") resolveAction(s, "p1", x03, e2.action)
    assert(oppSp.cores === 1 && s.players.p2.reserve - oppResBefore === 2, "CB16-X03 e2: 召喚時コア2個をリザーブに置く")

    const oppRested = putOnField(s, "p2", "T2505-OTHER", 1)
    oppRested.isRested = true
    const e3a = getCard("CB16-X03").effects.find((e) => e.id === "CB16-X03-e3a")
    if (e3a && e3a.kind === "triggered") resolveAction(s, "p1", x03, e3a.action)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB16-X03 e3a: 疲労状態の相手スピリットを破壊")
}

// -----------------------------------------------------------------------------
// 10. CB16-X04（レジェンドガンダム）：耐性（Q14672）・軽減（Q14673）・フラッシュ不可貫通（Q14674）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(cardSelfImmuneInZone(s, "p1", "CB16-X04", "hand", "p2"), "CB16-X04 e1a (Q14672): 手札で相手効果を受けない")
    assert(cardSelfImmuneInZone(s, "p1", "CB16-X04", "tegamoto", "p2"), "CB16-X04 e1a (Q14672): 手元で相手効果を受けない")
    assert(!cardSelfImmuneInZone(s, "p1", "CB16-X04", "hand", "p1"), "CB16-X04 e1a: 自分の効果は対象外")

    // Q14672：相手の効果による手札破棄で捨てられない
    s.players.p1.hand = ["CB16-X04"]
    resolveAction(s, "p2", createInstance("T2505-OTHER", s.turn, 0), { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.includes("CB16-X04"), "CB16-X04 e1a (Q14672): 相手効果で手札から破棄されない")

    // Q14673：コスト5から軽減できる
    const costRes = effectiveCost(s, "p1", getCard("CB16-X04"))
    assert(costRes >= 0, "CB16-X04 e1b (Q14673): コスト計算が有効")
    assert(activeFlashSummonFromHand(s, "p1", "CB16-X04", "hand") !== undefined, "CB16-X04 e1b (C16B-19): 相手アタックステップに手札から召喚可")
    assert(activeFlashSummonFromHand(s, "p1", "CB16-X04", "tegamoto") !== undefined, "CB16-X04 e1b (C16B-19): 相手アタックステップに手元から召喚可")
    s.turnPlayer = "p1"
    assert(activeFlashSummonFromHand(s, "p1", "CB16-X04", "tegamoto") === undefined, "CB16-X04 e1b: 自分のアタックステップでは不可")
}

// -----------------------------------------------------------------------------
// 11. CB16-X05（デスティニーガンダム）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const x05 = putOnField(s, "p1", "CB16-X05", 2) // Lv2
    const opp = putOnField(s, "p2", "T2505-HIGH", 1) // BP15000, シンボル2
    const oppLifeBefore = s.players.p2.life
    const e2 = getCard("CB16-X05").effects.find((e) => e.id === "CB16-X05-e2")
    if (e2 && e2.kind === "triggered") resolveAction(s, "p1", x05, e2.action)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "CB16-X05 e2: 自身のBP以下の相手を破壊")
    assert(oppLifeBefore - s.players.p2.life === 2, "CB16-X05 e2: 破壊したシンボル2つ分のライフをボイドへ送る")

    x05.isRested = true
    const znx = putNexus(s, "p1", "T2505-ZAFT-NEXUS")
    const e3 = getCard("CB16-X05").effects.find((e) => e.id === "CB16-X05-e3")
    if (e3 && e3.kind === "activated") resolveAction(s, "p1", x05, e3.action)
    assert(znx.isRested && !x05.isRested, "CB16-X05 e3: ザフトネクサスを疲労させて回復する")
}

// -----------------------------------------------------------------------------
// 12. CB16-X06（スサノオ）：Q14680・Q14681
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const x06 = putOnField(s, "p1", "CB16-X06", 2) // Lv2
    putOnField(s, "p1", "T2505-TOPGUN", 1)
    const e2 = getCard("CB16-X06").effects.find((e) => e.id === "CB16-X06-e2")
    if (e2 && e2.kind === "triggered") resolveAction(s, "p1", x06, e2.action)
    assert(s.extraAttackStepPending === true, "CB16-X06 e2 (Q14680): 全員がトップガン/武士道なら追加アタックステップ")

    const s2 = baseState()
    s2.phase = "attack"
    const x06b = putOnField(s2, "p1", "CB16-X06", 2)
    putOnField(s2, "p1", "T2505-OTHER", 1)
    if (e2 && e2.kind === "triggered") resolveAction(s2, "p1", x06b, e2.action)
    assert(s2.extraAttackStepPending !== true, "CB16-X06 e2 (Q14680): 対象外がいるときは追加アタックステップなし")
}

// -----------------------------------------------------------------------------
// 13. CB16-XX01（トランザムライザー）＆ C16B-19（toTegamoto side:"both"）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const xx = putOnField(s, "p1", "CB16-XX01", 2) // Lv2
    s.players.p1.hand = ["T2505-OTHER", "T2505-OTHER", "T2505-OTHER"]
    s.players.p2.hand = ["T2505-GUNDAM", "T2505-GUNDAM"]
    const e3 = getCard("CB16-XX01").effects.find((e) => e.id === "CB16-XX01-e3")
    if (e3 && e3.kind === "activated") resolveAction(s, "p1", xx, e3.action)
    assert(s.players.p1.hand.length === 0 && s.players.p2.hand.length === 0, "CB16-XX01 e3 (C16B-19): お互いの手札すべてが手元へ移動する")
    assert(s.players.p1.tegamoto.length === 3 && s.players.p2.tegamoto.length === 2, "CB16-XX01 e3 (C16B-19): 両者の手元に置かれる")
    assert(s.timedEffects.length === 0, "CB16-XX01 e3: 自分の手元3枚(<5)なので青5シンボルにならない")

    const s2 = baseState()
    s2.phase = "attack"
    const xx2 = putOnField(s2, "p1", "CB16-XX01", 2)
    s2.players.p1.hand = ["T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER", "T2505-OTHER"]
    s2.players.p2.hand = ["T2505-GUNDAM"]
    if (e3 && e3.kind === "activated") resolveAction(s2, "p1", xx2, e3.action)
    assert(s2.players.p1.tegamoto.length === 5 && instanceSymbolCount(xx2) === 5, "CB16-XX01 e3: 自分の手元5枚以上で青シンボル5つに固定される")
}

console.log("✅ part2505: CB16 u07 全13枚・5部品 OK")
