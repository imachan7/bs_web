// smoke パート2511：CB17 u03（033〜046）の効果のうち、手札から使うものと条件の付け方を、実際の操作（handleAction）で確かめる
import { assert, createGame, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { addCount } from "../../server/src/logic/count"
import { validateBlock } from "../../server/src/logic/RuleValidator"
import { effectiveCost } from "../../shared/cost"

const V = "BS01-002" // ロクケラトプス（赤・コスト1）

function game(phase: "main" | "attack", turn: PlayerId = "p1"): GameState {
    const s = createGame("g2511", { p1: "A", p2: "B" }, { p1: { [V]: 40 }, p2: { [V]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turn
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].reserve = 12
    }
    s.players.p1.soulCore = { zone: "reserve" }
    return s
}
const act = (s: GameState, pid: PlayerId, a: GameAction): string | null => handleAction(s, pid, a)
function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = act(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
const canBlockError = (s: GameState, f: CardInstance): string | null => validateBlock(s, "p2", f.instanceId)
function drain(s: GameState): void {
    const seen = new Set<string>()
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const next = c.candidates.find((x) => !seen.has(x)) ?? c.candidates[0]
        if (next !== undefined) seen.add(next)
        const err = act(s, c.pid, c.options?.length ? { type: "resolveChoice", option: c.options[0]! } : next !== undefined ? { type: "resolveChoice", instanceId: next } : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        if (err !== null) throw new Error(`${c.prompt}: ${err}`)
    }
}
// 相手（p2）のアタック中、p1 がフラッシュの優先権を持つ場面
function opponentAttacks(setup: (s: GameState) => void): GameState {
    const s = game("attack", "p2")
    const atk = putOnField(s, "p2", V, 1)
    setup(s)
    refreshLevelAsOverrides(s)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "相手のアタック")
    drain(s)
    if (s.priorityPlayer !== "p1") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    return s
}

console.log("=== 034・042・044：《煌臨》の条件 ===")
for (const [id, base, ok, why] of [
    ["CB17-034", "CB04-015", true, "クレイドール・ドーパント"],
    ["CB17-034", "CB15-046", false, "ほかのスピリット"],
    ["CB17-042", "CB15-046", true, "系統：仮面の「バルカン」"],
    ["CB17-042", "CB04-015", false, "「バルカン」「亡」を含まない（Q14758）"],
    ["CB17-044", "CB15-050", true, "コスト6以上の「ゼロワン」"],
    ["CB17-044", "CB15-033", false, "コスト5以下の「ゼロワン」"],
    ["CB17-044", "CB15-046", false, "「ゼロワン」ではない"],
] as const) {
    let host!: CardInstance
    const s = opponentAttacks((g) => {
        host = putOnField(g, "p1", base, 3)
        g.players.p1.hand = [id]
    })
    const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    if (err === null) drain(s)
    assert((err === null) === ok && (host.cardId === id) === ok, `${getCard(id).name}：${why}に${ok ? "煌臨できる" : "煌臨できない"}（${err}）`)
}

console.log("=== 034【煌臨中】：トラッシュの「ドーパント」を手札に戻して回復する ===")
for (const [kourin, trash, ok] of [[true, "CB04-015", true], [true, V, false], [false, "CB04-015", false]] as const) {
    let me!: CardInstance
    const s = opponentAttacks((g) => {
        me = putOnField(g, "p1", kourin ? "CB04-015" : "CB17-034", 3)
        if (kourin) g.players.p1.hand = ["CB17-034"]
        g.players.p1.trashCards = [trash]
    })
    if (kourin) {
        must(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }, "煌臨")
        drain(s)
        if (s.priorityPlayer !== "p1") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    }
    me.isRested = true
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB17-034-e4" })
    if (err === null) drain(s)
    assert(!me.isRested === ok && s.players.p1.hand.includes(trash) === ok, `${kourin ? "煌臨中" : "煌臨していない"}・トラッシュに${getCard(trash).name}：${ok ? "手札に戻して回復する" : "使えない"}（${err}）`)
}

console.log("=== 036：「W」の《零転醒》は、自分のカウントが1以上でも発揮できる ===")
for (const [metal, name] of [[3, "Lv2"], [1, "Lv1"], [0, "いない"]] as const) {
    const s = game("attack")
    const w = putOnField(s, "p1", "CB15-044", 3) // アタックしたときに裏返せる「W」
    if (metal > 0) putOnField(s, "p1", "CB17-036", metal)
    addCount(s, "p1", 2)
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "attack", instanceId: w.instanceId }, "アタック")
    drain(s)
    assert((w.cardId === "CB15-044_B") === (metal === 3), `ヒートメタル${name}・カウント2：${metal === 3 ? "裏返せる（Q14749）" : "裏返せない"}`)
}

console.log("=== 041：お互いのアタックステップに手札から召喚し、相手2体を疲労させる ===")
{
    const s = opponentAttacks((g) => {
        g.players.p1.hand = ["CB17-041"]
        for (let i = 0; i < 3; i++) putOnField(g, "p2", V, 1)
    })
    const rested = (): number => s.players.p2.field.spirits.filter((x) => x.isRested).length
    const before = rested()
    const res = s.players.p1.reserve
    must(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "CB17-041-e1" } }, "召喚")
    const total = s.players.p2.field.spirits.length
    for (const x of s.players.p2.field.spirits.filter((y) => !y.isRested).slice(0, 2)) must(s, "p1", { type: "resolveChoice", instanceId: x.instanceId }, "回復状態の相手を選ぶ")
    drain(s)
    const gone = total - s.players.p2.field.spirits.length
    assert(res - 9 >= 0 && s.players.p1.field.spirits.some((x) => x.cardId === "CB17-041"), "コストを支払って召喚できる（Q14756）")
    assert(rested() + gone === before + 2 && gone === 1, `相手2体を疲労させ、召喚時に疲労状態の1体をデッキの下に戻す（疲労${rested()}・戻した${gone}）`)
}

console.log("=== 043：軽減シンボルは黄としても扱う ===")
for (const [nexus, less] of [["黄", 1], ["赤", 0]] as const) {
    const s = game("main")
    const base = effectiveCost(s, "p1", getCard("CB17-043"))
    putOnField(s, "p1", nexus === "黄" ? "BS02-049" : V, 1)
    refreshLevelAsOverrides(s)
    assert(base - effectiveCost(s, "p1", getCard("CB17-043")) === less, `${nexus}のシンボルで${less ? "軽減できる" : "軽減できない"}（${base}→${effectiveCost(s, "p1", getCard("CB17-043"))}）`)
}

console.log("=== 046【チェンジ】：相手1体をアタック/ブロックできなくし、系統：仮面のコスト6以下と回復状態で入れ替える ===")
for (const [host, ok, why] of [["CB15-046", true, "仮面・コスト6"], ["CB15-050", false, "仮面・コスト7"], [V, false, "仮面ではない"]] as const) {
    const s = game("main", "p1")
    const mine = putOnField(s, "p1", host, 1) // Lv1：入れ替わった後のアタック時効果（Lv2から）を働かせない
    mine.isRested = true
    const foes = [putOnField(s, "p2", V, 1), putOnField(s, "p2", V, 1)]
    s.players.p1.hand = ["CB17-046"]
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB17-046-e1" }, "チェンジ")
    drain(s)
    const beast = s.players.p1.field.spirits.find((x) => x.cardId === "CB17-046")
    assert((beast !== undefined && !beast.isRested && s.players.p1.hand.includes(host)) === ok, `${why}：${ok ? "回復状態で入れ替わり、元のスピリットは手札へ" : "入れ替えられない"}`)
    if (!ok) assert(s.players.p1.trashCards.includes("CB17-046"), `${why}：使ったカードはトラッシュへ`)
    // このターンのアタックを、選んだ1体だけがブロックできない
    const attacker = beast ?? mine
    attacker.isRested = false
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "アタック")
    drain(s)
    for (let i = 0; i < 2 && s.isFlashTiming; i++) must(s, s.priorityPlayer, { type: "pass" }, "パス")
    const errs = foes.filter((f) => s.players.p2.field.spirits.includes(f)).map((f) => canBlockError(s, f))
    assert(errs.filter((e) => e !== null).length === 1 && errs.length === 2, `選んだ1体だけがブロックできない（${errs.join("・")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2511）")
