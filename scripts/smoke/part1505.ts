// smoke パート1505（BSC20_24 u37：ザイゴーグ経由の召喚記録と名前の異なる無償召喚、
// アタックステップ開始時の二択。issue #1388）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ZAIGORG = "BSC24-012" // 閻魔獣ザイゴーグ（Lv2=2コア）
const KANEGON = "BSC24-013" // コイン怪獣カネゴン（Lv1=1コア/Lv2=3コア）
const GOGANTLER = "BSC24-019" // 閻魔分身獣ゴーグアントラー
const VANILLA = "BS01-002"

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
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

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOGANTLER).name.includes("閻魔分身獣"), "GOGANTLERは閻魔分身獣を含む")
}

console.log("=== BSC24-012-2+019-1 対話: 破壊して名前の異なる閻魔分身獣を召喚し、2枚引く ===")
{
    const s = game("u37-zaigorg", true)
    const zaigorg = put(s, "p1", ZAIGORG, 2) // Lv2
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [GOGANTLER, GOGANTLER]
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: zaigorg.instanceId }) === null, "アタックする")
    for (let guard = 0; guard < 12 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.candidates?.includes(victim.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "破壊する相手を選ぶ")
        } else if (pc.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚する閻魔分身獣を選ぶ")
        } else if (pc.kind === "option") {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "置くコアを選ぶ")
        } else {
            assert(act(s, "p1", { type: "resolveChoice" }) === null, "選択を終える")
        }
    }
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === victim.instanceId), "BP8000以下の相手が破壊された")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === GOGANTLER).length === 1, "同じ名前は1枚だけ召喚される")
    // 手札2枚→召喚1枚＋2枚ドロー＝3枚
    assert(s.players.p1.hand.length === handBefore + 1, "ザイゴーグ経由で2枚引いた")
}

console.log("=== BSC24-019-1 動かない: 通常召喚では1枚だけ引く ===")
{
    const s = game("u37-gogantler-normal")
    s.phase = "main"
    s.players.p1.hand = [GOGANTLER]
    s.players.p1.reserve = 10
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "通常召喚する")
    assert(s.players.p1.hand.length === 1, "1枚だけ引いた")
}

console.log("=== BSC24-013-1 対話: アタックステップ開始時にコアを置く道と破壊する道を選べる ===")
{
    const s = game("u37-kanegon-pay", true)
    s.phase = "main"
    const kanegon = put(s, "p1", KANEGON, 3) // Lv2
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進む")
    assert(s.pendingChoice !== undefined, "二択の選択待ちに入る")
    const pc = s.pendingChoice!
    assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "コアを置く道を選ぶ")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === kanegon.instanceId), "場に残る")
    assert(kanegon.cores === 2, "コアが1個減った")
    assert(s.players.p1.trashCores >= 1, "コアはトラッシュへ")
}
{
    const s = game("u37-kanegon-destroy", true)
    s.phase = "main"
    const kanegon = put(s, "p1", KANEGON, 3)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進む")
    const pc = s.pendingChoice!
    assert(act(s, "p1", { type: "resolveChoice", option: pc.options![1]! }) === null, "破壊する道を選ぶ")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kanegon.instanceId), "破壊されて場を離れた")
}
