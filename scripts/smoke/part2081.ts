// smoke パート2081（CB05 u03 22枚：data/cards/CB05-u03.json）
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
import { attachBrave } from "../../server/src/logic/brave"
import { validateBlock } from "../../server/src/logic/RuleValidator"
import { canBlock } from "../../shared/block"
import { effectiveBp } from "../../shared/rules/bp"
import { instColors } from "../../shared/rules/level"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { deckCopyLimit } from "../../shared/deckLimit"

// テスト用ダミーカード
const D_VANILLA = "ZTEST2081-VANILLA"
const D_KYUKYOKU = "ZTEST2081-KYUKYOKU"
const D_WHITE_KAN = "ZTEST2081-WHITE-KAN"
const D_YELLOW_KAN = "ZTEST2081-YELLOW-KAN"
const D_BLUE_KAN = "ZTEST2081-BLUE-KAN"
const D_YELLOW_SEI = "ZTEST2081-YELLOW-SEI"
const D_GREEN_SEI = "ZTEST2081-GREEN-SEI"
const D_BLUE_SEI = "ZTEST2081-BLUE-SEI"
const D_ARMOR = "ZTEST2081-ARMOR"
const D_HYOSEI = "ZTEST2081-HYOSEI"
const D_SENKI = "ZTEST2081-SENKI"
const D_OPP_C3 = "ZTEST2081-OPP-C3"
const D_OPP_C4 = "ZTEST2081-OPP-C4"
const D_OPP_C6 = "ZTEST2081-OPP-C6"
const D_OPP_C7 = "ZTEST2081-OPP-C7"
const D_OPP_C9 = "ZTEST2081-OPP-C9"
const D_OPP_ULT = "ZTEST2081-OPP-ULT"
const D_OPP_NEXUS = "ZTEST2081-OPP-NEXUS"
const D_OPP_BRAVE4 = "ZTEST2081-OPP-BRAVE4"
const D_OPP_SUMMON_DRAW = "ZTEST2081-OPP-SUMMON-DRAW"
const D_OPP_DESTROY_RED = "ZTEST2081-OPP-DESTROY-RED"
const D_OPP_DESTROY_ALL = "ZTEST2081-OPP-DESTROY-ALL"
const D_OPP_DESTROY_GREEN = "ZTEST2081-OPP-DESTROY-GREEN"
const D_OPP_VANISH_MAGIC = "ZTEST2081-OPP-VANISH-MAGIC"
const D_OPP_BURST_DRAW = "ZTEST2081-OPP-BURST-DRAW"
const D_DIABOROMON = "ZTEST2081-DIABOROMON"
const D_ARMAGEDDEMON = "ZTEST2081-ARMAGEDDEMON"
const D_INFERMON = "ZTEST2081-INFERMON"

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
        mkSpirit(D_VANILLA, "テストバニラ", ["red"], 2, ["地竜"], 2000),
        mkSpirit(D_KYUKYOKU, "テスト究極体", ["white"], 7, ["究極体"], 8000),
        mkSpirit(D_WHITE_KAN, "テスト白完全体", ["white"], 6, ["完全体"], 6000),
        mkSpirit(D_YELLOW_KAN, "テスト黄完全体", ["yellow"], 6, ["完全体"], 6000),
        mkSpirit(D_BLUE_KAN, "テスト青完全体", ["blue"], 6, ["完全体"], 6000),
        mkSpirit(D_YELLOW_SEI, "テスト黄成熟期", ["yellow"], 4, ["成熟期"], 4000),
        mkSpirit(D_GREEN_SEI, "テスト緑成熟期", ["green"], 4, ["成熟期"], 4000),
        mkSpirit(D_BLUE_SEI, "テスト青成熟期", ["blue"], 4, ["成熟期"], 4000),
        mkSpirit(D_ARMOR, "テストアーマー体", ["yellow"], 5, ["アーマー体"], 5000),
        mkSpirit(D_HYOSEI, "テスト漂精", ["yellow"], 3, ["漂精"], 3000),
        mkSpirit(D_SENKI, "テスト戦騎", ["white"], 4, ["戦騎"], 4000),
        mkSpirit(D_OPP_C3, "相手コスト3", ["red"], 3, ["地竜"], 3000),
        mkSpirit(D_OPP_C4, "相手コスト4", ["red"], 4, ["地竜"], 5000),
        mkSpirit(D_OPP_C6, "相手コスト6", ["red"], 6, ["地竜"], 6000),
        mkSpirit(D_OPP_C7, "相手コスト7", ["red"], 7, ["地竜"], 7000),
        mkSpirit(D_OPP_C9, "相手コスト9", ["red"], 9, ["地竜"], 9000),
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
            cardId: D_OPP_DESTROY_RED,
            name: "赤破壊マジック",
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
                    id: `${D_OPP_DESTROY_RED}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: D_OPP_DESTROY_ALL,
            name: "赤全体破壊マジック",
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
                    id: `${D_OPP_DESTROY_ALL}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1, all: true },
                },
            ],
        },
        {
            cardId: D_OPP_DESTROY_GREEN,
            name: "緑破壊マジック",
            type: "magic",
            colors: ["green"],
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
                    id: `${D_OPP_DESTROY_GREEN}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: D_OPP_VANISH_MAGIC,
            name: "相手消滅マジック",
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
                    id: `${D_OPP_VANISH_MAGIC}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: {
                        type: "removeCores",
                        side: "opponent",
                        from: ["spirit"],
                        to: "reserve",
                        target: "one",
                        count: 2,
                    },
                },
            ],
        },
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
        mkSpirit(D_DIABOROMON, "ディアボロモン", ["purple"], 8, ["究極体"], 10000, [
            {
                id: `${D_DIABOROMON}-e1`,
                kind: "kourin",
                from: ["hand"],
                kourinKind: "normal",
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { color: "purple", cost: { min: 6 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ]),
        mkSpirit(D_ARMAGEDDEMON, "アーマゲモン", ["purple"], 10, ["究極体"], 15000),
        mkSpirit(D_INFERMON, "インフェルモン", ["purple"], 5, ["完全体"], 6000),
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

console.log("=== パート2081：CB05 u03 22枚 ===")

// ---------------------------------------------------------------------------
// 1. CB05-029 ハックモン（召喚時5枚オープン＆究極体煌臨時にコア3個）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_KYUKYOKU, "CB05-X02", D_VANILLA, D_OPP_C3, D_OPP_C4, D_OPP_C6], soulCore: true })
    s.players.p1.hand = ["CB05-029"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(s.players.p1.hand.includes(D_KYUKYOKU), "CB05-029-e1: 究極体スピリットを手札に加える")
    assert(s.players.p1.hand.includes("CB05-X02"), "CB05-029-e1: ジエスモンを手札に加える")
    assert(s.players.p1.trashCards.length === 0, "CB05-029-e1: 残りは破棄ではなくデッキ下へ")
    assert(s.players.p1.deck.length === 4, "CB05-029-e1: デッキは残り1+戻した3=4枚")

    // e2: Lv2 ハックモンに究極体（ジエスモン CB05-X02）を自分のメインステップに煌臨
    const huck = s.players.p1.field.spirits[0]!
    const other = addSpirit(s, "p1", D_VANILLA, 1)
    const beforeTotal = huck.cores + other.cores
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["CB05-X02"]
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: huck.instanceId })
    const afterTotal = s.players.p1.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
    assert(afterTotal === beforeTotal + 3, `CB05-029-e2: ボイドからコア3個追加 (${beforeTotal} -> ${afterTotal})`)
}

// ---------------------------------------------------------------------------
// 2. CB05-031 ゴーレモン（重装甲：緑/黄＆超進化：白）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const golem = addSpirit(s, "p1", "CB05-031", 1)
    act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    s.players.p2.hand = [D_OPP_DESTROY_GREEN, D_OPP_DESTROY_RED]
    const greenErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(greenErr !== null && s.players.p1.field.spirits.includes(golem), "CB05-031-e1: 重装甲：緑で緑マジックの効果を受けない")
    act(s, "p2", { type: "castMagic", handIndex: 1, timing: "flash" })
    assert(!s.players.p1.field.spirits.includes(golem), "CB05-031-e1: 赤マジックの効果は受けて破壊される")

    const s2 = setup({ phase: "attack" })
    const golem2 = addSpirit(s2, "p1", "CB05-031", 3)
    s2.players.p1.hand = [D_WHITE_KAN]
    act(s2, "p1", { type: "attack", instanceId: golem2.instanceId })
    assert(s2.players.p1.hand.includes("CB05-031"), "CB05-031-e2: ゴーレモンが手札に戻る")
    assert(
        s2.players.p1.field.spirits.some((sp) => sp.cardId === D_WHITE_KAN && sp.summonedBy === "choshinka"),
        "CB05-031-e2: 白の完全体が超進化で召喚される",
    )
}

// ---------------------------------------------------------------------------
// 3. CB05-032 サンダーボールモン（召喚時バウンス→コア+1＆超進化：白）
// ---------------------------------------------------------------------------
{
    const s = setup()
    addSpirit(s, "p2", D_OPP_C3, 1)
    s.players.p1.hand = ["CB05-032"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(D_OPP_C3), "CB05-032-e1: 相手スピリットを手札に戻す")
    const tb = s.players.p1.field.spirits[0]!
    assert(tb.cores === 2, `CB05-032-e1: 戻したので自身にコア+1 (${tb.cores})`)

    // 相手0体のときはコアが増えない
    const s2 = setup()
    s2.players.p1.hand = ["CB05-032"]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.field.spirits[0]!.cores === 1, "CB05-032-e1: 戻していないのでコアは増えない")

    // e2: Lv2 超進化：白
    tb.cores = 3
    s.phase = "attack"
    s.players.p1.hand = [D_WHITE_KAN]
    act(s, "p1", { type: "attack", instanceId: tb.instanceId })
    assert(s.players.p1.hand.includes("CB05-032"), "CB05-032-e2: サンダーボールモンが手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_WHITE_KAN), "CB05-032-e2: 白の完全体を召喚")
}

// ---------------------------------------------------------------------------
// 4. CB05-033 ナノモン（召喚/アタック時バウンス、破壊時コア+1残留、エンド時回復）
// ---------------------------------------------------------------------------
{
    const s = setup()
    addUlt(s, "p2", D_OPP_ULT, 1)
    s.players.p1.hand = ["CB05-033"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(s.players.p2.hand.includes(D_OPP_ULT), "CB05-033-e1a: 召喚時でアルティメットを手札に戻す")

    // e1b: アタック時バウンス
    const nano = s.players.p1.field.spirits[0]!
    addSpirit(s, "p2", D_OPP_C3, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: nano.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "CB05-033-e1b: アタック時で相手スピリットを手札に戻す")

    // e2: 相手による破壊時→ボイドからコア1個置いて疲労状態で残る
    s.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    const nanoAfter = s.players.p1.field.spirits.find((sp) => sp.instanceId === nano.instanceId)
    assert(nanoAfter !== undefined && nanoAfter.isRested, "CB05-033-e2: ナノモンが疲労状態で残る")
    assert(nanoAfter!.cores === 3, `CB05-033-e2: ボイドからコア+1 (2 -> ${nanoAfter!.cores})`)
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // e3: 自分のエンドステップで自分のスピリット1体を回復
    act(s, "p1", { type: "endTurn" })
    assert(!nanoAfter!.isRested, "CB05-033-e3: 自分のエンドステップでナノモンが回復する")
}

// ---------------------------------------------------------------------------
// 5. CB05-034 ナイトモン（召喚時後バースト、召喚時コスト5以下3体戻し、疲労ブロック）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2" })
    s.players.p1.burst = "CB05-034"
    s.players.p1.burstSet = true
    addSpirit(s, "p2", D_OPP_C3, 1)
    addSpirit(s, "p2", D_OPP_C4, 1)
    addSpirit(s, "p2", D_OPP_C6, 1)
    s.players.p2.hand = [D_OPP_SUMMON_DRAW]
    act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    const knight = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-034")
    assert(knight !== undefined, "CB05-034-e1: 相手の召喚時発揮後バーストで無償召喚")
    assert(
        s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_C6,
        "CB05-034-e2: コスト5以下の相手3体を手札に戻し、コスト6だけ残る",
    )

    // e3: Lv2 相手のアタックステップで疲労状態ブロック可
    knight!.cores = 3
    knight!.isRested = true
    s.phase = "attack"
    const p2Atk = s.players.p2.field.spirits[0]!
    act(s, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    passBothFlash(s)
    assert(canBlock(s, "p1", knight!, "p2", p2Atk) === null, "CB05-034-e3: Lv2 疲労状態でブロック可能")
}

// ---------------------------------------------------------------------------
// 6. CB05-035 エレキモン（召喚時2枚オープン＆進化：黄）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_HYOSEI, D_VANILLA, D_OPP_C3] })
    s.players.p1.hand = ["CB05-035"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(s.players.p1.hand.includes(D_HYOSEI), "CB05-035-e1: 漂精スピリットを手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-035-e1: 残ったカードは破棄")

    // e2: Lv2 進化：黄
    s.players.p1.hand = [D_YELLOW_SEI]
    act(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.hand.includes("CB05-035"), "CB05-035-e2: エレキモンが手札に戻る")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === D_YELLOW_SEI && sp.summonedBy === "shinka"),
        "CB05-035-e2: 黄の成熟期が進化で召喚される",
    )
}

// ---------------------------------------------------------------------------
// 7. CB05-036 アルマジモン（召喚時3枚オープン＋2コスト召喚＆進化：黄）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_YELLOW_SEI, D_ARMOR, D_VANILLA, D_OPP_C3] })
    s.players.p1.hand = ["CB05-036"]
    const resBefore = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(s.players.p1.hand.includes(D_ARMOR), "CB05-036-e1: アーマー体を手札に加える")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-036-e1: 残ったカードは破棄")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_YELLOW_SEI), "CB05-036-e1: 黄成熟期を2コスト支払って召喚")
    assert(s.players.p1.reserve < resBefore - 6, "CB05-036-e1: 2コスト支払いが消費されている")

    // e2: Lv2 進化：黄
    s.players.p1.hand = [D_YELLOW_SEI]
    act(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.hand.includes("CB05-036"), "CB05-036-e2: アルマジモンが手札に戻る")
}

// ---------------------------------------------------------------------------
// 8. CB05-037 アンキロモン（成熟期破壊耐性＆超進化：黄）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const anky = addSpirit(s, "p1", "CB05-037", 2)
    const sei = addSpirit(s, "p1", D_YELLOW_SEI, 1)
    const van = addSpirit(s, "p1", D_VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: van.instanceId })
    s.players.p2.hand = [D_OPP_DESTROY_ALL]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === anky.instanceId), "CB05-037-e1: アンキロモンは破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sei.instanceId), "CB05-037-e1: 成熟期は相手の効果で破壊されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === van.instanceId), "CB05-037-e1: 非成熟期は破壊される")

    // e2: Lv2 超進化：黄
    const s2 = setup({ phase: "attack" })
    const a2 = addSpirit(s2, "p1", "CB05-037", 2)
    s2.players.p1.hand = [D_YELLOW_KAN]
    act(s2, "p1", { type: "attack", instanceId: a2.instanceId })
    assert(s2.players.p1.hand.includes("CB05-037"), "CB05-037-e2: アンキロモンが手札に戻る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_YELLOW_KAN), "CB05-037-e2: 黄の完全体を召喚")
}

// ---------------------------------------------------------------------------
// 9. CB05-038 ケンタルモン（破壊後バーストBP-5000＆0破壊＆召喚、超進化：黄）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2", phase: "attack" })
    s.players.p1.burst = "CB05-038"
    s.players.p1.burstSet = true
    addSpirit(s, "p1", D_VANILLA, 1)
    addSpirit(s, "p2", D_OPP_C4, 1) // BP5000 -> 破壊
    const p2Atk = addSpirit(s, "p2", D_OPP_C6, 1) // BP6000 -> 1000で生存
    act(s, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    act(s, "p1", { type: "pass" })
    s.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB05-038"), "CB05-038-e1: 破壊後バーストでケンタルモン無償召喚")
    assert(
        s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_C6,
        "CB05-038-e1: BP5000以下は破壊され、BP6000は生存",
    )

    // e2: Lv2 超進化：黄
    const s2 = setup({ phase: "attack" })
    const k = addSpirit(s2, "p1", "CB05-038", 3)
    s2.players.p1.hand = [D_YELLOW_KAN]
    act(s2, "p1", { type: "attack", instanceId: k.instanceId })
    assert(s2.players.p1.hand.includes("CB05-038"), "CB05-038-e2: ケンタルモンが手札に戻る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_YELLOW_KAN), "CB05-038-e2: 黄の完全体を召喚")
}

// ---------------------------------------------------------------------------
// 10. CB05-042 ヒポグリフォモン（コア2個以下からブロックされない＆聖命）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const hippo = addSpirit(s, "p1", "CB05-042", 2) // Lv2
    const opp2 = addSpirit(s, "p2", D_OPP_C3, 2)
    const opp3 = addSpirit(s, "p2", D_OPP_C4, 3)
    act(s, "p1", { type: "attack", instanceId: hippo.instanceId })
    passBothFlash(s)
    assert(canBlock(s, "p2", opp2, "p1", hippo) !== null, "CB05-042-e1: コア2個の相手スピリットはブロック不可")
    assert(canBlock(s, "p2", opp3, "p1", hippo) === null, "CB05-042-e1: コア3個の相手スピリットはブロック可能")
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, "CB05-042-e2: 相手ライフが1減る")
    assert(s.players.p1.life === 6, `CB05-042-e2: 【聖命】でボイドからライフ+1 (${s.players.p1.life})`)
}

// ---------------------------------------------------------------------------
// 11. CB05-045 ギザモン（色とシンボル緑扱い＆進化：緑/青）
// ---------------------------------------------------------------------------
{
    const s = setup()
    s.players.p1.hand = ["CB05-045"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    const giza = s.players.p1.field.spirits[0]!
    assert(instColors(giza).includes("green"), "CB05-045-e1: 緑としても扱う")
    assert(combinedSpiritSymbolColors(s, "p1", giza).includes("green"), "CB05-045-e1: 緑シンボルとしても扱う")

    s.players.p1.hand = [D_GREEN_SEI]
    act(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.hand.includes("CB05-045"), "CB05-045-e2: ギザモンが手札に戻る")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === D_GREEN_SEI && sp.summonedBy === "shinka"),
        "CB05-045-e2: 緑の成熟期が進化で召喚される",
    )
}

// ---------------------------------------------------------------------------
// 12. CB05-046 ブイモン（召喚時2枚オープン＋2コスト緑成熟期召喚＆進化：青）
// ---------------------------------------------------------------------------
{
    const s = setup({ p1Deck: [D_GREEN_SEI, D_VANILLA, D_OPP_C3] })
    s.players.p1.hand = ["CB05-046"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB05-046-e1: 残りは破棄")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_GREEN_SEI), "CB05-046-e1: 緑成熟期を2コスト支払って召喚")

    s.players.p1.hand = [D_BLUE_SEI]
    act(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.hand.includes("CB05-046"), "CB05-046-e2: ブイモンが手札に戻る")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === D_BLUE_SEI && sp.summonedBy === "shinka"),
        "CB05-046-e2: 青の成熟期が進化で召喚される",
    )
}

// ---------------------------------------------------------------------------
// 13. CB05-047 エクスブイモン（召喚時2ドロー2破棄／進化時1破棄＆超進化：青）
// ---------------------------------------------------------------------------
{
    const s1 = setup()
    s1.players.p1.hand = ["CB05-047"]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.trashCards.length === 2, `CB05-047-e1(通常): 手札2枚破棄 (${s1.players.p1.trashCards.length})`)
    assert(s1.players.p1.hand.length === 0, "CB05-047-e1(通常): 手札は0枚")

    const s2 = setup()
    addSpirit(s2, "p1", "CB05-046", 3) // ブイモンLv2
    s2.players.p1.hand = ["CB05-047"]
    act(s2, "p1", { type: "nextPhase" }) // 進化：青でエクスブイモン召喚
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB05-047"), "CB05-047-e1(進化): エクスブイモン召喚")
    assert(s2.players.p1.trashCards.length === 1, `CB05-047-e1(進化): 破棄が-1枚されて1枚のみ (${s2.players.p1.trashCards.length})`)

    const xv = s2.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-047")!
    xv.cores = 3
    s2.players.p1.hand = [D_BLUE_KAN]
    act(s2, "p1", { type: "attack", instanceId: xv.instanceId })
    assert(s2.players.p1.hand.includes("CB05-047"), "CB05-047-e2: エクスブイモンが手札に戻る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === D_BLUE_KAN), "CB05-047-e2: 青の完全体を召喚")
}

// ---------------------------------------------------------------------------
// 14. CB05-048 シェルモン（超進化：青＆Lv2アタック時コスト3以下2体破壊）
// ---------------------------------------------------------------------------
{
    const s1 = setup({ phase: "attack" })
    const sh1 = addSpirit(s1, "p1", "CB05-048", 1)
    s1.players.p1.hand = [D_BLUE_KAN]
    act(s1, "p1", { type: "attack", instanceId: sh1.instanceId })
    assert(s1.players.p1.hand.includes("CB05-048"), "CB05-048-e1: シェルモンが手札に戻る")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === D_BLUE_KAN), "CB05-048-e1: 青の完全体を召喚")

    const s2 = setup({ phase: "attack" })
    const sh2 = addSpirit(s2, "p1", "CB05-048", 3)
    addSpirit(s2, "p2", D_OPP_C3, 1)
    addSpirit(s2, "p2", D_OPP_C3, 1)
    addSpirit(s2, "p2", D_OPP_C4, 1)
    act(s2, "p1", { type: "attack", instanceId: sh2.instanceId })
    assert(
        s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.cardId === D_OPP_C4,
        "CB05-048-e2: コスト3以下の2体を破壊しコスト4は残る",
    )
}

// ---------------------------------------------------------------------------
// 15. CB05-050 ダゴモン（召喚時後バースト、召喚時持ち破壊、リザーブ2個トラッシュブロック条件）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2" })
    s.players.p1.burst = "CB05-050"
    s.players.p1.burstSet = true
    addSpirit(s, "p2", D_OPP_C4, 1)
    s.players.p2.hand = [D_OPP_SUMMON_DRAW]
    act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    const dago = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-050")
    assert(dago !== undefined, "CB05-050-e1: 召喚時後バーストでダゴモン召喚")
    assert(
        s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_C4,
        "CB05-050-e2: 召喚時効果持ちの相手スピリットを破壊し、持たない相手は残る",
    )

    s.turnPlayer = "p1"
    s.phase = "attack"
    dago!.cores = 3
    s.players.p2.reserve = 1
    act(s, "p1", { type: "attack", instanceId: dago!.instanceId })
    passBothFlash(s)
    const oppBlocker = s.players.p2.field.spirits[0]!
    assert(validateBlock(s, "p2", oppBlocker.instanceId) !== null, "CB05-050-e3: リザーブ1個ではブロック不可")
    s.players.p2.reserve = 2
    assert(validateBlock(s, "p2", oppBlocker.instanceId) === null, "CB05-050-e3: リザーブ2個ならブロック可能")
    act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(s.players.p2.reserve === 0, "CB05-050-e3: ブロック時にリザーブから2個トラッシュへ")
}

// ---------------------------------------------------------------------------
// 16. CB05-051 オロチモン（召喚時ブレイヴ無視コスト8以下全疲労＆アタック時コスト8以下破壊）
// ---------------------------------------------------------------------------
{
    const s = setup()
    const combined = addSpirit(s, "p2", D_OPP_C7, 1)
    attachBrave(s, "p2", combined, createInstance(D_OPP_BRAVE4, s.turn, 0))
    const c9 = addSpirit(s, "p2", D_OPP_C9, 1)
    s.players.p1.hand = ["CB05-051"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 4 })
    assert(combined.isRested, "CB05-051-e1: ブレイヴのコストを無視してコスト7スピリットを疲労")
    assert(!c9.isRested, "CB05-051-e1: 素コスト9は疲労しない")

    const oro = s.players.p1.field.spirits[0]!
    addSpirit(s, "p2", D_OPP_C6, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: oro.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === D_OPP_C6), "CB05-051-e2: コスト8以下の相手を破壊")
}

// ---------------------------------------------------------------------------
// 17. CB05-052 インペリアルドラモン ドラゴンモード（チェンジ＆緑/青アタック時バースト封じ付与）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    const kan = addSpirit(s, "p1", D_BLUE_KAN, 3, true)
    const oppUlt = addUlt(s, "p2", D_OPP_ULT, 1)
    const van = addSpirit(s, "p1", D_VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: van.instanceId })
    act(s, "p2", { type: "pass" })
    s.players.p1.hand = ["CB05-052"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-052-e1" })
    assert(oppUlt.isRested, "CB05-052-e1: 相手アルティメットを疲労")
    const dm = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-052")
    assert(dm !== undefined && !dm.isRested, "CB05-052-e1: 回復状態で入れ替わる")
    assert(s.players.p1.hand.includes(D_BLUE_KAN), "CB05-052-e1: 完全体が手札に戻る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === D_BLUE_KAN), "CB05-052-e1: 元の完全体は場から離れる")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // e2: Lv2 フラッシュ『アタック時』1コストで緑/青すべてにアタック時バースト封じ付与（Q13224/Q13225）
    dm!.cores = 3
    act(s, "p1", { type: "attack", instanceId: dm!.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: dm!.instanceId, effectId: "CB05-052-e2" })
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // Q13224 & Q13225: ドラゴンモードを場から離し、新たな青スピリットを場に出してアタックしてもバースト封じが効く
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== dm!.instanceId)
    const newBlue = addSpirit(s, "p1", D_BLUE_SEI, 1)
    s.players.p2.burst = D_OPP_BURST_DRAW
    s.players.p2.burstSet = true
    const p2HandBefore = s.players.p2.hand.length
    act(s, "p1", { type: "attack", instanceId: newBlue.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.burstSet, "CB05-052-e2(Q13224/Q13225): 相手バーストは発動せずセットのまま")
    assert(s.players.p2.hand.length === p2HandBefore, "CB05-052-e2: バーストドローが起きていない")
}

// ---------------------------------------------------------------------------
// 18. CB05-053 クラモン（何枚でも可、消滅/破壊時1枚オープン、Lv3煌臨条件書き換え）
// ---------------------------------------------------------------------------
{
    assert(deckCopyLimit(CARD_DB.get("CB05-053")!) === Infinity, "CB05-053-e1: デッキに何枚でも入れられる")

    // e2a: 相手による破壊時 → クラモンをめくってコスト支払い召喚
    const s1 = setup({ phase: "attack", p1Deck: ["CB05-053", D_VANILLA] })
    const k1 = addSpirit(s1, "p1", "CB05-053", 1)
    act(s1, "p1", { type: "attack", instanceId: k1.instanceId })
    s1.players.p2.hand = [D_OPP_DESTROY_RED]
    act(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "CB05-053"), "CB05-053-e2a: 破壊時めくったクラモンを召喚")

    // e2b: 相手による消滅時 → アーマゲモンをめくって手札に加える
    const s2 = setup({ phase: "attack", p1Deck: [D_ARMAGEDDEMON, D_VANILLA] })
    const k2 = addSpirit(s2, "p1", "CB05-053", 1)
    act(s2, "p1", { type: "attack", instanceId: k2.instanceId })
    s2.players.p2.hand = [D_OPP_VANISH_MAGIC]
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.hand.includes(D_ARMAGEDDEMON), "CB05-053-e2b: 消滅時めくったアーマゲモンを手札に加える")

    // e3a & e3b: Lv3 ディアボロモンの煌臨条件をインフェルモン/クラモンに書き換え
    const s3 = setup({ phase: "attack", soulCore: true })
    const k3 = addSpirit(s3, "p1", "CB05-053", 6) // Lv3
    const inf = addSpirit(s3, "p1", D_INFERMON, 1)
    act(s3, "p1", { type: "attack", instanceId: inf.instanceId })
    act(s3, "p2", { type: "pass" })
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand = [D_DIABOROMON]
    act(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: inf.instanceId })
    assert(inf.cardId === D_DIABOROMON, "CB05-053-e3a: インフェルモンにディアボロモン煌臨成功")

    act(s3, "p2", { type: "pass" })
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand = [D_DIABOROMON]
    act(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: k3.instanceId })
    assert(k3.cardId === D_DIABOROMON, "CB05-053-e3b: クラモンにディアボロモン煌臨成功")
}

// ---------------------------------------------------------------------------
// 19. CB05-058 サンクチュアリバインド（相手スピリットアタック不可＆アーマー体でBP-5000非破壊）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2", phase: "attack" })
    addSpirit(s, "p1", D_ARMOR, 1)
    const opp1 = addSpirit(s, "p2", D_OPP_C3, 1) // BP3000 -> BP0だが破壊されない（Q26266）
    act(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    s.players.p1.hand = ["CB05-058"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB05-058-e1(Q26266): BP0になっても破壊されない")
    assert(effectiveBp(s, "p2", opp1) === 0, "CB05-058-e1: BP-5000が適用されてBP0")
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    const opp2 = addSpirit(s, "p2", D_OPP_C4, 1)
    const atkErr = handleAction(s, "p2", { type: "attack", instanceId: opp2.instanceId })
    assert(atkErr !== null, "CB05-058-e1: 相手スピリットはアタックできない")
}

// ---------------------------------------------------------------------------
// 20. CB05-X02 ジエスモン（自ターン煌臨、煌臨時3つまで戻し、戦騎アタック時戻し、バースト破棄＆アンブロック）
// ---------------------------------------------------------------------------
{
    const s = setup({ soulCore: true })
    const base = addSpirit(s, "p1", D_SENKI, 3) // 白・コスト4・戦騎
    addSpirit(s, "p2", D_OPP_C3, 1)
    addSpirit(s, "p2", D_OPP_C4, 1)
    addNexus(s, "p2", D_OPP_NEXUS)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["CB05-X02"]
    // e1 & Q13243: 自分のメインステップで煌臨
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "CB05-X02-e2: 相手スピリット/ネクサス合計3つを手札に戻す")

    // e3, e4a, e4b: 戦騎アタック時バウンス、バースト破棄、ブロック不可
    addUlt(s, "p2", D_OPP_ULT, 1)
    const blk = addSpirit(s, "p2", D_OPP_C6, 1)
    s.players.p2.burst = D_OPP_BURST_DRAW
    s.players.p2.burstSet = true
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: base.instanceId })
    assert(!s.players.p2.burstSet, "CB05-X02-e4a: 相手のバースト1つを破棄")
    assert(s.players.p2.field.spirits.length + s.players.p2.field.ultimates.length === 1, "CB05-X02-e3: 戦騎アタック時で相手1体を手札に戻す")
    passBothFlash(s)
    if (s.players.p2.field.spirits.includes(blk)) {
        assert(canBlock(s, "p2", blk, "p1", base) !== null, "CB05-X02-e4b: ブロックされない")
    }
    act(s, "p2", { type: "takeLife" })

    // Q13245: アタック中の白スピリットにジエスモンLv2を煌臨したとき、バースト破棄なしでもブロックされない
    const s2 = setup({ phase: "attack", soulCore: true })
    const atk = addSpirit(s2, "p1", D_SENKI, 3)
    const oppBlk = addSpirit(s2, "p2", D_OPP_C6, 1)
    s2.players.p2.burst = D_OPP_BURST_DRAW
    s2.players.p2.burstSet = true
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s2, "p2", { type: "pass" })
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = ["CB05-X02"]
    act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId })
    passBothFlash(s2)
    assert(s2.players.p2.burstSet, "CB05-X02(Q13245): アタック中煌臨ではバーストは破棄されない")
    if (s2.players.p2.field.spirits.includes(oppBlk)) {
        assert(canBlock(s2, "p2", oppBlk, "p1", atk) !== null, "CB05-X02(Q13245): アタック中煌臨でもブロックされない")
    }
}

// ---------------------------------------------------------------------------
// 21. CB05-X06 アルファモン（ライフ後バースト、アタック時2コスト回復、Lv3アタック/ブロック時コア2個除去）
// ---------------------------------------------------------------------------
{
    const s = setup({ turn: "p2", phase: "attack" })
    s.players.p1.burst = "CB05-X06"
    s.players.p1.burstSet = true
    s.players.p1.hand = [D_VANILLA] // 1枚 → 4枚になるまで3ドロー
    const oppAtk = addUlt(s, "p2", D_OPP_ULT, 1)
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    const alpha = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-X06")
    assert(alpha !== undefined, "CB05-X06-e1: ライフ減少後バーストでアルファモン召喚")
    assert(s.players.p2.field.ultimates.length === 0, "CB05-X06-e1: 相手アルティメットをデッキの下に戻す")
    assert(s.players.p1.hand.length === 4, `CB05-X06-e1: 手札4枚になるまでドロー (${s.players.p1.hand.length})`)

    // e2 & e3a: Lv3 アタック時2コスト支払い回復＆相手スピリットのコア2個をリザーブへ
    alpha!.cores = 6
    const o1 = addSpirit(s, "p2", D_OPP_C4, 3)
    s.turnPlayer = "p1"
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: alpha!.instanceId })
    assert(!alpha!.isRested, "CB05-X06-e2: 2コスト支払ってアルファモン回復")
    assert(o1.cores === 1, "CB05-X06-e3a: 相手スピリットのコア2個をリザーブへ")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // e3b: Lv3 ブロック時 相手スピリットのコア2個をリザーブへ
    s.players.p2.field.spirits = []
    const o2 = addSpirit(s, "p2", D_OPP_C6, 3)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: o2.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "block", instanceId: alpha!.instanceId })
    assert(!s.players.p2.field.spirits.includes(o2) || o2.cores <= 1, "CB05-X06-e3b: ブロック時で相手スピリットのコア2個をリザーブへ")
}

// ---------------------------------------------------------------------------
// 22. CB05-XX01 インペリアルドラモン パラディンモード（チェンジ＆トラッシュ全回収全疲労）
// ---------------------------------------------------------------------------
{
    const s = setup({ phase: "attack" })
    addSpirit(s, "p1", D_KYUKYOKU, 3, true) // コスト7以上の自分スピリット
    const oppLow = addSpirit(s, "p2", D_OPP_C3, 1)
    const oppHigh = addSpirit(s, "p2", D_OPP_C9, 1)
    s.players.p2.trashCards = [D_VANILLA, D_OPP_C4]
    const van = addSpirit(s, "p1", D_VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: van.instanceId })
    act(s, "p2", { type: "pass" })
    s.players.p1.hand = ["CB05-XX01"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-XX01-e1" })
    assert(!s.players.p2.field.spirits.includes(oppHigh), "CB05-XX01-e1: 最高コストの相手を破壊")
    assert(s.players.p2.field.spirits.includes(oppLow), "CB05-XX01-e1: 低コストの相手は残る")
    assert(s.players.p2.trashCards.length === 0, `CB05-XX01-e1: 相手トラッシュすべて除外 (trash=${JSON.stringify(s.players.p2.trashCards)}, excl=${JSON.stringify(s.players.p2.excludedCards)})`)
    const pm = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB05-XX01")
    assert(pm !== undefined && !pm.isRested, "CB05-XX01-e1: コスト7以上と回復状態で入れ替わる")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // e2a: Lv2 アタック時 トラッシュのコアすべてを自身に置いて相手スピリットすべて疲労
    pm!.cores = 3
    s.players.p1.trashCores = 3
    const oA = addSpirit(s, "p2", D_OPP_C4, 1)
    act(s, "p1", { type: "attack", instanceId: pm!.instanceId })
    assert(s.players.p1.trashCores === 0, "CB05-XX01-e2a: トラッシュのコアすべてを自身に置く")
    assert(pm!.cores === 6, `CB05-XX01-e2a: パラディンモードのコアが3+3=6 (${pm!.cores})`)
    assert(oA.isRested, "CB05-XX01-e2a: 相手スピリットすべてを疲労")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })

    // e2b: Lv2 ブロック時 トラッシュのコアすべてを自身に置いて相手スピリットすべて疲労
    const s2 = setup({ turn: "p2", phase: "attack" })
    const pm2 = addSpirit(s2, "p1", "CB05-XX01", 3)
    s2.players.p1.trashCores = 2
    const oB1 = addSpirit(s2, "p2", D_OPP_C4, 1)
    const oB2 = addSpirit(s2, "p2", D_OPP_C6, 1)
    act(s2, "p2", { type: "attack", instanceId: oB1.instanceId })
    passBothFlash(s2)
    act(s2, "p1", { type: "block", instanceId: pm2.instanceId })
    assert(s2.players.p1.trashCores === 0, "CB05-XX01-e2b: ブロック時でトラッシュのコアすべてを自身に置く")
    assert(pm2.cores === 5, `CB05-XX01-e2b: コア3+2=5 (${pm2.cores})`)
    assert(oB2.isRested, "CB05-XX01-e2b: 相手スピリットすべてを疲労")

    // トラッシュにコアが無ければ「そうしたとき」に当たらず、疲労させない
    const s3 = setup({ turn: "p1", phase: "attack" })
    const pm3 = addSpirit(s3, "p1", "CB05-XX01", 3)
    s3.players.p1.trashCores = 0
    const oC = addSpirit(s3, "p2", D_OPP_C4, 1)
    act(s3, "p1", { type: "attack", instanceId: pm3.instanceId })
    assert(pm3.isRested && pm3.cores === 3 && !oC.isRested, "CB05-XX01-e2a: コアを置けなければ相手は疲労しない")
}

summary()
