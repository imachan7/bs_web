// smoke パート2097（創界神ネクサス全部の【神技】を総当たりで使い、画面とサーバーが同じ答えかを見る）
//
// 画面が「神技：N」のボタンを出すのに押すと断る・出したコア数と実際に減る数が違う、を落とす（2026-12-27：『自分のターン』の
// 【神技】が相手のターンにも押せる形で出ていた）。場には、その【神技】が名指しする系統のカードを置く。
import { assert, createGame, createInstance, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, summary } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { grandwalkerSkills } from "../../shared/rules"
import { CARDS, type CardRow } from "./subjectCard"

const VANILLA = "BS01-002"
const BURST = CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).some((e) => e["kind"] === "burst"))!.cardId

// 効果の中の family・nameContains などに名前が出てくる値を集める
function words(node: unknown, key: RegExp, out: Set<string>): Set<string> {
    if (Array.isArray(node)) for (const v of node) words(v, key, out)
    else if (node !== null && typeof node === "object")
        for (const [k, v] of Object.entries(node)) {
            if (key.test(k)) for (const x of [v].flat()) if (typeof x === "string") out.add(x)
            words(v, key, out)
        }
    return out
}

function board(card: CardRow, cores: number, phase: "main" | "attack", turn: PlayerId, partners: string[]): GameState {
    const s = createGame("gw", { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = true
    s.turn = 5
    s.phase = phase
    s.turnPlayer = turn
    s.priorityPlayer = turn
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 15
        p.hand = [VANILLA, BURST, ...partners]
        p.tegamoto = [...partners]
        p.trashCards = [VANILLA, BURST, ...partners]
        p.field.spirits = [VANILLA, BURST, ...partners.filter((id) => getCard(id).type === "spirit")].map((id, i) => {
            const inst = createInstance(id, 1, 4)
            inst.isRested = i > 1
            return inst
        })
    }
    s.players.p1.field.grandwalkers.push(createInstance(card.cardId, 1, cores))
    refreshLevelAsOverrides(s)
    return s
}

const grandwalkers = CARDS.filter((c) => c.nexusKind === "grandwalker")
const unused = new Map<string, string>()
const wrong = new Set<string>()
let used = 0
for (const card of grandwalkers) {
    const skills = (card.effects ?? []).filter((e) => e["ability"] === "skill" && e["kind"] === "activated")
    if (skills.length === 0) continue
    for (const e of skills) unused.set(String(e["id"]), card.name)
    const families = words(skills, /family/i, new Set())
    const partners = [...families].flatMap((f) => CARDS.find((c) => c.type === "spirit" && (c.family ?? []).includes(f)) ?? []).map((c) => c.cardId)
    const levelCores = (card.levels ?? []).map((l) => l.cores)
    for (const cores of new Set([1, 2, 3, 4, ...levelCores, ...levelCores.map((n) => n + 1), 12])) {
        for (const [phase, turn] of [["main", "p1"], ["attack", "p1"], ["attack", "p2"]] as const) {
            if (cores === 0) continue
            for (const soulInLife of [false, true]) {
                const s = board(card, cores, phase, turn, partners.slice(0, 3))
                if (soulInLife) {
                    enableSoulCore(s)
                    s.players.p1.soulCore = { zone: "life" }
                }
                if (phase === "attack") {
                    if (handleAction(s, turn, { type: "attack", instanceId: s.players[turn].field.spirits[0]!.instanceId }) !== null) continue
                    if (s.pendingChoice === null && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
                }
                if (s.pendingChoice !== null || (phase === "attack" && s.priorityPlayer !== "p1")) continue
                const view = viewFor(s, { kind: "player", pid: "p1" })
                for (const skill of grandwalkerSkills(view, "p1", view.players.p1.field.grandwalkers[0]!)) {
                    if (skill.missing > 0) continue
                    const t = structuredClone(s)
                    const gw = t.players.p1.field.grandwalkers[0]!
                    const before = gw.cores
                    const denied = handleAction(t, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: skill.effectId })
                    const where = `${card.name}（${skill.effectId}・コア${cores}個・${turn === "p1" ? "自分" : "相手"}の${phase}）`
                    if (denied !== null) {
                        wrong.add(`${where}：画面では使えるのに断る「${denied}」`)
                        continue
                    }
                    used++
                    unused.delete(skill.effectId)
                    if (before - gw.cores !== skill.cost) wrong.add(`${where}：画面は${skill.cost}個、実際は${before - gw.cores}個`)
                }
            }
        }
    }
}
console.log(`【神技】を使った場面 ${used}通り。一度も使えなかったもの ${unused.size}件：${[...unused].map(([id, name]) => `${name}（${id}）`).join("・")}`)
assert(used > 200, `総当たりが空振りしていない（${used}通り）`)
assert(wrong.size === 0, `画面とサーバーの答えが同じ${wrong.size > 0 ? `：${wrong.size}件 ${[...wrong].slice(0, 8).join("／")}` : ""}`)
summary()
