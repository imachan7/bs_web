// 召喚の支払い計画（通常の支払い／summonPrelude 妨害後の選び直し済み支払い）を1か所で組み立てる
import type { CardData, GameState, PaySource, PlayerId } from "../type"
import { onSummonMovesReserveSoulCore, summonSoulCoreDiscount } from "../../../shared/cost"
import { summonOppReservePayAmount } from "../../../shared/rules/oppReservePay"
import { log, opponentOf, placedCoresForSummon, summonLevelCostBonus, summonLv1Lock } from "./GameState"
import { summonHandDiscardPayAmount } from "./RuleValidator"
import { normalReserveOf, reserveSoulCoreMustBePlaced, soulCoreInReserve } from "./soulCore"
import { checkMillSummonPayable, paySummonWithMillFallback } from "./summonMillCost"
import type { SummonPreludeResolution } from "./summonPrelude"

export type SummonPayPlan = {
    maintain: number
    discardPaid: number
    discardIds: string[]
    paidWithSoulCore: boolean
    soulDiscount: number
    oppPaid: number
    millPay: ReturnType<typeof checkMillSummonPayable> & { ok: true }
    soulFromFieldToMaintain: boolean
    repaid?: NonNullable<SummonPreludeResolution["repaid"]>
}

export type SummonPayPlanInput = {
    card: CardData
    handIndex: number
    cost: number
    isSoulSoku: boolean
    soulSokuFromReserve: boolean
    level: number | undefined
    braveTargetInstanceId: string | undefined
    placeSoulCoreFromReserve: boolean | undefined
    paySoulCoreFromReserve: boolean | undefined
    cores: number | undefined
    paySources: PaySource[] | undefined
    discardHandIndices: number[] | undefined
    oppReserveCores: number | undefined
    millDeckCount: number | undefined
    repaid: SummonPreludeResolution["repaid"]
}

export function planSummonPayment(
    state: GameState,
    pid: PlayerId,
    input: SummonPayPlanInput,
): { ok: false } | ({ ok: true } & SummonPayPlan) {
    const {
        card,
        handIndex,
        cost,
        isSoulSoku,
        soulSokuFromReserve,
        level,
        braveTargetInstanceId,
        placeSoulCoreFromReserve,
        paySoulCoreFromReserve,
        cores,
        paySources,
        discardHandIndices,
        oppReserveCores,
        millDeckCount,
        repaid,
    } = input
    const player = state.players[pid]

    // 選び直して支払い済み（summonPrelude が防がれ、askSummonCores 等で支払い終わった後の再開）
    if (repaid !== undefined) {
        return {
            ok: true,
            maintain: repaid.placeCores,
            discardPaid: 0,
            discardIds: [],
            paidWithSoulCore: isSoulSoku || repaid.paidWithSoulCore === true,
            soulDiscount: 0,
            oppPaid: 0,
            millPay: { ok: true, fallbackPlan: null },
            soulFromFieldToMaintain: false,
            repaid,
        }
    }

    // いつもの支払い
    // レベル指定があればそのレベルぶんのコアを置いて召喚する（省略時はLv1）。
    // ダイレクトブレイヴは維持コアを置かない（合体状態のLv1が0コア。それがこの召喚の利点そのもの。BRAVE.md §5.2）。
    // 《真界放》マーカー付き＋placeSoulCoreFromReserve は「[ソウルコア]1個のみ」のwaiver配置（placedCoresForSummon）
    const maintain = placedCoresForSummon(card, level, {
        braveTarget: braveTargetInstanceId !== undefined,
        placeSoulCoreFromReserve,
        cores,
        levelCostBonus: summonLevelCostBonus(state, pid, card),
        lv1Lock: summonLv1Lock(state, pid, card),
    })

    // コアで足りない分の召喚コストを手札破棄で支払う（枚数は validateSummon と同じ関数で出す）
    const discardPaid = summonHandDiscardPayAmount(state, pid, cost, maintain, paySources, discardHandIndices)
    // 破棄する手札を、**召喚するカードを抜く前に**確定させる（抜くとインデックスがずれるため）。
    // プレイヤーが選んでいればその指定を、選んでいなければ手札の末尾から（自動払いのフォールバック）
    const discardIds =
        discardPaid === 0
            ? []
            : discardHandIndices !== undefined
              ? discardHandIndices.slice(0, discardPaid).map((i) => player.hand[i]!)
              : player.hand.filter((_, i) => i !== handIndex).slice(-discardPaid)

    const soulSokuBase = isSoulSoku ? 1 : 0
    const paidWithSoulCore =
        isSoulSoku ||
        paySoulCoreFromReserve === true ||
        paySources?.some((src) => src.includeSoulCore === true) === true
    const soulDiscount = !isSoulSoku
        ? summonSoulCoreDiscount(state, pid, card, cost - discardPaid, paidWithSoulCore)
        : 0
    const reserveSoulUsed = soulSokuFromReserve || paySoulCoreFromReserve === true || placeSoulCoreFromReserve === true
    const oppPaid = summonOppReservePayAmount(
        state,
        pid,
        card,
        Math.max(0, cost - discardPaid - soulDiscount),
        maintain,
        paySources,
        reserveSoulUsed,
        oppReserveCores,
    )
    const millPay = checkMillSummonPayable(
        state,
        pid,
        card,
        millDeckCount,
        soulSokuBase + cost - discardPaid - soulDiscount - oppPaid + maintain,
        paySources,
        reserveSoulUsed,
        maintain,
    )
    if (!millPay.ok) return { ok: false }

    const soulFromFieldToMaintain = paySources?.some((s) => s.soulCoreToMaintain === true) === true
    return {
        ok: true,
        maintain,
        discardPaid,
        discardIds,
        paidWithSoulCore,
        soulDiscount,
        oppPaid,
        millPay,
        soulFromFieldToMaintain,
    }
}

export function executeSummonCorePay(
    state: GameState,
    pid: PlayerId,
    plan: SummonPayPlan,
    cost: number,
    isSoulSoku: boolean,
    soulSokuBase: number,
    soulSokuFromReserve: boolean,
    paySources: PaySource[] | undefined,
    paySoulCoreFromReserve: boolean | undefined,
): { placedFromField: number; millFallbackSoulMaintain: boolean; soulTrashed: boolean } {
    const player = state.players[pid]
    if (plan.oppPaid > 0) {
        const opp = state.players[opponentOf(pid)]
        opp.reserve -= plan.oppPaid
        opp.trashCores += plan.oppPaid
        log(state, `${player.name}は召喚コストのうち${plan.oppPaid}を相手のリザーブのコアから支払い、相手のトラッシュに置いた。`)
    }
    if (plan.repaid !== undefined) {
        return {
            placedFromField: 0,
            millFallbackSoulMaintain: false,
            soulTrashed: isSoulSoku || plan.repaid.paidWithSoulCore === true,
        }
    }
    const res = paySummonWithMillFallback(
        state,
        pid,
        soulSokuBase + cost - plan.discardPaid - plan.soulDiscount - plan.oppPaid,
        plan.maintain,
        paySources,
        soulSokuFromReserve || paySoulCoreFromReserve,
        plan.millPay.fallbackPlan,
    )
    return {
        placedFromField: res.placedFromField,
        millFallbackSoulMaintain: res.soulMaintain,
        soulTrashed: res.soulTrashed,
    }
}

export function decideSummonSoulMaintain(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    plan: SummonPayPlan,
    placedFromField: number,
    millFallbackSoulMaintain: boolean,
    isSoulSoku: boolean,
    paySources: PaySource[] | undefined,
    placeSoulCoreFromReserve: boolean | undefined,
    paySoulCoreFromReserve: boolean | undefined,
): { placeSoulOnSummon: boolean; reserveDelta: number } {
    const player = state.players[pid]
    // [ソウルコア]を維持コアとして置く（2026-10-06）。リザーブの[ソウルコア]（placeSoulCoreFromReserve）でも、
    // フィールドの[ソウルコア]を維持コアに使う指定（soulCoreToMaintain。payCost が一旦リザーブへ移している）でも、
    // placeSoulCoreOnSummoned で新しい個体へ置く（soulFromFieldToMaintain は planSummonPayment で算出済み）
    let placeSoulOnSummon: boolean
    if (plan.repaid !== undefined) {
        placeSoulOnSummon =
            (plan.repaid.placeSoulCore === true || (!isSoulSoku && normalReserveOf(player) < plan.maintain)) &&
            plan.maintain >= 1 &&
            soulCoreInReserve(player)
    } else {
        // 自動の支払い（paySources 指定なし）では維持コアにソウルコアを優先して回す（SOULCORE.md §2）。
        // placeSoulCoreFromReserve: false は「使わない」の明示なので自動配置しない（#1715）。
        // ただし召喚時効果がリザーブのソウルコアを動かすカード（【封印】『召喚時』）では、
        // 先に持ち去ると効果が不発になるので自動では回さない（#1731。明示で置く選択は残る。
        // 通常コアで維持コアを賄えないときは従来どおり回す）
        const autoPlaceSoul =
            paySources === undefined &&
            placeSoulCoreFromReserve === undefined &&
            paySoulCoreFromReserve !== true &&
            !isSoulSoku &&
            !(onSummonMovesReserveSoulCore(card) && normalReserveOf(player) >= plan.maintain - placedFromField)
        placeSoulOnSummon =
            millFallbackSoulMaintain ||
            reserveSoulCoreMustBePlaced(player, plan.maintain - placedFromField) ||
            ((placeSoulCoreFromReserve === true || plan.soulFromFieldToMaintain || autoPlaceSoul) &&
                plan.maintain >= 1 &&
                soulCoreInReserve(player))
    }
    // -1調整（リザーブから[ソウルコア]ぶんを引く）はリザーブ由来のときだけ。フィールド由来は placedFromField に既に含まれ、payCost がリザーブへ移し済みなので引かない
    const reserveDelta = plan.maintain - placedFromField - (placeSoulOnSummon && !plan.soulFromFieldToMaintain ? 1 : 0)
    return { placeSoulOnSummon, reserveDelta }
}
