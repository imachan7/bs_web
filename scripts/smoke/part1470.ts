// smoke パート1470（BS34 u14：BS34-039 源氏八騎 八龍。設計: BS34_PLAN_white.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    getCard,
    giveBp,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolColors } from "../../shared/rules/symbols"
import { activeConstraints, cantBlockReason, hasSuperArmorAgainst } from "../../shared/rules/constraints"

const HACHI = "BS34-039" // 源氏八騎 八龍（白・スピリット・コスト8・軽減白3・Lv1:1/8000, Lv2:3/16000・シンボル白2）
const GENJI_1 = "BS31-041" // 源氏八騎 日数ディフェンダー（白・スピリット・コスト3・Lv1:1/3000, Lv2:2/6000・シンボル白1・Lv2で源氏に超装甲紫/青）
const GENJI_2 = "BS33-038" // 源氏八騎 沢瀉・ザ・ブシドー（白・スピリット・コスト6・Lv1:1/5000・シンボル白1）
const FENRIR = "BS10-071" // フェンリルキャノンType-B（白・ブレイヴ・コスト4・合体条件コスト4以上・合体BP+3000・シンボル白1）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HACHI).name === "源氏八騎 八龍" && getCard(HACHI).type === "spirit" && getCard(HACHI).cost === 8, "HACHIは源氏八騎 八龍")
    assert(getCard(GENJI_1).name === "源氏八騎 日数ディフェンダー" && getCard(GENJI_1).type === "spirit", "GENJI_1は源氏スピリット")
    assert(getCard(GENJI_2).name === "源氏八騎 沢瀉・ザ・ブシドー" && getCard(GENJI_2).type === "spirit", "GENJI_2は源氏スピリット")
    assert(getCard(FENRIR).name === "フェンリルキャノンType-B" && getCard(FENRIR).type === "brave", "FENRIRは白ブレイヴ")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 039-1: 自分の「源氏」スピリット1体につき手札のこのカードのコスト-1（軽減より先） ===")
{
    const s = game("039-1-ok")
    // 白シンボルを持たない「源氏」を検証するため、まず白3体（シンボル3つ）での軽減込みコストを見る
    put(s, "p1", GENJI_1, 1)
    put(s, "p1", GENJI_1, 1)
    put(s, "p1", GENJI_2, 1)
    // 相手の「源氏」スピリットと、自分の「源氏」名アルティメットは数えない
    put(s, "p2", GENJI_1, 1)
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    ult.namesAsContinuous = ["源氏"]

    // 手札: コスト8 - 3（自分の源氏スピリット3体）= 5 → 白軽減3つで支払いは2
    assert(effectiveCost(s, "p1", getCard(HACHI)) === 2, "手札の八龍のコストが8-3-3=2になる（相手源氏・自分の源氏アルティメットは数えない）")
    // 手札以外（fromHand: false）ではこの節でコストは下がらない（8から白軽減3で5）
    assert(effectiveCost(s, "p1", getCard(HACHI), false, [], false, false) === 5, "手札以外では039-1のコスト-1が効かない")
}

console.log("=== 2. 039-2: Lv1･Lv2『相手のアタックステップ』疲労状態でブロックできる ===")
{
    // 動く: 相手のアタックステップに疲労状態の八龍（Lv1）がブロックできる
    const s1 = game("039-2-ok")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const hachi = put(s1, "p1", HACHI, 1)
    hachi.isRested = true
    const atk = put(s1, "p2", VANILLA, 1)
    assert(cantBlockReason(s1, "p1", hachi, "p2", atk) === null, "相手のアタックステップでは疲労状態でブロック可能")
    const atkRes = act(s1, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(atkRes === null, "相手がアタックできる")
    // フラッシュウィンドウを閉じてブロック宣言へ
    act(s1, "p1", { type: "pass" })
    act(s1, "p2", { type: "pass" })
    const blkRes = declareBlock(s1, "p1", hachi.instanceId)
    assert(blkRes === null, "疲労状態の八龍がブロック宣言できる")

    // 動かない: 自分のアタックステップでは疲労状態でブロックできない
    const s2 = game("039-2-own")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const hachiOwn = put(s2, "p1", HACHI, 1)
    hachiOwn.isRested = true
    assert(!activeConstraints(s2, "p1", hachiOwn).some((c) => c.type === "canBlockWhileRested"), "自分のアタックステップでは疲労状態でブロックできない")
}

console.log("=== 3. 039-3: Lv2＋ソウルコアで「源氏」スピリットすべてのLv・BP・シンボルをこのスピリットと同じにする ===")
{
    const s = game("039-3-ok")
    const hachi = put(s, "p1", HACHI, 3) // Lv2 (BP 16000, シンボル白2)
    // ブレイヴを八龍に合体させる（BP+3000 → 19000、シンボル白1追加 → 白3）
    const braveHachi = createInstance(FENRIR, s.turn, 0)
    s.players.p1.field.combinedBraves.push(braveHachi)
    hachi.braveRefs = [{ slot: "single", instanceId: braveHachi.instanceId }]

    // 受け手1: 源氏八騎 日数ディフェンダー（コア1: 素はLv1・BP3000・シンボル白1）
    const genji1 = put(s, "p1", GENJI_1, 1)
    // 受け手2: 別の源氏八騎 八龍（コア1: 素はLv1・BP8000・シンボル白2）
    const hachi2 = put(s, "p1", HACHI, 1)
    // 受け手3: 合体している源氏スピリット（コスト6・コア1: 合体側のBP+やシンボルは上乗せされない）
    const genji2 = put(s, "p1", GENJI_2, 1)
    const braveGenji2 = createInstance(FENRIR, s.turn, 0)
    s.players.p1.field.combinedBraves.push(braveGenji2)
    genji2.braveRefs = [{ slot: "single", instanceId: braveGenji2.instanceId }]

    // 対象外1: 源氏を含まないスピリット
    const other = put(s, "p1", VANILLA, 1)
    // 対象外2: 自分のアルティメット
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)

    // ソウルコアがリザーブにある間は効かない
    refreshLevelAsOverrides(s)
    assert(currentLevel(genji1).level === 1 && effectiveBp(s, "p1", genji1) === 3000, "ソウルコア無し時はGENJI_1はLv1・BP3000のまま")
    assert(instanceSymbolColors(genji1).length === 1, "ソウルコア無し時はGENJI_1のシンボルは1つのまま")

    // 八龍にソウルコアを置く → Lv2・ソウルコアありで発動
    s.players.p1.soulCore = { zone: "instance", instanceId: hachi.instanceId }
    hachi.soulCoreOn = true
    refreshLevelAsOverrides(s)

    assert(effectiveBp(s, "p1", hachi) === 19000, "合体八龍のBPが16000+3000=19000")
    assert(instanceSymbolColors(hachi).length === 3, "合体八龍のシンボルが白3つ")

    // 受け手1（GENJI_1）: Lv2になり、Lv2効果の【超装甲：紫/青】が八龍（他の源氏）にも与えられる、BP19000、シンボル白3つ
    assert(currentLevel(genji1).level === 2, "GENJI_1のLvが八龍と同じLv2になる")
    assert(hasSuperArmorAgainst(s, hachi, ["purple"]), "Lv2になったGENJI_1のLv2効果（源氏に超装甲：紫/青）が他の源氏（八龍）に発揮する")
    assert(effectiveBp(s, "p1", genji1) === 19000, "GENJI_1のBPが合体八龍と同じ19000になる")
    assert(instanceSymbolColors(genji1).length === 3 && instanceSymbolColors(genji1).every((c) => c === "white"), "GENJI_1のシンボルが白3つになる")

    // Q5686: GENJI_1 に BP+3000 しても BP は変わらない
    giveBp(s, genji1, 3000)
    assert(effectiveBp(s, "p1", genji1) === 19000, "受けた側のGENJI_1にBP+3000しても19000のまま変わらない（Q5686）")

    // 受け手2（別の八龍）: Lv2・BP19000・シンボル白3つ
    assert(currentLevel(hachi2).level === 2 && effectiveBp(s, "p1", hachi2) === 19000 && instanceSymbolColors(hachi2).length === 3, "別の八龍もLv2・BP19000・シンボル白3つになる")

    // 受け手3（合体中の源氏）: 受け手側のブレイヴのBP+やシンボルは上乗せされない
    assert(effectiveBp(s, "p1", genji2) === 19000, "合体中の源氏スピリットもブレイヴBP+が上乗せされず19000")
    assert(instanceSymbolColors(genji2).length === 3, "合体中の源氏スピリットもブレイヴのシンボルが上乗せされず白3つ")

    // 対象外（バニラ、源氏アルティメット）は変わらない
    assert(currentLevel(other).level === 1 && effectiveBp(s, "p1", other) === 1000 && instanceSymbolColors(other).length === 1, "源氏を含まないスピリットは変わらない")
    assert(currentLevel(ult).level === 3 && effectiveBp(s, "p1", ult) === 6000 && instanceSymbolColors(ult).length === 0, "源氏を含むアルティメットは変わらない")

    // ソウルコアが離れれば元に戻る
    s.players.p1.soulCore = { zone: "reserve" }
    delete hachi.soulCoreOn
    refreshLevelAsOverrides(s)
    assert(currentLevel(genji1).level === 1 && effectiveBp(s, "p1", genji1) === 6000, "ソウルコアが離れるとGENJI_1はLv1に戻り、BP+3000が効いた6000に戻る")
    assert(instanceSymbolColors(genji1).length === 1, "ソウルコアが離れるとGENJI_1のシンボルも1つに戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1470）")
