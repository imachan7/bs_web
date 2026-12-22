// smoke パート1261（P13-21-e2：自分のスピリットの効果で相手のスピリットのコアが0個になったとき、持ち主が1枚ドローする。issue #815のフォローアップ）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "P13-21" // アルビノ・サイクロワインダー（紫・コスト4・スピリット）
const GAIN = "BS02-021" // 髑髏騎士ズ・ガイン（紫・コスト5・アタック時に相手のスピリット1体のコア1個を相手のリザーブに置く）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "アルビノ・サイクロワインダー" && getCard(TARGET).type === "spirit", "P13-21はアルビノ・サイクロワインダー")
    assert(getCard(GAIN).name === "髑髏騎士ズ・ガイン" && getCard(GAIN).type === "spirit", "BS02-021は髑髏騎士ズ・ガイン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

console.log("=== 1. P13-21-e2 自分のスピリットの効果で相手のスピリットのコアが0個になったとき、持ち主が1枚ドローする（成立） ===")
{
    const s = game("p13-21-pos")
    put(s, "p1", TARGET, 3)
    const gain = put(s, "p1", GAIN, 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: gain.instanceId })
    assert(err === null, "ズ・ガインでアタックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(foe), "ロクケラトプスはコアが0個になって消滅し、フィールドにいない")
    assert(s.players.p2.reserve === 11, "外れたコア1個は相手のリザーブに置かれる")
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 4, "サイクロワインダーの持ち主が1枚ドローして手札が3枚から4枚になる")
    assert(s.players.p2.hand.length === 3, "相手はドローしない")
}

console.log("=== 2. P13-21-e2（不成立: サイクロワインダーがLv1） ===")
{
    const s = game("p13-21-neg")
    put(s, "p1", TARGET, 1)
    const gain = put(s, "p1", GAIN, 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: gain.instanceId })
    assert(err === null, "ズ・ガインでアタックできる")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p2.field.spirits.includes(foe), "ロクケラトプスはコアが0個になって消滅する")
    assert(s.players.p1.hand.length === 3, "Lv1ではドローの効果が無いので、持ち主の手札は3枚のまま")
    assert(s.players.p2.hand.length === 3, "相手もドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1261）")
