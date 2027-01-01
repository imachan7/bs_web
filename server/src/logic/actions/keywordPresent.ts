// F0911-27（CB11-002・003・006・010・013 Q13971・Q13975・Q13980・Q13990・Q13997）：
// 【超進化】で召喚するカードを提示したときに解決する効果（ownKeywordPresented）の進行と、
// 提示時に予約した期間つき効果（reserveSummonTimedEffect）の収集。
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, EffectAction, GameState, Keyword, MoveCardsSummonAction, PlayerId, ResumeFrame } from "../../type"
import type { PresentedSummonGrant } from "../../types/effectAction"
import { findBattler, getCard, log, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import type { CollectedTrigger } from "../blockDeclared"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { sourceKeepOf } from "../summonCores"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { grantedZoneNames } from "./revealAction"
import { moveCardCandidates } from "./moveCardsCandidates"

// 「カード名：『X』」の完全一致（「含む」ではない）。［2］・［3］等の同名表記（CB11-004 Q13976）も同一扱い
export function presentedCardNameMatches(state: GameState, pid: PlayerId, cardId: string, wantedName: string): boolean {
    const name = getCard(cardId).name
    if (name === wantedName) return true
    if (name.replace(/ ［\d+］$/, "") === wantedName) return true
    return grantedZoneNames(state, pid, cardId).includes(wantedName)
}

function keywordFilterMatches(filter: Keyword | Keyword[] | undefined, keyword: Keyword): boolean {
    if (filter === undefined) return true
    return Array.isArray(filter) ? filter.includes(keyword) : filter === keyword
}

// このスピリット自身が ownKeywordPresented 効果を持つときだけ①（手札からの提示）を先に行う
function hasOwnKeywordPresentedEffect(self: CardInstance, keyword: Keyword): boolean {
    return getCard(self.cardId).effects.some(
        (e) => e.kind === "fieldEvent" && e.event === "ownKeywordPresented" && keywordFilterMatches(e.keywordActivatedFilter, keyword),
    )
}

function makePresentedGrant(
    action: Extract<EffectAction, { type: "reserveSummonTimedEffect" }>,
    sourceCardId: string | undefined,
    sourceName: string,
): PresentedSummonGrant {
    return {
        content: action.content,
        duration: action.duration,
        ...(action.whileCondition !== undefined ? { whileCondition: action.whileCondition } : {}),
        ...(action.endsOnCardSwap ? { endsOnCardSwap: true as const } : {}),
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        sourceName,
    }
}

export type ChoshinkaPresentResult =
    | { status: "skip" }
    | { status: "pending" }
    | { status: "fizzle"; message: string }
    | { status: "proceed"; presentedCardId: string; grants: PresentedSummonGrant[] }

// ① 召喚するカードを手札から選んで提示する → ② ownKeywordPresented を解決 → ③④へ進む
export function resolveChoshinkaPresent(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "pay" }>,
    eventTargetId: string | undefined,
): ChoshinkaPresentResult {
    const { state, owner, opp, self, sourceName, sourceCardId, srcColors, srcType } = ctx
    if (
        action.resolvedKeyword !== "choshinka" ||
        action.presentedDone === true ||
        self === null ||
        action.then.type !== "moveCards" ||
        action.then.dest !== "summon" ||
        action.then.from !== "hand" ||
        !hasOwnKeywordPresentedEffect(self, "choshinka")
    ) {
        return { status: "skip" }
    }
    const thenAction: MoveCardsSummonAction = action.then
    const player = state.players[owner]
    const hand = player.hand
    const colors = srcColors ?? getCard(self.cardId).colors
    const rawCands = moveCardCandidates(state, owner, opp, thenAction, eventTargetId, sourceCardId ?? self.cardId, self)
    const cands = rawCands.filter(
        (j) =>
            thenAction.pay !== "free" ||
            canPayFreeSummonSurcharge(
                state,
                owner,
                getCard(hand[j]!),
                0,
                true,
                false,
                sourceKeepOf(self, thenAction.sourceKeepLevel),
                colors,
                suppressionContextFromEffect(owner, false, getCard(hand[j]!), thenAction.summonedBy, state.currentEffectSource),
            ),
    )
    if (cands.length === 0) {
        return { status: "fizzle", message: `${sourceName}：手札に召喚できるカードがないため効果を発揮できなかった。` }
    }
    let presentedCardId = action.presentedCardId
    if (presentedCardId === undefined) {
        if (ctx.chosenCardIndex !== undefined && cands.includes(ctx.chosenCardIndex)) {
            presentedCardId = hand[ctx.chosenCardIndex]!
        } else if (state.interactiveTargets && cands.length >= 2) {
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `${sourceName}：【超進化】で召喚するために提示するカードを選んでください`,
                candidates: [],
                cardZone: "hand",
                cardOwner: owner,
                cardIndices: cands,
                optional: false,
                action: { ...action, confirmed: true, beforeKeywordPayDone: true },
                selfInstanceId: self.instanceId,
            })
            return { status: "pending" }
        } else {
            const best = cands.reduce((b, j) => (getCard(hand[j]!).cost >= getCard(hand[b]!).cost ? j : b))
            presentedCardId = hand[best]!
        }
    }
    log(state, `${player.name}は手札の${getCard(presentedCardId).name}を提示した。`)
    const presentedItems: CollectedTrigger[] = []
    fireFieldEventTriggers(
        state,
        owner,
        "ownKeywordPresented",
        { pid: owner, inst: self },
        undefined,
        self.instanceId,
        undefined,
        { keyword: action.resolvedKeyword, presentedCardId },
        undefined,
        undefined,
        undefined,
        true,
        presentedItems,
    )
    const grants: PresentedSummonGrant[] = []
    if (presentedItems.length > 0) {
        const resumePay: ResumeFrame = {
            kind: "action",
            selfInstanceId: self.instanceId,
            actorPid: owner,
            action: {
                ...action,
                confirmed: true,
                beforeKeywordPayDone: true,
                presentedCardId,
                presentedDone: true,
                presentedSummonGrants: grants,
            },
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            ...(eventTargetId !== undefined ? { targetInstanceId: eventTargetId } : {}),
            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
        }
        const settleFrame: ResumeFrame = {
            kind: "action",
            selfInstanceId: null,
            actorPid: owner,
            action: { type: "settleDerived" },
        }
        resolveInOrder(state, presentedItems, {
            skip: (i) => i.skip?.() === true,
            resolve: (i) => {
                if (i.frame.kind === "action" && i.frame.action.type === "reserveSummonTimedEffect") {
                    const cardName = i.frame.sourceCardId !== undefined ? getCard(i.frame.sourceCardId).name : sourceName
                    grants.push(makePresentedGrant(i.frame.action, i.frame.sourceCardId, cardName))
                    log(state, `${cardName}：召喚されるカードへこのターンの間の効果付与を予約した。`)
                    return
                }
                i.run()
            },
            frame: (i) => i.frame,
            askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        })
        if (state.winner) return { status: "pending" }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [settleFrame, resumePay])
            return { status: "pending" }
        }
        ctx.resolve({ type: "settleDerived" })
        if (state.winner) return { status: "pending" }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [resumePay])
            return { status: "pending" }
        }
        const alive = findBattler(state.players[owner], self.instanceId)
        if (!alive || alive.waiting?.kind === "destroy" || alive.waiting?.kind === "vanish") {
            return { status: "fizzle", message: `${sourceName}：発生源が場を離れたため効果を発揮できなかった。` }
        }
    }
    if (!state.players[owner].hand.includes(presentedCardId)) {
        return { status: "fizzle", message: `${sourceName}：提示したカードが手札にないため召喚できなかった。` }
    }
    return { status: "proceed", presentedCardId, grants }
}

const reserveSummonTimedEffectHandler: ActionHandler<"reserveSummonTimedEffect"> = (ctx, action) => {
    const { state, sourceCardId, sourceName } = ctx
    // 選択待ちや順番選択で遅延実行された場合、再開スタック上の続きの pay フレームに載せる
    for (let i = state.resumeStack.length - 1; i >= 0; i--) {
        const frame = state.resumeStack[i]
        if (frame && frame.kind === "action" && frame.action.type === "pay" && frame.action.presentedDone === true) {
            const list = frame.action.presentedSummonGrants ?? []
            list.push(makePresentedGrant(action, sourceCardId, sourceName))
            frame.action.presentedSummonGrants = list
            log(state, `${sourceName}：召喚されるカードへこのターンの間の効果付与を予約した。`)
            return
        }
    }
    log(state, `${sourceName}：召喚されるカードがなかったため効果付与を予約できなかった。`)
}

const handlers = {
    reserveSummonTimedEffect: reserveSummonTimedEffectHandler,
} satisfies Partial<ActionRegistry>

export default handlers
