// smoke パート371（プレイヤーに掛かる「このターンの間」の制約：timedEffect の内容 playerRule。移したカードデータを直接解決する）
import { assert, createGame, getCard, resolveAction, playerHas } from "./helpers"
import type { EffectAction, PlayerId } from "../../server/src/type"
import { ALL_CARDS } from "../../server/src/logic/GameState"

// 制約の type → p1 が使ったときに効くプレイヤー（旧 type と同じ）
const EXPECTED: Record<string, PlayerId | "both"> = {
    lifeGuard: "p1",
    handCostDeltaForPid: "p1",
    millCap: "p1",
    cantRefresh: "p2",
    cantUseHandCardsForPid: "p2",
    nexusEffectsDisabledForPid: "p2",
    freeFushiSummonForPid: "p1",
    bounceToDeckTopForPid: "p1",
    ignoreUnblockableForPid: "p1",
    handReductionColorAsForPid: "p1",
    noBurstSpiritSummonForPid: "both",
    effectTaxForPid: "p2",
    cantUseMagicForPid: "p2",
    noBurstEffectForPid: "p2",
    noDeckMill: "p1",
    skipMainStep: "p2",
    skipSteps: "p2",
    handCostSetForPid: "both",
    handReductionVoidForPid: "p2",
    cantAttackByCostForPid: "p2",
    cantSummonByCostForPid: "p2",
    summonCostSetOnceForPid: "p1",
    summonPayByNexusExhaustForPid: "p1",
    attackBlockSelfCoreToVoidToll: "p2",
    treatSoulCorePaidToTrashForPid: "p1",
    attackStepEndPrevented: "p1",
    negateOwnBlockConstraintForPid: "p1",
    noDraw: "p2",
}

function collect(): { cardId: string; action: Extract<EffectAction, { type: "timedEffect" }> }[] {
    const out: { cardId: string; action: Extract<EffectAction, { type: "timedEffect" }> }[] = []
    const walk = (o: unknown, cardId: string): void => {
        if (Array.isArray(o)) return o.forEach((x) => walk(x, cardId))
        if (!o || typeof o !== "object") return
        const r = o as Record<string, unknown>
        if (r.type === "timedEffect" && (r.content as { type: string }[]).some((c) => c.type === "playerRule")) {
            out.push({ cardId, action: r as unknown as Extract<EffectAction, { type: "timedEffect" }> })
        }
        Object.values(r).forEach((v) => walk(v, cardId))
    }
    for (const c of ALL_CARDS) walk(c.effects, c.cardId)
    return out
}

console.log("=== 1. 移したカードデータ15か所が、正しい制約を正しいプレイヤーに積む ===")
{
    const entries = collect()
    // BS10-073 エンジェドールは期間つき効果の unblockable へ移した（part385）。レッドウォール・ヒノキ・ゴレム・コンドラッド・サテライド・バード・秘密の花園を足した
    assert(entries.length === 86, `playerRule は86か所（BSC28-032-e1 で+1）（BS37-068-e2・074-e3 で+2）（SD35-015-e1 で+1）（BS36-075-e1 で+1）（BS39-RVX02-e1 で+1）（BS38-RV038-e2 で+1）（BS36-073-e1 で+1）（BSC25-038-e2 で+1）（BS37-041-e1 で+1）（BSC21-010-e1 で+1）（BSC22-119-e1 で+1）（BSC23-051-e1 で+1）（BS34-070-e2 で+1）（BS34-029-e1 で+1）（BS34-060-e2 で+1）（BS33-079-e1・X06-e1 で+2）（BS33-075-e1 で+1）（BS33-004-e1 で+1）（BS32-078-e1 で+1）（BSC15-014-e1 で+1）（BS30-047-e2 で+1）（BS29-020-e1・045-e1 で+2）（BS28-065-e2・080-e2 で+2）（BS27-054・X02 で+3）（BS26 の 045 などで+2）（BS25-041-e1 で+1）（SD23-009-e1・014-e1 で+2）（SD19-014-e2・SD20-014-e2 で+2。SD24-013-e2・015-e1 で+2。配布系の GX14 で+1）（P13-03 で+1）（BS14-112 封渦斬は battleLock へ移して-1。BS05-076 で+1。BS23-078・065 で+2。BS18 の 054・059・060・078・X06 で+5。プロモの P029・P043・P045・P077・PX10 で+5。BS19-078 で+1。構築済みデッキの SD14-003・SD15-003 で+2。BS20-004 で+1。BS21-048・072・080 で+3。BS22-015・052・080 で+3。BS23-003・084 で+2。SD23-006 で+1）（実際: ${entries.length}）`)
    for (const { cardId, action } of entries) {
        // 雷神砲カノン・アームズと海賊将エドワードは直前に破棄したカードの色を読むので、単独で解決しても何も置かない（part281・part426）
        // アブラカダブラは召喚時効果を発揮したスピリットの色（バーストの発動イベント）を読むので、単独では置かない（part622）
        // サンダーストームは相手の手札が6枚以上の間だけ、アザートゥースはブロック前のフラッシュの間だけ効くので、単独の解決では見えない（part658・part661）
        if (cardId === "BS11-060" || cardId === "BS26-045" || cardId === "BS17-083" || cardId === "BS18-078" || cardId === "BS18-X06") continue
        const s = createGame("p371", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
        resolveAction(s, "p1", null, action)
        if (action.duration === "nextOpponentTurn") s.turnPlayer = "p2"
        const rule = (action.content[0] as { rule: { type: string } }).rule
        const placed = (["p1", "p2"] as PlayerId[]).filter((pid) => playerHas(s, pid, rule.type))
        // 【装甲】を働かなくするのは、アーマーパージ（SD01-040）が自分、ジャンビ・オレピス（BS11-049）が相手
        // バーストの発動禁止は、珊瑚の樹海（BS21-072）がお互い、ホワイトアウト（BS21-080）が相手
        // handCostSetForPid は BS18-060 がお互い、BS30-047 が自分だけ（「自分の手札にある白のマジック」）
        const want = rule.type === "armorDisabledForPid" ? (cardId === "SD01-040" ? "p1" : "p2") : rule.type === "noBurstActivation" ? (cardId === "BS21-072" ? "both" : "p2") : rule.type === "handCostSetForPid" && cardId === "BS30-047" ? "p1" : EXPECTED[rule.type]
        const ok = want === "both" ? placed.length === 2 : placed.length === 1 && placed[0] === want
        assert(ok, `${cardId} ${getCard(cardId).name}：${rule.type} が ${want} に積まれる`)
    }
}

console.log("=== 2. side:\"both\" は両方のプレイヤーに積む ===")
{
    const s = createGame("p371b", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "playerRule", rule: { type: "lifeGuard", max: 0 } }], duration: "turn", side: "both" })
    const pids = (["p1", "p2"] as PlayerId[]).filter((pid) => playerHas(s, pid, "lifeGuard"))
    assert(JSON.stringify(pids) === JSON.stringify(["p1", "p2"]), "p1 と p2 の両方に積まれる")
}

console.log("すべてのチェックに合格しました 🎉（part371）")
