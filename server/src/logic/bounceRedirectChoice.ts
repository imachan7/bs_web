// globalConstraint bounceRedirect（BS34-066-2 等）：手札に戻る予定（to==="hand"）の個体の行き先を
// デッキの上/下へ振り替える判定と支払い選択。cost の成立判定と支払いは既存の pay 経路（canPayResolve・resolveAction）を呼ぶ。
// 順番選択は既存の bounceRedirectOrder に委ねる
import { effectSources, instColors } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { isGrandwalkerSkillEffect } from "../../../shared/rules/grandwalker"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, GameState, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { currentLevel, findBattler, findNexus, getCard, log, pushResumeFrames, suspend } from "./GameState"
import { canPayResolve } from "./actions/pay"
import { resolveAction } from "./EffectModules"

const PIDS: PlayerId[] = ["p1", "p2"]

function labelOfDest(to: "deckTop" | "deckBottom" | "excluded"): string {
    if (to === "deckTop") return "デッキの上に戻す"
    if (to === "deckBottom") return "デッキの下に戻す"
    return "ゲームから除外する"
}

function destOfLabel(option: string): "deckTop" | "deckBottom" | "excluded" | null {
    if (option === "デッキの上に戻す") return "deckTop"
    if (option === "デッキの下に戻す") return "deckBottom"
    if (option === "ゲームから除外する") return "excluded"
    return null
}

function queueBounceRedirectFlush(state: GameState, order: string[] | undefined): void {
    const existing = state.resumeStack.find((f): f is Extract<ResumeFrame, { kind: "bounceRedirectFlush" }> => f.kind === "bounceRedirectFlush")
    if (existing) {
        const merged = [...(existing.order ?? [])]
        for (const id of order ?? []) if (!merged.includes(id)) merged.push(id)
        if (merged.length > 0) existing.order = merged
    } else {
        pushResumeFrames(state, [{ kind: "bounceRedirectFlush", ...(order ? { order: [...order] } : {}) }])
    }
}

export function suspendBounceRedirectChoiceIfNeeded(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    order: string[] | undefined,
): boolean {
    if (state.winner) return false
    for (const pid of PIDS) {
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            const srcCard = getCard(source.cardId)
            for (const effect of srcCard.effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "bounceRedirect") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                const c = effect.constraint
                const kinds = c.kinds ?? ["spirit", "ultimate"]
                const targets = fresh.filter(({ pid: ownerPid, inst }) => {
                    const w = inst.waiting
                    if (w?.kind !== "return" || w.to !== "hand" || w.bounceRedirectAsked === true) return false
                    if (c.subjectSide === "opponent" && ownerPid === pid) return false
                    if (c.byEffectOf === "own" && w.sourcePid !== pid) return false
                    if (c.byOwnGrandwalkerSkill !== undefined && (w.sourcePid !== pid || !isGrandwalkerSkillEffect(state, pid, w.sourceCardId, w.sourceEffectDefId, c.byOwnGrandwalkerSkill))) return false
                    const t = getCard(inst.cardId).type
                    return t === "spirit" || t === "ultimate" ? kinds.includes(t) : false
                })
                if (targets.length === 0) continue
                if (c.cost !== undefined && !canPayResolve(state, pid, source, c.cost, instColors(source), srcCard.type)) continue
                // 非対話モードでは任意コストの振り替えは自動発動しない
                if (c.cost !== undefined && !state.interactiveTargets) continue
                if (c.cost === undefined && c.to.length === 1) {
                    const dest = c.to[0]!
                    for (const { inst } of targets) {
                        if (inst.waiting?.kind === "return") {
                            inst.waiting = { ...inst.waiting, to: dest, bounceRedirect: true, bounceRedirectAsked: true, bounceOrderChooser: pid }
                        }
                    }
                    noteCoverage(effect, "globalConstraint")
                    continue
                }
                if (!state.interactiveTargets) continue
                if (state.pendingChoice) {
                    queueBounceRedirectFlush(state, order)
                    return true
                }
                noteCoverage(effect, "globalConstraint")
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${srcCard.name}：手札に戻る相手のスピリットをデッキの上か下に戻しますか？`,
                    candidates: [],
                    options: c.to.map(labelOfDest),
                    optional: c.cost !== undefined,
                    skipLabel: "使わない",
                    bounceRedirectChoice: {
                        pid,
                        sourceInstanceId: source.instanceId,
                        sourceCardId: source.cardId,
                        effectId: effect.id,
                        targetIds: targets.map((t) => t.inst.instanceId),
                        to: [...c.to],
                        ...(c.cost !== undefined ? { cost: c.cost } : {}),
                        ...(order !== undefined ? { order: [...order] } : {}),
                    },
                    action: { type: "noop" },
                    selfInstanceId: source.instanceId,
                })
                return true
            }
        }
    }
    return false
}

export function applyBounceRedirectChoice(
    state: GameState,
    pending: PendingChoice,
    option: string | undefined,
    flush: (state: GameState, order?: string[]) => void,
): string | null {
    const info = pending.bounceRedirectChoice
    if (!info) return "選択待ちが見つかりません"
    const markAsked = (): void => {
        for (const id of info.targetIds) {
            for (const p of PIDS) {
                const inst = findBattler(state.players[p], id)
                if (inst?.waiting?.kind === "return") inst.waiting.bounceRedirectAsked = true
            }
        }
    }
    if (option === undefined) {
        if (!pending.optional) return "選択してください"
        state.pendingChoice = null
        markAsked()
        flush(state, info.order)
        return null
    }
    const dest = destOfLabel(option)
    if (dest === null || !info.to.includes(dest)) return "選択できない候補です"
    state.pendingChoice = null
    markAsked()
    const source = findBattler(state.players[info.pid], info.sourceInstanceId) ?? findNexus(state.players[info.pid], info.sourceInstanceId) ?? null
    const srcCard = getCard(info.sourceCardId)
    if (info.cost !== undefined && !canPayResolve(state, info.pid, source, info.cost, source ? instColors(source) : srcCard.colors, srcCard.type)) {
        log(state, `${srcCard.name}：コストを支払えないため振り替えられなかった。`)
        flush(state, info.order)
        return null
    }
    for (const id of info.targetIds) {
        for (const p of PIDS) {
            const inst = findBattler(state.players[p], id)
            if (inst?.waiting?.kind === "return" && inst.waiting.to === "hand") {
                inst.waiting = { ...inst.waiting, to: dest, bounceRedirect: true, bounceOrderChooser: info.pid }
            }
        }
    }
    log(state, `${srcCard.name}：手札に戻るスピリットを${dest === "excluded" ? "ゲームから除外する" : `デッキの${dest === "deckTop" ? "上" : "下"}に`}振り替えた。`)
    if (info.cost !== undefined) {
        const payCost = info.cost.type === "moveSoulCore" ? { ...info.cost, asPayment: true as const } : info.cost
        resolveAction(state, info.pid, source, payCost)
    }
    if (state.pendingChoice && !state.winner) {
        queueBounceRedirectFlush(state, info.order)
        return null
    }
    flush(state, info.order)
    return null
}
