// smoke パート1291（BS29 u02：N1【分散】（新規キーワード＋logic/keywords/bunsan.ts）と
// F4 の3欄（effectGrant.granted.oncePerTurn・magicFreeUseFromHandOrTegamoto の handOnly・
// globalConstraint の suppressSpiritSoul）。issue #866）
// 新しく足した部品だけを、動く場面と動かない場面で確認する。
// 既存部品だけで書けた節（031-1・033-2・X01-2）のテストは書かない（承認どおり）
// レビュー修正（PR #867）：070-2 を1エントリ（fieldEvent＋sequence。対象の軸 target:"destroyedGroup"）に
// 戻した場面、打ち消し確認を挟んでも【分散】の印（isUse）が運ばれる場面、列に並んだ付与を
// 断ったときにターン1回が戻る場面（grantId）を 9〜12 で確認する
import { act, assert, createGame, createInstance, destroyTargetsBatch, effectiveCost, fireBurstOnEvent, fireTrigger, getCard, placeBurst, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { useMagicByEffect } from "../../server/src/logic/magic/effectUse"

const MISUEL = "BS29-031" // 天使ミスエル（Lv2【分散：2】）
const MARCHEL = "BS29-033" // 天使マーチェル（Lv1【分散：2】。残る効果はLv2以上なのでLv1で使う）
const SANDARUKU = "BS29-X01" // 大天使サン・ダルク（Lv2・3で【分散】持ちにバトル開始時・無償使用をターン1回付与）
const ONGAKUDO = "BS29-070" // リズミック音楽堂（suppressSpiritSoul）
const KAGAMI = "BS02-083" // 鏡の回廊（Lv2：マジック無効化の確認を出すネクサス）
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
const QUEUE_SPIRIT = "TEST-U02-QUEUE" // 【分散】持ち＋バトル開始時の任意誘発（列に並ばせるため）

CARD_DB.set(DRAW_MAGIC, { ...getCard("BS03-142"), cardId: DRAW_MAGIC, name: "テストドロー", cost: 0, reduction: [], effects: [{ id: "TEST-U02-DRAW-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }] } as never)
CARD_DB.set(MAIN_MAGIC, { ...getCard("BS03-142"), cardId: MAIN_MAGIC, name: "テストメイン", cost: 0, reduction: [], effects: [{ id: "TEST-U02-MAIN-e1", kind: "magic", timing: "main", action: { type: "draw", count: 1 } }] } as never)
CARD_DB.set(DESTROY2, { ...getCard(GOBLET), cardId: DESTROY2, name: "テスト2体破壊", cost: 0, reduction: [], effects: [{ id: "TEST-U02-D2-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 2 } }] } as never)
const soulBase = (id: string, cost: number) => ({ ...getCard(WIZEL), cardId: id, name: id, cost, levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [{ id: `${id}-e1`, kind: "symbolWhenSummoning", on: ["summon"], levels: [1], color: "yellow", count: 1, pick: { cardType: "ultimate" } }] })
CARD_DB.set(SOUL3, soulBase(SOUL3, 3) as never)
CARD_DB.set(SOUL4, soulBase(SOUL4, 4) as never)
CARD_DB.set(ULT6, { ...getCard("BS24-068"), cardId: ULT6, name: "テストアルティメット", cost: 8, reduction: ["yellow", "yellow", "yellow", "yellow"] } as never)
CARD_DB.set(QUEUE_SPIRIT, { ...getCard(MISUEL), cardId: QUEUE_SPIRIT, name: "テスト列スピリット", effects: [{ id: "TEST-U02-QUEUE-e1", kind: "keyword", keyword: "bunsan", count: 2, levels: [1, 2, 3] }, { id: "TEST-U02-QUEUE-e2", kind: "triggered", trigger: "onBattleStart", levels: [1, 2, 3], optional: true, action: { type: "draw", count: 1 } }] } as never)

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
    const ongakuEvents = getCard(ONGAKUDO).effects.filter((e) => e.kind === "fieldEvent")
    assert(ongakuEvents.length === 1 && ongakuEvents[0]?.id === "BS29-070-e2" && ((ongakuEvents[0]?.action ?? {}) as { type?: string }).type === "sequence", "音楽堂のLv2誘発は1エントリ（ドロー→戻す の sequence）")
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

console.log("=== 9. 070-2 動く：【分散】持ち2体が同時に破壊されると、ドロー1回のあと確認1回で2体とも手札に戻る ===")
{
    const s = game("u02-ongaku-group")
    s.interactiveTargets = true
    put(s, "p1", ONGAKUDO, 2) // Lv2
    const m1 = put(s, "p1", MARCHEL, 1) // Lv1【分散：2】
    const m2 = put(s, "p1", MARCHEL, 1)
    const deckBefore = s.players.p1.deck.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: m1.instanceId }, { pid: "p1", instanceId: m2.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.deck.length === deckBefore - 1, "ドローは1回だけ（同時破壊グループにつき1回）")
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && pc.confirm === true, "手札に戻すかの確認が1つ出ている（ドローの後）")
    assert(act(s, "p1", { type: "resolveChoice", option: "戻す" }) === null, "確認に答えられる")
    assert(s.players.p1.hand.filter((c) => c === MARCHEL).length === 2, "2体とも手札に戻った")
    assert(s.players.p1.field.spirits.length === 0, "場に残っていない")
    assert(s.pendingChoice === null, "確認は1回だけ（2回目の確認は出ない）")
}

console.log("=== 10. 070-2 動かない：戻す確認を断ると、どちらも戻らない（ドローはする） ===")
{
    const s = game("u02-ongaku-decline")
    s.interactiveTargets = true
    put(s, "p1", ONGAKUDO, 2)
    const m1 = put(s, "p1", MARCHEL, 1)
    const m2 = put(s, "p1", MARCHEL, 1)
    const deckBefore = s.players.p1.deck.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: m1.instanceId }, { pid: "p1", instanceId: m2.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.deck.length === deckBefore - 1, "ドローはした")
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && pc.confirm === true, "手札に戻すかの確認が出ている")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "選ばずに断れる")
    assert(s.players.p1.hand.filter((c) => c === MARCHEL).length === 0, "どちらも手札に戻らなかった")
    assert(s.players.p1.trashCards.filter((c) => c === MARCHEL).length === 2, "2体ともトラッシュに置かれた")
    assert(s.pendingChoice === null, "確認は1回だけ")
}

console.log("=== 11. 【分散】動く：打ち消しの確認を挟んだ使用でも対象が増える（isUse の持ち回り） ===")
{
    const s = game("u02-bunsan-negate")
    s.interactiveTargets = true
    const misuel = put(s, "p1", MISUEL, 2) // Lv2【分散：2】
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", KAGAMI, 3) // Lv2（無効化の確認を出す）
    s.battle = { attackerInstanceId: misuel.instanceId, blockerInstanceId: null, directed: false }
    useMagicByEffect(s, "p1", GOBLET, "flash", false)
    const pc = s.pendingChoice
    assert(pc !== null && pc.magicNegate !== undefined && pc.pid === "p2", "無効化の確認が相手に出ている")
    assert(act(s, "p2", { type: "resolveChoice" }) === null, "無効にしないと答えられる")
    // 破壊の対象選択が出たら、先頭の候補を選び続ける
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const id = c.kind === "target" ? c.candidates[0] : undefined
        if (id === undefined) break
        act(s, c.pid, { type: "resolveChoice", instanceId: id })
    }
    assert(s.players.p2.field.spirits.length === 0, "【分散】が効いて2体とも破壊された（確認を挟んでも印が運ばれる）")
    assert(s.players.p1.trashCards.includes(GOBLET), "使ったマジックはトラッシュにある")
}

console.log("=== 12. X01-3 動かない→動く：列に並んだ付与を断るとターン1回が戻り、次のバトルでもう一度使える ===")
{
    const s = game("u02-grant-queue")
    s.interactiveTargets = true
    put(s, "p1", SANDARUKU, 2)
    const q = put(s, "p1", QUEUE_SPIRIT, 2)
    s.players.p1.hand = [DRAW_MAGIC]
    s.battle = { attackerInstanceId: q.instanceId, blockerInstanceId: null, directed: false }
    const deckBefore = s.players.p1.deck.length
    fireTrigger(s, "p1", q, "onBattleStart")
    // 先に自分の任意誘発の確認が出る（この確認で中断したため、付与は列に並ぶ）
    const pc1 = s.pendingChoice
    assert(pc1 !== null && pc1.confirm === true, "自分の誘発の発動確認が出ている")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "自分の誘発を発動できる")
    assert(s.players.p1.deck.length === deckBefore - 1, "自分の誘発（ドロー1）が解決した")
    // 列に並んでいた付与の確認が出る。ここで断ると、ターン1回の記録が戻る
    const pc2 = s.pendingChoice
    assert(pc2 !== null && pc2.confirm === true, "列から付与の発動確認が出ている")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "付与を断れる")
    assert(s.players.p1.hand.includes(DRAW_MAGIC), "マジックは使われていない")
    assert(s.pendingChoice === null, "確認は終わっている")
    // 同じターンの次のバトル：もう一度使える
    s.battle = { attackerInstanceId: q.instanceId, blockerInstanceId: null, directed: false }
    fireTrigger(s, "p1", q, "onBattleStart")
    const pc3 = s.pendingChoice
    assert(pc3 !== null && pc3.confirm === true, "次のバトルでも自分の誘発の確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "自分の誘発を発動できる")
    const pc4 = s.pendingChoice
    assert(pc4 !== null && pc4.confirm === true, "次のバトルでも付与の確認が出る（ターン1回が戻っている）")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "付与を発動できる")
    const pc5 = s.pendingChoice
    assert(pc5 !== null && (pc5.options ?? []).includes("手札：テストドロー"), "使うマジックの選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "手札：テストドロー" }) === null, "マジックを選べる")
    assert(s.players.p1.trashCards.includes(DRAW_MAGIC), "2回目のバトルではマジックが使えた")
}

console.log("すべてのチェックに合格しました 🎉（part1291）")
