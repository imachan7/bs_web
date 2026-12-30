// smoke パート2073（SD46・SD47 残り8枚・P-3〜P-7・SD46 デッキレシピ）
// 設計参照: docs/design/SD4547_PLAN_gw.md / docs/design/SD4547_PARTS.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    summary,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { DECK_RECIPES } from "../../data/constants"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { cardHasFamily, instColors, keywordMatches } from "../../shared/rules"
import { instanceSymbolCount, instanceSymbolUnits } from "../../shared/rules/symbols"
import { keywordRevealCount } from "../../server/src/logic/keywords/keywordReveal"
import { usableGrandwalkerSkills } from "../../server/src/logic/grandwalker/skill"
import { canPayResolve } from "../../server/src/logic/actions/pay"
import { hasFullEffectImmunity } from "../../shared/rules/resistance"
import { recordPlayerRule } from "../../server/src/logic/state/continuous"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const VANILLA_GREEN = "BS01-053" // ビートビートル（緑・コスト1・BP1000）
const VANILLA_PURPLE = "BS01-027" // ウィル・オーブ（紫・コスト0・BP1000）
const VANILLA_BLUE = "BS08-046" // 戦闘獣バビルーザ（青・スピリット・効果なし・コスト1・BP1000）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const RED_MAGIC = "BS01-114" // バスタースピア（赤マジック）

// テスト用ダミーカード
const D_RED_BP15K = "ZTEST2073-RED-BP15K"
const D_RED_BP16K = "ZTEST2073-RED-BP16K"
const D_GREEN_SPIRIT_OPEN = "ZTEST2073-GREEN-SP-OPEN"
const D_RED_SPIRIT_OPEN = "ZTEST2073-RED-SP-OPEN"
const D_GREEN_NORMAL_NEXUS = "ZTEST2073-GREEN-NORMAL-NX"
const D_GREEN_GW_OPEN = "ZTEST2073-GREEN-GW-OPEN"
const D_GREEN_RED_GW = "ZTEST2073-GREEN-RED-GW"
const D_TSUMEDORI_COST5 = "ZTEST2073-TSUME-C5"
const D_TSUMEDORI_COST4 = "ZTEST2073-TSUME-C4"
const D_FUUIN_WATCHER = "ZTEST2073-FUUIN-WATCHER"
const D_LIFE_LOSS_BURST = "ZTEST2073-LIFE-BURST"
const D_ULT_TARGET = "ZTEST2073-ULT-TARGET"

function mkSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

CARD_DB.set(D_RED_BP15K, mkSpirit(D_RED_BP15K, "テストBP15000", "red", 6, ["地竜"], 15000))
CARD_DB.set(D_RED_BP16K, mkSpirit(D_RED_BP16K, "テストBP16000", "red", 7, ["地竜"], 16000))
CARD_DB.set(D_TSUMEDORI_COST5, mkSpirit(D_TSUMEDORI_COST5, "テスト爪鳥コスト5", "green", 5, ["爪鳥"], 5000))
CARD_DB.set(D_TSUMEDORI_COST4, mkSpirit(D_TSUMEDORI_COST4, "テスト爪鳥コスト4", "green", 4, ["爪鳥"], 4000))
CARD_DB.set(
    D_GREEN_SPIRIT_OPEN,
    mkSpirit(D_GREEN_SPIRIT_OPEN, "テスト緑オープン役", "green", 2, ["爪鳥"], 2000, [
        {
            id: `${D_GREEN_SPIRIT_OPEN}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                ],
            },
        },
    ]),
)
CARD_DB.set(
    D_RED_SPIRIT_OPEN,
    mkSpirit(D_RED_SPIRIT_OPEN, "テスト赤オープン役", "red", 2, ["皇獣"], 2000, [
        {
            id: `${D_RED_SPIRIT_OPEN}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                ],
            },
        },
    ]),
)
CARD_DB.set(D_GREEN_NORMAL_NEXUS, {
    cardId: D_GREEN_NORMAL_NEXUS,
    name: "テスト緑通常ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["green"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_GREEN_GW_OPEN, {
    cardId: D_GREEN_GW_OPEN,
    name: "テスト緑創界神オープン役",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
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
CARD_DB.set(D_GREEN_RED_GW, {
    cardId: D_GREEN_RED_GW,
    name: "テスト緑赤創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
    coreLimit: null,
    colors: ["green", "red"],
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
CARD_DB.set(
    D_FUUIN_WATCHER,
    mkSpirit(D_FUUIN_WATCHER, "テスト封印監視", "green", 2, ["爪鳥"], 2000, [
        {
            id: `${D_FUUIN_WATCHER}-e1`,
            kind: "fieldEvent",
            event: "anyFuuin",
            levels: [1],
            action: { type: "draw", count: 1 },
        },
        {
            id: `${D_FUUIN_WATCHER}-e2`,
            kind: "fieldEvent",
            event: "ownLifeDamaged",
            levels: [1],
            action: { type: "draw", count: 2 },
        },
    ]),
)
CARD_DB.set(D_LIFE_LOSS_BURST, {
    cardId: D_LIFE_LOSS_BURST,
    name: "テストライフ減少後バースト",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${D_LIFE_LOSS_BURST}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "draw", count: 1 },
        },
    ],
})
CARD_DB.set(D_ULT_TARGET, {
    cardId: D_ULT_TARGET,
    name: "テストアルティメット対象",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

function newState(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.priorityPlayer = "p1"
    s.players.p1.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.spirits = []
    s.players.p2.field.ultimates = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    if (getCard(cardId).type === "ultimate") s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    else s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: { instanceId: string; cores: number; soulCoreOn?: boolean }) {
    s.players[pid].reserve -= 1
    inst.cores += 1
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function sealSoul(s: GameState, pid: PlayerId) {
    s.players[pid].reserve -= 1
    s.players[pid].life += 1
    s.players[pid].soulCore = { zone: "life" }
}

function passBothFlash(s: GameState) {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

// ============================================================
// 1. P-3・P-7 キーワード登録（shinhogeki・shinhishou）
// ============================================================
console.log("=== 1. P-3・P-7 キーワード登録 ===")
{
    assert(KEYWORD_REGISTRY.shinhogeki.label === "神砲撃", "P-3: shinhogeki が【神砲撃】で登録されている")
    assert(!keywordMatches("shinhogeki", "hogeki"), "P-3: 【神砲撃】は【砲撃】として扱わない（Q17024）")
    assert(KEYWORD_REGISTRY.shinhogeki.label.includes("砲撃"), "P-3: 【神砲撃】は効果名に「砲撃」を含む")
    assert(KEYWORD_REGISTRY.shinhishou.label === "神飛翔", "P-7: shinhishou が【神飛翔】で登録されている")
    assert(KEYWORD_REGISTRY.nazofuuin.label === "謎封印", "P-5: nazofuuin が【謎封印】で登録されている")
}

// ============================================================
// 2. SD46-001 サンダー・Z・ピューマ
// ============================================================
console.log("=== 2. SD46-001 サンダー・Z・ピューマ ===")
{
    // e1: 召喚時3枚オープン→「茂上 駿太」1枚＋赤/白「界渡/十冠/神皇」スピリット1枚手札→残り破棄
    const s = newState("sd46-001-e1")
    s.players.p1.hand = ["SD46-001"]
    // デッキ先頭（index 0）が上：SD46-CP01、SD46-X01（赤・界渡/神皇）、VANILLA_GREEN（対象外）
    s.players.p1.deck = ["SD46-CP01", "SD46-X01", VANILLA_GREEN, VANILLA_RED]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes("SD46-CP01"), "SD46-001-e1: 茂上 駿太を手札に加える")
    assert(s.players.p1.hand.includes("SD46-X01"), "SD46-001-e1: 赤の界渡/神皇スピリットを手札に加える")
    assert(s.players.p1.trashCards.includes(VANILLA_GREEN), "SD46-001-e1: 残ったカードは破棄する")

    // e1 対話ありで断る
    const sDec = newState("sd46-001-e1-dec", true)
    sDec.players.p1.hand = ["SD46-001"]
    sDec.players.p1.deck = ["SD46-CP01", "SD46-X01", VANILLA_GREEN, VANILLA_RED]
    handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sDec.pendingChoice !== null, "SD46-001-e1: 対話ありで召喚時任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p1.hand.length === 0 && sDec.players.p1.trashCards.length === 0, "SD46-001-e1: 断るとオープンしない")

    // e2: 色とシンボルは白としても扱う（Q17008・Q17009）
    const sCol = newState("sd46-001-e2")
    const puma = putSpirit(sCol, "p1", "SD46-001", 2)
    refreshLevelAsOverrides(sCol)
    const cols = instColors(puma)
    assert(cols.includes("red") && cols.includes("white"), "SD46-001-e2: 赤と白の両色として扱う（Q17008）")
    const units = instanceSymbolUnits(puma)
    assert(instanceSymbolCount(puma) === 1 && units.length === 1 && units[0]!.includes("red") && units[0]!.includes("white"), "SD46-001-e2: シンボル1つで赤/白の両方として扱う（Q17009）")

    // e3/e4/e5: 【封印中】Lv2『自分のアタックステップ』【砲撃】/【煌砲撃】/【神砲撃】のオープン枚数を3枚に
    sCol.phase = "attack"
    assert(keywordRevealCount(sCol, "p1", "hogeki", 2) === 2, "SD46-001-e3: 非封印中では2枚のまま")
    assert(keywordRevealCount(sCol, "p1", "kouhogeki", 2) === 2, "SD46-001-e4: 非封印中では2枚のまま")
    assert(keywordRevealCount(sCol, "p1", "shinhogeki", 2) === 2, "SD46-001-e5: 非封印中では2枚のまま")
    sealSoul(sCol, "p1")
    assert(keywordRevealCount(sCol, "p1", "hogeki", 2) === 3, "SD46-001-e3: 封印中Lv2自アタックステップで【砲撃】3枚")
    assert(keywordRevealCount(sCol, "p1", "kouhogeki", 2) === 3, "SD46-001-e4: 封印中Lv2自アタックステップで【煌砲撃】3枚")
    assert(keywordRevealCount(sCol, "p1", "shinhogeki", 2) === 3, "SD46-001-e5: 封印中Lv2自アタックステップで【神砲撃】3枚")
    puma.cores = 1 // Lv1
    assert(keywordRevealCount(sCol, "p1", "shinhogeki", 2) === 2, "SD46-001-e5: Lv1では2枚のまま")
}

// ============================================================
// 3. SD46-CP01 茂上 駿太 & P-4（usableGrandwalkerSkills の condition 判定）
// ============================================================
console.log("=== 3. SD46-CP01 茂上 駿太 & P-4 ===")
{
    // 配置時《神託》：対象カード（皇獣/コスト3以上・異魔神ブレイヴ）でコア+1
    const s = newState("sd46-cp01-oracle")
    s.players.p1.hand = ["SD46-CP01"]
    // デッキ上から3枚：SD46-001（皇獣・コスト3＝対象）、BS38-CP01（異魔神ブレイヴ＝対象）、VANILLA_RED（コスト1＝対象外）
    s.players.p1.deck = ["SD46-001", "BS38-CP01", VANILLA_RED, VANILLA_GREEN]
    handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === "SD46-CP01")!
    assert(gw !== undefined && gw.cores === 2, `SD46-CP01 神託: 対象2枚でコア2個（実際=${gw?.cores}）`)

    // e2: 【神技：2】Lv1・2 メインステップ 2コアボイド送り→1ドロー（ターン1回）
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD46-CP01-e2" })
    assert(gw.cores === 0 && s.players.p1.hand.length === handBefore + 1, "SD46-CP01-e2: 【神技：2】で1ドロー")
    gw.cores = 2
    const r2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD46-CP01-e2" })
    assert(r2 !== null, "SD46-CP01-e2: ターンに2回目は不可")

    // P-4: 《封印中》【神技：1】Lv2（Q24235：非封印中は通常起動も usableGrandwalkerSkills も不可）
    const sSkill = newState("sd46-cp01-p4")
    const gw2 = putGw(sSkill, "p1", "SD46-CP01", 2) // Lv2
    const opp15 = putSpirit(sSkill, "p2", D_RED_BP15K, 1)
    sSkill.phase = "attack"
    // 非封印中：usableGrandwalkerSkills に SD46-CP01-e3 は入らない
    const skillsUnsealed = usableGrandwalkerSkills(sSkill, "p1", gw2, 0, canPayResolve, null)
    assert(!skillsUnsealed.some((e) => e.id === "SD46-CP01-e3"), "P-4: 非封印中は usableGrandwalkerSkills に e3 が入らない（Q24235）")
    // 通常起動も不可
    const att = putSpirit(sSkill, "p1", VANILLA_RED, 1)
    handleAction(sSkill, "p1", { type: "attack", instanceId: att.instanceId })
    handleAction(sSkill, "p2", { type: "pass" })
    const rUnsealed = handleAction(sSkill, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "SD46-CP01-e3" })
    assert(rUnsealed !== null, "SD46-CP01-e3: 非封印中は通常起動も不可")

    // 封印中：usableGrandwalkerSkills に e3 が入り、通常起動でBP15000以下を破壊できる
    sealSoul(sSkill, "p1")
    const skillsSealed = usableGrandwalkerSkills(sSkill, "p1", gw2, 0, canPayResolve, null)
    assert(skillsSealed.some((e) => e.id === "SD46-CP01-e3"), "P-4: 封印中Lv2なら usableGrandwalkerSkills に e3 が入る")
    const rSealed = handleAction(sSkill, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "SD46-CP01-e3" })
    assert(rSealed === null, `SD46-CP01-e3: 封印中Lv2フラッシュで起動成功（err=${rSealed}）`)
    assert(!sSkill.players.p2.field.spirits.some((x) => x.instanceId === opp15.instanceId), "SD46-CP01-e3: BP15000以下を破壊")
    assert(gw2.cores === 1, "SD46-CP01-e3: コア1個をボイドへ")
}

// ============================================================
// 4. SD46-X02 紅き雷神皇リボル・ティーガ・Z（P-3【神砲撃】＋SD46-CP01-e1 砲撃オープン）
// ============================================================
console.log("=== 4. SD46-X02 紅き雷神皇リボル・ティーガ・Z ===")
{
    // e1a: 召喚時【封印】＆対話ありで断る
    const sDec = newState("sd46-x02-e1a-dec", true)
    sDec.players.p1.hand = ["SD46-X02"]
    sDec.players.p1.reserve = 10
    handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: true })
    assert(sDec.pendingChoice?.kind === "option", "SD46-X02-e1a: 対話ありで【封印】確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice", option: "【封印】しない" })
    assert(sDec.players.p1.soulCore?.zone === "instance", "SD46-X02-e1a: 断るとソウルコアは自身に残る")

    // e1a 実行
    const sSum = newState("sd46-x02-e1a")
    sSum.players.p1.hand = ["SD46-X02"]
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, cores: 2, placeSoulCoreFromReserve: true })
    assert(sSum.players.p1.soulCore?.zone === "life", "SD46-X02-e1a: 召喚時【封印】でライフへ")

    // e1b: アタック時【封印】＋ e3: Lv2アタック時BP15000以下破壊（非封印→封印の順）
    const sAtk = newState("sd46-x02-e1b-e3")
    const x02 = putSpirit(sAtk, "p1", "SD46-X02", 2) // +SC=3 → Lv2
    putSoulOn(sAtk, "p1", x02)
    const opp15 = putSpirit(sAtk, "p2", D_RED_BP15K, 1)
    const opp16 = putSpirit(sAtk, "p2", D_RED_BP16K, 1)
    sAtk.phase = "attack"
    handleAction(sAtk, "p1", { type: "attack", instanceId: x02.instanceId })
    assert(sAtk.players.p1.soulCore?.zone === "life", "SD46-X02-e1b: アタック時【封印】でライフへ")
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp15.instanceId), "SD46-X02-e3: Lv2アタック時BP15000以下破壊")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp16.instanceId), "SD46-X02-e3: BP16000以上は残る")

    // e2: 【封印中】【神砲撃】＋ SD46-CP01-e1（「砲撃」オープン時ライフ-1）
    const sShin = newState("sd46-x02-e2")
    const x02s = putSpirit(sShin, "p1", "SD46-X02", 1) // Lv1（e3は不発）
    sealSoul(sShin, "p1")
    const redGw = putGw(sShin, "p1", "SD46-CP01", 0)
    // デッキ上2枚：「SD46-X01」（Z含む）＋「SD46-CP01」（茂上 駿太：砲撃オープン時効果持ち）
    sShin.players.p1.deck = ["SD46-X01", "SD46-CP01", VANILLA_RED]
    sShin.phase = "attack"
    handleAction(sShin, "p1", { type: "attack", instanceId: x02s.instanceId })
    // SD46-X01 のみ Z 含む（1枚）→ redGw +1、ライフ -1。さらに SD46-CP01 が「神砲撃（砲撃を含む）」でオープン→追加ライフ -1。計ライフ 5→3
    assert(redGw.cores === 1, `SD46-X02-e2: Z/鋼鉄1枚ヒットで赤創界神コア+1（実際=${redGw.cores}）`)
    assert(sShin.players.p2.life === 3, `SD46-X02-e2 & SD46-CP01-e1: 神砲撃1点＋茂上駿太オープン1点で相手ライフ3（実際=${sShin.players.p2.life}）`)
    assert(sShin.players.p1.hand.includes("SD46-X01") && sShin.players.p1.hand.includes("SD46-CP01"), "SD46-X02-e2: オープンした2枚は手札に加える")

    // e2 対話ありで【神砲撃】を断る
    const sShinDec = newState("sd46-x02-e2-dec", true)
    const x02d = putSpirit(sShinDec, "p1", "SD46-X02", 1)
    sealSoul(sShinDec, "p1")
    sShinDec.players.p1.deck = ["SD46-X01", "SD46-006", VANILLA_RED]
    sShinDec.phase = "attack"
    handleAction(sShinDec, "p1", { type: "attack", instanceId: x02d.instanceId })
    assert(sShinDec.pendingChoice !== null, "SD46-X02-e2: 対話ありで【神砲撃】任意確認が出る")
    handleAction(sShinDec, "p1", { type: "resolveChoice" })
    assert(sShinDec.players.p2.life === 5 && sShinDec.players.p1.hand.length === 0, "SD46-X02-e2: 断るとオープンせずライフも減らない")
}

// ============================================================
// 5. SD47-002 メジェフクロウ（P-5【謎封印】）
// ============================================================
console.log("=== 5. SD47-002 メジェフクロウ & P-5 ===")
{
    // e1a/e1b: 全領域で系統「十冠」「爪鳥」を得る
    const sFam = newState("sd47-002-e1")
    const card002 = getCard("SD47-002")
    assert(cardHasFamily(sFam, "p1", card002, "十冠") && cardHasFamily(sFam, "p1", card002, "爪鳥"), "SD47-002-e1: 場外でも十冠・爪鳥を持つ")

    // e2: P-5 【謎封印】召喚時（リザーブSC↔ライフ1コア。ライフ増減・バースト不発、封印扱い）
    const s = newState("sd47-002-e2")
    putSpirit(s, "p1", D_FUUIN_WATCHER, 1) // 封印監視（+1ドロー）＆ライフ減少監視（+2ドロー）
    placeBurst(s, "p1", D_LIFE_LOSS_BURST)
    s.players.p1.hand = ["SD47-002"]
    s.players.p1.deck = [VANILLA_GREEN, VANILLA_GREEN, VANILLA_GREEN, VANILLA_GREEN]
    s.players.p1.reserve = 10
    s.players.p1.life = 5
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: false })
    assert(s.players.p1.soulCore?.zone === "life", `P-5: 【謎封印】でソウルコアがライフへ移る（Q17030, actual=${JSON.stringify(s.players.p1.soulCore)}）`)
    assert(s.players.p1.life === 5, `P-5: ライフ数は変わらない（実際=${s.players.p1.life}）`)
    // コスト3＋配置1＝4消費（緑軽減1なし：D_FUUIN_WATCHER は緑シンボル1あるのでコスト2＋配置1＝3消費）→ リザーブ 7
    assert(s.players.p1.reserve === 7, `P-5: リザーブ数は入れ替えで増減0（実際=${s.players.p1.reserve}）`)
    // 封印監視(+1ドロー)のみ発火し、ライフ減少監視(+2ドロー)もバーストも発火しない（Q17030・Q17031）
    assert(s.players.p1.hand.length === 1, `P-5: 《封印》誘発(+1)のみ起き、ライフ増減誘発は起きない（hand=${s.players.p1.hand.length}）`)
    assert(s.players.p1.burst !== null, "P-5: 「自分のライフ減少後」バーストは発動しない（Q17031）")

    // e2: 対話ありで断る
    const sDec = newState("sd47-002-e2-dec", true)
    sDec.players.p1.hand = ["SD47-002"]
    handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: false })
    assert(sDec.pendingChoice?.kind === "option", "P-5: 対話ありで【謎封印】確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice", option: "【謎封印】しない" })
    assert(sDec.players.p1.soulCore?.zone === "reserve", "P-5: 断るとソウルコアはリザーブのまま")

    // e2: 《封印》禁止（noFuuinForPid）で止まる
    const sBan = newState("sd47-002-e2-ban")
    recordPlayerRule(sBan, "p1", { type: "noFuuinForPid" })
    sBan.players.p1.hand = ["SD47-002"]
    handleAction(sBan, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: false })
    assert(sBan.players.p1.soulCore?.zone === "reserve", "P-5: 《封印》禁止効果で【謎封印】も止まる")

    // e3: 【封印中】自「爪鳥」スピリット/アルティメットは相手効果でコア0にならない
    const sFloor = newState("sd47-002-e3")
    const meje = putSpirit(sFloor, "p1", "SD47-002", 1)
    const nonTsume = putSpirit(sFloor, "p1", VANILLA_RED, 1)
    sealSoul(sFloor, "p1")
    resolveAction(sFloor, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1, target: "one" }, meje.instanceId, ["purple"], "spirit")
    assert(meje.cores === 1, "SD47-002-e3: 封印中は相手効果で爪鳥のコアが0にならない")
    resolveAction(sFloor, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1, target: "one" }, nonTsume.instanceId, ["purple"], "spirit")
    assert(!sFloor.players.p1.field.spirits.some((x) => x.instanceId === nonTsume.instanceId), "SD47-002-e3: 爪鳥以外は通常どおり消滅する")
}

// ============================================================
// 6. SD47-007 天空勇士サクル・ホーク（F47-5 againstColored）
// ============================================================
console.log("=== 6. SD47-007 天空勇士サクル・ホーク ===")
{
    // e1: 召喚条件無視（手札からは爪鳥不在で不可、オープンからなら可）
    const sCond = newState("sd47-007-e1")
    sCond.players.p1.hand = ["SD47-007"]
    assert(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "SD47-007: 爪鳥不在では手札から召喚不可（Q19784）")
    sCond.players.p1.deck = ["SD47-007"]
    resolveAction(
        sCond,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } },
            ],
        },
        undefined,
        ["green"],
        "spirit",
    )
    assert(sCond.players.p1.field.ultimates.some((x) => x.cardId === "SD47-007"), "SD47-007-e1: オープンからの召喚は召喚条件を無視できる")

    // e2: 召喚時 相手トラッシュの赤/紫すべて除外→除外枚数ぶん相手創界神コアをボイドへ（複数創界神に振り分け）
    const sEx = newState("sd47-007-e2", true)
    putSpirit(sEx, "p1", "SD47-002", 1) // 召喚条件用の爪鳥
    sEx.players.p1.hand = ["SD47-007"]
    sEx.players.p2.trashCards = [VANILLA_RED, VANILLA_PURPLE, VANILLA_GREEN]
    const oppGw1 = putGw(sEx, "p2", "SD46-CP01", 2)
    const oppGw2 = putGw(sEx, "p2", "SD47-CP01", 2)
    handleAction(sEx, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sEx.pendingChoice !== null, "SD47-007-e2: 対話ありで召喚時任意確認が出る")
    // 任意効果の発揮を承諾
    if (sEx.pendingChoice?.kind === "option" && sEx.pendingChoice.options?.[0] !== undefined) {
        handleAction(sEx, "p1", { type: "resolveChoice", option: sEx.pendingChoice.options[0] })
    }
    // 赤・紫の2枚を除外→相手創界神へ2個振り分け（1個目 oppGw1、2個目 oppGw2）
    assert(sEx.pendingChoice !== null, "SD47-007-e2: 複数創界神へのコア除去振り分け選択が出る")
    handleAction(sEx, "p1", { type: "resolveChoice", instanceId: oppGw1.instanceId })
    assert(sEx.pendingChoice !== null, "SD47-007-e2: 2個目の振り分け選択が出る")
    handleAction(sEx, "p1", { type: "resolveChoice", instanceId: oppGw2.instanceId })
    assert(sEx.players.p2.trashCards.length === 1 && sEx.players.p2.trashCards[0] === VANILLA_GREEN, "SD47-007-e2: 赤/紫のみ除外され緑はトラッシュに残る")
    assert(sEx.players.p2.excludedCards.includes(VANILLA_RED) && sEx.players.p2.excludedCards.includes(VANILLA_PURPLE), "SD47-007-e2: 赤/紫が除外領域へ")
    assert(oppGw1.cores === 1 && oppGw2.cores === 1, `SD47-007-e2: 除外2枚ぶんを相手創界神2つに1個ずつ振り分け（${oppGw1.cores}, ${oppGw2.cores}）`)

    // e2 対話ありで断る
    const sExDec = newState("sd47-007-e2-dec", true)
    putSpirit(sExDec, "p1", "SD47-002", 1)
    sExDec.players.p1.hand = ["SD47-007"]
    sExDec.players.p2.trashCards = [VANILLA_RED]
    const oppGwDec = putGw(sExDec, "p2", "SD46-CP01", 2)
    handleAction(sExDec, "p1", { type: "summon", handIndex: 0, cores: 1 })
    handleAction(sExDec, "p1", { type: "resolveChoice" })
    assert(sExDec.players.p2.trashCards.length === 1 && oppGwDec.cores === 2, "SD47-007-e2: 断ると除外もコア除去もしない")

    // e3: Lv4・5「天空」自スピリット/アルティメットは相手ネクサス/紫スピリットの効果を受けない（F47-5 againstColored）
    const sImm = newState("sd47-007-e3")
    const hawk = putSpirit(sImm, "p1", "SD47-007", 3) // Lv4
    assert(hasFullEffectImmunity(sImm, "p1", hawk, "nexus", "opponent", undefined, RED_NEXUS, undefined, ["red"]), "SD47-007-e3: Lv4で相手ネクサス効果を受けない")
    assert(hasFullEffectImmunity(sImm, "p1", hawk, "spirit", "opponent", undefined, VANILLA_PURPLE, undefined, ["purple"]), "SD47-007-e3: Lv4で相手紫スピリット効果を受けない")
    assert(!hasFullEffectImmunity(sImm, "p1", hawk, "spirit", "opponent", undefined, VANILLA_RED, undefined, ["red"]), "SD47-007-e3: 相手赤スピリット効果は受ける")
    assert(!hasFullEffectImmunity(sImm, "p1", hawk, "magic", "opponent", undefined, RED_MAGIC, undefined, ["purple"]), "SD47-007-e3: 相手マジック効果は受ける")
    hawk.cores = 1 // Lv3
    assert(!hasFullEffectImmunity(sImm, "p1", hawk, "nexus", "opponent", undefined, RED_NEXUS, undefined, ["red"]), "SD47-007-e3: Lv3では耐性が効かない")
}

// ============================================================
// 7. SD47-CP01 ヨク・アルバトロサ（P-6 DeckEffectSourceFilter anyOf）
// ============================================================
console.log("=== 7. SD47-CP01 ヨク・アルバトロサ & P-6 ===")
{
    // P-6 e1: 自分の緑スピリット効果のオープンで手札に加えられる
    const s1 = newState("sd47-cp01-e1-sp")
    s1.players.p1.hand = [D_GREEN_SPIRIT_OPEN]
    s1.players.p1.deck = ["SD47-CP01"]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.hand.includes("SD47-CP01"), "P-6: 自緑スピリット効果のオープンで手札に加えられる")

    // P-6 e1: 自分の緑創界神ネクサス効果のオープンでも手札に加えられる
    const s2 = newState("sd47-cp01-e1-gw")
    const greenGw = putGw(s2, "p1", D_GREEN_GW_OPEN, 1)
    s2.players.p1.deck = ["SD47-CP01"]
    resolveAction(
        s2,
        "p1",
        greenGw,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
            ],
        },
        undefined,
        ["green"],
        "nexus",
        undefined,
        undefined,
        D_GREEN_GW_OPEN,
    )
    assert(s2.players.p1.hand.includes("SD47-CP01"), "P-6: 自緑創界神ネクサス効果のオープンで手札に加えられる")

    // P-6 e1: 自分の緑の「通常ネクサス」効果のオープンでは手札に加えられない
    const s3 = newState("sd47-cp01-e1-normal-nx")
    const normalNx = createInstance(D_GREEN_NORMAL_NEXUS, s3.turn, 0)
    s3.players.p1.field[fieldZoneOf(normalNx.cardId)].push(normalNx)
    s3.players.p1.deck = ["SD47-CP01"]
    resolveAction(
        s3,
        "p1",
        normalNx,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
            ],
        },
        undefined,
        ["green"],
        "nexus",
        undefined,
        undefined,
        D_GREEN_NORMAL_NEXUS,
    )
    assert(!s3.players.p1.hand.includes("SD47-CP01") && s3.players.p1.trashCards.includes("SD47-CP01"), "P-6: 自緑通常ネクサス効果では手札に加えられずトラッシュへ")

    // P-6 e1: 自分の赤スピリット効果のオープンでは手札に加えられない
    const s4 = newState("sd47-cp01-e1-red-sp")
    s4.players.p1.hand = [D_RED_SPIRIT_OPEN]
    s4.players.p1.deck = ["SD47-CP01"]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s4.players.p1.hand.includes("SD47-CP01"), "P-6: 自赤スピリット効果では手札に加えられない")

    // P-6 e1: 対話ありで断る
    const s5 = newState("sd47-cp01-e1-dec", true)
    s5.players.p1.hand = [D_GREEN_SPIRIT_OPEN]
    s5.players.p1.deck = ["SD47-CP01"]
    handleAction(s5, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5.pendingChoice !== null, "SD47-CP01-e1: 対話ありで手札回収確認が出る")
    handleAction(s5, "p1", { type: "resolveChoice", option: "手札に加えない" })
    assert(!s5.players.p1.hand.includes("SD47-CP01") && s5.players.p1.trashCards.includes("SD47-CP01"), "SD47-CP01-e1: 断ると手札に加えずトラッシュへ")

    // e2: 【神技：3】フラッシュ 3コアボイド送り→手札の爪鳥1枚を1コスト召喚（《神託》不発揮）
    const sSk = newState("sd47-cp01-e2")
    const yoku = putGw(sSk, "p1", "SD47-CP01", 3)
    const att = putSpirit(sSk, "p1", VANILLA_GREEN, 1)
    sSk.players.p1.hand = [D_TSUMEDORI_COST5]
    sSk.phase = "attack"
    handleAction(sSk, "p1", { type: "attack", instanceId: att.instanceId })
    handleAction(sSk, "p2", { type: "pass" })
    const rSk = handleAction(sSk, "p1", { type: "activateAbility", instanceId: yoku.instanceId, effectId: "SD47-CP01-e2" })
    assert(rSk === null, `SD47-CP01-e2: 【神技：3】起動成功（err=${rSk}）`)
    assert(sSk.players.p1.field.spirits.some((x) => x.cardId === D_TSUMEDORI_COST5), "SD47-CP01-e2: 手札の爪鳥を1コスト召喚")
    assert(yoku.cores === 0, `SD47-CP01-e2: skipOracle により《神託》は発揮されない（cores=${yoku.cores}）`)

    // e3: 《封印中》【神域】Lv2 自アタックステップ 爪鳥アタック時 疲労相手スピリット1体をデッキ下へ
    const sDom = newState("sd47-cp01-e3")
    putGw(sDom, "p1", "SD47-CP01", 4) // Lv2
    sealSoul(sDom, "p1")
    const bird = putSpirit(sDom, "p1", D_TSUMEDORI_COST5, 1)
    const oppRested = putSpirit(sDom, "p2", VANILLA_RED, 1, true)
    const oppReady = putSpirit(sDom, "p2", VANILLA_BLUE, 1, false)
    sDom.phase = "attack"
    handleAction(sDom, "p1", { type: "attack", instanceId: bird.instanceId })
    assert(!sDom.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "SD47-CP01-e3: 封印中Lv2神域で疲労相手スピリットをデッキ下へ")
    assert(sDom.players.p2.field.spirits.some((x) => x.instanceId === oppReady.instanceId), "SD47-CP01-e3: 回復状態の相手スピリットは戻らない")
}

// ============================================================
// 8. SD47-X01 天空神皇バッジー・ペセド
// ============================================================
console.log("=== 8. SD47-X01 天空神皇バッジー・ペセド ===")
{
    // e1 (【封印】召喚時リザーブSC→ライフ) & e2 (召喚時ボイドから自身+1＆自緑1色創界神+1)
    const s = newState("sd47-x01-e1-e2")
    const greenGw = putGw(s, "p1", "SD47-CP01", 0)
    const multiGw = putGw(s, "p1", D_GREEN_RED_GW, 0)
    s.players.p1.hand = ["SD47-X01"]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: false })
    const x01 = s.players.p1.field.spirits.find((x) => x.cardId === "SD47-X01")!
    assert(s.players.p1.soulCore?.zone === "life", "SD47-X01-e1: 召喚時【封印】でリザーブのソウルコアをライフへ")
    assert(x01.cores === 2, `SD47-X01-e2: 自身にボイドから+1コア（cores=${x01.cores}）`)
    // SD47-CP01 は《神託》+1 と SD47-X01-e2 +1 で計2コア。緑赤2色の multiGw には置かれない
    assert(greenGw.cores === 2 && multiGw.cores === 0, `SD47-X01-e2: 緑1色創界神にのみ+1（greenGw=${greenGw.cores}, multiGw=${multiGw.cores}）`)

    // e1 対話ありで断る
    const sDec = newState("sd47-x01-e1-dec", true)
    sDec.players.p1.hand = ["SD47-X01"]
    handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1, placeSoulCoreFromReserve: false })
    let step = 0
    while (sDec.pendingChoice && step++ < 10) {
        const opt0 = sDec.pendingChoice.options?.[0]
        if (sDec.pendingChoice.kind === "option" && sDec.pendingChoice.options?.includes("【封印】しない")) {
            handleAction(sDec, "p1", { type: "resolveChoice", option: "【封印】しない" })
        } else if (opt0 !== undefined) {
            handleAction(sDec, "p1", { type: "resolveChoice", option: opt0 })
        } else {
            handleAction(sDec, "p1", { type: "resolveChoice" })
        }
    }
    assert(sDec.players.p1.soulCore?.zone === "reserve", "SD47-X01-e1: 対話ありで断るとソウルコアはリザーブのまま")

    // e3: 【封印中】コスト5以上自「爪鳥」アタックで相手ライフ減少時、追加1個リザーブへ（重複しない）
    const sBurn = newState("sd47-x01-e3")
    putSpirit(sBurn, "p1", "SD47-X01", 1)
    putSpirit(sBurn, "p1", "SD47-X01", 1) // 同名2体（重複しない確認）
    const bird5 = putSpirit(sBurn, "p1", D_TSUMEDORI_COST5, 1)
    const bird4 = putSpirit(sBurn, "p1", D_TSUMEDORI_COST4, 1)
    sealSoul(sBurn, "p1")
    sBurn.phase = "attack"
    // コスト5以上爪鳥アタック→ライフ1＋追加1＝計2減（5→3）
    handleAction(sBurn, "p1", { type: "attack", instanceId: bird5.instanceId })
    passBothFlash(sBurn)
    handleAction(sBurn, "p2", { type: "takeLife" })
    assert(sBurn.players.p2.life === 3, `SD47-X01-e3: コスト5以上爪鳥アタックで追加1点・重複なし（life=${sBurn.players.p2.life}）`)
    // コスト4以下爪鳥アタック→追加なし（3→2）
    handleAction(sBurn, "p1", { type: "attack", instanceId: bird4.instanceId })
    passBothFlash(sBurn)
    handleAction(sBurn, "p2", { type: "takeLife" })
    assert(sBurn.players.p2.life === 2, `SD47-X01-e3: コスト4以下爪鳥では追加なし（life=${sBurn.players.p2.life}）`)
}

// ============================================================
// 9. SD47-X03 天空神皇ゲイル・フェニックス・ホルス（P-7【神飛翔】＋【旋風：2】）
// ============================================================
console.log("=== 9. SD47-X03 天空神皇ゲイル・フェニックス・ホルス & P-7 ===")
{
    // e1a: 召喚時【封印】
    const sSum = newState("sd47-x03-e1a")
    sSum.players.p1.hand = ["SD47-X03"]
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, cores: 2, placeSoulCoreFromReserve: true })
    assert(sSum.players.p1.soulCore?.zone === "life", "SD47-X03-e1a: 召喚時【封印】でライフへ")

    // e1b: アタック時【封印】
    const sAtkF = newState("sd47-x03-e1b")
    const x03f = putSpirit(sAtkF, "p1", "SD47-X03", 1)
    putSoulOn(sAtkF, "p1", x03f)
    sAtkF.phase = "attack"
    handleAction(sAtkF, "p1", { type: "attack", instanceId: x03f.instanceId })
    assert(sAtkF.players.p1.soulCore?.zone === "life", "SD47-X03-e1b: アタック時【封印】でライフへ")

    // e2 (【神飛翔】モード1: 1コスト支払い回復 & モード2: 緑創界神コア1個→自身で回復) + e3 (【旋風：2】)
    const sM1 = newState("sd47-x03-e2-m1", true)
    const x03m1 = putSpirit(sM1, "p1", "SD47-X03", 3) // Lv2
    sealSoul(sM1, "p1")
    const oppSp = putSpirit(sM1, "p2", VANILLA_RED, 1)
    const oppUlt = putSpirit(sM1, "p2", D_ULT_TARGET, 1)
    sM1.phase = "attack"
    handleAction(sM1, "p1", { type: "attack", instanceId: x03m1.instanceId })
    while (sM1.pendingChoice) {
        const c = sM1.pendingChoice.candidates[0]
        if (c === undefined) break
        handleAction(sM1, "p1", { type: "resolveChoice", instanceId: c })
    }
    assert(oppSp.isRested && oppSp.heavyRested === true, "SD47-X03-e3: 【旋風：2】で相手スピリットを重疲労")
    assert(oppUlt.isRested && oppUlt.heavyRested === true, "SD47-X03-e3: 【旋風：2】で相手アルティメットを重疲労")
    passBothFlash(sM1)
    handleAction(sM1, "p2", { type: "takeLife" })
    // バトル終了時【神飛翔】任意確認→承諾（緑創界神なしなのでモード1: 1コスト支払いで回復）
    assert(sM1.pendingChoice !== null, "SD47-X03-e2: バトル終了時に【神飛翔】任意確認が出る")
    const resBefore = sM1.players.p1.reserve
    let m1Step = 0
    while (sM1.pendingChoice !== null && m1Step++ < 5) {
        const pc = sM1.pendingChoice as NonNullable<GameState["pendingChoice"]>
        const opt0 = pc.options?.[0]
        if (pc.kind === "option" && opt0 !== undefined) {
            handleAction(sM1, "p1", { type: "resolveChoice", option: opt0 })
        } else if (pc.candidates.includes("__reserve__p1")) {
            handleAction(sM1, "p1", { type: "resolveChoice", instanceId: "__reserve__p1" })
        } else {
            handleAction(sM1, "p1", { type: "resolveChoice" })
        }
    }
    assert(!x03m1.isRested && sM1.players.p1.reserve === resBefore - 1, `SD47-X03-e2: 【神飛翔】モード1（1コスト支払い）で回復（rested=${x03m1.isRested}, res=${sM1.players.p1.reserve}/${resBefore - 1}）`)

    // 「1コスト支払う」は場のコアからも払える（COST_MODEL.md）：リザーブ0個でも、場のコア1個で払って回復する
    for (const id of ["SD47-X03", "BS35-X03"]) {
        const sF = newState(`cost-from-field-${id}`)
        const x = putSpirit(sF, "p1", id, 3)
        sealSoul(sF, "p1")
        const ally = putSpirit(sF, "p1", VANILLA_RED, 3)
        sF.players.p1.reserve = 0
        sF.phase = "attack"
        assert(handleAction(sF, "p1", { type: "attack", instanceId: x.instanceId }) === null, `${id}: アタックできる`)
        passBothFlash(sF)
        handleAction(sF, "p2", { type: "takeLife" })
        assert(!x.isRested && x.cores + ally.cores === 5, `${id}: リザーブ0個でも場のコア1個を払って回復（コア ${x.cores}+${ally.cores}）`)
    }

    // モード2: 自緑創界神コア1個を自身に置いて回復（対話ありでモード2を選択）
    const sM2 = newState("sd47-x03-e2-m2", true)
    const x03m2 = putSpirit(sM2, "p1", "SD47-X03", 1) // Lv1
    sealSoul(sM2, "p1")
    const yokuM2 = putGw(sM2, "p1", "SD47-CP01", 2)
    sM2.phase = "attack"
    handleAction(sM2, "p1", { type: "attack", instanceId: x03m2.instanceId })
    passBothFlash(sM2)
    handleAction(sM2, "p2", { type: "takeLife" })
    if (sM2.pendingChoice?.kind === "option" && !sM2.pendingChoice.options?.some((o) => o.includes("創界神"))) {
        const opt0 = sM2.pendingChoice.options?.[0]
        if (opt0 !== undefined) handleAction(sM2, "p1", { type: "resolveChoice", option: opt0 })
    }
    assert(sM2.pendingChoice?.kind === "option", "SD47-X03-e2: 両モード可能なときモード選択が出る")
    const m2Opt = sM2.pendingChoice!.options!.find((o) => o.includes("創界神"))!
    handleAction(sM2, "p1", { type: "resolveChoice", option: m2Opt })
    assert(!x03m2.isRested && yokuM2.cores === 1 && x03m2.cores === 2, "SD47-X03-e2: 【神飛翔】モード2（緑創界神コア1個→自身）で回復")

    // 対話ありで【神飛翔】を断る
    const sMDec = newState("sd47-x03-e2-dec", true)
    const x03d = putSpirit(sMDec, "p1", "SD47-X03", 1)
    sealSoul(sMDec, "p1")
    sMDec.phase = "attack"
    handleAction(sMDec, "p1", { type: "attack", instanceId: x03d.instanceId })
    passBothFlash(sMDec)
    handleAction(sMDec, "p2", { type: "takeLife" })
    handleAction(sMDec, "p1", { type: "resolveChoice" })
    assert(x03d.isRested, "SD47-X03-e2: 断ると疲労のまま")
}

// ============================================================
// 10. SD46 デッキレシピ検証
// ============================================================
console.log("=== 10. SD46 デッキレシピ ===")
{
    const sd46 = DECK_RECIPES["sd46"]
    assert(sd46 !== undefined, "DECK_RECIPES.sd46 が登録されている")
    if (sd46 !== undefined) {
        assert(sd46.cover === "SD46-X02", "SD46 の cover は SD46-X02")
        const total = Object.values(sd46.cards).reduce((a, b) => a + b, 0)
        const gwCount = sd46.cards["SD46-CP01"] ?? 0
        assert(total - gwCount === 40 && gwCount === 2, `SD46 は本体40枚＋創界神2枚（合計=${total}, 創界神=${gwCount}）`)
        for (const cid of Object.keys(sd46.cards)) {
            assert(CARD_DB.has(cid), `SD46 レシピのカード ${cid} が CARD_DB に存在する`)
        }
    }
}

summary()
