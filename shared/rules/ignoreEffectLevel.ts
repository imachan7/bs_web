// F55A-15（BS55-021 裏・Q8621〜Q8624）：指定条件に合うスピリットのすべての効果のLvの条件を無視する。
// ignoreEffectLevelContinuous は refreshLevelAsOverridesOnce が毎回再構築し、
// 発生源自身の判定には生 Lv（effectActiveAtLevel）を使うため循環維持しない（Q8623）。
import type { CardInstance } from "../../server/src/type"
import { effectActiveAtLevel } from "./level"

export function effectLevelMet(inst: CardInstance | undefined, levels: number[] | null, level: number): boolean {
    if (levels === null) return true
    if (inst?.ignoreEffectLevelContinuous === true) return true
    return effectActiveAtLevel(levels, level)
}
