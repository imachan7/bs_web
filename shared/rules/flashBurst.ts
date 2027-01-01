// セット中のバーストをフラッシュで発動する入口（kind:"burst" の flashActivate。G51-4・BS51-027）の成立判定。
// サーバー検証（logic/flashBurstAction.ts）・画面の「発動する」ボタン・AI 合法手が同じ判定を読む。
// セット中のカードの中身は持ち主にしか見えない。相手の盤面では burst が伏せられている（burstSet だけ）ので、
// ここは「発動できない」を返す。相手の画面・ログに中身や使える旨が出ることはない。
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { burstActivationForbidden } from "./constraints"
import { flashUseDenial } from "./flashUse"
import { canPayResolveShared } from "./payResolve"

// 発動できない理由（発動できるなら null）。理由文は持ち主へのエラー表示にだけ使うので、
// カード名は入れない（相手へ漏れる経路を作らない）。
// burstBlocked はサーバー側の完全な「バーストを発動できない」判定（onlyUsable・発動費用を含む）。
// 渡されない画面側は共有判定（burstActivationForbidden）で近似する（payBurst と同じ分担）。
export function flashSetBurstDenial(
    board: Board,
    pid: PlayerId,
    burstBlocked?: (burstCardId: string) => boolean,
): string | null {
    const burstId = (board.players[pid] as { burst?: string | null }).burst
    if (!burstId) return "セット中のバーストがない。"
    const burstCard = card(burstId)
    const entry = burstCard.effects.find((e) => e.kind === "burst" && e.flashActivate !== undefined)
    if (!entry || entry.kind !== "burst" || !entry.flashActivate) return "セット中のバーストはフラッシュで発動できない。"
    const spec = entry.flashActivate
    // 指定された側のアタックステップのフラッシュだけ発動できる（G51-4・F5253-25）
    switch (spec.turn) {
        case "opponent":
            if (board.turnPlayer === pid) return "相手のアタックステップにしか発動できない。"
            break
        case "own":
            if (board.turnPlayer !== pid) return "自分のアタックステップにしか発動できない。"
            break
        default:
            throw new Error(`flashSetBurstDenial: 想定外の turn: ${String(spec.turn)}`)
    }
    if (board.phase !== "attack" || !board.battle || !board.isFlashTiming) return "アタックステップのフラッシュタイミングではない。"
    if (board.priorityPlayer !== pid) return "優先権がない。"
    const flashDenial = flashUseDenial(board, pid)
    if (flashDenial) return flashDenial
    // 「バーストを発動できない」は条件無視でも無視できない。コストを支払わせる前に止める
    const blocked = burstBlocked ? burstBlocked(burstId) : burstActivationForbidden(board, pid, entry.event, burstId)
    if (blocked) return "バーストを発動できない。"
    if (!canPayResolveShared(board, pid, null, spec.cost, burstCard.colors, burstCard.type)) return "発動コストを支払えない。"
    return null
}
