// 相手のバーストの発動を、自分のスピリットを破壊する（BS21-052）または裏向きの手元を除外する（BS49-019-2）ことで無効／破棄する（kind:"burstActivationNegate"）。
// 聞くのは発動の経路を問わずバースト効果の解決前。無効／破棄したバーストは効果もフラッシュ効果も解決せずトラッシュへ置く
import { noteCoverage } from "../../../shared/coverage"
import { effectiveBp, effectSources } from "../../../shared/rules"
import { ownBurstDiscardBlocked } from "../../../shared/rules/constraints"
import { entryActive } from "../../../shared/rules/effectStop"
import { handCardImmuneFor } from "../../../shared/rules/handImmunity"
import { isBurstSetDiscardImmune } from "../../../shared/rules/level"
import type { BurstOrigin, CardInstance, EffectDef, PendingChoice, GameState, PlayerId } from "../type"
import { currentLevel, getCard, log, opponentOf, suspend } from "./GameState"
import { destroySpirit } from "./removal"
import { queueHandReduced } from "./fieldEventTriggers"
import { notifyTrashGained } from "./rebirth"
import { activateBurstCard, burstCardIgnoresEffects, declareBurst, fireDiscardedBurstCheck, removeBurstEffectSuppression } from "./keywords/burst"
import { chosenExhaustPayer, findMagicNegateSource, magicNegateOptions, payMagicNegate } from "./magic/negate"
import { costPayPlan } from "../../../shared/rules/coreGate"
import { handCardBanned } from "../../../shared/rules/constraints"
import { summonDenial } from "../../../shared/rules/summonGate"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { summonFreeFromHandIndex } from "./summon"
import type { ActionHandler } from "./actions/types"

type NegateInfo = NonNullable<PendingChoice["burstNegate"]>

function burstOriginOf(resume: NegateInfo["resume"]): BurstOrigin {
    if (resume.kind === "card") return resume.origin
    if (resume.kind === "declare") return resume.record.origin
    return resume.original.burstActivate?.origin ?? "set"
}

// F49-9（BS49-019-2）：発動を宣言されたバーストを相手の効果で破棄できるか（Q7778〜Q7781）。
// 破棄できないバースト（トラッシュ発動・耐性持ち・破棄不可）には裏向き手元除外の支払いもできない
function canDiscardActivatedBurst(state: GameState, burstPid: PlayerId, cardId: string, origin: BurstOrigin, discarderPid: PlayerId): boolean {
    const holder = state.players[burstPid]
    if (origin === "trash") return false
    if (origin === "set") {
        if (holder.burst !== cardId) return false
        if (burstCardIgnoresEffects(state, burstPid, cardId, discarderPid)) return false
        if (isBurstSetDiscardImmune(state, burstPid, cardId)) return false
        if (ownBurstDiscardBlocked(state, burstPid)) return false
        return true
    }
    if (origin === "hand" || origin === "uHand") {
        if (!holder.hand.includes(cardId)) return false
        if (handCardImmuneFor(state, burstPid, cardId, "spirit")) return false
        return true
    }
    return false
}

// 無効にできる発生源と、破壊するスピリットの候補。無ければ null（払えないなら聞かない：COST_MODEL §10）
function findBurstNegate(state: GameState, burstPid: PlayerId, burstCardId: string): { pid: PlayerId; effect: Extract<EffectDef, { kind: "burstActivationNegate"; destroyFamily: string }>; candidates: CardInstance[] } | null {
    // 「発動を無効にする」はバーストに掛かる効果なので、効果を受けないバーストには効かない（Q7012・Q7167）
    const pid = opponentOf(burstPid)
    if (burstCardIgnoresEffects(state, burstPid, burstCardId, pid)) return null
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "burstActivationNegate" || effect.destroyFamily === undefined) continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            const candidates = state.players[pid].field.spirits.filter((s) => getCard(s.cardId).family.includes(effect.destroyFamily))
            if (candidates.length === 0) continue
            return { pid, effect, candidates }
        }
    }
    return null
}

// F49-9（BS49-019-2）：裏向き手元N枚の除外で発動宣言バーストを破棄できる発生源を探す
function findBurstDiscardByFaceDown(
    state: GameState,
    burstPid: PlayerId,
    burstCardId: string,
    origin: BurstOrigin,
): { pid: PlayerId; source: CardInstance; effect: Extract<EffectDef, { kind: "burstActivationNegate"; excludeOwnTegamotoFaceDown: number }> } | null {
    const pid = opponentOf(burstPid)
    if (!canDiscardActivatedBurst(state, burstPid, burstCardId, origin, pid)) return null
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "burstActivationNegate" || effect.excludeOwnTegamotoFaceDown === undefined) continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (state.players[pid].tegamotoFaceDown.length < effect.excludeOwnTegamotoFaceDown) continue
            return { pid, source, effect }
        }
    }
    return null
}

// FW1-24（SD51-X03）：手札から固定コストで召喚して宣言バーストを破棄できるカードを探す。
// 破棄できないバーストでも召喚と続きは解決するので（Q17115）、ここでは破棄可否を見ない。
// 払えない（固定コスト＋維持コア）・召喚できない状態では聞かない
function findBurstHandSummon(
    state: GameState,
    burstPid: PlayerId,
): { pid: PlayerId; cardId: string; effect: Extract<EffectDef, { kind: "burstActivationNegate"; pay: { fixed: number } }> } | null {
    const pid = opponentOf(burstPid)
    for (const cardId of state.players[pid].hand) {
        for (const effect of getCard(cardId).effects) {
            if (effect.kind !== "burstActivationNegate" || effect.pay === undefined) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (handCardBanned(state, pid, cardId) !== null) continue
            if (summonDenial(state, { pid, cardId, from: "hand", cause: "effect", paid: true })) continue
            const need = effect.pay.fixed + summonMinCores(state, pid, getCard(cardId))
            if (costPayPlan(state, pid, need) === null) continue
            return { pid, cardId, effect }
        }
    }
    return null
}

// 召喚を承諾した：固定コストでただちに召喚し、そうしたとき宣言バーストを破棄して then を解決する。
// 召喚の支払い選択で中断しても、then（破棄＋続き）は召喚手順の再開に載る
export function applyBurstHandSummon(state: GameState, pid: PlayerId, info: NegateInfo): boolean {
    const spec = info.handSummon
    if (spec === undefined) return false
    const found = findBurstHandSummon(state, info.burstPid)
    if (!found || found.pid !== pid || found.effect.id !== spec.effectId || found.cardId !== spec.cardId) return false
    const handIndex = state.players[pid].hand.indexOf(spec.cardId)
    if (handIndex === -1) return false
    noteCoverage(found.effect, "burstActivationNegate")
    const result = { discarded: false }
    summonFreeFromHandIndex(state, pid, getCard(spec.cardId).name, handIndex, undefined, {
        effectPay: found.effect.pay,
        then: {
            type: "sequence",
            actions: [
                { type: "discardDeclaredBurstInternal", burstPid: info.burstPid, cardId: info.cardId, origin: spec.origin, result },
                found.effect.then,
                { type: "resumeDeclaredBurstInternal", burstPid: info.burstPid, cardId: info.cardId, resume: info.resume, result },
            ],
        },
    })
    return true
}

// 召喚した直後：宣言されたそのバースト1つだけを破棄する（破棄できないバーストは破棄せず、
// 続きのコア配置のあとに発揮する。Q17115・Q17118）
export const discardDeclaredBurstInternalHandler: ActionHandler<"discardDeclaredBurstInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    if (canDiscardActivatedBurst(state, action.burstPid, action.cardId, action.origin, owner)) {
        action.result.discarded = true
        discardActivatedBurstCard(state, action.burstPid, action.cardId, action.origin)
    } else {
        log(state, `${getCard(action.cardId).name}のバーストは破棄できなかった。`)
    }
}

// 破棄できなかった宣言バーストを発揮する（確認済みとして再開する。choice.ts の断ったときと同じ続き）
export const resumeDeclaredBurstInternalHandler: ActionHandler<"resumeDeclaredBurstInternal"> = (ctx, action) => {
    const { state } = ctx
    if (action.result.discarded) {
        if (action.resume.kind === "card") removeBurstEffectSuppression(state, action.resume.suppressionId)
        return
    }
    const resume = action.resume
    switch (resume.kind) {
        case "card":
            activateBurstCard(state, action.burstPid, action.cardId, resume.origin, resume.ignoreCondition, true, resume.via, resume.targetAll, resume.viaSourceType, resume.treatOwnLifeAs, resume.burstTrackId, resume.suppressionId, resume.unpreventableByOpponent)
            return
        case "declare":
            declareBurst(state, resume.record)
            return
        case "confirm": {
            const pending = resume.original
            if (pending.burstActivate === undefined) return
            const { eventCostOptions, ...record } = pending.burstActivate
            const chosen = eventCostOptions?.[(pending.options ?? []).indexOf(resume.option)]
            declareBurst(state, chosen !== undefined ? { ...record, eventCost: chosen } : record)
            return
        }
        default: {
            const exhaustive: never = resume
            throw new Error(`resumeDeclaredBurstInternal: 想定外の resume: ${JSON.stringify(exhaustive)}`)
        }
    }
}

function discardActivatedBurstCard(state: GameState, burstPid: PlayerId, cardId: string, origin: BurstOrigin): void {
    const holder = state.players[burstPid]
    const wasSet = origin === "set" && holder.burst === cardId
    trashNegatedBurstCard(state, burstPid, cardId, origin)
    log(state, `${getCard(cardId).name}のバーストは破棄され、効果は発揮しなかった。`)
    // Q7780：相手によって破棄されたとき発動するバーストはトラッシュで発動する
    if (wasSet) fireDiscardedBurstCheck(state, burstPid, cardId)
}

function applyBurstDiscardByFaceDown(
    state: GameState,
    pid: PlayerId,
    indices: number[],
    info: NegateInfo,
    effect: Extract<EffectDef, { kind: "burstActivationNegate"; excludeOwnTegamotoFaceDown: number }>,
    origin: BurstOrigin,
): void {
    noteCoverage(effect, "burstActivationNegate")
    const player = state.players[pid]
    const sorted = [...indices].sort((a, b) => b - a)
    const excludedIds: string[] = []
    for (const idx of sorted) {
        const [removed] = player.tegamotoFaceDown.splice(idx, 1)
        if (removed !== undefined) {
            player.excludedCards.push(removed)
            excludedIds.push(removed)
        }
    }
    log(state, `${player.name}は裏向きの手元${excludedIds.length}枚（${excludedIds.map((id) => getCard(id).name).join("、")}）をゲームから除外した。`)
    discardActivatedBurstCard(state, info.burstPid, info.cardId, origin)
}

function suspendBurstDiscardFaceDownPick(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    info: NegateInfo,
    effectId: string,
    remaining: number,
    pickedIndices: number[],
    origin: BurstOrigin,
): void {
    const faceDown = state.players[pid].tegamotoFaceDown
    const available = faceDown
        .map((cardId, index) => ({ cardId, index }))
        .filter((e) => !pickedIndices.includes(e.index))
    const canCancel = pickedIndices.length === 0
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${getCard(source.cardId).name}：相手が${getCard(info.cardId).name}のバーストを発動しました。裏向きの手元から除外するカードを選んでください（あと${remaining}枚）`,
        candidates: [],
        options: available.map((e, i) => `${i + 1}. ${getCard(e.cardId).name}`),
        optionCards: available.map((e) => ({ cardId: e.cardId, zone: "tegamoto" as const })),
        optional: canCancel,
        action: { type: "noop" },
        selfInstanceId: source.instanceId,
        burstNegate: {
            ...info,
            excludeTegamotoFaceDown: { effectId, remaining, pickedIndices, origin },
        },
    })
}

export function applyBurstDiscardFaceDownChoice(state: GameState, pid: PlayerId, chosenOption: string | undefined, info: NegateInfo): boolean {
    const spec = info.excludeTegamotoFaceDown
    if (spec === undefined) return false
    if (chosenOption === undefined) return false
    const found = findBurstDiscardByFaceDown(state, info.burstPid, info.cardId, spec.origin)
    if (!found || found.pid !== pid || found.effect.id !== spec.effectId) return false
    const available = state.players[pid].tegamotoFaceDown
        .map((_, index) => index)
        .filter((index) => !spec.pickedIndices.includes(index))
    const n = Number(/^(\d+)\./.exec(chosenOption)?.[1] ?? "0")
    const pickedIndex = available[n - 1]
    if (pickedIndex === undefined) return false
    const nextPicked = [...spec.pickedIndices, pickedIndex]
    const nextRemaining = spec.remaining - 1
    if (nextRemaining > 0) {
        suspendBurstDiscardFaceDownPick(state, pid, found.source, { burstPid: info.burstPid, cardId: info.cardId, resume: info.resume }, spec.effectId, nextRemaining, nextPicked, spec.origin)
        return true
    }
    applyBurstDiscardByFaceDown(state, pid, nextPicked, info, found.effect, spec.origin)
    return true
}

function trashNegatedBurstCard(state: GameState, burstPid: PlayerId, cardId: string, origin?: BurstOrigin): void {
    const holder = state.players[burstPid]
    if (origin !== "hand" && origin !== "uHand" && holder.burst === cardId) {
        holder.burst = null
        holder.burstSet = false
        delete holder.burstRevealedCardId
        holder.trashCards.push(cardId)
        notifyTrashGained(state, burstPid, [cardId])
    } else if (origin !== "set") {
        // 【Uハンド】・手札から発動したバースト：宣言の前はまだ手札にあるので、手札から抜いてトラッシュへ置く（Q5970・Q5971・Q7781）
        // （スロットに同じカードが別コピーでセットされている場合は、スロット側には触れない）
        const index = holder.hand.indexOf(cardId)
        if (index !== -1) {
            holder.hand.splice(index, 1)
            holder.trashCards.push(cardId)
            notifyTrashGained(state, burstPid, [cardId])
            queueHandReduced(state, burstPid, 1)
        }
    }
}

// バーストが発動する全経路（発動確認の承認・非対話の自動発動・効果でめくった／条件を無視した発動）が、効果の解決とバーストカードの公開の前に呼ぶ。
// 無効にした・確認を出して中断したなら true（呼び出し側は発動の解決をしない）。
// 非対話（AI・テスト）は払えるなら自動で無効にする（BS21-052＝実効BPの最も低い1体、BS36-XX01＝magicNegate のコスト支払い）
export function negateBurstActivation(state: GameState, burstPid: PlayerId, cardId: string, resume: NegateInfo["resume"]): boolean {
    const found = findBurstNegate(state, burstPid, cardId)
    if (found) {
        if (!state.interactiveTargets) {
            const pick = found.candidates.reduce((min, s) => (effectiveBp(state, found.pid, s) < effectiveBp(state, found.pid, min) ? s : min))
            applyBurstNegate(state, found.pid, pick.instanceId, { burstPid, cardId, resume })
            return true
        }
        suspend(state, {
            pid: found.pid,
            kind: "target",
            prompt: `相手が${getCard(cardId).name}のバーストを発動しました。${found.candidates.length === 1 ? "" : "破壊するスピリットを選ぶと、"}異合のスピリット1体を破壊して発動を無効にしますか？`,
            candidates: found.candidates.map((s) => s.instanceId),
            optional: true,
            action: { type: "noop" },
            selfInstanceId: null,
            burstNegate: { burstPid, cardId, resume },
        })
        return true
    }
    const origin = burstOriginOf(resume)
    const faceDownDiscard = findBurstDiscardByFaceDown(state, burstPid, cardId, origin)
    if (faceDownDiscard) {
        const count = faceDownDiscard.effect.excludeOwnTegamotoFaceDown
        if (!state.interactiveTargets) {
            const len = state.players[faceDownDiscard.pid].tegamotoFaceDown.length
            const indices = Array.from({ length: count }, (_, i) => len - 1 - i)
            applyBurstDiscardByFaceDown(state, faceDownDiscard.pid, indices, { burstPid, cardId, resume }, faceDownDiscard.effect, origin)
            return true
        }
        suspendBurstDiscardFaceDownPick(state, faceDownDiscard.pid, faceDownDiscard.source, { burstPid, cardId, resume }, faceDownDiscard.effect.id, count, [], origin)
        return true
    }
    // FW1-24（SD51-X03）：手札から固定コストで召喚して宣言バーストを破棄する割り込み。
    // 破棄できないバーストでも召喚と続きは解決する（Q17115）ので、効果を受けないバーストの判定より前に聞く
    const handSummon = findBurstHandSummon(state, burstPid)
    if (handSummon) {
        const info: NegateInfo = {
            burstPid,
            cardId,
            resume,
            handSummon: { effectId: handSummon.effect.id, cardId: handSummon.cardId, origin },
        }
        if (!state.interactiveTargets) {
            applyBurstHandSummon(state, handSummon.pid, info)
            return true
        }
        suspend(state, {
            pid: handSummon.pid,
            kind: "option",
            prompt: `相手が${getCard(cardId).name}のバーストを発動しました。手札の${getCard(handSummon.cardId).name}を${handSummon.effect.pay.fixed}コスト支払って召喚し、そのバーストを破棄しますか？`,
            candidates: [],
            options: ["召喚する"],
            optionCards: [{ cardId: handSummon.cardId, zone: "hand" as const }],
            optional: true,
            confirm: true,
            action: { type: "noop" },
            selfInstanceId: null,
            burstNegate: info,
        })
        return true
    }
    if (burstCardIgnoresEffects(state, burstPid, cardId, opponentOf(burstPid))) return false
    const magicNegate = findMagicNegateSource(state, burstPid, getCard(cardId), { forBurst: true })
    if (!magicNegate || magicNegate.from !== "field") return false
    if (!state.interactiveTargets) {
        payMagicNegate(state, magicNegate, getCard(cardId))
        trashNegatedBurstCard(state, burstPid, cardId)
        if (resume.kind === "card") removeBurstEffectSuppression(state, resume.suppressionId)
        return true
    }
    suspend(state, {
        pid: magicNegate.pid,
        kind: "option",
        prompt: `${getCard(magicNegate.inst.cardId).name}：${getCard(cardId).name}のバースト効果を無効にしますか？`,
        candidates: [],
        options: magicNegateOptions(magicNegate),
        optional: true,
        confirm: true,
        action: { type: "noop" },
        selfInstanceId: magicNegate.inst.instanceId,
        burstNegate: { burstPid, cardId, resume, magicNegateSourceId: magicNegate.inst.instanceId },
    })
    return true
}

// magicNegate(alsoBurst:true) の確認で「無効にする」が選ばれたときの後処理。盤面変化で払えなくなっていたら false（呼び出し側が本来の発動を再開する）
export function applyMagicBurstNegateByChoice(state: GameState, info: NegateInfo, chosenOption?: string): boolean {
    const card = getCard(info.cardId)
    const found = findMagicNegateSource(state, info.burstPid, card, { forBurst: true })
    const exhaustPayer = found ? chosenExhaustPayer(found, chosenOption) : null
    if (!found || found.from !== "field" || found.inst.instanceId !== info.magicNegateSourceId || exhaustPayer === null) return false
    payMagicNegate(state, found, card, exhaustPayer)
    trashNegatedBurstCard(state, info.burstPid, info.cardId)
    if (info.resume.kind === "card") removeBurstEffectSuppression(state, info.resume.suppressionId)
    return true
}

// 破壊することを選んだ：スピリットを破壊し、バーストカードをトラッシュへ置く（発動の後始末や「バースト発動後」の誘発は起きない）
export function applyBurstNegate(state: GameState, pid: PlayerId, instanceId: string, info: NegateInfo): void {
    const found = findBurstNegate(state, info.burstPid, info.cardId)
    if (found) noteCoverage(found.effect, "burstActivationNegate")
    destroySpirit(state, pid, instanceId)
    trashNegatedBurstCard(state, info.burstPid, info.cardId)
    if (info.resume.kind === "card") removeBurstEffectSuppression(state, info.resume.suppressionId)
    log(state, `${getCard(info.cardId).name}のバーストの発動は無効になり、破棄された。`)
}
