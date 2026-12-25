// 【オンステージ】の戻しを疲労で代える（globalConstraint "onstageReturnSubstitute"。BSC18-039-1・BSC23-X02-2）。
// 転召の tenshoCoreSubstitute と同じ作法：聞くのは払う時点、止めるのは戻す処理だけ。
// 疲労させる側ではスピリットはフィールドに残り、pay の then（召喚とドロー）だけを解決する。
// 残ったスピリットにアタック禁止の印は付けない（確定規則180行目。回復状態ならそのあとアタックも
// 【オンステージ】の再使用もできる。2回目はネクサスが疲労しているのでデッキの下に戻る）
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { onstageSubstituteOptions } from "../../../../shared/rules/onstage"
import { findNexus, findSpirit, getCard, log } from "../GameState"
import { requestChoice, resolveAction } from "../EffectModules"
import { exhaustDenial } from "../exhaustGate"

// 選択肢ラベル。再開ハンドラと共有する（転召の TENSHO_SUBSTITUTE_* と同じ形）
export const ONSTAGE_SUBSTITUTE_REST = "ネクサスを疲労させて、デッキの下に戻したものとして扱う"
export const ONSTAGE_SUBSTITUTE_REST_SUBJECT = "このスピリットを疲労させて、デッキの下に戻したものとして扱う"
export const ONSTAGE_SUBSTITUTE_RETURN = "デッキの下に戻す"

function labelForSubstitute(source: CardInstance, restTarget: "self" | "subject"): string {
    if (restTarget === "subject") return ONSTAGE_SUBSTITUTE_REST_SUBJECT
    return getCard(source.cardId).type === "nexus"
        ? ONSTAGE_SUBSTITUTE_REST
        : `${getCard(source.cardId).name}を疲労させて、デッキの下に戻したものとして扱う`
}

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
    // 「効果では疲労しない」はコストの疲労も止める（Q22553）。対象はスピリットだけ（ネクサスは止めない）
    const options = onstageSubstituteOptions(state, pid, host).filter((opt) => {
        const target = opt.restTarget === "subject" ? host : opt.source
        if (getCard(target.cardId).type === "nexus") return true
        return exhaustDenial(state, { ownerPid: pid, target, cause: { kind: "cost", actorPid: pid, sourceType: getCard(opt.source.cardId).type } }) === null
    })
    if (options.length === 0) return false
    const thenAction: EffectAction = after.length > 0 ? { type: "sequence", actions: [markedAction.then, ...after] } : markedAction.then
    const fullAction: EffectAction = after.length > 0 ? { type: "sequence", actions: [markedAction, ...after] } : markedAction
    if (state.interactiveTargets) {
        const choices = options.map((opt) => ({
            label: labelForSubstitute(opt.source, opt.restTarget),
            exhaustInstanceId: opt.restTarget === "subject" ? host.instanceId : opt.source.instanceId,
            restTarget: opt.restTarget,
        }))
        const prompt = options.length === 1
            ? `${getCard(host.cardId).name}：${getCard(options[0]!.restTarget === "subject" ? host.cardId : options[0]!.source.cardId).name}を疲労させて、デッキの下に戻したものとして扱いますか？`
            : `${getCard(host.cardId).name}：デッキの下に戻す代わりに疲労させる方法を選んでください`
        requestChoice(
            state,
            pid,
            prompt,
            [],
            false,
            { type: "onstageSubstituteChoice", choices, then: thenAction, full: fullAction },
            host,
            "option",
            [...choices.map((c) => c.label), ONSTAGE_SUBSTITUTE_RETURN],
            undefined,
            undefined,
            options.length > 1 ? { optionCards: [...options.map((opt) => ({ cardId: (opt.restTarget === "subject" ? host : opt.source).cardId, zone: "field" as const })), null] } : undefined,
        )
        return true
    }
    // 非対話（AI・テスト）は先頭の疲労させる側を選ぶ決定的簡略化（転召の置換と同じ）
    const first = options[0]!
    const target = first.restTarget === "subject" ? host : first.source
    applyOnstageSubstitute(state, pid, host, target, thenAction)
    return true
}

// 対象を疲労させ（コストなので exhaustSpirit を通さず状態だけ変える。BS12-061 と同じ）、
// スピリットを残したまま then だけを解決する
function applyOnstageSubstitute(
    state: GameState,
    pid: PlayerId,
    host: CardInstance,
    exhaustTarget: CardInstance,
    then: EffectAction,
): void {
    exhaustTarget.isRested = true
    log(
        state,
        `${getCard(exhaustTarget.cardId).name}を疲労させ、${getCard(host.cardId).name}をデッキの下に戻したものとして扱った。`,
    )
    resolveAction(state, pid, host, then)
}

const onstageSubstituteChoiceHandler: ActionHandler<"onstageSubstituteChoice"> = (ctx, action) => {
    const { state, owner, self, chosenOption } = ctx
    // 置換の任意発動のpendingChoice再開専用（cards.jsonには書かない）。
    // selfには【オンステージ】を発揮したスピリットが渡る
    if (!self) return
    const picked = action.choices.find((c) => c.label === chosenOption)
    if (picked) {
        const target = picked.restTarget === "subject"
            ? self
            : (findNexus(state.players[owner], picked.exhaustInstanceId) ?? findSpirit(state.players[owner], picked.exhaustInstanceId))
        if (target && !target.isRested) {
            applyOnstageSubstitute(state, owner, self, target, action.then)
            return
        }
    }
    // 「デッキの下に戻す」側（対象が疲労済み・不在のときも含む）：pay 全体を通常どおり解決する
    ctx.resolve(action.full)
}

const handlers = { onstageSubstituteChoice: onstageSubstituteChoiceHandler } satisfies Partial<ActionRegistry>

export default handlers
