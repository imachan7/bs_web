// デッキの公開と、公開ゾーンの残りの処理アクション
import type { ActionHandler, ActionRegistry } from "./types"
import type { GameState, PlayerId } from "../../type"
import { getCard, log, suspend } from "../GameState"
import { onDeckInsertAt } from "../zones/deckFaceUp"
import { notifyHandGained } from "../EffectModules"

// 公開ゾーンの残りをデッキの下へ戻す。実対戦では戻す順番を1回で選ばせる（#1784）
// （スキップすると残りを現在の順のまま戻す）。カードは「デッキの下」へ行くため、
// 順番が結果に効く場面はごく限られるが、カードテキストどおり選べるようにしてある。
// toTop 指定時は「デッキの**上**に戻す」（BS06-107 セカンドサイト）。こちらは次に引く順そのものなので
// 順番の選択が結果に直結する。**先に選んだカードが上**になるよう、すでに戻した枚数（placed）の
// 位置へ順に差し込む（placed は選択の再入をまたいで action に持ち回る内部専用フィールド）
const revealReturnToDeckHandler: ActionHandler<"revealReturnToDeck"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOrder } = ctx
    const zone = state.revealedCards
    if (!zone || zone.pid !== owner) return
    const player = state.players[owner]
    const toTop = action.toTop === true
    const placed = action.placed ?? 0
    const where = toTop ? "上" : "下"
    const pushAllRemaining = (): void => {
        const remaining = zone.cardIds.length
        if (toTop) {
            player.deck.splice(placed, 0, ...zone.cardIds)
            onDeckInsertAt(player, placed, remaining)
        } else for (const id of zone.cardIds) player.deck.push(id)
        if (remaining > 0) {
            log(state, `${player.name}は残り${remaining}枚をデッキの${where}に戻した。`)
        }
        delete state.revealedCards
    }
    // 順番の答えが来たら、その順に全部戻す（先に選んだカードが上／下寄り）
    if (chosenOrder !== undefined) {
        const ids = chosenOrder.map((k) => zone.cardIds[Number(k)]).filter((id): id is string => id !== undefined)
        if (toTop) {
            player.deck.splice(placed, 0, ...ids)
            onDeckInsertAt(player, placed, ids.length)
        } else {
            for (const id of ids) player.deck.push(id)
        }
        for (const id of ids) log(state, `${player.name}は${getCard(id).name}をデッキの${where}に戻した。`)
        delete state.revealedCards
        return
    }
    if (zone.cardIds.length === 0) {
        delete state.revealedCards
        return
    }
    if (state.interactiveTargets && zone.cardIds.length >= 2) {
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: toTop
                ? `${sourceName}：デッキの上に戻す順番（${zone.cardIds.length}枚。先に選んだカードが上）`
                : `${sourceName}：デッキの下に戻す順番（${zone.cardIds.length}枚。スキップで現在の順のまま戻す）`,
            candidates: [],
            cardZone: "reveal",
            cardOwner: owner,
            cardIndices: zone.cardIds.map((_, i) => i),
            orderPick: {
                keys: zone.cardIds.map((_, i) => String(i)),
                cardIds: [...zone.cardIds],
                // 上に戻す側はスキップを許さない：スキップの後始末（flushRevealedCardsIfIdle）は
                // デッキの**下**へ戻すため、途中で抜けると残りが下に沈んでしまう
                ...(!toTop ? { skippable: true as const } : {}),
            },
            optional: !toTop,
            action: toTop ? { type: "revealReturnToDeck", toTop: true, placed } : { type: "revealReturnToDeck" },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    // 残り1枚（またはsmoke等の非対話）はそのまま戻す
    pushAllRemaining()
}

const handlers = {
    revealReturnToDeck: revealReturnToDeckHandler,
} satisfies Partial<ActionRegistry>

export default handlers
