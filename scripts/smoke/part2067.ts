// smoke パート2067（【バースト】「この効果発揮後、召喚する」は破壊時効果などより後／「『このスピリットの召喚時』発揮後」はブレイヴの召喚時では発動しない）
import { assert, createGame, createInstance, getCard, handleAction, placeBurst } from "./helpers"
import type { GameState } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const SMOKE = "BS11-009" // スモークロコ（『破壊時』1枚ドロー）
const BURST_LIFE = "BS44-012" // 【バースト：自分のライフ減少後】BP13000以下2体を破壊 → 召喚
const BURST_SUMMON = "BS45-042" // 【バースト：相手の『このスピリットの召喚/煌臨時』発揮後】
const SPIRIT = "BS01-030" // グリプ・ハンズ（『召喚時』1枚ドロー）
const BRAVE = "BS10-064" // 骸戦車ゲパルバート（『このブレイヴの召喚時』1枚ドロー）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = false
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p2.hand = []
    return s
}

console.log("=== 1. 破壊時効果が済んでから召喚する（BS44-012） ===")
{
    const s = game("p2067-1")
    placeBurst(s, "p2", BURST_LIFE)
    const atk = createInstance(VANILLA, 1, 1)
    s.players.p1.field.spirits = [atk, createInstance(SMOKE, 1, 1)]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックする")
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
    if (s.battle) handleAction(s, "p2", { type: "takeLife" })
    const name = getCard(BURST_LIFE).name
    const drew = s.log.findIndex((l) => l.includes("P1は") && l.includes("ドロー") && s.log.indexOf(l) > s.log.findIndex((m) => m.includes("アタックした")))
    const summoned = s.log.findIndex((l) => l.includes(name) && l.includes("召喚"))
    assert(s.players.p1.field.spirits.length === 0 && s.players.p2.field.spirits.some((x) => x.cardId === BURST_LIFE), "2体を破壊して召喚した")
    assert(drew >= 0 && summoned > drew, `スモークロコの破壊時ドロー → 召喚 の順（ドロー ${drew} 行目・召喚 ${summoned} 行目）`)
}

console.log("=== 2. スピリットの召喚時の後だけ発動する（BS45-042） ===")
for (const [cardId, fires] of [[SPIRIT, true], [BRAVE, false]] as const) {
    const s = game(`p2067-2-${cardId}`)
    placeBurst(s, "p2", BURST_SUMMON)
    s.players.p1.hand = [cardId]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, `${getCard(cardId).name}を召喚`)
    assert(s.log.some((l) => l.includes("P1は") && l.includes("ドロー")), "召喚時効果は発揮した（前提）")
    assert((s.players.p2.burst === null) === fires, `${getCard(cardId).name}の召喚時の後：発動${fires ? "する" : "しない"}`)
}

console.log("すべてのチェックに合格しました 🎉（part2067）")
