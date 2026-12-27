// 破壊された合体スピリットから異魔神ブレイヴと普通のブレイヴを両方残したとき、異魔神はバトルを継続する候補に入らない（Q575）。
// 種類の決まり（braveKind.ts）とバトルの入口（battler.ts）を通っていることの確認
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { destroySpirit } from "../../server/src/logic/EffectModules"
import { isHostBravesOverLimit } from "../../shared/summon"

const HOST = "PB17-RVX03" // 異魔神ブレイヴ1つと、異魔神でないブレイヴ1つの両方と合体できる（通常の「2つまで」では併用できない。Q577）
const IMAJIN = "BS35-067"
const NORMAL = "BS10-063"
assert(getCard(IMAJIN).braveKind === "imajin" && getCard(NORMAL).braveKind === "normal", "前提：種類")

for (const order of [[IMAJIN, NORMAL], [NORMAL, IMAJIN]]) {
    const s = createGame("imajin-both", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    const host = createInstance(HOST, 1, 5)
    const braves = order.map((id) => createInstance(id, 1, 0))
    host.braveRefs = braves.map((b) => ({ instanceId: b.instanceId, slot: b.cardId === IMAJIN ? "right" as const : "single" as const }))
    s.players.p1.field.spirits = [host]
    s.players.p1.field.combinedBraves = [...braves]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    s.pendingChoice = null as GameState["pendingChoice"]
    s.interactiveTargets = true
    destroySpirit(s, "p1", host.instanceId, "destroy")
    let asked = false
    for (let i = 0; s.pendingChoice && i < 8; i++) {
        const pc = s.pendingChoice
        if (pc.braveBattleContinue) asked = true
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.options ? { option: pc.options[0]! } : { instanceId: pc.candidates[0]! }) }) === null, "答える")
    }
    const label = order.map((id) => getCard(id).name).join("→")
    assert(braves.every((b) => s.players.p1.field.spirits.some((x) => x.instanceId === b.instanceId)), `${label}：両方残っている`)
    assert(!asked, `${label}：継続できるのは1つだけなので、どちらで継続するかは聞かない`)
    assert(s.battle?.attackerInstanceId === braves.find((b) => b.cardId === NORMAL)!.instanceId, `${label}：普通のブレイヴがアタックを継続する`)
}
{
    // 追加枠のブレイヴ（BS23-056。ブレイヴ数を無視して合体）は上限に数えない
    const s = createGame("imajin-extra", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    const over = (hostId: string, ids: string[]): boolean => {
        const host = createInstance(hostId, 1, 5)
        const braves = ids.map((id) => createInstance(id, 1, 0))
        host.braveRefs = braves.map((b) => ({ instanceId: b.instanceId, slot: b.cardId === IMAJIN ? "right" as const : "single" as const }))
        s.players.p1.field.spirits = [host]
        s.players.p1.field.combinedBraves = braves
        refreshLevelAsOverrides(s)
        return isHostBravesOverLimit(s, "p1", host)
    }
    const SUN = "BS23-055"
    const MOON = "BS23-056"
    assert(getCard(SUN).name === "太陽剣カーディナル・サン", "前提：カード名")
    assert(!over(HOST, [IMAJIN, SUN, MOON]), "異魔神＋普通＋追加枠は超過ではない")
    assert(over(HOST, [IMAJIN, SUN, NORMAL]), "異魔神＋普通2つは超過")
    assert(over("BS13-X01", [IMAJIN, NORMAL]), "通常の「2つまで」では、異魔神と普通の併用は超過（Q577）")
}
console.log("すべてのチェックに合格しました 🎉（part1880）")
