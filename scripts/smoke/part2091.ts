// smoke パート2091（CB08-u01：既存部品のみで実装する25枚の検証）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const ZIO_2 = "CB08-001"
const WOZ_QUIZ = "CB08-002"
const ZIO_FOURZE = "CB08-003"
const CASTLE_SMASH = "CB08-004"
const GEIZ_GHOST = "CB08-005"
const ZIO_GAIM = "CB08-006"
const WOZ_SHINOBI = "CB08-007"
const ZIO_DECADE = "CB08-008"
const GEIZ_GENM = "CB08-009"
const WOZ_KIKAI = "CB08-012"
const FAIZ_BLASTER = "CB08-013"
const IKA_YUMMY = "CB08-015"
const RIKUGAME_YUMMY = "CB08-016"
const BATTA_YUMMY = "CB08-018"
const IXA_SAVE = "CB08-019"
const SAME_YUMMY = "CB08-020"
const PTERA_YUMMY = "CB08-025"
const LOBSTER_ORPH = "CB08-026"
const SPIDER_ORPH = "CB08-027"
const ANKH_LOST = "CB08-029"
const KIVA_FLIGHT = "CB08-031"
const GEMDEUS_CRONUS = "CB08-032"
const EVOLT_MONSTER = "CB08-035"
const LAZER_LV1 = "CB08-038"
const POPPY_LVX = "CB08-040"

const VANILLA = "BS01-002" // 赤コスト1・BP1000
const BRAVE = "BS10-062" // 赤ブレイヴ
const POISON_SHOOT = "BS01-129" // 紫マジック（コア1個リザーブへ）
const FLAME_TEMP = "BS01-122" // 赤マジック（BP3000以下全破壊）

// CB08 未実装の参照先カード・テスト用ダミー
const D_CELL_MEDAL = "ZTEST2091-CELL"
const D_KAZARI = "ZTEST2091-KAZARI"
const D_GAMEL = "ZTEST2091-GAMEL"
const D_UVA = "ZTEST2091-UVA"
const D_MEZOOL = "ZTEST2091-MEZOOL"
const D_KYORYU = "ZTEST2091-KYORYU"
const D_SUPER_GEMDEUS = "ZTEST2091-SUPER-GEMDEUS"
const D_TIMEMAZINE = "ZTEST2091-TIMEMAZINE"
const D_DOUBLE_SYM = "ZTEST2091-DBL-SYM"
const D_MAEI = "ZTEST2091-MAEI"
const D_ORPH = "ZTEST2091-ORPH"
const D_ON_DESTROY_DRAW = "ZTEST2091-ON-DESTROY"
const D_SUMMON_EFFECT = "ZTEST2091-SUMMON-EF"
const D_COST6_PURPLE = "ZTEST2091-COST6-P"
const D_EVOL = "ZTEST2091-EVOL"
const D_DAN_KUROTO = "ZTEST2091-DAN-KUROTO"

const DUMMY_IDS = [
    D_CELL_MEDAL,
    D_KAZARI,
    D_GAMEL,
    D_UVA,
    D_MEZOOL,
    D_KYORYU,
    D_SUPER_GEMDEUS,
    D_TIMEMAZINE,
    D_DOUBLE_SYM,
    D_MAEI,
    D_ORPH,
    D_ON_DESTROY_DRAW,
    D_SUMMON_EFFECT,
    D_COST6_PURPLE,
    D_EVOL,
    D_DAN_KUROTO,
]

function makeDummySpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1 = 3000,
    effects: CardData["effects"] = [],
    symbol: CardData["symbol"] = [colors[0]!],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp1 + 3000 },
        ],
        symbol,
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function registerDummies(): void {
    CARD_DB.set(D_CELL_MEDAL, {
        cardId: D_CELL_MEDAL,
        name: "セルメダル",
        type: "magic",
        colors: ["purple", "blue"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_KAZARI, makeDummySpirit(D_KAZARI, "カザリ", ["purple"], 4, ["冥主"]))
    CARD_DB.set(D_GAMEL, makeDummySpirit(D_GAMEL, "ガメル", ["purple"], 4, ["冥主"]))
    CARD_DB.set(D_UVA, makeDummySpirit(D_UVA, "ウヴァ", ["purple"], 4, ["冥主"]))
    CARD_DB.set(D_MEZOOL, makeDummySpirit(D_MEZOOL, "メズール", ["purple"], 4, ["冥主"]))
    CARD_DB.set(D_KYORYU, makeDummySpirit(D_KYORYU, "恐竜グリード", ["purple"], 5, ["冥主"]))
    CARD_DB.set(
        D_SUPER_GEMDEUS,
        makeDummySpirit(D_SUPER_GEMDEUS, "超ゲムデウス", ["purple"], 12, ["動玩", "魔神"], 15000, [
            {
                id: `${D_SUPER_GEMDEUS}-e1`,
                kind: "kourin",
                from: ["hand"],
                kourinKind: "normal",
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { nameContains: ["クロノス", "ゲムデウス"] },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ]),
    )
    CARD_DB.set(D_TIMEMAZINE, makeDummySpirit(D_TIMEMAZINE, "タイムマジーン", ["red"], 4, ["武装"]))
    CARD_DB.set(D_DOUBLE_SYM, makeDummySpirit(D_DOUBLE_SYM, "ダブルシンボルテスト", ["red"], 6, ["地竜"], 6000, [], ["red", "red"]))
    CARD_DB.set(D_MAEI, makeDummySpirit(D_MAEI, "テスト魔影", ["purple"], 2, ["魔影"]))
    CARD_DB.set(D_ORPH, makeDummySpirit(D_ORPH, "ホースオルフェノク", ["purple"], 3, ["冥主"]))
    CARD_DB.set(
        D_ON_DESTROY_DRAW,
        makeDummySpirit(D_ON_DESTROY_DRAW, "破壊時ドローテスト", ["red"], 2, ["地竜"], 2000, [
            {
                id: `${D_ON_DESTROY_DRAW}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ]),
    )
    CARD_DB.set(
        D_SUMMON_EFFECT,
        makeDummySpirit(D_SUMMON_EFFECT, "召喚時ドローテスト", ["red"], 2, ["地竜"], 2000, [
            {
                id: `${D_SUMMON_EFFECT}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ]),
    )
    CARD_DB.set(D_COST6_PURPLE, makeDummySpirit(D_COST6_PURPLE, "紫コスト6テスト", ["purple"], 6, ["仮面"]))
    CARD_DB.set(D_EVOL, makeDummySpirit(D_EVOL, "仮面ライダーエボル", ["purple"], 5, ["仮面"]))
    CARD_DB.set(D_DAN_KUROTO, {
        cardId: D_DAN_KUROTO,
        name: "檀黎斗の神の才能",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

function createGame() {
    const s = rawCreateGame("g2091", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 30) {
        const ch = state.pendingChoice
        if (ch.orderPick) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys })
            assert(err === null, `順番選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pickOption ? pickOption(ch.options) : ch.options[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            if (ch.selectedIds !== undefined) {
                const nextId = ch.candidates.find((id) => !ch.selectedIds!.includes(id))
                const err = nextId !== undefined
                    ? handleAction(state, ch.pid, { type: "resolveChoice", instanceId: nextId })
                    : handleAction(state, ch.pid, { type: "resolveChoice" })
                assert(err === null, `複数対象選択が通ること: ${err}`)
            } else {
                const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
                assert(err === null, `対象選択が通ること: ${err}`)
            }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(err === null, `カード選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

function declineChoice(state: ReturnType<typeof createGame>) {
    const ch = state.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) =>
        o.includes("いいえ") ||
        o.includes("しない") ||
        o.includes("使わない") ||
        o.includes("置かない") ||
        o.includes("加えない") ||
        o.includes("破棄しない") ||
        o.includes("召喚しない") ||
        o.includes("戻さない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退選択が通ること: ${err}`)
        return
    }
    assert(ch!.optional === true, `辞退できる選択待ちであること（options=${JSON.stringify(ch!.options)}）`)
    const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
    assert(err === null, `スキップ辞退が通ること: ${err}`)
}

function startAttack(state: ReturnType<typeof createGame>, pid: "p1" | "p2", attackerId: string) {
    state.turnPlayer = pid
    toAttackPhase(state)
    const err = handleAction(state, pid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
}

function yieldFlashTo(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    let guard = 0
    while (state.isFlashTiming && state.priorityPlayer !== pid && guard < 10) {
        assert(handleAction(state, state.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
        guard++
    }
}

function finishBattle(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.battle !== null && guard < 25) {
        if (state.pendingChoice !== null) {
            resolveAll(state)
            guard++
            continue
        }
        if (state.isFlashTiming) {
            assert(handleAction(state, state.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
            guard++
            continue
        }
        const defender = state.turnPlayer === "p1" ? "p2" : "p1"
        assert(handleAction(state, defender, { type: "takeLife" }) === null, "ライフ減少")
        guard++
    }
}

registerDummies()
try {
    // =========================================================================
    // 1. CB08-001 仮面ライダージオウ ［2］（召喚時4枚オープン＋任意辞退／Lv2先フラッシュ）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [ZIO_2]
        s.players.p1.reserve = 10
        s.players.p1.deck = [ZIO_FOURZE, ZIO_GAIM, VANILLA, VANILLA, ...s.players.p1.deck]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ジオウ［2］召喚")
        resolveAll(s)
        assert(s.players.p1.hand.includes(ZIO_FOURZE), "「ジオウ」カードが手札に加わること")
        assert(s.players.p1.hand.includes(ZIO_GAIM), "系統：「仮面」スピリットが手札に加わること")
        assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "残った2枚がトラッシュに破棄されること")

        const s2 = createGame()
        s2.players.p1.hand = [ZIO_2]
        s2.players.p1.reserve = 10
        const deckBefore = s2.players.p1.deck.length
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "ジオウ［2］召喚（辞退）")
        declineChoice(s2)
        assert(s2.players.p1.deck.length === deckBefore, "任意辞退でデッキ枚数が変わらないこと")

        const s3 = createGame()
        const zioLv2 = inst(ZIO_2, 3)
        s3.players.p1.field.spirits.push(zioLv2)
        startAttack(s3, "p1", zioLv2.instanceId)
        assert(s3.isFlashTiming && s3.priorityPlayer === "p1", "Lv2ジオウ［2］のアタック時は自分が先にフラッシュ権を得ること")

        const s4 = createGame()
        const zioLv1 = inst(ZIO_2, 1)
        s4.players.p1.field.spirits.push(zioLv1)
        startAttack(s4, "p1", zioLv1.instanceId)
        assert(s4.isFlashTiming && s4.priorityPlayer === "p2", "Lv1では通常の相手先フラッシュであること")
    }

    // =========================================================================
    // 2. CB08-002 仮面ライダーウォズ フューチャーリング クイズ（チェンジ：コスト宣言＋外れ破壊／的中時破壊なし）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [WOZ_QUIZ]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        const opp = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(opp)
        s.players.p1.deck = [VANILLA, VANILLA, ...s.players.p1.deck]
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-002-e1" }) === null,
            "ウォズ クイズのチェンジ使用（外れ）",
        )
        resolveAll(s, (opts) => opts.find((o) => o === "コスト5") ?? opts[0]!)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "指定コスト外れで相手BP10000以下が破壊されること")
        assert(
            s.players.p1.field.spirits.some((x) => x.cardId === WOZ_QUIZ && !x.isRested),
            "チェンジで回復状態のウォズ クイズと入れ替わること",
        )

        const s2 = createGame()
        s2.players.p1.hand = [WOZ_QUIZ]
        s2.players.p1.reserve = 10
        const kamen2 = inst(ZIO_2, 1)
        s2.players.p1.field.spirits.push(kamen2)
        const opp2 = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(opp2)
        s2.players.p1.deck = [VANILLA, VANILLA, ...s2.players.p1.deck]
        startAttack(s2, "p1", kamen2.instanceId)
        yieldFlashTo(s2, "p1")
        assert(
            handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-002-e1" }) === null,
            "ウォズ クイズのチェンジ使用（的中）",
        )
        resolveAll(s2, (opts) => opts.find((o) => o === "コスト1") ?? opts[0]!)
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "指定コスト的中で相手スピリットが破壊されないこと")
    }

    // =========================================================================
    // 3. CB08-003 仮面ライダージオウ フォーゼアーマー（召喚時ブレイヴ破壊／Lv2アタック時トラッシュ仮面戻し1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [ZIO_FOURZE]
        s.players.p1.reserve = 10
        const oppBrave = inst(BRAVE, 1)
        s.players.p2.field.spirits.push(oppBrave)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "フォーゼアーマー召喚")
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBrave.instanceId), "相手のブレイヴが破壊されること")

        const fourze = s.players.p1.field.spirits.find((x) => x.cardId === ZIO_FOURZE)!
        fourze.cores = 2 // Lv2
        s.players.p1.trashCards = [ZIO_2]
        const handBefore = s.players.p1.hand.length
        startAttack(s, "p1", fourze.instanceId)
        resolveAll(s)
        assert(!s.players.p1.trashCards.includes(ZIO_2), "トラッシュの仮面カードがデッキ下へ戻ること")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ZIO_2, "戻したカードがデッキ下にあること")
        assert(s.players.p1.hand.length === handBefore + 1, "1枚ドローしていること")
    }

    // =========================================================================
    // 4. CB08-004 キャッスルハードスマッシュ（召喚時ネクサス破壊→BP6000以下破壊／Lv2「グリス」/「ハードスマッシュ」アタック時1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [CASTLE_SMASH]
        s.players.p1.reserve = 10
        const oppNex = inst(D_DAN_KUROTO, 0)
        const oppSp = inst(VANILLA, 1)
        s.players.p2.field.nexuses.push(oppNex)
        s.players.p2.field.spirits.push(oppSp)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "キャッスルハードスマッシュ召喚")
        resolveAll(s)
        assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === oppNex.instanceId), "相手ネクサスが破壊されること")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), `ネクサス破壊成功時にBP6000以下も破壊されること（logs=${s.log.slice(-5).join(" / ")}）`)

        const s2 = createGame()
        s2.players.p1.hand = [CASTLE_SMASH]
        s2.players.p1.reserve = 10
        const oppSp2 = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(oppSp2)
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "ネクサス不在時の召喚")
        resolveAll(s2)
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "ネクサスを破壊できなければスピリット破壊しないこと")

        const castle = s.players.p1.field.spirits.find((x) => x.cardId === CASTLE_SMASH)!
        castle.cores = 3 // Lv2
        const handBefore = s.players.p1.hand.length
        startAttack(s, "p1", castle.instanceId)
        resolveAll(s)
        assert(s.players.p1.hand.length === handBefore + 1, "ハードスマッシュアタック時にLv2効果で1ドローすること")
    }

    // =========================================================================
    // 5. CB08-005 仮面ライダーゲイツ ゴーストアーマー（召喚時4枚オープン→ゲイツ＋タイムマジーン回収・任意辞退）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [GEIZ_GHOST]
        s.players.p1.reserve = 10
        s.players.p1.deck = [GEIZ_GENM, D_TIMEMAZINE, VANILLA, VANILLA, ...s.players.p1.deck]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ゲイツ ゴーストアーマー召喚")
        resolveAll(s)
        assert(s.players.p1.hand.includes(GEIZ_GENM), "「ゲイツ」カードが手札に加わること")
        assert(s.players.p1.hand.includes(D_TIMEMAZINE), "「タイムマジーン」カードが手札に加わること")
        assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "残った2枚が破棄されること")
    }

    // =========================================================================
    // 6. CB08-006 仮面ライダージオウ 鎧武アーマー（チェンジBP10000以下破壊＋入れ替え／Lv2アタック時3枚オープン仮面/主君回収）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [ZIO_GAIM]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        const opp = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(opp)
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-006-e1" }) === null,
            "鎧武アーマーのチェンジ使用",
        )
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BP10000以下が破壊されること")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === ZIO_GAIM), "チェンジで入れ替わること")

        // Lv2 アタック時：3枚オープン→仮面/主君1枚手札・残り破棄
        const s2 = createGame()
        const gaim = inst(ZIO_GAIM, 3) // Lv2
        s2.players.p1.field.spirits.push(gaim)
        s2.players.p1.deck = [ZIO_2, VANILLA, VANILLA, ...s2.players.p1.deck]
        startAttack(s2, "p1", gaim.instanceId)
        resolveAll(s2)
        assert(s2.players.p1.hand.includes(ZIO_2), "Lv2アタック時オープンで仮面カードが手札に加わること")
        assert(s2.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "残り2枚が破棄されること")
    }

    // =========================================================================
    // 7. CB08-007 仮面ライダーウォズ フューチャーリング シノビ（チェンジ：1枚破棄→仮面無料召喚→ウォズならBP8000以下破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [WOZ_SHINOBI]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        const opp = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(opp)
        s.players.p1.deck = [WOZ_QUIZ, ...s.players.p1.deck]
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-007-e1" }) === null,
            "ウォズ シノビのチェンジ使用",
        )
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === WOZ_QUIZ), "破棄した「仮面」スピリットをノーコスト召喚できること")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "召喚したのが「ウォズ」なのでBP8000以下破壊が通ること")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === WOZ_SHINOBI), "チェンジで入れ替わること")
    }

    // =========================================================================
    // 8. CB08-008 仮面ライダージオウ ディケイドアーマービルドフォーム（効果なしチェンジ／Lv2アタック時2択）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [ZIO_DECADE]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null,
            "ディケイドアーマーのチェンジ使用",
        )
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === ZIO_DECADE), "ディケイドアーマーと入れ替わること")

        // Lv2 アタック時：モード2（デッキの下から1枚ドロー）
        const s2 = createGame()
        const dec = inst(ZIO_DECADE, 3)
        s2.players.p1.field.spirits.push(dec)
        s2.players.p1.deck = [...s2.players.p1.deck, ZIO_FOURZE]
        startAttack(s2, "p1", dec.instanceId)
        resolveAll(s2, (opts) => opts.find((o) => o.includes("下から1枚ドロー")) ?? opts[0]!)
        assert(s2.players.p1.hand.includes(ZIO_FOURZE), "デッキの下から1枚ドローできること")

        // Lv2 アタック時：モード1（トラッシュの仮面1枚をデッキ上へ）
        const s3 = createGame()
        const dec3 = inst(ZIO_DECADE, 3)
        s3.players.p1.field.spirits.push(dec3)
        s3.players.p1.trashCards = [ZIO_2]
        startAttack(s3, "p1", dec3.instanceId)
        resolveAll(s3, (opts) => opts.find((o) => o.includes("上")) ?? opts[0]!)
        assert(s3.players.p1.deck[0] === ZIO_2, "トラッシュの仮面カードがデッキの上に戻ること")
    }

    // =========================================================================
    // 9. CB08-009 仮面ライダーゲイツ ゲンムアーマー（チェンジ：シンボル2つ以上破壊／Lv2アタック時仮面戻しBP12000以下破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [GEIZ_GENM]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        const oppDbl = inst(D_DOUBLE_SYM, 1)
        const oppOne = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(oppDbl, oppOne)
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-009-e1" }) === null,
            "ゲンムアーマーのチェンジ使用",
        )
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppDbl.instanceId), "シンボル2つ以上の相手スピリットが破壊されること")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppOne.instanceId), "シンボル1つの相手は破壊されないこと")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === GEIZ_GENM), "チェンジで入れ替わること")

        // Lv2 アタック時：トラッシュ仮面1枚をデッキ下へ戻すことでBP12000以下破壊
        const s2 = createGame()
        const gg = inst(GEIZ_GENM, 3) // Lv2
        s2.players.p1.field.spirits.push(gg)
        s2.players.p1.trashCards = [ZIO_2]
        const opp = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(opp)
        startAttack(s2, "p1", gg.instanceId)
        resolveAll(s2)
        assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === ZIO_2, "トラッシュの仮面がデッキ下へ戻ること")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BP12000以下が破壊されること")
    }

    // =========================================================================
    // 10. CB08-012 仮面ライダーウォズ フューチャーリング キカイ（効果なしチェンジ／Lv2アタック中フラッシュ仮面5枚戻し相手ライフ1点）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [WOZ_KIKAI]
        s.players.p1.reserve = 10
        const kamen = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(kamen)
        startAttack(s, "p1", kamen.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-012-e1" }) === null,
            "ウォズ キカイのチェンジ使用",
        )
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === WOZ_KIKAI), "ウォズ キカイと入れ替わること")

        const s2 = createGame()
        const kikai = inst(WOZ_KIKAI, 3) // Lv2
        s2.players.p1.field.spirits.push(kikai)
        s2.players.p1.trashCards = [ZIO_2, ZIO_FOURZE, GEIZ_GHOST, ZIO_GAIM, WOZ_QUIZ]
        const lifeBefore = s2.players.p2.life
        startAttack(s2, "p1", kikai.instanceId)
        yieldFlashTo(s2, "p1")
        assert(
            handleAction(s2, "p1", { type: "activateAbility", instanceId: kikai.instanceId, effectId: "CB08-012-e2" }) === null,
            "ウォズ キカイLv2フラッシュ起動",
        )
        resolveAll(s2)
        assert(s2.players.p1.trashCards.length === 0, "トラッシュの仮面5枚がデッキ下へ戻ること")
        assert(s2.players.p2.life === lifeBefore - 1, "相手ライフが1減ること")
    }

    // =========================================================================
    // 11. CB08-013 仮面ライダーファイズ ブラスターフォーム ［2］（チェンジBP13000以下2体＋ネクサス1破壊効果不発／Lv3バトル終了時ライフ2個トラッシュ）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [FAIZ_BLASTER]
        s.players.p1.reserve = 10
        const orph = inst(D_ORPH, 1)
        s.players.p1.field.spirits.push(orph)
        const opp1 = inst(D_ON_DESTROY_DRAW, 1)
        const opp2 = inst(VANILLA, 1)
        const oppNex = inst(D_DAN_KUROTO, 0)
        s.players.p2.field.spirits.push(opp1, opp2)
        s.players.p2.field.nexuses.push(oppNex)
        const oppHandBefore = s.players.p2.hand.length
        startAttack(s, "p1", orph.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-013-e1" }) === null,
            "ファイズ ブラスターフォームのチェンジ使用",
        )
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "相手1体目が破壊されること")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "相手2体目が破壊されること")
        assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === oppNex.instanceId), "相手ネクサスが破壊されること")
        assert(s.players.p2.hand.length === oppHandBefore, "破壊された相手スピリットの効果（破壊時1ドロー）が発揮されないこと")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === FAIZ_BLASTER), "オルフェノクと回復状態で入れ替わること")

        // Lv3 バトル終了時：相手ライフ2個を相手のトラッシュへ
        const s2 = createGame()
        const faiz = inst(FAIZ_BLASTER, 5) // Lv3
        s2.players.p1.field.spirits.push(faiz)
        const lifeBefore = s2.players.p2.life
        const trashBefore = s2.players.p2.trashCores
        startAttack(s2, "p1", faiz.instanceId)
        finishBattle(s2)
        // アタックの通常ライフダメージ(1) + Lv3バトル終了時(2) = 合計3減、うち2個がトラッシュへ
        assert(s2.players.p2.life === lifeBefore - 3, `相手ライフが3減ること（実際=${lifeBefore - s2.players.p2.life}）`)
        assert(s2.players.p2.trashCores === trashBefore + 2, `相手トラッシュに2個置かれること（実際=${s2.players.p2.trashCores - trashBefore}）`)
    }

    // =========================================================================
    // 12. CB08-015 イカジャガーヤミー（カザリ召喚時1コスト召喚／破壊時3枚破棄＋セルメダル3枚まで回収／Lv2疲労ライダー破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [D_KAZARI, IKA_YUMMY]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "カザリ召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === IKA_YUMMY), "カザリ召喚時にイカジャガーヤミーを1コスト召喚できること")

        const ika = s.players.p1.field.spirits.find((x) => x.cardId === IKA_YUMMY)!
        ika.cores = 3 // Lv2
        const oppRider = inst(ZIO_2, 1)
        oppRider.isRested = true
        s.players.p2.field.spirits.push(oppRider)
        startAttack(s, "p1", ika.instanceId)
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRider.instanceId), "Lv2アタック時「ライダー」含む疲労相手を破壊すること")

        s.players.p1.trashCards = [D_CELL_MEDAL, D_CELL_MEDAL]
        const deckBefore = s.players.p1.deck.length
        destroySpirit(s, "p1", ika.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s)
        assert(s.players.p1.deck.length === deckBefore - 3, "破壊時デッキ上3枚破棄すること")
        assert(s.players.p1.hand.filter((c) => c === D_CELL_MEDAL).length === 2, "トラッシュのセルメダルを手札に戻すこと")
    }

    // =========================================================================
    // 13. CB08-016 リクガメヤミー（ガメル召喚時トラッシュから1コスト召喚／Lv2アタック時手札orセルメダル破棄→コア2個以下破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [D_GAMEL]
        s.players.p1.trashCards = [RIKUGAME_YUMMY]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ガメル召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === RIKUGAME_YUMMY), "ガメル召喚時にトラッシュからリクガメヤミーを1コスト召喚できること")

        const riku = s.players.p1.field.spirits.find((x) => x.cardId === RIKUGAME_YUMMY)!
        riku.cores = 3 // Lv2
        s.players.p1.field.magics.push(inst(D_CELL_MEDAL, 0))
        const opp = inst(VANILLA, 2)
        s.players.p2.field.spirits.push(opp)
        startAttack(s, "p1", riku.instanceId)
        resolveAll(s, (opts) => opts.find((o) => o.includes("セルメダル")) ?? opts[0]!)
        assert(s.players.p1.field.magics.length === 0, "フィールドのセルメダルが破棄されること")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "コア2個以下の相手スピリットが破壊されること")

        const s2 = createGame()
        const riku2 = inst(RIKUGAME_YUMMY, 3) // Lv2
        s2.players.p1.field.spirits.push(riku2)
        s2.players.p1.hand = [VANILLA]
        const opp2 = inst(VANILLA, 2)
        s2.players.p2.field.spirits.push(opp2)
        startAttack(s2, "p1", riku2.instanceId)
        resolveAll(s2, (opts) => opts.find((o) => o.includes("手札")) ?? opts[0]!)
        assert(s2.players.p1.hand.length === 0, "手札1枚が破棄されること")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "手札破棄でもコア2個以下を破壊できること")
    }

    // =========================================================================
    // 14. CB08-018 バッタヤミー（ウヴァ召喚時1コスト召喚／破壊時3枚破棄＋セルメダル回収／Lv2アタック時コア1リザーブで1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [D_UVA, BATTA_YUMMY]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ウヴァ召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === BATTA_YUMMY), "ウヴァ召喚時にバッタヤミーを1コスト召喚できること")

        const batta = s.players.p1.field.spirits.find((x) => x.cardId === BATTA_YUMMY)!
        batta.cores = 2 // Lv2
        const opp = inst(VANILLA, 2)
        s.players.p2.field.spirits.push(opp)
        const handBefore = s.players.p1.hand.length
        startAttack(s, "p1", batta.instanceId)
        resolveAll(s)
        assert(opp.cores === 1, "相手スピリットのコアが1個リザーブへ置かれること")
        assert(s.players.p1.hand.length === handBefore + 1, "1枚ドローすること")

        s.players.p1.trashCards = [D_CELL_MEDAL]
        destroySpirit(s, "p1", batta.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s)
        assert(s.players.p1.hand.includes(D_CELL_MEDAL), "バッタヤミー破壊時にセルメダルを回収すること")
    }

    // =========================================================================
    // 15. CB08-019 仮面ライダーイクサ セーブモード（召喚時3枚オープン「キバ」/「イクサ」回収／Lv2ライフ減少時1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [IXA_SAVE]
        s.players.p1.reserve = 10
        s.players.p1.deck = [KIVA_FLIGHT, VANILLA, VANILLA, ...s.players.p1.deck]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "イクサ セーブモード召喚")
        resolveAll(s)
        assert(s.players.p1.hand.includes(KIVA_FLIGHT), "召喚時オープンで「キバ」スピリットが手札に加わること")
        assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "残った2枚が破棄されること")

        const ixa = s.players.p1.field.spirits.find((x) => x.cardId === IXA_SAVE)!
        ixa.cores = 3 // Lv2
        const hb = s.players.p1.hand.length
        startAttack(s, "p1", ixa.instanceId)
        finishBattle(s)
        assert(s.players.p1.hand.length === hb + 1, "Lv2アタックで相手ライフを減らしたとき1ドローすること")
    }

    // =========================================================================
    // 16. CB08-020 サメヤミー（メズール召喚時1コスト召喚／破壊時3枚破棄＋セルメダル回収／Lv2疲労コスト4以下破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [D_MEZOOL, SAME_YUMMY]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "メズール召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === SAME_YUMMY), "メズール召喚時にサメヤミーを1コスト召喚できること")

        const same = s.players.p1.field.spirits.find((x) => x.cardId === SAME_YUMMY)!
        same.cores = 3 // Lv2
        const oppRested = inst(VANILLA, 1)
        oppRested.isRested = true
        s.players.p2.field.spirits.push(oppRested)
        startAttack(s, "p1", same.instanceId)
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "Lv2アタック時に疲労状態のコスト4以下相手を破壊すること")

        s.players.p1.trashCards = [D_CELL_MEDAL]
        destroySpirit(s, "p1", same.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s)
        assert(s.players.p1.hand.includes(D_CELL_MEDAL), "サメヤミー破壊時にセルメダルを回収すること")
    }

    // =========================================================================
    // 17. CB08-025 プテラノドンヤミー（♂・♀）（恐竜グリード召喚時1コスト召喚／破壊時3枚破棄＋セルメダル回収／Lv2コア1個以下2体破壊）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [D_KYORYU, PTERA_YUMMY]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "恐竜グリード召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === PTERA_YUMMY), "恐竜グリード召喚時にプテラノドンヤミーを1コスト召喚できること")

        const ptera = s.players.p1.field.spirits.find((x) => x.cardId === PTERA_YUMMY)!
        ptera.cores = 3 // Lv2
        const opp1 = inst(VANILLA, 1)
        const opp2 = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(opp1, opp2)
        startAttack(s, "p1", ptera.instanceId)
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "コア1個以下1体目を破壊すること")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "コア1個以下2体目を破壊すること")

        s.players.p1.trashCards = [D_CELL_MEDAL]
        destroySpirit(s, "p1", ptera.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s)
        assert(s.players.p1.hand.includes(D_CELL_MEDAL), "プテラノドンヤミー破壊時にセルメダルを回収すること")
    }

    // =========================================================================
    // 18. CB08-026 ロブスターオルフェノク（召喚時トラッシュから同名以外のオルフェノク等ノーコスト召喚／Lv2相手効果でオルフェノク破壊時1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [LOBSTER_ORPH]
        s.players.p1.trashCards = [LOBSTER_ORPH, D_ORPH]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ロブスターオルフェノク召喚")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_ORPH), "トラッシュの「オルフェノク」をノーコスト召喚できること")
        assert(s.players.p1.trashCards.includes(LOBSTER_ORPH), "同名のロブスターオルフェノクは召喚対象外であること")

        const lobster = s.players.p1.field.spirits.find((x) => x.cardId === LOBSTER_ORPH)!
        lobster.cores = 3 // Lv2
        s.players.p2.hand = [FLAME_TEMP]
        s.players.p2.reserve = 10
        const hb = s.players.p1.hand.length
        s.turnPlayer = "p2"
        s.phase = "main"
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手フレイムテンペスト使用")
        resolveAll(s)
        assert(s.players.p1.hand.length === hb + 1, "相手効果でオルフェノクが破壊されたとき1ドローすること")
    }

    // =========================================================================
    // 19. CB08-027 スパイダーオルフェノク（召喚時手札1枚破棄→コア2個リザーブ・魔影ならさらに2個トラッシュ／Lv2アタック時疲労破壊1ドロー）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [SPIDER_ORPH, D_MAEI]
        s.players.p1.reserve = 10
        const opp = inst(VANILLA, 5)
        s.players.p2.field.spirits.push(opp)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "スパイダーオルフェノク召喚（魔影破棄）")
        resolveAll(s, (opts) => opts.find((o) => o.includes("2")) ?? opts[0]!)
        assert(opp.cores === 1, `魔影破棄で合計4個除去され残り1個になること（実際=${opp.cores}）`)
        assert(s.players.p2.trashCores === 2, `追加で2個トラッシュへ置かれること（実際=${s.players.p2.trashCores}）`)

        const s2 = createGame()
        s2.players.p1.hand = [SPIDER_ORPH, VANILLA]
        s2.players.p1.reserve = 10
        const opp2 = inst(VANILLA, 5)
        s2.players.p2.field.spirits.push(opp2)
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "スパイダーオルフェノク召喚（非魔影破棄）")
        resolveAll(s2, (opts) => opts.find((o) => o.includes("2")) ?? opts[0]!)
        assert(opp2.cores === 3, `非魔影破棄でリザーブへ2個のみ除去されること（実際=${opp2.cores}）`)
        assert(s2.players.p2.trashCores === 0, "非魔影破棄ではトラッシュへ置かれないこと")

        // Lv2 アタック時：疲労状態の相手スピリット1体破壊で1ドロー
        const s3 = createGame()
        const spider3 = inst(SPIDER_ORPH, 3) // Lv2
        s3.players.p1.field.spirits.push(spider3)
        const oppRested = inst(VANILLA, 1)
        oppRested.isRested = true
        s3.players.p2.field.spirits.push(oppRested)
        const hb = s3.players.p1.hand.length
        startAttack(s3, "p1", spider3.instanceId)
        resolveAll(s3)
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "Lv2アタック時に疲労状態の相手を破壊すること")
        assert(s3.players.p1.hand.length === hb + 1, "破壊で1ドローすること")
    }

    // =========================================================================
    // 20. CB08-029 アンク（ロスト）（バースト召喚時発揮後ブレイヴ破壊＋1ドロー→召喚／召喚時セルメダル破棄ドロー／Lv2アタック時セルメダル枚数破壊）
    // =========================================================================
    {
        const s = createGame()
        placeBurst(s, "p1", ANKH_LOST)
        s.players.p1.field.magics.push(inst(D_CELL_MEDAL, 0), inst(D_CELL_MEDAL, 0))
        const oppBrave = inst(BRAVE, 1)
        s.players.p2.field.spirits.push(oppBrave)
        s.players.p2.hand = [D_SUMMON_EFFECT]
        s.players.p2.reserve = 10
        s.turnPlayer = "p2"
        s.phase = "main"
        const hb = s.players.p1.hand.length
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手召喚時効果持ち召喚")
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBrave.instanceId), "バーストで相手ブレイヴを破壊すること")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === ANKH_LOST), "バースト後ノーコスト召喚されること")
        assert(s.players.p1.hand.length === hb + 3, `バースト1ドロー＋セルメダル2枚破棄2ドローで+3枚になること（実際=${s.players.p1.hand.length - hb}）`)

        const ankh = s.players.p1.field.spirits.find((x) => x.cardId === ANKH_LOST)!
        ankh.cores = 3 // Lv2
        s.players.p1.field.magics.push(inst(D_CELL_MEDAL, 0), inst(D_CELL_MEDAL, 0))
        const opp1 = inst(VANILLA, 3)
        const opp2 = inst(VANILLA, 2)
        s.players.p2.field.spirits = [opp1, opp2]
        startAttack(s, "p1", ankh.instanceId)
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "セルメダル2枚分で1体目破壊")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "セルメダル2枚分で2体目破壊")
    }

    // =========================================================================
    // 21. CB08-031 仮面ライダーキバ 飛翔態（《煌臨：紫＆コスト6以上》／煌臨・アタック時コア3個以上破壊→トラッシュ仮面回収／Lv2自アタック中キバ/イクサ紫シンボル+1）
    // =========================================================================
    {
        const s = createGame()
        enableSoulCore(s)
        s.players.p1.hand = [KIVA_FLIGHT]
        s.players.p1.trashCards = [ZIO_2]
        const base = inst(D_COST6_PURPLE, 3)
        s.players.p1.field.spirits.push(base)
        const ixa = inst(IXA_SAVE, 1)
        s.players.p1.field.spirits.push(ixa)
        const opp = inst(VANILLA, 3) // コア3個以上
        s.players.p2.field.spirits.push(opp)
        startAttack(s, "p1", base.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
            "キバ飛翔態の煌臨",
        )
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "煌臨時(e2a)でコア3個以上の相手を破壊すること")
        assert(s.players.p1.hand.includes(ZIO_2), "破壊成功時にトラッシュの仮面スピリットを手札に戻せること")

        const kiva = s.players.p1.field.spirits.find((x) => x.cardId === KIVA_FLIGHT)!
        kiva.cores = 3 // Lv2
        assert(
            instanceSymbolMarks(ixa).filter((m) => m === "purple").length === 2,
            `Lv2自アタックステップでイクサに紫シンボル+1（実際=${instanceSymbolMarks(ixa).join(",")}）`,
        )

        // アタック時(e2b)も発火確認
        const s2 = createGame()
        const kiva2 = inst(KIVA_FLIGHT, 1)
        s2.players.p1.field.spirits.push(kiva2)
        s2.players.p1.trashCards = [ZIO_2]
        const o1 = inst(VANILLA, 3)
        s2.players.p2.field.spirits.push(o1)
        startAttack(s2, "p1", kiva2.instanceId)
        resolveAll(s2)
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "アタック時(e2b)でコア3個以上破壊")
        assert(s2.players.p1.hand.includes(ZIO_2), "アタック時(e2b)でトラッシュ仮面回収")
    }

    // =========================================================================
    // 22. CB08-032 ゲムデウスクロノス（《煌臨：紫＆コスト6以上》／煌臨時疲労破壊＋効果不発＋コアトラッシュ／Lv2相手で離れるとき超ゲムデウス煌臨で残る）
    // =========================================================================
    {
        const s = createGame()
        enableSoulCore(s)
        s.players.p1.hand = [GEMDEUS_CRONUS]
        const base = inst(D_COST6_PURPLE, 2)
        s.players.p1.field.spirits.push(base)
        const opp = inst(D_ON_DESTROY_DRAW, 3)
        opp.isRested = true
        s.players.p2.field.spirits.push(opp)
        const oppHandBefore = s.players.p2.hand.length
        startAttack(s, "p1", base.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
            "ゲムデウスクロノスの煌臨",
        )
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "煌臨時で疲労状態の相手スピリットを破壊すること")
        assert(s.players.p2.hand.length === oppHandBefore, "破壊された相手の効果が発揮しないこと")
        assert(s.players.p2.trashCores === 3, `破壊された相手のコア3個がトラッシュへ置かれること（実際=${s.players.p2.trashCores}）`)

        const s2 = createGame()
        enableSoulCore(s2)
        const cronus = inst(GEMDEUS_CRONUS, 3) // Lv2
        s2.players.p1.field.spirits.push(cronus)
        s2.players.p1.hand = [D_SUPER_GEMDEUS]
        destroySpirit(s2, "p1", cronus.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s2)
        assert(
            s2.players.p1.field.spirits.some((x) => x.cardId === D_SUPER_GEMDEUS && x.kourinOrigins && x.kourinOrigins.length > 0),
            "相手によって破壊されるとき手札の超ゲムデウスを煌臨してフィールドに残ること",
        )
    }

    // =========================================================================
    // 23. CB08-035 エボルト（怪人態）（チェンジコア3個リザーブ＋エボル入れ替え／Lv2アタック中に相手破壊・消滅で相手手札1枚ランダム破棄）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [EVOLT_MONSTER]
        s.players.p1.reserve = 10
        const evol = inst(D_EVOL, 1)
        s.players.p1.field.spirits.push(evol)
        const opp = inst(VANILLA, 4)
        s.players.p2.field.spirits.push(opp)
        startAttack(s, "p1", evol.instanceId)
        yieldFlashTo(s, "p1")
        assert(
            handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-035-e1" }) === null,
            "エボルトのチェンジ使用",
        )
        resolveAll(s)
        assert(opp.cores === 1, `相手コア3個がリザーブへ置かれ残り1個になること（実際=${opp.cores}）`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === EVOLT_MONSTER), "エボルと回復状態で入れ替わること")

        // Lv2 アタック中：相手破壊(e2a)で相手手札1枚破棄
        const s2 = createGame()
        const evolt2 = inst(EVOLT_MONSTER, 3) // Lv2
        s2.players.p1.field.spirits.push(evolt2)
        const opp2 = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(opp2)
        s2.players.p2.hand = [VANILLA, VANILLA]
        startAttack(s2, "p1", evolt2.instanceId)
        yieldFlashTo(s2, "p1")
        s2.players.p1.hand = [FLAME_TEMP]
        s2.players.p1.reserve = 10
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュでフレイムテンペスト")
        resolveAll(s2)
        assert(s2.players.p2.hand.length === 1, "アタック中の相手破壊(e2a)で相手手札が1枚破棄されること")

        // Lv2 アタック中：相手消滅(e2b)で相手手札1枚破棄
        const s3 = createGame()
        const evolt3 = inst(EVOLT_MONSTER, 3) // Lv2
        s3.players.p1.field.spirits.push(evolt3)
        const opp3 = inst(VANILLA, 1)
        s3.players.p2.field.spirits.push(opp3)
        s3.players.p2.hand = [VANILLA, VANILLA]
        startAttack(s3, "p1", evolt3.instanceId)
        yieldFlashTo(s3, "p1")
        s3.players.p1.hand = [POISON_SHOOT]
        s3.players.p1.reserve = 10
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュでポイズンシュート")
        assert(s3.pendingChoice?.kind === "target", "ポイズンシュートの対象選択待ち")
        assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp3.instanceId }) === null, "相手スピリットを対象に選ぶ")
        resolveAll(s3)
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "相手スピリットが消滅すること")
        assert(s3.players.p2.hand.length === 1, "アタック中の相手消滅(e2)で相手手札が1枚だけ破棄されること")
    }

    // =========================================================================
    // 24. CB08-038 仮面ライダーレーザー バイクゲーマー レベル1（相手による破壊時バウンス／Lv2「ゲーマー」BP+2000）
    // =========================================================================
    {
        const s = createGame()
        const lazer = inst(LAZER_LV1, 2)
        const poppy = inst(POPPY_LVX, 1)
        const nonGamer = inst(ZIO_2, 1)
        s.players.p1.field.spirits.push(lazer, poppy, nonGamer)
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", lazer) === 4000, `レーザー自身がBP+2000で4000になること（実際=${effectiveBp(s, "p1", lazer)}）`)
        assert(effectiveBp(s, "p1", poppy) === 7000, `ポッピー(ゲーマー)がBP+2000で7000になること（実際=${effectiveBp(s, "p1", poppy)}）`)
        assert(effectiveBp(s, "p1", nonGamer) === 2000, "非ゲーマーはBP+2000されないこと")

        const opp = inst(VANILLA, 1)
        s.players.p2.field.spirits.push(opp)
        s.players.p2.hand = []
        destroySpirit(s, "p1", lazer.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "相手による破壊時に相手スピリットが場から離れること")
        assert(s.players.p2.hand.includes(VANILLA), "相手スピリットが手札に戻ること")
    }

    // =========================================================================
    // 25. CB08-040 仮面ライダーポッピー ときめきクライシスゲーマー レベルX（召喚時ゲーマー/バグスター＋檀黎斗ネクサス回収・同名除外／Lv2ゲーマー/バグスターに相手ネクサス耐性）
    // =========================================================================
    {
        const s = createGame()
        s.players.p1.hand = [POPPY_LVX]
        s.players.p1.trashCards = [POPPY_LVX, LAZER_LV1, D_DAN_KUROTO]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ポッピー召喚")
        resolveAll(s)
        assert(s.players.p1.hand.includes(LAZER_LV1), "トラッシュの「ゲーマー」スピリットを回収できること")
        assert(s.players.p1.hand.includes(D_DAN_KUROTO), "トラッシュの「檀黎斗」ネクサスを回収できること")
        assert(s.players.p1.trashCards.includes(POPPY_LVX), "同名のポッピーは回収対象外であること")

        const poppy = s.players.p1.field.spirits.find((x) => x.cardId === POPPY_LVX)!
        poppy.cores = 2 // Lv2
        const allyGamer = inst(LAZER_LV1, 1)
        const allyNonGamer = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(allyGamer, allyNonGamer)
        assert(
            boardResistanceAgainst(s, "p1", allyGamer, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus" }) !== null,
            "ポッピーLv2で「ゲーマー」スピリットが相手のネクサス効果を受けないこと",
        )
        assert(
            boardResistanceAgainst(s, "p1", allyNonGamer, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus" }) === null,
            "非ゲーマー/非バグスターにはネクサス耐性が付かないこと",
        )
    }

    console.log("✅ part2091（CB08-u01 25枚）すべて通過")
} finally {
    for (const id of DUMMY_IDS) CARD_DB.delete(id)
}
