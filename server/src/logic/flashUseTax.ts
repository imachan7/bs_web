// フラッシュ効果の代価を払う手順（G7-2。収集と可否は shared/rules/flashUseTax.ts）。
// 操作の欄は増やさず、払った後の盤面の写しで元の操作が通るかを確かめてから本物に適用する（Q13986・Q27868）
import { magicUseTiming } from "../../../shared/magicTiming"
import { normalReserveOf, soulCoreInReserve, soulCoreOnInstance, coreRemovalCapacity } from "../../../shared/rules/coreGate"
import { battlers } from "../../../shared/rules/level"
import { flashTaxExhaustables, flashUseTaxDue, type FlashUseTaxDue } from "../../../shared/rules/flashUseTax"
import type { EffectAction, GameAction, GameState, PaySource, PendingChoice, PlayerId } from "../type"
import type { FlashTaxTarget } from "../types/choice"
import { payCost } from "./payCost"
import { validatePaySources } from "./RuleValidator"
import { exhaustSpirit } from "./state/exhaust"
import { findBattler, getCard, log, noteHandleActionEntry, pushResumeFrames, pushSameEffectContinuation, suspend } from "./GameState"
import { canPayMagicCost } from "./magic/payThenResolve"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { refreshLevelAsOverrides } from "./state/continuous"

export type RunDeclared = (state: GameState, pid: PlayerId, action: GameAction) => string | null

// その操作が「フラッシュ効果を使う」宣言か。操作の種類を足したらここが型で落ちる
export function isFlashDeclaration(state: GameState, pid: PlayerId, action: GameAction): boolean {
    const player = state.players[pid]
    switch (action.type) {
        case "castMagic": {
            if (state.battle) return true
            const zone = action.fromTrash ? player.trashCards : action.fromTegamotoFaceDown ? player.tegamotoFaceDown : action.fromTegamoto ? player.tegamoto : player.hand
            const cardId = zone[action.handIndex]
            return cardId !== undefined && magicUseTiming(getCard(cardId), false, action.timing, state, pid) === "flash"
        }
        case "useHandBurstEffect":
        case "handSwapWithField":
        case "kourin":
        case "awaken":
        case "activateSetBurst":
            return true
        case "useHandAbility": {
            const zone = action.fromTrash ? player.trashCards : action.fromTegamoto ? player.tegamoto : player.hand
            const cardId = zone[action.handIndex]
            const effect = cardId === undefined ? undefined : getCard(cardId).effects.find((e) => e.id === action.effectId)
            return !(effect && "timing" in effect && effect.timing === "main")
        }
        case "summon":
            return state.isFlashTiming || action.substituteInstanceId !== undefined || action.mode?.kind === "soku" || action.mode?.kind === "resshinsoku"
        case "summonFromTrash":
            return state.isFlashTiming
        case "activateAbility": {
            const inst = findBattler(player, action.instanceId) ?? [...nexusInstances(player), ...player.field.combinedBraves].find((i) => i.instanceId === action.instanceId)
            const effect = inst && getCard(inst.cardId).effects.find((e) => e.id === action.effectId)
            // 自分のカードに無い＝借りた・付与されたフラッシュ効果
            if (!effect || !("timing" in effect)) return state.isFlashTiming
            return effect.timing === "flash" || effect.timing === "flashBattle"
        }
        case "resolveChoice":
        case "setBurst":
        case "setNexus":
        case "setOracleMode":
        case "setPayToNegate":
        case "swapSoulCore":
        case "moveCore":
        case "combineBrave":
        case "detachBrave":
        case "exchangeBrave":
        case "swapImajinSlot":
        case "attack":
        case "block":
        case "rebirthFlash":
        case "takeLife":
        case "pass":
        case "nextPhase":
        case "endTurn":
        case "surrender":
            return false
        default: {
            const never: never = action
            throw new Error(`未対応の操作: ${JSON.stringify(never)}`)
        }
    }
}

type Payment = { exhaustIds: string[]; paySources: PaySource[]; soul: boolean }

function applyPayment(state: GameState, pid: PlayerId, due: FlashUseTaxDue, p: Payment): string | null {
    const candidates = flashTaxExhaustables(state, pid)
    const chosen = candidates.filter((c) => p.exhaustIds.includes(c.instanceId))
    if (chosen.length !== due.exhaust) return "疲労させるスピリットを選んでください"
    if (due.cores > 0) {
        const error = validatePaySources(state, pid, due.cores, p.paySources, p.soul, undefined, undefined, p.soul)
        if (error) return error
    }
    for (const inst of chosen) exhaustSpirit(state, pid, inst, { kind: "cost", actorPid: pid, sourceType: undefined })
    if (due.cores > 0) {
        payCost(state, pid, due.cores, p.paySources, 0, p.soul)
        log(state, `${state.players[pid].name}はフラッシュ効果を使うために${due.cores}コストを余分に支払った。`)
    }
    refreshLevelAsOverrides(state)
    return null
}

// 払った後の写しで元の操作／効果の続行が通るか。支払いで起きる誘発は先の話なので見ない
function probeTarget(state: GameState, pid: PlayerId, target: FlashTaxTarget, due: FlashUseTaxDue, p: Payment, run: RunDeclared): string | null {
    const copy = structuredClone(state)
    const error = applyPayment(copy, pid, due, p)
    if (error) return error
    copy.pendingChoice = null
    copy.resumeStack = []
    if (target.kind === "declared") return run(copy, pid, target.declared.action)
    if (target.needAfterCores !== undefined && target.needAfterCores > 0 && !canPayMagicCost(copy, pid, target.needAfterCores)) {
        return UNPAYABLE
    }
    return null
}

// コアの払い方の候補。[ソウルコア]を使わない形・リザーブが多い形から順に出す
function* coreSources(state: GameState, pid: PlayerId, need: number): Generator<{ paySources: PaySource[]; soul: boolean }> {
    const player = state.players[pid]
    const fields = [...battlers(player), ...player.field.nexuses].map((inst) => ({
        id: inst.instanceId,
        cap: coreRemovalCapacity(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid }),
    }))
    function* spread(rest: number, from: number): Generator<PaySource[]> {
        if (rest === 0) yield []
        const field = fields[from]
        if (rest === 0 || !field) return
        for (let n = Math.min(rest, field.cap.normal); n >= 0; n--) {
            for (const tail of spread(rest - n, from + 1)) yield n > 0 ? [{ instanceId: field.id, count: n }, ...tail] : tail
        }
    }
    const souls = [
        null,
        ...(soulCoreInReserve(player) ? ["reserve"] : []),
        ...fields.filter((f) => f.cap.soul && soulCoreOnInstance(player, f.id)).map((f) => f.id),
    ]
    for (const soul of souls) {
        const normal = need - (soul === null ? 0 : 1)
        for (let reserve = Math.min(normal, normalReserveOf(player)); reserve >= 0; reserve--) {
            for (const sources of spread(normal - reserve, 0)) {
                if (soul === null || soul === "reserve") yield { paySources: sources, soul: soul === "reserve" }
                else {
                    const taken = sources.find((s) => s.instanceId === soul)?.count ?? 0
                    yield { paySources: [...sources.filter((s) => s.instanceId !== soul), { instanceId: soul, count: taken + 1, includeSoulCore: true }], soul: false }
                }
            }
        }
    }
}

function combinations<T>(items: T[], n: number): T[][] {
    if (n === 0) return [[]]
    return items.flatMap((item, i) => combinations(items.slice(i + 1), n - 1).map((rest) => [item, ...rest]))
}

// ponytail: 写しを作って試すので候補は先頭 200 通りまで。足りなくなったら払い方の下限で枝刈りする
const PROBE_LIMIT = 200

// 元の操作／効果が通る払い方（fixed：選び済みの疲労）。無ければ null
function findPaymentForTarget(state: GameState, pid: PlayerId, target: FlashTaxTarget, due: FlashUseTaxDue, fixed: string[], run: RunDeclared): Payment | null {
    let tried = 0
    const rest = flashTaxExhaustables(state, pid).map((c) => c.instanceId).filter((id) => !fixed.includes(id))
    for (const more of combinations(rest, due.exhaust - fixed.length)) {
        const exhaustIds = [...fixed, ...more]
        for (const cores of due.cores > 0 ? coreSources(state, pid, due.cores) : [{ paySources: [], soul: false }]) {
            const payment = { exhaustIds, ...cores }
            if (++tried > PROBE_LIMIT) return null
            if (probeTarget(state, pid, target, due, payment, run) === null) return payment
        }
    }
    return null
}

const UNPAYABLE = "代価を払うとこのフラッシュ効果は使えなくなるため、宣言できません"

// 対話中の支払い待ち。疲労を1枚ずつ、最後にコアを聞く
function ask(state: GameState, info: NonNullable<PendingChoice["flashTax"]>, sourceCardId: string): void {
    const pid = info.target.kind === "declared" ? info.target.declared.pid : info.target.pid
    const common = { pid, optional: true, skipLabel: "やめる", action: { type: "noop" as const }, selfInstanceId: null, sourceCardId, flashTax: info }
    if (info.exhaustIds.length < info.exhaust) {
        suspend(state, {
            ...common,
            kind: "target",
            prompt: "フラッシュ効果を使うために疲労させる自分のスピリットを選んでください",
            candidates: flashTaxExhaustables(state, pid).map((c) => c.instanceId).filter((id) => !info.exhaustIds.includes(id)),
        })
        return
    }
    suspend(state, {
        ...common,
        kind: "option",
        candidates: [],
        prompt: `フラッシュ効果を使うために${info.cores}コストを余分に支払ってください`,
        options: ["支払う"],
        effectCostPay: { pid, need: info.cores, sourceCardId, keep: 0 },
    })
}

// 代価を払った後に、宣言した操作をそのまま実行する（代価の判定は飛ばす）。dispatch は設定の操作（setOracleMode）を受けない
export function runWithFlashTaxPaid(
    state: GameState,
    pid: PlayerId,
    action: GameAction,
    dispatch: (state: GameState, pid: PlayerId, action: Exclude<GameAction, { type: "setOracleMode" }>) => string | null,
): string | null {
    if (action.type === "setOracleMode") return null
    state.flashTaxSettled = pid
    try {
        const error = dispatch(state, pid, action)
        if (error === null && action.type === "awaken") state.awakenTaxPaidFor = action.instanceId
        return error
    } finally {
        delete state.flashTaxSettled
    }
}

// 【覚醒】の代価は、同じスピリットへ続けて移す間は最初の1回だけ。【覚醒】のたびに優先権が移るので、相手のパスは挟んだと数えない
export function endAwakenUse(state: GameState, pid: PlayerId, action: GameAction): void {
    const awakened = state.awakenTaxPaidFor
    if (awakened === undefined) return
    if (action.type === "awaken" && action.instanceId === awakened) return
    if (action.type === "pass" && !findBattler(state.players[pid], awakened)) return
    delete state.awakenTaxPaidFor
}

// フラッシュ効果の宣言に代価が掛かるときの入口。掛からなければ null を返し、呼び出し側が今までどおり実行する
export function declareFlashUse(state: GameState, pid: PlayerId, action: GameAction, run: RunDeclared): { error: string | null } | null {
    if (state.flashTaxSettled === pid || !isFlashDeclaration(state, pid, action)) return null
    if (action.type === "awaken" && state.awakenTaxPaidFor === action.instanceId) return null
    const due = flashUseTaxDue(state, pid)
    if (due === null) return null
    const declared = { kind: "declaredFlashUse" as const, pid, action }
    const target: FlashTaxTarget = { kind: "declared", declared }
    // 代価が無くても通らない操作は、その理由をそのまま返す
    const invalid = run(structuredClone(state), pid, action)
    const payment = invalid === null ? findPaymentForTarget(state, pid, target, due, [], run) : null
    // 写しで中断すると、中断後の盤面の検査（BS_DEBUG_CHECKS）が写しを覚えたままになる
    noteHandleActionEntry(state)
    if (invalid !== null) return { error: invalid }
    if (payment === null) return { error: UNPAYABLE }
    if (state.interactiveTargets) {
        ask(state, { target, cores: due.cores, exhaust: due.exhaust, exhaustIds: [] }, due.sourceCardId)
        return { error: null }
    }
    applyPayment(state, pid, due, payment)
    // 支払いで起きた誘発に選択が要るなら、それを解決してから宣言した操作を実行する
    if (state.pendingChoice) {
        pushResumeFrames(state, [declared])
        return { error: null }
    }
    return { error: run(state, pid, action) }
}

// 効果からフラッシュ効果を直接使う・発揮するとき、代価＋使用コストを払えるかの事前判定
export function canPayEffectFlashTax(state: GameState, pid: PlayerId, needAfterCores = 0): boolean {
    const due = flashUseTaxDue(state, pid)
    if (due === null) return true
    const target: FlashTaxTarget = { kind: "effect", pid, again: { type: "noop" }, selfInstanceId: null, ...(needAfterCores > 0 ? { needAfterCores } : {}) }
    const ok = findPaymentForTarget(state, pid, target, due, [], () => null) !== null
    noteHandleActionEntry(state)
    return ok
}

// 効果でフラッシュ効果を直接使う・発揮するときの共通入口（G7-3）。
// カードを置き場所から動かす前・使用コストを払う前に呼ぶ。
// 返り値："go"（代価なし・払い済み）／"asked"（支払い待ちを出した。呼び出し側はすぐ戻る）／"cannot"（払えない）
export function chargeEffectFlashUse(
    state: GameState,
    pid: PlayerId,
    opts: {
        paid: boolean
        again: EffectAction
        selfInstanceId: string | null
        sourceCardId?: string
        needAfterCores?: number
        onDecline?: EffectAction
    },
): "go" | "asked" | "cannot" {
    if (opts.paid) {
        state.flashTaxSettled = pid
        return "go"
    }
    const due = flashUseTaxDue(state, pid)
    if (due === null) return "go"
    const target: FlashTaxTarget = {
        kind: "effect",
        pid,
        again: opts.again,
        selfInstanceId: opts.selfInstanceId,
        ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
        ...(opts.needAfterCores !== undefined ? { needAfterCores: opts.needAfterCores } : {}),
        ...(opts.onDecline !== undefined ? { onDecline: opts.onDecline } : {}),
    }
    const payment = findPaymentForTarget(state, pid, target, due, [], () => null)
    noteHandleActionEntry(state)
    if (payment === null) return "cannot"
    if (state.interactiveTargets) {
        ask(state, { target, cores: due.cores, exhaust: due.exhaust, exhaustIds: [] }, due.sourceCardId)
        return "asked"
    }
    applyPayment(state, pid, due, payment)
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                actorPid: pid,
                selfInstanceId: opts.selfInstanceId,
                action: opts.again,
                ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
            },
        ])
        return "asked"
    }
    state.flashTaxSettled = pid
    return "go"
}

// 支払い待ちへの答え。null＝受け付けた（呼び出し側は再開スタックを消化する）
export function answerFlashTax(
    state: GameState,
    pid: PlayerId,
    pending: PendingChoice,
    answer: { instanceId: string | undefined; option: string | undefined; paySources: PaySource[] | undefined; soul: boolean },
    run: RunDeclared,
): string | null {
    const info = pending.flashTax!
    if (pid !== pending.pid) return "あなたの選択ではありません"
    if (answer.instanceId === undefined && answer.option === undefined) {
        state.pendingChoice = null
        log(state, `${state.players[pid].name}はフラッシュ効果を使うのをやめた。`)
        if (info.target.kind === "effect" && info.target.onDecline !== undefined) {
            pushSameEffectContinuation(state, [
                {
                    kind: "action",
                    actorPid: pid,
                    selfInstanceId: info.target.selfInstanceId,
                    action: info.target.onDecline,
                    ...(info.target.sourceCardId !== undefined ? { sourceCardId: info.target.sourceCardId } : {}),
                },
            ])
        }
        return null
    }
    const due: FlashUseTaxDue = { cores: info.cores, exhaust: info.exhaust, sourceCardId: pending.sourceCardId! }
    let exhaustIds = info.exhaustIds
    let payment: Payment | null
    if (exhaustIds.length < info.exhaust) {
        if (answer.instanceId === undefined || !pending.candidates.includes(answer.instanceId)) return "選択できない対象です"
        exhaustIds = [...exhaustIds, answer.instanceId]
        if (exhaustIds.length < info.exhaust || info.cores > 0) {
            state.pendingChoice = null
            ask(state, { ...info, exhaustIds }, due.sourceCardId)
            return null
        }
        payment = { exhaustIds, paySources: [], soul: false }
    } else if (answer.option === undefined) {
        return "支払ってください"
    } else if (answer.paySources === undefined && !answer.soul) {
        payment = findPaymentForTarget(state, pid, info.target, due, exhaustIds, run)
    } else {
        payment = { exhaustIds, paySources: answer.paySources ?? [], soul: answer.soul }
    }
    const error = payment === null ? UNPAYABLE : probeTarget({ ...state, pendingChoice: null }, pid, info.target, due, payment, run)
    noteHandleActionEntry(state)
    if (error !== null) return error
    state.pendingChoice = null
    applyPayment(state, pid, due, payment!)
    if (info.target.kind === "declared") {
        pushResumeFrames(state, [info.target.declared])
    } else {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                actorPid: pid,
                selfInstanceId: info.target.selfInstanceId,
                action: info.target.again,
                ...(info.target.sourceCardId !== undefined ? { sourceCardId: info.target.sourceCardId } : {}),
            },
        ])
    }
    return null
}
