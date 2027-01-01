// smoke パート2175（【転神】2段目：いる・ある・〜したときに数える／召喚条件／発生源の種別／Q1185／Q28727。
// docs/design/SAGA_BRAVE.md §3・Q1176・Q1182・Q1183・Q1185・Q28727・Q29456・Q30228）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    resolveAction,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { validateAttack, validateBlock } from "../../server/src/logic/RuleValidator"
import { countEffectCounter } from "../../server/src/logic/effectCounters"
import { setCardLookup } from "../../shared/cardDb"
import { checkAuraCondition, countedSpirits, ownFieldOnlyColor } from "../../shared/rules"
import { magicConditionFailure } from "../../shared/magicCondition"
import { summonConditionMet } from "../../shared/rules/summonGate"
import { canBlock } from "../../shared/block"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_ULT = "BS24-058" // 【召喚条件：自分の赤スピリット1体以上】
const MEJED = "BS46-023" // 謎神メジェド（召喚時：同名創界神1つ残して破壊）
const HERA = "BS46-X10" // 創界神ヘラ（【神技】：手札のスピリット破棄して召喚時効果を発揮）
const TOLL_SPIRIT = "CB07-016" // Lv2：相手はアタック/ブロックするスピリットのコア1個をトラッシュに置かなければアタック/ブロックできない

const TEST_GW_RED = "TEST-TENSHIN2-GW-RED"
const TEST_GW_BLUE = "TEST-TENSHIN2-GW-BLUE"
const TEST_REACT_NEXUS = "TEST-TENSHIN2-REACT"
const TEST_IMMUNE_SPIRIT = "TEST-TENSHIN2-IMM-SPIRIT"
const TEST_IMMUNE_NEXUS = "TEST-TENSHIN2-IMM-NEXUS"

const TEST_IDS = [TEST_GW_RED, TEST_GW_BLUE, TEST_REACT_NEXUS, TEST_IMMUNE_SPIRIT, TEST_IMMUNE_NEXUS]

function makeGw(cardId: string, name: string, color: "red" | "blue"): CardData {
    const gwBase = getCard("BS44-X07")
    if (gwBase.type !== "nexus" || gwBase.nexusKind !== "grandwalker") {
        throw new Error("BS44-X07 is not a grandwalker")
    }
    return {
        ...gwBase,
        cardId,
        name,
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [color],
        effect: "【転神：1】テスト用創界神",
        effects: [
            {
                id: `${cardId}-e1`,
                kind: "activated",
                keyword: "tenshin",
                timing: "flash",
                levels: [1],
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "tenshin", bp: 5000, until: "turn" },
                },
            },
        ],
    }
}

function registerTestCards(): void {
    const base = getCard(VANILLA)
    const nexusBase = getCard("BS01-098") // 燃えさかる戦場（通常ネクサス。種類をネクサスに合わせる）
    CARD_DB.set(TEST_GW_RED, makeGw(TEST_GW_RED, "テスト転神赤", "red"))
    CARD_DB.set(TEST_GW_BLUE, makeGw(TEST_GW_BLUE, "テスト転神青", "blue"))
    CARD_DB.set(TEST_REACT_NEXUS, {
        ...nexusBase,
        cardId: TEST_REACT_NEXUS,
        name: "テスト反応ネクサス",
        colors: ["red"],
        cost: 3,
        reduction: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        effects: [
            {
                id: `${TEST_REACT_NEXUS}-e1`,
                kind: "fieldEvent",
                event: "anySpiritAttacked",
                subjectSide: "own",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
            {
                id: `${TEST_REACT_NEXUS}-e2`,
                kind: "fieldEvent",
                event: "ownSpiritDeclaredBlock",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    })
    CARD_DB.set(TEST_IMMUNE_SPIRIT, {
        ...base,
        cardId: TEST_IMMUNE_SPIRIT,
        name: "テストスピリット耐性",
        colors: ["white"],
        cost: 3,
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${TEST_IMMUNE_SPIRIT}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: "spirit" },
            },
        ],
    })
    CARD_DB.set(TEST_IMMUNE_NEXUS, {
        ...base,
        cardId: TEST_IMMUNE_NEXUS,
        name: "テストネクサス耐性",
        colors: ["white"],
        cost: 3,
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${TEST_IMMUNE_NEXUS}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: "nexus" },
            },
        ],
    })
}

function cleanupTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

function makeInst(state: GameState, cardId: string, cores = 1) {
    return createInstance(cardId, state.turn, cores)
}

function setupAttackState(turnPlayer: PlayerId = "p1"): GameState {
    const state = createGame("1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    state.turn = 2
    state.turnPlayer = turnPlayer
    state.priorityPlayer = turnPlayer
    state.phase = "attack"
    state.battle = null
    state.isFlashTiming = false
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.field.spirits = []
    state.players.p2.field.spirits = []
    state.players.p1.field.grandwalkers = []
    state.players.p2.field.grandwalkers = []
    return state
}

function passBothFlashes(state: GameState): void {
    for (let i = 0; i < 4 && state.isFlashTiming && state.battle; i++) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパス失敗: ${err}`)
    }
}

export function run(): void {
    registerTestCards()
    try {
        // 1. 「自分のスピリットがいるとき」等の条件＋系統維持（Q1176・Q30228）
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_RED, 2)
            state.players.p1.field.grandwalkers.push(gw)

            // 未転神では「自分のスピリットがいる」条件は満たさない
            assert(countedSpirits(state.players.p1).length === 0, "未転神は countedSpirits に入らない")
            assert(magicConditionFailure(state, "p1", { ownSpiritCountAtLeast: 1 }) !== null, "未転神は ownSpiritCountAtLeast:1 を満たさない")
            assert(!checkAuraCondition(state, "p1", { hasOwnColorSpirit: "red" }), "未転神は hasOwnColorSpirit:red を満たさない")
            assert(countEffectCounter(state, "p1", "p2", null, { ownFamily: "創界神" }) === 0, "未転神は ownFamily スピリット数に入らない")
            assert(!ownFieldOnlyColor(state, "p1", "red", true), "未転神は spiritsOnly の色条件を満たさない")
            // ただし創界神ネクサスとしての条件は未転神でも満たす
            assert(checkAuraCondition(state, "p1", { ownNexusAtLeast: 1 }), "未転神でも ownNexusAtLeast:1 は満たす")

            // 【転神】中ならスピリット0体でも条件を満たし、系統もカード記載のまま維持される（Q30228）
            gw.tenshin = { bp: 5000, until: "turn" }
            assert(countedSpirits(state.players.p1).length === 1, "転神中は countedSpirits に入る")
            assert(magicConditionFailure(state, "p1", { ownSpiritCountAtLeast: 1 }) === null, "転神中は ownSpiritCountAtLeast:1 を満たす")
            assert(magicConditionFailure(state, "p1", { ownFieldHasColorSpirits: ["red"] }) === null, "転神中は ownFieldHasColorSpirits:red を満たす")
            assert(checkAuraCondition(state, "p1", { hasOwnColorSpirit: "red" }), "転神中は hasOwnColorSpirit:red を満たす")
            assert(checkAuraCondition(state, "p1", { ownFamilyCountAtLeast: { family: "創界神", count: 1 } }), "転神中も系統「創界神」を保持（Q30228）")
            assert(countEffectCounter(state, "p1", "p2", null, { ownFamily: "創界神" }) === 1, "転神中は ownFamily スピリット数に数えられる（Q30228）")
            assert(ownFieldOnlyColor(state, "p1", "red", true), "転神中は spiritsOnly の色条件を満たす")
            assert(checkAuraCondition(state, "p1", { ownNexusAtLeast: 1 }), "転神中も ownNexusAtLeast:1 を満たす（Q1176）")
        }

        // 2. 《召喚条件：自分の赤スピリット1体以上》（Q29456）
        {
            const state = setupAttackState("p1")
            const redUlt = getCard(RED_ULT)
            const gwRed = makeInst(state, TEST_GW_RED, 2)
            state.players.p1.field.grandwalkers.push(gwRed)

            assert(!summonConditionMet(state, "p1", redUlt), "未転神の赤創界神だけでは赤スピリット召喚条件を満たさない")

            gwRed.tenshin = { bp: 5000, until: "turn" }
            assert(summonConditionMet(state, "p1", redUlt), "転神中の赤創界神1体で《召喚条件：自分の赤スピリット1体以上》を満たす（Q29456）")

            // 青の転神創界神だけでは赤スピリット召喚条件を満たさない
            state.players.p1.field.grandwalkers = []
            const gwBlue = makeInst(state, TEST_GW_BLUE, 2)
            gwBlue.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gwBlue)
            assert(!summonConditionMet(state, "p1", redUlt), "転神中の青創界神では赤スピリット召喚条件を満たさない（Q29456）")
        }

        // 3. 反応：「自分のスピリットがアタック／ブロックしたとき」が1回だけ出る（Q1176）
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_RED, 1)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gw)
            state.players.p1.field.nexuses.push(makeInst(state, TEST_REACT_NEXUS, 0))
            const handBefore = state.players.p1.hand.length

            assert(handleAction(state, "p1", { type: "attack", instanceId: gw.instanceId }) === null, "転神アタック成立")
            assert(state.players.p1.hand.length === handBefore + 1, "転神アタックで ownSpiritAttacked が1回だけ発火する（Q1176）")
            passBothFlashes(state)
            assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け成立")

            // ブロック側：p2 が転神創界神でブロックすると p2 の ownSpiritDeclaredBlock が1回だけ発火する
            const p1Sp = makeInst(state, VANILLA, 1)
            state.players.p1.field[fieldZoneOf(p1Sp.cardId)].push(p1Sp)
            const gw2 = makeInst(state, TEST_GW_RED, 1)
            gw2.tenshin = { bp: 5000, until: "turn" }
            state.players.p2.field.grandwalkers.push(gw2)
            state.players.p2.field.nexuses.push(makeInst(state, TEST_REACT_NEXUS, 0))
            const p2HandBefore = state.players.p2.hand.length

            assert(handleAction(state, "p1", { type: "attack", instanceId: p1Sp.instanceId }) === null, "通常アタック成立")
            passBothFlashes(state)
            assert(handleAction(state, "p2", { type: "block", instanceId: gw2.instanceId }) === null, "転神ブロック成立")
            assert(state.players.p2.hand.length === p2HandBefore + 1, "転神ブロックで ownSpiritDeclaredBlock が1回だけ発火する（Q1176）")
        }

        // 4. 発生源の種類：【転神】中の創界神ネクサスが発揮する効果はスピリット効果でもネクサス効果でもある（Q1182・Q1183）
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_RED, 2)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gw)

            const immSpirit = makeInst(state, TEST_IMMUNE_SPIRIT, 1)
            const immNexus = makeInst(state, TEST_IMMUNE_NEXUS, 1)
            const plain = makeInst(state, VANILLA, 1)
            state.players.p2.field.spirits.push(immSpirit, immNexus, plain)

            // 転神中の創界神ネクサスの効果（sourceType: "nexus"）で全破壊すると、
            // 「スピリットの効果を受けない」「ネクサスの効果を受けない」どちらも残り、無耐性だけ破壊される
            resolveAction(state, "p1", gw, { type: "destroy", all: true }, undefined, ["red"], "nexus", undefined, undefined, gw.cardId, undefined, undefined, gw.instanceId)
            assert(state.players.p2.field.spirits.some((s) => s.instanceId === immSpirit.instanceId), "転神中の効果はスピリット耐性で防がれる（Q1182・Q1183）")
            assert(state.players.p2.field.spirits.some((s) => s.instanceId === immNexus.instanceId), "転神中の効果はネクサス耐性で防がれる（Q1182・Q1183）")
            assert(!state.players.p2.field.spirits.some((s) => s.instanceId === plain.instanceId), "耐性のない相手には当たる")

            // 未転神ならネクサス効果なので、スピリット耐性はすり抜けて破壊する
            delete gw.tenshin
            resolveAction(state, "p1", gw, { type: "destroy", all: true }, undefined, ["red"], "nexus", undefined, undefined, gw.cardId, undefined, undefined, gw.instanceId)
            assert(!state.players.p2.field.spirits.some((s) => s.instanceId === immSpirit.instanceId), "未転神の創界神効果はスピリット耐性をすり抜ける")
            assert(state.players.p2.field.spirits.some((s) => s.instanceId === immNexus.instanceId), "未転神の創界神効果はネクサス耐性で防がれる")
        }

        // 5. Q1185：スピリットの効果（謎神メジェド）では転神創界神を破壊できない／創界神ヘラの【神技】経由なら破壊できる
        {
            const state = setupAttackState("p1")
            const gwTenshin = makeInst(state, TEST_GW_RED, 2)
            gwTenshin.tenshin = { bp: 5000, until: "turn" }
            const gwNormal = makeInst(state, TEST_GW_RED, 2)
            // gwNormal を先頭にして自動選択で gwNormal が残り、gwTenshin が破壊対象になるようにする
            state.players.p2.field.grandwalkers.push(gwNormal, gwTenshin)

            const mejed = makeInst(state, MEJED, 1)
            state.players.p1.field[fieldZoneOf(mejed.cardId)].push(mejed)
            const mejedAction = { type: "destroyGrandwalker" as const, side: "any" as const, keepPerName: 1, optional: false }

            // 謎神メジェド（スピリットの効果）では転神中の創界神は破壊されない
            resolveAction(state, "p1", mejed, mejedAction, undefined, ["purple"], "spirit", undefined, undefined, MEJED, undefined, undefined, mejed.instanceId)
            assert(state.players.p2.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "スピリット効果（メジェド）では転神創界神を破壊できない（Q1185）")

            // 逆に転神側を残して未転神側を破壊対象にすれば、未転神側は通常どおり破壊される
            state.players.p2.field.grandwalkers = [gwTenshin, gwNormal]
            resolveAction(state, "p1", mejed, mejedAction, undefined, ["purple"], "spirit", undefined, undefined, MEJED, undefined, undefined, mejed.instanceId)
            assert(state.players.p2.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "残した転神創界神は場にある")
            assert(!state.players.p2.field.grandwalkers.some((g) => g.instanceId === gwNormal.instanceId), "未転神の創界神はスピリット効果で破壊される")

            // 創界神ヘラの【神技】（discardAndFireSummonAsSkill）経由なら転神中の創界神も破壊できる
            const gwNormal2 = makeInst(state, TEST_GW_RED, 2)
            state.players.p2.field.grandwalkers = [gwNormal2, gwTenshin]
            const hera = makeInst(state, HERA, 4)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.hand.push(MEJED)
            resolveAction(
                state,
                "p1",
                hera,
                { type: "discardAndFireSummonAsSkill", pick: { cardType: "spirit", family: "呪鬼" } },
                undefined,
                [],
                "nexus",
                undefined,
                undefined,
                HERA,
                undefined,
                undefined,
                hera.instanceId,
                "grandwalkerSkill",
            )
            assert(!state.players.p2.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "創界神の【神技】経由なら転神創界神も破壊できる（Q1185）")
        }

        // 6. Q28727：「アタック/ブロックするスピリットのコア1個をトラッシュに置かなければアタック/ブロックできない」とき転神創界神は不可
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_RED, 3)
            gw.tenshin = { bp: 5000, until: "turn" }
            const normalSp = makeInst(state, VANILLA, 2)
            state.players.p1.field.grandwalkers.push(gw)
            state.players.p1.field[fieldZoneOf(normalSp.cardId)].push(normalSp)

            // 相手場に CB07-016 Lv2（コア3個）がいる
            const toll = makeInst(state, TOLL_SPIRIT, 3)
            state.players.p2.field[fieldZoneOf(toll.cardId)].push(toll)

            assert(validateAttack(state, "p1", gw.instanceId) !== null, "コア代償効果がある間、コアがあっても転神創界神はアタックできない（Q28727）")
            assert(validateAttack(state, "p1", normalSp.instanceId) === null, "通常スピリットはコアを払ってアタックできる")

            // ブロック側：p2 が転神創界神（コア3個）でブロックしようとしても不可
            const gw2 = makeInst(state, TEST_GW_RED, 3)
            gw2.tenshin = { bp: 5000, until: "turn" }
            const normalSp2 = makeInst(state, VANILLA, 2)
            state.players.p2.field.grandwalkers.push(gw2)
            state.players.p2.field[fieldZoneOf(normalSp2.cardId)].push(normalSp2)
            // p1 場にも CB07-016 Lv2 を置いて p2 にブロック代償を掛ける
            state.players.p1.field.spirits.push(makeInst(state, TOLL_SPIRIT, 3))

            assert(handleAction(state, "p1", { type: "attack", instanceId: normalSp.instanceId }) === null, "通常スピリットのアタック成立")
            passBothFlashes(state)
            assert(canBlock(state, "p2", gw2, "p1", normalSp) !== null, "shared canBlock: 転神創界神はコア代償効果でブロック不可（Q28727）")
            assert(validateBlock(state, "p2", gw2.instanceId) !== null, "server validateBlock: 転神創界神はコア代償効果でブロック不可（Q28727）")
            assert(canBlock(state, "p2", normalSp2, "p1", normalSp) === null, "通常スピリットはブロックできる")
        }

        console.log("part2175: 【転神】2段目 OK")
    } finally {
        cleanupTestCards()
    }
}

run()
