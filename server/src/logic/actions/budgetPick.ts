// 「BP／コスト合計○○まで好きなだけ」の選び方（exhaust と designate の budget 軸が共有する）。
// 1体ずつ押して選び（もう一度押すと外れる）、残り予算を超える候補は外す。非対話は重いものから貪欲
import type { CardInstance, EffectAction } from "../../type"
import type { ActionCtx } from "./types"
import { suspend } from "../GameState"

export type BudgetPick = {
    budget: number
    unitLabel: string // 「BP」「コスト」
    verb: string // 「疲労させる」「指定する」
    noneLabel: string // 1体も選ばずに終えるボタン（「疲労させない」「指定しない」）
    what: string // 候補の呼び方（「スピリット」「スピリット/アルティメット」）
    weightOf: (s: CardInstance) => number
    candidates: () => CardInstance[] // 選べる個体すべて（予算は見ない）
    prefer?: (cands: CardInstance[]) => CardInstance[] // 非対話で先に選ぶ候補（空なら全体から）
    resume: (chosen: string[]) => EffectAction // 選び途中の action（choosing と chosenIds を載せる）
}

// 選び終えたら選んだ id、選択待ちで止めたら null を返す
export function pickWithinBudget(ctx: ActionCtx, choosing: boolean, chosenIds: string[], spec: BudgetPick): string[] | null {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const all = spec.candidates()
    const byId = (id: string): CardInstance | undefined => all.find((s) => s.instanceId === id)
    let chosen = [...chosenIds]
    if (state.interactiveTargets || choosing) {
        if (choosing && targetInstanceId !== undefined) {
            chosen = chosen.includes(targetInstanceId) ? chosen.filter((id) => id !== targetInstanceId) : [...chosen, targetInstanceId]
        }
        chosen = chosen.filter((id) => byId(id) !== undefined)
        const used = chosen.reduce((sum, id) => sum + spec.weightOf(byId(id)!), 0)
        if (!(choosing && targetInstanceId === undefined)) {
            const candidates = all.filter((s) => chosen.includes(s.instanceId) || spec.weightOf(s) <= spec.budget - used)
            if (candidates.length > 0) {
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：${spec.verb}${spec.what}を選んでください（選んだものをもう一度押すと外れます）`,
                    candidates: candidates.map((s) => s.instanceId),
                    selectedIds: chosen,
                    counter: { label: `${spec.unitLabel}合計`, current: used, max: spec.budget },
                    skipLabel: chosen.length > 0 ? `これで${spec.verb}（${chosen.length}体）` : spec.noneLabel,
                    optional: true,
                    resolveOnSkip: true,
                    action: spec.resume(chosen),
                    selfInstanceId: self ? self.instanceId : null,
                })
                return null
            }
        }
        return chosen
    }
    let remaining = spec.budget
    for (;;) {
        const cands = all.filter((s) => spec.weightOf(s) <= remaining && !chosen.includes(s.instanceId))
        if (cands.length === 0) break
        const preferred = spec.prefer?.(cands) ?? []
        const target = (preferred.length > 0 ? preferred : cands).reduce((a, b) => (spec.weightOf(b) > spec.weightOf(a) ? b : a))
        remaining -= spec.weightOf(target)
        chosen.push(target.instanceId)
    }
    return chosen
}
