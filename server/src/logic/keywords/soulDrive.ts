// ソウルドライブ（BS33〜BS34）の発揮通知と、他個体のソウルドライブ節を解決する処理。
// 自身のコスト除外そのものは pay（moveSoulCore to:"removed"）＋ then で書く。
// 他個体発揮（BS34-XX01）では、その pay から本体だけを取り出し、コストとタイミングを無視して
// 色の重複排除・現在Lv判定つきで順次解決し、個体ごとに soulDriveActivated を発火する（Q19439〜Q19441）。
import { entryActive } from "../../../../shared/rules/effectStop"
import { cardNameIs, currentLevel, instColors } from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, Color, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import { findInstanceAnywhere, getCard, log, resolveInOrder } from "../GameState"
import { newRecordScope } from "../record"
import { requestChoice } from "../EffectModules"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

type PayAction = Extract<EffectAction, { type: "pay" }>
type TriggeredEntry = Extract<EffectDef, { kind: "triggered" }>

const SIX_COLORS: readonly Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 発揮時点のLv（selfLevel）を定数へ束縛する（Q19432：ソウルコア除外でLvが下がる前の値で解決する）
export function bindActivationLevel(action: EffectAction, level: number): EffectAction {
    if (action.type === "removeCores" && action.countCounter === "selfLevel") {
        return { ...action, countCounter: { const: level } }
    }
    if (action.type === "sequence") {
        return { ...action, actions: action.actions.map((a) => bindActivationLevel(a, level)) }
    }
    if (action.type === "if") {
        return {
            ...action,
            then: bindActivationLevel(action.then, level),
            ...(action.else !== undefined ? { else: bindActivationLevel(action.else, level) } : {}),
        }
    }
    return action
}

// 効果アクションの木から、ソウルドライブのコスト（moveSoulCore to:"removed"）を持つ pay をすべて見つける
export function findSoulDrivePays(action: EffectAction): PayAction[] {
    if (action.type === "pay") {
        if (action.cost.type === "moveSoulCore" && action.cost.to === "removed") return [action]
        return []
    }
    if (action.type === "sequence") return action.actions.flatMap(findSoulDrivePays)
    if (action.type === "if") {
        return [...findSoulDrivePays(action.then), ...(action.else ? findSoulDrivePays(action.else) : [])]
    }
    if (action.type === "chooseActionMode") {
        return action.modes.flatMap((m) => m.actions.flatMap(findSoulDrivePays))
    }
    return []
}

// ソウルドライブ節の本体（コスト除外を省いた then と発動時点束縛の印）を1か所から取り出す
export function extractSoulDriveBody(
    action: EffectAction,
): { then: EffectAction; bindSourceAtActivation?: true } | null {
    const pays = findSoulDrivePays(action)
    if (pays.length !== 1) return null
    const pay = pays[0]!
    return {
        then: pay.then,
        ...(pay.bindSourceAtActivation === true ? { bindSourceAtActivation: true as const } : {}),
    }
}

interface SoulDriveCandidate {
    inst: CardInstance
    effectId: string
    body: { then: EffectAction; bindSourceAtActivation?: true }
    colors: Color[]
}

function eligibleSoulDrives(
    state: GameState,
    owner: PlayerId,
    excludeNames?: string[],
    usedColors: Color[] = [],
    excludeInstanceId?: string,
    ignoreColors = false,
    nameIs?: string,
): SoulDriveCandidate[] {
    const out: SoulDriveCandidate[] = []
    for (const inst of state.players[owner].field.ultimates) {
        if (nameIs !== undefined && !cardNameIs(inst, nameIs)) continue
        if (excludeNames?.some((name) => cardNameIs(inst, name))) continue
        if (excludeInstanceId !== undefined && inst.instanceId === excludeInstanceId) continue
        const colors = instColors(inst).filter((c) => SIX_COLORS.includes(c))
        if (!ignoreColors && (colors.length === 0 || colors.some((c) => usedColors.includes(c)))) continue
        const level = currentLevel(inst).level
        for (const e of getCard(inst.cardId).effects) {
            if (e.kind !== "triggered" || e.keyword !== "soulDrive") continue
            const entry: TriggeredEntry = e
            if (!entryActive(state, owner, inst, entry, level)) continue
            const body = extractSoulDriveBody(entry.action)
            if (body === null) continue
            out.push({ inst, effectId: entry.id, body, colors })
        }
    }
    return out
}

// pay の成立判定用：発揮できる他のアルティメットが1体以上いるか（0体ならソウルコア除外を発動できない）
export function fireSoulDrivesHasCandidate(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "fireSoulDrives" }>,
    self?: CardInstance | null,
): boolean {
    if (action.mode === "pick") {
        return eligibleSoulDrives(state, owner, undefined, [], action.includeSelf ? undefined : self?.instanceId, true, action.nameIs).length > 0
    }
    return eligibleSoulDrives(state, owner, action.excludeNames, action.usedColors).length > 0
}

const fireSoulDrivesHandler: ActionHandler<"fireSoulDrives"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcColors, srcType } = ctx
    const usedColors = action.mode === "eachColor" ? action.usedColors ?? [] : []
    const candidates = action.mode === "pick"
        ? eligibleSoulDrives(state, owner, undefined, [], action.includeSelf ? undefined : self?.instanceId, true, action.nameIs)
        : eligibleSoulDrives(state, owner, action.excludeNames, usedColors)
    if (candidates.length === 0) {
        // 選んで発揮させる形で候補が無ければ、その効果は発揮しなかったものとして回数消費を戻せるようにする
        if (action.mode === "pick" && (action.firedCount ?? 0) === 0) state.effectFizzled = true
        return
    }

    let chosen: SoulDriveCandidate | undefined
    if (action.awaitingPick) {
        chosen = candidates.find((c) => c.inst.instanceId === ctx.targetInstanceId)
    } else if (candidates.length === 1 || !state.interactiveTargets) {
        chosen = candidates[0]
    } else {
        const candidateIds = [...new Set(candidates.map((c) => c.inst.instanceId))]
        if (candidateIds.length === 1) {
            chosen = candidates[0]
        } else {
            requestChoice(
                state,
                owner,
                `${sourceName}：【ソウルドライブ】を発揮させる自分のアルティメットを選んでください`,
                candidateIds,
                false,
                { ...action, awaitingPick: true },
                self,
            )
            return
        }
    }
    if (!chosen) return

    const targetInst = chosen.inst
    const targetName = getCard(targetInst.cardId).name
    const targetColors = [...instColors(targetInst)]
    const bodyAction =
        chosen.body.bindSourceAtActivation === true
            ? bindActivationLevel(chosen.body.then, currentLevel(targetInst).level)
            : chosen.body.then
    const nextAction: EffectAction = action.mode === "pick"
        ? {
              type: "fireSoulDrives",
              mode: "pick",
              count: action.count,
              ...(action.includeSelf ? { includeSelf: true as const } : {}),
              ...(action.nameIs !== undefined ? { nameIs: action.nameIs } : {}),
              firedCount: (action.firedCount ?? 0) + 1,
          }
        : {
              type: "fireSoulDrives",
              mode: "eachColor",
              ...(action.excludeNames ? { excludeNames: action.excludeNames } : {}),
              usedColors: [...new Set([...usedColors, ...chosen.colors])],
          }
    const hasNext = action.mode === "eachColor" || (action.firedCount ?? 0) + 1 < action.count
    const activatedAction: EffectAction = {
        type: "soulDriveActivated",
        source: structuredClone(targetInst),
    }
    const settleAction: EffectAction = { type: "settleDerived" }
    const scope = newRecordScope()
    log(state, `${sourceName}：${targetName}の【ソウルドライブ】を発揮させる。`)
    resolveInOrder(state, hasNext ? [bodyAction, settleAction, activatedAction, nextAction] : [bodyAction, settleAction, activatedAction], {
        resolve: (a) => {
            state.recordScope = scope
            if (a === nextAction) {
                ctx.resolve(a, {
                    self,
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                })
                return
            }
            ctx.resolve(a, {
                self: targetInst,
                sourceColors: targetColors,
                sourceType: "ultimate",
            })
        },
        frame: (a) => {
            if (a === nextAction) {
                return {
                    kind: "action" as const,
                    selfInstanceId: self ? self.instanceId : null,
                    action: a,
                    actorPid: owner,
                    recordScope: scope,
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                }
            }
            return {
                kind: "action" as const,
                selfInstanceId: targetInst.instanceId,
                action: a,
                actorPid: owner,
                recordScope: scope,
                sourceColors: targetColors,
                ...(chosen.body.bindSourceAtActivation === true ? { sourceColorsBound: true as const } : {}),
                sourceType: "ultimate" as const,
            }
        },
    })
}

const soulDriveActivatedHandler: ActionHandler<"soulDriveActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    // 発揮した個体が除外で消滅していても主体として渡す（Q983）。場に残っていれば今の個体を使う
    const inst = findInstanceAnywhere(state, action.source.instanceId) ?? action.source
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", { pid: owner, inst }, undefined, undefined, undefined, {
        keyword: "soulDrive",
    })
}

const handlers = {
    soulDriveActivated: soulDriveActivatedHandler,
    fireSoulDrives: fireSoulDrivesHandler,
} satisfies Partial<ActionRegistry>

export default handlers
