// smoke パート1187（BS25 単位U11：026 フルングニル・027 ヘッツァー・038 アーシア・078 ホワイトクラック。
// 新部品 F10（step の uniqueByName・coreStepBonus の条件と uniqueByName）・F12（耐性の状態条件）・
// F18（opponentBurstSet 条件と allOf）の動く盤面と動かない盤面。docs/design/BS25_PLAN_white.md・BS25_PLAN_yellow.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireStepTriggers,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { coreStepBonusFor } from "../../server/src/logic/EffectModules"
import { hasDestroyImmunity } from "../../shared/rules/constraints"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { reductionGrantSymbols } from "../../shared/cost"
import type { GameState, PlayerId } from "./helpers"

const FRUN = "BS25-026" // 機兵フルングニル（白・コスト1・武装）
const HETZER = "BS25-027" // タンク・モービル・ヘッツァー（白・コスト3・武装）
const ASIA = "BS25-038" // 調査員アーシア（黄・コスト3・詩姫/調査員）
const CRACK = "BS25-078" // ホワイトクラック（白・コスト4・マジック）
const ULT = "BS24-068" // アルティメット・エムブラ（アルティメット・武装）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FRUN).name === "機兵フルングニル" && getCard(FRUN).family.includes("武装"), "FRUNは武装")
    assert(getCard(HETZER).name === "タンク・モービル・ヘッツァー" && getCard(HETZER).family.includes("武装"), "HETZERは武装")
    assert(getCard(ASIA).name === "調査員アーシア" && getCard(ASIA).family.includes("詩姫"), "ASIAは詩姫/調査員")
    assert(getCard(CRACK).name === "ホワイトクラック" && getCard(CRACK).type === "magic", "CRACKはマジック")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 026-2：疲労状態・バトル外のフルングニルは相手のスピリット/マジックの効果を受けない ===")
{
    const s = game("u11-026-ok")
    const frun = put(s, "p1", FRUN, 2) // Lv2
    frun.isRested = true
    const spiritAttempt = { op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType: "spirit" as const }
    const magicAttempt = { op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType: "magic" as const }
    assert(boardResistanceAgainst(s, "p1", frun, spiritAttempt)?.category === "fullImmune", "疲労状態なら相手スピリットの効果を受けない")
    assert(boardResistanceAgainst(s, "p1", frun, magicAttempt)?.category === "fullImmune", "疲労状態なら相手マジックの効果を受けない")
}

console.log("=== 2. 026-2：動かない盤面（回復状態・バトル中・ネクサス/アルティメットの効果） ===")
{
    const s = game("u11-026-ng")
    const frun = put(s, "p1", FRUN, 2)
    const attempt = (sourceType: "spirit" | "nexus" | "ultimate") =>
        ({ op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType })
    assert(boardResistanceAgainst(s, "p1", frun, attempt("spirit")) === null, "回復状態なら受ける")
    frun.isRested = true
    assert(boardResistanceAgainst(s, "p1", frun, attempt("nexus")) === null, "ネクサスの効果は受ける")
    assert(boardResistanceAgainst(s, "p1", frun, attempt("ultimate")) === null, "アルティメットの効果は受ける")
    const attacker = put(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: frun.instanceId, directed: false }
    assert(boardResistanceAgainst(s, "p1", frun, attempt("spirit")) === null, "疲労状態でもバトル中なら受ける")
    s.battle = null
}

console.log("=== 3. 027-1/027-2：相手バーストなし・アルティメットなしで武装全員+3000 ===")
{
    const s = game("u11-027-ok")
    const hetzer = put(s, "p1", HETZER, 1) // Lv1 BP3000
    const frun = put(s, "p1", FRUN, 1) // Lv1 BP1000
    assert(effectiveBp(s, "p1", hetzer) === 6000 && effectiveBp(s, "p1", frun) === 4000, "武装スピリット全員が+3000")
}

console.log("=== 4. 027-1/027-2：動かない盤面（相手バーストあり）と、かわりに+5000 ===")
{
    const s = game("u11-027-ng")
    const hetzer = put(s, "p1", HETZER, 1)
    placeBurst(s, "p2", VANILLA)
    assert(effectiveBp(s, "p1", hetzer) === 3000, "相手がバーストをセットしていれば+0（Q4784）")
    const s2 = game("u11-027-alt")
    const hetzer2 = put(s2, "p1", HETZER, 1)
    const ult = put(s2, "p1", ULT, 1) // Lv3
    assert(effectiveBp(s2, "p1", hetzer2) === 8000, "アルティメットがいるとかわりに+5000（+8000でない）")
    assert(effectiveBp(s2, "p1", ult) === getCard(ULT).levels[0]!.bp + 5000, "武装アルティメットにも+5000")
    placeBurst(s2, "p2", VANILLA)
    assert(effectiveBp(s2, "p1", hetzer2) === 3000 && effectiveBp(s2, "p1", ult) === getCard(ULT).levels[0]!.bp, "アルティメットがいても相手バーストありなら+0")
}

console.log("=== 5. 038-1：回復状態のアーシアは相手のスピリット/マジックの効果では破壊されない ===")
{
    const s = game("u11-038-imm-ok")
    const asia = put(s, "p1", ASIA, 1)
    assert(!asia.isRested, "置いた直後は回復状態")
    assert(hasDestroyImmunity(s, "p1", asia, "spirit", "p2") === true, "回復状態なら相手スピリットの破壊を受けない")
    assert(hasDestroyImmunity(s, "p1", asia, "magic", "p2") === true, "回復状態なら相手マジックの破壊を受けない")
    assert(hasDestroyImmunity(s, "p1", asia, "nexus", "p2") === false, "ネクサスの効果の破壊は防げない")
    assert(hasDestroyImmunity(s, "p1", asia, "ultimate", "p2") === false, "アルティメットの効果の破壊は防げない")
    asia.isRested = true
    assert(hasDestroyImmunity(s, "p1", asia, "spirit", "p2") === false, "疲労状態なら破壊される")
}

console.log("=== 6. 038-2：詩姫/調査員3体でドロー+1・重複しない ===")
{
    const s = game("u11-038-draw-ok")
    put(s, "p1", ASIA, 2) // Lv2
    put(s, "p1", ASIA, 2)
    put(s, "p1", ASIA, 2)
    const before = s.players.p1.hand.length
    fireStepTriggers(s, "draw", undefined, "enter", "after")
    assert(s.players.p1.hand.length === before + 1, "3体いればドロー+1（3枚でなく）")
}

console.log("=== 7. 038-2：動かない盤面（2体だけ・Lv1） ===")
{
    const s = game("u11-038-draw-ng")
    put(s, "p1", ASIA, 2)
    put(s, "p1", ASIA, 2)
    const before = s.players.p1.hand.length
    fireStepTriggers(s, "draw", undefined, "enter", "after")
    assert(s.players.p1.hand.length === before, "2体だけなら+1されない")
    const s2 = game("u11-038-draw-lv1")
    put(s2, "p1", ASIA, 1) // Lv1
    put(s2, "p1", ASIA, 1)
    put(s2, "p1", ASIA, 1)
    const before2 = s2.players.p1.hand.length
    fireStepTriggers(s2, "draw", undefined, "enter", "after")
    assert(s2.players.p1.hand.length === before2, "Lv1では発揮しない")
}

console.log("=== 8. 038-3：Lv3・3体でコアステップ+1・重複しない ===")
{
    const s = game("u11-038-core-ok")
    put(s, "p1", ASIA, 4) // Lv3
    put(s, "p1", ASIA, 4)
    put(s, "p1", ASIA, 4)
    assert(coreStepBonusFor(s, "p1") === 1, "Lv3・3体で+1（3体並べても+1）")
}

console.log("=== 9. 038-3：動かない盤面（Lv2・2体） ===")
{
    const s = game("u11-038-core-ng")
    put(s, "p1", ASIA, 2) // Lv2
    put(s, "p1", ASIA, 2)
    assert(coreStepBonusFor(s, "p1") === 0, "Lv2では発揮しない")
    const s2 = game("u11-038-core-2")
    put(s2, "p1", ASIA, 4)
    put(s2, "p1", ASIA, 4)
    assert(coreStepBonusFor(s2, "p1") === 0, "2体だけなら+1されない")
}

console.log("=== 10. 078-1：相手バーストなしの間、手札のこのカードに軽減[青][青] ===")
{
    const s = game("u11-078-ok")
    const extra = reductionGrantSymbols(s, "p1", getCard(CRACK), true).extra
    assert(extra.length === 2 && extra.every((c) => c === "blue"), "相手バーストなしで[青][青]")
}

console.log("=== 11. 078-1：動かない盤面（相手バーストあり） ===")
{
    const s = game("u11-078-ng")
    placeBurst(s, "p2", VANILLA)
    assert(reductionGrantSymbols(s, "p1", getCard(CRACK), true).extra.length === 0, "相手バーストありなら軽減されない")
}

console.log("すべてのチェックに合格しました 🎉（part1187）")
