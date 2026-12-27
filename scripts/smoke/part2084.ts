// smoke パート2084（CB06 u01 30枚：data/cards/CB06-u01.json）
// 設計参照: docs/design/CB06_PLAN.md / docs/design/CB06_QA.md / shared/rules/payResolve.ts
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
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveBp } from "../../shared/rules/bp"
import { instColors, currentLevel } from "../../shared/rules/level"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { activatableAbilities } from "../../shared/rules/activation"
import { matchesTarget } from "../../shared/rules/targetFilter"

// テスト用ダミーカード
const D_VANILLA = "ZTEST2084-VANILLA"
const D_RED_KAMEN = "ZTEST2084-RED-KAMEN"
const D_PURPLE_KAMEN = "ZTEST2084-PURPLE-KAMEN"
const D_KAMEN_C7 = "ZTEST2084-KAMEN-C7"
const D_FAIZ = "ZTEST2084-FAIZ"
const D_KAIZA = "ZTEST2084-KAIZA"
const D_DELTA = "ZTEST2084-DELTA"
const D_ORPHNOCH = "ZTEST2084-ORPHNOCH"
const D_BUILD = "ZTEST2084-BUILD"
const D_W = "ZTEST2084-W"
const D_ACCEL = "ZTEST2084-ACCEL"
const D_PRISM_BICKER = "ZTEST2084-PRISM-BICKER"
const D_DARK_KIVA = "ZTEST2084-DARK-KIVA"
const D_YOUJA = "ZTEST2084-YOUJA"
const D_GAMER = "ZTEST2084-GAMER"
const D_HORSE_SPRINT = "ZTEST2084-HORSE-SPRINT"
const D_CROCODILE = "ZTEST2084-CROCODILE"
const D_OPP_C3 = "ZTEST2084-OPP-C3"
const D_OPP_C4_BP5000 = "ZTEST2084-OPP-C4-5000"
const D_OPP_C6_BP7000 = "ZTEST2084-OPP-C6-7000"
const D_OPP_C7_BP12000 = "ZTEST2084-OPP-C7-12000"
const D_OPP_DOUBLE_SYM = "ZTEST2084-OPP-DOUBLE-SYM"
const D_OPP_IMMUNE_GREEN = "ZTEST2084-OPP-IMMUNE-GREEN"
const D_OPP_NO_EXHAUST = "ZTEST2084-OPP-NO-EXHAUST"
const D_OPP_ULT = "ZTEST2084-OPP-ULT"
const D_OPP_NEXUS = "ZTEST2084-OPP-NEXUS"
const D_OPP_BRAVE4 = "ZTEST2084-OPP-BRAVE4"
const D_OPP_DESTROY_RED = "ZTEST2084-OPP-DESTROY-RED"
const D_OPP_DESTROY_ALL = "ZTEST2084-OPP-DESTROY-ALL"
const D_OPP_BOUNCE_HAND = "ZTEST2084-OPP-BOUNCE-HAND"
const D_OPP_BOUNCE_DECK = "ZTEST2084-OPP-BOUNCE-DECK"
const D_OPP_BURST_DISCARD = "ZTEST2084-OPP-BURST-DISCARD"
const D_OPP_BURST_DRAW = "ZTEST2084-OPP-BURST-DRAW"
const D_OPP_SUMMON_DRAW = "ZTEST2084-OPP-SUMMON-DRAW"

function mkSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    symbol?: CardData["symbol"],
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
        symbol: symbol ?? [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function mkMagic(
    cardId: string,
    name: string,
    color: CardData["colors"][number],
    action: Extract<CardData["effects"][number], { kind: "magic" }>["action"],
): CardData {
    return {
        cardId,
        name,
        type: "magic",
        colors: [color],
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
                id: `${cardId}-e1`,
                kind: "magic",
                timing: "flash",
                action,
            },
        ],
    }
}

function registerDummyCards(): void {
    const dummies: CardData[] = [
        mkSpirit(D_VANILLA, "テストバニラ", ["red"], 2, ["地竜"], 2000),
        mkSpirit(D_RED_KAMEN, "テスト赤仮面", ["red"], 4, ["仮面"], 4000),
        mkSpirit(D_PURPLE_KAMEN, "テスト紫仮面", ["purple"], 4, ["仮面"], 4000),
        mkSpirit(D_KAMEN_C7, "テストコスト7仮面", ["red"], 7, ["仮面"], 7000),
        mkSpirit(D_FAIZ, "仮面ライダーファイズ［テスト］", ["red", "purple"], 4, ["仮面"], 4000),
        mkSpirit(D_KAIZA, "仮面ライダーカイザ［テスト］", ["purple"], 4, ["仮面"], 4000),
        mkSpirit(D_DELTA, "仮面ライダーデルタ［テスト］", ["purple"], 4, ["仮面"], 4000),
        mkSpirit(D_ORPHNOCH, "テストオルフェノク", ["purple"], 3, ["冥主"], 3000),
        mkSpirit(D_BUILD, "仮面ライダービルド［テスト］", ["red"], 4, ["仮面"], 4000),
        mkSpirit(D_W, "仮面ライダーW［テスト］", ["green"], 4, ["仮面"], 4000),
        mkSpirit(D_ACCEL, "仮面ライダーアクセル［テスト］", ["red"], 4, ["仮面"], 4000),
        {
            cardId: D_PRISM_BICKER,
            name: "プリズムビッカー",
            type: "brave",
            braveKind: "normal",
            colors: ["green"],
            cost: 4,
            reduction: [],
            family: ["剣刃"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
            braveCondition: { minCost: 4 },
            symbol: ["green"],
            flash: false,
            rarity: "R",
            limited: false,
            effect: "",
            effects: [],
        },
        mkSpirit(D_DARK_KIVA, "仮面ライダーダークキバ［テスト］", ["purple"], 7, ["仮面"], 7000),
        mkSpirit(D_YOUJA, "テスト妖蛇", ["purple"], 3, ["妖蛇"], 3000),
        mkSpirit(D_GAMER, "テストゲーマー", ["green"], 3, ["仮面"], 3000),
        mkSpirit(D_HORSE_SPRINT, "ホースオルフェノク 疾走態", ["purple"], 5, ["冥主"], 5000),
        mkSpirit(D_CROCODILE, "クロコダイルオルフェノク［テスト］", ["purple"], 4, ["冥主"], 4000),
        mkSpirit(D_OPP_C3, "相手コスト3", ["red"], 3, ["地竜"], 3000),
        mkSpirit(D_OPP_C4_BP5000, "相手コスト4BP5000", ["red"], 4, ["地竜"], 5000),
        mkSpirit(D_OPP_C6_BP7000, "相手コスト6BP7000", ["red"], 6, ["地竜"], 7000),
        mkSpirit(D_OPP_C7_BP12000, "相手コスト7BP12000", ["red"], 7, ["地竜"], 12000),
        mkSpirit(D_OPP_DOUBLE_SYM, "相手ダブルシンボル", ["red"], 5, ["地竜"], 5000, [], ["red", "red"]),
        mkSpirit(D_OPP_IMMUNE_GREEN, "相手緑重装甲", ["white"], 4, ["機人"], 4000, [
            {
                id: `${D_OPP_IMMUNE_GREEN}-e1`,
                kind: "keyword",
                keyword: "superArmor",
                levels: [1],
                colors: ["green"],
            },
        ]),
        mkSpirit(D_OPP_NO_EXHAUST, "相手疲労不可", ["white"], 4, ["機人"], 4000, [
            {
                id: `${D_OPP_NO_EXHAUST}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "noExhaustByEffect" },
            },
        ]),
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
            rarity: "R",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: D_OPP_NEXUS,
            name: "相手ネクサス",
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
            effects: [],
        },
        {
            cardId: D_OPP_BRAVE4,
            name: "相手ブレイヴ4",
            type: "brave",
            braveKind: "normal",
            colors: ["red"],
            cost: 4,
            reduction: [],
            family: ["剣刃"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
            braveCondition: { minCost: 4 },
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        mkMagic(D_OPP_DESTROY_RED, "赤破壊マジック", "red", { type: "destroy", count: 1 }),
        mkMagic(D_OPP_DESTROY_ALL, "赤全体破壊マジック", "red", { type: "destroy", count: 1, all: true }),
        mkMagic(D_OPP_BOUNCE_HAND, "白手札バウンスマジック", "white", { type: "return", count: 1, to: "hand" }),
        mkMagic(D_OPP_BOUNCE_DECK, "白デッキバウンスマジック", "white", { type: "return", count: 1, to: "deckBottom" }),
        mkMagic(D_OPP_BURST_DISCARD, "バースト破棄マジック", "red", { type: "discard", from: "burst", side: "opponent", count: 1 }),
        mkSpirit(D_OPP_SUMMON_DRAW, "相手召喚時持ち", ["red"], 3, ["地竜"], 3000, [
            {
                id: `${D_OPP_SUMMON_DRAW}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ]),
        {
            cardId: D_OPP_BURST_DRAW,
            name: "相手ライフバースト",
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
                    id: `${D_OPP_BURST_DRAW}-e1`,
                    kind: "burst",
                    event: "ownLifeDamaged",
                    action: { type: "draw", count: 1 },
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
        p1Deck?: string[]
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
    s.players.p1.trashCores = 0
    s.players.p2.trashCores = 0
    s.players.p1.deck = opts.p1Deck ? [...opts.p1Deck] : Array(20).fill(D_VANILLA)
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

function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].burst = cardId
    s.players[pid].burstSet = true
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

function addNexus(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action ${action.type} failed: ${err ?? ""}`)
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

registerDummyCards()

console.log("=== パート2084：CB06 u01 30枚 ===")

// ---------------------------------------------------------------------------
// 1. CB06-001 仮面ライダーファイズ（召喚時3枚オープン1枚回収＆紫扱い）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_FAIZ, D_VANILLA, D_OPP_C3, D_VANILLA] })
    s.players.p1.hand = ["CB06-001"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_FAIZ), "CB06-001-e1: ファイズを手札に加える")
    assert(s.players.p1.trashCards.length === 2, "CB06-001-e1: 残り2枚はトラッシュ")
    const sp = s.players.p1.field.spirits[0]!
    const cols = instColors(sp)
    assert(cols.includes("red") && cols.includes("purple"), "CB06-001-e2: 赤と紫として扱う")
    const syms = combinedSpiritSymbolColors(s, "p1", sp)
    assert(syms.includes("red") && syms.includes("purple"), "CB06-001-e2: シンボルも赤と紫")

    // 任意オープンを断るケース
    const sDecline = setup({ p1Deck: [D_FAIZ, D_VANILLA, D_OPP_C3], interactive: true })
    sDecline.players.p1.hand = ["CB06-001"]
    act(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sDecline.pendingChoice !== null, "CB06-001-e1: 対話で任意確認が出る")
    act(sDecline, "p1", { type: "resolveChoice" })
    assert(sDecline.players.p1.deck.length === 3 && sDecline.players.p1.trashCards.length === 0, "CB06-001-e1: 断ればデッキ不変")
}

// ---------------------------------------------------------------------------
// 2. CB06-002 仮面ライダーファイズ アクセルフォーム（手札誘発・効果召喚時BP7000合計破壊・Lv2バウンス耐性）
// ---------------------------------------------------------------------------
{
    // 通常召喚では -e2 が不発
    const sNormal = setup()
    addSpirit(sNormal, "p2", D_OPP_C3, 1)
    sNormal.players.p1.hand = ["CB06-002"]
    act(sNormal, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sNormal.players.p2.field.spirits.length === 1, "CB06-002-e2(動かない): 通常召喚では破壊しない")

    // ファイズ破壊に反応してコスト1で手札から召喚 → 効果召喚なので BP7000 まで複数破壊
    const s = setup({ phase: "attack" })
    const faiz = addSpirit(s, "p1", D_FAIZ, 1)
    const opp1 = addSpirit(s, "p2", D_OPP_C3, 1) // BP3000
    const opp2 = addSpirit(s, "p2", D_VANILLA, 1) // BP2000 (計5000 <= 7000)
    s.players.p1.hand = ["CB06-002"]
    s.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s, "p1", { type: "attack", instanceId: faiz.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: faiz.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-002"), "CB06-002-e1: ファイズ破壊時に手札から召喚")
    assert(s.players.p2.field.spirits.length === 0, `CB06-002-e2: 効果召喚時BP7000まで合計破壊 (${opp1.cardId}, ${opp2.cardId})`)

    // Lv2 耐性: 仮面/冥主は手札/デッキに戻らない
    const sImm = setup({ phase: "attack" })
    const accel = addSpirit(sImm, "p1", "CB06-002", 3) // Lv2
    const ally = addSpirit(sImm, "p1", D_ORPHNOCH, 1)
    sImm.players.p2.hand = [D_OPP_BOUNCE_HAND, D_OPP_BOUNCE_DECK]
    act(sImm, "p1", { type: "attack", instanceId: accel.instanceId })
    const errH = handleAction(sImm, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: ally.instanceId })
    assert(errH !== null || sImm.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "CB06-002-e3: 冥主は手札バウンス耐性")
    const errD = handleAction(sImm, "p2", { type: "castMagic", handIndex: 1, timing: "flash", targetInstanceId: accel.instanceId })
    assert(errD !== null || sImm.players.p1.field.spirits.some((sp) => sp.instanceId === accel.instanceId), "CB06-002-e3: 自身もデッキバウンス耐性")
}

// ---------------------------------------------------------------------------
// 3. CB06-003 乾 巧（ウルフオルフェノク扱い・チェンジ・アタック時ドロー）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_RED_KAMEN, 2)
    s.players.p1.hand = ["CB06-003"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    const bpBefore = effectiveBp(s, "p1", host)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-003-e2" })
    const takumi = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-003")!
    assert(takumi !== undefined, "CB06-003-e2: チェンジでコスト6以下の仮面と入れ替え")
    assert(matchesTarget(s, "p1", takumi, { nameContains: "ウルフオルフェノク" }), "CB06-003-e1: ウルフオルフェノクとしても扱う")
    assert(effectiveBp(s, "p1", takumi) === CARD_DB.get("CB06-003")!.levels[1]!.bp + 2000 || effectiveBp(s, "p1", takumi) > bpBefore, "CB06-003-e2: アタック中スピリットBP+2000")

    // アタック時1ドロー
    const sAtk = setup({ phase: "attack" })
    const t2 = addSpirit(sAtk, "p1", "CB06-003", 1)
    act(sAtk, "p1", { type: "attack", instanceId: t2.instanceId })
    assert(sAtk.players.p1.hand.length === 1, "CB06-003-e3: アタック時1枚ドロー")
}

// ---------------------------------------------------------------------------
// 4. CB06-005 仮面ライダーファイズ ブラスターフォーム（バースト破棄耐性・ライフ減少バースト・Lv2-3アタック時破壊&ドロー）
// ---------------------------------------------------------------------------
{
    // e1: トラッシュに「仮面」があればバースト破棄耐性、なければ破棄される
    const sNo = setup({ phase: "attack", turn: "p2" })
    setBurst(sNo, "p1", "CB06-005")
    const oppAtk0 = addSpirit(sNo, "p2", D_OPP_C3, 1)
    sNo.players.p2.hand = [D_OPP_BURST_DISCARD]
    act(sNo, "p2", { type: "attack", instanceId: oppAtk0.instanceId })
    act(sNo, "p1", { type: "pass" })
    act(sNo, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sNo.players.p1.burst === null, "CB06-005-e1(動かない): トラッシュに仮面が無ければ破棄される")

    const sImm = setup({ phase: "attack", turn: "p2" })
    sImm.players.p1.trashCards = [D_RED_KAMEN]
    setBurst(sImm, "p1", "CB06-005")
    const oppAtk1 = addSpirit(sImm, "p2", D_OPP_C3, 1)
    sImm.players.p2.hand = [D_OPP_BURST_DISCARD]
    act(sImm, "p2", { type: "attack", instanceId: oppAtk1.instanceId })
    act(sImm, "p1", { type: "pass" })
    act(sImm, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sImm.players.p1.burst === "CB06-005", "CB06-005-e1: トラッシュに仮面があればバースト破棄耐性")

    // e2: ライフ減少バーストでシンボル1つの相手スピリット/アルティメット2体破壊→召喚
    const sB = setup({ phase: "attack", turn: "p2" })
    setBurst(sB, "p1", "CB06-005")
    const o1 = addSpirit(sB, "p2", D_OPP_C3, 1)
    const o2 = addUlt(sB, "p2", D_OPP_ULT, 1)
    const oDbl = addSpirit(sB, "p2", D_OPP_DOUBLE_SYM, 1)
    act(sB, "p2", { type: "attack", instanceId: o1.instanceId })
    passBothFlash(sB)
    act(sB, "p1", { type: "takeLife" })
    assert(sB.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-005"), "CB06-005-e2: バースト発動後に召喚")
    assert(sB.players.p2.field.spirits.length === 1 && sB.players.p2.field.spirits[0]!.instanceId === oDbl.instanceId, "CB06-005-e2: シンボル2つは残りシンボル1つは破壊")
    assert(sB.players.p2.field.ultimates.length === 0, `CB06-005-e2: シンボル1つのアルティメットも破壊 (${o2.cardId})`)

    // e3: Lv2-3アタック時 自身のBP以下破壊→破壊したら1ドロー
    const sA = setup({ phase: "attack" })
    const bf = addSpirit(sA, "p1", "CB06-005", 5) // Lv3
    addSpirit(sA, "p2", D_OPP_C6_BP7000, 1)
    act(sA, "p1", { type: "attack", instanceId: bf.instanceId })
    assert(sA.players.p2.field.spirits.length === 0, "CB06-005-e3: 自身のBP以下を破壊")
    assert(sA.players.p1.hand.length === 1, "CB06-005-e3: 破壊したので1ドロー")
}

// ---------------------------------------------------------------------------
// 5. CB06-012 仮面ライダービルド ラビットタンクハザードフォーム（チェンジBP7000破壊・Lv2アタック時ネクサス戻し＆ドロー）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_RED_KAMEN, 2)
    addSpirit(s, "p2", D_OPP_C6_BP7000, 1)
    s.players.p1.hand = ["CB06-012"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-012-e1" })
    assert(s.players.p2.field.spirits.length === 0, "CB06-012-e1: チェンジでBP7000以下破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-012"), "CB06-012-e1: コスト6以下の仮面と入れ替え")

    // e2: Lv2アタック時 相手ネクサス1つをデッキ下へ→1ドロー
    const s2 = setup({ phase: "attack" })
    const haz = addSpirit(s2, "p1", "CB06-012", 3) // Lv2 (3コア)
    addNexus(s2, "p2", D_OPP_NEXUS)
    const deckBefore = s2.players.p2.deck.length
    act(s2, "p1", { type: "attack", instanceId: haz.instanceId })
    assert(s2.players.p2.field.nexuses.length === 0, "CB06-012-e2: 相手ネクサスをデッキ下へ")
    assert(s2.players.p2.deck.length === deckBefore + 1, "CB06-012-e2: 相手デッキ枚数+1")
    assert(s2.players.p1.hand.length === 1, "CB06-012-e2: その後1ドロー")
}

// ---------------------------------------------------------------------------
// 6. CB06-013 仮面ライダービルド ラビットラビットフォーム（チェンジ2シンボル以上バウンス・Lv2-3指定アタック+BP5000）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_RED_KAMEN, 2)
    const dbl = addSpirit(s, "p2", D_OPP_DOUBLE_SYM, 1)
    addSpirit(s, "p2", D_OPP_C3, 1)
    s.players.p1.hand = ["CB06-013"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-013-e1" })
    assert(s.players.p2.hand.includes(dbl.cardId), "CB06-013-e1: シンボル2つ以上を手札に戻す")
    assert(s.players.p2.field.spirits.length === 1, "CB06-013-e1: シンボル1つは残る")

    // e2: Lv2-3 アタック時指定アタック（指定したときBP+5000）
    const s2 = setup({ phase: "attack" })
    const rr = addSpirit(s2, "p1", "CB06-013", 3) // Lv2
    const baseBp = effectiveBp(s2, "p1", rr)
    addSpirit(s2, "p2", D_OPP_C6_BP7000, 1)
    act(s2, "p1", { type: "attack", instanceId: rr.instanceId })
    assert(effectiveBp(s2, "p1", rr) === baseBp + 5000, `CB06-013-e2: 指定アタックでBP+5000 (${effectiveBp(s2, "p1", rr)})`)

    // 対話で指定アタックを断るとBP+5000されない
    const sNo = setup({ phase: "attack", interactive: true })
    const rrNo = addSpirit(sNo, "p1", "CB06-013", 3)
    const baseBpNo = effectiveBp(sNo, "p1", rrNo)
    addSpirit(sNo, "p2", D_OPP_C6_BP7000, 1)
    act(sNo, "p1", { type: "attack", instanceId: rrNo.instanceId })
    if (sNo.pendingChoice) act(sNo, "p1", { type: "resolveChoice" })
    assert(effectiveBp(sNo, "p1", rrNo) === baseBpNo, "CB06-013-e2(動かない): 指定を断ればBP+5000されない")
}

// ---------------------------------------------------------------------------
// 7. CB06-015 仮面ライダービルド ジーニアスフォーム（煌臨・煌臨時ブレイヴ無視コスト6以下破壊＆回復・Lv2アタック時煌臨元枚数BP10000以下破壊）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack", soulCore: true })
    const base = addSpirit(s, "p1", D_BUILD, 2, true) // 疲労状態のビルド
    const oppHost = addSpirit(s, "p2", D_OPP_C6_BP7000, 1)
    const oppBr = createInstance(D_OPP_BRAVE4, s.turn, 0)
    attachBrave(s, "p2", oppHost, oppBr) // 合体でコスト10だがブレイヴ無視で6以下
    s.players.p1.hand = ["CB06-015"]
    s.players.p1.soulCore = { zone: "reserve" }
    const other = addSpirit(s, "p1", D_RED_KAMEN, 1)
    act(s, "p1", { type: "attack", instanceId: other.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    const gen = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-015")!
    assert(gen !== undefined, "CB06-015-e1: コスト4以上に煌臨")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHost.instanceId), "CB06-015-e2: ブレイヴのコスト無視でコスト6以下を破壊")
    assert(!gen.isRested, "CB06-015-e2: ビルドに煌臨したので回復")

    // 非ビルドに煌臨した場合は回復しない
    const sNoRef = setup({ phase: "attack", soulCore: true })
    const nonBuild = addSpirit(sNoRef, "p1", D_RED_KAMEN, 2, true)
    sNoRef.players.p1.hand = ["CB06-015"]
    sNoRef.players.p1.soulCore = { zone: "reserve" }
    const other2 = addSpirit(sNoRef, "p1", D_FAIZ, 1)
    act(sNoRef, "p1", { type: "attack", instanceId: other2.instanceId })
    act(sNoRef, "p2", { type: "pass" })
    act(sNoRef, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonBuild.instanceId })
    const gen2 = sNoRef.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-015")!
    assert(gen2.isRested, "CB06-015-e2(動かない): 非ビルド/クローズに煌臨しても回復しない")

    // e3: Lv2アタック時 煌臨元の枚数分BP10000以下を破壊（2枚なら2体破壊）
    const s3 = setup({ phase: "attack" })
    const g3 = addSpirit(s3, "p1", "CB06-015", 3) // Lv2
    g3.kourinOrigins = [D_BUILD, D_RED_KAMEN]
    addSpirit(s3, "p2", D_OPP_C3, 1)
    addSpirit(s3, "p2", D_OPP_C6_BP7000, 1)
    addSpirit(s3, "p2", D_OPP_C7_BP12000, 1) // BP12000 > 10000 なので残る
    act(s3, "p1", { type: "attack", instanceId: g3.instanceId })
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]!.cardId === D_OPP_C7_BP12000, "CB06-015-e3: 煌臨元2枚でBP10000以下2体破壊")
}

// ---------------------------------------------------------------------------
// 8. CB06-016 仮面ライダービルド ジーニアスフォーム［2］（チェンジ2択＆Lv2-3フラッシュバースト破棄→デッキ下）
// ---------------------------------------------------------------------------
{
    // e1 選択肢1: コスト7以下1体破壊
    const s1 = setup({ phase: "attack", interactive: true })
    const h1 = addSpirit(s1, "p1", D_RED_KAMEN, 2)
    addSpirit(s1, "p2", D_OPP_C7_BP12000, 1)
    s1.players.p1.hand = ["CB06-016"]
    act(s1, "p1", { type: "attack", instanceId: h1.instanceId })
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-016-e1" })
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    if (s1.pendingChoice) act(s1, "p1", { type: "resolveChoice", instanceId: h1.instanceId })
    assert(s1.players.p2.field.spirits.length === 0, "CB06-016-e1(択1): コスト7以下1体破壊")

    // e1 選択肢2: BP4000以下すべて破壊
    const s2 = setup({ phase: "attack", interactive: true })
    const h2 = addSpirit(s2, "p1", D_RED_KAMEN, 2)
    addSpirit(s2, "p2", D_OPP_C3, 1) // BP3000
    addSpirit(s2, "p2", D_VANILLA, 1) // BP2000
    addSpirit(s2, "p2", D_OPP_C4_BP5000, 1) // BP5000 残る
    s2.players.p1.hand = ["CB06-016"]
    act(s2, "p1", { type: "attack", instanceId: h2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-016-e1" })
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    if (s2.pendingChoice) act(s2, "p1", { type: "resolveChoice", instanceId: h2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.cardId === D_OPP_C4_BP5000, "CB06-016-e1(択2): BP4000以下すべて破壊")

    // e2: Lv2-3 アタック中フラッシュ 相手バースト破棄→破棄できたら相手スピリット1体デッキ下
    const sF = setup({ phase: "attack" })
    const g16 = addSpirit(sF, "p1", "CB06-016", 2) // Lv2
    const oppSp = addSpirit(sF, "p2", D_OPP_C3, 1)
    setBurst(sF, "p2", D_OPP_BURST_DRAW)
    act(sF, "p1", { type: "attack", instanceId: g16.instanceId })
    act(sF, "p2", { type: "pass" })
    act(sF, "p1", { type: "activateAbility", instanceId: g16.instanceId, effectId: "CB06-016-e2" })
    assert(sF.players.p2.burst === null, "CB06-016-e2: 相手バースト破棄")
    assert(sF.players.p2.field.spirits.length === 0, `CB06-016-e2: 破棄に成功したので相手スピリットをデッキ下へ (${oppSp.cardId})`)
}

// ---------------------------------------------------------------------------
// 9. CB06-017 仮面ライダーキバ キバフォーム（ライフ減少バーストコア2個除去→召喚・召喚時1ドロー・Lv2手札1枚破棄で手札復帰）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack", turn: "p2" })
    setBurst(s, "p1", "CB06-017")
    const opp = addSpirit(s, "p2", D_OPP_C3, 3)
    act(s, "p2", { type: "attack", instanceId: opp.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    assert(opp.cores === 1, "CB06-017-e1: 相手スピリットからコア2個をリザーブへ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-017"), "CB06-017-e1: バースト発動後に召喚")
    assert(s.players.p1.hand.length === 1, "CB06-017-e2: 召喚時1ドロー")

    // e3: Lv2 相手による破壊時 手札1枚破棄して手札に戻る
    const sR = setup({ phase: "attack" })
    const kiva = addSpirit(sR, "p1", "CB06-017", 3) // Lv2
    sR.players.p1.hand = [D_VANILLA]
    sR.players.p2.hand = [D_OPP_DESTROY_RED]
    act(sR, "p1", { type: "attack", instanceId: kiva.instanceId })
    act(sR, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: kiva.instanceId })
    assert(sR.players.p1.hand.includes("CB06-017"), "CB06-017-e3: 手札1枚破棄で手札に戻る")
    assert(sR.players.p1.trashCards.includes(D_VANILLA), "CB06-017-e3: コストに捨てた手札がトラッシュへ")
}

// ---------------------------------------------------------------------------
// 10. CB06-018 仮面ライダーW サイクロンジョーカー［2］（仮面ライダーW扱い＆召喚時3枚オープンW/アクセル+プリズムビッカー回収）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_ACCEL, D_PRISM_BICKER, D_VANILLA, D_OPP_C3] })
    s.players.p1.hand = ["CB06-018"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const w = s.players.p1.field.spirits[0]!
    assert(matchesTarget(s, "p1", w, { nameContains: "仮面ライダーW" }), "CB06-018-e1: 仮面ライダーWとしても扱う")
    assert(s.players.p1.hand.includes(D_ACCEL), "CB06-018-e2: アクセルを手札に加える")
    assert(s.players.p1.hand.includes(D_PRISM_BICKER), "CB06-018-e2: プリズムビッカーも手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB06-018-e2: 残りはトラッシュへ")
}

// ---------------------------------------------------------------------------
// 11. CB06-020 仮面ライダーキバ ガルルフォーム（チェンジコア2個除去＆Lv2-3アタック時コア2個除去）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_PURPLE_KAMEN, 3)
    const opp = addSpirit(s, "p2", D_OPP_C3, 4)
    s.players.p1.hand = ["CB06-020"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(opp.cores === 2, "CB06-020-e1: チェンジでコア2個をリザーブへ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-020"), "CB06-020-e1: コスト6以下の仮面と入れ替え")

    const s2 = setup({ phase: "attack" })
    const garulu = addSpirit(s2, "p1", "CB06-020", 3) // Lv2
    const opp2 = addSpirit(s2, "p2", D_OPP_C3, 3)
    act(s2, "p1", { type: "attack", instanceId: garulu.instanceId })
    assert(opp2.cores === 1, "CB06-020-e2: Lv2アタック時コア2個除去")
}

// ---------------------------------------------------------------------------
// 12. CB06-021 仮面ライダーキバ バッシャーフォーム（チェンジBP+2000＆Lv2-3相手ライフ減少時回復ターン1）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_PURPLE_KAMEN, 3)
    s.players.p1.hand = ["CB06-021"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-021-e1" })
    const basshaa = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-021")!
    assert(basshaa !== undefined, "CB06-021-e1: チェンジで入れ替え")
    assert(effectiveBp(s, "p1", basshaa) === CARD_DB.get("CB06-021")!.levels[1]!.bp + 2000, "CB06-021-e1: BP+2000")
    // ライフを減らすと e2 で回復する
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(!basshaa.isRested, "CB06-021-e2: 相手ライフ減少で自身回復")
    // 2回目のアタックでライフ減少してもターン1のため回復しない
    act(s, "p1", { type: "attack", instanceId: basshaa.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(basshaa.isRested, "CB06-021-e2: ターン1回なので2回目は回復しない")
}

// ---------------------------------------------------------------------------
// 13. CB06-022 仮面ライダーキバ ドッガフォーム（チェンジコア1個以下破壊＆破壊時手札1枚破棄で疲労残し）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_PURPLE_KAMEN, 2)
    addSpirit(s, "p2", D_OPP_C3, 1)
    addSpirit(s, "p2", D_OPP_C4_BP5000, 2)
    s.players.p1.hand = ["CB06-022"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-022-e1" })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_C4_BP5000, "CB06-022-e1: コア1個以下1体破壊")

    // e2: 相手による破壊時、手札1枚破棄して疲労状態でフィールドに残る
    const s2 = setup({ phase: "attack" })
    const dogga = addSpirit(s2, "p1", "CB06-022", 1)
    s2.players.p1.hand = [D_VANILLA]
    s2.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s2, "p1", { type: "attack", instanceId: dogga.instanceId })
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: dogga.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === dogga.instanceId && sp.isRested), "CB06-022-e2: 手札1枚破棄で疲労状態で残る")
}

// ---------------------------------------------------------------------------
// 14. CB06-023 オートバジン（召喚時1ドロー＋赤スピリットがいれば相手ネクサス破壊・Lv2赤扱い）
// ---------------------------------------------------------------------------
{
    const sNo = setup()
    addNexus(sNo, "p2", D_OPP_NEXUS)
    sNo.players.p1.hand = ["CB06-023"]
    act(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sNo.players.p1.hand.length === 1, "CB06-023-e1: 召喚時1ドロー")
    assert(sNo.players.p2.field.nexuses.length === 1, "CB06-023-e1(動かない): 赤スピリットがいなければネクサス破壊しない")

    const sRed = setup()
    addSpirit(sRed, "p1", D_RED_KAMEN, 1)
    addNexus(sRed, "p2", D_OPP_NEXUS)
    sRed.players.p1.hand = ["CB06-023"]
    act(sRed, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2 (3コア)
    assert(sRed.players.p2.field.nexuses.length === 0, "CB06-023-e1: 赤スピリットがいれば相手ネクサス破壊")
    const vajin = sRed.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-023")!
    assert(instColors(vajin).includes("red") && instColors(vajin).includes("purple"), "CB06-023-e2: Lv2で赤としても扱う")
}

// ---------------------------------------------------------------------------
// 15. CB06-024 センチピードオルフェノク（召喚時トラッシュ回収・同名除外＆Lv2アタック時名称指定体数分コアシュート）
// ---------------------------------------------------------------------------
{
    const s = setup()
    s.players.p1.trashCards = ["CB06-024", D_FAIZ]
    s.players.p1.hand = ["CB06-024"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_FAIZ), "CB06-024-e1: ファイズを回収")
    assert(s.players.p1.trashCards.includes("CB06-024"), "CB06-024-e1: 同名のセンチピードオルフェノクは回収しない")

    const s2 = setup({ phase: "attack" })
    const cent = addSpirit(s2, "p1", "CB06-024", 3) // Lv2 (3コア、自身1体)
    addSpirit(s2, "p1", D_CROCODILE, 1) // 計2体
    const opp = addSpirit(s2, "p2", D_OPP_C3, 3)
    act(s2, "p1", { type: "attack", instanceId: cent.instanceId })
    assert(opp.cores === 1, `CB06-024-e2: センチピード/クロコダイル計2体でコア2個除去 (${opp.cores})`)
}

// ---------------------------------------------------------------------------
// 16. CB06-025 ドラゴンオルフェノク（アタック時コア1個除去→消滅しなければLv3＆Lv3アンブロッカブル）
// ---------------------------------------------------------------------------
{
    // 消滅しない → Lv3 になりブロックされない
    const s = setup({ phase: "attack" })
    const dra = addSpirit(s, "p1", "CB06-025", 1) // Lv1
    const opp = addSpirit(s, "p2", D_OPP_C3, 2) // 1個除去しても残る
    act(s, "p1", { type: "attack", instanceId: dra.instanceId })
    assert(opp.cores === 1, "CB06-025-e1: コア1個をリザーブへ")
    assert(currentLevel(dra).level === 3, "CB06-025-e1: 消滅しなかったためこのターンLv3")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) !== null, "CB06-025-e2: Lv3はブロックされない")

    // 消滅した場合 → Lv3 にならない
    const sVan = setup({ phase: "attack" })
    const draV = addSpirit(sVan, "p1", "CB06-025", 1)
    addSpirit(sVan, "p2", D_OPP_C3, 1)
    act(sVan, "p1", { type: "attack", instanceId: draV.instanceId })
    assert(sVan.players.p2.field.spirits.length === 0, "CB06-025-e1: コア1個除去で消滅")
    assert(currentLevel(draV).level === 1, "CB06-025-e1(動かない): 消滅したのでLv3にならない")
}

// ---------------------------------------------------------------------------
// 17. CB06-026 仮面ライダーイクサ バーストモード（召喚/煌臨時バースト・手札スピリット破棄→2ドロー＋仮面ならコア2個除去→召喚・Lv2アタック時紫回収）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2" })
    setBurst(s, "p1", "CB06-026")
    s.players.p1.hand = [D_PURPLE_KAMEN]
    addSpirit(s, "p2", D_OPP_C3, 3)
    s.players.p2.hand = [D_OPP_SUMMON_DRAW]
    act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-026"), "CB06-026-e1: 相手の召喚に反応してバースト発動→召喚")
    assert(s.players.p1.hand.length === 2, "CB06-026-e1: 1枚破棄して2枚ドロー")
    const p2Cores = s.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
    assert(p2Cores === 2, `CB06-026-e1: 破棄したのが仮面なので相手場からコア2個除去 (cores=${p2Cores})`)

    // 非仮面を破棄した場合はコア除去なし
    const sNon = setup({ turn: "p2" })
    setBurst(sNon, "p1", "CB06-026")
    sNon.players.p1.hand = [D_VANILLA]
    addSpirit(sNon, "p2", D_OPP_C3, 3)
    sNon.players.p2.hand = [D_OPP_SUMMON_DRAW]
    act(sNon, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(sNon.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-026"), "CB06-026-e1: 非仮面破棄でもバースト召喚")
    assert(sNon.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) === 4, "CB06-026-e1(動かない): 非仮面破棄ではコア除去しない")

    // e2: Lv2アタック時 トラッシュから紫スピリット1枚回収
    const sA = setup({ phase: "attack" })
    const kz = addSpirit(sA, "p1", "CB06-026", 3) // Lv2
    sA.players.p1.trashCards = [D_PURPLE_KAMEN, D_VANILLA]
    act(sA, "p1", { type: "attack", instanceId: kz.instanceId })
    assert(sA.players.p1.hand.includes(D_PURPLE_KAMEN), "CB06-026-e2: トラッシュから紫スピリット回収")
}

// ---------------------------------------------------------------------------
// 18. CB06-027 仮面ライダーイクサ セーブモード（召喚時疲労破壊→妖蛇/夜族回収・Lv2アタック時自身手札戻し→ダークキバ召喚）
// ---------------------------------------------------------------------------
{
    const s = setup()
    addSpirit(s, "p2", D_OPP_C3, 1, true)
    s.players.p1.trashCards = [D_YOUJA]
    s.players.p1.hand = ["CB06-027"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0, "CB06-027-e1: 疲労状態の相手スピリット破壊")
    assert(s.players.p1.hand.includes(D_YOUJA), "CB06-027-e1: 破壊したので妖蛇をトラッシュから回収")

    // e2: Lv2アタック時 自身を手札に戻してダークキバ召喚
    const s2 = setup({ phase: "attack" })
    const ixa = addSpirit(s2, "p1", "CB06-027", 3) // Lv2
    s2.players.p1.hand = [D_DARK_KIVA]
    act(s2, "p1", { type: "attack", instanceId: ixa.instanceId })
    assert(s2.players.p1.hand.includes("CB06-027"), "CB06-027-e2: 自身を手札に戻す")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_DARK_KIVA), "CB06-027-e2: 手札からダークキバをノーコスト召喚")
}

// ---------------------------------------------------------------------------
// 19. CB06-029 ホースオルフェノク（互いのアタックステップ破壊時疲労残し・Lv2リフレッシュステップで回復した相手スピリットアタック不可）
// ---------------------------------------------------------------------------
{
    // e1: アタックステップなら疲労状態で残る
    const s = setup({ phase: "attack" })
    const horse = addSpirit(s, "p1", "CB06-029", 1)
    s.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s, "p1", { type: "attack", instanceId: horse.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: horse.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === horse.instanceId && sp.isRested), "CB06-029-e1: アタックステップの破壊で疲労残し")

    // メインステップの破壊では残らない
    const sMain = setup({ phase: "main", turn: "p2" })
    const horseM = addSpirit(sMain, "p1", "CB06-029", 1)
    sMain.players.p2.hand = [D_OPP_DESTROY_RED]
    act(sMain, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: horseM.instanceId })
    assert(sMain.players.p1.field.spirits.length === 0, "CB06-029-e1(動かない): メインステップでは残らない")

    // e2: Lv2 相手のリフレッシュステップで回復した相手スピリットはそのターンアタックできない
    const sRef = setup({ phase: "attack", turn: "p1" })
    addSpirit(sRef, "p1", "CB06-029", 3) // Lv2
    const oppRested = addSpirit(sRef, "p2", D_OPP_C3, 1, true)
    const oppFresh = addSpirit(sRef, "p2", D_OPP_C4_BP5000, 1, false)
    act(sRef, "p1", { type: "endTurn" }) // p1 ターン終了 → p2 リフレッシュステップで回復 → p2 メインステップ
    act(sRef, "p2", { type: "nextPhase" }) // p2 アタックステップへ
    assert(!oppRested.isRested, "CB06-029-e2: リフレッシュステップで回復している")
    assert(handleAction(sRef, "p2", { type: "attack", instanceId: oppRested.instanceId }) !== null, "CB06-029-e2: 回復した相手スピリットはアタックできない")
    assert(handleAction(sRef, "p2", { type: "attack", instanceId: oppFresh.instanceId }) === null, "CB06-029-e2: 元から回復していたスピリットはアタックできる")
}

// ---------------------------------------------------------------------------
// 20. CB06-030 仮面ライダーカイザ［2］（チェンジ疲労破壊＆相手破壊時コスト1でファイズ召喚）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_FAIZ, 2)
    addSpirit(s, "p2", D_OPP_C3, 1, true)
    s.players.p1.hand = ["CB06-030"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-030-e1" })
    assert(s.players.p2.field.spirits.length === 0, "CB06-030-e1: チェンジで疲労相手破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-030"), "CB06-030-e1: ファイズと入れ替え")

    // e2: 相手破壊時 手札からファイズをコスト1で召喚
    const s2 = setup({ phase: "attack" })
    const kz2 = addSpirit(s2, "p1", "CB06-030", 1)
    s2.players.p1.hand = [D_FAIZ]
    s2.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s2, "p1", { type: "attack", instanceId: kz2.instanceId })
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: kz2.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_FAIZ), "CB06-030-e2: 破壊時に手札からファイズをコスト1召喚")
}

// ---------------------------------------------------------------------------
// 21. CB06-031 仮面ライダーデルタ（ファイズ/カイザ/デルタ破壊時コスト2で手札召喚＆全破壊体疲労残し・Lv2アタック時コア3以下アンブロ）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const f1 = addSpirit(s, "p1", D_FAIZ, 1)
    const k1 = addSpirit(s, "p1", D_KAIZA, 1)
    s.players.p1.hand = ["CB06-031"]
    s.players.p2.hand = [D_OPP_DESTROY_ALL]
    act(s, "p1", { type: "attack", instanceId: f1.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-031"), "CB06-031-e1: 手札からコスト2で召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === f1.instanceId && sp.isRested), "CB06-031-e1: 破壊されたファイズが疲労残し")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === k1.instanceId && sp.isRested), "CB06-031-e1: 同時破壊のカイザも疲労残し")

    // e2: Lv2アタック時 コア3個以下の相手スピリットからブロックされない
    const s2 = setup({ phase: "attack" })
    const delta = addSpirit(s2, "p1", "CB06-031", 3) // Lv2
    const opp3 = addSpirit(s2, "p2", D_OPP_C3, 3)
    const opp4 = addSpirit(s2, "p2", D_OPP_C4_BP5000, 4)
    act(s2, "p1", { type: "attack", instanceId: delta.instanceId })
    passBothFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: opp3.instanceId }) !== null, "CB06-031-e2: コア3個以下からはブロックされない")
    assert(handleAction(s2, "p2", { type: "block", instanceId: opp4.instanceId }) === null, "CB06-031-e2: コア4個以上からはブロックされる")
}

// ---------------------------------------------------------------------------
// 22. CB06-032 仮面ライダーイクサ バーストモード（アタック中ライフダメージをトラッシュへ・Lv2-3アタック時コア2以下破壊）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const ixa = addSpirit(s, "p1", "CB06-032", 3) // Lv2
    addSpirit(s, "p2", D_OPP_C3, 2)
    act(s, "p1", { type: "attack", instanceId: ixa.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "CB06-032-e2: Lv2アタック時コア2個以下破壊")
    const resBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.reserve === resBefore && s.players.p2.trashCores === trashBefore + 1, "CB06-032-e1: 相手ライフのコアはリザーブではなくトラッシュへ")
}

// ---------------------------------------------------------------------------
// 23. CB06-034 仮面ライダーキバ エンペラーフォーム（チェンジコア1以下破壊・Lv2-3アタック時コア2個振り分け＆相手ライフ減少時回復ターン1）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const host = addSpirit(s, "p1", D_PURPLE_KAMEN, 2)
    addSpirit(s, "p2", D_OPP_C3, 1)
    s.players.p1.hand = ["CB06-034"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-034-e1" })
    assert(s.players.p2.field.spirits.length === 0, "CB06-034-e1: チェンジでコア1個以下破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-034"), "CB06-034-e1: コスト6以下の仮面と入れ替え")

    // e2 & e3: Lv2アタック時 2個コアシュート＆ライフ減少で回復（ターン1）
    const s2 = setup({ phase: "attack" })
    const emp = addSpirit(s2, "p1", "CB06-034", 3) // Lv2
    const opp = addSpirit(s2, "p2", D_OPP_C3, 3)
    act(s2, "p1", { type: "attack", instanceId: emp.instanceId })
    assert(opp.cores === 1, "CB06-034-e2: アタック時コア2個リザーブへ")
    passBothFlash(s2)
    act(s2, "p2", { type: "takeLife" })
    assert(!emp.isRested, "CB06-034-e3: 相手ライフ減少時回復")
}

// ---------------------------------------------------------------------------
// 24. CB06-036 仮面ライダーダークキバ（効果破壊時バーストコア3個回収→召喚・Lv2-3フラッシュソウルコア移動で紫シンボル追加＆バトル終了時破壊）
// ---------------------------------------------------------------------------
{
    // e1: 相手による自分のスピリット破壊後バースト→相手スピリット1体のコア3個までを他の相手スピリット1体へ移動→召喚
    const sB = setup({ phase: "attack" })
    setBurst(sB, "p1", "CB06-036")
    const victim = addSpirit(sB, "p1", D_PURPLE_KAMEN, 1)
    const oppSrc = addSpirit(sB, "p2", D_OPP_C3, 3)
    const oppDst = addSpirit(sB, "p2", D_OPP_C4_BP5000, 4)
    sB.players.p2.hand = [D_OPP_DESTROY_RED]
    act(sB, "p1", { type: "attack", instanceId: victim.instanceId })
    act(sB, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: victim.instanceId })
    assert(sB.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-036"), "CB06-036-e1: 相手破壊バーストで召喚")
    assert(oppSrc.cores === 6 && oppDst.cores === 1, `CB06-036-e1: 相手スピリットから他の相手スピリットへコア3個移動 (src=${oppSrc.cores}, dst=${oppDst.cores})`)

    // e2: Lv2-3 自分アタックステップフラッシュ ソウルコアをアタック中スピリットに置いて紫シンボル追加＆バトル終了時破壊
    const sF = setup({ phase: "attack", soulCore: true })
    const dk = addSpirit(sF, "p1", "CB06-036", 4) // Lv2維持のため4コア（ソウルコア移動後も3コア=Lv2）
    sF.players.p1.soulCore = { zone: "instance", instanceId: dk.instanceId }
    const atk = addSpirit(sF, "p1", D_RED_KAMEN, 1)
    act(sF, "p1", { type: "attack", instanceId: atk.instanceId })
    act(sF, "p2", { type: "pass" })
    act(sF, "p1", { type: "activateAbility", instanceId: dk.instanceId, effectId: "CB06-036-e2" })
    assert(sF.players.p1.soulCore?.zone === "instance" && sF.players.p1.soulCore.instanceId === atk.instanceId, "CB06-036-e2: ソウルコアがアタック中スピリットへ移動")
    assert(combinedSpiritSymbolColors(sF, "p1", atk).includes("purple"), "CB06-036-e2: 紫シンボル追加")
    passBothFlash(sF)
    act(sF, "p2", { type: "takeLife" })
    assert(sF.players.p2.life === 3, `CB06-036-e2: シンボル2つでライフ2減少 (${sF.players.p2.life})`)
    assert(!sF.players.p1.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "CB06-036-e2: バトル終了時にアタックしていたスピリットを破壊")

    // e2 Lv落ちケース（3コア→2コアでLv1に落ちると紫シンボル追加は消えるがバトル終了時破壊は残る）
    const sDrop = setup({ phase: "attack", soulCore: true })
    const dkD = addSpirit(sDrop, "p1", "CB06-036", 3) // ソウルコア移動で2コア=Lv1に落ちる
    sDrop.players.p1.soulCore = { zone: "instance", instanceId: dkD.instanceId }
    const atkD = addSpirit(sDrop, "p1", D_RED_KAMEN, 1)
    act(sDrop, "p1", { type: "attack", instanceId: atkD.instanceId })
    act(sDrop, "p2", { type: "pass" })
    act(sDrop, "p1", { type: "activateAbility", instanceId: dkD.instanceId, effectId: "CB06-036-e2" })
    assert(!combinedSpiritSymbolColors(sDrop, "p1", atkD).includes("purple"), "CB06-036-e2: Lv1に落ちると紫シンボル追加は消える")
    passBothFlash(sDrop)
    act(sDrop, "p2", { type: "takeLife" })
    assert(sDrop.players.p2.life === 4, "CB06-036-e2: シンボル1つでライフ1減少")
    assert(!sDrop.players.p1.field.spirits.some((sp) => sp.instanceId === atkD.instanceId), "CB06-036-e2: Lv1に落ちてもバトル終了時破壊は実行される")
}

// ---------------------------------------------------------------------------
// 25. CB06-037 仮面ライダーエボル コブラフォーム（召喚時2ドロー＋手札6枚以上コア2個除去・Lv2-3バトル中コスト6以下破壊）
// ---------------------------------------------------------------------------
{
    const s = setup()
    s.players.p1.hand = ["CB06-037", D_VANILLA, D_VANILLA, D_VANILLA, D_VANILLA] // 召喚後4+2=6枚
    const opp = addSpirit(s, "p2", D_OPP_C3, 3)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.length === 6, "CB06-037-e1: 召喚時2ドロー")
    assert(opp.cores === 1, "CB06-037-e1: 手札6枚以上なのでコア2個除去")

    // e2: Lv2-3 アタック時（ブロックされたときバトルしているコスト6以下破壊）
    const sA = setup({ phase: "attack" })
    const evol = addSpirit(sA, "p1", "CB06-037", 3) // Lv2
    const oppBlk = addSpirit(sA, "p2", D_OPP_C6_BP7000, 1)
    act(sA, "p1", { type: "attack", instanceId: evol.instanceId })
    passBothFlash(sA)
    act(sA, "p2", { type: "block", instanceId: oppBlk.instanceId })
    assert(sA.players.p2.field.spirits.length === 0, "CB06-037-e2: ブロックしたコスト6以下を破壊")

    // e3: Lv2-3 ブロック時（バトルしているコスト6以下破壊、コスト7は破壊しない）
    const sBlk = setup({ phase: "attack", turn: "p2" })
    const evolB = addSpirit(sBlk, "p1", "CB06-037", 3)
    const oppAtk6 = addSpirit(sBlk, "p2", D_OPP_C6_BP7000, 1)
    act(sBlk, "p2", { type: "attack", instanceId: oppAtk6.instanceId })
    passBothFlash(sBlk)
    act(sBlk, "p1", { type: "block", instanceId: evolB.instanceId })
    assert(sBlk.players.p2.field.spirits.length === 0, "CB06-037-e3: ブロック時にコスト6以下のアタック側を破壊")

    const sBlk7 = setup({ phase: "attack", turn: "p2" })
    const evolB7 = addSpirit(sBlk7, "p1", "CB06-037", 3)
    const oppAtk7 = addSpirit(sBlk7, "p2", D_OPP_C7_BP12000, 1)
    act(sBlk7, "p2", { type: "attack", instanceId: oppAtk7.instanceId })
    passBothFlash(sBlk7)
    act(sBlk7, "p1", { type: "block", instanceId: evolB7.instanceId })
    assert(sBlk7.players.p2.field.spirits.length === 1, "CB06-037-e3(動かない): コスト7は破壊しない")
}

// ---------------------------------------------------------------------------
// 26. CB06-038 仮面ライダーエボル ブラックホールフォーム（召喚時全体コア2個除去＆自ライフ1トラッシュ・バースト不発＆Lv2-3アタック時3個除去消滅でライフ回復）
// ---------------------------------------------------------------------------
{
    const s = setup()
    setBurst(s, "p1", "CB06-005") // 自分ライフ減少バーストが発動しないことを確認
    const o1 = addSpirit(s, "p2", D_OPP_C3, 3)
    const o2 = addSpirit(s, "p2", D_OPP_C4_BP5000, 3)
    s.players.p1.hand = ["CB06-038"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(o1.cores === 1 && o2.cores === 1, "CB06-038-e1: 相手スピリットすべてからコア2個除去")
    assert(s.players.p1.life === 4, "CB06-038-e1: 自分のライフ1個をトラッシュへ")
    assert(s.players.p1.burst === "CB06-005", "CB06-038-e1: 自分のバーストは発動しない")

    // e2: Lv2-3 アタック時 3個除去→消滅したのでソウルコア以外をトラッシュからライフへ
    const s2 = setup({ phase: "attack", soulCore: true })
    const bh = addSpirit(s2, "p1", "CB06-038", 3) // Lv2
    addSpirit(s2, "p2", D_OPP_C3, 2)
    s2.players.p1.life = 3
    s2.players.p1.trashCores = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    act(s2, "p1", { type: "attack", instanceId: bh.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "CB06-038-e2: コア3個除去で消滅")
    assert(s2.players.p1.life === 4, "CB06-038-e2: 消滅したのでトラッシュのコア1個をライフへ")
}

// ---------------------------------------------------------------------------
// 27. CB06-042 仮面ライダーディエンド（召喚時BP8000以下破壊→1ドロー・Lv2自ターンフラッシュ自身デッキ下→手札/トラッシュからホースオルフェノク疾走態召喚）
// ---------------------------------------------------------------------------
{
    const s = setup()
    addSpirit(s, "p2", D_OPP_C6_BP7000, 1)
    s.players.p1.hand = ["CB06-042"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0, "CB06-042-e1: BP8000以下破壊")
    assert(s.players.p1.hand.length === 1, "CB06-042-e1: 破壊したので1ドロー")

    // e2: Lv2 自分ターンフラッシュ 自身をデッキ下へ→トラッシュからホースオルフェノク 疾走態をコスト1召喚
    const s2 = setup({ phase: "attack" })
    const diend = addSpirit(s2, "p1", "CB06-042", 3) // Lv2 (3コア)
    const atk = addSpirit(s2, "p1", D_VANILLA, 1)
    s2.players.p1.trashCards = [D_HORSE_SPRINT]
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: diend.instanceId, effectId: "CB06-042-e2" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-042"), "CB06-042-e2: 自身をデッキ下へ戻す")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_HORSE_SPRINT), "CB06-042-e2: トラッシュからホースオルフェノク 疾走態を召喚")
}

// ---------------------------------------------------------------------------
// 28. CB06-044 仮面ライダーW サイクロンアクセルエクストリーム（召喚時コア+1＆相手手札5枚以上トラッシュ+1・Lv2最初のアタック回復）
// ---------------------------------------------------------------------------
{
    const s = setup()
    s.players.p2.hand = [D_VANILLA, D_VANILLA, D_VANILLA, D_VANILLA, D_VANILLA]
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p1.hand = ["CB06-044"]
    const cost44 = CARD_DB.get("CB06-044")!.cost
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.trashCores === cost44 + 1, `CB06-044-e1: 相手手札5枚以上なので召喚コストに加えボイドからコア1個をトラッシュへ (${s.players.p1.trashCores})`)

    // e2: Lv2 ターン最初のアタックで回復、2回目は回復しない
    const s2 = setup({ phase: "attack" })
    const cae = addSpirit(s2, "p1", "CB06-044", 3) // Lv2
    act(s2, "p1", { type: "attack", instanceId: cae.instanceId })
    assert(!cae.isRested, "CB06-044-e2: 最初のバトルなので回復")
    passBothFlash(s2)
    act(s2, "p2", { type: "takeLife" })
    act(s2, "p1", { type: "attack", instanceId: cae.instanceId })
    assert(cae.isRested, "CB06-044-e2: 2回目のバトルでは回復しない")
}

// ---------------------------------------------------------------------------
// 29. CB06-045 仮面ライダーW サイクロンジョーカーゴールドエクストリーム（煌臨・W煌臨時ソウルコア回収・Lv2バトルフラッシュ重疲労ペイで回復）
// ---------------------------------------------------------------------------
{
    // e1 & e2: 仮面ライダーWに煌臨するとトラッシュのソウルコアを自身に置く
    const sK = setup({ phase: "attack", soulCore: true })
    const baseW = addSpirit(sK, "p1", D_W, 2)
    const atk = addSpirit(sK, "p1", D_RED_KAMEN, 1)
    sK.players.p1.hand = ["CB06-045"]
    sK.players.p1.soulCore = { zone: "reserve" }
    act(sK, "p1", { type: "attack", instanceId: atk.instanceId })
    act(sK, "p2", { type: "pass" })
    act(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseW.instanceId })
    const cjgx = sK.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-045")!
    assert(cjgx !== undefined, "CB06-045-e1: 仮面コスト3以上に煌臨")
    const scAfter = sK.players.p1.soulCore as { zone: string; instanceId?: string } | null
    assert(scAfter?.zone === "instance" && scAfter.instanceId === cjgx.instanceId, "CB06-045-e2: Wに煌臨したのでソウルコアを自身へ戻す")

    // e3: Lv2 バトル中フラッシュ 相手スピリット1体を重疲労させることで自身回復（ターン1）
    // (a) 回復状態の相手スピリットを重疲労させて回復
    const sE3 = setup({ phase: "attack" })
    const gx = addSpirit(sE3, "p1", "CB06-045", 4) // Lv2 (4コア)
    const opp1 = addSpirit(sE3, "p2", D_OPP_C3, 1, false)
    act(sE3, "p1", { type: "attack", instanceId: gx.instanceId })
    act(sE3, "p2", { type: "pass" })
    assert(activatableAbilities(sE3, "p1", gx).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3: 重疲労対象がいれば起動ボタンが出る")
    act(sE3, "p1", { type: "activateAbility", instanceId: gx.instanceId, effectId: "CB06-045-e3" })
    assert(opp1.isRested && opp1.heavyRested === true, "CB06-045-e3: 相手スピリットを重疲労させた")
    assert(!gx.isRested, "CB06-045-e3: 自身が回復")
    // ターン2回目は不可＆ボタンも消える
    assert(!activatableAbilities(sE3, "p1", gx).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3: ターン1回済みでボタンが出ない")
    assert(handleAction(sE3, "p1", { type: "activateAbility", instanceId: gx.instanceId, effectId: "CB06-045-e3" }) !== null, "CB06-045-e3: ターン2回目は不可")

    // (b) 疲労状態の相手スピリットも重疲労の対象にできる（既存の heavyExhaust 仕様通り）
    const sRest = setup({ phase: "attack" })
    const gxR = addSpirit(sRest, "p1", "CB06-045", 4)
    const oppRest = addSpirit(sRest, "p2", D_OPP_C3, 1, true)
    act(sRest, "p1", { type: "attack", instanceId: gxR.instanceId })
    act(sRest, "p2", { type: "pass" })
    assert(activatableAbilities(sRest, "p1", gxR).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3: 疲労相手でもボタンが出る")
    act(sRest, "p1", { type: "activateAbility", instanceId: gxR.instanceId, effectId: "CB06-045-e3" })
    assert(oppRest.heavyRested === true && !gxR.isRested, "CB06-045-e3: 疲労相手を重疲労させて回復")

    // (c) 耐性持ち（重装甲：緑）しかいないときは使えず、ボタンも出ない
    const sImm = setup({ phase: "attack" })
    const gxI = addSpirit(sImm, "p1", "CB06-045", 4)
    addSpirit(sImm, "p2", D_OPP_IMMUNE_GREEN, 1)
    act(sImm, "p1", { type: "attack", instanceId: gxI.instanceId })
    act(sImm, "p2", { type: "pass" })
    assert(!activatableAbilities(sImm, "p1", gxI).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3(動かない): 耐性持ちしかいないときはボタンが出ない")
    assert(handleAction(sImm, "p1", { type: "activateAbility", instanceId: gxI.instanceId, effectId: "CB06-045-e3" }) !== null, "CB06-045-e3(動かない): 耐性持ちしかいないときは起動不可")

    // (d) すでに重疲労の相手しかいないときも使えず、ボタンも出ない
    const sHeavy = setup({ phase: "attack" })
    const gxH = addSpirit(sHeavy, "p1", "CB06-045", 4)
    const oppH = addSpirit(sHeavy, "p2", D_OPP_C3, 1, true)
    oppH.heavyRested = true
    act(sHeavy, "p1", { type: "attack", instanceId: gxH.instanceId })
    act(sHeavy, "p2", { type: "pass" })
    assert(!activatableAbilities(sHeavy, "p1", gxH).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3(動かない): すでに重疲労しかいないときはボタンが出ない")
    assert(handleAction(sHeavy, "p1", { type: "activateAbility", instanceId: gxH.instanceId, effectId: "CB06-045-e3" }) !== null, "CB06-045-e3(動かない): すでに重疲労しかいないときは起動不可")

    // (e) 疲労しない効果持ちしかいないときも使えず、ボタンも出ない
    const sNoEx = setup({ phase: "attack" })
    const gxN = addSpirit(sNoEx, "p1", "CB06-045", 4)
    addSpirit(sNoEx, "p2", D_OPP_NO_EXHAUST, 1)
    act(sNoEx, "p1", { type: "attack", instanceId: gxN.instanceId })
    act(sNoEx, "p2", { type: "pass" })
    assert(!activatableAbilities(sNoEx, "p1", gxN).some((a) => a.effectId === "CB06-045-e3"), "CB06-045-e3(動かない): 疲労不可しかいないときはボタンが出ない")
    assert(handleAction(sNoEx, "p1", { type: "activateAbility", instanceId: gxN.instanceId, effectId: "CB06-045-e3" }) !== null, "CB06-045-e3(動かない): 疲労不可しかいないときは起動不可")
}

// ---------------------------------------------------------------------------
// 30. CB06-046 仮面ライダーエグゼイド アクションゲーマー レベル1（相手破壊時2枚オープン・ゲーマー1枚回収）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack", p1Deck: [D_GAMER, D_VANILLA, D_OPP_C3] })
    const ex = addSpirit(s, "p1", "CB06-046", 1)
    s.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s, "p1", { type: "attack", instanceId: ex.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: ex.instanceId })
    assert(s.players.p1.hand.includes(D_GAMER), "CB06-046-e1: 破壊時にゲーマーを手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB06-046-e1: 残りはトラッシュへ")
}

summary()
