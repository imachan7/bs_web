// CPU 同士の対戦で、指定したデッキ・弾のカードが対戦を止めないかを見る（公開の前に回す。定型の検証には入れない）。
// 2026-12 に「CPU が馬神 弾を使うとゲームが終わる」ことがあり、1枚ずつのテストでは見つからなかったため作った。
// 見るのは壊れ方だけ：例外・手が尽きて進まない・カードの総数が変わる。BS_DEBUG_CHECKS=1 なら、中断した後に盤面が動いていないかも見る。
// 使い方: tsx scripts/ai-decks.ts <レシピのキー…> [--sets=BS52,BS53] [--n=局数（1組あたり。既定2）] [--seed=数] [--only=再現したい1局の名前] [--part=1/4（4つに分けた1つ目）]
//   --sets には弾の番号（BS52）か、ハイフンの無い配布カードの頭の文字（P・EX・GX・PX・X）を書く
//   --sets を付けると、その弾のカードだけで組んだデッキ（3枚ずつ13種＋1枚）を、全部のカードが1度は入るまで作って総当たりする
import { takeBattleLeftovers } from "../server/src/logic/battleLeftovers"
import { takeLedger } from "../server/src/logic/zoneLedger"
import { createGame } from "../server/src/logic/GameState"
import { runTurnStart } from "../server/src/logic/PhaseManager"
import { pumpAiSync } from "../server/src/ai/runner"
import { loadAllCards } from "../data/loadCards"
import { DECK_RECIPES } from "../data/constants"
import { isTokenCard } from "../shared/cardDb"
import { isBackFace } from "../shared/rules/cardFace"
import type { DeckSpec, GameState, PlayerId } from "../server/src/type"
import { countCards } from "./smoke/countCards"

const args = process.argv.slice(2)
const opt = (name: string): string | undefined => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const N = Number(opt("n") ?? 2)
const MAX_ACTIONS = 6000
const BASE_SEED = Number(opt("seed") ?? 20270101)
const ONLY = opt("only")
const PART = (opt("part") ?? "1/1").split("/").map(Number) // 分けて同時に回す（例: --part=1/4 〜 4/4）
let pairNo = 0
let seed = BASE_SEED
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
// 対戦の中（シャッフル・CPU の選び方）も同じ種で動かし、見つけた壊れ方を再現できるようにする
Math.random = rnd

const decks: { name: string; spec: DeckSpec }[] = []
for (const key of args.filter((a) => !a.startsWith("--"))) {
    if (DECK_RECIPES[key] === undefined) throw new Error(`レシピが無い: ${key}`)
    decks.push({ name: key, spec: key })
}
const sets = opt("sets")?.split(",") ?? []
if (sets.length > 0) {
    const pool = loadAllCards().filter((c) => sets.some((s) => c.cardId.startsWith(`${s}-`) || (!c.cardId.includes("-") && c.cardId.replace(/\d+$/, "") === s)) && !isBackFace(c) && !isTokenCard(c.cardId)).map((c) => c.cardId)
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1))
        ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
    }
    for (let i = 0; i < pool.length; i += 14) {
        const kinds = [...pool.slice(i, i + 14), ...pool].filter((id, k, all) => all.indexOf(id) === k).slice(0, 14)
        decks.push({ name: `弾${i / 14 + 1}`, spec: Object.fromEntries(kinds.map((id, k) => [id, k < 13 ? 3 : 1])) })
    }
}
if (decks.length === 0) throw new Error("デッキが無い（レシピのキーか --sets= を渡す）")

// 選択の途中・使用中のマジックがある間は、同じ札が2か所で数えられることがある（無償使用の確認中など）ので、落ち着いた時点だけで数える
const settled = (s: GameState): boolean => s.pendingChoice === null && s.resumeStack.length === 0 && (s.magicsInUse?.length ?? 0) === 0 && (s.declaredBursts?.length ?? 0) === 0

let played = 0
let turns = 0
const bad: string[] = []
// 見つけしだい出す（長く回している途中でも読めるように）
const report = (msg: string): void => {
    bad.push(msg)
    console.log(`❌ ${msg}`)
}
for (let a = 0; a < decks.length; a++) {
    for (let b = a; b < decks.length; b++) {
        for (let n = 0; n < N; n++) {
            const pair = `${decks[a]!.name}-${decks[b]!.name}-${n}`
            if (ONLY !== undefined && ONLY !== pair) continue
            if (pairNo++ % PART[1]! !== PART[0]! - 1) continue
            // 1局ごとに種を決め直す（--only= で、その1局だけを同じ手順で再現できる）
            seed = [...`${BASE_SEED}:${pair}`].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7)
            const label = `${decks[a]!.name} 対 ${decks[b]!.name} #${n}（再現: --only=${pair}）`
            let tail: string[] = []
            const moves: string[] = []
            try {
                const s = createGame(`ai-${a}-${b}-${n}`, { p1: "A", p2: "B" }, { p1: decks[a]!.spec, p2: decks[b]!.spec })
                runTurnStart(s)
                s.interactiveTargets = true
                const cards = countCards(s)
                let total = 0
                let counted = false
                while (!s.winner && total < MAX_ACTIONS) {
                    const logFrom = s.log.length
                    const movesFrom = moves.length
                    const acted = (["p1", "p2"] as PlayerId[]).reduce((sum, pid) => sum + pumpAiSync(s, pid, 60, (m) => void moves.push(`${pid} ${JSON.stringify(m.action)}｜${s.pendingChoice?.prompt ?? s.phase}｜場 ${(["p1", "p2"] as PlayerId[]).map((q) => s.players[q].field.spirits.map((x) => `${x.cardId}:${x.instanceId}(${x.cores})`).join(",")).join(" / ")}`)), 0)
                    tail = s.log.slice(-4).map((l) => (typeof l === "string" ? l : JSON.stringify(l)))
                    if (!counted && settled(s) && countCards(s) !== cards) {
                        counted = true
                        report(`${label}：カードの総数が変わった（${cards} → ${countCards(s)}、ターン${s.turn}）\n    ${s.log.slice(Math.max(0, logFrom - 3)).map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n    ")}\n    その間の手:\n    ${moves.slice(movesFrom).join("\n    ")}`)
                    }
                    if (acted === 0) {
                        report(`${label}：手が尽きて進まない（ターン${s.turn}・${s.phase}・選択待ち ${s.pendingChoice?.prompt ?? "なし"}）\n    ${tail.join("\n    ")}`)
                        break
                    }
                    total += acted
                }
                for (const p of new Set(takeBattleLeftovers())) report(`${label}：${p}`)
                for (const p of new Set(takeLedger())) report(`${label}：[帳簿] ${p}`)
                if (total >= MAX_ACTIONS) report(`${label}：${MAX_ACTIONS}手で決着しない（ターン${s.turn}・${s.phase}・選択待ち ${s.pendingChoice?.prompt ?? "なし"}）\n    ${s.log.slice(-12).map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n    ")}\n    最後の手:\n    ${moves.slice(-8).join("\n    ")}`)
                played++
                turns += s.turn
            } catch (e) {
                report(`${label}：例外 ${(e as Error).stack?.split("\n").slice(0, 5).join("\n    ")}\n    直前 ${tail.join("\n    ")}`)
            }
        }
    }
}
console.log(`${decks.length}デッキ・${played}局（平均${(turns / Math.max(1, played)).toFixed(1)}ターン）`)
console.log(bad.length === 0 ? "✅ 例外・詰まり・カードの増減なし" : `❌ ${bad.length}件`)
process.exitCode = bad.length === 0 ? 0 : 1
