// smoke パート2493（CB16 u01：C16A-1〜C16A-8・C16A-14、および CB16-001〜018・007_B の18枚19面全効果。docs/design/TENSEI_PLAN_CB16A.md・TENSEI_PARTS_CB16A.md・CB16_QA.md）
import {
    assert,
    createGame,
    destroySpirit,
    effectiveBp,
    handleAction,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { symbolUnitsForInstance } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { attachBrave } from "../../server/src/logic/brave"
import { destroyNexus } from "../../server/src/logic/nexusDestruction"

const CB16_001 = "CB16-001" // EWACジェガン
const CB16_002 = "CB16-002" // ザクI・スナイパータイプ［カークス機］
const CB16_003 = "CB16-003" // イフリート・シュナイド
const CB16_004 = "CB16-004" // シルヴァ・バレト［ガエル機］
const CB16_005 = "CB16-005" // ゼー・ズール
const CB16_006 = "CB16-006" // バイアラン・カスタム
const CB16_007 = "CB16-007" // シナンジュ
const CB16_007_B = "CB16-007_B" // ネオ・ジオング
const CB16_008 = "CB16-008" // シャンブロ
const CB16_009 = "CB16-009" // ユニコーンガンダム［覚醒 シールド・ファンネル装備］
const CB16_010 = "CB16-010" // ユニコーンガンダム2号機 バンシィ・ノルン［デストロイモード サイコ・フィールド］
const CB16_011 = "CB16-011" // 鉄華団モビルワーカー
const CB16_012 = "CB16-012" // 百錬
const CB16_013 = "CB16-013" // 流星号［グレイズ改弐］
const CB16_014 = "CB16-014" // ガンダム・バルバトス［第1形態］
const CB16_015 = "CB16-015" // ガンダム・バルバトス［第2形態］
const CB16_016 = "CB16-016" // 漏影
const CB16_017 = "CB16-017" // ガンダム・バルバトス［第3形態］
const CB16_018 = "CB16-018" // 百里

const VANILLA = "BS01-002" // ロクケラトプス（コスト1・赤・BP1000）
const BS54_TX01 = "BS54-TX01" // 導きの少女ヴィーナ（カウントを6として扱う）
const GW_PLAIN = "BS44-CP02" // 創界神ネクサス

// テスト用の架空カード
const T_RENPO = "T2493-RENPO"
const T_LONI = "T2493-LONI"
const T_RIDDHE = "T2493-RIDDHE"
const T_FRONTAL = "T2493-FRONTAL"
const T_PURPLE_PILOT = "T2493-PURPLE-PILOT"
const T_RED_NON_PILOT_BRAVE = "T2493-RED-NON-PILOT-BRAVE"
const T_TEKKADAN_BRAVE = "T2493-TEKKADAN-BRAVE"
const T_TEKKADAN_NEXUS = "T2493-TEKKADAN-NEXUS"
const T_PLAIN_NEXUS = "T2493-PLAIN-NEXUS"
const T_UNICORN_REBIRTH = "T2493-UNICORN-REBIRTH"
const T_UNICORN_REBIRTH_B = "T2493-UNICORN-REBIRTH_B"
const T_TEKKADAN_REBIRTH = "T2493-TEKKADAN-REBIRTH"
const T_TEKKADAN_REBIRTH_B = "T2493-TEKKADAN-REBIRTH_B"
const T_OPP_ATK_TRASH = "T2493-OPP-ATK-TRASH"
const T_OPP_COMPOUND_TRASH = "T2493-OPP-COMPOUND-TRASH"
const T_ARMOR_RED = "T2493-ARMOR-RED"
const T_ARMOR_PURPLE = "T2493-ARMOR-PURPLE"
const T_ULT_OPP = "T2493-ULT-OPP"
const T_BARBATOS_6 = "T2493-BARBATOS-6"
const T_BARBATOS_7 = "T2493-BARBATOS-7"
const T_LOW_COST_3 = "T2493-LOW-COST-3"
const T_HIGH_COST_4 = "T2493-HIGH-COST-4"
const T_TWO_SYM = "T2493-TWO-SYM"

function registerTestCards(): void {
    const defs: CardData[] = [
        {
            cardId: T_RENPO, name: "テスト連邦兵", type: "spirit", colors: ["red"], cost: 2, reduction: [], family: ["MS", "連邦"],
            levels: [{ level: 1, cores: 1, bp: 2000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_LONI, name: "ロニ・ガーベイ", type: "brave", braveKind: "pilot", colors: ["red"], cost: 4, reduction: ["red", "red"], family: ["パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_RIDDHE, name: "リディ・マーセナス", type: "brave", braveKind: "pilot", colors: ["red"], cost: 4, reduction: ["red"], family: ["パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_FRONTAL, name: "フル・フロンタル", type: "brave", braveKind: "pilot", colors: ["red"], cost: 4, reduction: ["red"], family: ["パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_PURPLE_PILOT, name: "テスト紫パイロット", type: "brave", braveKind: "pilot", colors: ["purple"], cost: 4, reduction: [], family: ["パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_RED_NON_PILOT_BRAVE, name: "テスト赤非パイロットブレイヴ", type: "brave", braveKind: "normal", colors: ["red"], cost: 4, reduction: [], family: ["武装"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_TEKKADAN_BRAVE, name: "テスト鉄華団ブレイヴ", type: "brave", braveKind: "pilot", colors: ["purple"], cost: 4, reduction: [], family: ["鉄華団", "パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
            symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_TEKKADAN_NEXUS, name: "テスト鉄華団ネクサス", type: "nexus", nexusKind: "normal", colors: ["purple"], cost: 3, reduction: [], family: ["鉄華団"],
            levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_PLAIN_NEXUS, name: "テストネクサス", type: "nexus", nexusKind: "normal", colors: ["red"], cost: 3, reduction: [], family: [],
            levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_UNICORN_REBIRTH, name: "ユニコーンガンダム［テスト］", type: "spirit", colors: ["red"], cost: 5, reduction: [], family: ["MS", "連邦"],
            levels: [{ level: 1, cores: 1, bp: 5000 }], symbol: ["red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
            face: "front", backFace: T_UNICORN_REBIRTH_B,
            rebirth: [{ name: "零転醒", levels: [1], countMax: 0, when: [{ on: "flashTiming", turn: "both", condition: null }], cores: { type: "none" }, pay: null }],
        },
        {
            cardId: T_UNICORN_REBIRTH_B, name: "ユニコーンガンダム［テスト裏］", type: "spirit", colors: ["red"], cost: 7, reduction: [], family: ["MS", "連邦"],
            levels: [{ level: 1, cores: 1, bp: 9000 }], symbol: ["red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
            face: "back", frontFace: T_UNICORN_REBIRTH, countOnFlip: 0,
        },
        {
            cardId: T_TEKKADAN_REBIRTH, name: "テスト鉄華団転醒", type: "spirit", colors: ["purple"], cost: 5, reduction: [], family: ["MS", "鉄華団"],
            levels: [{ level: 1, cores: 1, bp: 5000 }], symbol: ["purple"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
            face: "front", backFace: T_TEKKADAN_REBIRTH_B,
            rebirth: [{ name: "零転醒", levels: [1], countMax: 0, when: [{ on: "flashTiming", turn: "both", condition: null }], cores: { type: "none" }, pay: null }],
        },
        {
            cardId: T_TEKKADAN_REBIRTH_B, name: "テスト鉄華団転醒裏", type: "spirit", colors: ["purple"], cost: 7, reduction: [], family: ["MS", "鉄華団"],
            levels: [{ level: 1, cores: 1, bp: 9000 }], symbol: ["purple"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
            face: "back", frontFace: T_TEKKADAN_REBIRTH, countOnFlip: 0,
        },
        {
            cardId: T_OPP_ATK_TRASH, name: "テスト相手紫アタック時", type: "spirit", colors: ["purple"], cost: 4, reduction: [], family: ["冥主"],
            levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 6000 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "",
            effects: [
                {
                    id: "T2493-OPP-ATK-e1",
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [2],
                    optional: false,
                    action: { type: "destroy", count: 1, filter: { maxBp: 5000 } },
                },
            ],
        },
        {
            cardId: T_OPP_COMPOUND_TRASH, name: "テスト召喚アタック時", type: "spirit", colors: ["purple"], cost: 3, reduction: [], family: ["冥主"],
            levels: [{ level: 1, cores: 1, bp: 2000 }], symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "",
            effects: [
                { id: "T2493-COMP-e1a", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } },
                { id: "T2493-COMP-e1b", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } },
            ],
        },
        {
            cardId: T_ARMOR_RED, name: "テスト重装甲赤", type: "spirit", colors: ["white"], cost: 4, reduction: [], family: ["武装"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2493-AR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["red"] }],
        },
        {
            cardId: T_ARMOR_PURPLE, name: "テスト重装甲紫", type: "spirit", colors: ["white"], cost: 4, reduction: [], family: ["武装"],
            levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2493-AP-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["purple"] }],
        },
        {
            cardId: T_ULT_OPP, name: "テストアルティメット", type: "ultimate", colors: ["red"], cost: 6, reduction: [], family: ["新生"],
            levels: [{ level: 3, cores: 1, bp: 10000 }], symbol: ["ultimate"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_BARBATOS_6, name: "ガンダム・バルバトス［テスト6］", type: "spirit", colors: ["purple"], cost: 6, reduction: [], family: ["MS", "鉄華団"],
            levels: [{ level: 1, cores: 1, bp: 6000 }], symbol: ["purple"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_BARBATOS_7, name: "ガンダム・バルバトス［テスト7］", type: "spirit", colors: ["purple"], cost: 7, reduction: [], family: ["MS", "鉄華団"],
            levels: [{ level: 1, cores: 1, bp: 7000 }], symbol: ["purple"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_LOW_COST_3, name: "テスト低コスト3", type: "spirit", colors: ["red"], cost: 3, reduction: [], family: [],
            levels: [{ level: 1, cores: 1, bp: 1000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_HIGH_COST_4, name: "テスト高コスト4", type: "spirit", colors: ["red"], cost: 4, reduction: [], family: [],
            levels: [{ level: 1, cores: 1, bp: 4000 }], symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_TWO_SYM, name: "テスト2シンボル", type: "spirit", colors: ["red"], cost: 6, reduction: [], family: [],
            levels: [{ level: 1, cores: 1, bp: 5000 }], symbol: ["red", "red"], flash: false, rarity: "R", limited: false, effect: "", effects: [],
        },
    ]
    for (const d of defs) CARD_DB.set(d.cardId, d)
}

function setup(interactive = false, turn: PlayerId = "p1"): GameState {
    const deck = { [VANILLA]: 40 }
    const s = createGame("cb16u01", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = turn
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 10 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    return s
}

function drainPending(s: GameState, maxSteps = 25): void {
    for (let step = 0; step < maxSteps && s.pendingChoice; step++) {
        const c = s.pendingChoice
        if (c.kind === "option") {
            const opt = c.options?.[0]
            if (opt === undefined) throw new Error(`drainPending option has no options: ${c.prompt}`)
            const err = handleAction(s, c.pid, { type: "resolveChoice", option: opt })
            assert(!err, `drainPending option failed (${c.prompt}): ${err}`)
        } else if (c.kind === "card") {
            const idx = c.cardIndices?.[0] ?? 0
            const err = handleAction(s, c.pid, { type: "resolveChoice", cardIndex: idx })
            assert(!err, `drainPending card failed (${c.prompt}): ${err}`)
        } else if (c.kind === "target") {
            const id = c.candidates[0]
            if (id === undefined) throw new Error(`drainPending target has no candidates: ${c.prompt}`)
            const err = handleAction(s, c.pid, { type: "resolveChoice", instanceId: id })
            assert(!err, `drainPending target failed (${c.prompt}): ${err}`)
        } else {
            break
        }
    }
    assert(!s.pendingChoice, `drainPending did not finish: ${s.pendingChoice?.kind} / ${s.pendingChoice?.prompt}`)
}

function ensureOwnFlash(s: GameState): void {
    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        handleAction(s, "p2", { type: "pass" })
    }
}

export function run(): void {
    registerTestCards()

    // =========================================================================
    // 1. CB16-001 EWACジェガン（C16A-1 peekOwnDeckTop pick + revealToTake・Q14544・Lv2 BP+2000）
    // =========================================================================
    {
        // (a) 対話あり：デッキトップが「連邦」→ 見せて手札に加える
        const s = setup(true)
        putOnField(s, "p1", CB16_001, 1)
        s.players.p1.deck = [T_RENPO, VANILLA]
        handleAction(s, "p1", { type: "nextPhase" }) // main -> attack（アタックステップ開始時）
        assert(s.pendingChoice?.kind === "option", `001: アタックステップ開始時に任意確認が出る (got ${s.pendingChoice?.kind})`)
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "deck", "001: デッキ上1枚（連邦）を手札に加えるか選択が出る")
        assert(s.pendingChoice!.optional === true, "001: Q14544 連邦でも見せずに戻す（スキップ）を選べる")
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        assert(s.players.p1.hand.includes(T_RENPO), "001: 選んだ連邦カードが手札に加わる")
        assert(s.log.some((l) => l.includes("見せて手札に加え")), "001: 相手に見せて手札に加えたログが出る")
    }
    {
        // (b) Q14544：デッキトップが「連邦」だが、見せずに断ってデッキの下に戻す
        const s = setup(true)
        putOnField(s, "p1", CB16_001, 1)
        s.players.p1.deck = [T_RENPO, VANILLA]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // 見せずにスキップ
        handleAction(s, "p1", { type: "resolveChoice" })
        assert(!s.players.p1.hand.includes(T_RENPO), "001 Q14544: スキップすると手札に加わらない")
        assert(!s.log.some((l) => l.includes("見せて手札に加えた")), "001 Q14544: 相手に見せていない")
        assert(s.pendingChoice?.kind === "card" || s.pendingChoice?.kind === "option", "001 Q14544: 残ったカードをデッキの上か下に戻す選択が出る")
        if (s.pendingChoice?.kind === "card") {
            // bottom stage: pick card 0 to send to bottom
            handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! })
        } else if (s.pendingChoice?.kind === "option") {
            const bot = s.pendingChoice.options!.find((o) => o.includes("下")) ?? s.pendingChoice.options![1]!
            handleAction(s, "p1", { type: "resolveChoice", option: bot })
        }
        drainPending(s)
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === T_RENPO, "001 Q14544: 下を選んだのでデッキの下に戻る")
    }
    {
        // (c) デッキトップが非「連邦」→ 手札に加えられず上か下に戻す
        const s = setup(true)
        putOnField(s, "p1", CB16_001, 1)
        s.players.p1.deck = [VANILLA, T_RENPO]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // 非連邦なので take 段階を飛ばして bottom 段階へ（スキップすれば上に戻る）
        assert(s.pendingChoice?.prompt.includes("下") || s.pendingChoice?.kind === "option", `001: 非連邦のときは手札選択にならず下/上選択になる (${s.pendingChoice?.prompt})`)
        if (s.pendingChoice?.kind === "card") {
            handleAction(s, "p1", { type: "resolveChoice" }) // 下に置かない＝上に戻す
        } else if (s.pendingChoice?.kind === "option") {
            const top = s.pendingChoice.options!.find((o) => o.includes("上")) ?? s.pendingChoice.options![0]!
            handleAction(s, "p1", { type: "resolveChoice", option: top })
        }
        drainPending(s)
        assert(s.players.p1.deck[0] === VANILLA && s.players.p1.hand.length === 0, "001: 非連邦は手札に入らず上に戻る")
    }
    {
        // (d) Lv2 オーラ：お互いのアタックステップ、相手のスピリットがいる間、他の自分の連邦 BP+2000
        const s = setup()
        const jegan = putOnField(s, "p1", CB16_001, 3) // Lv2
        const ally = putOnField(s, "p1", T_RENPO, 1) // BP2000
        const nonRenpo = putOnField(s, "p1", VANILLA, 1) // BP1000
        s.phase = "attack"
        assert(effectiveBp(s, "p1", ally) === 2000, "001-e2: 相手スピリット無しでは BP+2000 されない")
        putOnField(s, "p2", VANILLA, 1)
        assert(effectiveBp(s, "p1", ally) === 4000, "001-e2: 相手スピリットあり＋アタックステップで他の連邦が BP+2000")
        assert(effectiveBp(s, "p1", jegan) === 2000, "001-e2: 自身は対象外（excludeSelf）")
        assert(effectiveBp(s, "p1", nonRenpo) === 1000, "001-e2: 非連邦は対象外")
        s.phase = "main"
        assert(effectiveBp(s, "p1", ally) === 2000, "001-e2: メインステップでは無効")
    }

    // =========================================================================
    // 2. CB16-002 ザクI・スナイパータイプ［カークス機］（Q14545・破壊/消滅時）
    // =========================================================================
    {
        // (a) メインステップ起動：自身疲労→手札のシャンブロ・ロニ・ガーベイをフル軽減召喚（Q14545：1枚だけでも可）
        const s = setup(true)
        const zaku = putOnField(s, "p1", CB16_002, 1)
        s.players.p1.hand = [CB16_008, T_LONI]
        s.players.p1.reserve = 10
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: zaku.instanceId, effectId: "CB16-002-e1" })
        assert(!err, `002-e1 activateAbility failed: ${err}`)
        assert(zaku.isRested === true, "002-e1: 起動コストで自身が疲労")
        // 1枠目（シャンブロ）を召喚、2枠目（ロニ・ガーベイ）はスキップ（Q14545：どちらか1枚だけでも可）
        assert(s.pendingChoice?.kind === "card", `002-e1: 1枠目シャンブロの選択が出る (${s.pendingChoice?.kind})`)
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        // コア数選択や支払いなどが出たら処理、2枠目のカード選択はスキップ
        for (let step = 0; step < 15 && s.pendingChoice; step++) {
            const c = s.pendingChoice
            if (c.kind === "card" && c.optional) {
                handleAction(s, c.pid, { type: "resolveChoice" }) // 2枠目スキップ
            } else if (c.kind === "option") {
                handleAction(s, c.pid, { type: "resolveChoice", option: c.options![0]! })
            } else {
                break
            }
        }
        drainPending(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_008), "002-e1: シャンブロがフル軽減（2コスト）で召喚される")
        assert(s.players.p1.hand.includes(T_LONI), "002-e1 Q14545: ロニ・ガーベイは選ばず手札に残せる")
    }
    {
        // (b) 相手による破壊時＆消滅時：ロニ・ガーベイと合体中の自分スピリット回復＋赤シンボル+1
        for (const mode of ["destroy", "vanish"] as const) {
            const s = setup()
            const zaku = putOnField(s, "p1", CB16_002, 1)
            const host = putOnField(s, "p1", CB16_008, 1)
            const loni = putOnField(s, "p1", T_LONI, 1)
            attachBrave(s, "p1", host, loni)
            host.isRested = true
            const beforeSyms = symbolUnitsForInstance(host).length
            if (mode === "destroy") {
                destroySpirit(s, "p1", zaku.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
            } else {
                resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, zaku.instanceId)
            }
            drainPending(s)
            assert(!host.isRested, `002-e2 (${mode}): ロニ・ガーベイ合体スピリットが回復`)
            assert(symbolUnitsForInstance(host).length === beforeSyms + 1, `002-e2 (${mode}): 赤シンボルが1つ追加される`)
        }
    }

    // =========================================================================
    // 3. CB16-003 イフリート・シュナイド（フラッシュ1コストBP3000破壊・Q14546 相手の連邦でもコア+1）
    // =========================================================================
    {
        const s = setup()
        const efreet = putOnField(s, "p1", CB16_003, 2) // Lv2
        const oppRenpo = putOnField(s, "p2", T_RENPO, 1) // 相手側の連邦（BP2000）
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: efreet.instanceId })
        drainPending(s)
        assert(efreet.cores === 3, `003-e2 Q14546: 相手側の「連邦」スピリットだけでもボイドからコア+1 (got ${efreet.cores})`)
        ensureOwnFlash(s)
        const resBefore = s.players.p1.reserve
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: efreet.instanceId, effectId: "CB16-003-e1" })
        assert(!err, `003-e1 activateAbility failed: ${err}`)
        drainPending(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRenpo.instanceId), "003-e1: 1コスト支払ってBP3000以下を破壊")
        assert(s.players.p1.reserve === resBefore - 1, "003-e1: 1コスト支払われた")
    }

    // =========================================================================
    // 4. CB16-004 シルヴァ・バレト［ガエル機］（C16A-2 Q14547・C16A-3 赤パイロット/クルーブレイヴ耐性・アタック時）
    // =========================================================================
    {
        const s = setup()
        putOnField(s, "p1", CB16_004, 1)
        const uni = putOnField(s, "p1", T_UNICORN_REBIRTH, 1)
        const tek = putOnField(s, "p1", T_TEKKADAN_REBIRTH, 1)
        const atk = putOnField(s, "p1", VANILLA, 1)
        putOnField(s, "p2", BS54_TX01, 1) // 相手のカウントを6として扱う
        s.players.p1.count = 3
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        ensureOwnFlash(s)
        // 非ユニコーン（鉄華団）はカウント0扱いにならず零転醒不可
        assert(handleAction(s, "p1", { type: "rebirthFlash", instanceId: tek.instanceId }) !== null, "004-e1a C16A-2: ユニコーン以外はカウント0扱いにならない")
        // ユニコーンはカウント3＋ヴィーナ（6扱い）でもカウント0扱いで零転醒できる（Q14547）
        const rebErr = handleAction(s, "p1", { type: "rebirthFlash", instanceId: uni.instanceId })
        assert(rebErr === null, `004-e1a C16A-2 Q14547: カウント3＋ヴィーナ（6扱い）でもユニコーンの《零転醒》が可能 (${rebErr})`)
        assert(uni.cardId === T_UNICORN_REBIRTH_B, "004-e1a C16A-2: ユニコーンが裏返った")
    }
    {
        // C16A-3：赤の「パイロット」/「クルー」ブレイヴはスピリット状態・合体状態とも相手の効果で破壊されない
        const s = setup()
        const gael = putOnField(s, "p1", CB16_004, 1)
        const redPilot = putOnField(s, "p1", T_LONI, 1) // 赤・パイロット（スピリット状態）
        const purplePilot = putOnField(s, "p1", T_PURPLE_PILOT, 1) // 紫・パイロット（色不一致）
        const redNonPilot = putOnField(s, "p1", T_RED_NON_PILOT_BRAVE, 1) // 赤・武装（系統不一致）
        destroySpirit(s, "p1", redPilot.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === redPilot.instanceId), "004-e1b C16A-3: 赤パイロットブレイヴ（スピリット状態）は相手効果で破壊されない")
        destroySpirit(s, "p1", purplePilot.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === purplePilot.instanceId), "004-e1b C16A-3: 紫パイロットブレイヴは対象外で破壊される")
        destroySpirit(s, "p1", redNonPilot.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === redNonPilot.instanceId), "004-e1b C16A-3: 非パイロット/クルー赤ブレイヴは対象外で破壊される")
        // e2 アタック時：BP5000以下破壊＋1ドロー
        const opp = putOnField(s, "p2", T_RENPO, 1)
        s.players.p1.deck = [VANILLA, VANILLA]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: gael.instanceId })
        drainPending(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "004-e2: BP5000以下を破壊")
        assert(s.players.p1.hand.length === 1, "004-e2: 1枚ドロー")
    }

    // =========================================================================
    // 5. CB16-005 ゼー・ズール（召喚時5枚オープン：赤MA＆水中すべて＋赤ジオン1枚）
    // =========================================================================
    {
        const s = setup()
        s.players.p1.deck = [CB16_008, CB16_008, CB16_002, CB16_003, VANILLA] // シャンブロ×2(赤MA水中)、ザクI(赤ジオン)、イフリート(赤ジオン)、ロクケラトプス
        s.players.p1.hand = [CB16_005]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(!err, `005 summon failed: ${err}`)
        drainPending(s)
        const shambloCount = s.players.p1.hand.filter((id) => id === CB16_008).length
        const zeonCount = s.players.p1.hand.filter((id) => id === CB16_002 || id === CB16_003).length
        assert(shambloCount === 2, `005-e1: 赤のMAかつ水中すべて（2枚）が手札に加わる (got ${shambloCount})`)
        assert(zeonCount === 1, `005-e1: 赤のジオン1枚が手札に加わる (got ${zeonCount})`)
        assert(s.players.p1.deck.length === 2, `005-e1: 残り2枚がデッキの下に戻る (got ${s.players.p1.deck.length})`)
    }

    // =========================================================================
    // 6. CB16-006 バイアラン・カスタム（連邦相手破壊時手札無償召喚・BP合計5000・Lv2フラッシュ回復）
    // =========================================================================
    {
        const s = setup()
        const ally = putOnField(s, "p1", T_RENPO, 1)
        const opp1 = putOnField(s, "p2", T_RENPO, 1) // BP2000
        const opp2 = putOnField(s, "p2", T_RENPO, 1) // BP2000
        const opp3 = putOnField(s, "p2", CB16_007, 1) // BP6000
        s.players.p1.hand = [CB16_006]
        destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        drainPending(s)
        const byarlant = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_006)
        assert(byarlant !== undefined, "006-e1: 連邦スピ��ットが相手により破壊されたとき手札から無償召喚")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "006-e2a: 召喚時BP合計5000破壊(1体目)")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "006-e2a: 召喚時BP合計5000破壊(2体目)")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "006-e2a: BP6000は残る")
        // Lv2 アタック時 + フラッシュ回復
        byarlant!.cores = 3
        const opp4 = putOnField(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: byarlant!.instanceId })
        drainPending(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp4.instanceId), "006-e2b: アタック時BP合計5000破壊")
        assert(byarlant!.isRested === true, "006-e3: アタックで疲労")
        ensureOwnFlash(s)
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: byarlant!.instanceId, effectId: "CB16-006-e3" })
        assert(!err, `006-e3 activateAbility failed: ${err}`)
        assert(byarlant!.isRested === false, "006-e3: 相手のスピリットがいるのでフラッシュで回復できる")
    }

    // =========================================================================
    // 7. CB16-007 シナンジュ / CB16-007_B ネオ・ジオング（《零転醒》・C16A-4 Q14551〜14555・合体中4枚破棄ライフ貫通）
    // =========================================================================
    {
        // (a) 表面：アタック時トラッシュ非ソウルコア3個→袖付き（ターン1回同名）、Lv2 BP7000破壊→回復
        const s = setup()
        const sinanju = putOnField(s, "p1", CB16_007, 3) // Lv2
        s.players.p1.trashCores = 3
        const opp = putOnField(s, "p2", CB16_007, 1) // BP6000
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sinanju.instanceId })
        drainPending(s)
        assert(s.players.p1.trashCores === 0 && sinanju.cores === 6, `007-e1: トラッシュのコア3個が袖付きに置かれる (cores=${sinanju.cores})`)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "007-e2: BP7000以下を破壊")
        assert(sinanju.isRested === false, "007-e2: 破壊することで回復")

        // (b) 《零転醒》：フラッシュタイミングで2コスト支払って裏返す（カウント0のまま）→ C16A-4 転醒時発揮（Q14551〜14554）
        s.players.p2.trashCards = [T_OPP_ATK_TRASH] // Lv2アタック時BP5000以下破壊（紫）
        const armorRed = putOnField(s, "p2", T_ARMOR_RED, 1) // 重装甲:赤（赤効果を受けない）
        const armorPurple = putOnField(s, "p2", T_ARMOR_PURPLE, 1) // 重装甲:紫（赤効果を受ける）
        s.players.p1.count = 0
        ensureOwnFlash(s)
        const rebErr = handleAction(s, "p1", { type: "rebirthFlash", instanceId: sinanju.instanceId })
        assert(!rebErr, `007 rebirthFlash failed: ${rebErr}`)
        drainPending(s)
        assert(sinanju.cardId === CB16_007_B, "007: 《零転醒》でネオ・ジオングに裏返る")
        assert(s.players.p1.count === 0, "007_B: 裏返ってもカウントしない（countOnFlip: 0）")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === armorRed.instanceId), "007_B C16A-4 Q14552: 赤スピリットの効果として発揮するため重装甲:赤に防がれる")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === armorPurple.instanceId), "007_B C16A-4 Q14552: 元カードは紫でも赤の効果扱いなので重装甲:紫を破壊できる（Lv無視）")
    }
    {
        // (c) 裏面アタック時：召喚/アタック時複合効果も発揮できる（Q14551）＋フル・フロンタル��体中4枚破棄ライフ2点貫通
        const s = setup()
        const neo = putOnField(s, "p1", CB16_007_B, 3) // Lv2
        const frontal = putOnField(s, "p1", T_FRONTAL, 1)
        attachBrave(s, "p1", neo, frontal)
        s.players.p1.deck = [VANILLA, VANILLA]
        s.players.p2.trashCards = [T_OPP_COMPOUND_TRASH]
        s.players.p2.deck = [T_LOW_COST_3, T_LOW_COST_3, T_LOW_COST_3, T_LOW_COST_3, T_HIGH_COST_4] // コスト3以下が4枚 → ライフ2点
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: neo.instanceId })
        drainPending(s)
        assert(s.players.p1.hand.length === 1, `007_B-e1b Q14551: 相手トラッシュの『召喚/アタック時』効果を発揮して1ドロー (hand=${s.players.p1.hand.length})`)
        assert(s.players.p2.life === 3, `007_B-e2: コスト3以下4枚破棄で2枚につき1点＝ライフ2個リザーブへ (life=${s.players.p2.life})`)
    }

    // =========================================================================
    // 8. CB16-008 シャンブロ（Q14556 創界神ネクサスも数える・Lv2 水中アタック時BP7000破壊）
    // =========================================================================
    {
        const s = setup()
        const shamblo = putOnField(s, "p1", CB16_008, 3) // Lv2（水中）
        putOnField(s, "p2", T_PLAIN_NEXUS, 0)
        putOnField(s, "p2", GW_PLAIN, 0) // 破壊後に創界神が残る（Q14556）
        const oppSp = putOnField(s, "p2", CB16_007, 1) // BP6000
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: shamblo.instanceId })
        drainPending(s)
        assert(s.players.p2.field.nexuses.length === 0, "008-e1: 通常ネクサス1つを破壊")
        assert(s.players.p1.hand.length === 2, `008-e1: 2枚ドロー (hand=${s.players.p1.hand.length})`)
        assert(shamblo.isRested === false, "008-e1 Q14556: 創界神ネクサスが残っているので1コスト払って回復")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "008-e2: 水中アタック時BP7000以下破壊")
    }

    // =========================================================================
    // 9. CB16-009 ユニコーンガンダム［覚醒 シールド・ファンネル装備］（C16A-5 Q14557・Lv2-3 シンボル1破壊）
    // =========================================================================
    {
        // (a) トラッシュに「ユニコーン」が2枚しかないと召喚できない
        const s = setup()
        s.players.p1.hand = [CB16_009]
        s.players.p1.trashCards = [CB16_009, CB16_010] // 2枚だけ
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        drainPending(s)
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_009), "009-e1 C16A-5: トラッシュのユニコーンが3枚未満だと召喚できない")
    }
    {
        // (b) 対話あり：トラッシュに「ユニコーン」4枚 → 3枚選んでデッキ下に戻し無償召喚＋このターンライフ1しか減らない（Q14557）
        const s = setup(true)
        s.players.p1.hand = [CB16_009]
        s.players.p1.trashCards = [CB16_009, CB16_010, T_UNICORN_REBIRTH, CB16_009]
        s.players.p1.deck = [VANILLA]
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        // ライフ減少誘発の確認→召喚する→トラッシュから3枚選ぶ
        let pickedTrash = 0
        for (let step = 0; step < 25 && s.pendingChoice; step++) {
            const c = s.pendingChoice
            if (c.kind === "card" && c.cardZone === "trash") {
                pickedTrash += 1
                const err = handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices![0]! })
                assert(!err, `009-e1 trash pick failed: ${err}`)
            } else if (c.kind === "option") {
                const err = handleAction(s, c.pid, { type: "resolveChoice", option: c.options![0]! })
                assert(!err, `009-e1 option failed: ${err}`)
            } else {
                break
            }
        }
        drainPending(s)
        assert(pickedTrash === 3, `009-e1 C16A-5: 対話でトラッシュから3枚選択する (pickedTrash=${pickedTrash})`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_009), "009-e1 C16A-5: 3枚デッキ下に戻して無償召喚された")
        assert(s.players.p1.trashCards.length === 1 && s.players.p1.deck.length === 4, "009-e1 C16A-5: 3枚がデッキ下へ移動")
        // Q14557: 発揮後、このターン中はライフ1しか減らない（1点目は減るが2点目は減らない）
        const lifeAfterSummon = s.players.p1.life
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
        assert(s.players.p1.life === lifeAfterSummon - 1, `009-e1 Q14557: 発揮後のライフ減少は合計1まで（2点削っても1しか減らない） (life=${s.players.p1.life}, before=${lifeAfterSummon})`)
    }
    {
        // (c) Lv2 アタック時：シンボル1つの相手スピリット/ネクサス破壊（2シンボルは対象外）
        const s = setup()
        const uni = putOnField(s, "p1", CB16_009, 2) // Lv2
        const twoSym = putOnField(s, "p2", T_TWO_SYM, 1)
        const oneNex = putOnField(s, "p2", T_PLAIN_NEXUS, 0)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: uni.instanceId })
        drainPending(s)
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === twoSym.instanceId), "009-e2: シンボル2つのスピリットは破壊されない")
        assert(!s.players.p2.field.nexuses.some((nx) => nx.instanceId === oneNex.instanceId), "009-e2: シンボル1つのネクサスを破壊できる")
    }

    // =========================================================================
    // 10. CB16-010 バンシィ・ノルン（バースト・アタック時・C16A-6＆C16A-14 Q14559 破壊コア→トラッシュ）
    // =========================================================================
    {
        const s = setup(false, "p2")
        s.players.p1.burst = CB16_010
        const oppUlt = putOnField(s, "p2", T_ULT_OPP, 3) // コア3（アタック時対象）
        const oppLow1 = putOnField(s, "p2", VANILLA, 1) // コア1（バースト対象）
        const oppLow2 = putOnField(s, "p2", VANILLA, 1) // コア1（バースト対象）
        s.phase = "attack"
        handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
        drainPending(s)
        const banshee = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_010)
        assert(banshee !== undefined, "010-e1: 相手アルティメットのアタック後バーストで召喚")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow1.instanceId || sp.instanceId === oppLow2.instanceId), "010-e1: コア1個以下の相手2体を破壊")
        // Lv2＋「リディ」合体中＋自分のアタックステップ：破壊された相手スピリット＆ネクサスのコアはトラッシュへ（Q14559 重装甲赤持ちでも適用）
        s.turnPlayer = "p1"
        s.phase = "attack"
        s.battle = null
        banshee!.cores = 3 // Lv2
        const riddhe = putOnField(s, "p1", T_RIDDHE, 1)
        attachBrave(s, "p1", banshee!, riddhe)
        const oppArmor = putOnField(s, "p2", T_ARMOR_RED, 2) // 重装甲:赤・コア2
        const oppNex = putOnField(s, "p2", T_PLAIN_NEXUS, 2) // ネクサス・コア2
        const p2TrashBefore = s.players.p2.trashCores
        destroySpirit(s, "p2", oppArmor.instanceId, "destroy")
        assert(s.players.p2.trashCores === p2TrashBefore + 2, `010-e3 C16A-6 Q14559: 重装甲:赤持ちでも破壊時のコアがトラッシュに置かれる (got ${s.players.p2.trashCores - p2TrashBefore})`)
        destroyNexus(s, "p2", oppNex.instanceId)
        assert(s.players.p2.trashCores === p2TrashBefore + 4, `010-e3 C16A-6: ネクサス破壊時のコアもトラッシュに置かれる (got ${s.players.p2.trashCores - p2TrashBefore})`)
        // アタック時：コア3個以上の相手スピリットを破壊
        const oppHigh = putOnField(s, "p2", VANILLA, 3)
        handleAction(s, "p1", { type: "attack", instanceId: banshee!.instanceId })
        drainPending(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "010-e2: アタック時コア3個以上を破壊")
    }

    // =========================================================================
    // 11. CB16-011 鉄華団モビルワーカー（C16A-7 Lv1ブレイヴシンボル0・Q14560 ネクサスのみでも可）
    // =========================================================================
    {
        const s = setup()
        const mw = putOnField(s, "p1", CB16_011, 1) // Lv1（紫1）
        const brv = putOnField(s, "p1", T_TEKKADAN_BRAVE, 1) // 紫1
        attachBrave(s, "p1", mw, brv)
        s.phase = "main"
        assert(symbolUnitsForInstance(mw).length === 2, "011-e1 C16A-7: メインステップはブレイヴシンボルあり（計2）")
        handleAction(s, "p1", { type: "nextPhase" }) // main -> attack
        assert(symbolUnitsForInstance(mw).length === 1, "011-e1 C16A-7: 自分のアタックステップLv1でブレイヴシンボルが0（ホストの1のみ）")
        // Lv2 ではブレイヴシンボル0にならない（動かないケース）
        const sLv2 = setup()
        const mw2 = putOnField(sLv2, "p1", CB16_011, 3) // Lv2
        const brv2 = putOnField(sLv2, "p1", T_TEKKADAN_BRAVE, 1)
        attachBrave(sLv2, "p1", mw2, brv2)
        handleAction(sLv2, "p1", { type: "nextPhase" })
        assert(symbolUnitsForInstance(mw2).length === 2, "011-e1 C16A-7: Lv2ではブレイヴシンボル0にならない（計2）")
        // Q14560：他に鉄華団ネクサスがあるとき、相手による破壊時にデッキ1枚破棄→1ドロー
        putOnField(s, "p1", T_TEKKADAN_NEXUS, 0)
        s.players.p1.deck = [VANILLA, T_RENPO]
        destroySpirit(s, "p1", mw.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        drainPending(s)
        assert(s.players.p1.trashCards.includes(VANILLA), "011-e2 Q14560: 鉄華団ネクサスありでデッキ上1枚破棄")
        assert(s.players.p1.hand.includes(T_RENPO), "011-e2 Q14560: 1枚破棄することで1ドロー")
    }

    // =========================================================================
    // 12. CB16-012 百錬（召喚時1ドロー・Lv2アタック時他テイワズに紫シンボル+1）
    // =========================================================================
    {
        const s = setup()
        s.players.p1.deck = [VANILLA]
        s.players.p1.hand = [CB16_012]
        const allyTeiwaz = putOnField(s, "p1", CB16_018, 1) // テイワズ（紫1）
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚
        assert(!err, `012 summon failed: ${err}`)
        drainPending(s)
        assert(s.players.p1.hand.includes(VANILLA), "012-e1: 召喚時1ドロー")
        const hyakuren = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_012)!
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: hyakuren.instanceId })
        drainPending(s)
        assert(symbolUnitsForInstance(allyTeiwaz).length === 2, "012-e2: 他のテイワズに紫シンボル+1")
        assert(symbolUnitsForInstance(hyakuren).length === 1, "012-e2: 自身には追加されない")
    }

    // =========================================================================
    // 13. CB16-013 流星号［グレイズ改弐］（Q14561-14562 手札/手元、相手離脱でターン1回無償召喚・召喚時1ドロー）
    // =========================================================================
    {
        const s = setup()
        const ally = putOnField(s, "p1", CB16_011, 1) // 鉄華団
        s.players.p1.tegamoto = [CB16_013]
        s.players.p1.deck = [VANILLA]
        // 相手のバウンスでフィールドを離れる
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, ally.instanceId)
        drainPending(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_013), "013-e1 Q14561: 手元から相手バウンス離脱で無償召喚")
        assert(s.players.p1.hand.includes(VANILLA), "013-e2: 召喚時1ドロー")
        // 同ターン2枚目はターン1回制限で召喚できない
        const ally2 = putOnField(s, "p1", CB16_011, 1)
        s.players.p1.hand.push(CB16_013)
        destroySpirit(s, "p1", ally2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
        drainPending(s)
        assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === CB16_013).length === 1, "013-e1: ターンに1回（同名）なので2枚目は出ない")
    }

    // =========================================================================
    // 14. CB16-014 ガンダム・バルバトス［第1形態］（召喚時3枚オープン・エンドステップコスト4以下バルバトス蘇生）
    // =========================================================================
    {
        const s = setup()
        s.players.p1.deck = [CB16_014, CB16_015, VANILLA] // 同名・鉄華団・非鉄華団
        s.players.p1.hand = [CB16_014]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        assert(!err, `014 summon failed: ${err}`)
        drainPending(s)
        assert(s.players.p1.hand.includes(CB16_015) && !s.players.p1.hand.includes(CB16_014), "014-e1: 同名以外の鉄華団1枚を手札に加え残りは破棄")
        assert(s.players.p1.trashCards.includes(CB16_014) && s.players.p1.trashCards.includes(VANILLA), "014-e1: 残ったカードはトラッシュへ")
        // エンドステップ：このターンアタックしていればトラッシュのコスト4以下バルバトスを無償召喚
        s.players.p1.trashCards = [CB16_015, T_BARBATOS_6]
        s.attacksThisTurn = 1
        s.phase = "attack"
        handleAction(s, "p1", { type: "endTurn" })
        drainPending(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_015), "014-e2: エンドステップにコスト4以下のバルバトスを無償召喚")
    }

    // =========================================================================
    // 15. CB16-015 ガンダム・バルバトス［第2形態］（トラッシュ召喚・C16A-8 相手効果バウンス耐性・エンドステップ蘇生）
    // =========================================================================
    {
        const s = setup()
        s.players.p1.trashCards = [CB16_015]
        s.phase = "main"
        handleAction(s, "p1", { type: "nextPhase" }) // main -> attack（アタックステップ開始時トラッシュ召喚）
        drainPending(s)
        const b2 = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_015)
        assert(b2 !== undefined, "015-e1: 自分のアタックステップ開始時にトラッシュから召喚できる")
        // C16A-8：鉄華団スピリット/ブレイヴは相手効果で手札/デッキに戻らない（自分効果は戻る）
        const tekBrave = putOnField(s, "p1", T_TEKKADAN_BRAVE, 1) // スピリット状態
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, b2!.instanceId)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === b2!.instanceId), "015-e2 C16A-8: 鉄華団スピリットは相手効果で手札に戻らない")
        resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, tekBrave.instanceId)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === tekBrave.instanceId), "015-e2 C16A-8: 鉄華団ブレイヴも相手効果でデッキに戻らない")
        // 自分の効果なら戻る
        resolveAction(s, "p1", null, { type: "return", to: "hand", side: "own", count: 1 }, tekBrave.instanceId)
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === tekBrave.instanceId), "015-e2 C16A-8: 自分の効果では手札に戻る")
        // Lv2 エンドステップ蘇生
        b2!.cores = 2
        s.players.p1.trashCards = [CB16_014]
        s.attacksThisTurn = 1
        s.phase = "attack"
        handleAction(s, "p1", { type: "endTurn" })
        drainPending(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_014), "015-e3: エンドステップにコスト4以下のバルバトスを無償召喚")
    }

    // =========================================================================
    // 16. CB16-016 漏影（Q14566 3枚破棄断っても回収＋百錬で1ドロー・Q14567 C16A-2 鉄華団《零転醒》カウント0扱い）
    // =========================================================================
    {
        const s = setup(true)
        s.players.p1.hand = [CB16_016]
        s.players.p1.trashCards = [CB16_012, CB16_016] // 百錬と漏影
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA, T_RENPO]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        // 3枚破棄を断る（Q14566）
        assert(s.pendingChoice?.kind === "option", "016-e1: 3枚破棄の任意確認が出る")
        const noOpt = s.pendingChoice!.options!.find((o) => o.includes("しない") || o === "no") ?? s.pendingChoice!.options![1]!
        handleAction(s, "p1", { type: "resolveChoice", option: noOpt })
        drainPending(s)
        assert(s.players.p1.hand.includes(CB16_012), "016-e1 Q14566: 3枚破棄しなくてもトラッシュから百錬を手札に戻す")
        assert(s.players.p1.hand.includes(VANILLA), "016-e1: 百錬を戻したので1枚ドロー")
        assert(s.players.p1.deck.length === 3, "016-e1 Q14566: 3枚破棄していないのでデッキは1ドロー分しか減っていない")
        // Q14567：鉄華団の《零転醒》はカウント6扱いでも0として扱う
        const s2 = setup()
        putOnField(s2, "p1", CB16_016, 1)
        const tek = putOnField(s2, "p1", T_TEKKADAN_REBIRTH, 1)
        const atk = putOnField(s2, "p1", VANILLA, 1)
        putOnField(s2, "p2", BS54_TX01, 1)
        s2.players.p1.count = 4
        s2.phase = "attack"
        handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
        ensureOwnFlash(s2)
        const rebErr = handleAction(s2, "p1", { type: "rebirthFlash", instanceId: tek.instanceId })
        assert(rebErr === null, `016-e2 C16A-2 Q14567: 鉄華団の《零転醒》がカウント0扱いになる (${rebErr})`)
        assert(tek.cardId === T_TEKKADAN_REBIRTH_B, "016-e2 C16A-2: 鉄華団転醒が裏返った")
    }

    // =========================================================================
    // 17. CB16-017 ガンダム・バルバトス［第3形態］（Q14568 バースト＋1コスト召喚/配置・Q14569 エンドステップコスト6以下蘇生）
    // =========================================================================
    {
        const s = setup()
        s.players.p1.burst = CB16_017
        s.players.p1.trashCards = [T_TEKKADAN_NEXUS]
        s.players.p1.reserve = 5
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        drainPending(s)
        const b3 = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_017)
        assert(b3 !== undefined, "017-e1: ライフ減少後バーストで無償召喚")
        assert(s.players.p1.field.nexuses.some((nx) => nx.cardId === T_TEKKADAN_NEXUS), "017-e1 Q14568: その後トラッシュの鉄華団ネクサスを1コストで配置")
        // Lv2 エンドステップ：コスト6以下のバルバトス蘇生（コスト7は不可）
        b3!.cores = 2
        s.players.p1.trashCards = [T_BARBATOS_6, T_BARBATOS_7]
        s.attacksThisTurn = 1
        s.phase = "attack"
        handleAction(s, "p1", { type: "endTurn" })
        drainPending(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_BARBATOS_6), "017-e2 Q14569: コスト6以下のバルバトスを無償召喚")
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === T_BARBATOS_7), "017-e2: コスト7は対象外")
    }

    // =========================================================================
    // 18. CB16-018 百里（バースト・テイワズ数コア1個残し・Lv2-3 コア数以下ブロック不可 Q14570）
    // =========================================================================
    {
        const s = setup(false, "p2")
        s.players.p1.burst = CB16_018
        putOnField(s, "p1", CB16_012, 1) // テイワズ（召喚後は計2体）
        const opp1 = putOnField(s, "p2", VANILLA, 3)
        const opp2 = putOnField(s, "p2", VANILLA, 4)
        s.phase = "attack"
        handleAction(s, "p2", { type: "attack", instanceId: opp1.instanceId })
        drainPending(s)
        const hyakuri = s.players.p1.field.spirits.find((sp) => sp.cardId === CB16_018)
        assert(hyakuri !== undefined, "018-e1: 相手アタック後バーストで無償召喚")
        assert(opp1.cores === 1 && opp2.cores === 1, `018-e2a: テイワズ2体ぶん相手2体のコアを1個残しでリザーブへ (opp1=${opp1.cores}, opp2=${opp2.cores})`)
        // Lv2 アタック時：コア数以下の相手スピリットからブロックされない
        s.turnPlayer = "p1"
        s.phase = "attack"
        s.battle = null
        hyakuri!.cores = 3 // Lv2（コア3）
        opp1.cores = 3 // コア3（ブロック不可）
        opp1.isRested = false
        opp2.cores = 4 // コア4（ブロック可）
        opp2.isRested = false
        const opp3 = putOnField(s, "p2", VANILLA, 5) // アタック時コア除去対象
        handleAction(s, "p1", { type: "attack", instanceId: hyakuri!.instanceId })
        drainPending(s)
        assert(opp1.cores === 1 || opp2.cores === 1 || opp3.cores === 1, "018-e2b: アタック時にもテイワズ数コア除去が発揮")
        opp1.cores = 3
        opp2.cores = 4
        assert(canBlock(s, "p2", opp1, "p1", hyakuri!) !== null, "018-e3: 百里のコア数(3)以下の相手スピリット(3)はブロック不可")
        assert(canBlock(s, "p2", opp2, "p1", hyakuri!) === null, "018-e3: 百里のコア数(3)より多い相手スピリット(4)はブロック可能")
    }
}

run()
console.log("part2493 OK")
