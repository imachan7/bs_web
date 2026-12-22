// 同時誘発の解決順の札に出す効果文。効果エントリ（effectId）に対応する印刷の節を返す。
// 節の対応付けは shared/rules/effectSectionMatch.ts に集約している（#1630）。
import type { CardData } from "../../server/src/type"
import { effectSectionText } from "./effectSectionMatch"

export function triggerOrderEffectText(card: CardData, effectId?: string): string {
    return effectSectionText(card, effectId)
}
