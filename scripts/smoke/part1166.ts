// smoke パート1166（BS24 黄 Y1：reviveOnDestroy のコスト exhaustOpponentOne・AuraCondition ownFieldHasAllNames・
// AuraCounter ownSpiritsMatching の kinds・コケトリスの【連鎖】のブロック時からバトル勝利まで運ぶ予約）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    declareBlock,
    destroySpirit,
    effectiveBp,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const WATCHEENO = "BS24-040" // ウォッチーノ（黄・コスト1）
const ASHIA = "BS24-042" // 歌姫アーシア（黄・コスト3・詩姫）
const MARIKA = "BS24-043" // 歌姫マリカ（黄・コスト4・詩姫）
const COCO = "BS24-045" // 歌姫ココ（黄・コスト5・詩姫）
const MIREFA = "BS24-048" // 歌姫ミレファ（黄・コスト8・詩姫）
const KOKETORIS = "BS24-044" // コケトリス（黄・コスト4・歌鳥）
const PENTAN = "BS24-046" // 騎士ペンタン（黄・コスト5・歌鳥・漂精）
const BEETLE = "BS01-050" // ビートビートル（緑・コスト0・バニラ）
const ROKUKEIRA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "TEST-Y01" // 歌鳥のアルティメット（偽）
const BIG = "TEST-Y02" // BP6000 のスピリット（偽）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WATCHEENO).name === "ウォッチーノ" && getCard(WATCHEENO).cost === 1, "WATCHEENOはウォッチーノ")
    assert(getCard(MARIKA).name === "歌姫マリカ" && getCard(KOKETORIS).name === "コケトリス", "黄のカード名")
    assert(getCard(BEETLE).colors[0] === "green" && getCard(BEETLE).cost === 0, "BEETLEは緑コスト0")
    assert(getCard(ROKUKEIRA).levels[0]!.bp === 1000, "ROKUKEIRAはLv1 BP1000")
    CARD_DB.set(ULT, { ...getCard(ROKUKEIRA), cardId: ULT, name: "テスト歌鳥アルティメット", type: "ultimate", colors: ["yellow"], family: ["歌鳥"], levels: [{ level: 3, cores: 1, bp: 6000 }] } as never)
    CARD_DB.set(BIG, { ...getCard(ROKUKEIRA), cardId: BIG, name: "テスト大型", levels: [{ level: 1, cores: 1, bp: 6000 }] })
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => ROKUKEIRA)
    s.players.p2.deck = Array.from({ length: 40 }, () => ROKUKEIRA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, instanceId: string): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === instanceId)

console.log("=== 1. ウォッチーノ：BP5000以下の相手を疲労させて疲労状態で残る（新部品 exhaustOpponentOne） ===")
{
    const s = game("w1")
    const me = put(s, "p1", WATCHEENO)
    const foe = put(s, "p2", ROKUKEIRA)
    destroySpirit(s, "p1", me.instanceId)
    assert(onField(s, "p1", me.instanceId) && me.isRested, "ウォッチーノは疲労状態でフィールドに残る")
    assert(foe.isRested, "BP1000の相手は疲労させられた")
}
{
    const s = game("w2")
    const me = put(s, "p1", WATCHEENO)
    put(s, "p2", BIG) // BP6000
    destroySpirit(s, "p1", me.instanceId)
    assert(!onField(s, "p1", me.instanceId), "BP5000以下の相手がいなければ払えず破壊される")
}

console.log("=== 2. 歌姫マリカ：4種の歌姫が揃った間だけ自分のアルティメットすべてをBP+10000（新部品 ownFieldHasAllNames） ===")
{
    const s = game("m1")
    put(s, "p1", ASHIA)
    put(s, "p1", MARIKA, 2)
    put(s, "p1", COCO)
    put(s, "p1", MIREFA)
    const ult = putUltimate(s, "p1", ULT)
    assert(effectiveBp(s, "p1", ult) === 16000, "アルティメットは6000+10000")
    const spirit = s.players.p1.field.spirits.find((x) => x.cardId === ASHIA)!
    assert(effectiveBp(s, "p1", spirit) === 2000, "自分のスピリットはBP+10000を受けない")
}
{
    const s = game("m2")
    put(s, "p1", ASHIA)
    put(s, "p1", MARIKA, 2)
    put(s, "p1", MIREFA) // ココがいない
    const ult = putUltimate(s, "p1", ULT)
    assert(effectiveBp(s, "p1", ult) === 6000, "3種ではBPは変わらない")
}

console.log("=== 3. 騎士ペンタン：歌鳥のスピリット/アルティメット1体につきBP+1000（新部品 ownSpiritsMatching kinds） ===")
{
    const s = game("p1")
    const pentan = put(s, "p1", PENTAN, 2) // Lv2 BP5000
    put(s, "p1", KOKETORIS) // 歌鳥
    putUltimate(s, "p1", ULT) // 歌鳥のアルティメット
    assert(effectiveBp(s, "p1", pentan) === 8000, "自身+歌鳥スピリット+歌鳥アルティメットで+3000")
}
{
    const s = game("p2")
    const pentan = put(s, "p1", PENTAN, 2)
    put(s, "p1", WATCHEENO) // 歌鳥でない
    assert(effectiveBp(s, "p1", pentan) === 6000, "歌鳥は自身だけなので+1000")
}

console.log("=== 4. コケトリス：【連鎖】[緑]をブロック時に張り、BPを比べて勝ったとき回復する（処理順：ブロック時→バトル勝利） ===")
{
    const s = game("k1")
    const blocker = put(s, "p1", KOKETORIS, 2) // Lv2 BP5000
    put(s, "p1", BEETLE) // 緑シンボル
    const attacker = put(s, "p2", ROKUKEIRA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(declareBlock(s, "p1", blocker.instanceId) === null, "ブロック宣言")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ②を閉じてバトル解決")
    assert(!onField(s, "p2", attacker.instanceId), "BP比較で相手のスピリットだけが破壊された")
    assert(!blocker.isRested, "緑シンボルがあるので【連鎖】[緑]で回復する")
}
{
    const s = game("k2")
    const blocker = put(s, "p1", KOKETORIS, 2)
    put(s, "p1", WATCHEENO) // 緑シンボル無し
    const attacker = put(s, "p2", ROKUKEIRA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(declareBlock(s, "p1", blocker.instanceId) === null, "ブロック宣言")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ②を閉じてバトル解決")
    assert(!onField(s, "p2", attacker.instanceId), "BP比較で相手のスピリットだけが破壊された")
    assert(blocker.isRested, "緑シンボルが無いので回復しない")
}

console.log("=== 5. 歌姫アーシア：詩姫が相手によって破壊されたとき1枚ドロー（消滅も同じ出来事でカバー） ===")
{
    const s = game("a1")
    const diva = put(s, "p1", ASHIA)
    const before = s.players.p1.hand.length
    destroySpirit(s, "p1", diva.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === before + 1, "相手の効果で破壊されて1枚ドロー")
}
{
    const s = game("a2")
    const diva = put(s, "p1", ASHIA)
    const before = s.players.p1.hand.length
    destroySpirit(s, "p1", diva.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p1.hand.length === before, "自分の効果での破壊ではドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1166）")
