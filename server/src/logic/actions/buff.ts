// BP修正系のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { targetableSpirits } from "../targeting"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardInstance } from "../../type"
import { getCard, log } from "../GameState"
import { lastTargetsOf, recordTargets } from "../record"
import {
    countEffectCounter,
    effectiveBp,
    matchesFamilyFilter,
    findSpiritAny,
    pickAnySideByBp,
    pickEnemyByBp,
    pickEnemyCandidates,
    askPayToNegateIfNeeded,
    requestChoice,
    resistanceAgainst,
    tryInteractiveTargetChoice,
    recordBp,
    recordTimed,
} from "../EffectModules"
import { isBpBuffSuppressed, matchesTarget } from "../../../../shared/rules"
import { globalConstraintsOf } from "../../../../shared/rules/summonGate"
import { noteCoverage } from "../../../../shared/coverage"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { bpMinusBonusTotal } from "../../../../shared/rules/kyoka"
import { redirectReentryId, settleList, settleOne } from "../designation"


// BS08スナイピングブラスト：自分のスピリットすべてを、それぞれが持つ【暴風】の実効指定数×amountPerだけBP+
// （bpBuffAllByArmorColorsの暴風版。暴風を持たない個体は対象外）

// bpBuffAll（26系Re覚醒）：指定系統（familyFilter省略時は系統不問）を持つ自分のスピリットすべてを
// ターン終了時までBP+Nする（「このターン中、系統：「紅雲」を持つ自分のスピリットすべてをBP+1000する」）
// standard 版（26系）の語彙（types/standardAction.ts）
const bpBuffAll: ActionHandler<"bpBuffAll"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const targets = targetableSpirits(
        state,
        owner,
        (s) => (action.familyFilter === undefined || matchesFamilyFilter(state, owner, s, action.familyFilter)) && (action.teamFilter === undefined || (getCard(s.cardId).team ?? []).includes(action.teamFilter)),
    )
    if (targets.length === 0) {
        log(state, `${sourceName}のBP増加：対象がいなかった。`)
        return
    }
    for (const s of targets) recordBp(state, owner, s, action.amount, "turn")
    log(state, `${sourceName}：${targets.map((s) => getCard(s.cardId).name).join("、")}をBP+${action.amount}（ターン終了時まで）。`)
}

// 26系「相手のスピリット1体を指定する。このターン中、それをBP-2000する」。
// 非対話の自動選択は、この効果でBP0以下になる中で実効BP最大（続く「BP0なら破壊」を活かす）、いなければ実効BP最大
const bpMinus: ActionHandler<"bpMinus"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenOption } = ctx
    delete state.lastBpBuffTargetId
    const amount = action.amount + (action.per ? countEffectCounter(state, owner, opp, self, action.per.counter, srcType) * action.per.amount : 0) + bpMinusBonusTotal(state, owner, srcType)
    // F30（BS40-RV010-1）：1回目のBP-後に「もう1度だけ発揮できる」の確認待ちから再開
    if (action.repeatStage === "confirm") {
        const accumulated = action.newlyZeroSoFar ?? []
        const { chosenByPlayer: _c, picked: _p, countCounter: _cc, excludeIds: _ex, repeatStage: _rs, newlyZeroSoFar: _nz, ...cleanRest } = action
        if (chosenOption === "もう1度発揮する") {
            ctx.resolve({ ...cleanRest, repeatStage: "second", ...(action.repeatLeft !== undefined ? { repeatLeft: action.repeatLeft } : {}), newlyZeroSoFar: accumulated })
            return
        }
        if (chosenOption === "発揮しない") {
            recordTargets(state, accumulated)
            log(state, `${sourceName}：BP-${amount}をもう1度は発揮しなかった。`)
            return
        }
        unknownCondition("bpMinus.repeatConfirm", chosenOption as never)
        recordTargets(state, accumulated)
        return
    }
    // 絞り込み（filter.lastTarget＝designate で指定した個体）を先に解いてから控えを空にする
    const filter = normalizeFilter(ctx, action)
    // G46-22（BS46-X05・Q7530）：カウンタ回数ぶん対象（重複可）を選んでから同時に BP- を適用し、新たに BP0 になった個体を記録する
    if (action.simultaneousRepeatCounter !== undefined) {
        if (filter === SELF_REQUIRED) {
            recordTargets(state, [])
            return
        }
        const totalPicks = countEffectCounter(state, owner, opp, self, action.simultaneousRepeatCounter, srcType)
        if (totalPicks <= 0) {
            recordTargets(state, [])
            log(state, `${sourceName}のBP-：発揮回数が0回だった。`)
            return
        }
        const pickedSoFar = action.pendingTargets ?? []
        let finalPicked: string[] | null = null
        if (action.chosenByPlayer && targetInstanceId !== undefined) {
            const nextPicked = [...pickedSoFar, targetInstanceId]
            if (nextPicked.length < totalPicks) {
                const { chosenByPlayer: _c, picked: _p, ...rest } = action
                ctx.resolve({ ...rest, pendingTargets: nextPicked })
                return
            }
            finalPicked = nextPicked
        } else {
            const list = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, action.pierce)
            if (list.length === 0) {
                finalPicked = pickedSoFar
            } else if (state.interactiveTargets && list.length > 1) {
                const { chosenByPlayer: _c, picked: _p, ...rest } = action
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：BP-${amount}する相手を選んでください（${pickedSoFar.length + 1}/${totalPicks}）`,
                    list.map((s) => s.instanceId),
                    false,
                    { ...rest, chosenByPlayer: true, pendingTargets: pickedSoFar },
                    self,
                    "target",
                )
                return
            } else {
                // 非対話（または候補1体）：残り回数ぶんを実効BPが0になるよう効率よく割り振る
                const simBp = new Map<string, number>(list.map((s) => [s.instanceId, effectiveBp(state, opp, s)]))
                for (const id of pickedSoFar) {
                    if (simBp.has(id)) simBp.set(id, Math.max(0, simBp.get(id)! - amount))
                }
                const autoPicked = [...pickedSoFar]
                while (autoPicked.length < totalPicks) {
                    const alive = list.filter((s) => (simBp.get(s.instanceId) ?? 0) > 0)
                    const pool = alive.length > 0 ? alive : list
                    const chosen = pool.reduce((best, s) => ((simBp.get(s.instanceId) ?? 0) > (simBp.get(best.instanceId) ?? 0) ? s : best))
                    autoPicked.push(chosen.instanceId)
                    simBp.set(chosen.instanceId, Math.max(0, (simBp.get(chosen.instanceId) ?? 0) - amount))
                }
                finalPicked = autoPicked
            }
        }
        const counts = new Map<string, number>()
        for (const id of finalPicked) counts.set(id, (counts.get(id) ?? 0) + 1)
        const newlyZeroIds: string[] = [...(action.newlyZeroSoFar ?? [])]
        const doneIds = new Set<string>()
        for (const [id, times] of counts) {
            const t = targetableSpirits(state, opp, (s) => s.instanceId === id, filter)[0]
            if (!t) continue
            const attempt = attemptOf(ctx, "other", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
            const remaining = finalPicked.filter((pid) => !doneIds.has(pid))
            if (askPayToNegateIfNeeded(state, opp, t, attempt, { ...action, chosenByPlayer: true, pendingTargets: remaining, newlyZeroSoFar: newlyZeroIds }, self, sourceName)) return
            const resisted = resistanceAgainst(state, opp, t, attempt)
            doneIds.add(id)
            if (resisted) {
                log(state, `${getCard(t.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                continue
            }
            const beforeBp = effectiveBp(state, opp, t)
            const delta = amount * times
            recordBp(state, opp, t, -delta, action.scope === "battle" ? "battle" : "turn")
            log(state, `${sourceName}：${getCard(t.cardId).name}はBP-${delta}（${action.scope === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
            if (!action.onlyRecordNewlyZero || (beforeBp > 0 && effectiveBp(state, opp, t) <= 0)) {
                newlyZeroIds.push(t.instanceId)
            }
        }
        recordTargets(state, newlyZeroIds)
        return
    }
    // 複数体のとき「それらがBP0なら」が読む控え。count 回の再帰の初回（repeatStage なし）で空に戻し、BP-できた個体を足していく
    if (action.excludeIds === undefined && action.repeatStage === undefined) recordTargets(state, [])
    if (filter === SELF_REQUIRED) return
    const excluded = action.excludeIds ?? []
    const totalCount =
        action.excludeIds === undefined && action.countCounter !== undefined
            ? countEffectCounter(state, owner, opp, self, action.countCounter, srcType)
            : (action.count ?? 1)
    // F45-22（BS45-RV004）：自分の単体対象「BP-効果」の対象をすべてに書き換える継続効果
    let forceAll = false
    if (!action.all && action.excludeIds === undefined && action.repeatStage === undefined && totalCount === 1 && !action.filter?.lastTarget) {
        for (const { effect: gc } of globalConstraintsOf(state, owner, "bpMinusSingleToAll", true)) {
            if (gc.phase !== undefined && state.phase !== gc.phase) continue
            if (gc.turn !== undefined && gc.turn !== "both" && (gc.turn === "own") !== (state.turnPlayer === owner)) continue
            noteCoverage(gc, "globalConstraint")
            forceAll = true
            break
        }
    }
    if (action.all || forceAll) {
        const areaAttempt = attemptOf(ctx, "other", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
        const settled = settleList(ctx, action, targetableSpirits(state, opp, (s) => !excluded.includes(s.instanceId) && matchesTarget(state, opp, s, filter, self?.instanceId), filter), areaAttempt)
        if (settled === null) return
        for (const t of settled) {
            // onlyRecordNewlyZero（BS28-044）：この効果で BP0 になった個体だけを控える。
            // recordBp は即座に反映されるので、下げた直後の実効BPで判定できる
            const beforeBp = action.onlyRecordNewlyZero ? effectiveBp(state, opp, t) : 0
            recordBp(state, opp, t, -amount, action.scope === "battle" ? "battle" : "turn")
            if (!action.onlyRecordNewlyZero || (beforeBp > 0 && effectiveBp(state, opp, t) <= 0)) recordTargets(state, [...lastTargetsOf(state), t.instanceId])
            log(state, `${sourceName}：${getCard(t.cardId).name}はBP-${amount}（${action.scope === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
        }
        return
    }
    if (totalCount <= 0) {
        log(state, `${sourceName}のBP-：対象が0体だった。`)
        return
    }
    const baseRecorded =
        action.repeatStage === "second" || action.repeatLeft !== undefined || action.repeatCount !== undefined || action.optionalRepeatCounter !== undefined
            ? (action.newlyZeroSoFar ?? [])
            : lastTargetsOf(state)
    const list = pickEnemyCandidates(state, opp, owner, Infinity, (s) => !excluded.includes(s.instanceId) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, action.pierce)
    // count 体を1体ずつ、選んだ個体を除いて繰り返す（exhaust と同じ形）
    const next = (t: CardInstance): void => {
        if (action.onResult !== undefined || action.optionalRepeatCounter !== undefined || totalCount <= 1) return
        const { chosenByPlayer: _c, picked: _p, countCounter: _cc, ...rest } = action
        ctx.resolve({ ...rest, count: totalCount - 1, excludeIds: [...excluded, t.instanceId] })
    }
    // F30：1回目完了後、repeatOptional なら2回目の確認または実行へ（1回目でBP0になった個体は引数 newlyZeroSoFar で渡す）
    // FC2-7：repeatCount が指定されていれば、残り回数が尽きるまで同じ対象も再選択可で繰り返す（CB02-043-2）
    const finishRound = (recordedIds: string[]): void => {
        recordTargets(state, recordedIds)
        // F53B-8（BS53-X05・Q8434）：基本1回＋カウンタ数だけ任意で追加発揮（0〜N+1回、0回は外側 optional の辞退で効果自体不発揮）
        if (action.optionalRepeatCounter !== undefined) {
            const extraLeft =
                action.repeatLeft !== undefined
                    ? action.repeatLeft - 1
                    : countEffectCounter(state, owner, opp, self, action.optionalRepeatCounter, srcType)
            if (extraLeft <= 0) return
            const nextCandidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, action.pierce)
            if (nextCandidates.length === 0) return
            const { chosenByPlayer: _c, picked: _p, countCounter: _cc, excludeIds: _ex, repeatStage: _rs, repeatLeft: _rl, newlyZeroSoFar: _nz, ...cleanRest } = action
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：さらにBP-${amount}を発揮しますか？（あと${extraLeft}回まで）`,
                    [],
                    false,
                    { ...cleanRest, repeatStage: "confirm", repeatLeft: extraLeft, newlyZeroSoFar: recordedIds },
                    self,
                    "option",
                    ["もう1度発揮する", "発揮しない"],
                    undefined,
                    undefined,
                    {
                        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                        ...(state.currentEffectSource?.effectDefId !== undefined ? { effectDefId: state.currentEffectSource.effectDefId } : {}),
                    },
                )
                return
            }
            if (!nextCandidates.some((s) => effectiveBp(state, opp, s) > 0)) return
            ctx.resolve({ ...cleanRest, repeatStage: "second", repeatLeft: extraLeft, newlyZeroSoFar: recordedIds })
            return
        }
        const left = action.repeatLeft ?? action.repeatCount
        if (left !== undefined && left > 1) {
            const nextCandidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, action.pierce)
            if (nextCandidates.length === 0) return
            const { chosenByPlayer: _c, picked: _p, countCounter: _cc, excludeIds: _ex, repeatStage: _rs, repeatLeft: _rl, newlyZeroSoFar: _nz, ...cleanRest } = action
            ctx.resolve({ ...cleanRest, repeatLeft: left - 1, newlyZeroSoFar: recordedIds })
            return
        }
        if (action.repeatOptional !== true || action.repeatStage !== undefined) return
        const nextCandidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, action.pierce)
        if (nextCandidates.length === 0) return
        const { chosenByPlayer: _c, picked: _p, countCounter: _cc, excludeIds: _ex, repeatStage: _rs, repeatLeft: _rl, newlyZeroSoFar: _nz, ...cleanRest } = action
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：BP-${amount}をもう1度発揮しますか？`,
                [],
                false,
                { ...cleanRest, repeatStage: "confirm", newlyZeroSoFar: recordedIds },
                self,
                "option",
                ["もう1度発揮する", "発揮しない"],
            )
            return
        }
        ctx.resolve({ ...cleanRest, repeatStage: "second", newlyZeroSoFar: recordedIds })
    }
    // マジックは使用時に対象を指定してくる（castMagic の targetInstanceId）。誘発の targetInstanceId は出来事の個体なので使わない
    // 付け替えの答えで再入したら、選ばれていた元の1体（targetInstanceId は付け替え先の答え）
    const reentry = redirectReentryId(action)
    const preChosen = reentry === undefined && (action.chosenByPlayer || (srcType === "magic" && excluded.length === 0)) && targetInstanceId !== undefined
    let target = reentry !== undefined ? list.find((s) => s.instanceId === reentry) : preChosen ? list.find((s) => s.instanceId === targetInstanceId) : undefined
    if (target === undefined) {
        if (list.length === 0) {
            if (action.repeatStage === "second" || action.repeatLeft !== undefined) recordTargets(state, baseRecorded)
            log(state, `${sourceName}のBP-：対象がいなかった。`)
            return
        }
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：BP-${amount}する相手のスピリットを選んでください`, list, { ...action, chosenByPlayer: true }, null)) return
        const bp = (s: CardInstance): number => effectiveBp(state, opp, s)
        const alive = list.filter((s) => bp(s) > 0)
        const pool = alive.length > 0 ? alive : list
        const lethal = pool.filter((s) => bp(s) <= amount)
        target = (lethal.length > 0 ? lethal : pool).reduce((best, s) => (bp(s) > bp(best) ? s : best))
    }
    const attempt = attemptOf(ctx, "other", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
    const moved = settleOne(ctx, action, target, list.map((s) => s.instanceId), attempt)
    if (moved === null) return
    target = moved
    if (askPayToNegateIfNeeded(state, opp, target, attempt, action, self, sourceName)) return
    const resisted = resistanceAgainst(state, opp, target, attempt)
    if (resisted) {
        log(state, `${getCard(target.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
        if (totalCount > 1) next(target)
        else finishRound(baseRecorded)
        return
    }
    // onlyRecordNewlyZero（BS28-044）：この効果で BP0 になったときだけ lastBpBuffTargetId と recordTargets に残す
    // onResult（CB07-061・Q26285）：この効果で新たに BP0 になったか（元から BP0 は notZero）で続きを分岐する
    const trackNewlyZero = action.onlyRecordNewlyZero === true || action.onResult !== undefined
    const beforeBp = trackNewlyZero ? effectiveBp(state, opp, target) : 0
    recordBp(state, opp, target, -amount, action.scope === "battle" ? "battle" : "turn")
    const newlyZero = trackNewlyZero && beforeBp > 0 && effectiveBp(state, opp, target) <= 0
    let nextRecorded = baseRecorded
    if (!action.onlyRecordNewlyZero || newlyZero) {
        state.lastBpBuffTargetId = target.instanceId
        nextRecorded = nextRecorded.includes(target.instanceId) ? nextRecorded : [...nextRecorded, target.instanceId]
    }
    recordTargets(state, nextRecorded)
    log(state, `${sourceName}：${getCard(target.cardId).name}はBP-${amount}（${action.scope === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
    if (action.onResult !== undefined) {
        ctx.resolve(newlyZero ? action.onResult.newlyZero : action.onResult.notZero)
        return
    }
    if (totalCount > 1) next(target)
    else finishRound(nextRecorded)
}

const handlers = {
    bpBuffAll,
    bpMinus,
} satisfies Partial<ActionRegistry>

// 古代闘技場Lv1（kind:"bpBuffSuppression"）：相手の「BPを+する」効果は発揮されない。
// BP増加アクションはこのモジュールに集約されているため、**レジストリを1箇所で包んで**ゲートする
// （8ハンドラそれぞれに早期returnを撒くと、将来アクションを足したときに素通りする）。
// BPを-する効果は抑止の対象外のため、amount/amountPer が負のものは通す
function isBpDecrease(action: { amount?: number; amountPer?: number }): boolean {
    const amount = action.amount ?? action.amountPer
    return typeof amount === "number" && amount < 0
}

type AnyBuffHandler = (ctx: ActionCtx, action: { amount?: number; amountPer?: number }) => void

const suppressed = Object.fromEntries(
    Object.entries(handlers).map(([type, handler]) => [
        type,
        ((ctx, action) => {
            if (!isBpDecrease(action) && isBpBuffSuppressed(ctx.state, ctx.owner)) {
                log(ctx.state, `${ctx.sourceName}：「BPを+する」効果は発揮されなかった。`)
                return
            }
            ;(handler as AnyBuffHandler)(ctx, action)
        }) as AnyBuffHandler,
    ]),
) as unknown as typeof handlers

export default suppressed
