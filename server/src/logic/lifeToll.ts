// globalConstraint "lifeToll"（BS42-003・BS42-009・SD40-001・BS48-085・BS53-002）のサーバー側支払い・確認待ち
import type { CardData, CardInstance, EffectAction, GameAction, GameState, PlayerId } from "../type"
import {
    lifeTollCanPay,
    lifeTollCountsByDest,
    lifeTollRequirementsForSummon,
    lifeTollRequirementsForSummonEffect,
    lifeTollTotalCount,
    type LifeTollRequirement,
} from "../../../shared/rules/lifeToll"
import { takeLifeCores } from "./lifeCores"
import { recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { getCard, log, pushResumeFrames, suspend } from "./GameState"
import { burstStopEffectsBlocked } from "../../../shared/rules/burstStop"

export const LIFE_TOLL_OPT_PAY = "ボイドに置く"
export const LIFE_TOLL_OPT_PAY_TRASH = "トラッシュに置く"
export const LIFE_TOLL_OPT_PAY_MIXED = "ライフから置く"
export const LIFE_TOLL_OPT_SKIP = "置かない"

export function isLifeTollPayOption(option: string | undefined): boolean {
    return option === LIFE_TOLL_OPT_PAY || option === LIFE_TOLL_OPT_PAY_TRASH || option === LIFE_TOLL_OPT_PAY_MIXED
}

function lifeTollPromptLabels(reqs: readonly LifeTollRequirement[]): { destLabel: string; payOption: string } {
    const { voidTotal, trashTotal } = lifeTollCountsByDest(reqs)
    if (voidTotal > 0 && trashTotal > 0) return { destLabel: "ボイド/トラッシュ", payOption: LIFE_TOLL_OPT_PAY_MIXED }
    if (trashTotal > 0) return { destLabel: "トラッシュ", payOption: LIFE_TOLL_OPT_PAY_TRASH }
    return { destLabel: "ボイド", payOption: LIFE_TOLL_OPT_PAY }
}

// ライフのコアをそれぞれの dest（ボイド／トラッシュ）に置き、ライフ0敗北判定・ライフ減少時誘発/バーストを処理する。
// 支払い後に敗北確定（winner が立った）またはライフ不足なら false を返す
// losses："now"＝減った後の誘発・バーストをその場で解決する（効果の発揮前に払うとき。呼び出し側が中断に対応する）
//        "afterSummon"＝召喚の支払いの途中なので、召喚が終わってから解決する（途中で選択待ちを立てると、コストの支払いや場に出す処理が後から進む）
export function payLifeTolls(state: GameState, pid: PlayerId, reqs: readonly LifeTollRequirement[], losses: "now" | "afterSummon"): boolean {
    const { voidTotal, trashTotal, total } = lifeTollCountsByDest(reqs)
    if (total === 0) return true
    if (!lifeTollCanPay(state, pid, reqs)) return false
    let taken = 0
    if (voidTotal > 0) {
        const res = takeLifeCores(state, pid, voidTotal, "void")
        if (res.taken < voidTotal) return false
        taken += res.taken
        log(state, `${state.players[pid].name}はライフのコア${res.taken}個をボイドに置いた。`)
    }
    if (trashTotal > 0) {
        const res = takeLifeCores(state, pid, trashTotal, "trash")
        if (res.taken < trashTotal) return false
        state.players[pid].trashCores += res.taken
        taken += res.taken
        log(state, `${state.players[pid].name}はライフのコア${res.taken}個をトラッシュに置いた。`)
    }
    recordLifeLoss(state, pid, taken, null, "effect")
    const zero = settleLifeZero(state, pid)
    if (zero === "lost" || state.winner) return false
    // 掛かっている lifeToll すべてが noActivation なら自分のライフ減少後バースト発動不可。
    // そうでなく、すべてが何らかのバースト抑止を持ち noEffect を含むなら発動可・効果発揮不可（Q8294）
    const allNoActivation = reqs.every((r) => r.burstBlock === "noActivation")
    const allBlocked = reqs.every((r) => r.burstBlock === "noActivation" || r.burstBlock === "noEffect")
    const anyNoEffect = reqs.some((r) => r.burstBlock === "noEffect")
    const burst = burstStopEffectsBlocked(state)
        ? null
        : allNoActivation
          ? "noActivation"
          : allBlocked && anyNoEffect
            ? "noEffect"
            : null
    // 対話では必ず支払いの確認を通るので、答えの後に再開の列が流れる。いちばん後ろに置き、召喚時効果などの続きより後に解決する
    if (losses === "afterSummon" && state.interactiveTargets) {
        state.resumeStack.push({ kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "lifeTollLostInternal", lifeReduced: taken, burst } })
    } else {
        fireLifeTollLost(state, pid, taken, burst)
    }
    return !state.winner
}

// 払ったライフが減った後の誘発・バースト
export function fireLifeTollLost(state: GameState, pid: PlayerId, lifeReduced: number, burst: "noActivation" | "noEffect" | null): void {
    fireLifeLostTriggers(
        state,
        pid,
        {
            lifeReduced,
            lifeLossCause: { pid, kind: "cost", sourceInst: null },
            ...(burst === "noActivation" ? { lifeLossByNoOwnBurst: true as const } : burst === "noEffect" ? { burstEffectDeniedFor: "both" as const } : {}),
        },
        "ownFirst",
    )
}

// 『召喚時』/『配置時』効果の発揮前ゲート。
// - "proceed": lifeToll なし、または非対話で支払い済み（そのまま発揮してよい）
// - "blocked": ライフ不足または支払い後の敗北で発揮しない
// - "suspended": 対話確認または支払い後の派生選択待ちで中断した（resumeAction で再開）
export function checkSummonEffectLifeToll(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    isNexus: boolean,
    resumeAction: EffectAction,
): "proceed" | "blocked" | "suspended" {
    const reqs = lifeTollRequirementsForSummonEffect(state, ownerPid, inst, isNexus)
    const total = lifeTollTotalCount(reqs)
    if (total === 0) return "proceed"
    if (!lifeTollCanPay(state, ownerPid, reqs)) {
        log(state, `${getCard(inst.cardId).name}：ライフのコアが足りないため${isNexus ? "配置時" : "召喚時"}効果は発揮されなかった。`)
        return "blocked"
    }
    if (state.interactiveTargets) {
        const { destLabel, payOption } = lifeTollPromptLabels(reqs)
        suspend(state, {
            pid: ownerPid,
            kind: "option",
            prompt: `${getCard(inst.cardId).name}の${isNexus ? "配置時" : "召喚時"}効果を発揮するため、ライフのコア${total}個を${destLabel}に置きますか？`,
            candidates: [],
            options: [payOption, LIFE_TOLL_OPT_SKIP],
            optional: false,
            action: resumeAction,
            selfInstanceId: inst.instanceId,
            sourceCardId: reqs[0]!.sourceCardId,
            effectDefId: reqs[0]!.effectDefId,
        })
        return "suspended"
    }
    const ok = payLifeTolls(state, ownerPid, reqs, "now")
    if (!ok) return "blocked"
    if (state.pendingChoice) {
        // 支払いに伴うバースト確認等で中断したら、解決後に召喚時/配置時効果を再開する
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: ownerPid, action: resumeAction }])
        return "suspended"
    }
    return "proceed"
}

// プレイヤーの通常召喚（doSummon / doSummonFromTrash）の確認待ち。
// 対話ありでまだ確認していないときは確認を出し true を返す。
// 非対話または確認済み（lifeTollPaid: true）なら false を返し、呼び出し側で paySummonLifeToll を呼ぶ
export function askPlayerSummonLifeToll(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: "hand" | "tegamoto" | "trash",
    resume: Extract<GameAction, { type: "summon" | "summonFromTrash" }>,
): boolean {
    if (resume.lifeTollPaid === true) return false
    const reqs = lifeTollRequirementsForSummon(state, pid, card.cardId, { from, cause: "normal" })
    const total = lifeTollTotalCount(reqs)
    if (total === 0) return false
    if (!state.interactiveTargets) return false
    const { destLabel, payOption } = lifeTollPromptLabels(reqs)
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}を召喚するため、ライフのコア${total}個を${destLabel}に置きますか？`,
        candidates: [],
        options: [payOption, LIFE_TOLL_OPT_SKIP],
        optional: false,
        action: { type: "noop" },
        selfInstanceId: null,
        sourceCardId: reqs[0]!.sourceCardId,
        effectDefId: reqs[0]!.effectDefId,
        summonLifeTollConfirm: { resume },
    })
    return true
}

// 効果による召喚の確認待ち（1枚につき）。
// - "proceed": lifeToll なし、または支払い承諾済み（非対話含む）
// - "decline": 辞退またはライフ不足（このカードの召喚をスキップ）
// - "suspended": 対話確認で中断
export function askEffectSummonLifeTollChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: string,
    buildResume: (choice: "asked" | "paid") => EffectAction,
    selfInstanceId: string | null,
    prevChoice: "asked" | "paid" | undefined,
    chosenOption?: string,
): "proceed" | "decline" | "suspended" {
    if (prevChoice === "paid") return "proceed"
    if (prevChoice === "asked") {
        if (isLifeTollPayOption(chosenOption)) return "proceed"
        log(state, `${card.name}：ライフのコアを置かなかったため召喚しなかった。`)
        return "decline"
    }
    const reqs = lifeTollRequirementsForSummon(state, pid, card.cardId, {
        from,
        cause: "effect",
        effectSource: state.currentEffectSource,
        paidSourceIds: state.summonBatch !== undefined ? state.summonBatchLifeTollPaid : undefined,
    })
    const total = lifeTollTotalCount(reqs)
    if (total === 0) return "proceed"
    if (!lifeTollCanPay(state, pid, reqs)) return "decline"
    if (!state.interactiveTargets) return "proceed"
    const { destLabel, payOption } = lifeTollPromptLabels(reqs)
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}を召喚するため、ライフのコア${total}個を${destLabel}に置きますか？`,
        candidates: [],
        options: [payOption, LIFE_TOLL_OPT_SKIP],
        optional: false,
        action: buildResume("asked"),
        selfInstanceId,
        sourceCardId: reqs[0]!.sourceCardId,
        effectDefId: reqs[0]!.effectDefId,
    })
    return "suspended"
}

// 召喚成立直前に呼ぶライフ支払い。支払い後に敗北したら false を返す
export function paySummonLifeToll(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    opts: { from: string; cause: "normal" | "effect" },
): boolean {
    const reqs = lifeTollRequirementsForSummon(state, pid, cardId, {
        from: opts.from,
        cause: opts.cause,
        effectSource: opts.cause === "effect" ? state.currentEffectSource : undefined,
        paidSourceIds: state.summonBatch !== undefined ? state.summonBatchLifeTollPaid : undefined,
    })
    if (reqs.length === 0) return true
    if (!payLifeTolls(state, pid, reqs, "afterSummon")) return false
    if (state.summonBatch !== undefined) {
        const onceIds = reqs.filter((r) => r.perCard === false).map((r) => r.sourceInstanceId)
        if (onceIds.length > 0) {
            state.summonBatchLifeTollPaid = [...(state.summonBatchLifeTollPaid ?? []), ...onceIds]
        }
    }
    return true
}

// 通常召喚（doSummon）のライフ代価確認と支払い。続行できるときだけ true を返す
export function proceedNormalSummonLifeToll(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: "hand" | "tegamoto",
    resumeAction: Extract<GameAction, { type: "summon" }> | undefined,
    substituteInstanceId: string | undefined,
    preludeResolution: { repaid?: unknown } | undefined,
): boolean {
    if (resumeAction !== undefined && substituteInstanceId === undefined && preludeResolution === undefined) {
        if (askPlayerSummonLifeToll(state, pid, card, from, resumeAction)) return false
    }
    if (preludeResolution?.repaid === undefined) {
        if (!paySummonLifeToll(state, pid, card.cardId, { from, cause: "normal" })) return false
    }
    return true
}
