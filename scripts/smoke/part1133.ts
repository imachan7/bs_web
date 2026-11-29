// smoke パート1133（期間の書いていない『アタック時／ブロック時／バトル時』の「〜できない」は誘発でなく継続効果 battleLockWhileBattling。CONFIRMED_RULES 140行目）
import { act, assert, createGame, createInstance, getCard, lockedFor, placeBurst, refreshLevelAsOverrides, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const KUWAGA = "BS21-X03" // 黒樹神クワガ・ラブナ（Lv2・3『アタック時』相手はバーストを発動できない）
const SOSO = "BS15-X03" // 鳥武帝スザクロス・ソウソー（Lv1・2『バトル時』相手はバーストを発動できない）
const HYDRA = "BS16-X06" // 霊峰魔龍ヤマタノヒドラ（Lv3『アタック時』相手はマジックを使用できない）
const JEN = "SD22-010" // アルティメット・ジェン・フー（Lv4・5『バトル時』バースト封じ）
const GAIA = "SD28-X02" // 地球神剣ガイアノホコ（合体中『アタック/ブロック時』バースト封じ）
const GRAYSON = "BS20-X04" // 黒天狐ネガ・ナインテイル（連鎖[緑]バースト封じ）
const VAN = "BS01-002"
const SHIELD = "SD06-016" // 絶甲氷盾（バースト：自分のライフ減少後）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUWAGA).name === "黒樹神クワガ・ラブナ" && getCard(SOSO).name === "鳥武帝スザクロス・ソウソー" && getCard(HYDRA).name === "霊峰魔龍ヤマタノヒドラ", "KUWAGA・SOSO・HYDRA")
    assert(getCard(JEN).name === "アルティメット・ジェン・フー" && getCard(JEN).type === "ultimate" && getCard(GAIA).name === "地球神剣ガイアノホコ" && getCard(GAIA).type === "brave", "JEN・GAIA")
    for (const id of [KUWAGA, SOSO, HYDRA, JEN, GAIA, GRAYSON]) {
        const e = getCard(id).effects.filter((x) => x.kind === "globalConstraint" && x.constraint.type === "battleLockWhileBattling")
        assert(e.length === 1, `${id}：継続効果の battleLockWhileBattling が1つ`)
        assert(!getCard(id).effects.some((x) => x.kind === "triggered" && JSON.stringify(x.action).includes("battleLock")), `${id}：誘発の battleLock は残っていない`)
    }
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.burst = null
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function battle(s: GameState, attacker: string, blocker: string | null = null): void {
    s.battle = { attackerInstanceId: attacker, blockerInstanceId: blocker, directed: false } as GameState["battle"]
}

console.log("=== ① 合体したアルティメットのアタック：同時に誘発する効果があっても、解決順の一覧にバースト封じは出ない ===")
{
    const s = game("p1133-1")
    const jen = put(s, "p1", JEN, 2) // Lv4
    combine(s, "p1", jen, GAIA)
    assert(act(s, "p1", { type: "attack", instanceId: jen.instanceId }) === null, "ジェン・フー＋ガイアノホコでアタック")
    assert(lockedFor(s, "p2", "burst"), "アタックの間、相手はバーストを発動できない（継続効果）")
    const pc = s.pendingChoice
    assert(pc === null || pc === undefined || !(pc.options ?? []).some((o) => o.includes("バースト")), `順番選びの一覧にバースト封じが出ない（${(pc?.options ?? []).join(" / ")}）`)
}

console.log("=== ② アタック中に相手のライフが減っても、相手はバーストを発動できない ===")
{
    const s = game("p1133-2")
    const kuwaga = put(s, "p1", KUWAGA, 3) // Lv2
    placeBurst(s, "p2", SHIELD)
    assert(act(s, "p1", { type: "attack", instanceId: kuwaga.instanceId }) === null, "クワガ・ラブナ（Lv2）でアタック")
    for (let i = 0; i < 10 && s.pendingChoice; i++) if (act(s, s.pendingChoice.pid ?? "p1", { type: "resolveChoice" })) break
    takeLifeAndResolve(s, "p2")
    for (let i = 0; i < 10 && s.pendingChoice; i++) if (act(s, s.pendingChoice.pid ?? "p1", { type: "resolveChoice" })) break
    assert(s.players.p2.life === 4 && s.players.p2.burst !== null, "ライフは減り、バーストはセットされたまま発動されない")
}

console.log("=== ③ バトル中に条件を外れると、その時点からバーストを発動できる（Lv低下・合体解除・コア数） ===")
{
    const s = game("p1133-3a")
    const kuwaga = put(s, "p1", KUWAGA, 3)
    battle(s, kuwaga.instanceId)
    assert(lockedFor(s, "p2", "burst"), "Lv2：封じる")
    kuwaga.cores = 1
    refreshLevelAsOverrides(s)
    assert(!lockedFor(s, "p2", "burst"), "Lv1に下がったら封じない")
}
{
    const s = game("p1133-3b")
    const jen = put(s, "p1", JEN, 2)
    const brave = combine(s, "p1", jen, GAIA)
    battle(s, jen.instanceId)
    assert(lockedFor(s, "p2", "burst"), "合体中：封じる（ジェン・フーも封じるので GAIA だけの確認は次の行）")
    jen.cores = 1 // Lv3（ジェン・フーの封じは Lv4・5）
    refreshLevelAsOverrides(s)
    assert(lockedFor(s, "p2", "burst"), "Lv3でもガイアノホコが合体中なら封じる")
    jen.braveRefs = []
    s.players.p1.field.combinedBraves = s.players.p1.field.combinedBraves.filter((b) => b !== brave)
    refreshLevelAsOverrides(s)
    assert(!lockedFor(s, "p2", "burst"), "合体が外れたら封じない")
}

console.log("=== ④ 移したカード：アタッカー／ブロッカー／当事者でない・マジック封じ ===")
{
    // SOSO（バトル時＝どちらでも）：ブロッカーでも封じる。当事者でなければ封じない
    const s = game("p1133-4a")
    const atk = put(s, "p1", VAN, 1)
    const soso = put(s, "p2", SOSO, 3)
    const idle = put(s, "p2", VAN, 1)
    battle(s, atk.instanceId, soso.instanceId)
    assert(lockedFor(s, "p1", "burst") && !lockedFor(s, "p2", "burst"), "ブロックしたソウソーの持ち主の相手（p1）だけバーストを封じられる")
    battle(s, atk.instanceId, idle.instanceId)
    assert(!lockedFor(s, "p1", "burst"), "ソウソーがバトルしていなければ封じない")
}
{
    // KUWAGA（アタック時）：ブロッカーとしては封じない
    const s = game("p1133-4b")
    const atk = put(s, "p2", VAN, 1)
    const kuwaga = put(s, "p1", KUWAGA, 3)
    s.turnPlayer = "p2"
    battle(s, atk.instanceId, kuwaga.instanceId)
    assert(!lockedFor(s, "p2", "burst"), "『アタック時』の効果はブロックしている間は効かない")
}
{
    // HYDRA（Lv3アタック時マジック封じ）：使用できないのはマジックだけ・Lv2では掛からない
    const s = game("p1133-4c")
    const hydra = put(s, "p1", HYDRA, 8)
    battle(s, hydra.instanceId)
    assert(lockedFor(s, "p2", "magic") && !lockedFor(s, "p2", "burst") && !lockedFor(s, "p1", "magic"), "相手のマジックだけ封じる")
    hydra.cores = 4
    refreshLevelAsOverrides(s)
    assert(!lockedFor(s, "p2", "magic"), "Lv2では封じない")
}
{
    // GRAYSON（連鎖[緑]）：緑シンボルがなければ封じない
    const s = game("p1133-4d")
    const g = put(s, "p1", GRAYSON, 3) // Lv2・白（緑シンボルは自分では持たない）
    battle(s, g.instanceId)
    assert(getCard(GRAYSON).colors.join() === "white", "GRAYSONは白")
    assert(!lockedFor(s, "p2", "burst"), "緑シンボルが無ければ封じない")
    put(s, "p1", KUWAGA, 1) // 緑シンボル
    assert(lockedFor(s, "p2", "burst"), "緑シンボルがあれば封じる")
}

console.log("すべてのチェックに合格しました 🎉（part1133）")
