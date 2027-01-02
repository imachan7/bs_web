// smoke パート2455（BS55 u03：F55A-6 burst.alsoOn 3種［BS55-009/023/024］・F55A-11 cantRebirthNexus［BS55-014］・F55A-12 grandwalkerSkillExtraCost［BS55-014］・F55A-13 flashSummonFromTrash 条件＋同名ターン1［BS55-016］・F55A-14 blockCost excludeHand/lifeCoreToTrash/重複不可［BS55-018/023］・F54B-4 拡張 coreRemoveBonus ownAll任意同名ターン1［BS55-024］）
import {
    assert,
    createGame,
    destroySpirit,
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
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"
import { addCount } from "../../server/src/logic/count"
import { flipCard } from "../../server/src/logic/flip"
import { canPayGrandwalkerSkill } from "../../shared/rules/grandwalker"
import { activeFlashSummonFromTrash } from "../../shared/rules/flashSummon"

const BS55_009 = "BS55-009" // ドラグノ巨竜兵
const BS55_014 = "BS55-014" // 黄泉ノ獣ライウンガメ
const BS55_016 = "BS55-016" // 黄泉ノ兵士ヨモツイクサ
const BS55_018 = "BS55-018" // 碧の公爵グリュンワルト
const BS55_023 = "BS55-023" // 黄泉ノ獣ライウンギュウ
const BS55_024 = "BS55-024" // 竜騎士兄弟グリーク＆グラック

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const HAND_IMMUNE_NX = "BS14-082" // 五角形の砦（自分の手札は相手の効果を受けない）
const GREEN_WORLD = "BS53-TX03" // 緑の世界（1色の転醒前ネクサス）
const CREATION_STONE = "BS54-TX03" // 凶虎王の大創界石（創界石ネクサス）

// テスト用の架空カード
const T_RYUJIN_DESTROY_NX = "T2455-RYUJIN-DESTROY-NX"
const T_NON_RYUJIN_DESTROY_NX = "T2455-NON-RYUJIN-DESTROY-NX"
const T_DESTROY_OWN_NX = "T2455-DESTROY-OWN-NX"
const T_MAGIC_DESTROY_NX = "T2455-MAGIC-DESTROY-NX"
const T_OPP_SP_8000_ON_DESTROY = "T2455-OPP-SP-8000-ON-DESTROY"
const T_OPP_NX_ON_DESTROY = "T2455-OPP-NX-ON-DESTROY"
const T_OPP_SP_13000 = "T2455-OPP-SP-13000"
const T_6C_REBIRTH_NX_FRONT = "T2455-6C-REBIRTH-NX-FRONT"
const T_6C_REBIRTH_NX_BACK = "T2455-6C-REBIRTH-NX-BACK"
const T_6C_REBIRTH_SP_FRONT = "T2455-6C-REBIRTH-SP-FRONT"
const T_6C_REBIRTH_SP_BACK = "T2455-6C-REBIRTH-SP-BACK"
const T_6C_GW = "T2455-6C-GW"
const T_1C_GW = "T2455-1C-GW"
const T_IZANAGI_GW = "T2455-IZANAGI-GW"
const T_OPP_ULT = "T2455-OPP-ULT"
const T_KIGEN_PURPLE_ONLY = "T2455-KIGEN-PURPLE-ONLY"
const T_KIGEN_PURPLE_GREEN = "T2455-KIGEN-PURPLE-GREEN"
const T_NON_KIGEN_PURPLE = "T2455-NON-KIGEN-PURPLE"
const T_YAZOKU_SP = "T2455-YAZOKU-SP"
const T_ARMOR_PURPLE_SP = "T2455-ARMOR-PURPLE-SP"
const T_LIFE_GUARD_NX = "T2455-LIFE-GUARD-NX"
const T_SUMMON_EFFECT_SP = "T2455-SUMMON-EFFECT-SP"
const T_RYUKISHI_C5 = "T2455-RYUKISHI-C5"
const T_RYUKISHI_C4 = "T2455-RYUKISHI-C4"
const T_RYUKISHI_REMOVE_TRASH = "T2455-RYUKISHI-REMOVE-TRASH"
const T_NON_RYUKISHI_REMOVE = "T2455-NON-RYUKISHI-REMOVE"

const TEMP_CARDS: CardData[] = [
    {
        cardId: T_RYUJIN_DESTROY_NX,
        name: "テスト竜人ネクサス破壊",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時：相手のネクサス1つを破壊する。",
        effects: [
            {
                id: `${T_RYUJIN_DESTROY_NX}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    },
    {
        cardId: T_NON_RYUJIN_DESTROY_NX,
        name: "テスト非竜人ネクサス破壊",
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
        effect: "召喚時：相手のネクサス1つを破壊する。",
        effects: [
            {
                id: `${T_NON_RYUJIN_DESTROY_NX}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    },
    {
        cardId: T_DESTROY_OWN_NX,
        name: "テスト竜人自分ネクサス破壊",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時：自分のネクサス1つを破壊する。",
        effects: [
            {
                id: `${T_DESTROY_OWN_NX}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", nexus: "only", side: "own", count: 1 },
            },
        ],
    },
    {
        cardId: T_MAGIC_DESTROY_NX,
        name: "テストマジックネクサス破壊",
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
        effect: "フラッシュ：相手のネクサス1つを破壊する。",
        effects: [
            {
                id: `${T_MAGIC_DESTROY_NX}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_SP_8000_ON_DESTROY,
        name: "テスト破壊時ドロー8000",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時：1枚ドローする。",
        effects: [
            {
                id: `${T_OPP_SP_8000_ON_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_NX_ON_DESTROY,
        name: "テスト破壊時ドローネクサス",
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
        effect: "破壊時：1枚ドローする。",
        effects: [
            {
                id: `${T_OPP_NX_ON_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_SP_13000,
        name: "テストBP13000スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 13000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_6C_REBIRTH_NX_FRONT,
        name: "テスト6色転醒前ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "《転醒：カウント5以下》フラッシュで裏返せる。",
        effects: [],
        face: "front",
        backFace: T_6C_REBIRTH_NX_BACK,
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 5,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
    },
    {
        cardId: T_6C_REBIRTH_NX_BACK,
        name: "テスト6色転醒後スピリット",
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
        effects: [],
        face: "back",
        frontFace: T_6C_REBIRTH_NX_FRONT,
        countOnFlip: 1,
    },
    {
        cardId: T_6C_REBIRTH_SP_FRONT,
        name: "テスト6色転醒前スピリット",
        type: "spirit",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: T_6C_REBIRTH_SP_BACK,
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 5,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
    },
    {
        cardId: T_6C_REBIRTH_SP_BACK,
        name: "テスト6色転醒後スピリット2",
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
        effects: [],
        face: "back",
        frontFace: T_6C_REBIRTH_SP_FRONT,
        countOnFlip: 1,
    },
    {
        cardId: T_6C_GW,
        name: "テスト6色創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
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
        effect: "【神技：2】フラッシュ：1枚ドローする。",
        effects: [
            {
                id: `${T_6C_GW}-e1`,
                kind: "activated",
                levels: [1],
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 2 },
                    then: { type: "draw", count: 1 },
                },
            },
        ],
    },
    {
        cardId: T_1C_GW,
        name: "テスト1色創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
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
        effect: "【神技：2】フラッシュ：1枚ドローする。",
        effects: [
            {
                id: `${T_1C_GW}-e1`,
                kind: "activated",
                levels: [1],
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 2 },
                    then: { type: "draw", count: 1 },
                },
            },
        ],
    },
    {
        cardId: T_IZANAGI_GW,
        name: "創界神イザナギ＆イザナミ",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["purple", "green"],
        cost: 2,
        reduction: [],
        family: ["創界神", "神話"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_ULT,
        name: "テスト相手アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_KIGEN_PURPLE_ONLY,
        name: "テスト起幻紫1色",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_KIGEN_PURPLE_GREEN,
        name: "テスト起幻紫緑",
        type: "spirit",
        colors: ["purple", "green"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_NON_KIGEN_PURPLE,
        name: "テスト非起幻紫1色",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["呪鬼"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YAZOKU_SP,
        name: "テスト夜族スピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["夜族"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_ARMOR_PURPLE_SP,
        name: "テスト紫耐性ブロッカー",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【装甲：紫】",
        effects: [
            {
                id: `${T_ARMOR_PURPLE_SP}-e1`,
                kind: "keyword",
                keyword: "armor",
                levels: [1],
                colors: ["purple"],
            },
        ],
    },
    {
        cardId: T_LIFE_GUARD_NX,
        name: "テストライフ減少不可ネクサス",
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
        effect: "自分のライフは減らない。",
        effects: [
            {
                id: `${T_LIFE_GUARD_NX}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "lifeGuard", max: 0 },
            },
        ],
    },
    {
        cardId: T_SUMMON_EFFECT_SP,
        name: "テスト効果召喚スピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時：手札のスピリット1体を召喚する。",
        effects: [
            {
                id: `${T_SUMMON_EFFECT_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" },
            },
        ],
    },
    {
        cardId: T_RYUKISHI_C5,
        name: "テスト竜騎士コスト5",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "アタック時：相手のスピリットのコア1個をリザーブに置く。",
        effects: [
            {
                id: `${T_RYUKISHI_C5}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "removeCores", from: ["spirit"], target: "spread", count: 1, to: "reserve" },
            },
        ],
    },
    {
        cardId: T_RYUKISHI_C4,
        name: "テスト竜騎士コスト4",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RYUKISHI_REMOVE_TRASH,
        name: "テスト竜騎士トラッシュ除去",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "アタック時：相手のスピリットのコア1個をトラッシュに置く。",
        effects: [
            {
                id: `${T_RYUKISHI_REMOVE_TRASH}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "removeCores", from: ["spirit"], target: "spread", count: 1, to: "trash" },
            },
        ],
    },
    {
        cardId: T_NON_RYUKISHI_REMOVE,
        name: "テスト別名除去",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "アタック時：相手のスピリットのコア1個をリザーブに置く。",
        effects: [
            {
                id: `${T_NON_RYUKISHI_REMOVE}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "removeCores", from: ["spirit"], target: "spread", count: 1, to: "reserve" },
            },
        ],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function freshGame(interactive = false): GameState {
    const s = createGame("t2455", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.interactiveTargets = interactive
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.phase = "main"
    s.turn = 2
    s.turnPlayer = "p1"
    return s
}

try {
    // =========================================================================
    // 1. BS55-009 ドラグノ巨竜兵（F55A-6 ownSpiritEffectDestroyedOpponentNexus + バースト + 創界石対象外 + Lv2アタック時）
    // =========================================================================
    console.log("=== 1. BS55-009 ドラグノ巨竜兵 ===")
    {
        // 1a. 系統「竜人」の自分のスピリットの効果で相手のネクサスを破壊 → バースト条件を無視して発動（Q8601）、BP8000以下スピリット1体とネクサス1つを破壊し両方の破壊時効果を封じ、創界石は対象外、無償召喚
        const s = freshGame()
        placeBurst(s, "p1", BS55_009)
        putOnField(s, "p2", T_OPP_NX_ON_DESTROY, 0) // 竜人スピリットの召喚時で破壊されるネクサス1
        putOnField(s, "p2", T_OPP_NX_ON_DESTROY, 0) // 009バーストで破壊されるネクサス2
        putOnField(s, "p2", T_OPP_SP_8000_ON_DESTROY, 1) // 009バーストで破壊されるスピリット（BP8000・破壊時ドロー持ち）
        const stone = putOnField(s, "p2", CREATION_STONE, 0) // 創界石は対象外
        const p2HandBefore = s.players.p2.hand.length
        s.players.p1.hand = [T_RYUJIN_DESTROY_NX]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        assert(err === null, `BS55-009 1a summon: ${err}`)
        applyDeclaredBursts(s)
        assert(s.players.p1.burst === null, "BS55-009 1a: 竜人スピリット効果の相手ネクサス破壊でバースト発動")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS55_009), "BS55-009 1a: 無償召喚された")
        assert(s.players.p2.field.spirits.length === 0, "BS55-009 1a: BP8000以下スピリット破壊")
        assert(s.players.p2.field.nexuses.length === 0, "BS55-009 1a: 相手ネクサス2つとも破壊")
        assert(s.players.p2.field.creationStones.some((cs) => cs.instanceId === stone.instanceId), "BS55-009 1a: 創界石はネクサス破壊対象外")
        // 1つ目のネクサスは通常破壊で1枚ドローするが、009バーストで破壊したスピリットとネクサス2つ目の破壊時ドローは封じられる
        assert(s.players.p2.hand.length === p2HandBefore + 1, `BS55-009 1a: 009破壊分の破壊時効果は発揮しない (hand=${s.players.p2.hand.length})`)
    }
    {
        // 1b. 非竜人スピリット／自分のネクサス破壊／マジック効果では alsoOn 発動しない
        for (const [label, setup] of [
            [
                "非竜人スピリット",
                (s: GameState) => {
                    putOnField(s, "p2", T_OPP_NX_ON_DESTROY, 0)
                    s.players.p1.hand = [T_NON_RYUJIN_DESTROY_NX]
                    handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
                },
            ],
            [
                "自分のネクサス破壊",
                (s: GameState) => {
                    putOnField(s, "p1", T_OPP_NX_ON_DESTROY, 0)
                    s.players.p1.hand = [T_DESTROY_OWN_NX]
                    handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
                },
            ],
            [
                "マジックで相手ネクサス破壊",
                (s: GameState) => {
                    putOnField(s, "p2", T_OPP_NX_ON_DESTROY, 0)
                    s.players.p1.hand = [T_MAGIC_DESTROY_NX]
                    s.phase = "attack"
                    s.isFlashTiming = true
                    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
                },
            ],
        ] as const) {
            const s = freshGame()
            placeBurst(s, "p1", BS55_009)
            setup(s)
            applyDeclaredBursts(s)
            assert(s.players.p1.burst === BS55_009, `BS55-009 1b (${label}): 条件無視発動しない`)
        }
    }
    {
        // 1c. 通常バースト条件（相手のスピリットのアタック後）＋ 創界石のみなら破壊されない
        const s = freshGame()
        s.turnPlayer = "p2"
        s.phase = "attack"
        placeBurst(s, "p1", BS55_009)
        putOnField(s, "p2", T_OPP_SP_8000_ON_DESTROY, 1)
        const stone = putOnField(s, "p2", CREATION_STONE, 0)
        const atk = s.players.p2.field.spirits[0]!
        handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
        applyDeclaredBursts(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS55_009), "BS55-009 1c: 相手スピリットのアタック後でバースト発動＋召喚")
        assert(s.players.p2.field.spirits.length === 0, "BS55-009 1c: アタッカー(BP8000)を破壊")
        assert(s.players.p2.field.creationStones.some((cs) => cs.instanceId === stone.instanceId), "BS55-009 1c: 創界石は破壊されない")
    }
    {
        // 1d. Lv2アタック時：BP12000以下破壊（BP13000は不可・Lv1は不発）
        const s = freshGame()
        s.phase = "attack"
        const sp = putOnField(s, "p1", BS55_009, 3) // Lv2
        const t1 = putOnField(s, "p2", T_OPP_SP_8000_ON_DESTROY, 1)
        const t2 = putOnField(s, "p2", T_OPP_SP_13000, 1)
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === t1.instanceId), "BS55-009 1d: Lv2アタック時でBP8000破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === t2.instanceId), "BS55-009 1d: BP13000は破壊されない")
    }

    // =========================================================================
    // 2. BS55-014 黄泉ノ獣ライウンガメ（ソウルコア耐性＋アタック不可・F55A-11 cantRebirthNexus・F55A-12 grandwalkerSkillExtraCost）
    // =========================================================================
    console.log("=== 2. BS55-014 黄泉ノ獣ライウンガメ ===")
    {
        // 2a. ソウルコアが乗っている間：アタック不可＆相手の効果を受けない／外すとアタック可＆破壊される
        const s = freshGame()
        s.phase = "attack"
        const kame = putOnField(s, "p1", BS55_014, 1)
        const oppSrc = putOnField(s, "p2", VANILLA, 1)
        s.players.p1.soulCore = { zone: "instance", instanceId: kame.instanceId }
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: kame.instanceId })
        assert(atkErr !== null, "BS55-014 2a: ソウルコアありではアタックできない")
        resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === kame.instanceId), "BS55-014 2a: ソウルコアありで相手の効果を受けない")

        // ソウルコアを外す → アタック可能・相手の効果で破壊される
        s.players.p1.soulCore = { zone: "reserve" }
        const atkOk = handleAction(s, "p1", { type: "attack", instanceId: kame.instanceId })
        assert(atkOk === null, `BS55-014 2a: ソウルコアなしでアタック可能 (${atkOk})`)
        resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === kame.instanceId), "BS55-014 2a: ソウルコアなしで相手の効果を受ける")
    }
    {
        // 2b. F55A-11 cantRebirthNexus：お互いの6色転醒前ネクサスは《転醒》も裏返す効果も不可。1色転醒前ネクサス・6色転醒前スピリットは裏返せる
        const s = freshGame()
        s.phase = "attack"
        s.isFlashTiming = true
        const kame = putOnField(s, "p1", BS55_014, 1)
        const nx6Own = putOnField(s, "p1", T_6C_REBIRTH_NX_FRONT, 1)
        const nx6Opp = putOnField(s, "p2", T_6C_REBIRTH_NX_FRONT, 1)
        const nx1Opp = putOnField(s, "p2", GREEN_WORLD, 1)
        const sp6Opp = putOnField(s, "p2", T_6C_REBIRTH_SP_FRONT, 1)

        // 効果による裏返し（flipCard / flip）
        assert(!flipCard(s, "p1", nx6Own), "BS55-014 2b: 自分の6色転醒前ネクサスは裏返せない")
        assert(!flipCard(s, "p2", nx6Opp), "BS55-014 2b: 相手の6色転醒前ネクサスは裏返せない")
        // 《転醒》起動も不可
        const rebErr = handleAction(s, "p2", { type: "rebirthFlash", instanceId: nx6Opp.instanceId })
        assert(rebErr !== null, "BS55-014 2b: 6色転醒前ネクサスの《転醒》も不可")
        // 1色転醒前ネクサス・6色転醒前スピリットは裏返せる
        assert(flipCard(s, "p2", nx1Opp), "BS55-014 2b: 1色の転醒前ネクサスは裏返せる")
        assert(flipCard(s, "p2", sp6Opp), "BS55-014 2b: 6色の転醒前スピリットは裏返せる")
        // BS55-014 が場を離れたら6色転醒前ネクサスも裏返せる
        destroySpirit(s, "p1", kame.instanceId)
        assert(flipCard(s, "p2", nx6Opp), "BS55-014 2b: BS55-014退場後は6色転醒前ネクサスを裏返せる")
    }
    {
        // 2c. F55A-12 grandwalkerSkillExtraCost：お互いの6色創界神の【神技】にフィールド/リザーブのコア4個→トラッシュを要求（1色創界神は対象外）
        const s = freshGame()
        s.phase = "attack"
        putOnField(s, "p1", BS55_014, 1)
        const p1Atk = putOnField(s, "p1", VANILLA, 1)
        const gw6Opp = putOnField(s, "p2", T_6C_GW, 4)
        const gw1Opp = putOnField(s, "p2", T_1C_GW, 4)
        handleAction(s, "p1", { type: "attack", instanceId: p1Atk.instanceId })
        // p2 のフィールド/リザーブ合計を 3 個にする → 6色創界神の【神技】不可、1色創界神の【神技】可
        s.players.p2.reserve = 2
        putOnField(s, "p2", VANILLA, 1) // 合計 3 個
        assert(!canPayGrandwalkerSkill(s, "p2", gw6Opp, 2), "BS55-014 2c: コア3個では6色創界神の【神技】不可")
        assert(canPayGrandwalkerSkill(s, "p2", gw1Opp, 2), "BS55-014 2c: 1色創界神の【神技】は4個不要")
        // p2 のリザーブを 4 個に増やす → 6色創界神の【神技】発動でき、4個がトラッシュへ移動する
        s.players.p2.reserve = 4
        const trashBefore = s.players.p2.trashCores
        const handBefore = s.players.p2.hand.length
        const err = handleAction(s, "p2", { type: "activateAbility", instanceId: gw6Opp.instanceId, effectId: `${T_6C_GW}-e1` })
        assert(err === null, `BS55-014 2c: コア5個(リザ4+場1)で6色創界神【神技】発動 (${err})`)
        assert(gw6Opp.cores === 2, `BS55-014 2c: 創界神のコア2個がボイドへ (cores=${gw6Opp.cores})`)
        assert(s.players.p2.trashCores === trashBefore + 4, `BS55-014 2c: 追加4個がトラッシュへ (trash=${s.players.p2.trashCores})`)
        assert(s.players.p2.hand.length === handBefore + 1, "BS55-014 2c: 【神技】本体のドローが解決")
        {
            // 対話時：追加の4個をどこから払うか選んだあと、【神技】本体も解決する
            const si = freshGame(true)
            si.phase = "attack"
            putOnField(si, "p1", BS55_014, 1)
            const atk = putOnField(si, "p1", VANILLA, 1)
            const gw = putOnField(si, "p2", T_6C_GW, 4)
            const payer = putOnField(si, "p2", VANILLA, 3)
            si.players.p2.reserve = 2
            handleAction(si, "p1", { type: "attack", instanceId: atk.instanceId })
            const before = { hand: si.players.p2.hand.length, trash: si.players.p2.trashCores }
            const e1 = handleAction(si, "p2", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${T_6C_GW}-e1` })
            assert(e1 === null, `BS55-014 2c(対話): 【神技】を宣言できる (${e1})`)
            for (let i = 0; i < 12 && si.pendingChoice !== null; i++) {
                const pc = si.pendingChoice
                const ans = pc.kind === "option" ? { option: pc.options![0]! } : pc.kind === "target" ? { instanceId: pc.candidates![0]! } : {}
                const e2 = handleAction(si, pc.pid, { type: "resolveChoice", ...ans })
                assert(e2 === null, `BS55-014 2c(対話): ${pc.kind} に答えられる (${e2})`)
                if (e2 !== null) break
            }
            assert(si.pendingChoice === null, "BS55-014 2c(対話): 選択が全部終わる")
            assert(si.players.p2.trashCores === before.trash + 4, `BS55-014 2c(対話): 追加4個がトラッシュへ (${si.players.p2.trashCores - before.trash})`)
            assert(payer.cores + si.players.p2.reserve === 1, `BS55-014 2c(対話): 場とリザーブの合計5個から4個を払った (${payer.cores + si.players.p2.reserve})`)
            assert(si.players.p2.hand.length === before.hand + 1, "BS55-014 2c(対話): 【神技】本体も解決する")
        }

        // 自分の6色創界神にも掛かる（お互い）
        const gw6Own = putOnField(s, "p1", T_6C_GW, 4)
        s.players.p1.reserve = 1 // 場2(BS55-014+VANILLA) + リザ1 = 3 < 4
        assert(!canPayGrandwalkerSkill(s, "p1", gw6Own, 2), "BS55-014 2c: 自分の6色創界神にも4個要求が掛かる")
        // 【転神】には掛からない（forTenshin = true）
        assert(canPayGrandwalkerSkill(s, "p1", gw6Own, 2, undefined, undefined, true), "BS55-014 2c: 【転神】には追加コストは掛からない")
    }

    // =========================================================================
    // 3. BS55-016 黄泉ノ兵士ヨモツイクサ（F55A-13 flashSummonFromTrash 条件＋同名ターン1・召喚時 効果召喚分岐）
    // =========================================================================
    console.log("=== 3. BS55-016 黄泉ノ兵士ヨモツイクサ ===")
    {
        // 3a. トラッシュからのフラッシュ召喚：創界神イザナギ＆イザナミありで可・なしで不可・同名ターン1回（Q8608）・効果召喚分岐でアルティメット1体のコア2個除去
        const s = freshGame()
        s.phase = "attack"
        s.isFlashTiming = true
        s.players.p1.trashCards = [BS55_016, BS55_016]
        assert(activeFlashSummonFromTrash(s, "p1", BS55_016) === null, "BS55-016 3a: イザナギ＆イザナミなしではトラッシュ召喚不可")

        putOnField(s, "p1", T_IZANAGI_GW, 1)
        const oppUlt = putOnField(s, "p2", T_OPP_ULT, 3)
        assert(activeFlashSummonFromTrash(s, "p1", BS55_016) !== null, "BS55-016 3a: イザナギ＆イザナミありでトラッシュ召喚可")

        const err1 = handleAction(s, "p1", { type: "summonFromTrash", trashIndex: 0, paySources: [] })
        assert(err1 === null, `BS55-016 3a: 1体目のトラッシュ召喚成功 (${err1})`)
        assert(oppUlt.cores === 1, `BS55-016 3a: 効果召喚分岐で相手アルティメット1体のコア2個除去 (cores=${oppUlt.cores})`)
        // 同名ターン1回：2体目は同一ターン不可（Q8608）
        assert(activeFlashSummonFromTrash(s, "p1", BS55_016) === null, "BS55-016 3a: 同名ターン1回で2体目は同一ターン不可")
        // 次のターンは再び可
        runTurnStart(s)
        s.phase = "attack"
        s.isFlashTiming = true
        assert(activeFlashSummonFromTrash(s, "p1", BS55_016) !== null, "BS55-016 3a: 相手ターンのアタックステップでは再び召喚可")
    }
    {
        // 3b. 通常召喚（手札から）：相手のスピリットのコア1個のみ（アルティメットは対象外）
        const s = freshGame()
        const oppUlt = putOnField(s, "p2", T_OPP_ULT, 3)
        const oppSp = putOnField(s, "p2", VANILLA, 3)
        s.players.p1.hand = [BS55_016]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        assert(err === null, `BS55-016 3b: 通常召喚 (${err})`)
        assert(oppUlt.cores === 3, "BS55-016 3b: 通常召喚ではアルティメットから取れない")
        assert(oppSp.cores === 2, `BS55-016 3b: 通常召喚では相手スピリットから1個除去 (cores=${oppSp.cores})`)
    }

    // =========================================================================
    // 4. BS55-018 碧の公爵グリュンワルト（召喚時 手札起幻紫1色除外→2枚につき1枚ハンデス・F55A-14 excludeHand＋重複不可＋カウント3以上＋手札耐性）
    // =========================================================================
    console.log("=== 4. BS55-018 碧の公爵グリュンワルト ===")
    {
        // 4a. 召喚時：手札の起幻紫1色のみ除外（紫緑・非起幻は除外しない）、4枚除外で相手手札2枚をランダム破棄
        const s = freshGame()
        s.players.p1.hand = [
            BS55_018,
            T_KIGEN_PURPLE_ONLY,
            T_KIGEN_PURPLE_ONLY,
            T_KIGEN_PURPLE_ONLY,
            T_KIGEN_PURPLE_ONLY,
            T_KIGEN_PURPLE_GREEN,
            T_NON_KIGEN_PURPLE,
        ]
        s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        assert(err === null, `BS55-018 4a: summon (${err})`)
        assert(s.players.p1.excludedCards.length === 4, `BS55-018 4a: 起幻紫1色の4枚だけ除外 (excluded=${s.players.p1.excludedCards.length})`)
        assert(s.players.p1.hand.length === 2, `BS55-018 4a: 多色と非起幻の2枚は手札に残る (hand=${s.players.p1.hand.length})`)
        assert(s.players.p2.hand.length === 1 && s.players.p2.trashCards.length === 2, `BS55-018 4a: 除外4枚÷2=2枚ハンデス (p2hand=${s.players.p2.hand.length})`)
    }
    {
        // 4b. Lv2・夜族アタック時：カウント0で1枚除外、2体いても重複不可（1枚のまま）、紫耐性ブロッカーも除外必須（Q8610）、手札0ではブロック不可
        const s = freshGame()
        s.phase = "attack"
        putOnField(s, "p1", BS55_018, 3) // Lv2（1体目）
        putOnField(s, "p1", BS55_018, 3) // Lv2（2体目：重複不可の確認）
        const yazoku = putOnField(s, "p1", T_YAZOKU_SP, 1)
        const blocker = putOnField(s, "p2", T_ARMOR_PURPLE_SP, 1) // 【装甲：紫】持ち（Q8610）
        s.players.p2.hand = []
        handleAction(s, "p1", { type: "attack", instanceId: yazoku.instanceId })
        s.isFlashTiming = false
        const noHandErr = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(noHandErr !== null, "BS55-018 4b: 手札0では【装甲：紫】でもブロック不可（Q8610）")

        // 手札2枚ある状態でブロック → 重複不可なので1枚だけ除外される
        s.players.p2.hand = [VANILLA, VANILLA]
        const blkOk = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(blkOk === null, `BS55-018 4b: 手札を除外してブロック成功 (${blkOk})`)
        assert(s.players.p2.excludedCards.length === 1, `BS55-018 4b: 重複不可で1枚だけ除外 (excluded=${s.players.p2.excludedCards.length})`)
        assert(s.players.p2.hand.length === 1, "BS55-018 4b: 残り手札1枚")
    }
    {
        // 4c. カウント3以上で+1枚（計2枚除外）＆ 対話モードで除外する手札を選択
        const s = freshGame(true)
        s.phase = "attack"
        addCount(s, "p1", 3)
        putOnField(s, "p1", BS55_018, 3)
        const yazoku = putOnField(s, "p1", T_YAZOKU_SP, 1)
        const blocker = putOnField(s, "p2", VANILLA, 1)
        s.players.p2.hand = [VANILLA] // 1枚だけでは足りない
        handleAction(s, "p1", { type: "attack", instanceId: yazoku.instanceId })
        s.isFlashTiming = false
        assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BS55-018 4c: カウント3以上は手札1枚ではブロック不可")

        s.players.p2.hand = [VANILLA, T_KIGEN_PURPLE_ONLY, T_NON_KIGEN_PURPLE]
        const blkAsk = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(blkAsk === null && s.pendingChoice?.kind === "card", "BS55-018 4c: 対話モードで除外する手札1枚目の選択待ちが立つ")
        handleAction(s, "p2", { type: "resolveChoice", cardIndex: 1 })
        assert(s.pendingChoice?.kind === "card", "BS55-018 4c: 2枚目の選択待ちが立つ")
        handleAction(s, "p2", { type: "resolveChoice", cardIndex: 2 })
        assert(s.pendingChoice === null, "BS55-018 4c: 2枚選び終えてブロック完了")
        assert(s.players.p2.excludedCards.includes(T_KIGEN_PURPLE_ONLY) && s.players.p2.excludedCards.includes(T_NON_KIGEN_PURPLE), "BS55-018 4c: 選んだ2枚がゲームから除外された")
        assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VANILLA, "BS55-018 4c: 選ばなかった1枚が手札に残る")
    }
    {
        // 4d. 相手の手札が効果を受けないとき（Q8611）：除外できずブロックできない
        const s = freshGame()
        s.phase = "attack"
        putOnField(s, "p1", BS55_018, 3)
        const yazoku = putOnField(s, "p1", T_YAZOKU_SP, 1)
        const blocker = putOnField(s, "p2", VANILLA, 1)
        putOnField(s, "p2", HAND_IMMUNE_NX, 0) // 五角形の砦：自分の手札は相手の効果を受けない
        s.players.p2.hand = [VANILLA, VANILLA]
        handleAction(s, "p1", { type: "attack", instanceId: yazoku.instanceId })
        s.isFlashTiming = false
        assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BS55-018 4d: 手札耐性があると除外できずブロック不可（Q8611）")
    }

    // =========================================================================
    // 5. BS55-023 黄泉ノ獣ライウンギュウ（F55A-6 ownSpiritSummonedByEffect + バースト + F55A-14 lifeCoreToTrash）
    // =========================================================================
    console.log("=== 5. BS55-023 黄泉ノ獣ライウンギュウ ===")
    {
        // 5a. 自分のスピリットが通常召喚では発動せず、効果召喚で条件無視発動（Q8626）→ 相手フィールドのコア3個除去＋無償召喚
        const s = freshGame()
        placeBurst(s, "p1", BS55_023)
        const oppSp = putOnField(s, "p2", VANILLA, 4)
        s.players.p1.hand = [T_SUMMON_EFFECT_SP, VANILLA]
        // T_SUMMON_EFFECT_SP を通常召喚 → その召喚時効果で VANILLA を効果召喚 → 023 が条件無視発動！
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        assert(err === null, `BS55-023 5a: summon (${err})`)
        applyDeclaredBursts(s)
        assert(s.players.p1.burst === null, "BS55-023 5a: 自分のスピリットの効果召喚で条件無視発動（Q8626）")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS55_023), "BS55-023 5a: 無償召喚された")
        assert(oppSp.cores === 1, `BS55-023 5a: 相手フィールドのコア3個をリザーブへ (cores=${oppSp.cores})`)
    }
    {
        // 5b. 通常召喚だけでは発動しない
        const s = freshGame()
        placeBurst(s, "p1", BS55_023)
        s.players.p1.hand = [VANILLA]
        handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        applyDeclaredBursts(s)
        assert(s.players.p1.burst === BS55_023, "BS55-023 5b: 通常召喚では発動しない")
    }
    {
        // 5c. Lv2アタック時：ライフのコア2個をトラッシュへ（紫耐性貫通 Q8628・ライフ減少不可でブロック不可 Q8629・ライフ1ではブロック不可）
        const s = freshGame()
        s.phase = "attack"
        const gyu = putOnField(s, "p1", BS55_023, 3) // Lv2
        const blocker = putOnField(s, "p2", T_ARMOR_PURPLE_SP, 1) // 【装甲：紫】（Q8628）
        s.players.p2.life = 1
        handleAction(s, "p1", { type: "attack", instanceId: gyu.instanceId })
        s.isFlashTiming = false
        assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BS55-023 5c: ライフ1ではブロック不可")

        // ライフ減少不可があるとライフ5でもブロック不可（Q8629）
        s.players.p2.life = 5
        const guard = putOnField(s, "p2", T_LIFE_GUARD_NX, 0)
        assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BS55-023 5c: ライフ減少不可でブロック不可（Q8629）")

        // ライフ減少不可を外すと【装甲：紫】でもライフ2個をトラッシュに置いてブロック
        s.players.p2.field.nexuses = s.players.p2.field.nexuses.filter((n) => n.instanceId !== guard.instanceId)
        const trashBefore = s.players.p2.trashCores
        const blkOk = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(blkOk === null, `BS55-023 5c: ライフ2個をトラッシュに置いてブロック成功 (${blkOk})`)
        assert(s.players.p2.life === 3, `BS55-023 5c: ライフが5→3に減少 (life=${s.players.p2.life})`)
        assert(s.players.p2.trashCores === trashBefore + 2, `BS55-023 5c: 減った2個はトラッシュへ (trash=${s.players.p2.trashCores})`)
    }

    // =========================================================================
    // 6. BS55-024 竜騎士兄弟グリーク＆グラック（F55A-6 ownSpiritSummoned filter + F54B-4 拡張 coreRemoveBonus 任意・同名ターン1）
    // =========================================================================
    console.log("=== 6. BS55-024 竜騎士兄弟グリーク＆グラック ===")
    {
        // 6a. コスト4の竜騎士では発動せず、コスト5以上の竜騎士召喚で条件無視発動（Q8632）→ 相手フィールドのコア2個除去＋無償召喚
        const s = freshGame()
        s.players.p1.reserve = 20
        placeBurst(s, "p1", BS55_024)
        const oppSp = putOnField(s, "p2", VANILLA, 4)
        s.players.p1.hand = [T_RYUKISHI_C4, T_RYUKISHI_C5]
        handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        applyDeclaredBursts(s)
        assert(s.players.p1.burst === BS55_024, "BS55-024 6a: コスト4の竜騎士では発動しない")

        handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
        applyDeclaredBursts(s)
        assert(s.players.p1.burst === null, "BS55-024 6a: コスト5以上の竜騎士召喚で条件無視発動（Q8632）")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS55_024), "BS55-024 6a: 無償召喚された")
        assert(oppSp.cores === 2, `BS55-024 6a: 相手フィールドのコア2個をリザーブへ (cores=${oppSp.cores})`)
    }
    {
        // 6b. F54B-4 拡張（対話）：自分のアタックステップで竜騎士のコア除去→断ればターン1回を消費しない（Q8633）→2回目で「使う」を選べば+1（トラッシュ行きにも対応）→3回目は同名ターン1で出ない
        const s = freshGame(true)
        s.phase = "attack"
        putOnField(s, "p1", BS55_024, 1)
        putOnField(s, "p1", BS55_024, 1) // 2体いても同名で1回
        const rk1 = putOnField(s, "p1", T_RYUKISHI_C5, 1)
        const rk2 = putOnField(s, "p1", T_RYUKISHI_REMOVE_TRASH, 1)
        const rk3 = putOnField(s, "p1", T_RYUKISHI_C5, 1)
        const oppSp = putOnField(s, "p2", VANILLA, 10)

        // 1回目のアタック：使わないを選ぶ → 基本の1個だけ除去・ターン1回未消費
        handleAction(s, "p1", { type: "attack", instanceId: rk1.instanceId })
        assert(Boolean(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("使わない")), "BS55-024 6b: 1回目で任意確認が出る")
        handleAction(s, "p1", { type: "resolveChoice", option: "使わない" })
        assert(oppSp.cores === 9, `BS55-024 6b: 使わなければ+0で1個だけ除去 (cores=${oppSp.cores})`)
        // バトル終了
        s.battle = null

        // 2回目のアタック（トラッシュ送り）：まだ使えるので確認が出る → 使う（+1個） → 2個トラッシュへ
        const p2TrashBefore = s.players.p2.trashCores
        handleAction(s, "p1", { type: "attack", instanceId: rk2.instanceId })
        assert(Boolean(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("使う"))), "BS55-024 6b: 断った後はターン1回未消費で再び確認が出る（Q8633）")
        handleAction(s, "p1", { type: "resolveChoice", option: "使う（+1個）" })
        assert(oppSp.cores === 7, `BS55-024 6b: 使う(+1)でトラッシュ除去が1→2個に増加 (cores=${oppSp.cores})`)
        assert(s.players.p2.trashCores === p2TrashBefore + 2, "BS55-024 6b: トラッシュ行きも+1対象")
        s.battle = null

        // 3回目のアタック：同名ターン1回を消費済みなので確認が出ず基本の1個だけ除去
        handleAction(s, "p1", { type: "attack", instanceId: rk3.instanceId })
        assert(s.pendingChoice === null, "BS55-024 6b: 同名ターン1回消費済みなので2体目がいても確認は出ない")
        assert(oppSp.cores === 6, `BS55-024 6b: 3回目は基本の1個だけ除去 (cores=${oppSp.cores})`)
    }
    {
        // 6c. 非竜騎士のコア除去・メインステップでは +1 されない
        const s = freshGame()
        s.phase = "attack"
        putOnField(s, "p1", BS55_024, 1)
        const nonRk = putOnField(s, "p1", T_NON_RYUKISHI_REMOVE, 1)
        const oppSp = putOnField(s, "p2", VANILLA, 5)
        handleAction(s, "p1", { type: "attack", instanceId: nonRk.instanceId })
        assert(oppSp.cores === 4, `BS55-024 6c: 非竜騎士のコア除去には+1されない (cores=${oppSp.cores})`)
    }

    console.log("✅ part2455 全項目通過")
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}
