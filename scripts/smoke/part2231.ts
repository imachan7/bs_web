// smoke パート2231（BS48-035・044・068・RV012・SD48-006：「神話ブレイヴとの合体中」と combinedWithSagaBrave・ownBraves.sagaOnly。docs/design/WAVE1_SAGA_PLAN.md・SAGA_BRAVE.md・Q7720・Q25642・Q29236）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    fireSummonTrigger,
    fireTrigger,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { matchesTarget } from "../../shared/rules/targetFilter"
import { countEffectCounter } from "../../server/src/logic/effectCounters"
import { validateSummon } from "../../server/src/logic/RuleValidator"
import { hasBounceImmunity } from "../../shared/rules/immunity"
import { hasTimedUnblockable } from "../../shared/rules/constraints"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const VANILLA_2 = "BS01-004" // ゴラドン（赤・コスト2・バニラ・BP2000）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_TOTH = "BS47-X08" // 創界神トト（白・創界神ネクサス）
const IMMUNE_BURST = "BS43-071" // 選ばれし探索者アレックス（コスト6・耐性バースト）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ

const C035 = "BS48-035" // 甲羽騎士ツノゼイド
const C044 = "BS48-044" // 月輪機獣ムーン・グリズリー
const C068 = "BS48-068" // 聖刻騎兵エース・ヘジェウル
const CRV012 = "BS48-RV012" // スピニングソード
const CSD006 = "SD48-006" // 溶弾龍ジャティス・ワラム

// テスト用カード（実在のブレイヴを元に最小限の差分で作る）
const T_SAGA = "TEST-2197-SAGA"
const T_FAKE_SAGA = "TEST-2197-FAKE-SAGA" // 系統「神話」だけを持つ通常ブレイヴ（Q29236）
const T_GW_GREEN = "TEST-2197-GW-GREEN" // 緑の創界神ネクサス
const T_BUSO = "TEST-2197-BUSO" // 系統「武装」のスピリット
const T_BURST_C6 = "TEST-2197-BURST-C6" // コスト6・耐性なしバースト
const T_BURST_C5 = "TEST-2197-BURST-C5" // コスト5・耐性なしバースト

function registerTestCards(): void {
    const baseBrave = getCard(NORMAL_BRAVE)
    const { braveSlots: _unusedSlots, ...braveNoSlots } = baseBrave as typeof baseBrave & { braveSlots?: unknown }
    void _unusedSlots
    const sagaCard = {
        ...braveNoSlots,
        cardId: T_SAGA,
        name: "テスト神話ブレイヴ",
        cost: 4,
        family: ["神話"],
        braveKind: "saga" as const,
        braveCondition: { minCost: 0 },
        nexusBraveCondition: { side: "own" as const },
        effects: [],
    } as CardData
    const fakeSagaCard = {
        ...braveNoSlots,
        cardId: T_FAKE_SAGA,
        name: "テスト偽神話ブレイヴ",
        cost: 4,
        family: ["神話"],
        braveKind: "normal" as const,
        braveCondition: { minCost: 0 },
        effects: [],
    } as CardData
    const baseGw = getCard(GW_APOLLO)
    const greenGw: CardData = {
        ...baseGw,
        cardId: T_GW_GREEN,
        name: "テスト緑創界神",
        colors: ["green"],
        effects: [],
    }
    const baseVanilla = getCard(VANILLA)
    const busoCard: CardData = {
        ...baseVanilla,
        cardId: T_BUSO,
        name: "テスト武装スピリット",
        family: ["武装"],
        effects: [],
    }
    const burstC6: CardData = {
        ...baseVanilla,
        cardId: T_BURST_C6,
        name: "テストコスト6バースト",
        cost: 6,
        effects: [],
    }
    const burstC5: CardData = {
        ...baseVanilla,
        cardId: T_BURST_C5,
        name: "テストコスト5バースト",
        cost: 5,
        effects: [],
    }
    CARD_DB.set(T_SAGA, sagaCard)
    CARD_DB.set(T_FAKE_SAGA, fakeSagaCard)
    CARD_DB.set(T_GW_GREEN, greenGw)
    CARD_DB.set(T_BUSO, busoCard)
    CARD_DB.set(T_BURST_C6, burstC6)
    CARD_DB.set(T_BURST_C5, burstC5)
}
registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C035).name === "甲羽騎士ツノゼイド", "BS48-035")
    assert(getCard(C044).name === "月輪機獣ムーン・グリズリー", "BS48-044")
    assert(getCard(C068).name === "聖刻騎兵エース・ヘジェウル", "BS48-068")
    assert(getCard(CRV012).name === "スピニングソード", "BS48-RV012")
    assert(getCard(CSD006).name === "溶弾龍ジャティス・ワラム", "SD48-006")
    assert(getCard(GW_TOTH).name === "創界神トト", "創界神トト")
    assert(getCard(IMMUNE_BURST).name === "選ばれし探索者アレックス" && getCard(IMMUNE_BURST).cost === 6, "アレックス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachTestBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

console.log("=== 1. 共通部品: combinedWithSagaBrave と ownBraves.sagaOnly（Q29236） ===")
{
    const s = game("common")
    const spSaga = putSpirit(s, "p1", VANILLA, 1)
    attachTestBrave(s, "p1", spSaga, T_SAGA)
    const spNormal = putSpirit(s, "p1", VANILLA, 1)
    attachTestBrave(s, "p1", spNormal, NORMAL_BRAVE)
    const spFake = putSpirit(s, "p1", VANILLA, 1)
    attachTestBrave(s, "p1", spFake, T_FAKE_SAGA)

    assert(matchesTarget(s, "p1", spSaga, { combinedWithSagaBrave: true }) === true, "神話ブレイヴ合体中は true")
    assert(matchesTarget(s, "p1", spNormal, { combinedWithSagaBrave: true }) === false, "通常ブレイヴ合体中は false")
    assert(matchesTarget(s, "p1", spFake, { combinedWithSagaBrave: true }) === false, "系統「神話」だけの通常ブレイヴ合体中は false（Q29236）")

    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { sagaOnly: true } }) === 1, "合体中神話ブレイヴ1つを数える")

    const spStateSaga = putSpirit(s, "p1", T_SAGA, 1)
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { sagaOnly: true } }) === 2, "スピリット状態の神話ブレイヴも数える")

    const gw = putGw(s, "p1", GW_APOLLO, 1)
    attachTestBrave(s, "p1", gw, T_SAGA)
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { sagaOnly: true } }) === 3, "創界神ネクサスと合体中の神話ブレイヴも数える")
    assert(spStateSaga !== null, "unused guard")
}

console.log("=== 2. BS48-035 甲羽騎士ツノゼイド ===")
{
    // e1: 緑の創界神ネクサスが無ければこのスピリットにコア+1
    const s1 = game("035-e1-no-gw")
    const me1 = putSpirit(s1, "p1", C035, 1)
    fireSummonTrigger(s1, "p1", me1)
    assert(me1.cores === 2, "緑創界神なし→このスピリットにコア+1")

    // e1: 緑の創界神ネクサスがあるとき対話で創界神を選べる
    const s2 = game("035-e1-gw", true)
    const gw = putGw(s2, "p1", T_GW_GREEN, 0)
    const me2 = putSpirit(s2, "p1", C035, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.pendingChoice !== null, "035-e1: 緑創界神ありなら選択待ち")
    if (s2.pendingChoice && s2.pendingChoice.kind === "target") {
        const res = handleAction(s2, "p1", { type: "resolveChoice", instanceId: gw.instanceId })
        assert(res === null, "035-e1: resolveChoice 成立")
    }
    assert(gw.cores === 1, "緑創界神にコア+1")

    // e2: Lv2 神話ブレイヴ合体中 → 疲労＆ターンに1回回復、2回目は疲労のみ
    const s3 = game("035-e2-saga")
    const me3 = putSpirit(s3, "p1", C035, 3)
    attachTestBrave(s3, "p1", me3, T_SAGA)
    const foe1 = putSpirit(s3, "p2", VANILLA, 1)
    me3.isRested = true
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(foe1.isRested === true, "035-e2: 1回目で相手疲労")
    assert(!me3.isRested, "035-e2: 1回目で回復")

    const foe2 = putSpirit(s3, "p2", VANILLA, 1)
    me3.isRested = true
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(foe2.isRested === true, "035-e2: 2回目でも相手疲労は働く")
    assert(me3.isRested === true, "035-e2: 2回目は回復しない（ターンに1回）")

    // e2: 系統「神話」だけの通常ブレイヴ → 疲労のみ、回復しない
    const s4 = game("035-e2-fake")
    const me4 = putSpirit(s4, "p1", C035, 3)
    attachTestBrave(s4, "p1", me4, T_FAKE_SAGA)
    const foe4 = putSpirit(s4, "p2", VANILLA, 1)
    me4.isRested = true
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(foe4.isRested === true, "035-e2: 偽神話でも疲労")
    assert(me4.isRested === true, "035-e2: 偽神話では回復しない（Q29236）")
}

console.log("=== 3. BS48-044 月輪機獣ムーン・グリズリー ===")
{
    // e1: バースト無し → ブロックされない（Q7720）
    const s1 = game("044-e1-no-burst")
    const me1 = putSpirit(s1, "p1", C044, 1)
    me1.isRested = true
    fireTrigger(s1, "p1", me1, "onAttack")
    assert(me1.isRested === true, "044-e1: バースト無しは回復しない")
    assert(hasTimedUnblockable(s1, me1), "044-e1: バースト無しでブロックされない（Q7720）")

    // e1: バーストあり・破棄を選ぶ → 回復し、ブロックされないにならない
    const s2 = game("044-e1-discard", true)
    const me2 = putSpirit(s2, "p1", C044, 1)
    me2.isRested = true
    placeBurst(s2, "p2", T_BURST_C6)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.pendingChoice?.kind === "option", "044-e1: 破棄するか選択待ち")
    const r2 = handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(r2 === null, "044-e1: 破棄選択成立")
    assert(s2.players.p2.burst === null, "044-e1: バースト破棄成功")
    assert(!me2.isRested, "044-e1: 破棄成功で回復")
    assert(!hasTimedUnblockable(s2, me2), "044-e1: 破棄成功時はブロックされる")

    // e1: バーストあり・破棄しないを選ぶ → ブロックされない
    const s3 = game("044-e1-decline", true)
    const me3 = putSpirit(s3, "p1", C044, 1)
    me3.isRested = true
    placeBurst(s3, "p2", T_BURST_C6)
    fireTrigger(s3, "p1", me3, "onAttack")
    const r3 = handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
    assert(r3 === null, "044-e1: 破棄辞退選択成立")
    assert(s3.players.p2.burst === T_BURST_C6, "044-e1: 破棄辞退でバースト残る")
    assert(me3.isRested === true, "044-e1: 破棄辞退で回復しない")
    assert(hasTimedUnblockable(s3, me3), "044-e1: 破棄辞退でブロックされない")

    // e1: 耐性バースト（BS43-071）→ 破棄できず、回復せず、ブロックされない
    const s4 = game("044-e1-immune", true)
    const me4 = putSpirit(s4, "p1", C044, 1)
    me4.isRested = true
    placeBurst(s4, "p2", IMMUNE_BURST)
    fireTrigger(s4, "p1", me4, "onAttack")
    const r4 = handleAction(s4, "p1", { type: "resolveChoice", option: s4.pendingChoice!.options![0]! })
    assert(r4 === null, "044-e1: 耐性バースト破棄試行成立")
    assert(s4.players.p2.burst === IMMUNE_BURST, "044-e1: 耐性バーストは破棄されない")
    assert(me4.isRested === true, "044-e1: 耐性バーストでは回復しない")
    assert(hasTimedUnblockable(s4, me4), "044-e1: 耐性バーストでブロックされない")

    // e2/e3: 【合体中】Lv2 アタック時・ブロック時（神話ブレイヴのみ）
    const s5 = game("044-e2-e3")
    const gw5 = putGw(s5, "p1", GW_APOLLO, 0)
    const me5 = putSpirit(s5, "p1", C044, 2)
    attachTestBrave(s5, "p1", me5, T_SAGA)
    fireTrigger(s5, "p1", me5, "onAttack")
    assert(gw5.cores === 1, "044-e2: 神話ブレイヴ合体中アタック時で創界神+1")
    fireTrigger(s5, "p1", me5, "onBlock")
    assert(gw5.cores === 2, "044-e3: 神話ブレイヴ合体中ブロック時で創界神+1")

    const s6 = game("044-e2-e3-normal")
    const gw6 = putGw(s6, "p1", GW_APOLLO, 0)
    const me6 = putSpirit(s6, "p1", C044, 2)
    attachTestBrave(s6, "p1", me6, T_FAKE_SAGA)
    fireTrigger(s6, "p1", me6, "onAttack")
    fireTrigger(s6, "p1", me6, "onBlock")
    assert(gw6.cores === 0, "044-e2/e3: 偽神話ブレイヴでは創界神に置かれない（Q29236）")
}

console.log("=== 4. BS48-068 聖刻騎兵エース・ヘジェウル ===")
{
    // 召喚条件：自分の武装スピリット/アルティメット1体以上
    const s0 = game("068-cond")
    s0.phase = "main"
    s0.players.p1.hand = [C068]
    assert(validateSummon(s0, "p1", 0) !== null, "068: 武装0体では召喚不可")
    putSpirit(s0, "p1", T_BUSO, 1)
    assert(validateSummon(s0, "p1", 0) === null, "068: 武装1体で召喚可")

    // e1: 召喚時・相手創界神すべてから全コアをボイドへ・ゲーム中1回（辞退時は消費しない）
    const s1 = game("068-e1", true)
    const oppGw1 = putGw(s1, "p2", GW_APOLLO, 3)
    const oppGw2 = putGw(s1, "p2", GW_TOTH, 2)
    const me1 = putSpirit(s1, "p1", C068, 1)
    fireSummonTrigger(s1, "p1", me1)
    assert(s1.pendingChoice?.kind === "option", "068-e1: 任意確認待ち")
    const rDecl = handleAction(s1, "p1", { type: "resolveChoice" })
    assert(rDecl === null, "068-e1: 辞退選択成立")
    assert(oppGw1.cores === 3 && oppGw2.cores === 2, "068-e1: 辞退時はコア残る")

    // 2体目（辞退後）で使うとコア全除去
    const me2 = putSpirit(s1, "p1", C068, 1)
    fireSummonTrigger(s1, "p1", me2)
    assert(s1.pendingChoice?.kind === "option", "068-e1: 辞退後は再度確認が出る")
    const rAcc = handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(rAcc === null, "068-e1: 発動選択成立")
    assert(oppGw1.cores === 0 && oppGw2.cores === 0, "068-e1: 相手創界神すべてから全コア除去")

    // 3体目（使用後）は使えない
    oppGw1.cores = 2
    const me3 = putSpirit(s1, "p1", C068, 1)
    fireSummonTrigger(s1, "p1", me3)
    assert(s1.pendingChoice === null, "068-e1: 使用後は再発動しない（ゲーム中1回）")
    assert(oppGw1.cores === 2, "068-e1: 3体目でコア減らない")

    // e2: Lv4 アタック時（創界神トトに+1、無ければブロックされないだけ働く）
    const s2 = game("068-e2")
    const toth = putGw(s2, "p1", GW_TOTH, 0)
    const apollo = putGw(s2, "p1", GW_APOLLO, 0)
    const me4 = putSpirit(s2, "p1", C068, 2)
    attachTestBrave(s2, "p1", me4, T_SAGA)
    fireTrigger(s2, "p1", me4, "onAttack")
    assert(toth.cores === 1, "068-e2: 創界神トトに+1")
    assert(apollo.cores === 0, "068-e2: トト以外の創界神には置かれない")
    assert(hasTimedUnblockable(s2, me4), "068-e2: 神話ブレイヴ合体中でブロックされない")

    const s3 = game("068-e2-no-toth")
    const me5 = putSpirit(s3, "p1", C068, 2)
    attachTestBrave(s3, "p1", me5, T_SAGA)
    fireTrigger(s3, "p1", me5, "onAttack")
    assert(hasTimedUnblockable(s3, me5), "068-e2: トト無しでもブロックされない")
}

console.log("=== 5. BS48-RV012 スピニングソード ===")
{
    const cast = (s: GameState) => {
        const eff = getCard(CRV012).effects[0]
        if (!eff || eff.kind !== "magic") return
        resolveAction(s, "p1", null, eff.action, undefined, getCard(CRV012).colors, "magic")
    }

    // コスト6バースト + 神話ブレイヴあり → 6枚破棄＋バースト破棄
    const s1 = game("rv012-c6-saga")
    const host1 = putSpirit(s1, "p1", VANILLA, 1)
    attachTestBrave(s1, "p1", host1, T_SAGA)
    placeBurst(s1, "p2", T_BURST_C6)
    const deckBefore1 = s1.players.p2.deck.length
    cast(s1)
    assert(deckBefore1 - s1.players.p2.deck.length === 6, "RV012: コスト6バーストでデッキ6枚破棄")
    assert(s1.players.p2.burst === null, "RV012: 神話ブレイヴあり＆コスト6でバースト破棄")

    // コスト6バースト + 偽神話ブレイヴのみ → 6枚破棄、バースト残る
    const s2 = game("rv012-c6-fake")
    const host2 = putSpirit(s2, "p1", VANILLA, 1)
    attachTestBrave(s2, "p1", host2, T_FAKE_SAGA)
    placeBurst(s2, "p2", T_BURST_C6)
    const deckBefore2 = s2.players.p2.deck.length
    cast(s2)
    assert(deckBefore2 - s2.players.p2.deck.length === 6, "RV012: 偽神話でもデッキ6枚破棄")
    assert(s2.players.p2.burst === T_BURST_C6, "RV012: 偽神話ではバースト破棄されない（Q29236）")

    // コスト5バースト + 神話ブレイヴあり → 5枚破棄、バースト残る
    const s3 = game("rv012-c5-saga")
    const host3 = putSpirit(s3, "p1", VANILLA, 1)
    attachTestBrave(s3, "p1", host3, T_SAGA)
    placeBurst(s3, "p2", T_BURST_C5)
    const deckBefore3 = s3.players.p2.deck.length
    cast(s3)
    assert(deckBefore3 - s3.players.p2.deck.length === 5, "RV012: コスト5バーストでデッキ5枚破棄")
    assert(s3.players.p2.burst === T_BURST_C5, "RV012: コスト5はバースト破棄されない")

    // 耐性バースト（BS43-071）→ Q25642: デッキ破棄0枚・バースト残る
    const s4 = game("rv012-immune")
    const host4 = putSpirit(s4, "p1", VANILLA, 1)
    attachTestBrave(s4, "p1", host4, T_SAGA)
    placeBurst(s4, "p2", IMMUNE_BURST)
    const deckBefore4 = s4.players.p2.deck.length
    cast(s4)
    assert(deckBefore4 - s4.players.p2.deck.length === 0, "RV012: 耐性バーストではデッキ破棄不可（Q25642）")
    assert(s4.players.p2.burst === IMMUNE_BURST, "RV012: 耐性バーストは破棄されない")

    // oncePerTurnByName の確認
    const rvEff = getCard(CRV012).effects[0]
    assert(rvEff?.kind === "magic" && rvEff.oncePerTurnByName === true, "RV012: oncePerTurnByName")
}

console.log("=== 6. SD48-006 溶弾龍ジャティス・ワラム ===")
{
    // e1: BP4000以下の相手のスピリット/アルティメット1体を破壊
    const s1 = game("sd006-e1")
    const me1 = putSpirit(s1, "p1", CSD006, 1)
    const foeLow = putSpirit(s1, "p2", VANILLA_2, 1)
    fireTrigger(s1, "p1", me1, "onAttack")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === foeLow.instanceId), "SD48-006-e1: BP4000以下を破壊")

    // e2: Lv2 神話ブレイヴ合体中の自分のスピリットは相手効果で手札/デッキに戻らない
    const s2 = game("sd006-e2")
    putSpirit(s2, "p1", CSD006, 2)
    const spSaga = putSpirit(s2, "p1", VANILLA, 1)
    attachTestBrave(s2, "p1", spSaga, T_SAGA)
    const spFake = putSpirit(s2, "p1", VANILLA, 1)
    attachTestBrave(s2, "p1", spFake, T_FAKE_SAGA)
    assert(hasBounceImmunity(s2, "p1", spSaga, "magic", "hand") === true, "SD48-006-e2: 神話ブレイヴ合体中は手札戻し耐性")
    assert(hasBounceImmunity(s2, "p1", spSaga, "magic", "deck") === true, "SD48-006-e2: 神話ブレイヴ合体中はデッキ戻し耐性")
    assert(hasBounceImmunity(s2, "p1", spFake, "magic", "hand") === false, "SD48-006-e2: 偽神話ブレイヴ合体中は防がない（Q29236）")
}

console.log("すべてのチェックに合格しました 🎉（part2231）")
