// 概念: 【アイカツオンステージ】で手元に置くカードの変更（B35-13・BSC35-XA01 Q12438）。
// 継続効果 kind:"aikatsuOnstagePickChange" が有効な間（発生源の Lv・自分のアタックステップ）、
// 自分の【アイカツオンステージ】の手元に置くカードの pick に、変更先
// （系統をすべて持つスピリットカード。発揮するスピリットと同じカード名を含むものは除く）を
// anyOf で並べる。どちらを選ぶかは手元に置くカードを選ぶ時点で決まるので、
// 変更するかどうかを別に聞く確認は出さない。条件が外れれば元の pick のまま。
import { noteCoverage } from "../../../../shared/coverage"
import { entryActive } from "../../../../shared/rules/effectStop"
import { effectSources } from "../../../../shared/rules/level"
import type { CardInstance, CardPick, EffectAction, GameState, Keyword, PlayerId } from "../../type"
import { currentLevel, getCard } from "../GameState"

// 有効な変更先 pick。無ければ undefined。
// 同名除外は元の pick の nameIncludes（発揮するスピリットの名前）で見る。
// 元の pick に nameIncludes が無い形では、発揮するスピリットのカード名そのもので除く
function changedPick(state: GameState, owner: PlayerId, performer: CardInstance, original: CardPick | undefined): CardPick | undefined {
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "aikatsuOnstagePickChange") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && owner !== state.turnPlayer) continue
            if (effect.phaseTurn.turn === "opponent" && owner === state.turnPlayer) continue
            noteCoverage(effect, "aikatsuOnstagePickChange")
            const exclude = original?.nameIncludes ?? getCard(performer.cardId).name
            return { cardType: effect.pick.cardType, familyAll: effect.pick.familyAll, nameNotContains: exclude }
        }
    }
    return undefined
}

// 【アイカツオンステージ】のエントリの action のうち、手札から手元に置く moveCards の pick を書き換える。
// 形が想定と違う（手元に置く手が無い）ときは元のままにする
export function wrapAikatsuOnstagePick(
    state: GameState,
    owner: PlayerId,
    action: EffectAction,
    keyword: Keyword | undefined,
    performer: CardInstance,
): EffectAction {
    if (keyword !== "aikatsuOnstage") return action
    if (action.type !== "sequence") return action
    const at = action.actions.findIndex((a) => a.type === "moveCards" && a.from === "hand" && a.dest === "tegamoto")
    if (at === -1) return action
    const move = action.actions[at]!
    if (move.type !== "moveCards") return action
    const changed = changedPick(state, owner, performer, move.pick)
    if (changed === undefined) return action
    const pick: CardPick = move.pick === undefined ? changed : { anyOf: [move.pick, changed] }
    const actions = action.actions.map((a, i) => (i === at ? { ...move, pick } : a))
    return { ...action, actions }
}
