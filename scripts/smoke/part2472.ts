// smoke パート2472：CB13 共通土台（《零転醒》・flipBackToFront(cores:"keep"／スピリット表)・【TP装甲：Lv＊】・【VPS装甲：コスト＊】）
// docs/design/TENSEI_CB.md §1・§2、docs/design/TENSEI_CB_GENERIC_QA.md（Q1308〜Q1310・Q23190・Q14200・Q1362〜Q1364・Q1404〜Q1408）
import { act, assert, createGame, getCard, putOnField, type GameState } from "./helpers"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { addCount, countOf } from "../../server/src/logic/count"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { findFacePairIssues } from "../../data/validateFaces"
import {
    ALL_ARMOR_NAMES,
    boardResistanceAgainst,
    spiritHasKeyword,
} from "../../shared/rules"
import { hasArmorNamedEffect } from "../../shared/rules/armor"
import { resolveSourceOriginalCosts } from "../../shared/rules/immunity"
import type { CardData, GameEvent, RebirthDef } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

// ── 型レベルの制約検査（《零転醒》⇔ countMax: 0、通常転醒に countMax: 0 不可）──
const _validZeroRebirth: RebirthDef = {
    name: "零転醒",
    levels: [1, 2],
    countMax: 0,
    when: [{ on: "selfAttacks", condition: null }],
    cores: { type: "none" },
    pay: null,
}
// @ts-expect-error 《零転醒》に countMax: 3 は書けない
const _invalidZeroCountMax: RebirthDef = {
    name: "零転醒",
    levels: [1, 2],
    countMax: 3,
    when: [{ on: "selfAttacks", condition: null }],
    cores: { type: "none" },
    pay: null,
}
// @ts-expect-error 通常の《転醒》に countMax: 0 は書けない
const _invalidNormalCountMax: RebirthDef = {
    name: "転醒",
    levels: [1, 2],
    countMax: 0,
    when: [{ on: "selfAttacks", condition: null }],
    cores: { type: "none" },
    pay: null,
}
void _validZeroRebirth
void _invalidZeroCountMax
void _invalidNormalCountMax

// ── テスト用の架空カード定義 ──
const ZERO_SP_A = "TEST-P2472-ZERO-SP_A"
const ZERO_SP_B = "TEST-P2472-ZERO-SP_B"
const ZERO_FLASH_A = "TEST-P2472-ZERO-FLASH_A"
const ZERO_FLASH_B = "TEST-P2472-ZERO-FLASH_B"
const ZERO_NX_A = "TEST-P2472-ZERO-NX_A"
const ZERO_NX_B = "TEST-P2472-ZERO-NX_B"
const ALLY_WATCH_FLIP = "TEST-P2472-WATCH-FLIP"
const ALLY_WATCH_COUNT = "TEST-P2472-WATCH-COUNT"
const TREAT_COUNT_6 = "TEST-P2472-TREAT-COUNT-6"
const CANT_REBIRTH_NX = "TEST-P2472-CANT-REBIRTH-NX"

const BRAVE_OK_COST3 = "TEST-P2472-BRAVE-OK"
const BRAVE_NG_COST5 = "TEST-P2472-BRAVE-NG"

const TP_ARMOR_LV1 = "TEST-P2472-TP-LV1"
const TP_GRANT_NX = "TEST-P2472-TP-GRANT-NX"
const TP_TIMED_MAGIC = "TEST-P2472-TP-TIMED-MAGIC"
const OPP_SP_DESTROY = "TEST-P2472-OPP-SP-DESTROY"
const OPP_SP_DESTROY_THEN_CORE = "TEST-P2472-OPP-SP-DESTROY-THEN-CORE"
const OPP_SP_CORE_THEN_DESTROY = "TEST-P2472-OPP-SP-CORE-THEN-DESTROY"
const OPP_BRAVE_SUMMON_DESTROY = "TEST-P2472-OPP-BRAVE-SUMMON"
const OPP_BRAVE_COMBINED_DESTROY = "TEST-P2472-OPP-BRAVE-COMBINED"
const OPP_MAGIC_COST3 = "TEST-P2472-OPP-MAGIC-C3"

const VPS_ARMOR_C5 = "TEST-P2472-VPS-C5"
const VPS_ARMOR_C4 = "TEST-P2472-VPS-C4"
const PS_ARMOR_C5 = "TEST-P2472-PS-C5"
const ARMOR_RED = "TEST-P2472-ARMOR-RED"
const OPP_SP_C5_BOOST = "TEST-P2472-OPP-SP-C5"
const OPP_SP_C6_REDUCE = "TEST-P2472-OPP-SP-C6"
const OPP_ACCEL_C5_A3 = "TEST-P2472-ACCEL-C5-A3"
const OPP_BRAVE_C4_SUMMON = "TEST-P2472-BRAVE-C4-SUMMON"
const OPP_BRAVE_C6_SUMMON = "TEST-P2472-BRAVE-C6-SUMMON"
const OPP_BRAVE_C4_COMBINED = "TEST-P2472-BRAVE-C4-COMBINED"
const OPP_HOST_C6 = "TEST-P2472-HOST-C6"
const OPP_HOST_C4 = "TEST-P2472-HOST-C4"
const OPP_NX_C5 = "TEST-P2472-NX-C5"
const OPP_MAGIC_PIERCE_PS_VPS = "TEST-P2472-PIERCE-PS-VPS"
const OPP_MAGIC_PIERCE_ALL_ARMOR = "TEST-P2472-PIERCE-ALL-ARMOR"
const OPP_MAGIC_ARMOR_PURGE = "TEST-P2472-ARMOR-PURGE"

const TEMP_CARDS: CardData[] = [
    // ── 1. 《零転醒》スピリット（表：コスト3、裏：コスト6・flipBackToFront(cores:"keep") 持ち）──
    {
        cardId: ZERO_SP_A,
        name: "零転醒テスト機A",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["MS"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 5000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "《零転醒：自分のカウント0以下(アタックステップ)》",
        effects: [],
        face: "front",
        backFace: ZERO_SP_B,
        rebirth: [
            {
                name: "零転醒",
                levels: [1, 2],
                countMax: 0,
                when: [{ on: "selfAttacks", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
    },
    {
        cardId: ZERO_SP_B,
        name: "零転醒テスト機B",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [
            { level: 1, cores: 1, bp: 7000 },
            { level: 2, cores: 3, bp: 10000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "この面に裏返ったとき、フィールドに残る（カウントしない）。",
        effects: [
            {
                id: `${ZERO_SP_B}-e1`,
                kind: "triggered",
                trigger: "onFlip",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 1 },
            },
            {
                id: `${ZERO_SP_B}-e2`,
                kind: "activated",
                timing: "main",
                levels: [1, 2],
                action: { type: "flipBackToFront", cores: "keep" },
            },
        ],
        face: "back",
        frontFace: ZERO_SP_A,
        countOnFlip: 0,
    },
    // フラッシュ《零転醒》用
    {
        cardId: ZERO_FLASH_A,
        name: "フラッシュ零転醒機A",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "《零転醒：自分のカウント0以下(フラッシュ)》",
        effects: [],
        face: "front",
        backFace: ZERO_FLASH_B,
        rebirth: [
            {
                name: "零転醒",
                levels: [1],
                countMax: 0,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
    },
    {
        cardId: ZERO_FLASH_B,
        name: "フラッシュ零転醒機B",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["white"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
        face: "back",
        frontFace: ZERO_FLASH_A,
        countOnFlip: 0,
    },
    // 《零転醒》ネクサス（Q1310：転醒不可で止まる検証用）
    {
        cardId: ZERO_NX_A,
        name: "零転醒ネクサスA",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "《零転醒：自分のカウント0以下(アタックステップ)》",
        effects: [],
        face: "front",
        backFace: ZERO_NX_B,
        rebirth: [
            {
                name: "零転醒",
                levels: [1],
                countMax: 0,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "voidCore" },
                pay: null,
            },
        ],
    },
    {
        cardId: ZERO_NX_B,
        name: "零転醒ネクサスB",
        type: "spirit",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        face: "back",
        frontFace: ZERO_NX_A,
        countOnFlip: 0,
    },
    // Q1309：自分の転醒に反応する味方
    {
        cardId: ALLY_WATCH_FLIP,
        name: "転醒監視スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ALLY_WATCH_FLIP}-e1`,
                kind: "fieldEvent",
                event: "ownFlipped",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    // カウント増加に反応する味方（《零転醒》では反応しないこと）
    {
        cardId: ALLY_WATCH_COUNT,
        name: "カウント監視スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ALLY_WATCH_COUNT}-e1`,
                kind: "fieldEvent",
                event: "ownCountIncreased",
                levels: [1],
                action: { type: "draw", count: 2 },
            },
        ],
    },
    // Q23190：自分のカウントを6として扱う
    {
        cardId: TREAT_COUNT_6,
        name: "カウント6扱いネクサス",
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
        effects: [
            {
                id: `${TREAT_COUNT_6}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "treatCountAs", side: "own", value: 6 },
            },
        ],
    },
    // Q1310：ネクサス転醒不可
    {
        cardId: CANT_REBIRTH_NX,
        name: "転醒封じネクサス",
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
        effect: "",
        effects: [
            {
                id: `${CANT_REBIRTH_NX}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "cantRebirthNexus", filter: {} },
            },
        ],
    },
    // flipBackToFront 時の合体条件維持・分離テスト用ブレイヴ
    {
        cardId: BRAVE_OK_COST3,
        name: "合体維持ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        symbol: ["blue"],
        braveCondition: { minCost: 3 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: BRAVE_NG_COST5,
        name: "合体分離ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["blue"],
        braveCondition: { minCost: 5 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },

    // ── 2. 【TP装甲：Lv1】テスト用 ──
    {
        cardId: TP_ARMOR_LV1,
        name: "TP装甲テスト機",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【TP装甲：Lv1】",
        effects: [
            {
                id: `${TP_ARMOR_LV1}-e1`,
                kind: "keyword",
                keyword: "tpArmor",
                levels: [1],
                sourceLevels: [1],
            },
        ],
    },
    {
        cardId: TP_GRANT_NX,
        name: "TP装甲付与ネクサス",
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
        effect: "",
        effects: [
            {
                id: `${TP_GRANT_NX}-e1`,
                kind: "keywordGrant",
                keyword: "tpArmor",
                levels: [1],
                target: "ownAll",
                sourceLevels: [1],
            },
        ],
    },
    {
        cardId: TP_TIMED_MAGIC,
        name: "TP装甲期間付与マジック",
        type: "magic",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${TP_TIMED_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "timedEffect",
                    duration: "turn",
                    content: [{ type: "keyword", keyword: "tpArmor", sourceLevels: [1] }],
                },
            },
        ],
    },
    {
        cardId: OPP_SP_DESTROY,
        name: "相手破壊スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 5000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_SP_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    // Q1364：破壊してからコア+2（Lv1で破壊判定→TP装甲:Lv1に防がれる）
    {
        cardId: OPP_SP_DESTROY_THEN_CORE,
        name: "Q1364先破壊スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 5000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_SP_DESTROY_THEN_CORE}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2],
                optional: false,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "destroy", count: 1 },
                        { type: "placeCores", from: "void", to: "spirit", target: "self", count: 2 },
                    ],
                },
            },
        ],
    },
    // Q1364：コア+2してLv2になってから破壊（Lv2で破壊判定→TP装甲:Lv1を突破）
    {
        cardId: OPP_SP_CORE_THEN_DESTROY,
        name: "Q1364先コアスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 5000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_SP_CORE_THEN_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2],
                optional: false,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "placeCores", from: "void", to: "spirit", target: "self", count: 2 },
                        { type: "destroy", count: 1 },
                    ],
                },
            },
        ],
    },
    // Q1363：ダイレクト合体ブレイヴの召喚時破壊（ブレイヴの効果なのでTP装甲:Lv1を突破）
    {
        cardId: OPP_BRAVE_SUMMON_DESTROY,
        name: "召喚時破壊ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_BRAVE_SUMMON_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    // 【合体中】アタック時破壊ブレイヴ（ホストスピリットの効果扱い→TP装甲:Lv1がホストLvを見る）
    {
        cardId: OPP_BRAVE_COMBINED_DESTROY,
        name: "合体中破壊ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_BRAVE_COMBINED_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                whileCombined: true,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: OPP_MAGIC_COST3,
        name: "コスト3破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_MAGIC_COST3}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    },

    // ── 3. 【VPS装甲：コスト＊】テスト用 ──
    {
        cardId: VPS_ARMOR_C5,
        name: "VPS装甲コスト5機",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["white"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "【VPS装甲：コスト5以下】",
        effects: [
            {
                id: `${VPS_ARMOR_C5}-e1`,
                kind: "keyword",
                keyword: "vpsArmor",
                levels: [1],
                sourceMaxCost: 5,
            },
        ],
    },
    {
        cardId: VPS_ARMOR_C4,
        name: "VPS装甲コスト4機",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "【VPS装甲：コスト4以下】",
        effects: [
            {
                id: `${VPS_ARMOR_C4}-e1`,
                kind: "keyword",
                keyword: "vpsArmor",
                levels: [1],
                sourceMaxCost: 4,
            },
        ],
    },
    {
        cardId: PS_ARMOR_C5,
        name: "PS装甲コスト5機",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["white"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "【PS装甲：コスト5以下】",
        effects: [
            {
                id: `${PS_ARMOR_C5}-e1`,
                kind: "keyword",
                keyword: "psArmor",
                levels: [1],
                sourceMaxCost: 5,
            },
        ],
    },
    {
        cardId: ARMOR_RED,
        name: "赤装甲スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【装甲：赤】",
        effects: [
            {
                id: `${ARMOR_RED}-e1`,
                kind: "keyword",
                keyword: "armor",
                levels: [1],
                colors: ["red"],
            },
        ],
    },
    {
        cardId: OPP_SP_C5_BOOST,
        name: "本来コスト5スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_SP_C5_BOOST}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: OPP_SP_C6_REDUCE,
        name: "本来コスト6スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_SP_C6_REDUCE}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    // Q1405：本来コスト5・アクセルコスト3のスピリット
    {
        cardId: OPP_ACCEL_C5_A3,
        name: "アクセルコスト5スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：【アクセル：コスト3】",
        effects: [
            {
                id: `${OPP_ACCEL_C5_A3}-a1`,
                kind: "handActivated",
                timing: "flash",
                cost: { pay: 3, reduction: [] },
                asSpiritEffect: true,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    // Q1406：コスト4・コスト6の召喚時破壊ブレイヴ
    {
        cardId: OPP_BRAVE_C4_SUMMON,
        name: "コスト4召喚時ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_BRAVE_C4_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: OPP_BRAVE_C6_SUMMON,
        name: "コスト6召喚時ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["red"],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_BRAVE_C6_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    // Q1407：コスト4の合体中破壊ブレイヴ＋コスト6/コスト4のホストスピリット
    {
        cardId: OPP_BRAVE_C4_COMBINED,
        name: "コスト4合体中ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${OPP_BRAVE_C4_COMBINED}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                whileCombined: true,
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: OPP_HOST_C6,
        name: "本来コスト6ホスト",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: OPP_HOST_C4,
        name: "本来コスト4ホスト",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: OPP_NX_C5,
        name: "本来コスト5ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 5,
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
    // 「【PS装甲】/【VPS装甲】以外では防げない」貫通マジック
    {
        cardId: OPP_MAGIC_PIERCE_PS_VPS,
        name: "PS・VPS以外貫通マジック",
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
        effect: "",
        effects: [
            {
                id: `${OPP_MAGIC_PIERCE_PS_VPS}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "destroy",
                    count: 1,
                    pierce: { stoppedOnlyBy: ["psArmor", "vpsArmor"] },
                },
            },
        ],
    },
    // 「装甲と名のつく効果で防げない」貫通マジック
    {
        cardId: OPP_MAGIC_PIERCE_ALL_ARMOR,
        name: "全装甲貫通マジック",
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
        effect: "",
        effects: [
            {
                id: `${OPP_MAGIC_PIERCE_ALL_ARMOR}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "destroy",
                    count: 1,
                    pierce: { notStoppedBy: ALL_ARMOR_NAMES },
                },
            },
        ],
    },
    // アーマーパージ相当（armorDisabledForPid）
    {
        cardId: OPP_MAGIC_ARMOR_PURGE,
        name: "装甲無効マジック",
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
        effect: "",
        effects: [
            {
                id: `${OPP_MAGIC_ARMOR_PURGE}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "timedEffect",
                    side: "opponent",
                    duration: "turn",
                    content: [{ type: "playerRule", rule: { type: "armorDisabledForPid" } }],
                },
            },
        ],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function makeGame(id: string, phase: "main" | "attack" = "attack"): GameState {
    const deck = { [VANILLA]: 40 }
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = phase
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

try {
    console.log("=== 1. 《零転醒》表裏検証（data/validateFaces.ts） ===")
    {
        const frontZero = getCard(ZERO_SP_A)
        const backZero = getCard(ZERO_SP_B)
        assert(findFacePairIssues([frontZero, backZero]).length === 0, "零転醒（countMax:0）＋裏（countOnFlip:0）は検証を通る")

        // 零転醒の裏が countOnFlip: 1 なら落ちる
        const badBackCount1 = { ...backZero, countOnFlip: 1 } as CardData
        assert(findFacePairIssues([frontZero, badBackCount1]).length > 0, "零転醒の裏面が countOnFlip:1 なら検証で落ちる")

        // 通常転醒の裏が countOnFlip: 0 なら落ちる
        const normalFront = {
            ...frontZero,
            cardId: "TEST-P2472-NORM_A",
            backFace: "TEST-P2472-NORM_B",
            rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
        } as CardData
        const badNormalBack = { ...backZero, cardId: "TEST-P2472-NORM_B", frontFace: "TEST-P2472-NORM_A", countOnFlip: 0 } as CardData
        assert(findFacePairIssues([normalFront, badNormalBack]).length > 0, "通常転醒の裏面が countOnFlip:0 なら検証で落ちる")

        // 零転醒の countMax が 0 以外なら落ちる（JSON 読み込み時の実行時検査）
        const badZeroCountMax = {
            ...frontZero,
            rebirth: [{ name: "零転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
        } as unknown as CardData
        assert(findFacePairIssues([badZeroCountMax, backZero]).length > 0, "零転醒の countMax が 0 以外なら検証で落ちる")

        // 同一表面に零転醒と通常転醒を混在させると落ちる
        const mixedFront = {
            ...frontZero,
            rebirth: [
                { name: "零転醒", levels: [1], countMax: 0, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null },
                { name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null },
            ],
        } as CardData
        assert(findFacePairIssues([mixedFront, backZero]).length > 0, "零転醒と通常転醒の混在は検証で落ちる")
    }

    console.log("=== 2. 《零転醒》基本挙動・UI・誘発・非カウント（Q1308・Q1309） ===")
    {
        const s = makeGame("t2472-zero-basic", "attack")
        s.interactiveTargets = true
        const sp = putOnField(s, "p1", ZERO_SP_A, 1)
        putOnField(s, "p1", ALLY_WATCH_FLIP, 1)
        putOnField(s, "p1", ALLY_WATCH_COUNT, 1)
        const handBefore = s.players.p1.hand.length
        const addedEvents: GameEvent[] = []
        assert(act(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "カウント0で零転醒スピリットがアタック")
        addedEvents.push(...s.events)
        assert(s.pendingChoice !== undefined, "対話モードで零転醒の選択待ちが出る")
        const rbInfo = s.pendingChoice!.optionCards?.[0]?.rebirth
        assert(rbInfo?.rebirthName === "零転醒", `RebirthOptionInfo.rebirthName が "零転醒"（実際: ${rbInfo?.rebirthName}）`)
        assert(s.pendingChoice!.prompt.includes("零転醒"), `選択見出しに「零転醒」が入る（実際: ${s.pendingChoice!.prompt}）`)
        const opt = s.pendingChoice!.options?.find((o) => o.includes("零転醒"))
        assert(opt !== undefined, `選択肢ラベルに「を零転醒」が入る（実際: ${JSON.stringify(s.pendingChoice!.options)}）`)

        assert(act(s, "p1", { type: "resolveChoice", option: opt! }) === null, "零転醒を選択して実行")
        addedEvents.push(...s.events)
        // 同時誘発の選択があればすべて消化
        let guard = 0
        while (s.pendingChoice && guard++ < 10) {
            const firstOpt = s.pendingChoice.options?.[0]
            assert(firstOpt !== undefined, "同時誘発の選択肢がある")
            assert(act(s, "p1", { type: "resolveChoice", option: firstOpt! }) === null, "同時誘発を解決")
            addedEvents.push(...s.events)
        }

        assert(sp.cardId === ZERO_SP_B, "零転醒で裏面に裏返った")
        assert(countOf(s, "p1") === 0, "零転醒ではカウントが増えない（0のまま）")
        const flipEv = addedEvents.find((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
        assert(flipEv !== undefined && flipEv.cause.kind === "rebirth" && flipEv.cause.name === "零転醒", "flip イベントの cause.name が「零転醒」")
        assert(!addedEvents.some((e) => e.type === "countUp"), "零転醒では countUp イベントが出ない")
        // Q1308（onFlip: +1ドロー）＋ Q1309（ownFlipped: +1ドロー）＝ +2ドロー。ownCountIncreased(+2) は発動しない
        assert(s.players.p1.hand.length === handBefore + 2, `Q1308/Q1309: onFlip(+1)とownFlipped(+1)が発揮し、ownCountIncreased(+2)は発揮しない（手札増分: ${s.players.p1.hand.length - handBefore}）`)
    }

    console.log("=== 3. 《零転醒》不可条件：カウント1以上・カウント6扱い（Q23190）・転醒不可（Q1310）・フラッシュUI ===")
    {
        // カウント1以上なら零転醒不可
        const s1 = makeGame("t2472-zero-count1", "attack")
        addCount(s1, "p1", 1)
        const sp1 = putOnField(s1, "p1", ZERO_SP_A, 1)
        assert(act(s1, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "カウント1でアタック")
        assert(sp1.cardId === ZERO_SP_A, "カウント1以上では零転醒できない")

        // Q23190：実カウント0でも「カウントを6として扱う」間は零転醒不可
        const s2 = makeGame("t2472-zero-q23190", "attack")
        putOnField(s2, "p1", TREAT_COUNT_6, 0)
        const sp2 = putOnField(s2, "p1", ZERO_SP_A, 1)
        assert(countOf(s2, "p1") === 6, "Q23190: treatCountAs(6) によりカウントが6として扱われる")
        assert(act(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "Q23190: アタック")
        assert(sp2.cardId === ZERO_SP_A, "Q23190: カウント6扱い中は実カウント0でも零転醒できない")

        // Q1310：転醒不可効果（cantRebirthNexus）は《零転醒》も止める
        const s3 = makeGame("t2472-zero-q1310", "attack")
        const nx = putOnField(s3, "p1", ZERO_NX_A, 0)
        const atk = putOnField(s3, "p1", VANILLA, 1)
        assert(act(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言でフラッシュへ")
        assert(act(s3, "p2", { type: "pass" }) === null, "相手フラッシュパス→自分のフラッシュ")
        assert(viewFor(s3, { kind: "player", pid: "p1" }).rebirthFlash?.some((r) => r.rebirth.instanceId === nx.instanceId && r.rebirth.rebirthName === "零転醒") === true, "封じが無いときはフラッシュ零転醒候補に出る")
        putOnField(s3, "p2", CANT_REBIRTH_NX, 0)
        assert(!viewFor(s3, { kind: "player", pid: "p1" }).rebirthFlash?.some((r) => r.rebirth.instanceId === nx.instanceId), "Q1310: 転醒不可効果中は零転醒も使えない")

        // フラッシュ零転醒スピリットの rebirthFlash に rebirthName:"零転醒" が載る
        const s4 = makeGame("t2472-zero-flash-ui", "attack")
        const fsp = putOnField(s4, "p1", ZERO_FLASH_A, 1)
        assert(act(s4, "p1", { type: "attack", instanceId: fsp.instanceId }) === null, "アタック宣言")
        assert(act(s4, "p2", { type: "pass" }) === null, "相手フラッシュパス")
        const hit = viewFor(s4, { kind: "player", pid: "p1" }).rebirthFlash?.find((r) => r.rebirth.instanceId === fsp.instanceId)
        assert(hit !== undefined && hit.rebirth.rebirthName === "零転醒", "フラッシュ零転醒ボタン用に rebirthName:「零転醒」が渡る")
    }

    console.log("=== 4. flipBackToFront(cores:'keep'／スピリット表戻し・CB13-046 Q14200) ===")
    {
        // (a) 合体条件を満たすブレイヴは合体維持・コア＆ソウルコアもそのまま・カウント＆転醒誘発なし
        const s = makeGame("t2472-flip-back-keep", "main")
        const sp = putOnField(s, "p1", ZERO_SP_B, 3)
        s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
        sp.soulCoreOn = true
        const bOk = putOnField(s, "p1", BRAVE_OK_COST3, 0)
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== bOk.instanceId)
        attachBrave(s, "p1", sp, bOk)
        putOnField(s, "p1", ALLY_WATCH_FLIP, 1)
        const reserveBefore = s.players.p1.reserve
        const handBefore = s.players.p1.hand.length

        assert(act(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: `${ZERO_SP_B}-e2` }) === null, "Q14200: flipBackToFront(cores:'keep') を起動")
        assert(sp.cardId === ZERO_SP_A, "Q14200: 転醒前スピリットに戻った")
        assert(sp.cores === 3 && s.players.p1.reserve === reserveBefore, "Q14200: コアはそのまま残りリザーブは変わらない")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === sp.instanceId, "Q14200: ソウルコアもそのまま残る")
        assert(countOf(s, "p1") === 0, "Q14200: 転醒ではないのでカウントは増えない")
        assert(s.players.p1.hand.length === handBefore, "Q14200: 転醒ではないので ownFlipped は発揮しない")
        assert(sp.braveRefs?.some((r) => r.instanceId === bOk.instanceId) === true, "合体条件（コスト3以上）を満たすブレイヴは合体したまま残る")

        // (b) 戻った表面で合体条件（コスト5以上）を満たさなくなるブレイヴは分離される
        const s2 = makeGame("t2472-flip-back-sep", "main")
        const sp2 = putOnField(s2, "p1", ZERO_SP_B, 3)
        const bNg = putOnField(s2, "p1", BRAVE_NG_COST5, 0)
        s2.players.p1.field.spirits = s2.players.p1.field.spirits.filter((x) => x.instanceId !== bNg.instanceId)
        attachBrave(s2, "p1", sp2, bNg)
        assert(act(s2, "p1", { type: "activateAbility", instanceId: sp2.instanceId, effectId: `${ZERO_SP_B}-e2` }) === null, "合体条件不適合ブレイヴ付きで flipBackToFront を起動")
        assert(sp2.cardId === ZERO_SP_A, "転醒前スピリットに戻った")
        assert(!sp2.braveRefs?.some((r) => r.instanceId === bNg.instanceId), "合体条件（コスト5以上）を満たさなくなったブレイヴは分離される")
    }

    console.log("=== 5. 【TP装甲：Lv1】（Q1362・Q1363・Q1364・合体中・付与・貫通・非漏えい） ===")
    {
        // Q1362：Lv1の相手スピリット効果は防ぎ、Lv2の相手スピリット効果・マジック効果は受ける
        const s = makeGame("t2472-tp-q1362", "attack")
        const target = putOnField(s, "p2", TP_ARMOR_LV1, 1)
        const oppLv1 = putOnField(s, "p1", OPP_SP_DESTROY, 1) // Lv1
        assert(act(s, "p1", { type: "attack", instanceId: oppLv1.instanceId }) === null, "Q1362: Lv1スピリットでアタック")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "Q1362: Lv1の相手スピリット効果は【TP装甲：Lv1】で防ぐ")

        const s2 = makeGame("t2472-tp-lv2", "attack")
        const target2 = putOnField(s2, "p2", TP_ARMOR_LV1, 1)
        const oppLv2 = putOnField(s2, "p1", OPP_SP_DESTROY, 3) // Lv2
        assert(act(s2, "p1", { type: "attack", instanceId: oppLv2.instanceId }) === null, "Q1362: Lv2スピリットでアタック")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === target2.instanceId), "Q1362: Lv2の相手スピリット効果は【TP装甲：Lv1】で防げない")

        // マジック効果は【TP装甲：Lv1】で防げない
        const s3 = makeGame("t2472-tp-magic", "main")
        const target3 = putOnField(s3, "p2", TP_ARMOR_LV1, 1)
        s3.players.p1.hand = [OPP_MAGIC_COST3]
        assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手マジックを使用")
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === target3.instanceId), "Q1362: マジック効果は【TP装甲：Lv1】で防げない")

        // Q1363：Lv1スピリットに直接合体したブレイヴの『このブレイヴの召喚時』効果は防げない
        const s4 = makeGame("t2472-tp-q1363", "main")
        const target4 = putOnField(s4, "p2", TP_ARMOR_LV1, 1)
        const hostLv1 = putOnField(s4, "p1", VANILLA, 1) // Lv1
        s4.players.p1.hand = [OPP_BRAVE_SUMMON_DESTROY]
        assert(act(s4, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: hostLv1.instanceId }) === null, "Q1363: Lv1スピリットに直接合体召喚")
        assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === target4.instanceId), "Q1363: ダイレクト合体ブレイヴの召喚時効果はブレイヴの効果なので【TP装甲：Lv1】で防げない")

        // 合体中効果（【合体中】）はホストスピリットの現在Lvを見る
        const s4b = makeGame("t2472-tp-combined-lv1", "attack")
        const target4b = putOnField(s4b, "p2", TP_ARMOR_LV1, 1)
        const hostC1 = putOnField(s4b, "p1", OPP_SP_DESTROY, 1) // Lv1（効果なしの代わりにホストとして使う）
        const hostVanillaLv1 = putOnField(s4b, "p1", OPP_HOST_C4, 1) // Lv1
        const brComb = putOnField(s4b, "p1", OPP_BRAVE_COMBINED_DESTROY, 0)
        s4b.players.p1.field.spirits = s4b.players.p1.field.spirits.filter((x) => x.instanceId !== brComb.instanceId && x.instanceId !== hostC1.instanceId)
        attachBrave(s4b, "p1", hostVanillaLv1, brComb)
        assert(act(s4b, "p1", { type: "attack", instanceId: hostVanillaLv1.instanceId }) === null, "Lv1合体スピリットでアタック")
        assert(s4b.players.p2.field.spirits.some((x) => x.instanceId === target4b.instanceId), "Lv1ホストの【合体中】効果は【TP装甲：Lv1】で防ぐ")

        // Q1364：破壊時点がLv1なら防ぎ、先にコアを増やしてLv2になってから破壊するなら突破する
        const s5 = makeGame("t2472-tp-q1364-a", "attack")
        const target5 = putOnField(s5, "p2", TP_ARMOR_LV1, 1)
        const q1364a = putOnField(s5, "p1", OPP_SP_DESTROY_THEN_CORE, 1) // Lv1→破壊(防がれる)→コア+2
        assert(act(s5, "p1", { type: "attack", instanceId: q1364a.instanceId }) === null, "Q1364a: 破壊後にLv2になるLv1スピリットでアタック")
        assert(s5.players.p2.field.spirits.some((x) => x.instanceId === target5.instanceId), "Q1364: 破壊解決時点でLv1なので【TP装甲：Lv1】で防ぐ")
        assert(q1364a.cores === 3, "Q1364a: 後続のコア増加は解決されてLv2になる")

        const s6 = makeGame("t2472-tp-q1364-b", "attack")
        const target6 = putOnField(s6, "p2", TP_ARMOR_LV1, 1)
        const q1364b = putOnField(s6, "p1", OPP_SP_CORE_THEN_DESTROY, 1) // Lv1→コア+2(Lv2)→破壊(突破)
        assert(act(s6, "p1", { type: "attack", instanceId: q1364b.instanceId }) === null, "Q1364b: 先にLv2になってから破壊するスピリットでアタック")
        assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === target6.instanceId), "Q1364: 破壊解決時点でLv2なので【TP装甲：Lv1】を突破して破壊する")

        // 非漏えい・効果名に「装甲」を含む・アーマーパージ非影響・継続付与・期間付与
        const s7 = makeGame("t2472-tp-meta", "main")
        const tpSp = putOnField(s7, "p2", TP_ARMOR_LV1, 1)
        assert(!spiritHasKeyword(s7, "p2", tpSp, "armor"), "【TP装甲】は【装甲】には含まれない")
        assert(!spiritHasKeyword(s7, "p2", tpSp, "psArmor"), "【TP装甲】は【PS装甲】には含まれない")
        assert(hasArmorNamedEffect(s7, tpSp), "【TP装甲】は効果名に「装甲」を含む効果として数えられる")
        // アーマーパージ後も防ぐ
        s7.players.p1.hand = [OPP_MAGIC_ARMOR_PURGE]
        assert(act(s7, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アーマーパージ相当を使用")
        const lv1Src = putOnField(s7, "p1", OPP_SP_DESTROY, 1)
        assert(boardResistanceAgainst(s7, "p2", tpSp, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: lv1Src.instanceId, sourceCardId: lv1Src.cardId }) !== null, "アーマーパージでは【TP装甲】は消えない")
        // Pierce：PS/VPS以外貫通は TP装甲を貫通、ALL_ARMOR_NAMES も TP装甲を貫通
        assert(boardResistanceAgainst(s7, "p2", tpSp, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: lv1Src.instanceId, sourceCardId: lv1Src.cardId, pierce: { stoppedOnlyBy: ["psArmor", "vpsArmor"] } }) === null, "PS/VPS装甲以外貫通は【TP装甲】を貫通する")
        assert(boardResistanceAgainst(s7, "p2", tpSp, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: lv1Src.instanceId, sourceCardId: lv1Src.cardId, pierce: { notStoppedBy: ALL_ARMOR_NAMES } }) === null, "全装甲貫通は【TP装甲】を貫通する")

        // keywordGrant & timedEffect による【TP装甲：Lv1】付与
        const s8 = makeGame("t2472-tp-grant", "main")
        const plain1 = putOnField(s8, "p2", VANILLA, 1)
        const src8 = putOnField(s8, "p1", OPP_SP_DESTROY, 1)
        putOnField(s8, "p2", TP_GRANT_NX, 0)
        assert(boardResistanceAgainst(s8, "p2", plain1, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: src8.instanceId, sourceCardId: src8.cardId }) !== null, "keywordGrant で付与した【TP装甲：Lv1】が働く")

        const s9 = makeGame("t2472-tp-timed", "main")
        const plain2 = putOnField(s9, "p2", VANILLA, 1)
        const src9 = putOnField(s9, "p1", OPP_SP_DESTROY, 1)
        const tpMagicEff = getCard(TP_TIMED_MAGIC).effects[0]!
        if (tpMagicEff.kind === "magic") {
            resolveAction(s9, "p2", null, tpMagicEff.action, plain2.instanceId, ["white"], "magic", undefined, undefined, TP_TIMED_MAGIC)
        }
        assert(boardResistanceAgainst(s9, "p2", plain2, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: src9.instanceId, sourceCardId: src9.cardId }) !== null, "timedEffect で付与した【TP装甲：Lv1】が働く")
    }

    console.log("=== 6. 【VPS装甲：コスト＊】（Q1404・Q1405・Q1406・Q1407・Q1408・貫通・非漏えい） ===")
    {
        // Q1404：【PS装甲】として扱わない／本来のコストで判定（実効コスト増減の影響を受けない）
        const s = makeGame("t2472-vps-q1404", "attack")
        const vps5 = putOnField(s, "p2", VPS_ARMOR_C5, 1)
        assert(!spiritHasKeyword(s, "p2", vps5, "psArmor"), "Q1404: 【VPS装甲】は【PS装甲】として扱わない")
        assert(!spiritHasKeyword(s, "p2", vps5, "armor"), "【VPS装甲】は【装甲】には含まれない")
        assert(hasArmorNamedEffect(s, vps5), "【VPS装甲】は効果名に「装甲」を含む効果として数えられる")

        // 本来コスト5のスピリットをコスト+2（実効コスト7）にしても、【VPS装甲：コスト5以下】は防ぐ
        const spC5 = putOnField(s, "p1", OPP_SP_C5_BOOST, 1)
        resolveAction(s, "p1", null, { type: "timedEffect", duration: "turn", content: [{ type: "cost", amount: 2 }] }, spC5.instanceId)
        assert(act(s, "p1", { type: "attack", instanceId: spC5.instanceId }) === null, "Q1404: 実効コスト7になった本来コスト5スピリットでアタック")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === vps5.instanceId), "Q1404: 本来のコストは5なので【VPS装甲：コスト5以下】で防ぐ")

        // 対照：同じ条件で【PS装甲：コスト5以下】は実効コスト7なので防げない
        const sPs = makeGame("t2472-ps-contrast", "attack")
        const ps5 = putOnField(sPs, "p2", PS_ARMOR_C5, 1)
        const spC5Ps = putOnField(sPs, "p1", OPP_SP_C5_BOOST, 1)
        resolveAction(sPs, "p1", null, { type: "timedEffect", duration: "turn", content: [{ type: "cost", amount: 2 }] }, spC5Ps.instanceId)
        assert(act(sPs, "p1", { type: "attack", instanceId: spC5Ps.instanceId }) === null, "対照: PS装甲への実効コスト7アタック")
        assert(!sPs.players.p2.field.spirits.some((x) => x.instanceId === ps5.instanceId), "対照: 【PS装甲：コスト5以下】は実効コスト7を防げない")

        // 本来コスト6のスピリットをコスト-2（実効コスト4）にしても、【VPS装甲：コスト5以下】は防げない
        const s2 = makeGame("t2472-vps-q1404-minus", "attack")
        const vps5b = putOnField(s2, "p2", VPS_ARMOR_C5, 1)
        const spC6 = putOnField(s2, "p1", OPP_SP_C6_REDUCE, 1)
        resolveAction(s2, "p1", null, { type: "timedEffect", duration: "turn", content: [{ type: "cost", amount: -2 }] }, spC6.instanceId)
        assert(act(s2, "p1", { type: "attack", instanceId: spC6.instanceId }) === null, "Q1404: 実効コスト4になった本来コスト6スピリットでアタック")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === vps5b.instanceId), "Q1404: 本来のコストは6なので【VPS装甲：コスト5以下】で防げない")

        // Q1405：【アクセル】はアクセルコスト(3)ではなくスピリットの本来のコスト(5)で判定する
        const s3 = makeGame("t2472-vps-q1405-pass", "main")
        const vps4 = putOnField(s3, "p2", VPS_ARMOR_C4, 1)
        s3.players.p1.hand = [OPP_ACCEL_C5_A3]
        assert(act(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${OPP_ACCEL_C5_A3}-a1` }) === null, "Q1405: コスト5(アクセル3)を使用")
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === vps4.instanceId), "Q1405: 本来コスト5の【アクセル】は【VPS装甲：コスト4以下】を突破する")

        const s3b = makeGame("t2472-vps-q1405-block", "main")
        const vps5c = putOnField(s3b, "p2", VPS_ARMOR_C5, 1)
        s3b.players.p1.hand = [OPP_ACCEL_C5_A3]
        assert(act(s3b, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${OPP_ACCEL_C5_A3}-a1` }) === null, "Q1405: コスト5(アクセル3)を使用（VPS5相手）")
        assert(s3b.players.p2.field.spirits.some((x) => x.instanceId === vps5c.instanceId), "Q1405: 本来コスト5の【アクセル】は【VPS装甲：コスト5以下】で防ぐ")

        // Q1406：直接合体したブレイヴの『このブレイヴの召喚時』効果はブレイヴの本来のコストで判定する
        const s4 = makeGame("t2472-vps-q1406-block", "main")
        const vps4b = putOnField(s4, "p2", VPS_ARMOR_C4, 1)
        const host6 = putOnField(s4, "p1", OPP_HOST_C6, 1)
        s4.players.p1.hand = [OPP_BRAVE_C4_SUMMON]
        assert(act(s4, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host6.instanceId }) === null, "Q1406: コスト4ブレイヴをコスト6スピリットに直接合体召喚")
        assert(s4.players.p2.field.spirits.some((x) => x.instanceId === vps4b.instanceId), "Q1406: ブレイヴ本来のコストは4なので【VPS装甲：コスト4以下】で防ぐ")

        const s4b = makeGame("t2472-vps-q1406-pass", "main")
        const vps4c = putOnField(s4b, "p2", VPS_ARMOR_C4, 1)
        const host4 = putOnField(s4b, "p1", OPP_HOST_C4, 1)
        s4b.players.p1.hand = [OPP_BRAVE_C6_SUMMON]
        assert(act(s4b, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host4.instanceId }) === null, "Q1406: コスト6ブレイヴをコスト4スピリットに直接合体召喚")
        assert(!s4b.players.p2.field.spirits.some((x) => x.instanceId === vps4c.instanceId), "Q1406: ブレイヴ本来のコストは6なので【VPS装甲：コスト4以下】を突破する")

        // Q1407：【合体中】効果は合体先スピリットの本来のコストで判定する（ブレイヴのコスト加算はしない）
        const s5 = makeGame("t2472-vps-q1407-pass", "attack")
        const vps5d = putOnField(s5, "p2", VPS_ARMOR_C5, 1)
        const host6b = putOnField(s5, "p1", OPP_HOST_C6, 1)
        const brC4a = putOnField(s5, "p1", OPP_BRAVE_C4_COMBINED, 0)
        s5.players.p1.field.spirits = s5.players.p1.field.spirits.filter((x) => x.instanceId !== brC4a.instanceId)
        attachBrave(s5, "p1", host6b, brC4a)
        assert(act(s5, "p1", { type: "attack", instanceId: host6b.instanceId }) === null, "Q1407: コスト6ホスト＋コスト4ブレイヴでアタック")
        assert(!s5.players.p2.field.spirits.some((x) => x.instanceId === vps5d.instanceId), "Q1407: 合体先スピリットの本来のコストは6なので【VPS装甲：コスト5以下】を突破する")

        const s5b = makeGame("t2472-vps-q1407-block", "attack")
        const vps4d = putOnField(s5b, "p2", VPS_ARMOR_C4, 1)
        const host4b = putOnField(s5b, "p1", OPP_HOST_C4, 1)
        const brC4b = putOnField(s5b, "p1", OPP_BRAVE_C4_COMBINED, 0)
        s5b.players.p1.field.spirits = s5b.players.p1.field.spirits.filter((x) => x.instanceId !== brC4b.instanceId)
        attachBrave(s5b, "p1", host4b, brC4b) // 合計コスト8だがホスト本来コストは4
        assert(act(s5b, "p1", { type: "attack", instanceId: host4b.instanceId }) === null, "Q1407: コスト4ホスト＋コスト4ブレイヴ（合計8）でアタック")
        assert(s5b.players.p2.field.spirits.some((x) => x.instanceId === vps4d.instanceId), "Q1407: 合体合計8でもホスト本来のコストは4なので【VPS装甲：コスト4以下】で防ぐ")

        // Q1408：ミラージュ（場外のネクサスカード）はネクサス本来のコスト（5）で判定する
        const s6 = makeGame("t2472-vps-q1408", "main")
        const vps4e = putOnField(s6, "p2", VPS_ARMOR_C4, 1)
        const vps5e = putOnField(s6, "p2", VPS_ARMOR_C5, 1)
        assert(resolveSourceOriginalCosts(s6, undefined, OPP_NX_C5, "nexus")?.[0] === 5, "Q1408: 場外ネクサス本来のコストは5")
        assert(boardResistanceAgainst(s6, "p2", vps4e, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "nexus", sourceCardId: OPP_NX_C5 }) === null, "Q1408: 本来コスト5のミラージュは【VPS装甲：コスト4以下】を突破する")
        assert(boardResistanceAgainst(s6, "p2", vps5e, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "nexus", sourceCardId: OPP_NX_C5 }) !== null, "Q1408: 本来コスト5のミラージュは【VPS装甲：コスト5以下】で防ぐ")

        // Pierce：「【PS装甲】/【VPS装甲】以外では防げない」・ALL_ARMOR_NAMES・アーマーパージ非影響
        const s7 = makeGame("t2472-vps-pierce", "main")
        const vps5f = putOnField(s7, "p2", VPS_ARMOR_C5, 1)
        s7.players.p1.hand = [OPP_MAGIC_PIERCE_PS_VPS]
        assert(act(s7, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "PS/VPS以外貫通マジック(コスト4)をVPS5に使用")
        assert(s7.players.p2.field.spirits.some((x) => x.instanceId === vps5f.instanceId), "【PS装甲】/【VPS装甲】以外では防げない効果は【VPS装甲】で防げる")

        const s7b = makeGame("t2472-vps-pierce-armor", "main")
        const armorRed = putOnField(s7b, "p2", ARMOR_RED, 1)
        s7b.players.p1.hand = [OPP_MAGIC_PIERCE_PS_VPS]
        assert(act(s7b, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "PS/VPS以外貫通マジックを【装甲：赤】に使用")
        assert(!s7b.players.p2.field.spirits.some((x) => x.instanceId === armorRed.instanceId), "【PS装甲】/【VPS装甲】以外では防げない効果は【装甲：赤】を貫通する")

        const s7c = makeGame("t2472-vps-pierce-all", "main")
        const vps5g = putOnField(s7c, "p2", VPS_ARMOR_C5, 1)
        s7c.players.p1.hand = [OPP_MAGIC_PIERCE_ALL_ARMOR]
        assert(act(s7c, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "全装甲貫通マジック(コスト4)をVPS5に使用")
        assert(!s7c.players.p2.field.spirits.some((x) => x.instanceId === vps5g.instanceId), "ALL_ARMOR_NAMES 貫通は【VPS装甲】を貫通する")

        const s7d = makeGame("t2472-vps-purge", "main")
        const vps5h = putOnField(s7d, "p2", VPS_ARMOR_C5, 1)
        s7d.players.p1.hand = [OPP_MAGIC_ARMOR_PURGE, OPP_MAGIC_COST3]
        assert(act(s7d, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アーマーパージ相当を使用")
        assert(act(s7d, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "コスト3マジックを使用")
        assert(s7d.players.p2.field.spirits.some((x) => x.instanceId === vps5h.instanceId), "アーマーパージでは【VPS装甲】は消えない")
    }
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}

console.log("すべてのチェックに合格しました 🎉（part2472）")
