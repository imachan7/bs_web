// smoke パート2152（アタック時に【封印】して新しく出られるようになった効果が、解決順を聞いたあとに消えない）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const TIGA = "SD46-X02" // 紅き雷神皇リボル・ティーガ・Z（【封印】＋【封印中】【神砲撃】）
const EXE = "SD33-X01" // 午の十二神皇エグゼシード（【封印時】神皇すべてに【走破】を与える）
const TOWER = "BS11-071" // 柱岩の海上都市（Lv2：自分のスピリットがアタックしたとき、相手のデッキを1枚破棄）
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(TIGA).name === "紅き雷神皇リボル・ティーガ・Z" && getCard(TIGA).family.includes("神皇"), "TIGA は神皇")
assert(getCard(EXE).name === "午の十二神皇エグゼシード", "EXE")
assert(getCard(TOWER).name === "柱岩の海上都市" && getCard(TOWER).type === "nexus", "TOWER はネクサス")

// 封印して、出てきた選択に答え切る。解決順は pick 番目を選ぶ
function run(ally: string, pick: number, seal = true): { s: GameState; asked: number; directed: boolean } {
    const s = createGame(`2152-${ally}-${pick}-${seal}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
        s.players[pid].field.spirits = []
        s.players[pid].field.nexuses = []
    }
    const me = createInstance(TIGA, 1, 5)
    s.players.p1.field.spirits.push(me)
    if (getCard(ally).type === "nexus") s.players.p1.field.nexuses.push(createInstance(ally, 1, 5))
    else s.players.p1.field.spirits.push(createInstance(ally, 1, 1))
    for (let i = 0; i < 2; i++) s.players.p2.field.spirits.push(createInstance(VANILLA, 1, 1))
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, `${ally}：アタックできる`)
    let asked = 0
    let directed = false
    for (let n = 0; s.pendingChoice && n < 20; n++) {
        const c = s.pendingChoice
        if (c.prompt.includes("指定してアタック")) directed = true
        const o = c.options ?? []
        const option = c.triggerOrder ? o[Math.min(pick, o.length - 1)] : !seal && o.includes("【封印】しない") ? "【封印】しない" : o[0]
        if (c.triggerOrder) asked += 1
        const err = handleAction(s, c.pid, c.kind === "target" ? { type: "resolveChoice", instanceId: c.candidates[0]! } : { type: "resolveChoice", option: option! })
        assert(err === null, `${ally}：「${c.prompt}」に答えられる（${err}）`)
        if (err !== null) break
    }
    return { s, asked, directed }
}

console.log("=== 1. 封印で2つの効果が新しく出る（【神砲撃】と、与えられた【走破】） ===")
for (const pick of [0, 1]) {
    const r = run(EXE, pick)
    assert(r.asked >= 1, `解決順を聞く（選択${pick}）`)
    assert(r.s.players.p1.hand.length === 2, `【神砲撃】でオープンした2枚が手札に加わる（選択${pick}）`)
    assert(r.directed, `【走破】で指定アタックできる（選択${pick}）`)
}

console.log("=== 2. ほかのカードの効果が列に残っているところへ、【神砲撃】が足される ===")
for (const pick of [0, 1]) {
    const r = run(TOWER, pick)
    assert(r.asked >= 1, `解決順を聞く（選択${pick}）`)
    assert(r.s.players.p1.hand.length === 2, `【神砲撃】が出る（選択${pick}）`)
    assert(r.s.players.p2.deck.length === 19, `柱岩の海上都市も1回だけ出る（選択${pick}）`)
}

console.log("=== 3. 封印しなければ【神砲撃】は出ない ===")
{
    const r = run(TOWER, 0, false)
    assert(r.s.players.p1.soulCore?.zone === "instance" && r.s.players.p1.hand.length === 0, "封印しなければ手札は増えない")
}

console.log("すべてのチェックに合格しました 🎉（part2152）")
