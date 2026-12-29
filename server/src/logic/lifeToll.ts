// globalConstraint "lifeToll"（BS42-003・BS42-009・SD40-001）のサーバー側支払い・確認待ち
import type { CardData, CardInstance, EffectAction, GameAction, GameState, PlayerId } from "../type"
import {
    lifeTollRequirementsForSummon,
    lifeTollRequirementsForSummonEffect,
    lifeTollTotalCount,
    type LifeTollRequirement,
} from "../../../shared/rules/lifeToll"
import { normalLifeOf, takeLifeCores } from "./lifeCores"
import { recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { getCard, log, pushResumeFrames, suspend } from "./GameState"

export const LIFE_TOLL_OPT_PAY = "ボイドに置く"
export const LIFE_TOLL_OPT_SKIP = "置かない"

// ライフの通常コア合計 count 個をボイドに置き、ライフ0敗北判定・ライフ減少時誘発/バーストを処理する。
// 支払い後に敗北確定（winner が立った）または通常ライフ不足なら false を返す
export function payLifeTolls(state: GameState, pid: PlayerId, reqs: readonly LifeTollRequirement[]): boolean {
    const total = lifeTollTotalCount(reqs)
    if (total === 0) return true
    if (normalLifeOf(state, pid) < total) return false
    const { taken } = takeLifeCores(state, pid, total, "void")
    if (taken < total) return false
    log(state, `${state.players[pid].name}はライフのコア${taken}個をボイドに置いた。`)
    recordLifeLoss(state, pid, taken, null, "effect")
    const zero = settleLifeZero(state, pid)
    if (zero === "lost" || state.winner) return false
    // 掛かっている lifeToll すべてが noBurst:true のときだけ自分のライフ減少後バーストを封じる
    const allNoBurst = reqs.every((r) => r.noBurst)
    fireLifeLostTriggers(
        state,
        pid,
        {
            lifeReduced: taken,
            lifeLossCause: { pid, kind: "cost", sourceInst: null },
            ...(allNoBurst ? { lifeLossByNoOwnBurst: true as const } : {}),
        },
        "ownFirst",
    )
    return !state.winner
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
    if (normalLifeOf(state, ownerPid) < total) {
        log(state, `${getCard(inst.cardId).name}：ライフのコアが足りないため${isNexus ? "配置時" : "召喚時"}効果は発揮されなかった。`)
        return "blocked"
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid: ownerPid,
            kind: "option",
            prompt: `${getCard(inst.cardId).name}の${isNexus ? "配置時" : "召喚時"}効果を発揮するため、ライフのコア${total}個をボイドに置きますか？`,
            candidates: [],
            options: [LIFE_TOLL_OPT_PAY, LIFE_TOLL_OPT_SKIP],
            optional: false,
            action: resumeAction,
            selfInstanceId: inst.instanceId,
        })
        return "suspended"
    }
    const ok = payLifeTolls(state, ownerPid, reqs)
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
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}を召喚するため、ライフのコア${total}個をボイドに置きますか？`,
        candidates: [],
        options: [LIFE_TOLL_OPT_PAY, LIFE_TOLL_OPT_SKIP],
        optional: false,
        action: { type: "noop" },
        selfInstanceId: null,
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
        if (chosenOption === LIFE_TOLL_OPT_PAY) return "proceed"
        log(state, `${card.name}：ライフのコアをボイドに置かなかったため召喚しなかった。`)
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
    if (normalLifeOf(state, pid) < total) return "decline"
    if (!state.interactiveTargets) return "proceed"
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${card.name}を召喚するため、ライフのコア${total}個をボイドに置きますか？`,
        candidates: [],
        options: [LIFE_TOLL_OPT_PAY, LIFE_TOLL_OPT_SKIP],
        optional: false,
        action: buildResume("asked"),
        selfInstanceId,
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
    if (!payLifeTolls(state, pid, reqs)) return false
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
