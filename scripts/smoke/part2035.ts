// smoke パート2035（SD43・SD44 残り12枚：創界神まわり。docs/design/SD4344_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { requestActivationConfirm } from "../../server/src/logic/targeting"
import { effectiveCost } from "../../shared/cost"
import { instanceSymbolMarks } from "../../shared/rules"
import { activatableAbilities } from "../../shared/rules/activation"
import { canCombineBraveCount } from "../../shared/summon"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色・BP6000以下破壊【神技：2】）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色）
const GW_MULTI = "BS44-XX02" // 創界神ロロ（6色）
const NEXUS_NORMAL = "BS44-075" // オシリスの地底神殿（通常ネクサス）
const BRAVE_KENJIN_1 = "SD44-RV003" // 輝きの聖剣シャイニング・ソード（剣刃・コスト5）
const BRAVE_KENJIN_2 = "SD44-RV004" // 白夜の宝剣ミッドナイト・サン（剣刃・コスト5）
const BRAVE_OTHER = "SD43-006" // 王蛇ペンド・ヴァイパー（妖蛇・コスト4・非剣刃）
const BRAVE_IMAJIN = "BS35-067" // 武龍魔神（異魔神ブレイヴ）
const NO_FREE_SUMMON = "SD44-002" // 太陽の守護者オーレオール・ドラゴン（無償召喚禁止）
const ULT_TARGET = "BS24-058" // アルティメット・ドラグサウルス（Lv3 BP6000 / Lv4 BP10000）

// 対象12枚
const DAN = "SD43-CP01" // 馬神 弾
const BARONE = "SD43-CP02" // 月光のバローネ
const BUREIDORA = "SD43-RV001" // ブレイドラ
const APOLLO_X = "SD43-X01" // 太陽龍ジーク・アポロドラゴンX
const STRIKE_X = "SD43-X02" // 月光龍ストライク・ジークヴルムX
const BOLIDE = "SD44-001" // ボーライド・ドラゴン
const GRANDCROSS = "SD44-003" // 光の剣聖グランドクロス・ドラゴン
const COCADRILLE = "SD44-005" // ダークネス・コカドリーユ
const TSURUGI = "SD44-CP01" // ツルギ・タテワキ
const MINOTAUR = "SD44-RV002" // 機甲剣聖ミノタウロス
const OVERRAY_X = "SD44-X01" // 龍輝神シャイニング・ドラゴン・オーバーレイX
const GRIFFON_X = "SD44-X02" // 黒皇機獣ダークネス・グリフォンX

// 境界値・条件検証用のテストダミーカード
const D_SP_2_SEIRYU = "ZTEST2035-SP2-SEIRYU"
const D_SP_3_BUSO = "ZTEST2035-SP3-BUSO"
const D_SP_2_BUSO = "ZTEST2035-SP2-BUSO"
const D_SP_BP4000 = "ZTEST2035-BP4000"
const D_SP_BP5000 = "ZTEST2035-BP5000"
const D_SP_BP11000 = "ZTEST2035-BP11000"
const D_SP_BP15000 = "ZTEST2035-BP15000"
const D_SP_BP16000 = "ZTEST2035-BP16000"
const D_ULT_BP15000 = "ZTEST2035-ULT15000"
const D_MAGIC_BP5000 = "ZTEST2035-MAG5000"
const D_NEXUS_BP5000 = "ZTEST2035-NEX5000"
const D_SP_SELFBP_DESTROY = "ZTEST2035-SELFBP"

function registerDummySpirit(cardId: string, name: string, color: CardData["colors"][number], cost: number, bp: number, family: string[], effects: CardData["effects"] = []): void {
    CARD_DB.set(cardId, {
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
    })
}

registerDummySpirit(D_SP_2_SEIRYU, "テスト星竜2", "red", 2, 2000, ["星竜"])
registerDummySpirit(D_SP_3_BUSO, "テスト武装3", "white", 3, 3000, ["武装"])
registerDummySpirit(D_SP_2_BUSO, "テスト武装2", "white", 2, 2000, ["武装"])
registerDummySpirit(D_SP_BP4000, "テストBP4000", "red", 3, 4000, ["地竜"])
registerDummySpirit(D_SP_BP5000, "テストBP5000", "red", 4, 5000, ["地竜"])
registerDummySpirit(D_SP_BP11000, "テストBP11000", "red", 6, 11000, ["地竜"])
registerDummySpirit(D_SP_BP15000, "テストBP15000", "red", 7, 15000, ["地竜"])
registerDummySpirit(D_SP_BP16000, "テストBP16000", "red", 8, 16000, ["地竜"])
registerDummySpirit(D_SP_SELFBP_DESTROY, "テスト自BP以下破壊", "red", 4, 5000, ["地竜"], [
    {
        id: `${D_SP_SELFBP_DESTROY}-e1`,
        kind: "triggered",
        trigger: "onAttack",
        levels: [1],
        optional: false,
        action: { type: "destroy", count: 1, filter: { maxBp: "selfBp", kinds: ["spirit"] } },
    },
])

CARD_DB.set(D_ULT_BP15000, {
    cardId: D_ULT_BP15000,
    name: "テストU15000",
    type: "ultimate",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 15000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

CARD_DB.set(D_MAGIC_BP5000, {
    cardId: D_MAGIC_BP5000,
    name: "テスト破壊マジック",
    type: "magic",
    colors: ["red"],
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
            id: `${D_MAGIC_BP5000}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroy", count: 1, filter: { maxBp: 5000, kinds: ["spirit"] } },
        },
    ],
})

CARD_DB.set(D_NEXUS_BP5000, {
    cardId: D_NEXUS_BP5000,
    name: "テスト破壊通常ネクサス",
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
    effects: [
        {
            id: `${D_NEXUS_BP5000}-e1`,
            kind: "activated",
            timing: "flash",
            levels: [1],
            action: { type: "destroy", count: 1, filter: { maxBp: 5000, kinds: ["spirit"] } },
        },
    ],
})

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err}`)
}

function mkGame(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const state = createGame("t2035", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.turn = 2
    state.turnPlayer = turnPlayer
    state.phase = phase
    state.players.p1.deck = Array(20).fill(VANILLA)
    state.players.p2.deck = Array(20).fill(VANILLA)
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.reserve = 20
    state.players.p2.reserve = 20
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.interactiveTargets = false
    return state
}

function addGw(state: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.grandwalkers.push(inst)
    return inst
}

function addSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    state.players[pid].field.spirits.push(inst)
    return inst
}

function addUltimate(state: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    state.players[pid].field.ultimates.push(inst)
    return inst
}

function passFlash(state: GameState): void {
    for (let i = 0; i < 6 && state.isFlashTiming; i++) {
        ok(handleAction(state, state.priorityPlayer, { type: "pass" }), "フラッシュパス")
    }
}

// =========================================================================
// 1. SD43-CP01 馬神 弾（《神託》・【神技：2】・【神域】）
// =========================================================================
{
    // 配置時《神託》3枚トラッシュ＋同名2枚目不可＋召喚時《神託》（コスト3以上星竜＆コスト不問ブレイヴは増え、コスト2星竜は増えない）
    const state = mkGame("main", "p1")
    state.players.p1.hand = [DAN, DAN, BOLIDE, BRAVE_OTHER, D_SP_2_SEIRYU]
    // デッキ先頭（index 0〜2）が上から3枚
    state.players.p1.deck = [BRAVE_OTHER, D_SP_2_SEIRYU, VANILLA, VANILLA, VANILLA]
    ok(handleAction(state, "p1", { type: "setNexus", handIndex: 0 }), "馬神弾1枚目配置")
    const dan1 = state.players.p1.field.grandwalkers.find((g) => g.cardId === DAN)!
    assert(dan1 !== undefined && dan1.cores === 1, `SD43-CP01 配置時神託でブレイヴ1枚分コア1 (got ${dan1?.cores})`)
    assert(state.players.p1.trashCards.length === 3, `SD43-CP01 配置時神託で3枚トラッシュ (got ${state.players.p1.trashCards.length})`)

    // 同名2枚目配置時はデッキトラッシュ不可
    const deckBefore2 = state.players.p1.deck.length
    ok(handleAction(state, "p1", { type: "setNexus", handIndex: 0 }), "馬神弾2枚目配置")
    assert(state.players.p1.deck.length === deckBefore2, "SD43-CP01 同名2枚目配置時は神託トラッシュ不可")

    // コスト3星竜（BOLIDE）召喚でコア+1
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "コスト3星竜召喚")
    assert(dan1.cores === 2, `SD43-CP01 コスト3星竜召喚でコア2 (got ${dan1.cores})`)

    // ブレイヴ召喚でコア+1（Q24221）
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "ブレイヴ召喚")
    assert(dan1.cores === 3, `SD43-CP01 ブレイヴ召喚でコア3 (got ${dan1.cores})`)

    // コスト2星竜召喚では増えない（Q24220）
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "コスト2星竜召喚")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === D_SP_2_SEIRYU), "コスト2星竜の召喚自体は成立")
    assert(dan1.cores === 3, `SD43-CP01 コスト2星竜召喚ではコア増えず (got ${dan1.cores})`)
}
{
    // 【神技：2】メインステップで使用可（Q24222）：BP4000以下破壊 / 相手ネクサス破壊、コア1個以下で不可
    const state = mkGame("main", "p1")
    const dan = addGw(state, "p1", DAN, 4)
    const oppSp = addSpirit(state, "p2", D_SP_BP4000, 1)
    const oppNex = createInstance(NEXUS_NORMAL, 1, 0)
    state.players.p2.field.nexuses.push(oppNex)

    // モード1（BP4000以下破壊）
    state.interactiveTargets = true
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "SD43-CP01-e1" }), "SD43-CP01-e1 起動")
    assert(state.pendingChoice?.kind === "option", "SD43-CP01-e1 2モード選択提示")
    ok(handleAction(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![0]! }), "モード1選択")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppSp.instanceId), "SD43-CP01-e1 BP4000以下を破壊")
    assert(dan.cores === 2, `SD43-CP01-e1 コア2消費で残り2 (got ${dan.cores})`)

    // モード2（相手ネクサス破壊：スピリット0体なのでviableOnlyでネクサス破壊へ直行）
    state.interactiveTargets = false
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "SD43-CP01-e1" }), "SD43-CP01-e1 ネクサス破壊")
    assert(state.players.p2.field.nexuses.length === 0, "SD43-CP01-e1 相手ネクサス1つを破壊")
    assert(dan.cores === 0, `SD43-CP01-e1 コア残り0 (got ${dan.cores})`)

    // コア不足（1個）では起動不可
    dan.cores = 1
    addSpirit(state, "p2", D_SP_BP4000, 1)
    assert(activatableAbilities(state, "p1", dan).every((a) => a.effectId !== "SD43-CP01-e1"), "SD43-CP01-e1 コア1個では起動不可")
}
{
    // 【神域】Lv2 合体スピリットのバトル終了時に相手ライフ1リザーブ（Q24223：破壊された合体スピリットやLv1・非合体では不発）
    const state = mkGame("attack", "p1")
    const dan = addGw(state, "p1", DAN, 4) // Lv2
    const host = addSpirit(state, "p1", OVERRAY_X, 1)
    const brv = createInstance(BRAVE_KENJIN_1, 1, 0)
    attachBrave(state, "p1", host, brv)
    const oppBlocker = addSpirit(state, "p2", D_SP_BP4000, 1)

    const resBefore = state.players.p2.reserve
    ok(handleAction(state, "p1", { type: "attack", instanceId: host.instanceId }), "合体アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: oppBlocker.instanceId }), "ブロック")
    passFlash(state)
    assert(state.battle === null, "SD43-CP01-e2 バトル完了")
    assert(state.players.p2.life === 4 && state.players.p2.reserve >= resBefore + 1, `SD43-CP01-e2 合体スピリットバトル終了で相手ライフ4・リザーブ増 (life=${state.players.p2.life}, reserve=${state.players.p2.reserve})`)

    // 不動：バトル中に合体スピリットが破壊されると発揮しない（Q24223）
    const host2 = addSpirit(state, "p1", GRANDCROSS, 1)
    const brv2 = createInstance(BRAVE_OTHER, 1, 0)
    attachBrave(state, "p1", host2, brv2)
    const hugeOpp = addSpirit(state, "p2", D_SP_BP16000, 2)
    const lifeBefore = state.players.p2.life
    ok(handleAction(state, "p1", { type: "attack", instanceId: host2.instanceId }), "Q24223 アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: hugeOpp.instanceId }), "Q24223 ブロック")
    passFlash(state)
    assert(state.battle === null, "Q24223 バトル完了")
    assert(!state.players.p1.field.spirits.some((s) => s.instanceId === host2.instanceId), "Q24223 合体スピリットはバトルで破壊された")
    assert(state.players.p2.life === lifeBefore, `Q24223 合体スピリットがバトル中に破壊されたら神域不発 (life=${state.players.p2.life})`)

    // 不動：Lv1（コア3）では不発
    dan.cores = 3
    host.isRested = false
    const oppBlocker2 = addSpirit(state, "p2", VANILLA, 1)
    ok(handleAction(state, "p1", { type: "attack", instanceId: host.instanceId }), "Lv1時アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: oppBlocker2.instanceId }), "Lv1時ブロック")
    passFlash(state)
    assert(state.battle === null, "Lv1時バトル完了")
    assert(state.players.p2.life === lifeBefore, "SD43-CP01-e2 Lv1では不発")
}

// =========================================================================
// 2. SD43-CP02 月光のバローネ（《神託》・【神技：2】・【神域】）
// =========================================================================
{
    // 《神託》：コスト3武装で増加、コスト2武装で増えない（Q24224）
    const state = mkGame("main", "p1")
    const barone = addGw(state, "p1", BARONE, 0)
    state.players.p1.hand = [D_SP_3_BUSO, D_SP_2_BUSO]
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "コスト3武装召喚")
    assert(barone.cores === 1, `SD43-CP02 コスト3武装召喚でコア1 (got ${barone.cores})`)
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "コスト2武装召喚")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === D_SP_2_BUSO), "コスト2武装召喚自体は成立")
    assert(barone.cores === 1, `SD43-CP02 コスト2武装召喚ではコア増えず (got ${barone.cores})`)
}
{
    // 【神技：2】アタックステップ中のみ・2つあれば各1回ずつ使用可（Q24226）・同一個体2回目不可・メイン不可
    const state = mkGame("main", "p1")
    const b1 = addGw(state, "p1", BARONE, 4)
    const b2 = addGw(state, "p1", BARONE, 4)
    const buso = addSpirit(state, "p1", D_SP_3_BUSO, 1, true)
    assert(activatableAbilities(state, "p1", b1).every((a) => a.effectId !== "SD43-CP02-e1"), "SD43-CP02-e1 メインステップでは起動不可")

    state.phase = "attack"
    ok(handleAction(state, "p1", { type: "attack", instanceId: addSpirit(state, "p1", VANILLA, 1).instanceId }), "アタック")
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "SD43-CP02-e1" }), "1枚目バローネ神技")
    assert(!buso.isRested && b1.cores === 2, "SD43-CP02-e1 1枚目神技で武装スピリット回復")

    buso.isRested = true
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス2")
    assert(activatableAbilities(state, "p1", b1).every((a) => a.effectId !== "SD43-CP02-e1"), "SD43-CP02-e1 同一個体2回目は不可")
    assert(activatableAbilities(state, "p1", b2).some((a) => a.effectId === "SD43-CP02-e1"), "Q24226 2枚目のバローネは同ターンに別途起動可")
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: b2.instanceId, effectId: "SD43-CP02-e1" }), "2枚目バローネ神技")
    assert(!buso.isRested && b2.cores === 2, "Q24226 2枚目神技で再度回復")
}
{
    // 【神域】Lv2 自分の武装スピリットがブロックされたら回復／対象外系統・Lv1では不発
    const state = mkGame("attack", "p1")
    const barone = addGw(state, "p1", BARONE, 3) // Lv2
    const buso = addSpirit(state, "p1", D_SP_3_BUSO, 1)
    const other = addSpirit(state, "p1", VANILLA, 1)
    const opp1 = addSpirit(state, "p2", VANILLA, 1)
    const opp2 = addSpirit(state, "p2", VANILLA, 1)

    ok(handleAction(state, "p1", { type: "attack", instanceId: buso.instanceId }), "武装アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: opp1.instanceId }), "ブロック")
    passFlash(state)
    assert(state.battle === null, "SD43-CP02-e2 バトル完了")
    assert(!buso.isRested, "SD43-CP02-e2 武装スピリットがブロックされて回復")

    // 不動：対象外系統（地竜）は回復しない
    ok(handleAction(state, "p1", { type: "attack", instanceId: other.instanceId }), "対象外アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: opp2.instanceId }), "対象外ブロック")
    passFlash(state)
    assert(state.battle === null, "対象外系統バトル完了")
    assert(other.isRested || !state.players.p1.field.spirits.some((s) => s.instanceId === other.instanceId), "SD43-CP02-e2 対象外系統は回復しない")

    // 不動：Lv1（コア2）では武装でも回復しない
    barone.cores = 2
    const opp3 = addSpirit(state, "p2", VANILLA, 1)
    ok(handleAction(state, "p1", { type: "attack", instanceId: buso.instanceId }), "Lv1武装アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: opp3.instanceId }), "Lv1武装ブロック")
    passFlash(state)
    assert(state.battle === null, "Lv1時バトル完了")
    assert(buso.isRested, "SD43-CP02-e2 Lv1では回復しない")
}

// =========================================================================
// 3. SD43-RV001 ブレイドラ（創界神配置時1ドロー・重複不可）
// =========================================================================
{
    const state = mkGame("main", "p1")
    addSpirit(state, "p1", BUREIDORA, 1)
    addSpirit(state, "p1", BUREIDORA, 1) // 重複不可確認のため2体並べる
    state.players.p1.hand = [NEXUS_NORMAL, GW_RED]

    // 通常ネクサス配置ではドローしない
    ok(handleAction(state, "p1", { type: "setNexus", handIndex: 0 }), "通常ネクサス配置")
    assert(state.players.p1.field.nexuses.length === 1, "通常ネクサス配置自体は成立")
    assert(state.players.p1.hand.length === 1, "SD43-RV001 通常ネクサス配置ではドローしない")

    // 創界神配置で重複不可により1枚だけドロー
    ok(handleAction(state, "p1", { type: "setNexus", handIndex: 0 }), "創界神配置")
    assert(state.players.p1.field.grandwalkers.length === 1, "創界神配置成立")
    assert(state.players.p1.hand.length === 1, `SD43-RV001 創界神配置で重複不可1枚ドロー (got ${state.players.p1.hand.length})`)
}

// =========================================================================
// 4. SD43-X01 太陽龍ジーク・アポロドラゴンX
// =========================================================================
{
    // Lv1：回復状態の相手アルティメット指定アタック→ブロックで破壊（e1, e2）＋疲労状態不可
    const state = mkGame("attack", "p1")
    const apollo = addSpirit(state, "p1", APOLLO_X, 1) // Lv1
    const oppUlt = addUltimate(state, "p2", ULT_TARGET, 3) // Lv4 BP10000（回復）
    const oppRested = addSpirit(state, "p2", VANILLA, 1, true) // 疲労

    // 疲労スピリットは指定不可
    assert(handleAction(state, "p1", { type: "attack", instanceId: apollo.instanceId, targetSpiritInstanceId: oppRested.instanceId }) !== null, "SD43-X01-e1 疲労スピリットは指定アタック不可")
    assert(state.battle === null, "SD43-X01-e1 疲労指定でバトル開始せず")

    // 回復アルティメットを指定アタック→ブロック時に e2 で破壊！
    ok(handleAction(state, "p1", { type: "attack", instanceId: apollo.instanceId, targetSpiritInstanceId: oppUlt.instanceId }), "アルティメット指定アタック")
    assert(state.battle?.directed === true, "SD43-X01-e1 回復アルティメットを指定アタック")
    passFlash(state)
    if (state.battle) passFlash(state)
    assert(state.battle === null, "SD43-X01-e2 バトル完了")
    assert(!state.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "SD43-X01-e2 指定アタック先のアルティメットをブロック時破壊")
    assert(state.players.p2.life === 5, "SD43-X01-e3 Lv1ではライフ減少なし")

    // 不動：通常アタックでブロックされても e2 は不発
    apollo.isRested = false
    const oppBig = addSpirit(state, "p2", D_SP_BP11000, 1)
    ok(handleAction(state, "p1", { type: "attack", instanceId: apollo.instanceId }), "通常アタック")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: oppBig.instanceId }), "通常ブロック")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppBig.instanceId), "SD43-X01-e2 通常アタックのブロックでは破壊しない")
    passFlash(state)
    assert(state.battle === null, "通常アタックバトル完了")
}
{
    // Lv2（e3）：BP9000以下スピリット/アルティメット破壊＋赤創界神ありで相手ライフ1リザーブ（白創界神のみではライフ減らない）
    const state = mkGame("attack", "p1")
    const apollo = addSpirit(state, "p1", APOLLO_X, 3) // Lv2
    addGw(state, "p1", GW_WHITE, 0)
    const oppUlt6000 = addUltimate(state, "p2", ULT_TARGET, 1) // Lv3 BP6000

    ok(handleAction(state, "p1", { type: "attack", instanceId: apollo.instanceId }), "Lv2アタック(白創界神)")
    assert(!state.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt6000.instanceId), "SD43-X01-e3 Lv2アタック時BP9000以下アルティメット破壊")
    assert(state.players.p2.life === 5, "SD43-X01-e3 白創界神のみでは相手ライフ減らず")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    assert(state.battle === null, "白創界神時バトル完了")

    // 赤創界神を追加して再アタック
    addGw(state, "p1", GW_RED, 0)
    apollo.isRested = false
    const lifeBefore = state.players.p2.life
    ok(handleAction(state, "p1", { type: "attack", instanceId: apollo.instanceId }), "Lv2アタック(赤創界神)")
    assert(state.players.p2.life === lifeBefore - 1, "SD43-X01-e3 赤創界神ありで相手ライフ1リザーブ")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け2")
    assert(state.battle === null, "赤創界神時バトル完了")
}

// =========================================================================
// 5. SD43-X02 月光龍ストライク・ジークヴルムX（e1〜e6）
// =========================================================================
{
    // e1：相手スピリット疲労で回復（アタックステップのみ、メインステップ不可）
    const state = mkGame("main", "p1")
    const strike = addSpirit(state, "p1", STRIKE_X, 2, true) // Lv2 疲労
    const oppSp = addSpirit(state, "p2", VANILLA, 1, false)
    resolveAction(state, "p1", null, { type: "exhaust", count: 1 })
    assert(oppSp.isRested, "メインステップで相手スピリット疲労自体は成立")
    assert(strike.isRested, "SD43-X02-e1 メインステップでは回復しない")

    oppSp.isRested = false
    state.phase = "attack"
    resolveAction(state, "p1", null, { type: "exhaust", count: 1 })
    assert(!strike.isRested, "SD43-X02-e1 アタックステップに相手スピリット疲労で回復")
}
{
    // e2, e4, e6：Lv2アタック時 BP+5000（8000→13000）・自BP以下デッキ下戻し・相手スピリット耐性・白創界神ありでアンブロッカブル
    const state = mkGame("attack", "p1")
    const strike = addSpirit(state, "p1", STRIKE_X, 2) // Lv2 BP8000
    const opp16000 = addSpirit(state, "p2", D_SP_BP16000, 1) // BP16000（戻せない）
    const opp5000 = addSpirit(state, "p2", D_SP_BP5000, 1) // BP5000（デッキ下）
    addGw(state, "p1", GW_WHITE, 0)

    ok(handleAction(state, "p1", { type: "attack", instanceId: strike.instanceId }), "ストライクXアタック")
    assert(effectiveBp(state, "p1", strike) === 13000, `SD43-X02-e4 Lv2アタック時BP+5000=13000 (got ${effectiveBp(state, "p1", strike)})`)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp5000.instanceId), "SD43-X02-e2 自BP以下の相手スピリットをデッキ下へ")
    // バトル中、相手のスピリット効果を受けない
    resolveAction(state, "p2", opp16000, { type: "destroy", count: 1, filter: { maxBp: 20000, kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === strike.instanceId), "SD43-X02-e2 バトル中は相手スピリット効果を受けない")

    // 白創界神ありでブロック不可（e6）
    passFlash(state)
    assert(handleAction(state, "p2", { type: "block", instanceId: opp16000.instanceId }) !== null, "SD43-X02-e6 白創界神ありでブロックされない")
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    assert(state.battle === null, "SD43-X02 アタックバトル完了")
    assert(effectiveBp(state, "p1", strike) === 8000, "SD43-X02-e4 バトル終了でBP+5000消滅")

    // e3, e5：Lv2ブロック時にも自BP以下デッキ下戻し＋BP+5000＋スピリット耐性
    state.turnPlayer = "p2"
    state.phase = "attack"
    strike.isRested = false
    const oppSmall = addSpirit(state, "p2", D_SP_BP5000, 1)
    ok(handleAction(state, "p2", { type: "attack", instanceId: opp16000.instanceId }), "相手アタック")
    passFlash(state)
    ok(handleAction(state, "p1", { type: "block", instanceId: strike.instanceId }), "ストライクXブロック")
    assert(effectiveBp(state, "p1", strike) === 13000, `SD43-X02-e5 Lv2ブロック時BP+5000=13000 (got ${effectiveBp(state, "p1", strike)})`)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppSmall.instanceId), "SD43-X02-e3 ブロック時自BP以下デッキ下戻し")
    passFlash(state)
    assert(state.battle === null, "SD43-X02 ブロックバトル完了")
}

// =========================================================================
// 6. SD44-001 ボーライド・ドラゴン（e1〜e3）
// =========================================================================
{
    const state = mkGame("main", "p1")
    const bolide = addSpirit(state, "p1", BOLIDE, 3) // Lv2
    refreshLevelAsOverrides(state)
    const symsMain = instanceSymbolMarks(bolide)
    assert(symsMain.filter((s) => s === "white").length === 2, `SD44-001-e1 自メインステップ白シンボル+2 (got ${symsMain.join(",")})`)

    // アタックステップでは白シンボルは増えず、アタック時1ドロー（e2）
    state.phase = "attack"
    refreshLevelAsOverrides(state)
    assert(instanceSymbolMarks(bolide).filter((s) => s === "white").length === 0, "SD44-001-e1 アタックステップでは白シンボル追加なし")
    const handBefore = state.players.p1.hand.length
    ok(handleAction(state, "p1", { type: "attack", instanceId: bolide.instanceId }), "ボーライドアタック")
    assert(state.players.p1.hand.length === handBefore + 1, "SD44-001-e2 アタック時1ドロー")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    assert(state.battle === null, "SD44-001 バトル完了")

    // Lv2相手破壊時に白1色創界神へコア+1（e3）／多色創界神には置けない
    const multiGw = addGw(state, "p1", GW_MULTI, 0)
    const whiteGw = addGw(state, "p1", GW_WHITE, 0)
    destroySpirit(state, "p1", bolide.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(whiteGw.cores === 1 && multiGw.cores === 0, `SD44-001-e3 白1色創界神のみ+1 (white=${whiteGw.cores}, multi=${multiGw.cores})`)

    // 不動：Lv1相手破壊時は不発
    const bolideLv1 = addSpirit(state, "p1", BOLIDE, 1)
    destroySpirit(state, "p1", bolideLv1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(whiteGw.cores === 1, "SD44-001-e3 Lv1相手破壊では不発")
}

// =========================================================================
// 7. SD44-003 光の剣聖グランドクロス・ドラゴン（e1〜e3）
// =========================================================================
{
    const state = mkGame("main", "p1")
    // e1：ライフ3以下でコスト4、ライフ4以上は6
    assert(effectiveCost(state, "p1", getCard(GRANDCROSS)) === 6, "SD44-003-e1 ライフ5でコスト6")
    state.players.p1.life = 3
    assert(effectiveCost(state, "p1", getCard(GRANDCROSS)) === 4, "SD44-003-e1 ライフ3でコスト4")

    // e2：アタックステップで剣使すべてBP+3000（メイン・非剣使不可）
    const gc = addSpirit(state, "p1", GRANDCROSS, 3) // Lv2 BP8000
    const nonKen = addSpirit(state, "p1", VANILLA, 1) // BP1000
    assert(effectiveBp(state, "p1", gc) === 8000, "SD44-003-e2 メインステップではBP+3000なし")
    state.phase = "attack"
    assert(effectiveBp(state, "p1", gc) === 11000, `SD44-003-e2 アタックステップで剣使BP+3000=11000 (got ${effectiveBp(state, "p1", gc)})`)
    assert(effectiveBp(state, "p1", nonKen) === 1000, "SD44-003-e2 非剣使にはBP+3000なし")

    // e3：Lv2アタック時 BP10000以下破壊＋【連鎖：神】バトル終了時相手ライフ1リザーブ（神シンボル無しで不発）
    const opp5000 = addSpirit(state, "p2", D_SP_BP5000, 1)
    ok(handleAction(state, "p1", { type: "attack", instanceId: gc.instanceId }), "グランドクロスアタック(神なし)")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp5000.instanceId), "SD44-003-e3 BP10000以下破壊")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: addSpirit(state, "p2", VANILLA, 1).instanceId }), "ブロック")
    passFlash(state)
    assert(state.battle === null, "神シンボル無しバトル完了")
    assert(state.players.p2.life === 5, "SD44-003-e3 神シンボル無しではライフ減らず")

    addGw(state, "p1", GW_RED, 0) // 神シンボル追加
    gc.isRested = false
    const resBefore2 = state.players.p2.reserve
    ok(handleAction(state, "p1", { type: "attack", instanceId: gc.instanceId }), "グランドクロスアタック(神あり)")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "block", instanceId: addSpirit(state, "p2", VANILLA, 1).instanceId }), "ブロック2")
    passFlash(state)
    assert(state.battle === null, "神シンボルありバトル完了")
    assert(state.players.p2.life === 4 && state.players.p2.reserve >= resBefore2 + 1, "SD44-003-e3 【連鎖：神】バトル終了時相手ライフ1リザーブ")
}

// =========================================================================
// 8. SD44-005 ダークネス・コカドリーユ（【アクセル】）
// =========================================================================
{
    const state = mkGame("attack", "p1")
    const redGw = addGw(state, "p1", GW_RED, 0)
    const multiGw = addGw(state, "p1", GW_MULTI, 0)
    const opp5000 = addSpirit(state, "p2", D_SP_BP5000, 1)
    state.players.p1.hand = [COCADRILLE, COCADRILLE]
    ok(handleAction(state, "p1", { type: "attack", instanceId: addSpirit(state, "p1", VANILLA, 1).instanceId }), "アタック")
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス")

    // BP7000以下をデッキ下へ戻す→赤1色創界神にコア+1＆手元へ
    ok(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD44-005-e1" }), "コカドリーユアクセル")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp5000.instanceId), "SD44-005-e1 BP7000以下をデッキ下戻し")
    assert(redGw.cores === 1 && multiGw.cores === 0, `SD44-005-e1 戻したら赤1色創界神のみ+1 (red=${redGw.cores}, multi=${multiGw.cores})`)
    assert(state.players.p1.tegamoto.includes(COCADRILLE), "SD44-005-e1 効果発揮後手元へ")

    // 不動：対象なし（戻せなかった）ときはコア増えない
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    ok(handleAction(state, "p1", { type: "attack", instanceId: addSpirit(state, "p1", VANILLA, 1).instanceId }), "アタック2")
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス2")
    ok(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD44-005-e1" }), "コカドリーユアクセル(対象なし)")
    assert(redGw.cores === 1, "SD44-005-e1 戻せなければコア増えない")
}

// =========================================================================
// 9. SD44-CP01 ツルギ・タテワキ（《神託》・【神技：2】・【神域】Q24230〜Q24232）
// =========================================================================
{
    // 《神託》：剣刃ブレイヴは増え、非剣刃ブレイヴ・コスト2星竜は増えない（Q24228, Q24229）
    const state = mkGame("main", "p1")
    const tsurugi = addGw(state, "p1", TSURUGI, 0)
    state.players.p1.hand = [BRAVE_KENJIN_1, BRAVE_OTHER, D_SP_2_SEIRYU]
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "剣刃ブレイヴ召喚")
    assert(tsurugi.cores === 1, `SD44-CP01 剣刃ブレイヴ召喚でコア1 (got ${tsurugi.cores})`)
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "非剣刃ブレイヴ召喚")
    assert(tsurugi.cores === 1, `SD44-CP01 非剣刃ブレイヴでは増えず (got ${tsurugi.cores})`)
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "コスト2星竜召喚")
    assert(tsurugi.cores === 1, `SD44-CP01 コスト2星竜では増えず (got ${tsurugi.cores})`)
}
{
    // Q24230：コア5個のLv2ツルギで【神技：2】→支払い後コア3個（Lv1）になっても+10000が乗りBP15000アルティメットを破壊！
    const state = mkGame("main", "p1")
    const tsurugi = addGw(state, "p1", TSURUGI, 5) // Lv2
    const oppUlt15000 = addUltimate(state, "p2", D_ULT_BP15000, 1) // BP15000（スピリット0体！activation.ts のアルティメット候補確認も兼ねる）

    assert(activatableAbilities(state, "p1", tsurugi).some((a) => a.effectId === "SD44-CP01-e1"), "SD44-CP01-e1 コア5個Lv2でBP15000アルティメット対象に起動可")
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: tsurugi.instanceId, effectId: "SD44-CP01-e1" }), "Q24230 ツルギ神技")
    assert(tsurugi.cores === 3, `Q24230 コア2個支払いで残り3 (got ${tsurugi.cores})`)
    assert(!state.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt15000.instanceId), "Q24230 支払い後Lv1でも+10000が乗りBP15000破壊！")

    // 不動：コア4個（Lv1）ではBP15000は破壊できず起動不可、BP16000もLv2で不可、相手ターン不可
    tsurugi.cores = 4
    addSpirit(state, "p2", D_SP_BP15000, 1)
    assert(activatableAbilities(state, "p1", tsurugi).every((a) => a.effectId !== "SD44-CP01-e1"), "SD44-CP01-e1 Lv1（コア4）ではBP15000対象に起動不可")

    tsurugi.cores = 5
    state.turnPlayer = "p2"
    state.phase = "attack"
    assert(activatableAbilities(state, "p1", tsurugi).every((a) => a.effectId !== "SD44-CP01-e1"), "SD44-CP01-e1 相手ターンでは起動不可")

    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p2.field.spirits = [createInstance(D_SP_BP16000, 1, 1)]
    assert(activatableAbilities(state, "p1", tsurugi).every((a) => a.effectId !== "SD44-CP01-e1"), "SD44-CP01-e1 BP16000は上限15000超で起動不可")
}
{
    // 【神域】e3：このネクサス以外の自スピリット・他創界神・マジックの数値BP破壊上限+5000／通常ネクサス・非数値BP破壊（Q24232）は乗らない
    const state = mkGame("attack", "p1")
    addGw(state, "p1", TSURUGI, 5) // Lv2
    const apolloGw = addGw(state, "p1", GW_RED, 2) // 他創界神（BP6000以下破壊 → +5000 = BP11000以下破壊）
    const testNex = createInstance(D_NEXUS_BP5000, 1, 0) // 通常ネクサス（BP5000以下破壊 → 創界神ではないので+5000されない）
    state.players.p1.field.nexuses.push(testNex)

    // 1) 他創界神アポローンの【神技：2】（BP6000→+5000=11000）でBP11000破壊
    const opp11000 = addSpirit(state, "p2", D_SP_BP11000, 1)
    ok(handleAction(state, "p1", { type: "attack", instanceId: addSpirit(state, "p1", VANILLA, 1).instanceId }), "アタック")
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: apolloGw.instanceId, effectId: "BS44-X07-e2" }), "他創界神アポローン神技")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp11000.instanceId), "SD44-CP01-e3 他創界神のBP破壊上限+5000でBP11000破壊")

    // 2) 通常ネクサスのBP5000破壊には+5000が乗らない（BP8000は破壊不可）
    const opp8kNex = addSpirit(state, "p2", STRIKE_X, 2) // Lv2 BP8000
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス2")
    ok(handleAction(state, "p1", { type: "activateAbility", instanceId: testNex.instanceId, effectId: `${D_NEXUS_BP5000}-e1` }), "通常ネクサス起動")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === opp8kNex.instanceId), "SD44-CP01-e3 通常ネクサスのBP破壊には+5000乗らずBP8000は破壊されない")

    // 3) 自マジック（BP5000→+5000=10000）でBP8000破壊
    ok(handleAction(state, "p2", { type: "pass" }), "防御フラッシュパス3")
    state.players.p1.hand = [D_MAGIC_BP5000]
    ok(handleAction(state, "p1", { type: "castMagic", handIndex: 0 }), "BP破壊マジック使用")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp8kNex.instanceId), "SD44-CP01-e3 マジックのBP5000破壊に+5000が乗りBP8000破壊")

    // 4) Q24232：非数値BP破壊（このスピリットのBP以下：BP5000）には+5000されない（BP8000は破壊不可）
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    const selfBpSp = addSpirit(state, "p1", D_SP_SELFBP_DESTROY, 1) // BP5000
    const opp8000 = addSpirit(state, "p2", GRANDCROSS, 3) // BP8000
    ok(handleAction(state, "p1", { type: "attack", instanceId: selfBpSp.instanceId }), "自BP以下破壊アタック")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === opp8000.instanceId), "Q24232 非数値BP破壊には+5000が乗らずBP8000は破壊されない")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け2")
    assert(state.battle === null, "Q24232 バトル完了")
}

// =========================================================================
// 10. SD44-RV002 機甲剣聖ミノタウロス（Q16966 無償召喚禁止下でも1コスト召喚可）
// =========================================================================
{
    const state = mkGame("attack", "p1")
    const mino = addSpirit(state, "p1", MINOTAUR, 1)
    addGw(state, "p1", GW_WHITE, 0) // 神シンボル
    addSpirit(state, "p2", NO_FREE_SUMMON, 1) // 無償召喚禁止（Q16966）
    const opp11000 = addSpirit(state, "p2", D_SP_BP11000, 1)
    state.players.p1.tegamoto = [BRAVE_KENJIN_1] // 手元の剣刃ブレイヴ
    const resBefore = state.players.p1.reserve
    const handBefore = state.players.p1.hand.length

    ok(handleAction(state, "p1", { type: "attack", instanceId: mino.instanceId }), "ミノタウロスアタック")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp11000.instanceId), "SD44-RV002-e1 BP12000以下手札戻し")
    assert(state.players.p1.hand.length === handBefore + 1, "SD44-RV002-e1 【連鎖：神】1ドロー")
    assert(
        state.players.p1.field.spirits.some((s) => s.cardId === BRAVE_KENJIN_1) || state.players.p1.field.combinedBraves.some((b) => b.cardId === BRAVE_KENJIN_1),
        "Q16966 無償召喚禁止下でも手元の剣刃ブレイヴを1コスト召喚可",
    )
    assert(state.players.p1.reserve < resBefore, "SD44-RV002-e1 1コスト支払い発生")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    assert(state.battle === null, "SD44-RV002 バトル完了")
}

// =========================================================================
// 11. SD44-X01 龍輝神シャイニング・ドラゴン・オーバーレイX（e1〜e5, Q16972）
// =========================================================================
{
    const state = mkGame("main", "p1")
    // e1：ライフ3以下コスト6、ライフ4以上コスト8
    assert(effectiveCost(state, "p1", getCard(OVERRAY_X)) === 8, "SD44-X01-e1 ライフ5でコスト8")
    state.players.p1.life = 3
    assert(effectiveCost(state, "p1", getCard(OVERRAY_X)) === 6, "SD44-X01-e1 ライフ3でコスト6")

    // e2：剣使は通常ブレイヴ2つまで合体可、非剣使・異魔神絡みは不可（Q16972）
    const over = addSpirit(state, "p1", OVERRAY_X, 3) // Lv2 剣使
    const nonKen = addSpirit(state, "p1", VANILLA, 1) // 非剣使
    const brv1 = createInstance(BRAVE_KENJIN_1, 1, 0)
    attachBrave(state, "p1", over, brv1)
    assert(canCombineBraveCount(state, "p1", over, BRAVE_KENJIN_2), "SD44-X01-e2 剣使に通常ブレイヴ2つ目合体可")
    assert(!canCombineBraveCount(state, "p1", over, BRAVE_IMAJIN), "Q16972 異魔神ブレイヴは2つ目合体不可")
    const brvN = createInstance(BRAVE_OTHER, 1, 0)
    attachBrave(state, "p1", nonKen, brvN)
    assert(!canCombineBraveCount(state, "p1", nonKen, BRAVE_OTHER), "SD44-X01-e2 非剣使は2つ目合体不可")

    // e3, e4, e5：Lv2アタック時 BP15000以下破壊→相手破壊で回復（e3）＋赤創界神ありでアタック中赤シンボル+1（e5）
    addGw(state, "p1", GW_RED, 0)
    state.phase = "attack"
    refreshLevelAsOverrides(state)
    const symsBeforeAtk = instanceSymbolMarks(over).filter((s) => s === "red").length
    const opp15000 = addSpirit(state, "p2", D_SP_BP15000, 1)

    ok(handleAction(state, "p1", { type: "attack", instanceId: over.instanceId }), "オーバーレイXアタック")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === opp15000.instanceId), "SD44-X01-e4 Lv2アタック時BP15000破壊")
    assert(!over.isRested, "SD44-X01-e3 自ターン相手スピリット破壊で回復")
    refreshLevelAsOverrides(state)
    const symsDuringAtk = instanceSymbolMarks(over).filter((s) => s === "red").length
    assert(symsDuringAtk === symsBeforeAtk + 1, `SD44-X01-e5 赤創界神ありアタック中赤シンボル+1 (${symsBeforeAtk} -> ${symsDuringAtk})`)
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け")
    assert(state.battle === null, "SD44-X01 バトル完了")

    // 不動：相手ターンに相手スピリット破壊されても e3 は回復しない
    over.isRested = true
    state.turnPlayer = "p2"
    const oppV = addSpirit(state, "p2", VANILLA, 1)
    destroySpirit(state, "p2", oppV.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppV.instanceId), "相手スピリット破壊自体は成立")
    assert(over.isRested, "SD44-X01-e3 相手ターンでは回復しない")
}

// =========================================================================
// 12. SD44-X02 黒皇機獣ダークネス・グリフォンX（e1〜e3, Q16974, 任意選択）
// =========================================================================
{
    // e1：召喚時 トラッシュ通常コア2個を白創界神へ任意配置（対話拒否もテスト）＋相手バースト破棄＋【連鎖：神】2体バウンス
    const state = mkGame("main", "p1")
    enableSoulCore(state)
    const whiteGw = addGw(state, "p1", BARONE, 0) // 白創界神（《神託》が武装なので機獣召喚では誘発しない）
    state.players.p1.trashCores = 3 // 通常2 + ソウル1
    state.players.p1.soulCore = { zone: "trash" }
    state.players.p2.burstSet = true
    state.players.p2.burst = VANILLA
    addSpirit(state, "p2", VANILLA, 1)
    addUltimate(state, "p2", ULT_TARGET, 1)
    state.players.p1.hand = [GRIFFON_X]

    // 対話モードで「置かない」を選択しても、後続のバースト破棄・2体バウンスは解決する
    state.interactiveTargets = true
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "グリフォンX召喚(対話)")
    assert(state.pendingChoice?.kind === "option" && state.pendingChoice.confirm === true && state.pendingChoice.optional === true, `SD44-X02-e1 創界神コア配置の任意確認が出る (got ${state.pendingChoice?.kind}, confirm=${state.pendingChoice?.confirm})`)
    // #2185：ボタンは「置く／置かない」。「発動する／発動しない」だと召喚時効果全体を断るように読める
    assert(JSON.stringify(state.pendingChoice?.options) === JSON.stringify(["置く"]), `SD44-X02-e1 確認の選択肢は「置く」(got ${JSON.stringify(state.pendingChoice?.options)})`)
    ok(handleAction(state, "p1", { type: "resolveChoice" }), "コア配置を拒否")
    assert(whiteGw.cores === 0, "SD44-X02-e1 任意配置を拒否したのでコア0のまま")
    assert(!state.players.p2.burstSet, "SD44-X02-e1 拒否しても後続の相手バースト破棄は発揮")
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.field.ultimates.length === 0, "SD44-X02-e1 【連鎖：神】でスピリット/アルティメット2体バウンス")

    // 非対話（承諾相当）で通常コア2個が白創界神へ置かれ、ソウルコアはトラッシュに残る（Q630）
    state.interactiveTargets = false
    state.players.p1.trashCores = 3 // 通常2 + ソウル1
    state.players.p1.soulCore = { zone: "trash" }
    state.players.p1.hand = [GRIFFON_X]
    ok(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }), "グリフォンX召喚(非対話)")
    assert(whiteGw.cores === 2 && state.players.p1.soulCore?.zone === "trash", `SD44-X02-e1 通常コア2個のみ移動しソウルコア残留 (gw=${whiteGw.cores}, soul=${state.players.p1.soulCore?.zone})`)
}
{
    // e2・e3：Lv2アタック/ブロック時 ターン1回任意回復（拒否で未消費）＋【連鎖：神】1ドロー（2回目も発揮：Q16974）
    const state = mkGame("attack", "p1")
    addGw(state, "p1", GW_WHITE, 0) // 神シンボル
    const grif = addSpirit(state, "p1", GRIFFON_X, 2) // Lv2
    const handBefore = state.players.p1.hand.length

    // 1回目アタック：対話で回復を拒否＋ドローを承諾 → ターン1回未消費のままドロー1枚！
    state.interactiveTargets = true
    ok(handleAction(state, "p1", { type: "attack", instanceId: grif.instanceId }), "グリフォンX 1回目アタック")
    assert(state.pendingChoice?.kind === "option", "SD44-X02-e2 任意回復の確認が出る")
    const declineRef = state.pendingChoice!.options!.find((o) => o.includes("しない")) ?? state.pendingChoice!.options![1]!
    ok(handleAction(state, "p1", { type: "resolveChoice", option: declineRef }), "回復を拒否")
    assert(state.pendingChoice?.kind === "option", "SD44-X02-e2 任意ドローの確認が出る")
    const acceptDraw = state.pendingChoice!.options!.find((o) => !o.includes("しない")) ?? state.pendingChoice!.options![0]!
    ok(handleAction(state, "p1", { type: "resolveChoice", option: acceptDraw }), "ドローを承諾")
    assert(grif.isRested, "SD44-X02-e2 回復を拒否したので疲労のまま")
    assert(state.players.p1.hand.length === handBefore + 1, "SD44-X02-e2 【連鎖：神】1ドロー")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け1")
    assert(state.battle === null, "1回目アタックバトル完了")

    // 2回目アタック：1回目で回復を拒否していたのでターン1回未消費→回復できる！さらに2回目もドロー発揮（Q16974）
    state.interactiveTargets = false
    grif.isRested = false
    ok(handleAction(state, "p1", { type: "attack", instanceId: grif.instanceId }), "グリフォンX 2回目アタック")
    assert(!grif.isRested, "SD44-X02-e2 前回拒否でターン1回未消費のため今回回復")
    assert(state.players.p1.hand.length === handBefore + 2, "Q16974 同ターン2回目アタックでも【連鎖】ドロー発揮")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け2")
    assert(state.battle === null, "2回目アタックバトル完了")

    // 3回目アタック：回復はターン1回済みなので回復しないが、ドローは3回目も発揮（Q16974）
    ok(handleAction(state, "p1", { type: "attack", instanceId: grif.instanceId }), "グリフォンX 3回目アタック")
    assert(grif.isRested, "SD44-X02-e2 ターン1回済みなので再回復しない")
    assert(state.players.p1.hand.length === handBefore + 3, "Q16974 回復済みでも【連鎖】ドローは発揮")
    passFlash(state)
    ok(handleAction(state, "p2", { type: "takeLife" }), "ライフ受け3")
    assert(state.battle === null, "3回目アタックバトル完了")

    // 次ターンにブロック時（e3）で回復＋ドロー
    state.turn += 1
    state.turnPlayer = "p2"
    state.phase = "attack"
    grif.isRested = false
    const oppAtk = addSpirit(state, "p2", VANILLA, 1)
    ok(handleAction(state, "p2", { type: "attack", instanceId: oppAtk.instanceId }), "相手アタック")
    passFlash(state)
    ok(handleAction(state, "p1", { type: "block", instanceId: grif.instanceId }), "グリフォンXブロック")
    assert(!grif.isRested, "SD44-X02-e3 ブロック時回復")
    assert(state.players.p1.hand.length === handBefore + 4, "SD44-X02-e3 ブロック時【連鎖：神】ドロー")
    passFlash(state)
    assert(state.battle === null, "SD44-X02-e3 ブロックバトル完了")
}

// #2185：確認文とボタンの動詞がずれたら、テスト実行時（BS_DEBUG_CHECKS=1）に落とす
if (process.env.BS_DEBUG_CHECKS === "1") {
    const s = createGame("t2035-confirm-verb", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    let threw = false
    try {
        requestActivationConfirm(s, "p1", "テスト：創界神ネクサスにコアを置きますか？", { type: "noop" }, null)
    } catch {
        threw = true
    }
    assert(threw, "「置きますか？」に「発動する」ボタンは検査で落ちる")
    requestActivationConfirm(s, "p1", "テスト：創界神ネクサスにコアを置きますか？", { type: "noop" }, null, undefined, undefined, "置く")
    assert(s.pendingChoice?.options?.[0] === "置く", "「置きますか？」に「置く」ボタンは通る")
}

console.log("✅ part2035（SD43・SD44 残り12枚）すべて通過")
