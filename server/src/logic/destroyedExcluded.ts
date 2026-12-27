// F47-37・F47-38（BSC32-034-1 敗者必滅）：消滅/破壊されたスピリット/アルティメット/ブレイヴの
// トラッシュ行き先をゲーム除外へ置き換える継続効果（globalConstraint "destroyedVanishedToExcluded"）の
// 判定と、除外したカード1枚ごとの誘発の通知入口はここ1か所。
//
// 読むのは破壊・消滅の確定だけ：
// - removal.ts commitPendingDestruction（ホスト本体・煌臨元・分身の元カード。合体ブレイヴは
//   行き先 "excluded" を brave.ts の「残す」確認へ運ぶ）
// - brave.ts resumeBraveDestroy（合体ブレイヴだけの破壊）／sendUnkeptBrave（残さないブレイヴ）
// バウンス・復活の振り替え・ネクサスの破壊/消滅・下のカードの破棄・合体条件不成立の分離は
// 消滅/破壊ではないので読まない。
//
// 除外したカードは持ち主の excludedCards（公開情報。両者の画面に一覧が出る。Q26193・Q26194）に置く。
// 誘発は派生の束（holdDerived）に入り、解決順はターンプレイヤーが決める今の形に乗る。
// 待ちが捨てられた場合（ステップ終了・【ゼロカウンター】・勝敗決定・効果の無効化）は
// 誘発だけが消え、除外したカードは除外置き場に残る。
// ブレイヴの「残す」確認が捨てられた場合も同じで、行き先は確認の答えが出るまで決まらず、
// 答えが出ればその行き先（除外）へ置かれる。勝敗決定で確認ごと消えた場合はゲーム終了が先。
import { noteCoverage } from "../../../shared/coverage"
import { randomId } from "../../../shared/randomId"
import { instKind, effectSources } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { COST_PAYMENT, heldEffectId, holdDerived } from "./derivedSettle"
import { currentLevel, findInstanceAnywhere, getCard, log } from "./GameState"

export type DestroyedVanishedKind = "spirit" | "ultimate" | "brave"

type ExcludedEffect = Extract<EffectDef, { kind: "globalConstraint" }> & {
    constraint: Extract<Extract<EffectDef, { kind: "globalConstraint" }>["constraint"], { type: "destroyedVanishedToExcluded" }>
}

export interface DestroyedExcludedSource {
    pid: PlayerId
    source: CardInstance
    effect: ExcludedEffect
}

// ownerPid の kind の個体が消滅/破壊されてトラッシュに置かれる場面で、
// 行き先を除外へ置き換えている発生源を全部返す（両陣営。発生源が複数あれば全部が効き、
// 誘発も発生源ごとに発揮する。Q26197）
export function destroyedVanishedExcludedSources(
    state: GameState,
    ownerPid: PlayerId,
    kind: DestroyedVanishedKind,
): DestroyedExcludedSource[] {
    const sources: DestroyedExcludedSource[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "destroyedVanishedToExcluded") continue
                if (!effect.constraint.kinds.includes(kind)) continue
                if (effect.constraint.side === "own" && pid !== ownerPid) continue
                if (effect.constraint.side === "opponent" && pid === ownerPid) continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                sources.push({ pid, source, effect: effect as ExcludedEffect })
            }
        }
    }
    return sources
}

// 消滅/破壊の確定（removal.ts）で、ホスト本体と合体ブレイヴの行き先が除外になるか。
// デッキの下・手札への振り替えが既に決まっている個体はトラッシュに置かれないので対象外
// （振り替え同士の優先は既存の toDeckBottom ＞ toHand の並びに除外を最後に足した形）。
// 合体ブレイヴはホストと別に見る（ホストがデッキの下へ行っても、残さないブレイヴは
// トラッシュ行きなので除外される。Q26195）
export function destroyedVanishedDestination(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    opts: { token: boolean; toDeckBottom: boolean; toHand: boolean },
): { excludedSources: DestroyedExcludedSource[]; toExcluded: boolean; braveToExcluded: boolean } {
    const hostKind: DestroyedVanishedKind = getCard(inst.cardId).type === "brave" ? "brave" : instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    const excludedSources = !opts.token && !opts.toDeckBottom && !opts.toHand ? destroyedVanishedExcludedSources(state, ownerPid, hostKind) : []
    const vanishToExcluded = !opts.token && !opts.toDeckBottom && !opts.toHand && inst.waiting?.kind === "vanish" && inst.waiting.vanishTo === "excluded"
    return {
        excludedSources,
        toExcluded: excludedSources.length > 0 || vanishToExcluded,
        braveToExcluded: !opts.toHand && (destroyedVanishedExcludedSources(state, ownerPid, "brave").length > 0 || vanishToExcluded),
    }
}

// 消滅/破壊の確定でトラッシュに置かれるはずだったカードを除外置き場へ置き、
// カード1枚ごとに、条件に合う発生源の誘発を派生の束へ積む。
// sources が空でも除外へ置く（ブレイヴの行き先は「残す」確認の前に決まっており、
// 確認の間に発生源が場を離れても行き先は変わらない。その場合は誘発だけが出ない）
export function placeCardsExcludedByDestroyedVanished(
    state: GameState,
    ownerPid: PlayerId,
    cardIds: string[],
    sources: DestroyedExcludedSource[],
): void {
    if (cardIds.length === 0) return
    const player = state.players[ownerPid]
    for (const { effect } of sources) noteCoverage(effect, "globalConstraint")
    const items: CollectedTrigger[] = []
    for (const cardId of cardIds) {
        player.excludedCards.push(cardId)
        log(state, `${player.name}の${getCard(cardId).name}は、トラッシュに置くかわりにゲームから除外された。`)
        // 本来のコストはカードに書かれているコスト。合体ブレイヴ・煌臨元も1枚ずつ見る（Q26195・Q26196）
        const printedCost = getCard(cardId).cost
        for (const { pid, source, effect } of sources) {
            const onExcluded = effect.constraint.onExcluded
            if (onExcluded === null) continue
            if (onExcluded.side === "own" && pid !== ownerPid) continue
            if (onExcluded.side === "opponent" && pid === ownerPid) continue
            if (printedCost < onExcluded.minPrintedCost) continue
            const action = {
                type: "onExcludedByDestroyedVanishedInternal" as const,
                sourceInstanceId: source.instanceId,
                sourceCardId: source.cardId,
                effectId: effect.id,
                action: onExcluded.action,
            }
            items.push({
                key: `onExcludedByDestroyedVanished:${pid}:${source.instanceId}:${effect.id}:${cardId}:${randomId()}`,
                label: `${state.players[pid].name}の${getCard(source.cardId).name}`,
                frame: { kind: "action", selfInstanceId: null, actorPid: pid, action },
                run: () => {
                    throw new Error("派生の項目は frame で解決する（run は使わない）")
                },
            })
        }
    }
    if (items.length > 0 && !state.winner) holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
}

export const onExcludedByDestroyedVanishedInternalHandler: ActionHandler<"onExcludedByDestroyedVanishedInternal"> = (ctx, action) => {
    const { state } = ctx
    if (state.winner) return
    const card = getCard(action.sourceCardId)
    const source = findInstanceAnywhere(state, action.sourceInstanceId)
    ctx.resolve(action.action, {
        self: source ?? null,
        sourceCardId: action.sourceCardId,
        sourceType: card.type,
        sourceColors: card.colors,
    })
}
