// フォームの報告（2026-12-20・21）：BP0になった相手を破壊する砲天使カノンが動かない／武龍魔神の赤シンボルが増えない
import { assert, createGame, createInstance, effectiveBp, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const KANON = ["BS28-044", "BS33-CP02"]
const GATE = "BS28-081" // イマジナリーゲート（フラッシュ：BP-5000）
const SMALL = "BS01-030" // グリプ・ハンズ
const BIG = "BS27-024"
const SAMURAI = "BS33-X01" // 武竜・コスト6
const BURYU = "BS35-067" // 武龍魔神・コスト5
assert(KANON.every((id) => getCard(id).name === "砲天使カノン") && getCard(GATE).name === "イマジナリーゲート" && getCard(BURYU).name === "武龍魔神" && getCard(SAMURAI).cost === 6, "前提：カードの一致")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 12
        s.players[pid].hand = []
        s.players[pid].field.spirits = []
    }
    return s
}
function answer(s: GameState, prefer: string): void {
    for (let i = 0; s.pendingChoice && i < 8; i++) {
        const pc = s.pendingChoice
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.options ? { option: pc.options[0]! } : { instanceId: pc.candidates.includes(prefer) ? prefer : pc.candidates[0]! }) }) === null, "選択に答える")
    }
}

for (const id of KANON) {
    for (const lv of [3, 1]) {
        const s = game(`kanon-${id}-${String(lv)}`)
        const weak = createInstance(SMALL, 1, 1)
        const strong = createInstance(BIG, 1, 5)
        const cores = getCard(id).levels.find((l) => l.level === lv)!.cores
        s.players.p1.field.spirits = [weak, strong]
        s.players.p2.field.spirits = [createInstance(id, 1, cores)]
        s.players.p2.hand = [GATE]
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: weak.instanceId }) === null, "アタック")
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BP-5000 を使う")
        answer(s, weak.instanceId)
        const gone = !s.players.p1.field.spirits.includes(weak)
        assert(gone === (lv >= 2), `${id} Lv${String(lv)}：BP0になった相手は${lv >= 2 ? "破壊される" : "破壊されない"}`)
        assert(s.players.p1.field.spirits.includes(strong) && effectiveBp(s, "p1", strong) > 0, "BPが残っている相手は破壊されない")
    }
}

for (const [host, brave, want] of [[SAMURAI, true, 3], [SAMURAI, false, 1]] as const) {
    const s = game(`buryu-${String(brave)}`)
    const h = createInstance(host, 1, 5)
    s.players.p1.field.spirits = [h]
    if (brave) {
        const b = createInstance(BURYU, 1, 0)
        h.braveRefs = [{ instanceId: b.instanceId, slot: "right" }]
        s.players.p1.field.combinedBraves = [b]
    }
    refreshLevelAsOverrides(s)
    const life = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: h.instanceId }) === null, "アタック")
    answer(s, h.instanceId)
    for (let i = 0; i < 6 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer!, { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    answer(s, h.instanceId)
    assert(life - s.players.p2.life === want, `武龍魔神${brave ? "と右合体（コスト11）" : "なし"}：ライフが${String(want)}減る（${String(life)}→${String(s.players.p2.life)}）`)
}
{
    // コスト10未満なら増えない：右の枠の条件（コスト4以上）を満たし、合計が10に届かない武竜
    const s = game("buryu-low")
    const h = createInstance("BS27-024", 1, 5)
    assert(!getCard("BS27-024").family.includes("武竜"), "前提：武竜ではない")
    const small = createInstance(SAMURAI, 1, 1)
    const b = createInstance(BURYU, 1, 0)
    h.braveRefs = [{ instanceId: b.instanceId, slot: "right" }]
    s.players.p1.field.spirits = [h, small]
    s.players.p1.field.combinedBraves = [b]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: h.instanceId }) === null, "アタック")
    answer(s, small.instanceId)
    assert(small.timedSymbolsAdded === undefined && small.tempBpBuff === 5000, "コスト6の武竜を選ぶと、BPだけ上がりシンボルは増えない")
}
console.log("すべてのチェックに合格しました 🎉（part1884）")
