// smoke パート2169（【転神】1段目：印・戦う処理・BP比べ・寿命・対象外・noRefresh・候補一致。docs/design/SAGA_BRAVE.md §3・Q1170〜Q1193・Q1469・Q8052・Q23032）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { validateActivateAbility, validateAttack, validateBlock, validateTakeLife } from "../../server/src/logic/RuleValidator"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { setCardLookup } from "../../shared/cardDb"
import { activatableAbilities, combatants, findCombatant, isTenshin } from "../../shared/rules"
import { canBlock } from "../../shared/block"
import { braveCombineCandidates } from "../../shared/summon"
import { kourinCheck } from "../../shared/rules/kourin"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ
const KOURIN_CARD = "BS40-X01" // 《煌臨》持ちスピリット

const TEST_GW_TURN = "TEST-TENSHIN-TURN"
const TEST_GW_BATTLE = "TEST-TENSHIN-BATTLE"
const TEST_GW_NOREFRESH = "TEST-TENSHIN-NOREFRESH"
const TEST_GW_OPP = "TEST-TENSHIN-OPP"
const TEST_SPIRIT_BP = "TEST-TENSHIN-SPIRIT-BP"
const TEST_SPIRIT_CLASH = "TEST-TENSHIN-CLASH"

const TEST_IDS = [TEST_GW_TURN, TEST_GW_BATTLE, TEST_GW_NOREFRESH, TEST_GW_OPP, TEST_SPIRIT_BP, TEST_SPIRIT_CLASH]

function makeGw(cardId: string, name: string, bp: number, until: "turn" | "battle", cost: number, opts?: { noRefresh?: true; oncePerGame?: true; symbols?: number }): CardData {
    const syms = Array.from({ length: opts?.symbols ?? 2 }, () => "red" as const)
    const gwBase = getCard("BS44-X07")
    if (gwBase.nexusKind !== "grandwalker") throw new Error("BS44-X07 is not grandwalker")
    return {
        ...gwBase,
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: syms,
        effect: `【転神：${cost}】テスト用転神`,
        effects: [
            {
                id: `${cardId}-e1`,
                kind: "activated",
                keyword: "tenshin",
                timing: "flash",
                levels: [1],
                ...(opts?.oncePerGame === true ? { oncePerGameByName: true as const } : {}),
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: cost },
                    then: {
                        type: "tenshin",
                        bp,
                        until,
                        ...(opts?.noRefresh === true ? { noRefresh: true as const } : {}),
                    },
                },
            },
        ],
    }
}

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_GW_TURN, makeGw(TEST_GW_TURN, "テスト転神ターン", 5000, "turn", 2, { oncePerGame: true, symbols: 2 }))
    CARD_DB.set(TEST_GW_BATTLE, makeGw(TEST_GW_BATTLE, "テスト転神バトル", 5000, "battle", 1, { symbols: 1 }))
    CARD_DB.set(TEST_GW_NOREFRESH, makeGw(TEST_GW_NOREFRESH, "テスト転神回復不可", 3000, "turn", 1, { noRefresh: true, symbols: 1 }))
    CARD_DB.set(TEST_GW_OPP, makeGw(TEST_GW_OPP, "テスト転神相手", 4000, "turn", 1, { symbols: 1 }))
    CARD_DB.set(TEST_SPIRIT_BP, {
        ...base,
        cardId: TEST_SPIRIT_BP,
        name: "テスト比較スピリット",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["星竜"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 2, bp: 5000 },
            { level: 3, cores: 3, bp: 8000 },
        ],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SPIRIT_CLASH, {
        ...base,
        cardId: TEST_SPIRIT_CLASH,
        name: "テスト激突スピリット",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        effect: "【激突】",
        effects: [{ id: `${TEST_SPIRIT_CLASH}-e1`, kind: "keyword", keyword: "clash", levels: [1] }],
    })
}

function unregisterTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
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
    state.players.p1.field.spirits = []
    state.players.p2.field.spirits = []
    state.players.p1.field.grandwalkers = []
    state.players.p2.field.grandwalkers = []
    return state
}

function makeInst(state: GameState, cardId: string, cores: number) {
    return createInstance(cardId, state.turn, cores)
}

function passBothFlash(state: GameState): void {
    for (let i = 0; i < 4 && state.isFlashTiming && state.battle; i++) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパス失敗: ${err}`)
    }
}

function main(): void {
    registerTestCards()
    try {
        // 1. 【転神】していない創界神ネクサスはアタックもブロックもできない
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_TURN, 3)
            state.players.p1.field.grandwalkers.push(gw)
            assert(validateAttack(state, "p1", gw.instanceId) !== null, "未転神はアタック不可")
            assert(!combatants(state.players.p1).some((c) => c.instanceId === gw.instanceId), "未転神は combatants に入らない")

            // 相手の攻撃に対して未転神はブロック不可
            state.turnPlayer = "p2"
            state.priorityPlayer = "p2"
            const oppSp = makeInst(state, TEST_SPIRIT_BP, 1)
            state.players.p2.field.spirits.push(oppSp)
            assert(handleAction(state, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "相手アタック成立")
            passBothFlash(state)
            assert(validateBlock(state, "p1", gw.instanceId) !== null, "未転神はブロック不可")
        }

        // 2. コア不足で【転神】不可／コア2個で【転神】→コア0個になっても消滅しない（Q1186）→ゲーム中に1回の2回目は不可
        {
            const state = setupAttackState("p1")
            state.phase = "main"
            const gw = makeInst(state, TEST_GW_TURN, 1)
            state.players.p1.field.grandwalkers.push(gw)
            const eid = `${TEST_GW_TURN}-e1`
            assert(validateActivateAbility(state, "p1", gw.instanceId, eid) !== null, "コア不足では【転神】不可")

            gw.cores = 2
            assert(validateActivateAbility(state, "p1", gw.instanceId, eid) === null, "コア2個で【転神】可能")
            const err = handleAction(state, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: eid })
            assert(err === null, `【転神】発動失敗: ${err}`)
            assert(gw.cores === 0, `コア消費後は0個（実測: ${gw.cores}）`)
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "コア0個でも創界神は場に残る（Q1186）")
            assert(isTenshin(gw), "転神の印が付いている")
            assert(effectiveBp(state, "p1", gw) === 5000, `転神BPは5000（実測: ${effectiveBp(state, "p1", gw)}）`)
            assert(state.players.p1.field.spirits.length === 0, "field.spirits には移動しない")

            // 2回目（ゲーム中に1回）：コアを戻してもサーバーも shared（GameView）も不可
            gw.cores = 4
            assert(validateActivateAbility(state, "p1", gw.instanceId, eid) !== null, "ゲーム中1回の2回目はサーバーが拒否")
            const view = viewFor(state, { kind: "player", pid: "p1" })
            const viewAbilities = activatableAbilities(view, "p1", view.players.p1.field.grandwalkers[0]!)
            assert(!viewAbilities.some((a) => a.effectId === eid), "ゲーム中1回の2回目は画面の起動候補にも出ない")
        }

        // 3. 【転神】してアタック → ブロックされずにシンボル数ぶんライフが減る
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_TURN, 2)
            state.players.p1.field.grandwalkers.push(gw)
            gw.tenshin = { bp: 5000, until: "turn" }
            assert(validateAttack(state, "p1", gw.instanceId) === null, "転神中はアタック可能")
            assert(handleAction(state, "p1", { type: "attack", instanceId: gw.instanceId }) === null, "転神アタック成立")
            passBothFlash(state)
            assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け成立")
            assert(state.players.p2.life === 3, `シンボル2でライフ5→3（実測: ${state.players.p2.life}）`)
            assert(gw.isRested, "アタック後は疲労状態")
            assert(state.battle === null, "バトル正常終了")
        }

        // 4. BP比べ（対スピリット）：勝ち（相手破壊・自分残る）／負け（自分残る・相手残る Q1170）／同値（自分残る・相手破壊 Q1175）
        for (const [label, oppCores, expectOppDestroyed] of [
            ["BP勝ち(5000 vs 3000)", 1, true],
            ["BP負け(5000 vs 8000)", 3, false],
            ["BP同値(5000 vs 5000)", 2, true],
        ] as const) {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_TURN, 0)
            gw.tenshin = { bp: 5000, until: "turn" }
            const oppSp = makeInst(state, TEST_SPIRIT_BP, oppCores)
            state.players.p1.field.grandwalkers.push(gw)
            state.players.p2.field.spirits.push(oppSp)
            assert(handleAction(state, "p1", { type: "attack", instanceId: gw.instanceId }) === null, `${label}: アタック成立`)
            passBothFlash(state)
            assert(handleAction(state, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, `${label}: ブロック成立`)
            passBothFlash(state)
            assert(state.battle === null, `${label}: バトル完了`)
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), `${label}: 転神創界神は必ず場に残る`)
            assert(
                state.players.p2.field.spirits.some((s) => s.instanceId === oppSp.instanceId) === !expectOppDestroyed,
                `${label}: 相手スピリットの生存結果が期待通り`,
            )
        }

        // 5. 相手のアタックを【転神】創界神ネクサスでブロックする（BP負けでも自分は残る）
        {
            const state = setupAttackState("p2")
            const oppSp = makeInst(state, TEST_SPIRIT_BP, 3) // BP8000
            const gw = makeInst(state, TEST_GW_TURN, 0)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p2.field.spirits.push(oppSp)
            state.players.p1.field.grandwalkers.push(gw)
            assert(handleAction(state, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "相手アタック成立")
            passBothFlash(state)
            assert(validateBlock(state, "p1", gw.instanceId) === null, "転神創界神でブロック可能")
            assert(handleAction(state, "p1", { type: "block", instanceId: gw.instanceId }) === null, "転神ブロック成立")
            passBothFlash(state)
            assert(state.battle === null, "転神ブロックのバトル完了")
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "ブロックでBP負けしても転神創界神は残る（Q1170）")
            assert(state.players.p1.life === 5, "ブロックしたのでライフは減らない")
        }

        // 6. 【転神】どうしのバトル（BP低い方が破壊されコアはボイド・ソウルコアはリザーブ Q1192／同値なら両方破壊）
        {
            const state = setupAttackState("p1")
            const gw1 = makeInst(state, TEST_GW_TURN, 2)
            gw1.tenshin = { bp: 5000, until: "turn" }
            const gw2 = makeInst(state, TEST_GW_OPP, 3)
            gw2.tenshin = { bp: 4000, until: "turn" }
            state.players.p2.soulCore = { zone: "instance", instanceId: gw2.instanceId }
            const p2ReserveBefore = state.players.p2.reserve
            state.players.p1.field.grandwalkers.push(gw1)
            state.players.p2.field.grandwalkers.push(gw2)
            assert(handleAction(state, "p1", { type: "attack", instanceId: gw1.instanceId }) === null, "転神vs転神 アタック成立")
            passBothFlash(state)
            assert(handleAction(state, "p2", { type: "block", instanceId: gw2.instanceId }) === null, "転神vs転神 ブロック成立")
            passBothFlash(state)
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw1.instanceId), "BP高い転神は残る")
            assert(!state.players.p2.field.grandwalkers.some((g) => g.instanceId === gw2.instanceId), "BP低い転神は破壊される（Q1192）")
            assert(state.players.p2.trashCards.includes(TEST_GW_OPP), "破壊された転神はトラッシュへ")
            assert(state.players.p2.reserve === p2ReserveBefore + 1, "破壊された転神のソウルコアはリザーブ、通常コアはボイド（Q1192）")
            assert((state.players.p2.soulCore as { zone: string } | undefined)?.zone === "reserve", "ソウルコアはリザーブへ")
        }
        {
            const state = setupAttackState("p1")
            const gw1 = makeInst(state, TEST_GW_TURN, 1)
            gw1.tenshin = { bp: 5000, until: "turn" }
            const gw2 = makeInst(state, TEST_GW_OPP, 1)
            gw2.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gw1)
            state.players.p2.field.grandwalkers.push(gw2)
            assert(handleAction(state, "p1", { type: "attack", instanceId: gw1.instanceId }) === null, "転神同値アタック成立")
            passBothFlash(state)
            assert(handleAction(state, "p2", { type: "block", instanceId: gw2.instanceId }) === null, "転神同値ブロック成立")
            passBothFlash(state)
            assert(state.players.p1.field.grandwalkers.length === 0 && state.players.p2.field.grandwalkers.length === 0, "転神どうしの同値は両方破壊（Q1192）")
        }

        // 7. 寿命：ターン終了（until:"turn"）とバトル終了（until:"battle"）で印が消える
        {
            const state = setupAttackState("p1")
            const gwBattle = makeInst(state, TEST_GW_BATTLE, 1)
            gwBattle.tenshin = { bp: 5000, until: "battle" }
            state.players.p1.field.grandwalkers.push(gwBattle)
            assert(handleAction(state, "p1", { type: "attack", instanceId: gwBattle.instanceId }) === null, "until:battle でアタック成立")
            passBothFlash(state)
            assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け成立")
            assert(!isTenshin(gwBattle), "バトル終了で until:battle の印が消える")
            gwBattle.isRested = false
            assert(validateAttack(state, "p1", gwBattle.instanceId) !== null, "until:battle 解除後は再アタック不可")

            // until:"turn" はターン終了で消える
            const gwTurn = makeInst(state, TEST_GW_TURN, 1)
            gwTurn.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gwTurn)
            assert(handleAction(state, "p1", { type: "endTurn" }) === null, "ターン終了成立")
            assert(!isTenshin(gwTurn), "ターン終了で until:turn の印が消える")
            assert(validateAttack(state, "p2", gwTurn.instanceId) !== null, "ターン終了後はアタック不可")
        }

        // 8. 相手の「スピリットを破壊・疲労・手札に戻す・BP-」が当たらない／創界神対象効果は当たる（Q1173・Q1187・Q1191・Q8052）
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_TURN, 2)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gw)

            resolveAction(state, "p2", null, { type: "destroy", count: 1 })
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "スピリット破壊は転神創界神に当たらない")

            resolveAction(state, "p2", null, { type: "exhaust", count: 1 })
            assert(!gw.isRested, "スピリット疲労は転神創界神に当たらない")

            resolveAction(state, "p2", null, { type: "return", to: "hand", count: 1 })
            assert(state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "スピリットバウンスは転神創界神に当たらない")

            resolveAction(state, "p2", null, { type: "timedEffect", all: true, side: "opponent", duration: "turn", content: [{ type: "bp", amount: -3000 }] })
            assert(effectiveBp(state, "p1", gw) === 5000, "スピリットBP-は転神創界神に当たらない（Q8052）")

            // 創界神ネクサスを対象にする効果は当たる（コア除去・破壊）
            resolveAction(state, "p2", null, { type: "takeGrandwalkerCores", pick: { side: "opponent" }, count: 1, share: "one", to: "void" })
            assert(gw.cores === 1, "創界神ネクサス対象のコア除去効果は当たる")
            resolveAction(state, "p2", null, { type: "destroyGrandwalker", side: "opponent", keepPerName: 0, optional: false })
            assert(!state.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "創界神ネクサス破壊効果は当たる")
        }

        // 9. noRefresh（BS50-X12・Q23032）：そのターン中は回復効果で回復しない。次の自分の回復ステップ（印が消えた後）では回復する
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_NOREFRESH, 1)
            gw.tenshin = { bp: 3000, until: "turn", noRefresh: true }
            gw.isRested = true
            state.players.p1.field.grandwalkers.push(gw)

            // 回復効果を通しても noRefresh 中は回復しない
            resolveAction(state, "p1", gw, { type: "refresh", target: "self" })
            assert(gw.isRested, "noRefresh 中は回復効果でも回復しない（Q23032）")

            // ターン終了で印が消えた後、次の自分のターン開始（回復ステップ）では回復する
            assert(handleAction(state, "p1", { type: "endTurn" }) === null, "p1ターン終了")
            assert(!isTenshin(gw), "ターン終了で noRefresh ごと印が消える")
            assert(handleAction(state, "p2", { type: "endTurn" }) === null, "p2ターン終了→p1回復ステップ")
            assert(!gw.isRested, "印が消えた後の回復ステップでは通常どおり回復する")
        }

        // 10. 【激突】でも【転神】創界神ネクサスはブロックを強制されない（Q1469）
        {
            const state = setupAttackState("p2")
            const clashSp = makeInst(state, TEST_SPIRIT_CLASH, 1)
            const gw = makeInst(state, TEST_GW_TURN, 1)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p2.field.spirits.push(clashSp)
            state.players.p1.field.grandwalkers.push(gw)
            assert(handleAction(state, "p2", { type: "attack", instanceId: clashSp.instanceId }) === null, "激突アタック成立")
            passBothFlash(state)
            assert(validateBlock(state, "p1", gw.instanceId) === null, "転神創界神で任意ブロックは可能")
            assert(validateTakeLife(state, "p1") === null, "転神創界神しかいなくても激突でブロック強制されずライフで受けられる（Q1469）")
        }

        // 11. 画面・AI 候補（shared の関数）とサーバー判定の一致＋合体・《煌臨》不可（Q1177）
        {
            const state = setupAttackState("p1")
            const gw = makeInst(state, TEST_GW_TURN, 1)
            gw.tenshin = { bp: 5000, until: "turn" }
            state.players.p1.field.grandwalkers.push(gw)
            refreshLevelAsOverrides(state)

            const view = viewFor(state, { kind: "player", pid: "p1" })
            assert(findCombatant(view.players.p1, gw.instanceId)?.instanceId === gw.instanceId, "shared findCombatant が転神を返す")
            const aiMoves = enumerateLegalMoves(state, "p1")
            assert(aiMoves.some((m) => m.action.type === "attack" && m.action.instanceId === gw.instanceId), "AI 合法手に転神アタックが含まれる")

            // 通常ブレイヴの合体先・《煌臨》元にならない（Q1177）
            assert(braveCombineCandidates(state, "p1", NORMAL_BRAVE).length === 0, "通常ブレイヴの合体先にならない（Q1177）")
            state.players.p1.hand.push(KOURIN_CARD)
            assert(kourinCheck(state, "p1", state.players.p1.hand.length - 1, gw.instanceId) !== null, "《煌臨》元にならない（Q1177）")

            // ブロック側の一致
            state.turnPlayer = "p2"
            state.priorityPlayer = "p2"
            const oppSp = makeInst(state, TEST_SPIRIT_BP, 1)
            state.players.p2.field.spirits.push(oppSp)
            assert(handleAction(state, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "相手アタック成立")
            passBothFlash(state)
            const viewDef = viewFor(state, { kind: "player", pid: "p1" })
            const defGw = findCombatant(viewDef.players.p1, gw.instanceId)!
            const atkSp = findCombatant(viewDef.players.p2, oppSp.instanceId)!
            assert(canBlock(viewDef, "p1", defGw, "p2", atkSp) === null, "shared canBlock がブロック可を返す")
            assert(validateBlock(state, "p1", gw.instanceId) === null, "サーバー validateBlock もブロック可を返す")
            const aiDefMoves = enumerateLegalMoves(state, "p1")
            assert(aiDefMoves.some((m) => m.action.type === "block" && m.action.instanceId === gw.instanceId), "AI 合法手に転神ブロックが含まれる")
        }

        console.log("part2169: 【転神】1段目 OK")
    } finally {
        unregisterTestCards()
    }
}

main()
