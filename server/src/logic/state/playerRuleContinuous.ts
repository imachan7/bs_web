// F5253-10（BS52-045）：期間つきの全体シンボル0（playerRule:"symbolsZeroForPid"）を毎回再計算する。
// 発生源の効果を受けなくなった個体は即座に元に戻る（Q8226）。
import { noteCoverage } from "../../../../shared/coverage"
import type { GameState, PlayerId } from "../../type"
import { currentLevel, getCard } from "../GameState"
import { entryActive } from "../../../../shared/rules/effectStop"
import { effectSources, instColors } from "../../../../shared/rules/level"
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { checkAuraCondition } from "../../../../shared/rules/bp"
import { whileEntryHolds } from "../../../../shared/rules/effectStop"
import { nexusKindRules, referencedNexuses } from "../../../../shared/rules/grandwalker"
import { continuousEffectReaches } from "../../../../shared/rules/resistance"

export function applyTimedSymbolsZero(state: GameState): void {
    for (const r of state.timedEffects) {
        if (r.target.kind !== "player") continue
        if (!whileEntryHolds(state, r)) continue
        if (r.whileCondition !== undefined && !checkAuraCondition(state, r.ownerPid, r.whileCondition)) continue
        const zeroRules = r.content.filter(
            (c): c is { type: "playerRule"; rule: { type: "symbolsZeroForPid"; targets: ("spirit" | "nexus" | "grandwalker")[] } } =>
                c.type === "playerRule" && c.rule.type === "symbolsZeroForPid",
        )
        if (zeroRules.length === 0) continue
        const targetPid = r.target.pid
        const player = state.players[targetPid]
        const field = player.field
        const src = {
            pid: r.ownerPid,
            type: r.sourceType,
            colors: r.sourceColors,
            ...(r.sourceInstanceId !== undefined ? { instanceId: r.sourceInstanceId } : {}),
            ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}),
            ...(r.pierce !== undefined ? { pierce: r.pierce } : {}),
        }
        for (const { rule } of zeroRules) {
            if (rule.targets.includes("spirit")) {
                for (const sp of field.spirits) {
                    if (continuousEffectReaches(state, targetPid, sp, src)) sp.symbolsZeroContinuous = true
                }
            }
            const wantNexus = rule.targets.includes("nexus")
            const wantGw = rule.targets.includes("grandwalker")
            if (wantNexus || wantGw) {
                for (const nx of referencedNexuses(player)) {
                    const zone = nexusKindRules(nx.cardId).zone
                    if ((zone === "nexuses" && !wantNexus) || (zone === "grandwalkers" && !wantGw)) continue
                    if (continuousEffectReaches(state, targetPid, nx, src)) nx.symbolsZeroContinuous = true
                }
                if (wantNexus) {
                    for (const sp of field.spirits) {
                        if (getCard(sp.cardId).type === "nexus" && continuousEffectReaches(state, targetPid, sp, src)) {
                            sp.symbolsZeroContinuous = true
                        }
                    }
                }
            }
        }
    }
}

// F5558-20（SD58-013-1）：お互いの、filter に合うネクサス／創界神ネクサスすべてのシンボルを0にする
export function applyNexusSymbolsZero(state: GameState): void {
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "nexusSymbolsZero") continue
                const constraint = effect.constraint
                if (!entryActive(state, sourcePid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === state.turnPlayer) continue
                const src = {
                    pid: sourcePid,
                    type: getCard(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                }
                for (const targetPid of ["p1", "p2"] as PlayerId[]) {
                    const field = state.players[targetPid].field
                    const targets = [
                        ...referencedNexuses(state.players[targetPid]).filter((nx) => {
                            const zone = nexusKindRules(nx.cardId).zone
                            return zone === "nexuses" ? constraint.target.includes("nexus") : constraint.target.includes("grandwalker")
                        }),
                        ...(constraint.target.includes("nexus")
                            ? field.spirits.filter((s) => getCard(s.cardId).type === "nexus")
                            : []),
                    ]
                    for (const nx of targets) {
                        if (!matchesTarget(state, targetPid, nx, constraint.filter, source.instanceId)) continue
                        if (!continuousEffectReaches(state, targetPid, nx, src)) continue
                        nx.symbolsZeroContinuous = true
                        noteCoverage(effect, "globalConstraint")
                    }
                }
            }
        }
    }
}
