// smoke パート1431（#1258：AIがトリガーカウンターの支払いを断る候補を選び続けて進行不能になる）
// 窓の候補は「消滅させてでも払えるか」で入るが、AIは支払い待ちで消滅させる払い方を断る。
// 断るとカードは手札に戻って窓が再び開くため、払うつもりのない候補をAIの手に出さないことを確認する
import { act, assert, createGame, createInstance, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const SWALLOW = "BS28-082" // スワロウテイル（青・マジック・コスト3・トリガーカウンター）
const NEBULA = "BS27-082" // ディフェンスネビュラ（黄・マジック・コスト2・トリガーカウンター）
const DRAGSAURUS = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv4 Uトリガー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLUE_HIT = "BS03-072" // 槍兵のジェフリー（青・コスト1・バニラ。Uトリガーの青のヒット札）

// p1のドラグサウルスがアタックし、Uトリガーが青の札でヒットして窓が開いた状態。
// p2（AI）のリザーブと場のスピリットのコア数で、スワロウテイルの払い方を変える
function windowGame(seed: string, reserve: number, spiritCores: number, hand: string[]): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "AI" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.interactiveTargets = true
    s.players.p1.reserve = 10
    s.players.p2.reserve = reserve
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = [BLUE_HIT, ...Array.from({ length: 39 }, () => VANILLA)]
    const drag = createInstance(DRAGSAURUS, s.turn, 3)
    s.players.p1.field.ultimates.push(drag)
    const spirit = createInstance(VANILLA, s.turn, spiritCores)
    s.players.p2.field.spirits.push(spirit)
    refreshLevelAsOverrides(s)
    s.players.p2.hand = hand
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: drag.instanceId })
    assert(err === null, "ドラグサウルスでアタックできる")
    assert(s.pendingChoice?.pid === "p2", "トリガーカウンターの窓がAIに開いている")
    return s
}

console.log("=== 1. 消滅させないと払えない候補はAIの手に出ず、窓を閉じて進む ===")
{
    // リザーブ0・場のスピリットにコア3個：コスト3はそのスピリットを消滅させれば払えるが、AIは断る払い方
    const s = windowGame("ai-counter-vanish", 0, 3, [SWALLOW])
    const options = enumerateLegalMoves(s, "p2").map((m) => (m.action.type === "resolveChoice" ? m.action.option : undefined))
    assert(!options.includes("発動する"), "消滅が要る候補はAIの手に出ない")
    assert(options.includes("使わない"), "使わない手は残る")
    const acted = pumpAiSync(s, "p2", 30)
    assert(acted < 30, "AIが窓で繰り返さずに進む")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(s.players.p2.hand.includes(SWALLOW), "スワロウテイルは手札に残る")
    // 場のスピリットはヒット効果（コスト1以下の破壊）で破壊される。支払いの消滅ではない
}

console.log("=== 2. リザーブで払える候補は今までどおりAIが使う ===")
{
    const s = windowGame("ai-counter-rich", 10, 1, [SWALLOW])
    const options = enumerateLegalMoves(s, "p2").map((m) => (m.action.type === "resolveChoice" ? m.action.option : undefined))
    assert(options.includes("発動する"), "払える候補はAIの手に出る")
    const acted = pumpAiSync(s, "p2", 30)
    assert(acted < 30, "AIが窓で繰り返さずに進む")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(s.players.p2.trashCards.includes(SWALLOW), "スワロウテイルを使ってトラッシュへ行く")
    assert(s.players.p2.reserve === 7, "コスト3をリザーブから払っている")
}

console.log("=== 3. 複数候補では払える方だけが手に出て、使ったあとの窓でも繰り返さない ===")
{
    // リザーブ2・場のスピリットにコア1個：スワロウテイル（コスト3）は消滅が要り、
    // ディフェンスネビュラ（コスト2）はリザーブで払える
    const s = windowGame("ai-counter-two", 2, 1, [SWALLOW, NEBULA])
    const options = enumerateLegalMoves(s, "p2").map((m) => (m.action.type === "resolveChoice" ? m.action.option : undefined))
    assert(!options.includes("スワロウテイル"), "消滅が要る候補はAIの手に出ない")
    assert(options.includes("ディフェンスネビュラ"), "払える候補はAIの手に出る")
    const acted = pumpAiSync(s, "p2", 30)
    assert(acted < 30, "AIが窓で繰り返さずに進む")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(s.players.p2.trashCards.includes(NEBULA), "ディフェンスネビュラを使ってトラッシュへ行く")
    assert(s.players.p2.hand.includes(SWALLOW), "スワロウテイルは手札に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1431）")
