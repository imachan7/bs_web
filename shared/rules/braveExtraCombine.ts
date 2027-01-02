// 「合体条件・ブレイヴ数を無視して追加で1つ合体できる」（requireHostBraveName：BS23-056。Q20340〜Q20342）
// または「指定系統のブレイヴと合体中のホストにブレイヴ数のみ無視して追加で1つ合体できる」（requireHostBraveFamily：SD53-012。Q21683）
// または「カード名が完全一致するホストの合体可能なブレイヴ数に数えない」（hostName：BSC21-009。Q20926）ブレイヴ（kind:"braveExtraCombine"）
import type { CardInstance, Color, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { cardHasFamily } from "./keywordState"
import { instColors, isOnlyColor } from "./level"
import { cardNameContains } from "./targetFilter"

function extraDef(braveCardId: string) {
    return card(braveCardId).effects.find((e) => e.kind === "braveExtraCombine")
}

function combinedBravesOf(board: Board, pid: PlayerId, host: CardInstance): CardInstance[] {
    const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
    return board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId))
}

// incomingCardId は、これから合体するブレイヴ（まだ合体していない）。その色も合体先の色に加えて見る
function hostNameMatches(board: Board, pid: PlayerId, braveCardId: string, host: CardInstance, incomingCardId?: string): boolean {
    const def = extraDef(braveCardId)
    if (def === undefined || def.kind !== "braveExtraCombine") return false
    const name = card(host.cardId).name
    const nameOk =
        (def.hostName !== undefined && name === def.hostName) ||
        (def.hostNameContains !== undefined && cardNameContains(host, def.hostNameContains)) ||
        (def.hostFamily !== undefined && cardHasFamily(board, pid, card(host.cardId), def.hostFamily))
    if (!nameOk) return false
    if (def.hostOnlyColor === undefined) return true
    const colors = new Set([...instColors(host), ...(incomingCardId !== undefined ? card(incomingCardId).colors : [])])
    return isOnlyColor([...colors], def.hostOnlyColor)
}

// 追加枠を使っているブレイヴ（要求した名前・系統のブレイヴが同じホストにいる、requireHostBraveName／requireHostBraveFamily 型）
function extraBraveOf(board: Board, pid: PlayerId, host: CardInstance): CardInstance | undefined {
    const braves = combinedBravesOf(board, pid, host)
    return braves.find((b) => {
        const def = extraDef(b.cardId)
        if (def === undefined || def.kind !== "braveExtraCombine") return false
        if (def.requireHostBraveName !== undefined && braves.some((o) => o.instanceId !== b.instanceId && card(o.cardId).name === def.requireHostBraveName)) return true
        if (def.requireHostBraveFamily !== undefined && braves.some((o) => o.instanceId !== b.instanceId && cardHasFamily(board, pid, card(o.cardId), def.requireHostBraveFamily!))) return true
        return false
    })
}

// 追加枠を除いた、通常の合体数。上限との比較はこちらで行う
// ponytail: 056 が先に通常枠で合体し、あとから 055 が合体した場合も追加枠として数える（X01 など上限2以上のホストだけで差が出る）
export function braveSlotsUsed(board: Board, pid: PlayerId, host: CardInstance, incomingCardId?: string): number {
    return (host.braveRefs ?? []).length - uncountedBraves(board, pid, host, incomingCardId).length
}

// 合体数に数えないブレイヴ（追加枠・hostName 型）。incomingCardId は合体の判定中の新しいブレイヴ（summon.ts の合体可否だけが渡す）
export function uncountedBraves(board: Board, pid: PlayerId, host: CardInstance, incomingCardId?: string): CardInstance[] {
    const extraByBrave = extraBraveOf(board, pid, host)?.instanceId
    return combinedBravesOf(board, pid, host).filter((b) => b.instanceId === extraByBrave || hostNameMatches(board, pid, b.cardId, host, incomingCardId))
}

// このブレイヴを、合体条件・数の両方を無視した追加の合体として受けられるホストか（requireHostBraveName 型のみ）
export function extraCombineAllowed(board: Board, pid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    const def = extraDef(braveCardId)
    if (def === undefined || def.kind !== "braveExtraCombine" || def.requireHostBraveName === undefined) return false
    if (extraBraveOf(board, pid, host)) return false
    const ok = combinedBravesOf(board, pid, host).some((b) => card(b.cardId).name === def.requireHostBraveName)
    if (ok) noteCoverage(def, "braveExtraCombine")
    return ok
}

// このブレイヴを、合体数の上限に関わらず追加で合体できるホストか（requireHostBraveName／requireHostBraveFamily／hostName／hostNameContains 型）
export function extraCombineCountAllowed(board: Board, pid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    if (extraCombineAllowed(board, pid, host, braveCardId)) return true
    const def = extraDef(braveCardId)
    if (def === undefined || def.kind !== "braveExtraCombine") return false
    if (def.requireHostBraveFamily !== undefined) {
        if (extraBraveOf(board, pid, host)) return false
        const ok = combinedBravesOf(board, pid, host).some((b) => cardHasFamily(board, pid, card(b.cardId), def.requireHostBraveFamily!))
        if (ok) noteCoverage(def, "braveExtraCombine")
        return ok
    }
    const ok = hostNameMatches(board, pid, braveCardId, host, braveCardId)
    if (ok) noteCoverage(def, "braveExtraCombine")
    return ok
}
