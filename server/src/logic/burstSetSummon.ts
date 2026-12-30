// セットしているカード自身の「自分の◯◯がアタックしたとき、Nコスト支払って召喚できる」
// （kind:"burstSetSummonOnAttack"。SD46-005-1、Q17014〜Q17016）。
// 宣言はアタック時効果の解決順を決める前に持ち主だけへ聞く（Q17015）。
// 「使う」と宣言して初めてオープンし、断ればカード名・番号は相手に見せない
// （バースト発動確認 confirmBurstActivation と同じ秘匿。sourceCardId は渡さない）。
// 宣言した1件はアタック時効果の列に並び、解決順はターンプレイヤーが決める。
// 宣言の機会はアタック宣言時に1回だけなので、解決中に新しくセットした同名は
// 同じアタックでは召喚できない（Q17016）。列の集め直し（#1090）には出さない
import { matchesTarget } from "../../../shared/rules"
import { braveCombineCandidates } from "../../../shared/summon"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectDef, EffectPay, GameState, PendingChoice, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard, log, summonMinCores, suspend } from "./GameState"
import { summonPayPlan } from "./summonCores"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { summonDenial } from "./summonGate"
import { resolveAction } from "./EffectModules"

type BurstSetSummonEffect = Extract<EffectDef, { kind: "burstSetSummonOnAttack" }>

function payPhrase(pay: EffectPay): string {
    if (pay === "free") return "コストを支払わずに"
    if (pay === "cost" || pay === "fieldCoresOnly") return "コストを支払って"
    if ("fixed" in pay) return `${pay.fixed}コスト支払って`
    if ("as" in pay) return `コスト${pay.as}として`
    return "コストを支払って"
}

// いま宣言できるか。払えない・系統が合わない・召喚が禁じられているときは候補にしない
// （確認を出すとセットしているカードが分かるため、何も出さない）
export function burstSetSummonCandidate(
    state: GameState,
    pid: PlayerId,
    attacker: CardInstance,
): { cardId: string; effect: BurstSetSummonEffect } | null {
    const cardId = state.players[pid].burst
    if (cardId === null) return null
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is BurstSetSummonEffect => e.kind === "burstSetSummonOnAttack")
    if (!effect) return null
    if (!matchesTarget(state, pid, attacker, effect.attackerFilter)) return null
    if (summonDenial(state, { pid, cardId, from: "burst", cause: "effect", mayCombine: true, ...(isEffectPayPaid(effect.pay) ? { paid: true as const } : {}) }) !== null) return null
    const minMaintain = card.type === "brave" && braveCombineCandidates(state, pid, cardId).length > 0 ? 0 : summonMinCores(state, pid, card)
    if (!isEffectPayPaid(effect.pay)) {
        return canPayFreeSummonSurcharge(state, pid, card, minMaintain, true, false, undefined, card.colors, undefined) ? { cardId, effect } : null
    }
    const { cost } = resolveEffectPay(state, pid, card, effect.pay, { fromHand: false, effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined })
    const toll = summonVoidToll(state, card, pid, undefined)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + minMaintain + toll, false, false, undefined, minMaintain) !== null ? { cardId, effect } : null
}

// 「使う」宣言でオープンする。ここから先はカード名・番号を相手に見せてよい
export function declareBurstSetSummon(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    const effect = getCard(cardId).effects.find((e) => e.id === effectId)
    if (effect) noteCoverage(effect, "burstSetSummonOnAttack")
    state.players[pid].burstRevealedCardId = cardId
    log(state, `${state.players[pid].name}はセットしていた${getCard(cardId).name}をオープンし、召喚する効果を使うことを宣言した。`)
}

export type BurstSetSummonOffer =
    | { kind: "none" }
    | { kind: "declared"; cardId: string; effectId: string }
    | { kind: "asked"; cardId: string; effectId: string }

// アタック宣言直後・アタック時効果の列を集める前に、持ち主だけへ宣言を聞く。
// 対話モードでは選択待ちを立てて返し、答えは choice.ts が attackDeclared フレームへ載せる。
// 非対話では自動で宣言する（バースト・手札無償召喚と同じ）
export function offerBurstSetSummon(state: GameState, pid: PlayerId, attacker: CardInstance, coAttackers: readonly CardInstance[] = []): BurstSetSummonOffer {
    let candidate = burstSetSummonCandidate(state, pid, attacker)
    for (const co of coAttackers) {
        if (candidate !== null) break
        candidate = burstSetSummonCandidate(state, pid, co)
    }
    if (candidate === null) return { kind: "none" }
    const { cardId, effect } = candidate
    if (!state.interactiveTargets) {
        declareBurstSetSummon(state, pid, cardId, effect.id)
        return { kind: "declared", cardId, effectId: effect.id }
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${getCard(cardId).name}：セットしているこのカードを${payPhrase(effect.pay)}召喚する効果を使いますか？`,
        candidates: [],
        options: ["使う", "使わない"],
        optional: false,
        action: { type: "noop" },
        selfInstanceId: null,
    })
    const pending = state.pendingChoice as PendingChoice | null
    if (pending) pending.burstSetSummon = { pid, cardId, effectId: effect.id }
    return { kind: "asked", cardId, effectId: effect.id }
}

// 宣言済みの1件をアタック時効果の列へ並べる項目
export function burstSetSummonItem(state: GameState, pid: PlayerId, cardId: string, effectId: string): CollectedTrigger {
    const effect = getCard(cardId).effects.find((e): e is BurstSetSummonEffect => e.kind === "burstSetSummonOnAttack" && e.id === effectId)
    return {
        key: `burstSetSummon:${pid}:${cardId}`,
        label: `${getCard(cardId).name}（セット中からの${effect ? payPhrase(effect.pay) : ""}召喚）`,
        frame: {
            kind: "action",
            selfInstanceId: null,
            actorPid: pid,
            action: { type: "resolveBurstSetSummon", pid, cardId, effectId },
        },
        run: () => resolveBurstSetSummon(state, pid, cardId, effectId),
    }
}

// 列で順番が来たら召喚する。宣言後にセット中カードが替わっていたら不発
// （バースト効果は発揮しない。Q17014。then は召喚に成功したときだけ）
export function resolveBurstSetSummon(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (state.winner || state.pendingChoice) return
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is BurstSetSummonEffect => e.kind === "burstSetSummonOnAttack" && e.id === effectId)
    if (!effect) return
    if (state.players[pid].burst !== cardId) {
        log(state, `${card.name}はセットされていないため、召喚できなかった。`)
        return
    }
    // 召喚本体は summon{from:"burst"} に寄せる。pay で固定額を接続し、
    // burstSetEffect で「バースト効果による召喚」ではないことを明示する
    resolveAction(
        state,
        pid,
        null,
        {
            type: "summon",
            from: "burst",
            pay: effect.pay,
            burstSetEffect: true,
            ...(effect.then !== undefined ? { then: effect.then } : {}),
        },
        undefined,
        card.colors,
        card.type,
        undefined,
        undefined,
        cardId,
    )
}

export const resolveBurstSetSummonHandler: ActionHandler<"resolveBurstSetSummon"> = (ctx, action) => {
    resolveBurstSetSummon(ctx.state, action.pid, action.cardId, action.effectId)
}
