// smoke パート2192（BS48 神話ブレイヴ8枚：BS48-073・074・076・078・079・080・082・083 全17エントリの動作と不発条件）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { canBlock } from "../../shared/block"
import { setCardLookup } from "../../shared/cardDb"
import { directAttackFilter } from "../../shared/rules/activation"
import { burstActivationForbidden } from "../../shared/rules/constraints"
import { instBaseCost } from "../../shared/rules/level"

setCardLookup(getCard)

const RIG_VEDA = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤・神話ブレイヴ）
const GOD_EDGE = "BS48-074" // 神双刃ゴッドエッジ（赤・神話ブレイヴ）
const GOD_NAIL = "BS48-076" // 神魔爪ゴッドネイル（紫・神話ブレイヴ）
const GOD_FANG = "BS48-078" // 神刃牙ゴッドファング（緑・神話ブレイヴ）
const JEFT_GLYPH = "BS48-079" // 聖刻神銃ジェフト＝グリフ（白・神話ブレイヴ）
const GOD_LANCE = "BS48-080" // 神剛槍ゴッドランス（白・神話ブレイヴ）
const GOD_STAFF = "BS48-082" // 神星杖ゴッドスタッフ（黄・神話ブレイヴ）
const TRIAINA_GIGA = "BS48-083" // 神海三叉槍トリアイナ・ギガ（青・神話ブレイヴ）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ON_DESTROY_SP = "BS01-032" // Lv2(3コア): BP5000・破壊時に手札へ戻る
const COST5_SP = "BS01-067" // スワロウアイヴィー（緑・コスト5・BP3000）
const COST6_SP = "BS01-071" // 爆進獣ブランボアー（緑・コスト6・Lv1 BP5000 / Lv2 BP9000）
const COST7_SP = "BS48-013" // 海星龍デルピニオス（赤・コスト7）
const COST8_SP = "BS48-014" // 爆心龍マ・オン -龍態-（赤・コスト8・古竜）
const KORYU_SP = "BS01-021" // 焔竜魔人マ・グー（赤・コスト6・古竜）
const IGOU_SP = "BS47-065" // 神海賊 船医マキス（青・コスト4・異合）
const BUSO_ULT = "BS47-080" // 聖刻騎兵キャバルリー・アーネジェウ（白・コスト5・アルティメット・武装）
const OTHER_ULT = "BS47-078" // 天空の双璧イネブ・ヴァルチャー（緑・コスト8・アルティメット・爪鳥）
const NORMAL_BRAVE = "BS10-063" // 通常ブレイヴ（コスト4）
const BURST_DESTROY = "BS14-091" // 相手による自分のスピリット破壊後バースト

const GW_APOLLON = "BS44-X07" // 創界神アポローン（オリン）
const GW_THOTH = "BS47-X08" // 創界神トト（エジット）
const GW_POSEIDON = "BS47-X09" // 創界神ポセイドン（オリン）

const TEST_GW_INDIDA = "TEST-P2192-INDIDA-GW"

function registerTestCards(): void {
    const gwBase = getCard(GW_APOLLON)
    if (gwBase.type !== "nexus" || gwBase.nexusKind !== "grandwalker") {
        throw new Error("BS44-X07 is not a grandwalker")
    }
    const indidaGw: CardData = {
        ...gwBase,
        cardId: TEST_GW_INDIDA,
        name: "テスト転神インディーダ",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神", "インディーダ"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        effect: "【転神：1】テスト用インディーダ創界神",
        effects: [
            {
                id: `${TEST_GW_INDIDA}-e1`,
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
    CARD_DB.set(TEST_GW_INDIDA, indidaGw)
}

function cleanupTestCards(): void {
    CARD_DB.delete(TEST_GW_INDIDA)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineOnto(
    s: GameState,
    pid: PlayerId,
    host: ReturnType<typeof createInstance>,
    braveCardId: string,
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 1)
    s.players[pid].field.spirits.push(brave)
    const prevPhase = s.phase
    const prevTurn = s.turnPlayer
    const prevPrio = s.priorityPlayer
    const prevFlash = s.isFlashTiming
    s.phase = "main"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    s.isFlashTiming = false
    const err = handleAction(s, pid, { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    if (err !== null) throw new Error(`combineOnto(${braveCardId} -> ${host.cardId}) failed: ${err}`)
    s.phase = prevPhase
    s.turnPlayer = prevTurn
    s.priorityPlayer = prevPrio
    s.isFlashTiming = prevFlash
    return brave
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, flashPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.priorityPlayer = flashPid
    s.phase = "attack"
    s.isFlashTiming = true
    s.attackStepSeq = (s.attackStepSeq ?? 0) + 1
    s.battle = {
        attackerId: "dummy",
        attackerPlayer: attackerPid,
        defenderPlayer: attackerPid === "p1" ? "p2" : "p1",
        step: "flash1",
        flashPasses: 0,
    } as unknown as GameState["battle"]
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming && s.battle; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

registerTestCards()
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        for (const [id, name] of [
            [RIG_VEDA, "聖蓮神剣リグ・ヴェーダ"],
            [GOD_EDGE, "神双刃ゴッドエッジ"],
            [GOD_NAIL, "神魔爪ゴッドネイル"],
            [GOD_FANG, "神刃牙ゴッドファング"],
            [JEFT_GLYPH, "聖刻神銃ジェフト＝グリフ"],
            [GOD_LANCE, "神剛槍ゴッドランス"],
            [GOD_STAFF, "神星杖ゴッドスタッフ"],
            [TRIAINA_GIGA, "神海三叉槍トリアイナ・ギガ"],
        ] as const) {
            const c = getCard(id)
            assert(c.name === name && c.type === "brave" && c.braveKind === "saga", `${id} は神話ブレイヴ ${name}`)
        }
        assert(getCard(GW_THOTH).name === "創界神トト" && getCard(GW_POSEIDON).name === "創界神ポセイドン", "トト・ポセイドン確認")
        assert(getCard(KORYU_SP).family.includes("古竜") && getCard(KORYU_SP).cost === 6, "KORYU_SP確認")
        assert(getCard(IGOU_SP).family.includes("異合") && getCard(IGOU_SP).cost === 4, "IGOU_SP確認")
        assert(getCard(BUSO_ULT).type === "ultimate" && getCard(BUSO_ULT).family.includes("武装") && getCard(BUSO_ULT).cost === 5, "BUSO_ULT確認")
        assert(getCard(OTHER_ULT).type === "ultimate" && !getCard(OTHER_ULT).family.includes("武装"), "OTHER_ULT確認")
        assert(getCard(COST5_SP).cost === 5 && getCard(COST6_SP).cost === 6 && getCard(COST7_SP).cost === 7 && getCard(COST8_SP).cost === 8, "コスト確認")
    }

    console.log("=== 1. BS48-073 聖蓮神剣リグ・ヴェーダ ===")
    {
        // e1: 【スピリット合体中】指定アタック（スピリット・転神中創界神で有効、単独・非転神創界神では無効）
        const s = game("073-e1")
        s.phase = "attack"
        const sp = putSpirit(s, "p1", COST5_SP, 1)
        combineOnto(s, "p1", sp, RIG_VEDA)
        const oppSp = putSpirit(s, "p2", VANILLA, 1)
        oppSp.isRested = true
        const oppUlt = putSpirit(s, "p2", OTHER_ULT, 1)
        const df = directAttackFilter(s, "p1", sp)
        assert(df !== null && df.targetFilter === "any" && df.includeUltimate === true, "073-e1: スピリット合体中は相手スピリット/アルティメットを指定アタック可")
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "073-e1: 相手アルティメットへの指定アタックが通る")

        // 単独スピリット状態では不可
        const solo = putSpirit(s, "p1", RIG_VEDA, 1)
        assert(directAttackFilter(s, "p1", solo) === null, "073-e1: 非合体では指定アタック不可")

        // 【転神】中の創界神ネクサス合体でも有効、非転神では無効
        const s2 = game("073-e1-tenshin")
        const gw = putGw(s2, "p1", TEST_GW_INDIDA, 3)
        combineOnto(s2, "p1", gw, RIG_VEDA)
        const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
        assert(directAttackFilter(s2, "p1", gw) === null, "073-e1: 非転神創界神合体中は指定アタック不可")
        s2.phase = "main"
        s2.turnPlayer = "p1"
        s2.priorityPlayer = "p1"
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_INDIDA}-e1` }) === null, "転神起動")
        s2.phase = "attack"
        const df2 = directAttackFilter(s2, "p1", gw)
        assert(df2 !== null && df2.targetFilter === "any" && df2.includeUltimate === true, "073-e1: 【転神】中の創界神ネクサス合体でも指定アタック可")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: gw.instanceId, targetSpiritInstanceId: oppSp2.instanceId }) === null, "073-e1: 転神創界神での指定アタックが通る")
    }
    {
        // e2: 【ネクサス合体中】【神域】コア3個以上で古竜/創界神がブロックされたら相手スピリット/アルティメット1体破壊
        const s = game("073-e2-ok")
        const gw = putGw(s, "p1", TEST_GW_INDIDA, 3)
        combineOnto(s, "p1", gw, RIG_VEDA)
        const koryu = putSpirit(s, "p1", KORYU_SP, 1)
        const blocker = putSpirit(s, "p2", VANILLA, 1)
        const oppUlt = putSpirit(s, "p2", BUSO_ULT, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: koryu.instanceId }) === null, "古竜アタック")
        assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
        assert(s.players.p2.field.spirits.length < 2, "073-e2: コア3個以上で古竜がブロックされたら相手1体破壊")
        assert(s.players.p2.trashCards.includes(BUSO_ULT) || s.players.p2.trashCards.includes(VANILLA), "073-e2: 相手がトラッシュへ")

        // 別の創界神にコアがあっても合体先がコア2個以下なら不発
        const sNg = game("073-e2-other-gw")
        const gwLow = putGw(sNg, "p1", TEST_GW_INDIDA, 2)
        putGw(sNg, "p1", GW_APOLLON, 6)
        combineOnto(sNg, "p1", gwLow, RIG_VEDA)
        const koryu2 = putSpirit(sNg, "p1", KORYU_SP, 1)
        const blocker2 = putSpirit(sNg, "p2", COST6_SP, 4) // Lv2 BP9000 > KORYU_SP BP4000
        const oppOther = putSpirit(sNg, "p2", VANILLA, 1)
        sNg.phase = "attack"
        assert(handleAction(sNg, "p1", { type: "attack", instanceId: koryu2.instanceId }) === null, "古竜アタック")
        assert(declareBlock(sNg, "p2", blocker2.instanceId) === null, "ブロック宣言")
        assert(
            sNg.players.p2.field.spirits.some((x) => x.instanceId === blocker2.instanceId) &&
                sNg.players.p2.field.spirits.some((x) => x.instanceId === oppOther.instanceId),
            "073-e2: 合体先コア2個以下（別創界神6個）では不発",
        )

        // 系統違い（古竜/創界神以外）がブロックされても不発
        const sFam = game("073-e2-fam")
        const gw3 = putGw(sFam, "p1", TEST_GW_INDIDA, 4)
        combineOnto(sFam, "p1", gw3, RIG_VEDA)
        const nonKoryu = putSpirit(sFam, "p1", COST5_SP, 1)
        const blocker3 = putSpirit(sFam, "p2", COST6_SP, 4)
        const oppOther3 = putSpirit(sFam, "p2", VANILLA, 1)
        sFam.phase = "attack"
        assert(handleAction(sFam, "p1", { type: "attack", instanceId: nonKoryu.instanceId }) === null, "非古竜アタック")
        assert(declareBlock(sFam, "p2", blocker3.instanceId) === null, "ブロック宣言")
        assert(
            sFam.players.p2.field.spirits.some((x) => x.instanceId === blocker3.instanceId) &&
                sFam.players.p2.field.spirits.some((x) => x.instanceId === oppOther3.instanceId),
            "073-e2: 古竜/創界神以外がブロックされても不発",
        )
    }

    console.log("=== 2. BS48-074 神双刃ゴッドエッジ ===")
    {
        // e1: バトル破壊で回復＆ターンに1回（2回目不発）
        const s = game("074-e1-battle")
        const host = putSpirit(s, "p1", COST5_SP, 1) // BP3000 + 4000 = 7000
        combineOnto(s, "p1", host, GOD_EDGE)
        const opp1 = putSpirit(s, "p2", VANILLA, 1)
        const opp2 = putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "1回目アタック")
        assert(declareBlock(s, "p2", opp1.instanceId) === null, "1回目ブロック")
        passBothFlash(s)
        assert(!host.isRested, "074-e1: バトル破壊で回復する")

        // 2回目はターン1回で回復しない
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "2回目アタック")
        assert(declareBlock(s, "p2", opp2.instanceId) === null, "2回目ブロック")
        passBothFlash(s)
        assert(host.isRested, "074-e1: 同一ターン2回目の破壊では回復しない")

        // 効果破壊でも回復する
        const sEff = game("074-e1-effect")
        const hostEff = putSpirit(sEff, "p1", COST5_SP, 1)
        combineOnto(sEff, "p1", hostEff, GOD_EDGE)
        const oppEff = putSpirit(sEff, "p2", VANILLA, 1)
        sEff.phase = "attack"
        assert(handleAction(sEff, "p1", { type: "attack", instanceId: hostEff.instanceId }) === null, "アタック宣言")
        assert(hostEff.isRested, "アタックで疲労")
        destroySpirit(sEff, "p2", oppEff.instanceId, "destroy", {
            sourcePid: "p1",
            sourceInstanceId: hostEff.instanceId,
            sourceCardId: COST5_SP,
            sourceType: "spirit",
        })
        assert(!hostEff.isRested, "074-e1: アタック中の効果破壊でも回復する")
    }
    {
        // e2: 【ネクサス合体中】【神技：4】合体先コア4個ボイド置き→BP8000以下破壊＆破壊時効果不発
        const s = game("074-e2-ok")
        const gw = putGw(s, "p1", GW_APOLLON, 5)
        const brave = combineOnto(s, "p1", gw, GOD_EDGE)
        const oppTarget = putSpirit(s, "p2", ON_DESTROY_SP, 3) // Lv2 BP5000、破壊時手札戻り
        const handBefore = s.players.p2.hand.length
        enterAttackFlash(s, "p1", "p1")
        assert(
            handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-074-e2" }) === null,
            "074-e2: 神技4起動成功",
        )
        assert(gw.cores === 1, `074-e2: 合体先創界神のコアが4個減る（残り${gw.cores}）`)
        assert(s.players.p2.trashCards.includes(ON_DESTROY_SP) && s.players.p2.hand.length === handBefore, "074-e2: 破壊され破壊時効果は発揮されない")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "074-e2: 場から消えている")

        // 合体先コア3個（別創界神6個）では起動不可
        const sLow = game("074-e2-low")
        const gwLow = putGw(sLow, "p1", GW_APOLLON, 3)
        putGw(sLow, "p1", GW_THOTH, 6)
        const braveLow = combineOnto(sLow, "p1", gwLow, GOD_EDGE)
        putSpirit(sLow, "p2", VANILLA, 1)
        enterAttackFlash(sLow, "p1", "p1")
        assert(
            handleAction(sLow, "p1", { type: "activateAbility", instanceId: braveLow.instanceId, effectId: "BS48-074-e2" }) !== null,
            "074-e2: 合体先コア3個（別創界神6個）では起動不可",
        )

        // BP9000しかいない場合は起動不可
        const sHigh = game("074-e2-highbp")
        const gwHigh = putGw(sHigh, "p1", GW_APOLLON, 5)
        const braveHigh = combineOnto(sHigh, "p1", gwHigh, GOD_EDGE)
        putSpirit(sHigh, "p2", COST6_SP, 4) // Lv2 BP9000
        enterAttackFlash(sHigh, "p1", "p1")
        assert(
            handleAction(sHigh, "p1", { type: "activateAbility", instanceId: braveHigh.instanceId, effectId: "BS48-074-e2" }) !== null,
            "074-e2: BP9000のみでは起動不可",
        )
    }

    console.log("=== 3. BS48-076 神魔爪ゴッドネイル ===")
    {
        // 消滅で1ドロー
        const s = game("076-e1-vanish")
        const nail = putSpirit(s, "p1", GOD_NAIL, 1)
        const opp = putSpirit(s, "p2", VANILLA, 2)
        const handBefore = s.players.p1.hand.length
        fireSummonTrigger(s, "p1", nail)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "076-e1: コア2個除去で消滅")
        assert(s.players.p1.hand.length === handBefore + 1, "076-e1: 消滅したので1ドロー")

        // コア3個（消滅しない）→ドローしない
        const sNo = game("076-e1-novanish")
        const nail2 = putSpirit(sNo, "p1", GOD_NAIL, 1)
        const opp3 = putSpirit(sNo, "p2", VANILLA, 3)
        const handBefore2 = sNo.players.p1.hand.length
        fireSummonTrigger(sNo, "p1", nail2)
        assert(opp3.cores === 1, "076-e1: コアが3→1になる")
        assert(sNo.players.p1.hand.length === handBefore2, "076-e1: 消滅していないのでドローしない")

        // 1コアのスピリット2体がいるとき、1体からだけ除去（2体同時消滅しない）
        const sOne = game("076-e1-one")
        const nail3 = putSpirit(sOne, "p1", GOD_NAIL, 1)
        putSpirit(sOne, "p2", VANILLA, 1)
        putSpirit(sOne, "p2", VANILLA, 1)
        fireSummonTrigger(sOne, "p1", nail3)
        assert(sOne.players.p2.field.spirits.length === 1, "076-e1: 同じ1体から除去するため1体は残る")
    }

    console.log("=== 4. BS48-078 神刃牙ゴッドファング ===")
    {
        // e1: 疲労コスト6を手元に置く→コア+1
        const s = game("078-e1-c6")
        const host = putSpirit(s, "p1", COST5_SP, 1)
        combineOnto(s, "p1", host, GOD_FANG)
        const coresBefore = host.cores
        const opp6 = putSpirit(s, "p2", COST6_SP, 1)
        opp6.isRested = true
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
        assert(s.players.p2.tegamoto.includes(COST6_SP), "078-e1: コスト6を手元に置いた")
        assert(host.cores === coresBefore + 1, `078-e1: コスト6以下なのでボイドからコア+1（${coresBefore}->${host.cores}）`)

        // コスト7を手元に置く→手元には置くがコアは置かない
        const s7 = game("078-e1-c7")
        const host7 = putSpirit(s7, "p1", COST5_SP, 1)
        combineOnto(s7, "p1", host7, GOD_FANG)
        const coresBefore7 = host7.cores
        const opp7 = putSpirit(s7, "p2", COST7_SP, 1)
        opp7.isRested = true
        s7.phase = "attack"
        assert(handleAction(s7, "p1", { type: "attack", instanceId: host7.instanceId }) === null, "アタック")
        assert(s7.players.p2.tegamoto.includes(COST7_SP), "078-e1: コスト7を手元に置いた")
        assert(host7.cores === coresBefore7, `078-e1: コスト7以上なのでコアは置かない（${coresBefore7}->${host7.cores}）`)

        // 回復状態の相手スピリットのみ→手元に置けない
        const sUnrest = game("078-e1-unrested")
        const hostU = putSpirit(sUnrest, "p1", COST5_SP, 1)
        combineOnto(sUnrest, "p1", hostU, GOD_FANG)
        const coresBeforeU = hostU.cores
        putSpirit(sUnrest, "p2", COST6_SP, 1)
        sUnrest.phase = "attack"
        assert(handleAction(sUnrest, "p1", { type: "attack", instanceId: hostU.instanceId }) === null, "アタック")
        assert(sUnrest.players.p2.tegamoto.length === 0 && hostU.cores === coresBeforeU, "078-e1: 回復状態は対象外")
    }
    {
        // e2: 【ネクサス合体中】【神域】コア4個以上・コスト5以上アタック中は相手バースト不可
        const s = game("078-e2-ok")
        const gw = putGw(s, "p1", GW_APOLLON, 4)
        combineOnto(s, "p1", gw, GOD_FANG)
        const att5 = putSpirit(s, "p1", COST5_SP, 1)
        placeBurst(s, "p2", BURST_DESTROY)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: att5.instanceId }) === null, "コスト5アタック")
        assert(burstActivationForbidden(s, "p2", "ownSpiritDestroyed", BURST_DESTROY), "078-e2: コア4個以上・コスト5アタック中は相手バースト発動不可")

        // 合体先コア3個（別創界神6個）では封じない
        const sLow = game("078-e2-low")
        const gwLow = putGw(sLow, "p1", GW_APOLLON, 3)
        putGw(sLow, "p1", GW_THOTH, 6)
        combineOnto(sLow, "p1", gwLow, GOD_FANG)
        const att5b = putSpirit(sLow, "p1", COST5_SP, 1)
        placeBurst(sLow, "p2", BURST_DESTROY)
        sLow.phase = "attack"
        assert(handleAction(sLow, "p1", { type: "attack", instanceId: att5b.instanceId }) === null, "コスト5アタック")
        assert(!burstActivationForbidden(sLow, "p2", "ownSpiritDestroyed", BURST_DESTROY), "078-e2: 合体先コア3個（別創界神6個）ではバースト発動可")

        // コスト4以下のアタックでは封じない
        const sC4 = game("078-e2-c4")
        const gw4 = putGw(sC4, "p1", GW_APOLLON, 5)
        combineOnto(sC4, "p1", gw4, GOD_FANG)
        const att4 = putSpirit(sC4, "p1", IGOU_SP, 1) // コスト4
        placeBurst(sC4, "p2", BURST_DESTROY)
        sC4.phase = "attack"
        assert(handleAction(sC4, "p1", { type: "attack", instanceId: att4.instanceId }) === null, "コスト4アタック")
        assert(!burstActivationForbidden(sC4, "p2", "ownSpiritDestroyed", BURST_DESTROY), "078-e2: コスト4スピリットのアタック中はバースト発動可")
    }

    console.log("=== 5. BS48-079 聖刻神銃ジェフト＝グリフ ===")
    {
        // e1: 合体中コスト0
        const s = game("079-e1")
        const solo = putSpirit(s, "p1", JEFT_GLYPH, 1)
        assert(instBaseCost(solo) === 5, "079-e1: スピリット状態ではコスト5")
        const ult = putSpirit(s, "p1", BUSO_ULT, 1)
        combineOnto(s, "p1", ult, JEFT_GLYPH)
        assert(instBaseCost(ult) === 5, `079-e1: 合体中はブレイヴコスト0（合体コスト${instBaseCost(ult)}）`)
    }
    {
        // e2: 【アルティメット合体中】BP以下の相手スピリット1体をデッキ下へ
        const s = game("079-e2-ok")
        const ult = putSpirit(s, "p1", BUSO_ULT, 1)
        combineOnto(s, "p1", ult, JEFT_GLYPH)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        const deckBefore = s.players.p2.deck.length
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "アルティメットアタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "079-e2: 相手スピリットが場から消えた")
        assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "079-e2: デッキ下に戻った")

        // 相手がアルティメットのみなら対象外
        const sUlt = game("079-e2-opp-ult")
        const ult2 = putSpirit(sUlt, "p1", BUSO_ULT, 1)
        combineOnto(sUlt, "p1", ult2, JEFT_GLYPH)
        const oppUlt = putSpirit(sUlt, "p2", BUSO_ULT, 1)
        sUlt.phase = "attack"
        assert(handleAction(sUlt, "p1", { type: "attack", instanceId: ult2.instanceId }) === null, "アタック")
        assert(sUlt.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "079-e2: 相手アルティメットは対象外")
    }
    {
        // e3: 【ネクサス合体中】【神技：2】アタックステップに1回・武装アルティメット回復
        const s = game("079-e3")
        const thoth = putGw(s, "p1", GW_THOTH, 6)
        const brave = combineOnto(s, "p1", thoth, JEFT_GLYPH)
        const busoUlt = putSpirit(s, "p1", BUSO_ULT, 1)
        busoUlt.isRested = true
        enterAttackFlash(s, "p1", "p1")
        assert(
            handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-079-e3" }) === null,
            "079-e3: 1回目神技2起動",
        )
        assert(!busoUlt.isRested && thoth.cores === 4, "079-e3: トトのコア2個支払い＆武装アルティメット回復")

        // 同じアタックステップの2回目は不可
        busoUlt.isRested = true
        s.priorityPlayer = "p1"
        assert(
            handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-079-e3" }) !== null,
            "079-e3: 同一アタックステップ2回目は不可",
        )

        // 同じターンでも追加アタックステップ（attackStepSeq 増加）なら再び使える
        s.attackStepSeq = (s.attackStepSeq ?? 0) + 1
        s.priorityPlayer = "p1"
        assert(
            handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-079-e3" }) === null,
            "079-e3: 別アタックステップなら同一ターンでも再使用可",
        )
        assert(!busoUlt.isRested && thoth.cores === 2, "079-e3: 2つ目のアタックステップで回復＆コア2個支払い")

        // 武装以外のアルティメットしかいない場合は起動不可
        const sNg = game("079-e3-nonbuso")
        const thoth2 = putGw(sNg, "p1", GW_THOTH, 4)
        const brave2 = combineOnto(sNg, "p1", thoth2, JEFT_GLYPH)
        const otherUlt = putSpirit(sNg, "p1", OTHER_ULT, 1)
        otherUlt.isRested = true
        enterAttackFlash(sNg, "p2", "p1")
        assert(
            handleAction(sNg, "p1", { type: "activateAbility", instanceId: brave2.instanceId, effectId: "BS48-079-e3" }) !== null,
            "079-e3: 武装以外のアルティメットは対象外",
        )
    }

    console.log("=== 6. BS48-080 神剛槍ゴッドランス ===")
    {
        // e1: コスト5以下を手札に戻すと回復、2回目は手札に戻すが回復しない
        const s = game("080-e1-c5")
        const host = putSpirit(s, "p1", COST5_SP, 1)
        combineOnto(s, "p1", host, GOD_LANCE)
        putSpirit(s, "p2", COST5_SP, 1)
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "1回目アタック")
        assert(s.players.p2.field.spirits.length === 1 && !host.isRested, "080-e1: 1回目コスト5以下バウンス＆回復")

        // バトル終了させて2回目アタック
        s.battle = null
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "2回目アタック")
        assert(s.players.p2.field.spirits.length === 0 && host.isRested, "080-e1: 2回目も手札に戻すが、ターン1回のため回復しない")

        // コスト6を手札に戻したときは回復しない
        const s6 = game("080-e1-c6")
        const host6 = putSpirit(s6, "p1", COST5_SP, 1)
        combineOnto(s6, "p1", host6, GOD_LANCE)
        putSpirit(s6, "p2", COST6_SP, 1)
        s6.phase = "attack"
        assert(handleAction(s6, "p1", { type: "attack", instanceId: host6.instanceId }) === null, "コスト6対象アタック")
        assert(s6.players.p2.field.spirits.length === 0 && host6.isRested, "080-e1: コスト6を戻したときは回復しない")
    }
    {
        // e2: 【ネクサス合体中】【神域】コア5個以上・ブレイヴのコストを無視してコスト8以上は非合体スピリットにブロックされない
        const s = game("080-e2")
        const gw = putGw(s, "p1", GW_APOLLON, 5)
        combineOnto(s, "p1", gw, GOD_LANCE)
        const sp8 = putSpirit(s, "p1", COST8_SP, 1) // 元コスト8
        const sp5Combined = putSpirit(s, "p1", COST5_SP, 1) // 元コスト5 + ブレイヴ4 = 合計9
        combineOnto(s, "p1", sp5Combined, NORMAL_BRAVE)
        const oppUncombined = putSpirit(s, "p2", VANILLA, 1)
        const oppCombined = putSpirit(s, "p2", COST5_SP, 1)
        combineOnto(s, "p2", oppCombined, NORMAL_BRAVE)
        s.phase = "attack"
        assert(canBlock(s, "p2", oppUncombined, "p1", sp8) !== null, "080-e2: 元コスト8以上は相手の非合体スピリットからブロックされない")
        assert(canBlock(s, "p2", oppCombined, "p1", sp8) === null, "080-e2: 相手の合体スピリットからはブロックされる")
        assert(canBlock(s, "p2", oppUncombined, "p1", sp5Combined) === null, "080-e2: 元コスト5+ブレイヴ4(合計9)はブレイヴコスト無視で対象外")

        // 合体先コア4個（別創界神6個）では効かない
        const sLow = game("080-e2-low")
        const gwLow = putGw(sLow, "p1", GW_APOLLON, 4)
        putGw(sLow, "p1", GW_THOTH, 6)
        combineOnto(sLow, "p1", gwLow, GOD_LANCE)
        const sp8b = putSpirit(sLow, "p1", COST8_SP, 1)
        const oppU2 = putSpirit(sLow, "p2", VANILLA, 1)
        sLow.phase = "attack"
        assert(canBlock(sLow, "p2", oppU2, "p1", sp8b) === null, "080-e2: 合体先コア4個（別創界神6個）ではブロックされる")
    }

    console.log("=== 7. BS48-082 神星杖ゴッドスタッフ ===")
    {
        // e1: 合体中コスト0
        const s = game("082-e1")
        const ult = putSpirit(s, "p1", BUSO_ULT, 1)
        combineOnto(s, "p1", ult, GOD_STAFF)
        assert(instBaseCost(ult) === 5, `082-e1: 合体中はブレイヴコスト0（合体コスト${instBaseCost(ult)}）`)
    }
    {
        // e2: 【アルティメット合体中】BP-8000、BP0で破壊（BP9000は残る）
        const s = game("082-e2-destroy")
        const ult = putSpirit(s, "p1", BUSO_ULT, 1)
        combineOnto(s, "p1", ult, GOD_STAFF)
        const oppLow = putSpirit(s, "p2", COST6_SP, 1) // Lv1 BP5000
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "アタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "082-e2: BP5000にBP-8000でBP0破壊")

        const sSurv = game("082-e2-survive")
        const ult2 = putSpirit(sSurv, "p1", BUSO_ULT, 1)
        combineOnto(sSurv, "p1", ult2, GOD_STAFF)
        const oppHigh = putSpirit(sSurv, "p2", COST6_SP, 4) // Lv2 BP9000
        sSurv.phase = "attack"
        assert(handleAction(sSurv, "p1", { type: "attack", instanceId: ult2.instanceId }) === null, "アタック")
        assert(sSurv.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "082-e2: BP9000はBP1000で破壊されない")
        assert(effectiveBp(sSurv, "p2", oppHigh) === 1000, `082-e2: BP9000-8000=1000（${effectiveBp(sSurv, "p2", oppHigh)}）`)
    }
    {
        // e3: 【ネクサス合体中】【神技：3】合体先コア3個ボイド＋自分ライフ1個トラッシュ→相手スピリット/アルティメット1体をデッキ下
        const s = game("082-e3-ok")
        const gw = putGw(s, "p1", GW_APOLLON, 4)
        const brave = combineOnto(s, "p1", gw, GOD_STAFF)
        s.players.p1.life = 3
        const trashBefore = s.players.p1.trashCores
        const oppUlt = putSpirit(s, "p2", OTHER_ULT, 1)
        enterAttackFlash(s, "p1", "p1")
        const err82 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-082-e3" })
        assert(err82 === null, `082-e3: 神技3起動成功（err=${err82}）`)
        assert(gw.cores === 1, "082-e3: 合体先創界神のコア3個ボイド")
        assert(s.players.p1.life === 2 && s.players.p1.trashCores === trashBefore + 1, "082-e3: 自分ライフ1個を自分トラッシュへ")
        assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "082-e3: 相手アルティメットがデッキ下へ")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === OTHER_ULT, "082-e3: デッキ底に置かれた")

        // ライフ0では神技コアが足りていても発揮不可
        const sNoLife = game("082-e3-nolife")
        const gw2 = putGw(sNoLife, "p1", GW_APOLLON, 5)
        const brave2 = combineOnto(sNoLife, "p1", gw2, GOD_STAFF)
        sNoLife.players.p1.life = 0
        putSpirit(sNoLife, "p2", VANILLA, 1)
        enterAttackFlash(sNoLife, "p1", "p1")
        assert(
            handleAction(sNoLife, "p1", { type: "activateAbility", instanceId: brave2.instanceId, effectId: "BS48-082-e3" }) !== null,
            "082-e3: ライフ0では起動不可",
        )
        assert(gw2.cores === 5, "082-e3: 起動不可時は創界神コアも減らない")

        // 合体先コア2個（別創界神5個）では起動不可
        const sLow = game("082-e3-low")
        const gwLow = putGw(sLow, "p1", GW_APOLLON, 2)
        putGw(sLow, "p1", GW_THOTH, 5)
        const braveLow = combineOnto(sLow, "p1", gwLow, GOD_STAFF)
        putSpirit(sLow, "p2", VANILLA, 1)
        enterAttackFlash(sLow, "p1", "p1")
        assert(
            handleAction(sLow, "p1", { type: "activateAbility", instanceId: braveLow.instanceId, effectId: "BS48-082-e3" }) !== null,
            "082-e3: 合体先コア2個（別創界神5個）では起動不可",
        )
    }

    console.log("=== 8. BS48-083 神海三叉槍トリアイナ・ギガ ===")
    {
        // e1: 【スピリット合体中】相手デッキ上から3枚破棄（IGOU_SP の【粉砕】Lv1=1枚 + 本効果3枚 = 計4枚）
        const s = game("083-e1-ok")
        const host = putSpirit(s, "p1", IGOU_SP, 1)
        combineOnto(s, "p1", host, TRIAINA_GIGA)
        const deckBefore = s.players.p2.deck.length
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "異合スピリットアタック")
        assert(s.players.p2.deck.length === deckBefore - 4, `083-e1: 相手デッキ3枚破棄（粉砕1枚＋本効果3枚: ${deckBefore}->${s.players.p2.deck.length}）`)

        // 非合体では破棄しない
        const sSolo = game("083-e1-solo")
        const solo = putSpirit(sSolo, "p1", TRIAINA_GIGA, 1)
        const deckBefore2 = sSolo.players.p2.deck.length
        sSolo.phase = "attack"
        assert(handleAction(sSolo, "p1", { type: "attack", instanceId: solo.instanceId }) === null, "単独アタック")
        assert(sSolo.players.p2.deck.length === deckBefore2, "083-e1: 非合体ではデッキ破棄しない")
    }
    {
        // e2: 【ネクサス合体中】【神域】コア3個以上・異合スピリットアタック時にボイドからコア1個を異合スピリットへ
        const s = game("083-e2-ok")
        const pos = putGw(s, "p1", GW_POSEIDON, 3)
        combineOnto(s, "p1", pos, TRIAINA_GIGA)
        const igou = putSpirit(s, "p1", IGOU_SP, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: igou.instanceId }) === null, "異合アタック")
        assert(igou.cores === 2, `083-e2: コア3個以上のポセイドン合体で異合スピリットにコア+1（${igou.cores}）`)

        // 合体先コア2個（別創界神5個）では不発
        const sLow = game("083-e2-low")
        const posLow = putGw(sLow, "p1", GW_POSEIDON, 2)
        putGw(sLow, "p1", GW_APOLLON, 5)
        combineOnto(sLow, "p1", posLow, TRIAINA_GIGA)
        const igou2 = putSpirit(sLow, "p1", IGOU_SP, 1)
        sLow.phase = "attack"
        assert(handleAction(sLow, "p1", { type: "attack", instanceId: igou2.instanceId }) === null, "異合アタック")
        assert(igou2.cores === 1, "083-e2: 合体先コア2個（別創界神5個）では不発")

        // 非異合スピリットのアタックでは不発
        const sOther = game("083-e2-nonigou")
        const pos3 = putGw(sOther, "p1", GW_POSEIDON, 4)
        combineOnto(sOther, "p1", pos3, TRIAINA_GIGA)
        const nonIgou = putSpirit(sOther, "p1", COST5_SP, 1)
        const igou3 = putSpirit(sOther, "p1", IGOU_SP, 1)
        sOther.phase = "attack"
        assert(handleAction(sOther, "p1", { type: "attack", instanceId: nonIgou.instanceId }) === null, "非異合アタック")
        assert(igou3.cores === 1 && nonIgou.cores === 1, "083-e2: 非異合スピリットのアタックでは不発")
    }
} finally {
    cleanupTestCards()
}

console.log("すべてのチェックに合格しました 🎉（part2192）")
