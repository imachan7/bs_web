// smoke パート1155（BS24緑 G2：期間つきblockRequiresCount・ownDrew・減ったライフ数。docs/design/BS24_PLAN_green.md 066-2・088-2・090-2）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    draw,
    getCard,
    act,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
    timedHas,
    endTurn,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const GEO = "BS24-066" // アルティメット・ジオ（緑・コスト5）
const SPEARS = "BS24-088" // 万本槍の古戦場（紫白ネクサス・コスト6）
const FRUITS = "BS24-090" // 命の果実群生地（緑ネクサス・コスト4）
const BEHEMOS = "BS24-029" // 千年獣ベヒモス・シダー（緑黄・コスト9・シンボル2つ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GEO).name === "アルティメット・ジオ" && getCard(GEO).type === "ultimate" && getCard(GEO).cost === 5, "GEOはコスト5のアルティメット")
    assert(getCard(SPEARS).name === "万本槍の古戦場" && getCard(SPEARS).type === "nexus", "SPEARSはネクサス")
    assert(getCard(FRUITS).name === "命の果実群生地" && getCard(FRUITS).type === "nexus", "FRUITSはネクサス")
    assert(getCard(BEHEMOS).cost === 9 && getCard(BEHEMOS).symbol.length === 2, "BEHEMOSはコスト9・シンボル2つ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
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
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS24-066 Uトリガーヒットで「このアタックの間」スピリット3体ブロックが必須になる ===")
{
    const s = game("case1")
    const geo = put(s, "p1", GEO, 1) // Lv3
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    const c = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: geo.instanceId }) === null, "アタック宣言できる")
    // 相手のデッキ1枚目はコスト1（VANILLA）なのでヒット
    assert(timedHas(s, geo, "blockRequiresCount"), "ヒットで期間つきblockRequiresCountが付く")
    assert(declareBlock(s, "p2", a.instanceId) === null, "1体目のブロック宣言は貯まる")
    assert((s.battle?.pendingBlockerIds ?? []).length === 1, "まだバトルは始まらない")
    assert(declareBlock(s, "p2", b.instanceId) === null, "2体目のブロック宣言も貯まる")
    assert((s.battle?.pendingBlockerIds ?? []).length === 2, "2体ではバトルは始まらない")
    assert(declareBlock(s, "p2", c.instanceId) === null, "3体目でブロック成立")
    assert(s.battle?.blockerInstanceId !== undefined, "3体でバトルが成立する")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" }) // フラッシュ②を閉じてバトルを解決させる
    assert(!timedHas(s, geo, "blockRequiresCount"), "バトルが終われば期間つき効果は消える")
}

console.log("=== 2. BS24-066 ヒットしなければ（コスト5以上を置く）ブロック体数は変わらない ===")
{
    const s = game("case2")
    const geo = put(s, "p1", GEO, 1)
    const a = put(s, "p2", VANILLA, 1)
    s.players.p2.deck[0] = BEHEMOS // コスト9＝ヒットしない
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: geo.instanceId }) === null, "アタック宣言できる")
    assert(!timedHas(s, geo, "blockRequiresCount"), "ヒットしなければ期間つき効果は付かない")
    assert(declareBlock(s, "p2", a.instanceId) === null, "1体でブロックできる")
    assert(s.battle?.blockerInstanceId === a.instanceId, "1体でバトルが成立する")
}

console.log("=== 3. BS24-088 自分のアタックステップに自分がドローしたら相手のスピリットのコア1個がリザーブへ ===")
{
    const s = game("case3")
    putNexus(s, "p1", SPEARS, 2) // Lv2
    const enemy = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" }) // アタックステップ
    const handBefore = s.players.p1.hand.length
    draw(s, "p1", 1)
    assert(s.players.p1.hand.length === handBefore + 1, "ドローしている")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "コア1個の相手スピリットは消滅する")
    assert(s.players.p2.reserve === 11, "取り除いたコアは相手のリザーブへ")
}

console.log("=== 4. BS24-088 Lv1ではドローしてもコアを取り除かない ===")
{
    const s = game("case4")
    putNexus(s, "p1", SPEARS, 0) // Lv1
    const enemy = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    draw(s, "p1", 1)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "Lv1では相手スピリットは消滅しない")
    assert(s.players.p2.reserve === 10, "Lv1ではコアは動かない")
}

console.log("=== 5. BS24-090 ダブルシンボルで2つ減れば2枚引く ===")
{
    const s = game("case5")
    const behemos = put(s, "p1", BEHEMOS, 1) // Lv1・シンボル緑黄の2つ
    putNexus(s, "p2", FRUITS, 2) // Lv2
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: behemos.instanceId }) === null, "アタック宣言できる")
    const handBefore = s.players.p2.hand.length
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受けられる")
    assert(s.players.p2.life === 3, "ライフは2つ減る")
    assert(s.players.p2.hand.length === handBefore + 2, "減ったライフ2つにつき2枚引く")
}

console.log("=== 6. BS24-090 Lv1では減っても引かない ===")
{
    const s = game("case6")
    const behemos = put(s, "p1", BEHEMOS, 1)
    putNexus(s, "p2", FRUITS, 0) // Lv1
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: behemos.instanceId }) === null, "アタック宣言できる")
    const handBefore = s.players.p2.hand.length
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受けられる")
    assert(s.players.p2.life === 3, "ライフは2つ減る")
    assert(s.players.p2.hand.length === handBefore, "Lv1では引かない")
}

console.log("=== 7. 1回のドローで2枚引いても ownDrew の発揮は1回（Q22566。090-2と同じ draw() 経路） ===")
{
    const s = game("case7")
    putNexus(s, "p2", SPEARS, 2) // Lv2『自分のアタックステップ』自分がドローしたときコア除去
    const mine = put(s, "p1", VANILLA, 2)
    endTurn(s) // p2のターンへ
    act(s, "p2", { type: "nextPhase" }) // p2のアタックステップ
    const handBefore = s.players.p2.hand.length
    draw(s, "p2", 2) // 1回のドローで2枚
    assert(s.players.p2.hand.length === handBefore + 2, "2枚引いている")
    // ドローが1回なら088-2の発揮も1回＝取り除かれるのは1個だけ（2回呼ばれていれば2個取れて消滅する）
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === mine.instanceId), "相手スピリットは消滅しない")
    assert(mine.cores === 1, "コアは1個だけ取り除かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1155）")
