// 条件に合う自分のスピリットの効果を、Lvの条件を無視して発揮させる継続効果の付け直し（F55A-15・BS55-021 裏・Q8621〜Q8624）
import { noteCoverage } from "../../../../shared/coverage"
import { currentLevel, effectActiveAtLevel, effectSources, instEffectsSuppressed, matchesTarget } from "../../../../shared/rules"
import { effectStoppedFor } from "../../../../shared/rules/effectStop"
import type { GameState, PlayerId } from "../../type"
import { getCard } from "../GameState"

export function applyIgnoreEffectLevel(state: GameState): void {
    // F55A-15（BS55-021 裏・Q8621〜Q8624）：すべての効果のLvの条件を無視する。
    // 発生源自身の Lv 判定は生 Lv（effectActiveAtLevel）で行い、2体の循環維持を許さない（Q8623）。
    // 他の継続効果より先に積むことで、Lv1 個体の Lv2 継続効果も同じ周回で有効になる
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            if (instEffectsSuppressed(source) || effectStoppedFor(state, pid, getCard(source.cardId), source)) continue
            const rawSrcLevel = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "ignoreEffectLevel") continue
                if (!effectActiveAtLevel(effect.levels, rawSrcLevel)) continue
                if (effect.phaseTurn && ((effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) || (effect.phaseTurn.turn !== "both" && (effect.phaseTurn.turn === "own") !== (state.turnPlayer === pid)))) continue
                for (const sp of player.field.spirits) {
                    if (!matchesTarget(state, pid, sp, effect.filter, source.instanceId)) continue
                    noteCoverage(effect, "ignoreEffectLevel")
                    sp.ignoreEffectLevelContinuous = true
                }
            }
        }
    }
}
