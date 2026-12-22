// トラッシュにあるカード自身の効果（kind:"trashReturnOnBattleWon"）。勝敗の誘発の入口が1回の勝利ごとに呼ぶ。
// 敗者の種別は battleWon の既定（スピリットだけ）と同じ判定を使う。戻る枚数は同名の枚数ぶん（Q26204・Q26206）
import { battlePartnerMatchesKinds, instHasColor, trashCardEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard } from "./GameState"
import { resolveAction } from "./EffectModules"

export function collectTrashReturnOnBattleWon(state: GameState, winnerPid: PlayerId, winner: CardInstance, loser: CardInstance, collect: CollectedTrigger[]): void {
    if (!battlePartnerMatchesKinds(loser, undefined)) return
    const player = state.players[winnerPid]
    player.trashCards.forEach((cardId, index) => {
        if (trashCardEffectsDisabled(state, cardId, winnerPid)) return
        const card = getCard(cardId)
        const hit = card.effects.find((e) => e.kind === "trashReturnOnBattleWon" && instHasColor(winner, e.winnerColor))
        if (!hit) return
        const action = { type: "trashReturnToHandInternal" as const, cardId }
        collect.push({
            key: `${winnerPid}:${cardId}`,
            firedKey: `trashReturn:${cardId}:${index}`,
            label: `${player.name}の${card.name}`,
            frame: { kind: "action", selfInstanceId: null, action, actorPid: winnerPid, waitingEvent: null, sourceType: card.type, sourceCardId: cardId, sourceColors: card.colors },
            run: () => {
                noteCoverage(hit, "trashReturnOnBattleWon")
                resolveAction(state, winnerPid, null, action, undefined, card.colors, card.type, undefined, undefined, cardId)
            },
        })
    })
}
