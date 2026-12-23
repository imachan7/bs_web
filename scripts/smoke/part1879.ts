// 異魔神ブレイヴ全部を、実際の操作で確かめる：単体ではアタックもブロックもできない／2体のスピリットに合体できる（#1937）。
// 盤面に手で枠を付けて組むと、カードのデータに左右の枠が無いことを見逃す（3枚が普通のブレイヴ扱いのまま本番に出た）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { matchingImajinSlots } from "../../shared/rules/level"
import { braveCombineCandidates } from "../../shared/summon"

const cards = loadAllCards()
const imajin = cards.filter((c) => c.type === "brave" && c.effect.includes("右合体条件"))
assert(imajin.length >= 60, `異魔神は60枚以上（${String(imajin.length)}枚）`)
assert(["SJ16-03", "SJ16-12", "BS38-RV024"].every((id) => imajin.some((c) => c.cardId === id)), "報告のあった3枚を含む")

function board(braveId: string, turnPlayer: "p1" | "p2", phase: "main" | "attack"): { s: GameState; brave: ReturnType<typeof createInstance> } {
    const s = createGame(`imajin-${braveId}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 5
    s.turnPlayer = turnPlayer
    s.phase = phase
    const brave = createInstance(braveId, 1, 0)
    s.players.p1.field.spirits = [brave]
    s.players.p1.reserve = 10
    refreshLevelAsOverrides(s)
    return { s, brave }
}

// 左右どちらの枠にも入れるスピリット（コスト・系統などの条件はカードごとに違うので、全カードから探す）
const spirits = cards.filter((c) => c.type === "spirit" && !c.effect.includes("合体できない"))
let combined = 0
for (const c of imajin) {
    const id = `${c.cardId} ${c.name}`
    {
        const { s, brave } = board(c.cardId, "p1", "attack")
        assert(handleAction(s, "p1", { type: "attack", instanceId: brave.instanceId }) !== null, `${id}：単体ではアタックできない`)
    }
    {
        const { s, brave } = board(c.cardId, "p2", "attack")
        const foe = createInstance("BS01-002", 1, 1)
        s.players.p2.field.spirits = [foe]
        assert(handleAction(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "相手がアタック")
        for (let i = 0; i < 4 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer!, { type: "pass" })
        assert(handleAction(s, "p1", { type: "block", instanceId: brave.instanceId }) !== null, `${id}：単体ではブロックできない`)
    }
    {
        const { s, brave } = board(c.cardId, "p1", "main")
        const host = spirits.find((sp) => {
            const inst = createInstance(sp.cardId, 1, 5)
            s.players.p1.field.spirits = [brave, inst]
            return matchingImajinSlots(s, "p1", inst, c.cardId, ["left", "right"]).length === 2
        })
        if (!host) continue
        const hosts = [createInstance(host.cardId, 1, 5), createInstance(host.cardId, 1, 5)]
        s.players.p1.field.spirits = [brave, ...hosts]
        refreshLevelAsOverrides(s)
        for (const h of hosts) {
            const err = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: h.instanceId })
            assert(err === null, `${id}：${getCard(h.cardId).name}に合体できる（${String(err)}）`)
            for (let i = 0; s.pendingChoice && i < 4; i++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
        const slots = hosts.map((h) => h.braveRefs?.[0]?.slot).sort().join()
        assert(slots === "left,right", `${id}：2体が左右に1体ずつ合体している（${slots}）`)
        assert(braveCombineCandidates(s, "p1", c.cardId, { braveInstanceId: brave.instanceId }).length === 0, `${id}：左右が埋まったら、もう合体できない`)
        combined++
    }
}
assert(combined === imajin.length, `全部の異魔神で2体への合体を確かめた（${String(combined)}/${String(imajin.length)}）`)
console.log("すべてのチェックに合格しました 🎉（part1879）")
