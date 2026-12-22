// smoke パート1205（アタック時の期間なし BP+ の残り8枚：アタックしている間ずっと効く常時効果。条件・数え方は常時で毎回判定し直す）
import { assert, bpGainOf, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const KF = "KF-14"
const P010 = "P010"
const NEO = "BS25-003"
const NOVA = "BS25-016"
const JIEG = "BS25-052"
const PROCYON = "SD28-011"
const JIRAIYA = "BS23-026"
const ALFE = "P14-41"
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KF).name === "爆揚げの覇王ケンタ・ドラゴン・バゼル" && getCard(P010).name === "ケロロドラゴン", "KF-14・P010")
    assert(getCard(NEO).name === "生還者ネオ・アーク" && getCard(NOVA).name === "ダークヴルム・ノヴァ・レムナント", "BS25-003・016")
    assert(getCard(JIEG).type === "ultimate" && getCard(PROCYON).type === "brave" && getCard(ALFE).type === "brave", "ジークヴルム・プロキオン・アルフェッカの種別")
    assert(getCard(JIRAIYA).name === "剣聖仙忍ジライヤ" && getCard(VANILLA).name === "ロクケラトプス", "ジライヤ・ロクケラトプス")
    // 旧：誘発（宣言時に1回）は残っていない。BP+ はすべて常時効果
    for (const [id, eid] of <[string, string][]>[[KF, "KF-14-e2"], [P010, "P010-e1"], [NEO, "BS25-003-e4"], [NOVA, "BS25-016-e6"], [JIEG, "BS25-052-e3"], [PROCYON, "SD28-011-e2"], [JIRAIYA, "BS23-026-e3"], [ALFE, "P14-41-e2"]]) {
        const e = getCard(id).effects.find((x) => x.id === eid)
        assert(e?.kind === "aura", `${eid} は aura`)
    }
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function attack(s: GameState, inst: CardInstance | null): void {
    s.battle = inst === null ? null : ({ attackerInstanceId: inst.instanceId } as never)
}
// 合体するとブレイヴの BP が基礎に乗るので、アタックしていないときとの差で常時効果の分だけを見る
function auraGain(s: GameState, inst: CardInstance): number {
    const b = s.battle
    s.battle = null
    const base = bpGainOf(s, inst)
    s.battle = b
    return bpGainOf(s, inst) - base
}
function combine(s: GameState, host: CardInstance, brave: string): CardInstance {
    const b = createInstance(brave, s.turn, 1)
    s.players.p1.field.combinedBraves.push(b)
    host.braveRefs = [{ slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

console.log("=== 1. KF-14：カーネルがいるとき（Lv2-3）。途中で条件が変わる ===")
{
    const s = game("kf")
    const me = put(s, "p1", KF, 3)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "カーネルがいない：+0")
    attack(s, null)
    assert(bpGainOf(s, me) === 0, "アタックしていない：+0")
    const lv1 = put(s, "p1", KF, 1)
    attack(s, lv1)
    assert(bpGainOf(s, lv1) === 0, "Lv1：+0")
}
{
    // 名前に「カーネル」を含むスピリットを探して場に置く
    const { loadAllCards } = require("../../data/loadCards") as { loadAllCards: () => { cardId: string; name: string; type: string }[] }
    const kernel = loadAllCards().find((c) => c.type === "spirit" && c.name.includes("カーネル"))
    assert(kernel !== undefined, "カーネルを含む名前のスピリットがある")
    const s = game("kf2")
    const me = put(s, "p1", KF, 3)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "アタック開始時はカーネルなし：+0")
    const k = put(s, "p1", kernel!.cardId, 1)
    assert(bpGainOf(s, me) === 5000, "途中でカーネルが出たら効き始める：+5000")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== k)
    assert(bpGainOf(s, me) === 0, "カーネルが去ったら止まる：+0")
}

console.log("=== 2. P010：翼竜を持つスピリットが2体以上（Lv1-2） ===")
{
    const s = game("p010")
    const me = put(s, "p1", P010, 1)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "翼竜は自分1体だけ：+0")
    const other = put(s, "p1", P010, 1)
    assert(bpGainOf(s, me) === 1000, "翼竜が2体になったら効き始める：+1000")
    attack(s, null)
    assert(bpGainOf(s, me) === 0, "アタックしていない：+0")
    attack(s, me)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== other)
    assert(bpGainOf(s, me) === 0, "1体に戻ったら止まる：+0")
    const s2 = game("p010b")
    const a = put(s2, "p1", P010, 3)
    put(s2, "p1", P010, 1)
    attack(s2, a)
    assert(getCard(P010).levels.length === 2 && bpGainOf(s2, a) === 1000, "Lv2：+1000")
}

console.log("=== 3. BS25-003 ネオ・アーク：アルティメットがいるとき（Lv2-3）。ドローは誘発に残る ===")
{
    const s = game("neo")
    const me = put(s, "p1", NEO, 2)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "アルティメットなし：+0")
    put(s, "p1", JIEG, 1)
    assert(bpGainOf(s, me) === 5000, "アルティメットがいる：+5000")
    const lv1 = put(s, "p1", NEO, 1)
    attack(s, lv1)
    assert(bpGainOf(s, lv1) === 0, "Lv1：+0")
    attack(s, null)
    assert(bpGainOf(s, me) === 0, "アタックしていない：+0")
    const e3 = getCard(NEO).effects.find((x) => x.id === "BS25-003-e3")
    assert(e3?.kind === "triggered" && JSON.stringify(e3).includes("draw") && !JSON.stringify(e3).includes("timedEffect"), "e3 はドローだけの誘発")
}

console.log("=== 4. BS25-016 ノヴァ・レムナント：アルティメットがいるとき（Lv2-3） ===")
{
    const s = game("nova")
    const me = put(s, "p1", NOVA, 3)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "アルティメットなし：+0")
    put(s, "p1", JIEG, 1)
    assert(bpGainOf(s, me) === 10000, "アルティメットがいる：+10000")
    const lv1 = put(s, "p1", NOVA, 1)
    attack(s, lv1)
    assert(bpGainOf(s, lv1) === 0, "Lv1：+0")
    attack(s, null)
    assert(bpGainOf(s, me) === 0, "アタックしていない：+0")
}

console.log("=== 5. BS25-052 ジークヴルム：Uトリガーがヒットしている間（Lv4-5・アルティメットのみ） ===")
{
    const s = game("jieg")
    const me = put(s, "p1", JIEG, 2)
    attack(s, me)
    assert(bpGainOf(s, me) === 0, "ヒット前：+0")
    s.battle!.uTriggerHitters = [me.instanceId]
    assert(bpGainOf(s, me) === 10000, "ヒット後：+10000（アルティメットにも当たる）")
    const lv3 = put(s, "p1", JIEG, 1)
    attack(s, lv3)
    s.battle!.uTriggerHitters = [lv3.instanceId]
    assert(bpGainOf(s, lv3) === 0, "Lv3：+0")
    attack(s, null)
    assert(bpGainOf(s, me) === 0, "アタックしていない：+0")
    const e2 = getCard(JIEG).effects.find((x) => x.id === "BS25-052-e2")
    assert(e2?.kind === "triggered" && JSON.stringify(e2).includes("uTrigger"), "Uトリガーを行う誘発は残る")
}

console.log("=== 6. SD28-011 プロキオン：合体アタック時（スピリットのホストのみ） ===")
{
    const s = game("pro")
    const host = put(s, "p1", VANILLA, 1)
    attack(s, host)
    assert(auraGain(s, host) === 0, "合体していない：+0")
    combine(s, host, PROCYON)
    assert(auraGain(s, host) === 5000, "スピリットに合体してアタック：+5000")
    attack(s, null)
    s.battle = { attackerInstanceId: "other" } as never
    assert(auraGain(s, host) === 0, "別のスピリットがアタック中（自分はアタックしていない）：+0")
    const s2 = game("pro2")
    const ult = put(s2, "p1", JIEG, 2)
    attack(s2, ult)
    combine(s2, ult, PROCYON)
    assert(auraGain(s2, ult) === 0, "アルティメットのホストには当たらない（そちらは別の効果）：+0")
}

console.log("=== 7. BS23-026 ジライヤ：合体アタック時、分身スピリット1体につき（Lv2-3） ===")
{
    const s = game("jirai")
    const me = put(s, "p1", JIRAIYA, 3)
    const bun = put(s, "p1", VANILLA, 1)
    attack(s, me)
    bun.bunshinOf = me.instanceId
    assert(auraGain(s, me) === 0, "合体していない：+0")
    combine(s, me, ALFE)
    assert(auraGain(s, me) === 3000 + 2000, "分身1体の +3000 に、合体ブレイヴ P14-41 の合体スピリット1体ぶん +2000 が重なる：+5000")
    delete bun.bunshinOf
    assert(auraGain(s, me) === 2000, "分身がいなければ +3000 は0（P14-41 の +2000 だけ）")
}

console.log("=== 8. P14-41 アルフェッカ：合体アタック時、合体スピリット/アルティメット1体につき ===")
{
    const s = game("alfe")
    const host = put(s, "p1", VANILLA, 1)
    attack(s, host)
    assert(auraGain(s, host) === 0, "合体していない：+0")
    combine(s, host, ALFE)
    assert(auraGain(s, host) === 2000, "合体スピリット1体：+2000")
    const host2 = put(s, "p1", VANILLA, 1)
    const b2 = createInstance(ALFE, s.turn, 1)
    s.players.p1.field.combinedBraves.push(b2)
    host2.braveRefs = [{ slot: "single", instanceId: b2.instanceId }]
    refreshLevelAsOverrides(s)
    assert(auraGain(s, host) === 4000, "途中で合体スピリットが2体になったら数え直す：+4000")
    attack(s, null)
    s.battle = { attackerInstanceId: "other" } as never
    assert(auraGain(s, host) === 0, "別のスピリットがアタック中（自分はアタックしていない）：+0")
}

console.log("すべてのチェックに合格しました 🎉（part1205）")
