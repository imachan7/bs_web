// smoke パート2080（CB05 u02：FC5-1【アーマー進化】・【ジョグレス進化】と12枚）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart as rawRunTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { CARD_DB } from "../../server/src/logic/GameState"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { effectiveBp } from "../../shared/rules/bp"
import { canBlock } from "../../shared/block"
import { currentLevel } from "../../shared/rules/level"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { directedAttackEffectIds } from "../../shared/rules/attack"

const C005 = "CB05-005" // ホルスモン
const C006 = "CB05-006" // フレイドラモン
const C009 = "CB05-009" // シルフィーモン
const C025 = "CB05-025" // シュリモン
const C026 = "CB05-026" // ライドラモン
const C039 = "CB05-039" // ディグモン
const C040 = "CB05-040" // ネフェルティモン
const C041 = "CB05-041" // ペガスモン
const C044 = "CB05-044" // シャッコウモン
const C049 = "CB05-049" // サブマリモン
const CX03 = "CB05-X03" // マグナモン
const CX04 = "CB05-X04" // パイルドラモン

const SEICHOKI = "CB02-001" // アグモン（成長期・【進化】持ち）
const SEIJUKUKI = "CB02-003" // グレイモン（成熟期）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1・BP1000）
const MID_SP = "BS01-015" // コスト4・通常スピリット
const HIGH_SP = "BS01-X01" // 龍皇ジークフリード（コスト6・BP4000/6000/9000）
const COST7_SP = "BS02-X05" // コスト7
const ULTIMATE_C6 = "BS47-X04" // 聖刻神機ジェフティック＝トト（アルティメット・コスト6）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤の通常ネクサス）
const BURST_LIFE = "BS14-090" // 絶甲氷盾（ライフ減少後バースト）

function createGame() {
    return rawCreateGame("g2080", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
}

function createInstance(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function runTurnStart(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    state.turnPlayer = pid
    rawRunTurnStart(state)
}

function enterBattleFlash(state: ReturnType<typeof createGame>, attackerPid: "p1" | "p2", attackerId: string) {
    state.turnPlayer = attackerPid
    toAttackPhase(state)
    const err = handleAction(state, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
}

function resolveAllChoices(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 15) {
        const ch = state.pendingChoice
        if (ch.kind === "target") {
            const pickId = ch.candidates[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: pickId })
            assert(err === null, `対象選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: ch.options[0]! })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

// =========================================================================
// シーン1：FC5-1【アーマー進化：成長期】の基本・拒否ケース・CB05-005 ホルスモン
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const atk = createInstance(VANILLA, 1)
    const oppSp = createInstance(VANILLA, 1)
    const oppNx = createInstance(NEXUS, 0)
    state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
    state.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
    state.players.p2.field[fieldZoneOf(oppNx.cardId)].push(oppNx)
    state.players.p1.hand = [C005]
    state.players.p1.reserve = 5
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")

    // 1-a) 系統違いのみ（成長期なし）→ 拒否
    const optsNoFamily = handUsageOptions(state, "p1", 0)
    const armOpt1 = optsNoFamily.find((o) => o.kind === "handAbility" && o.effectId === "CB05-005-e1")
    assert(armOpt1 !== undefined && !armOpt1.usable, "成長期なしではアーマー進化不可")
    assert(
        handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" }) !== null,
        "成長期なしで useHandAbility は拒否される",
    )
    assert(state.players.p1.hand.includes(C005), "拒否時は手札に残る")

    // 1-b) コア不足（Q1161）：成長期に1コアのみ・リザーブ0・他スピリットなし → 拒否、スピリットは戻らない
    const growth = createInstance(SEICHOKI, 1)
    state.players.p1.field.spirits = [growth]
    state.players.p1.reserve = 0
    const optsLowCore = handUsageOptions(state, "p1", 0)
    const armOpt2 = optsLowCore.find((o) => o.kind === "handAbility" && o.effectId === "CB05-005-e1")
    assert(armOpt2 !== undefined && !armOpt2.usable, "コア不足ではアーマー進化不可（Q1161）")
    assert(
        handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" }) !== null,
        "コア不足で useHandAbility は拒否される",
    )
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === growth.instanceId), "拒否時は成長期が場に残る")
    assert(state.players.p1.hand.includes(C005), "拒否時は手札のホルスモンが残る")

    // 1-c) 戻すスピリットのコアだけで支払い（Q1160）：リザーブ0、成長期に2コア → 1コスト＋Lv1維持1コアで召喚成功
    growth.cores = 2
    const deckBefore = state.players.p1.deck.length
    const optsOk = handUsageOptions(state, "p1", 0)
    const armOpt3 = optsOk.find((o) => o.kind === "handAbility" && o.effectId === "CB05-005-e1")
    assert(armOpt3 !== undefined && armOpt3.usable && armOpt3.label === "アーマー進化", "2コアの成長期1体でアーマー進化可能")
    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" })
    assert(err === null, `アーマー進化が成功すること: ${err}`)
    assert(state.players.p1.hand.includes(SEICHOKI), "戻した成長期が手札にある")
    const horus = state.players.p1.field.spirits.find((s) => s.cardId === C005)
    assert(horus !== undefined, "ホルスモンが召喚されている")
    assert(horus!.summonedBy === "armorShinka", "summonedBy が armorShinka")
    assert(state.players.p2.field.nexuses.length === 0, "CB05-005-e2：相手ネクサスが破壊された")
    assert(state.players.p1.deck.length === deckBefore - 1, "CB05-005-e2：アーマー進化召喚で1枚ドローした")

    // 1-d) CB05-005-e3：Lv2 自アタックステップでアーマー体 BP+3000
    horus!.cores = 3 // Lv2（素BP6000）
    assert(effectiveBp(state, "p1", horus!) === 9000, "CB05-005-e3：Lv2で自アーマー体がBP+3000")
    const nonArm = createInstance(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(nonArm.cardId)].push(nonArm)
    assert(effectiveBp(state, "p1", nonArm) === 1000, "CB05-005-e3：対象外系統はBP+3000されない")
}

// =========================================================================
// シーン2：CB05-005 通常召喚（selfSummonedBy 不一致）＋同名 cardId 戻し＋相手ターンフラッシュ
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    state.players.p1.hand = [C005]
    state.players.p1.reserve = 10
    state.players.p2.field.nexuses.push(createInstance(NEXUS, 0))
    const deckBefore = state.players.p1.deck.length
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0 }) === null, "ホルスモン通常召喚")
    assert(state.players.p2.field.nexuses.length === 0, "通常召喚でもネクサス破壊は発揮")
    assert(state.players.p1.deck.length === deckBefore, "通常召喚ではアーマー進化追加ドローは発揮しない")

    // 戻すスピリットと発動する手札が同じ cardId のケース（成長期を持つ同 cardId カードを場から戻し、手札の同 cardId を召喚）
    const T_SAME_ID = "ZTEST2080-SAME-ID"
    CARD_DB.set(T_SAME_ID, {
        ...getCard(C005),
        cardId: T_SAME_ID,
        family: ["成長期", "アーマー体"],
    })
    try {
        const stateSame = createGame()
        runTurnStart(stateSame, "p2")
        const fieldSame = createInstance(T_SAME_ID, 2)
        stateSame.players.p1.field[fieldZoneOf(fieldSame.cardId)].push(fieldSame)
        stateSame.players.p1.hand = [T_SAME_ID]
        stateSame.players.p1.reserve = 0
        // 相手ターンのアタック中フラッシュでもアーマー進化できること
        const oppAtk = createInstance(VANILLA, 1)
        stateSame.players.p2.field[fieldZoneOf(oppAtk.cardId)].push(oppAtk)
        enterBattleFlash(stateSame, "p2", oppAtk.instanceId)
        const err = handleAction(stateSame, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" })
        assert(err === null, `相手ターンフラッシュ＋同名戻しでアーマー進化成功: ${err}`)
        assert(stateSame.players.p1.field.spirits.filter((s) => s.cardId === T_SAME_ID).length === 1, "場に同名スピリット1体")
        assert(stateSame.players.p1.hand.filter((id) => id === T_SAME_ID).length === 1, "戻した同名カード1枚が手札に残る")
        assert(stateSame.pendingChoice === null, "同名2枚になっても余計な選択待ちにならない")
    } finally {
        CARD_DB.delete(T_SAME_ID)
    }
}

// =========================================================================
// シーン3：FC5-1【ジョグレス進化】の基本・拒否ケース・対話選択再開・CB05-009 シルフィーモン
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const atk = createInstance(VANILLA, 1)
    const m1 = createInstance(SEIJUKUKI, 1)
    const oppTarget = createInstance(HIGH_SP, 3) // BP6000 <= 15000、コア3個
    state.players.p1.field.spirits.push(atk, m1)
    state.players.p2.field[fieldZoneOf(oppTarget.cardId)].push(oppTarget)
    state.players.p1.hand = [C009]
    state.players.p1.reserve = 0
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")

    // 3-a) 成熟期1体のみ → 拒否
    assert(
        handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-009-e1" }) !== null,
        "成熟期1体ではジョグレス進化不可",
    )

    // 3-b) 成熟期3体・対話選択（3体から2体を選ぶ）再開
    const m2 = createInstance(SEIJUKUKI, 1)
    const m3 = createInstance(SEIJUKUKI, 1)
    state.players.p1.field.spirits.push(m2, m3)
    state.interactiveTargets = true
    const errStart = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-009-e1" })
    assert(errStart === null, `ジョグレス進化（対話）開始: ${errStart}`)
    assert(state.pendingChoice !== null, "成熟期3体から2体を選ぶ pendingChoice が立つ")
    resolveAllChoices(state)
    state.interactiveTargets = false
    assert(state.pendingChoice === null, "対話選択が完了した")
    const sylphy = state.players.p1.field.spirits.find((s) => s.cardId === C009)
    assert(sylphy !== undefined && sylphy.summonedBy === "jogressShinka", "シルフィーモンがジョグレス進化召喚された")
    assert(state.players.p1.hand.filter((id) => id === SEIJUKUKI).length === 2, "成熟期2体が同時に手札へ戻った")
    assert(state.players.p2.field.spirits.length === 0, "CB05-009-e2：相手スピリットを破壊")
    assert(state.players.p2.trashCores === 3, `CB05-009-e2：破壊コアはトラッシュへ（trashCores=${state.players.p2.trashCores}）`)

    // 3-c) 相手ターンではジョグレス進化不可
    const stateOpp = createGame()
    runTurnStart(stateOpp, "p2")
    const oppAtk = createInstance(VANILLA, 1)
    stateOpp.players.p2.field[fieldZoneOf(oppAtk.cardId)].push(oppAtk)
    stateOpp.players.p1.field.spirits.push(createInstance(SEIJUKUKI, 1), createInstance(SEIJUKUKI, 1))
    stateOpp.players.p1.hand = [C009]
    enterBattleFlash(stateOpp, "p2", oppAtk.instanceId)
    assert(
        handleAction(stateOpp, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-009-e1" }) !== null,
        "相手ターンではジョグレス進化不可",
    )

    // 3-d) CB05-009-e2 通常召喚時は破壊コアがリザーブへ／CB05-009-e3 Lv2 アタック時バトル終了時ライフ+1
    const stateNorm = createGame()
    runTurnStart(stateNorm, "p1")
    stateNorm.players.p1.hand = [C009]
    stateNorm.players.p1.reserve = 10
    stateNorm.players.p2.field.spirits.push(createInstance(HIGH_SP, 2))
    const p2ResBefore = stateNorm.players.p2.reserve
    const p2TrashBefore = stateNorm.players.p2.trashCores
    assert(handleAction(stateNorm, "p1", { type: "summon", handIndex: 0 }) === null, "シルフィーモン通常召喚")
    assert(stateNorm.players.p2.reserve === p2ResBefore + 2 && stateNorm.players.p2.trashCores === p2TrashBefore, "通常召喚破壊はリザーブへ")
    const sNorm = stateNorm.players.p1.field.spirits.find((s) => s.cardId === C009)!
    sNorm.cores = 3 // Lv2
    const lifeBefore = stateNorm.players.p1.life
    toAttackPhase(stateNorm)
    assert(handleAction(stateNorm, "p1", { type: "attack", instanceId: sNorm.instanceId }) === null, "シルフィーモンアタック")
    assert(handleAction(stateNorm, "p2", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(stateNorm, "p1", { type: "pass" }) === null, "フラッシュパス2")
    assert(handleAction(stateNorm, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(stateNorm.players.p1.life === lifeBefore + 1, "CB05-009-e3：バトル終了時にライフ+1")
}

// =========================================================================
// シーン4：CB05-006 フレイドラモン（召喚/アタック時破壊+ドロー・効果名「進化」指定アタック）
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const g1 = createInstance(SEICHOKI, 2)
    const oppSmall1 = createInstance(VANILLA, 1)
    const oppSmall2 = createInstance(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(g1.cardId)].push(g1)
    state.players.p2.field.spirits.push(oppSmall1, oppSmall2)
    state.players.p1.hand = [C006]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", g1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")
    const deckBefore = state.players.p1.deck.length
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-006-e1" }) === null, "フレイドラモン アーマー進化")
    assert(state.players.p2.field.spirits.length === 1, "CB05-006-e2a：召喚時にBP7000以下1体破壊")
    assert(state.players.p1.deck.length === deckBefore - 1, "CB05-006-e2a：破壊時1ドロー")

    const state2 = createGame()
    runTurnStart(state2, "p1")
    const flad = createInstance(C006, 3) // Lv2（アーマー進化）
    const agumon = createInstance(SEICHOKI, 3) // 【進化】（Lv2=3コア）
    const sylphy = createInstance(C009, 1) // 【ジョグレス進化】
    const plain = createInstance(VANILLA, 1) // 進化なし
    const opp1 = createInstance(VANILLA, 1)
    const opp2 = createInstance(HIGH_SP, 5) // Lv3 BP9000（破壊対象外）
    state2.players.p1.field.spirits.push(flad, agumon, sylphy, plain)
    state2.players.p2.field.spirits.push(opp1, opp2)
    toAttackPhase(state2)
    assert(directedAttackEffectIds(state2, "p1", flad, opp2).length > 0, "CB05-006-e3：【アーマー進化】持ちが指定アタック可能")
    assert(directedAttackEffectIds(state2, "p1", agumon, opp2).length > 0, "CB05-006-e3：【進化】持ちが指定アタック可能")
    assert(directedAttackEffectIds(state2, "p1", sylphy, opp2).length > 0, "CB05-006-e3：【ジョグレス進化】持ちが指定アタック可能")
    assert(directedAttackEffectIds(state2, "p1", plain, opp2).length === 0, "CB05-006-e3：進化を持たないスピリットは指定アタック不可")
    const deck2 = state2.players.p1.deck.length
    assert(handleAction(state2, "p1", { type: "attack", instanceId: flad.instanceId, targetSpiritInstanceId: opp2.instanceId }) === null, "フレイドラモン指定アタック")
    assert(state2.players.p2.field.spirits.every((s) => s.instanceId !== opp1.instanceId), "CB05-006-e2b：アタック時BP7000以下破壊")
    assert(state2.players.p1.deck.length === deck2 - 1, "CB05-006-e2b：アタック時破壊で1ドロー")
}

// =========================================================================
// シーン5：CB05-025 シュリモン & CB05-026 ライドラモン
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const g1 = createInstance(SEICHOKI, 2)
    const oppRested = createInstance(VANILLA, 1)
    oppRested.isRested = true
    state.players.p1.field[fieldZoneOf(g1.cardId)].push(g1)
    state.players.p2.field[fieldZoneOf(oppRested.cardId)].push(oppRested)
    state.players.p1.hand = [C025]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", g1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-025-e1" }) === null, "シュリモン アーマー進化")
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.hand.includes(VANILLA), "CB05-025-e2：疲労相手を手札戻し")

    // CB05-025-e3：Lv2 アーマー体アタック中、相手はライフ減少後バーストを発動できない
    const state2 = createGame()
    runTurnStart(state2, "p1")
    const shuri = createInstance(C025, 3) // Lv2
    state2.players.p1.field[fieldZoneOf(shuri.cardId)].push(shuri)
    placeBurst(state2, "p2", BURST_LIFE)
    toAttackPhase(state2)
    assert(handleAction(state2, "p1", { type: "attack", instanceId: shuri.instanceId }) === null, "シュリモンアタック")
    assert(handleAction(state2, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state2, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(state2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(state2.players.p2.burst !== null, "CB05-025-e3：相手バーストは発動されずセットのまま残る")

    // CB05-026 ライドラモン
    const state3 = createGame()
    runTurnStart(state3, "p1")
    const g2 = createInstance(SEICHOKI, 2)
    state3.players.p1.field[fieldZoneOf(g2.cardId)].push(g2)
    state3.players.p1.hand = [C026]
    state3.players.p1.reserve = 2
    enterBattleFlash(state3, "p1", g2.instanceId)
    assert(handleAction(state3, "p2", { type: "pass" }) === null, "p2 パス")
    const trashBefore = state3.players.p1.trashCores
    assert(handleAction(state3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-026-e1" }) === null, "ライドラモン アーマー進化")
    assert(state3.players.p1.trashCores === trashBefore + 3, `CB05-026-e2：支払い1+ボイド2でトラッシュ+3（diff=${state3.players.p1.trashCores - trashBefore}）`)

    // CB05-026-e3：Lv2 自アタックステップ アーマー体のアタックでライフ減少時、さらに1点リザーブへ
    const state4 = createGame()
    runTurnStart(state4, "p1")
    const raid = createInstance(C026, 3) // Lv2
    state4.players.p1.field[fieldZoneOf(raid.cardId)].push(raid)
    const oppLifeBefore = state4.players.p2.life
    toAttackPhase(state4)
    assert(handleAction(state4, "p1", { type: "attack", instanceId: raid.instanceId }) === null, "ライドラモンアタック")
    assert(handleAction(state4, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state4, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(state4, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(state4.players.p2.life === oppLifeBefore - 2, "CB05-026-e3：通常1点＋効果1点で計2点減少")
}

// =========================================================================
// シーン6：CB05-039 ディグモン & CB05-040 ネフェルティモン
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const g1 = createInstance(SEICHOKI, 2)
    const oppBlk = createInstance(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(g1.cardId)].push(g1)
    state.players.p2.field[fieldZoneOf(oppBlk.cardId)].push(oppBlk)
    state.players.p1.hand = [C039]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", g1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-039-e1" }) === null, "ディグモン アーマー進化")
    assert(canBlock(state, "p2", oppBlk, "p1", g1) !== null, "CB05-039-e2a：召喚時指定でブロック不可")

    // CB05-039-e2b（アタック時） & CB05-039-e3（Lv2 相手効果破壊耐性）
    const state2 = createGame()
    runTurnStart(state2, "p1")
    const dig = createInstance(C039, 2) // Lv2
    const oppBlk2 = createInstance(VANILLA, 1)
    state2.players.p1.field[fieldZoneOf(dig.cardId)].push(dig)
    state2.players.p2.field[fieldZoneOf(oppBlk2.cardId)].push(oppBlk2)
    toAttackPhase(state2)
    assert(handleAction(state2, "p1", { type: "attack", instanceId: dig.instanceId }) === null, "ディグモンアタック")
    assert(canBlock(state2, "p2", oppBlk2, "p1", dig) !== null, "CB05-039-e2b：アタック時指定でブロック不可")
    resolveAction(state2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(state2.players.p1.field.spirits.some((s) => s.instanceId === dig.instanceId), "CB05-039-e3：相手効果で破壊されない")

    // CB05-040 ネフェルティモン（アーマー進化：成熟期・ソウルコア以外トラッシュ→ライフ・Lv1/Lv2ブロック不可）
    const state3Deny = createGame()
    runTurnStart(state3Deny, "p1")
    const gOnly = createInstance(SEICHOKI, 2)
    state3Deny.players.p1.field[fieldZoneOf(gOnly.cardId)].push(gOnly)
    state3Deny.players.p1.hand = [C040]
    enterBattleFlash(state3Deny, "p1", gOnly.instanceId)
    assert(handleAction(state3Deny, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state3Deny, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-040-e1" }) !== null, "ネフェルティモンは成長期では不可")

    const state3 = createGame()
    runTurnStart(state3, "p1")
    const mat = createInstance(SEIJUKUKI, 2)
    state3.players.p1.field[fieldZoneOf(mat.cardId)].push(mat)
    state3.players.p1.hand = [C040]
    state3.players.p1.reserve = 0
    state3.players.p1.trashCores = 0
    enterBattleFlash(state3, "p1", mat.instanceId)
    assert(handleAction(state3, "p2", { type: "pass" }) === null, "p2 パス")
    const lifeBefore = state3.players.p1.life
    assert(handleAction(state3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-040-e1" }) === null, "ネフェルティモン アーマー進化")
    assert(state3.players.p1.life === lifeBefore + 1, "CB05-040-e2：トラッシュ通常コア1個をライフへ")

    // ソウルコアのみトラッシュにある場合はライフに置かれない
    const stateSoul = createGame()
    enableSoulCore(stateSoul)
    runTurnStart(stateSoul, "p1")
    stateSoul.players.p1.hand = [C040]
    stateSoul.players.p1.reserve = 10
    stateSoul.players.p1.trashCores = 0
    stateSoul.players.p1.soulCore = { zone: "trash" }
    const lifeSoulBefore = stateSoul.players.p1.life
    // 通常召喚すると支払いコアがトラッシュに入るため、コスト0扱いにして純粋にトラッシュ=ソウルコアのみを確認（軽減なしで5払うと通常コアがトラッシュに行くので、ライフ+1とソウルコア残留を確認）
    assert(handleAction(stateSoul, "p1", { type: "summon", handIndex: 0 }) === null, "ネフェルティモン通常召喚（ソウルコアあり）")
    assert(stateSoul.players.p1.soulCore.zone === "trash", "CB05-040-e2：ソウルコアはトラッシュに残る")
    assert(stateSoul.players.p1.life === lifeSoulBefore + 1, "CB05-040-e2：通常コアがライフへ移る")

    // CB05-040-e3：Lv2 自アタックステップ Lv1/Lv2 からブロックされない（Lv3 ならブロック可）
    const state4 = createGame()
    runTurnStart(state4, "p1")
    const nefer = createInstance(C040, 2) // Lv2
    const oppLv2 = createInstance(HIGH_SP, 3) // Lv2
    const oppLv3 = createInstance(HIGH_SP, 5) // Lv3
    state4.players.p1.field[fieldZoneOf(nefer.cardId)].push(nefer)
    state4.players.p2.field.spirits.push(oppLv2, oppLv3)
    toAttackPhase(state4)
    assert(handleAction(state4, "p1", { type: "attack", instanceId: nefer.instanceId }) === null, "ネフェルティモンアタック")
    assert(handleAction(state4, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state4, "p1", { type: "pass" }) === null, "p1 パス")
    assert(canBlock(state4, "p2", oppLv2, "p1", nefer) !== null, "CB05-040-e3：Lv2からはブロックされない")
    assert(canBlock(state4, "p2", oppLv3, "p1", nefer) === null, "CB05-040-e3：Lv3からはブロックできる")
}

// =========================================================================
// シーン7：CB05-041 ペガスモン & CB05-044 シャッコウモン
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const g1 = createInstance(SEICHOKI, 2)
    const oppLow = createInstance(VANILLA, 1) // BP1000
    state.players.p1.field[fieldZoneOf(g1.cardId)].push(g1)
    state.players.p2.field[fieldZoneOf(oppLow.cardId)].push(oppLow)
    state.players.p1.hand = [C041]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", g1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-041-e1" }) === null, "ペガスモン アーマー進化")
    assert(state.players.p2.field.spirits.length === 0, "CB05-041-e2a：召喚時BP-3000でBP0破壊")

    // CB05-041-e2b（アタック時）& CB05-041-e3（コスト6以下Lv1扱い）
    const state2 = createGame()
    runTurnStart(state2, "p1")
    const pegas = createInstance(C041, 3) // Lv2
    const oppC6 = createInstance(HIGH_SP, 5) // コスト6・素Lv3
    const oppC7 = createInstance(COST7_SP, 4) // コスト7・素Lv2以上
    const oppWeak = createInstance(VANILLA, 1)
    state2.players.p1.field[fieldZoneOf(pegas.cardId)].push(pegas)
    state2.players.p2.field.spirits.push(oppC6, oppC7, oppWeak)
    toAttackPhase(state2)
    refreshLevelAsOverrides(state2)
    assert(currentLevel(oppC6).level === 1, "CB05-041-e3：コスト6以下はLv1扱い")
    assert(currentLevel(oppC7).level >= 2, "CB05-041-e3：コスト7はLv1扱いにならない")
    assert(handleAction(state2, "p1", { type: "attack", instanceId: pegas.instanceId }) === null, "ペガスモンアタック")
    assert(state2.players.p2.field.spirits.every((s) => s.instanceId !== oppWeak.instanceId), "CB05-041-e2b：アタック時BP-3000でBP0破壊")

    // CB05-044 シャッコウモン：通常召喚（全体BP-5000）vs ジョグレス進化召喚（単一BP-20000）& Lv2アタック時Lv2/3バウンス
    const stateNorm = createGame()
    runTurnStart(stateNorm, "p1")
    stateNorm.players.p1.hand = [C044]
    stateNorm.players.p1.reserve = 10
    const opp9000 = createInstance(HIGH_SP, 5) // BP9000
    const opp1000 = createInstance(VANILLA, 1) // BP1000
    stateNorm.players.p2.field.spirits.push(opp9000, opp1000)
    assert(handleAction(stateNorm, "p1", { type: "summon", handIndex: 0 }) === null, "シャッコウモン通常召喚")
    assert(stateNorm.players.p2.field.spirits.length === 1 && stateNorm.players.p2.field.spirits[0]!.instanceId === opp9000.instanceId, "CB05-044-e2：通常召喚はBP-5000でBP9000は残る")

    const stateJog = createGame()
    runTurnStart(stateJog, "p1")
    const m1 = createInstance(SEIJUKUKI, 2)
    const m2 = createInstance(SEIJUKUKI, 2)
    const oppBig = createInstance(HIGH_SP, 5) // BP9000
    stateJog.players.p1.field.spirits.push(m1, m2)
    stateJog.players.p2.field[fieldZoneOf(oppBig.cardId)].push(oppBig)
    stateJog.players.p1.hand = [C044]
    stateJog.players.p1.reserve = 0
    enterBattleFlash(stateJog, "p1", m1.instanceId)
    assert(handleAction(stateJog, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(stateJog, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-044-e1" }) === null, "シャッコウモン ジョグレス進化")
    assert(stateJog.players.p2.field.spirits.length === 0, "CB05-044-e2：ジョグレス進化召喚は単一BP-20000でBP9000も破壊")

    // CB05-044-e3：Lv2 アタック時 Lv2/Lv3 相手スピリット1体を手札戻し
    const stateAtk = createGame()
    runTurnStart(stateAtk, "p1")
    const shakkou = createInstance(C044, 2) // Lv2
    const oppLv1 = createInstance(VANILLA, 1)
    const oppLv2 = createInstance(HIGH_SP, 3) // Lv2
    stateAtk.players.p1.field[fieldZoneOf(shakkou.cardId)].push(shakkou)
    stateAtk.players.p2.field.spirits.push(oppLv1, oppLv2)
    toAttackPhase(stateAtk)
    assert(handleAction(stateAtk, "p1", { type: "attack", instanceId: shakkou.instanceId }) === null, "シャッコウモンアタック")
    assert(stateAtk.players.p2.field.spirits.length === 1 && stateAtk.players.p2.field.spirits[0]!.instanceId === oppLv1.instanceId, "CB05-044-e3：Lv2相手だけを手札に戻した")
}

// =========================================================================
// シーン8：CB05-049 サブマリモン & CB05-X03 マグナモン & CB05-X04 パイルドラモン
// =========================================================================
{
    // CB05-049 サブマリモン
    const state = createGame()
    runTurnStart(state, "p1")
    const g1 = createInstance(SEICHOKI, 2)
    const oppC4 = createInstance(MID_SP, 1)
    const oppC6 = createInstance(HIGH_SP, 1)
    state.players.p1.field[fieldZoneOf(g1.cardId)].push(g1)
    state.players.p2.field.spirits.push(oppC4, oppC6)
    state.players.p1.hand = [C049]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", g1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-049-e1" }) === null, "サブマリモン アーマー進化")
    assert(state.players.p2.field.spirits.length === 1 && state.players.p2.field.spirits[0]!.instanceId === oppC6.instanceId, "CB05-049-e2：コスト4以下を破壊")
    const sub = state.players.p1.field.spirits.find((s) => s.cardId === C049)!
    sub.cores = 3 // Lv2
    const allyArm = createInstance(C041, 1) // 最高Lv3
    state.players.p1.field[fieldZoneOf(allyArm.cardId)].push(allyArm)
    refreshLevelAsOverrides(state)
    assert(currentLevel(allyArm).level === 3, "CB05-049-e3：自アーマー体が最高Lv3扱い")

    // CB05-X03 マグナモン
    const stateX3 = createGame()
    runTurnStart(stateX3, "p1")
    const gX3 = createInstance(SEICHOKI, 2)
    const oppLow = createInstance(VANILLA, 1) // コスト1
    const oppHigh = createInstance(HIGH_SP, 1) // コスト6
    stateX3.players.p1.field[fieldZoneOf(gX3.cardId)].push(gX3)
    stateX3.players.p2.field.spirits.push(oppLow, oppHigh)
    stateX3.players.p1.hand = [CX03]
    stateX3.players.p1.reserve = 2
    enterBattleFlash(stateX3, "p1", gX3.instanceId)
    assert(handleAction(stateX3, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(stateX3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-X03-e1" }) === null, "マグナモン アーマー進化")
    assert(stateX3.players.p2.field.spirits.length === 1 && stateX3.players.p2.field.spirits[0]!.instanceId === oppHigh.instanceId, "CB05-X03-e2：最低コストを破壊")
    const magna = stateX3.players.p1.field.spirits.find((s) => s.cardId === CX03)!
    magna.cores = 2 // Lv2
    resolveAction(stateX3, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(stateX3.players.p1.field.spirits.some((s) => s.instanceId === magna.instanceId), "CB05-X03-e3：相手スピリット効果を受けない")
    // CB05-X03-e4：相手アタックステップに疲労状態でブロックできる
    const stateX3Blk = createGame()
    stateX3Blk.turnPlayer = "p2"
    stateX3Blk.turn = 2
    runTurnStart(stateX3Blk, "p2")
    const magnaDef = createInstance(CX03, 2) // Lv2
    magnaDef.isRested = true
    const oppAtk = createInstance(VANILLA, 1)
    stateX3Blk.players.p1.field[fieldZoneOf(magnaDef.cardId)].push(magnaDef)
    stateX3Blk.players.p2.field[fieldZoneOf(oppAtk.cardId)].push(oppAtk)
    toAttackPhase(stateX3Blk)
    assert(handleAction(stateX3Blk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(stateX3Blk, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(stateX3Blk, "p2", { type: "pass" }) === null, "p2 パス")
    assert(canBlock(stateX3Blk, "p1", magnaDef, "p2", oppAtk) === null, "CB05-X03-e4：疲労状態でブロックできる")

    // CB05-X04 パイルドラモン（通常召喚 vs ジョグレス進化かわりに全体破壊 & アタック時2コア＋ターン1回復）
    const stateX4Norm = createGame()
    runTurnStart(stateX4Norm, "p1")
    stateX4Norm.players.p1.hand = [CX04]
    stateX4Norm.players.p1.reserve = 10
    stateX4Norm.players.p2.field.spirits.push(createInstance(VANILLA, 1), createInstance(HIGH_SP, 1))
    assert(handleAction(stateX4Norm, "p1", { type: "summon", handIndex: 0 }) === null, "パイルドラモン通常召喚")
    assert(stateX4Norm.players.p2.field.spirits.length === 1, "CB05-X04-e2：通常召喚はコスト7以下1体破壊")

    const stateX4Jog = createGame()
    runTurnStart(stateX4Jog, "p1")
    const jm1 = createInstance(SEIJUKUKI, 2)
    const jm2 = createInstance(SEIJUKUKI, 2)
    const oppSp1 = createInstance(VANILLA, 1)
    const oppSp2 = createInstance(HIGH_SP, 1)
    const oppUlt = createInstance(ULTIMATE_C6, 3)
    stateX4Jog.players.p1.field.spirits.push(jm1, jm2)
    stateX4Jog.players.p2.field.spirits.push(oppSp1, oppSp2)
    stateX4Jog.players.p2.field.ultimates.push(oppUlt)
    stateX4Jog.players.p1.hand = [CX04]
    stateX4Jog.players.p1.reserve = 0
    enterBattleFlash(stateX4Jog, "p1", jm1.instanceId)
    assert(handleAction(stateX4Jog, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(stateX4Jog, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-X04-e1" }) === null, "パイルドラモン ジョグレス進化")
    assert(stateX4Jog.players.p2.field.spirits.length === 0 && stateX4Jog.players.p2.field.ultimates.length === 0, "CB05-X04-e2：ジョグレス進化召喚でコスト7以下スピリット/アルティメットすべて破壊")

    // CB05-X04-e3：Lv2 アタック時ボイド→自スピリット2コア＆ターン1回自身回復
    const stateX4Atk = createGame()
    runTurnStart(stateX4Atk, "p1")
    const pail = createInstance(CX04, 3) // Lv2
    stateX4Atk.players.p1.field[fieldZoneOf(pail.cardId)].push(pail)
    toAttackPhase(stateX4Atk)
    assert(handleAction(stateX4Atk, "p1", { type: "attack", instanceId: pail.instanceId }) === null, "パイルドラモン1回目アタック")
    assert(pail.cores === 5, "CB05-X04-e3：1回目アタックでコア+2")
    assert(!pail.isRested, "CB05-X04-e3：1回目アタックで回復する")
    assert(handleAction(stateX4Atk, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(stateX4Atk, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(stateX4Atk, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    // 2回目アタック：コア+2はされるが回復しない
    assert(handleAction(stateX4Atk, "p1", { type: "attack", instanceId: pail.instanceId }) === null, "パイルドラモン2回目アタック")
    assert(pail.cores === 7, "CB05-X04-e3：2回目アタックでもコア+2")
    assert(pail.isRested, "CB05-X04-e3：2回目アタックでは回復しない（ターン1回）")
}

console.log("✅ part2080 passed")
