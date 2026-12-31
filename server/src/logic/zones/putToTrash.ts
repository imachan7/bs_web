// F47-28（BSC32-002-2）：「このカードが効果によってデッキ/オープン/手札/手元から、
// トラッシュに置かれたとき」の誘発（kind:"onSelfPutToTrashByEffect"）の通知入口はここ1か所。
// 置く側の経路は、効果による移動のときだけ notifyCardsPutToTrashByEffect を呼ぶ。
// 呼ばない経路（効果でない移動）：マジック/【アクセル】使用後のトラッシュ行き、バースト解決後・
// 上書き破棄（出所がバーストエリア）、フィールドの個体の破壊/消滅/戻り、
// ステップ終了で捨てる宣言済みオープン【アクセル】だけ。
// 《神託》・「デッキの上からN枚をトラッシュに置く」効果・【Uトリガー】（placeDeckTopToTrash、Q22870・Q12216）や、
// カードの効果文に書かれた召喚時の手札破棄（GameEngine の追加コスト）も「効果によって」なので呼ぶ。
// trashCards.push の全箇所の分け方は docs/design/PUT_TO_TRASH_SITES.md（part2051 が数を照らす）。
// カード自体は通知の時点で既にトラッシュにあり、待ちの間どこにも置かない作りにはしない。
// 誘発項目は派生の束（holdDerived）に入り、解決順はターンプレイヤーが決める今の形に乗る。
// 待ちが捨てられた場合（ステップ終了・【ゼロカウンター】・勝敗決定・効果の無効化）は
// 誘発だけが消え、カードはトラッシュに残る
import { noteCoverage } from "../../../../shared/coverage"
import { randomId } from "../../../../shared/randomId"
import { trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import type { GameState, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import type { CollectedTrigger } from "../blockDeclared"
import { COST_PAYMENT, heldEffectId, holdDerived } from "../derivedSettle"
import { notifyHandPlacedToTegamotoOrTrash } from "../fieldEventTriggers"
import { getCard } from "../GameState"
import { notifyTrashGained } from "../rebirth"

export type PutToTrashFrom = "deck" | "revealed" | "hand" | "tegamoto"

// entries のカードがトラッシュに置かれた直後に呼ぶ。同じ効果で2枚同時に置かれたら2回発揮する
// （1枚につき1項目。順番はターンプレイヤーが決める）
export function notifyCardsPutToTrashByEffect(
    state: GameState,
    pid: PlayerId,
    entries: { cardId: string; from: PutToTrashFrom }[],
): void {
    if (entries.length === 0 || state.winner) return
    const items: CollectedTrigger[] = []
    for (const entry of entries) {
        if (zoneSpiritEffectsDisabled(state, entry.cardId)) continue
        if (trashCardEffectsDisabled(state, entry.cardId, pid)) continue
        const card = getCard(entry.cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "onSelfPutToTrashByEffect") continue
            if (!effect.from.includes(entry.from)) continue
            const action = {
                type: "onSelfPutToTrashByEffectInternal" as const,
                cardId: entry.cardId,
                effectId: effect.id,
                action: effect.action,
            }
            items.push({
                key: `onSelfPutToTrashByEffect:${pid}:${entry.cardId}:${effect.id}:${randomId()}`,
                label: `${state.players[pid].name}の${card.name}`,
                frame: { kind: "action", selfInstanceId: null, actorPid: pid, action },
                run: () => {
                    throw new Error("派生の項目は frame で解決する（run は使わない）")
                },
            })
        }
    }
    if (items.length > 0) holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
    notifyTrashGained(state, pid, entries.map((e) => e.cardId))
    const fromHand = entries.filter((e) => e.from === "hand").map((e) => e.cardId)
    if (fromHand.length > 0) notifyHandPlacedToTegamotoOrTrash(state, pid, fromHand)
}

export const onSelfPutToTrashByEffectInternalHandler: ActionHandler<"onSelfPutToTrashByEffectInternal"> = (ctx, action) => {
    const { state } = ctx
    if (state.winner) return
    const card = getCard(action.cardId)
    const effect = card.effects.find((e) => e.id === action.effectId)
    if (effect) noteCoverage(effect, "onSelfPutToTrashByEffect")
    ctx.resolve(action.action, {
        self: null,
        sourceCardId: action.cardId,
        sourceType: card.type,
        sourceColors: card.colors,
    })
}
