// smoke パート1291（BS29 u02：N1【分散】（新規キーワード＋logic/keywords/bunsan.ts）と
// F4 の3欄（effectGrant.granted.oncePerTurn・magicFreeUseFromHandOrTegamoto の handOnly・
// globalConstraint の suppressSpiritSoul）。issue #866）
// 新しく足した部品だけを、動く場面と動かない場面で確認する。
// 既存部品だけで書けた節（031-1・033-2・X01-2・070-2）のテストは書かない（承認どおり）
import { assert, createGame, createInstance, effectiveCost, fireBurstOnEvent, fireTrigger, getCard, placeBurst, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { useMagicByEffect } from "../../server/src/logic/magic/effectUse"

const MISUEL = "BS29-031" // 天使ミスエル（Lv2【分散：2】）
const SANDARUKU = "BS29-X01" // 大天使サン・ダルク（Lv2・3で【分散】持ちにバトル開始時・無償使用をターン1回付与）
const ONGAKUDO = "BS29-070" // リズミック音楽堂（suppressSpiritSoul）
const GOBLET = "BS12-084" // マーキュリーゴブレット（フラッシュ：相手のスピリット1体を破壊）
const SANZATSU = "BS15-074" // 三札之術（バースト：相手の疲労/コスト5以下のスピリット1体を破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const WIZEL = "BS25-035" // 天使ウィズエル（【スピリットソウル：黄】持ち・コスト1）

const DRAW_MAGIC = "TEST-U02-DRAW" // フラッシュ：ドロー1（【分散】の対象にならない形）
const MAIN_MAGIC = "TEST-U02-MAIN" // メインのみ：ドロー1（フラッシュ限定の確認用）
const DESTROY2 = "TEST-U02-D2" // フラッシュ：相手のスピリット2体を破壊（最初から2体）
const SOUL3 = "TEST-U02-SOUL3" // コスト3の【スピリットソウル：黄】
const SOUL4 = "TEST-U02-SOUL4" // コスト4の【スピリットソウル：黄】
const ULT6 = "TEST-U02-ULT6" // コスト8・黄軽減4のアルティメット

CARD_DB.set(DRAW_MAGIC, { ...getCard("BS03-142"), cardId: DRAW_MAGIC, name: "テストドロー", cost: 0, reduction: [], effects: [{ id: "TEST-U02-DRAW-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }] } as never)
CARD_DB.set(MAIN_MAGIC, { ...getCard("BS03-142"), cardId: MAIN_MAGIC, name: "テストメイン", cost: 0, reduction: [], effects: [{ id: "TEST-U02-MAIN-e1", kind: "magic", timing: "main", action: { type: "draw", count: 1 } }] } as never)
CARD_DB.set(DESTROY2, { ...getCard(GOBLET), cardId: DESTROY2, name: "テスト2体破壊", cost: 0, reduction: [], effects: [{ id: "TEST-U02-D2-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 2 } }] } as never)
const soulBase = (id: string, cost: number) => ({ ...getCard(WIZEL), cardId: id, name: id, cost, levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [{ id: `${id}-e1`, kind: "symbolWhenSummoning", levels: [1], color: "yellow", count: 1, pick: { cardType: "ultimate" } }] })
CARD_DB.set(SOUL3, soulBase(SOUL3, 3) as never)
CARD_DB.set(SOUL4, soulBase(SOUL4, 4) as never)
CARD_DB.set(ULT6, { ...getCard("BS24-068"), cardId: ULT6, name: "テストアルティメット", cost: 8, reduction: ["yellow", "yellow", "yellow", "yellow"] } as never)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MISUEL).effects.some((e) => e.kind === "keyword" && e.keyword === "bunsan" && e.count === 2), "ミスエルは【分散：2】")
    assert(getCard(SANDARUKU).effects.some((e) => e.kind === "effectGrant" && e.granted?.oncePerTurn === true && ((e.granted?.action ?? {}) as { handOnly?: true }).handOnly === true), "サン・ダルクは handOnly＋ターン1回の付与")
    assert(getCard(ONGAKUDO).effects.some((e) => e.kind === "globalConstraint" && e.constraint?.type === "suppressSpiritSoul"), "音楽堂は suppressSpiritSoul")
}

console.log("=== 1. 【分散】動く：バトル中、分散2のミスエルがアタック中に使う1体破壊マジックは2体を破壊する ===")
{
    const s = game("u02-bunsan-ok")
    const misuel = put(s, "p1", MISUEL, 2) // Lv2【分散：2】
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    useMagicByEffect(s, "p1", GOBLET, "flash", false)
    assert(s.players.p2.field.spirits.length === 1, "相手スピリット3体のうち2体が破壊された")
    assert(s.players.p1.trashCards.includes(GOBLET), "使ったマジックはトラッシュにある")
}

console.log("=== 2. 【分散】動かない：バースト発動では対象は増えない（Q907） ===")
{
    const s = game("u02-bunsan-burst")
    const attacker = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const misuel = put(s, "p1", MISUEL, 2) // ブロッカーとしてバトル参加
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: misuel.instanceId, directed: false }
    placeBurst(s, "p1", SANZATSU)
    fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p2.field.spirits.length === 1, "バーストの破壊は1体だけ（2体に増えていない）")
}

console.log("=== 3. 【分散】動かない：バトル外では増えない／最初から2体のマジックは増えない ===")
{
    const s = game("u02-bunsan-nobattle")
    put(s, "p1", MISUEL, 2)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.battle = null
    useMagicByEffect(s, "p1", GOBLET, "flash", false)
    assert(s.players.p2.field.spirits.length === 1, "バトル外では1体だけ破壊")

    const t = game("u02-bunsan-two")
    const misuel2 = put(t, "p1", MISUEL, 2)
    put(t, "p2", VANILLA, 1)
    put(t, "p2", VANILLA, 1)
    put(t, "p2", VANILLA, 1)
    t.battle = { attackerInstanceId: misuel2.instanceId, blockerInstanceId: null, directed: false }
    useMagicByEffect(t, "p1", DESTROY2, "flash", false)
    assert(t.players.p2.field.spirits.length === 1, "最初から2体のマジックは2体のまま（3体に増えない。Q917）")
}

console.log("=== 4. X01-3 動く：付与されたスピリットはバトル開始時に手札のマジックを無償で使える ===")
{
    const s = game("u02-grant-ok")
    put(s, "p1", SANDARUKU, 2) // Lv2
    const misuel = put(s, "p1", MISUEL, 2)
    s.players.p1.hand = [DRAW_MAGIC]
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    const deckBefore = s.players.p1.deck.length
    fireTrigger(s, "p1", misuel, "onBattleStart")
    assert(s.players.p1.trashCards.includes(DRAW_MAGIC), "手札のマジックが無償で使われた")
    assert(s.players.p1.deck.length === deckBefore - 1, "マジックの効果（ドロー1）が解決した")
    assert(!s.players.p1.hand.includes(DRAW_MAGIC), "手札にマジックは残っていない")
}

console.log("=== 5. X01-3 動かない：同じスピリットは同じターンの2回目のバトルでは使えない（Q5189） ===")
{
    const s = game("u02-grant-once")
    put(s, "p1", SANDARUKU, 2)
    const misuel = put(s, "p1", MISUEL, 2)
    s.players.p1.hand = [DRAW_MAGIC]
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    fireTrigger(s, "p1", misuel, "onBattleStart")
    assert(s.players.p1.trashCards.includes(DRAW_MAGIC), "1回目のバトルでは使えた")
    // 2回目のバトル（同じターン）
    s.players.p1.hand = [DRAW_MAGIC]
    const deckBefore = s.players.p1.deck.length
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    fireTrigger(s, "p1", misuel, "onBattleStart")
    assert(s.players.p1.hand.includes(DRAW_MAGIC), "2回目のバトルでは使えない（ターン1回）")
    assert(s.players.p1.deck.length === deckBefore, "ドローも起きていない")
}

console.log("=== 6. X01-3 動かない：手元だけにあるマジックは使えない（handOnly）／メイン効果だけのマジックはバトル中に使えない（フラッシュ限定） ===")
{
    const s = game("u02-grant-handonly")
    put(s, "p1", SANDARUKU, 2)
    const misuel = put(s, "p1", MISUEL, 2)
    s.players.p1.tegamoto = [DRAW_MAGIC]
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    const deckBefore = s.players.p1.deck.length
    fireTrigger(s, "p1", misuel, "onBattleStart")
    assert(s.players.p1.tegamoto.includes(DRAW_MAGIC) && s.players.p1.deck.length === deckBefore, "手元のマジックは無償使用の候補にならない")

    const t = game("u02-grant-flashonly")
    put(t, "p1", SANDARUKU, 2)
    const misuel2 = put(t, "p1", MISUEL, 2)
    t.players.p1.hand = [MAIN_MAGIC]
    t.battle = { attackerInstanceId: misuel2.instanceId, blockerInstanceId: null, directed: false }
    const deckBefore2 = t.players.p1.deck.length
    fireTrigger(t, "p1", misuel2, "onBattleStart")
    assert(t.players.p1.hand.includes(MAIN_MAGIC) && t.players.p1.deck.length === deckBefore2, "フラッシュ効果のないマジックはバトル中の無償使用の候補にならない")
}

console.log("=== 7. suppressSpiritSoul 動かない：コスト3以下のスピリットの【スピリットソウル】は数えない（自分の場の音楽堂でも相手側にも効く。Q22651） ===")
{
    const s = game("u02-soul-ng")
    put(s, "p1", ONGAKUDO, 0) // Lv1
    put(s, "p1", SOUL3, 1)
    assert(effectiveCost(s, "p1", getCard(ULT6)) === 6, "追加シンボルが数えられず軽減2（コスト8→6）")
    const t = game("u02-soul-ng-opp")
    put(t, "p2", ONGAKUDO, 0) // 相手の場の音楽堂
    put(t, "p1", SOUL3, 1)
    assert(effectiveCost(t, "p1", getCard(ULT6)) === 7, "相手の場の音楽堂でも自分の【スピリットソウル】は数えられない（軽減1・コスト8→7）")
    const u = game("u02-soul-base")
    put(u, "p1", SOUL3, 1)
    assert(effectiveCost(u, "p1", getCard(ULT6)) === 6, "音楽堂がなければ追加シンボル込みで軽減2（コスト8→6）")
}

console.log("=== 8. suppressSpiritSoul 動く：コスト4のスピリットの【スピリットソウル】は数える ===")
{
    const s = game("u02-soul-ok")
    put(s, "p1", ONGAKUDO, 0)
    put(s, "p1", SOUL4, 1)
    assert(effectiveCost(s, "p1", getCard(ULT6)) === 5, "コスト4は対象外なので追加シンボル込みで軽減3（コスト8→5）")
}
