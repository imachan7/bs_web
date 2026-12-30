// 概念: 「このカードには、このカード自身の効果以外ではコアを置けない」（globalConstraint "coreIntakeSelfOnly"）。種類としてそうなっているカードも同じ（Q605）
import { nexusKindRules } from "./grandwalker"
import { effectSurvivesSuppression } from "./level"
import type { CardInstance } from "../../server/src/type"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"

// 配置時を含めて自身の効果以外でコアを置けないカードか（配置時の Lv1 コア増加で配置不可になる判定にも使う。Q23821）
export function cardCoreIntakeSelfOnly(cardId: string): boolean {
    if (!nexusKindRules(cardId).coresMovable) return true
    return card(cardId).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "coreIntakeSelfOnly")
}

// 置く側の発生源が inst 自身なら false（自分の効果なので置ける）
export function coreIntakeRefused(inst: CardInstance, sourceInstanceId?: string): boolean {
    if (sourceInstanceId === inst.instanceId) return false
    if (!nexusKindRules(inst.cardId).coresMovable) return true
    const effect = card(inst.cardId).effects.find(
        (e) => e.kind === "globalConstraint" && e.constraint.type === "coreIntakeSelfOnly" && effectSurvivesSuppression(inst, e),
    )
    if (effect) noteCoverage(effect, "globalConstraint")
    return effect !== undefined
}
