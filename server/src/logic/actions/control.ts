// 効果の**流れ**を決めるだけのアクション（何かを破壊したりコアを動かしたりはしない）。
// いまは「〜する。**または**、〜する」の分岐だけが入っている。
import { onlyColors } from "../../../../shared/rules/symbols"
import { placeNexusOnField } from "../nexusZone"
import { createSummoned } from "../summonInstance"
import { pickEnemyCandidates, requestActivationConfirm, targetableNexuses, targetableSpirits } from "../targeting"
import { canBeTargeted, isReturnWaiting, isTrashWaiting } from "../../../../shared/rules/waiting"
import { markNexusBounce } from "../returnMoveOrder"
import { bounceDenial } from "../bounceGate"
import { payMagicCostThenResolve } from "../magic/payThenResolve"
import { withMagicSlot } from "../magic/slot"
import { announceBurstMagicEffect } from "../keywords/burstMagicEffect"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { ifCondMet } from "../ifCond"
import { isSummonableCardType } from "../../../../shared/summon"
import { placeSummonedOnField } from "../summonPlacement"
import { askSummonMillCount } from "../summonMillCost"
import { normalReserveOf, placeSoulCoreOnSummoned } from "../soulCore"
import type { CardInstance, EffectAction, EffectDef, GameState, MoveCardsSummonAction, PlayerId, TargetFilter } from "../../type"
import { placeCoresPoolCandidates, type PlaceCoresAction } from "./placeCores"
import { burstTenshoTargets, hasBurstTensho } from "../keywords/tensho"
import { applyRensaSymbolSnapshot, fireRensaActivated, markRensa } from "../keywords/rensa"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { keywordActivatedHandItems } from "../handFreeSummon"
import { createInstance, findInstanceAnywhere, getCard, log, summonMinCores, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import { askBraveCombineChoice, braveChoiceHostId, resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { attachBrave, costPayPlan, countEffectCounter, destroyCombinedBraves, payAutoPlan, recordBp, recordTimed, findSpiritAny, fireNexusDeployed, fireSummonSequence, flushBounces, markBounce, placeBurst, requestChoice, resistanceAgainst, resolveAction, resolveTensho, summonFreeFromHandIndex, summonFreeFromTrashIndex, tryInteractiveCardChoice, requestCardChoice } from "../EffectModules"
import { moveCardCandidates } from "./moveCards"
import { flushSummonBatch, startSummonBatch } from "../summon"
import { summonExhaustedAfterMods } from "../keywords/keywordReveal"
import { destroyBraveHostCandidates, destroyableBravesOfHost, gateBraveTargets } from "../braveTargetGate"
import { matchesPick } from "./revealAction"
import { withBoundCount } from "../eventCards"
import { destroyAllTargetList, destroyTargetList, ownSideDestroyCandidates } from "./destroy"
import { returnToHandCandidateCountForPay } from "./bounce"
import { attemptOf, exhaustCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { viableModeIndexes, unpayableLine } from "./pay"
import { redirectedTargetId, settleList } from "../designation"
import { endBattleNow } from "../battleResolve"
import { destroyNexus } from "../removal"
import { exhaustSpirit, refreshSpirit } from "../state/exhaust"
import { refreshOneOwnCandidates } from "./exhaustRefresh"
import { endTurn, toAttackPhase } from "../PhaseManager"
import { nextStep } from "../../../../shared/rules/stepOrder"
import { effectiveCost, magicEffectiveColors } from "../../../../shared/cost"
import { summonVoidToll } from "../../../../shared/rules/summonToll"
import { askCostPay, askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, payVoidToll, surchargeOwed } from "../summonSurcharge"
import { askSummonCores, summonPayPlan } from "../summonCores"
import { isEffectPayPaid, resolveEffectPay } from "../../../../shared/rules/effectPay"
import { braveCombineCandidates } from "../../../../shared/summon"
import { placeDenial, summonDenial } from "../summonGate"
import { askEffectUltimateSummonTollChoice, payEffectUltimateSummonToll, resolveAskedEffectUltimateSummonTollChoice } from "../effectUltimateSummonToll"
import { askEffectSummonLifeTollChoice, paySummonLifeToll } from "../lifeToll"
import { finishReviveAfterSummon, stayOnFieldRevived } from "../revive"
import { attackStepSkippedFor, battlers, effectiveBp, iceWallColorsOf, matchesTarget, ownBurstDiscardBlocked, spiritHasKeyword, timedPlayerRules } from "../../../../shared/rules"
import { COLOR_LABELS } from "../../../../data/constants"
import { claimOnce, isOnceUsed, markOnceUsed } from "../oncePerTurn"
import { currentRecordScope, newRecordScope, recordMoved, recordTargets } from "../record"

// 効果文の「AするB。または、CするD。」。使用者がモードを1つ選び、その actions を順に解決する
// （SD01-033 ヴィクトリーファイア）。
//
// 選択肢は**常に全部出す**：ここに並ぶのは「〜することで」ではない普通の効果なので、
// 対象が足りなくても発揮でき、いる分だけ解決する（2026-08-16 ユーザー確認）。
// 「成立するモードだけ出す」にすると、モードごとに成立判定を書く必要が生まれるうえ、
// 実対戦では「1体しかいないがネクサスは壊したくない」のような選び方もできなくなる。
//
// interactiveTargets が無い（テスト・自動解決）ときは modes の先頭を選ぶ決定的簡略化。
// requestChoice の kind:"option" は候補1件でも自動選択しないため、
// 非対話の分岐はここで明示的に書く必要がある
// モードの先頭が相手への destroy のとき、破壊できる対象が1つでもあるか。destroy 以外は判定せず true（＝従来どおり先頭）
function modeHasDestroyTarget(ctx: ActionCtx, first: EffectAction | undefined): boolean {
    if (!first) return true
    if (first.type === "destroy") {
        const filter = normalizeFilter(ctx, first)
        if (filter === SELF_REQUIRED) return false
        const field = ctx.state.players[ctx.opp].field
        return (first.nexus === "only" ? field.nexuses : field.spirits).some((i) => matchesTarget(ctx.state, ctx.opp, i, filter, ctx.self?.instanceId))
    }
    // 先頭が return（相手へのバウンス）・discard（バースト破棄）のモードも同じ寄せ方（SD11-016）。
    // return の budget は見ない（予算に収まるかではなく、戻せる候補がいるかだけ）
    if (first.type === "return" && first.to === "hand" && first.side !== "own" && first.target === undefined && first.nexus === undefined && first.all !== true) {
        return returnToHandCandidateCountForPay(ctx.state, ctx.owner, ctx.self?.instanceId, first, ctx.srcColors, ctx.srcType) > 0
    }
    if (first.type === "discard" && first.from === "burst" && first.side !== "own") {
        return ctx.state.players[ctx.opp].burstSet
    }
    return true
}

const chooseActionModeHandler: ActionHandler<"chooseActionMode"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcColors, srcType, chosenOption } = ctx
    // 枝ごとの条件（F8。BSC28-CP02-2）：満たさない枝は選択肢に出さない。
    // 選ばれた枝の再入では、提示時点に満たしていた条件を解決時点で数え直さない
    if (chosenOption === undefined) {
        const eligible = action.modes.filter(
            (m) =>
                (m.cond === undefined || ifCondMet(ctx, m.cond)) &&
                (m.oncePerGameInstance === undefined || !self?.usedOncePerGameModes?.includes(m.oncePerGameInstance)),
        )
        if (eligible.length === 0) {
            log(state, `${sourceName}：選べる効果がなかった。`)
            state.effectFizzled = true
            return
        }
        if (eligible.length !== action.modes.length) action = { ...action, modes: eligible }
    }
    if (action.modes.length === 0) return
        const runMode = (index: number): void => {
            const mode = action.modes[index]
            if (!mode) return
            if (mode.oncePerGameInstance !== undefined && self) {
                if (!self.usedOncePerGameModes) self.usedOncePerGameModes = []
                if (!self.usedOncePerGameModes.includes(mode.oncePerGameInstance)) {
                    self.usedOncePerGameModes.push(mode.oncePerGameInstance)
                }
            }
            log(state, `${sourceName}：「${mode.label}」を選んだ。`)
            // 選択待ちに入ったら**残りを再開スタックへ積む**（resolveInOrder が面倒を見る）。
            // 積まずに break していたため、モードの後半が永久に失われていた
            // （ヴィクトリーファイアで「スピリット1体とネクサス1つ」を選ぶと、
            // スピリットの対象選択で中断してネクサスが壊れなかった。2026-08-17）
            resolveInOrder(state, mode.actions, {
                resolve: (a) => ctx.resolve(a),
                frame: (a) => ({
                    kind: "action" as const,
                    selfInstanceId: self ? self.instanceId : null,
                    action: a,
                    actorPid: owner,
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                }),
            })
        }
        // 選択の再入：選ばれたラベルからモードを引く
        if (chosenOption !== undefined) {
            const index = action.modes.findIndex((m) => m.label === chosenOption)
            runMode(index === -1 ? 0 : index)
            return
        }
        // モード選択（viableOnly）：成立するモードだけを提示する。
        // どれも払えなければ確認を出さず不発（任意誘発の確認前は skipUnpayablePay が同じ判定で止める）
        const payable = viableModeIndexes(state, owner, self, action, srcColors, srcType)
        if (payable !== null) {
            if (payable.length === 0) {
                log(state, unpayableLine(sourceName, "コストを支払えない"))
                state.effectFizzled = true
                return
            }
            if (payable.length === 1 || !state.interactiveTargets) {
                runMode(payable[0]!)
                return
            }
            requestChoice(
                state,
                owner,
                action.modes.every((m) => m.actions.length === 1 && m.actions[0]!.type === "pay")
                    ? `${sourceName}：どちらを支払いますか`
                    : `${sourceName}：どちらの効果にしますか`,
                [],
                false,
                action,
                self,
                "option",
                payable.map((i) => action.modes[i]!.label),
                action.chooser === "opponent" ? ctx.opp : undefined,
            )
            return
        }
        if (action.modes.length === 1) {
            runMode(0)
            return
        }
        if (!state.interactiveTargets) {
            // 非対話では、先頭が空振りになる「スピリットか、ネクサスか」の2択（P049）だけ、対象のあるモードへ寄せる。対話側は従来どおり全部出す
            const viable = action.modes.findIndex((m) => modeHasDestroyTarget(ctx, m.actions[0]))
            runMode(viable === -1 ? 0 : viable)
            return
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：どちらの効果にしますか`,
            [],
            false,
            action,
            self,
            "option",
            action.modes.map((m) => m.label),
            action.chooser === "opponent" ? ctx.opp : undefined,
        )
        return
}

// 効果文の「Aする。その後、Bする。」。chooseActionModeの選択部分を外し、常にactionsを順番どおり
// 全部解決する（BS14-100ストームアタック）
const sequenceHandler: ActionHandler<"sequence"> = (ctx, action) => {
    const { state, owner, self, srcColors, srcType } = ctx
        const bound = action.bindCount !== undefined
            ? (() => {
                const n = countEffectCounter(state, owner, self ?? null, action.bindCount, srcType)
                return action.actions.map((a) => withBoundCount(a, n))
            })()
            : action.actions
        const firstRensaIndex = bound.findIndex((a) => a.type === "if" && a.rensa === true)
        const rensaCount = bound.filter((a) => a.type === "if" && a.rensa === true).length
        // Q6267：2段以上の【連鎖】は最初の連鎖の節に入る直前の自分のシンボル数を控え、後ろの連鎖の節すべてに渡す。
        // 前の効果（連鎖の上の文）で増えたシンボルは数え、連鎖の中で増減したシンボルは数えない
        const actions: EffectAction[] = rensaCount < 2
            ? bound
            : firstRensaIndex > 0
            ? [
                ...bound.slice(0, firstRensaIndex),
                {
                    type: "sequence",
                    keepScope: true,
                    ...(action.passEventTarget ? { passEventTarget: true } : {}),
                    actions: bound.slice(firstRensaIndex),
                },
            ]
            : applyRensaSymbolSnapshot(state, owner, bound)
        // 自分の枠を作る。前半を選ばなかった（「〜できる」）とき後ろの if が前の効果の記録を見ない・途中に挟まった別の効果の記録と混ざらない（IF_UNIFY.md §6）
        const scope = action.keepScope ? currentRecordScope(state) : newRecordScope()
        resolveInOrder(state, actions, {
            resolve: (a) => {
                state.recordScope = scope
                ctx.resolve(a, { ...(action.passEventTarget && ctx.targetInstanceId !== undefined ? { targetInstanceId: ctx.targetInstanceId } : {}) })
            },
            frame: (a) => ({
                kind: "action" as const,
                selfInstanceId: self ? self.instanceId : null,
                action: a,
                actorPid: owner,
                recordScope: scope,
                ...(action.passEventTarget && ctx.targetInstanceId !== undefined ? { targetInstanceId: ctx.targetInstanceId } : {}),
                ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                // 発生源のカードも運ぶ。マジックは self が無いので、途中で選択待ちになると後ろの手順が「このマジック」を見失う（BSC18-043 の placeSelfOnField）
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            }),
        })
        return
}

// return メンバーの simultaneous（BS25-X06・BSC22-090・BSC22-145・BSC20-013・BSC28-X02）。
// 書けるのは return{to:"deckBottom", leaveCount}（「残す体」を count 体選び、候補の残り全部をデッキの下へ）、
// return{to:"deckBottom", nexus:"only", count}（相手のネクサスをデッキの下へ）、
// return{to:"hand", count}（相手側・自分側、素のメンバーまたは if の then）、
// return{to:"deckTop"/"deckBottom", count}（相手側。BSC28-X02「デッキの上と下に1体ずつ戻す」）、および endBattle。
// 上1体＋下1体で相手が1体だけのときは、上か下かを使う人が選ぶ（2026-12-19 ユーザー確認。TWELVE_GODS.md §4.2）
// 各メンバーの対象を順に選び（後のメンバーの候補は、前のメンバーで移動が決まったものを除く）、
// 全部選び終えてから相手側だけ耐性・付け替えを通して、選び済みの対象をまとめてバウンス待機に入れ、endBattle があれば実行する。
// 途中経過は memberChosen（メンバーごとの選び済み）と choosingMember で action に持たせる
const simultaneousReturnHandler: ActionHandler<"simultaneous"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    type Member =
        | { kind: "leave"; count: number; filter?: TargetFilter }
        | { kind: "nexusDeckBottom"; count: number }
        | { kind: "hand"; side: "opponent" | "own"; count: number; filter?: TargetFilter }
        | { kind: "deck"; to: "deckTop" | "deckBottom"; count: number; filter?: TargetFilter }
        | { kind: "placeCores"; action: PlaceCoresAction }
        | { kind: "endBattle" }
        | null
    const supportedPlaceCores = (a: EffectAction): a is PlaceCoresAction =>
        a.type === "placeCores" &&
        a.from === "void" &&
        a.to === "spirit" &&
        (a.target === undefined || a.target === "one") &&
        typeof a.count === "number" &&
        a.targets === undefined &&
        a.targetsCounter === undefined &&
        a.anyField !== true &&
        a.anySide !== true &&
        a.spread !== true &&
        a.upTo !== true &&
        a.fillTo === undefined &&
        a.upToLevel === undefined &&
        a.andThen === undefined
    const members: (Member | "unsupported")[] = action.actions.map((a): Member | "unsupported" => {
        const m = a.type === "if" ? (ifCondMet(ctx, a.cond) ? a.then : null) : a
        if (m === null) return null
        if (m.type === "endBattle") return { kind: "endBattle" }
        if (supportedPlaceCores(m)) {
            if (a.type === "if" && a.else !== undefined) return "unsupported"
            return { kind: "placeCores", action: m }
        }
        if (m.type === "return" && m.to === "deckBottom" && m.leaveCount === true) {
            return { kind: "leave", count: typeof m.count === "number" ? m.count : 1, ...(m.filter !== undefined ? { filter: m.filter } : {}) }
        }
        if (m.type === "return" && m.to === "deckBottom" && m.nexus === "only" && m.side === undefined && m.all !== true && m.anySide !== true && m.upTo !== true && typeof m.count === "number") {
            return { kind: "nexusDeckBottom", count: m.count }
        }
        if (m.type === "return" && m.to === "hand" && (m.side === undefined || m.side === "own") && m.target === undefined && m.all !== true && m.upTo !== true && typeof m.count === "number") {
            return { kind: "hand", side: m.side === "own" ? "own" : "opponent", count: m.count, ...(m.filter !== undefined ? { filter: m.filter } : {}) }
        }
        if (
            m.type === "return" &&
            (m.to === "deckTop" || m.to === "deckBottom") &&
            m.side === undefined &&
            m.target === undefined &&
            m.all !== true &&
            m.anySide !== true &&
            m.upTo !== true &&
            m.nexus === undefined &&
            m.chooserIsTarget !== true &&
            typeof m.count === "number" &&
            (m.to === "deckTop" || (m.leaveCount !== true && m.budget === undefined && m.countCounter === undefined))
        ) {
            return { kind: "deck", to: m.to, count: m.count, ...(m.filter !== undefined ? { filter: m.filter } : {}) }
        }
        return "unsupported"
    })
    if (members.includes("unsupported")) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const hasEndBattle = members.some((m) => m !== null && m !== "unsupported" && m.kind === "endBattle")
    const hasReturnMember = members.some((m) => m !== null && m !== "unsupported" && m.kind !== "endBattle" && m.kind !== "placeCores")
    const memberChosen = members.map((_, i) => [...(action.memberChosen?.[i] ?? [])])
    // pickTargets の選択の途中経過（choosing／chosenIds）は、選び中のメンバー（choosingMember）に畳み込む
    if (action.choosingMember !== undefined && action.chosenIds !== undefined) memberChosen[action.choosingMember] = [...action.chosenIds]
    const leaveMember = members.find((m): m is Extract<Member, { kind: "leave" }> => m !== null && m !== "unsupported" && m.kind === "leave")
    const candidatesFor = (m: Exclude<Member, null | { kind: "endBattle" }>): CardInstance[] => {
        if (m.kind === "nexusDeckBottom") {
            return targetableNexuses(state, opp, (n) => !isReturnWaiting(n))
        }
        if (m.kind === "placeCores") {
            const res = placeCoresPoolCandidates(ctx, m.action)
            return res === SELF_REQUIRED ? [] : res
        }
        const resolvedFilter = m.filter === undefined ? undefined : normalizeFilter(ctx, { filter: m.filter })
        if (resolvedFilter === SELF_REQUIRED) return []
        if (m.kind === "hand" && m.side === "own") {
            const ok = (s: CardInstance): boolean =>
                canBeTargeted(state, s) && (resolvedFilter === undefined || matchesTarget(state, owner, s, resolvedFilter, self?.instanceId)) && bounceDenial(state, owner, s, "hand") === null
            return targetableSpirits(state, owner, ok, resolvedFilter)
        }
        const ok = (s: CardInstance): boolean => resolvedFilter === undefined || matchesTarget(state, opp, s, resolvedFilter, self?.instanceId)
        return pickEnemyCandidates(state, opp, Infinity, ok, srcColors, srcType, "bounce", resolvedFilter)
    }
    const leavePool = leaveMember === undefined ? undefined : candidatesFor(leaveMember)
    const oppPoolIds: string[] = leavePool === undefined ? [] : leavePool.map((s) => s.instanceId)
    // 上1体＋下1体（BSC28-X02）で相手が1体だけのときは、上か下かを使う人が選ぶ。
    // 選び済み（memberChosen あり）のときは聞き直さない。非対話は上のメンバー（先に書かれた方）へ
    const deckMembers = members.flatMap((m, i) => (m !== null && m !== "unsupported" && m.kind === "deck" ? [{ m, i }] : []))
    const isTopBottomPair =
        members.length === 2 &&
        deckMembers.length === 2 &&
        deckMembers.every(({ m }) => m.count === 1) &&
        deckMembers.some(({ m }) => m.to === "deckTop") &&
        deckMembers.some(({ m }) => m.to === "deckBottom")
    if (isTopBottomPair && memberChosen.every((ids) => ids.length === 0)) {
        const pool = candidatesFor(deckMembers[0]!.m).filter((s) => candidatesFor(deckMembers[1]!.m).some((t) => t.instanceId === s.instanceId))
        if (pool.length === 1) {
            if (state.interactiveTargets && ctx.chosenOption === undefined) {
                const { choosing, chosenIds, choosingMember, picked, ...rest } = action
                requestChoice(state, owner, `${sourceName}：相手のスピリットをデッキの上と下のどちらに戻しますか`, [], false, { ...rest, memberChosen }, self, "option", ["デッキの上", "デッキの下"])
                return
            }
            const to = ctx.chosenOption === "デッキの下" ? "deckBottom" : "deckTop"
            const target = deckMembers.find(({ m }) => m.to === to)!
            memberChosen[target.i] = [pool[0]!.instanceId]
        }
    }
    // メンバーを順に選ぶ。moved＝前のメンバーで移動が決まった対象（後のメンバーの候補から除く）
    const moved = new Set<string>()
    // 選び済みの対象は後のメンバーの候補から除く（上／下の割り当てで後ろのメンバーだけ選ばれている形でも、
    // 前のメンバーが同じ体を選び直さない。leave の chosen は「残す体」なので除かない）
    members.forEach((m, i) => {
        if (m === null || m === "unsupported" || m.kind === "leave" || m.kind === "endBattle" || m.kind === "placeCores") return
        for (const id of memberChosen[i] ?? []) moved.add(id)
    })
    const deckTopIds: string[] = []
    const deckBottomIds: string[] = []
    const nexusDeckBottomIds: string[] = []
    const oppHandIds: string[] = []
    const ownHandIds: string[] = []
    const placeCoresPicks: { action: PlaceCoresAction; id: string }[] = []
    for (let i = 0; i < members.length; i++) {
        const m = members[i]
        if (m === undefined || m === null || m === "unsupported" || m.kind === "endBattle") continue
        let chosen = memberChosen[i] ?? []
        const isOppBattler = m.kind === "leave" || m.kind === "deck" || (m.kind === "hand" && m.side === "opponent")
        const rawPool = leavePool !== undefined && isOppBattler ? leavePool : candidatesFor(m)
        if (isOppBattler) {
            for (const s of rawPool) if (!oppPoolIds.includes(s.instanceId)) oppPoolIds.push(s.instanceId)
        }
        const candidates = rawPool.filter((s) => !moved.has(s.instanceId))
        const need = m.kind === "placeCores" ? Math.min(1, candidates.length) : Math.min(m.count, candidates.length)
        const member = m
        const settleMember = (): void => {
            if (member.kind === "leave") {
                for (const s of candidates) {
                    if (chosen.includes(s.instanceId)) continue
                    moved.add(s.instanceId)
                    deckBottomIds.push(s.instanceId)
                }
            } else if (member.kind === "deck") {
                const dest = member.to === "deckTop" ? deckTopIds : deckBottomIds
                for (const id of chosen) {
                    moved.add(id)
                    dest.push(id)
                }
            } else if (member.kind === "nexusDeckBottom") {
                for (const id of chosen) {
                    moved.add(id)
                    nexusDeckBottomIds.push(id)
                }
            } else if (member.kind === "placeCores") {
                for (const id of chosen) placeCoresPicks.push({ action: member.action, id })
            } else {
                const dest = member.side === "own" ? ownHandIds : oppHandIds
                for (const id of chosen) {
                    moved.add(id)
                    dest.push(id)
                }
            }
        }
        if (need <= chosen.length) {
            settleMember()
            continue
        }
        if (state.interactiveTargets) {
            const { picked, choosing, ...rest } = action
            // 選び中のメンバーだけ choosing を引き継ぐ（次メンバーへ進むときに前の選択応答を誤読しないため）
            const isCurrent = action.choosingMember === i && choosing === true
            const prompt =
                m.kind === "leave"
                    ? `${sourceName}：残す相手のスピリットを選んでください`
                    : m.kind === "nexusDeckBottom"
                      ? `${sourceName}：デッキの下に戻す相手のネクサスを選んでください`
                      : m.kind === "deck"
                        ? `${sourceName}：デッキの${m.to === "deckTop" ? "上" : "下"}に戻す相手のスピリットを選んでください`
                        : m.kind === "placeCores"
                          ? `${sourceName}：コアを置く自分のスピリットを選んでください`
                          : m.side === "own"
                            ? `${sourceName}：手札に戻す自分のスピリットを選んでください`
                            : `${sourceName}：手札に戻す相手のスピリットを選んでください`
            const verb = m.kind === "leave" ? "残す" : m.kind === "nexusDeckBottom" ? "デッキの下に戻す" : m.kind === "deck" ? `デッキの${m.to === "deckTop" ? "上" : "下"}に戻す` : m.kind === "placeCores" ? "コアを置く" : "手札に戻す"
            const ids = pickTargets(ctx, { ...rest, ...(isCurrent ? { choosing: true as const } : {}), memberChosen, choosingMember: i, chosenIds: chosen }, {
                candidates: candidates.map((s) => s.instanceId),
                count: need,
                upTo: false,
                prompt,
                verb,
            })
            if (ids === null) return
            chosen = ids
        } else if (m.kind === "leave") {
            // 非対話の決定的簡略化：残す体は実効BPが低い方（bounce.ts の leaveCount と同じ分け方）
            chosen = [...candidates].sort((a, b) => effectiveBp(state, opp, a) - effectiveBp(state, opp, b)).slice(0, need).map((s) => s.instanceId)
        } else if (m.kind === "nexusDeckBottom") {
            chosen = candidates.slice(0, need).map((n) => n.instanceId)
        } else {
            const targetPid = (m.kind === "hand" && m.side === "own") || m.kind === "placeCores" ? owner : opp
            chosen = [...candidates].sort((a, b) => effectiveBp(state, targetPid, b) - effectiveBp(state, targetPid, a)).slice(0, need).map((s) => s.instanceId)
        }
        settleMember()
        memberChosen[i] = chosen
    }
    const runPlaceCores = (): void => {
        for (const p of placeCoresPicks) ctx.resolve(p.action, { targetInstanceId: p.id })
    }
    const finishEndBattle = (): void => {
        if (!hasEndBattle) return
        if (!state.battle) {
            log(state, `${sourceName}：バトルが発生していないため終了できなかった。`)
            return
        }
        log(state, `${sourceName}によって、行っていたバトルはただちに終了した。`)
        endBattleNow(state)
    }
    const oppIds = [...deckTopIds, ...deckBottomIds, ...oppHandIds]
    if (oppIds.length + ownHandIds.length + nexusDeckBottomIds.length === 0) {
        if (hasReturnMember) log(state, `${sourceName}：戻す対象がいなかった。`)
        runPlaceCores()
        recordMoved(state, [])
        finishEndBattle()
        return
    }
    // 相手側対象だけ耐性・対象の付け替えを通す（自分側対象は自分の効果なのでそのまま通す）。途中経過（picked）は simultaneous の action に載る
    const { choosing, chosenIds, choosingMember, picked, ...gateRest } = action
    const gateAction = { ...gateRest, memberChosen }
    const passedOpp =
        oppIds.length === 0
            ? []
            : gatePickedTargets(
                  ctx,
                  gateAction,
                  oppIds,
                  oppPoolIds,
                  (id) => findSpiritAny(state, id) ?? undefined,
                  attemptOf(ctx, "bounce", "targeted"),
                  (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
                  (pid) => pid === owner,
              )
    if (passedOpp === null) return
    const passedSet = new Set([...passedOpp, ...ownHandIds])
    // 同時解決のため、バウンス待機に入れる前にコアを置く（BS35-038 Q5802：相手の陰陽童を手札に戻してもライフから置かれる）
    runPlaceCores()
    const movedCards: string[] = []
    for (const id of deckTopIds) {
        const found = findSpiritAny(state, id)
        if (found && passedSet.has(id) && markBounce(state, found.pid, found.inst, "deckTop", sourceName)) movedCards.push(found.inst.cardId)
    }
    for (const id of deckBottomIds) {
        const found = findSpiritAny(state, id)
        if (found && passedSet.has(id) && markBounce(state, found.pid, found.inst, "deckBottom", sourceName)) movedCards.push(found.inst.cardId)
    }
    for (const id of nexusDeckBottomIds) {
        const nexus = state.players[opp].field.nexuses.find((n) => n.instanceId === id)
        if (nexus && markNexusBounce(state, opp, nexus, "deckBottom")) movedCards.push(nexus.cardId)
    }
    for (const id of [...oppHandIds, ...ownHandIds]) {
        const found = findSpiritAny(state, id)
        if (found && passedSet.has(id) && markBounce(state, found.pid, found.inst, "hand", sourceName)) movedCards.push(found.inst.cardId)
    }
    // デッキの下へ戻す順番は場の並び順（残す体の選び順からは決まらない）
    flushBounces(state, [...deckTopIds.filter((id) => passedSet.has(id)), ...deckBottomIds.filter((id) => passedSet.has(id)), ...nexusDeckBottomIds])
    recordMoved(state, movedCards)
    finishEndBattle()
}


// exhaust メンバーの simultaneous（BS30-X02-2「相手のスピリット1体と相手のアルティメット1体を疲労させる」）。
// 1文の複数対象は全部選んでから同時に適用する（BS30-006-1 と同じ読み）。書けるのは相手側を選ぶ
// exhaust{count:数}（filter あり可）、if の then の timedEffect{side:"own", count:1}（自分のスピリット1体への
// 期間つき付与。BS33-077「さらに」）、および自分のスピリットを選ぶ refresh（素のメンバー・if の then。P15-10-1）だけ。
// 破壊との混在は未対応（findBadSimultaneous と同じ形にすること）。
// 候補は通常の exhaust と同じく疲労していない体だけ（既に疲労した体も選べる一般則は exhaust 本体側の話で、ここでは変えない）
const simultaneousExhaustHandler: ActionHandler<"simultaneous"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const supportedTimed = (a: EffectAction): boolean =>
        a.type === "if" && a.else === undefined && a.then.type === "timedEffect" && a.then.side === "own" && a.then.count === 1 && a.then.all !== true && a.then.target === undefined
    const supportedRefreshLeaf = (a: EffectAction): boolean =>
        a.type === "refresh" &&
        a.all !== true &&
        a.anySide !== true &&
        a.target === undefined &&
        a.eventTargetOnly !== true &&
        a.upTo !== true &&
        a.countCounter === undefined &&
        (a.count === undefined || typeof a.count === "number") &&
        a.thenLevelUpThisTurn !== true &&
        a.thenBpIfCombined === undefined &&
        a.thenCantAttackThisTurn !== true &&
        a.recordOnlyRefreshed !== true
    const supportedRefresh = (a: EffectAction): boolean =>
        supportedRefreshLeaf(a) || (a.type === "if" && a.else === undefined && supportedRefreshLeaf(a.then))
    const supported = (a: EffectAction): boolean =>
        supportedTimed(a) ||
        supportedRefresh(a) ||
        (a.type === "exhaust" &&
        typeof a.count === "number" &&
        a.all !== true &&
        a.anySide !== true &&
        a.upTo !== true &&
        a.nexus === undefined &&
        a.nexusOnly !== true &&
        a.target === undefined &&
        a.side === undefined &&
        a.chooserIsTarget !== true &&
        a.budget === undefined &&
        a.countCounter === undefined &&
        a.countFromBofu !== true &&
        a.viaKyoshu !== true &&
        a.untilRefreshedCount === undefined &&
        a.noRefreshUntilOwnEndSteps === undefined &&
        a.noRefreshUntilGameEnd === undefined &&
        a.excludeIds === undefined &&
        a.excludeTarget !== true)
    if (!action.actions.every(supported)) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const picked = [...(action.chosenIds ?? [])]
    if (action.choosing && ctx.targetInstanceId !== undefined && action.picked?.settled !== true) picked.push(ctx.targetInstanceId)
    const targets: string[] = []
    const poolIds: string[] = []
    const timedPicks: { action: Extract<EffectAction, { type: "timedEffect" }>; id: string }[] = []
    const refreshPicks: string[] = []
    let pickIdx = 0
    for (const a of action.actions) {
        if (a.type === "if" && a.then.type === "timedEffect") {
            if (!ifCondMet(ctx, a.cond)) continue
            const timed = a.then
            const filter = normalizeFilter(ctx, timed)
            if (filter === SELF_REQUIRED) continue
            const candidates = targetableSpirits(state, owner, (sp) => matchesTarget(state, owner, sp, filter, self?.instanceId), filter)
            let id = picked[pickIdx]
            if (id !== undefined) pickIdx++
            if (id === undefined) {
                if (candidates.length === 0) {
                    log(state, `${sourceName}：効果を付与する自分のスピリットがいなかった。`)
                    continue
                }
                if (state.interactiveTargets && candidates.length >= 2) {
                    requestChoice(state, owner, `${sourceName}：効果を付与する自分のスピリットを選んでください`, candidates.map((sp) => sp.instanceId), false, { ...action, choosing: true, chosenIds: picked }, self)
                    return
                }
                id = [...candidates].sort((x, y) => effectiveBp(state, owner, y) - effectiveBp(state, owner, x))[0]!.instanceId
                picked.push(id)
                pickIdx++
            }
            timedPicks.push({ action: timed, id })
            continue
        }
        if (a.type === "refresh" || (a.type === "if" && a.then.type === "refresh")) {
            if (a.type === "if" && !ifCondMet(ctx, a.cond)) continue
            const ref = a.type === "if" ? (a.then as Extract<EffectAction, { type: "refresh" }>) : a
            const filter = normalizeFilter(ctx, ref)
            if (filter === SELF_REQUIRED) continue
            const count = ref.count ?? 1
            for (let i = 0; i < count; i++) {
                const candidates = refreshOneOwnCandidates(state, owner, self, filter).filter((sp) => !refreshPicks.includes(sp.instanceId))
                let id = picked[pickIdx]
                if (id !== undefined) pickIdx++
                if (id === undefined) {
                    if (candidates.length === 0) {
                        log(state, `${sourceName}の回復：対象がいなかった。`)
                        break
                    }
                    if (state.interactiveTargets && candidates.length >= 2) {
                        requestChoice(state, owner, `${sourceName}：回復させる自分のスピリットを選んでください`, candidates.map((sp) => sp.instanceId), false, { ...action, choosing: true, chosenIds: picked }, self)
                        return
                    }
                    id = [...candidates].sort((x, y) => Number(y.isRested) - Number(x.isRested) || effectiveBp(state, owner, y) - effectiveBp(state, owner, x))[0]!.instanceId
                    picked.push(id)
                    pickIdx++
                }
                refreshPicks.push(id)
            }
            continue
        }
        if (a.type !== "exhaust") continue
        const filter = normalizeFilter(ctx, a)
        if (filter === SELF_REQUIRED) continue
        for (let i = 0; i < (a.count as number); i++) {
            const candidates = pickEnemyCandidates(state, opp, Infinity, () => true, srcColors, srcType, "exhaust", filter).filter( // 疲労状態も選べる（確定規則298行目）
                (s) => !targets.includes(s.instanceId),
            )
            for (const c of candidates) if (!poolIds.includes(c.instanceId)) poolIds.push(c.instanceId)
            let id = picked[pickIdx]
            if (id !== undefined) pickIdx++
            if (id === undefined) {
                if (candidates.length === 0) {
                    log(state, `${sourceName}の疲労付与：対象がいなかった。`)
                    break
                }
                if (state.interactiveTargets && candidates.length >= 2) {
                    const kinds = a.filter?.kinds
                    const what = kinds !== undefined && kinds.length === 1 && kinds[0] === "ultimate" ? "アルティメット" : kinds?.includes("ultimate") ? "スピリット/アルティメット" : "スピリット"
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}の疲労付与：疲労させる相手の${what}を選んでください`,
                        candidates.map((s) => s.instanceId),
                        false,
                        { ...action, choosing: true, chosenIds: picked },
                        self,
                    )
                    return
                }
                id = [...candidates].sort((a, b) => Number(a.isRested) - Number(b.isRested) || effectiveBp(state, opp, b) - effectiveBp(state, opp, a))[0]!.instanceId // 自動は回復状態を先に
                picked.push(id)
                pickIdx++
            }
            targets.push(id)
        }
    }
    // 付与は疲労の適用より先に置く（同時なので、疲労で誘発する効果からも付与が見える）
    for (const t of timedPicks) ctx.resolve(t.action, { targetInstanceId: t.id })
    const passed = targets.length === 0
        ? []
        : gatePickedTargets(
            ctx,
            action,
            targets,
            poolIds,
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "exhaust", "targeted"),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            () => false,
        )
    if (passed === null) return
    for (const id of passed) {
        const found = findSpiritAny(state, id)
        if (!found || found.inst.isRested) continue
        exhaustSpirit(state, found.pid, found.inst, exhaustCauseOf(ctx, "targeted"))
        log(state, `${sourceName}：${getCard(found.inst.cardId).name}は疲労した。`)
    }
    for (const id of refreshPicks) {
        const found = findSpiritAny(state, id)
        if (!found) continue
        const wasRested = found.inst.isRested
        refreshSpirit(state, found.pid, found.inst, srcType)
        log(state, wasRested ? `${sourceName}：${getCard(found.inst.cardId).name}は回復した。` : `${getCard(found.inst.cardId).name}はすでに回復している。`)
    }
}

// 「Aして、B」＝同時に解決する（CONJUNCTION.md。BS04-108。2026-09-27 ユーザー確認）。
// 対象はすべて解決の開始時に決め、1回の破壊にまとめる（片方の破壊時の誘発がもう片方の対象を変えないように）。
// moveCards 召喚メンバーの simultaneous（BS39-X02【神軍】「手札とトラッシュにある…1枚ずつを…召喚できる」Q6285）。
// 書けるのは from:"hand"|"trash"・dest:"summon"・count:1 の単一召喚（picks・alsoFrom・combineToEach・side・chooserIsTarget・pay なし）。
// 各メンバーのカードを先に全部選び（optional なら枠ごとに「選ばない」も可）、選び終えてから startSummonBatch でまとめて同時召喚する。
// 選択途中の経過は memberChosen（枠ごとの選んだインデックス配列、空配列は「選ばない」確定）と choosingMember で持ち、
// 召喚実行キューは chosenIds（"<memberIdx>:<cardId>" の列）と memberChosen[0]（召喚済み cardId の列）で持つ
const isSupportedSimultaneousMoveSummon = (a: EffectAction): a is MoveCardsSummonAction =>
    a.type === "moveCards" &&
    a.dest === "summon" &&
    (a.from === "hand" || a.from === "trash") &&
    a.count === 1 &&
    a.picks === undefined &&
    a.alsoFrom === undefined &&
    a.combineToEach === undefined &&
    a.side === undefined &&
    a.chooserIsTarget !== true &&
    a.pay === "free"

const simultaneousMoveSummonHandler: ActionHandler<"simultaneous"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    if (!action.actions.every(isSupportedSimultaneousMoveSummon)) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const members = action.actions as MoveCardsSummonAction[]
    const zoneOf = (from: "hand" | "trash"): string[] => (from === "hand" ? state.players[owner].hand : state.players[owner].trashCards)

    // 召喚キュー実行中（chosenIds が立っている）
    if (action.chosenIds !== undefined) {
        const queue = action.chosenIds
        const done = action.memberChosen?.[0] ?? []
        if (queue.length === 0) {
            recordMoved(state, done)
            flushSummonBatch(state, owner)
            return
        }
        const entry = queue[0]!
        const sep = entry.indexOf(":")
        const memberIdx = Number(entry.slice(0, sep))
        const cardId = entry.slice(sep + 1)
        const restQueue = queue.slice(1)
        const m = members[memberIdx]!
        const from = m.from as "hand" | "trash"
        const zone = zoneOf(from)
        const j = zone.indexOf(cardId)
        if (j !== -1) {
            const opts = {
                surchargeBatch: true as const,
                ...(m.skipOnSummon ? { skipOnSummon: true as const } : {}),
                ...(m.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
                ...(m.summonedBy !== undefined ? { summonedBy: m.summonedBy } : {}),
                ...(summonExhaustedAfterMods(state, owner, self, m.summonedBy, m.exhausted) ? { exhausted: true as const } : {}),
            }
            if (from === "hand") summonFreeFromHandIndex(state, owner, sourceName, j, m.skipTensho, opts)
            else summonFreeFromTrashIndex(state, owner, sourceName, j, { ...opts, ...(m.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}) })
        }
        const { choosingMember: _cm, ...baseAction } = action
        const next: Extract<EffectAction, { type: "simultaneous" }> = {
            ...baseAction,
            chosenIds: restQueue,
            memberChosen: [j !== -1 ? [...done, cardId] : done],
        }
        if (state.winner) return
        if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
        else ctx.resolve(next, { chosenCardIndex: undefined })
        return
    }

    // 選択フェーズ：メンバーを順に確定する（choosingMember からの再開は chosenCardIndex 無しなら「選ばない」で確定）
    const memberChosen: string[][] = (action.memberChosen ?? []).map((xs) => [...xs])
    if (action.choosingMember !== undefined) {
        memberChosen[action.choosingMember] = chosenCardIndex !== undefined ? [String(chosenCardIndex)] : []
    }
    const usedByZone: Record<"hand" | "trash", Set<number>> = { hand: new Set(), trash: new Set() }
    for (let k = 0; k < memberChosen.length; k++) {
        const from = members[k]!.from as "hand" | "trash"
        for (const s of memberChosen[k] ?? []) usedByZone[from].add(Number(s))
    }

    while (memberChosen.length < members.length) {
        const i = memberChosen.length
        const m = members[i]!
        const from = m.from as "hand" | "trash"
        const zone = zoneOf(from)
        const valid = moveCardCandidates(state, owner, m, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId).filter(
            (j) => !usedByZone[from].has(j) && canPayFreeSummonSurcharge(state, owner, getCard(zone[j]!), 0, true),
        )
        if (valid.length === 0) {
            memberChosen.push([])
            continue
        }
        const optional = m.optional === true
        if (state.interactiveTargets && (valid.length >= 2 || optional)) {
            const zoneName = from === "hand" ? "手札" : "トラッシュ"
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `${sourceName}：${zoneName}から召喚するカードを選んでください（${i + 1}/${members.length}枠目）`,
                candidates: [],
                cardZone: from,
                cardOwner: owner,
                cardIndices: valid,
                optional,
                ...(optional ? { resolveOnSkip: true as const } : {}),
                action: { ...action, memberChosen, choosingMember: i },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        memberChosen.push([String(valid[0]!)])
        usedByZone[from].add(valid[0]!)
    }

    const queue: string[] = []
    for (let i = 0; i < members.length; i++) {
        const idxStr = memberChosen[i]?.[0]
        if (idxStr === undefined) continue
        const from = members[i]!.from as "hand" | "trash"
        const cardId = zoneOf(from)[Number(idxStr)]
        if (cardId !== undefined) queue.push(`${i}:${cardId}`)
    }
    if (queue.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：対象がなかった。`)
        return
    }
    delete state.summonSurchargePaid
    if (queue.length >= 2) startSummonBatch(state)
    const { choosingMember: _cm, ...baseAction } = action
    ctx.resolve({ ...baseAction, chosenIds: queue, memberChosen: [[]] }, { chosenCardIndex: undefined })
}

// 「このスピリットと自分の〜1体を破壊することで」（BS13-004）の2体も同時（2026-10-02 ユーザー確認）。
// 選ぶ分（destroy{side:"own"}・相手側を選ぶ destroy{count:数}・相手のネクサスを選ぶ destroy{nexus:"only", count:数}）は持ち主が先に全部決め、
// 途中経過は choosing／chosenIds で持ち回る。破壊待機には全部選び終えてからまとめて入れる（BS30-X07-4・BS30-006-1）
const simultaneousHandler: ActionHandler<"simultaneous"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    if (action.actions.some((a) => a.type === "moveCards")) {
        simultaneousMoveSummonHandler(ctx, action)
        return
    }
    if (action.actions.some((a) => a.type === "return" || (a.type === "if" && a.then.type === "return"))) {
        simultaneousReturnHandler(ctx, action)
        return
    }
    if (action.actions.some((a) => a.type === "exhaust")) {
        simultaneousExhaustHandler(ctx, action)
        return
    }
    // 書けるのは destroy{all}・destroy{target:"self"}・destroy{side:"own", count:数}・
    // 相手側を選ぶ destroy{count:数}（side 省略。BS30-X07-4）・相手のネクサスを選ぶ destroy{nexus:"only", count:数}（BS30-006-1）・
    // if の then の destroyBrave（相手の合体ブレイヴ1つを選ぶ形。BS31-074-1）・
    // if の then の destroy{nexus:"only", count:数}（条件つきで相手のネクサスを選ぶ形。BS31-006-1）・
    // if の then の相手側を選ぶ destroy{count:数}（条件つきで相手のスピリット/アルティメットを選ぶ形。BS31-022-2・SD29-009-1・010-2）。
    // それ以外は発揮しない（findBadSimultaneous・effectAction.ts の注記と同じ形にすること）
    const supportedDestroyBrave = (a: EffectAction): boolean =>
        a.type === "destroyBrave" && a.side === undefined && a.allHosts !== true && a.allBraves !== true && a.recordHost !== true
    const supportedDestroyAnyBrave = (a: EffectAction): boolean =>
        a.type === "removeOneOfAnyType" &&
        a.mode === "destroy" &&
        a.types !== undefined &&
        a.types.length === 1 &&
        a.types[0] === "brave" &&
        a.imajinOnly !== true &&
        a.maxBpFromSelf !== true &&
        a.sameColorAsEventSubject !== true &&
        a.colors === undefined &&
        (a.count === undefined || a.count === 1) &&
        a.all !== true
    const supportedNexusDestroy = (a: EffectAction): boolean =>
        a.type === "destroy" &&
        a.nexus === "only" &&
        a.side === undefined &&
        typeof a.count === "number" &&
        a.filter === undefined &&
        a.eachFilter === undefined &&
        a.countCounter === undefined &&
        a.anySide !== true &&
        a.chooserIsTarget !== true &&
        a.upTo !== true &&
        a.lowestCost !== true &&
        a.highestCost !== true &&
        a.highestCores !== true &&
        a.kindSwitch === undefined &&
        a.levelFilter === undefined
    const supportedDestroyAll = (a: EffectAction): boolean =>
        a.type === "destroy" && a.all === true && a.nexus === undefined
    const supportedEnemyDestroy = (a: EffectAction): boolean =>
        a.type === "destroy" &&
        a.all !== true &&
        a.nexus === undefined &&
        a.side === undefined &&
        typeof a.count === "number" &&
        a.anySide !== true &&
        a.eachFilter === undefined &&
        a.countCounter === undefined &&
        a.countPerOpponentTrashMagicColors !== true &&
        a.chooserIsTarget !== true &&
        a.upTo !== true &&
        a.lowestCost !== true &&
        a.highestCost !== true &&
        a.highestCores !== true &&
        a.kindSwitch === undefined
    const supported = (a: EffectAction): boolean => {
        if (a.type === "if") return a.else === undefined && (supportedDestroyBrave(a.then) || supportedDestroyAnyBrave(a.then) || supportedNexusDestroy(a.then) || supportedDestroyAll(a.then) || supportedEnemyDestroy(a.then))
        if (supportedDestroyBrave(a) || supportedDestroyAnyBrave(a)) return true
        if (a.type !== "destroy") return false
        if (a.target === "self" || a.all === true || (a.side === "own" && typeof a.count === "number")) return a.nexus === undefined
        if (a.nexus === "only") return supportedNexusDestroy(a)
        return supportedEnemyDestroy(a)
    }
    if (!action.actions.every(supported)) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const picked = [...(action.chosenIds ?? [])]
    if (action.choosing && ctx.targetInstanceId !== undefined && action.picked?.settled !== true) picked.push(ctx.targetInstanceId)
    const targets: { pid: PlayerId; instanceId: string }[] = []
    const nexusTargets: { pid: PlayerId; instanceId: string }[] = []
    const braveTargets: { host: CardInstance; brave: CardInstance }[] = []
    const memberDraws: { ids: string[]; hasOpponent: boolean; count: number }[] = []
    const add = (pid: PlayerId, instanceId: string, bucket?: { ids: string[]; hasOpponent: boolean }): void => {
        if (!targets.some((x) => x.instanceId === instanceId)) {
            targets.push({ pid, instanceId })
            if (bucket) {
                bucket.ids.push(instanceId)
                if (pid === opp) bucket.hasOpponent = true
            }
        }
    }
    if (self && action.actions.some((a) => a.type === "destroy" && a.target === "self")) add(findSpiritAny(state, self.instanceId)?.pid ?? owner, self.instanceId)
    let pickIdx = 0
    const choiceExtra = self === null && ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : undefined
    // 相手のネクサスを選ぶ分（素のメンバーと if の then の両方）。全部選び終えてからまとめて破壊待機に入れる（BS30-006-1）。
    // 選択待ちを立てたら true を返す
    const pickNexuses = (count: number): boolean => {
        for (let i = 0; i < count; i++) {
            const candidates = targetableNexuses(state, opp, (n) => !isTrashWaiting(n) && !nexusTargets.some((x) => x.instanceId === n.instanceId))
            let id = picked[pickIdx++]
            if (id === undefined) {
                if (candidates.length === 0) {
                    log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                    break
                }
                if (state.interactiveTargets && candidates.length >= 2) {
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}の破壊効果：破壊する相手のネクサスを選んでください`,
                        candidates.map((n) => n.instanceId),
                        false,
                        { ...action, choosing: true, chosenIds: picked },
                        self,
                        "target",
                        undefined,
                        undefined,
                        undefined,
                        choiceExtra,
                    )
                    return true
                }
                // 非対話は destroyHandler のネクサス経路と同じく先頭
                id = candidates[0]!.instanceId
                picked.push(id)
            }
            nexusTargets.push({ pid: opp, instanceId: id })
        }
        return false
    }
    // スピリット/アルティメットを選ぶ分（素のメンバーと if の then の両方）。まだ1体も破壊待機に
    // 入れていない。前に選んだ体だけを候補から除き、全部選び終えてから1回の破壊待機にまとめる。
    // 相手側は destroyHandler と同じく破壊待機の体を候補にしない（TIMING_CHART §1.5）。
    // 選択待ちを立てたら true を返す
    const pickDestroy = (a: Extract<EffectAction, { type: "destroy" }>, bucket?: { ids: string[]; hasOpponent: boolean }): boolean => {
        const filter = normalizeFilter(ctx, a)
        if (filter === SELF_REQUIRED) return false
        const own = a.side === "own"
        for (let i = 0; i < (a.count as number); i++) {
            const candidates = (own
                ? ownSideDestroyCandidates(state, owner, self?.instanceId, filter)
                : pickEnemyCandidates(state, opp, Infinity, (s) => !isTrashWaiting(s) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
            ).filter((s) => !targets.some((x) => x.instanceId === s.instanceId))
            let id = picked[pickIdx++]
            if (id === undefined) {
                if (candidates.length === 0) {
                    log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                    break
                }
                if (state.interactiveTargets && candidates.length >= 2) {
                    const kinds = a.filter?.kinds
                    const what = kinds !== undefined && kinds.length === 1 && kinds[0] === "ultimate" ? "アルティメット" : "スピリット"
                    requestChoice(
                        state,
                        owner,
                        own ? `${sourceName}の破壊効果：破壊する自分のスピリットを選んでください` : `${sourceName}の破壊効果：破壊する相手の${what}を選んでください`,
                        candidates.map((s) => s.instanceId),
                        false,
                        { ...action, choosing: true, chosenIds: picked },
                        self,
                        "target",
                        undefined,
                        undefined,
                        undefined,
                        choiceExtra,
                    )
                    return true
                }
                const pid = own ? owner : opp
                id = candidates.reduce((best, s) => (effectiveBp(state, pid, s) > effectiveBp(state, pid, best) ? s : best)).instanceId
                picked.push(id)
            }
            add(own ? owner : opp, id, bucket)
        }
        return false
    }
    const pickDestroyBrave = (db: Extract<EffectAction, { type: "destroyBrave" }>): boolean => {
        if (db.side === "own") return false
        const braveFilter = db.filter === undefined ? undefined : normalizeFilter(ctx, { filter: db.filter })
        if (braveFilter === SELF_REQUIRED) return false
        const hosts = destroyBraveHostCandidates(ctx, "targeted", braveFilter, undefined, db.hostKinds).filter((h) =>
            destroyableBravesOfHost(ctx, h, "targeted", braveFilter, opp).some((b) => !braveTargets.some((x) => x.brave.instanceId === b.instanceId)),
        )
        let hostId = picked[pickIdx++]
        if (hostId === undefined) {
            if (hosts.length === 0) {
                log(state, `${sourceName}：ブレイヴを破壊できる相手の合体スピリットがいなかった。`)
                return false
            }
            if (state.interactiveTargets && hosts.length >= 2) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：ブレイヴを破壊する相手の合体スピリットを選んでください`,
                    hosts.map((h) => h.instanceId),
                    false,
                    { ...action, choosing: true, chosenIds: picked },
                    self,
                )
                return true
            }
            hostId = hosts[0]!.instanceId
            picked.push(hostId)
        }
        const host = hosts.find((h) => h.instanceId === hostId)
        if (!host) return false
        const options = destroyableBravesOfHost(ctx, host, "targeted", braveFilter, opp).filter(
            (b) => !braveTargets.some((x) => x.brave.instanceId === b.instanceId),
        )
        if (options.length === 0) return false
        let brave: CardInstance | undefined
        if (options.length === 1) {
            brave = options[0]
        } else {
            let braveId = picked[pickIdx++]
            if (braveId === undefined) {
                if (state.interactiveTargets) {
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：破壊するブレイヴを選んでください`,
                        options.map((b) => b.instanceId),
                        false,
                        { ...action, choosing: true, chosenIds: picked },
                        self,
                    )
                    return true
                }
                braveId = options[0]!.instanceId
                picked.push(braveId)
            }
            brave = options.find((b) => b.instanceId === braveId)
        }
        if (brave) braveTargets.push({ host, brave })
        return false
    }
    // 相手のブレイヴ1つ（スピリット状態のブレイヴ・合体中のブレイヴの両方。BS44-RV007）
    const pickDestroyAnyBrave = (): boolean => {
        const oppPlayer = state.players[opp]
        const spiritBraves = targetableSpirits(
            state,
            opp,
            (sp) =>
                getCard(sp.cardId).type === "brave" &&
                !isTrashWaiting(sp) &&
                !targets.some((x) => x.instanceId === sp.instanceId) &&
                resistanceAgainst(state, opp, sp, { ...attemptOf(ctx, "destroy", "targeted"), probing: true }) === null,
        )
        const combinedBraves = oppPlayer.field.combinedBraves.filter((b) => {
            if (isTrashWaiting(b) || braveTargets.some((x) => x.brave.instanceId === b.instanceId)) return false
            const hosts = battlers(oppPlayer).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === b.instanceId))
            if (hosts.length === 0) return false
            return hosts.every(
                (h) =>
                    canBeTargeted(state, h) &&
                    resistanceAgainst(state, opp, h, { ...attemptOf(ctx, "other", "targeted"), probing: true }) === null &&
                    resistanceAgainst(state, opp, b, { ...attemptOf(ctx, "destroy", "targeted"), probing: true }) === null,
            )
        })
        const candidates: CardInstance[] = [...spiritBraves, ...combinedBraves]
        let id = picked[pickIdx++]
        if (id === undefined) {
            if (candidates.length === 0) {
                log(state, `${sourceName}の破壊効果：破壊できる相手のブレイヴがいなかった。`)
                return false
            }
            if (state.interactiveTargets && candidates.length >= 2) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}の破壊効果：破壊する相手のブレイヴを選んでください`,
                    candidates.map((c) => c.instanceId),
                    false,
                    { ...action, choosing: true, chosenIds: picked },
                    self,
                    "target",
                    undefined,
                    undefined,
                    undefined,
                    choiceExtra,
                )
                return true
            }
            id = candidates[0]!.instanceId
            picked.push(id)
        }
        const spBrave = spiritBraves.find((s) => s.instanceId === id)
        if (spBrave) {
            add(opp, spBrave.instanceId)
            return false
        }
        const cb = combinedBraves.find((b) => b.instanceId === id)
        if (cb) {
            const host = battlers(oppPlayer).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === cb.instanceId))
            if (host) braveTargets.push({ host, brave: cb })
        }
        return false
    }
    for (const a of action.actions) {
        if (a.type === "if") {
            if (!ifCondMet(ctx, a.cond)) continue
            if (a.then.type === "destroy") {
                const bucket = a.then.drawPerDestroyed ? { ids: [] as string[], hasOpponent: false } : undefined
                if (a.then.all === true) {
                    const list = destroyAllTargetList(ctx, a.then)
                    if (list !== SELF_REQUIRED) for (const t of list) add(t.pid, t.instanceId, bucket)
                    if (bucket && a.then.drawPerDestroyed && bucket.ids.length > 0) memberDraws.push({ ...bucket, count: a.then.drawPerDestroyed })
                    continue
                }
                if (a.then.nexus === "only" ? pickNexuses(a.then.count as number) : pickDestroy(a.then, bucket)) return
                if (bucket && a.then.drawPerDestroyed && bucket.ids.length > 0) memberDraws.push({ ...bucket, count: a.then.drawPerDestroyed })
                continue
            }
            if (a.then.type === "destroyBrave" && pickDestroyBrave(a.then)) return
            if (supportedDestroyAnyBrave(a.then) && pickDestroyAnyBrave()) return
            continue
        }
        if (a.type === "destroyBrave") {
            if (pickDestroyBrave(a)) return
            continue
        }
        if (supportedDestroyAnyBrave(a)) {
            if (pickDestroyAnyBrave()) return
            continue
        }
        if (a.type !== "destroy" || a.target === "self") continue
        if (a.nexus === "only") {
            if (pickNexuses(a.count as number)) return
            continue
        }
        const bucket = a.drawPerDestroyed ? { ids: [] as string[], hasOpponent: false } : undefined
        if (a.all) {
            const list = destroyAllTargetList(ctx, a)
            if (list === SELF_REQUIRED) continue
            for (const t of list) add(t.pid, t.instanceId, bucket)
            if (bucket && a.drawPerDestroyed && bucket.ids.length > 0) memberDraws.push({ ...bucket, count: a.drawPerDestroyed })
            continue
        }
        if (pickDestroy(a, bucket)) return
        if (bucket && a.drawPerDestroyed && bucket.ids.length > 0) memberDraws.push({ ...bucket, count: a.drawPerDestroyed })
    }
    // 同時に指定された対象を1回の指定として扱う（TARGET_REDIRECT.md §3.2 C）。
    // ネクサス破壊やブレイヴ切り離しより先に settleList を通す（【影武者】で付け替えたときはネクサス・ブレイヴも含めて付け替え先のみになる。Q962）
    const { choosing: _choosing, ...baseAction } = action
    const resumeAction: Extract<EffectAction, { type: "simultaneous" }> = { ...baseAction, chosenIds: picked }
    const settled = settleList(ctx, resumeAction, targets, attemptOf(ctx, "destroy", "area"))
    if (settled === null) return
    const redirectedId = redirectedTargetId(ctx, action)
    const redirected = redirectedId !== undefined
    // ネクサスは destroyTargetList（スピリット／アルティメット用）の対象外なので、選んだ分をここでまとめて破壊待機に入れる。
    // 付け替えが起きたときは対象が付け替え先のスピリットのみに変わっているのでネクサス・ブレイヴは破壊しない（Q962）
    if (!redirected) {
        const nexusScope = currentRecordScope(state)
        for (const t of nexusTargets) {
            const nexus = state.players[t.pid].field.nexuses.find((n) => n.instanceId === t.instanceId)
            if (nexus !== undefined && destroyNexus(state, t.pid, t.instanceId, ctx.destroyContext)) {
                recordMoved(state, [nexus.cardId], nexusScope)
            }
        }
    }
    const passedBraves: { host: CardInstance; brave: CardInstance }[] = []
    if (!redirected) {
        for (const bt of braveTargets) {
            const passed = gateBraveTargets(ctx, opp, bt.host, [bt.brave], "destroy", "targeted", resumeAction)
            if (passed === null) return
            if (passed[0]) passedBraves.push({ host: bt.host, brave: passed[0] })
        }
    }
    // 合体ブレイヴを先に切り離して同じ effectId の破壊待機に入れ、続けてホスト側を破壊待機に入れる
    // （ホスト破壊時にブレイヴが残る選択を出さず、A・B 同時に解決させる）
    if (passedBraves.length > 0) destroyCombinedBraves(state, opp, passedBraves, ctx.destroyContext)
    // 【影武者】等で付け替えられたときは対象が付け替え先1体に置き換わるため、相手対象を持っていたメンバーの ids を差し替える
    const memberDrawPerDestroyed = memberDraws.map((m) => ({
        ids: redirectedId !== undefined && m.hasOpponent ? [redirectedId] : m.ids,
        count: m.count,
    }))
    destroyTargetList(ctx, settled, memberDrawPerDestroyed.length > 0 ? { ...action, memberDrawPerDestroyed } : action)
}

// 【Re覚醒】覚醒モードを開く印（26系）。pendingChoiceを立てずログのみのno-op。
// 覚醒そのものはクライアントが覚醒UIから GameAction "awaken" を個別に送る（2026-10-08ユーザー確認）
// standard 版（26系）の語彙（types/standardAction.ts）
const openAwakenModeHandler: ActionHandler<"openAwakenMode"> = (ctx) => {
    const { state, sourceName } = ctx
    log(state, `${sourceName}：覚醒モードを開いた。（覚醒は覚醒UIから個別に宣言してください）`)
}

// 「〜とき／〜なら B（他のときは C）」。条件は解決する時点の盤面・記録で判定する
// （中断して再開スタックから来た場合も、前のアクションを解決した後に判定される＝IF_UNIFY.md Q3）
const ifHandler: ActionHandler<"if"> = (ctx, action) => {
    const { state, owner, self, srcColors, srcType, sourceName } = ctx
    const cond = action.cond
    // cond を省いた if は then を必ず解決する（oncePerTurn の枠だけを付けたいとき。BS22-X04）
    const met = ifCondMet(ctx, cond, action.rensaSymbolSnapshot)
    const onceSpec = action.oncePerTurn !== undefined ? { id: action.oncePerTurn, ...(action.onceScope ? { onceScope: action.onceScope } : {}) } : undefined
    if (met && onceSpec !== undefined && self !== null && isOnceUsed(state, owner, self, onceSpec, "triggeredUsedTurn")) {
        log(state, `${sourceName}：このターンはすでに使っている。`)
        return
    }
    if (met && action.optional === true && !action.confirmed && state.interactiveTargets) {
        requestActivationConfirm(
            state,
            owner,
            `${sourceName}：効果を発揮しますか？`,
            { ...action, confirmed: true },
            self,
            undefined,
            { sourceCardId: ctx.sourceCardId, sourceType: srcType, sourceColors: srcColors },
        )
        return
    }
    if (met && onceSpec !== undefined && self !== null && !claimOnce(state, owner, self, onceSpec, "triggeredUsedTurn")) {
        log(state, `${sourceName}：このターンはすでに使っている。`)
        return
    }
    const branch = met ? action.then : action.else
    if (branch === undefined) {
        log(state, `${sourceName}：条件を満たさなかった。`)
        return
    }
    // 【連鎖】の[色]の節が発揮したら、解決後に「【連鎖】が発揮したとき」を起こす（027・033）
    if (action.rensa !== true) {
        ctx.resolve(branch)
        return
    }
    // ownColorSymbols は究極・神のシンボルも数えられるが、【連鎖】が発揮したときの色は色シンボルのときだけ
    const rensaColor = met && cond !== undefined && "count" in cond && typeof cond.count === "object" && "ownColorSymbols" in cond.count ? onlyColors([cond.count.ownColorSymbols])[0] : undefined
    // マジックは self が無く、「【連鎖】が発揮したとき」の誘発先も無い
    if (rensaColor !== undefined && self !== null) {
        ctx.resolve({ type: "sequence", actions: [markRensa(branch), { type: "rensaActivated", color: rensaColor, drawFrom: state.drawCount?.[owner] ?? 0 }] })
        return
    }
    ctx.resolve(markRensa(branch))
}

// 器AK：発生源の持ち主から見た相手がいま自分のメインステップにいるなら、強制的にアタックステップへ進める
// （PhaseManager.toAttackPhase。相手がメインステップにいなければ何もしない＝BS13-067光導く巨塔Lv2）。
// who:"turnPlayer"（BS13-046/071青バッチ）は誰のターンかを問わず、メインステップにいれば終了させる
// （「お互い、マジックの効果を使用したとき」＝自分がマジックを使っても自分のメインステップが終わる）
const forceEndMainStepHandler: ActionHandler<"forceEndMainStep"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    if (state.phase !== "main") return
    // 第2メインステップはアタックステップの後なので、終了させてもアタックステップへは進めない。何もしない
    if (state.secondMainStep === true) return
    if ((action.who ?? "opponent") === "opponent") {
        const opp = opponentOf(owner)
        if (state.turnPlayer !== opp) return
        log(state, `${sourceName}：${state.players[opp].name}のメインステップを終了させた。`)
    } else {
        log(state, `${sourceName}：${state.players[state.turnPlayer].name}のメインステップを終了させた。`)
    }
    if (nextStep(state) === "attack" && !attackStepSkippedFor(state, state.turnPlayer)) toAttackPhase(state)
    else endTurn(state)
}

// バースト専用（docs/design/BURST.md）：発動中のバーストのカード自身をコストを支払わずに召喚する。
// スピリット/ネクサスのみ（マジックには書かない。validate:cardsが検査する）。
// **バースト発動の確認応答は self=null で解決される**ため、対象カードは state.players[owner].burst
// から読む（burst は承認された時点でもまだ非公開のまま残っている＝この関数がここで空にする）。
// 【Uハンド】で手札から発動したバーストはスロットに無いので、解決中のバーストカード
// （ctx.sourceCardId。宣言のカード）から読む。スロットは、そのカードが入っているときだけ空にする
export function summonBurstCardFreeHandler(ctx: ActionCtx, action0: Extract<EffectAction, { type: "summon"; from: "burst" }>): void {
    let action = action0
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const cardId = ctx.sourceCardId ?? player.burst
    // 記録の枠は開始時に控える（召喚時誘発が枠を変えても自分の枠に書く。#1343）
    const scope = currentRecordScope(state)
    // 召喚できたときだけ記録を残す（続きを if{last} で止める。「この効果発揮後」）
    recordMoved(state, [], scope)
    if (cardId === null) {
        log(state, `${sourceName}：発動中のバーストが見つからなかった。`)
        return
    }
    const card = getCard(cardId)
    if (card.type === "nexus") {
        if (placeDenial(cardId, false) !== null) {
            log(state, `${sourceName}：${card.name}はコストを支払わなければ配置できない。`)
            return
        }
        if (action.optional === true && !action.confirmed && state.interactiveTargets) {
            requestActivationConfirm(state, owner, `${card.name}：コストを支払わずに配置しますか？`, { ...action, confirmed: true }, null, undefined, { sourceCardId: cardId })
            return
        }
        if (player.burst === cardId) {
            player.burst = null
            player.burstSet = false
        }
        const inst = createInstance(cardId, state.turn, 0)
        action.keywordResolvedRecord?.arrivedInstanceIds.push(inst.instanceId)
        placeNexusOnField(player, inst)
        log(state, `${player.name}はバーストとして${card.name}を配置した。`)
        fireNexusDeployed(state, owner, inst, [])
        return
    }
    if (!isSummonableCardType(card.type)) {
        log(state, `${sourceName}：このカードは召喚できない。`)
        return
    }
    // BS16-058サテライド・バード：このターンの間、お互い、バースト効果でスピリットを召喚できない。
    // バーストの発動自体は止めず、召喚だけ不発にしてトラッシュへ送る（ブレイヴは対象外）
    const denial = summonDenial(state, { pid: owner, cardId, from: "burst", cause: "effect", ...(action.burstSetEffect === true ? {} : { viaBurstAction: true as const }), mayCombine: true, ...(action.payCost || isEffectPayPaid(action.pay) ? { paid: true as const } : {}) })
    if (denial) {
        if (action.burstSetEffect === true) {
            // セット中カード自身の効果による召喚はバースト発動ではないので、不発でもセットしたまま残る
            log(state, `${sourceName}：${denial}：${card.name}を召喚できなかった。`)
            return
        }
        if (player.burst === cardId) {
            player.burst = null
            player.burstSet = false
        }
        player.trashCards.push(cardId)
        action.keywordResolvedRecord?.trashedCardIds.push(cardId)
        log(state, `${sourceName}：${denial}：${card.name}をトラッシュへ置いた。`)
        return
    }
    if (action.optional === true && !action.confirmed && state.interactiveTargets) {
        const combineHostId = card.type === "brave" ? braveCombineCandidates(state, owner, cardId)[0] : undefined
        const minMaintain = combineHostId !== undefined ? 0 : summonMinCores(state, owner, card)
        if (action.tenshoDone !== true && hasBurstTensho(card) && burstTenshoTargets(state, owner, card).length === 0) {
            log(state, `${sourceName}：【バースト転召】で、コアをボイドに置いた後も召喚できる自分のスピリットがいないため、${card.name}を召喚できなかった。`)
            return
        }
        if (!action.payCost && !isEffectPayPaid(action.pay) && !canPayFreeSummonSurcharge(state, owner, card, minMaintain, true)) {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return
        }
        requestActivationConfirm(
            state,
            owner,
            `${card.name}：${action.payCost || isEffectPayPaid(action.pay) ? "コストを支払って" : "コストを支払わずに"}召喚しますか？`,
            { ...action, confirmed: true },
            null,
            undefined,
            { sourceCardId: cardId },
        )
        return
    }
    // 手順は「転召（対象のコアをボイドへ）→ 置くコアを選んで払う → 場に出す → 召喚時効果」（RESUME_STACK.md §6。2026-08-13 ユーザー確認）。
    // summoningInstanceId は立てない（バースト札は burst に残っており、保存則の検査が二重に数える）。
    // 『転召したとき』の保留も使わず、その場で発火する（【バースト転召】持ちは BS18-X01 だけで、自身の ownTensho 誘発は無い）。
    // 転召を先に済ませるのは、対象が置くコアの支払い元として枯れて召喚できなくなるのを避けるため（#664）。
    // 以降の再実行（転召の選択待ち・置くコアの待ち）には action.tenshoDone で済んだことを運ぶ
    if (action.tenshoDone !== true && hasBurstTensho(card)) {
        // 転召した後に召喚（Lv1 の維持コア）ができる対象がいなければ、転召もしない。カードは発動したバーストとしてトラッシュへ行く
        const targets = burstTenshoTargets(state, owner, card)
        if (targets.length === 0) {
            log(state, `${sourceName}：【バースト転召】で、コアをボイドに置いた後も召喚できる自分のスピリットがいないため、${card.name}を召喚できなかった。`)
            return
        }
        // 転召の解決だけに使う仮の個体（Lv1）。場には出さず、実体は維持コアを払った後に作り直す
        const provisional = createInstance(cardId, state.turn, summonMinCores(state, owner, card))
        resolveTensho(state, owner, provisional, true, false, new Set(targets.map((t) => t.instanceId)))
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: owner, action: { ...action, tenshoDone: true } }])
            return
        }
        action = { ...action, tenshoDone: true }
    }
    // ブレイヴカードのバースト召喚は、合体条件を満たすホストがいれば直接合体（ダイレクトブレイヴ＝
    // 維持コア0）も選べる。対話ありでは他の効果召喚と同じく合体先を聞き、選ばなければスピリット状態で
    // 召喚する（BRAVE.md §12.6。#1476。以前は候補の先頭へ自動合体する簡略化で、スピリット状態も
    // 先頭以外の合体先も選べなかった）。非対話は従来どおり先頭へ自動合体する。
    // 順序は任意確認・転召の後、置くコア／コストの選択の前（維持コアが合体かどうかで変わるため）。
    // 選んだ合体先は action.combineChoice で運ぶ（後の選択待ちで再入しても失わない）
    if (action.combineChoice === "asked") {
        action = { ...action, combineChoice: resolveAskedBraveCombineChoice(state, owner, cardId, ctx.targetInstanceId) }
    }
    if (action.ultimateTollChoice?.askingIndex !== undefined) {
        const resolved = resolveAskedEffectUltimateSummonTollChoice(state, owner, card, action.ultimateTollChoice, ctx.targetInstanceId)
        action = resolved !== undefined ? { ...action, ultimateTollChoice: resolved } : action
    }
    if (action.combineChoice === undefined) {
        // 合体先選択の共通ゲート（#1476）。スピリット状態の維持コアが払えないときは、
        // 合体が唯一の召喚の形なので選ばないを出さない
        const canSpiritState =
            action.payCost === true || isEffectPayPaid(action.pay) || canPayFreeSummonSurcharge(state, owner, card, summonMinCores(state, owner, card), true)
        const asked = askBraveCombineChoice(state, owner, cardId, { ...action, combineChoice: "asked" }, ctx.self ? ctx.self.instanceId : null, { canSpiritState })
        if (asked) {
            if (state.pendingChoice) state.pendingChoice.sourceCardId = cardId
            return
        }
    }
    // globalConstraint "lifeToll"（gate:"summon"：SD40-001）：ライフのコアをボイドに置くか確認
    if (action.placeCores === undefined) {
        const lifeRes = askEffectSummonLifeTollChoice(
            state,
            owner,
            card,
            "burst",
            (lifeTollChoice) => ({ ...action, lifeTollChoice }),
            ctx.self ? ctx.self.instanceId : null,
            action.lifeTollChoice,
            ctx.chosenOption,
        )
        if (lifeRes === "suspended") {
            if (state.pendingChoice) state.pendingChoice.sourceCardId = cardId
            return
        }
        if (lifeRes === "decline") return
    }
    // N7（BS39-045）：効果によるアルティメット召喚の追加コスト（デッキ下に戻すアルティメット）が複数候補なら選ばせる
    if (action.placeCores === undefined) {
        const asked = askEffectUltimateSummonTollChoice(
            state,
            owner,
            card,
            (ultimateTollChoice) => ({ ...action, ultimateTollChoice }),
            ctx.self ? ctx.self.instanceId : null,
            action.ultimateTollChoice,
        )
        if (asked) {
            if (state.pendingChoice) state.pendingChoice.sourceCardId = cardId
            return
        }
    }
    const combineHostId =
        card.type !== "brave"
            ? undefined
            : action.combineChoice !== undefined
              ? braveChoiceHostId(action.combineChoice)
              : braveCombineCandidates(state, owner, cardId)[0]
    // placeCores が付いていれば、置くコアの選択待ちで payCost のコストと余分は払い済み（summonCores.ts）
    const maintain = combineHostId !== undefined ? 0 : action.placeCores ?? summonMinCores(state, owner, card)
    // payCost（BS15-004ハンゾウ・シノビ・ドラゴン）：通常の召喚コストも支払う（効果文に「コストを支払わずに」が
    // 無いカード）。バースト確認では paySources を渡せないため、支払い元はリザーブのみ（決定的簡略化）
    // payCost でなくても、相手の転召の祭壇などの余分は払う（2026-10-15）
    if (action.surchargePrepaid) state.summonSurchargePaid = owner
    const paidByPay = isEffectPayPaid(action.pay)
    const costAt = (n: number) =>
        action.pay !== undefined
            ? resolveEffectPay(state, owner, card, action.pay, { fromHand: false, effectSummon: true, millDeckCount: n }).cost
            : action.payCost
              ? effectiveCost(state, owner, card, false, [], false, false, false, undefined, undefined, undefined, true, n)
              : 0
    let millDeckCount = action.millDeckCount ?? 0
    if (action.payCost === true && action.placeCores === undefined && action.millDeckCount === undefined) {
        const millRes = askSummonMillCount({
            state,
            pid: owner,
            card,
            costAt,
            resume: action,
            from: "other",
            ...(combineHostId !== undefined ? { payableAt: (c: number) => normalReserveOf(player) >= c + summonVoidToll(state, card, owner) } : {}),
        })
        if (millRes.status === "suspended") return
        if (millRes.status === "unpayable") {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return
        }
        if (millRes.status === "done") millDeckCount = millRes.millDeckCount
    }
    const fullCost = costAt(millDeckCount)
    const cost = action.placeCores !== undefined ? 0 : fullCost
    const owed = action.payCost || paidByPay ? fullCost : surchargeOwed(state, owner, card, true)
    const surchargeOnly = !action.payCost && !paidByPay && owed > 0
    const resumeAction = millDeckCount > 0 || action.millDeckCount !== undefined ? { ...action, millDeckCount } : action
    // 余分コスト（BS43-012 等）が掛かるバースト召喚は、払わずに召喚しないことも選べる（Q6893）。
    // 他のバースト効果はこの召喚より前に解決済みで、断ったらカードはトラッシュへ行く
    if (combineHostId === undefined && action.placeCores === undefined && askSummonCores(state, owner, card, owed, surchargeOnly ? { ...resumeAction, surchargePrepaid: true } : resumeAction, surchargeOnly, false, action.optional === true || surchargeOnly, false, undefined, surchargeOnly)) return
    // pay（EffectPay）はフィールド＋リザーブから払える（「Nコスト支払って」。payCost のリザーブのみとは別）。
    // 対話では askSummonCores の支払い待ちで払い済み（placeCores あり）になる。非対話は summonPayPlan で自動で払う
    const payPlan = paidByPay && action.placeCores === undefined ? summonPayPlan(state, owner, cost + maintain + summonVoidToll(state, card, owner)) : undefined
    if (
        paidByPay
            ? action.placeCores === undefined && payPlan === null
            : action.payCost
              ? normalReserveOf(player) < maintain + cost + summonVoidToll(state, card, owner)
              : !canPayFreeSummonSurcharge(state, owner, card, maintain, true)
    ) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        return
    }
    if (!action.payCost && !paidByPay && action.placeCores === undefined && askSurchargePay(state, owner, card, true, maintain, { ...action, surchargePrepaid: true }, { declinable: true })) return
    if (player.burst === cardId) {
        player.burst = null
        player.burstSet = false
        if (player.burstRevealedCardId === cardId) delete player.burstRevealedCardId
    }
    if (action.payCost || paidByPay) payVoidToll(state, owner, card)
    const placeSoul = action.placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
    const paid = action.payCost || paidByPay ? undefined : payFreeSummonSurchargeKeeping(state, owner, card, true, maintain - (placeSoul ? 1 : 0))
    const autoPaid = payPlan ? payAutoPlan(state, owner, cost, maintain, payPlan) : undefined
    const placedFromField = paid?.placedFromField ?? autoPaid?.placedFromField ?? 0
    const soulMaintain = placeSoul || (paid?.soulMaintain ?? false) || (autoPaid?.soulMaintain ?? false)
    player.reserve -= maintain + (autoPaid ? 0 : cost) - placedFromField - (soulMaintain ? 1 : 0)
    if (!autoPaid) player.trashCores += cost
    if (!paySummonLifeToll(state, owner, cardId, { from: "burst", cause: "effect" })) return
    payEffectUltimateSummonToll(state, owner, card, action.ultimateTollChoice)()
    const inst = createSummoned(state, owner, cardId, maintain, "burst", undefined, action.exhausted, owner)
    // immediate 節の召喚はキーワードの召喚ではないので arrived だけ書く（発生源から除く分。Q5952）
    action.keywordResolvedRecord?.arrivedInstanceIds.push(inst.instanceId)
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    const combineHost = combineHostId !== undefined ? findSpiritAny(state, combineHostId)?.inst : undefined
    if (combineHost !== undefined) {
        attachBrave(state, owner, combineHost, inst, { summoned: true })
    } else {
        placeSummonedOnField(state, owner, inst)
    }
    log(
        state,
        `${player.name}は${action.burstSetEffect === true ? "セットしていた" : "バーストとして"}${combineHost !== undefined ? `${getCard(combineHost.cardId).name}に合体させて` : ""}${card.name}を` +
            (action.payCost || paidByPay ? `コスト${fullCost}を支払って召喚した。` : "召喚した。"),
    )
    const seqFrame = {
        kind: "action" as const,
        selfInstanceId: inst.instanceId,
        action: {
            type: "summonSequence" as const,
            // コストを支払った召喚であることを召喚時へ運ぶ（state.summoningPaid は then の解決へ漏れるため使わない）
            ...(action.payCost || paidByPay ? { summonActorPid: owner, summonPaid: true as const } : {}),
        },
    }
    let fireSeqNow = false
    if (action.then !== undefined && !state.winner && combineHost === undefined) {
        // 「その後、〜をこのスピリットに置く」（BS34-X01-1）。手札からの効果召喚
        // （summon.ts の opts.then）と同じ形で、召喚した個体を self として解決してから
        // 召喚時の流れへ進む。合体・ネクサスのときは thenBuffSelf と同じく解決しない
        const thenFrame = {
            kind: "action" as const,
            selfInstanceId: inst.instanceId,
            actorPid: owner,
            action: action.then,
            sourceColors: card.colors,
            sourceType: card.type,
            sourceCardId: card.cardId,
            sourceInstanceId: inst.instanceId,
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [thenFrame, seqFrame])
        } else {
            resolveAction(state, owner, inst, action.then, undefined, card.colors, card.type, undefined, undefined, card.cardId, undefined, undefined, inst.instanceId)
            if (!state.winner) {
                if (state.pendingChoice) pushResumeFrames(state, [seqFrame])
                else fireSeqNow = true
            }
        }
    } else if (state.pendingChoice) {
        pushResumeFrames(state, [seqFrame])
    } else if (!state.winner) {
        fireSeqNow = true
    }
    recordMoved(state, [cardId], scope)
    if (combineHost === undefined) recordTargets(state, [inst.instanceId], scope)
    // 「その後、このターンの間、このスピリットをBP+」（BS15-X01）
    if (action.thenBuffSelf !== undefined && !state.winner && combineHost === undefined) {
        recordBp(state, owner, inst, action.thenBuffSelf, "turn")
        log(state, `${card.name}はBP+${action.thenBuffSelf}（ターン終了時まで）。`)
    }
    if (fireSeqNow) {
        if (action.payCost || paidByPay) state.summoningPaid = true
        fireSummonSequence(state, owner, inst)
    }
}

// バースト専用：自分の手札／手元にあるバースト効果（kind:"burst"）を持つカード1枚をセットする。
// setBurst（GameAction）と異なりターン1回制限を受けない
const setBurstFromHandHandler: ActionHandler<"setBurstFromHand"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const player = state.players[owner]
    // 「自分のバーストは破棄されない」間は上書きセットもできない（Q17994。P16-15）
    if (player.burstSet && ownBurstDiscardBlocked(state, owner)) {
        log(state, `${sourceName}：${player.name}のバーストは破棄されないため、新たにセットできなかった。`)
        return
    }
    // 「バーストをセットできない」記録（F11。BS40-CP03）では効果によるセットもできない。
    // セット済みのバーストはそのまま（Q6482）
    if (timedPlayerRules(state, owner).some((r) => r.type === "noBurstSetForPid")) {
        log(state, `${sourceName}：${player.name}はバーストをセットできないため、セットできなかった。`)
        return
    }
    const from = action.from ?? "hand"
    const runThen = (): void => {
        if (action.then === undefined || state.winner) return
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", actorPid: owner, selfInstanceId: self?.instanceId ?? null, action: action.then }])
            return
        }
        ctx.resolve(action.then)
    }
    if (from === "handAndTegamoto") {
        if (chosenOption !== undefined) {
            const zone = chosenOption.startsWith("手札：") ? "hand" : "tegamoto"
            const cardName = chosenOption.slice(3)
            const pool = zone === "hand" ? player.hand : player.tegamoto
            const idx = pool.findIndex((id) => getCard(id).name === cardName && getCard(id).effects.some((e) => e.kind === "burst"))
            if (idx < 0) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            const [cardId] = pool.splice(idx, 1)
            if (cardId !== undefined) {
                placeBurst(state, owner, cardId)
                runThen()
            }
            return
        }
        const handCands = player.hand
            .map((cardId, i) => ({ cardId, i, zone: "hand" as const }))
            .filter(({ cardId }) => getCard(cardId).effects.some((e) => e.kind === "burst"))
        const tegamotoCands = player.tegamoto
            .map((cardId, i) => ({ cardId, i, zone: "tegamoto" as const }))
            .filter(({ cardId }) => getCard(cardId).effects.some((e) => e.kind === "burst"))
        const all = [...handCands, ...tegamotoCands]
        if (all.length === 0) {
            log(state, `${sourceName}：セットできるバースト持ちのカードが手札/手元になかった。`)
            return
        }
        const onlyZone = handCands.length === 0 ? "tegamoto" : tegamotoCands.length === 0 ? "hand" : null
        if (onlyZone !== null) {
            const cands = onlyZone === "hand" ? handCands : tegamotoCands
            const nextAction: Extract<EffectAction, { type: "setBurstFromHand" }> = {
                type: "setBurstFromHand",
                ...(onlyZone === "tegamoto" ? { from: "tegamoto" as const } : {}),
                ...(action.then !== undefined ? { then: action.then } : {}),
            }
            if (action.ask === true) {
                requestCardChoice(
                    state, owner, `${sourceName}：セットするバーストを選んでください（セットしない場合はスキップ）`, onlyZone,
                    cands.map((c) => c.i), true, nextAction, self, true,
                )
                return
            }
            if (tryInteractiveCardChoice(state, owner, self, `${sourceName}：セットするバーストを選んでください`, onlyZone, cands.map((c) => c.i), nextAction, null)) {
                return
            }
        } else if (action.ask === true || state.interactiveTargets) {
            const options = all.map(({ cardId, zone }) => `${zone === "hand" ? "手札" : "手元"}：${getCard(cardId).name}`)
            const prompt = action.ask === true
                ? `${sourceName}：セットするバーストを選んでください（セットしない場合はスキップ）`
                : `${sourceName}：セットするバーストを選んでください`
            const nextAction: Extract<EffectAction, { type: "setBurstFromHand" }> = {
                type: "setBurstFromHand",
                from: "handAndTegamoto",
                ...(action.then !== undefined ? { then: action.then } : {}),
            }
            requestChoice(state, owner, prompt, [], action.ask === true, nextAction, self, "option", options)
            return
        }
        // 非対話：コスト最大の1枚（決定的簡略化）
        let best = all[0]!
        for (const c of all) {
            if (getCard(c.cardId).cost > getCard(best.cardId).cost) best = c
        }
        const pool = best.zone === "hand" ? player.hand : player.tegamoto
        pool.splice(best.i, 1)
        placeBurst(state, owner, best.cardId)
        runThen()
        return
    }
    const zone = from
    const zoneCards = zone === "tegamoto" ? player.tegamoto : zone === "trash" ? player.trashCards : player.hand
    const zoneLabel = zone === "tegamoto" ? "手元" : zone === "trash" ? "トラッシュ" : "手札"
    const nextAction: Extract<EffectAction, { type: "setBurstFromHand" }> = {
        type: "setBurstFromHand",
        ...(zone !== "hand" ? { from: zone } : {}),
        ...(action.pick !== undefined ? { pick: action.pick } : {}),
        ...(action.then !== undefined ? { then: action.then } : {}),
    }
    if (chosenCardIndex !== undefined) {
        const cardId = zoneCards[chosenCardIndex]
        if (cardId === undefined) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        zoneCards.splice(chosenCardIndex, 1)
        placeBurst(state, owner, cardId)
        runThen()
        return
    }
    const candidates = zoneCards
        .map((cardId, i) => ({ cardId, i }))
        .filter(({ cardId }) =>
            getCard(cardId).effects.some((e) => e.kind === "burst") &&
            matchesPick(cardId, action.pick, undefined, self?.cardId, state, owner),
        )
    if (candidates.length === 0) {
        log(state, `${sourceName}：セットできるバースト持ちのカードが${zoneLabel}になかった。`)
        return
    }
    if (action.ask === true) {
        requestCardChoice(
            state, owner, `${sourceName}：セットするバーストを選んでください（セットしない場合はスキップ）`, zone,
            candidates.map((c) => c.i), true, nextAction, self, true,
        )
        return
    }
    if (
        tryInteractiveCardChoice(
            state,
            owner,
            self,
            `${sourceName}：セットするバーストを選んでください`,
            zone,
            candidates.map((c) => c.i),
            nextAction,
            null,
        )
    ) {
        return
    }
    // 非対話：コスト最大の1枚（決定的簡略化）
    let best = candidates[0]!
    for (const c of candidates) {
        if (getCard(c.cardId).cost > getCard(best.cardId).cost) best = c
    }
    zoneCards.splice(best.i, 1)
    placeBurst(state, owner, best.cardId)
    runThen()
}


// BS16-079ムーンボウクロークのメイン効果：【氷壁】を持つ自分のスピリット1体を指定し、このターンの間、
// そのスピリットが持つ【氷壁】と同じ色の相手のスピリットからブロックされないようにする。
// 色は指定した時点のiceWallColorsOfを固定値として保存する（後で【氷壁】が無効化されても保持。Q25026〜Q25028）
const markUnblockableByIceWallColorThisTurnHandler: ActionHandler<"markUnblockableByIceWallColorThisTurn"> = (ctx) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const candidates = targetableSpirits(state, owner, (inst) => spiritHasKeyword(state, owner, inst, "hyoheki"))
    if (candidates.length === 0) {
        log(state, `${sourceName}：【氷壁】を持つ自分のスピリットがいなかった。`)
        return
    }
    if (targetInstanceId === undefined && state.interactiveTargets && candidates.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：指定するスピリットを選んでください`,
            candidates.map((s) => s.instanceId),
            false,
            { type: "markUnblockableByIceWallColorThisTurn" },
            self,
        )
        return
    }
    const chosen = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : candidates[0]
    if (!chosen) {
        log(state, `${sourceName}：指定されたスピリットは条件を満たさなかった。`)
        return
    }
    const colors = iceWallColorsOf(state, owner, chosen)
    if (colors.length === 0) {
        log(state, `${sourceName}：${getCard(chosen.cardId).name}は【氷壁】の色を持たなかった。`)
        return
    }
    // 色は指定した時点の【氷壁】の色で固定する（あとで【氷壁】が無効になっても保つ）
    recordTimed(state, { content: [{ type: "unblockable", from: { colorAny: colors }, opponentOnly: true }], target: { kind: "instance", instanceId: chosen.instanceId }, until: "turn", ownerPid: owner })
    log(
        state,
        `${sourceName}：${getCard(chosen.cardId).name}は、このターンの間${colors.map((c) => COLOR_LABELS[c]).join("/")}のスピリットにブロックされない。`,
    )
}

// BS08-055 竜騎集う円卓Lv2「系統：「龍帝」/「竜騎」を持つ自分のスピリットすべては、
// 相手のスピリットの効果の対象になるたび、自分の手札1枚を破棄することで、その効果を受けない」の**確認専用**。
//
// 耐性の判定（resistanceAgainst）は装甲と同じ**同期の述語**なので、その場では選択を挟めない。
// そこで「対象が確定してから適用するまで」の間に**先に守る側へ聞き**、答えを
// state.payNegateDecision に置いてから元のアクション（resume）を解決し直す。
// 破棄はこの時点で済ませるので、resistanceAgainst 側は答えを読むだけでよい。
//
// **スキップ＝効果を受ける**（resolveOnSkip で cardIndex なしでもここへ戻ってくる）。
const payNegateDecideHandler: ActionHandler<"payNegateDecide"> = (ctx, action) => {
    const { state, chosenCardIndex } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        // 聞いている間に対象が場を離れた。払わせずに元の処理へ戻す（そちらが「対象がいない」を出す）
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const defender = state.players[found.pid]
    if (chosenCardIndex !== undefined && chosenCardIndex < defender.hand.length) {
        const discarded = defender.hand.splice(chosenCardIndex, 1)
        defender.trashCards.push(...discarded)
        const names = discarded.map((id) => getCard(id).name).join("、")
        log(
            state,
            `${action.sourceName}：${defender.name}は手札「${names}」を破棄し、${getCard(found.inst.cardId).name}は効果を受けなかった。`,
        )
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: true, label: "手札を破棄して効果を受けなかった" }
        const onceSrc = action.once && findInstanceAnywhere(state, action.once.sourceInstanceId)
        if (action.once && onceSrc) markOnceUsed(state, found.pid, onceSrc, { id: action.once.effectId }, "triggeredUsedTurn")
    } else {
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
    }
    // **対象を明示的に渡し直す**（ctx.resolve は targetInstanceId を暗黙には引き継がない。
    // 渡さないと元のアクションが「対象指定なし」の経路に落ちて、別のスピリットを巻き込む）
    // 発生源の種別・色も渡し直す（落とすと耐性判定が発生源種別を見られず、払ったのに効果を受ける）
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
    return
}

// kind:"targetNegateByExhaust"（BS39-RV019）の確認応答。
// 「疲労させる」なら自身を疲労させて payNegateDecision に paid:true を置き、「効果を受ける」なら paid:false にして resume を解決し直す
const exhaustNegateDecideHandler: ActionHandler<"exhaustNegateDecide"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const defender = state.players[found.pid]
    const exhaustSrc = findSpiritAny(state, action.exhaustSourceInstanceId)
    if (
        chosenOption === "疲労させる" &&
        exhaustSrc !== null &&
        exhaustSrc.pid === found.pid &&
        exhaustSpirit(state, exhaustSrc.pid, exhaustSrc.inst, {
            kind: "cost",
            actorPid: exhaustSrc.pid,
            sourceType: getCard(exhaustSrc.inst.cardId).type,
            sourceInstanceId: exhaustSrc.inst.instanceId,
        })
    ) {
        log(
            state,
            `${action.sourceName}：${defender.name}は${getCard(exhaustSrc.inst.cardId).name}を疲労させ、${getCard(found.inst.cardId).name}は効果を受けなかった。`,
        )
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: true, label: "疲労して効果を受けなかった" }
    } else {
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
    }
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
}

// burstMagicFreeEffect（BS16-070）の選択肢の解決（keywords/burst.tsのtryBurstMagicFreeOrThenPayが積む）。
// chosenOptionの文言で「無償でメイン／無償でフラッシュ／コストを払ってthenPay」を判定する。
// ラベル文字列はkeywords/burst.tsのBURST_MAGIC_FREE_MAIN_LABEL／_FLASH_LABELと一致させること
// （circular import回避のため定数を共有せず、ここに複製してある）
const BURST_MAGIC_FREE_MAIN_LABEL = "コストを支払わずにメイン効果を発揮する"
const BURST_MAGIC_FREE_FLASH_LABEL = "コストを支払わずにフラッシュ効果を発揮する"
const burstMagicFreeOrThenPayHandler: ActionHandler<"burstMagicFreeOrThenPay"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption === undefined) return
    const card = getCard(action.cardId)
    const magicEntry = (timing: "main" | "flash") =>
        card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === timing)
    const resolveFree = (entry: ReturnType<typeof magicEntry>): void => {
        if (!entry) return
        announceBurstMagicEffect(state, owner, action.cardId, entry.timing as "main" | "flash")
        // 経路は "burst"（バースト発動時の無償発揮。BS29-078 の if が ctx.usedVia で読む）
        resolveAction(state, owner, null, withMagicSlot(entry.action, entry.timing), undefined, action.colorless ? [] : magicEffectiveColors(state, owner, card, true), "magic", undefined, undefined, action.cardId, undefined, undefined, undefined, "burst")
    }
    if (chosenOption === BURST_MAGIC_FREE_MAIN_LABEL) {
        resolveFree(magicEntry("main"))
        return
    }
    if (chosenOption === BURST_MAGIC_FREE_FLASH_LABEL) {
        resolveFree(magicEntry("flash"))
        return
    }
    if (action.payTiming === undefined || action.payCost === undefined) return
    const entry = magicEntry(action.payTiming)
    if (entry) {
        payMagicCostThenResolve(state, owner, action.cardId, action.payCost, withMagicSlot(entry.action, entry.timing), {
            drawnSeed: action.drawn,
            usedVia: "burst",
            ...(action.colorless ? { colorless: true as const } : {}),
            announceBurstMagicEffect: { pid: owner, cardId: action.cardId, timing: action.payTiming },
        })
    }
}

const remainOnFieldSelfHandler: ActionHandler<"remainOnFieldSelf"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (!self || !isTrashWaiting(self)) return
    const rested = action.rested === "keep" ? self.isRested : action.rested
    stayOnFieldRevived(state, owner, self, rested)
    log(state, `${sourceName}は${rested ? "疲労" : "回復"}状態でフィールドに残った。`)
}

const suppressOpponentBurstHandler: ActionHandler<"suppressOpponentBurst"> = (ctx, action) => {
    const suppress = action.cond === undefined || ifCondMet(ctx, action.cond)
    ctx.resolve(action.action, suppress ? { suppressOpponentBurst: true } : undefined)
}

const handlers = {
    chooseActionMode: chooseActionModeHandler,
    sequence: sequenceHandler,
    simultaneous: simultaneousHandler,
    if: ifHandler,
    openAwakenMode: openAwakenModeHandler,
    rensaActivated: (ctx, action) => fireRensaActivated(ctx.state, ctx.owner, ctx.self, action.color, action.drawFrom),
    // キーワードラベルを持つ起動効果の解決完了（doActivateAbility が末尾に積む）。不発では発揮していないので出さない
    keywordActivatedInternal: (ctx, action) => {
        if (ctx.state.effectFizzled) return
        const inst = findInstanceAnywhere(ctx.state, action.source.instanceId) ?? action.source
        // 発揮した個体が場を離れている場合（オンステージでデッキの下へ戻った等）は、
        // 写しを extraSources で渡して「このスピリットが発揮したとき」の節だけ拾わせる（BSC23-013-3）
        const leftField = findInstanceAnywhere(ctx.state, action.source.instanceId) === undefined
        fireFieldEventTriggers(ctx.state, ctx.owner, "ownKeywordActivated", { pid: ctx.owner, inst }, undefined, undefined, undefined, {
            keyword: action.keyword,
            ...(leftField ? { extraSourcesSelfOnly: true as const } : {}),
        }, leftField ? [inst] : undefined, keywordActivatedHandItems(ctx.state, ctx.owner, action.keyword))
    },
    remainOnFieldSelf: remainOnFieldSelfHandler,
    reviveFinishInternal: (ctx, action) => finishReviveAfterSummon(ctx.state, ctx.owner, action),
    reviveDestroyedByHandSummonInternal: (ctx, action) => {
        const inst = findInstanceAnywhere(ctx.state, action.targetInstanceId)
        if (!inst || !isTrashWaiting(inst)) return
        stayOnFieldRevived(ctx.state, ctx.owner, inst, action.rested)
        log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で${action.rested ? "疲労" : "回復"}状態でフィールドに残った。`)
    },
    reviveAllDestroyedByHandSummonInternal: (ctx, action) => {
        const targets = ctx.state.players[ctx.owner].field.spirits.filter((s) => s.waiting?.kind === "destroy")
        if (targets.length === 0) return
        if (action.optional && ctx.state.interactiveTargets && ctx.chosenOption === undefined) {
            suspend(ctx.state, {
                pid: ctx.owner,
                kind: "option",
                prompt: `${action.sourceName}：破壊された自分のスピリットすべてを${action.rested ? "疲労" : "回復"}状態でフィールドに残しますか？`,
                candidates: [],
                options: ["フィールドに残す", "残さない"],
                optional: false,
                action,
                selfInstanceId: null,
            })
            return
        }
        if (action.optional && ctx.chosenOption !== undefined && ctx.chosenOption !== "フィールドに残す") {
            log(ctx.state, `${action.sourceName}：破壊された自分のスピリットをフィールドに残さなかった。`)
            return
        }
        for (const inst of targets) {
            stayOnFieldRevived(ctx.state, ctx.owner, inst, action.rested)
            log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で${action.rested ? "疲労" : "回復"}状態でフィールドに残った。`)
        }
    },
    suppressOpponentBurst: suppressOpponentBurstHandler,
    forceEndMainStep: forceEndMainStepHandler,
    markUnblockableByIceWallColorThisTurn: markUnblockableByIceWallColorThisTurnHandler,
    setBurstFromHand: setBurstFromHandHandler,
    resetSelfBurst: (ctx, action) => {
        const { state, owner, sourceName } = ctx
        const player = state.players[owner]
        const cardId = ctx.sourceCardId ?? player.burst
        if (cardId === null) {
            log(state, `${sourceName}：発動中のバーストが見つからなかった。`)
            return
        }
        const cost = typeof action.pay === "object" && "fixed" in action.pay ? action.pay.fixed : 0
        if (cost > 0 && action.costPaid !== true) {
            const plan = costPayPlan(state, owner, cost)
            if (plan === null) {
                log(state, `${sourceName}：コストを支払えないためセットできなかった。`)
                return
            }
            if (askCostPay(state, owner, cost, 0, `${getCard(cardId).name}：コスト${String(cost)}を支払ってバーストをセットしますか？`, cardId, { ...action, costPaid: true }, { declineLabel: "セットしない" })) {
                state.pendingChoice!.sourceCardId = cardId
                return
            }
            payAutoPlan(state, owner, cost, 0, plan)
            log(state, `${player.name}は${getCard(cardId).name}のコスト${String(cost)}を支払った。`)
        }
        if (player.burst === cardId) {
            player.burst = null
            player.burstSet = false
            delete player.burstRevealedCardId
        }
        placeBurst(state, owner, cardId)
    },
    payNegateDecide: payNegateDecideHandler,
    exhaustNegateDecide: exhaustNegateDecideHandler,
    burstMagicFreeOrThenPay: burstMagicFreeOrThenPayHandler,
} satisfies Partial<ActionRegistry>

export default handlers
