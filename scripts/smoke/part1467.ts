// smoke パート1467（BS34 u13：BS34-036 機巧法師ヤテンコウ。N6 色・シンボル置き換え継続効果、Q5681、F19 起導の then で burstColor を読む）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols, instColors, instHasColor, instanceSymbolUnits } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const YATENKOU = "BS34-036" // 機巧法師ヤテンコウ（白・スピリット・コスト5）
const RED_SPIRIT = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const GREEN_NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス・コスト4）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・極シンボル）
const COLOR_AS_SPIRIT = "BS24-018" // 冥獣王オセロ（紫・Lv2〜3で赤としても扱う）
const SUPER_ARMOR_WHITE = "SD32-002" // イチバンスピアー（白・Lv1〜2で赤としても扱う・Lv2【超装甲：赤/白/青】）
const ORYX = "BS28-029" // リーディング・オリックス（白・Lv2〜3：アタックステップ終了後、自分の場が白だけのときドローステップ）
const WHITE_SBURST = "BS32-036" // 機巧要塞ハクゲイン（白・Sバースト：無償召喚）
const RED_SBURST = "BS32-007" // 武者竜リンドウ（赤・Sバースト：BP5000以下破壊＋無償召喚）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YATENKOU).name === "機巧法師ヤテンコウ" && getCard(YATENKOU).type === "spirit", "BS34-036 は機巧法師ヤテンコウ")
    assert(getCard(RED_SPIRIT).name === "ロクケラトプス" && getCard(RED_SPIRIT).colors[0] === "red", "BS01-002 は赤スピリット")
    assert(getCard(GREEN_NEXUS).name === "隠されたる賢者の樹" && getCard(GREEN_NEXUS).type === "nexus", "BS01-106 は緑ネクサス")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "BS24-058 は赤アルティメット")
    assert(getCard(COLOR_AS_SPIRIT).name === "冥獣王オセロ" && getCard(COLOR_AS_SPIRIT).colors[0] === "purple", "BS24-018 は紫スピリット")
    assert(getCard(SUPER_ARMOR_WHITE).name === "イチバンスピアー" && getCard(SUPER_ARMOR_WHITE).colors[0] === "white", "SD32-002 はイチバンスピアー")
    assert(getCard(ORYX).name === "リーディング・オリックス" && getCard(ORYX).type === "spirit", "BS28-029 はリーディング・オリックス")
    assert(getCard(WHITE_SBURST).name === "機巧要塞ハクゲイン" && getCard(WHITE_SBURST).colors[0] === "white", "BS32-036 は白Sバースト")
    assert(getCard(RED_SBURST).name === "武者竜リンドウ" && getCard(RED_SBURST).colors[0] === "red", "BS32-007 は赤Sバースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SPIRIT)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SPIRIT)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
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

console.log("=== 1. N6 動く場面：お互いのアタックステップ中、両陣営のスピリット/アルティメット/ネクサスが白だけになる ===")
{
    const s = game("n6-active")
    putSpirit(s, "p1", YATENKOU, 1)
    const ownNexus = putNexus(s, "p1", GREEN_NEXUS, 0)
    const oppRed = putSpirit(s, "p2", RED_SPIRIT, 1)
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)
    const oppColorAs = putSpirit(s, "p2", COLOR_AS_SPIRIT, 3) // Lv2：赤としても扱う
    s.players.p1.hand = [RED_SPIRIT]

    // メインステップ中は元の色のまま（動かない場面の前半確認）
    assert(instHasColor(ownNexus, "green") && !instHasColor(ownNexus, "white"), "メインステップ中：緑ネクサスは緑のまま")
    assert(instHasColor(oppRed, "red") && !instHasColor(oppRed, "white"), "メインステップ中：相手赤スピリットは赤のまま")
    assert(instHasColor(oppColorAs, "purple") && instHasColor(oppColorAs, "red"), "メインステップ中：オセロLv2は紫＋赤")

    // 自分のアタックステップへ移行
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入っている")
    assert(instColors(ownNexus).length === 1 && instColors(ownNexus)[0] === "white", "自分緑ネクサスが白だけとして扱われる")
    assert(instColors(oppRed).length === 1 && instColors(oppRed)[0] === "white", "相手赤スピリットが白だけとして扱われる")
    assert(instColors(oppUlt).length === 1 && instColors(oppUlt)[0] === "white", "相手赤アルティメットが白だけとして扱われる")
    assert(instColors(oppColorAs).length === 1 && instColors(oppColorAs)[0] === "white", "Q5678：赤としても扱う相手スピリットも白だけになる")

    // シンボルも白の軽減にだけ使える（Q5677）
    assert(countSymbols(s.players.p1, ["white"]) === 2 && countSymbols(s.players.p1, ["green"]) === 0, "自分側シンボル：白2・緑0")
    assert(
        countSymbols(s.players.p2, ["white"]) === 3 &&
            countSymbols(s.players.p2, ["red"]) === 0 &&
            countSymbols(s.players.p2, ["purple"]) === 0 &&
            countSymbols(s.players.p2, ["ultimate"]) === 0,
        "相手側シンボル（アルティメットの極シンボル含む）：白3・赤0・紫0・極0",
    )
    assert(instanceSymbolUnits(oppUlt).length === 1 && instanceSymbolUnits(oppUlt)[0]![0] === "white", "アルティメットのシンボル単位が白1つ")
    // 手札のカードの色は変わらない
    assert(getCard(s.players.p1.hand[0]!).colors[0] === "red", "手札の赤カードの色は変わらない")
}

console.log("=== 2. N6 動かない場面：【超装甲：白】持ちの相手スピリットは元の色のまま（Q5679） ===")
{
    const s = game("n6-immune")
    putSpirit(s, "p1", YATENKOU, 1)
    const armorLv2 = putSpirit(s, "p2", SUPER_ARMOR_WHITE, 2) // Lv2：【超装甲：赤/白/青】＋赤としても扱う
    const armorLv1 = putSpirit(s, "p2", SUPER_ARMOR_WHITE, 1) // Lv1：超装甲なし＋赤としても扱う

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入っている")
    assert(instHasColor(armorLv2, "red") && instHasColor(armorLv2, "white"), "Q5679：【超装甲：白】持ち(Lv2)は防いで赤＋白のまま")
    assert(!instHasColor(armorLv1, "red") && instHasColor(armorLv1, "white"), "超装甲なし(Lv1)は置き換わって白だけになる")
}

console.log("=== 3. Q5681：赤スピリットがいるとアタックステップ終了後の BS28-029 は発揮しない ===")
{
    const s = game("n6-q5681")
    putSpirit(s, "p1", YATENKOU, 1)
    putSpirit(s, "p1", RED_SPIRIT, 1)
    putSpirit(s, "p1", ORYX, 3) // Lv2：アタックステップ終了後、自分の場が白だけのときドローステップ
    const handBefore = s.players.p1.hand.length

    handleAction(s, "p1", { type: "nextPhase" }) // attack
    assert(s.phase === "attack", "アタックステップに入った")
    // アタックステップ中は赤スピリットも白として扱われている
    assert(instColors(s.players.p1.field.spirits[1]!).every((c) => c === "white"), "アタックステップ中は赤スピリットも白扱い")
    endTurn(s)
    assert(s.extraStepAfterAttackUsed !== true && s.players.p1.hand.length === handBefore, "Q5681：アタックステップ終了後は赤に戻っているため BS28-029 の追加ドローステップは発揮しない")
}

console.log("=== 4. F19 動く場面：白のSバーストを起導で発動した後、相手アルティメット1体をデッキの下に戻す ===")
{
    const s = game("f19-white")
    enableSoulCore(s)
    const yaten = putSpirit(s, "p1", YATENKOU, 2) // Lv2（維持2コア＋ソウルコアを1つ足して計3コア→払ってもLv2維持）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yaten.instanceId })
    s.players.p1.burst = WHITE_SBURST
    s.players.p1.burstSet = true
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)
    const oppDeckBefore = s.players.p2.deck.length

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: yaten.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WHITE_SBURST), "白Sバーストが起導で発動し召喚された")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "白バースト発動後、相手のアルティメットが場から離れた")
    assert(
        s.players.p2.deck.length === oppDeckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === RED_ULT,
        "相手のアルティメットがデッキの下に戻った",
    )
}

console.log("=== 5. F19 動かない場面①：白でないSバースト発動では戻さない ===")
{
    const s = game("f19-nonwhite")
    enableSoulCore(s)
    const yaten = putSpirit(s, "p1", YATENKOU, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yaten.instanceId })
    s.players.p1.burst = RED_SBURST
    s.players.p1.burstSet = true
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: yaten.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RED_SBURST), "赤Sバーストは起導で発動した")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "白でないバーストだったので相手のアルティメットは戻らない")
}

console.log("=== 6. F19 動かない場面②：ソウルコアを置いてLv2未満になったらバーストは発動するが戻さない ===")
{
    const s = game("f19-lvdrop")
    enableSoulCore(s)
    const yaten = putSpirit(s, "p1", YATENKOU, 1) // 通常1コア＋ソウルコア1個＝計2コア(Lv2)→ソウルコアを払うと1コア(Lv1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yaten.instanceId })
    s.players.p1.burst = WHITE_SBURST
    s.players.p1.burstSet = true
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: yaten.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WHITE_SBURST), "Lv2未満になっても白Sバースト自体は発動する")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "Lv2未満になったため後続のデッキ下戻しは発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1467）")
