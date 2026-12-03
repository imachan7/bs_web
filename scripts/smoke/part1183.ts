// smoke パート1183（BS25 白 U10：033-1【超装甲】（アルティメットの効果も防ぐ）、067-1 の付与、
// 033-2 Uトリガーで置かれた武装カードの判定コスト+1（N3）、033-3 相手のリフレッシュステップに自分も行う（N4）、
// X01-2 青シンボル2つでブロック時効果がアタック時にも発揮、030-1 白のアルティメットのバトル破壊時に手札へ戻し回復。
// docs/design/BS25_PLAN_white.md・BS25_PLAN_yellow.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    effectiveBp,
    engineRunTurnStart,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst, hasSuperArmorAgainst } from "../../shared/rules"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"

const VERZ = "BS25-033" // 運命姫神ヴェルザンディ（白・コスト5・武装）
const GARM = "BS25-030" // グレイガルム（白・コスト4）
const SHIELD = "BS25-067" // 装甲都市シールドニア（白・ネクサス・コスト4）
const ENTER = "BS25-X01" // 甲竜戦艦エンタープライズ（白・コスト10）
const DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const BELL = "SD20-008" // アルティメットキャノン・ベル（白・アルティメット・コスト4・Lv1BP7000）
const ROCK = "BS24-075" // アルティメット・ロックゴレム（青・アルティメット・コスト4・Lv3BP6000）
const GIGA = "BS01-025" // 要塞龍ギガ（赤・コスト8・Lv2BP10000）
const GATL = "BS01-084" // ガトリングスタンド（白・武装・コスト3）
const ORYX = "BS17-046" // オリクス盗賊団（青・コスト1）
const CRYS = "BS10-036" // 水晶魚クリスティール（白・効果なし・Lv2BP6000/Lv3BP7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VERZ).name === "運命姫神ヴェルザンディ" && getCard(VERZ).family.includes("武装"), "VERZは武装")
    assert(getCard(GARM).name === "グレイガルム" && getCard(GARM).cost === 4, "GARMはコスト4")
    assert(getCard(SHIELD).name === "装甲都市シールドニア" && getCard(SHIELD).type === "nexus", "SHIELDはネクサス")
    assert(getCard(ENTER).name === "甲竜戦艦エンタープライズ" && getCard(ENTER).cost === 10, "ENTERはコスト10")
    assert(getCard(DRAG).name === "アルティメット・ドラグサウルス" && getCard(DRAG).type === "ultimate" && getCard(DRAG).cost === 4, "DRAGはコスト4のアルティメット")
    assert(getCard(BELL).name === "アルティメットキャノン・ベル" && getCard(BELL).type === "ultimate" && getCard(BELL).colors.includes("white"), "BELLは白のアルティメット")
    assert(getCard(ROCK).name === "アルティメット・ロックゴレム" && getCard(ROCK).colors.includes("blue"), "ROCKは青のアルティメット")
    assert(getCard(GIGA).name === "要塞龍ギガ" && getCard(GIGA).levels[1]!.bp === 10000, "GIGAはLv2BP10000")
    assert(getCard(GATL).name === "ガトリングスタンド" && getCard(GATL).family.includes("武装") && getCard(GATL).cost === 3, "GATLは武装のコスト3")
    assert(getCard(ORYX).name === "オリクス盗賊団" && getCard(ORYX).colors.includes("blue") && getCard(ORYX).symbol.length === 1, "ORYXは青シンボル1つ")
    assert(getCard(CRYS).name === "水晶魚クリスティール" && !getCard(CRYS).effects?.length, "CRYSは効果なしの白")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)

const attempt = (actorPid: PlayerId, sourceType: "spirit" | "ultimate" | "magic" | "brave", colors: string[]) => ({
    op: "destroy" as const,
    scope: "targeted" as const,
    actorPid,
    sourceType,
    sourceColors: colors as ("red" | "purple")[],
})

console.log("=== 033-1 ヴェルザンディ【超装甲：赤/紫】：赤/紫のスピリット・アルティメット・マジックの効果を受けない ===")
{
    const s = game("verz-armor")
    const verz = put(s, "p1", VERZ, 1)
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p2", "spirit", ["red"])) !== null, "相手の赤のスピリットの効果は防ぐ")
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p2", "ultimate", ["red"])) !== null, "相手の赤のアルティメットの効果も防ぐ（【装甲】との差分）")
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p2", "magic", ["purple"])) !== null, "相手の紫のマジックの効果は防ぐ")
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p2", "spirit", ["green"])) === null, "緑のスピリットの効果は受ける")
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p2", "brave", ["red"])) === null, "ブレイヴの効果は【装甲】と同じく防がない")
    assert(boardResistanceAgainst(s, "p1", verz, attempt("p1", "spirit", ["red"])) === null, "自分の赤の効果は受ける")
}

console.log("=== 067-1 シールドニア：Lv3以上の自分の白のスピリット/アルティメットに【超装甲：緑】を与える ===")
{
    const s = game("shield-grant")
    putNexus(s, "p1", SHIELD, 0) // Lv1（067-1 は Lv1･Lv2）
    const crys3 = put(s, "p1", CRYS, 3) // Lv3・白
    const crys2 = put(s, "p1", CRYS, 2) // Lv2・白
    const rok = put(s, "p2", VANILLA)
    assert(hasSuperArmorAgainst(s, crys3, ["green"]) === true, "Lv3 の白のスピリットは【超装甲：緑】を得る")
    assert(hasSuperArmorAgainst(s, crys2, ["green"]) === false, "Lv2 の白のスピリットには付かない")
    assert(hasSuperArmorAgainst(s, rok, ["green"]) === false, "相手のスピリットには付かない")
    assert(hasSuperArmorAgainst(s, crys3, ["red"]) === false, "緑以外の色では効かない")
    // 067-2：Lv2 のネクサスで、相手のアタックステップの間【超装甲】持ちがBP+3000
    s.players.p1.field.nexuses[0]!.cores = 1 // Lv2
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(effectiveBp(s, "p1", crys3) === 7000 + 3000, "相手のアタックステップ中はBP+3000（Lv3BP7000+3000）")
    assert(effectiveBp(s, "p1", crys2) === 6000, "【超装甲】を持たないLv2は+0")
    s.turnPlayer = "p1"
    assert(effectiveBp(s, "p1", crys3) === 7000, "自分のアタックステップでは+0")
}

console.log("=== 033-2 ヴェルザンディ Lv2：相手のUトリガーで置かれた武装カードのコストを+1（ヒットしない） ===")
{
    const s = game("verz-utrigger-plus1")
    const verz = put(s, "p1", VERZ, 2) // Lv2
    const blocker = putUlt(s, "p1", "SD20-010", 2) // アルティメット・スルト Lv2BP14000（バトルには勝つ）
    const bystander = put(s, "p1", VANILLA)
    const drag = putUlt(s, "p2", DRAG, 3) // Lv4・コスト4・Uトリガー
    s.players.p1.deck = [GATL, ...Array.from({ length: 39 }, () => VANILLA)]
    s.turnPlayer = "p2"
    toAttackPhase(s)
    assert(act(s, "p2", { type: "attack", instanceId: drag.instanceId }) === null, "ドラグサウルスはアタックできる")
    assert(s.players.p1.trashCards.includes(GATL), "ガトリングスタンド（武装・コスト3）は置かれた")
    assert(onField(s, "p1", bystander) && onField(s, "p1", verz), "コスト3+1=4でヒットせず、ヒット効果の破壊は出ない")
    assert(declareBlock(s, "p1", blocker.instanceId) === null, "スルトでブロック")
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    assert(onField(s, "p1", blocker), "BP14000でバトルに勝ちスルトは残る")
}

console.log("=== 033-2 Lv1では効かず、コスト3のままヒットする ===")
{
    const s = game("verz-lv1-hit")
    const verz = put(s, "p1", VERZ, 1) // Lv1
    const blocker = putUlt(s, "p1", "SD20-010", 2)
    const bystander = put(s, "p1", VANILLA)
    const drag = putUlt(s, "p2", DRAG, 3)
    s.players.p1.deck = [GATL, ...Array.from({ length: 39 }, () => VANILLA)]
    s.turnPlayer = "p2"
    toAttackPhase(s)
    assert(act(s, "p2", { type: "attack", instanceId: drag.instanceId }) === null, "アタック宣言")
    assert(!onField(s, "p1", bystander), "コスト3<4でヒットし、ヒット効果の破壊が出る")
    assert(onField(s, "p1", verz), "ヴェルザンディ自身は【超装甲：赤/紫】で赤のアルティメットの効果を受けない")
}

console.log("=== 033-3 ヴェルザンディ Lv3：相手のリフレッシュステップに自分もリフレッシュステップを行う ===")
{
    const s = game("verz-also-refresh")
    put(s, "p1", VERZ, 3) // Lv3
    const rok = put(s, "p1", VANILLA, 1, true) // 疲労状態
    s.turnPlayer = "p2"
    engineRunTurnStart(s)
    assert(rok.isRested === false, "相手のリフレッシュステップで自分の疲労したスピリットが回復する")
}

console.log("=== 033-3 Lv2では行わない ===")
{
    const s = game("verz-lv2-no-refresh")
    put(s, "p1", VERZ, 2) // Lv2
    const rok = put(s, "p1", VANILLA, 1, true)
    s.turnPlayer = "p2"
    engineRunTurnStart(s)
    assert(rok.isRested === true, "Lv2では相手のリフレッシュステップに回復しない")
}

console.log("=== X01-2 エンタープライズ：青シンボル2つでLv3扱い・ブロック時効果がアタック時にも発揮（X01-4 が乗る） ===")
{
    const s = game("enter-chain")
    const enter = put(s, "p1", ENTER, 1) // コア1（素はLv1）
    put(s, "p1", ORYX, 1)
    put(s, "p1", ORYX, 1)
    assert(currentLevel(enter).level === 3, "青シンボル2つでLv3として扱う")
    const blocker = put(s, "p2", VANILLA)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: enter.instanceId }) === null, "エンタープライズはアタックできる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ロクケラトプスでブロック")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p2", blocker), "BP比較でブロッカーは破壊される")
    assert(enter.isRested === false, "『ブロック時』のX01-4がアタック時にも発揮され、回復する")
    assert(s.players.p2.life === 3, "相手のライフのコア2個がリザーブへ（5→3）")
    assert(s.players.p2.reserve >= 12, "ライフのコアはリザーブに置かれる")
}

console.log("=== X01-2 青シンボルが1つでは発揮しない ===")
{
    const s = game("enter-no-chain")
    const enter = put(s, "p1", ENTER, 1)
    put(s, "p1", ORYX, 1) // 青シンボル1つだけ
    assert(currentLevel(enter).level === 1, "青シンボル1つではLv3扱いにならない")
    const blocker = put(s, "p2", VANILLA)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: enter.instanceId }) === null, "アタック宣言")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p2", blocker), "ブロッカーはバトルで破壊される")
    assert(enter.isRested === true, "X01-4 は『ブロック時』のままなのでアタックでは発揮しない")
    assert(s.players.p2.life === 5, "ライフは減らない")
}

console.log("=== 030-1 グレイガルム：白のアルティメットがBPを比べ破壊されたとき手札に戻し回復する ===")
{
    const s = game("garm-return")
    const garm = put(s, "p1", GARM, 1, true) // 疲労状態
    const bell = putUlt(s, "p1", BELL, 1) // 白・Lv1BP7000
    const giga = put(s, "p2", GIGA, 3) // Lv2BP10000
    s.turnPlayer = "p2"
    toAttackPhase(s)
    assert(act(s, "p2", { type: "attack", instanceId: giga.instanceId }) === null, "ギガはアタックできる")
    assert(declareBlock(s, "p1", bell.instanceId) === null, "白のアルティメットでブロック")
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    assert(!onField(s, "p1", bell), "キャノン・ベルはBP比較で破壊された")
    assert(s.players.p1.hand.includes(BELL), "破壊されたアルティメットは手札に戻る")
    assert(garm.isRested === false, "グレイガルムは回復する")
}

console.log("=== 030-1 青のアルティメットには発揮しない ===")
{
    const s = game("garm-blue-ult")
    const garm = put(s, "p1", GARM, 1, true)
    const rock = putUlt(s, "p1", ROCK, 1) // 青・Lv3BP6000
    const giga = put(s, "p2", GIGA, 3)
    s.turnPlayer = "p2"
    toAttackPhase(s)
    assert(act(s, "p2", { type: "attack", instanceId: giga.instanceId }) === null, "アタック宣言")
    assert(declareBlock(s, "p1", rock.instanceId) === null, "青のアルティメットでブロック")
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    assert(!onField(s, "p1", rock), "ロックゴレムは破壊される")
    assert(!s.players.p1.hand.includes(ROCK) && s.players.p1.trashCards.includes(ROCK), "手札に戻らずトラッシュへ")
    assert(garm.isRested === true, "グレイガルムは回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1183）")
