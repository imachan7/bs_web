// smoke テストのランナー（本体は scripts/smoke/ に分割。npm run smoke / smoke:quiet で実行）
//
// 新しいテストは scripts/smoke/partN.ts を追加するだけでよい（**ここへの import 追記は不要**。
// ファイル名から自動で拾って番号順に実行する）。
//
// パートごとに try/catch で囲っているのは対話モード（--interactive）のため。
// 対話モードでは選択結果が非対話時と変わるので、**テスト本体が落ちる**ことがある
// （例：期待した位置にスピリットがおらず undefined を参照する）。それは engine のバグではなく
// テストコードの前提崩れなので、1件で残り全パートを止めないよう捕捉して次へ進む。
// 通常モードでは従来どおり即座に投げ直す（挙動を変えない）。
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { noteHarnessError, reportEmptyPart, reportMutationAfterSuspend, reportNegativeCores, summary, waitAsyncPart } from "./smoke/helpers"

const INTERACTIVE =
    process.argv.includes("--interactive") || process.env.SMOKE_INTERACTIVE === "1"

const dir = join(__dirname, "smoke")
const parts = readdirSync(dir)
    .map((f) => /^part(\d+)\.ts$/.exec(f))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ file: `./smoke/part${m[1]}`, n: Number(m[1]) }))
    .sort((a, b) => a.n - b.n)

// SMOKE_SHARD=i/n（例: 1/4〜4/4）が指定されたときは、番号順に並べた part を交互に配って i 番目の組だけ回す。
// 全カードを総当たりする part（SHARDED_PARTS）は内部でカード単位に分割して全組で分担し、残りの part を剰余で配る。
// 中で SMOKE_SHARD を読む part をここに入れ忘れると、1組だけで回って残りのカードを誰も見ない（part1813 が実際にそうなっていた）。下で突き合わせて止める。
const SHARDED_PARTS = [190, 1813]
function parseShard(raw: string | undefined): { index: number; total: number } | null {
    if (raw === undefined || raw.trim() === "") return null
    const m = /^(\d+)\/(\d+)$/.exec(raw.trim())
    if (!m) throw new Error(`SMOKE_SHARD の形式が不正です（"i/n" の形で指定してください）: ${raw}`)
    const index = Number(m[1])
    const total = Number(m[2])
    if (total < 1 || index < 1 || index > total) {
        throw new Error(`SMOKE_SHARD の範囲が不正です（1 <= i <= n にしてください）: ${raw}`)
    }
    return { index, total }
}

const shard = parseShard(process.env.SMOKE_SHARD)
{
    const readers = parts.filter((p) => readFileSync(join(__dirname, `${p.file}.ts`), "utf-8").includes("process.env.SMOKE_SHARD")).map((p) => p.n)
    if (readers.join() !== SHARDED_PARTS.join()) throw new Error(`SMOKE_SHARD を読む part（${readers.join("・")}）と SHARDED_PARTS（${SHARDED_PARTS.join("・")}）が合っていません`)
}
const selectedParts = (() => {
    if (!shard) return parts
    const other = parts.filter((p) => !SHARDED_PARTS.includes(p.n))
    const picked = other.filter((_, idx) => idx % shard.total === shard.index - 1)
    picked.push(...parts.filter((p) => SHARDED_PARTS.includes(p.n)))
    return picked.sort((a, b) => a.n - b.n)
})()

if (shard) {
    console.log(`[SMOKE_SHARD=${shard.index}/${shard.total}] ${selectedParts.length}/${parts.length} パートを実行（part${SHARDED_PARTS.join("・")} はカード単位で分割）`)
}

async function main(): Promise<void> {
    for (const part of selectedParts) {
        try {
            require(part.file)
            await waitAsyncPart()
        } catch (e) {
            if (!INTERACTIVE) throw e
            noteHarnessError(`part${part.n}`, e as Error)
        }
        reportMutationAfterSuspend(`part${part.n}`)
        reportNegativeCores(`part${part.n}`)
        if (!INTERACTIVE) reportEmptyPart(`part${part.n}`)
    }

    summary()
}

main().catch((e) => {
    console.error(e)
    process.exit(1)
})
