// F54A-9（BS54-051 Q8530・Q8531）：相手の条件一致スピリットすべてのシンボルを自分のシンボルとして扱う継続効果
import { continuousEffectReaches, currentLevel, effectSources, fieldCandidates, instColors, matchesTarget, symbolUnitsForInstance } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { GameState, PlayerId } from "../../type"
import { getCard, opponentOf } from "../GameState"

export function applyStealOpponentSymbols(state: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const oppPid = opponentOf(pid)
        const oppPlayer = state.players[oppPid]
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "stealOpponentSymbols") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                const srcInfo = {
                    pid,
                    type: getCard(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                }
                for (const oppInst of fieldCandidates(oppPlayer, effect.filter)) {
                    if (oppInst.colorless || oppInst.symbolsBorrowedAwayContinuous) continue
                    if (!matchesTarget(state, oppPid, oppInst, effect.filter, source.instanceId)) continue
                    if (!continuousEffectReaches(state, oppPid, oppInst, srcInfo)) continue
                    const units = symbolUnitsForInstance(oppInst)
                    if (units.length === 0) continue
                    noteCoverage(effect, "stealOpponentSymbols")
                    oppInst.symbolsBorrowedAwayContinuous = true
                    const borrowed = state.players[pid].borrowedSymbolsContinuous ?? (state.players[pid].borrowedSymbolsContinuous = [])
                    for (const unit of units) borrowed.push([...unit])
                }
            }
        }
    }
}
