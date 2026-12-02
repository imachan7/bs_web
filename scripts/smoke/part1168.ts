// smoke パート1168（BS24黄 Y3：109・110・111・X07。新しく足した部品（useCondition ownUltimateAttacking・opponentSpiritReturnedByOwnMagic・return deckBottom の upTo）と処理順）
import {
    assert,
    act,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const X07 = "BS24-X07" // アルティメット・ミカファール（黄・アルティメット・コスト6）
const PLASMA = "BS24-111" // アルティメットプラズマ（黄・マジック・コスト12）
const YELLOW1 = "BS24-040" // ウォッチーノ（黄・コスト1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X07).name === "アルティメット・ミカファール" && getCard(X07).type === "ultimate" && getCard(X07).cost === 6, "X07はコスト6のアルティメット")
    assert(getCard(PLASMA).name === "アルティメットプラズマ" && getCard(PLASMA).type === "magic" && getCard(PLASMA).cost === 12, "PLASMAはコスト12のマジック")
    assert(getCard(YELLOW1).colors[0] === "yellow" && getCard(YELLOW1).cost === 1, "YELLOW1はコスト1の黄スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "sd02", p2: "sd02" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.burst = null
    s.players.p2.burst = null
    s.players.p1.burstSet = false
    s.players.p2.burstSet = false
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. X07-2+111: ヒット後に自分のマジックで2体戻すと、ライフは1個だけ減る ===")
{
    const s = game("case1")
    const x07 = putUltimate(s, "p1", X07, 1)
    putSpirit(s, "p1", YELLOW1, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [PLASMA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x07.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュでアルティメットプラズマを使える（${err}）`)
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリット2体がデッキの下に戻る")
    assert(s.players.p2.deck.length === 41, "戻した2体がデッキの下に加わる")
    assert(s.players.p1.hand.length === 2, "戻した2体につき2枚ドローする")
    assert(s.players.p2.life === 4, "2体戻してもライフのコアは1個だけ相手のリザーブへ置かれる")
    assert(s.players.p2.reserve === 13, "戻した2体のコア（2個）とライフのコア（1個）が相手のリザーブへ")
}

console.log("=== 2. X07-2: Uトリガーがミスなら予約は張られない ===")
{
    const s = game("case2")
    const x07 = putUltimate(s, "p1", X07, 1)
    putSpirit(s, "p1", YELLOW1, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    // 相手のデッキの1枚目をコスト6にする（ミス）
    s.players.p2.deck = [X07, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = [PLASMA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x07.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュでアルティメットプラズマを使える（${err}）`)
    assert(s.players.p2.field.spirits.length === 0, "マジックの効果自体は戻る")
    assert(s.players.p2.life === 5 && s.players.p2.reserve === 12, "ミスならライフは減らない（リザーブは戻った2体のコアのみ）")
}

console.log("=== 3. 111-3: 自分のスピリットのアタック中はアルティメットプラズマを使えない ===")
{
    const s = game("case3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [PLASMA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "スピリットのアタック中は使用を断られる")
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットは戻らない")
    assert(s.players.p1.hand.length === 1, "手札も減らない")
}

console.log("=== 4. 111-2: 0体を選べば戻さず引かない ===")
{
    const s = game("case4", true)
    const x07 = putUltimate(s, "p1", X07, 1)
    putSpirit(s, "p1", YELLOW1, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [PLASMA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: x07.instanceId })
    act(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    // 戻す対象の選択でスキップするまで答える（0体）
    let guard = 0
    while (s.pendingChoice && !s.winner) {
        if (++guard > 20) break
        const pending = s.pendingChoice as { pid: PlayerId; kind: string; prompt?: string; candidates?: string[] }
        const skip = pending.kind === "target" && (pending.prompt ?? "").includes("デッキ戻し")
        const picked = skip ? undefined : pending.candidates?.[0]
        const error = handleAction(s, pending.pid, picked !== undefined ? { type: "resolveChoice", instanceId: picked } : { type: "resolveChoice" })
        if (error) break
    }
    assert(s.players.p2.field.spirits.length === 2, "0体なら相手のスピリットは戻らない")
    assert(s.players.p1.hand.length === 0, "0体ならドローしない（手札は減るだけ）")
    assert(s.players.p2.life === 5, "戻していないのでライフも減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1168）")
