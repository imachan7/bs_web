// 「コストを支払って、このマジックの効果を発揮する」の支払いと解決。バーストの thenPay（2026-11-11 の報告）と、
// プロボケイションの相手のメインステップ終了時の使用（#513）が使う。
// 断りのない「コストを支払う」なので、リザーブだけでなくスピリットのコアからも払える（COST_MODEL §12）
import type { CostPayDecline, EffectAction, GameState, PlayerId } from "../../type"
import { getCard, log } from "../GameState"
import { costPayPlan, payAutoPlan, resolveAction } from "../EffectModules"
import { askCostPay } from "../summonSurcharge"
import { announceBurstMagicEffect } from "../keywords/burstMagicEffect"
import { markPayConfirmed } from "../actions/pay"
import { magicEffectiveColors } from "../../../../shared/cost"
import { magicEntryCaptureOf } from "../../../../shared/rules"
import { askMagicEntryChoice } from "./entryChoice"
import { randomId } from "../../../../shared/randomId"

export function canPayMagicCost(state: GameState, pid: PlayerId, cost: number): boolean {
    return costPayPlan(state, pid, cost, undefined, false) !== null
}

// 払えるときだけ払って action を解決する。対話ではどのコアから払うかを聞く（effectCostPay）
// drawnSeed：バースト→thenPay の合算（Q22650）。バースト効果そのもので pid が引いた枚数。
// thenPay の効果を解決する前に、その効果の effectId と引いた枚数を effectDrawnByUse へ種として置く
// （バースト側の記録は burstFinish が読んで消し済み）。種は thenPay の効果の分だけ置き、他の効果の記録は残す。
// 種の鍵は、これから呼ぶ resolveAction が実際に使う effectId に合わせる：
// ・外側の解決中（無償分岐の対話経路で burstMagicFreeOrThenPay アクションの中から呼ばれたとき）は
//   その解決の effectId を引き継ぐので、resumeEffectId は立てずにそれを鍵にする
//   （askCostPay の待ちでは suspend が同じ id を pending.effectId へ写すので、再開時も一致する）。
// ・外側の解決が無いときは新しい id を立てて resumeEffectId へ置き、resolveAction に使わせる。
// askCostPay の待ちをまたいでも state に置いてあるので残る。0枚のときは種を置かない
// usedVia：使用経路（バーストの thenPay は "burst"）。resolveMagic を通らないので state.magicUsedVia には載らない。
// resolveAction の ctx に載せて運び、支払い待ち（effectCostPay）を挟むときは pendingChoice.effectSource に写して再開時に渡し直す（BS29-078。F11）
export interface PayThenResolveOptions {
    drawnSeed?: number | undefined
    usedVia?: string
    colorless?: true
    decline?: CostPayDecline // 支払い待ちを断ったときの後始末（#1118。手札から出したマジックを戻す等）
    announceBurstMagicEffect?: { pid: PlayerId; cardId: string; timing: "main" | "flash" } // 発揮通知は払えた時点で出す
}

export function payMagicCostThenResolve(state: GameState, pid: PlayerId, cardId: string, cost: number, action: EffectAction, opts: PayThenResolveOptions = {}): void {
    const { drawnSeed, usedVia } = opts
    const card = getCard(cardId)
    const plan = costPayPlan(state, pid, cost, undefined, false)
    if (plan === null) {
        log(state, `${card.name}：コストを支払えないため発揮しなかった。`)
        return
    }
    const colors = opts.colorless ? [] : magicEffectiveColors(state, pid, card)
    // 使用を決めた時点の効果エントリを捕捉して action に載せる（BS32-X05-1。
    // 支払い待ち・支払いで付与元が場を離れても使った時点の効果で解決する）。
    // 同じタイミングに自身と付与の両方があるときは、支払いの前にどちらで使うかを聞く（#1213）
    let captured = action
    if (action.type === "useMagicCard" && action.magicEntries === undefined) {
        const capture = magicEntryCaptureOf(card, state, pid, action.timing)
        if (askMagicEntryChoice(state, pid, card, capture, {
            kind: "payThenResolve",
            cardId,
            cost,
            action,
            ...(opts.drawnSeed !== undefined ? { drawnSeed: opts.drawnSeed } : {}),
            ...(opts.usedVia !== undefined ? { usedVia: opts.usedVia } : {}),
            ...(opts.colorless ? { colorless: true as const } : {}),
            ...(opts.decline !== undefined ? { decline: opts.decline } : {}),
            ...(opts.announceBurstMagicEffect !== undefined ? { announceBurstMagicEffect: opts.announceBurstMagicEffect } : {}),
        })) return
        captured = { ...action, magicEntries: capture.entries }
    }
    const run = markPayConfirmed(captured)
    let seedEffectId: string | undefined
    if (drawnSeed !== undefined && drawnSeed > 0) {
        seedEffectId = state.currentEffectSource?.effectId ?? randomId()
        if (state.currentEffectSource === undefined) state.resumeEffectId = seedEffectId
        const byEffect = (state.effectDrawnByUse ??= { drawnByEffect: {} }).drawnByEffect
        byEffect[seedEffectId] = { [pid]: drawnSeed }
    }
    const decline: CostPayDecline = { ...opts.decline, ...(seedEffectId !== undefined ? { drawnSeedEffectId: seedEffectId } : {}) }
    if (askCostPay(state, pid, cost, 0, `${card.name}：コスト${String(cost)}を支払ってください`, cardId, run, {
        declineLabel: "発動しない",
        decline,
        announceBurstMagicEffect: opts.announceBurstMagicEffect,
    })) {
        state.pendingChoice!.sourceCardId = cardId
        state.pendingChoice!.effectSource = { type: "magic", colors, ...(usedVia !== undefined ? { usedVia } : {}) }
        return
    }
    payAutoPlan(state, pid, cost, 0, plan)
    if (opts.announceBurstMagicEffect) announceBurstMagicEffect(state, opts.announceBurstMagicEffect.pid, opts.announceBurstMagicEffect.cardId, opts.announceBurstMagicEffect.timing)
    log(state, `${state.players[pid].name}は${card.name}のコスト${String(cost)}を支払った。`)
    // 自動支払いでソウルコアを使ったら、その事実を効果へ運ぶ（対話支払い choice.ts と同じ。BS32-072-2）
    resolveAction(state, pid, null, run, undefined, colors, "magic", undefined, undefined, cardId, undefined, undefined, undefined, usedVia, plan.soulFromReserve)
}
