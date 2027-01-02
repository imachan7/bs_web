// スピリットを手札・デッキに戻す（バウンス）：戻す待機・「戻るとき／戻ったとき」の誘発・まとめての移動
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { isReturnWaiting } from "../../../shared/rules/waiting"
import { cardSelfCantReturnOrSwap, cardSelfImmuneInZone } from "../../../shared/rules/cardSelfImmunity"
import { bounceDenial, bounceRedirectToDeckBottom, reviveOnReturnStay, reviveOnReturnRedirect } from "./bounceGate"
import { isOwnEffectsSuppressedByRemoval } from "./removal"
import type { Pierce } from "../../../shared/rules/pierce"
import { suspendBounceRedirectChoiceIfNeeded } from "./bounceRedirectChoice"
import { collectBounceStayItems, suspendBounceStayChoiceIfNeeded } from "./bounceStayChoice"
import { collectBounceLeaveRebirths } from "./rebirth"
import { collectBounceLeaveKongenKaiki } from "./kongenKaiki"
import { suspendBounceRedirectOrder } from "./bounceRedirectOrder"
import { moveReturnedNexusIfNexus, returnBurstToDeckBottom, suspendReturnMoveOrderIfNeeded } from "./returnMoveOrder"
import { effectSources, effectiveBp, instKind, battlers } from "../../../shared/rules"
import { timedContentsOn } from "../../../shared/rules/constraints"
import { onDeckInsertAt } from "./zones/deckFaceUp"
import { pushDeckBottomWithTegamotoOffer } from "./zones/deckBottomToTegamoto"
import type { CardInstance, CardType, GameState, PlayerId, ResumeFrame } from "../type"
import type { BounceRedirectThen } from "../types/cardInstance"
import { currentLevel, getCard, log, opponentOf, pushResumeFrames, resolveInOrder, findBattler, findNexus } from "./GameState"
import type { CollectedTrigger } from "./blockDeclared"
import { fireFieldEventTriggers, groupOnceUsed } from "./fieldEventTriggers"
import { mergeCollectedByKey } from "./derivedSettle"
import { fireLeaveField } from "./triggers"
import { detachBravesOnLeave, flushBraveKeeps, queueBraveOnlyLeave } from "./brave"
import { braveMayGoToTegamoto } from "./braveLeaveReplace"
import { recordLeftBp, recordLeftCost } from "./record"
import { isTokenCard } from "../../../shared/cardDb"
import { leaveField } from "./leaveField"
import { returnCardsToDeckWithOrder, takeKourinOrigins } from "./keywords/kourin"
import { runKourinLeaveSummon } from "./keywords/kourinLeaveSummon"
import { instAllCosts, instBaseCost, instColors, timedPlayerRules } from "../../../shared/rules"
import { resolveOwnSpiritLeftByOpponentHandMagic } from "./summonOnOpponentAction"
import { randomId } from "../../../shared/randomId"
import { emitEvent, leavingCoresPartialCount, refreshLevelAsOverrides, requestChoice, resolveAction } from "./EffectModules"
import { soulCoreOnInstance } from "./soulCore"
import { returnByOpponentHandItems, selfReturnedToHandFreeSummonAction } from "./handFreeSummon"
import { leftByOpponentHandItems } from "./tenseiHandSummon"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { grantedFamilies } from "./removal"
import { byOpponentSpiritOf } from "./leaveCause"
import { addToHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

// **その場では移さず、バウンス待機状態にするだけ**（バトスピ Wiki「バウンスについて」）。
// 「手札に戻ったとき」の誘発と実際の移動は、戻す効果の解決が終わってから
// flushBounces がまとめて行う（誘発が先）。破壊ではないため onDestroy は誘発しない。
export function returnSpiritToHand(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    // 効果の発生源カード名。渡すとログとイベントに載せる（何の効果で戻ったのかを対戦者が追えるように）
    sourceName?: string,
    coresToTrash?: true | number,
    pierce?: Pierce,
): boolean {
    const opts = coresToTrash !== undefined || pierce !== undefined ? { ...(coresToTrash !== undefined ? { coresToTrash } : {}), ...(pierce !== undefined ? { pierce } : {}) } : undefined
    const ok = markBounce(state, ownerPid, inst, "hand", sourceName, opts)
    flushBounces(state)
    return ok
}

// バウンス待機状態にする。フィールドには留めたまま印だけ付ける。
// **すでに待機中なら何もしない**（同じカードを2つの効果が戻そうとしても1回しか戻らない）。
//
// **1つの効果で複数体を戻すときはこれを直接呼び、最後に flushBounces を1回呼ぶ**。
// そうすると「全員を待機にしてから、まとめて『戻るとき／戻ったとき』を解決し、その後で移す」というルールどおりになる
// （1体ずつ戻すと、1体目の誘発が2体目以降の対象を変えてしまう）。
// 1体だけ戻す場合は returnSpiritToHand 等がその場で flush するので結果は変わらない
// いま解決中の効果の持ち主に「手札に戻る先をデッキの上へ」が張られているか
// （GameState.currentEffectSource が効果の持ち主を指す。効果の解決中でなければ常に false）
function bouncesToDeckTop(state: GameState): boolean {
    const pid = state.currentEffectSource?.pid
    if (pid === undefined) return false
    return timedPlayerRules(state, pid).some((c) => c.type === "bounceToDeckTopForPid")
}

// return アクションの braveCantRemain を、その解決の間だけ markBounce へ届ける（戻す経路が多く、引数で通すと全部の呼び出しを直すことになる）
let bounceBraveCantRemain = false
export function withBounceBraveCantRemain(on: boolean, run: () => void): void {
    const saved = bounceBraveCantRemain
    bounceBraveCantRemain = on
    try {
        run()
    } finally {
        bounceBraveCantRemain = saved
    }
}

// return アクションの suppressLeaveEffects を、その解決の間だけ markBounce へ届ける（F49-16・BS49-RV004）
let bounceSuppressLeaveEffects = false
export function withBounceSuppressLeaveEffects(on: boolean, run: () => void): void {
    const saved = bounceSuppressLeaveEffects
    bounceSuppressLeaveEffects = on
    try {
        run()
    } finally {
        bounceSuppressLeaveEffects = saved
    }
}

// 相手側に「相手のスピリット/アルティメットがフィールドを離れるとき」（opponentSpiritLeftField）の
// エントリがあり、いまのステップ・ターンで集まりうるか（F3435-32・#2607②）。
// 集まるかどうかを正確に予言するのではなく、集まる可能性があれば true にする（Lv・主体の絞り・
// 「ターンに1回」の使用済みなどは見ない）。true でも実際には集まらなければ、
// flushBouncesAfterOrder が今までの流れへ戻す。false のときは戻しの流れを1行も変えない
function leftFieldWatcherHasEntry(state: GameState, watcher: PlayerId): boolean {
    for (const source of effectSources(state, watcher)) {
        const grantedEntries = timedContentsOn(state, source).flatMap((c) =>
            c.type === "grantEntry" ? ("entry" in c ? [c.entry] : getCard(c.cardId).effects.filter((e) => e.id === c.effectId)) : [],
        )
        for (const effect of [...getCard(source.cardId).effects, ...grantedEntries]) {
            if (effect.kind !== "fieldEvent" || effect.event !== "opponentSpiritLeftField") continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.excludePhase !== undefined && state.phase === effect.excludePhase) continue
            if (effect.turn === "own" && watcher !== state.turnPlayer) continue
            if (effect.turn === "opponent" && watcher === state.turnPlayer) continue
            return true
        }
    }
    return false
}

// この戻しで「フィールドに残る」を誘発の列へ遅らせるべきか（Q18281：残ると離れるときの順番は
// ターンプレイヤーが決める）。行き先は手札・手元・デッキだけ（Q18280）
function stayDeferredFor(state: GameState, ownerPid: PlayerId, inst: CardInstance, to: string): boolean {
    if (to !== "hand" && to !== "tegamoto" && to !== "deckTop" && to !== "deckBottom") return false
    const cardType = getCard(inst.cardId).type
    if (cardType !== "spirit" && cardType !== "ultimate") return false
    return leftFieldWatcherHasEntry(state, opponentOf(ownerPid))
}

export function markBounce(state: GameState, ownerPid: PlayerId, inst: CardInstance, to: "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "trash" | "excluded", sourceName?: string, orderOpts?: { orderAfterTriggers?: true; orderChooser?: PlayerId; coresToTrash?: true | number; skipDeckOrderPick?: true; pierce?: Pierce }): boolean {
    const player = state.players[ownerPid]
    if (!battlers(player).some((s) => s.instanceId === inst.instanceId)) return false
    if (isReturnWaiting(inst)) return false
    const denied = bounceDenial(state, ownerPid, inst, to, false, orderOpts?.pierce)
    if (denied) {
        log(state, `${getCard(inst.cardId).name}は手札に戻らなかった（${denied}）。`)
        return false
    }
    // kind:"reviveOnDestroy".alsoOnReturn（BS19-X02）：相手の効果で戻されるときも復活して場に残る。
    // ただし相手の「フィールドを離れるとき」が集まりうるときは、ここで即適用せず誘発の列へ遅らせる
    // （F3435-32・Q18281。非任意でも選べるのは順番だけで、残ること自体は断れない）
    const srcPidEarly = state.currentEffectSource?.pid
    const deferStay = srcPidEarly !== undefined && srcPidEarly !== ownerPid && stayDeferredFor(state, ownerPid, inst, to)
    if (!deferStay && to !== "burst" && srcPidEarly !== undefined && srcPidEarly !== ownerPid && reviveOnReturnStay(state, ownerPid, inst, to, bounceSuppressLeaveEffects)) {
        return false
    }
    // 解決中の効果の持ち主が「このターンの間、自分の効果で手札に戻るスピリットは持ち主のデッキの上に戻る」を張っていれば、
    // 手札への戻しをデッキの上へ振り替える。手札への戻しはすべてここを通るので、「〜を手札に戻すことで」のコスト支払いも同じ扱いになる。
    // opponentBounceToDeckBottom（BS31-X04-3）と重なったときはデッキの下が優先する。
    // 矛盾する効果は後から発揮した効果が優先し（確定規則306行目）、BS13-079 ヴァニシングデイは
    // メインのマジック、X04-3 はアタックステップの効果なので X04-3 が必ず後になる（2026-12-13 ユーザー回答）。
    // そのためデッキの上への書き換えの後に N3 の判定を置き、元の行き先が手札なら上書きする
    const srcPid = state.currentEffectSource?.pid
    let dest = to === "hand" && bouncesToDeckTop(state) ? "deckTop" as const : to
    const redirected = to === "hand" && bounceRedirectToDeckBottom(state, ownerPid, inst)
    if (redirected) dest = "deckBottom"
    let redirectThen: BounceRedirectThen | undefined
    if (to !== "burst" && srcPid !== undefined && srcPid !== ownerPid) {
        const red = reviveOnReturnRedirect(state, ownerPid, inst, to, bounceSuppressLeaveEffects)
        if (red !== null) {
            dest = red.dest
            redirectThen = red.then
        }
    }
    const negatedDuringMark = inst.negatedDuringAction === true || battlers(player).some((s) => s.negatedDuringAction === true)
    const bySpirit = byOpponentSpiritOf(state, ownerPid, undefined)
    const suppressLeave = bounceSuppressLeaveEffects || isOwnEffectsSuppressedByRemoval(state, ownerPid, inst, "return", undefined)
    inst.waiting = { kind: "return", event: inst.instanceId, to: dest, ...(bySpirit !== undefined ? { byOpponentSpirit: bySpirit } : {}), ...(srcPid !== undefined && srcPid !== ownerPid ? { byOpponent: true as const } : {}), ...(state.currentEffectSource?.burst === true && srcPid !== undefined && srcPid !== ownerPid ? { byOpponentBurst: true as const } : {}), ...(srcPid !== undefined ? { sourcePid: srcPid } : {}), ...(state.currentEffectSource?.type !== undefined ? { sourceType: state.currentEffectSource.type } : {}), ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}), ...(state.currentEffectSource?.instanceId !== undefined ? { sourceInstanceId: state.currentEffectSource.instanceId } : {}), ...(state.currentEffectSource?.cardId !== undefined ? { sourceCardId: state.currentEffectSource.cardId } : {}), ...(state.currentEffectSource?.effectDefId !== undefined ? { sourceEffectDefId: state.currentEffectSource.effectDefId } : {}), ...(bounceBraveCantRemain ? { braveCantRemain: true as const } : {}), ...(suppressLeave ? { suppressLeaveEffects: true as const } : {}), ...(negatedDuringMark ? { negatedDuringMark: true as const } : {}), ...(deferStay ? { stayDeferred: true as const, stayDeferredTo: to as "hand" | "deckTop" | "deckBottom" | "tegamoto" } : {}), ...(orderOpts?.coresToTrash !== undefined ? { coresToTrash: orderOpts.coresToTrash } : {}), ...(redirected ? { bounceRedirect: true as const, bounceOrderChooser: srcPid ?? ownerPid } : {}), ...(redirectThen !== undefined ? { redirectThen } : {}), ...(orderOpts?.orderAfterTriggers ? { orderAfterTriggers: true as const } : {}), ...(orderOpts?.orderChooser !== undefined ? { orderChooser: orderOpts.orderChooser } : {}), ...(orderOpts?.skipDeckOrderPick ? { skipDeckOrderPick: true as const } : {}) }
    recordLeftCost(state, inst.cardId, instBaseCost(inst))
    if (instKind(inst) === "spirit" || instKind(inst) === "ultimate") recordLeftBp(state, inst.cardId, effectiveBp(state, ownerPid, inst))
    if (sourceName !== undefined) bounceSourceNames.set(inst.instanceId, sourceName)
    return true
}

// バウンスの発生源カード名（ログ用）。CardInstance に持たせると盤面の状態が増えるので、
// **待機中だけの一時情報**としてここに置く（flushBounces が使い終わったら消す）
const bounceSourceNames = new Map<string, string>()
// 戻す待機のカードが破壊の待機に変わったとき、戻す効果の発生源名を捨てる（removal.ts の destroySpirit から呼ぶ）
export function forgetBounceSource(instanceId: string): void {
    bounceSourceNames.delete(instanceId)
}

// 戻す待機のカードについて、誘発を1本の列で解決してから、まとめて移す（PENDING_STATE §3 C3。破壊の待機と違うのは行き先だけ）。
// 戻す効果の解決が終わった時点で呼ぶ。1体戻すごとに誘発していると、その誘発が2体目以降の対象を変えてしまう
//
// order（instanceId の列）を渡すと**その順に移す**。プレイヤーが決めた順番がデッキの並びに出る効果（好きな順番でデッキの下に戻す）で使う。
// 列に無いものはフィールドの並び順で、そのあとに続く
export function flushBounces(state: GameState, order?: string[], declined?: string[], noDeferStays?: true): void {
    // 効果の中では流さない。効果の出口（derivedSettle）が全部の待機をまとめて1本の列にする（DERIVED_AFTER_EFFECT §8）。
    // 移す順番は待機に控えておく
    if (state.currentEffectSource?.effectId !== undefined) {
        order?.forEach((id, i) => {
            for (const pid of ["p1", "p2"] as PlayerId[]) {
                const inst = findBattler(state.players[pid], id) ?? nexusInstances(state.players[pid]).find((n) => n.instanceId === id)
                const w = inst?.waiting
                if (w?.kind === "return") w.rank = i
            }
        })
        return
    }
    const fresh: { pid: PlayerId; inst: CardInstance }[] = []
    const freshBursts: PlayerId[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...state.players[pid].field.combinedBraves]) {
            if (inst.waiting?.kind === "return" && inst.waiting.resolving !== true) fresh.push({ pid, inst })
        }
        const bw = state.players[pid].burstWaiting
        if (bw?.kind === "return" && bw.resolving !== true) freshBursts.push(pid)
    }
    if (fresh.length === 0) {
        for (const pid of freshBursts) {
            const bw = state.players[pid].burstWaiting
            delete state.players[pid].burstWaiting
            if (bw) returnBurstToDeckBottom(state, pid, bw.sourceName)
        }
        return
    }
    const ranked = fresh.filter((m) => m.inst.waiting?.kind === "return" && m.inst.waiting.rank !== undefined).sort((a, b) => (a.inst.waiting as { rank: number }).rank - (b.inst.waiting as { rank: number }).rank)
    if (order === undefined && ranked.length > 0) order = ranked.map((m) => m.inst.instanceId)
    // 相手の「フィールドを離れるとき」が集まりうるときは、「残る」（非任意・任意とも）をここで
    // 適用・確認せず、誘発の列に並べる（F3435-32・Q18281）。集まらなければ今までの流れのまま
    const deferStays =
        noDeferStays !== true &&
        fresh.some((m) => m.inst.waiting?.kind === "return" && m.inst.waiting.stayDeferred === true) &&
        fresh.some((m) => m.inst.waiting?.kind === "return" && stayDeferredFor(state, m.pid, m.inst, m.inst.waiting.to))
    if (!deferStays) {
        // negateOpponentEffectsDuringResolve で markBounce 中だけ相手効果が無効化されていた個体は、
        // 解除後のここで「フィールドを離れるとき残る」（reviveOnDestroy.alsoOnReturn の非任意）を発揮させる（Q17164）。
        // 列へ遅らせた個体（stayDeferred）も、集まらないと分かったらここで同じく適用する
        for (const { pid, inst } of fresh) {
            const w = inst.waiting
            if (w?.kind !== "return" || w.resolving === true || (w.negatedDuringMark !== true && w.stayDeferred !== true) || w.byOpponent !== true || w.to === "burst") continue
            if (reviveOnReturnStay(state, pid, inst, w.stayDeferredTo ?? w.to, w.suppressLeaveEffects === true)) {
                delete inst.waiting
                forgetBounceSource(inst.instanceId)
            }
        }
        if (suspendBounceStayChoiceIfNeeded(state, fresh, order, declined)) return
    }
    const remaining = fresh.filter((m) => m.inst.waiting?.kind === "return" && m.inst.waiting.resolving !== true)
    if (remaining.length === 0) {
        for (const pid of freshBursts) {
            const bw = state.players[pid].burstWaiting
            delete state.players[pid].burstWaiting
            if (bw) returnBurstToDeckBottom(state, pid, bw.sourceName)
        }
        return
    }
    if (suspendBounceRedirectChoiceIfNeeded(state, remaining, order)) return
    // 振り替え分が2体以上ある組は、「戻ったとき」系の誘発より前に順番を聞く。
    // 1体だけ・非対話・勝敗決定後は聞かず、今の流れのまま（非対話は集めた順）。
    // 別の選択待ちが立っているときは上書きせず、再開スタックに積んでその答えの後に順番を聞く
    // （順番は戻す効果を使った人が決める。確定規則285行目）。待機のまま移さないので、
    // 答えるまでの間に場が変わった個体は、再開時の集め直しで自然に外れる
    if (state.interactiveTargets && !state.winner) {
        const decided = new Set(order ?? [])
        const groups: { chooser: PlayerId; ownerPid: PlayerId; to: "deckTop" | "deckBottom"; ids: string[] }[] = []
        for (const m of remaining) {
            const w = m.inst.waiting
            if (w?.kind !== "return" || w.bounceRedirect !== true || (w.to !== "deckTop" && w.to !== "deckBottom") || w.rank !== undefined || decided.has(m.inst.instanceId)) continue
            const chooser = w.bounceOrderChooser ?? m.pid
            const to: "deckTop" | "deckBottom" = w.to
            const group = groups.find((g) => g.chooser === chooser && g.ownerPid === m.pid && g.to === to)
            if (group) group.ids.push(m.inst.instanceId)
            else groups.push({ chooser, ownerPid: m.pid, to, ids: [m.inst.instanceId] })
        }
        const askGroups = groups.filter((g) => g.ids.length >= 2)
        if (askGroups.length > 0 && state.pendingChoice) {
            const existing = state.resumeStack.find((f): f is Extract<ResumeFrame, { kind: "bounceRedirectFlush" }> => f.kind === "bounceRedirectFlush")
            if (existing) {
                // 既に積んである分と合流させる（決まっている順番は先に積んだ分を優先し、残りを後ろへ）
                const merged = [...(existing.order ?? [])]
                for (const id of order ?? []) if (!merged.includes(id)) merged.push(id)
                if (merged.length > 0) existing.order = merged
            } else {
                pushResumeFrames(state, [{ kind: "bounceRedirectFlush", ...(order ? { order: [...order] } : {}) }])
            }
            return
        }
        if (askGroups.length > 0) {
            const [first, ...rest] = askGroups
            suspendBounceRedirectOrder(state, {
                freshIds: remaining.map((m) => m.inst.instanceId),
                sequence: [...(order ?? []), ...remaining.map((m) => m.inst.instanceId).filter((id) => !decided.has(id))],
                groups: rest,
                current: { chooser: first!.chooser, ownerPid: first!.ownerPid, to: first!.to, remaining: [...first!.ids], picked: [] },
                completed: [],
            })
            return
        }
    }
    flushBouncesAfterOrder(state, remaining, order, noDeferStays)
}

// flushBounces の後半：出来事の番号を付け、「戻ったとき」系の誘発を列で解決してから移す。
// 順番選択を挟んだときは、選び終えた順（order）を持ってここから再開する
export function flushBouncesAfterOrder(state: GameState, fresh: { pid: PlayerId; inst: CardInstance }[], order?: string[], noDeferStays?: true): void {
    // 1回でまとめて戻すカードは同じ出来事（互いの誘発から対象に取れる。C2）
    const event = randomId()
    for (const { inst } of fresh) {
        if (inst.waiting?.kind === "return") inst.waiting = { ...inst.waiting, event, resolving: true }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const bw = state.players[pid].burstWaiting
        if (bw?.kind === "return" && bw.resolving !== true) {
            state.players[pid].burstWaiting = { ...bw, event, resolving: true }
        }
    }
    // 相手の「フィールドを離れるとき」が集まりうるときは、先にそれだけ集めて確かめる（F3435-32・#2607②）。
    // 集まらなければ「残る」を列に並べず、今までの流れ（flushBounces の先頭で適用・確認）へ戻す。
    // ほかの誘発を集める前に戻すので、集める時点の「ターンに1回」消費は起きない
    const deferStays =
        noDeferStays !== true &&
        fresh.some((m) => m.inst.waiting?.kind === "return" && m.inst.waiting.stayDeferred === true) &&
        fresh.some((m) => m.inst.waiting?.kind === "return" && stayDeferredFor(state, m.pid, m.inst, m.inst.waiting.to))
    const leftFieldItems: CollectedTrigger[] = []
    if (deferStays) {
        for (const m of fresh) {
            const w = m.inst.waiting
            if (w?.kind !== "return" || m.inst.bunshinOf !== undefined) continue
            const cardType = getCard(m.inst.cardId).type
            if ((w.to === "hand" || w.to === "tegamoto" || w.to === "deckTop" || w.to === "deckBottom") && (cardType === "spirit" || cardType === "ultimate")) {
                fireFieldEventTriggers(state, opponentOf(m.pid), "opponentSpiritLeftField", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, {
                    returnEvent: event,
                    eventTargetIds: [m.inst.instanceId],
                    families: grantedFamilies(state, m.pid, m.inst),
                    costs: instAllCosts(m.inst),
                }, undefined, undefined, undefined, true, leftFieldItems)
            }
        }
        if (leftFieldItems.length === 0) {
            // 集まらないと分かったら、待機から stayDeferred の印を外して今までの流れへ戻す。
            // 印が残っていると、任意の「残る」を断った後の flushBounces がもう一度列へ入り、
            // 集め直しの末に declined が消えて同じ確認を繰り返す。非任意の「残る」は印を外す前に適用する
            for (const { pid, inst } of fresh) {
                const w = inst.waiting
                if (w?.kind !== "return" || w.event !== event) continue
                if (w.stayDeferred === true && w.byOpponent === true && w.to !== "burst" && reviveOnReturnStay(state, pid, inst, w.stayDeferredTo ?? w.to, w.suppressLeaveEffects === true)) {
                    delete inst.waiting
                    forgetBounceSource(inst.instanceId)
                    continue
                }
                delete w.stayDeferred
                delete w.stayDeferredTo
                delete w.resolving
            }
            for (const pid of ["p1", "p2"] as PlayerId[]) {
                const bw = state.players[pid].burstWaiting
                if (bw?.kind === "return" && bw.event === event) delete bw.resolving
            }
            flushBounces(state, order, undefined, true)
            return
        }
    }
    // バーストは判定しない（skipBurst）。「手札に戻った後」のバーストは今のプールに無い。足すときは、移した後（moveReturned）で判定する
    const items: CollectedTrigger[] = []
    const handItemKeys = new Set<string>()
    const returnLeaveItems = new Map<string, CollectedTrigger>()
    for (const m of fresh) {
        const w = m.inst.waiting
        // 分身は手札に入らないので「手札に戻ったとき」は誘発しない（Q788）
        if (w?.kind !== "return" || m.inst.bunshinOf !== undefined || getCard(m.inst.cardId).type === "nexus") continue
        // 同時に複数体戻っても、手札の1枚につき誘発は1回（BS37-047-1）
        const handItems = w.byOpponent === true && w.to !== "burst" && instKind(m.inst) === "spirit"
            ? returnByOpponentHandItems(state, m.pid, m.inst, event, w.to).filter((i) => !handItemKeys.has(i.groupOnce ?? i.key) && (handItemKeys.add(i.groupOnce ?? i.key), true))
            : undefined
        const suppressSelfInfo = w.suppressLeaveEffects === true ? { suppressSelfInstanceId: m.inst.instanceId } : {}
        const returnedToHandOrDeck = w.to !== "burst" && w.to !== "tegamoto" && w.to !== "excluded" && w.to !== "trash"
        if (returnedToHandOrDeck) fireFieldEventTriggers(state, m.pid, "ownSpiritReturned", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, { byOpponentEffect: w.byOpponent === true, ...(w.sourceType !== undefined ? { returnSourceType: w.sourceType } : {}), ...(w.extraSourceTypes !== undefined ? { returnExtraSourceTypes: w.extraSourceTypes } : {}), ...suppressSelfInfo }, undefined, handItems, undefined, true, items)
        // 「相手によって／相手の効果でフィールドを離れるとき」（fieldEvent.alsoOnReturnByOpponent。BS41-074-1・BS41-RV003-3・BS46-X08 Q19515・BS51-020 Q8051）を戻りの誘発と同じ列に並べる
        const cardType = getCard(m.inst.cardId).type
        if (w.byOpponent === true && w.to !== "burst" && (cardType === "spirit" || cardType === "ultimate")) {
            const leaveItems: CollectedTrigger[] = []
            fireFieldEventTriggers(state, m.pid, "ownSpiritDestroyed", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, {
                byOpponentEffect: true,
                returnedByOpponent: true,
                returnEvent: event,
                ...(deferStays ? { returnStayQueued: true as const } : {}),
                eventTargetIds: [m.inst.instanceId],
                families: grantedFamilies(state, m.pid, m.inst),
                costs: instAllCosts(m.inst),
                ...suppressSelfInfo,
            }, [m.inst], !returnedToHandOrDeck ? handItems : undefined, undefined, true, leaveItems)
            for (const item of leaveItems) {
                // 「残る」が列に並んでいるときは集める時点で1件に束ねない。先頭の主体が残れば
                // その項目はガードで空振りし、次の主体の項目が発揮する（同時1回は解決時点の claim）
                if (!deferStays && item.mergeKey === undefined) {
                    const gk = item.frame.kind === "action" ? item.frame.groupOnce : undefined
                    if (gk !== undefined) {
                        if (returnLeaveItems.has(gk)) continue
                        returnLeaveItems.set(gk, item)
                    }
                }
                items.push(item)
            }
        }
        // 「相手のスピリット/アルティメットがフィールドを離れるとき」（F3435-32・PB02-G08 Q18280）。
        // 手札・手元・デッキへ戻るときだけ（バースト・除外・トラッシュは含まない）。移す前の列で集めるので、
        // 解決する時点で戻し待機でなくなっていればガードで空振りする。同時に戻るグループにつき1回
        if (!deferStays && (w.to === "hand" || w.to === "tegamoto" || w.to === "deckTop" || w.to === "deckBottom") && (cardType === "spirit" || cardType === "ultimate")) {
            fireFieldEventTriggers(state, opponentOf(m.pid), "opponentSpiritLeftField", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, {
                returnEvent: event,
                eventTargetIds: [m.inst.instanceId],
                families: grantedFamilies(state, m.pid, m.inst),
                costs: instAllCosts(m.inst),
            }, undefined, undefined, undefined, true, items)
        }
        if (w.to !== "hand") continue
        fireFieldEventTriggers(state, m.pid, "ownSpiritReturnedToHand", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, { byOpponentEffect: w.byOpponent === true, ...suppressSelfInfo }, undefined, undefined, undefined, true, items)
        // 「**相手の**スピリットが手札に戻ったとき」を書けるように、両者のフィールド発生源にも配る（subjectSide で主体の陣営を絞る）
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            fireFieldEventTriggers(state, pid, "anySpiritReturnedToHand", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, w.suppressLeaveEffects === true ? suppressSelfInfo : undefined, undefined, undefined, undefined, true, items)
        }
    }
    // BS52-X05-1（場離れ側）：導魔等の自分のスピリットが相手によって戻って場を離れるとき、手札の提示を
    // ほかの「戻ったとき」誘発と同じ列へ並べ、ターンプレイヤーが順番を選べるようにする。同時に複数体が
    // 離れても持ち主ごとに1回だけ（系統は全員分を束ねる）。集めた主体には印を付け、移動後の提示
    // （fireBounceTriggers）で二度出さない。手札に無く自身が手札へ戻る分（Q8269）は、集める時点で
    // 手札に無いのでここでは集まらず、移動後の提示が今までどおり受け持つ
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const subjects = fresh.filter((m) => {
            const w = m.inst.waiting
            return m.pid === pid && w?.kind === "return" && w.byOpponent === true && m.inst.bunshinOf === undefined && instKind(m.inst) === "spirit"
        })
        if (subjects.length === 0) continue
        const families = [...new Set(subjects.flatMap((m) => grantedFamilies(state, pid, m.inst)))]
        const subjectIds = subjects.map((m) => m.inst.instanceId)
        for (const extra of leftByOpponentHandItems(state, pid, families, `bounce:${event}`)) {
            for (const m of subjects) {
                const w = m.inst.waiting
                if (w?.kind === "return") w.tenseiLeftQueued = true
            }
            items.push({
                key: extra.key,
                firedKey: `extra:${extra.key}:${extra.action.type}`,
                label: extra.label,
                frame: {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: extra.action,
                    requiresAnyPendingLeaveOf: subjectIds,
                    ...(extra.groupOnce !== undefined ? { groupOnce: extra.groupOnce } : {}),
                },
                skip: () => groupOnceUsed(state, extra.groupOnce) || !subjects.some((m) => { const w = m.inst.waiting; return w?.kind === "return" && w.event === event && w.byOpponent === true }),
                run: () => resolveAction(state, pid, null, extra.action),
            })
        }
    }
    // 自分のマジックの効果で相手のスピリットが手札/デッキに戻ったとき（BS24-X07）。1回の戻しの解決につき、戻した側へ1回だけ
    const magicReturnSides = new Set<PlayerId>()
    for (const m of fresh) {
        const w = m.inst.waiting
        if (w?.kind !== "return" || w.to === "burst" || w.to === "tegamoto" || w.to === "excluded" || w.to === "trash" || w.sourceType !== "magic" || w.byOpponent !== true || getCard(m.inst.cardId).type === "nexus") continue
        magicReturnSides.add(opponentOf(m.pid))
    }
    for (const pid of magicReturnSides) {
        fireFieldEventTriggers(state, pid, "opponentSpiritReturnedByOwnMagic", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, items)
    }
    // 相手のスピリットが手札/デッキに戻ったとき（CB06-070・F49-18 BS49-046）。同じ効果で複数体戻しても1回だけ（確定規則70行）。
    // ブロックしていたかは場から動かす前の state.battle で判定し、誘発の引数で渡す（state に書き置きしない）
    const oppSpiritReturnSources = new Map<string, { pid: PlayerId; byOwnEffect: boolean; sourceInstanceId?: string; sourceType?: CardType; extraSourceTypes?: CardType[]; returned: { to: "hand" | "deck"; whileBlocking: boolean }[] }>()
    for (const m of fresh) {
        const w = m.inst.waiting
        if (w?.kind !== "return" || (w.to !== "hand" && w.to !== "deckTop" && w.to !== "deckBottom")) continue
        if (instKind(m.inst) !== "spirit" && m.inst.asSpiritThisTurn === undefined) continue
        const watcher = opponentOf(m.pid)
        const byOwnEffect = w.byOpponent === true
        const dest: "hand" | "deck" = w.to === "hand" ? "hand" : "deck"
        const whileBlocking =
            state.battle !== null &&
            (state.battle.blockerInstanceId === m.inst.instanceId || state.battle.coBlockerInstanceId === m.inst.instanceId)
        const key = `${watcher}:${byOwnEffect ? 1 : 0}:${w.sourceInstanceId ?? ""}:${w.sourceType ?? ""}`
        const existing = oppSpiritReturnSources.get(key)
        if (existing) {
            existing.returned.push({ to: dest, whileBlocking })
        } else {
            oppSpiritReturnSources.set(key, {
                pid: watcher,
                byOwnEffect,
                ...(w.sourceInstanceId !== undefined ? { sourceInstanceId: w.sourceInstanceId } : {}),
                ...(w.sourceType !== undefined ? { sourceType: w.sourceType } : {}),
                ...(w.extraSourceTypes !== undefined ? { extraSourceTypes: w.extraSourceTypes } : {}),
                returned: [{ to: dest, whileBlocking }],
            })
        }
    }
    for (const src of oppSpiritReturnSources.values()) {
        fireFieldEventTriggers(
            state,
            src.pid,
            "opponentSpiritReturned",
            undefined,
            undefined,
            undefined,
            undefined,
            {
                byOwnEffect: src.byOwnEffect,
                returnedTargets: src.returned,
                ...(src.sourceInstanceId !== undefined ? { sourceInstanceId: src.sourceInstanceId } : {}),
                ...(src.sourceType !== undefined ? { returnSourceType: src.sourceType } : {}),
                ...(src.extraSourceTypes !== undefined ? { returnExtraSourceTypes: src.extraSourceTypes } : {}),
            },
            undefined,
            undefined,
            undefined,
            true,
            items,
        )
    }
    for (const m of fresh) {
        const w = m.inst.waiting
        if (w?.kind !== "return" || w.byOpponentSpirit === undefined || getCard(m.inst.cardId).type === "nexus") continue
        fireFieldEventTriggers(state, opponentOf(m.pid), "opponentSpiritLeftByOwnSpirit", { pid: m.pid, inst: m.inst }, instColors(m.inst), undefined, undefined, { causeFamilies: w.byOpponentSpirit.families }, undefined, undefined, undefined, true, items)
    }
    // G47-28（BS47-XX02 Lv2）：自分のバースト効果で相手のスピリット/アルティメットが手札/デッキ戻し・除外等でフィールドを離れたとき
    const burstLeaveSides = new Set<PlayerId>()
    for (const m of fresh) {
        const w = m.inst.waiting
        if (w?.kind !== "return" || w.byOpponentBurst !== true || getCard(m.inst.cardId).type === "nexus") continue
        burstLeaveSides.add(opponentOf(m.pid))
    }
    for (const pid of burstLeaveSides) {
        fireFieldEventTriggers(state, pid, "opponentSpiritLeftByOwnBurst", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, items)
    }
    if (deferStays) {
        // 「残る」と「フィールドを離れるとき」を列の先頭に並べる。対話ありではターンプレイヤーが
        // 順番を決め（Q18281）、対話なしでは今までどおり「残る」が先に解決する
        items.unshift(...collectBounceStayItems(state, fresh, event), ...leftFieldItems)
    }
    collectBounceLeaveRebirths(state, fresh, items, `bounce:${event}`)
    collectBounceLeaveKongenKaiki(state, fresh, items, `bounce:${event}`)
    mergeCollectedByKey(state, items)
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
    if (state.pendingChoice && !state.winner) {
        pushResumeFrames(state, [{ kind: "returnMove", event, ...(order ? { order } : {}) }])
        return
    }
    // 勝敗が決まっていても移す（待機のまま場に残さない）
    moveReturned(state, event, order)
}

// 誘発の列を解決し終えた後：この出来事でまだ戻す待機のカードを移す。途中で破壊されて待機が変わったカードは、ここでは移さない（C4）
export function moveReturned(state: GameState, event: string, order?: string[]): void {
    if (suspendReturnMoveOrderIfNeeded(state, event, order)) return
    const kourinItems: { pid: PlayerId; instanceId: string; byOpponentEffect: boolean }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of battlers(state.players[pid])) {
            if (inst.waiting?.kind === "return" && inst.waiting.event === event && inst.waiting.to !== "burst" && inst.waiting.to !== "tegamoto" && inst.waiting.kourinLeaveDone !== true && inst.bunshinOf === undefined && (inst.kourinOrigins?.length ?? 0) > 0) {
                kourinItems.push({ pid, instanceId: inst.instanceId, byOpponentEffect: inst.waiting.byOpponent === true })
            }
        }
    }
    if (kourinItems.length > 0 && runKourinLeaveSummon(state, kourinItems)) {
        pushResumeFrames(state, [{ kind: "returnMove", event, ...(order ? { order } : {}) }])
        return
    }
    // coresToTrash:N で手札に戻る個体に[ソウルコア]がありコア総数が N より多いとき、持ち主が[ソウルコア]をトラッシュへ置くか選ぶ（BSC33-013）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const inst of battlers(player)) {
            const pb = inst.waiting
            if (pb?.kind !== "return" || pb.event !== event || pb.to !== "hand" || typeof pb.coresToTrash !== "number" || pb.coresToTrashSoul !== undefined) continue
            if (inst.cores <= pb.coresToTrash) continue
            if (!(player.soulCore?.zone === "instance" && player.soulCore.instanceId === inst.instanceId)) continue
            if (!state.interactiveTargets) {
                pb.coresToTrashSoul = false
                continue
            }
            requestChoice(
                state,
                pid,
                `${getCard(inst.cardId).name}のコア${pb.coresToTrash}個をトラッシュに置きます。[ソウルコア]をトラッシュに置きますか？`,
                [],
                false,
                { type: "pickBounceCoresToTrashSoul", pid, instanceId: inst.instanceId, event, ...(order ? { order } : {}) },
                null,
                "option",
                ["ソウルコアをトラッシュに置く", "通常コアをトラッシュに置く"],
            )
            return
        }
    }
    const moved: { pid: PlayerId; inst: CardInstance; to: "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "excluded" | "trash"; byOpponent?: true; suppressLeaveEffects?: true; soulCoreToReserve?: true; leftSpiritFamilies?: string[]; tenseiLeftFamilies?: string[]; sourcePid?: PlayerId; sourceType?: CardType; extraSourceTypes?: CardType[]; redirectThen?: BounceRedirectThen }[] = []
    const handAddedByPid: Record<PlayerId, string[]> = { p1: [], p2: [] }
    const seenRedirectThenKeys = new Set<string>()
    const rank = (inst: CardInstance): number => {
        if (inst.waiting?.kind === "return" && inst.waiting.rank !== undefined) return inst.waiting.rank
        if (!order) return 0
        const i = order.indexOf(inst.instanceId)
        return i === -1 ? order.length : i
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        const entries: ({ kind: "card"; inst: CardInstance; r: number } | { kind: "burst"; r: number; sourceName?: string })[] = []
        for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
            if (inst.waiting?.kind === "return" && inst.waiting.event === event) entries.push({ kind: "card", inst, r: rank(inst) })
        }
        const bw = player.burstWaiting
        if (bw?.kind === "return" && bw.event === event) {
            entries.push({ kind: "burst", r: bw.rank, ...(bw.sourceName !== undefined ? { sourceName: bw.sourceName } : {}) })
        }
        entries.sort((a, b) => a.r - b.r)
        // C-20（BSC33-X05）：デッキの下に戻る相手スピリット/アルティメットのコア合計N個をトラッシュへ。
        // 1回の戻し（この event）ごとに予算を先に確定し、移す順に配分する（Q12311・Q12313。別効果の戻しは別 event で再度N個）
        let deckBottomTrashBudget = 0
        for (const entry of entries) {
            if (entry.kind !== "card" || entry.inst.bunshinOf !== undefined) continue
            const w = entry.inst.waiting
            if (w?.kind !== "return" || w.to !== "deckBottom") continue
            const { perBatch } = leavingCoresPartialCount(state, pid, entry.inst, { kind: "deckBottom" })
            deckBottomTrashBudget = Math.max(deckBottomTrashBudget, perBatch)
        }
        for (const entry of entries) {
            if (entry.kind === "burst") {
                delete player.burstWaiting
                returnBurstToDeckBottom(state, pid, entry.sourceName)
                continue
            }
            const inst = entry.inst
            const pb = inst.waiting?.kind === "return" && inst.waiting.event === event ? inst.waiting : undefined
            if (!pb) continue
            // C16B-13：合体中ブレイヴ自身の戻し（《零転醒》を断った／使えなかった分）。ホストは場に残る
            if (player.field.combinedBraves.includes(inst)) {
                for (const h of [...battlers(player), ...nexusInstances(player)]) {
                    if ((h.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId)) {
                        h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== inst.instanceId)
                        if (h.braveRefs.length === 0) delete h.braveRefs
                    }
                }
                player.field.combinedBraves.splice(player.field.combinedBraves.indexOf(inst), 1)
                delete inst.braveCombined
                delete inst.waiting
                const dest = pb.to === "deckTop" ? "deckTop" as const : pb.to === "deckBottom" ? "deckBottom" as const : "hand" as const
                if (pb.byOpponent === true && braveMayGoToTegamoto(state, pid, inst)) {
                    queueBraveOnlyLeave(state, pid, inst, dest)
                    flushBraveKeeps(state)
                } else if (dest === "hand") {
                    addToHand(state, pid, [zoneCardId(inst)], {
                        gate: "checked",
                        effectPid: pb.sourcePid,
                        cause: pb.sourcePid !== undefined ? { causePid: pb.sourcePid, ...(pb.sourceType !== undefined ? { causeType: pb.sourceType } : {}), ...(pb.extraSourceTypes !== undefined ? { causeExtraTypes: pb.extraSourceTypes } : {}) } : undefined,
                        beforeNotify: () => log(state, `${player.name}のブレイヴ「${getCard(inst.cardId).name}」は手札に戻った。`),
                    })
                } else if (dest === "deckBottom") {
                    player.deck.push(zoneCardId(inst))
                    log(state, `${player.name}のブレイヴ「${getCard(inst.cardId).name}」はデッキの一番下に戻った。`)
                    emitEvent(state, { type: "returnToDeck", pid, cardName: getCard(inst.cardId).name, position: "bottom" })
                } else {
                    player.deck.unshift(zoneCardId(inst))
                    onDeckInsertAt(player, 0, 1)
                    log(state, `${player.name}のブレイヴ「${getCard(inst.cardId).name}」はデッキの一番上に戻った。`)
                    emitEvent(state, { type: "returnToDeck", pid, cardName: getCard(inst.cardId).name, position: "top" })
                }
                refreshLevelAsOverrides(state)
                continue
            }
            const nexusOnField = getCard(inst.cardId).type === "nexus" && nexusInstances(player).some((n) => n.instanceId === inst.instanceId)
            if (moveReturnedNexusIfNexus(state, pid, inst, bounceSourceNames, handAddedByPid[pid])) {
                if (nexusOnField) {
                    moved.push({
                        pid,
                        inst,
                        to: pb.to,
                        ...(pb.byOpponent ? { byOpponent: true as const } : {}),
                        ...(pb.suppressLeaveEffects ? { suppressLeaveEffects: true as const } : {}),
                        ...(pb.sourcePid !== undefined ? { sourcePid: pb.sourcePid } : {}),
                        ...(pb.sourceType !== undefined ? { sourceType: pb.sourceType } : {}),
                        ...(pb.extraSourceTypes !== undefined ? { extraSourceTypes: pb.extraSourceTypes } : {}),
                    })
                }
                continue
            }

            // 実際に手札へ戻ったときだけ coresToTrash を効かせる（デッキへ振り替えられた個体は通常どおりリザーブへ。SD32-X01-1・BSC33-013）
            let coreDest: "reserve" | "trash" | { trashCount: number; soulToTrash: boolean } =
                pb.to !== "hand" || pb.coresToTrash === undefined
                    ? "reserve"
                    : pb.coresToTrash === true || inst.cores <= pb.coresToTrash
                      ? "trash"
                      : { trashCount: pb.coresToTrash, soulToTrash: pb.coresToTrashSoul === true }
            // C-20：デッキの下に戻る個体のコアの一部をリザーブではなくトラッシュへ（予算は上の配分）。
            // [ソウルコア]は通常コアを優先して数え、足りない分だけ一緒にトラッシュへ（soulCore:"countedLast" の読み）
            if (pb.to === "deckBottom" && inst.bunshinOf === undefined && inst.cores > 0) {
                const partial = leavingCoresPartialCount(state, pid, inst, { kind: "deckBottom" })
                const want = partial.perSpirit + Math.min(deckBottomTrashBudget, partial.perBatch)
                const normal = inst.cores - (soulCoreOnInstance(player, inst.instanceId) ? 1 : 0)
                const trashCount = Math.min(want, partial.soulCore === "countedLast" ? inst.cores : normal)
                if (trashCount > 0) {
                    coreDest = trashCount >= inst.cores ? "trash" : { trashCount, soulToTrash: false }
                    deckBottomTrashBudget = Math.max(0, deckBottomTrashBudget - Math.max(0, trashCount - partial.perSpirit))
                    log(state, `デッキの下に戻る${getCard(inst.cardId).name}のコア${trashCount}個は、リザーブではなくトラッシュに置かれた。`)
                }
            }
            let soulCoreToReserve = false
            const leftSpiritFamilies = instKind(inst) === "spirit" ? grantedFamilies(state, pid, inst) : undefined
            if (!leaveField(state, pid, inst, () => { soulCoreToReserve = true }, true, coreDest)) continue // 下のカードの破棄（BS19-X02）・[ソウルコア]退避を含む
            // 合体していたブレイヴを外す（§6.1.1。コアを移した後。§6.3.1）。残すかの確認は全員を移し終えてから出す
            // （途中で確認の中断を立てると、その後の移動で盤面が変わる。smoke part778 の場面25）
            // 振り替え（bounceRedirect）はスピリット/アルティメットだけが対象なので、合体ブレイヴの行き先は手札のまま
            detachBravesOnLeave(state, pid, inst, true, pb.to === "burst" ? "trash" : pb.bounceRedirect ? "hand" : pb.to, pb.braveCantRemain === true, undefined, pb.byOpponent === true)
            delete inst.waiting
            const sourceName = bounceSourceNames.get(inst.instanceId)
            bounceSourceNames.delete(inst.instanceId)
            const name = getCard(inst.cardId).name
            const prefix = sourceName !== undefined ? `${sourceName}：` : ""
            if (inst.bunshinOf !== undefined) {
                // Q788：手札・デッキ・バーストには入らず、元のカードが表向きでトラッシュへ。「手札に戻ったとき」の誘発も起きない
                putToTrash(state, pid, inst.bunshinOf)
                log(state, `${prefix}${player.name}の分身スピリットは場を離れ、元のカードがトラッシュに置かれた。`)
                continue
            }
            if (inst.faceDownCardId !== undefined) {
                const kourinOrigins = takeKourinOrigins(inst)
                const fdId = inst.faceDownCardId
                if (pb.to === "excluded") {
                    player.excludedCards.push(fdId, ...kourinOrigins)
                    log(state, `${prefix}${player.name}の${name}はゲームから除外された。`)
                } else if (pb.to === "burst") {
                    player.burst = fdId
                    player.burstSet = true
                    delete player.burstRevealedCardId
                    if (kourinOrigins.length > 0) {
                        putToTrash(state, pid, kourinOrigins)
                    }
                    log(state, `${prefix}${player.name}はスピリットをバーストとしてセットした。`)
                } else if (inst.faceDownReturnRules === true && pb.to !== "trash") {
                    // C16A-16（CB16-036・Q14619・Q14621）：破棄されず、相手に見せず手札/デッキに戻る（手元は表向き）
                    if (pb.to === "hand") {
                        handAddedByPid[pid].push(fdId, ...kourinOrigins)
                        log(state, `${prefix}${player.name}の${name}は手札に戻った。`)
                        emitEvent(state, {
                            type: "returnToHand",
                            pid,
                            cardName: name,
                            instanceId: inst.instanceId,
                            ...(sourceName !== undefined ? { sourceName } : {}),
                        })
                    } else if (pb.to === "tegamoto") {
                        player.tegamoto.push(fdId, ...kourinOrigins)
                        log(state, `${prefix}${player.name}の${name}はオープンして手元に置かれた。`)
                    } else {
                        const top = pb.to === "deckTop"
                        returnCardsToDeckWithOrder(state, pid, pb.sourcePid ?? pid, [fdId, ...kourinOrigins], top, pb.skipDeckOrderPick === true)
                        log(state, `${prefix}${player.name}の${name}はデッキの一番${top ? "上" : "下"}に戻った。`)
                        emitEvent(state, {
                            type: "returnToDeck",
                            pid,
                            cardName: name,
                            position: top ? "top" : "bottom",
                            instanceId: inst.instanceId,
                            ...(sourceName !== undefined ? { sourceName } : {}),
                        })
                    }
                } else {
                    // F5253-41（BS53-CP01・Q8467）：待機状態の解決後、手札・手元・デッキに戻るときは破棄（トラッシュへ）
                    const trashed = [fdId, ...kourinOrigins]
                    putToTrash(state, pid, trashed)
                    log(state, `${prefix}${player.name}の${name}は手札・手元・デッキに戻らず破棄され、トラッシュに置かれた。`)
                }
                // 通常のスピリットカードと同じように戻ったもの（Q14621）は、移したものとして数える。数えないと、まとめて手札に加える所まで届かない
                if (inst.faceDownReturnRules === true && (pb.to === "hand" || pb.to === "tegamoto" || pb.to === "deckTop" || pb.to === "deckBottom")) {
                    moved.push({
                        pid,
                        inst,
                        to: pb.to,
                        ...(pb.byOpponent ? { byOpponent: true as const } : {}),
                        ...(pb.suppressLeaveEffects ? { suppressLeaveEffects: true as const } : {}),
                        ...(soulCoreToReserve ? { soulCoreToReserve: true as const } : {}),
                        ...(pb.sourcePid !== undefined ? { sourcePid: pb.sourcePid } : {}),
                        ...(pb.sourceType !== undefined ? { sourceType: pb.sourceType } : {}),
                        ...(pb.extraSourceTypes !== undefined ? { extraSourceTypes: pb.extraSourceTypes } : {}),
                    })
                }
                continue
            }
            const kourinOrigins = takeKourinOrigins(inst)
            const originBlocked = (id: string, to: "hand" | "deck" | "tegamoto"): boolean =>
                (to !== "tegamoto" && cardSelfCantReturnOrSwap(id, "field", to)) ||
                (pb.sourcePid !== undefined && cardSelfImmuneInZone(state, pid, id, "kourinOrigin", pb.sourcePid))
            if (pb.to === "hand") {
                const blockedOrigins = kourinOrigins.filter((id) => originBlocked(id, "hand"))
                const movingOrigins = kourinOrigins.filter((id) => !originBlocked(id, "hand"))
                if (blockedOrigins.length > 0) {
                    putToTrash(state, pid, blockedOrigins)
                }
                if (!isTokenCard(inst.cardId)) handAddedByPid[pid].push(zoneCardId(inst), ...movingOrigins)
                log(state, `${prefix}${player.name}の${name}は手札に戻った。`)
                emitEvent(state, {
                    type: "returnToHand",
                    pid,
                    cardName: name,
                    instanceId: inst.instanceId,
                    ...(sourceName !== undefined ? { sourceName } : {}),
                })
            } else if (pb.to === "burst") {
                // 呼び出し側が「バーストが未セット」を確認済み。セット通知（ownBurstSet）は移動を全部済ませたあと fireBounceTriggers で出す
                player.burst = zoneCardId(inst)
                player.burstSet = true
                delete player.burstRevealedCardId
                if (kourinOrigins.length > 0) {
                    putToTrash(state, pid, kourinOrigins)
                }
                log(state, `${prefix}${player.name}はスピリットをバーストとしてセットした。`)
            } else if (pb.to === "tegamoto") {
                const blockedOrigins = kourinOrigins.filter((id) => originBlocked(id, "tegamoto"))
                const movingOrigins = kourinOrigins.filter((id) => !originBlocked(id, "tegamoto"))
                if (blockedOrigins.length > 0) {
                    putToTrash(state, pid, blockedOrigins)
                }
                if (!isTokenCard(inst.cardId)) player.tegamoto.push(zoneCardId(inst), ...movingOrigins)
                log(state, `${prefix}${player.name}の${name}はオープンして手元に置かれた。`)
            } else if (pb.to === "excluded") {
                if (!isTokenCard(inst.cardId)) player.excludedCards.push(zoneCardId(inst), ...kourinOrigins)
                log(state, `${prefix}${player.name}の${name}はゲームから除外された。`)
            } else if (pb.to === "trash") {
                if (!isTokenCard(inst.cardId)) {
                    const trashed = [zoneCardId(inst), ...kourinOrigins]
                    putToTrash(state, pid, trashed)
                }
                log(state, `${prefix}${player.name}の${name}はトラッシュに置かれた。`)
            } else {
                const top = pb.to === "deckTop"
                const blockedOrigins = kourinOrigins.filter((id) => originBlocked(id, "deck"))
                const movingOrigins = kourinOrigins.filter((id) => !originBlocked(id, "deck"))
                if (blockedOrigins.length > 0) {
                    putToTrash(state, pid, blockedOrigins)
                }
                if (!isTokenCard(inst.cardId)) {
                    const cards = [zoneCardId(inst), ...movingOrigins]
                    const srcColors = state.currentEffectSource?.colors
                    if (!top && pb.sourcePid === pid && srcColors !== undefined && cards.some((id) => getCard(id).effects.some((e) => e.kind === "onDeckBottomToTegamoto" && srcColors.includes(e.byColor)))) {
                        pushDeckBottomWithTegamotoOffer(state, pid, cards, pb.sourcePid, srcColors, "field")
                    } else {
                        returnCardsToDeckWithOrder(state, pid, pb.sourcePid ?? pid, cards, top, pb.skipDeckOrderPick === true)
                    }
                }
                log(state, `${prefix}${player.name}の${name}はデッキの一番${top ? "上" : "下"}に戻った。`)
                emitEvent(state, {
                    type: "returnToDeck",
                    pid,
                    cardName: name,
                    instanceId: inst.instanceId,
                    position: top ? "top" : "bottom",
                    ...(sourceName !== undefined ? { sourceName } : {}),
                })
            }
            let redirectThenForMoved: BounceRedirectThen | undefined
            if (pb.redirectThen !== undefined) {
                const key = `${pb.redirectThen.pid}:${pb.redirectThen.sourceInstanceId}:${pb.redirectThen.effectId}`
                if (!seenRedirectThenKeys.has(key)) {
                    seenRedirectThenKeys.add(key)
                    redirectThenForMoved = pb.redirectThen
                }
            }
            moved.push({
                pid,
                inst,
                to: pb.to,
                ...(pb.byOpponent ? { byOpponent: true as const } : {}),
                ...(pb.suppressLeaveEffects ? { suppressLeaveEffects: true as const } : {}),
                ...(soulCoreToReserve ? { soulCoreToReserve: true as const } : {}),
                ...(leftSpiritFamilies !== undefined ? { leftSpiritFamilies, ...(pb.tenseiLeftQueued === true ? {} : { tenseiLeftFamilies: leftSpiritFamilies }) } : {}),
                ...(pb.sourcePid !== undefined ? { sourcePid: pb.sourcePid } : {}),
                ...(pb.sourceType !== undefined ? { sourceType: pb.sourceType } : {}),
                ...(pb.extraSourceTypes !== undefined ? { extraSourceTypes: pb.extraSourceTypes } : {}),
                ...(redirectThenForMoved !== undefined ? { redirectThen: redirectThenForMoved } : {}),
            })
        }
    }
    if (moved.length === 0) return
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const added = handAddedByPid[pid]
        if (added.length > 0) {
            const gained = moved.filter((m) => m.pid === pid && m.to === "hand" && (!isTokenCard(m.inst.cardId) || m.inst.faceDownReturnRules === true))
            const src = gained.find((m) => m.sourcePid !== undefined)
            addToHand(state, pid, added, {
                gate: "checked",
                effectPid: src?.sourcePid,
                cause:
                    src?.sourcePid !== undefined
                        ? {
                              causePid: src.sourcePid,
                              ...(src.sourceType !== undefined ? { causeType: src.sourceType } : {}),
                              ...(src.extraSourceTypes !== undefined ? { causeExtraTypes: src.extraSourceTypes } : {}),
                          }
                        : undefined,
            })
        }
    }
    flushBraveKeeps(state)
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "bounceFlush", moved, index: 0 }])
        return
    }
    fireBounceTriggers(state, moved, 0)
}

// 移した後の通知：バーストとしてセットした。**選択待ちで中断したら残りを再開スタックへ送る**（docs/design/RESUME_STACK.md）
export function fireBounceTriggers(
    state: GameState,
    moved: { pid: PlayerId; inst: CardInstance; to: "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "excluded" | "trash"; byOpponent?: true; suppressLeaveEffects?: true; soulCoreToReserve?: true; leftSpiritFamilies?: string[]; tenseiLeftFamilies?: string[]; redirectThen?: BounceRedirectThen }[],
    from: number,
): void {
    for (let i = from; i < moved.length; i++) {
        const m = moved[i]!
        if (state.winner) return
        if (m.to === "burst") {
            fireFieldEventTriggers(state, m.pid, "ownBurstSet")
            fireFieldEventTriggers(state, opponentOf(m.pid), "opponentBurstSet")
        }
        if (!state.winner && m.redirectThen !== undefined) {
            const rt = m.redirectThen
            delete m.redirectThen
            const src = findBattler(state.players[rt.pid], rt.sourceInstanceId) ?? findNexus(state.players[rt.pid], rt.sourceInstanceId) ?? null
            const srcCard = getCard(rt.sourceCardId)
            resolveAction(state, rt.pid, src, rt.action, undefined, src ? instColors(src) : srcCard.colors, src ? instKind(src) : srcCard.type, undefined, undefined, rt.sourceCardId, undefined, undefined, rt.sourceInstanceId)
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "bounceFlush", moved, index: i }])
                return
            }
        }
        if (!state.winner && m.suppressLeaveEffects !== true && getCard(m.inst.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onLeaveField")) {
            const asCard = { cardId: m.inst.cardId, level: currentLevel(m.inst).level }
            // Q8051・Q8055（BS51-020・023）：相手の効果で手札・手元・デッキに戻るか、除外されるとき true
            const leftByOpponentEffect = m.byOpponent === true && (m.to === "hand" || m.to === "tegamoto" || m.to === "deckTop" || m.to === "deckBottom" || m.to === "excluded")
            if (state.pendingChoice) {
                const leaveItems: CollectedTrigger[] = []
                fireLeaveField(state, m.pid, m.inst, { byOpponentEffect: leftByOpponentEffect, byOpponent: leftByOpponentEffect, collect: leaveItems, asCard })
                if (leaveItems.length > 0) pushResumeFrames(state, leaveItems.map((x) => x.frame))
            } else {
                fireLeaveField(state, m.pid, m.inst, { byOpponentEffect: leftByOpponentEffect, byOpponent: leftByOpponentEffect, asCard })
            }
        }
        if (!state.winner && m.soulCoreToReserve === true) {
            delete m.soulCoreToReserve
            resolveOwnSoulCoreToReserveHandItems(state, [m.pid])
        }
        if (
            !state.winner &&
            m.leftSpiritFamilies !== undefined &&
            m.byOpponent === true &&
            (m.to === "hand" || m.to === "tegamoto" || m.to === "deckTop" || m.to === "deckBottom")
        ) {
            const fams = m.leftSpiritFamilies
            delete m.leftSpiritFamilies
            resolveOwnSpiritLeftByOpponentHandMagic(state, m.pid, fams)
        }
        // BS52-X05-1：系統「導魔」の自分のスピリットが相手によって場を離れたとき（移動後）。
        // 自身が手札に戻った場合も提示できるよう移動後に見る（Q8269）。同時に離れた分はまとめて1回だけ
        if (!state.winner && !state.pendingChoice && m.byOpponent === true && m.tenseiLeftFamilies !== undefined) {
            const fams = new Set<string>()
            for (const x of moved) {
                if (x.pid === m.pid && x.byOpponent === true && x.tenseiLeftFamilies !== undefined) {
                    for (const f of x.tenseiLeftFamilies) fams.add(f)
                    delete x.tenseiLeftFamilies
                }
            }
            for (const item of leftByOpponentHandItems(state, m.pid, [...fams], `bounce:${m.inst.instanceId}`)) {
                resolveAction(state, item.actorPid, null, item.action)
                if (state.pendingChoice) break
            }
        }
        // Q8489（BS54-010）：相手の効果で手札に戻ったスピリット自身の「手札にあるこのカードは〜召喚できる」は移動後に確認する
        if (!state.winner && !state.pendingChoice && m.byOpponent === true && m.to === "hand" && instKind(m.inst) === "spirit") {
            const action = selfReturnedToHandFreeSummonAction(state, m.pid, m.inst, zoneCardId(m.inst))
            if (action) resolveAction(state, m.pid, null, action)
        }
        if (state.pendingChoice) {
            if (i + 1 < moved.length) {
                pushResumeFrames(state, [{ kind: "bounceFlush", moved, index: i + 1 }])
            }
            return
        }
    }
}

// スピリットを持ち主のデッキの一番上へ戻す。破壊ではないため onDestroy は誘発しない。
export function returnSpiritToDeckTop(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    // 効果の発生源カード名。渡すとログの先頭に出す（何の効果で戻ったのかを対戦者が追えるように）
    sourceName?: string,
    pierce?: Pierce,
): void {
    markBounce(state, ownerPid, inst, "deckTop", sourceName, pierce !== undefined ? { pierce } : undefined)
    flushBounces(state)
}

// スピリットをデッキの一番下へ戻す（returnSpiritToDeckTop のデッキ下版）。
// 上に置くか下に置くかだけの違いなので、コアの戻し先など他の扱いは揃えてある
export function returnSpiritToDeckBottom(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    // 効果の発生源カード名。渡すとログの先頭に出す（何によって戻ったかが分かるように）
    sourceName?: string,
    pierce?: Pierce,
): void {
    markBounce(state, ownerPid, inst, "deckBottom", sourceName, pierce !== undefined ? { pierce } : undefined)
    flushBounces(state)
}

// スピリットを持ち主の手元にオープンして置く（F-Y2。コアはリザーブ、合体ブレイヴは残すか手元へ。Q6743・Q6744）
export function returnSpiritToTegamoto(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceName?: string,
): boolean {
    const ok = markBounce(state, ownerPid, inst, "tegamoto", sourceName)
    flushBounces(state)
    return ok
}

// スピリットを持ち主のトラッシュに置く（F5054-16。破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴはフィールドに残せる。Q17182・Q17183）
export function returnSpiritToTrash(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceName?: string,
): boolean {
    const ok = markBounce(state, ownerPid, inst, "trash", sourceName)
    flushBounces(state)
    return ok
}

// 場にいるスピリットをゲームから除外する（破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残すか除外へ。BS52-002・Q8171）
export function returnSpiritToExcluded(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceName?: string,
): boolean {
    const ok = markBounce(state, ownerPid, inst, "excluded", sourceName)
    flushBounces(state)
    return ok
}
