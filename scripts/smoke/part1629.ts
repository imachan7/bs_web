// smoke パート1629（BS37-X05 申の十二神皇ハヌマーリン・BS39-X05 美食の妖精神エクレア・シフォン・BS39-077 グリードリジェクト。docs/design/FUUIN_REMAINING_B.md）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost, handAbilityEffectiveCost, zoneCardCostAs } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { validateBlock } from "../../server/src/logic/RuleValidator"

const HANUMARIN = "BS37-X05" // 申の十二神皇ハヌマーリン（黄・コスト6・神皇/想獣）
const ECLAIR = "BS39-X05" // 美食の妖精神エクレア・シフォン（黄・コスト7・楽族・フラッシュ【アクセル：8(4)】）
const GREED = "BS39-077" // グリードリジェクト（青・コスト6・マジック）
const BLUE_SHINOU = "BS36-X06" // 亥の十二神皇カラミティ・ボア（青・神皇）
const BLUE_NON_SHINOU = "BS36-052" // 癸の爆獣バビレーサー（青・十冠/爆蒼）
const ACCEL_FLASH = "BS37-005" // 壬獣アクセルエッジ（フラッシュ【アクセル】）
const ACCEL_MAIN = "BS37-039" // メイン【アクセル】
const SUPER_ARMOR_Y = "BS38-028" // 丁戦機ゲンドゥル（Lv1-2【超装甲：紫/黄】）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（コスト4・BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const MAGIC_FLASH = "BS01-125" // フレイムテンペスト等のマジック（コストあり）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HANUMARIN).name === "申の十二神皇ハヌマーリン" && getCard(HANUMARIN).family.includes("神皇"), "BS37-X05は申の十二神皇ハヌマーリン")
    assert(getCard(ECLAIR).name === "美食の妖精神エクレア・シフォン" && getCard(ECLAIR).type === "spirit", "BS39-X05は美食の妖精神エクレア・シフォン")
    assert(getCard(GREED).name === "グリードリジェクト" && getCard(GREED).type === "magic", "BS39-077はグリードリジェクト")
    assert(getCard(BLUE_SHINOU).colors.includes("blue") && getCard(BLUE_SHINOU).family.includes("神皇"), "BS36-X06は青の神皇")
    assert(getCard(BLUE_NON_SHINOU).colors.includes("blue") && !getCard(BLUE_NON_SHINOU).family.includes("神皇"), "BS36-052は青の非神皇")
    assert(getCard(ACCEL_FLASH).effects.some((e) => e.kind === "handActivated" && e.timing === "flash"), "BS37-005はフラッシュアクセル")
    assert(getCard(ACCEL_MAIN).effects.some((e) => e.kind === "handActivated" && e.timing === "main"), "BS37-039はメインアクセル")
    assert(getCard(ULT_RED).type === "ultimate" && getCard(ULT_RED).cost <= 6, "BS24-058はコスト6以下のアルティメット")
    assert(getCard(MAGIC_FLASH).type === "magic" && getCard(MAGIC_FLASH).cost >= 3, "BS01-125はコスト3以上のマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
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
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    return inst
}

function setAttackFlash(s: GameState, turnPlayer: PlayerId, attackerId: string): void {
    s.turnPlayer = turnPlayer
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.battle = {
        attackerInstanceId: attackerId,
        blockerInstanceId: null,
        directed: false,
    }
}

console.log("=== 1. BS37-X05 ①: 【封印】召喚時 ===")
{
    const s = game("p1629-hanu-fuuin")
    s.players.p1.soulCore = { zone: "reserve" }
    const lifeBefore = s.players.p1.life
    const hanu = put(s, "p1", HANUMARIN, 1)
    fireTrigger(s, "p1", hanu, "onSummon")
    const soulAfter = s.players.p1.soulCore as { zone: string } | null
    assert(soulAfter?.zone === "life", "召喚時【封印】でソウルコアがライフへ置かれる")
    assert(s.players.p1.life === lifeBefore + 1, "ライフが1増える")
}

console.log("=== 2. BS37-X05 ②: 手札【アクセル】無償使用＋無償召喚（動く場面・断る場面・Q6074） ===")
{
    // 2a: 対話モードで「召喚する」を選ぶ→リザーブ0でも無償使用でき、手元に置かずに召喚される
    const s = game("p1629-hanu-accel-summon")
    s.interactiveTargets = true
    const hanu = put(s, "p1", HANUMARIN, 3)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 0 // 0コアでも無償使用できる（維持コアはハヌマーリンから取れる）
    s.players.p1.hand = [ACCEL_FLASH]
    setAttackFlash(s, "p1", hanu.instanceId)

    const opts = handUsageOptions(s, "p1", 0)
    const accelOpt = opts.find((o) => o.kind === "handAbility")
    assert(accelOpt !== undefined && accelOpt.cost === 0 && accelOpt.usable === true, "handUsageOptionsがコスト0・使用可を返す")
    assert(effectiveCost(s, "p1", getCard(MAGIC_FLASH)) > 0, "allAccelHandは通常のマジックカードを無償化しない")

    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${ACCEL_FLASH}-e1` })
    assert(err === null, `ハヌマーリン下での無償アクセル使用が通る: ${err}`)
    // BS37-005 は「〜することで（pay）」なので対話モードではまず発動確認が出る
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) {
        const firstOpt = s.pendingChoice.options?.[0] ?? ""
        const confErr = handleAction(s, "p1", { type: "resolveChoice", option: firstOpt })
        assert(confErr === null, `アクセルpay確認が通る: ${confErr}`)
    }
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSp.instanceId), "アクセル本文の破壊が解決している")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && (s.pendingChoice.options ?? []).includes("召喚する"), "召喚するか手元に置くかの選択が出る")
    const chooseErr = handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    assert(chooseErr === null, `召喚する選択が通る: ${chooseErr}`)
    // 維持コア配置の選択が出ていればハヌマーリンから1個置く
    if (s.pendingChoice !== null) {
        const coreOpt = s.pendingChoice.options?.[0] ?? ""
        const payErr = handleAction(s, "p1", {
            type: "resolveChoice",
            option: coreOpt,
            paySources: [{ instanceId: hanu.instanceId, count: 1 }],
        })
        assert(payErr === null, `維持コア配置が通る: ${payErr}`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ACCEL_FLASH), "アクセルカードが手元に置かれず召喚された")
    assert(!s.players.p1.tegamoto.includes(ACCEL_FLASH), "手元には置かれていない")

    // 2b: 相手のアタックステップでも無償使用でき、「手元に置く」を選ぶと召喚せず手元に置かれる
    const s2 = game("p1629-hanu-accel-decline")
    s2.interactiveTargets = true
    put(s2, "p1", HANUMARIN, 2)
    const oppAtk = put(s2, "p2", VANILLA, 1)
    s2.players.p1.reserve = 0
    s2.players.p1.hand = [ACCEL_FLASH]
    setAttackFlash(s2, "p2", oppAtk.instanceId)

    const err2 = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${ACCEL_FLASH}-e1` })
    assert(err2 === null, `相手アタックステップでも無償アクセル使用が通る: ${err2}`)
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.confirm) {
        const firstOpt2 = s2.pendingChoice.options?.[0] ?? ""
        const confErr2 = handleAction(s2, "p1", { type: "resolveChoice", option: firstOpt2 })
        assert(confErr2 === null, `相手ターンでのアクセルpay確認が通る: ${confErr2}`)
    }
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option" && (s2.pendingChoice.options ?? []).includes("手元に置く"), "召喚するか手元に置くかの選択が出る")
    const decErr = handleAction(s2, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(decErr === null, `手元に置く選択が通る: ${decErr}`)
    assert(s2.players.p1.tegamoto.includes(ACCEL_FLASH), "断った場合は手元に置かれる")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === ACCEL_FLASH), "断った場合は召喚されない")

    // 2c: Q6074 メインステップでは無償化されない・アタックステップではメインアクセル不可
    const s3 = game("p1629-hanu-q6074")
    const hanu3 = put(s3, "p1", HANUMARIN, 1)
    s3.turnPlayer = "p1"
    s3.phase = "main"
    s3.players.p1.hand = [ACCEL_MAIN]
    const mainEffect = getCard(ACCEL_MAIN).effects.find((e) => e.kind === "handActivated")!
    assert(mainEffect.kind === "handActivated" && "pay" in mainEffect.cost, "メインアクセルはコスト払い")
    if (mainEffect.kind === "handActivated" && "pay" in mainEffect.cost) {
        const mainCost = handAbilityEffectiveCost(s3, "p1", mainEffect.cost.pay, mainEffect.cost.reduction, getCard(ACCEL_MAIN))
        assert(mainCost > 0, "メインステップではハヌマーリンの無償化が効かない")
    }
    setAttackFlash(s3, "p1", hanu3.instanceId)
    const mainOptsInAttack = handUsageOptions(s3, "p1", 0).find((o) => o.kind === "handAbility")
    assert(mainOptsInAttack !== undefined && mainOptsInAttack.usable === false, "Q6074：アタックステップではメイン【アクセル】を使用できない")
}

console.log("=== 3. BS37-X05 ③: 【封印中】Lv3 神皇/十冠アタック中 Lv1/Lv2ブロック不可（Q6072・Q6073） ===")
{
    const s = game("p1629-hanu-cantblock")
    s.players.p1.soulCore = { zone: "life" }
    const hanu = put(s, "p1", HANUMARIN, 3) // Lv3
    const oppLv1 = put(s, "p2", VANILLA, 1) // Lv1
    const oppArmorY = put(s, "p2", SUPER_ARMOR_Y, 1) // Lv1【超装甲：紫/黄】
    const oppLv3 = put(s, "p2", HANUMARIN, 3) // Lv3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.isFlashTiming = false
    s.battle = { attackerInstanceId: hanu.instanceId, blockerInstanceId: null, directed: false }

    assert(validateBlock(s, "p2", oppLv1.instanceId) !== null, "Q6072：自身アタック中でもLv1相手スピリットはブロック不可")
    assert(validateBlock(s, "p2", oppArmorY.instanceId) === null, "Q6073：【超装甲：黄】を持つLv1相手スピリットはブロック可")
    assert(validateBlock(s, "p2", oppLv3.instanceId) === null, "Lv3相手スピリットはブロック可")

    // 封印中でなくなればブロック可
    s.players.p1.soulCore = { zone: "reserve" }
    assert(validateBlock(s, "p2", oppLv1.instanceId) === null, "封印中でなければLv1相手スピリットはブロック可")
}

console.log("=== 4. BS39-X05 ①: フラッシュ【アクセル】BP-13000全破壊＋スピリットのみドロー（Q6297） ===")
{
    // 4a: スピリット2体＋アルティメット1体を破壊→2枚だけドロー＋手元へ
    const s = game("p1629-eclair-accel")
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", ULT_RED, 1) // BP6000
    s.players.p1.hand = [ECLAIR]
    s.players.p1.reserve = 10
    setAttackFlash(s, "p1", atk.instanceId)
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${ECLAIR}-e1` })
    assert(err === null, `エクレア・シフォンのアクセルが通る: ${err}`)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "BP0になったS/Uがすべて破壊された")
    assert(s.players.p1.hand.length === handBefore - 1 + 2, `破壊したスピリット2体ぶんだけ2ドロー（実際: ${s.players.p1.hand.length}）`)
    assert(s.players.p1.tegamoto.includes(ECLAIR), "使用後に手元へ置かれる")

    // 4b: Q6297 アルティメットだけを破壊したときはドローしない
    const s2 = game("p1629-eclair-q6297")
    const atk2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", ULT_RED, 1)
    s2.players.p1.hand = [ECLAIR]
    s2.players.p1.reserve = 10
    setAttackFlash(s2, "p1", atk2.instanceId)
    const err2 = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${ECLAIR}-e1` })
    assert(err2 === null, `アルティメットのみの盤面でアクセルが通る: ${err2}`)
    assert(s2.players.p2.field.ultimates.length === 0, "相手アルティメットが破壊された")
    assert(s2.players.p1.hand.length === 0, "Q6297：アルティメットのみ破壊ではドローしない")
}

console.log("=== 5. BS39-X05 ②: Lv2 マジック/【アクセル】無償使用（動く場面・動かない場面） ===")
{
    const s = game("p1629-eclair-free")
    const eclair = put(s, "p1", ECLAIR, 2) // Lv2
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 0
    s.players.p1.hand = [MAGIC_FLASH, ACCEL_FLASH]
    setAttackFlash(s, "p1", eclair.instanceId)

    assert(effectiveCost(s, "p1", getCard(MAGIC_FLASH)) === 0, "Lv2アタックステップで手札マジックがコスト0")
    const accelOpt = handUsageOptions(s, "p1", 1).find((o) => o.kind === "handAbility")
    assert(accelOpt !== undefined && accelOpt.cost === 0 && accelOpt.usable === true, "Lv2アタックステップで手札アクセルがコスト0・使用可")

    // アクセルを使ってもハヌマーリンと違い召喚されず手元に置かれる
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 1, effectId: `${ACCEL_FLASH}-e1` })
    assert(err === null, `エクレア下での無償アクセル使用が通る: ${err}`)
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSp.instanceId), "破壊が解決している")
    assert(s.players.p1.tegamoto.includes(ACCEL_FLASH), "エクレアでは通常どおり手元に置かれる")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === ACCEL_FLASH), "召喚はされない")

    // Lv1では無償化されない
    eclair.cores = 1
    assert(effectiveCost(s, "p1", getCard(MAGIC_FLASH)) > 0, "Lv1ではマジックが無償化されない")
    const accEff = getCard(ACCEL_FLASH).effects.find((e) => e.kind === "handActivated")!
    if (accEff.kind === "handActivated" && "pay" in accEff.cost) {
        assert(handAbilityEffectiveCost(s, "p1", accEff.cost.pay, accEff.cost.reduction, getCard(ACCEL_FLASH)) > 0, "Lv1ではアクセルが無償化されない")
    }
}

console.log("=== 6. BS39-077 ①・②: 青神皇アタック中コスト4扱い＋フラッシュ破壊＆《封印時》相手手札破棄 ===")
{
    const s = game("p1629-greed")
    const blueShinou = put(s, "p1", BLUE_SHINOU, 1) // 青・神皇（青シンボル1）
    const blueOther = put(s, "p1", BLUE_NON_SHINOU, 1) // 青・非神皇
    const yellowShinou = put(s, "p1", HANUMARIN, 1) // 黄・神皇
    s.players.p1.hand = [GREED]

    // 動かない場面：メインステップ（アタックしていない）
    s.turnPlayer = "p1"
    s.phase = "main"
    assert(zoneCardCostAs(s, "p1", getCard(GREED), "hand") === undefined, "非アタック中はコスト置換されない")

    // 動かない場面：黄の神皇がアタック中
    setAttackFlash(s, "p1", yellowShinou.instanceId)
    assert(zoneCardCostAs(s, "p1", getCard(GREED), "hand") === undefined, "青でない神皇のアタック中はコスト置換されない")

    // 動かない場面：神皇でない青スピリットがアタック中
    setAttackFlash(s, "p1", blueOther.instanceId)
    assert(zoneCardCostAs(s, "p1", getCard(GREED), "hand") === undefined, "神皇でない青スピリットのアタック中はコスト置換されない")

    // 動く場面：青の神皇がアタック中→コスト4扱い＋青シンボル2つで軽減して実効コスト2
    setAttackFlash(s, "p1", blueShinou.instanceId)
    assert(zoneCardCostAs(s, "p1", getCard(GREED), "hand") === 4, "青の神皇アタック中は手札コストが4として扱われる")
    assert(effectiveCost(s, "p1", getCard(GREED), true) === 2, "コスト4から青軽減2を引いて実効コスト2になる")

    // ② フラッシュ（封印時）：コスト6以下の相手アルティメット破壊＋相手手札1枚破棄
    s.players.p1.soulCore = { zone: "life" }
    const oppUlt = put(s, "p2", ULT_RED, 1)
    s.players.p2.hand = [VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: oppUlt.instanceId })
    assert(err === null, `グリードリジェクトのフラッシュ使用が通る: ${err}`)
    assert(s.players.p2.field.ultimates.length === 0, "コスト6以下の相手アルティメットを破壊")
    assert(s.players.p2.hand.length === 1, "《封印時》破壊成立で相手手札が1枚破棄される")

    // ② 非封印時：破壊しても相手手札は破棄されない
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [GREED]
    setAttackFlash(s, "p1", blueShinou.instanceId)
    const oppSp = put(s, "p2", VANILLA, 1)
    const err2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: oppSp.instanceId })
    assert(err2 === null, `非封印時の使用が通る: ${err2}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットを破壊")
    assert(s.players.p2.hand.length === 1, "非封印時は相手手札を破棄しない")
}

console.log("✅ part1629 すべて通過")
