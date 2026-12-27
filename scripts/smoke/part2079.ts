// smoke パート2079（CB05 u01 22枚：data/cards/CB05-u01.json）
// 設計参照: docs/design/CB05_PLAN.md / docs/design/CB05_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { canBlock } from "../../shared/block"
import { effectiveBp } from "../../shared/rules/bp"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"

// テスト用ダミーカード
const D_ARMOR = "ZTEST2079-ARMOR"
const D_YELLOW_SEI = "ZTEST2079-YELLOW-SEI"
const D_BLUE_SEI = "ZTEST2079-BLUE-SEI"
const D_WHITE_SEI = "ZTEST2079-WHITE-SEI"
const D_ARUKENIMON = "ZTEST2079-ARUKENIMON"
const D_DOUKE = "ZTEST2079-DOUKE"
const D_JUUMA = "ZTEST2079-JUUMA"
const D_KORYU = "ZTEST2079-KORYU"
const D_VANILLA = "ZTEST2079-VANILLA"
const D_OPP_BP4000 = "ZTEST2079-OPP-BP4000"
const D_OPP_BP5000 = "ZTEST2079-OPP-BP5000"
const D_OPP_BP12000 = "ZTEST2079-OPP-BP12000"
const D_OPP_BP15000 = "ZTEST2079-OPP-BP15000"
const D_OPP_KYUKYOKU = "ZTEST2079-OPP-KYUKYOKU"
const D_OPP_ULT = "ZTEST2079-OPP-ULT"
const D_OPP_ONDESTROY_DRAW = "ZTEST2079-OPP-ONDESTROY-DRAW"
const D_OPP_DESTROY_SP = "ZTEST2079-OPP-DESTROY-SP"
const D_OPP_DESTROY_ALL_MAGIC = "ZTEST2079-OPP-DESTROY-ALL-MAGIC"

function mkSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function registerDummyCards(): void {
    const dummies: CardData[] = [
        mkSpirit(D_ARMOR, "テストアーマー体", ["red"], 5, ["アーマー体"], 5000),
        mkSpirit(D_YELLOW_SEI, "テスト黄成熟期", ["yellow"], 5, ["成熟期"], 4000),
        mkSpirit(D_BLUE_SEI, "テスト青成熟期", ["blue"], 5, ["成熟期"], 4000),
        mkSpirit(D_WHITE_SEI, "テスト白成熟期", ["white"], 4, ["成熟期"], 4000),
        mkSpirit(D_ARUKENIMON, "アルケニモン", ["green", "purple"], 5, ["完全体", "怪虫"], 5000),
        mkSpirit(D_DOUKE, "テスト道化", ["purple"], 3, ["道化"], 3000),
        mkSpirit(D_JUUMA, "テスト樹魔", ["green"], 3, ["樹魔"], 3000),
        mkSpirit(D_KORYU, "テスト甲竜", ["white"], 3, ["甲竜"], 3000),
        mkSpirit(D_VANILLA, "テストバニラ", ["red"], 2, ["地竜"], 2000),
        mkSpirit(D_OPP_BP4000, "相手BP4000", ["red"], 3, ["地竜"], 4000),
        mkSpirit(D_OPP_BP5000, "相手BP5000", ["red"], 4, ["地竜"], 5000),
        mkSpirit(D_OPP_BP12000, "相手BP12000", ["red"], 6, ["地竜"], 12000),
        mkSpirit(D_OPP_BP15000, "相手BP15000", ["red"], 8, ["地竜"], 15000),
        mkSpirit(D_OPP_KYUKYOKU, "相手究極体", ["red"], 7, ["究極体"], 10000),
        {
            cardId: D_OPP_ULT,
            name: "相手アルティメット",
            type: "ultimate",
            colors: ["red"],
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
        },
        mkSpirit(D_OPP_ONDESTROY_DRAW, "相手破壊時ドロー", ["purple"], 3, ["呪鬼"], 3000, [
            {
                id: "ZTEST2079-OPP-ONDESTROY-DRAW-e1",
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ]),
        mkSpirit(D_OPP_DESTROY_SP, "相手破壊スピリット", ["red"], 3, ["地竜"], 3000, [
            {
                id: "ZTEST2079-OPP-DESTROY-SP-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1, filter: { maxBp: 20000 } },
            },
        ]),
        {
            cardId: D_OPP_DESTROY_ALL_MAGIC,
            name: "相手全破壊マジック",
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
            effect: "",
            effects: [
                {
                    id: "ZTEST2079-OPP-DESTROY-ALL-MAGIC-e1",
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1, all: true, filter: { maxBp: 4000 } },
                },
            ],
        },
    ]
    for (const c of dummies) CARD_DB.set(c.cardId, c)
}

function setup(
    opts: {
        phase?: "main" | "attack"
        turn?: PlayerId
        p1Reserve?: number
        p2Reserve?: number
        interactive?: boolean
        soulCore?: boolean
    } = {},
): GameState {
    const s = createGame("r1", { p1: "p1", p2: "p2" }, { p1: "red", p2: "red" })
    s.turnPlayer = opts.turn ?? "p1"
    s.phase = opts.phase ?? "main"
    s.turn = 3
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array(20).fill(D_VANILLA)
    s.players.p2.deck = Array(20).fill(D_VANILLA)
    s.players.p1.reserve = opts.p1Reserve ?? 15
    s.players.p2.reserve = opts.p2Reserve ?? 15
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    if (opts.soulCore) enableSoulCore(s)
    if (opts.interactive) s.interactiveTargets = true
    return s
}

function addSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function addUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action ${action.type} failed: ${err ?? ""}`)
}

registerDummyCards()

console.log("=== パート2079：CB05 u01 22枚 ===")

// ---------------------------------------------------------------------------
// 1. CB05-001 ホークモン
// ---------------------------------------------------------------------------
{
    // e1: オープンあり（成熟期・アーマー体1枚ずつ回収＋残り破棄）＋その後2コスト支払って黄成熟期召喚
    const s = setup({ interactive: true, p1Reserve: 15 })
    s.players.p1.hand = ["CB05-001", D_YELLOW_SEI]
    s.players.p1.deck = ["CB05-003", D_ARMOR, D_VANILLA, D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice?.kind === "option", "CB05-001-e1: オープンするか選択が出る")
    act(s, "p1", { type: "resolveChoice", option: "デッキを上から3枚オープンする" })
    assert(s.players.p1.hand.includes("CB05-003"), "CB05-001-e1: 成熟期が手札に加わる")
    assert(s.players.p1.hand.includes(D_ARMOR), "CB05-001-e1: アーマー体が手札に加わる")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-001-e1: 残ったカードが破棄される")
    assert(s.pendingChoice?.kind === "card", "CB05-001-e1: 黄成熟期の召喚選択が出る")
    const yIdx = s.players.p1.hand.indexOf(D_YELLOW_SEI)
    const beforeRes = s.players.p1.reserve
    act(s, "p1", { type: "resolveChoice", cardIndex: yIdx })
    if (s.pendingChoice?.kind === "option") {
        const payOpt = s.pendingChoice.options?.[0]
        act(s, "p1", { type: "resolveChoice", ...(payOpt !== undefined ? { option: payOpt } : {}), paySources: [] })
    }
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D_YELLOW_SEI), "CB05-001-e1: 黄成熟期が2コスト支払って召喚される")
    assert(s.players.p1.reserve === beforeRes - 3, "CB05-001-e1: 固定2コスト＋維持1コア＝3コア消費")

    // e1: オープンしない場合でも「その後」の召喚は選べる（Q13153 / 前後規則）
    const s2 = setup({ interactive: true })
    s2.players.p1.hand = ["CB05-001", D_YELLOW_SEI]
    s2.players.p1.deck = ["CB05-003", D_ARMOR, D_VANILLA]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    act(s2, "p1", { type: "resolveChoice", option: "オープンしない" })
    assert(s2.players.p1.deck.length === 3, "CB05-001-e1: オープンしないとデッキは減らない")
    assert(s2.pendingChoice?.kind === "card", "CB05-001-e1: オープンしなくてもその後の召喚は選べる")
    act(s2, "p1", { type: "resolveChoice" }) // 見送り
    assert(!s2.players.p1.field.spirits.some((i) => i.cardId === D_YELLOW_SEI), "CB05-001-e1: 召喚を断ると手札に残る")

    // e2: Lv2【進化：赤】
    const s3 = setup()
    addSpirit(s3, "p1", "CB05-001", 3) // Lv2
    s3.players.p1.hand = ["CB05-003"]
    act(s3, "p1", { type: "nextPhase" }) // main -> attack
    assert(s3.players.p1.field.spirits.some((i) => i.cardId === "CB05-003"), "CB05-001-e2: Lv2【進化：赤】で赤成熟期を無償召喚")
    assert(s3.players.p1.hand.includes("CB05-001"), "CB05-001-e2: 自身は手札に戻る")
}

// ---------------------------------------------------------------------------
// 2. CB05-002 ベアモン
// ---------------------------------------------------------------------------
{
    // e1: アタック時1ドロー（Lv1）
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-002", 1)
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.hand.length === 1, "CB05-002-e1: アタック時に1枚ドロー")

    // e2: Lv2【進化：赤/紫】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-002", 3)
    s2.players.p1.hand = ["CB05-012"] // 紫・成熟期
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-012"), "CB05-002-e2: Lv2【進化：赤/紫】で紫成熟期を無償召喚")
}

// ---------------------------------------------------------------------------
// 3. CB05-003 アクィラモン
// ---------------------------------------------------------------------------
{
    // e1a: 召喚時BP4000以下破壊（BP5000は対象外）
    const s = setup()
    addSpirit(s, "p2", D_OPP_BP4000, 1)
    addSpirit(s, "p2", D_OPP_BP5000, 1)
    s.players.p1.hand = ["CB05-003"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP4000), "CB05-003-e1a: 召喚時にBP4000以下を破壊")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP5000), "CB05-003-e1a: BP5000は破壊されない")

    // e1b & e2: Lv2アタック時（BP4000以下破壊＋【超進化：赤】で赤完全体召喚）
    const s2 = setup({ phase: "attack" })
    const sp = addSpirit(s2, "p1", "CB05-003", 3)
    addSpirit(s2, "p2", D_OPP_BP4000, 1)
    s2.players.p1.hand = ["CB05-008"] // 赤・完全体
    act(s2, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(!s2.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP4000), "CB05-003-e1b: アタック時にBP4000以下破壊")
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-008"), "CB05-003-e2: Lv2【超進化：赤】で赤完全体を召喚")
}

// ---------------------------------------------------------------------------
// 4. CB05-004 ティラノモン
// ---------------------------------------------------------------------------
{
    // e1: Lv1【超進化：赤】
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-004", 1)
    s.players.p1.hand = ["CB05-008"]
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-008"), "CB05-004-e1: Lv1【超進化：赤】で赤完全体を召喚")

    // e2: Lv2疲労状態は相手のスピリット効果を受けない（回復状態なら受ける）
    const s2 = setup({ turn: "p2" })
    addSpirit(s2, "p1", "CB05-004", 3, true) // Lv2 疲労
    s2.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s2, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-004"), "CB05-004-e2: Lv2疲労状態は相手スピリット効果で破壊されない")

    const s3 = setup({ turn: "p2" })
    addSpirit(s3, "p1", "CB05-004", 3, false) // Lv2 回復
    s3.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s3, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s3.players.p1.field.spirits.some((i) => i.cardId === "CB05-004"), "CB05-004-e2: 回復状態は相手スピリット効果で破壊される")
}

// ---------------------------------------------------------------------------
// 5. CB05-007 サーベルレオモン
// ---------------------------------------------------------------------------
{
    // e1: 《煌臨：赤＆コスト5以上》
    const s = setup({ phase: "attack", soulCore: true })
    const base = addSpirit(s, "p1", "CB05-004", 2) // 赤・コスト5
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    s.players.p1.hand = ["CB05-007"]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-007"), "CB05-007-e1: 赤コスト5に煌臨できる")
    assert(s.players.p1.soulCore?.zone === "trash", "CB05-007-e1: ソウルコアがトラッシュへ")

    // e2: BP比べで相手スピリットだけ破壊したら2ドロー
    const s2 = setup({ phase: "attack" })
    const sp = addSpirit(s2, "p1", "CB05-007", 1) // BP8000
    const blk = addSpirit(s2, "p2", D_OPP_BP4000, 1) // BP4000
    act(s2, "p1", { type: "attack", instanceId: sp.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "block", instanceId: blk.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(s2.players.p1.hand.length === 2, "CB05-007-e2: BP比べで相手のみ破壊し2枚ドロー")

    // e3: Lv2相手による破壊時、BP以下の相手スピリット全破壊＋破壊時効果不発
    const s3 = setup({ turn: "p2" })
    addSpirit(s3, "p1", "CB05-007", 3) // Lv2 BP12000
    addSpirit(s3, "p2", D_OPP_ONDESTROY_DRAW, 1) // BP3000 破壊時1ドロー
    addSpirit(s3, "p2", D_OPP_BP12000, 1) // BP12000
    addSpirit(s3, "p2", D_OPP_BP15000, 1) // BP15000（残る）
    s3.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s3, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s3.players.p2.field.spirits.some((i) => i.cardId === D_OPP_ONDESTROY_DRAW), "CB05-007-e3: BP以下の相手スピリットを破壊")
    assert(!s3.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP12000), "CB05-007-e3: 同BP(12000)も破壊")
    assert(s3.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP15000), "CB05-007-e3: BP15000は残る")
    assert(s3.players.p2.hand.length === 0, "CB05-007-e3: 破壊したスピリットの破壊時効果は発揮されない")
}

// ---------------------------------------------------------------------------
// 6. CB05-008 トリケラモン
// ---------------------------------------------------------------------------
{
    // e1: 自分の【進化】発揮時に相手BP12000以下1体破壊
    const s = setup()
    addSpirit(s, "p1", "CB05-008", 1)
    addSpirit(s, "p1", "CB05-002", 3) // Lv2 進化
    addSpirit(s, "p2", D_OPP_BP12000, 1)
    s.players.p1.hand = ["CB05-003"]
    act(s, "p1", { type: "nextPhase" }) // main -> attack（進化発揮）
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP12000), "CB05-008-e1: 【進化】発揮時にBP12000以下を破壊")

    // e1 Q13162: CB05-008自身が【超進化】で召喚されたときは発揮しない
    const s2 = setup({ phase: "attack" })
    const t = addSpirit(s2, "p1", "CB05-004", 1)
    addSpirit(s2, "p2", D_OPP_BP12000, 1)
    s2.players.p1.hand = ["CB05-008"]
    act(s2, "p1", { type: "attack", instanceId: t.instanceId })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-008"), "CB05-008-e1(Q13162): 超進化でトリケラモン召喚")
    assert(s2.players.p2.field.spirits.some((i) => i.cardId === D_OPP_BP12000), "CB05-008-e1(Q13162): 自身が超進化で出たときは破壊が発揮しない")

    // e2: Lv2指定アタック
    const s3 = setup({ phase: "attack" })
    const sp = addSpirit(s3, "p1", "CB05-008", 3) // Lv2
    const opp = addSpirit(s3, "p2", D_OPP_BP4000, 1)
    act(s3, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: opp.instanceId })
    assert(s3.battle?.directed === true && (s3.battle.directedTargetInstanceId === opp.instanceId || s3.battle.blockerInstanceId === opp.instanceId), "CB05-008-e2: Lv2で相手のスピリットを指定してアタックできる")

    // e3: Lv3疲労状態は相手のスピリット効果を受けない
    const s4 = setup({ turn: "p2" })
    addSpirit(s4, "p1", "CB05-008", 4, true) // Lv3 疲労
    s4.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s4, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p1.field.spirits.some((i) => i.cardId === "CB05-008"), "CB05-008-e3: Lv3疲労状態は相手スピリット効果を受けない")
}

// ---------------------------------------------------------------------------
// 7. CB05-010 ガジモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時2枚オープン（道化/夜族回収・残り破棄）
    const s = setup()
    s.players.p1.hand = ["CB05-010"]
    s.players.p1.deck = [D_DOUKE, D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_DOUKE), "CB05-010-e1: 系統「道化」を手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-010-e1: 残りは破棄")

    // e2: Lv2【進化：紫】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-010", 3)
    s2.players.p1.hand = ["CB05-012"]
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-012"), "CB05-010-e2: Lv2【進化：紫】で紫成熟期を召喚")
}

// ---------------------------------------------------------------------------
// 8. CB05-011 バクモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時2枚オープン（完全体/究極体回収・残り破棄）
    const s = setup()
    s.players.p1.hand = ["CB05-011"]
    s.players.p1.deck = ["CB05-016", D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes("CB05-016"), "CB05-011-e1: 系統「究極体」を手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-011-e1: 残りは破棄")

    // e2: Lv2【進化：赤/紫】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-011", 3)
    s2.players.p1.hand = ["CB05-003"]
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-003"), "CB05-011-e2: Lv2【進化：赤/紫】で赤成熟期を召喚")
}

// ---------------------------------------------------------------------------
// 9. CB05-012 バケモン
// ---------------------------------------------------------------------------
{
    // e1: Lv1【超進化：紫】
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-012", 1)
    s.players.p1.hand = ["CB05-014"]
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-014"), "CB05-012-e1: Lv1【超進化：紫】で紫完全体を召喚")

    // e2: Lv2相手による破壊時、相手スピリットのコア3個をリザーブへ
    const s2 = setup({ turn: "p2" })
    addSpirit(s2, "p1", "CB05-012", 2) // Lv2
    addSpirit(s2, "p2", D_OPP_BP5000, 2)
    addSpirit(s2, "p2", D_OPP_BP12000, 2)
    const resBefore = s2.players.p2.reserve
    s2.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s2, "p2", { type: "summon", handIndex: 0, cores: 1 })
    // 召喚で4コア消費(-4)した後、バケモン破壊時で相手スピリットから3コアがリザーブへ(+3)
    assert(s2.players.p2.reserve === resBefore - 4 + 3, "CB05-012-e2: Lv2破壊時に相手スピリットのコア3個をリザーブへ")
}

// ---------------------------------------------------------------------------
// 10. CB05-013 イビルモン
// ---------------------------------------------------------------------------
{
    // e1: Lv1アタック時、トラッシュの紫の完全体/究極体を回収
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-013", 1)
    s.players.p1.trashCards = ["CB05-016", "CB05-008"] // 紫究極体＋赤完全体
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.hand.includes("CB05-016"), "CB05-013-e1: トラッシュの紫究極体を回収")
    assert(s.players.p1.trashCards.includes("CB05-008"), "CB05-013-e1: 赤完全体は対象外")

    // e2: Lv2【超進化：紫】
    const s2 = setup({ phase: "attack" })
    const sp2 = addSpirit(s2, "p1", "CB05-013", 3)
    s2.players.p1.hand = ["CB05-014"]
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-014"), "CB05-013-e2: Lv2【超進化：紫】で紫完全体を召喚")
}

// ---------------------------------------------------------------------------
// 11. CB05-014 スカルサタモン
// ---------------------------------------------------------------------------
{
    // e1: バースト（相手による自スピリット破壊後）→相手究極体1体のコア5個リザーブ＋無償召喚
    const s = setup({ turn: "p2" })
    addSpirit(s, "p1", D_VANILLA, 1)
    s.players.p1.burst = "CB05-014"
    s.players.p1.burstSet = true
    addSpirit(s, "p2", D_OPP_KYUKYOKU, 5)
    s.players.p2.hand = [D_OPP_DESTROY_SP]
    act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-014"), "CB05-014-e1: バースト発動後に無償召喚")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === D_OPP_KYUKYOKU), "CB05-014-e1: 相手究極体のコア5個をリザーブへ置き消滅")

    // e2: Lv2アタック時、相手スピリット1体のコア2個をリザーブへ
    const s2 = setup({ phase: "attack" })
    const sp = addSpirit(s2, "p1", "CB05-014", 2) // Lv2
    const opp = addSpirit(s2, "p2", D_OPP_BP5000, 3)
    act(s2, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(opp.cores === 1, "CB05-014-e2: Lv2アタック時に相手スピリット1体のコア2個をリザーブへ")
}

// ---------------------------------------------------------------------------
// 12. CB05-015 マミーモン
// ---------------------------------------------------------------------------
{
    // e1: アタック時コア2個リザーブ＋コア1個以下の相手スピリットすべてブロック不可
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-015", 1)
    const opp1 = addSpirit(s, "p2", D_OPP_BP4000, 3) // 2個抜かれて1個に
    const opp2 = addSpirit(s, "p2", D_OPP_BP5000, 4) // 2個以上残る
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    const alive = s.players.p2.field.spirits
    const oneCore = alive.find((i) => i.cores <= 1)
    const twoCore = alive.find((i) => i.cores >= 2)
    assert(oneCore !== undefined && canBlock(s, "p2", oneCore, "p1", sp) !== null, "CB05-015-e1: コア1個以下の相手スピリットはブロックできない")
    assert(twoCore !== undefined && canBlock(s, "p2", twoCore, "p1", sp) === null, "CB05-015-e1: コア2個以上の相手スピリットはブロックできる")

    // e2a & e2b: Lv2 アルケニモンがいる間BP+5000・紫シンボル+1
    const s2 = setup()
    const m = addSpirit(s2, "p1", "CB05-015", 3) // Lv2 基本BP7000
    assert(effectiveBp(s2, "p1", m) === 7000, "CB05-015-e2a: アルケニモン不在時はBP7000")
    assert(combinedSpiritSymbolColors(s2, "p1", m).length === 1, "CB05-015-e2b: アルケニモン不在時はシンボル1")
    s2.players.p1.hand = [D_ARUKENIMON]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(effectiveBp(s2, "p1", m) === 12000, "CB05-015-e2a: アルケニモン存在時はBP+5000で12000")
    assert(combinedSpiritSymbolColors(s2, "p1", m).length === 2, "CB05-015-e2b: アルケニモン存在時は紫シンボル+1で2")
}

// ---------------------------------------------------------------------------
// 13. CB05-016 デーモン
// ---------------------------------------------------------------------------
{
    // e1 & e2b: 《煌臨：紫＆コスト4以上》＋煌臨時相手スピリットすべてのコア1個ずつリザーブ
    const s = setup({ phase: "attack", soulCore: true })
    const base = addSpirit(s, "p1", "CB05-012", 2) // 紫コスト4
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    addSpirit(s, "p2", D_OPP_BP4000, 2)
    addSpirit(s, "p2", D_OPP_BP5000, 2)
    s.players.p1.hand = ["CB05-016"]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-016"), "CB05-016-e1: 紫コスト4に煌臨できる")
    assert(s.players.p2.field.spirits.every((i) => i.cores === 1), "CB05-016-e2b: 煌臨時に相手スピリットすべてのコア1個ずつリザーブ")

    // e2a: 召喚時にも相手スピリットすべてのコア1個ずつリザーブ
    const s2 = setup()
    addSpirit(s2, "p2", D_OPP_BP4000, 2)
    addSpirit(s2, "p2", D_OPP_BP5000, 2)
    s2.players.p1.hand = ["CB05-016"]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.spirits.every((i) => i.cores === 1), "CB05-016-e2a: 召喚時に相手スピリットすべてのコア1個ずつリザーブ")

    // e3: Lv2アタック時、トラッシュの紫の成熟期/完全体を無償召喚
    const s3 = setup({ phase: "attack" })
    const d = addSpirit(s3, "p1", "CB05-016", 3) // Lv2
    s3.players.p1.trashCards = ["CB05-012"]
    act(s3, "p1", { type: "attack", instanceId: d.instanceId })
    assert(s3.players.p1.field.spirits.some((i) => i.cardId === "CB05-012"), "CB05-016-e3: Lv2アタック時にトラッシュの紫成熟期を無償召喚")
}

// ---------------------------------------------------------------------------
// 14. CB05-017 ベリアルヴァンデモン
// ---------------------------------------------------------------------------
{
    // e1 & e2b & e3: 《煌臨：紫＆コスト6以上》＋煌臨時6コア除去(3個以上で2ドロー)＋【煌臨中】Lv2アタックでライフ→トラッシュ
    const s = setup({ phase: "attack", soulCore: true })
    const base = addSpirit(s, "p1", "CB05-015", 3) // 紫コスト6・Lv2維持3コア
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    addUlt(s, "p2", D_OPP_ULT, 4) // アルティメット4コア（3個以上移動→2ドロー）
    s.players.p1.hand = ["CB05-017"]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-017"), "CB05-017-e1: 紫コスト6に煌臨できる")
    assert(!s.players.p2.field.ultimates.some((i) => i.cardId === D_OPP_ULT), "CB05-017-e2b: 相手アルティメットのコア除去で消滅")
    assert(s.players.p1.hand.length === 2, "CB05-017-e2b: 3個以上移動したので2枚ドロー")

    // バトル終了後、ベリアルヴァンデモン（煌臨中Lv2）でアタック→相手のライフ減少はトラッシュへ
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    const oppTrashBefore = s.players.p2.trashCores
    const oppLifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: base.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === oppLifeBefore - 2, "CB05-017-e3: ダブルシンボルでライフ2減少")
    assert(s.players.p2.trashCores === oppTrashBefore + 2, "CB05-017-e3: 【煌臨中】Lv2アタックによるライフコアはトラッシュへ")

    // e2a Q13174: 召喚時、移動コアが2個以下ならドローしない
    const s2 = setup({ p1Reserve: 15 })
    addSpirit(s2, "p2", D_OPP_BP4000, 2)
    s2.players.p1.hand = ["CB05-017"]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.hand.length === 0, "CB05-017-e2a(Q13174): 移動コア2個以下ならドローしない")
}

// ---------------------------------------------------------------------------
// 15. CB05-018 デスメラモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時BP8000以下破壊＋破壊したら1ドロー
    const s = setup()
    addSpirit(s, "p2", D_OPP_BP5000, 1)
    s.players.p1.hand = ["CB05-018"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0, "CB05-018-e1: 召喚時にBP8000以下を破壊")
    assert(s.players.p1.hand.length === 1, "CB05-018-e1: 破壊したので1枚ドロー")

    // e1 負側: 対象がいなければドローしない
    const s2 = setup()
    addSpirit(s2, "p2", D_OPP_BP12000, 1)
    s2.players.p1.hand = ["CB05-018"]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.hand.length === 0, "CB05-018-e1: 破壊できなければドローしない")

    // e2: Lv2相手による破壊時、相手の手札1枚ランダム破棄
    const s3 = setup({ turn: "p2" })
    addSpirit(s3, "p1", "CB05-018", 3) // Lv2
    s3.players.p2.hand = [D_OPP_DESTROY_SP, D_VANILLA]
    act(s3, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.hand.length === 0, "CB05-018-e2: Lv2破壊時に相手の手札1枚を破棄")
    assert(s3.players.p2.trashCards.includes(D_VANILLA), "CB05-018-e2: 破棄された手札がトラッシュへ")
}

// ---------------------------------------------------------------------------
// 16. CB05-019 フローラモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時3枚オープン（樹魔回収・残り破棄）
    const s = setup()
    s.players.p1.hand = ["CB05-019"]
    s.players.p1.deck = [D_JUUMA, D_VANILLA, D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_JUUMA), "CB05-019-e1: 系統「樹魔」を手札に加える")
    assert(s.players.p1.trashCards.length === 2, "CB05-019-e1: 残り2枚が破棄される")

    // e2: Lv2【進化：緑】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-019", 3)
    s2.players.p1.hand = ["CB05-021"]
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-021"), "CB05-019-e2: Lv2【進化：緑】で緑成熟期を召喚")
}

// ---------------------------------------------------------------------------
// 17. CB05-020 ワームモン
// ---------------------------------------------------------------------------
{
    // e1: 2枚オープン（完全体/究極体回収・残り破棄）＋その後2コスト支払って青成熟期召喚
    const s = setup({ interactive: true })
    s.players.p1.hand = ["CB05-020", D_BLUE_SEI]
    s.players.p1.deck = ["CB05-022", D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    act(s, "p1", { type: "resolveChoice", option: "デッキを上から2枚オープンする" })
    assert(s.players.p1.hand.includes("CB05-022"), "CB05-020-e1: 系統「完全体」を手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-020-e1: 残りは破棄")
    const bIdx = s.players.p1.hand.indexOf(D_BLUE_SEI)
    act(s, "p1", { type: "resolveChoice", cardIndex: bIdx })
    if (s.pendingChoice?.kind === "option") {
        const payOpt = s.pendingChoice.options?.[0]
        act(s, "p1", { type: "resolveChoice", ...(payOpt !== undefined ? { option: payOpt } : {}), paySources: [] })
    }
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D_BLUE_SEI), "CB05-020-e1: 青成熟期を2コスト支払って召喚")

    // e2: Lv2【進化：緑】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-020", 3)
    s2.players.p1.hand = ["CB05-021"]
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-021"), "CB05-020-e2: Lv2【進化：緑】で緑成熟期を召喚")
}

// ---------------------------------------------------------------------------
// 18. CB05-021 クワガーモン
// ---------------------------------------------------------------------------
{
    // e1: フラッシュ【神速】
    const s = setup({ phase: "attack" })
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    s.players.p1.hand = ["CB05-021"]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "soku" } })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-021"), "CB05-021-e1: フラッシュで【神速】召喚できる")

    // e2: Lv2【超進化：緑】
    const s2 = setup({ phase: "attack" })
    const sp = addSpirit(s2, "p1", "CB05-021", 3)
    s2.players.p1.hand = ["CB05-022"]
    act(s2, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === "CB05-022"), "CB05-021-e2: Lv2【超進化：緑】で緑完全体を召喚")
}

// ---------------------------------------------------------------------------
// 19. CB05-022 ピッコロモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時に相手スピリット1体疲労＋ボイドからコア1個を自トラッシュへ
    const s = setup()
    const opp = addSpirit(s, "p2", D_OPP_BP4000, 1)
    s.players.p1.hand = ["CB05-022"]
    const trashBefore = s.players.p1.trashCores
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(opp.isRested, "CB05-022-e1: 召喚時に相手スピリット1体を疲労")
    assert(s.players.p1.trashCores === trashBefore + 4 + 1, "CB05-022-e1: ボイドからコア1個が自トラッシュへ増える")

    // e1 Q13182: 相手スピリットがいなくてもコアは増える
    const s2 = setup()
    s2.players.p1.hand = ["CB05-022"]
    const trashBefore2 = s2.players.p1.trashCores
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.trashCores === trashBefore2 + 4 + 1, "CB05-022-e1(Q13182): 疲労対象不在でもコア1個が自トラッシュへ増える")

    // e2: Lv2、自身以外の自スピリット2体が同時に相手によって破壊→2体とも手札へ＋自身はデッキ下へ
    const s3 = setup({ phase: "attack", turn: "p2" })
    addSpirit(s3, "p1", "CB05-022", 3) // Lv2
    addSpirit(s3, "p1", D_VANILLA, 1)
    addSpirit(s3, "p1", D_JUUMA, 1)
    const atk = addSpirit(s3, "p2", D_OPP_BP4000, 1)
    s3.players.p2.hand = [D_OPP_DESTROY_ALL_MAGIC]
    act(s3, "p2", { type: "attack", instanceId: atk.instanceId })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.players.p1.hand.includes(D_VANILLA) && s3.players.p1.hand.includes(D_JUUMA), "CB05-022-e2: 自身以外の破壊された自スピリット2体が手札に戻る")
    assert(s3.players.p1.deck[s3.players.p1.deck.length - 1] === "CB05-022", "CB05-022-e2: 自身はデッキの下に戻る")
}

// ---------------------------------------------------------------------------
// 20. CB05-023 ドクグモン
// ---------------------------------------------------------------------------
{
    // e1 & e2: Lv2アタック時（相手スピリット1体疲労＋【超進化：紫/緑】で紫完全体召喚）
    const s = setup({ phase: "attack" })
    const sp = addSpirit(s, "p1", "CB05-023", 3)
    const opp = addSpirit(s, "p2", D_OPP_BP4000, 1)
    s.players.p1.hand = ["CB05-014"] // 紫・完全体
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(opp.isRested, "CB05-023-e1: アタック時に相手スピリット1体を疲労")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB05-014"), "CB05-023-e2: Lv2【超進化：紫/緑】で紫完全体を召喚")
}

// ---------------------------------------------------------------------------
// 21. CB05-024 スティングモン
// ---------------------------------------------------------------------------
{
    // e1a: 召喚時ボイドからコア1個を自身へ
    const s = setup()
    s.players.p1.hand = ["CB05-024"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const st = s.players.p1.field.spirits.find((i) => i.cardId === "CB05-024")!
    assert(st.cores === 2, "CB05-024-e1a: 召喚時にボイドからコア1個が自身に置かれる")

    // e1b & e2: アタック時ボイドからコア1個を自身へ（Lv1）＋Lv2【超進化：緑】
    const s2 = setup({ phase: "attack" })
    const sp = addSpirit(s2, "p1", "CB05-024", 1)
    act(s2, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.cores === 2, "CB05-024-e1b: アタック時にボイドからコア1個が自身に置かれる")

    const s3 = setup({ phase: "attack" })
    const sp3 = addSpirit(s3, "p1", "CB05-024", 3)
    s3.players.p1.hand = ["CB05-022"]
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    assert(s3.players.p1.field.spirits.some((i) => i.cardId === "CB05-022"), "CB05-024-e2: Lv2【超進化：緑】で緑完全体を召喚")
}

// ---------------------------------------------------------------------------
// 22. CB05-028 ベタモン
// ---------------------------------------------------------------------------
{
    // e1: 召喚時3枚オープン（甲竜回収・残り破棄）
    const s = setup()
    s.players.p1.hand = ["CB05-028"]
    s.players.p1.deck = [D_KORYU, D_VANILLA, D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_KORYU), "CB05-028-e1: 系統「甲竜」を手札に加える")
    assert(s.players.p1.trashCards.length === 2, "CB05-028-e1: 残り2枚が破棄される")

    // e2: Lv2【進化：白】
    const s2 = setup()
    addSpirit(s2, "p1", "CB05-028", 3)
    s2.players.p1.hand = [D_WHITE_SEI]
    act(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === D_WHITE_SEI), "CB05-028-e2: Lv2【進化：白】で白成熟期を召喚")
}

summary()
