// 「このプレイヤーは今フラッシュ効果を使えるか」の入口。使う・発揮する経路はすべてここを通す
// （プレイヤー対象なので耐性で防げず使用も発揮もできない。Q11776・Q7717。通常と別のタイミングの《煌臨》も同じ。Q11777・Q7718）
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { timedAllFlashLocked } from "./constraints"
import { flashUseTaxUnpayable } from "./flashUseTax"

// awakening：覚醒先の instanceId（続けての【覚醒】は払い済み）
export function flashUseDenial(board: Board, pid: PlayerId, awakening?: string, notFlashEffect = false): string | null {
    if (!notFlashEffect && timedAllFlashLocked(board, pid)) return "効果により、このバトルの間フラッシュ効果を使えません"
    if (board.flashTaxSettled === pid) return null
    if (awakening !== undefined && board.awakenTaxPaidFor === awakening) return null
    return flashUseTaxUnpayable(board, pid) ? "フラッシュ効果を使うための代価を支払えません" : null
}

// timing:"flash" の効果だけを止める（メインの効果は通す）
export function flashEffectDenied(board: Board, pid: PlayerId, timing: string): boolean {
    return timing === "flash" && flashUseDenial(board, pid) !== null
}
