// 【Uトリガー】の手順（docs/design/ULTIMATE_STAGE6.md §2。規則は ULTIMATE_PLAN C1〜C13）。
// 段1 置く → 段2 判定 → 段3 窓 → 段4 ヒット効果 → 段5 派生。段1〜3 は同期。段4 以降の中断は sequence の再開スタックに乗る
import type { ActionCtx } from "./actions/types"
import { uniquePids } from "./actions/types"
import type { CardInstance, EffectAction, EffectDef, FieldEvent, PlayerId, UTriggerProgress } from "../type"
import { getCard, log, opponentOf, pushSameEffectContinuation, resolveInOrder } from "./GameState"
import { currentRecordScope } from "./record"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { uTriggerGuardedHandItems } from "./removal"
import { placeDeckTopToTrash, resolveMilledFromDeck } from "./zones/mill"
import { trashUnderCards } from "./zones/underCards"
import { matchesPick } from "./actions/revealAction"
import { isWaiting, isTrashWaiting } from "../../../shared/rules/waiting"
import { cardHasFamily, isAttacking, timedContentsOn, countSymbols } from "../../../shared/rules"
import { bravesOf, currentLevel, effectSources, instBaseCost } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import { instEffectsSuppressed, instNonContinuousEffectsSuppressed } from "../../../shared/rules"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import { noteCoverage } from "../../../shared/coverage"
import { trashCardCostAs } from "../../../shared/cost"
import { isUTriggerGuard, uTriggerVerdict } from "../../../shared/rules/uTrigger"
import { requestChoice } from "./targeting"
import { emitEvent } from "./EffectModules"
import { reverseHit } from "./uTriggerHitReversal"
import { counterCandidates, counterCardOf, counterUsesHitCard, guardsHit } from "./uTriggerCounter"
import { isOnceUsed, markOnceUsed } from "./oncePerTurn"
import { removePendingHostUTrigger } from "./actions/pendingHostUTrigger"
import { tryOfferMillInterruptForAction } from "./millInterrupt"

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
    else if (progress.stage === "hitReplace") uTriggerHitReplace(ctx, action, progress)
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
    const placed = placeDeckTopToTrash(ctx.state, ctx.opp, count)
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
        // F6：置かれた札は置かれた側のトラッシュにあるので、トラッシュにある間のコスト置換で見る（Q5278）
        const judged = (trashCardCostAs(ctx.state, ctx.opp, c) ?? c.cost) + uTriggerPlacedCostDelta(ctx, cardId) + (paid.has(cardId) ? uTriggerPlacedCostPayAmount(ctx, cardId) : 0)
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
            if (effect.familyFilter !== undefined && !cardHasFamily(state, opp, placed, effect.familyFilter)) continue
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
            if (effect.familyFilter !== undefined && !cardHasFamily(state, opp, placed, effect.familyFilter)) continue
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

// 「ヒットしたカードのコスト」1枚ぶん。uTriggerHitCost 条件が読む値と同じ（BS29-X07-3 は新しい計算を作らない）。
// 印刷コスト＋置かれた札のコスト加算（BS25-033-2・040-2）＋払い（BS25-069-2）の加算。Q20492
function uTriggerHitCardJudgedCost(ctx: ActionCtx, cardId: string, progress: UTriggerProgress): number {
    return (trashCardCostAs(ctx.state, ctx.opp, getCard(cardId)) ?? getCard(cardId).cost) + uTriggerPlacedCostDelta(ctx, cardId) + (progress.placedCostPaid?.includes(cardId) === true ? uTriggerPlacedCostPayAmount(ctx, cardId) : 0)
}

// ヒット札数 n を countCounter:"uTriggerHits" の action に書き換えて運ぶ。
// ヒットした札の印刷コスト合計も同じ形で運ぶ（"uTriggerHitCardCost"。BS24-058「コスト1につき」）
function withUTriggerHits(a: EffectAction, hits: number, hitCostSum: number, forceCritical = false, hitCardIds: string[] = []): EffectAction {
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
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withUTriggerHits(x, hits, hitCostSum, forceCritical, hitCardIds)) }
    // 【クリティカルヒット】の条件（BS25-X06・X08）。ヒットした札のコストはカウンタと同じく外で読めないので、
    // 置く時点で真偽に解決する（真＝allOf:[]、偽＝anyOf:[]）。単発（count:1）なら合計＝その札のコスト。
    // F5①（BS29-063-3）：クリティカルヒットの強制があるときは、ヒットした札すべてが pick に合うものとして数え、
    // uTriggerHitCost 条件は満たしたものとして扱う（hitBonus の pick 判定は呼び出し側で forceCritical を見る）
    if (a.type === "if" && a.cond !== undefined && "uTriggerHitCost" in a.cond) {
        const c = a.cond.uTriggerHitCost
        const met = forceCritical === true || ((c.min === undefined || hitCostSum >= c.min) && (c.max === undefined || hitCostSum <= c.max))
        return withUTriggerHits({ ...a, cond: met ? { allOf: [] } : { anyOf: [] } }, hits, hitCostSum, forceCritical, hitCardIds)
    }
    if (a.type === "if") {
        return { ...a, then: withUTriggerHits(a.then, hits, hitCostSum, forceCritical, hitCardIds), ...(a.else !== undefined ? { else: withUTriggerHits(a.else, hits, hitCostSum, forceCritical, hitCardIds) } : {}) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withUTriggerHits(x, hits, hitCostSum, forceCritical, hitCardIds)) })) }
    }
    // 「トラッシュに置いたカードと同じ系統」（BS30-053-3。TargetFilter.sameFamilyAsHitCard）。
    // ヒット札の系統は盤面に残らないので、置く時点で family 軸へ解決して action に載せて運ぶ（state には置かない）。
    // 複数枚ヒットしたときは、先にヒット札1枚を選んでその系統で対象を選ぶ（#968 の確定した読み。和集合にはしない）。
    // 札の選択は既存の chooseActionMode で表し、ヒット札が1枚なら選ばせない。
    // 系統を持たない札は family:[] になり、matchesTarget が誰にも一致しない（不発）
    if ("filter" in a && a.filter !== undefined && a.filter !== null && "sameFamilyAsHitCard" in a.filter && a.filter.sameFamilyAsHitCard === true) {
        const { sameFamilyAsHitCard: _sf, ...restFilter } = a.filter
        const withFamily = (families: string[]): EffectAction =>
            ({ ...a, filter: { ...restFilter, family: families } }) as EffectAction
        const distinct = [...new Set(hitCardIds)]
        if (distinct.length <= 1) return withFamily(distinct[0] !== undefined ? [...getCard(distinct[0]).family] : [])
        const labels = hitLabels(distinct)
        return {
            type: "chooseActionMode",
            modes: distinct.map((cardId, i) => ({ label: `${labels[i]!}の系統`, actions: [withFamily([...getCard(cardId).family])] })),
        }
    }
    // timedEffect の中身も置く時点で解決する。symbolAdd の countCounter・level の upCounter・bp の
    // amountCounter はヒットした札の数へ（BS28-X03・X08・BS30-046）。unblockable の fromMaxCostCounter は従来どおり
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
            // bp の amountCounter も同じく置く時点で固定する（BS30-046-2「ヒットしたUトリガー1回につきBP+5000」。
            // ヒット数は盤面に残らないので BP 計算時に数え直せない）
            if (c.type === "bp" && c.amountCounter === "uTriggerHits") {
                const { amountCounter: _ac, ...rest } = c
                return { ...rest, amount: c.amount * hits }
            }
            // 付与誘発の中の個数も置く時点で解決する（BSC17-002-3「ヒットしたUトリガー1回につき、
            // ブロックされたらライフのコア1個」。grantTrigger の action の中の countCounter へ入る。F8）
            if (c.type === "grantTrigger") return { ...c, action: withUTriggerHits(c.action, hits, hitCostSum, forceCritical, hitCardIds) }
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

// ヒット効果の action 群に「Uトリガーのヒット効果」の印を付ける（BS29-002-2。
// stampUTriggerMill と同じ木の歩き方。印は filter.ts（targetKindsGrant の uTriggerHitOnly）と
// directAttackHandler が読む。XU のヒット効果にも同じ印を付ける。選択待ちを挟んでも印は action に残るので、
// 後から state を読む必要はない）
function stampUTriggerHit(a: EffectAction): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map(stampUTriggerHit) }
    if (a.type === "if") {
        return { ...a, then: stampUTriggerHit(a.then), ...(a.else !== undefined ? { else: stampUTriggerHit(a.else) } : {}) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map(stampUTriggerHit) })) }
    }
    return { ...a, uTriggerHit: true } as EffectAction
}

// XU の段6で積む入れ子の Uトリガーに、外側の Uトリガーが始まった時点で発生源がトラッシュ待機だったかを付ける
// （uTriggerStart が段1の配置の可否で読む。stampUTriggerHit と同じ木の歩き方）
function stampXuOuterStartedWaiting(a: EffectAction, outerStartedWaiting: boolean): EffectAction {
    if (a.type === "uTrigger") return { ...a, xuOuterStartedWaiting: outerStartedWaiting }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => stampXuOuterStartedWaiting(x, outerStartedWaiting)) }
    if (a.type === "if") {
        return { ...a, then: stampXuOuterStartedWaiting(a.then, outerStartedWaiting), ...(a.else !== undefined ? { else: stampXuOuterStartedWaiting(a.else, outerStartedWaiting) } : {}) }
    }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => stampXuOuterStartedWaiting(x, outerStartedWaiting)) })) }
    return a
}

// F5①（BS29-063-3）：このアルティメットのヒットした Uトリガーをクリティカルヒットにする継続効果が、
// 発生源自身か合体中のブレイヴにあって有効か。entryActive が【合体時】（whileCombined）も見る
function hasUTriggerForceCritical(ctx: ActionCtx, self: CardInstance): boolean {
    const { state, owner } = ctx
    // 『合体アタック時』に限定：合体してアタックしている間の Uトリガーだけに効く（BS29-063-3）。
    // whileCombined の継続効果なので、限定しないとアタック時以外の Uトリガー（ブロック時など）にも
    // 効いてしまう。段4での判定は、置き換え（X07-3）の合体アタック判定と同じ形。F5①の判断待ち
    // （段3の窓でブレイヴが外れた場合の読み）は変えない
    if (!(isAttacking(state, self.instanceId) && bravesOf(state.players[owner], self).length > 0)) return false
    for (const source of [self, ...bravesOf(state.players[owner], self)]) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerForceCritical") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            noteCoverage(effect, "uTriggerForceCritical")
            return true
        }
    }
    return false
}

// N3（BS29-X07-3）：ヒット効果の置き換えの継続効果。発生源自身か合体中のブレイヴにあって有効なものを返す
function uTriggerHitReplaceEffect(ctx: ActionCtx, self: CardInstance): { source: CardInstance; effect: Extract<EffectDef, { kind: "uTriggerHitReplace" }> } | null {
    const { state, owner } = ctx
    for (const source of [self, ...bravesOf(state.players[owner], self)]) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "uTriggerHitReplace") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            noteCoverage(effect, "uTriggerHitReplace")
            return { source, effect }
        }
    }
    return null
}

// N3（BS29-X06-4）：Uトリガーの追加発揮の継続効果。発生源自身（アルティメット）にあって有効なものを返す
function uTriggerRepeatEffect(ctx: ActionCtx, self: CardInstance): Extract<EffectDef, { kind: "uTriggerRepeat" }> | null {
    const { state, owner } = ctx
    const level = currentLevel(self).level
    for (const effect of getCard(self.cardId).effects) {
        if (effect.kind !== "uTriggerRepeat") continue
        if (!entryActive(state, owner, self, effect, level)) continue
        noteCoverage(effect, "uTriggerRepeat")
        return effect
    }
    return null
}

// 画面に置いた札とコストの比べ方を見せる（判定は済んだ値をそのまま渡す）
function emitUTriggerView(ctx: ActionCtx, ult: CardInstance, placed: UTriggerProgress["placed"], guarded?: true): void {
    emitEvent(ctx.state, { type: "uTrigger", pid: ctx.owner, ultimateName: ctx.sourceName, ultimateCost: instBaseCost(ult), placed: placed.map((p) => ({ cardId: p.cardId, cost: getCard(p.cardId).cost, hit: p.verdict })), ...(guarded ? { guarded } : {}), logAt: ctx.state.log.length })
}

// 段2 のあと：ヒットなら窓（段3）を挟んで段4 へ
function uTriggerStart(ctx: ActionCtx, action: UTriggerAction): void {
    const { self } = ctx
    if (self === null) return
    // 段1の前に、発生源がまだフィールドにいるかを見る。外側の Uトリガーがトラッシュ待機で始まる場合と、
    // 外側もトラッシュ待機で始まった XU は従来どおり始める（startedWaiting）。それ以外で場にいない
    // （派生の解決で場を離れた XU など）場合は、置くところから行わない（SD28-009-4）
    const startedWaitingOk = isTrashWaiting(self) && action.xuOuterStartedWaiting !== false
    if (!startedWaitingOk && !stillOnField(ctx, self, undefined)) {
        log(ctx.state, `${ctx.sourceName}のUトリガー：発生源がフィールドにいないため行わなかった。`)
        return
    }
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
    // 置いた札の onMilledFromDeck（alsoByOpponentUTrigger 持ちと by:"opponentUTriggerOnly" の札だけ。C2・F8②）。
    // 召喚の確認で中断したら、残りの段（窓・ヒット効果）は再開フレームに積んで答えの後へ回す
    const milled = placedIds.filter((cardId) => getCard(cardId).effects.some((e) => e.kind === "onMilledFromDeck" && e.by !== "source" && (e.alsoByOpponentUTrigger === true || e.by === "opponentUTriggerOnly")))
    if (milled.length > 0) {
        resolveMilledFromDeck(state, opp, milled, undefined, true)
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self.instanceId, action: { ...action, progress: { ...next, stage: n >= 1 ? "window" : "after" } }, actorPid: ctx.owner }])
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
            if (state.pendingChoice) state.pendingChoice.optionCards = hits.map((id) => ({ cardId: id, zone: "trash" as const }))
            return
        }
        return use(cardId, hits[0]!)
    }
    const candidates = counterCandidates(state, opp, hits)
    if (candidates.length === 0) return done()
    requestChoice(state, ctx.owner, `${ctx.sourceName}のUトリガーがヒットしました。【トリガーカウンター】を使いますか？`, [], false, { ...action, progress }, self, "option", [...candidates.map((id) => counterLabel(id, candidates)), DECLINE], opp, undefined, candidates.length > 1 ? { optionCards: [...candidates.map((cardId) => ({ cardId, zone: "hand" as const })), null] } : undefined)
}

const DECLINE = "使わない"
// 候補が1枚なら確認の形（発動する）、2枚以上ならカード名で選ぶ
const counterLabel = (cardId: string, candidates: string[]): string => (candidates.length === 1 ? "発動する" : getCard(cardId).name)
const hitLabels = (hits: string[]): string[] => hits.map((id, i) => (hits.filter((x) => getCard(x).name === getCard(id).name).length > 1 ? `${getCard(id).name}（${i + 1}枚目）` : getCard(id).name))

// 段4：ヒット効果とダブルヒット等を1本の列にし、その後ろに段5 を積む。同じ effectId のまま解決するので C11 の「1回」は出口の派生の列がまとめる
// 段4 のヒット効果（action.hit）と hitBonus を組み立てる。1回きりの記録（usedOncePerGameNames）はここで取る。
// 置き換え（BS29-X07-3）の質問の前後で2回呼ぶので、質問の前には組み立てない（置き換えを選んだ場合は hit が
// 発揮されないので、質問の前に数えてしまうと断ったときに hit が出なくなる）。F5① の forceCritical は
// progress.forceCritical に載せて質問の後まで運ぶ
function buildUTriggerHitActions(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress, forceCritical: boolean, skipOnceRecord = false): { hit: EffectAction[]; bonus: EffectAction[] } {
    const { self, owner, state } = ctx
    if (self === null) return { hit: [], bonus: [] }
    const placed = progress.placed
    const n = placed.filter((p) => p.verdict === "hit").length
    const hitCostSum = placed.filter((p) => p.verdict === "hit").reduce((sum, p) => sum + uTriggerHitCardJudgedCost(ctx, p.cardId, progress), 0)
    if (!(n >= 1 && stillOnField(ctx, self, progress) && progress.guardedAll !== true && !instEffectsSuppressed(self) && !instNonContinuousEffectsSuppressed(self))) return { hit: [], bonus: [] }
    // ヒット効果をゲーム中に同名で1回だけ（BS28-065。Q19291：反転しても発揮したものとして数える。
    // ガード・不ヒット・場離れは数えない）。2回目以降はヒット効果を積まないが、hitFired は立てたまま
    // （窓とほかの「Uトリガーがヒットしたとき」は引き続き発揮する。Q19292）
    // 借りた Uトリガー（BS30-058-3）は、記録する名前・持ち主を借り元のカード名・持ち主にする
    // （効果は借り元のものなので、借り元が既に使っていたら借りても発揮しないし、借りて発揮したら借り元も使えなくなる）
    const onceName = action.hitOncePerGameByName === true ? (action.oncePerGameName ?? getCard(self.cardId).name) : undefined
    const onceOwner = action.oncePerGameOwner ?? owner
    const used = onceName !== undefined && (state.players[onceOwner].usedOncePerGameNames ?? []).includes(onceName)
    if (used) return { hit: [], bonus: [] }
    // 置き換え（BS29-X07-3）で hit が発揮されないときは記録を使わない：置き換えたのに「ゲーム中1回」を
    // 使ってしまうと、次のヒットで hit が出なくなる。断った・条件が崩れて hit が発揮されるときは記録する
    if (onceName !== undefined && !skipOnceRecord) {
        const names = state.players[onceOwner].usedOncePerGameNames ?? []
        state.players[onceOwner].usedOncePerGameNames = [...names, onceName]
    }
    const hit = action.hit.map((a) => stampUTriggerHit(withHitSummonCount(ctx, stampUTriggerMill(withUTriggerHits(a, n, hitCostSum, forceCritical, placed.filter((p) => p.verdict === "hit").map((p) => p.cardId))))))
    const bonus: EffectAction[] = []
    for (const b of action.hitBonus ?? []) {
        // pick があるときは、ヒットした札のうち pick に合う枚数だけで need と比べる（"all" は置いた枚数 count との一致）。
        // クリティカルヒットの強制（F5①）があるときは、ヒットした札すべてが pick に合うものとして数える
        const m = forceCritical === true ? n : b.pick ? placed.filter((p) => p.verdict === "hit" && matchesPick(p.cardId, b.pick)).length : n
        if (b.need === "all" ? m === action.count : m >= b.need) bonus.push(...b.actions.map((a) => stampUTriggerHit(stampUTriggerMill(withUTriggerHits(a, n, hitCostSum, forceCritical, placed.filter((p) => p.verdict === "hit").map((p) => p.cardId))))))
    }
    return { hit, bonus }
}

// ヒット効果の列を解決する前に、相手のデッキ破棄効果発揮前マジック（BS41-092）を1回だけ確認する。
// 【トリガーカウンター】の後（ガードされたら hitActions は空なので聞かない）に呼ぶ
function resolveUTriggerHitSequence(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress, hitActions: EffectAction[]): void {
    const seq: EffectAction = { type: "sequence", actions: [...hitActions, { ...action, progress }] }
    if (
        hitActions.length > 0 &&
        tryOfferMillInterruptForAction(ctx.state, ctx.owner, ctx.self, seq, {
            targetInstanceId: ctx.targetInstanceId,
            sourceColors: ctx.srcColors,
            sourceType: ctx.srcType,
            sourceCardId: ctx.sourceCardId,
            sourceInstanceId: ctx.srcInstanceId,
            usedVia: ctx.usedVia,
            paidWithSoulCore: ctx.paidWithSoulCore,
            soulCoreAtLeave: ctx.soulCoreAtLeave,
            treatOwnLifeAs: ctx.treatOwnLifeAs,
            burstTrackId: ctx.burstTrackId,
        })
    ) {
        return
    }
    if (hitActions.length >= 2) {
        // Q17281・Q17282：Uトリガーのヒット効果と追加ヒットは同時発揮。
        // 最初のヒット効果で【天魔・影武者】の②が選ばれたら残りの追加ヒットもまとめて opponentIsSelf にするため
        // uTriggerSimultaneousOf を付け、発生源が消滅しても追加ヒットは止まらないようにする
        const { state, owner, self, srcColors, srcType } = ctx
        const effectId = state.currentEffectSource?.effectId
        const scope = currentRecordScope(state)
        const afterAction: EffectAction = { ...action, progress }
        const items: { act: EffectAction; sim: boolean }[] = [
            ...hitActions.map((act) => ({ act, sim: true })),
            { act: afterAction, sim: false },
        ]
        resolveInOrder(state, items, {
            resolve: (item) => {
                state.recordScope = scope
                ctx.resolve(item.act)
            },
            frame: (item) => ({
                kind: "action" as const,
                selfInstanceId: self ? self.instanceId : null,
                action: item.act,
                actorPid: owner,
                recordScope: scope,
                ...(item.sim && effectId !== undefined ? { uTriggerSimultaneousOf: effectId } : {}),
                ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            }),
        })
        return
    }
    ctx.resolve(seq)
}

// 段4 のヒット効果の置き換え（BS29-X07-3）の答え。置き換えは action.hit だけを差し替え、hitBonus は残す。
// 断ったときはターン1回を使わない（u02 の作法）。受けたときだけ枠を取り、atTurnEnd を予約する
function uTriggerHitReplace(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { self, owner, state, chosenOption } = ctx
    if (self === null) return
    const next: UTriggerProgress = { ...progress, stage: "after" }
    const accept = chosenOption === REPLACE_LABEL
    const replace = uTriggerHitReplaceEffect(ctx, self)
    // 置き換えの発生源が場を離れるなどして条件が崩れたら、置き換えなしの通常の段4 へ（断ったのと同じ扱い）
    const stillOk = replace !== null && stillOnField(ctx, self, progress) && progress.guardedAll !== true
    // 置き換えるときは hit が発揮されないので、同名ゲーム中1回の記録は使わない（skipOnceRecord）。
    // hitBonus は置き換えても残るので、bonus の組み立て自体は行う
    const { hit, bonus } = buildUTriggerHitActions(ctx, action, next, progress.forceCritical === true, accept && stillOk && replace !== null)
    const reversed = timedContentsOn(ctx.state, self).some((c) => c.type === "uTriggerHitReversed")
    if (accept && stillOk && replace !== null) {
        if (replace.effect.onceScope === "name") markOnceUsed(state, owner, replace.source, replace.effect, "triggeredUsedTurn")
        // replace.effect.action は既に atTurnEnd（X07-3 の action そのもの）。もう1段包むと
        // 記録が atTurnEnd のまま残り、endTurn で再記録されるだけで解決されない
        resolveUTriggerHitSequence(ctx, action, next, [replace.effect.action, ...(reversed ? bonus.map(reverseHit) : bonus)])
        return
    }
    const all = reversed ? [...hit, ...bonus].map(reverseHit) : [...hit, ...bonus]
    resolveUTriggerHitSequence(ctx, action, next, all)
}

const REPLACE_LABEL = "置き換える"
const REPLACE_DECLINE = "置き換えない"

function uTriggerHitEffects(ctx: ActionCtx, action: UTriggerAction, progress: UTriggerProgress): void {
    const { self, owner, state } = ctx
    if (self === null) return
    const placed = progress.placed
    const n = placed.filter((p) => p.verdict === "hit").length
    // 「ヒットしたカードのコスト」の参照も uTriggerPlacedCostBonus の加算込みで数える（BS25-033-2 の読み。
    // 払い（BS25-069-2）の+2も同じく効く）。判定は UTriggerProgress に verdict しか載せられない
    // （effectAction.ts は別単位の管轄）ため、ここで加算を読み直す。窓（段3）を挟んで発生源が場を
    // 離れた場合は判定時と値が変わりうる（既知の限界）
    const hitCostSum = placed.filter((p) => p.verdict === "hit").reduce((sum, p) => sum + uTriggerHitCardJudgedCost(ctx, p.cardId, progress), 0)
    const forceCritical = hasUTriggerForceCritical(ctx, self)
    if (forceCritical) progress.forceCritical = true
    const canFireHit = n >= 1 && stillOnField(ctx, self, progress) && progress.guardedAll !== true && !instEffectsSuppressed(self) && !instNonContinuousEffectsSuppressed(self)
    if (canFireHit) {
        progress.hitFired = true
        log(ctx.state, `${ctx.sourceName}のUトリガー：ヒット（${n}枚）。`)
    } else if (n === 0 && placed.length > 0) log(ctx.state, `${ctx.sourceName}のUトリガー：ヒットしなかった。`)
    // N3（BS29-X07-3）：ヒット効果の置き換え。合体アタック時の Uトリガーで、ヒットしたカードがすべて
    // コスト4以下（maxHitCardCost。uTriggerHitCost 条件と同じ値で見る）なら、ヒット効果（action.hit）の
    // かわりにターン終了時の効果を予約するか持ち主に聞く。hitBonus は置き換えず残す。断ってもターン1回は使わない
    if (canFireHit && action.hit.length > 0) {
        const replace = uTriggerHitReplaceEffect(ctx, self)
        if (replace !== null) {
            const allCheap = placed.filter((p) => p.verdict === "hit").every((p) => uTriggerHitCardJudgedCost(ctx, p.cardId, progress) <= replace.effect.maxHitCardCost)
            const combinedAttack = isAttacking(state, self.instanceId) && bravesOf(state.players[owner], self).length > 0
            const onceUsed = replace.effect.onceScope === "name" && isOnceUsed(state, owner, replace.source, replace.effect, "triggeredUsedTurn")
            if (allCheap && combinedAttack && !onceUsed) {
                if (!state.interactiveTargets) {
                    // 非対話では置き換えを自動選択する（確認式の自動解決の簡略化）
                    uTriggerHitReplace({ ...ctx, chosenOption: REPLACE_LABEL }, action, { ...progress, stage: "hitReplace" })
                    return
                }
                requestChoice(state, owner, `${getCard(replace.source.cardId).name}：${ctx.sourceName}のUトリガーのヒット効果のかわりに、ターン終了時の効果を予約しますか？`, [], false, { ...action, progress: { ...progress, stage: "hitReplace" } }, self, "option", [REPLACE_LABEL, REPLACE_DECLINE], owner)
                return
            }
        }
    }
    const { hit, bonus } = buildUTriggerHitActions(ctx, action, progress, forceCritical)
    const reversed = timedContentsOn(ctx.state, self).some((c) => c.type === "uTriggerHitReversed")
    resolveUTriggerHitSequence(ctx, action, progress, reversed ? [...hit, ...bonus].map(reverseHit) : [...hit, ...bonus])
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
    // 段6：XU（C14）は派生がすべて解決した後。ガードされていても、デッキが0枚でも行う（Q818・Q836）。
    // XU のヒット効果にも Uトリガーのヒット効果の印を付ける（BS29-002-2）
    // N3（BS29-X06-4）：Uトリガーの追加発揮。段6 のあと、紫シンボルの数を数え直し、まだ足りなければ
    // settleDerived を挟んでもう1回 Uトリガーを始める（Q19359〜Q19362）。ガードされても追加発揮は
    // 止まらない（Q19361）。回数は action 側（uTriggerRepeatCount）に持つ
    const repeatActions: EffectAction[] = []
    if (self !== null && stillOnField(ctx, self, progress)) {
        const repeat = uTriggerRepeatEffect(ctx, self)
        if (repeat !== null) {
            const done = action.uTriggerRepeatCount ?? 0
            const limit = countSymbols(state.players[owner], [repeat.symbolColor])
            if (done < limit) {
                const { progress: _p, ...rest } = action
                repeatActions.push({ type: "settleDerived" }, { ...rest, uTriggerRepeatCount: done + 1 })
            }
        }
    }
    // 段6：XU は発生源がまだフィールドにいるときだけ行う（SD28-009-4。2026-11-27 ユーザー確認）。
    // repeat（N3）の分岐は従来どおり stillOnField で包む。入れ子の Uトリガーには外側の startedWaiting を
    // 運び、派生の解決で場を離れた場合に段1の配置から行わないよう uTriggerStart が読む
    if (action.xu && action.xu.length > 0 && self !== null && stillOnField(ctx, self, progress)) ctx.resolve({ type: "sequence", actions: [{ type: "settleDerived" }, ...action.xu.map((x) => stampXuOuterStartedWaiting(stampUTriggerHit(x), progress.startedWaiting === true)), ...repeatActions] })
    else if (repeatActions.length > 0) ctx.resolve({ type: "sequence", actions: repeatActions })
}

// N1（BS30-058-3）：ほかのアルティメットの『アタック時』Uトリガーを借りて、発生源（合体アルティメット）の
// Uトリガーとして発揮する。借り先はこのアルティメット以外のお互いのフィールドのアルティメット。
// Lv・【合体時】などの条件は借り元の個体で判定する（Q20507・Q20508）。バトル時のエントリは
// 『バトル時』を『アタック時』に読み替える確定規則（TIMING_CHART §1.9）により、合体アタック時に選んで
// その場で発揮する（遅らせない。Q20504）。XUだけのエントリは借りられない（Q20506）。
// ヒット判定はホスト（発生源）のコストで行う（Q20502）。「アタックごとに1つだけ」（Q20509）は、
// 借りるエントリ自体が合体アタック時のトリガーであることで満たされる。
type BorrowUTriggerAction = Extract<EffectAction, { type: "borrowUTrigger" }>
type BorrowCandidate = { inst: CardInstance; pid: PlayerId; entry: Extract<EffectDef, { kind: "triggered" }> }

export function resolveBorrowUTrigger(ctx: ActionCtx, action: BorrowUTriggerAction): void {
    const { state, owner, opp, self, sourceName, targetInstanceId, chosenOption } = ctx
    if (self === null) return
    const candidates: BorrowCandidate[] = []
    for (const pid of uniquePids(owner, opp)) {
        for (const inst of state.players[pid].field.ultimates) {
            if (inst.instanceId === self.instanceId) continue
            const level = currentLevel(inst).level
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "triggered") continue
                if (effect.trigger !== "onAttack" && effect.trigger !== "onBattleStart") continue
                if (effect.action.type !== "uTrigger") continue
                // XUだけ（hit が空）のエントリは借りられない（Q20506）。XUを含む Uトリガーは借りられる
                if (effect.action.hit.length === 0) continue
                if (!entryActive(state, pid, inst, effect, level)) continue
                candidates.push({ inst, pid, entry: effect })
            }
        }
    }
    if (candidates.length === 0) {
        log(state, `${sourceName}：借りられるUトリガーがなかった。`)
        return
    }
    // 借りる元のカードを選ぶ（対話で2枚以上あるときだけ聞く。1枚ならそのまま。BS13-049 と同じ形）
    const uniqueIds = [...new Set(candidates.map((c) => c.inst.instanceId))]
    if (targetInstanceId === undefined && action.borrowInstanceId === undefined && state.interactiveTargets && uniqueIds.length >= 2) {
        requestChoice(state, owner, `${sourceName}：借りるUトリガーを選んでください`, uniqueIds, false, { type: "borrowUTrigger" }, self)
        return
    }
    const pickedId = targetInstanceId ?? action.borrowInstanceId ?? uniqueIds[0]!
    const groups = candidates.filter((c) => c.inst.instanceId === pickedId)
    if (groups.length === 0) return
    if (groups.length === 1) {
        fireBorrowedUTrigger(ctx, self, groups[0]!)
        return
    }
    // 1枚に借りられるエントリが2つ以上あるときは、どのエントリかを選ぶ（対話のときだけ聞く）
    const labels = borrowUTriggerLabels(groups)
    if (chosenOption !== undefined) {
        const picked = groups[labels.indexOf(chosenOption)]
        if (picked) fireBorrowedUTrigger(ctx, self, picked)
        return
    }
    if (state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：${getCard(groups[0]!.inst.cardId).name}のどのUトリガーを借りますか？`, [], false, { type: "borrowUTrigger", borrowInstanceId: pickedId }, self, "option", labels)
        return
    }
    fireBorrowedUTrigger(ctx, self, groups[0]!)
}

// 1枚の借り先にある複数エントリの選択肢。Lvで区別できなければ「効果N」にする
// （BS13-049 の borrowOptionLabels と同じ考え方）
function borrowUTriggerLabels(groups: BorrowCandidate[]): string[] {
    const bases = groups.map((g) => {
        const lv = g.entry.levels
        return lv === null || lv === undefined ? "Uトリガー" : `Uトリガー（Lv${lv.join("・")}）`
    })
    if (new Set(bases).size === bases.length) return bases
    return groups.map((_, i) => `効果${i + 1}`)
}

function fireBorrowedUTrigger(ctx: ActionCtx, host: CardInstance, candidate: BorrowCandidate): void {
    const { state, owner } = ctx
    const lender = candidate.inst
    const ut = candidate.entry.action
    if (ut.type !== "uTrigger") return
    log(state, `${state.players[owner].name}は${ctx.sourceName}の効果として、${getCard(lender.cardId).name}のUトリガーを借りて発揮した。`)
    // 借りた Uトリガーをホストのものとして解決する（self＝ホスト。ヒット判定はホストのコスト、
    // 置くのはホストの持ち主の相手のデッキ、ヒット効果の「自分」はホストの持ち主）。
    // hitOncePerGameByName の記録だけ、借り元のカード名・持ち主で取る
    ctx.resolve(
        {
            type: "uTrigger",
            count: ut.count,
            hit: ut.hit,
            ...(ut.hitBonus !== undefined ? { hitBonus: ut.hitBonus } : {}),
            ...(ut.xu !== undefined ? { xu: ut.xu } : {}),
            ...(ut.hitOncePerGameByName === true
                ? { hitOncePerGameByName: true as const, oncePerGameName: getCard(lender.cardId).name, oncePerGameOwner: candidate.pid }
                : {}),
            ...(ut.uTriggerRepeatCount !== undefined ? { uTriggerRepeatCount: ut.uTriggerRepeatCount } : {}),
        },
        { self: host },
    )
}
