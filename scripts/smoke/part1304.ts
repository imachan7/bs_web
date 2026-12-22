// smoke パート1304（#897：聖獣カイチの「バーストをセットしている間」の条件）
// BS28-041-e2 の condition が { ownBurstSet: true } と書かれ、checkAuraCondition が
// 知らない形だったため hasOwnFamily へ落ちて常に不成立になっていた。
// データを "hasOwnBurstSet" に直し、validate:cards で同じ取り違えを落とす。
import { act, assert, createGame, createInstance, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeConstraints } from "../../shared/rules"

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function unblockableLevels(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): number[][] {
    return activeConstraints(s, pid, inst)
        .filter((c) => c.type === "unblockableBy")
        .map((c) => (c as { filter?: { level?: number[] } }).filter?.level ?? [])
}

// バーストをセットした状態でアタックし、指定したブロッカーでブロックを試みる。
// 戻り値は act の返り値（null＝ブロック成立、文字列＝拒否の理由）
function tryBlock(burstSet: boolean, blockerCores: number): string | null {
    const s = createGame("kaichi-block", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    put(s, "p1", "BS28-041", 3) // カイチ Lv2
    const attacker = put(s, "p1", "BS06-050", 1) // 雪ん子イエティ Lv1・想獣
    const blocker = put(s, "p2", "BS01-001", blockerCores) // ゴラドン（コア数で Lv1/Lv2 を切り替え）
    s.players.p1.burstSet = burstSet
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "イエティでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    return act(s, "p2", { type: "block", instanceId: blocker.instanceId })
}

function grantedLevels(burstSet: boolean): number[][] {
    const s = createGame("kaichi-grant", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    put(s, "p1", "BS28-041", 3) // カイチ Lv2
    const attacker = put(s, "p1", "BS06-050", 1) // 雪ん子イエティ Lv1・想獣
    s.players.p1.burstSet = burstSet
    s.phase = "attack"
    s.turnPlayer = "p1"
    return unblockableLevels(s, "p1", attacker)
}

console.log("=== BS28-041 聖獣カイチ：バーストをセットしている間、想獣はLv2からもブロックされない ===")
{
    const levels = grantedLevels(true)
    assert(levels.some((l) => l.includes(1)), "バーストあり：Lv1への unblockableBy が付く（e1）")
    assert(levels.some((l) => l.includes(2)), "バーストあり：Lv2への unblockableBy が付く（e2）")
    const errLv2 = tryBlock(true, 3)
    assert(errLv2 !== null && errLv2.includes("ブロックされません"), "バーストあり：Lv2のゴラドンからはブロックされない")
    const errLv1 = tryBlock(true, 1)
    assert(errLv1 !== null && errLv1.includes("ブロックされません"), "バーストあり：Lv1のゴラドンからもブロックされない")
}

console.log("=== BS28-041 聖獣カイチ：バースト無しではLv2からはブロックされる（Lv1からはされない） ===")
{
    const levels = grantedLevels(false)
    assert(levels.some((l) => l.includes(1)), "バーストなし：Lv1への unblockableBy は付く（e1）")
    assert(!levels.some((l) => l.includes(2)), "バーストなし：Lv2への unblockableBy は付かない（e2）")
    const errLv2 = tryBlock(false, 3)
    assert(errLv2 === null, "バーストなし：Lv2のゴラドンからはブロックされる")
    const errLv1 = tryBlock(false, 1)
    assert(errLv1 !== null && errLv1.includes("ブロックされません"), "バーストなし：Lv1のゴラドンからはブロックされない")
}

console.log("すべてのチェックに合格しました 🎉（part1304）")
