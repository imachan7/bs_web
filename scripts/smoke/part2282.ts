// smoke パート2282（#2529：合体先候補があるブレイヴの入口判定が単体召喚の維持コアまで必須にしていた）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { handSummonCostPayable } from "../../shared/rules/activation"
import { summonFromHandFreeCandidateMatches } from "../../server/src/logic/summon"

const BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（赤・創界神ネクサス・神シンボル）
const ARAMANDY = "SD48-X02" // 大神剣アラマンディー（神装の神話ブレイヴ・コスト4・軽減 神×2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BRAHMA).name === "創造の創界神ブラフマー" && getCard(BRAHMA).type === "nexus", "BRAHMAは創造の創界神ブラフマー")
    assert(getCard(ARAMANDY).name === "大神剣アラマンディー" && getCard(ARAMANDY).type === "brave" && getCard(ARAMANDY).cost === 4, "ARAMANDYはコスト4のブレイヴ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, withHost: boolean, reserve: number): { s: GameState; hostId: string | null } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = reserve
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [ARAMANDY]
    let hostId: string | null = null
    if (withHost) {
        const host = createInstance(BRAHMA, s.turn, 2)
        s.players.p1.field.grandwalkers.push(host)
        hostId = host.instanceId
        refreshLevelAsOverrides(s)
    }
    return { s, hostId }
}

console.log("=== 1. 創界神のみ・リザーブ＝実効コストで使用可能になり合体召喚まで通る ===")
{
    const { s, hostId } = game("brave-combine-exact-reserve", true, 3)
    const opt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.kind === "summon", "召喚の項目がある")
    if (opt?.kind === "summon") {
        assert(opt.cost === 3 && opt.need === 3 && opt.minNeed === 3, `実効コスト3・必要数も3（cost=${opt.cost} need=${opt.need} minNeed=${opt.minNeed}）`)
        assert(opt.usable && !opt.usableField, "リザーブだけで使用可能")
    }
    assert(handSummonCostPayable(s, "p1", getCard(ARAMANDY), 0, 0), "効果召喚の候補判定でも維持コアなしで払える")
    assert(
        summonFromHandFreeCandidateMatches(s, "p1", null, { type: "summon", from: "hand", bravesOnly: true, payCost: true }, ARAMANDY),
        "コストを支払う効果召喚の候補になる",
    )
    assert(
        !summonFromHandFreeCandidateMatches(s, "p1", null, { type: "summon", from: "hand", bravesOnly: true, spiritStateOnly: true, payCost: true }, ARAMANDY),
        "スピリット状態限定では維持コア込みで候補にならない",
    )
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: hostId! })
    assert(err === null, `合体召喚が受理される (err=${err})`)
    assert(s.players.p1.reserve === 0, `リザーブ0で成立する（reserve=${s.players.p1.reserve}）`)
    assert(s.players.p1.hand.length === 0, "手札から出ている")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === ARAMANDY), "ブラフマーに合体している")
}

console.log("=== 2. 合体先が無い場合は従来どおり維持コア込みで判定される ===")
{
    const { s } = game("brave-no-host", false, 4)
    const opt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.kind === "summon", "召喚の項目がある")
    if (opt?.kind === "summon") {
        assert(opt.cost === 4 && opt.need === 5 && opt.minNeed === 5, `コスト4＋維持コア1＝5（cost=${opt.cost} need=${opt.need} minNeed=${opt.minNeed}）`)
        assert(!opt.usable && !opt.usableField, "リザーブ4では使用不可")
    }
    assert(!handSummonCostPayable(s, "p1", getCard(ARAMANDY), 0, 0), "効果召喚の候補判定でも払えない")
    s.players.p1.reserve = 5
    const opt2 = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt2?.kind === "summon" && opt2.usable, "リザーブ5なら単体召喚として使用可能")
}

console.log("すべてのチェックに合格しました 🎉（part2282）")
