// smoke パート1189（BS25 単位U14：BS25-015 モラックス・BS25-X05 ビャク・ガロウ。015-2 の blockCost fieldCoreToTrash と X05-4 の atBattleResolve 予約）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    runTurnStart,
    refreshLevelAsOverrides,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MORAX = "BS25-015" // 冥闘牛モラックス（紫・コスト6）
const BYAKU = "BS25-X05" // アルティメット・ビャク・ガロウ（緑・アルティメット・コスト7）
const BAKURUS = "BS25-054" // アルティメット・バクルス（新生/冥主のアルティメット・コスト5）
const KERATO = "BS01-002" // ロクケラトプス（赤・コスト1。Uトリガーでヒット＋クリティカルの札）
const BELL = "BS01-089" // デュアルキャノン・ベル（白・コスト4。ヒットするがクリティカルにならない札）
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MORAX).name === "冥闘牛モラックス" && getCard(MORAX).type === "spirit" && getCard(MORAX).cost === 6, "MORAXは紫コスト6のスピリット")
    assert(getCard(BYAKU).name === "アルティメット・ビャク・ガロウ" && getCard(BYAKU).type === "ultimate" && getCard(BYAKU).cost === 7, "BYAKUはコスト7のアルティメット")
    assert(getCard(BAKURUS).type === "ultimate" && (getCard(BAKURUS).family ?? []).includes("冥主"), "BAKURUSは冥主のアルティメット")
    assert(getCard(KERATO).cost === 1 && getCard(BELL).cost === 4, "ヒット札はコスト1（クリティカル）とコスト4（非クリティカル）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    // アルティメットは field.ultimates が本来の置き場（docs/design/ULTIMATE.md §2）
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュ①を閉じてからブロックを宣言する（paySources つき）。declareBlock は paySources を渡せないのでここで書く
function blockWithPay(s: GameState, instanceId: string, paySources?: { instanceId: string; count: number }[]): string | null {
    while (s.isFlashTiming && s.battle) {
        const passError = act(s, s.priorityPlayer, { type: "pass" })
        if (passError) return passError
    }
    const action = paySources === undefined ? { type: "block" as const, instanceId } : { type: "block" as const, instanceId, paySources }
    return act(s, "p2", action)
}

// ブロック宣言後のフラッシュ②を閉じてバトルを解決する
function closeFlashAndResolve(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const passError = act(s, s.priorityPlayer, { type: "pass" })
        if (passError) throw new Error(passError)
    }
}

console.log("=== 1. X05-4 クリティカル：ブロックされずライフで受けるとき、ライフが減る前に戻す ===")
{
    const s = game("x05a")
    const x05 = put(s, "p1", BYAKU, 1) // Lv3
    const a = put(s, "p2", BELL, 1) // 回復状態。ヒット効果で疲労する
    const b = put(s, "p2", KERATO, 1) // はじめから疲労状態
    b.isRested = true
    s.players.p2.deck = [KERATO, ...Array.from({ length: 39 }, () => VANILLA)] // Uトリガーでコスト1の札を置く
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x05.instanceId })
    assert(a.isRested === true, "ヒット効果で回復状態の相手が疲労する")
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.length === 0, "疲労状態の相手のスピリットすべてがバトル解決時にデッキの下に戻る")
    assert(s.players.p2.life === lifeBefore - 1, "ライフは1つ減る（戻した後に減る）")
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.trashCards[0] === KERATO, "トラッシュにはUトリガーで置いた札だけがある")
    const bottom = s.players.p2.deck.slice(-2)
    assert(bottom.includes(BELL) && bottom.includes(KERATO), "戻された2体はデッキの下にある")
    assert(s.players.p1.field.ultimates.length === 1, "ビャク・ガロウは場に残る")
}

console.log("=== 2. X05-4 クリティカル：ブロックされていたとき、BP を比べる前にブロッカーも戻る ===")
{
    const s = game("x05b")
    const x05 = put(s, "p1", BYAKU, 1)
    const a = put(s, "p2", BELL, 1) // 回復状態（ヒット効果の対象。ブロッカーの前に置く）
    const b = put(s, "p2", KERATO, 1)
    b.isRested = true
    const c = put(s, "p2", VANILLA, 1) // このブロッカー
    s.players.p2.deck = [KERATO, ...Array.from({ length: 39 }, () => VANILLA)]
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x05.instanceId })
    const blockError = blockWithPay(s, c.instanceId)
    assert(blockError === null, "疲労していないスピリットでブロックできる")
    closeFlashAndResolve(s)
    assert(s.players.p2.field.spirits.length === 0, "ブロッカーを含む疲労状態のスピリットすべてがBPを比べる前にデッキの下に戻る")
    assert(s.players.p2.life === lifeBefore, "ブロッカーがいなくなったバトルはBPを比べず、ライフは減らない")
    assert(s.players.p2.trashCards.length === 1, "ブロッカーは破壊されずデッキに戻る（BP を比べていない。トラッシュはUトリガーの札だけ）")
    assert(s.players.p1.field.ultimates.length === 1, "ビャク・ガロウは場に残る")
}

console.log("=== 3. X05-4 動かない：ヒットした札のコストが4なら戻さない ===")
{
    const s = game("x05c")
    const x05 = put(s, "p1", BYAKU, 1)
    const a = put(s, "p2", BELL, 1)
    s.players.p2.deck = [BELL, ...Array.from({ length: 39 }, () => VANILLA)] // コスト4の札＝ヒットするがクリティカルではない
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x05.instanceId })
    assert(a.isRested === true, "ヒット効果の疲労は起きる")
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.length === 1, "クリティカルではないので疲労状態のスピリットは戻らない")
    assert(s.players.p2.life === lifeBefore - 1, "ライフは1つ減る")
}

console.log("=== 4. 015-2：冥主のアルティメットのアタックには、フィールドのコア1個がブロックのコスト ===")
{
    const s = game("moraxD")
    put(s, "p1", MORAX, 3) // Lv2
    const bakurus = put(s, "p1", BAKURUS, 1) // Lv3
    const c = put(s, "p2", BELL, 1) // ブロッカー（BP3000）
    const u = put(s, "p2", "BS25-056", 2) // 相手のアルティメット（Q4752：アルティメット上のコアでもよい）
    const trashCoresBefore = s.players.p2.trashCores
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: bakurus.instanceId })
    const blockError = blockWithPay(s, c.instanceId, [{ instanceId: u.instanceId, count: 1 }])
    assert(blockError === null, "アルティメット上のコアをトラッシュに置いてブロックできる")
    assert(u.cores === 1, "支払いでアルティメットのコアが1個減る")
    assert(s.players.p2.trashCores === trashCoresBefore + 1, "支払ったコアはトラッシュに置かれる")
    closeFlashAndResolve(s)
    assert(s.players.p2.trashCards.includes(BELL), "BPを比べてブロッカーが破壊される")
}

console.log("=== 5. 015-2 動かない：コアを置かないならブロックできない ===")
{
    const s = game("moraxE")
    put(s, "p1", MORAX, 3)
    const bakurus = put(s, "p1", BAKURUS, 1)
    const c = put(s, "p2", BELL, 1)
    const d = put(s, "p2", KERATO, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: bakurus.instanceId })
    const blockError = blockWithPay(s, c.instanceId)
    assert(blockError !== null, "フィールドのコアをトラッシュに置かないとブロックできない")
    assert(!s.battle?.blockerInstanceId, "ブロックは成立していない")
    assert(c.cores === 1 && d.cores === 1, "コアは動いていない")
}

console.log("=== 6. 015-2 動かない：スピリットのアタックには要求しない ===")
{
    const s = game("moraxF")
    const morax = put(s, "p1", MORAX, 3)
    const c = put(s, "p2", BELL, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: morax.instanceId })
    const blockError = blockWithPay(s, c.instanceId)
    assert(blockError === null, "スピリットのアタックではコストを置かなくてもブロックできる")
}

console.log("=== 7. 015-2 動かない：Lv1 では要求しない ===")
{
    const s = game("moraxG")
    put(s, "p1", MORAX, 1) // Lv1
    const bakurus = put(s, "p1", BAKURUS, 1)
    const c = put(s, "p2", BELL, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: bakurus.instanceId })
    const blockError = blockWithPay(s, c.instanceId)
    assert(blockError === null, "Lv1 のモラックスはブロックのコストを要求しない")
}

console.log("すべてのチェックに合格しました 🎉（part1189）")
