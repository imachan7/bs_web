// smoke パート2191（支払いと【転召】で、[ソウルコア]の所在とコアの数が合う。2026-12-28 にリザーブが -1 になると報告）
import { assert, assertSoulCoreConsistent, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import { effectiveCost } from "../../server/src/logic/RuleValidator"

const WORM = "CB05-020" // ワームモン（コスト3）
const PAILDRA = "CB05-X04"
const FIGHTER = "CB05-X05"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(WORM).name === "ワームモン" && getCard(WORM).type === "spirit", "ワームモンはスピリット")
assert(getCard(PAILDRA).name === "パイルドラモン", "パイルドラモン")
assert(getCard(FIGHTER).name === "インペリアルドラモン ファイターモード", "ファイターモード")

function game(seed: string) {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    const p = s.players.p1
    p.reserve = 1
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    p.hand = [WORM, FIGHTER]
    const pail = createInstance(PAILDRA, 1, 7)
    p.field.spirits.push(pail)
    return { s, p, pail }
}
// パイルドラモンの緑シンボルで軽減されたあとの、実際のコストを数える
const total = (p: ReturnType<typeof game>["p"]) => p.reserve + p.trashCores + p.field.spirits.reduce((n, i) => n + i.cores, 0)
const COST = (() => {
    const { s, p, pail } = game("cost")
    p.reserve = 9
    p.soulCore = null
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "コストを測る召喚が通る")
    assert(pail.cores === 7, "測るときは場のコアを使わない")
    return p.trashCores
})()
assert(COST >= 1, `ワームモンのコストは1以上（${COST}）`)

console.log("=== 1. コスト＝ソウルコア＋場のコア、置くコア＝場のコア ===")
{
    const { s, p, pail } = game("soul-cost")
    const before = total(p)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, paySources: [{ instanceId: pail.instanceId, count: COST }], paySoulCoreFromReserve: true })
    assert(err === null, `召喚できる（${err}）`)
    assert(p.soulCore?.zone === "trash" && p.reserve === 0 && p.trashCores === COST, `[ソウルコア]がコストとしてトラッシュへ行く（${JSON.stringify(p.soulCore)}・リザーブ${p.reserve}・トラッシュ${p.trashCores}）`)
    const worm = p.field.spirits.find((i) => i.cardId === WORM)
    assert(worm !== undefined && worm.soulCoreOn !== true, "置いたコアは場のコア（[ソウルコア]ではない）")
    assert(total(p) === before, "コアの総数は変わらない")
    assert(assertSoulCoreConsistent(s) === null, `[ソウルコア]の所在と数が合う（${assertSoulCoreConsistent(s)}）`)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: pail.instanceId }) !== null && p.reserve >= 0, "[ソウルコア]を使い終えたので《煌臨》できず、リザーブはマイナスにならない")
}

console.log("=== 2. コストも置くコアも場のコアで足りるときは、[ソウルコア]を使わない ===")
{
    const { s, p, pail } = game("field-all")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, paySources: [{ instanceId: pail.instanceId, count: COST + 1 }] })
    assert(err === null, `召喚できる（${err}）`)
    assert(p.soulCore?.zone === "reserve" && p.reserve === 1 && p.trashCores === COST, "リザーブの[ソウルコア]はそのまま")
    assert(assertSoulCoreConsistent(s) === null, "[ソウルコア]の所在と数が合う")
}

console.log("=== 3. 支払い方の全組み合わせで、コアの総数と[ソウルコア]の所在が合う ===")
{
    const NEXUS = "BS03-106" // 深緑の樹海（Lv2＝コア1個）
    const CHANGE = "CB05-052" // インペリアルドラモン ドラゴンモード（【チェンジ】）
    const nexus = getCard(NEXUS)
    assert(nexus.type === "nexus" && nexus.name === "深緑の樹海", `${nexus.name}はネクサス`)
    assert(getCard(CHANGE).name === "インペリアルドラモン ドラゴンモード", "ドラゴンモード")
    const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤シンボル1つ）
    const ROCK = "BS01-002" // ロクケラトプス（コスト1・赤軽減1。Lv3はコア3個）
    const free = game("free").s
    free.players.p1.field.nexuses.push(createInstance(RED_NEXUS, 1, 0))
    assert(effectiveCost(free, "p1", getCard(ROCK)) === 0, "赤シンボルがあればロクケラトプスはコスト0")
    for (let i = 0; i < 4; i++) free.players.p1.field.nexuses.push(createInstance(NEXUS, 1, 0))
    assert(effectiveCost(free, "p1", nexus) === 0, "緑シンボルがそろえば深緑の樹海はコスト0")
    const bad = new Map<string, string>()
    const ok: Record<string, number> = {}
    const run = (kind: "summon" | "summonReduced" | "setNexus" | "change" | "summonFree" | "setNexusFree", level = 1): void => {
        for (let reserve = 0; reserve <= 3; reserve++)
            for (const soulAt of ["reserve", "field"] as const)
                for (let count = 0; count <= 6; count++)
                    for (const useReserveSoul of [undefined, "pay", "place"] as const)
                        for (const useFieldSoul of [undefined, "includeSoulCore", "soulCoreToMaintain"] as const) {
                            if (soulAt === "reserve" ? reserve < 1 || useFieldSoul !== undefined : useReserveSoul !== undefined) continue
                            const { s, p, pail } = game("all")
                            p.reserve = reserve
                            if (soulAt === "field") {
                                p.soulCore = { zone: "instance", instanceId: pail.instanceId }
                                pail.soulCoreOn = true
                            }
                            if (kind === "summonReduced") for (const c of ["CB05-020", "CB05-020"]) p.field.spirits.push(createInstance(c, 1, 1))
                            // コスト0（#2496）：[ソウルコア]をコストに使う指定でも、払う先が無い
                            if (kind === "summonFree") p.field.nexuses.push(createInstance(RED_NEXUS, 1, 0))
                            if (kind === "setNexusFree") for (let i = 0; i < 4; i++) p.field.nexuses.push(createInstance(NEXUS, 1, 0))
                            p.hand = [kind === "summonFree" ? ROCK : kind === "setNexus" || kind === "setNexusFree" ? NEXUS : kind === "change" ? CHANGE : WORM]
                            const paySources = count > 0 ? [{ instanceId: pail.instanceId, count, ...(useFieldSoul !== undefined ? { [useFieldSoul]: true as const } : {}) }] : undefined
                            const pay = { ...(paySources ? { paySources } : {}), ...(useReserveSoul === "pay" ? { paySoulCoreFromReserve: true } : {}) }
                            const place = useReserveSoul === "place" ? { placeSoulCoreFromReserve: true } : {}
                            const before = total(p)
                            if (kind === "change") {
                                s.phase = "main"
                                if (handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${CHANGE}-e1`, ...pay }) !== null) continue
                            } else if (handleAction(s, "p1", kind === "setNexus" || kind === "setNexusFree" ? { type: "setNexus", handIndex: 0, level: 2, ...pay, ...place } : { type: "summon", handIndex: 0, level, ...pay, ...place }) !== null) continue
                            ok[kind] = (ok[kind] ?? 0) + 1
                            const after = total(p) + p.field.nexuses.reduce((n, i) => n + i.cores, 0)
                            const problem = p.reserve < 0 ? "リザーブがマイナス" : (assertSoulCoreConsistent(s) ?? (count > 0 && useFieldSoul !== undefined && p.soulCore?.zone === "instance" && p.soulCore.instanceId === pail.instanceId ? "使う指定の[ソウルコア]が元のスピリットに残った" : after !== before ? `コアの総数が${before}→${after}` : null))
                            if (problem) bad.set(`${kind} ${problem}`, JSON.stringify({ reserve, soulAt, ...pay, ...place }))
                        }
    }
    for (const kind of ["summon", "summonReduced", "setNexus", "change", "setNexusFree"] as const) run(kind)
    for (const level of [1, 2, 3]) run("summonFree", level)
    assert(ok.summon! > 20 && ok.summonReduced! > 10 && ok.setNexus! > 10 && ok.change! > 5 && ok.summonFree! > 20 && ok.setNexusFree! > 3, `支払いの通った組み合わせがそれぞれある（${JSON.stringify(ok)}）`)
    assert(bad.size === 0, `どの組み合わせでも合う（${[...bad].map(([k, v]) => `${k} ${v}`).join("／")}）`)
}

console.log("=== 4. 【転召】でコアすべてをトラッシュに置くと、[ソウルコア]もトラッシュへ行く ===")
{
    const TENSHO = "BS08-016" // 冥蛇士ボティス（【転召：コスト1以上/トラッシュ】）
    assert(getCard(TENSHO).name === "冥蛇士ボティス", "冥蛇士ボティス")
    const { s, p, pail } = game("tensho")
    p.reserve = 9
    p.hand = [TENSHO]
    p.soulCore = { zone: "instance", instanceId: pail.instanceId }
    pail.soulCoreOn = true
    const before = total(p)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null && p.field.spirits.every((i) => i !== pail), `召喚でき、パイルドラモンは【転召】で消滅する（${err}）`)
    assert(JSON.stringify(p.soulCore) === `{"zone":"trash"}` && assertSoulCoreConsistent(s) === null, `[ソウルコア]はトラッシュにある（${JSON.stringify(p.soulCore)}）`)
    assert(total(p) === before, `コアの総数は変わらない（${before}→${total(p)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2191）")
