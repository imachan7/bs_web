// マジックをどのタイミングの効果として使うか。メインステップではメイン効果とフラッシュ効果のどちらも使える
// （requested で選ぶ。省略時はメイン効果を優先する）。バトル中のフラッシュタイミングではフラッシュ効果だけ
import type { CardData, PlayerId } from "../server/src/type"
import type { Board } from "./board"
import { magicEffectsOf } from "./rules/magicAs"

type Timing = "main" | "flash"

const hasTiming = (card: CardData, timing: Timing, board?: Board, pid?: PlayerId): boolean =>
    magicEffectsOf(card, board, pid).some((e) => e.timing === timing)

// 使えないタイミングを求められたら null
export function magicUseTiming(card: CardData, inBattle: boolean, requested?: Timing, board?: Board, pid?: PlayerId): Timing | null {
    if (inBattle) return requested === "main" ? null : hasTiming(card, "flash", board, pid) ? "flash" : card.type === "magic" ? "flash" : null
    if (requested !== undefined) return hasTiming(card, requested, board, pid) ? requested : null
    return hasTiming(card, "main", board, pid) ? "main" : hasTiming(card, "flash", board, pid) ? "flash" : card.type === "magic" ? "flash" : null
}

// メインステップで「メイン効果／フラッシュ効果」を選ばせるか。フラッシュ側がすべて「メインステップでは使えない」なら選ばせない
export function magicTimingChoosable(card: CardData, board?: Board, pid?: PlayerId): boolean {
    return (
        hasTiming(card, "main", board, pid) &&
        magicEffectsOf(card, board, pid).some((e) => e.timing === "flash" && !e.mainForbidden)
    )
}
