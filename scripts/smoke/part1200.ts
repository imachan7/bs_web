// smoke パート1200（PB15-01〜04：ソウルコアの支払い・手札からの無償召喚（デッキ破棄）・トラッシュの封鎖。docs/design/PROMO14_PLAN_SJ.md）
import { act, assert, createGame, createInstance, declareBlock, enableSoulCore, timedHas, fireTrigger, getCard, giveTimedToPlayer, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { millDeck } from "../../server/src/logic/zones/mill"
import { hasGlobalConstraint } from "../../shared/rules/constraints"
import type { GameState, PlayerId } from "./helpers"

const ANT = "PB15-01"
const TWIN = "PB15-02"
const STEGO = "PB15-03"
const HAMMER = "PB15-04"
const V = "BS01-002"

console.log("=== 前提 ===")
{
    assert(getCard(ANT).name === "蟻王アント・レス" && getCard(TWIN).name === "イケメン双子カストル＆ポルックス", "PB15-01・02")
    assert(getCard(STEGO).name === "ステゴレムサウルス" && getCard(HAMMER).name === "ゴールデンハンマー" && getCard(HAMMER).type === "brave", "PB15-03・04")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => V)
        p.field.spirits = []
        p.field.nexuses = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 01-1/01-2 召喚時：ソウルコアで払った召喚だけ+3 ===")
function summonAnt(seed: string, withSoul: boolean): number | undefined {
    const s = game(seed)
    enableSoulCore(s)
    s.phase = "main"
    s.players.p1.hand = [ANT]
    s.players.p1.reserve = 9
    const carrier = createInstance(V, 1, 1)
    s.players.p1.field.spirits.push(carrier)
    refreshLevelAsOverrides(s)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: carrier.instanceId })
    const paySources = withSoul ? [{ instanceId: carrier.instanceId, count: 2, includeSoulCore: true }] : []
    assert(act(s, "p1", { type: "summon", handIndex: 0, paySources }) === null, `召喚できる（ソウルコア使用=${withSoul}）`)
    return s.players.p1.field.spirits.find((x) => x.cardId === ANT)?.cores
}
{
    const withSoul = summonAnt("ant-soul", true)
    assert(withSoul !== undefined && withSoul >= 4, `ソウルコアで払うと、置くコア1+3が乗る（${withSoul}）`)
    const plain = summonAnt("ant-plain", false)
    assert(plain !== undefined && withSoul !== undefined && withSoul - plain === 3, `使わなければ+1だけ（差は3。${withSoul}と${plain}）`)
}

{
    const s = game("ant-stale")
    s.phase = "main"
    s.players.p1.hand = [ANT]
    s.summonPaidWithSoulCore = true // 前の召喚・マジックの記録が残っている
    resolveAction(s, "p1", null, { type: "summon", from: "hand", count: 1 })
    assert(s.players.p1.field.spirits.find((x) => x.cardId === ANT)?.cores === 2, "効果による無償召喚には前の[ソウルコア]支払いの記録を持ち込まない（1+1）")
}

console.log("=== 01-3/01-4 アタック時：ソウルコアを置いたら疲労→回復 ===")
{
    const s = game("ant-atk")
    enableSoulCore(s)
    const me = put(s, "p1", ANT, 3)
    me.isRested = true
    const foe = put(s, "p2", V)
    foe.isRested = false
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.soulCore?.zone === "trash", "リザーブの[ソウルコア]をトラッシュへ")
    assert((foe.isRested as boolean) === true && (me.isRested as boolean) === false, "相手が疲労し、その後このスピリットが回復する")
}
{
    const s = game("ant-atk-nofoe")
    enableSoulCore(s)
    const me = put(s, "p1", ANT, 3)
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.soulCore?.zone === "trash" && (me.isRested as boolean) === false, "相手がいなくてもソウルコアは置け、回復する（Q18336）")
}
{
    const s = game("ant-atk-none")
    enableSoulCore(s, { zone: "trash" })
    const me = put(s, "p1", ANT, 3)
    me.isRested = true
    const foe = put(s, "p2", V)
    fireTrigger(s, "p1", me, "onAttack")
    assert(foe.isRested !== true && me.isRested === true, "リザーブに[ソウルコア]が無ければ疲労も回復もしない")
}
{
    const s = game("ant-atk-lv1")
    enableSoulCore(s)
    const me = put(s, "p1", ANT, 1)
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.soulCore?.zone === "reserve" && me.isRested === true, "Lv1 では発揮しない")
}

console.log("=== 02-1 アタック時：モード（自身のソウルコア）===")
function twin(seed: string, soul: "self" | "reserve", mode: number): { me: ReturnType<typeof put>; s: GameState; before: number } {
    const s = game(seed, true)
    enableSoulCore(s)
    const me = put(s, "p1", TWIN, 4)
    if (soul === "self") moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    const before = me.cores
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.pendingChoice?.options?.length === 2, "モードは常に2つ出る")
    assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![mode]! }) === null, "モードを選ぶ")
    return { me, s, before }
}
{
    const { me, s, before } = twin("twin-a", "self", 0)
    assert(s.pendingChoice?.confirm === true && act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "コスト支払いの確認に答える")
    assert(s.players.p1.soulCore?.zone === "trash" && me.cores === before - 1 + 2, "自身の[ソウルコア]をトラッシュに置き、コア2個が乗る")
}
{
    const { me, s, before } = twin("twin-b", "self", 1)
    assert(s.players.p1.soulCore?.zone === "instance" && me.cores === before && s.players.p1.hand.length === 2, "ドローを選ぶと[ソウルコア]は置かず2枚引く")
}
{
    const { me, s, before } = twin("twin-c", "reserve", 0)
    assert(s.players.p1.soulCore?.zone === "reserve" && me.cores === before, "自身の上に[ソウルコア]が無ければ①は成立しない（リザーブのものは使えない）")
}

console.log("=== 02-2/02-3 ===")
{
    const s = game("twin-fx")
    const me = put(s, "p1", TWIN, 4)
    const weak = put(s, "p2", V)
    fireTrigger(s, "p1", me, "onAttack")
    assert(weak.isRested === true || !s.players.p2.field.spirits.includes(weak), "相手のスピリットが疲労か破壊")
}

console.log("=== 03-1 手札から無償召喚（デッキ破棄でマジック）===")
{
    const s = game("stego-hand")
    s.players.p1.hand = [STEGO, STEGO]
    s.players.p2.deck = ["BS01-123", V, V, V]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    const n = s.players.p1.field.spirits.filter((x) => x.cardId === STEGO).length
    assert(n === 2 && s.players.p1.hand.length === 0, `マジックが破棄されたら手札の2枚とも無償召喚（${n}）`)
}
{
    const s = game("stego-nomagic")
    s.players.p1.hand = [STEGO]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.length === 1, "スピリットしか破棄されなければ出ない")
}
{
    const s = game("stego-self")
    s.players.p1.hand = [STEGO]
    s.players.p1.deck = ["BS01-123", V, V]
    millDeck(s, "p1", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.length === 0, "自分のデッキの破棄では出ない")
}
{
    const s = game("stego-utrigger")
    s.players.p1.hand = [STEGO]
    s.players.p2.deck = ["BS01-123", V, V]
    millDeck(s, "p2", 1, "p1", { sourceType: "ultimate", uTriggerHit: true })
    assert(s.players.p1.field.spirits.length === 1, "Uトリガーのヒット効果による破棄も「相手へのデッキ破棄効果」なので出る（Uトリガー自体の置く処理はデッキ破棄ではない：CONFIRMED_RULES §9）")
}
{
    const s = game("stego-confirm", true)
    s.players.p1.hand = [STEGO]
    s.players.p2.deck = ["BS01-123", V, V]
    millDeck(s, "p2", 1, "p1", { sourceType: "spirit" })
    assert(s.pendingChoice?.handFreeSummon !== undefined, "実対戦では召喚の確認が出る")
}

console.log("=== 03-2/03-3 強制ブロックとブロッカーのコスト分のデッキ破棄 ===")
const BLOCKER_COST = getCard("BS01-006").cost
function stegoAttack(seed: string, block: boolean): GameState {
    const s = game(seed)
    const me = put(s, "p1", STEGO, 4)
    const foe = put(s, "p2", "BS01-006", 2)
    s.players.p2.deck = Array.from({ length: 40 }, () => V)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    if (!block) foe.isRested = true
    if (block) assert(declareBlock(s, "p2", foe.instanceId) === null, "ブロックする")
    else {
        act(s, "p2", { type: "pass" })
        takeLifeAndResolve(s, "p2")
    }
    return s
}
{
    const s = stegoAttack("stego-block", true)
    assert(s.players.p2.deck.length === 40 - BLOCKER_COST, `ブロッカーのコスト${BLOCKER_COST}枚ぶん破棄（${40 - s.players.p2.deck.length}）`)
    const s2 = stegoAttack("stego-noblock", false)
    assert(s2.players.p2.deck.length === 40, "ブロックされなければ破棄しない")
}

console.log("=== 04-1 合体条件 ===")
{
    assert((getCard(HAMMER) as { braveCondition?: { minCost?: number } }).braveCondition?.minCost === 5, "コスト5以上")
}

console.log("=== 04-3 トラッシュの封鎖（合体中のアタックの間だけ）===")
{
    const s = game("ham-lock")
    const host = put(s, "p1", "BS01-006", 3)
    const brave = createInstance(HAMMER, 1, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ instanceId: brave.instanceId } as never]
    refreshLevelAsOverrides(s)
    assert(!hasGlobalConstraint(s, "trashFrozen"), "アタックしていなければ封鎖されない")
    s.battle = { attackerInstanceId: host.instanceId } as never
    assert(hasGlobalConstraint(s, "trashFrozen"), "合体したホストがアタックしている間は封鎖される")
    s.battle = { attackerInstanceId: "x" } as never
    assert(!hasGlobalConstraint(s, "trashFrozen"), "別のスピリットのアタックでは封鎖されない")
}

console.log("=== 04-2 デッキ破棄が0枚ならブロックされない ===")
function hammerMill(seed: string, combined: boolean, blockMill: boolean): { s: GameState; host: ReturnType<typeof put> } {
    const s = game(seed)
    const host = put(s, "p1", STEGO, 4)
    if (combined) {
        const brave = createInstance(HAMMER, 1, 0)
        s.players.p1.field.combinedBraves.push(brave)
        host.braveRefs = [{ instanceId: brave.instanceId } as never]
        refreshLevelAsOverrides(s)
    }
    if (blockMill) giveTimedToPlayer(s, "p2", { type: "playerRule", rule: { type: "noDeckMill", by: "any" } }, "turn")
    s.players.p2.deck = [V, V, V]
    s.currentEffectSource = { instanceId: host.instanceId } as never
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit", sourceInstanceId: host.instanceId })
    return { s, host }
}
{
    const { s, host } = hammerMill("ham-prev", true, true)
    assert(s.players.p2.deck.length === 3 && timedHas(s, host, "unblockable"), "1枚も破棄できなかったら、そのスピリットはこのターンブロックされない")
}
{
    const { s, host } = hammerMill("ham-milled", true, false)
    assert(s.players.p2.deck.length === 1 && !timedHas(s, host, "unblockable"), "1枚でも破棄できたら付かない")
}
{
    const { s, host } = hammerMill("ham-solo", false, true)
    assert(s.players.p2.deck.length === 3 && !timedHas(s, host, "unblockable"), "合体していなければ発揮しない")
}
console.log("すべてのチェックに合格しました 🎉（part1200）")
