// smoke パート2074（BSC32・BSC33 創界神ユニット前半 18枚：data/cards/BSC3233-u01.json）
// 設計参照: docs/design/BSC3233_PLAN_gw.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveBp } from "../../shared/rules/bp"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const VANILLA_GREEN = "BS01-053" // ビートビートル（緑・コスト1・BP1000）
const VANILLA_YELLOW = "BS01-077" // ミケネ（黄・コスト1・BP1000）

// テスト用ダミーカード
const D_KOJU_SP = "ZTEST2074-KOJU-SP" // 皇獣・コスト3・BP3000
const D_KOJU_LOW = "ZTEST2074-KOJU-LOW" // 皇獣・コスト2・BP2000
const D_RED_DESTROY_MAGIC = "ZTEST2074-RED-DESTROY" // 相手スピリット1体破壊（赤フラッシュ）
const D_KENJU_SP = "ZTEST2074-KENJU-SP" // 剣獣・コスト3・BP4000
const D_SHINSOKU_SP = "ZTEST2074-SHINSOKU-SP" // 殻虫・コスト3・【神速】持ち
const D_KENBA_BRAVE = "ZTEST2074-KENBA-BR" // 剣刃ブレイヴ・コスト4
const D_NINPU_SP = "ZTEST2074-NINPU-SP" // 忍風・コスト3・BP3000
const D_GREEN_OPEN_SP = "ZTEST2074-GREEN-OPEN" // 緑・召喚時1枚オープン
const D_SIMPLE_BURST = "ZTEST2074-SIMPLE-BURST" // ライフ減少後バースト（1ドロー）
const D_KIJU_SHINOU = "ZTEST2074-KIJU-SHINOU" // 機獣・神皇・コスト4
const D_KIJU_ONLY = "ZTEST2074-KIJU-ONLY" // 機獣のみ・コスト3
const D_OPP_DESTROY_SP = "ZTEST2074-OPP-DESTROY" // 相手スピリット召喚時1体破壊
const D_MAKAI_SP = "ZTEST2074-MAKAI-SP" // 「魔界」・コスト3
const D_TENREI_ULT = "ZTEST2074-TENREI-ULT" // 天霊アルティメット・コスト6（軽減黄2）
const D_BP3000_SP = "ZTEST2074-BP3000" // コスト2・BP3000
const D_BP5000_SP = "ZTEST2074-BP5000" // コスト4・BP5000
const D_SOJU_SP = "ZTEST2074-SOJU-SP" // 想獣・コスト3・BP4000
const D_COST3_SP = "ZTEST2074-COST3" // コスト3・BP1000
const D_ACCEL_SP = "ZTEST2074-ACCEL-SP" // 【アクセル】持ちスピリット・コスト4（軽減黄2）
const D_PRODUCER_LILI = "ZTEST2074-PRODUCER-LILI" // 黄1色創界神「プロデューサーリリ」
const D_YELLOW_GW_2 = "ZTEST2074-YELLOW-GW2" // 黄1色創界神（別名）
const D_ABS_SP = "ZTEST2074-ABS-SP" // アブソリューツ持ちスピリット
const D_SHIMAJO_SP = "ZTEST2074-SHIMAJO-SP" // 「四魔女」持ちスピリット・コスト2
const D_TG_SP = "ZTEST2074-TG-SP" // トワイライトゴシック持ちスピリット

function mkSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    extra: { reduction?: CardData["reduction"]; team?: string[] } = {},
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: extra.reduction ?? [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
        ...(extra.team ? { team: extra.team } : {}),
    }
}

CARD_DB.set(D_KOJU_SP, mkSpirit(D_KOJU_SP, "テスト皇獣C3", "red", 3, ["皇獣"], 3000))
CARD_DB.set(D_KOJU_LOW, mkSpirit(D_KOJU_LOW, "テスト皇獣C2", "red", 2, ["皇獣"], 2000))
CARD_DB.set(D_RED_DESTROY_MAGIC, {
    cardId: D_RED_DESTROY_MAGIC,
    name: "テスト赤破壊マジック",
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
            id: `${D_RED_DESTROY_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroy", count: 1 },
        },
    ],
})
CARD_DB.set(D_KENJU_SP, mkSpirit(D_KENJU_SP, "テスト剣獣C3", "green", 3, ["剣獣"], 4000))
CARD_DB.set(
    D_SHINSOKU_SP,
    mkSpirit(D_SHINSOKU_SP, "テスト神速殻虫", "green", 3, ["殻虫"], 4000, [
        { id: `${D_SHINSOKU_SP}-e1`, kind: "keyword", keyword: "soku", levels: null },
    ]),
)
CARD_DB.set(D_KENBA_BRAVE, {
    cardId: D_KENBA_BRAVE,
    name: "テスト剣刃ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["green"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
    braveCondition: { minCost: 3 },
})
CARD_DB.set(D_NINPU_SP, mkSpirit(D_NINPU_SP, "テスト忍風C3", "green", 3, ["忍風"], 3000))
CARD_DB.set(
    D_GREEN_OPEN_SP,
    mkSpirit(D_GREEN_OPEN_SP, "テスト緑オープン役", "green", 1, ["爪鳥"], 2000, [
        {
            id: `${D_GREEN_OPEN_SP}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                keepScope: true,
                actions: [
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    ]),
)
CARD_DB.set(
    D_SIMPLE_BURST,
    mkSpirit(D_SIMPLE_BURST, "テストバースト役", "green", 2, ["殻人"], 2000, [
        {
            id: `${D_SIMPLE_BURST}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "draw", count: 1 },
        },
    ]),
)
CARD_DB.set(D_KIJU_SHINOU, mkSpirit(D_KIJU_SHINOU, "テスト機獣神皇", "white", 4, ["機獣", "神皇"], 4000))
CARD_DB.set(D_KIJU_ONLY, mkSpirit(D_KIJU_ONLY, "テスト機獣のみ", "white", 3, ["機獣"], 3000))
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
CARD_DB.set(D_MAKAI_SP, mkSpirit(D_MAKAI_SP, "テスト魔界スピリット", "purple", 3, ["夜族"], 3000))
CARD_DB.set(D_BP3000_SP, mkSpirit(D_BP3000_SP, "テストBP3000", "red", 2, ["地竜"], 3000))
CARD_DB.set(D_BP5000_SP, mkSpirit(D_BP5000_SP, "テストBP5000", "red", 4, ["地竜"], 5000))
CARD_DB.set(D_SOJU_SP, mkSpirit(D_SOJU_SP, "テスト想獣C3", "yellow", 3, ["想獣"], 4000))
CARD_DB.set(D_COST3_SP, mkSpirit(D_COST3_SP, "テストコスト3", "red", 3, ["地竜"], 1000))
CARD_DB.set(
    D_ACCEL_SP,
    mkSpirit(
        D_ACCEL_SP,
        "テストアクセル役",
        "yellow",
        4,
        ["想獣"],
        3000,
        [
            {
                id: `${D_ACCEL_SP}-e1`,
                kind: "handActivated",
                timing: "flash",
                cost: { pay: 2, reduction: ["yellow"] },
                action: { type: "draw", count: 1 },
            },
        ],
        { reduction: ["yellow", "yellow"] },
    ),
)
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
    oracle: { targets: [], limit: null },
    effects: [],
})
CARD_DB.set(D_YELLOW_GW_2, {
    cardId: D_YELLOW_GW_2,
    name: "テスト黄創界神2",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    colors: ["yellow"],
    cost: 2,
    reduction: ["yellow", "god"],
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
CARD_DB.set(D_ABS_SP, mkSpirit(D_ABS_SP, "テストアブソリューツ", "yellow", 2, ["詩姫"], 2000, [], { team: ["アブソリューツ"] }))
CARD_DB.set(D_SHIMAJO_SP, mkSpirit(D_SHIMAJO_SP, "テスト四魔女スピリット", "yellow", 2, ["詩姫"], 2000, [], { team: ["トワイライトゴシック"] }))
CARD_DB.set(D_TG_SP, mkSpirit(D_TG_SP, "テストトワイライト", "yellow", 2, ["詩姫"], 2000, [], { team: ["トワイライトゴシック"] }))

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

function enterFlash1(s: GameState, atkId: string, attacker: PlayerId = "p1"): void {
    const err = act(s, attacker, { type: "attack", instanceId: atkId })
    assert(err === null, `アタック宣言成功 (err=${err})`)
    assert(s.battle !== null, "flashに入った")
}

// ============================================================
console.log("=== 0. データ存在確認 ===")
{
    const ids = [
        "BSC32-004", "BSC32-012", "BSC32-014", "BSC32-015", "BSC32-016",
        "BSC32-018", "BSC32-021", "BSC32-028", "BSC32-037",
        "BSC33-001", "BSC33-003", "BSC33-005", "BSC33-006", "BSC33-008",
        "BSC33-015", "BSC33-016",
    ]
    for (const id of ids) {
        const c = getCard(id)
        assert(c.cardId === id && c.effects.length > 0, `${id} が読み込めて effects が空でない`)
    }
}

// ============================================================
console.log("=== 1. BSC32-004 灼熱の蟻王アント・レス ===")
{
    // e1: 重疲労＋回復（ターン1回）、e2: Lv2ドロー＋赤1色/緑1色の創界神（または自身）にコア+1
    const s = setup("attack")
    s.interactiveTargets = true
    const me = putSpirit(s, "p1", "BSC32-004", 3) // Lv2
    const gw = putGw(s, "p1", "BSC32-014", 0) // 緑1色創界神
    const foe = putSpirit(s, "p2", D_BP5000_SP, 1)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "004: 1回目アタック宣言")
    // 対話モードでe2の置き先に創界神を選ぶ
    assert(s.pendingChoice !== null, "004-e2: 置き先選択待ち")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: gw.instanceId }) === null, "004-e2: 緑1色創界神を選択")
    if (s.battle) act(s, "p2", { type: "pass" })
    if (s.battle) act(s, "p1", { type: "pass" })
    if (s.battle) act(s, "p2", { type: "takeLife" })
    assert(foe.isRested && foe.heavyRested === true, "004-e1: 相手スピリットを重疲労させた")
    assert(!me.isRested, "004-e1: 自身が回復した")
    assert(s.players.p1.hand.length === 1, "004-e2: 1枚ドローした")
    assert(gw.cores === 1, "004-e2: 緑1色の創界神にボイドからコア1個置いた")
    // 2回目のアタック：e1はターン1回なので回復しない、e2は再度発揮
    s.interactiveTargets = false
    attackUnblocked(s, me.instanceId)
    assert(me.isRested, "004-e1: 2回目はターン1回で回復しない")
    assert(s.players.p1.hand.length === 2 && me.cores === 4, "004-e2: 2回目もドローとコア増加")

    // 相手0体でも回復し、対象創界神なしなら自身にコアを置く（Q12233）
    const s2 = setup("attack")
    const me2 = putSpirit(s2, "p1", "BSC32-004", 3)
    attackUnblocked(s2, me2.instanceId)
    assert(!me2.isRested, "004-e1: 相手0体でも回復する")
    assert(me2.cores === 4, "004-e2: 創界神が無いときは自身にコア+1")
}

// ============================================================
console.log("=== 2. BSC32-012 炎 利家 ===")
{
    // 神託：コスト3以上皇獣は乗る・コスト2皇獣は乗らない
    const s = setup("main")
    const gw = putGw(s, "p1", "BSC32-012", 0)
    s.players.p1.hand = [D_KOJU_SP, D_KOJU_LOW]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "皇獣C3召喚")
    assert(gw.cores === 1, "012-oracle: コスト3以上の皇獣でコア+1")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "皇獣C2召喚")
    assert(gw.cores === 1, "012-oracle: コスト2の皇獣は神託対象外")

    // e1: 神技3（メイン・ターン1回）2枚オープン→皇獣手札・残り破棄
    gw.cores = 6
    s.players.p1.deck = [D_KOJU_SP, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    const err1 = act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-012-e1" })
    assert(err1 === null, `012-e1: 神技3発動 (err=${err1})`)
    assert(gw.cores === 3, "012-e1: コア3個をボイドへ")
    assert(s.players.p1.hand.includes(D_KOJU_SP), "012-e1: 皇獣を手札に加えた")
    assert(s.players.p1.trashCards.includes(VANILLA_GREEN), "012-e1: 残りは破棄した")
    const err2 = act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-012-e1" })
    assert(err2 !== null, "012-e1: ターン1回で2回目は使えない")

    // e2: 神域Lv2（コア5）自分の効果で相手破壊→皇獣1体回復
    const s2 = setup("attack")
    putGw(s2, "p1", "BSC32-012", 5)
    const koju = putSpirit(s2, "p1", D_KOJU_SP, 1, true)
    const atk = putSpirit(s2, "p1", VANILLA_RED, 1)
    putSpirit(s2, "p2", VANILLA_RED, 1)
    s2.players.p1.hand = [D_RED_DESTROY_MAGIC]
    enterFlash1(s2, atk.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "赤破壊マジック使用")
    assert(!koju.isRested, "012-e2: 自分の効果で相手破壊時に皇獣が回復した")
}

// ============================================================
console.log("=== 3. BSC32-014 兵堂 剣蔵 ===")
{
    // oracle + e1（神技3：相手疲労）+ e2（神域Lv2：剣獣ライフ減で疲労相手をデッキ下）
    const s = setup("main")
    const gw = putGw(s, "p1", "BSC32-014", 0)
    s.players.p1.hand = [D_KENJU_SP]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "剣獣召喚")
    assert(gw.cores === 1, "014-oracle: 剣獣C3で神託")

    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-014", 8) // 3払ってもLv2(5)維持
    const kenju = putSpirit(s2, "p1", D_KENJU_SP, 1)
    const foe = putSpirit(s2, "p2", VANILLA_RED, 1)
    enterFlash1(s2, kenju.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-014-e1" }) === null, "014-e1: 神技3発動")
    assert(foe.isRested && gw2.cores === 5, "014-e1: 相手スピリットを疲労させた")
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.field.spirits.length === 0, "014-e2: 剣獣のライフ減少で疲労相手をデッキ下へ")

    // 任意辞退（interactiveTargets = true）
    const s3 = setup("attack")
    s3.interactiveTargets = true
    putGw(s3, "p1", "BSC32-014", 5)
    const kenju3 = putSpirit(s3, "p1", D_KENJU_SP, 1)
    putSpirit(s3, "p2", VANILLA_RED, 1, true)
    attackUnblocked(s3, kenju3.instanceId)
    assert(s3.pendingChoice !== null, "014-e2: 任意確認待ち")
    act(s3, "p1", { type: "resolveChoice", option: "no" })
    assert(s3.players.p2.field.spirits.length === 1, "014-e2: 辞退で相手は場に残る")
}

// ============================================================
console.log("=== 4. BSC32-015 ゴーディ・ダーイン ===")
{
    // e1（神技4：手札/手元から1コスト召喚）
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-015", 8)
    const atk = putSpirit(s, "p1", VANILLA_GREEN, 1)
    s.players.p1.tegamoto = [D_KENBA_BRAVE]
    const r0 = s.players.p1.reserve
    enterFlash1(s, atk.instanceId)
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-015-e1" }) === null, "015-e1: 手元の剣刃ブレイヴを1コスト召喚")
    assert(s.players.p1.tegamoto.length === 0, "015-e1: 手元から出た")
    assert(
        s.players.p1.field.spirits.some((i) => i.cardId === D_KENBA_BRAVE) ||
            s.players.p1.field.combinedBraves.some((i) => i.cardId === D_KENBA_BRAVE),
        "015-e1: ブレイヴが場に出た",
    )
    assert(s.players.p1.reserve <= r0 - 1, "015-e1: 1コスト支払った")

    // e2（神域Lv2：神速持ちがライフ減でターン1回ずつ回復）
    const s2 = setup("attack")
    putGw(s2, "p1", "BSC32-015", 4)
    const shin = putSpirit(s2, "p1", D_SHINSOKU_SP, 1)
    attackUnblocked(s2, shin.instanceId)
    assert(!shin.isRested, "015-e2: 神速持ちがライフ減で回復した")
    attackUnblocked(s2, shin.instanceId)
    assert(shin.isRested, "015-e2: 同じスピリット2回目はターン1回で回復しない")
}

// ============================================================
console.log("=== 5. BSC32-016 宝緑院 兼続 ===")
{
    // e1: 自分の緑の効果でデッキからオープンされたら手札へ
    const s = setup("main")
    s.players.p1.deck = ["BSC32-016", ...Array.from({ length: 20 }, () => VANILLA_GREEN)]
    s.players.p1.hand = [D_GREEN_OPEN_SP]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "緑オープン役召喚")
    assert(s.players.p1.hand.includes("BSC32-016"), "016-e1: 緑のオープンで手札に加わった")

    // oracle（ターン1回制限）
    const gw = putGw(s, "p1", "BSC32-016", 0)
    s.players.p1.hand = [D_NINPU_SP, D_NINPU_SP]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "忍風1体目")
    assert(gw.cores === 1, "016-oracle: 1体目で神託")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "忍風2体目")
    assert(gw.cores === 1, "016-oracle: 召喚/煌臨神託はターン1回")

    // e2: 神技3（コア+1＋任意で忍風を手札へ戻す）
    const s2 = setup("attack")
    s2.interactiveTargets = true
    const gw2 = putGw(s2, "p1", "BSC32-016", 3)
    const nin = putSpirit(s2, "p1", D_NINPU_SP, 1)
    const r0 = s2.players.p1.reserve
    enterFlash1(s2, nin.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-016-e2" }) === null, "016-e2: 神技3発動")
    // コア置き先選択（リザーブへ）
    assert(s2.pendingChoice !== null, "016-e2: コア置き先選択待ち")
    act(s2, "p1", { type: "resolveChoice", option: "リザーブに置く" })
    assert(s2.players.p1.reserve === r0 + 1, "016-e2: リザーブにコア+1")
    // 忍風を戻す選択を辞退
    assert(s2.pendingChoice !== null, "016-e2: 忍風戻し選択待ち")
    act(s2, "p1", { type: "resolveChoice", option: "skip" })
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === nin.instanceId), "016-e2: 辞退で忍風は場に残る")

    // e3: 神域Lv2（バースト発動後：相手疲労3体手札へ＋相手手札枚数ぶん自分回復）
    const s3 = setup("attack", "p2")
    putGw(s3, "p1", "BSC32-016", 3) // Lv2
    placeBurst(s3, "p1", D_SIMPLE_BURST)
    const my1 = putSpirit(s3, "p1", VANILLA_GREEN, 1, true)
    const my2 = putSpirit(s3, "p1", VANILLA_GREEN, 1, true)
    const p2Atk = putSpirit(s3, "p2", VANILLA_RED, 1)
    putSpirit(s3, "p2", VANILLA_RED, 1, true)
    s3.players.p2.hand = [] // 2体戻って手札2枚になる
    attackUnblocked(s3, p2Atk.instanceId, "p2")
    assert(s3.players.p2.field.spirits.length === 0, "016-e3: 疲労相手を手札に戻した")
    assert(!my1.isRested && !my2.isRested, "016-e3: 相手手札枚数ぶん自分スピリットが回復した")
}

// ============================================================
console.log("=== 6. BSC32-018 メイ・メリーハッダ ===")
{
    // e1: 神技3（機獣回復＋神皇/十冠ならスピリット/ネクサス耐性）
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-018", 8)
    const kiju = putSpirit(s, "p1", D_KIJU_SHINOU, 1, true)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    enterFlash1(s, atk.instanceId)
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-018-e1" }) === null, "018-e1: 神技3発動")
    assert(!kiju.isRested, "018-e1: 機獣が回復した")
    assert(
        s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === kiju.instanceId && t.content.some((c) => c.type === "immune")),
        "018-e1: 神皇を持つので耐性が付与された",
    )

    // e2: 神技5（Lv2・相手1体デッキ下）
    const foe = putSpirit(s, "p2", VANILLA_RED, 1)
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-018-e2" }) === null, "018-e2: 神技5発動")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === foe.cardId, "018-e2: 相手をデッキ下へ")

    // 神皇/十冠を持たない機獣は回復するが耐性なし
    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-018", 3)
    const kiju2 = putSpirit(s2, "p1", D_KIJU_ONLY, 1, true)
    const atk2 = putSpirit(s2, "p1", VANILLA_RED, 1)
    enterFlash1(s2, atk2.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-018-e1" }) === null, "018-e1: 機獣のみ回復")
    assert(!kiju2.isRested, "018-e1: 回復はする")
    assert(!s2.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === kiju2.instanceId), "018-e1: 神皇/十冠が無いので耐性なし")
}

// ============================================================
console.log("=== 7. BSC32-021 スイレン ===")
{
    // oracle（「魔界」C3）
    const s = setup("main")
    const gw = putGw(s, "p1", "BSC32-021", 0)
    s.players.p1.hand = [D_MAKAI_SP]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "魔界C3召喚")
    assert(gw.cores === 1, "021-oracle: 魔界C3で神託")

    // e1: 神技4（自分ターンフラッシュ：疲労相手破壊）
    const s2 = setup("attack")
    const gw2 = putGw(s2, "p1", "BSC32-021", 4)
    const atk = putSpirit(s2, "p1", VANILLA_RED, 1)
    putSpirit(s2, "p2", VANILLA_RED, 1, true)
    enterFlash1(s2, atk.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BSC32-021-e1" }) === null, "021-e1: 神技4発動")
    assert(s2.players.p2.field.spirits.length === 0, "021-e1: 疲労状態の相手を破壊した")

    // e2: 神域Lv2（相手ターン：相手疲労で1ドロー）＋相手ターンではe1不可
    const s3 = setup("attack", "p2")
    const gw3 = putGw(s3, "p1", "BSC32-021", 4)
    const p2Atk = putSpirit(s3, "p2", VANILLA_RED, 1)
    enterFlash1(s3, p2Atk.instanceId, "p2")
    assert(s3.players.p1.hand.length === 1, "021-e2: 相手ターンに相手が疲労して1ドローした")
    assert(act(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "BSC32-021-e1" }) !== null, "021-e1: 相手ターンは使えない")
}

// ============================================================
console.log("=== 8. BSC32-028 キキ・ベーレシア ===")
{
    // e1: 神技2（手元のアクセル持ちスピリットをフル軽減召喚）
    const s = setup("attack")
    const gw = putGw(s, "p1", "BSC32-028", 3)
    const atk = putSpirit(s, "p1", VANILLA_YELLOW, 1)
    s.players.p1.tegamoto = [D_ACCEL_SP] // コスト4・軽減黄2 -> 2コスト支払い
    const r0 = s.players.p1.reserve
    enterFlash1(s, atk.instanceId)
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-028-e1" }) === null, "028-e1: 神技2発動")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.field.spirits.some((i) => i.cardId === D_ACCEL_SP), "028-e1: 手元からアクセル持ちを召喚")
    assert(s.players.p1.reserve === r0 - 2 - 1, "028-e1: フル軽減で2コスト＋維持1コア支払った")

    // e2a & e2b: コスト3の相手がブロック→両方発揮（回復＋ライフ+1）
    const s2 = setup("attack")
    putGw(s2, "p1", "BSC32-028", 3) // Lv2
    const soju = putSpirit(s2, "p1", D_SOJU_SP, 1) // BP4000
    const blocker3 = putSpirit(s2, "p2", D_COST3_SP, 1) // コスト3・BP1000
    enterFlash1(s2, soju.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(act(s2, "p2", { type: "block", instanceId: blocker3.instanceId }) === null, "コスト3でブロック")
    assert(!soju.isRested, "028-e2a: コスト3以下ブロックでアタック中の想獣が回復した")
    assert(s2.players.p1.life === 6, "028-e2b: コスト3以上ブロックでライフ+1")
}

// ============================================================
console.log("=== 10. BSC32-037 転校生 ===")
{
    const s = setup("attack")
    const sp1 = putSpirit(s, "p1", VANILLA_GREEN, 1)
    const sp2 = putSpirit(s, "p1", VANILLA_RED, 1)
    const bp1 = effectiveBp(s, "p1", sp1)
    const bp2 = effectiveBp(s, "p1", sp2)
    s.players.p1.deck = [VANILLA_RED, "BSC32-014", VANILLA_GREEN, VANILLA_YELLOW, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s.players.p1.hand = ["BSC32-037"]
    enterFlash1(s, sp1.instanceId)
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "037-e1: 転校生発動")
    assert(s.players.p1.field.grandwalkers.some((n) => n.cardId === "BSC32-014"), "037-e1: ウル創界神を無償配置した")
    assert(effectiveBp(s, "p1", sp1) === bp1 + 5000 && effectiveBp(s, "p1", sp2) === bp2 + 5000, "037-e1: 2体がBP+5000")

    // 外れ（ウル創界神なし）はBP+5000されない
    const s2 = setup("attack")
    const sp3 = putSpirit(s2, "p1", VANILLA_GREEN, 1)
    const bp3 = effectiveBp(s2, "p1", sp3)
    s2.players.p1.deck = Array.from({ length: 20 }, () => VANILLA_RED)
    s2.players.p1.hand = ["BSC32-037"]
    enterFlash1(s2, sp3.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "037-e1: 外れケース")
    assert(s2.players.p1.field.grandwalkers.length === 0 && effectiveBp(s2, "p1", sp3) === bp3, "037-e1: 外れではBP+5000しない")
}

// ============================================================
console.log("=== 11. BSC33-001 ［冬の装い］エマ・ジーン ===")
{
    // e1: 冬の装い召喚で1ドロー（重複しない）
    const s = setup("main")
    putSpirit(s, "p1", "BSC33-001", 1)
    putSpirit(s, "p1", "BSC33-001", 1) // 2体並べる
    s.players.p1.hand = ["BSC33-008"] // 冬の装い
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "冬の装い召喚")
    // BSC33-008のe1はrevealOpen(3)で該当なしなら手札増えない（デッキは赤バニラ）
    assert(s.players.p1.hand.length === 1, "BSC33-001-e1: 2体いても重複せず1ドロー")

    // e2: フラッシュで黄1色創界神コア1→ボイド、対象チーム1体BP+5000
    const s2 = setup("attack")
    const emma = putSpirit(s2, "p1", "BSC33-001", 2) // Lv2 (BP3000)
    const gw = putGw(s2, "p1", D_PRODUCER_LILI, 2)
    enterFlash1(s2, emma.instanceId)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: emma.instanceId, effectId: "BSC33-001-e2" }) === null, "BSC33-001-e2: 起動")
    assert(gw.cores === 1 && effectiveBp(s2, "p1", emma) === 8000, "BSC33-001-e2: コア1支払いBP+5000")
}

// ============================================================
console.log("=== 12. BSC33-003 ［冬の装い］バンリ・ゼル ===")
{
    // e1: シャイニーハーツアタック→1枚オープン→冬の装いなら回復＆破棄
    const s = setup("attack")
    const banri = putSpirit(s, "p1", "BSC33-003", 3) // Lv2
    s.players.p1.deck = ["BSC33-001", ...Array.from({ length: 20 }, () => VANILLA_RED)]
    attackUnblocked(s, banri.instanceId)
    assert(!banri.isRested && s.players.p1.trashCards.includes("BSC33-001"), "BSC33-003-e1: 冬の装いオープンで回復＆破棄")

    // e2: バースト発動後、黄1色創界神にコア+1
    const s2 = setup("attack", "p2")
    putSpirit(s2, "p1", "BSC33-003", 3) // Lv2
    const gw = putGw(s2, "p1", D_PRODUCER_LILI, 0)
    placeBurst(s2, "p1", D_SIMPLE_BURST)
    const p2Atk = putSpirit(s2, "p2", VANILLA_RED, 1)
    attackUnblocked(s2, p2Atk.instanceId, "p2")
    assert(gw.cores === 1, "BSC33-003-e2: バースト発動後に黄1色創界神にコア+1")
}

// ============================================================
console.log("=== 13. BSC33-005 ［冬の装い］センリ・タイガ ===")
{
    // e1: 冬の装いアタック時、そのBP以下の相手をデッキ下
    // e2a/e2b: プロデューサー創界神がある間 BP+5000＆相手スピリット効果耐性
    const s = setup("attack")
    const senri = putSpirit(s, "p1", "BSC33-005", 2) // Lv2 (素BP8000)
    assert(effectiveBp(s, "p1", senri) === 8000, "BSC33-005-e2a: プロデューサー無しは素BP8000")
    putGw(s, "p1", D_PRODUCER_LILI, 0)
    assert(effectiveBp(s, "p1", senri) === 13000, "BSC33-005-e2a: プロデューサー有りでBP+5000")

    putSpirit(s, "p2", D_BP5000_SP, 1)
    attackUnblocked(s, senri.instanceId)
    assert(s.players.p2.field.spirits.length === 0, "BSC33-005-e1: 相手スピリットをデッキ下へ")

    // e2b: 相手スピリット召喚時破壊を受けない
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [D_OPP_DESTROY_SP]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手破壊スピリット召喚")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === senri.instanceId), "BSC33-005-e2b: 相手スピリット効果を受けない")
}

// ============================================================
console.log("=== 14. BSC33-006 ［冬の装い］グリーフィア・ダルク ===")
{
    // e1: 召喚時、トラッシュのソウルコア以外のコア2個を黄1色創界神1つへ
    const s = setup("main")
    enableSoulCore(s)
    const gw = putGw(s, "p1", D_PRODUCER_LILI, 0)
    s.players.p1.trashCores = 3 // 通常コア2個＋ソウルコア1個
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = ["BSC33-006"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "グリーフィア召喚")
    assert(gw.cores === 2 && s.players.p1.soulCore?.zone === "trash", "BSC33-006-e1: ソウルコア以外2個を創界神へ")

    // e2a/e2b: Lv2・冬の装いアタック時1ドロー＋黄1色創界神ありでターン1回回復
    const s2 = setup("attack")
    const gri = putSpirit(s2, "p1", "BSC33-006", 2) // Lv2
    putGw(s2, "p1", D_PRODUCER_LILI, 0)
    attackUnblocked(s2, gri.instanceId)
    assert(s2.players.p1.hand.length === 1 && !gri.isRested, "BSC33-006-e2a/e2b: 1ドロー＆回復")
    attackUnblocked(s2, gri.instanceId)
    assert(s2.players.p1.hand.length === 2 && gri.isRested, "BSC33-006-e2a/e2b: 2回目はドローするが回復はターン1回")
}

// ============================================================
console.log("=== 15. BSC33-008 ［冬の装い］フォンニーナ ===")
{
    // e1: 召喚時3枚オープン→プロデューサーリリかアブソリューツ1枚手札・残りデッキ上
    const s = setup("main")
    s.players.p1.deck = [VANILLA_RED, D_ABS_SP, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s.players.p1.hand = ["BSC33-008"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "フォンニーナ召喚")
    assert(s.players.p1.hand.includes(D_ABS_SP), "BSC33-008-e1: アブソリューツを手札へ")
    assert(s.players.p1.deck[0] === VANILLA_RED || s.players.p1.deck[0] === VANILLA_GREEN, "BSC33-008-e1: 残りはデッキ上")

    // e2: Lv2アタック時、黄1色創界神のコア2個（複数から分割も可）→ボイドで回復
    const s2 = setup("attack")
    const fon = putSpirit(s2, "p1", "BSC33-008", 3) // Lv2
    const gw1 = putGw(s2, "p1", D_PRODUCER_LILI, 1)
    const gw2 = putGw(s2, "p1", D_YELLOW_GW_2, 1)
    attackUnblocked(s2, fon.instanceId)
    assert(gw1.cores === 0 && gw2.cores === 0 && !fon.isRested, "BSC33-008-e2: 2つの創界神から合計2コア払って回復")
}

// ============================================================
console.log("=== 15. BSC33-015 ［学園の四魔女～冬の装い～］マグノリリア・マイザー ===")
{
    // e1: バースト（ライフ減少後）相手スピリットからコア2個リザーブへ→無償召喚
    const s = setup("attack", "p2")
    placeBurst(s, "p1", "BSC33-015")
    const p2Atk = putSpirit(s, "p2", VANILLA_RED, 3)
    attackUnblocked(s, p2Atk.instanceId, "p2")
    assert(p2Atk.cores === 1, "BSC33-015-e1: 相手スピリットからコア2個リザーブへ")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "BSC33-015"), "BSC33-015-e1: 無償召喚した")

    // e2: Lv2アタック時1ドロー＋黄1色創界神ありで手札の四魔女を召喚できる
    const s2 = setup("attack")
    const mag = putSpirit(s2, "p1", "BSC33-015", 2) // Lv2
    putGw(s2, "p1", D_PRODUCER_LILI, 0)
    s2.players.p1.hand = [D_SHIMAJO_SP]
    attackUnblocked(s2, mag.instanceId)
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === D_SHIMAJO_SP), "BSC33-015-e2: 手札の四魔女を召喚した")
    assert(s2.players.p1.hand.length === 1, "BSC33-015-e2: 1ドロー済み")

    // 任意辞退（interactiveTargets = true）
    const s3 = setup("attack")
    s3.interactiveTargets = true
    const mag3 = putSpirit(s3, "p1", "BSC33-015", 2)
    putGw(s3, "p1", D_PRODUCER_LILI, 0)
    s3.players.p1.hand = [D_SHIMAJO_SP]
    act(s3, "p1", { type: "attack", instanceId: mag3.instanceId })
    assert(s3.pendingChoice !== null, "BSC33-015-e2: 四魔女召喚の選択待ち")
    act(s3, "p1", { type: "resolveChoice", option: "skip" })
    assert(!s3.players.p1.field.spirits.some((i) => i.cardId === D_SHIMAJO_SP), "BSC33-015-e2: 辞退で召喚しない")
}

// ============================================================
console.log("=== 18. BSC33-016 ［冬の装い］ムドゥーニャ ===")
{
    // e1: 召喚時3枚オープン→プロデューサーリリかトワイライトゴシック1枚手札・残りデッキ上
    const s = setup("main")
    s.players.p1.deck = [VANILLA_RED, D_TG_SP, VANILLA_GREEN, ...Array.from({ length: 20 }, () => VANILLA_RED)]
    s.players.p1.hand = ["BSC33-016"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ムドゥーニャ召喚")
    assert(s.players.p1.hand.includes(D_TG_SP), "BSC33-016-e1: トワイライトゴシックを手札へ")

    // e2: Lv2相手による破壊時、黄1色創界神コア1→ボイドで相手スピリットコア1→ボイド
    const s2 = setup("main", "p2")
    putSpirit(s2, "p1", "BSC33-016", 3) // Lv2
    const gw = putGw(s2, "p1", D_PRODUCER_LILI, 2)
    const foe = putSpirit(s2, "p2", VANILLA_RED, 3)
    s2.players.p2.hand = [D_OPP_DESTROY_SP]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手による破壊")
    assert(gw.cores === 1, "BSC33-016-e2: 創界神のコア1個をボイドへ")
    // 体数の指定が無いので、相手のどのスピリットからでもよい（自動では、コア1個の召喚されたスピリットが消滅する）
    assert(foe.cores === 2 || s2.players.p2.trashCards.includes(D_OPP_DESTROY_SP), "BSC33-016-e2: 相手スピリットのコア1個をボイドへ")
}

summary()
