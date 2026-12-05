// 【Uトリガー】の手順（docs/design/ULTIMATE_STAGE6.md §2。規則は ULTIMATE_PLAN C1〜C13）。
// 段1 置く → 段2 判定 → 段3 窓 → 段4 ヒット効果 → 段5 派生。段1〜3 は同期。段4 以降の中断は sequence の再開スタックに乗る
import type { ActionCtx } from "./actions/types"
import type { CardInstance, EffectAction, EffectDef, FieldEvent, UTriggerProgress } from "../type"
import { getCard, log, opponentOf, pushResumeFrames } from "./GameState"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { uTriggerGuardedHandItems } from "./removal"
import { resolveMilledFromDeck } from "./zones/mill"
import { trashUnderCards } from "./zones/underCards"
import { matchesPick } from "./actions/revealAction"
import { isWaiting, isTrashWaiting } from "../../../shared/rules/waiting"
import { timedContentsOn } from "../../../shared/rules"
import { currentLevel, effectSources, instBaseCost } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import { instEffectsSuppressed, instNonContinuousEffectsSuppressed } from "../../../shared/rules"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import { noteCoverage } from "../../../shared/coverage"
import { isUTriggerGuard, uTriggerVerdict } from "../../../shared/rules/uTrigger"
import { requestChoice } from "./targeting"
import { emitEvent } from "./EffectModules"
import { reverseHit } from "./uTriggerHitReversal"
import { counterCandidates, counterCardOf, counterUsesHitCard, guardsHit } from "./uTriggerCounter"

type UTriggerAction = Extract<EffectAction, { type: "uTrigger" }>

export function resolveUTrigger(ctx: ActionCtx, action: UTriggerAction): void {
    const progress = action.progress
    if (progress === undefined && ctx.self !== null && timedContentsOn(ctx.state, ctx.self).some((c) => c.type === "uTriggerSuppressed")) {
        log(ctx.state, `${ctx.sourceName}：このターンはUトリガーを行わない。`)
        return
    }
    if (progress === undefined) uTriggerStart(ctx, action)
    else if (progress.stage === "window") uTriggerWindow(ctx, action, progress)
    else if (progress.stage === "placedPay") uTriggerPlacedPay(ctx, action, progress)
    else uTriggerAfter(ctx, action, progress)
}

function stillOnField(ctx: ActionCtx, ult: CardInstance | null, progress?: UTriggerProgress): ult is CardInstance {
    if (ult === null) return false
    if (isWaiting(ult)) return progress?.startedWaiting === true && isTrashWaiting(ult)
    const f = ctx.state.players[ctx.owner].field
    return f.ultimates.includes(ult) || f.spirits.includes(ult)
}

// 段1：デッキ破棄ではないので millDeck を通さない（デッキ破棄無効・破棄の誘発・【強化】・破棄税は関係しない。C2）
function uTriggerPlace(ctx: ActionCtx, count: number): string[] {
    const opp = ctx.state.players[ctx.opp]
    const placed: string[] = []
    const n = Math.min(count, opp.deck.length)
    for (let i = 0; i < n; i++) placed.push(opp.deck.shift()!)
    opp.trashCards.push(...placed)
    log(ctx.state, `${ctx.sourceName}のUトリガー：${opp.name}のデッキの上から${placed.length}枚をトラッシュに置いた。`)
    return placed
}

// 段2：置いた札は印刷コストで見る（デッキのカードに軽減は効かない。C3）。判定は札ごと（C4・C5）。
// 置かれた側（デッキを削られた側）の uTriggerPlacedCostBonus（BS25-033-2・040-2）だけがこの値に加算する。
// paid＝下のカードを破棄して払った札（BS25-069-2。placedCostPaid）。判定の前に払いの確認が済んでいる
function uTriggerJudge(ctx: ActionCtx, ult: CardInstance, placedIds: string[], paid: ReadonlySet<string>): UTriggerProgress["placed"] {
    const cost = instBaseCost(ult)
    return placedIds.map((cardId) => {
        const c = getCard(cardId)
        const judged = c.cost + uTriggerPlacedCostDelta(ctx, cardId) + (paid.has(cardId) ? uTriggerPlacedCostPayAmount(ctx, cardId) : 0)
        return { cardId, verdict: uTriggerVerdict(judged, cost, isUTriggerGuard(c, ult)) }
    })
}

// N3（BS25-033-2・040-2）：Uトリガーで置かれた札の判定コストへの加算を集める。C3「置かれた札は印刷コスト」への
// 例外の継続効果。効果の持ち主はデッキを削られた側（ctx.opp）で、Uトリガーの使用者はその相手・アタック中の
// ターンプレイヤーなので、「相手のUトリガー」「相手のアタックステップ」の条件はここに来る時点で満たされている
function uTriggerPlacedCostDelta(ctx: ActionCtx, cardId: string): number {
    const { state, opp } = ctx
    const placed = getCard(cardId)
    let delta = 0
    for (const source of effectSources(state, opp)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerPlacedCostBonus") continue
            if (effect.payUnderCard === true) continue // 払いで加算する分（BS25-069-2）は placedCostPaid を通してのみ効く
            if (!entryActive(state, opp, source, effect, level)) continue
            // 置かれた札はデッキのカードなので、系統はカード静的な family だけを見る
            if (effect.familyFilter !== undefined) {
                const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wanted.some((f) => placed.family.includes(f))) continue
            }
            if (effect.cardTypeFilter !== undefined && !effect.cardTypeFilter.includes(placed.type)) continue
            noteCoverage(effect, "uTriggerPlacedCostBonus")
            delta += effect.amount
        }
    }
    return delta
}

// BS25-069-2：下のカード1枚を破棄して置かれた札のコストを加算する効果（uTriggerPlacedCostBonus の
// payUnderCard 持ち）の、払い済みの札への加算量。判定の前に破棄が済んでいるので下のカードの有無は再判定しない
function uTriggerPlacedCostPayAmount(ctx: ActionCtx, cardId: string): number {
    const { state, opp } = ctx
    const placed = getCard(cardId)
    let delta = 0
    for (const source of effectSources(state, opp)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerPlacedCostBonus" || effect.payUnderCard !== true) continue
            if (!entryActive(state, opp, source, effect, level)) continue
            if (effect.familyFilter !== undefined) {
                const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wanted.some((f) => placed.family.includes(f))) continue
            }
            if (effect.cardTypeFilter !== undefined && !effect.cardTypeFilter.includes(placed.type)) continue
            noteCoverage(effect, "uTriggerPlacedCostBonus")
            delta += effect.amount
        }
    }
    return delta
}

// BS25-069-2：払いを聞く相手（置かれた側の、下のカードを持つ発生源）。札ごとに1回。下のカードが無ければ聞かない
function uTriggerPlacedCostPaySource(ctx: ActionCtx): { source: CardInstance; effect: Extract<EffectDef, { kind: "uTriggerPlacedCostBonus" }> } | null {
    const { state, opp } = ctx
    for (const source of effectSources(state, opp)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerPlacedCostBonus" || effect.payUnderCard !== true) continue
            if (!entryActive(state, opp, source, effect, level)) continue
            if ((source.underCards?.length ?? 0) === 0) continue
            noteCoverage(effect, "uTriggerPlacedCostBonus")
            return { source, effect }
        }
    }
    return null
}

// ヒット札数 n を countCounter:"uTriggerHits" の action に書き換えて運ぶ。
// ヒットした札の印刷コスト合計も同じ形で運ぶ（"uTriggerHitCardCost"。BS24-058「コスト1につき」）
function withUTriggerHits(a: EffectAction, hits: number, hitCostSum: number): EffectAction {
    if ("countCounter" in a && a.countCounter === "uTriggerHits") {
        const { countCounter: _cc, ...rest } = a
        const base = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: base * hits } as EffectAction
    }
    if ("countCounter" in a && a.countCounter === "uTriggerHitCardCost") {
        const { countCounter: _cc, ...rest } = a
        const base = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: base * hitCostSum } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withUTriggerHits(x, hits, hitCostSum)) }
    // 【クリティカルヒット】の条件（BS25-X06・X08）。ヒットした札のコストはカウンタと同じく外で読めないので、
    // 置く時点で真偽に解決する（真＝allOf:[]、偽＝anyOf:[]）。単発（count:1）なら合計＝その札のコスト
    if (a.type === "if" && a.cond !== undefined && "uTriggerHitCost" in a.cond) {
        const c = a.cond.uTriggerHitCost
        const met = (c.min === undefined || hitCostSum >= c.min) && (c.max === undefined || hitCostSum <= c.max)
        return withUTriggerHits({ ...a, cond: met ? { allOf: [] } : { anyOf: [] } }, hits, hitCostSum)
    }
    if (a.type === "if") {
        return { ...a, then: withUTriggerHits(a.then, hits, hitCostSum), ...(a.else !== undefined ? { else: withUTriggerHits(a.else, hits, hitCostSum) } : {}) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withUTriggerHits(x, hits, hitCostSum)) })) }
    }
    // timedEffect の中身も置く時点で解決する。symbolAdd の countCounter と level の upCounter は
    // ヒットした札の数へ（BS28-X03・X08）。unblockable の fromMaxCostCounter は従来どおり
    // ヒットした札の印刷コスト合計の上限へ（BS24-072・073「トラッシュに置いたカードのコスト以下の相手にブロックされない」）。
    // 置く時点で cost.max へ解決する（カウンタは uTrigger の外で読めないためここで固定する）
    if (a.type === "timedEffect") {
        return { ...a, content: a.content.map((c) => {
            if (c.type === "symbolAdd" && "countCounter" in c && c.countCounter === "uTriggerHits") {
                const { countCounter: _cc, ...rest } = c
                const base = typeof c.count === "number" ? c.count : 1
                return { ...rest, count: base * hits }
            }
            if (c.type === "level" && "upCounter" in c && c.upCounter === "uTriggerHits") {
                const { upCounter: _uc, ...rest } = c
                const base = typeof c.up === "number" ? c.up : 1
                return { ...rest, up: base * hits }
            }
            if (c.type !== "unblockable" || c.fromMaxCostCounter !== "uTriggerHitCardCost") return c
            const { fromMaxCostCounter: _m, ...rest } = c
            return { ...rest, from: { cost: { max: hitCostSum } } }
        }) }
    }
    return a
}

// ヒット効果の中のデッキ破棄に印を付ける（BS24-095「自分のUトリガーのデッキ破棄効果」の判定用。
// withUTriggerHits が countCounter を解決したあとの木に対して、ネストの底まで付けて回る。
// discard のハンドラが millDeck の原因へ運び、opponentDeckMilled の eventInfo.byUTriggerHit になる）
function stampUTriggerMill(a: EffectAction): EffectAction {
    if (a.type === "discard" && a.from === "deck") return { ...a, fromUTriggerHit: true }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map(stampUTriggerMill) }
    if (a.type === "if") {
        return { ...a, then: stampUTriggerMill(a.then), ...(a.else !== undefined ? { else: stampUTriggerMill(a.else) } : {}) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map(stampUTriggerMill) })) }
    }
    return a
}

// 画面に置いた札とコストの比べ方を見せる（判定は済んだ値をそのまま渡す）
function emitUTriggerView(ctx: ActionCtx, ult: CardInstance, placed: UTriggerProgress["placed"], guarded?: true): void {
    emitEvent(ctx.state, { type: "uTrigger", pid: ctx.owner, ultimateName: ctx.sourceName, ultimateCost: instBaseCost(ult), placed: placed.map((p) => ({ cardId: p.cardId, cost: getCard(p.cardId).cost, hit: p.verdict })), ...(guarded ? { guarded } : {}), logAt: ctx.state.log.length })
}

// 段2 のあと：ヒットなら窓（段3）を挟んで段4 へ
function uTriggerStart(ctx: ActionCtx, action: UTriggerAction): void {
    const { self } = ctx
    if (self === null) return
    const placedIds = uTriggerPlace(ctx, action.count)
    // 判定（段2）の前に、置かれた札のコスト加算の払い（BS25-069-2）を置かれた側に聞く
    const progress: UTriggerProgress = { stage: "placedPay", ultimateInstanceId: self.instanceId, placed: uTriggerJudge(ctx, self, placedIds, new Set()), ...(isTrashWaiting(self) ? { startedWaiting: true as const } : {}) }
    uTriggerPlacedPay(ctx, action, progress)
}

// 段1.5（BS25-069-2。Q22593「はい、できます。」）：置かれた札が分かってからヒット判定の前に、下のカード1枚を
// 破棄してその札のコストを加算するかを置かれた側（ネクサスの持ち主）に札ごとに聞く。下のカードが無ければ聞かない。
// 非対話では払わない（任意の支払いの自動選択は決めない）。答えは progress に載せて再入する
const PLACED_PAY_LABEL = "破棄してコストを加算する"
const PLACED_PAY_DECLINE = "しない"
function uTriggerPlacedPay(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { self, state, opp, chosenOption } = ctx
    if (self === null) return
    const placedIds = progress.placed.map((p) => p.cardId)
    const paid = new Set([...(progress.placedCostPaid ?? [])])
    const declined = new Set([...(progress.placedPayDeclined ?? [])])
    const pay = uTriggerPlacedCostPaySource(ctx)
    if (pay !== null) {
        // 前回の確認の答えを、まだ答えていない1枚に適用する（答えは1回で使い切る）
        if (chosenOption !== undefined) {
            const answered = placedIds.find((cardId) => !paid.has(cardId) && !declined.has(cardId))
            if (answered !== undefined) {
                if (chosenOption === PLACED_PAY_LABEL) {
                    trashUnderCards(state, opp, pay.source, 1)
                    paid.add(answered)
                    log(state, `${getCard(pay.source.cardId).name}：下のカード1枚を破棄して、置かれた${getCard(answered).name}のコストを+${pay.effect.amount}した。`)
                } else declined.add(answered)
            }
        }
        if (state.interactiveTargets) {
            const asking = placedIds.find((cardId) => !paid.has(cardId) && !declined.has(cardId))
            if (asking !== undefined) {
                requestChoice(
                    state,
                    ctx.owner,
                    `${getCard(pay.source.cardId).name}：Uトリガーで置かれた${getCard(asking).name}のコストを+${pay.effect.amount}するために、下のカード1枚を破棄しますか？`,
                    [],
                    false,
                    { ...action, progress: { ...progress, placedCostPaid: [...paid], placedPayDeclined: [...declined] } },
                    self,
                    "option",
                    [PLACED_PAY_LABEL, PLACED_PAY_DECLINE],
                    opp,
                )
                return
            }
        } else {
            for (const cardId of placedIds) if (!paid.has(cardId) && !declined.has(cardId)) declined.add(cardId)
        }
    }
    // 払いがあれば判定を込みでやり直して、段2 以降へ（窓・ヒット効果は今までどおり）
    const next: UTriggerProgress = { ...progress, stage: "after", ...(paid.size > 0 ? { placed: uTriggerJudge(ctx, self, placedIds, paid) } : {}), placedCostPaid: [...paid], placedPayDeclined: [...declined] }
    const placed = next.placed
    if (placed.length > 0) emitUTriggerView(ctx, self, placed)
    const n = placed.filter((p) => p.verdict === "hit").length
    const battle = ctx.state.battle
    if (n >= 1 && battle) battle.uTriggerHitters = [...new Set([...(battle.uTriggerHitters ?? []), self.instanceId])]
    // 置いた札の onMilledFromDeck（alsoByOpponentUTrigger 持ちだけ。C2）。召喚の確認で中断したら、
    // 残りの段（窓・ヒット効果）は再開フレームに積んで答えの後へ回す
    const milled = placedIds.filter((cardId) => getCard(cardId).effects.some((e) => e.kind === "onMilledFromDeck" && e.alsoByOpponentUTrigger === true))
    if (milled.length > 0) {
        resolveMilledFromDeck(state, opp, milled, undefined, true)
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: self.instanceId, action: { ...action, progress: { ...next, stage: n >= 1 ? "window" : "after" } }, actorPid: ctx.owner }])
            return
        }
    }
    if (n >= 1) uTriggerWindow(ctx, action, { ...next, stage: "window" })
    else uTriggerHitEffects(ctx, action, next)
}

// 段3：【トリガーカウンター】の窓（C6〜C8）。ヒット効果が発揮できなくても開く。使うたびに窓へ戻る。
// 非対話（テスト・自動解決）では窓を開かない。ガード・アルティメットが場を離れたら残りは使えない（C7）
function uTriggerWindow(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { state, opp, self, chosenOption } = ctx
    const next: UTriggerProgress = { ...progress, stage: "after" }
    const done = (): void => uTriggerHitEffects(ctx, action, next)
    // ガードの判定は、カウンターのマジックを解決し終えてから見せる（使った→ガードになった、の順。2026-12-02 ユーザー指摘）
    if (progress.guardedAll === true && self !== null) emitUTriggerView(ctx, self, progress.placed, true)
    if (!stillOnField(ctx, self, progress) || progress.guardedAll === true || !state.interactiveTargets) return done()
    const hits = progress.placed.filter((p) => p.verdict === "hit").map((p) => p.cardId)
    // 窓は必ず「使う／使わない」の答えで再入する。使うカードが決まったあと、ダブルヒットの札の選択待ちを1度挟みうる
    const use = (cardId: string, hitCardId: string): void => {
        const guard = guardsHit(counterCardOf(state, opp, cardId), hitCardId)
        const again: UTriggerProgress = { ...progress, ...(guard ? { guardedAll: true as const } : {}) }
        delete again.counterCardId
        ctx.resolve({ type: "sequence", actions: [{ type: "uTriggerCounterUse", cardId, guard, ultimateInstanceId: progress.ultimateInstanceId, hitCardId }, { ...action, progress: again }] })
    }
    if (chosenOption !== undefined) {
        if (progress.counterCardId !== undefined) {
            // 札の選択の答え（「名前」または「名前（n枚目）」。重複名は番号つき）
            const index = hitLabels(hits).indexOf(chosenOption)
            return use(progress.counterCardId, hits[index === -1 ? 0 : index]!)
        }
        if (chosenOption === DECLINE) return done()
        const cardId = counterCandidates(state, opp, hits).find((id) => counterLabel(id, counterCandidates(state, opp, hits)) === chosenOption)
        if (cardId === undefined) return done()
        if (hits.length >= 2 && counterUsesHitCard(counterCardOf(state, opp, cardId))) {
            requestChoice(state, ctx.owner, `${getCard(cardId).name}：ガードの判定に使うヒットした札を選んでください`, [], false, { ...action, progress: { ...progress, counterCardId: cardId } }, self, "option", hitLabels(hits), opp)
            return
        }
        return use(cardId, hits[0]!)
    }
    const candidates = counterCandidates(state, opp, hits)
    if (candidates.length === 0) return done()
    requestChoice(state, ctx.owner, `${ctx.sourceName}のUトリガーがヒットしました。【トリガーカウンター】を使いますか？`, [], false, { ...action, progress }, self, "option", [...candidates.map((id) => counterLabel(id, candidates)), DECLINE], opp)
}

const DECLINE = "使わない"
// 候補が1枚なら確認の形（発動する）、2枚以上ならカード名で選ぶ
const counterLabel = (cardId: string, candidates: string[]): string => (candidates.length === 1 ? "発動する" : getCard(cardId).name)
const hitLabels = (hits: string[]): string[] => hits.map((id, i) => (hits.filter((x) => getCard(x).name === getCard(id).name).length > 1 ? `${getCard(id).name}（${i + 1}枚目）` : getCard(id).name))

// 段4：ヒット効果とダブルヒット等を1本の列にし、その後ろに段5 を積む。同じ effectId のまま解決するので C11 の「1回」は出口の派生の列がまとめる
function uTriggerHitEffects(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { self, owner, state } = ctx
    if (self === null) return
    const placed = progress.placed
    const n = placed.filter((p) => p.verdict === "hit").length
    // 「ヒットしたカードのコスト」の参照も uTriggerPlacedCostBonus の加算込みで数える（BS25-033-2 の読み。
    // 払い（BS25-069-2）の+2も同じく効く）。判定は UTriggerProgress に verdict しか載せられない
    // （effectAction.ts は別単位の管轄）ため、ここで加算を読み直す。窓（段3）を挟んで発生源が場を
    // 離れた場合は判定時と値が変わりうる（既知の限界）
    const hitCostSum = placed.filter((p) => p.verdict === "hit").reduce((sum, p) => sum + getCard(p.cardId).cost + uTriggerPlacedCostDelta(ctx, p.cardId) + (progress.placedCostPaid?.includes(p.cardId) === true ? uTriggerPlacedCostPayAmount(ctx, p.cardId) : 0), 0)
    const actions: EffectAction[] = []
    if (n >= 1 && stillOnField(ctx, self, progress) && progress.guardedAll !== true && !instEffectsSuppressed(self) && !instNonContinuousEffectsSuppressed(self)) {
        progress.hitFired = true
        // ヒット効果をゲーム中に同名で1回だけ（BS28-065。Q19291：反転しても発揮したものとして数える。
        // ガード・不ヒット・場離れは数えない）。2回目以降はヒット効果を積まないが、hitFired は立てたまま
        // （窓とほかの「Uトリガーがヒットしたとき」は引き続き発揮する。Q19292）
        const onceName = action.hitOncePerGameByName === true ? getCard(self.cardId).name : undefined
        const used = onceName !== undefined && (state.players[owner].usedOncePerGameNames ?? []).includes(onceName)
        if (!used) {
            if (onceName !== undefined) {
                const names = state.players[owner].usedOncePerGameNames ?? []
                state.players[owner].usedOncePerGameNames = [...names, onceName]
            }
            actions.push(...action.hit.map((a) => withHitSummonCount(ctx, stampUTriggerMill(withUTriggerHits(a, n, hitCostSum)))))
            for (const b of action.hitBonus ?? []) {
                // pick があるときは、ヒットした札のうち pick に合う枚数だけで need と比べる（"all" は置いた枚数 count との一致）
                const m = b.pick ? placed.filter((p) => p.verdict === "hit" && matchesPick(p.cardId, b.pick)).length : n
                if (b.need === "all" ? m === action.count : m >= b.need) actions.push(...b.actions.map((a) => stampUTriggerMill(withUTriggerHits(a, n, hitCostSum))))
            }
        }
        log(ctx.state, `${ctx.sourceName}のUトリガー：ヒット（${n}枚）。`)
    } else if (n === 0 && placed.length > 0) log(ctx.state, `${ctx.sourceName}のUトリガー：ヒットしなかった。`)
    const reversed = timedContentsOn(ctx.state, self).some((c) => c.type === "uTriggerHitReversed")
    ctx.resolve({ type: "sequence", actions: [...(reversed ? actions.map(reverseHit) : actions), { ...action, progress }] })
}

// 『Uトリガーがヒットしている間』の常時効果（uTriggerHitSummonCount。BS25-013-2）が、ヒット効果の
// スピリット召喚（moveCards dest:"summon"）の枚数を増やす。②の常時効果は【トリガーカウンター】より前に
// 効くが、読むのはここ（段4）でよい：窓でこの効果の発生源が消えることはあっても、ヒットした時点で
// 決まった枚数が窓の後で増えることはない（CONFIRMED_RULES §7）
function withHitSummonCount(ctx: ActionCtx, a: EffectAction): EffectAction {
    const { state, owner, self } = ctx
    if (self === null || a.type !== "moveCards" || a.dest !== "summon") return a
    if (!(state.battle?.uTriggerHitters ?? []).includes(self.instanceId)) return a
    let count = 0
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerHitSummonCount") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (!matchesTarget(state, owner, self, effect.condition.uTriggerHitting, self.instanceId)) continue
            noteCoverage(effect, "uTriggerHitSummonCount")
            count = Math.max(count, effect.count)
        }
    }
    if (count <= 1) return a
    const { count: _c, ...rest } = a
    return { ...rest, count, upTo: true }
}

// 段5：派生の出来事。効果の中なら出口で1本の列にまとまり、ヒット効果で起きた破壊の誘発と同じ列で解決する（C12）
function uTriggerAfter(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { state, owner, self } = ctx
    const onField = stillOnField(ctx, self, progress)
    // 効果すべてを失っているアルティメットは、Uトリガー自体が無かったのと同じ扱いで「ヒットしたとき」「ガードされたとき」を発揮しない。「Uトリガー発揮後」は発揮する（Q20402・Q882）。
    // 期間つきの「誘発・起動・Uトリガーだけを発揮しない」（BS28-082：exceptContinuous）も同じ扱い
    const effective = onField && self !== null && !instEffectsSuppressed(self) && !instNonContinuousEffectsSuppressed(self)
    const fire = (event: FieldEvent, withExtra = false, eventInfo?: Parameters<typeof fireFieldEventTriggers>[7], extraItems?: Parameters<typeof fireFieldEventTriggers>[9], eventCount?: number): void => {
        fireFieldEventTriggers(state, owner, event, self ? { pid: owner, inst: self } : undefined, undefined, undefined, eventCount, eventInfo, withExtra && self ? [self] : undefined, extraItems)
    }
    // eventCount＝ヒットした札の数（repeatPerCount の「ヒットするたび」＝札ごと。Q22624）。ほかの誘発は1回のまま
    const hitIds = progress.placed.filter((p) => p.verdict === "hit").map((p) => p.cardId)
    if (progress.hitFired === true && effective) fire("ownUTriggerHit", false, { uTriggerHitCardIds: hitIds }, undefined, hitIds.length)
    if ((progress.guardedAll === true || progress.placed.some((p) => p.verdict === "guard")) && effective) fire("ownUTriggerGuarded", false, undefined, uTriggerGuardedHandItems(state, owner))
    fire("ownUTriggered", !onField)
    // 置かれた札は防御側のデッキのもの。置いた枚数が0（デッキ切れ）なら出さない
    if (progress.placed.length > 0) fireFieldEventTriggers(state, opponentOf(owner), "opponentUTriggerPlaced", undefined, undefined, undefined, undefined, { uTriggerPlacedCardIds: progress.placed.map((p) => p.cardId) })
    // 段6：XU（C14）は派生がすべて解決した後。ガードされていても、デッキが0枚でも行う（Q818・Q836）
    if (action.xu && action.xu.length > 0) ctx.resolve({ type: "sequence", actions: [{ type: "settleDerived" }, ...action.xu] })
}
