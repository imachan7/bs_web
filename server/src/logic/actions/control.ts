// 効果の**流れ**を決めるだけのアクション（何かを破壊したりコアを動かしたりはしない）。
// いまは「〜する。**または**、〜する」の分岐だけが入っている。
import { flipVanishNote } from "../flip"
import { onlyColors } from "../../../../shared/rules/symbols"
import { matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { burstStopEffectsBlocked } from "../../../../shared/rules/burstStop"
import { nonGrandwalkerCombinedBraves } from "../../../../shared/rules/sagaBrave"
import { destroyGrandwalkerTargets } from "../grandwalker/cores"
import { pickEnemyCandidates, requestActivationConfirm, targetableNexuses, targetableSpirits } from "../targeting"
import { canBeTargeted, isReturnWaiting, isTrashWaiting } from "../../../../shared/rules/waiting"
import { markNexusBounce } from "../returnMoveOrder"
import { bounceDenial } from "../bounceGate"
import { notifyCardsPutToTrashByEffect } from "../zones/putToTrash"
import { payMagicCostThenResolve } from "../magic/payThenResolve"
import { chargeEffectFlashUse } from "../flashUseTax"
import { withMagicSlot } from "../magic/slot"
import { announceBurstMagicEffect } from "../keywords/burstMagicEffect"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { simultaneousMoveSummonHandler } from "./simultaneousMoveSummon"
import { ifCondMet } from "../ifCond"
import type { CardInstance, EffectAction, EffectDef, EventBurstCheck, PlayerId, TargetFilter } from "../../type"
import { isOpponentIsSelf, withOpponentIsSelf } from "../../types/effectAction"
import { placeCoresPoolCandidates, type PlaceCoresAction } from "./placeCores"
import { applyRensaSymbolSnapshot, fireRensaActivated, markRensa } from "../keywords/rensa"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { keywordActivatedHandItems } from "../handFreeSummon"
import { findInstanceAnywhere, getCard, log, opponentOf, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { costPayPlan, countEffectCounter, destroyCombinedBraves, payAutoPlan, recordTimed, findSpiritAny, flushBounces, markBounce, placeBurst, requestChoice, resistanceAgainst, resolveAction, tryInteractiveCardChoice, requestCardChoice } from "../EffectModules"

import { handGainDenial } from "../handGate"


import { destroyBraveHostCandidates, destroyableBravesOfHost, gateBraveTargets } from "../braveTargetGate"
import { matchesPick } from "./revealAction"
import { withBoundCount } from "../eventCards"
import { destroyAllTargetList, destroyTargetList, ownSideDestroyCandidates } from "./destroy"
import { pickDestroySpiritOrNexusForSimultaneous, supportedDestroySpiritOrNexus } from "./simultaneousDestroySpiritOrNexus"
import { simultaneousPickFirstHandler } from "./simultaneousPickFirst"
import { pickFirstMembers } from "./simultaneousPickFirstMembers"
import { attemptOf, exhaustCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { markPays, viableModeIndexes } from "./pay"
import { applyOncePerGameAction, applyOncePerGameMode, modeAllowedOncePerGame, oncePerGameActionAllowed } from "./oncePerGameMode"
import { forwardSpiritTriggerNegate, forwardSpiritTriggerNegateSeq } from "../spiritTriggerNegate"
import { unpayableLine } from "./payReason"
import { redirectedTargetId, settleList } from "../designation"
import { endBattleNow } from "../battleResolve"
import { battleEndBlockedByEffect } from "../../../../shared/rules/attackStepGate"
import { destroyNexus } from "../removal"
import { fireEventBursts, markSummonEffectResolved } from "../keywords/burst"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { exhaustSpirit, refreshSpirit } from "../state/exhaust"
import { payOpponentSpiritExhaust } from "../targetNegate"
import { refreshOneOwnCandidates } from "./exhaustRefresh"
import { endTurn, toAttackPhase } from "../PhaseManager"
import { nextStep } from "../../../../shared/rules/stepOrder"
import { magicEffectiveColors } from "../../../../shared/cost"
import { askCostPay } from "../summonSurcharge"

import { finishReviveAfterSummon, stayOnFieldRevived } from "../revive"
import { attackStepSkippedFor, battlers, effectiveBp, iceWallColorsOf, instEffectsSuppressed, matchesTarget, ownBurstDiscardBlocked, spiritHasKeyword, timedPlayerRules } from "../../../../shared/rules"
import { COLOR_LABELS } from "../../../../data/constants"
import { claimOnce, isOnceNameUsed, isOnceUsed, markOnceNameUsed, markOnceUsed } from "../oncePerTurn"
import { burstSummonedEffectsStopped } from "../burstSummonedStop"
import { currentRecordScope, lastMovedOf, newRecordScope, recordMoved } from "../record"
import { effectStoppedFor } from "../../../../shared/rules/effectStop"
import { modeHasDestroyTarget, modeNeedsEventTarget } from "./chooseActionMode"
import { vacateBurst } from "../burstSlot"
import { takeFromHand, addToHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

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
const chooseActionModeHandler: ActionHandler<"chooseActionMode"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcColors, srcType, chosenOption } = ctx
    // 枝ごとの条件（F8。BSC28-CP02-2）：満たさない枝は選択肢に出さない。
    // 選ばれた枝の再入では、提示時点に満たしていた条件を解決時点で数え直さない
    if (chosenOption === undefined) {
        const eligible = action.modes.filter(
            (m) =>
                (m.cond === undefined || ifCondMet(ctx, m.cond)) &&
                (m.oncePerTurnInstance === undefined || self?.usedOncePerTurnModes?.[m.oncePerTurnInstance] !== state.turn) &&
                (m.oncePerGameInstance === undefined || !self?.usedOncePerGameModes?.includes(m.oncePerGameInstance)) &&
                modeAllowedOncePerGame(state, owner, self, ctx.sourceCardId, m),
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
            if (mode.oncePerTurnInstance !== undefined && self) {
                if (!self.usedOncePerTurnModes) self.usedOncePerTurnModes = {}
                self.usedOncePerTurnModes[mode.oncePerTurnInstance] = state.turn
            }
            if (mode.oncePerGameInstance !== undefined && self) {
                if (!self.usedOncePerGameModes) self.usedOncePerGameModes = []
                if (!self.usedOncePerGameModes.includes(mode.oncePerGameInstance)) {
                    self.usedOncePerGameModes.push(mode.oncePerGameInstance)
                }
            }
            const modeActions = applyOncePerGameMode(state, owner, self, ctx.sourceCardId, mode)
            log(state, `${sourceName}：「${mode.label}」を選んだ。`)
            const modeColors = mode.colorless === true ? [] : srcColors
            // 単一モードで中がイベント対象を名指しするときだけ、誘発の対象を引き継ぐ（BS52-X02）
            const passTarget = action.modes.length === 1 && ctx.targetInstanceId !== undefined && modeNeedsEventTarget(mode.actions)
                ? ctx.targetInstanceId
                : undefined
            // 選択待ちに入ったら**残りを再開スタックへ積む**（resolveInOrder が面倒を見る）。
            // 積まずに break していたため、モードの後半が永久に失われていた
            // （ヴィクトリーファイアで「スピリット1体とネクサス1つ」を選ぶと、
            // スピリットの対象選択で中断してネクサスが壊れなかった。2026-08-17）
            resolveInOrder(state, forwardSpiritTriggerNegateSeq(action, modeActions), {
                resolve: (a) => ctx.resolve(a, {
                    ...(mode.colorless === true ? { sourceColors: [] } : {}),
                    ...(passTarget !== undefined ? { targetInstanceId: passTarget } : {}),
                }),
                frame: (a) => ({
                    kind: "action" as const,
                    selfInstanceId: self ? self.instanceId : null,
                    action: a,
                    actorPid: owner,
                    ...(modeColors !== undefined ? { sourceColors: modeColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                    ...(passTarget !== undefined ? { targetInstanceId: passTarget } : {}),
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
                    : `${sourceName}：どちらの効果にしますか${payable.flatMap((i) => action.modes[i]!.actions).map((a) => (a.type === "flip" ? flipVanishNote(state, owner, a) : "")).join("")}`,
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
            // 先頭が払えない「〜することで」なら、払えるモードか、無ければ「ことで」でないモードを選ぶ（CB04-048。払えない方を選ぶと【チェンジ】の入れ替えもできない）
            if (action.modes[0]!.actions[0]?.type === "pay") {
                const payable = viableModeIndexes(state, owner, self, { ...action, viableOnly: true }, srcColors, srcType) ?? [0]
                if (!payable.includes(0)) {
                    runMode(payable[0] ?? Math.max(action.modes.findIndex((m) => m.actions.every((x) => x.type !== "pay")), 0))
                    return
                }
            }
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
                const n = countEffectCounter(state, owner, ctx.opp, self ?? null, action.bindCount, srcType)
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
        const sourceSelf = self !== null && (ctx.sourceCardId === undefined || ctx.sourceCardId === self.cardId) && !instEffectsSuppressed(self) ? self : null
        const burstSource = state.currentEffectSource?.burst === true
        let stepIndex = 0
        resolveInOrder(state, forwardSpiritTriggerNegateSeq(action, actions), {
            resolve: (a) => {
                const idx = stepIndex++
                if (idx > 0 && sourceSelf !== null) {
                    const live = findInstanceAnywhere(state, sourceSelf.instanceId)
                    if (live && (instEffectsSuppressed(live) || effectStoppedFor(state, owner, getCard(live.cardId), live))) return
                }
                // Q23200（BS54-TX02＋BS43-071等）：バースト効果で召喚したスピリットが着地直後に効果停止されたら、「その後」の処理は発揮しない
                if (idx > 0 && burstSource && burstSummonedEffectsStopped(state, owner)) return
                state.recordScope = scope
                ctx.resolve(a, { ...(action.passEventTarget && ctx.targetInstanceId !== undefined ? { targetInstanceId: ctx.targetInstanceId } : {}) })
            },
            frame: (a) => ({
                kind: "action" as const,
                selfInstanceId: self ? self.instanceId : null,
                action: a,
                actorPid: owner,
                recordScope: scope,
                ...(sourceSelf !== null ? { requiresUnsuppressedSelf: sourceSelf.instanceId } : {}),
                ...(burstSource ? { requiresUnsuppressedBurstSummoned: true as const } : {}),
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
            m.countCounter === undefined &&
            (m.to === "deckTop" || (m.leaveCount !== true && m.budget === undefined))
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
        return pickEnemyCandidates(state, opp, owner, Infinity, ok, srcColors, srcType, "bounce", resolvedFilter)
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
    // メンバーを順に選ぶ。moved＝前のメンバーで移動が決まった対象（通常は後のメンバーの候補から除く。
    // allowOverlapFirstWins のときは各段とも初期候補から重複選択を許し、解決時に前段の移動先を優先する：F52A-7・Q27527）
    const allowOverlap = action.allowOverlapFirstWins === true
    const moved = new Set<string>()
    // 選び済みの対象は後のメンバーの候補から除く（上／下の割り当てで後ろのメンバーだけ選ばれている形でも、
    // 前のメンバーが同じ体を選び直さない。leave の chosen は「残す体」なので除かない）
    if (!allowOverlap) {
        members.forEach((m, i) => {
            if (m === null || m === "unsupported" || m.kind === "leave" || m.kind === "endBattle" || m.kind === "placeCores") return
            for (const id of memberChosen[i] ?? []) moved.add(id)
        })
    }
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
        const candidates = allowOverlap ? rawPool : rawPool.filter((s) => !moved.has(s.instanceId))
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
                    if (allowOverlap && moved.has(id)) continue
                    moved.add(id)
                    dest.push(id)
                }
            } else if (member.kind === "nexusDeckBottom") {
                for (const id of chosen) {
                    if (allowOverlap && moved.has(id)) continue
                    moved.add(id)
                    nexusDeckBottomIds.push(id)
                }
            } else if (member.kind === "placeCores") {
                for (const id of chosen) placeCoresPicks.push({ action: member.action, id })
            } else {
                const dest = member.side === "own" ? ownHandIds : oppHandIds
                for (const id of chosen) {
                    if (allowOverlap && moved.has(id)) continue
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
        for (const p of placeCoresPicks) ctx.resolve(isOpponentIsSelf(action) ? withOpponentIsSelf(p.action) : p.action, { targetInstanceId: p.id })
    }
    const finishEndBattle = (): void => {
        if (!hasEndBattle) return
        if (!state.battle) {
            log(state, `${sourceName}：バトルが発生していないため終了できなかった。`)
            return
        }
        if (battleEndBlockedByEffect(state, owner)) {
            log(state, `${sourceName}：バトルを終了できない効果により、バトルは終了しない。`)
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
            const candidates = pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "exhaust", filter).filter( // 疲労状態も選べる（確定規則298行目）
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
    for (const t of timedPicks) ctx.resolve(isOpponentIsSelf(action) ? withOpponentIsSelf(t.action) : t.action, { targetInstanceId: t.id })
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

// 同時に破壊するメンバー全部に「破壊した〜の効果を発揮させない」が付いているときは、全体の破壊の文脈に立てる（BS55-009）。
// 一部のメンバーだけに付く形は validate-cards が止める
function withSimultaneousSuppress(ctx: ActionCtx, action: Extract<EffectAction, { type: "simultaneous" }>): ActionCtx {
    const all = action.actions.every((a) => (a.type === "destroy" || (a.type === "destroyGrandwalker" && a.all === true)) && a.suppressOwnEffects === true)
    return all ? { ...ctx, destroyContext: { ...ctx.destroyContext, suppressOnDestroy: true, suppressOwnEffects: true } } : ctx
}

// 「Aして、B」＝同時に解決する（CONJUNCTION.md。BS04-108。2026-09-27 ユーザー確認）。
// 対象はすべて解決の開始時に決め、1回の破壊にまとめる（片方の破壊時の誘発がもう片方の対象を変えないように）。
// 「このスピリットと自分の〜1体を破壊することで」（BS13-004）の2体も同時（2026-10-02 ユーザー確認）。
// 選ぶ分（destroy{side:"own"}・相手側を選ぶ destroy{count:数}・相手のネクサスを選ぶ destroy{nexus:"only", count:数}）は持ち主が先に全部決め、
// 途中経過は choosing／chosenIds で持ち回る。破壊待機には全部選び終えてからまとめて入れる（BS30-X07-4・BS30-006-1）
const simultaneousHandler: ActionHandler<"simultaneous"> = (ctx0, action) => {
    const ctx = withSimultaneousSuppress(ctx0, action)
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    // 「先に対象を全部決めて、まとめて解決する」組（draw＋創界神破壊／デッキ下戻し＋創界神破壊）
    if (pickFirstMembers(action) !== null) {
        simultaneousPickFirstHandler(ctx, action)
        return
    }
    if (action.actions.some((a) => a.type === "moveCards")) {
        simultaneousMoveSummonHandler(ctx, action)
        return
    }
    if (action.actions.some((a) => a.type === "return" || (a.type === "if" && a.then.type === "return"))) {
        // exhaust { count: N } + if (cond) -> return { to: "deckBottom", all: true, filter: { rested: true } }（CB17-039-e2・Q14754）
        const exhaustAct = action.actions.find(
            (a): a is Extract<EffectAction, { type: "exhaust" }> =>
                a.type === "exhaust" && typeof a.count === "number" && a.all !== true && a.anySide !== true && a.upTo !== true && a.nexus === undefined && a.nexusOnly !== true && a.target === undefined && a.side === undefined,
        )
        const ifReturnAct = action.actions.find(
            (a): a is Extract<EffectAction, { type: "if" }> =>
                a.type === "if" && a.else === undefined && a.then.type === "return" && a.then.to === "deckBottom" && a.then.all === true && a.then.side === undefined && a.then.filter?.rested === true,
        )
        if (action.actions.length === 2 && exhaustAct !== undefined && ifReturnAct !== undefined) {
            if (ifCondMet(ctx, ifReturnAct.cond)) ctx.resolve(ifReturnAct.then)
            ctx.resolve(exhaustAct)
            return
        }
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
        a.lowestCores !== true &&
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
        a.lowestCores !== true &&
        a.kindSwitch === undefined
    const supportedNexusDestroyAll = (a: EffectAction): boolean =>
        a.type === "destroy" &&
        a.nexus === "only" &&
        a.all === true &&
        a.side === undefined &&
        a.anySide !== true &&
        a.filter === undefined
    const supportedGrandwalkerDestroyAll = (a: EffectAction): boolean =>
        a.type === "destroyGrandwalker" && a.all === true
    const supported = (a: EffectAction): boolean => {
        if (a.type === "if") return a.else === undefined && (supportedDestroyBrave(a.then) || supportedDestroyAnyBrave(a.then) || supportedDestroySpiritOrNexus(a.then) || supportedNexusDestroy(a.then) || supportedDestroyAll(a.then) || supportedEnemyDestroy(a.then))
        if (supportedDestroyBrave(a) || supportedDestroyAnyBrave(a) || supportedDestroySpiritOrNexus(a) || supportedGrandwalkerDestroyAll(a)) return true
        if (a.type !== "destroy") return false
        if (a.target === "self" || (a.all === true && a.nexus === undefined) || (a.side === "own" && typeof a.count === "number")) return a.nexus === undefined
        if (a.nexus === "only") return supportedNexusDestroy(a) || supportedNexusDestroyAll(a)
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
    const gwTargets: { pid: PlayerId; m: CardInstance; suppressOwnEffects: boolean }[] = []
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
                : pickEnemyCandidates(state, opp, owner, Infinity, (s) => !isTrashWaiting(s) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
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
        const combinedBraves = nonGrandwalkerCombinedBraves(oppPlayer).filter((b) => {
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
    // 相手のスピリット/ネクサスどちらか1つを選ぶ（F0911-6・CB09-020-2）
    const pickDestroySpiritOrNexus = (): boolean =>
        pickDestroySpiritOrNexusForSimultaneous(ctx, action, picked, () => picked[pickIdx++], targets, nexusTargets, add, choiceExtra)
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
            if (supportedDestroySpiritOrNexus(a.then) && pickDestroySpiritOrNexus()) return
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
        if (supportedDestroySpiritOrNexus(a)) {
            if (pickDestroySpiritOrNexus()) return
            continue
        }
        if (a.type === "destroyGrandwalker" && a.all === true) {
            for (const { pid, inst } of matchingGrandwalkers(state, owner, a.pick, self)) {
                if (!gwTargets.some((g) => g.m.instanceId === inst.instanceId)) {
                    gwTargets.push({ pid, m: inst, suppressOwnEffects: a.suppressOwnEffects })
                }
            }
            continue
        }
        if (a.type !== "destroy" || a.target === "self") continue
        if (a.nexus === "only") {
            if (a.all === true) {
                for (const n of targetableNexuses(state, opp)) {
                    if (isTrashWaiting(n)) continue
                    if (resistanceAgainst(state, opp, n, attemptOf(ctx, "destroy", "area")) !== null) continue
                    if (!nexusTargets.some((x) => x.instanceId === n.instanceId)) nexusTargets.push({ pid: opp, instanceId: n.instanceId })
                }
                continue
            }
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
        if (gwTargets.length > 0) {
            const gwSourceType = srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined)
            const gwSourceColors = srcColors ?? state.currentEffectSource?.colors ?? (ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined)
            const gwSourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
            const gwSourceInstanceId = self?.instanceId ?? state.currentEffectSource?.instanceId
            const gwSourceIsGw =
                ctx.usedVia === "grandwalkerSkill" ||
                ctx.fromGrandwalkerSkill !== undefined ||
                (ctx.sourceCardId !== undefined && getCard(ctx.sourceCardId).nexusKind === "grandwalker") ||
                (self !== null && getCard(self.cardId).nexusKind === "grandwalker")
            const suppressGw = gwTargets.some((g) => g.suppressOwnEffects)
            destroyGrandwalkerTargets(
                state,
                owner,
                gwTargets.map(({ pid, m }) => ({ pid, m })),
                sourceName,
                gwSourceIsGw,
                gwSourceType,
                gwSourceColors,
                gwSourceCardId,
                gwSourceInstanceId,
                false,
                undefined,
                false,
                suppressGw,
            )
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

// 直前に動かしたカードだけを対象にする（lastMovedOnly: true）を、後続のアクション（自身のバウンス等）が
// lastMoved を上書きする前に onlyCardIds へ束縛する（F5054-1【アイカツオンステージ】等）
function bindLastMovedOnly(action: EffectAction, moved: string[]): EffectAction {
    if (action.type === "moveCards" && action.lastMovedOnly === true && action.onlyCardIds === undefined) {
        const { lastMovedOnly: _lm, ...rest } = action
        return { ...rest, onlyCardIds: moved } as EffectAction
    }
    if (action.type === "sequence") {
        let changed = false
        const actions = action.actions.map((a) => {
            const next = bindLastMovedOnly(a, moved)
            if (next !== a) changed = true
            return next
        })
        return changed ? { ...action, actions } : action
    }
    return action
}

// 「〜とき／〜なら B（他のときは C）」。条件は解決する時点の盤面・記録で判定する
// （中断して再開スタックから来た場合も、前のアクションを解決した後に判定される＝IF_UNIFY.md Q3）
const ifHandler: ActionHandler<"if"> = (ctx, action) => {
    const { state, owner, self, srcColors, srcType, sourceName } = ctx
    const cond = action.cond
    // cond を省いた if は then を必ず解決する（oncePerTurn の枠だけを付けたいとき。BS22-X04）
    const met = ifCondMet(ctx, cond, action.rensaSymbolSnapshot)
    const onceSpec = action.oncePerTurn !== undefined ? { id: action.oncePerTurn, ...(action.onceScope ? { onceScope: action.onceScope } : {}) } : undefined
    // 発生源の個体が無いとき（【チェンジ】の then など）は、カード名の枠だけを数える
    const onceNameCard = self === null && onceSpec?.onceScope === "name" ? ctx.sourceCardId : undefined
    const onceUsed =
        onceSpec !== undefined &&
        (self !== null ? isOnceUsed(state, owner, self, onceSpec, "triggeredUsedTurn") : onceNameCard !== undefined && isOnceNameUsed(state, owner, onceNameCard, onceSpec.id))
    if (met && onceUsed) {
        log(state, `${sourceName}：このターンはすでに使っている。`)
        return
    }
    if (met && !oncePerGameActionAllowed(state, owner, self, ctx.sourceCardId, action.oncePerGameByName)) {
        log(state, `${sourceName}：このゲーム中はすでに使っている。`)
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
    if (met && onceSpec !== undefined && onceNameCard !== undefined) markOnceNameUsed(state, owner, onceNameCard, onceSpec.id)
    // 共有キーの枠を取ったあと pay が不発になったら枠を戻す（LM18-05・FP18-3）
    const rawBranch = met ? action.then : action.else
    const boundBranch = met && rawBranch !== undefined ? bindLastMovedOnly(rawBranch, lastMovedOf(state)) : rawBranch
    const stampedBranch = boundBranch !== undefined ? forwardSpiritTriggerNegate(action, boundBranch) : undefined
    const branch = met && onceSpec !== undefined && self !== null && stampedBranch !== undefined
        ? markPays(stampedBranch, { onceRevert: { instanceId: self.instanceId, effectId: onceSpec.id } })
        : met ? applyOncePerGameAction(state, owner, self, ctx.sourceCardId, action.oncePerGameByName, stampedBranch) : stampedBranch
    if (branch === undefined) {
        log(state, `${sourceName}：条件を満たさなかった。`)
        return
    }
    // 【連鎖】の[色]の節が発揮したら、解決後に「【連鎖】が発揮したとき」を起こす（027・033）
    if (action.rensa !== true) {
        // きっかけの対象を引き継ぐのは「その〜を」（eventTargetOnly）だけ。ほかの効果へ渡すと、対象を選ぶ前に選択済みとして扱われる
        const eventTargetOnly = "eventTargetOnly" in branch && branch.eventTargetOnly === true
        ctx.resolve(branch, eventTargetOnly ? { targetInstanceId: ctx.targetInstanceId } : undefined)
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
    const { state, opp, sourceName } = ctx
    if (state.phase !== "main") return
    // 第2メインステップはアタックステップの後なので、終了させてもアタックステップへは進めない。何もしない
    if (state.secondMainStep === true) return
    if ((action.who ?? "opponent") === "opponent") {
        if (state.turnPlayer !== opp) return
        log(state, `${sourceName}：${state.players[opp].name}のメインステップを終了させた。`)
    } else {
        log(state, `${sourceName}：${state.players[state.turnPlayer].name}のメインステップを終了させた。`)
    }
    if (nextStep(state) === "attack" && !attackStepSkippedFor(state, state.turnPlayer)) toAttackPhase(state)
    else endTurn(state)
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
            const cardId = zone === "hand" ? (takeFromHand(state, owner, idx) ?? undefined) : pool.splice(idx, 1)[0]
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
        if (best.zone === "hand") takeFromHand(state, owner, best.i)
        else player.tegamoto.splice(best.i, 1)
        placeBurst(state, owner, best.cardId)
        runThen()
        return
    }
    const zone = from
    const zoneCards = zone === "revealed" ? (state.revealedCards?.cardIds ?? []) : zone === "tegamoto" ? player.tegamoto : zone === "trash" ? player.trashCards : player.hand
    const cardZone = zone === "revealed" ? "reveal" : zone
    const zoneLabel = zone === "revealed" ? "オープンしたカード" : zone === "tegamoto" ? "手元" : zone === "trash" ? "トラッシュ" : "手札"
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
        if (zone === "hand") takeFromHand(state, owner, chosenCardIndex)
        else zoneCards.splice(chosenCardIndex, 1)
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
            state, owner, `${sourceName}：セットするバーストを選んでください（セットしない場合はスキップ）`, cardZone,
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
            cardZone,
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
    if (zone === "hand") takeFromHand(state, owner, best.i)
    else zoneCards.splice(best.i, 1)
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
    const prevChosen = action.chosenIndices ?? []
    if (chosenCardIndex !== undefined && chosenCardIndex < defender.hand.length && !prevChosen.includes(chosenCardIndex)) {
        const nextChosen = [...prevChosen, chosenCardIndex]
        if (nextChosen.length < action.discardCount) {
            const remainingIndices = defender.hand.map((_, i) => i).filter((i) => !nextChosen.includes(i))
            if (remainingIndices.length > 0) {
                requestCardChoice(
                    state,
                    ctx.owner,
                    `${action.sourceName}：破棄する手札を選んでください（${nextChosen.length + 1}/${action.discardCount}枚目・選ばなければ効果を受けます）`,
                    "hand",
                    remainingIndices,
                    true,
                    { ...action, chosenIndices: nextChosen },
                    ctx.self,
                    false,
                    true,
                    found.pid,
                )
                return
            }
        }
        if (nextChosen.length >= action.discardCount) {
            const sortedDesc = [...nextChosen].sort((a, b) => b - a)
            const discarded: string[] = []
            for (const idx of sortedDesc) {
                const id = takeFromHand(state, found.pid, idx) ?? undefined
                if (id !== undefined) discarded.push(id)
            }
            discarded.reverse()
            putToTrash(state, found.pid, discarded)
            notifyCardsPutToTrashByEffect(state, found.pid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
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
    } else {
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
    }
    // **対象を明示的に渡し直す**（ctx.resolve は targetInstanceId を暗黙には引き継がない。
    // 渡さないと元のアクションが「対象指定なし」の経路に落ちて、別のスピリットを巻き込む）
    // 発生源の種別・色も渡し直す（落とすと耐性判定が発生源種別を見られず、払ったのに効果を受ける）
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
    return
}

// kind:"targetNegateByExhaust" の確認応答。払い方は payKind で分かれる（self＝BS39-RV019、
// opponentSpirit＝BSC32-003）。払えたら payNegateDecision に paid:true を置き、
// 「効果を受ける」なら paid:false にして resume を解決し直す
const exhaustNegateDecideHandler: ActionHandler<"exhaustNegateDecide"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const defender = state.players[found.pid]
    let paidName: string | null = null
    if (action.payKind === "self") {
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
            paidName = getCard(exhaustSrc.inst.cardId).name
        }
    } else {
        const index = chosenOption === undefined ? -1 : action.optionLabels.indexOf(chosenOption)
        const candidateId = index >= 0 ? action.candidateInstanceIds[index] : undefined
        const source = findSpiritAny(state, action.sourceInstanceId)
        const candidate = candidateId !== undefined ? findSpiritAny(state, candidateId) : null
        if (
            source !== null &&
            source.pid === found.pid &&
            candidate !== null &&
            candidate.pid !== found.pid &&
            payOpponentSpiritExhaust(state, found.pid, source.inst, candidate.inst)
        ) {
            paidName = `相手の${getCard(candidate.inst.cardId).name}`
        }
    }
    if (paidName !== null) {
        log(
            state,
            `${action.sourceName}：${defender.name}は${paidName}を疲労させ、${getCard(found.inst.cardId).name}は効果を受けなかった。`,
        )
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: true, label: "疲労して効果を受けなかった" }
    } else {
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
    }
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
}

// kind:"targetNegateByTegamotoToHand"（F47-10。BS47-045）の確認応答。
// 選んだ手元カードを手札に戻して payNegateDecision に paid:true を置き、スキップなら paid:false にして resume を解決し直す
const tegamotoNegateDecideHandler: ActionHandler<"tegamotoNegateDecide"> = (ctx, action) => {
    const { state, chosenCardIndex } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const defender = state.players[found.pid]
    if (chosenCardIndex !== undefined && chosenCardIndex < defender.tegamoto.length && !handGainDenial(state, { pid: found.pid, from: "tegamoto", cause: "effect", actorPid: found.pid })) {
        const [cardId] = defender.tegamoto.splice(chosenCardIndex, 1)
        if (cardId !== undefined) {
            addToHand(state, found.pid, [cardId], { gate: "checked" })
            log(
                state,
                `${action.sourceName}：${defender.name}は手元「${getCard(cardId).name}」を手札に戻し、${getCard(found.inst.cardId).name}は効果を受けなかった。`,
            )
            state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: true, label: "手元を手札に戻して効果を受けなかった" }
        } else {
            state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
        }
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
    if (chosenOption === undefined && action.flashTaxMode === undefined) return
    const card = getCard(action.cardId)
    const magicEntry = (timing: "main" | "flash") =>
        card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === timing)
    const resolveFree = (entry: ReturnType<typeof magicEntry>): void => {
        if (!entry) return
        announceBurstMagicEffect(state, owner, action.cardId, entry.timing as "main" | "flash")
        // 経路は "burst"（バースト発動時の無償発揮。BS29-078 の if が ctx.usedVia で読む）
        resolveAction(state, owner, null, withMagicSlot(entry.action, entry.timing), undefined, action.colorless ? [] : magicEffectiveColors(state, owner, card, true), "magic", undefined, undefined, action.cardId, undefined, undefined, undefined, "burst")
    }
    const chargeFlash = (mode: "freeFlash" | "payFlash", needAfterCores?: number): boolean =>
        chargeEffectFlashUse(state, owner, { paid: action.flashTaxPaid === true, again: { ...action, flashTaxPaid: true, flashTaxMode: mode }, selfInstanceId: null, sourceCardId: action.cardId, ...(needAfterCores !== undefined ? { needAfterCores } : {}) }) === "go"
    if (chosenOption === BURST_MAGIC_FREE_MAIN_LABEL) return resolveFree(magicEntry("main"))
    if (action.flashTaxMode === "freeFlash" || chosenOption === BURST_MAGIC_FREE_FLASH_LABEL) {
        if (chargeFlash("freeFlash")) resolveFree(magicEntry("flash"))
        return
    }
    if (action.payTiming === undefined || action.payCost === undefined) return
    const entry = magicEntry(action.payTiming)
    if (!entry || (action.payTiming === "flash" && !chargeFlash("payFlash", action.payCost))) return
    payMagicCostThenResolve(state, owner, action.cardId, action.payCost, withMagicSlot(entry.action, entry.timing), {
        drawnSeed: action.drawn,
        usedVia: "burst",
        ...(action.colorless ? { colorless: true as const } : {}),
        announceBurstMagicEffect: { pid: owner, cardId: action.cardId, timing: action.payTiming },
    })
}

const remainOnFieldSelfHandler: ActionHandler<"remainOnFieldSelf"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (!self || !isTrashWaiting(self)) return
    const rested = action.rested === "keep" ? self.isRested : action.rested
    stayOnFieldRevived(state, owner, self, rested)
    log(state, `${sourceName}は${rested ? "疲労" : "回復"}状態でフィールドに残った。`)
}

const suppressOpponentBurstHandler: ActionHandler<"suppressOpponentBurst"> = (ctx, action) => {
    const innerAction = forwardSpiritTriggerNegate(action, action.action)
    // F55C-16（BS55-XX03・Q8762）：バーストを止める効果は使えないが、複合している本体の効果はそのまま解決する
    if (burstStopEffectsBlocked(ctx.state)) {
        ctx.resolve(innerAction)
        return
    }
    if ("afterPay" in action && action.afterPay !== undefined) {
        const { state, owner, opp } = ctx
        const effectId = state.currentEffectSource?.effectId
        const handReducedCountBefore = (state.pendingHandReducedQueue ?? []).filter((e) => e.pid === owner).length
        ctx.resolve(innerAction, { deferOpponentBursts: true })
        if (effectId === undefined) return
        const afterStep: EffectAction = {
            type: "sequence",
            actions: [
                {
                    type: "pay",
                    confirmAtResolve: true,
                    cost: action.afterPay,
                    then: {
                        type: "suppressOpponentEffectsAndBurstsInternal",
                        effectId,
                        opp,
                        handReducedCountBefore,
                    },
                },
                {
                    type: "flushDeferredEventBurstsInternal",
                    effectId,
                },
            ],
        }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: ctx.self?.instanceId ?? null, actorPid: owner, action: afterStep }])
            return
        }
        ctx.resolve(afterStep)
        return
    }
    const timing = action.condTiming ?? "before"
    if (timing === "after") {
        if (action.cond === undefined) return
        ctx.resolve(innerAction, { suppressOpponentBurstAfterCond: action.cond })
        if (!ctx.state.pendingChoice && ctx.self !== null && ifCondMet(ctx, action.cond)) {
            markSummonEffectResolved(ctx.state, ctx.self, true)
        }
        return
    }
    if (timing === "before") {
        const suppress = action.cond === undefined || ifCondMet(ctx, action.cond)
        ctx.resolve(innerAction, suppress ? { suppressOpponentBurst: true } : undefined)
        return
    }
    unknownCondition("suppressOpponentBurst.condTiming", timing)
}

const denyBurstEffectHandler: ActionHandler<"denyBurstEffect"> = (ctx, action) => {
    // F55C-16（BS55-XX03・Q8762）：バーストを止める効果は使えないが、複合している本体の効果はそのまま解決する
    if (burstStopEffectsBlocked(ctx.state)) {
        ctx.resolve(action.action)
        return
    }
    const prev = ctx.denyBurstEffect
    let next: PlayerId | "both"
    if (action.side === "both") next = "both"
    else if (action.side === "own") next = ctx.owner
    else if (action.side === "opponent") next = ctx.opp
    else {
        unknownCondition("denyBurstEffect.side", action.side)
        return
    }
    const merged: PlayerId | "both" = prev === undefined || prev === next ? next : "both"
    ctx.resolve(action.action, { denyBurstEffect: merged })
}

const suppressOpponentEffectsAndBurstsInternalHandler: ActionHandler<"suppressOpponentEffectsAndBurstsInternal"> = (ctx, action) => {
    const slot = ctx.state.derivedItems?.find((d) => d.effectId === action.effectId)
    if (slot !== undefined) {
        slot.items = slot.items.filter((i) => i.frame.actorPid !== action.opp)
    }
    const queue = ctx.state.pendingHandReducedQueue
    if (queue !== undefined) {
        const ownerPid = opponentOf(action.opp)
        let kept = 0
        ctx.state.pendingHandReducedQueue = queue.filter((e) => {
            if (e.pid !== ownerPid) return true
            if (kept < action.handReducedCountBefore) {
                kept++
                return true
            }
            return false
        })
        if (ctx.state.pendingHandReducedQueue.length === 0) delete ctx.state.pendingHandReducedQueue
    }
}

const flushDeferredEventBurstsInternalHandler: ActionHandler<"flushDeferredEventBurstsInternal"> = (ctx, action) => {
    const slot = ctx.state.derivedItems?.find((d) => d.effectId === action.effectId)
    if (slot === undefined) return
    const checks: EventBurstCheck[] = []
    slot.items = slot.items.filter((i) => {
        if (i.frame.action.type === "deferredEventBurstInternal") {
            checks.push(i.frame.action.check)
            return false
        }
        return true
    })
    if (checks.length > 0) fireEventBursts(ctx.state, checks)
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
    reviveFinishInternal: (ctx, action) => finishReviveAfterSummon(ctx.state, ctx.owner, action, (cond) => ifCondMet(ctx, cond)),
    reviveDestroyedByHandSummonInternal: (ctx, action) => {
        const inst = findInstanceAnywhere(ctx.state, action.targetInstanceId)
        if (!inst || !isTrashWaiting(inst)) return
        stayOnFieldRevived(ctx.state, ctx.owner, inst, action.rested)
        log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で${action.rested ? "疲労" : "回復"}状態でフィールドに残った。`)
    },
    reviveOneDestroyedByHandSummonInternal: (ctx, action) => {
        // 破壊待機中の自分のスピリットで filter に合う1体を持ち主が選んで同じ状態で残す（BS49-038-1）。
        // 同時破壊で複数いれば持ち主が選ぶ。1体だけなら聞かない
        const targets = ctx.state.players[ctx.owner].field.spirits.filter(
            (s) => s.waiting?.kind === "destroy" && matchesTarget(ctx.state, ctx.owner, s, action.filter),
        )
        if (targets.length === 0) return
        const chosen = ctx.targetInstanceId !== undefined ? targets.find((s) => s.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && targets.length > 1 && ctx.state.interactiveTargets) {
            suspend(ctx.state, {
                pid: ctx.owner,
                kind: "target",
                prompt: `${action.sourceName}：フィールドに残すスピリットを選んでください`,
                candidates: targets.map((s) => s.instanceId),
                optional: false,
                action,
                selfInstanceId: null,
            })
            return
        }
        const inst = chosen ?? targets[0]!
        stayOnFieldRevived(ctx.state, ctx.owner, inst, action.rested ? true : inst.isRested)
        log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で${action.rested ? "疲労状態" : "同じ状態"}でフィールドに残った。`)
    },
    returnOneLeavingByHandSummonInternal: (ctx, action) => {
        // 離脱待機中（破壊・消滅・戻し）の自分のスピリットで filter に合う1体を持ち主が選んで手札に戻す（F3435-24・BSC35-XXA01・Q12447）。
        // 同時に複数体離れるときは持ち主が1体選ぶ。1体だけなら聞かない
        const targets = ctx.state.players[ctx.owner].field.spirits.filter(
            (s) =>
                s.waiting !== undefined &&
                (s.waiting.kind === "destroy" || s.waiting.kind === "vanish" || (s.waiting.kind === "return" && s.waiting.to !== "burst")) &&
                matchesTarget(ctx.state, ctx.owner, s, action.filter),
        )
        if (targets.length === 0) return
        const chosen = ctx.targetInstanceId !== undefined ? targets.find((s) => s.instanceId === ctx.targetInstanceId) : undefined
        if (chosen === undefined && targets.length > 1 && ctx.state.interactiveTargets) {
            suspend(ctx.state, {
                pid: ctx.owner,
                kind: "target",
                prompt: `${action.sourceName}：手札に戻すスピリットを選んでください`,
                candidates: targets.map((s) => s.instanceId),
                optional: false,
                action,
                selfInstanceId: null,
            })
            return
        }
        const inst = chosen ?? targets[0]!
        const w = inst.waiting
        if (!w) return
        if (w.kind === "return") {
            w.to = "hand"
            delete w.bounceRedirect
            delete w.coresToTrash
            log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で手札に戻ることになった。`)
        } else {
            w.redirectToHand = { sourceCardId: action.sourceCardId }
            log(ctx.state, `${ctx.state.players[ctx.owner].name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果でトラッシュではなく手札に戻ることになった。`)
        }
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
    denyBurstEffect: denyBurstEffectHandler,
    deferredEventBurstInternal: (ctx, action) => fireEventBursts(ctx.state, [action.check]),
    suppressOpponentEffectsAndBurstsInternal: suppressOpponentEffectsAndBurstsInternalHandler,
    flushDeferredEventBurstsInternal: flushDeferredEventBurstsInternalHandler,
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
            const plan = costPayPlan(state, owner, cost, undefined, false)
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
            vacateBurst(player)
        }
        placeBurst(state, owner, cardId)
    },
    payNegateDecide: payNegateDecideHandler,
    exhaustNegateDecide: exhaustNegateDecideHandler,
    tegamotoNegateDecide: tegamotoNegateDecideHandler,
    burstMagicFreeOrThenPay: burstMagicFreeOrThenPayHandler,
} satisfies Partial<ActionRegistry>

export default handlers
