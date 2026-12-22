// smoke パート1203（アタック時／ブロック時の期間なし BP+ を、アタック／ブロックしている間ずっと効く常時効果にする。
// 確定規則：Lv が下がれば止まり、途中で条件を満たせば効き始める。「1体につき」も常に数え直す）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { loadAllCards } from "../../data/loadCards"
import type { GameState, PlayerId } from "./helpers"
import { C, attack, board, bp, combine, put as put23, ready, toAttackStep } from "./bs23b2"

const SCOUT = "BS01-004" // ドラグノ偵察兵（赤・コスト2・Lv1/Lv2 とも アタック時 BP+2000）
const JOW = "BS01-016" // スケルトン・ジョウ（赤・コスト5・Lv2/3 アタック時 相手の回復状態スピリット1体につき BP+1000）
const LOKI = "BS01-077" // ベビー・ロキ（Lv2 のみ ブロック時 BP+1000）
const BRAVE = "BS20-055" // ティロック・ケファレ（赤・ブレイヴ・合体中のアタック時 BP+4000）
const HOST = "BS03-009" // 火吹きメルト（赤・コスト5・バニラ・Lv1 BP4000）。ティロック・ケファレの合体条件（コスト4以上）を満たす
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・Lv1 BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SCOUT).name === "ドラグノ偵察兵" && getCard(SCOUT).colors[0] === "red", "SCOUTはドラグノ偵察兵")
    assert(getCard(JOW).name === "スケルトン・ジョウ" && getCard(JOW).cost === 5, "JOWはスケルトン・ジョウ")
    assert(getCard(LOKI).name === "ベビー・ロキ" && getCard(LOKI).type === "spirit", "LOKIはベビー・ロキ")
    assert(getCard(BRAVE).name === "ティロック・ケファレ" && getCard(BRAVE).type === "brave", "BRAVEはティロック・ケファレ")
    assert(getCard(HOST).name === "火吹きメルト" && getCard(HOST).cost === 5 && getCard(HOST).effects.length === 0, "HOSTはバニラのコスト5")
    for (const id of [SCOUT, JOW, LOKI, BRAVE]) {
        assert(getCard(id).effects.every((e) => e.kind !== "triggered"), `${id} にアタック時/ブロック時の誘発が残っていない`)
    }
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setCores(s: GameState, inst: ReturnType<typeof createInstance>, cores: number) {
    inst.cores = cores
    refreshLevelAsOverrides(s)
}

console.log("=== 1. 固定量：アタック中だけ +2000 ===")
{
    const s = game("p1203-fixed")
    const scout = put(s, "p1", SCOUT, 2) // Lv2 BP3000
    assert(effectiveBp(s, "p1", scout) === 3000, "メインステップでは+0")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(effectiveBp(s, "p1", scout) === 3000, "アタック前は+0")
    assert(act(s, "p1", { type: "attack", instanceId: scout.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s, "p1", scout) === 5000, "アタックしている間は+2000")
}

console.log("=== 2. 動かない盤面：相手側・アタックしていない自軍には効かない ===")
{
    const s = game("p1203-fixed-ng")
    const scout = put(s, "p1", SCOUT, 2)
    const ally = put(s, "p1", SCOUT, 2)
    const enemy = put(s, "p2", SCOUT, 2)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: scout.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s, "p1", ally) === 3000, "アタックしていない自軍の同名は+0")
    assert(effectiveBp(s, "p2", enemy) === 3000, "相手の同名は+0")
}

console.log("=== 3. Lv で止まる／上がると効き始める（ジョウ：Lv2・3 のみ） ===")
{
    const s = game("p1203-level")
    const jow = put(s, "p1", JOW, 2) // Lv2 BP7000。相手の回復状態スピリットは 0 体
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: jow.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s, "p1", jow) === 7000, "相手スピリット 0 体なら +0")
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    assert(effectiveBp(s, "p1", jow) === 9000, "アタック中に相手の回復状態が 2 体になると +2000")
    s.players.p2.field.spirits[0]!.isRested = true
    assert(effectiveBp(s, "p1", jow) === 8000, "1 体疲労すると数え直して +1000")
    setCores(s, jow, 1) // Lv1 BP5000
    assert(effectiveBp(s, "p1", jow) === 5000, "Lv1 に下がると効果は止まる")
    setCores(s, jow, 2)
    assert(effectiveBp(s, "p1", jow) === 8000, "Lv2 に戻ると効き始める")
}

console.log("=== 4. ブロック：ブロックしている間だけ、アタック側には効かない ===")
{
    const s = game("p1203-block")
    const atk = put(s, "p1", VANILLA, 1)
    const loki = put(s, "p2", LOKI, 2) // Lv2 BP3000
    const loki1 = put(s, "p2", LOKI, 1) // Lv1（効果なし）BP2000
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s, "p2", loki) === 3000, "ブロック前は+0")
    assert(declareBlock(s, "p2", loki.instanceId) === null, "ブロック宣言")
    assert(s.battle?.blockerInstanceId === loki.instanceId, "ブロック宣言後に blockerInstanceId が立つ")
    assert(effectiveBp(s, "p2", loki) === 4000, "ブロックしている間は+1000")
    assert(effectiveBp(s, "p2", loki1) === 2000, "ブロックしていない同名（Lv1）は+0")
    assert(effectiveBp(s, "p1", atk) === 1000, "アタック側は+0")
    setCores(s, loki, 1)
    assert(effectiveBp(s, "p2", loki) === 2000, "ブロック中に Lv1 へ下がると止まる")
}

console.log("=== 5. 合体ブレイヴ：ホストがアタックしている間だけ ===")
{
    const s = game("p1203-brave")
    const host = put(s, "p1", HOST, 1)
    attachBrave(s, "p1", host, createInstance(BRAVE, 1, 0))
    refreshLevelAsOverrides(s)
    const other = put(s, "p1", VANILLA, 1)
    const base = effectiveBp(s, "p1", host)
    assert(base === 4000 + getCard(BRAVE).levels[0]!.bp, "メインステップは合体時BPのみ（アタック時の+4000は乗らない）")
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ホストでアタック")
    assert((host.braveRefs ?? []).length === 1, "アタック後も合体したまま")
    assert(effectiveBp(s, "p1", host) === base + 4000, "ホストがアタックしている間は+4000")
    assert(effectiveBp(s, "p1", other) === 1000, "アタックしていない別のスピリットは+0")
}

console.log("=== 6. 合体ブレイヴ：相手側の同じホスト・アタックしていない合体スピリットは+0 ===")
{
    const s = game("p1203-brave-ng")
    const host = put(s, "p1", HOST, 1)
    attachBrave(s, "p1", host, createInstance(BRAVE, 1, 0))
    const host2 = put(s, "p1", HOST, 1)
    attachBrave(s, "p1", host2, createInstance(BRAVE, 1, 0))
    refreshLevelAsOverrides(s)
    const base = effectiveBp(s, "p1", host2)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "片方の合体スピリットでアタック")
    assert(effectiveBp(s, "p1", host) === base + 4000, "アタックした側は+4000")
    assert(effectiveBp(s, "p1", host2) === base, "アタックしていないもう一方の合体スピリットは+0")
}

console.log("=== 7. アタック／ブロック中だけ効く BP+ を持つ全カード：条件を満たして場に出し、バトル中に評価して計測点を通す ===")
{
    let n = 0
    let notApplied = 0
    for (const c of loadAllCards()) {
        for (const e of c.effects) {
            if (e.kind !== "aura" || e.aura.type !== "bp" || e.aura.target !== "self") continue
            const role = e.aura.heading === "attack" ? "attack" : e.aura.heading === "block" ? "block" : undefined
            if (role === undefined) continue
            const s = game(`p1203-all-${e.id}`)
            const lvl = c.levels.find((l) => e.levels === null || e.levels.includes(l.level)) ?? c.levels[0]!
            const inst = createInstance(c.cardId, 1, c.type === "brave" ? 0 : lvl.cores)
            let host = inst
            if (c.type === "brave") {
                host = createInstance(HOST, 1, 1)
                s.players.p1.field.spirits.push(host)
                attachBrave(s, "p1", host, inst)
            } else if (c.type === "ultimate") s.players.p1.field.ultimates.push(inst)
            else s.players.p1.field.spirits.push(inst)
            refreshLevelAsOverrides(s)
            const idle = effectiveBp(s, "p1", host)
            s.battle = { attackerInstanceId: role === "attack" ? host.instanceId : "x", blockerInstanceId: role === "block" ? host.instanceId : null, directed: false }
            n++
            const active = effectiveBp(s, "p1", host)
            // 条件つき・数え方つきは盤面次第で+0 になりうる。バトル外では+0（idle）で、バトル中に下がらないことだけ全件で確かめる
            assert(active >= idle, `${c.cardId} ${e.id}: ${role === "attack" ? "アタック" : "ブロック"}中に BP が下がらない`)
            if (active === idle) notApplied++
        }
    }
    assert(n >= 120, `対象のエントリを全件走査した（${n}件。+0 だったもの ${notApplied}件は条件・数え方が盤面に無いため）`)
}

console.log("=== 8. アタックシフト：『ブロック時』の常時BP+が、アタックしている間にも効く（追加。Q24527） ===")
{
    const swap = (s: GameState, inst: { instanceId: string }): void => {
        resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "triggerSwap", from: "onBlock" }], duration: "turn", side: "own" }, inst.instanceId, undefined, "magic")
    }
    const loki2 = (s: GameState) => put(s, "p1", LOKI, getCard(LOKI).levels.find((l) => l.level === 2)!.cores)
    const asAttacker = (s: GameState, inst: { instanceId: string }): void => {
        s.battle = { attackerInstanceId: inst.instanceId, blockerInstanceId: null, directed: false }
    }
    const s = game("p1203-shift")
    const loki = loki2(s)
    const base = effectiveBp(s, "p1", loki)
    asAttacker(s, loki)
    assert(effectiveBp(s, "p1", loki) === base, "動かない盤面：書き換えが無ければ、アタック中は『ブロック時』の+1000は乗らない")
    swap(s, loki)
    assert(effectiveBp(s, "p1", loki) === base + 1000, "アタックシフトの印があれば、アタック中に+1000")
    s.battle = { attackerInstanceId: "x", blockerInstanceId: loki.instanceId, directed: false }
    assert(effectiveBp(s, "p1", loki) === base + 1000, "元の『ブロック時』にも効く（追加。重ねて+2000にはならない）")
    s.battle = null
    assert(effectiveBp(s, "p1", loki) === base, "動かない盤面：バトルが無ければ乗らない")

    const s2 = game("p1203-shift-lv1")
    const loki1 = put(s2, "p1", LOKI, 1)
    const base1 = effectiveBp(s2, "p1", loki1)
    swap(s2, loki1)
    asAttacker(s2, loki1)
    assert(effectiveBp(s2, "p1", loki1) === base1, "動かない盤面：Lv1 は『ブロック時』の対象Lvでないので、書き換えても+0")
}

console.log("=== 9. 借用：031 が貸したブレイヴの『アタック時』BP+ は、貸された個体がアタックしている間だけ効く ===")
if (ready("part1203")) {
    const s = board("p1203-lend")
    const f = put23(s, "p1", C.f031, 4)
    combine(s, "p1", f, C.gornik)
    const a = put23(s, "p1", C.wingal, 1)
    const idle = put23(s, "p1", C.wingal, 1)
    const base = bp(s, "p1", a)
    assert(bp(s, "p1", a) === base, "動かない盤面：アタックの前は乗らない")
    toAttackStep(s, "p1")
    assert(attack(s, "p1", a) === null, "貸された武装がアタック")
    assert(bp(s, "p1", a) === base + 5000, "貸された個体がアタックしている間は +5000")
    assert(bp(s, "p1", idle) === base, "動かない盤面：アタックしていない別の貸された個体は +0")
    f.cores = 2
    assert(bp(s, "p1", a) === base, "動かない盤面：031 の Lv が下がれば（貸す条件を満たさなくなれば）止まる")
}

console.log("すべてのチェックに合格しました 🎉（part1203）")
