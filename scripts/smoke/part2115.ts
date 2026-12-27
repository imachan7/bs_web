// smoke パート2115（BS50 u01：17枚 38エントリの網羅確認）
import {
    act,
    applyDeclaredBursts,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    fireFieldEventTriggers,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { activeConstraints } from "../../shared/rules"
import { heavyArmorColorsOf } from "../../shared/rules/armor"
import { effectiveCost } from "../../shared/cost"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { cardSelfImmuneInZone } from "../../shared/rules/cardSelfImmunity"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000/4000）
const VANILLA_P = "BS01-031" // デス・ハーデス（紫・コスト3）
const VANILLA_G = "BS01-051" // フライングミラージュ（緑・コスト1）
const YELLOW_SP = "BS47-053" // ウェネト（黄・コスト2）
const BLUE_SP = "CB08-060" // 仮面ライダーオーズ シャウタ コンボ（青・コスト4）
const RED_KODO_SP = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（赤・光導スピリット）
const RED_SHINSEI_SP = "SD43-RV002" // 炎星神龍マルス・ドラグーン（赤・神星スピリット）
const RED_KODO_BR = "SD27-006" // 光導星剣ゾディアックソード（6色・光導ブレイヴ）
const MAG_P4 = "BS01-126" // シャドウエリクサー（紫・コスト4マジック）
const MAG_Y4 = "BS47-101" // クローズドジェミニ（黄・コスト4マジック）
const ULT_TARGET = "BS24-058" // アルティメット（対象確認用）
const BUSO_ULT = "BS47-080" // 聖刻騎兵キャバルリー・アーネジェウ（白・武装アルティメット）
const HERO_BEAST = "BS45-024" // 七大英雄獣ヘクトル（緑・コスト3・剣獣/英雄獣）
const GREEN_GW = "BS45-X07" // 創界神ヘルメス（緑・神託でデッキ破棄）
const RED_GW = "BS46-X09" // 創界神ゼウス（赤・神託でデッキ破棄）
const RED_OPEN_MAG = "BS47-097" // サジタリアスドロー（赤・デッキオープン）
const SISTER_E = "BS44-043" // セブンシスターズ エレクトラー
const SISTER_M = "BS45-037" // セブンシスターズ マイア

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const card = getCard(cardId)
    if (card.type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else if (card.type === "nexus" && card.nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else if (card.type === "nexus") {
        placeNexusOnField(s.players[pid], inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: CardInstance): void {
    enableSoulCore(s)
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    const r0 = handleAction(s, "p1", { type: "nextPhase" })
    assert(r0 === null, `アタックステップへ移行: ${r0}`)
    const r1 = handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    assert(r1 === null, `アタック宣言: ${r1}`)
    const r2 = handleAction(s, "p2", { type: "pass" })
    assert(r2 === null, `相手フラッシュパス: ${r2}`)
}

console.log("=== 前提: BS50 u01 17枚の機械確認 ===")
{
    const ids = [
        "BS50-007", "BS50-086", "BS50-014", "BS50-019", "BS50-020", "BS50-022",
        "BS50-025", "BS50-082", "BS50-RV002", "BS50-030", "BS50-032", "BS50-035",
        "BS50-089", "BS50-038", "BS50-040", "BS50-042", "BS50-048",
    ]
    assert(ids.length === 17 && ids.every((id) => getCard(id).effects.length > 0), "BS50 u01 全17枚に effects がある")
}

// ============================================================
// 1. BS50-007 黒き獣ゼグロード（e1 煌臨 / e2a 召喚時 / e2b 煌臨時 / e3a アタック時 / e3b ブロック時）
// ============================================================
console.log("=== BS50-007 黒き獣ゼグロード ===")
{
    // e2a 召喚時：BP6000まで破壊 + 破壊時効果抑制（BS50-014のソウルコア破壊時効果が発揮しない）
    const s = game("bs50-007-summon")
    const p1Sp = put(s, "p1", VANILLA, 2)
    const opp1 = put(s, "p2", "BS50-014", 1) // BP1000
    putSoulOn(s, "p2", opp1)
    put(s, "p2", VANILLA, 2) // Lv2 BP4000（合計5000 <= 6000）
    s.players.p1.hand = ["BS50-007"]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS50-007 召喚成功")
    assert(s.players.p2.field.spirits.length === 0, "BS50-007 e2a BP合計6000まで相手スピリット2体を破壊")
    assert(p1Sp.cores === 2, "BS50-007 e2a 破壊したBS50-014の破壊時効果は発揮しない")

    // e1 煌臨 + e2b 煌臨時：コスト3以上に煌臨可能（コスト2には不可）
    const sk = game("bs50-007-kourin")
    enableSoulCore(sk)
    sk.players.p1.soulCore = { zone: "reserve" }
    const baseC2 = put(sk, "p1", YELLOW_SP, 1) // コスト2
    const baseC3 = put(sk, "p1", "BS50-019", 1) // コスト3
    put(sk, "p2", VANILLA, 1) // BP2000
    sk.players.p1.hand = ["BS50-007"]
    enterAttackFlash(sk, baseC3.instanceId)
    assert(handleAction(sk, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseC2.instanceId }) !== null, "BS50-007 e1 コスト2スピリットには煌臨できない")
    assert(act(sk, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseC3.instanceId }) === null, "BS50-007 e1 コスト3スピリットに煌臨成功")
    assert(sk.players.p2.field.spirits.length === 0, "BS50-007 e2b 煌臨時効果でBP6000以下を破壊")

    // e3a アタック時（Lv2以上）：BP7000以下破壊→1ドロー、Lv1では不発
    const sa = game("bs50-007-attack")
    const zegLv1 = put(sa, "p1", "BS50-007", 1)
    put(sa, "p2", VANILLA, 1)
    sa.phase = "attack"
    assert(act(sa, "p1", { type: "attack", instanceId: zegLv1.instanceId }) === null, "Lv1アタック成功")
    assert(sa.players.p2.field.spirits.length === 1 && sa.players.p1.hand.length === 0, "BS50-007 Lv1ではe3a不発")

    const sa2 = game("bs50-007-attack-lv2")
    const zegLv2 = put(sa2, "p1", "BS50-007", 3) // Lv2
    put(sa2, "p2", VANILLA, 1) // BP2000 <= 7000
    sa2.phase = "attack"
    assert(act(sa2, "p1", { type: "attack", instanceId: zegLv2.instanceId }) === null, "Lv2アタック成功")
    assert(sa2.players.p2.field.spirits.length === 0 && sa2.players.p1.hand.length === 1, "BS50-007 e3a Lv2アタック時でBP7000以下破壊→1ドロー")

    // e3b ブロック時（Lv2以上）：BP7000以下破壊→1ドロー
    const sb = game("bs50-007-block-lv2")
    sb.turnPlayer = "p2"
    sb.phase = "attack"
    const oppAtk = put(sb, "p2", VANILLA, 1)
    const zegBlk = put(sb, "p1", "BS50-007", 3) // Lv2
    assert(act(sb, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック成功")
    assert(act(sb, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(act(sb, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(act(sb, "p1", { type: "block", instanceId: zegBlk.instanceId }) === null, "BS50-007 ブロック成功")
    assert(sb.players.p2.field.spirits.length === 0 && sb.players.p1.hand.length === 1, "BS50-007 e3b Lv2ブロック時でBP7000以下破壊→1ドロー")
}

// ============================================================
// 2. BS50-086 コズミックリターン（e1a 系統付与 / e1b 6色軽減 / e1c トラッシュ耐性 / e2 フラッシュ回収）
// ============================================================
console.log("=== BS50-086 コズミックリターン ===")
{
    const s = game("bs50-086")
    assert(cardHasFamily(s, "p1", getCard("BS50-086"), "光導"), "BS50-086 e1a 手札でも系統「光導」を持つ")

    // e1b 6色軽減：黄・青の2シンボルでコスト4→2
    put(s, "p1", YELLOW_SP, 1)
    put(s, "p1", BLUE_SP, 1)
    assert(effectiveCost(s, "p1", getCard("BS50-086")) === 2, "BS50-086 e1b 黄+青シンボルでも赤軽減2を満たしコスト2")

    // e1c トラッシュ耐性
    s.players.p1.trashCards = ["BS50-086", RED_KODO_SP, RED_SHINSEI_SP, RED_KODO_BR, VANILLA]
    assert(cardSelfImmuneInZone(s, "p1", "BS50-086", "trash", "p1"), "BS50-086 e1c 自分効果にもトラッシュで耐性")
    assert(cardSelfImmuneInZone(s, "p1", "BS50-086", "trash", "p2"), "BS50-086 e1c 相手効果にもトラッシュで耐性")

    // e2 フラッシュ回収（ターン1回）：赤の神星/光導のスピリット/ブレイヴ1枚を回収
    s.players.p1.trashCards = ["BS50-086", RED_KODO_SP, VANILLA]
    s.players.p1.hand = ["BS50-086", "BS50-086"]
    const atk = put(s, "p1", VANILLA, 1)
    enterAttackFlash(s, atk.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS50-086 1回目フラッシュ使用")
    assert(s.players.p1.hand.includes(RED_KODO_SP), "BS50-086 e2 赤の光導スピリット回収")
    assert(!s.players.p1.hand.includes(VANILLA), "BS50-086 e2 非神星/光導は回収しない")

    // 2回目は同名ターン1で回収しない
    s.players.p1.trashCards.push(RED_SHINSEI_SP)
    assert(act(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const idx2 = s.players.p1.hand.indexOf("BS50-086")
    assert(act(s, "p1", { type: "castMagic", handIndex: idx2, timing: "flash" }) === null, "BS50-086 2回目使用")
    assert(s.players.p1.trashCards.includes(RED_SHINSEI_SP), "BS50-086 e2 同一ターン2回目は回収しない")

    // 赤の光導ブレイヴも回収対象
    const sBr = game("bs50-086-brave")
    sBr.players.p1.trashCards = [RED_KODO_BR, VANILLA]
    sBr.players.p1.hand = ["BS50-086"]
    const atkBr = put(sBr, "p1", VANILLA, 1)
    enterAttackFlash(sBr, atkBr.instanceId)
    assert(act(sBr, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS50-086 ブレイヴ回収使用")
    assert(sBr.players.p1.hand.includes(RED_KODO_BR), "BS50-086 e2 赤の光導ブレイヴ回収")
}

// ============================================================
// 3. BS50-014 鎧魂（e1 破壊時ソウルコア条件コアシュート）
// ============================================================
console.log("=== BS50-014 鎧魂 ===")
{
    // ソウルコアあり → 破壊時に相手コア1個をトラッシュ
    const s1 = game("bs50-014-soul")
    const sp1 = put(s1, "p1", "BS50-014", 1)
    putSoulOn(s1, "p1", sp1)
    const opp1 = put(s1, "p2", VANILLA, 2)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 })
    assert(opp1.cores === 1 && s1.players.p2.trashCores === 1, "BS50-014 e1 ソウルコアあり破壊時で相手コア1個をトラッシュ")

    // ソウルコアなし → 不発
    const s2 = game("bs50-014-nosoul")
    put(s2, "p1", "BS50-014", 1)
    const opp2 = put(s2, "p2", VANILLA, 2)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 })
    assert(opp2.cores === 2 && s2.players.p2.trashCores === 0, "BS50-014 e1 ソウルコアなしでは不発")
}

// ============================================================
// 4. BS50-019 十式戦鬼・死鬼若丸（e1 アタック時：ライフ→自身(noOwnBurst)→蘇生 + 連鎖[黄]）
// ============================================================
console.log("=== BS50-019 十式戦鬼・死鬼若丸 ===")
{
    // A: ライフ→自身（自分バースト不発）→同名以外のコスト3以下魔影/妖戒を蘇生 + 連鎖[黄]でソウルコア以外1個をライフへ
    const s1 = game("bs50-019-full")
    enableSoulCore(s1)
    s1.players.p1.soulCore = { zone: "trash" }
    s1.players.p1.trashCores = 2 // うち1個がソウルコア、1個が通常コア
    s1.players.p1.life = 5
    put(s1, "p1", YELLOW_SP, 1) // 連鎖[黄]用
    const shiki = put(s1, "p1", "BS50-019", 1)
    s1.players.p1.trashCards = ["BS50-019", "BS50-014"] // 同名は対象外、BS50-014（コスト0・魔影）が対象
    placeBurst(s1, "p1", "BS14-090") // ライフ減少バーストを伏せておく（noOwnBurst確認）
    s1.phase = "attack"
    assert(act(s1, "p1", { type: "attack", instanceId: shiki.instanceId }) === null, "BS50-019 アタック成功")
    assert(s1.players.p1.burst !== null, "BS50-019 e1 ライフ移動で自分のバーストは発動しない")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-014"), "BS50-019 e1 同名以外のコスト3以下魔影をトラッシュから召喚")
    assert(s1.players.p1.trashCards.includes("BS50-019"), "BS50-019 e1 同名の死鬼若丸は召喚しない")
    assert(s1.players.p1.life === 5, "BS50-019 e1 連鎖[黄]でライフ1減→1回復しライフ5維持")
    assert(s1.players.p1.soulCore?.zone === "trash" && s1.players.p1.trashCores === 1, "BS50-019 e1 連鎖[黄]はソウルコア以外を置く")

    // B: 前半未達（トラッシュに蘇生対象なし）でも連鎖[黄]は発揮（ライフ<=5）
    const s2 = game("bs50-019-rensa-only")
    s2.players.p1.life = 4
    s2.players.p1.trashCores = 1
    put(s2, "p1", YELLOW_SP, 1)
    const shiki2 = put(s2, "p1", "BS50-019", 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: shiki2.instanceId }) === null, "BS50-019 前半対象なしアタック")
    assert(s2.players.p1.trashCores === 0, "BS50-019 e1 前半不成立でも連鎖[黄]が発揮してトラッシュコアをライフへ")

    // C: ライフ6以上では連鎖[黄]は不発
    const s3 = game("bs50-019-life6")
    s3.players.p1.life = 7 // 1減っても6で5以下にならない
    s3.players.p1.trashCores = 1
    put(s3, "p1", YELLOW_SP, 1)
    const shiki3 = put(s3, "p1", "BS50-019", 1)
    s3.players.p1.trashCards = ["BS50-014"]
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: shiki3.instanceId }) === null, "BS50-019 ライフ7アタック")
    assert(s3.players.p1.life === 6 && s3.players.p1.trashCores === 1, "BS50-019 e1 ライフ6以上では連鎖[黄]の回復は不発")
}

// ============================================================
// 5. BS50-020 鎧式鬼（e1 不死0/1/2 / e2 アタック時コアシュート+連鎖[黄]ブロック不可）
// ============================================================
console.log("=== BS50-020 鎧式鬼 ===")
{
    // e1 不死：アタックステップでコスト0破壊→トラッシュから召喚、コスト3破壊では不発
    const sf = game("bs50-020-fushi")
    sf.phase = "attack"
    put(sf, "p1", "BS50-014", 1) // コスト0
    sf.players.p1.trashCards = ["BS50-020"]
    resolveAction(sf, "p2", null, { type: "destroy", count: 1 })
    assert(sf.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-020"), "BS50-020 e1 コスト0破壊で不死発動")

    const sfNo = game("bs50-020-fushi-no")
    sfNo.phase = "attack"
    put(sfNo, "p1", VANILLA_P, 1) // コスト3
    sfNo.players.p1.trashCards = ["BS50-020"]
    resolveAction(sfNo, "p2", null, { type: "destroy", count: 1 })
    assert(!sfNo.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-020"), "BS50-020 e1 コスト3破壊では不死不発")

    // e2 アタック時（黄あり）：相手アルティメットからもコア除去 + 相手スピリット1体ブロック不可
    const sa = game("bs50-020-attack-y")
    put(sa, "p1", YELLOW_SP, 1)
    const yoroi = put(sa, "p1", "BS50-020", 1)
    const oppUlt = put(sa, "p2", ULT_TARGET, 3)
    const oppBlk = put(sa, "p2", VANILLA, 2)
    sa.phase = "attack"
    assert(act(sa, "p1", { type: "attack", instanceId: yoroi.instanceId }) === null, "BS50-020 アタック成功")
    assert(oppUlt.cores + oppBlk.cores === 4, "BS50-020 e2 相手スピリット/アルティメットからコア1個リザーブへ")
    assert(act(sa, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(sa, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sa, "p2", { type: "block", instanceId: oppBlk.instanceId }) !== null, "BS50-020 e2 連鎖[黄]で相手スピリットはブロック不可")

    // e2 黄なし：ブロック可能
    const saNo = game("bs50-020-attack-noy")
    const yoroi2 = put(saNo, "p1", "BS50-020", 1)
    const oppBlk2 = put(saNo, "p2", VANILLA, 2)
    saNo.phase = "attack"
    assert(act(saNo, "p1", { type: "attack", instanceId: yoroi2.instanceId }) === null, "BS50-020 黄なしアタック")
    assert(oppBlk2.cores === 1, "BS50-020 e2 黄なしでもコア1個リザーブへ")
    assert(act(saNo, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(saNo, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(saNo, "p2", { type: "block", instanceId: oppBlk2.instanceId }) === null, "BS50-020 e2 黄なしではブロック可能")
}

// ============================================================
// 6. BS50-022 騎馬式鬼（e1 召喚時：自壊→相手選択コスト以下破壊 + 連鎖[黄] + 同名ターン1）
// ============================================================
console.log("=== BS50-022 騎馬式鬼 ===")
{
    // A: フル発動（黄あり）＋ 同名2体目は不発（連鎖含む）
    const s1 = game("bs50-022-full")
    put(s1, "p1", YELLOW_SP, 1) // コスト2（黄シンボル）
    put(s1, "p2", VANILLA, 1) // コスト1（<=2なので破壊対象）
    const oppBig = put(s1, "p2", "BS50-025", 1) // コスト5（>2なので対象外）
    s1.players.p1.trashCards = [MAG_P4, MAG_Y4, "BS50-089", "BS50-086"] // コスト4紫/黄マジックのみ対象
    s1.players.p1.hand = ["BS50-022", "BS50-022"]
    assert(act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS50-022 1体目召喚")
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]?.instanceId === oppBig.instanceId, "BS50-022 e1 相手は破壊コスト以下のスピリットを破壊")
    assert(s1.players.p1.hand.includes(MAG_P4) || s1.players.p1.hand.includes(MAG_Y4), "BS50-022 e1 連鎖[黄]でコスト4の紫/黄マジックを回収")

    // 同名2体目（黄シンボルを補って再召喚）→ ターン1で連鎖含めて不発
    put(s1, "p1", YELLOW_SP, 1)
    const handBefore2 = s1.players.p1.hand.length
    const idx2 = s1.players.p1.hand.indexOf("BS50-022")
    assert(act(s1, "p1", { type: "summon", handIndex: idx2, cores: 1 }) === null, "BS50-022 2体目召喚")
    assert(s1.players.p1.hand.length === handBefore2 - 1, "BS50-022 e1 同名ターン1で2体目は連鎖も含めて不発")

    // B: 他に自スピリットなし（前半不成立）でも連鎖[黄]は発揮
    const s2 = game("bs50-022-rensa-only")
    put(s2, "p1", "BS50-082", 1) // ネクサスで黄シンボル供給（他スピリットなし）
    s2.players.p1.trashCards = [MAG_P4]
    s2.players.p1.hand = ["BS50-022"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS50-022 他スピリットなしで召喚")
    assert(s2.players.p1.hand.includes(MAG_P4), "BS50-022 e1 前半不成立でも連鎖[黄]でコスト4紫マジック回収")
}

// ============================================================
// 7. BS50-025 十式戦鬼・闇弁慶（e1 煌臨 / e2a 召喚時 / e2b 煌臨時 / e3 バースト耐性）
// ============================================================
console.log("=== BS50-025 十式戦鬼・闇弁慶 ===")
{
    // e2a 召喚時：1枚破棄→2ドロー + e3 Lv2自ターン耐性
    const s1 = game("bs50-025-summon")
    s1.players.p1.hand = ["BS50-025", VANILLA]
    assert(act(s1, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "BS50-025 Lv2召喚")
    assert(s1.players.p1.hand.length === 2 && s1.players.p1.trashCards.includes(VANILLA), "BS50-025 e2a 1枚破棄→2ドロー")

    const benkei = s1.players.p1.field.spirits.find((sp) => sp.cardId === "BS50-025")!
    const smallM = put(s1, "p1", "BS50-019", 1) // コスト3（対象外）
    const cBenkei = activeConstraints(s1, "p1", benkei)
    const cSmall = activeConstraints(s1, "p1", smallM)
    assert(cBenkei.some((c) => c.type === "immuneToEffects" && c.from === "opponent"), "BS50-025 e3 Lv2自ターンでコスト5以上魔影/妖戒に相手バースト耐性")
    assert(!cSmall.some((c) => c.type === "immuneToEffects"), "BS50-025 e3 コスト4以下には付与しない")
    // 相手ターンでは不発
    s1.turnPlayer = "p2"
    assert(!activeConstraints(s1, "p1", benkei).some((c) => c.type === "immuneToEffects"), "BS50-025 e3 相手ターンでは耐性なし")

    // e1 煌臨 + e2b 煌臨時：魔影/妖戒に煌臨可、非魔影/妖戒には不可
    const sk = game("bs50-025-kourin")
    enableSoulCore(sk)
    sk.players.p1.soulCore = { zone: "reserve" }
    const nonM = put(sk, "p1", VANILLA, 1)
    const maei = put(sk, "p1", "BS50-019", 1)
    sk.players.p1.hand = ["BS50-025", VANILLA]
    enterAttackFlash(sk, maei.instanceId)
    assert(handleAction(sk, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonM.instanceId }) !== null, "BS50-025 e1 非魔影/妖戒には煌臨不可")
    assert(act(sk, "p1", { type: "kourin", handIndex: 0, targetInstanceId: maei.instanceId }) === null, "BS50-025 e1 魔影スピリットに煌臨成功")
    assert(sk.players.p1.hand.length === 2 && sk.players.p1.trashCards.includes(VANILLA), "BS50-025 e2b 煌臨時で1枚破棄→2ドロー")
}

// ============================================================
// 8. BS50-082 ツクヨミの陰陽神殿（e1 天渡付与 / e2 アタック反応コアシュート / e3 Lv2バウンス耐性）
// ============================================================
console.log("=== BS50-082 ツクヨミの陰陽神殿 ===")
{
    const s = game("bs50-082")
    assert(cardHasFamily(s, "p1", getCard("BS50-082"), "天渡"), "BS50-082 e1 手札でも系統「天渡」を持つ")
    const nex = put(s, "p1", "BS50-082", 2) // Lv2
    const maei = put(s, "p1", "BS50-014", 1) // 魔影
    const nonM = put(s, "p1", VANILLA, 1) // 非魔影
    const oppUlt = put(s, "p2", ULT_TARGET, 3)

    // e2 魔影アタックで相手スピリット/アルティメットからコア1個リザーブ
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: maei.instanceId }) === null, "魔影アタック")
    assert(oppUlt.cores === 2, "BS50-082 e2 魔影アタックで相手アルティメットのコア1個リザーブへ")

    // 非魔影アタックでは不発
    s.battle = null
    assert(act(s, "p1", { type: "attack", instanceId: nonM.instanceId }) === null, "非魔影アタック")
    assert(oppUlt.cores === 2, "BS50-082 e2 非魔影アタックでは不発")

    // e3 Lv2で手札/デッキバウンス耐性、Lv1では耐性なし
    s.battle = null
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === maei.instanceId), "BS50-082 e3 Lv2で魔影は手札バウンスを受けない")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === maei.instanceId), "BS50-082 e3 Lv2で魔影はデッキバウンスも受けない")

    nex.cores = 0 // Lv1
    refreshLevelAsOverrides(s)
    s.players.p1.field.spirits = [maei]
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.length === 0, "BS50-082 e3 Lv1ではバウンス耐性なし")
}

// ============================================================
// 9. BS50-RV002 呪の覇王カオティック・セイメイ（e1 バースト / e2 呪滅撃 / e3 Lv3破壊時復活）
// ============================================================
console.log("=== BS50-RV002 呪の覇王カオティック・セイメイ ===")
{
    // e1 バースト：相手効果で魔影破壊→コア1個トラッシュ→1ドロー→召喚
    const sb1 = game("bs50-rv002-burst-m")
    placeBurst(sb1, "p1", "BS50-RV002")
    put(sb1, "p1", "BS50-014", 1)
    const oppSp = put(sb1, "p2", VANILLA, 2)
    resolveAction(sb1, "p2", oppSp, { type: "destroy", count: 1 })
    applyDeclaredBursts(sb1)
    assert(oppSp.cores === 1 && sb1.players.p2.trashCores === 1, "BS50-RV002 e1 相手フィールドのコア1個をトラッシュ")
    assert(sb1.players.p1.hand.length === 1, "BS50-RV002 e1 1ドロー")
    assert(sb1.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-RV002"), "BS50-RV002 e1 魔影破壊なのでバースト召喚")

    // e1 非魔影破壊→ドローまでで召喚しない
    const sb2 = game("bs50-rv002-burst-nonm")
    placeBurst(sb2, "p1", "BS50-RV002")
    put(sb2, "p1", VANILLA, 1)
    const oppSp2 = put(sb2, "p2", VANILLA, 2)
    resolveAction(sb2, "p2", oppSp2, { type: "destroy", count: 1 })
    applyDeclaredBursts(sb2)
    assert(sb2.players.p1.hand.length === 1, "BS50-RV002 e1 非魔影破壊でも1ドロー")
    assert(!sb2.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-RV002"), "BS50-RV002 e1 非魔影破壊では召喚しない")

    // e1 自分の効果による破壊ではバースト不発
    const sbSelf = game("bs50-rv002-burst-self-no")
    placeBurst(sbSelf, "p1", "BS50-RV002")
    const selfSp = put(sbSelf, "p1", "BS50-014", 1)
    put(sbSelf, "p2", VANILLA, 2)
    resolveAction(sbSelf, "p1", selfSp, { type: "destroy", target: "self", count: 1 })
    applyDeclaredBursts(sbSelf)
    assert(sbSelf.players.p1.hand.length === 0 && sbSelf.players.p1.burst !== null, "BS50-RV002 e1 自分の効果による破壊では発動しない")

    // e2 Lv3呪滅撃 + e3 Lv3破壊時復活
    const sj = game("bs50-rv002-jumetsu")
    const seimei = put(sj, "p1", "BS50-RV002", 4, true) // Lv3・疲労
    resolveAction(sj, "p2", null, { type: "destroy", count: 1 })
    assert(sj.players.p2.life === 4 && sj.players.p2.trashCores === 1, "BS50-RV002 e2/e3 Lv3呪滅撃で相手ライフ1個をトラッシュ")
    assert(sj.players.p1.field.spirits.some((sp) => sp.instanceId === seimei.instanceId && !sp.isRested), "BS50-RV002 e3 相手ライフ1個トラッシュで回復状態で場に残る")

    // e3 Lv2では破壊時復活しない
    const srNo = game("bs50-rv002-lv2-no-revive")
    put(srNo, "p1", "BS50-RV002", 3) // Lv2
    resolveAction(srNo, "p2", null, { type: "destroy", count: 1 })
    assert(srNo.players.p1.field.spirits.length === 0 && srNo.players.p2.life === 5, "BS50-RV002 e3 Lv2では破壊時復活不発")
}

// ============================================================
// 10. BS50-030 オニシロマン（e1 召喚時手元送り / e2 Lv2アタック時コアブ・ターン1）
// ============================================================
console.log("=== BS50-030 オニシロマン ===")
{
    const s = game("bs50-030")
    s.players.p2.hand = [VANILLA, VANILLA]
    s.players.p1.hand = ["BS50-030"]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "BS50-030 Lv2召喚")
    assert(s.players.p2.tegamoto.length === 1 && s.players.p2.hand.length === 1, "BS50-030 e1 相手手札1枚を相手手元へ")

    // もう1枚手元を増やして計2枚 → アタック時+2コア
    s.players.p2.tegamoto.push(VANILLA)
    const oni = s.players.p1.field.spirits[0]!
    const coresBefore = oni.cores
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: oni.instanceId }) === null, "BS50-030 1回目アタック")
    assert(oni.cores === coresBefore + 2, "BS50-030 e2 相手手元2枚分でコア+2")

    // 2回目アタックは同名ターン1で増えない
    s.battle = null
    oni.isRested = false
    assert(act(s, "p1", { type: "attack", instanceId: oni.instanceId }) === null, "BS50-030 2回目アタック")
    assert(oni.cores === coresBefore + 2, "BS50-030 e2 同名ターン1で2回目は増えない")

    // Lv1では不発
    const sLv1 = game("bs50-030-lv1")
    sLv1.players.p2.tegamoto = [VANILLA, VANILLA]
    const oni1 = put(sLv1, "p1", "BS50-030", 1)
    sLv1.phase = "attack"
    assert(act(sLv1, "p1", { type: "attack", instanceId: oni1.instanceId }) === null, "BS50-030 Lv1アタック")
    assert(oni1.cores === 1, "BS50-030 e2 Lv1では不発")
}

// ============================================================
// 11. BS50-032 六刃騎士ムツバセイボウ・A（e1a 緑オープン回収 / e1b 緑破棄・神託回収 / e2 手元フラッシュ召喚 / e3 アクセル）
// ============================================================
console.log("=== BS50-032 六刃騎士ムツバセイボウ・A ===")
{
    // e1a 緑のデッキオープンで手札に加える（赤では加えない）
    const so = game("bs50-032-open-green")
    const mere = put(so, "p1", "BS50-035", 3) // 緑・Lv2アタック時オープン
    so.players.p2.tegamoto = [VANILLA]
    so.players.p1.deck.unshift("BS50-032")
    so.phase = "attack"
    assert(act(so, "p1", { type: "attack", instanceId: mere.instanceId }) === null, "緑オープン発動")
    assert(so.players.p1.hand.includes("BS50-032"), "BS50-032 e1a 自分の緑効果でオープンされたとき手札に加える")

    const soRed = game("bs50-032-open-red")
    soRed.players.p1.hand = [RED_OPEN_MAG]
    soRed.players.p1.deck.unshift(VANILLA, VANILLA, "BS50-032") // 2ドロー後のトップがBS50-032
    assert(act(soRed, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "赤オープン発動")
    assert(!soRed.players.p1.hand.includes("BS50-032"), "BS50-032 e1a 赤効果のオープンでは手札に加えない")

    // e1b 緑の神託（デッキ破棄）で手札に加える（赤の神託では加えない）
    const sm = game("bs50-032-mill-green")
    sm.players.p1.hand = [GREEN_GW]
    sm.players.p1.deck.unshift("BS50-032")
    assert(act(sm, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "緑の創界神配置（神託）")
    assert(sm.players.p1.hand.includes("BS50-032"), "BS50-032 e1b 自分の緑の神託破棄で手札に加える")

    const smRed = game("bs50-032-mill-red")
    smRed.players.p1.hand = [RED_GW]
    smRed.players.p1.deck.unshift("BS50-032")
    assert(act(smRed, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "赤の創界神配置（神託）")
    assert(!smRed.players.p1.hand.includes("BS50-032"), "BS50-032 e1b 赤の神託破棄では手札に加えない")

    // e3 アクセル（1体疲労→疲労コスト3以下2体デッキ下→手元） + e2 手元フラッシュ召喚
    const sa = game("bs50-032-accel")
    const atk = put(sa, "p1", VANILLA_G, 1) // 緑軽減1
    put(sa, "p2", VANILLA, 1, false) // コスト1・回復→疲労させられデッキ下へ
    put(sa, "p2", VANILLA_P, 1, true) // コスト3・疲労→デッキ下へ
    const oppC4 = put(sa, "p2", "BS50-022", 1, true) // コスト4・疲労→対象外
    sa.players.p1.hand = ["BS50-032"]
    enterAttackFlash(sa, atk.instanceId)
    const opts = handUsageOptions(sa, "p1", 0)
    assert(opts.some((o) => o.kind === "handAbility"), "BS50-032 e3 フラッシュでアクセル使用可能")
    assert(act(sa, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS50-032-e3" }) === null, "BS50-032 e3 アクセル使用成功")
    assert(sa.players.p1.tegamoto.includes("BS50-032"), "BS50-032 e3 使用後に手元へ置かれる")
    assert(
        sa.players.p2.field.spirits.length === 1 && sa.players.p2.field.spirits[0]?.instanceId === oppC4.instanceId,
        "BS50-032 e3 コスト3以下の疲労2体をデッキ下へ戻しコスト4は残る",
    )

    // e2 手元からフラッシュで召喚
    assert(act(sa, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const tOpts = tegamotoUsageOptions(sa, "p1", 0)
    assert(tOpts.some((o) => o.kind === "summon"), "BS50-032 e2 アタックステップのフラッシュで手元から召喚可能")
    assert(act(sa, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "BS50-032-e2" }, cores: 1 }) === null, "BS50-032 e2 手元からフラッシュ召喚成功")
    assert(sa.players.p1.field.spirits.some((sp) => sp.cardId === "BS50-032"), "BS50-032 e2 場に召喚された")
}

// ============================================================
// 12. BS50-035 アルゴの英雄獣メレアグロス（e1 剣獣アタック手元送り・同名重複なし / e2 Lv2アタック時オープン召喚）
// ============================================================
console.log("=== BS50-035 アルゴの英雄獣メレアグロス ===")
{
    // e1 2体並べても重複しない（1枚のみ手元送り） + e2 Lv2アタック時オープン→英雄獣を1コスト召喚・残り破棄
    const s = game("bs50-035")
    const m1 = put(s, "p1", "BS50-035", 3) // Lv2（剣獣）
    put(s, "p1", "BS50-035", 1) // 2体目（重複しない確認）
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA, VANILLA] // 既に2枚（e2で2枚オープン：英雄獣+バニラ）
    s.players.p1.deck.unshift(HERO_BEAST, VANILLA) // トップ2枚：英雄獣 + バニラ
    s.phase = "attack"
    const resBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "attack", instanceId: m1.instanceId }) === null, "BS50-035 Lv2アタック")
    assert(s.players.p2.tegamoto.length === 3, "BS50-035 e1 2体いても同名重複なしで手元送り1枚のみ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HERO_BEAST), "BS50-035 e2 公開した英雄獣を1コストで召喚")
    assert(s.players.p1.reserve === resBefore - 2, "BS50-035 e2 コスト1+配置コア1でリザーブ2消費")
    assert(s.players.p1.trashCards.includes(VANILLA), "BS50-035 e2 残りのカードは破棄")

    // 非剣獣アタックではe1不発
    const sNon = game("bs50-035-non")
    put(sNon, "p1", "BS50-035", 1)
    const nonK = put(sNon, "p1", VANILLA, 1)
    sNon.players.p2.hand = [VANILLA]
    sNon.phase = "attack"
    assert(act(sNon, "p1", { type: "attack", instanceId: nonK.instanceId }) === null, "非剣獣アタック")
    assert(sNon.players.p2.tegamoto.length === 0, "BS50-035 e1 非剣獣アタックでは不発")
}

// ============================================================
// 13. BS50-089 レイジングライド（e1 エンドステップ回収 / e2 バトル中殻人全回復）
// ============================================================
console.log("=== BS50-089 レイジングライド ===")
{
    // e1 自分エンドステップ開始時にトラッシュから1枚のみ回収（2枚あっても1枚）、相手エンドステップでは不発
    const s = game("bs50-089-end")
    s.players.p1.trashCards = ["BS50-089", "BS50-089"]
    s.turnPlayer = "p2"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === 0, "BS50-089 e1 相手エンドステップでは回収しない")

    s.turnPlayer = "p1"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.filter((id) => id === "BS50-089").length === 1 && s.players.p1.trashCards.length === 1, "BS50-089 e1 自分エンドステップで同名1枚のみ回収")

    // e2 バトル中のフラッシュで自分の殻人スピリットすべて回復（非殻人は回復しない）
    const sb = game("bs50-089-flash")
    const kaku1 = put(sb, "p1", "BS50-032", 1, false) // 殻人（アタックして疲労）
    const nonKaku = put(sb, "p1", VANILLA, 1, true) // 非殻人・疲労
    sb.players.p1.hand = ["BS50-089"]
    enterAttackFlash(sb, kaku1.instanceId)
    assert(act(sb, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS50-089 e2 フラッシュ使用")
    assert(!kaku1.isRested, "BS50-089 e2 殻人スピリット回復")
    assert(nonKaku.isRested, "BS50-089 e2 非殻人スピリットは回復しない")
}

// ============================================================
// 14. BS50-038 クリシュナーガ・ウンハッタル（e1 重装甲黄青 / e2 相手アタック中ライフ減少で疲労）
// ============================================================
console.log("=== BS50-038 クリシュナーガ・ウンハッタル ===")
{
    const s = game("bs50-038")
    const kri = put(s, "p1", "BS50-038", 1)
    const kriColors = heavyArmorColorsOf(kri, s)
    assert(kriColors.includes("yellow"), "BS50-038 e1 重装甲：黄")
    assert(kriColors.includes("blue"), "BS50-038 e1 重装甲：青")
    assert(!kriColors.includes("red"), "BS50-038 e1 赤には耐性なし")

    // e2 相手アタックステップ中に自分ライフ減少 → 相手スピリット1体疲労
    const oppSp = put(s, "p2", VANILLA, 1, false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    fireFieldEventTriggers(s, "p1", "ownLifeLost")
    assert(oppSp.isRested, "BS50-038 e2 相手アタックステップ中のライフ減少で相手スピリット1体疲労")

    // 自分ターンでは不発
    oppSp.isRested = false
    s.turnPlayer = "p1"
    fireFieldEventTriggers(s, "p1", "ownLifeLost")
    assert(!oppSp.isRested, "BS50-038 e2 自分ターンでは不発")
}

// ============================================================
// 15. BS50-040 ダーク・ドーベルX（e1 疲労ブロック / e2 ブロック時BP+5000 / e3 Lv2重装甲赤白）
// ============================================================
console.log("=== BS50-040 ダーク・ドーベルX ===")
{
    const s = game("bs50-040")
    const dobe = put(s, "p1", "BS50-040", 1, true) // Lv1・疲労（素BP3000）
    assert(heavyArmorColorsOf(dobe, s).length === 0, "BS50-040 e3 Lv1では重装甲なし")
    assert(effectiveBp(s, "p1", dobe) === 3000, "BS50-040 e2 非ブロック時BP3000")

    // Lv2で重装甲：赤/白
    dobe.cores = 2 // Lv2（素BP5000）
    refreshLevelAsOverrides(s)
    const dobeColors = heavyArmorColorsOf(dobe, s)
    assert(dobeColors.includes("red"), "BS50-040 e3 Lv2重装甲：赤")
    assert(dobeColors.includes("white"), "BS50-040 e3 Lv2重装甲：白")
    assert(!dobeColors.includes("blue"), "BS50-040 e3 青には耐性なし")

    // e1 疲労状態でブロック可能 + e2 ブロック時BP+5000（5000→10000）
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "block", instanceId: dobe.instanceId }) === null, "BS50-040 e1 疲労状態でブロック成功")
    assert(effectiveBp(s, "p1", dobe) === 10000, "BS50-040 e2 ブロック中BP+5000（5000+5000=10000）")
}

// ============================================================
// 16. BS50-042 聖刻猟兵レイダー・イアーフ（e1 Lv2アタック時：1枚オープン→武装スピリット/アルティメットを1コスト召喚）
// ============================================================
console.log("=== BS50-042 聖刻猟兵レイダー・イアーフ ===")
{
    // A: 武装アルティメットを1コスト召喚
    const s1 = game("bs50-042-ult")
    const raider = put(s1, "p1", "BS50-042", 3) // Lv2
    s1.players.p1.deck.unshift(BUSO_ULT)
    s1.phase = "attack"
    const resBefore = s1.players.p1.reserve
    assert(act(s1, "p1", { type: "attack", instanceId: raider.instanceId }) === null, "BS50-042 Lv2アタック")
    assert(s1.players.p1.field.ultimates.some((u) => u.cardId === BUSO_ULT), "BS50-042 e1 公開した武装アルティメットを1コスト召喚")
    assert(s1.players.p1.reserve === resBefore - 2, "BS50-042 e1 コスト1+配置コア1でリザーブ2消費")

    // B: 非武装は破棄
    const s2 = game("bs50-042-miss")
    const raider2 = put(s2, "p1", "BS50-042", 3) // Lv2
    s2.players.p1.deck.unshift(VANILLA)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: raider2.instanceId }) === null, "BS50-042 非武装オープン")
    assert(s2.players.p1.trashCards.includes(VANILLA) && s2.players.p1.field.spirits.length === 1, "BS50-042 e1 非武装は破棄")

    // C: Lv1では不発
    const s3 = game("bs50-042-lv1")
    const raider1 = put(s3, "p1", "BS50-042", 1) // Lv1
    s3.players.p1.deck.unshift(BUSO_ULT)
    s3.phase = "attack"
    const deckBefore = s3.players.p1.deck.length
    assert(act(s3, "p1", { type: "attack", instanceId: raider1.instanceId }) === null, "BS50-042 Lv1アタック")
    assert(s3.players.p1.deck.length === deckBefore, "BS50-042 e1 Lv1では不発")
}

// ============================================================
// 17. BS50-048 セブンシスターズ アステロペー（e1 召喚時7枚オープン全召喚・同名ターン1 / e2 Lv2アタック時動的シンボル追加）
// ============================================================
console.log("=== BS50-048 セブンシスターズ アステロペー ===")
{
    // e1 7枚オープン→セブンシスターズ全召喚（コスト不要）・残り破棄 + 同名ターン1
    const s1 = game("bs50-048-summon")
    s1.players.p1.deck.unshift(SISTER_E, SISTER_M, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA)
    s1.players.p1.hand = ["BS50-048", "BS50-048"]
    assert(act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS50-048 1体目召喚")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === SISTER_E), "BS50-048 e1 エレクトラーをノーコスト召喚")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === SISTER_M), "BS50-048 e1 マイアをノーコスト召喚")
    assert(s1.players.p1.trashCards.length === 5, "BS50-048 e1 残りの5枚を破棄")

    // 同名2体目はターン1で不発
    const deckBefore2 = s1.players.p1.deck.length
    assert(act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS50-048 2体目召喚")
    assert(s1.players.p1.deck.length === deckBefore2, "BS50-048 e1 同名ターン1で2体目は不発")

    // e2 Lv2アタック時：同名1種として数える動的シンボル追加（バトル中増減追従）
    const s2 = game("bs50-048-attack")
    const astero = put(s2, "p1", "BS50-048", 4) // Lv2（素白1）
    put(s2, "p1", SISTER_E, 1)
    put(s2, "p1", SISTER_E, 1) // 同名2体目（種類数は2のまま）
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: astero.instanceId }) === null, "BS50-048 Lv2アタック")
    const syms2 = instanceSymbolColors(astero).filter((c) => c === "white").length
    assert(syms2 === 3, `BS50-048 e2 同名1種カウントで白シンボル1+2=3（実際: ${syms2}）`)

    // バトル中に別種セブンシスターズが増えるとリアルタイムに+1（計4）
    put(s2, "p1", SISTER_M, 1)
    const syms3 = instanceSymbolColors(astero).filter((c) => c === "white").length
    assert(syms3 === 4, `BS50-048 e2 バトル中に3種目追加で白シンボル1+3=4（実際: ${syms3}）`)

    // Lv1では不発
    const s3 = game("bs50-048-lv1")
    const astero1 = put(s3, "p1", "BS50-048", 1)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: astero1.instanceId }) === null, "BS50-048 Lv1アタック")
    assert(instanceSymbolColors(astero1).filter((c) => c === "white").length === 1, "BS50-048 e2 Lv1では不発")
}

summary()
