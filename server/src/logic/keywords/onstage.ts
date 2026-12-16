// 【オンステージ】の戻しをネクサスの疲労で代える（globalConstraint "onstageReturnSubstitute"。BSC18-039-1）。
// 転召の tenshoCoreSubstitute と同じ作法：聞くのは払う時点、止めるのは戻す処理だけ。
// 疲労させる側ではスピリットはフィールドに残り、pay の then（召喚とドロー）だけを解決する。
// 残ったスピリットにアタック禁止の印は付けない（確定規則180行目。回復状態ならそのあとアタックも
// 【オンステージ】の再使用もできる。2回目はネクサスが疲労しているのでデッキの下に戻る）
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { onstageSubstituteSource } from "../../../../shared/rules/onstage"
import { findNexus, getCard, log } from "../GameState"
import { requestChoice, resolveAction } from "../EffectModules"

// 選択肢ラベル。再開ハンドラと共有する（転召の TENSHO_SUBSTITUTE_* と同じ形）
export const ONSTAGE_SUBSTITUTE_REST = "ネクサスを疲労させて、デッキの下に戻したものとして扱う"
export const ONSTAGE_SUBSTITUTE_RETURN = "デッキの下に戻す"

// 【オンステージ】の起動能力の解決入口（doActivateAbility から）。
// 代えられる発生源が無ければ false（呼び出し側が通常どおり解決する）。
// markedAction は markPayConfirmed 済みの effect.action
export function tryOnstageSubstitute(
    state: GameState,
    pid: PlayerId,
    host: CardInstance,
    effect: Extract<EffectDef, { kind: "activated" }>,
    markedAction: EffectAction,
    // 解決完了後に続ける手順（キーワード発揮の印など）。肩代わり側は then だけ、
    // 戻す側は full を解決するので、どちらにも末尾として付ける
    after: EffectAction[] = [],
): boolean {
    if (effect.keyword !== "onstage") return false
    // 戻す処理が pay のコスト（自身をデッキの下へ）の形のときだけ代えられる
    if (markedAction.type !== "pay") return false
    const cost = markedAction.cost
    if (cost.type !== "return" || cost.to !== "deckBottom" || cost.target !== "self") return false
    const nexus = onstageSubstituteSource(state, pid)
    if (!nexus) return false
    if (state.interactiveTargets) {
        requestChoice(
            state,
            pid,
            `${getCard(host.cardId).name}：${getCard(nexus.cardId).name}を疲労させて、デッキの下に戻したものとして扱いますか？`,
            [],
            false,
            { type: "onstageSubstituteChoice", nexusInstanceId: nexus.instanceId, then: after.length > 0 ? { type: "sequence", actions: [markedAction.then, ...after] } : markedAction.then, full: after.length > 0 ? { type: "sequence", actions: [markedAction, ...after] } : markedAction },
            host,
            "option",
            [ONSTAGE_SUBSTITUTE_REST, ONSTAGE_SUBSTITUTE_RETURN],
        )
        return true
    }
    // 非対話（AI・テスト）は疲労させる側を選ぶ決定的簡略化（転召の置換と同じ）
    applyOnstageSubstitute(state, pid, host, nexus, after.length > 0 ? { type: "sequence", actions: [markedAction.then, ...after] } : markedAction.then)
    return true
}

// ネクサスを疲労させ（コストなので exhaustSpirit を通さず状態だけ変える。BS12-061 と同じ）、
// スピリットを残したまま then だけを解決する
function applyOnstageSubstitute(
    state: GameState,
    pid: PlayerId,
    host: CardInstance,
    nexus: CardInstance,
    then: EffectAction,
): void {
    nexus.isRested = true
    log(
        state,
        `${getCard(nexus.cardId).name}を疲労させ、${getCard(host.cardId).name}をデッキの下に戻したものとして扱った。`,
    )
    resolveAction(state, pid, host, then)
}

const onstageSubstituteChoiceHandler: ActionHandler<"onstageSubstituteChoice"> = (ctx, action) => {
    const { state, owner, self, chosenOption } = ctx
    // 置換の任意発動のpendingChoice再開専用（cards.jsonには書かない）。
    // selfには【オンステージ】を発揮したスピリットが渡る
    if (!self) return
    if (chosenOption === ONSTAGE_SUBSTITUTE_REST) {
        const nexus = findNexus(state.players[owner], action.nexusInstanceId)
        if (nexus && !nexus.isRested) {
            applyOnstageSubstitute(state, owner, self, nexus, action.then)
            return
        }
    }
    // 「デッキの下に戻す」側（ネクサスが疲労済み・不在のときも含む）：pay 全体を通常どおり解決する
    ctx.resolve(action.full)
}

const handlers = { onstageSubstituteChoice: onstageSubstituteChoiceHandler } satisfies Partial<ActionRegistry>

export default handlers
