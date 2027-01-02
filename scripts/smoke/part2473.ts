// smoke パート2473（CB13 u01：C13A-3 costMod set の atMost［CB13-013］・C13A-4 opponentSwapWithHandDisabled［CB13-016］・C13A-15 ownNexusIndestructible 通常ネクサス限定 families［CB13-008］、および CB13-001/002/003/005/006/007/008/009/011/012/013/015/016 の13枚全効果。docs/design/TENSEI_PLAN_CB13A.md・TENSEI_PARTS_CB13A.md・CB13_QA.md）
import {
    assert,
    createGame,
    destroyNexus,
    destroySpirit,
    destroyTargetsBatch,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { zoneCardCostAs } from "../../shared/cost"
import { swapWithHandCheck } from "../../shared/rules/handSwap"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const CB13_001 = "CB13-001" // ドラッツェ［袖付き］
const CB13_002 = "CB13-002" // ガザD［袖付き］
const CB13_003 = "CB13-003" // ジェスタ［ダリル機］
const CB13_005 = "CB13-005" // ジェスタ［ナイジェル機］
const CB13_006 = "CB13-006" // ドライセン［袖付き］
const CB13_007 = "CB13-007" // ギラ・ズール［ギルボア機］
const CB13_008 = "CB13-008" // ジェガン［エコーズ仕様 コンロイ機］
const CB13_009 = "CB13-009" // ジェスタ［ワッツ機］
const CB13_011 = "CB13-011" // リゼル［隊長機］
const CB13_012 = "CB13-012" // ギラ・ズール［アンジェロ・ザウパー専用機］
const CB13_013 = "CB13-013" // ユニコーンガンダム［デストロイモード ビーム・ガトリングガン装備］
const CB13_015 = "CB13-015" // ユニコーンガンダム2号機 バンシィ・ノルン［ユニコーンモード］
const CB13_016 = "CB13-016" // ローゼン・ズール

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BOKAN_NX = "SD54-014" // ネェル・アーガマ［UC］（赤・通常ネクサス・母艦/連邦）
const NORMAL_NX = "BS01-100" // ルビーの太陽（赤・通常ネクサス・母艦なし）
const GW_NX = "BS44-CP02" // 創界神ネクサス
const SD54_007 = "SD54-007" // ユニコーンガンダム［ユニコーンモード］（【NT-D】持ち）
const DESTROY_MODE = "SD54-X01" // ユニコーンガンダム［デストロイモード］（赤・シンボル2）
const ZEKHOU = "SD06-016" // 絶甲氷盾（アタックステップ終了マジック）

// テスト用の架空カード（本物と同じ必須欄をすべて備える）
const T_BP3000 = "T2473-BP3000"
const T_BP4000 = "T2473-BP4000"
const T_BP8000 = "T2473-BP8000"
const T_SUMMON_DRAW = "T2473-SUMMON-DRAW"
const T_PS4_SUMMON_DRAW = "T2473-PS4-SUMMON-DRAW"
const T_SUMMON_BRAVE = "T2473-SUMMON-BRAVE"
const T_BOKAN_GW = "T2473-BOKAN-GW"
const T_LIFE_BURST = "T2473-LIFE-BURST"
const T_FRONTAL_BRAVE = "T2473-FRONTAL-BRAVE"
const T_SINANJU = "T2473-SINANJU"
const T_PS6_NTD = "T2473-PS6-NTD"
const T_RA_CAILUM = "T2473-RA-CAILUM"

const fixtures: CardData[] = [
    {
        cardId: T_BP3000,
        name: "テストBP3000",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BP4000,
        name: "テストBP4000",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BP8000,
        name: "テストBP8000",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SUMMON_DRAW,
        name: "テスト召喚時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SUMMON_DRAW}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_PS4_SUMMON_DRAW,
        name: "テストPS装甲4召喚時ドロー",
        type: "spirit",
        colors: ["white"],
        cost: 1,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_PS4_SUMMON_DRAW}-e1`,
                kind: "keyword",
                keyword: "psArmor",
                levels: [1],
                sourceMaxCost: 4,
            },
            {
                id: `${T_PS4_SUMMON_DRAW}-e2`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SUMMON_BRAVE,
        name: "テスト召喚時ブレイヴ",
        type: "brave",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        braveCondition: { kind: ["spirit"], minCost: 1 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SUMMON_BRAVE}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_BOKAN_GW,
        name: "テスト母艦創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit", cost: { min: 3 } }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神", "母艦"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_LIFE_BURST,
        name: "テストライフ減少後バースト",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_LIFE_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_FRONTAL_BRAVE,
        name: "フル・フロンタル",
        type: "brave",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["パイロット", "袖付き"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { kind: ["spirit"], minCost: 1 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SINANJU,
        name: "シナンジュ［テスト］",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["MS", "袖付き"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PS6_NTD,
        name: "テストPS装甲6NTD",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_PS6_NTD}-e1`,
                kind: "keyword",
                keyword: "psArmor",
                levels: [1],
                sourceMaxCost: 6,
            },
            {
                id: `${T_PS6_NTD}-e2`,
                kind: "swapWithHand",
                keyword: "ntd",
                levels: [1],
                phaseTurn: { phase: "any", turn: "both" },
                refreshed: true,
                condition: { anyFieldSpiritMinSymbols: 2 },
                pick: { cardType: "spirit", nameIncludes: "デストロイモード" },
            },
        ],
    },
    {
        cardId: T_RA_CAILUM,
        name: "ラー・カイラム［テスト］",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["母艦", "連邦"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const f of fixtures) CARD_DB.set(f.cardId, f)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CB13_001).name === "ドラッツェ［袖付き］" && getCard(CB13_001).cost === 0, "CB13-001確認")
    assert(getCard(CB13_002).name === "ガザD［袖付き］" && getCard(CB13_002).cost === 1, "CB13-002確認")
    assert(getCard(CB13_003).name === "ジェスタ［ダリル機］" && getCard(CB13_003).cost === 2, "CB13-003確認")
    assert(getCard(CB13_005).name === "ジェスタ［ナイジェル機］" && getCard(CB13_005).cost === 3, "CB13-005確認")
    assert(getCard(CB13_006).name === "ドライセン［袖付き］" && getCard(CB13_006).cost === 3, "CB13-006確認")
    assert(getCard(CB13_007).name === "ギラ・ズール［ギルボア機］" && getCard(CB13_007).cost === 3, "CB13-007確認")
    assert(getCard(CB13_008).name === "ジェガン［エコーズ仕様 コンロイ機］" && getCard(CB13_008).cost === 3, "CB13-008確認")
    assert(getCard(CB13_009).name === "ジェスタ［ワッツ機］" && getCard(CB13_009).cost === 3, "CB13-009確認")
    assert(getCard(CB13_011).name === "リゼル［隊長機］" && getCard(CB13_011).cost === 4, "CB13-011確認")
    assert(getCard(CB13_012).name === "ギラ・ズール［アンジェロ・ザウパー専用機］" && getCard(CB13_012).cost === 4, "CB13-012確認")
    assert(getCard(CB13_013).name === "ユニコーンガンダム［デストロイモード ビーム・ガトリングガン装備］" && getCard(CB13_013).cost === 4, "CB13-013確認")
    assert(getCard(CB13_015).name === "ユニコーンガンダム2号機 バンシィ・ノルン［ユニコーンモード］" && getCard(CB13_015).cost === 5, "CB13-015確認")
    assert(getCard(CB13_016).name === "ローゼン・ズール" && getCard(CB13_016).cost === 6, "CB13-016確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(BOKAN_NX).type === "nexus" && getCard(BOKAN_NX).family.includes("母艦"), "BOKAN_NX確認")
    assert(getCard(NORMAL_NX).type === "nexus" && !getCard(NORMAL_NX).family.includes("母艦"), "NORMAL_NX確認")
    assert(getCard(GW_NX).nexusKind === "grandwalker", "GW_NX確認")
    assert(getCard(SD54_007).effects.some((e) => e.kind === "swapWithHand" && e.keyword === "ntd"), "SD54-007確認")
    assert(getCard(DESTROY_MODE).name.includes("デストロイモード"), "DESTROY_MODE確認")
    assert(getCard(ZEKHOU).type === "magic", "ZEKHOU確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. CB13-001 ドラッツェ［袖付き］: Lv2お互いのアタックステップBP+1000 ===")
{
    const s = game("001")
    const d = putOnField(s, "p1", CB13_001, 2) // Lv2: BP2000
    const ally = putOnField(s, "p1", CB13_002, 1) // 袖付き Lv1: BP2000
    const non = putOnField(s, "p1", VANILLA, 1) // 非袖付き: BP1000

    assert(effectiveBp(s, "p1", d) === 2000, "メインステップ中は上がらない")
    assert(effectiveBp(s, "p1", ally) === 2000, "メインステップ中は他の袖付きも上がらない")

    s.phase = "attack"
    assert(effectiveBp(s, "p1", d) === 3000, "自分アタックステップ中は自身BP+1000")
    assert(effectiveBp(s, "p1", ally) === 3000, "自分アタックステップ中は他の袖付きもBP+1000")
    assert(effectiveBp(s, "p1", non) === 1000, "非袖付きは上がらない")

    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", d) === 3000, "相手アタックステップ中もBP+1000")

    d.cores = 1 // Lv1
    assert(effectiveBp(s, "p1", d) === 1000, "Lv1時は上がらない")
    assert(effectiveBp(s, "p1", ally) === 2000, "Lv1時は他の袖付きも上がらない")
}

console.log("=== 2. CB13-002 ガザD［袖付き］: 破壊時ドロー・同時破壊（Q14100）・単体不発 ===")
{
    // 動く：他に袖付きがいるとき破壊され1ドロー
    const s1 = game("002a")
    const gaza = putOnField(s1, "p1", CB13_002, 1)
    putOnField(s1, "p1", CB13_001, 1)
    const handBefore = s1.players.p1.hand.length
    destroySpirit(s1, "p1", gaza.instanceId, "destroy", { sourcePid: "p2" })
    assert(s1.players.p1.hand.length === handBefore + 1, "他に袖付きがいるとき破壊で1ドロー")

    // 動く（Q14100）：他の袖付きと同時破壊でも1ドロー
    const s2 = game("002b")
    const gaza2 = putOnField(s2, "p1", CB13_002, 1)
    const ally2 = putOnField(s2, "p1", CB13_001, 1)
    const handBefore2 = s2.players.p1.hand.length
    destroyTargetsBatch(
        s2,
        "p2",
        [
            { pid: "p1", instanceId: gaza2.instanceId },
            { pid: "p1", instanceId: ally2.instanceId },
        ],
        { sourcePid: "p2" },
    )
    assert(s2.players.p1.hand.length === handBefore2 + 1, "Q14100: 同時破壊でも1ドロー")

    // 動かない：単体破壊ではドローしない
    const s3 = game("002c")
    const gaza3 = putOnField(s3, "p1", CB13_002, 1)
    putOnField(s3, "p1", VANILLA, 1)
    const handBefore3 = s3.players.p1.hand.length
    destroySpirit(s3, "p1", gaza3.instanceId, "destroy", { sourcePid: "p2" })
    assert(s3.players.p1.hand.length === handBefore3, "他の袖付きがいない単体破壊ではドローしない")
}

console.log("=== 3. CB13-003 ジェスタ［ダリル機］: 相手によって離脱ドロー（Q14101）＆Lv2アタック時BP3000以下破壊 ===")
{
    // e1 動く：相手のバトル破壊・効果消滅・効果バウンスで1ドロー
    const s1 = game("003a")
    const jesta = putOnField(s1, "p1", CB13_003, 1) // BP2000
    const opp = putOnField(s1, "p2", T_BP4000, 1)
    const h0 = s1.players.p1.hand.length
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: jesta.instanceId })
    passBothFlash(s1)
    handleAction(s1, "p2", { type: "block", instanceId: opp.instanceId })
    passBothFlash(s1)
    assert(s1.players.p1.hand.length === h0 + 1, "Q14101: 相手のバトル破壊で1ドロー")

    // e1 動く：相手の効果消滅で1ドロー
    const s2 = game("003b")
    putOnField(s2, "p1", CB13_003, 1)
    const otherJesta = putOnField(s2, "p1", CB13_009, 1)
    const h2 = s2.players.p1.hand.length
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === otherJesta.instanceId) || s2.players.p1.field.spirits.length === 1, "相手効果で消滅")
    assert(s2.players.p1.hand.length === h2 + 1, "Q14101: 相手効果消滅で1ドロー")

    // e1 動く：相手の効果バウンスで1ドロー
    const s3 = game("003c")
    putOnField(s3, "p1", CB13_003, 1)
    const h3 = s3.players.p1.hand.length
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s3.players.p1.hand.length === h3 + 2, "Q14101: 相手効果バウンスで手札戻り+1ドロー")

    // e1 動かない：自分の効果破壊や非ジェスタ離脱では誘発しない
    const s4 = game("003d")
    const j4 = putOnField(s4, "p1", CB13_003, 1)
    const v4 = putOnField(s4, "p1", VANILLA, 1)
    const h4 = s4.players.p1.hand.length
    destroySpirit(s4, "p1", v4.instanceId, "destroy", { sourcePid: "p2" })
    assert(s4.players.p1.hand.length === h4, "非ジェスタ離脱ではドローしない")
    destroySpirit(s4, "p1", j4.instanceId, "destroy", { sourcePid: "p1" })
    assert(s4.players.p1.hand.length === h4, "自分効果破壊ではドローしない")

    // e2 動く／動かない：Lv2アタック時にBP3000以下破壊、BP4000以上・Lv1は不可
    const s5 = game("003e")
    const j5 = putOnField(s5, "p1", CB13_003, 3) // Lv2
    const opp3000 = putOnField(s5, "p2", T_BP3000, 1)
    const opp4000 = putOnField(s5, "p2", T_BP4000, 1)
    s5.phase = "attack"
    handleAction(s5, "p1", { type: "attack", instanceId: j5.instanceId })
    assert(!s5.players.p2.field.spirits.some((sp) => sp.instanceId === opp3000.instanceId), "Lv2アタック時にBP3000以下を破壊")
    assert(s5.players.p2.field.spirits.some((sp) => sp.instanceId === opp4000.instanceId), "BP4000以上は破壊できない")

    const s6 = game("003f")
    const j6 = putOnField(s6, "p1", CB13_003, 1) // Lv1
    const opp3000b = putOnField(s6, "p2", T_BP3000, 1)
    s6.phase = "attack"
    handleAction(s6, "p1", { type: "attack", instanceId: j6.instanceId })
    assert(s6.players.p2.field.spirits.some((sp) => sp.instanceId === opp3000b.instanceId), "Lv1時は破壊しない")
}

console.log("=== 4. CB13-005 ジェスタ［ナイジェル機］: 召喚時3枚オープン・Lv2アタック時ジェスタ無償召喚＆BP8000以下3体破壊 ===")
{
    // e1 動く：3枚めくり該当を手札へ、残り破棄
    const s1 = game("005a")
    s1.players.p1.deck = [T_RA_CAILUM, CB13_008, VANILLA, VANILLA] // 上から3枚: ラー・カイラム、ジェガン、バニラ
    s1.players.p1.hand = [CB13_005]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.includes(T_RA_CAILUM) && s1.players.p1.hand.includes(CB13_008), "ラー・カイラムとジェガンを手札に加える")
    assert(s1.players.p1.trashCards.includes(VANILLA), "残りのバニラは破棄")

    // e1 動かない：対話ありでオープンを断るとデッキが減らない
    const s2 = game("005b", true)
    s2.players.p1.deck = [T_RA_CAILUM, CB13_008, VANILLA, VANILLA]
    s2.players.p1.hand = [CB13_005]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice?.kind === "option", "オープン任意確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.deck.length === 4 && s2.players.p1.trashCards.length === 0, "オープン辞退でデッキは減らない")

    // e2 動く：Lv2アタック時、手札のジェスタ2体を無償召喚→BP8000以下を3体破壊
    const s3 = game("005c")
    const n3 = putOnField(s3, "p1", CB13_005, 3) // Lv2
    s3.players.p1.hand = [CB13_003, CB13_009]
    const t1 = putOnField(s3, "p2", T_BP8000, 1)
    const t2 = putOnField(s3, "p2", T_BP4000, 1)
    const t3 = putOnField(s3, "p2", T_BP3000, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: n3.instanceId })
    assert(s3.players.p1.field.spirits.length === 3, "手札のジェスタ2体を無償召喚")
    assert(
        !s3.players.p2.field.spirits.some((sp) => sp.instanceId === t1.instanceId || sp.instanceId === t2.instanceId || sp.instanceId === t3.instanceId),
        "1体以上召喚したのでBP8000以下を3体破壊",
    )

    // e2 動かない：0体召喚では破壊が起きない
    const s4 = game("005d")
    const n4 = putOnField(s4, "p1", CB13_005, 3) // Lv2
    s4.players.p1.hand = []
    const t4 = putOnField(s4, "p2", T_BP3000, 1)
    s4.phase = "attack"
    handleAction(s4, "p1", { type: "attack", instanceId: n4.instanceId })
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === t4.instanceId), "0体召喚では破壊が起きない")
}

console.log("=== 5. CB13-006 ドライセン［袖付き］: アタック後バースト（Q14106）＆袖付きアタック時ドロー（重複不可） ===")
{
    // e1 動く：相手アタック後にバースト発動し袖付き3体回復して無償召喚
    const s1 = game("006a")
    placeBurst(s1, "p1", CB13_006)
    const a1 = putOnField(s1, "p1", CB13_001, 1)
    const a2 = putOnField(s1, "p1", CB13_002, 1)
    const a3 = putOnField(s1, "p1", CB13_007, 1)
    a1.isRested = true
    a2.isRested = true
    a3.isRested = true
    const oppAtk = putOnField(s1, "p2", T_BP3000, 1)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    handleAction(s1, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(!a1.isRested && !a2.isRested && !a3.isRested, "バーストで袖付き3体が回復")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === CB13_006), "バースト後に無償召喚")

    // e1 動く：回復対象0体でも無償召喚は実行される
    const s1b = game("006b")
    placeBurst(s1b, "p1", CB13_006)
    const oppAtk2 = putOnField(s1b, "p2", T_BP3000, 1)
    s1b.turnPlayer = "p2"
    s1b.phase = "attack"
    handleAction(s1b, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    assert(s1b.players.p1.field.spirits.some((sp) => sp.cardId === CB13_006), "対象0体でも無償召喚")

    // e2 動く／動かない：袖付きアタックで1ドロー、2体並んでも重複しない、非袖付きは誘発しない
    const s2 = game("006c")
    const d1 = putOnField(s2, "p1", CB13_006, 1)
    putOnField(s2, "p1", CB13_006, 1) // 2体目
    const non = putOnField(s2, "p1", VANILLA, 1)
    const h0 = s2.players.p1.hand.length
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: d1.instanceId })
    assert(s2.players.p1.hand.length === h0 + 1, "ドライセン2体並んでも重複せず1ドローのみ")
    passBothFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    const h1 = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "attack", instanceId: non.instanceId })
    assert(s2.players.p1.hand.length === h1, "非袖付きのアタックではドローしない")
}

console.log("=== 6. CB13-007 ギラ・ズール［ギルボア機］: 同名ターン1回オープン（Q14107）＆Lv2-3相手効果破壊時疲労残り ===")
{
    // e1 動く／動かない（Q14107）：1体目は4枚オープン＋袖付き回収、同ターン2体目は不発
    const s1 = game("007a")
    s1.players.p1.deck = [CB13_001, VANILLA, VANILLA, VANILLA, CB13_002, VANILLA, VANILLA, VANILLA]
    s1.players.p1.hand = [CB13_007, CB13_007]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.includes(CB13_001), "1体目の召喚時で袖付き1枚を回収")
    const handAfter1 = s1.players.p1.hand.length
    handleAction(s1, "p1", { type: "summon", handIndex: 0 }) // 2体目のギラ・ズール
    assert(s1.players.p1.hand.length === handAfter1 - 1, "Q14107: 同ターン2体目はターン1回で発動しない")

    // e2 動く／動かない：他のユニコーン/袖付きが相手効果破壊で疲労状態で残る。自身・バトル破壊は不可
    const s2 = game("007b")
    const gz = putOnField(s2, "p1", CB13_007, 2) // Lv2
    const uni = putOnField(s2, "p1", CB13_013, 1) // ユニコーン
    const ally = putOnField(s2, "p1", CB13_001, 1) // 袖付き
    destroySpirit(s2, "p1", uni.instanceId, "destroy", { sourcePid: "p2" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId && sp.isRested), "他のユニコーンが相手効果破壊で疲労残り")
    destroySpirit(s2, "p1", ally.instanceId, "destroy", { sourcePid: "p2" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId && sp.isRested), "他の袖付きが相手効果破壊で疲労残り")
    destroySpirit(s2, "p1", gz.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === gz.instanceId), "このスピリット自身は残せない")

    // バトル破壊は不可
    const s3 = game("007c")
    putOnField(s3, "p1", CB13_007, 2)
    const ally3 = putOnField(s3, "p1", CB13_001, 1) // BP1000
    const opp3 = putOnField(s3, "p2", T_BP4000, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: ally3.instanceId })
    passBothFlash(s3)
    handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId })
    passBothFlash(s3)
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === ally3.instanceId), "バトル破壊では残せない")
}

console.log("=== 7. CB13-008 ジェガン［エコーズ仕様 コンロイ機］: lifeToll（Q14108・Q14109）＆C13A-15 母艦通常ネクサス破壊耐性 ===")
{
    // e1 動く（Q14108）：スピリット召喚時効果はライフ1ボイドを置くか選べる。置けば発揮＆バースト不可、置かなければ不発
    const s1 = game("008a", true)
    putOnField(s1, "p1", CB13_008, 1)
    placeBurst(s1, "p1", T_LIFE_BURST)
    s1.players.p1.hand = [T_SUMMON_DRAW]
    const life0 = s1.players.p1.life
    const h0 = s1.players.p1.hand.length
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.pendingChoice?.kind === "option", "Q14108: ライフをボイドに置くか確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) // 置く
    assert(s1.players.p1.life === life0 - 1, "ライフ1個がボイドに置かれる")
    assert(s1.players.p1.hand.length === h0, "召喚時1ドローが発揮（召喚-1+ドロー1）")
    assert(s1.players.p1.burstSet === true, "この効果でバースト効果は発揮できない")

    // 置かないを選んだら召喚時不発
    const s1b = game("008b", true)
    putOnField(s1b, "p1", CB13_008, 1)
    s1b.players.p1.hand = [T_SUMMON_DRAW]
    const life1b = s1b.players.p1.life
    handleAction(s1b, "p1", { type: "summon", handIndex: 0 })
    assert(s1b.pendingChoice?.kind === "option", "確認が出る")
    handleAction(s1b, "p1", { type: "resolveChoice", option: s1b.pendingChoice!.options![1]! }) // 置かない
    assert(s1b.players.p1.life === life1b, "ライフは減らない")
    assert(s1b.players.p1.hand.length === 0, "召喚時効果は発揮しない")

    // スピリット以外のブレイヴ召喚時はライフを要求しない
    const s1c = game("008c", true)
    putOnField(s1c, "p1", CB13_008, 1)
    s1c.players.p1.hand = [T_SUMMON_BRAVE]
    const life1c = s1c.players.p1.life
    handleAction(s1c, "p1", { type: "summon", handIndex: 0 })
    assert(s1c.pendingChoice === null, "ブレイヴ召喚時はライフ支払い確認が出ない")
    assert(s1c.players.p1.life === life1c && s1c.players.p1.hand.length === 1, "ブレイヴ召喚時1ドローはライフ消費なしで発揮")

    // e1 動かない（Q14109）：【PS装甲：コスト4以下】持ちはライフを置かずに召喚時効果を発揮できる
    const s1d = game("008d", true)
    putOnField(s1d, "p2", CB13_008, 1) // 相手側のコスト3コンロイ機
    s1d.players.p1.hand = [T_PS4_SUMMON_DRAW]
    const life1d = s1d.players.p1.life
    handleAction(s1d, "p1", { type: "summon", handIndex: 0 })
    assert(s1d.pendingChoice === null, "Q14109: 【PS装甲：コスト4以下】持ちは支払い確認なし")
    assert(s1d.players.p1.life === life1d && s1d.players.p1.hand.length === 1, "Q14109: ライフを置かずに召喚時効果を発揮")

    // e2a & e2b（C13A-15）：Lv2で自身と系統「母艦」の通常ネクサスは相手効果で破壊されない
    const s2 = game("008e")
    const conroy = putOnField(s2, "p1", CB13_008, 2) // Lv2
    const bokan = putOnField(s2, "p1", BOKAN_NX, 0)
    const nonBokan = putOnField(s2, "p1", NORMAL_NX, 0)
    const bokanGw = putOnField(s2, "p1", T_BOKAN_GW, 0)
    const oppSrc = putOnField(s2, "p2", VANILLA, 1)

    resolveAction(s2, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === conroy.instanceId), "Lv2で自身は相手効果で破壊されない")

    destroyNexus(s2, "p1", bokan.instanceId, { sourcePid: "p2" })
    assert(s2.players.p1.field.nexuses.some((nx) => nx.instanceId === bokan.instanceId), "C13A-15: 系統「母艦」の通常ネクサスは相手効果で破壊されない")

    destroyNexus(s2, "p1", nonBokan.instanceId, { sourcePid: "p2" })
    assert(!s2.players.p1.field.nexuses.some((nx) => nx.instanceId === nonBokan.instanceId), "非母艦ネクサスは破壊される")

    // C13A-15 動かない：創界神ネクサスは includeGrandwalkers:false のため守られない
    destroyNexus(s2, "p1", bokanGw.instanceId, { sourcePid: "p2" })
    assert(!s2.players.p1.field.grandwalkers.some((gw) => gw.instanceId === bokanGw.instanceId), "C13A-15: 母艦を持つ創界神ネクサスは守られない")

    // Lv1時は守られない
    conroy.cores = 1
    destroyNexus(s2, "p1", bokan.instanceId, { sourcePid: "p2" })
    assert(!s2.players.p1.field.nexuses.some((nx) => nx.instanceId === bokan.instanceId), "Lv1時は母艦ネクサスも破壊される")
}

console.log("=== 8. CB13-009 ジェスタ［ワッツ機］: アタック時ネクサス破壊＆Lv2フラッシュ自身疲労で他ジェスタ/ユニコーン回復 ===")
{
    const s = game("009")
    const watts = putOnField(s, "p1", CB13_009, 2) // Lv2
    const allyJesta = putOnField(s, "p1", CB13_003, 1)
    allyJesta.isRested = true
    const oppNx = putOnField(s, "p2", NORMAL_NX, 0)
    const oppGw = putOnField(s, "p2", GW_NX, 0)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: watts.instanceId })
    assert(!s.players.p2.field.nexuses.some((nx) => nx.instanceId === oppNx.instanceId), "アタック時に相手の通常ネクサスを破壊")
    assert(s.players.p2.field.grandwalkers.some((gw) => gw.instanceId === oppGw.instanceId), "創界神ネクサスは破壊できない")

    // アタックして疲労したワッツ機は自身を疲労できない
    assert(watts.isRested, "アタック中のワッツ機は疲労中")
    const errRested = handleAction(s, "p1", { type: "activateAbility", instanceId: watts.instanceId, effectId: "CB13-009-e2" })
    assert(errRested !== null, "疲労中の自身ではコストを払えず使えない")

    // 回復状態の別ワッツ機ならフラッシュで疲労させて他のジェスタを回復できる
    const s2 = game("009b")
    const atk = putOnField(s2, "p1", VANILLA, 1)
    const watts2 = putOnField(s2, "p1", CB13_009, 2) // Lv2・回復状態
    const allyJesta2 = putOnField(s2, "p1", CB13_003, 1)
    allyJesta2.isRested = true
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p2", { type: "pass" }) // p1優先権へ
    const errOk = handleAction(s2, "p1", { type: "activateAbility", instanceId: watts2.instanceId, effectId: "CB13-009-e2" })
    assert(errOk === null, "回復状態のLv2ワッツ機はフラッシュ効果を使える")
    assert(watts2.isRested && !allyJesta2.isRested, "自身疲労で他のジェスタを回復")
}

console.log("=== 9. CB13-011 リゼル［隊長機］: アタック時1+1ドロー＆Lv2-3連邦相手効果破壊時手札戻り ===")
{
    // e1 動く／動かない
    const s1 = game("011a")
    const r1 = putOnField(s1, "p1", CB13_011, 1)
    putOnField(s1, "p1", CB13_003, 1) // 他の連邦
    const h0 = s1.players.p1.hand.length
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: r1.instanceId })
    assert(s1.players.p1.hand.length === h0 + 2, "他の連邦がいるので1+1の計2ドロー")

    const s2 = game("011b")
    const r2 = putOnField(s2, "p1", CB13_011, 1)
    const h2 = s2.players.p1.hand.length
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: r2.instanceId })
    assert(s2.players.p1.hand.length === h2 + 1, "自身のみでは1ドロー止まり")

    // e2 動く／動かない
    const s3 = game("011c")
    const r3 = putOnField(s3, "p1", CB13_011, 2) // Lv2
    const ally3 = putOnField(s3, "p1", CB13_003, 1) // 連邦
    destroySpirit(s3, "p1", ally3.instanceId, "destroy", { sourcePid: "p2" })
    assert(s3.players.p1.hand.includes(CB13_003), "Lv2で自分の連邦スピリットが相手効果破壊時に手札へ戻る")

    r3.cores = 1 // Lv1
    destroySpirit(s3, "p1", r3.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s3.players.p1.hand.includes(CB13_011), "Lv1時は手札に戻せない")
}

console.log("=== 10. CB13-012 ギラ・ズール［アンジェロ・ザウパー専用機］: アタックステップ終了不可・アタック時ドロー・Lv2フラッシュ破壊 ===")
{
    // e1 動く：フル・フロンタル合体スピリットがいれば相手のアタックステップ終了を封じる
    const s1 = game("012a")
    const angelo = putOnField(s1, "p1", CB13_012, 1)
    const host = putOnField(s1, "p1", CB13_002, 1)
    const frontal = putOnField(s1, "p1", T_FRONTAL_BRAVE, 1)
    attachBrave(s1, "p1", host, frontal)
    s1.players.p2.hand = [ZEKHOU]
    const h0 = s1.players.p1.hand.length
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: angelo.instanceId })
    assert(s1.players.p1.hand.length === h0 + 1, "e2: アタック時に1ドロー")
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "絶甲氷盾を使用")
    passBothFlash(s1)
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.turnPlayer === "p1" && s1.phase === "attack", "e1: フル・フロンタル合体スピリットがいるのでアタックステップが終了しない")

    // e1 動かない：フル・フロンタル合体スピリットがいなければ終了する
    const s2 = game("012b")
    const angelo2 = putOnField(s2, "p1", CB13_012, 1)
    s2.players.p2.hand = [ZEKHOU]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: angelo2.instanceId })
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "絶甲氷盾を使用（非合体）")
    passBothFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.turnPlayer !== "p1" || s2.phase !== "attack", "フル・フロンタル合体スピリットがいないのでアタックステップが終了する")

    // e3 動く／動かない：Lv2フラッシュ自身疲労でBP7000以下破壊
    const s3 = game("012c")
    const angelo3 = putOnField(s3, "p1", CB13_012, 2) // Lv2
    const attacker = putOnField(s3, "p1", VANILLA, 1)
    const opp4000 = putOnField(s3, "p2", T_BP4000, 1)
    const opp8000 = putOnField(s3, "p2", T_BP8000, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: angelo3.instanceId, effectId: "CB13-012-e3" })
    assert(err3 === null, "Lv2フラッシュ効果を発動")
    assert(angelo3.isRested, "自身が疲労")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === opp4000.instanceId), "BP7000以下を破壊")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === opp8000.instanceId), "BP8000以上は破壊できない")
}

console.log("=== 11. CB13-013 ユニコーンガンダム［デストロイモード ビーム・ガトリングガン装備］: C13A-3コスト3化・バウンス耐性・アタック/ブロック時BP合計6000 ===")
{
    // e1（C13A-3）動く／動かない：相手場に袖付き不在でコスト3（赤3軽減で0コスト）、いるとコスト4（1コスト）
    const s1 = game("013a")
    putOnField(s1, "p1", VANILLA, 1)
    putOnField(s1, "p1", VANILLA, 1)
    putOnField(s1, "p1", VANILLA, 1) // 赤シンボル3つ
    const c13 = getCard(CB13_013)
    assert(zoneCardCostAs(s1, "p1", c13, "hand") === 3, "C13A-3: 相手場に袖付き不在なら手札コスト3")
    assert(effectiveCost(s1, "p1", c13) === 0, "C13A-3: コスト3に軽減3で0コスト召喚可")

    putOnField(s1, "p2", CB13_001, 1) // 相手場に袖付き追加
    assert(zoneCardCostAs(s1, "p1", c13, "hand") === undefined, "C13A-3: 相手場に袖付きがいるとコスト3化が外れる")
    assert(effectiveCost(s1, "p1", c13) === 1, "C13A-3: 元のコスト4に軽減3で1コスト")

    // e2 動く／動かない：自分のユニコーンすべてが相手効果バウンス（手札・デッキ）を防ぐ
    const s2 = game("013b")
    const uni = putOnField(s2, "p1", CB13_013, 1)
    const uni2 = putOnField(s2, "p1", CB13_015, 1)
    const non = putOnField(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p2", null, { type: "return", to: "hand", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "自身は手札戻りを防ぐ")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === uni2.instanceId), "他のユニコーンも手札戻りを防ぐ")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === non.instanceId), "非ユニコーンは戻る")
    resolveAction(s2, "p2", null, { type: "return", to: "deckBottom", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "デッキ戻りも防ぐ")
    destroySpirit(s2, "p1", uni.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "破壊は防げない")

    // e3a 動く：Lv2アタック時にBP合計6000まで同時破壊
    const s3 = game("013c")
    const u3 = putOnField(s3, "p1", CB13_013, 3) // Lv2
    const o1 = putOnField(s3, "p2", T_BP3000, 1)
    const o2 = putOnField(s3, "p2", T_BP3000, 1)
    const o3 = putOnField(s3, "p2", T_BP8000, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: u3.instanceId })
    assert(
        !s3.players.p2.field.spirits.some((sp) => sp.instanceId === o1.instanceId || sp.instanceId === o2.instanceId),
        "e3a: Lv2アタック時にBP3000を2体（合計6000）破壊",
    )
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === o3.instanceId), "BP8000は残る")

    // e3b 動く：Lv2ブロック時にもBP合計6000まで破壊
    const s4 = game("013d")
    const u4 = putOnField(s4, "p1", CB13_013, 3) // Lv2
    const atk4 = putOnField(s4, "p2", T_BP8000, 1)
    const o4a = putOnField(s4, "p2", T_BP3000, 1)
    const o4b = putOnField(s4, "p2", T_BP3000, 1)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    handleAction(s4, "p2", { type: "attack", instanceId: atk4.instanceId })
    passBothFlash(s4)
    handleAction(s4, "p1", { type: "block", instanceId: u4.instanceId })
    assert(
        !s4.players.p2.field.spirits.some((sp) => sp.instanceId === o4a.instanceId || sp.instanceId === o4b.instanceId),
        "e3b: Lv2ブロック時にBP3000を2体（合計6000）破壊",
    )
}

console.log("=== 12. CB13-015 ユニコーンガンダム2号機 バンシィ・ノルン［ユニコーンモード］: 【NT-D】（Q14117）＆Lv2シンボル固定（Q14118） ===")
{
    // e1 & e2 動く（Q14117・Q14118）：Lv2フラッシュで相手スピリットを赤シンボル2に固定→【NT-D】条件を満たし、相手創界神のコア全ボイド→手札デストロイモードと回復入れ替え
    const s = game("015a")
    const banshee1 = putOnField(s, "p1", CB13_015, 2) // Lv2
    const banshee2 = putOnField(s, "p1", CB13_015, 2) // 2体目（Q14118確認用）
    const oppSp = putOnField(s, "p2", T_BP3000, 1) // 元はシンボル1
    const oppGw = putOnField(s, "p2", GW_NX, 3) // 相手創界神コア3個
    s.players.p1.hand = [DESTROY_MODE]

    // シンボル2つ以上不在時は【NT-D】不可
    assert(typeof swapWithHandCheck(s, "p1", banshee1, "CB13-015-e1") === "string", "シンボル2つ以上不在時は【NT-D】不可")

    // バトルに入ってフラッシュへ
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: banshee1.instanceId })
    handleAction(s, "p2", { type: "pass" })

    // e2 で相手スピリットのシンボルを赤シンボル2つに固定
    const errFix = handleAction(s, "p1", { type: "activateAbility", instanceId: banshee1.instanceId, effectId: "CB13-015-e2" })
    assert(errFix === null, "e2: シンボル固定を発動")
    assert(instanceSymbolCount(oppSp) === 2, "相手スピリットがシンボル2つに固定された")

    // 同じ個体では同ターン2回目不可、2体目なら可（Q14118）
    handleAction(s, "p2", { type: "pass" })
    const errDup = handleAction(s, "p1", { type: "activateAbility", instanceId: banshee1.instanceId, effectId: "CB13-015-e2" })
    assert(errDup !== null, "同個体の2回目は不可")
    const errSecond = handleAction(s, "p1", { type: "activateAbility", instanceId: banshee2.instanceId, effectId: "CB13-015-e2" })
    assert(errSecond === null, "Q14118: 2体目は別枠で発動できる")

    // シンボル2つ以上が場にできたので【NT-D】発動
    handleAction(s, "p2", { type: "pass" })
    assert(banshee1.isRested, "アタック中のバンシィ1は疲労中")
    const errNtd = handleAction(s, "p1", { type: "activateAbility", instanceId: banshee1.instanceId, effectId: "CB13-015-e1" })
    assert(errNtd === null, "Q14117: 【NT-D】発動成功")
    assert(oppGw.cores === 0, "Q14117: 相手の創界神ネクサスのコアすべてがボイドに置かれた")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === DESTROY_MODE && !sp.isRested),
        "手札のデストロイモードと回復状態で入れ替わった",
    )
    assert(s.players.p1.hand.includes(CB13_015), "元のバンシィは手札に戻った")
}

console.log("=== 13. CB13-016 ローゼン・ズール: 召喚時5枚オープン＆C13A-4相手【NT-D】封じ＆Lv2-3フラッシュ破壊（Q14119） ===")
{
    // e1 動く：5枚オープンしシナンジュを無償召喚、残りはデッキの上か下だけに戻す
    const s1 = game("016a")
    s1.players.p1.deck = [T_SINANJU, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s1.players.p1.hand = [CB13_016]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === T_SINANJU), "e1: シナンジュを無償召喚")
    assert(s1.players.p1.deck.length === 5, "残った4枚はデッキに戻った（元6-召喚1=5）")

    // e2（C13A-4）動く／動かない：相手スピリットの【NT-D】を封じ、自分の【NT-D】や耐性持ち相手【NT-D】は封じない
    const s2 = game("016b")
    const rozen = putOnField(s2, "p1", CB13_016, 1) // p1のローゼン・ズール（コスト6）
    putOnField(s2, "p1", DESTROY_MODE, 1) // シンボル2つ以上を場に用意
    const ownNtd = putOnField(s2, "p1", SD54_007, 1)
    const oppNtd = putOnField(s2, "p2", SD54_007, 1)
    const oppPs6Ntd = putOnField(s2, "p2", T_PS6_NTD, 1)
    s2.players.p1.hand = [DESTROY_MODE]
    s2.players.p2.hand = [DESTROY_MODE]

    // 自分の【NT-D】はメインステップで使える（封じない）
    assert(typeof swapWithHandCheck(s2, "p1", ownNtd, "SD54-007-e2") !== "string", "C13A-4: 自分の【NT-D】は封じない")

    // 相手ターン・メインステップで相手の【NT-D】は封じられる
    s2.turnPlayer = "p2"
    s2.phase = "main"
    const blocked = swapWithHandCheck(s2, "p2", oppNtd, "SD54-007-e2")
    assert(typeof blocked === "string", `C13A-4: 相手スピリットの【NT-D】は封じられる（結果=${String(blocked)}）`)
    const errBlocked = handleAction(s2, "p2", { type: "activateAbility", instanceId: oppNtd.instanceId, effectId: "SD54-007-e2" })
    assert(errBlocked !== null, "C13A-4: handleAction でも相手の【NT-D】は弾かれる")

    // 【PS装甲：コスト6以下】を持つ相手スピリットの【NT-D】は通る
    assert(typeof swapWithHandCheck(s2, "p2", oppPs6Ntd, `${T_PS6_NTD}-e2`) !== "string", "C13A-4: 耐性持ち相手スピリットの【NT-D】は封じない")

    // ローゼン・ズールが場を離れれば相手の【NT-D】も通る
    destroySpirit(s2, "p1", rozen.instanceId, "destroy", { sourcePid: "p2" })
    assert(typeof swapWithHandCheck(s2, "p2", oppNtd, "SD54-007-e2") !== "string", "C13A-4: ローゼン・ズール離脱後は相手の【NT-D】が使える")

    // e3 動く（Q14119）：コア2個（Lv2）の自身から1コスト支払ってLv1になってもBP7000以下を破壊
    const s3 = game("016c")
    const r3 = putOnField(s3, "p1", CB13_016, 2) // Lv2・コア2個
    s3.players.p1.reserve = 0 // リザーブ0なので自身のコアから1個支払う
    const opp4000 = putOnField(s3, "p2", T_BP4000, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: r3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: r3.instanceId, effectId: "CB13-016-e3" })
    assert(err3 === null, "Q14119: コア2個の自身から1コスト支払って発動")
    assert(r3.cores === 1, "自身はコア1個（Lv1）になった")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === opp4000.instanceId), "Q14119: Lv1になるのと同時にBP7000以下を破壊")

    // e3 動かない：Lv1時・メインステップは不可
    const s4 = game("016d")
    const r4 = putOnField(s4, "p1", CB13_016, 1) // Lv1
    putOnField(s4, "p2", T_BP4000, 1)
    s4.phase = "attack"
    handleAction(s4, "p1", { type: "attack", instanceId: r4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: r4.instanceId, effectId: "CB13-016-e3" }) !== null, "Lv1時は使えない")
}

// テスト用の架空カードを掃除
for (const f of fixtures) CARD_DB.delete(f.cardId)

console.log("すべてのチェックに合格しました 🎉（part2473）")
