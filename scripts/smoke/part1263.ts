// smoke パート1263（#821：ヤツノカンゾウの与える効果が、アタック中の破壊すべてで発揮する件）
// BS14-032-e3 は onBattleLose だったため、相打ちやアタック中の効果破壊で発揮しなかった。
// 読み（2026-12-05 ユーザー確認）は「アタックしている間に破壊されたら、され方を問わず発揮」。
// onDestroy＋condition selfWasAttacker に変えた。アタックしていないときの破壊では発揮しない
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const YATSU = "BS14-032" // ヤツノカンゾウ（Lv2で【暴風】持ちに『このスピリットのアタック時』破壊されたときの誘発を与える）
const GAROU = "BS07-X26" // 剣王獣ビャク・ガロウ（Lv1でBP7000。相打ちの相手役）
const COCKATRICE = "BS07-027" // 突風侯爵コカトリーフ（Lv2でBP8000。BP負けの相手役）
const GABU = "BS06-028" // ガブノハシ（【暴風】持ち・Lv1でBP1000。アタックしていない破壊の被害者役）
const MEGALON = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000）
const FLAME = "BS03-120" // フレイムサイクロン（フラッシュ・BP5000以下のスピリット1体を破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YATSU).name === "ヤツノカンゾウ" && getCard(YATSU).type === "spirit", "BS14-032はヤツノカンゾウ")
    assert(getCard(GAROU).name === "剣王獣ビャク・ガロウ" && getCard(COCKATRICE).name === "突風侯爵コカトリーフ", "BS07-X26はビャク・ガロウ、BS07-027はコカトリーフ")
    assert(getCard(GABU).name === "ガブノハシ" && getCard(FLAME).name === "フレイムサイクロン" && getCard(FLAME).type === "magic", "BS06-028はガブノハシ、BS03-120はフレイムサイクロン（マジック）")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

// 相手（p2）のターンに切り替えてアタックステップまで進める
function toOpponentAttack(s: GameState): void {
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "nextPhase" })
}

console.log("=== 1. BS14-032-e3（相打ちで破壊→疲労させた相手のスピリットが手札に戻る） ===")
{
    const s = game("b821-yatsu-mutual")
    s.players.p2.hand = []
    const yatsu = put(s, "p1", YATSU, 3)
    const blocker = put(s, "p2", GAROU, 1)
    const roku = put(s, "p2", VANILLA, 1)
    const megalon = put(s, "p2", MEGALON, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: yatsu.instanceId })
    assert(err === null, "ヤツノカンゾウでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "ビャク・ガロウでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(yatsu), "ヤツノカンゾウは相打ちで破壊される")
    assert(!s.players.p2.field.spirits.includes(blocker), "ビャク・ガロウも相打ちで破壊される")
    assert(s.players.p2.hand.includes(VANILLA), "【暴風】で疲労させたロクケラトプスが手札に戻る")
    assert(s.players.p2.hand.includes(MEGALON), "【暴風】で疲労させたメガロンが手札に戻る")
    assert(!s.players.p2.field.spirits.includes(roku) && !s.players.p2.field.spirits.includes(megalon), "戻った2体はフィールドにいない")
}

console.log("=== 2. BS14-032-e3（BP比べで負けて破壊→戻る。onBattleLose からの移行確認） ===")
{
    const s = game("b821-yatsu-lose")
    s.players.p2.hand = []
    const yatsu = put(s, "p1", YATSU, 3)
    const blocker = put(s, "p2", COCKATRICE, 3)
    const roku = put(s, "p2", VANILLA, 1)
    const megalon = put(s, "p2", MEGALON, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: yatsu.instanceId })
    assert(err === null, "ヤツノカンゾウでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "コカトリーフでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(yatsu), "ヤツノカンゾウはBP負けで破壊される")
    assert(s.players.p2.field.spirits.includes(blocker), "コカトリーフはフィールドに残る")
    assert(s.players.p2.hand.includes(VANILLA), "【暴風】で疲労させたロクケラトプスが手札に戻る")
    assert(s.players.p2.hand.includes(MEGALON), "【暴風】で疲労させたメガロンが手札に戻る")
}

console.log("=== 3. BS14-032-e3（ブロックして破壊→戻らない） ===")
{
    const s = game("b821-yatsu-block")
    s.players.p2.hand = []
    const yatsu = put(s, "p1", YATSU, 3)
    const attacker = put(s, "p2", COCKATRICE, 3)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がコカトリーフでアタックできる")
    const blockErr = declareBlock(s, "p1", yatsu.instanceId)
    assert(blockErr === null, "ヤツノカンゾウでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(yatsu), "ヤツノカンゾウはブロックして破壊される")
    assert(s.players.p2.field.spirits.includes(attacker), "コカトリーフはフィールドに残る")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VANILLA, "ブロックしての破壊では何も手札に戻らない（手札はターン開始のドロー1枚だけ）")
}

console.log("=== 4. BS14-032-e3（ガブノハシが【暴風】を使ったあと、別のスピリットのアタック中に破壊→戻らない） ===")
{
    const s = game("b821-yatsu-not-attacking")
    put(s, "p1", YATSU, 3)
    const gabu = put(s, "p1", GABU, 3)
    const attacker = put(s, "p1", MEGALON, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    const target = put(s, "p2", MEGALON, 1)
    s.players.p2.hand = [FLAME]
    act(s, "p1", { type: "nextPhase" })
    // 1. ガブノハシでアタックする。ブロックされて【暴風】が発揮し、相手のメガロンを疲労させる。
    //    【暴風】は「ブロックされたとき」の効果なので、ブロックなしでは疲労させられない。
    //    BP比べに勝ってガブノハシは場に残る
    const err1 = act(s, "p1", { type: "attack", instanceId: gabu.instanceId })
    assert(err1 === null, "ガブノハシでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "ロクケラトプスでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(blocker), "ロクケラトプスはBP負けで破壊される")
    assert(target.isRested === true, "【暴風】で相手のメガロンが疲労する")
    assert(s.players.p1.field.spirits.includes(gabu), "ガブノハシはBP比べに勝って場に残る")
    // 2. 同じアタックステップでメガロンでアタックする
    const err2 = act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(err2 === null, "同じアタックステップでメガロンでもアタックできる")
    // 3. そのアタック中に相手がフレイムサイクロンでガブノハシを破壊する
    const castErr = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: gabu.instanceId })
    assert(castErr === null, "相手がフラッシュでフレイムサイクロンを使える")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(gabu), "ガブノハシは相手の効果で破壊される")
    assert(s.players.p2.field.spirits.includes(target), "疲労させた相手のメガロンは手札に戻らずフィールドに残る")
    assert(target.isRested === true, "疲労させた相手のメガロンは疲労したまま")
    assert(s.players.p2.hand.length === 0, "アタックしていないスピリットの破壊では何も手札に戻らない")
    const lifeErr = takeLifeAndResolve(s, "p2")
    assert(lifeErr === null, "相手はメガロンのアタックをライフで受ける")
    assert(s.players.p2.life === 4, "相手のライフが1減る")
}

console.log("すべてのチェックに合格しました 🎉（part1263）")
