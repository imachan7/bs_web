// smoke パート2260（BSC34 REST_GW u01：神陽竜サーガドラゴン・ウシルコブラ・神話ブレイヴ4種・聖刻龍皇ジェフティック＝ジークフリード）
import { heavyArmorColorsOf } from "../../shared/rules/armor"
import { braveCostAsFor } from "../../shared/rules/constraints"
import { coresToOpponentReserveGoToTrash } from "../../shared/rules/coreRedirect"
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const SAGA_DRAGON = "BSC34-003" // 神陽竜サーガドラゴン（赤・スピリット・コスト5）
const USHIRU_COBRA = "BSC34-004" // ウシルコブラ（紫・スピリット・コスト3・妖蛇）
const KAMIKIRI = "BSC34-021" // 蠱霊剣カミキリブレード（緑・神話ブレイヴ・コスト5）
const CRESCENT = "BSC34-022" // 月翼刃クレセントブーメラン（白・神話ブレイヴ・コスト5）
const ANKH = "BSC34-023" // 生命護符アンク（黄・神話ブレイヴ・コスト5）
const POSEIDON_ANCHOR = "BSC34-024" // 神海錨ポセイドンアンカー（青・神話ブレイヴ・コスト5）
const JEFTIC = "BSC34-X04" // 聖刻龍皇ジェフティック＝ジークフリード（白・アルティメット・コスト8・武装）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP2000）
const SKEL_VIPER = "BS01-038" // スケル・バイパー（紫・スピリット・コスト4・妖蛇・召喚時1ドロー）
const PHENIKIOS = "BS01-023" // 原始鳥フェニキオス（赤・スピリット・コスト7・召喚時BP3000以下全破壊）
const VALIVARTH = "BS44-013" // 雷轟龍ヴァリヴァース（赤・スピリット・コスト8・召喚時BP20000以下破壊）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・コスト2）
const GEREF = "BSC34-018" // 聖刻騎兵ディフェンダー・ゲレフ（白・アルティメット・コスト7・武装）
const USUBAKAGEROU = "BS19-X07" // 黒蟲の妖刀ウスバカゲロウ（緑・ブレイヴ・コスト5・剣刃）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SAGA_DRAGON).name === "神陽竜サーガドラゴン" && getCard(SAGA_DRAGON).type === "spirit", "BSC34-003は神陽竜サーガドラゴン")
    assert(getCard(USHIRU_COBRA).name === "ウシルコブラ" && getCard(USHIRU_COBRA).type === "spirit", "BSC34-004はウシルコブラ")
    assert(getCard(KAMIKIRI).name === "蠱霊剣カミキリブレード" && getCard(KAMIKIRI).type === "brave", "BSC34-021は蠱霊剣カミキリブレード")
    assert(getCard(CRESCENT).name === "月翼刃クレセントブーメラン" && getCard(CRESCENT).type === "brave", "BSC34-022は月翼刃クレセントブーメラン")
    assert(getCard(ANKH).name === "生命護符アンク" && getCard(ANKH).type === "brave", "BSC34-023は生命護符アンク")
    assert(getCard(POSEIDON_ANCHOR).name === "神海錨ポセイドンアンカー" && getCard(POSEIDON_ANCHOR).type === "brave", "BSC34-024は神海錨ポセイドンアンカー")
    assert(getCard(JEFTIC).name === "聖刻龍皇ジェフティック＝ジークフリード" && getCard(JEFTIC).type === "ultimate", "BSC34-X04は聖刻龍皇ジェフティック＝ジークフリード")

    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はコスト1バニラ")
    assert(getCard(SKEL_VIPER).name === "スケル・バイパー" && getCard(SKEL_VIPER).cost === 4, "BS01-038はスケル・バイパー")
    assert(getCard(PHENIKIOS).name === "原始鳥フェニキオス" && getCard(PHENIKIOS).cost === 7, "BS01-023は原始鳥フェニキオス")
    assert(getCard(VALIVARTH).name === "雷轟龍ヴァリヴァース" && getCard(VALIVARTH).cost === 8, "BS44-013は雷轟龍ヴァリヴァース")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).type === "nexus", "BS44-X07は創界神アポローン")
    assert(getCard(GEREF).name === "聖刻騎兵ディフェンダー・ゲレフ" && getCard(GEREF).type === "ultimate", "BSC34-018は聖刻騎兵ディフェンダー・ゲレフ")
    assert(getCard(USUBAKAGEROU).name === "黒蟲の妖刀ウスバカゲロウ" && getCard(USUBAKAGEROU).type === "brave", "BS19-X07は黒蟲の妖刀ウスバカゲロウ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function firstBraveId(host: ReturnType<typeof createInstance>): string {
    const id = host.braveRefs?.[0]?.instanceId
    assert(id !== undefined, "合体ブレイヴがある")
    return id!
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string, priorityPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    s.battle = { attackerInstanceId: attackerId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = priorityPid
}

console.log("=== 1. BSC34-003 神陽竜サーガドラゴン（e1 神話ブレイヴ1コスト召喚+BP+3000 / e2 合体アタック破壊ドロー） ===")
{
    // e1 動く: 手札の神話ブレイヴを1コストで召喚すると自スピリットすべてBP+3000
    const s = game("003-e1-ok")
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p1", ally)
    s.players.p1.hand = [SAGA_DRAGON, KAMIKIRI]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "サーガドラゴン召喚")
    const dragon = s.players.p1.field.spirits.find((sp) => sp.cardId === SAGA_DRAGON)
    assert(dragon !== undefined, "サーガドラゴンが場に出ている")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === KAMIKIRI) || s.players.p1.field.combinedBraves.some((b) => b.cardId === KAMIKIRI),
        "神話ブレイヴが1コストで召喚されている",
    )
    assert(effectiveBp(s, "p1", ally) === bpBefore + 3000, `味方BP+3000されるべき（実際: ${effectiveBp(s, "p1", ally)}）`)

    // e1 動かない: 手札に神話ブレイヴが無い（通常の剣刃ブレイヴのみ）ときはBP+3000されない
    const s2 = game("003-e1-ng")
    const ally2 = putSpirit(s2, "p1", VANILLA, 1)
    const bpBefore2 = effectiveBp(s2, "p1", ally2)
    s2.players.p1.hand = [SAGA_DRAGON, USUBAKAGEROU]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "神話ブレイヴ無しで召喚")
    assert(effectiveBp(s2, "p1", ally2) === bpBefore2, `神話ブレイヴを召喚していないのでBPは変わらない（実際: ${effectiveBp(s2, "p1", ally2)}）`)

    // e2 動く: Lv2合体アタック時、自BP以下の相手スピリットを破壊して1ドロー
    const s3 = game("003-e2-ok")
    const sp3 = putSpirit(s3, "p1", SAGA_DRAGON, 3)
    s3.players.p1.hand = [KAMIKIRI]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp3.instanceId }) === null, "合体召喚")
    const oppWeak = putSpirit(s3, "p2", VANILLA, 1)
    const handBefore = s3.players.p1.hand.length
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "合体サーガドラゴンでアタック")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "相手スピリットが破壊されている")
    assert(s3.players.p1.hand.length === handBefore + 1, `1ドローされるべき（実際: ${s3.players.p1.hand.length}）`)

    // e2 動かない: 相手のBPが自分より大きい（破壊できない）ときはドローできない
    const s4 = game("003-e2-ng")
    const sp4 = putSpirit(s4, "p1", SAGA_DRAGON, 3)
    s4.players.p1.hand = [KAMIKIRI]
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp4.instanceId }) === null, "合体召喚")
    const oppBig = putSpirit(s4, "p2", VALIVARTH, 5) // Lv3 BP15000 > サーガドラゴンLv2+カミキリBP12000
    assert(effectiveBp(s4, "p2", oppBig) > effectiveBp(s4, "p1", sp4), "相手の方がBPが高い前提")
    const handBefore4 = s4.players.p1.hand.length
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: sp4.instanceId }) === null, "アタック")
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "相手スピリットは破壊されない")
    assert(s4.players.p1.hand.length === handBefore4, `破壊できなかったのでドローされない（実際: ${s4.players.p1.hand.length}）`)
}

console.log("=== 2. BSC34-004 ウシルコブラ（e1 2枚オープン→オグドアド回収時のみ2コアを別々のスピリットへ除去可） ===")
{
    const OGDOAD_CARD = "BSC34-020" // 妖蛇神杖オグドアド
    // 動く: 妖蛇神杖オグドアドを手札に加えたとき、相手スピリット2体から1個ずつ計2個リザーブへ（spread）
    const s = game("004-e1-ogdoad", true)
    const oppA = putSpirit(s, "p2", VANILLA, 2)
    const oppB = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [USHIRU_COBRA]
    s.players.p1.deck = [OGDOAD_CARD, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ウシルコブラ召喚")
    // 候補が1枚（オグドアド）だけなので自動回収され、spread コア除去の選択が1個ずつ出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", `1個目の対象選択が出るべき（実際: ${s.pendingChoice?.kind}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "1個目をoppAから除去")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", `2個目の対象選択が出るべき（実際: ${s.pendingChoice?.kind}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "2個目をoppBから除去")
    assert(s.players.p1.hand.includes(OGDOAD_CARD), "妖蛇神杖オグドアドが手札に加わっている")
    assert(oppA.cores === 1 && oppB.cores === 1, `2体から1個ずつ計2個除かれているべき（実際: ${oppA.cores}, ${oppB.cores}）`)

    // 動かない: オグドアド以外の「妖蛇」を手札に加えたときはコア除去しない
    const s2 = game("004-e1-other", true)
    const opp2 = putSpirit(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [USHIRU_COBRA]
    s2.players.p1.deck = [SKEL_VIPER, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "ウシルコブラ召喚")
    assert(s2.pendingChoice === null, "オグドアド以外なのでコア除去選択は出ない")
    assert(s2.players.p1.hand.includes(SKEL_VIPER), "スケル・バイパーが手札に加わっている")
    assert(opp2.cores === 3, `相手スピリットのコアは減らない（実際: ${opp2.cores}）`)
}

console.log("=== 3. BSC34-021 蠱霊剣カミキリブレード（e1 合体アタック疲労+1コア / e2 【神技：3】疲労 or 疲労状態のみ重疲労） ===")
{
    // e1 動く: スピリット合体アタック時に相手スピリット1体疲労＋自分に1コア
    const s = game("021-e1")
    const host = putSpirit(s, "p1", SKEL_VIPER, 1)
    s.players.p1.hand = [KAMIKIRI]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "合体召喚")
    const opp = putSpirit(s, "p2", VANILLA, 1, false)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    assert(opp.isRested, "相手スピリットが疲労している")
    assert(host.cores === 2, `自身に1コア置かれるべき（実際: ${host.cores}）`)

    // e2 動く(モード0): 回復状態の相手スピリットを疲労させる（重疲労モードは選べない）
    const s2 = game("021-e2-exhaust", true)
    const gw2 = putGw(s2, "p1", APOLLON, 4)
    s2.players.p1.hand = [KAMIKIRI]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw2.instanceId }) === null, "創界神に合体")
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const oppFresh = putSpirit(s2, "p2", VANILLA, 1, false)
    enterAttackFlash(s2, "p1", atk2.instanceId, "p1")
    const err21a = handleAction(s2, "p1", { type: "activateAbility", instanceId: firstBraveId(gw2), effectId: "BSC34-021-e2" })
    assert(err21a === null, `神技：3を発揮（err: ${err21a}）`)
    // 疲労状態の相手がいないためモード0のみ有効（自動選択または1択）
    if (s2.pendingChoice) {
        if (s2.pendingChoice.kind === "option") {
            const opts = s2.pendingChoice.options ?? []
            assert(opts.length === 1, `回復相手のみなので重疲労モードは選べない（選択肢数: ${opts.length}）`)
            assert(handleAction(s2, "p1", { type: "resolveChoice", option: opts[0]! }) === null, "疲労モード選択")
        }
        if (s2.pendingChoice && s2.pendingChoice.kind === "target") {
            assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppFresh.instanceId }) === null, "対象選択")
        }
    }
    assert(gw2.cores === 1, `神技：3でコアが3減るべき（実際: ${gw2.cores}）`)
    assert(oppFresh.isRested && oppFresh.heavyRested !== true, "疲労状態になり、重疲労にはならない")

    // e2 動く(モード1): 疲労状態の相手スピリットを重疲労にできる
    const s3 = game("021-e2-heavy", true)
    const gw3 = putGw(s3, "p1", APOLLON, 4)
    s3.players.p1.hand = [KAMIKIRI]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw3.instanceId }) === null, "創界神に合体")
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    const oppRest = putSpirit(s3, "p2", VANILLA, 1, true)
    enterAttackFlash(s3, "p1", atk3.instanceId, "p1")
    const err21b = handleAction(s3, "p1", { type: "activateAbility", instanceId: firstBraveId(gw3), effectId: "BSC34-021-e2" })
    assert(err21b === null, `神技：3を発揮（err: ${err21b}）`)
    if (s3.pendingChoice && s3.pendingChoice.kind === "option") {
        const opts3 = s3.pendingChoice.options ?? []
        assert(
            handleAction(s3, "p1", { type: "resolveChoice", option: opts3[opts3.length - 1]! }) === null,
            "重疲労モード選択",
        )
    }
    if (s3.pendingChoice && s3.pendingChoice.kind === "target") {
        assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: oppRest.instanceId }) === null, "対象選択")
    }
    assert(oppRest.heavyRested === true, "疲労状態の相手スピリットが重疲労になっている")
}

console.log("=== 5. BSC34-022 月翼刃クレセントブーメラン（e1 全合体先でコスト0 / e2 重装甲紫青 / e3 相手アタック時神技1回復） ===")
{
    // e1: スピリット・アルティメット・創界神ネクサスどれに合体していてもコストは0（非合体時はundefined）
    const sSp = game("022-e1-sp")
    const spHost = putSpirit(sSp, "p1", SKEL_VIPER, 1) // コスト4
    const soloBrave = putSpirit(sSp, "p1", CRESCENT, 1)
    assert(braveCostAsFor(sSp, "p1", soloBrave) === undefined, "非合体時はコスト0化されない")
    sSp.players.p1.hand = [CRESCENT]
    assert(handleAction(sSp, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: spHost.instanceId }) === null, "スピリットに合体")
    assert(braveCostAsFor(sSp, "p1", spHost.braveRefs![0], spHost) === 0, "スピリット合体中ブレイヴのコストは0")
    // e2: 重装甲：紫/青を持つ
    const haColors = heavyArmorColorsOf(spHost, sSp)
    assert(haColors.includes("purple") && haColors.includes("blue"), `紫/青の重装甲を持つ（実際: ${haColors.join(",")}）`)
    assert(!haColors.includes("red"), "赤の重装甲は持たない")

    const sUlt = game("022-e1-ult")
    const ultHost = putSpirit(sUlt, "p1", GEREF, 3) // アルティメット コスト7
    sUlt.players.p1.hand = [CRESCENT]
    assert(handleAction(sUlt, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: ultHost.instanceId }) === null, "アルティメットに合体")
    assert(braveCostAsFor(sUlt, "p1", ultHost.braveRefs![0], ultHost) === 0, "アルティメット合体中ブレイヴのコストは0")

    const sGw = game("022-e1-gw")
    const gwHost = putGw(sGw, "p1", APOLLON, 3) // 創界神 コスト2
    sGw.players.p1.hand = [CRESCENT]
    assert(handleAction(sGw, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gwHost.instanceId }) === null, "創界神に合体")
    assert(braveCostAsFor(sGw, "p1", gwHost.braveRefs![0], gwHost) === 0, "創界神合体中ブレイヴのコストは0")

    // e3 動かない: 自分のアタックステップでは使えない
    const myRest = putSpirit(sGw, "p1", VANILLA, 1, true)
    const oppAtk = putSpirit(sGw, "p2", VANILLA, 1)
    enterAttackFlash(sGw, "p1", myRest.instanceId, "p1")
    assert(
        handleAction(sGw, "p1", { type: "activateAbility", instanceId: firstBraveId(gwHost), effectId: "BSC34-022-e3" }) !== null,
        "自分アタックステップでは神技：1を使えない",
    )

    // e3 動く＋ターン1回制限: 相手アタックステップで1回だけ自スピリットを回復できる
    enterAttackFlash(sGw, "p2", oppAtk.instanceId, "p1")
    const err22 = handleAction(sGw, "p1", { type: "activateAbility", instanceId: firstBraveId(gwHost), effectId: "BSC34-022-e3" })
    assert(err22 === null, `相手アタックステップで神技：1発揮（err: ${err22}）`)
    assert(!myRest.isRested, "自分のスピリットが回復している")
    assert(gwHost.cores === 2, `コアが1個減っている（実際: ${gwHost.cores}）`)
    myRest.isRested = true
    assert(
        handleAction(sGw, "p1", { type: "activateAbility", instanceId: firstBraveId(gwHost), effectId: "BSC34-022-e3" }) !== null,
        "ターンに1回なので2回目は使えない",
    )
}

console.log("=== 6. BSC34-023 生命護符アンク（e1 合体アタックでブロック不可 / e2 【神技：2】BP-6000→0破壊） ===")
{
    // e1 動く: 合体アタック時、相手スピリット1体をターン中ブロック不可にする
    const s = game("023-e1")
    const host = putSpirit(s, "p1", SKEL_VIPER, 1)
    s.players.p1.hand = [ANKH]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "合体召喚")
    const opp = putSpirit(s, "p2", VANILLA, 1, false)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    // フラッシュ終了後、ブロック不可なので opp でブロックできない
    while (s.isFlashTiming) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    }
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) !== null, "ブロック不可なのでブロックできない")

    // e2 動く: 【神技：2】でBP6000以下の相手スピリットをBP0にして破壊
    const s2 = game("023-e2-destroy")
    const gw2 = putGw(s2, "p1", APOLLON, 3)
    s2.players.p1.hand = [ANKH]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw2.instanceId }) === null, "創界神に合体")
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const oppSmall = putSpirit(s2, "p2", VANILLA, 1) // BP2000
    enterAttackFlash(s2, "p1", atk2.instanceId, "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: firstBraveId(gw2), effectId: "BSC34-023-e2" }) === null, "神技：2発揮")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "BP0になり破壊されている")

    // e2 動かない（破壊されない）: BPが6000より大きい相手はBP-6000されるが破壊されない
    const s3 = game("023-e2-survive")
    const gw3 = putGw(s3, "p1", APOLLON, 3)
    s3.players.p1.hand = [ANKH]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw3.instanceId }) === null, "創界神に合体")
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    const oppBig = putSpirit(s3, "p2", VALIVARTH, 1) // Lv1 BP7000
    enterAttackFlash(s3, "p1", atk3.instanceId, "p1")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: firstBraveId(gw3), effectId: "BSC34-023-e2" }) === null, "神技：2発揮")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "BP1000残りなので破壊されない")
    assert(effectiveBp(s3, "p2", oppBig) === 1000, `BPが6000下がり1000になるべき（実際: ${effectiveBp(s3, "p2", oppBig)}）`)
}

console.log("=== 7. BSC34-024 神海錨ポセイドンアンカー（e1 コスト7以下破壊+1コア / e2 【神域】互いのコスト6以下召喚時停止・7以上は不停止・コア2以下で不停止） ===")
{
    // e1 動く: コスト7以下を破壊して自身に1コア
    const s = game("024-e1-ok")
    const host = putSpirit(s, "p1", PHENIKIOS, 1) // コスト7（合体条件: コスト6以上）
    s.players.p1.hand = [POSEIDON_ANCHOR]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "スピリットに合体")
    const opp7 = putSpirit(s, "p2", PHENIKIOS, 1) // コスト7
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp7.instanceId), "コスト7の相手スピリットが破壊されている")
    assert(host.cores === 2, `破壊したので自身に1コア置かれる（実際: ${host.cores}）`)

    // e1 動かない: コスト8以上の相手しかいないときは破壊できずコアも増えない
    const s1Ng = game("024-e1-ng")
    const hostNg = putSpirit(s1Ng, "p1", PHENIKIOS, 1)
    s1Ng.players.p1.hand = [POSEIDON_ANCHOR]
    assert(handleAction(s1Ng, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: hostNg.instanceId }) === null, "スピリットに合体")
    const opp8 = putSpirit(s1Ng, "p2", VALIVARTH, 1) // コスト8
    assert(handleAction(s1Ng, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1Ng, "p1", { type: "attack", instanceId: hostNg.instanceId }) === null, "合体アタック")
    assert(s1Ng.players.p2.field.spirits.some((sp) => sp.instanceId === opp8.instanceId), "コスト8は破壊されない")
    assert(hostNg.cores === 1, `破壊できなかったのでコアは増えない（実際: ${hostNg.cores}）`)

    // e2 動く: 創界神コア3以上で「自分」のコスト4（スケル・バイパー）の召喚時ドローが止まる
    const s2 = game("024-e2-own-blocked")
    const gw2 = putGw(s2, "p1", APOLLON, 3)
    s2.players.p1.hand = [POSEIDON_ANCHOR]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw2.instanceId }) === null, "創界神に合体")
    s2.players.p1.hand = [SKEL_VIPER]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "自分のスケル・バイパー召喚")
    assert(s2.players.p1.hand.length === 0, `自分のコスト4召喚時ドローも止まるべき（手札: ${s2.players.p1.hand.length}）`)

    // e2 動く: 相手のコスト4（スケル・バイパー）の召喚時ドローも止まる
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand = [SKEL_VIPER]
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手のスケル・バイパー召喚")
    assert(s2.players.p2.hand.length === 0, `相手のコスト4召喚時ドローも止まるべき（手札: ${s2.players.p2.hand.length}）`)

    // e2 動かない(a): コスト7（原始鳥フェニキオス）の召喚時効果は止まらない
    s2.turnPlayer = "p1"
    s2.priorityPlayer = "p1"
    s2.phase = "main"
    s2.players.p1.reserve = 15
    const oppWeak = putSpirit(s2, "p2", VANILLA, 1) // BP2000
    s2.players.p1.hand = [PHENIKIOS]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "コスト7のフェニキオス召喚")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "コスト7の召喚時破壊は止まらない")

    // e2 動かない(b): 創界神のコアが2個になるとコスト4の召喚時効果は止まらない
    gw2.cores = 2
    s2.players.p1.reserve = 15
    s2.players.p1.hand = [SKEL_VIPER]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "コア2でスケル・バイパー召喚")
    assert(s2.players.p1.hand.length === 1, `コア2以下なので召喚時ドローが発揮するべき（手札: ${s2.players.p1.hand.length}）`)
}

console.log("=== 8. BSC34-X04 聖刻龍皇ジェフティック＝ジークフリード（召喚条件 / e1 煌臨 / e2 煌臨時神話・剣刃めくり＆Q19642全破棄 / e3 合体バトル中5枚戻し回復） ===")
{
    // 召喚条件: 武装スピリット/アルティメット無しでは通常召喚不可、有りなら可能
    const sSum = game("x04-summon-cond")
    sSum.players.p1.hand = [JEFTIC]
    assert(handleAction(sSum, "p1", { type: "summon", handIndex: 0 }) !== null, "武装無しでは召喚できない")
    putSpirit(sSum, "p1", GEREF, 3) // 武装アルティメット
    assert(handleAction(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "武装アルティメットがいれば召喚できる")

    // e1 & e2 動く: 白コスト5以上アルティメットへ煌臨 → 剣刃ブレイヴが出るまで破棄して1コストで召喚
    const s1 = game("x04-kourin-hit")
    const redSp = putSpirit(s1, "p1", PHENIKIOS, 1) // 赤スピリット（対象外）
    const ultHost = putSpirit(s1, "p1", GEREF, 3) // 白コスト7アルティメット（対象）
    s1.players.p1.hand = [JEFTIC]
    s1.players.p1.deck = [VANILLA, VANILLA, USUBAKAGEROU, VANILLA, VANILLA]
    enterAttackFlash(s1, "p1", ultHost.instanceId, "p1")
    assert(handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: redSp.instanceId }) !== null, "赤スピリットには煌臨できない")
    const errK1 = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ultHost.instanceId })
    assert(errK1 === null, `白コスト7アルティメットに煌臨（err: ${errK1}）`)
    assert(ultHost.cardId === JEFTIC, "ジェフティック＝ジークフリードが煌臨している")
    assert(
        s1.players.p1.field.spirits.some((sp) => sp.cardId === USUBAKAGEROU) || s1.players.p1.field.combinedBraves.some((b) => b.cardId === USUBAKAGEROU),
        "めくれた剣刃ブレイヴが1コストで召喚されている",
    )
    assert(s1.players.p1.deck.length === 2, `剣刃の3枚目で破棄が止まり残り2枚（実際: ${s1.players.p1.deck.length}）`)

    // e2 動かない（Q19642）: デッキに神話・剣刃が1枚も無いとき途中で止められずデッキが0枚になる
    const s2 = game("x04-kourin-miss")
    const ultHost2 = putSpirit(s2, "p1", GEREF, 3)
    s2.players.p1.hand = [JEFTIC]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    enterAttackFlash(s2, "p1", ultHost2.instanceId, "p1")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ultHost2.instanceId }) === null, "神話/剣刃無しデッキで煌臨")
    assert(s2.players.p1.deck.length === 0, `Q19642: 1枚も当たらずデッキが全部破棄されるべき（実際: ${s2.players.p1.deck.length}）`)

    // e3 動く & 動かない: Lv4合体バトル中フラッシュでトラッシュの武装5枚をデッキ下に戻して回復（4枚だと不可）
    const s3 = game("x04-e3")
    const jeftic = putSpirit(s3, "p1", JEFTIC, 4, true) // Lv4（必要コア3以上）かつ疲労状態
    s3.players.p1.hand = [CRESCENT]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: jeftic.instanceId }) === null, "アルティメットに合体")
    s3.players.p1.trashCards = [GEREF, GEREF, GEREF, GEREF] // 4枚（不足）
    enterAttackFlash(s3, "p1", jeftic.instanceId, "p1")
    assert(
        handleAction(s3, "p1", { type: "activateAbility", instanceId: jeftic.instanceId, effectId: "BSC34-X04-e3" }) !== null,
        "トラッシュ武装4枚では発揮できない",
    )
    s3.players.p1.trashCards.push(GEREF) // 5枚目を追加
    const deckBefore = s3.players.p1.deck.length
    assert(
        handleAction(s3, "p1", { type: "activateAbility", instanceId: jeftic.instanceId, effectId: "BSC34-X04-e3" }) === null,
        "トラッシュ武装5枚をデッキ下に戻して回復",
    )
    assert(!jeftic.isRested, "ジェフティック＝ジークフリードが回復している")
    assert(s3.players.p1.trashCards.length === 0, `トラッシュの武装5枚が戻されている（残り: ${s3.players.p1.trashCards.length}）`)
    assert(s3.players.p1.deck.length === deckBefore + 5, "デッキが5枚増えている")
}

console.log("=== 8. BSC34-020 妖蛇神杖オグドアド（e1 コア2個をリザーブへ / e2【神域】妖蛇のスピリットの効果はトラッシュへ） ===")
{
    const OGDOAD = "BSC34-020" // 紫・神話ブレイヴ・コスト5
    const OSIRIS = "BS44-X08" // 創界神オシリス
    const s = game("020-e1")
    const host = putSpirit(s, "p1", SAGA_DRAGON, 1)
    const target = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [OGDOAD]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "スピリットに合体")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    assert(target.cores === 1 && s.players.p2.reserve === reserveBefore + 2, "相手のスピリットのコア2個がリザーブに置かれる")

    const s2 = game("020-e2")
    const gw = putGw(s2, "p1", OSIRIS, 6)
    const snake = putSpirit(s2, "p1", SKEL_VIPER, 1)
    const other = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [OGDOAD]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw.instanceId }) === null, "創界神オシリスに合体")
    const redirected = (inst: typeof snake): boolean => coresToOpponentReserveGoToTrash(s2, "p2", "spirit", { pid: "p1", inst })
    assert(!redirected(snake), "メインステップでは働かない")
    s2.phase = "attack"
    assert(redirected(snake), "自分のアタックステップ・コア6個なら、妖蛇のスピリットの効果で働く")
    assert(!redirected(other), "妖蛇でないスピリットの効果では働かない")
    s2.turnPlayer = "p2"
    assert(!redirected(snake), "相手のアタックステップでは働かない")
    s2.turnPlayer = "p1"
    gw.cores = 5
    assert(!redirected(snake), "コア5個では働かない")

    // 効果を発揮できない発生源は働かない（BS42-018）
    const s3 = game("disabled-source")
    const wise = putSpirit(s3, "p1", "BS42-018", 1)
    const viper = putSpirit(s3, "p1", SKEL_VIPER, 1)
    const on = (): boolean => coresToOpponentReserveGoToTrash(s3, "p2", "spirit", { pid: "p1", inst: viper })
    assert(on(), "ワイズスネークがいれば働く")
    wise.timedEffectsDisabled = true
    assert(!on(), "ワイズスネークの効果が無効の間は働かない")
}

console.log("すべてのチェックに合格しました 🎉（part2260）")
