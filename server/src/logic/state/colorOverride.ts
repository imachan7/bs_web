// 色とシンボルの置き換え継続効果（kind:"colorAs" の replace:true。BS34-036）
// 【超装甲】等の継続付与（armorColorsGranted／superArmorColorsGranted）が揃った後に
// 1パスで適用するため、continuous.ts の2パス目の後ろから呼ぶ
import type { GameState, PlayerId } from "../../type"
import { currentLevel, getCard } from "../GameState"
import { cardNameContains, cardNameIs, effectSources, instColors, isVirtualSource } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { checkAuraCondition } from "../../../../shared/rules/bp"
import { continuousEffectReaches } from "../../../../shared/rules/resistance"
import { noteCoverage } from "../../../../shared/coverage"

export function applyColorOverrides(state: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "colorAs" || effect.replace !== true) continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.condition !== undefined && !checkAuraCondition(state, pid, effect.condition, source)) continue
                if (effect.phaseTurn) {
                    if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) continue
                    if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                    if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
                }
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                noteCoverage(effect, "colorAs")
                const srcInfo = {
                    pid,
                    type: getCard(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                }
                const targetPairs: { targetPid: PlayerId; target: typeof source }[] =
                    effect.target === "bothAllFields"
                        ? (["p1", "p2"] as PlayerId[]).flatMap((tp) => {
                              const f = state.players[tp].field
                              return [...f.spirits, ...f.ultimates, ...f.nexuses].map((target) => ({ targetPid: tp, target }))
                          })
                        : effect.target === "ownAll"
                          ? player.field.spirits.map((target) => ({ targetPid: pid, target }))
                          : effect.target === "ownNexusesAll"
                            ? player.field.nexuses.map((target) => ({ targetPid: pid, target }))
                            : [{ targetPid: pid, target: source }]
                for (const { targetPid, target } of targetPairs) {
                    if (effect.name !== undefined && !cardNameIs(target, effect.name)) continue
                    if (effect.nameIncludes !== undefined && !cardNameContains(target, effect.nameIncludes)) continue
                    if (!continuousEffectReaches(state, targetPid, target, srcInfo)) continue
                    target.colorOverrideContinuous = [...effect.colors]
                }
            }
        }
    }
}
