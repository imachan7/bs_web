// 「〜N体を指定する」だけ（選んだ個体を直前の対象に書き、後ろの効果は filter.lastTarget で使う）。
// 「指定する。それを回復させる。さらに〜なら、それをBP+N」のように、1つの指定に複数の効果をつなぐ書き方用
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, suspend } from "../GameState"
import { boardResistanceAgainst, effectiveBp, matchesTarget } from "../../../../shared/rules"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { pickEnemyCandidates, targetableSpirits } from "../targeting"
import { lastTargetsOf, recordTargets } from "../record"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { settleTargets } from "../designation"
import { pickWithinBudget } from "./budgetPick"

const designateHandler: ActionHandler<"designate"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const pid = action.side === "opponent" ? opp : owner
    const nexusAlso = action.side === "opponent" && action.nexus === "also"
    const filter = normalizeFilter(ctx, action)
    const chosen = action.chosen ?? []
    const finish = (ids: string[]): void => {
        recordTargets(state, action.add ? [...lastTargetsOf(state), ...ids] : ids)
        if (ids.length === 0) log(state, `${sourceName}：指定できる対象がいなかった。`)
        else {
            const f = state.players[pid].field
            const pool = nexusAlso ? [...f.spirits, ...f.ultimates, ...f.nexuses] : [...f.spirits, ...f.ultimates]
            log(state, `${sourceName}：${ids.map((id) => getCard(pool.find((s) => s.instanceId === id)!.cardId).name).join("、")}を指定した。`)
        }
    }
    if (filter === SELF_REQUIRED) {
        finish([])
        return
    }
    // 指定が決まった時点で付け替えを挟む。付け替えた後の1体を直前の対象に書く（後続の「そのスピリット」はそちらを指す）
    const settleAndFinish = (ids: string[], pool: string[]): void => {
        const settled = settleTargets(ctx, action, ids, [...ids, ...pool], attemptOf(ctx, "other", "targeted"))
        if (settled !== null) finish(settled)
    }
    const matches = (s: Parameters<typeof matchesTarget>[2]): boolean => !chosen.includes(s.instanceId) && matchesTarget(state, pid, s, filter, self?.instanceId)
    // 相手のスピリットは装甲などの「指定されない」を通す（自分のスピリットには働かない）。nexus:"also" は通常ネクサスだけを含める（創界神・創界石は除く）
    const nexusCandidates = nexusAlso
        ? state.players[opp].field.nexuses.filter(
              (n) =>
                  !chosen.includes(n.instanceId) &&
                  canBeTargeted(state, n) &&
                  boardResistanceAgainst(state, opp, n, attemptOf(ctx, "other", "targeted")) === null &&
                  (filter === undefined || matchesTarget(state, opp, n, filter, self?.instanceId)),
          )
        : []
    const candidates = [
        ...(action.side === "opponent" ? pickEnemyCandidates(state, opp, owner, Infinity, matches, srcColors, srcType, "other", filter) : targetableSpirits(state, owner, matches, filter)),
        ...nexusCandidates,
    ]
    // budget：合計の上限まで好きなだけ（選び方は exhaust の budget と同じ）。重さは選ぶ時点の値
    if (action.budget !== undefined) {
        const byCost = action.budget.by === "cost"
        const picked = pickWithinBudget(ctx, action.choosing === true, chosen, {
            budget: action.budget.amount,
            unitLabel: byCost ? "コスト" : "BP",
            verb: "指定する",
            noneLabel: "指定しない",
            what: "対象",
            weightOf: (s) => (byCost ? getCard(s.cardId).cost : effectiveBp(state, pid, s)),
            // 選んだものも候補に残す（もう一度押すと外れる）
            candidates: () => {
                const any = (s: Parameters<typeof matchesTarget>[2]): boolean => matchesTarget(state, pid, s, filter, self?.instanceId)
                return action.side === "opponent" ? pickEnemyCandidates(state, opp, owner, Infinity, any, srcColors, srcType, "other", filter) : targetableSpirits(state, owner, any, filter)
            },
            resume: (ids) => ({ ...action, choosing: true as const, chosen: ids }),
        })
        if (picked !== null) settleAndFinish(picked, [])
        return
    }
    const baseCount = action.count ?? 1
    const domainBonus = self
        ? state.timedEffects.reduce(
              (max, r) =>
                  r.target.kind === "instance" && r.target.instanceId === self.instanceId
                      ? Math.max(max, ...r.content.filter((c) => c.type === "grandwalkerDomainTargetCount").map((c) => c.count))
                      : max,
              0,
          )
        : 0
    const count = Math.max(baseCount, domainBonus)
    const upTo = action.upTo === true || (domainBonus > baseCount && chosen.length >= baseCount)
    if (action.picked?.settled === true) {
        settleAndFinish(action.picked.ids, candidates.map((s) => s.instanceId))
        return
    }
    // 選択の解決（awaiting が付いているときだけ targetInstanceId を選ばれた個体として読む。素の targetInstanceId は誘発のイベント対象）
    if (action.awaiting) {
        const { awaiting: _a, ...rest } = action
        const picked = targetInstanceId !== undefined && candidates.some((s) => s.instanceId === targetInstanceId) ? [...chosen, targetInstanceId] : chosen
        // スキップ（「まで」で選ばずに終えた）か、選び終えた
        if (picked.length === chosen.length || picked.length >= count) settleAndFinish(picked, candidates.map((s) => s.instanceId))
        else ctx.resolve({ ...rest, chosen: picked })
        return
    }
    if (chosen.length >= count || candidates.length === 0) {
        settleAndFinish(chosen, candidates.map((s) => s.instanceId))
        return
    }
    // 候補2体以上なら聞く。「まで」は1体でも聞く（選ばずに終えられる）
    if (state.interactiveTargets && (candidates.length >= 2 || upTo)) {
        const what = nexusAlso ? "スピリット/ネクサス" : "スピリット"
        const unit = nexusAlso ? "つ目" : "体目"
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：指定する${what}を選んでください（${chosen.length + 1}/${count}${unit}${upTo ? "。選ばずに終えることもできる" : ""}）`,
            candidates: candidates.map((s) => s.instanceId),
            optional: upTo,
            ...(upTo ? { resolveOnSkip: true } : {}),
            action: { ...action, chosen, awaiting: true },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    // 非対話と選ぶ余地が無いとき：実効BPの高い順（ネクサスはスピリットの後ろ）
    const scoreOf = (c: (typeof candidates)[number]): number => (getCard(c.cardId).type === "nexus" ? -1 : effectiveBp(state, pid, c))
    const ordered = [...candidates].sort((a, b) => scoreOf(b) - scoreOf(a))
    settleAndFinish([...chosen, ...ordered.slice(0, count - chosen.length).map((s) => s.instanceId)], candidates.map((s) => s.instanceId))
}

const handlers = {
    designate: designateHandler,
} satisfies Partial<ActionRegistry>

export default handlers
