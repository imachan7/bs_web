// smoke パート1489（PROMO15 u09：F14 ownNexusExhaustedの強襲個体・blockCost合算＆ソウルコア／N3 magicSoulCoreOnlyGrant＆余分コスト／F13 PX15-02）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { exhaustNexus } from "../../server/src/logic/state/exhaust"
import { validateBlock, validateCastMagic } from "../../server/src/logic/RuleValidator"
import { destroySpirit } from "../../server/src/logic/removal"
import { timedContentsOn } from "../../shared/rules"

const PX01 = "PX15-01" // 戦国大帝 荒駆参陀亜（青・スピリット・コスト6）
const PX02 = "PX15-02" // 戦国槍神 空華琉・彫雲（白・スピリット・コスト7）
const PX03 = "PX15-03" // 巨蟹忍者 喜屋武鎖亜怒（緑・スピリット・コスト6）
const PX04 = "PX15-04" // 戦国魔将 泥須斗露皇土（紫・スピリット・コスト7）
const PX05 = "PX15-05" // 美嘉芙羽在局（黄・スピリット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス・コスト6）
const MAGIC = "BS01-128" // カオスドロー（紫・マジック・コスト5）
const SURCHARGE_NEXUS = "BS02-086" // 螺旋の塔（黄・ネクサス・相手マジック1コスト余分）
const BURST_MAGIC = "BS14-091" // 双光気弾（赤・マジック・コスト3・バースト thenPay:"flash"）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PX01).name === "戦国大帝 荒駆参陀亜" && getCard(PX01).type === "spirit", "PX01は戦国大帝 荒駆参陀亜")
    assert(getCard(PX02).name === "戦国槍神 空華琉・彫雲" && getCard(PX02).type === "spirit", "PX02は戦国槍神 空華琉・彫雲")
    assert(getCard(PX03).name === "巨蟹忍者 喜屋武鎖亜怒" && getCard(PX03).type === "spirit", "PX03は巨蟹忍者 喜屋武鎖亜怒")
    assert(getCard(PX04).name === "戦国魔将 泥須斗露皇土" && getCard(PX04).type === "spirit", "PX04は戦国魔将 泥須斗露皇土")
    assert(getCard(PX05).name === "美嘉芙羽在局" && getCard(PX05).type === "spirit", "PX05は美嘉芙羽在局")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(NEXUS).name === "古龍の縄張り" && getCard(NEXUS).type === "nexus", "NEXUSは古龍の縄張り")
    assert(getCard(MAGIC).name === "カオスドロー" && getCard(MAGIC).type === "magic" && getCard(MAGIC).cost === 5, "MAGICはカオスドロー")
    assert(getCard(SURCHARGE_NEXUS).name === "螺旋の塔" && getCard(SURCHARGE_NEXUS).type === "nexus", "SURCHARGE_NEXUSは螺旋の塔")
    assert(getCard(BURST_MAGIC).name === "双光気弾" && getCard(BURST_MAGIC).type === "magic", "BURST_MAGICは双光気弾")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット・ドラグサウルス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulZone(s: GameState, pid: PlayerId): string | null {
    return s.players[pid].soulCore?.zone ?? null
}

function passBothFlash(s: GameState): void {
    handleAction(s, s.priorityPlayer, { type: "pass" })
    handleAction(s, s.priorityPlayer, { type: "pass" })
}

console.log("=== 1. F14 動く場面: スピリットの強襲でソウルコア付きネクサス疲労→リザーブ3個（ソウルコア込み）でブロック ===")
{
    const s = game("f14-basic")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const atk = putSpirit(s, "p1", PX01, 2) // Lv2
    const nx = putNexus(s, "p1", NEXUS, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: nx.instanceId }
    const blk = putSpirit(s, "p2", VANILLA, 1)

    // 相手リザーブを通常1＋ソウルコア1＝計2個にするとブロック不可
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 0

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(nx.isRested === true, "強襲でネクサスが疲労する")
    assert(atk.isRested === false, "強襲でアタッカーが回復する")
    passBothFlash(s)

    const err2 = validateBlock(s, "p2", blk.instanceId)
    assert(err2 !== null, "リザーブ2個（通常1+ソウルコア1）ではブロックできない")

    // リザーブを通常2＋ソウルコア1＝計3個にするとソウルコアごとトラッシュへ置いてブロックできる
    s.players.p2.reserve = 3
    s.players.p2.soulCore = { zone: "reserve" }
    const err3 = validateBlock(s, "p2", blk.instanceId)
    assert(err3 === null, "リザーブ3個（通常2+ソウルコア1）ならブロックできる")
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(blockErr === null, "ブロック宣言が通る")
    assert(s.players.p2.reserve === 0, "リザーブ3個すべて支払われる")
    assert(s.players.p2.trashCores === 3, "トラッシュにコア3個が置かれる")
    assert(soulZone(s, "p2") === "trash", "リザーブのソウルコアもトラッシュへ移る")
}

console.log("=== 2. F14 重複加算: 同じアタックで2回発火したら合計6個必要 ===")
{
    const s = game("f14-stack")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const atk = putSpirit(s, "p1", PX01, 2) // Lv2（1体目）
    putSpirit(s, "p1", PX01, 2) // Lv2（2体目：同じ疲労で2回発火し blockCost 3 が2件付く）
    const nx = putNexus(s, "p1", NEXUS, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: nx.instanceId }
    const blk = putSpirit(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)

    s.players.p2.reserve = 5
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 0
    assert(validateBlock(s, "p2", blk.instanceId) !== null, "2回重なったときはリザーブ5個ではブロックできない")

    s.players.p2.reserve = 6
    assert(validateBlock(s, "p2", blk.instanceId) === null, "2回重なったときはリザーブ6個ならブロックできる")
    handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === 6, "6個すべてトラッシュへ支払われる")
}

console.log("=== 3. F14 動かない場面: アルティメットの強襲／ソウルコア無しネクサスの強襲では付かない ===")
{
    // (a) アルティメットの強襲由来では発揮しない
    const s1 = game("f14-ult")
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    putSpirit(s1, "p1", PX01, 2) // Lv2
    const ult = createInstance(ULTIMATE, s1.turn, 3)
    s1.players.p1.field.ultimates.push(ult)
    const nx1 = putNexus(s1, "p1", NEXUS, 1)
    s1.players.p1.soulCore = { zone: "instance", instanceId: nx1.instanceId }
    refreshLevelAsOverrides(s1)

    exhaustNexus(s1, "p1", nx1, { kind: "cost", actorPid: "p1", sourceType: "ultimate", sourceInstanceId: ult.instanceId, kyoshu: true })
    assert(timedContentsOn(s1, ult).length === 0, "アルティメットの強襲では blockCost が付かない")

    // (b) ソウルコアの無いネクサスの強襲疲労では発揮しない
    const s2 = game("f14-no-soul")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    const atk2 = putSpirit(s2, "p1", PX01, 2)
    putNexus(s2, "p1", NEXUS, 1)
    s2.players.p1.soulCore = { zone: "reserve" } // ネクサスにソウルコアが無い
    const blk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.reserve = 0

    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    passBothFlash(s2)
    assert(validateBlock(s2, "p2", blk2.instanceId) === null, "ソウルコア無しネクサスの疲労では blockCost が付かず0コアでブロック可能")
}

console.log("=== 4. N3 動く場面: 美嘉芙羽在局がいる間、リザーブ／自スピリットのソウルコア1個でコスト5マジック使用 ===")
{
    // (a) リザーブのソウルコア1個だけ
    const s1 = game("n3-reserve")
    s1.phase = "main"
    s1.turnPlayer = "p1"
    putSpirit(s1, "p1", PX05, 1) // Lv1
    s1.players.p1.hand = [MAGIC]
    s1.players.p1.reserve = 1
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.players.p1.trashCores = 0

    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main", useSoulCoreOnly: true })
    assert(err1 === null, "リザーブのソウルコア1個だけでコスト5マジックを使用できる")
    assert(s1.players.p1.reserve === 0, "リザーブのソウルコアが消費される")
    assert(soulZone(s1, "p1") === "trash", "支払ったソウルコアがトラッシュへ移る")

    // (b) 自スピリット上のソウルコア1個だけ（維持コア割れで消滅）
    const s2 = game("n3-field")
    s2.phase = "main"
    s2.turnPlayer = "p1"
    putSpirit(s2, "p1", PX05, 1)
    const carrier = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [MAGIC]
    s2.players.p1.reserve = 0
    s2.players.p1.soulCore = { zone: "instance", instanceId: carrier.instanceId }
    s2.players.p1.trashCores = 0

    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main", useSoulCoreOnly: true })
    assert(err2 === null, "自スピリット上のソウルコア1個だけでコスト5マジックを使用できる")
    assert(soulZone(s2, "p1") === "trash", "自スピリット上のソウルコアがトラッシュへ移る")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "ソウルコアを払って0個になったスピリットは消滅する")
}

console.log("=== 5. N3 余分コスト: ソウルコア1個＋余分コスト1個は別に払う ===")
{
    const s = game("n3-surcharge")
    s.phase = "attack"
    s.turnPlayer = "p2" // 相手のアタックステップに螺旋の塔が効く
    putSpirit(s, "p2", VANILLA, 1)
    putNexus(s, "p2", SURCHARGE_NEXUS, 0) // Lv1: 相手はマジック使用時1コスト余分
    putSpirit(s, "p1", PX05, 1)
    const target = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [MAGIC]
    s.players.p1.trashCores = 0

    // 相手アタック宣言→フラッシュ①で p1（防御側）に優先権
    handleAction(s, "p2", { type: "attack", instanceId: s.players.p2.field.spirits[0]!.instanceId })
    assert(s.priorityPlayer === "p1", "フラッシュ優先権が p1 にある")

    // リザーブがソウルコア1個だけだと余分コスト1が払えず不可
    s.players.p1.reserve = 1
    s.players.p1.soulCore = { zone: "reserve" }
    assert(
        validateCastMagic(s, "p1", 0, target.instanceId, undefined, undefined, undefined, undefined, true, "flash") !== null,
        "余分コスト1が払えないときはソウルコア1個だけでは使用不可",
    )

    // リザーブが通常1＋ソウルコア1＝計2個なら使用でき、両方トラッシュへ
    s.players.p1.reserve = 2
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: target.instanceId, useSoulCoreOnly: true })
    assert(err === null, "ソウルコア1個＋余分コスト1個（通常コア）で使用できる")
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 2, "ソウルコア1個と余分コスト1個がトラッシュへ移る")
    assert(soulZone(s, "p1") === "trash", "ソウルコアはトラッシュにある")
}

console.log("=== 6. N3 動かない場面: トラッシュのソウルコア／美嘉芙羽在局不在／バーストの thenPay ===")
{
    // (a) トラッシュのソウルコアは使えない
    const s1 = game("n3-trash")
    s1.phase = "main"
    s1.turnPlayer = "p1"
    putSpirit(s1, "p1", PX05, 1)
    s1.players.p1.hand = [MAGIC]
    s1.players.p1.reserve = 0
    s1.players.p1.trashCores = 1
    s1.players.p1.soulCore = { zone: "trash" }
    assert(validateCastMagic(s1, "p1", 0, undefined, undefined, undefined, undefined, undefined, true, "main") !== null, "トラッシュのソウルコアでは使用不可")

    // (b) 美嘉芙羽在局が場にいないときは使えない
    const s2 = game("n3-absent")
    s2.phase = "main"
    s2.turnPlayer = "p1"
    s2.players.p1.hand = [MAGIC]
    s2.players.p1.reserve = 1
    s2.players.p1.soulCore = { zone: "reserve" }
    assert(validateCastMagic(s2, "p1", 0, undefined, undefined, undefined, undefined, undefined, true, "main") !== null, "美嘉芙羽在局がいなければ通常マジックをソウルコア1個では使用不可")

    // (c) バーストの thenPay では効かない（双光気弾はコスト3、リザーブがソウルコア1個だけではフラッシュ効果を使えない）
    const s3 = game("n3-burst", true)
    s3.phase = "main"
    s3.turnPlayer = "p2"
    putSpirit(s3, "p1", PX05, 1)
    const victim = putSpirit(s3, "p1", VANILLA, 1)
    putNexus(s3, "p2", NEXUS, 0) // フラッシュ効果の破壊対象
    s3.players.p1.burst = BURST_MAGIC
    s3.players.p1.reserve = 1
    s3.players.p1.soulCore = { zone: "reserve" }
    // 相手のスピリット効果で victim を破壊してバースト誘発
    destroySpirit(s3, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    // バースト発動確認が立ったら発動を選ぶ
    assert(s3.pendingChoice !== null, "バースト発動の確認が立つ")
    handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! })
    // 2枚ドロー後、thenPay の確認はコスト3が払えないため立たず、相手ネクサスも残る
    assert(s3.players.p1.hand.length >= 2, "バーストの2枚ドローは解決される")
    assert(s3.players.p2.field.nexuses.length === 1, "バーストの thenPay には magicSoulCoreOnlyGrant が効かずフラッシュ効果は払えない")
    assert(soulZone(s3, "p1") === "reserve", "ソウルコアは消費されていない")
}

console.log("=== 7. F13 (PX15-02): 別スピリットのソウルコアでマジック無効（対話あり）／リザーブのソウルコアは不可 ===")
{
    // (a) 動く場面：別スピリットのソウルコアで無効化
    const s1 = game("f13-ok", true)
    s1.phase = "main"
    s1.turnPlayer = "p1"
    putSpirit(s1, "p2", PX02, 2) // Lv2
    const ally = putSpirit(s1, "p2", VANILLA, 2)
    s1.players.p2.soulCore = { zone: "instance", instanceId: ally.instanceId }
    s1.players.p1.hand = [MAGIC]
    const handBefore = s1.players.p1.hand.length

    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.pendingChoice !== null && s1.pendingChoice.magicNegate !== undefined, "PX15-02 の無効化確認が立つ")
    handleAction(s1, "p2", { type: "resolveChoice", option: "無効にする" })
    assert(soulZone(s1, "p2") === "trash", "別スピリットのソウルコアがトラッシュへ移る")
    assert(s1.players.p1.hand.length === handBefore - 1, "マジック効果が無効になりドローしない")

    // (b) 動かない場面：リザーブのソウルコアでは無効にできない
    const s2 = game("f13-reserve", true)
    s2.phase = "main"
    s2.turnPlayer = "p1"
    putSpirit(s2, "p2", PX02, 2) // Lv2
    s2.players.p2.soulCore = { zone: "reserve" }
    s2.players.p1.hand = [MAGIC]

    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.pendingChoice === null, "リザーブのソウルコアでは PX15-02 の無効化確認は立たない")
}

console.log("すべてのチェックに合格しました 🎉（part1489）")
