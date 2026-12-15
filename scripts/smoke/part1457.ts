// smoke パート1457（BS34 u08：F11 drawStepBonus の条件軸・F12 fieldEvent の summonedFrom・F13 バースト自身の無色化と thenPay への受け渡し）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../../server/src/logic/EffectModules"

const WISDOM = "BS34-062" // No.23 ラブウィズダム（紫・ネクサス・コスト3）
const MEISOJU = "BS34-074" // 命操呪（紫・マジック・コスト3）
const NAKAGAMI = "BS34-CP02" // 宵闇の起導士ナカガミ（紫・スピリット・コスト5）
const GOKI = "BS34-019" // 後鬼（紫・スピリット・コスト10）
const ZENKI = "BS34-010" // 前鬼（紫・スピリット・コスト1）
const WILL_ORB = "BS01-027" // ウィル・オーブ（紫・スピリット・コスト1）
const CHURCHILL = "P14-10" // タンク・モービル・チャーチル（白・スピリット・コスト5・【超装甲：紫】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WISDOM).name === "No.23 ラブウィズダム" && getCard(WISDOM).type === "nexus", "WISDOMはNo.23 ラブウィズダム")
    assert(getCard(MEISOJU).name === "命操呪" && getCard(MEISOJU).type === "magic", "MEISOJUは命操呪")
    assert(getCard(NAKAGAMI).name === "宵闇の起導士ナカガミ" && getCard(NAKAGAMI).type === "spirit", "NAKAGAMIは宵闇の起導士ナカガミ")
    assert(getCard(GOKI).name === "後鬼" && getCard(GOKI).cost === 10, "GOKIは後鬼")
    assert(getCard(ZENKI).name === "前鬼" && getCard(ZENKI).cost === 1, "ZENKIは前鬼")
    assert(getCard(WILL_ORB).name === "ウィル・オーブ" && getCard(WILL_ORB).colors.includes("purple"), "WILL_ORBは紫スピリット")
    assert(getCard(CHURCHILL).name === "タンク・モービル・チャーチル" && getCard(CHURCHILL).effect.includes("【超装甲：紫】"), "CHURCHILLは【超装甲：紫】持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F11: drawStepBonus の条件軸（BS34-062-1） ===")
{
    // 動く場面：トラッシュにカード10枚以上、同名2つあってもドローステップは2枚（+1のみ）
    const s = game("f11-ok")
    putNexus(s, "p1", WISDOM, 0)
    putNexus(s, "p1", WISDOM, 0)
    s.players.p1.trashCards = Array.from({ length: 10 }, () => VANILLA)
    s.players.p1.hand = []
    s.turnPlayer = "p1"
    s.phase = "start"
    runTurnStart(s)
    assert(s.players.p1.hand.length === 2, `トラッシュ10枚以上で2枚ドロー（同名重複なし）: got ${s.players.p1.hand.length}`)

    // 動かない場面：トラッシュがカード9枚（コア10個あっても）なら1枚だけ
    const s2 = game("f11-ng")
    putNexus(s2, "p1", WISDOM, 0)
    s2.players.p1.trashCards = Array.from({ length: 9 }, () => VANILLA)
    s2.players.p1.trashCores = 10
    s2.players.p1.hand = []
    s2.turnPlayer = "p1"
    s2.phase = "start"
    runTurnStart(s2)
    assert(s2.players.p1.hand.length === 1, `トラッシュ9枚（コア10個）では増えず1枚ドロー: got ${s2.players.p1.hand.length}`)
}

console.log("=== 2. F12: fieldEvent の summonedFrom:'trash'（BS34-062-2） ===")
{
    // 動く場面：アタックステップにトラッシュから紫スピリット召喚→リザーブのソウルコアをトラッシュへ置き相手の疲労スピリットを破壊
    const s = game("f12-ok")
    s.phase = "attack"
    putNexus(s, "p1", WISDOM, 1) // Lv2
    const oppTarget = putSpirit(s, "p2", VANILLA, 1, true)
    s.players.p1.trashCards = [WILL_ORB]
    summonFreeFromTrashIndex(s, "p1", "テスト", 0)
    assert(s.players.p1.soulCore?.zone === "trash", `ソウルコアがトラッシュに移動: got ${s.players.p1.soulCore?.zone}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "疲労状態の相手スピリットが破壊された")

    // 動かない場面：手札から紫スピリット召喚では発揮しない
    const s2 = game("f12-ng")
    s2.phase = "attack"
    putNexus(s2, "p1", WISDOM, 1) // Lv2
    const oppTarget2 = putSpirit(s2, "p2", VANILLA, 1, true)
    s2.players.p1.hand = [WILL_ORB]
    summonFreeFromHandIndex(s2, "p1", "テスト", 0)
    assert(s2.players.p1.soulCore?.zone === "reserve", `手札召喚ではソウルコアは動かない: got ${s2.players.p1.soulCore?.zone}`)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget2.instanceId), "手札召喚では相手スピリットは破壊されない")
}

console.log("=== 3. F13: バースト自身の無色化と thenPay への受け渡し（BS34-074-1） ===")
{
    // 動く場面：起導で命操呪を発動すると色無しになり、【超装甲：紫】持ちからコア2個除去し、さらに thenPay のフラッシュ効果でも破壊できる
    const s = game("f13-ok")
    s.turnPlayer = "p1"
    s.phase = "main"
    placeBurst(s, "p1", MEISOJU)
    const oppArmor = putSpirit(s, "p2", CHURCHILL, 3, false)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppArmor.instanceId }
    oppArmor.soulCoreOn = true
    s.players.p1.hand = [NAKAGAMI]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ナカガミ召喚成功: ${err ?? "ok"}`)
    // バースト効果で2個除去（ソウルコア1個残る想定）→ thenPay フラッシュ効果でナカガミ破壊をコストにチャーチル破壊
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "起導発動の無色化で【超装甲：紫】持ちを thenPay フラッシュ効果で破壊できた")
    assert(s.players.p2.trashCards.includes(CHURCHILL), "チャーチルがトラッシュにある")

    // 動かない場面：通常条件（相手アタック後）で発動すると紫のままなので【超装甲：紫】持ちからコア除去も破壊もできない
    const s2 = game("f13-ng")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    placeBurst(s2, "p1", MEISOJU)
    const ownSpirit = putSpirit(s2, "p1", VANILLA, 1, false)
    const oppArmor2 = putSpirit(s2, "p2", CHURCHILL, 3, false)
    const err2 = handleAction(s2, "p2", { type: "attack", instanceId: oppArmor2.instanceId })
    assert(err2 === null, `相手アタック成功: ${err2 ?? "ok"}`)
    assert(oppArmor2.cores === 3, `通常発動は紫のままなので【超装甲：紫】持ちのコアは減らない: got ${oppArmor2.cores}`)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor2.instanceId), "通常発動は紫のままなので【超装甲：紫】持ちは破壊されない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ownSpirit.instanceId), "フラッシュ効果の破壊が解決できないため自スピリットも破壊されない")
}

console.log("=== 4. 後鬼: トラッシュでコスト5＆エンドステップ召喚（BS34-019-1・2） ===")
{
    const s = game("goki-end")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 6 // コスト5＋Lv1維持1（素のコスト10では出せない）
    s.players.p1.trashCards = [GOKI]
    const err = handleAction(s, "p1", { type: "endTurn" })
    assert(err === null, `エンドステップ移行成功: ${err ?? "ok"}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GOKI), "トラッシュの後鬼をコスト5としてエンドステップに召喚できた")
}

console.log("=== 5. F9: trashSummonOnNameSummoned の支払い軸 pay:'cost'（BS34-010-1） ===")
{
    // 動く場面：後鬼召喚時にトラッシュの前鬼3枚をそれぞれコスト1＋維持1（計6コア）を払って召喚できる
    const s = game("f9-ok")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [GOKI]
    s.players.p1.trashCards = [ZENKI, ZENKI, ZENKI]
    s.players.p1.reserve = 7 // 後鬼は無償召喚＋前鬼3枚×(コスト1+維持1)=6＋後鬼維持1=7
    s.players.p1.soulCore = null
    summonFreeFromHandIndex(s, "p1", "テスト", 0)
    const zenkiCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === ZENKI).length
    assert(zenkiCount === 3, `後鬼召喚でトラッシュの前鬼3枚すべてをコスト支払い召喚できた: got ${zenkiCount}`)
    assert(s.players.p1.reserve === 0, `前鬼3枚ぶんのコスト3＋維持コア3（＋後鬼維持1）を消費してリザーブ0: got ${s.players.p1.reserve}`)
    assert(s.players.p1.trashCores === 3, `前鬼3枚ぶんの召喚コスト3がトラッシュへ移動: got ${s.players.p1.trashCores}`)

    // 動かない場面：後鬼召喚後にフィールドとリザーブを合わせても1コアしか無ければ（コスト1＋維持1＝2コアに足りない）、前鬼は召喚できない
    const s2 = game("f9-ng")
    s2.turnPlayer = "p1"
    s2.phase = "main"
    s2.players.p1.hand = [GOKI]
    s2.players.p1.trashCards = [ZENKI]
    s2.players.p1.reserve = 1 // 後鬼維持1でリザーブ0、場の後鬼1コアのみ＝計1コア（コスト1+維持1=2必要で不可）
    s2.players.p1.soulCore = null
    summonFreeFromHandIndex(s2, "p1", "テスト", 0)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === ZENKI), "コストと維持コアが足りなければ前鬼は召喚できない")
    assert(s2.players.p1.trashCards.includes(ZENKI), "召喚できない前鬼はトラッシュに残る")
}

console.log("すべてのチェックに合格しました 🎉（part1457）")
