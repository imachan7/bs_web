// smoke パート1583（ブランチ用：十二神皇編 BS37-004 スピノスレッガーの【アクセル】検証）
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
import type { GameState, PlayerId } from "./helpers"
import { handAbilityTimingError } from "../../shared/magicTiming"
import { handUsageOptions } from "../../shared/rules/handUsage"

const ACCEL = "BS37-004" // スピノスレッガー（赤・スピリット・コスト4・アクセル：コスト4(2)）
const ACCEL_EFF = "BS37-004-e1"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ACCEL).name === "スピノスレッガー" && getCard(ACCEL).type === "spirit", "ACCELはスピノスレッガー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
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

console.log("=== 1. 自分のメインステップで【アクセル】が使える ===")
{
    const s = game("accel-main-own")
    s.phase = "main"
    s.turnPlayer = "p1"
    const ally = put(s, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p1", ally)
    s.players.p1.hand = [ACCEL]

    assert(handAbilityTimingError(s, "p1", "flash", "spirit") === null, "自分のメインステップで共有判定が通る")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(err === null, `自分のメインステップでアクセル成功 (err=${err})`)
    assert(s.players.p1.hand.length === 0, "使用したアクセルカードが手札から消える")
    assert(s.players.p1.tegamoto.includes(ACCEL), "アクセル発揮後に手元へ置かれる")
    assert(effectiveBp(s, "p1", ally) === bpBefore + 5000, `自分のスピリットがBP+5000 (${bpBefore} -> ${effectiveBp(s, "p1", ally)})`)
}

console.log("=== 2. 相手のメインステップでは【アクセル】が使えない ===")
{
    const s = game("accel-main-opp")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p2.hand = [ACCEL]

    assert(handAbilityTimingError(s, "p2", "flash", "spirit") !== null, "相手のメインステップで共有判定が拒否する")
    const err = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(err !== null, "相手のメインステップではアクセル使用不可")
    assert(s.players.p2.hand.includes(ACCEL), "失敗時は手札に残る")
}

console.log("=== 3. バトル前（アタックステップ開始直後）では【アクセル】が使えない ===")
{
    const s = game("accel-attack-no-battle")
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.hand = [ACCEL]

    assert(handAbilityTimingError(s, "p1", "flash", "spirit") !== null, "バトル前のアタックステップは共有判定が拒否する")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(err !== null, "バトル前のアタックステップではアクセル使用不可")
}

console.log("=== 4. バトル中のフラッシュタイミングでは【アクセル】が使える（相手・自分とも優先権ありで） ===")
{
    const s = game("accel-battle-flash")
    const atk = put(s, "p1", VANILLA, 1)
    const def = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [ACCEL]
    s.players.p2.hand = [ACCEL]
    s.phase = "attack"
    s.turnPlayer = "p1"

    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(atkErr === null && s.battle !== null && s.isFlashTiming, "アタック宣言でバトル中フラッシュに入る")
    assert(s.priorityPlayer === "p2", "最初は防御側 p2 に優先権がある")
    assert(handAbilityTimingError(s, "p1", "flash", "spirit") !== null, "優先権の無い p1 は共有判定が拒否する")
    assert(handAbilityTimingError(s, "p2", "flash", "spirit") === null, "優先権のある p2 は共有判定が通る")

    const defBpBefore = effectiveBp(s, "p2", def)
    const p2Err = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(p2Err === null, `防御側 p2 がバトル中フラッシュでアクセル成功 (err=${p2Err})`)
    assert(s.players.p2.tegamoto.includes(ACCEL), "p2 のアクセルカードが手元に置かれる")
    assert(effectiveBp(s, "p2", def) === defBpBefore + 5000, "p2 のスピリットがBP+5000")
    assert(s.priorityPlayer === "p1", "フラッシュ使用後に優先権が p1 へ移る")

    const atkBpBefore = effectiveBp(s, "p1", atk)
    const p1Err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(p1Err === null, `攻撃側 p1 がバトル中フラッシュでアクセル成功 (err=${p1Err})`)
    assert(s.players.p1.tegamoto.includes(ACCEL), "p1 のアクセルカードが手元に置かれる")
    assert(effectiveBp(s, "p1", atk) === atkBpBefore + 5000, "p1 のスピリットがBP+5000")
}

console.log("=== 5. メインステップで同じカードを「召喚」「アクセル」のどちらも選べる ===")
{
    const sSummon = game("accel-choose-summon")
    sSummon.phase = "main"
    sSummon.turnPlayer = "p1"
    sSummon.players.p1.hand = [ACCEL]
    const summonErr = handleAction(sSummon, "p1", { type: "summon", handIndex: 0 })
    assert(summonErr === null, `メインステップで召喚を選べる (err=${summonErr})`)
    assert(sSummon.players.p1.field.spirits.some((sp) => sp.cardId === ACCEL), "召喚するとフィールドに出る")

    const sAccel = game("accel-choose-accel")
    sAccel.phase = "main"
    sAccel.turnPlayer = "p1"
    sAccel.players.p1.hand = [ACCEL]
    const accelErr = handleAction(sAccel, "p1", { type: "useHandAbility", handIndex: 0, effectId: ACCEL_EFF })
    assert(accelErr === null, `同じ盤面からメインステップでアクセルを選べる (err=${accelErr})`)
    assert(sAccel.players.p1.tegamoto.includes(ACCEL), "アクセルを選ぶと手元へ置かれる")
}

console.log("=== 6. handUsageOptions：アクセル（BS37-004）の2項目・片方のみ・usableField・フラッシュ ===")
{
    const s = game("usage-accel")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [ACCEL]
    s.players.p1.reserve = 6

    const optsMain = handUsageOptions(s, "p1", 0)
    const availMain = optsMain.filter((o) => o.usable || o.usableField)
    assert(availMain.length === 2, `メインステップで2項目使える (count=${availMain.length})`)
    assert(availMain.some((o) => o.kind === "summon" && o.action.type === "summon"), "summon 項目が含まれる")
    assert(
        availMain.some((o) => o.kind === "handAbility" && o.effectId === ACCEL_EFF && o.action.type === "useHandAbility"),
        "handAbility 項目が含まれる",
    )

    // リザーブ4・場のコア0：アクセル（コスト4）だけ使え、召喚（コスト4+維持1=5）は使えない
    s.players.p1.reserve = 4
    const availOnlyAccel = handUsageOptions(s, "p1", 0).filter((o) => o.usable || o.usableField)
    assert(availOnlyAccel.length === 1 && availOnlyAccel[0]?.kind === "handAbility", "コア4ならアクセルのみ使える")

    // リザーブ2・場にコア2（合計4）：アクセルが usableField になる（2段階光り）
    s.players.p1.reserve = 2
    put(s, "p1", VANILLA, 2) // 赤シンボル1つで軽減1 → アクセルコスト3、リザーブ2+場2=4で usableField
    const optsField = handUsageOptions(s, "p1", 0)
    const accelField = optsField.find((o) => o.kind === "handAbility")
    assert(accelField !== undefined && !accelField.usable && accelField.usableField, "リザーブ不足・場コアありで usableField=true")

    // バトル中フラッシュ（防御側）：summon は不可、handAbility のみ1項目
    const sFlash = game("usage-accel-flash")
    const atk = put(sFlash, "p1", VANILLA, 1)
    sFlash.players.p2.hand = [ACCEL]
    sFlash.phase = "attack"
    sFlash.turnPlayer = "p1"
    handleAction(sFlash, "p1", { type: "attack", instanceId: atk.instanceId })
    const availFlash = handUsageOptions(sFlash, "p2", 0).filter((o) => o.usable || o.usableField)
    assert(availFlash.length === 1 && availFlash[0]?.kind === "handAbility", "バトル中フラッシュでは handAbility の1項目のみ")
}

console.log("すべてのチェックに合格しました 🎉（part1588）")
