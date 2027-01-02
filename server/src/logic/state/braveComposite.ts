// 合体しているブレイヴが、合体先のスピリットへ足すコスト・色・シンボルを計算する
import type { CardInstance, Color, SymbolMark, GameState, PlayerId } from "../../type"
import { getCard } from "../GameState"
import { currentLevel, instBaseCost, braveCostAsFor } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"

// C16A-7（CB16-011）：このスピリットに合体しているブレイヴのシンボルを0にする継続効果が有効か
function hostZeroesCombinedBraveSymbols(state: GameState, pid: PlayerId, host: CardInstance | undefined): boolean {
    if (!host) return false
    const level = currentLevel(host).level
    for (const effect of getCard(host.cardId).effects) {
        if (effect.kind !== "selfCombinedBraveSymbolsZero") continue
        if (!entryActive(state, pid, host, effect, level)) continue
        if (effect.phaseTurn) {
            if (state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
            if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
        }
        noteCoverage(effect, "selfCombinedBraveSymbolsZero")
        return true
    }
    return false
}

// ブレイヴ群がホストへ足すぶん。合体条件の確かめ直しが「そのブレイヴを除いた」ホストを作るときにも使う
export function braveCompositeOf(state: GameState, pid: PlayerId, braves: CardInstance[], host?: CardInstance): NonNullable<CardInstance["braveComposite"]> {
    const composite = { cost: 0, colors: [] as Color[], symbols: [] as SymbolMark[], symbolEntries: [] as { braveInstanceId: string; symbol: SymbolMark }[], grantedColors: [] as Color[] }
    const zeroBraveSymbols = hostZeroesCombinedBraveSymbols(state, pid, host)
    for (const brave of braves) {
        const master = getCard(brave.cardId)
        // ブレイヴの寄与は印刷コストではなく実効コスト（instBaseCost）。ブレイヴ自身への costDelta
        // （BS30-058-2「このブレイヴをコスト2として扱う」）や、ブレイヴに合体したさらに下のブレイヴの
        // コストも合体コストへ反映する。costAsContinuous は継続効果のループで書かれるため、読めるのは
        // ループの後（refreshLevelAsOverrides の末尾の組み直し）。braveCostAs（BS30-X08-3 の value:2 等）があればその値を足す
        composite.cost += braveCostAsFor(state, pid, brave, host) ?? instBaseCost(brave)
        for (const c of master.colors) if (!composite.colors.includes(c)) composite.colors.push(c)
        if (!brave.symbolsZeroContinuous && !zeroBraveSymbols) {
            composite.symbols.push(...master.symbol)
            for (const s of master.symbol) composite.symbolEntries.push({ braveInstanceId: brave.instanceId, symbol: s })
        }
        // ブレイヴに与えられた色（「本来の色とは別に与える」）は、合体スピリットに与えられた色になる（#507）
        for (const c of [...brave.timedColors, ...(brave.colorsAsContinuous ?? [])]) if (!composite.grantedColors.includes(c)) composite.grantedColors.push(c)
    }
    return composite
}
