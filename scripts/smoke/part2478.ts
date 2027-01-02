// smoke パート2478（CB13 u05 11枚 ＋ 部品 C13B-11・C13B-12・braveNameContains・effectStop condition・ownBraves nameContains）
// 設計: docs/design/TENSEI_PLAN_CB13B.md / docs/design/TENSEI_PARTS_CB13B.md / docs/design/CB13_QA.md
import {
    act,
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    type GameState,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, GameAction, PlayerId } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveCost } from "../../shared/cost"
import { bravesOf } from "../../shared/rules/level"
import { effectiveBp } from "../../shared/rules/bp"
import { braveCombinableWithHost } from "../../shared/summon"
import { canBlock } from "../../shared/block"

// 対象 11 枚
const C065 = "CB13-065" // ヨハン・トリニティ
const C066 = "CB13-066" // ロックオン・ストラトス［ライル・ディランディ］
const C067 = "CB13-067" // 刹那・F・セイエイ［西暦2312］
const C068 = "CB13-068" // アリー・アル・サーシェス
const C069 = "CB13-069" // レウルーラ［UC］
const C072 = "CB13-072" // ヴェサリウス
const C074 = "CB13-074" // 大人の特権
const C075 = "CB13-075" // 怨念返し
const C076 = "CB13-076" // SEEDを持つ者
const C077 = "CB13-077" // 終末の光
const CX02 = "CB13-X02" // フルアーマー・ユニコーンガンダム［デストロイモード］

// 実在補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・コスト4・BP4000以下破壊）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（非起幻・創界神ネクサス）

// テスト用カード登録
const TEST_CARDS: CardData[] = [
    {
        cardId: "TEST-2478-THRONE-1",
        name: "ガンダムスローネアイン",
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
        effect: "Lv1『このスピリットの召喚時』1ドロー。",
        effects: [{ id: "T2478-T1-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-THRONE-2",
        name: "ガンダムスローネツヴァイ",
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
        effect: "Lv1『このスピリットの召喚時』1ドロー。",
        effects: [{ id: "T2478-T2-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-THRONE-3",
        name: "ガンダムスローネドライ",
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
        effect: "Lv1『このスピリットの召喚時』1ドロー。",
        effects: [{ id: "T2478-T3-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-MS-C3",
        name: "テストMSコスト3",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-MS-C4-CB",
        name: "テストMSコスト4CB",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-EXIA-C4",
        name: "ガンダムエクシアテスト",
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
        cardId: "TEST-2478-DOUBLE-O",
        name: "ダブルオーガンダムテスト",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-MA-C6",
        name: "テストMAコスト6",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["MA"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの召喚時』1ドロー。",
        effects: [{ id: "T2478-MA6-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-BOKAN-BLUE",
        name: "テスト青母艦",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["母艦"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-HAND-IMMUNE",
        name: "テスト手札耐性ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 自分の手札は相手の効果を受けない。",
        effects: [{ id: "T2478-HI-e1", kind: "globalConstraint", levels: [1], constraint: { type: "handImmuneForPid", includeNexus: true } }],
    },
    {
        cardId: "TEST-2478-TRASH-RECOVER",
        name: "テストトラッシュ回収マジック",
        type: "magic",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：自分のトラッシュのブレイヴ1枚を手札に戻す。",
        effects: [{ id: "T2478-TR-e1", kind: "magic", timing: "flash", action: { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "brave" } } }],
    },
    {
        cardId: "TEST-2478-OPP-ONBLOCK-DRAW",
        name: "テストブロック時ドロー相手",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットのブロック時』1ドロー。",
        effects: [{ id: "T2478-OBD-e1", kind: "triggered", trigger: "onBlock", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-OPP-ACCEL",
        name: "テスト相手アクセル",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "アクセル：コスト2 1ドロー。",
        effects: [{ id: "T2478-OAC-e1", kind: "handActivated", keyword: "accel", timing: "flash", cost: { pay: 2, reduction: [] }, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: "TEST-2478-GW-KIGEN",
        name: "テスト起幻創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神", "起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-BRAVE-NORM",
        name: "テスト通常ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveConditionText: "コスト1以上",
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-BRAVE-SAGA",
        name: "テスト神話ブレイヴ",
        type: "brave",
        braveKind: "saga",
        braveCondition: { minCost: 1 },
        braveConditionText: "コスト1以上",
        nexusBraveCondition: { side: "own" },
        nexusBraveConditionText: "創界神ネクサス",
        braveLevels: [{ level: 1, cores: 0, bp: 0 }],
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["神話"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-NEXUS-DESTROY-C4",
        name: "テストネクサス破壊C4",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のネクサス1つを破壊する。",
        effects: [{ id: "T2478-NDC4-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, nexus: "only" } }],
    },
    {
        cardId: "TEST-2478-NEXUS-DESTROY-C5",
        name: "テストネクサス破壊C5",
        type: "magic",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のネクサス1つを破壊する。",
        effects: [{ id: "T2478-NDC5-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, nexus: "only" } }],
    },
    {
        cardId: "TEST-2478-NEXUS-DESTROY-C6",
        name: "テストネクサス破壊C6",
        type: "magic",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のネクサス1つを破壊する。",
        effects: [{ id: "T2478-NDC6-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, nexus: "only" } }],
    },
    {
        cardId: "TEST-2478-SODETSUKI",
        name: "テスト袖付きスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["MS", "袖付き"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの召喚時』デッキから1枚オープンしトラッシュ。",
        effects: [{ id: "T2478-SD-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] } }],
    },
    {
        cardId: "TEST-2478-ZAFT-W",
        name: "テスト白ザフト",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["MS", "ザフト"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの召喚時』デッキから1枚オープンしトラッシュ。",
        effects: [{ id: "T2478-ZW-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] } }],
    },
    {
        cardId: "TEST-2478-RED-PILOT",
        name: "バナージ・リンクステスト",
        type: "brave",
        braveKind: "pilot",
        braveCondition: { family: "MS", minCost: 3 },
        braveConditionText: "MS＆コスト3以上",
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 0, bp: 1000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-UNDESTROYABLE",
        name: "テスト破壊耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 このスピリットは相手の効果で破壊されない。",
        effects: [{ id: "T2478-UD-e1", kind: "constraint", levels: [1], constraint: { type: "indestructibleByOpponentEffect" } }],
    },
    {
        cardId: "TEST-2478-HEAVY-ARMOR-RED",
        name: "テスト重装甲赤",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1【重装甲：赤】",
        effects: [{ id: "T2478-HAR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["red"] }],
    },
    {
        cardId: "TEST-2478-KIRA-BRAVE",
        name: "キラ・ヤマトテスト",
        type: "brave",
        braveKind: "pilot",
        braveCondition: { family: "MS", minCost: 3 },
        braveConditionText: "MS＆コスト3以上",
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 0, bp: 1000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-UNBLOCKABLE-ATK",
        name: "テストアンブロ＆アタック時破壊",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットのアタック時』相手のスピリット1体を破壊する。このスピリットはブロックされない。",
        effects: [
            { id: "T2478-UA-e1", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "destroy", count: 1 } },
            { id: "T2478-UA-e2", kind: "constraint", levels: [1], constraint: { type: "unblockableBy" } },
        ],
    },
    {
        cardId: "TEST-2478-MAGIC-BAN-NEXUS",
        name: "テストマジック使用禁止",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 相手は手札のマジックカードを使用できない。",
        effects: [{ id: "T2478-MBN-e1", kind: "globalConstraint", levels: [1], constraint: { type: "opponentCantUseHandCards" } }],
    },
    {
        cardId: "TEST-2478-PS7-SPIRIT",
        name: "テストPS装甲7以下",
        type: "spirit",
        colors: ["white"],
        cost: 8,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 12000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1【PS装甲：コスト7以下】",
        effects: [{ id: "T2478-PS7-e1", kind: "keyword", keyword: "psArmor", levels: [1], sourceMaxCost: 7 }],
    },
    {
        cardId: "TEST-2478-BP16000",
        name: "テストBP16000",
        type: "spirit",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 16000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "TEST-2478-IMMUNE-20000",
        name: "テスト耐性BP20000",
        type: "spirit",
        colors: ["white"],
        cost: 8,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 20000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 相手の効果を受けない。",
        effects: [{ id: "T2478-IM20-e1", kind: "constraint", levels: [1], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "ultimate", "brave", "nexus", "magic", "burst"] } }],
    },
    {
        cardId: "TEST-2478-ULT-15000",
        name: "テストアルティメット15000",
        type: "ultimate",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["究極"],
        levels: [{ level: 3, cores: 1, bp: 15000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

let seedCounter = 1
function makeState(turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(`part2478-${seedCounter++}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = "main"
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

function resolveAll(s: GameState, picker: (s: GameState) => Omit<Extract<GameAction, { type: "resolveChoice" }>, "type">): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pid = s.pendingChoice.pid
        const err = handleAction(s, pid, { type: "resolveChoice", ...picker(s) })
        assert(err === null, `resolveChoice failed (kind=${s.pendingChoice?.kind}, prompt=${s.pendingChoice?.prompt}): ${err ?? ""}`)
    }
    assert(s.pendingChoice === null, `pendingChoice did not clear after 20 steps: ${s.pendingChoice?.kind}`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function pickYesOrFirst(s: GameState): Omit<Extract<GameAction, { type: "resolveChoice" }>, "type"> {
    const c = s.pendingChoice!
    if (c.kind === "option") return { option: c.options![0]! }
    if (c.kind === "card") return { cardIndex: c.cardIndices?.[0] ?? 0 }
    if (c.kind === "target") return { instanceId: c.candidates[0]! }
    return {}
}

// =========================================================================
// 1. CB13-065 ヨハン・トリニティ（パイロット・トラッシュ耐性・スローネ3体召喚・手札マジック+コスト）
// =========================================================================
{
    // 1-a: パイロット（コア0維持・アタック/ブロック不可・合体条件）Q21150〜Q21152
    const s = makeState("p1")
    const pilot = putOnField(s, "p1", C065, 0)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pilot.instanceId), "CB13-065: コア0で消滅しない")
    const ms3 = putOnField(s, "p1", "TEST-2478-MS-C3", 1)
    const ms4 = putOnField(s, "p1", "TEST-2478-MS-C4-CB", 1)
    assert(!braveCombinableWithHost(s, "p1", ms3, C065), "CB13-065: コスト3MSには合体不可")
    assert(braveCombinableWithHost(s, "p1", ms4, C065), "CB13-065: コスト4MSに合体可")
    s.phase = "attack"
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: pilot.instanceId })
    assert(atkErr !== null, "CB13-065: スピリット状態でアタック不可")

    // 1-b: トラッシュ耐性（e1）：トラッシュにある間回収されない
    s.phase = "main"
    s.players.p1.trashCards = [C065]
    s.players.p1.hand = ["TEST-2478-TRASH-RECOVER"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.trashCards.includes(C065), "CB13-065-e1: トラッシュにあるこのカードは回収を受けない")

    // 1-c: 召喚時（e2）：別名スローネ3体を無償・召喚時なしで召喚
    const s2 = makeState("p1")
    s2.players.p1.trashCards = ["TEST-2478-THRONE-1", "TEST-2478-THRONE-2", "TEST-2478-THRONE-3"]
    s2.players.p1.hand = [C065]
    const deckBefore = s2.players.p1.deck.length
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 0 })
    resolveAll(s2, pickYesOrFirst)
    assert(s2.players.p1.field.spirits.filter((x) => getCard(x.cardId).name.includes("スローネ")).length === 3, "CB13-065-e2: 別名スローネ3体を召喚")
    assert(s2.players.p1.deck.length === deckBefore, "CB13-065-e2: 召喚時効果は発揮されない")

    // 1-d: 3枚無ければあるだけ・同名2枚は同時に選べない
    const s3 = makeState("p1")
    s3.players.p1.trashCards = ["TEST-2478-THRONE-1", "TEST-2478-THRONE-1", "TEST-2478-THRONE-2"]
    s3.players.p1.hand = [C065]
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 0 })
    resolveAll(s3, pickYesOrFirst)
    assert(s3.players.p1.field.spirits.filter((x) => getCard(x.cardId).name.includes("スローネ")).length === 2, "CB13-065-e2: 同名2枚は選べず別名2体だけ召喚")

    // 1-e: 【合体中】アタック時（e3）：スローネ3体で相手手札マジックコスト+3・手札耐性で無効（Q21153）
    const host = s2.players.p1.field.spirits.find((x) => x.cardId === "TEST-2478-THRONE-1")!
    const yohan = s2.players.p1.field.spirits.find((x) => x.cardId === C065)!
    attachBrave(s2, "p1", host, yohan)
    const baseFlameCost = getCard(FLAME_DANCE).cost
    s2.players.p2.hand = [FLAME_DANCE]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host.instanceId })
    assert(effectiveCost(s2, "p2", getCard(FLAME_DANCE)) === baseFlameCost + 3, `CB13-065-e3: スローネ3体で相手手札マジックコスト+3（実際=${effectiveCost(s2, "p2", getCard(FLAME_DANCE))}）`)
    // Q21153: 相手に手札耐性があるとコストは増えない
    putOnField(s2, "p2", "TEST-2478-HAND-IMMUNE", 0)
    assert(effectiveCost(s2, "p2", getCard(FLAME_DANCE)) === baseFlameCost, "CB13-065-e3 Q21153: 手札耐性ありならコスト増えない")
}

// =========================================================================
// 2. CB13-066 ロックオン・ストラトス［ライル・ディランディ］
// =========================================================================
{
    // 2-a: 2ドロー1破棄後、コスト4青CBを1コスト召喚（コスト3は不可）
    const s = makeState("p1")
    s.players.p1.hand = [C066, "TEST-2478-MS-C4-CB", "TEST-2478-MS-C3"]
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0, cores: 0 })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") return { option: c.options![0]! }
        if (c.kind === "card") {
            const hand = st.players[c.pid].hand
            const idxVanilla = (c.cardIndices ?? []).find((i) => hand[i] === VANILLA)
            if (idxVanilla !== undefined) return { cardIndex: idxVanilla }
            const idxCb4 = (c.cardIndices ?? []).find((i) => hand[i] === "TEST-2478-MS-C4-CB")
            return { cardIndex: idxCb4 ?? c.cardIndices?.[0] ?? 0 }
        }
        return {}
    })
    assert(s.players.p1.deck.length === deckBefore - 2, "CB13-066-e1: 2枚ドローした")
    assert(s.players.p1.trashCards.length === 1, "CB13-066-e1: 1枚破棄した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "TEST-2478-MS-C4-CB"), "CB13-066-e1: コスト4青CBを1コスト召喚")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === "TEST-2478-MS-C3"), "CB13-066-e1: コスト3CBは召喚されない")

    // 2-b: ドローを断っても破棄せず、その後の召喚は独立して行える
    const s2 = makeState("p1")
    s2.players.p1.hand = [C066, "TEST-2478-MS-C4-CB"]
    const deckBefore2 = s2.players.p1.deck.length
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 0 })
    let sawDraw = false
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") {
            if (!sawDraw) {
                sawDraw = true
                return {} // ドローを断る（optional skip）
            }
            return { option: c.options![0]! }
        }
        if (c.kind === "card") return { cardIndex: 0 }
        return {}
    })
    assert(s2.players.p1.deck.length === deckBefore2, "CB13-066-e1: ドローを断った")
    assert(s2.players.p1.trashCards.length === 0, "CB13-066-e1: ドローしなかったら破棄しない")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "TEST-2478-MS-C4-CB"), "CB13-066-e1: その後は独立して召喚できる")

    // 2-c: 【合体中】アタック時（e2）：コスト合計4まで相手スピリットを破壊
    const host = s.players.p1.field.spirits.find((x) => x.cardId === "TEST-2478-MS-C4-CB")!
    const lockon = s.players.p1.field.spirits.find((x) => x.cardId === C066)!
    attachBrave(s, "p1", host, lockon)
    const opp1 = putOnField(s, "p2", "TEST-2478-OPP-ONBLOCK-DRAW", 1) // cost 2
    const opp2 = putOnField(s, "p2", "TEST-2478-OPP-ONBLOCK-DRAW", 1) // cost 2
    const opp3 = putOnField(s, "p2", "TEST-2478-MS-C3", 1) // cost 3
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    let picked = 0
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target") {
            if (picked === 0) {
                picked++
                return { instanceId: opp1.instanceId }
            }
            if (picked === 1) {
                picked++
                return { instanceId: opp2.instanceId }
            }
            return {} // 確定（スキップ）
        }
        return {}
    })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "CB13-066-e2: コスト2の1体目破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "CB13-066-e2: コスト2の2体目破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "CB13-066-e2: 予算外のコスト3は残る")
}

// =========================================================================
// 3. CB13-067 刹那・F・セイエイ［西暦2312］
// =========================================================================
{
    // 3-a: 合体条件（Q21161）：コスト4エクシア可・コスト5以上MS可・コスト4非エクシア不可
    const s = makeState("p1")
    const exia4 = putOnField(s, "p1", "TEST-2478-EXIA-C4", 1)
    const ms4 = putOnField(s, "p1", "TEST-2478-MS-C4-CB", 1)
    const oo6 = putOnField(s, "p1", "TEST-2478-DOUBLE-O", 1)
    assert(braveCombinableWithHost(s, "p1", exia4, C067), "CB13-067 Q21161: コスト4エクシアに合体可")
    assert(!braveCombinableWithHost(s, "p1", ms4, C067), "CB13-067 Q21161: コスト4非エクシアには合体不可")
    assert(braveCombinableWithHost(s, "p1", oo6, C067), "CB13-067 Q21161: コスト6MSに合体可")

    // 3-b: 召喚時（e1）：3枚オープンし青母艦ネクサス1＋青CBスピリット1を回収、残り破棄
    s.players.p1.deck = ["TEST-2478-BOKAN-BLUE", "TEST-2478-MS-C4-CB", VANILLA, VANILLA]
    s.players.p1.hand = [C067]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 0 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes("TEST-2478-BOKAN-BLUE"), "CB13-067-e1: 青母艦ネクサスを回収")
    assert(s.players.p1.hand.includes("TEST-2478-MS-C4-CB"), "CB13-067-e1: 青CBスピリットを回収")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB13-067-e1: 残り1枚は破棄")

    // 3-c: 【合体中】アタック時（e2）：ダブルオー合体アタック中は相手場スピリットの効果停止・手札アクセルは止まらない（Q21160）
    const setsuna = s.players.p1.field.spirits.find((x) => x.cardId === C067)!
    attachBrave(s, "p1", oo6, setsuna)
    const oppBlocker = putOnField(s, "p2", "TEST-2478-OPP-ONBLOCK-DRAW", 1)
    s.players.p2.hand = ["TEST-2478-OPP-ACCEL"]
    const oppDeckBefore = s.players.p2.deck.length
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: oo6.instanceId })
    // Q21160: 相手は手札の【アクセル】を使える
    const accelErr = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "T2478-OAC-e1" })
    assert(accelErr === null, `CB13-067-e2 Q21160: 手札の【アクセル】は止められない（err=${accelErr ?? ""}）`)
    assert(s.players.p2.deck.length === oppDeckBefore - 1, "CB13-067-e2 Q21160: アクセルの1ドローが解決")
    closeFlash(s)
    // ブロックしても相手スピリットのブロック時ドローは発揮されない
    const oppDeckBeforeBlock = s.players.p2.deck.length
    act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(s.players.p2.deck.length === oppDeckBeforeBlock, "CB13-067-e2: ダブルオー合体アタック中は相手場スピリットのブロック時効果が発揮されない")

    // 3-d: 非ダブルオー合体アタック時は相手場スピリットの効果は止まらない
    const s2 = makeState("p1")
    const exiaHost = putOnField(s2, "p1", "TEST-2478-EXIA-C4", 1)
    const setsuna2 = putOnField(s2, "p1", C067, 0)
    attachBrave(s2, "p1", exiaHost, setsuna2)
    const oppBlocker2 = putOnField(s2, "p2", "TEST-2478-OPP-ONBLOCK-DRAW", 1)
    const oppDeck2 = s2.players.p2.deck.length
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: exiaHost.instanceId })
    closeFlash(s2)
    act(s2, "p2", { type: "block", instanceId: oppBlocker2.instanceId })
    assert(s2.players.p2.deck.length === oppDeck2 - 1, "CB13-067-e2: 非ダブルオー合体アタック時は相手スピリットの効果は止まらない")
}

// =========================================================================
// 4. CB13-068 アリー・アル・サーシェス
// =========================================================================
{
    // 4-a: 合体条件（MS/MA＆コスト6以上）
    const s = makeState("p1")
    const ma6 = putOnField(s, "p1", "TEST-2478-MA-C6", 1)
    const ms4 = putOnField(s, "p1", "TEST-2478-MS-C4-CB", 1)
    assert(braveCombinableWithHost(s, "p1", ma6, C068), "CB13-068: コスト6MAに合体可")
    assert(!braveCombinableWithHost(s, "p1", ms4, C068), "CB13-068: コスト4MSには合体不可")

    // 4-b: 召喚時（e1）：非起幻創界神は破壊可、起幻創界神は破壊不可・ブレイヴ破壊も可
    const gwNonKigen = putOnField(s, "p2", GW_APOLLO, 0)
    const gwKigen = putOnField(s, "p2", "TEST-2478-GW-KIGEN", 0)
    const oppBrave = putOnField(s, "p2", "TEST-2478-BRAVE-NORM", 1)
    s.players.p1.hand = [C068]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 0 })
    // モード1（ブレイヴ破壊）を選択
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") return { option: c.options![0]! }
        if (c.kind === "target") return { instanceId: oppBrave.instanceId }
        return {}
    })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBrave.instanceId), "CB13-068-e1: 相手ブレイヴ1つを破壊")
    assert(s.players.p2.field.grandwalkers.some((x) => x.instanceId === gwNonKigen.instanceId), "CB13-068-e1: 創界神は未破壊")

    // 4-c: 【合体中】アタック時回復（e2：Q21165 合体スピリットごとにターン1回）＆ライフ減少時召喚時再発揮（e3：Q21166 回数無制限・ホストの召喚時は発揮しない）
    const ali = s.players.p1.field.spirits.find((x) => x.cardId === C068)!
    attachBrave(s, "p1", ma6, ali)
    const oppBrave2 = putOnField(s, "p2", "TEST-2478-BRAVE-NORM", 1)
    const deckBefore = s.players.p1.deck.length
    s.phase = "attack"
    // 1回目アタック：回復する → ライフ減少 → 召喚時再発揮（モード2：非起幻創界神破壊。起幻創界神は残る）
    act(s, "p1", { type: "attack", instanceId: ma6.instanceId })
    resolveAll(s, pickYesOrFirst)
    assert(!ma6.isRested, "CB13-068-e2: 1回目アタックで回復")
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") {
            const gwOpt = c.options!.find((o) => o.includes("創界神"))
            return { option: gwOpt ?? c.options![0]! }
        }
        if (c.kind === "target") return { instanceId: gwNonKigen.instanceId }
        return {}
    })
    assert(!s.players.p2.field.grandwalkers.some((x) => x.instanceId === gwNonKigen.instanceId), "CB13-068-e3: ライフ減少で召喚時再発揮し非起幻創界神破壊")
    assert(s.players.p2.field.grandwalkers.some((x) => x.instanceId === gwKigen.instanceId), "CB13-068-e1: 起幻持ち創界神は破壊されない")
    assert(s.players.p1.deck.length === deckBefore, "CB13-068-e3: ホスト（MA6）の召喚時ドローは発揮されない")

    // 2回目アタック（同じ合体スピリット）：回復はできないが、ライフ減少時の召喚時再発揮は2回目もできる（Q21166）
    act(s, "p1", { type: "attack", instanceId: ma6.instanceId })
    assert(ma6.isRested, "CB13-068-e2 Q21165: 同一合体スピリットは2回目回復不可")
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") return { option: c.options![0]! }
        if (c.kind === "target") return { instanceId: oppBrave2.instanceId }
        return {}
    })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBrave2.instanceId), "CB13-068-e3 Q21166: 2回目のライフ減少でも召喚時効果を再発揮")

    // Q21165: 別の合体スピリット（2体目のアリー合体）なら回復できる
    const ma6b = putOnField(s, "p1", "TEST-2478-MA-C6", 1)
    const ali2 = putOnField(s, "p1", C068, 0)
    attachBrave(s, "p1", ma6b, ali2)
    act(s, "p1", { type: "attack", instanceId: ma6b.instanceId })
    resolveAll(s, pickYesOrFirst)
    assert(!ma6b.isRested, "CB13-068-e2 Q21165: 別の合体スピリットは回復できる")
}

// =========================================================================
// 5. CB13-069 レウルーラ［UC］
// =========================================================================
{
    // 5-a: 【弾幕：コスト4以下】（e1：Q23844）：コスト4破壊は受けず、コスト5破壊は受ける
    const s = makeState("p2")
    const n1 = putOnField(s, "p1", C069, 0)
    s.players.p2.hand = ["TEST-2478-NEXUS-DESTROY-C4", "TEST-2478-NEXUS-DESTROY-C5"]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === n1.instanceId), "CB13-069-e1 Q23844: コスト4以下の破壊を受けない")
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p1.field.nexuses.some((x) => x.instanceId === n1.instanceId), "CB13-069-e1 Q23844: コスト5以上の破壊は受ける")

    // 5-b: フラッシュ疲労でBP4000以下破壊（e2）・疲労済みでは起動不可
    const s2 = makeState("p1")
    const n2 = putOnField(s2, "p1", C069, 0)
    const attacker = putOnField(s2, "p1", VANILLA, 1)
    const oppWeak = putOnField(s2, "p2", VANILLA, 1) // BP2000
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: n2.instanceId, effectId: "CB13-069-e2" })
    resolveAll(s2, () => ({ instanceId: oppWeak.instanceId }))
    assert(n2.isRested, "CB13-069-e2: 起動で疲労した")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "CB13-069-e2: BP4000以下を破壊")
    const retryErr = handleAction(s2, "p1", { type: "activateAbility", instanceId: n2.instanceId, effectId: "CB13-069-e2" })
    assert(retryErr !== null, "CB13-069-e2: 疲労済みでは起動不可")

    // 5-c: Lv2メインステップ「袖付き」召喚時1ドロー（e3：Q23845 2つあれば2枚ドロー・Lv1は不可）
    const s3 = makeState("p1")
    putOnField(s3, "p1", C069, 1) // Lv2
    putOnField(s3, "p1", C069, 1) // Lv2（2つ目）
    putOnField(s3, "p1", C069, 0) // Lv1（誘発しない）
    s3.players.p1.hand = ["TEST-2478-SODETSUKI"]
    const deckBefore = s3.players.p1.deck.length
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    resolveAll(s3, pickYesOrFirst)
    // 召喚時の1枚オープン＋Lv2レウルーラ2つの各1ドロー＝計3枚デッキ消費
    assert(s3.players.p1.deck.length === deckBefore - 3, "CB13-069-e3 Q23845: Lv2が2つ各1ドロー＋召喚時1枚オープン（Lv1は不発）")
}

// =========================================================================
// 6. CB13-072 ヴェサリウス
// =========================================================================
{
    // 6-a: 配置時（e1：ゲームに1回同名 Q23852）：5枚オープンし白ザフト4枚まで手元、残りデッキ下
    const s = makeState("p1")
    s.players.p1.deck = ["TEST-2478-ZAFT-W", "TEST-2478-ZAFT-W", VANILLA, "TEST-2478-ZAFT-W", "TEST-2478-ZAFT-W", VANILLA]
    s.players.p1.hand = [C072, C072]
    act(s, "p1", { type: "setNexus", handIndex: 0, cores: 1 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.tegamoto.filter((x) => x === "TEST-2478-ZAFT-W").length === 4, "CB13-072-e1: 白ザフト4枚を手元に置いた")
    // Q23852: 2枚目配置では配置時効果は発揮できない
    const tegamotoBefore2 = s.players.p1.tegamoto.length
    act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    assert(s.pendingChoice === null, "CB13-072-e1 Q23852: 2枚目配置時は確認すら出ず不発")
    assert(s.players.p1.tegamoto.length === tegamotoBefore2, "CB13-072-e1 Q23852: 手元は増えない")

    // 6-b: 【弾幕：コスト5以下】（e2：Q23851）：コスト5破壊は受けずコスト6破壊は受ける
    const s2 = makeState("p2")
    const v = putOnField(s2, "p1", C072, 0)
    s2.players.p2.hand = ["TEST-2478-NEXUS-DESTROY-C5", "TEST-2478-NEXUS-DESTROY-C6"]
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.field.nexuses.some((x) => x.instanceId === v.instanceId), "CB13-072-e2 Q23851: コスト5以下の破壊を受けない")
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p1.field.nexuses.some((x) => x.instanceId === v.instanceId), "CB13-072-e2 Q23851: コスト6以上の破壊は受ける")

    // 6-c: Lv2自アタックステップ「ザフト」アタック時ボイドから1コア（e3）
    const s3 = makeState("p1")
    putOnField(s3, "p1", C072, 1) // Lv2
    const zaft = putOnField(s3, "p1", "TEST-2478-ZAFT-W", 1)
    const nonZaft = putOnField(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: nonZaft.instanceId })
    assert(nonZaft.cores === 1 && zaft.cores === 1, "CB13-072-e3: 非ザフトアタックではコア増えない")
    closeFlash(s3)
    act(s3, "p2", { type: "takeLife" })
    act(s3, "p1", { type: "attack", instanceId: zaft.instanceId })
    resolveAll(s3, () => ({ instanceId: zaft.instanceId }))
    assert(zaft.cores === 2, "CB13-072-e3: ザフトアタックでボイドから1コア増えた")
}

// =========================================================================
// 7. CB13-074 大人の特権
// =========================================================================
{
    // 7-a: オープン回収（e1）：赤「袖付き」スピリットでオープンすると手札へ、白スピリットでは不可
    const s = makeState("p1")
    s.players.p1.deck = [C074, VANILLA]
    s.players.p1.hand = ["TEST-2478-SODETSUKI"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes(C074), "CB13-074-e1: 赤袖付きスピリットのオープンで手札に加えた")

    const sW = makeState("p1")
    sW.players.p1.deck = [C074, VANILLA]
    sW.players.p1.hand = ["TEST-2478-ZAFT-W"]
    act(sW, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!sW.players.p1.hand.includes(C074), "CB13-074-e1: 白スピリットのオープンでは手札に加えられない")

    // 7-b: バースト（e2：Q26309）＋フラッシュ（e3）
    const s2 = makeState("p2")
    placeBurst(s2, "p1", C074)
    const ownSp = putOnField(s2, "p1", VANILLA, 1)
    const oppWeak = putOnField(s2, "p2", VANILLA, 1) // BP2000
    s2.players.p1.trashCards = ["TEST-2478-RED-PILOT"]
    s2.players.p2.hand = [FLAME_DANCE]
    const deckBefore = s2.players.p1.deck.length
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") return { option: c.options![0]! }
        if (c.kind === "card") return { cardIndex: 0 }
        if (c.kind === "target") {
            if (c.candidates.includes(ownSp.instanceId)) return { instanceId: ownSp.instanceId }
            if (c.candidates.includes(oppWeak.instanceId)) return { instanceId: oppWeak.instanceId }
            return { instanceId: c.candidates[0]! }
        }
        return {}
    })
    assert(s2.players.p1.deck.length === deckBefore - 1, "CB13-074-e2: バーストで1ドロー")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "TEST-2478-RED-PILOT"), "CB13-074-e3: thenPayフラッシュで赤パイロットを無償召喚")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "CB13-074-e3: その後BP5000以下を破壊")

    // 7-c: フラッシュ単体（e3）：手札にパイロットが無くてもBP5000以下を破壊できる
    const s3 = makeState("p1")
    const oppW3 = putOnField(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [C074]
    act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s3, () => ({ instanceId: oppW3.instanceId }))
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppW3.instanceId), "CB13-074-e3: パイロット不在でもその後BP5000以下を破壊")
}

// =========================================================================
// 8. CB13-075 怨念返し
// =========================================================================
{
    // 8-a: トラッシュ3枚未満では破壊耐性を貫通できない
    const s = makeState("p1")
    const ud = putOnField(s, "p2", "TEST-2478-UNDESTROYABLE", 1)
    s.players.p1.trashCards = ["TEST-2478-MS-C3", "TEST-2478-RED-PILOT"] // 2枚
    s.players.p1.hand = [C075]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s, () => ({ instanceId: ud.instanceId }))
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === ud.instanceId), "CB13-075-e1: トラッシュ2枚では破壊耐性を貫通できない")

    // 8-b: トラッシュ3枚以上で破壊耐性を貫通（Q26310）、ただし重装甲：赤は防ぐ
    const s2 = makeState("p1")
    const ud2 = putOnField(s2, "p2", "TEST-2478-UNDESTROYABLE", 1)
    const ha2 = putOnField(s2, "p2", "TEST-2478-HEAVY-ARMOR-RED", 1)
    s2.players.p1.trashCards = ["TEST-2478-MS-C3", "TEST-2478-MS-C3", "TEST-2478-RED-PILOT"] // 3枚
    s2.players.p1.hand = [C075]
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target") {
            assert(!c.candidates.includes(ha2.instanceId), "CB13-075-e1 Q26310: 重装甲：赤は貫通できない")
            return { instanceId: ud2.instanceId }
        }
        return {}
    })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === ud2.instanceId), "CB13-075-e1 Q26310: トラッシュ3枚以上で破壊耐性を貫通破壊")

    // 8-c: 枝2（バナージブレイヴあり）：相手スピリット指定→バトル終了時にバナージが場を離れていてもアタックステップ終了（Q26311）
    const s3 = makeState("p2")
    const banagher = putOnField(s3, "p1", "TEST-2478-RED-PILOT", 0)
    const oppAtk = putOnField(s3, "p2", "TEST-2478-BP16000", 1)
    s3.players.p1.hand = [C075]
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s3, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option") {
            const opt = c.options!.find((o) => o.includes("アタックステップを終了"))
            assert(opt !== undefined, "CB13-075-e1: バナージがいれば枝2を選べる")
            return { option: opt! }
        }
        if (c.kind === "target") return { instanceId: oppAtk.instanceId }
        return {}
    })
    // バナージを場から消す（Q26311）
    s3.players.p1.field.spirits = s3.players.p1.field.spirits.filter((x) => x.instanceId !== banagher.instanceId)
    closeFlash(s3)
    act(s3, "p1", { type: "takeLife" })
    assert(s3.turnPlayer === "p1", `CB13-075-e1 Q26311: バナージ不在でも指定スピリットが残ればアタックステップ終了（turnPlayer=${s3.turnPlayer}, phase=${s3.phase}）`)
}

// =========================================================================
// 9. CB13-076 SEEDを持つ者（C13B-11：相手アタック時即無償使用＋canBlockUnblockable＋braveNameContains）
// =========================================================================
{
    // 9-a: 相手スピリットアタック宣言直後にアタック時効果より先に無償使用（Q26312）
    const s = makeState("p2")
    const oppAtk = putOnField(s, "p2", "TEST-2478-UNBLOCKABLE-ATK", 1) // アタック時破壊＋ブロックされない
    const ownMs = putOnField(s, "p1", "TEST-2478-ZAFT-W", 1) // 白MS BP4000
    const kira = putOnField(s, "p1", "TEST-2478-KIRA-BRAVE", 0) // キラ・ヤマト BP+3000
    attachBrave(s, "p1", ownMs, kira)
    ownMs.isRested = true // 疲労状態でも白MSはブロックできる
    const ownOther = putOnField(s, "p1", VANILLA, 1) // 非白・非合体（後段が付かない）
    s.players.p1.hand = [C076]
    s.players.p1.reserve = 0 // コスト0でも無償使用できる
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    // C13B-11: アタック時効果より先に CB13-076 の無償使用確認が出る！
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "CB13-076-e1 Q26312: 相手アタック宣言直後に無償使用の確認が出る")
    resolveAll(s, pickYesOrFirst)
    // 先に耐性を得たので oppAtk のアタック時破壊で ownMs は破壊されない！
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownMs.instanceId), "CB13-076-e1/e2 Q26312: 先に耐性を得てアタック時破壊を耐えた")
    // BP: 4000 + 3000(brave) + 10000 = 17000
    assert(effectiveBp(s, "p1", ownMs) === 17000, `CB13-076-e2: キラ合体スピリットBP+10000（期待17000, 実際${effectiveBp(s, "p1", ownMs)}）`)
    // 非合体の ownOther は耐性がつかず破壊されている
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownOther.instanceId), "CB13-076-e2: 非合体には耐性がつかず破壊された")
    // 疲労状態かつ相手アンブロッカブルでもブロックできる！（C13B-11 canBlockUnblockable）
    assert(canBlock(s, "p1", ownMs, "p2", oppAtk) === null, "CB13-076-e2 C13B-11: 疲労状態＆ブロックされない相手をブロックできる")
    closeFlash(s)
    act(s, "p1", { type: "block", instanceId: ownMs.instanceId })
    closeFlash(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "CB13-076-e2 C13B-11: ブロック成立しBP17000 vs 10000で撃破")

    // 9-b: マジック使用禁止中は無償使用できない（Q26312）
    const s2 = makeState("p2")
    putOnField(s2, "p2", "TEST-2478-MAGIC-BAN-NEXUS", 0)
    const oppAtk2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C076]
    s2.phase = "attack"
    act(s2, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    assert(s2.pendingChoice === null, "CB13-076-e1 Q26312: マジック使用禁止中は無償使用の確認が出ない")
}

// =========================================================================
// 10. CB13-077 終末の光（C13B-12：全ブレイヴデッキ下＋創界神49コアボイド同時・BP15000以下デッキ下）
// =========================================================================
{
    // 10-a: 白オープンで手元へ（e1）・赤オープンでは不可
    const s = makeState("p1")
    s.players.p1.deck = [C077, VANILLA]
    s.players.p1.hand = ["TEST-2478-ZAFT-W"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.tegamoto.includes(C077), "CB13-077-e1: 白効果オープンで手元に置いた")

    const sR = makeState("p1")
    sR.players.p1.deck = [C077, VANILLA]
    sR.players.p1.hand = ["TEST-2478-SODETSUKI"]
    act(sR, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!sR.players.p1.tegamoto.includes(C077), "CB13-077-e1: 赤効果オープンでは手元に置けない")

    // 10-b: トラッシュのザフト9枚でコスト0使用（e2）、本来のコスト9のためPS装甲7以下を貫通（Q26313）、
    //       創界神合体ブレイヴは戻らず（Q26314）、スピリット合体ブレイヴは戻りBP低下後15000以下もデッキ下（C13B-12）
    const s2 = makeState("p1")
    s2.players.p1.hand = [C077]
    assert(effectiveCost(s2, "p1", getCard(C077)) === 9, "CB13-077-e2: トラッシュ0枚ならコスト9")
    s2.players.p1.trashCards = Array.from({ length: 9 }, () => "TEST-2478-ZAFT-W")
    assert(effectiveCost(s2, "p1", getCard(C077)) === 0, "CB13-077-e2: トラッシュにザフト9枚でコスト0")

    const oppPs7 = putOnField(s2, "p2", "TEST-2478-PS7-SPIRIT", 1)
    const oppCombBrave = putOnField(s2, "p2", "TEST-2478-BRAVE-NORM", 1)
    attachBrave(s2, "p2", oppPs7, oppCombBrave)
    const oppSpBrave = putOnField(s2, "p2", "TEST-2478-BRAVE-NORM", 1)
    const oppGw = putOnField(s2, "p2", GW_APOLLO, 5)
    const oppSaga = putOnField(s2, "p2", "TEST-2478-BRAVE-SAGA", 1)
    attachBrave(s2, "p2", oppGw, oppSaga)
    const oppBig = putOnField(s2, "p2", "TEST-2478-BP16000", 1)

    s2.players.p1.reserve = 0
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s2, pickYesOrFirst)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppSpBrave.instanceId), "CB13-077-e3 C13B-12: スピリット状態のブレイヴがデッキ下へ")
    assert(!s2.players.p2.field.combinedBraves.some((x) => x.instanceId === oppCombBrave.instanceId), "CB13-077-e3 C13B-12: スピリット合体ブレイヴがデッキ下へ")
    assert(bravesOf(s2.players.p2, oppGw).some((x) => x.instanceId === oppSaga.instanceId), "CB13-077-e3 Q26314: 創界神合体ブレイヴは戻らない")
    assert(oppGw.cores === 0, `CB13-077-e3 C13B-12: 創界神のコア5個がボイドへ（残${oppGw.cores}）`)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppPs7.instanceId), "CB13-077-e3 Q26313: ブレイヴ離脱でBP12000に下がりPS装甲7以下も貫通してデッキ下へ")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "CB13-077-e3: BP16000は残る")
}

// =========================================================================
// 11. CB13-X02 フルアーマー・ユニコーンガンダム［デストロイモード］
// =========================================================================
{
    // 11-a: アタック時（e1a Lv1-3・e2 Lv2-3 Q14223・e3 バトル終了時）
    const s = makeState("p1")
    const faux = putOnField(s, "p1", CX02, 3) // Lv2
    const oppWeak1 = putOnField(s, "p2", VANILLA, 1) // BP2000
    const oppWeak2 = putOnField(s, "p2", VANILLA, 1) // BP2000
    const oppImm20 = putOnField(s, "p2", "TEST-2478-IMMUNE-20000", 1) // 耐性BP20000
    const oppBp16 = putOnField(s, "p2", "TEST-2478-BP16000", 1) // BP16000
    const oppUlt15 = putOnField(s, "p2", "TEST-2478-ULT-15000", 1) // アルティメットBP15000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: faux.instanceId })
    resolveAll(s, pickYesOrFirst)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak1.instanceId), "CB13-X02-e1a: BP10000以下1体目破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak2.instanceId), "CB13-X02-e1a: BP10000以下2体目破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppImm20.instanceId), "CB13-X02-e2 Q14223: 耐性持ちBP20000は残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBp16.instanceId), "CB13-X02-e2 Q14223: 耐性持ちを除いた最高BP16000を破壊")

    closeFlash(s)
    const lifeBefore = s.players.p2.life
    act(s, "p2", { type: "takeLife" })
    resolveAll(s, () => ({ instanceId: oppUlt15.instanceId }))
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt15.instanceId), "CB13-X02-e3: バトル終了時にBP15000以下アルティメット破壊")
    assert(s.players.p2.life === lifeBefore - 2, "CB13-X02-e3: 相手スピリットが残っていれば追加ライフ減少なし")

    // 11-b: バトル終了時に最後の相手スピリットを破壊→相手スピリット0体（アルティメットのみ残存でも可）でライフ2個をリザーブへ
    const s2 = makeState("p1")
    const faux2 = putOnField(s2, "p1", CX02, 3) // Lv2
    const oppLastSp = putOnField(s2, "p2", "TEST-2478-PS7-SPIRIT", 1) // BP12000
    const oppUlt = putOnField(s2, "p2", "TEST-2478-ULT-15000", 1) // BP15000
    const oppBp16b = putOnField(s2, "p2", "TEST-2478-BP16000", 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: faux2.instanceId })
    resolveAll(s2, pickYesOrFirst)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppBp16b.instanceId), "CB13-X02-e2: BP16000を破壊")
    closeFlash(s2)
    s2.players.p2.life = 5
    const oppResBefore = s2.players.p2.reserve
    act(s2, "p2", { type: "takeLife" }) // ライフ 5→3
    resolveAll(s2, () => ({ instanceId: oppLastSp.instanceId }))
    assert(s2.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "CB13-X02-e3: アルティメットは残存")
    assert(s2.players.p2.life === 1, `CB13-X02-e3: 相手スピリット0体でライフ2個リザーブへ（期待1, 実際${s2.players.p2.life}）`)
    assert(s2.players.p2.reserve >= oppResBefore + 4, "CB13-X02-e3: リザーブに置かれた")

    // 11-c: ブロック時（e1b）：BP10000以下2体破壊＋Lv1ではe2は発揮しない
    const s3 = makeState("p2")
    const faux3 = putOnField(s3, "p1", CX02, 1) // Lv1
    const oppAtk3 = putOnField(s3, "p2", "TEST-2478-BP16000", 1)
    const oppW3a = putOnField(s3, "p2", VANILLA, 1)
    const oppW3b = putOnField(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: oppAtk3.instanceId })
    closeFlash(s3)
    act(s3, "p1", { type: "block", instanceId: faux3.instanceId })
    resolveAll(s3, pickYesOrFirst)
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppW3a.instanceId), "CB13-X02-e1b: ブロック時BP10000以下1体目破壊")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppW3b.instanceId), "CB13-X02-e1b: ブロック時BP10000以下2体目破壊")
}

console.log("part2478: CB13 u05 11枚 + C13B-11/C13B-12 全チェック OK ✅")
