// 「コストを支払わずに」の召喚でも、相手の転召の祭壇などが課す余分のコストは払う
// （公式Q&A Q3657/Q3718/Q3753、2026-10-15 ユーザー確認）。通常の召喚の余分は effectiveCost に入っている。
// 支払い元はリザーブとフィールドのコア。対話中は効果のコストと同じ effectCostPay の待ちで聞き、非対話は summonPayPlan で払う
import { summonSurcharge } from "../../../shared/cost"
import { summonBurstDiscardTollDenial, summonBurstDiscardTollOwner, summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import type { SummonSuppressionContext } from "../../../shared/rules/summonSuppression"
import type { CardData, Color, CostPayDecline, EffectAction, GameState, PlayerId } from "../type"
import { payAutoPlan } from "./EffectModules"
import { discardBurstOf } from "./actions/drawDiscard"
import { summonPayPlan } from "./summonCores"
import { getCard, log, suspend } from "./GameState"
import { normalReserveOf } from "./soulCore"
import { fieldCoresSpendable } from "./actions/moveCardsCandidates"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"

// batch＝1つの効果で複数体を同時に召喚している（召喚は1回なので余分も1回）。単発の召喚は毎回払う。
// 払い済みの印は複数体を召喚する効果の1枚目（moveCards）と handleAction の末尾で消す。
// ponytail: 選択待ちを挟まずに1回の操作の中で「複数体を召喚する効果」が2つ続くと、オープン／summon{from:"hand"} の側は印を消さないので2つ目の余分が無料になる。起きたら効果の開始時に印を消す
export function surchargeOwed(state: GameState, pid: PlayerId, cardData: CardData, batch: boolean, effectSummon: boolean, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): number {
    const n = summonSurcharge(state, pid, cardData, effectSummon, effectSourceColors, suppCtx)
    return n > 0 && batch && state.summonSurchargePaid === pid ? 0 : n
}

// 余分に加えて、続けて置くコア（extraNeeded）も賄えるか。余分が無いときは従来どおりリザーブだけで見る
export function canPayFreeSummonSurcharge(state: GameState, pid: PlayerId, cardData: CardData, extraNeeded: number, batch: boolean, reserveOnly: boolean, sourceKeep: SourceCoreKeep | undefined, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): boolean {
    // ボイドの通行料（BS22-012）はリザーブから先に引かれるものとして、残りで余分と置くコアを賄えるかを見る
    const toll = summonVoidToll(state, cardData, pid, suppCtx)
    if (toll === 0) return canPayFreeSummonSurchargeBase(state, pid, cardData, extraNeeded, batch, reserveOnly, sourceKeep, effectSourceColors, suppCtx)
    const player = state.players[pid]
    if (!voidTollPayable(state, pid, toll)) return false
    player.reserve -= toll
    try {
        return canPayFreeSummonSurchargeBase(state, pid, cardData, extraNeeded, batch, reserveOnly, sourceKeep, effectSourceColors, suppCtx)
    } finally {
        player.reserve += toll
    }
}

// 召喚するカードに掛かるボイドの通行料を払う（リザーブから引くだけ。トラッシュには数えない）。払えなければ何もせず false。
// コストを払う経路（payCost 系）は、コストの支払いの前にこれを呼ぶ。無償の経路は payFreeSummonSurchargeKeeping が内側で呼ぶ
export function payVoidToll(state: GameState, pid: PlayerId, cardData: CardData, suppCtx: SummonSuppressionContext | undefined): boolean {
    const toll = summonVoidToll(state, cardData, pid, suppCtx)
    if (toll === 0) return true
    const player = state.players[pid]
    if (!voidTollPayable(state, pid, toll)) return false
    player.reserve -= toll
    log(state, `${player.name}は召喚のためにリザーブのコア${toll}個をボイドに置いた。`)
    return true
}

function canPayFreeSummonSurchargeBase(state: GameState, pid: PlayerId, cardData: CardData, extraNeeded: number, batch: boolean, reserveOnly: boolean, sourceKeep: SourceCoreKeep | undefined, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): boolean {
    return summonPayPlan(state, pid, surchargeOwed(state, pid, cardData, batch, true, effectSourceColors, suppCtx) + extraNeeded, reserveOnly, false, sourceKeep, extraNeeded) !== null
}

// 余分を払い、置くコア（maintain）のうちフィールドのコアで賄えた数と、
// リザーブの[ソウルコア]を維持コアに回すかどうかを返す（呼び出し側はリザーブから
// maintain - placedFromField - (soulMaintain ? 1 : 0) を引き、soulMaintain なら
// 召喚した個体へ placeSoulCoreOnSummoned で置く。payAutoPlan と同じ約束）。
// 払えないときは何も動かさず null
export function payFreeSummonSurchargeKeeping(state: GameState, pid: PlayerId, cardData: CardData, batch: boolean, maintain: number, reserveOnly: boolean, sourceKeep: SourceCoreKeep | undefined, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): { placedFromField: number; soulMaintain: boolean } | null {
    const toll = summonVoidToll(state, cardData, pid, suppCtx)
    if (toll === 0) return payFreeSummonSurchargeBase(state, pid, cardData, batch, maintain, reserveOnly, sourceKeep, effectSourceColors, suppCtx)
    if (!payVoidToll(state, pid, cardData, suppCtx)) return null
    const placed = payFreeSummonSurchargeBase(state, pid, cardData, batch, maintain, reserveOnly, sourceKeep, effectSourceColors, suppCtx)
    if (placed === null) state.players[pid].reserve += toll
    return placed
}

function payFreeSummonSurchargeBase(state: GameState, pid: PlayerId, cardData: CardData, batch: boolean, maintain: number, reserveOnly: boolean, sourceKeep: SourceCoreKeep | undefined, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): { placedFromField: number; soulMaintain: boolean } | null {
    const n = surchargeOwed(state, pid, cardData, batch, true, effectSourceColors, suppCtx)
    if (n === 0 && normalReserveOf(state.players[pid]) >= maintain) return { placedFromField: 0, soulMaintain: false }
    const plan = summonPayPlan(state, pid, n + maintain, reserveOnly, false, sourceKeep, maintain)
    if (plan === null) return null
    const paid = payAutoPlan(state, pid, n, maintain, plan)
    if (n === 0) return paid
    if (batch) state.summonSurchargePaid = pid
    log(state, `${state.players[pid].name}：${cardData.name}の召喚に${n}コスト余分に支払った。`)
    return paid
}

// 払えたら true（置くコアは考えない。余分が無い・同じ召喚で払済みも true）。払えないときは何も動かさず false
export function payFreeSummonSurcharge(state: GameState, pid: PlayerId, cardData: CardData, batch: boolean, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): boolean {
    return payFreeSummonSurchargeKeeping(state, pid, cardData, batch, 0, false, undefined, effectSourceColors, suppCtx) !== null
}

// 対話中で支払い元を選べる場面なら、コストの支払い待ち（effectCostPay）を立てて true を返す。
// resume は払ったあとに解決する続き。立てる条件は効果のコストの支払い（pay.ts）と同じ。
// 後で置くコア（keep）も支払い元から選べる（フィールドから選んだぶんはリザーブ経由で置く。choice.ts）
export interface CostPayOptions {
    surcharge?: true
    reserveOnly?: boolean | undefined
    sourceKeep?: SourceCoreKeep | undefined
    // 断れる支払い待ちの「やめる」の文言（#1118）。省略＝断れない（強制召喚の余分など、COST_MODEL §14）
    declineLabel?: string
    decline?: CostPayDecline | undefined
    announceBurstMagicEffect?: { pid: PlayerId; cardId: string; timing: "main" | "flash" } | undefined
}

export function askCostPay(state: GameState, pid: PlayerId, need: number, keep: number, prompt: string, sourceCardId: string, resume: EffectAction, opts: CostPayOptions = {}): boolean {
    if (need <= 0 || !state.interactiveTargets) return false
    const player = state.players[pid]
    const soulSelectable = player.soulCore != null && player.soulCore.zone !== "trash" && player.soulCore.zone !== "removed"
    if (!(soulSelectable || fieldCoresSpendable(state, pid).length > 0 || normalReserveOf(player) < need + keep)) return false
    suspend(state, {
        pid,
        kind: "option",
        candidates: [],
        prompt,
        options: ["支払う"],
        optional: opts.declineLabel !== undefined,
        ...(opts.declineLabel !== undefined ? { skipLabel: opts.declineLabel } : {}),
        action: resume,
        selfInstanceId: null,
        effectCostPay: {
            pid,
            need,
            sourceCardId,
            keep,
            ...(opts.surcharge ? { surcharge: true as const } : {}),
            ...(opts.reserveOnly ? { reserveOnly: true as const } : {}),
            ...(opts.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
            ...(opts.decline ? { decline: opts.decline } : {}),
            ...(opts.announceBurstMagicEffect ? { announceBurstMagicEffect: opts.announceBurstMagicEffect } : {}),
        },
    })
    return true
}

// 無償召喚の余分の支払い待ち。resume には余分を払い済みとして扱う続きを渡す。
// declinable は任意の召喚／配置のときだけ（強制召喚は余分があっても断れない。COST_MODEL §14）
export function askSurchargePay(state: GameState, pid: PlayerId, cardData: CardData, batch: boolean, keep: number, resume: EffectAction, opts: { declinable?: boolean; reserveOnly?: boolean; sourceKeep?: SourceCoreKeep | undefined; effectSourceColors: readonly Color[]; summonSuppression: SummonSuppressionContext | undefined }): boolean {
    const n = surchargeOwed(state, pid, cardData, batch, true, opts.effectSourceColors, opts.summonSuppression)
    return n > 0 && askCostPay(state, pid, n, keep, `${cardData.name}の召喚に${n}コスト余分に支払ってください`, cardData.cardId, resume, {
        surcharge: true,
        reserveOnly: opts.reserveOnly,
        sourceKeep: opts.sourceKeep,
        ...(opts.declinable ? { declineLabel: cardData.type === "nexus" ? "配置しない" : "召喚しない" } : {}),
    })
}

// F51-15（BS51-034）：相手がトラッシュからスピリットカードを召喚するとき、召喚する側のバースト1つを破棄する通行料。
// 破棄できなければ false（召喚不成立）。掛かっていなければ true
export function paySummonBurstDiscardToll(
    state: GameState,
    pid: PlayerId,
    cardData: CardData,
    from: "trash",
    suppCtx: SummonSuppressionContext | undefined,
): boolean {
    const ownerPid = summonBurstDiscardTollOwner(state, cardData, pid, from, suppCtx)
    if (ownerPid === null) return true
    if (summonBurstDiscardTollDenial(state, cardData, pid, from, suppCtx) !== null) return false
    discardBurstOf(state, pid, "召喚の条件", ownerPid)
    return state.players[pid].burst === null
}
