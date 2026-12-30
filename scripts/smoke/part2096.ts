// smoke パート2096（消滅は破壊ではない：「破壊」としか書いていない効果を持つ全カードを実際に消滅させ、その効果が働いたら落とす）
//
// 効果が働きすぎる間違いは、動くことを見るテストでは見つからない（9-12〜12-27 の間、コアを取り除いた消滅で
// 「破壊されたとき」が働いていた）。同じ場面を、その効果がある場合と無い場合で回し、ログと枚数・コアが同じかを見る。
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, summary } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { CARDS, pickSubjectCard, type CardRow } from "./subjectCard"

type Effect = Record<string, unknown>
const VANILLA = "BS01-002"

function isDestroyEffect(e: Effect): boolean {
    if (e["kind"] === "fieldEvent" || e["kind"] === "burst" || e["kind"] === "freeSummonFromHand") return e["event"] === "ownSpiritDestroyed" || e["event"] === "opponentSpiritDestroyed"
    return e["kind"] === "reviveOnDestroy" || (e["kind"] === "triggered" && e["trigger"] === "onDestroy")
}

// 消滅（how="vanish"）か破壊を1回起こし、終わったあとの姿を返す。side＝いなくなるスピリットの持ち主
function run(card: CardRow, entry: Effect, side: PlayerId, how: "vanish" | "destroy"): string | null {
    const s: GameState = createGame("vanish", { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = false
    s.turn = 5
    s.phase = (entry["phase"] as GameState["phase"] | undefined) ?? "attack"
    s.turnPlayer = entry["turn"] === "opponent" ? "p2" : "p1"
    const cores = Math.max(...(card.levels ?? [{ cores: 1 }]).map((l) => l.cores), 1)
    const self = createInstance(card.cardId, 1, cores)
    const p1 = s.players.p1
    const selfDies = entry["kind"] === "triggered" || (entry["kind"] === "reviveOnDestroy" && (entry["scope"] ?? "self") === "self") || entry["selfOnly"] === true
    if (entry["kind"] === "burst") {
        p1.burst = card.cardId
        p1.burstSet = true
    } else if (entry["kind"] === "freeSummonFromHand") {
        const zones = entry["zones"] as string[]
        if (zones.includes("hand")) p1.hand.push(card.cardId)
        else if (zones.includes("trash")) p1.trashCards.push(card.cardId)
        else p1.tegamoto.push(card.cardId)
    } else if (card.type === "nexus") placeNexusOnField(p1, self)
    else if (card.type === "ultimate") p1.field[fieldZoneOf(self.cardId)].push(self)
    else p1.field[fieldZoneOf(self.cardId)].push(self)
    if (selfDies && (card.type === "nexus" || card.type === "ultimate" || card.type === "brave")) return null
    const subjectCard = pickSubjectCard(entry, card.cardId)
    if (!selfDies && !subjectCard) return null
    const victim = selfDies ? self : createInstance(subjectCard!.cardId, 1, Math.max(subjectCard!.levels?.[0]?.cores ?? 1, 1))
    if (!selfDies) s.players[side].field[fieldZoneOf(victim.cardId)].push(victim)
    const killerPid: PlayerId = side === "p1" ? "p2" : "p1"
    const killer = createInstance(VANILLA, 1, 3)
    s.players[killerPid].field[fieldZoneOf(killer.cardId)].push(killer)
    refreshLevelAsOverrides(s)
    const at = s.log.length
    resolveAction(s, killerPid, killer, how === "vanish" ? { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 30 } : { type: "destroy", count: 1 }, victim.instanceId)
    if (s.players[side].field.spirits.some((x) => x === victim) && how === "vanish" && victim.cores > 0) return null
    const zones = (["p1", "p2"] as const).map((pid) => {
        const p = s.players[pid]
        return [p.hand.length, p.deck.length, p.trashCards.length, p.reserve, p.trashCores, p.life, p.burst, p.field.spirits.length, p.field.ultimates.length, ...p.field.spirits.map((x) => `${x.cardId}:${x.cores}:${x.isRested}`)].join(",")
    })
    return [...s.log.slice(at), ...zones].join("\n")
}

let checked = 0
let sampled = 0
let live = 0 // そのうち、破壊なら働いた数（少なければ、この検査が空振りしている）
const wrong: string[] = []
for (const card of CARDS) {
    const targets = (card.effects ?? []).filter(isDestroyEffect)
    // 「消滅」「フィールドを離れるとき」と書いてあるカードは、消滅で働いてよい効果を持つ（欄が合っているかは validate:text が見る）
    if (targets.length === 0 || /消滅|フィールドを離れ/.test((card as { effect?: string }).effect ?? "")) continue
    const data = getCard(card.cardId) as unknown as { effects: Effect[] }
    const all = data.effects
    for (const entry of targets) {
        const side: PlayerId = entry["event"] === "opponentSpiritDestroyed" ? "p2" : "p1"
        const id = String(entry["id"])
        const pair = (how: "vanish" | "destroy"): [string | null, string | null] => {
            const withIt = run(card, entry, side, how)
            data.effects = all.filter((e) => e["id"] !== id)
            try {
                return [withIt, run(card, entry, side, how)]
            } finally {
                data.effects = all
            }
        }
        const [a, b] = pair("vanish")
        if (a === null || b === null) continue
        checked++
        if (a !== b) wrong.push(`${id} ${card.name}`)
        // 場面が効果に届いているかは、一部を破壊でも回して見れば足りる（全部回すと時間が倍になる）
        if (checked % 8 !== 0) continue
        sampled++
        const [c, d] = pair("destroy")
        if (c !== d) live++
    }
}
console.log(`消滅させた効果 ${checked}件（場面の確かめ：破壊でも回した ${sampled}件のうち ${live}件が働いた）`)
assert(checked > 500 && live > sampled / 2, `検査が空振りしていない（${checked}件・${live}/${sampled}件）`)
assert(wrong.length === 0, `「破壊」とだけ書いてある効果が、消滅で働かない${wrong.length > 0 ? `：${wrong.length}件 ${wrong.slice(0, 20).join("／")}` : ""}`)
summary()
