// placeUnderSelf / placeUnder / discardUnder のハンドラ（BS19-X02 の下のカード。概念の実体は zones/underCards.ts）
import { takeFromTrash } from "../zones/trash"
import type { ActionRegistry } from "./types"
import type { CardInstance, GameState, PlayerId } from "../../type"
import { trashUnderCards } from "../zones/underCards"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { findInstanceAnywhere, getCard, log, opponentOf } from "../GameState"
import { keywordCountBonus } from "../keywords/dokuba"
import { pickEnemyCandidates, requestCardChoice, requestChoice, targetableSpirits } from "../targeting"
import { lastTargetsOf } from "../record"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { isTrashCardProtected, matchesTarget } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { takeManyFromHand } from "../zones/hand"

// カードがスピリット/アルティメットの下に置かれた出来事（BS29-067。F9①）。
// 「相手のスピリット/アルティメットの下に置かれたとき」なので、発火先は置かれた先の持ち主から見た相手のフィールド
// （placeUnder で相手の場に置いたときは置いた側、placeUnderSelf で自分の場に置いたときはその相手）。主体は置かれた先
function fireCardPlacedUnder(state: GameState, hostPid: PlayerId, host: CardInstance): void {
    fireFieldEventTriggers(state, opponentOf(hostPid), "cardPlacedUnderOpponent", { pid: hostPid, inst: host })
}

const handlers = {
    placeUnderSelf: (ctx, action) => {
        const { state, owner, self, sourceName } = ctx
        if (!self) return
        const player = state.players[owner]
        if (action.from === "deck") {
            // count（BS25-069-1）＝declare{what:"count"} で選んだ枚数（0〜upTo）。無ければ upTo まで置けるだけ
            const n = Math.min(action.count ?? action.upTo, player.deck.length)
            const ids = player.deck.splice(0, n)
            if (ids.length === 0) return
            onDeckRemoveTop(player, ids.length)
            ;(self.underCards ??= []).push(...ids)
            log(state, `${sourceName}：デッキの上から${ids.length}枚をこのカードの下に裏向きで置いた。`)
            fireCardPlacedUnder(state, owner, self)
            return
        }
        if (action.from === "trash") {
            const hostCandidates =
                action.hostFilter !== undefined
                    ? targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, action.hostFilter, self.instanceId))
                    : [self]
            if (hostCandidates.length === 0) return
            let cardIdx = action.pickedCardIndex ?? ctx.chosenCardIndex
            if (cardIdx === undefined) {
                const trashIndices: number[] = []
                for (let i = 0; i < player.trashCards.length; i++) {
                    const cardId = player.trashCards[i]!
                    if (isTrashCardProtected(cardId, state, owner, owner, self.cardId)) continue
                    if (action.pick !== undefined && !matchesPick(cardId, action.pick, undefined, self.cardId, state, owner, "other")) continue
                    trashIndices.push(i)
                }
                if (trashIndices.length === 0) return
                if (trashIndices.length >= 2 && state.interactiveTargets) {
                    requestCardChoice(state, owner, "裏向きで下に置くカードをトラッシュから選んでください", "trash", trashIndices, false, action, self)
                    return
                }
                cardIdx = trashIndices[0]!
            }
            if (cardIdx < 0 || cardIdx >= player.trashCards.length) return
            let host = ctx.targetInstanceId !== undefined ? hostCandidates.find((c) => c.instanceId === ctx.targetInstanceId) : undefined
            if (!host) {
                if (hostCandidates.length >= 2 && state.interactiveTargets) {
                    requestChoice(
                        state,
                        owner,
                        "カードを裏向きで下に置く自分のスピリットを選んでください",
                        hostCandidates.map((c) => c.instanceId),
                        false,
                        { ...action, pickedCardIndex: cardIdx },
                        self,
                    )
                    return
                }
                host = hostCandidates[0]!
            }
            const cardId = takeFromTrash(state, owner, cardIdx, { effectOf: owner, sourceCardId: self.cardId })
            if (cardId === null) return
            ;(host.underCards ??= []).push(cardId)
            log(state, `${sourceName}：トラッシュのカード1枚を裏向きで${getCard(host.cardId).name}の下に置いた。`)
            fireCardPlacedUnder(state, owner, host)
            return
        }
        const n = Math.min(action.upTo, player.hand.length)
        if (n <= 0) return
        const start = player.hand.length - n
        const ids = takeManyFromHand(state, owner, Array.from({ length: n }, (_, k) => start + k))
        ;(self.underCards ??= []).push(...ids)
        log(state, `${sourceName}：手札${n}枚をこのスピリットの下に裏向きで置いた。`)
        fireCardPlacedUnder(state, owner, self)
    },
    placeUnder: (ctx, action) => {
        const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
        // 補正は最初の1回だけ足し、再入する action からは外す（選択待ちを挟んでも二重に足さない）。
        // placedEventFired も同じ扱い：下に置かれた出来事（cardPlacedUnderOpponent）は1回の解決で1回だけ出す
        const { countBonusKeyword, placedEventFired, ...rest } = action
        const count = action.count + (countBonusKeyword && self ? keywordCountBonus(state, owner, self, countBonusKeyword) : 0)
        const deck = state.players[opp].deck
        if (count <= 0 || deck.length === 0) return
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, () => true, ctx.srcColors, ctx.srcType, "other", { kinds: ["spirit", "ultimate"] })
        const next = { ...rest, count }
        let target = candidates.find((c) => c.instanceId === targetInstanceId)
        if (!target) {
            if (candidates.length === 0) return
            if (candidates.length >= 2 && state.interactiveTargets) {
                requestChoice(state, owner, "相手のデッキの上から置くカードを下に置く、相手のスピリット/アルティメットを選んでください", candidates.map((c) => c.instanceId), false, next, self)
                return
            }
            target = candidates[0]!
        }
        ;(target.underCards ??= []).push(deck.shift()!)
        onDeckRemoveTop(state.players[opp], 1)
        log(state, `${sourceName}：${state.players[opp].name}のデッキの上から1枚を相手のスピリット/アルティメットの下に裏向きで置いた。`)
        if (placedEventFired !== true) fireCardPlacedUnder(state, opp, target)
        if (count > 1) ctx.resolve({ ...next, count: count - 1, placedEventFired: true })
    },
    moveUnder: (ctx) => {
        const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
        const from = findInstanceAnywhere(state, lastTargetsOf(state)[0] ?? "")
        const moved = from?.underCards ?? []
        if (!from || moved.length === 0) return
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, (c) => c.instanceId !== from.instanceId, ctx.srcColors, ctx.srcType, "other", { kinds: ["spirit", "ultimate"] })
        let target = candidates.find((c) => c.instanceId === targetInstanceId)
        if (!target) {
            if (candidates.length === 0) return
            if (candidates.length >= 2 && state.interactiveTargets) {
                requestChoice(state, owner, "下のカードを移す先の、相手のスピリット/アルティメットを選んでください", candidates.map((c) => c.instanceId), false, { type: "moveUnder" }, self)
                return
            }
            target = candidates[0]!
        }
        ;(target.underCards ??= []).push(...moved)
        from.underCards = []
        log(state, `${sourceName}：${getCard(from.cardId).name}の下のカード${moved.length}枚を${getCard(target.cardId).name}の下に移した。`)
    },
    discardUnder: (ctx, action) => {
        const { state, owner, self, sourceName } = ctx
        if (!self) return
        if ((self.underCards?.length ?? 0) < action.count) {
            log(state, `${sourceName}：下のカードが足りなかった。`)
            state.effectFizzled = true
            return
        }
        trashUnderCards(state, owner, self, action.count)
    },
} satisfies Partial<ActionRegistry>

export default handlers
