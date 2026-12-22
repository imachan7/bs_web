// カード効果の条件欄がエンジンから読まれたかを記録する実行時フック（tsx --import で読み込む）
// data/loadCards.ts には差分を残さず、読み込み口を外から包んで記録する
import * as fs from "node:fs"
import * as path from "node:path"
import Module from "node:module"

interface LoadCardsExports {
    loadAllCards: () => unknown[]
    [key: string]: unknown
}

type ModuleLoadFn = (request: string, parent: NodeModule | null, isMain: boolean) => unknown

const unreadDir = process.env.UNREAD_DIR
if (unreadDir) {
    const seen = new Map<string, Set<string>>()
    let exitRegistered = false

    const watchCards = (cards: unknown[]): unknown[] => {
        const cache = new WeakMap<object, object>()
        const meta = new WeakMap<object, { raw: object; effectId: string; propPath: string }>()
        const nativeClone = globalThis.structuredClone

        const deepClone = (x: unknown): unknown => {
            if (x === null || typeof x !== "object") return x
            const m = meta.get(x)
            if (m) return wrap(nativeClone(m.raw), m.effectId, m.propPath)
            if (Array.isArray(x)) return x.map(deepClone)
            if (x instanceof Map) return new Map([...x].map(([a, b]) => [deepClone(a), deepClone(b)]))
            if (x instanceof Set) return new Set([...x].map(deepClone))
            const proto = Object.getPrototypeOf(x)
            if (proto !== Object.prototype && proto !== null) return nativeClone(x)
            return Object.fromEntries(
                Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, deepClone(v)]),
            )
        }
        globalThis.structuredClone = deepClone as typeof globalThis.structuredClone

        const mark = (effectId: string, propPath: string, key: unknown) => {
            if (typeof key !== "string") return
            let set = seen.get(effectId)
            if (!set) {
                set = new Set<string>()
                seen.set(effectId, set)
            }
            const fullKey = propPath + "." + key
            if (set.has(fullKey)) return
            const prevLimit = Error.stackTraceLimit
            Error.stackTraceLimit = 8
            const rawFrames = (new Error().stack ?? "").split("\n").slice(2)
            Error.stackTraceLimit = prevLimit
            // Object.values / JSON.stringify による一括走査や通知用の木探索（effectNotice）は
            // 条件の判定参照として数えない（BS39-RV023 の filter のような未読条件を見逃さないため）
            if (
                rawFrames.some(
                    (line) =>
                        line.includes("Object.values") ||
                        line.includes("Function.values") ||
                        line.includes("JSON.stringify") ||
                        line.includes("effectNotice"),
                )
            ) {
                return
            }
            const frame = rawFrames.find(
                (line) =>
                    !line.includes("unread-hook") &&
                    !line.includes("loadCards") &&
                    !line.includes("Reflect") &&
                    !line.includes("Object.get") &&
                    !line.includes("Object.has") &&
                    !line.includes("<anonymous>") &&
                    !line.includes("native"),
            )
            if (frame && (frame.includes("/server/src/") || frame.includes("/shared/"))) {
                set.add(fullKey)
            }
        }

        const wrap = (obj: unknown, effectId: string, propPath: string): unknown => {
            if (obj === null || typeof obj !== "object") return obj
            const cached = cache.get(obj)
            if (cached) return cached
            const kids: Record<string, unknown> | unknown[] = Array.isArray(obj) ? [] : {}
            for (const k of Object.keys(obj)) {
                const nextPath = propPath ? propPath + "." + k : k
                ;(kids as Record<string, unknown>)[k] = wrap(
                    (obj as Record<string, unknown>)[k],
                    effectId,
                    nextPath,
                )
            }
            let bulk = 0
            const proxy = new Proxy(kids, {
                get(target, k, receiver) {
                    // JSON.stringify による一括読み取りはエンジン参照として数えない
                    if (k === "toJSON") {
                        bulk = Object.keys(target).length
                        return undefined
                    }
                    if (bulk > 0) {
                        bulk--
                        return Reflect.get(target, k, receiver)
                    }
                    mark(effectId, propPath, k)
                    return Reflect.get(target, k, receiver)
                },
                has(target, k) {
                    mark(effectId, propPath, k)
                    return Reflect.has(target, k)
                },
            })
            cache.set(obj, proxy)
            meta.set(proxy, { raw: obj, effectId, propPath })
            return proxy
        }

        const out = cards.map((card) => {
            const c = card as { cardId?: string; effects?: Array<{ id?: string }> }
            return {
                ...c,
                effects: (c.effects ?? []).map((e) => wrap(e, e.id ?? c.cardId ?? "", "")),
            }
        })
        seen.clear()

        if (!exitRegistered) {
            exitRegistered = true
            process.on("exit", () => {
                try {
                    const payload = [...seen].map(([k, v]) => [k, [...v]])
                    fs.writeFileSync(
                        path.join(unreadDir, `${process.pid}.json`),
                        JSON.stringify(payload),
                    )
                } catch {
                    // 終了時の書き込み失敗は無視
                }
            })
        }
        return out
    }

    const mod = Module as unknown as {
        _load: ModuleLoadFn
        _resolveFilename: (request: string, parent: NodeModule | null, isMain: boolean) => string
    }
    const origLoad = mod._load
    mod._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
        const result = origLoad.call(this, request, parent, isMain)
        if (!request.includes("loadCards")) return result
        let resolved = ""
        try {
            resolved = mod._resolveFilename(request, parent, isMain)
        } catch {
            return result
        }
        if (!resolved.endsWith(path.join("data", "loadCards.ts")) && !resolved.endsWith(path.join("data", "loadCards.js"))) {
            return result
        }
        const exp = result as LoadCardsExports
        if (typeof exp?.loadAllCards !== "function") return result
        const origLoadAll = exp.loadAllCards
        const wrappedLoadAll = () => {
            const cards = origLoadAll()
            return (new Error().stack ?? "").includes("GameState") ? watchCards(cards) : cards
        }
        return new Proxy(exp, {
            get(target, prop, receiver) {
                if (prop === "loadAllCards") return wrappedLoadAll
                return Reflect.get(target, prop, receiver)
            },
        })
    }
}
