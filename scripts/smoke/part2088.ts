// smoke パート2088（CB06 u02 30枚：data/cards/CB06-u02.json + CB04-048 チェンジ「ことで」修正）
// 設計参照: docs/design/CB06_PLAN.md / docs/design/CB06_QA.md / docs/design/CONFIRMED_RULES.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    resolveAction,
    summary,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveBp } from "../../shared/rules/bp"
import { currentLevel, instColors, instEffectsSuppressed } from "../../shared/rules/level"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { hasSuperArmorAgainst } from "../../shared/rules/armor"
import { matchesTarget } from "../../shared/rules/targetFilter"

// テスト用ダミーカード
const D_VANILLA = "ZTEST2088-VANILLA"
const D_EXAID = "ZTEST2088-EXAID"
const D_KAMEN_C4 = "ZTEST2088-KAMEN-C4"
const D_KIBA = "ZTEST2088-KIBA"
const D_BUILD = "ZTEST2088-BUILD"
const D_DAN_NEXUS = "ZTEST2088-DAN-NEXUS"
const D_ORPHNOCH = "ZTEST2088-ORPHNOCH"
const D_RED_C5 = "ZTEST2088-RED-C5"
const D_PURPLE_C5 = "ZTEST2088-PURPLE-C5"
const D_WHITE_C7 = "ZTEST2088-WHITE-C7"
const D_WHITE_BRAVE1 = "ZTEST2088-WBRAVE1"
const D_WHITE_BRAVE2 = "ZTEST2088-WBRAVE2"
const D_WHITE_BRAVE3 = "ZTEST2088-WBRAVE3"
const D_WHITE_BRAVE4 = "ZTEST2088-WBRAVE4"
const D_WHITE_BRAVE5 = "ZTEST2088-WBRAVE5"
const D_HOST_BOUNCE_HAND = "ZTEST2088-HOST-BH"
const D_HOST_BOUNCE_DECK = "ZTEST2088-HOST-BD"
const D_HOST_BOUNCE_TWO = "ZTEST2088-HOST-B2"
const D_OTHER_BOUNCE_HAND = "ZTEST2088-OTHER-BH"
const D_AUTO_VAJIN_BATTLE = "ZTEST2088-AUTOVAJIN-B"
const D_GARURU_CHANGE = "ZTEST2088-GARURU-CHG"
const D_OPP_C3 = "ZTEST2088-OPP-C3"
const D_OPP_C5 = "ZTEST2088-OPP-C5"
const D_OPP_C6 = "ZTEST2088-OPP-C6"
const D_OPP_C7 = "ZTEST2088-OPP-C7"
const D_OPP_C8 = "ZTEST2088-OPP-C8"
const D_OPP_ULT = "ZTEST2088-OPP-ULT"
const D_OPP_NEXUS = "ZTEST2088-OPP-NEXUS"
const D_OPP_BURST = "ZTEST2088-OPP-BURST"

function mkSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1: number,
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
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp1 + 2000 },
            { level: 3, cores: 5, bp: bp1 + 4000 },
        ],
        symbol: [colors[0] ?? "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function mkWhiteBrave(cardId: string, name: string): CardData {
    return {
        cardId,
        name,
        type: "brave",
        braveKind: "normal",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["機巧"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 4 },
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
}

function registerDummyCards(): void {
    const list: CardData[] = [
        mkSpirit(D_VANILLA, "テストバニラ", ["red"], 2, ["地竜"], 3000),
        mkSpirit(D_EXAID, "テストエグゼイド", ["white"], 4, ["仮面"], 4000),
        mkSpirit(D_KAMEN_C4, "テスト仮面4", ["white"], 4, ["仮面"], 4000),
        mkSpirit(D_KIBA, "テストキバ", ["purple"], 5, ["仮面"], 5000),
        mkSpirit(D_BUILD, "テストビルド", ["red"], 5, ["仮面"], 5000),
        mkSpirit(D_ORPHNOCH, "テストオルフェノク", ["purple"], 3, ["冥主"], 3000),
        mkSpirit(D_RED_C5, "テスト赤5", ["red"], 5, ["地竜"], 5000),
        mkSpirit(D_PURPLE_C5, "テスト紫5", ["purple"], 5, ["呪鬼"], 5000),
        mkSpirit(D_WHITE_C7, "テスト白7", ["white"], 7, ["武装"], 7000),
        mkSpirit(D_AUTO_VAJIN_BATTLE, "オートバジン バトルモード", ["white"], 4, ["仮面"], 4000),
        mkWhiteBrave(D_WHITE_BRAVE1, "白ブレイヴ1"),
        mkWhiteBrave(D_WHITE_BRAVE2, "白ブレイヴ2"),
        mkWhiteBrave(D_WHITE_BRAVE3, "白ブレイヴ3"),
        mkWhiteBrave(D_WHITE_BRAVE4, "白ブレイヴ4"),
        mkWhiteBrave(D_WHITE_BRAVE5, "白ブレイヴ5"),
        mkSpirit(D_HOST_BOUNCE_HAND, "電王ホスト手札戻し", ["white"], 5, ["仮面"], 5000, [
            {
                id: `${D_HOST_BOUNCE_HAND}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "return", to: "hand", count: 1 },
            },
        ]),
        mkSpirit(D_HOST_BOUNCE_DECK, "電王ホストデッキ戻し", ["white"], 5, ["仮面"], 5000, [
            {
                id: `${D_HOST_BOUNCE_DECK}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "return", to: "deckBottom", count: 1 },
            },
        ]),
        mkSpirit(D_HOST_BOUNCE_TWO, "電王ホスト2体戻し", ["white"], 5, ["仮面"], 5000, [
            {
                id: `${D_HOST_BOUNCE_TWO}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "return", to: "hand", count: 2 },
            },
        ]),
        mkSpirit(D_OTHER_BOUNCE_HAND, "別スピリット戻し", ["white"], 4, ["仮面"], 4000, [
            {
                id: `${D_OTHER_BOUNCE_HAND}-e1`,
                kind: "activated",
                timing: "flash",
                levels: [1, 2, 3],
                phaseTurn: { phase: "attack", turn: "both" },
                action: { type: "return", to: "hand", count: 1 },
            },
        ]),
        {
            cardId: D_GARURU_CHANGE,
            name: "テストガルルチェンジ",
            type: "spirit",
            colors: ["purple"],
            cost: 5,
            reduction: [],
            family: ["仮面"],
            levels: [{ level: 1, cores: 1, bp: 5000 }],
            symbol: ["purple"],
            flash: true,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${D_GARURU_CHANGE}-e1`,
                    kind: "handActivated",
                    keyword: "change",
                    timing: "flash",
                    cost: { pay: 5, reduction: [] },
                    asSpiritEffect: true,
                    action: {
                        type: "change",
                        then: { type: "draw", count: 1 },
                        swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" },
                    },
                },
            ],
        },
        mkSpirit(D_OPP_C3, "相手C3", ["red"], 3, ["地竜"], 3000),
        mkSpirit(D_OPP_C5, "相手C5", ["red"], 5, ["地竜"], 5000),
        mkSpirit(D_OPP_C6, "相手C6", ["red"], 6, ["地竜"], 6000),
        mkSpirit(D_OPP_C7, "相手C7", ["red"], 7, ["地竜"], 7000),
        mkSpirit(D_OPP_C8, "相手C8", ["red"], 8, ["地竜"], 12000),
        {
            cardId: D_OPP_ULT,
            name: "相手アルティメット",
            type: "ultimate",
            colors: ["red"],
            cost: 6,
            reduction: [],
            family: ["新生"],
            levels: [
                { level: 3, cores: 1, bp: 10000 },
                { level: 4, cores: 3, bp: 15000 },
            ],
            symbol: ["ultimate"],
            flash: false,
            rarity: "X",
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
            levels: [
                { level: 1, cores: 0, bp: 0 },
                { level: 2, cores: 2, bp: 0 },
            ],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: D_DAN_NEXUS,
            name: "テスト檀黎斗ネクサス",
            type: "nexus",
            nexusKind: "normal",
            colors: ["white"],
            cost: 3,
            reduction: [],
            family: [],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: D_OPP_BURST,
            name: "相手テストバースト",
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
                    id: `${D_OPP_BURST}-e1`,
                    kind: "burst",
                    event: "ownLifeDamaged",
                    action: { type: "draw", count: 1 },
                },
            ],
        },
    ]
    for (const c of list) CARD_DB.set(c.cardId, c)
}

function setup(
    opts: {
        phase?: "main" | "attack" | "start"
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
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function addUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function addNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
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

console.log("=== パート2088：CB06 u02 30枚 + CB04-048 チェンジ「ことで」 ===")

// 1. CB06-047 召喚時ボイド→トラッシュ +1コア
console.log("=== 1. CB06-047 ===")
{
    const s = setup()
    s.players.p1.hand = ["CB06-047"]
    const beforeTrash = s.players.p1.trashCores
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.trashCores >= beforeTrash + 1, "CB06-047 召喚時でボイドからトラッシュに+1コア")
}

// 2. CB06-048 アタック時コア置き（エグゼイド上 or トラッシュ）
console.log("=== 2. CB06-048 ===")
{
    const s = setup({ phase: "attack" })
    const snipe = addSpirit(s, "p1", "CB06-048", 1)
    const exaid = addSpirit(s, "p1", D_EXAID, 1)
    act(s, "p1", { type: "attack", instanceId: snipe.instanceId })
    assert(exaid.cores === 2 || s.players.p1.trashCores === 1, "CB06-048 アタック時でエグゼイドまたはトラッシュに+1コア")
}

// 3. CB06-049 召喚時ネクサス戻し（エグゼイド有無で手札 / デッキ下）
console.log("=== 3. CB06-049 ===")
{
    const s1 = setup()
    addNexus(s1, "p2", D_OPP_NEXUS)
    s1.players.p1.hand = ["CB06-049"]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p2.field.nexuses.length === 0 && s1.players.p2.hand.includes(D_OPP_NEXUS), "CB06-049 エグゼイド無しは相手ネクサスを手札へ")

    const s2 = setup()
    addSpirit(s2, "p1", D_EXAID, 1)
    addNexus(s2, "p2", D_OPP_NEXUS)
    s2.players.p1.hand = ["CB06-049"]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.nexuses.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === D_OPP_NEXUS, "CB06-049 エグゼイド有りは相手ネクサスをデッキ下へ")
}

// 4. CB06-050 フラッシュ疲労コスト→別仮面回復＋ターンBP+3000
console.log("=== 4. CB06-050 ===")
{
    const s = setup({ phase: "attack" })
    const laser = addSpirit(s, "p1", "CB06-050", 1, false)
    const other = addSpirit(s, "p1", D_KAMEN_C4, 1, true)
    const atk = addSpirit(s, "p1", D_EXAID, 1)
    const beforeBp = effectiveBp(s, "p1", other)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: laser.instanceId, effectId: "CB06-050-e1" })
    assert(laser.isRested === true, "CB06-050 自身が疲労する")
    assert(other.isRested === false, "CB06-050 他の仮面スピリットが回復する")
    assert(effectiveBp(s, "p1", other) === beforeBp + 3000, "CB06-050 回復したスピリットがBP+3000")
}

// 5. CB06-051 召喚時2枚オープン→ゲーマーC6以下1コスト召喚 / Lv2アタック・ブロック時BP+3000付与
console.log("=== 5. CB06-051 ===")
{
    const s = setup({ p1Deck: ["CB06-047", D_VANILLA, D_VANILLA, D_VANILLA] })
    s.players.p1.hand = ["CB06-051"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-047"), "CB06-051 召喚時オープンからゲーマーC6以下を1コスト召喚")
    assert(s.players.p1.trashCards.includes(D_VANILLA), "CB06-051 残ったカードは破棄")

    const s2 = setup({ phase: "attack" })
    addSpirit(s2, "p1", "CB06-051", 3) // Lv2
    const exaid = addSpirit(s2, "p1", D_EXAID, 1)
    const baseBp = effectiveBp(s2, "p1", exaid)
    act(s2, "p1", { type: "attack", instanceId: exaid.instanceId })
    assert(effectiveBp(s2, "p1", exaid) === baseBp + 3000, "CB06-051 Lv2で付与したアタック時BP+3000が効く")
}

// 6. CB06-052 超装甲赤/白付与 / Lv2相手アタック時コア+1&回復
console.log("=== 6. CB06-052 ===")
{
    const s = setup({ phase: "attack", turn: "p2" })
    const snipe5 = addSpirit(s, "p1", "CB06-052", 3, true) // Lv2, 疲労
    const exaid = addSpirit(s, "p1", D_EXAID, 1)
    assert(hasSuperArmorAgainst(s, exaid, ["red"]), "CB06-052 エグゼイドに超装甲：赤が付与される")
    assert(hasSuperArmorAgainst(s, exaid, ["white"]), "CB06-052 エグゼイドに超装甲：白が付与される")
    assert(!hasSuperArmorAgainst(s, exaid, ["purple"]), "CB06-052 超装甲：紫は付与されない")
    const oppAtk = addSpirit(s, "p2", D_OPP_C3, 1)
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(snipe5.cores === 4 && snipe5.isRested === false, "CB06-052 Lv2相手アタック時で+1コア＆回復")
}

// 7. CB06-053 召喚時アンブロ / Lv2アタック時バウンス付与
console.log("=== 7. CB06-053 ===")
{
    const s = setup()
    s.players.p1.hand = ["CB06-053"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    const opp = addSpirit(s, "p2", D_OPP_C3, 1)
    const exaid = addSpirit(s, "p1", D_EXAID, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: exaid.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(opp.cardId), "CB06-053 Lv2付与のアタック時バウンスが効く")
}

// 8. CB06-054 疲労ブロック付与 / Lv2超装甲紫/緑/青
console.log("=== 8. CB06-054 ===")
{
    const s = setup({ phase: "attack", turn: "p2" })
    const laser5 = addSpirit(s, "p1", "CB06-054", 3) // Lv2
    assert(hasSuperArmorAgainst(s, laser5, ["purple"]), "CB06-054 Lv2超装甲：紫")
    assert(hasSuperArmorAgainst(s, laser5, ["green"]), "CB06-054 Lv2超装甲：緑")
    assert(hasSuperArmorAgainst(s, laser5, ["blue"]), "CB06-054 Lv2超装甲：青")
    assert(!hasSuperArmorAgainst(s, laser5, ["red"]), "CB06-054 赤には超装甲なし")
    const exaid = addSpirit(s, "p1", D_EXAID, 1, true) // 疲労（BP4000）
    const oppAtk = addSpirit(s, "p2", D_OPP_C3, 1) // BP3000
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "block", instanceId: exaid.instanceId })
    passBothFlash(s)
    assert(s.players.p1.life === 5 && s.players.p2.trashCards.includes(D_OPP_C3), "CB06-054 付与で疲労状態のエグゼイドがブロックしてBP勝利できる")
}

// 9. CB06-055【チェンジ】「ことで」不払いで入れ替わらない / 支払い成功で入れ替わる（対話込み）
console.log("=== 9. CB06-055（チェンジ「ことで」） ===")
{
    // 9a: 相手スピリット0体 → 戻せない → 入れ替わらずトラッシュへ
    const s1 = setup({ phase: "attack" })
    const kamen = addSpirit(s1, "p1", D_KAMEN_C4, 2)
    s1.players.p1.hand = ["CB06-055"]
    act(s1, "p1", { type: "attack", instanceId: kamen.instanceId })
    act(s1, "p2", { type: "pass" })
    const beforeTrash = s1.players.p1.trashCores
    act(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-055-e1" })
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === kamen.instanceId), "CB06-055 相手スピリット無しは入れ替わらない")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-055"), "CB06-055 場に出ない")
    assert(s1.players.p1.trashCards.includes("CB06-055"), "CB06-055 払えないときはトラッシュへ行く")
    assert(s1.players.p1.trashCores === beforeTrash + 4, "CB06-055 ボイドからコアは増えず使用コスト(5-軽減1=4)のみ")

    // 9b: 相手スピリット2体・対話モード → 対象選択→コア+1→入れ替え選択で入れ替わる
    const s2 = setup({ phase: "attack", interactive: true })
    const kamen2 = addSpirit(s2, "p1", D_KAMEN_C4, 2)
    const opp1 = addSpirit(s2, "p2", D_OPP_C3, 1)
    const opp2 = addSpirit(s2, "p2", D_OPP_C5, 1)
    s2.players.p1.hand = ["CB06-055"]
    act(s2, "p1", { type: "attack", instanceId: kamen2.instanceId })
    act(s2, "p2", { type: "pass" })
    const beforeTrash2 = s2.players.p1.trashCores
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-055-e1" })
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options) {
        act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0]! })
    }
    assert(s2.pendingChoice !== null, "CB06-055 対話で戻す相手スピリット選択待ち")
    act(s2, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s2.players.p2.hand.includes(opp1.cardId), "CB06-055 選んだ相手スピリットが手札に戻る")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "CB06-055 選ばなかった相手は場に残る")
    assert(s2.pendingChoice !== null, "CB06-055 入れ替え対象選択待ちに入る")
    act(s2, "p1", { type: "resolveChoice", instanceId: kamen2.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-055"), "CB06-055 入れ替えで場に出る")
    assert(s2.players.p1.hand.includes(D_KAMEN_C4), "CB06-055 元の仮面が手札へ戻る")
    assert(s2.players.p1.trashCores === beforeTrash2 + 4 + 1, "CB06-055 ボイドからトラッシュに+1コア置かれている")
}

// 9c. 本番 CB04-048（仮面ライダーW ルナトリガー）：chooseActionMode の中の pay
console.log("=== 9c. CB04-048（chooseActionMode 内 pay のチェンジ） ===")
{
    // どちらもできないとき：「または」の選択肢は両方出る（2026-08-16 ユーザー確認）。
    // 「ことで」の疲労を選べば入れ替えもできず（Q13375 と同じ）、「ことで」でない除外を選べば0枚でも入れ替えられる
    for (const [mode, swaps] of [[0, false], [1, true]] as const) {
        const s1 = setup({ phase: "attack", interactive: true })
        const kamen = addSpirit(s1, "p1", D_KAMEN_C4, 2)
        s1.players.p1.hand = ["CB04-048"]
        act(s1, "p1", { type: "attack", instanceId: kamen.instanceId })
        act(s1, "p2", { type: "pass" })
        act(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-048-e1" })
        assert(s1.pendingChoice?.options?.length === 2, `CB04-048 どちらもできなくても選択肢は2つ出る（${s1.pendingChoice?.options?.join("／")}）`)
        act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![mode]! })
        for (let k = 0; k < 4 && s1.pendingChoice; k++) act(s1, "p1", s1.pendingChoice.options ? { type: "resolveChoice", option: s1.pendingChoice.options[0]! } : { type: "resolveChoice", instanceId: s1.pendingChoice.candidates[0]! })
        assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "CB04-048") === swaps, `CB04-048 ${mode === 0 ? "疲労（ことで）" : "除外"}を選ぶと入れ替わる＝${swaps}`)
        assert(s1.players.p1.trashCards.includes("CB04-048") === !swaps, `CB04-048 入れ替わらなければトラッシュへ（${!swaps}）`)
    }

    // 疲労させられる相手スピリット無し・相手トラッシュ2枚 → 除外側を選んで2枚除外＆入れ替わる
    const s2 = setup({ phase: "attack" })
    const kamen2 = addSpirit(s2, "p1", D_KAMEN_C4, 2)
    s2.players.p2.trashCards = [D_OPP_C3, D_OPP_C5]
    s2.players.p1.hand = ["CB04-048"]
    act(s2, "p1", { type: "attack", instanceId: kamen2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-048-e1" })
    assert(s2.players.p2.trashCards.length === 0 && s2.players.p2.excludedCards.length === 2, "CB04-048 除外側で相手トラッシュ2枚を除外")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB04-048"), "CB04-048 除外側なら入れ替わる")
    assert(s2.players.p1.hand.includes(D_KAMEN_C4), "CB04-048 元の仮面が手札に戻る")

    // 疲労させられる相手スピリット有り（対話でモード0を選択）→ 疲労＆コア+1＆入れ替わる
    const s3 = setup({ phase: "attack", interactive: true })
    const kamen3 = addSpirit(s3, "p1", D_KAMEN_C4, 2)
    const oppReady = addSpirit(s3, "p2", D_OPP_C3, 1, false)
    s3.players.p2.trashCards = [D_OPP_C3, D_OPP_C5]
    s3.players.p1.hand = ["CB04-048"]
    act(s3, "p1", { type: "attack", instanceId: kamen3.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-048-e1" })
    assert(s3.pendingChoice !== null && s3.pendingChoice.options !== undefined, "CB04-048 モード選択待ち")
    act(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! })
    if (s3.pendingChoice?.kind === "option" && s3.pendingChoice.options) {
        act(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice.options[0]! })
    }
    assert(oppReady.isRested === true, "CB04-048 モード0で相手スピリットを疲労させる")
    assert(s3.pendingChoice !== null, "CB04-048 モード0成功後にそのまま入れ替え選択へ進む")
    act(s3, "p1", { type: "resolveChoice", instanceId: kamen3.instanceId })
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === "CB04-048"), "CB04-048 モード0成功で入れ替わる")
}

// 10. CB06-056 チェンジ（アタック中仮面アンブロ）& Lv2アタック時バースト破棄
console.log("=== 10. CB06-056 ===")
{
    const s = setup({ phase: "attack" })
    const atk = addSpirit(s, "p1", D_KAMEN_C4, 2)
    s.players.p1.hand = ["CB06-056"]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-056-e1" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-056"), "CB06-056 チェンジで入れ替わる")

    const s2 = setup({ phase: "attack" })
    const snipe50 = addSpirit(s2, "p1", "CB06-056", 2) // Lv2
    setBurst(s2, "p2", D_OPP_BURST)
    act(s2, "p1", { type: "attack", instanceId: snipe50.instanceId })
    assert(s2.players.p2.burst === null && s2.players.p2.trashCards.includes(D_OPP_BURST), "CB06-056 Lv2アタック時で相手バースト破棄")
}

// 11. CB06-057 ライフ2以下コスト0 / 召喚時バウンス
console.log("=== 11. CB06-057 ===")
{
    const s = setup({ p1Reserve: 1 })
    s.players.p1.life = 2
    s.players.p1.hand = ["CB06-057"]
    const opp = addSpirit(s, "p2", D_OPP_C3, 1)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-057"), "CB06-057 ライフ2以下でコスト0召喚できる")
    assert(s.players.p2.hand.includes(opp.cardId), "CB06-057 召喚時バウンスが効く")
}

// 12. CB06-058 & CB06-059 パラドクス相互バースト発動（対話モードで確認）
console.log("=== 12. CB06-058 & CB06-059 ===")
{
    const s = setup({ phase: "attack", interactive: true })
    const puzzle = addSpirit(s, "p1", "CB06-058", 3) // Lv2
    setBurst(s, "p1", "CB06-059")
    const opp = addSpirit(s, "p2", D_OPP_C3, 1)
    act(s, "p1", { type: "attack", instanceId: puzzle.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    while (s.pendingChoice !== null) {
        if (s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        } else if (s.pendingChoice.candidates.length > 0) {
            act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        } else {
            break
        }
    }
    assert(s.players.p1.hand.includes("CB06-058"), "CB06-058 バトル終了時に手札へ戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-059"), "CB06-058 効果でCB06-059がバースト発動し召喚される")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === opp.cardId, "CB06-059 バースト効果で相手スピリットをデッキ下へ")
}

// 13. CB06-060 Lv2アタック時バウンス＋コア1
console.log("=== 13. CB06-060 ===")
{
    const s = setup({ phase: "attack" })
    const brave50 = addSpirit(s, "p1", "CB06-060", 2) // Lv2
    const opp = addSpirit(s, "p2", D_OPP_C3, 1)
    act(s, "p1", { type: "attack", instanceId: brave50.instanceId })
    assert(s.players.p2.hand.includes(opp.cardId) && brave50.cores === 3, "CB06-060 Lv2アタック時でバウンス＆ボイドから+1コア")
}

// 14. CB06-061 チェンジ（エグゼイド有りでデッキ下）
console.log("=== 14. CB06-061 ===")
{
    const s = setup({ phase: "attack" })
    const exaid = addSpirit(s, "p1", D_EXAID, 2)
    const oppUlt = addUlt(s, "p2", D_OPP_ULT, 1)
    s.players.p1.hand = ["CB06-061"]
    act(s, "p1", { type: "attack", instanceId: exaid.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-061-e1" })
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === oppUlt.cardId, "CB06-061 エグゼイド有りで相手アルティメットをデッキ下へ戻す")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-061"), "CB06-061 入れ替わる")
}

// 15. CB06-062 チェンジ（ブレイヴコスト無視C6以下全バウンス）
console.log("=== 15. CB06-062 ===")
{
    const s = setup({ phase: "attack" })
    const kamen = addSpirit(s, "p1", D_KAMEN_C4, 2)
    const opp6 = addSpirit(s, "p2", D_OPP_C6, 1)
    attachBrave(s, "p2", opp6, createInstance(D_WHITE_BRAVE1, s.turn, 0))
    const opp7 = addSpirit(s, "p2", D_OPP_C7, 1)
    s.players.p1.hand = ["CB06-062"]
    act(s, "p1", { type: "attack", instanceId: kamen.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-062-e1" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp6.instanceId), "CB06-062 ブレイヴコスト無視でC6をバウンス")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp7.instanceId), "CB06-062 C7は残る")
}

// 16. CB06-063 白ブレイヴ5合体・5シンボルアンブロ・アタック時ブレイヴ1つにつきデッキの上か下（対話）
console.log("=== 16. CB06-063（to: deckTopOrBottom） ===")
{
    const s = setup({ phase: "attack", interactive: true })
    const deno = addSpirit(s, "p1", "CB06-063", 3) // Lv2
    attachBrave(s, "p1", deno, createInstance(D_WHITE_BRAVE1, s.turn, 0))
    attachBrave(s, "p1", deno, createInstance(D_WHITE_BRAVE2, s.turn, 0))
    assert((deno.braveRefs?.length ?? 0) === 2, "CB06-063 白ブレイヴ2つ合体")
    const opp1 = addSpirit(s, "p2", D_OPP_C3, 1)
    const opp2 = addSpirit(s, "p2", D_OPP_C5, 1)
    const opp3 = addSpirit(s, "p2", D_OPP_C7, 1)
    act(s, "p1", { type: "attack", instanceId: deno.instanceId })
    assert(s.pendingChoice !== null, "CB06-063 1体目の対象選択待ち")
    act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.pendingChoice !== null, "CB06-063 2体目の対象選択待ち")
    act(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.options !== undefined, "CB06-063 1体目の上/下選択待ち")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) // デッキの上
    assert(s.pendingChoice !== null && s.pendingChoice.options !== undefined, "CB06-063 2体目の上/下選択待ち")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) // デッキの下
    assert(s.players.p2.deck[0] === D_OPP_C3, "CB06-063 1体目がデッキの上に戻る")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === D_OPP_C5, "CB06-063 2体目がデッキの下に戻る")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === opp3.instanceId, "CB06-063 3体目は場に残る")

    // 白ブレイヴ5合体＆5シンボル以上確認
    attachBrave(s, "p1", deno, createInstance(D_WHITE_BRAVE3, s.turn, 0))
    attachBrave(s, "p1", deno, createInstance(D_WHITE_BRAVE4, s.turn, 0))
    attachBrave(s, "p1", deno, createInstance(D_WHITE_BRAVE5, s.turn, 0))
    assert((deno.braveRefs?.length ?? 0) === 5, "CB06-063 白ブレイヴ5つまで合体できる")
    assert(combinedSpiritSymbolColors(s, "p1", deno).length >= 5, "CB06-063 シンボル5つ以上")
}

// 17. CB06-064 ライフ2以下コスト0 / 召喚時4枚オープン / Lv2コア除去toLowerLevel
console.log("=== 17. CB06-064 ===")
{
    const s = setup({ p1Deck: ["CB06-047", D_DAN_NEXUS, D_VANILLA, D_VANILLA, D_VANILLA] })
    s.players.p1.life = 2
    s.players.p1.hand = ["CB06-064"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    assert(s.players.p1.hand.includes("CB06-047") && s.players.p1.hand.includes(D_DAN_NEXUS), "CB06-064 召喚時オープンでゲーマーと檀黎斗を手札へ")
    const genm = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-064")!
    const opp = addSpirit(s, "p2", D_OPP_C3, 4) // Lv2 (維持3, Lv1維持1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: genm.instanceId })
    assert(opp.cores === 1, "CB06-064 Lv2アタック時で1つ下のLvコスト(1個)になるようリザーブへ")
}

// 18. CB06-066 青シンボル / Lv2 C5以下破壊
console.log("=== 18. CB06-066 ===")
{
    const s = setup({ phase: "attack" })
    const kd = addSpirit(s, "p1", "CB06-066", 3) // Lv2
    const opp5 = addSpirit(s, "p2", D_OPP_C5, 1)
    act(s, "p1", { type: "attack", instanceId: kd.instanceId })
    assert(combinedSpiritSymbolColors(s, "p1", kd).includes("blue"), "CB06-066 シンボルは青としても扱う")
    assert(s.players.p2.trashCards.includes(opp5.cardId), "CB06-066 Lv2アタック時でC5以下を破壊")
}

// 19. CB06-070 モモタロス［2］：opponentSpiritReturned（手札・デッキ・2体同時1回・別スピリット不発）
console.log("=== 19. CB06-070（opponentSpiritReturned） ===")
{
    // 19a: 合体ホストのアタック時効果で手札戻し → 回復する
    const s1 = setup({ phase: "attack" })
    const host1 = addSpirit(s1, "p1", D_HOST_BOUNCE_HAND, 2)
    attachBrave(s1, "p1", host1, createInstance("CB06-070", s1.turn, 0))
    addSpirit(s1, "p2", D_OPP_C3, 1)
    act(s1, "p1", { type: "attack", instanceId: host1.instanceId })
    assert(host1.isRested === false, "CB06-070 合体ホストが手札戻しで回復する")

    // 19b: 合体ホストのアタック時効果でデッキ戻し → 回復する
    const s2 = setup({ phase: "attack" })
    const host2 = addSpirit(s2, "p1", D_HOST_BOUNCE_DECK, 2)
    attachBrave(s2, "p1", host2, createInstance("CB06-070", s2.turn, 0))
    addSpirit(s2, "p2", D_OPP_C3, 1)
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(host2.isRested === false, "CB06-070 合体ホストがデッキ戻しでも回復する")

    // 19c: 合体ホストが2体同時戻し → 1回だけ発火して回復する
    const s3 = setup({ phase: "attack" })
    const host3 = addSpirit(s3, "p1", D_HOST_BOUNCE_TWO, 2)
    attachBrave(s3, "p1", host3, createInstance("CB06-070", s3.turn, 0))
    addSpirit(s3, "p2", D_OPP_C3, 1)
    addSpirit(s3, "p2", D_OPP_C5, 1)
    act(s3, "p1", { type: "attack", instanceId: host3.instanceId })
    assert(s3.players.p2.field.spirits.length === 0 && host3.isRested === false, "CB06-070 2体同時戻しでも1回だけ発火し回復する")

    // 19d: 別の自分スピリットの効果で相手を戻しても source:"self" なので回復しない
    const s4 = setup({ phase: "attack" })
    const host4 = addSpirit(s4, "p1", D_KAMEN_C4, 2)
    attachBrave(s4, "p1", host4, createInstance("CB06-070", s4.turn, 0))
    const other = addSpirit(s4, "p1", D_OTHER_BOUNCE_HAND, 1)
    addSpirit(s4, "p2", D_OPP_C3, 1)
    act(s4, "p1", { type: "attack", instanceId: host4.instanceId })
    assert(host4.isRested === true, "アタックで疲労")
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "activateAbility", instanceId: other.instanceId, effectId: `${D_OTHER_BOUNCE_HAND}-e1` })
    assert(s4.players.p2.field.spirits.length === 0, "別スピリットが相手を戻した")
    assert(host4.isRested === true, "CB06-070 発生源が別スピリットの戻しでは回復しない")
}

// 20. CB06-071 オートバジン ビークルモード（自身を手札に戻してバトルモード無償召喚）
console.log("=== 20. CB06-071 ===")
{
    const s = setup({ phase: "attack" })
    const bike = addNexus(s, "p1", "CB06-071", 1)
    const atk = addSpirit(s, "p1", D_KAMEN_C4, 1)
    s.players.p1.hand = [D_AUTO_VAJIN_BATTLE]
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: bike.instanceId, effectId: "CB06-071-e1" })
    assert(s.players.p1.field.nexuses.length === 0 && s.players.p1.hand.includes("CB06-071"), "CB06-071 ネクサス自身が手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_AUTO_VAJIN_BATTLE), "CB06-071 オートバジン バトルモードを無償召喚")
}

// 21. CB06-072 スマートブレイン社（ドローステップ+2 / Lv2色・シンボル赤扱い）
console.log("=== 21. CB06-072 ===")
{
    const s = setup({ phase: "attack", turn: "p2" })
    const sb = addNexus(s, "p1", "CB06-072", 2) // Lv2
    s.players.p1.hand = [D_ORPHNOCH]
    act(s, "p2", { type: "endTurn" }) // p1 start -> core -> draw -> refresh -> main
    assert(instColors(sb).includes("red"), "CB06-072 Lv2で色も赤として扱う")
    assert(s.players.p1.trashCards.includes(D_ORPHNOCH), "CB06-072 手札のオルフェノクを破棄")
    assert(s.players.p1.hand.length === 3, "CB06-072 通常1枚+追加2枚で計3枚ドロー")
}

// 22. CB06-073 キャッスルドラン（e1 無償チェンジ / e2 target:"self" 自身のみスピリット化）
console.log("=== 22. CB06-073（treatOwnNexusesAsSpiritsThisTurn target:self） ===")
{
    // 22a: e1 疲労→ガルルのチェンジ無償使用
    const s1 = setup({ phase: "attack" })
    const castle1 = addNexus(s1, "p1", "CB06-073", 1)
    const atk = addSpirit(s1, "p1", D_KAMEN_C4, 2)
    s1.players.p1.hand = [D_GARURU_CHANGE]
    const beforeCores = s1.players.p1.reserve
    act(s1, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "activateAbility", instanceId: castle1.instanceId, effectId: "CB06-073-e1" })
    assert(castle1.isRested === true, "CB06-073 e1で自身が疲労")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === D_GARURU_CHANGE), "CB06-073 e1でガルルを無償チェンジ")
    assert(s1.players.p1.reserve === beforeCores, "CB06-073 e1でコストを支払っていない")

    // 22b: e2 Lv2自分のアタックステップ開始時 → 自身のみスピリット化（別ネクサスはネクサスのまま）
    const s2 = setup({ phase: "main" })
    const castle2 = addNexus(s2, "p1", "CB06-073", 2) // Lv2
    const otherNex = addNexus(s2, "p1", D_DAN_NEXUS, 2)
    act(s2, "p1", { type: "nextPhase" }) // attack開始
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === castle2.instanceId), "CB06-073 自身がスピリット化")
    assert(s2.players.p1.field.nexuses.some((nx) => nx.instanceId === otherNex.instanceId), "CB06-073 別の自分ネクサスはネクサスのまま")
    assert(castle2.asSpiritThisTurn?.cost === 6, "CB06-073 スピリット化コスト6")
    assert(matchesTarget(s2, "p1", castle2, { family: "古竜" }), "CB06-073 系統：古竜を持つ")
    assert(currentLevel(castle2).level === 1 && effectiveBp(s2, "p1", castle2) === 10000, "CB06-073 Lv1 BP10000")
    assert(instEffectsSuppressed(castle2) === true, "CB06-073 効果の記述なし・ネクサス効果不発揮")
    // ターン終了でネクサスに戻る
    act(s2, "p1", { type: "endTurn" })
    assert(s2.players.p1.field.nexuses.some((nx) => nx.instanceId === castle2.instanceId), "CB06-073 ターン終了でネクサスに戻る")
    assert(castle2.asSpiritThisTurn === undefined, "CB06-073 asSpiritThisTurn が消える")
}

// 23. CB06-077 ダークネスムーンブレイク（キバアタック中コスト3 / 消滅時キャッスルドラン配置）
console.log("=== 23. CB06-077 ===")
{
    const s = setup({ phase: "attack" })
    const kiba = addSpirit(s, "p1", D_KIBA, 1)
    addSpirit(s, "p2", D_OPP_C3, 2) // コア2個→消滅
    s.players.p1.hand = ["CB06-077", "CB06-073"]
    act(s, "p1", { type: "attack", instanceId: kiba.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0, "CB06-077 相手スピリットが消滅")
    assert(s.players.p1.field.nexuses.some((nx) => nx.cardId === "CB06-073"), "CB06-077 消滅時にキャッスルドランを無償配置")
}

// 24. CB06-078 ボルテックフィニッシュ（自分のスピリットの色1色につきC7以下1体破壊）
console.log("=== 24. CB06-078 ===")
{
    const s = setup({ phase: "attack" })
    const build = addSpirit(s, "p1", D_BUILD, 1) // 赤
    addSpirit(s, "p1", D_KIBA, 1) // 紫 → 計2色
    addSpirit(s, "p2", D_OPP_C5, 1)
    addSpirit(s, "p2", D_OPP_C7, 1)
    addSpirit(s, "p2", D_OPP_C8, 1)
    s.players.p1.hand = ["CB06-078"]
    act(s, "p1", { type: "attack", instanceId: build.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_C8, "CB06-078 2色ぶんC7以下2体を破壊しC8は残る")
}

// 25. CB06-CP01 ジオウ ビルドアーマー（全色シンボル / Lv2アタック時BP6000以下破壊）
console.log("=== 25. CB06-CP01 ===")
{
    const s = setup({ phase: "attack" })
    const zio = addSpirit(s, "p1", "CB06-CP01", 3) // Lv2
    const opp = addSpirit(s, "p2", D_OPP_C5, 1) // BP5000
    act(s, "p1", { type: "attack", instanceId: zio.instanceId })
    const syms = combinedSpiritSymbolColors(s, "p1", zio)
    assert(syms.includes("purple") && syms.includes("blue") && syms.includes("white"), "CB06-CP01 シンボルは全色扱い")
    assert(s.players.p2.trashCards.includes(opp.cardId), "CB06-CP01 Lv2アタック時でBP6000以下破壊")
}

// 26. CB06-X01 ファイズ ブラスターフォーム（煌臨 / 強制ブロック / ブロック時ライフ貫通 / 紫シンボル追加）
console.log("=== 26. CB06-X01 ===")
{
    const s = setup({ phase: "attack", soulCore: true })
    const host = addSpirit(s, "p1", D_RED_C5, 3)
    const dummyAtk = addSpirit(s, "p1", D_PURPLE_C5, 1)
    s.players.p1.hand = ["CB06-X01"]
    act(s, "p1", { type: "attack", instanceId: dummyAtk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const faiz = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-X01")!
    assert(faiz !== undefined, "CB06-X01 赤C5以上に煌臨できる")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    const oppBlk = addSpirit(s, "p2", D_OPP_C8, 1) // BP12000
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: faiz.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "block", instanceId: oppBlk.instanceId })
    assert(s.players.p2.life < lifeBefore, "CB06-X01 ブロックされたときシンボル数ぶんライフをリザーブへ")
}

// 27. CB06-X02 キバ エンペラーフォーム（Lv2アタック時コア3以下破壊＋ライフ1トラッシュ）
console.log("=== 27. CB06-X02 ===")
{
    const s = setup({ phase: "attack" })
    const kibaEmp = addSpirit(s, "p1", "CB06-X02", 3) // Lv2
    const opp = addSpirit(s, "p2", D_OPP_C5, 3)
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: kibaEmp.instanceId })
    assert(s.players.p2.trashCards.includes(opp.cardId) && s.players.p2.life === lifeBefore - 1, "CB06-X02 Lv2アタック時でコア3以下破壊＆ライフ1トラッシュ")
}

// 28. CB06-X03 ホースオルフェノク 疾走態（召喚時BP10000以下破壊→1コスト召喚）
console.log("=== 28. CB06-X03 ===")
{
    const s = setup()
    const opp = addSpirit(s, "p2", D_OPP_C5, 1)
    s.players.p1.hand = ["CB06-X03", D_RED_C5]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.trashCards.includes(opp.cardId), "CB06-X03 召喚時BP10000以下破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_RED_C5), "CB06-X03 破壊後に赤C6以下を1コスト召喚")
}

// 29. CB06-X04 エグゼイド ムテキゲーマー（白C7以上煌臨 / Lv2アタック時デッキ下戻し＋ターン1回復）
console.log("=== 30. 手札・手元・トラッシュからの1コスト召喚と、超クライマックスフォームの《煌臨》 ===")
{
    // 相手によって「レーザー」を含むスピリットが破壊されたとき。同じ名前（自分自身）は除く
    for (const [name, ok] of [["CB06-050", true], ["CB06-057", false]] as const) {
        const s = setup({ interactive: true })
        s.players.p1.trashCards = ["CB06-057"]
        const own = addSpirit(s, "p1", name, 1)
        const foe = addSpirit(s, "p2", D_OPP_C3, 1)
        resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, own.instanceId)
        for (let i = 0; i < 6 && s.pendingChoice; i++) act(s, s.pendingChoice.pid, s.pendingChoice.options ? { type: "resolveChoice", option: s.pendingChoice.options[0]! } : { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB06-057") === ok, `CB06-057 ${name}が破壊されたとき、トラッシュから召喚できる＝${ok}`)
    }
    // 「電王」の召喚で、手札のモモタロスを召喚できる。ほかの名前では聞かない
    for (const [name, ok] of [["CB06-055", true], ["CB06-047", false]] as const) {
        const s = setup({ interactive: true })
        s.players.p1.hand = [name, "CB06-070"]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        for (let i = 0; i < 8 && s.pendingChoice; i++) act(s, s.pendingChoice.pid, s.pendingChoice.options ? { type: "resolveChoice", option: s.pendingChoice.options[0]! } : { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        assert(!s.players.p1.hand.includes("CB06-070") === ok, `CB06-070 ${name}の召喚で召喚できる＝${ok}`)
    }
    // 《煌臨》：コスト8以上の「電王」に重なり、そのときもモモタロスを召喚できる。「電王」でないスピリットには重ねられない
    const s = setup({ phase: "attack", interactive: true, soulCore: true })
    const host = addSpirit(s, "p1", "CB06-063", 1)
    const kamen = addSpirit(s, "p1", D_KAMEN_C4, 1)
    s.players.p1.hand = ["CB06-063", "CB06-070"]
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kamen.instanceId }) !== null, "CB06-063 「電王」でないスピリットには煌臨できない")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    for (let i = 0; i < 8 && s.pendingChoice; i++) act(s, s.pendingChoice.pid, s.pendingChoice.options ? { type: "resolveChoice", option: s.pendingChoice.options[0]! } : { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    assert((host.kourinOrigins?.length ?? 0) === 1, "CB06-063 「電王」コスト8以上に煌臨できる")
    assert(!s.players.p1.hand.includes("CB06-070"), "CB06-070 「電王」の《煌臨》でも召喚できる")
}

console.log("=== 31. ブロック時の付与と、「ブロックされない」の条件 ===")
{
    const b = setup({ phase: "attack", turn: "p2" })
    addSpirit(b, "p1", "CB06-051", 3)
    const exaid = addSpirit(b, "p1", D_EXAID, 1)
    const foe = addSpirit(b, "p2", D_OPP_C3, 1)
    const base = effectiveBp(b, "p1", exaid)
    act(b, "p2", { type: "attack", instanceId: foe.instanceId })
    passBothFlash(b)
    act(b, "p1", { type: "block", instanceId: exaid.instanceId })
    assert(effectiveBp(b, "p1", exaid) === base + 3000, "CB06-051 Lv2で付与したブロック時BP+3000が効く")

    const blocked = (cardId: string, prep: (s: GameState, me: ReturnType<typeof addSpirit>) => void): boolean => {
        const s = setup({ phase: "attack" })
        const me = addSpirit(s, "p1", cardId, cardId === "CB06-062" ? 3 : 1)
        prep(s, me)
        const guard = addSpirit(s, "p2", D_OPP_C8, 1)
        act(s, "p1", { type: "attack", instanceId: me.instanceId })
        passBothFlash(s)
        return handleAction(s, "p2", { type: "block", instanceId: guard.instanceId }) === null
    }
    assert(!blocked("CB06-062", (s) => setBurst(s, "p1", D_OPP_BURST)), "CB06-062 自分のバーストがセットされている間はブロックされない")
    assert(blocked("CB06-062", () => {}), "CB06-062 バーストが無ければブロックできる")
    const braves = [D_WHITE_BRAVE1, D_WHITE_BRAVE2, D_WHITE_BRAVE3, D_WHITE_BRAVE4, D_WHITE_BRAVE5]
    const attachAll = (n: number) => (s: GameState, me: ReturnType<typeof addSpirit>) => { for (const id of braves.slice(0, n)) attachBrave(s, "p1", me, createInstance(id, s.turn, 0)) }
    assert(!blocked("CB06-063", attachAll(5)), "CB06-063 シンボル5つ以上ならブロックされない")
    assert(blocked("CB06-063", attachAll(1)), "CB06-063 シンボルが5つ未満ならブロックできる")
}

console.log("=== 32. コアを取る体数（書き方の間違いで効いていなかった欄） ===")
{
    // 「相手のスピリットすべてのコア2個ずつ」（CB06-X02）は、2体いれば4個
    const s = setup({ phase: "main", p1Reserve: 20 })
    addSpirit(s, "p1", D_KAMEN_C4, 1)
    const a = addSpirit(s, "p2", D_OPP_C8, 5)
    const b = addSpirit(s, "p2", D_OPP_C8, 5)
    s.players.p1.hand = ["CB06-X02"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-X02-e1" })
    assert(a.cores === 3 && b.cores === 3, `CB06-X02 すべてから2個ずつ（残り${a.cores}・${b.cores}）`)
    // 「相手のスピリットのコア2個」（CB06-077）は、1個ずつ別の2体からも取れる
    const t = setup({ phase: "main", p1Reserve: 20, interactive: true })
    const c = addSpirit(t, "p2", D_OPP_C8, 5)
    const d = addSpirit(t, "p2", D_OPP_C8, 5)
    t.players.p1.hand = ["CB06-077"]
    act(t, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    act(t, "p1", { type: "resolveChoice", instanceId: c.instanceId })
    act(t, "p1", { type: "resolveChoice", instanceId: d.instanceId })
    assert(c.cores === 4 && d.cores === 4, `CB06-077 2体から1個ずつ取れる（残り${c.cores}・${d.cores}）`)
}

console.log("=== 29. CB06-X04 ===")
{
    const s = setup({ phase: "attack", soulCore: true })
    const host = addSpirit(s, "p1", D_WHITE_C7, 3)
    const dummyAtk = addSpirit(s, "p1", D_KAMEN_C4, 1)
    s.players.p1.hand = ["CB06-X04"]
    act(s, "p1", { type: "attack", instanceId: dummyAtk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const muteki = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB06-X04")!
    assert(muteki !== undefined, "CB06-X04 白C7以上に煌臨できる")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    const opp = addUlt(s, "p2", D_OPP_ULT, 1)
    act(s, "p1", { type: "attack", instanceId: muteki.instanceId })
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === opp.cardId, "CB06-X04 Lv2アタック時で相手アルティメットをデッキ下へ")
    assert(muteki.isRested === false, "CB06-X04 ターンに1回回復する")
}

summary()
