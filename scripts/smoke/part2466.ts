// smoke パート2466（BS55 u11: 5枚9面＋部品 F55C-6〜F55C-11・effectStop(minColors)・ownFieldCores）
import {
    act,
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    giveTimed,
    putOnField,
    resolveAction,
    resolveMagic,
    timedHas,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { entryActive } from "../../shared/rules/effectStop"
import { boardResistanceAgainst } from "../../shared/rules"
import { fireLifeLostTriggers } from "../../server/src/logic/lifeReducedTriggers"
import { fireSummonSequence } from "../../server/src/logic/summon"
import type { CardData, EffectAction, EffectDef, GameState, RebirthDef, RebirthWhen } from "../../server/src/type"

// ---- 新型の @ts-expect-error テスト ----
function _typeCheckNegative(): void {
    // F55C-6: suppressMilledCardEffects の必須項目漏れ
    // @ts-expect-error scope が必須
    const _bad1: EffectDef = { id: "t1", kind: "suppressMilledCardEffects", levels: [2], phaseTurn: { phase: "attack", turn: "own" }, condition: { count: "ownCount", atLeast: 5 } }
    // @ts-expect-error levels が必須
    const _bad2: EffectDef = { id: "t2", kind: "suppressMilledCardEffects", scope: "self", phaseTurn: { phase: "attack", turn: "own" }, condition: { count: "ownCount", atLeast: 5 } }
    // @ts-expect-error phaseTurn が必須
    const _bad3: EffectDef = { id: "t3", kind: "suppressMilledCardEffects", scope: "self", levels: [2], condition: { count: "ownCount", atLeast: 5 } }
    // @ts-expect-error condition が必須
    const _bad4: EffectDef = { id: "t4", kind: "suppressMilledCardEffects", scope: "self", levels: [2], phaseTurn: { phase: "attack", turn: "own" } }

    // F55C-10: flipBackToFront の cores 必須
    // @ts-expect-error cores が必須
    const _bad5: EffectAction = { type: "flipBackToFront" }

    // F55C-11: flipOwnFrontSpirit の filter 必須
    // @ts-expect-error filter が必須
    const _bad6: EffectAction = { type: "flipOwnFrontSpirit" }

    // BS55-TX04 effectStop: maxPrintedCost 省略時は minColors 必須
    // @ts-expect-error maxPrintedCost 省略時は minColors が必須
    const _bad7: EffectDef = { id: "t7", kind: "effectStop", levels: [1], stop: { side: "both", kinds: ["nexus", "grandwalker"] } }

    // F55C-7 / F55C-8: RebirthWhen の不正な値
    // @ts-expect-error 未知の on は不可
    const _bad8: RebirthWhen = { on: "unknownTrigger" }

    void _bad1
    void _bad2
    void _bad3
    void _bad4
    void _bad5
    void _bad6
    void _bad7
    void _bad8
}
void _typeCheckNegative

const TX01 = "BS55-TX01"
const TX01B = "BS55-TX01_B"
const TX02 = "BS55-TX02"
const TX02B = "BS55-TX02_B"
const TX03 = "BS55-TX03"
const TX03B = "BS55-TX03_B"
const TX04 = "BS55-TX04"
const TX04B = "BS55-TX04_B"
const X03 = "BS55-X03"

const RED_VANILLA = "BS01-002"
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

// ---- テスト用ダミーカード ----
const D_MILL_TRIG = "TEST-P2466-MTRIG"
const D_MILL_GUARD = "TEST-P2466-MGUARD"
const D_HIGH_BP = "TEST-P2466-HBP"
const D_ULT_LOW = "TEST-P2466-ULTL"
const D_REIJU_C5 = "TEST-P2466-REIJ5"
const D_REIJU_C3 = "TEST-P2466-REIJ3"
const D_IMMUNE_SP = "TEST-P2466-IMMSP"
const D_NEXUS_C3 = "TEST-P2466-NEX3"
const D_NEXUS_C4 = "TEST-P2466-NEX4"
const D_6C_NEX_C4 = "TEST-P2466-6CNEX4"
const D_5C_NEX_C3 = "TEST-P2466-5CNEX3"
const D_6C_GW = "TEST-P2466-6CGW"
const D_5C_GW_C4 = "TEST-P2466-5CGW4"
const D_GW_C2 = "TEST-P2466-GWC2"
const D_CS_DUMMY = "TEST-P2466-CSDUM"
const D_CS_UNSEAL_FLIP = "TEST-P2466-CSUF"
const D_BRAVE = "TEST-P2466-BRAVE"
const D_JIKAN_BLUE = "TEST-P2466-JIKANB"
const D_JIKAN_RED = "TEST-P2466-JIKANR"
const D_COST11 = "TEST-P2466-C11"
const D_COST9 = "TEST-P2466-C9"
const D_OPP_MAGIC = "TEST-P2466-OMAG"
const D_OPP_ACCEL = "TEST-P2466-OACC"
const D_OPP_DESTROY_MAGIC = "TEST-P2466-ODESTM"
const D_RYUKISHI_F = "TEST-P2466-RYUKIF"
const D_RYUKISHI_B = "TEST-P2466-RYUKIB"
const D_OTHER_F = "TEST-P2466-OTHF"
const D_OTHER_B = "TEST-P2466-OTHB"
const D_KIGEN_SP = "TEST-P2466-KIGEN"
const D_SUMMON_EFFECT_SP = "TEST-P2466-SUMEFF"

const DUMMY_REBIRTH: [RebirthDef, ...RebirthDef[]] = [
    { name: "転醒", levels: [1], countMax: 5, when: [{ on: "lifeReduced", side: "opponent" }], cores: { type: "none" }, pay: null },
]

const DUMMY_CARDS: CardData[] = [
    // 破棄されたときドローするカード（onMilledFromDeck）
    {
        cardId: D_MILL_TRIG,
        name: "テスト破棄時ドロー",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["造兵"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "相手の効果でデッキから破棄されたとき、1枚ドローする。",
        effects: [
            {
                id: `${D_MILL_TRIG}-e1`,
                kind: "onMilledFromDeck",
                levels: null,
                by: "opponentEffect",
                then: "returnThisToHand",
            },
        ],
    },
    // 破棄される前に手札に加えるカード（interceptBeforeTrash）
    {
        cardId: D_MILL_GUARD,
        name: "テスト破棄時手札戻り",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "相手の効果でデッキから破棄されるとき、破棄されずに手札に加える。",
        effects: [
            {
                id: `${D_MILL_GUARD}-e1`,
                kind: "onMilledFromDeck",
                levels: null,
                by: "opponentEffect",
                interceptBeforeTrash: true,
                preventFurtherMillThisTurn: true,
                toHand: true,
            },
        ],
    },
    {
        cardId: D_HIGH_BP,
        name: "テスト高BPスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 15000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_ULT_LOW,
        name: "テスト低BPアルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 4000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_REIJU_C5,
        name: "テスト霊獣コスト5",
        type: "spirit",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_REIJU_C3,
        name: "テスト樹魔コスト3",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_IMMUNE_SP,
        name: "テスト完全耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 相手の効果を受けない。",
        effects: [
            {
                id: `${D_IMMUNE_SP}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    },
    {
        cardId: D_NEXUS_C3,
        name: "テストコスト3ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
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
        cardId: D_NEXUS_C4,
        name: "テストコスト4ネクサス",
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
        cardId: D_6C_NEX_C4,
        name: "テスト6色コスト4ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 メインステップに1枚ドロー。",
        effects: [
            {
                id: `${D_6C_NEX_C4}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_5C_NEX_C3,
        name: "テスト5色コスト3ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 メインステップに1枚ドロー。",
        effects: [
            {
                id: `${D_5C_NEX_C3}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_6C_GW,
        name: "テスト6色創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "Lv1 メインステップに1枚ドロー。",
        effects: [
            {
                id: `${D_6C_GW}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_5C_GW_C4,
        name: "テスト5色コスト4創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red", "purple", "green", "white", "yellow"],
        cost: 4,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "Lv1 メインステップに1枚ドロー。",
        effects: [
            {
                id: `${D_5C_GW_C4}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_GW_C2,
        name: "テスト単色コスト2創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_CS_DUMMY,
        name: "テスト創界石ダミー",
        type: "nexus",
        nexusKind: "creationStone",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: TX04B,
        unseal: { on: "lifeReduced", side: "both" },
        rebirth: DUMMY_REBIRTH,
    },
    {
        cardId: D_CS_UNSEAL_FLIP,
        name: "テスト転醒解封創界石",
        type: "nexus",
        nexusKind: "creationStone",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: TX04B,
        unseal: { on: "summonOrFlip", filter: { family: "起幻" }, minCost: 3 },
        rebirth: DUMMY_REBIRTH,
    },
    {
        cardId: D_BRAVE,
        name: "テストブレイヴ",
        type: "brave",
        colors: ["yellow"],
        cost: 4,
        reduction: [],
        family: ["異魔神"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    },
    {
        cardId: D_JIKAN_BLUE,
        name: "テスト青時冠",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["時冠"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_JIKAN_RED,
        name: "テスト赤時冠",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["時冠"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_COST11,
        name: "テストコスト11",
        type: "spirit",
        colors: ["red"],
        cost: 11,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_COST9,
        name: "テストコスト9",
        type: "spirit",
        colors: ["red"],
        cost: 9,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_OPP_MAGIC,
        name: "テスト相手マジック",
        type: "magic",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：1枚ドローする。",
        effects: [
            {
                id: `${D_OPP_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_OPP_ACCEL,
        name: "テスト相手アクセル",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "フラッシュ【アクセル】コスト2：1枚ドローする。",
        effects: [
            {
                id: `${D_OPP_ACCEL}-e1`,
                kind: "handActivated",
                timing: "flash",
                keyword: "accel",
                cost: { pay: 2, reduction: [] },
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_OPP_DESTROY_MAGIC,
        name: "テスト相手破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: `${D_OPP_DESTROY_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
    {
        cardId: D_RYUKISHI_F,
        name: "テスト竜騎士転醒前",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: D_RYUKISHI_B,
        rebirth: DUMMY_REBIRTH,
    },
    {
        cardId: D_RYUKISHI_B,
        name: "テスト竜騎士転醒後",
        type: "spirit",
        colors: ["purple"],
        cost: 6,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "転醒時1枚ドロー。",
        effects: [
            {
                id: `${D_RYUKISHI_B}-e1`,
                kind: "triggered",
                trigger: "onFlip",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
        face: "back",
        frontFace: D_RYUKISHI_F,
        countOnFlip: 1,
    },
    {
        cardId: D_OTHER_F,
        name: "テスト別名転醒前",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: D_OTHER_B,
        rebirth: DUMMY_REBIRTH,
    },
    {
        cardId: D_OTHER_B,
        name: "テスト別名転醒後",
        type: "spirit",
        colors: ["purple"],
        cost: 6,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "back",
        frontFace: D_OTHER_F,
        countOnFlip: 1,
    },
    {
        cardId: D_KIGEN_SP,
        name: "テスト起幻スピリット",
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SUMMON_EFFECT_SP,
        name: "テスト別カード召喚効果",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "アタック時：手札のスピリット1体を召喚する。",
        effects: [
            {
                id: `${D_SUMMON_EFFECT_SP}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
            },
        ],
    },
]

for (const c of DUMMY_CARDS) {
    if (!CARD_DB.has(c.cardId)) CARD_DB.set(c.cardId, c)
}

let seq = 0
function makeBase(interactive = true): GameState {
    const g = createGame(`p2466-${++seq}`, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    g.interactiveTargets = interactive
    g.turn = 3
    g.phase = "attack"
    g.turnPlayer = "p1"
    g.players.p1.deck = Array(20).fill(RED_VANILLA)
    g.players.p2.deck = Array(20).fill(RED_VANILLA)
    g.players.p1.reserve = 10
    g.players.p2.reserve = 10
    g.players.p1.life = 5
    g.players.p2.life = 5
    g.players.p1.hand = []
    g.players.p2.hand = []
    return g
}

function putGw(g: GameState, pid: "p1" | "p2", cardId: string, cores = 2) {
    const inst = createInstance(cardId, g.turn, cores)
    g.players[pid].field.grandwalkers.push(inst)
    return inst
}

function putCs(g: GameState, pid: "p1" | "p2", cardId: string, cores = 0) {
    const inst = createInstance(cardId, g.turn, cores)
    g.players[pid].field.creationStones.push(inst)
    return inst
}

function resolveAll(g: GameState, preferInstanceId?: string, optionIdx?: number, maxSteps = 25): void {
    let guard = 0
    while (g.pendingChoice && guard++ < maxSteps) {
        const pc = g.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const picked =
                optionIdx !== undefined && opts[optionIdx] !== undefined
                    ? opts[optionIdx]!
                    : (opts.find((o) => !o.includes("しない") && !o.includes("キャンセル") && !o.includes("選ばない")) ?? opts[0]!)
            act(g, pc.pid, { type: "resolveChoice", option: picked })
        } else if (pc.kind === "card") {
            const idx = (pc as { cardIndices?: number[] }).cardIndices?.[0] ?? 0
            act(g, pc.pid, { type: "resolveChoice", cardIndex: idx })
        } else if (pc.kind === "target") {
            const ids = pc.candidates ?? []
            const pick = preferInstanceId && ids.includes(preferInstanceId) ? preferInstanceId : ids[0]!
            act(g, pc.pid, { type: "resolveChoice", instanceId: pick })
        } else {
            break
        }
    }
}

// ============================================================
// 1. BS55-TX01 / BS55-TX01_B
// ============================================================
function testBS55_TX01(): void {
    // 1-1. アタック時：BP以下のスピリット/アルティメット1体破壊 + Lv3竜人破壊でライフ1リザーブ（重複なし）
    {
        const g = makeBase(false)
        const tx1 = putOnField(g, "p1", TX01, 4) // Lv3 BP11000
        putOnField(g, "p1", TX01, 4) // 2体目（重複しない確認）
        const oppLow = putOnField(g, "p2", D_REIJU_C3, 1) // BP3000
        const oppHigh = putOnField(g, "p2", D_HIGH_BP, 1) // BP15000
        const lifeBefore = g.players.p2.life
        act(g, "p1", { type: "attack", instanceId: tx1.instanceId })
        resolveAll(g, oppLow.instanceId)
        assert(!g.players.p2.field.spirits.some((s) => s.instanceId === oppLow.instanceId), "TX01 e1: BP以下のスピリットを破壊")
        assert(g.players.p2.field.spirits.some((s) => s.instanceId === oppHigh.instanceId), "TX01 e1: BP超えのスピリットは破壊されない")
        assert(g.players.p2.life === lifeBefore - 1, `TX01 e2: Lv3 竜人破壊でライフ-1（重複なし）(life=${g.players.p2.life})`)
        // e1 はアルティメットも対象にできる
        const gUlt = makeBase(false)
        const tx1u = putOnField(gUlt, "p1", TX01, 2)
        const oppUlt = putOnField(gUlt, "p2", D_ULT_LOW, 1)
        act(gUlt, "p1", { type: "attack", instanceId: tx1u.instanceId })
        resolveAll(gUlt, oppUlt.instanceId)
        assert(!gUlt.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "TX01 e1: BP以下のアルティメットも破壊")
    }

    // 1-2. Lv2 では e2 は発動しない
    {
        const g = makeBase(false)
        const tx1 = putOnField(g, "p1", TX01, 2) // Lv2 BP7000
        const oppUlt = putOnField(g, "p2", D_ULT_LOW, 1)
        const lifeBefore = g.players.p2.life
        const e1 = getCard(TX01).effects.find((e) => e.id === "BS55-TX01-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", tx1, e1.action)
        resolveAll(g, oppUlt.instanceId)
        assert(g.players.p2.life === lifeBefore, "TX01 e2: Lv2 ではライフ減少が発動しない")
    }

    // 1-3. 転醒（相手ライフ減少・カウント5以下）→ BS55-TX01_B 転醒時デッキ破棄（10 + カウント）
    {
        const g = makeBase(true)
        g.players.p1.count = 2
        const tx1 = putOnField(g, "p1", TX01, 1)
        g.players.p2.deck = Array(20).fill(RED_VANILLA)
        const deckBefore = g.players.p2.deck.length
        g.players.p2.life -= 1
        g.players.p2.reserve += 1
        fireLifeLostTriggers(g, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        assert(g.pendingChoice !== null, "TX01: 相手ライフ減少で転醒確認が出る")
        resolveAll(g, tx1.instanceId)
        assert(tx1.cardId === TX01B, "TX01: 裏面 BS55-TX01_B に裏返る")
        assert(g.players.p1.count === 3, "TX01_B: カウント+1 で 2→3")
        // 転醒時：カウント3 なので 10 + 3 = 13 枚破棄
        assert(g.players.p2.deck.length === deckBefore - 13, `TX01_B e1: アタックステップ中 10+3=13枚破棄 (残${g.players.p2.deck.length})`)
    }

    // 1-4. カウント6では転醒できない / メインステップの転醒では破棄しない
    {
        const g = makeBase(true)
        g.players.p1.count = 6
        putOnField(g, "p1", TX01, 1)
        g.players.p2.life -= 1
        g.players.p2.reserve += 1
        fireLifeLostTriggers(g, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        assert(g.pendingChoice === null, "TX01: カウント6では転醒できない")

        const g2 = makeBase(true)
        g2.phase = "main"
        g2.players.p1.count = 1
        const tx1b = putOnField(g2, "p1", TX01, 1)
        g2.players.p2.deck = Array(20).fill(RED_VANILLA)
        g2.players.p2.life -= 1
        g2.players.p2.reserve += 1
        fireLifeLostTriggers(g2, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g2, tx1b.instanceId)
        assert(tx1b.cardId === TX01B, "TX01: メインステップでも裏返る")
        assert(g2.players.p2.deck.length === 20, "TX01_B e1: メインステップではデッキ破棄しない")
    }

    // 1-5. F55C-6 suppressMilledCardEffects：Lv2・自アタックステップ・カウント5以上で破棄カードの効果（onMilledFromDeck・interceptBeforeTrash）が発揮されない
    {
        const g = makeBase(true)
        g.phase = "attack"
        g.turnPlayer = "p1"
        g.players.p1.count = 4 // 裏返りでカウント+1→5になる
        const tx1 = putOnField(g, "p1", TX01, 4) // 裏面Lv2（4コア）
        // deck[0] がデッキトップ
        g.players.p2.deck = [D_MILL_GUARD, D_MILL_TRIG, ...Array(18).fill(RED_VANILLA)]
        const p2HandBefore = g.players.p2.hand.length
        g.players.p2.life -= 1
        g.players.p2.reserve += 1
        fireLifeLostTriggers(g, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g, tx1.instanceId)
        assert(tx1.cardId === TX01B && g.players.p1.count === 5, "TX01_B: Lv2 カウント5で転醒")
        assert(g.players.p2.hand.length === p2HandBefore, `F55C-6: 破棄時ドローも破棄時手札戻りも発揮されない (hand=${g.players.p2.hand.length})`)
        assert(g.players.p2.trashCards.includes(D_MILL_GUARD), "F55C-6: interceptBeforeTrash も抑止されトラッシュへ")
        assert(g.players.p2.trashCards.includes(D_MILL_TRIG), "F55C-6: onMilledFromDeck も抑止されトラッシュへ")
    }

    // 1-6. F55C-6 境界：カウント4以下・Lv1・相手ターンでは抑止しない
    {
        // カウント4（裏返り前3→裏返り後4）では発揮される
        const g = makeBase(true)
        g.phase = "attack"
        g.turnPlayer = "p1"
        g.players.p1.count = 3
        const tx1 = putOnField(g, "p1", TX01, 4) // Lv2
        g.players.p2.deck = [D_MILL_GUARD, D_MILL_TRIG, ...Array(18).fill(RED_VANILLA)]
        const p2HandBefore = g.players.p2.hand.length
        g.players.p2.life -= 1
        g.players.p2.reserve += 1
        fireLifeLostTriggers(g, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g, tx1.instanceId)
        assert(g.players.p1.count === 4, "カウント4")
        assert(g.players.p2.hand.length > p2HandBefore, "F55C-6: カウント4では破棄カードの効果が発揮される")

        // Lv1（1コア）ではカウント5でも発揮される
        const g2 = makeBase(true)
        g2.phase = "attack"
        g2.turnPlayer = "p1"
        g2.players.p1.count = 4
        const tx1Lv1 = putOnField(g2, "p1", TX01, 1) // Lv1
        g2.players.p2.deck = [D_MILL_GUARD, ...Array(18).fill(RED_VANILLA)]
        const hBefore = g2.players.p2.hand.length
        g2.players.p2.life -= 1
        g2.players.p2.reserve += 1
        fireLifeLostTriggers(g2, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g2, tx1Lv1.instanceId)
        assert(g2.players.p2.hand.length > hBefore, "F55C-6: Lv1では抑止しない")

        // 相手のアタックステップでは抑止しない
        const g3 = makeBase(true)
        g3.phase = "attack"
        g3.turnPlayer = "p2"
        g3.players.p1.count = 4
        const tx1Opp = putOnField(g3, "p1", TX01, 4) // Lv2
        g3.players.p2.deck = [D_MILL_GUARD, ...Array(18).fill(RED_VANILLA)]
        const h3Before = g3.players.p2.hand.length
        g3.players.p2.life -= 1
        g3.players.p2.reserve += 1
        fireLifeLostTriggers(g3, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g3, tx1Opp.instanceId)
        assert(g3.players.p2.hand.length > h3Before, "F55C-6: 相手アタックステップでは抑止しない")
    }
}

// ============================================================
// 2. BS55-TX02 / BS55-TX02_B
// ============================================================
function testBS55_TX02(): void {
    // 2-1. 召喚時 e1a：ボイドからコア2個を自分のスピリットに置く
    {
        const g = makeBase(false)
        g.phase = "main"
        const tx2 = putOnField(g, "p1", TX02, 1)
        const ally = putOnField(g, "p1", D_REIJU_C3, 1)
        const coresBefore = tx2.cores + ally.cores
        fireSummonSequence(g, "p1", tx2)
        resolveAll(g)
        assert(tx2.cores + ally.cores === coresBefore + 2, "TX02 e1a: 召喚時ボイドからコア2個を自スピリットへ")
    }

    // 2-2. Lv2 アタック時 e1b + e2（霊獣コスト5召喚→ライフ-1リザーブ）+ F55C-7（自身の効果で召喚→転醒）
    {
        const g = makeBase(true)
        g.players.p1.count = 1
        const tx2 = putOnField(g, "p1", TX02, 3) // Lv2
        g.players.p1.hand.push(D_REIJU_C5)
        const oppSp = putOnField(g, "p2", D_IMMUNE_SP, 4) // 転醒時耐性貫通確認用
        const lifeBefore = g.players.p2.life
        // アタック時 e1b
        const e1b = getCard(TX02).effects.find((e) => e.id === "BS55-TX02-e1b")!
        if (e1b.kind === "triggered") resolveAction(g, "p1", tx2, e1b.action)
        resolveAll(g, tx2.instanceId)
        assert(tx2.cores === 5, "TX02 e1b: アタック時ボイドからコア2個")

        // アタック時 e2 → 召喚 → ライフ-1 → F55C-7 転醒 → BS55-TX02_B-e1
        const e2 = getCard(TX02).effects.find((e) => e.id === "BS55-TX02-e2")!
        if (e2.kind === "triggered") resolveAction(g, "p1", tx2, e2.action)
        resolveAll(g, tx2.instanceId)
        assert(g.players.p1.field.spirits.some((s) => s.cardId === D_REIJU_C5), "TX02 e2: 手札の霊獣を召喚")
        assert(g.players.p2.life === lifeBefore - 1, "TX02 e2: コスト5以上の召喚で相手ライフ-1リザーブ")
        assert(tx2.cardId === TX02B, "F55C-7: 自身の効果でスピリット召喚して転醒")
        assert(g.players.p1.count === 2, "TX02_B: カウント+1")
        assert(oppSp.cores < 4, "TX02_B e1: 耐性貫通で相手スピリットのコアをトラッシュへ")
    }

    // 2-3. e2 でコスト4以下（コスト3樹魔）を召喚したときはライフ減少なし
    {
        const g = makeBase(false)
        const tx2 = putOnField(g, "p1", TX02, 3) // Lv2
        g.players.p1.hand.push(D_REIJU_C3)
        const lifeBefore = g.players.p2.life
        const e2 = getCard(TX02).effects.find((e) => e.id === "BS55-TX02-e2")!
        if (e2.kind === "triggered") resolveAction(g, "p1", tx2, e2.action)
        resolveAll(g)
        assert(g.players.p1.field.spirits.some((s) => s.cardId === D_REIJU_C3), "TX02 e2: 樹魔コスト3召喚")
        assert(g.players.p2.life === lifeBefore, "TX02 e2: コスト4以下はライフ減少しない")
    }

    // 2-4. F55C-7 境界：別のカードの効果でスピリット召喚したときは TX02 は転醒しない
    {
        const g = makeBase(true)
        g.players.p1.count = 0
        const tx2 = putOnField(g, "p1", TX02, 1)
        const other = putOnField(g, "p1", D_SUMMON_EFFECT_SP, 1)
        g.players.p1.hand.push(D_REIJU_C3)
        const otherE1 = getCard(D_SUMMON_EFFECT_SP).effects[0]!
        if (otherE1.kind === "triggered") resolveAction(g, "p1", other, otherE1.action)
        resolveAll(g)
        assert(tx2.cardId === TX02, "F55C-7: 他カードの効果召喚では TX02 は転醒しない")
    }

    // 2-5. ownFieldCores 境界：スピリット・アルティメット・通常ネクサスは数え、創界神・創界石は数えない
    {
        const g = makeBase(false)
        const tx2b = putOnField(g, "p1", TX02B, 2) // 2コア
        putOnField(g, "p1", D_ULT_LOW, 1) // +1 = 3
        putOnField(g, "p1", D_NEXUS_C3, 1) // +1 = 4
        // 創界神（5コア）と創界石（4コア）は数えない
        putGw(g, "p1", D_GW_C2, 5)
        putCs(g, "p1", D_CS_DUMMY, 4)
        // フィールドコア合計=4 → floor(4/2)=2個トラッシュ
        const oppSp = putOnField(g, "p2", D_HIGH_BP, 5)
        const e1 = getCard(TX02B).effects.find((e) => e.id === "BS55-TX02_B-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", tx2b, e1.action)
        resolveAll(g, oppSp.instanceId)
        assert(oppSp.cores === 3, `ownFieldCores: 創界神/創界石を除外し 4/2=2個トラッシュ (残${oppSp.cores})`)
    }

    // 2-6. TX02_B Lv2-3 相手によって離れるとき手札に戻せる (e2a) + バトル終了時相手ライフトラッシュ (e2b)
    {
        // e2a: 相手による破壊時に手札へ戻せる
        const g = makeBase(true)
        const tx2b = putOnField(g, "p1", TX02B, 3) // Lv2
        const handBefore = g.players.p1.hand.length
        resolveAction(g, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        resolveAll(g, tx2b.instanceId)
        assert(g.players.p1.hand.length === handBefore + 1, "TX02_B e2a: 相手による破壊時に手札へ戻る")
        assert(!g.players.p1.field.spirits.some((s) => s.instanceId === tx2b.instanceId), "TX02_B e2a: 場から離れて手札へ")

        // e2a: Lv1では戻せない
        const gLv1 = makeBase(true)
        const tx2bLv1 = putOnField(gLv1, "p1", TX02B, 1) // Lv1
        const handLv1Before = gLv1.players.p1.hand.length
        resolveAction(gLv1, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        resolveAll(gLv1, tx2bLv1.instanceId)
        assert(gLv1.players.p1.hand.length === handLv1Before, "TX02_B e2a: Lv1では手札に戻せない")

        // e2b: Lv2 バトル終了時、相手のライフ1個をトラッシュへ
        const gBat = makeBase(false)
        const tx2bBat = putOnField(gBat, "p1", TX02B, 3) // Lv2
        const lifeBefore = gBat.players.p2.life
        const trashBefore = gBat.players.p2.trashCores
        act(gBat, "p1", { type: "attack", instanceId: tx2bBat.instanceId })
        act(gBat, "p2", { type: "pass" })
        act(gBat, "p1", { type: "pass" })
        act(gBat, "p2", { type: "takeLife" })
        resolveAll(gBat)
        assert(gBat.players.p2.life === lifeBefore - 2, `TX02_B e2b: バトル終了時ライフ1個トラッシュ (life=${gBat.players.p2.life})`)
        assert(gBat.players.p2.trashCores === trashBefore + 1, "TX02_B e2b: トラッシュにコアが1個増えている")
    }
}

// ============================================================
// 3. BS55-TX03 / BS55-TX03_B
// ============================================================
function testBS55_TX03(): void {
    // 3-1. アタック時 e1：最もコストの高い相手スピリット1体破壊 → 破壊したらブロックされない
    {
        const g = makeBase(false)
        const tx3 = putOnField(g, "p1", TX03, 1)
        const low = putOnField(g, "p2", D_REIJU_C3, 1) // cost 3
        const high = putOnField(g, "p2", D_COST9, 1) // cost 9
        act(g, "p1", { type: "attack", instanceId: tx3.instanceId })
        resolveAll(g)
        assert(!g.players.p2.field.spirits.some((s) => s.instanceId === high.instanceId), "TX03 e1: 最高コストを破壊")
        assert(g.players.p2.field.spirits.some((s) => s.instanceId === low.instanceId), "TX03 e1: 低コストは残る")
        assert(timedHas(g, tx3, "unblockable"), "TX03 e1: 破壊成功でブロックされない付与")
    }

    // 3-2. Lv2 e2：相手のスピリット/マジック効果を受けない（ネクサスは受ける）
    {
        const g = makeBase(false)
        const tx3 = putOnField(g, "p1", TX03, 3) // Lv2
        assert(boardResistanceAgainst(g, "p1", tx3, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "TX03 e2: 相手スピリット効果耐性")
        assert(boardResistanceAgainst(g, "p1", tx3, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "TX03 e2: 相手マジック効果耐性")
        assert(boardResistanceAgainst(g, "p1", tx3, { actorPid: "p2", sourceType: "nexus", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "TX03 e2: 相手ネクサス効果は受ける")
    }

    // 3-3. F55C-8 opponentUsedMagicOrAccel + refreshOnFlip + F55C-9（トラッシュの青時冠3枚除外→相手メインステップスキップ）
    {
        const g = makeBase(true)
        g.players.p1.count = 0
        const tx3 = putOnField(g, "p1", TX03, 3) // Lv2
        tx3.isRested = true
        tx3.heavyRested = true // 重疲労→1段階回復で通常疲労になる確認
        g.players.p1.trashCards.push(D_JIKAN_BLUE, D_JIKAN_BLUE, D_JIKAN_BLUE)
        resolveMagic(g, "p2", D_OPP_MAGIC, "flash")
        assert(g.pendingChoice !== null, "F55C-8: 相手のマジック使用で転醒確認")
        resolveAll(g, tx3.instanceId)
        assert(tx3.cardId === TX03B, "F55C-8: 裏面 BS55-TX03_B へ")
        assert(!tx3.heavyRested && tx3.isRested === true, "F55C-8 refreshOnFlip: 重疲労が1段階回復して通常疲労に")
        assert(g.players.p1.excludedCards.filter((c) => c === D_JIKAN_BLUE).length === 3, "TX03_B e1: 青時冠3枚除外")

        // 相手ターンへ進めてメインステップがスキップされるか確認
        endTurn(g)
        let sawMain = false
        for (let i = 0; i < 6 && g.turnPlayer === "p2"; i++) {
            if (g.phase === "main") sawMain = true
            if (g.phase === "attack") break
            act(g, "p2", { type: "nextPhase" })
        }
        assert(!sawMain && g.phase === "attack", `F55C-9: 相手は次のターンのメインステップを行えない (phase=${g.phase})`)
    }

    // 3-4. F55C-8 アクセル使用で通常疲労→回復して裏返る + Q8741（破壊待機中は転醒不可）
    {
        const g = makeBase(true)
        g.players.p1.count = 0
        const tx3 = putOnField(g, "p1", TX03, 1) // Lv1
        tx3.isRested = true
        // 実在の【アクセル】カード（BS51-CP01 裁きの神剣リ・ジェネシス）をフラッシュのタイミングで useHandAbility 使用
        const atk = putOnField(g, "p1", D_COST9, 1)
        g.players.p2.hand.push("BS51-CP01")
        act(g, "p1", { type: "attack", instanceId: atk.instanceId })
        act(g, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP01-e2" })
        assert(g.pendingChoice !== null, "F55C-8: 相手の【アクセル】使用で転醒確認が出る")
        resolveAll(g, tx3.instanceId)
        assert(tx3.cardId === TX03B, "F55C-8: 相手の【アクセル】使用で転醒")
        assert((tx3.isRested as boolean) === false, "F55C-8 refreshOnFlip: 通常疲労→回復状態に")

        // Q8741: Lv1（マジック耐性なし）で相手破壊マジックで破壊待機中になると転醒できない
        const gQ = makeBase(true)
        gQ.players.p1.count = 0
        const tx3Q = putOnField(gQ, "p1", TX03, 1) // Lv1（マジック耐性なし）
        resolveMagic(gQ, "p2", D_OPP_DESTROY_MAGIC, "flash")
        resolveAll(gQ, tx3Q.instanceId)
        assert(!gQ.players.p1.field.spirits.some((s) => s.cardId === TX03B), "Q8741: マジックで破壊された TX03 は転醒できない")
    }

    // 3-5. TX03_B e1 境界（青時冠が2枚+赤時冠1枚では支払えない）+ e2 アタック時コスト10以下破壊 + e3 Lv2完全耐性
    {
        const g = makeBase(false)
        const tx3b = putOnField(g, "p1", TX03B, 3) // Lv2
        g.players.p1.trashCards.push(D_JIKAN_BLUE, D_JIKAN_BLUE, D_JIKAN_RED)
        const e1 = getCard(TX03B).effects.find((e) => e.id === "BS55-TX03_B-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", tx3b, e1.action)
        resolveAll(g)
        assert(g.players.p1.excludedCards.length === 0, "TX03_B e1: 青時冠が3枚未満なら除外されず不発")

        // e2: コスト10以下破壊（コスト11は不可、コスト9は可）
        const c11 = putOnField(g, "p2", D_COST11, 1)
        const c9 = putOnField(g, "p2", D_COST9, 1)
        const e2 = getCard(TX03B).effects.find((e) => e.id === "BS55-TX03_B-e2")!
        if (e2.kind === "triggered") resolveAction(g, "p1", tx3b, e2.action)
        resolveAll(g)
        assert(!g.players.p2.field.spirits.some((s) => s.instanceId === c9.instanceId), "TX03_B e2: コスト9を破壊")
        assert(g.players.p2.field.spirits.some((s) => s.instanceId === c11.instanceId), "TX03_B e2: コスト11は破壊されない")

        // e3: Lv2 相手効果完全耐性
        for (const st of ["spirit", "brave", "nexus", "magic", "ultimate"] as const) {
            assert(boardResistanceAgainst(g, "p1", tx3b, { actorPid: "p2", sourceType: st, sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, `TX03_B e3: Lv2は相手の${st}効果を受けない`)
        }
    }
}

// ============================================================
// 4. BS55-TX04 / BS55-TX04_B
// ============================================================
function testBS55_TX04(): void {
    // 4-1. 解封（自分か相手のライフ減少）+ 【神秘】e1a（コスト3以下ネクサス/創界神シンボル0）+ e1b（6色ネクサス/創界神効果発揮不可）
    {
        const g = makeBase(true)
        const tx4 = putCs(g, "p1", TX04, 0)
        // 解封：自分のライフ減少
        g.players.p1.life -= 1
        g.players.p1.reserve += 1
        fireLifeLostTriggers(g, "p1", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "ownFirst")
        resolveAll(g)
        assert(tx4.cores === 1, "TX04 解封: 自分のライフ減少でボイドからコア+1")
        // 解封：相手のライフ減少
        g.players.p2.life -= 1
        g.players.p2.reserve += 1
        fireLifeLostTriggers(g, "p2", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g)
        assert(tx4.cores === 2, "TX04 解封: 相手のライフ減少でボイドからコア+1")

        // 【神秘】e1a: コスト3以下のネクサス・創界神（両方）のシンボルが0、コスト4は残る
        putOnField(g, "p2", D_NEXUS_C3, 0)
        putGw(g, "p1", D_GW_C2, 0)
        refreshLevelAsOverrides(g)
        assert(countSymbols(g.players.p2, ["red"]) === 0, "TX04 e1a: コスト3通常ネクサスのシンボル0")
        assert(countSymbols(g.players.p1, ["god"]) === 0, "TX04 e1a: コスト2創界神のシンボル0（自陣も対象）")
        putOnField(g, "p2", D_NEXUS_C4, 0)
        const gw4 = putGw(g, "p2", D_5C_GW_C4, 0)
        refreshLevelAsOverrides(g)
        assert(countSymbols(g.players.p2, ["red"]) === 1, "TX04 e1a: コスト4通常ネクサスのシンボルは残る")
        assert(countSymbols(g.players.p2, ["god"]) === 1, "TX04 e1a: コスト4創界神のシンボルは残る")

        // 【神秘】e1b: 6色のネクサス/創界神の効果はコスト問わず発揮されない、5色は発揮される
        const n6 = putOnField(g, "p2", D_6C_NEX_C4, 0) // コスト4・6色
        const n5 = putOnField(g, "p2", D_5C_NEX_C3, 0) // コスト3・5色
        const gw6 = putGw(g, "p1", D_6C_GW, 0) // 6色創界神
        assert(!entryActive(g, "p2", n6, getCard(D_6C_NEX_C4).effects[0]! as any, 1, n6), "TX04 e1b: 6色コスト4通常ネクサスの効果が止まる")
        assert(entryActive(g, "p2", n5, getCard(D_5C_NEX_C3).effects[0]! as any, 1, n5), "TX04 e1b: 5色通常ネクサスの効果は止まらない")
        assert(!entryActive(g, "p1", gw6, getCard(D_6C_GW).effects[0]! as any, 1, gw6), "TX04 e1b: 6色創界神の効果が止まる")
        assert(entryActive(g, "p2", gw4, getCard(D_5C_GW_C4).effects[0]! as any, 1, gw4), "TX04 e1b: 5色創界神の効果は止まらない")
    }

    // 4-2. 転醒（コア4個以上→1個残してボイドへ）+ TX04_B e1 モード0（コア+2）/ モード1（デッキ下2ドロー）
    {
        // モード0：ボイドからコア+2
        const g = makeBase(true)
        g.players.p1.count = 0
        const tx4 = putCs(g, "p1", TX04, 3)
        g.players.p1.life -= 1
        g.players.p1.reserve += 1
        fireLifeLostTriggers(g, "p1", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "ownFirst") // 解封で3→4 → 転醒！
        resolveAll(g, tx4.instanceId, 0) // mode 0 = コア+2
        assert(tx4.cardId === TX04B, "TX04: コア4個で BS55-TX04_B に転醒")
        assert(tx4.cores === 3, `TX04_B e1 mode0: 1個残し + ボイドから2個 = 3個 (実際${tx4.cores})`)
        assert(g.players.p1.count === 1, "TX04_B: カウント+1")

        // モード1：デッキの下から2枚ドロー
        const g2 = makeBase(true)
        g2.players.p1.count = 0
        const tx4b = putCs(g2, "p1", TX04, 3)
        const handBefore = g2.players.p1.hand.length
        g2.players.p1.life -= 1
        g2.players.p1.reserve += 1
        fireLifeLostTriggers(g2, "p1", { lifeReduced: 1, lifeLossCause: { pid: "p1", kind: "effect", sourceType: "magic", sourceInst: null } }, "ownFirst")
        // 解封承認・転醒承認のあとにモード選択(optionIdx=1)
        let steps = 0
        while (g2.pendingChoice && steps++ < 20) {
            const pc = g2.pendingChoice
            if (pc.kind === "option") {
                const opts = pc.options ?? []
                const drawOpt = opts.find((o) => o.includes("ドロー"))
                const yesOpt = opts.find((o) => !o.includes("しない") && !o.includes("キャンセル") && !o.includes("選ばない")) ?? opts[0]!
                act(g2, pc.pid, { type: "resolveChoice", option: drawOpt ?? yesOpt })
            } else if (pc.kind === "target") {
                act(g2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            } else {
                break
            }
        }
        assert(tx4b.cardId === TX04B && tx4b.cores === 1, `TX04_B e1 mode1: コアは1個のまま (実際${tx4b.cores})`)
        assert(g2.players.p1.hand.length === handBefore + 2, "TX04_B e1 mode1: デッキの下から2枚ドロー")
    }

    // 4-3. F55C-10 flipBackToFront（TX04_B e2）：起幻スピリット1体回復 + 転醒前ネクサスに戻す（全コアリザーブ）
    //      + Q23218（coresProtected を貫通）+ 転醒ではない（カウント増えない・解封(summonOrFlip)誘発しない）+ ブレイヴ分離
    {
        const g = makeBase(true)
        g.phase = "attack"
        g.turnPlayer = "p1"
        g.players.p1.count = 2
        const tx4b = putOnField(g, "p1", TX04B, 3) // Lv3
        const kigen = putOnField(g, "p1", D_KIGEN_SP, 1)
        kigen.isRested = true
        const csFlip = putCs(g, "p1", D_CS_UNSEAL_FLIP, 0) // 転醒時に解封する創界石
        // ブレイヴ合体
        const brave = createInstance(D_BRAVE, g.turn, 0)
        tx4b.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        g.players.p1.field.combinedBraves.push(brave)
        // Q23218: コア移動保護（coresProtected）を付与
        giveTimed(g, tx4b, { type: "coresProtected" }, "turn", "p1")
        // フラッシュ優先権を作るためにアタック
        const atk = putOnField(g, "p1", D_COST9, 1)
        act(g, "p1", { type: "attack", instanceId: atk.instanceId })
        act(g, "p2", { type: "pass" })

        const reserveBefore = g.players.p1.reserve
        const countBefore = g.players.p1.count

        act(g, "p1", { type: "activateAbility", instanceId: tx4b.instanceId, effectId: "BS55-TX04_B-e2" })
        resolveAll(g, kigen.instanceId)

        assert((kigen.isRested as boolean) === false, "TX04_B e2: 起幻スピリット1体が回復")
        assert(tx4b.cardId === TX04, "F55C-10: 転醒前ネクサス BS55-TX04 に戻る")
        assert(g.players.p1.field.creationStones.some((n) => n.instanceId === tx4b.instanceId), "F55C-10: creationStones ゾーンに移動")
        assert(!g.players.p1.field.spirits.some((s) => s.instanceId === tx4b.instanceId), "F55C-10: spirits ゾーンから外れる")
        assert(tx4b.cores === 0, "F55C-10: ネクサス上のコアは0個")
        assert(g.players.p1.reserve === reserveBefore + 2, `F55C-10 Q23218: coresProtected 下でも全コア(3個)がリザーブへ移り、分離ブレイヴ維持1個差し引きで+2 (${reserveBefore}→${g.players.p1.reserve})`)
        assert(g.players.p1.count === countBefore, "F55C-10: 転醒ではないのでカウントは増えない")
        assert(csFlip.cores === 0, "F55C-10: 転醒ではないので summonOrFlip の解封は誘発しない")
        assert(!g.players.p1.field.combinedBraves.some((b) => b.instanceId === brave.instanceId), "F55C-10: 合体していたブレイヴが分離される")
    }
}

// ============================================================
// 5. BS55-X03
// ============================================================
function testBS55_X03(): void {
    // 5-1. e1a 召喚時 / e1b アタック時（ターンに1回共有・カウント2以上で耐性貫通）
    {
        // カウント1：耐性持ちからはコアを動かせない
        const g1 = makeBase(true)
        g1.players.p1.count = 1
        const x03 = putOnField(g1, "p1", X03, 1)
        const imm = putOnField(g1, "p2", D_IMMUNE_SP, 3)
        fireSummonSequence(g1, "p1", x03)
        resolveAll(g1, imm.instanceId)
        assert(imm.cores === 3, "X03 e1a: カウント1では耐性持ちからコアをトラッシュに置けない")

        // カウント2：召喚時に耐性貫通でコア2個トラッシュ、同じターンのアタック時はターンに1回で不発
        const g2 = makeBase(true)
        g2.players.p1.count = 2
        const x03b = putOnField(g2, "p1", X03, 1)
        const imm2 = putOnField(g2, "p2", D_IMMUNE_SP, 4)
        fireSummonSequence(g2, "p1", x03b)
        resolveAll(g2, imm2.instanceId)
        assert(imm2.cores === 2, `X03 e1a: カウント2で耐性貫通コア2個トラッシュ (残${imm2.cores})`)
        // 同ターン e1b アタック時は oncePerTurn 共有で不発
        const e1b = getCard(X03).effects.find((e) => e.id === "BS55-X03-e1b")!
        if (e1b.kind === "triggered") resolveAction(g2, "p1", x03b, e1b.action)
        resolveAll(g2, imm2.instanceId)
        assert(imm2.cores === 2, "X03 e1b: 召喚時とターンに1回共有のため同ターンアタック時は不発")

        // 別ターン（召喚時未使用）なら e1b アタック時が発動する
        const g3 = makeBase(true)
        g3.players.p1.count = 2
        const x03c = putOnField(g3, "p1", X03, 1)
        const imm3 = putOnField(g3, "p2", D_IMMUNE_SP, 4)
        if (e1b.kind === "triggered") resolveAction(g3, "p1", x03c, e1b.action)
        resolveAll(g3, imm3.instanceId)
        assert(imm3.cores === 2, "X03 e1b: アタック時にも耐性貫通でコア2個トラッシュ")
    }

    // 5-2. e2 自分ターン：カード名に「竜騎士」を含む自スピリットすべてが相手スピリット/ネクサス耐性
    {
        const g = makeBase(false)
        const x03 = putOnField(g, "p1", X03, 1)
        const ryukishi = putOnField(g, "p1", D_RYUKISHI_F, 1)
        const nonRyukishi = putOnField(g, "p1", D_OTHER_F, 1)
        assert(boardResistanceAgainst(g, "p1", x03, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "X03 e2: 自身（竜騎士皇）に相手スピリット耐性")
        assert(boardResistanceAgainst(g, "p1", ryukishi, { actorPid: "p2", sourceType: "nexus", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "X03 e2: 味方「竜騎士」に相手ネクサス耐性")
        assert(boardResistanceAgainst(g, "p1", ryukishi, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "X03 e2: マジック耐性はない")
        assert(boardResistanceAgainst(g, "p1", nonRyukishi, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "X03 e2: 非「竜騎士」は対象外")
        g.turnPlayer = "p2"
        assert(boardResistanceAgainst(g, "p1", ryukishi, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "X03 e2: 相手ターンは無効")
    }

    // 5-3. F55C-11 flipOwnFrontSpirit（X03 e3）：カウント5以下で「竜騎士」転醒前スピリット1体を裏返すことで自身回復
    {
        const g = makeBase(true)
        g.players.p1.count = 3
        const x03 = putOnField(g, "p1", X03, 3) // Lv2
        x03.isRested = true
        const ryukishi = putOnField(g, "p1", D_RYUKISHI_F, 1)
        const handBefore = g.players.p1.hand.length
        const e3 = getCard(X03).effects.find((e) => e.id === "BS55-X03-e3")!
        if (e3.kind === "triggered") resolveAction(g, "p1", x03, e3.action)
        resolveAll(g, ryukishi.instanceId)
        assert(ryukishi.cardId === D_RYUKISHI_B, "F55C-11: 「竜騎士」転醒前スピリットが裏返る")
        assert(g.players.p1.count === 4, "F55C-11: 裏返ったスピリットのカウント+1が発動")
        assert(g.players.p1.hand.length === handBefore + 1, "F55C-11: 裏返ったスピリットの転醒時効果が発動")
        assert((x03.isRested as boolean) === false, "F55C-11: コスト支払い成功で X03 自身が回復")
    }

    // 5-4. F55C-11 境界：カウント6 / 非「竜騎士」のみ / 既に裏面では払えず回復しない
    {
        const e3 = getCard(X03).effects.find((e) => e.id === "BS55-X03-e3")!

        // カウント6では不発
        const g6 = makeBase(true)
        g6.players.p1.count = 6
        const x03_6 = putOnField(g6, "p1", X03, 3)
        x03_6.isRested = true
        const r6 = putOnField(g6, "p1", D_RYUKISHI_F, 1)
        if (e3.kind === "triggered") resolveAction(g6, "p1", x03_6, e3.action)
        resolveAll(g6)
        assert(r6.cardId === D_RYUKISHI_F && x03_6.isRested === true, "F55C-11: カウント6では不発")

        // 非「竜騎士」しかいないときは不発
        const gNo = makeBase(true)
        gNo.players.p1.count = 2
        const x03_no = putOnField(gNo, "p1", X03, 3)
        x03_no.isRested = true
        const oth = putOnField(gNo, "p1", D_OTHER_F, 1)
        if (e3.kind === "triggered") resolveAction(gNo, "p1", x03_no, e3.action)
        resolveAll(gNo)
        assert(oth.cardId === D_OTHER_F && x03_no.isRested === true, "F55C-11: 非「竜騎士」は対象外で不発")

        // 既に裏面（back）は対象外
        const gBack = makeBase(true)
        gBack.players.p1.count = 2
        const x03_b = putOnField(gBack, "p1", X03, 3)
        x03_b.isRested = true
        putOnField(gBack, "p1", D_RYUKISHI_B, 1)
        if (e3.kind === "triggered") resolveAction(gBack, "p1", x03_b, e3.action)
        resolveAll(gBack)
        assert(x03_b.isRested === true, "F55C-11: 既に裏面のスピリットは対象外で不発")
    }
}

try {
    testBS55_TX01()
    testBS55_TX02()
    testBS55_TX03()
    testBS55_TX04()
    testBS55_X03()
    console.log("✅ part2466 完了")
} finally {
    for (const c of DUMMY_CARDS) CARD_DB.delete(c.cardId)
}
