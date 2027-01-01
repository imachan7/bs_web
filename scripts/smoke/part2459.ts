// smoke パート2459（BS54 u15：BS54-TX01/TX01_B・BS54-TX02/TX02_B・BS54-X03 ＋ F54A-12/13/15・カウント6扱い・【Cブレイク】）
// Q1336・Q1337・Q8549〜Q8554・Q23189〜Q23203
import {
    act,
    assert,
    createGame,
    createInstance as rawCreateInstance,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount, countOf, spendCount } from "../../server/src/logic/count"
import { flipCard } from "../../server/src/logic/flip"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"
import { endTurn } from "../../server/src/logic/PhaseManager"
import { oracleDeployItems } from "../../server/src/logic/grandwalker/oracle"
import { validateBlock } from "../../server/src/logic/RuleValidator"
import { effectiveCost } from "../../shared/cost"
import { boardCountOf } from "../../shared/rules/count"
import { effectStoppedFor } from "../../shared/rules/effectStop"
import { currentLevel, effectiveBp } from "../../shared/rules"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import type { CardData, CardDataSource, EffectAction, EffectDef, GameState } from "../../server/src/type"

const TX01 = "BS54-TX01" // 聖龍帝の大創界石
const TX01_B = "BS54-TX01_B" // 聖龍帝ディクト・ゼレン
const TX02 = "BS54-TX02" // 魔術皇の大創界石
const TX02_B = "BS54-TX02_B" // 魔術皇ア＝ズーラ
const X03 = "BS54-X03" // 蛇皇龍ガルメジャード
const ALEX = "BS43-071" // 選ばれし探索者アレックス（6色・コスト4・バースト召喚＋その後）
const ZEKKO = "SD06-016" // 絶甲氷盾（アタックステップ終了マジック）
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.turn = 2
    s.phase = "main"
    return s
}

function createInstance(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function finishUnblocked(s: GameState, defPid: "p1" | "p2" = "p2"): void {
    const atkPid = defPid === "p1" ? "p2" : "p1"
    act(s, defPid, { type: "pass" })
    act(s, atkPid, { type: "pass" })
    takeLifeAndResolve(s, defPid)
    // ライフの[ソウルコア]を減らすかなど、途中の質問には先頭で答える
    for (let k = 0; k < 10 && s.pendingChoice !== null; k++) {
        const pc = s.pendingChoice
        act(s, pc.pid, { type: "resolveChoice", ...(pc.options !== undefined ? { option: pc.options[0]! } : { instanceId: pc.candidates[0]! }) })
    }
}

function registerSynthetic(card: CardData): () => void {
    CARD_DB.set(card.cardId, card)
    return () => {
        CARD_DB.delete(card.cardId)
    }
}

// ---- 1. 負の型テスト（@ts-expect-error：必須欄の欠落や他枝の欄混入を型で弾く） ----
function _typeErrorChecks(): void {
    const _badFill1: EffectDef = {
        id: "ERR-FILL-1",
        kind: "reductionFill",
        scope: "colored",
        levels: [1],
        targets: [{ on: ["summon"], pick: { family: "起幻" } }],
        // @ts-expect-error colors は必須
        count: 2,
        uniqueByName: true,
    }
    const _badFill2: EffectDef = {
        id: "ERR-FILL-2",
        kind: "reductionFill",
        scope: "colored",
        levels: [1],
        // @ts-expect-error scope:"colored" では pick ではなく targets を使う
        pick: { family: "起幻" },
        colors: ["red"],
        count: 2,
        uniqueByName: true,
    }
    const _badStop: EffectDef = {
        id: "ERR-STOP-1",
        kind: "effectStop",
        levels: [1],
        // @ts-expect-error kinds 枝は maxPrintedCost・minColors が必須
        stop: { side: "both", kinds: ["spirit"] },
    }
    const _badBonus: EffectAction = {
        type: "registerTurnDrawBonus",
        amount: 2,
        sourceFilter: { family: "起幻", onlyColor: "purple" },
        sourceType: "spirit",
        // @ts-expect-error oncePerEffect・optional は必須
    }
    const _badStartDiscard: CardDataSource = {
        cardId: "ERR-START-1",
        name: "誤記",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "ERR-START-1-e1",
                kind: "handStartStepDiscard",
                // @ts-expect-error handStartStepDiscard に levels は書けない
                levels: null,
                action: { type: "draw", count: 1 },
            },
        ],
    }
    void _badFill1
    void _badFill2
    void _badStop
    void _badBonus
    void _badStartDiscard
}
void _typeErrorChecks

// ---- テスト用ダミーカード群 ----
const RED_KIGEN_C3: CardData = {
    cardId: "TEST-2459-RED-KIGEN-C3",
    name: "テスト赤起幻C3",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: ["red", "red"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const RED_KIGEN_C2: CardData = {
    ...RED_KIGEN_C3,
    cardId: "TEST-2459-RED-KIGEN-C2",
    name: "テスト赤起幻C2",
    cost: 2,
    reduction: ["red", "purple"],
}
const BLUE_KIGEN_NEXUS: CardData = {
    cardId: "TEST-2459-BLUE-KIGEN-NX",
    name: "テスト青起幻ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["blue"],
    cost: 4,
    reduction: ["blue", "blue"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const RED_BLUE_KIGEN: CardData = {
    ...RED_KIGEN_C3,
    cardId: "TEST-2459-RB-KIGEN",
    name: "テスト赤青混色起幻",
    colors: ["red", "blue"],
    reduction: ["red", "blue"],
}
const RED_NON_KIGEN: CardData = {
    ...RED_KIGEN_C3,
    cardId: "TEST-2459-RED-NONKIGEN",
    name: "テスト赤非起幻C3",
    family: ["古竜"],
}
const RED_KIGEN_MAGIC: CardData = {
    cardId: "TEST-2459-RED-KIGEN-MG",
    name: "テスト赤起幻マジック",
    type: "magic",
    colors: ["red"],
    cost: 4,
    reduction: ["red", "red"],
    family: ["起幻"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: "TEST-2459-MG-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
}
const SIX_COLOR_C6_SPIRIT: CardData = {
    cardId: "TEST-2459-6C-C6-SP",
    name: "テスト6色C6スピリット",
    type: "spirit",
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [
        { id: "TEST-2459-6C-C6-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 1 } },
        { id: "TEST-2459-6C-C6-e2", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 3000 } },
    ],
}
const SIX_COLOR_C7_SPIRIT: CardData = {
    ...SIX_COLOR_C6_SPIRIT,
    cardId: "TEST-2459-6C-C7-SP",
    name: "テスト6色C7スピリット",
    cost: 7,
    effects: [{ id: "TEST-2459-6C-C7-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 3000 } }],
}
const FIVE_COLOR_C4_SPIRIT: CardData = {
    ...SIX_COLOR_C6_SPIRIT,
    cardId: "TEST-2459-5C-C4-SP",
    name: "テスト5色C4スピリット",
    colors: ["red", "purple", "green", "white", "yellow"],
    cost: 4,
    effects: [{ id: "TEST-2459-5C-C4-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 3000 } }],
}
const SIX_COLOR_C6_ULT: CardData = {
    cardId: "TEST-2459-6C-C6-ULT",
    name: "テスト6色C6アルティメット",
    type: "ultimate",
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [{ id: "TEST-2459-6C-C6-ULT-e1", kind: "aura", levels: [3], aura: { type: "bp", target: "self", amount: 2000 } }],
}
const SIX_COLOR_C6_NEXUS: CardData = {
    cardId: "TEST-2459-6C-C6-NX",
    name: "テスト6色C6ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    cost: 6,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [{ id: "TEST-2459-6C-C6-NX-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", bp: 2000 } }],
}
const SIX_COLOR_C4_GW: CardData = {
    cardId: "TEST-2459-6C-C4-GW",
    name: "テスト6色C4創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [{ family: "起幻" }], limit: null },
    coreLimit: null,
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    cost: 4,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [{ id: "TEST-2459-6C-C4-GW-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", bp: 2000 } }],
}
const SIX_COLOR_IMMUNE_SP: CardData = {
    ...SIX_COLOR_C6_SPIRIT,
    cardId: "TEST-2459-6C-IMMUNE",
    name: "テスト6色耐性持ち",
    effects: [
        { id: "TEST-2459-6C-IMM-e1", kind: "constraint", levels: [1], constraint: { type: "immuneToEffects", from: "opponent", against: ["nexus"] } },
        { id: "TEST-2459-6C-IMM-e2", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 3000 } },
    ],
}
const BLUE_BRAVE: CardData = {
    cardId: "TEST-2459-BLUE-BRAVE",
    name: "テスト青ブレイヴ",
    type: "brave",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 1 },
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [{ id: "TEST-2459-BRAVE-e1", kind: "aura", levels: [1], whileCombined: true, aura: { type: "bp", target: "self", amount: 4000 } }],
}
const PURPLE_KIGEN_DRAWER: CardData = {
    cardId: "TEST-2459-PURP-KIGEN-DRAW",
    name: "テスト紫起幻ドロー",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        { id: "TEST-2459-PD-e1", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } },
    ],
}
const PURPLE_KIGEN_DOUBLE_DRAW: CardData = {
    ...PURPLE_KIGEN_DRAWER,
    cardId: "TEST-2459-PURP-KIGEN-2DRAW",
    name: "テスト紫起幻2回ドロー",
    effects: [
        {
            id: "TEST-2459-PD2-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "sequence", actions: [{ type: "draw", count: 1 }, { type: "draw", count: 1 }] },
        },
    ],
}
const PURPLE_RED_KIGEN_DRAWER: CardData = {
    ...PURPLE_KIGEN_DRAWER,
    cardId: "TEST-2459-PR-KIGEN-DRAW",
    name: "テスト紫赤起幻ドロー",
    colors: ["purple", "red"],
}
const COUNT_AURA_SP: CardData = {
    cardId: "TEST-2459-COUNT-AURA",
    name: "テストカウント参照スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 1000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        { id: "TEST-2459-CA-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amountPer: 1000, counter: "ownCount" } },
    ],
}
const CBREAK_SECOND: CardData = {
    cardId: "TEST-2459-CBREAK-2",
    name: "テスト別名Cブレイク",
    type: "spirit",
    colors: ["purple"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-2459-CB2-e1",
            kind: "triggered",
            keyword: "cBreak",
            trigger: "onAttack",
            levels: [1],
            oncePerGameByKeyword: "cBreak",
            optional: true,
            action: { type: "spendCount", side: "own", count: 2, then: { type: "draw", count: 1 } },
        },
    ],
}

const cleanups = [
    RED_KIGEN_C3,
    RED_KIGEN_C2,
    BLUE_KIGEN_NEXUS,
    RED_BLUE_KIGEN,
    RED_NON_KIGEN,
    RED_KIGEN_MAGIC,
    SIX_COLOR_C6_SPIRIT,
    SIX_COLOR_C7_SPIRIT,
    FIVE_COLOR_C4_SPIRIT,
    SIX_COLOR_C6_ULT,
    SIX_COLOR_C6_NEXUS,
    SIX_COLOR_C4_GW,
    SIX_COLOR_IMMUNE_SP,
    BLUE_BRAVE,
    PURPLE_KIGEN_DRAWER,
    PURPLE_KIGEN_DOUBLE_DRAW,
    PURPLE_RED_KIGEN_DRAWER,
    COUNT_AURA_SP,
    CBREAK_SECOND,
].map(registerSynthetic)

try {
    // =========================================================================
    // A. BS54-TX01（聖龍帝の大創界石）＋ F54A-12（色限定 reductionFill）
    // =========================================================================
    {
        const s = makeGame("2459-tx01-f54a12")
        const stone = createInstance(TX01, 0)
        s.players.p1.field.creationStones.push(stone)

        // 赤1色「起幻」スピリット（軽減 [赤, 赤]）→ 2つ満たす（4→2）
        assert(effectiveCost(s, "p1", RED_KIGEN_C3) === 2, `TX01 赤1色起幻スピリットは2軽減(実=${effectiveCost(s, "p1", RED_KIGEN_C3)})`)
        // 青1色「起幻」ネクサス（軽減 [青, 青]）→ 2つ満たす（4→2）
        assert(effectiveCost(s, "p1", BLUE_KIGEN_NEXUS) === 2, `TX01 青1色起幻ネクサスは2軽減(実=${effectiveCost(s, "p1", BLUE_KIGEN_NEXUS)})`)
        // 赤1色「起幻」で軽減 [赤, 紫] → [赤]だけ1つ満たし、[紫]は満たさない（2→1）
        assert(effectiveCost(s, "p1", RED_KIGEN_C2) === 1, `TX01 [赤,紫]軽減は赤だけ1軽減(実=${effectiveCost(s, "p1", RED_KIGEN_C2)})`)
        // カード名「聖龍帝の大創界石」（赤青2色・軽減 [赤, 青]）配置 → 2つ満たす（4→2）
        assert(effectiveCost(s, "p1", getCard(TX01)) === 2, `TX01 同名配置は2軽減(実=${effectiveCost(s, "p1", getCard(TX01))})`)
        // 赤青混色の別「起幻」スピリット → 対象外（4→4）
        assert(effectiveCost(s, "p1", RED_BLUE_KIGEN) === 4, `TX01 赤青混色の別起幻は対象外(実=${effectiveCost(s, "p1", RED_BLUE_KIGEN)})`)
        // 非「起幻」の赤1色スピリット → 対象外（4→4）
        assert(effectiveCost(s, "p1", RED_NON_KIGEN) === 4, `TX01 非起幻は対象外(実=${effectiveCost(s, "p1", RED_NON_KIGEN)})`)
        // マジックカード → 対象外（4→4）
        assert(effectiveCost(s, "p1", RED_KIGEN_MAGIC, true) === 4, `TX01 マジックは対象外(実=${effectiveCost(s, "p1", RED_KIGEN_MAGIC, true)})`)

        // 〔重複不可〕：2枚目の TX01 を置いても 2つまで（4→2のまま）
        s.players.p1.field.creationStones.push(createInstance(TX01, 0))
        const redCost6: CardData = { ...RED_KIGEN_C3, cardId: "TEST-2459-RED-C6", cost: 6, reduction: ["red", "red", "red", "red"] }
        const undoC6 = registerSynthetic(redCost6)
        assert(effectiveCost(s, "p1", redCost6) === 4, `TX01 2枚あっても重複不可で2軽減のみ(実=${effectiveCost(s, "p1", redCost6)})`)
        undoC6()
    }

    // =========================================================================
    // B. BS54-TX01 《解封》（起幻・コスト3以上のアタック）＆ 《転醒》（コア4個以上）
    // =========================================================================
    {
        const s = makeGame("2459-tx01-unseal-rebirth")
        s.phase = "attack"
        const stone = createInstance(TX01, 0)
        s.players.p1.field.creationStones.push(stone)
        const spC2 = putOnField(s, "p1", RED_KIGEN_C2.cardId, 1)
        const spNonKigen = putOnField(s, "p1", RED_NON_KIGEN.cardId, 1)
        const spC3 = putOnField(s, "p1", RED_KIGEN_C3.cardId, 1)

        // コスト2の起幻アタック → 解封しない
        act(s, "p1", { type: "attack", instanceId: spC2.instanceId })
        assert(stone.cores === 0, `TX01 コスト2起幻アタックは解封しない(cores=${stone.cores})`)
        finishUnblocked(s)

        // 非起幻コスト3アタック → 解封しない
        act(s, "p1", { type: "attack", instanceId: spNonKigen.instanceId })
        assert(stone.cores === 0, `TX01 非起幻アタックは解封しない(cores=${stone.cores})`)
        finishUnblocked(s)

        // コスト3以上の起幻アタック → 解封+1
        act(s, "p1", { type: "attack", instanceId: spC3.instanceId })
        assert(stone.cores === 1, `TX01 コスト3以上起幻アタックで解封+1(cores=${stone.cores})`)
        finishUnblocked(s)

        // コア3個→4個到達で《転醒》し、BS54-TX01_B へ裏返る（1個残してボイド・カウント+1・他全破壊）
        stone.cores = 3
        spC3.isRested = false
        const oppSp = putOnField(s, "p2", SIX_COLOR_C6_SPIRIT.cardId, 1)
        const oppImm = putOnField(s, "p2", SIX_COLOR_IMMUNE_SP.cardId, 1)
        const oppUlt = createInstance(SIX_COLOR_C6_ULT.cardId, 1)
        s.players.p2.field.ultimates.push(oppUlt)
        const oppBrave = createInstance(BLUE_BRAVE.cardId, 0)
        oppBrave.braveCombined = true
        oppSp.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
        s.players.p2.field.combinedBraves.push(oppBrave)
        refreshLevelAsOverrides(s)
        const p2HandBefore = s.players.p2.hand.length

        act(s, "p1", { type: "attack", instanceId: spC3.instanceId })
        // 転醒して BS54-TX01_B が場に出て、他のスピリット/アルティメットは耐性貫通で全破壊・破壊時効果不発・ブレイヴ残留不可
        const tx01b = s.players.p1.field.spirits.find((x) => x.cardId === TX01_B)
        assert(tx01b !== undefined, "TX01 コア4個到達で BS54-TX01_B に転醒")
        assert(tx01b!.cores === 1, `TX01_B はコア1個残し(cores=${tx01b!.cores})`)
        assert(s.players.p1.field.spirits.length === 1, `TX01_B 以外の自分スピリットも全破壊(残=${s.players.p1.field.spirits.length})`)
        assert(s.players.p2.field.spirits.length === 0, `TX01_B 耐性持ち含む相手スピリット全破壊(残=${s.players.p2.field.spirits.length})`)
        assert(s.players.p2.field.ultimates.length === 0, `TX01_B 相手アルティメットも破壊(残=${s.players.p2.field.ultimates.length})`)
        assert(s.players.p2.field.combinedBraves.length === 0 && !s.players.p2.field.spirits.some((x) => x.cardId === BLUE_BRAVE.cardId), "TX01_B ブレイヴはフィールドに残せない")
        assert(s.players.p2.hand.length === p2HandBefore, "TX01_B 破壊したスピリットの破壊時効果は発揮されない")
        // 転醒時カウント+1されている（ただし今は自分のアタックステップなので countOf は6扱い）
        assert(countOf(s, "p1") === 6, `TX01_B 自分のアタックステップ中はカウント6扱い(実=${countOf(s, "p1")})`)
        void oppImm
    }

    // =========================================================================
    // C. BS54-TX01_B カウント6扱い・増減不可（Q1336・Q1337・Q8549・Q8550・Q23189）＋ 最高Lv扱い
    // =========================================================================
    {
        const s = makeGame("2459-tx01b-count6-level")
        const tx01b = putOnField(s, "p1", TX01_B, 1) // コア1個（素はLv1・BP10000）
        const auraSp = putOnField(s, "p1", COUNT_AURA_SP.cardId, 1)
        addCount(s, "p1", 2)
        addCount(s, "p2", 1)

        // 自分のメインステップ：実カウント2のまま、Lv1(BP10000)、増減可能
        s.phase = "main"
        s.turnPlayer = "p1"
        refreshLevelAsOverrides(s)
        assert(countOf(s, "p1") === 2 && boardCountOf(s, "p1") === 2, "メインステップ中はカウント2のまま")
        assert(currentLevel(tx01b).level === 1 && effectiveBp(s, "p1", tx01b) === 10000, `メイン中はLv1/BP10000(lv=${currentLevel(tx01b).level},bp=${effectiveBp(s, "p1", tx01b)})`)
        assert(effectiveBp(s, "p1", auraSp) === 3000, `メイン中のカウント参照オーラは1000+2000=3000(実=${effectiveBp(s, "p1", auraSp)})`)

        // 自分のアタックステップ：カウント6扱い・増減不可・最高Lv(Lv3/BP25000)
        s.phase = "attack"
        refreshLevelAsOverrides(s)
        assert(countOf(s, "p1") === 6 && boardCountOf(s, "p1") === 6, "自分アタックステップ中はカウント6扱い（Q1336）")
        assert(effectiveBp(s, "p1", auraSp) === 7000, `自分アタックステップ中のカウント参照オーラは1000+6000=7000(実=${effectiveBp(s, "p1", auraSp)})`)
        assert(currentLevel(tx01b).level === 3 && effectiveBp(s, "p1", tx01b) === 25000, `自分アタックステップ中は最高Lv3/BP25000(lv=${currentLevel(tx01b).level},bp=${effectiveBp(s, "p1", tx01b)})`)
        assert(addCount(s, "p1", 1) === 0, "カウント6扱い中はカウントを増やせない（Q23189）")
        assert(spendCount(s, "p1", 1) === 0, "カウント6扱い中はカウントを減らせない（Q8550・Q23189）")
        // 相手のカウントは固定されない
        assert(countOf(s, "p2") === 1 && addCount(s, "p2", 1) === 1 && countOf(s, "p2") === 2, "相手のカウントは普通に増える")

        // 相手のアタックステップ：効かない（元の実カウント2に戻り、Lv1に戻る）
        s.turnPlayer = "p2"
        refreshLevelAsOverrides(s)
        assert(countOf(s, "p1") === 2 && boardCountOf(s, "p1") === 2, "相手アタックステップ中は元のカウント2に戻る（Q1337）")
        assert(currentLevel(tx01b).level === 1 && effectiveBp(s, "p1", tx01b) === 10000, "相手アタックステップ中はLv1に戻る")
        assert(addCount(s, "p1", 1) === 1 && countOf(s, "p1") === 3, "相手アタックステップ中はカウントを増やせる")
    }

    // =========================================================================
    // D. BS54-TX02（魔術皇の大創界石）＋ F54A-13（Q23196〜Q23203）
    // =========================================================================
    {
        const s = makeGame("2459-tx02-effectstop")
        const stone = createInstance(TX02, 0)
        s.players.p1.field.creationStones.push(stone)

        // お互いのコスト6以下6色のスピリット/アルティメット/ネクサス/創界神の効果停止
        const own6cSp = putOnField(s, "p1", SIX_COLOR_C6_SPIRIT.cardId, 1)
        const opp6cSp = putOnField(s, "p2", SIX_COLOR_C6_SPIRIT.cardId, 1)
        const opp6cC7 = putOnField(s, "p2", SIX_COLOR_C7_SPIRIT.cardId, 1)
        const opp5cSp = putOnField(s, "p2", FIVE_COLOR_C4_SPIRIT.cardId, 1)
        const opp6cUlt = createInstance(SIX_COLOR_C6_ULT.cardId, 1)
        s.players.p2.field.ultimates.push(opp6cUlt)
        const opp6cNx = createInstance(SIX_COLOR_C6_NEXUS.cardId, 0)
        s.players.p2.field.nexuses.push(opp6cNx)
        const opp6cGw = createInstance(SIX_COLOR_C4_GW.cardId, 0)
        s.players.p2.field.grandwalkers.push(opp6cGw)
        const oppImmune = putOnField(s, "p2", SIX_COLOR_IMMUNE_SP.cardId, 1)

        assert(effectStoppedFor(s, "p1", getCard(own6cSp.cardId), own6cSp), "TX02 自分のコスト6以下6色スピリットを止める")
        assert(effectStoppedFor(s, "p2", getCard(opp6cSp.cardId), opp6cSp), "TX02 相手のコスト6以下6色スピリットを止める")
        assert(effectiveBp(s, "p2", opp6cSp) === 6000, `TX02 止められた6色スピリットのBP+3000オーラは効かない(bp=${effectiveBp(s, "p2", opp6cSp)})`)
        assert(!effectStoppedFor(s, "p2", getCard(opp6cC7.cardId), opp6cC7), "TX02 本来のコスト7の6色スピリットは止めない")
        assert(!effectStoppedFor(s, "p2", getCard(opp5cSp.cardId), opp5cSp), "TX02 5色スピリットは止めない")
        assert(effectStoppedFor(s, "p2", getCard(opp6cUlt.cardId), opp6cUlt), "TX02 6色コスト6以下アルティメットを止める")
        assert(effectStoppedFor(s, "p2", getCard(opp6cNx.cardId), opp6cNx), "TX02 6色コスト6以下ネクサスを止める")
        assert(effectStoppedFor(s, "p2", getCard(opp6cGw.cardId), opp6cGw), "TX02 6色コスト6以下創界神を止める")

        // Q23196：5色スピリットに青ブレイヴを合体して6色になるとスピリット側は止まる
        // Q23198：ブレイヴ側の【合体時】効果（BP+4000）は止まらない！
        const brave = createInstance(BLUE_BRAVE.cardId, 0)
        brave.braveCombined = true
        opp5cSp.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        s.players.p2.field.combinedBraves.push(brave)
        refreshLevelAsOverrides(s)
        assert(effectStoppedFor(s, "p2", getCard(opp5cSp.cardId), opp5cSp), "Q23196 合体で6色になったコスト4スピリットは止まる")
        assert(!effectStoppedFor(s, "p2", getCard(brave.cardId), brave), "Q23198 合体中ブレイヴ自身の効果は止まらない")
        // 素BP6000 + ブレイヴBP3000 + ブレイヴ合体時オーラBP4000 = 13000（スピリット自身のBP+3000は止まる）
        assert(effectiveBp(s, "p2", opp5cSp) === 13000, `Q23196/Q23198 スピリットオーラ停止＋ブレイヴ合体時オーラ有効(bp=${effectiveBp(s, "p2", opp5cSp)})`)

        // Q23197：ネクサス耐性を持つ相手6色スピリットは止まらない
        assert(!effectStoppedFor(s, "p2", getCard(oppImmune.cardId), oppImmune), "Q23197 ネクサス耐性持ち6色スピリットは止まらない")

        // Q23199：手札・トラッシュなど場外の6色カードは止まらない
        assert(!effectStoppedFor(s, "p2", SIX_COLOR_C6_SPIRIT, undefined), "Q23199 場外の6色カードは止まらない")

        // Q23201・Q23202：6色創界神は《神託》が止まるが、創界神ゾーン・共通ルールは維持される
        assert(oracleDeployItems(s, "p2", opp6cGw, []).length === 0, "Q23202 6色コスト4創界神の《神託》は発揮しない")
        assert(s.players.p2.field.grandwalkers.includes(opp6cGw), "Q23201 創界神の共通ルール（置き場）は効果ではないため維持")

        // Q23203：6色コスト6以下スピリットが破壊されても破壊時効果は発揮しない
        const p2HandBefore = s.players.p2.hand.length
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { nameContains: "テスト6色C6スピリット" } })
        assert(s.players.p2.hand.length === p2HandBefore, "Q23203 破壊された6色スピリットの破壊時ドローは発揮しない")
    }

    // Q23200：BS54-TX02 があるとき、BS43-071（アレックス）のバースト召喚後の「その後」は発揮しない
    {
        const runAlexBurst = (withTx02: boolean): number => {
            const s = makeGame(`2459-q23200-${withTx02}`)
            s.phase = "attack"
            if (withTx02) s.players.p1.field.creationStones.push(createInstance(TX02, 0))
            const atk = putOnField(s, "p1", RED_VANILLA, 1)
            placeBurst(s, "p2", ALEX)
            const p2HandBefore = s.players.p2.hand.length
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            finishUnblocked(s)
            // アレックスが召喚されていること
            assert(s.players.p2.field.spirits.some((x) => x.cardId === ALEX), `Q23200(withTx02=${withTx02}) アレックス自体はバースト召喚される`)
            return s.players.p2.hand.length - p2HandBefore
        }
        const drawnWithout = runAlexBurst(false)
        const drawnWith = runAlexBurst(true)
        assert(drawnWithout >= 1, `TX02 なしならアレックスの『その後』が発揮する(drawn=${drawnWithout})`)
        assert(drawnWith === 0, `Q23200 TX02 ありならアレックスの『その後』は発揮しない(drawn=${drawnWith})`)
    }

    // =========================================================================
    // E. BS54-TX02 《解封》（起幻スピリットによるドロー）＆ 転醒 → BS54-TX02_B
    // =========================================================================
    {
        const s = makeGame("2459-tx02-unseal-and-back", true)
        const stone = createInstance(TX02, 2) // コア2個（あと1個で転醒）
        s.players.p1.field.creationStones.push(stone)
        const drawer = putOnField(s, "p1", PURPLE_KIGEN_DRAWER.cardId, 1)
        const ownNexus = createInstance(BLUE_KIGEN_NEXUS.cardId, 0)
        s.players.p1.field.nexuses.push(ownNexus)
        // トラッシュに通常コア3個＋ソウルコア1個
        s.players.p1.trashCores = 4
        s.players.p1.soulCore = { zone: "trash" }
        const opp1 = putOnField(s, "p2", RED_VANILLA, 1)
        const opp2 = putOnField(s, "p2", RED_VANILLA, 1)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: drawer.instanceId })
        // 起幻スピリットのドローで《解封》確認
        assert(s.pendingChoice !== null, "TX02 起幻スピリットのドローで《解封》の確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // コア3個到達で《転醒》確認
        assert(s.pendingChoice !== null, "TX02 コア3個到達で《転醒》の確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })

        // 転醒時：トラッシュのソウルコア以外のコア3個を自身/自ネクサスへ置く選択→その後相手2体破壊
        while (s.pendingChoice !== null) {
            const pc = s.pendingChoice
            if (pc.candidates.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            } else if (pc.options && pc.options.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            } else {
                break
            }
        }
        const tx02b = s.players.p1.field.spirits.find((x) => x.cardId === TX02_B)
        assert(tx02b !== undefined, "TX02_B がフィールドに転醒している")
        assert(s.players.p1.soulCore.zone === "trash" && s.players.p1.trashCores === 1, `TX02_B ソウルコア以外の3個をトラッシュから移動(trash=${s.players.p1.trashCores},soul=${s.players.p1.soulCore.zone})`)
        assert(tx02b!.cores + ownNexus.cores === 4, `TX02_B 残1+移動3=4個(self=${tx02b!.cores},nx=${ownNexus.cores})`)
        assert(s.players.p2.field.spirits.length === 0, "TX02_B 相手スピリット2体を破壊")
        void opp1
        void opp2
    }

    // BS54-TX02_B Lv3：相手は効果でアタックステップ終了不可 ＆ 相手マジック使用後にボイドからライフ+1
    {
        const runZekko = (tx02bCores: number): { ended: boolean; lifeDiff: number } => {
            const s = makeGame(`2459-tx02b-lv3-${tx02bCores}`)
            s.phase = "attack"
            putOnField(s, "p1", TX02_B, tx02bCores)
            const atk = putOnField(s, "p1", RED_VANILLA, 1)
            s.players.p2.hand = [ZEKKO]
            s.players.p2.reserve = 10
            const lifeBefore = s.players.p1.life
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
            act(s, "p1", { type: "pass" })
            act(s, "p2", { type: "pass" })
            takeLifeAndResolve(s, "p2")
            return { ended: s.phase !== "attack", lifeDiff: s.players.p1.life - lifeBefore }
        }
        const atLv2 = runZekko(2)
        const atLv3 = runZekko(3)
        assert(atLv2.ended && atLv2.lifeDiff === 0, `TX02_B Lv2では終了不可もライフ+1も働かない(ended=${atLv2.ended},lifeDiff=${atLv2.lifeDiff})`)
        assert(!atLv3.ended && atLv3.lifeDiff === 1, `TX02_B Lv3では絶甲氷盾で終了できずライフ+1(ended=${atLv3.ended},lifeDiff=${atLv3.lifeDiff})`)
    }

    // =========================================================================
    // F. BS54-X03（蛇皇龍ガルメジャード）：F54A-15（スタートステップ破棄→ドロー+2）・Q8551・Q8554
    // =========================================================================
    {
        // 対話あり：スタートステップ破棄→紫1色起幻スピリットのドローで +2枚する／しない
        const s = makeGame("2459-x03-f54a15-interactive", true)
        s.phase = "start"
        s.players.p1.hand = [X03]
        fireStepTriggers(s, "start")
        assert(s.pendingChoice !== null, "X03 スタートステップに破棄の確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.players.p1.trashCards.includes(X03), "X03 が手札から破棄された")
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 1, "ターン中ドロー+2権利が1つ登録された")

        // 紫赤混色の起幻スピリットによるドロー → 条件外のため聞かれず、権利も残る
        const prSp = putOnField(s, "p1", PURPLE_RED_KIGEN_DRAWER.cardId, 1)
        s.phase = "attack"
        const h0 = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: prSp.instanceId })
        assert(s.pendingChoice === null && s.players.p1.hand.length - h0 === 1, "X03 混色起幻スピリットには+2が乗らず1枚ドロー")
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 1, "未使用の権利が残っている")
        finishUnblocked(s)

        // 紫1色起幻スピリットによるドロー → 任意確認「+2枚する」「しない」が出る。「しない」を選べば1枚のまま権利は残る
        const pSp = putOnField(s, "p1", PURPLE_KIGEN_DRAWER.cardId, 1)
        const h1 = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: pSp.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("+2枚する") === true, "X03 紫1色起幻ドローで+2確認が出る")
        act(s, "p1", { type: "resolveChoice", option: "しない" })
        assert(s.players.p1.hand.length - h1 === 1, "「しない」で1枚ドロー")
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 1, "「しない」なら権利は残る")
        finishUnblocked(s)

        // もう一度紫1色起幻スピリットでアタック → 「+2枚する」で3枚ドロー＆権利消費
        pSp.isRested = false
        const h2 = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: pSp.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("+2枚する") === true, "X03 再度の紫1色起幻ドローで+2確認")
        act(s, "p1", { type: "resolveChoice", option: "+2枚する" })
        assert(s.players.p1.hand.length - h2 === 3, `「+2枚する」で1+2=3枚ドロー(実=${s.players.p1.hand.length - h2})`)
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 0, "権利が消費された")
    }

    // Q8551・Q8554：2枚破棄しても同一効果は+2まで（+4不可・同効果内2回目のドローにも不可）、別の効果なら2つ目が使える
    {
        const s = makeGame("2459-x03-q8551-q8554")
        s.phase = "start"
        s.players.p1.hand = [X03, X03]
        fireStepTriggers(s, "start")
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 2, "X03 2枚破棄で権利が2つ積まれる（Q8551）")

        const sp2Draw = putOnField(s, "p1", PURPLE_KIGEN_DOUBLE_DRAW.cardId, 1)
        const sp1Draw = putOnField(s, "p1", PURPLE_KIGEN_DRAWER.cardId, 1)
        s.phase = "attack"
        const hBefore1 = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: sp2Draw.instanceId })
        // 1回目のドローが1+2=3、同じ効果の2回目のドローは+2乗らず1 → 計4枚（6枚や5枚ではない！）
        assert(s.players.p1.hand.length - hBefore1 === 4, `Q8551/Q8554 同一効果内の2回ドローは1回だけ+2(計4枚、実=${s.players.p1.hand.length - hBefore1})`)
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 1, "2つ目の権利は残っている")
        finishUnblocked(s)

        // 別の効果のドローで2つ目の権利を使う（1+2=3枚）
        const hBefore2 = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: sp1Draw.instanceId })
        assert(s.players.p1.hand.length - hBefore2 === 3, `Q8551 別のドロー効果で2つ目の+2が使える(実=${s.players.p1.hand.length - hBefore2})`)
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 0, "2つ目も消費された")

        // ターン終了で未使用の権利はリセットされる
        s.players.p1.hand = [X03]
        s.phase = "start"
        fireStepTriggers(s, "start")
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 1, "ターン中権利あり")
        endTurn(s)
        assert((s.players.p1.turnEffectDrawBonuses?.length ?? 0) === 0, "ターン終了で権利はリセットされる")
    }

    // =========================================================================
    // G. BS54-X03 アタック中制約（アンブロッカブル＋相手効果で疲労しない）＆ 【Cブレイク：4】（Q8550・Q8552）
    // =========================================================================
    {
        // 非アタック中は相手効果で疲労する／アタック中はブロックされず、相手効果で疲労しない
        const s = makeGame("2459-x03-attack-constraints")
        const x03 = putOnField(s, "p1", X03, 1) // Lv1
        const blocker = putOnField(s, "p2", RED_VANILLA, 1)

        // メインステップ（非アタック中）：相手効果で疲労する
        resolveAction(s, "p2", null, { type: "exhaust", count: 1 })
        assert(x03.isRested, "X03 非アタック中は相手効果で疲労する")
        x03.isRested = false

        // アタック中：ブロック不可 ＆ 相手効果で疲労しない（Lv1なのでCブレイクは発動しない）
        s.phase = "attack"
        addCount(s, "p1", 5)
        act(s, "p1", { type: "attack", instanceId: x03.instanceId })
        assert(countOf(s, "p1") === 5, "X03 Lv1では【Cブレイク：4】は発揮しない")
        assert(validateBlock(s, "p2", blocker.instanceId) !== null, "X03 アタック中はブロックされない")
        x03.isRested = false // アタック宣言で疲労済みなので、相手効果の疲労耐性を直接確かめるため一時回復
        resolveAction(s, "p2", null, { type: "exhaust", count: 1 })
        assert(!x03.isRested, "X03 アタック中は相手の効果で疲労しない")
    }

    // 【Cブレイク：4】：Q8552（カウント不足不発）・Q8550（カウント6扱い中不発）・対話断りで巻き戻し・実行で8個ボイド・ゲーム中1回（別名Cブレイク共有・相手は別枠）
    {
        // Q8552：カウント3では不発
        const sLow = makeGame("2459-cbreak-low", true)
        sLow.phase = "attack"
        const x03Low = putOnField(sLow, "p1", X03, 3) // Lv2
        addCount(sLow, "p1", 3)
        act(sLow, "p1", { type: "attack", instanceId: x03Low.instanceId })
        assert(sLow.pendingChoice === null && countOf(sLow, "p1") === 3, "Q8552 カウント3では【Cブレイク：4】の確認が出ない")

        // Q8550：TX01_B でカウント6扱い中は実カウント5でも【Cブレイク：4】不可
        const sFix = makeGame("2459-cbreak-q8550", true)
        sFix.phase = "attack"
        putOnField(sFix, "p1", TX01_B, 1)
        const x03Fix = putOnField(sFix, "p1", X03, 3)
        sFix.players.p1.count = 5 // 実カウント5（6扱い中なので addCount は使わない）
        act(sFix, "p1", { type: "attack", instanceId: x03Fix.instanceId })
        assert(sFix.pendingChoice === null && sFix.players.p1.count === 5, "Q8550 カウント6扱い中は【Cブレイク：4】を使えない")

        // 対話：断ると消費されず、次のアタックで使える→承認でカウント5→1＆相手フィールド/リザーブ/トラッシュから8個ボイド→同プレイヤー2回目不可（別カード含む）・相手は使える
        const s = makeGame("2459-cbreak-main", true)
        s.phase = "attack"
        const x03 = putOnField(s, "p1", X03, 3) // Lv2
        const cb2 = putOnField(s, "p1", CBREAK_SECOND.cardId, 1)
        addCount(s, "p1", 5)
        const oppSp = putOnField(s, "p2", RED_VANILLA, 3)
        s.players.p2.reserve = 3
        s.players.p2.trashCores = 4 // 計10個（フィールド3＋リザーブ3＋トラッシュ4）
        s.players.p2.soulCore = { zone: "life" }
        s.players.p2.life = 20

        // 1回目アタック：確認を断る → カウント5のまま・ゲーム1回は未消費
        act(s, "p1", { type: "attack", instanceId: x03.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("【Cブレイク：4】") && s.pendingChoice.prompt.includes("5 → 1"), `Cブレイク確認文言(prompt=${s.pendingChoice?.prompt})`)
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options!.find((o) => o.includes("しない"))! })
        assert(countOf(s, "p1") === 5, "Cブレイクを断ればカウントは減らない")
        assert(!(s.players.p1.usedOncePerGameKeywords ?? []).includes("cBreak"), "断ればゲーム中1回は消費されない")
        finishUnblocked(s)

        // 2回目アタック：非対話で承認実行（8個までボイド）
        x03.isRested = false
        s.interactiveTargets = false
        const oppCores = (): number => s.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) + s.players.p2.reserve + s.players.p2.trashCores
        const oppCoresBefore = oppCores() // 1回目のアタックで減ったライフの分も入っている
        act(s, "p1", { type: "attack", instanceId: x03.instanceId })
        assert(countOf(s, "p1") === 1, `Cブレイク発動でカウント5→1(実=${countOf(s, "p1")})`)
        assert((s.players.p1.usedOncePerGameKeywords ?? []).includes("cBreak"), "Cブレイクのゲーム中1回が記録された")
        assert(oppCoresBefore - oppCores() === 8, `相手の場/リザーブ/トラッシュから8個をボイドへ (${oppCoresBefore} → ${oppCores()})`)
        finishUnblocked(s)

        // 同プレイヤーの別カード（CBREAK_SECOND）はカウントがあっても【Cブレイク】不可
        addCount(s, "p1", 4)
        const hBefore = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: cb2.instanceId })
        assert(countOf(s, "p1") === 5 && s.players.p1.hand.length === hBefore, "同じプレイヤーは別カードでもゲーム中2回目の【Cブレイク】不可")
        finishUnblocked(s)

        // 相手プレイヤー（p2）は自分の【Cブレイク】を使える（プレイヤーごと）
        s.turnPlayer = "p2"
        const p2Cb = putOnField(s, "p2", CBREAK_SECOND.cardId, 1)
        addCount(s, "p2", 2)
        const p2H = s.players.p2.hand.length
        act(s, "p2", { type: "attack", instanceId: p2Cb.instanceId })
        assert(countOf(s, "p2") === 0 && s.players.p2.hand.length === p2H + 1, "相手プレイヤーは別枠で【Cブレイク】を使える")
        void oppSp
    }
} finally {
    for (const undo of cleanups) undo()
}

summary()
