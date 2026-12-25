// N5（BS39-X04 己械王ブライオン）：手元の系統「異魔神」ブレイヴすべてのシンボルと、
// 【左合体時】/【右合体時】効果すべてをこのバトルの間得る
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, EffectDef } from "../../type"
import { createInstance, currentLevel, getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { resolveAction } from "../EffectModules"
import { requestActivationConfirm } from "../targeting"
import { recordTimed, refreshLevelAsOverrides } from "../state/continuous"
import { isOnceUsed, markOnceUsed, revertOnceUsed } from "../oncePerTurn"
import { markPays } from "./pay"
import { resolveFunsai } from "../keywords/funsai"
import { triggeredConditionMet } from "../triggeredCondition"
import { bindEntry } from "../entryBinding"
import { firesAt, headingRewritesOn, instEffectsSuppressed, instNonContinuousEffectsSuppressed, printedTrigger } from "../../../../shared/rules"
import { lentSideMatches } from "../../../../shared/rules/level"
import { braveHostKindMatches, spiritHasKeyword } from "../../../../shared/rules/keywordState"
import { triggerStopped } from "../../../../shared/rules/triggerSuppression"

const OPT_LEFT = "【左合体時】効果すべて"
const OPT_RIGHT = "【右合体時】効果すべて"

const gainTegamotoImajinSideHandler: ActionHandler<"gainTegamotoImajinSide"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (!self) return
    const player = state.players[owner]
    const imajinCardIds = player.tegamoto.filter((id) => {
        const data = getCard(id)
        return data.type === "brave" && data.family.includes("異魔神")
    })
    if (imajinCardIds.length === 0) {
        log(state, `${sourceName}：手元に系統「異魔神」を持つブレイヴカードがないため発揮しなかった。`)
        return
    }

    let side: "left" | "right"
    if (chosenOption === OPT_LEFT) {
        side = "left"
    } else if (chosenOption === OPT_RIGHT) {
        side = "right"
    } else if (chosenOption !== undefined) {
        throw new Error(`gainTegamotoImajinSide: 想定外の選択肢: ${chosenOption}`)
    } else if (state.interactiveTargets) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：手元の異魔神ブレイヴから得る合体時効果を選んでください`,
            candidates: [],
            options: [OPT_LEFT, OPT_RIGHT],
            optional: false,
            action,
            selfInstanceId: self.instanceId,
        })
        return
    } else {
        const hasLeft = imajinCardIds.some((id) => getCard(id).effects.some((e) => "whileCombined" in e && e.whileCombined === "left"))
        side = hasLeft ? "left" : "right"
    }

    // 手元の異魔神ブレイヴすべてのシンボルをバトル中追加する
    for (const cardId of imajinCardIds) {
        for (const sym of getCard(cardId).symbol) {
            recordTimed(state, {
                content: [{ type: "symbolAdd", color: sym, count: 1 }],
                target: { kind: "instance", instanceId: self.instanceId },
                until: "battle",
                ownerPid: owner,
            })
        }
    }

    // 選んだ側の合体時効果すべてをバトル中の仮想発生源として付与する
    const added: CardInstance[] = []
    for (const cardId of imajinCardIds) {
        const v = createInstance(cardId, state.turn, 0)
        v.instanceId = `virtual-imajin-${v.instanceId}`
        v.braveCombined = true
        v.lentImajinSide = side
        v.lentImajinHostId = self.instanceId
        player.battleVirtualInstances.push(v)
        added.push(v)
    }

    // キーワードは「バトルの間持つ」として記録する。【超装甲】だけは仮想発生源から継続効果で読まれる（色を持つため）
    const hadFunsai = spiritHasKeyword(state, owner, self, "funsai")
    for (const cardId of imajinCardIds) {
        for (const e of getCard(cardId).effects) {
            if (e.kind !== "keyword" || e.keyword === "superArmor" || e.whileCombined === undefined || !lentSideMatches(e.whileCombined, side)) continue
            recordTimed(state, { content: [{ type: "keyword", keyword: e.keyword }], target: { kind: "instance", instanceId: self.instanceId }, until: "battle", ownerPid: owner })
        }
    }

    refreshLevelAsOverrides(state)
    log(
        state,
        `${sourceName}：手元の異魔神ブレイヴ${imajinCardIds.length}枚のシンボルと${side === "left" ? "【左合体時】" : "【右合体時】"}効果すべてを得た。`,
    )

    // 得た『アタック時』誘発効果をその場で発揮する（Q6295）。
    // 「ターンに1回」は借り先ホスト（self）で共有する（Q6293）
    if (instEffectsSuppressed(self) || instNonContinuousEffectsSuppressed(self)) return
    if (state.battle?.attackEffectsSuppressed === true && self.instanceId === state.battle.attackerInstanceId) return

    // アタック時の【粉砕】は onAttack の誘発より先に済んでいるので、ここで初めて得たならその場で発揮する（Q6295）
    if (!hadFunsai) resolveFunsai(state, owner, self)
    if (state.winner) return

    const rewrites = headingRewritesOn(state, owner, self)
    const selfLevel = currentLevel(self).level
    const seenCardCount = new Map<string, number>()
    const entries: { effect: Extract<EffectDef, { kind: "triggered" }>; src: CardInstance; onceId: string }[] = []

    const onceRef = (onceId: string, onceScope: "name" | undefined) =>
        onceScope !== undefined ? { id: onceId, onceScope } : { id: onceId }

    for (const v of added) {
        const copyIdx = seenCardCount.get(v.cardId) ?? 0
        seenCardCount.set(v.cardId, copyIdx + 1)
        for (const raw of getCard(v.cardId).effects) {
            const bound = bindEntry(raw, v)
            if (bound.kind !== "triggered" || !lentSideMatches(bound.whileCombined, side)) continue
            if (!firesAt(bound, "onAttack", "attack", { ...rewrites, summonToAttack: false }) && !firesAt(bound, "onBattleStart", "attack", { ...rewrites, summonToAttack: false })) continue
            if (bound.hostKinds !== undefined && !braveHostKindMatches(state, owner, v, bound.hostKinds)) continue
            if (triggerStopped(state, owner, self, printedTrigger(bound, "attack", { ...rewrites, summonToAttack: false }))) continue
            const onceId = copyIdx === 0 ? bound.id : `${bound.id}#${copyIdx}`
            if (bound.oncePerTurn === true && isOnceUsed(state, owner, self, onceRef(onceId, bound.onceScope), "triggeredUsedTurn")) continue
            if (
                bound.condition !== undefined &&
                !triggeredConditionMet(state, owner, v, self, selfLevel, bound.condition, {
                    targetInstanceId: undefined,
                    byFushi: undefined,
                    byOpponent: undefined,
                    blockedByDirectedTarget: undefined,
                    paidOriginalCost: undefined,
                    keyword: bound.keyword,
                })
            ) continue
            entries.push({ effect: bound, src: v, onceId })
        }
    }

    const toFrame = (entry: { effect: Extract<EffectDef, { kind: "triggered" }>; src: CardInstance; onceId: string }) => {
        const { effect, src, onceId } = entry
        if (effect.oncePerTurn === true) {
            markOnceUsed(state, owner, self, onceRef(onceId, effect.onceScope), "triggeredUsedTurn")
        }
        const act = effect.oncePerTurn === true ? markPays(effect.action, { onceRevert: { instanceId: self.instanceId, effectId: onceId } }) : effect.action
        return {
            kind: "action" as const,
            selfInstanceId: self.instanceId,
            action: act,
            actorPid: owner,
            sourceCardId: src.cardId,
            sourceInstanceId: src.instanceId,
        }
    }

    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!
        const { effect, src, onceId } = entry
        if (effect.oncePerTurn === true) {
            if (isOnceUsed(state, owner, self, onceRef(onceId, effect.onceScope), "triggeredUsedTurn")) continue
            markOnceUsed(state, owner, self, onceRef(onceId, effect.onceScope), "triggeredUsedTurn")
            delete state.effectFizzled
        }
        if (effect.optional && state.interactiveTargets) {
            requestActivationConfirm(
                state,
                owner,
                `${getCard(src.cardId).name}の効果を発動しますか？`,
                effect.action,
                self,
                effect.oncePerTurn === true ? { instanceId: self.instanceId, effectId: onceId } : undefined,
                { sourceCardId: src.cardId, sourceInstanceId: src.instanceId },
            )
        } else {
            const act = effect.oncePerTurn === true ? markPays(effect.action, { onceRevert: { instanceId: self.instanceId, effectId: onceId } }) : effect.action
            resolveAction(state, owner, self, act, undefined, undefined, undefined, undefined, undefined, src.cardId, undefined, undefined, src.instanceId)
        }
        if (effect.oncePerTurn === true && state.effectFizzled) {
            revertOnceUsed(state, self, onceId, "triggeredUsedTurn")
            delete state.effectFizzled
        }
        if (state.pendingChoice) {
            const remaining = entries.slice(i + 1)
            if (remaining.length > 0) pushSameEffectContinuation(state, remaining.map(toFrame))
            return
        }
    }
}

const handlers: Pick<ActionRegistry, "gainTegamotoImajinSide"> = {
    gainTegamotoImajinSide: gainTegamotoImajinSideHandler,
}

export default handlers
