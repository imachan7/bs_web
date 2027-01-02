// smoke パート2497：途中で片方がいなくなったバトルも、ふつうのバトルと同じ手順で終わる（battleFinish.ts）。
// 2027-01-02、アタッカーが消滅したときだけ後始末が抜けていた（ラグナ・セイヴァーの報告）のを機に、終わり方を1つの関数にまとめた
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { assert, createGame, handleAction, putOnField, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { ALL_CARDS, getCard } from "../../server/src/logic/GameState"
import { takeBattleLeftovers } from "../../server/src/logic/battleLeftovers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"

const V = "BS01-002" // ロクケラトプス
const WHITE = ALL_CARDS.find((c) => c.type === "spirit" && c.colors.join() === "white" && c.effect === "" && c.cost <= 3)!.cardId
const BOTH = "PX17" // Lv2･Lv3『アタック/ブロック時』バトル終了時、自分の白のスピリット1体を手札に戻すことで、回復する
const TIGER = "CB10-044" // Lv2『アタック時』バトル終了時、疲労状態の相手のスピリット1体をデッキの下に戻す
const WALL = ALL_CARDS.find((c) => c.name === "サイレントウォール")!.cardId

function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = handleAction(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
function mk(): GameState {
    const s = createGame("g2497", { p1: "A", p2: "B" }, { p1: { [V]: 40 }, p2: { [V]: 40 } })
    runTurnStart(s)
    s.turn = 4
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].reserve = 8
    }
    return s
}
const lv = (cardId: string, level: number): number => getCard(cardId).levels.find((l) => l.level === level)!.cores
function closeFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.battle && s.isFlashTiming && !s.pendingChoice; i++) must(s, s.priorityPlayer!, { type: "pass" }, "パス")
}
function remove(s: GameState, by: PlayerId, target: CardInstance): void {
    const src = s.players[by].field.spirits.find((x) => x !== target)!
    resolveAction(s, by, src, { type: "destroy", count: 1 }, target.instanceId)
    if (s.players.p1.field.spirits.includes(target) || s.players.p2.field.spirits.includes(target)) throw new Error("破壊できていない")
}

console.log("=== アタッカーがいなくなった：「バトル終了時に破壊する」印も働く ===")
{
    const s = mk()
    const marked = putOnField(s, "p1", V, 1)
    marked.destroyAtBattleEnd = true
    putOnField(s, "p1", WHITE, 1)
    const atk = putOnField(s, "p2", V, 1)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "アタック")
    remove(s, "p1", atk)
    assert(s.players.p1.field.spirits.includes(marked), "フラッシュが閉じるまでは残っている")
    closeFlash(s)
    assert(s.battle === null && !s.players.p1.field.spirits.includes(marked), "バトルが終わるとき、印の付いたスピリットが破壊される")
}

console.log("=== ブロックした後にアタッカーがいなくなった：ブロック側の「バトル終了時」が働く ===")
{
    const s = mk()
    const blk = putOnField(s, "p1", BOTH, lv(BOTH, 2))
    const white = putOnField(s, "p1", WHITE, 1)
    const atk = putOnField(s, "p2", V, 1)
    refreshLevelAsOverrides(s)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "アタック")
    closeFlash(s)
    must(s, "p1", { type: "block", instanceId: blk.instanceId }, "ブロック")
    remove(s, "p1", atk)
    closeFlash(s)
    assert(s.pendingChoice?.pid === "p1", `白のスピリットを戻すかを聞く（${s.pendingChoice?.prompt ?? "聞いていない"}）`)
    assert(s.battle !== null, "選んでいる間は、まだバトルが終わっていない")
    for (let i = 0; i < 4 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        must(s, "p1", c.kind === "option" ? { type: "resolveChoice", option: c.options![0]! } : { type: "resolveChoice", instanceId: c.candidates[0]! }, c.prompt)
    }
    assert(s.players.p1.hand.includes(WHITE) && !s.players.p1.field.spirits.includes(white) && !blk.isRested, "白のスピリットを戻して回復した")
    assert(s.battle === null, "選び終わるとバトルが終わる")
}

console.log("=== ブロッカーがいなくなり、「バトル終了時」に選ぶものがある：選び終えてから、アタックステップが終わる ===")
{
    const s = mk()
    const atk = putOnField(s, "p2", TIGER, lv(TIGER, 2))
    putOnField(s, "p2", V, 1)
    const blk = putOnField(s, "p1", V, 1)
    const rested = [putOnField(s, "p1", V, 1), putOnField(s, "p1", V, 1)]
    for (const r of rested) r.isRested = true
    refreshLevelAsOverrides(s)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "アタック")
    s.players.p1.hand = [WALL]
    must(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "サイレントウォール")
    closeFlash(s)
    must(s, "p1", { type: "block", instanceId: blk.instanceId }, "ブロック")
    remove(s, "p2", blk)
    closeFlash(s)
    assert(s.pendingChoice?.pid === "p2" && s.turnPlayer === "p2", "戻すスピリットを選ぶまで、アタックステップは終わらない")
    must(s, "p2", { type: "resolveChoice", instanceId: rested[0]!.instanceId }, "戻す")
    assert(!s.players.p1.field.spirits.includes(rested[0]!) && s.players.p1.field.spirits.includes(rested[1]!), "選んだ1体だけがデッキの下に戻る")
    assert(s.turnPlayer === "p1" && s.battle === null, "その後でアタックステップが終わる")
}

console.log("=== 書き方の検査：バトルを直接片付けるのは決まった所だけ ===")
{
    // バトルを途中で終わらせる処理は finishInterruptedBattle を呼ぶ。clearBattle は手順の最後の片付けだけなので、ここに無いファイルから呼ばない
    const CLEAR: Record<string, number> = {
        "GameState.ts": 1, // 定義
        "battleFinish.ts": 1, // 途中で終わるバトルの最後
        "battleResolve.ts": 7, // ふつうに解決する手順の最後と、ゲームの勝敗が決まったとき
        "PhaseManager.ts": 1, // 効果で今のターンをただちに終わらせる（バトル終了時の効果は発揮しない。Q6077）
        "actions/battleFlow.ts": 1, // 「ただちに」アタックステップを終わらせる（解決待ちの効果を捨てる。Q1148）
    }
    const root = join(process.cwd(), "server/src/logic")
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith(".ts") ? [join(d, f)] : []))
    const code = files(root).map((f) => ({ name: f.slice(root.length + 1), lines: readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)) }))
    const count = (re: RegExp) => Object.fromEntries(code.map((c) => [c.name, c.lines.filter((l) => re.test(l)).length] as const).filter(([, n]) => n > 0))
    const clear = count(/\bclearBattle\(/)
    for (const [name, n] of Object.entries(clear)) assert(n <= (CLEAR[name] ?? 0), `clearBattle を呼ぶ所が増えていない：${name}（${n}か所。途中で終わらせるなら finishInterruptedBattle を使う）`)
    // battle を null にするのは clearBattle と、ゲームが終わった・やり直すときだけ
    const bare = code.flatMap((c) => c.lines.map((l, i) => ({ name: c.name, l, prev: c.lines.slice(Math.max(0, i - 3), i).join("\n") }))).filter((x) => /state\.battle = null/.test(x.l))
    const bad = bare.filter((x) => !["GameState.ts", "debugBoard.ts", "gameRestart.ts"].includes(x.name) && !/winner|lost|pendingChoice = null/.test(x.l + x.prev))
    assert(bad.length === 0, `勝敗が決まったとき以外に、バトルを直接消していない（${bad.map((x) => x.name).join("・")}）`)
}
if (process.env.BS_DEBUG_CHECKS === "1") {
    const left = takeBattleLeftovers()
    assert(left.length === 0, `バトルの残り物が無い（${left.join("／")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2497）")
