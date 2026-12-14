// 選択待ち（resolveChoice）の戦術評価（GameView のみ参照）
import type { CardInstance, EffectAction, GameAction, GameView, PendingChoice, PlayerId } from "../type"
import { getCard } from "../logic/GameState"
import {
    battlers,
    currentLevel,
    instHasTriggerEffect,
    instanceSymbolCount,
    instMinLevelCores,
} from "../../../shared/rules"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { anyNode, burstRank, fieldEffectTags } from "./moveTags"
import { isGuardFlash, isStopFlash } from "./keepGuard"
import { bpScore } from "./evaluate"
import { actionHasValidTargets, findOnBoard, isMutualHarmful } from "./smartFilter"

const opponentOf = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

const POSITIVE_TARGET_ACTIONS = new Set([
    "refresh",
    "refreshOwnNexus",
    "placeCores",
    "grantKeywordThisTurn",
    "negateOwnBlockConstraint",
    "combineOwnBrave",
    "summon",
    "nexusAsSpiritThisStep",
    "mutualKeepChoice",
])

const NEGATIVE_TARGET_ACTIONS = new Set([
    "destroy",
    "destroyBrave",
    "destroyOwnBrave",
    "return",
    "returnOwnNexusToDeckBottom",
    "exhaust",
    "heavyExhaust",
    "removeCores",
    "mutualDestroyChoice",
    "bpMinus",
    "moveCoresLeavingOne",
    "tenshoCoreDump",
])

const NEGATIVE_TIMED = new Set(["cantBlock", "cantAttack", "effectsDisabled", "mustAttack", "levelCostUp", "symbolLoss", "colorless"])

function isPositiveOwnTarget(choice: PendingChoice): boolean {
    if (choice.blockExhaustPick) return false
    const act = choice.action as Record<string, any> | undefined
    if (act) {
        if (POSITIVE_TARGET_ACTIONS.has(act.type)) return true
        if (NEGATIVE_TARGET_ACTIONS.has(act.type)) return false
        if (act.type === "moveSoulCore") return act.to === "instance"
        if (act.type === "timedEffect" && Array.isArray(act.content)) {
            const contents = act.content as { type: string; amount?: number }[]
            if (contents.some((c) => (c.type === "bp" && (c.amount ?? 0) < 0) || NEGATIVE_TIMED.has(c.type))) return false
            return true
        }
    }
    const p = choice.prompt
    if (p.includes("破壊") || p.includes("消滅") || p.includes("破棄") || p.includes("戻") || p.includes("疲労") || p.includes("取り除") || p.includes("ボイド") || p.includes("転召") || p.includes("BP-")) {
        return false
    }
    if (p.includes("回復") || p.includes("BP+") || p.includes("コアを置") || p.includes("合体") || p.includes("受けない") || p.includes("シンボル") || p.includes("ブロックされない") || p.includes("レベル")) {
        return true
    }
    return false
}

function isRefreshChoice(choice: PendingChoice): boolean {
    const actType = (choice.action as Record<string, any> | undefined)?.type
    return actType === "refresh" || actType === "refreshOwnNexus" || choice.prompt.includes("回復")
}

function isExhaustChoice(choice: PendingChoice): boolean {
    const actType = (choice.action as Record<string, any> | undefined)?.type
    return actType === "exhaust" || actType === "heavyExhaust" || choice.prompt.includes("疲労")
}

function isDestroyChoice(choice: PendingChoice): boolean {
    const actType = (choice.action as Record<string, any> | undefined)?.type
    return actType === "destroy" || actType === "mutualDestroyChoice" || choice.prompt.includes("破壊")
}

function isPlayCardChoice(choice: PendingChoice): boolean {
    const act = choice.action as Record<string, any> | undefined
    const actType = act?.type
    const actDest = act?.dest
    if (
        actType === "summon" ||
        actType === "deployNexus" ||
        actType === "activateBurstIgnoringCondition" ||
        actType === "magicFreeUseFromHandOrTegamoto" ||
        actType === "setBurstFromHand" ||
        (actType === "moveCards" && (actDest === "summon" || actDest === "placeNexus" || actDest === "cast" || actDest === "summonOrPlace" || actDest === "activateBurst"))
    ) {
        return true
    }
    const p = choice.prompt
    if (p.includes("破棄") || p.includes("捨て") || p.includes("戻")) return false
    return p.includes("召喚") || p.includes("配置") || p.includes("セット") || p.includes("使用")
}

function resolveChoiceCardId(view: GameView, me: PlayerId, choice: PendingChoice, cardIndex: number): { cardId: string | undefined; zoneCards: string[] } {
    const zone = choice.cardZone
    const owner = choice.cardOwner ?? me
    const zoneCards =
        zone === "hand"
            ? (view.players[owner].hand ?? [])
            : zone === "trash"
              ? view.players[owner].trashCards
              : zone === "tegamoto"
                ? view.players[owner].tegamoto
                : (view.revealedCards?.cardIds ?? [])
    const cardId = zone === "deck" ? choice.cardIds?.[(choice.cardIndices ?? []).indexOf(cardIndex)] : zoneCards[cardIndex]
    return { cardId, zoneCards }
}

function scoreTargetChoice(view: GameView, me: PlayerId, choice: PendingChoice, instanceId: string): number {
    if (choice.selectedIds?.includes(instanceId)) return 0
    const found = findOnBoard(view, instanceId)
    if (!found) return 30
    if (found.owner !== me && isTrashWaiting(found.inst)) return 5

    const bp = bpScore(view, found.owner, found.inst)
    const lv = currentLevel(found.inst).level
    const syms = instanceSymbolCount(found.inst)
    const combinedBonus = (found.inst.braveRefs?.length ?? 0) > 0 ? 4 : 0
    const fxBonus = fieldEffectTags(found.inst).size > 0 ? 3 : 0
    const strength = bp + lv

    if (found.owner === me) {
        if (isPositiveOwnTarget(choice)) {
            let score = 50 + strength + syms * 3 + combinedBonus + fxBonus
            if (isRefreshChoice(choice)) score += found.inst.isRested ? 20 : -20
            return score
        }
        const onDestroyBonus = isDestroyChoice(choice) && instHasTriggerEffect(found.inst, "onDestroy") ? 6 : 0
        const keepValue = strength + syms * 2 + combinedBonus + fxBonus - onDestroyBonus
        return 50 - keepValue
    }

    let score = 50 + strength + combinedBonus + (syms > 1 ? 5 : 0) + fxBonus
    if (isExhaustChoice(choice)) {
        const act = choice.action as Record<string, any> | undefined
        if (act?.type === "heavyExhaust" && !act.escalate) {
            score += found.inst.heavyRested ? -20 : !found.inst.isRested ? 12 : 4
        } else {
            score += !found.inst.isRested ? 12 : -20
        }
    }
    return score
}

function scoreCardChoice(view: GameView, me: PlayerId, choice: PendingChoice, cardIndex: number): number {
    if (choice.selectedCardIndices?.includes(cardIndex)) return 0
    const zone = choice.cardZone
    const { cardId, zoneCards } = resolveChoiceCardId(view, me, choice, cardIndex)
    const card = cardId ? getCard(cardId) : undefined
    const cost = card ? card.cost : 0
    const mine = view.players[me]

    if (zone === "hand" || zone === "tegamoto") {
        if (isPlayCardChoice(choice)) {
            const actType = (choice.action as Record<string, any> | undefined)?.type
            if (actType === "setBurstFromHand" && cardId) {
                return 50 + burstRank(cardId, mine.life) * 4 + cost
            }
            return 50 + cost * 2
        }
        let score = 50 - cost
        if (cardId) {
            if (isStopFlash(cardId) || isGuardFlash(cardId)) score -= 25
            if (card?.effects.some((e) => e.kind === "burst") && burstRank(cardId, mine.life) >= 3) score -= 10
            if (zoneCards.filter((id) => id === cardId).length >= 2) score += 8
            if (view.summonConditionUnmet?.includes(cardId)) score += 4
        }
        return score
    }

    let score = 50 + cost * 2
    if (cardId && mine.life <= 3 && (isStopFlash(cardId) || isGuardFlash(cardId))) {
        score += 10
    }
    return score
}

function confirmIsSelfHarmful(view: GameView, me: PlayerId, choice: PendingChoice): boolean {
    const mine = view.players[me]
    const act = choice.action
    if (!act) return false
    // 残り山札が引く枚数以下・2枚以下ならドロー／オープン確認を断ってデッキ切れを防ぐ
    let ownDraw = 0
    const handLen = mine.hand?.length ?? mine.handCount
    anyNode(act, (x) => {
        if (x.type === "draw" && x.side !== "opponent") {
            ownDraw += typeof x.fillTo === "number" ? Math.max(0, x.fillTo - handLen) : typeof x.count === "number" ? x.count : 1
        } else if (x.type === "revealOpen" && x.from !== "opponentDeck" && x.from !== "burst") {
            ownDraw += typeof x.count === "number" ? x.count : 1
        }
        return false
    })
    if (ownDraw > 0 && (mine.deckCount <= 2 || mine.deckCount <= ownDraw)) return true

    // ソウルコアを置くと自身が消滅する払い方は、得かどうかを読めないので使わない（ルール上は発揮できる。SOULCORE.md §1）
    const soul = view.players[me].soulCore
    const carrier = soul?.zone === "instance" ? battlers(view.players[me]).find((b) => b.instanceId === soul.instanceId) : undefined
    if (carrier && carrier.cores - 1 < instMinLevelCores(carrier) && anyNode(act, (x) => x.type === "pay" && x.cost.type === "moveSoulCore")) return true
    let mutualHarm = false
    anyNode(act, (x) => {
        if (x.type === "mutualDestroyChoice" || (x.type === "destroy" && x.side === "both")) {
            if (isMutualHarmful(view, me, x, { sourceType: "spirit", sourceColors: [], sourceInst: undefined })) {
                mutualHarm = true
            }
        }
        return false
    })
    return mutualHarm
}

function scoreOptionChoice(view: GameView, me: PlayerId, choice: PendingChoice, option: string): number {
    const options = choice.options ?? []
    const index = options.indexOf(option)
    const opp = opponentOf(me)
    const theirs = view.players[opp]

    if (choice.confirm) {
        return confirmIsSelfHarmful(view, me, choice) ? 10 : 80
    }

    // 自身の効果と付与の効果の選択（#1213）は、AI では自身の効果に倒す
    if (choice.magicEntryChoice) return index === 0 ? 100 : 0

    const act = choice.action as Record<string, any> | undefined
    if (act?.type === "uTrigger" || choice.prompt.includes("トリガーカウンター")) {
        return option === "使わない" ? 20 : 75 - Math.max(0, index)
    }

    if (act?.type === "chooseActionMode" && Array.isArray(act.modes)) {
        const modes = act.modes as { label: string; actions: EffectAction[] }[]
        const mode = modes.find((m) => m.label === option) ?? modes[index]
        if (mode) {
            if (!actionHasValidTargets(view, me, mode.actions)) return 15
            return 60 - Math.max(0, index)
        }
    }

    // chooseActionMode 以外のテキスト選択肢でも、相手ブレイヴ/ネクサス不在の破壊モードは下げる
    if (!choice.prompt.includes("配置") && !choice.prompt.includes("召喚")) {
        if (option.includes("ブレイヴ") && option.includes("破壊")) {
            const hasOppBrave = theirs.field.combinedBraves.length > 0 || battlers(theirs).some((b) => getCard(b.cardId).type === "brave")
            if (!hasOppBrave) return 15
        }
        if (option.includes("ネクサス") && option.includes("破壊") && theirs.field.nexuses.length === 0) {
            return 15
        }
    }

    return 50 - Math.max(0, index)
}

export function scoreSmartChoice(view: GameView, me: PlayerId, action: GameAction): number {
    if (action.type !== "resolveChoice") return 0
    const choice = view.pendingChoice
    if (!choice) return 0

    if (action.instanceId !== undefined) return scoreTargetChoice(view, me, choice, action.instanceId)
    if (action.option !== undefined) return scoreOptionChoice(view, me, choice, action.option)
    if (action.cardIndex !== undefined) return scoreCardChoice(view, me, choice, action.cardIndex)

    return choice.optional ? 20 : 10
}
