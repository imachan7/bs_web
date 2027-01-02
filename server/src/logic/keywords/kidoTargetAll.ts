// 起導の対象すべて化（Q5601〜Q5603）
// 元の対象の種類は広げず、1体を対象とする部分だけをすべてに書き換える。
// 「スピリット/ネクサス1つ」はスピリットを選んだときだけスピリットすべて、ネクサスは1つのまま（Q5603）
import type { EffectAction } from "../../type"

const NON_TARGET_TIMED = new Set(["playerRule", "battleLock", "braveBpBonusZero", "braveCostAs"])

function hasLastTargetFilter(node: { filter?: { lastTarget?: boolean } }): boolean {
    return node.filter?.lastTarget === true
}

function splitSpiritAndNexus(spiritNode: EffectAction, nexusNode: EffectAction): EffectAction {
    return {
        type: "chooseActionMode",
        viableOnly: true,
        modes: [
            { label: "相手のスピリットすべて", actions: [spiritNode] },
            { label: "相手のネクサス1つ", actions: [nexusNode] },
        ],
    }
}

function rewriteAction(action: EffectAction): EffectAction {
    switch (action.type) {
        case "sequence":
            return { ...action, actions: action.actions.map(rewriteAction) }
        case "simultaneous":
            return { ...action, actions: action.actions.map(rewriteAction) }
        case "if":
            return {
                ...action,
                then: rewriteAction(action.then),
                ...(action.else !== undefined ? { else: rewriteAction(action.else) } : {}),
            }
        case "pay":
            return { ...action, then: rewriteAction(action.then) }
        case "chooseActionMode":
            return {
                ...action,
                modes: action.modes.map((m) => ({ ...m, actions: m.actions.map(rewriteAction) })),
            }
        case "bpMinus": {
            if (action.all || action.countCounter !== undefined || action.onResult !== undefined || action.optionalRepeatCounter !== undefined || hasLastTargetFilter(action)) return action
            if ((action.count ?? 1) !== 1) return action
            const copy = { ...action, all: true as const }
            delete copy.count
            return copy
        }
        case "destroy": {
            if (action.all || action.target !== undefined || action.nexus === "only" || hasLastTargetFilter(action)) return action
            if (action.countCounter !== undefined || action.budget !== undefined || action.countPerOpponentTrashMagicColors) return action
            if (action.count !== 1) return action
            return { ...action, all: true as const }
        }
        case "exhaust": {
            if (action.all || action.target !== undefined || action.nexus === "only" || hasLastTargetFilter(action)) return action
            if (action.countCounter !== undefined || action.countFromBofu) return action
            if (action.count !== 1) return action
            if (action.nexus === "also") {
                const spiritOnly = { ...action, all: true as const }
                delete spiritOnly.nexus
                const nexusOnly = { ...action, nexus: "only" as const }
                return splitSpiritAndNexus(spiritOnly, nexusOnly)
            }
            return { ...action, all: true as const }
        }
        case "return": {
            if (action.to === "tegamoto" || action.to === "deckTopOrBottom" || action.to === "trash" || action.to === "excluded") return action
            if (action.all || action.target !== undefined || hasLastTargetFilter(action)) return action
            if ("nexus" in action && action.nexus === "only") return action
            if ("countCounter" in action && action.countCounter !== undefined) return action
            if ("budget" in action && action.budget !== undefined) return action
            if ("costBudget" in action && action.costBudget !== undefined) return action
            if ("countPerOpponentNexus" in action && action.countPerOpponentNexus) return action
            if ((action.count ?? 1) !== 1) return action
            if ("nexus" in action && action.nexus === "also") {
                const spiritOnly = { ...action, all: true as const }
                delete spiritOnly.nexus
                const nexusOnly = { ...action, nexus: "only" as const }
                return splitSpiritAndNexus(spiritOnly, nexusOnly)
            }
            return { ...action, all: true as const }
        }
        case "timedEffect": {
            if (action.all || action.target !== undefined || hasLastTargetFilter(action)) return action
            if (action.countCounter !== undefined) return action
            if (action.content.every((c) => NON_TARGET_TIMED.has(c.type))) return action
            if ((action.count ?? 1) !== 1) return action
            const copy = { ...action, all: true as const }
            delete copy.count
            return copy
        }
        case "removeCores": {
            if (action.repeatByGrandwalkerPay !== undefined) return action // C-19 の同時繰り返しは all 化しない
            if (action.target === "all" || action.target === "self" || action.target === "event" || hasLastTargetFilter(action)) return action
            if (action.targetsCounter !== undefined) return action
            if (action.from !== undefined && !action.from.includes("spirit") && !action.from.includes("field")) return action
            if (action.from !== undefined && action.from.includes("nexus")) return action
            if ((action.targets ?? 1) !== 1) return action
            const copy = { ...action, target: "all" as const }
            delete copy.targets
            return copy
        }
        case "refresh": {
            if (action.all || action.target !== undefined || action.eventTargetOnly || hasLastTargetFilter(action)) return action
            if (action.countCounter !== undefined) return action
            if ((action.count ?? 1) !== 1) return action
            return { ...action, all: true as const }
        }
        case "removeOneOfAnyType": {
            if (action.countCounter !== undefined || (action.count ?? 1) !== 1 || action.grandwalkerFilter !== undefined || action.braveFamilyExclude !== undefined) return action
            const types = action.types ?? ["spirit", "brave", "nexus"]
            if (!types.includes("spirit")) return action
            const spiritAll: EffectAction =
                action.mode === "destroy"
                    ? { type: "destroy", count: 1, all: true, ...(action.maxBpFromSelf ? { filter: { maxBp: "selfBp" } } : {}) }
                    : action.mode === "toDeckBottom"
                      ? { type: "return", to: "deckBottom", count: 1, all: true, ...(action.maxBpFromSelf ? { filter: { maxBp: "selfBp" } } : {}) }
                      : { type: "return", to: "hand", count: 1, all: true, ...(action.maxBpFromSelf ? { maxBpFromSelf: true } : {}) }
            const restTypes = types.filter((t): t is "brave" | "combinedBrave" | "nexus" => t !== "spirit")
            if (restTypes.length === 0) return spiritAll
            const otherOne: EffectAction = { ...action, types: restTypes }
            const hasBrave = restTypes.includes("brave") || restTypes.includes("combinedBrave")
            const otherLabel = restTypes.includes("nexus") && hasBrave ? "相手のブレイヴ/ネクサス1つ" : restTypes.includes("nexus") ? "相手のネクサス1つ" : "相手のブレイヴ1つ"
            return {
                type: "chooseActionMode",
                viableOnly: true,
                modes: [
                    { label: "相手のスピリットすべて", actions: [spiritAll] },
                    { label: otherLabel, actions: [otherOne] },
                ],
            }
        }
        default:
            return action
    }
}

// バースト効果の action を書き換えたコピーを返す（元のカードデータは変更しない）
export function applyKidoTargetAll(action: EffectAction): EffectAction {
    return rewriteAction(structuredClone(action) as EffectAction)
}
