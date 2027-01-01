// マジックをどのタイミングの効果として使うか。メインステップではメイン効果とフラッシュ効果のどちらも使える
// （requested で選ぶ。省略時はメイン効果を優先する）。バトル中のフラッシュタイミングではフラッシュ効果だけ
import type { CardData, CardType, PlayerId } from "../server/src/type"
import type { Board } from "./board"
import { isFlashLockedFor } from "./rules/activation"
import { magicEffectsOf } from "./rules/magicAs"
import { flashUseDenial } from "./rules/flashUse"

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

// 自分のメインステップ（バトル中でない）かの共通判定（サーバー・画面で共有）。使えれば null、不可なら理由
export function checkMainTimingError(board: Board, pid: PlayerId): string | null {
    if (board.turnPlayer !== pid) return "自分のターンではありません"
    if (board.phase !== "main") return "メインステップではありません"
    if (board.battle) return "バトル中は使用できません"
    return null
}

// バトル中に手札のカードを使うときの共通判定（フラッシュマジック・神速召喚・kind:"handActivated" の3者で共有）。使えれば null
export function checkHandFlashTimingError(board: Board, pid: PlayerId, cardType?: CardType, fromHand = true, cardId?: string, notFlashEffect = false): string | null {
    if (!board.isFlashTiming) return "フラッシュタイミングではありません"
    if (pid !== board.priorityPlayer) return "現在フラッシュの優先権がありません"
    if (isFlashLockedFor(board, pid, cardType, fromHand, cardId, notFlashEffect)) {
        return "効果により、フラッシュで手札のカードを使用できません"
    }
    return flashUseDenial(board, pid, undefined, notFlashEffect)
}

// 手札から使う効果（kind:"handActivated"）を今のタイミングで使えるか（サーバー・画面で共有）。使えれば null、不可なら理由。
// timing:"flash" はマジックのフラッシュ効果と同じく、自分のメインステップ（バトル中でない）かバトル中のフラッシュタイミングで使える（12-19 ユーザー確認）
export function handAbilityTimingError(
    board: Board,
    pid: PlayerId,
    timing: Timing | "onOpponentMagicUse",
    cardType?: CardType,
    cardId?: string,
): string | null {
    if (timing === "onOpponentMagicUse") return "相手がマジックを使用したときにのみ使用できます"
    if (timing === "main") return checkMainTimingError(board, pid)
    if (board.battle) return checkHandFlashTimingError(board, pid, cardType, true, cardId)
    return checkMainTimingError(board, pid)
}
