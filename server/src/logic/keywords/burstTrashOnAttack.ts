// トラッシュにあるカードを、相手の特定スピリットのアタック時にバースト条件を無視して発動する
// （Q7947〜Q7949）。
// 宣言はアタック時効果を解決する前（continueAttackDeclared）に防御側へ聞き、
// 宣言した時点でトラッシュから抜いて declaredBursts へ積む。
// 適用はアタック時効果をすべて解決した後の applyDeclaredBursts で宣言順に行う
import { noteCoverage } from "../../../../shared/coverage"
import { matchesTarget, onlyUsableDenial, trashCardEffectsDisabled } from "../../../../shared/rules"
import type { CardInstance, DeclaredBurst, EffectDef, GameState, PlayerId } from "../../type"
import { negateBurstActivation } from "../burstNegate"
import { getCard, opponentOf } from "../GameState"
import { burstActivationBlocked, confirmBurstActivation, declareBurst } from "./burst"

type TrashAttackBurstEffect = Extract<EffectDef, { kind: "burst" }>

function matchTrashAttackBurst(
    state: GameState,
    defPid: PlayerId,
    cardId: string,
    attackers: readonly CardInstance[],
): TrashAttackBurstEffect | null {
    if (trashCardEffectsDisabled(state, cardId, defPid)) return null
    const card = getCard(cardId)
    const effect = card.effects.find(
        (e): e is TrashAttackBurstEffect => e.kind === "burst" && e.allowFromTrashOnOpponentAttack !== undefined,
    )
    if (!effect?.allowFromTrashOnOpponentAttack) return null
    if (!attackers.some((a) => matchesTarget(state, defPid, a, effect.allowFromTrashOnOpponentAttack!.attackerFilter))) return null
    if (onlyUsableDenial(state, defPid, cardId) !== null) return null
    // Q7947：「相手のバーストは発動できない」効果中は発動できない（聞かない）
    if (burstActivationBlocked(state, defPid, cardId, "trash", effect.event, undefined, false)) return null
    return effect
}

// 防御側のトラッシュにある条件一致バーストを確認・宣言する。
// 選択待ちで中断したときは残りの候補（remaining）を返す。中断しなかったときは null
export function offerTrashBurstOnOpponentAttack(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    coAttackers: readonly CardInstance[] = [],
    remainingCardIds?: readonly string[],
): { remaining: string[] } | null {
    const defPid = opponentOf(attackerPid)
    const defPlayer = state.players[defPid]
    const attackers = [attacker, ...coAttackers]
    const queue =
        remainingCardIds !== undefined
            ? [...remainingCardIds]
            : defPlayer.trashCards.filter((id) => matchTrashAttackBurst(state, defPid, id, attackers) !== null)

    while (queue.length > 0) {
        const cardId = queue.shift()!
        if (!defPlayer.trashCards.includes(cardId)) continue
        const effect = matchTrashAttackBurst(state, defPid, cardId, attackers)
        if (!effect) continue
        const record: DeclaredBurst = {
            pid: defPid,
            cardId,
            event: effect.event,
            origin: "trash",
            ignoreCondition: true,
            lifeReduced: 0,
            ownTrashActivation: true,
        }
        noteCoverage(effect, "burst")
        if (state.interactiveTargets) {
            confirmBurstActivation(state, defPid, cardId, record, [], "（トラッシュのバースト）")
            return { remaining: queue }
        }
        if (negateBurstActivation(state, defPid, cardId, { kind: "card", origin: "trash", ignoreCondition: true })) {
            if (state.pendingChoice) return { remaining: queue }
            continue
        }
        declareBurst(state, record)
        if (state.pendingChoice) return { remaining: queue }
    }
    return null
}
