// [ソウルコア]を移す効果アクション moveSoulCore（docs/design/SOULCORE.md §8.1 部品 D）。
// from（省略＝どこにあっても）→ to（リザーブ／トラッシュ／自分のスピリット・ネクサス1体）。
// pay の cost にも書ける（「コア2個か、ソウルコア1個」は chooseOne で並べる）。
// 位置を書き換えるのは soulCore.ts の moveSoulCore だけ。個体へ置いたときは
// soulCorePlaced の出来事（部品 G）とコア増加の誘発を通し、個体から取ったときは
// コア減少の誘発と、維持コアを下回ったときの消滅を通す。
import type { ActionRegistry, ActionHandler } from "./types"
import type { CardInstance, GameState, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../type"
import { findBattler, findNexus, findSpirit, getCard, log } from "../GameState"
import { matchesTarget } from "../../../../shared/rules"
import { requestChoice } from "../targeting"
import { checkExhaustOnCoreChange } from "../state/exhaust"
import { moveSoulCoreAllowed, wouldDeplete } from "../soulCore"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { destroySpirit } from "../removal"

// fromFilter 指定時、[ソウルコア]が載っている場の個体が条件を満たすかを見る（ULTIMATE_PLAN B1: kinds 未指定はスピリットのみ）
export function moveSoulCoreFromFilterOk(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    fromFilter: TargetFilter | undefined,
): boolean {
    if (!fromFilter) return true
    const player = state.players[owner]
    const soul = player.soulCore
    if (soul === null || soul.zone !== "instance") return false
    const resolved = fromFilter as unknown as ResolvedTargetFilter
    const pool: CardInstance[] = [
        ...player.field.spirits,
        ...(resolved.kinds?.includes("ultimate") ? player.field.ultimates : []),
    ]
    const fromInst = pool.find((inst) => inst.instanceId === soul.instanceId)
    if (!fromInst) return false
    return matchesTarget(state, owner, fromInst, resolved, self?.instanceId)
}

const moveSoulCoreHandler: ActionHandler<"moveSoulCore"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    // 置かれた原因（部品 G）。pay の cost として払うときは asPayment（トラッシュ行きでは出来事を出さない）
    const cause = {
        by: "effect" as const,
        ...(action.asPayment === true ? { asPayment: true as const } : {}),
        effectPid: owner,
        ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}),
        ...(ctx.srcInstanceId !== undefined ? { effectInstanceId: ctx.srcInstanceId } : {}),
    }
    const player = state.players[owner]
    const soul = player.soulCore
    if (!moveSoulCoreAllowed(soul, action.from, action.to, self?.instanceId, self) || !moveSoulCoreFromFilterOk(state, owner, self, action.fromFilter)) {
        log(state, `${sourceName}：移せる[ソウルコア]がなかった。`)
        return
    }
    const fromInst =
        soul!.zone === "instance" ? (findBattler(player, soul!.instanceId) ?? findNexus(player, soul!.instanceId)) : undefined
    const afterLeave = (): void => {
        if (!fromInst) return
        checkExhaustOnCoreChange(state, owner, fromInst, { viaEffect: true, isRemoval: true })
        if (findSpirit(player, fromInst.instanceId) && wouldDeplete(state, owner, fromInst)) {
            destroySpirit(state, owner, fromInst.instanceId, "deplete")
        }
    }
    if (action.to !== "instance") {
        moveSoulCoreWithTrigger(state, owner, { zone: action.to }, cause)
        log(state, `${sourceName}：[ソウルコア]を${action.to === "trash" ? "トラッシュ" : "リザーブ"}に置いた。`)
        afterLeave()
        return
    }
    // 行き先: target:"self"＝効果発生源自身。それ以外は filter に合う自分のスピリット/ネクサス1体。
    // 既に[ソウルコア]が載っている個体は行き先にならない（移動にならないため）
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const ownInstances: CardInstance[] = [...player.field.spirits, ...player.field.nexuses]
    const candidates: CardInstance[] = (
        action.target === "self" ? (self ? [self] : []) : ownInstances.filter((inst) => matchesTarget(state, owner, inst, filter, self?.instanceId))
    ).filter((inst) => !(soul!.zone === "instance" && soul!.instanceId === inst.instanceId))
    if (candidates.length === 0) {
        log(state, `${sourceName}：[ソウルコア]を置く対象がいなかった。`)
        return
    }
    let chosen: CardInstance | undefined
    if (action.target === "self") {
        chosen = candidates[0]
    } else if (targetInstanceId !== undefined) {
        chosen = candidates.find((inst) => inst.instanceId === targetInstanceId)
    } else if (state.interactiveTargets && candidates.length >= 2) {
        // 複数候補なら選ばせる（選択の再入は targetInstanceId で戻る）
        requestChoice(state, owner, `${sourceName}：[ソウルコア]を置く対象を選んでください`, candidates.map((c) => c.instanceId), false, action, self)
        return
    } else {
        chosen = candidates[0]
    }
    if (!chosen) {
        log(state, `${sourceName}：[ソウルコア]を置く対象がいなかった。`)
        return
    }
    moveSoulCoreWithTrigger(state, owner, { zone: "instance", instanceId: chosen.instanceId }, cause)
    log(state, `${sourceName}：${getCard(chosen.cardId).name}に[ソウルコア]を置いた。`)
    // [ソウルコア]もコアとして置かれたため、コア増加の誘発（夢魔の寝所）を通す
    checkExhaustOnCoreChange(state, owner, chosen)
    afterLeave()
}

const handlers = { moveSoulCore: moveSoulCoreHandler } satisfies Partial<ActionRegistry>

export default handlers
