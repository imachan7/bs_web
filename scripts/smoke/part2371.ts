// smoke パート2371（#2607②：得た効果（lentSpiritsOf）の「フィールドに残る」も
// opponentSpiritLeftField と同じ列に並ぶ。Q18281）
import { assert, createGame, getCard, handleAction, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

const GODZILLA = "PB02-G08" // ゴジラ（2004）
const KIMERA = "SJ19-02" // カオティック・キマイラガン（Lv1:1/Lv2:3/Lv3:4）
const VANILLA = "BS01-002" // ロクケラトプス
const RETURN_STAY_AUTO = "BS41-RV009" // 非任意 alsoOnReturn（Lv3のみ）
const RETURN_STAY_OPT = "BS41-030" // 任意 alsoOnReturn（Lv1-2・ボイドからコア1個）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GODZILLA).name === "ゴジラ（2004）", "GODZILLA")
    assert(getCard(KIMERA).name === "カオティック・キマイラガン", "KIMERA")
    assert(getCard(RETURN_STAY_AUTO).effects.some((e) => e.kind === "reviveOnDestroy" && e.alsoOnReturn === "leave" && e.optional !== true), "RETURN_STAY_AUTO は非任意")
    assert(getCard(RETURN_STAY_OPT).effects.some((e) => e.kind === "reviveOnDestroy" && e.alsoOnReturn === "leave" && e.optional === true), "RETURN_STAY_OPT は任意")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function answer(s: GameState, want: string, max = 16): void {
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => o.includes(want)) ?? pc.options?.find((o) => !/^\d+\./.test(o) && o.includes("フィールドに残る"))
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.cardIndices?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. 得た任意の「残る」も列に並ぶ（Q18281 両順番） ===")
for (const stayFirst of [true, false]) {
    const s = game(`lent-opt-${stayFirst}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 2) // Lv2
    const kimera = putOnField(s, "p2", KIMERA, 3) // Lv2
    refreshLevelAsOverrides(s)
    s.players.p2.kimeraCards = [RETURN_STAY_OPT]
    resolveAction(s, "p2", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(kimera), `前提：キマイラガンは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("=== 2. 得た非任意の「残る」も列に並ぶ（Q18281 両順番） ===")
for (const stayFirst of [true, false]) {
    const s = game(`lent-auto-${stayFirst}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const kimera = putOnField(s, "p2", KIMERA, 4) // Lv3
    refreshLevelAsOverrides(s)
    s.players.p2.kimeraCards = [RETURN_STAY_AUTO]
    resolveAction(s, "p2", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(kimera), `前提：キマイラガンは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("すべてのチェックに合格しました 🎉（part2371）")
