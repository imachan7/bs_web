// smoke パート1658（魔影街 BS04-078 のコアボイドはコアへの効果で装甲では防げない。Q2916・issue #1656）
import { act, assert, createGame, createInstance, currentLevel, declareBlock, getCard, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MAGE = "BS04-078" // 魔影街（紫ネクサス。Lv1で破壊された相手スピリットのコア1個をボイドへ）
const SHOAL = "BS03-105" // 暗礁海域（紫ネクサス。Lv2 自分のコスト2のスピリットすべてにを与える）
const ATTACKER = "BS01-003" // テラノセイバー（赤・コスト2）
const VICTIM = "BS02-045" // 装甲機竜ファーブニル（白。Lv1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAGE).name === "魔影街" && getCard(MAGE).type === "nexus" && getCard(MAGE).colors[0] === "purple", "BS04-078は魔影街（紫ネクサス）")
    assert(getCard(SHOAL).name === "暗礁海域" && getCard(SHOAL).type === "nexus", "BS03-105は暗礁海域（ネクサス）")
    assert(getCard(ATTACKER).name === "テラノセイバー" && getCard(ATTACKER).cost === 2 && getCard(ATTACKER).colors[0] === "red", "BS01-003はテラノセイバー（赤・コスト2）")
    assert(getCard(VICTIM).name === "装甲機竜ファーブニル" && getCard(VICTIM).colors[0] === "white", "BS02-045は装甲機竜ファーブニル（白）")
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number, kind: "spirits" | "nexuses" = "spirits") {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[kind].push(inst)
    return inst
}

// 赤のアタッカー（暗礁海域で付与）が持ちにブロックされる。
// 自体は赤なので装甲：紫では防げず破壊される。魔影街（紫）のコアボイドも
// 破壊されたスピリットのコアの行き先を変える効果＝コアへの効果なので装甲では防げない（Q2916）
function run(withMage: boolean): GameState {
    const s = createGame(`t1658-${withMage ? "mage" : "base"}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    const shoal = put(s, "p1", SHOAL, 3, "nexuses")
    assert(currentLevel(shoal).level === 2, "暗礁海域は3コアでLv2")
    if (withMage) {
        const mage = put(s, "p1", MAGE, 0, "nexuses")
        assert(currentLevel(mage).level === 1, "魔影街は0コアでLv1")
    }
    const atk = put(s, "p1", ATTACKER, 1) // Lv1 BP4000
    const blk = put(s, "p2", VICTIM, 1) // Lv1 BP5000。BP比較では勝つ
    assert(currentLevel(blk).level === 1, "ファーブニルは1コアでLv1")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(declareBlock(s, "p2", blk.instanceId) === null, "ブロック宣言")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス（バトル解決）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "でブロッカーが破壊される")
    return s
}

console.log("=== 魔影街なし: 破壊されたファーブニルのコア1個はリザーブへ戻る ===")
{
    const s = run(false)
    assert(s.players.p2.reserve === 5, `コア1個がリザーブへ戻って5個（実際: ${String(s.players.p2.reserve)}）`)
}

console.log("=== 魔影街あり: でもコア1個はボイドへ行く（Q2916） ===")
{
    const s = run(true)
    assert(s.players.p2.reserve === 4, `コア1個はボイドへ行き、リザーブは4個のまま（実際: ${String(s.players.p2.reserve)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1658）")
