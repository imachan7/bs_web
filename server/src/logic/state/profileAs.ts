// まるごと置き換え（kind:"profileAsGrant"。BSC32-027 ライラ・エイプリル Lv2）：相手のスピリット/アルティメットすべてを、
// 効果を発揮せず profile のスピリットとして扱う。継続効果の再計算（refreshLevelAsOverrides）が消してから書き直す
import { noteCoverage } from "../../../../shared/coverage"
import { battlers, instColors } from "../../../../shared/rules"
import { continuousNegatedFor, entryActive } from "../../../../shared/rules/effectStop"
import { continuousEffectReaches } from "../../../../shared/rules/resistance"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../../type"
import { currentLevel, getCard, opponentOf } from "../GameState"

export function applyProfileAsGrant(state: GameState, pid: PlayerId, source: CardInstance, effect: Extract<EffectDef, { kind: "profileAsGrant" }>): void {
    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return
    const targetPid = opponentOf(pid)
    const profile = effect.profile
    for (const spirit of battlers(state.players[targetPid])) {
        if (continuousNegatedFor(state, spirit, source.instanceId, effect.id)) continue
        // 黄の創界神ネクサスの効果なので【重装甲：黄】等で防げる（Q23677）
        if (!continuousEffectReaches(state, targetPid, spirit, { pid, type: getCard(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
        noteCoverage(effect, "profileAsGrant")
        spirit.profileAsContinuous = profile
        // 既存の読み出し入口が見る写しにも同じ値を書く（呼び出し側を増やさない）
        spirit.effectsDisabledContinuous = true
        spirit.colorOverrideContinuous = [...profile.colors]
        spirit.nameReplacedContinuous = profile.name
        spirit.symbolsOverrideContinuous = [...profile.symbols]
        spirit.costAsContinuous = profile.cost
        spirit.costAsIncludesBravesContinuous = true
        spirit.bpAsContinuous = { amount: profile.levels[0]?.bp ?? 0, levels: profile.levels.map((l) => l.level) }
    }
}
