// smoke パート2287（「フィールドのコア」を取る効果が、実在のアルティメットのコアを取れる。Q493）
// part1073 はスピリットのカードをアルティメットの置き場に入れて試していたため、カードの種別で落ちる不具合を拾えなかった。
import { act, assert, createGame, createInstance, fireTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, EffectAction, GameState } from "../../server/src/type"
import { removeCoresAchievableCountForPayShared } from "../../shared/rules/payResolve"

const ULT = "BS24-062" // アルティメット・ダークウィッチ
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・効果なし）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    return s
}
function putUlt(s: GameState, cores: number): CardInstance {
    const u = createInstance(ULT, s.turn, cores)
    s.players.p2.field.ultimates.push(u)
    refreshLevelAsOverrides(s)
    return u
}
const take = (from: string, target: string, count: number, extra: object = {}): EffectAction =>
    ({ type: "removeCores", side: "opponent", from: [from], to: "reserve", target, count, ...extra }) as unknown as EffectAction

console.log("=== 前提 ===")
assert(getCard(ULT).type === "ultimate", "BS24-062 はアルティメット")

console.log("=== 1. フィールドのコア：対象の書き方ごとにアルティメットのコアを取れる ===")
for (const target of ["one", "spread", "all"]) {
    const s = game(`field-${target}`)
    const u = putUlt(s, 3)
    const before = s.players.p2.reserve
    resolveAction(s, "p1", createInstance(VANILLA, s.turn, 1), take("field", target, 1))
    assert(u.cores === 2 && s.players.p2.reserve === before + 1, `${target}：アルティメットのコア1個を相手のリザーブに置いた`)
}

console.log("=== 2. スピリットのコア：アルティメットのコアは取れない ===")
for (const target of ["one", "spread", "all"]) {
    const s = game(`spirit-${target}`)
    const u = putUlt(s, 3)
    resolveAction(s, "p1", createInstance(VANILLA, s.turn, 1), take("spirit", target, 1))
    assert(u.cores === 3, `${target}：アルティメットのコアは減らない`)
}

console.log("=== 3. 選ぶとき、アルティメットも候補に出て選べる ===")
{
    const s = game("pick")
    s.interactiveTargets = true
    const u = putUlt(s, 3)
    const sp = createInstance(VANILLA, s.turn, 2)
    s.players.p2.field.spirits.push(sp)
    const src = createInstance("BS21-018", s.turn, 1)
    s.players.p1.field.spirits.push(src)
    refreshLevelAsOverrides(s)
    fireTrigger(s, "p1", src, "onSummon")
    const ids = s.pendingChoice?.candidates ?? []
    assert(ids.includes(u.instanceId) && ids.includes(sp.instanceId), "候補にスピリットとアルティメットが出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: u.instanceId }) === null, "アルティメットを選べる")
    assert(u.cores === 2 && sp.cores === 2, "選んだアルティメットのコアだけが減った")
}

console.log("=== 4. 絞り込みが「スピリット」のものは、フィールドからでもアルティメットを取らない ===")
{
    const s = game("filter")
    const u = putUlt(s, 3)
    resolveAction(s, "p1", createInstance(VANILLA, s.turn, 1), take("field", "one", 1, { filter: { kinds: ["spirit"] } }))
    assert(u.cores === 3, "kinds が spirit ならアルティメットのコアは減らない")
}

console.log("=== 5. 支払いの見積もり：相手のフィールドのコアを取る支払いも、アルティメットのコアを数える ===")
{
    const s = game("pay")
    putUlt(s, 3)
    const a = take("field", "spread", 1) as Extract<EffectAction, { type: "removeCores" }>
    assert(removeCoresAchievableCountForPayShared(s, "p1", null, a, ["purple"], "spirit") === 3, "取れるコアは3個")
    assert(removeCoresAchievableCountForPayShared(s, "p1", null, take("spirit", "spread", 1) as typeof a, ["purple"], "spirit") === 0, "スピリットのコアだけなら0個")
}

console.log("すべてのチェックに合格しました 🎉（part2287）")
