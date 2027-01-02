// 「〜することで〜する」(pay) を払うかの確認の文とボタンの文字
import type { EffectAction, GameState, PlayerId } from "../../type"

// 払う確認の文とボタンの文字は組で作る（別々に条件を並べるとずれる。#2185）。
// ボタンの動詞はプロンプトの最後の動詞に合わせる（「オープンしますか？」に「発動する／発動しない」だと効果全体を断るように読める）
export function payConfirmText(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    action: Extract<EffectAction, { type: "pay" }>,
    treatedAsPaid: boolean, // ソウルコアをトラッシュに置いたものとして扱う（pay.ts の soulCoreToTrashTreatedAsPaid）
): { prompt: string; accept: string } {
    if (action.tax) {
        return {
            prompt: `${action.tax.source}：${action.tax.phrase}なければ、${action.tax.target}の効果を発揮できません。${action.tax.verb.prompt}ますか？`,
            accept: action.tax.verb.accept,
        }
    }
    // revealOpen は任意のオープンなので、発動の確認とは別に解決時に聞く（BS28-034-1。markPayConfirmed では confirmed を付けない）
    if (action.cost.type === "revealOpen") return { prompt: `${sourceName}：デッキをオープンしますか？`, accept: "オープンする" }
    if (action.cost.type === "excludeDeckAndTrash") {
        return {
            prompt: `${sourceName}：デッキ${Math.max(0, state.players[owner].deck.length - action.cost.deckRemaining)}枚・トラッシュ${state.players[owner].trashCards.length}枚をゲームから除外します。発動しますか？`,
            accept: "発動する",
        }
    }
    if (action.chooser === "opponent") {
        if (action.cost.type === "moveCards" && action.cost.from === "hand" && action.cost.dest === "trash") {
            return { prompt: `${sourceName}：手札を${action.cost.count ?? 1}枚破棄しますか？`, accept: "破棄する" }
        }
        return { prompt: `${sourceName}：コストを支払いますか？`, accept: "支払う" }
    }
    if (action.cost.type === "discard" && action.cost.from === "hand" && action.cost.side === "opponent" && action.cost.count === "all") {
        return { prompt: `${sourceName}：相手の手札をすべて破棄しますか？`, accept: "破棄する" }
    }
    if (treatedAsPaid) {
        return { prompt: `${sourceName}：ソウルコアをトラッシュに置いたものとして効果を発揮しますか？`, accept: "発動する" }
    }
    if (action.then.type === "redirectUsedMagic" && action.then.to === "hand" && action.cost.type === "removeCores" && typeof action.cost.count === "number") {
        return { prompt: `${sourceName}：${action.cost.count}コスト支払って手札に戻しますか？`, accept: "戻す" }
    }
    const core = grandwalkerCoreMove(sourceName, action.cost)
    if (core !== null) {
        const { from, count, to } = core
        return action.else !== undefined
            ? { prompt: `${sourceName}：${from}のコア${count}個を${to}に置きますか？（置かないときは、コアを置かない場合の効果を発揮します）`, accept: "置く" }
            : { prompt: `${sourceName}：${from}のコア${count}個を${to}に置きますか？`, accept: "置く" }
    }
    return { prompt: `${sourceName}：コストを支払って効果を発揮しますか？`, accept: "発動する" }
}

// 界放などの「創界神ネクサスのコアN個を〜に置くことで」。何をどこへ置くのかを出す
// （「コストを支払って効果を発揮しますか？」では、断ったときに別の効果になるカードで、どちらを選んでいるのか分からなかった。BS51-X01、2027-01-02）
function grandwalkerCoreMove(sourceName: string, cost: EffectAction): { from: string; count: number; to: string } | null {
    if (cost.type !== "takeGrandwalkerCores" || typeof cost.count !== "number") return null
    const from = typeof cost.pick.name === "string" ? cost.pick.name : { own: "自分の創界神ネクサス", opponent: "相手の創界神ネクサス", any: "創界神ネクサス" }[cost.pick.side]
    const to = { self: sourceName, ownSpirit: "自分のスピリット", void: "ボイド", ownTrash: "自分のトラッシュ", ownerReserve: "持ち主のリザーブ", lastSummonedBurstSelf: null }[cost.to]
    return to === null ? null : { from, count: cost.count, to }
}
