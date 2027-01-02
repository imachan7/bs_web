// 継続効果の再計算（refreshLevelAsOverrides）の繰り返しで前周の結果を次周へ渡す写し
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import type { Color, GameState, PlayerId } from "../../type"
import { battlers } from "../../../../shared/rules"

// Lv 扱い（levelAsContinuous）と色の付与（colorsAsContinuous／
// ultimateSymbolAsContinuous）の写し。繰り返しの前周の結果を次周の判定に使う。
// 色の付与も種にするのは、条件判定（symbolFix の
// ownSymbolColorsAtLeast 等）が付与色を含むシンボル色数を読むためで、供給源が
// 場の並びで後ろにあると判定時点で付与が載っておらず結果が並び順で変わっていた
// （#2445。終ノ型 BS35-XX02 の【六天連鎖：シンボル6色】と伍ノ型 BS35-041 の
// 「緑/黄としても扱う」）。シンボルの追加（symbolsAddedContinuous）は種にしない
// （自分の追加分を数えて条件から外れる効果があり、正しい値に落ち着かないため）
export type LevelAsSnapshot = Map<string, {
    level: number | undefined
    effectsOnly: boolean
    colors: Color[] | undefined
    symbolColors: Color[] | undefined
    symbolPairAs: [Color, Color] | undefined
    ultimateSymbolAs: Color[] | undefined
}>

export function levelAsSnapshot(state: GameState): LevelAsSnapshot {
    const snap: LevelAsSnapshot = new Map()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves]) {
            if (
                inst.levelAsContinuous === undefined &&
                inst.colorsAsContinuous === undefined &&
                inst.symbolColorsAsContinuous === undefined &&
                inst.symbolPairAsContinuous === undefined &&
                inst.ultimateSymbolAsContinuous === undefined
            ) {
                continue
            }
            snap.set(inst.instanceId, {
                level: inst.levelAsContinuous,
                effectsOnly: inst.levelAsEffectsOnly === true,
                colors: inst.colorsAsContinuous === undefined ? undefined : [...inst.colorsAsContinuous],
                symbolColors: inst.symbolColorsAsContinuous === undefined ? undefined : [...inst.symbolColorsAsContinuous],
                symbolPairAs: inst.symbolPairAsContinuous === undefined ? undefined : [...inst.symbolPairAsContinuous],
                ultimateSymbolAs: inst.ultimateSymbolAsContinuous === undefined ? undefined : [...inst.ultimateSymbolAsContinuous],
            })
        }
    }
    return snap
}

export function levelAsSnapshotEqual(a: LevelAsSnapshot, b: LevelAsSnapshot): boolean {
    if (a.size !== b.size) return false
    for (const [id, v] of a) {
        const w = b.get(id)
        if (w === undefined || w.level !== v.level || w.effectsOnly !== v.effectsOnly) return false
        if (JSON.stringify(w.colors) !== JSON.stringify(v.colors)) return false
        if (JSON.stringify(w.symbolColors) !== JSON.stringify(v.symbolColors)) return false
        if (JSON.stringify(w.symbolPairAs) !== JSON.stringify(v.symbolPairAs)) return false
        if (JSON.stringify(w.ultimateSymbolAs) !== JSON.stringify(v.ultimateSymbolAs)) return false
    }
    return true
}

