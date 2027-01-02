// 指定の段：同時に指定された対象が出そろった時点で、持ち主の付け替え（kind:"targetRedirect"）を挟む（docs/design/TARGET_REDIRECT.md）。
// 魔導書（bothSides・side）は未対応。Q23559〜Q23568
import type { CardInstance, EffectAction, PlayerId, ResolvedTargetFilter } from "../type"
import type { EffectAttempt } from "../../../shared/rules"
import { effectActiveAtLevel, effectSourceTypeMatches, effectSources, matchesTarget } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionCtx } from "./actions/types"
import type { PickProgress } from "./pickTargets"
import { currentLevel, getCard, log, suspend, findBattler } from "./GameState"
import { findSpiritAny, gateTargetedApply, isResisted } from "./EffectModules"
import { askRedirectOrKagemusha, kagemushaHandCandidates, kourinOriginRedirectCandidates } from "./kagemusha"
import { askHandRedirectOther, askTargetProtectSummon, handRedirectOtherCandidates, protectSummonHandCandidates } from "./targetProtectSummon"

type RedirectEffect = Extract<NonNullable<ReturnType<typeof getCard>["effects"]>[number], { kind: "targetRedirect" }>
interface RedirectOffer { source: CardInstance; effect: RedirectEffect; options: string[] }

// 選べるのは、その指定の候補に入り、効果を受けられるもの。選ばれていない個体も選べる（Q23560・Q23562・Q23564）。
// 確認を出すときと、答えを受け取るときで同じ集合を使う。bothSides・side は 3b で足す（今は起きない扱い）
function redirectOffers(state: ActionCtx["state"], holder: PlayerId, srcType: ActionCtx["srcType"], ids: string[], candidates: string[], attempt: EffectAttempt, rensa?: true, srcExtraTypes?: ActionCtx["srcExtraTypes"]): RedirectOffer[] {
    // 場の付け替え（魔王城・サンク系）はバースト効果そのもの（Q23567）と【連鎖】の部分（Q23568）を付け替えられない
    if (state.currentEffectSource?.burst === true || rensa === true) return []
    const spirits = state.players[holder].field.spirits
    const offers: RedirectOffer[] = []
    for (const source of effectSources(state, holder)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "targetRedirect" || effect.includes === "bothSides" || effect.to === "side" || effect.to === "summoned" || effect.to === "summonedAndRedesignate" || effect.to === "chosenOwnOtherThanSummoned") continue
            if (!effectActiveAtLevel(effect.levels, currentLevel(source).level)) continue
            if (effect.turn !== undefined && (effect.turn === "own") !== (holder === state.turnPlayer)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (!effectSourceTypeMatches(effect.sourceTypes as never, srcType, srcExtraTypes)) continue
            const inc = effect.includes
            const involved = inc === "self"
                ? ids.includes(source.instanceId)
                : spirits.some((s) => ids.includes(s.instanceId) && (inc === "own" || matchesTarget(state, holder, s, inc.filter as unknown as ResolvedTargetFilter)))
            if (!involved) continue
            const options = effect.to === "self"
                // 自分1体に絞り込む結果が今と同じ（対象が発生源だけ）なら聞く意味がない
                ? spirits.filter((s) => s.instanceId === source.instanceId && !(ids.length === 1 && ids[0] === s.instanceId)
                    && (effect.requireReceivable !== true || candidates.includes(s.instanceId)) && !isResisted(state, holder, s, attempt)).map((s) => s.instanceId)
                : spirits.filter((s) => (effect.requireReceivable !== true || candidates.includes(s.instanceId)) && !isResisted(state, holder, s, attempt)).map((s) => s.instanceId)
            if (options.length > 0) offers.push({ source, effect, options })
        }
    }
    return offers
}

// 戻り値：そのまま進めるなら対象、確認を出したら null（呼び出し側は中断する）。
// 再入（picked.settled）は持ち主の答えを反映する。picked が既にあるとき（耐性の確認の途中など）は決定済みなので触らない
export function settleTargets(
    ctx: ActionCtx,
    action: EffectAction & PickProgress,
    ids: string[],
    candidates: string[],
    attempt: EffectAttempt,
    // 自動で1体に決まったときの対象。対象保護召喚の確認から戻る先にだけ使う（ctx.targetInstanceId に入れると、ほかの確認が「もう選んだ」と見て飛ばされる）
    settledOneId?: string,
): string[] | null {
    const { state, owner, opp, self, srcType, sourceName } = ctx
    const holder = opp
    const holderSpirit = (id: string): CardInstance | undefined => findBattler(state.players[holder], id)
    if (action.picked?.settled === true) {
        // 【影武者】で召喚したスピリットへの付け替え再入：適用の時点で条件・耐性を判定し直す（Q956・Q957・Q5418）。
        // 普段の指定や魔王城・サンク系の経路ではここを通らない
        if (action.picked.redirectedTo !== undefined) {
            const targetId = action.picked.redirectedTo
            const sp = holderSpirit(targetId)
            if (!sp) return []
            if (isResisted(state, holder, sp, attempt)) {
                log(state, `${getCard(sp.cardId).name}は${sourceName}の効果を受けなかった。`)
                return []
            }
            if (!candidates.includes(targetId)) {
                log(state, `${getCard(sp.cardId).name}は${sourceName}の対象条件を満たさない。`)
                return []
            }
            return [targetId]
        }
        const pick = ctx.targetInstanceId
        const found = pick === undefined ? undefined : redirectOffers(state, holder, srcType, action.picked.ids, candidates, attempt, action.rensa, ctx.srcExtraTypes).find((o) => o.options.includes(pick))
        if (pick === undefined || !found) return ids
        noteCoverage(found.effect, "targetRedirect")
        log(state, `${sourceName}：効果の対象を${getCard(holderSpirit(pick)!.cardId).name}のみに変更した。`)
        return [pick]
    }
    if (action.picked !== undefined || owner === holder) return ids
    // すでに発揮している効果（バトル終了時・解決時の予約）には対象の変更を挟めない（Q965・Q968・Q8148）
    if (state.currentEffectSource?.alreadyActivated === true) return ids
    if (!ids.some((id) => holderSpirit(id) !== undefined)) return ids
    if (!action.protectChecked && state.interactiveTargets) {
        const protectOffers = protectSummonHandCandidates(state, holder, ids, attempt)
        if (protectOffers.length > 0) {
            askTargetProtectSummon(ctx.targetInstanceId === undefined && settledOneId !== undefined ? { ...ctx, targetInstanceId: settledOneId } : ctx, action, ids, protectOffers)
            return null
        }
    }
    if (!action.redirectOtherChecked && state.interactiveTargets) {
        const redirectOtherOffers = handRedirectOtherCandidates(state, holder, ids, attempt, ctx.srcInstanceId ?? ctx.self?.instanceId, ctx.sourceCardId)
        if (redirectOtherOffers.length > 0) {
            askHandRedirectOther(ctx.targetInstanceId === undefined && settledOneId !== undefined ? { ...ctx, targetInstanceId: settledOneId } : ctx, action, ids, redirectOtherOffers)
            return null
        }
    }
    const offers = redirectOffers(state, holder, srcType, ids, candidates, attempt, action.rensa, ctx.srcExtraTypes)
    const handKagemusha = state.interactiveTargets ? kagemushaHandCandidates(state, holder, srcType, ids, [], ctx.srcExtraTypes) : []
    const kourinRedirects = state.interactiveTargets ? kourinOriginRedirectCandidates(state, holder, srcType, ids, ctx.srcExtraTypes) : []
    if (offers.length === 0 && handKagemusha.length === 0 && kourinRedirects.length === 0) return ids
    // 発生源が自分自身へ付け替える効果は、強制（optional なし）か非対話なら確認なしで先頭のものを使う
    const auto = offers.find((o) => o.effect.to === "self" && (o.effect.optional !== true || !state.interactiveTargets))
    if (auto && handKagemusha.length === 0 && kourinRedirects.length === 0) {
        noteCoverage(auto.effect, "targetRedirect")
        log(state, `${getCard(auto.source.cardId).name}：${sourceName}の効果の対象を、このスピリットのみにした。`)
        return [auto.source.instanceId]
    }
    if (!state.interactiveTargets) return ids
    if (handKagemusha.length > 0 || kourinRedirects.length > 0) {
        askRedirectOrKagemusha(ctx, action, ids, offers, handKagemusha, kourinRedirects)
        return null
    }
    const options = [...new Set(offers.flatMap((o) => o.options))]
    const name = offers.length === 1 ? getCard(offers[0]!.source.cardId).name : "対象の付け替え"
    suspend(state, {
        pid: holder,
        kind: "target",
        prompt: `${name}：相手の効果の対象を、自分のスピリット1体だけに変更しますか？`,
        candidates: options,
        optional: true,
        resolveOnSkip: true,
        skipLabel: "付け替えない",
        action: { ...action, choosing: true as const, picked: { ids, passed: [], failed: [], settled: true } } as unknown as EffectAction,
        selfInstanceId: self ? self.instanceId : null,
        actorPid: owner,
    })
    return null
}

// 「すべて」のように、一覧を作ってから適用する action 用。一覧のまま進めるなら一覧（付け替えたら絞った一覧）、確認を出したら null。
// scope:"area" のときは付け替え確定後、対象1体ごとに「払って受けないか」の関門（gateTargetedApply）を通し、防いだ個体を除いた一覧を返す
export function settleList<T extends { instanceId: string }>(
    ctx: ActionCtx,
    action: EffectAction & PickProgress,
    list: T[],
    attempt: EffectAttempt,
): T[] | null {
    const ids = list.map((t) => t.instanceId)
    const inGateProgress = action.picked !== undefined && action.picked.settled !== true
    const targetIds = inGateProgress ? action.picked!.ids : settleTargets(ctx, action, ids, ids, attempt)
    if (targetIds === null) return null
    if (attempt.scope !== "area") {
        return list.filter((t) => targetIds.includes(t.instanceId))
    }
    const redirected = redirectedTargetId(ctx, action)
    const passed = [...(action.picked?.passed ?? [])]
    const failed = [...(action.picked?.failed ?? [])]
    const { choosing: _choosing, ...actionWithoutChoosing } = action
    for (const id of targetIds) {
        if (passed.includes(id) || failed.includes(id)) continue
        const found = findSpiritAny(ctx.state, id)
        if (!found || found.pid === ctx.owner) {
            passed.push(id)
            continue
        }
        const resume = {
            ...actionWithoutChoosing,
            picked: {
                ids: targetIds,
                passed,
                failed,
                ...(redirected !== undefined ? { redirectedTo: redirected } : {}),
            },
        } as unknown as EffectAction
        const r = gateTargetedApply(ctx.state, found.pid, found.inst, attempt, resume, ctx.self, ctx.sourceName)
        if (r === "asked") return null
        if (r) {
            log(ctx.state, `${getCard(found.inst.cardId).name}は${ctx.sourceName}の効果を受けなかった（${r.label}）。`)
            failed.push(id)
        } else {
            passed.push(id)
        }
    }
    return list.filter((t) => passed.includes(t.instanceId))
}

// 付け替えの答えで再入したとき、元の指定で選ばれていた1体。再入でなければ undefined。
// 再入では ctx.targetInstanceId は付け替え先の答えなので、呼び出し側は自分の選択として読まずにこちらを使う
export function redirectReentryId(action: EffectAction & PickProgress): string | undefined {
    return action.picked?.settled === true ? (action.picked.redirectedTo ?? action.picked.ids[0]) : undefined
}

// 付け替え（場の targetRedirect または【影武者】）が起きたときの付け替え先 instanceId を返す。
// 付け替えが起きていない（断った／未回答）なら undefined。
// 付け替え先が条件不一致や耐性で受けられない場合でも、付け替え自体は起きているのでその id を返す
export function redirectedTargetId(ctx: ActionCtx, action: EffectAction & PickProgress): string | undefined {
    if (action.picked?.redirectedTo !== undefined) return action.picked.redirectedTo
    if (action.picked?.settled !== true) return undefined
    return ctx.targetInstanceId
}

// 1体が決まった後の付け替え。付け替え先（または元の1体）を返す。確認を出したら null（呼び出し側は中断する）。
// candidates＝その指定で取りえた候補（付け替え先は requireReceivable ならこの中に限られる）
export function settleOne(
    ctx: ActionCtx,
    action: EffectAction & PickProgress,
    target: CardInstance,
    candidates: string[],
    attempt: EffectAttempt,
): CardInstance | null {
    const settled = settleTargets(ctx, action, [target.instanceId], candidates, attempt, target.instanceId)
    if (settled === null) return null
    const id = settled[0]
    if (id === undefined) return action.picked?.redirectedTo !== undefined ? null : target
    if (id === target.instanceId) return target
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const found = findBattler(ctx.state.players[pid], id)
        if (found) return found
    }
    return target
}

// 場の付け替え（魔王城・サンク系）の付け替え先候補。コア除去の指定し直し（coreRemoveRedirect.ts）が
// 同じ指定の段の確認に選択肢として並べるために使う（TARGET_REDIRECT.md §1）
export function fieldRedirectOptionIds(
    state: ActionCtx["state"],
    holder: PlayerId,
    srcType: ActionCtx["srcType"],
    ids: string[],
    candidates: string[],
    attempt: EffectAttempt,
    rensa?: true,
    srcExtraTypes?: ActionCtx["srcExtraTypes"],
): string[] {
    return [...new Set(redirectOffers(state, holder, srcType, ids, candidates, attempt, rensa, srcExtraTypes).flatMap((o) => o.options))]
}
