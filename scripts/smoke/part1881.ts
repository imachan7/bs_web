// 未の十二神皇グロリアス・シープ（BS35-X04）が、デッキを破棄できずにライフを守れないとき、理由がログに出る（2026-12-23 報告）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const SHEEP = "BS35-X04"
const NO_MILL = "BS24-094" // 封印されし魔導書図書館（お互いのデッキは破棄されず…）
assert(getCard(SHEEP).name === "未の十二神皇グロリアス・シープ" && getCard(NO_MILL).name === "封印されし魔導書図書館", "前提：カードの一致")

function takeAttack(deck: number, noMill: boolean): GameState {
    const s = createGame(`sheep-${String(deck)}-${String(noMill)}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "attack"
    const attacker = createInstance("BS01-002", 1, 1)
    s.players.p1.field.spirits = [attacker]
    if (noMill) s.players.p1.field.nexuses = [createInstance(NO_MILL, 1, 0)]
    s.players.p2.field.spirits = [createInstance(SHEEP, 1, 1)]
    s.players.p2.deck = Array.from({ length: deck }, () => "BS01-002")
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    for (let i = 0; i < 4 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer!, { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    return s
}
const reasons = (s: GameState): string[] => s.log.filter((l) => l.includes("ライフを守れない"))

{
    const s = takeAttack(6, false)
    assert(s.pendingChoice !== null && reasons(s).length === 0, "デッキが6枚あれば守るか聞かれ、理由は出ない")
}
{
    const s = takeAttack(5, false)
    assert(s.pendingChoice === null && s.players.p2.life === 4, "デッキが5枚なら聞かれずライフが減る")
    assert(reasons(s).length === 1 && reasons(s)[0]!.includes("6枚未満"), `理由が1回だけ出る（${reasons(s).join()}）`)
}
{
    const s = takeAttack(30, true)
    assert(s.pendingChoice === null && s.players.p2.life === 4, "デッキが破棄されないなら聞かれずライフが減る")
    assert(reasons(s).length === 1 && reasons(s)[0]!.includes("破棄できない"), `理由が1回だけ出る（${reasons(s).join()}）`)
}
console.log("すべてのチェックに合格しました 🎉（part1881）")
