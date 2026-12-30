// smoke パート2280（召喚のためにボイドへ置く通行料〔BS22-012 骸魔インプ〕は、[ソウルコア]では払えない）
import { readFileSync, readdirSync } from "node:fs"
import { assert, assertSoulCoreConsistent, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"

const IMP = "BS22-012" // 骸魔インプ（コスト4/6/7の召喚に、リザーブのコア1個をボイドへ）
const ANT = "BS05-024" // 用心棒アントマン（コスト4・効果なし）
const SRC = "BS01-002" // ロクケラトプス（効果の発生源の代わり）
const PAIL = "CB05-X04" // パイルドラモン（場のコアの置き場）
assert(getCard(IMP).name === "骸魔インプ" && getCard(ANT).name === "用心棒アントマン" && getCard(ANT).cost === 4, "カードの確認")

function game(reserve: number, field: number, soul: boolean, interactive: boolean) {
    const s = createGame("toll", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.interactiveTargets = interactive
    const p = s.players.p1
    p.reserve = reserve
    p.trashCores = 0
    p.soulCore = soul ? { zone: "reserve" } : null
    p.hand = [ANT]
    const src = createInstance(SRC, 1, 1)
    const pail = createInstance(PAIL, 1, field)
    p.field.spirits.push(src, ...(field > 0 ? [pail] : []))
    s.players.p2.field.spirits.push(createInstance(IMP, 1, 1))
    const total = () => p.reserve + p.trashCores + p.field.spirits.reduce((n, i) => n + i.cores, 0)
    return { s, p, src, pail, total, before: total(), summoned: () => p.field.spirits.some((x) => x.cardId === ANT) }
}

console.log("=== 1. 通常の召喚と効果での召喚の、支払い方の全組み合わせ ===")
{
    const bad = new Set<string>()
    const done = { normal: 0, effect: 0 }
    const check = (label: string, g: ReturnType<typeof game>, normalReserve: number): void => {
        const where = `${label} 結果：リザーブ${g.p.reserve}・${JSON.stringify(g.p.soulCore)}`
        if (g.p.reserve < 0) bad.add(`リザーブがマイナス：${where}`)
        const mismatch = assertSoulCoreConsistent(g.s)
        if (mismatch !== null) bad.add(`${mismatch}：${where}`)
        if (g.summoned() && normalReserve < 1) bad.add(`通常コアが無いのに召喚できた：${where}`)
        if (g.summoned() && g.total() !== g.before - 1) bad.add(`ボイドへ置いた数が1でない：${where}`)
        if (!g.summoned() && g.total() !== g.before) bad.add(`召喚できないのにコアが減った：${where}`)
    }
    for (let reserve = 0; reserve <= 6; reserve++) for (const soul of [false, true]) {
        if (soul && reserve < 1) continue
        const normal = reserve - (soul ? 1 : 0)
        for (let count = 0; count <= 6; count++) for (const useSoul of [undefined, "pay", "place"] as const) {
            if (useSoul !== undefined && !soul) continue
            const g = game(reserve, 7, soul, true)
            const err = handleAction(g.s, "p1", {
                type: "summon", handIndex: 0, level: 1,
                ...(count > 0 ? { paySources: [{ instanceId: g.pail.instanceId, count }] } : {}),
                ...(useSoul === "pay" ? { paySoulCoreFromReserve: true } : useSoul === "place" ? { placeSoulCoreFromReserve: true } : {}),
            })
            if (err === null) done.normal++
            check(`通常 リザーブ${reserve} [ソウルコア]${soul} 場から${count} ${useSoul}`, g, normal)
        }
        for (const pay of [{}, { payCost: true }] as const) for (const field of [0, 7]) for (let pick = -1; pick < 4; pick++) {
            const g = game(reserve, field, soul, pick >= 0)
            const label = `効果 ${JSON.stringify(pay)} リザーブ${reserve} [ソウルコア]${soul} 場${field} 選択${pick}`
            resolveAction(g.s, "p1", g.src, { type: "summon", from: "hand", count: 1, ...pay })
            for (let i = 0; g.s.pendingChoice && i < 6; i++) {
                const c = g.s.pendingChoice
                const answers = [{ option: c.options?.[Math.min(pick, c.options.length - 1)] }, { option: c.options?.[0] }, { cardIndex: c.cardIndices?.[0] }, {}]
                if (!answers.some((a) => handleAction(g.s, c.pid, { type: "resolveChoice", ...a } as Parameters<typeof handleAction>[2]) === null)) {
                    bad.add(`選択に答えられない：${label} ${c.prompt}`)
                    break
                }
            }
            if (g.summoned()) done.effect++
            check(label, g, normal)
        }
    }
    assert(done.normal > 30 && done.effect > 60, `召喚できた組み合わせがそれぞれある（${JSON.stringify(done)}）`)
    assert(bad.size === 0, `どの組み合わせでも、通行料は通常コアで1個だけ払う（${bad.size}件：${[...bad].slice(0, 4).join("／")}）`)
}

console.log("=== 2. 通行料を読むファイルは、払えるかを共通の判定で見る ===")
{
    const files = ["server/src", "shared"].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => `${dir}/${f}`))
    // 数を渡すだけで、払えるかは渡した先（payFreeSummonSurchargeKeeping・summonCoreOptions・summonPayable）が見る
    const except = ["millFreeSummon", "summonPrelude", "trashOnNameSummoned"].map((f) => `server/src/logic/${f}.ts`)
    const readers = files.filter((f) => /summonVoidToll\(/.test(readFileSync(f, "utf8")))
    const missing = readers.filter((f) => !except.includes(f) && !readFileSync(f, "utf8").includes("voidTollPayable("))
    assert(readers.length >= 10 && missing.length === 0, `summonVoidToll を読むなら voidTollPayable も見る（${missing.join("、")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2280）")
