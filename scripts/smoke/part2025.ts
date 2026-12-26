// smoke パート2025（BS41-069 ジャイアントヒーロー マーベラス：召喚した効果の解決中に割り込まない。Q1156・#2147）
// 「バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札にあるこのスピリットカードは、
// コストを支払わずにただちに召喚できる」は、召喚した効果が終わってから、召喚時効果などの派生より先に解決する。
// 「この効果発揮後」の区切り（settleDerived）では、その後段より前に解決できる
import { assert, createGame, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"
import type { GameAction, GameState } from "./helpers"

const MARVELOUS = "BS41-069" // ジャイアントヒーロー マーベラス（青・スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const DRAW_SPIRIT = "BS01-038" // スケル・バイパー（紫・スピリット・コスト4・召喚時1ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MARVELOUS).name === "ジャイアントヒーロー マーベラス" && getCard(MARVELOUS).type === "spirit", "MARVELOUSはジャイアントヒーロー マーベラス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(DRAW_SPIRIT).name === "スケル・バイパー" && getCard(DRAW_SPIRIT).effect.includes("『このスピリットの召喚時』"), "DRAW_SPIRITは召喚時ドロー持ち")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = [MARVELOUS]
    return s
}

const isMarvelousPrompt = (s: GameState): boolean =>
    s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.prompt.includes("ジャイアントヒーロー マーベラス：手札からコストを支払わずに召喚しますか？")

// マーベラスの確認以外の選択待ちに先頭の選択肢で答え続ける。マーベラスの確認で止まったら true
function driveUntilMarvelous(s: GameState): boolean {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        if (isMarvelousPrompt(s)) return true
        answerFirst(s)
    }
    return isMarvelousPrompt(s)
}

function answerFirst(s: GameState): void {
    const pending = s.pendingChoice
    if (!pending) return
    const response: GameAction = { type: "resolveChoice" }
    if (pending.orderPick) response.order = [...pending.orderPick.keys]
    else if (pending.kind === "target") {
        const first = pending.candidates[0]
        if (first !== undefined) response.instanceId = first
    } else if (pending.kind === "option") {
        const first = pending.options?.[0]
        if (first !== undefined) response.option = first
    } else {
        const first = pending.cardIndices?.[0]
        if (first !== undefined) response.cardIndex = first
    }
    const error = handleAction(s, pending.pid, response)
    assert(error === null, `選択への応答が通る（${pending.prompt}）`)
}

// 残りの選択待ちをすべて答える。マーベラスは summon=true なら召喚し、false なら断る。確認が出た回数を返す
function driveToEnd(s: GameState, summonMarvelous: boolean): number {
    let prompts = 0
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        if (isMarvelousPrompt(s)) {
            prompts++
            const error = handleAction(s, "p2", summonMarvelous ? { type: "resolveChoice", option: "召喚する" } : { type: "resolveChoice" })
            assert(error === null, "マーベラスの確認への応答が通る")
        } else {
            answerFirst(s)
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return prompts
}

const onField = (s: GameState, pid: "p1" | "p2", cardId: string): boolean =>
    s.players[pid].field.spirits.some((i) => i.cardId === cardId)

console.log("=== 1. 「召喚し、1枚ドローする」効果：ドローが先に解決してから聞かれる ===")
{
    const s = game("bs41-069-summon-draw")
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck = [DRAW_SPIRIT, VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand" },
            { type: "draw", count: 1 },
        ],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "マーベラスの確認が出る")
    assert(s.players.p1.hand.includes(DRAW_SPIRIT), "確認の時点でドローは解決済み（手札にスケル・バイパー）")
    assert(onField(s, "p1", VANILLA), "召喚されたロクケラトプスが場にいる")
    assert(driveToEnd(s, true) === 1, "確認は1回だけ")
    assert(onField(s, "p2", MARVELOUS), "マーベラスが召喚された")
}

console.log("=== 2. 「この効果発揮後」がある効果：その後段より前に解決できる（Q1156） ===")
{
    const s = game("bs41-069-after-effect")
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck = [DRAW_SPIRIT, VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand" },
            { type: "settleDerived" },
            { type: "draw", count: 1 },
        ],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "マーベラスの確認が出る")
    assert(s.players.p1.hand.length === 0, "確認の時点で「この効果発揮後」のドローはまだ解決していない")
    assert(driveToEnd(s, true) === 1, "確認は1回だけ")
    assert(onField(s, "p2", MARVELOUS), "マーベラスが召喚された")
    assert(s.players.p1.hand.includes(DRAW_SPIRIT), "その後にドローが解決した")
}

console.log("=== 3. 召喚だけの効果：今までどおり召喚時効果より先 ===")
{
    const s = game("bs41-069-summon-only")
    s.players.p1.hand = [DRAW_SPIRIT]
    s.players.p1.deck = [VANILLA, VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [{ type: "summon", from: "hand" }],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "マーベラスの確認が出る")
    assert(s.players.p1.hand.length === 0, "確認の時点で召喚時ドローはまだ解決していない")
    assert(driveToEnd(s, true) === 1, "確認は1回だけ")
    assert(onField(s, "p2", MARVELOUS), "マーベラスが召喚された")
    assert(s.players.p1.hand.includes(VANILLA), "その後に召喚時ドローが解決した")
}

console.log("=== 4. 複数体を同時に召喚する効果：全員出て効果が終わってから聞かれる ===")
{
    const s = game("bs41-069-simultaneous")
    s.players.p1.trashCards = [VANILLA, VANILLA]
    s.players.p1.deck = [DRAW_SPIRIT, VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "moveCards", from: "trash", dest: "summon", pay: "free", pick: { cardType: "spirit", cost: { max: 1 } }, count: 2, upTo: true },
            { type: "draw", count: 1 },
        ],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "マーベラスの確認が出る")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === VANILLA).length === 2, "確認の時点で2体とも場にいる")
    assert(s.players.p1.hand.includes(DRAW_SPIRIT), "確認の時点でドローは解決済み")
    assert(driveToEnd(s, true) === 1, "マーベラスを召喚したら2体目ぶんの確認は出ない")
    assert(onField(s, "p2", MARVELOUS), "マーベラスが召喚された")
}

console.log("=== 5. 先に召喚されたスピリットが効果の残りで場を離れても、条件は召喚時点で成立している ===")
{
    const s = game("bs41-069-summoned-left")
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand" },
            { type: "return", to: "hand", side: "own", count: 1 },
        ],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "召喚されたスピリットが戻ってもマーベラスの確認が出る")
    assert(driveToEnd(s, true) === 1, "確認は1回だけ")
    assert(onField(s, "p2", MARVELOUS), "マーベラスが召喚された")
    assert(!onField(s, "p1", VANILLA) && s.players.p1.hand.includes(VANILLA), "ロクケラトプスは手札に戻っている")
}

console.log("=== 6. 断ったら聞き直さない ===")
{
    const s = game("bs41-069-decline")
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck = [DRAW_SPIRIT, VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand" },
            { type: "draw", count: 1 },
        ],
    } as never, "テスト効果")
    assert(driveUntilMarvelous(s), "マーベラスの確認が出る")
    assert(driveToEnd(s, false) === 1, "断ったら確認は1回で終わる")
    assert(s.players.p2.hand.includes(MARVELOUS) && !onField(s, "p2", MARVELOUS), "マーベラスは手札に残る")
    assert(s.players.p1.hand.includes(DRAW_SPIRIT), "ドローは解決済み")
}

console.log("=== 7. コストを支払って召喚したときは反応しない ===")
{
    const s = game("bs41-069-paid")
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [{ type: "summon", from: "hand", payCost: true }],
    } as never, "テスト効果")
    assert(driveToEnd(s, true) === 0, "マーベラスの確認は出ない")
    assert(s.players.p2.hand.includes(MARVELOUS), "マーベラスは手札に残る")
}

console.log("すべてのチェックに合格しました 🎉（part2025）")
