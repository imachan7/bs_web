// smoke パート2436（CPU 同士の対戦 scripts/ai-decks.ts の全弾スイープ第1回で見つけた3つの不具合）
//   1. 相手によって破棄されたバーストが発動して自身を召喚すると、トラッシュに元札が残ったまま場にも出てカード総数が1枚増えた（BS47-022 等）
//   2. 左右合体中の異魔神ブレイヴを「相手のブレイヴを戻す/分離する/破壊する」で処理すると、2体のホストから2回処理されカード総数が1枚増えた（BS39-RV015 等）
//   3. 合体スピリットが破壊された直後に勝敗が決まると、flushBraveKeeps が pendingBraveKeeps を移動させずに削除してカード総数が1枚減った（SD11-009 等）
import { act, assert, createGame, getCard, handleAction, placeBurst, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countCards } from "./countCards"
import { attachBrave, destroyCombinedBraves, flushBraveKeeps } from "../../server/src/logic/brave"
import { createInstance } from "../../server/src/logic/GameState"

const VAN = "BS01-002"
const DEATH_ESPADA = "BS47-022" // 鬼刃デスエスパーダ（activateWhenDiscardedByOpponent + 自身召喚）
const GROUND_BREAK = "BS28-072" // グラウンドブレイク（activateWhenDiscardedByOpponent マジック）
const IMAJIN = "BS39-058" // 轟魔神（異魔神ブレイヴ）
const COLT = "BS39-RV015" // 星馬コルット（相手の合体ブレイヴすべて手札戻し）
const JACKAL = "SD11-009" // 猟機獣シルバー・ジャッカル
const MONKEY = "SD11-008" // ワイズ・モンキー
const BRAVE_SD11 = "SD11-X02"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.burst = null
        p.burstSet = false
        p.deck = Array.from({ length: 20 }, () => VAN)
    }
    return s
}

function finish(s: GameState, pick?: (s: GameState) => { option?: string; instanceId?: string } | undefined): number {
    let n = 0
    for (; n < 40 && s.pendingChoice; n++) {
        const pc = s.pendingChoice
        const want = pick?.(s)
        const answer = want ?? (pc.options?.[0] !== undefined ? { option: pc.options[0] } : pc.candidates[0] !== undefined ? { instanceId: pc.candidates[0] } : pc.cardIndices?.[0] !== undefined ? { cardIndex: pc.cardIndices[0] } : {})
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...answer })
        assert(err === null, `答えられる（${pc.prompt}：${err ?? ""}）`)
    }
    assert(s.pendingChoice === null, `選択が終わる（残り：${s.pendingChoice?.prompt ?? ""}）`)
    return n
}

console.log("=== 1. 破棄時発動バースト（activateWhenDiscardedByOpponent）：トラッシュから抜いて二重にならない ===")
{
    // (1a) BS47-022 鬼刃デスエスパーダ：相手の効果で破棄→バースト発動→召喚してもトラッシュに残らずカード総数不変
    const s = game("discarded-burst-summon")
    const src = putOnField(s, "p1", VAN, 1)
    placeBurst(s, "p2", DEATH_ESPADA)
    const cardsBefore = countCards(s)
    resolveAction(s, "p1", src, { type: "discard", from: "burst", side: "opponent", count: 1 })
    finish(s)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === DEATH_ESPADA), "1a: 鬼刃デスエスパーダが場へ召喚された")
    assert(!s.players.p2.trashCards.includes(DEATH_ESPADA), "1a: トラッシュに元札が残っていない")
    assert(countCards(s) === cardsBefore, `1a: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}
{
    // (1b) 同名2枚目が既にトラッシュにある状態でマジックの破棄時発動バースト（BS28-072）を発動しても枚数が減らない
    const s = game("discarded-burst-magic-second-copy")
    const src = putOnField(s, "p1", VAN, 1)
    s.players.p2.trashCards.push(GROUND_BREAK)
    placeBurst(s, "p2", GROUND_BREAK)
    const cardsBefore = countCards(s)
    resolveAction(s, "p1", src, { type: "discard", from: "burst", side: "opponent", count: 1 })
    finish(s, (g) => {
        const pc = g.pendingChoice!
        if (pc.prompt.includes("発動しますか")) return { option: "発動する" }
        if (pc.optional) return {}
        return undefined
    })
    assert(s.players.p2.trashCards.filter((id) => id === GROUND_BREAK).length === 2, `1b: トラッシュに2枚とも戻っている（${s.players.p2.trashCards.filter((id) => id === GROUND_BREAK).length}）`)
    assert(countCards(s) === cardsBefore, `1b: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}
{
    // (1c) 同名1体目が既に場にいる状態で2体目の破棄時発動バーストがコア不足で召喚できないとき、トラッシュへ戻って消えない
    const s = game("discarded-burst-cant-summon-second-copy")
    const src = putOnField(s, "p1", VAN, 1)
    putOnField(s, "p2", DEATH_ESPADA, 1)
    s.players.p2.reserve = 0
    s.players.p2.soulCore = { zone: "trash" }
    placeBurst(s, "p2", DEATH_ESPADA)
    const cardsBefore = countCards(s)
    resolveAction(s, "p1", src, { type: "discard", from: "burst", side: "opponent", count: 1 })
    finish(s, (g) => {
        const pc = g.pendingChoice!
        if (pc.prompt.includes("発動しますか")) return { option: "発動する" }
        return undefined
    })
    assert(s.players.p2.field.spirits.filter((sp) => sp.cardId === DEATH_ESPADA).length === 1, "1c: 2体目は召喚されない")
    assert(s.players.p2.trashCards.filter((id) => id === DEATH_ESPADA).length === 1, "1c: 召喚できなかった2体目はトラッシュに戻る")
    assert(countCards(s) === cardsBefore, `1c: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}

console.log("=== 2. 左右合体中の異魔神ブレイヴ：バウンス・分離・破壊で二重にならない ===")
function setupDualImajin(seed: string): { s: GameState; h1: ReturnType<typeof putOnField>; h2: ReturnType<typeof putOnField>; imajin: ReturnType<typeof createInstance> } {
    const s = game(seed)
    const h1 = putOnField(s, "p2", MONKEY, 2)
    const h2 = putOnField(s, "p2", MONKEY, 2)
    const imajin = createInstance(IMAJIN, s.turn, 0)
    s.interactiveTargets = false
    attachBrave(s, "p2", h1, imajin, { summoned: true })
    attachBrave(s, "p2", h2, imajin)
    s.interactiveTargets = true
    assert(h1.braveRefs?.length === 1 && h2.braveRefs?.length === 1 && s.players.p2.field.combinedBraves.length === 1, "前提: 異魔神ブレイヴ1つが2体と左右合体している")
    return { s, h1, h2, imajin }
}
{
    // (2a) all:true の相手ブレイヴ手札戻し（BS39-RV015 星馬コルット）
    const { s, h1, h2 } = setupDualImajin("imajin-bounce-all")
    const colt = putOnField(s, "p1", COLT, 1)
    const cardsBefore = countCards(s)
    resolveAction(s, "p1", colt, { type: "return", to: "hand", target: "opponentBrave", all: true, hostKinds: ["spirit", "ultimate"] })
    assert(s.players.p2.hand.filter((id) => id === IMAJIN).length === 1, `2a: 異魔神ブレイヴは1枚だけ手札に戻る（${s.players.p2.hand.filter((id) => id === IMAJIN).length}）`)
    assert(h1.braveRefs === undefined && h2.braveRefs === undefined, "2a: 左右どちらのホストからも参照が外れている")
    assert(s.players.p2.field.combinedBraves.length === 0, "2a: combinedBravesが空")
    assert(countCards(s) === cardsBefore, `2a: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}
{
    // (2b) 単体指定の相手ブレイヴ手札戻し・デッキ上戻し：同一の異魔神を2候補として聞かず、1枚だけ戻して両ホストから外す
    for (const to of ["hand", "deckTop", "deckBottom"] as const) {
        const { s, h1, h2 } = setupDualImajin(`imajin-bounce-one-${to}`)
        const src = putOnField(s, "p1", VAN, 1)
        const cardsBefore = countCards(s)
        resolveAction(s, "p1", src, to === "hand" ? { type: "return", to: "hand", target: "opponentBrave", count: 1 } : to === "deckTop" ? { type: "return", to: "deckTop", target: "opponentBrave", count: 1 } : { type: "return", to: "deckBottom", target: "opponentBrave", count: 1 })
        assert(s.pendingChoice === null, `2b(${to}): 候補は1つだけなので選択待ちが出ない`)
        assert(h1.braveRefs === undefined && h2.braveRefs === undefined, `2b(${to}): 両ホストから参照が外れている`)
        assert(s.players.p2.field.combinedBraves.length === 0, `2b(${to}): combinedBravesが空`)
        assert(countCards(s) === cardsBefore, `2b(${to}): カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
    }
}
{
    // (2c) detachOpponentBrave（allHosts:true）でも異魔神ブレイヴが二重に pendingBraveKeeps へ乗らない
    const { s, h1, h2 } = setupDualImajin("imajin-detach-all")
    const src = putOnField(s, "p1", VAN, 1)
    const cardsBefore = countCards(s)
    resolveAction(s, "p1", src, { type: "detachOpponentBrave", allHosts: true })
    finish(s)
    assert(h1.braveRefs === undefined && h2.braveRefs === undefined, "2c: 両ホストから参照が外れている")
    assert(countCards(s) === cardsBefore, `2c: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}
{
    // (2d) destroyCombinedBraves に同じ異魔神が2ホスト分で渡っても1回だけ破壊される
    const { s, h1, h2, imajin } = setupDualImajin("imajin-destroy-dup")
    const cardsBefore = countCards(s)
    destroyCombinedBraves(s, "p2", [{ host: h1, brave: imajin }, { host: h2, brave: imajin }])
    assert(s.players.p2.trashCards.filter((id) => id === IMAJIN).length === 1, "2d: トラッシュへ1枚だけ置かれる")
    assert(h1.braveRefs === undefined && h2.braveRefs === undefined, "2d: 両ホストから参照が外れている")
    assert(countCards(s) === cardsBefore, `2d: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}

console.log("=== 3. 勝敗決定時の pendingBraveKeeps：宙に消えず合体元と同じ領域へ置かれる ===")
{
    // (3a) SD11-009（猟機獣シルバー・ジャッカル）が合体スピリットをブロック破壊してライフ0にした場面
    const s = game("winner-brave-keep")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.players.p2.life = 1
    const jackal = putOnField(s, "p1", JACKAL, 5) // Lv3 BP8000+ / ブロック時BP+
    const monkey = putOnField(s, "p2", MONKEY, 1)
    const brave = createInstance(BRAVE_SD11, s.turn, 0)
    attachBrave(s, "p2", monkey, brave, { summoned: true })
    assert(getCard(JACKAL).name === "猟機獣シルバー・ジャッカル" && getCard(MONKEY).name === "ワイズ・モンキー", "前提: カード確認")
    const cardsBefore = countCards(s)
    assert(act(s, "p2", { type: "attack", instanceId: monkey.instanceId }) === null, "3a: ワイズ・モンキーがアタック")
    finish(s)
    assert(act(s, "p1", { type: "pass" }) === null, "3a: 防御側フラッシュパス")
    assert(act(s, "p2", { type: "pass" }) === null, "3a: 攻撃側フラッシュパス")
    assert(act(s, "p1", { type: "block", instanceId: jackal.instanceId }) === null, "3a: ジャッカルがブロック")
    assert(act(s, "p1", { type: "pass" }) === null, "3a: ブロック後フラッシュパス1")
    assert(act(s, "p2", { type: "pass" }) === null, "3a: ブロック後フラッシュパス2")
    finish(s)
    assert(s.winner === "p1", `3a: p1の勝利になっている（winner=${s.winner}）`)
    assert(s.pendingBraveKeeps === undefined, "3a: pendingBraveKeepsは空")
    assert(s.players.p2.trashCards.includes(BRAVE_SD11), "3a: 合体していたブレイヴがトラッシュに置かれている")
    assert(countCards(s) === cardsBefore, `3a: カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
}
{
    // (3b) 勝敗決定後の flushBraveKeeps（hand / deckBottom / trash 各行き先で総数保存）
    for (const dest of ["trash", "hand", "deckBottom"] as const) {
        const s = game(`winner-flush-${dest}`)
        const b = createInstance(BRAVE_SD11, s.turn, 0)
        s.pendingBraveKeeps = [{ pid: "p2", brave: b, wasAttacker: false, wasBlocker: false, dest }]
        const cardsBefore = countCards(s)
        s.winner = "p1"
        flushBraveKeeps(s)
        assert(s.pendingBraveKeeps === undefined, `3b(${dest}): pendingBraveKeepsが空`)
        assert(countCards(s) === cardsBefore, `3b(${dest}): カード総数が変わらない（${cardsBefore} → ${countCards(s)}）`)
    }
}

console.log("smoke part2436: OK")
