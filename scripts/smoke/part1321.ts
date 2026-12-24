// smoke パート1321（#926：ターン終了ボタンが「必ずアタック」の間、理由つきで disabled になる）
// GameView.endTurnBlocked（boolean）を endTurnBlockedReason（validateEndTurn の戻り値そのまま）に置き換え。
// 番号は part1307 は公開中の PR #928、part1308–1320 は #918 の BS30 UNITS が使うため、衝突回避で 1321。
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { validateEndTurn } from "../../server/src/logic/RuleValidator"

const TARGET = "BS01-027" // ウィル・オーブ（紫・スピリット・コスト1・Lv1 mustAttack）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "ウィル・オーブ" && getCard(TARGET).type === "spirit" && getCard(TARGET).cost === 1, "TARGETはウィル・オーブ")
    const effects = getCard(TARGET).effects as { kind: string; levels?: number[]; constraint?: { type: string } }[]
    assert(
        effects.some((e) => e.kind === "constraint" && e.levels?.includes(1) && e.constraint?.type === "mustAttack"),
        "ウィル・オーブは Lv1 に mustAttack 制約を持つ",
    )
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. ウィル・オーブ Lv1 がいる間は理由が入る（メイン・アタック両方） ===")
{
    const s = game("blocked-main")
    put(s, "p1", TARGET, 1)
    assert(
        viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === "ウィル・オーブは必ずアタックしなければなりません",
        "メインステップ：理由は validateEndTurn の戻り値そのまま",
    )
    assert(viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === validateEndTurn(s, "p1"), "理由は validateEndTurn の戻り値と一致")
    s.phase = "attack"
    assert(
        viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === "ウィル・オーブは必ずアタックしなければなりません",
        "アタックステップ：理由は同じ",
    )
    // 相手の view には出ない（自分のターンの情報で、相手に漏らさない）
    assert(viewFor(s, { kind: "player", pid: "p2" }).endTurnBlockedReason === undefined, "相手の view には理由が出ない")
}

console.log("=== 2. ウィル・オーブがいなくなると理由が消える ===")
{
    const s = game("blocked-gone")
    const orb = put(s, "p1", TARGET, 1)
    assert(viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason !== undefined, "いる間は理由がある")
    destroySpirit(s, "p1", orb.instanceId, "destroy")
    assert(validateEndTurn(s, "p1") === null, "いなくなればターン終了できる")
    assert(viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === undefined, "いなくなれば理由は消える")
}

console.log("=== 3. 通常のスピリットだけでは理由は入らない ===")
{
    const s = game("not-blocked")
    put(s, "p1", VANILLA, 1)
    assert(validateEndTurn(s, "p1") === null, "バニラだけではターン終了できる")
    assert(viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === undefined, "バニラだけでは理由は入らない")
}

console.log("すべてのチェックに合格しました 🎉（part1321）")
