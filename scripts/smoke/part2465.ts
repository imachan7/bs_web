// smoke パート2465（BS55 u10：BS55-066・068・071・072・075・RV001・RV002・RV003・RV005 ＋ 部品 F55B-9〜13・F55C-1）
import {
    assert,
    createGame,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    endTurn,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount } from "../../server/src/logic/count"
import { instColors, instanceSymbolMarks } from "../../shared/rules"
import { nexusEffectsDisabledFor } from "../../shared/rules/level"

const C_066 = "BS55-066" // WBSレジェンド 炎神ファイアドラゴン（青・スピリット・コスト8）
const C_068 = "BS55-068" // レッドゾーン（赤・マジック・コスト6）
const C_071 = "BS55-071" // リバースジャマー（緑・マジック・コスト6）
const C_072 = "BS55-072" // 神産ノ猛追（緑・マジック・コスト6）
const C_075 = "BS55-075" // ホーリーサイン（黄・マジック・コスト3）
const C_RV001 = "BS55-RV001" // ドラグノ近衛兵（赤・スピリット・コスト3）
const C_RV002 = "BS55-RV002" // ソードール（紫・スピリット・コスト1）
const C_RV003 = "BS55-RV003" // 森林のセッコーキジ（緑・スピリット・コスト1）
const C_RV005 = "BS55-RV005" // 弓ピッド（黄・スピリット・コスト2）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ZEKKO = "SD06-016" // 絶甲氷盾（白・コスト4・マジック）
const MIST_SHIELD = "BS53-073" // ミストシールド（白・コスト4・マジック・手札耐性）
const REACTIVE_BARRIER = "BS38-073" // リアクティブバリア（白・コスト4・手札破棄マジック）

// テスト用の補助カード（必須の欄を本物どおり揃えて登録）
const TEMP_CARDS: CardData[] = [
    {
        cardId: "T2465-WBS-DISCARD",
        name: "WBSテスト破棄員",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["起幻", "闘神"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "アタック時：自分の手札1枚を破棄する。",
        effects: [
            {
                id: "T2465-WBS-DISCARD-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "discard", from: "hand", side: "own", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-NONWBS-DISCARD",
        name: "通常テスト破棄員",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "アタック時：自分の手札1枚を破棄する。",
        effects: [
            {
                id: "T2465-NONWBS-DISCARD-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "discard", from: "hand", side: "own", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-LAKSHMI",
        name: "創界神ラクシュミー",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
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
        effect: "起動：自分の手札1枚を破棄する。",
        effects: [
            {
                id: "T2465-LAKSHMI-e1",
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "discard", from: "hand", side: "own", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-HAND-DISCARD-WATCH",
        name: "手札破棄監視スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分の手札が効果で破棄されたとき、1ドローする。",
        effects: [
            {
                id: "T2465-HAND-DISCARD-WATCH-e1",
                kind: "fieldEvent",
                event: "ownHandDiscardedByEffect",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-NO-BURST-DISCARD",
        name: "バースト保護ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のバーストは破棄されない。",
        effects: [
            {
                id: "T2465-NO-BURST-DISCARD-e1",
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "noOwnBurstDiscard" },
            },
        ],
    },
    {
        cardId: "T2465-OPP-SUMMON-SPIRIT",
        name: "相手召喚時スピリット",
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
        effect: "召喚時：1ドローする。",
        effects: [
            {
                id: "T2465-OPP-SUMMON-SPIRIT-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-OPP-SUMMON-BRAVE",
        name: "相手召喚時ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 1, bp: 2000 }],
        braveCondition: { minCost: 1 },
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時：1ドローする。",
        effects: [
            {
                id: "T2465-OPP-SUMMON-BRAVE-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-WBS-FODDER",
        name: "WBSテスト弾",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["起幻", "闘神"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-RED-KIGEN",
        name: "起幻赤単テスト",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-RED-MULTI-KIGEN",
        name: "起幻赤白テスト",
        type: "spirit",
        colors: ["red", "white"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-RED-NONKIGEN",
        name: "非起幻赤単テスト",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-OPP-5000",
        name: "相手BP5000テスト",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-OPP-ULT",
        name: "相手アルティメットテスト",
        type: "ultimate",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 3, cores: 1, bp: 4000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-WHITE-ACTIVE-MAGIC",
        name: "白継続マジックテスト",
        type: "magic",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：このターンの間、自分のスピリット1体をBP+3000する。",
        effects: [
            {
                id: "T2465-WHITE-ACTIVE-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: {
                    type: "timedEffect",
                    duration: "turn",
                    side: "own",
                    count: 1,
                    filter: { kinds: ["spirit"] },
                    content: [{ type: "bp", amount: 3000 }],
                },
            },
        ],
    },
    {
        cardId: "T2465-JYUMA",
        name: "樹魔テストカード",
        type: "spirit",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-IZANAGI",
        name: "創界神イザナギ＆イザナミ",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["purple", "green"],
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
        cardId: "T2465-YOMI-SPIRIT",
        name: "黄泉テストスピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-OPP-NEXUS-BUFF",
        name: "相手通常ネクサステスト",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1：自分のスピリットすべてをBP+1000する。",
        effects: [
            {
                id: "T2465-OPP-NEXUS-BUFF-e1",
                kind: "aura",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 1000 },
            },
        ],
    },
    {
        cardId: "T2465-OPP-GW-BUFF",
        name: "相手創界神テスト",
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
        effect: "Lv1：自分のスピリットすべてをBP+2000する。",
        effects: [
            {
                id: "T2465-OPP-GW-BUFF-e1",
                kind: "aura",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 2000 },
            },
        ],
    },
    {
        cardId: "T2465-OPP-GW-IMMUNE",
        name: "相手マジック耐性創界神",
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
        effect: "Lv1：このネクサスは相手のマジックの効果を受けず、自分のスピリットすべてをBP+2000する。",
        effects: [
            {
                id: "T2465-OPP-GW-IMMUNE-e1",
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: ["magic"] },
            },
            {
                id: "T2465-OPP-GW-IMMUNE-e2",
                kind: "aura",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 2000 },
            },
        ],
    },
    {
        cardId: "T2465-OPP-CSTONE",
        name: "相手赤の創界石テスト",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "summonOrFlip", filter: { family: "起幻" }, minCost: 3 },
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1：自分のスピリットすべてをBP+500する。",
        effects: [
            {
                id: "T2465-OPP-CSTONE-e1",
                kind: "aura",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 500 },
            },
        ],
    },
    {
        cardId: "T2465-CSTONE-PURPLE",
        name: "紫の創界石テスト",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "summonOrFlip", filter: { family: "起幻" }, minCost: 3 },
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-CSTONE-GREEN",
        name: "緑の創界石テスト",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "summonOrFlip", filter: { family: "起幻" }, minCost: 3 },
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-DRAGNO",
        name: "ドラグノテスト竜人",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: ["red", "red", "red"],
        family: ["起幻", "竜人"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2465-OPP-VANISH-MAGIC",
        name: "相手コア除去マジック",
        type: "magic",
        colors: ["purple"],
        cost: 1,
        reduction: [],
        family: ["起幻"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体のコア1個をリザーブに置く。",
        effects: [
            {
                id: "T2465-OPP-VANISH-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 },
            },
        ],
    },
    {
        cardId: "T2465-OPP-DESTROY-MAGIC",
        name: "相手破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: ["起幻"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: "T2465-OPP-DESTROY-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
    {
        cardId: "T2465-OPP-BOUNCE-MAGIC",
        name: "相手バウンスマジック",
        type: "magic",
        colors: ["white"],
        cost: 1,
        reduction: [],
        family: ["起幻"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を手札に戻す。",
        effects: [
            {
                id: "T2465-OPP-BOUNCE-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
    {
        cardId: "T2465-BPMINUS-MAGIC",
        name: "BP-1000テストマジック",
        type: "magic",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: ["起幻"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体をBP-1000する。",
        effects: [
            {
                id: "T2465-BPMINUS-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "bpMinus", amount: 1000, count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

console.log("=== 前提: 対象9枚の機械確認 ===")
{
    assert(getCard(C_066).name === "WBSレジェンド 炎神ファイアドラゴン" && getCard(C_066).cost === 8, "BS55-066")
    assert(getCard(C_068).name === "レッドゾーン" && getCard(C_068).cost === 6, "BS55-068")
    assert(getCard(C_071).name === "リバースジャマー" && getCard(C_071).cost === 6, "BS55-071")
    assert(getCard(C_072).name === "神産ノ猛追" && getCard(C_072).cost === 6, "BS55-072")
    assert(getCard(C_075).name === "ホーリーサイン" && getCard(C_075).cost === 3, "BS55-075")
    assert(getCard(C_RV001).name === "ドラグノ近衛兵" && getCard(C_RV001).cost === 3, "BS55-RV001")
    assert(getCard(C_RV002).name === "ソードール" && getCard(C_RV002).cost === 1, "BS55-RV002")
    assert(getCard(C_RV003).name === "森林のセッコーキジ" && getCard(C_RV003).cost === 1, "BS55-RV003")
    assert(getCard(C_RV005).name === "弓ピッド" && getCard(C_RV005).cost === 2, "BS55-RV005")
    assert(getCard(ZEKKO).name === "絶甲氷盾", "絶甲氷盾")
    assert(getCard(MIST_SHIELD).name === "ミストシールド", "ミストシールド")
    assert(getCard(REACTIVE_BARRIER).name === "リアクティブバリア", "リアクティブバリア")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// ============================================================
// 1. BS55-066 WBSレジェンド 炎神ファイアドラゴン（F55B-9）
// ============================================================
console.log("=== 1a. BS55-066 節1：WBSスピリット効果破棄→かわりにセット＋Q8697（対話含む） ===")
{
    const s = game("066-1a", true)
    const wbs = putOnField(s, "p1", "T2465-WBS-DISCARD", 1)
    putOnField(s, "p1", "T2465-HAND-DISCARD-WATCH", 1)
    s.players.p1.hand = [C_066]
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: wbs.instanceId })
    // 対話モードで「セットする」／「トラッシュに置く」の選択待ちになる
    assert(s.pendingChoice !== null, "WBS効果でBS55-066を破棄するとき確認が出る")
    assert(s.pendingChoice!.kind === "option", `option待ち（実際: ${s.pendingChoice!.kind}）`)
    const opts = s.pendingChoice!.kind === "option" ? (s.pendingChoice!.options ?? []) : []
    assert(opts.includes("セットする") && opts.includes("トラッシュに置く"), `選択肢確認: ${JSON.stringify(opts)}`)
    handleAction(s, "p1", { type: "resolveChoice", option: "セットする" })
    assert(s.players.p1.burst === C_066, "BS55-066がトラッシュのかわりにバーストへセットされる")
    assert(!s.players.p1.trashCards.includes(C_066), "トラッシュには置かれない")
    // Q8697：手札から破棄された扱いになるため、監視スピリットの1ドローが発火する
    assert(s.players.p1.hand.length === 1, `Q8697: 手札破棄扱いとして監視ドローが発火（手札: ${s.players.p1.hand.length}）`)
}

console.log("=== 1b. BS55-066 節1：創界神ラクシュミー効果破棄→セット / 対象外発生源→トラッシュ ===")
{
    // 創界神ラクシュミーで破棄→セット
    const s1 = game("066-1b-ok")
    const gw = putOnField(s1, "p1", "T2465-LAKSHMI", 2)
    s1.players.p1.hand = [C_066]
    handleAction(s1, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "T2465-LAKSHMI-e1" })
    assert(s1.players.p1.burst === C_066, "創界神ラクシュミー効果破棄でバーストセット")

    // 非WBSスピリット効果で破棄→セットされずトラッシュ
    const s2 = game("066-1b-ng")
    const nonWbs = putOnField(s2, "p1", "T2465-NONWBS-DISCARD", 1)
    s2.players.p1.hand = [C_066]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: nonWbs.instanceId })
    assert(s2.players.p1.burst === null, "非WBSスピリットの効果ではセットされない")
    assert(s2.players.p1.trashCards.includes(C_066), "非WBSスピリットの効果ではトラッシュに置かれる")
}

console.log("=== 1c. BS55-066 節1：既セット時の上書きとバースト破棄禁止時の不発 ===")
{
    // 通常は旧バーストを破棄して上書きセットできる（BURST.md §1.1/§4）
    const s1 = game("066-1c-overwrite")
    const wbs1 = putOnField(s1, "p1", "T2465-WBS-DISCARD", 1)
    placeBurst(s1, "p1", VANILLA)
    s1.players.p1.hand = [C_066]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: wbs1.instanceId })
    assert(s1.players.p1.burst === C_066, "通常は旧バーストを破棄してBS55-066を上書きセットできる")
    assert(s1.players.p1.trashCards.includes(VANILLA), "旧バーストはトラッシュへ破棄される")

    // 自分のバースト破棄禁止中は上書きできずトラッシュへ
    const s2 = game("066-1c-blocked")
    const wbs2 = putOnField(s2, "p1", "T2465-WBS-DISCARD", 1)
    putOnField(s2, "p1", "T2465-NO-BURST-DISCARD", 0)
    placeBurst(s2, "p1", VANILLA)
    s2.players.p1.hand = [C_066]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: wbs2.instanceId })
    assert(s2.players.p1.burst === VANILLA, "バースト破棄禁止中は旧バーストが残る")
    assert(s2.players.p1.trashCards.includes(C_066), "バースト破棄禁止中はセットできずトラッシュへ")
}

console.log("=== 1d. BS55-066 節2：バースト発動（相手スピリット召喚時◎／ブレイヴ召喚時×）＋重み付き破棄 ===")
{
    // 相手スピリット召喚時発揮後→発動して召喚→2ドロー→WBS1枚破棄
    const s1 = game("066-1d-ok", true)
    placeBurst(s1, "p1", C_066)
    s1.players.p1.hand = ["T2465-WBS-FODDER", VANILLA]
    endTurn(s1) // p2 のターンへ
    s1.players.p2.hand = ["T2465-OPP-SUMMON-SPIRIT"]
    handleAction(s1, "p2", { type: "summon", handIndex: 0 })
    assert(s1.pendingChoice?.kind === "option", `相手スピリット召喚時発揮後にバースト提示（実際: ${s1.pendingChoice?.kind}）`)
    const bOpts = s1.pendingChoice?.kind === "option" ? (s1.pendingChoice.options ?? []) : []
    handleAction(s1, "p1", { type: "resolveChoice", option: bOpts[0]! })
    // 2ドロー後の重み付き破棄：WBSスピリット1枚を破棄すると重み2で1枚で完了
    if (s1.pendingChoice?.kind === "option") {
        handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! })
    }
    assert(s1.pendingChoice?.kind === "card", `重み付き破棄の選択待ち（実際: ${s1.pendingChoice?.kind}）`)
    const wbsIdx = s1.players.p1.hand.indexOf("T2465-WBS-FODDER")
    assert(wbsIdx >= 0, "手札にWBSスピリットがある")
    handleAction(s1, "p1", { type: "resolveChoice", cardIndex: wbsIdx })
    assert(s1.pendingChoice === null, "WBSスピリット1枚の破棄で2枚分を満たして完了")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === C_066), "BS55-066が場に召喚されている")
    assert(s1.players.p1.hand.length === 3, `元2枚+2ドロー-WBS1枚=3枚（実際: ${s1.players.p1.hand.length}）`)

    // 相手ブレイヴの召喚時では発動しない
    const s2 = game("066-1d-brave-ng", true)
    placeBurst(s2, "p1", C_066)
    endTurn(s2)
    s2.players.p2.hand = ["T2465-OPP-SUMMON-BRAVE"]
    handleAction(s2, "p2", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice === null, "相手ブレイヴの召喚時ではBS55-066バーストは発動しない")
    assert(s2.players.p1.burst === C_066, "バーストはセットされたまま")
}

console.log("=== 1e. BS55-066 節3：Lv2アタック時に最もコストの低い相手スピリット破壊（Lv1では不発） ===")
{
    const s1 = game("066-1e-lv2")
    const me = putOnField(s1, "p1", C_066, 3) // Lv2
    const oppLow = putOnField(s1, "p2", VANILLA, 1) // コスト1
    const oppHigh = putOnField(s1, "p2", "T2465-OPP-5000", 1) // コスト4
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "最安コスト1が破壊される")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "コスト4は残る")

    const s2 = game("066-1e-lv1")
    const me1 = putOnField(s2, "p1", C_066, 1) // Lv1
    const opp1 = putOnField(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "Lv1では破壊しない")
}

// ============================================================
// 2. BS55-068 レッドゾーン（F55B-10）
// ============================================================
console.log("=== 2a. BS55-068：アタックステップ終了不可＆起幻赤1色破壊でライフ1貫通（重複不可） ===")
{
    const s = game("068-2a")
    const atk = putOnField(s, "p1", "T2465-RED-KIGEN", 1) // BP5000 起幻・赤1色
    const opp = putOnField(s, "p2", VANILLA, 1) // BP2000
    s.players.p1.hand = [C_068, C_068]
    s.players.p2.hand = [ZEKKO]
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    // 相手フラッシュパス→自分フラッシュでBS55-068を2枚連続使用（重複しない確認）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    // 相手が絶甲氷盾を使用してもアタックステップ終了不可
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    // 相手がブロックして破壊される→ライフが5→4（2枚使っても1個だけ）
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.phase === "attack", `絶甲氷盾でアタックステップが終了しない（phase: ${s.phase}）`)
    assert(s.players.p2.life === 4, `起幻赤1色破壊でライフ1貫通・重複不可（life: ${s.players.p2.life}）`)
}

console.log("=== 2b. BS55-068：赤多色×／非起幻×／相打ち時不発（Q25729・F55B-10） ===")
{
    // 赤多色は対象外
    const s1 = game("068-2b-multi")
    const atk1 = putOnField(s1, "p1", "T2465-RED-MULTI-KIGEN", 1)
    const opp1 = putOnField(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [C_068]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "block", instanceId: opp1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    assert(s1.players.p2.life === 5, "赤白多色の起幻スピリット破壊ではライフは減らない")

    // 非起幻赤単も対象外
    const s2 = game("068-2b-nonkigen")
    const atk2 = putOnField(s2, "p1", "T2465-RED-NONKIGEN", 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C_068]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "block", instanceId: opp2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(s2.players.p2.life === 5, "非起幻の赤単スピリット破壊ではライフは減らない")

    // Q25729（F55B-10核心）：相打ち（BP5000 vs BP5000）では解決時にキラーが場にいないためライフは減らない
    const s3 = game("068-2b-q25729")
    const atk3 = putOnField(s3, "p1", "T2465-RED-KIGEN", 1) // BP5000
    const opp3 = putOnField(s3, "p2", "T2465-OPP-5000", 1) // BP5000
    s3.players.p1.hand = [C_068]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(s3.players.p1.field.spirits.length === 0 && s3.players.p2.field.spirits.length === 0, "相打ちで双方破壊")
    assert(s3.players.p2.life === 5, `Q25729: 相打ちで解決時にキラー不在のためライフは減らない（life: ${s3.players.p2.life}）`)
}

console.log("=== 2c. BS55-068：カウント3以上で相手の白マジック効果無効（カウント2以下は不発） ===")
{
    // カウント3以上→無効になる
    const s1 = game("068-2c-ok")
    addCount(s1, "p1", 3)
    const atk1 = putOnField(s1, "p1", VANILLA, 1)
    const opp1 = putOnField(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = ["T2465-WHITE-ACTIVE-MAGIC"]
    s1.players.p1.hand = [C_068]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s1, "p2", opp1) === 4000, `白マジック適用後BP4000（実際: ${effectiveBp(s1, "p2", opp1)}）`)
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s1, "p2", opp1) === 1000, `カウント3以上で相手の白マジック効果が無効化されBP1000に戻る（実際: ${effectiveBp(s1, "p2", opp1)}）`)

    // カウント2以下→無効にならない
    const s2 = game("068-2c-ng")
    addCount(s2, "p1", 2)
    const atk2 = putOnField(s2, "p1", VANILLA, 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = ["T2465-WHITE-ACTIVE-MAGIC"]
    s2.players.p1.hand = [C_068]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s2, "p2", opp2) === 4000, "カウント2以下では相手の白マジック効果は無効にならない")
}

// ============================================================
// 3. BS55-071 リバースジャマー（F55B-11）
// ============================================================
console.log("=== 3a. BS55-071 節1：自分アタックステップの相手マジック無効（対話・コスト支払い・Q25734） ===")
{
    const s = game("071-3a", true)
    const atk = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", "T2465-CSTONE-GREEN", 0) // 緑軽減1（コスト6→5）
    s.players.p1.hand = [C_071]
    s.players.p2.hand = ["T2465-OPP-DESTROY-MAGIC"]
    s.players.p1.reserve = 5 // 軽減後コスト5ちょうど
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice?.kind === "option", `無効化確認が出る（実際: ${s.pendingChoice?.kind}）`)
    const negOpts = s.pendingChoice?.kind === "option" ? (s.pendingChoice.options ?? []) : []
    handleAction(s, "p1", { type: "resolveChoice", option: negOpts[0]! })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "相手破壊マジックが無効化されスピリットが残る")
    assert(s.players.p1.reserve === 0, `軽減後コスト5を支払った（残: ${s.players.p1.reserve}）`)
    assert(s.players.p1.trashCards.includes(C_071), "リバースジャマーは破棄されトラッシュへ")
    assert(s.players.p2.trashCards.includes("T2465-OPP-DESTROY-MAGIC"), "Q25734: 無効化された相手マジックはトラッシュへ")
}

console.log("=== 3b. BS55-071 節1：Q25735（手札耐性マジック無効）＆ Q25736（手札破棄型マジック無効） ===")
{
    // Q25735：ミストシールド（手札で相手の効果を受けない）も無効化できる
    const s1 = game("071-3b-q25735")
    const atk1 = putOnField(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [C_071]
    s1.players.p2.hand = [MIST_SHIELD]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.players.p1.trashCards.includes(C_071), "Q25735: ミストシールドに対してリバースジャマーが発揮")
    assert(s1.players.p2.trashCards.includes(MIST_SHIELD), "Q25735: ミストシールドは無効化されトラッシュへ")

    // Q25736：リアクティブバリア（相手の効果でライフが減るときに手札破棄で使うマジック）も無効化できる
    const s2 = game("071-3b-q25736")
    const atk2 = putOnField(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [C_071]
    s2.players.p2.hand = [REACTIVE_BARRIER]
    handleAction(s2, "p1", { type: "nextPhase" }) // attack
    resolveAction(s2, "p1", atk2, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2.players.p1.trashCards.includes(C_071), "Q25736: リアクティブバリアに対してリバースジャマーが発揮")
    assert(s2.players.p2.life === 3, `Q25736: リアクティブバリアが無効化されライフが5→3（実際: ${s2.players.p2.life}）`)
}

console.log("=== 3c. BS55-071 節1：相手ターン×／コスト不足× ===")
{
    // コスト不足（軽減なしコスト6に対してリザーブ5）→提示されず無効化できない
    const s1 = game("071-3c-cost", true)
    const atk1 = putOnField(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [C_071]
    s1.players.p1.reserve = 4 // リザーブ4＋場の1コアは消滅するため払える最大4＜6
    s1.players.p2.hand = ["T2465-OPP-DESTROY-MAGIC"]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.pendingChoice === null, "コスト不足時はリバースジャマーの確認が出ない")
    assert(s1.players.p1.hand.includes(C_071), "手札に残る")

    // 相手アタックステップ→発動不可
    const s2 = game("071-3c-oppturn", true)
    endTurn(s2)
    const oppAtk = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C_071]
    s2.players.p2.hand = ["T2465-WHITE-ACTIVE-MAGIC"]
    handleAction(s2, "p2", { type: "nextPhase" })
    handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.pendingChoice === null, "相手アタックステップでは発動しない")
    assert(s2.players.p1.hand.includes(C_071), "手札に残る")
}

console.log("=== 3d. BS55-071 節2：メイン（手札全破棄→樹魔破棄時のみ相手手札枚数ドロー） ===")
{
    // 樹魔あり→相手手札3枚ぶんドロー
    const s1 = game("071-3d-ok")
    s1.players.p1.hand = [C_071, "T2465-JYUMA", VANILLA]
    s1.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.players.p1.hand.length === 3, `樹魔破棄で相手手札3枚ぶんドロー（実際: ${s1.players.p1.hand.length}）`)

    // 樹魔なし→ドローしない
    const s2 = game("071-3d-ng")
    s2.players.p1.hand = [C_071, VANILLA]
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.length === 0, `樹魔なしではドローしない（実際: ${s2.players.p1.hand.length}）`)
}

// ============================================================
// 4. BS55-072 神産ノ猛追（F55B-12）
// ============================================================
console.log("=== 4a. BS55-072 節1：エンドステップ回収（イザナギ＆イザナミあり◎／同名ターン1回／不在×） ===")
{
    // イザナギ＆イザナミあり＋トラッシュに2枚→1枚だけ手札に戻る
    const s1 = game("072-4a-ok")
    putOnField(s1, "p1", "T2465-IZANAGI", 0)
    s1.players.p1.trashCards = [C_072, C_072]
    endTurn(s1)
    assert(s1.players.p1.hand.filter((id) => id === C_072).length === 1, "イザナギ＆イザナミありで同名ターン1回・1枚だけ手札に戻る")
    assert(s1.players.p1.trashCards.filter((id) => id === C_072).length === 1, "2枚目はトラッシュに残る")

    // イザナギ＆イザナミ不在（別名の創界神のみ）→戻らない
    const s2 = game("072-4a-ng")
    putOnField(s2, "p1", "T2465-LAKSHMI", 0)
    s2.players.p1.trashCards = [C_072]
    endTurn(s2)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(C_072), "別名の創界神のみでは回収されない")
}

console.log("=== 4b. BS55-072 節2：フラッシュ（疲労スピリット/アルティメット下戻し＋イザナギありで黄泉/神産回復） ===")
{
    // 疲労アルティメットを下戻し＋イザナギありで黄泉スピリット回復
    const s1 = game("072-4b-ok")
    putOnField(s1, "p1", "T2465-IZANAGI", 0)
    const yomi = putOnField(s1, "p1", "T2465-YOMI-SPIRIT", 1)
    yomi.isRested = true
    const oppUlt = putOnField(s1, "p2", "T2465-OPP-ULT", 1)
    oppUlt.isRested = true
    const oppFresh = putOnField(s1, "p2", VANILLA, 1) // 回復状態は対象外
    s1.players.p1.hand = [C_072]
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppUlt.instanceId), "疲労アルティメットがデッキ下へ戻る")
    assert(s1.players.p2.deck[s1.players.p2.deck.length - 1] === "T2465-OPP-ULT", "デッキの一番下に戻っている")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "回復状態のスピリットは戻らない")
    assert(!yomi.isRested, "イザナギ＆イザナミありで黄泉スピリットが回復する")

    // イザナギ不在→回復しない
    const s2 = game("072-4b-ng")
    const yomi2 = putOnField(s2, "p1", "T2465-YOMI-SPIRIT", 1)
    yomi2.isRested = true
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    opp2.isRested = true
    s2.players.p1.hand = [C_072]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(yomi2.isRested, "イザナギ＆イザナミ不在では黄泉スピリットは回復しない")
}

// ============================================================
// 5. BS55-075 ホーリーサイン（F55B-13）
// ============================================================
console.log("=== 5a. BS55-075 節1：メイン（デッキ下ドロー＋ライフ5以上で通常ネクサス＆創界神停止／Q25740・Q25741・Q25742） ===")
{
    const s = game("075-5a")
    s.players.p1.life = 5
    s.players.p1.deck = [VANILLA, VANILLA, "T2465-JYUMA"] // 一番下が樹魔
    const oppSp = putOnField(s, "p2", VANILLA, 1) // BP2000
    const oppNx = putOnField(s, "p2", "T2465-OPP-NEXUS-BUFF", 0) // +1000・赤シンボル
    const oppGw = putOnField(s, "p2", "T2465-OPP-GW-BUFF", 0) // +2000・神シンボル
    const oppGwImmune = putOnField(s, "p2", "T2465-OPP-GW-IMMUNE", 0) // マジック耐性 +2000・神シンボル（Q25741）
    const oppCstone = putOnField(s, "p2", "T2465-OPP-CSTONE", 0) // 創界石 +500・赤シンボル（Q25740）
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", oppSp) === 6500, `使用前BP=1000+1000+2000+2000+500=6500（実際: ${effectiveBp(s, "p2", oppSp)}）`)

    s.players.p1.hand = [C_075]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand[0] === "T2465-JYUMA", "デッキの一番下から1枚ドローした")
    // 通常ネクサス・通常創界神は効果＆シンボル停止、耐性創界神（Q25741）と創界石（Q25740）は維持
    assert(nexusEffectsDisabledFor(s, "p2", oppNx), "相手通常ネクサスは効果停止")
    assert(nexusEffectsDisabledFor(s, "p2", oppGw), "相手創界神ネクサスは効果停止")
    assert(!nexusEffectsDisabledFor(s, "p2", oppGwImmune), "Q25741: マジック耐性の相手創界神は効果停止しない")
    assert(!nexusEffectsDisabledFor(s, "p2", oppCstone), "Q25740: 創界石ネクサスは対象外なので効果停止しない")
    assert(instanceSymbolMarks(oppNx).length === 0, "相手通常ネクサスのシンボルが0に固定")
    assert(instanceSymbolMarks(oppGw).length === 0, "相手創界神のシンボルが0に固定")
    assert(instanceSymbolMarks(oppCstone).length === 1, "Q25740: 創界石ネクサスのシンボルは0にならない")
    assert(effectiveBp(s, "p2", oppSp) === 3500, `停止後BP=1000+耐性創界神2000+創界石500=3500（実際: ${effectiveBp(s, "p2", oppSp)}）`)

    // 相手ターンを挟み、次の自分のスタートステップで解除される
    endTurn(s) // p2 ターン
    assert(nexusEffectsDisabledFor(s, "p2", oppGw), "相手ターン中はまだ停止中")
    endTurn(s) // p1 の次のターン（スタートステップ通過）
    assert(!nexusEffectsDisabledFor(s, "p2", oppNx) && !nexusEffectsDisabledFor(s, "p2", oppGw), "次の自分のスタートステップで解除")
    assert(effectiveBp(s, "p2", oppSp) === 6500, `解除後BP6500に戻る（実際: ${effectiveBp(s, "p2", oppSp)}）`)
}

console.log("=== 5b. BS55-075 節1：ライフ4以下は停止しない＆節2：フラッシュBP+2000 ===")
{
    const s = game("075-5b")
    s.players.p1.life = 4
    const sp = putOnField(s, "p1", VANILLA, 1) // BP1000
    const oppGw = putOnField(s, "p2", "T2465-OPP-GW-BUFF", 0)
    s.players.p1.hand = [C_075, C_075]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!nexusEffectsDisabledFor(s, "p2", oppGw), "ライフ4以下では相手創界神は停止しない")
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s, "p1", sp) === 3000, `フラッシュでBP+2000（実際: ${effectiveBp(s, "p1", sp)}）`)
}

// ============================================================
// 6. BS55-RV001 ドラグノ近衛兵
// ============================================================
console.log("=== 6a. BS55-RV001 節1：相手効果破壊/消滅→トラッシュのドラグノ軽減最大召喚（Q8701）／バトル破壊× ===")
{
    // 相手効果破壊→トラッシュからドラグノ（コスト5・赤軽減3→支払2）を召喚
    const s1 = game("rv001-6a-destroy")
    const me1 = putOnField(s1, "p1", C_RV001, 1)
    s1.players.p1.trashCards = ["T2465-DRAGNO"]
    s1.players.p1.reserve = 3 // 支払2 + 維持コア1
    s1.players.p2.hand = ["T2465-OPP-DESTROY-MAGIC"]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "T2465-DRAGNO"), "Q8701: 相手効果破壊でトラッシュのドラグノを軽減最大で召喚")
    assert(s1.players.p1.reserve === 1, `コスト5-最大軽減3=2支払＋維持1（自壊1コア回収で残1。実際: ${s1.players.p1.reserve}）`)

    // 相手効果消滅→手元からドラグノ召喚
    const s2 = game("rv001-6a-vanish")
    const me2 = putOnField(s2, "p1", C_RV001, 1)
    s2.players.p1.tegamoto = ["T2465-DRAGNO"]
    s2.players.p1.reserve = 3
    s2.players.p2.hand = ["T2465-OPP-VANISH-MAGIC"]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "T2465-DRAGNO"), "Q8701: 相手効果消滅で手元のドラグノを軽減最大で召喚")

    // バトル破壊→誘発しない
    const s3 = game("rv001-6a-battle-ng")
    const me3 = putOnField(s3, "p1", C_RV001, 1) // BP3000
    const opp3 = putOnField(s3, "p2", "T2465-OPP-5000", 1) // BP5000
    s3.players.p1.trashCards = ["T2465-DRAGNO"]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === "T2465-DRAGNO"), "バトル破壊では誘発しない")
}

console.log("=== 6b. BS55-RV001 節2：Lv2自分メインで自身と赤創界石に赤シンボル+1（Lv1・アタックステップ×） ===")
{
    const s = game("rv001-6b")
    const me = putOnField(s, "p1", C_RV001, 3) // Lv2
    const redStone = putOnField(s, "p1", "T2465-OPP-CSTONE", 0) // 赤の創界石
    const purpleStone = putOnField(s, "p1", "T2465-CSTONE-PURPLE", 0) // 紫の創界石
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(me).filter((c) => c === "red").length === 2, `Lv2メインで自身の赤シンボル2（実際: ${instanceSymbolMarks(me).length}）`)
    assert(instanceSymbolMarks(redStone).filter((c) => c === "red").length === 2, `Lv2メインで赤創界石の赤シンボル2（実際: ${instanceSymbolMarks(redStone).length}）`)
    assert(instanceSymbolMarks(purpleStone).filter((c) => c === "red").length === 0, "紫創界石には追加されない")

    // アタックステップでは追加されない
    handleAction(s, "p1", { type: "nextPhase" })
    assert(instanceSymbolMarks(me).filter((c) => c === "red").length === 1, "アタックステップでは自身+1は消える")
    assert(instanceSymbolMarks(redStone).filter((c) => c === "red").length === 1, "アタックステップでは赤創界石+1は消える")
}

// ============================================================
// 7. BS55-RV002 ソードール
// ============================================================
console.log("=== 7. BS55-RV002：白扱い＋紫創界石ありで黄扱い＆相手離脱時1ドロー（Q8702） ===")
{
    // 紫創界石なし：紫＋白のみ、離脱してもドローしない
    const s1 = game("rv002-ng")
    const me1 = putOnField(s1, "p1", C_RV002, 1) // BP1000
    const opp1 = putOnField(s1, "p2", "T2465-OPP-5000", 1)
    refreshLevelAsOverrides(s1)
    assert(instColors(me1).includes("purple") && instColors(me1).includes("white"), "紫＋白扱い")
    assert(!instColors(me1).includes("yellow"), "紫創界石なしでは黄扱いにならない")
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "block", instanceId: opp1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    assert(s1.players.p1.hand.length === 0, "紫創界石なしでは相手バトル破壊されてもドローしない")

    // 紫創界石あり：紫＋白＋黄扱い、相手バトル破壊で1ドロー
    const s2 = game("rv002-ok")
    putOnField(s2, "p1", "T2465-CSTONE-PURPLE", 0)
    const me2 = putOnField(s2, "p1", C_RV002, 1)
    const opp2 = putOnField(s2, "p2", "T2465-OPP-5000", 1)
    refreshLevelAsOverrides(s2)
    assert(instColors(me2).includes("yellow"), "紫創界石ありで黄としても扱う")
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "block", instanceId: opp2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(s2.players.p1.hand.length === 1, "Q8702: 紫創界石ありで相手バトル破壊時に1ドロー")
}

// ============================================================
// 8. BS55-RV003 森林のセッコーキジ
// ============================================================
console.log("=== 8. BS55-RV003：赤扱い＋緑創界石ありで白扱い＆相手離脱時コア+1（Q8703） ===")
{
    // 緑創界石なし：緑＋赤のみ、バウンスされてもコア増えない
    const s1 = game("rv003-ng")
    const me1 = putOnField(s1, "p1", C_RV003, 1)
    s1.players.p2.hand = ["T2465-OPP-BOUNCE-MAGIC"]
    refreshLevelAsOverrides(s1)
    assert(instColors(me1).includes("green") && instColors(me1).includes("red"), "緑＋赤扱い")
    assert(!instColors(me1).includes("white"), "緑創界石なしでは白扱いにならない")
    const resBefore1 = s1.players.p1.reserve
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    // バウンスで自身の1コアがリザーブに戻るのみ（ボイドからは増えない）
    assert(s1.players.p1.reserve === resBefore1 + 1, "緑創界石なしではボイドからコアが増えない")

    // 緑創界石あり：緑＋赤＋白扱い、相手バウンス時にボイド→リザーブ+1
    const s2 = game("rv003-ok")
    putOnField(s2, "p1", "T2465-CSTONE-GREEN", 0)
    const me2 = putOnField(s2, "p1", C_RV003, 1)
    s2.players.p2.hand = ["T2465-OPP-BOUNCE-MAGIC"]
    refreshLevelAsOverrides(s2)
    assert(instColors(me2).includes("white"), "緑創界石ありで白としても扱う")
    const resBefore2 = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.reserve === resBefore2 + 2, `Q8703: 緑創界石ありで相手バウンス時に自身1コア+ボイド1コア（実際: ${s2.players.p1.reserve - resBefore2}）`)
}

// ============================================================
// 9. BS55-RV005 弓ピッド（F55C-1）
// ============================================================
console.log("=== 9a. BS55-RV005 節1：カウント×1000だけ自分のBP-効果を加算（カウント0では加算0） ===")
{
    // カウント3：BP-1000 が BP-4000 になる
    const s1 = game("rv005-9a-c3")
    addCount(s1, "p1", 3)
    putOnField(s1, "p1", C_RV005, 1)
    const opp1 = putOnField(s1, "p2", "T2465-OPP-5000", 1) // BP5000
    s1.players.p1.hand = ["T2465-BPMINUS-MAGIC"]
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s1, "p2", opp1) === 1000, `カウント3でBP-1000がBP-4000（5000→1000。実際: ${effectiveBp(s1, "p2", opp1)}）`)

    // カウント0：加算0で BP-1000 のまま
    const s2 = game("rv005-9a-c0")
    putOnField(s2, "p1", C_RV005, 1)
    const opp2 = putOnField(s2, "p2", "T2465-OPP-5000", 1)
    s2.players.p1.hand = ["T2465-BPMINUS-MAGIC"]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s2, "p2", opp2) === 4000, `カウント0でBP-1000のまま（5000→4000。実際: ${effectiveBp(s2, "p2", opp2)}）`)
}

console.log("=== 9b. BS55-RV005 節2：Lv3自分アタックステップでカウント増加→BP-＆BP0破壊（メインステップ×） ===")
{
    // Lv3自分アタックステップ：カウント0→1でBP-2000（本体1000+カウント1分1000）→BP2000の相手スピリットが破壊
    const s1 = game("rv005-9b-ok")
    putOnField(s1, "p1", C_RV005, 3) // Lv3
    const opp1 = putOnField(s1, "p2", "T2465-JYUMA", 1) // BP2000
    handleAction(s1, "p1", { type: "nextPhase" }) // attack
    addCount(s1, "p1", 1)
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "Lv3自分アタックステップのカウント+1でBP-2000→BP0破壊")

    // メインステップでは発火しない
    const s2 = game("rv005-9b-main-ng")
    putOnField(s2, "p1", C_RV005, 3)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    addCount(s2, "p1", 1)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "メインステップでは発火しない")
}

console.log("すべてのチェックに合格しました 🎉（part2465）")
