// smoke パート371（プレイヤーに掛かる「このターンの間」の制約：timedEffect の内容 playerRule。移したカードデータを直接解決する）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, playerHas } from "./helpers"
import type { EffectAction, PlayerId } from "../../server/src/type"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import { checkEntryBaseline } from "./entryBaseline"

// 制約の type → p1 が使ったときに効くプレイヤー（旧 type と同じ）
const EXPECTED: Record<string, PlayerId | "both"> = {
    lifeGuard: "p1",
    armorDisabledForPid: "p2", // side 省略時は相手（BS11-049。自分に積む SD01-040 は side:"own"）
    noBurstActivation: "p2",
    handCostDeltaForPid: "p1",
    millCap: "p1",
    cantRefresh: "p2",
    cantUseHandCardsForPid: "p2",
    cantUseTegamotoCardsForPid: "p2",
    cantUseAccelForPid: "p2",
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
    noHandGain: "p2", // BSC33-X03（C-18。次の相手ターン）
    noEffectDraw: "p2",
    skipAttackStepNextTurn: "p2",
    noBurstSetForPid: "p2",
    noFuuinForPid: "p2",
    forbidSoulCoreKourin: "p2",
    redirectAttackLifeDamageToOpponent: "p1",
    nexusDeployByReserveOneCoreForPid: "p1",
    spiritEffectLifeLossBonusForPid: "p1",
    noFreeSummonForPid: "p2",
    noSummonByEffectForPid: "p2",
    deckMillBonus: "p1",
    deckMillToExclude: "p1",
    noSoulCoreToTrash: "p2",
    trashCardsImmuneForPid: "p1",
}

function collect(): { cardId: string; entryId: string; action: Extract<EffectAction, { type: "timedEffect" }> }[] {
    const out: { cardId: string; entryId: string; action: Extract<EffectAction, { type: "timedEffect" }> }[] = []
    const walk = (o: unknown, cardId: string, entryId: string): void => {
        if (Array.isArray(o)) return o.forEach((x) => walk(x, cardId, entryId))
        if (!o || typeof o !== "object") return
        const r = o as Record<string, unknown>
        if (r.type === "timedEffect" && (r.content as { type: string }[]).some((c) => c.type === "playerRule")) {
            out.push({ cardId, entryId, action: r as unknown as Extract<EffectAction, { type: "timedEffect" }> })
        }
        Object.values(r).forEach((v) => walk(v, cardId, entryId))
    }
    for (const c of ALL_CARDS) for (const e of c.effects) walk(e, c.cardId, e.id)
    return out
}

console.log("=== 1. 移したカードデータ15か所が、正しい制約を正しいプレイヤーに積む ===")
{
    const entries = collect()
    checkEntryBaseline("playerRule", entries.map((e) => e.entryId), "player-rule-baseline.json", "PLAYER_RULE_BASELINE_UPDATE", "part371.ts")
    for (const { cardId, action } of entries) {
        // 雷神砲カノン・アームズと海賊将エドワードは直前に破棄したカードの色を読むので、単独で解決しても何も置かない（part281・part426）
        // アブラカダブラは召喚時効果を発揮したスピリットの色（バーストの発動イベント）を読むので、単独では置かない（part622）
        // サンダーストームは相手の手札が6枚以上の間だけ、アザートゥースはブロック前のフラッシュの間だけ効くので、単独の解決では見えない（part658・part661）
        // 風魔神はコストで破壊した相手スピリットの色（pay の束縛）を読むので、単独では置かない（part1824）
        // ウルトラセブンは直前に破壊したスピリットのコストを読むので、単独では置かない（part1968）
        // グロウスブースターは自分の起幻スピリットがアタックしている間だけ効くので、単独の解決では見えない（part2441）
        if (cardId === "BS54-071" || cardId === "BS11-060" || cardId === "BS26-045" || cardId === "BS17-083" || cardId === "BS18-078" || cardId === "BS18-X06" || cardId === "BSC25-X05" || cardId === "CB01-042") continue
        const s = createGame("p371", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
        // 「このバトルの間」はバトル外では置かれない
        if (action.duration === "battle") {
            s.phase = "attack"
            s.turn = 3
            const attacker = createInstance("BS01-002", s.turn, 1)
            s.players.p1.field.spirits.push(attacker)
            assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "バトルを始める")
        }
        resolveAction(s, "p1", null, action)
        // 「次の相手のターン」の制約は相手のターンになってから効く
        if (action.duration === "nextOpponentTurn") s.turnPlayer = "p2"
        const rule = (action.content[0] as { rule: { type: string } }).rule
        const placed = (["p1", "p2"] as PlayerId[]).filter((pid) => playerHas(s, pid, rule.type))
        // 積まれる側はデータの side で決まる（own＝自分、opponent＝相手、both＝両方）。
        // side が無いときだけ、制約の種類ごとの既定の側（EXPECTED）で確かめる
        const want = action.side === "both" ? "both" : action.side === "own" ? "p1" : action.side === "opponent" ? "p2" : EXPECTED[rule.type]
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
