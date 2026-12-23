// smoke パート1826（禁止・制限の年表：改定の差と発売日の並び）
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { loadAllCards } from "../../data/loadCards"
import { buildBanTimeline, type BanHistory } from "../../shared/banTimeline"
import { ERA_REVISIONS } from "../../shared/rules/regulation"
import { assert } from "./helpers"

const history = JSON.parse(readFileSync(join(__dirname, "../../data/banHistory.json"), "utf-8")) as BanHistory

console.log("=== データ ===")
{
    const names = new Set(loadAllCards().map((c) => c.name))
    const missing = history.revisions.flatMap((r) => [...r.banned, ...r.limit1]).filter((n) => !names.has(n))
    assert(missing.length === 0, `年表のカード名がすべてカードにある: ${missing.join("・")}`)
    // 対戦の判定に使う一覧（data/banlist）と食い違わない
    for (const rev of ERA_REVISIONS) {
        const used = JSON.parse(readFileSync(join(__dirname, `../../data/banlist/rev${String(rev).padStart(2, "0")}.json`), "utf-8")) as { banned: string[]; limit1: string[] }
        const mine = history.revisions.find((r) => r.rev === rev)
        const same = (a: readonly string[], b: readonly string[]): boolean => [...a].sort().join() === [...b].sort().join()
        assert(mine !== undefined && same(mine.banned, used.banned) && same(mine.limit1, used.limit1), `第${String(rev)}回が対戦の一覧と同じ`)
    }
    assert(history.revisions.every((r, i) => i === 0 || r.from > history.revisions[i - 1]!.to), "改定の期間が重ならず順に並ぶ")
}

console.log("=== 並びと差 ===")
{
    const t = buildBanTimeline({
        revisions: [
            { rev: 1, from: "2009-05-01", to: "2009-12-31", banned: [], limit1: ["A", "B"], limit20: [] },
            { rev: 2, from: "2010-01-01", to: "2010-05-31", banned: ["A"], limit1: ["C"], limit20: [] },
        ],
        releases: [{ code: "BS02", date: "2010-01-01" }, { code: "BS01", date: "2008-09-13" }, { code: "SD01", date: "2008-09-13" }],
    })
    assert(t.map((e) => e.kind + e.date).join() === "release2008-09-13,revision2009-05-01,revision2010-01-01,release2010-01-01", "日付の順。同じ日は改定が先")
    assert(t[0]!.kind === "release" && t[0]!.codes.join() === "BS01,SD01", "同じ日の弾はまとめる")
    const second = t[2]!
    assert(second.kind === "revision" && second.changes.map((c) => `${c.name}:${c.from}>${c.to}`).sort().join() === "A:limit1>banned,B:limit1>none,C:none>limit1", "制限→禁止・解除・新しい制限")
}

console.log("すべてのチェックに合格しました 🎉（part1826）")
