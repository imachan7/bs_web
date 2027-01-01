// smoke パート1430（BS33 u18：BS33-XX02 六絶神 封印のシュトローム・ハイド／F42・F43）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS33-XX02" // 六絶神 封印のシュトローム・ハイド（青・スピリット・コスト5）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const VANILLA_BLUE = "BS15-046" // ランマー・ゴレム（青・スピリット・コスト0）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・2枚ドロー）
const STRONG_DRAW = "SD02-017" // ストロングドロー（青・マジック・3枚ドロー2枚破棄）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・マジック・バウンス）
const GATHER_FORCE = "BS01-136" // ギャザーフォース（緑・マジック・ボイド→リザーブ1）
const JUDGEMENT_CALL = "BS24-098" // ジャッジメントコール（赤・マジック・6枚オープン→滅龍1枚手札）
const METSURYU = "BS24-X01" // 断罪の滅龍ジャッジメント・ドラゴニス（赤・滅龍）
const SUPER_ARMOR_WHITE = "BS31-XX02" // 六絶神 鉄壁のクロム・リゼルファー（白・超装甲6色）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "六絶神 封印のシュトローム・ハイド" && getCard(TARGET).type === "spirit" && getCard(TARGET).colors.includes("blue"), "TARGETはBS33-XX02")
    assert(getCard(VANILLA_RED).name === "ロクケラトプス" && getCard(VANILLA_RED).colors.includes("red"), "VANILLA_REDは赤スピリット")
    assert(getCard(VANILLA_BLUE).name === "ランマー・ゴレム" && getCard(VANILLA_BLUE).colors.includes("blue"), "VANILLA_BLUEは青スピリット")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "RED_ULTは赤アルティメット")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).colors.includes("red"), "DOUBLE_DRAWは赤ドローマジック")
    assert(getCard(STRONG_DRAW).name === "ストロングドロー" && getCard(STRONG_DRAW).colors.includes("blue"), "STRONG_DRAWは青ドローマジック")
    assert(getCard(DREAM_RIBBON).name === "ドリームリボン" && getCard(DREAM_RIBBON).colors.includes("white"), "DREAM_RIBBONは白バウンスマジック")
    assert(getCard(GATHER_FORCE).name === "ギャザーフォース" && getCard(GATHER_FORCE).colors.includes("green"), "GATHER_FORCEは緑コア増マジック")
    assert(getCard(JUDGEMENT_CALL).name === "ジャッジメントコール" && getCard(JUDGEMENT_CALL).colors.includes("red"), "JUDGEMENT_CALLは赤オープン手札加えマジック")
    assert(getCard(METSURYU).name === "断罪の滅龍ジャッジメント・ドラゴニス" && getCard(METSURYU).family.includes("滅龍"), "METSURYUは滅龍スピリット")
    assert(getCard(SUPER_ARMOR_WHITE).name === "六絶神 鉄壁のクロム・リゼルファー" && getCard(SUPER_ARMOR_WHITE).colors.includes("white"), "SUPER_ARMOR_WHITEは白超装甲持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F42 / XX02-1 動く: 青以外の効果でデッキから手札を増やせない ===")
{
    const s = game("xx02-hand-block")
    put(s, "p1", TARGET, 1)
    s.players.p1.hand = [DOUBLE_DRAW]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === deckBefore, "赤マジック（ダブルドロー）でドローできない")

    // Q5607: デッキからオープンして手札に加える青以外の効果では手札に加えられず破棄される
    s.players.p1.hand = [JUDGEMENT_CALL]
    s.players.p1.deck[0] = METSURYU
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 0, "赤オープン効果で手札が増えない")
    assert(s.players.p1.trashCards.includes(METSURYU), "オープンした滅龍カードは手札に加えられず破棄される（Q5607）")

    // Q5606: 超装甲：青を持つ白スピリットの効果でもドローできない
    const armor = put(s, "p2", SUPER_ARMOR_WHITE, 1)
    const oppHandBefore = s.players.p2.hand.length
    resolveAction(s, "p2", armor, { type: "draw", count: 2 }, undefined, ["white"], "spirit")
    assert(s.players.p2.hand.length === oppHandBefore, "超装甲：青を持つ白スピリットの効果でもドローできない（Q5606）")
}

console.log("=== 2. F42 / XX02-1 動かない: 青1色の効果・フィールドバウンス・ドローステップは止めない ===")
{
    const s = game("xx02-hand-allow")
    put(s, "p1", TARGET, 1)
    // 青のマジックはドローできる（3枚引いて2枚破棄→手札1枚）
    s.players.p1.hand = [STRONG_DRAW]
    const deckBeforeStrong = s.players.p1.deck.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 1 && s.players.p1.deck.length === deckBeforeStrong - 3, "青マジック（ストロングドロー）でドローできる")

    // 青を含む多色の効果は「青以外の効果」に入るのでドローできない（Q8271・2027-01-01 ユーザー確認）
    resolveAction(s, "p2", null, { type: "draw", count: 1 }, undefined, ["red", "blue"], "magic")
    assert(s.players.p2.hand.length === 0, "青を含む多色の効果ではドローできない")

    // フィールドから手札に戻す青以外の効果は止めない
    put(s, "p2", VANILLA_RED, 1)
    s.players.p1.hand = [DREAM_RIBBON]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA_RED), "白マジック（ドリームリボン）のフィールドからの手札戻しは止めない")

    // ドローステップのドローは止めない（ターン交代して p2 のドローステップを通す）
    const p2HandBefore = s.players.p2.hand.length
    endTurn(s)
    assert(s.players.p2.hand.length === p2HandBefore + 1, "ドローステップのルール処理ドローは止めない")
}

console.log("=== 3. F42 / XX02-1 動く: 青以外の効果でボイドからコアを増やせない ===")
{
    const s = game("xx02-core-block")
    put(s, "p1", TARGET, 1)
    const rBefore = s.players.p1.reserve
    s.players.p1.hand = [GATHER_FORCE]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    // コスト3を払ってボイドから増えない → reserve は rBefore - 3
    assert(s.players.p1.reserve === rBefore - 3, "緑マジック（ギャザーフォース）でボイドからリザーブにコアを置けない")

    // フィールド・ライフ・トラッシュへのボイドからの配置も止める
    const sp = put(s, "p2", VANILLA_RED, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p2", sp, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 }, undefined, ["red"], "spirit")
    resolveAction(s, "p2", sp, { type: "placeCores", from: "void", to: "life", count: 1 }, undefined, ["red"], "spirit")
    resolveAction(s, "p2", sp, { type: "placeCores", from: "void", to: "trash", count: 1 }, undefined, ["red"], "spirit")
    assert(sp.cores === 1, "赤の効果でボイドからスピリットにコアを置けない")
    assert(s.players.p2.life === lifeBefore, "赤の効果でボイドからライフにコアを置けない")
    assert(s.players.p2.trashCores === trashBefore, "赤の効果でボイドからトラッシュにコアを置けない")

    // Q5606: 超装甲：青を持つ白スピリットの効果でもボイドからコアを置けない
    const armor = put(s, "p2", SUPER_ARMOR_WHITE, 1)
    const oppResBefore = s.players.p2.reserve
    resolveAction(s, "p2", armor, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["white"], "spirit")
    assert(s.players.p2.reserve === oppResBefore, "超装甲：青を持つ白スピリットの効果でもボイドからコアを増やせない（Q5606）")
}

console.log("=== 4. F42 / XX02-1 動かない: 青1色の効果とコアステップのルール処理は止めない ===")
{
    const s = game("xx02-core-allow")
    put(s, "p1", TARGET, 1)
    const rBefore = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 2 }, undefined, ["blue"], "magic")
    assert(s.players.p1.reserve === rBefore + 2, "青の効果ではボイドからリザーブにコアを置ける")

    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["red", "blue"], "magic")
    assert(s.players.p1.reserve === rBefore + 2, "青を含む多色の効果ではボイドからコアを置けない")

    // コアステップのルール処理は止めない
    const p2ResBefore = s.players.p2.reserve
    endTurn(s)
    assert(s.players.p2.reserve === p2ResBefore + 1, "コアステップのルール処理のコア増加は止めない")
}

console.log("=== 5. F43 / XX02-2 動く: Lv2で相手の効果で破壊・バウンス・消滅＋相手トラッシュ20枚で青以外全破壊 ===")
{
    // 5a: 破壊（デッドリィバランス）
    const s = game("BS33-XX02-e3")
    put(s, "p1", TARGET, 4) // Lv2
    const ownRed = put(s, "p1", VANILLA_RED, 1)
    const ownBlue = put(s, "p1", VANILLA_BLUE, 1)
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    const oppUlt = put(s, "p2", RED_ULT, 3)
    s.players.p2.trashCards = Array.from({ length: 20 }, () => VANILLA_RED)

    // 相手ターンへ進めて p2 がデッドリィバランスを使うのではなく、p1 メインでも p2 のフラッシュとして解決
    // ここでは opponent の効果として resolveAction で XX02 を破壊する（デッドリィバランス相当）
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 5 } } }, s.players.p1.field.spirits[0]!.instanceId, ["purple"], "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownRed.instanceId), "自分の赤スピリットも破壊される（Q5608）")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownBlue.instanceId), "自分の青スピリットは残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "相手の赤スピリットは破壊される")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "相手の赤アルティメットは破壊される")
}
{
    // 5b: 手札戻し（Q5609）
    const s = game("BS33-XX02-e5")
    const xx02 = put(s, "p1", TARGET, 4) // Lv2
    const ownRed = put(s, "p1", VANILLA_RED, 1)
    const ownBlue = put(s, "p1", VANILLA_BLUE, 1)
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    s.players.p2.trashCards = Array.from({ length: 20 }, () => VANILLA_RED)

    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, xx02.instanceId, ["white"], "magic")
    assert(s.players.p1.hand.includes(TARGET), "XX02は手札に戻る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownRed.instanceId), "手札戻しでも自分の赤スピリットが破壊される（Q5609）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "手札戻しでも相手の赤スピリットが破壊される（Q5609）")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownBlue.instanceId), "青スピリットは残る")
}
{
    // 5c: 消滅（Q5609）
    const s = game("BS33-XX02-e4")
    const xx02 = put(s, "p1", TARGET, 4) // Lv2
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    const ownBlue = put(s, "p1", VANILLA_BLUE, 1)
    s.players.p2.trashCards = Array.from({ length: 20 }, () => VANILLA_RED)

    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], count: 4, targets: 1, to: "reserve" }, xx02.instanceId, ["purple"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "相手の効果による消滅でも青以外のスピリットを破壊する（Q5609）")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownBlue.instanceId), "消滅時でも青スピリットは残る")
}

console.log("=== 6. F43 / XX02-2 動かない: トラッシュ19枚・Lv1・バトル破壊では発火しない ===")
{
    // 6a: トラッシュ19枚
    const s = game("xx02-trash-19")
    const xx02 = put(s, "p1", TARGET, 4) // Lv2
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    s.players.p2.trashCards = Array.from({ length: 19 }, () => VANILLA_RED)

    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 5 } } }, xx02.instanceId, ["purple"], "magic")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "相手トラッシュ19枚では破壊しない")
}
{
    // 6b: Lv1（コア1個）
    const s = game("xx02-lv1")
    const xx02 = put(s, "p1", TARGET, 1) // Lv1
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    s.players.p2.trashCards = Array.from({ length: 20 }, () => VANILLA_RED)

    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 5 } } }, xx02.instanceId, ["purple"], "magic")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "Lv1では発火しない")
}
{
    // 6c: バトルのBP比較で破壊
    const s = game("xx02-battle")
    const xx02 = put(s, "p1", TARGET, 4) // Lv2 BP12000
    const oppHigh = put(s, "p2", METSURYU, 8) // Lv3 BP15000以上
    const oppRed = put(s, "p2", VANILLA_RED, 1)
    s.players.p2.trashCards = Array.from({ length: 20 }, () => VANILLA_RED)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: xx02.instanceId })
    declareBlock(s, "p2", oppHigh.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === xx02.instanceId), "XX02はバトルで破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "バトル破壊ではXX02-2は発火しない")
}

console.log("すべてのチェックに合格しました 🎉（part1430）")
