// トップ画面の「オンライン N」の数え方。トップ画面が3秒おきに取るロビーの問い合わせ（/api/lobby?ref=）を「今いる」の合図にし、
// 対人戦の接続（socket）と playerRef で重ねずに数える。トップ画面を開いているだけの人は socket をつながない（課金対策）ため。
// ブラウザの中の AI戦（Worker）はどちらも送らないので数に入らない
import type { Server } from "socket.io"

const SEEN_MS = 10_000
const MAX_REFS = 5_000 // ref は認証なしで送れるので、溜め込める数に上限を置く
const seen = new Map<string, number>()

export function notePresence(ref: unknown): void {
    if (typeof ref !== "string" || ref.length < 16 || ref.length > 64) return
    if (!seen.has(ref) && seen.size >= MAX_REFS) return
    seen.set(ref, Date.now())
}

export function onlineCount(io: Server): number {
    const now = Date.now()
    const refs = new Set<string>()
    for (const [ref, at] of seen) {
        if (now - at > SEEN_MS) seen.delete(ref)
        else refs.add(ref)
    }
    let anonymous = 0
    for (const socket of io.sockets.sockets.values()) {
        const ref: unknown = socket.handshake.auth?.["playerRef"]
        if (typeof ref === "string") refs.add(ref)
        else anonymous++
    }
    return refs.size + anonymous
}
