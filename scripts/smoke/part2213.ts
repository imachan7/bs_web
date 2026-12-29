// smoke パート2213（BS49-082・083・085：WSB-9 pierceGrant・WSB-10 coresProtected創界神/界放例外・WSB-12 attackRequiresCoreToll重複しない。Q20680〜Q20690・Q20695）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { costRemovalAllowedOn, costSpendableOn } from "../../shared/rules/coreGate"
import { attackTollTotal } from "../../shared/rules/constraints"
import { grandwalkerSkillPayableCores } from "../../shared/rules/grandwalker"
import { autoPayPlan } from "../../server/src/logic/EffectModules"
import { validateAttack, validateSummon } from "../../server/src/logic/RuleValidator"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

setCardLookup(getCard)

const C082 = "BS49-082" // 破城斧槍ランパートブレイカー
const C083 = "BS49-083" // 神龍甲笛バガヴァット・ギーター
const C085 = "BS49-085" // 荒波霊刃アラナミ

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const VANILLA_C5 = "BS01-021" // コスト5以上の汎用
const GW_BRAHMA = "SD48-X03" // 創界神ブラフマー（系統：創界神/インディーダ・【転神】持ち）
const GW_SUSANOO = "BS49-X10" // 創界神スサノヲ（【神技】持ち）
const JAGANNATH = "BS49-X04" // 神撃甲龍ジャガンナート（白・コスト6・甲竜・【界放：3】手札戻し）
const IMAJIN = "BS35-067" // 武龍魔神（異魔神ブレイヴ）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ

// テスト用カード（実在カードをベースに最小限の差分で作る）
const T_GW_ARES = "TEST-2213-ARES" // 創界神アレス（緑・創界神ネクサス・【神技】付き）
const T_EXHAUST_SP = "TEST-2213-EXHAUST" // 緑・コスト4・アタック時相手スピリット1体疲労
const T_HEAVY_EXHAUST_SP = "TEST-2213-HEAVY" // 緑・コスト4・アタック時相手スピリット1体重疲労
const T_OTHER_EXHAUST_SP = "TEST-2213-OTHER-EX" // 緑・コスト4・別の自分の疲労持ちスピリット
const T_ARMOR_GREEN = "TEST-2213-ARMOR-G" // 【装甲：緑】持ち
const T_HEAVY_ARMOR_GREEN = "TEST-2213-HARMOR-G" // 【重装甲：緑】持ち
const T_SUPER_ARMOR_GREEN = "TEST-2213-SARMOR-G" // 【超装甲：緑】持ち
const T_FULL_IMMUNE = "TEST-2213-IMMUNE" // 相手の効果を受けない
const T_HEAVY_ARMOR_WHITE = "TEST-2213-HARMOR-W" // 【重装甲：白】持ち
const T_SUPER_ARMOR_WHITE = "TEST-2213-SARMOR-W" // 【超装甲：白】持ち
const T_CANT_BOUNCE = "TEST-2213-CANT-BOUNCE" // 相手の効果で手札に戻らない
const T_STAY_ON_LEAVE = "TEST-2213-STAY" // 相手の効果でフィールドを離れるとき残る
const T_GW_INDRA_BOUNCE = "TEST-2213-GW-BOUNCE" // インディーダ創界神（手札戻し効果持ち）
const T_NON_KORYU_BOUNCE = "TEST-2213-NON-KORYU" // 甲竜でないスピリット（手札戻し効果持ち）
const T_ACCEL_BOUNCE = "TEST-2213-ACCEL-BOUNCE" // 甲竜・手札【アクセル】で相手スピリット1体手札戻し
const T_BURST_BOUNCE = "TEST-2213-BURST-BOUNCE" // 甲竜・バーストで相手スピリット1体手札戻し
const T_CHIRYU_C5 = "TEST-2213-CHIRYU" // 青・コスト5・系統「地竜」
const T_KAISHU_C5 = "TEST-2213-KAISHU" // 青・コスト5・系統「海首」
const T_NON_CHIRYU_C5 = "TEST-2213-NON-CHIRYU" // 青・コスト5・系統なし
const T_HEAVY_ARMOR_BLUE = "TEST-2213-HARMOR-B" // 【重装甲：青】持ち

function registerTestCards(): void {
    const baseSp = getCard(VANILLA)
    const baseGw = getCard(GW_SUSANOO)
    const baseBrahma = getCard(GW_BRAHMA)

    const mkSp = (cardId: string, patch: Partial<CardData>): CardData =>
        ({
            ...baseSp,
            cardId,
            name: cardId,
            cost: 5,
            colors: ["green"],
            family: [],
            levels: [{ level: 1, cores: 1, bp: 5000 }],
            effects: [],
            ...patch,
        }) as CardData

    CARD_DB.set(T_GW_ARES, {
        ...baseGw,
        cardId: T_GW_ARES,
        name: "創界神アレス",
        colors: ["green"],
        family: ["創界神", "ウル"],
    })
    CARD_DB.set(
        T_EXHAUST_SP,
        mkSp(T_EXHAUST_SP, {
            cost: 4,
            colors: ["green"],
            effects: [
                {
                    id: `${T_EXHAUST_SP}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [1],
                    optional: false,
                    action: { type: "exhaust", count: 1 },
                },
            ],
        }),
    )
    CARD_DB.set(
        T_HEAVY_EXHAUST_SP,
        mkSp(T_HEAVY_EXHAUST_SP, {
            cost: 4,
            colors: ["green"],
            effects: [
                {
                    id: `${T_HEAVY_EXHAUST_SP}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [1],
                    optional: false,
                    action: { type: "heavyExhaust", pierce: null, count: 1 },
                },
            ],
        }),
    )
    CARD_DB.set(
        T_OTHER_EXHAUST_SP,
        mkSp(T_OTHER_EXHAUST_SP, {
            cost: 4,
            colors: ["green"],
            effects: [
                {
                    id: `${T_OTHER_EXHAUST_SP}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [1],
                    optional: false,
                    action: { type: "exhaust", count: 1 },
                },
            ],
        }),
    )
    CARD_DB.set(
        T_ARMOR_GREEN,
        mkSp(T_ARMOR_GREEN, {
            colors: ["white"],
            effects: [{ id: `${T_ARMOR_GREEN}-e1`, kind: "keyword", keyword: "armor", levels: [1], colors: ["green"] }],
        }),
    )
    CARD_DB.set(
        T_HEAVY_ARMOR_GREEN,
        mkSp(T_HEAVY_ARMOR_GREEN, {
            colors: ["white"],
            effects: [{ id: `${T_HEAVY_ARMOR_GREEN}-e1`, kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["green"] }],
        }),
    )
    CARD_DB.set(
        T_SUPER_ARMOR_GREEN,
        mkSp(T_SUPER_ARMOR_GREEN, {
            colors: ["white"],
            effects: [{ id: `${T_SUPER_ARMOR_GREEN}-e1`, kind: "keyword", keyword: "superArmor", levels: [1], colors: ["green"] }],
        }),
    )
    CARD_DB.set(
        T_FULL_IMMUNE,
        mkSp(T_FULL_IMMUNE, {
            colors: ["white"],
            effects: [{ id: `${T_FULL_IMMUNE}-e1`, kind: "constraint", levels: [1], constraint: { type: "immuneToEffects", from: "opponent" } }],
        }),
    )
    CARD_DB.set(
        T_HEAVY_ARMOR_WHITE,
        mkSp(T_HEAVY_ARMOR_WHITE, {
            colors: ["white"],
            effects: [{ id: `${T_HEAVY_ARMOR_WHITE}-e1`, kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["white"] }],
        }),
    )
    CARD_DB.set(
        T_SUPER_ARMOR_WHITE,
        mkSp(T_SUPER_ARMOR_WHITE, {
            colors: ["white"],
            effects: [{ id: `${T_SUPER_ARMOR_WHITE}-e1`, kind: "keyword", keyword: "superArmor", levels: [1], colors: ["white"] }],
        }),
    )
    CARD_DB.set(
        T_CANT_BOUNCE,
        mkSp(T_CANT_BOUNCE, {
            colors: ["white"],
            effects: [{ id: `${T_CANT_BOUNCE}-e1`, kind: "immunityGrant", levels: [1], target: "self", against: "bounce" }],
        }),
    )
    CARD_DB.set(
        T_STAY_ON_LEAVE,
        mkSp(T_STAY_ON_LEAVE, {
            colors: ["white"],
            effects: [
                {
                    id: `${T_STAY_ON_LEAVE}-e1`,
                    kind: "reviveOnDestroy",
                    scope: "self",
                    levels: [1],
                    when: { byOpponentEffect: true },
                    alsoOnReturn: "leave",
                    revived: { rested: true },
                },
            ],
        }),
    )
    CARD_DB.set(T_GW_INDRA_BOUNCE, {
        ...baseBrahma,
        cardId: T_GW_INDRA_BOUNCE,
        name: "テスト創界神インディーダ",
        colors: ["white"],
        family: ["創界神", "インディーダ"],
        effects: [],
    })
    CARD_DB.set(
        T_NON_KORYU_BOUNCE,
        mkSp(T_NON_KORYU_BOUNCE, {
            colors: ["white"],
            family: ["機獣"],
            effects: [
                {
                    id: `${T_NON_KORYU_BOUNCE}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [1],
                    optional: false,
                    action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } },
                },
            ],
        }),
    )
    CARD_DB.set(
        T_ACCEL_BOUNCE,
        mkSp(T_ACCEL_BOUNCE, {
            colors: ["white"],
            family: ["甲竜"],
            effects: [
                {
                    id: `${T_ACCEL_BOUNCE}-e1`,
                    kind: "handActivated",
                    timing: "flash",
                    cost: { pay: 1, reduction: [] },
                    asSpiritEffect: true,
                    action: {
                        type: "sequence",
                        actions: [
                            { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } },
                            { type: "settleDerived" },
                            { type: "redirectUsedMagic", to: "tegamoto" },
                        ],
                    },
                },
            ],
        }),
    )
    CARD_DB.set(
        T_BURST_BOUNCE,
        mkSp(T_BURST_BOUNCE, {
            colors: ["white"],
            family: ["甲竜"],
            effects: [
                {
                    id: `${T_BURST_BOUNCE}-e1`,
                    kind: "burst",
                    event: "anySpiritAttacked",
                    action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } },
                },
            ],
        }),
    )
    CARD_DB.set(T_CHIRYU_C5, mkSp(T_CHIRYU_C5, { cost: 5, colors: ["blue"], family: ["地竜"] }))
    CARD_DB.set(T_KAISHU_C5, mkSp(T_KAISHU_C5, { cost: 5, colors: ["blue"], family: ["海首"] }))
    CARD_DB.set(T_NON_CHIRYU_C5, mkSp(T_NON_CHIRYU_C5, { cost: 5, colors: ["blue"], family: ["闘神"] }))
    CARD_DB.set(
        T_HEAVY_ARMOR_BLUE,
        mkSp(T_HEAVY_ARMOR_BLUE, {
            colors: ["white"],
            effects: [{ id: `${T_HEAVY_ARMOR_BLUE}-e1`, kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["blue"] }],
        }),
    )
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field.spirits.push(inst)
    return inst
}

function putGw(state: GameState, pid: PlayerId, cardId: string, cores = 4): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field.grandwalkers.push(inst)
    return inst
}

function combineBraveTo(state: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const brave = createInstance(braveCardId, state.turn, 0)
    brave.braveCombined = true
    state.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    return brave
}

function setupBoard(activePlayer: PlayerId = "p1", phase: GameState["phase"] = "attack"): GameState {
    const state = createGame("part2213", { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    state.turnPlayer = activePlayer
    state.phase = phase
    state.turn = 2
    state.interactiveTargets = false
    state.players.p1.field.spirits = []
    state.players.p2.field.spirits = []
    state.players.p1.field.grandwalkers = []
    state.players.p2.field.grandwalkers = []
    state.players.p1.field.combinedBraves = []
    state.players.p2.field.combinedBraves = []
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.reserve = 5
    state.players.p2.reserve = 5
    state.players.p1.deck = Array(20).fill(VANILLA)
    state.players.p2.deck = Array(20).fill(VANILLA)
    return state
}

registerTestCards()

// ══════════════════════════════════════════════════════════════
// 1. BS49-082 破城斧槍ランパートブレイカー
// ══════════════════════════════════════════════════════════════

// 1-1. BS49-082-e1 動く場面（疲労：装甲緑・完全耐性を貫通）
{
    const state = setupBoard("p1", "attack")
    const host = putSpirit(state, "p1", T_EXHAUST_SP, 2)
    combineBraveTo(state, "p1", host, C082)
    const oppArmor = putSpirit(state, "p2", T_ARMOR_GREEN, 2)
    const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `BS49-082-e1 疲労アタックが成立すること: ${err}`)
    assert(oppArmor.isRested, "BS49-082-e1: 【装甲：緑】を貫通して疲労する")

    const state2 = setupBoard("p1", "attack")
    const host2 = putSpirit(state2, "p1", T_EXHAUST_SP, 2)
    combineBraveTo(state2, "p1", host2, C082)
    const oppImmune = putSpirit(state2, "p2", T_FULL_IMMUNE, 2)
    const err2 = handleAction(state2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(err2 === null, `BS49-082-e1 完全耐性貫通アタックが成立すること: ${err2}`)
    assert(oppImmune.isRested, "BS49-082-e1: 完全耐性を貫通して疲労する")
}

// 1-2. BS49-082-e1 動く場面（重疲労：装甲緑を貫通）
{
    const state = setupBoard("p1", "attack")
    const host = putSpirit(state, "p1", T_HEAVY_EXHAUST_SP, 2)
    combineBraveTo(state, "p1", host, C082)
    const oppArmor = putSpirit(state, "p2", T_ARMOR_GREEN, 2)
    const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `BS49-082-e1 重疲労アタックが成立すること: ${err}`)
    assert(oppArmor.heavyRested === true, "BS49-082-e1: 【装甲：緑】を貫通して重疲労する")
}

// 1-3. BS49-082-e1 動かない場面（【重装甲：緑】・【超装甲：緑】は防ぐ）
{
    for (const armorId of [T_HEAVY_ARMOR_GREEN, T_SUPER_ARMOR_GREEN]) {
        const state = setupBoard("p1", "attack")
        const host = putSpirit(state, "p1", T_EXHAUST_SP, 2)
        combineBraveTo(state, "p1", host, C082)
        const opp = putSpirit(state, "p2", armorId, 2)
        const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
        assert(err === null, `BS49-082-e1 装甲防ぎアタックが成立すること: ${err}`)
        assert(!opp.isRested, `BS49-082-e1: ${armorId} は防げる`)
    }
}

// 1-4. BS49-082-e1 動かない場面（Q20681・Q20682：【転神】創界神と異魔神ブレイヴは対象外／他スピリットには効かない）
{
    const state = setupBoard("p1", "attack")
    const host = putSpirit(state, "p1", T_EXHAUST_SP, 2)
    combineBraveTo(state, "p1", host, C082)
    const oppGw = putGw(state, "p2", GW_BRAHMA, 4)
    oppGw.tenshin = { bp: 5000, until: "turn" }
    const oppImajin = createInstance(IMAJIN, state.turn, 2)
    state.players.p2.field.spirits.push(oppImajin)
    const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `BS49-082-e1 Q20681/Q20682 アタック成立: ${err}`)
    assert(!oppGw.isRested, "Q20681: 【転神】創界神ネクサスはスピリット対象の疲労効果で疲労できない")
    assert(!oppImajin.isRested, "Q20682: 異魔神ブレイヴは疲労できない")

    // 別の自分のスピリットの効果には効かない
    const state2 = setupBoard("p1", "attack")
    const host2 = putSpirit(state2, "p1", VANILLA_C5, 2)
    combineBraveTo(state2, "p1", host2, C082)
    const other = putSpirit(state2, "p1", T_OTHER_EXHAUST_SP, 2)
    const oppArmor = putSpirit(state2, "p2", T_ARMOR_GREEN, 2)
    const err2 = handleAction(state2, "p1", { type: "attack", instanceId: other.instanceId })
    assert(err2 === null, `他スピリットのアタック成立: ${err2}`)
    assert(!oppArmor.isRested, "BS49-082-e1: 合体先以外のスピリットの効果には貫通が付かない")
}

// 1-5. BS49-082-e2 動く場面（コア4個・自分のアタックステップ：コア入れ替え・コスト支払い・神技・効果除去を封じる／3か所一致）
{
    const state = setupBoard("p1", "attack")
    const ares = putGw(state, "p1", T_GW_ARES, 4)
    combineBraveTo(state, "p1", ares, C082)
    const ownSp = putSpirit(state, "p1", VANILLA, 3)
    const oppSp = putSpirit(state, "p2", VANILLA, 3)
    const oppGw = putGw(state, "p2", GW_SUSANOO, 4)
    state.players.p1.reserve = 0
    state.players.p2.reserve = 0
    state.players.p2.hand = [VANILLA] // コスト1・リザーブ0なのでスピリットから払うしかない

    // サーバーのコア入れ替え拒否（Q20683）
    const moveErrOwn = handleAction(state, "p1", { type: "moveCore", instanceId: ownSp.instanceId, direction: "remove" })
    assert(moveErrOwn !== null, "BS49-082-e2: コア4個・自分アタックステップでは自分スピリットからコア移動できない")
    const moveErrOpp = handleAction(state, "p2", { type: "moveCore", instanceId: oppSp.instanceId, direction: "remove" })
    assert(moveErrOpp !== null, "BS49-082-e2: 相手スピリットからもコア移動できない")

    // 画面の支払い候補（costRemovalAllowedOn / costSpendableOn）とAI（autoPayPlan）が一致（Q20683）
    assert(costRemovalAllowedOn(state, "p1", ownSp) === 0, "BS49-082-e2(画面): 自分スピリットからコスト支払い不可")
    assert(costSpendableOn(state, "p1", ownSp) === 0, "BS49-082-e2(画面): 自分スピリットの支払い可能コアは0")
    assert(costRemovalAllowedOn(state, "p2", oppSp) === 0, "BS49-082-e2(画面): 相手スピリットからコスト支払い不可")
    assert(autoPayPlan(state, "p2", 1, false, "lv1") === null, "BS49-082-e2(AI): リザーブ0・スピリット上のみでは支払い計画が立たない")
    assert(validateSummon(state, "p2", 0) !== null, "BS49-082-e2(サーバー): コスト支払いにスピリット上のコアを使えない")

    // 【神技】のコア支払いも止まる
    assert(grandwalkerSkillPayableCores(state, "p1", ares) === 0, "BS49-082-e2: 自分の創界神ネクサスの【神技】支払いコアは0")
    assert(grandwalkerSkillPayableCores(state, "p2", oppGw) === 0, "BS49-082-e2: 相手の創界神ネクサスの【神技】支払いコアは0")

    // 界放でない効果によるコア除去も止まる
    resolveAction(state, "p1", null, { type: "removeCores", from: ["field"], to: "reserve", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(oppSp.cores === 3, "BS49-082-e2: 界放でない効果では相手スピリットのコアを移動できない")
    resolveAction(state, "p1", null, { type: "takeGrandwalkerCores", pick: { side: "opponent" }, to: "void", count: 1, share: "one" })
    assert(oppGw.cores === 4, "BS49-082-e2: 界放でない効果では創界神ネクサスのコアを移動できない")
}

// 1-6. BS49-082-e2 例外（界放は通る・Q20684 重装甲緑スピリットは動かせる・Q20685 破壊時リザーブ・Q20686 ブレイヴ残し）
{
    // 界放は通る
    const state = setupBoard("p1", "attack")
    const ares = putGw(state, "p1", T_GW_ARES, 4)
    combineBraveTo(state, "p1", ares, C082)
    const whiteGw = putGw(state, "p1", T_GW_INDRA_BOUNCE, 4)
    const jaga = putSpirit(state, "p1", JAGANNATH, 2) // 【界放：3】白創界神からコア3個を自身に置く
    state.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const err = handleAction(state, "p1", { type: "attack", instanceId: jaga.instanceId })
    assert(err === null, `BS49-082-e2 界放アタック成立: ${err}`)
    assert(whiteGw.cores === 1 && jaga.cores >= 5, `BS49-082-e2: 「界放」を含む効果なら創界神ネクサスのコアを移動できる (gw=${whiteGw.cores}, sp=${jaga.cores})`)

    // Q20684: 相手の【重装甲：緑】スピリットのコアは動かせる
    const state2 = setupBoard("p1", "attack")
    const ares2 = putGw(state2, "p1", T_GW_ARES, 4)
    combineBraveTo(state2, "p1", ares2, C082)
    const oppHeavyG = putSpirit(state2, "p2", T_HEAVY_ARMOR_GREEN, 3)
    state2.players.p2.reserve = 0
    assert(costRemovalAllowedOn(state2, "p2", oppHeavyG) >= 1, "Q20684: 相手の【重装甲：緑】スピリットはコアを動かせる")
    assert(autoPayPlan(state2, "p2", 1, false, "lv1") !== null, "Q20684(AI): 【重装甲：緑】スピリットからコスト支払い計画が立つ")

    // Q20685 & Q20686: 破壊されたスピリットのコアは通常通りリザーブへ行き、ブレイヴを残すときリザーブから置ける
    const state3 = setupBoard("p1", "attack")
    const ares3 = putGw(state3, "p1", T_GW_ARES, 4)
    combineBraveTo(state3, "p1", ares3, C082)
    const oppHost = putSpirit(state3, "p2", VANILLA_C5, 3)
    combineBraveTo(state3, "p2", oppHost, NORMAL_BRAVE)
    state3.players.p2.reserve = 1
    resolveAction(state3, "p1", null, { type: "sequence", actions: [{ type: "destroy", count: 1 }, { type: "settleDerived" }] })
    // 破壊で3個リザーブへ行き、ブレイヴを残すために1個置かれる（計リザーブ = 1 + 3 - 1 = 3、場に残ったブレイヴ1体）
    assert(state3.players.p2.field.spirits.length === 1 && state3.players.p2.field.spirits[0]!.cardId === NORMAL_BRAVE, "Q20686: ブレイヴをリザーブからコアを置いて残せる")
    assert(state3.players.p2.reserve === 3, `Q20685: 破壊されたスピリットのコアは通常通りリザーブへ行く (reserve=${state3.players.p2.reserve})`)
}

// 1-7. BS49-082-e2 動かない場面（コア3個・相手のアタックステップ）
{
    // コア3個
    const state = setupBoard("p1", "attack")
    const ares = putGw(state, "p1", T_GW_ARES, 3)
    combineBraveTo(state, "p1", ares, C082)
    const ownSp = putSpirit(state, "p1", VANILLA, 3)
    assert(costRemovalAllowedOn(state, "p1", ownSp) >= 1, "BS49-082-e2: コア3個ならスピリットからコアを動かせる")
    assert(grandwalkerSkillPayableCores(state, "p1", ares) === 3, "BS49-082-e2: コア3個なら神技コアも払える")

    // 相手のアタックステップ
    const state2 = setupBoard("p2", "attack")
    const ares2 = putGw(state2, "p1", T_GW_ARES, 4)
    combineBraveTo(state2, "p1", ares2, C082)
    const oppSp = putSpirit(state2, "p2", VANILLA, 3)
    assert(costRemovalAllowedOn(state2, "p2", oppSp) >= 1, "BS49-082-e2: 相手のアタックステップではコアを動かせる")
}

// ══════════════════════════════════════════════════════════════
// 2. BS49-083 神龍甲笛バガヴァット・ギーター
// ══════════════════════════════════════════════════════════════

// 2-1. BS49-083-e1a / e1b 動く場面と Q20689（同ターンにアタック時→ブロック時は使えない）
{
    const state = setupBoard("p1", "attack")
    state.interactiveTargets = true
    const host = putSpirit(state, "p1", VANILLA_C5, 2)
    combineBraveTo(state, "p1", host, C083)
    const oppSp = putSpirit(state, "p2", VANILLA, 2)
    const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `BS49-083-e1a アタック成立: ${err}`)
    assert(state.pendingChoice?.kind === "option", "BS49-083-e1a: モード選択が出る")
    const pickErr = handleAction(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    assert(pickErr === null, `BS49-083-e1a モード1選択成立: ${pickErr}`)
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.hand.includes(oppSp.cardId), "BS49-083-e1a: 相手スピリットを手札に戻した")

    // Q20689: 同じターンにブロックしても、どちらも使えない
    host.isRested = false
    const coresBeforeBlock = host.cores
    state.pendingChoice = null
    fireTrigger(state, "p1", host, "onBlock")
    assert(state.pendingChoice === null, "Q20689: 同ターンのブロック時にはモード選択が出ない")
    assert(host.cores === coresBeforeBlock, "Q20689: 同ターンのブロック時にはコアも増えない")

    // 別ターンでブロック時モード2（ボイドからコア+1）
    const state2 = setupBoard("p2", "attack")
    state2.interactiveTargets = true
    const defender = putSpirit(state2, "p1", VANILLA_C5, 2)
    combineBraveTo(state2, "p1", defender, C083)
    const attacker = putSpirit(state2, "p2", VANILLA, 2)
    assert(handleAction(state2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック成立")
    assert(handleAction(state2, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(state2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const blkErr = handleAction(state2, "p1", { type: "block", instanceId: defender.instanceId })
    assert(blkErr === null, `BS49-083-e1b ブロック成立: ${blkErr}`)
    assert(state2.pendingChoice?.kind === "option", "BS49-083-e1b: ブロック時にモード選択が出る")
    const pick2Err = handleAction(state2, "p1", { type: "resolveChoice", option: state2.pendingChoice!.options![1]! })
    assert(pick2Err === null, `BS49-083-e1b モード2選択成立: ${pick2Err}`)
    assert(defender.cores === 3, `BS49-083-e1b: ボイドからコア1個が置かれた (cores=${defender.cores})`)
}

// 2-2. BS49-083-e2 動く場面（甲竜スピリット・合体先創界神は重装甲/超装甲/バウンス不可を貫通：Q20687）
{
    for (const targetId of [T_HEAVY_ARMOR_WHITE, T_SUPER_ARMOR_WHITE, T_CANT_BOUNCE]) {
        const state = setupBoard("p1", "attack")
        const gw = putGw(state, "p1", T_GW_INDRA_BOUNCE, 4)
        combineBraveTo(state, "p1", gw, C083)
        const koryu = putSpirit(state, "p1", JAGANNATH, 2)
        putSpirit(state, "p2", targetId, 2)
        const err = handleAction(state, "p1", { type: "attack", instanceId: koryu.instanceId })
        assert(err === null, `BS49-083-e2 甲竜アタック成立: ${err}`)
        assert(state.players.p2.field.spirits.length === 0, `Q20687: ${targetId} を貫通して手札に戻した`)
    }

    // 合体先創界神ネクサス自身の効果も貫通
    const state2 = setupBoard("p1", "main")
    const gw2 = putGw(state2, "p1", T_GW_INDRA_BOUNCE, 4)
    combineBraveTo(state2, "p1", gw2, C083)
    putSpirit(state2, "p2", T_HEAVY_ARMOR_WHITE, 2)
    resolveAction(state2, "p1", gw2, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(state2.players.p2.field.spirits.length === 0, "BS49-083-e2: 合体先創界神ネクサスの手札戻しも【重装甲：白】を貫通する")
}

// 2-3. BS49-083-e2 動かない場面（フィールドに残る効果は防げる・Q20690 アクセル/バーストには効かない・非甲竜には効かない）
{
    // フィールドに残る効果で残れる
    const state = setupBoard("p1", "attack")
    const gw = putGw(state, "p1", T_GW_INDRA_BOUNCE, 4)
    combineBraveTo(state, "p1", gw, C083)
    const koryu = putSpirit(state, "p1", JAGANNATH, 2)
    const stay = putSpirit(state, "p2", T_STAY_ON_LEAVE, 2)
    const err = handleAction(state, "p1", { type: "attack", instanceId: koryu.instanceId })
    assert(err === null, `BS49-083-e2 フィールド残し確認アタック成立: ${err}`)
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === stay.instanceId), "BS49-083-e2: 「フィールドに残る」効果では防げる")

    // 非甲竜スピリットには効かない
    const state2 = setupBoard("p1", "attack")
    const gw2 = putGw(state2, "p1", T_GW_INDRA_BOUNCE, 4)
    combineBraveTo(state2, "p1", gw2, C083)
    const nonKoryu = putSpirit(state2, "p1", T_NON_KORYU_BOUNCE, 2)
    putSpirit(state2, "p2", T_HEAVY_ARMOR_WHITE, 2)
    const err2 = handleAction(state2, "p1", { type: "attack", instanceId: nonKoryu.instanceId })
    assert(err2 === null, `非甲竜アタック成立: ${err2}`)
    assert(state2.players.p2.field.spirits.length === 1, "BS49-083-e2: 系統「甲竜」でない自分のスピリットには貫通が付かない")

    // Q20690: 手札から使う【アクセル】には効かない
    const state3 = setupBoard("p1", "attack")
    const gw3 = putGw(state3, "p1", T_GW_INDRA_BOUNCE, 4)
    combineBraveTo(state3, "p1", gw3, C083)
    const atk = putSpirit(state3, "p1", VANILLA, 2)
    putSpirit(state3, "p2", T_HEAVY_ARMOR_WHITE, 2)
    state3.players.p1.hand = [T_ACCEL_BOUNCE]
    assert(handleAction(state3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アクセル確認用アタック成立")
    assert(handleAction(state3, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const accErr = handleAction(state3, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${T_ACCEL_BOUNCE}-e1` })
    assert(accErr === null, `Q20690 アクセル使用成立: ${accErr}`)
    assert(state3.players.p2.field.spirits.length === 1, "Q20690: 手札から使う【アクセル】には貫通が付かない")

    // Q20690: バースト効果には効かない
    const state4 = setupBoard("p2", "attack")
    const gw4 = putGw(state4, "p1", T_GW_INDRA_BOUNCE, 4)
    combineBraveTo(state4, "p1", gw4, C083)
    placeBurst(state4, "p1", T_BURST_BOUNCE)
    const oppAtk = putSpirit(state4, "p2", T_HEAVY_ARMOR_WHITE, 2)
    assert(handleAction(state4, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "バースト誘発用アタック成立")
    assert(state4.players.p2.field.spirits.length === 1, "Q20690: バースト効果には貫通が付かない")
}

// ══════════════════════════════════════════════════════════════
// 3. BS49-085 荒波霊刃アラナミ
// ══════════════════════════════════════════════════════════════

// 3-1. BS49-085-e1a / e1b 動く場面（地竜・海首）と動かない場面（非該当系統・疲労済み創界神のみ・ターン1回）
{
    // 地竜でアタック時回復 + 同ターンブロック時は不可
    const state = setupBoard("p1", "attack")
    const host = putSpirit(state, "p1", T_CHIRYU_C5, 2)
    combineBraveTo(state, "p1", host, C085)
    const gw = putGw(state, "p1", GW_SUSANOO, 2)
    const err = handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `BS49-085-e1a 地竜アタック成立: ${err}`)
    assert(gw.isRested, "BS49-085-e1a: 自分の創界神ネクサスを疲労させた")
    assert(!host.isRested, "BS49-085-e1a: 地竜合体スピリットが回復した")

    // 同ターンブロック時はターン1回済みなので回復しない
    gw.isRested = false
    host.isRested = true
    fireTrigger(state, "p1", host, "onBlock")
    assert(host.isRested && !gw.isRested, "BS49-085-e1: 同じターンのブロック時は再使用できない")

    // 海首でブロック時回復
    const state2 = setupBoard("p2", "attack")
    const def = putSpirit(state2, "p1", T_KAISHU_C5, 2)
    combineBraveTo(state2, "p1", def, C085)
    const gw2 = putGw(state2, "p1", GW_SUSANOO, 2)
    const oppAtk = putSpirit(state2, "p2", VANILLA, 2)
    assert(handleAction(state2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "海首ブロック前アタック成立")
    assert(handleAction(state2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(state2, "p2", { type: "pass" }) === null, "p2パス")
    const blkErr = handleAction(state2, "p1", { type: "block", instanceId: def.instanceId })
    assert(blkErr === null, `BS49-085-e1b 海首ブロック成立: ${blkErr}`)
    assert(gw2.isRested && !def.isRested, "BS49-085-e1b: 海首合体スピリットがブロック時に回復した")

    // 動かない場面：地竜/海首でないスピリット
    const state3 = setupBoard("p1", "attack")
    const nonHost = putSpirit(state3, "p1", T_NON_CHIRYU_C5, 2)
    combineBraveTo(state3, "p1", nonHost, C085)
    const gw3 = putGw(state3, "p1", GW_SUSANOO, 2)
    assert(handleAction(state3, "p1", { type: "attack", instanceId: nonHost.instanceId }) === null, "非地竜海首アタック成立")
    assert(!gw3.isRested && nonHost.isRested, "BS49-085-e1: 地竜/海首でないスピリットには効かない")

    // 動かない場面：疲労している創界神ネクサスしか無い
    const state4 = setupBoard("p1", "attack")
    const host4 = putSpirit(state4, "p1", T_CHIRYU_C5, 2)
    combineBraveTo(state4, "p1", host4, C085)
    const gw4 = putGw(state4, "p1", GW_SUSANOO, 2)
    gw4.isRested = true
    assert(handleAction(state4, "p1", { type: "attack", instanceId: host4.instanceId }) === null, "疲労創界神のみアタック成立")
    assert(host4.isRested, "BS49-085-e1: 疲労している創界神ネクサスしか無ければ回復できない")
}

// 3-2. BS49-085-e2 動く場面（2枚並んでも1個・リザーブ0個でアタック不可・Q20695 耐性持ちでも必要・画面/AI一致）と動かない場面（自分アタックステップ）
{
    const state = setupBoard("p2", "attack")
    const gwA = putGw(state, "p1", GW_SUSANOO, 2)
    const gwB = putGw(state, "p1", GW_BRAHMA, 2)
    combineBraveTo(state, "p1", gwA, C085)
    combineBraveTo(state, "p1", gwB, C085)
    const oppSp = putSpirit(state, "p2", T_HEAVY_ARMOR_BLUE, 2) // Q20695: 【重装甲：青】持ち

    // 2枚並んでも代価は1個（画面の attackTollTotal）
    assert(attackTollTotal(state, "p2", oppSp) === 1, `BS49-085-e2: 2枚並んでも重複せず1個 (toll=${attackTollTotal(state, "p2", oppSp)})`)

    // リザーブ0個ならアタックできない（サーバー・AI一致・Q20695耐性でも免れない）
    state.players.p2.reserve = 0
    assert(validateAttack(state, "p2", oppSp.instanceId) !== null, "BS49-085-e2(サーバー): リザーブ0個では耐性持ちでもアタック不可")
    assert(!enumerateLegalMoves(state, "p2").some((m) => m.action.type === "attack"), "BS49-085-e2(AI): リザーブ0個ではアタック手が列挙されない")

    // リザーブ1個ならアタック成立し、1個だけトラッシュに置かれる
    state.players.p2.reserve = 1
    state.players.p2.trashCores = 0
    assert(enumerateLegalMoves(state, "p2").some((m) => m.action.type === "attack"), "BS49-085-e2(AI): リザーブ1個でアタック手が列挙される")
    const err = handleAction(state, "p2", { type: "attack", instanceId: oppSp.instanceId })
    assert(err === null, `BS49-085-e2 リザーブ1個でアタック成立: ${err}`)
    assert(state.players.p2.reserve === 0 && state.players.p2.trashCores === 1, `BS49-085-e2: 2枚並んでも1個だけトラッシュに置かれる (reserve=${state.players.p2.reserve}, trashCores=${state.players.p2.trashCores})`)

    // 動かない場面：自分のアタックステップでは代価は0
    const state2 = setupBoard("p1", "attack")
    const gwC = putGw(state2, "p1", GW_SUSANOO, 2)
    combineBraveTo(state2, "p1", gwC, C085)
    const ownSp = putSpirit(state2, "p1", VANILLA, 2)
    assert(attackTollTotal(state2, "p1", ownSp) === 0, "BS49-085-e2: 自分のアタックステップでは代価は0")
}

console.log("✅ part2213 通過")
