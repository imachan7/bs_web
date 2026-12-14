// 同じタイミングにカード自身のマジック効果と magicAsGrant の仮想効果の両方があるとき、
// どちらとして使うかを聞く選択待ち（BS32-X05-1 の続き、#1213。雪ガール・琵琶剣士ぼくぼく）。
// 使用を決めた時点（cast／effectUse／payThenResolve の捕捉点）で聞き、選んだ一覧を
// continuation のやり直しへ引数/action で運ぶ。対話でないときは聞かず、呼び出し側が
// capture.entries（自身の効果）を使う
import type { MagicEntryCapture } from "../../../../shared/rules"
import type { CardData, GameState, PendingChoice, PlayerId } from "../../type"
import { suspend } from "../GameState"

export function askMagicEntryChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    capture: MagicEntryCapture,
    continuation: NonNullable<PendingChoice["magicEntryChoice"]>["continuation"],
): boolean {
    if (!state.interactiveTargets || capture.choice === undefined) return false
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}：どちらの効果として使用しますか？`,
        candidates: [],
        options: [...capture.choice.options],
        optional: false,
        sourceCardId: card.cardId,
        magicEntryChoice: {
            alternatives: capture.choice.alternatives,
            continuation,
        },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    return true
}
