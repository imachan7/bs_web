// BS55 u13（BS55-TCP10表裏・BS55-X01・BS55-X02・BS55-XX02・BS55-XX03＋F55C-3後半・F55C-5・F55C-15・F55C-16＋removeOneOfAnyType創界神・上限）のスモークテスト
import {
    act,
    assert,
    createGame,
    placeBurst,
    putOnField,
    summary,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveBp } from "../../shared/rules"
import type { CardData } from "../../server/src/type"

// テスト用架空カード（本物と同じ必須欄を全部書く）
const TEST_YELLOW_COST2: CardData = {
    cardId: "TEST_BS55U13_Y2",
    name: "テスト黄軽減2",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: ["yellow", "yellow"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_WY_COST2: CardData = {
    cardId: "TEST_BS55U13_WY2",
    name: "テスト白黄軽減",
    type: "spirit",
    colors: ["white", "yellow"],
    cost: 4,
    reduction: ["white", "yellow"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_RED_VANILLA: CardData = {
    cardId: "TEST_BS55U13_R1",
    name: "テスト赤スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_KIGEN_COST3: CardData = {
    cardId: "TEST_BS55U13_KG3",
    name: "テスト起幻3",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_CANT_BOUNCE_LEAVE: CardData = {
    cardId: "TEST_BS55U13_CBL",
    name: "テスト戻らず離れ誘発",
    type: "spirit",
    colors: ["green"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "このスピリットは手札に戻らない。離れるとき1ドロー。",
    effects: [
        { id: "TEST_BS55U13_CBL-e1", kind: "globalConstraint", levels: [1], constraint: { type: "cantBounce", to: ["hand"] } },
        { id: "TEST_BS55U13_CBL-e2", kind: "triggered", trigger: "onLeaveField", levels: [1], optional: false, action: { type: "draw", count: 1 } },
    ],
}
const TEST_GUARD_ALL_SPIRITS: CardData = {
    cardId: "TEST_BS55U13_GAS",
    name: "テスト全体バウンス防御",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "スピリットすべては手札に戻らない。",
    effects: [
        { id: "TEST_BS55U13_GAS-e1", kind: "globalConstraint", levels: [1], constraint: { type: "cantBounce", to: ["hand"] } },
    ],
}
const TEST_EFFECT_SPIRIT: CardData = {
    cardId: "TEST_BS55U13_EFS",
    name: "テスト継続誘発スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "このスピリットはBP+2000。アタック時1ドロー。ブロック時1ドロー。",
    effects: [
        { id: "TEST_BS55U13_EFS-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 2000 } },
        { id: "TEST_BS55U13_EFS-e2", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } },
        { id: "TEST_BS55U13_EFS-e3", kind: "triggered", trigger: "onBlock", levels: [1], optional: false, action: { type: "draw", count: 1 } },
    ],
}
const TEST_NEXUS_CANT_BOUNCE_LEAVE: CardData = {
    cardId: "TEST_BS55U13_NCBL",
    name: "テスト戻らず離れ誘発ネクサス",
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
    effect: "このネクサスは相手の効果で手札に戻らない。離れるとき1ドロー。",
    effects: [
        { id: "TEST_BS55U13_NCBL-e1", kind: "globalConstraint", levels: [1], constraint: { type: "ownNexusIndestructible", alsoBounce: true, selfOnly: true } },
        { id: "TEST_BS55U13_NCBL-e2", kind: "triggered", trigger: "onLeaveField", levels: [1], optional: false, action: { type: "draw", count: 1 } },
    ],
}
const TEST_NEXUS_GUARD_ALL: CardData = {
    cardId: "TEST_BS55U13_NGA",
    name: "テスト全ネクサスバウンス防御",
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
    effect: "自分のネクサスすべては相手の効果で手札に戻らない。",
    effects: [
        { id: "TEST_BS55U13_NGA-e1", kind: "globalConstraint", levels: [1], constraint: { type: "ownNexusIndestructible", alsoBounce: true } },
    ],
}
const TEST_NEXUS_CONT_TRIG: CardData = {
    cardId: "TEST_BS55U13_NCT",
    name: "テスト継続誘発ネクサス",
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
    effect: "自分のスピリットすべてはBP+2000。自分のスタートステップ開始時1ドロー。",
    effects: [
        { id: "TEST_BS55U13_NCT-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", amount: 2000 } },
        { id: "TEST_BS55U13_NCT-e2", kind: "step", step: "start", turn: "own", levels: [1], action: { type: "draw", count: 1 } },
    ],
}
const TEST_HEAVY_ARMOR_W: CardData = {
    cardId: "TEST_BS55U13_HAW",
    name: "テスト重装甲白",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【重装甲：白】",
    effects: [{ id: "TEST_BS55U13_HAW-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["white"] }],
}
const TEST_TIMED_BOUNCE_GUARD: CardData = {
    cardId: "TEST_BS55U13_TBG",
    name: "テスト時限バウンス耐性",
    type: "magic",
    colors: ["white"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "メイン：このターンの間、自分のスピリットすべては相手の効果で手札に戻らない。",
    effects: [
        {
            id: "TEST_BS55U13_TBG-e1",
            kind: "magic",
            timing: "main",
            action: { type: "timedEffect", duration: "turn", side: "own", all: true, content: [{ type: "effectUnbounceable", by: "opponent", to: ["hand"] }] },
        },
    ],
}
const TEST_CORE_PROTECT: CardData = {
    cardId: "TEST_BS55U13_CP",
    name: "テストコア除去耐性ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "自分のスピリットのコアは取り除けない。",
    effects: [
        {
            id: "TEST_BS55U13_CP-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "coresProtected", side: "own", by: "any", causes: ["effect", "cost", "player"], to: "reserve" },
        },
    ],
}
const TEST_LIFE_BURN_MAGIC: CardData = {
    cardId: "TEST_BS55U13_LBM",
    name: "テストライフバーン",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：相手のライフのコア1個をリザーブに置く。",
    effects: [{ id: "TEST_BS55U13_LBM-e1", kind: "magic", timing: "flash", action: { type: "lifeCrush", dest: "reserve", count: 1 } }],
}
const TEST_DESTROY_MAGIC: CardData = {
    cardId: "TEST_BS55U13_DM",
    name: "テスト破壊マジック",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：相手のスピリット1体を破壊する。",
    effects: [{ id: "TEST_BS55U13_DM-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
}
const TEST_NEXUS_DESTROY_ATTACK: CardData = {
    cardId: "TEST_BS55U13_NDA",
    name: "テスト破壊ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『自分のメインステップ』起動：相手のスピリット1体を破壊する。",
    effects: [
        {
            id: "TEST_BS55U13_NDA-e1",
            kind: "activated",
            timing: "main",
            levels: [1],
            action: { type: "destroy", count: 1 },
        },
    ],
}
const TEST_BP13000_ONDESTROY: CardData = {
    cardId: "TEST_BS55U13_BP13",
    name: "テストBP13000破壊時",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["竜人"],
    levels: [{ level: 1, cores: 1, bp: 13000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "破壊時1ドロー",
    effects: [{ id: "TEST_BS55U13_BP13-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
}
const TEST_BP14000: CardData = {
    cardId: "TEST_BS55U13_BP14",
    name: "テストBP14000",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["竜人"],
    levels: [{ level: 1, cores: 1, bp: 14000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_PLAIN_NEXUS: CardData = {
    cardId: "TEST_BS55U13_NX",
    name: "テスト通常ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_GW_6COLOR: CardData = {
    cardId: "TEST_BS55U13_GW6",
    name: "テスト6色創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    oracle: { targets: [], limit: null },
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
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
}
const TEST_GW_5COLOR: CardData = {
    cardId: "TEST_BS55U13_GW5",
    name: "テスト5色創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    oracle: { targets: [], limit: null },
    colors: ["red", "purple", "green", "white", "yellow"],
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
}
const TEST_GW_KIGEN: CardData = {
    cardId: "TEST_BS55U13_GWK",
    name: "テスト起幻創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    oracle: { targets: [], limit: null },
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: ["創界神", "起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_CREATION_STONE: CardData = {
    cardId: "TEST_BS55U13_CS",
    name: "テスト創界石",
    type: "nexus",
    nexusKind: "creationStone",
    unseal: { on: "lifeReduced", side: "both" },
    colors: ["red"],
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
}
const TEST_HAOU_CARD: CardData = {
    cardId: "TEST_BS55U13_HAOU",
    name: "テスト覇皇",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["覇皇"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_YUSHO_CARD: CardData = {
    cardId: "TEST_BS55U13_YUSHO",
    name: "テスト雄将",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["雄将"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_NO_SUMMON: CardData = {
    cardId: "TEST_BS55U13_NOSUM",
    name: "テスト召喚不可ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "お互い、効果でスピリットカードを召喚できない。",
    effects: [
        {
            id: "TEST_BS55U13_NOSUM-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "noFreeSummonByEffect", kinds: ["spirit"], burst: "banned" },
        },
    ],
}
const TEST_BURST_DRAW: CardData = {
    cardId: "TEST_BS55U13_BDRAW",
    name: "テストドローバースト",
    type: "magic",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【バースト：自分のライフ減少後】自分はデッキから2枚ドローする。",
    effects: [{ id: "TEST_BS55U13_BDRAW-e1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 2 } }],
}
const TEST_BURST_DISCARD_MAGIC: CardData = {
    cardId: "TEST_BS55U13_BDISC",
    name: "テストバースト破棄マジック",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "メイン：相手のバースト1つを破棄する。",
    effects: [{ id: "TEST_BS55U13_BDISC-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "opponent", count: 1 } }],
}
const TEST_BURST_TO_HAND_MAGIC: CardData = {
    cardId: "TEST_BS55U13_BHAND",
    name: "テストバースト手札戻し",
    type: "magic",
    colors: ["white"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "メイン：相手のバースト1つを手札に戻す。",
    effects: [{ id: "TEST_BS55U13_BHAND-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "opponent", count: 1, dest: "hand" } }],
}
const TEST_BURST_TO_DECK_MAGIC: CardData = {
    cardId: "TEST_BS55U13_BDECK",
    name: "テストバーストデッキ戻し",
    type: "magic",
    colors: ["white"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "メイン：相手のスピリット/ネクサス/バーストすべてをデッキの下に戻す。",
    effects: [{ id: "TEST_BS55U13_BDECK-e1", kind: "magic", timing: "main", action: { type: "return", to: "deckBottom", count: 1, all: true, includeBurst: true } }],
}
const TEST_GREEN_BLUE_COST: CardData = {
    cardId: "TEST_BS55U13_GB",
    name: "テスト緑軽減",
    type: "spirit",
    colors: ["green"],
    cost: 3,
    reduction: ["green"],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_PURPLE_COST: CardData = {
    cardId: "TEST_BS55U13_PU",
    name: "テスト紫軽減",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    reduction: ["purple"],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_IMMUNE_NO_BURST: CardData = {
    cardId: "TEST_BS55U13_INB",
    name: "テスト耐性バースト止め",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "このスピリットは相手の効果を受けない。相手はバーストを発動できない。",
    effects: [
        { id: "TEST_BS55U13_INB-e1", kind: "constraint", levels: [1], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] } },
        { id: "TEST_BS55U13_INB-e2", kind: "globalConstraint", levels: [1], constraint: { type: "noBurstActivation" } },
    ],
}
const TEST_TIMED_BURST_STOP_COMPOUND: CardData = {
    cardId: "TEST_BS55U13_TBSC",
    name: "テスト時限バースト止め複合",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "メイン：このターンの間、相手はバーストを発動できず、自分は1枚ドローする。",
    effects: [
        {
            id: "TEST_BS55U13_TBSC-e1",
            kind: "magic",
            timing: "main",
            action: {
                type: "sequence",
                actions: [
                    { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "noBurstActivation" } }] },
                    { type: "draw", count: 1 },
                ],
            },
        },
    ],
}
const TEST_PAY_BURST_STOP: CardData = {
    cardId: "TEST_BS55U13_PBS",
    name: "テスト支払いバースト止め",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "メイン：自分のリザーブのコア1個をトラッシュに置くことで、このターンの間、相手はバーストを発動できない。",
    effects: [
        {
            id: "TEST_BS55U13_PBS-e1",
            kind: "magic",
            timing: "main",
            action: {
                type: "pay",
                cost: { type: "removeCores", side: "own", from: ["reserve"], to: "trash", target: "spread", count: 1 },
                then: { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "noBurstActivation" } }] },
            },
        },
    ],
}

for (const c of [
    TEST_YELLOW_COST2,
    TEST_WY_COST2,
    TEST_RED_VANILLA,
    TEST_KIGEN_COST3,
    TEST_CANT_BOUNCE_LEAVE,
    TEST_GUARD_ALL_SPIRITS,
    TEST_EFFECT_SPIRIT,
    TEST_NEXUS_CANT_BOUNCE_LEAVE,
    TEST_NEXUS_GUARD_ALL,
    TEST_NEXUS_CONT_TRIG,
    TEST_HEAVY_ARMOR_W,
    TEST_TIMED_BOUNCE_GUARD,
    TEST_CORE_PROTECT,
    TEST_LIFE_BURN_MAGIC,
    TEST_DESTROY_MAGIC,
    TEST_NEXUS_DESTROY_ATTACK,
    TEST_BP13000_ONDESTROY,
    TEST_BP14000,
    TEST_PLAIN_NEXUS,
    TEST_GW_6COLOR,
    TEST_GW_5COLOR,
    TEST_GW_KIGEN,
    TEST_CREATION_STONE,
    TEST_HAOU_CARD,
    TEST_YUSHO_CARD,
    TEST_NO_SUMMON,
    TEST_BURST_DRAW,
    TEST_BURST_DISCARD_MAGIC,
    TEST_BURST_TO_HAND_MAGIC,
    TEST_BURST_TO_DECK_MAGIC,
    TEST_GREEN_BLUE_COST,
    TEST_PURPLE_COST,
    TEST_IMMUNE_NO_BURST,
    TEST_TIMED_BURST_STOP_COMPOUND,
    TEST_PAY_BURST_STOP,
]) {
    CARD_DB.set(c.cardId, c)
}

function setupMain(turn: PlayerId = "p1"): GameState {
    const deckRecipe = { TEST_BS55U13_R1: 40 }
    const s = createGame("bs55u13", { p1: "P1", p2: "P2" }, { p1: deckRecipe, p2: deckRecipe })
    s.turn = 3
    s.turnPlayer = turn
    s.priorityPlayer = turn
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill("TEST_BS55U13_R1")
    s.players.p2.deck = Array(20).fill("TEST_BS55U13_R1")
    return s
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    return putOnField(s, pid, cardId, cores)
}

function putCreationStone(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    return putOnField(s, pid, cardId, cores)
}

// ============================================================
// 1. BS55-TCP10(A)/(B) 新世界のアレックス / 新しき世界の創界神アレックス
// ============================================================
{
    // 1-1: e1 軽減シンボル黄扱い（動く：黄2で2軽減／動かない：赤2では軽減なし）
    const s1 = setupMain("p1")
    putOnField(s1, "p1", "TEST_BS55U13_Y2", 1)
    putOnField(s1, "p1", "TEST_BS55U13_Y2", 1)
    s1.players.p1.hand.push("BS55-TCP10")
    const before1 = s1.players.p1.reserve
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before1 - s1.players.p1.reserve === 3, "TCP10 e1: 黄シンボル2つでコスト4→2軽減＋維持1＝計3消費")

    const s2 = setupMain("p1")
    putOnField(s2, "p1", "TEST_BS55U13_R1", 1)
    putOnField(s2, "p1", "TEST_BS55U13_R1", 1)
    s2.players.p1.hand.push("BS55-TCP10")
    const before2 = s2.players.p1.reserve
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before2 - s2.players.p1.reserve === 5, "TCP10 e1: 赤シンボルでは軽減なし（コスト4＋維持1＝5消費）")

    // 1-2: e2 召喚時効果（動く：手札に戻らない常時＆離れるとき誘発を無効化して戻す Q8782）
    const s3 = setupMain("p1")
    putOnField(s3, "p2", "TEST_BS55U13_CBL", 1)
    s3.players.p1.hand.push("BS55-TCP10")
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.field.spirits.length === 0, "TCP10 e2: 手札に戻らない常時持ちを手札に戻せる")
    assert(s3.players.p2.hand.length === 1 && s3.players.p2.hand[0] === "TEST_BS55U13_CBL", "TCP10 e2: 離れるとき1ドローも発揮しない（Q8782）")

    // 1-2b: e2 別のスピリットが味方全部を「手札に戻らない」で守っている → 選んだスピリットは戻らず効果は止まったまま、守っていた側の効果は止まらない
    const s3b = setupMain("p1")
    const guardSp = putOnField(s3b, "p2", "TEST_BS55U13_GAS", 1)
    const targetSp = putOnField(s3b, "p2", "TEST_BS55U13_EFS", 1) // BP 4000+2000=6000 > guard BP 2000 → 非対話でこちらが選ばれる
    assert(effectiveBp(s3b, "p2", targetSp) === 6000, "TCP10 e2(別体防御): 召喚前は継続BP+2000が効く")
    s3b.players.p1.hand.push("BS55-TCP10")
    act(s3b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3b.players.p2.field.spirits.some((x) => x.instanceId === targetSp.instanceId), "TCP10 e2(別体防御): 守っている側の効果は止まらないため選んだスピリットは手札に戻らない")
    assert(targetSp.timedEffectsDisabled === true && effectiveBp(s3b, "p2", targetSp) === 4000, "TCP10 e2(別体防御): 選んだスピリットの効果はこのターンの間止まったまま")
    assert(guardSp.timedEffectsDisabled !== true, "TCP10 e2(別体防御): 守っていた側の効果は止まらない")

    // 1-3: e2 召喚時効果（動かない：【重装甲：白】持ちは戻せない Q8783／既発揮の時限耐性は戻せず、このターンの間は効果停止・次のターンには戻る Q8784）
    const s4 = setupMain("p1")
    putOnField(s4, "p2", "TEST_BS55U13_HAW", 1)
    s4.players.p1.hand.push("BS55-TCP10")
    act(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p2.field.spirits.length === 1, "TCP10 e2: 【重装甲：白】持ちは戻せない（Q8783）")

    const s5 = setupMain("p2")
    const sp5 = putOnField(s5, "p2", "TEST_BS55U13_EFS", 1)
    s5.players.p2.hand.push("TEST_BS55U13_TBG")
    act(s5, "p2", { type: "castMagic", handIndex: 0 })
    s5.turnPlayer = "p1"
    s5.priorityPlayer = "p1"
    s5.phase = "main"
    s5.players.p1.hand.push("BS55-TCP10")
    act(s5, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5.players.p2.field.spirits.length === 1, "TCP10 e2: 既に発揮済みの時限耐性持ちは戻せない（Q8784）")
    assert(sp5.timedEffectsDisabled === true && effectiveBp(s5, "p2", sp5) === 4000, "TCP10 e2(Q8784): 場に残ったスピリットの継続効果はこのターンの間出ない")
    // 同ターン中のブロック時誘発も出ない
    const p2HandBeforeBlock = s5.players.p2.hand.length
    s5.phase = "attack"
    act(s5, "p1", { type: "attack", instanceId: s5.players.p1.field.spirits[0]!.instanceId })
    act(s5, "p2", { type: "pass" })
    act(s5, "p1", { type: "pass" })
    act(s5, "p2", { type: "block", instanceId: sp5.instanceId })
    act(s5, "p2", { type: "pass" })
    act(s5, "p1", { type: "pass" })
    assert(s5.players.p2.hand.length === p2HandBeforeBlock, "TCP10 e2(Q8784): 同ターン中はブロック時誘発も出ない")
    // 次のターンへ進めると効果が戻る（継続BP+2000＆アタック時1ドロー）
    act(s5, "p1", { type: "endTurn" })
    assert(sp5.timedEffectsDisabled !== true && effectiveBp(s5, "p2", sp5) === 6000, "TCP10 e2(Q8784): 次のターンには継続効果が戻る")
    const p2HandBeforeAtk = s5.players.p2.hand.length
    s5.phase = "attack"
    act(s5, "p2", { type: "attack", instanceId: sp5.instanceId })
    assert(s5.players.p2.hand.length === p2HandBeforeAtk + 1, "TCP10 e2(Q8784): 次のターンにはアタック時誘発も出る")

    // 1-3b: e2 ネクサスを選ぶ（自分の「手札に戻らない」を止めて戻せる＆離れるとき誘発が出ない）
    const s5b = setupMain("p1")
    putOnField(s5b, "p2", "TEST_BS55U13_NCBL", 0)
    s5b.players.p1.hand.push("BS55-TCP10")
    act(s5b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5b.players.p2.field.nexuses.length === 0, "TCP10 e2(ネクサス): 手札に戻らない常時持ちネクサスを戻せる")
    assert(s5b.players.p2.hand.length === 1 && s5b.players.p2.hand[0] === "TEST_BS55U13_NCBL", "TCP10 e2(ネクサス): ネクサスの離れるとき誘発も発揮しない")

    // 1-3c: e2 ネクサスが別のネクサスに守られて場に残ったとき、継続効果も誘発効果もこのターン止まり次のターンに戻る
    const s5c = setupMain("p1")
    s5c.interactiveTargets = true
    putOnField(s5c, "p2", "TEST_BS55U13_NGA", 0)
    const nx5c = putOnField(s5c, "p2", "TEST_BS55U13_NCT", 0)
    const sp5c = putOnField(s5c, "p2", "TEST_BS55U13_R1", 1) // 素BP 3000 + ネクサスBP+2000 = 5000
    assert(effectiveBp(s5c, "p2", sp5c) === 5000, "TCP10 e2(ネクサス停止): 召喚前はネクサスの継続BP+2000が効く")
    s5c.players.p1.hand.push("BS55-TCP10")
    act(s5c, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5c.pendingChoice?.kind === "target", "TCP10 e2(ネクサス停止): 対話で候補が出る")
    act(s5c, "p1", { type: "resolveChoice", instanceId: nx5c.instanceId })
    assert(s5c.players.p2.field.nexuses.some((x) => x.instanceId === nx5c.instanceId), "TCP10 e2(ネクサス停止): 別ネクサスに守られて場に残る")
    assert(nx5c.timedEffectsDisabled === true && effectiveBp(s5c, "p2", sp5c) === 3000, "TCP10 e2(ネクサス停止): 選んだネクサスの継続効果はこのターンの間止まる")
    assert(s5c.pendingChoice === null, `TCP10 e2(ネクサス停止): 選択待ちが残らない (${s5c.pendingChoice?.prompt})`)
    // 次のターンへ進めるとネクサスの継続効果もスタートステップ誘発も戻る
    const p2HandBeforeTurn5c = s5c.players.p2.hand.length
    act(s5c, "p1", { type: "endTurn" })
    assert(nx5c.timedEffectsDisabled !== true && effectiveBp(s5c, "p2", sp5c) === 5000, "TCP10 e2(ネクサス停止): 次のターンにはネクサスの継続効果が戻る")
    assert(s5c.players.p2.hand.length === p2HandBeforeTurn5c + 2, "TCP10 e2(ネクサス停止): 次のターンにはドローステップ1枚＋スタートステップ誘発1枚が戻る")

    // 1-3d: e2 対話ありでスピリットと通常ネクサスの両方が候補に出る（創界神・創界石は出ない）
    const s5d = setupMain("p1")
    s5d.interactiveTargets = true
    const sp5d = putOnField(s5d, "p2", "TEST_BS55U13_R1", 1)
    const nx5d = putOnField(s5d, "p2", "TEST_BS55U13_NX", 0)
    const gw5d = putGrandwalker(s5d, "p2", "TEST_BS55U13_GW6", 0)
    const cs5d = putCreationStone(s5d, "p2", "TEST_BS55U13_CS", 0)
    s5d.players.p1.hand.push("BS55-TCP10")
    act(s5d, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5d.pendingChoice?.kind === "target", "TCP10 e2(対話): 候補選択が出る")
    const cands5d = s5d.pendingChoice?.candidates ?? []
    assert(cands5d.includes(sp5d.instanceId) && cands5d.includes(nx5d.instanceId), "TCP10 e2(対話): スピリットと通常ネクサスの両方が候補に出る")
    assert(!cands5d.includes(gw5d.instanceId) && !cands5d.includes(cs5d.instanceId) && cands5d.length === 2, "TCP10 e2(対話): 創界神・創界石は候補に出ない")
    act(s5d, "p1", { type: "resolveChoice", instanceId: nx5d.instanceId })
    assert(s5d.players.p2.field.nexuses.length === 0 && s5d.players.p2.hand.includes("TEST_BS55U13_NX"), "TCP10 e2(対話): 選んだ通常ネクサスが手札に戻る")

    // 1-4: e3 シンボル黄扱い（動く：黄軽減1つ使える／動かない：白黄2軽減にはならない）
    const s6 = setupMain("p1")
    putOnField(s6, "p1", "BS55-TCP10", 1)
    s6.players.p1.hand.push("TEST_BS55U13_Y2")
    const before6 = s6.players.p1.reserve
    act(s6, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before6 - s6.players.p1.reserve === 4, "TCP10 e3: 黄シンボル1つとしてコスト4→3軽減＋維持1＝4消費")

    const s7 = setupMain("p1")
    putOnField(s7, "p1", "BS55-TCP10", 1)
    s7.players.p1.hand.push("TEST_BS55U13_WY2")
    const before7 = s7.players.p1.reserve
    act(s7, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before7 - s7.players.p1.reserve === 4, "TCP10 e3: 白黄軽減1つずつでも1体で1軽減のみ（コスト4→3＋維持1＝4消費）")

    // 1-5: 転醒（動く：Lv2でコア除去耐性があっても全コアリザーブで裏返りカウント+1＆転醒時選択＋1ドロー Q8785・Q8787／動かない：Lv1は転醒不可）
    const s8 = setupMain("p1")
    s8.interactiveTargets = true
    putOnField(s8, "p1", "TEST_BS55U13_CP", 0)
    putOnField(s8, "p1", "BS55-TCP10", 3) // Lv2
    const resBefore8 = s8.players.p1.reserve
    s8.players.p1.hand.push("TEST_BS55U13_LBM")
    act(s8, "p1", { type: "castMagic", handIndex: 0 })
    assert(s8.pendingChoice?.kind === "option", "TCP10 転醒: 相手ライフ減少で転醒確認が出る")
    act(s8, "p1", { type: "resolveChoice", option: s8.pendingChoice!.options![0]! })
    // Q8787: 裏返ったときの《神託》と『転醒時』が同時発揮 → 選択肢に答えて「このネクサスに置く」を選ぶ
    let guard8 = 0
    while (s8.pendingChoice && guard8++ < 20) {
        const pc = s8.pendingChoice
        if (pc.kind === "option" && pc.confirm === true) {
            // 神託3枚破棄はしない
            act(s8, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "option") {
            const opts = pc.options ?? []
            const picked = opts.find((o) => o.includes("このネクサスに置く") || o.includes("転醒時")) ?? opts[0]!
            act(s8, pc.pid, { type: "resolveChoice", option: picked })
        } else {
            break
        }
    }
    assert(s8.players.p1.field.grandwalkers.some((g) => g.cardId === "BS55-TCP10_B"), "TCP10 転醒: コア除去耐性下でもB面へ裏返る（Q8785）")
    assert(s8.players.p1.count === 1, "TCP10_B: カウント+1")
    assert(s8.players.p1.reserve === resBefore8 + 3, "TCP10 転醒: 置かれていたコア3個すべてリザーブへ")
    assert(s8.players.p1.field.grandwalkers[0]!.cores === 1, "TCP10_B e1: 転醒時「このネクサスに置く」でコア+1")
    assert(s8.players.p1.hand.length === 1, "TCP10_B e1: 転醒時1ドロー")

    // Lv1では転醒不可
    const s8lv1 = setupMain("p1")
    s8lv1.interactiveTargets = true
    putOnField(s8lv1, "p1", "BS55-TCP10", 1) // Lv1
    s8lv1.players.p1.hand.push("TEST_BS55U13_LBM")
    act(s8lv1, "p1", { type: "castMagic", handIndex: 0 })
    assert(s8lv1.pendingChoice === null && s8lv1.players.p1.field.grandwalkers.length === 0, "TCP10 転醒: Lv1では転醒できない")

    // 1-6: B面 《神託》（動く：コスト3以上起幻召喚で毎回神託可／動かない：コスト2以下起幻では不可）
    const s9 = setupMain("p1")
    const gw9 = putGrandwalker(s9, "p1", "BS55-TCP10_B", 0)
    s9.players.p1.hand.push("TEST_BS55U13_KG3", "TEST_BS55U13_KG3", "TEST_BS55U13_R1")
    act(s9, "p1", { type: "summon", handIndex: 0, cores: 1 })
    act(s9, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(gw9.cores === 2, "TCP10_B 神託: コスト3以上の起幻召喚で毎回コア+1（回数制限なし）")
    act(s9, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(gw9.cores === 2, "TCP10_B 神託: コスト2以下の起幻では神託しない")

    // 1-7: B面 【神域】Lv2（F55C-5：動く：相手アタックステップの相手効果ライフ減少をコア2個で防ぐ・回数制限なし／動かない：バトルダメージ・自分アタックステップ）
    const s10 = setupMain("p2")
    const gw10 = putGrandwalker(s10, "p1", "BS55-TCP10_B", 4)
    const atk10 = putOnField(s10, "p2", "TEST_BS55U13_R1", 1)
    s10.phase = "attack"
    s10.players.p2.hand.push("TEST_BS55U13_LBM", "TEST_BS55U13_LBM")
    act(s10, "p2", { type: "attack", instanceId: atk10.instanceId })
    // 相手フラッシュ（p1→pass→p2がライフバーン2連発）
    act(s10, "p1", { type: "pass" })
    const lifeBefore10 = s10.players.p1.life
    act(s10, "p2", { type: "castMagic", handIndex: 0 })
    assert(s10.players.p1.life === lifeBefore10 && gw10.cores === 2, "TCP10_B e2(F55C-5): 1回目の相手効果ライフ減少をコア2個ボイドで防ぐ")
    act(s10, "p1", { type: "pass" })
    act(s10, "p2", { type: "castMagic", handIndex: 0 })
    assert(s10.players.p1.life === lifeBefore10 && gw10.cores === 0, "TCP10_B e2(F55C-5): 回数制限なしで2回目もコア2個ボイドで防ぐ")

    // 動かない：バトルダメージでは使えない
    const s11 = setupMain("p2")
    const gw11 = putGrandwalker(s11, "p1", "BS55-TCP10_B", 4)
    const atk11 = putOnField(s11, "p2", "TEST_BS55U13_R1", 1)
    s11.phase = "attack"
    act(s11, "p2", { type: "attack", instanceId: atk11.instanceId })
    act(s11, "p1", { type: "pass" })
    act(s11, "p2", { type: "pass" })
    act(s11, "p1", { type: "takeLife" })
    assert(s11.players.p1.life === 4 && gw11.cores === 4, "TCP10_B e2(F55C-5): バトルダメージには使えない")

    // 動かない：自分アタックステップ中の相手効果では使えない
    const s12 = setupMain("p1")
    const gw12 = putGrandwalker(s12, "p1", "BS55-TCP10_B", 4)
    const atk12 = putOnField(s12, "p1", "TEST_BS55U13_R1", 1)
    s12.phase = "attack"
    s12.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s12, "p1", { type: "attack", instanceId: atk12.instanceId })
    act(s12, "p2", { type: "castMagic", handIndex: 0 })
    assert(s12.players.p1.life === 4 && gw12.cores === 4, "TCP10_B e2(F55C-5): 自分のアタックステップでは使えない")
}

// ============================================================
// 2. BS55-X01 ドラグノ覇壊神 (F55C-3 後半)
// ============================================================
{
    // 2-1: e1 召喚時同時破壊（動く：BP13000以下3体＋通常ネクサスすべて＋6色創界神すべてを破壊し破壊時効果を発揮させない／動かない：BP14000・5色創界神は残る）
    const s1 = setupMain("p1")
    putOnField(s1, "p2", "TEST_BS55U13_BP13", 1)
    putOnField(s1, "p2", "TEST_BS55U13_BP13", 1)
    putOnField(s1, "p2", "TEST_BS55U13_BP13", 1)
    putOnField(s1, "p2", "TEST_BS55U13_BP14", 1)
    putOnField(s1, "p2", "TEST_BS55U13_NX", 0)
    putOnField(s1, "p2", "TEST_BS55U13_NX", 0)
    putGrandwalker(s1, "p2", "TEST_BS55U13_GW6", 2)
    putGrandwalker(s1, "p2", "TEST_BS55U13_GW5", 2)
    s1.players.p1.hand.push("BS55-X01")
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.cardId === "TEST_BS55U13_BP14", "X01 e1: BP13000以下3体を破壊しBP14000は残る")
    assert(s1.players.p2.field.nexuses.length === 0, "X01 e1: 相手ネクサスすべて破壊")
    assert(s1.players.p2.field.grandwalkers.length === 1 && s1.players.p2.field.grandwalkers[0]!.cardId === "TEST_BS55U13_GW5", "X01 e1(F55C-3): 6色創界神を破壊し5色創界神は残る")
    assert(s1.players.p2.hand.length === 0, "X01 e1: 破壊したスピリットの破壊時1ドローは発揮されない")

    // 2-2: e2 相手ネクサス耐性（動く：相手ネクサスの破壊効果を受けない／動かない：相手マジックの破壊効果は受ける）
    const s2 = setupMain("p2")
    const x01 = putOnField(s2, "p1", "BS55-X01", 1)
    const nx = putOnField(s2, "p2", "TEST_BS55U13_NDA", 0)
    act(s2, "p2", { type: "activateAbility", instanceId: nx.instanceId, effectId: "TEST_BS55U13_NDA-e1" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === x01.instanceId), "X01 e2: 相手ネクサスの破壊効果を受けない")
    s2.players.p2.hand.push("TEST_BS55U13_DM")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.field.spirits.length === 0, "X01 e2: 相手マジックの破壊効果は受ける")

    // 2-3: e3 アタック時バトル終了時（動く：Lv2アタックで相手トラッシュのネクサス2枚→ライフ2個トラッシュ／動かない：ブロック時は発揮しない）
    const s3 = setupMain("p1")
    const x01a = putOnField(s3, "p1", "BS55-X01", 3) // Lv2
    s3.players.p2.trashCards.push("TEST_BS55U13_NX", "TEST_BS55U13_NX", "TEST_BS55U13_R1")
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: x01a.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "takeLife" })
    // アタックダメージ1＋バトル終了時ライフ2個トラッシュ＝計3減（5→2）
    assert(s3.players.p2.life === 2 && s3.players.p2.trashCores === 2, "X01 e3: アタック時バトル終了時、相手トラッシュのネクサス2枚につき2個トラッシュへ")

    const s4 = setupMain("p2")
    const x01b = putOnField(s4, "p1", "BS55-X01", 3) // Lv2
    const atk4 = putOnField(s4, "p2", "TEST_BS55U13_R1", 1)
    s4.players.p2.trashCards.push("TEST_BS55U13_NX", "TEST_BS55U13_NX")
    s4.phase = "attack"
    act(s4, "p2", { type: "attack", instanceId: atk4.instanceId })
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "block", instanceId: x01b.instanceId })
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    assert(s4.players.p2.life === 5, "X01 e3: ブロック時のバトル終了時には発揮しない（heading: attack）")
}

// ============================================================
// 3. BS55-X02 超覇王ロード・ドラゴン・零
// ============================================================
{
    // 3-1: e1 バースト（動く：トラッシュ6枚でスピリット・ネクサス・起幻なし創界神を1つずつ同時破壊、起幻創界神と創界石は選べない）
    const s1 = setupMain("p2")
    s1.interactiveTargets = true
    placeBurst(s1, "p1", "BS55-X02")
    s1.players.p1.trashCards.push(
        "TEST_BS55U13_HAOU",
        "TEST_BS55U13_YUSHO",
        "TEST_BS55U13_HAOU",
        "TEST_BS55U13_YUSHO",
        "TEST_BS55U13_HAOU",
        "TEST_BS55U13_YUSHO",
    )
    const oppSp = putOnField(s1, "p2", "TEST_BS55U13_R1", 1)
    const oppNx = putOnField(s1, "p2", "TEST_BS55U13_NX", 0)
    const oppGwNoKigen = putGrandwalker(s1, "p2", "TEST_BS55U13_GW5", 0)
    const oppGwKigen = putGrandwalker(s1, "p2", "TEST_BS55U13_GWK", 0)
    const oppCs = putCreationStone(s1, "p2", "TEST_BS55U13_CS", 0)
    const extraSp = putOnField(s1, "p2", "TEST_BS55U13_BP14", 1)
    s1.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s1, "p2", { type: "castMagic", handIndex: 0 })
    // バースト発動確認
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.confirm === true, "X02 e1: ライフ減少後バースト発動確認")
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    // 無償召喚のコア数選択が出たら答える
    if (s1.pendingChoice?.kind === "option" && (s1.pendingChoice.options ?? [])[0]?.startsWith("コア")) {
        act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! })
    }
    // 候補に起幻創界神と創界石が入らないことを確認しつつ3つ（スピリット・ネクサス・起幻なし創界神）を選ぶ
    const cands1 = s1.pendingChoice?.candidates ?? []
    assert(!cands1.includes(oppGwKigen.instanceId), "X02 e1: 起幻を持つ創界神は候補に入らない")
    assert(!cands1.includes(oppCs.instanceId), "X02 e1: 創界石は候補に入らない")
    assert(cands1.includes(oppSp.instanceId) && cands1.includes(oppNx.instanceId) && cands1.includes(oppGwNoKigen.instanceId), "X02 e1: スピリット・通常ネクサス・起幻なし創界神が同じ選択プールに入る")
    act(s1, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
    assert(!(s1.pendingChoice?.candidates ?? []).includes(oppSp.instanceId), "X02 e1: 選んだ対象は2回選べない")
    act(s1, "p1", { type: "resolveChoice", instanceId: oppNx.instanceId })
    act(s1, "p1", { type: "resolveChoice", instanceId: oppGwNoKigen.instanceId })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-X02"), "X02 e1: 無償召喚された")
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.instanceId === extraSp.instanceId, "X02 e1: 選んだスピリット1体だけ破壊")
    assert(s1.players.p2.field.nexuses.length === 0, "X02 e1: 選んだ通常ネクサス破壊")
    assert(s1.players.p2.field.grandwalkers.length === 1 && s1.players.p2.field.grandwalkers[0]!.instanceId === oppGwKigen.instanceId, "X02 e1: 起幻なし創界神を破壊し起幻創界神は残る")
    assert(s1.players.p2.field.creationStones.length === 1, "X02 e1: 創界石は残る")

    // 3-2: トラッシュ8枚でも上限3つ／5枚なら2つ
    const s2 = setupMain("p2")
    placeBurst(s2, "p1", "BS55-X02")
    s2.players.p1.trashCards.push(...Array(8).fill("TEST_BS55U13_HAOU"))
    for (let i = 0; i < 4; i++) putOnField(s2, "p2", "TEST_BS55U13_R1", 1)
    s2.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p2.field.spirits.length === 1, "X02 e1: トラッシュ8枚でも上限3つ（4体→1体残る）")

    const s3 = setupMain("p2")
    placeBurst(s3, "p1", "BS55-X02")
    s3.players.p1.trashCards.push(...Array(5).fill("TEST_BS55U13_HAOU"))
    for (let i = 0; i < 4; i++) putOnField(s3, "p2", "TEST_BS55U13_R1", 1)
    s3.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s3, "p2", { type: "castMagic", handIndex: 0 })
    assert(s3.players.p2.field.spirits.length === 2, "X02 e1: トラッシュ5枚なら2つ破壊（4体→2体残る）")

    // 3-3: 召喚できなくても後半は「その後」なので解決する
    const s4 = setupMain("p2")
    placeBurst(s4, "p1", "BS55-X02")
    putOnField(s4, "p2", "TEST_BS55U13_NOSUM", 0)
    putOnField(s4, "p2", "TEST_BS55U13_R1", 1)
    s4.players.p1.trashCards.push("TEST_BS55U13_HAOU", "TEST_BS55U13_HAOU")
    s4.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s4, "p2", { type: "castMagic", handIndex: 0 })
    assert(!s4.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-X02"), "X02 e1: 召喚不可制約で召喚できない")
    assert(s4.players.p2.field.spirits.length === 0, "X02 e1: 召喚できなくても後半の破壊は解決する")

    // 3-4: e2a（自分アタックステップLv2で相手効果耐性）＋e2b（自身のバトル終了時、覇皇スピリット数ぶん相手ライフをトラッシュへ）
    const s5 = setupMain("p1")
    const x02 = putOnField(s5, "p1", "BS55-X02", 3) // Lv2（覇皇持ち）
    putOnField(s5, "p1", "TEST_BS55U13_HAOU", 1) // 覇皇2体目
    s5.phase = "attack"
    s5.players.p2.hand.push("TEST_BS55U13_DM")
    act(s5, "p1", { type: "attack", instanceId: x02.instanceId })
    act(s5, "p2", { type: "castMagic", handIndex: 0 }) // 破壊マジックは効かない（TEST_BS55U13_HAOU が対象になるかX02は残る）
    assert(s5.players.p1.field.spirits.some((sp) => sp.instanceId === x02.instanceId), "X02 e2a: 自分アタックステップLv2は相手マジックの破壊を受けない")
    // テストのため覇皇2体目を戻して2体状態でバトル終了させる
    if (s5.players.p1.field.spirits.length < 2) putOnField(s5, "p1", "TEST_BS55U13_HAOU", 1)
    act(s5, "p1", { type: "pass" })
    act(s5, "p2", { type: "pass" })
    act(s5, "p2", { type: "takeLife" })
    assert(s5.players.p2.life === 2 && s5.players.p2.trashCores === 2, "X02 e2b: バトル終了時、自分の覇皇2体につき相手ライフ2個トラッシュへ")
}

// ============================================================
// 4. BS55-XX02 未確認生態01 シュレディンガー・ドラゴン (F55C-15)
// ============================================================
{
    // 4-1: e1 緑/青シンボル扱い
    const s1 = setupMain("p1")
    putOnField(s1, "p1", "BS55-XX02", 1)
    s1.players.p1.hand.push("TEST_BS55U13_GB")
    const before1 = s1.players.p1.reserve
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before1 - s1.players.p1.reserve === 3, "XX02 e1: 緑シンボル1つとしてコスト3→2＋維持1＝3消費")

    // 4-2: e2 セット中バースト離脱不可（破棄・手札・デッキ・上書きセット：お互い）
    const s2 = setupMain("p1")
    putOnField(s2, "p1", "BS55-XX02", 1)
    placeBurst(s2, "p1", "TEST_BS55U13_BDRAW")
    placeBurst(s2, "p2", "TEST_BS55U13_BDRAW")
    // 自分から相手バースト破棄・手札戻し・デッキ戻し→すべて失敗
    s2.players.p1.hand.push("TEST_BS55U13_BDISC", "TEST_BS55U13_BHAND", "TEST_BS55U13_BDECK", "TEST_BS55U13_BDRAW")
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p2.burstSet && s2.players.p2.burst === "TEST_BS55U13_BDRAW", "XX02 e2(F55C-15): 相手のセット中バーストは破棄されない")
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p2.burstSet && s2.players.p2.hand.length === 0, "XX02 e2(F55C-15): 相手のセット中バーストは手札に戻らない")
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p2.burstSet && s2.players.p2.burst === "TEST_BS55U13_BDRAW", "XX02 e2(F55C-15): 相手のセット中バーストはデッキに戻らない")
    // Q8757: 上書きセットも不可（自分側）
    const overwriteErr = act(s2, "p1", { type: "setBurst", handIndex: 0 })
    assert(overwriteErr !== null, "XX02 e2(Q8757): セット中バーストは上書きセットできない")

    // 相手から自分バーストへの破棄・手札・デッキ戻しも不可
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand.push("TEST_BS55U13_BDISC", "TEST_BS55U13_BHAND", "TEST_BS55U13_BDECK")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.burstSet, "XX02 e2(F55C-15): 自分のセット中バーストも破棄されない")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.burstSet, "XX02 e2(F55C-15): 自分のセット中バーストも手札に戻らない")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.burstSet, "XX02 e2(F55C-15): 自分のセット中バーストもデッキに戻らない")

    // Q8758: 発動して発揮したバーストは普通にトラッシュへ行く
    s2.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(!s2.players.p1.burstSet && s2.players.p1.trashCards.includes("TEST_BS55U13_BDRAW"), "XX02 e2(Q8758): 発動して発揮したバーストはセット中ではないためトラッシュへ行く")

    // 動かない：自分のバーストがセットされていない間は相手バーストを破棄できる
    s2.turnPlayer = "p1"
    s2.priorityPlayer = "p1"
    s2.phase = "main"
    s2.players.p1.hand.push("TEST_BS55U13_BDISC")
    act(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1 })
    assert(!s2.players.p2.burstSet, "XX02 e2: 自分のバースト未セット時は相手バーストを破棄できる")

    // 4-3: e3a/e3b ライフ3以上でアタック不可＆耐性／ライフ2以下でアタック可＆破壊される
    const s3 = setupMain("p1")
    const xx02 = putOnField(s3, "p1", "BS55-XX02", 1)
    s3.players.p1.life = 3
    s3.phase = "attack"
    const cantAtkErr = act(s3, "p1", { type: "attack", instanceId: xx02.instanceId })
    assert(cantAtkErr !== null, "XX02 e3a: ライフ3以上はアタックできない")
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.hand.push("TEST_BS55U13_DM", "TEST_BS55U13_DM")
    act(s3, "p2", { type: "castMagic", handIndex: 0 })
    assert(s3.players.p1.field.spirits.length === 1, "XX02 e3b: ライフ3以上は相手の効果を受けない")
    s3.players.p1.life = 2
    act(s3, "p2", { type: "castMagic", handIndex: 0 })
    assert(s3.players.p1.field.spirits.length === 0, "XX02 e3b: ライフ2以下は相手の効果を受ける")
}

// ============================================================
// 5. BS55-XX03 未確認生態02 ヴァールハイト・ドラゴン (F55C-16)
// ============================================================
{
    // 5-1: e1 紫/黄シンボル扱い
    const s1 = setupMain("p1")
    putOnField(s1, "p1", "BS55-XX03", 1)
    s1.players.p1.hand.push("TEST_BS55U13_PU")
    const before1 = s1.players.p1.reserve
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(before1 - s1.players.p1.reserve === 3, "XX03 e1: 紫シンボル1つとしてコスト3→2＋維持1＝3消費")

    // 5-2: e2 常時バースト止め（耐性持ちでも止まらない Q8759）＋お互い（自分のバースト止めも無効）
    const s2 = setupMain("p2")
    putOnField(s2, "p1", "BS55-XX03", 1)
    putOnField(s2, "p2", "TEST_BS55U13_INB", 1) // 相手の効果を受けない＋バースト発動不可
    placeBurst(s2, "p1", "TEST_BS55U13_BDRAW")
    s2.players.p2.hand.push("TEST_BS55U13_LBM")
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.hand.length === 2, "XX03 e2(Q8759): 耐性持ちのバースト止めがあってもバーストを発動・発揮できる")

    // 5-3: Q8762 複合効果のバースト止め部分だけ止まり、ドローは解決する
    const s3 = setupMain("p2")
    putOnField(s3, "p1", "BS55-XX03", 1)
    placeBurst(s3, "p1", "TEST_BS55U13_BDRAW")
    s3.players.p2.hand.push("TEST_BS55U13_TBSC", "TEST_BS55U13_LBM")
    act(s3, "p2", { type: "castMagic", handIndex: 0 })
    assert(s3.players.p2.hand.length === 2, "XX03 e2(Q8762): 複合効果の1ドロー部分は通常どおり解決する")
    act(s3, "p2", { type: "castMagic", handIndex: 0 }) // LBM
    assert(s3.players.p1.hand.length === 2, "XX03 e2(Q8762): バースト止め部分だけが無効になりバースト発動できる")

    // 5-4: Q8760 「〜することでバーストを止める」はコスト支払い自体できない
    const s4 = setupMain("p2")
    putOnField(s4, "p1", "BS55-XX03", 1)
    s4.players.p2.hand.push("TEST_BS55U13_PBS")
    const resBefore4 = s4.players.p2.reserve
    act(s4, "p2", { type: "castMagic", handIndex: 0 })
    assert(s4.players.p2.reserve === resBefore4, "XX03 e2(Q8760): バースト止めだけのpayはコスト支払い自体できない")

    // 5-5: Q8761 召喚前に既に適用済みの時限バースト止めは消えない
    const s5 = setupMain("p2")
    placeBurst(s5, "p1", "TEST_BS55U13_BDRAW")
    s5.players.p2.hand.push("TEST_BS55U13_TBSC", "TEST_BS55U13_LBM")
    act(s5, "p2", { type: "castMagic", handIndex: 0 }) // XX03 召喚前に時限バースト止めを適用
    putOnField(s5, "p1", "BS55-XX03", 1)
    act(s5, "p2", { type: "castMagic", handIndex: 0 }) // LBM
    assert(s5.players.p1.hand.length === 0 && s5.players.p1.burstSet, "XX03 e2(Q8761): 召喚前に既に適用済みの時限バースト止めは消えない")

    // 5-6: e3a/e3b ライフ3以上でアタック不可＆耐性／ライフ2以下でアタック可＆破壊される
    const s6 = setupMain("p1")
    const xx03 = putOnField(s6, "p1", "BS55-XX03", 1)
    s6.players.p1.life = 3
    s6.phase = "attack"
    const cantAtkErr = act(s6, "p1", { type: "attack", instanceId: xx03.instanceId })
    assert(cantAtkErr !== null, "XX03 e3a: ライフ3以上はアタックできない")
    s6.turnPlayer = "p2"
    s6.priorityPlayer = "p2"
    s6.phase = "main"
    s6.players.p2.hand.push("TEST_BS55U13_DM", "TEST_BS55U13_DM")
    act(s6, "p2", { type: "castMagic", handIndex: 0 })
    assert(s6.players.p1.field.spirits.length === 1, "XX03 e3b: ライフ3以上は相手の効果を受けない")
    s6.players.p1.life = 2
    act(s6, "p2", { type: "castMagic", handIndex: 0 })
    assert(s6.players.p1.field.spirits.length === 0, "XX03 e3b: ライフ2以下は相手の効果を受ける")
}

summary()
