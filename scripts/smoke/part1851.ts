// smoke パート1851（#1895：相手がコストや自分の効果でライフを減らしたときも
// 「相手のライフが減ったとき」（opponentLifeLost。原因を問わない）を働かせる。根拠 Q6216）
// BS39-019「このスピリットのアタックによって…」はコスト・効果では働かない（byAttackOnly）。
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const MINE = "BS25-071" // レアメタル採掘場（ネクサス。Lv2『お互いのアタックステップ』相手のライフが減ったとき相手のデッキを3枚破棄）
const SARABLADE = "BS35-011" // 戊の戦馬サラブレード（【封印時】Lv2『このスピリットのアタック時』相手のライフが減ったとき回復）
const HARE = "BS39-019" // 弾丸跳獣アークティックヘア（【封印時】Lv2『このスピリットのアタック時』このスピリットのアタックによって相手のライフを減らしたとき、さらに1個置く）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MINE).name === "レアメタル採掘場" && getCard(MINE).type === "nexus", "MINEはレアメタル採掘場")
    assert(getCard(SARABLADE).name === "戊の戦馬サラブレード" && getCard(SARABLADE).type === "spirit", "SARABLADEは戊の戦馬サラブレード")
    assert(getCard(HARE).name === "弾丸跳獣アークティックヘア" && getCard(HARE).type === "spirit", "HAREは弾丸跳獣アークティックヘア")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    const hareEffect = getCard(HARE).effects.find((e) => e.id === "BS39-019-e3")
    assert(hareEffect?.kind === "fieldEvent" && hareEffect.event === "opponentLifeLost" && hareEffect.byAttackOnly === true, "BS39-019-e3はopponentLifeLost＋byAttackOnly")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 10
        p.life = 5
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.burst = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const field = getCard(cardId).type === "nexus" ? s.players[pid].field.nexuses : s.players[pid].field.spirits
    field.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 相手がコストでライフを払ったとき、相手側の「相手のライフが減ったとき」が1回だけ働く ===")
{
    const s = game("p1851-cost")
    put(s, "p1", MINE, 1) // Lv2
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s.players.p2.life === 4, `相手のライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.deck.length === 37 && s.players.p2.trashCards.length === 3, `レアメタル採掘場で3枚だけ破棄される（デッキ${s.players.p2.deck.length}・トラッシュ${s.players.p2.trashCards.length}）`)
}

console.log("=== 2. 相手が自分の効果でライフを減らしたときも1回だけ働く（Q6216の形） ===")
{
    const s = game("p1851-own-effect")
    put(s, "p1", MINE, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.players.p2.soulCore = { zone: "life" }
    resolveAction(s, "p2", src, { type: "moveSoulCore", from: "life", to: "reserve" })
    assert(s.players.p2.life === 4, `相手のライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.deck.length === 37 && s.players.p2.trashCards.length === 3, `レアメタル採掘場で3枚だけ破棄される（デッキ${s.players.p2.deck.length}・トラッシュ${s.players.p2.trashCards.length}）`)
}

console.log("=== 3. バトルで減らしたときは今までどおり1回だけ ===")
{
    const s = game("p1851-battle")
    put(s, "p1", MINE, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックできる")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 4, `相手のライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.deck.length === 37 && s.players.p2.trashCards.length === 3, `レアメタル採掘場で3枚だけ破棄される（デッキ${s.players.p2.deck.length}・トラッシュ${s.players.p2.trashCards.length}）`)
}

console.log("=== 4. こちらの効果で減らしたときは今までどおり1回だけ ===")
{
    const s = game("p1851-our-effect")
    put(s, "p1", MINE, 1)
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4, `相手のライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.deck.length === 37 && s.players.p2.trashCards.length === 3, `レアメタル採掘場で3枚だけ破棄される（デッキ${s.players.p2.deck.length}・トラッシュ${s.players.p2.trashCards.length}）`)
}

console.log("=== 5. BS35-011：アタック中に相手がコストでライフを払っても回復する（原因を問わない） ===")
{
    const s = game("p1851-sarablade")
    const me = put(s, "p1", SARABLADE, 3) // Lv2
    s.players.p1.soulCore = { zone: "life" } // 【封印時】
    const src = put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(me.isRested, "アタックで疲労する")
    resolveAction(s, "p2", src, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s.players.p2.life === 4, `相手のライフがコストで1減る（実際: ${s.players.p2.life}）`)
    assert(!me.isRested, "相手のライフが減ったので回復する")
}

console.log("=== 6. BS39-019：アタック中に相手がコストでライフを払っても働かない。アタック自体では働く ===")
{
    const s = game("p1851-hare-cost")
    const me = put(s, "p1", HARE, 3) // Lv2
    s.players.p1.soulCore = { zone: "life" } // 【封印時】
    const src = put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    resolveAction(s, "p2", src, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s.players.p2.life === 4, `コストの1個だけ減る（実際: ${s.players.p2.life}）`)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 2, `アタックの1個＋効果の1個で2になる（実際: ${s.players.p2.life}）`)
}

console.log("=== 7. BS39-019：アタック中に相手が自分の効果でライフを減らしても働かない ===")
{
    const s = game("p1851-hare-effect")
    const me = put(s, "p1", HARE, 3)
    s.players.p1.soulCore = { zone: "life" }
    const src = put(s, "p2", VANILLA, 1)
    s.players.p2.soulCore = { zone: "life" }
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    resolveAction(s, "p2", src, { type: "moveSoulCore", from: "life", to: "reserve" })
    assert(s.players.p2.life === 4, `自分の効果の1個だけ減る（実際: ${s.players.p2.life}）`)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 2, `アタックの1個＋効果の1個で2になる（実際: ${s.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1851）")
