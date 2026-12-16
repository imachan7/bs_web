// smoke パート1498（BSC20_24 u39：return の chooserIsTarget＋optionalByTarget、borrowOpponentAttackEffect）
import { assert, createGame, createInstance, effectiveBp, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ZERO = "BSC24-030" // ダークロプスゼロ
const ACE = "BSC24-032" // 異次元超人エースキラー
const DRAWER = "BS32-004" // Lv1〜3 アタック時1枚ドロー（借用元）
const LV3_DRAWER = "BS25-011" // Lv3 アタック時ドロー（借用元）
const VANILLA = "BS01-002"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちに答える。decline=true なら対象選択を0体で確定する（upTo の「選ばない」）
function answer(s: GameState, opts: { preferId?: string; decline?: boolean } = {}): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const targetId = opts.preferId !== undefined && pc.candidates?.includes(opts.preferId) ? opts.preferId : pc.candidates?.[0]
        const res = pc.kind === "target"
            ? { type: "resolveChoice" as const, ...(opts.decline ? {} : targetId !== undefined ? { instanceId: targetId } : {}) }
            : pc.kind === "option"
              ? { type: "resolveChoice" as const, ...(pc.options?.[0] !== undefined ? { option: pc.options[0] } : {}) }
              : { type: "resolveChoice" as const, ...(pc.cardIndices?.[0] !== undefined ? { cardIndex: pc.cardIndices[0] } : {}) }
        const err = handleAction(s, pc.pid, res)
        assert(err === null, `選択に応答できる（${err}）`)
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZERO).name === "ダークロプスゼロ", "ZEROはダークロプスゼロ")
    assert(getCard(ACE).name === "異次元超人エースキラー", "ACEは異次元超人エースキラー")
}

console.log("=== BSC24-030-2: 相手が断るとボイドからコア1個が置かれる ===")
{
    const s = game("u39-return-decline")
    const zero = put(s, "p1", ZERO, 3) // Lv2
    const oppSpirit = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    // 選択は相手（p2）に出る
    assert(s.pendingChoice?.pid === "p2", "戻すかどうかの選択は相手に出る")
    answer(s, { decline: true })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSpirit.instanceId), "断れば相手スピリットは場に残る")
    assert(zero.cores === 4, "戻さなかったのでボイドからコア1個が置かれる（3→4）")
}

console.log("=== BSC24-030-2: 相手が選んで戻すとコアは置かれない ===")
{
    const s = game("u39-return-accept")
    const zero = put(s, "p1", ZERO, 3)
    const oppSpirit = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    answer(s, { preferId: oppSpirit.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSpirit.instanceId), "選んだ相手スピリットが手札に戻る")
    assert(s.players.p2.hand.includes(VANILLA), "持ち主の手札に入る")
    assert(zero.cores === 3, "戻したのでコアは置かれない")
}

console.log("=== BSC24-030-2 動かない: 相手スピリットがいなくてもコア1個が置かれる ===")
{
    const s = game("u39-return-none")
    const zero = put(s, "p1", ZERO, 3)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    answer(s)
    assert(zero.cores === 4, "候補が無く戻せなかった場合もコア1個が置かれる")
}

console.log("=== BSC24-032-2: 相手の『アタック時』効果を自分の効果として発揮する ===")
{
    const s = game("u39-borrow")
    const ace = put(s, "p1", ACE, 2) // Lv2
    put(s, "p2", DRAWER, 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ace.instanceId })
    answer(s)
    assert(s.players.p1.hand.length === handBefore + 1, "借りたドロー効果で自分が1枚引く")
}

console.log("=== BSC24-032-2 動かない: 参照元がLv2のときLv3効果は借りられない ===")
{
    const s = game("u39-borrow-level")
    const ace = put(s, "p1", ACE, 2)
    put(s, "p2", LV3_DRAWER, 2) // Lv2（Lv3効果は発揮できない）
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ace.instanceId })
    answer(s)
    assert(s.players.p1.hand.length === handBefore, "借りられる効果が無くドローしない")
}

console.log("=== BSC24-032-2: 参照元がLv3ならLv3効果をLv2のこのスピリットが発揮できる ===")
{
    const s = game("u39-borrow-lv3")
    const ace = put(s, "p1", ACE, 2) // Lv2
    put(s, "p2", LV3_DRAWER, 5) // Lv3
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ace.instanceId })
    answer(s)
    assert(s.players.p1.hand.length > handBefore, "Lv3効果を借りて発揮できる")
}

console.log("=== BSC24-034-1: ソウルコアを置いた「神」を含む自分のスピリットは最高Lvとして扱われる ===")
{
    const s = game("u39-kami")
    put(s, "p1", "BSC24-034", 1)
    const kami = put(s, "p1", "BS03-036", 1) // 神鳥ピーゴッド Lv1 BP4000、最高Lv2 BP7000
    s.players.p1.soulCore = { zone: "instance", instanceId: kami.instanceId }
    kami.soulCoreOn = true
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", kami) === 7000, "最高LvのBPとして扱われる")
}

console.log("=== BSC24-035-1: 相手アタックでライフが減ったとき手札から無償召喚できる ===")
{
    const s = game("u39-miclas")
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC24-035"]
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    answer(s)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    // ブロックせずライフで受ける
    handleAction(s, "p1", { type: "pass" })
    answer(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BSC24-035"), "ライフ減少で手札のミクラスを無償召喚できる")
}
