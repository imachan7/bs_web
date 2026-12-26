// 【神技】の支払い（創界神ネクサスのコアをボイドに置く）と、発揮し終えたことの通知、および他カードからの【神技】発揮（useGrandwalkerSkill）
import { canPayGrandwalkerSkill, grandwalkerSkillCost, grandwalkerSkillCostSetOnceMatches, printedSkillCount } from "../../../../shared/rules/grandwalker"
import { effectStoppedFor } from "../../../../shared/rules/effectStop"
import { currentLevel, effectActiveAtLevel, instColors } from "../../../../shared/rules/level"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardData, CardInstance, Color, CardType, EffectAction, GameState, GrandwalkerEffectDef, PlayerId } from "../../type"
import { executeActivatedEffect } from "../activateAbility"
import { canPayResolve } from "../actions/pay"
import { findInstanceAnywhere, getCard, log, opponentOf } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { claimOnce, isOncePerBattleUsed } from "../oncePerTurn"
import { requestChoice } from "../targeting"

type ActivatedSkill = Extract<CardData["effects"][number], { kind: "activated" }>

// 【神技】の action から grandwalkerCores の支払いだけを外し、後半（then）の成立判定に渡せる形にする
function skillBodyWithoutCoreCost(action: EffectAction): EffectAction {
    if (action.type === "pay" && paysGrandwalkerCores(action.cost)) return action.then
    if (action.type === "sequence") return { ...action, actions: action.actions.map(skillBodyWithoutCoreCost) }
    return action
}

// 創界神ネクサス gw のコアが coresDelta 個減った状態で、useGrandwalkerSkill（paidBy:"treatedAsPaid"）により発揮できる【神技】の一覧。
// タイミング（『自分のメインステップ』等）は問わない（Q7303）。Lv（コア移動後）・無効化・ターン1回等の回数制限・後半の成立は通常と同じ判定で見る（Q7301・Q7302・Q7304）
export function usableGrandwalkerSkills(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
    coresDelta: number,
    canResolve: (state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction, srcColors: Color[] | undefined, srcType: CardType | undefined) => boolean,
): ActivatedSkill[] {
    const afterGw: CardInstance = coresDelta === 0 ? gw : { ...gw, cores: Math.max(0, gw.cores - coresDelta) }
    const lv = currentLevel(afterGw).level
    const gwCard = getCard(gw.cardId)
    if (effectStoppedFor(state, pid, gwCard, afterGw) || afterGw.effectsDisabledContinuous) return []
    const gwColors = instColors(gw)
    const out: ActivatedSkill[] = []
    for (const e of gwCard.effects) {
        if (e.kind !== "activated" || (e as GrandwalkerEffectDef).ability !== "skill") continue
        if (!effectActiveAtLevel(e.levels, lv)) continue
        if (e.oncePerTurn) {
            const used =
                e.onceScope === "name"
                    ? state.players[pid].onceByNameUsed?.[gwCard.name + e.id.slice(e.id.lastIndexOf("-e"))]
                    : gw.activatedUsedTurn?.[e.id]
            if (used === state.turn) continue
        }
        if (e.maxPerTurn !== undefined) {
            const used =
                e.onceScope === "name"
                    ? state.players[pid].onceByNameUsedCount?.[gwCard.name + e.id.slice(e.id.lastIndexOf("-e"))]
                    : undefined
            if (used !== undefined && used.turn === state.turn && used.count >= e.maxPerTurn) continue
        }
        if (e.oncePerBattle && isOncePerBattleUsed(state, gw, e.id)) continue
        if (e.oncePerGameByKeyword !== undefined && state.players[pid].usedOncePerGameKeywords?.includes(e.oncePerGameByKeyword)) continue
        if (!canResolve(state, pid, afterGw, skillBodyWithoutCoreCost(e.action), gwColors, "nexus")) continue
        out.push(e)
    }
    return out
}

const grandwalkerCoresHandler: ActionHandler<"grandwalkerCores"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (self === null || !canPayGrandwalkerSkill(state, owner, self, action.count)) {
        log(state, `${sourceName}：ボイドに置くコアが足りなかった。`)
        state.effectFizzled = true
        return
    }
    const cost = grandwalkerSkillCost(state, owner, self, action.count)
    const onceSets = grandwalkerSkillCostSetOnceMatches(state, owner, self, action.count)
    self.cores -= cost
    for (const m of onceSets) {
        claimOnce(state, owner, m.src, { id: m.effectId }, "triggeredUsedTurn")
    }
    log(state, `${state.players[owner].name}は${getCard(self.cardId).name}の【神技】で、コア${cost}個をボイドに置いた。`)
}

function paysGrandwalkerCores(cost: EffectAction): boolean {
    return cost.type === "grandwalkerCores" || (cost.type === "sequence" && cost.actions.some(paysGrandwalkerCores))
}

// 【神技】のコア支払い前のLvを、後続の destroy アクションに引き継ぐ（Q24230：Lv2から支払ってLv1になっても自身の【神域】が乗る）
function stampActivationLevel(action: EffectAction, level: number): EffectAction {
    if (action.type === "destroy") return { ...action, activationLevel: level }
    if (action.type === "sequence") return { ...action, actions: action.actions.map((a) => stampActivationLevel(a, level)) }
    if (action.type === "chooseActionMode") return { ...action, modes: action.modes.map((m) => ({ ...m, actions: m.actions.map((a) => stampActivationLevel(a, level)) })) }
    return action
}

// 【神技】の効果と派生効果を解決し終えてから、発揮したことを知らせる。【神技】でない支払いは then をそのまま返す
export function withSkillActivated(cost: EffectAction, then: EffectAction, self: CardInstance | null): EffectAction {
    if (self === null || !paysGrandwalkerCores(cost)) return then
    const stamped = stampActivationLevel(then, currentLevel(self).level)
    return { type: "sequence", keepScope: true, actions: [stamped, { type: "settleDerived" }, { type: "grandwalkerSkillActivated", source: structuredClone(self) }] }
}

const grandwalkerSkillActivatedHandler: ActionHandler<"grandwalkerSkillActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    const inst = findInstanceAnywhere(state, action.source.instanceId) ?? action.source
    // 「相手の【神技】発揮後」のバーストも読むので両者へ渡す。どちらの【神技】かは subjectSide で絞る
    for (const pid of [owner, opponentOf(owner)]) {
        fireFieldEventTriggers(state, pid, "anyGrandwalkerSkill", { pid: owner, inst })
    }
}

const useGrandwalkerSkillHandler: ActionHandler<"useGrandwalkerSkill"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (action.paidBy !== "treatedAsPaid") {
        throw new Error(`useGrandwalkerSkill: 未対応の paidBy (${String(action.paidBy)})`)
    }
    const gw = action.targetGrandwalkerId !== undefined
        ? state.players[owner].field.grandwalkers.find((g) => g.instanceId === action.targetGrandwalkerId)
        : undefined
    if (gw === undefined) {
        log(state, `${sourceName}：対象の創界神ネクサスが場になかった。`)
        state.effectFizzled = true
        return
    }
    const skills = usableGrandwalkerSkills(state, owner, gw, 0, canPayResolve)
    if (skills.length === 0) {
        log(state, `${sourceName}：${getCard(gw.cardId).name}に発揮できる【神技】がなかった。`)
        state.effectFizzled = true
        return
    }
    const labelOf = (e: ActivatedSkill): string => {
        const printed = printedSkillCount(e.action)
        const lvText = e.levels === null ? "" : `Lv${e.levels.join("・")}`
        return `${lvText}【神技${printed !== null ? `：${printed}` : ""}】`
    }
    let chosen: ActivatedSkill | undefined
    if (skills.length === 1) {
        chosen = skills[0]
    } else if (chosenOption !== undefined) {
        chosen = skills.find((e) => labelOf(e) === chosenOption || e.id === chosenOption)
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(gw.cardId).name}のどの【神技】を発揮しますか？`,
            [],
            false,
            action,
            self,
            "option",
            skills.map(labelOf),
        )
        return
    } else {
        chosen = skills[0]
    }
    if (chosen === undefined) {
        state.effectFizzled = true
        return
    }
    log(state, `${state.players[owner].name}は${getCard(gw.cardId).name}の${labelOf(chosen)}をコアをボイドに置いたものとして発揮した。`)
    executeActivatedEffect(state, owner, gw, gw, chosen, { grandwalkerCoresTreatedAsPaid: true })
}

const handlers = {
    grandwalkerCores: grandwalkerCoresHandler,
    grandwalkerSkillActivated: grandwalkerSkillActivatedHandler,
    useGrandwalkerSkill: useGrandwalkerSkillHandler,
} satisfies Partial<ActionRegistry>

export default handlers
