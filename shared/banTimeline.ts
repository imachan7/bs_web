// 禁止・制限の移り変わりの年表（2026-12-23 ユーザー案）。改定ごとの一覧の差を取り、弾の発売日と日付の順に並べる

export interface BanHistory {
    revisions: readonly { rev: number; from: string; to: string; banned: readonly string[]; limit1: readonly string[]; limit20: readonly string[] }[]
    releases: readonly { code: string; date: string }[] // date は「2017-03」のように日が無いこともある
}

export type BanStatus = "none" | "banned" | "limit1" | "limit20"
export interface BanChange { name: string; from: BanStatus; to: BanStatus }
export type TimelineEntry =
    | { kind: "release"; date: string; codes: string[] } // 同じ日に出た弾をまとめる
    | { kind: "revision"; date: string; rev: number; changes: BanChange[] }

function statusMap(list: { banned: readonly string[]; limit1: readonly string[]; limit20: readonly string[] }): Map<string, BanStatus> {
    return new Map<string, BanStatus>([
        ...list.limit20.map((n) => [n, "limit20"] as const),
        ...list.limit1.map((n) => [n, "limit1"] as const),
        ...list.banned.map((n) => [n, "banned"] as const),
    ])
}

export function buildBanTimeline(history: BanHistory): TimelineEntry[] {
    const entries: TimelineEntry[] = []
    for (const r of history.releases) {
        const same = entries.find((e) => e.kind === "release" && e.date === r.date)
        if (same?.kind === "release") same.codes.push(r.code)
        else entries.push({ kind: "release", date: r.date, codes: [r.code] })
    }
    let before = new Map<string, BanStatus>()
    for (const rev of [...history.revisions].sort((a, b) => a.rev - b.rev)) {
        const after = statusMap(rev)
        const changes = [...new Set([...after.keys(), ...before.keys()])]
            .map((name): BanChange => ({ name, from: before.get(name) ?? "none", to: after.get(name) ?? "none" }))
            .filter((c) => c.from !== c.to)
        entries.push({ kind: "revision", date: rev.from, rev: rev.rev, changes })
        before = after
    }
    // 日付が同じなら改定を先に（その日からのルールで新しい弾を使う）
    return entries.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "revision" ? -1 : 1))
}
