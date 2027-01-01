// smoke パート2387（転醒編3段目：カウント・裏返す手順・裏返す効果・カウント増加バースト入口／docs/design/TENSEI.md §3〜§5）
import {
    act,
    applyDeclaredBursts,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    giveBp,
    giveTimed,
    placeBurst,
    resolveAction,
    runTurnStart,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { flipCard } from "../../server/src/logic/flip"
import { attachBrave } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { claimOnce, isOnceUsed } from "../../server/src/logic/oncePerTurn"
import { effectiveBp, matchesTarget } from "../../shared/rules"
import { noticeOf } from "../../server/src/logic/effectNotice"
import { validateCards } from "../validate-cards"
import type { CardData, CardDataSource, EffectAction, RebirthDef } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SAGA_BRAVE_GW = "BS48-X05" // 神話ブレイヴ（創界神ネクサスにも合体可能）確認用：無ければテスト用カードを使う

console.log("=== 前提: 既存カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはロクケラトプス")
}

// ---- 型検査（@ts-expect-error）で禁止される形を固定 ----
// 1. 通常カードに trigger: "onFlip" は書けない
// @ts-expect-error 通常カード（face なし）には trigger: "onFlip" を書けない
const _invalidNormalOnFlip: CardDataSource = {
    cardId: "TEST-P2387-INVALID-1",
    name: "不正・通常カード転醒時",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: "e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
}

const sampleRebirth: RebirthDef = {
    name: "転醒",
    levels: [1, 2],
    countMax: 3,
    when: [{ on: "selfAttacks", condition: null }],
    cores: { type: "none" },
    pay: null,
}

// 2. 表カード（face: "front"）にも trigger: "onFlip" は書けない
// @ts-expect-error 表カード（face: "front"）には trigger: "onFlip" を書けない
const _invalidFrontOnFlip: CardDataSource = {
    cardId: "TEST-P2387-INVALID-2",
    name: "不正・表カード転醒時",
    type: "spirit",
    face: "front",
    backFace: "TEST-P2387-SP_B",
    rebirth: [sampleRebirth],
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [{ id: "e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
}

// 3. 裏返す効果 { type: "flip" } にコア欄は存在しない（Q1283）
const _invalidFlipCores: EffectAction = {
    type: "flip",
    side: "own",
    targetType: "nexus",
    face: "front",
    count: 1,
    // @ts-expect-error flip action には cores 欄を置けない（Q1283）
    cores: { type: "voidCore" },
}

// 4. 裏返す効果 { type: "flip" } で face: "back" は選べない
const _invalidFlipBack: EffectAction = {
    type: "flip",
    side: "own",
    targetType: "nexus",
    // @ts-expect-error flip action の face は "front" のみ
    face: "back",
    count: 1,
}

// 5. 裏返す効果 { type: "flip" } で count は 1 のみ（2枚以上は型で禁止）
const _invalidFlipCount: EffectAction = {
    type: "flip",
    side: "own",
    targetType: "nexus",
    face: "front",
    // @ts-expect-error flip action の count は 1 のみ
    count: 2,
}

void [_invalidNormalOnFlip, _invalidFrontOnFlip, _invalidFlipCores, _invalidFlipBack, _invalidFlipCount, SAGA_BRAVE_GW]

// ---- テスト用の両面カード・補助カードを登録 ----
// 1. 赤ネクサス(表) → 赤スピリット(裏、onFlip: 1ドロー)
const NX_SP_F = "TEST-P2387-NXSP"
const NX_SP_B = "TEST-P2387-NXSP_B"
// 2. 青ネクサス(表) → 青スピリット(裏、onFlip: 1ドロー)
const BNX_SP_F = "TEST-P2387-BNXSP"
const BNX_SP_B = "TEST-P2387-BNXSP_B"
// 3. 赤スピリット(表・コスト4) → 赤スピリット(裏・コスト6、onFlip: 1ドロー)
const SP_SP_F = "TEST-P2387-SPSP"
const SP_SP_B = "TEST-P2387-SPSP_B"
// 4. 赤スピリット(表・コスト5) → 青スピリット(裏・コスト2、合体条件割れ用)
const SP_LOW_F = "TEST-P2387-SPLOW"
const SP_LOW_B = "TEST-P2387-SPLOW_B"
// 5. 赤スピリット(表・コスト4) → 青ネクサス(裏・通常ネクサス)
const SP_NX_F = "TEST-P2387-SPNX"
const SP_NX_B = "TEST-P2387-SPNX_B"
// 6. 赤スピリット(表・コスト4) → 創界神ネクサス(裏・oracle + onFlip)
const SP_GW_F = "TEST-P2387-SPGW"
const SP_GW_B = "TEST-P2387-SPGW_B"
// 7. スピリット(表) → ブレイヴ(裏・未実装エラー確認用)
const SP_BR_F = "TEST-P2387-SPBR"
const SP_BR_B = "TEST-P2387-SPBR_B"
// 8. 補助カード：通常ブレイヴ(合体条件：コスト4以上)、神話ブレイヴ(スピリットコスト4以上 or 創界神「テスト創界神」)
const BRAVE_NORMAL = "TEST-P2387-BR_NORM"
const BRAVE_SAGA = "TEST-P2387-BR_SAGA"
// 9. 補助カード：誘発監視スピリット（ownCountIncreased / ownFlipped / ownSpiritSummoned / ownNexusDeployed / 召喚禁止）
const WATCH_COUNT = "TEST-P2387-WATCH_CNT"
const WATCH_FLIP_RED_SP = "TEST-P2387-WATCH_FRSP"
const WATCH_FLIP_ANY = "TEST-P2387-WATCH_FANY"
const WATCH_SUMMON_DEPLOY = "TEST-P2387-WATCH_SD"
const BAN_SUMMON = "TEST-P2387-BAN_SUM"
const OTHER_GW = "TEST-P2387-OTHER_GW"
// 10. カウント増加バースト（Q8181：カウント2以上で条件無視発動・2ドロー）
const COUNT_BURST = "TEST-P2387-CNT_BURST"

const TEMP_CARDS: CardDataSource[] = [
    {
        cardId: NX_SP_F,
        name: "赤転醒世界・表",
        type: "nexus",
        nexusKind: "normal",
        face: "front",
        backFace: NX_SP_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1《転醒》",
        effects: [],
    },
    {
        cardId: NX_SP_B,
        name: "赤転醒龍神・裏",
        type: "spirit",
        face: "back",
        frontFace: NX_SP_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻", "古竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1『このスピリットの転醒時』1ドロー",
        effects: [{ id: "nxsp-b-e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: BNX_SP_F,
        name: "青転醒世界・表",
        type: "nexus",
        nexusKind: "normal",
        face: "front",
        backFace: BNX_SP_B,
        rebirth: [sampleRebirth],
        colors: ["blue"],
        cost: 3,
        reduction: ["blue"],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1《転醒》",
        effects: [],
    },
    {
        cardId: BNX_SP_B,
        name: "青転醒闘神・裏",
        type: "spirit",
        face: "back",
        frontFace: BNX_SP_F,
        countOnFlip: 1,
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["起幻", "闘神"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1『このスピリットの転醒時』1ドロー",
        effects: [{ id: "bnxsp-b-e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: SP_SP_F,
        name: "赤転醒竜・表",
        type: "spirit",
        face: "front",
        backFace: SP_SP_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["起幻", "古竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1《転醒》",
        effects: [],
    },
    {
        cardId: SP_SP_B,
        name: "赤転醒竜王・裏",
        type: "spirit",
        face: "back",
        frontFace: SP_SP_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻", "古竜"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1『このスピリットの転醒時』1ドロー",
        effects: [{ id: "spsp-b-e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: SP_LOW_F,
        name: "高コスト表竜",
        type: "spirit",
        face: "front",
        backFace: SP_LOW_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_LOW_B,
        name: "低コスト裏獣",
        type: "spirit",
        face: "back",
        frontFace: SP_LOW_F,
        countOnFlip: 1,
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1『このスピリットの転醒時』1ドロー",
        effects: [{ id: "splow-b-e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: SP_NX_F,
        name: "スピリット表→ネクサス裏・表",
        type: "spirit",
        face: "front",
        backFace: SP_NX_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_NX_B,
        name: "スピリット表→ネクサス裏・裏",
        type: "nexus",
        nexusKind: "normal",
        face: "back",
        frontFace: SP_NX_F,
        countOnFlip: 1,
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_GW_F,
        name: "テスト創界神転醒・表",
        type: "spirit",
        face: "front",
        backFace: SP_GW_B,
        rebirth: [{ ...sampleRebirth, cores: { type: "allToReserve" } }],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_GW_B,
        name: "テスト創界神・裏",
        type: "nexus",
        nexusKind: "grandwalker",
        face: "back",
        frontFace: SP_GW_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["創界神", "起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "CP",
        limited: false,
        oracle: { targets: [{ color: "red" }], limit: null },
        coreLimit: null,
        effect: "Lv1『このネクサスの転醒時』1ドロー",
        effects: [{ id: "spgw-b-e1", kind: "triggered", trigger: "onFlip", levels: [1], optional: false, ability: null, action: { type: "draw", count: 1 } }],
    },
    {
        cardId: SP_BR_F,
        name: "ブレイヴ裏テスト・表",
        type: "spirit",
        face: "front",
        backFace: SP_BR_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_BR_B,
        name: "ブレイヴ裏テスト・裏",
        type: "brave",
        braveKind: "normal",
        face: "back",
        frontFace: SP_BR_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 4 },
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: BRAVE_NORMAL,
        name: "テスト通常ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["剣刃"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 4 },
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: BRAVE_SAGA,
        name: "テスト神話ブレイヴ",
        type: "brave",
        braveKind: "saga",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["神話"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 4 },
        nexusBraveCondition: { side: "own", nameIncludes: "テスト創界神" },
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: WATCH_COUNT,
        name: "カウント増加監視",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のカウントが増えたとき1ドロー",
        effects: [{ id: "wc-e1", kind: "fieldEvent", event: "ownCountIncreased", levels: [1], action: { type: "draw", count: 1 } }],
    },
    {
        cardId: WATCH_FLIP_RED_SP,
        name: "赤スピリット転醒監視",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分の赤のスピリットが転醒したとき1ドロー",
        effects: [
            {
                id: "wfrsp-e1",
                kind: "fieldEvent",
                event: "ownFlipped",
                flippedTypes: ["spirit"],
                subjectFilter: { color: "red" },
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: WATCH_FLIP_ANY,
        name: "全転醒監視",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のカードが転醒したとき1ドロー",
        effects: [{ id: "wfany-e1", kind: "fieldEvent", event: "ownFlipped", levels: [1], action: { type: "draw", count: 1 } }],
    },
    {
        cardId: WATCH_SUMMON_DEPLOY,
        name: "召喚配置監視",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚/配置されたとき1ドロー",
        effects: [
            { id: "wsd-e1", kind: "fieldEvent", event: "ownSpiritSummoned", levels: [1], action: { type: "draw", count: 1 } },
            { id: "wsd-e2", kind: "fieldEvent", event: "ownNexusDeployed", levels: [1], action: { type: "draw", count: 1 } },
        ],
    },
    {
        cardId: BAN_SUMMON,
        name: "召喚禁止ネクサス",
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
        effect: "お互いスピリットを召喚できない",
        effects: [{ id: "bs-e1", kind: "globalConstraint", levels: [1], constraint: { type: "cantSummonPick", side: "both", pick: { cardType: "spirit" } } }],
    },
    {
        cardId: OTHER_GW,
        name: "別の創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        oracle: { targets: [{ color: "red" }], limit: null },
        coreLimit: null,
        effect: "",
        effects: [],
    },
    {
        cardId: COUNT_BURST,
        name: "カウント2以上バースト",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "【バースト：自分のライフ減少後】セットしているこのカードは、自分のカウントが増えたとき2以上なら、バースト条件を無視して発動できる。2ドロー",
        effects: [
            {
                id: "cb-e1",
                kind: "burst",
                event: "ownLifeDamaged",
                alsoOnOwnCountAtLeast: 2,
                action: { type: "draw", count: 2 },
            },
        ],
    },
]

const REGISTERED_IDS = TEMP_CARDS.map((c) => c.cardId)
for (const c of TEMP_CARDS) {
    assert(!CARD_DB.has(c.cardId), `テスト用カードID重複なし: ${c.cardId}`)
    CARD_DB.set(c.cardId, c as unknown as CardData)
}

function makeState(): GameState {
    const state = createGame("p2387", { p1: "先攻", p2: "後攻" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    runTurnStart(state)
    state.phase = "main"
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    return state
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    inst.isRested = isRested
    state.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0, isRested = false): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    inst.isRested = isRested
    const card = getCard(cardId)
    if (card.type === "nexus" && card.nexusKind === "grandwalker") {
        state.players[pid].field.grandwalkers.push(inst)
    } else {
        state.players[pid].field.nexuses.push(inst)
    }
    return inst
}

try {
    console.log("=== 1. カウント（countOf / addCount / max / viewFor / ownCount / ownCountIncreased / Q26794・Q1338） ===")
    {
        const state = makeState()
        putSpirit(state, "p1", WATCH_COUNT, 1)
        const hand0 = state.players.p1.hand.length
        assert(countOf(state, "p1") === 0, "初期カウントは0")

        // addCount で増え、ownCountIncreased が起きる（Q1338）
        const a1 = addCount(state, "p1", 2)
        assert(a1 === 2 && countOf(state, "p1") === 2, "addCount(+2) でカウント2")
        assert(state.players.p1.hand.length === hand0 + 1, "addCount で ownCountIncreased が発火し1ドロー")

        // max 指定：現在2、+2・max 3 → 1だけ増えて3
        const a2 = addCount(state, "p1", 2, 3)
        assert(a2 === 1 && countOf(state, "p1") === 3, "max=3 で上限3に抑えられる")
        assert(state.players.p1.hand.length === hand0 + 2, "増えたので ownCountIncreased が発火")

        // Q26794：「最大N」を超えていても減らさない（現在3、+1・max 2 → 0増で3のまま、ownCountIncreased も起きない）
        const a3 = addCount(state, "p1", 1, 2)
        assert(a3 === 0 && countOf(state, "p1") === 3, "Q26794: 最大2を超えていても3から減らない")
        assert(state.players.p1.hand.length === hand0 + 2, "増えていないので ownCountIncreased は起きない")

        // viewFor：公開情報として両プレイヤーにそのまま載る
        const v1 = viewFor(state, { kind: "player", pid: "p1" })
        const v2 = viewFor(state, { kind: "player", pid: "p2" })
        assert(v1.players.p1.count === 3 && v2.players.p1.count === 3, "viewFor に公開情報として count が載る")
        assert(v1.players.p2.count === 0 && v2.players.p2.count === 0, "相手の count も 0 として見える")

        // EffectCounter "ownCount"：if + atLeast/atMost、anyOf（1/3/5/7）、SD55-006 形（if ownCount <= 2 then addCount）
        const hBefore = state.players.p1.hand.length
        resolveAction(state, "p1", null, {
            type: "if",
            cond: { count: "ownCount", atLeast: 2, atMost: 3 },
            then: { type: "draw", count: 1 },
        })
        assert(state.players.p1.hand.length === hBefore + 1, "ownCount 2..3 の条件が真で1ドロー")

        resolveAction(state, "p1", null, {
            type: "if",
            cond: {
                anyOf: [
                    { count: "ownCount", atLeast: 1, atMost: 1 },
                    { count: "ownCount", atLeast: 3, atMost: 3 },
                    { count: "ownCount", atLeast: 5, atMost: 5 },
                    { count: "ownCount", atLeast: 7, atMost: 7 },
                ],
            },
            then: { type: "draw", count: 1 },
        })
        assert(state.players.p1.hand.length === hBefore + 2, "anyOf でカウント 1/3/5/7 の間が成立（現在3）")

        // SD55-006 形：現在3なので atMost: 2 は不成立で増えない
        resolveAction(state, "p1", null, {
            type: "if",
            cond: { count: "ownCount", atMost: 2 },
            then: { type: "addCount", side: "own", count: 1 },
        })
        assert(countOf(state, "p1") === 3, "SD55-006形：カウント3のときは atMost:2 で増えない")

        // 相手側（カウント0）なら atMost: 2 が成立し +1 される
        resolveAction(state, "p2", null, {
            type: "if",
            cond: { count: "ownCount", atMost: 2 },
            then: { type: "addCount", side: "own", count: 1 },
        })
        assert(countOf(state, "p2") === 1, "SD55-006形：カウント0のときは atMost:2 で+1される")
    }

    console.log("=== 2. ネクサス→スピリット転醒（0コア消滅 Q1285・Q1315／1コア以上残存 Q1276・Q1338） ===")
    {
        // 2a. コア0で裏返る → 自分の効果で消滅、カウント増えず、転醒時も出ない、トラッシュへは表番号
        const state = makeState()
        const nx0 = putNexus(state, "p1", NX_SP_F, 0, true)
        const hand0 = state.players.p1.hand.length
        const ok = flipCard(state, "p1", nx0)
        assert(ok === false, "コア0のネクサス→スピリットは消滅して false")
        assert(state.players.p1.field.nexuses.length === 0 && state.players.p1.field.spirits.length === 0, "場から消滅した")
        assert(countOf(state, "p1") === 0, "Q1315: 消滅時はカウントが増えない")
        assert(state.players.p1.hand.length === hand0, "Q1315: 消滅時は転醒時効果が出ない")
        assert(state.players.p1.trashCards.includes(NX_SP_F), "トラッシュには表のカード番号で置かれる")
        assert(checkNoBackFaceOffField(state) === null, "場の外に裏面カードが残っていない")
    }
    {
        // 2b. コア1以上で裏返る → field.spirits へ移動、instanceId・疲労状態維持、カウント+1、転醒時・ownCountIncreased 発火
        const state = makeState()
        putSpirit(state, "p1", WATCH_COUNT, 1)
        const nx1 = putNexus(state, "p1", NX_SP_F, 1, true)
        const origId = nx1.instanceId
        const hand0 = state.players.p1.hand.length
        const ok = flipCard(state, "p1", nx1)
        assert(ok === true, "コア1のネクサス→スピリットは残存して true")
        assert(state.players.p1.field.nexuses.length === 0, "ネクサス領域から移った")
        assert(state.players.p1.field.spirits.some((s) => s.instanceId === origId && s.cardId === NX_SP_B), "スピリット領域に同じ instanceId・裏面IDで存在")
        assert(nx1.isRested === true, "Q1276: 疲労状態がそのまま引き継がれる")
        assert(countOf(state, "p1") === 1, "countOnFlip でカウント+1")
        assert(state.players.p1.hand.length === hand0 + 2, "転醒時(+1)と ownCountIncreased(+1)の両方が発火（Q1338）")
    }

    console.log("=== 3. スピリット→スピリット（効果無効でもカウント増 Q1287／BP+継続 Q1288・Q1289／離脱で表戻り） ===")
    {
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_SP_F, 1)
        giveBp(state, sp, 2000)
        assert(effectiveBp(state, "p1", sp) === 6000, "裏返し前: 4000 + 2000 = 6000")
        // 効果無効を付与（Q1287）
        giveTimed(state, sp, { type: "effectsDisabled" }, "turn", "p2")
        const hand0 = state.players.p1.hand.length
        const ok = flipCard(state, "p1", sp)
        assert(ok === true, "効果無効中でも裏返せる")
        assert(sp.cardId === SP_SP_B, "裏面に切り替わった")
        assert(countOf(state, "p1") === 1, "Q1287: 効果ではないので効果無効でもカウント+1")
        assert(state.players.p1.hand.length === hand0, "効果無効中なので転醒時ドローは出ない")
        assert(effectiveBp(state, "p1", sp) === 9000, "Q1288・Q1289: このターンの間BP+2000が裏返し後も続く（7000 + 2000 = 9000）")

        // 場を離れたら表の番号で置かれる
        destroySpirit(state, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(state.players.p1.trashCards.includes(SP_SP_F), "破壊後トラッシュには表番号で置かれる")
        assert(checkNoBackFaceOffField(state) === null, "場の外に裏面が残らない")
    }

    console.log("=== 4. 合体ブレイヴ（維持＋ターン1回記録保持 Q1295／条件割れ分離 Q1291・Q1292／対話再開／ネクサス化分離／創界神化で神話のみ維持） ===")
    {
        // 4a. 条件を満たしたまま裏返る → 合体維持・ターンに1回の使用記録が残る（Q1295）
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_SP_F, 2)
        const br = createInstance(BRAVE_NORMAL, state.turn, 0)
        attachBrave(state, "p1", sp, br)
        claimOnce(state, "p1", br, { id: "br-once-1" }, "triggeredUsedTurn")
        assert(isOnceUsed(state, "p1", br, { id: "br-once-1" }, "triggeredUsedTurn") === true, "裏返し前: ターン1回使用済み")
        flipCard(state, "p1", sp)
        assert((sp.braveRefs ?? []).some((r) => r.instanceId === br.instanceId), "条件を満たすブレイヴは合体したまま")
        assert(isOnceUsed(state, "p1", br, { id: "br-once-1" }, "triggeredUsedTurn") === true, "Q1295: 合体中ブレイヴのターン1回記録が残る")
    }
    {
        // 4b. コスト5→コスト2に裏返って合体条件（コスト4以上）から外れる → 分離（Q1291・Q1292）
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_LOW_F, 2)
        const br = createInstance(BRAVE_NORMAL, state.turn, 0)
        attachBrave(state, "p1", sp, br)
        flipCard(state, "p1", sp)
        assert((sp.braveRefs ?? []).length === 0, "Q1291・Q1292: 合体条件を満たさなくなったブレイヴは分離する")
        assert(state.players.p1.field.combinedBraves.length === 0, "combinedBraves から外れた")
    }
    {
        // 4c. スピリット→通常ネクサス：合体ブレイヴは分離（Q1291）
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_NX_F, 2)
        const br = createInstance(BRAVE_NORMAL, state.turn, 0)
        attachBrave(state, "p1", sp, br)
        flipCard(state, "p1", sp)
        assert(state.players.p1.field.nexuses.includes(sp), "通常ネクサスへ移動")
        assert((sp.braveRefs ?? []).length === 0, "Q1291: 通常ネクサスになったホストからブレイヴが分離")
    }
    {
        // 4d. スピリット→創界神ネクサス：条件に合う神話ブレイヴは合体維持、通常ブレイヴは分離（Q1291）
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_GW_F, 0)
        const brSaga = createInstance(BRAVE_SAGA, state.turn, 0)
        attachBrave(state, "p1", sp, brSaga)
        flipCard(state, "p1", sp)
        assert(state.players.p1.field.grandwalkers.includes(sp), "創界神ネクサスへ移動")
        assert((sp.braveRefs ?? []).some((r) => r.instanceId === brSaga.instanceId), "Q1291: 条件に合う神話ブレイヴは合体したまま")

        const state2 = makeState()
        const sp2 = putSpirit(state2, "p1", SP_GW_F, 0)
        const brNorm = createInstance(BRAVE_NORMAL, state2.turn, 0)
        attachBrave(state2, "p1", sp2, brNorm)
        flipCard(state2, "p1", sp2)
        assert((sp2.braveRefs ?? []).length === 0, "Q1291: 通常ブレイヴは創界神ネクサスから分離")
    }
    {
        // 4e. 対話あり：合体条件割れで「残す」を選び裏返ったスピリットのコアを置く
        //     → 最低Lvに足りなくなれば消滅してカウント増えず・転醒時も不発／足りていれば残り、その後でカウントと転醒時
        const stateVanish = makeState()
        stateVanish.interactiveTargets = true
        stateVanish.players.p1.reserve = 0
        const sp1 = putSpirit(stateVanish, "p1", SP_LOW_F, 1)
        const br1 = createInstance(BRAVE_NORMAL, stateVanish.turn, 0)
        attachBrave(stateVanish, "p1", sp1, br1)
        const hand1 = stateVanish.players.p1.hand.length
        flipCard(stateVanish, "p1", sp1)
        assert(stateVanish.pendingChoice?.braveKeep?.instanceId === br1.instanceId, "対話：分離したブレイヴの残す/残さない選択待ちで止まる")
        assert(countOf(stateVanish, "p1") === 0, "選択待ちの間はカウントが進まない")
        assert(stateVanish.players.p1.hand.length === hand1, "選択待ちの間は転醒時が発動しない")
        act(stateVanish, "p1", {
            type: "resolveChoice",
            option: "残す",
            paySources: [{ instanceId: sp1.instanceId, count: 1 }],
        })
        assert(!stateVanish.players.p1.field.spirits.some((s) => s.instanceId === sp1.instanceId), "コアを払って0コアになった裏スピリットは消滅する")
        assert(stateVanish.players.p1.trashCards.includes(SP_LOW_F), "消滅した裏スピリットは表番号でトラッシュへ")
        assert(stateVanish.players.p1.field.spirits.some((s) => s.instanceId === br1.instanceId && s.cores === 1), "残したブレイヴは1コアでスピリット状態で残る")
        assert(countOf(stateVanish, "p1") === 0, "消滅したのでカウントは増えない")
        assert(stateVanish.players.p1.hand.length === hand1, "消滅したので転醒時効果も出ない")

        const stateSurvive = makeState()
        stateSurvive.interactiveTargets = true
        stateSurvive.players.p1.reserve = 0
        const sp2 = putSpirit(stateSurvive, "p1", SP_LOW_F, 2)
        const br2 = createInstance(BRAVE_NORMAL, stateSurvive.turn, 0)
        attachBrave(stateSurvive, "p1", sp2, br2)
        const hand2 = stateSurvive.players.p1.hand.length
        flipCard(stateSurvive, "p1", sp2)
        assert(stateSurvive.pendingChoice?.braveKeep?.instanceId === br2.instanceId, "対話（残存側）：分離の選択待ちで止まる")
        assert(countOf(stateSurvive, "p1") === 0, "対話（残存側）：選択待ちの間はカウント0のまま")
        assert(stateSurvive.players.p1.hand.length === hand2, "対話（残存側）：選択待ちの間は転醒時未発動")
        act(stateSurvive, "p1", {
            type: "resolveChoice",
            option: "残す",
            paySources: [{ instanceId: sp2.instanceId, count: 1 }],
        })
        assert(stateSurvive.players.p1.field.spirits.some((s) => s.instanceId === sp2.instanceId && s.cores === 1), "1コア残っていれば裏スピリットは残存する")
        assert(stateSurvive.players.p1.field.spirits.some((s) => s.instanceId === br2.instanceId && s.cores === 1), "残したブレイヴも1コアで残る")
        assert(countOf(stateSurvive, "p1") === 1, "再開後にカウントが+1される")
        assert(stateSurvive.players.p1.hand.length === hand2 + 1, "再開後に転醒時効果（1ドロー）が発動する")
    }

    console.log("=== 5. 裏が創界神ネクサス（コア除去不可でも全戻し Q8277／自身3枚《神託》と転醒時の同時選択 Q8279／他神《神託》���発 Q1294） ===")
    {
        const state = makeState()
        const otherGw = putNexus(state, "p1", OTHER_GW, 0)
        const sp = putSpirit(state, "p1", SP_GW_F, 0)
        const deckBefore = state.players.p1.deck.length

        state.interactiveTargets = true
        flipCard(state, "p1", sp)
        assert(state.players.p1.field.grandwalkers.includes(sp), "創界神ネクサス領域へ移動した")
        assert(otherGw.cores === 0, "Q1294: 別の創界神ネクサスの《神託》は発動しない")

        // Q8279: 自身の3枚《神託》と『このネクサスの転醒時』が同時に並び、ターンプレイヤーが順番を選べる
        assert(state.pendingChoice?.kind === "option", "Q8279: 転醒時と《神託》が同時誘発の順番選択になる")
        assert((state.pendingChoice?.options?.length ?? 0) === 2, "選択肢は転醒時と《神託》の2件")
        act(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
        assert(state.players.p1.deck.length < deckBefore, "自身の3枚《神託》と転醒時ドローが解決した")
        assert(otherGw.cores === 0, "解決後も別の創界神ネクサスにはコアが乗らない（Q1294）")
    }

    console.log("=== 6. アタック中の裏返し（スピリット継続／ネクサス化でアタッカーのみ離脱） ===")
    {
        // 6a. スピリット→スピリット：バトルそのまま継続
        const state = makeState()
        state.phase = "attack"
        const sp = putSpirit(state, "p1", SP_SP_F, 2, true)
        state.battle = { attackerInstanceId: sp.instanceId, blockerInstanceId: null, directed: false }
        flipCard(state, "p1", sp)
        assert(state.battle !== null && state.battle.attackerInstanceId === sp.instanceId, "アタック中スピリット→スピリット：バトル継続＆アタッカー維持")
    }
    {
        // 6b. スピリット→ネクサス：バトルは継続し、アタッカーだけがいなくなる
        const state = makeState()
        state.phase = "attack"
        const sp = putSpirit(state, "p1", SP_NX_F, 2, true)
        state.battle = { attackerInstanceId: sp.instanceId, blockerInstanceId: null, directed: false }
        flipCard(state, "p1", sp)
        assert(state.battle !== null, "アタック中スピリット→ネクサス：バトル自体は続く")
        assert(state.battle!.attackerInstanceId === "", "アタックしているスピリットだけがいなくなる")
    }

    console.log("=== 7. 召喚・配置・煌臨ではない（召喚禁止・召喚時/配置時誘発が動かない Q1294） ===")
    {
        const state = makeState()
        putNexus(state, "p2", BAN_SUMMON, 0)
        putSpirit(state, "p1", WATCH_SUMMON_DEPLOY, 1)
        const nx = putNexus(state, "p1", NX_SP_F, 1)
        const hand0 = state.players.p1.hand.length
        const ok = flipCard(state, "p1", nx)
        assert(ok === true, "Q1294: 召喚禁止があってもネクサス→スピリットに裏返せる")
        // 増えた手札は NX_SP_B 自身の onFlip(1ドロー) のみ。ownSpiritSummoned / ownNexusDeployed は動かない
        assert(state.players.p1.hand.length === hand0 + 1, "Q1294: ownSpiritSummoned / ownNexusDeployed は発動しない")
    }

    console.log("=== 8. ownFlipped の裏返し前判定（Q8267・Q8417・Q8436）＆ 同時誘発の順番選択（Q8266・Q8272） ===")
    {
        const state = makeState()
        putSpirit(state, "p1", WATCH_FLIP_RED_SP, 1)
        const hand0 = state.players.p1.hand.length

        // 赤ネクサス → 赤スピリット：裏返し前はネクサスなので「赤のスピリットが転醒したとき」は不発
        const nx = putNexus(state, "p1", NX_SP_F, 1)
        flipCard(state, "p1", nx)
        // NX_SP_B の onFlip(+1) のみ。WATCH_FLIP_RED_SP は不発
        assert(state.players.p1.hand.length === hand0 + 1, "Q8267・Q8417・Q8436: 赤ネクサス→赤スピリットは『赤のスピリットが転醒したとき』不発")

        // 赤スピリット → 青ネクサス：裏返し前は赤スピリットなので発火する（+1）
        const sp = putSpirit(state, "p1", SP_NX_F, 1)
        flipCard(state, "p1", sp)
        assert(state.players.p1.hand.length === hand0 + 2, "Q8267: 赤スピリット→青ネクサスは裏返し前の赤スピリットで発火")
    }
    {
        // 同時誘発の順番選択（Q8266・Q8272）：onFlip + ownFlipped + ownCountIncreased が1つの列に並ぶ
        const state = makeState()
        putSpirit(state, "p1", WATCH_COUNT, 1)
        putSpirit(state, "p1", WATCH_FLIP_ANY, 1)
        const sp = putSpirit(state, "p1", SP_SP_F, 1)
        state.interactiveTargets = true
        flipCard(state, "p1", sp)
        assert(state.pendingChoice?.kind === "option", "Q8266・Q8272: 転醒時・転醒したとき・カウントが増えたときが同時誘発の列になる")
        assert((state.pendingChoice?.options?.length ?? 0) === 3, "同時誘発は3件すべて同じ列に並ぶ")
    }

    console.log("=== 9. カウント増加バースト（場の効果をすべて解決した後 Q8181） ===")
    {
        const state = makeState()
        placeBurst(state, "p1", COUNT_BURST)
        putSpirit(state, "p1", WATCH_COUNT, 1)
        const hand0 = state.players.p1.hand.length

        // 1回目：カウント 0→1（2未満なのでバーストは宣言されない）
        const sp1 = putSpirit(state, "p1", SP_SP_F, 1)
        flipCard(state, "p1", sp1)
        assert(countOf(state, "p1") === 1, "カウント1")
        assert((state.declaredBursts ?? []).length === 0, "カウント1では2以上バーストは宣言されない")
        assert(state.players.p1.hand.length === hand0 + 2, "転醒時(+1) + ownCountIncreased(+1)")

        // 2回目：カウント 1→2（2以上なので宣言されるが、適用は場の効果解決後の applyDeclaredBursts）
        const sp2 = putSpirit(state, "p1", SP_SP_F, 1)
        const handBefore2 = state.players.p1.hand.length
        flipCard(state, "p1", sp2)
        assert(countOf(state, "p1") === 2, "カウント2")
        // 場の効果（onFlip + ownCountIncreased = +2）は解決済み、バースト（+2）はまだ declaredBursts で待機中
        assert(state.players.p1.hand.length === handBefore2 + 2, "Q8181: 場の効果だけが先にすべて解決される")
        assert((state.declaredBursts ?? []).some((d) => d.cardId === COUNT_BURST && d.ignoreCondition === true), "カウント増加バーストが条件無視で宣言済み")
        const applied = applyDeclaredBursts(state)
        assert(applied === 1, "applyDeclaredBursts でバーストが適用される")
        assert(state.players.p1.hand.length === handBefore2 + 4, "Q8181: 場の効果の後にバーストの2ドローが解決した")
        assert(state.players.p1.burst === null, "発動後バーストエリアから離れた")
    }

    console.log("=== 10. 裏返す効果 { type: 'flip' }（Q1278・Q1283・対話選択）＆ TargetFilter.face（Q1273・Q1275） ===")
    {
        const state = makeState()
        const redNx = putNexus(state, "p1", NX_SP_F, 1)
        const blueNx1 = putNexus(state, "p1", BNX_SP_F, 1)
        const blueNx2 = putNexus(state, "p1", BNX_SP_F, 1)
        const hand0 = state.players.p1.hand.length

        // 対話モードで青の転醒前ネクサス1つを裏返す（BS52-RV006形）
        state.interactiveTargets = true
        resolveAction(state, "p1", null, {
            type: "flip",
            side: "own",
            targetType: "nexus",
            face: "front",
            color: "blue",
            count: 1,
        })
        assert(state.pendingChoice?.kind === "target", "候補2つで対話の対象選択が出る")
        assert(state.pendingChoice?.candidates.length === 2, "青の転醒前ネクサス2つだけが候補（赤は除外）")
        assert(!state.pendingChoice?.candidates.includes(redNx.instanceId), "赤の転醒前ネクサスは候補に入らない")

        act(state, "p1", { type: "resolveChoice", instanceId: blueNx2.instanceId })
        assert(blueNx2.cardId === BNX_SP_B && state.players.p1.field.spirits.includes(blueNx2), "選んだ青ネクサスが裏返った")
        assert(blueNx1.cardId === BNX_SP_F, "選ばれなかった青ネクサスは表のまま")
        assert(blueNx2.cores === 1, "Q1283: 裏返す効果ではコアが動かない（1のまま）")
        assert(countOf(state, "p1") === 1, "Q1278: 裏返す効果も転醒扱いなのでカウント+1")
        assert(state.players.p1.hand.length === hand0 + 1, "Q1278: 裏返す効果でも転醒時効果が出る")

        // TargetFilter.face（Q1273・Q1275）：効果無効でも面で判定する
        const normalSp = putSpirit(state, "p1", VANILLA, 1)
        giveTimed(state, blueNx2, { type: "effectsDisabled" }, "turn", "p2")
        assert(matchesTarget(state, "p1", blueNx1, { face: "front" }) === true, "表カードは face:'front' に一致")
        assert(matchesTarget(state, "p1", blueNx1, { face: "back" }) === false, "表カードは face:'back' に不一致")
        assert(matchesTarget(state, "p1", blueNx2, { face: "back" }) === true, "Q1273・Q1275: 効果無効でも裏カードは face:'back' に一致")
        assert(matchesTarget(state, "p1", blueNx2, { face: "any" }) === true, "裏カードは face:'any' に一致")
        assert(matchesTarget(state, "p1", normalSp, { face: "any" }) === false, "通常カードは face:'any' に不一致")
    }

    console.log("=== 11. ブレイヴへ裏返る形は未実装エラーで明示的に止める ===")
    {
        const state = makeState()
        const sp = putSpirit(state, "p1", SP_BR_F, 1)
        let threw = false
        try {
            flipCard(state, "p1", sp)
        } catch (e) {
            threw = e instanceof Error && e.message.includes("未実装")
        }
        assert(threw, "ブレイヴへ裏返る形は黙って素通りせず未実装エラーで止まる")
    }

    console.log("=== 12. 『転醒時』の見出し7通り（validateCards と noticeOf） ===")
    {
        const headingCases: { label: string; type: "spirit" | "nexus" | "brave"; text: string }[] = [
            { label: "スピリット転醒時", type: "spirit", text: "Lv1『このスピリットの転醒時』\n自分はデッキから1枚ドローする。" },
            { label: "ネクサス転醒時", type: "nexus", text: "Lv1『このネクサスの転醒時』\n自分はデッキから1枚ドローする。" },
            { label: "ブレイヴ転醒時", type: "brave", text: "Lv1『このブレイヴの転醒時』\n自分はデッキから1枚ドローする。" },
            { label: "転醒/アタック時", type: "spirit", text: "Lv1『このスピリットの転醒/アタック時』\n自分はデッキから1枚ドローする。" },
            { label: "転醒/破壊時", type: "spirit", text: "Lv1『このスピリットの転醒/破壊時』\n自分はデッキから1枚ドローする。" },
            { label: "転醒/ブロック時", type: "spirit", text: "Lv1『このスピリットの転醒/ブロック時』\n自分はデッキから1枚ドローする。" },
            { label: "召喚/煌臨/転醒時", type: "spirit", text: "Lv1『このスピリットの召喚/煌臨/転醒時』\n自分はデッキから1枚ドローする。" },
        ]
        const tempHeadingIds: string[] = []
        try {
            for (let i = 0; i < headingCases.length; i++) {
                const hc = headingCases[i]!
                const id = `TEST-P2387-HEAD-${i}`
                const eff = { id: `h-${i}`, kind: "triggered" as const, trigger: "onFlip" as const, levels: [1], optional: false, action: { type: "draw" as const, count: 1 } }
                const common = {
                    cardId: id,
                    name: `見出し確認${i}`,
                    face: "back" as const,
                    frontFace: SP_SP_F,
                    countOnFlip: 1 as const,
                    colors: ["red" as const],
                    cost: 5,
                    reduction: [] as const,
                    family: ["起幻"],
                    symbol: ["red" as const],
                    flash: false,
                    rarity: "R",
                    limited: false,
                    effect: hc.text,
                    effects: [eff],
                }
                const card: CardData =
                    hc.type === "nexus"
                        ? { ...common, type: "nexus", nexusKind: "normal", reduction: [], levels: [{ level: 1, cores: 0, bp: 0 }] }
                        : hc.type === "brave"
                          ? {
                                ...common,
                                type: "brave",
                                braveKind: "normal",
                                braveCondition: { minCost: 4 },
                                braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
                                reduction: [],
                                levels: [{ level: 1, cores: 1, bp: 5000 }],
                            }
                          : { ...common, type: "spirit", reduction: [], levels: [{ level: 1, cores: 1, bp: 5000 }] }
                CARD_DB.set(id, card)
                tempHeadingIds.push(id)
                const issues = validateCards([card]).filter((x) => x.message.includes("trigger"))
                assert(issues.length === 0, `${hc.label}: validateCards で trigger 検査に通る (${issues.map((x) => x.message).join("; ")})`)
                const n = noticeOf(id, eff)
                assert(typeof n.heading === "string" && n.heading.includes("転醒"), `${hc.label}: noticeOf が転醒見出しを抽出する (${JSON.stringify(n)})`)
            }
        } finally {
            for (const id of tempHeadingIds) CARD_DB.delete(id)
        }
    }

    console.log("part2387 OK")
} finally {
    for (const id of REGISTERED_IDS) CARD_DB.delete(id)
}
