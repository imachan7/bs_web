// 【バースト】のセットと発動
import { matchingGrandwalkers, nexusInstances } from "../../../../shared/rules/grandwalker"
import { burstStopEffectsBlocked } from "../../../../shared/rules/burstStop"
import { stampKaihouAsPlacedKeyword } from "../../../../shared/rules/kaihou"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { attackingIds, isAttacking } from "../../../../shared/rules/battleSides"
import { handGainDenial } from "../handGate"
import { noteCoverage } from "../../../../shared/coverage"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { instKind, battlers, hasBurstReturnToHandOnSelfDiscard, isBurstSetImmune, isTrashCardProtected, ownCoresTotal } from "../../../../shared/rules/level"
import { combatants, countedSpirits } from "../../../../shared/rules/tenshin"
import { requestActivationConfirm } from "../targeting"
import { markPayConfirmed } from "../actions/pay"
import { unpayableLine } from "../actions/payReason"
import { negateBurstActivation } from "../burstNegate"
import { matchesBurstDestroyed, stampKidoBurst, withBurstActivatedFromHand, withBurstActivatedVia, withBurstDestroyed, withBurstEventCount, withBurstSummonSourceType, withEventCards, withLifeReducedCount } from "../eventCards"
import { burstActivationFee, burstFeeUnpayable, payBurstActivationFee } from "../burstActivationFee"
import { withEffectTax } from "../effectTax"
import { withBurstPreEffects } from "../burstPreEffect"
import { canPayMagicCost, payMagicCostThenResolve } from "../magic/payThenResolve"
import { canPayEffectFlashTax, chargeEffectFlashUse } from "../flashUseTax"
import { withMagicSlot } from "../magic/slot"
import { announceBurstMagicEffect } from "./burstMagicEffect"
import { applyKidoTargetAll } from "./kidoTargetAll"
import { stripBurstSelfMove } from "./opponentDiscardedBurst"
import { emitEvent, hasBurstMagicFreeEffect, resolveAction, settleEffectExit } from "../EffectModules"
import { anyWaiting } from "../../../../shared/rules/waiting"
import type { BurstDestroyedMember, BurstFinishOrigin, BurstOrigin, BurstEvent, CardInstance, CardType, Color, DeclaredBurst, EffectAction, EffectDef, EventBurstCheck, FieldEvent, GameState, PendingChoice, PlayerId, ResumeFrame } from "../../type"
import type { BurstAlsoOnTrigger } from "../../types/effectDefTrigger"
import type { PresentedHandCard } from "../../types/choice"
import { currentLevel, fieldInstanceIdsOf, findBattler, getCard, log, opponentOf, pushResumeFrames, requestTrashReturn, resolveInOrder, suspend } from "../GameState"
import { effectStoppedFor, entryActive } from "../../../../shared/rules/effectStop"
import { bindEventTargets, fireFieldEventTriggers, notifyHandGained, queueHandReduced } from "../fieldEventTriggers"
import type { CollectedTrigger } from "../blockDeclared"
import { collectOwnBurstActivatedRebirths, notifyTrashGained, resolveWithRebirths } from "../rebirth"
import { hasPendingFramesOfEffect } from "../derivedSettle"
import { ownBurstActivatedHandItems, presentBurstActivatedHandCards } from "../handFreeSummon"
import { opponentBurstActivatedHandItems } from "../summonOnOpponentAction"
import { cardIsType, onlyUsableDenial, burstActivationForbidden, effectSources, hasGlobalConstraint, isMagicCard, matchesTarget, flashUseDenial, timedContentsFor, timedPlayerRules, timedRecordsFor, handCardBanned, trashCardEffectsDisabled } from "../../../../shared/rules"
import { globalConstraintsOf } from "../../../../shared/rules/summonGate"
import { takeFromTrash } from "../zones/trash"
import { effectiveCost, magicEffectiveColors, oncePerTurnMagicLimitReached, ownFieldSymbolColors } from "../../../../shared/cost"
import { recordMagicBurstUsed } from "../record"
import { randomId } from "../../../../shared/randomId"
import { isOnceNameUsed, markOnceNameUsed } from "../oncePerTurn"
import { matchesPick } from "../actions/revealAction"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"

import { countNexusesWeighted, countSpiritsWeighted, instHasColor, matchesFamilyFilter, spiritHasKeyword } from "../../../../shared/rules"
import { vacateBurst, occupyBurstForActivation } from "../burstSlot"

// burstMagicFreeEffect（BS16-070）の選択肢ラベル。actions/control.tsのburstMagicFreeOrThenPayHandlerと
// 一致させること（circular import回避のためここでは定数を共有せず複製）
export const BURST_MAGIC_FREE_MAIN_LABEL = "コストを支払わずにメイン効果を発揮する"
export const BURST_MAGIC_FREE_FLASH_LABEL = "コストを支払わずにフラッシュ効果を発揮する"

// バーストのセット共通処理（docs/design/BURST.md）。既にセット済みなら旧カードを先にトラッシュへ送る。
// 手札からの取り出し・ターン1回制限の消費は呼び出し側（GameEngine.doSetBurst / setBurstFromHandハンドラ）が行う
// （setBurstFromHandはターン1回制限を受けないため、ここでは触らない）
// 「セットしているこのカードは、自分で破棄するとき、オープンして手札に戻せる」（F44-9）。
// 破棄されてトラッシュに置かれた直後に持ち主へ確認する（破棄・コスト支払い・上書きセット自体は成立したまま）。
// 呼び出しは自分で破棄した経路だけ：上書きセット（placeBurst・復活 toBurst の押し出し。Q25570）・
// 自分の効果/コストの破棄（discardBurstOf の discarderPid === pid）・復活コスト discardOwnBurst・
// オープンした自分のバーストを効果文どおり「破棄する」形（moveCards openedBurstDiscard。BS14-053）。
// 相手の効果での破棄、単にトラッシュに置く形では呼ばない
export function tryBurstReturnOnSelfDiscard(state: GameState, pid: PlayerId, cardId: string): void {
    if (!hasBurstReturnToHandOnSelfDiscard(cardId)) return
    requestTrashReturn(state, pid, cardId, undefined, `${getCard(cardId).name}をオープンして手札に戻しますか？`)
}

export function placeBurst(state: GameState, pid: PlayerId, cardId: string): void {
    const player = state.players[pid]
    const replaced = player.burst
    if (replaced !== null) {
        const oldName = getCard(replaced).name
        player.trashCards.push(replaced)
        notifyTrashGained(state, pid, [replaced])
        // トラッシュは公開ゾーンなので、この時点でカード名を出しても非公開情報は漏れない
        log(state, `${player.name}は既にセットしていたバースト（${oldName}）をトラッシュに置いた。`)
    }
    // 手札・オープンから発動中のバーストの効果で新しくセットしたとき：よけていた札も、上書きされてトラッシュへ置かれる
    const aside = (player.burstAside ?? []).map((b) => b.cardId)
    delete player.burstAside
    for (const id of aside) {
        player.trashCards.push(id)
        notifyTrashGained(state, pid, [id])
        log(state, `${player.name}は既にセットしていたバースト（${getCard(id).name}）をトラッシュに置いた。`)
    }
    player.burst = cardId
    player.burstSet = true
    delete player.burstRevealedCardId
    // ⚠️ バーストは非公開ゾーンなので、セットした時点ではカード名をログに出さない（相手にも自分の
    // 画面にも同じログが配信されるため。GameState.viewFor は log を両者に同じ内容で配る）
    log(state, `${player.name}はバーストをセットした。`)
    fireFieldEventTriggers(state, pid, "ownBurstSet")
    fireFieldEventTriggers(state, opponentOf(pid), "opponentBurstSet")
    if (replaced !== null) tryBurstReturnOnSelfDiscard(state, pid, replaced)
    for (const id of aside) tryBurstReturnOnSelfDiscard(state, pid, id)
}

// 発動した時点でバーストは公開される。効果の解決（対象選択を含む）より前に相手へ見せる
export function announceBurstActivation(state: GameState, pid: PlayerId, cardId: string): void {
    const name = getCard(cardId).name
    const logAt = state.log.length
    log(state, `${state.players[pid].name}はバースト（${name}）を発動した。`)
    state.players[pid].burstRevealedCardId = cardId
    emitEvent(state, { type: "burst", pid, cardName: name, cardId, logAt })
}

// バースト効果の解決から後を進める：thenPay（その後コストを支払うことで〜）→ カードをトラッシュへ → 「自分のバースト発動後」。
// 発動したバーストは、効果を発揮し終わるまでバーストエリアに残り「セット状態」として扱う（2026-09-28 ユーザー確認。
// 爆烈十紋刃のメイン効果が、発揮中の自分自身をトラッシュから手札に戻せてしまっていた）。
// どの段で選択待ちになっても、残りは再開スタックに積む。積まないと、選択の解決後に後始末をする処理が無く、
// カードがバーストエリアに残ったままになる（2026-09-28 発覚）
type BurstFinishFrame = Extract<ResumeFrame, { kind: "burstFinish" }>
export function removeBurstEffectSuppression(state: GameState, id: string | undefined): void {
    if (id === undefined || state.burstEffectSuppressions === undefined) return
    const next = state.burstEffectSuppressions.filter((s) => s.id !== id)
    if (next.length === 0) delete state.burstEffectSuppressions
    else state.burstEffectSuppressions = next
}

export function continueBurstActivation(state: GameState, frame: BurstFinishFrame): void {
    if (state.winner) {
        if (!frame.trashReturnOnly) removeBurstEffectSuppression(state, frame.suppressionId)
        return
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [frame])
        return
    }
    // 場の『自分のバースト発動後』誘発の選択待ちで後回しにしたトラッシュ戻し（BSC15-003）だけを行う再開
    if (frame.trashReturnOnly) {
        returnTrashOnOwnBurstActivated(state, frame.pid, frame.trashBefore ?? [])
        return
    }
    if (frame.settleEffectId !== undefined) {
        const presentedHand = settleEffectExit(state, frame.pid, frame.settleEffectId, {
            presentHand: () => presentBurstActivatedHandCards(state, frame.pid, getCard(frame.cardId)),
        })
        const { settleEffectId: _dropSettle, ...rest } = frame
        const next: BurstFinishFrame = { ...rest, ...(presentedHand !== undefined ? { presentedHand } : {}) }
        if (state.winner) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [next])
            return
        }
        frame = next
    }
    let taxUnpaid = false
    if (frame.stage === "finish") {
        // 税を断った・払えなかったバーストは効果全体が発揮できないので、その後の thenPay も出さない
        taxUnpaid = (state.burstTaxUnpaid ?? 0) > 0
        delete state.burstTaxUnpaid
        // バースト効果そのもので引いた枚数（Q22650：thenPay の発揮と合算する上限の元になる）。
        // 最外のバーストは effectDrawnByUse のそのバーストの effectId の分を読む。派生効果は別の
        // effectId で解決するので混ざらない（#877 の回答③）。読んだらそのバーストの分を消す。
        // 入れ子のバースト（reveal からの発動など）は effectId を共有するので、従来どおり
        // drawCount の差分を使う（drawBaseline はバースト効果の解決前に取ってある）
        let drawn: number | undefined
        if (frame.burstEffectId !== undefined) {
            drawn = state.effectDrawnByUse?.drawnByEffect?.[frame.burstEffectId]?.[frame.pid] ?? 0
            delete state.effectDrawnByUse?.drawnByEffect?.[frame.burstEffectId]
            if (state.effectDrawnByUse !== undefined && Object.keys(state.effectDrawnByUse.drawnByEffect).length === 0) delete state.effectDrawnByUse
            delete state.effectHandGainedByUse?.gainedByEffect?.[frame.burstEffectId]
            if (state.effectHandGainedByUse !== undefined && Object.keys(state.effectHandGainedByUse.gainedByEffect).length === 0) delete state.effectHandGainedByUse
        } else {
            drawn = frame.drawBaseline !== undefined ? (state.drawCount?.[frame.pid] ?? 0) - frame.drawBaseline : undefined
        }
        // バースト解決中に placeSelfOnField でフィールドへ置いた場合、直後の thenPay は出さない（BSC28-057。Q26180）
        const placedOnField = state.players[frame.pid].field.magics.some((m) => m.cardId === frame.cardId && !frame.before.includes(m.instanceId))
        if (!taxUnpaid && !frame.stayInTrash && !placedOnField) tryBurstThenPay(state, frame.pid, frame.cardId, frame.thenPay, frame.origin.route === "handUse" ? "handUse" : frame.origin.origin, drawn, frame.colorless)
        if (state.winner) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ ...frame, stage: "settle" }])
            return
        }
    }
    // handUse（手札からの発揮）はバーストエリアを経由せず、発動でもないので後始末と「バースト発動後」の誘発を飛ばす
    if (frame.origin.route === "handUse") return
    if (frame.stage === "finish" || frame.stage === "settle") {
        finishBurstActivation(state, frame.pid, frame.cardId, frame.actionType, { origin: frame.origin, ...(frame.toHand ? { toHand: true as const } : {}), ...(frame.stayInTrash ? { stayInTrash: true as const } : {}), ...(frame.conditionFailed ? { conditionFailed: true as const } : {}), before: frame.before, ...(frame.trashBefore !== undefined ? { trashBefore: frame.trashBefore } : {}) })
    }
    // F48-13（BS48-064・Q7734・Q7735）：自分の指定色1色のバースト効果と派生を解決し終えた後、
    // 『自分のバースト発動後』の効果の解決に入る前に、手札の条件無視バーストの発動を宣言できる
    if (frame.stage !== "notify" && !frame.conditionFailed && !taxUnpaid && !state.winner) {
        if (tryHandFollowBurstDeclarations(state, frame)) return
    }
    fireOwnBurstActivated(state, frame.pid, new Set(frame.before), frame.cardId, frame.trashBefore, frame.via, frame.viaSourceType, frame.presentedHand)
    if (frame.suppressionId !== undefined) {
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "clearBurstSuppression", suppressionId: frame.suppressionId }])
        } else {
            removeBurstEffectSuppression(state, frame.suppressionId)
        }
    }
}

function findHandFollowBurstCards(state: GameState, pid: PlayerId, resolvedBurstCardId: string): string[] {
    const colors = getCard(resolvedBurstCardId).colors
    if (colors.length !== 1) return []
    const mono = colors[0]!
    const out: string[] = []
    for (const handCardId of state.players[pid].hand) {
        if (handCardBanned(state, pid, handCardId) !== null) continue
        const hasRule = getCard(handCardId).effects.some((e) => e.kind === "burst" && e.activateFromHandAfterOwnBurst?.onlyColor === mono)
        if (!hasRule) continue
        if (!canDeclareHandIgnoredBurst(state, pid, handCardId)) continue
        out.push(handCardId)
    }
    return out
}

function tryHandFollowBurstDeclarations(state: GameState, frame: Extract<BurstFinishFrame, { trashReturnOnly?: never }>): boolean {
    const candidates = frame.stage === "handFollow" ? (frame.handFollowCards ?? []) : findHandFollowBurstCards(state, frame.pid, frame.cardId)
    for (let i = 0; i < candidates.length; i++) {
        const handCardId = candidates[i]!
        if (!state.players[frame.pid].hand.includes(handCardId)) continue
        if (handCardBanned(state, frame.pid, handCardId) !== null) continue
        if (!canDeclareHandIgnoredBurst(state, frame.pid, handCardId)) continue
        const effect = getCard(handCardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
        if (!effect) continue
        const rest = candidates.slice(i + 1)
        const { handFollowCards: _drop, ...baseFrame } = frame
        const nextFrame: BurstFinishFrame = rest.length > 0 ? { ...baseFrame, stage: "handFollow", handFollowCards: rest } : { ...baseFrame, stage: "notify" }
        if (state.interactiveTargets) {
            const record: DeclaredBurst = { pid: frame.pid, cardId: handCardId, event: effect.event, origin: "hand", ignoreCondition: true, lifeReduced: 0 }
            noteCoverage(effect, "burst")
            confirmBurstActivation(state, frame.pid, handCardId, record, [], "（手札から）")
            pushResumeFrames(state, [nextFrame])
            return true
        }
        declareHandIgnoredBurst(state, frame.pid, handCardId)
        if (state.pendingChoice) {
            pushResumeFrames(state, [nextFrame])
            return true
        }
    }
    return false
}

// 発揮し終えたバーストの行き先（docs/design/BURST.md）。summon{from:"burst"} はアクション自身が場へ出すので
// バーストエリアを空にするだけ、それ以外（マジック相当）はトラッシュへ送る。
// **resolveMagicは経由しない**（マジックバーストは「バースト発動」であって「マジックの使用」ではないため。
// state.magicUsedThisTurn / ownMagicUsed・opponentMagicUsedの誤発火を避ける）
export function finishBurstActivation(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    actionType: EffectAction["type"],
    opts: { origin: BurstFinishOrigin; toHand?: true; stayInTrash?: true; conditionFailed?: true; before?: string[]; trashBefore?: string[] }, // returnSelfToHandAfter（docs/design/BURST.md）：既定の行き先（トラッシュ）を上書きして手札へ戻す（BS14-X02）。conditionFailed＝【Uハンド】で発動したバーストの条件が適用の時点で満たされなかった（Q902）：元の状態（手札）に戻す
): void {
    // トラッシュから移動しない発動（BS34-054-3・Q5714・Q5717）：カードは持ち主のトラッシュに残したまま動かさない
    if (opts.stayInTrash) return
    const player = state.players[pid]
    if (opts.origin.route === "declared" && (opts.origin.origin === "uHand" || opts.origin.origin === "hand" || opts.origin.origin === "trash" || opts.origin.origin === "tegamotoFaceDown")) {
        // 【Uハンド】・裏向き手元：宣言の時点で元ゾーンから抜いているので、スロットには触れない。
        // 召喚が成功していれば場にあり、効果で手札・トラッシュへ移っていればそこにあるので、どこかにあれば何もしない。
        // どこにも無ければ（不発の召喚など）既定どおりトラッシュへ。toHand・conditionFailed なら手札へ戻す
        const onField = [...player.field.spirits, ...player.field.ultimates, ...nexusInstances(player), ...player.field.combinedBraves, ...player.field.magics].some((s) => s.cardId === cardId && (opts.before === undefined || !opts.before.includes(s.instanceId)))
        const inTrash = opts.trashBefore !== undefined ? player.trashCards.filter((id) => id === cardId).length > opts.trashBefore.filter((id) => id === cardId).length : player.trashCards.includes(cardId)
        if (onField || inTrash || (opts.origin.origin !== "trash" && player.hand.includes(cardId)) || player.burst === cardId || (opts.origin.origin === "tegamotoFaceDown" && player.tegamotoFaceDown.includes(cardId))) return
        if ((opts.toHand || opts.conditionFailed) && !handGainDenial(state, { pid: pid, from: "other", cause: "effect" })) {
            player.hand.push(cardId)
            log(state, `${player.name}の${getCard(cardId).name}はバーストとして発動し、手札に戻った。`)
            notifyHandGained(state, pid, 1)
        } else {
            player.trashCards.push(cardId)
            if (opts.origin.origin !== "trash") notifyTrashGained(state, pid, [cardId])
            log(state, `${player.name}の${getCard(cardId).name}はバーストとして発動し、トラッシュに置かれた。`)
        }
        return
    }
    // 召喚が成功していれば summon{from:"burst"} がバーストエリアを空にしているので、エリアに残っているときだけ行き先へ送る
    // （sequence／if／pay の中で召喚した場合に場とトラッシュへ二重に現れていた）。召喚の条件を満たさない・コア不足で不発のときも
    // エリアに残るので、召喚せずトラッシュへ置かれる（2026-10-22 ユーザー確認。BURST.md §5.5）
    // 召喚後に同じカードIDの別カードをバーストとしてセットし直したとき（BS44-045等）は burstRevealedCardId が消えているので破棄しない
    if (player.burst === cardId && player.burstRevealedCardId === cardId) {
        vacateBurst(player)
        if (opts.toHand && !handGainDenial(state, { pid: pid, from: "other", cause: "effect" })) {
            player.hand.push(cardId)
            log(state, `${player.name}の${getCard(cardId).name}はバーストとして発動し、手札に戻った。`)
            notifyHandGained(state, pid, 1)
        } else {
            player.trashCards.push(cardId)
            notifyTrashGained(state, pid, [cardId])
            log(state, `${player.name}の${getCard(cardId).name}はバーストとして発動し、トラッシュに置かれた。`)
        }
    }
}

function tryBurstThenPay(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    thenPay: "main" | "flash" | undefined,
    origin: BurstOrigin | "handUse",
    drawn?: number, // バースト効果の解決中に pid が引いた枚数（Q22650：thenPay との合算上限の元になる）
    colorless?: true,
): void {
    if (state.winner) return
    const card = getCard(cardId)
    // お互い、マジックのバースト効果でメイン/フラッシュ効果を発揮できない（BS39-018）
    if (isMagicCard(card, "revealed", state, pid) && hasGlobalConstraint(state, "noBurstMagicThenPay")) {
        if (thenPay !== undefined || (origin !== "handUse" && hasBurstMagicFreeEffect(state, pid))) {
            log(state, `${card.name}：効果により、バースト効果でメイン/フラッシュ効果を発揮できない。`)
        }
        return
    }
    // burstMagicFreeEffect持ちがいれば、こちらの分岐（無償選択肢つき）に委ねる（BS16-070）
    if (isMagicCard(card, "revealed", state, pid) && origin !== "handUse" && hasBurstMagicFreeEffect(state, pid)) {
        tryBurstMagicFreeOrThenPay(state, pid, cardId, thenPay, origin, drawn, colorless)
        return
    }
    if (thenPay === undefined) return
    // 「このバトルの間、相手はフラッシュ効果を使えない」（BSC22-X03-2・Q11775）：バースト発動後のフラッシュ効果も発揮できない
    if (thenPay === "flash" && flashUseDenial(state, pid)) {
        log(state, `${card.name}：効果により、このバトルの間フラッシュ効果を発揮できない。`)
        return
    }
    const entry = card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === thenPay)
    if (!entry) return
    // 「手札にあるカード」のコスト増減（BS18-060）は手札から発動・発揮したときだけ効く。セット中・トラッシュ・公開からは効かない
    const cost = effectiveCost(state, pid, card, false, [], false, origin === "uHand" || origin === "hand" || origin === "handUse")
    // 払えないなら払う確認は出さず不発（2026-10-02 ユーザー確認。バースト自体の発動確認は済んでいる）。
    // 簡略化：判定するのはコストのコアだけで、効果本体（entry.action）が解決できるかは見ない
    if (!canPayMagicCost(state, pid, cost) || (thenPay === "flash" && !canPayEffectFlashTax(state, pid, cost))) {
        log(state, unpayableLine(card.name, "コストのコアが足りない"))
        return
    }
    // 効果本体の解決可否は見ないが、相手のバーストを開く効果だけは相手のバーストが無ければ払わせない（BS18-084）
    const headAction = entry.action.type === "sequence" ? entry.action.actions[0] : entry.action
    if (headAction?.type === "revealOpponentBurst" && state.players[opponentOf(pid)].burst === null) {
        log(state, unpayableLine(card.name, "相手がバーストをセットしていない"))
        return
    }
    if (state.interactiveTargets) {
        requestActivationConfirm(
            state,
            pid,
            `${card.name}：コスト${cost}を支払って効果を発揮しますか？`,
            withMagicSlot(entry.action, thenPay),
            null,
            undefined,
            { sourceCardId: cardId },
        )
        if (state.pendingChoice) state.pendingChoice.burstThenPay = { pid, cost, cardId, timing: thenPay, ...(drawn !== undefined ? { drawn } : {}), ...(colorless ? { colorless: true as const } : {}) }
        return
    }
    const slotAction = withMagicSlot(entry.action, thenPay)
    if (thenPay === "flash") {
        const res = chargeEffectFlashUse(state, pid, {
            paid: false,
            again: { type: "burstThenPayFlash", pid, cardId, cost, action: slotAction, ...(drawn !== undefined ? { drawn } : {}), ...(colorless ? { colorless: true as const } : {}), flashTaxPaid: true },
            selfInstanceId: null,
            sourceCardId: cardId,
            needAfterCores: cost,
        })
        if (res !== "go") return
    }
    payMagicCostThenResolve(state, pid, cardId, cost, slotAction, {
        drawnSeed: drawn,
        usedVia: "burst",
        ...(colorless ? { colorless: true as const } : {}),
        announceBurstMagicEffect: { pid, cardId, timing: thenPay },
    })
}

export const burstThenPayFlashHandler: import("../actions/types").ActionHandler<"burstThenPayFlash"> = (ctx, action) => {
    const { state } = ctx
    const res = chargeEffectFlashUse(state, action.pid, {
        paid: action.flashTaxPaid === true,
        again: { ...action, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: action.cardId,
        needAfterCores: action.cost,
    })
    if (res !== "go") return
    payMagicCostThenResolve(state, action.pid, action.cardId, action.cost, action.action, {
        drawnSeed: action.drawn,
        usedVia: "burst",
        ...(action.colorless ? { colorless: true as const } : {}),
        announceBurstMagicEffect: { pid: action.pid, cardId: action.cardId, timing: "flash" },
    })
}

// burstMagicFreeEffect持ち（BS16-070）の分岐：「コストを払ってthenPay」「無償でメイン」「無償でフラッシュ」
// 「発揮しない」の中から選ぶ。thenPayを持たないバーストマジックでも無償の2択は出せる
// drawn：バースト効果の解決中に引いた枚数（Q22650：thenPay との合算上限の元になる。無償の分岐には使わない）
function tryBurstMagicFreeOrThenPay(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    thenPay: "main" | "flash" | undefined,
    origin: BurstOrigin,
    drawn?: number,
    colorless?: true,
): void {
    const card = getCard(cardId)
    const player = state.players[pid]
    const magicEntry = (timing: "main" | "flash") =>
        card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === timing)
    const flashBlocked = flashUseDenial(state, pid) !== null
    const mainEntry = magicEntry("main")
    const flashEntry = flashBlocked ? undefined : magicEntry("flash")
    const payEntry = thenPay !== undefined && !(thenPay === "flash" && flashBlocked) ? magicEntry(thenPay) : undefined
    const payCost = payEntry ? effectiveCost(state, pid, card, false, [], false, origin === "uHand" || origin === "hand") : 0
    const canPay = payEntry !== undefined && canPayMagicCost(state, pid, payCost) && (thenPay !== "flash" || canPayEffectFlashTax(state, pid, payCost))
    const resolveFree = (entry: ReturnType<typeof magicEntry>): void => {
        if (!entry) return
        announceBurstMagicEffect(state, pid, cardId, entry.timing as "main" | "flash")
        // マジックの「使用」ではないのでresolveMagicは通さない（Q22399。docs/design/BURST.md §7.1）
        // 経路は "burst"（バースト発動時の発揮。BS29-078 の if が ctx.usedVia で読む）
        resolveAction(state, pid, null, withMagicSlot(markPayConfirmed(entry.action), entry.timing), undefined, colorless ? [] : magicEffectiveColors(state, pid, card, true), "magic", undefined, undefined, cardId, undefined, undefined, undefined, "burst")
    }
    if (!state.interactiveTargets) {
        // 非対話の既定：無償でフラッシュがあればそれ、無ければ無償でメイン（2026-09-28ユーザー決定）
        if (flashEntry) {
            const res = chargeEffectFlashUse(state, pid, {
                paid: false,
                again: { type: "burstMagicFreeOrThenPay", cardId, ...(colorless ? { colorless: true as const } : {}), flashTaxPaid: true, flashTaxMode: "freeFlash" },
                selfInstanceId: null,
                sourceCardId: cardId,
            })
            if (res === "asked") return
            if (res === "go") return resolveFree(flashEntry)
        }
        if (mainEntry) return resolveFree(mainEntry)
        if (canPay && payEntry) {
            if (payEntry.timing === "flash") {
                const res = chargeEffectFlashUse(state, pid, {
                    paid: false,
                    again: { type: "burstMagicFreeOrThenPay", cardId, payTiming: "flash", payCost, ...(drawn !== undefined ? { drawn } : {}), ...(colorless ? { colorless: true as const } : {}), flashTaxPaid: true, flashTaxMode: "payFlash" },
                    selfInstanceId: null,
                    sourceCardId: cardId,
                    needAfterCores: payCost,
                })
                if (res !== "go") return
            }
            payMagicCostThenResolve(state, pid, cardId, payCost, withMagicSlot(payEntry.action, payEntry.timing), {
                drawnSeed: drawn,
                usedVia: "burst",
                ...(colorless ? { colorless: true as const } : {}),
                announceBurstMagicEffect: { pid, cardId, timing: payEntry.timing as "main" | "flash" },
            })
        }
        return
    }
    const options: string[] = []
    if (canPay) options.push(`コスト${payCost}を支払って${thenPay === "main" ? "メイン" : "フラッシュ"}効果を発揮する`)
    if (mainEntry) options.push(BURST_MAGIC_FREE_MAIN_LABEL)
    if (flashEntry) options.push(BURST_MAGIC_FREE_FLASH_LABEL)
    if (options.length === 0) return
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}：コストを支払わずに効果を発揮しますか？`,
        candidates: [],
        options,
        optional: true,
        action: { type: "burstMagicFreeOrThenPay", cardId, ...(payEntry && thenPay !== undefined ? { payTiming: thenPay, payCost } : {}), ...(drawn !== undefined ? { drawn } : {}), ...(colorless ? { colorless: true as const } : {}) },
        selfInstanceId: null,
    })
}

// noBurstEffectForPid・oncePerTurnAll(countsBurst:true)・globalConstraint "noBurstEffect"：効果の解決だけを飛ばす。宣言は成立済みなのでカードはトラッシュへ行き、発動後の誘発も起きる（Q19545-Q19547）
export function burstEffectBlocked(state: GameState, pid: PlayerId, cardId: string): boolean {
    const card = getCard(cardId)
    let hit =
        timedPlayerRules(state, pid).some(
            (r) =>
                (r.type === "noBurstEffectForPid" &&
                    (r.cost === undefined || (card.cost >= r.cost.min && card.cost <= r.cost.max)) &&
                    (r.cardType === undefined || cardIsType(state, pid, card, r.cardType, "revealed"))) ||
                (r.type === "noBurstEffectUnlessOwnFieldSymbolColor" &&
                    !card.colors.some((col) => ownFieldSymbolColors(state, pid).has(col))),
        ) ||
        (isMagicCard(card, "revealed", state, pid) && oncePerTurnMagicLimitReached(state, pid, "magicBurst"))
    if (!hit && !burstStopEffectsBlocked(state)) {
        const opp = opponentOf(pid)
        for (const { effect, inst: source } of globalConstraintsOf(state, opp, "noBurstEffect", true)) {
            const gc = effect.constraint
            if (gc.type !== "noBurstEffect") continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === opp)) continue
            if (card.cost < gc.cost.min || card.cost > gc.cost.max) continue
            if (gc.cardType !== undefined && !cardIsType(state, pid, card, gc.cardType, "revealed")) continue
            if (gc.whileOwnBattler !== undefined) {
                const battle = state.battle
                if (!battle) continue
                const battleIds = new Set([...attackingIds(state), ...(battle.blockerInstanceId !== null ? [battle.blockerInstanceId] : []), ...(battle.coBlockerInstanceId !== undefined ? [battle.coBlockerInstanceId] : [])])
                const matched = combatants(state.players[opp]).some((b) => battleIds.has(b.instanceId) && matchesTarget(state, opp, b, gc.whileOwnBattler!, source.instanceId))
                if (!matched) continue
            }
            noteCoverage(effect, "globalConstraint")
            hit = true
            break
        }
    }
    if (hit) log(state, `${card.name}：効果によりバースト効果を発揮できなかった。`)
    return hit
}

// バーストの解決がすべて終わった後（ownBurstActivated）。**発動開始時点で場にいた発生源にだけ発火させる**
// （before＝発動開始時点のフィールドのinstanceId集合。summon{from:"burst"}で新しく場に出た個体には
// 発火しない。2026-09-11 ユーザー確認）
export function fireOwnBurstActivated(
    state: GameState,
    pid: PlayerId,
    before: Set<string>,
    cardId: string,
    trashBefore?: string[],
    via?: "kido",
    viaSourceType?: CardType,
    presentedHand?: PresentedHandCard[],
): void {
    if (state.winner) return
    const after = fieldInstanceIdsOf(state, pid)
    const excludeInstanceIds = [...after].filter((id) => !before.has(id))
    state.lastBurstActivated = { pid, cardId, summoned: state.players[pid].field.spirits.some((s) => !before.has(s.instanceId)) }
    const rebirths: CollectedTrigger[] = []
    collectOwnBurstActivatedRebirths(state, pid, rebirths, `burst:${pid}:${randomId()}`, new Set(excludeInstanceIds))
    resolveWithRebirths(state, "ownBurstActivated", rebirths, (collect) =>
        fireFieldEventTriggers(
            state,
            pid,
            "ownBurstActivated",
            undefined,
            undefined,
            undefined,
            undefined,
            {
                burstCost: getCard(cardId).cost,
                burstColors: getCard(cardId).colors,
                ...(via !== undefined ? { burstActivatedVia: via } : {}),
                ...(viaSourceType !== undefined ? { burstActivatedByType: viaSourceType } : {}),
            },
            undefined,
            ownBurstActivatedHandItems(state, pid, getCard(cardId), presentedHand),
            excludeInstanceIds,
            undefined,
            collect,
        ))
    // トラッシュにあるこのカードが自分のバースト発動後に手札に戻る（BSC15-003）。
    // 場の誘発が選択待ちを立てていたら、解決し終えてから戻す（再開スタックへ後回し）
    if (trashBefore !== undefined) {
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "burstFinish", stage: "notify", pid, cardId, actionType: "noop", before: [...before], trashBefore, trashReturnOnly: true }])
        } else {
            returnTrashOnOwnBurstActivated(state, pid, trashBefore)
        }
    }
    // 相手のバースト発動後（BS24-095）。バーストを発動した側の相手のフィールドへ発火する。
    // 手札にある freeSummonFromHand(opponentBurstActivated) も同じ列に並べる（F7・BSC20-X03）
    const opp = opponentOf(pid)
    fireFieldEventTriggers(
        state,
        opp,
        "opponentBurstActivated",
        undefined,
        undefined,
        undefined,
        undefined,
        { burstCost: getCard(cardId).cost, burstColors: getCard(cardId).colors },
        undefined,
        opponentBurstActivatedHandItems(state, opp),
    )
}

// トラッシュにあるこのカード自身の効果（kind:"trashReturnOnOwnBurstActivated"、BSC15-003）。
// 発動開始時点でトラッシュにあった札（trashBefore の多重集合）だけが対象で、同名が複数あればすべて戻る（Q11473）。
// 自身をバーストとして使った発動では、解決後にトラッシュへ置かれた札は trashBefore に無いので戻らない
function returnTrashOnOwnBurstActivated(state: GameState, pid: PlayerId, trashBefore: string[]): void {
    const player = state.players[pid]
    const remaining = [...trashBefore]
    for (let i = player.trashCards.length - 1; i >= 0; i--) {
        const cardId = player.trashCards[i]
        if (cardId === undefined) continue
        const at = remaining.indexOf(cardId)
        if (at === -1) continue
        remaining.splice(at, 1)
        if (trashCardEffectsDisabled(state, cardId, pid)) continue
        const card = getCard(cardId)
        const hit = card.effects.find((e) => e.kind === "trashReturnOnOwnBurstActivated")
        if (!hit) continue
        if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId })) continue
        noteCoverage(hit, "trashReturnOnOwnBurstActivated")
        if (takeFromTrash(state, pid, i, { effectOf: pid, sourceCardId: cardId }) === null) continue
        player.hand.push(cardId)
        log(state, `トラッシュの${card.name}は手札に戻った。`)
    }
}

// 召喚時効果を発揮した印（効果を解決した・確認で「発動する」を押した）。入れ子のどの段でも、その発生源の分に付ける
export function markSummonEffectResolved(state: GameState, self: CardInstance, suppressOpponentBurst?: boolean, denyBurstEffect?: PlayerId | "both"): void {
    for (const src of state.summonEffectSources ?? []) {
        if (src.instanceId === self.instanceId) {
            src.resolved = true
            if (suppressOpponentBurst === true) src.suppressOpponentBurst = true
            if (denyBurstEffect !== undefined) {
                src.denyBurstEffect = src.denyBurstEffect === undefined || src.denyBurstEffect === denyBurstEffect ? denyBurstEffect : "both"
            }
        }
    }
}

// 召喚時効果を解決しきった地点で呼ぶ（選択を挟んだときは handleAction の事後フック）。
// 実際に発揮していたら、召喚した側の相手に【相手の『召喚時』発揮後】を発火する（2026-09-27 ユーザー確認。BURST.md §10 C）
// 内側（末尾）から1つずつ閉じる。選択待ちが残っていれば何もしない
export function finishSummonEffect(state: GameState): void {
    if (state.pendingChoice) return
    const src = state.summonEffectSources?.pop()
    if (src === undefined) return
    if (!src.resolved || state.winner) return
    // アルティメット・ネクサスの召喚/配置時でも出来事は飛ばす（F26。発動できるかはバースト側の summonSourceTypes が決める）。
    // replayOpponentSummonEffect 用の記録だけは従来どおりアルティメット・ネクサス・煌臨時では立てない
    if (src.triggerKind !== "onKourin" && src.cardId !== undefined && src.level !== undefined && getCard(src.cardId).type !== "ultimate" && getCard(src.cardId).type !== "nexus") state.lastOpponentSummonEffect = { cardId: src.cardId, level: src.level }
    const opp = opponentOf(src.pid)
    fireFieldEventTriggers(state, opp, "opponentSummonEffectResolved", undefined, src.colors, undefined, undefined, {
        costs: [src.cost],
        ...(src.cardId !== undefined ? { summonSourceType: getCard(src.cardId).type } : {}),
        ...(src.triggerKind === "onKourin" ? { fromKourin: true as const } : {}),
        ...(src.suppressOpponentBurst === true ? { burstForbiddenFor: opp } : {}),
        ...(src.denyBurstEffect !== undefined ? { burstEffectDeniedFor: src.denyBurstEffect } : {}),
    })
}

// kind:"burst" の走査本体（docs/design/BURST.md）。fireFieldEventTriggers の末尾から呼ぶほか、
// BS16バッチ0：破壊後バースト（event:"ownSpiritDestroyed"）はトラッシュ行き確定後に
// removal.ts の fireQueuedDestroyBursts が単独で呼ぶ（selfOverrideは{pid, cardId}の軽量版でよい。
// 破壊済みの個体はもうCardInstance実体が無いため）
// 宣言のあとのバースト判定を順に行う。発動の確認などで中断したら、残りを後ろへ積む
export function fireEventBursts(state: GameState, checks: EventBurstCheck[]): void {
    for (let i = 0; i < checks.length; i++) {
        if (state.winner) return
        const c = checks[i]!
        fireBurstsForCheck(state, c)
        if (state.pendingChoice) {
            if (i + 1 < checks.length) pushResumeFrames(state, [eventBurstsFrame(state, checks.slice(i + 1))])
            return
        }
    }
}

// バーストの確認を後回しにするフレーム。条件を満たした時点でセットされていたカードを控える
// （後からセットしたバーストは、その条件では発動できない。BURST.md §1.4）。
// 手札のバースト（source:"hand"）はセットされたカードと無関係なので、setCardId を付けない
export function eventBurstsFrame(state: GameState, checks: EventBurstCheck[]): Extract<ResumeFrame, { kind: "eventBursts" }> {
    return { kind: "eventBursts", checks: checks.map((c) => (c.setCardId !== undefined || c.source === "hand" ? c : { ...c, setCardId: state.players[c.pid].burst })) }
}

// セットしているバーストカード自身が「効果を受けない」耐性を持つか（shared/rules/level.ts の isBurstSetImmune へ一本化。BS43-071 Q7010〜Q7016・BS44-012 Q7167〜Q7172）。
// プレイヤーに掛かるコスト（発動の支払いなど）は耐性で防げない（Q7016・Q7170）ので、burstActivationBlocked では費用判定の後で見る
export function burstCardIgnoresEffects(
    state: GameState,
    holderPid: PlayerId,
    cardId: string,
    effectOwnerPid: PlayerId,
    trashCountLimit?: number,
): boolean {
    return isBurstSetImmune(state, holderPid, cardId, effectOwnerPid, trashCountLimit)
}

// 「バーストを発動できない」を1か所にまとめた判定（BURST.md §2。Q7012・Q7015・Q7167〜Q7172）。true＝発動できない（セットされたまま残る）
// ignoreProhibition：【Uハンド】は相手の「バーストを発動できない」効果を受けない（Q896〜Q898の注記）。
// 発動コストの支払い（Q4）と出来事の絞り（N14 の lifeLossByNoOwnBurst・BS24-099 の destroyBurstForbiddenBy）は残る
export function burstActivationBlocked(
    state: GameState,
    holderPid: PlayerId,
    burstCardId: string,
    origin: BurstOrigin,
    event: BurstEvent,
    eventInfo?: { lifeLossByNoOwnBurst?: boolean; destroyedBp?: number; destroyBurstForbiddenBy?: PlayerId; burstForbiddenFor?: PlayerId; trashCountAtDeclare?: number },
    ignoreProhibition = false,
): boolean {
    const burstStopBlocked = burstStopEffectsBlocked(state)
    // noOwnBurst 付きの placeCores で減ったライフ（N14）：その減少では、ライフが減った本人のバーストは発動できない（相手のバーストは別）
    if (!burstStopBlocked && eventInfo?.lifeLossByNoOwnBurst === true) return true
    // この破壊では発動できるのは効果の持ち主だけ（BS24-099。破壊後バーストの列だけが渡す）
    if (!burstStopBlocked && eventInfo?.destroyBurstForbiddenBy !== undefined && holderPid !== eventInfo.destroyBurstForbiddenBy) return true
    if (burstFeeUnpayable(state, holderPid, burstCardId, origin)) return true
    // Q7172・Q7181：宣言時点で同時破壊・破壊待機のカードはまだトラッシュにないため、トラッシュ条件から除く
    const queuedBefore = (state.pendingBurstDestroyQueue ?? [])
        .filter((e) => e.pid === holderPid && e.trashCountBefore !== undefined)
        .map((e) => e.trashCountBefore!)
    const trashLimitCandidates = [...queuedBefore, ...(eventInfo?.trashCountAtDeclare !== undefined ? [eventInfo.trashCountAtDeclare] : [])]
    const trashLimit = trashLimitCandidates.length > 0 ? Math.min(...trashLimitCandidates) : undefined
    // セット中のバースト自身が一切の効果を受けない耐性（from:"any"、BS43-071 Q7012）：発動を止める効果はすべて無視して発動できる（プレイヤー対象の費用判定 Q7016 は上で済んでいる）
    if (origin === "set" && burstCardIgnoresEffects(state, holderPid, burstCardId, holderPid, trashLimit)) return false
    // kind:"effectStop"（BS43-036-3）：コスト3のマジックカードのバースト効果も場所を問わず止まる（Q6935）。
    // 「発動できない」ではなく効果が発揮されないので、【Uハンド】（ignoreProhibition）でも止まる
    if (effectStoppedFor(state, holderPid, getCard(burstCardId))) return true
    // kind:"magicRestriction" restriction:"oncePerTurnAll" countsBurst:true（BS03-079・BS04-074・BS11-045）：
    // マジックの効果をすでに1回使用したターンは、マジックのバースト効果も発揮できない（Q3029。プレイヤー制限なので【Uハンド】でも止まる）
    if (isMagicCard(getCard(burstCardId), "revealed", state, holderPid) && oncePerTurnMagicLimitReached(state, holderPid, "magicBurst")) return true
    if (ignoreProhibition) return false
    // セット中のバースト自身が相手の「バーストを発動できない」効果を受けない（F20 BS40-022 Q6378／S2 burstSetImmunity from:"opponent" BS44-012 Q7167）
    // 裏向き手元のバーストは「自分の手元は相手の効果を受けない」があれば発動不可を受けない（BS49-023 Q7784・Q7785）
    // トラッシュのバーストは、自分のトラッシュ/そのカードが相手の効果を受けない間は相手の「バーストを発動できない」を受けない（CB10-029 Q13875）
    const ignoreOppBan =
        (origin === "set" &&
            (getCard(burstCardId).effects.some((e) => e.kind === "burst" && e.ignoreOpponentActivationBan === true) ||
                burstCardIgnoresEffects(state, holderPid, burstCardId, opponentOf(holderPid), trashLimit))) ||
        (origin === "tegamotoFaceDown" && tegamotoImmuneFor(state, holderPid, opponentOf(holderPid), { kind: "card", faceDown: true })) ||
        (origin === "trash" && isTrashCardProtected(burstCardId, state, holderPid, opponentOf(holderPid), null))
    // この効果の解決をきっかけに条件を満たす相手のバーストだけを抑止（F10。2026-12-14 ユーザー確認）
    if (!burstStopBlocked && !ignoreOppBan && eventInfo?.burstForbiddenFor === holderPid) return true
    // 相手の noBurstActivationByEvent／ByColor／burstOnlyOwnFieldSymbolColors
    if (burstActivationForbidden(state, holderPid, event, burstCardId, eventInfo?.destroyedBp, ignoreOppBan)) return true
    // 「このスピリットのバトル時、相手はバーストを発動できない」（BS15-X03。colors 指定時はその色のバーストカードだけ。BS19-060）と
    // playerRule "noBurstActivation"（N13）。byEvent 指定時はそのバースト条件のバーストだけ。
    // whileOwnAttackerMatches 指定時は、記録を置いた側のフィルタに合うスピリットがアタックしている間だけ（BS37-074 Q20582）
    return timedRecordsFor(state, holderPid).some((r) => {
        if (ignoreOppBan && r.ownerPid !== holderPid) return false
        return r.content.some((c) => {
            if (c.type === "battleLock" && c.lock === "burst") {
                return c.colors === undefined || getCard(burstCardId).colors.some((col) => c.colors!.includes(col))
            }
            if (c.type !== "playerRule" || c.rule.type !== "noBurstActivation") return false
            if (c.rule.byEvent !== undefined && c.rule.byEvent !== event) return false
            const filter = c.rule.whileOwnAttackerMatches
            if (filter === undefined) return true
            if (!state.battle) return false
            const attackers = combatants(state.players[r.ownerPid]).filter((s) => isAttacking(state, s.instanceId))
            return attackers.some((attacker) => matchesTarget(state, r.ownerPid, attacker, filter))
        })
    })
}


// 条件無視発動（activateBurstIgnoringCondition）のセット中バーストが、払う前に成立判定で見る「発動できない」一式。
// activateBurstCard の入口と同じ判定（onlyUsableDenial＋burstActivationBlocked。発動費用も含む）を前倒しする
export function burstActivationBlockedFor(state: GameState, pid: PlayerId, cardId: string): boolean {
    const effect = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
    if (!effect) return true
    return onlyUsableDenial(state, pid, cardId) !== null || burstActivationBlocked(state, pid, cardId, "set", effect.event)
}

// ownSetBurstAlsoOn の継続効果が現在有効か（レベル・phase・turn・効果無効を含む）
function ownSetBurstAlsoOnActive(
    state: GameState,
    holderPid: PlayerId,
    src: CardInstance,
    e: Extract<EffectDef, { kind: "globalConstraint" }>,
): boolean {
    if (e.constraint.type !== "ownSetBurstAlsoOn") return false
    if (!entryActive(state, holderPid, src, e, currentLevel(src).level)) return false
    if (e.phase !== undefined && state.phase !== e.phase) return false
    if (e.turn !== undefined && e.turn !== "both" && (e.turn === "own") !== (state.turnPlayer === holderPid)) return false
    return true
}

// 解決直前の再検証（Q22774・Q8583）：追加条件（addedEvent）をこのバーストカードへ与える有効な ownSetBurstAlsoOn がまだ場にあるか
function hasActiveOwnSetBurstAlsoOn(
    state: GameState,
    holderPid: PlayerId,
    burstCardId: string,
    addedEvent: NonNullable<DeclaredBurst["alsoOnSource"]>["addedEvent"],
): boolean {
    const burstCard = getCard(burstCardId)
    for (const src of effectSources(state, holderPid)) {
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "globalConstraint" || e.constraint.type !== "ownSetBurstAlsoOn") continue
            if (!ownSetBurstAlsoOnActive(state, holderPid, src, e)) continue
            if (e.constraint.color !== undefined && !burstCard.colors.includes(e.constraint.color)) continue
            if (e.constraint.family !== undefined && !burstCard.family.includes(e.constraint.family)) continue
            if ((e.constraint.events as readonly string[]).includes(addedEvent)) return true
        }
    }
    return false
}

// kind:"burst" の出来事との照合（セット済み・手札どちらのバーストでも同じ）。
// その出来事で発動するバースト効果を返す（無ければ undefined）。
// F8・F13（ownSetBurstAlsoOn）：セット中の自分のバーストに追加条件を足す。
// 追加条件でマッチしたときは本来のバースト側の絞込み（subjectSide 等）を見ない（Q11698・Q11699）
function matchBurstForEvent(
    state: GameState,
    holderPid: PlayerId,
    burstCardId: string,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    eventInfo?: EventBurstCheck["info"],
    fromHand = false,
    targetInstanceId?: string,
): { effect: Extract<EffectDef, { kind: "burst" }>; alsoOnSource?: NonNullable<DeclaredBurst["alsoOnSource"]>; ignoreCondition?: true } | undefined {
    const direct = getCard(burstCardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.event === event,
    )
    if (direct && burstEventMatches(direct, holderPid, event, selfOverride, eventColors, eventInfo)) return { effect: direct }

    // BS15共通器：globalConstraint "burstAltEventFromOpponentSummon"（発生源=holder自身）が
    // 効いている間、event:"opponentSummonEffectResolved"のバーストは alsoOn の事象でも拾う
    // （省略時は"ownLifeDamaged"。BS15-069太陰の宮廷Lv2。X016 は alsoOn:"ownSpiritDestroyed"）
    const altEventHere = effectSources(state, holderPid).some((src) => {
        const srcLevel = currentLevel(src).level
        return getCard(src.cardId).effects.some(
            (e) =>
                e.kind === "globalConstraint" &&
                e.constraint.type === "burstAltEventFromOpponentSummon" &&
                (e.constraint.alsoOn ?? "ownLifeDamaged") === event &&
                entryActive(state, holderPid, src, e, srcLevel),
        )
    })
    if (altEventHere) {
        const alt = getCard(burstCardId).effects.find(
            (e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.event === "opponentSummonEffectResolved",
        )
        // 破壊が絡む代替は、「相手による」の判定（byOpponentEffectOnly と同じ。バトル破壊を含む）を通す
        if (alt && !(event === "ownSpiritDestroyed" && !eventInfo?.byOpponentEffect) && burstEventMatches(alt, holderPid, event, selfOverride, eventColors, eventInfo)) {
            return { effect: alt }
        }
    }

    // F8（BSC20-X03）・F13（BS38-CP06）：セット中の自分のバーストに発動条件を追加する継続効果（手札のバーストには効かない：Q11699・Q22773）
    if (!fromHand) {
        // F1012-12（CB10-030・Q13880）：自身の burstSetImmunity が相手の効果に対して有効な間、追加のバースト条件でも発動できる
        if (event === "anySpiritAttacked" && selfOverride !== undefined && selfOverride.pid !== holderPid) {
            const selfAlso = getCard(burstCardId).effects.find(
                (be): be is Extract<EffectDef, { kind: "burst" }> => be.kind === "burst" && be.alsoOnWhileSetImmune?.includes("opponentAttacked") === true,
            )
            if (selfAlso && isBurstSetImmune(state, holderPid, burstCardId, opponentOf(holderPid))) {
                return { effect: selfAlso, alsoOnSource: { addedEvent: "opponentAttacked", recheckOnApply: true, selfSetImmune: true } }
            }
        }
        // CB10-009-1（Q13829）：セットしているこのカードは、subjectFilter に合う自分のスピリットがアタックしたときバースト条件を無視して発動できる
        if (event === "anySpiritAttacked" && selfOverride !== undefined && selfOverride.pid === holderPid) {
            const attackerId = targetInstanceId ?? state.battle?.attackerInstanceId
            const attacker = attackerId !== undefined ? findBattler(state.players[holderPid], attackerId) : undefined
            if (attacker) {
                const selfAttackAlso = getCard(burstCardId).effects.find(
                    (be): be is Extract<EffectDef, { kind: "burst" }> =>
                        be.kind === "burst" &&
                        be.alsoOnOwnAttack !== undefined &&
                        matchesTarget(state, holderPid, attacker, be.alsoOnOwnAttack.subjectFilter),
                )
                if (selfAttackAlso) return { effect: selfAttackAlso }
            }
        }
        // 転醒編（SD55-009・012 等・Q8181）：セットしているこのカードは、自分のカウントが増えたときN以上ならバースト条件を無視して発動できる
        if (event === "ownCountIncreased" && eventInfo?.countAfter !== undefined) {
            const countAlso = getCard(burstCardId).effects.find(
                (be): be is Extract<EffectDef, { kind: "burst" }> =>
                    be.kind === "burst" &&
                    be.alsoOnOwnCountAtLeast !== undefined &&
                    eventInfo.countAfter! >= be.alsoOnOwnCountAtLeast,
            )
            if (countAlso) return { effect: countAlso, ignoreCondition: true }
        }
        // F54C-3（BS54-059・Q8539）／F55A-6：セットしているこのカードは、指定のきっかけでバースト条件を無視して発動できる（場の全効果解決後に発揮）
        const selfAlsoOn = getCard(burstCardId).effects.find(
            (be): be is Extract<EffectDef, { kind: "burst" }> =>
                be.kind === "burst" &&
                be.alsoOn !== undefined &&
                matchesBurstAlsoOn(state, be.alsoOn, holderPid, event, selfOverride, eventInfo),
        )
        if (selfAlsoOn) return { effect: selfAlsoOn, ignoreCondition: true }
        const burstCard = getCard(burstCardId)
        for (const src of effectSources(state, holderPid)) {
            for (const e of getCard(src.cardId).effects) {
                if (e.kind !== "globalConstraint" || e.constraint.type !== "ownSetBurstAlsoOn") continue
                if (!ownSetBurstAlsoOnActive(state, holderPid, src, e)) continue
                if (e.constraint.color !== undefined && !burstCard.colors.includes(e.constraint.color)) continue
                if (e.constraint.family !== undefined && !burstCard.family.includes(e.constraint.family)) continue
                const evs: readonly string[] = e.constraint.events
                const addedEvent: NonNullable<DeclaredBurst["alsoOnSource"]>["addedEvent"] | undefined =
                    evs.includes("ownLifeDamaged") && event === "ownLifeDamaged"
                        ? "ownLifeDamaged"
                        : evs.includes("ownSpiritDestroyedOrVanishByOpponent") &&
                            event === "ownSpiritDestroyed" &&
                            selfOverride?.pid === holderPid &&
                            (selfOverride.cardId === undefined || getCard(selfOverride.cardId).type !== "ultimate") &&
                            (eventInfo?.byOpponentEffect === true || eventInfo?.vanishedByOpponentEffect === true)
                          ? "ownSpiritDestroyedOrVanishByOpponent"
                          : evs.includes("opponentAttacked") &&
                              event === "anySpiritAttacked" &&
                              selfOverride !== undefined &&
                              selfOverride.pid !== holderPid
                            ? "opponentAttacked"
                            : evs.includes("opponentSpiritSummonEffectResolved") &&
                                event === "opponentSummonEffectResolved" &&
                                eventInfo?.fromKourin !== true &&
                                (eventInfo?.summonSourceType ?? "spirit") === "spirit"
                              ? "opponentSpiritSummonEffectResolved"
                              : undefined
                if (addedEvent === undefined) continue
                const anyBurst = getCard(burstCardId).effects.find((be): be is Extract<EffectDef, { kind: "burst" }> => be.kind === "burst")
                if (!anyBurst) continue
                noteCoverage(e, "globalConstraint")
                const alsoOnSource: NonNullable<DeclaredBurst["alsoOnSource"]> = {
                    addedEvent,
                    ...(e.constraint.recheckSourceOnApply ? { recheckOnApply: true as const } : {}),
                    ...(e.constraint.lifeAs !== undefined ? { lifeAs: e.constraint.lifeAs } : {}),
                }
                return { effect: anyBurst, alsoOnSource }
            }
        }
    }
    return undefined
}

// セット中バーストの alsoOn 判別共用体（F54C-3・F55A-6）の照合。種類を足すだけで増やせる形
function matchesBurstAlsoOn(
    state: GameState,
    trigger: BurstAlsoOnTrigger,
    holderPid: PlayerId,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventInfo: EventBurstCheck["info"],
): boolean {
    switch (trigger.kind) {
        case "opponentUltimateSummoned":
            return (
                event === "anySpiritSummoned" &&
                selfOverride !== undefined &&
                selfOverride.pid !== holderPid &&
                selfOverride.cardId !== undefined &&
                getCard(selfOverride.cardId).type === "ultimate"
            )
        case "ownSpiritEffectDestroyedOpponentNexus": {
            // Q8601・Q8602：指定系統の自分のスピリット（スピリットカードのバースト効果含む）の効果で相手のネクサスを破壊したとき
            if (event !== "anyNexusDestroyed") return false
            if (eventInfo?.destroyedOwnerPid === undefined || eventInfo.destroyedOwnerPid === holderPid) return false
            const d = eventInfo.destroyer
            if (d === undefined || d.pid !== holderPid || d.sourceType !== "spirit") return false
            const fams = Array.isArray(trigger.family) ? trigger.family : [trigger.family]
            return fams.some((f) => d.families.includes(f))
        }
        case "ownSpiritAttacked": {
            // Q8661・Q8662（BS55-047）／Q14428（CB15-027）：アタック宣言時点の自分のスピリット（系統・コスト、または名称）で判定し、場の全効果解決後に発揮する
            if (event !== "anySpiritAttacked" || selfOverride?.pid !== holderPid) return false
            const a = eventInfo?.attacker
            if (a === undefined || a.kind !== "spirit") return false
            if ("nameIncludes" in trigger) {
                return trigger.nameIncludes.some((sub) => (a.names ?? []).some((n) => n.includes(sub)))
            }
            const fams = Array.isArray(trigger.family) ? trigger.family : [trigger.family]
            if (!fams.some((f) => a.families.includes(f))) return false
            return (eventInfo?.costs ?? []).some((c) => c >= trigger.minCost)
        }
        case "ownSpiritSummonedByEffect":
            // Q8626：自分のスピリットが効果で召喚されたとき（アルティメットは対象外）
            return (
                event === "ownSpiritSummoned" &&
                selfOverride?.pid === holderPid &&
                (selfOverride.cardId === undefined || getCard(selfOverride.cardId).type !== "ultimate") &&
                eventInfo?.byEffect === true
            )
        case "ownSpiritSummoned": {
            // Q8632：条件に合う自分のスピリットが召喚されたとき（アルティメットは対象外）
            if (event !== "ownSpiritSummoned" || selfOverride?.pid !== holderPid) return false
            if (selfOverride.cardId !== undefined && getCard(selfOverride.cardId).type === "ultimate") return false
            const id = eventInfo?.sourceInstanceId
            if (id === undefined) return false
            const inst = findBattler(state.players[holderPid], id)
            if (inst === undefined) return false
            return matchesTarget(state, holderPid, inst, trigger.filter)
        }
        case "ownLifeIncreased":
            // Q8680：自分のライフが増えたとき（通常のバースト同様、場の全効果解決後に発揮）
            return event === "lifeCorePlaced" && eventInfo?.gainerPid === holderPid
        default: {
            const _exhaustive: never = trigger
            unknownCondition("burst.alsoOn", _exhaustive)
            return false
        }
    }
}

// subjectSide / subjectKinds / byOpponentEffectOnly / destroyedColorFilter / destroyedFamilyFilter の照合
// （fieldEvent の同名軸と同じ判定）。true＝その出来事でこのバースト効果が発動する
function burstEventMatches(
    effect: Extract<EffectDef, { kind: "burst" }>,
    holderPid: PlayerId,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    eventInfo?: { byOpponentEffect?: boolean; vanishedByOpponentEffect?: boolean; summonSourceType?: CardType; fromKourin?: true; members?: { families: string[] }[] },
): boolean {
    // F26・S3：実際の opponentSummonEffectResolved のときだけ発生源の種別と煌臨時フラグで絞る。
    // 代替条件（burstAltEventFromOpponentSummon）や起導・条件無視の発動では見ない
    if (effect.event === "opponentSummonEffectResolved" && event === effect.event) {
        if (eventInfo?.fromKourin === true && effect.alsoOnKourin !== true) return false
        const sourceType = eventInfo?.summonSourceType ?? "spirit"
        if (!(effect.summonSourceTypes ?? ["spirit", "brave"]).includes(sourceType)) return false
    }
    // subjectSide：fieldEvent の同名軸と同じ判定（own=バーストの持ち主自身の事象、opponent=その相手の事象）
    if (effect.subjectSide === "own" && selfOverride?.pid !== holderPid) return false
    if (effect.subjectSide === "opponent" && (selfOverride === undefined || selfOverride.pid === holderPid)) return false
    // 主体の種別（既定はスピリット。B9：「スピリットの〜後」はアルティメットでは発動しない）。cardId の無い軽量な selfOverride はスピリット扱い
    if (selfOverride?.cardId !== undefined) {
        const subjType = getCard(selfOverride.cardId).type
        const subjKind = subjType === "ultimate" ? "ultimate" : subjType === "brave" && (effect.subjectKinds ?? []).includes("brave") ? "brave" : "spirit"
        if (!(effect.subjectKinds ?? ["spirit"]).includes(subjKind)) return false
    }
    // byOpponentEffectOnly / destroyedColorFilter：fieldEvent の同名軸と同じ判定
    // （byOpponentEffectOnly は ownSpiritDestroyed と opponentHandAdded の相手起因条件）
    // alsoOnVanishByOpponent（「消滅/破壊後」BSC15-005）だけは相手による消滅でも発動する。
    // 消滅は byOpponentEffect に入らないので、通常の破壊バーストは消滅では発動しない
    if (effect.byOpponentEffectOnly && !eventInfo?.byOpponentEffect && !(effect.alsoOnVanishByOpponent && eventInfo?.vanishedByOpponentEffect)) return false
    if (effect.destroyedColorFilter !== undefined && !(eventColors ?? []).includes(effect.destroyedColorFilter)) return false
    // destroyedFamilyFilter（見出しの系統制限。BSC28-021・X02、#1563）：同時破壊なら1体でもその系統なら発動する。
    // members が無い軽量な出来事は主体カードの系統で見る
    if (effect.destroyedFamilyFilter !== undefined) {
        const families = eventInfo?.members !== undefined
            ? eventInfo.members.flatMap((m) => m.families)
            : selfOverride?.cardId !== undefined
              ? getCard(selfOverride.cardId).family
              : []
        if (!families.includes(effect.destroyedFamilyFilter)) return false
    }
    return true
}

// 宣言の記録を作る（セット済み・手札どちらのバーストでも同じ形）
function burstRecord(
    state: GameState,
    holderPid: PlayerId,
    burstCardId: string,
    effect: Extract<EffectDef, { kind: "burst" }>,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    targetInstanceId: string | undefined,
    eventInfo: {
        byOpponentEffect?: boolean
        vanishedByOpponentEffect?: boolean
        destroyedBp?: number
        costs?: number[]
        members?: BurstDestroyedMember[]
        lifeLossByNoOwnBurst?: boolean
        destroyedCardIds?: string[]
        count?: number
        lifeReduced?: number
        destroyBurstForbiddenBy?: PlayerId
        burstForbiddenFor?: PlayerId
        burstEffectDeniedFor?: PlayerId | "both"
        summonSourceType?: CardType
        summonedInstanceId?: string
        summonedByEffectId?: string
    } | undefined,
    origin: "set" | "uHand" | "hand" | "trash" | "tegamotoFaceDown",
    extra?: { cardOwnerPid?: PlayerId; stayInTrash?: true; ownTrashActivation?: true; alsoOnSource?: DeclaredBurst["alsoOnSource"]; ignoreCondition?: true },
): DeclaredBurst {
    // destroyedAsTarget：破壊された個体はもう場に無く、トラッシュには cardId でしか残らないので、
    // instanceId ではなく **cardId** を渡す（受け手は recoverMagicFromTrash の onlyBurstDestroyedCard）
    const destroyedCardId = effect.destroyedAsTarget && selfOverride?.cardId !== undefined ? zoneCardId({ cardId: selfOverride.cardId }) : undefined
    const destroyedCardIds = effect.destroyedAsTarget
        ? (eventInfo?.destroyedCardIds?.map((id) => zoneCardId({ cardId: id })) ?? (destroyedCardId !== undefined ? [destroyedCardId] : undefined))
        : undefined
    const alsoDraw = effect.alsoDrawIfDestroyedColor !== undefined && (eventColors ?? []).includes(effect.alsoDrawIfDestroyedColor)
    // 破壊後バーストのコストが1つの値に決まらない（同時破壊で複数体・値違い）ときは、発動者が使う値を1つ選ぶ
    // （対話：選択肢／非対話：最大値）
    const distinctCosts = [...new Set(eventInfo?.costs ?? [])]
    // event:"ownLifeDamaged"限定：ライフを減らしたスピリット
    const lifeDamagerId = event === "ownLifeDamaged" ? (targetInstanceId ?? state.battle?.lifeDamagers?.at(-1)) : undefined
    return {
        pid: holderPid,
        cardId: burstCardId,
        event: effect.event,
        origin,
        ...(extra?.cardOwnerPid !== undefined ? { cardOwnerPid: extra.cardOwnerPid } : {}),
        ...(extra?.stayInTrash ? { stayInTrash: true as const } : {}),
        ...(extra?.ownTrashActivation ? { ownTrashActivation: true as const } : {}),
        ...(extra?.alsoOnSource !== undefined ? { alsoOnSource: extra.alsoOnSource } : {}),
        ...(extra?.ignoreCondition ? { ignoreCondition: true as const } : {}),
        ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
        ...(destroyedCardId !== undefined ? { destroyedCardId } : {}),
        ...(destroyedCardIds !== undefined ? { destroyedCardIds } : {}),
        ...(alsoDraw ? { alsoDraw: true as const } : {}),
        ...(distinctCosts.length > 0 ? { eventCost: Math.max(...distinctCosts) } : {}),
        ...(eventColors && eventColors.length > 0 ? { eventColors } : {}),
        ...(lifeDamagerId !== undefined ? { lifeDamagerId } : {}),
        ...(eventInfo?.members !== undefined ? { members: eventInfo.members } : {}),
        ...(eventInfo?.destroyedBp !== undefined ? { destroyedBp: eventInfo.destroyedBp } : {}),
        ...(eventInfo?.count !== undefined ? { eventCount: eventInfo.count, maxEventCount: eventInfo.count } : {}),
        lifeReduced: event === "ownLifeDamaged" ? (eventInfo?.lifeReduced ?? 0) : 0,
        ...(eventInfo?.summonSourceType !== undefined ? { summonSourceType: eventInfo.summonSourceType } : {}),
        ...(eventInfo?.summonedInstanceId !== undefined ? { summonedInstanceIds: [eventInfo.summonedInstanceId] } : {}),
        ...(eventInfo?.summonedByEffectId !== undefined ? { summonedByEffectId: eventInfo.summonedByEffectId } : {}),
        ...(!burstStopEffectsBlocked(state) && (eventInfo?.burstEffectDeniedFor === "both" || eventInfo?.burstEffectDeniedFor === holderPid) ? { effectDenied: true as const } : {}),
    }
}

// 効果が同時破壊のコストの合計を使うか（BS47-RV006）。合計なら「コストNで発動する」を選ばせない。
// 逆に「1値を読む効果だけに選ばせる」と、読み方（countCounter・budget・maxCostPer・onlyEventCard）を数え漏らす（SD23-013・BS16-083・BSC24-037）
function usesBurstEventCostTotal(v: unknown): boolean {
    return JSON.stringify(v).includes('"burstEventCostTotal"')
}

// バースト発動の確認を出す（対話モード）。確認の答えが返るまで中断する
// （pending.burstActivate に宣言の記録を載せ、確認ハンドラが declareBurst する）
export function confirmBurstActivation(
    state: GameState,
    holderPid: PlayerId,
    burstCardId: string,
    record: DeclaredBurst,
    distinctCosts: number[],
    promptSuffix = "",
): void {
    const prompt = `${getCard(burstCardId).name}のバースト${promptSuffix}を発動しますか？`
    if (distinctCosts.length > 1) {
        // コストの選択肢つき確認（「発動する」の代わりに「コストNで発動する」を並べる）
        suspend(state, {
            pid: holderPid,
            kind: "option",
            prompt,
            candidates: [],
            options: distinctCosts.map((c) => `コスト${c}で発動する`),
            optional: true,
            confirm: true,
            action: { type: "noop" },
            selfInstanceId: null,
        })
    } else {
        const fee = burstActivationFee(state, holderPid, burstCardId, record.origin)
        requestActivationConfirm(state, holderPid, `${prompt}${fee > 0 ? `（コスト${fee}を支払います）` : ""}`, { type: "noop" }, null)
    }
    const pending = state.pendingChoice as PendingChoice | null
    if (pending) pending.burstActivate = { ...record, ...(distinctCosts.length > 1 ? { eventCostOptions: distinctCosts } : {}) }
}

export function fireBurstOnEvent(
    state: GameState,
    pid: PlayerId,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    targetInstanceId: string | undefined,
    eventInfo?: EventBurstCheck["info"],
    setCardId?: string | null, // 確認を後回しにした経路だけ渡る（EventBurstCheck.setCardId）
): void {
    // 同時に条件を満たした場合は防御側（ターンプレイヤーでない側）の宣言を優先する＝走査順を固定するだけでよい
    // （2026-09-11 ユーザー確認）
    const order: PlayerId[] = [opponentOf(state.turnPlayer), state.turnPlayer]
    for (const holderPid of order) {
        // バースト条件は持ち主から見た事象（「自分のライフ減少後」の自分＝持ち主）。事象は当事者 pid 側で発火される（BURST.md §10 A・B）
        if (holderPid !== pid) continue
        const holder = state.players[holderPid]
        const burstCardId = holder.burst
        if (burstCardId === null) continue
        if (setCardId !== undefined && setCardId !== burstCardId) continue
        // 宣言済みで適用を待っているバーストは、同じ解決の中の次の条件で宣言し直さない
        // opponentHandAdded は、同じ効果の中の2回目以降に増えた枚数を宣言済みの分へ足す（2枚引いてさらに2枚引けば4。Q26608）
        const declared = state.declaredBursts?.find((d) => d.pid === holderPid && d.cardId === burstCardId)
        if (declared !== undefined) {
            if (event === "opponentHandAdded" && declared.event === event && eventInfo?.count !== undefined) {
                declared.eventCount = (declared.eventCount ?? 0) + eventInfo.count
                declared.maxEventCount = Math.max(declared.maxEventCount ?? 0, eventInfo.count)
            }
            continue
        }
        const matched = matchBurstForEvent(state, holderPid, burstCardId, event, selfOverride, eventColors, eventInfo, false, targetInstanceId)
        if (!matched) continue
        const { effect, alsoOnSource, ignoreCondition } = matched
        if (burstActivationBlocked(state, holderPid, burstCardId, "set", effect.event, eventInfo)) continue
        // destroyedMinBp は発動の条件ではなく効果の条件。満たさなくても発動はでき、適用の時点で不発になる（applyDeclaredBurst）
        // 効果の条件（condition）・発揮できない・税は、適用の時点で判定する（applyDeclaredBursts）
        const record = burstRecord(
            state,
            holderPid,
            burstCardId,
            effect,
            event,
            selfOverride,
            eventColors,
            targetInstanceId,
            eventInfo,
            "set",
            alsoOnSource !== undefined || ignoreCondition ? { ...(alsoOnSource !== undefined ? { alsoOnSource } : {}), ...(ignoreCondition ? { ignoreCondition } : {}) } : undefined,
        )
        const distinctCosts = [...new Set(eventInfo?.costs ?? [])]
        noteCoverage(effect, "burst")
        // 発動（宣言）は常に任意。実対戦では確認を出し、非対話（テスト）では自動で宣言する
        if (state.interactiveTargets) {
            confirmBurstActivation(state, holderPid, burstCardId, record, usesBurstEventCostTotal(effect.action) ? [] : distinctCosts)
            // ⚠️ 対話モードでは、この1件を確認してから返る。同時に相手側も条件を満たしていた場合、
            // その宣言は今回は提示しない簡略化（1事象につき先着1件。docs/design/BURST.md）
            return
        }
        if (negateBurstActivation(state, holderPid, burstCardId, { kind: "card", origin: "set", ignoreCondition: ignoreCondition === true })) continue
        declareBurst(state, record)
    }
}

// F1012-34（CB12-X01・Q14088）：相手のアタックステップ開始時、開始時効果を1つも解決しないうちに
// セット中バーストの alsoOnOpponentAttackStepStart を確認し、宣言を取る（適用は開始時効果の後の applyDeclaredBursts）。
// 条件に合うバーストが無ければ何もせず戻る
export function fireOpponentAttackStepStartBurst(state: GameState): void {
    const holderPid = opponentOf(state.turnPlayer)
    const holder = state.players[holderPid]
    const burstCardId = holder.burst
    if (burstCardId === null) return
    if (state.declaredBursts?.some((d) => d.pid === holderPid && d.cardId === burstCardId)) return
    const effect = getCard(burstCardId).effects.find(
        (be): be is Extract<EffectDef, { kind: "burst" }> =>
            be.kind === "burst" && be.alsoOnOpponentAttackStepStart !== undefined,
    )
    if (!effect || effect.alsoOnOpponentAttackStepStart === undefined) return
    // スピリットだけを数え、アルティメットは数えない（Q14088）
    const oppSpirits = battlers(state.players[state.turnPlayer]).filter((inst) => instKind(inst) === "spirit").length
    if (oppSpirits < effect.alsoOnOpponentAttackStepStart.opponentSpiritsAtLeast) return
    if (burstActivationBlocked(state, holderPid, burstCardId, "set", effect.event)) return
    const record = burstRecord(
        state,
        holderPid,
        burstCardId,
        effect,
        effect.event,
        undefined,
        undefined,
        undefined,
        undefined,
        "set",
    )
    noteCoverage(effect, "burst")
    if (state.interactiveTargets) {
        confirmBurstActivation(state, holderPid, burstCardId, record, [])
        return
    }
    if (negateBurstActivation(state, holderPid, burstCardId, { kind: "card", origin: "set", ignoreCondition: true })) return
    declareBurst(state, record)
}

// セット済みのバーストがこの出来事で発動できるか（確認・宣言をしない判定だけ。
// fireBurstOnEvent と同じ照合を、宣言の副作用なしで読む）
function setBurstCandidate(state: GameState, check: EventBurstCheck): boolean {
    const burstCardId = state.players[check.pid].burst
    if (burstCardId === null) return false
    if (check.setCardId !== undefined && check.setCardId !== burstCardId) return false
    // 宣言済みで適用を待っているバーストは、同じ解決の中の次の条件で宣言し直さない
    if ((state.declaredBursts ?? []).some((d) => d.pid === check.pid && d.cardId === burstCardId)) return false
    const matched = matchBurstForEvent(state, check.pid, burstCardId, check.event, check.subject, check.colors, check.info, false, check.targetInstanceId)
    if (!matched) return false
    return !burstActivationBlocked(state, check.pid, burstCardId, "set", matched.effect.event, check.info)
}

const ALL_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 【Uハンド】（BS28）を持つ自分のアルティメットが場にいる色。levels が有効なエントリだけ読む
// （アルティメットは常に Lv3 以上なので levels:[3,4,5] / [3,4] は通る）。color:"all" は全色（BS38-X06）
export function uHandColors(state: GameState, pid: PlayerId): Color[] {
    const colors = new Set<Color>()
    for (const source of effectSources(state, pid)) {
        if (instKind(source) !== "ultimate") continue
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "keyword" || effect.keyword !== "uHand" || effect.color === undefined) continue
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
            if (effect.color === "all") for (const c of ALL_COLORS) colors.add(c)
            else colors.add(effect.color)
        }
    }
    return [...colors]
}

// 【Uハンド】の候補：手札にあるバーストカードのうち、この出来事で発動でき、
// 【Uハンド】の色に合うもの（手札の並び順。handCardIds 指定時はその順）。
// 確認の時点で場・手札を見直す（先に解決したバーストで【Uハンド】のアルティメットが
// 場を離れていたら発動できない。承認コメント Q3）
function uHandCandidates(
    state: GameState,
    pid: PlayerId,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    eventInfo: EventBurstCheck["info"],
    handCardIds?: string[],
    sourceFilter?: "hand" | "tegamotoFaceDown" | "trash",
    tegamotoFaceDownCardIds?: string[],
    trashCardIds?: string[],
): { cardId: string; effect: Extract<EffectDef, { kind: "burst" }>; origin: "uHand" | "hand" | "tegamotoFaceDown" | "trash" }[] {
    const player = state.players[pid]
    const out: { cardId: string; effect: Extract<EffectDef, { kind: "burst" }>; origin: "uHand" | "hand" | "tegamotoFaceDown" | "trash" }[] = []
    if (sourceFilter === undefined || sourceFilter === "hand") {
        // 「ターンに1回」は宣言時に消費する（Q896〜Q898）。使ったターンではもう候補にならない
        const uHandOpen = player.uHandUsedThisTurn !== state.turn
        const colors = uHandOpen ? uHandColors(state, pid) : []
        const ids = handCardIds ?? player.hand
        for (const cardId of ids) {
            if (!player.hand.includes(cardId)) continue
            // 宣言済みで適用を待っているバーストは、同じ解決の中の次の条件で宣言し直さない
            if ((state.declaredBursts ?? []).some((d) => d.pid === pid && d.cardId === cardId)) continue
            const matched = matchBurstForEvent(state, pid, cardId, event, selfOverride, eventColors, eventInfo, true)
            if (!matched) continue
            const { effect } = matched
            // BS45-055（G45-12）：手札から自身の効果で発動できるバースト（同名ターン1回・バースト発動不可には掛かる＝Q7377）
            if (
                effect.allowFromHand !== undefined &&
                !isOnceNameUsed(state, pid, cardId, effect.id) &&
                player.trashCards.some((tid) => matchesPick(tid, effect.allowFromHand!.cond.ownTrashHas, undefined, cardId, state, pid, null, "other")) &&
                !burstActivationBlocked(state, pid, cardId, "hand", effect.event, eventInfo, false)
            ) {
                out.push({ cardId, effect, origin: "hand" })
                continue
            }
            // 手札のバーストカード自身の色が、【Uハンド】の色のどれかと合うこと
            if (colors.length === 0 || !colors.some((c) => getCard(cardId).colors.includes(c))) continue
            // 発動コストが払えない・無効化されるものは候補にしない（Q4・Q5 は宣言の時点で判定する）。
            // 相手の「バーストを発動できない」効果は受けない（Q896〜Q898の注記。ignoreProhibition）
            if (burstActivationBlocked(state, pid, cardId, "uHand", effect.event, eventInfo, true)) continue
            out.push({ cardId, effect, origin: "uHand" })
        }
    }
    if (sourceFilter === undefined || sourceFilter === "tegamotoFaceDown") {
        // BS49-023（W49-4）：裏向きの手元から自身の効果で発動できるバースト（同名ターン1回。バースト不可に従うが手元耐性で貫通：Q7784・Q7785。「手元使用不可」の影響を受けない：Q7787）
        const fdIds = tegamotoFaceDownCardIds ?? player.tegamotoFaceDown
        for (const cardId of fdIds) {
            if (!player.tegamotoFaceDown.includes(cardId)) continue
            if ((state.declaredBursts ?? []).some((d) => d.pid === pid && d.cardId === cardId)) continue
            const matched = matchBurstForEvent(state, pid, cardId, event, selfOverride, eventColors, eventInfo, true)
            if (!matched) continue
            const { effect } = matched
            if (
                effect.allowFromTegamotoFaceDown !== undefined &&
                !isOnceNameUsed(state, pid, cardId, effect.id) &&
                !burstActivationBlocked(state, pid, cardId, "tegamotoFaceDown", effect.event, eventInfo, false)
            ) {
                out.push({ cardId, effect, origin: "tegamotoFaceDown" })
            }
        }
    }
    if (sourceFilter === undefined || sourceFilter === "trash") {
        // F1012-11（CB10-029・Q13874〜Q13878）：トラッシュから自身の効果で発動できるバースト（ゲーム中1回・同名・プレイヤーごと）
        const tIds = trashCardIds ?? player.trashCards
        const seen = new Set<string>()
        for (const cardId of tIds) {
            if (seen.has(cardId)) continue
            seen.add(cardId)
            if (!player.trashCards.includes(cardId)) continue
            if (trashCardEffectsDisabled(state, cardId, pid)) continue
            if ((state.declaredBursts ?? []).some((d) => d.pid === pid && d.cardId === cardId)) continue
            const matched = matchBurstForEvent(state, pid, cardId, event, selfOverride, eventColors, eventInfo, true)
            if (!matched) continue
            const { effect } = matched
            if (
                effect.allowFromTrash?.oncePerGameByName === true &&
                !(player.usedOncePerGameNames ?? []).includes(getCard(cardId).name) &&
                !burstActivationBlocked(state, pid, cardId, "trash", effect.event, eventInfo, false)
            ) {
                out.push({ cardId, effect, origin: "trash" })
            }
        }
    }
    return out
}

// 【Uハンド】・裏向き手元・トラッシュのバーストを1枚発動する（先頭の候補だけ）。確認で断られた・無効化された場合は
// 残りの候補を eventBursts フレームに積み、後で続きを問う
export function fireUHandOnEvent(
    state: GameState,
    pid: PlayerId,
    event: FieldEvent,
    selfOverride: { pid: PlayerId; cardId?: string } | undefined,
    eventColors: Color[] | undefined,
    targetInstanceId: string | undefined,
    eventInfo: EventBurstCheck["info"],
    handCardIds?: string[],
    sourceFilter?: "hand" | "tegamotoFaceDown" | "trash",
    tegamotoFaceDownCardIds?: string[],
    trashCardIds?: string[],
): void {
    const [first, ...rest] = uHandCandidates(state, pid, event, selfOverride, eventColors, eventInfo, handCardIds, sourceFilter, tegamotoFaceDownCardIds, trashCardIds)
    if (!first) return
    // 残りの候補は、確認で断られても・無効化されても後で問う（宣言すればターン/ゲーム1回を使い切るので、その時点で残りは候補から外れる）
    if (rest.length > 0) {
        const restHand = rest.filter((r) => r.origin === "hand" || r.origin === "uHand").map((r) => r.cardId)
        const restFd = rest.filter((r) => r.origin === "tegamotoFaceDown").map((r) => r.cardId)
        const restTrash = rest.filter((r) => r.origin === "trash").map((r) => r.cardId)
        const restSource: "hand" | "tegamotoFaceDown" | "trash" = sourceFilter ?? (restHand.length > 0 ? "hand" : restFd.length > 0 ? "tegamotoFaceDown" : "trash")
        pushResumeFrames(state, [
            eventBurstsFrame(state, [
                {
                    pid,
                    event,
                    ...(selfOverride !== undefined ? { subject: selfOverride } : {}),
                    ...(eventColors !== undefined ? { colors: eventColors } : {}),
                    ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
                    ...(eventInfo !== undefined ? { info: eventInfo } : {}),
                    source: restSource,
                    ...(restSource === "tegamotoFaceDown" ? { tegamotoFaceDownCardIds: restFd } : restSource === "trash" ? { trashCardIds: restTrash } : { handCardIds: restHand }),
                },
            ]),
        ])
    }
    const record = burstRecord(state, pid, first.cardId, first.effect, event, selfOverride, eventColors, targetInstanceId, eventInfo, first.origin, first.origin === "trash" ? { ownTrashActivation: true } : undefined)
    const distinctCosts = [...new Set(eventInfo?.costs ?? [])]
    noteCoverage(first.effect, "burst")
    const confirmNote = first.origin === "tegamotoFaceDown" ? "（裏向きの手元のバースト）" : first.origin === "trash" ? "（トラッシュのバースト）" : "（手札のバースト）"
    // 発動（宣言）は常に任意。実対戦では確認を出し、非対話（テスト）では自動で宣言する
    if (state.interactiveTargets) {
        confirmBurstActivation(state, pid, first.cardId, record, usesBurstEventCostTotal(first.effect.action) ? [] : distinctCosts, confirmNote)
        return
    }
    const negateOrigin = first.origin === "tegamotoFaceDown" ? "tegamotoFaceDown" : first.origin === "trash" ? "trash" : "hand"
    if (negateBurstActivation(state, pid, first.cardId, { kind: "card", origin: negateOrigin, ignoreCondition: false })) return
    declareBurst(state, record)
}

// 1つの出来事に対するバースト判定（セット済み＋手札＋裏向き手元＋トラッシュ）。複数あるときは、
// 発動する本人が1つずつ宣言する（Q896・Q900・Q7786・Q13876。同時発揮の順番ではなく、発動する本人が選ぶ）。
// 順番の質問は発動する本人（check.pid）へ行く。ラベルにカード名は載せない＝宣言まで非公開。
// source が付いたチェックは、その出所だけを見る（resolveInOrder の再開用）
export function fireBurstsForCheck(state: GameState, check: EventBurstCheck): void {
    // opponentHandAdded は、同じ効果の中の2回目以降に増えた枚数を宣言済みの分へ足す（2枚引いてさらに2枚引けば4。Q26608）。
    // 宣言済みのものだけを足す：順番の再開で同じ判定をもう一度走らせるときはまだ宣言されていないので、重ねて足さない
    if (check.event === "opponentHandAdded" && check.info?.count !== undefined) {
        for (const d of state.declaredBursts ?? []) {
            if (d.pid === check.pid && d.event === check.event) {
                d.eventCount = (d.eventCount ?? 0) + check.info.count
                d.maxEventCount = Math.max(d.maxEventCount ?? 0, check.info.count)
            }
        }
    }
    // opponentEffectSummoned（N1・BS39-009）：同じ効果の解決で召喚された2体目以降を宣言済みの分へ合流させる。
    // 派生召喚（【増食】等）は別の effectId なので混ざらない（Q6224）
    if (check.event === "opponentEffectSummoned" && check.info?.summonedInstanceId !== undefined) {
        for (const d of state.declaredBursts ?? []) {
            if (d.pid === check.pid && d.event === check.event && d.summonedByEffectId !== undefined && d.summonedByEffectId === check.info.summonedByEffectId) {
                const list = (d.summonedInstanceIds ??= [])
                if (!list.includes(check.info.summonedInstanceId)) list.push(check.info.summonedInstanceId)
            }
        }
    }
    if (check.source === "set") {
        fireBurstOnEvent(state, check.pid, check.event, check.subject, check.colors, check.targetInstanceId, check.info, check.setCardId)
        return
    }
    if (check.source === "hand" || check.source === "tegamotoFaceDown" || check.source === "trash") {
        fireUHandOnEvent(state, check.pid, check.event, check.subject, check.colors, check.targetInstanceId, check.info, check.handCardIds, check.source, check.tegamotoFaceDownCardIds, check.trashCardIds)
        return
    }
    const setOk = setBurstCandidate(state, check)
    const handOk = uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, check.handCardIds, "hand").length > 0
    const fdOk = uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, undefined, "tegamotoFaceDown", check.tegamotoFaceDownCardIds).length > 0
    const trashOk = uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, undefined, "trash", undefined, check.trashCardIds).length > 0
    const sources: ("set" | "hand" | "tegamotoFaceDown" | "trash")[] = [
        ...(setOk ? (["set"] as const) : []),
        ...(handOk ? (["hand"] as const) : []),
        ...(fdOk ? (["tegamotoFaceDown"] as const) : []),
        ...(trashOk ? (["trash"] as const) : []),
    ]
    if (sources.length === 0) return
    if (sources.length >= 2) {
        const sourceLabel = (source: "set" | "hand" | "tegamotoFaceDown" | "trash"): string =>
            source === "set" ? "セット済みのバースト" : source === "hand" ? "手札のバースト" : source === "tegamotoFaceDown" ? "裏向きの手元のバースト" : "トラッシュのバースト"
        resolveInOrder(
            state,
            sources,
            {
                skip: (source) =>
                    source === "set"
                        ? !setBurstCandidate(state, check)
                        : source === "hand"
                          ? uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, check.handCardIds, "hand").length === 0
                          : source === "tegamotoFaceDown"
                            ? uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, undefined, "tegamotoFaceDown", check.tegamotoFaceDownCardIds).length === 0
                            : uHandCandidates(state, check.pid, check.event, check.subject, check.colors, check.info, undefined, "trash", undefined, check.trashCardIds).length === 0,
                resolve: (source) => fireBurstsForCheck(state, { ...check, source }),
                frame: (source) => eventBurstsFrame(state, [{ ...check, source }]),
                askOrder: {
                    pid: check.pid,
                    label: sourceLabel,
                    key: (source) => source,
                },
            },
        )
        return
    }
    const only = sources[0]!
    if (only === "set") fireBurstOnEvent(state, check.pid, check.event, check.subject, check.colors, check.targetInstanceId, check.info, check.setCardId)
    else fireUHandOnEvent(state, check.pid, check.event, check.subject, check.colors, check.targetInstanceId, check.info, check.handCardIds, only, check.tegamotoFaceDownCardIds, check.trashCardIds)
}

// 破棄されたバーストの宣言（BS28。カード自身の経路と BS28-040 の経路で共用）。
// 宣言だけして、適用は applyDeclaredBursts が「以降に解決する効果が無くなってから」行う（Q473・Q474・Q5062）。
// カードは既にトラッシュにあるので、宣言レコードには fromTrash を付け、スロットは見ない。
// 戻り値 false＝宣言しなかった（バースト効果が無い／宣言済み／発動できない／無効にされた）
export function declareDiscardedBurst(state: GameState, holderPid: PlayerId, cardId: string, opts?: { cardOwnerPid?: PlayerId; stayInTrash?: true }): boolean {
    const effect = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
    if (!effect) return false
    // 宣言済みで適用を待っているバーストは宣言し直さない（カード自身の経路と 040 の経路が重なっても発動は1回）
    if ((state.declaredBursts ?? []).some((d) => d.pid === holderPid && d.cardId === cardId)) return false
    if (burstActivationBlocked(state, holderPid, cardId, "trash", effect.event)) return false
    const record = burstRecord(state, holderPid, cardId, effect, effect.event, undefined, undefined, undefined, undefined, "trash", opts)
    noteCoverage(effect, "burst")
    // 発動（宣言）は常に任意。実対戦では確認を出し、非対話（テスト）では自動で宣言する
    if (state.interactiveTargets) {
        confirmBurstActivation(state, holderPid, cardId, record, [])
        return true
    }
    if (negateBurstActivation(state, holderPid, cardId, { kind: "card", origin: "trash", ignoreCondition: true })) return false
    declareBurst(state, record)
    return true
}

// セットしているバーストが相手によって破棄された時点の、カード自身の経路の検査（drawDiscard の discardBurstOf から呼ぶ）。
// 「相手によって破棄されたとき、バースト条件を無視して発動できる」旗（activateWhenDiscardedByOpponent）を持つカードだけが対象。
// 宣言は破棄の時点で取る（Q473）。発動できない効果（バースト封じ）は通常と同じく発動できない
export function fireDiscardedBurstCheck(state: GameState, holderPid: PlayerId, cardId: string): void {
    const effect = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.activateWhenDiscardedByOpponent === true)
    if (!effect) return
    declareDiscardedBurst(state, holderPid, cardId)
}

// 条件無視で手札のバーストを宣言できるか（発動禁止・費用不足・使用限定で弾かれるカードは候補から外す）
export function canDeclareHandIgnoredBurst(state: GameState, holderPid: PlayerId, cardId: string): boolean {
    const effect = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
    if (!effect) return false
    if (onlyUsableDenial(state, holderPid, cardId)) return false
    if (burstActivationBlocked(state, holderPid, cardId, "hand", effect.event) || burstFeeUnpayable(state, holderPid, cardId, "hand")) return false
    return true
}

// 条件を無視して手札のバーストを1枚宣言する（BS38-X06【ソウルドライブ】・Q19472〜Q19474）。
// 即解決はせず declaredBursts へ積み、他のアタック時効果等がすべて終わった後に applyDeclaredBursts が宣言順で解決する。
// 戻り値 false＝発動できない（バースト効果なし／発動禁止／費用不足）
export function declareHandIgnoredBurst(state: GameState, holderPid: PlayerId, cardId: string): boolean {
    if (!canDeclareHandIgnoredBurst(state, holderPid, cardId)) return false
    const effect = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")!
    const record: DeclaredBurst = { pid: holderPid, cardId, event: effect.event, origin: "hand", ignoreCondition: true, lifeReduced: 0 }
    noteCoverage(effect, "burst")
    if (negateBurstActivation(state, holderPid, cardId, { kind: "declare", record })) return true
    declareBurst(state, record)
    return true
}

// 発動の宣言を確定する：発動の支払いと告知をして、適用を待つ列に積む。効果はここでは解決しない
export function declareBurst(state: GameState, record: DeclaredBurst): void {
    if (record.origin === "uHand") {
        // 【Uハンド】：手札から発動するので、カードを手札から抜く。ターンに1回は宣言時に消費する（Q896〜Q898）
        const player = state.players[record.pid]
        const burstColors = getCard(record.cardId).colors
        for (const source of effectSources(state, record.pid)) {
            if (instKind(source) !== "ultimate") continue
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "keyword" || effect.keyword !== "uHand" || effect.color === undefined) continue
                if (effect.color !== "all" && !burstColors.includes(effect.color)) continue
                if (!entryActive(state, record.pid, source, effect, currentLevel(source).level)) continue
                noteCoverage(effect, "keyword")
            }
        }
        const index = player.hand.indexOf(record.cardId)
        if (index !== -1) {
            player.hand.splice(index, 1)
            queueHandReduced(state, record.pid, 1)
        }
        player.uHandUsedThisTurn = state.turn
    } else if (record.origin === "hand") {
        // 条件無視の手札バースト宣言（BS38-X06）または allowFromHand（BS45-055）：手札から抜く（【Uハンド】のターン1回枠は消費しない）
        const player = state.players[record.pid]
        const index = player.hand.indexOf(record.cardId)
        if (index !== -1) {
            player.hand.splice(index, 1)
            queueHandReduced(state, record.pid, 1)
        }
        const burstEntry = getCard(record.cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.allowFromHand?.oncePerTurnByName === true)
        if (burstEntry) {
            markOnceNameUsed(state, record.pid, record.cardId, burstEntry.id)
        }
    } else if (record.origin === "tegamotoFaceDown") {
        // 裏向き手元からのバースト宣言（BS49-023・W49-4）：裏向き手元から抜き、同名ターン1回を消費する（【Uハンド】のターン1回枠は消費しない）
        const player = state.players[record.pid]
        const index = player.tegamotoFaceDown.indexOf(record.cardId)
        if (index !== -1) {
            player.tegamotoFaceDown.splice(index, 1)
        }
        const burstEntry = getCard(record.cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.allowFromTegamotoFaceDown?.oncePerTurnByName === true)
        if (burstEntry) {
            markOnceNameUsed(state, record.pid, record.cardId, burstEntry.id)
        }
    } else if (record.origin === "trash" && !record.stayInTrash) {
        // トラッシュから発動するバースト（破棄時発動・BS28-040・CB10-029・BS50-049 等）：
        // 宣言の時点でトラッシュから抜いておき、召喚/配置/手札戻しで元札と二重にならないようにする（stayInTrash は相手トラッシュに残したまま）
        const player = state.players[record.pid]
        const index = player.trashCards.indexOf(record.cardId)
        if (index !== -1) takeFromTrash(state, record.pid, index, { effectOf: record.pid, sourceCardId: record.cardId })
        if (record.ownTrashActivation) {
            // CB10-029（Q13877・Q13878）：ゲーム中1回は、プレイヤー・カード名ごとに宣言の時点で使い切る。
            // 別のカードの効果で発動したとき（BS28-040・BS34-054）や allowFromTrashOnOpponentAttack（BS50-049）は、この権利を使わない
            const oncePerGame = getCard(record.cardId).effects.some((e) => e.kind === "burst" && e.allowFromTrash?.oncePerGameByName === true)
            if (oncePerGame) {
                const name = getCard(record.cardId).name
                const names = player.usedOncePerGameNames ?? []
                if (!names.includes(name)) player.usedOncePerGameNames = [...names, name]
            }
        }
    }
    payBurstActivationFee(state, record.pid, record.cardId, record.origin)
    announceBurstActivation(state, record.pid, record.cardId)
    ;(state.declaredBursts ??= []).push(record)
}

// 宣言したバーストの効果を適用する。条件を満たした効果とそれに伴う解決を最後まで処理し、以降に解決する効果が無くなってから
// （BURST.md §1.4。2026-11-15 ユーザー決定）。同時に宣言があれば防御側から。
// force：流れの側で時点が決まっている所（バトルの step 5・アタックをライフで受けた直後）は、バトルの続きが再開スタックに残っていても適用する
// 戻り値＝適用した数
export function applyDeclaredBursts(state: GameState, force = false): number {
    let applied = 0
    for (;;) {
        const list = state.declaredBursts
        if (!list || list.length === 0) {
            delete state.declaredBursts
            return applied
        }
        if (state.winner || state.pendingChoice || state.currentEffectSource !== undefined || anyWaiting(state)) return applied
        if ((state.pendingBraveKeeps?.length ?? 0) > 0 || (state.pendingCoreDestinations?.length ?? 0) > 0) return applied
        if (!force && state.resumeStack.length > 0) return applied
        const at = Math.max(0, list.findIndex((d) => d.pid !== state.turnPlayer))
        const [d] = list.splice(at, 1)
        if (d) applyDeclaredBurst(state, d)
        applied++
    }
}

function applyDeclaredBurst(state: GameState, d: DeclaredBurst): void {
    // 宣言の後でバーストエリアを離れた（破棄されたなど）。【Uハンド】は宣言の時点で手札から抜いたカードなので、スロットを見ない。
    // trash（破棄されたバーストの宣言）も、カードは宣言の時点で既にトラッシュにあるのでスロットを見ない
    if (d.origin === "set" && state.players[d.pid].burst !== d.cardId) return
    if (d.origin === "trash" && d.cardOwnerPid !== undefined && !state.players[d.cardOwnerPid].trashCards.includes(d.cardId)) return
    // F13（Q22774）・F1012-12（Q13880）：追加条件で宣言したバーストは、解決直前に発生源/自身の条件がまだ有効か再検証する。
    // 失われていれば発動できないバーストとなり、トラッシュに送らずセット状態（非公開）に戻す
    if (d.origin === "set" && d.alsoOnSource?.recheckOnApply) {
        const stillActive = d.alsoOnSource.selfSetImmune
            ? isBurstSetImmune(state, d.pid, d.cardId, opponentOf(d.pid))
            : hasActiveOwnSetBurstAlsoOn(state, d.pid, d.cardId, d.alsoOnSource.addedEvent)
        if (!stillActive) {
            if (state.players[d.pid].burstRevealedCardId === d.cardId) delete state.players[d.pid].burstRevealedCardId
            log(state, `${state.players[d.pid].name}のバースト（${getCard(d.cardId).name}）はバースト条件を変更する効果が失われたため、発動できずセット状態に戻った。`)
            return
        }
    }
    const card = getCard(d.cardId)
    const effect = card.effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.event === d.event)
    if (!effect) return
    // 宣言から適用までに効果の条件を満たさなくなっても、発動は取り消されない。action の解決だけを飛ばす
    // （「このスピリットカードを召喚する」等も発揮せず、finishBurstActivation の既定どおりトラッシュへ置かれる）
    const blocked =
        d.effectDenied === true
            ? (log(state, `${card.name}：効果によりバースト効果を発揮できなかった。`), true)
            : burstEffectBlocked(state, d.pid, d.cardId)
    // F13（BS38-CP06）：追加条件経由で発動した特定名のバーストは解決中の自分のライフを lifeAs.life として扱う
    const treatOwnLifeAs = d.alsoOnSource?.lifeAs !== undefined && card.name === d.alsoOnSource.lifeAs.name ? d.alsoOnSource.lifeAs.life : undefined
    // destroyedMinBp：破壊の出来事の BP が足りなければ不発（発動自体は取り消されない）。
    // バースト条件（effect.condition・destroyedMinBp）が適用の時点で満たされなければ、【Uハンド】で
    // 発動したバーストは元の状態（手札）に戻す（Q899・Q902）。「バースト効果を発揮できない」
    // （blocked・Q905）は別で、そちらはトラッシュへ行く
    const minBpMet = d.ignoreCondition ? effect.destroyedMinBp === undefined : effect.destroyedMinBp === undefined || (d.destroyedBp ?? 0) >= effect.destroyedMinBp
    const conditionMet = burstConditionMet(state, d.pid, effect.condition, card.type, d.ignoreCondition ? undefined : d.members, treatOwnLifeAs)
    const conditionFailed = !conditionMet || !minBpMet
    const baseAction: EffectAction = conditionMet && !blocked && minBpMet ? markPayConfirmed(effect.action) : { type: "noop" }
    // alsoDraw（BS14-X02「さらに、…1枚ドローする」）はバースト効果と同じ1回の発揮（#877 の回答②）。
    // 従来は finish 段で別枠の resolveAction として引いていたが、バーストのアクションに繋げて
    // 同じ effectId・burst 印で解決する（068-1 の上限・071-1 の対象になる）。
    // 条件不成立・発揮できないときは効果全体が発揮されないのでドローもしない（従来はその場合も引いていた）。
    // 税を断ったときも、withEffectTax が全体を包むのでドローは発揮されない（従来は引いていた）。
    const burstAction: EffectAction =
        d.alsoDraw && baseAction.type !== "noop"
            ? baseAction.type === "sequence"
                ? { ...baseAction, actions: [...baseAction.actions, { type: "draw", count: 1 }] }
                : { type: "sequence", actions: [baseAction, { type: "draw", count: 1 }] }
            : baseAction
    const effectiveBurstAction: EffectAction = d.stayInTrash ? stripBurstSelfMove(burstAction) : burstAction
    const boundBurstAction: EffectAction = d.summonedInstanceIds ? bindEventTargets(effectiveBurstAction, d.summonedInstanceIds) : effectiveBurstAction
    const actionToRun = withBurstPreEffects(state, d.pid, withEffectTax(state, d.pid, "burst", d.cardId, withBurstActivatedFromHand(withBurstDestroyed(withBurstActivatedVia(withBurstSummonSourceType(withLifeReducedCount(withBurstEventCount(d.destroyedCardIds ? withEventCards(boundBurstAction, d.destroyedCardIds) : boundBurstAction, d.eventCount, d.ignoreCondition ? 0 : d.maxEventCount), d.ignoreCondition ? 0 : d.lifeReduced), d.summonSourceType), undefined), d.ignoreCondition ? undefined : d.members), d.origin === "uHand" || d.origin === "hand")))
    // 「1度にN枚以上増えていたか、手札が◯枚以上のとき」は、どちらで成り立ったかが盤面から読めないので、数をログに出す（BS43-X04）
    if (!d.ignoreCondition && d.maxEventCount !== undefined && JSON.stringify(effect.action).includes('"burstEventCountAtLeast"')) {
        const gainer = state.players[opponentOf(d.pid)]
        log(state, `${gainer.name}の手札は1度に${d.maxEventCount}枚増え、いま${gainer.hand.length}枚。`)
    }
    const before = fieldInstanceIdsOf(state, d.pid)
    const trashBefore = [...state.players[d.pid].trashCards] // 発動開始時点のトラッシュ（BSC15-003）
    // thenPay との合算（Q22650）の元になる、バースト効果の解決前に引いた枚数の通算。
    // フレームを作るのは解決の後なので、ここで先に取っておく
    const drawBaseline = state.drawCount?.[d.pid] ?? 0
    // EffectCounter "burstEventCost"・条件 {burstDestroyedColor} などが読む出来事の情報。別の宣言の値と混ざらないよう、適用の直前に立てる
    if (!d.ignoreCondition && d.eventCost !== undefined) state.burstEventCost = d.eventCost
    else delete state.burstEventCost
    if (!d.ignoreCondition && d.eventColors !== undefined) state.burstEventColors = d.eventColors
    else delete state.burstEventColors
    if (!d.ignoreCondition && d.lifeDamagerId !== undefined) state.burstEventLifeDamagerId = d.lifeDamagerId
    else delete state.burstEventLifeDamagerId
    // バーストのカードの色と種別を渡す（【装甲】などの効果耐性はバースト効果にも効く。BURST.md §7）。色は magicEffectiveColors を通す（BS15_PLAN.md §7.3）。
    // 対話では出来事の対象（ライフを減らしたスピリットなど）を渡さない：渡すと、対象を選ぶ効果がそれを選択済みの対象として扱う
    const target = state.interactiveTargets ? d.destroyedCardId : (d.destroyedCardId ?? d.targetInstanceId)
    // thenPay との合算（Q22650）の元になる、バースト効果そのもので引いた枚数を effectDrawnByUse で数えるための id。
    // 最外のバーストは id を先に決めて resumeEffectId へ置き、burstFinish フレームへ載せて運ぶ。
    // 入れ子のバースト（reveal からの発動など）は effectId を共有するので、id は載せず drawBaseline の差分を使う
    const burstEffectId = state.currentEffectSource === undefined ? randomId() : undefined
    if (burstEffectId !== undefined) state.resumeEffectId = burstEffectId
    // マジックのバースト効果の発揮を countsBurst:true の発生源に記録する（解決中に召喚された発生源は数えないよう解決前に記録。Q1911・Q3029・Q3030）
    if (!blocked && !conditionFailed && isMagicCard(card, "revealed", state, d.pid)) recordMagicBurstUsed(state, d.pid)
    state.resumeEffectDefId = effect.id
    const prevHold = state.holdDerivedFor
    if (burstEffectId !== undefined) state.holdDerivedFor = burstEffectId
    try {
        resolveAction(state, d.pid, null, stampKaihouAsPlacedKeyword(actionToRun, effect.keyword), target, magicEffectiveColors(state, d.pid, card, true), card.type, undefined, undefined, d.cardId, undefined, true, undefined, undefined, undefined, undefined, undefined, treatOwnLifeAs)
    } finally {
        if (prevHold !== undefined) state.holdDerivedFor = prevHold
        else delete state.holdDerivedFor
    }
    let presentedHand: PresentedHandCard[] | undefined
    let settleEffectId: string | undefined
    if (burstEffectId !== undefined) {
        if (!state.pendingChoice && !hasPendingFramesOfEffect(state, burstEffectId)) {
            presentedHand = settleEffectExit(state, d.pid, burstEffectId, {
                presentHand: () => presentBurstActivatedHandCards(state, d.pid, card),
            })
        } else {
            settleEffectId = burstEffectId
        }
    }
    continueBurstActivation(state, {
        kind: "burstFinish",
        stage: "finish",
        pid: d.pid,
        cardId: d.cardId,
        actionType: baseAction.type,
        ...(effect.thenPay !== undefined && !blocked && !d.stayInTrash ? { thenPay: effect.thenPay } : {}),
        ...(effect.returnSelfToHandAfter && !d.stayInTrash ? { toHand: true as const } : {}),
        origin: { route: "declared", origin: d.origin },
        ...(d.cardOwnerPid !== undefined ? { cardOwnerPid: d.cardOwnerPid } : {}),
        ...(d.stayInTrash ? { stayInTrash: true as const } : {}),
        ...((d.origin === "uHand" || d.origin === "hand") && conditionFailed ? { conditionFailed: true as const } : {}),
        drawBaseline,
        ...(burstEffectId !== undefined ? { burstEffectId } : {}),
        ...(settleEffectId !== undefined ? { settleEffectId } : {}),
        ...(presentedHand !== undefined ? { presentedHand } : {}),
        before: [...before],
        trashBefore,
    })
}

// オープンしたバーストのカードを、バーストとして発動させる（reveal の dest:"activateBurst"。BS16-X01）。
// 後始末（finishBurstActivation）がバーストエリアのカードを前提にするので、いったんエリアに戻してから解決する
// ignoreCondition：バースト条件を無視する発動（BS18）。発動の原因になった出来事は起きていないので、
// 出来事の情報を読む効果（破壊されたスピリットの色・コスト、ライフを減らしたスピリット）は読む先を消して不発にする
// 戻り値 false＝相手の「バーストを発動できない」で発動できなかった（バースト条件を無視してもカード自身の条件は残る。2026-10-23 ユーザー確認）
// negateChecked：BS21-052 の無効化を断られた後の呼び直し
export function activateBurstCard(state: GameState, owner: PlayerId, cardId: string, origin: BurstOrigin, ignoreCondition = false, negateChecked = false, via?: "kido", targetAll?: true, viaSourceType?: CardType, treatOwnLifeAs?: number, burstTrackId?: string, suppressionId?: string, unpreventableByOpponent?: true): boolean {
    const player = state.players[owner]
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
    if (!effect) {
        player.trashCards.push(cardId)
        removeBurstEffectSuppression(state, suppressionId)
        return true
    }
    if (onlyUsableDenial(state, owner, cardId)) return false
    if ((ignoreCondition && burstActivationBlocked(state, owner, cardId, origin, effect.event)) || burstFeeUnpayable(state, owner, cardId, origin)) return false
    noteCoverage(effect, "burst")
    // 無効化を断られた後の呼び直しと、セットしている札の発動では、札は既にエリアにある
    if (!negateChecked && origin !== "set") occupyBurstForActivation(player, cardId)
    else {
        player.burst = cardId
        player.burstSet = true
    }
    if (!negateChecked && negateBurstActivation(state, owner, cardId, { kind: "card", origin, ignoreCondition, ...(via !== undefined ? { via } : {}), ...(viaSourceType !== undefined ? { viaSourceType } : {}), ...(targetAll ? { targetAll: true as const } : {}), ...(treatOwnLifeAs !== undefined ? { treatOwnLifeAs } : {}), ...(burstTrackId !== undefined ? { burstTrackId } : {}), ...(suppressionId !== undefined ? { suppressionId } : {}), ...(unpreventableByOpponent ? { unpreventableByOpponent: true as const } : {}) })) return true
    payBurstActivationFee(state, owner, cardId, origin)
    announceBurstActivation(state, owner, cardId)
    const blocked = burstEffectBlocked(state, owner, cardId)
    if (ignoreCondition) {
        delete state.burstEventCost
        delete state.burstEventColors
        delete state.burstEventLifeDamagerId
    }
    // destroyedMinBp は破壊の出来事が無い経路（ignoreCondition・reveal）では満たせないので不発。
    // ignoreCondition が無視するのは発動の条件（【バースト：〜】の中。Q450）だけで、「〜のとき」は効果の解決時に見る（CONFIRMED_RULES 2026-10-22）
    const conditionMet = burstConditionMet(state, owner, effect.condition, card.type, undefined, treatOwnLifeAs) && effect.destroyedMinBp === undefined
    const baseAction: EffectAction = conditionMet && !blocked ? markPayConfirmed(effect.action) : { type: "noop" }
    const prepared = targetAll ? applyKidoTargetAll(baseAction) : baseAction
    const kidoStamped = via === "kido" ? stampKidoBurst(prepared) : prepared
    const actionToRun = withBurstPreEffects(state, owner, withEffectTax(state, owner, "burst", cardId, withBurstActivatedFromHand(withBurstDestroyed(withBurstActivatedVia(withBurstSummonSourceType(withLifeReducedCount(kidoStamped, 0), undefined), via), undefined), origin === "uHand" || origin === "hand")))
    const before = fieldInstanceIdsOf(state, owner)
    const trashBefore = [...player.trashCards] // 発動開始時点のトラッシュ（BSC15-003）
    // thenPay との合算（Q22650）の元になる、バースト効果の解決前に引いた枚数の通算
    const drawBaseline = state.drawCount?.[owner] ?? 0
    // thenPay との合算（Q22650）の元になる、バースト効果そのもので引いた枚数を effectDrawnByUse で数えるための id。
    // 最外のバーストは id を先に決めて resumeEffectId へ置き、burstFinish フレームへ載せて運ぶ。
    // 入れ子のバースト（reveal からの発動など）は effectId を共有するので、id は載せず drawBaseline の差分を使う
    const burstEffectId = state.currentEffectSource === undefined ? randomId() : undefined
    if (burstEffectId !== undefined) state.resumeEffectId = burstEffectId
    const colorless = !blocked && effect.colorlessWhenVia !== undefined && via === effect.colorlessWhenVia
    if (!blocked && conditionMet && isMagicCard(card, "revealed", state, owner)) recordMagicBurstUsed(state, owner)
    state.resumeEffectDefId = effect.id
    const prevHold = state.holdDerivedFor
    if (burstEffectId !== undefined) state.holdDerivedFor = burstEffectId
    try {
        resolveAction(state, owner, null, stampKaihouAsPlacedKeyword(actionToRun, effect.keyword), undefined, colorless ? [] : magicEffectiveColors(state, owner, card, true), card.type, undefined, undefined, cardId, undefined, true, undefined, undefined, undefined, undefined, undefined, treatOwnLifeAs, undefined, burstTrackId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, unpreventableByOpponent)
    } finally {
        if (prevHold !== undefined) state.holdDerivedFor = prevHold
        else delete state.holdDerivedFor
    }
    let presentedHand: PresentedHandCard[] | undefined
    let settleEffectId: string | undefined
    const targetSettleId = burstEffectId ?? (suppressionId !== undefined ? state.currentEffectSource?.effectId : undefined)
    if (targetSettleId !== undefined) {
        if (!state.pendingChoice && !hasPendingFramesOfEffect(state, targetSettleId)) {
            presentedHand = settleEffectExit(state, owner, targetSettleId, {
                presentHand: () => presentBurstActivatedHandCards(state, owner, card),
            })
        } else {
            settleEffectId = targetSettleId
        }
    }
    continueBurstActivation(state, {
        kind: "burstFinish",
        stage: "finish",
        pid: owner,
        cardId,
        actionType: baseAction.type,
        origin: { route: "direct", origin },
        ...(effect.thenPay !== undefined && !blocked ? { thenPay: effect.thenPay } : {}),
        ...(colorless ? { colorless: true as const } : {}),
        ...(effect.returnSelfToHandAfter ? { toHand: true as const } : {}),
        ...(via !== undefined ? { via } : {}),
        ...(viaSourceType !== undefined ? { viaSourceType } : {}),
        drawBaseline,
        ...(burstEffectId !== undefined ? { burstEffectId } : {}),
        ...(settleEffectId !== undefined ? { settleEffectId } : {}),
        ...(presentedHand !== undefined ? { presentedHand } : {}),
        ...(suppressionId !== undefined ? { suppressionId } : {}),
        before: [...before],
        trashBefore,
    })
    return true
}

// kind:"burst" の condition 判定（docs/design/BURST.md）。未指定なら常に満たす
export function burstConditionMet(
    state: GameState,
    pid: PlayerId,
    condition: Extract<EffectDef, { kind: "burst" }>["condition"],
    // バーストのカードの種類（「2体と数える」重みの発生源種別の限定に使う。F25）
    burstCardType: CardType,
    // 破壊後バーストのときだけ渡る（破壊されたメンバーごとの色・コスト・系統・カード名）
    members?: BurstDestroyedMember[],
    // 発動したバーストの解決中だけ自分のライフをこの値として扱う（BS34-006-1）
    treatOwnLifeAs?: number,
): boolean {
    if (condition === undefined) return true
    const player = state.players[pid]
    if ("ownLifeAtMost" in condition) return (treatOwnLifeAs ?? player.life) <= condition.ownLifeAtMost
    if ("ownNexusAtLeast" in condition) return countNexusesWeighted(state, pid, undefined, burstCardType) >= condition.ownNexusAtLeast
    if ("grandwalkers" in condition) return matchingGrandwalkers(state, pid, condition.grandwalkers).length > 0
    if ("ownTrashColorCountAtLeast" in condition) {
        const { color, count } = condition.ownTrashColorCountAtLeast
        return player.trashCards.filter((id) => getCard(id).colors.includes(color)).length >= count
    }
    if ("ownTrashCardTypeCountAtLeast" in condition) {
        const { cardType, count } = condition.ownTrashCardTypeCountAtLeast
        return player.trashCards.filter((id) => cardIsType(state, pid, getCard(id), cardType, "trash")).length >= count
    }
    // BS15-017エンプレス・ヨウクィーン：自分の手札が5枚以上のとき
    if ("ownHandAtLeast" in condition) return player.hand.length >= condition.ownHandAtLeast
    // BS15-026軍師鳥ショカツリョー：自分と相手のフィールドに疲労状態のスピリットが合計でこれ以上いるとき
    if ("bothFieldsRestedSpiritsAtLeast" in condition) {
        const restedCount = (p: typeof player) => countedSpirits(p).filter((s) => s.isRested).length
        return restedCount(player) + restedCount(state.players[opponentOf(pid)]) >= condition.bothFieldsRestedSpiritsAtLeast
    }
    // BS15共通器：BS15-043ショーグンペンタン「自分の黄のスピリットが3体以上いるとき」
    if ("ownColorCountAtLeast" in condition) {
        const { color, count } = condition.ownColorCountAtLeast
        return countedSpirits(player).filter((s) => instHasColor(s, color)).length >= count
    }
    // BS15共通器：BS15-053コジロンド・ゴレム「自分のフィールドに【粉砕】/【大粉砕】を持つスピリットが1体以上いるとき」
    if ("ownFieldHasKeywordAny" in condition) {
        return countedSpirits(player).some((s) => condition.ownFieldHasKeywordAny.some((k) => spiritHasKeyword(state, pid, s, k)))
    }
    // BS15共通器：BS15-083秘剣燕返「相手の手札が5枚以上のとき」
    if ("opponentHandAtLeast" in condition) {
        return state.players[opponentOf(pid)].hand.length >= condition.opponentHandAtLeast
    }
    // BS16共通器：このバースト発動時に破壊された（同時破壊なら全メンバーの）色にこの色が含まれるか
    if ("burstDestroyedColor" in condition) {
        // 条件の評価は burstEventColors を積む前なので、破壊メンバーが渡っていればそちらから読む
        const c = condition.burstDestroyedColor
        return members !== undefined ? members.some((m) => m.colors.includes(c)) : (state.burstEventColors ?? []).includes(c)
    }
    if ("burstDestroyed" in condition) {
        return matchesBurstDestroyed(condition.burstDestroyed, members)
    }
    // 器BS16：発生源の持ち主のフィールドに指定系統（配列＝OR）のスピリットがcount体以上いるか
    // （BS16-005ゴエモン・シーフ・ドラゴン：「系統：「覇皇」/「雄将」を持つ自分のスピリットがいるとき」）
    if ("ownFamilyCountAtLeast" in condition) {
        const { family, count } = condition.ownFamilyCountAtLeast
        // F25：条件の数え方にも「2体と数える」重みを通す（発生源はバーストのカードの種類で限る）
        return countSpiritsWeighted(state, pid, pid, (s) => matchesFamilyFilter(state, pid, s, family), burstCardType) >= count
    }
    // ownFamilyCountAtLeastの相手版（BS16-027：「系統：『覇皇』/『雄将』を持つ相手のスピリットがいるとき」）
    if ("opponentFamilyCountAtLeast" in condition) {
        const { family, count } = condition.opponentFamilyCountAtLeast
        return countSpiritsWeighted(state, pid, opponentOf(pid), (s) => matchesFamilyFilter(state, opponentOf(pid), s, family), burstCardType) >= count
    }
    // フィールド（スピリット・ネクサス・合体中のブレイヴの上）＋リザーブ＋トラッシュのコアの合計。
    // ライフは含まない（効果文が挙げている3つのゾーンだけ。BS14-X03）
    if ("ownCoresTotalAtLeast" in condition) return ownCoresTotal(state, pid) >= condition.ownCoresTotalAtLeast
    const _exhaustive: never = condition
    return unknownCondition("burst", _exhaustive)
}
