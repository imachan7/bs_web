// 合体中のブレイヴ自身のシンボルを、合体先が hostFilter に合うときだけ0にする（symbolFix・target:"self"。BS50-075）。
// 合わなければ何もしない。symbolsZeroContinuous は braveCompositeOf と symbols.ts が読む。
// 本来のコストは合体先の印刷コストで見る（matchesTarget の maxPrintedCost）。
// 戻り値は、hostFilter 付きの合体ブレイヴ自身の symbolFix だったか（true なら呼び側はこの entry を終える）
import type { CardInstance, EffectDef, GameState, PlayerId } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { hostsOf } from "../../../../shared/rules/level"
import { matchesTarget } from "../../../../shared/rules/targetFilter"

export function zeroBraveSymbolByHost(state: GameState, pid: PlayerId, source: CardInstance, effect: Extract<EffectDef, { kind: "symbolFix" }>): boolean {
    const hostFilter = effect.hostFilter
    if (effect.target !== "self" || hostFilter === undefined || source.braveCombined !== true) return false
    if (hostsOf(state.players[pid], source).some((h) => matchesTarget(state, pid, h, hostFilter, source.instanceId))) {
        noteCoverage(effect, "symbolFix")
        source.symbolsZeroContinuous = true
    }
    return true
}
