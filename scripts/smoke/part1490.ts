// smoke パート1490（BSC20_24 u01：F1 fieldEvent の vanishedBy:"awaken"・N1 flashSummonFromTrash・BSC20-001〜006）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { trashSummonableIndices, validateTrashSummon } from "../../server/src/logic/trashSummon"

const BYOHA = "BSC20-001" // 征矢龍ビョウハ（赤・スピリット・コスト4）
const HOMURA = "BSC20-002" // 炎神獣ホムラウルフ（赤・スピリット・コスト6）
const HAGUN = "BSC20-003" // 猛龍将ハグンドラゴン（赤・スピリット・コスト8）
const WIZEL = "BSC20-004" // ボーン・ウィゼル（紫・スピリット・コスト2）
const ZUDA = "BSC20-005" // 蛇法師ズダ（紫・スピリット・コスト4）
const MUMEI = "BSC20-006" // 妖術師ムメイ（紫・スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）
const ULT = "SD19-008" // アルティメット・ゴラドン（赤・アルティメット・コスト4・Lv3 BP6000）
const FREEZE = "PX19" // 双斧帝ゴルディアス（青・スピリット・Lv2 trashFrozen）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BYOHA).name === "征矢龍ビョウハ" && getCard(BYOHA).type === "spirit" && getCard(BYOHA).cost === 4, "BYOHA")
    assert(getCard(HOMURA).name === "炎神獣ホムラウルフ" && getCard(HOMURA).type === "spirit" && getCard(HOMURA).cost === 6, "HOMURA")
    assert(getCard(HAGUN).name === "猛龍将ハグンドラゴン" && getCard(HAGUN).type === "spirit" && getCard(HAGUN).cost === 8, "HAGUN")
    assert(getCard(WIZEL).name === "ボーン・ウィゼル" && getCard(WIZEL).type === "spirit" && getCard(WIZEL).cost === 2, "WIZEL")
    assert(getCard(ZUDA).name === "蛇法師ズダ" && getCard(ZUDA).type === "spirit" && getCard(ZUDA).cost === 4, "ZUDA")
    assert(getCard(MUMEI).name === "妖術師ムメイ" && getCard(MUMEI).type === "spirit" && getCard(MUMEI).cost === 6, "MUMEI")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(RED_BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(RED_BRAVE).type === "brave" && getCard(RED_BRAVE).colors.includes("red"), "RED_BRAVE")
    assert(getCard(ULT).name === "アルティメット・ゴラドン" && getCard(ULT).type === "ultimate", "ULT")
    assert(getCard(FREEZE).name === "双斧帝ゴルディアス" && getCard(FREEZE).type === "spirit", "FREEZE")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattleFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.phase = "attack"
    s.isFlashTiming = false
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
    assert(Boolean(s.isFlashTiming) && s.priorityPlayer === defenderPid, "防御側優先権のフラッシュになる")
}

console.log("=== 1. F1 動く: BSC20-001-2【覚醒】消滅（ソウルコアあり）で破壊＋2ドロー ===")
{
    const s = game("f1-byoha-soul")
    const atk = put(s, "p1", VANILLA, 1)
    const byoha = put(s, "p2", BYOHA, 2) // Lv2
    const donor = put(s, "p2", VANILLA, 0)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: donor.instanceId })
    refreshLevelAsOverrides(s)
    const oppTarget = put(s, "p1", VANILLA, 1) // BP1000 <= 4000
    enterBattleFlash(s, "p1", atk.instanceId)
    const handBefore = s.players.p2.hand.length
    const err = handleAction(s, "p2", { type: "awaken", instanceId: byoha.instanceId, fromInstanceId: donor.instanceId, count: 1 })
    assert(err === null, `覚醒が通ること: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === donor.instanceId), "移動元が消滅している")
    assert(s.players.p2.soulCore?.zone === "instance" && s.players.p2.soulCore.instanceId === byoha.instanceId, "ソウルコアがビョウハへ移った")
    assert(s.players.p1.field.spirits.length === 1, `相手BP4000以下1体が破壊される（残り${s.players.p1.field.spirits.length}）`)
    assert(s.players.p2.hand.length === handBefore + 2, `ソウルコアありで2枚ドローする（${s.players.p2.hand.length}）`)
    assert(oppTarget !== undefined, "参照確認")
}

console.log("=== 2. F1 動かない: ソウルコアなし・手動移動消滅・コスト支払い消滅・Lv1 ===")
{
    // 2a. ソウルコアなし：破壊はするが2ドローしない
    const s = game("f1-byoha-nosoul")
    const atk = put(s, "p1", VANILLA, 1)
    const byoha = put(s, "p2", BYOHA, 2)
    const donor = put(s, "p2", VANILLA, 1)
    enterBattleFlash(s, "p1", atk.instanceId)
    const err = handleAction(s, "p2", { type: "awaken", instanceId: byoha.instanceId, fromInstanceId: donor.instanceId, count: 1 })
    assert(err === null, `覚醒成功: ${err}`)
    assert(s.players.p1.field.spirits.length === 0, "相手スピリットは破壊される")
    assert(s.players.p2.hand.length === 0, "ソウルコアなしではドローしない")

    // 2b. アタックステップ中のコスト支払い消滅（覚醒以外）では発揮しない
    const s2 = game("f1-costpay")
    const atk2 = put(s2, "p1", VANILLA, 1)
    const fresh2 = put(s2, "p1", VANILLA, 1, false) // 回復状態：ムメイ召喚時では破壊されず、ビョウハが誤発火したときだけ破壊される
    put(s2, "p2", BYOHA, 2) // Lv2
    const sac2 = put(s2, "p2", VANILLA, 1) // コスト支払いで消滅させる
    s2.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s2, "p1", atk2.instanceId)
    const err2 = handleAction(s2, "p2", {
        type: "summonFromTrash",
        trashIndex: 0,
        level: 1,
        paySoulCoreFromReserve: true,
        paySources: [{ instanceId: sac2.instanceId, count: 1 }],
    })
    assert(err2 === null, `コスト支払い消滅付き召喚成功: ${err2}`)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === sac2.instanceId), "支払い元が消滅している")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === fresh2.instanceId), "コスト支払い消滅ではビョウハは破壊しない")

    // 2c. Lv1 のまま覚醒消滅では発揮しない
    const s3 = game("f1-lv1")
    const atk3 = put(s3, "p1", VANILLA, 1)
    const byoha3 = put(s3, "p2", BYOHA, 1) // Lv1、他のスピリットへ覚醒
    const other3 = put(s3, "p2", HAGUN, 1) // 覚醒先
    const donor3 = put(s3, "p2", VANILLA, 1)
    enterBattleFlash(s3, "p1", atk3.instanceId)
    const err3 = handleAction(s3, "p2", { type: "awaken", instanceId: other3.instanceId, fromInstanceId: donor3.instanceId, count: 1 })
    assert(err3 === null, `覚醒成功: ${err3}`)
    assert(byoha3.cores === 1, "ビョウハはLv1のまま")
    assert(s3.players.p1.field.spirits.length === 1, "Lv1のビョウハは発揮しない")
}

console.log("=== 3. F1 対話あり: BSC20-001-2 の破壊対象選択と再開 ===")
{
    const s = game("f1-interactive", true)
    const atk = put(s, "p1", VANILLA, 1)
    const t2 = put(s, "p1", VANILLA, 1)
    const byoha = put(s, "p2", BYOHA, 2)
    const donor = put(s, "p2", VANILLA, 0)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: donor.instanceId })
    refreshLevelAsOverrides(s)
    enterBattleFlash(s, "p1", atk.instanceId)
    const err = handleAction(s, "p2", { type: "awaken", instanceId: byoha.instanceId, fromInstanceId: donor.instanceId, count: 1 })
    assert(err === null, `覚醒成功: ${err}`)
    assert(s.pendingChoice !== null, "破壊対象の選択待ちで止まる")
    const errPick = handleAction(s, "p2", { type: "resolveChoice", instanceId: t2.instanceId })
    assert(errPick === null, `選択応答成功: ${errPick}`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === t2.instanceId), "選んだ対象が破壊される")
    assert(s.players.p2.hand.length === 2, "再開後に2枚ドローまで完了する")
}

console.log("=== 4. F1 動く／動かない: BSC20-003-3【覚醒】消滅で回復 ===")
{
    const s = game("f1-hagun-ok")
    const atk = put(s, "p1", VANILLA, 1)
    const hagun = put(s, "p2", HAGUN, 3, true) // Lv2・疲労
    const donor = put(s, "p2", VANILLA, 1)
    enterBattleFlash(s, "p1", atk.instanceId)
    const err = handleAction(s, "p2", { type: "awaken", instanceId: hagun.instanceId, fromInstanceId: donor.instanceId, count: 1 })
    assert(err === null, `覚醒成功: ${err}`)
    assert(hagun.isRested === false, "ハグンドラゴンが回復する")

    // 動かない：Lv1では回復しない
    const s2 = game("f1-hagun-lv1")
    const atk2 = put(s2, "p1", VANILLA, 1)
    const hagun2 = put(s2, "p2", HAGUN, 1, true) // Lv1・疲労
    const other2 = put(s2, "p2", BYOHA, 1)
    const donor2 = put(s2, "p2", VANILLA, 1)
    enterBattleFlash(s2, "p1", atk2.instanceId)
    const err2 = handleAction(s2, "p2", { type: "awaken", instanceId: other2.instanceId, fromInstanceId: donor2.instanceId, count: 1 })
    assert(err2 === null, `覚醒成功: ${err2}`)
    assert(hagun2.isRested === true, "Lv1のハグンドラゴンは回復しない")
}

console.log("=== 5. N1 動く: BSC20-006-1 相手アタックステップのフラッシュでトラッシュから召喚 ===")
{
    const s = game("n1-mumei-ok")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s, "p1", atk.instanceId)
    assert(trashSummonableIndices(s, "p2").includes(0), `フラッシュでトラッシュ召喚可能一覧に入る（validate=${validateTrashSummon(s, "p2", 0, { level: 1, paySoulCoreFromReserve: true })}）`)
    const aiMoves = enumerateLegalMoves(s, "p2")
    assert(aiMoves.some((m) => m.action.type === "summonFromTrash" && m.action.trashIndex === 0), "AI の flashMoves にも候補が出る")
    const err = handleAction(s, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア込みでトラッシュからフラッシュ召喚成功: ${err}`)
    assert(s.players.p2.field.spirits.some((x) => x.cardId === MUMEI), "ムメイが場に出ている")
    assert(s.players.p2.trashCards.length === 0, "トラッシュから取り除かれている")
    assert(s.players.p2.soulCore?.zone === "trash", "ソウルコアが支払いとしてトラッシュにある")
    assert(s.players.p1.field.spirits.length === 0, "召喚時効果で疲労状態のBP10000以下相手スピリットが破壊される")
    assert(s.priorityPlayer === "p1", "フラッシュ優先権が相手に移る")
}

console.log("=== 6. N1 動かない: ソウルコアなし・メインステップ・優先権なし・trashFrozen・召喚時効果の非対象 ===")
{
    // 6a. ソウルコアを含めない支払いでは召喚不可
    const s = game("n1-nosoul")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s, "p1", atk.instanceId)
    const err = handleAction(s, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1 })
    assert(err !== null, "ソウルコアを含めない支払いはエラー")

    // 6b. メインステップでは召喚不可
    const s2 = game("n1-main")
    s2.phase = "main"
    s2.players.p1.trashCards.push(MUMEI)
    assert(trashSummonableIndices(s2, "p1").length === 0, "メインステップでは一覧に出ない")
    const err2 = handleAction(s2, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err2 !== null, "メインステップでは召喚不可")

    // 6c. 優先権がない側では召喚不可
    const s3 = game("n1-noprio")
    const atk3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.trashCards.push(MUMEI)
    enterBattleFlash(s3, "p1", atk3.instanceId) // 優先権は p2
    assert(trashSummonableIndices(s3, "p1").length === 0, "優先権なしでは一覧に出ない")
    const err3 = handleAction(s3, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err3 !== null, "優先権なしでは召喚不可")

    // 6d. trashFrozen（PX19 Lv2）が効いている間は召喚不可
    const s4 = game("n1-frozen")
    const atk4 = put(s4, "p1", VANILLA, 1)
    put(s4, "p1", FREEZE, 4) // Lv2 trashFrozen
    s4.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s4, "p1", atk4.instanceId)
    assert(trashSummonableIndices(s4, "p2").length === 0, "trashFrozen 中は一覧に出ない")
    const err4 = handleAction(s4, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err4 !== null, "trashFrozen 中は召喚不可")

    // 6e. 召喚時効果は回復スピリット・疲労アルティメットを破壊しない
    const s5 = game("n1-summon-non")
    const atk5 = put(s5, "p1", ULT, 1) // 疲労アルティメット
    const fresh5 = put(s5, "p1", VANILLA, 1, false) // 回復スピリット
    s5.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s5, "p1", atk5.instanceId)
    const err5 = handleAction(s5, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err5 === null, `召喚成功: ${err5}`)
    assert(s5.players.p1.field[fieldZoneOf(atk5.cardId)].some((x) => x.instanceId === atk5.instanceId), "疲労アルティメットは破壊されない")
    assert(s5.players.p1.field.spirits.some((x) => x.instanceId === fresh5.instanceId), "回復スピリットは破壊されない")
}

console.log("=== 7. その他 u01 カード（ソウルコアありの場面）: BSC20-002・004・005 ===")
{
    // 7a. BSC20-002-1：ソウルコア支払いで相手アルティメット破壊＋手札赤ブレイヴ無償召喚
    const s = game("u01-homura")
    s.players.p1.hand.push(HOMURA, RED_BRAVE)
    put(s, "p2", ULT, 1) // BP6000 <= 10000
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err === null, `ホムラウルフ召喚成功: ${err}`)
    assert(s.players.p2.field.ultimates.length === 0, "BP10000以下の相手アルティメットを破壊")
    const braveSummoned = s.players.p1.field.spirits.some((x) => x.cardId === RED_BRAVE)
    assert(braveSummoned, "手札の赤ブレイヴを無償召喚した")

    // 7b. BSC20-004-1：ソウルコアありLv2で相手アタックステップ開始時にコア2個をリザーブへ
    const s2 = game("u01-wizel")
    const wizel = put(s2, "p2", WIZEL, 3) // Lv2
    moveSoulCore(s2.players.p2, { zone: "instance", instanceId: wizel.instanceId })
    const p1Sp = put(s2, "p1", VANILLA, 3)
    const err2 = handleAction(s2, "p1", { type: "nextPhase" })
    assert(err2 === null, `アタックステップ移行: ${err2}`)
    assert(p1Sp.cores === 1, `ソウルコアありでコア2個をリザーブへ（残り${p1Sp.cores}）`)

    // 7c. BSC20-005-2：トラッシュからコスト6（ムメイ）召喚で相手アルティメットのコアを1個残し
    const s3 = game("u01-zuda")
    const atk3 = put(s3, "p1", ULT, 4) // コア4個
    put(s3, "p2", ZUDA, 2) // Lv2
    s3.players.p2.trashCards.push(MUMEI)
    enterBattleFlash(s3, "p1", atk3.instanceId)
    const err3 = handleAction(s3, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err3 === null, `ムメイ召喚成功: ${err3}`)
    assert(atk3.cores === 1, `相手アルティメットのコアが1個だけになる（残り${atk3.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1490）")
