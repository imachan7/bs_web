// smoke パート2093（CB06 u03 【チェンジ】10枚＋不足部品 FCB06-1/2/4/5/21）
// 設計参照: docs/design/CB06_PARTS.md / docs/design/CB06_PLAN.md / docs/design/CB06_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    resolveAction,
    summary,
} from "./helpers"
import type { GameState } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB, getCard } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveCost, handAbilityEffectiveCost } from "../../shared/cost"
import { flashFirstPlayer } from "../../shared/rules/flashOrder"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { instColors } from "../../shared/rules/level"

const GEIZ = "CB06-004"
const R_TITAN = "CB06-006"
const R_DRAGON = "CB06-007"
const R_PEGASUS = "CB06-008"
const KAIXA = "CB06-009"
const DELTA = "CB06-011"
const BUILD3 = "CB06-014"
const R_IXA = "CB06-035"
const PANDORA = "CB06-075"
const ZIO = "CB06-X05"

const KUUGA_TITAN = "CB04-006"
const KUUGA_DRAGON = "CB04-007"
const KUUGA_PEGASUS = "CB04-005"
const IXA_BURST = "CB06-026"

// テスト用ダミーカード
const D_KAMEN_C4 = "ZTEST2093-KAMEN-C4"
const D_KAMEN_C5 = "ZTEST2093-KAMEN-C5"
const D_NON_KAMEN_CHANGE = "ZTEST2093-NK-CHG"
const D_NON_KAMEN_ACCEL = "ZTEST2093-NK-ACC"
const D_NON_KAMEN_SPIRIT = "ZTEST2093-NK-SP"
const D_BUILD_SP = "ZTEST2093-BUILD"
const D_CROSSZ_SP = "ZTEST2093-CROSSZ"
const D_OPP_NEXUS = "ZTEST2093-OPP-NEX"
const D_OPP_2SYM = "ZTEST2093-OPP-2SYM"
const D_OPP_1SYM = "ZTEST2093-OPP-1SYM"
const D_OPP_BRAVE = "ZTEST2093-OPP-BRAVE"
const D_OPP_ONDESTROY = "ZTEST2093-OPP-OD"
const D_OPP_BP10000 = "ZTEST2093-OPP-10K"
const D_OPP_ARMOR_RP = "ZTEST2093-OPP-ARMOR"
const D_ULTIMATE = "ZTEST2093-ULT"
const D_RED_BLUE_CHANGE = "ZTEST2093-RB-CHG"

function registerDummies(): void {
    const mkSpirit = (
        cardId: string,
        name: string,
        overrides: {
            colors?: CardData["colors"]
            cost?: number
            reduction?: CardData["reduction"]
            family?: string[]
            levels?: CardData["levels"]
            symbol?: CardData["symbol"]
            flash?: boolean
            effects?: CardData["effects"]
        } = {},
    ): CardData => ({
        cardId,
        name,
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...overrides,
    })
    CARD_DB.set(D_KAMEN_C4, mkSpirit(D_KAMEN_C4, "テスト仮面C4", { cost: 4, family: ["仮面"] }))
    CARD_DB.set(D_KAMEN_C5, mkSpirit(D_KAMEN_C5, "テスト仮面C5", { cost: 5, family: ["仮面"] }))
    CARD_DB.set(D_NON_KAMEN_SPIRIT, mkSpirit(D_NON_KAMEN_SPIRIT, "テスト非仮面", { cost: 4, reduction: ["red", "red"], family: ["古竜"], symbol: ["blue"], colors: ["blue"] }))
    CARD_DB.set(D_BUILD_SP, mkSpirit(D_BUILD_SP, "テストビルド", { cost: 3, family: ["仮面"] }))
    CARD_DB.set(D_CROSSZ_SP, mkSpirit(D_CROSSZ_SP, "テストクローズ", { cost: 3, family: ["仮面"] }))
    CARD_DB.set(D_OPP_NEXUS, {
        cardId: D_OPP_NEXUS,
        name: "相手ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_OPP_2SYM, mkSpirit(D_OPP_2SYM, "相手2シンボル", { cost: 5, family: ["古竜"], symbol: ["red", "red"], levels: [{ level: 1, cores: 1, bp: 5000 }] }))
    CARD_DB.set(D_OPP_1SYM, mkSpirit(D_OPP_1SYM, "相手1シンボル", { cost: 3, family: ["古竜"], symbol: ["red"], levels: [{ level: 1, cores: 1, bp: 5000 }] }))
    CARD_DB.set(D_OPP_BRAVE, {
        cardId: D_OPP_BRAVE,
        name: "相手ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["white"],
        cost: 4,
        reduction: ["white"],
        family: ["武装"],
        symbol: ["white"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_OPP_ONDESTROY, mkSpirit(D_OPP_ONDESTROY, "相手破壊時ドロー", {
        cost: 3,
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [{ id: "ZTEST2093-OD-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    }))
    CARD_DB.set(D_OPP_BP10000, mkSpirit(D_OPP_BP10000, "相手BP10000", { cost: 6, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 10000 }] }))
    CARD_DB.set(D_OPP_ARMOR_RP, mkSpirit(D_OPP_ARMOR_RP, "相手赤紫装甲", {
        colors: ["white"],
        cost: 5,
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [{ id: "ZTEST2093-ARMOR-e1", kind: "keyword", keyword: "superArmor", colors: ["red", "purple"], levels: [1] }],
    }))
    CARD_DB.set(D_ULTIMATE, {
        cardId: D_ULTIMATE,
        name: "テストアルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: ["red"],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_NON_KAMEN_CHANGE, mkSpirit(D_NON_KAMEN_CHANGE, "非仮面チェンジ", {
        cost: 5,
        family: ["古竜"],
        flash: true,
        effects: [{
            id: "ZTEST2093-NK-CHG-e1",
            kind: "handActivated",
            keyword: "change",
            timing: "flash",
            cost: { pay: 5, reduction: ["red", "red"] },
            asSpiritEffect: true,
            action: { type: "change", then: { type: "draw", count: 1 }, swap: { filter: { family: "古竜" }, state: "refreshed" } },
        }],
    }))
    CARD_DB.set(D_NON_KAMEN_ACCEL, mkSpirit(D_NON_KAMEN_ACCEL, "仮面アクセル", {
        cost: 5,
        family: ["仮面"],
        flash: true,
        effects: [{
            id: "ZTEST2093-NK-ACC-e1",
            kind: "handActivated",
            keyword: "accel",
            timing: "flash",
            cost: { pay: 5, reduction: ["red", "red"] },
            action: { type: "draw", count: 1 },
        }],
    }))
    CARD_DB.set(D_RED_BLUE_CHANGE, mkSpirit(D_RED_BLUE_CHANGE, "赤青チェンジ", {
        colors: ["red", "blue"],
        cost: 6,
        family: ["仮面"],
        flash: true,
        effects: [{
            id: "ZTEST2093-RB-CHG-e1",
            kind: "handActivated",
            keyword: "change",
            timing: "flash",
            cost: { pay: 6, reduction: ["red", "red", "blue", "blue"] },
            asSpiritEffect: true,
            action: { type: "change", then: { type: "draw", count: 1 }, swap: { filter: { family: "仮面" }, state: "refreshed" } },
        }],
    }))
}

registerDummies()

function freshGame(seed: string, phase: GameState["phase"] = "attack", turnPlayer: "p1" | "p2" = "p1"): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.combinedBraves = []
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.combinedBraves = []
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    s.players.p2.reserve = 10
    s.players.p2.trashCores = 0
    return s
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err ?? ""}`)
}

function openP1Flash(s: GameState, attackerInstanceId: string): void {
    ok(handleAction(s, "p1", { type: "attack", instanceId: attackerInstanceId }), "フラッシュ用のアタック宣言")
    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        ok(handleAction(s, "p2", { type: "pass" }), "p2 フラッシュパス")
    }
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 12 && s.battle !== null; i++) {
        if (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "バトル中フラッシュパス")
        else ok(handleAction(s, "p2", { type: "takeLife" }), "ライフ受け")
    }
}

console.log("=== 1. CB06-004 仮面ライダーゲイツ（onSummon＋FCB06-1 fullReduction） ===")
{
    const s = freshGame("geiz-1", "main", "p1")
    s.players.p1.hand = [GEIZ]
    s.players.p1.trashCards = [D_NON_KAMEN_SPIRIT, D_KAMEN_C4]
    s.players.p1.reserve = 10
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "ゲイツ召喚")
    assert(s.players.p1.hand.includes(D_KAMEN_C4), "CB06-004-e1: トラッシュの仮面スピリット1枚を手札に戻す")
    assert(!s.players.p1.hand.includes(D_NON_KAMEN_SPIRIT), "CB06-004-e1: 非仮面は戻らない")
}
{
    const s = freshGame("geiz-2", "attack", "p1")
    // ゲイツ Lv2（コア3）、盤面シンボル赤1つだけ。カイザのチェンジは 6[赤][赤][赤][紫]（本来なら5コスト）
    const geiz = createInstance(GEIZ, s.turn, 3)
    s.players.p1.field.spirits.push(geiz)
    s.players.p1.hand = [KAIXA, D_NON_KAMEN_CHANGE, D_NON_KAMEN_ACCEL]
    refreshLevelAsOverrides(s)

    const kaixaCard = getCard(KAIXA)
    const costLv2 = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red", "purple"], kaixaCard, "hand", "change")
    assert(costLv2 === 2, `CB06-004-e2: ゲイツLv2自アタックステップで仮面チェンジがフル軽減 (expected 2, got ${costLv2})`)

    const opts = handUsageOptions(s, "p1", 0)
    const chgOpt = opts.find((o) => o.kind === "handAbility" && o.effectId === "CB06-009-e1")
    assert(chgOpt?.cost === 2, `CB06-004-e2: UI handUsageOptions も同じくコスト2 (got ${chgOpt?.cost})`)

    // 非仮面チェンジには効かない（5[赤][赤]で赤1シンボル→4）
    const nkCost = handAbilityEffectiveCost(s, "p1", 5, ["red", "red"], getCard(D_NON_KAMEN_CHANGE), "hand", "change")
    assert(nkCost === 4, `CB06-004-e2: 非仮面チェンジには効かない (expected 4, got ${nkCost})`)

    // 仮面アクセルには効かない（5[赤][赤]で赤1シンボル→4）
    const accCost = handAbilityEffectiveCost(s, "p1", 5, ["red", "red"], getCard(D_NON_KAMEN_ACCEL), "hand", "accel")
    assert(accCost === 4, `CB06-004-e2: アクセルには効かない (expected 4, got ${accCost})`)

    // Lv1では効かない
    geiz.cores = 1
    refreshLevelAsOverrides(s)
    const costLv1 = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red", "purple"], kaixaCard, "hand", "change")
    assert(costLv1 === 5, `CB06-004-e2: Lv1ではフル軽減にならない (expected 5, got ${costLv1})`)

    // 相手アタックステップでは効かない
    geiz.cores = 3
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    const costOppTurn = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red", "purple"], kaixaCard, "hand", "change")
    assert(costOppTurn === 5, `CB06-004-e2: 相手ターンでは効かない (expected 5, got ${costOppTurn})`)

    // 実際に使用してコスト2だけ払われることも確認
    s.turnPlayer = "p1"
    s.players.p1.reserve = 2
    refreshLevelAsOverrides(s)
    openP1Flash(s, geiz.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-009-e1", paySources: [] }), "CB06-004-e2: 実際にコスト2でカイザのチェンジを使用")
    assert(s.players.p1.reserve === 0, "CB06-004-e2: リザーブから2コストだけ支払われた")
}

console.log("=== 2. CB06-006/007/008 クウガ ライジング3種（FCB06-1 scope:self replace ＋各効果） ===")
{
    // CB06-006 ライジングタイタン
    const s = freshGame("rtitan", "attack", "p1")
    const r1 = createInstance(D_KAMEN_C4, s.turn, 1)
    const r2 = createInstance(D_KAMEN_C4, s.turn, 1)
    const titan = createInstance(KUUGA_TITAN, s.turn, 1)
    s.players.p1.field.spirits.push(r1, r2)
    s.players.p1.hand = [R_TITAN]
    refreshLevelAsOverrides(s)

    // タイタンフォーム不在：6[赤][赤]、赤2シンボル → 4
    const noTitan = handAbilityEffectiveCost(s, "p1", 6, ["red", "red"], getCard(R_TITAN), "hand", "change")
    assert(noTitan === 4, `CB06-006-e1: タイタン不在時はコスト4 (got ${noTitan})`)

    // タイタンフォームあり：4[赤][赤][赤]、赤3シンボル → 1
    s.players.p1.field.spirits.push(titan)
    refreshLevelAsOverrides(s)
    const withTitan = handAbilityEffectiveCost(s, "p1", 6, ["red", "red"], getCard(R_TITAN), "hand", "change")
    assert(withTitan === 1, `CB06-006-e1: タイタンあり時はコスト1 (got ${withTitan})`)
    const uiOpt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "handAbility" && o.effectId === "CB06-006-e2")
    assert(uiOpt?.cost === 1, `CB06-006-e1: UIコストも1 (got ${uiOpt?.cost})`)

    // e2: 相手ネクサス2枚を全破壊＋入れ替え
    s.players.p2.field.nexuses.push(createInstance(D_OPP_NEXUS, s.turn, 0), createInstance(D_OPP_NEXUS, s.turn, 0))
    openP1Flash(s, r1.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-006-e2", paySources: [] }), "CB06-006-e2 実行")
    assert(s.players.p2.field.nexuses.length === 0, "CB06-006-e2: 相手ネクサスすべて破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === R_TITAN), "CB06-006-e2: 入れ替え完了")

    // e3: 相手の効果で破壊されない
    resolveAction(s, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === R_TITAN), "CB06-006-e3: 相手の効果で破壊されない")
}
{
    // CB06-007 ライジングドラゴン
    const s = freshGame("rdragon", "attack", "p1")
    const atkSp = createInstance(D_KAMEN_C4, s.turn, 1)
    s.players.p1.field.spirits.push(atkSp, createInstance(D_KAMEN_C4, s.turn, 1))
    s.players.p1.hand = [R_DRAGON]
    refreshLevelAsOverrides(s)
    assert(handAbilityEffectiveCost(s, "p1", 6, ["red", "red"], getCard(R_DRAGON), "hand", "change") === 4, "CB06-007-e1: ドラゴン不在時コスト4")

    s.players.p1.field.spirits.push(createInstance(KUUGA_DRAGON, s.turn, 3))
    refreshLevelAsOverrides(s)
    assert(handAbilityEffectiveCost(s, "p1", 6, ["red", "red"], getCard(R_DRAGON), "hand", "change") === 1, "CB06-007-e1: ドラゴンあり時コスト1")

    // e2: シンボル2つ以上の相手スピリットすべて破壊（1シンボルは残る）
    s.players.p2.field.spirits.push(createInstance(D_OPP_2SYM, s.turn, 1), createInstance(D_OPP_1SYM, s.turn, 1))
    openP1Flash(s, atkSp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-007-e2", paySources: [] }), "CB06-007-e2 実行")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_1SYM, "CB06-007-e2: 2シンボル以上のみ破壊")

    // e3: Lv2アタック時で相手ブレイヴ1つ破壊
    finishBattle(s)
    const rd = s.players.p1.field.spirits.find((sp) => sp.cardId === R_DRAGON)!
    rd.cores = 3 // Lv2
    rd.isRested = false
    s.players.p2.field.spirits.push(createInstance(D_OPP_BRAVE, s.turn, 1))
    ok(handleAction(s, "p1", { type: "attack", instanceId: rd.instanceId }), "CB06-007-e3 アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === D_OPP_BRAVE), "CB06-007-e3: 相手ブレイヴを破壊")
}
{
    // CB06-008 ライジングペガサス
    const s = freshGame("rpegasus", "attack", "p1")
    const atkSp = createInstance(D_KAMEN_C4, s.turn, 1)
    s.players.p1.field.spirits.push(atkSp, createInstance(D_KAMEN_C4, s.turn, 1))
    s.players.p1.hand = [R_PEGASUS]
    refreshLevelAsOverrides(s)
    assert(handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red"], getCard(R_PEGASUS), "hand", "change") === 4, "CB06-008-e1: ペガサス不在時コスト4")

    s.players.p1.field.spirits.push(createInstance(KUUGA_PEGASUS, s.turn, 1))
    refreshLevelAsOverrides(s)
    assert(handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red"], getCard(R_PEGASUS), "hand", "change") === 1, "CB06-008-e1: ペガサスあり時コスト1")

    // e2: BP合計10000まで破壊＋破壊時効果を発揮させない
    s.players.p2.field.spirits.push(createInstance(D_OPP_ONDESTROY, s.turn, 1), createInstance(D_OPP_1SYM, s.turn, 1))
    const p2HandBefore = s.players.p2.hand.length
    openP1Flash(s, atkSp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-008-e2", paySources: [] }), "CB06-008-e2 実行")
    assert(s.players.p2.field.spirits.length === 0, "CB06-008-e2: BP合計9000の2体を破壊")
    assert(s.players.p2.hand.length === p2HandBefore, "CB06-008-e2: 破壊したスピリットの破壊時効果は発揮されない")
}

console.log("=== 3. CB06-009 仮面ライダーカイザ（FCB06-2 afterSwap＋Q13283＋e2指定アタック） ===")
{
    // ケースA: コスト4以下と入れ替え → エンドステップに自壊
    const s = freshGame("kaixa-c4", "attack", "p1")
    const sp = createInstance(D_KAMEN_C4, s.turn, 3)
    s.players.p1.field.spirits.push(sp)
    s.players.p2.field.spirits.push(createInstance(D_OPP_1SYM, s.turn, 1), createInstance(D_OPP_BP10000, s.turn, 1))
    s.players.p1.hand = [KAIXA]
    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-009-e1", paySources: [] }), "CB06-009-e1 (C4)")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === D_OPP_BP10000, "CB06-009-e1: BP9000以下のみ全破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KAIXA), "CB06-009-e1: カイザに入れ替え済み")
    finishBattle(s)
    ok(handleAction(s, "p1", { type: "endTurn" }), "エンドステップ進行")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === KAIXA), "FCB06-2: コスト4以下と入れ替わったカイザはエンドステップに破壊される")
}
{
    // ケースB: コスト5以上と入れ替え → エンドステップに破壊されない
    const s = freshGame("kaixa-c5", "attack", "p1")
    const sp = createInstance(D_KAMEN_C5, s.turn, 3)
    s.players.p1.field.spirits.push(sp)
    s.players.p1.hand = [KAIXA]
    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-009-e1", paySources: [] }), "CB06-009-e1 (C5)")
    finishBattle(s)
    ok(handleAction(s, "p1", { type: "endTurn" }), "エンドステップ進行(C5)")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KAIXA), "FCB06-2: コスト5以上と入れ替わったカイザはエンドステップに破壊されない")
}
{
    // ケースC: 対話モードで入れ替えず破棄 → afterSwap 発火しない
    const s = freshGame("kaixa-skip", "attack", "p1")
    s.interactiveTargets = true
    const sp = createInstance(D_KAMEN_C4, s.turn, 3)
    s.players.p1.field.spirits.push(sp)
    s.players.p1.hand = [KAIXA]
    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-009-e1", paySources: [] }), "CB06-009-e1 入れ替え選択開始")
    assert(s.pendingChoice !== null, "CB06-009-e1: 入れ替え対象選択待ち")
    ok(handleAction(s, "p1", { type: "resolveChoice" }), "CB06-009-e1 破棄選択")
    assert((s.turnEndActions ?? []).length === 0, "FCB06-2: 入れ替えず破棄したときは afterSwap が発火しない")
}
{
    // ケースD: Q13283 アルティメットになっていたらエンドステップに破壊されない
    const s = freshGame("kaixa-ult", "attack", "p1")
    const sp = createInstance(D_KAMEN_C4, s.turn, 3)
    s.players.p1.field.spirits.push(sp)
    s.players.p1.hand = [KAIXA]
    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-009-e1", paySources: [] }), "CB06-009-e1 (Q13283)")
    finishBattle(s)
    const kaixaInst = s.players.p1.field.spirits.find((x) => x.cardId === KAIXA)!
    // アルティメット化した状態を模擬（field.ultimates へ移し cardId をアルティメットに）
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== kaixaInst.instanceId)
    kaixaInst.cardId = D_ULTIMATE
    s.players.p1.field.ultimates.push(kaixaInst)
    ok(handleAction(s, "p1", { type: "endTurn" }), "エンドステップ進行(Q13283)")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === kaixaInst.instanceId), "Q13283: アルティメットになっていればエンドステップに破壊されない")
}
{
    // e2: Lv2-3 アタック時指定アタック＋1ドロー（Q13282 疲労スピリットも指定可能）
    const s = freshGame("kaixa-e2", "attack", "p1")
    const kaixa = createInstance(KAIXA, s.turn, 3) // Lv2
    const oppSp = createInstance(D_OPP_1SYM, s.turn, 1)
    oppSp.isRested = true
    s.players.p1.field.spirits.push(kaixa)
    s.players.p2.field.spirits.push(oppSp)
    const handBefore = s.players.p1.hand.length
    ok(handleAction(s, "p1", { type: "attack", instanceId: kaixa.instanceId }), "CB06-009-e2 アタック")
    assert(s.players.p1.hand.length === handBefore + 1, "CB06-009-e2: 指定アタックして1ドロー")
}

console.log("=== 4. CB06-011 仮面ライダーデルタ（FCB06-4 colorless＋Q13292/Q13294＋e2） ===")
{
    const s = freshGame("delta", "attack", "p1")
    const sp = createInstance(D_KAMEN_C4, s.turn, 2)
    s.players.p1.field.spirits.push(sp)
    const host = createInstance(D_OPP_ARMOR_RP, s.turn, 1)
    const brv = createInstance(D_OPP_BRAVE, s.turn, 1)
    s.players.p2.field.spirits.push(host)
    attachBrave(s, "p2", host, brv)
    s.players.p1.hand = [DELTA]

    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-011-e1", paySources: [] }), "CB06-011-e1 実行")
    assert(s.players.p2.field.combinedBraves.length === 0, "FCB06-4: 無色として扱うため赤紫装甲持ち合体スピリットのブレイヴも破壊できる")

    const delta = s.players.p1.field.spirits.find((x) => x.cardId === DELTA)!
    const colorsOnField = instColors(delta)
    assert(colorsOnField.includes("red") && colorsOnField.includes("purple"), `Q13292/Q13294: 場に出た後は赤/紫に戻る (${colorsOnField.join(",")})`)

    // e2: Lv2アタック時、赤紫装甲持ちは破壊できず、装甲なしBP6000以下は破壊できる
    finishBattle(s)
    delta.cores = 2 // Lv2
    delta.isRested = false
    const oppWeak = createInstance(D_OPP_1SYM, s.turn, 1)
    s.players.p2.field.spirits = [host] // 赤紫装甲のみ
    ok(handleAction(s, "p1", { type: "attack", instanceId: delta.instanceId }), "CB06-011-e2 装甲持ちへアタック")
    assert(s.players.p2.field.spirits.length === 1, "CB06-011-e2: 場では赤/紫なので赤紫装甲持ちは破壊されない")

    // 装甲なし相手を破壊
    const s2 = freshGame("delta-e2", "attack", "p1")
    const delta2 = createInstance(DELTA, s2.turn, 2)
    s2.players.p1.field.spirits.push(delta2)
    s2.players.p2.field.spirits.push(oppWeak)
    ok(handleAction(s2, "p1", { type: "attack", instanceId: delta2.instanceId }), "CB06-011-e2 通常相手へアタック")
    assert(s2.players.p2.field.spirits.length === 0, "CB06-011-e2: BP6000以下の相手スピリット1体を破壊")
}

console.log("=== 5. CB06-014 仮面ライダービルド ラビットタンクフォーム［3］（e1＋FCB06-5 symbolFix on:[change]） ===")
{
    // e1: 2枚オープン→ビルド1枚＋クローズ1枚は両方手札へ、ビルド2枚なら1枚だけ手札＋1枚トラッシュ
    const s = freshGame("build3-e1a", "main", "p1")
    s.players.p1.hand = [BUILD3]
    s.players.p1.deck.unshift(D_BUILD_SP, D_CROSSZ_SP)
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "CB06-014 召喚(a)")
    assert(s.players.p1.hand.includes(D_BUILD_SP) && s.players.p1.hand.includes(D_CROSSZ_SP), "CB06-014-e1: ビルドとクローズ1枚ずつ両方手札へ")

    const s2 = freshGame("build3-e1b", "main", "p1")
    s2.players.p1.hand = [BUILD3]
    s2.players.p1.deck.unshift(D_BUILD_SP, D_BUILD_SP)
    ok(handleAction(s2, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "CB06-014 召喚(b)")
    assert(s2.players.p1.hand.filter((id) => id === D_BUILD_SP).length === 1, "CB06-014-e1: ビルド2枚なら1枚だけ手札へ")
    assert(s2.players.p1.trashCards.includes(D_BUILD_SP), "CB06-014-e1: 残った1枚は破棄される")
}
{
    // e2: Lv2自アタックステップ中、【チェンジ】使用時のみ赤2青2シンボルになる（召喚時は元の青1のまま）
    const s = freshGame("build3-e2", "attack", "p1")
    const build = createInstance(BUILD3, s.turn, 3) // Lv2
    s.players.p1.field.spirits.push(build)
    refreshLevelAsOverrides(s)

    const rbCard = getCard(D_RED_BLUE_CHANGE) // 6[赤][赤][青][青]
    const chgCost = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "blue", "blue"], rbCard, "hand", "change")
    assert(chgCost === 2, `FCB06-5 (CB06-014-e2): Lv2自アタックステップのチェンジ軽減で赤2青2扱い → コスト2 (got ${chgCost})`)

    // 通常召喚では on:["change"] が効かず、印刷の青1のみ（D_NON_KAMEN_SPIRIT: cost 4, reduction red×2 → 4のまま）
    const sumCost = effectiveCost(s, "p1", getCard(D_NON_KAMEN_SPIRIT))
    assert(sumCost === 4, `FCB06-5 (CB06-014-e2): 召喚の軽減では赤2にならずコスト4のまま (got ${sumCost})`)

    // Lv1では効かない（青1のみでコスト5）
    build.cores = 1
    refreshLevelAsOverrides(s)
    const chgLv1 = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "blue", "blue"], rbCard, "hand", "change")
    assert(chgLv1 === 5, `FCB06-5 (CB06-014-e2): Lv1では元の青1のみ → コスト5 (got ${chgLv1})`)

    // メインステップでも効かない
    build.cores = 3
    s.phase = "main"
    refreshLevelAsOverrides(s)
    const chgMain = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "blue", "blue"], rbCard, "hand", "change")
    assert(chgMain === 5, `FCB06-5 (CB06-014-e2): メインステップでは元の青1のみ → コスト5 (got ${chgMain})`)
}

console.log("=== 6. CB06-035 仮面ライダーライジングイクサ（FCB06-2 afterSwap＋e2） ===")
{
    // イクサと入れ替え → 相手スピリットすべてのコアを1個にする
    const s = freshGame("rixa-hit", "attack", "p1")
    const ixa = createInstance(IXA_BURST, s.turn, 1)
    s.players.p1.field.spirits.push(ixa)
    const opp1 = createInstance(D_OPP_1SYM, s.turn, 4)
    const opp2 = createInstance(D_OPP_2SYM, s.turn, 3)
    s.players.p2.field.spirits.push(opp1, opp2)
    s.players.p1.hand = [R_IXA]
    openP1Flash(s, ixa.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-035-e1", paySources: [] }), "CB06-035-e1 (イクサ)")
    assert(opp1.cores === 1 && opp2.cores === 1, `FCB06-2 (CB06-035-e1): イクサと入れ替えで相手全スピリットコア1個 (got ${opp1.cores}, ${opp2.cores})`)
}
{
    // 非イクサと入れ替え → 1体だけ1個、もう1体はそのまま
    const s = freshGame("rixa-miss", "attack", "p1")
    const sp = createInstance(D_KAMEN_C4, s.turn, 1)
    s.players.p1.field.spirits.push(sp)
    const opp1 = createInstance(D_OPP_1SYM, s.turn, 4)
    const opp2 = createInstance(D_OPP_2SYM, s.turn, 3)
    s.players.p2.field.spirits.push(opp1, opp2)
    s.players.p1.hand = [R_IXA]
    openP1Flash(s, sp.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-035-e1", paySources: [] }), "CB06-035-e1 (非イクサ)")
    assert(opp1.cores === 1 && opp2.cores === 3, `FCB06-2 (CB06-035-e1): 非イクサ入れ替えでは afterSwap 発火せず (got ${opp1.cores}, ${opp2.cores})`)

    // e2: Lv2-3 アタック時コア1個除去
    finishBattle(s)
    const rixa = s.players.p1.field.spirits.find((x) => x.cardId === R_IXA)!
    rixa.cores = 2 // Lv2
    rixa.isRested = false
    ok(handleAction(s, "p1", { type: "attack", instanceId: rixa.instanceId }), "CB06-035-e2 アタック")
    assert(opp1.cores + opp2.cores === 3, "CB06-035-e2: Lv2アタック時で相手スピリットからコア1個をリザーブへ")
}

console.log("=== 7. CB06-075 パンドラボックス（FCB06-5 symbolWhenSummoning on:[summon,change]＋e2） ===")
{
    const s = freshGame("pandora-e1", "attack", "p1")
    s.players.p1.field.nexuses.push(createInstance(PANDORA, s.turn, 0)) // 白シンボル1つ
    s.players.p1.hand = [KAIXA]
    refreshLevelAsOverrides(s)

    // 仮面の召喚：カイザ(6, 赤3紫1) が1軽減されて5
    assert(effectiveCost(s, "p1", getCard(KAIXA)) === 5, "FCB06-5 (CB06-075-e1): 仮面スピリット召喚で赤/紫扱い→5")
    // 仮面のチェンジ：カイザ(6, 赤3紫1) が1軽減されて5
    assert(handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "red", "purple"], getCard(KAIXA), "hand", "change") === 5, "FCB06-5 (CB06-075-e1): 仮面チェンジで赤/紫扱い→5")
    const opt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "handAbility" && o.effectId === "CB06-009-e1")
    assert(opt?.cost === 5, `FCB06-5 (CB06-075-e1): UIコストも5 (got ${opt?.cost})`)

    // 非仮面の召喚・チェンジでは白のまま（赤軽減には使えない）
    assert(effectiveCost(s, "p1", getCard(D_NON_KAMEN_SPIRIT)) === 4, "FCB06-5 (CB06-075-e1): 非仮面召喚では効かない")
    assert(handAbilityEffectiveCost(s, "p1", 5, ["red", "red"], getCard(D_NON_KAMEN_CHANGE), "hand", "change") === 5, "FCB06-5 (CB06-075-e1): 非仮面チェンジでは効かない")
}
{
    // e2: 相手ターンに相手によって破壊 → 3ドロー＋ターン終了
    const s = freshGame("pandora-e2", "main", "p2")
    s.players.p1.field.nexuses.push(createInstance(PANDORA, s.turn, 1)) // Lv2
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.length === handBefore + 3, `CB06-075-e2: 相手による破壊で3ドロー (got ${s.players.p1.hand.length - handBefore})`)
    assert(s.endTurnPending === true, "CB06-075-e2: 相手ターンならターン終了フラグが立つ")
}

console.log("=== 8. CB06-X05 仮面ライダージオウ（e1軽減＋FCB06-21 onChangeSwapOut＋e3＋e4先攻フラッシュ） ===")
{
    // e1: ジオウ(6, 赤4) は青シンボルでも軽減できる
    const s = freshGame("zio-e1", "main", "p1")
    s.players.p1.field.spirits.push(createInstance(D_NON_KAMEN_SPIRIT, s.turn, 1), createInstance(D_NON_KAMEN_SPIRIT, s.turn, 1)) // 青2
    assert(effectiveCost(s, "p1", getCard(ZIO)) === 4, "CB06-X05-e1: 青シンボル2つでジオウの赤軽減を満たしコスト4")
}
{
    // e2: 対話モードで「発動する」→ トラッシュのソウルコア以外の全コアがジオウに載ってから入れ替え先に引き継がれる
    const s = freshGame("zio-e2-accept", "attack", "p1")
    enableSoulCore(s)
    s.interactiveTargets = true
    const zio = createInstance(ZIO, s.turn, 2)
    s.players.p1.field.spirits.push(zio)
    s.players.p1.trashCores = 4
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [R_IXA] // チェンジコスト4[紫][紫]、仮面コスト6以下と入れ替え

    openP1Flash(s, zio.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-035-e1", paySources: [] }), "FCB06-21 チェンジ開始")
    assert(s.pendingChoice?.kind === "target", "FCB06-21: 入れ替え対象選択待ち")

    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: zio.instanceId }), "FCB06-21 ジオウ選択")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, "FCB06-21: ジオウの onChangeSwapOut 確認待ちが出る")

    ok(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }), "FCB06-21 発動承認")
    assert(s.pendingChoice === null, "FCB06-21: 選択待ち解消")
    const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === R_IXA)
    assert(swapped !== undefined, "FCB06-21: 入れ替え完了")
    assert(swapped!.cores === 2 + 3 + 4, `FCB06-21: 支払った4コア＋元のトラッシュ非ソウル3コア＋元2コア＝9コア引き継ぎ (got ${swapped!.cores})`)
    assert(s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", `FCB06-21: ソウルコア1個だけトラッシュに残る (trashCores=${s.players.p1.trashCores})`)
}
{
    // e2: 対話モードで「発動しない」（スキップ）→ コア回収せず入れ替えだけ完了
    const s = freshGame("zio-e2-decline", "attack", "p1")
    enableSoulCore(s)
    s.interactiveTargets = true
    const zio = createInstance(ZIO, s.turn, 2)
    s.players.p1.field.spirits.push(zio)
    s.players.p1.trashCores = 3
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [R_IXA]

    openP1Flash(s, zio.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-035-e1", paySources: [] }), "FCB06-21 チェンジ開始(見送り)")
    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: zio.instanceId }), "FCB06-21 ジオウ選択(見送り)")
    assert(s.pendingChoice?.confirm === true, "FCB06-21: 確認待ち")
    ok(handleAction(s, "p1", { type: "resolveChoice" }), "FCB06-21 発動見送り")
    assert(s.pendingChoice === null, "FCB06-21: 見送り後選択待ち解消")
    const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === R_IXA)
    assert(swapped !== undefined && swapped.cores === 2, `FCB06-21: 見送り時はコア増えず2個のまま入れ替え (got ${swapped?.cores})`)
}
{
    // e3 (onAttack draw 1) & e4 (Lv2-3 仮面アタック中のみ自分からフラッシュタイミング)
    const s = freshGame("zio-e3-e4", "attack", "p1")
    const zio = createInstance(ZIO, s.turn, 2) // Lv2
    const nk = createInstance(D_NON_KAMEN_SPIRIT, s.turn, 1)
    s.players.p1.field.spirits.push(zio, nk)
    const handBefore = s.players.p1.hand.length
    ok(handleAction(s, "p1", { type: "attack", instanceId: zio.instanceId }), "CB06-X05-e3 アタック")
    assert(s.players.p1.hand.length === handBefore + 1, "CB06-X05-e3: ジオウのアタック時で1ドロー")
    assert(flashFirstPlayer(s) === "p1", "CB06-X05-e4: 仮面アタック中は自分からフラッシュタイミング")

    // Lv1では効かない
    zio.cores = 1
    assert(flashFirstPlayer(s) === "p2", "CB06-X05-e4: Lv1では相手からフラッシュタイミング")

    // 非仮面アタック中も効かない
    zio.cores = 2
    s.battle = { attackerInstanceId: nk.instanceId, blockerInstanceId: null, declared: false } as never
    assert(flashFirstPlayer(s) === "p2", "CB06-X05-e4: 非仮面アタック中は相手からフラッシュタイミング")
}

summary()
