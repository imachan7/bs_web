// 【神技】の支払い（創界神ネクサスのコアをボイドに置く）と、発揮し終えたことの通知、および他カードからの【神技】発揮（useGrandwalkerSkill）
import { COLOR_LABELS } from "../../../../data/constants"
import { activatedConditionsDenial } from "../../../../shared/rules/activatedCondition"
import { normalCoresOn } from "../../../../shared/rules/coreGate"
import { activeGrandwalkerSkillCoreRedirects, canPayGrandwalkerSkill, grandwalkerAbilities, grandwalkerDomainBlockedFor, grandwalkerSkillBlockedFor, grandwalkerSkillCost, grandwalkerSkillCostSetOnceMatches, grandwalkerSkillExtraCoreCount, grandwalkerTakeableCores, printedSkillCount } from "../../../../shared/rules/grandwalker"
import { effectStoppedFor } from "../../../../shared/rules/effectStop"
import { currentLevel, effectActiveAtLevel, instColors } from "../../../../shared/rules/level"
import { sagaOnceHost } from "../../../../shared/rules/sagaBrave"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardData, CardInstance, Color, CardType, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import { executeActivatedEffect } from "../activateAbility"
import { canPayResolve } from "../actions/pay"
import { matchesPick } from "../actions/revealAction"
import { resolveAction } from "../EffectModules"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames } from "../GameState"
import { fireFieldEventTriggers, notifyHandDiscardedByEffect } from "../fieldEventTriggers"
import { tryFreeSummonOnHandDiscard } from "../handFreeSummon"
import { claimOnce, isOncePerBattleUsed, isOnceUsed, markOnceUsed } from "../oncePerTurn"
import { takeCoresFromGrandwalker } from "./cores"
import { containsTenshinAction } from "./tenshin"
import { refreshLevelAsOverrides } from "../state/continuous"
import { requestActivationConfirm, requestCardChoice, requestChoice } from "../targeting"
import { takeFromHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

type ActivatedSkill = Extract<CardData["effects"][number], { kind: "activated" }>
type StepSkill = Extract<CardData["effects"][number], { kind: "step" }>
type UsableSkill = ActivatedSkill | StepSkill
type FieldEventDomain = Extract<CardData["effects"][number], { kind: "fieldEvent" }>

// 【神域】の action から自身（創界神ネクサス）のコアをボイドに置く支払いだけを外し、本体（then）を取り出す（FP18-1）
function domainBodyWithoutCoreCost(action: EffectAction): EffectAction | null {
    if (
        action.type === "pay" &&
        action.cost.type === "takeGrandwalkerCores" &&
        action.cost.pick.self === true &&
        action.cost.to === "void"
    ) {
        return action.then
    }
    return null
}

// 創界神ネクサス gw のコアが coresDelta 個減った状態で、useGrandwalkerDomain（paidBy:"treatedAsPaid"）により発揮できる【神域】の一覧（合体中の神話ブレイヴ含む）。
// 元の【神域】のターン1回記録（triggeredUsedTurn）と Lv・無効化・後半の成立を通常と同じ判定で見る（FP18-1・Q19012）
function usableGrandwalkerDomainEntries(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
    coresDelta: number,
    domainAction: Extract<EffectAction, { type: "useGrandwalkerDomain" }>,
    eventTargetId: string | undefined,
    canResolve: (
        state: GameState,
        owner: PlayerId,
        self: CardInstance | null,
        action: EffectAction,
        srcColors: Color[] | undefined,
        srcType: CardType | undefined,
        eventTargetId?: string,
    ) => boolean,
): { source: CardInstance; effect: FieldEventDomain }[] {
    const afterGw: CardInstance = coresDelta === 0 ? gw : { ...gw, cores: Math.max(0, gw.cores - coresDelta) }
    const lv = currentLevel(afterGw).level
    const gwCard = getCard(gw.cardId)
    if (effectStoppedFor(state, pid, gwCard, afterGw) || afterGw.effectsDisabledContinuous) return []
    if (grandwalkerDomainBlockedFor(state, pid, afterGw)) return []
    const gwColors = instColors(gw)
    const out: { source: CardInstance; effect: FieldEventDomain }[] = []
    for (const { source, effect: e } of grandwalkerAbilities(state.players[pid], gw, "domain")) {
        if (e.kind !== "fieldEvent") continue
        if (!effectActiveAtLevel(e.levels, lv)) continue
        if (source.instanceId !== gw.instanceId && (effectStoppedFor(state, pid, getCard(source.cardId), source) || source.effectsDisabledContinuous)) continue
        if (e.oncePerTurn && isOnceUsed(state, pid, source, e, "triggeredUsedTurn")) continue
        const body = domainBodyWithoutCoreCost(e.action)
        if (body === null) continue
        // 「アルティメット」を「スピリット」に読み替えて発揮する指定（LM18-04）のときは、対象にアルティメットを含む【神域】のみ
        if (domainAction.replaceUltimateWithSpirit === true && !e.subjectFilter?.kinds?.includes("ultimate")) continue
        if (!canResolve(state, pid, afterGw, body, gwColors, "nexus", eventTargetId)) continue
        out.push({ source, effect: e })
    }
    return out
}

export function usableGrandwalkerDomains(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
    coresDelta: number,
    domainAction: Extract<EffectAction, { type: "useGrandwalkerDomain" }>,
    eventTargetId: string | undefined,
    canResolve: (
        state: GameState,
        owner: PlayerId,
        self: CardInstance | null,
        action: EffectAction,
        srcColors: Color[] | undefined,
        srcType: CardType | undefined,
        eventTargetId?: string,
    ) => boolean,
): FieldEventDomain[] {
    return usableGrandwalkerDomainEntries(state, pid, gw, coresDelta, domainAction, eventTargetId, canResolve).map((x) => x.effect)
}

// exactPrintedCount=true の支払いを含む【神技】（BS46-X09【神技：3/5】）は、実際にコアを置かないと
// どちらの数値かが決まらないため、BS44-CP01 の「置いたものとして発揮する」では発揮できない（Q22913）
function hasExactPrintedGrandwalkerCores(action: EffectAction): boolean {
    if (action.type === "grandwalkerCores") return action.exactPrintedCount === true
    if (action.type === "pay") return hasExactPrintedGrandwalkerCores(action.cost) || hasExactPrintedGrandwalkerCores(action.then)
    if (action.type === "sequence") return action.actions.some(hasExactPrintedGrandwalkerCores)
    if (action.type === "chooseActionMode") return action.modes.some((m) => m.actions.some(hasExactPrintedGrandwalkerCores))
    return false
}

// 「コアN個をボイドに置いたものとして」（treatedCount=N）で発揮できる形へ【神技】の action を絞る。
// 印刷個数がちょうどNの支払いを含むモードだけを残す（【神技：3/5】は3個側だけ。LM18-01・Q19005）。
// 個数指定なし（null）は従来どおり exactPrintedCount を含む【神技】を丸ごと外す（Q22913）
export function pruneSkillActionForTreatedCount(action: EffectAction, treatedCount: number | null): EffectAction | null {
    if (treatedCount === null) {
        // 一部のモードだけ exactPrintedCount:true の【神技】（BS55-TCP01_B【神技：3/5】Q8768）は、
        // コア数を参照しないモードだけ残して発揮できる
        if (action.type === "chooseActionMode") {
            const modes = action.modes.filter((m) => !m.actions.some(hasExactPrintedGrandwalkerCores))
            if (modes.length === 0) return null
            if (modes.length === 1) {
                const acts = modes[0]!.actions
                return acts.length === 1 ? acts[0]! : { type: "sequence", actions: acts }
            }
            return { ...action, modes }
        }
        return hasExactPrintedGrandwalkerCores(action) ? null : action
    }
    if (action.type === "chooseActionMode") {
        const modes = action.modes.filter((m) => m.actions.some((a) => printedSkillCount(a) === treatedCount))
        if (modes.length === 0) return null
        if (modes.length === 1) {
            const acts = modes[0]!.actions
            return acts.length === 1 ? acts[0]! : { type: "sequence", actions: acts }
        }
        return { ...action, modes }
    }
    if (action.type === "sequence") {
        const acts: EffectAction[] = []
        let matched = false
        for (const a of action.actions) {
            if (!hasExactPrintedGrandwalkerCores(a) && printedSkillCount(a) === null && a.type !== "chooseActionMode") {
                acts.push(a)
                continue
            }
            const pruned = pruneSkillActionForTreatedCount(a, treatedCount)
            if (pruned === null) return null
            matched = true
            acts.push(pruned)
        }
        if (!matched) return null
        return { ...action, actions: acts }
    }
    if (action.type === "pay") {
        if (paysGrandwalkerCores(action.cost)) return printedSkillCount(action.cost) === treatedCount ? action : null
        const then = pruneSkillActionForTreatedCount(action.then, treatedCount)
        return then === null ? null : { ...action, then }
    }
    return printedSkillCount(action) === treatedCount ? action : null
}

// 【神技】の action から grandwalkerCores の支払いだけを外し、後半（then）の成立判定に渡せる形にする
function skillBodyWithoutCoreCost(action: EffectAction): EffectAction {
    if (action.type === "pay" && paysGrandwalkerCores(action.cost)) return action.then
    if (action.type === "sequence") return { ...action, actions: action.actions.map(skillBodyWithoutCoreCost) }
    return action
}

// 創界神ネクサス gw のコアが coresDelta 個減った状態で、useGrandwalkerSkill（paidBy:"treatedAsPaid"）により発揮できる【神技】の一覧（合体中の神話ブレイヴ含む）。
// タイミング（『自分のメインステップ』等）は問わない（Q7303）。Lv（コア移動後）・無効化・ターン1回等の回数制限・後半の成立は通常と同じ判定で見る（Q7301・Q7302・Q7304）
function usableGrandwalkerSkillEntries(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
    coresDelta: number,
    canResolve: (state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction, srcColors: Color[] | undefined, srcType: CardType | undefined) => boolean,
    treatedCount: number | null,
    filterLevels?: number[],
): { source: CardInstance; effect: UsableSkill }[] {
    if (grandwalkerSkillBlockedFor(state, pid)) return [] // FW1-9（BS48-072）：【神技】は発揮できない
    const afterGw: CardInstance = coresDelta === 0 ? gw : { ...gw, cores: Math.max(0, gw.cores - coresDelta) }
    const lv = currentLevel(afterGw).level
    const gwCard = getCard(gw.cardId)
    if (effectStoppedFor(state, pid, gwCard, afterGw) || afterGw.effectsDisabledContinuous) return []
    const gwColors = instColors(gw)
    const out: { source: CardInstance; effect: UsableSkill }[] = []
    for (const { source, effect: e } of grandwalkerAbilities(state.players[pid], gw, "skill")) {
        if (e.kind !== "activated" && e.kind !== "step") continue
        if (!effectActiveAtLevel(e.levels, lv)) continue
        if (filterLevels !== undefined && e.levels !== null && !e.levels.some((l) => filterLevels.includes(l))) continue
        const srcCard = source.instanceId === gw.instanceId ? gwCard : getCard(source.cardId)
        if (source.instanceId !== gw.instanceId && (effectStoppedFor(state, pid, srcCard, source) || source.effectsDisabledContinuous)) continue
        const condSource = source.instanceId === gw.instanceId ? afterGw : source
        if (e.kind === "activated") {
            if (activatedConditionsDenial(state, pid, condSource, afterGw, e.condition) !== null) continue
            if (e.oncePerTurn) {
                const used =
                    e.onceScope === "name"
                        ? state.players[pid].onceByNameUsed?.[srcCard.name + e.id.slice(e.id.lastIndexOf("-e"))]
                        : source.activatedUsedTurn?.[e.id]
                const sh = sagaOnceHost(state.players[pid], source, e.id)
                if (used === state.turn || (sh !== undefined && sh.host.activatedUsedTurn?.[sh.key] === state.turn)) continue
            }
            if (e.maxPerTurn !== undefined) {
                const used =
                    e.onceScope === "name"
                        ? state.players[pid].onceByNameUsedCount?.[srcCard.name + e.id.slice(e.id.lastIndexOf("-e"))]
                        : undefined
                if (used !== undefined && used.turn === state.turn && used.count >= e.maxPerTurn) continue
            }
            if (e.oncePerBattle && isOncePerBattleUsed(state, source, e.id)) continue
            if (e.oncePerGameByKeyword !== undefined && state.players[pid].usedOncePerGameKeywords?.includes(e.oncePerGameByKeyword)) continue
            if (e.oncePerGameByName === true && state.players[pid].usedOncePerGameNames?.includes(gwCard.name)) continue
        } else if (e.oncePerTurn && isOnceUsed(state, pid, source, e, "triggeredUsedTurn")) {
            continue
        }
        const pruned = pruneSkillActionForTreatedCount(e.action, treatedCount)
        if (pruned === null) continue
        if (!canResolve(state, pid, afterGw, skillBodyWithoutCoreCost(pruned), gwColors, "nexus")) continue
        out.push({ source, effect: e })
    }
    return out
}

export function usableGrandwalkerSkills(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
    coresDelta: number,
    canResolve: (state: GameState, owner: PlayerId, self: CardInstance | null, action: EffectAction, srcColors: Color[] | undefined, srcType: CardType | undefined) => boolean,
    treatedCount: number | null,
    filterLevels?: number[],
): UsableSkill[] {
    return usableGrandwalkerSkillEntries(state, pid, gw, coresDelta, canResolve, treatedCount, filterLevels).map((x) => x.effect)
}

function redirectOptionLabel(toTrash: number, cost: number): string {
    if (toTrash === 0) return "使わない（すべてボイドに置く）"
    const toVoid = cost - toTrash
    return toVoid > 0 ? `${toTrash}個をトラッシュ、${toVoid}個をボイドに置く` : `${toTrash}個をトラッシュに置く`
}

const grandwalkerCoresHandler: ActionHandler<"grandwalkerCores"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const forTenshin = action.forTenshin === true
    if (self === null || !canPayGrandwalkerSkill(state, owner, self, action.count, action.discount, action.exactPrintedCount, forTenshin)) {
        log(state, `${sourceName}：ボイドに置くコアが足りなかった。`)
        state.effectFizzled = true
        return
    }
    const cost = grandwalkerSkillCost(state, owner, self, action.count, undefined, action.discount, forTenshin)
    const redirects = cost > 0 ? activeGrandwalkerSkillCoreRedirects(state, owner, self) : []
    const redirectMax = redirects.reduce((sum, r) => sum + r.effect.maxCores, 0)
    const player = state.players[owner]
    const normals = normalCoresOn(player, self)
    const takeableTrash = redirectMax > 0 ? grandwalkerTakeableCores(state, owner, self, "ownTrash", owner, state.currentEffectSource) : 0
    const maxTrash = redirectMax > 0 ? Math.min(cost, redirectMax, takeableTrash) : 0
    const minTrash = Math.max(0, cost - normals)

    let toTrash = 0
    if (maxTrash > 0) {
        if (minTrash === maxTrash) {
            toTrash = minTrash
        } else if (chosenOption !== undefined) {
            const counts = Array.from({ length: maxTrash - minTrash + 1 }, (_, i) => minTrash + i)
            const matched = counts.find((n) => redirectOptionLabel(n, cost) === chosenOption || String(n) === chosenOption)
            if (matched === undefined) {
                throw new Error(`grandwalkerCores: 想定外の振り替え選択肢 (${chosenOption})`)
            }
            toTrash = matched
        } else if (state.interactiveTargets) {
            const options = Array.from({ length: maxTrash - minTrash + 1 }, (_, i) => redirectOptionLabel(minTrash + i, cost))
            requestChoice(
                state,
                owner,
                `${getCard(self.cardId).name}：ボイドに置くコアのうち、自分のトラッシュに置く数を選んでください（最大${maxTrash}個）`,
                [],
                false,
                action,
                self,
                "option",
                options,
            )
            return
        } else {
            toTrash = maxTrash
        }
    }

    const onceSets = forTenshin ? [] : grandwalkerSkillCostSetOnceMatches(state, owner, self, action.count)
    const toVoid = cost - toTrash
    const gwName = getCard(self.cardId).name
    const kindLabel = forTenshin ? "【転神】" : "【神技】"
    // ボイド分を先に通常コアから減らし、トラッシュ分を後に減らすことで、[ソウルコア]が確実にトラッシュへ移る
    if (toVoid > 0) {
        takeCoresFromGrandwalker(state, owner, self, toVoid, "void", owner, null, `${gwName}の${kindLabel}`)
    }
    if (toTrash > 0) {
        takeCoresFromGrandwalker(state, owner, self, toTrash, "ownTrash", owner, null, `${gwName}の${kindLabel}`)
        let left = toTrash
        for (const r of redirects) {
            if (left <= 0) break
            if (r.effect.oncePerTurn) claimOnce(state, owner, r.src, { id: r.effect.id }, "triggeredUsedTurn")
            left -= r.effect.maxCores
        }
    }
    for (const m of onceSets) {
        claimOnce(state, owner, m.src, { id: m.effectId }, "triggeredUsedTurn")
    }
    if (cost === 0) {
        log(state, `${player.name}は${gwName}の${kindLabel}で、コア0個をボイドに置いた。`)
    }
    // F55A-12（BS55-014）：条件に合う創界神ネクサスの【神技】発揮時の追加コア支払い（フィールド/リザーブ→トラッシュ）
    if (!forTenshin) {
        const extra = grandwalkerSkillExtraCoreCount(state, owner, self)
        if (extra > 0) {
            ctx.resolve({
                type: "removeCores",
                side: "own",
                from: ["field", "reserve"],
                target: "spread",
                to: "trash",
                count: extra,
            })
        }
    }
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

// 【神技】の効果と派生効果を解決し終えてから、発揮したことを知らせる。【神技】でない支払い（【転神】等）は then をそのまま返す
export function withSkillActivated(cost: EffectAction, then: EffectAction, self: CardInstance | null): EffectAction {
    if (self === null || !paysGrandwalkerCores(cost) || containsTenshinAction(then)) return then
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
    const gw =
        action.target === "self"
            ? self !== null
                ? state.players[owner].field.grandwalkers.find((g) => g.instanceId === self.instanceId)
                : undefined
            : action.targetGrandwalkerId !== undefined
              ? state.players[owner].field.grandwalkers.find((g) => g.instanceId === action.targetGrandwalkerId)
              : undefined
    if (gw === undefined) {
        log(state, `${sourceName}：対象の創界神ネクサスが場になかった。`)
        state.effectFizzled = true
        return
    }
    const skills = usableGrandwalkerSkillEntries(state, owner, gw, 0, canPayResolve, action.treatedCount, action.levels)
    if (skills.length === 0) {
        log(state, `${sourceName}：${getCard(gw.cardId).name}に発揮できる【神技】がなかった。`)
        state.effectFizzled = true
        return
    }
    const labelOf = (entry: { source: CardInstance; effect: UsableSkill }): string => {
        const e = entry.effect
        const printed = action.treatedCount ?? printedSkillCount(e.action)
        const lvText = e.levels === null ? "" : `Lv${e.levels.join("・")}`
        const from = entry.source.instanceId === gw.instanceId ? "" : `${getCard(entry.source.cardId).name}の`
        return `${from}${lvText}【神技${printed !== null ? `：${printed}` : ""}】`
    }
    let chosen: { source: CardInstance; effect: UsableSkill } | undefined
    if (skills.length === 1) {
        if (action.optional === true && action.confirmed !== true && state.interactiveTargets) {
            requestActivationConfirm(
                state,
                owner,
                `${sourceName}：${getCard(gw.cardId).name}の${labelOf(skills[0]!)}を発揮しますか？`,
                { ...action, confirmed: true },
                self,
                undefined,
                { sourceCardId: ctx.sourceCardId, sourceInstanceId: ctx.srcInstanceId, sourceType: ctx.srcType, sourceColors: ctx.srcColors },
            )
            return
        }
        chosen = skills[0]
    } else if (chosenOption !== undefined) {
        chosen = skills.find((entry) => labelOf(entry) === chosenOption || entry.effect.id === chosenOption)
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(gw.cardId).name}のどの【神技】を発揮しますか？`,
            [],
            action.optional === true,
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
    const pruned = pruneSkillActionForTreatedCount(chosen.effect.action, action.treatedCount)
    if (pruned === null) {
        state.effectFizzled = true
        return
    }
    log(state, `${state.players[owner].name}は${getCard(gw.cardId).name}の${labelOf(chosen)}をコア${action.treatedCount !== null ? `${action.treatedCount}個` : ""}をボイドに置いたものとして発揮した。`)
    if (chosen.effect.kind === "step") {
        // ステップ開始時型の【神技】（BS48-X10・Q22980）：ステップ途中から発揮したときは本体だけを解決する
        if (chosen.effect.oncePerTurn) markOnceUsed(state, owner, chosen.source, chosen.effect, "triggeredUsedTurn")
        resolveAction(state, owner, gw, skillBodyWithoutCoreCost(pruned), undefined, instColors(gw), "nexus", undefined, undefined, chosen.source.cardId, undefined, undefined, chosen.source.instanceId)
        return
    }
    executeActivatedEffect(state, owner, chosen.source, gw, { ...chosen.effect, action: pruned }, { grandwalkerCoresTreatedAsPaid: true })
}

const useGrandwalkerDomainHandler: ActionHandler<"useGrandwalkerDomain"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (action.paidBy !== "treatedAsPaid") {
        throw new Error(`useGrandwalkerDomain: 未対応の paidBy (${String(action.paidBy)})`)
    }
    const gw =
        action.targetGrandwalkerId !== undefined
            ? state.players[owner].field.grandwalkers.find((g) => g.instanceId === action.targetGrandwalkerId)
            : undefined
    if (gw === undefined) {
        log(state, `${sourceName}：対象の創界神ネクサスが場になかった。`)
        state.effectFizzled = true
        return
    }
    const domains = usableGrandwalkerDomainEntries(state, owner, gw, 0, action, ctx.targetInstanceId, canPayResolve)
    if (domains.length === 0) {
        log(state, `${sourceName}：${getCard(gw.cardId).name}に発揮できる【神域】がなかった。`)
        state.effectFizzled = true
        return
    }
    const labelOf = (entry: { source: CardInstance; effect: FieldEventDomain }): string => {
        const lvText = entry.effect.levels === null ? "" : `Lv${entry.effect.levels.join("・")}`
        const from = entry.source.instanceId === gw.instanceId ? "" : `${getCard(entry.source.cardId).name}の`
        return `${from}${lvText}【神域】`
    }
    let chosen: { source: CardInstance; effect: FieldEventDomain } | undefined
    if (domains.length === 1) {
        chosen = domains[0]
    } else if (chosenOption !== undefined) {
        chosen = domains.find((entry) => labelOf(entry) === chosenOption || entry.effect.id === chosenOption)
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(gw.cardId).name}のどの【神域】を発揮しますか？`,
            [],
            false,
            action,
            self,
            "option",
            domains.map(labelOf),
        )
        return
    } else {
        chosen = domains[0]
    }
    if (chosen === undefined) {
        state.effectFizzled = true
        return
    }
    const body = domainBodyWithoutCoreCost(chosen.effect.action)
    if (body === null) {
        state.effectFizzled = true
        return
    }
    if (chosen.effect.oncePerTurn) markOnceUsed(state, owner, chosen.source, chosen.effect, "triggeredUsedTurn")
    log(state, `${state.players[owner].name}は${getCard(gw.cardId).name}の${labelOf(chosen)}をコアをボイドに置いたものとして発揮した。`)
    resolveAction(state, owner, gw, body, ctx.targetInstanceId, instColors(gw), "nexus", undefined, undefined, chosen.source.cardId, undefined, undefined, chosen.source.instanceId)
}

// BS46-X10 創界神ヘラ【神技：4】：手札から対象カードを任意で破棄し（Q22915）、そのカードの
// 『このスピリットの召喚時』効果1つをこのネクサスの無色の【神技】として強制発揮する（Q22916〜Q22921・Q27879）。
// 破棄誘発（BS46-026 等の自己召喚）はこの召喚時効果の解決後に走る（Q22920）
const discardAndFireSummonAsSkillHandler: ActionHandler<"discardAndFireSummonAsSkill"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const player = state.players[owner]
    let discardedCardId = action.discardedCardId

    if (discardedCardId === undefined) {
        const indices = player.hand
            .map((id, idx) => (matchesPick(id, action.pick, undefined, self?.cardId, state, owner, undefined, "hand") ? idx : -1))
            .filter((idx) => idx >= 0)
        if (indices.length === 0) {
            log(state, `${sourceName}：手札に破棄できるカードがなかった。`)
            return
        }
        let pickIdx: number
        if (chosenCardIndex !== undefined && indices.includes(chosenCardIndex)) {
            pickIdx = chosenCardIndex
        } else if (state.interactiveTargets) {
            requestCardChoice(
                state,
                owner,
                `${sourceName}：破棄する手札のカードを選んでください`,
                "hand",
                indices,
                true,
                action,
                self,
                true,
            )
            return
        } else {
            pickIdx = indices[0]!
        }
        discardedCardId = takeFromHand(state, owner, pickIdx)!
        putToTrash(state, owner, discardedCardId)
        log(state, `${player.name}は${sourceName}の効果で手札の${getCard(discardedCardId).name}を破棄した。`)
    }

    const discardedCard = getCard(discardedCardId)
    const summonEffects = discardedCard.effects.filter(
        (e): e is Extract<EffectDef, { kind: "triggered" }> => e.kind === "triggered" && e.trigger === "onSummon",
    )
    const notifyAfterDiscard = (): void => notifySkillDiscard(state, owner, discardedCardId!, self?.instanceId)

    if (summonEffects.length === 0) {
        log(state, `${sourceName}：${discardedCard.name}に『このスピリットの召喚時』効果はなかった。`)
        notifyAfterDiscard()
        return
    }

    const labelOf = (e: Extract<EffectDef, { kind: "triggered" }>, i: number): string => {
        const lvText = e.levels === null ? "" : `Lv${e.levels.join("・")}`
        return `${discardedCard.name} ${lvText}『召喚時』#${i + 1}`
    }

    let chosen: Extract<EffectDef, { kind: "triggered" }> | undefined
    if (summonEffects.length === 1) {
        chosen = summonEffects[0]
    } else if (chosenOption !== undefined) {
        chosen = summonEffects.find((e, i) => labelOf(e, i) === chosenOption || e.id === chosenOption)
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${discardedCard.name}のどの『このスピリットの召喚時』効果を発揮しますか？`,
            [],
            false,
            { ...action, discardedCardId },
            self,
            "option",
            summonEffects.map(labelOf),
        )
        return
    } else {
        chosen = summonEffects[0]
    }

    if (chosen === undefined) {
        notifyAfterDiscard()
        return
    }

    const gwName = self !== null ? getCard(self.cardId).name : sourceName
    log(state, `${player.name}は${gwName}の無色の【神技】として${discardedCard.name}の『このスピリットの召喚時』効果を発揮した。`)
    // self=null で解決するため「このスピリット」対象の部分は対象なし（Q22918）、続く「さらに」等は対象があれば解決。
    // sourceColors=[]（無色）・sourceType="nexus"・usedVia="grandwalkerSkill"・fromGrandwalkerSkill=gwName。
    // fireSummonTrigger を通さないため、召喚時効果封じを貫通し（Q22916）、相手の召喚時バーストも開かない（Q22917）。
    resolveAction(
        state,
        owner,
        null,
        chosen.action,
        undefined,
        [],
        "nexus",
        undefined,
        undefined,
        self?.cardId,
        undefined,
        undefined,
        self?.instanceId,
        "grandwalkerSkill",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        gwName,
    )
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: self?.instanceId ?? null,
                actorPid: owner,
                sourceType: "nexus",
                ...(self !== null ? { sourceCardId: self.cardId, sourceInstanceId: self.instanceId } : {}),
                usedVia: "grandwalkerSkill",
                action: { type: "finishHandDiscardNotifyInternal", cardId: discardedCardId },
            },
        ])
    } else if (!state.winner) {
        notifyAfterDiscard()
    }
}

// 普通の手札破棄と同じ入口（手札が減った・効果で破棄された・トラッシュに置かれた）を、召喚時効果を解決した後に通す（Q22920）
function notifySkillDiscard(state: GameState, owner: PlayerId, cardId: string, sourceInstanceId: string | undefined): void {
    notifyHandDiscardedByEffect(state, owner, [cardId], null, sourceInstanceId)
    const source = { actorPid: owner, instance: sourceInstanceId !== undefined ? (findInstanceAnywhere(state, sourceInstanceId) ?? null) : null }
    tryFreeSummonOnHandDiscard(state, owner, cardId, "nexus", owner, source)
}

const finishHandDiscardNotifyInternalHandler: ActionHandler<"finishHandDiscardNotifyInternal"> = (ctx, action) => {
    notifySkillDiscard(ctx.state, ctx.owner, action.cardId, ctx.srcInstanceId)
}

// BS46-030 呪巨兵デスアルゴス・BS49-XX02 創界神グレン：効果発揮中の指定色（白）の【アクセル】/マジックの効果を無効にする。
// 期間つき記録（timedEffects）・仮想発生源（turn/battle/gameVirtualInstances）・endStepLocks・battleEndActions・endAttackStepAfterBattle の5系統を束ねて解除する（Q23018〜Q23020）
const negateActiveMagicOrAccelHandler: ActionHandler<"negateActiveMagicOrAccel"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, chosenOption } = ctx
    const sideAllowed = (pid: PlayerId): boolean => action.side !== "opponent" || pid === opp
    const isOnFieldMagic = (pid: PlayerId, instanceId: string | undefined): boolean =>
        instanceId !== undefined && state.players[pid].field.magics.some((m) => m.instanceId === instanceId)
    type ActiveEntry = {
        key: string
        pid: "p1" | "p2"
        baseLabel: string
        remove: () => void
    }
    const entries: ActiveEntry[] = []

    // 1. timedEffects（sourceType==="magic" または fromAccel===true で指定色を含む記録を発生源単位で束ねる）
    const timedGroups = new Map<string, { pid: "p1" | "p2"; cardId: string | undefined; isAccel: boolean; records: typeof state.timedEffects }>()
    for (const r of state.timedEffects) {
        if (!sideAllowed(r.ownerPid)) continue
        if (r.sourceType !== "magic" && r.fromAccel !== true) continue
        if (action.excludeField === true && isOnFieldMagic(r.ownerPid, r.sourceInstanceId)) continue
        const colors = r.sourceColors ?? (r.sourceCardId !== undefined ? getCard(r.sourceCardId).colors : [])
        if (!colors.includes(action.color)) continue
        const key = `timed:${r.ownerPid}:${r.sourceCardId ?? "?"}:${r.fromAccel === true ? "accel" : "magic"}:${r.until}`
        const g = timedGroups.get(key)
        if (g) g.records.push(r)
        else timedGroups.set(key, { pid: r.ownerPid, cardId: r.sourceCardId, isAccel: r.fromAccel === true, records: [r] })
    }
    for (const [key, g] of timedGroups) {
        const name = g.cardId !== undefined ? getCard(g.cardId).name : g.isAccel ? "【アクセル】" : "マジック"
        const kindLabel = g.isAccel ? "【アクセル】" : "マジック"
        entries.push({
            key,
            pid: g.pid,
            baseLabel: `${state.players[g.pid].name}の${name}（${kindLabel}）`,
            remove: () => {
                const drop = new Set(g.records)
                state.timedEffects = state.timedEffects.filter((x) => !drop.has(x))
            },
        })
    }

    // 2. 仮想発生源（lendSelfThisTurn / Battle / Game）
    for (const pid of ["p1", "p2"] as const) {
        if (!sideAllowed(pid)) continue
        const p = state.players[pid]
        const lists: { scope: "turn" | "battle" | "game"; arr: CardInstance[] }[] = [
            { scope: "turn", arr: p.turnVirtualInstances },
            { scope: "battle", arr: p.battleVirtualInstances },
            { scope: "game", arr: p.gameVirtualInstances },
        ]
        for (const { scope, arr } of lists) {
            for (const v of arr) {
                const c = getCard(v.cardId)
                if (c.type !== "magic" && v.lentFromAccel !== true) continue
                if (!c.colors.includes(action.color)) continue
                const kindLabel = v.lentFromAccel === true ? "【アクセル】" : "マジック"
                entries.push({
                    key: `virtual:${pid}:${scope}:${v.instanceId}`,
                    pid,
                    baseLabel: `${p.name}の${c.name}（${kindLabel}）`,
                    remove: () => {
                        if (scope === "turn") p.turnVirtualInstances = p.turnVirtualInstances.filter((x) => x.instanceId !== v.instanceId)
                        else if (scope === "battle") p.battleVirtualInstances = p.battleVirtualInstances.filter((x) => x.instanceId !== v.instanceId)
                        else p.gameVirtualInstances = p.gameVirtualInstances.filter((x) => x.instanceId !== v.instanceId)
                    },
                })
            }
        }
    }

    // 3. endStepLocks（ルナティックシール等の白マジック封印）
    state.endStepLocks.forEach((l, idx) => {
        if (!sideAllowed(l.pid)) return
        const c = getCard(l.cardId)
        if (c.type !== "magic") return
        if (!c.colors.includes(action.color)) return
        entries.push({
            key: `lock:${l.pid}:${l.cardId}:${idx}`,
            pid: l.pid,
            baseLabel: `${state.players[l.pid].name}の${c.name}（マジック）`,
            remove: () => {
                state.endStepLocks = state.endStepLocks.filter((x) => x !== l)
            },
        })
    })

    // 4. battleEndActions（「このバトルが終了したとき」の予約。Q23018）
    for (const r of state.battleEndActions ?? []) {
        if (!sideAllowed(r.ownerPid)) continue
        const cardData = r.sourceCardId !== undefined ? getCard(r.sourceCardId) : undefined
        const isMagic = r.sourceType === "magic" || (r.sourceType === undefined && cardData?.type === "magic")
        const isAccel = r.fromAccel === true
        if (!isMagic && !isAccel) continue
        const colors = r.sourceColors ?? cardData?.colors ?? []
        if (!colors.includes(action.color)) continue
        const name = cardData?.name ?? (isAccel ? "【アクセル】" : "マジック")
        const kindLabel = isAccel ? "【アクセル】" : "マジック"
        entries.push({
            key: `battleEnd:${r.ownerPid}:${r.sourceCardId ?? "?"}:${entries.length}`,
            pid: r.ownerPid,
            baseLabel: `${state.players[r.ownerPid].name}の${name}（${kindLabel}）`,
            remove: () => {
                state.battleEndActions = (state.battleEndActions ?? []).filter((x) => x !== r)
            },
        })
    }

    // 5. endAttackStepReservations（絶甲氷盾・サイレントウォール等の「このバトルが終了したとき、アタックステップを終了する」。Q23018）
    for (const r of state.endAttackStepReservations ?? []) {
        if (!sideAllowed(r.pid)) continue
        const isAccel = r.fromAccel === true
        if (r.sourceType !== "magic" && !isAccel) continue
        const cardData = r.sourceCardId !== undefined ? getCard(r.sourceCardId) : undefined
        if (!(r.sourceColors ?? cardData?.colors ?? []).includes(action.color)) continue
        const kindLabel = isAccel ? "【アクセル】" : "マジック"
        entries.push({
            key: `endAttackStep:${r.pid}:${r.sourceCardId ?? "?"}:${entries.length}`,
            pid: r.pid,
            baseLabel: `${state.players[r.pid].name}の${cardData?.name ?? kindLabel}（${kindLabel}）`,
            remove: () => {
                const rest = (state.endAttackStepReservations ?? []).filter((x) => x !== r)
                if (rest.length > 0) {
                    state.endAttackStepReservations = rest
                    return
                }
                delete state.endAttackStepReservations
                state.endAttackStepAfterBattle = false
            },
        })
    }

    if (entries.length === 0) {
        log(state, `${sourceName}：無効にできる効果発揮中の${COLOR_LABELS[action.color]}の【アクセル】/マジックの効果がなかった。`)
        return
    }

    const counts = new Map<string, number>()
    const labeled = entries.map((e) => {
        const n = (counts.get(e.baseLabel) ?? 0) + 1
        counts.set(e.baseLabel, n)
        return { ...e, label: n === 1 ? e.baseLabel : `${e.baseLabel} #${n}` }
    })

    if (action.count === "all") {
        for (const e of labeled) e.remove()
        refreshLevelAsOverrides(state)
        log(state, `${sourceName}：${state.players[owner].name}は効果発揮中の${labeled.map((e) => e.label).join("・")}の効果をすべて無効にした。`)
        return
    }

    let chosen: (typeof labeled)[number] | undefined
    if (labeled.length === 1) {
        chosen = labeled[0]
    } else if (chosenOption !== undefined) {
        chosen = labeled.find((e) => e.label === chosenOption)
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：無効にする効果発揮中の${COLOR_LABELS[action.color]}の【アクセル】/マジックの効果を選んでください`,
            [],
            false,
            action,
            self,
            "option",
            labeled.map((e) => e.label),
        )
        return
    } else {
        chosen = labeled.find((e) => e.pid === opp) ?? labeled[0]
    }

    if (chosen === undefined) return
    chosen.remove()
    refreshLevelAsOverrides(state)
    log(state, `${sourceName}：${state.players[owner].name}は効果発揮中の${chosen.label}の効果を無効にした。`)
}

const handlers = {
    grandwalkerCores: grandwalkerCoresHandler,
    grandwalkerSkillActivated: grandwalkerSkillActivatedHandler,
    useGrandwalkerSkill: useGrandwalkerSkillHandler,
    useGrandwalkerDomain: useGrandwalkerDomainHandler,
    discardAndFireSummonAsSkill: discardAndFireSummonAsSkillHandler,
    finishHandDiscardNotifyInternal: finishHandDiscardNotifyInternalHandler,
    negateActiveMagicOrAccel: negateActiveMagicOrAccelHandler,
} satisfies Partial<ActionRegistry>

export default handlers
