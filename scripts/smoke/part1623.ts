// ライフ減少まわりの封印2枚（BS35-X04 未の十二神皇グロリアス・シープ・BS35-073 No.7 グッドラックアイランド）
// - kind:"lifeDamageDeckMillGuard"（相手によるライフ減少をデッキ上6枚破棄で防ぐ：アタック・効果の両方。Q5832）
// - globalConstraint:"opponentLifeDamageToVoid"（【封印時】Lv2自ア、相手ライフ減少コアはリザーブでなくボイド。Q22727・Q22728）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHEEP = "BS35-X04"
const ISLAND = "BS35-073"
const VANILLA = "BS01-002"

function game(name: string, interactive = false): GameState {
    const s = createGame(name, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array(30).fill(VANILLA)
    s.players.p2.deck = Array(30).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function sealLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

console.log("=== 前提: カードの機械確認 ===")
for (const [label, id] of [["SHEEP", SHEEP], ["ISLAND", ISLAND], ["VANILLA", VANILLA]] as const) {
    assert(getCard(id).cardId === id, label)
}

console.log("=== 1. BS35-X04 ②：動く場面（アタック・シンボル2つでも6枚破棄／効果減少／対話あり） ===")
{
    // 1a: 相手アタックステップ・シンボル2つのアタック（Q5832：12枚ではなく6枚破棄でライフが減らない）
    const s = game("sheep-attack-q5832")
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    const atk = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", atk, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "symbolAdd" }] }) // シンボル2つ
    put(s, "p2", SHEEP, 1)
    s.players.p2.deck = Array(15).fill(VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言成功")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける成功")
    assert(s.players.p2.life === 5, "Q5832: ライフは減らない")
    assert(s.players.p2.deck.length === 9 && s.players.p2.trashCards.length === 6, "Q5832: シンボル2つでも破棄は6枚だけ")

    // 1b: 相手アタックステップ・相手の効果（lifeCrush）によるライフ減少も防ぐ
    const s2 = game("sheep-effect")
    s2.turn = 3
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    const src = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", SHEEP, 1)
    s2.players.p2.deck = Array(10).fill(VANILLA)
    resolveAction(s2, "p1", src, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s2.players.p2.life === 5, "相手の効果によるライフ減少も防ぐ")
    assert(s2.players.p2.deck.length === 4 && s2.players.p2.trashCards.length === 6, "デッキ上6枚がトラッシュへ")

    // 1c: 対話あり（アタックで破棄を選ぶ／断る）
    const s3 = game("sheep-interactive-yes", true)
    s3.turn = 3
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    const atk3 = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", SHEEP, 1)
    s3.players.p2.deck = Array(10).fill(VANILLA)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "対話アタック宣言")
    assert(takeLifeAndResolve(s3, "p2") === null, "対話ライフ受けで選択待ち")
    assert(s3.pendingChoice?.pid === "p2", "防御側（p2）に確認が出る")
    const optYes = "未の十二神皇グロリアス・シープ：デッキ上6枚を破棄してライフを守る"
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: optYes }) === null, "破棄選択成功")
    assert(s3.players.p2.life === 5 && s3.players.p2.deck.length === 4, "破棄選択でライフを守った")

    const s4 = game("sheep-interactive-no", true)
    s4.turn = 3
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    const atk4 = put(s4, "p1", VANILLA, 1)
    put(s4, "p2", SHEEP, 1)
    s4.players.p2.deck = Array(10).fill(VANILLA)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "対話アタック宣言2")
    assert(takeLifeAndResolve(s4, "p2") === null, "対話ライフ受けで選択待ち2")
    assert(handleAction(s4, "p2", { type: "resolveChoice", option: "破棄しない（ライフを減らす）" }) === null, "拒否選択成功")
    assert(s4.players.p2.life === 4 && s4.players.p2.deck.length === 10, "断ればデッキは減らずライフが減る")
}

console.log("=== 2. BS35-X04 ②：動かない場面（デッキ5枚以下・相手メイン・自分の効果） ===")
{
    // 2a: デッキが5枚以下なら払えない（COST_MODEL）
    const s = game("sheep-deck-short")
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", SHEEP, 1)
    s.players.p2.deck = Array(5).fill(VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "デッキ不足アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "デッキ不足ライフ受け")
    assert(s.players.p2.life === 4 && s.players.p2.deck.length === 5, "デッキ5枚では払えずライフが減る")

    // 2b: 相手のメインステップ（アタックステップ以外）は動かない
    const s2 = game("sheep-main-step")
    s2.turn = 3
    s2.phase = "main"
    s2.turnPlayer = "p1"
    const src2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", SHEEP, 1)
    s2.players.p2.deck = Array(10).fill(VANILLA)
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.players.p2.life === 4 && s2.players.p2.deck.length === 10, "相手メインステップでは発火しない")

    // 2c: 自分の効果で自分のライフを減らすときは動かない
    const s3 = game("sheep-own-effect")
    s3.turn = 3
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    const selfSrc = put(s3, "p2", SHEEP, 1)
    s3.players.p2.deck = Array(10).fill(VANILLA)
    resolveAction(s3, "p2", selfSrc, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s3.players.p2.life === 4 && s3.players.p2.deck.length === 10, "自分の効果による減少では発火しない")
}

console.log("=== 3. BS35-073 ②：動く場面（封印時Lv2自ア：アタック・効果・Q22727・Q22728） ===")
{
    // 3a: アタックでの相手ライフ減少 → リザーブでなくボイドへ
    const s = game("island-attack")
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.soulCore = { zone: "life" } // 封印中
    putNexus(s, "p1", ISLAND, 2) // Lv2
    const atk = put(s, "p1", VANILLA, 1)
    const resBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフ受け")
    assert(s.players.p2.life === 4 && s.players.p2.reserve === resBefore, "アタック減少コアはリザーブに増えずボイドへ")

    // 3b: 効果（lifeCrush / opponentLifeToReserve / removeCores）での相手ライフ減少もボイドへ
    const s2 = game("island-effect")
    s2.turn = 3
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    s2.players.p1.soulCore = { zone: "life" }
    putNexus(s2, "p1", ISLAND, 2)
    const src = put(s2, "p1", VANILLA, 1)
    const r2 = s2.players.p2.reserve
    resolveAction(s2, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    resolveAction(s2, "p1", src, { type: "opponentLifeToReserve", count: 1 })
    resolveAction(s2, "p1", src, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(s2.players.p2.life === 2 && s2.players.p2.reserve === r2, "効果3経路すべてでリザーブに増えずボイドへ")

    // 3c: Q22727（相手ライフがソウルコア1個だけ → ライフは減らせてソウルコアはリザーブへ）
    const s3 = game("island-q22727")
    s3.turn = 3
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    s3.players.p1.soulCore = { zone: "life" }
    putNexus(s3, "p1", ISLAND, 2)
    const src3 = put(s3, "p1", VANILLA, 1)
    s3.players.p2.life = 1
    sealLife(s3, "p2")
    const r3 = s3.players.p2.reserve
    resolveAction(s3, "p1", src3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.players.p2.life === 0, "Q22727: ソウルコアだけでもライフは減らせる")
    assert(s3.players.p2.reserve === r3 + 1 && s3.players.p2.soulCore?.zone === "reserve", "Q22727: ソウルコアはボイドでなくリザーブへ")

    // 3d: Q22728（相手ライフに通常コア＋ソウルコア、対話ありでソウルコアをリザーブへ選べる）
    const s4 = game("island-q22728", true)
    s4.turn = 3
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    sealLife(s4, "p1")
    putNexus(s4, "p1", ISLAND, 2)
    const src4 = put(s4, "p1", VANILLA, 1)
    s4.players.p2.life = 3
    sealLife(s4, "p2")
    const r4 = s4.players.p2.reserve
    resolveAction(s4, "p1", src4, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s4.pendingChoice?.pid === "p2", "Q22728: ソウルコアを含めるかの確認が相手に出る")
    assert(handleAction(s4, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める（リザーブへ）" }) === null, "Q22728: ソウルコア選択成功")
    assert(s4.players.p2.life === 2 && s4.players.p2.reserve === r4 + 1 && s4.players.p2.soulCore?.zone === "reserve", "Q22728: ソウルコアはリザーブへ")
}

console.log("=== 4. BS35-073 ②：動かない場面（未封印・Lv1・メインステップ） ===")
{
    // 4a: 未封印（ソウルコアがリザーブ）
    const s1 = game("island-unsealed")
    s1.turn = 3
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    s1.players.p1.soulCore = { zone: "reserve" }
    putNexus(s1, "p1", ISLAND, 2)
    const src1 = put(s1, "p1", VANILLA, 1)
    const r1 = s1.players.p2.reserve
    resolveAction(s1, "p1", src1, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s1.players.p2.life === 4 && s1.players.p2.reserve === r1 + 1, "未封印では通常どおりリザーブへ")

    // 4b: Lv1（コア0個）
    const s2 = game("island-lv1")
    s2.turn = 3
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    s2.players.p1.soulCore = { zone: "life" }
    putNexus(s2, "p1", ISLAND, 0)
    const src2 = put(s2, "p1", VANILLA, 1)
    const r2 = s2.players.p2.reserve
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.players.p2.life === 4 && s2.players.p2.reserve === r2 + 1, "Lv1では通常どおりリザーブへ")

    // 4c: メインステップ
    const s3 = game("island-main")
    s3.turn = 3
    s3.phase = "main"
    s3.turnPlayer = "p1"
    s3.players.p1.soulCore = { zone: "life" }
    putNexus(s3, "p1", ISLAND, 2)
    const src3 = put(s3, "p1", VANILLA, 1)
    const r3 = s3.players.p2.reserve
    resolveAction(s3, "p1", src3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.players.p2.life === 4 && s3.players.p2.reserve === r3 + 1, "メインステップでは通常どおりリザーブへ")
}

console.log("すべてのチェックに合格しました 🎉（part1623）")
