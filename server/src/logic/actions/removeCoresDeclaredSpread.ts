// 配分を宣言してから場の分だけ付け替え（影武者等）を挟み、トラッシュ／リザーブの分はそのまま解決する spread 経路（Q19433）
import type { VanishPayAnswer } from "../state/vanishSave"
import type { ActionCtx } from "./types"
import type { CardInstance, EffectAction, PendingChoice, PlayerId, ResolvedTargetFilter } from "../../type"
import { coreZoneChoiceId, matchesTarget, battlers } from "../../../../shared/rules"
import { battlerFilterForCores, fieldCandidates } from "../../../../shared/rules/targetFilter"
import { findSpiritAny, requestChoice } from "../EffectModules"
import { settleTargets } from "../designation"
import { attemptOf } from "./filter"
import { askCoreRemoveRedirect } from "../coreRemoveRedirect"

type RemoveCoresAction = Extract<EffectAction, { type: "removeCores" }>
type Dest = "reserve" | "trash" | "void" | "life"
type Zone = "spirit" | "nexus" | "grandwalker" | "field" | "reserve" | "trash" | "life"

export interface DeclaredSpreadSource {
    pid: PlayerId
    kind: Zone
    inst?: CardInstance
}

export interface DeclaredSpreadOps {
    pids: PlayerId[]
    drainPid: PlayerId | undefined
    chooserPid: PlayerId
    hurting: boolean
    from: Zone[]
    to: Dest
    filter: ResolvedTargetFilter
    totalWanted: number
    spreadCandidates: () => DeclaredSpreadSource[]
    removableOf: (c: DeclaredSpreadSource) => number
    sourceIdOf: (c: DeclaredSpreadSource) => string
    pickAutoSource: (candidates: DeclaredSpreadSource[], hurting: boolean) => DeclaredSpreadSource
    continueWith: (action: RemoveCoresAction) => RemoveCoresAction
    takeFromZone: (pid: PlayerId, kind: "reserve" | "trash", amount: number, to: Dest, includeSoul: boolean) => number
    applyToIndividual: (pid: PlayerId, inst: CardInstance, amount: number, to: Dest, includeSoul: boolean, floorPayAnswer: boolean | undefined, vanishPayAnswer: VanishPayAnswer | undefined) => void
    floorPayFor: (resume: RemoveCoresAction, pid: PlayerId, inst: CardInstance, amount: number) => boolean | "asked"
    vanishPayFor: (resume: RemoveCoresAction, pid: PlayerId, inst: CardInstance, amount: number) => VanishPayAnswer | undefined | "asked"
    soulFor: (resume: RemoveCoresAction, pid: PlayerId, inst: CardInstance, to: Dest, amount: number) => boolean | "asked"
    soulForZone: (resume: RemoveCoresAction, pid: PlayerId, kind: "reserve" | "trash", choiceId: string, to: Dest, amount: number) => boolean | "asked"
    takesNexus: boolean
    // 第3段（適用）の直前に1回だけ呼ぶ。配分宣言と同時解決する支払い（C-19 repeatByGrandwalkerPay）の計画収集と適用に使う。
    // "asked"＝選択待ちを立てたので抜ける（再入でまた呼ばれる。済んだ分は action の印で二重にしないこと）
    beforeApply?: (action: RemoveCoresAction) => RemoveCoresAction | "asked"
}

function parseCoreZoneChoiceId(id: string): { zone: "reserve" | "trash"; pid: PlayerId } | null {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (id === coreZoneChoiceId("reserve", pid)) return { zone: "reserve", pid }
        if (id === coreZoneChoiceId("trash", pid)) return { zone: "trash", pid }
    }
    return null
}

// 付け替え先がソウルコアのみで取り除ける通常コアが0個でも、対象条件自体は満たす（Q19433）
function allMatchingFieldIds(ctx: ActionCtx, ops: DeclaredSpreadOps): string[] {
    const { state, self } = ctx
    const ids: string[] = []
    for (const pid of ops.pids) {
        const player = state.players[pid]
        if (ops.from.includes("field") || ops.from.includes("spirit")) {
            const list = ops.from.includes("field") ? battlers(player) : fieldCandidates(player, ops.filter)
            for (const s of list) {
                if (matchesTarget(state, pid, s, battlerFilterForCores(ops.from, ops.filter), self?.instanceId)) ids.push(s.instanceId)
            }
        }
        if (ops.takesNexus) {
            for (const n of player.field.nexuses) {
                if (matchesTarget(state, pid, n, ops.filter, self?.instanceId)) ids.push(n.instanceId)
            }
        }
    }
    return ids
}

export function resolveDeclaredSpread(ctx: ActionCtx, action0: RemoveCoresAction, ops: DeclaredSpreadOps): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    let action = action0

    // 第1段：配分の宣言（コアはまだ動かさず spreadPlan に貯める）
    if (action.spreadExec === undefined && action.picked === undefined) {
        const plan: Record<string, number> = { ...(action.spreadPlan ?? {}) }
        if (action.spreadRemaining !== undefined && targetInstanceId !== undefined) {
            plan[targetInstanceId] = (plan[targetInstanceId] ?? 0) + 1
        }
        const allocated = Object.values(plan).reduce((n, v) => n + v, 0)
        let left = Number.isFinite(ops.totalWanted) ? Math.max(ops.totalWanted - allocated, 0) : ops.totalWanted
        const bodyCap = action.targets

        while (!state.winner && left > 0) {
            const usedBodies = Object.entries(plan)
                .filter(([id, n]) => n > 0 && parseCoreZoneChoiceId(id) === null)
                .map(([id]) => id)
            const capReached = bodyCap !== undefined && usedBodies.length >= bodyCap
            const availableOf = (c: DeclaredSpreadSource): number => Math.max(ops.removableOf(c) - (plan[ops.sourceIdOf(c)] ?? 0), 0)
            const candidates = ops
                .spreadCandidates()
                .filter((c) => availableOf(c) > 0 && (!capReached || c.kind !== "spirit" || usedBodies.includes(c.inst!.instanceId)))
            if (candidates.length === 0) break

            if (state.interactiveTargets && candidates.length > 1) {
                const nonSpiritTotal = candidates.filter((c) => c.kind !== "spirit").reduce((n, c) => n + availableOf(c), 0)
                const spiritRemovable = candidates
                    .filter((c) => c.kind === "spirit")
                    .map((c) => ({ used: usedBodies.includes(c.inst!.instanceId), n: availableOf(c) }))
                const newBodySlots = bodyCap === undefined ? Number.POSITIVE_INFINITY : Math.max(bodyCap - usedBodies.length, 0)
                const spiritTotal =
                    spiritRemovable.filter((x) => x.used).reduce((n, x) => n + x.n, 0) +
                    spiritRemovable
                        .filter((x) => !x.used)
                        .map((x) => x.n)
                        .sort((a, b) => b - a)
                        .slice(0, newBodySlots)
                        .reduce((n, x) => n + x, 0)
                const shownLeft = Number.isFinite(left) ? Math.min(left, nonSpiritTotal + spiritTotal) : left
                const spreadView: Partial<PendingChoice> =
                    ops.totalWanted === 1
                        ? {}
                        : {
                              coreSpread: {
                                  total: Number.isFinite(ops.totalWanted) ? ops.totalWanted : null,
                                  remaining: Number.isFinite(shownLeft) ? shownLeft : null,
                                  to: ops.to,
                                  picked: Object.entries(plan)
                                      .filter(([, n]) => n > 0)
                                      .map(([id, count]) => ({ id, count })),
                                  caps: candidates.map((c) => ({
                                      id: ops.sourceIdOf(c),
                                      max: availableOf(c),
                                      ...(c.kind === "spirit" ? { spirit: true as const } : {}),
                                      ...(c.kind === "spirit" && usedBodies.includes(c.inst!.instanceId) ? { used: true as const } : {}),
                                  })),
                                  newBodyLimit: Number.isFinite(newBodySlots) ? newBodySlots : null,
                              },
                          }
                requestChoice(
                    state,
                    owner,
                    `${sourceName}のコア除去：コアを取り除く場所を選んでください${Number.isFinite(shownLeft) ? `（あと${String(shownLeft)}個）` : ""}`,
                    candidates.map(ops.sourceIdOf),
                    false,
                    ops.continueWith({ ...action, spreadPlan: plan, spreadRemaining: left }),
                    self,
                    "target",
                    undefined,
                    ops.chooserPid !== owner ? ops.chooserPid : undefined,
                    undefined,
                    spreadView,
                )
                return
            }

            const oppSide = candidates.filter((c) => c.pid !== ops.chooserPid)
            const picked = candidates.length === 1
                ? candidates[0]!
                : ops.pickAutoSource(ops.drainPid === undefined && oppSide.length > 0 ? oppSide : candidates, ops.hurting)
            const id = ops.sourceIdOf(picked)
            plan[id] = (plan[id] ?? 0) + 1
            left -= 1
        }
        action = { ...action, spreadPlan: plan }
    }

    // 第2段：場の分だけ付け替え確認を挟み、実行一覧（spreadExec）を確定する
    if (action.spreadExec === undefined) {
        const plan = action.spreadPlan ?? {}
        const fieldDeclaredIds = Object.keys(plan).filter((id) => parseCoreZoneChoiceId(id) === null && (plan[id] ?? 0) > 0)
        const fieldDeclaredCount = fieldDeclaredIds.reduce((n, id) => n + (plan[id] ?? 0), 0)
        const nonFieldEntries = Object.entries(plan)
            .filter(([id, n]) => parseCoreZoneChoiceId(id) !== null && n > 0)
            .map(([id, count]) => ({ id, count }))

        const execList: { id: string; count: number }[] = []
        if (fieldDeclaredIds.length > 0) {
            // BS47-033（F47-4）：配分宣言で剣獣に割り当てられたら、場の分の配分を指定し直せる
            if (!(action.coreRedirect !== undefined && "offered" in action.coreRedirect)) {
                const allocation = fieldDeclaredIds.flatMap((id) => Array.from({ length: plan[id]! }, () => id))
                if (askCoreRemoveRedirect(ctx, action, "spread", fieldDeclaredIds, allMatchingFieldIds(ctx, ops), allocation)) return
            }
            const settled = settleTargets(
                ctx,
                action,
                fieldDeclaredIds,
                allMatchingFieldIds(ctx, ops),
                attemptOf(ctx, "coreRemove", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined),
            )
            if (settled === null) return
            const redirected =
                action.picked?.redirectedTo !== undefined ||
                (settled.length === 1 && !(fieldDeclaredIds.length === 1 && fieldDeclaredIds[0] === settled[0]))
            if (redirected) {
                if (settled.length > 0) execList.push({ id: settled[0]!, count: fieldDeclaredCount })
            } else {
                for (const id of fieldDeclaredIds) execList.push({ id, count: plan[id]! })
            }
            action = { ...action, spreadExec: [...execList, ...nonFieldEntries], picked: { ids: settled, passed: settled, failed: [] } }
        } else {
            action = { ...action, spreadExec: nonFieldEntries }
        }
    }

    // 第3段：確定した実行一覧を順に適用する
    if (ops.beforeApply !== undefined) {
        const prepared = ops.beforeApply(action)
        if (prepared === "asked") return
        action = prepared
    }
    const execList = action.spreadExec ?? []
    for (let i = 0; i < execList.length; i++) {
        if (state.winner) return
        const entry = execList[i]!
        const zoneInfo = parseCoreZoneChoiceId(entry.id)
        if (zoneInfo !== null) {
            const resumeAction: RemoveCoresAction = { ...action, spreadExec: execList.slice(i) }
            const soul = ops.soulForZone(resumeAction, zoneInfo.pid, zoneInfo.zone, entry.id, ops.to, entry.count)
            if (soul === "asked") return
            ops.takeFromZone(zoneInfo.pid, zoneInfo.zone, entry.count, ops.to, soul)
            continue
        }
        const found = findSpiritAny(state, entry.id)
        if (found) {
            const resumeAction: RemoveCoresAction = { ...action, spreadExec: execList.slice(i) }
            const floorPay = ops.floorPayFor(resumeAction, found.pid, found.inst, entry.count)
            if (floorPay === "asked") return
            const vanishPay = floorPay !== true ? ops.vanishPayFor(resumeAction, found.pid, found.inst, entry.count) : undefined
            if (vanishPay === "asked") return
            const soul = ops.soulFor(resumeAction, found.pid, found.inst, ops.to, entry.count)
            if (soul === "asked") return
            ops.applyToIndividual(found.pid, found.inst, entry.count, ops.to, soul, floorPay === true, vanishPay)
            continue
        }
        for (const pid of ops.pids) {
            const nx = state.players[pid].field.nexuses.find((n) => n.instanceId === entry.id)
            if (nx) {
                const resumeAction: RemoveCoresAction = { ...action, spreadExec: execList.slice(i) }
                const soul = ops.soulFor(resumeAction, pid, nx, ops.to, entry.count)
                if (soul === "asked") return
                ops.applyToIndividual(pid, nx, entry.count, ops.to, soul, undefined, undefined)
                break
            }
        }
    }
}
