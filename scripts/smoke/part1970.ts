// smoke パート1970（BSC31 u05 前半：008・017・019・024・033・043。部品 F31-2〜7。docs/design/BSC31_PLAN.md・BSC31_PARTS.md）
import {
    act, assert, createGame, createInstance, destroySpirit, effectiveBp, enableSoulCore, getCard,
    handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attackStepSkippedFor, handCardBanned } from "../../shared/rules"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SONG = "BSC28-055" // ロマンティックフライト（歌マジック・コスト2）
const YELLOW_MAGIC = "BS02-104" // アディショナルカラー（黄マジック・歌でない）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 30
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.burst = null
        p.burstSet = false
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const t = getCard(cardId).type
    if (t === "ultimate") f.ultimates.push(inst)
    else if (t === "nexus") f.nexuses.push(inst)
    else if (t === "magic") f.magics.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)
const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)
function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}
function settle(s: GameState, label: string) {
    for (let i = 0; i < 24 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `${label}: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label}: 対象選択`)
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), `${label}: カード選択`)
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), `${label}: 選択を終える`)
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}
function summon(s: GameState, pid: PlayerId, cardId: string, label: string) {
    s.players[pid].hand = [cardId, ...s.players[pid].hand]
    ok(act(s, pid, { type: "summon", handIndex: 0 }), label)
    settle(s, label)
}
function attack(s: GameState, pid: PlayerId, inst: { instanceId: string }, label: string) {
    ok(act(s, pid, { type: "attack", instanceId: inst.instanceId }), label)
    settle(s, label)
}

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name, cost] of [
    ["BSC31-008", "［恐龍歌姫］ライザ・ダイノーブ", 8],
    ["BSC31-017", "［学園制服］アメディス・ソーニャック", 3],
    ["BSC31-019", "［学園制服］タウリース・キング", 4],
    ["BSC31-024", "［夏休み］フラム・サンドリア", 4],
    ["BSC31-033", "［学園の四魔女］イルマ・イマージュ", 6],
    ["BSC31-043", "［学園制服］フォーミュリア・エグゼシータ", 4],
] as const) assert(getCard(id).name === name && getCard(id).cost === cost, `${id} は ${name}`)

console.log("=== 008-1 召喚時：BP6000以下すべてを手札へ ===")
{
    const s = game("008-1")
    const small = put(s, "p2", VAN, 1) // BP1000
    const big = put(s, "p2", "BS03-068", 5) // フォルトロス BP8000
    summon(s, "p1", "BSC31-008", "008召喚")
    assert(!onField(s, "p2", small) && s.players.p2.hand.includes(VAN), "BP6000以下は手札に戻る")
    assert(onField(s, "p2", big), "BP6000超は戻らない")
}

console.log("=== 008-2 アタック時：3体戻して次の相手アタックステップを飛ばす ===")
{
    const s = game("008-2", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-008", 3) // Lv2・自身もシャイニーハーツ コスト8
    put(s, "p1", "BSC16-X01", 1) // シャイニーハーツ コスト8
    put(s, "p1", "BSC18-X01", 1) // シャイニーハーツ コスト8
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "008でアタック")
    settle(s, "008-2")
    assert(s.players.p1.field.spirits.length === 0, "シャイニーハーツ3体がデッキの下に戻った")
    assert(s.players.p1.deck.slice(-3).length === 3, "デッキの下に3枚")
    // 次の相手ターンではアタックステップを行えない
    s.turnPlayer = "p2"
    s.phase = "main"
    s.battle = null
    s.isFlashTiming = false
    assert(attackStepSkippedFor(s, "p2"), "次の相手ターンはアタックステップを飛ばす判定")
    assert(act(s, "p2", { type: "nextPhase" }) !== null, "アタックステップへ進めない")
    assert(!attackStepSkippedFor(s, "p1"), "自分のアタックステップは飛ばない")
}
{
    // 3体戻せなければ払えない（2体しかいない）
    const s = game("008-2-no", "attack", "p1")
    const me = put(s, "p1", "BSC31-008", 3)
    put(s, "p1", "BSC16-X01", 1)
    attack(s, "p1", me, "008でアタック（2体のみ）")
    assert(s.players.p1.field.spirits.length === 2, "3体いなければ戻らない")
    s.turnPlayer = "p2"
    assert(!attackStepSkippedFor(s, "p2"), "払えなければアタックステップは飛ばない")
}

console.log("=== 017-1 トラッシュから手札へ（ダブルビビッド有償召喚） ===")
{
    const s = game("017-1")
    s.players.p1.trashCards = ["BSC31-017"]
    summon(s, "p1", "BSC31-043", "ダブルビビッドを有償召喚")
    assert(s.players.p1.hand.includes("BSC31-017") && !s.players.p1.trashCards.includes("BSC31-017"), "有償召喚で手札に戻る")
}
{
    const s = game("017-1-team")
    s.players.p1.trashCards = ["BSC31-017"]
    summon(s, "p1", VAN, "チーム外を有償召喚")
    assert(s.players.p1.trashCards.includes("BSC31-017"), "チーム外では戻らない")
}
{
    // 無償召喚では戻らない（効果で無償召喚する）
    const s = game("017-1-free")
    s.players.p1.trashCards = ["BSC31-017"]
    const src = put(s, "p1", VAN, 1)
    s.players.p1.hand = ["BSC31-043"]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    settle(s, "017-1-free")
    assert(hasCard(s, "p1", "BSC31-043"), "前提：無償召喚できた")
    assert(s.players.p1.trashCards.includes("BSC31-017"), "無償召喚では戻らない")
}

console.log("=== 017-2 アタック時：自身を戻してトラッシュの同名を無償召喚 ===")
{
    const s = game("017-2", "attack")
    const me = put(s, "p1", "BSC31-017", 2) // Lv2
    s.players.p1.trashCards = ["BSC31-018"] // ［水晶の歌姫］アメディス・ソーニャック
    attack(s, "p1", me, "017でアタック")
    assert(hasCard(s, "p1", "BSC31-018"), "トラッシュの同名が召喚される")
    assert(!hasCard(s, "p1", "BSC31-017"), "自身はデッキの下へ")
    assert(s.battle === null || s.battle.attackerInstanceId !== s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-018")?.instanceId, "召喚した個体はアタッカーにならない")
}

console.log("=== 019 フレンドとコスト変更 ===")
{
    // Lv2・自分のアタックステップ：コスト5も召喚できる
    const s = game("019-lv2", "attack")
    const me = put(s, "p1", "BSC31-019", 3) // Lv2
    s.players.p1.deck = ["BSC16-006", ...Array.from({ length: 39 }, () => VAN)] // 詩姫 コスト5
    attack(s, "p1", me, "019 Lv2でアタック")
    assert(hasCard(s, "p1", "BSC16-006"), "Lv2ではコスト5もフレンドで召喚できる")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === "BSC16-006")
    assert(summoned?.isRested === true, "疲労状態で召喚")
}
{
    // Lv1：コスト5は召喚できず破棄
    const s = game("019-lv1", "attack")
    const me = put(s, "p1", "BSC31-019", 1)
    s.players.p1.deck = ["BSC16-006", ...Array.from({ length: 39 }, () => VAN)]
    attack(s, "p1", me, "019 Lv1でアタック")
    assert(!hasCard(s, "p1", "BSC16-006") && s.players.p1.trashCards.includes("BSC16-006"), "Lv1ではコスト5は破棄される")
}
{
    // Lv1でもコスト4は召喚できる
    const s = game("019-cost4", "attack")
    const me = put(s, "p1", "BSC31-019", 1)
    s.players.p1.deck = ["BSC31-043", ...Array.from({ length: 39 }, () => VAN)] // 詩姫 コスト4
    attack(s, "p1", me, "019 Lv1でアタック（コスト4）")
    assert(hasCard(s, "p1", "BSC31-043"), "コスト4は通常どおり召喚できる")
}

console.log("=== 024-1 召喚時バウンスと効果ドロー禁止 ===")
{
    const s = game("024-1")
    const small = put(s, "p2", VAN, 1) // コスト1
    summon(s, "p1", "BSC31-024", "024召喚")
    assert(!onField(s, "p2", small), "相手スピリット1体を手札に戻す")
    s.turnPlayer = "p2"
    const handBefore = s.players.p2.hand.length
    const src = put(s, "p2", VAN, 1)
    resolveAction(s, "p2", src, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === handBefore, "次の相手ターン、効果でドローできない")
    // 自分の効果ドローは止まらない
    const mySrc = s.players.p1.field.spirits[0]!
    const myHand = s.players.p1.hand.length
    resolveAction(s, "p1", mySrc, { type: "draw", count: 1 })
    assert(s.players.p1.hand.length === myHand + 1, "自分のドローは止まらない")
}
{
    // コスト6以上を戻したときは止まらない
    const s = game("024-1-big")
    put(s, "p2", "BS03-068", 1) // コスト7
    summon(s, "p1", "BSC31-024", "024召喚（コスト7を戻す）")
    s.turnPlayer = "p2"
    const src = put(s, "p2", VAN, 1)
    const handBefore = s.players.p2.hand.length
    resolveAction(s, "p2", src, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === handBefore + 1, "コスト6以上を戻したときは効果ドローできる")
}

console.log("=== 024-2 相手による破壊時：四魔女を無償召喚 ===")
{
    const s = game("024-2")
    const me = put(s, "p1", "BSC31-024", 3) // Lv2
    s.players.p1.hand = ["BSC31-033"]
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "024-2")
    assert(hasCard(s, "p1", "BSC31-033"), "手札の四魔女を無償召喚できる")
}

console.log("=== 033-1 歌マジック無償使用 ===")
{
    const s = game("033-1", "attack", "p2")
    put(s, "p1", "BSC31-033", 1)
    const attacker = put(s, "p2", VAN, 1)
    s.players.p1.hand = [SONG]
    s.players.p1.reserve = 0
    ok(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "相手がアタック")
    settle(s, "033-1-attack")
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    settle(s, "033-1")
    assert(err === null, `歌マジックを無償で使用できる${err ? `（${err}）` : ""}`)
}
{
    const s = game("033-1-nosong", "attack", "p2")
    put(s, "p1", "BSC31-033", 1)
    const attacker = put(s, "p2", VAN, 1)
    s.players.p1.hand = [YELLOW_MAGIC]
    s.players.p1.reserve = 0
    ok(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "相手がアタック")
    settle(s, "033-1-nosong-attack")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "歌でないマジックは無償にならない")
}
{
    // メインステップでは無償にならない
    const s = game("033-1-main", "main", "p1")
    put(s, "p1", "BSC31-033", 1)
    s.players.p1.hand = [SONG]
    s.players.p1.reserve = 0
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) !== null, "メインステップでは無償にならない")
}

console.log("=== 033-2 歌マジック配置中の免疫 ===")
{
    const s = game("033-2")
    put(s, "p1", "BSC31-033", 3) // Lv3
    const ally = put(s, "p1", "BSC31-024", 1) // トワイライトゴシック
    put(s, "p1", SONG, 0)
    const opp = put(s, "p2", VAN, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { family: "私服" } })
    settle(s, "033-2")
    assert(onField(s, "p1", ally), "歌マジックがある間、相手スピリットの効果を受けない")
}
{
    const s = game("033-2-none")
    put(s, "p1", "BSC31-033", 3)
    const ally = put(s, "p1", "BSC31-024", 1)
    const opp = put(s, "p2", VAN, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { family: "私服" } })
    settle(s, "033-2-none")
    assert(!onField(s, "p1", ally), "歌マジックが無ければ効果を受ける")
}

console.log("=== 043-1 召喚時オープン3枚 ===")
{
    const s = game("043-1")
    s.players.p1.deck = [VAN, "BSC31-044", VAN, ...Array.from({ length: 37 }, () => VAN)]
    summon(s, "p1", "BSC31-043", "043召喚")
    assert(s.players.p1.hand.includes("BSC31-044"), "ダブルビビッド1枚を手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VAN).length >= 2, "残りは破棄")
}

console.log("=== 043-2 アタック時：制服でない同名を無償召喚 ===")
{
    const s = game("043-2", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-043", 3) // Lv3
    s.players.p1.hand = ["BSC31-X04"] // 制服でないフォーミュリア
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "043でアタック")
    settle(s, "043-2")
    assert(hasCard(s, "p1", "BSC31-X04"), "制服でない同名が召喚される")
    assert(s.players.p1.hand.includes("BSC31-043"), "自身は手札に戻る")
}
{
    // 制服版しか手札に無ければ出ない
    const s = game("043-2-uniform", "attack")
    const me = put(s, "p1", "BSC31-043", 3)
    s.players.p1.hand = ["BSC31-043"]
    attack(s, "p1", me, "043でアタック（制服版のみ）")
    assert(!hasCard(s, "p1", "BSC31-X04"), "制服版は召喚されない")
}

console.log("すべてのチェックに合格しました 🎉（part1970）")
