// smoke パート2119（BS49 u01 全13枚の既存部品実装テスト）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    playerHas,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const C003 = "BS49-003" // ディモルフォノスケ（赤・コスト3・地竜）
const C006 = "BS49-006" // 地爪竜エルリコショウ（赤・コスト4・地竜）
const C010 = "BS49-010" // 兜竜パキケロウ（赤・コスト5・地竜）
const C011 = "BS49-011" // 刃角竜スティラクロウド（赤・コスト5・天渡/地竜）
const C012 = "BS49-012" // 鎧要塞バロザウルノヌシ（赤・コスト6・地竜）
const RV001 = "BS49-RV001" // 古竜魔人バ・ゴゥ（赤・コスト3・竜人/古竜）
const C021 = "BS49-021" // 蛇術師ヘム・ネセル（紫・コスト5・妖蛇）
const C039 = "BS49-039" // クリシュナーガ・サトラェ（白・コスト3・甲竜）
const C043 = "BS49-043" // クリシュナーガ・パチャース（白・コスト4・甲竜）
const C065 = "BS49-065" // 海爪竜ツバサノジョウ（青・コスト4・海首）
const C069 = "BS49-069" // 護国龍オオナムチハイドラ（青・コスト6・天渡/海首）
const C070 = "BS49-070" // 海将軍イサリビノツカサ（青・コスト6・天渡/海首）
const C051 = "BS49-051" // クリシュナーガ・バーヴァン（白・コスト9・天渡/甲竜）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_SP = "BS01-053" // リーヴォルフ（緑・コスト2）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const BOUNCE_M = "BS01-146" // 白バウンスマジック
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・BP6000）
const RED_BLUE = "BS36-007" // 五賢龍帝ハドリアヌス（赤/青・コスト7・古竜）
const LIFE_BURST = "CB07-042" // ライフ減少後バースト

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C003).name === "ディモルフォノスケ", "BS49-003")
    assert(getCard(C006).name === "地爪竜エルリコショウ", "BS49-006")
    assert(getCard(C010).name === "兜竜パキケロウ", "BS49-010")
    assert(getCard(C011).name === "刃角竜スティラクロウド", "BS49-011")
    assert(getCard(C012).name === "鎧要塞バロザウルノヌシ", "BS49-012")
    assert(getCard(RV001).name === "古竜魔人バ・ゴゥ", "BS49-RV001")
    assert(getCard(C021).name === "蛇術師ヘム・ネセル", "BS49-021")
    assert(getCard(C039).name === "クリシュナーガ・サトラェ", "BS49-039")
    assert(getCard(C043).name === "クリシュナーガ・パチャース", "BS49-043")
    assert(getCard(C065).name === "海爪竜ツバサノジョウ", "BS49-065")
    assert(getCard(C069).name === "護国龍オオナムチハイドラ", "BS49-069")
    assert(getCard(C070).name === "海将軍イサリビノツカサ", "BS49-070")
    assert(getCard(C051).name === "クリシュナーガ・バーヴァン", "BS49-051")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(GREEN_SP).colors.includes("green"), "GREEN_SPは緑")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(BOUNCE_M).type === "magic", "BOUNCE_Mはマジック")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).cost === 4, "ULTはアルティメット")
    assert(getCard(RED_BLUE).colors.includes("red") && getCard(RED_BLUE).colors.includes("blue"), "RED_BLUEは赤青多色")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

console.log("=== 1. BS49-003 ディモルフォノスケ ===")
{
    // e1 動く：青シンボルありで召喚 → 相手ネクサス1つ破壊＋自身コア+1
    const s = game("bs49-003-e1-ok")
    putSpirit(s, "p1", C065, 1) // 青シンボル
    putNexus(s, "p2", NEXUS)
    s.players.p1.hand = [C003]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.nexuses.length === 0, "003-e1: 相手ネクサスを破壊する")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === C003)!
    assert(summoned.cores === 2, `003-e1: 青シンボルありでボイドから自身にコア+1（期待2 実際${summoned.cores}）`)
}
{
    // e1 動かない（連鎖不成立）：青シンボルなし → ネクサス破壊のみ、コア増えない
    const s = game("bs49-003-e1-no-blue")
    putNexus(s, "p2", NEXUS)
    s.players.p1.hand = [C003]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.nexuses.length === 0, "003-e1: 青なしでも相手ネクサスは破壊")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === C003)!
    assert(summoned.cores === 1, "003-e1: 青シンボルなしでコア増加しない")
}
{
    // e2 動く：Lv2アタック時に相手手元2枚破棄で回復
    const s = game("bs49-003-e2-ok")
    const sp = putSpirit(s, "p1", C003, 3) // Lv2
    s.players.p2.tegamoto = [VANILLA, GREEN_SP, C039]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p2.tegamoto.length === 1, `003-e2: 相手手元2枚破棄（残1 実際${s.players.p2.tegamoto.length}）`)
    assert(!sp.isRested, "003-e2: 回復する")
}
{
    // e2 動かない：相手手元1枚以下／Lv1
    const s1 = game("bs49-003-e2-short")
    const sp1 = putSpirit(s1, "p1", C003, 3)
    s1.players.p2.tegamoto = [VANILLA]
    act(s1, "p1", { type: "nextPhase" })
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(s1.players.p2.tegamoto.length === 1 && sp1.isRested, "003-e2: 手元1枚では破棄も回復もしない")

    const s2 = game("bs49-003-e2-lv1")
    const sp2 = putSpirit(s2, "p1", C003, 1) // Lv1
    s2.players.p2.tegamoto = [VANILLA, GREEN_SP]
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.players.p2.tegamoto.length === 2 && sp2.isRested, "003-e2: Lv1では発揮しない")
}

console.log("=== 2. BS49-006 地爪竜エルリコショウ ===")
{
    // e1 動く：青シンボルありアタック → 1ドロー＋バトル中相手バースト効果発揮不可
    const s = game("bs49-006-e1-ok")
    const sp = putSpirit(s, "p1", C006, 2) // Lv2
    putSpirit(s, "p1", C065, 1) // 青シンボル
    placeBurst(s, "p2", LIFE_BURST)
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "006-e1: アタック時1ドロー")
    assert(playerHas(s, "p2", "noBurstEffectForPid"), "006-e1: 青シンボルありで相手にバースト効果発揮不可")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.every((x) => x.cardId !== LIFE_BURST), "006-e1: 相手バーストは効果発揮せず召喚されない")
}
{
    // e1 動かない（青なし）：ドローのみ、バースト発揮不可なし
    const s = game("bs49-006-e1-no-blue")
    const sp = putSpirit(s, "p1", C006, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(!playerHas(s, "p2", "noBurstEffectForPid"), "006-e1: 青シンボルなしでバースト発揮不可なし")
}
{
    // e2 動く／動かない：Lv2-3自分アタックステップで地竜/海首BP+3000
    const s = game("bs49-006-e2")
    const sp = putSpirit(s, "p1", C006, 2) // Lv2 BP5000（地竜）
    const sea = putSpirit(s, "p1", C065, 1) // Lv1 BP4000（海首）
    const other = putSpirit(s, "p1", GREEN_SP, 1) // BP2000（剣獣・他系統）
    assert(effectiveBp(s, "p1", sp) === 5000, "006-e2: メインステップではBP+なし")
    act(s, "p1", { type: "nextPhase" }) // 自分アタックステップ
    assert(effectiveBp(s, "p1", sp) === 8000, "006-e2: 自分アタックステップで地竜BP+3000")
    assert(effectiveBp(s, "p1", sea) === 7000, "006-e2: 自分アタックステップで海首BP+3000")
    assert(effectiveBp(s, "p1", other) === 2000, "006-e2: 他系統はBP+なし")
    sp.cores = 1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", sea) === 4000, "006-e2: Lv1ではBP+なし")
}

console.log("=== 3. BS49-010 兜竜パキケロウ ===")
{
    // e1 動く／動かない：疲労中は相手スピリット/アルティメット/ネクサス効果を受けない、回復中やマジックは受ける
    const s = game("bs49-010-e1")
    const sp = putSpirit(s, "p1", C010, 2)
    sp.isRested = true
    refreshLevelAsOverrides(s)
    // 相手スピリット（BS49-021）のアタック時コア除去を受けない
    s.turnPlayer = "p2"
    const opp21 = putSpirit(s, "p2", C021, 1)
    act(s, "p2", { type: "nextPhase" })
    act(s, "p2", { type: "attack", instanceId: opp21.instanceId })
    assert(sp.cores === 2, "010-e1: 疲労中は相手スピリットの効果を受けない")

    // 相手マジック（BS01-146 バウンス）は疲労中でも受ける
    s.players.p2.hand = [BOUNCE_M]
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.includes(C010), "010-e1: 相手マジックは疲労中でも受ける")

    // 回復中なら相手スピリットの効果を受ける
    const s2 = game("bs49-010-e1-active")
    const sp2 = putSpirit(s2, "p1", C010, 2)
    s2.turnPlayer = "p2"
    const opp21b = putSpirit(s2, "p2", C021, 1)
    act(s2, "p2", { type: "nextPhase" })
    act(s2, "p2", { type: "attack", instanceId: opp21b.instanceId })
    assert(sp2.cores === 1, "010-e1: 回復中は相手スピリットの効果を受ける")
}
{
    // e2 動く：赤青多色オープンでBP+10000＆コア+2＆手札へ（Q7766）
    const s = game("bs49-010-e2-both")
    const sp = putSpirit(s, "p1", C010, 3) // Lv2 BP7000
    s.players.p1.deck[0] = RED_BLUE
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.cores === 5, `010-e2: 青でコア+2（期待5 実際${sp.cores}）`)
    // コア5でLv3(BP9000) + BP10000 = 19000
    assert(effectiveBp(s, "p1", sp) === 19000, `010-e2: 赤でBP+10000（期待19000 実際${effectiveBp(s, "p1", sp)}）`)
    assert(s.players.p1.hand.includes(RED_BLUE), "010-e2: オープンしたカードは手札に加える")
}
{
    // e2 動かない：Lv1／対話でオープン辞退
    const s1 = game("bs49-010-e2-lv1")
    const sp1 = putSpirit(s1, "p1", C010, 1) // Lv1
    s1.players.p1.deck[0] = RED_BLUE
    act(s1, "p1", { type: "nextPhase" })
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(sp1.cores === 1 && !s1.players.p1.hand.includes(RED_BLUE), "010-e2: Lv1では発揮しない")

    const s2 = game("bs49-010-e2-decline", true)
    const sp2 = putSpirit(s2, "p1", C010, 3)
    s2.players.p1.deck[0] = RED_BLUE
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.pendingChoice !== null, "010-e2: 任意効果の発動確認が出る")
    act(s2, "p1", { type: "resolveChoice" })
    assert(sp2.cores === 3 && !s2.players.p1.hand.includes(RED_BLUE), "010-e2: 辞退すればオープンしない")
}

console.log("=== 4. BS49-011 刃角竜スティラクロウド ===")
{
    // e1 + e2 動く：Lv2、青シンボル＆相手アルティメットあり → ネクサス破壊＋回復＋ターン中BP+10000＋1ドロー
    const s = game("bs49-011-ok")
    const sp = putSpirit(s, "p1", C011, 3) // Lv2 BP8000
    putSpirit(s, "p1", C065, 1) // 青シンボル
    putNexus(s, "p2", NEXUS)
    putSpirit(s, "p2", ULT, 1) // 相手アルティメット
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p2.field.nexuses.length === 0, "011-e1: 相手ネクサス破壊")
    assert(!sp.isRested, "011-e1: 連鎖＆相手アルティメットありで回復")
    assert(effectiveBp(s, "p1", sp) === 18000, `011-e1: ターン中BP+10000（期待18000 実際${effectiveBp(s, "p1", sp)}）`)
    assert(s.players.p1.hand.length === handBefore + 1, "011-e2: Lv2アタック時1ドロー")
}
{
    // e1 + e2 動かない：相手アルティメットなし＆Lv1／青シンボルなし
    const s1 = game("bs49-011-no-ult")
    const sp1 = putSpirit(s1, "p1", C011, 1) // Lv1
    putSpirit(s1, "p1", C065, 1) // 青シンボル
    putNexus(s1, "p2", NEXUS)
    const handBefore = s1.players.p1.hand.length
    act(s1, "p1", { type: "nextPhase" })
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(s1.players.p2.field.nexuses.length === 0, "011-e1: 相手アルティメットなしでもネクサス破壊")
    assert(sp1.isRested && effectiveBp(s1, "p1", sp1) === 5000, "011-e1: 相手アルティメットなしで回復・BP+なし")
    assert(s1.players.p1.hand.length === handBefore, "011-e2: Lv1ではドローなし")

    const s2 = game("bs49-011-no-blue")
    const sp2 = putSpirit(s2, "p1", C011, 1)
    putSpirit(s2, "p2", ULT, 1)
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(sp2.isRested && effectiveBp(s2, "p1", sp2) === 5000, "011-e1: 青シンボルなしで回復・BP+なし")
}

console.log("=== 5. BS49-012 鎧要塞バロザウルノヌシ ===")
{
    // e1 + e2 動く：青コスト4へ煌臨 → BP10000以下の相手スピリット/アルティメット2体破壊＋自身コア+2
    const s = game("bs49-012-kourin-blue")
    const host = putSpirit(s, "p1", C065, 2) // 青・コスト4
    const lowHost = putSpirit(s, "p1", C003, 1) // コスト3（煌臨不可）
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C012]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "012-e1: メインステップでは煌臨不可")
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    putSpirit(s, "p2", ULT, 1) // BP6000
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // フラッシュで防御側パス → 攻撃側が煌臨
    act(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowHost.instanceId }) !== null, "012-e1: コスト3には煌臨不可")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const kourinInst = s.players.p1.field.spirits.find((x) => x.cardId === C012)!
    assert(kourinInst !== undefined, "012-e1: コスト4以上の青スピリットへ煌臨成功")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "012-e2: BP10000以下の相手スピリット＆アルティメット2体破壊")
    assert(kourinInst.cores === 4, `012-e2: 青スピリットへの煌臨でコア+2（期待4 実際${kourinInst.cores}）`)
}
{
    // e2 動かない（赤スピリットへ煌臨）：コア増えない
    const s = game("bs49-012-kourin-red")
    const host = putSpirit(s, "p1", C006, 2) // 赤・コスト4
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C012]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const kourinInst = s.players.p1.field.spirits.find((x) => x.cardId === C012)!
    assert(kourinInst.cores === 2, "012-e2: 赤スピリットへの煌臨ではコア増えない")
}
{
    // e3 動く／動かない：Lv2-3地竜/海首バウンス耐性
    const s = game("bs49-012-e3")
    const sp = putSpirit(s, "p1", C012, 3) // Lv2
    const sea = putSpirit(s, "p1", C065, 1) // 海首
    s.turnPlayer = "p2"
    s.players.p2.hand = [BOUNCE_M]
    act(s, "p2", { type: "nextPhase" })
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sea.instanceId), "012-e3: Lv2で海首は相手バウンスを受けない")
    // Lv1なら戻る
    sp.cores = 1
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [BOUNCE_M]
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.length === 1, "012-e3: Lv1では相手バウンスを防ぐ効果なし")
}

console.log("=== 6. BS49-RV001 古竜魔人バ・ゴゥ ===")
{
    // e1 + e2 動く：古竜アタック時にBP+5000＆手札4枚以下で1ドロー
    const s = game("bs49-rv001-ok")
    const sp = putSpirit(s, "p1", RV001, 1) // Lv1 BP3000（古竜）
    const other = putSpirit(s, "p1", RED_BLUE, 1) // Lv1 BP7000（古竜・非アタック）
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(effectiveBp(s, "p1", sp) === 8000, "RV001-e1: アタック中の古竜BP+5000")
    assert(effectiveBp(s, "p1", other) === getCard(RED_BLUE).levels[0]!.bp, "RV001-e1: アタックしていない古竜はBP+なし")
    assert(s.players.p1.hand.length === 5, `RV001-e2: 手札4枚以下で1ドロー（期待5 実際${s.players.p1.hand.length}）`)
}
{
    // RV001-e2 動かない：手札5枚以上／古竜以外
    const s = game("bs49-rv001-no")
    putSpirit(s, "p1", RV001, 1)
    const nonKoryu = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: nonKoryu.instanceId })
    assert(s.players.p1.hand.length === 2, "RV001-e2: 古竜以外のアタックではドローしない")
}

console.log("=== 7. BS49-021 蛇術師ヘム・ネセル ===")
{
    // e1 + e3 動く（アタック時Lv2）：コア1個＋相手手元の緑/白2枚破棄→さらにコア2個トラッシュ、赤は残る
    const s = game("bs49-021-attack")
    const sp = putSpirit(s, "p1", C021, 3) // Lv2
    const oppUlt = putSpirit(s, "p2", ULT, 4)
    s.players.p2.tegamoto = [GREEN_SP, C039, VANILLA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p2.tegamoto.length === 1 && s.players.p2.tegamoto[0] === VANILLA, "021-e3: 緑/白のみ破棄し赤は残る")
    assert(oppUlt.cores === 1, `021-e1+e3: コア1+2=3個をトラッシュへ（期待残1 実際${oppUlt.cores}）`)
    assert(s.players.p2.trashCores === 3, "021-e1+e3: トラッシュに3個")
}
{
    // e2 + e4 動く（ブロック時Lv2）＆ Lv1動かない
    const s = game("bs49-021-block")
    const sp = putSpirit(s, "p1", C021, 3) // Lv2
    s.players.p2.tegamoto = [GREEN_SP, C039]
    s.turnPlayer = "p2"
    const oppAtk = putSpirit(s, "p2", VANILLA, 5)
    act(s, "p2", { type: "nextPhase" })
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    closeFlash(s)
    declareBlock(s, "p1", sp.instanceId)
    assert(s.players.p2.tegamoto.length === 0, "021-e4: ブロック時に相手手元の緑/白破棄")
    assert(oppAtk.cores === 2 && s.players.p2.trashCores === 3, `021-e2+e4: ブロック時にコア3個トラッシュ（残${oppAtk.cores}）`)
}

console.log("=== 8. BS49-039 クリシュナーガ・サトラェ ===")
{
    // e1 動く：相手手札4+手元2=6枚 → 召喚時コア+2
    const s = game("bs49-039-ok")
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA, VANILLA]
    s.players.p1.hand = [C039]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C039)!
    assert(sp.cores === 3, `039-e1: 6枚÷3でコア+2（期待3 実際${sp.cores}）`)
    // e2 動く：Lv2(コア3)で重装甲：赤/青
    assert(boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] }) !== null, "039-e2: Lv2で赤重装甲あり")
    assert(boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["blue"] }) !== null, "039-e2: Lv2で青重装甲あり")
    assert(boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["red"] }) === null, "039-e2: アルティメットには効かない")
    // Lv1では重装甲なし
    sp.cores = 1
    refreshLevelAsOverrides(s)
    assert(boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === null, "039-e2: Lv1では重装甲なし")
}
{
    // e1 動かない：合計2枚以下でコア0個
    const s = game("bs49-039-zero")
    s.players.p2.hand = [VANILLA]
    s.players.p2.tegamoto = [VANILLA]
    s.players.p1.hand = [C039]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C039)!
    assert(sp.cores === 1, "039-e1: 合計2枚以下ならコア増加なし")
}

console.log("=== 9. BS49-043 クリシュナーガ・パチャース ===")
{
    // e1 動く：召喚時に相手バースト破棄＆相手ネクサスをデッキ下へ
    const s = game("bs49-043-ok")
    placeBurst(s, "p2", LIFE_BURST)
    putNexus(s, "p2", NEXUS)
    const deckLen = s.players.p2.deck.length
    s.players.p1.hand = [C043]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.burst === null, "043-e1: 相手バースト破棄")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.deck.length === deckLen + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === NEXUS, "043-e1: 相手ネクサスをデッキ下へ")
    // e2 動く／動かない：Lv2で重装甲：紫/白
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C043)!
    sp.cores = 2
    refreshLevelAsOverrides(s)
    assert(
        boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"] }) !== null &&
            boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["white"] }) !== null,
        "043-e2: Lv2で紫/白重装甲",
    )
    sp.cores = 1
    refreshLevelAsOverrides(s)
    assert(boardResistanceAgainst(s, "p1", sp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"] }) === null, "043-e2: Lv1では重装甲なし")
}

console.log("=== 10. BS49-065 海爪竜ツバサノジョウ ===")
{
    // e1 動く：赤シンボルありアタック → ボイドから自分スピリットにコア+1＆相手ブレイヴ破壊
    const s = game("bs49-065-e1-ok")
    const sp = putSpirit(s, "p1", C065, 1)
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボル
    putSpirit(s, "p2", BRAVE, 1) // スピリット状態の相手ブレイヴ
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    const totalCores = s.players.p1.field.spirits.reduce((a, x) => a + x.cores, 0)
    assert(totalCores === 3, "065-e1: ボイドから自分スピリットにコア+1")
    assert(s.players.p2.field.spirits.length === 0, "065-e1: 赤シンボルありで相手ブレイヴ1つ破壊")
}
{
    // e1 動かない（赤なし）＋ e2 動く／動かない（相手アタックステップに地竜/海首BP+3000）
    const s = game("bs49-065-e1-no-red-e2")
    const sp = putSpirit(s, "p1", C065, 2) // Lv2 BP5000（海首）
    putSpirit(s, "p2", BRAVE, 1)
    act(s, "p1", { type: "nextPhase" }) // 自分アタックステップ
    assert(effectiveBp(s, "p1", sp) === 5000, "065-e2: 自分アタックステップではBP+なし")
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "065-e1: 赤シンボルなしでブレイヴ破壊なし")

    // 相手アタックステップでBP+3000
    const s2 = game("bs49-065-e2-opp")
    const sp2 = putSpirit(s2, "p1", C065, 2) // Lv2 BP5000
    s2.turnPlayer = "p2"
    act(s2, "p2", { type: "nextPhase" })
    assert(effectiveBp(s2, "p1", sp2) === 8000, "065-e2: 相手アタックステップで海首BP+3000")
    sp2.cores = 1
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", sp2) === 5000 || effectiveBp(s2, "p1", sp2) === 4000, "065-e2: Lv1ではBP+なし")
}

console.log("=== 11. BS49-069 護国龍オオナムチハイドラ ===")
{
    // e1 動く／動かない：トラッシュに地竜/海首スピリットがあればセット中相手効果を受けない
    const s1 = game("bs49-069-e1-ok")
    placeBurst(s1, "p2", C069)
    s1.players.p2.trashCards = [C003] // 地竜スピリット
    s1.players.p1.hand = [C043]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.burst === C069, "069-e1: トラッシュに地竜スピリットがあればセット中破棄されない")

    const s2 = game("bs49-069-e1-no")
    placeBurst(s2, "p2", C069)
    s2.players.p2.trashCards = []
    s2.players.p1.hand = [C043]
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p2.burst === null, "069-e1: トラッシュに対象がなければ破棄される")
}
{
    // e2 動く（対話で最高コスト選択＋無償召喚）＋ e3 動く／動かない（Lv2で地竜/海首BP+10000）
    const s = game("bs49-069-e2-e3", true)
    placeBurst(s, "p2", C069)
    putSpirit(s, "p2", VANILLA, 1) // 相手効果で消滅するp2スピリット
    // p1にコスト5（C021）とコスト1（VANILLA）を並べる
    const p1High = putSpirit(s, "p1", C021, 1)
    putSpirit(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: p1High.instanceId })
    // p2のVANILLAがコア除去で消滅 → BS49-069バースト発動確認
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "069-e2: 消滅後にバースト発動確認が出る")
    act(s, "p2", { type: "resolveChoice", option: "発動する" })
    // chooseActionMode：最高コスト（C021）を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "069-e2: 最高コスト/最低コストのモード選択が出る")
    act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    answerCoreLevel(s, "p2")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === p1High.instanceId), "069-e2: 最高コストの相手スピリットを破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "069-e2: 最低コスト側は残る")
    const summoned = s.players.p2.field.spirits.find((x) => x.cardId === C069)!
    assert(summoned !== undefined, "069-e2: 自身を無償召喚")
    // e3: Lv1ではBP6000、Lv2(コア4)で自身(海首)がBP12000+10000=22000
    assert(effectiveBp(s, "p2", summoned) === 6000, "069-e3: Lv1ではBP+なし")
    summoned.cores = 4
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", summoned) === 22000, "069-e3: Lv2で海首BP+10000")
}

console.log("=== 12. BS49-070 海将軍イサリビノツカサ ===")
{
    // e1 + e2 動く：赤スピリットへ煌臨 → コスト8以下2体破壊＋相手ネクサス2つ破壊＋相手バースト発動不可
    const s = game("bs49-070-red")
    const host = putSpirit(s, "p1", C006, 4) // 赤・コスト4（煌臨後Lv3になる）
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C070]
    putSpirit(s, "p2", GREEN_SP, 1) // 非地竜（C069のバースト耐性を発動させない）
    putSpirit(s, "p2", ULT, 1)
    putNexus(s, "p2", NEXUS)
    putNexus(s, "p2", NEXUS)
    placeBurst(s, "p2", C069) // 破壊後バースト（発動できないはず）
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `070-e1: 煌臨成功（err=${kErr}）`)
    const kInst = s.players.p1.field.spirits.find((x) => x.cardId === C070)!
    assert(kInst !== undefined, "070-e1: 煌臨後の個体が存在する")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "070-e2: コスト8以下2体破壊")
    assert(s.players.p2.field.nexuses.length === 0, "070-e2: 赤スピリットへ煌臨で相手ネクサス2つ破壊")
    assert(s.players.p2.burst === C069, "070-e2: 相手バーストは発動できずセットされたまま")
    // e3 動く／動かない：Lv3で地竜/海首に青シンボル+1
    assert(instanceSymbolCount(kInst) === 2, `070-e3: Lv3で海首に青シンボル+1（期待2 実際${instanceSymbolCount(kInst)}）`)
    kInst.cores = 2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(kInst) === 1, "070-e3: Lv2ではシンボル追加なし")
}
{
    // e2 青スピリットへ煌臨：ネクサス破壊なしだがバースト発動不可は効く（Q7838）
    const s = game("bs49-070-blue")
    const host = putSpirit(s, "p1", C065, 2) // 青・コスト4
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C070]
    putSpirit(s, "p2", GREEN_SP, 1) // 非地竜
    putNexus(s, "p2", NEXUS)
    placeBurst(s, "p2", C069)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "070-e2: スピリット破壊")
    assert(s.players.p2.field.nexuses.length === 1, "070-e2: 青スピリットへ煌臨ではネクサス破壊なし")
    assert(s.players.p2.burst === C069, "070-e2: 青煌臨でも相手バーストは発動できない（Q7838）")
}

console.log("=== 13. BS49-051 クリシュナーガ・バーヴァン ===")
{
    // e1 + e2 動く：自分メインステップに相手2体手札戻しで3コスト（軽減不可）召喚 → 召喚時コア+1
    const s = game("bs49-051-e1-e2", true)
    putSpirit(s, "p1", C039, 1) // 白シンボル（軽減不可の確認用）
    s.players.p1.reserve = 4 // 3コスト支払い＋1コア置き
    s.players.p1.hand = [C051]
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", ULT, 1)
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-051-e1" })
    // 2体戻し・召喚・レベル選択の対話を順に解決
    while (s.pendingChoice) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        }
    }
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0 && s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes(ULT), "051-e1: 相手2体を手札に戻す")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C051)!
    assert(sp !== undefined, "051-e1: 3コスト支払って召喚成功")
    assert(s.players.p1.reserve === 0, `051-e1: 白シンボルがあっても3コスト軽減不可＋1コア配置でリザーブ0（実際${s.players.p1.reserve}）`)
    assert(sp.cores === 2, `051-e2: 召喚時ボイドから自身にコア+1（期待2 実際${sp.cores}）`)
}
{
    // e1 動かない：相手1体以下／アタックステップでは使用不可
    const s = game("bs49-051-e1-no")
    s.players.p1.hand = [C051]
    putSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-051-e1" })
    assert(err !== null || s.players.p1.field.spirits.length === 0, "051-e1: 相手1体以下では召喚できない")

    const s2 = game("bs49-051-e1-atk")
    s2.players.p1.hand = [C051]
    putSpirit(s2, "p2", VANILLA, 1)
    putSpirit(s2, "p2", ULT, 1)
    act(s2, "p1", { type: "nextPhase" })
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-051-e1" }) !== null, "051-e1: アタックステップでは使用不可")
}
{
    // e3 動く／動かない：Lv2ブロック時ターン1回回復、2回目は回復しない
    const s = game("bs49-051-e3")
    const sp = putSpirit(s, "p1", C051, 3) // Lv2 BP10000
    s.turnPlayer = "p2"
    const a1 = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const a2 = putSpirit(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "nextPhase" })
    act(s, "p2", { type: "attack", instanceId: a1.instanceId })
    closeFlash(s)
    declareBlock(s, "p1", sp.instanceId)
    closeFlash(s)
    assert(!sp.isRested, "051-e3: 1回目のブロックで回復する")

    // 同一ターン2回目のブロック
    act(s, "p2", { type: "attack", instanceId: a2.instanceId })
    closeFlash(s)
    declareBlock(s, "p1", sp.instanceId)
    closeFlash(s)
    assert(sp.isRested, "051-e3: 同一ターン2回目のブロックでは回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2119）")
