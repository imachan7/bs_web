// smoke パート2067（【バースト】「この効果発揮後、召喚する」は破壊時効果などより後／「『このスピリットの召喚時』発揮後」はブレイヴの召喚時では発動しない）
import { assert, createGame, createInstance, getCard, handleAction, placeBurst } from "./helpers"
import type { GameState } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const SMOKE = "BS11-009" // スモークロコ（『破壊時』1枚ドロー）
const BURST_LIFE = "BS44-012" // 【バースト：自分のライフ減少後】BP13000以下2体を破壊 → 召喚
const BURST_SUMMON = "BS45-042" // 【バースト：相手の『このスピリットの召喚/煌臨時』発揮後】
const ACCEL = "BS39-X05" // 美食の妖精神エクレア・シフォン（BP-13000・BP0を破壊 → 手元に置く）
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

console.log("=== 3. 【アクセル】の「この効果発揮後、手元に置く」は、破壊時効果などが済んでから（BS39-X05） ===")
{
    const s = game("p2067-3")
    s.players.p1.hand = [ACCEL]
    const atk = createInstance(VANILLA, 1, 1)
    s.players.p1.field.spirits = [atk]
    s.players.p2.field.spirits = [createInstance(SMOKE, 1, 1)]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックする")
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const from = s.log.length
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${ACCEL}-e1` }) === null, "【アクセル】を使う")
    const after = s.log.slice(from)
    const drew = after.findIndex((l) => l.includes("P2は") && l.includes("ドロー"))
    const placed = after.findIndex((l) => l.includes("手元に置"))
    assert(drew >= 0 && placed > drew, `スモークロコの破壊時ドロー → 手元に置く の順（ドロー ${drew} 行目・手元 ${placed} 行目）`)
}

console.log("=== 4. マジックの「この効果発揮後、トラッシュに置かずに召喚できる」は、破壊・デッキ戻しが済んでから（BS43-X05・BS45-051） ===")
for (const [cardId, done] of [["BS43-X05", "ドロー"], ["BS45-051", "デッキの一番下に戻った"]] as const) {
    const s = game(`p2067-4-${cardId}`)
    s.players.p1.hand = [cardId]
    s.players.p1.field.spirits = [createInstance(VANILLA, 1, 1)]
    s.players.p2.field.spirits = [createInstance(SMOKE, 1, 1)]
    const from = s.log.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, `${getCard(cardId).name}を使う`)
    const after = s.log.slice(from)
    const settled = after.findIndex((l) => l.includes("P2") && l.includes(done))
    const summoned = after.findIndex((l) => l.includes(getCard(cardId).name) && l.includes("召喚した"))
    assert(settled >= 0 && summoned > settled, `${getCard(cardId).name}：${done} → 召喚 の順（${settled} 行目・${summoned} 行目）`)
}

console.log("すべてのチェックに合格しました 🎉（part2067）")
