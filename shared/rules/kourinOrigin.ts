// 煌臨元カードを動かす器（N1）の候補・成立判定。サーバー（解決・pay・revive）と
// 画面（起動ボタンの可否。payResolve）が同じものを使う。
import type { CardInstance, CardType, PlayerId } from "../../server/src/type"
import type { KourinOriginDest, KourinOriginSource } from "../../server/src/types/kourinOrigin"
import type { Board } from "../board"
import { card } from "../cardDb"
import { matchesPick } from "./cardPick"
import { handGainDenial } from "./handGate"
import { battlers, instColors } from "./level"
import { boardResistanceAgainst } from "./resistance"
import { isWaiting } from "./waiting"

export interface KourinOriginCandidate {
    hostInstanceId: string
    hostOwnerPid: PlayerId
    hostCardId: string
    index: number // kourinOrigins の添字（0が一番上）
    cardId: string
}

function hostsOf(
    board: Board,
    ownerPid: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    source: KourinOriginSource,
): { host: CardInstance; hostOwnerPid: PlayerId }[] {
    if (source.host === "self") {
        return self !== null && (self.kourinOrigins?.length ?? 0) > 0 ? [{ host: self, hostOwnerPid: ownerPid }] : []
    }
    if (source.host === "ownAll") {
        return battlers(board.players[ownerPid])
            .filter((s) => !isWaiting(s) && (s.kourinOrigins?.length ?? 0) > 0)
            .map((host) => ({ host, hostOwnerPid: ownerPid }))
    }
    if (source.host === "anyField") {
        const oppPid: PlayerId = ownerPid === "p1" ? "p2" : "p1"
        const out: { host: CardInstance; hostOwnerPid: PlayerId }[] = []
        for (const pid of [ownerPid, oppPid] as const) {
            for (const host of battlers(board.players[pid])) {
                if (!isWaiting(host) && (host.kourinOrigins?.length ?? 0) > 0) {
                    out.push({ host, hostOwnerPid: pid })
                }
            }
        }
        return out
    }
    // eventTarget：出来事の対象（破壊される個体など）。持ち主は場から引く
    if (eventTargetId === undefined) return []
    for (const pid of ["p1", "p2"] as const) {
        const host = battlers(board.players[pid]).find((s) => s.instanceId === eventTargetId)
        if (host) return (host.kourinOrigins?.length ?? 0) > 0 ? [{ host, hostOwnerPid: pid }] : []
    }
    return []
}

// 動かせる煌臨元カードの候補。ホストがこの効果を受けない状態なら、その下のカードは動かせない
// （Q6456：対象に取れない【煌臨中】スピリットの煌臨元は召喚できない／
//  Q6457：自身を対象とした効果も受けない間は、自身の効果で煌臨元カードを破棄できない）
export function kourinOriginCandidates(
    board: Board,
    ownerPid: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    source: KourinOriginSource,
    dest: KourinOriginDest,
    srcType: CardType | undefined,
    srcInstanceId: string | undefined,
): KourinOriginCandidate[] {
    const out: KourinOriginCandidate[] = []
    for (const { host, hostOwnerPid } of hostsOf(board, ownerPid, self, eventTargetId, source)) {
        const resisted = boardResistanceAgainst(board, hostOwnerPid, host, {
            op: "other",
            scope: "targeted",
            actorPid: ownerPid,
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
            ...(srcInstanceId !== undefined ? { sourceInstanceId: srcInstanceId } : {}),
            ...(self !== null ? { sourceCardId: self.cardId, sourceColors: instColors(self) } : {}),
        })
        if (resisted !== null) continue
        if (dest.to === "hand" && handGainDenial(board, { pid: hostOwnerPid, from: "field", cause: "effect" }) !== null) continue
        const origins = host.kourinOrigins ?? []
        origins.forEach((cardId, index) => {
            if (!matchesPick(cardId, source.pick, undefined, self?.cardId, board, hostOwnerPid)) return
            // 召喚できるのはスピリット/ブレイヴ/アルティメットカードだけ（マジック・ネクサスは召喚できない）
            if ((dest.to === "summonFree" || dest.to === "summon") && !["spirit", "brave", "ultimate"].includes(card(cardId).type)) return
            out.push({ hostInstanceId: host.instanceId, hostOwnerPid, hostCardId: host.cardId, index, cardId })
        })
    }
    return out
}

// 位置の指定（top/bottom）で決まる候補だけに絞る。choose は全候補が選べる。
// top/bottom はホストごとに一番上／一番下から count 枚（pick に合わないカードは飛ばさない：
// 「一番下の煌臨元カード」が pick に合わなければ、そのホストからは動かせない）
export function kourinOriginPositioned(
    board: Board,
    ownerPid: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    source: KourinOriginSource,
    dest: KourinOriginDest,
    srcType: CardType | undefined,
    srcInstanceId: string | undefined,
): KourinOriginCandidate[] {
    const candidates = kourinOriginCandidates(board, ownerPid, self, eventTargetId, source, dest, srcType, srcInstanceId)
    if (source.position === "choose") return candidates
    const need = source.count.kind === "exact" || source.count.kind === "upTo" ? source.count.count : Number.POSITIVE_INFINITY
    const out: KourinOriginCandidate[] = []
    for (const { host } of hostsOf(board, ownerPid, self, eventTargetId, source)) {
        const origins = host.kourinOrigins ?? []
        const indexes = origins.map((_, i) => i)
        const ordered = source.position === "top" ? indexes : [...indexes].reverse()
        for (const index of ordered.slice(0, need)) {
            const hit = candidates.find((c) => c.hostInstanceId === host.instanceId && c.index === index)
            if (hit) out.push(hit)
        }
    }
    return out
}

// pay の cost／reviveOnDestroy.cost として払えるか（exact はちょうど枚数あること。
// upTo/any/all は1枚以上あること。0枚で「払った」ことにはしない）
export function kourinOriginPayable(
    board: Board,
    ownerPid: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    source: KourinOriginSource,
    dest: KourinOriginDest,
    srcType: CardType | undefined,
    srcInstanceId: string | undefined,
): boolean {
    const n = kourinOriginPositioned(board, ownerPid, self, eventTargetId, source, dest, srcType, srcInstanceId).length
    if (source.count.kind === "exact") return n >= source.count.count
    return n >= 1
}
