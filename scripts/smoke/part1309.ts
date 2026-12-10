// smoke パート1309（BS30 u02：F1 distinctColors・F2 costMod zones）
// 新しく足した部品だけを確かめる（既存の部品だけの節は書かない。#933）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    resolveAction,
    runTurnStart,
    act,
} from "./helpers"
import { effectiveCost } from "../../server/src/logic/RuleValidator"
import type { GameState, PlayerId } from "./helpers"

const LOLO = "BS30-040" // 調査員見習いロロ（スピリット・コスト3）
const FALCHION = "BS30-005" // 神剣龍ファルシオン（スピリット・コスト6）
const EAGLEN = "BS29-X02" // 大剣聖イーグレン（スピリット・コスト9）
const OVERLAY = "BS29-X03" // 究極輝神アルティメット・オーバーレイ（アルティメット・コスト9）
const OZZANIA = "BS30-002" // 調査員オッザニア（赤・調査員・コスト3）
const RATHEN = "BS29-018" // 調査員ラーテン（緑・調査員・コスト3）
const FLICK = "BS29-011" // 調査員フリック（紫・調査員・コスト3）
const COCASA = "BS23-009" // コーカサストリケラ（赤/緑・コスト8）

function fieldSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

console.log("=== F1：色が互いに異なる調査員を1枚ずつ手札に戻す（040-1(a)） ===")
{
    // トラッシュに赤・緑・紫の調査員と、除外対象のロロ自身
    const s = createGame("t1309-f1-three", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p1.trashCards.push(OZZANIA, RATHEN, FLICK, LOLO)
    s.players.p1.hand[0] = LOLO
    assert(getCard(LOLO).name === "調査員見習いロロ", "ロロは調査員見習いロロ")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ロロを召喚（召喚時が発揮する）")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === LOLO), "ロロが場に出た")
    const hand = s.players.p1.hand
    assert(hand.includes(OZZANIA) && hand.includes(RATHEN) && hand.includes(FLICK), "赤・緑・紫の調査員3枚が手札に戻る")
    assert(s.players.p1.trashCards.includes(LOLO), "ロロ自身は名前除外でトラッシュに残る")
    assert(!s.players.p1.trashCards.includes(OZZANIA) && !s.players.p1.trashCards.includes(RATHEN), "戻った調査員はトラッシュに無い")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}
{
    // 同じ色が2枚あっても1枚だけ（赤×2＋緑 → 2枚まで）
    const s = createGame("t1309-f1-dup", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p1.trashCards.push(OZZANIA, OZZANIA, RATHEN)
    s.players.p1.hand[0] = LOLO
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ロロを召喚（同じ色2枚の場面）")
    const hand = s.players.p1.hand
    assert(hand.filter((id) => id === OZZANIA).length === 1 && hand.includes(RATHEN), "赤1枚＋緑1枚の2枚だけ戻る")
    assert(s.players.p1.trashCards.filter((id) => id === OZZANIA).length === 1, "もう1枚の赤はトラッシュに残る")
}

console.log("=== F1：多色カードの割り当て（二部マッチング） ===")
{
    // 多色カードは1色ぶんにしかならない。赤/緑＋緑単色 → 2枚とも戻せる
    // （多色の調査員は現行データに無いため、汎用の moveCards 経路で確かめる。ロロは除外対象）
    const s = createGame("t1309-f1-multi", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.players.p1.trashCards.push(COCASA, RATHEN)
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", count: 6, upTo: true, dest: "hand", pick: { cardType: "spirit", distinctColors: true } })
    assert(s.players.p1.hand.includes(COCASA) && s.players.p1.hand.includes(RATHEN), "赤/緑＋緑単色 → 2枚とも戻せる")
}
{
    // 赤/緑・赤・緑 → 3枚は不可（2色しか無い）、2枚まで
    const s = createGame("t1309-f1-multi-cap", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.players.p1.trashCards.push(COCASA, OZZANIA, RATHEN)
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", count: 6, upTo: true, dest: "hand", pick: { cardType: "spirit", distinctColors: true } })
    const returned = s.players.p1.hand.filter((id) => [COCASA, OZZANIA, RATHEN].includes(id))
    assert(returned.length === 2 && returned.includes(RATHEN) && returned.includes(OZZANIA), "赤/緑・赤・緑 → 2枚までしか戻らない")
    assert(s.players.p1.trashCards.length === 1, "残り1枚はトラッシュに残る")
}

console.log("=== F2：手札/デッキにあるイーグレンとオーバーレイをコスト4にする（005-1） ===")
{
    // 手札のイーグレンをコスト4で召喚できる（印刷コスト9）
    const s = createGame("t1309-f2-hand", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    fieldSpirit(s, "p1", FALCHION, 1)
    assert(effectiveCost(s, "p1", getCard(EAGLEN)) === 4, "ファルシオンがいる間、手札のイーグレンはコスト4")
    s.players.p1.reserve = 5
    s.players.p1.hand[0] = EAGLEN
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "イーグレンをコスト4で召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === EAGLEN), "イーグレンが場に出た")
}
{
    // ファルシオンがいなければ印刷コストのまま（手札のコントロール）
    const s = createGame("t1309-f2-hand-off", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    assert(effectiveCost(s, "p1", getCard(EAGLEN)) === 9, "ファルシオンがいなければ手札のイーグレンはコスト9")
    s.players.p1.reserve = 5
    s.players.p1.hand[0] = EAGLEN
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "リザーブ5ではコスト9を払えず召喚できない")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === EAGLEN), "イーグレンは場に出ていない")
}
{
    // デッキからオープンした札もコスト4（Q5196）。オーバーレイは召喚条件（赤スピリット1体以上）をファルシオンが満たす
    const s = createGame("t1309-f2-deck", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    const falchion = fieldSpirit(s, "p1", FALCHION, 1)
    assert(effectiveCost(s, "p1", getCard(OVERLAY), false, [], false, false, false, "deck") === 3, "デッキ出どころのオーバーレイは置き換え4から赤軽減1でコスト3")
    assert(effectiveCost(s, "p1", getCard(EAGLEN), false, [], false, false, false, "deck") === 4, "デッキ出どころのイーグレンはコスト4")
    s.players.p1.reserve = 10
    s.revealedCards = { pid: "p1", cardIds: [OVERLAY] }
    resolveAction(s, "p1", falchion, { type: "moveCards", from: "revealed", count: 1, dest: "summon", pay: "cost", pick: { name: "究極輝神アルティメット・オーバーレイ" } })
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === OVERLAY), "オープンしたオーバーレイを召喚できた")
}
{
    // トラッシュからは印刷コスト（4にならない）。バーストも同じ「その他」扱い
    const s = createGame("t1309-f2-trash", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    fieldSpirit(s, "p1", FALCHION, 1)
    assert(effectiveCost(s, "p1", getCard(EAGLEN), false, [], false, false) === 9, "トラッシュ出どころのイーグレンはコスト9のまま")
    assert(effectiveCost(s, "p1", getCard(OVERLAY), false, [], false, false) === 8, "トラッシュ出どころのオーバーレイは置き換えが効かずコスト9から赤軽減1で8")
}
{
    // ファルシオンが場を離れれば元に戻る
    const s = createGame("t1309-f2-leaves", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    const falchion = fieldSpirit(s, "p1", FALCHION, 1)
    assert(effectiveCost(s, "p1", getCard(EAGLEN)) === 4, "ファルシオンがいる間はコスト4")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== falchion.instanceId)
    assert(effectiveCost(s, "p1", getCard(EAGLEN)) === 9, "ファルシオンが場を離れればコスト9に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1309）")
