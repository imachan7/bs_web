// バーストエリアからの召喚とバーストのセット
import { placeNexusOnField } from "../nexusZone"
import { createSummoned } from "../summonInstance"
import { requestActivationConfirm } from "../targeting"
import type { ActionCtx, ActionHandler } from "./types"
import { isSummonableCardType } from "../../../../shared/summon"
import { placeSummonedOnField } from "../summonPlacement"
import { askSummonMillCount } from "../summonMillCost"
import { normalReserveOf, placeSoulCoreOnSummoned } from "../soulCore"
import type { EffectAction } from "../../type"
import { burstTenshoTargets, hasBurstTensho } from "../keywords/tensho"
import { createInstance, getCard, log, summonMinCores, pushResumeFrames, pushSameEffectContinuation } from "../GameState"
import { askBraveCombineChoice, braveChoiceHostId, resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { attachBrave, payAutoPlan, recordBp, findSpiritAny, fireNexusDeployed, fireSummonSequence, placeBurst, requestChoice, resolveAction, resolveTensho, tryInteractiveCardChoice, requestCardChoice } from "../EffectModules"
import { matchesPick } from "./revealAction"
import { effectiveCost } from "../../../../shared/cost"
import { summonVoidToll } from "../../../../shared/rules/summonToll"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, payVoidToll, surchargeOwed } from "../summonSurcharge"
import { askSummonCores, summonPayPlan } from "../summonCores"
import { isEffectPayPaid, resolveEffectPay } from "../../../../shared/rules/effectPay"
import { braveCombineCandidates } from "../../../../shared/summon"
import { placeDenial, summonDenial } from "../summonGate"
import { askEffectUltimateSummonTollChoice, payEffectUltimateSummonToll, resolveAskedEffectUltimateSummonTollChoice } from "../effectUltimateSummonToll"
import { askEffectSummonLifeTollChoice, paySummonLifeToll } from "../lifeToll"
import { ownBurstDiscardBlocked, timedPlayerRules } from "../../../../shared/rules"
import { currentRecordScope, recordMoved, recordTargets } from "../record"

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
export const setBurstFromHandHandler: ActionHandler<"setBurstFromHand"> = (ctx, action) => {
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
