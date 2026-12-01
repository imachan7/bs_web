// §5.3 の変異の検査：手書きエントリを1か所だけ機械的に壊し、compare が食い違いとして
// 検出するかを数える。開発用の弾（DEV_SETS）の全エントリで、
// 「自分自身との比較で全件一致」と「変異の種類ごとの検出率」を出す
import { loadCardsBySet } from "../../data/loadCards"
import type { EffectDef } from "../../server/src/type"
import { DEV_SETS } from "./types"
import type { CompiledEntry } from "./types"
import { compareCard } from "./compare"

type MutationKind =
    | "side" // 陣営 own ↔ opponent
    | "number+1"
    | "number-1"
    | "duration" // turn ↔ battle
    | "levels-1" // levels を1つ減らす
    | "optional" // 反転
    | "target-self-remove" // target:"self" を外す
    | "target-self-add" // target:"self" を付ける
    | "filter-field-1" // filter の欄を1つ消す

type Mutation = { kind: MutationKind; path: string; effect: EffectDef }

function clone<T>(v: T): T {
    return JSON.parse(JSON.stringify(v)) as T
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
    return v !== null && typeof v === "object" && !Array.isArray(v)
}

// "action.filter[0].side" のようなパスの親コンテナと最後のキーを返す
function containerAt(root: Record<string, unknown>, path: string): { parent: Record<string, unknown> | unknown[]; key: string | number } | null {
    const segs = path.match(/[^.[\]]+/g)
    if (!segs || segs.length === 0) return null
    let cur: unknown = root
    for (const seg of segs.slice(0, -1)) {
        cur = /^\d+$/.test(seg) ? (cur as unknown[])[Number(seg)] : (cur as Record<string, unknown>)[seg]
        if (cur === undefined) return null
    }
    const last = segs.at(-1)!
    return { parent: cur as Record<string, unknown> | unknown[], key: /^\d+$/.test(last) ? Number(last) : last }
}

function setAt(root: Record<string, unknown>, path: string, value: unknown): void {
    const c = containerAt(root, path)
    if (!c) return
    if (typeof c.key === "number") (c.parent as unknown[])[c.key] = value
    else (c.parent as Record<string, unknown>)[c.key] = value
}

function deleteAt(root: Record<string, unknown>, path: string): void {
    const c = containerAt(root, path)
    if (!c || typeof c.key === "number") return
    delete (c.parent as Record<string, unknown>)[c.key]
}

function nodeAt(root: Record<string, unknown>, path: string): unknown {
    const c = containerAt(root, path)
    if (!c) return undefined
    return typeof c.key === "number" ? (c.parent as unknown[])[c.key] : (c.parent as Record<string, unknown>)[c.key]
}

// effect の木を1か所だけ壊した複製をすべて作る
function mutationsOf(effect: EffectDef): Mutation[] {
    const out: Mutation[] = []
    const root = effect as unknown as Record<string, unknown>

    const add = (kind: MutationKind, path: string, mutate: (m: Record<string, unknown>) => void): void => {
        const m = clone(effect) as unknown as Record<string, unknown>
        mutate(m)
        out.push({ kind, path, effect: m as unknown as EffectDef })
    }

    // optional の反転（§5.3。欄が無ければ true を付ける）
    if ("optional" in root) {
        add("optional", "optional", (m) => {
            m.optional = !m.optional
        })
    } else {
        add("optional", "optional(付与)", (m) => {
            m.optional = true
        })
    }

    const walk = (node: unknown, path: string): void => {
        if (Array.isArray(node)) {
            node.forEach((v, i) => walk(v, `${path}[${i}]`))
            return
        }
        if (!isPlainObject(node)) return
        for (const [key, value] of Object.entries(node)) {
            const childPath = path === "" ? key : `${path}.${key}`
            if ((key === "levels" || key === "targetLevels") && Array.isArray(value) && value.length > 0) {
                add("levels-1", childPath, (m) => {
                    const arr = nodeAt(m, childPath) as unknown[]
                    arr.pop()
                })
            } else if (/filter/i.test(key) && isPlainObject(value)) {
                for (const fk of Object.keys(value)) {
                    add("filter-field-1", `${childPath}.${fk}`, (m) => {
                        deleteAt(m, `${childPath}.${fk}`)
                    })
                }
            } else if (typeof value === "string") {
                if (value === "own" || value === "opponent") {
                    add("side", childPath, (m) => {
                        setAt(m, childPath, value === "own" ? "opponent" : "own")
                    })
                } else if (value === "turn" || value === "battle") {
                    add("duration", childPath, (m) => {
                        setAt(m, childPath, value === "turn" ? "battle" : "turn")
                    })
                }
                if (key === "target") {
                    if (value === "self") {
                        add("target-self-remove", childPath, (m) => {
                            deleteAt(m, childPath)
                        })
                    } else {
                        add("target-self-add", childPath, (m) => {
                            setAt(m, childPath, "self")
                        })
                    }
                }
            } else if (typeof value === "number") {
                for (const delta of [1, -1] as const) {
                    add(delta === 1 ? "number+1" : "number-1", childPath, (m) => {
                        setAt(m, childPath, value + delta)
                    })
                }
            }
            walk(value, childPath)
        }
    }
    walk(root, "")
    return out
}

// 検出できなかった変異の理由。正規化が既定値として同一視している欄だけがここに来るはず
function undetectedReason(mut: Mutation, original: EffectDef): string {
    const kind = (original as unknown as Record<string, unknown>).kind
    if (mut.kind === "target-self-remove" && kind === "colorAs")
        return "正規化規則 coloras-target-self：ハンドラが省略時 self として読むため（state/continuous.ts:559-562）"
    return "要調査：正規化がこの欄を捨てている"
}

function asCompiled(effect: EffectDef): CompiledEntry {
    return { effect: JSON.parse(JSON.stringify(effect)), spans: [], rules: [] }
}

const bySet = loadCardsBySet()
let cards = 0
let entries = 0
let selfMatched = 0
const selfBroken: string[] = []
const stats = new Map<MutationKind, { generated: number; detected: number }>()
const undetected: { kind: MutationKind; path: string; reason: string }[] = []

for (const [set, arr] of bySet) {
    if (!DEV_SETS.test(set)) continue
    for (const card of arr) {
        if (!card.effect || !card.effects || card.effects.length === 0) continue
        cards++
        const compiled = card.effects.map(asCompiled)
        const self = compareCard(compiled, 0, card.effects)
        entries += card.effects.length
        selfMatched += self.matched.length
        if (self.matched.length !== card.effects.length) {
            selfBroken.push(`${card.cardId}（一致${self.matched.length}/${card.effects.length}）`)
        }
        for (const [i, effect] of card.effects.entries()) {
            for (const mut of mutationsOf(effect)) {
                const s = stats.get(mut.kind) ?? { generated: 0, detected: 0 }
                s.generated++
                const result = compareCard([compiled[i]!], 0, [mut.effect])
                if (result.matched.length === 0) s.detected++
                else
                    undetected.push({
                        kind: mut.kind,
                        path: `${card.cardId}-e${i + 1}.${mut.path}`,
                        reason: undetectedReason(mut, effect),
                    })
                stats.set(mut.kind, s)
            }
        }
    }
}

console.log(`カード数（効果文あり）: ${cards}`)
console.log(`エントリ数: ${entries}`)
console.log(`自己一致: ${selfMatched}/${entries}${selfMatched === entries ? "" : `  不一致: ${selfBroken.join(", ")}`}`)
console.log("変異の種類ごとの検出率:")
let totalGen = 0
let totalDet = 0
for (const kind of [
    "side",
    "number+1",
    "number-1",
    "duration",
    "levels-1",
    "optional",
    "target-self-remove",
    "target-self-add",
    "filter-field-1",
] as MutationKind[]) {
    const s = stats.get(kind)
    if (!s) {
        console.log(`  ${kind.padEnd(20)} 対象なし`)
        continue
    }
    totalGen += s.generated
    totalDet += s.detected
    const rate = ((s.detected / s.generated) * 100).toFixed(1)
    console.log(`  ${kind.padEnd(20)} ${s.detected}/${s.generated}（${rate}%）`)
}
console.log(`  ${"合計".padEnd(20)} ${totalDet}/${totalGen}（${((totalDet / totalGen) * 100).toFixed(1)}%）`)
console.log(`検出できなかった変異: ${undetected.length}件`)
for (const u of undetected) {
    console.log(`  ${u.kind}  ${u.path}  理由: ${u.reason}`)
}
