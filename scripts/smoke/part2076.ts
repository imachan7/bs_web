// smoke パート2076（BSC32・BSC33 創界神ユニット後半 18枚：data/cards/BSC3233-u02.json）
// 設計参照: docs/design/BSC3233_PLAN_gw.md
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveBp } from "../../shared/rules/bp"
import { spiritHasKeyword } from "../../shared/rules/keywordState"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { effectiveCost } from "../../shared/cost"
import { canBlock } from "../../shared/block"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const VANILLA_GREEN = "BS01-053" // ビートビートル（緑・コスト1・BP1000）
const VANILLA_YELLOW = "BS01-077" // ミケネ（黄・コスト1・BP1000）

// テスト用ダミーカード
const D_SHIRYO_VANISH = "ZTEST2076-SHIRYO-VANISH" // 死竜・召喚時相手スピリットコア1リザーブ
const D_OTHER_VANISH = "ZTEST2076-OTHER-VANISH" // 冥主（神皇/死竜以外）・召喚時相手スピリットコア1リザーブ
const D_SOJU_SP = "ZTEST2076-SOJU-SP" // 想獣・Lv1(1)/Lv2(2)・BP3000/5000
const D_HIGH_BP_SP = "ZTEST2076-HIGH-BP" // 赤・Lv1(1)/Lv2(3)・BP10000/12000
const D_PURPLE_CARD = "ZTEST2076-PURPLE-CARD" // 紫スピリット
const D_MAKAI_SP = "ZTEST2076-MAKAI-SP" // 「魔界」紫スピリット
const D_HAO_SP = "ZTEST2076-HAO-SP" // 覇皇スピリット
const D_BURST_SP = "ZTEST2076-BURST-SP" // バースト持ちスピリット
const D_GREEN_ARMOR_SP = "ZTEST2076-GREEN-ARMOR" // 緑耐性持ちスピリット
const D_BLUE_ARMOR_C3 = "ZTEST2076-BLUE-ARMOR-C3" // 青耐性持ちコスト3スピリット
const D_BP3000_SP = "ZTEST2076-BP3000" // BP3000
const D_BP5000_SP = "ZTEST2076-BP5000" // BP5000
const D_OWN_ULT = "ZTEST2076-OWN-ULT" // 自分のアルティメット（アタック役）
const D_COND_ULT = "ZTEST2076-COND-ULT" // 召喚条件「ライフ3以下」の天霊アルティメット
const D_TOSHIN_SP = "ZTEST2076-TOSHIN-SP" // 闘神スピリット（青・コスト3・BP4000）
const D_COST3_SP = "ZTEST2076-COST3-SP" // コスト3スピリット
const D_COST5_SP = "ZTEST2076-COST5-SP" // コスト5スピリット
const D_BRAVE_C4 = "ZTEST2076-BRAVE-C4" // コスト4ブレイヴ（合体条件コスト3以上）
const D_PRODUCER_LILI = "ZTEST2076-PRODUCER-LILI" // 黄1色創界神「プロデューサーリリ」
const D_OPP_GW = "ZTEST2076-OPP-GW" // 相手の創界神ネクサス
const D_ABS_SP1 = "ZTEST2076-ABS-1" // アブソリューツ1
const D_ABS_SP2 = "ZTEST2076-ABS-2" // アブソリューツ2
const D_TG_SP = "ZTEST2076-TG-SP" // トワイライトゴシック
const D_PA_C3 = "ZTEST2076-PA-C3" // プリティアニマルズ・コスト3
const D_DV_C4 = "ZTEST2076-DV-C4" // ダブルビビッド・コスト4
const D_GS_C4 = "ZTEST2076-GS-C4" // グランシエスタ・コスト4
const D_OPP_DESTROY_SP = "ZTEST2076-OPP-DESTROY" // 召喚時相手スピリット1体破壊
const D_FUYU_SP = "ZTEST2076-FUYU-SP" // 「冬の装い」コスト4・軽減黄2

function mkSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    extra: { reduction?: CardData["reduction"]; team?: string[]; levels?: CardData["levels"] } = {},
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: extra.reduction ?? [],
        family,
        levels: extra.levels ?? [{ level: 1, cores: 1, bp }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
        ...(extra.team ? { team: extra.team } : {}),
    }
}

CARD_DB.set(
    D_SHIRYO_VANISH,
    mkSpirit(D_SHIRYO_VANISH, "テスト死竜コア除去", "purple", 3, ["死竜"], 3000, [
        {
            id: `${D_SHIRYO_VANISH}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 },
        },
    ]),
)
CARD_DB.set(
    D_OTHER_VANISH,
    mkSpirit(D_OTHER_VANISH, "テスト冥主コア除去", "purple", 3, ["冥主"], 3000, [
        {
            id: `${D_OTHER_VANISH}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 },
        },
    ]),
)
CARD_DB.set(
    D_SOJU_SP,
    mkSpirit(D_SOJU_SP, "テスト想獣", "yellow", 3, ["想獣"], 3000, [], {
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 2, bp: 5000 },
        ],
    }),
)
CARD_DB.set(
    D_HIGH_BP_SP,
    mkSpirit(D_HIGH_BP_SP, "テスト高BP", "red", 5, ["地竜"], 10000, [], {
        levels: [
            { level: 1, cores: 1, bp: 10000 },
            { level: 2, cores: 3, bp: 12000 },
        ],
    }),
)
CARD_DB.set(D_PURPLE_CARD, mkSpirit(D_PURPLE_CARD, "テスト紫カード", "purple", 2, ["冥主"], 2000))
CARD_DB.set(D_MAKAI_SP, mkSpirit(D_MAKAI_SP, "テスト魔界スピリット", "purple", 3, ["夜族"], 3000))
CARD_DB.set(D_HAO_SP, mkSpirit(D_HAO_SP, "テスト覇皇", "red", 3, ["覇皇"], 3000))
CARD_DB.set(
    D_BURST_SP,
    mkSpirit(D_BURST_SP, "テストバースト持ち", "red", 3, ["覇皇"], 3000, [
        { id: `${D_BURST_SP}-e1`, kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } },
    ]),
)
CARD_DB.set(
    D_GREEN_ARMOR_SP,
    mkSpirit(D_GREEN_ARMOR_SP, "テストネクサス耐性", "white", 3, ["機獣"], 3000, [
        {
            id: `${D_GREEN_ARMOR_SP}-e1`,
            kind: "constraint",
            levels: [1],
            constraint: { type: "immuneToEffects", from: "opponent", against: "nexus" },
        },
    ]),
)
CARD_DB.set(
    D_BLUE_ARMOR_C3,
    mkSpirit(D_BLUE_ARMOR_C3, "テストネクサス耐性コスト3", "white", 3, ["機獣"], 3000, [
        {
            id: `${D_BLUE_ARMOR_C3}-e1`,
            kind: "constraint",
            levels: [1],
            constraint: { type: "immuneToEffects", from: "opponent", against: "nexus" },
        },
    ]),
)
CARD_DB.set(D_BP3000_SP, mkSpirit(D_BP3000_SP, "テストBP3000", "red", 2, ["地竜"], 3000))
CARD_DB.set(D_BP5000_SP, mkSpirit(D_BP5000_SP, "テストBP5000", "red", 4, ["地竜"], 5000))
CARD_DB.set(D_OWN_ULT, {
    cardId: D_OWN_ULT,
    name: "テスト自分のアルティメット",
    type: "ultimate",
    colors: ["yellow"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_COND_ULT, {
    cardId: D_COND_ULT,
    name: "テスト条件付き天霊アルティメット",
    type: "ultimate",
    colors: ["yellow"],
    cost: 6,
    reduction: [],
    family: ["天霊"],
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    summonCondition: { count: "ownLife", atMost: 3 },
    effects: [],
})
CARD_DB.set(D_TOSHIN_SP, mkSpirit(D_TOSHIN_SP, "テスト闘神", "blue", 3, ["闘神"], 4000))
CARD_DB.set(D_COST3_SP, mkSpirit(D_COST3_SP, "テストコスト3", "red", 3, ["地竜"], 3000))
CARD_DB.set(D_COST5_SP, mkSpirit(D_COST5_SP, "テストコスト5", "red", 5, ["地竜"], 5000))
CARD_DB.set(D_BRAVE_C4, {
    cardId: D_BRAVE_C4,
    name: "テストコスト4ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
    braveCondition: { minCost: 3 },
})
CARD_DB.set(D_PRODUCER_LILI, {
    cardId: D_PRODUCER_LILI,
    name: "プロデューサーリリ",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    colors: ["yellow"],
    cost: 2,
    reduction: ["yellow", "god"],
    family: ["創界神"],
    levels: [
        { level: 1, cores: 0, bp: 0 },
        { level: 2, cores: 4, bp: 0 },
    ],
    symbol: ["god"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    oracle: { targets: [{ cardType: "spirit", family: "詩姫" }], limit: null },
    effects: [],
})
CARD_DB.set(D_OPP_GW, {
    cardId: D_OPP_GW,
    name: "テスト相手創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    oracle: { targets: [], limit: null },
    effects: [],
})
CARD_DB.set(D_ABS_SP1, mkSpirit(D_ABS_SP1, "テストアブソリューツ1", "yellow", 2, ["詩姫"], 2000, [], { team: ["アブソリューツ"] }))
CARD_DB.set(D_ABS_SP2, mkSpirit(D_ABS_SP2, "テストアブソリューツ2", "yellow", 2, ["詩姫"], 2000, [], { team: ["アブソリューツ"] }))
CARD_DB.set(D_TG_SP, mkSpirit(D_TG_SP, "テストトワイライト", "yellow", 2, ["詩姫"], 2000, [], { team: ["トワイライトゴシック"] }))
CARD_DB.set(D_PA_C3, mkSpirit(D_PA_C3, "テストプリティアニマルズ", "yellow", 3, ["詩姫"], 3000, [], { team: ["プリティアニマルズ"] }))
CARD_DB.set(D_DV_C4, mkSpirit(D_DV_C4, "テストダブルビビッド", "yellow", 4, ["詩姫"], 3000, [], { team: ["ダブルビビッド"] }))
CARD_DB.set(D_GS_C4, mkSpirit(D_GS_C4, "テストグランシエスタ", "yellow", 4, ["詩姫"], 3000, [], { team: ["グランシエスタ"] }))
CARD_DB.set(
    D_OPP_DESTROY_SP,
    mkSpirit(D_OPP_DESTROY_SP, "テスト破壊スピリット", "red", 2, ["地竜"], 2000, [
        {
            id: `${D_OPP_DESTROY_SP}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "destroy", count: 1 },
        },
    ]),
)
CARD_DB.set(D_FUYU_SP, mkSpirit(D_FUYU_SP, "［冬の装い］テスト", "yellow", 4, ["詩姫"], 3000, [], { reduction: ["yellow", "yellow"] }))

function setup(phase: GameState["phase"] = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const deck = Array.from({ length: 30 }, () => VANILLA_RED)
    const s = createGame("r1", { p1: "p1", p2: "p2" }, { p1: "red", p2: "purple" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.spirits = []
    s.players.p2.field.ultimates = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.deck = [...deck]
    s.players.p2.deck = [...deck]
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): string | null {
    return handleAction(s, pid, action)
}

function attackUnblocked(s: GameState, atkId: string, attacker: PlayerId = "p1"): void {
    const defender: PlayerId = attacker === "p1" ? "p2" : "p1"
    const err = act(s, attacker, { type: "attack", instanceId: atkId })
    assert(err === null, `アタック宣言成功 (err=${err})`)
    if (s.pendingChoice) return
    if (s.battle) act(s, defender, { type: "pass" })
    if (s.pendingChoice) return
    if (s.battle) act(s, attacker, { type: "pass" })
    if (s.pendingChoice) return
    if (s.battle) act(s, defender, { type: "takeLife" })
}

// ============================================================
console.log("=== 0. データ存在確認（18枚） ===")
{
    const ids = [
        "BSC32-013", "BSC32-019", "BSC32-022", "BSC32-023", "BSC32-024", "BSC32-026", "BSC32-030",
        "BSC33-011", "BSC33-018", "BSC33-023", "BSC33-024", "BSC33-025", "BSC33-026", "BSC33-028",
        "BSC33-031", "BSC33-032", "BSC33-034", "BSC33-036",
    ]
    for (const id of ids) {
        const c = getCard(id)
        assert(c.cardId === id, `${id} が読み込める`)
    }
}

// ============================================================
console.log("=== 1. BSC32-013 タツミ ===")
{
    // e1: 【神技：2】相手スピリットのコアを1個だけ残してリザーブへ
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-013", 4)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    const foe = putSpirit(s, "p2", VANILLA_RED, 4)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-013-e1" }) === null, "BSC32-013-e1: 起動")
    assert(gw.cores === 2 && foe.cores === 1, "BSC32-013-e1: コア2払い・相手スピリットが1個だけ残る")

    // e2: 【神域】Lv2アタックステップ、自分の神皇/死竜スピリットの効果で相手スピリット消滅→相手ライフ-1
    const D_FLASH_SUMMON_SHIRYO = "ZTEST2076-FLASH-SHIRYO"
    CARD_DB.set(D_FLASH_SUMMON_SHIRYO, {
        cardId: D_FLASH_SUMMON_SHIRYO,
        name: "テストアタック中スピリット召喚マジック",
        type: "magic",
        colors: ["purple"],
        cost: 0,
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
                id: `${D_FLASH_SUMMON_SHIRYO}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 },
            },
        ],
    })
    const s2 = setup("attack")
    putGw(s2, "p1", "BSC32-013", 5) // Lv2 (cores>=5)
    putSpirit(s2, "p2", VANILLA_RED, 1) // コア1で消滅対象
    const atk2 = putSpirit(s2, "p1", VANILLA_RED, 1)
    s2.players.p1.hand = [D_FLASH_SUMMON_SHIRYO, D_SHIRYO_VANISH]
    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "死竜召喚マジック使用")
    assert(s2.players.p2.field.spirits.length === 0, "相手スピリット消滅")
    assert(s2.players.p2.life === 4, "BSC32-013-e2: 死竜の効果による消滅で相手ライフ-1")

    // 不発確認: 系統が神皇/死竜でない冥主スピリットの効果による消滅では発火しない
    const s3 = setup("attack")
    putGw(s3, "p1", "BSC32-013", 5) // Lv2 (cores>=5)
    putSpirit(s3, "p2", VANILLA_RED, 1)
    const atk3 = putSpirit(s3, "p1", VANILLA_RED, 1)
    s3.players.p1.hand = [D_FLASH_SUMMON_SHIRYO, D_OTHER_VANISH]
    act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    act(s3, "p2", { type: "pass" })
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0 }) === null, "冥主召喚マジック使用")
    assert(s3.players.p2.field.spirits.length === 0, "相手スピリット消滅（冥主）")
    assert(s3.players.p2.life === 5, "BSC32-013-e2: 系統不一致の消滅ではライフが減らない")

    // 既存カード回帰: BS36-015-e3（自分のライフにソウルコアがあり、死竜スピリットの効果で相手スピリット消滅→相手ライフ-1）
    const s4 = setup("main")
    putSpirit(s4, "p1", "BS36-015", 2) // Lv2 (cores>=2)
    s4.players.p1.soulCore = { zone: "life" }
    putSpirit(s4, "p2", VANILLA_RED, 1)
    s4.players.p1.hand = [D_SHIRYO_VANISH]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) === null, "BS36-015-e3: 死竜召喚")
    assert(s4.players.p2.field.spirits.length === 0, "BS36-015-e3: 相手スピリット消滅")
    assert(s4.players.p2.life === 4, "BS36-015-e3: 死竜の効果による消滅で相手ライフ-1")

    const s5 = setup("main")
    putSpirit(s5, "p1", "BS36-015", 2)
    s5.players.p1.soulCore = { zone: "life" }
    putSpirit(s5, "p2", VANILLA_RED, 1)
    s5.players.p1.hand = [D_OTHER_VANISH]
    assert(act(s5, "p1", { type: "summon", handIndex: 0 }) === null, "BS36-015-e3: 冥主召喚")
    assert(s5.players.p2.field.spirits.length === 0, "BS36-015-e3: 相手スピリット消滅（冥主）")
    assert(s5.players.p2.life === 5, "BS36-015-e3: 死竜以外の消滅では相手ライフが減らない")
}

// ============================================================
console.log("=== 2. BSC32-019 クラッキー・レイ ===")
{
    // e1: 【神技：4】フラッシュでBP比べをせずバトル終了（バトル外は起動不可）
    const s = setup("main")
    const gwMain = putGw(s, "p1", "BSC32-019", 4)
    assert(act(s, "p1", { type: "activateAbility", instanceId: gwMain.instanceId, effectId: "BSC32-019-e1" }) !== null, "BSC32-019-e1: バトル外は起動不可")

    const s2 = setup("attack")
    const gw = putGw(s2, "p1", "BSC32-019", 4)
    const atk = putSpirit(s2, "p1", VANILLA_RED, 1) // BP2000
    const blk = putSpirit(s2, "p2", D_HIGH_BP_SP, 1) // BP10000
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-019-e1" }) === null, "BSC32-019-e1: バトル中に起動")
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "block", instanceId: blk.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(s2.battle === null, "BSC32-019-e1: バトル終了")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === atk.instanceId), "BSC32-019-e1: BP比べせずアタッカー生存")
    assert(s2.players.p2.field.spirits.some((i) => i.instanceId === blk.instanceId), "BSC32-019-e1: ブロッカーも生存")

    // e2: 【神域】Lv2・自分の想獣（Lv2）がLv1ブロッカーにブロックされてもブロックされなかった扱い→相手ライフ-1
    const s3 = setup("attack")
    putGw(s3, "p1", "BSC32-019", 4) // Lv2
    const soju = putSpirit(s3, "p1", D_SOJU_SP, 2) // Lv2
    const blkLow = putSpirit(s3, "p2", D_HIGH_BP_SP, 1) // Lv1 (BP10000)
    act(s3, "p1", { type: "attack", instanceId: soju.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "block", instanceId: blkLow.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    assert(s3.players.p2.life === 4, "BSC32-019-e2: 同Lv以下のブロッカーを貫通してライフ-1")
    assert(s3.players.p1.field.spirits.some((i) => i.instanceId === soju.instanceId), "BSC32-019-e2: BP比べが起きず生存")
}

// ============================================================
console.log("=== 3. BSC32-022 ヴィオレ魔ゐ ===")
{
    // e1: 【神技：3】手札の紫1枚破棄→2ドロー／紫なしは起動不可／対話辞退時はコア払いのみ・破棄0・ドロー0
    const s = setup("main")
    const gw = putGw(s, "p1", "BSC32-022", 6)
    s.players.p1.hand = [VANILLA_RED] // 紫なし
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-022-e1" }) !== null, "BSC32-022-e1: 紫カードなしは起動不可")

    s.players.p1.hand = [D_PURPLE_CARD]
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-022-e1" }) === null, "BSC32-022-e1: 紫破棄で起動")
    assert(gw.cores === 3 && s.players.p1.trashCards.includes(D_PURPLE_CARD) && s.players.p1.hand.length === 2, "BSC32-022-e1: 紫破棄→2ドロー")

    // 対話モードで破棄を辞退
    const s2 = setup("main")
    s2.interactiveTargets = true
    const gw2 = putGw(s2, "p1", "BSC32-022", 6)
    s2.players.p1.hand = [D_PURPLE_CARD]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-022-e1" }) === null, "BSC32-022-e1: 対話起動")
    assert(s2.pendingChoice !== null, `BSC32-022-e1: 破棄の選択待ち (hand=${s2.players.p1.hand.length}, trash=${s2.players.p1.trashCards.length})`)
    assert(act(s2, "p1", { type: "resolveChoice" }) === null, "BSC32-022-e1: 破棄を辞退")
    assert(gw2.cores === 3 && s2.players.p1.hand.length === 1 && s2.players.p1.trashCards.length === 0, "BSC32-022-e1: 辞退で破棄せずドローもしない")

    // e2: 【神域】Lv2自分の「魔界」アタック時、相手スピリットコア1→リザーブ
    const s3 = setup("attack")
    putGw(s3, "p1", "BSC32-022", 4) // Lv2
    const makai = putSpirit(s3, "p1", D_MAKAI_SP, 1)
    const foe = putSpirit(s3, "p2", VANILLA_RED, 3)
    attackUnblocked(s3, makai.instanceId)
    assert(foe.cores === 2, "BSC32-022-e2: 「魔界」アタックで相手コア-1")
}

// ============================================================
console.log("=== 4. BSC32-023 巽 キマリ ===")
{
    // e1: 【神技：3】トラッシュからバースト持ちスピリットをセット
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-023", 4)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    s.players.p1.trashCards = [D_BURST_SP]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-023-e1" }) === null, "BSC32-023-e1: 起動")
    assert(gw.cores === 1 && s.players.p1.burst === D_BURST_SP, "BSC32-023-e1: トラッシュのバーストをセット")

    // e2: 【神域】Lv2自分のターン、覇皇/光導に【呪滅撃】付与（Lv1では付かない）
    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-023", 0) // Lv1
    const hao = putSpirit(s2, "p1", D_HAO_SP, 1)
    assert(!spiritHasKeyword(s2, "p1", hao, "jumetsugeki"), "BSC32-023-e2: Lv1では【呪滅撃】なし")
    gw2.cores = 6 // Lv2 (cores>=6)
    assert(spiritHasKeyword(s2, "p1", hao, "jumetsugeki"), "BSC32-023-e2: Lv2で覇皇に【呪滅撃】付与")
}

// ============================================================
console.log("=== 5. BSC32-024 百瀬 華実 ===")
{
    // e1: 【神域】ライフ減少後、リザーブか自身にコア+1（対話で検証・他の創界神があっても自身のみ対象）
    const s = setup("attack", "p2")
    s.interactiveTargets = true
    const gw = putGw(s, "p1", "BSC32-024", 0)
    const otherGw = putGw(s, "p1", D_PRODUCER_LILI, 0)
    const p2Atk = putSpirit(s, "p2", VANILLA_RED, 1)
    act(s, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "takeLife" })
    assert(s.pendingChoice !== null, "BSC32-024-e1: 任意発動確認")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "BSC32-024-e1: 発動承認")
    assert(s.pendingChoice !== null, "BSC32-024-e1: 置き先モード選択")
    assert(act(s, "p1", { type: "resolveChoice", option: "このネクサス" }) === null, "BSC32-024-e1: このネクサス選択")
    assert(s.pendingChoice === null && gw.cores === 1 && otherGw.cores === 0, "BSC32-024-e1: 他の創界神を選ばずこのネクサス自身にコア+1")

    // e2: 【神技：7】相手スピリットすべて重疲労（緑耐性には無効）＋支払後もLv2なら自分すべて回復／Lv1に下がれば回復しない
    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-024", 14) // 支払後7個でLv2維持
    const own1 = putSpirit(s2, "p1", VANILLA_RED, 1, true)
    const own2 = putSpirit(s2, "p1", VANILLA_GREEN, 1, true)
    const foe1 = putSpirit(s2, "p2", VANILLA_RED, 1)
    const foe2 = putSpirit(s2, "p2", VANILLA_GREEN, 1)
    const foeArmor = putSpirit(s2, "p2", D_GREEN_ARMOR_SP, 1)
    act(s2, "p1", { type: "attack", instanceId: putSpirit(s2, "p1", VANILLA_YELLOW, 1).instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-024-e2" }) === null, "BSC32-024-e2: 起動（Lv2維持）")
    assert(foe1.heavyRested === true && foe2.heavyRested === true && foeArmor.isRested === false, `BSC32-024-e2: 相手すべて重疲労（耐性持ち除く） (foe1=${foe1.heavyRested}, foe2=${foe2.heavyRested}, armor=${foeArmor.isRested})`)
    assert(!own1.isRested && !own2.isRested, "BSC32-024-e2: 支払後もLv2のため自分すべて回復")

    const s3 = setup("attack")
    const gw3 = putGw(s3, "p1", "BSC32-024", 7) // 支払後0個でLv1低下
    const ownRested = putSpirit(s3, "p1", VANILLA_RED, 1, true)
    const foe3 = putSpirit(s3, "p2", VANILLA_RED, 1)
    act(s3, "p1", { type: "attack", instanceId: putSpirit(s3, "p1", VANILLA_YELLOW, 1).instanceId })
    act(s3, "p2", { type: "pass" })
    assert(act(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "BSC32-024-e2" }) === null, "BSC32-024-e2: 起動（Lv1低下）")
    assert(foe3.heavyRested === true, "BSC32-024-e2: 相手は重疲労")
    assert(ownRested.isRested === true, "BSC32-024-e2: 支払後にLv1へ下がったため自分は回復しない")
}

// ============================================================
console.log("=== 6. BSC32-026 明の明星のエリス ===")
{
    // e1: 【神技：1】BP-3000＆BP0破壊
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-026", 3)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    putSpirit(s, "p2", D_BP3000_SP, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-026-e1" }) === null, "BSC32-026-e1: 起動")
    assert(s.players.p2.field.spirits.length === 0, "BSC32-026-e1: BP3000が0になって破壊")

    // e2: 【神域】Lv2自分のアルティメットアタック時、召喚条件を無視して手札の天霊アルティメットを召喚
    const s2 = setup("attack")
    putGw(s2, "p1", "BSC32-026", 4) // Lv2
    const ult = putUlt(s2, "p1", D_OWN_ULT, 1)
    s2.players.p1.life = 5 // D_COND_ULT の召喚条件（ライフ3以下）を満たさない
    s2.players.p1.hand = [D_COND_ULT]
    attackUnblocked(s2, ult.instanceId)
    assert(s2.players.p1.field.ultimates.some((i) => i.cardId === D_COND_ULT), "BSC32-026-e2: 召喚条件を無視して手札のアルティメットを召喚")
}

// ============================================================
console.log("=== 7. BSC32-030 群青 早雲 ===")
{
    // e1: 【神技：2】ブレイヴのコストを無視してコスト4以下の相手を破壊→破壊したら闘神に青シンボル+1
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-030", 4)
    const toshin = putSpirit(s, "p1", D_TOSHIN_SP, 1)
    const foeHost = putSpirit(s, "p2", D_COST3_SP, 1) // 素コスト3＋ブレイヴ4＝合計7（無視すれば3≦4）
    const br = createInstance(D_BRAVE_C4, s.turn, 0)
    s.players.p2.field.combinedBraves.push(br)
    foeHost.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
    const beforeSym = combinedSpiritSymbolColors(s, "p1", toshin).length
    act(s, "p1", { type: "attack", instanceId: toshin.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-030-e1" }) === null, "BSC32-030-e1: 起動")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foeHost.instanceId), "BSC32-030-e1: ブレイヴのコストを無視してコスト3を破壊")
    assert(combinedSpiritSymbolColors(s, "p1", toshin).length === beforeSym + 1, "BSC32-030-e1: 破壊したため闘神に青シンボル+1")

    // 不発確認: ネクサス耐性のコスト3のみでは起動不可（耐性で弾かれシンボル追加もなし）
    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-030", 4)
    const toshin2 = putSpirit(s2, "p1", D_TOSHIN_SP, 1)
    putSpirit(s2, "p2", D_BLUE_ARMOR_C3, 1)
    const beforeSym2 = combinedSpiritSymbolColors(s2, "p1", toshin2).length
    act(s2, "p1", { type: "attack", instanceId: toshin2.instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-030-e1" }) !== null, "BSC32-030-e1: ネクサス耐性コスト3のみでは起動不可")
    assert(s2.players.p2.field.spirits.length === 1 && combinedSpiritSymbolColors(s2, "p1", toshin2).length === beforeSym2, "BSC32-030-e1: 未破壊なのでシンボル追加なし")

    // 対話で破壊を辞退した場合も lastDestroyedCount=0 のためシンボル追加なし
    const s2b = setup("attack")
    s2b.interactiveTargets = true
    const gw2b = putGw(s2b, "p1", "BSC32-030", 4)
    const toshin2b = putSpirit(s2b, "p1", D_TOSHIN_SP, 1)
    putSpirit(s2b, "p2", D_COST3_SP, 1)
    const beforeSym2b = combinedSpiritSymbolColors(s2b, "p1", toshin2b).length
    act(s2b, "p1", { type: "attack", instanceId: toshin2b.instanceId })
    act(s2b, "p2", { type: "pass" })
    assert(act(s2b, "p1", { type: "activateAbility", instanceId: gw2b.instanceId, effectId: "BSC32-030-e1" }) === null, "BSC32-030-e1: 対話起動")
    assert(s2b.pendingChoice !== null, "BSC32-030-e1: 破壊の選択待ち")
    assert(act(s2b, "p1", { type: "resolveChoice" }) === null, "BSC32-030-e1: 破壊を辞退")
    assert(s2b.players.p2.field.spirits.length === 1 && combinedSpiritSymbolColors(s2b, "p1", toshin2b).length === beforeSym2b, "BSC32-030-e1: 辞退で未破壊なのでシンボル追加なし")

    // e2: 【神域】Lv2闘神のアタックで相手ライフ減少→相手デッキ破棄
    const s3 = setup("attack")
    putGw(s3, "p1", "BSC32-030", 6) // Lv2 (cores>=6)
    const toshin3 = putSpirit(s3, "p1", D_TOSHIN_SP, 1)
    const deckBefore = s3.players.p2.deck.length
    attackUnblocked(s3, toshin3.instanceId)
    assert(s3.players.p2.deck.length === deckBefore - 7, "BSC32-030-e2: 闘神のライフダメージで相手デッキ7枚破棄")
}

// ============================================================
console.log("=== 8. BSC33-011 ［要塞王子？］オージェリア・ディーン ===")
{
    // e1: 召喚時、相手の手札3枚につき1ドロー
    const s = setup("main")
    s.players.p2.hand = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED] // 6枚→2ドロー
    s.players.p1.hand = ["BSC33-011"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC33-011 召喚")
    assert(s.players.p1.hand.length === 2, "BSC33-011-e1: 相手手札6枚で2ドロー")

    // e2: アタックステップ開始時、お互いの創界神の数（2つ）だけアブソリューツをブロック不可に（対話で2体選択）
    const s2 = setup("main")
    s2.interactiveTargets = true
    const ogeria = putSpirit(s2, "p1", "BSC33-011", 3) // Lv2
    const abs1 = putSpirit(s2, "p1", D_ABS_SP1, 1)
    const abs2 = putSpirit(s2, "p1", D_ABS_SP2, 1)
    putGw(s2, "p1", D_PRODUCER_LILI, 0)
    putGw(s2, "p2", D_OPP_GW, 0)
    const blk = putSpirit(s2, "p2", VANILLA_RED, 1)
    act(s2, "p1", { type: "nextPhase" }) // main -> attack
    assert(s2.pendingChoice !== null, "BSC33-011-e2: 1体目の選択待ち")
    act(s2, "p1", { type: "resolveChoice", instanceId: ogeria.instanceId })
    assert(s2.pendingChoice !== null, "BSC33-011-e2: 2体目の選択待ち")
    act(s2, "p1", { type: "resolveChoice", instanceId: abs1.instanceId })
    assert(s2.pendingChoice === null, "BSC33-011-e2: 2体選び終えて終了")
    assert(canBlock(s2, "p2", blk, "p1", ogeria) !== null, "BSC33-011-e2: 1体目はブロック不可")
    assert(canBlock(s2, "p2", blk, "p1", abs1) !== null, "BSC33-011-e2: 2体目もブロック不可")
    assert(canBlock(s2, "p2", blk, "p1", abs2) === null, "BSC33-011-e2: 選んでいない3体目はブロック可能")
}

// ============================================================
console.log("=== 9. BSC33-018 ［冬の装い］ネイ・ランテイル ===")
{
    // e1a/e1b: アタック時、相手1体デッキ下＋ターン1回回復
    // e2: フラッシュでプロデューサー創界神コア1→ボイド、トワイライトゴシック1体ブロック不可
    const s = setup("attack")
    const nei = putSpirit(s, "p1", "BSC33-018", 2) // Lv2
    const gw = putGw(s, "p1", D_PRODUCER_LILI, 2)
    putSpirit(s, "p2", VANILLA_RED, 1)
    const blk = putSpirit(s, "p2", VANILLA_GREEN, 1)
    act(s, "p1", { type: "attack", instanceId: nei.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && !nei.isRested, "BSC33-018-e1a/e1b: 1体デッキ下＆回復")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: nei.instanceId, effectId: "BSC33-018-e2" }) === null, "BSC33-018-e2: 起動")
    assert(gw.cores === 1 && canBlock(s, "p2", blk, "p1", nei) !== null, "BSC33-018-e2: コア1支払い＆ブロック不可")
}

// ============================================================
console.log("=== 10. BSC33-023 ［冬の装い］ダイヤ・ルーン ===")
{
    // e1: 自分のメインステップ、「冬の装い」召喚時に黄シンボル+1（通常スピリットには乗らない）
    const s = setup("main")
    putSpirit(s, "p1", "BSC33-023", 1) // 素シンボル黄1＋追加黄1＝計2軽減
    assert(effectiveCost(s, "p1", getCard(D_FUYU_SP)) === 2, "BSC33-023-e1: 冬の装い召喚時に黄シンボル+1でコスト2軽減")
    assert(effectiveCost(s, "p1", getCard(D_PA_C3)) === 3, "BSC33-023-e1: 冬の装い以外には追加シンボルなし")

    // e2: Lv2アタック時1ドロー＋プリティアニマルズを1コスト召喚（《神託》は発揮されない）
    const s2 = setup("attack")
    const dia = putSpirit(s2, "p1", "BSC33-023", 2) // Lv2
    const gw = putGw(s2, "p1", D_PRODUCER_LILI, 0)
    s2.players.p1.hand = [D_PA_C3]
    attackUnblocked(s2, dia.instanceId)
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === D_PA_C3), "BSC33-023-e2: プリティアニマルズを1コスト召喚")
    assert(gw.cores === 0, "BSC33-023-e2: skipOracleで《神託》は発揮されない")
}

// ============================================================
console.log("=== 11. BSC33-024 ［冬の装い］ムゥ ===")
{
    // e1: 召喚時3枚オープン→プロデューサーリリかプリティアニマルズ1枚手札・残りデッキ上
    const s = setup("main")
    s.players.p1.deck = [VANILLA_RED, D_PA_C3, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s.players.p1.hand = ["BSC33-024"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC33-024 召喚")
    assert(s.players.p1.hand.includes(D_PA_C3), "BSC33-024-e1: プリティアニマルズを手札へ")

    // e2: Lv3アタック時1ドロー＋黄1色創界神のコア→トラッシュ
    const s2 = setup("attack")
    const mu = putSpirit(s2, "p1", "BSC33-024", 4) // Lv3
    const gw = putGw(s2, "p1", D_PRODUCER_LILI, 3)
    attackUnblocked(s2, mu.instanceId)
    assert(s2.players.p1.hand.length === 1 && gw.cores < 3, "BSC33-024-e2: 1ドロー＆黄1色創界神コア移動")
}

// ============================================================
console.log("=== 12. BSC33-025 ［冬の装い］ローリア・シープス ===")
{
    // e1: プリティアニマルズ1体につきBP+2000
    // e2: Lv2・相手ターン・プロデューサー創界神ありで相手効果耐性
    const s = setup("main", "p2")
    const lauria = putSpirit(s, "p1", "BSC33-025", 2) // Lv2 (素BP3000)
    putSpirit(s, "p1", D_PA_C3, 1) // プリティアニマルズ計2体→+4000
    assert(effectiveBp(s, "p1", lauria) === 7000, "BSC33-025-e1: プリティアニマルズ2体でBP+4000")
    putGw(s, "p1", D_PRODUCER_LILI, 0)
    s.players.p2.hand = [D_OPP_DESTROY_SP]
    s.players.p1.field.spirits = [lauria]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手破壊スピリット召喚")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === lauria.instanceId), "BSC33-025-e2: 相手効果を受けない")
}

// ============================================================
console.log("=== 13. BSC33-026 ［冬の装い］リオル・ティーダ ===")
{
    // e1: 【フレンド】＋e2: Lv2アタック時BP+5000
    const s = setup("attack")
    const riol = putSpirit(s, "p1", "BSC33-026", 2) // Lv2 (素BP8000)
    s.players.p1.deck = [D_PA_C3, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    act(s, "p1", { type: "attack", instanceId: riol.instanceId })
    assert(effectiveBp(s, "p1", riol) === 13000, "BSC33-026-e2: アタック時BP+5000")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D_PA_C3 && i.isRested), "BSC33-026-e1: 【フレンド】でプリティアニマルズを疲労召喚")
}

// ============================================================
console.log("=== 14. BSC33-028 ［冬の装い］フォーミュリア・エグゼシータ ===")
{
    // e1a: アタック時1ドロー＋e2: フラッシュで黄1色創界神コア1→ボイドでダブルビビッド召喚
    const s = setup("attack")
    const form = putSpirit(s, "p1", "BSC33-028", 2) // Lv2
    const gw = putGw(s, "p1", D_PRODUCER_LILI, 2)
    s.players.p1.hand = [D_DV_C4]
    act(s, "p1", { type: "attack", instanceId: form.instanceId })
    assert(s.players.p1.hand.length === 2, "BSC33-028-e1a: アタック時1ドロー")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: form.instanceId, effectId: "BSC33-028-e2" }) === null, "BSC33-028-e2: 起動")
    // 1個支払って召喚した詩姫で《神託》が発揮されコアが+1戻る（skipOracleなし）
    assert(gw.cores === 2 && s.players.p1.field.spirits.some((i) => i.cardId === D_DV_C4), "BSC33-028-e2: ダブルビビッドを1コスト召喚（《神託》で+1）")

    // e1b: ブロック時1ドロー
    const s2 = setup("attack", "p2")
    const form2 = putSpirit(s2, "p1", "BSC33-028", 1)
    const p2Atk = putSpirit(s2, "p2", VANILLA_RED, 1)
    act(s2, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "block", instanceId: form2.instanceId })
    assert(s2.players.p1.hand.length === 1, "BSC33-028-e1b: ブロック時1ドロー")
}

// ============================================================
console.log("=== 15. BSC33-031 ［学園制服］ネガズボッ子 ===")
{
    // e1: アタック時、自身を手札に戻して手札の「制服」以外の「ネガズボッ子」を無償召喚
    const s = setup("attack")
    const nega = putSpirit(s, "p1", "BSC33-031", 1)
    s.players.p1.hand = ["BSC33-032"]
    assert(act(s, "p1", { type: "attack", instanceId: nega.instanceId }) === null, "BSC33-031-e1: アタック宣言")
    assert(s.players.p1.hand.includes("BSC33-031") && s.players.p1.field.spirits.some((i) => i.cardId === "BSC33-032"), "BSC33-031-e1: 自身を手札へ戻し別ネガズボッ子を無償召喚")

    // e2: 相手による破壊時3枚オープン→プロデューサー創界神を手札へ
    const s2 = setup("main", "p2")
    putSpirit(s2, "p1", "BSC33-031", 1)
    s2.players.p1.deck = [VANILLA_RED, D_PRODUCER_LILI, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s2.players.p2.hand = [D_OPP_DESTROY_SP]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手による破壊")
    assert(s2.players.p1.hand.includes(D_PRODUCER_LILI), "BSC33-031-e2: プロデューサー創界神を手札へ")
}

// ============================================================
console.log("=== 16. BSC33-032 ［探してアルテミス］ネガズボッ子 ===")
{
    // e1: 召喚時6枚オープン→プロデューサー創界神を手札へ
    const s = setup("main")
    s.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, D_PRODUCER_LILI, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s.players.p1.hand = ["BSC33-032"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC33-032 召喚")
    assert(s.players.p1.hand.includes(D_PRODUCER_LILI), "BSC33-032-e1: 6枚オープンからプロデューサー創界神を手札へ")

    // e2: Lv2相手のアタックステップ中、グランシエスタすべてBP+2000
    const s2 = setup("attack", "p2")
    const art = putSpirit(s2, "p1", "BSC33-032", 2) // Lv2 (素BP3000)
    assert(effectiveBp(s2, "p1", art) === 5000, "BSC33-032-e2: 相手アタックステップにBP+2000")
    s2.turnPlayer = "p1"
    assert(effectiveBp(s2, "p1", art) === 3000, "BSC33-032-e2: 自分アタックステップではBP+2000なし")
}

// ============================================================
console.log("=== 17. BSC33-034 ［子フィンクスアイドル］コフィーナ ===")
{
    // e1: アタック時、詩姫/想獣を召喚→自分の場に黄/神シンボルしかなければ1ドロー
    // e2: 自分のターン中、自分の操作で自身のコアを0個にできない
    // e3: 相手スピリットすべてBP-1000
    const s = setup("attack")
    const cof = putSpirit(s, "p1", "BSC33-034", 1)
    const foe = putSpirit(s, "p2", D_BP3000_SP, 1)
    assert(effectiveBp(s, "p2", foe) === 2000, "BSC33-034-e3: 相手スピリットBP-1000")

    s.players.p1.hand = [D_GS_C4]
    attackUnblocked(s, cof.instanceId)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D_GS_C4) && s.players.p1.hand.length === 1, "BSC33-034-e1: 詩姫召喚＆黄シンボルのみで1ドロー")

    // e2: メインステップでコフィーナのコアを0にしようとすると拒否される
    const s2 = setup("main")
    const cof2 = putSpirit(s2, "p1", "BSC33-034", 1)
    assert(
        act(s2, "p1", { type: "moveCore", instanceId: cof2.instanceId, direction: "remove", confirmDeplete: true }) !== null,
        "BSC33-034-e2: 自分ターンに自身のコアを0にできない",
    )
}

// ============================================================
console.log("=== 18. BSC33-036 ［神聖少女］ケリュネ・ライトニング ===")
{
    // e1: 相手による破壊時、黄1色創界神コア1→ボイドで回復状態で残り、手札のグランシエスタを1コスト召喚（《神託》なし）
    const s = setup("main", "p2")
    const kery = putSpirit(s, "p1", "BSC33-036", 2, true) // 疲労状態
    const gw = putGw(s, "p1", D_PRODUCER_LILI, 2)
    s.players.p1.hand = [D_GS_C4]
    s.players.p2.hand = [D_OPP_DESTROY_SP]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手による破壊")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === kery.instanceId && !i.isRested), "BSC33-036-e1: 回復状態で残る")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D_GS_C4) && gw.cores === 1, "BSC33-036-e1: グランシエスタ1コスト召喚＆《神託》なし")

    // e2: Lv2アタック時、ターン1回回復
    const s2 = setup("attack")
    const kery2 = putSpirit(s2, "p1", "BSC33-036", 3) // Lv2 (cores>=3)
    attackUnblocked(s2, kery2.instanceId)
    assert(!kery2.isRested, "BSC33-036-e2: 1回目アタックで回復")
    attackUnblocked(s2, kery2.instanceId)
    assert(kery2.isRested, "BSC33-036-e2: 2回目はターン1回のため回復しない")
}

summary()
