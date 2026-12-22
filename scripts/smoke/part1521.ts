// smoke パート1521（BSC20_24 u10：BSC22-017〜BSC22-024 の効果と対話再開を確かめる）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    act,
    declareBlock,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { instanceSymbolCount } from "../../shared/rules"

const C17 = "BSC22-017" // ランスラプトル
const C18 = "BSC22-018" // リザードマン
const C19 = "BSC22-019" // ジュラシックル
const C20 = "BSC22-020" // 翼刃竜スティラノドン
const C21 = "BSC22-021" // 焔竜魔人マ・グー
const C22 = "BSC22-022" // 大鎌フール・ジョーカー
const C23 = "BSC22-023" // 原始鳥フェニキオス
const C24 = "BSC22-024" // 晶輝龍ディアマット

const VANILLA = "BS01-002" // ロクケラトプス（地竜・コスト1・BP1000/3000/4000）
const LIZARD_OLD = "BS01-018" // リザードマン（BP4000/6000/9000）
const TIGER = "BS31-010" // センゴク・タイガー（Lv1:5000 / Lv2(3コア):7000 / Lv3(4コア):10000）
const RYUMAN = "BS24-001" // リューマン・クロウ（竜人・コスト0）
const ARMOR_RED = "BS02-040" // 装甲：赤（BP1000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C17).name === "ランスラプトル" && getCard(C17).type === "spirit", "C17はランスラプトル")
    assert(getCard(C18).name === "リザードマン" && getCard(C18).type === "spirit", "C18はリザードマン")
    assert(getCard(C19).name === "ジュラシックル" && getCard(C19).type === "spirit", "C19はジュラシックル")
    assert(getCard(C20).name === "翼刃竜スティラノドン" && getCard(C20).type === "spirit", "C20はスティラノドン")
    assert(getCard(C21).name === "焔竜魔人マ・グー" && getCard(C21).type === "spirit", "C21はマ・グー")
    assert(getCard(C22).name === "大鎌フール・ジョーカー" && getCard(C22).type === "spirit", "C22はフール・ジョーカー")
    assert(getCard(C23).name === "原始鳥フェニキオス" && getCard(C23).type === "spirit", "C23はフェニキオス")
    assert(getCard(C24).name === "晶輝龍ディアマット" && getCard(C24).type === "spirit", "C24はディアマット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BSC22-017 ランスラプトル（召喚コストにソウルコア使用時BP10000以下破壊） ===")
{
    const s = game("c17-ok")
    const opp = put(s, "p2", TIGER, 4) // Lv3 BP10000
    s.players.p1.hand = [C17]
    const err = act(s, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア使用召喚が通る: ${err}`)
    assert(!s.players.p2.field.spirits.includes(opp), "BP10000の相手スピリットを破壊した")
}
{
    const s = game("c17-ng")
    const opp = put(s, "p2", VANILLA, 2) // Lv2 BP3000
    s.players.p1.hand = [C17]
    const err = act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `通常召喚が通る: ${err}`)
    assert(s.players.p2.field.spirits.includes(opp), "ソウルコア不使用時はBP3000は破壊されない")
}

console.log("=== 2. BSC22-018 リザードマン（低BPブロック不可＋ソウルコアありアタック時自己BP以下破壊） ===")
{
    const s = game("c18-blk")
    const blocker = put(s, "p2", C18, 1) // Lv1 BP4000
    const highAttacker = put(s, "p1", LIZARD_OLD, 2) // Lv2 BP6000
    const lowAttacker = put(s, "p1", VANILLA, 1) // Lv1 BP1000
    s.phase = "attack"
    s.battle = { attackerInstanceId: highAttacker.instanceId, blockerInstanceId: null, directed: false }
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "自分よりBPが高いアタッカーはブロックできる")

    const s2 = game("c18-blk-ng")
    const blocker2 = put(s2, "p2", C18, 1) // Lv1 BP4000
    const low2 = put(s2, "p1", lowAttacker.cardId, 1)
    s2.phase = "attack"
    s2.battle = { attackerInstanceId: low2.instanceId, blockerInstanceId: null, directed: false }
    assert(declareBlock(s2, "p2", blocker2.instanceId) !== null, "自分よりBPが低いスピリットはブロックできない")
}
{
    const s = game("c18-atk")
    const me = put(s, "p1", C18, 1) // Lv1 BP4000
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    const oppLow = put(s, "p2", VANILLA, 2) // Lv2 BP3000
    const oppUlt = putUlt(s, "p2", ULT, 1) // Lv3 BP6000
    s.phase = "attack"
    const err = act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err === null, `アタックが通る: ${err}`)
    assert(!s.players.p2.field.spirits.includes(oppLow), "ソウルコアありでBP4000以下の相手スピリットを破壊")
    assert(s.players.p2.field.ultimates.includes(oppUlt), "相手アルティメットは破壊されない")

    const s2 = game("c18-atk-ng")
    const me2 = put(s2, "p1", C18, 1) // ソウルコアなし
    const opp2 = put(s2, "p2", VANILLA, 2)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p2.field.spirits.includes(opp2), "ソウルコアなしでは破壊しない")
}

console.log("=== 3. BSC22-019 ジュラシックル（ソウルコア使用召喚時地竜シンボル+1・アタック時BP+6000） ===")
{
    const s = game("c19-ok")
    const ult = putUlt(s, "p1", ULT, 1)
    s.players.p1.hand = [C19, VANILLA]
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true }) === null, "ジュラシックル召喚")
    const jura = s.players.p1.field.spirits[0]!
    assert(instanceSymbolCount(jura) === 2, "自身に赤シンボル1つ追加で2つ")
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "後から地竜を召喚")
    const roku = s.players.p1.field.spirits[1]!
    assert(instanceSymbolCount(roku) === 2, "後から出た地竜も赤シンボル2つ")
    assert(instanceSymbolCount(ult) === 1, "アルティメットには追加されない")

    assert(effectiveBp(s, "p1", jura) === 2000, "メインステップはBP2000")
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: jura.instanceId })
    assert(effectiveBp(s, "p1", jura) === 8000, "アタック中はBP+6000で8000")
}
{
    const s = game("c19-ng")
    s.players.p1.hand = [C19]
    act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    const jura = s.players.p1.field.spirits[0]!
    assert(instanceSymbolCount(jura) === 1, "ソウルコア不使用ならシンボル追加なし")
}

console.log("=== 4. BSC22-020 翼刃竜スティラノドン（覚醒＋Lv2ソウルコアBP+10000） ===")
{
    const s = game("c20-ok")
    const stira = put(s, "p1", C20, 5) // Lv1(Lv2は6コア)
    const ally = put(s, "p1", VANILLA, 1) // ソウルコア1個のみ
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: ally.instanceId })
    assert(effectiveBp(s, "p1", stira) === 4000, "Lv1では4000")
    // メインでは覚醒できない
    assert(act(s, "p1", { type: "awaken", instanceId: stira.instanceId, fromInstanceId: ally.instanceId, count: 1 }) !== null, "メインでは覚醒不可")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: stira.instanceId }) === null, "スティラノドンでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパス")
    const err = act(s, "p1", { type: "awaken", instanceId: stira.instanceId, fromInstanceId: ally.instanceId, count: 2 })
    assert(err === null, `フラッシュ覚醒が通る: ${err}`)
    assert(soulCoreOnInstance(s.players.p1, stira.instanceId), "ソウルコアが移った")
    assert(effectiveBp(s, "p1", stira) === 20000, "Lv2でソウルコアが置かれBP+10000(20000)")

    const s2 = game("c20-lv1")
    const stira2 = put(s2, "p1", C20, 1) // Lv1
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: stira2.instanceId })
    assert(effectiveBp(s2, "p1", stira2) === 4000, "Lv1ではソウルコアがあってもBP+10000されない")
}

console.log("=== 5. BSC22-021 焔竜魔人マ・グー（竜人BP+5000・破壊時ソウルコア他スピリット移動で回復） ===")
{
    // 対話ありで破壊→確認「発動する」→置き先選択→回復
    const s = game("c21-ok", true)
    const magu = put(s, "p1", C21, 3) // Lv2 (5000 + 竜人3体*5000 = 20000)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: magu.instanceId })
    put(s, "p1", RYUMAN, 1)
    put(s, "p1", RYUMAN, 1)
    const dest = put(s, "p1", VANILLA, 1)
    putUlt(s, "p1", ULT, 1) // アルティメットは竜人加算に含めない
    assert(effectiveBp(s, "p1", magu) === 20000, "竜人3体でBP+15000(計20000)")

    const opp = put(s, "p2", TIGER, 4) // BP10000
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: magu.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発動する") === true, "ソウルコア移動の確認が出た")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選択")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(dest.instanceId), "他スピリットが置き先候補")
    assert(!(s.pendingChoice?.candidates.includes(magu.instanceId) ?? false), "自身は置き先候補に入らない")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: dest.instanceId }) === null, "置き先を選択")
    assert(!s.players.p2.field.spirits.includes(opp), "BP10000以下の相手スピリットを破壊")
    assert(soulCoreOnInstance(s.players.p1, dest.instanceId), "ソウルコアが他スピリットへ移動した")
    assert(!magu.isRested, "マ・グーが回復した")
}
{
    // 装甲で破壊されなければ回復の確認は出ない
    const s = game("c21-armor", true)
    const magu = put(s, "p1", C21, 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: magu.instanceId })
    put(s, "p1", VANILLA, 1)
    const oppArmor = put(s, "p2", ARMOR_RED, 1)
    s.phase = "attack"
    const atkErr = act(s, "p1", { type: "attack", instanceId: magu.instanceId })
    assert(atkErr === null, `アタック宣言: ${atkErr}`)
    assert(s.players.p2.field.spirits.includes(oppArmor), "装甲で相手は破壊されない")
    assert(s.pendingChoice === null, "破壊できていないので確認は出ない")
    assert(magu.isRested, "回復しない")
}
{
    // 自分の他スピリットがいなければ（相手スピリットがいても）置けず回復しない
    const s = game("c21-no-ally", true)
    const magu = put(s, "p1", C21, 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: magu.instanceId })
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", TIGER, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: magu.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "target") {
        act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    }
    assert(!s.players.p2.field.spirits.includes(opp1), "相手1体は破壊した")
    assert(s.players.p2.field.spirits.includes(opp2), "相手スピリットは場に残っている")
    assert(s.pendingChoice === null, "自分の他スピリットがいないため回復確認は出ない")
    assert(soulCoreOnInstance(s.players.p1, magu.instanceId), "ソウルコアは移動しない")
    assert(magu.isRested, "回復しない")
}

console.log("=== 6. BSC22-022 大鎌フール・ジョーカー（BP3000以下破壊 or ソウルコアトラッシュでBP13000以下相手破壊） ===")
{
    const s = game("c22-soul", true)
    const joker = put(s, "p1", C22, 2) // Lv2
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: joker.instanceId })
    const ownLow = put(s, "p1", VANILLA, 1) // BP1000
    const oppHigh = put(s, "p2", TIGER, 4) // BP10000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: joker.instanceId })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発動する") === true, "任意発動の確認が出る")
    act(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "通常とソウルコア版の2択が出る")
    const soulMode = s.pendingChoice!.options!.find((o) => o.includes("13000"))!
    act(s, "p1", { type: "resolveChoice", option: soulMode })
    assert(soulCoreInTrash(s.players.p1), "ソウルコアをトラッシュに置いた")
    assert(!s.players.p2.field.spirits.includes(oppHigh), "BP10000の相手を破壊した")
    assert(s.players.p1.field.spirits.includes(ownLow), "自分のスピリットは残る")
}
{
    // 断ったときは破壊しない／ソウルコア無しなら自分のBP3000以下も選べるがBP4000は選べない
    const s = game("c22-decline", true)
    const joker = put(s, "p1", C22, 2)
    const oppLow = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: joker.instanceId })
    const decline = s.pendingChoice!.options!.find((o) => o !== "発動する")!
    act(s, "p1", { type: "resolveChoice", option: decline })
    assert(s.players.p2.field.spirits.includes(oppLow), "断れば破壊しない")

    const s2 = game("c22-nosoul", true)
    const joker2 = put(s2, "p1", C22, 2) // ソウルコアなし
    const ownLow = put(s2, "p1", VANILLA, 1) // BP1000
    const opp4k = put(s2, "p2", LIZARD_OLD, 1) // BP4000
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: joker2.instanceId })
    act(s2, "p1", { type: "resolveChoice", option: "発動する" })
    assert(!s2.players.p1.field.spirits.includes(ownLow), "ソウルコア無しでBP3000以下の自スピリットを破壊した")
    assert(s2.players.p2.field.spirits.includes(opp4k), "BP4000は破壊されない")
}

console.log("=== 7. BSC22-023 原始鳥フェニキオス（召喚時6000以下全破壊＋コア2個・バトル時コア1個） ===")
{
    const s = game("c23-ok")
    s.players.p1.reserve = 20
    const oppA = put(s, "p2", VANILLA, 1) // BP1000
    const oppB = put(s, "p2", LIZARD_OLD, 2) // BP6000
    const oppC = put(s, "p2", TIGER, 3) // BP7000
    const oppUlt = putUlt(s, "p2", ULT, 1) // Lv3 BP6000
    s.players.p1.hand = [C23]
    const resBefore = s.players.p1.reserve
    // cost7 軽減0 = 7コスト＋維持コア1 = 8コア消費
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "フェニキオス召喚")
    assert(!s.players.p2.field.spirits.includes(oppA) && !s.players.p2.field.spirits.includes(oppB), "BP6000以下をすべて破壊")
    assert(s.players.p2.field.spirits.includes(oppC), "BP7000は破壊されない")
    assert(s.players.p2.field.ultimates.includes(oppUlt), "アルティメットは破壊されない")
    assert(s.players.p1.reserve === resBefore - 8 + 2, "ボイドからリザーブにコア2個のみ置かれた")
}
{
    const s = game("c23-ng-and-battle")
    s.players.p1.reserve = 20
    const oppC = put(s, "p2", TIGER, 3) // BP7000
    s.players.p1.hand = [C23]
    const resBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) === null, "フェニキオスLv2召喚") // 維持4コア＋コスト7 = 11コア消費
    assert(s.players.p2.field.spirits.includes(oppC), "対象外なので破壊しない")
    assert(s.players.p1.reserve === resBefore - 11, "1体も破壊できなければコアは置かない")

    const allyUlt = putUlt(s, "p1", ULT, 1)
    const pheni = s.players.p1.field.spirits[0]!
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: pheni.instanceId })
    assert(pheni.cores === 5, "バトル時に自分のスピリットにコア1個置かれた")
    assert(allyUlt.cores === 1, "自分のアルティメットには置けない")
}

console.log("=== 8. BSC22-024 晶輝龍ディアマット（ソウルコアなし破壊・ダブルシンボル） ===")
{
    const s = game("c24-ok")
    const oppSoul = put(s, "p2", VANILLA, 1)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: oppSoul.instanceId })
    const oppPlain = put(s, "p2", LIZARD_OLD, 1)
    s.players.p1.hand = [C24]
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "ディアマット召喚")
    assert(!s.players.p2.field.spirits.includes(oppPlain), "ソウルコア無しの相手スピリットを破壊")
    assert(s.players.p2.field.spirits.includes(oppSoul), "ソウルコアありの相手スピリットは破壊されない")
    const dia = s.players.p1.field.spirits[0]!
    assert(instanceSymbolCount(dia) === 2, "ダブルシンボル（赤2つ）")
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: dia.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 3, "ダブルシンボルでライフが5→3に減る")
}

console.log("すべてのチェックに合格しました 🎉（part1521）")
