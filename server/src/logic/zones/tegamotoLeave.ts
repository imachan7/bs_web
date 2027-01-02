// F49-19（BS49-049-1 鋼鉄機士アルゴス）：自分の手元にある条件カード（白など）が相手の効果で
// 破棄/除外されるとき、かわりに手札に戻す置換効果の判定と、手元からトラッシュ・除外へ置く共通入口。
// 裏向きの手元カードは色が無いため対象外（faceDown:true は戻さない）。
// 自分の効果やコスト支払い（effectOwnerPid === holderPid）では戻さない。
import { noteCoverage } from "../../../../shared/coverage"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { currentLevel, effectSources } from "../../../../shared/rules/level"
import { tegamotoCardsBanned, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import type { CardType, Color, GameState, PlayerId } from "../../type"
import type { HandFreeSummonInfo } from "../../types/choice"
import { canPayHandSummon, continueZoneFreeSummonCandidates, handSummonMinMaintain } from "../handFreeSummon"
import { notifyHandOrTegamotoLostByOpponentEffect } from "../fieldEventTriggers"
import { getCard, log } from "../GameState"
import { handGainDenial } from "../handGate"
import { notifyCardsPutToTrashByEffect } from "./putToTrash"
import { addToHand } from "./hand"
import { putToTrash } from "./trash"

export type TegamotoLeaveCause = "discard" | "exclude"

export interface TegamotoLeaveEntry {
    cardId: string
    faceDown: boolean
}

export interface TegamotoLeaveResult {
    // 実際にトラッシュまたは除外へ置かれたカード ID
    committed: string[]
    // 置換効果で手札に戻されたカード ID
    returnedToHand: string[]
    // 召喚の確認のため、committed のうち何枚かがまだ裏向きの手元にある。呼び元が続けて選ぶときは、確認の解決後に回す
    offered?: true
}

type SrcMeta = { srcColors?: Color[] | undefined; srcType?: CardType | undefined }

// 裏向きの手元から相手の効果で離れる直前に、召喚するか聞けるカードか（BS50-026-1）
export function faceDownSummonOnLeave(state: GameState, holderPid: PlayerId, cardId: string, to: "trash" | "deck"): boolean {
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeSummonFromHandOnDiscarded" && e.zone === "tegamotoFaceDown")
    if (effect?.kind !== "freeSummonFromHandOnDiscarded" || (to === "deck" && effect.alsoToDeck !== true)) return false
    if (zoneSpiritEffectsDisabled(state, cardId) || tegamotoCardsBanned(state, holderPid, undefined, true) !== null) return false
    if (!canPayHandSummon(state, holderPid, card, "tegamotoFaceDown", effect.pay, handSummonMinMaintain(state, holderPid, card))) return false
    noteCoverage(effect, "freeSummonFromHandOnDiscarded")
    return true
}

// 召喚を断った（できなかった）カードを、元の破棄どおりトラッシュへ置く
export function discardDeclinedFaceDown(state: GameState, info: HandFreeSummonInfo): void {
    const meta = info.discardOnDecline
    if (meta === undefined) return
    const pool = state.players[info.pid].tegamotoFaceDown
    const index = pool.indexOf(info.cardId)
    if (index === -1) return
    pool.splice(index, 1)
    commitTegamotoDiscardOrExclude(state, info.pid, meta.effectOwnerPid, "trash", [{ cardId: info.cardId, faceDown: true }], meta.sourceName, meta, true)
}

// 裏向きの手元からデッキの下へ戻すカードを取り出す共通入口（#2555）。
// 戻す順番は呼び出し側が決めるため、ここでは取り出して添字ごとのカードを返し、デッキへは積まない。
// 「デッキに戻るとき、召喚できる」は取り出す前に呼び出し側が聞く（faceDownSummonOnLeave）
export function takeTegamotoFaceDownForDeckBottom(
    state: GameState,
    holderPid: PlayerId,
    indices: readonly number[],
): { index: number; cardId: string }[] {
    const player = state.players[holderPid]
    const taken = indices.map((index) => ({ index, cardId: player.tegamotoFaceDown[index]! }))
    for (const index of [...indices].sort((a, b) => b - a)) player.tegamotoFaceDown.splice(index, 1)
    return taken
}

export function tegamotoLeaveRedirectToHand(
    state: GameState,
    holderPid: PlayerId,
    effectOwnerPid: PlayerId,
    cardId: string,
    cause: TegamotoLeaveCause,
): boolean {
    if (effectOwnerPid === holderPid) return false
    for (const source of effectSources(state, holderPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            const c = effect.constraint
            if (c.type !== "tegamotoLeaveToHand") continue
            if (c.by !== "opponent") continue
            if (!c.causes.includes(cause)) continue
            if (!entryActive(state, holderPid, source, effect, level)) continue
            if (!matchesPick(cardId, c.pick, undefined, source.cardId, state, holderPid)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// 手元から取り出したカードを、置換効果（tegamotoLeaveToHand）を加味してトラッシュ/除外または手札へ置く。
// 破棄の通知（notifyCardsPutToTrashByEffect）は実際にトラッシュへ置かれた分（committed）にだけ行う
export function commitTegamotoDiscardOrExclude(
    state: GameState,
    holderPid: PlayerId,
    effectOwnerPid: PlayerId,
    dest: "trash" | "excluded",
    entries: readonly TegamotoLeaveEntry[],
    sourceName: string,
    opts?: SrcMeta,
    declined?: true, // 召喚の確認を済ませた（聞き直さない）
): TegamotoLeaveResult {
    if (entries.length === 0) return { committed: [], returnedToHand: [] }
    const player = state.players[holderPid]
    const cause: TegamotoLeaveCause = dest === "trash" ? "discard" : "exclude"
    const toDest: string[] = []
    const toHand: string[] = []
    const offers: string[] = []
    for (const entry of entries) {
        if (dest === "trash" && entry.faceDown && effectOwnerPid !== holderPid && declined !== true && faceDownSummonOnLeave(state, holderPid, entry.cardId, "trash")) {
            offers.push(entry.cardId)
        } else if (!entry.faceDown && tegamotoLeaveRedirectToHand(state, holderPid, effectOwnerPid, entry.cardId, cause)) {
            toHand.push(entry.cardId)
        } else {
            toDest.push(entry.cardId)
        }
    }
    const returnedToHand: string[] = []
    if (toHand.length > 0) {
        const denial = handGainDenial(state, {
            pid: holderPid,
            from: "tegamoto",
            cause: "effect",
            actorPid: holderPid,
            srcColors: opts?.srcColors,
            srcType: opts?.srcType,
        })
        if (denial !== null) {
            log(state, `${sourceName}：${player.name}は${denial}ため、手元の「${toHand.map((id) => getCard(id).name).join("、")}」を手札に戻せなかった。`)
            toDest.push(...toHand)
        } else {
            returnedToHand.push(...toHand)
            addToHand(state, holderPid, toHand, { gate: "checked", recordEffectGain: true, beforeNotify: () => log(state, `${sourceName}：${player.name}の手元「${toHand.map((id) => getCard(id).name).join("、")}」は効果で手札に戻った。`) })
        }
    }
    if (toDest.length > 0) {
        if (dest === "trash") {
            putToTrash(state, holderPid, toDest)
            notifyCardsPutToTrashByEffect(state, holderPid, toDest.map((cardId) => ({ cardId, from: "tegamoto" as const })))
        } else {
            player.excludedCards.push(...toDest)
        }
    }
    const lost = [...toDest, ...offers]
    if (declined !== true && effectOwnerPid !== holderPid && lost.length > 0) {
        notifyHandOrTegamotoLostByOpponentEffect(state, holderPid, lost)
    }
    if (offers.length === 0) return { committed: toDest, returnedToHand }
    // 呼び元は取り出した後なので、確認のあいだは裏向きの手元に戻して召喚の置き場にする
    player.tegamotoFaceDown.push(...offers)
    continueZoneFreeSummonCandidates(state, offers.map((cardId) => ({
        pid: holderPid,
        cardId,
        zone: "tegamotoFaceDown" as const,
        pay: "free" as const,
        summonAllCandidates: true as const,
        discardOnDecline: {
            effectOwnerPid,
            sourceName,
            ...(opts?.srcColors !== undefined ? { srcColors: opts.srcColors } : {}),
            ...(opts?.srcType !== undefined ? { srcType: opts.srcType } : {}),
        },
    })))
    // 召喚しても断っても「破棄した」に数える（手札からの freeSummonFromHandOnDiscarded と同じ）
    return { committed: [...toDest, ...offers], returnedToHand, offered: true }
}
