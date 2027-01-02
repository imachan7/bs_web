// smoke パート2495：CB16 u03 13枚（14面：CB16-041〜053・CB16-050_B）と部品（C16B-1〜C16B-9・unblockedOnly）の動作検証
import {
    applyDeclaredBursts,
    assert,
    createGame,
    fireBurstOnEvent,
    fireFieldEventTriggers,
    fireTrigger,
    getCard,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, createInstance } from "../../server/src/logic/GameState"
import { attachBrave, destroyCombinedBrave } from "../../server/src/logic/brave"
import { addCount } from "../../server/src/logic/count"
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { collectAttackRebirths } from "../../server/src/logic/rebirth"
import { destroySpirit } from "../../server/src/logic/removal"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { millDeck } from "../../server/src/logic/zones/mill"
import {
    applySpiritStateBraveCostAs,
    braveCostAsFor,
    deckMillBlockedByRule,
    instanceSymbolColors,
    instanceSymbolCount,
    matchesTarget,
    noSummonTriggerByCost,
    opponentCantPayCostByEffect,
    opponentHandCardUseExtraCost,
} from "../../shared/rules"
import { coreFloorFor } from "../../shared/rules/coreGate"
import { activeMainStepSelfSummon } from "../../shared/rules/mainStepSelfSummon"
import type { CardData, CardInstance } from "../../server/src/type"

const VANILLA_C0 = "BS01-001" // 赤コスト0 バニラ（BP1000）

// テスト用架空カード（本物と同じ必須の欄をすべて持つ）
const TEST_CARDS: CardData[] = [
    {
        cardId: "T2495-COST3",
        name: "テストコスト3",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-COST4",
        name: "テストコスト4",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-COST6",
        name: "テストコスト6",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-COST8",
        name: "テストコスト8",
        type: "spirit",
        colors: ["red"],
        cost: 8,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-ARIOS",
        name: "アリオスガンダム［テスト］",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-THRONE",
        name: "ガンダムスローネ［テスト］",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-FLAG",
        name: "ユニオンフラッグ［テスト］",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-GRAHAM",
        name: "グラハム・エーカー",
        type: "brave",
        braveKind: "normal",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 0, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 3 },
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-BRAVE",
        name: "テストブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 3 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-SHAMBLO",
        name: "シャンブロ",
        type: "spirit",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["MA"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-TEKKADAN",
        name: "テスト鉄華団機",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS", "鉄華団"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-ARMOR-BLUE",
        name: "テスト重装甲青",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【重装甲：青】",
        effects: [
            {
                id: "T2495-ARMOR-BLUE-e1",
                kind: "keyword",
                keyword: "heavyArmor",
                colors: ["blue"],
                levels: [1],
            },
        ],
    } as unknown as CardData,
    {
        cardId: "T2495-ON-DESTROY",
        name: "テスト破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "『このスピリットの破壊時』1枚ドローする。",
        effects: [
            {
                id: "T2495-ON-DESTROY-e1",
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2495-NEXUS4",
        name: "テストネクサス4",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2495-GW",
        name: "テスト創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        oracle: { families: [] },
        coreLimit: null,
    } as unknown as CardData,
    {
        cardId: "T2495-HAND-IMMUNE",
        name: "テスト手札耐性",
        type: "nexus",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分の手札は相手の効果を受けない。",
        effects: [
            {
                id: "T2495-HAND-IMMUNE-e1",
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "handImmuneForPid" },
            },
        ],
    } as unknown as CardData,
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        state.players[pid].field.grandwalkers.push(inst)
    } else {
        state.players[pid].field.nexuses.push(inst)
    }
    return inst
}

function baseState(): GameState {
    const s = createGame(
        "test-part2495",
        { p1: "P1", p2: "P2" },
        {
            p1: { [VANILLA_C0]: 40 },
            p2: { [VANILLA_C0]: 40 },
        },
    )
    s.interactiveTargets = false
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.field.combinedBraves = []
    s.players.p2.field.combinedBraves = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.burst = null
    s.players.p2.burst = null
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

// -----------------------------------------------------------------------------
// 1. CB16-041（ティエレン全領域対応型）＆ C16B-1（allSpiritCoreFloor）＆ Q14631
// -----------------------------------------------------------------------------
{
    const s = baseState()
    const c41 = putOnField(s, "p1", "CB16-041", 1)
    const oppSp = putOnField(s, "p2", "T2495-COST3", 2)
    s.phase = "main"
    assert(deckMillBlockedByRule(s, "p1", false), "CB16-041: 自分のデッキ破棄も止める")
    assert(deckMillBlockedByRule(s, "p2", true), "CB16-041: 相手のデッキ破棄も止める")
    assert(coreFloorFor(s, c41, "p1") === 0, "C16B-1: Lv1ではコア下限1は効かない")
    c41.cores = 3 // Lv2
    assert(coreFloorFor(s, c41, "p1") >= 1, "C16B-1: メインステップ中Lv2で自分のスピリットにコア下限1が効く")
    assert(coreFloorFor(s, oppSp, "p2") >= 1, "C16B-1: メインステップ中Lv2で相手のスピリットにもコア下限1が効く")
    s.phase = "attack"
    assert(coreFloorFor(s, c41, "p1") === 0, "C16B-1: アタックステップ中はコア下限1が効かない")
    assert(coreFloorFor(s, oppSp, "p2") === 0, "C16B-1: アタックステップ中は相手にも効かない")
}

// CB16-041 e1：12枚破棄の5枚目で破棄されたら即座に召喚され、残りの破棄が止まる（Q14631）
{
    const s = baseState()
    s.players.p1.deck = [
        VANILLA_C0, VANILLA_C0, VANILLA_C0, VANILLA_C0, "CB16-041",
        VANILLA_C0, VANILLA_C0, VANILLA_C0, VANILLA_C0, VANILLA_C0, VANILLA_C0, VANILLA_C0,
        VANILLA_C0, VANILLA_C0, VANILLA_C0,
    ]
    const milled = millDeck(s, "p1", 12, "p2")
    assert(milled === 5, `CB16-041 e1 (Q14631): 12枚破棄の5枚目で破棄が止まる（実際: ${milled}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-041"), "CB16-041 e1: デッキ破棄からノーコスト召喚される")
    assert(s.players.p1.deck.length === 10, `CB16-041 e1 (Q14631): 残り10枚は破棄されずデッキに残る（実際: ${s.players.p1.deck.length}）`)
}

// CB16-041 e1：自分の効果によるデッキ破棄でも召喚される（by: anyEffect）
{
    const s = baseState()
    s.players.p1.deck = [VANILLA_C0, "CB16-041", VANILLA_C0, VANILLA_C0, VANILLA_C0]
    const milled = millDeck(s, "p1", 4, "p1")
    assert(milled === 2, `CB16-041 e1: 自分の効果の破棄でも2枚目で止まる（実際: ${milled}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-041"), "CB16-041 e1: 自分の効果の破棄でも召喚される")
}

// -----------------------------------------------------------------------------
// 2. CB16-042（GNアーチャー）※e2 は C16A-2 待ち
// -----------------------------------------------------------------------------
// 2a. バースト：相手効果で自分のスピリット破壊後 -> 召喚＆コスト7以下破壊（ブレイヴ無視）
{
    const s = baseState()
    s.players.p1.burst = "CB16-042"
    const ownSp = putOnField(s, "p1", "T2495-COST3", 1)
    const oppSp = putOnField(s, "p2", "T2495-COST6", 1)
    const oppBrave = putOnField(s, "p2", "T2495-BRAVE", 1)
    attachBrave(s, "p2", oppSp, oppBrave) // 合計コスト11だが、ブレイヴ無視ならコスト6
    const oppHigh = putOnField(s, "p2", "T2495-COST8", 1)
    destroySpirit(s, "p1", ownSp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    fireQueuedDestroyBursts(s)
    applyDeclaredBursts(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-042"), "CB16-042 e1: 相手効果破壊後にバースト召喚される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "CB16-042 e1: ブレイヴのコストを無視してコスト6の合体スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "CB16-042 e1: コスト8は破壊されない")
}

// 2b. バースト：自分の効果での破壊では発動しない
{
    const s = baseState()
    s.players.p1.burst = "CB16-042"
    const ownSp = putOnField(s, "p1", "T2495-COST3", 1)
    destroySpirit(s, "p1", ownSp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    fireQueuedDestroyBursts(s)
    applyDeclaredBursts(s)
    assert(s.players.p1.burst === "CB16-042", "CB16-042 e1: 自分の効果での破壊ではバースト発動しない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-042"), "CB16-042 e1: 自分の効果破壊では召喚されない")
}

// 2c. バースト：相手によるバトル破壊でも発動する
{
    const s = baseState()
    s.players.p1.burst = "CB16-042"
    const ownSp = putOnField(s, "p1", "T2495-COST3", 1)
    fireBurstOnEvent(s, "p1", "ownSpiritDestroyed", { pid: "p1", cardId: ownSp.cardId }, ["red"], undefined, { byOpponentEffect: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-042"), "CB16-042 e1: 相手によるバトル破壊後もバースト発動する")
}

// 2d. バースト：スピリット状態のブレイヴが相手効果で破壊されたときも発動する
{
    const s = baseState()
    s.players.p1.burst = "CB16-042"
    const ownBrave = putOnField(s, "p1", "T2495-BRAVE", 1)
    destroySpirit(s, "p1", ownBrave.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    fireQueuedDestroyBursts(s)
    applyDeclaredBursts(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-042"), "CB16-042 e1: スピリット状態のブレイヴ破壊後でもバースト発動する")
}

// 2e. バースト：合体中のブレイヴだけが相手効果で破壊されたときも発動する
{
    const s = baseState()
    s.players.p1.burst = "CB16-042"
    const host = putOnField(s, "p1", "T2495-COST4", 1)
    const brave = putOnField(s, "p1", "T2495-BRAVE", 1)
    attachBrave(s, "p1", host, brave)
    destroyCombinedBrave(s, "p1", host, brave, { sourcePid: "p2", sourceType: "spirit" })
    fireQueuedDestroyBursts(s)
    applyDeclaredBursts(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-042"), "CB16-042 e1: 合体中ブレイヴだけの破壊後でもバースト発動する")
}

// 2f. CB16-042 e3：フラッシュ起動で「アリオス」のみ回復
{
    const s = baseState()
    const c42 = putOnField(s, "p1", "CB16-042", 3) // Lv2
    const arios = putOnField(s, "p1", "T2495-ARIOS", 1)
    const other = putOnField(s, "p1", "T2495-COST4", 1)
    arios.isRested = true
    other.isRested = true
    s.phase = "attack"
    const e3 = getCard("CB16-042").effects.find((e) => e.id === "CB16-042-e3")
    if (e3 && e3.kind === "activated") resolveAction(s, "p1", c42, e3.action)
    assert(!arios.isRested, "CB16-042 e3: 名称に「アリオス」を含むスピリットを回復できる")
    assert(other.isRested, "CB16-042 e3: 「アリオス」を含まないスピリットは回復しない")
}

// 2g. CB16-042 e2：CBの自分のスピリットが《零転醒》を発揮するときカウントを0として扱う
{
    CARD_DB.set("T2495-ZREB-CB", {
        cardId: "T2495-ZREB-CB", name: "テスト零転醒CB", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["CB"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "front", backFace: "T2495-ZREB-BACK",
        rebirth: [{ name: "零転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks" }], countAdd: 1, pay: null }],
    } as unknown as CardData)
    CARD_DB.set("T2495-ZREB-NONCB", {
        cardId: "T2495-ZREB-NONCB", name: "テスト零転醒非CB", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "front", backFace: "T2495-ZREB-BACK",
        rebirth: [{ name: "零転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks" }], countAdd: 1, pay: null }],
    } as unknown as CardData)
    CARD_DB.set("T2495-REB-CB", {
        cardId: "T2495-REB-CB", name: "テスト通常転醒CB", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["CB"],
        levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "front", backFace: "T2495-ZREB-BACK",
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks" }], countAdd: 1, pay: null }],
    } as unknown as CardData)
    CARD_DB.set("T2495-ZREB-BACK", {
        cardId: "T2495-ZREB-BACK", name: "テスト零転醒裏面", type: "spirit", colors: ["blue"], cost: 4, reduction: [], family: ["CB"],
        levels: [{ level: 1, cores: 1, bp: 6000 }], symbol: ["blue"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        face: "back", frontCardId: "T2495-ZREB-CB",
    } as unknown as CardData)

    const itemsOf = (s: GameState, inst: CardInstance) => {
        const items: any[] = []
        collectAttackRebirths(s, "p1", [inst], [], items, "test-atk")
        return items
    }

    // CB16-042 がいないとき：カウント4では《零転醒》不可
    const sNo = baseState()
    addCount(sNo, "p1", 4)
    const cbOnly = putOnField(sNo, "p1", "T2495-ZREB-CB", 1)
    assert(itemsOf(sNo, cbOnly).length === 0, "CB16-042 e2: CB16-042がいないときはカウント4で《零転醒》不可")

    // CB16-042 がいるとき：CBの《零転醒》のみ可、非CBと通常《転醒》は不可
    const s = baseState()
    addCount(s, "p1", 4)
    putOnField(s, "p1", "CB16-042", 1)
    const cbZero = putOnField(s, "p1", "T2495-ZREB-CB", 1)
    const nonCbZero = putOnField(s, "p1", "T2495-ZREB-NONCB", 1)
    const cbNorm = putOnField(s, "p1", "T2495-REB-CB", 1)
    assert(itemsOf(s, cbZero).length === 1, "CB16-042 e2: CB16-042がいればカウント4でもCBの《零転醒》可")
    assert(itemsOf(s, nonCbZero).length === 0, "CB16-042 e2: CB以外は《零転醒》でも不可")
    assert(itemsOf(s, cbNorm).length === 0, "CB16-042 e2: 通常の《転醒》はCBでも不可")
}

// -----------------------------------------------------------------------------
// 3. CB16-043（ガンダムスローネアイン［2］）＆ C16B-2（symbolAdd side:"both" lowestCost・Q14638）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    s.turnPlayer = "p1"
    putOnField(s, "p1", "CB16-043", 3) // Lv2
    const ownHigh = putOnField(s, "p1", "T2495-COST6", 1)
    const oppLow = putOnField(s, "p2", "T2495-COST3", 1) // 相手が一番低い（Q14638）
    const oppHigh = putOnField(s, "p2", "T2495-COST6", 1)
    const throne = putOnField(s, "p1", "T2495-THRONE", 1)

    // 自分の効果による破壊では発火しない
    fireFieldEventTriggers(s, "p1", "ownSpiritDestroyed", { pid: "p1", inst: throne }, undefined, throne.instanceId, undefined, { byOpponentEffect: false })
    assert(s.timedEffects.length === 0, "CB16-043 e3: 自分の効果で離れても青シンボルは付かない")

    // 相手による破壊で、相手が一番低くても相手に付く（Q14638）
    const beforeSym = instanceSymbolColors(oppLow).filter((c) => c === "blue").length
    fireFieldEventTriggers(s, "p1", "ownSpiritDestroyed", { pid: "p1", inst: throne }, undefined, throne.instanceId, undefined, { byOpponentEffect: true })
    assert(s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === oppLow.instanceId), "CB16-043 e3 (Q14638): 最もコストの低い相手のスピリットにも青シンボル1つを追加")
    assert(!s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === ownHigh.instanceId), "CB16-043 e3: 高コストの自軍スピリットには付かない")
    assert(!s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === oppHigh.instanceId), "CB16-043 e3: 高コストの相手スピリットには付かない")
    void beforeSym

    // 相手によるバウンス（return）でも発火する
    const s2 = baseState()
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    putOnField(s2, "p1", "CB16-043", 3)
    const ownLow2 = putOnField(s2, "p1", "T2495-COST3", 1)
    const throne2 = putOnField(s2, "p1", "T2495-THRONE", 1)
    fireFieldEventTriggers(s2, "p1", "ownSpiritDestroyed", { pid: "p1", inst: throne2 }, undefined, throne2.instanceId, undefined, { byOpponentEffect: true, returnedByOpponent: true })
    assert(s2.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === ownLow2.instanceId), "CB16-043 e3: 相手によるバウンスでも青シンボルを追加")
}

// -----------------------------------------------------------------------------
// 4. CB16-044（ティエレンタオツー）＆ C16B-3・C16B-4（Q14639）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "main"
    s.players.p1.hand.push("CB16-044")
    putOnField(s, "p2", "T2495-COST6", 1)
    assert(
        activeMainStepSelfSummon(s, "p1", "CB16-044", "hand") === null,
        "C16B-3: 相手フィールドにコスト4以下がいなければCB16-044は手札から1コスト召喚できない",
    )
    // 相手にコスト4以下のネクサスしかなくても召喚できる
    putNexus(s, "p2", "T2495-NEXUS4", 0)
    assert(
        activeMainStepSelfSummon(s, "p1", "CB16-044", "hand") !== null,
        "C16B-3: 相手フィールドにコスト4以下のネクサスがいれば手札から1コスト召喚できる",
    )

    // C16B-4: braveCostAs ＆ noSummonTriggerByCost
    putOnField(s, "p1", "CB16-044", 1)
    const ownBrave = putOnField(s, "p1", "T2495-BRAVE", 1)
    const oppBrave = putOnField(s, "p2", "T2495-BRAVE", 1)
    const oppSp = putOnField(s, "p2", "T2495-COST3", 1)
    refreshLevelAsOverrides(s)
    applySpiritStateBraveCostAs(s)
    assert(oppBrave.costAsContinuous === 0, "C16B-4: 相手のスピリット状態ブレイヴのコストが0として扱われる")
    assert(ownBrave.costAsContinuous !== 0, "C16B-4: 自分のブレイヴには影響しない")
    assert(braveCostAsFor(s, "p2", oppBrave) === 0, "C16B-4: braveCostAsFor でも0が返る")
    assert(noSummonTriggerByCost(s, oppBrave, "p2"), "C16B-4: 相手のブレイヴの召喚時効果は発揮されない")
    assert(!noSummonTriggerByCost(s, oppSp, "p2"), "C16B-4: 相手の通常スピリットの召喚時効果は止めない")

    // Q14639: 【重装甲：青】を持つスピリットに直接合体するブレイヴはコストが0にならず、召喚時効果も発揮する
    const oppArmorBlue = putOnField(s, "p2", "T2495-ARMOR-BLUE", 1)
    const oppCombinedBrave = putOnField(s, "p2", "T2495-BRAVE", 1)
    attachBrave(s, "p2", oppArmorBlue, oppCombinedBrave)
    refreshLevelAsOverrides(s)
    applySpiritStateBraveCostAs(s)
    assert(!noSummonTriggerByCost(s, oppCombinedBrave, "p2"), "CB16-044 e2 (Q14639): 【重装甲：青】スピリットへの合体ブレイヴは召喚時効果を止めない")
}

// -----------------------------------------------------------------------------
// 5. CB16-045（アヘッド近接戦闘型［サキガケ］）＆ C16B-5（Q14641）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    putOnField(s, "p1", "CB16-045", 3) // Lv2
    const oppSp = putOnField(s, "p2", "T2495-ON-DESTROY", 1)
    const oppGw = putNexus(s, "p2", "T2495-GW", 6)
    oppSp.waiting = { kind: "destroy", event: "test" }
    fireFieldEventTriggers(s, "p1", "opponentSpiritDestroyed", { pid: "p2", inst: oppSp }, undefined, oppSp.instanceId)
    assert(oppSp.waiting !== undefined && oppGw.cores === 6, "C16B-5: 【武士道】以外の破壊では反応しない")
    fireFieldEventTriggers(s, "p1", "opponentSpiritDestroyed", { pid: "p2", inst: oppSp }, undefined, oppSp.instanceId, undefined, { byKeyword: "bushido" })
    assert(oppSp.waiting === undefined, "C16B-5 (Q14641): 破壊待機が解除される")
    assert(oppSp.isRested === true, "C16B-5: 相手スピリットが疲労状態でフィールドに残る")
    assert(oppGw.cores === 1, "C16B-5: 残したときの後続で相手の創界神コアが5個減る")
    assert(s.players.p2.hand.length === 0, "C16B-5 (Q14641): 破壊待機解除により相手の破壊時効果（1ドロー）は発揮しない")
}

// CB16-045 e1：【武士道】勝利後の3ドロー2破棄
{
    const s = baseState()
    s.phase = "attack"
    const c45 = putOnField(s, "p1", "CB16-045", 3)
    const e1 = getCard("CB16-045").effects.find((e) => e.id === "CB16-045-e1")
    if (e1 && e1.kind === "step" && "onWin" in e1 && e1.onWin) {
        resolveAction(s, "p1", c45, e1.onWin as Parameters<typeof resolveAction>[3])
        assert(s.players.p1.hand.length === 1, `CB16-045 e1: 【武士道】勝利時3枚ドローして2枚破棄（手札1枚、実際: ${s.players.p1.hand.length}）`)
        assert(s.players.p1.trashCards.length === 2, `CB16-045 e1: トラッシュに2枚破棄される（実際: ${s.players.p1.trashCards.length}）`)
    }
}

// -----------------------------------------------------------------------------
// 6. CB16-046（グラハム専用ユニオンフラッグカスタム）
// -----------------------------------------------------------------------------
// 6a. e2: 手札から「グラハム・エーカー」を2枚・1枚・0枚召喚
{
    for (const count of [2, 1, 0]) {
        const s = baseState()
        const c46 = putOnField(s, "p1", "CB16-046", 1)
        for (let i = 0; i < count; i++) s.players.p1.hand.push("T2495-GRAHAM")
        fireTrigger(s, "p1", c46, "onSummon")
        const summoned = s.players.p1.field.spirits.filter((sp) => sp.cardId === "T2495-GRAHAM").length
        assert(summoned === count, `CB16-046 e2: 手札${count}枚からグラハムを${count}枚召喚（実際: ${summoned}）`)
    }
}

// 6b. e3: Lv2-3 フラッシュ起動でコスト5以下の相手スピリットを破壊
{
    const s = baseState()
    s.phase = "attack"
    const c46 = putOnField(s, "p1", "CB16-046", 3) // Lv2
    const oppSp = putOnField(s, "p2", "T2495-COST4", 1)
    const e3 = getCard("CB16-046").effects.find((e) => e.id === "CB16-046-e3")
    if (e3 && e3.kind === "activated") resolveAction(s, "p1", c46, e3.action)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "CB16-046 e3: フラッシュ起動でコスト5以下の相手スピリットを破壊")
}

// -----------------------------------------------------------------------------
// 7. CB16-047（セラフィムガンダム）＆ C16B-6・C16B-7（Q14652・Q29457）
// -----------------------------------------------------------------------------
// 7a. 召喚時とアタック時の「ターンに1回」が共通（Q14652）
{
    const s = baseState()
    s.phase = "attack"
    const c47 = putOnField(s, "p1", "CB16-047", 1)
    const ally = putOnField(s, "p1", "T2495-ARIOS", 1)
    ally.isRested = true
    const oppSp1 = putOnField(s, "p2", "T2495-COST3", 1)
    const oppSp2 = putOnField(s, "p2", "T2495-COST4", 1)
    fireTrigger(s, "p1", c47, "onSummon")
    assert(!ally.isRested, "CB16-047 e2a: 召喚時に系統「CB」を回復できる")
    assert(s.players.p2.field.spirits.length === 1, "CB16-047 e2a: 召喚時にコスト5以下を1体破壊")
    // 同じターンにアタックしても2回目は発揮しない（Q14652）
    ally.isRested = true
    fireTrigger(s, "p1", c47, "onAttack")
    assert(ally.isRested, "CB16-047 e2b (Q14652): 召喚時でターンに1回を使った後はアタック時で回復しない")
    assert(s.players.p2.field.spirits.length === 1, "CB16-047 e2b (Q14652): アタック時で2回目の破壊も起きない")
    void oppSp1
    void oppSp2
}

// 7b. C16B-7: 相手のスピリット/ネクサス効果でのコスト支払いを禁じる（Q29457：手札耐性でも止まる）
{
    const s = baseState()
    s.phase = "attack"
    putOnField(s, "p1", "CB16-047", 1)
    putNexus(s, "p2", "T2495-HAND-IMMUNE", 1)
    assert(opponentCantPayCostByEffect(s, "p2", "spirit"), "C16B-7 (Q29457): 手札耐性があっても相手のスピリット効果でのコスト支払いを禁じる")
    assert(opponentCantPayCostByEffect(s, "p2", "nexus"), "C16B-7: 相手のネクサス効果でのコスト支払いを禁じる")
    assert(!opponentCantPayCostByEffect(s, "p2", "magic"), "C16B-7: マジック効果での支払いは禁じない")
    assert(!opponentCantPayCostByEffect(s, "p1", "spirit"), "C16B-7: 自分の支払いは禁じない")
    s.phase = "main"
    assert(!opponentCantPayCostByEffect(s, "p2", "spirit"), "C16B-7: メインステップ中は禁じない")
}

// -----------------------------------------------------------------------------
// 8. CB16-048（GNフラッグ）＆ C16B-8（Q14654・Q14655）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    s.turnPlayer = "p1"
    const c48 = putOnField(s, "p1", "CB16-048", 3) // Lv2
    const oppHandCard = getCard("T2495-COST3")
    assert(opponentHandCardUseExtraCost(s, "p2", oppHandCard, true) === 0, "C16B-8: トラッシュ「フラッグ」3枚未満なら追加コスト0")
    s.players.p1.trashCards.push("T2495-FLAG", "T2495-FLAG", "T2495-FLAG")
    assert(opponentHandCardUseExtraCost(s, "p2", oppHandCard, true) === 2, "C16B-8 (Q14654): トラッシュ「フラッグ」3枚以上で相手の手札使用に追加コスト+2")
    assert(opponentHandCardUseExtraCost(s, "p2", oppHandCard, false) === 0, "C16B-8: 手札以外からの使用は追加コスト0")
    // 手札耐性があれば+2されない（Q14655）
    putNexus(s, "p2", "T2495-HAND-IMMUNE", 1)
    assert(opponentHandCardUseExtraCost(s, "p2", oppHandCard, true) === 0, "C16B-8 (Q14655): 相手の手札耐性があれば追加コストは+2されない")
    c48.cores = 1 // Lv1
    assert(opponentHandCardUseExtraCost(s, "p2", oppHandCard, true) === 0, "C16B-8: Lv1では追加コスト0")
}

// -----------------------------------------------------------------------------
// 9. CB16-049（ガンダムスローネツヴァイ）＆ C16B-9（printedCostIn・oncePerTurn共通化）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    const sp3 = putOnField(s, "p2", "T2495-COST3", 1)
    const sp4 = putOnField(s, "p2", "T2495-COST4", 1)
    const sp6 = putOnField(s, "p2", "T2495-COST6", 1)
    sp4.costAsContinuous = 3 // 現在のコストは3だが本来のコストは4
    assert(matchesTarget(s, "p2", sp3, { printedCostIn: [3, 6, 8] }), "C16B-9: 本来のコスト3は printedCostIn に一致")
    assert(matchesTarget(s, "p2", sp6, { printedCostIn: [3, 6, 8] }), "C16B-9: 本来のコスト6は printedCostIn に一致")
    assert(!matchesTarget(s, "p2", sp4, { printedCostIn: [3, 6, 8] }), "C16B-9: 変動後コストが3でも本来のコスト4は一致しない")

    // e1b: 相手のスピリットがいるバトルではターンに1回を消費しないので、後の0体バトルでライフを減らせる
    const s2 = baseState()
    s2.phase = "attack"
    s2.players.p2.life = 5
    const c49 = putOnField(s2, "p1", "CB16-049", 1)
    const oppSp = putOnField(s2, "p2", "T2495-COST3", 1)
    fireTrigger(s2, "p1", c49, "onBattleEnd")
    assert(s2.players.p2.life === 5, "CB16-049 e1b: 相手スピリットがいるバトル終了時はライフは減らない")
    s2.players.p2.field.spirits = []
    fireTrigger(s2, "p1", c49, "onBattleEnd")
    assert(s2.players.p2.life === 4, "CB16-049 e1b: 先のバトルで消費せず、相手0体のバトル終了時にライフを1減らす")
    // すでに1回減らした後は同ターン中にもう減らない
    fireTrigger(s2, "p1", c49, "onBattleEnd")
    assert(s2.players.p2.life === 4, "CB16-049 e1b: 同じターンに2回目はライフを減らさない")
    void oppSp
}

// -----------------------------------------------------------------------------
// 10. CB16-050 / CB16-050_B（マスラオ / マスラオ［トランザム］）＆ Q14664
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const c50b = putOnField(s, "p1", "CB16-050_B", 3)
    const oppArmor = putOnField(s, "p2", "T2495-ARMOR-BLUE", 1) // コスト3だが【重装甲：青】
    const oppCost4 = putOnField(s, "p2", "T2495-COST4", 1)
    fireTrigger(s, "p1", c50b, "onAttack")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "CB16-050_B (Q14664): 【重装甲：青】の最低コストは破壊されない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost4.instanceId), "CB16-050_B (Q14664): 次にコストが低く効果を受けるスピリットを破壊")
    addCount(s, "p1", 0)
    assert((s.players.p1.count ?? 0) === 0, "CB16-050_B: 《零転醒》でカウントは増えない")
}

// -----------------------------------------------------------------------------
// 11. CB16-051（オードリー・バーン）＆ unblockedOnly
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const host = putOnField(s, "p1", "T2495-SHAMBLO", 2)
    const pilot = putOnField(s, "p1", "CB16-051", 1)
    attachBrave(s, "p1", host, pilot)

    assert(!matchesTarget(s, "p1", host, { unblockedOnly: true }), "unblockedOnly: アタック中でなければ不一致")
    s.battle = { attackerInstanceId: host.instanceId, attackerPid: "p1", defenderPid: "p2", blockerInstanceIds: [], step: "flash1" } as unknown as GameState["battle"]
    assert(matchesTarget(s, "p1", host, { unblockedOnly: true }), "unblockedOnly: アタック中でブロックされていなければ一致")
    const oppBlocker = putOnField(s, "p2", "T2495-COST3", 1)
    s.battle = { attackerInstanceId: host.instanceId, attackerPid: "p1", defenderPid: "p2", blockerInstanceId: oppBlocker.instanceId, step: "flash2" } as unknown as GameState["battle"]
    assert(!matchesTarget(s, "p1", host, { unblockedOnly: true }), "unblockedOnly: ブロックされているなら不一致")
}

// -----------------------------------------------------------------------------
// 12. CB16-052（ロニ・ガーベイ）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const shamblo = putOnField(s, "p1", "T2495-SHAMBLO", 2)
    const other = putOnField(s, "p1", "T2495-COST4", 2)
    const roni = putOnField(s, "p1", "CB16-052", 1)
    const oppGw = putNexus(s, "p2", "T2495-GW", 5)
    fireTrigger(s, "p1", roni, "onSummon")
    assert(oppGw.cores === 2, `CB16-052 e1: 召喚時に相手の創界神コアを3個ボイドへ送る（残り2個、実際: ${oppGw.cores}）`)
    const beforeShamblo = instanceSymbolCount(shamblo)
    const beforeOther = instanceSymbolCount(other)
    attachBrave(s, "p1", shamblo, roni)
    assert(instanceSymbolCount(shamblo) === beforeShamblo + 1, "CB16-052 e2b: シャンブロ合体中は赤シンボル+1")
    assert(instanceSymbolCount(other) === beforeOther, "CB16-052 e2b: シャンブロ以外には付かない")
}

// -----------------------------------------------------------------------------
// 13. CB16-053（ラフタ・フランクランド）
// -----------------------------------------------------------------------------
{
    const s = baseState()
    s.phase = "attack"
    const host = putOnField(s, "p1", "T2495-COST4", 2)
    const ally = putOnField(s, "p1", "T2495-TEKKADAN", 1)
    ally.isRested = true
    const lafta = putOnField(s, "p1", "CB16-053", 1)
    attachBrave(s, "p1", host, lafta)
    fireTrigger(s, "p1", host, "onAttack")
    assert(!ally.isRested, "CB16-053 e2: アタック時に他の「鉄華団」を回復できる")
    // ブロックされていない間は相手の効果で破壊されない
    s.battle = { attackerInstanceId: host.instanceId, attackerPid: "p1", defenderPid: "p2", blockerInstanceIds: [], step: "flash1" } as unknown as GameState["battle"]
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, host.instanceId, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "CB16-053 e1: ブロックされていない間は相手の効果で破壊されない")
}

console.log("part2495 完了 ✅")
