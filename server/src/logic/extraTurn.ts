// 追加ターン（「このターン終了後、自分のターンを行う」。BS24-X01・BS41-X01・BS46-X09・BS48-067）。
// 行う人ごと GameState.extraTurns の列に積み、ターンを渡す直前（PhaseManager.endTurn の末尾）に
// advanceTurnPlayer が先頭から1つ消費して次のターンプレイヤーを決める
import { handCardBanned, hasGlobalConstraint, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { CardData, EffectPay, GameState, PlayerId } from "../type"
import { getCard, log, opponentOf, pushSameEffectContinuation, resolveInOrder, summonMinCores } from "./GameState"
import { summonPayPlan } from "./summonCores"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { resolveAction } from "./EffectModules"

// actorPid が相手の効果（noExtraTurnOrStep）により追加ターン／追加ステップを行えないか（F49-22・Q25651）
export function extraTurnOrStepBlocked(state: GameState, actorPid: PlayerId): boolean {
    const opp = opponentOf(actorPid)
    return hasGlobalConstraint(state, "noExtraTurnOrStep", (effect, sourcePid) => effect.constraint.type === "noExtraTurnOrStep" && effect.constraint.side === "opponent" && sourcePid === opp)
}

// 追加ターンを得る効果の発生源の種類（G51-15）。積む時点で1回だけ読み、GameState.extraTurns の by に入れて運ぶ
function extraTurnSourceKinds(state: GameState): ("spirit" | "grandwalker")[] {
    const src = state.currentEffectSource
    const kinds: ("spirit" | "grandwalker")[] = []
    if (src?.type === "spirit" || src?.extraSourceTypes?.includes("spirit") === true) kinds.push("spirit")
    if (src?.usedVia === "grandwalkerSkill" || (src?.cardId !== undefined && getCard(src.cardId).nexusKind === "grandwalker")) kinds.push("grandwalker")
    return kinds
}

// 持ち主の相手のスピリット／創界神ネクサスの効果で、その相手自身が追加のターンを得るときだけ止める（G51-15・BS51-080）。
// by.pid が actorPid と違う（効果の変更で相手に渡る）ときは止めない。追加のステップは extraTurnOrStepBlocked の側で止める
export function extraTurnByOpponentEffectBlocked(state: GameState, actorPid: PlayerId, by: { pid: PlayerId; kinds: ("spirit" | "grandwalker")[] }): boolean {
    if (by.pid !== actorPid) return false
    const holderOpp = opponentOf(by.pid)
    return hasGlobalConstraint(state, "noExtraTurnByOpponentEffect", (effect, sourcePid) => effect.constraint.type === "noExtraTurnByOpponentEffect" && sourcePid !== by.pid && sourcePid === holderOpp && effect.constraint.sources.some((k) => by.kinds.includes(k)))
}

// 追加ターン予約の入口の統一判定（F49-22 の禁止と F48-6 ①の打ち消しを1か所で判定）
function consumeExtraTurnDenial(state: GameState, actorPid: PlayerId, by: { pid: PlayerId; kinds: ("spirit" | "grandwalker")[] }): "constraint" | "cancelled" | null {
    if (extraTurnOrStepBlocked(state, actorPid) || extraTurnByOpponentEffectBlocked(state, actorPid, by)) return "constraint"
    if ((state.cancelNextExtraTurnCount ?? 0) > 0) {
        state.cancelNextExtraTurnCount = (state.cancelNextExtraTurnCount ?? 1) - 1
        if (state.cancelNextExtraTurnCount <= 0) delete state.cancelNextExtraTurnCount
        return "cancelled"
    }
    return null
}

function canPayExtraTurnHandSummon(state: GameState, pid: PlayerId, card: CardData, pay: EffectPay): boolean {
    const minMaintain = summonMinCores(state, pid, card)
    if (!isEffectPayPaid(pay)) return canPayFreeSummonSurcharge(state, pid, card, minMaintain, false, false, undefined, card.colors, undefined)
    const { cost } = resolveEffectPay(state, pid, card, pay, {
        fromHand: true,
        effectSummon: true,
        effectSourceColors: card.colors,
        summonSuppression: undefined,
    })
    const toll = summonVoidToll(state, card, pid, undefined)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + minMaintain + toll, false, false, undefined, minMaintain) !== null
}

// 相手が追加のターンを行う効果を発揮したとき、手札から召喚できるカード（F48-6 ①・BS48-040-1）を集める
function collectOpponentExtraTurnHandSummons(state: GameState, holderPid: PlayerId) {
    const out: { cardId: string; pay: EffectPay; then: { type: "cancelNextExtraTurn" } }[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentExtraTurn")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentExtraTurn") continue
        if (!canPayExtraTurnHandSummon(state, holderPid, card, effect.pay)) continue
        noteCoverage(effect, "freeSummonFromHand")
        out.push({ cardId, pay: effect.pay, then: effect.then })
    }
    return out
}

const cancelNextExtraTurnHandler: ActionHandler<"cancelNextExtraTurn"> = (ctx) => {
    const { state, sourceName } = ctx
    state.cancelNextExtraTurnCount = (state.cancelNextExtraTurnCount ?? 0) + 1
    log(state, `${sourceName}：次の追加のターンは行えない。`)
}

const extraTurnAfterThisHandler: ActionHandler<"extraTurnAfterThis"> = (ctx, action) => {
    const { state, owner } = ctx
    if (state.winner) return
    const player = state.players[owner]
    const opponent = opponentOf(owner)
    if (action.handCounterChecked !== true) {
        if (action.sameTurn === "once") {
            if (player.extraTurnOnceUsedTurn === state.turn) {
                log(state, `${player.name}は、このターンすでに追加ターンを得ているため、追加ターンは増えなかった。`)
                return
            }
            player.extraTurnOnceUsedTurn = state.turn
        } else if (action.sameTurn !== "stack") {
            throw new Error(`extraTurnAfterThis: 想定外の sameTurn=${String(action.sameTurn)}`)
        }
        // F49-22 で追加ターン自体が禁止されているときは手札誘発を聞かずにそのまま弾く（G51-15 の種類による禁止も同じ）
        if (!extraTurnOrStepBlocked(state, owner) && !extraTurnByOpponentEffectBlocked(state, owner, { pid: owner, kinds: extraTurnSourceKinds(state) })) {
            const handCounters = collectOpponentExtraTurnHandSummons(state, opponent)
            if (handCounters.length > 0) {
                pushSameEffectContinuation(state, [
                    {
                        kind: "action",
                        selfInstanceId: ctx.self?.instanceId ?? null,
                        actorPid: owner,
                        action: { ...action, handCounterChecked: true },
                        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                    },
                ])
                resolveInOrder(state, handCounters, {
                    skip: (item) => (state.cancelNextExtraTurnCount ?? 0) > 0 || !state.players[opponent].hand.includes(item.cardId),
                    resolve: (item) =>
                        resolveAction(state, opponent, null, {
                            type: "resolveHandFreeSummon",
                            pid: opponent,
                            cardId: item.cardId,
                            zone: "hand",
                            pay: item.pay,
                            then: item.then,
                        }),
                    frame: (item) => ({
                        kind: "action",
                        selfInstanceId: null,
                        actorPid: opponent,
                        action: { type: "resolveHandFreeSummon", pid: opponent, cardId: item.cardId, zone: "hand", pay: item.pay, then: item.then },
                    }),
                    askOrder: {
                        pid: state.turnPlayer,
                        label: (item) => `${getCard(item.cardId).name}（手札からの召喚）`,
                        key: (item) => `${opponent}:${item.cardId}`,
                    },
                })
                return
            }
        }
    }
    // 積む時点で1回だけ見る（「発揮するとき、変更する」。積んだ後に発生源が場を離れても変わらない）
    const taken = hasGlobalConstraint(state, "takeOpponentExtraTurn", (_effect, sourcePid) => sourcePid === opponent)
    const targetPid = taken ? opponent : owner
    const by = { pid: owner, kinds: extraTurnSourceKinds(state) }
    const denied = consumeExtraTurnDenial(state, targetPid, by)
    if (denied !== null) {
        log(
            state,
            denied === "constraint"
                ? `${state.players[targetPid].name}は相手の効果により追加ターンを行えない。`
                : `効果により、${state.players[targetPid].name}の次の追加ターンは行われない。`,
        )
        return
    }
    const skipSteps = action.skipSteps
    if (skipSteps !== undefined) {
        for (const s of skipSteps) {
            if (s !== "core" && s !== "main") {
                throw new Error(`extraTurnAfterThis: 想定外の skipSteps=${String(s)}`)
            }
        }
    }
    const skipLabel =
        skipSteps && skipSteps.length > 0
            ? `（追加ターンで${skipSteps.map((s) => (s === "core" ? "コアステップ" : "メインステップ")).join("/")}は行えない）`
            : ""
    if (!state.extraTurns) state.extraTurns = []
    state.extraTurns.push(skipSteps && skipSteps.length > 0 ? { pid: targetPid, skipSteps: [...skipSteps], by } : { pid: targetPid, by })
    const targetName = state.players[targetPid].name
    if (taken) {
        log(state, `効果の変更により、${targetName}はこのターン終了後に追加ターンを行う${skipLabel}。`)
    } else {
        log(state, `${targetName}は、このターン終了後にもう1回自分のターンを行う${skipLabel}。`)
    }
}

const handlers = {
    extraTurnAfterThis: extraTurnAfterThisHandler,
    cancelNextExtraTurn: cancelNextExtraTurnHandler,
} satisfies Partial<ActionRegistry>

export default handlers

// ターン終了時に次のターンプレイヤーを決める（endTurn の末尾から呼ぶ。ターンを渡す所はここ1か所）。
// 追加ターンの列に積みがあれば先頭を1つ消費してその pid のターンにし、無ければ
// 最後のふつうのターン（lastRegularTurnPlayer、無ければ今のターンプレイヤー）の反対へ渡す（Q19560）
export function advanceTurnPlayer(state: GameState): void {
    while (state.extraTurns && state.extraTurns.length > 0) {
        const nextExtra = state.extraTurns.shift()!
        if (state.extraTurns.length === 0) delete state.extraTurns
        if (extraTurnOrStepBlocked(state, nextExtra.pid) || extraTurnByOpponentEffectBlocked(state, nextExtra.pid, nextExtra.by)) {
            log(state, `${state.players[nextExtra.pid].name}は相手の効果により追加ターンを行えない。`)
            continue
        }
        state.lastRegularTurnPlayer ??= state.turnPlayer
        state.turnPlayer = nextExtra.pid
        state.isExtraTurn = true
        if (nextExtra.skipSteps?.includes("core")) state.skipCoreStepNow = true
        if (nextExtra.skipSteps?.includes("main")) state.skipMainStepNow = true
        log(state, `${state.players[nextExtra.pid].name}は追加ターンを行う。`)
        return
    }
    delete state.isExtraTurn
    const regular = state.lastRegularTurnPlayer ?? state.turnPlayer
    delete state.lastRegularTurnPlayer
    state.turnPlayer = opponentOf(regular)
}
