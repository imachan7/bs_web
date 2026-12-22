import { fireAll } from "./fireAll"
import { viewFor, getCard, CARD_DB } from "../../server/src/logic/GameState"
import type { GameState, PlayerId } from "../../server/src/type"
const found = new Map<string, { n: number; ex: string }>()
let checks = 0, cur = ""
const other = (p: PlayerId): PlayerId => (p === "p1" ? "p2" : "p1")
// 見る人にとって隠れているカード（同じ番号が見える所にもあるものは除く）
function hiddenFor(s: GameState, v: PlayerId): Set<string> {
    const me = s.players[v], op = s.players[other(v)]
    const hid = new Set<string>([...op.hand, ...op.deck, ...me.deck])
    if (op.burst && op.burstRevealedCardId !== op.burst) hid.add(op.burst)
    for (const x of [...op.field.spirits, ...op.field.ultimates]) for (const u of x.underCards ?? []) hid.add(u)
    const vis = [...me.hand, ...me.trashCards, ...op.trashCards, ...me.tegamoto, ...op.tegamoto, ...me.excludedCards, ...op.excludedCards, ...(s.revealedCards?.cardIds ?? []), me.burst ?? ""]
    for (const p of [me, op]) for (const z of Object.values(p.field)) for (const i of z as { cardId: string; underCards?: string[] }[]) vis.push(i.cardId)
    for (const u of me.field.spirits.flatMap((x) => x.underCards ?? [])) vis.push(u)
    for (const id of vis) hid.delete(id)
    return hid
}
function walk(o: unknown, path: string, hid: Set<string>, hit: (p: string, id: string) => void): void {
    if (typeof o === "string") { if (hid.has(o)) hit(path, o); return }
    if (Array.isArray(o)) { for (const x of o) walk(x, path + "[]", hid, hit); return }
    if (o && typeof o === "object") for (const [k, x] of Object.entries(o)) walk(x, path ? path + "." + k : k, hid, hit)
}
function check(s: GameState, when: string): void {
    for (const v of ["p1", "p2"] as PlayerId[]) {
        checks++
        const hid = hiddenFor(s, v)
        const view = viewFor(s, v) as unknown as Record<string, unknown>
        const logs = view["log"]; delete view["log"]
        walk(view, "", hid, (p, id) => {
            const pc = s.pendingChoice
            const role = pc ? (pc.pid === v ? "選ぶ人" : "待つ人") : "待ちなし"
            const key = `${role} ${p.replace(/\bp[12]\b/g, "pX")} ${p.startsWith("pendingChoice") ? pc?.action?.type : ""}`
            const e = found.get(key)
            if (e) e.n++; else found.set(key, { n: 1, ex: `${cur} ${when} ${id} ${getCard(id).name}` })
        })
        void logs
    }
}
// 隠れたカードを同じ中身の別番号に差し替える（場やトラッシュに同じ番号があると漏れが見えないため）
function tag(id: string): string {
    if (id.endsWith("~h")) return id
    const t = id + "~h"
    if (!CARD_DB.has(t)) CARD_DB.set(t, { ...getCard(id), cardId: t })
    return t
}
;(globalThis as any).__probe = (s: GameState) => check(s, "選択待ち")
const r = fireAll({
    setup: (s) => {
        s.interactiveTargets = true
        for (const p of [s.players.p1, s.players.p2]) {
            p.hand = p.hand.map(tag); p.deck = p.deck.map(tag); if (p.burst) p.burst = tag(p.burst)
        }
    },
    onFire: ({ card, label }, s, when) => { cur = `${card.cardId} ${label}`; check(s, when) },
}, process.argv[2] ? { index: Number(process.argv[2]), total: Number(process.argv[3]) } : undefined)
console.log("発火", r.fired, "落ち", r.crashed, "検査", checks)
for (const [k, e] of [...found].sort((a, b) => b[1].n - a[1].n)) console.log(String(e.n).padStart(6), k, "｜", e.ex.slice(0, 120))
