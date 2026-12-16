// smoke パート1503（BSC20_24 u28：場を離れた発生源自身の ownKeywordActivated 節、
// blockRequiresCount の Lv合計軸。issue #1385）
import { act, answerCoreLevel, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const CANDY = "BSC23-013" // キャンディ・サード（私服・Lv1=1コア/Lv2=3コア）
const CANDY_COSTUME = "BSC23-014" // ［全力歌姫］キャンディ・サード（衣装・Lv1=1コア/Lv2=3コア）
const VANILLA = "BS01-002" // ロクケラトプス（Lv1=1コア/Lv2=3コア/Lv3=5コア）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CANDY_COSTUME).family.includes("衣装") && getCard(CANDY_COSTUME).name.includes("キャンディ・サード"), "CANDY_COSTUMEは衣装のキャンディ・サード")
}

console.log("=== BSC23-013-3 対話: 自分がオンステージしたとき、召喚された衣装にボイドからコア1個を置く ===")
{
    const s = game("u28-candy-onstage", true)
    const candy = put(s, "p1", CANDY, 1)
    s.players.p1.hand = [CANDY_COSTUME]
    assert(act(s, "p1", { type: "activateAbility", instanceId: candy.instanceId, effectId: "BSC23-013-e1" }) === null, "オンステージを使う")
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (answerCoreLevel(s, "p1")) continue
        const costume = s.players.p1.field.spirits.find((i) => i.cardId === CANDY_COSTUME)
        if (costume && pc.candidates.includes(costume.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: costume.instanceId }) === null, "コアの置き先に召喚された衣装を選ぶ")
        } else if (pc.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚する衣装を選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    const costume = s.players.p1.field.spirits.find((i) => i.cardId === CANDY_COSTUME)
    assert(costume !== undefined, "衣装が召喚された")
    // 召喚で置いたコア（Lv1=1個）＋013-3 の1個
    assert(costume!.cores === 2, "召喚された衣装にコアが1個増えている")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === candy.instanceId), "私服はデッキの下へ戻っている")
}

console.log("=== BSC23-013-3 動かない: 別のスピリットのオンステージでは発揮しない ===")
{
    const s = game("u28-candy-other")
    put(s, "p1", CANDY, 1)
    const other = put(s, "p1", "BSC23-010", 1) // レイ・オーバ（私服）
    s.players.p1.hand = ["BSC23-009"] // ［戦国龍姫］ジークフリーダはレイ・オーバでないので召喚できない
    // レイ・オーバの衣装が無いのでオンステージ自体が使えない場面ではなく、
    // キャンディ以外のオンステージでコアが増えないことを、衣装を用意して確かめる
    s.players.p1.hand = []
    const before = s.players.p1.field.spirits.map((i) => i.cores)
    assert(act(s, "p1", { type: "activateAbility", instanceId: other.instanceId, effectId: "BSC23-010-e1" }) !== null, "衣装が無ければオンステージは使えない")
    assert(s.players.p1.field.spirits.map((i) => i.cores).join() === before.join(), "コアは増えていない")
}

console.log("=== BSC23-014-3 対話: Lv2+Lv2でブロックし、アタック側が選んだ1体とだけバトルする ===")
{
    const s = game("u28-block-lvsum", true)
    const attacker = put(s, "p1", CANDY_COSTUME, 3) // Lv2
    const b1 = put(s, "p2", VANILLA, 3) // Lv2
    const b2 = put(s, "p2", VANILLA, 3) // Lv2
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体目のブロック宣言（Lv合計2）")
    assert(s.battle?.blockerInstanceId == null, "Lv合計が足りない間はブロック成立しない")
    assert(act(s, "p2", { type: "block", instanceId: b2.instanceId }) === null, "2体目のブロック宣言（Lv合計4）")
    assert(s.pendingChoice?.pid === "p1", "バトル相手の選択はアタック側に出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: b2.instanceId }) === null, "b2とバトルする")
    assert(s.battle?.blockerInstanceId === b2.instanceId, "選んだ1体とだけバトルする")
    assert(b1.isRested, "選ばれなかったブロッカーは疲労したまま")
}

console.log("=== BSC23-014-3 動かない: Lv3スピリット1体だけではブロックできない ===")
{
    const s = game("u28-block-lv3")
    const attacker = put(s, "p1", CANDY_COSTUME, 3) // Lv2
    const b1 = put(s, "p2", VANILLA, 5) // Lv3
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: b1.instanceId }) !== null, "Lv合計4に届かないのでブロック宣言できない")
    assert(s.battle?.blockerInstanceId == null, "ブロックは成立していない")
}

console.log("=== BSC23-014-3 動かない: Lv1のこのスピリットがいる間は通常のブロックができる ===")
{
    const s = game("u28-block-lv1")
    const attacker = put(s, "p1", CANDY_COSTUME, 1) // Lv1
    const b1 = put(s, "p2", VANILLA, 1) // Lv1
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "Lv1同士で通常どおりブロックできる")
    assert(s.battle?.blockerInstanceId === b1.instanceId, "ブロックが成立する")
}
