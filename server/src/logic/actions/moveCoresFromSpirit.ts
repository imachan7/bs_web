// 指定したスピリット1体のコアを上限つきで同じフィールドの他のスピリットへ1個ずつ分けて移す（F22。BSC22-129 チェンジングコア）
// 対話順：①対象スピリット選択 → ②発動者が移す個数（0〜上限）を選ぶ → ③持ち主に[ソウルコア]確認 → ④発動者が1個ずつ置き先を選ぶ
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId } from "../../type"
import { getCard, log, opponentOf } from "../GameState"
import { coreRemovalAllowed, coreRemovalCapacity } from "../coreGate"
import { redirectReentryId, settleOne } from "../designation"
import { moveSoulCore, normalCoresOn, soulCoreInclusionDecision, soulCoreOnInstance, stampSoulCorePlaced, wouldDeplete } from "../soulCore"
import { fireSoulCorePlaced } from "../soulCorePlaced"
import {
    checkExhaustOnCoreChange,
    destroySpirit,
    findSpiritAny,
    gateTargetedApply,
    notifySpiritCoresRemovedByOpponent,
    pickAnySideByBp,
    pickAnySideCandidates,
    pickEnemyByBp,
    pickEnemyCandidates,
    recordCorePlaced,
    requestChoice,
} from "../EffectModules"
import { coreIntakeRefused } from "../../../../shared/rules"
import { targetableSpirits } from "../targeting"
import { attemptOf } from "./filter"

function otherSpiritsForDest(state: GameState, pid: PlayerId, excludeId: string, selfInstanceId: string | undefined): CardInstance[] {
    return targetableSpirits(state, pid, (s) => s.instanceId !== excludeId && !coreIntakeRefused(s, selfInstanceId))
}

function ownerOfSpirit(state: GameState, inst: CardInstance): PlayerId {
    return state.players.p1.field.spirits.includes(inst) ? "p1" : "p2"
}

// pay の成立判定用：移し元の候補のうち、必要個数のコアを動かせ、かつ同じフィールドに他の移し先スピリットがいるものが1体以上あるか（N2・BSC21-005）
export function moveCoresFromSpiritPayable(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "moveCoresFromSpirit" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): boolean {
    const opp = opponentOf(owner)
    const pool = action.anySide
        ? pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType, "coreRemove")
        : pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "coreRemove")
    const need = action.exactCount ? action.maxCount : 1
    return pool.some((s) => {
        const pid = action.anySide ? ownerOfSpirit(state, s) : opp
        if (otherSpiritsForDest(state, pid, s.instanceId, self?.instanceId).length === 0) return false
        const allowed = Math.min(
            action.maxCount,
            s.cores,
            coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: s.cores, cause: "effect", actorPid: owner, sourceType: srcType }),
        )
        return allowed >= need
    })
}

const moveCoresFromSpiritHandler: ActionHandler<"moveCoresFromSpirit"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenOption } = ctx
    let sourceId = action.sourceId
    let pid: PlayerId
    let inst: CardInstance

    // ① 対象スピリット1体の確定
    if (sourceId === undefined) {
        const reentry = redirectReentryId(action)
        const basePool = action.anySide
            ? pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType, "coreRemove")
            : pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "coreRemove")
        const pool = action.exactCount
            ? basePool.filter((s) => {
                  const sPid = action.anySide ? ownerOfSpirit(state, s) : opp
                  if (otherSpiritsForDest(state, sPid, s.instanceId, self?.instanceId).length === 0) return false
                  const allowed = Math.min(
                      action.maxCount,
                      s.cores,
                      coreRemovalAllowed(state, { ownerPid: sPid, target: s, amount: s.cores, cause: "effect", actorPid: owner, sourceType: srcType }),
                  )
                  return allowed >= action.maxCount
              })
            : basePool
        if (pool.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        const pickedId = reentry ?? targetInstanceId
        let found: { pid: PlayerId; inst: CardInstance } | null = null
        if (pickedId !== undefined) {
            found = findSpiritAny(state, pickedId)
        } else if (state.interactiveTargets && pool.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを移すスピリットを選んでください`,
                pool.map((s) => s.instanceId),
                false,
                action,
                self,
            )
            return
        } else if (action.exactCount) {
            const first = pool[0]!
            found = { pid: action.anySide ? ownerOfSpirit(state, first) : opp, inst: first }
        } else if (action.anySide) {
            found = pickAnySideByBp(state, owner, opp, Infinity, () => true, srcColors, srcType, "coreRemove", true)
        } else {
            const t = pickEnemyByBp(state, opp, owner, Infinity, undefined, srcColors, srcType, "coreRemove")
            found = t ? { pid: opp, inst: t } : null
        }
        if (!found) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        pid = found.pid
        inst = found.inst
        if (pid !== owner) {
            const to = settleOne(ctx, action, inst, pool.map((s) => s.instanceId), attemptOf(ctx, "coreRemove", "targeted"))
            if (to === null) return
            inst = to
            const resisted = gateTargetedApply(state, pid, inst, attemptOf(ctx, "coreRemove", "targeted"), action, self, sourceName)
            if (resisted === "asked") return
            if (resisted) {
                log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                return
            }
        }
        sourceId = inst.instanceId
    } else {
        const found = findSpiritAny(state, sourceId)
        if (!found) {
            log(state, `${sourceName}：指定したスピリットがいなかった。`)
            return
        }
        pid = found.pid
        inst = found.inst
    }

    const player = state.players[pid]
    const destCandidates = (): CardInstance[] =>
        player.field.spirits.filter(
            (s) => s.instanceId !== inst.instanceId && s.waiting === undefined && !coreIntakeRefused(s, self?.instanceId),
        )

    if (destCandidates().length === 0) {
        log(state, `${sourceName}：同じフィールドに移し先がいなかった。`)
        return
    }

    // ② 移す個数（0〜上限。exactCount 時はちょうど maxCount 個）の確定
    let plannedCount = action.plannedCount
    if (plannedCount === undefined) {
        const allowed = Math.min(
            action.maxCount,
            inst.cores,
            coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "effect", actorPid: owner, sourceType: srcType }),
        )
        if (action.exactCount) {
            if (allowed < action.maxCount) {
                log(state, `${sourceName}：${getCard(inst.cardId).name}のコアは動かせない。`)
                return
            }
            plannedCount = action.maxCount
        } else {
            if (allowed <= 0) {
                log(state, `${sourceName}：${getCard(inst.cardId).name}のコアは動かせない。`)
                return
            }
            if (state.interactiveTargets) {
                if (chosenOption !== undefined && action.soulChoiceTarget === undefined) {
                    const m = /^(\d+)個/.exec(chosenOption)
                    plannedCount = m ? Math.min(allowed, Number(m[1])) : 0
                } else {
                    const options = Array.from({ length: allowed + 1 }, (_, i) => (i === 0 ? "0個（移さない）" : `${i}個`))
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${getCard(inst.cardId).name}から移すコアの個数を選んでください`,
                        [],
                        false,
                        { ...action, sourceId },
                        self,
                        "option",
                        options,
                    )
                    return
                }
            } else {
                plannedCount = allowed
            }
        }
    }

    if (plannedCount <= 0) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}のコアを移さなかった。`)
        return
    }

    // ③ 持ち主への[ソウルコア]確認（soulCoreInclusionDecision をそのまま呼ぶ）
    let includeSoul = action.includeSoul
    if (includeSoul === undefined) {
        const cap = coreRemovalCapacity(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "effect", actorPid: owner, sourceType: srcType })
        if (!cap.soul) {
            includeSoul = false
        } else if (plannedCount > cap.normal) {
            includeSoul = true
        } else {
            const dec = soulCoreInclusionDecision(
                state,
                owner,
                pid,
                { kind: "instance", inst },
                "reserve",
                { ...action, sourceId, plannedCount },
                self,
                sourceName,
                action.soulChoiceTarget === inst.instanceId ? chosenOption : undefined,
            )
            if (dec === "asked") return
            includeSoul = dec
        }
    }

    // ④ 1個ずつ置き先を選んで移す（Q26147：別々のスピリットへ分けてもよい）
    let movedSoFar = action.movedSoFar ?? 0
    let soulMoved = action.soulMoved === true
    let nextDestId = action.plannedCount !== undefined && action.includeSoul !== undefined ? targetInstanceId : undefined

    while (movedSoFar < plannedCount) {
        const dests = destCandidates()
        if (dests.length === 0) break
        const moveSoulNow = includeSoul && !soulMoved && soulCoreOnInstance(player, inst.instanceId)
        let dest: CardInstance | undefined
        if (nextDestId !== undefined) {
            dest = dests.find((s) => s.instanceId === nextDestId)
            nextDestId = undefined
        }
        if (!dest) {
            if (state.interactiveTargets && dests.length >= 2) {
                const { soulChoiceTarget: _sc, ...clean } = action
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${moveSoulNow ? "[ソウルコア]" : "コア"}を置くスピリットを選んでください（${movedSoFar + 1}/${plannedCount}個目）`,
                    dests.map((s) => s.instanceId),
                    false,
                    {
                        ...clean,
                        sourceId,
                        plannedCount,
                        includeSoul,
                        ...(soulMoved ? { soulMoved: true as const } : {}),
                        movedSoFar,
                    },
                    self,
                )
                return
            }
            dest = dests[0]!
        }
        if (moveSoulNow) {
            moveSoulCore(player, { zone: "instance", instanceId: dest.instanceId })
            stampSoulCorePlaced(dest)
            fireSoulCorePlaced(state, pid, { zone: "instance", instanceId: dest.instanceId }, {
                by: "effect",
                effectPid: owner,
                ...(srcType !== undefined ? { effectType: srcType } : {}),
                ...(self ? { effectInstanceId: self.instanceId } : {}),
            })
            recordCorePlaced(state, dest, owner === pid)
            soulMoved = true
        } else {
            if (inst.cores <= 0) break
            inst.cores -= 1
            dest.cores += 1
            recordCorePlaced(state, dest, owner === pid)
        }
        checkExhaustOnCoreChange(state, pid, inst, { viaEffect: true, isRemoval: true })
        movedSoFar++
    }

    if (movedSoFar > 0) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}のコア${movedSoFar}個を同じフィールドの他のスピリットに移した。`)
        // Q26146：コアを0個にされたスピリットは消滅する
        if (wouldDeplete(state, pid, inst)) {
            destroySpirit(state, pid, inst.instanceId, "deplete", undefined, soulMoved ? { soulCoreAtLeave: true } : undefined)
        }
        if (pid !== owner) {
            notifySpiritCoresRemovedByOpponent(state, pid, 1, movedSoFar)
        }
    }
}

const handlers = {
    moveCoresFromSpirit: moveCoresFromSpiritHandler,
} satisfies Partial<ActionRegistry>

export default handlers
