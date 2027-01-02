// 選択待ち（resolveChoice）の戦術評価（GameView のみ参照）
import type { EffectAction, GameAction, GameView, PendingChoice, PlayerId } from "../type"
import { getCard } from "../logic/GameState"
import { canBlock } from "../../../shared/block"
import {
    battleSides,
    battlers,
    currentLevel,
    effectiveBp,
    instColors,
    instHasTriggerEffect,
    instanceSymbolCount,
    instMinLevelCores,
    nonGrandwalkerCombinedBraves,
    spiritHasKeywordOrLabel,
} from "../../../shared/rules"
import { boardResistanceAgainst } from "../../../shared/rules/resistance"
import { canBeTargeted, isTrashWaiting } from "../../../shared/rules/waiting"
import { handUseDenialKey } from "../../../shared/rules/handUsage"
import { anyNode, burstRank, fieldEffectTags } from "./moveTags"
import { isGuardFlash, isStopFlash } from "./keepGuard"
import { bpScore } from "./evaluate"
import { canWinCombatAgainstBlockers, combatBp } from "./damageCalc"
import {
    actionHasValidTargets,
    findOnBoard,
    isActionWastedInContext,
    isMutualHarmful,
    scoreActionModeForBoard,
} from "./smartFilter"

const opponentOf = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

const POSITIVE_TARGET_ACTIONS = new Set([
    "refresh",
    "refreshOwnNexus",
    "refreshGrandwalkers",
    "placeCores",
    "grantKeywordThisTurn",
    "negateOwnBlockConstraint",
    "negateOpponentEffectsOnOwnOne",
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
    "moveCoresFromSpirit",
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
        actType === "magicFreeUseFromTrash" ||
        actType === "useMagicFromHand" ||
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

    const opp = opponentOf(me)
    const bp = bpScore(view, found.owner, found.inst)
    const lv = currentLevel(found.inst).level
    const syms = instanceSymbolCount(found.inst)
    const combinedBonus = (found.inst.braveRefs?.length ?? 0) > 0 ? 4 : 0
    const fxBonus = fieldEffectTags(found.inst).size > 0 ? 3 : 0
    const strength = bp + lv

    if (found.owner === me) {
        if (isPositiveOwnTarget(choice)) {
            if (isRefreshChoice(choice)) {
                // 既に回復状態の大型アルティメット等を疲労中の味方より上に選ばない
                if (!found.inst.isRested) return 5
                let score = 65 + strength + syms * 4 + combinedBonus + fxBonus
                if (view.turnPlayer === me) {
                    if (syms > 0 && canWinCombatAgainstBlockers(view, me, found.inst)) score += 16
                } else if (view.battle && view.battle.blockerInstanceId === null && battleSides(view).defenderPid === me) {
                    const { attackerPid } = battleSides(view)
                    const atk = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
                    if (atk && canBlock(view, me, found.inst, attackerPid, atk) === null) {
                        score += combatBp(view, me, found.inst, "blocker") > effectiveBp(view, attackerPid, atk) ? 24 : 10
                    }
                }
                return score
            }
            return 50 + strength + syms * 3 + combinedBonus + fxBonus
        }
        const onDestroyBonus = isDestroyChoice(choice) && instHasTriggerEffect(found.inst, "onDestroy") ? 6 : 0
        const keepValue = strength + syms * 2 + combinedBonus + fxBonus - onDestroyBonus
        return 50 - keepValue
    }

    if (isExhaustChoice(choice)) {
        const act = choice.action as Record<string, any> | undefined
        if (act?.type === "heavyExhaust" && !act.escalate) {
            if (found.inst.heavyRested) return 5
            if (found.inst.isRested) return 30 + Math.min(18, strength * 0.4)
        } else if (act?.type !== "heavyExhaust" && found.inst.isRested) {
            // 既に疲労済みの高BPアルティメットを未疲労スピリットより優先して選ぶ誤爆を防ぐ
            return 5
        } else if (act?.type === "heavyExhaust" && found.inst.heavyRested) {
            return 5
        }

        let score = 65 + strength + combinedBonus + fxBonus
        if (view.turnPlayer === me) {
            const myActive = battlers(view.players[me]).filter(
                (a) => !a.isRested || (view.battle?.blockerInstanceId === null && a.instanceId === view.battle.attackerInstanceId),
            )
            const canBlk = myActive.some((a) => canBlock(view, opp, found.inst, me, a) === null)
            if (canBlk) {
                score += 20
                const beatsUs = myActive.some(
                    (a) =>
                        canBlock(view, opp, found.inst, me, a) === null &&
                        combatBp(view, opp, found.inst, "blocker") >= combatBp(view, me, a, "attacker"),
                )
                if (beatsUs) score += 12
            } else {
                score -= 25
            }
        } else {
            score += syms * 8
            if (
                spiritHasKeywordOrLabel(view, opp, found.inst, "kyoshu") ||
                spiritHasKeywordOrLabel(view, opp, found.inst, "funsai") ||
                spiritHasKeywordOrLabel(view, opp, found.inst, "daifunsai")
            ) {
                score += 10
            }
        }
        return score
    }

    // 【武士道】（chooser:"self"）：自分のスピリットのBPより低い相手を優先して指定する（勝てる中で最強を優先）
    if (choice.action?.type === "ikkidachi" && choice.action.chooser === "self") {
        const self = choice.selfInstanceId ? view.players[me].field.spirits.find((s) => s.instanceId === choice.selfInstanceId) : undefined
        const myBp = self ? effectiveBp(view, me, self) : 0
        const oppBp = effectiveBp(view, opp, found.inst)
        return oppBp < myBp ? 100 + strength + combinedBonus + fxBonus : 10 - bp
    }

    return 50 + strength + combinedBonus + (syms > 1 ? 5 : 0) + fxBonus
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
            if (view.handUseDenials?.[handUseDenialKey(zone, cardIndex, { kind: "summon", mode: { kind: "normal" } })]) {
                score += 4
            }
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
    const opp = opponentOf(me)
    const act = choice.action
    if (!act) return false

    // 【武士道】（CB16）：自分のスピリットのBPの方が高い（かつ効果で指定できる）相手のスピリットがいるときだけ使う
    if (act.type === "ikkidachi" && act.chooser === "self") {
        const self = choice.selfInstanceId ? mine.field.spirits.find((s) => s.instanceId === choice.selfInstanceId) : undefined
        if (!self) return true
        const selfBp = effectiveBp(view, me, self)
        const colors = instColors(self)
        const hasWinningTarget = view.players[opp].field.spirits.some(
            (s) =>
                canBeTargeted(view, s) &&
                boardResistanceAgainst(view, opp, s, {
                    op: "other",
                    scope: "targeted",
                    actorPid: me,
                    sourceType: "spirit",
                    sourceColors: colors,
                    sourceInstanceId: self.instanceId,
                }) === null &&
                effectiveBp(view, opp, s) < selfBp,
        )
        return !hasWinningTarget
    }

    let ownDraw = 0
    let discardsAllOwnHand = false
    const handLen = mine.hand?.length ?? mine.handCount
    const oppHand = view.players[opp].handCount ?? view.players[opp].hand?.length ?? 0
    anyNode(act, (x) => {
        if (x.type === "pay" && x.cost?.type === "discard" && x.cost.from === "hand" && x.cost.side === "own" && x.cost.count === "all") {
            discardsAllOwnHand = true
        }
        if (x.type === "draw" && x.side !== "opponent") {
            if (typeof x.fillTo === "number") ownDraw += Math.max(0, x.fillTo - handLen)
            else if (x.countCounter === "opponentHand") ownDraw += oppHand
            else ownDraw += typeof x.count === "number" ? x.count : 1
        } else if (x.type === "revealOpen" && x.from !== "opponentDeck" && x.from !== "burst") {
            ownDraw += typeof x.count === "number" ? x.count : 1
        }
        return false
    })
    if (ownDraw > 0 && (mine.deckCount <= 2 || mine.deckCount <= ownDraw)) return true
    if (discardsAllOwnHand && (handLen <= 0 || (ownDraw > 0 && handLen >= ownDraw))) return true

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

    if (choice.burstThenPay !== undefined && choice.action) {
        if (isActionWastedInContext(view, me, [choice.action], undefined, true)) return 10
    }

    if (choice.confirm) {
        return confirmIsSelfHarmful(view, me, choice) ? 10 : 80
    }

    // 自身の効果と付与の効果の選択（#1213）は、AI では自身の効果に倒す
    if (choice.magicEntryChoice) return index === 0 ? 100 : 0

    if (choice.zeroCounter) return 75 - Math.max(0, index)

    const act = choice.action as Record<string, any> | undefined
    // C-19（BSC33-X04）：支払い個数の宣言。追加で取り除ける有用分から創界神コアの価値を引く（先頭の0個に倒れない）
    if (act?.type === "removeCores" && act.repeatByGrandwalkerPay !== undefined && /^\d+個$/.test(option)) {
        const paid = Number(option.slice(0, -1))
        const base = typeof act.count === "number" ? act.count : 0
        const oppCores = battlers(theirs).reduce((n, s) => n + s.cores, 0)
        const usefulExtra = Math.min(paid * base, Math.max(0, oppCores - base))
        return 50 + usefulExtra * 6 - paid * 4
    }
    if (act?.type === "uTrigger" || choice.prompt.includes("トリガーカウンター")) {
        return option === "使わない" ? 20 : 75 - Math.max(0, index)
    }

    if (act?.type === "chooseActionMode" && Array.isArray(act.modes)) {
        const modes = act.modes as { label: string; actions: EffectAction[] }[]
        const mode = modes.find((m) => m.label === option) ?? modes[index]
        if (mode) {
            if (!actionHasValidTargets(view, me, mode.actions)) return 12
            return scoreActionModeForBoard(view, me, mode.actions, undefined, true) - Math.max(0, index) * 0.1
        }
    }

    // chooseActionMode 以外のテキスト選択肢でも、相手ブレイヴ/ネクサス不在の破壊モードは下げる
    if (!choice.prompt.includes("配置") && !choice.prompt.includes("召喚")) {
        if (option.includes("ブレイヴ") && option.includes("破壊")) {
            const hasOppBrave = nonGrandwalkerCombinedBraves(theirs).length > 0 || battlers(theirs).some((b) => getCard(b.cardId).type === "brave")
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
    if (action.cardIndex !== undefined) return scoreCardChoice(view, me, choice, cardIndexOf(action))

    return choice.optional ? 20 : 10
}

function cardIndexOf(action: GameAction): number {
    return action.type === "resolveChoice" && action.cardIndex !== undefined ? action.cardIndex : 0
}
