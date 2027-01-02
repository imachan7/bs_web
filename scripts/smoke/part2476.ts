// smoke パート2476（CB13 u04 9枚：CB13-044, 045, 048, 050, 056, 059, 062, 070, 071）
import {
    act,
    assert,
    createGame,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import {
    countSymbols,
    nexusEffectsDisabledFor,
} from "../../shared/rules"
import { effectStoppedFor } from "../../shared/rules/effectStop"
import { opponentCantUseHandCardsActive } from "../../shared/rules/handImmunity"
import { effectiveCost } from "../../shared/cost"
import { summonPreludeSpecs } from "../../shared/rules/summonPrelude"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { deckCopyLimit } from "../../shared/deckLimit"
import type { CardData, GameState, PlayerId } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_COST2 = "BS01-004" // ライト・ブレイドラ（赤・コスト2・BP2000）
const RED_COST5 = "BS01-016" // 鎧竜ディノ・グランド（赤・コスト5・BP5000）
const BLUE_NEXUS = "BS01-116" // 砕かれし星（青・ネクサス）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ---- テスト用仮カード ----
const T_CB_COST3 = reg({
    cardId: "T2476-CB-COST3",
    name: "仮CBコスト3",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["MS", "CB"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_CB_COST4 = reg({
    cardId: "T2476-CB-COST4",
    name: "仮CBコスト4",
    type: "spirit",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["MS", "CB"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_MS_COST3 = reg({
    cardId: "T2476-MS-COST3",
    name: "仮MSコスト3",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_MS_COST2 = reg({
    cardId: "T2476-MS-COST2",
    name: "仮MSコスト2",
    type: "spirit",
    colors: ["blue"],
    cost: 2,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_MS_COST1 = reg({
    cardId: "T2476-MS-COST1",
    name: "仮MSコスト1",
    type: "spirit",
    colors: ["blue"],
    cost: 1,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 1000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_SHIENKI_COST3 = reg({
    cardId: "T2476-SHIENKI-COST3",
    name: "仮支援機コスト3",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["支援機"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_BANSHEE = reg({
    cardId: "T2476-BANSHEE",
    name: "仮ユニコーンガンダム2号機バンシィ",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_ORB_SPIRIT = reg({
    cardId: "T2476-ORB-SPIRIT",
    name: "仮オーブ機体",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: ["white", "white", "white"],
    family: ["MS", "オーブ"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_STRIKE_GUNDAM = reg({
    cardId: "T2476-STRIKE",
    name: "仮エールストライクガンダム",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: ["white", "white", "white"],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_NON_PILOT_BRAVE = reg({
    cardId: "T2476-NON-PILOT-BRAVE",
    name: "仮通常ブレイヴ",
    type: "brave",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["星魂"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: [{ minCost: 1 }],
    braveConditionText: "コスト1以上",
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-NPB-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
        {
            id: "T2476-NPB-e2",
            kind: "triggered",
            trigger: "onAttack",
            whileCombined: true,
            hostKinds: ["spirit"],
            levels: null,
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_BOKAN_NEXUS = reg({
    cardId: "T2476-BOKAN-NEXUS",
    name: "仮母艦ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["母艦"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_GW_NEXUS = "BS44-X09" // 創界神アポローン（創界神ネクサス）

const T_HAND_IMMUNE_NEXUS = reg({
    cardId: "T2476-HAND-IMMUNE",
    name: "仮手札保護ネクサス",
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
    effects: [
        {
            id: "T2476-HI-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "handImmuneForPid" },
        },
    ],
})

const T_SUMMON_COST6 = reg({
    cardId: "T2476-SUMMON-6",
    name: "仮コスト6召喚時",
    type: "spirit",
    colors: ["blue"],
    cost: 6,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-S6-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_SUMMON_COST7 = reg({
    cardId: "T2476-SUMMON-7",
    name: "仮コスト7召喚時",
    type: "spirit",
    colors: ["blue"],
    cost: 7,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-S7-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_SUMMON_BRAVE = reg({
    cardId: "T2476-SUMMON-BRAVE",
    name: "仮ブレイヴ召喚時",
    type: "brave",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: [{ minCost: 1 }],
    braveConditionText: "コスト1以上",
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-SB-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_DESTROY_IMMUNE = reg({
    cardId: "T2476-DESTROY-IMMUNE",
    name: "仮破壊耐性スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-DI-e1",
            kind: "constraint",
            levels: [1],
            constraint: {
                type: "immuneToEffects",
                from: "opponent",
                against: ["spirit", "brave", "nexus", "magic", "ultimate", "burst"],
            },
        },
    ],
})

const T_BLUE_MS_DISCARD2 = reg({
    cardId: "T2476-BLUE-MS-D2",
    name: "仮青MS2破棄",
    type: "spirit",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-D2-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "discard", from: "hand", side: "own", count: 2 },
        },
    ],
})

const T_BLUE_MS_PAY_DISCARD1 = reg({
    cardId: "T2476-BLUE-MS-PAY1",
    name: "仮青MS1破棄コスト",
    type: "spirit",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2476-P1-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: {
                type: "pay",
                cost: { type: "discard", from: "hand", side: "own", count: 1 },
                then: { type: "draw", count: 2 },
            },
        },
    ],
})

const T_DRAW3_COST3 = reg({
    cardId: "T2476-DRAW3-C3",
    name: "仮コスト3ドローマジック",
    type: "magic",
    colors: ["blue"],
    cost: 3,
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
            id: "T2476-D3C3-e1",
            kind: "magic",
            timing: "main",
            action: { type: "draw", count: 3 },
        },
    ],
})

const T_DRAW3_COST4 = reg({
    cardId: "T2476-DRAW3-C4",
    name: "仮コスト4ドローマジック",
    type: "magic",
    colors: ["blue"],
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
            id: "T2476-D3C4-e1",
            kind: "magic",
            timing: "main",
            action: { type: "draw", count: 3 },
        },
    ],
})

const T_RED_PILOT_BRAVE = reg({
    cardId: "T2476-RED-PILOT",
    name: "仮赤パイロット",
    type: "brave",
    colors: ["red"],
    cost: 4,
    reduction: ["red", "red", "red"],
    family: ["パイロット"],
    levels: [{ level: 1, cores: 0, bp: 1000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
    braveCondition: [{ minCost: 1 }],
    braveConditionText: "コスト1以上",
    braveKind: "pilot",
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_COST5_DESTROY_NEXUS = reg({
    cardId: "T2476-C5-DNEXUS",
    name: "仮コスト5ネクサス破壊",
    type: "magic",
    colors: ["red"],
    cost: 5,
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
            id: "T2476-C5DN-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", nexus: "only", count: 1 },
        },
    ],
})

const T_COST6_DESTROY_NEXUS = reg({
    cardId: "T2476-C6-DNEXUS",
    name: "仮コスト6ネクサス破壊",
    type: "magic",
    colors: ["red"],
    cost: 6,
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
            id: "T2476-C6DN-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", nexus: "only", count: 1 },
        },
    ],
})

const T_COST4_DESTROY_NEXUS = reg({
    cardId: "T2476-C4-DNEXUS",
    name: "仮コスト4ネクサス破壊",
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
            id: "T2476-C4DN-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", nexus: "only", count: 1 },
        },
    ],
})

function setup(interactive = false, turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "main"): GameState {
    const s = createGame("p2476", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function clearChoices(s: GameState, prefer: "yes" | "no" = "yes"): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] })
        } else if (pc.kind === "option") {
            const opts = pc.options ?? []
            if (prefer === "no" && pc.optional) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                const chosen =
                    prefer === "no"
                        ? opts.find((o) => o.includes("しない") || o.includes("いいえ") || o.includes("発動しない")) ?? opts[opts.length - 1]!
                        : opts.find((o) => !o.includes("しない") && !o.includes("いいえ")) ?? opts[0]!
                act(s, pc.pid, { type: "resolveChoice", option: chosen })
            }
        } else if (pc.kind === "target") {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card") {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else {
            break
        }
    }
}

// ============================================================================
// 1. CB13-044 ガンダムスローネツヴァイ
// ============================================================================
{
    // 1-a. 【武力介入：コスト5(3)】相手アタックステップのフラッシュで召喚できる／自ターンでは不可
    const s = setup(false, "p2", "attack")
    s.players.p1.hand = ["CB13-044"]
    const attacker = putOnField(s, "p2", RED_VANILLA, 1)
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック宣言")
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "防御側フラッシュ優先権")
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "CB13-044-e1" } })
    assert(err === null, `CB13-044 武力介入召喚成功: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB13-044"), "CB13-044がフィールドに召喚された")

    // 自ターンアタックステップのフラッシュでは武力介入不可
    const s2 = setup(false, "p1", "attack")
    s2.players.p1.hand = ["CB13-044"]
    const ownAtk = putOnField(s2, "p1", RED_VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    act(s2, "p2", { type: "pass" }) // p1へ優先権
    const err2 = act(s2, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "CB13-044-e1" } })
    assert(err2 !== null, "CB13-044 自ターンでは武力介入不可")

    // 1-b. 召喚時／アタック時：コスト合計4まで破壊＋非合体中は相手ブレイヴ破壊なし／合体中は相手ブレイヴ1つ破壊
    const s3 = setup(false, "p1", "main")
    s3.players.p1.hand = ["CB13-044"]
    putOnField(s3, "p2", RED_COST2, 1)
    putOnField(s3, "p2", RED_COST2, 1)
    putOnField(s3, "p2", T_NON_PILOT_BRAVE, 1)
    assert(act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "CB13-044 通常召喚成功")
    assert(s3.players.p2.field.spirits.filter((sp) => sp.cardId === RED_COST2).length === 0, "コスト2×2体を破壊")
    assert(s3.players.p2.field.spirits.some((sp) => sp.cardId === T_NON_PILOT_BRAVE), "非合体中は相手ブレイヴを破壊しない")

    // 合体中アタック時：相手ブレイヴ1つ破壊
    const s4 = setup(false, "p1", "main")
    const zwei = putOnField(s4, "p1", "CB13-044", 3) // Lv2
    const brave = putOnField(s4, "p1", "CB13-062", 0)
    assert(act(s4, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: zwei.instanceId }) === null, "CB13-044 合体成功")
    putOnField(s4, "p2", T_NON_PILOT_BRAVE, 1)
    s4.phase = "attack"
    act(s4, "p1", { type: "attack", instanceId: zwei.instanceId })
    assert(s4.players.p2.field.spirits.length === 0, "合体中アタック時で相手ブレイヴを破壊")

    // 1-c. Lv2 C13B-1：「スローネ」アタック中、相手の非MSスピリットは手札から使用不可／MSスピリットと手札耐性ありは使用可
    refreshLevelAsOverrides(s4)
    assert(opponentCantUseHandCardsActive(s4, "p2", RED_VANILLA), "スローネアタック中：相手の非MSスピリットは使用禁止")
    assert(!opponentCantUseHandCardsActive(s4, "p2", T_MS_COST3), "スローネアタック中：系統MSスピリットは使用可能")
    putOnField(s4, "p2", T_HAND_IMMUNE_NEXUS, 1)
    refreshLevelAsOverrides(s4)
    assert(!opponentCantUseHandCardsActive(s4, "p2", RED_VANILLA), "Q14194：手札耐性ありなら非MSスピリットも使用可能")
}

// ============================================================================
// 2. CB13-045 ガンダムスローネドライ
// ============================================================================
{
    // 2-a. C13B-2：相手効果で「CB」破壊時に通常コストで手札召喚→破壊された1体を疲労で残す
    const s = setup(false, "p2", "main")
    s.players.p1.hand = ["CB13-045"]
    const cbAlly = putOnField(s, "p1", T_CB_COST3, 2)
    const oppSrc = putOnField(s, "p2", RED_VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB13-045"), "CB13-045が手札から召喚された")
    const remained = s.players.p1.field.spirits.find((sp) => sp.instanceId === cbAlly.instanceId)
    assert(remained !== undefined && remained.isRested === true, "破壊されたCBスピリット1体が疲労状態で残った")

    // コスト不足では召喚・残留しない
    const sLow = setup(false, "p2", "main")
    sLow.players.p1.reserve = 1 // コスト4を払えない
    sLow.players.p1.hand = ["CB13-045"]
    putOnField(sLow, "p1", T_CB_COST3, 1)
    resolveAction(sLow, "p2", null, { type: "destroy", count: 1 })
    assert(!sLow.players.p1.field.spirits.some((sp) => sp.cardId === "CB13-045"), "コスト不足でCB13-045は召喚されない")
    assert(sLow.players.p1.field.spirits.length === 0, "召喚できないためCBスピリットも残らない")

    // 2-b. C13B-3：Lv1-2 自分アタックステップ「CB」アタック中、相手の非「母艦」ネクサス無効／「母艦」持ち・非CBアタック中は有効
    const s2 = setup(false, "p1", "attack")
    const drei = putOnField(s2, "p1", "CB13-045", 2) // Lv2
    const nonCb = putOnField(s2, "p1", RED_VANILLA, 1)
    const oppNormalNexus = putOnField(s2, "p2", BLUE_NEXUS, 1)
    const oppBokanNexus = putOnField(s2, "p2", T_BOKAN_NEXUS, 1)
    const oppNonPilotBrave = putOnField(s2, "p2", T_NON_PILOT_BRAVE, 1)
    const oppPilotBrave = putOnField(s2, "p2", "CB13-062", 0)
    s2.battle = { attackerPid: "p1", attackerInstanceId: drei.instanceId, blockerId: null, phase: "flash", flashPassed: { p1: false, p2: false } } as unknown as GameState["battle"]
    refreshLevelAsOverrides(s2)
    assert(nexusEffectsDisabledFor(s2, "p2", oppNormalNexus), "CBアタック中：非母艦ネクサスは効果無効")
    assert(!nexusEffectsDisabledFor(s2, "p2", oppBokanNexus), "CBアタック中：母艦ネクサスは効果有効")
    s2.battle = { attackerPid: "p1", attackerInstanceId: nonCb.instanceId, blockerId: null, phase: "flash", flashPassed: { p1: false, p2: false } } as unknown as GameState["battle"]
    refreshLevelAsOverrides(s2)
    assert(!nexusEffectsDisabledFor(s2, "p2", oppNormalNexus), "非CBアタック中：相手ネクサスは有効")

    // 2-c. C13B-3：Lv2 お互いのアタックステップ、相手の非パイロットブレイヴの効果停止／パイロット・メインステップ・【合体中】効果は止まらない
    assert(effectStoppedFor(s2, "p2", CARD_DB.get(T_NON_PILOT_BRAVE)!, oppNonPilotBrave, false), "アタックステップ中：非パイロットブレイヴ自身の効果は停止")
    assert(!effectStoppedFor(s2, "p2", CARD_DB.get(T_NON_PILOT_BRAVE)!, oppNonPilotBrave, true), "Q26320：【合体中】効果はスピリットの効果として発揮するため停止しない")
    assert(!effectStoppedFor(s2, "p2", CARD_DB.get("CB13-062")!, oppPilotBrave, false), "パイロット持ちブレイヴは停止しない")
    s2.phase = "main"
    refreshLevelAsOverrides(s2)
    assert(!effectStoppedFor(s2, "p2", CARD_DB.get(T_NON_PILOT_BRAVE)!, oppNonPilotBrave, false), "メインステップでは停止しない")
}

// ============================================================================
// 3. CB13-048 ジンクス
// ============================================================================
{
    // 3-a. デッキ29枚OK・30枚NG
    assert(deckCopyLimit(CARD_DB.get("CB13-048")!) === 29, "CB13-048 デッキ上限は29枚")

    // 3-b. C13B-5：相手フィールドに本来のコスト2/3のCB/ガンダムマイスターがあれば完全耐性＋青シンボル5固定
    const s = setup(false, "p1", "main")
    const gnX = putOnField(s, "p1", "CB13-048", 1)
    putOnField(s, "p2", T_CB_COST4, 1) // 印刷コスト4 → 条件未達
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 1, "相手コスト4のみ：青シンボルは通常1")
    const oppCb3 = putOnField(s, "p2", T_CB_COST3, 1) // 印刷コスト3のCB → 条件達成
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 5, "相手コスト3のCBあり：青シンボル5つ固定")
    resolveAction(s, "p2", oppCb3, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === gnX.instanceId), "完全耐性により相手破壊効果を受けない")

    // 3-c. アタック時：2ドロー→2破棄→手札のジンクス召喚／ドローしない場合は破棄せず召喚だけ選べる
    const s1 = setup(true, "p1", "attack")
    const gn1 = putOnField(s1, "p1", "CB13-048", 1)
    s1.players.p1.hand = ["CB13-048", RED_VANILLA, RED_COST2]
    s1.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    act(s1, "p1", { type: "attack", instanceId: gn1.instanceId })
    assert(s1.pendingChoice?.kind === "option", "CB13-048 2ドロー確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    for (let k = 0; k < 2 && s1.pendingChoice?.kind === "card"; k++) {
        const idx = s1.players.p1.hand.findIndex((c) => c !== "CB13-048")
        act(s1, "p1", { type: "resolveChoice", cardIndex: idx >= 0 ? idx : 0 })
    }
    clearChoices(s1, "yes")
    assert(s1.players.p1.field.spirits.filter((sp) => sp.cardId === "CB13-048").length === 2, "2ドロー2破棄後に手札のジンクスを召喚")

    const s2 = setup(true, "p1", "attack")
    const gn2 = putOnField(s2, "p1", "CB13-048", 1)
    s2.players.p1.hand = ["CB13-048", RED_VANILLA]
    act(s2, "p1", { type: "attack", instanceId: gn2.instanceId })
    assert(s2.pendingChoice?.kind === "option", "CB13-048 2ドロー確認")
    act(s2, "p1", { type: "resolveChoice" }) // ドローを断る
    clearChoices(s2, "yes")
    assert(s2.players.p1.trashCards.length === 0, "ドローを断った場合は手札破棄しない")
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === "CB13-048").length === 2, "ドローを断っても後段のジンクス召喚はできる")
}

// ============================================================================
// 4. CB13-050 アグリッサ
// ============================================================================
{
    // 4-a. バースト：相手効果で相手手札増加後に無償召喚＋相手手札を4枚になるようランダム破棄（4枚以下なら破棄なし）
    const s = setup(false, "p2", "main")
    s.players.p1.burst = "CB13-050"
    s.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s.players.p2.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    resolveAction(s, "p2", null, { type: "draw", count: 2 }) // 4→6枚
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB13-050"), "バーストでCB13-050を無償召喚")
    assert(s.players.p2.hand.length === 4, "相手手札6枚→4枚になるよう2枚ランダム破棄")

    const s4 = setup(false, "p2", "main")
    s4.players.p1.burst = "CB13-050"
    s4.players.p2.hand = [RED_VANILLA, RED_VANILLA]
    resolveAction(s4, "p2", null, { type: "draw", count: 1 }) // 2→3枚
    assert(s4.players.p2.hand.length === 3, "相手手札3枚（4枚以下）では破棄しない")

    // 4-b. C13B-6：自身のコスト以下の召喚時効果（両陣営）を止める／コスト7以上とブレイヴ召喚時は止まらない
    const s2 = setup(false, "p1", "main")
    putOnField(s2, "p1", "CB13-050", 1) // コスト6
    s2.players.p1.hand = [T_SUMMON_COST6, T_SUMMON_COST7, T_SUMMON_BRAVE]
    const handBefore = s2.players.p1.hand.length
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) // コスト6召喚時→停止
    assert(s2.players.p1.hand.length === handBefore - 1, "コスト6以下の召喚時効果は止まる")
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) // コスト7召喚時→発揮（+1ドロー）
    assert(s2.players.p1.hand.length === handBefore - 1, "コスト7以上の召喚時効果は止まらない")
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) // ブレイヴ召喚時→発揮（+1ドロー）
    assert(s2.players.p1.hand.length === handBefore - 1, "ブレイヴの召喚時効果は止まらない")

    // 4-c. Lv2-3 アタック時：コスト5以下破壊でボイドから自身へ+1コア／破壊不成立なら増えない
    const s3 = setup(false, "p1", "attack")
    const agr = putOnField(s3, "p1", "CB13-050", 3) // Lv2
    putOnField(s3, "p2", RED_COST5, 1)
    act(s3, "p1", { type: "attack", instanceId: agr.instanceId })
    assert(s3.players.p2.field.spirits.length === 0 && agr.cores === 4, "コスト5以下破壊成功でボイドから+1コア")

    const s3b = setup(false, "p1", "attack")
    const agr2 = putOnField(s3b, "p1", "CB13-050", 3)
    putOnField(s3b, "p2", T_DESTROY_IMMUNE, 1)
    act(s3b, "p1", { type: "attack", instanceId: agr2.instanceId })
    assert(agr2.cores === 3, "破壊耐性で破壊できなければコアは増えない")
}

// ============================================================================
// 5. CB13-056 リディ・マーセナス
// ============================================================================
{
    // 5-a. パイロットブレイヴ：コア0召喚・維持可、アタック不可／合体条件 MS/MA コスト3以上（コスト2不可）
    const s = setup(false, "p1", "main")
    s.players.p1.hand = ["CB13-056"]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "CB13-056 コア0召喚成功")
    const riddhe = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB13-056")!
    const ms2 = putOnField(s, "p1", T_MS_COST2, 1)
    const ms3 = putOnField(s, "p1", T_MS_COST3, 1)
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: riddhe.instanceId, hostInstanceId: ms2.instanceId }) !== null, "コスト2には合体不可")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: riddhe.instanceId }) !== null, "スピリット状態のパイロットブレイヴはアタック不可")

    // 5-b. 非「バンシィ」合体アタック時：相手ネクサス破壊＋アタック中このブレイヴのシンボル0固定
    s.phase = "main"
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: riddhe.instanceId, hostInstanceId: ms3.instanceId }) === null, "コスト3のMSに合体成功")
    putOnField(s, "p2", BLUE_NEXUS, 1)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 1, "アタック前はリディの赤シンボル1がある")
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: ms3.instanceId })
    assert(s.players.p2.field.nexuses.length === 0, "合体アタック時で相手ネクサスを破壊")
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 0, "非バンシィ合体アタック中はリディのシンボル0固定")

    // 創界神コア2ボイド＋バンシィ合体時は赤シンボル維持
    const sGw = setup(true, "p1", "main")
    const r2 = putOnField(sGw, "p1", "CB13-056", 0)
    const banshee = putOnField(sGw, "p1", T_BANSHEE, 1)
    act(sGw, "p1", { type: "combineBrave", braveInstanceId: r2.instanceId, hostInstanceId: banshee.instanceId })
    const gw = putOnField(sGw, "p2", T_GW_NEXUS, 3)
    sGw.phase = "attack"
    act(sGw, "p1", { type: "attack", instanceId: banshee.instanceId })
    if (sGw.pendingChoice?.kind === "option") {
        const gwOpt = sGw.pendingChoice.options!.find((o) => o.includes("創界神")) ?? sGw.pendingChoice.options![1]!
        act(sGw, "p1", { type: "resolveChoice", option: gwOpt })
    }
    clearChoices(sGw, "yes")
    assert(gw.cores === 1, "創界神コア2ボイドモードでコア3→1")
    refreshLevelAsOverrides(sGw)
    assert(countSymbols(sGw.players.p1, ["red"]) === 2, "バンシィ合体アタック時はリディの赤シンボル1を維持（バンシィ1+リディ1=2）")
}

// ============================================================================
// 6. CB13-059 ムウ・ラ・フラガ
// ============================================================================
{
    // 6-a. 合体条件：支援機＆コスト3以上OK／コスト2不可。合体アタック時：BP4000以下バウンス＋ボイドから+1コア
    const s = setup(false, "p1", "main")
    const mu = putOnField(s, "p1", "CB13-059", 0)
    const ms2 = putOnField(s, "p1", T_MS_COST2, 1)
    const shienki = putOnField(s, "p1", T_SHIENKI_COST3, 1)
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: mu.instanceId, hostInstanceId: ms2.instanceId }) !== null, "コスト2には合体不可")
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: mu.instanceId, hostInstanceId: shienki.instanceId }) === null, "コスト3支援機に合体成功")
    putOnField(s, "p2", RED_COST2, 1) // BP2000 <= 4000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: shienki.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "BP4000以下をバウンス")
    assert(shienki.cores === 2, "ボイドからコア1個追加")

    // 6-b. C13B-7：【合体中】相手アタックステップのライフ減少時にデッキ下戻しでライフ減少無効／2枚目でも同一ゲーム中2回目不可（Q21130）
    const s2 = setup(true, "p1", "main")
    const mu1 = putOnField(s2, "p1", "CB13-059", 0)
    const host1 = putOnField(s2, "p1", T_SHIENKI_COST3, 1)
    act(s2, "p1", { type: "combineBrave", braveInstanceId: mu1.instanceId, hostInstanceId: host1.instanceId })
    const mu2 = putOnField(s2, "p1", "CB13-059", 0)
    const host2 = putOnField(s2, "p1", T_MS_COST3, 1)
    act(s2, "p1", { type: "combineBrave", braveInstanceId: mu2.instanceId, hostInstanceId: host2.instanceId })
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    const lifeBefore = s2.players.p1.life
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.pendingChoice?.kind === "option", "ムウ・ラ・フラガ1回目のライフガード確認が出る")
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    clearChoices(s2, "yes")
    assert(s2.players.p1.life === lifeBefore, "1回目はデッキ下戻しでライフが減らない")
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p1.life === lifeBefore - 1, "Q21130：2枚目でも同一ゲーム中は2回目不可でライフが減る")
}

// ============================================================================
// 7. CB13-062 パトリック・コーラサワー
// ============================================================================
{
    // 7-a. 自分エンドステップにトラッシュから1枚手札に戻せる／2枚あっても同ターン1枚だけ（Q21141）
    const s = setup(false, "p1", "attack")
    s.players.p1.trashCards = ["CB13-062", "CB13-062"]
    s.players.p1.hand = []
    act(s, "p1", { type: "endTurn" })
    assert(s.players.p1.hand.filter((c) => c === "CB13-062").length === 1, "エンドステップに1枚手札に戻る")
    assert(s.players.p1.trashCards.filter((c) => c === "CB13-062").length === 1, "Q21141：同ターンに2枚目は戻らない")

    // 7-b. 合体条件：コスト2「MS」OK／コスト1不可
    const s2 = setup(false, "p1", "main")
    const pat = putOnField(s2, "p1", "CB13-062", 0)
    const ms1 = putOnField(s2, "p1", T_MS_COST1, 1)
    const ms2 = putOnField(s2, "p1", T_BLUE_MS_DISCARD2, 1)
    assert(act(s2, "p1", { type: "combineBrave", braveInstanceId: pat.instanceId, hostInstanceId: ms1.instanceId }) !== null, "コスト1には合体不可")
    assert(act(s2, "p1", { type: "combineBrave", braveInstanceId: pat.instanceId, hostInstanceId: ms2.instanceId }) === null, "コスト2以上MSに合体成功")

    // 7-c. C13B-8：自アタックステップ中、青「MS」の2破棄が1破棄になる（Q21142）
    s2.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: ms2.instanceId })
    assert(s2.players.p1.hand.length === 2, "Q21142：2枚破棄が-1されて1枚破棄（手札3→2）")

    // Q21143：1枚破棄コスト効果は0枚になり不成立（ドローされない）
    const s3 = setup(false, "p1", "main")
    const pat3 = putOnField(s3, "p1", "CB13-062", 0)
    const payHost = putOnField(s3, "p1", T_BLUE_MS_PAY_DISCARD1, 1)
    act(s3, "p1", { type: "combineBrave", braveInstanceId: pat3.instanceId, hostInstanceId: payHost.instanceId })
    s3.players.p1.hand = [RED_VANILLA]
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: payHost.instanceId })
    assert(s3.players.p1.hand.length === 1, "Q21143：1枚破棄コストが0枚になり不成立（手札1のまま・ドローなし）")
}

// ============================================================================
// 8. CB13-070 ラー・カイラム［UC］
// ============================================================================
{
    // 8-a. 【弾幕：コスト5以下】コスト5以下を受けない／コスト6以上は受ける
    const s = setup(false, "p2", "main")
    putOnField(s, "p1", "CB13-070", 1)
    s.players.p2.hand = [T_COST5_DESTROY_NEXUS, T_COST6_DESTROY_NEXUS]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.length === 1, "弾幕5以下：コスト5の破壊を受けない")
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.length === 0, "弾幕5以下：コスト6の破壊は受ける")

    // 8-b. フラッシュ：自身疲労で相手BP6000以下破壊→1ドロー／破壊不成立ならドローしない
    const s2 = setup(false, "p1", "attack")
    const ra = putOnField(s2, "p1", "CB13-070", 1)
    const atk = putOnField(s2, "p1", RED_VANILLA, 1)
    putOnField(s2, "p2", RED_COST5, 1) // BP5000 <= 6000
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s2, "p2", { type: "pass" }) // p1へフラッシュ優先権
    const h0 = s2.players.p1.hand.length
    const errAct = act(s2, "p1", { type: "activateAbility", instanceId: ra.instanceId, effectId: "CB13-070-e2" })
    assert(errAct === null, `CB13-070 フラッシュ起動成功: ${errAct ?? ""}`)
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p1.hand.length === h0 + 1, "破壊成功で1ドロー")

    const s2b = setup(false, "p1", "attack")
    const ra2 = putOnField(s2b, "p1", "CB13-070", 1)
    const atk2 = putOnField(s2b, "p1", RED_VANILLA, 1)
    putOnField(s2b, "p2", T_DESTROY_IMMUNE, 1)
    act(s2b, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(s2b, "p2", { type: "pass" })
    const h0b = s2b.players.p1.hand.length
    act(s2b, "p1", { type: "activateAbility", instanceId: ra2.instanceId, effectId: "CB13-070-e2" })
    assert(s2b.players.p1.hand.length === h0b, "破壊できなければドローしない")

    // 8-c. C13B-9：Lv2 自分メインステップ、相手コスト5以上ありで手札の赤パイロットブレイヴ全軽減（任意・個体ごとターン1回：Q23847）
    const s3 = setup(false, "p1", "main")
    const raA = putOnField(s3, "p1", "CB13-070", 1) // Lv1
    const oppCost4 = putOnField(s3, "p2", T_CB_COST4, 1)
    const originHand = { zone: "hand" as const, index: 0 }
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 0, "Lv1・相手コスト4以下は全軽減候補なし")
    raA.cores = 2 // Lv2にするが、相手コスト4以下のみ
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 0, "相手コスト4以下のみでは全軽減候補なし")
    s3.players.p2.field.spirits = s3.players.p2.field.spirits.filter((sp) => sp.instanceId !== oppCost4.instanceId)
    putOnField(s3, "p2", RED_COST5, 1)
    const raB = putOnField(s3, "p1", "CB13-070", 2) // 2つ目Lv2
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 2, "Lv2・相手コスト5以上で2つとも全軽減候補になる")
    s3.players.p1.hand = [T_RED_PILOT_BRAVE, T_RED_PILOT_BRAVE, T_RED_PILOT_BRAVE, T_RED_PILOT_BRAVE]
    const res0 = s3.players.p1.reserve
    // 1回目：使わずに召喚できる。通常軽減（赤2）でコスト2を支払い、ターン1回の回数は消費しない
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 0 })
    assert(s3.players.p1.reserve === res0 - 2, "使わずに召喚すると通常軽減（コスト2）")
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 2, "使わなかったため2つとも未使用のまま")
    // 2回目：1つ目のラー・カイラムを使って全軽減（コスト1）
    act(s3, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 0,
        preludeTargets: [{ effectId: "CB13-070-e3", sourceInstanceId: raA.instanceId, instanceIds: [raA.instanceId] }],
    })
    assert(s3.players.p1.reserve === res0 - 3, "2回目に1つ目を使ってコスト1支払い")
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 1, "1つ目だけ消費され2つ目が残る")
    // 3回目：2つ目のラー・カイラムを使って全軽減（Q23847）
    act(s3, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 0,
        preludeTargets: [{ effectId: "CB13-070-e3", sourceInstanceId: raB.instanceId, instanceIds: [raB.instanceId] }],
    })
    assert(s3.players.p1.reserve === res0 - 4, "Q23847：2つ目のラー・カイラムで3回目もコスト1支払い")
    assert(summonPreludeSpecs(s3, "p1", T_RED_PILOT_BRAVE, originHand).length === 0, "2つとも使用済み")
    // 4回目：どちらも使用済み→通常軽減（赤2）でコスト2
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 0 })
    assert(s3.players.p1.reserve === res0 - 6, "2つとも使用済みのため4回目は通常軽減（コスト2）")

    // 8-d. CPU（legalMoves）：通常コスト（3）が払えず全軽減（1）なら払えるとき、preludeTargets 付きで召喚手を出す
    const s4 = setup(false, "p1", "main")
    const raCpu = putOnField(s4, "p1", "CB13-070", 2)
    putOnField(s4, "p2", RED_COST5, 1)
    s4.players.p1.hand = [T_RED_PILOT_BRAVE]
    s4.players.p1.reserve = 0 // 場のラー・カイラムの2コアのみ（通常コスト3は払えないが、全軽減コスト1なら払える）
    s4.players.p1.soulCore = null
    const cpuMoves = enumerateLegalMoves(s4, "p1")
    const usedRa = cpuMoves.some(
        (m) =>
            m.action.type === "summon" &&
            m.action.preludeTargets?.some((t) => t.effectId === "CB13-070-e3" && t.sourceInstanceId === raCpu.instanceId),
    )
    assert(usedRa, "CPU が通常コスト不足時にラー・カイラムの全軽減 preludeTargets 付き召喚手を生成する")
}

// ============================================================================
// 9. CB13-071 クサナギ
// ============================================================================
{
    // 9-a. 【弾幕：コスト4以下】コスト4以下を受けない／コスト5以上は受ける
    const s = setup(false, "p2", "main")
    putOnField(s, "p1", "CB13-071", 1)
    s.players.p2.hand = [T_COST4_DESTROY_NEXUS, T_COST5_DESTROY_NEXUS]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.length === 1, "弾幕4以下：コスト4の破壊を受けない")
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.length === 0, "弾幕4以下：コスト5の破壊は受ける")

    // 9-b. C13B-10：相手ターンに本来のコスト3以下の相手効果で3枚ドロー→3枚破棄（2つで6枚）／コスト4以上や自分ターンでは誘発しない
    const s2 = setup(false, "p2", "main")
    putOnField(s2, "p1", "CB13-071", 1)
    s2.players.p2.hand = [T_DRAW3_COST3, RED_VANILLA, RED_VANILLA]
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) // 使用後手札2→+3=5→-3=2
    assert(s2.players.p2.hand.length === 2, "Q23849：コスト3以下効果で3枚増えた相手が手札3枚破棄")

    putOnField(s2, "p1", "CB13-071", 1)
    s2.players.p2.hand = [T_DRAW3_COST3, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 使用後4→+3=7→-6=1
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p2.hand.length === 1, "Q23850：クサナギ2つで同時発揮し合計6枚破棄")

    s2.players.p2.hand = [T_DRAW3_COST4, RED_VANILLA] // 使用後1→+3=4
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p2.hand.length === 4, "本来のコスト4以上の効果では誘発しない")

    // 9-c. Lv2：「ストライクガンダム」か「オーブ」スピリット召喚時のみ白シンボル3固定／Lv1やマジックは白1
    const s3 = setup(false, "p1", "main")
    const kusa = putOnField(s3, "p1", "CB13-071", 0) // Lv1
    const orbCard = CARD_DB.get(T_ORB_SPIRIT)!
    const strikeCard = CARD_DB.get(T_STRIKE_GUNDAM)!
    assert(effectiveCost(s3, "p1", orbCard) === 3, "Lv1では通常白軽減1（コスト4-1=3）")
    kusa.cores = 1 // Lv2
    assert(effectiveCost(s3, "p1", orbCard) === 1, "Lv2：系統オーブ召喚で白軽減3（コスト4-3=1）")
    assert(effectiveCost(s3, "p1", strikeCard) === 1, "Lv2：ストライクガンダム召喚で白軽減3（コスト4-3=1）")
}

for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("part2476 OK (CB13 u04 9枚)")
