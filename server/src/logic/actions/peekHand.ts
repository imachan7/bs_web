// 相手の手札を見るアクションのハンドラ
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardPick, Color, EffectAction, TargetFilter } from "../../type"
import { log, getCard, suspend } from "../GameState"
import { recordMoved } from "../record"
import { matchesPick } from "./revealAction"
import { zoneCardCostAs } from "../../../../shared/cost"
import { cardColorsInZone } from "../../../../shared/rules/level"
import { requestCardChoice } from "../targeting"
import { onDeckInsertAt, onDeckRemoveTop } from "../zones/deckFaceUp"
import { burstCardIgnoresEffects } from "../keywords/burst"
import { notifyHandGained } from "../fieldEventTriggers"
import { handGainCapRemaining, handGainDenial, recordEffectHandGain } from "../handGate"

// revealOpponentBurst / peekOpponentBurst の then の中にある colorNotInRevealed・sameColorAsRevealed の印を、
// オープン／確認したカードの色で置き換える／外す。
// 色は recordScope の記録や state の一時欄から読まず、開いた／見たカードから action へ載せ替えて運ぶ（設計の原則3。F13②・F1012-18）
// colors=null は「印だけ外す」（使用可否の下見用。targetRequirement が使う）
function mapRevealedColor(action: EffectAction, colors: Color[] | null): EffectAction {
    let a = action
    const filter = (a as { filter?: TargetFilter }).filter
    if (filter?.colorNotInRevealed) {
        const { colorNotInRevealed: _dropped, ...rest } = filter
        a = { ...a, filter: colors !== null ? { ...rest, colorNotIn: colors } : rest } as EffectAction
    }
    const pick = (a as { pick?: CardPick }).pick
    if (pick?.sameColorAsRevealed) {
        const { sameColorAsRevealed: _dropped, ...rest } = pick
        a = { ...a, pick: colors !== null ? { ...rest, color: colors } : rest } as EffectAction
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => mapRevealedColor(x, colors)) }
    if (a.type === "if") {
        return {
            ...a,
            then: mapRevealedColor(a.then, colors),
            ...(a.else !== undefined ? { else: mapRevealedColor(a.else, colors) } : {}),
        }
    }
    if (a.type === "pay") {
        return {
            ...a,
            cost: mapRevealedColor(a.cost, colors),
            then: mapRevealedColor(a.then, colors),
        }
    }
    return a
}

// オープンしたカードの色を then の絞り込みへ入れてから解決する形にする
export function bindRevealedColors(action: EffectAction, colors: Color[]): EffectAction {
    return mapRevealedColor(action, colors)
}

// 色の印だけを外す（使用可否の判定で、色が分からないまま候補の有無だけを見るため）
export function stripRevealedColor(action: EffectAction): EffectAction {
    return mapRevealedColor(action, null)
}

// 相手の手札を見る。count:1 は「内容を見ないで選び」その内容だけを見る。
// **どの1枚を選ぶかはランダム**（SEMANTICS_AUDIT.md §3.14。見る側が並び順から内容を推測できないため）
const peekOpponentHandHandler: ActionHandler<"peekOpponentHand"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const player = state.players[owner]
    const target = state.players[opp]
    if (target.hand.length === 0) {
        log(state, `${sourceName}：${target.name}の手札がなく、発動しなかった。`)
        return
    }
    if (action.count === "all") {
        // 手札全体が分かるので、前に見た記録は今の手札で置き換える
        player.peekedOpponentCardIds = [...target.hand]
        recordMoved(state, [...target.hand])
        log(state, `${player.name}は${target.name}の手札${target.hand.length}枚すべての内容を見た。`)
        return
    }
    const peeked = target.hand[Math.floor(Math.random() * target.hand.length)]!
    if (!player.peekedOpponentCardIds) player.peekedOpponentCardIds = []
    player.peekedOpponentCardIds.push(peeked)
    // 見たカードを lastMoved に載せる（peekOpponentBurst と同じ形。直後の maxCostAsLast が「そのコスト以下」を読める。BS25-083）
    recordMoved(state, [peeked])
    // ログには**カード名を出さない**（両者が読むため。見た本人は PlayerView から知る）
    log(state, `${player.name}は${target.name}の手札1枚の内容を見た。`)
}

// 相手のデッキの1番上を見るだけ（並びは変えない。見終わったら戻すので動かさない）
// ログには**カード名を出さない**（両者が読むため）
const peekOpponentDeckTopHandler: ActionHandler<"peekOpponentDeckTop"> = (ctx) => {
    const { state, owner, opp, sourceName } = ctx
    const target = state.players[opp]
    if (target.deck.length === 0) {
        log(state, `${sourceName}：${target.name}のデッキがなく、見られなかった。`)
        return
    }
    state.players[owner].peekedOpponentDeckTop = { cardId: target.deck[0]!, deckLength: target.deck.length }
    log(state, `${state.players[owner].name}は${target.name}のデッキの1番上の内容を見た。`)
}

const peekOpponentBurstHandler: ActionHandler<"peekOpponentBurst"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const target = state.players[opp]
    if (target.burst === null) {
        log(state, `${sourceName}：${target.name}はバーストをセットしておらず、発動しなかった。`)
        return
    }
    // BS43-071 Q7064・BS44-012 Q7168・CB10-065 Q13940：効果を受けないバーストは表にして確認させた後、再び裏向きでセットに戻す（見たことにならず、後続の破棄等に繋げない）
    if (burstCardIgnoresEffects(state, opp, target.burst, owner)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}のバースト「${getCard(target.burst).name}」は効果を受けないため、表にして確認させた後、再び裏向きでセットした。`)
        return
    }
    state.players[owner].peekedOpponentBurstCardId = target.burst
    recordMoved(state, [target.burst]) // 「コスト6以上のとき破棄」など、見た内容で続きを分けるため（見た本人だけが知る内容は log に出さない）
    log(state, `${state.players[owner].name}は${target.name}のバーストの内容を見た。`)
    if (action.then) {
        // 見たバーストの色（colorAs 込み）を action へ載せて続きへ渡す。1色でも重なれば「同じ色」（Q13938）
        const colors = cardColorsInZone(getCard(target.burst), "other")
        ctx.resolve({ type: "sequence", actions: action.then.map((next) => bindRevealedColors(next, colors)) })
    }
}

const revealOpponentBurstHandler: ActionHandler<"revealOpponentBurst"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const target = state.players[opp]
    if (target.burst === null) {
        log(state, `${sourceName}：${target.name}はバーストをセットしておらず、オープンできなかった。`)
        return
    }
    if (burstCardIgnoresEffects(state, opp, target.burst, owner)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}のバースト「${getCard(target.burst).name}」は効果を受けないためオープンされず、表にして確認させた後、再び裏向きでセットした。`)
        return
    }
    recordMoved(state, [target.burst])
    log(state, `${target.name}のバースト（${getCard(target.burst).name}）をオープンした。`)
    // 後続（then）は、開いたカードの色を絞り込みへ入れてから、sequence 1つとして解決する。
    // for で1つずつ ctx.resolve すると、対話で1つ目が選択待ちで suspend してもループが止まらず、
    // 選ぶ前に2つ目を解決してしまう。sequence なら resolveInOrder が残りを再開フレームに積む。
    if (action.then) {
        const colors = getCard(target.burst).colors
        ctx.resolve({ type: "sequence", actions: action.then.map((next) => bindRevealedColors(next, colors)) })
    }
}

const revealHandCardHandler: ActionHandler<"revealHandCard"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const hand = state.players[owner].hand
    const reveal = (i: number): void => {
        recordMoved(state, [hand[i]!])
        log(state, `${state.players[owner].name}は手札の${getCard(hand[i]!).name}を相手に見せた。`)
    }
    if (chosenCardIndex !== undefined) {
        reveal(chosenCardIndex)
        return
    }
    const indices = hand.flatMap((id, i) => (matchesPick(id, action.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), ctx.sourceCardId) ? [i] : []))
    if (indices.length === 0) {
        log(state, `${sourceName}：見せられる手札がなかった。`)
        return
    }
    if (state.interactiveTargets) {
        requestCardChoice(state, owner, `${sourceName}：相手に見せる手札を選んでください`, "hand", indices, false, action, self)
        return
    }
    reveal(indices[0]!)
}

// 自分のデッキの上 count 枚を自分だけが見て、takeToHand 枚を手札に加え、残りを好きなだけ下へ置き、残りを好きな順で上に戻す（BS33-064）。
// Q22701：相手は内容を見られない。選択は kind:"card" cardZone:"deck" で出し、
// カードIDは viewFor が選ぶ本人の view にだけ付ける。action には位置（添字）だけを運ぶ
// （相手視点の選択待ちにも action は残るため、IDを載せると漏れる）。
// デッキは選び終わるまで動かさないので添字は安定する。非対話では順番を変えない（0枚を下へ・同じ順で上へ、も正しい選択）
const peekOwnDeckTopHandler: ActionHandler<"peekOwnDeckTop"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOrder } = ctx
    const player = state.players[owner]
    const count = Math.min(action.count, player.deck.length)
    if (count <= 0) {
        log(state, `${sourceName}：デッキがなく、見るカードがなかった。`)
        return
    }
    const capRem = handGainCapRemaining(state, { pid: owner, from: "deck", cause: "effect", srcType: ctx.srcType })
    const takeCount = action.takeToHand > 0 && handGainDenial(state, { pid: owner, from: "deck", cause: "effect", srcColors: ctx.srcColors }) === null
        ? Math.min(action.takeToHand, count, capRem ?? Infinity)
        : 0
    const matchesActionPick = (i: number): boolean =>
        action.pick === undefined || matchesPick(player.deck[i]!, action.pick, undefined, ctx.sourceCardId, state, owner, self)
    const bottom = action.bottom ?? []
    const autoTakeIndices = Array.from({ length: count }, (_, i) => i).filter(matchesActionPick).slice(0, takeCount)
    const taken = [
        ...(action.taken ?? (state.interactiveTargets ? [] : autoTakeIndices)),
        ...(action.stage === "take" && chosenCardIndex !== undefined && chosenCardIndex < count && matchesActionPick(chosenCardIndex) && !action.taken?.includes(chosenCardIndex) ? [chosenCardIndex] : []),
    ]
    const remaining = Array.from({ length: count }, (_, i) => i).filter((i) => !bottom.includes(i) && !taken.includes(i))
    const ask = (prompt: string, indices: number[], optional: boolean, next: typeof action, orderPick = false): void => {
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt,
            candidates: [],
            cardZone: "deck",
            cardOwner: owner,
            cardIndices: indices,
            // デッキの中身は orderPick.cardIds で選ぶ本人にだけ届く（相手視点ではマスクされる）
            ...(orderPick ? { orderPick: { keys: indices.map(String), cardIds: indices.map((i) => player.deck[i]!) } } : {}),
            optional,
            resolveOnSkip: true,
            action: next,
            selfInstanceId: self ? self.instanceId : null,
        })
    }
    const finish = (topOrder: number[], bottomOrder: number[] = bottom): void => {
        const top = player.deck.splice(0, count)
        onDeckRemoveTop(player, count)
        // 下へ置く分は選んだ順に1枚ずつ下へ置いたものとして並べる
        for (const i of bottomOrder) player.deck.push(top[i]!)
        player.deck.unshift(...topOrder.map((i) => top[i]!))
        // 見てから戻したカードは裏向き（オープンして戻すときと同じ扱い。Q5572）
        onDeckInsertAt(player, 0, topOrder.length)
        // ログには見せて加えたカードだけ名前を出す（見せずに戻したカードは秘密のまま。Q14544）
        if (action.revealToTake === true && taken.length > 0) {
            const shown = taken.map((i) => getCard(top[i]!).name).join("・")
            log(state, `${player.name}は${sourceName}でデッキの上${count}枚を見て、${shown}を相手に見せて手札に加え、${bottomOrder.length}枚をデッキの下に置いた。`)
        } else {
            log(state, `${player.name}は${sourceName}でデッキの上${count}枚を見て、${taken.length > 0 ? `${taken.length}枚を手札に加え、` : ""}${bottomOrder.length}枚をデッキの下に置いた。`)
        }
        if (taken.length === 0) return
        player.hand.push(...taken.map((i) => top[i]!))
        recordEffectHandGain(state, owner, taken.length)
        notifyHandGained(state, owner, taken.length)
    }
    if (!state.interactiveTargets) {
        finish(remaining)
        return
    }
    // revealToTake:true で相手に見せずに戻す選択（stage:"take" でスキップ）をした場合は、手札加算を打ち切って下/上選択へ進む（Q14544）
    const skippedRevealTake = action.revealToTake === true && action.stage === "take" && chosenCardIndex === undefined
    if (!skippedRevealTake && action.stage !== "bottom" && action.stage !== "top" && taken.length < takeCount) {
        const takeCandidates = remaining.filter(matchesActionPick)
        if (takeCandidates.length > 0) {
            const prompt = action.revealToTake === true
                ? `${sourceName}：デッキの上${count}枚を見ています。相手に見せて手札に加えるカードを選んでください（選ばなければ見せずに戻します）`
                : `${sourceName}：デッキの上${count}枚を見ています。手札に加えるカードを選んでください`
            ask(prompt, takeCandidates, action.revealToTake === true, { ...action, stage: "take", taken })
            return
        }
    }
    if (remaining.length === 0) {
        finish([])
        return
    }
    if (action.stage === "top") {
        // 上に戻す順：先に選んだカードが一番上。順番は1回で全部受ける（#1784）
        const order = chosenOrder !== undefined ? chosenOrder.map(Number).filter((i) => remaining.includes(i)) : remaining
        finish(order.length === remaining.length ? order : remaining)
        return
    }
    if (action.stage === "bottom" && chosenCardIndex !== undefined && remaining.includes(chosenCardIndex)) {
        const nextBottom = [...bottom, chosenCardIndex]
        const rest = remaining.filter((i) => i !== chosenCardIndex)
        if (rest.length === 0) {
            finish([], nextBottom)
            return
        }
        // 続けて下へ置くか聞く（スキップで上に戻す順へ）
        ask(`${sourceName}：続けてデッキの下に置くカードを選んでください（選ばなければ残りを上に戻します）`, rest, true, { ...action, stage: "bottom", bottom: nextBottom })
        return
    }
    if (action.stage === "bottom") {
        // スキップ（resolveOnSkip で chosenCardIndex なし）：下へ置く分は確定し、上に戻す順へ
        if (remaining.length >= 2) {
            ask(`${sourceName}：デッキの上に戻す順番（先に選んだカードが上）`, remaining, false, { ...action, stage: "top" }, true)
            return
        }
        finish(remaining)
        return
    }
    ask(`${sourceName}：デッキの上${count}枚を見ています。下に置くカードを選んでください（選ばなければ残りを上に戻します）`, remaining, true, { ...action, stage: "bottom", bottom: [], taken })
}

const handlers = {
    revealHandCard: revealHandCardHandler,
    revealOpponentBurst: revealOpponentBurstHandler,
    peekOpponentBurst: peekOpponentBurstHandler,
    peekOpponentHand: peekOpponentHandHandler,
    peekOpponentDeckTop: peekOpponentDeckTopHandler,
    peekOwnDeckTop: peekOwnDeckTopHandler,
} satisfies Partial<ActionRegistry>

export default handlers
