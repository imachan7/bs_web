// FC1-6：『このスピリットの煌臨時』効果の発揮前割り込みオープン＋指定カード各1枚回収＋残り破棄（CB01-055。Q23717・Q23718）。
// - 複数の発生源（055 が2枚等）があれば、1枚ごとに使用するか確認して順番に解決する
// - 指定（revealHandGroups）を持たない『煌臨時』でも使用でき、そのときはオープンしたカードをすべて破棄する
// - 回収したカードは直後に解決する『煌臨時』効果で見せられる（Q23718）
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, CardPick, GameState, PlayerId, StackedOntoInfo } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { entryActive } from "../../../../shared/rules/effectStop"
import {
    bravesOf,
    currentLevel,
    instEffectsSuppressed,
    instNonContinuousEffectsSuppressed,
} from "../../../../shared/rules/level"
import {
    additionalCandidatesForGroups,
    canAssignCardsToGroups,
    cardMatchingGroupIndices,
    extractRevealHandGroups,
    findBeforeOnKourinOpenSources,
    maxMatchingCardsForGroups,
} from "../../../../shared/rules/revealGroups"
import { triggerStopped } from "../../../../shared/rules/triggerSuppression"
import { emitEvent, resolveAction } from "../EffectModules"
import { findInstanceAnywhere, getCard, log, resolveInOrder, suspend } from "../GameState"
import { notifyCardsPutToTrashByEffect } from "../zones/putToTrash"
import { handGainDenial } from "../handGate"
import { recordMoved } from "../record"
import { hasGrantedTrigger } from "../triggers"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { addToHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

// target が実際に発揮する『このスピリットの煌臨時』効果があるか確認し、
// あればその中に含まれる revealHandGroups.groups（無ければ空配列）を返す。
// 発揮する『煌臨時』が1つも無い（効果無効・Lv不足等）ときは null を返す。
function collectActiveOnKourinGroups(state: GameState, owner: PlayerId, target: CardInstance): CardPick[] | null {
    if (instEffectsSuppressed(target) || instNonContinuousEffectsSuppressed(target)) return null
    if (triggerStopped(state, owner, target, "onKourin")) return null
    const player = state.players[owner]
    const units = [target, ...bravesOf(player, target)]
    let hasActive = hasGrantedTrigger(state, owner, target, "onKourin")
    const groups: CardPick[] = []
    for (const u of units) {
        const level = currentLevel(u).level
        for (const e of getCard(u.cardId).effects) {
            if (e.kind !== "triggered" || e.trigger !== "onKourin") continue
            if (!entryActive(state, owner, u, e, level, target)) continue
            hasActive = true
            groups.push(...extractRevealHandGroups(e.action))
        }
    }
    return hasActive ? groups : null
}

// resolveKourinTriggers の入口から呼ばれる。割り込み候補があれば解決列を積んで true を返す
export function runBeforeOnKourinOpen(
    state: GameState,
    owner: PlayerId,
    target: CardInstance,
    stackedOnto?: StackedOntoInfo,
): boolean {
    const groups = collectActiveOnKourinGroups(state, owner, target)
    if (groups === null) return false
    const sources = findBeforeOnKourinOpenSources(state, owner, target)
    if (sources.length === 0) return false

    type Step = {
        action:
            | {
                  type: "beforeOnKourinOpenInternal"
                  sourceInstanceId: string
                  effectId: string
                  openCount: number
                  groups: CardPick[]
                  stage: "ask"
              }
            | { type: "resolveKourinTriggers"; instanceId: string; stackedOnto?: StackedOntoInfo; beforeOpened: true }
        selfInstanceId: string
        sourceCardId?: string
    }

    const steps: Step[] = [
        ...sources.map((s) => ({
            action: {
                type: "beforeOnKourinOpenInternal" as const,
                sourceInstanceId: s.source.instanceId,
                effectId: s.effect.id,
                openCount: s.effect.openCount,
                groups,
                stage: "ask" as const,
            },
            selfInstanceId: s.source.instanceId,
            sourceCardId: s.source.cardId,
        })),
        {
            action: {
                type: "resolveKourinTriggers" as const,
                instanceId: target.instanceId,
                ...(stackedOnto ? { stackedOnto } : {}),
                beforeOpened: true as const,
            },
            selfInstanceId: target.instanceId,
        },
    ]

    resolveInOrder(state, steps, {
        resolve: (step) => {
            const self = findInstanceAnywhere(state, step.selfInstanceId) ?? null
            resolveAction(state, owner, self, step.action, undefined, undefined, undefined, undefined, undefined, step.sourceCardId)
        },
        frame: (step) => ({
            kind: "action",
            actorPid: owner,
            selfInstanceId: step.selfInstanceId,
            action: step.action,
            ...(step.sourceCardId !== undefined ? { sourceCardId: step.sourceCardId } : {}),
        }),
    })
    return true
}

const beforeOnKourinOpenInternalHandler: ActionHandler<"beforeOnKourinOpenInternal"> = (ctx, action) => {
    const { state, owner, chosenOption, chosenCardIndex } = ctx
    const player = state.players[owner]
    const source = findInstanceAnywhere(state, action.sourceInstanceId) ?? null
    const sourceCard = source ? getCard(source.cardId) : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId) : undefined
    const sourceName = sourceCard?.name ?? ctx.sourceName
    const srcColors = sourceCard?.colors ?? ctx.srcColors

    const commit = (chosen: number[]): void => {
        const zone = state.revealedCards
        if (!zone) return
        const revealed = [...zone.cardIds]
        delete state.revealedCards
        const chosenSet = new Set(chosen)
        const added: string[] = []
        const trashed: string[] = []
        for (let i = 0; i < revealed.length; i++) {
            const cardId = revealed[i]!
            if (chosenSet.has(i)) {
                if (handGainDenial(state, { pid: owner, from: "revealed", cause: "effect", srcColors })) {
                    putToTrash(state, owner, cardId)
                    trashed.push(cardId)
                    log(state, `${sourceName}：効果によって手札が増やせないため、${getCard(cardId).name}は手札に加えられず破棄された。`)
                } else {
                    added.push(cardId)
                }
            } else {
                putToTrash(state, owner, cardId)
                trashed.push(cardId)
            }
        }
        if (added.length > 0) {
            addToHand(state, owner, added, { gate: "checked" })
            log(state, `${player.name}は${sourceName}の効果で、${added.map((id) => getCard(id).name).join("、")}を手札に加えた。`)
        }
        if (trashed.length > 0) {
            log(state, `${player.name}は${sourceName}の効果で、残りの${trashed.map((id) => getCard(id).name).join("、")}を破棄した。`)
            notifyCardsPutToTrashByEffect(state, owner, trashed.map((cardId) => ({ cardId, from: "revealed" as const })))
        }
    }

    const pickStep = (chosen: number[]): void => {
        const zone = state.revealedCards
        if (!zone) return
        const cardGroups = cardMatchingGroupIndices(state, owner, zone.cardIds, action.groups, undefined, sourceCard?.cardId)
        const addable = additionalCandidatesForGroups(cardGroups, chosen)
        if (addable.length === 0) {
            commit(chosen)
            return
        }
        // 残りの候補すべてを衝突なく同時に手札へ加えられるなら選択の余地がないため一意確定する
        if (canAssignCardsToGroups(cardGroups, [...chosen, ...addable])) {
            commit([...chosen, ...addable])
            return
        }
        if (!state.interactiveTargets) {
            commit(maxMatchingCardsForGroups(cardGroups))
            return
        }
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: `${sourceName}：手札に加えるカードを選んでください（各指定につき1枚ずつ）`,
            candidates: [],
            cardZone: "reveal",
            cardOwner: owner,
            cardIndices: addable,
            optional: false,
            action: { ...action, stage: "pick", chosenIndices: chosen },
            selfInstanceId: action.sourceInstanceId,
            ...(sourceCard ? { sourceCardId: sourceCard.cardId } : {}),
        })
    }

    if (action.stage === "pick") {
        const chosen = [...(action.chosenIndices ?? [])]
        if (chosenCardIndex !== undefined && !chosen.includes(chosenCardIndex)) chosen.push(chosenCardIndex)
        pickStep(chosen)
        return
    }

    // stage === "ask" | "open"
    if (!source) return
    if (player.deck.length === 0) {
        log(state, `${sourceName}：デッキがないためオープンできなかった。`)
        return
    }
    if (action.stage === "ask" && state.interactiveTargets && chosenOption === undefined) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：『煌臨時』効果の発揮前にデッキを上から${action.openCount}枚オープンしますか？`,
            candidates: [],
            options: ["使用する"],
            skipLabel: "使用しない",
            confirm: true,
            optional: true,
            action: { ...action, stage: "open" },
            selfInstanceId: action.sourceInstanceId,
            ...(sourceCard ? { sourceCardId: sourceCard.cardId } : {}),
        })
        return
    }
    if (chosenOption !== undefined && chosenOption !== "使用する") return

    const effect = sourceCard?.effects.find((e) => e.id === action.effectId)
    if (effect) noteCoverage(effect, "beforeOnKourinOpen")

    const openCount = Math.min(action.openCount, player.deck.length)
    const revealed = player.deck.splice(0, openCount)
    onDeckRemoveTop(player, revealed.length)
    recordMoved(state, [...revealed])
    log(state, `${player.name}は${sourceName}の効果でデッキ上${revealed.length}枚（${revealed.map((id) => getCard(id).name).join("、")}）をオープンした。`)
    state.revealedCards = { pid: owner, cardIds: revealed }
    emitEvent(state, { type: "reveal", pid: owner, cardIds: [...revealed] })
    pickStep([])
}

const handlers = {
    beforeOnKourinOpenInternal: beforeOnKourinOpenInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
