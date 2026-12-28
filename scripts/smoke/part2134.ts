// smoke パート2134（LM18-08 異界王の【神技】：相手の「スピリット/アルティメット/ネクサスの効果を受けない」のうち、ネクサスの分）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"

const GW = "LM18-08" // 異界王（創界神ネクサス）
const GENRA = "BS10-X01" // 幻羅星龍ガイ・アスラ
const VANILLA = "BS01-002" // ロクケラトプス

assert(getCard(GW).name === "異界王" && getCard(GENRA).name === "幻羅星龍ガイ・アスラ" && getCard(VANILLA).name === "ロクケラトプス", "前提: カードの機械確認")

function useSkill(seed: string): { s: GameState; genra: string; other: string } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    const gw = createInstance(GW, s.turn, 5)
    s.players.p1.field.grandwalkers.push(gw)
    const put = (cardId: string): string => {
        const inst = createInstance(cardId, s.turn, 1)
        s.players.p1.field.spirits.push(inst)
        return inst.instanceId
    }
    const genra = put(GENRA)
    const other = put(VANILLA)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: genra }) === null, "前提: アタック")
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "LM18-08-e3" })
    assert(err === null, `前提: 【神技】（${err}）`)
    return { s, genra, other }
}

function destroyAllBy(s: GameState, sourceType: "nexus" | "magic"): void {
    resolveAction(s, "p2", null, { type: "destroy", count: 1, all: true }, undefined, ["purple"], sourceType)
}

console.log("=== ネクサスの効果は受けず、マジックの効果は受ける ===")
{
    const { s, genra, other } = useSkill("p2134-nexus")
    destroyAllBy(s, "nexus")
    const ids = s.players.p1.field.spirits.map((x) => x.instanceId)
    assert(ids.includes(genra), "「幻羅」は相手のネクサスの効果で破壊されない")
    assert(!ids.includes(other), "「幻羅」でないスピリットは破壊される")
}
{
    const { s, genra } = useSkill("p2134-magic")
    destroyAllBy(s, "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === genra), "マジックの効果は受けて破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part2134）")
