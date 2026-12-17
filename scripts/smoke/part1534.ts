// smoke パート1534（BSC20_24 u12：F19 hasCantBlock＋negateOwnBlockConstraintForPid、F20 reviveOnDestroy.condition.ownLifeAtMost）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { cantBlockReason } from "../../shared/rules"

const BURST_FIRE = "BSC22-119" // バーストファイア（赤・マジック・コスト4）
const SIEGFRIED = "BSC22-X01" // 龍皇ジークフリード（赤・スピリット・コスト6）
const TERANO = "BS01-003" // テラノセイバー（Lv1: cantBlock）
const LIZARD = "BS01-018" // リザードマン（Lv1-3: cantBlockLowerBp）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULTIMATE = "SD24-008" // 剣将スティオン（アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BURST_FIRE).name === "バーストファイア" && getCard(BURST_FIRE).type === "magic", "BURST_FIREはバーストファイア")
    assert(getCard(SIEGFRIED).name === "龍皇ジークフリード" && getCard(SIEGFRIED).type === "spirit", "SIEGFRIEDは龍皇ジークフリード")
    assert(getCard(TERANO).name === "テラノセイバー" && getCard(TERANO).type === "spirit", "TERANOはテラノセイバー")
    assert(getCard(LIZARD).name === "リザードマン" && getCard(LIZARD).type === "spirit", "LIZARDはリザードマン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ULTIMATE).name === "剣将スティオン" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEは剣将スティオン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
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
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterOpponentAttackFlash(s: GameState, attackerCardId = VANILLA): ReturnType<typeof createInstance> {
    // p1 のアタックステップにして p1 がアタック、防御側 p2 にフラッシュ権を渡す
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.priorityPlayer = "p1"
    const atk = put(s, "p1", attackerCardId, 1)
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1がアタック宣言")
    assert(s.isFlashTiming && (s.priorityPlayer as PlayerId) === "p2", "防御側p2にフラッシュ優先権")
    return atk
}

console.log("=== 1. F19 動く場面①：cantBlock / cantBlockLowerBp / 期間つきcantBlock を回復・無効化し、後から出た個体もブロック可能 ===")
{
    const s = game("f19-move1")
    const terano = put(s, "p2", TERANO, 1) // Lv1: cantBlock
    const lizard = put(s, "p2", LIZARD, 1) // Lv1 BP3000: cantBlockLowerBp（相手BP1000をブロック不可）
    const timedBlocked = put(s, "p2", VANILLA, 1)
    const plainRested = put(s, "p2", VANILLA, 1)
    terano.isRested = true
    lizard.isRested = true
    timedBlocked.isRested = true
    plainRested.isRested = true
    // 期間つき効果で timedBlocked に cantBlock を付与
    s.timedEffects.push({
        content: [{ type: "cantBlock" }],
        target: { kind: "instance", instanceId: timedBlocked.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    const atk = enterOpponentAttackFlash(s)
    // 使用前：いずれもブロック不可
    assert(cantBlockReason(s, "p2", terano, "p1", atk, { ignoreRested: true }) !== null, "使用前：teranoはcantBlock")
    assert(cantBlockReason(s, "p2", lizard, "p1", atk, { ignoreRested: true }) !== null, "使用前：lizardはcantBlockLowerBp")
    assert(cantBlockReason(s, "p2", timedBlocked, "p1", atk, { ignoreRested: true }) !== null, "使用前：timedBlockedは期間つきcantBlock")

    s.players.p2.hand = [BURST_FIRE]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手のアタックステップにバーストファイアを使用")

    // 『ブロックできない』持ちの3体は回復し、普通の疲労スピリットは回復しない
    assert(!terano.isRested, "cantBlock持ちのteranoが回復")
    assert(!lizard.isRested, "cantBlockLowerBp持ちのlizardが回復")
    assert(!timedBlocked.isRested, "期間つきcantBlock持ちのtimedBlockedが回復")
    assert(plainRested.isRested, "『ブロックできない』を持たないスピリットは回復しない")

    // 無効化により3体ともブロック可能、後から場に出たcantBlock持ちもこのターンはブロック可能
    assert(cantBlockReason(s, "p2", terano, "p1", atk) === null, "使用後：teranoがブロック可能")
    assert(cantBlockReason(s, "p2", lizard, "p1", atk) === null, "使用後：lizardがブロック可能")
    assert(cantBlockReason(s, "p2", timedBlocked, "p1", atk) === null, "使用後：timedBlocked（期間つきcantBlock）もブロック可能")
    const summonedLater = put(s, "p2", TERANO, 1)
    assert(cantBlockReason(s, "p2", summonedLater, "p1", atk) === null, "後から出たcantBlock持ちもこのターンはブロック可能")

    // 実際にブロックが成立する
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p2", { type: "block", instanceId: timedBlocked.instanceId }) === null, "期間つきcantBlockを無効化してブロック成立")

    // ターン終了後は無効化が切れる
    endTurn(s)
    assert(cantBlockReason(s, "p2", summonedLater, "p1", atk) !== null, "ターン終了後はcantBlockが復活する")
}

console.log("=== 2. F19 動く場面②：回復対象が0体でも無効化だけのために使用できる ===")
{
    const s = game("f19-move2")
    const atk = enterOpponentAttackFlash(s)
    s.players.p2.hand = [BURST_FIRE]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "対象0体でもバーストファイアを使用できる")
    const later = put(s, "p2", TERANO, 1)
    assert(cantBlockReason(s, "p2", later, "p1", atk) === null, "対象0体使用でも後から出たcantBlock持ちがブロック可能")
}

console.log("=== 3. F19 動かない場面①：自分のアタックステップ・メインステップでは使用できない ===")
{
    const s = game("f19-block1")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.priorityPlayer = "p1"
    s.players.p1.hand = [BURST_FIRE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "自分のメインステップでは使用できない")

    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パスでp1にフラッシュ権")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "自分のアタックステップでは使用できない")
}

console.log("=== 4. F19 動かない場面②：自分のアルティメットには無効化も回復も効かない ===")
{
    const s = game("f19-block2")
    const ult = put(s, "p2", ULTIMATE, 3)
    ult.isRested = true
    s.timedEffects.push({
        content: [{ type: "cantBlock" }],
        target: { kind: "instance", instanceId: ult.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    const atk = enterOpponentAttackFlash(s, SIEGFRIED)
    s.players.p2.hand = [BURST_FIRE]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "バーストファイアを使用")
    assert(ult.isRested, "自分のアルティメットは回復しない")
    assert(cantBlockReason(s, "p2", ult, "p1", atk, { ignoreRested: true }) !== null, "自分のアルティメットのcantBlockは無効化されない")
}

console.log("=== 5. F20 動く場面：ライフ5・ソウルコア最高Lv扱いのBSC22-X01が相手の効果で破壊され、ライフ+2して疲労のまま残る ===")
{
    const s = game("f20-move")
    s.players.p1.life = 5
    const sieg = put(s, "p1", SIEGFRIED, 1) // コア1＋ソウルコア（維持コア1の中にソウルコア）
    s.players.p1.soulCore = { zone: "instance", instanceId: sieg.instanceId }
    sieg.isRested = true
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", sieg) === 10000, "ソウルコアにより最高Lv3（BP10000）扱い")

    destroySpirit(s, "p1", sieg.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sieg.instanceId), "ライフ5以下で相手破壊時にフィールドに残る")
    assert(sieg.isRested, "同じ状態（疲労）のまま残る")
    assert(s.players.p1.life === 7, `ボイドからコア2個をライフに置く（期待7、実際${s.players.p1.life}）`)
}

console.log("=== 6. F20 動かない場面①：ライフ6では残らずトラッシュへ行きライフも増えない ===")
{
    const s = game("f20-block1")
    s.players.p1.life = 6
    const sieg = put(s, "p1", SIEGFRIED, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: sieg.instanceId }
    refreshLevelAsOverrides(s)

    destroySpirit(s, "p1", sieg.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sieg.instanceId), "ライフ6では破壊されて場から離れる")
    assert(s.players.p1.trashCards.includes(SIEGFRIED), "トラッシュへ行く")
    assert(s.players.p1.life === 6, "ライフは増えない")
}

console.log("=== 7. F20 動かない場面②：自分の効果による破壊・Lv3未満では残らない ===")
{
    const s = game("f20-block2")
    s.players.p1.life = 5
    const sieg = put(s, "p1", SIEGFRIED, 5) // 素でLv3
    destroySpirit(s, "p1", sieg.instanceId, "destroy", { sourcePid: "p1" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sieg.instanceId), "自分の効果による破壊では残らない")
    assert(s.players.p1.life === 5, "自分の効果による破壊ではライフが増えない")

    const s2 = game("f20-block3")
    s2.players.p1.life = 5
    const siegLv1 = put(s2, "p1", SIEGFRIED, 1) // ソウルコアなし・Lv1
    destroySpirit(s2, "p1", siegLv1.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === siegLv1.instanceId), "ソウルコアなしLv1では残らない")
    assert(s2.players.p1.life === 5, "Lv1ではライフが増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1534）")
