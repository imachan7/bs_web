// smoke パート1510（BSC20_24 u21：F29 firstAttackBattle・F30 AuraCounter opponentSpirits・F31 battleLock allFlash・u21 各カードの動作）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbility, isFlashLockedFor, timedAllFlashLocked } from "../../shared/rules"
import { validateActivateAbility, validateCastMagic } from "../../server/src/logic/RuleValidator"

const WILD = "BSC22-131" // ワイルドパワー（緑・マジック・コスト2）
const THORN = "BSC22-132" // バインディングソーン（緑・マジック・コスト2）
const AURA = "BSC22-133" // パワーオーラ（緑・マジック・コスト3）
const GATHER = "BSC22-134" // ギャザーフォース（緑・マジック・コスト3）
const RELATION = "BSC22-135" // リレイションソウル（緑・マジック・コスト4）
const REVERSE = "BSC22-136" // ハンドリバース（緑・マジック・コスト5）
const FEATHER = "BSC22-137" // フェザーバリア（緑・マジック・コスト5）
const WOODS = "BSC22-138" // バインディングウッズ（緑・マジック・コスト7）
const KING = "BSC22-X03" // キングタウロス大公（緑・スピリット・コスト8）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const JAKO = "BS22-033" // ジャコウ・キャット（手札は相手の効果を受けない）
const FLASH_ACT = "BS08-030" // 武装・フラッシュ起動能力（exhaustSelf）
const BURST_FLASH = "SD06-016" // 絶甲氷盾（ライフ減少後バースト・thenPay:"flash"）
const RED_MAGIC = "BS01-114" // バスタースピア（赤・フラッシュマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WILD).name === "ワイルドパワー" && getCard(WILD).cost === 2, "BSC22-131")
    assert(getCard(THORN).name === "バインディングソーン" && getCard(THORN).cost === 2, "BSC22-132")
    assert(getCard(AURA).name === "パワーオーラ" && getCard(AURA).cost === 3, "BSC22-133")
    assert(getCard(GATHER).name === "ギャザーフォース" && getCard(GATHER).cost === 3, "BSC22-134")
    assert(getCard(RELATION).name === "リレイションソウル" && getCard(RELATION).cost === 4, "BSC22-135")
    assert(getCard(REVERSE).name === "ハンドリバース" && getCard(REVERSE).cost === 5, "BSC22-136")
    assert(getCard(FEATHER).name === "フェザーバリア" && getCard(FEATHER).cost === 5, "BSC22-137")
    assert(getCard(WOODS).name === "バインディングウッズ" && getCard(WOODS).cost === 7, "BSC22-138")
    assert(getCard(KING).name === "キングタウロス大公" && getCard(KING).type === "spirit", "BSC22-X03")
    assert(getCard(ULT).type === "ultimate" && getCard(JAKO).name === "ジャコウ・キャット", "ULT/JAKO")
    assert(getCard(FLASH_ACT).effects.some((e) => e.id === "BS08-030-e2" && e.kind === "activated" && e.timing === "flash"), "FLASH_ACT")
    assert(getCard(BURST_FLASH).name === "絶甲氷盾" && getCard(RED_MAGIC).name === "バスタースピア", "BURST/MAGIC")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && !s.pendingChoice) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass 失敗: ${err}`)
    }
}

console.log("=== 1. F29（BSC22-134）：ソウルコア払いでメイン使用→最初のアタックのバトル中は相手バースト不可、2体目では可 ===")
{
    const s = game("f29-ok")
    const a1 = put(s, "p1", VANILLA, 1)
    const a2 = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [GATHER]
    placeBurst(s, "p2", BURST_FLASH)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true })
    assert(err === null, `ギャザーフォース使用失敗: ${err}`)
    assert(s.players.p1.reserve === 8, `コスト3支払い+ボイドから1個でリザーブ8（実際: ${s.players.p1.reserve}）`)
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアを支払った")

    // 1体目のアタック：ライフ減少後でも相手バーストは発動できない
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "1体目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1体目ライフ受け")
    assert(s.players.p2.burst === BURST_FLASH, "最初のアタックのバトル中はライフ減少後バーストが発動できず伏せたまま")

    // 2体目のアタック：最初のアタック終了後はバーストが発動できる
    assert(handleAction(s, "p1", { type: "attack", instanceId: a2.instanceId }) === null, "2体目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2体目ライフ受け")
    assert(s.players.p2.burst === null, "2体目のアタックではライフ減少後バーストが発動できる")
}

console.log("=== 2. F29（BSC22-134）：ソウルコア未使用なら1体目のアタックでも相手バースト発動可 ===")
{
    const s = game("f29-nosoul")
    const a1 = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [GATHER]
    s.players.p1.soulCore = { zone: "trash" }
    placeBurst(s, "p2", BURST_FLASH)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ソウルコア無しで使用")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "1体目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(s.players.p2.burst === null, "ソウルコア未使用なので1体目のアタックでもバーストが発動する")
}

console.log("=== 3. F30（BSC22-135）：疲労相手スピリット+アルティメットでBP+追従、回復相手は数えず、アルティメットは対象外 ===")
{
    const s = game("f30-ok")
    const mine = put(s, "p1", VANILLA, 1) // BP1000
    const myUlt = put(s, "p1", ULT, 1)
    const oppSp1 = put(s, "p2", VANILLA, 1)
    const oppSp2 = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULT, 1)
    oppSp1.isRested = true
    oppUlt.isRested = true
    // oppSp2 は回復状態のまま

    s.players.p1.hand = [RELATION]
    // 場にアルティメットしかいないときは使用できない
    const sOnlyUlt = game("f30-ult-only")
    put(sOnlyUlt, "p1", ULT, 1)
    sOnlyUlt.players.p1.hand = [RELATION]
    const errUlt = validateCastMagic(sOnlyUlt, "p1", 0, undefined, undefined, false, undefined, undefined, undefined, "flash")
    assert(errUlt !== null, "対象にアルティメットは選べず、スピリットが1体もいなければ使用できない")

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: mine.instanceId, timing: "flash" })
    assert(err === null, `リレイションソウル使用失敗: ${err}`)
    assert(effectiveBp(s, "p1", mine) === 11000, `疲労相手2体(スピリット1+アルティメット1)でBP1000+10000=11000（実際: ${effectiveBp(s, "p1", mine)}）`)

    // 後から相手のスピリットが疲労すると追従して +15000 になる
    oppSp2.isRested = true
    assert(effectiveBp(s, "p1", mine) === 16000, `後から疲労で追従しBP1000+15000=16000（実際: ${effectiveBp(s, "p1", mine)}）`)
}

console.log("=== 4. F31（BSC22-X03）：対話ありでソウルコアをリザーブへ→手札耐性貫通・場フラッシュ起動・バースト後thenPay:flash すべて不可 ===")
{
    const s = game("f31-ok", true)
    const king = put(s, "p1", KING, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: king.instanceId }
    put(s, "p2", JAKO, 2) // 手札は相手の効果を受けない
    const flashAct = put(s, "p2", FLASH_ACT, 1)
    s.players.p2.hand = [RED_MAGIC]
    placeBurst(s, "p2", BURST_FLASH)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: king.instanceId }) === null, "キングタウロス大公アタック")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "対話あり：ソウルコア移動の発動確認で止まる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選択して再開")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "reserve", "ソウルコアがリザーブへ移動した")
    assert(timedAllFlashLocked(s, "p2"), "p2 に allFlash ロックが掛かっている")
    assert(isFlashLockedFor(s, "p2", "magic", true), "手札耐性（ジャコウ・キャット）があってもフラッシュ使用不可")

    // 手札のフラッシュマジックは使用不可
    const errMagic = validateCastMagic(s, "p2", 0, undefined, undefined, false, undefined, undefined, undefined, "flash")
    assert(errMagic !== null, "手札耐性があってもフラッシュマジックは拒否される")

    // 場のフラッシュ起動能力も不可（サーバー検証・共有ルール両方で不可）
    assert(activatableAbility(s, "p2", flashAct) === null, "場のフラッシュ起動能力は共有ルールで不可")
    const errAct = validateActivateAbility(s, "p2", flashAct.instanceId, "BS08-030-e2")
    assert(errAct !== null, "場のフラッシュ起動能力はサーバー検証で拒否される")

    // フラッシュ通過→ライフ受け→バースト発動は可能だが、thenPay:"flash" は封じられて確認も出ない
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "バースト発動確認は出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "絶甲氷盾バースト発動")
    assert(s.pendingChoice === null, "allFlash 中なのでバースト後の thenPay:\"flash\" は確認も出ず発揮されない")
    assert(s.players.p2.burst === null, "バースト自体は発動してトラッシュへ")
    // バトル終了後は解除される
    assert(!timedAllFlashLocked(s, "p2"), "バトル終了後は allFlash ロックが解除される")
}

console.log("=== 5. F31（BSC22-X03）：ソウルコアを払わなければ（断る）フラッシュ効果は止まらない ===")
{
    const s = game("f31-decline", true)
    const king = put(s, "p1", KING, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: king.instanceId }
    const flashAct = put(s, "p2", FLASH_ACT, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: king.instanceId }) === null, "アタック")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "発動しないを選択")
    assert(!timedAllFlashLocked(s, "p2"), "断ったのでロックされない")
    assert(activatableAbility(s, "p2", flashAct) !== null, "場のフラッシュ起動能力が使える")
}

console.log("=== 6. u21 その他のカード（BSC22-131/132/133/136/137/138/X03-e1） ===")
{
    // BSC22-131：リザーブにソウルコアありで +2000 と +3000 を重ねられる
    const s1 = game("u21-131")
    const sp1 = put(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [WILD]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: sp1.instanceId, timing: "flash" }) === null, "131使用")
    assert(effectiveBp(s1, "p1", sp1) === 6000, `131 ソウルコアありで BP1000+5000=6000（実際: ${effectiveBp(s1, "p1", sp1)}）`)

    // BSC22-132：リザーブにソウルコアありで相手疲労+自分BP+3000
    const s2 = game("u21-132")
    const own2 = put(s2, "p1", VANILLA, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [THORN]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: opp2.instanceId, timing: "flash" }) === null, "132使用")
    assert(opp2.isRested && effectiveBp(s2, "p1", own2) === 4000, "132 相手疲労+自分BP+3000")

    // BSC22-133：1枚ドロー+自分スピリット/アルティメットすべてBP+3000（後から出た個体にも）
    const s3 = game("u21-133")
    const ult3 = put(s3, "p1", ULT, 1)
    s3.players.p1.hand = [AURA]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "133使用")
    assert(s3.players.p1.hand.length === 1 && effectiveBp(s3, "p1", ult3) === 9000, "133 ドロー1+アルティメットBP+3000")
    const later3 = put(s3, "p1", VANILLA, 1)
    assert(effectiveBp(s3, "p1", later3) === 4000, "133 後から出たスピリットにもBP+3000")

    // BSC22-136：手札がこのカードだけでもソウルコア払いなら1枚ドロー（Q26151）
    const s6 = game("u21-136")
    s6.players.p1.hand = [REVERSE]
    s6.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    assert(handleAction(s6, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "136手札1枚のみ+ソウルコア払い")
    assert(s6.players.p1.hand.length === 1, `136 手札破棄0枚なので相手手札分は引かずソウルコア分の1枚だけ引く（実際: ${s6.players.p1.hand.length}）`)

    // BSC22-138：フラッシュはソウルコア無しなら使用不可、ソウルコア払いなら指定色のスピリットすべてが疲労する
    const s8 = game("u21-138")
    const sp8 = put(s8, "p2", VANILLA, 1) // 赤
    s8.players.p1.hand = [WOODS]
    s8.players.p1.soulCore = { zone: "trash" }
    const err8 = handleAction(s8, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err8 !== null, "138 フラッシュはソウルコア無しだと使用不可")
    assert(!sp8.isRested, "138 ソウルコア無しなら疲労しない")
    s8.players.p1.soulCore = { zone: "reserve" }
    const err8Ok = handleAction(s8, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err8Ok === null, `138 フラッシュソウルコア払い: ${err8Ok}`)
    assert(sp8.isRested, "138 ソウルコア払いで指定色のスピリットが疲労した")

    // BSC22-X03-e1：召喚時、自身を含む自分スピリット数ぶんコア追加（アルティメットは数えない）
    const sx = game("u21-x03-summon")
    put(sx, "p1", VANILLA, 1)
    put(sx, "p1", ULT, 1)
    sx.players.p1.hand = [KING]
    assert(handleAction(sx, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "キングタウロス大公召喚")
    const summoned = sx.players.p1.field.spirits.find((x) => x.cardId === KING)
    assert(summoned !== undefined && summoned.cores === 3, `X03 召喚時：置く1+自分スピリット2体(自身含む・アルティメット除く)=コア3（実際: ${summoned?.cores}）`)
}

console.log("=== 7. N8（BSC22-X03-e2）：ブロックした相手スピリットが破壊されると相手ライフ1個をトラッシュへ、相手アルティメットでは置かない ===")
{
    const s = game("n8-spirit")
    const king = put(s, "p1", KING, 3) // Lv2 BP12000
    const blocker = put(s, "p2", VANILLA, 1) // BP1000
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: king.instanceId }) === null, "アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "相手スピリットでブロック")
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore - 1, `相手ライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, `相手トラッシュコアが1増える（実際: ${s.players.p2.trashCores}）`)

    const sUlt = game("n8-ult")
    const kingU = put(sUlt, "p1", KING, 3) // Lv2 BP12000
    const ultBlocker = put(sUlt, "p2", ULT, 1) // Lv3 BP6000
    const lifeBeforeU = sUlt.players.p2.life
    assert(handleAction(sUlt, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sUlt, "p1", { type: "attack", instanceId: kingU.instanceId }) === null, "アタック")
    closeFlash(sUlt)
    assert(handleAction(sUlt, "p2", { type: "block", instanceId: ultBlocker.instanceId }) === null, "相手アルティメットでブロック")
    closeFlash(sUlt)
    assert(sUlt.players.p2.life === lifeBeforeU, `相手アルティメットが破壊されても相手ライフは減らない（実際: ${sUlt.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1510）")
