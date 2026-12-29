// ブレイヴの破壊・分離の耐性（2026-11-13 ユーザー裁定。#491）。
// 対象は合体スピリット（ホスト）なので、ホストの装甲・完全耐性・対象不可が効く。ブレイヴ自身の耐性も効く。
// ホストは破壊されないので、ホストは op:"other" で見る（ホストの「破壊されない」は効かない）

import type { CardInstance, EffectAction, PlayerId, ResolvedTargetFilter } from "../type"
import type { ActionCtx } from "./actions/types"
import { attemptOf } from "./actions/filter"
import { gateTargetedApply, isResisted } from "./EffectModules"
import { getCard, log } from "./GameState"
import { targetableSpirits } from "./targeting"
import { bravesOf, matchesTarget, type Pierce } from "../../../shared/rules"
import { canBeTargeted } from "../../../shared/rules/waiting"

type BraveOp = "destroy" | "bounce" | "other"
type Scope = "targeted" | "area"
type BraveProbeCtx = Pick<ActionCtx, "state" | "owner" | "opp" | "self" | "srcColors" | "srcType">

// 候補を数える用（probing）：ホストが受けるなら、受けるブレイヴを返す。ホストが受けなければ空
export function affectableBraves(ctx: BraveProbeCtx, pid: PlayerId, host: CardInstance, op: BraveOp, scope: Scope, braves = bravesOf(ctx.state.players[pid], host), pierce?: Pierce): CardInstance[] {
    const { state } = ctx
    const extra = pierce !== undefined ? { pierce } : undefined
    if (isResisted(state, pid, host, { ...attemptOf(ctx as ActionCtx, "other", scope, extra), probing: true })) return []
    return braves.filter((b) => !isResisted(state, pid, b, { ...attemptOf(ctx as ActionCtx, op, scope, extra), probing: true }))
}

// 相手の合体スピリット（ホストがスピリット）1体について、破壊できるブレイヴの一覧
// pid＝ホストの持ち主。省略時は ctx.opp（side:"both" のときだけ指定する）
export function destroyableBravesOfHost(ctx: BraveProbeCtx, host: CardInstance, scope: Scope, braveFilter?: ResolvedTargetFilter, pid: PlayerId = ctx.opp): CardInstance[] {
    const { state, self } = ctx
    const braves = bravesOf(state.players[pid], host).filter((b) => braveFilter === undefined || matchesTarget(state, pid, b, braveFilter, self?.instanceId))
    return affectableBraves(ctx, pid, host, "destroy", scope, braves)
}

// 相手の合体スピリット／創界神ネクサスのうち、破壊できるブレイヴを1つ以上持つホストの一覧
export function destroyBraveHostCandidates(ctx: BraveProbeCtx, scope: Scope, braveFilter?: ResolvedTargetFilter, pid: PlayerId = ctx.opp, hostKinds?: ("spirit" | "ultimate" | "grandwalker")[]): CardInstance[] {
    const battlerKinds = hostKinds?.filter((k): k is "spirit" | "ultimate" => k !== "grandwalker")
    const out =
        hostKinds !== undefined && battlerKinds!.length === 0
            ? []
            : targetableSpirits(ctx.state, pid, (host) => destroyableBravesOfHost(ctx, host, scope, braveFilter, pid).length > 0, battlerKinds ? { kinds: battlerKinds } : undefined)
    if (hostKinds?.includes("grandwalker")) {
        const seen = new Set(out.map((h) => h.instanceId))
        for (const gw of ctx.state.players[pid].field.grandwalkers) {
            if (seen.has(gw.instanceId) || !canBeTargeted(ctx.state, gw)) continue
            if (destroyableBravesOfHost(ctx, gw, scope, braveFilter, pid).length > 0) out.push(gw)
        }
    }
    return out
}

// 実際に適用する前の関所：ホスト→ブレイヴの順に耐性を通し、受けるブレイヴを返す。
// 手札を払って受けない確認（円卓など）を出したら null（resume から再開する）
export function gateBraveTargets(ctx: ActionCtx, pid: PlayerId, host: CardInstance, braves: CardInstance[], op: BraveOp, scope: Scope, resume: EffectAction, pierce?: Pierce): CardInstance[] | null {
    const { state, self, sourceName } = ctx
    const extra = pierce !== undefined ? { pierce } : undefined
    const hostGate = gateTargetedApply(state, pid, host, attemptOf(ctx, "other", scope, extra), resume, self, sourceName)
    if (hostGate === "asked") return null
    if (hostGate) {
        log(state, `${getCard(host.cardId).name}は${sourceName}の効果を受けなかった（${hostGate.label}）。`)
        return []
    }
    const passed: CardInstance[] = []
    for (const brave of braves) {
        const r = gateTargetedApply(state, pid, brave, attemptOf(ctx, op, scope, extra), resume, self, sourceName)
        if (r === "asked") return null
        if (r) log(state, `${getCard(brave.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`)
        else passed.push(brave)
    }
    return passed
}
