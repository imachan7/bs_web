// smoke パート2131（BS51 u10 / BS49 u08a：F51-6 endsOnCardSwap・F51-19 blockerMatchesOwnHeavyArmor・F49-10 swapSelfWithZone refreshed と4枚 BS51-019・054・072・BS49-020）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { Color } from "../../server/src/type"
import { effectiveBp, instanceSymbolCount } from "../../shared/rules"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"

const BORN_GEVAUDAN = "BS51-019" // ボーン・ジェヴォーダン（紫・コスト3・無魔）
const VISHNAGA = "BS51-054" // ヴィシュナーガ・ヌリシンハ（白・コスト5・甲竜・重装甲：紫/黄）
const DARK_SQUALO = "BS51-072" // ダーク・スクアーロX（青・コスト4・異合）
const DIL_ZAYGER = "BS49-020" // 鬼刃剣士ディル・ザイガー（紫・コスト4・呪鬼）
const DEATH_ZAIA = "BS47-X02" // 鬼刃皇デス・ザイア（紫・コスト9）
const DEATH_ESPADA = "BS47-022" // 鬼刃デスエスパーダ（紫・コスト7）
const KOURIN_PURPLE = "BS40-019" // 紫・コスト3以上に《煌臨》
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const PURPLE_SPIRIT = "BS01-031" // デス・ハーデス（紫・コスト3・呪鬼）
const MUMA_SPIRIT = "BS01-032" // ガウルム（紫・コスト3・無魔）
const WHITE_VANILLA = "BS01-087" // メタルディー・バグ（白・コスト4）
const YELLOW_SPIRIT = "BS02-049" // ピヨン（黄・コスト0）
const GRANT_RED_ARMOR = "BS51-048" // 汎性・天照機巧兵（白・コスト3・機巧・武竜/機巧に重装甲：赤付与）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BORN_GEVAUDAN).name === "ボーン・ジェヴォーダン" && getCard(BORN_GEVAUDAN).cost === 3, "BS51-019確認")
    assert(getCard(VISHNAGA).name === "ヴィシュナーガ・ヌリシンハ" && getCard(VISHNAGA).cost === 5, "BS51-054確認")
    assert(getCard(DARK_SQUALO).name === "ダーク・スクアーロX" && getCard(DARK_SQUALO).cost === 4, "BS51-072確認")
    assert(getCard(DIL_ZAYGER).name === "鬼刃剣士ディル・ザイガー" && getCard(DIL_ZAYGER).cost === 4, "BS49-020確認")
    assert(getCard(DEATH_ZAIA).name === "鬼刃皇デス・ザイア" && getCard(DEATH_ZAIA).type === "spirit", "BS47-X02確認")
    assert(getCard(DEATH_ESPADA).name === "鬼刃デスエスパーダ" && getCard(DEATH_ESPADA).type === "spirit", "BS47-022確認")
    assert(getCard(KOURIN_PURPLE).colors.includes("purple") && getCard(KOURIN_PURPLE).effects.some((e) => e.kind === "kourin"), "BS40-019確認")
    assert(getCard(RED_VANILLA).name === "ロクケラトプス" && getCard(RED_VANILLA).colors.includes("red"), "BS01-002確認")
    assert(getCard(PURPLE_SPIRIT).name === "デス・ハーデス" && getCard(PURPLE_SPIRIT).colors.includes("purple"), "BS01-031確認")
    assert(getCard(MUMA_SPIRIT).name === "ガウルム" && getCard(MUMA_SPIRIT).family.includes("無魔"), "BS01-032確認")
    assert(getCard(WHITE_VANILLA).name === "メタルディー・バグ" && getCard(WHITE_VANILLA).colors.includes("white"), "BS01-087確認")
    assert(getCard(YELLOW_SPIRIT).name === "ピヨン" && getCard(YELLOW_SPIRIT).colors.includes("yellow"), "BS02-049確認")
    assert(getCard(GRANT_RED_ARMOR).name === "汎性・天照機巧兵" && getCard(GRANT_RED_ARMOR).family.includes("機巧"), "BS51-048確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttackStep(s: GameState): void {
    while (s.phase !== "attack") handleAction(s, s.turnPlayer, { type: "nextPhase" })
}

function passBothFlash(s: GameState): void {
    while (s.isFlashTiming) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function tryOppDestroyAll(s: GameState, color: Color, sourceType: "spirit" | "nexus" | "magic"): void {
    resolveAction(s, "p2", null, { type: "destroy", count: 1, all: true }, undefined, [color], sourceType)
}

console.log("=== 1. BS51-019-e1: 無魔アタック時・手札5枚以下で1ドロー ===")
{
    // 動く：手札5枚で無魔アタック → 1ドロー
    const s1 = game("019-e1-ok")
    put(s1, "p1", BORN_GEVAUDAN, 1)
    const muma = put(s1, "p1", MUMA_SPIRIT, 1)
    s1.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    toAttackStep(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: muma.instanceId })
    assert(s1.players.p1.hand.length === 6, `019-e1 動く: 手札5枚→6枚（実際=${s1.players.p1.hand.length}）`)

    // 動かない①：手札6枚で無魔アタック → ドローしない
    const s2 = game("019-e1-hand6")
    put(s2, "p1", BORN_GEVAUDAN, 1)
    const muma2 = put(s2, "p1", MUMA_SPIRIT, 1)
    s2.players.p1.hand = Array.from({ length: 6 }, () => RED_VANILLA)
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: muma2.instanceId })
    assert(s2.players.p1.hand.length === 6, `019-e1 動かない①: 手札6枚のまま（実際=${s2.players.p1.hand.length}）`)

    // 動かない②：無魔でないスピリットがアタック → ドローしない
    const s3 = game("019-e1-non-muma")
    put(s3, "p1", BORN_GEVAUDAN, 1)
    const other = put(s3, "p1", RED_VANILLA, 1)
    s3.players.p1.hand = [RED_VANILLA]
    toAttackStep(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: other.instanceId })
    assert(s3.players.p1.hand.length === 1, `019-e1 動かない②: 無魔以外はドローしない（実際=${s3.players.p1.hand.length}）`)
}

console.log("=== 2. F51-6 & BS51-019-e2: 手札3枚以下で回復＆シンボル0・Q8050・煌臨と入れ替わりで解除 ===")
{
    // 動く：手札3枚でアタック → 回復＆シンボル0。e1で手札4枚になってもシンボルは0のまま（Q8050）
    const s1 = game("019-e2-ok")
    const me = put(s1, "p1", BORN_GEVAUDAN, 1)
    s1.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA]
    toAttackStep(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!me.isRested, "019-e2 動く: アタック後に回復状態")
    assert(s1.players.p1.hand.length === 4, "019-e1 も同時に発揮して手札が4枚になる")
    assert(instanceSymbolCount(me) === 0, `Q8050: 手札4枚になってもシンボル0のまま（実際=${instanceSymbolCount(me)}）`)
    passBothFlash(s1)
    const lifeBefore = s1.players.p2.life
    takeLifeAndResolve(s1, "p2")
    assert(s1.players.p2.life === lifeBefore, `シンボル0なのでライフが減らない（${lifeBefore}→${s1.players.p2.life}）`)

    // 動かない：手札4枚でアタック → e2は発揮せず疲労のまま・シンボル1のまま
    const s2 = game("019-e2-hand4")
    const me2 = put(s2, "p1", BORN_GEVAUDAN, 1)
    s2.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(me2.isRested, "019-e2 動かない: 手札4枚では回復しない")
    assert(instanceSymbolCount(me2) === 1, `019-e2 動かない: シンボル1のまま（実際=${instanceSymbolCount(me2)}）`)

    // F51-6 核心①：バトル中に《煌臨》すると endsOnCardSwap:true のシンボル0は消え、印の無い記録（ターン中BP+3000）は残る
    const s3 = game("f51-6-kourin")
    const me3 = put(s3, "p1", BORN_GEVAUDAN, 1)
    s3.players.p1.hand = [KOURIN_PURPLE, RED_VANILLA]
    s3.players.p1.soulCore = { zone: "reserve" }
    toAttackStep(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(instanceSymbolCount(me3) === 0, "前提: 煌臨前はシンボル0")
    // 印の無い期間つき効果（ターン中BP+3000）を追加しておく
    resolveAction(s3, "p1", me3, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "bp", amount: 3000 }] })
    assert(effectiveBp(s3, "p1", me3) === 6000, "前提: ターン中BP+3000が乗っている")
    // 相手のフラッシュをパスして自分のフラッシュへ
    assert(s3.isFlashTiming, "フラッシュタイミング中")
    if (s3.priorityPlayer === "p2") handleAction(s3, "p2", { type: "pass" })
    const kourinIdx = s3.players.p1.hand.indexOf(KOURIN_PURPLE)
    handleAction(s3, "p1", { type: "kourin", handIndex: kourinIdx, targetInstanceId: me3.instanceId })
    assert(me3.cardId === KOURIN_PURPLE, "《煌臨》して cardId が差し替わった")
    assert(instanceSymbolCount(me3) === 1, `F51-6: 《煌臨》で endsOnCardSwap のシンボル0が解除された（実際=${instanceSymbolCount(me3)}）`)
    assert(effectiveBp(s3, "p1", me3) === 9000, `F51-6: 印の無いターン中BP+3000は残る（6000+3000=9000、実際=${effectiveBp(s3, "p1", me3)}）`)

    // F51-6 核心②：入れ替わり（swapCardWithFieldSpirit）でも endsOnCardSwap:true が消え、印の無い記録は残る
    const s4 = game("f51-6-swap")
    const me4 = put(s4, "p1", BORN_GEVAUDAN, 1)
    s4.players.p1.hand = [RED_VANILLA]
    toAttackStep(s4)
    handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId })
    assert(instanceSymbolCount(me4) === 0, "前提: 入れ替わり前はシンボル0")
    resolveAction(s4, "p1", me4, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "bp", amount: 2000 }] })
    swapCardWithFieldSpirit(s4, "p1", PURPLE_SPIRIT, me4, "keep", "hand", "hand")
    assert(me4.cardId === PURPLE_SPIRIT, "入れ替わりで cardId が差し替わった")
    assert(instanceSymbolCount(me4) === 1, `F51-6: 入れ替わりで endsOnCardSwap のシンボル0が解除された（実際=${instanceSymbolCount(me4)}）`)
    assert(effectiveBp(s4, "p1", me4) === 6000, `F51-6: 印の無いターン中BP+2000は残る（4000+2000=6000、実際=${effectiveBp(s4, "p1", me4)}）`)
}

console.log("=== 3. BS51-072: アタック時2枚破棄＆シンボル0（e1）・Lv2-3コア+1（e2） ===")
{
    // 動く：Lv2（コア2個）でアタック → 相手デッキ2枚破棄＋シンボル0＋自身にコア1個追加（計3個）
    const s1 = game("072-lv2")
    const me = put(s1, "p1", DARK_SQUALO, 2)
    const oppDeckBefore = s1.players.p2.deck.length
    toAttackStep(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s1.players.p2.deck.length === oppDeckBefore - 2, "072-e1: 相手デッキ2枚破棄")
    assert(instanceSymbolCount(me) === 0, "072-e1: シンボル0になった")
    assert(me.cores === 3, `072-e2: Lv2でコア+1（2→3、実際=${me.cores}）`)
    // 入れ替わりでシンボル0解除
    swapCardWithFieldSpirit(s1, "p1", PURPLE_SPIRIT, me, "keep", "hand", "hand")
    assert(instanceSymbolCount(me) === 1, "072-e1: 入れ替わりでシンボル0解除")

    // 動かない（Lv1）：e1は動くが e2（Lv2-3）は動かない
    const s2 = game("072-lv1")
    const me2 = put(s2, "p1", DARK_SQUALO, 1)
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(instanceSymbolCount(me2) === 0, "072-e1: Lv1でもシンボル0")
    assert(me2.cores === 1, `072-e2 動かない: Lv1なのでコアが増えない（実際=${me2.cores}）`)
}

console.log("=== 4. F51-19 & BS51-054: 重装甲：紫/黄（e1）＆指定色ブロック時回復（e2） ===")
{
    // e1 動く：紫の相手スピリット効果による破壊を受けない
    const s1 = game("054-e1-armor")
    const me = put(s1, "p1", VISHNAGA, 1)
    tryOppDestroyAll(s1, "purple", "spirit")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "054-e1: 紫のスピリット効果を受けない")
    // e1 動かない：赤の相手スピリット効果による破壊は受ける
    tryOppDestroyAll(s1, "red", "spirit")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "054-e1: 赤のスピリット効果は受ける")

    // e2 動く①：Lv2のBS51-054（重装甲：紫/黄）が紫の相手スピリットにブロックされたとき回復する
    const s2 = game("054-e2-purple")
    const me2 = put(s2, "p1", VISHNAGA, 2)
    const oppPurple = put(s2, "p2", PURPLE_SPIRIT, 1)
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    declareBlock(s2, "p2", oppPurple.instanceId)
    assert(!me2.isRested, "054-e2 動く①: 紫にブロックされて回復した")

    // e2 動く②：黄の相手スピリットにブロックされたときも回復する
    const s3 = game("054-e2-yellow")
    const me3 = put(s3, "p1", VISHNAGA, 2)
    const oppYellow = put(s3, "p2", YELLOW_SPIRIT, 1)
    toAttackStep(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    declareBlock(s3, "p2", oppYellow.instanceId)
    assert(!me3.isRested, "054-e2 動く②: 黄にブロックされて回復した")

    // e2 動く③（付与された色）：BS51-048（自身に重装甲：赤を付与）が赤の相手スピリットにブロックされたとき回復する
    const s4 = game("054-e2-granted-color")
    put(s4, "p1", VISHNAGA, 2)
    const ally = put(s4, "p1", GRANT_RED_ARMOR, 1)
    const oppRed = put(s4, "p2", RED_VANILLA, 1)
    toAttackStep(s4)
    handleAction(s4, "p1", { type: "attack", instanceId: ally.instanceId })
    declareBlock(s4, "p2", oppRed.instanceId)
    assert(!ally.isRested, "054-e2 動く③: 付与された重装甲：赤の相手スピリットにブロックされて回復した")

    // e2 動かない①：指定外の色（赤）にBS51-054がブロックされたときは回復しない
    const s5 = game("054-e2-wrong-color")
    const me5 = put(s5, "p1", VISHNAGA, 2)
    const oppRed5 = put(s5, "p2", RED_VANILLA, 1)
    toAttackStep(s5)
    handleAction(s5, "p1", { type: "attack", instanceId: me5.instanceId })
    declareBlock(s5, "p2", oppRed5.instanceId)
    assert(me5.isRested, "054-e2 動かない①: 指定外の赤にブロックされても回復しない")

    // e2 動かない②：Lv1では紫にブロックされても回復しない
    const s6 = game("054-e2-lv1")
    const me6 = put(s6, "p1", VISHNAGA, 1)
    const oppPurple6 = put(s6, "p2", PURPLE_SPIRIT, 1)
    toAttackStep(s6)
    handleAction(s6, "p1", { type: "attack", instanceId: me6.instanceId })
    declareBlock(s6, "p2", oppPurple6.instanceId)
    assert(me6.isRested, "054-e2 動かない②: Lv1では回復しない")

    // e2 動かない③：【重装甲】を持たない自分のスピリットが紫にブロックされても回復しない
    const s7 = game("054-e2-no-armor")
    put(s7, "p1", VISHNAGA, 2)
    const plain = put(s7, "p1", WHITE_VANILLA, 1)
    const oppPurple7 = put(s7, "p2", PURPLE_SPIRIT, 1)
    toAttackStep(s7)
    handleAction(s7, "p1", { type: "attack", instanceId: plain.instanceId })
    declareBlock(s7, "p2", oppPurple7.instanceId)
    assert(plain.isRested, "054-e2 動かない③: 重装甲を持たないスピリットは回復しない")

    // e2 任意確認（interactiveTargets: true）：断れば回復しない
    const s8 = game("054-e2-interactive-decline", true)
    const me8 = put(s8, "p1", VISHNAGA, 2)
    const oppPurple8 = put(s8, "p2", PURPLE_SPIRIT, 1)
    toAttackStep(s8)
    handleAction(s8, "p1", { type: "attack", instanceId: me8.instanceId })
    declareBlock(s8, "p2", oppPurple8.instanceId)
    assert(s8.pendingChoice !== null, "054-e2 対話: 回復の任意確認が出る")
    handleAction(s8, "p1", { type: "resolveChoice" })
    assert(me8.isRested, "054-e2 対話: 断れば回復しない")
}

console.log("=== 5. F49-10 & BS49-020: 回復状態入れ替え（e1）＆鬼刃耐性（e2） ===")
{
    // e1 動く①：手札の鬼刃皇デス・ザイアと回復状態で入れ替わる
    const s1 = game("020-e1-hand")
    const me = put(s1, "p1", DIL_ZAYGER, 1)
    s1.players.p1.hand = [DEATH_ZAIA]
    toAttackStep(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cardId === DEATH_ZAIA, "020-e1 動く①: 手札の鬼刃皇デス・ザイアと入れ替わった")
    assert(!me.isRested, "F49-10: 入れ替わり後に回復状態になっている")
    assert(s1.players.p1.hand.includes(DIL_ZAYGER), "020-e1 動く①: 元のディル・ザイガーが手札に戻った")
    assert(s1.players.p1.hand.length === 2, `020-e1 動く①: 1ドロー+手札戻し-1枚=2枚（実際=${s1.players.p1.hand.length}）`)

    // e1 動く②：トラッシュの鬼刃皇デス・ザイアと回復状態で入れ替わる
    const s2 = game("020-e1-trash")
    const me2 = put(s2, "p1", DIL_ZAYGER, 1)
    s2.players.p1.trashCards = [DEATH_ZAIA]
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(me2.cardId === DEATH_ZAIA, "020-e1 動く②: トラッシュの鬼刃皇デス・ザイアと入れ替わった")
    assert(!me2.isRested, "F49-10: トラッシュからでも回復状態になる")
    assert(s2.players.p1.trashCards.includes(DIL_ZAYGER), "020-e1 動く②: 元のディル・ザイガーがトラッシュに置かれた")

    // e1 動かない：条件に合わないカード（鬼刃デスエスパーダ）しかないとき入れ替わらない
    const s3 = game("020-e1-nomatch")
    const me3 = put(s3, "p1", DIL_ZAYGER, 1)
    s3.players.p1.hand = [DEATH_ESPADA]
    s3.players.p1.trashCards = [DEATH_ESPADA]
    toAttackStep(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(me3.cardId === DIL_ZAYGER, "020-e1 動かない: 対象外カードでは入れ替わらない")
    assert(me3.isRested, "020-e1 動かない: 疲労状態のまま")
    assert(s3.players.p1.hand.length === 2, "020-e1 動かない: 1ドロー自体は行われる")

    // F49-10 対照：refreshed なしの swapSelfWithZone は疲労状態のまま入れ替わる
    const s4 = game("f49-10-keep")
    const me4 = put(s4, "p1", DIL_ZAYGER, 1)
    me4.isRested = true
    s4.players.p1.hand = [DEATH_ZAIA]
    resolveAction(s4, "p1", me4, { type: "swapSelfWithZone", zones: ["hand", "trash"], pick: { name: "鬼刃皇デス・ザイア" } })
    assert(me4.cardId === DEATH_ZAIA && me4.isRested, "F49-10 対照: refreshed 無しは同じ状態（疲労）のまま入れ替わる")

    // F49-10 対話あり（interactiveTargets: true）：手札とトラッシュの両方にあるとき、選択して再開し回復状態になる
    const s5 = game("020-e1-interactive", true)
    const me5 = put(s5, "p1", DIL_ZAYGER, 1)
    s5.players.p1.hand = [DEATH_ZAIA]
    s5.players.p1.trashCards = [DEATH_ZAIA]
    toAttackStep(s5)
    handleAction(s5, "p1", { type: "attack", instanceId: me5.instanceId })
    assert(s5.pendingChoice !== null, "020-e1 対話: 任意確認が出る")
    handleAction(s5, "p1", { type: "resolveChoice", option: s5.pendingChoice!.options![0]! })
    assert(s5.pendingChoice !== null && (s5.pendingChoice.options?.length ?? 0) === 2, "020-e1 対話: 手札とトラッシュの2択が出る")
    const trashOpt = s5.pendingChoice!.options!.find((o) => o.includes("トラッシュ"))!
    handleAction(s5, "p1", { type: "resolveChoice", option: trashOpt })
    assert(me5.cardId === DEATH_ZAIA && !me5.isRested, "020-e1 対話: 選択再開後に回復状態で入れ替わった")
    assert(s5.players.p1.trashCards.includes(DIL_ZAYGER), "020-e1 対話: トラッシュを選んだので元のカードがトラッシュへ")

    // e2 動く：Lv2（コア3個）でアタック時、「鬼刃」自分のスピリットすべてが相手スピリット/ネクサス効果を受けない
    const s6 = game("020-e2-lv2")
    const me6 = put(s6, "p1", DIL_ZAYGER, 3)
    const onibaAlly = put(s6, "p1", DEATH_ESPADA, 1)
    const nonOniba = put(s6, "p1", PURPLE_SPIRIT, 1)
    toAttackStep(s6)
    handleAction(s6, "p1", { type: "attack", instanceId: me6.instanceId })
    // 相手スピリット効果による破壊：「鬼刃」は耐え、それ以外は破壊される
    tryOppDestroyAll(s6, "red", "spirit")
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === me6.instanceId), "020-e2 動く: 自身は相手スピリット効果を受けない")
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === onibaAlly.instanceId), "020-e2 動く: 他の鬼刃も相手スピリット効果を受けない")
    assert(!s6.players.p1.field.spirits.some((x) => x.instanceId === nonOniba.instanceId), "020-e2 動かない: 鬼刃以外は相手スピリット効果で破壊される")
    // 相手ネクサス効果による破壊も「鬼刃」は耐える
    tryOppDestroyAll(s6, "red", "nexus")
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === onibaAlly.instanceId), "020-e2 動く: 相手ネクサス効果も受けない")
    // 相手マジック効果による破壊は受ける
    tryOppDestroyAll(s6, "red", "magic")
    assert(!s6.players.p1.field.spirits.some((x) => x.instanceId === onibaAlly.instanceId), "020-e2 動かない: 相手マジック効果は受ける")

    // e2 動かない：Lv1では耐性が付かない
    const s7 = game("020-e2-lv1")
    const me7 = put(s7, "p1", DIL_ZAYGER, 1)
    toAttackStep(s7)
    handleAction(s7, "p1", { type: "attack", instanceId: me7.instanceId })
    tryOppDestroyAll(s7, "red", "spirit")
    assert(!s7.players.p1.field.spirits.some((x) => x.instanceId === me7.instanceId), "020-e2 動かない: Lv1では相手スピリット効果を受ける")

    // e1＋e2 同時誘発（Lv2・手札にデス・ザイアあり）：e1で入れ替わったあともe2の耐性が発揮する
    const s8 = game("020-e1-e2-both")
    const me8 = put(s8, "p1", DIL_ZAYGER, 3)
    s8.players.p1.hand = [DEATH_ZAIA]
    toAttackStep(s8)
    handleAction(s8, "p1", { type: "attack", instanceId: me8.instanceId })
    assert(me8.cardId === DEATH_ZAIA && !me8.isRested, "020 e1+e2: 入れ替わり後に回復状態になっている")
    tryOppDestroyAll(s8, "red", "spirit")
    assert(s8.players.p1.field.spirits.some((x) => x.instanceId === me8.instanceId), "020 e1+e2: 入れ替わった後もe2の耐性が鬼刃に効いている")
}

console.log("すべてのチェックに合格しました 🎉（part2131）")
