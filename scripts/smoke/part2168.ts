// smoke パート2168（SD52〜54 u07：F5054-9 パイロットブレイヴ種別・F5054-10 destroyedBySelfToDeckBottom・全6枚12エントリ）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { destroySpirit, exhaustSpirit } from "../../server/src/logic/EffectModules"
import {
    braveKindRules,
    instCantAttack,
    instanceSymbolCount,
    restedByKind,
} from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { validateActivateAbility, validateAttack, validateBlock } from "../../server/src/logic/RuleValidator"

const ASURAN = "SD52-011" // アスラン・ザラ（白・コスト4・パイロット）
const KIRA = "SD52-012" // キラ・ヤマト（白・コスト4・パイロット）
const ALLELUJAH = "SD53-008" // アレルヤ・ハプティズム（青・コスト3・パイロット）
const SETSUNA = "SD53-009" // 刹那・F・セイエイ（青・コスト3・パイロット）
const BANAGHER = "SD54-010" // バナージ・リンクス（赤・コスト4・パイロット）
const MARIDA = "SD54-011" // マリーダ・クルス（赤・コスト4・パイロット）

const MS_COST3 = "SD53-001" // ガンダムキュリオス（青・コスト3・MS/CB）
const MS_EXIA = "SD53-X01" // ガンダムエクシア（青・コスト3・MS/CB・Lv2コア2）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const VANILLA_WHITE = "BS01-074" // バーサーカー・ガン（白・コスト1・BP1000）
const COST5_SP = "BS01-067" // スワロウアイヴィー（緑・コスト5・BP3000）
const COST6_SP = "BS01-071" // 爆進獣ブランボアー（緑・コスト6・BP5000/9000）
const NORMAL_BRAVE = "BS10-063" // 通常ブレイヴ
const IMAJIN_BRAVE = "BS35-067" // 武龍魔神（異魔神ブレイヴ）
const DESTROY_BURST = "BS14-091" // 相手による自分のスピリット破壊後バースト（2ドロー）
const GW_APOLLO = "BS44-X07" // 創界神アポローン

// テスト専用カード（コスト4 MS スピリット・耐性+破壊時ドロー持ち相手スピリット・テスト神話ブレイヴ）
const TEST_MS4 = "TEST-P2168-MS4"
const TEST_IMMUNE_DESTROY = "TEST-P2168-IMMUNE"
const TEST_SAGA = "TEST-P2168-SAGA"

const ms4Card: CardData = {
    cardId: TEST_MS4,
    name: "テストMS4",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["MS"],
    levels: [
        { level: 1, cores: 1, bp: 5000 },
        { level: 2, cores: 3, bp: 10000 },
    ],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}

const immuneDestroyCard: CardData = {
    cardId: TEST_IMMUNE_DESTROY,
    name: "テスト耐性破壊時",
    type: "spirit",
    colors: ["red"],
    cost: 4,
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
            id: "TEST-P2168-IMMUNE-e1",
            kind: "constraint",
            levels: [1],
            constraint: {
                type: "immuneToEffects",
                from: "opponent",
                against: ["spirit", "brave", "nexus", "magic", "ultimate"],
            },
        },
        {
            id: "TEST-P2168-IMMUNE-e2",
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
}

const sagaCard: CardData = {
    cardId: TEST_SAGA,
    name: "テスト神話ブレイヴ",
    type: "brave",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["神話"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveKind: "saga",
    braveCondition: { minCost: 4 },
    nexusBraveCondition: { side: "own", name: "創界神アポローン" },
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
}

CARD_DB.set(TEST_MS4, ms4Card)
CARD_DB.set(TEST_IMMUNE_DESTROY, immuneDestroyCard)
CARD_DB.set(TEST_SAGA, sagaCard)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ASURAN).name === "アスラン・ザラ" && getCard(ASURAN).braveKind === "pilot", "SD52-011 はパイロット")
    assert(getCard(KIRA).name === "キラ・ヤマト" && getCard(KIRA).braveKind === "pilot", "SD52-012 はパイロット")
    assert(getCard(ALLELUJAH).name === "アレルヤ・ハプティズム" && getCard(ALLELUJAH).braveKind === "pilot", "SD53-008 はパイロット")
    assert(getCard(SETSUNA).name === "刹那・F・セイエイ" && getCard(SETSUNA).braveKind === "pilot", "SD53-009 はパイロット")
    assert(getCard(BANAGHER).name === "バナージ・リンクス" && getCard(BANAGHER).braveKind === "pilot", "SD54-010 はパイロット")
    assert(getCard(MARIDA).name === "マリーダ・クルス" && getCard(MARIDA).braveKind === "pilot", "SD54-011 はパイロット")
    assert(getCard(MS_COST3).name === "ガンダムキュリオス" && getCard(MS_COST3).cost === 3, "SD53-001 はコスト3 MS/CB")
    assert(getCard(MS_EXIA).name === "ガンダムエクシア" && getCard(MS_EXIA).cost === 3, "SD53-X01 はコスト3 MS/CB")
    assert(getCard(VANILLA_RED).name === "ロクケラトプス" && getCard(VANILLA_RED).cost === 1, "BS01-002 は赤コスト1")
    assert(getCard(VANILLA_WHITE).name === "バーサーカー・ガン" && getCard(VANILLA_WHITE).colors.includes("white"), "BS01-074 は白コスト1")
    assert(getCard(COST5_SP).name === "スワロウアイヴィー" && getCard(COST5_SP).cost === 5, "BS01-067 はコスト5")
    assert(getCard(COST6_SP).name === "爆進獣ブランボアー" && getCard(COST6_SP).cost === 6, "BS01-071 はコスト6")
    assert(getCard(NORMAL_BRAVE).braveKind === "normal" && getCard(IMAJIN_BRAVE).braveKind === "imajin", "通常・異魔神の確認")
    assert(getCard(DESTROY_BURST).type === "magic", "BS14-091 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, brave: CardInstance): void {
    const idx = s.players[pid].field.spirits.findIndex((x) => x.instanceId === brave.instanceId)
    if (idx >= 0) s.players[pid].field.spirits.splice(idx, 1)
    ;(host.braveRefs ??= []).push({ instanceId: brave.instanceId, slot: "single" })
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
}

function resolveAll(s: GameState, preferSkip = false): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (preferSkip && pc.optional) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "スキップ選択")
            continue
        }
        if (pc.options && pc.options.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "オプション選択")
        } else if (pc.candidates.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "個体選択")
        } else if (pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "カード選択")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "フォールバックスキップ")
        }
    }
}

console.log("=== 1. F5054-9: パイロットブレイヴの基本動作と他種別との比較 ===")
{
    // 種別の表の確認
    const rPilot = braveKindRules(ASURAN)
    const rNormal = braveKindRules(NORMAL_BRAVE)
    const rImajin = braveKindRules(IMAJIN_BRAVE)
    const rSaga = braveKindRules(TEST_SAGA)
    assert(!rPilot.attacks && !rPilot.blocks && rPilot.exhausts && rPilot.maxHosts === 1 && !rPilot.combinesGrandwalker, "pilot の規則表")
    assert(rNormal.attacks && rNormal.blocks && rNormal.exhausts && rNormal.maxHosts === 1 && !rNormal.combinesGrandwalker, "normal の規則表")
    assert(!rImajin.attacks && !rImajin.blocks && !rImajin.exhausts && rImajin.maxHosts === 2 && !rImajin.combinesGrandwalker, "imajin の規則表")
    assert(rSaga.attacks && rSaga.blocks && rSaga.exhausts && rSaga.maxHosts === 1 && rSaga.combinesGrandwalker, "saga の規則表")

    // スピリット状態：コア0で消滅しない、アタック・ブロック不可（効果無効でも）、疲労・回復する
    const s = game("pilot-spirit-state")
    const pilot = put(s, "p1", ASURAN, 0)
    const oppAtk = put(s, "p2", VANILLA_RED, 1)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pilot.instanceId), "Lv1コスト0のパイロットはコア0で消滅しない（Q21647）")

    // 効果打ち消しを受けていてもアタック・ブロックできない（Q21648）
    resolveAction(s, "p2", pilot, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "effectsDisabled" }] })
    pilot.blockConstraintNegatedThisTurn = true
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instCantAttack(s, "p1", pilot), "パイロットはスピリット状態で instCantAttack が true")
    assert(validateAttack(s, "p1", pilot.instanceId) !== null, "パイロットは効果無効でもアタックできない（Q21648）")

    // 疲労・回復はする（異魔神との違い）
    const exhausted = exhaustSpirit(s, "p1", pilot, { kind: "rule", actorPid: "p1", sourceType: undefined })
    assert(exhausted && pilot.isRested, "パイロットは疲労する")
    assert(restedByKind(ASURAN, true) === true, "restedByKind が true")
    pilot.isRested = false
    assert(!pilot.isRested, "パイロットは回復もする")

    // 普通のブレイヴはスピリット状態でアタック・ブロックできる
    const normal = put(s, "p1", NORMAL_BRAVE, 1)
    assert(!instCantAttack(s, "p1", normal) && validateAttack(s, "p1", normal.instanceId) === null, "通常ブレイヴはスピリット状態でアタック可能")

    // ブロック判定（相手ターンでアタック→ブロックステップ）
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス2")
    assert(validateBlock(s, "p1", pilot.instanceId) !== null, "パイロットは効果無効でもブロックできない（Q21648）")
    assert(validateBlock(s, "p1", normal.instanceId) === null, "通常ブレイヴはスピリット状態でブロック可能")

    // 異魔神は疲労しない
    const imajin = put(s, "p1", IMAJIN_BRAVE, 0)
    assert(!exhaustSpirit(s, "p1", imajin, { kind: "rule", actorPid: "p1", sourceType: undefined }) && !imajin.isRested, "異魔神は疲労しないまま")

    // 神話ブレイヴは創界神に合体でき、パイロットは創界神に合体できない
    const sSaga = game("saga-vs-pilot")
    const gw = createInstance(GW_APOLLO, sSaga.turn, 0)
    sSaga.players.p1.field.grandwalkers.push(gw)
    const sagaInst = put(sSaga, "p1", TEST_SAGA, 1)
    const pilotInst = put(sSaga, "p1", ASURAN, 0)
    assert(braveCombineCandidates(sSaga, "p1", TEST_SAGA, { braveInstanceId: sagaInst.instanceId }).includes(gw.instanceId), "神話ブレイヴは創界神に合体可")
    assert(!braveCombineCandidates(sSaga, "p1", ASURAN, { braveInstanceId: pilotInst.instanceId }).includes(gw.instanceId), "パイロットは創界神に合体不可")

    // 合体条件：MS＆コスト4以上に合体可、MS以外やコスト3には合体不可、2体同時合体不可
    const sComb = game("pilot-combine")
    const hostOk1 = put(sComb, "p1", TEST_MS4, 2)
    const hostOk2 = put(sComb, "p1", TEST_MS4, 2)
    const hostCost3 = put(sComb, "p1", MS_COST3, 2)
    const hostNonMs = put(sComb, "p1", COST6_SP, 2)
    const pBrave = put(sComb, "p1", ASURAN, 0)
    const cands = braveCombineCandidates(sComb, "p1", ASURAN, { braveInstanceId: pBrave.instanceId })
    assert(cands.includes(hostOk1.instanceId) && cands.includes(hostOk2.instanceId), "MS＆コスト4以上が合体候補")
    assert(!cands.includes(hostCost3.instanceId), "コスト3 MS はコスト4以上条件に合わない")
    assert(!cands.includes(hostNonMs.instanceId), "非MSコスト6 は MS 条件に合わない")
    assert(handleAction(sComb, "p1", { type: "combineBrave", braveInstanceId: pBrave.instanceId, hostInstanceId: hostCost3.instanceId }) !== null, "条件不適合への合体は拒否")
    assert(handleAction(sComb, "p1", { type: "combineBrave", braveInstanceId: pBrave.instanceId, hostInstanceId: hostOk1.instanceId }) === null, "1体目へ合体成功")
    assert(handleAction(sComb, "p1", { type: "combineBrave", braveInstanceId: pBrave.instanceId, hostInstanceId: hostOk2.instanceId }) !== null, "2体目への同時合体は不可（maxHosts:1）")

    // 合体すれば合体先はアタックでき、分離するとできない状態に戻る
    sComb.phase = "attack"
    assert(validateAttack(sComb, "p1", hostOk1.instanceId) === null, "合体先はアタックできる")
    assert(handleAction(sComb, "p1", { type: "attack", instanceId: hostOk1.instanceId }) === null, "合体先がアタック宣言")
    // バトル中にホストが破壊されパイロットを残してもバトルしているスピリットにならない（Q21649）
    sComb.interactiveTargets = false
    destroySpirit(sComb, "p1", hostOk1.instanceId, "destroy")
    assert(sComb.players.p1.field.spirits.some((x) => x.instanceId === pBrave.instanceId), "パイロットがスピリット状態で残る")
    assert(sComb.battle !== null && sComb.battle.attackerInstanceId !== pBrave.instanceId, "残ったパイロットはバトルしているスピリットにならない（Q21649）")
    assert(instCantAttack(sComb, "p1", pBrave) && validateAttack(sComb, "p1", pBrave.instanceId) !== null, "分離後は再びアタック不可に戻る")
}

console.log("=== 2. SD52-011 アスラン・ザラ（e1・e2） ===")
{
    // e1: ライフ3以下でアタック時→白スピリット回復、ターン1回、非白は不可、ライフ4以上は不可
    const s = game("sd52-011-e1", true)
    s.players.p1.life = 3
    const host = put(s, "p1", TEST_MS4, 2)
    const brave = put(s, "p1", ASURAN, 0)
    attachBrave(s, "p1", host, brave)
    const whiteSp = put(s, "p1", VANILLA_WHITE, 1)
    const redSp = put(s, "p1", VANILLA_RED, 1)
    whiteSp.isRested = true
    redSp.isRested = true
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "1回目アタック")
    assert(
        s.pendingChoice !== null &&
            s.pendingChoice.candidates.includes(whiteSp.instanceId) &&
            !s.pendingChoice.candidates.includes(redSp.instanceId),
        "回復候補に白が入り赤は入らない",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: whiteSp.instanceId }) === null, "白スピリットを選ぶ")
    assert(!whiteSp.isRested, "ライフ3以下で白スピリットが回復")
    assert(redSp.isRested, "赤スピリットは回復しない")
    // バトル終了後、2回目アタックではターン1回済みなので回復しない
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "自分パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    host.isRested = false
    whiteSp.isRested = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "2回目アタック")
    assert(whiteSp.isRested, "ターンに1回なので2回目は回復しない")

    // ライフ4以上では回復しない
    const sHigh = game("sd52-011-e1-life4")
    sHigh.players.p1.life = 4
    const hostH = put(sHigh, "p1", TEST_MS4, 2)
    const braveH = put(sHigh, "p1", ASURAN, 0)
    attachBrave(sHigh, "p1", hostH, braveH)
    const whiteH = put(sHigh, "p1", VANILLA_WHITE, 1)
    whiteH.isRested = true
    sHigh.phase = "attack"
    assert(handleAction(sHigh, "p1", { type: "attack", instanceId: hostH.instanceId }) === null, "ライフ4でアタック")
    assert(whiteH.isRested, "ライフ4以上では回復しない")

    // 白以外しか無いときは回復しない
    const sNoWhite = game("sd52-011-e1-nowhite")
    sNoWhite.players.p1.life = 3
    const hostNW = put(sNoWhite, "p1", TEST_MS4, 2)
    const braveNW = put(sNoWhite, "p1", ASURAN, 0)
    attachBrave(sNoWhite, "p1", hostNW, braveNW)
    const redNW = put(sNoWhite, "p1", VANILLA_RED, 1)
    redNW.isRested = true
    sNoWhite.phase = "attack"
    assert(handleAction(sNoWhite, "p1", { type: "attack", instanceId: hostNW.instanceId }) === null, "非白のみでアタック")
    assert(redNW.isRested, "非白しか無ければ回復しない")

    // e2: 合体中アタック時フラッシュ、自身破壊で相手1体破壊／相手不在なら発揮不可（Q21651）
    const s2 = game("sd52-011-e2")
    const host2 = put(s2, "p1", TEST_MS4, 2)
    const brave2 = put(s2, "p1", ASURAN, 0)
    attachBrave(s2, "p1", host2, brave2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "アタック（相手スピリットなし）")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(validateActivateAbility(s2, "p1", brave2.instanceId, "SD52-011-e2") !== null, "相手不在なら e2 は発揮できない（Q21651）")

    const s2Ok = game("sd52-011-e2-ok")
    const host2Ok = put(s2Ok, "p1", TEST_MS4, 2)
    const brave2Ok = put(s2Ok, "p1", ASURAN, 0)
    attachBrave(s2Ok, "p1", host2Ok, brave2Ok)
    const oppTarget = put(s2Ok, "p2", VANILLA_RED, 1)
    s2Ok.phase = "attack"
    assert(handleAction(s2Ok, "p1", { type: "attack", instanceId: host2Ok.instanceId }) === null, "アタック（相手あり）")
    assert(handleAction(s2Ok, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s2Ok, "p1", { type: "activateAbility", instanceId: brave2Ok.instanceId, effectId: "SD52-011-e2" }) === null, "SD52-011-e2 起動")
    assert(!s2Ok.players.p1.field.spirits.some((x) => x.instanceId === host2Ok.instanceId), "自身が破壊された")
    assert(!s2Ok.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "相手スピリットも破壊された")
}

console.log("=== 3. SD52-012 キラ・ヤマト（F5054-10 e1・e2） ===")
{
    // e1 動く：アタック中のBP比較破壊 → 破壊時効果解決後にデッキの下へ、耐性貫通（Q21655・Q21656）、破壊後バースト不発（Q21657）
    const s = game("sd52-012-e1-atk", true)
    const host = put(s, "p1", TEST_MS4, 2) // BP 5000 + 5000 = 10000
    const brave = put(s, "p1", KIRA, 0)
    attachBrave(s, "p1", host, brave)
    const opp = put(s, "p2", TEST_IMMUNE_DESTROY, 1) // BP 3000・効果耐性・破壊時1ドロー
    s.players.p2.burst = DESTROY_BURST
    s.players.p2.burstSet = true
    const oppHandBefore = s.players.p2.hand.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "キラ合体アタック")
    // e2（手札戻し）は任意なのでスキップしてバトルへ
    resolveAll(s, true)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "自分パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) === null, "耐性持ちがブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス2")
    resolveAll(s, false)
    assert(s.players.p2.hand.length === oppHandBefore + 1, "破壊時1ドローが先に解決した（Q21655）")
    assert(!s.players.p2.trashCards.includes(TEST_IMMUNE_DESTROY), "トラッシュに置かれない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === TEST_IMMUNE_DESTROY, "耐性持ちでもデッキの下に戻る（Q21656）")
    assert(s.players.p2.burstSet && s.players.p2.burst === DESTROY_BURST, "破壊後バーストは発動しない（Q21657）")

    // e1 動く：ブロック中の相打ちでも相手アタッカーがデッキの下に戻る
    const sBlk = game("sd52-012-e1-blk-mutual")
    sBlk.turnPlayer = "p2"
    const oppAtk = put(sBlk, "p2", TEST_MS4, 3) // BP 10000
    const myHost = put(sBlk, "p1", TEST_MS4, 1) // BP 5000 + 5000 = 10000（相打ち）
    const myBrave = put(sBlk, "p1", KIRA, 0)
    attachBrave(sBlk, "p1", myHost, myBrave)
    sBlk.phase = "attack"
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "パス1")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(sBlk, "p1", { type: "block", instanceId: myHost.instanceId }) === null, "キラ合体ブロック")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "パス3")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "パス4")
    assert(!sBlk.players.p2.trashCards.includes(TEST_MS4), "相打ちでも相手アタッカーはトラッシュに行かない")
    assert(sBlk.players.p2.deck[sBlk.players.p2.deck.length - 1] === TEST_MS4, "相打ちでも相手アタッカーはデッキの下に戻る")

    // e1 動かない：アタック/ブロック中でない破壊ではトラッシュへ行く
    const sOut = game("sd52-012-e1-outside")
    const hostOut = put(sOut, "p1", TEST_MS4, 2)
    const braveOut = put(sOut, "p1", KIRA, 0)
    attachBrave(sOut, "p1", hostOut, braveOut)
    const oppOut = put(sOut, "p2", VANILLA_RED, 1)
    destroySpirit(sOut, "p2", oppOut.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: hostOut.instanceId })
    assert(sOut.players.p2.trashCards.includes(VANILLA_RED), "バトル外の破壊は通常どおりトラッシュへ")

    // e2: アタック時任意でコスト以下手札戻し→ボイドからコア1個／断った場面／コスト超過のみ
    const sE2 = game("sd52-012-e2", true)
    const hostE2 = put(sE2, "p1", TEST_MS4, 2) // 合計コスト 4+4=8
    const braveE2 = put(sE2, "p1", KIRA, 0)
    attachBrave(sE2, "p1", hostE2, braveE2)
    const oppLow = put(sE2, "p2", COST6_SP, 1) // コスト6 <= 8
    const coresBefore = hostE2.cores
    sE2.phase = "attack"
    assert(handleAction(sE2, "p1", { type: "attack", instanceId: hostE2.instanceId }) === null, "e2 アタック")
    resolveAll(sE2, false)
    assert(sE2.players.p2.hand.includes(COST6_SP) && !sE2.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "コスト以下の相手スピリットを手札に戻した")
    assert(hostE2.cores === coresBefore + 1, "戻したのでボイドからコア1個置かれた")

    // e2 断る
    const sE2Skip = game("sd52-012-e2-skip", true)
    const hostSkip = put(sE2Skip, "p1", TEST_MS4, 2)
    const braveSkip = put(sE2Skip, "p1", KIRA, 0)
    attachBrave(sE2Skip, "p1", hostSkip, braveSkip)
    put(sE2Skip, "p2", COST6_SP, 1)
    sE2Skip.phase = "attack"
    assert(handleAction(sE2Skip, "p1", { type: "attack", instanceId: hostSkip.instanceId }) === null, "e2 断るアタック")
    resolveAll(sE2Skip, true)
    assert(sE2Skip.players.p2.field.spirits.length === 1 && hostSkip.cores === 2, "任意を断れば戻さずコアも増えない")
}

console.log("=== 4. SD53-008 アレルヤ・ハプティズム（e1・e2） ===")
{
    // e1: 召喚時 2枚ドロー→1枚破棄→手札の CB コスト3青スピリットを1コストで召喚（対話）
    const s = game("sd53-008-e1", true)
    s.players.p1.hand = [ALLELUJAH, MS_COST3, VANILLA_RED]
    s.players.p1.reserve = 6
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "SD53-008 召喚")
    // 1) 召喚時効果を使うか（はい）→ 2枚ドロー
    // 2) 手札1枚破棄（VANILLA_RED を選ぶ）
    // 3) CB コスト3 青スピリット召喚（MS_COST3 を1コストで召喚）
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options && pc.options.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "オプション選択")
        } else if (pc.cardIndices && pc.cardIndices.length > 0) {
            // 破棄時は VANILLA_RED を選び、召喚時は MS_COST3 を選ぶ
            const pick = pc.cardIndices.find((idx) => s.players.p1.hand[idx] === (pc.prompt.includes("破棄") ? VANILLA_RED : MS_COST3)) ?? pc.cardIndices[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pick }) === null, "カード選択")
        } else if (pc.candidates.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "候補選択")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "スキップ")
        }
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MS_COST3), "手札の CB コスト3青スピリットを1コストで召喚できた")
    assert(s.players.p1.trashCards.includes(VANILLA_RED), "手札1枚を破棄した")

    // e1: 2枚ドローを断った場合 → 破棄も召喚もしない（Q21661）
    const sDecline = game("sd53-008-e1-decline", true)
    sDecline.players.p1.hand = [ALLELUJAH, MS_COST3]
    sDecline.players.p1.reserve = 6
    const deckBefore = sDecline.players.p1.deck.length
    assert(handleAction(sDecline, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "SD53-008 召喚（断る）")
    resolveAll(sDecline, true)
    assert(sDecline.players.p1.deck.length === deckBefore, "ドローしていない")
    assert(sDecline.players.p1.hand.includes(MS_COST3) && !sDecline.players.p1.field.spirits.some((x) => x.cardId === MS_COST3), "ドローしなければ召喚もできない（Q21661）")

    // e1: 山札1枚で2枚引けない場合 → 破棄も召喚もしない（Q21661）
    const sShort = game("sd53-008-e1-short")
    sShort.players.p1.deck = [VANILLA_RED]
    sShort.players.p1.hand = [ALLELUJAH, MS_COST3]
    sShort.players.p1.reserve = 6
    assert(handleAction(sShort, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "SD53-008 召喚（山札1枚）")
    assert(!sShort.players.p1.field.spirits.some((x) => x.cardId === MS_COST3), "2枚ドローできなければ後続は発揮しない（Q21661）")

    // e2: 合体中アタック時、本来のコスト5以下からブロックされない（実効コストが増えても不可 Q21662）、本来コスト6は可
    const s2 = game("sd53-008-e2")
    const host = put(s2, "p1", MS_COST3, 2)
    const brave = put(s2, "p1", ALLELUJAH, 0)
    attachBrave(s2, "p1", host, brave)
    const opp5 = put(s2, "p2", COST5_SP, 1) // 本来コスト5
    opp5.timedCostSetTo = 7 // 実効コストを7に上げても本来コストは5
    const opp6 = put(s2, "p2", COST6_SP, 1) // 本来コスト6
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }) === null, "SD53-008 合体アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "自分フラッシュパス")
    assert(validateBlock(s2, "p2", opp5.instanceId) !== null, "本来コスト5以下は実効コスト7でもブロック不可（Q21662）")
    assert(validateBlock(s2, "p2", opp6.instanceId) === null, "本来コスト6はブロック可能")
}

console.log("=== 5. SD53-009 刹那・F・セイエイ（e1・e2） ===")
{
    // e1: 召喚時発火＋任意召喚を断る場面
    const s = game("sd53-009-e1", true)
    s.players.p1.hand = [SETSUNA, MS_COST3]
    s.players.p1.reserve = 6
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "SD53-009 召喚")
    // 2枚ドローは実行し、破棄は実行、召喚だけスキップ
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.prompt.includes("召喚") && pc.optional) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "召喚だけ断る")
        } else if (pc.options && pc.options.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "オプション選択")
        } else if (pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "カード選択")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "スキップ")
        }
    }
    assert(s.players.p1.deck.length === deckBefore - 2, "2枚ドローした")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === MS_COST3), "召喚を断ったので場に出ていない")

    // e2: 合体中、ホストLv2以上の間、相手ターンでも青シンボル+1（Q21667）。Lv1は追加なし
    const s2 = game("sd53-009-e2")
    const host = put(s2, "p1", MS_EXIA, 1) // Lv1（コア1）
    const brave = put(s2, "p1", SETSUNA, 0) // シンボル0
    attachBrave(s2, "p1", host, brave)
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(host) === 1, "Lv1では追加されずシンボル1")
    host.cores = 2 // Lv2
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(host) === 2, "Lv2で青シンボル1つ追加されシンボル2")
    s2.turnPlayer = "p2"
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(host) === 2, "相手ターンでもLv2以上ならシンボル追加される（Q21667）")
}

console.log("=== 6. SD54-010 バナージ・リンクス（e1・e2） ===")
{
    // e1: 相手の効果で破壊・バウンスされるとき、手札の MS 1枚を破棄して疲労状態で残る
    const s = game("sd54-010-e1-destroy", true)
    const host = put(s, "p1", TEST_MS4, 2)
    const brave = put(s, "p1", BANAGHER, 0)
    attachBrave(s, "p1", host, brave)
    s.players.p1.hand = [MS_COST3]
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" }, { allowSuspend: true })
    resolveAll(s, false)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId) && host.isRested, "相手効果破壊でMS破棄して疲労状態で残る")
    assert(s.players.p1.trashCards.includes(MS_COST3), "手札のMSが破棄された")

    // バウンスでも残る
    const sB = game("sd54-010-e1-bounce", true)
    const hostB = put(sB, "p1", TEST_MS4, 2)
    const braveB = put(sB, "p1", BANAGHER, 0)
    attachBrave(sB, "p1", hostB, braveB)
    sB.players.p1.hand = [MS_COST3]
    resolveAction(sB, "p2", null, { type: "return", to: "hand", count: 1 }, hostB.instanceId)
    resolveAll(sB, false)
    assert(sB.players.p1.field.spirits.some((x) => x.instanceId === hostB.instanceId) && hostB.isRested, "相手効果バウンスでもMS破棄して疲労状態で残る")

    // 断った場面：残らず離れる
    const sSkip = game("sd54-010-e1-skip", true)
    const hostS = put(sSkip, "p1", TEST_MS4, 2)
    const braveS = put(sSkip, "p1", BANAGHER, 0)
    attachBrave(sSkip, "p1", hostS, braveS)
    sSkip.players.p1.hand = [MS_COST3]
    destroySpirit(sSkip, "p1", hostS.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" }, { allowSuspend: true })
    resolveAll(sSkip, true)
    assert(!sSkip.players.p1.field.spirits.some((x) => x.instanceId === hostS.instanceId), "任意を断れば破壊される")

    // 手札にMS以外しか無いときは残れない
    const sNoMs = game("sd54-010-e1-noms")
    const hostN = put(sNoMs, "p1", TEST_MS4, 2)
    const braveN = put(sNoMs, "p1", BANAGHER, 0)
    attachBrave(sNoMs, "p1", hostN, braveN)
    sNoMs.players.p1.hand = [VANILLA_RED]
    destroySpirit(sNoMs, "p1", hostN.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!sNoMs.players.p1.field.spirits.some((x) => x.instanceId === hostN.instanceId), "手札にMSが無ければ残れない")

    // 消滅時は残れない（Q21688）
    const sVanish = game("sd54-010-e1-vanish")
    const hostV = put(sVanish, "p1", TEST_MS4, 1)
    const braveV = put(sVanish, "p1", BANAGHER, 0)
    attachBrave(sVanish, "p1", hostV, braveV)
    sVanish.players.p1.hand = [MS_COST3]
    hostV.cores = 0
    destroySpirit(sVanish, "p1", hostV.instanceId, "deplete", { sourcePid: "p2", sourceType: "magic", vanishedByOpponent: true })
    assert(!sVanish.players.p1.field.spirits.some((x) => x.instanceId === hostV.instanceId), "消滅時は残れない（Q21688）")

    // e2: 合体中アタック時1枚ドロー
    const s2 = game("sd54-010-e2")
    const host2 = put(s2, "p1", TEST_MS4, 2)
    const brave2 = put(s2, "p1", BANAGHER, 0)
    attachBrave(s2, "p1", host2, brave2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "SD54-010 合体アタック")
    assert(s2.players.p1.hand.length === 1, "アタック時1枚ドロー")
}

console.log("=== 7. SD54-011 マリーダ・クルス（e1・e2） ===")
{
    // e1: トラッシュのコア1個を自身に置き、そうしたとき BP5000 以下1体破壊
    // e2: アタック時、合体込みコスト8以上（4+4=8）なら赤シンボル+1（Q21692）
    const s = game("sd54-011-ok", true)
    const host = put(s, "p1", TEST_MS4, 2) // コスト4 + マリーダ4 = 8
    const brave = put(s, "p1", MARIDA, 0) // シンボル0
    attachBrave(s, "p1", host, brave)
    s.players.p1.trashCores = 2
    const oppWeak = put(s, "p2", COST5_SP, 1) // BP3000 <= 5000
    const oppStrong = put(s, "p2", COST6_SP, 4) // BP9000 > 5000
    s.phase = "attack"
    assert(instanceSymbolCount(host) === 1, "アタック前はシンボル1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "SD54-011 合体アタック")
    assert(instanceSymbolCount(host) === 2, "合体込みコスト8以上でアタック中に赤シンボル+1（Q21692）")
    resolveAll(s, false)
    assert(host.cores === 3 && s.players.p1.trashCores === 1, "トラッシュからコア1個置いた")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "BP5000以下の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppStrong.instanceId), "BP9000は破壊されない")

    // e1 断った場面：コアを置かず破壊もしない
    const sSkip = game("sd54-011-skip", true)
    const hostS = put(sSkip, "p1", TEST_MS4, 2)
    const braveS = put(sSkip, "p1", MARIDA, 0)
    attachBrave(sSkip, "p1", hostS, braveS)
    sSkip.players.p1.trashCores = 2
    put(sSkip, "p2", COST5_SP, 1)
    sSkip.phase = "attack"
    assert(handleAction(sSkip, "p1", { type: "attack", instanceId: hostS.instanceId }) === null, "SD54-011 断る")
    resolveAll(sSkip, true)
    assert(hostS.cores === 2 && sSkip.players.p2.field.spirits.length === 1, "断ればコアを置かず破壊もしない")

    // e2 動かない：合体込みコスト7（3+4=7）ではシンボル追加されない
    const sLow = game("sd54-011-cost7")
    const hostL = put(sLow, "p1", MS_COST3, 2) // コスト3 + マリーダ4 = 7
    const braveL = put(sLow, "p1", MARIDA, 0)
    attachBrave(sLow, "p1", hostL, braveL)
    sLow.phase = "attack"
    assert(handleAction(sLow, "p1", { type: "attack", instanceId: hostL.instanceId }) === null, "コスト7合体アタック")
    assert(instanceSymbolCount(hostL) === 1, "コスト7では赤シンボルは追加されない")
}

CARD_DB.delete(TEST_MS4)
CARD_DB.delete(TEST_IMMUNE_DESTROY)
CARD_DB.delete(TEST_SAGA)

console.log("すべてのチェックに合格しました 🎉（part2168）")
