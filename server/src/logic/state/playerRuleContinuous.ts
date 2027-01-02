// F5253-10（BS52-045）：期間つきの全体シンボル0（playerRule:"symbolsZeroForPid"）を毎回再計算する。
// 発生源の効果を受けなくなった個体は即座に元に戻る（Q8226）。
import type { GameState } from "../../type"
import { getCard } from "../GameState"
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
            (c): c is { type: "playerRule"; rule: { type: "symbolsZeroForPid"; targets: ("spirit" | "nexus" | "grandwalker")[]; onlyInstanceId?: string } } =>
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
            if (rule.onlyInstanceId !== undefined) {
                const sp = field.spirits.find((s) => s.instanceId === rule.onlyInstanceId)
                if (sp && continuousEffectReaches(state, targetPid, sp, src)) sp.symbolsZeroContinuous = true
                continue
            }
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
                    // 創界石ネクサス（zone:"creationStones"）は「ネクサス/創界神ネクサス」の対象外（Q25740）
                    if (zone === "nexuses" ? !wantNexus : zone === "grandwalkers" ? !wantGw : true) continue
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
