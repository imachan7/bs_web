// smoke パート2037（BS45-u12 10枚 + BS45-010 + BS45-063 計12枚。docs/design/BS45_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveCost } from "../../shared/cost"
import { countSymbols, currentLevel, instHasColor } from "../../shared/rules"
import { grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { kourinCheckCard } from "../../shared/rules/kourin"
import { matchesPick } from "../../shared/rules/cardPick"
import { activatableAbilities } from "../../shared/rules/activation"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"
import type { CardData } from "../../server/src/type"

// 既存カード
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫1色）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色）
const GW_MULTI = "BS44-XX02" // 創界神ロロ（6色）
const NEXUS_PURPLE = "BS44-075" // オシリスの地底神殿（紫・通常ネクサス）
const NEXUS_BLUE_PYRAMID = "BS44-083" // サファイアの海上ピラミッド（青・Lv2手札青1枚デッキ下→ドロー+1）
const MAKAI_SHOGUN = "BS01-X02" // 魔界七将デスペラード（紫・スピリット）

// 対象12枚
const C_010 = "BS45-010" // 雷神獣皇サンダー・Z・レオン（CardPick.onlyColor）
const C_034 = "BS45-034" // ハンター・アクタイオーン（G45-7）
const C_058 = "BS45-058" // 砂海神官カルダーン（G45-13, G45-14）
const C_061 = "BS45-061" // 砂海の重戦士アルマフド（G45-15）
const C_062 = "BS45-062" // 砂海賊王ロバセネブ（G45-16）
const C_063 = "BS45-063" // 砂海の弓兵ガゼリク（トラッシュネクサス軽減）
const C_064 = "BS45-064" // 冒険巨人ジョーンズ（G45-15）
const C_085 = "BS45-085" // 融合世界デルポ＝ナイラック（G45-18）
const C_088 = "BS45-088" // アルテミスの泉（G45-19, G45-20）
const C_089 = "BS45-089" // イシスの花園神殿（G45-21）
const C_090 = "BS45-090" // セトの剛腕神殿（G45-14, G45-22）
const C_092 = "BS45-092" // リターンセブンショーグン（G45-23）

// テスト用ダミーカード（創界神イシス・創界神セトは後続ユニットのためダミーで検証）
const D_GW_ISIS = "ZTEST2037-GW-ISIS"
const D_GW_SETH = "ZTEST2037-GW-SETH"
const D_GW_BLUE = "ZTEST2037-GW-BLUE"
const D_SP_BLUE_3 = "ZTEST2037-SP-B3"
const D_SP_BLUE_5 = "ZTEST2037-SP-B5"
const D_SP_RED_5 = "ZTEST2037-SP-R5"
const D_ULT_BLUE_5 = "ZTEST2037-ULT-B5"
const D_BRAVE_BLUE_3 = "ZTEST2037-BRV-B3"
const D_KOURIN_BLUE = "ZTEST2037-KR-BLUE"
const D_KOURIN_BLUE_MAIN = "ZTEST2037-KR-BMAIN"
const D_KOURIN_BLUE_TEG = "ZTEST2037-KR-BTEG"
const D_KOURIN_BLUE_IMMUNE = "ZTEST2037-KR-BIMM"
const D_SP_RED_IMMUNE = "ZTEST2037-SP-RIMM"
const D_NEXUS_BLUE_KR = "ZTEST2037-NX-BKR"
const D_SP_TENREI = "ZTEST2037-SP-TENREI"
const D_SP_VOID_WATCH = "ZTEST2037-SP-VOIDWATCH"

const DUMMIES: CardData[] = [
    {
        cardId: D_GW_ISIS,
        name: "創界神イシス",
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 4, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        oracle: { targets: [{ cardType: "spirit", family: ["天霊"] }], limit: null },
        effect: "テスト用創界神イシス",
        effects: [],
    },
    {
        cardId: D_GW_SETH,
        name: "創界神セト",
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 3, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        oracle: { targets: [{ cardType: "spirit", family: ["界渡"] }], limit: null },
        effect: "テスト用創界神セト",
        effects: [],
    },
    {
        cardId: D_GW_BLUE,
        name: "テスト青創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        oracle: { targets: [{ cardType: "spirit", color: "blue" }], limit: null },
        effect: "テスト用青創界神",
        effects: [],
    },
    {
        cardId: D_SP_BLUE_3,
        name: "テスト青スピリット3",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SP_BLUE_5,
        name: "テスト青スピリット5",
        type: "spirit",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SP_RED_5,
        name: "テスト赤スピリット5",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_ULT_BLUE_5,
        name: "テスト青アルティメット5",
        type: "ultimate",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_BRAVE_BLUE_3,
        name: "テスト青ブレイヴ3",
        type: "brave",
        braveKind: "normal",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["造兵"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        braveCondition: { minCost: 3 },
        effect: "",
        effects: [
            {
                id: `${D_BRAVE_BLUE_3}-e1`,
                kind: "kourinOntoGrant",
                levels: [1],
                grant: { onto: "self", filter: {}, phaseTurn: "any", minCores: 0, conditionIgnoreWhen: null },
            },
        ],
    },
    {
        cardId: D_KOURIN_BLUE,
        name: "テスト青煌臨",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: true,
        rarity: "R",
        limited: false,
        effect: "フラッシュ《煌臨：コスト5以上》『お互いのアタックステップ』",
        effects: [
            {
                id: `${D_KOURIN_BLUE}-e1`,
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 5 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
            {
                id: `${D_KOURIN_BLUE}-e2`,
                kind: "kourinOntoGrant",
                levels: null,
                grant: { onto: "nexus", filter: {} },
            },
        ],
    },
    {
        cardId: D_KOURIN_BLUE_MAIN,
        name: "テスト青メイン煌臨",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: true,
        rarity: "R",
        limited: false,
        effect: "《煌臨：コスト5以上》『自分のターン』",
        effects: [
            {
                id: `${D_KOURIN_BLUE_MAIN}-e1`,
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 5 } },
                window: { phase: "any", turn: "own", timing: "flash" },
            },
        ],
    },
    {
        cardId: D_KOURIN_BLUE_TEG,
        name: "テスト青手元煌臨",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: true,
        rarity: "R",
        limited: false,
        effect: "手元からも《煌臨：コスト5以上》『お互いのアタックステップ』",
        effects: [
            {
                id: `${D_KOURIN_BLUE_TEG}-e1`,
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand", "tegamoto"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 5 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ],
    },
    {
        cardId: D_KOURIN_BLUE_IMMUNE,
        name: "テスト青耐性煌臨",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: ["獣頭"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: true,
        rarity: "R",
        limited: false,
        effect: "手札耐性＋《煌臨：コスト5以上》",
        effects: [
            {
                id: `${D_KOURIN_BLUE_IMMUNE}-e1`,
                kind: "cardSelfImmunity",
                zones: ["hand"],
                from: "opponent",
            },
            {
                id: `${D_KOURIN_BLUE_IMMUNE}-e2`,
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 5 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ],
    },
    {
        cardId: D_SP_RED_IMMUNE,
        name: "テスト赤耐性スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【装甲：青】",
        effects: [
            {
                id: `${D_SP_RED_IMMUNE}-e1`,
                kind: "keyword",
                keyword: "armor",
                levels: [1],
                colors: ["blue"],
            },
        ],
    },
    {
        cardId: D_NEXUS_BLUE_KR,
        name: "テスト青煌臨先ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SP_TENREI,
        name: "テスト天霊スピリット",
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["天霊"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SP_VOID_WATCH,
        name: "テストボイドコア増加監視",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["機獣"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "ボイドからコアが増えたとき回復",
        effects: [
            {
                id: `${D_SP_VOID_WATCH}-e1`,
                kind: "fieldEvent",
                event: "coresGainedFromVoid",
                alsoOracle: true,
                levels: [1],
                action: { type: "refresh", target: "self" },
            },
        ],
    },
]

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err}`)
}

function setupGame(interactive = false): GameState {
    const state = createGame("t2037", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.interactiveTargets = interactive
    state.phase = "main"
    state.turnPlayer = "p1"
    state.turn = 2
    state.players.p1.deck = Array(20).fill(VANILLA_RED)
    state.players.p2.deck = Array(20).fill(VANILLA_RED)
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.hand = []
    state.players.p2.hand = []
    return state
}

function addSp(state: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.spirits.push(inst)
    return inst
}

function addNx(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.nexuses.push(inst)
    return inst
}

function addGw(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.grandwalkers.push(inst)
    return inst
}

function addUlt(state: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.ultimates.push(inst)
    return inst
}

function registerDummies(): void {
    for (const d of DUMMIES) CARD_DB.set(d.cardId, d)
}

function unregisterDummies(): void {
    for (const d of DUMMIES) CARD_DB.delete(d.cardId)
}

export function runPart2037(): void {
    console.log("\n=== Part 2037: BS45-u12 10枚 + BS45-010 + BS45-063 ===")
    registerDummies()
    try {
        // 1. BS45-010: CardPick.onlyColor（単色一致・多色不一致）
        {
            const s = setupGame()
            assert(matchesPick(GW_RED, { onlyColor: ["red"] }, undefined, undefined, s, "p1"), "BS45-010: 赤1色は onlyColor:[red] に一致")
            assert(!matchesPick(GW_MULTI, { onlyColor: ["red"] }, undefined, undefined, s, "p1"), "BS45-010: 6色創界神は onlyColor:[red] に不一致")
            assert(!matchesPick(GW_WHITE, { onlyColor: ["red"] }, undefined, undefined, s, "p1"), "BS45-010: 白1色は onlyColor:[red] に不一致")
            assert(getCard(C_010).effects.length > 0, "BS45-010 がカードDBに存在する")
        }

        // 2. BS45-063: トラッシュのネクサスカードのシンボルでのみ召喚コスト軽減
        {
            const s = setupGame()
            const c063 = getCard(C_063)
            s.players.p1.hand = [C_063]
            // トラッシュ空 → コスト5
            assert(effectiveCost(s, "p1", c063) === 5, `BS45-063: トラッシュ空でコスト5 (${effectiveCost(s, "p1", c063)})`)
            // トラッシュに青スピリットだけ → 軽減不可（コスト5のまま）
            s.players.p1.trashCards = [D_SP_BLUE_3, D_SP_BLUE_5]
            assert(effectiveCost(s, "p1", c063) === 5, `BS45-063: トラッシュの青スピリットでは軽減不可 (${effectiveCost(s, "p1", c063)})`)
            // トラッシュに青ネクサス2枚 → 青軽減2つ分効いてコスト3
            s.players.p1.trashCards = [NEXUS_BLUE_PYRAMID, D_NEXUS_BLUE_KR]
            assert(effectiveCost(s, "p1", c063) === 3, `BS45-063: トラッシュの青ネクサス2枚でコスト3 (${effectiveCost(s, "p1", c063)})`)
        }

        // 3. BS45-034（G45-7）: 白創界神の《神託》でデッキからトラッシュに置かれたとき1コスト召喚
        {
            // 3a: 対話あり・白創界神の《神託》→ 1コスト支払って召喚
            const s = setupGame(true)
            s.players.p1.hand = [GW_WHITE]
            s.players.p1.deck = [C_034, VANILLA_RED, VANILLA_RED, VANILLA_RED]
            s.players.p1.reserve = 5
            ok(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }), "BS45-034: 創界神アルテミス配置")
            assert(s.pendingChoice !== null, "BS45-034: 《神託》配置時確認が出る")
            ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "BS45-034: 《神託》実行")
            assert(s.pendingChoice !== null, "BS45-034: 1コスト召喚の確認が出る")
            ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "BS45-034: 1コスト召喚承諾")
            // 維持コア配置の選択待ちが出たら進める
            while (s.pendingChoice !== null) {
                const pc = s.pendingChoice
                const opt = pc.options?.[0]
                ok(handleAction(s, pc.pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }), "BS45-034: 召喚完了")
            }
            assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C_034), "BS45-034: フィールドに召喚された")

            // 3b: 赤創界神の《神託》では誘発しない
            const s2 = setupGame(true)
            s2.players.p1.hand = [GW_RED]
            s2.players.p1.deck = [C_034, VANILLA_RED, VANILLA_RED, VANILLA_RED]
            ok(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }), "BS45-034(不動): 赤創界神配置")
            assert(s2.pendingChoice !== null, "BS45-034(不動): 赤創界神《神託》確認")
            ok(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }), "BS45-034(不動): 赤創界神《神託》実行")
            assert(s2.pendingChoice === null, "BS45-034(不動): 赤創界神の《神託》では召喚確認が出ない")
            assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C_034), "BS45-034(不動): 召喚されない")

            // 3c: 相手の効果ドローでバウンス誘発
            const s3 = setupGame()
            addSp(s3, "p1", C_034, 1)
            addSp(s3, "p2", VANILLA_RED, 1)
            refreshLevelAsOverrides(s3)
            resolveAction(s3, "p2", null, { type: "draw", count: 1 })
            assert(s3.players.p2.field.spirits.length === 0 && s3.players.p2.hand.includes(VANILLA_RED), "BS45-034: 相手の効果ドローで相手スピリットを手札戻し")
        }

        // 4. BS45-058（G45-13 & G45-14）
        {
            // 4a: G45-13 手元から固定2コストフラッシュ召喚＆《神託》不発揮
            const s = setupGame()
            s.phase = "attack"
            const atk = addSp(s, "p1", VANILLA_RED, 1)
            const seth = addGw(s, "p1", D_GW_SETH, 0)
            s.players.p1.tegamoto.push(C_058)
            s.players.p1.reserve = 5
            refreshLevelAsOverrides(s)
            ok(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }), "BS45-058: アタック宣言")
            ok(handleAction(s, "p2", { type: "pass" }), "BS45-058: 相手フラッシュパス")
            const opts = tegamotoUsageOptions(s, "p1", 0)
            const flashOpt = opts.find((o) => o.kind === "summon")
            assert(flashOpt !== undefined && flashOpt.kind === "summon", "BS45-058: tegamotoUsageOptions に手元フラッシュ召喚が提示される")
            ok(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: flashOpt!.mode, cores: 1 }), "BS45-058: 手元から2コストフラッシュ召喚")
            assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C_058), "BS45-058: 場に召喚された")
            assert(s.players.p1.reserve === 2, `BS45-058: 固定2コスト+維持1コア消費で残り2 (${s.players.p1.reserve})`)
            assert(seth.cores === 0, `BS45-058: この効果で召喚したとき《神託》不発揮 (${seth.cores})`)

            // 4b: BS45-058-e2 相手による破壊で手元へ
            const s2 = setupGame()
            addSp(s2, "p1", C_058, 1)
            refreshLevelAsOverrides(s2)
            resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
            assert(s2.players.p1.tegamoto.includes(C_058), "BS45-058: 相手破壊で手元へ")
            assert(!s2.players.p1.trashCards.includes(C_058), "BS45-058: トラッシュには置かれない")

            // 4c: G45-14（BS45-058 Lv2）色完全一致・対象種別・ブレイヴコスト無視・耐性・手元/効果《煌臨》
            const s3 = setupGame()
            enableSoulCore(s3)
            s3.phase = "attack"
            s3.turnPlayer = "p2"
            const oppAtk = addSp(s3, "p2", VANILLA_RED, 1)
            const caldanLv2 = addSp(s3, "p2", C_058, 2) // Lv2
            const spBlue5 = addSp(s3, "p1", D_SP_BLUE_5, 1)
            const spBlue3 = addSp(s3, "p1", D_SP_BLUE_3, 1)
            const brvCombined = createInstance(D_BRAVE_BLUE_3, 1, 0)
            const spRed5 = addSp(s3, "p1", D_SP_RED_5, 1)
            const ultBlue5 = addUlt(s3, "p1", D_ULT_BLUE_5, 1)
            const brvSpirit = addSp(s3, "p1", D_BRAVE_BLUE_3, 1) // スピリット状態のブレイヴ（コスト5）
            const nxBlue = addNx(s3, "p1", D_NEXUS_BLUE_KR, 1)
            const spRedImmune = addSp(s3, "p1", D_SP_RED_IMMUNE, 1)
            attachBrave(s3, "p1", spBlue3, brvCombined)
            s3.players.p1.hand = [D_KOURIN_BLUE, D_KOURIN_BLUE_IMMUNE]
            s3.players.p1.tegamoto = [D_KOURIN_BLUE_TEG]
            refreshLevelAsOverrides(s3)
            ok(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }), "G45-14: 相手アタック宣言")

            const handMode = { from: "hand" as const, soul: "asPrinted" as const, condition: "asPrinted" as const, timing: "asPrinted" as const }
            const tegMode = { from: "tegamoto" as const, soul: "asPrinted" as const, condition: "asPrinted" as const, timing: "asPrinted" as const }
            const effMode = { from: "hand" as const, soul: "asPrinted" as const, condition: "asPrinted" as const, timing: "byEffect" as const }

            // 同色スピリット（元コスト5）→ 可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, spBlue5.instanceId) !== "string", "G45-14(BS45-058): 同色スピリットに煌臨可")
            // 同色ネクサス（BS45-058 はスピリット/ネクサス許可）→ 可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, nxBlue.instanceId) !== "string", "G45-14(BS45-058): 同色ネクサスに煌臨可")
            // 異色スピリット → 不可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, spRed5.instanceId) === "string", "G45-14(BS45-058): 異色スピリットには煌臨不可")
            // 同色アルティメット（allowedOnto に無し）→ 不可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, ultBlue5.instanceId) === "string", "G45-14(BS45-058): 同色アルティメットには煌臨不可")
            // 合体スピリット（元コスト3+ブレイヴ5=8）→ ignoreBraveCost:true で不可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, spBlue3.instanceId) === "string", "G45-14(BS45-058): 合体ブレイヴのコスト無視で元コスト3には煌臨不可")
            // スピリット状態のブレイヴ（自身のコスト5）→ Q7386 可
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, brvSpirit.instanceId) !== "string", "G45-14(BS45-058): スピリット状態のブレイヴ自身のコストは無視しない(Q7386)")
            // 手札のみ耐性 → 不可（Q7387）
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE_IMMUNE, handMode, spRed5.instanceId) === "string", "G45-14(BS45-058): 手札のみ耐性では異色煌臨不可(Q7387)")
            // 手札＋煌臨元双方耐性 → 可（Q7387）
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE_IMMUNE, handMode, spRedImmune.instanceId) !== "string", "G45-14(BS45-058): 手札＋煌臨元双方耐性なら異色煌臨可(Q7387)")
            // 手元からの《煌臨》・効果による《煌臨》も同じ所で止まる
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE_TEG, tegMode, spRed5.instanceId) === "string", "G45-14(BS45-058): 手元からの異色煌臨も同じ所で止まる")
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, effMode, spRed5.instanceId) === "string", "G45-14(BS45-058): 効果による異色煌臨も同じ所で止まる")
            // Lv1 に下がると制限消滅
            caldanLv2.cores = 1
            refreshLevelAsOverrides(s3)
            assert(typeof kourinCheckCard(s3, "p1", D_KOURIN_BLUE, handMode, spRed5.instanceId) !== "string", "G45-14(BS45-058): Lv1では制限されない")
        }

        // 5. BS45-061（G45-15）: Lv2【強襲】で創界神疲労可・Lv1不可・創界神1つにつきBP+10000
        {
            const s = setupGame()
            s.phase = "attack"
            const armahd = addSp(s, "p1", C_061, 4) // Lv2 (BP 5000)
            const gwOwn = addGw(s, "p1", D_GW_BLUE, 0)
            addGw(s, "p2", GW_RED, 0)
            refreshLevelAsOverrides(s)
            ok(handleAction(s, "p1", { type: "attack", instanceId: armahd.instanceId }), "BS45-061: Lv2アタック")
            assert(!armahd.isRested, `BS45-061: Lv2【強襲】で自創界神を疲労させて回復した (${s.log.slice(-5).join(" / ")})`)
            assert(gwOwn.isRested, "BS45-061: 自創界神が疲労している")
            assert(effectiveBp(s, "p1", armahd) === 25000, `BS45-061: 創界神2つでBP+20000 (5000+20000=25000, got ${effectiveBp(s, "p1", armahd)})`)

            // Lv1 では創界神を疲労できない
            const s2 = setupGame()
            s2.phase = "attack"
            const armahdLv1 = addSp(s2, "p1", C_061, 1) // Lv1
            const gwOwn2 = addGw(s2, "p1", D_GW_BLUE, 0)
            refreshLevelAsOverrides(s2)
            ok(handleAction(s2, "p1", { type: "attack", instanceId: armahdLv1.instanceId }), "BS45-061: Lv1アタック")
            assert(armahdLv1.isRested, "BS45-061: Lv1では創界神疲労で回復できない")
            assert(!gwOwn2.isRested, "BS45-061: Lv1では創界神は疲労しない")
        }

        // 6. BS45-062（G45-16）: 青効果デッキ下戻し→手元置換（Q7392 BS44-083）・召喚時創界神セト+1コア・砂海アタック最高コスト破壊
        {
            // 6a: Q7392 BS44-083 Lv2 で BS45-062 をデッキ下へ戻すとき手元へ置け、ドロー+1も成立
            const s = setupGame(true)
            s.phase = "start"
            s.turnPlayer = "p1"
            addNx(s, "p1", NEXUS_BLUE_PYRAMID, 2) // Lv2
            s.players.p1.hand = [C_062]
            refreshLevelAsOverrides(s)
            runTurnStart(s)
            assert(s.pendingChoice !== null, "BS45-062(Q7392): BS44-083 Lv2 発動確認")
            ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "BS45-062(Q7392): BS44-083 実行")
            assert(s.pendingChoice !== null, "BS45-062(Q7392): BS45-062 を手元に置く確認が出る")
            ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "BS45-062(Q7392): 手元に置く")
            assert(s.players.p1.tegamoto.includes(C_062), "BS45-062(Q7392): 手元に置かれた")
            assert(s.players.p1.hand.length === 2, `BS45-062(Q7392): ドロー+1が成立し2枚ドロー (${s.players.p1.hand.length})`)

            // 6b: 自分の赤効果では手元に置けない（デッキ下へ戻る）
            const s2 = setupGame()
            s2.players.p1.hand = [C_062]
            const redSrc = addSp(s2, "p1", VANILLA_RED, 1)
            resolveAction(s2, "p1", redSrc, { type: "moveCards", from: "hand", dest: "deckBottom", count: 1 })
            assert(!s2.players.p1.tegamoto.includes(C_062), "BS45-062(不動): 自分の赤効果では手元に置けない")
            assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === C_062, "BS45-062(不動): デッキの下に戻った")

            // 6c: 召喚時 創界神セトにコア+1 & Lv2 砂海アタックで相手最高コストスピリット破壊
            const s3 = setupGame()
            const seth = addGw(s3, "p1", D_GW_SETH, 0)
            s3.players.p1.hand = [C_062]
            s3.players.p1.reserve = 10
            const oppLow = addSp(s3, "p2", VANILLA_RED, 1) // コスト1
            const oppHigh = addSp(s3, "p2", D_SP_RED_5, 1) // コスト5
            refreshLevelAsOverrides(s3)
            ok(handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 2 }), "BS45-062: Lv2召喚")
            assert(seth.cores === 2, `BS45-062: 召喚時+1＆神託+1で創界神セトにコア2 (${seth.cores})`)
            const loba = s3.players.p1.field.spirits.find((sp) => sp.cardId === C_062)!
            s3.phase = "attack"
            ok(handleAction(s3, "p1", { type: "attack", instanceId: loba.instanceId }), "BS45-062: Lv2アタック")
            assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "BS45-062: 最もコストの高い相手スピリットが破壊された")
            assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "BS45-062: コストの低い相手スピリットは残る")
        }

        // 7. BS45-064（G45-15）: 手札コスト4・青創界神疲労で回復＆+1コア・通常ネクサス疲労で回復のみ
        {
            const s = setupGame()
            const c064 = getCard(C_064)
            s.players.p1.hand = [C_064]
            assert(effectiveCost(s, "p1", c064) === 6, "BS45-064: 創界神無しで手札コスト6")
            addGw(s, "p2", GW_RED, 0)
            assert(effectiveCost(s, "p1", c064) === 4, "BS45-064: 相手創界神ありで手札コスト4")

            // Lv2 アタック時：青創界神疲労→回復＋コア+1
            const s2 = setupGame()
            s2.phase = "attack"
            const jones = addSp(s2, "p1", C_064, 2) // Lv2
            const gwBlue = addGw(s2, "p1", D_GW_BLUE, 0)
            refreshLevelAsOverrides(s2)
            ok(handleAction(s2, "p1", { type: "attack", instanceId: jones.instanceId }), "BS45-064: 青創界神疲労アタック")
            assert(!jones.isRested, "BS45-064: 青創界神疲労で回復")
            assert(gwBlue.isRested, "BS45-064: 青創界神が疲労")
            assert(jones.cores === 3, `BS45-064: 青創界神疲労でコア+1 (2->3, got ${jones.cores})`)

            // 通常ネクサス疲労→回復のみ（コアは増えない）
            const s3 = setupGame()
            s3.phase = "attack"
            const jones2 = addSp(s3, "p1", C_064, 2)
            addNx(s3, "p1", NEXUS_BLUE_PYRAMID, 0)
            refreshLevelAsOverrides(s3)
            ok(handleAction(s3, "p1", { type: "attack", instanceId: jones2.instanceId }), "BS45-064: 通常ネクサス疲労アタック")
            assert(!jones2.isRested, "BS45-064: 通常ネクサス疲労で回復")
            assert(jones2.cores === 2, `BS45-064: 通常ネクサス疲労ではコア増えない (${jones2.cores})`)
        }

        // 8. BS45-085（G45-18）: 自分ターン中お互いの通常ネクサスのシンボルを赤＆自シンボル扱い・ターン終了で元に戻る・自身も対象
        {
            const s = setupGame()
            const delpo = addNx(s, "p1", C_085, 1) // Lv2
            const oppPurpleNx = addNx(s, "p2", NEXUS_PURPLE, 0)
            addGw(s, "p2", GW_PURPLE, 2)
            refreshLevelAsOverrides(s)

            // 自分ターン中：自身(赤)＋相手紫通常ネクサス(赤・p1扱い)＝p1の赤シンボル2、p2の紫シンボルは創界神オシリスの1のみ（通常ネクサス分は借りられている）
            assert(countSymbols(s.players.p1, ["red"]) === 2, `BS45-085: 自分ターンに自身+相手通常ネクサスで赤2 (${countSymbols(s.players.p1, ["red"])})`)
            assert(countSymbols(s.players.p2, ["purple"]) === 1, `BS45-085: 相手は紫通常ネクサスのシンボルを使えず創界神の1のみ (${countSymbols(s.players.p2, ["purple"])})`)
            // 相手の創界神ネクサスの神シンボルは対象外
            assert(countSymbols(s.players.p2, ["god"]) === 1, "BS45-085: 創界神ネクサスは対象外")
            // ネクサスの色自体は紫のまま（Q22867）
            assert(instHasColor(oppPurpleNx, "purple"), "BS45-085: ネクサスの色は変わらない(Q22867)")

            // 自分ターン終了（相手ターンになる）→ 元に戻る
            s.turnPlayer = "p2"
            refreshLevelAsOverrides(s)
            assert(countSymbols(s.players.p1, ["red"]) === 1, `BS45-085: 相手ターンでp1の赤シンボルは自身1のみに戻る (${countSymbols(s.players.p1, ["red"])})`)
            assert(countSymbols(s.players.p2, ["purple"]) === 2, `BS45-085: 相手ターンでp2の紫通常ネクサスが元に戻り紫2 (${countSymbols(s.players.p2, ["purple"])})`)

            // Lv2 メイン起動：自創界神コア1ボイド送り→1ドロー（ターン1回）
            s.turnPlayer = "p1"
            s.phase = "main"
            const gwOwn = addGw(s, "p1", GW_RED, 2)
            refreshLevelAsOverrides(s)
            const acts = activatableAbilities(s, "p1", delpo)
            assert(acts.length > 0, "BS45-085: Lv2メイン起動が使える")
            const handBefore = s.players.p1.hand.length
            ok(handleAction(s, "p1", { type: "activateAbility", instanceId: delpo.instanceId, effectId: acts[0]!.effectId }), "BS45-085: Lv2メイン起動")
            assert(gwOwn.cores === 1 && s.players.p1.hand.length === handBefore + 1, "BS45-085: コア1ボイド送り＋1ドロー")
            assert(activatableAbilities(s, "p1", delpo).length === 0, "BS45-085: ターン2回目は不可")
        }

        // 9. BS45-088（G45-19 & G45-20）: 白1色創界神《神託》置換（3択・重複不可・coresGainedFromVoid不発・coreFlow発生源）・創界神アルテミス【神域】対象2体
        {
            // 9a: 対話3択＋置換実行（コア2個・デッキ非破棄・coresGainedFromVoid不発・coreFlow fromInstanceIds=[泉]）
            const s = setupGame(true)
            const spring1 = addNx(s, "p1", C_088, 0)
            addNx(s, "p1", C_088, 0) // 2枚あっても重複不可
            const watcher = addSp(s, "p1", D_SP_VOID_WATCH, 1)
            watcher.isRested = true
            s.players.p1.hand = [GW_WHITE]
            const deckBefore = s.players.p1.deck.length
            refreshLevelAsOverrides(s)
            ok(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }), "BS45-088: 創界神アルテミス配置")
            assert(s.pendingChoice !== null, "BS45-088: 3択の確認が出る")
            assert(
                JSON.stringify(s.pendingChoice!.options) === JSON.stringify(["トラッシュに置かず、コア2個を置く", "トラッシュに置く", "置かない"]),
                `BS45-088: 選択肢は3つ (${JSON.stringify(s.pendingChoice!.options)})`,
            )
            ok(handleAction(s, "p1", { type: "resolveChoice", option: "トラッシュに置かず、コア2個を置く" }), "BS45-088: 置換を選択")
            const gw = s.players.p1.field.grandwalkers[0]!
            assert(gw.cores === 2, `BS45-088: 重複不可でコア2個のみ置かれる (${gw.cores})`)
            assert(s.players.p1.deck.length === deckBefore, "BS45-088: デッキからトラッシュに置かれない")
            assert(watcher.isRested, "BS45-088: coresGainedFromVoid は発火しない(Q623)")
            const flow = s.events.find((ev) => ev.type === "coreFlow")
            assert(
                flow !== undefined && flow.type === "coreFlow" && Array.isArray(flow.fromInstanceIds) && flow.fromInstanceIds[0] === spring1.instanceId,
                `BS45-088: coreFlow の fromInstanceIds がアルテミスの泉 (${JSON.stringify(flow)})`,
            )

            // 9b: 「置かない」を選ぶとコア0・デッキ非破棄
            const sDecline = setupGame(true)
            addNx(sDecline, "p1", C_088, 0)
            sDecline.players.p1.hand = [GW_WHITE]
            const dLen = sDecline.players.p1.deck.length
            ok(handleAction(sDecline, "p1", { type: "setNexus", handIndex: 0 }), "BS45-088(置かない): 配置")
            ok(handleAction(sDecline, "p1", { type: "resolveChoice", option: "置かない" }), "BS45-088(置かない): 選択")
            assert(sDecline.players.p1.field.grandwalkers[0]!.cores === 0 && sDecline.players.p1.deck.length === dLen, "BS45-088: 「置かない」でコア0・デッキそのまま")

            // 9c: 同名創界神が既にいる / デッキ0枚 のときは置き換えもできない
            const sDup = setupGame(true)
            addNx(sDup, "p1", C_088, 0)
            addGw(sDup, "p1", GW_WHITE, 0)
            sDup.players.p1.hand = [GW_WHITE]
            ok(handleAction(sDup, "p1", { type: "setNexus", handIndex: 0 }), "BS45-088(重複): 配置")
            assert(sDup.pendingChoice === null, "BS45-088(不動): 同名創界神が既にあるときは置き換え不可")

            const sEmpty = setupGame(true)
            addNx(sEmpty, "p1", C_088, 0)
            sEmpty.players.p1.hand = [GW_WHITE]
            sEmpty.players.p1.deck = []
            ok(handleAction(sEmpty, "p1", { type: "setNexus", handIndex: 0 }), "BS45-088(デッキ0): 配置")
            assert(sEmpty.pendingChoice === null, "BS45-088(不動): デッキ0枚のときは置き換え不可")

            // 9d: G45-20 Lv2 自分アタックステップ開始時：創界神アルテミスの【神域】対象を2体に拡張
            const sDomain = setupGame()
            sDomain.phase = "main"
            addNx(sDomain, "p1", C_088, 1) // Lv2
            const artemis = addGw(sDomain, "p1", GW_WHITE, 4) // Lv2【神域】有効
            refreshLevelAsOverrides(sDomain)
            ok(handleAction(sDomain, "p1", { type: "nextPhase" }), "BS45-088: main -> attack")
            assert(
                sDomain.timedEffects.some(
                    (t) =>
                        t.target.kind === "instance" &&
                        t.target.instanceId === artemis.instanceId &&
                        t.content.some((c) => c.type === "grandwalkerDomainTargetCount" && c.count === 2),
                ),
                "BS45-088: Lv2アタックステップ開始時で創界神アルテミスに grandwalkerDomainTargetCount:2 が付く",
            )
        }

        // 10. BS45-089（G45-21）: ドローステップ置換 + Lv2自分アタックステップ中のみ創界神イシスLv2コスト-1
        {
            const s = setupGame()
            addNx(s, "p1", C_089, 2) // Lv2
            const isis = addGw(s, "p1", D_GW_ISIS, 3) // 本来Lv2は4コア必要
            // メインステップではLv1のまま
            s.phase = "main"
            refreshLevelAsOverrides(s)
            assert(currentLevel(isis).level === 1, `BS45-089: メインステップでは創界神イシスLv1 (${currentLevel(isis).level})`)
            // 自分アタックステップではLv2コスト-1（4->3）でLv2になる
            s.phase = "attack"
            refreshLevelAsOverrides(s)
            assert(currentLevel(isis).level === 2, `BS45-089: 自分アタックステップで創界神イシスLv2 (${currentLevel(isis).level})`)
            // 相手ターンではLv1に戻る
            s.turnPlayer = "p2"
            refreshLevelAsOverrides(s)
            assert(currentLevel(isis).level === 1, "BS45-089: 相手アタックステップではLv1に戻る")

            // ドローステップ3枚オープン→天霊回収
            const s2 = setupGame()
            s2.phase = "start"
            s2.turnPlayer = "p1"
            addNx(s2, "p1", C_089, 0)
            s2.players.p1.deck = [VANILLA_RED, D_SP_TENREI, VANILLA_RED, VANILLA_RED]
            refreshLevelAsOverrides(s2)
            runTurnStart(s2)
            assert(s2.players.p1.hand.includes(D_SP_TENREI), "BS45-089: ドロー置換で天霊を手札に加えた")
            assert(s2.players.p1.hand.length === 1, `BS45-089: 通常ドローはスキップされ手札1枚 (${s2.players.p1.hand.length})`)
        }

        // 11. BS45-090（G45-14 & G45-22）: メインステップ《煌臨》禁止・ネクサス《煌臨》禁止・創界神セト【神技】コスト-1
        {
            const s = setupGame()
            enableSoulCore(s)
            addNx(s, "p1", C_090, 2) // Lv2
            const seth = addGw(s, "p1", D_GW_SETH, 3)
            const spBlue5 = addSp(s, "p1", D_SP_BLUE_5, 1)
            const nxBlue = addNx(s, "p1", D_NEXUS_BLUE_KR, 1)
            s.players.p1.hand = [D_KOURIN_BLUE, D_KOURIN_BLUE_MAIN]
            const handMode = { from: "hand" as const, soul: "asPrinted" as const, condition: "asPrinted" as const, timing: "asPrinted" as const }

            // メインステップ：同色スピリットでもメイン《煌臨》不可、セト【神技】コストは元のまま
            s.phase = "main"
            refreshLevelAsOverrides(s)
            assert(typeof kourinCheckCard(s, "p1", D_KOURIN_BLUE_MAIN, handMode, spBlue5.instanceId) === "string", "G45-14(BS45-090): メインステップで《煌臨》不可")
            assert(grandwalkerSkillCost(s, "p1", seth, 1) === 1, "G45-22(BS45-090): メインステップでは【神技：1】は1のまま")

            // アタックステップ：同色スピリット可・同色ネクサス不可・セト【神技】コスト-1（1->0, 2->1）
            s.phase = "attack"
            refreshLevelAsOverrides(s)
            ok(handleAction(s, "p1", { type: "attack", instanceId: spBlue5.instanceId }), "G45-14(BS45-090): アタック宣言")
            ok(handleAction(s, "p2", { type: "pass" }), "G45-14(BS45-090): 相手フラッシュパス")
            assert(typeof kourinCheckCard(s, "p1", D_KOURIN_BLUE, handMode, spBlue5.instanceId) !== "string", "G45-14(BS45-090): アタックステップで同色スピリットに《煌臨》可")
            assert(typeof kourinCheckCard(s, "p1", D_KOURIN_BLUE, handMode, nxBlue.instanceId) === "string", "G45-14(BS45-090): ネクサスには《煌臨》不可")
            assert(grandwalkerSkillCost(s, "p1", seth, 1) === 0, "G45-22(BS45-090): アタックステップで【神技：1】が0個になる")
            assert(grandwalkerSkillCost(s, "p1", seth, 2) === 1, "G45-22(BS45-090): アタックステップで【神技：2】が1個になる")
            // 相手のアタックステップでも -1
            s.turnPlayer = "p2"
            refreshLevelAsOverrides(s)
            assert(grandwalkerSkillCost(s, "p1", seth, 1) === 0, "G45-22(BS45-090): 相手アタックステップでも【神技：1】が0個")
        }

        // 12. BS45-092（G45-23）: 紫1色創界神から1コアボイド払いでトラッシュの「魔界七将」召喚
        {
            const s = setupGame(true)
            s.phase = "attack"
            const atk = addSp(s, "p1", VANILLA_RED, 1)
            const gwPurple = addGw(s, "p1", GW_PURPLE, 2)
            s.players.p1.trashCards = [MAKAI_SHOGUN]
            s.players.p1.hand = [C_092]
            s.players.p1.reserve = 10
            refreshLevelAsOverrides(s)

            ok(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }), "BS45-092: アタック宣言")
            ok(handleAction(s, "p2", { type: "pass" }), "BS45-092: 相手フラッシュパス")
            ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "BS45-092: フラッシュ使用")
            while (s.pendingChoice !== null) {
                const pc = s.pendingChoice
                if (pc.kind === "option") {
                    const opt = pc.options!.find((o) => o.includes("魔界七将")) ?? pc.options![0]!
                    ok(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }), "BS45-092: choice option")
                } else if (pc.kind === "card") {
                    ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 }), "BS45-092: choice card")
                } else {
                    ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "BS45-092: choice target")
                }
            }
            assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAKAI_SHOGUN), "BS45-092: トラッシュから魔界七将を召喚した")
            assert(gwPurple.cores === 1, `BS45-092: 紫1色創界神から1コアボイド払い (2->1, got ${gwPurple.cores})`)

            // 多色創界神（6色）しかいないときは召喚できない
            const s2 = setupGame()
            s2.phase = "attack"
            const atk2 = addSp(s2, "p1", VANILLA_RED, 1)
            addGw(s2, "p1", GW_MULTI, 2)
            s2.players.p1.trashCards = [MAKAI_SHOGUN]
            s2.players.p1.hand = [C_092]
            s2.players.p1.reserve = 10
            refreshLevelAsOverrides(s2)
            ok(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }), "BS45-092(不動): アタック宣言")
            ok(handleAction(s2, "p2", { type: "pass" }), "BS45-092(不動): 相手フラッシュパス")
            handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
            assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MAKAI_SHOGUN), "BS45-092(不動): 多色創界神では紫1色条件を満たさず召喚不可")
        }

        console.log("✅ part2037（BS45-u12 10枚 + BS45-010 + BS45-063）すべて通過")
    } finally {
        unregisterDummies()
    }
}

runPart2037()
