// blockCost heavyExhaustOwnSpirit（BS42-034-2）のブロック宣言コストの支払い。
// 宣言の続き（spiritCore／destroyOwnSpirit の支払い）は GameEngine 側が持つため、払い終えたらそちらへ渡す
import { blockHeavyExhaustCandidates, blockHeavyExhaustTolls } from "../../../shared/block"
import { battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { heavyExhaustSpirit } from "./EffectModules"

// blockCost heavyExhaustOwnSpirit：ブロックするスピリット以外の自分のスピリットを、発生源ごとに1体ずつ選んで
// 重疲労させる（from 番目から。BS42-034-2）。破壊・コア除去の支払いで候補が消える前に払うため、
// spiritCore／destroy の支払いより先に置く。払い終えたら spiritCore → destroy の支払いへ
export function payBlockHeavyExhaustTolls(state: GameState, pid: PlayerId, blockerInstanceId: string, from: number, then: () => string | null): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid } = battleSides(state)
    const tolls = blockHeavyExhaustTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    for (let i = from; i < tolls.length; i++) {
        const rec = tolls[i]!
        const candidates = blockHeavyExhaustCandidates(state, pid, blockerInstanceId, rec)
        if (candidates.length === 0) break
        if (state.interactiveTargets && candidates.length > 1) {
            suspend(state, {
                pid,
                kind: "target",
                prompt: tolls.length > 1 ? `ブロックのコストとして重疲労させるスピリットを選んでください（${String(i + 1)}/${String(tolls.length)}体目）` : "ブロックのコストとして重疲労させるスピリットを選んでください",
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: blockerInstanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId, heavyTollIndex: i },
            })
            return null
        }
        heavyExhaustBlockToll(state, pid, candidates[0]!, rec)
    }
    return then()
}

// 重疲労はアタッカー側の効果として耐性・帰属を見る（候補判定 blockHeavyExhaustCandidates と同じ発生源）
export function heavyExhaustBlockToll(state: GameState, pid: PlayerId, sp: CardInstance, rec: GameState["timedEffects"][number]): void {
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}を重疲労させた。`)
    heavyExhaustSpirit(state, pid, sp, {
        kind: "effect",
        source: {
            actorPid: rec.ownerPid,
            sourceType: rec.sourceType,
            sourceColors: rec.sourceColors,
            sourceInstanceId: rec.sourceInstanceId,
            sourceCardId: rec.sourceCardId,
            extraSourceTypes: undefined,
            scope: "area",
            pierce: null,
        },
    })
}

