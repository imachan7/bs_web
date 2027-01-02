// smoke パート2489（CB15 u06 10枚：CB15-064・068・069・071・074・075・076・077・078・079、および部品 C15B-10〜C15B-15）
import { splitDeckName } from "../../shared/rules/cardFace"
import {
    act,
    assert,
    createGame,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB, createInstance } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { checkAuraCondition, matchesBraveCondition } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { matchesPick } from "../../server/src/logic/actions/revealAction"
import type { CardData, CardInstance, GameState } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, splitDeckName(card))
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ── テスト用仮カード ───────────────────────────────────────────────────────

// 召喚時1ドロー（Lv1-2）を持つ相手スピリット
const OPP_SUMMON_LV1 = reg({
    cardId: "T2489-OPP-SUMMON-LV1",
    name: "仮召喚時Lv1スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 2000 }, { level: 2, cores: 3, bp: 4000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1･Lv2『このスピリットの召喚時』自分はデッキから1枚ドローする。",
    effects: [{ id: "T2489-OPP-SUMMON-LV1-e1", kind: "triggered", trigger: "onSummon", optional: false, levels: [1, 2], action: { type: "draw", count: 1 } }],
})

// Lv2限定の召喚時ドロー（Q14530：Lv1のサウザーは発揮できない）
const OPP_SUMMON_LV2 = reg({
    cardId: "T2489-OPP-SUMMON-LV2",
    name: "仮召喚時Lv2限定スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 2000 }, { level: 2, cores: 3, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv2『このスピリットの召喚時』自分はデッキから2枚ドローする。",
    effects: [{ id: "T2489-OPP-SUMMON-LV2-e1", kind: "triggered", trigger: "onSummon", optional: false, levels: [2], action: { type: "draw", count: 2 } }],
})

// ゲーム中1回（同名）の召喚時効果を持つ相手スピリット（Q14527）
const OPP_SUMMON_ONCE_GAME = reg({
    cardId: "T2489-OPP-ONCE-GAME",
    name: "仮ゲーム1回召喚時スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットの召喚時』ゲーム中に1回、自分はデッキから1枚ドローする。",
    effects: [{ id: "T2489-OPP-ONCE-GAME-e1", kind: "triggered", trigger: "onSummon", optional: false, levels: [1], oncePerGameByName: true, action: { type: "draw", count: 1 } }],
})

// 重装甲：紫を持つスピリット（Q14529：サウザーの効果は紫を含むため防がれる）
const HEAVY_ARMOR_PURPLE = reg({
    cardId: "T2489-HA-PURPLE",
    name: "仮重装甲紫スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1【重装甲：紫】",
    effects: [{ id: "T2489-HA-PURPLE-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["purple"] }],
})

// 召喚時に相手のBP5000以下を破壊するブレイヴ（Q14528/Q14529）
const OPP_SUMMON_BRAVE = reg({
    cardId: "T2489-OPP-BRAVE",
    name: "仮召喚時ブレイヴ",
    type: "brave",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 1 },
    braveKind: "normal",
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このブレイヴの召喚時』BP5000以下の相手のスピリット1体を破壊する。",
    effects: [{ id: "T2489-OPP-BRAVE-e1", kind: "triggered", trigger: "onSummon", optional: false, levels: [1], action: { type: "destroy", count: 1, filter: { maxBp: 5000 } } }],
})

// ウィザード名スピリット（赤単色 / 黄単色）と6色ブレイヴ（Q26355）
const WIZARD_SPIRIT = reg({
    cardId: "T2489-WIZARD",
    name: "仮仮面ライダーウィザード",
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
})

const SIX_COLOR_BRAVE = reg({
    cardId: "T2489-SIX-BRAVE",
    name: "仮6色ブレイヴ",
    type: "brave",
    colors: ["red", "purple", "green", "white", "yellow", "blue"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 1 },
    braveKind: "normal",
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// 装甲：黄を持つ相手スピリット（BP10000。Q26355/Q26356：赤指定なら破壊でき、黄指定なら防がれる）
const ARMOR_YELLOW_10K = reg({
    cardId: "T2489-ARMOR-Y",
    name: "仮装甲黄スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 5,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 10000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1【装甲：黄】",
    effects: [{ id: "T2489-ARMOR-Y-e1", kind: "keyword", keyword: "armor", levels: [1], colors: ["yellow"] }],
})

// 仮面＆導魔マジック（コスト4・メイン＆フラッシュ両持ち：Q21173）
const KAMEN_DOMA_MAGIC_4 = reg({
    cardId: "T2489-KD-MAGIC4",
    name: "仮導魔マジック4",
    type: "magic",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["仮面", "導魔"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "メイン：自分はデッキから2枚ドローする。\nフラッシュ：自分はデッキから1枚ドローする。",
    effects: [
        { id: "T2489-KD-MAGIC4-e1", kind: "magic", timing: "main", action: { type: "draw", count: 2 } },
        { id: "T2489-KD-MAGIC4-e2", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } },
    ],
})

// 仮面＆導魔マジック（コスト7・CB15-068対象外）
const KAMEN_DOMA_MAGIC_7 = reg({
    cardId: "T2489-KD-MAGIC7",
    name: "仮導魔マジック7",
    type: "magic",
    colors: ["yellow"],
    cost: 7,
    reduction: [],
    family: ["仮面", "導魔"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：自分はデッキから1枚ドローする。",
    effects: [{ id: "T2489-KD-MAGIC7-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
})

// CB15-069 Q23864 用：滅/亡/迅/雷/アーク を複数含む紫コスト4以上カード群
const ARK_ZERO_C4 = reg({
    cardId: "T2489-ARK-ZERO",
    name: "仮面ライダーアークゼロ",
    type: "spirit",
    colors: ["purple"],
    cost: 6,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const HOROBI_ARK_C4 = reg({
    cardId: "T2489-HOROBI-ARK",
    name: "仮面ライダー滅 アークスコーピオン",
    type: "spirit",
    colors: ["purple"],
    cost: 6,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const METSUBOU_C4 = reg({
    cardId: "T2489-METSUBOU",
    name: "仮滅亡迅雷スピリット",
    type: "spirit",
    colors: ["purple"],
    cost: 5,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const HOROBI_C3 = reg({
    cardId: "T2489-HOROBI-C3",
    name: "仮滅コスト3スピリット",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// CB15-071 用：イズ（創界神）＆ゼロワン（スピリット）
const IZU_GW = reg({
    cardId: "T2489-IZU-GW",
    name: "飛電インテリジェンス社長秘書・イズ",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: { per: "turn", on: ["summonOrKourin"] } },
    coreLimit: null,
    colors: ["green"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "CP",
    limited: false,
    effect: "",
    effects: [],
})
const ZERO_ONE_SP = reg({
    cardId: "T2489-ZERO-ONE",
    name: "仮仮面ライダーゼロワン",
    type: "spirit",
    colors: ["green"],
    cost: 4,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// CB15-074 サバイブ（Q26348〜Q26351）用：龍騎 ［2］・龍騎サバイブ・龍騎 ブランク体・2シンボル相手
const RYUKI_2 = reg({
    cardId: "T2489-RYUKI2",
    name: "仮面ライダー龍騎 ［2］",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const RYUKI_SURVIVE = reg({
    cardId: "T2489-RYUKI-SURVIVE",
    name: "仮面ライダー龍騎サバイブ",
    type: "spirit",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red", "red"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})
const RYUKI_BLANK = reg({
    cardId: "T2489-RYUKI-BLANK",
    name: "仮面ライダー龍騎 ブランク体",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const TWO_SYM_OPP = reg({
    cardId: "T2489-TWO-SYM",
    name: "仮2シンボル相手",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["red", "red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// CB15-075 用：召喚時ドロー持ちの仮面＆戦騎スピリット
const KAMEN_SENKI_SUMMON = reg({
    cardId: "T2489-KS-SUMMON",
    name: "仮仮面戦騎召喚時",
    type: "spirit",
    colors: ["purple"],
    cost: 4,
    reduction: [],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットの召喚時』自分はデッキから2枚ドローする。",
    effects: [{ id: "T2489-KS-SUMMON-e1", kind: "triggered", trigger: "onSummon", optional: false, levels: [1], action: { type: "draw", count: 2 } }],
})

// CB15-077 用：緑の「W」スピリット（オープン効果持ち）＆「アクセル」スピリット
const W_GREEN_OPENER = reg({
    cardId: "T2489-W-OPENER",
    name: "仮仮面ライダーW 緑",
    type: "spirit",
    colors: ["green"],
    cost: 4,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const ACCEL_SPIRIT = reg({
    cardId: "T2489-ACCEL",
    name: "仮仮面ライダーアクセル",
    type: "spirit",
    colors: ["green"],
    cost: 4,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// コスト7スピリット（CB15-078 手札戻し対象外・デッキ下戻し対象）
const COST7_SPIRIT = reg({
    cardId: "T2489-COST7",
    name: "仮コスト7スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 7,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

function setupMain(turn: "p1" | "p2" = "p1"): GameState {
    const s = createGame("p2489", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.turn = 2
    s.turnPlayer = turn
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function makeBraveInst(instanceId: string, cardId: string, cores = 0): CardInstance {
    return { ...createInstance(cardId, 0, cores), instanceId }
}

function addGrandwalker(s: GameState, pid: "p1" | "p2", cardId: string, cores = 3): CardInstance {
    const gw: CardInstance = makeBraveInst(`gw_${Math.random().toString(36).slice(2, 8)}`, cardId, cores)
    s.players[pid].field.grandwalkers.push(gw)
    refreshLevelAsOverrides(s)
    return gw
}

// =========================================================================
// 1. CB15-064 仮面ライダーサウザー + C15B-10（Q14523〜Q14530）
// =========================================================================
console.log("=== 1. CB15-064 仮面ライダーサウザー + C15B-10 ===")
{
    // 1a. バースト発動（相手スピリット召喚時発揮後）→ 無償召喚 → 相手の召喚時効果を借りて1ドロー → バースト召喚なのでその相手スピリットを破壊
    const s = setupMain("p2")
    s.players.p1.burst = "CB15-064"
    s.players.p2.hand = [OPP_SUMMON_LV1]
    const p1HandBefore = s.players.p1.hand.length
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2が召喚時持ちスピリットを召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB15-064"), "CB15-064がバーストから無償召喚された")
    assert(s.players.p1.hand.length === p1HandBefore + 1, "C15B-10：相手の召喚時1ドローを自分の効果として発揮した")
    assert(s.players.p2.field.spirits.length === 0, "C15B-10：バースト召喚だったため、借りた相手スピリットを破壊した")

    // 1b. 非バースト召喚（通常召喚）：借りた召喚時効果は発揮するが、相手スピリットは破壊しない
    const s2 = setupMain("p1")
    putOnField(s2, "p2", OPP_SUMMON_LV1, 1)
    s2.players.p1.hand = ["CB15-064"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "CB15-064を通常召喚")
    assert(s2.players.p1.hand.length === 1, "通常召喚でも相手の召喚時1ドローを借りて発揮できる")
    assert(s2.players.p2.field.spirits.length === 1, "通常召喚なので借りた相手スピリットは破壊しない")

    // 1c. Q14530：Lv1のサウザーは相手のLv2限定召喚時効果を発揮できない
    const s3 = setupMain("p1")
    putOnField(s3, "p2", OPP_SUMMON_LV2, 3) // 相手はLv2
    s3.players.p1.hand = ["CB15-064"]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "CB15-064をLv1で召喚")
    assert(s3.players.p1.hand.length === 0, "Q14530：Lv1のサウザーは相手のLv2限定召喚時を発揮できない")

    // 1d. Q14527：ゲーム中1回の召喚時効果を自分がすでに使用済みなら借りて発揮できない
    const s4 = setupMain("p1")
    putOnField(s4, "p2", OPP_SUMMON_ONCE_GAME, 1)
    s4.players.p1.usedOncePerGameNames = [CARD_DB.get(OPP_SUMMON_ONCE_GAME)!.name]
    s4.players.p1.hand = ["CB15-064"]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) === null, "CB15-064召喚（ゲーム1回使用済み）")
    assert(s4.players.p1.hand.length === 0, "Q14527：自分がゲーム1回を使用済みなので借りて発揮できない")

    // 1e. Q14528/Q14529：相手のブレイヴ召喚時効果（白）を借りても、サウザー（6色・スピリット）の効果扱いなので【重装甲：紫】で防がれる
    const s5 = setupMain("p1")
    const oppHost = putOnField(s5, "p2", HEAVY_ARMOR_PURPLE, 1)
    const oppBrave: CardInstance = makeBraveInst("b_opp_1", OPP_SUMMON_BRAVE)
    s5.players.p2.field.combinedBraves.push(oppBrave)
    oppHost.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    refreshLevelAsOverrides(s5)
    s5.players.p1.hand = ["CB15-064"]
    assert(act(s5, "p1", { type: "summon", handIndex: 0 }) === null, "CB15-064召喚して相手ブレイヴの召喚時を借りる")
    assert(s5.players.p2.field.spirits.some((sp) => sp.instanceId === oppHost.instanceId), "Q14529：重装甲：紫を持つ相手スピリットはサウザー（紫含む）の効果で破壊されない")

    // 1f. CB15-064-e3：Lv2アタック時にターン1回回復（同ターン2回目とLv1では回復しない）
    const s6 = setupMain("p1")
    const souther = putOnField(s6, "p1", "CB15-064", 2) // Lv2
    s6.phase = "attack"
    assert(act(s6, "p1", { type: "attack", instanceId: souther.instanceId }) === null, "Lv2サウザー1回目アタック")
    assert(souther.isRested === false, "CB15-064-e3：Lv2アタック時に回復する")
    act(s6, "p2", { type: "pass" })
    act(s6, "p1", { type: "pass" })
    act(s6, "p2", { type: "takeLife" })
    assert(act(s6, "p1", { type: "attack", instanceId: souther.instanceId }) === null, "同ターン2回目アタック")
    assert(souther.isRested === true, "CB15-064-e3：同ターン2回目は回復しない")
}

// =========================================================================
// 2. CB15-068 ウィザーソードガン + C15B-11（Q21172・Q21173）
// =========================================================================
console.log("=== 2. CB15-068 ウィザーソードガン + C15B-11 ===")
{
    // 2a. 合体条件：カード名に「ウィザード」を含む
    const s = setupMain("p1")
    const wiz = putOnField(s, "p1", WIZARD_SPIRIT, 1)
    const nonWiz = putOnField(s, "p1", RED_VANILLA, 1)
    assert(matchesBraveCondition(s, "p1", wiz, "CB15-068") === true, "CB15-068：「ウィザード」を含むスピリットに合体できる")
    assert(matchesBraveCondition(s, "p1", nonWiz, "CB15-068") === false, "CB15-068：「ウィザード」を含まないスピリットには合体できない")

    // 2b. C15B-11 & Q21172：トラッシュに2枚あっても仮面&導魔マジック使用で同名ターン1回しか戻らない
    s.players.p1.trashCards = ["CB15-068", "CB15-068"]
    s.players.p1.hand = [KAMEN_DOMA_MAGIC_4]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "仮面&導魔マジックを使用")
    assert(s.players.p1.hand.filter((id) => id === "CB15-068").length === 1, "C15B-11/Q21172：トラッシュから1枚だけ手札に戻り、2枚目は戻らない")
    assert(s.players.p1.trashCards.filter((id) => id === "CB15-068").length === 1, "2枚目はトラッシュに残る")

    // 2c. CB15-068-e2 & Q21173：合体中アタック時フラッシュで手元/手札のコスト6以下仮面&導魔マジックのフラッシュ効果を1コスト使用（メイン効果は使えない・コスト7は不可）
    const s2 = setupMain("p1")
    const host = putOnField(s2, "p1", WIZARD_SPIRIT, 2)
    const brave: CardInstance = makeBraveInst("b_wiz_1", "CB15-068")
    s2.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s2)
    s2.players.p1.tegamoto = [KAMEN_DOMA_MAGIC_4]
    s2.players.p1.hand = [KAMEN_DOMA_MAGIC_7] // コスト7は対象外
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ウィザード合体アタック")
    assert(act(s2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const reserveBefore = s2.players.p1.reserve
    const handBefore = s2.players.p1.hand.length
    assert(act(s2, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "CB15-068-e2" }) === null, "CB15-068-e2を起動して手元のマジックを1コスト使用")
    assert(s2.players.p1.reserve === reserveBefore - 1, "固定1コストのみ支払われた")
    assert(s2.players.p1.tegamoto.length === 0, "手元のマジックが使用された")
    assert(s2.players.p1.hand.length === handBefore + 1, "Q21173：メイン(2ドロー)ではなくフラッシュ効果(1ドロー)が発揮された")
}

// =========================================================================
// 3. CB15-069 衛星アーク + C15B-12（Q23864）
// =========================================================================
console.log("=== 3. CB15-069 衛星アーク + C15B-12 ===")
{
    // 3a. Q23864：アークゼロ・滅アークスコーピオン・滅亡迅雷の3枚がオープンされたら3枚すべて手札に加わる
    const s = setupMain("p1")
    s.players.p1.deck.unshift(ARK_ZERO_C4, HOROBI_ARK_C4, METSUBOU_C4)
    s.players.p1.hand = ["CB15-069"]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "衛星アーク配置")
    assert(s.players.p1.hand.includes(ARK_ZERO_C4) && s.players.p1.hand.includes(HOROBI_ARK_C4) && s.players.p1.hand.includes(METSUBOU_C4), "Q23864/C15B-12：3枚すべて別々の枠に割り当てられて手札に加わった")

    // 3b. コスト3以下は破棄される
    const s2 = setupMain("p1")
    s2.players.p1.deck.unshift(HOROBI_C3, RED_VANILLA, ARK_ZERO_C4)
    s2.players.p1.hand = ["CB15-069"]
    assert(act(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "衛星アーク配置（コスト3混在）")
    assert(s2.players.p1.hand.includes(ARK_ZERO_C4) && !s2.players.p1.hand.includes(HOROBI_C3), "コスト4以上紫のみ回収しコスト3以下は破棄")
    assert(s2.players.p1.trashCards.includes(HOROBI_C3), "コスト3以下はトラッシュへ")

    // 3c. Lv2：相手の効果で破壊された「滅」スピリットが同じ状態（疲労のまま）で残る / バトル破壊やLv1では残らない
    const s3 = setupMain("p1")
    const ark = putOnField(s3, "p1", "CB15-069", 2) // Lv2
    const horobi = putOnField(s3, "p1", HOROBI_ARK_C4, 2)
    horobi.isRested = true
    resolveAction(s3, "p2", null, { type: "destroy", all: true })
    assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === horobi.instanceId && sp.isRested === true), "CB15-069-e2：Lv2で相手効果破壊の「滅」が同じ状態（疲労）で残った")
    ark.cores = 0 // Lv1に落とす
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", null, { type: "destroy", all: true })
    assert(s3.players.p1.field.spirits.length === 0, "CB15-069-e2：Lv1では残れない")

    // 3d. C15B-12 AuraCondition：ownSpiritsCoverNames の二部最大マッチング検証
    const s4 = setupMain("p1")
    putOnField(s4, "p1", HOROBI_ARK_C4, 1) // 「滅」を含む
    putOnField(s4, "p1", METSUBOU_C4, 1) // 「滅」「亡」「迅」「雷」を含む
    assert(checkAuraCondition(s4, "p1", { ownSpiritsCoverNames: { names: ["滅", "亡"], filter: {} } }) === true, "C15B-12：2体で「滅」「亡」を別々に割り当て可能")
    assert(checkAuraCondition(s4, "p1", { ownSpiritsCoverNames: { names: ["滅", "亡", "迅"], filter: {} } }) === false, "C15B-12：2体しかいないので3枠は割り当て不可")
}

// =========================================================================
// 4. CB15-071 衛星ゼア + C15B-13
// =========================================================================
console.log("=== 4. CB15-071 衛星ゼア + C15B-13 ===")
{
    // 4a. 配置時オープン3枚：イズ1枚＋ゼロワン1枚を手札、残りを破棄
    const s = setupMain("p1")
    s.players.p1.deck.unshift(IZU_GW, ZERO_ONE_SP, RED_VANILLA)
    s.players.p1.hand = ["CB15-071"]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "衛星ゼア配置")
    assert(s.players.p1.hand.includes(IZU_GW) && s.players.p1.hand.includes(ZERO_ONE_SP), "CB15-071-e1：イズとゼロワンを手札に加えた")
    assert(s.players.p1.trashCards.includes(RED_VANILLA), "残りは破棄された")

    // 4b. C15B-13：Lv2で相手効果による創界神（イズ）破壊とゼロワンスピリット破壊の両方が同じ状態で残る / Lv1では破壊される
    const s2 = setupMain("p1")
    const zea = putOnField(s2, "p1", "CB15-071", 2) // Lv2
    const izu = addGrandwalker(s2, "p1", IZU_GW, 4)
    const zeroOne = putOnField(s2, "p1", ZERO_ONE_SP, 2)
    zeroOne.isRested = true
    resolveAction(s2, "p2", null, { type: "destroy", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === zeroOne.instanceId && sp.isRested === true), "CB15-071-e2：ゼロワンスピリットが同じ状態で残った")
    resolveAction(s2, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: null })
    assert(s2.players.p1.field.grandwalkers.some((g) => g.instanceId === izu.instanceId && g.cores === 4), "C15B-13：創界神ネクサス（イズ）が相手効果破壊から同じ状態（コア4個）で残った")
    zea.cores = 0 // Lv1に落とす
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: null })
    assert(s2.players.p1.field.grandwalkers.length === 0, "C15B-13：Lv1では創界神ネクサスは破壊される")
}

// =========================================================================
// 5. CB15-074 サバイブ + C15B-14（Q26348〜Q26351）
// =========================================================================
console.log("=== 5. CB15-074 サバイブ + C15B-14 ===")
{
    // 5a. CB15-074-e1：領域を問わずカード名に「ベント」を含む扱い
    const s = setupMain("p1")
    assert(matchesPick("CB15-074", { nameIncludes: "ベント" }, undefined, undefined, s, "p1") === true, "CB15-074-e1：「ベント」を含むカードとして扱われる")

    // 5b. Q26348・Q26349：シンボル2つ以上の相手破壊 ＋ 「仮面ライダー龍騎 ［2］」を戻して「仮面ライダー龍騎サバイブ」を無償召喚（リザーブ0でも戻すスピリットのコアで召喚成立）
    const s2 = setupMain("p1")
    putOnField(s2, "p2", TWO_SYM_OPP, 1)
    putOnField(s2, "p1", RYUKI_2, 1)
    s2.players.p1.hand = ["CB15-074", RYUKI_SURVIVE]
    s2.players.p1.reserve = 4 // サバイブの支払い(4コスト)ちょうど。リザーブ0になっても龍騎［2］のコア1個で龍騎サバイブを召喚できる（Q26348）
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "サバイブを使用")
    assert(s2.players.p2.field.spirits.length === 0, "シンボル2つ以上の相手スピリットを破壊")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === RYUKI_SURVIVE), "Q26348/Q26349：「龍騎 ［2］」を戻して「龍騎サバイブ」を無償召喚した")
    assert(s2.players.p1.hand.includes(RYUKI_2), "「龍騎 ［2］」が手札に戻った")

    // 5c. Q26350：「龍騎サバイブ」を戻して「龍騎サバイブ」を召喚できる
    const s3 = setupMain("p1")
    putOnField(s3, "p1", RYUKI_SURVIVE, 1)
    s3.players.p1.hand = ["CB15-074", RYUKI_SURVIVE]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "龍騎サバイブを戻して龍騎サバイブ召喚")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === RYUKI_SURVIVE) && s3.players.p1.hand.includes(RYUKI_SURVIVE), "Q26350：同名「龍騎サバイブ」でも戻して召喚できる")

    // 5c-2. 手札に戻すのは共通の処理：合体中のブレイヴは手札に行かず、煌臨元カードはトラッシュへ
    {
        const sB = setupMain("p1")
        const host = putOnField(sB, "p1", RYUKI_2, 1)
        const brave = putOnField(sB, "p1", "CB15-065", 1)
        host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        brave.braveCombined = true
        sB.players.p1.field.spirits = sB.players.p1.field.spirits.filter((x) => x !== brave)
        sB.players.p1.field.combinedBraves.push(brave)
        host.kourinOrigins = [RED_VANILLA]
        sB.players.p1.hand = ["CB15-074", RYUKI_SURVIVE]
        assert(act(sB, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "合体・煌臨中のスピリットを戻す")
        assert(sB.players.p1.hand.includes(RYUKI_2) && !sB.players.p1.hand.includes("CB15-065"), "戻るのはスピリットだけ（ブレイヴは手札に行かない）")
        assert(sB.players.p1.hand.includes(RED_VANILLA), "煌臨元カードも一緒に手札に戻る（消えない）")
    }

    // 5d. Q26351：「龍騎 ブランク体」を戻して「龍騎サバイブ」は召喚できない
    const s4 = setupMain("p1")
    putOnField(s4, "p1", RYUKI_BLANK, 1)
    s4.players.p1.hand = ["CB15-074", RYUKI_SURVIVE]
    assert(act(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ブランク体でサバイブ使用")
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === RYUKI_BLANK), "Q26351：「ブランク体」は龍騎サバイブに含まれないため戻せず召喚されない")
    assert(s4.players.p1.hand.includes(RYUKI_SURVIVE), "龍騎サバイブは手札のまま")
}

// =========================================================================
// 6. CB15-075 トリックベント（Q26352）
// =========================================================================
console.log("=== 6. CB15-075 トリックベント ===")
{
    // 6a. CB15-075-e1：軽減シンボルは赤としても扱う
    const s = setupMain("p1")
    putOnField(s, "p1", RED_VANILLA, 1) // 赤シンボル1
    assert(effectiveCost(s, "p1", CARD_DB.get("CB15-075")!) === 3, "CB15-075-e1：赤シンボル1つでコスト4→3に軽減される")

    // 6b. CB15-075-e2：相手による自分のスピリット破壊後バースト → 破壊された仮面&戦騎を召喚時なしで蘇生 ＋ 続けてフラッシュ（コア2個以下破壊）
    const OPP_DESTROY_MAGIC = reg({
        cardId: "TEST-OPP-DESTROY-M",
        name: "相手破壊テストマジック",
        type: "magic",
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "TEST-OPP-DESTROY-M-e1", kind: "magic", timing: "main", action: { type: "destroy", all: true } }],
    })
    const s2 = setupMain("p2")
    putOnField(s2, "p1", KAMEN_SENKI_SUMMON, 1)
    putOnField(s2, "p2", RED_VANILLA, 2) // コア2個
    s2.players.p1.burst = "CB15-075"
    s2.players.p2.hand = [OPP_DESTROY_MAGIC]
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手マジックで自分の仮面&戦騎を破壊")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === KAMEN_SENKI_SUMMON), "CB15-075-e2：破壊された仮面&戦騎をトラッシュから無償召喚した")
    assert(s2.players.p1.hand.length === 0, "CB15-075-e2：ただし召喚時効果（2ドロー）は発揮されない")
    assert(s2.players.p2.field.spirits.length === 0, "CB15-075-e2/e3：thenPayフラッシュで仮面&戦騎がいるためコア2個の相手を破壊した")

    // 6c. CB15-075-e3：仮面&戦騎がいなければコア2個の相手は対象外で、コア1個の相手だけ破壊できる
    const s3 = setupMain("p1")
    putOnField(s3, "p2", RED_VANILLA, 2) // コア2個（対象外）
    putOnField(s3, "p2", RED_VANILLA, 1) // コア1個（対象）
    s3.players.p1.hand = ["CB15-075"]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "仮面&戦騎なしでトリックベント使用")
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]?.cores === 2, "仮面&戦騎がいないためコア1個のみ破壊されコア2個は残る")
}

// =========================================================================
// 7. CB15-076 アークの意志
// =========================================================================
console.log("=== 7. CB15-076 アークの意志 ===")
{
    // 7a. CB15-076-e1：「衛星アーク」の効果でデッキからオープンされたとき手札に加わる
    const s = setupMain("p1")
    s.players.p1.deck.unshift("CB15-076", RED_VANILLA, RED_VANILLA)
    s.players.p1.hand = ["CB15-069"]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "衛星アーク配置でアークの意志をオープン")
    assert(s.players.p1.hand.includes("CB15-076"), "CB15-076-e1：衛星アークのオープンで手札に加わった")

    // 7b. CB15-076-e2：相手スピリット1体のコアを1個になるようにリザーブへ ＋ トラッシュの仮面＆「滅」無償召喚
    const s2 = setupMain("p1")
    const oppSp = putOnField(s2, "p2", RED_VANILLA, 4)
    s2.players.p1.trashCards = [HOROBI_ARK_C4]
    s2.players.p1.hand = ["CB15-076"]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アークの意志を使用")
    assert(oppSp.cores === 1, "CB15-076-e2：相手スピリットのコアが1個になった")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === HOROBI_ARK_C4), "CB15-076-e2：トラッシュの仮面&「滅」を無償召喚した")
}

// =========================================================================
// 8. CB15-077 さあ お前の罪を数えろ！（Q26353・Q26354）
// =========================================================================
console.log("=== 8. CB15-077 さあ お前の罪を数えろ！ ===")
{
    // 8a. CB15-077-e1：緑の「W」スピリットの効果でオープンされたら手札に加わる
    const s = setupMain("p1")
    const wSp = putOnField(s, "p1", W_GREEN_OPENER, 1)
    s.players.p1.deck.unshift("CB15-077")
    resolveAction(s, "p1", wSp, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] })
    assert(s.players.p1.hand.includes("CB15-077"), "CB15-077-e1：緑の「W」スピリットのオープンで手札に加わった")

    // 8b. CB15-077-e2 & Q26354：相手3体以上いるとき2体重疲労 → 自W/アクセル2体回復 → 次の相手リフレッシュステップで回復不可（効果回復は可）
    const s2 = setupMain("p1")
    const o1 = putOnField(s2, "p2", RED_VANILLA, 1)
    const o2 = putOnField(s2, "p2", RED_VANILLA, 1)
    putOnField(s2, "p2", RED_VANILLA, 1) // 相手3体
    const ownW = putOnField(s2, "p1", W_GREEN_OPENER, 1)
    const ownAcc = putOnField(s2, "p1", ACCEL_SPIRIT, 1)
    ownW.isRested = true
    ownAcc.isRested = true
    s2.players.p1.hand = ["CB15-077"]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "さあ お前の罪を数えろ！を使用")
    assert(o1.heavyRested === true && o2.heavyRested === true, "CB15-077-e2：相手2体が重疲労した")
    assert(!(ownW.isRested as boolean) && !(ownAcc.isRested as boolean), "CB15-077-e2：疲労した2体ぶん自分の「W」「アクセル」2体が回復した")
    assert(s2.timedEffects.some((t) => t.until === "nextRefresh" && t.content.some((c) => c.type === "cantRefresh" && c.by === "step")), "Q26354：相手3体以上なので次の相手リフレッシュで回復不可が付与された")
}

// =========================================================================
// 9. CB15-078 シュートベント（Q27705）
// =========================================================================
console.log("=== 9. CB15-078 シュートベント ===")
{
    // 9a. CB15-078-e1：軽減シンボルは赤としても扱う
    const s = setupMain("p1")
    putOnField(s, "p1", RED_VANILLA, 1)
    assert(effectiveCost(s, "p1", CARD_DB.get("CB15-078")!) === 4, "CB15-078-e1：赤シンボル1つでコスト5→4に軽減される")

    // 9b. CB15-078-e2：仮面スピリットのオープンで手札に加わる
    const s2 = setupMain("p1")
    const kamen = putOnField(s2, "p1", W_GREEN_OPENER, 1)
    s2.players.p1.deck.unshift("CB15-078")
    resolveAction(s2, "p1", kamen, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] })
    assert(s2.players.p1.hand.includes("CB15-078"), "CB15-078-e2：仮面スピリットのオープンで手札に加わった")

    // 9c. CB15-078-e3：仮面&戦騎がいれば手札戻し(コスト6以下)＋デッキ下戻しの同時解決、いなければ手札戻しのみ
    const s3 = setupMain("p1")
    putOnField(s3, "p1", RYUKI_2, 1) // 仮面&戦騎
    putOnField(s3, "p2", RED_VANILLA, 1) // コスト1
    putOnField(s3, "p2", COST7_SPIRIT, 1) // コスト7
    s3.players.p1.hand = ["CB15-078"]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "仮面&戦騎ありでシュートベント使用")
    assert(s3.players.p2.field.spirits.length === 0, "CB15-078-e3：2体とも場から戻った")
    assert(s3.players.p2.hand.includes(RED_VANILLA) && s3.players.p2.deck[s3.players.p2.deck.length - 1] === COST7_SPIRIT, "コスト6以下は手札、コスト7はデッキ下に戻った")

    // Q27705：対話モードで同じ1体を重複指定した場合、前述の手札戻しが優先されもう1体は場に残る
    const s4 = setupMain("p1")
    s4.interactiveTargets = true
    putOnField(s4, "p1", RYUKI_2, 1)
    const oA = putOnField(s4, "p2", RED_VANILLA, 1)
    const oB = putOnField(s4, "p2", RED_VANILLA, 1)
    s4.players.p1.hand = ["CB15-078"]
    assert(act(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "対話シュートベント使用")
    assert(s4.pendingChoice !== null, "手札戻し対象選択待ち")
    assert(act(s4, "p1", { type: "resolveChoice", instanceId: oA.instanceId }) === null, "手札戻しにoAを指定")
    assert(s4.pendingChoice !== null, "デッキ下戻し対象選択待ち")
    assert(act(s4, "p1", { type: "resolveChoice", instanceId: oA.instanceId }) === null, "デッキ下戻しにも同じoAを指定（Q27705）")
    assert(s4.players.p2.hand.includes(RED_VANILLA) && s4.players.p2.field.spirits.some((sp) => sp.instanceId === oB.instanceId), "Q27705：重複指定したoAは手札に戻り、oBは場に残った")
}

// =========================================================================
// 10. CB15-079 ストライクウィザード + C15B-15（Q26355・Q26356）
// =========================================================================
console.log("=== 10. CB15-079 ストライクウィザード + C15B-15 ===")
{
    // 10a. CB15-079-e1a/e1b：静的に系統「仮面」「導魔」を持つ（場の外でも参照可）
    const s = setupMain("p1")
    assert(matchesPick("CB15-079", { familyAll: ["仮面", "導魔"] }, undefined, undefined, s, "p1") === true, "CB15-079-e1：系統「仮面」と「導魔」を持つ")

    // 10b. CB15-079-e2：「ウィザード」アタック中に手札/手元のコストが3になる（非アタック時は5のまま）
    const wiz = putOnField(s, "p1", WIZARD_SPIRIT, 1)
    assert(effectiveCost(s, "p1", CARD_DB.get("CB15-079")!) === 4, "非アタック時はコスト5（黄軽減1で4）")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: wiz.instanceId }) === null, "ウィザードでアタック")
    assert(effectiveCost(s, "p1", CARD_DB.get("CB15-079")!) === 2, "CB15-079-e2：ウィザードアタック中はコスト3（黄軽減1で2）")

    // 10c. C15B-15（Q26355・Q26356）：6色ブレイヴ合体「ウィザード」の色から赤を指定 → 【装甲：黄】持ちBP10000をBP-12000で破壊（元の黄は含まない）
    const s2 = setupMain("p1")
    s2.interactiveTargets = true
    const wiz2 = putOnField(s2, "p1", WIZARD_SPIRIT, 1)
    const sixBrave: CardInstance = makeBraveInst("b_six_1", SIX_COLOR_BRAVE)
    s2.players.p1.field.combinedBraves.push(sixBrave)
    wiz2.braveRefs = [{ slot: "single", instanceId: sixBrave.instanceId }]
    refreshLevelAsOverrides(s2)
    putOnField(s2, "p2", ARMOR_YELLOW_10K, 1) // 【装甲：黄】BP10000
    s2.players.p1.hand = ["CB15-079"]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ストライクウィザードを使用")
    assert(Boolean(s2.pendingChoice !== null && s2.pendingChoice.options?.includes("赤") && s2.pendingChoice.options?.length === 6), "Q26355：6色すべてから1色を選べる")
    assert(act(s2, "p1", { type: "resolveChoice", option: "赤" }) === null, "赤を指定")
    assert(s2.players.p2.field.spirits.length === 0, "C15B-15/Q26356：赤1色として扱うため【装甲：黄】持ちBP10000がBP0になり破壊された")

    // 対照：黄を指定した場合は【装甲：黄】に防がれて破壊されない
    const s3 = setupMain("p1")
    s3.interactiveTargets = true
    const wiz3 = putOnField(s3, "p1", WIZARD_SPIRIT, 1)
    const sixBrave3: CardInstance = makeBraveInst("b_six_3", SIX_COLOR_BRAVE)
    s3.players.p1.field.combinedBraves.push(sixBrave3)
    wiz3.braveRefs = [{ slot: "single", instanceId: sixBrave3.instanceId }]
    refreshLevelAsOverrides(s3)
    putOnField(s3, "p2", ARMOR_YELLOW_10K, 1)
    s3.players.p1.hand = ["CB15-079"]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ストライクウィザードを使用（対照）")
    assert(act(s3, "p1", { type: "resolveChoice", option: "黄" }) === null, "黄を指定")
    assert(s3.players.p2.field.spirits.length === 1, "対照：黄を指定すると【装甲：黄】に防がれる")
}

for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("すべてのチェックに合格しました 🎉（part2489）")
