// smoke パート2490（CB15 u07 11枚 ＋ CP02 useChangeFree(from:"trash", pay:"cost") の effectCostPay 対応）
// 設計: docs/design/TENSEI_PLAN_CB15A.md / docs/design/TENSEI_PLAN_CB15B.md / docs/design/CB15_QA.md
import {
    act,
    assert,
    createGame,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    type GameState,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, GameAction } from "../../server/src/type"
import { effectiveCost } from "../../shared/cost"
import { attachBrave } from "../../server/src/logic/brave"
import { createInstance } from "../../server/src/logic/GameState"

// 対象 11 枚
const C035 = "CB15-035" // 仮面ライダーゼロワン フライングファルコン ［2］
const C036 = "CB15-036" // 仮面ライダーW ヒートトリガー
const C037 = "CB15-037" // 仮面ライダースカル ［2］
const C038 = "CB15-038" // 仮面ライダーW サイクロンメタル
const C041 = "CB15-041" // 仮面ライダーW ルナメタル
const C043 = "CB15-043" // 仮面ライダーウィザード ハリケーンドラゴン
const C057 = "CB15-057" // 仮面ライダーウィザード ランドドラゴン
const C063 = "CB15-063" // 仮面ライダーウィザード ウォータードラゴン
const CP01 = "CB15-CP01" // 変身!! 仮面ライダー龍騎
const CP02 = "CB15-CP02" // 変身!! 仮面ライダーゴースト
const CP03 = "CB15-CP03" // 変身!! 仮面ライダーW

// 実在補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）

// テスト用補助カード
const T_MASK_C5 = "TEST-2490-MASK-C5"
const T_MASK_C7 = "TEST-2490-MASK-C7"
const T_W_SUMMON = "TEST-2490-W-SUMMON"
const T_W_C3 = "TEST-2490-W-C3"
const T_W_C6 = "TEST-2490-W-C6"
const T_BIG_OPP = "TEST-2490-BIG-OPP"
const T_MID_OPP = "TEST-2490-MID-OPP"
const T_BURST_DRAW = "TEST-2490-BURST-DRAW"
const T_CORE_REM_MAGIC = "TEST-2490-CORE-REM"
const T_DESTROY_ALL_MAGIC = "TEST-2490-DESTROY-ALL"
const T_BOUNCE_MAGIC = "TEST-2490-BOUNCE"
const T_SUMMON_TRIG = "TEST-2490-SUMMON-TRIG"
const T_WIZ_HOST = "TEST-2490-WIZ-HOST"
const T_WIZ_C4 = "TEST-2490-WIZ-C4"
const T_YELLOW_SYM = "TEST-2490-YELLOW-SYM"
const T_BRAVE_C4 = "TEST-2490-BRAVE-C4"
const T_SIMPLE_MAGIC = "TEST-2490-SIMPLE-MAGIC"
const T_MASK_SENKI = "TEST-2490-MASK-SENKI"
const T_SOJU_BRAVE = "TEST-2490-SOJU-BRAVE"
const T_MASK_MAEI = "TEST-2490-MASK-MAEI"
const T_YURUSEN = "TEST-2490-YURUSEN"
const T_PURPLE_CHANGE = "TEST-2490-PURPLE-CHANGE"
const T_MULTI_CHANGE = "TEST-2490-MULTI-CHANGE"

const TEST_CARDS: CardData[] = [
    {
        cardId: T_MASK_C5,
        name: "テスト仮面コスト5",
        type: "spirit",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MASK_C7,
        name: "テスト仮面コスト7",
        type: "spirit",
        colors: ["green"],
        cost: 7,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_W_SUMMON,
        name: "テストW召喚時ドロー",
        type: "spirit",
        colors: ["green"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_W_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_W_C3,
        name: "テストWコスト3",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_W_C6,
        name: "テストWコスト6",
        type: "spirit",
        colors: ["green"],
        cost: 6,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BIG_OPP,
        name: "テスト高BP相手",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MID_OPP,
        name: "テスト中BP相手",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BURST_DRAW,
        name: "テストライフ減少バースト",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_BURST_DRAW}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_CORE_REM_MAGIC,
        name: "テストコア全除去マジック",
        type: "magic",
        colors: ["purple"],
        cost: 1,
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
                id: `${T_CORE_REM_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 3 },
            },
        ],
    },
    {
        cardId: T_DESTROY_ALL_MAGIC,
        name: "テスト全破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 1,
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
                id: `${T_DESTROY_ALL_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", all: true, filter: { kinds: ["spirit"] } },
            },
        ],
    },
    {
        cardId: T_BOUNCE_MAGIC,
        name: "テストバウンスマジック",
        type: "magic",
        colors: ["white"],
        cost: 1,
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
                id: `${T_BOUNCE_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
    {
        cardId: T_SUMMON_TRIG,
        name: "テスト召喚時効果持ち",
        type: "spirit",
        colors: ["red"],
        cost: 2,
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
                id: `${T_SUMMON_TRIG}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_WIZ_HOST,
        name: "テスト仮面導魔C5",
        type: "spirit",
        colors: ["yellow"],
        cost: 5,
        reduction: [],
        family: ["仮面", "導魔"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_WIZ_C4,
        name: "テスト仮面導魔C4",
        type: "spirit",
        colors: ["yellow"],
        cost: 4,
        reduction: [],
        family: ["仮面", "導魔"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YELLOW_SYM,
        name: "テスト黄シンボル",
        type: "spirit",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: ["想獣"],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BRAVE_C4,
        name: "テストコスト4ブレイヴ",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星魂"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        effect: "",
        effects: [],
    },
    {
        cardId: T_SIMPLE_MAGIC,
        name: "テスト軽量マジック",
        type: "magic",
        colors: ["blue"],
        cost: 1,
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
                id: `${T_SIMPLE_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_MASK_SENKI,
        name: "テスト仮面戦騎",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["仮面", "戦騎"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SOJU_BRAVE,
        name: "テスト想獣ブレイヴ",
        type: "brave",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["想獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        effect: "",
        effects: [],
    },
    {
        cardId: T_MASK_MAEI,
        name: "テスト仮面魔影",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["仮面", "魔影"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YURUSEN,
        name: "テストユルセン",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["幽魔"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PURPLE_CHANGE,
        name: "テスト紫1色仮面チェンジ",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_PURPLE_CHANGE}-e1`,
                kind: "handActivated",
                keyword: "change",
                timing: "flash",
                cost: { pay: 2, reduction: [] },
                asSpiritEffect: true,
                action: {
                    type: "change",
                    then: { type: "draw", count: 1 },
                    swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" },
                },
            },
        ],
    },
    {
        cardId: T_MULTI_CHANGE,
        name: "テスト多色仮面チェンジ",
        type: "spirit",
        colors: ["purple", "red"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_MULTI_CHANGE}-e1`,
                kind: "handActivated",
                keyword: "change",
                timing: "flash",
                cost: { pay: 2, reduction: [] },
                asSpiritEffect: true,
                action: {
                    type: "change",
                    then: { type: "draw", count: 1 },
                    swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" },
                },
            },
        ],
    },
]

for (const c of TEST_CARDS) if (!CARD_DB.has(c.cardId)) CARD_DB.set(c.cardId, c)

function setupGame(interactive = false): GameState {
    const s = createGame("part2490", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function drainPending(s: GameState, picker?: (pc: NonNullable<GameState["pendingChoice"]>) => GameAction | null): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (picker) {
            const a = picker(pc)
            if (a) {
                act(s, pc.pid, a)
                continue
            }
        }
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(s.pendingChoice === null, "drainPending: 選択待ちが上限回数で解消されなかった")
}

function enterP1Flash(s: GameState, attacker?: { instanceId: string }): void {
    const att = attacker ?? putOnField(s, "p1", VANILLA, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: att.instanceId })
    act(s, "p2", { type: "pass" })
}

function passNoBlock(s: GameState): void {
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
}

function finishBlock(s: GameState, blockerInstanceId: string): void {
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "block", instanceId: blockerInstanceId })
    if (s.battle) {
        act(s, "p2", { type: "pass" })
        if (s.battle) act(s, "p1", { type: "pass" })
    }
}

// ============================================================
// 1. CB15-035 仮面ライダーゼロワン フライングファルコン ［2］
// ============================================================
{
    // e1: チェンジ（相手疲労＋コスト6以下仮面と回復状態で入れ替え）
    const s = setupGame(false)
    const host = putOnField(s, "p1", T_MASK_C5, 2)
    host.isRested = true
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C035]
    enterP1Flash(s)
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-035-e1" })
    assert(opp.isRested === true, "CB15-035: チェンジで相手スピリット1体を疲労")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C035 && !sp.isRested), "CB15-035: コスト6以下仮面と回復状態で入れ替え")
    assert(s.players.p1.hand.includes(T_MASK_C5), "CB15-035: 元のスピリットが手札に戻る")

    // コスト7以上とは入れ替え不可
    const s2 = setupGame(false)
    putOnField(s2, "p1", T_MASK_C7, 2)
    putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C035]
    enterP1Flash(s2)
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-035-e1" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C035), "CB15-035: コスト7以上とは入れ替え不可")
    assert(s2.players.p1.trashCards.includes(C035), "CB15-035: 入れ替え対象不在なら破棄")

    // e2: アタック時ボイドからコア1個を自トラッシュへ
    const s3 = setupGame(false)
    const z1 = putOnField(s3, "p1", C035, 1)
    const trashBefore = s3.players.p1.trashCores
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: z1.instanceId })
    assert(s3.players.p1.trashCores === trashBefore + 1, "CB15-035: アタック時ボイドからトラッシュにコア+1")
}

// ============================================================
// 2. CB15-036 仮面ライダーW ヒートトリガー
// ============================================================
{
    // e1 + e2: 相手にBP5000以上＋シンボル4つ以上で、相手疲労＆緑シンボル2つ
    const s = setupGame(false)
    const w = putOnField(s, "p1", C036, 2) // Lv2
    const oppBig = putOnField(s, "p2", T_BIG_OPP, 1) // BP6000, シンボル2
    const oppMid = putOnField(s, "p2", T_MID_OPP, 1) // BP4000, シンボル2（合計4）
    s.players.p2.life = 5
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: w.instanceId })
    assert(oppBig.isRested || oppMid.isRested, "CB15-036: BP5000以上の相手がいるので1体疲労")
    // ブロックせずライフを通すと2点減る
    passNoBlock(s)
    assert(s.players.p2.life === 3, `CB15-036: Lv2＋相手シンボル4つ以上で緑シンボル2つ（ライフ残り=${s.players.p2.life}）`)

    // 動かない：相手すべてBP4000以下＋シンボル3つ以下なら不発＆シンボル1つ
    const s2 = setupGame(false)
    const w2 = putOnField(s2, "p1", C036, 2)
    const oppSmall = putOnField(s2, "p2", VANILLA, 1) // BP2000, シンボル1
    s2.players.p2.life = 5
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: w2.instanceId })
    assert(!oppSmall.isRested, "CB15-036: BP5000以上不在なら疲労不発")
    passNoBlock(s2)
    assert(s2.players.p2.life === 4, "CB15-036: 相手シンボル3つ以下ならシンボル1つのまま")
}

// ============================================================
// 3. CB15-037 仮面ライダースカル ［2］
// ============================================================
{
    // e1: アタック時に手札の「W」を1コスト支払って召喚（召喚時効果は発揮しない）
    const s = setupGame(false)
    const skull = putOnField(s, "p1", C037, 2) // Lv2
    s.players.p1.hand = [T_W_SUMMON]
    const handAfterSummonExpected = 0 // 召喚時ドローが発揮しないので0枚のまま
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: skull.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_W_SUMMON), "CB15-037: アタック時に1コスト払って手札のWを召喚")
    assert(s.players.p1.hand.length === handAfterSummonExpected, "CB15-037: 召喚時効果は発揮しない（ドロー0枚）")

    // e2: Lv2以上で自身アタック中は相手バースト効果を発揮できない
    const s2 = setupGame(false)
    const skull2 = putOnField(s2, "p1", C037, 2) // Lv2
    placeBurst(s2, "p2", T_BURST_DRAW)
    s2.players.p2.hand = []
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: skull2.instanceId })
    passNoBlock(s2)
    assert(s2.players.p2.hand.length === 0, "CB15-037: Lv2自身アタック中は相手バースト効果不発（ドロー0枚）")

    // e2 動かない：コスト3以下の「W」アタック中は止めない
    const s3 = setupGame(false)
    putOnField(s3, "p1", C037, 2) // Lv2
    const w3 = putOnField(s3, "p1", T_W_C3, 1) // コスト3
    placeBurst(s3, "p2", T_BURST_DRAW)
    s3.players.p2.hand = []
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: w3.instanceId })
    passNoBlock(s3)
    assert(s3.players.p2.hand.length === 1, "CB15-037: コスト3以下のWアタック中はバーストを止めない（1ドロー）")
}

// ============================================================
// 4. CB15-038 仮面ライダーW サイクロンメタル
// ============================================================
{
    // e1: 相手の効果で「W」のコアが1個より少なくならない
    const s = setupGame(false)
    const cm = putOnField(s, "p1", C038, 2)
    s.players.p2.hand = [T_CORE_REM_MAGIC]
    s.turnPlayer = "p2"
    s.phase = "main"
    act(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(cm.cores === 1, `CB15-038: 相手の効果でコアが1個未満にならない（残り=${cm.cores}）`)

    // e2: アタック時、疲労状態の相手スピリットを重疲労させ、相手創界神のコア3個をボイドへ
    const s2 = setupGame(false)
    const cm2 = putOnField(s2, "p1", C038, 1)
    const oppSp = putOnField(s2, "p2", VANILLA, 1)
    oppSp.isRested = true
    const oppGw = createInstance(CP01, s2.turn, 5)
    s2.players.p2.field.grandwalkers.push(oppGw)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: cm2.instanceId })
    assert(oppSp.heavyRested === true, "CB15-038: 疲労状態の相手スピリットを重疲労")
    assert(oppGw.cores === 2, `CB15-038: 重疲労させたので相手創界神コア3個ボイド（残り=${oppGw.cores}）`)

    // e2 動かない：回復状態の相手しかいなければ重疲労せず創界神コアも減らない
    const s3 = setupGame(false)
    const cm3 = putOnField(s3, "p1", C038, 1)
    const oppFresh = putOnField(s3, "p2", VANILLA, 1)
    const oppGw3 = createInstance(CP01, s3.turn, 5)
    s3.players.p2.field.grandwalkers.push(oppGw3)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: cm3.instanceId })
    assert(!oppFresh.heavyRested, "CB15-038: 回復状態の相手は重疲労対象外")
    assert(oppGw3.cores === 5, "CB15-038: 重疲労できなかったので創界神コア不変")
}

// ============================================================
// 5. CB15-041 仮面ライダーW ルナメタル
// ============================================================
{
    // e1: バースト（相手召喚時効果発揮後）で無償召喚→仮面体数ぶん相手を重疲労
    const s = setupGame(false)
    putOnField(s, "p1", T_MASK_C5, 1) // 仮面1体（ルナメタル召喚後に計2体）
    placeBurst(s, "p1", C041)
    const oppA = putOnField(s, "p2", VANILLA, 1)
    const oppB = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = [T_SUMMON_TRIG]
    s.turnPlayer = "p2"
    s.phase = "main"
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C041), "CB15-041: 相手召喚時発揮後にバースト召喚")
    const heavyCount = s.players.p2.field.spirits.filter((sp) => sp.heavyRested).length
    assert(heavyCount === 2, `CB15-041: 仮面2体ぶん相手2体を重疲労（実際=${heavyCount}）`)
    void oppA
    void oppB

    // e2: 相手の効果で「W」2体が同時破壊→手札2枚破棄で2体とも疲労状態で残す
    const s2 = setupGame(false)
    const lm = putOnField(s2, "p1", C041, 1)
    const wOther = putOnField(s2, "p1", T_W_C3, 1)
    s2.players.p1.hand = [VANILLA, VANILLA]
    s2.players.p2.hand = [T_DESTROY_ALL_MAGIC]
    s2.turnPlayer = "p2"
    s2.phase = "main"
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === lm.instanceId && sp.isRested), "CB15-041: 手札破棄で自身も疲労状態で残る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === wOther.instanceId && sp.isRested), "CB15-041: 手札破棄で他のWも疲労状態で残る")
    assert(s2.players.p1.hand.length === 0, "CB15-041: 2体残して手札2枚破棄")
}

// ============================================================
// 6. CB15-043 仮面ライダーウィザード ハリケーンドラゴン
// ============================================================
{
    // e1/e2: 黄シンボルで軽減
    const s = setupGame(false)
    putOnField(s, "p1", T_YELLOW_SYM, 1)
    const c = effectiveCost(s, "p1", CARD_DB.get(C043)!)
    assert(c === 4, `CB15-043: 黄シンボル1つで軽減5→4（実際=${c}）`)

    // e3: フラッシュ（モード1：相手疲労 → C15A-1 同じ状態で入れ替え）
    const host = putOnField(s, "p1", T_WIZ_HOST, 2)
    host.isRested = true
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C043]
    s.phase = "main"
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(opp.isRested === true, "CB15-043: モード1で相手スピリット疲労")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C043 && sp.isRested), "CB15-043: 仮面＆導魔スピリットと同じ状態（疲労）で入れ替え")

    // e3 モード2（疲労状態の相手を手札に戻す）
    const s2 = setupGame(true)
    const oppR = putOnField(s2, "p2", VANILLA, 1)
    oppR.isRested = true
    s2.players.p1.hand = [C043]
    s2.phase = "main"
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    drainPending(s2, (pc) => {
        if (pc.options?.some((o) => o.includes("手札に戻す"))) {
            return { type: "resolveChoice", option: pc.options.find((o) => o.includes("手札に戻す"))! }
        }
        if (pc.options?.includes("破棄する")) {
            return { type: "resolveChoice", option: "破棄する" }
        }
        return null
    })
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.includes(VANILLA), "CB15-043: モード2で疲労相手を手札に戻した")

    // e4: Lv2アタック時バトル終了時、ターン1回回復
    const s3 = setupGame(false)
    const hd = putOnField(s3, "p1", C043, 3) // Lv2
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: hd.instanceId })
    passNoBlock(s3)
    assert(!hd.isRested, "CB15-043: Lv2アタックのバトル終了時に回復")
    // 2回目のアタックでは回復しない
    act(s3, "p1", { type: "attack", instanceId: hd.instanceId })
    passNoBlock(s3)
    assert(hd.isRested, "CB15-043: 同ターン2回目のアタックでは回復しない")
}

// ============================================================
// 7. CB15-057 仮面ライダーウィザード ランドドラゴン
// ============================================================
{
    // e1/e2/e3: フラッシュで仮面＆導魔1体にこのターン離脱残存（C15B-8）を付与→相手バウンスでも疲労状態で残る
    const s = setupGame(true)
    const target = putOnField(s, "p1", T_WIZ_HOST, 2)
    s.players.p1.hand = [C057]
    s.players.p2.hand = [T_BOUNCE_MAGIC]
    s.phase = "main"
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    drainPending(s, (pc) => {
        if (pc.options?.includes("破棄する")) return { type: "resolveChoice", option: "破棄する" }
        return null
    })
    // 相手がバウンスマジックを使う→C15B-8 で疲労状態で残る
    s.interactiveTargets = false
    s.turnPlayer = "p2"
    s.phase = "main"
    act(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === target.instanceId && sp.isRested), "CB15-057(C15B-8): 相手バウンスに対して疲労状態で残った")

    // e4: Lv2自分アタックステップ、仮面＆導魔コスト5以上は相手マジックを受けない（コスト4以下は受ける）
    const s2 = setupGame(false)
    const ld = putOnField(s2, "p1", C057, 2) // Lv2, コスト5
    const w5 = putOnField(s2, "p1", T_WIZ_HOST, 1) // コスト5
    const w4 = putOnField(s2, "p1", T_WIZ_C4, 1) // コスト4
    s2.players.p2.hand = [T_DESTROY_ALL_MAGIC]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: ld.instanceId })
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ld.instanceId), "CB15-057: Lv2自アタック中、自身（C5）は相手マジック無効")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === w5.instanceId), "CB15-057: 仮面＆導魔C5も相手マジック無効")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === w4.instanceId), "CB15-057: コスト4以下は相手マジックを受ける")
}

// ============================================================
// 8. CB15-063 仮面ライダーウィザード ウォータードラゴン
// ============================================================
{
    // e1/e2: 黄シンボル軽減
    const s = setupGame(false)
    putOnField(s, "p1", T_YELLOW_SYM, 1)
    assert(effectiveCost(s, "p1", CARD_DB.get(C063)!) === 4, "CB15-063: 黄シンボル1つで軽減5→4")

    // e3: ブレイヴのコストを無視してコスト6以下の相手スピリット破壊（C6+B4=合計10でも破壊）
    const oppC6 = putOnField(s, "p2", T_BIG_OPP, 1) // コスト6
    attachBrave(s, "p2", oppC6, createInstance(T_BRAVE_C4, s.turn, 0)) // 合計コスト10
    s.players.p1.hand = [C063]
    s.phase = "main"
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC6.instanceId), "CB15-063: ブレイヴコスト無視でC6+B4相手を破壊")

    // e4: Lv2アタック時、自分がマジックカード使用でコスト7以下相手を破壊
    const s2 = setupGame(false)
    const wd = putOnField(s2, "p1", C063, 2) // Lv2
    const oppTarget = putOnField(s2, "p2", T_BIG_OPP, 1) // コスト6
    s2.players.p1.hand = [T_SIMPLE_MAGIC]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: wd.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "CB15-063: Lv2アタック中のマジック使用で相手C7以下破壊")
}

// ============================================================
// 9. CB15-CP01 変身!! 仮面ライダー龍騎
// ============================================================
{
    const s = setupGame(false)
    // 配置＋《神託》（デッキ上3枚に対象2枚＋非対象1枚）
    s.players.p1.deck = [T_MASK_SENKI, T_SOJU_BRAVE, VANILLA, ...Array(10).fill(VANILLA)]
    s.players.p1.hand = [CP01]
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === CP01)!
    assert(gw !== undefined, "CB15-CP01: 創界神配置")
    assert(gw.cores === 2, `CB15-CP01: 配置時《神託》で仮面&戦騎+想獣ブレイヴの2個乗る（実際=${gw.cores}）`)

    // e1: 【神技：5】メインステップにコア5個ボイドでトラッシュの仮面&戦騎スピリット回収（同名ターン1回）
    gw.cores = 10
    s.players.p1.trashCards = [T_MASK_SENKI, T_MASK_SENKI]
    act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB15-CP01-e1" })
    assert(gw.cores === 5, "CB15-CP01: 神技でコア5個ボイド")
    assert(s.players.p1.hand.includes(T_MASK_SENKI), "CB15-CP01: トラッシュから仮面&戦騎スピリット回収")
    // 2体目の同名創界神でも同ターン2回目は不可
    const gw2 = createInstance(CP01, s.turn, 5)
    s.players.p1.field.grandwalkers.push(gw2)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "CB15-CP01-e1" })
    assert(err !== null, "CB15-CP01: 同名2体目でもターン1回で再使用不可")

    // e2: 【神域】Lv2自アタックステップ、仮面&戦騎スピリットアタック時にそのBP以下の相手を破壊
    const senki = putOnField(s, "p1", T_MASK_SENKI, 1) // BP5000
    const oppLow = putOnField(s, "p2", T_MID_OPP, 1) // BP4000
    const oppHigh = putOnField(s, "p2", T_BIG_OPP, 1) // BP6000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: senki.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "CB15-CP01: 神域でアタックしたスピリットのBP以下を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "CB15-CP01: BP超過の相手は残る")
}

// ============================================================
// 10. CB15-CP02 変身!! 仮面ライダーゴースト（＋ effectCostPay 検証）
// ============================================================
{
    // e1: トラッシュからメインステッ��に配置＋《神託》
    const s = setupGame(false)
    s.players.p1.deck = [T_MASK_MAEI, T_YURUSEN, VANILLA, ...Array(10).fill(VANILLA)]
    s.players.p1.trashCards = [CP02]
    act(s, "p1", { type: "setNexus", from: "trash", trashIndex: 0 })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === CP02)!
    assert(gw !== undefined, "CB15-CP02: トラッシュからメインステップに配置")
    assert(gw.cores === 2, `CB15-CP02: 《神託》で仮面&魔影＋ユルセンの2個乗る（実際=${gw.cores}）`)

    // e2: 【神技：3】コア3個ボイド＋デッキ2枚破棄で相手スピリットコア1個リザーブへ
    gw.cores = 4
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    const deckBefore = s.players.p1.deck.length
    enterP1Flash(s)
    act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB15-CP02-e2" })
    assert(gw.cores === 1, "CB15-CP02: 神技でコア3個ボイド")
    assert(s.players.p1.deck.length === deckBefore - 2, "CB15-CP02: デッキ上2枚破棄")
    assert(oppSp.cores === 1, "CB15-CP02: 相手スピリットのコア1個をリザーブへ")

    // e3 (対話あり): effectCostPay でプレイヤーが払うコアを選べる＋入れ替えた自スピリットがトラッシュへ
    const s2 = setupGame(true)
    const gw2 = createInstance(CP02, s2.turn, 4) // Lv2
    s2.players.p1.field.grandwalkers.push(gw2)
    const fieldSp = putOnField(s2, "p1", T_MASK_C5, 3) // ここから2個支払えるようにする
    s2.players.p1.reserve = 2
    s2.players.p1.trashCards = [T_PURPLE_CHANGE, T_MULTI_CHANGE]
    enterP1Flash(s2)
    act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "CB15-CP02-e3" })
    // 候補は紫1色の T_PURPLE_CHANGE のみ（多色の T_MULTI_CHANGE は除外）
    assert(s2.pendingChoice?.kind === "card", "CB15-CP02(対話): まずトラッシュのカード選択（optional）が出る")
    assert(s2.pendingChoice?.cardIndices?.length === 1 && s2.pendingChoice.cardIndices[0] === 0, "CB15-CP02: 紫1色仮面チェンジのみ候補（多色除外）")
    act(s2, "p1", { type: "resolveChoice", cardIndex: 0 })
    // ここで effectCostPay の支払い待ちが出る！
    assert(s2.pendingChoice?.effectCostPay !== undefined, "CB15-CP02(effectCostPay): 支払い元選択の待ちが出る")
    assert(s2.pendingChoice?.effectCostPay?.need === 2, "CB15-CP02(effectCostPay): 必要コスト2が提示される")
    // フィールドのスピリット（fieldSp）から1個＋リザーブから1個支払う（手動選択）
    act(s2, "p1", {
        type: "resolveChoice",
        option: s2.pendingChoice!.options![0]!,
        paySources: [{ instanceId: fieldSp.instanceId, count: 1 }],
    })
    assert(s2.players.p1.reserve === 1, `CB15-CP02(effectCostPay): リザーブから1個支払われた（残り=${s2.players.p1.reserve}）`)
    assert(fieldSp.cores === 2, `CB15-CP02(effectCostPay): 選んだスピリットから1個支払われた（残り=${fieldSp.cores}）`)
    // 入れ替え選択で fieldSp を選ぶ → fieldSp はトラッシュへ（Q23871）
    assert(s2.pendingChoice?.kind === "target", "CB15-CP02: チェンジ後の入れ替え対象選択")
    act(s2, "p1", { type: "resolveChoice", instanceId: fieldSp.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === T_PURPLE_CHANGE && sp.cores === 2), "CB15-CP02: トラッシュのチェンジが場に出てコアを引き継ぐ")
    assert(s2.players.p1.trashCards.includes(T_MASK_C5), "CB15-CP02(Q23871): 入れ替えた元のスピリットはトラッシュへ")

    // e3 (対話あり・支払いキャンセル): 「使用しない」を選ぶとコア消費せずターン1回も巻き戻る
    const s3 = setupGame(true)
    const gw3 = createInstance(CP02, s3.turn, 4)
    s3.players.p1.field.grandwalkers.push(gw3)
    putOnField(s3, "p1", T_MASK_C5, 2)
    s3.players.p1.reserve = 3
    s3.players.p1.trashCards = [T_PURPLE_CHANGE]
    enterP1Flash(s3)
    act(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "CB15-CP02-e3" })
    act(s3, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s3.pendingChoice?.effectCostPay !== undefined && s3.pendingChoice.optional === true, "CB15-CP02: 支払い待ちはキャンセル可能")
    act(s3, "p1", { type: "resolveChoice" }) // キャンセル
    assert(s3.pendingChoice === null, "CB15-CP02: 支払いキャンセル後に選択待ちが解消される")
    assert(s3.players.p1.reserve === 3, "CB15-CP02: キャンセル時はコア消費なし")
    assert(s3.players.p1.trashCards.includes(T_PURPLE_CHANGE), "CB15-CP02: キャンセル時はトラッシュのまま")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === T_PURPLE_CHANGE), "CB15-CP02: キャンセル時は場に出ない")

    // e3 (対話なし＝CPU・自動応答): 自動支払いでそのまま【チェンジ】が解決する
    const s4 = setupGame(false)
    const gw4 = createInstance(CP02, s4.turn, 4)
    s4.players.p1.field.grandwalkers.push(gw4)
    putOnField(s4, "p1", T_MASK_C5, 2)
    s4.players.p1.reserve = 5
    s4.players.p1.trashCards = [T_PURPLE_CHANGE]
    enterP1Flash(s4)
    act(s4, "p1", { type: "activateAbility", instanceId: gw4.instanceId, effectId: "CB15-CP02-e3" })
    assert(s4.pendingChoice === null, "CB15-CP02(自動): 待ちなしで自動支払い＆解決")
    assert(s4.players.p1.reserve === 3, "CB15-CP02(自動): コスト2が自動支払いされた")
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === T_PURPLE_CHANGE), "CB15-CP02(自動): トラッシュのチェンジが場に出た")
}

// ============================================================
// 11. CB15-CP03 変身!! 仮面ライダーW
// ============================================================
{
    // 配置＋《神託》
    const s = setupGame(false)
    s.players.p1.deck = [C036, C037, VANILLA, ...Array(10).fill(VANILLA)]
    s.players.p1.hand = [CP03]
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === CP03)!
    assert(gw !== undefined, "CB15-CP03: 創界神配置")
    assert(gw.cores === 2, `CB15-CP03: 《神託》でWとスカルの2個乗る（実際=${gw.cores}）`)

    // e1: 【神技：3】コア3個ボイドで相手1体疲労＋ボイドから自トラッシュへコア+1（ターン制限なし）
    gw.cores = 6
    const opp1 = putOnField(s, "p2", VANILLA, 1)
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    const trashBefore = s.players.p1.trashCores
    enterP1Flash(s)
    act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB15-CP03-e1" })
    assert(gw.cores === 3 && s.players.p1.trashCores === trashBefore + 1, "CB15-CP03: 神技1回目でコア3個消費＋トラッシュ+1")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB15-CP03-e1" })
    assert(gw.cores === 0 && s.players.p1.trashCores === trashBefore + 2, "CB15-CP03: ターン制限なしで2回目も使用可")
    assert(opp1.isRested || opp2.isRested, "CB15-CP03: 相手スピリット疲労")
    passNoBlock(s)

    // e2: 【神域】Lv2自アタックステップ、コスト6以上の「W」がBP比べで相手スピリットだけ破壊で回復
    gw.cores = 5 // Lv2
    const w6 = putOnField(s, "p1", T_W_C6, 1) // コスト6・BP8000
    const oppBlocker = putOnField(s, "p2", T_MID_OPP, 1) // BP4000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: w6.instanceId })
    finishBlock(s, oppBlocker.instanceId)
    assert(!w6.isRested, "CB15-CP03: コスト6以上のWがBP比べ勝利で回復")

    // e2 動かない：コスト3の「W」では回復しない
    const w3 = putOnField(s, "p1", T_W_C3, 1) // コスト3・BP3000
    const oppWeak = putOnField(s, "p2", VANILLA, 1) // BP2000
    act(s, "p1", { type: "attack", instanceId: w3.instanceId })
    finishBlock(s, oppWeak.instanceId)
    assert(w3.isRested, "CB15-CP03: コスト5以下のWでは回復しない")
}

console.log("✅ part2490 (CB15-u07 11枚 + CP02 effectCostPay) すべて通過")
