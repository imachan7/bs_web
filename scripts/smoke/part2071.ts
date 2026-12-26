// smoke パート2071（SD45 全21枚・P-1 トラッシュ回収《煌臨》対応・P-2 トラッシュからの《煌臨》対応・SD45デッキレシピ）
// 設計参照: docs/design/SD4547_PLAN_gw.md / docs/design/SD4547_PARTS.md / docs/design/COST_MODEL.md
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { DECK_RECIPES } from "../../data/constants"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { kourinCheck } from "../../shared/rules/kourin"
import { hasUsableTrashKourin, trashKourinOptions } from "../../shared/rules/handUsage"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { canBlock } from "../../shared/block"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const NEXUS_RED = "SD45-012" // 友情の紋章（ネクサス）

// テスト用ダミーカード（SD45の検証用：各色完全体・破壊時効果持ちBP10000・召喚のみトラッシュ回収・アルティメット）
const D_GREEN_KANZEN = "ZTEST2071-GREEN-KANZEN"
const D_YELLOW_KANZEN = "ZTEST2071-YELLOW-KANZEN"
const D_BLUE_KANZEN = "ZTEST2071-BLUE-KANZEN"
const D_GREEN_SEIJUKU = "ZTEST2071-GREEN-SEIJUKU"
const D_BP10K_ONDESTROY = "ZTEST2071-BP10K-ONDESTROY"
const D_BP12K_SPIRIT = "ZTEST2071-BP12K-SPIRIT"
const D_ULT_8K = "ZTEST2071-ULT-8K"
const D_ULT_12K = "ZTEST2071-ULT-12K"
const D_SUMMON_ONLY_TRASH = "ZTEST2071-SUMMON-ONLY-TRASH"
const D_MG_COST6 = "ZTEST2071-MG-COST6"
const D_WG_COST6 = "ZTEST2071-WG-COST6"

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

CARD_DB.set(D_GREEN_KANZEN, mkSpirit(D_GREEN_KANZEN, "テスト緑完全体", "green", 5, ["完全体"], 5000))
CARD_DB.set(D_YELLOW_KANZEN, mkSpirit(D_YELLOW_KANZEN, "テスト黄完全体", "yellow", 5, ["完全体"], 5000))
CARD_DB.set(D_BLUE_KANZEN, mkSpirit(D_BLUE_KANZEN, "テスト青完全体", "blue", 5, ["完全体"], 5000))
CARD_DB.set(D_GREEN_SEIJUKU, mkSpirit(D_GREEN_SEIJUKU, "テスト緑成熟期", "green", 3, ["成熟期"], 3000))
CARD_DB.set(
    D_BP10K_ONDESTROY,
    mkSpirit(D_BP10K_ONDESTROY, "テストBP10000破壊時", "red", 6, ["地竜"], 10000, [
        {
            id: `${D_BP10K_ONDESTROY}-e1`,
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]),
)
CARD_DB.set(D_BP12K_SPIRIT, mkSpirit(D_BP12K_SPIRIT, "テストBP12000", "red", 7, ["地竜"], 12000))
CARD_DB.set(D_ULT_8K, {
    cardId: D_ULT_8K,
    name: "テストアルティメット8000",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 8000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_ULT_12K, {
    cardId: D_ULT_12K,
    name: "テストアルティメット12000",
    type: "ultimate",
    colors: ["red"],
    cost: 7,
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
CARD_DB.set(D_SUMMON_ONLY_TRASH, {
    cardId: D_SUMMON_ONLY_TRASH,
    name: "テスト召喚のみ回収",
    type: "magic",
    colors: ["purple"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${D_SUMMON_ONLY_TRASH}-e1`,
            kind: "trashReturnOnNameSummoned",
            on: ["summoned"],
            levels: null,
            family: "究極体",
        },
    ],
})
CARD_DB.set(D_MG_COST6, mkSpirit(D_MG_COST6, "テストメタルガルルモン6", "purple", 6, ["究極体"], 6000))
CARD_DB.set(D_WG_COST6, mkSpirit(D_WG_COST6, "テストウォーグレイモン6", "red", 6, ["究極体"], 6000))

console.log("=== 前提: SD45 全21枚とレシピの機械確認 ===")
{
    const sd45Ids = [
        "SD45-001", "SD45-002", "SD45-003", "SD45-004", "SD45-005", "SD45-006", "SD45-007",
        "SD45-008", "SD45-009", "SD45-010", "SD45-011", "SD45-012", "SD45-013", "SD45-014",
        "SD45-CP01", "SD45-CP02", "SD45-CP03", "SD45-CP04", "SD45-CP05", "SD45-CP06", "SD45-X01",
    ]
    for (const id of sd45Ids) {
        const c = getCard(id)
        assert(c.cardId === id && c.effects.length >= 2, `${id} が読み込まれ効果を持つ`)
    }
    const recipe = DECK_RECIPES["sd45"]
    assert(recipe !== undefined, "DECK_RECIPES.sd45 が存在する")
    if (recipe) {
        assert(recipe.cover === "SD45-X01", "SD45 レシピの表紙は SD45-X01")
        const total = Object.values(recipe.cards).reduce((a, b) => a + b, 0)
        assert(total === 40, `SD45 レシピの合計枚数は40枚（実際=${total}）`)
        for (const cp of ["SD45-CP01", "SD45-CP02", "SD45-CP03", "SD45-CP04", "SD45-CP05", "SD45-CP06"]) {
            assert(recipe.cards[cp] === undefined, `${cp} は構築済み40枚に入らない`)
        }
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string) {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    const defPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    handleAction(s, defPid, { type: "pass" })
}

// ── 1. SD45-001 アグモン ［2］（e1: ライフ3以下フラッシュ召喚 / e2: 【進化：赤/紫】）──
console.log("=== 1. SD45-001 アグモン ［2］ ===")
{
    // e1 動く: ライフ3以下・アタック中フラッシュで自身を戻し手札のウォーグレイモンを無償召喚
    const s = game("001-e1-ok")
    s.players.p1.life = 3
    s.players.p1.hand = ["SD45-005"]
    const agu = putSpirit(s, "p1", "SD45-001", 1)
    enterAttackFlash(s, "p1", agu.instanceId)
    const r = handleAction(s, "p1", { type: "activateAbility", instanceId: agu.instanceId, effectId: "SD45-001-e1" })
    assert(r === null, `SD45-001-e1 起動成功: ${r ?? ""}`)
    assert(s.players.p1.hand.includes("SD45-001"), "SD45-001 が手札に戻る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "SD45-005"), "ウォーグレイモンが無償召喚された")

    // e1 不動: ライフ4以上では不可
    const s2 = game("001-e1-life4")
    s2.players.p1.life = 4
    s2.players.p1.hand = ["SD45-005"]
    const agu2 = putSpirit(s2, "p1", "SD45-001", 1)
    enterAttackFlash(s2, "p1", agu2.instanceId)
    const r2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: agu2.instanceId, effectId: "SD45-001-e1" })
    assert(r2 !== null, "ライフ4以上では SD45-001-e1 は起動不可")

    // e2 動く: Lv2・自アタックステップ開始時に赤/紫「成熟期」を無償召喚
    const s3 = game("001-e2-ok")
    s3.players.p1.hand = ["SD45-008"] // ガルルモン［2］（紫・成熟期）
    putSpirit(s3, "p1", "SD45-001", 3) // Lv2
    s3.phase = "main"
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(s3.players.p1.hand.includes("SD45-001"), "【進化】でアグモンが手札に戻る")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-008"), "紫の成熟期ガルルモンが召喚された")

    // e2 不動: Lv1 または緑の成熟期のみでは不発
    const s4 = game("001-e2-ng")
    s4.players.p1.hand = [D_GREEN_SEIJUKU]
    putSpirit(s4, "p1", "SD45-001", 3)
    s4.phase = "main"
    handleAction(s4, "p1", { type: "nextPhase" })
    assert(!s4.players.p1.field.spirits.some((x) => x.cardId === D_GREEN_SEIJUKU), "緑の成熟期は【進化：赤/紫】で召喚不可")
}

// ── 2. SD45-002 グレイモン ［2］（e1: 召喚時ネクサス破壊→1ドロー / e2: 【超進化：赤/紫】）──
console.log("=== 2. SD45-002 グレイモン ［2］ ===")
{
    // e1 動く: 召喚時に相手ネクサス1つ破壊で1ドロー
    const s = game("002-e1-ok")
    s.players.p1.hand = ["SD45-002"]
    putNexus(s, "p2", NEXUS_RED, 0)
    s.phase = "main"
    const r = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(r === null, `SD45-002 召喚成功: ${r ?? ""}`)
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサスが破壊された")
    assert(s.players.p1.hand.length === 1, "1枚ドローした")

    // e1 不動: 相手ネクサス不在ならドローしない
    const s2 = game("002-e1-ng")
    s2.players.p1.hand = ["SD45-002"]
    s2.phase = "main"
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.hand.length === 0, "相手ネクサス不在ならドローしない")

    // e2 動く: アタック時に自身を戻し紫「完全体」を無償召喚
    const s3 = game("002-e2-ok")
    s3.players.p1.hand = ["SD45-009"] // ワーガルルモン［2］（紫・完全体）
    const grey = putSpirit(s3, "p1", "SD45-002", 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: grey.instanceId })
    assert(s3.players.p1.hand.includes("SD45-002"), "【超進化】でグレイモンが手札に戻る")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-009"), "紫の完全体ワーガルルモンが召喚された")
}

// ── 3. SD45-003 メタルグレイモン ［2］（e1: 召喚時BP6000以下2体破壊 / e2: 同時召喚＋COST_MODEL確認）──
console.log("=== 3. SD45-003 メタルグレイモン ［2］ ===")
{
    // e1 動く: BP6000以下2体破壊、BP7000以上・アルティメットは不可
    const s = game("003-e1")
    s.players.p1.hand = ["SD45-003"]
    putSpirit(s, "p2", VANILLA, 1) // BP2000
    putSpirit(s, "p2", "SD45-002", 2) // BP4000
    putSpirit(s, "p2", D_BP12K_SPIRIT, 1) // BP12000
    putUltimate(s, "p2", D_ULT_8K, 1) // アルティメット
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === D_BP12K_SPIRIT, "BP6000以下2体のみ破壊")
    assert(s.players.p2.field.ultimates.length === 1, "アルティメットは破壊されない")

    // e2 不動（COST_MODEL）: 手札に召喚対象が0枚（コスト6メタルガルルモンのみ）では起動不可
    const s2 = game("003-e2-empty")
    s2.players.p1.hand = [D_MG_COST6]
    const mg2 = putSpirit(s2, "p1", "SD45-003", 3) // Lv2
    enterAttackFlash(s2, "p1", mg2.instanceId)
    const r2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: mg2.instanceId, effectId: "SD45-003-e2" })
    assert(r2 !== null, "召喚対象0枚（コスト7以外のメタルガルルモンのみ）では SD45-003-e2 は起動不可")

    // e2 動く（2体同時召喚）: ウォーグレイモン＋コスト7メタルガルルモンを同時召喚
    const s3 = game("003-e2-both")
    s3.players.p1.hand = ["SD45-005", "SD45-010"]
    const mg3 = putSpirit(s3, "p1", "SD45-003", 3) // Lv2
    enterAttackFlash(s3, "p1", mg3.instanceId)
    const r3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: mg3.instanceId, effectId: "SD45-003-e2" })
    assert(r3 === null, `SD45-003-e2 2体召喚成功: ${r3 ?? ""}`)
    assert(s3.players.p1.hand.includes("SD45-003"), "メタルグレイモンが手札に戻る")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-005"), "ウォーグレイモン召喚")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-010"), "コスト7メタルガルルモン召喚")

    // e2 動く（片方のみ召喚）: コスト7メタルガルルモン1枚のみ手札にあっても起動可
    const s4 = game("003-e2-one")
    s4.players.p1.hand = ["SD45-010"]
    const mg4 = putSpirit(s4, "p1", "SD45-003", 3)
    enterAttackFlash(s4, "p1", mg4.instanceId)
    const r4 = handleAction(s4, "p1", { type: "activateAbility", instanceId: mg4.instanceId, effectId: "SD45-003-e2" })
    assert(r4 === null, `片方のみでも起動成功: ${r4 ?? ""}`)
    assert(s4.players.p1.field.spirits.some((x) => x.cardId === "SD45-010"), "片方のみ召喚された")
}

// ── 4. SD45-004 レオモン ［2］（e1: ライフ減少後バースト / e2: 【超進化】 / e3: Lv3相手破壊時）──
console.log("=== 4. SD45-004 レオモン ［2］ ===")
{
    // e1 動く: 自ライフ減少後にバースト発動→BP8000以下1体破壊→無償召喚
    const s = game("004-e1")
    placeBurst(s, "p2", "SD45-004")
    const atk = putSpirit(s, "p1", "SD45-005", 1) // BP7000
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.field.spirits.some((x) => x.cardId === "SD45-004"), "バースト後にレオモンが召喚された")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "BP7000の相手スピリットを破壊した")

    // e2 動く: Lv2アタック時に【超進化】
    const s2 = game("004-e2")
    s2.players.p1.hand = ["SD45-003"]
    const leo = putSpirit(s2, "p1", "SD45-004", 3) // Lv2
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: leo.instanceId })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "SD45-003"), "レオモンLv2【超進化】で完全体召喚")

    // e3 動く: Lv3相手破壊時にBP10000以下1体破壊 / 不動: 自分効果破壊では不発
    const s3 = game("004-e3-ok")
    const leo3 = putSpirit(s3, "p1", "SD45-004", 4) // Lv3
    const oppSp = putSpirit(s3, "p2", D_BP10K_ONDESTROY, 1) // BP10000
    destroySpirit(s3, "p1", leo3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "Lv3相手破壊時でBP10000破壊")

    const s4 = game("004-e3-self")
    const leo4 = putSpirit(s4, "p1", "SD45-004", 4)
    const oppSp4 = putSpirit(s4, "p2", VANILLA, 1)
    destroySpirit(s4, "p1", leo4.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === oppSp4.instanceId), "自分効果破壊では SD45-004-e3 不発")
}

// ── 5. SD45-005 ウォーグレイモン ［2］（e1a/e1b: 召喚/アタック時破壊→回復 / e2: バウンス耐性）──
console.log("=== 5. SD45-005 ウォーグレイモン ［2］ ===")
{
    // e1a 召喚時破壊 / e1b アタック時破壊→回復 / 不動: 破壊できなければ回復しない
    const s = game("005-e1a")
    s.players.p1.hand = ["SD45-005"]
    putSpirit(s, "p2", VANILLA, 1) // BP2000
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0, "SD45-005-e1a 召喚時にBP8000以下破壊")

    const s2 = game("005-e1b")
    const wg = putSpirit(s2, "p1", "SD45-005", 1)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: wg.instanceId })
    assert(s2.players.p2.field.spirits.length === 0 && !wg.isRested, "SD45-005-e1b アタック時破壊で自身回復")

    const s3 = game("005-e1b-nodestroy")
    const wg3 = putSpirit(s3, "p1", "SD45-005", 1)
    putSpirit(s3, "p2", D_BP12K_SPIRIT, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: wg3.instanceId })
    assert(wg3.isRested, "破壊できなかった場合は回復しない")

    // e2 動く: Lv2自アタックステップ中は相手の手札/デッキ戻しを受けない
    const s4 = game("005-e2")
    putSpirit(s4, "p1", "SD45-005", 3) // Lv2
    const ally = putSpirit(s4, "p1", VANILLA, 1, true)
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    // 相手のバウンス（SD45-CP03 ロゼモンのデッキ上戻し効果などではなく直接チェック用に SD45-CP03-e2 経由 or returnSpirit）
    // SD45-CP03 を相手がフラッシュで煌臨してデッキ上戻しを試す
    s4.players.p2.hand = ["SD45-CP03"]
    const oppHost = putSpirit(s4, "p2", D_GREEN_KANZEN, 2)
    enterAttackFlash(s4, "p1", ally.instanceId)
    // p2のフラッシュに回すためp1パス
    if (s4.priorityPlayer === "p1") handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "kourin", handIndex: 0, targetInstanceId: oppHost.instanceId })
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === ally.instanceId), "SD45-005-e2 により自スピリットはデッキ上に戻らない")
}

// ── 6. SD45-006 オメガモン ［2］（e1: 究極体煌臨 / e2: 任意ソウルコア回収→トラッシュ回収（断り確認含む） / e3: 煌臨元破棄→破壊）──
console.log("=== 6. SD45-006 オメガモン ［2］ ===")
{
    // e1 & e2 動く: 究極体に煌臨→ソウルコアを自身へ戻しトラッシュのスピリット1枚回収
    const s = game("006-e1-e2-ok")
    s.players.p1.hand = ["SD45-006"]
    s.players.p1.trashCards = [VANILLA]
    const host = putSpirit(s, "p1", "SD45-005", 3) // 究極体
    const nonUlt = putSpirit(s, "p1", "SD45-003", 3) // 完全体（対象外）
    enterAttackFlash(s, "p1", host.instanceId)
    const ngK = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonUlt.instanceId })
    assert(ngK !== null, "究極体以外には SD45-006 煌臨不可")
    const okK = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(okK === null, `SD45-006 煌臨成功: ${okK ?? ""}`)
    const omega = s.players.p1.field.spirits.find((x) => x.cardId === "SD45-006")!
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === omega.instanceId, "SD45-006-e2 でトラッシュのソウルコアを自身に置いた")
    assert(s.players.p1.hand.includes(VANILLA), "そうしたときでトラッシュのスピリット1枚を手札に戻した")

    // e3 動く: Lv2アタック中フラッシュで煌臨元1枚破棄→BP12000アルティメット破壊
    handleAction(s, "p2", { type: "pass" })
    const oppUlt = putUltimate(s, "p2", D_ULT_12K, 1)
    const r3 = handleAction(s, "p1", { type: "activateAbility", instanceId: omega.instanceId, effectId: "SD45-006-e3" })
    assert(r3 === null, `SD45-006-e3 起動成功: ${r3 ?? ""}`)
    assert((omega.kourinOrigins?.length ?? 0) === 0, "煌臨元1枚が破棄された")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "BP12000アルティメットを破壊した")

    // e2 断り（interactiveTargets = true）: 任意を断るとソウルコアもトラッシュ回収も起きない
    const sDec = game("006-e2-decline", true)
    sDec.players.p1.hand = ["SD45-006"]
    sDec.players.p1.trashCards = [VANILLA]
    const atkD = putSpirit(sDec, "p1", VANILLA, 1)
    const hostD = putSpirit(sDec, "p1", "SD45-005", 3)
    enterAttackFlash(sDec, "p1", atkD.instanceId)
    const rDec = handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(rDec === null, `SD45-006 断り用煌臨成功: ${rDec ?? ""}`)
    assert(sDec.pendingChoice?.optional === true, "SD45-006-e2 は任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p1.soulCore?.zone === "trash", `断ったらソウルコアはトラッシュのまま（実際=${JSON.stringify(sDec.players.p1.soulCore)}）`)
    assert(!sDec.players.p1.hand.includes(VANILLA), "断ったらトラッシュのスピリット回収も走らない")
}

// ── 7. SD45-007 ガブモン ［2］（e1: ライフ3以下メタルガルルモン召喚 / e2: 【進化：赤/紫】）──
console.log("=== 7. SD45-007 ガブモン ［2］ ===")
{
    const s = game("007-e1")
    s.players.p1.life = 3
    s.players.p1.hand = ["SD45-010"]
    const gabu = putSpirit(s, "p1", "SD45-007", 1)
    enterAttackFlash(s, "p1", gabu.instanceId)
    const r = handleAction(s, "p1", { type: "activateAbility", instanceId: gabu.instanceId, effectId: "SD45-007-e1" })
    assert(r === null && s.players.p1.field.spirits.some((x) => x.cardId === "SD45-010"), "SD45-007-e1 でメタルガルルモン召喚")

    const s2 = game("007-e2")
    s2.players.p1.hand = ["SD45-002"] // 赤・成熟期
    putSpirit(s2, "p1", "SD45-007", 3) // Lv2
    s2.phase = "main"
    handleAction(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "SD45-002"), "SD45-007-e2【進化】で赤の成熟期召喚")
}

// ── 8. SD45-008 ガルルモン ［2］（e1: コア1除去→消滅でトラッシュ回収 / e2: Lv2【超進化】）──
console.log("=== 8. SD45-008 ガルルモン ［2］ ===")
{
    // e1 動く（消滅あり→回収）
    const s = game("008-e1-vanish")
    s.players.p1.trashCards = [VANILLA]
    const garu = putSpirit(s, "p1", "SD45-008", 1) // Lv1（超進化はLv2なのでe1のみ）
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: garu.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p1.hand.includes(VANILLA), "消滅でトラッシュのスピリット回収")

    // e1 不動（消滅なし→回収なし）
    const s2 = game("008-e1-novanish")
    s2.players.p1.trashCards = [VANILLA]
    const garu2 = putSpirit(s2, "p1", "SD45-008", 1)
    putSpirit(s2, "p2", VANILLA, 2)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: garu2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1 && !s2.players.p1.hand.includes(VANILLA), "消滅しなければ回収なし")

    // e2 動く（Lv2【超進化】）
    const s3 = game("008-e2")
    s3.players.p1.hand = ["SD45-003"]
    const garu3 = putSpirit(s3, "p1", "SD45-008", 2) // Lv2
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: garu3.instanceId })
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-003"), "SD45-008-e2 Lv2【超進化】で完全体召喚")
}

// ── 9. SD45-009 ワーガルルモン ［2］（e1: 召喚時1ドロー / e2: 同時召喚＋COST_MODEL確認）──
console.log("=== 9. SD45-009 ワーガルルモン ［2］ ===")
{
    const s = game("009-e1")
    s.players.p1.hand = ["SD45-009"]
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.length === 1, "SD45-009-e1 召喚時1ドロー")

    // e2 不動（COST_MODEL）: コスト6ウォーグレイモンのみでは起動不可
    const s2 = game("009-e2-empty")
    s2.players.p1.hand = [D_WG_COST6]
    const wg2 = putSpirit(s2, "p1", "SD45-009", 3) // Lv2
    enterAttackFlash(s2, "p1", wg2.instanceId)
    const r2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: wg2.instanceId, effectId: "SD45-009-e2" })
    assert(r2 !== null, "コスト7以外のウォーグレイモンのみでは SD45-009-e2 は起動不可")

    // e2 動く: メタルガルルモン＋コスト7ウォーグレイモン同時召喚
    const s3 = game("009-e2-both")
    s3.players.p1.hand = ["SD45-010", "SD45-005"]
    const wg3 = putSpirit(s3, "p1", "SD45-009", 3)
    enterAttackFlash(s3, "p1", wg3.instanceId)
    const r3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: wg3.instanceId, effectId: "SD45-009-e2" })
    assert(r3 === null, `SD45-009-e2 成功: ${r3 ?? ""}`)
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-010"), "メタルガルルモン召喚")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "SD45-005"), "コスト7ウォーグレイモン召喚")
}

// ── 10. SD45-010 メタルガルルモン ［2］（e1a/e1b: 召喚/アタック時2コア除去 / e2: 自スピリット効果消滅時1ドロー）──
console.log("=== 10. SD45-010 メタルガルルモン ［2］ ===")
{
    const s = game("010-e1a-e2")
    s.players.p1.hand = ["SD45-010"]
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) // Lv2
    assert(s.players.p2.field.spirits.length === 0, "SD45-010-e1a 召喚時2コア除去で2体消滅")
    assert(s.players.p1.hand.length >= 1, "SD45-010-e2 自スピリット効果による相手スピリット消滅でドロー")

    const s2 = game("010-e1b")
    const mg = putSpirit(s2, "p1", "SD45-010", 1) // Lv1
    putSpirit(s2, "p2", VANILLA, 2)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mg.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "SD45-010-e1b アタック時2コア除去")
    assert(s2.players.p1.hand.length === 0, "Lv1では SD45-010-e2 は不発")
}

// ── 11. SD45-011 勇気の紋章（e1: 相手アタック中ライフ減少破壊 / e2a・e2b: 重複しないドロー＋破棄軽減）──
console.log("=== 11. SD45-011 勇気の紋章 ===")
{
    // e1 動く: 相手アタックステップに相手によってライフ減少→BP5000以下破壊
    const s = game("011-e1")
    putNexus(s, "p2", "SD45-011", 0)
    const atk = putSpirit(s, "p1", VANILLA, 1) // BP2000
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "SD45-011-e1 でBP5000以下相手スピリットを破壊")

    // e2a/e2b 重複しない（2枚あっても+1ドロー・1枚破棄のみ）
    const s2 = game("011-e2-nostack")
    putNexus(s2, "p1", "SD45-011", 1) // Lv2
    putNexus(s2, "p1", "SD45-011", 1) // 2枚目Lv2
    s2.turnPlayer = "p1"
    runTurnStart(s2) // start -> core -> draw (+1枚で計2枚ドロー、1枚破棄→手札1枚・トラッシュ1枚) -> refresh -> main
    assert(s2.players.p1.hand.length === 1 && s2.players.p1.trashCards.length === 1, `2枚でも重複せず+1ドロー＆1破棄（hand=${s2.players.p1.hand.length}, trash=${s2.players.p1.trashCards.length}）`)

    // e2b グレイモンがいれば破棄0枚
    const s3 = game("011-e2-greymon")
    putNexus(s3, "p1", "SD45-011", 1)
    putSpirit(s3, "p1", "SD45-002", 1) // グレイモン［2］
    s3.turnPlayer = "p1"
    runTurnStart(s3)
    assert(s3.players.p1.hand.length === 2 && s3.players.p1.trashCards.length === 0, "グレイモンがいると破棄0枚で手札2枚")
}

// ── 12. SD45-012 友情の紋章（e1: 自アタックBP+3000 / e2: 完全体/究極体破壊時手札1枚破棄で疲労残し）──
console.log("=== 12. SD45-012 友情の紋章 ===")
{
    const s = game("012-e1-e2")
    putNexus(s, "p1", "SD45-012", 1) // Lv2
    const seicho = putSpirit(s, "p1", "SD45-001", 1) // 成長期 BP2000
    const kyukyoku = putSpirit(s, "p1", "SD45-005", 1) // 究極体 BP7000
    s.turnPlayer = "p1"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", seicho) === 5000, "SD45-012-e1 成長期は自アタック中BP+3000")
    assert(effectiveBp(s, "p1", kyukyoku) === 7000, "究極体には BP+3000 は乗らない")

    // e2 動く: 究極体破壊時に手札1枚破棄で疲労状態で残る
    s.players.p1.hand = [VANILLA]
    destroySpirit(s, "p1", kyukyoku.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const stayed = s.players.p1.field.spirits.find((x) => x.instanceId === kyukyoku.instanceId)
    assert(stayed !== undefined && stayed.isRested, "SD45-012-e2 で究極体が疲労状態で場に残った")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(VANILLA), "手札1枚が破棄された")
}

// ── 13. SD45-013 エボリューションドロー（e1: メイン2ドロー＋究極体で破壊 / e2: フラッシュBP+3000）──
console.log("=== 13. SD45-013 エボリューションドロー ===")
{
    // e1 動く（究極体あり→2ドロー＋破壊）
    const s = game("013-e1-ult")
    s.players.p1.hand = ["SD45-013"]
    putSpirit(s, "p1", "SD45-005", 1) // 究極体
    putUltimate(s, "p2", D_ULT_8K, 1) // BP8000アルティメット
    s.phase = "main"
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 2, "SD45-013-e1 で2ドロー")
    assert(s.players.p2.field.ultimates.length === 0, "究極体ありでBP10000以下アルティメット破壊")

    // e1 究極体なし→2ドローのみ
    const s2 = game("013-e1-noult")
    s2.players.p1.hand = ["SD45-013"]
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "main"
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.length === 2 && s2.players.p2.field.spirits.length === 1, "究極体なしでは破壊しない")

    // e2 フラッシュ: スピリット1体BP+3000
    const s3 = game("013-e2")
    s3.players.p1.hand = ["SD45-013"]
    const sp = putSpirit(s3, "p1", VANILLA, 1) // BP2000
    enterAttackFlash(s3, "p1", sp.instanceId)
    const r013 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp.instanceId })
    assert(r013 === null, `SD45-013-e2 使用成功: ${r013 ?? ""}`)
    assert(effectiveBp(s3, "p1", sp) === 4000, `SD45-013-e2 フラッシュでBP+3000（実際=${effectiveBp(s3, "p1", sp)}）`)
}

// ── 14. SD45-014 エボリューションシュート（P-1: 召喚/煌臨でトラッシュ回収・同名ターン1回共有 / e2: フラッシュ2コア除去）──
console.log("=== 14. SD45-014 エボリューションシュート（P-1検証） ===")
{
    // P-1a: 究極体《煌臨》でトラッシュから回収され、召喚専用(on:["summoned"])は回収されない
    const s = game("014-p1-kourin")
    s.players.p1.trashCards = ["SD45-014", "SD45-014", D_SUMMON_ONLY_TRASH]
    s.players.p1.hand = ["SD45-006"] // 究極体
    const host = putSpirit(s, "p1", "SD45-005", 3)
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const returned = s.players.p1.hand.filter((id) => id === "SD45-014").length
    assert(returned === 1, `究極体《煌臨》で SD45-014 がちょうど1枚だけ回収（実際=${returned}）`)
    assert(!s.players.p1.hand.includes(D_SUMMON_ONLY_TRASH), "on:[summoned] のみのカードは《煌臨》では回収されない")

    // P-1b: 同じターンに続けて究極体を召喚しても、onceScope:"name" 共有により2枚目は戻らない
    s.phase = "main"
    s.battle = null
    s.players.p1.hand.push("SD45-005")
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    const returnedAfterSummon = s.players.p1.hand.filter((id) => id === "SD45-014").length
    assert(returnedAfterSummon === 1, "同ターンに《煌臨》→召喚しても同名ターン1回共有で2枚目は戻らない")

    // P-1c: 究極体召喚だけでも回収される
    const s2 = game("014-p1-summon")
    s2.players.p1.trashCards = ["SD45-014", D_SUMMON_ONLY_TRASH]
    s2.players.p1.hand = ["SD45-005"]
    s2.phase = "main"
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.hand.includes("SD45-014"), "究極体召喚で SD45-014 が回収された")
    assert(s2.players.p1.hand.includes(D_SUMMON_ONLY_TRASH), "召喚では on:[summoned] カードも回収される")

    // e2: フラッシュで相手アルティメット1体から2コア除去
    const s3 = game("014-e2")
    s3.players.p1.hand = ["SD45-014"]
    const sp3 = putSpirit(s3, "p1", VANILLA, 1)
    const oppUlt3 = putUltimate(s3, "p2", D_ULT_8K, 3)
    enterAttackFlash(s3, "p1", sp3.instanceId)
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppUlt3.instanceId })
    assert(oppUlt3.cores === 1, "SD45-014-e2 で相手アルティメットから2コア除去")
}

// ── 15. SD45-CP01 ホウオウモン（P-2: トラッシュからの《煌臨》・e2 任意断り＆効果発揮禁止・e3 アタック時破壊）──
console.log("=== 15. SD45-CP01 ホウオウモン（P-2検証） ===")
{
    // P-2: トラッシュからの《煌臨》がルール判定・UI補助・AI候補・実行すべてで動く／通常煌臨(CP02)はトラッシュ不可
    const s = game("cp01-p2-trash")
    s.players.p1.trashCards = ["SD45-CP01", "SD45-CP02"]
    const host = putSpirit(s, "p1", "SD45-003", 3) // コスト5・赤・完全体
    const oppSp = putSpirit(s, "p2", D_BP10K_ONDESTROY, 1) // BP10000 破壊時1ドロー持ち
    enterAttackFlash(s, "p1", host.instanceId)

    assert(typeof kourinCheck(s, "p1", 0, undefined, "trash") !== "string", "SD45-CP01 はトラッシュから煌臨可")
    assert(typeof kourinCheck(s, "p1", 1, undefined, "trash") === "string", "from:[hand] の SD45-CP02 はトラッシュから煌臨不可")
    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    assert(hasUsableTrashKourin(v1, "p1"), "hasUsableTrashKourin が true")
    assert(trashKourinOptions(v1, "p1", 0).length === 1, "trashKourinOptions が SD45-CP01 に1件返す")
    assert(trashKourinOptions(v1, "p1", 1).length === 0, "trashKourinOptions が SD45-CP02 に0件返す")
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(aiMoves.some((m) => m.action.type === "kourin" && m.action.fromTrash === true && m.action.handIndex === 0), "AI候補に fromTrash 煌臨が含まれる")

    const r = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, fromTrash: true })
    assert(r === null, `トラッシュから SD45-CP01 煌臨成功: ${r ?? ""}`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "SD45-CP01"), "ホウオウモンが場に重なった")
    assert(!s.players.p1.trashCards.includes("SD45-CP01"), "トラッシュからホウオウモンが除かれた")
    assert(s.players.p1.hand.includes("SD45-003"), "CP01-e2 で赤完全体の煌臨元を手札に戻した")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "BP10000相手スピリットを破壊")
    assert(s.players.p2.hand.length === 0, "破壊したスピリットの破壊時1ドロー効果が発揮されない（suppressOnDestroy）")

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp01-e2-decline", true)
    sDec.players.p1.trashCards = ["SD45-CP01"]
    const hostD = putSpirit(sDec, "p1", "SD45-003", 3)
    const oppD = putSpirit(sDec, "p2", D_BP10K_ONDESTROY, 1)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId, fromTrash: true })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP01-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p2.field.spirits.some((x) => x.instanceId === oppD.instanceId), "断ったら相手BP10000は破壊されない")

    // e3: Lv2アタック時BP10000以下破壊
    const s3 = game("cp01-e3")
    const hou = putSpirit(s3, "p1", "SD45-CP01", 3) // Lv2
    putSpirit(s3, "p2", D_BP10K_ONDESTROY, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: hou.instanceId })
    assert(s3.players.p2.field.spirits.length === 0, "SD45-CP01-e3 Lv2アタック時BP10000破壊")
}

// ── 16. SD45-CP02 ヘラクルカブテリモン（e1/e2 断り含む / e3 相手不在でも回復）──
console.log("=== 16. SD45-CP02 ヘラクルカブテリモン ===")
{
    const s = game("cp02-ok")
    s.players.p1.hand = ["SD45-CP02"]
    const host = putSpirit(s, "p1", D_GREEN_KANZEN, 2)
    enterAttackFlash(s, "p1", host.instanceId)
    const r = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(r === null, `SD45-CP02 煌臨成功: ${r ?? ""}`)
    const hera = s.players.p1.field.spirits.find((x) => x.cardId === "SD45-CP02")!
    assert(s.players.p1.hand.includes(D_GREEN_KANZEN), "CP02-e2 緑完全体を手札回収")
    assert(hera.cores === 5, `CP02-e2 ボイドから3コア追加（2+3=5、実際=${hera.cores}）`)

    // e3: 相手スピリット不在でも3コアトラッシュで回復する
    handleAction(s, "p2", { type: "pass" })
    const r3 = handleAction(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "SD45-CP02-e3" })
    assert(r3 === null, `SD45-CP02-e3 起動成功: ${r3 ?? ""}`)
    assert(hera.cores === 2 && !hera.isRested, "相手不在でも自身3コアをトラッシュに置いて回復する")

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp02-decline", true)
    sDec.players.p1.hand = ["SD45-CP02"]
    const hostD = putSpirit(sDec, "p1", D_GREEN_KANZEN, 2)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP02-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    const heraD = sDec.players.p1.field.spirits.find((x) => x.cardId === "SD45-CP02")!
    assert(heraD.cores === 2, "断ったらコアが増えない")
}

// ── 17. SD45-CP03 ロゼモン（e1/e2 断り含む / e3 Lv2アタック時相手バースト封じ）──
console.log("=== 17. SD45-CP03 ロゼモン ===")
{
    const s = game("cp03-ok")
    s.players.p1.hand = ["SD45-CP03"]
    const host = putSpirit(s, "p1", D_GREEN_KANZEN, 3)
    putSpirit(s, "p2", VANILLA, 1, true)
    putSpirit(s, "p2", VANILLA, 1, true)
    putSpirit(s, "p2", VANILLA, 1, false) // 回復状態は対象外
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p1.hand.includes(D_GREEN_KANZEN), "CP03-e2 緑完全体回収")
    assert(s.players.p2.field.spirits.length === 1 && !s.players.p2.field.spirits[0]?.isRested, "疲労2体をデッキ上へ戻し回復1体が残る")

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp03-decline", true)
    sDec.players.p1.hand = ["SD45-CP03"]
    const hostD = putSpirit(sDec, "p1", D_GREEN_KANZEN, 3)
    putSpirit(sDec, "p2", VANILLA, 1, true)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP03-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p2.field.spirits.length === 1, "断ったらデッキ上に戻らない")

    // e3: Lv2アタック中、相手ライフ減少後バーストが発動できない
    const s3 = game("cp03-e3")
    placeBurst(s3, "p2", "SD45-004")
    const rose = putSpirit(s3, "p1", "SD45-CP03", 3) // Lv2
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: rose.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p2.burst !== null, "SD45-CP03-e3 により相手バーストが発動できない")
}

// ── 18. SD45-CP04 セラフィモン（e1/e2 断り含む / e3 BP10000以下アンブロッカブル）──
console.log("=== 18. SD45-CP04 セラフィモン ===")
{
    const s = game("cp04-ok")
    s.players.p1.hand = ["SD45-CP04"]
    const host = putSpirit(s, "p1", D_YELLOW_KANZEN, 3)
    putSpirit(s, "p2", D_BP10K_ONDESTROY, 1) // BP10000 -> 0で破壊
    const big = putSpirit(s, "p2", D_BP12K_SPIRIT, 1) // BP12000 -> 2000で残る
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p1.hand.includes(D_YELLOW_KANZEN), "CP04-e2 黄完全体回収")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === big.instanceId, "BP0になった相手スピリット破壊")
    assert(effectiveBp(s, "p2", big) === 2000, "残ったスピリットもBP-10000されている")

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp04-decline", true)
    sDec.players.p1.hand = ["SD45-CP04"]
    const hostD = putSpirit(sDec, "p1", D_YELLOW_KANZEN, 3)
    putSpirit(sDec, "p2", D_BP10K_ONDESTROY, 1)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP04-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p2.field.spirits.length === 1, "断ったらBP-10000・破壊されない")

    // e3: Lv2アタック時 BP10000以下スピリット/アルティメットからブロックされない、BP12000からはブロックされる
    const s3 = game("cp04-e3")
    const sera = putSpirit(s3, "p1", "SD45-CP04", 3) // Lv2
    const blkUlt8k = putUltimate(s3, "p2", D_ULT_8K, 1)
    const blkSp12k = putSpirit(s3, "p2", D_BP12K_SPIRIT, 1)
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: sera.instanceId })
    assert(canBlock(s3, "p2", blkUlt8k, "p1", sera) !== null, "BP8000アルティメットはセラフィモンをブロック不可")
    assert(canBlock(s3, "p2", blkSp12k, "p1", sera) === null, "BP12000スピリットはブロック可")
}

// ── 19. SD45-CP05 ホーリードラモン（e1/e2 断り含む / e3 ライフ1トラッシュ→回復）──
console.log("=== 19. SD45-CP05 ホーリードラモン ===")
{
    const s = game("cp05-ok")
    s.players.p1.hand = ["SD45-CP05"]
    const host = putSpirit(s, "p1", D_YELLOW_KANZEN, 2) // Lv2
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const holy = s.players.p1.field.spirits.find((x) => x.cardId === "SD45-CP05")!
    assert(s.players.p1.hand.includes(D_YELLOW_KANZEN), "CP05-e2 黄完全体回収")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppSp) === 0, "CP05-e2 相手スピリットのシンボルが0になった")

    // e3: バトル中フラッシュでライフ1コアをトラッシュへ→回復
    handleAction(s, "p2", { type: "pass" })
    const lifeBefore = s.players.p1.life
    const r3 = handleAction(s, "p1", { type: "activateAbility", instanceId: holy.instanceId, effectId: "SD45-CP05-e3" })
    assert(r3 === null && s.players.p1.life === lifeBefore - 1 && !holy.isRested, "CP05-e3 ライフ1コアをトラッシュに置いて回復")

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp05-decline", true)
    sDec.players.p1.hand = ["SD45-CP05"]
    const hostD = putSpirit(sDec, "p1", D_YELLOW_KANZEN, 2)
    const oppD = putSpirit(sDec, "p2", VANILLA, 1)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP05-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    refreshLevelAsOverrides(sDec)
    assert(instanceSymbolCount(oppD) === 1, "断ったらシンボルは0にならない")
}

// ── 20. SD45-CP06 ヴァイクモン（e1/e2 断り含む / e3 Lv2アタック時バトル終了時7枚破棄）──
console.log("=== 20. SD45-CP06 ヴァイクモン ===")
{
    const s = game("cp06-ok")
    s.players.p1.hand = ["SD45-CP06"]
    s.players.p2.deck = ["SD45-013", VANILLA, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const host = putSpirit(s, "p1", D_BLUE_KANZEN, 4) // Lv2
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const vik = s.players.p1.field.spirits.find((x) => x.cardId === "SD45-CP06")!
    assert(s.players.p1.hand.includes(D_BLUE_KANZEN), "CP06-e2 青完全体回収")
    assert(s.players.p2.trashCards.length === 5, "相手デッキ5枚破棄")
    assert(!vik.isRested, "マジック破棄によりヴァイクモンが回復した")

    // e3: Lv2アタック時、バトル終了時に相手デッキ7枚破棄
    const s3 = game("cp06-e3")
    const vik3 = putSpirit(s3, "p1", "SD45-CP06", 4) // Lv2
    const deckBefore = s3.players.p2.deck.length
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: vik3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p2.deck.length === deckBefore - 7, `CP06-e3 バトル終了時に相手デッキ7枚破棄（残=${s3.players.p2.deck.length}）`)

    // e2 断り（interactiveTargets = true）
    const sDec = game("cp06-decline", true)
    sDec.players.p1.hand = ["SD45-CP06"]
    const hostD = putSpirit(sDec, "p1", D_BLUE_KANZEN, 4)
    enterAttackFlash(sDec, "p1", hostD.instanceId)
    handleAction(sDec, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId })
    assert(sDec.pendingChoice?.optional === true, "SD45-CP06-e2 任意確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice" })
    assert(sDec.players.p2.trashCards.length === 0, "断ったら5枚破棄しない")
}

// ── 21. SD45-X01 オメガモン マーシフルモード（e1 コスト7以上煌臨 / e2 BP合計15000破壊＋さらに究極体好きなだけ追加（0枚含む） / e3 煌臨元破棄→回復）──
console.log("=== 21. SD45-X01 オメガモン マーシフルモード ===")
{
    // e1 & e2（破壊＋手札/トラッシュの究極体追加）& e3（煌臨元破棄で回復）
    const s = game("x01-ok")
    s.players.p1.hand = ["SD45-X01", "SD45-005"] // 手札に究極体1枚
    s.players.p1.trashCards = ["SD45-010", VANILLA] // トラッシュに究極体1枚＋非究極体1枚
    const host = putSpirit(s, "p1", "SD45-006", 4) // コスト8・4コア（X01でLv2、アタック時効果なし）
    putSpirit(s, "p2", D_BP10K_ONDESTROY, 1) // BP10000
    putSpirit(s, "p2", VANILLA, 1) // BP1000 (合計11000 <= 15000)
    putSpirit(s, "p2", "SD45-X01", 4) // BP16000 (> 15000 なので入らない)
    enterAttackFlash(s, "p1", host.instanceId)
    const r = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(r === null, `SD45-X01 煌臨成功: ${r ?? ""}`)
    const x01 = s.players.p1.field.spirits.find((x) => x.cardId === "SD45-X01")!
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === "SD45-X01", "BP合計15000まで相手スピリット2体破壊しBP16000が残る")
    assert((x01.kourinOrigins?.length ?? 0) === 3, `元の煌臨元1枚＋手札/トラッシュ究極体2枚＝計3枚（実際=${x01.kourinOrigins?.length ?? 0}）`)
    assert(s.players.p1.trashCards.includes(VANILLA), "究極体以外は煌臨元に追加されない")

    // e3: フラッシュで煌臨元1枚破棄→自身回復
    handleAction(s, "p2", { type: "pass" })
    const r3 = handleAction(s, "p1", { type: "activateAbility", instanceId: x01.instanceId, effectId: "SD45-X01-e3" })
    assert(r3 === null && !x01.isRested && (x01.kourinOrigins?.length ?? 0) === 2, `SD45-X01-e3 で煌臨元1枚破棄して回復: ${r3 ?? ""}`)

    // e2 さらに＆好きなだけ0枚（interactiveTargets = true）: 相手が0体でも追加確認が出て、0枚（スキップ）を選べる
    const sZero = game("x01-zero-add", true)
    sZero.players.p1.hand = ["SD45-X01", "SD45-005"]
    sZero.players.p1.trashCards = ["SD45-010"]
    const atkZ = putSpirit(sZero, "p1", VANILLA, 1)
    const hostZ = putSpirit(sZero, "p1", "SD45-005", 4)
    enterAttackFlash(sZero, "p1", atkZ.instanceId)
    const rZ = handleAction(sZero, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostZ.instanceId })
    assert(rZ === null, `SD45-X01 0枚確認用煌臨成功: ${rZ ?? ""}`)
    assert(sZero.pendingChoice !== null, "相手0体でも「さらに」の究極体追加の選択が出る")
    while (sZero.pendingChoice !== null) {
        handleAction(sZero, "p1", { type: "resolveChoice" })
    }
    const x01Z = sZero.players.p1.field.spirits.find((x) => x.cardId === "SD45-X01")!
    assert((x01Z.kourinOrigins?.length ?? 0) === 1, `0枚選択で追加0枚（元の煌臨元1枚のみ、実際=${x01Z.kourinOrigins?.length ?? 0}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2071）")
