// smoke パート1456（BS34 u04：F6 costMod 拡張・F7 levelAs 対象条件・F8 fieldEvent killerIsSelf、および全5枚の疎通）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ENBU = "BS34-061" // 炎武の紋（赤・ネクサス・コスト4）
const RYUKON = "BS34-072" // 龍魂乱舞（赤・マジック・コスト3・Sバースト）
const ENDAIKABUKI = "BS34-073" // 焔大傾奇（赤・マジック・コスト5・フラッシュ）
const IZANA = "BS34-CP01" // 爆炎の起導士イザナ（赤・スピリット・コスト5・起導：赤）
const LEON = "BS34-CP07" // 戦国六武将レオンランサー（赤・アルティメット・コスト8・皇獣）

const GYUMONJI = "BS32-X01" // 戦国覇王ギュウモンジ（赤・スピリット・コスト8・主君/皇獣・Lv1-3）
const HIEN = "BS31-003" // ヒエンドラゴン（赤・スピリット・コスト3・家臣/武竜・Lv1 BP3000）
const SEIKAI = "BS31-064" // 青海童子（青・スピリット・コスト3・家臣/闘神）
const CHEETAH = "BS31-006" // ホムラチーター（赤・スピリット・皇獣・Lv1 BP4000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BLUE_SBURST = "BS32-054" // 鉄拳明王（青・スピリット・Sバースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ENBU).name === "炎武の紋" && getCard(ENBU).type === "nexus", "BS34-061 は炎武の紋")
    assert(getCard(RYUKON).name === "龍魂乱舞" && getCard(RYUKON).type === "magic", "BS34-072 は龍魂乱舞")
    assert(getCard(ENDAIKABUKI).name === "焔大傾奇" && getCard(ENDAIKABUKI).type === "magic", "BS34-073 は焔大傾奇")
    assert(getCard(IZANA).name === "爆炎の起導士イザナ" && getCard(IZANA).type === "spirit", "BS34-CP01 は爆炎の起導士イザナ")
    assert(getCard(LEON).name === "戦国六武将レオンランサー" && getCard(LEON).type === "ultimate", "BS34-CP07 は戦国六武将レオンランサー")
    assert(getCard(GYUMONJI).family.includes("主君") && getCard(GYUMONJI).colors.includes("red"), "GYUMONJI は赤の主君")
    assert(getCard(HIEN).family.includes("家臣") && getCard(HIEN).colors.includes("red"), "HIEN は赤の家臣")
    assert(getCard(SEIKAI).family.includes("家臣") && getCard(SEIKAI).colors.includes("blue"), "SEIKAI は青の家臣")
    assert(getCard(CHEETAH).family.includes("皇獣"), "CHEETAH は皇獣")
    assert(getCard(BLUE_SBURST).colors.includes("blue"), "BLUE_SBURST は青")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soulCoreOn = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (soulCoreOn) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, soulCoreOn = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (soulCoreOn) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && !s.pendingChoice && guard++ < 10) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function resolveAllFirst(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            break
        }
    }
}

console.log("=== 1. F6: BS34-061 炎武の紋 Lv1・Lv2（動く／動かない） ===")
{
    const s = game("f6-works")
    putNexus(s, "p1", ENBU, 0) // 赤シンボル1
    putSpirit(s, "p1", HIEN, 1) // 家臣1・赤シンボル1
    putSpirit(s, "p1", HIEN, 1) // 家臣2・赤シンボル1
    // ギュウモンジ：コスト8・赤軽減4。赤シンボル3で軽減後5、家臣2体で-2 → 実コスト3
    const costHand = effectiveCost(s, "p1", getCard(GYUMONJI))
    assert(costHand === 3, `F6動く: 家臣2体で手札の主君コストが3になる（実際: ${costHand}）`)

    // 動かない：トラッシュの主君カードは下がらない（8-3=5）
    const costTrash = effectiveCost(s, "p1", getCard(GYUMONJI), false, [], false, false, false, "trash")
    assert(costTrash === 5, `F6動かない: トラッシュの主君カードは下がらない（実際: ${costTrash}）`)

    // 動かない：主君でないスピリットカード（HIEN コスト3・赤軽減1 → 2）は下がらない
    const costNonShukun = effectiveCost(s, "p1", getCard(HIEN))
    assert(costNonShukun === 2, `F6動かない: 非主君スピリットは下がらない（実際: ${costNonShukun}）`)

    // 動かない：相手の手札の主君は下がらない（相手赤シンボル0 → 8）
    const costOpp = effectiveCost(s, "p2", getCard(GYUMONJI))
    assert(costOpp === 8, `F6動かない: 相手の手札の主君は下がらない（実際: ${costOpp}）`)
}

console.log("=== 2. F7: BS34-061 炎武の紋 Lv2（動く／動かない） ===")
{
    const s = game("f7-works")
    putNexus(s, "p1", ENBU, 1) // Lv2
    const shukun = putSpirit(s, "p1", GYUMONJI, 1) // 赤の主君（コア1＝素Lv1、最高Lv3）
    putSpirit(s, "p1", HIEN, 1) // 赤の家臣
    assert(currentLevel(shukun).level === 3, `F7動く: 赤の家臣がいる間、赤の主君は最高Lv3（実際: ${currentLevel(shukun).level}）`)

    // 動かない：家臣が青だけなら赤の主君は通常Lv1
    const s2 = game("f7-wrong-color")
    putNexus(s2, "p1", ENBU, 1) // Lv2
    const shukun2 = putSpirit(s2, "p1", GYUMONJI, 1)
    putSpirit(s2, "p1", SEIKAI, 1) // 青の家臣
    assert(currentLevel(shukun2).level === 1, `F7動かない: 青の家臣のみでは赤の主君はLv1（実際: ${currentLevel(shukun2).level}）`)

    // 動かない：炎武の紋がLv1では効かない
    const s3 = game("f7-lv1")
    putNexus(s3, "p1", ENBU, 0) // Lv1
    const shukun3 = putSpirit(s3, "p1", GYUMONJI, 1)
    putSpirit(s3, "p1", HIEN, 1)
    assert(currentLevel(shukun3).level === 1, `F7動かない: 炎武の紋Lv1では効かない（実際: ${currentLevel(shukun3).level}）`)
}

console.log("=== 3. F8: BS34-CP07 レオンランサー Lv4・Lv5 killerIsSelf（動く／動かない） ===")
{
    // 動く（効果破壊・ソウルコアあり）
    const s = game("f8-effect")
    const leon = putUltimate(s, "p1", LEON, 3) // Lv4 BP18000
    putSpirit(s, "p2", VANILLA, 1, true) // ソウルコアあり BP1000（アタック時BP10000以下破壊）
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: leon.instanceId })
    assert(s.players.p2.life === 4, `F8動く(効果破壊): 相手ライフが4になる（実際: ${s.players.p2.life}）`)

    // 動く（バトル破壊・ソウルコアあり）
    const sBattle = game("f8-battle-pure")
    const leonB = putUltimate(sBattle, "p1", LEON, 3) // Lv4 BP18000
    const oppB = putSpirit(sBattle, "p2", GYUMONJI, 3, true) // Lv2 BP12000（アタック時BP10000以下破壊の対象外）
    sBattle.phase = "attack"
    handleAction(sBattle, "p1", { type: "attack", instanceId: leonB.instanceId })
    closeFlash(sBattle)
    declareBlock(sBattle, "p2", oppB.instanceId)
    closeFlash(sBattle)
    assert(sBattle.players.p2.life === 4, `F8動く(バトル破壊): 相手ライフが4になる（実際: ${sBattle.players.p2.life}）`)

    // 動く（相打ち・Q19444）
    const sDraw = game("f8-mutual")
    const leonD = putUltimate(sDraw, "p1", LEON, 3) // Lv4 BP18000
    const oppD = putSpirit(sDraw, "p2", GYUMONJI, 4, true) // Lv3 BP15000
    oppD.battleBpBuff = 3000 // 実効BP18000（同BP相打ち）
    sDraw.phase = "attack"
    handleAction(sDraw, "p1", { type: "attack", instanceId: leonD.instanceId })
    closeFlash(sDraw)
    declareBlock(sDraw, "p2", oppD.instanceId)
    closeFlash(sDraw)
    assert(sDraw.players.p2.life === 4, `F8動く(相打ち): 相手ライフが4になる（実際: ${sDraw.players.p2.life}）`)

    // 動かない：別の自分のスピリットがソウルコア持ち相手スピリットを破壊しても発火しない
    const sOther = game("f8-other-killer")
    putUltimate(sOther, "p1", LEON, 3) // Lv4 で場にいるだけ
    const other = putSpirit(sOther, "p1", HIEN, 1) // BP3000
    const oppO = putSpirit(sOther, "p2", VANILLA, 1, true) // BP1000 ソウルコアあり
    sOther.phase = "attack"
    handleAction(sOther, "p1", { type: "attack", instanceId: other.instanceId })
    closeFlash(sOther)
    declareBlock(sOther, "p2", oppO.instanceId)
    closeFlash(sOther)
    assert(sOther.players.p2.life === 5, `F8動かない(別個体破壊): 相手ライフは5のまま（実際: ${sOther.players.p2.life}）`)

    // 動かない：ソウルコアの無い相手スピリットを破壊しても発火しない
    const sNoSc = game("f8-no-sc")
    const leonN = putUltimate(sNoSc, "p1", LEON, 3) // Lv4
    putSpirit(sNoSc, "p2", VANILLA, 1, false) // ソウルコアなし
    sNoSc.phase = "attack"
    handleAction(sNoSc, "p1", { type: "attack", instanceId: leonN.instanceId })
    assert(sNoSc.players.p2.life === 5, `F8動かない(ソウルコアなし): 相手ライフは5のまま（実際: ${sNoSc.players.p2.life}）`)

    // 動かない：相手のアルティメット（ソウルコアあり）を破壊しても発火しない
    const sUlt = game("f8-opp-ult")
    const leonU = putUltimate(sUlt, "p1", LEON, 3) // Lv4 BP18000
    const oppU = putUltimate(sUlt, "p2", LEON, 1, true) // Lv3 BP12000 ソウルコアあり
    sUlt.phase = "attack"
    handleAction(sUlt, "p1", { type: "attack", instanceId: leonU.instanceId })
    closeFlash(sUlt)
    declareBlock(sUlt, "p2", oppU.instanceId)
    closeFlash(sUlt)
    assert(sUlt.players.p2.life === 5, `F8動かない(相手アルティメット破壊): 相手ライフは5のまま（実際: ${sUlt.players.p2.life}）`)
}

console.log("=== 4. BS34-CP07 ソウルドライブ ===")
{
    const s = game("cp07-souldrive", true)
    const leon = putUltimate(s, "p1", LEON, 3, true) // Lv4 ソウルコアあり
    putSpirit(s, "p2", HIEN, 1) // BP3000
    putUltimate(s, "p2", LEON, 1) // Lv3 BP12000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: leon.instanceId })
    assert(s.pendingChoice?.kind === "option", "ソウルドライブのモード選択が出る")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[1]! })
    }
    resolveAllFirst(s)
    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアがゲームから除外される")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "BP20000以下の相手スピリット/アルティメットすべてが破壊される")
}

console.log("=== 5. BS34-072 龍魂乱舞（Sバースト＋メイン） ===")
{
    const s = game("072-burst", true)
    s.turnPlayer = "p2"
    placeBurst(s, "p1", RYUKON)
    const oppSp = putSpirit(s, "p2", HIEN, 1) // BP3000（5000以下）
    putNexus(s, "p2", ENBU, 0)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, HIEN, VANILLA] // 上から5枚に武竜 HIEN が1枚
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    resolveAllFirst(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "相手スピリット1体と相手ネクサス1つを破壊")
    assert(s.players.p1.hand.includes(HIEN), "武竜スピリット1枚を手札に加える")
}

console.log("=== 6. BS34-073 焔大傾奇（ソウルコアあり／なし） ===")
{
    const s = game("073-sc")
    const k1 = putSpirit(s, "p1", CHEETAH, 1)
    k1.isRested = true
    const k2 = putUltimate(s, "p1", LEON, 1)
    k2.isRested = true
    putSpirit(s, "p2", CHEETAH, 1) // BP4000
    putSpirit(s, "p2", HIEN, 1) // BP3000（合計7000）
    s.players.p1.hand = [ENDAIKABUKI]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: putSpirit(s, "p1", VANILLA, 1).instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(s.players.p2.field.spirits.length === 0, "BP合計7000の相手スピリット2体を破壊")
    assert(!k1.isRested && !k2.isRested, "ソウルコア使用時、皇獣のスピリット/アルティメット2体が回復")

    const sNo = game("073-nosc")
    const kNo = putSpirit(sNo, "p1", CHEETAH, 1)
    kNo.isRested = true
    putSpirit(sNo, "p2", HIEN, 1) // BP3000
    sNo.players.p1.hand = [ENDAIKABUKI]
    sNo.phase = "attack"
    handleAction(sNo, "p1", { type: "attack", instanceId: putSpirit(sNo, "p1", VANILLA, 1).instanceId })
    handleAction(sNo, "p2", { type: "pass" })
    handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: false })
    assert(kNo.isRested, "ソウルコア未使用時は回復しない")
}

console.log("=== 7. BS34-CP01 爆炎の起導士イザナ（起導：赤・バトル時セット） ===")
{
    const s = game("cp01-kido")
    placeBurst(s, "p1", RYUKON) // 赤のSバースト
    putSpirit(s, "p2", HIEN, 1)
    s.players.p1.hand = [IZANA, RYUKON]
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3, paySoulCoreFromReserve: true })
    resolveAllFirst(s)
    assert(!s.players.p1.burstSet, "起導で赤のSバーストが発動した")
    assert(s.players.p1.hand.length === 2, `バースト発動後に1枚ドローした（手札: ${s.players.p1.hand.length}）`)

    // Lv2 バトル時：手札のバースト持ちカードをセットできる
    const izana = s.players.p1.field.spirits.find((sp) => sp.cardId === IZANA)!
    assert(currentLevel(izana).level === 2, "イザナはLv2")
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: izana.instanceId })
    resolveAllFirst(s)
    assert(s.players.p1.burstSet === true, "Lv2バトル時効果で手札のバーストをセットした")
}

console.log("すべてのチェックに合格しました 🎉（part1456）")
