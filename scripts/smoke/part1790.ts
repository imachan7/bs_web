// smoke パート1790（BS38 u04：F6 colorlessGrant / F7 freeSummonFromHand / F8 lastDestroyedLevel ほか）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { colorlessWhenAttacking } from "../../shared/rules/level"
import { coreFloorFor } from "../../server/src/logic/coreRemoval"
import { resolveAction } from "./helpers"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"
import { draw } from "../../server/src/logic/GameState"
import type { GameState, PlayerId } from "./helpers"

const ORDA = "BS38-015" // 獄土の大騎士オルダ・グラナトス（紫・スピリット・コスト7）
const RUIN = "BS38-016" // 丁の遺跡蛇ルインイール（紫・スピリット・コスト10・十冠/妖蛇/死竜）
const ANTMAN = "BS38-018" // 獄風の小隊アントマン（緑・スピリット・コスト3）
const BLUEHEAD = "BS38-019" // 辛騎士ブルーヘッド（緑・スピリット・コスト4・十冠/爪鳥）
const BOOST = "BS38-020" // 辛の跳獣ブースト・チェッカー（緑・スピリット・コスト5・十冠/遊精/爪鳥）
const SHIELD = "BS38-021" // 獄風の衛兵ツノハサ・シールダー（緑・スピリット・コスト5）
const MARTYRS = "BS38-069" // マーターズハート（紫・マジック・コスト5）
const DEPARTED = "BS38-CP04" // デパーテッドソウル（紫・マジック・コスト6）
const FLYSKULL = "BS38-RV004" // フライスカル（紫・スピリット・コスト3）
const ULT = "BS38-048" // 炎極天フレイムタイガー（赤・アルティメット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ORDA).name === "獄土の大騎士オルダ・グラナトス" && getCard(ORDA).type === "spirit", "BS38-015")
    assert(getCard(RUIN).name === "丁の遺跡蛇ルインイール" && getCard(RUIN).family.includes("死竜") && getCard(RUIN).family.includes("妖蛇"), "BS38-016")
    assert(getCard(ANTMAN).name === "獄風の小隊アントマン", "BS38-018")
    assert(getCard(BLUEHEAD).name === "辛騎士ブルーヘッド", "BS38-019")
    assert(getCard(BOOST).name === "辛の跳獣ブースト・チェッカー", "BS38-020")
    assert(getCard(SHIELD).name === "獄風の衛兵ツノハサ・シールダー", "BS38-021")
    assert(getCard(MARTYRS).name === "マーターズハート" && getCard(MARTYRS).type === "magic", "BS38-069")
    assert(getCard(DEPARTED).name === "デパーテッドソウル" && getCard(DEPARTED).type === "magic", "BS38-CP04")
    assert(getCard(FLYSKULL).name === "フライスカル", "BS38-RV004")
    assert(getCard(ULT).name === "炎極天フレイムタイガー" && getCard(ULT).type === "ultimate", "BS38-048")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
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
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F6: BS38-015 colorlessGrant（アルティメット＋phaseTurn） ===")
{
    const s = game("f6-on")
    put(s, "p1", ORDA, 3) // Lv2
    const ult = put(s, "p1", ULT, 2)
    s.phase = "attack"
    assert(colorlessWhenAttacking(s, "p1", ult), "自分のアタックステップ・Lv2ならアタック中のアルティメットが無色になる")

    s.phase = "main"
    assert(!colorlessWhenAttacking(s, "p1", ult), "メインステップでは無色にならない")

    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(!colorlessWhenAttacking(s, "p1", ult), "相手のアタックステップでは無色にならない")
}
{
    const s = game("f6-lv1")
    put(s, "p1", ORDA, 1) // Lv1
    const ult = put(s, "p1", ULT, 2)
    s.phase = "attack"
    assert(!colorlessWhenAttacking(s, "p1", ult), "Lv1のBS38-015では無色にならない")
}
{
    // BS38-015 バースト（アルティメットあり：3個除去 / なし：1個除去）
    const s = game("f6-burst-ult")
    s.players.p1.burst = ORDA
    put(s, "p1", ULT, 2)
    const ownSp = put(s, "p1", VANILLA, 1)
    const oppSp = put(s, "p2", VANILLA, 4)
    destroySpirit(s, "p1", ownSp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(oppSp.cores === 1, `アルティメットありのバーストは3個除去（残り ${oppSp.cores}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ORDA), "バースト効果発揮後にBS38-015が無償召喚される")
}

console.log("=== 2. F7: BS38-016 freeSummonFromHand（死竜/妖蛇の自分のスピリットの効果で相手消滅） ===")
{
    const s = game("f7-on", false)
    s.players.p1.hand.push(RUIN)
    const snake = put(s, "p1", RUIN, 1) // 死竜・妖蛇持ちのスピリット
    const oppSp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p2", oppSp.instanceId, "deplete", {
        sourcePid: "p1",
        sourceType: "spirit",
        sourceInstanceId: snake.instanceId,
    })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === RUIN).length === 2, "死竜/妖蛇スピリットの効果で相手スピリット消滅→手札のBS38-016が無償召喚される")
}
{
    const s = game("f7-ult-on", false)
    s.players.p1.hand.push(RUIN)
    const snake = put(s, "p1", RUIN, 1)
    const oppUlt = put(s, "p2", ULT, 1)
    destroySpirit(s, "p2", oppUlt.instanceId, "deplete", {
        sourcePid: "p1",
        sourceType: "spirit",
        sourceInstanceId: snake.instanceId,
    })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === RUIN).length === 2, "死竜/妖蛇スピリットの効果で相手アルティメット消滅→手札のBS38-016が無償召喚される")
}
{
    const s = game("f7-off-family", false)
    s.players.p1.hand.push(RUIN)
    const nonSnake = put(s, "p1", VANILLA, 1) // 死竜/妖蛇ではない
    const oppSp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p2", oppSp.instanceId, "deplete", {
        sourcePid: "p1",
        sourceType: "spirit",
        sourceInstanceId: nonSnake.instanceId,
    })
    assert(s.players.p1.field.spirits.every((sp) => sp.cardId !== RUIN), "死竜/妖蛇でないスピリットの効果で消滅しても召喚されない")
}
{
    const s = game("f7-interactive", true)
    s.players.p1.hand.push(RUIN)
    const snake = put(s, "p1", RUIN, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p2", oppSp.instanceId, "deplete", {
        sourcePid: "p1",
        sourceType: "spirit",
        sourceInstanceId: snake.instanceId,
    })
    assert(s.pendingChoice !== null, "対話ありなら手札召喚の確認待ちで止まる")
    if (s.pendingChoice && s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
}

console.log("=== 3. F8: BS38-069 lastDestroyedLevel（破壊直前のLvと同じ枚数ドロー） ===")
{
    const s = game("f8-lv3")
    const target = put(s, "p1", ORDA, 4) // Lv3 (cores: 4)
    s.players.p1.hand = [MARTYRS]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === target.instanceId), "自分のスピリット1体を破壊する")
    assert(s.players.p1.hand.length === 3, `Lv3を破壊して3枚ドローする（実際 ${s.players.p1.hand.length}枚）`)
    assert(s.players.p1.deck.length === deckBefore - 3, "デッキから3枚減る")
}
{
    const s = game("f8-lv1")
    put(s, "p1", ORDA, 1) // Lv1
    s.players.p1.hand = [MARTYRS]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 1, `Lv1を破壊して1枚ドローする（実際 ${s.players.p1.hand.length}枚）`)
}
{
    const s = game("f8-flash")
    put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [MARTYRS]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.timedEffects.length >= 1, "フラッシュ効果でtimedEffectが積まれる")
}

console.log("=== 4. BS38-021 coreFloorByCost.selfOnly ===")
{
    const s = game("shield-floor")
    const shLv2 = put(s, "p2", SHIELD, 4) // Lv2 (selfOnly floor: 3)
    const shLv1 = put(s, "p2", SHIELD, 1) // Lv1（同名別個体）
    const ult = put(s, "p2", ULT, 4)
    assert(coreFloorFor(s, shLv2, "p2", "p1") === 3, "Lv2の自身は相手効果に対して床3")
    assert(coreFloorFor(s, ult, "p2", "p1") === 3, "自分のアルティメットも相手効果に対して床3")
    assert(coreFloorFor(s, shLv1, "p2", "p1") === 0, "同名の別個体（Lv1）にはselfOnlyの床は掛からない")
    assert(coreFloorFor(s, shLv2, "p2", "p2") === 0, "自分の効果には床は掛からない")
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "all", count: 2, filter: { kinds: ["ultimate"] } }, undefined)
    assert(ult.cores === 3, `相手効果でコア2個除去しようとしても床3で止まる（残り ${ult.cores}）`)
}

console.log("=== 5. その他 u04 カード発火確認 ===")
{
    // BS38-018 召喚時＋スピリットソウル
    const s = game("antman")
    const ant = put(s, "p1", ANTMAN, 1)
    fireSummonTrigger(s, "p1", ant)
    assert(ant.cores === 2, "BS38-018 召喚時でボイドからコア1個置かれる")
}
{
    // BS38-019 アタック時（相手疲労でボイド→リザーブ）
    const s = game("bluehead")
    const bh = put(s, "p1", BLUEHEAD, 3)
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: bh.instanceId })
    assert(opp.isRested && s.players.p1.reserve >= 11, "BS38-019 アタック時で相手を疲労させてコア1個増やす")
}
{
    // BS38-020 アタックステップ中の召喚時（相手全体疲労）
    const s = game("boost")
    s.phase = "attack"
    const b = put(s, "p1", BOOST, 1)
    const opp = put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", b)
    assert(opp.isRested, "BS38-020 アタックステップ中の召喚時で相手スピリットを疲労させる")
}
{
    // BS38-RV004 破壊時
    const s = game("flyskull")
    const fs = put(s, "p1", FLYSKULL, 1)
    const opp1 = put(s, "p2", VANILLA, 2)
    const opp2 = put(s, "p2", VANILLA, 2)
    destroySpirit(s, "p1", fs.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp1.cores === 1 && opp2.cores === 1, "BS38-RV004 破壊時で相手2体からコア1個ずつ除去")
}
{
    // BS38-CP04 フラッシュ効果
    const s = game("departed")
    const opp = put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [DEPARTED]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(opp.cores === 1, "BS38-CP04 フラッシュ効果で相手のコア2個をリザーブに置く")
}
{
    // BS38-CP04 バースト（通常：アルティメット破壊後にトラッシュから無償召喚）
    const s = game("departed-burst")
    s.players.p1.burst = DEPARTED
    put(s, "p1", VANILLA, 1) // BS38-048 の召喚条件（コスト1以上の自分のスピリット1体以上）
    const ult = put(s, "p1", ULT, 1)
    destroySpirit(s, "p1", ult.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === ULT), "BS38-CP04 バースト通常発動で破壊されたアルティメットを再召喚")
}
{
    // BS38-019 e2（ownSpiritReturned）
    const s = game("bluehead-ret")
    put(s, "p1", BLUEHEAD, 3) // Lv2
    s.players.p1.hand.push(BOOST) // 十冠持ち
    s.phase = "attack"
    const dummy = createInstance(VANILLA, s.turn, 1)
    fireFieldEventTriggers(s, "p1", "ownSpiritReturned", { pid: "p1", inst: dummy })
}
{
    // 警告抑制用 unused
    assert(typeof draw === "function", "ok")
}

console.log("すべてのチェックに合格しました 🎉（part1790）")
