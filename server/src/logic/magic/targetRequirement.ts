// マジックは、使うタイミングの効果に対象を取る部分しかなく、その対象が1つもいなければ使用できない
// （2026-10-22 ユーザー確認。対象を取らない部分が同じタイミングにあれば使えて、可能な限り解決する）
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import type { ActionCtx } from "../actions/types"
import { getCard, opponentOf } from "../GameState"
import { canPayResolve, viableModeIndexes } from "../actions/pay"
import { normalizeFilter, SELF_REQUIRED } from "../actions/filter"
import { destroyBraveHostCandidates } from "../braveTargetGate"
import { pickAnySideCandidates, pickEnemyCandidates } from "../targeting"
import { countEffectCounter } from "../EffectModules"
import { ownBraveCandidates } from "../actions/destroyOwnBrave"
import { moveCardCandidates } from "../actions/moveCardsCandidates"
import { fireEffectHasCandidate } from "../actions/fireEffect"
import { stripRevealedColor } from "../actions/peekHand"
import { isAttacking, magicEffectsOf, matchesTarget } from "../../../../shared/rules"
import { magicEffectiveColors } from "../../../../shared/cost"
import { kourinOriginPositioned } from "../../../../shared/rules/kourinOrigin"
import { kourinOriginFlashMagicCandidates } from "../../../../shared/rules/kourinOriginMagic"
import { ifCondMet } from "../ifCond"
import { removeCoresKyokaBonus, removeCoresTargetCandidateCount } from "../actions/removeCores"
import { countedAmount } from "../counted"

// 候補の有無を「1体ぶん払えるか」で見られる type。疲労・回復・コアを置くは下の countsAnyState で見る
// （「払えるか」は回復状態・置けるコアの数まで見るが、対象としては状態を問わず選べるため）
const ONE_TARGET_TYPES = new Set<EffectAction["type"]>([
    "destroy", "return", "heavyExhaust", "timedEffect",
])

// true＝対象を取る効果で候補が0、false＝候補がいる、null＝対象を取らない（または判定できない）部分がある
function targetMissing(state: GameState, pid: PlayerId, action: EffectAction, card: CardData, paidWithSoulCore?: boolean): boolean | null {
    const colors = magicEffectiveColors(state, pid, card)
    if (action.type === "sequence" || action.type === "simultaneous") {
        if (action.actions.length === 0) return null
        // 「そのスピリット」（直前に BP を上げた個体）を受ける後半は、前半が対象を取れないなら後半も何も起きないので前半の結果に従う
        const returnsToHand = (a: EffectAction): boolean => a.type === "pay" && a.then.type === "redirectUsedMagic" && a.then.to === "hand"
        const dependsOnPrev = (a: EffectAction): boolean =>
            (a.type === "timedEffect" && a.target === "lastBuffed") || (a.type === "destroy" && a.filter?.maxCostAsLast === true) || (a.type === "pay" && a.then.type === "timedEffect" && a.then.target === "lastBuffed") || returnsToHand(a)
            // 「この効果発揮後、Nコスト支払うことで、このカードは手札に戻る」（【ゼロカウンター】）の区切り。ほかの「この効果発揮後」は後半だけでも使える理由になるので含めない（BS22-077）
            || (a.type === "settleDerived" && action.actions.some(returnsToHand))
            // 「この効果で破壊したスピリットのコスト1につき破棄」（BS31-113）は前半で破壊できなければ0枚で何も起きない
            || (a.type === "discard" && a.side !== "either" && a.countCounter !== undefined && (a.countCounter === "lastCost" || (typeof a.countCounter === "object" && "lastCost" in a.countCounter)))
            // 直前の対象を参照する絞り込み（BS31-103-1 の同名など）は、前半が対象を取れなければ何も起きない
            || ((a.type === "if" ? a.then : a).type === "refresh" && ((a.type === "if" ? a.then : a) as Extract<EffectAction, { type: "refresh" }>).filter?.sameNameAsLastTarget === true)
        // 自分のブレイヴを破壊できなければ、後半（剣使がいれば手札に戻る）が出せても使えない（BS23-075。2026-11-08 ユーザー確認）
        if (action.actions.some((a) => a.type === "destroyOwnBrave" && ownBraveCandidates(state, pid).length === 0)) return true
        const results: (boolean | null)[] = []
        // 「このマジックを相手のターンで使用したとき、さらに〜」（使った時のターンだけを条件にする if）は前半への上乗せで、
        // それだけでは使用できる理由にならない（SD23-012：相手のスピリットがいなければ使用できない。SD23_PLAN 012-1）。__eid は coverage:effects が足す計測用の印
        const turnAddOn = (a: EffectAction): boolean => a.type === "if" && a.cond !== undefined && Object.keys(a.cond as object).every((k) => k === "opponentTurn" || k === "ownTurn" || k === "__eid")
        // 「相手の手札1枚を見て、そのコスト以下の〜を破壊する」の2つは1つの対象として扱う：
        // 見たコストは使用の宣言の時点では分からないので、コストの上限を外して破壊できる候補の有無だけを見る
        // （BS25-083。CONFIRMED_RULES §6。手札が0枚・破壊できる体がいないのどちらでも使用できない）
        let peekDestroy: boolean | null = null
        action.actions.forEach((a, i) => {
            if (peekDestroy !== null) {
                results.push(peekDestroy)
                peekDestroy = null
                return
            }
            const next = action.actions[i + 1]
            if (a.type === "peekOpponentHand" && next?.type === "destroy" && next.filter?.maxCostAsLast === true) {
                const { maxCostAsLast: _m, ...filter } = next.filter
                const probe = { ...next, filter } as EffectAction
                peekDestroy = targetMissing(state, pid, a, card, paidWithSoulCore) === true || !canPayResolve(state, pid, null, probe, colors, "magic")
                results.push(peekDestroy)
                return
            }
            results.push(i > 0 && (dependsOnPrev(a) || turnAddOn(a)) ? results[i - 1]! : targetMissing(state, pid, a, card, paidWithSoulCore))
        })
        if (results.some((r) => r === null)) return null
        return results.every((r) => r === true)
    }
    if (action.type === "chooseActionMode") {
        // viableOnly（BSC16-036・038）：成立するモードが1つも無ければ使用できない
        if (action.viableOnly) {
            const viable = viableModeIndexes(state, pid, null, action, colors, "magic")
            return viable !== null && viable.length === 0
        }
        const modeResults = action.modes.map((m) => targetMissing(state, pid, { type: "sequence", actions: m.actions }, card, paidWithSoulCore))
        if (modeResults.some((r) => r === null)) return null
        return modeResults.every((r) => r === true)
    }
    if (action.type === "if") {
        // コストの支払いに[ソウルコア]を使ったかは使用宣言の時点で決まっているので、
        // その条件の if は実際に選ばれる側だけを見る（BS31-106-2 は使わなければ何も起きず使用できず、
        // BS31-108-1 は使えばアルティメットも対象になる）。支払い方が分からない呼び出しでは、
        // どちらかの払い方で対象が取れれば使用できるものとして見る
        if (action.cond !== undefined && "paidWithSoulCore" in action.cond) {
            if (paidWithSoulCore === true) return targetMissing(state, pid, action.then, card, paidWithSoulCore)
            if (paidWithSoulCore === false) return action.else === undefined ? true : targetMissing(state, pid, action.else, card, paidWithSoulCore)
            const thenMissing = targetMissing(state, pid, action.then, card, paidWithSoulCore)
            if (action.else === undefined) return thenMissing
            const elseMissing = targetMissing(state, pid, action.else, card, paidWithSoulCore)
            return thenMissing === true && elseMissing === true ? true : thenMissing === null || elseMissing === null ? null : false
        }
        // else がある if は、使用時点の cond の真偽で選ばれる側の対象だけを見る
        // （3式絶対零度砲 BSC19-051：条件を満たさない側は「相手のスピリット1体」なので、
        // 相手にアルティメットしかいなければ対象が無く使用できない。issue #1037。
        // ミストバラッジ BS28-078 も同形。else 付きのマジックは全カードで9枚だけ）
        if (action.else !== undefined) {
            const ctx = { state, owner: pid, opp: opponentOf(pid), self: null, sourceName: "", srcColors: colors, srcType: "magic" as const, srcExtraTypes: card.type !== "magic" ? [card.type] : undefined, sourceCardId: card.cardId, srcInstanceId: undefined, destroyContext: {}, targetInstanceId: undefined, chosenOption: undefined, chosenCardIndex: undefined, paySources: undefined, usedVia: undefined, paidWithSoulCore, soulCoreAtLeave: undefined, resolve: () => {} }
            return targetMissing(state, pid, ifCondMet(ctx, action.cond) ? action.then : action.else, card, paidWithSoulCore)
        }
        // else が無い if は cond の真偽を見ず、then の中の対象を見る
        // （青でないときも「使ったことになる」ため、使えるかは対象の有無だけで決まる。BS28-082）
        return targetMissing(state, pid, action.then, card, paidWithSoulCore)
    }
    if (action.type === "destroyBrave") {
        if (action.side === "own" || action.allHosts) return null
        const ctx = { state, owner: pid, opp: opponentOf(pid), self: null, srcColors: colors, srcType: "magic" as const }
        const filter = action.filter === undefined ? undefined : normalizeFilter(ctx as ActionCtx, { filter: action.filter })
        if (filter === SELF_REQUIRED) return true
        return destroyBraveHostCandidates(ctx, "targeted", filter, undefined, action.hostKinds).length === 0
    }
    if (action.type === "destroyOwnBrave") return ownBraveCandidates(state, pid).length === 0
    // 煌臨元カードを動かすマジック（BS40-091 セイクリッドウィング）：対象に取れる【煌臨中】スピリットの該当煌臨元カードが1枚もなければ使用できない（Q6456）
    if (action.type === "moveKourinOrigin") {
        if (action.source.from !== "kourinOrigin") {
            if (action.source.from !== "self" && action.source.from !== "eventTarget" && action.source.from !== "deckTop" && (action.source.count.kind === "any" || action.source.count.kind === "upTo")) return false
            return null
        }
        return kourinOriginPositioned(state, pid, null, undefined, action.source, action.dest, "magic", undefined).length === 0
    }
    // 自分の分身スピリットを表にする形：表にできる分身がいなければ使用できない（BS33-076）
    if (action.type === "flipBunshin") return !state.players[pid].field.spirits.some((sp) => sp.bunshinOf !== undefined && sp.waiting === undefined)
    // 自分のスピリットの効果を発揮させる形は、発揮させられる効果を持つスピリットがいなければ使用できない
    // （BS02-107 タイムリープ。CONFIRMED_RULES §6「対象を取る部分しかないマジック」。候補判定は fireEffect 側と共用）
    if (action.type === "fireEffect") return !fireEffectHasCandidate(state, pid, action)
    // 相手の個体を指定する形：指定できる個体が居なければ、後ろの「その〜」（lastTarget・moveUnder）も何も起きない
    if (action.type === "designate") {
        if (action.side !== "opponent") return null
        const opp = opponentOf(pid)
        const filter = (action.filter ?? {}) as never
        return pickEnemyCandidates(state, opp, pid, Infinity, (s) => matchesTarget(state, opp, s, filter), colors, "magic", "other", filter).length === 0
    }
    if (action.type === "moveUnder") return true
    // トラッシュなどから選んで動かすマジックは、動かせるカードが無ければ使用できない（CONFIRMED_RULES 2026-11-26。requireCandidate を書いたものだけ）
    if (action.type === "moveCards" && action.requireCandidate === true) return moveCardCandidates(state, pid, opponentOf(pid), action, undefined, card.cardId).length === 0
    if (action.type === "declare") {
        if (!action.from) return null
        const side = action.fromSide === "opponent" ? opponentOf(pid) : pid
        const zone = action.from === "nexuses" ? state.players[side].field.nexuses : state.players[side].field.spirits
        if (action.minSameName === undefined) return zone.length === 0
        const names = zone.map((i) => getCard(i.cardId).name)
        return !names.some((n) => names.filter((m) => m === n).length >= action.minSameName!)
    }
    // 相手の手札1枚を見る：手札が0枚なら「対象を取る部分」が成立しない（CONFIRMED_RULES §6。BS25-083）
    if (action.type === "peekOpponentHand") return state.players[opponentOf(pid)].hand.length === 0
    if (action.type === "revealOpponentBurst" || action.type === "peekOpponentBurst") {
        // then を持つ形（BS29-082）：相手のバーストがセットされていなければ使用できない（2026-12-09 ユーザー確認・#880）。
        // 後続が対象を取る部分だけで、その対象が1つもいないときも使用できない。色はオープンするまで分からないので、
        // 色の印を外して候補の有無だけを見る（ランダムボムの peekDestroy と同じ考え方。色で消えるだけなら使える）
        if (action.then === undefined) return null
        if (state.players[opponentOf(pid)].burst === null) return true
        const results = action.then.map((a) => targetMissing(state, pid, stripRevealedColor(a), card, paidWithSoulCore))
        if (results.some((r) => r === null)) return null
        return results.every((r) => r === true)
    }
    if (action.type === "exhaustAndForceBlock") {
        // 疲労済みも選べる。アタッカー自身は「アタックしていない」で除外（actions/forcedBlock.ts と同じ候補）
        const opp = opponentOf(pid)
        const matches = (s: CardInstance) => !isAttacking(state, s.instanceId) && matchesTarget(state, opp, s, (action.filter ?? {}) as never)
        return pickEnemyCandidates(state, opp, pid, Infinity, matches, colors, "magic", "exhaust").length === 0
    }
    if (action.type === "bpMinus") {
        // 相手のスピリット1体を選ぶ形だけ（「すべて」は対象を取らない）。
        // countCounter 指定時は解決時に0体でも使用できて何も起きない（BS31-111-1）
        if (action.all || action.filter?.lastTarget || action.countCounter !== undefined) return null
        const opp = opponentOf(pid)
        const filter = (action.filter ?? {}) as never
        return pickEnemyCandidates(state, opp, pid, Infinity, (s) => matchesTarget(state, opp, s, filter), colors, "magic", "other", filter).length === 0
    }
    if (action.type === "removeCores") {
        // 「すべて」から取る形と合計N個を分けて取る形は、候補が1つも無ければ何も起きないので使用できない
        // （BS31-101-1・102-1。issue #1133。確定規則 173〜175）。
        // 候補は解決側と同じ述語で数える（filter.kinds があるときはネクサスを候補にしない）。
        // 「取り除けない」系の床・保護は対象に取ることを防がないので、床で止まる相手しかいなくても使用できる
        if (action.target === "all" || action.target === "spread") {
            // count:"any" は0個も選べる形なので対象を取らない扱い。downTo と「その〜」の filter は
            // 使用前には取れる量を数えられないので見ない（従来どおり）
            if (action.count === "any" || action.downTo !== undefined || action.filter?.lastTarget !== undefined) return null
            // 数える数が0なら何も起きない（「闇騎士1体につき1個」で闇騎士がいない等。BS17-076）
            if (typeof action.count === "number") {
                const counted = action.countCounter === undefined ? action.count : countedAmount(state, pid, opponentOf(pid), null, action.count, action.countCounter, "magic")
                if (counted + removeCoresKyokaBonus(state, pid, action, "magic") <= 0) return true
            }
            // side:"both" は陣営ごとに解決するので、どちらか一方でも候補がいれば何か起きる
            const sides = action.side === "both" ? (["own", "opponent"] as const) : [action.side]
            const candidates = sides.reduce(
                (sum, side) => sum + removeCoresTargetCandidateCount(state, pid, side === undefined ? action : ({ ...action, side } as typeof action), colors, "magic"),
                0,
            )
            return candidates === 0
        }
        // 相手のスピリット1体を選ぶ形だけ。コア数は問わない（1個しか無い相手にも使え、何も起きない）
        if (action.side !== undefined && action.side !== "opponent") return null
        if ((action.target ?? "one") !== "one" || (action.targets ?? 1) !== 1 || action.targetsCounter !== undefined) return null
        if (action.from !== undefined && !(action.from.length === 1 && action.from[0] === "spirit")) return null
        const opp = opponentOf(pid)
        const filter = (action.filter ?? {}) as never
        return pickEnemyCandidates(state, opp, pid, Infinity, (s) => matchesTarget(state, opp, s, filter), colors, "magic", "other").length === 0
    }
    if (action.type === "lendSelfThisTurn") {
        // 自身の他の節が対象に作用したときしか発火しない見張り（bySelfEffectOnly）だけを貸す節は、単独では対象を取らない効果にならない
        const lent = card.effects.filter((e) => (e as { lentOnly?: boolean }).lentOnly === true)
        if (lent.length > 0 && lent.every((e) => (e as { bySelfEffectOnly?: boolean }).bySelfEffectOnly === true)) return true
        return null
    }
    if (action.type === "swapOpponentCores") {
        // 1体しかいなくても使える（入れ替える相手がいないため何も起きない。2026-12-16 ユーザー確認）。0体なら使用不可
        const opp = opponentOf(pid)
        const filter = (action.filter ?? {}) as never
        return pickEnemyCandidates(state, opp, pid, Infinity, (s) => matchesTarget(state, opp, s, filter), colors, "magic", "coreRemove", filter).length === 0
    }
    if (action.type === "moveCoresFromSpirit") {
        const opp = opponentOf(pid)
        const pool = action.anySide
            ? pickAnySideCandidates(state, pid, opp, () => true, colors, "magic", "coreRemove")
            : pickEnemyCandidates(state, opp, pid, Infinity, () => true, colors, "magic", "coreRemove")
        return pool.length === 0
    }
    if (action.type === "exhaust" || (action.type === "refresh" && action.target !== "self") || action.type === "placeCores") return anyStateMissing(state, pid, action, card)
    if (!ONE_TARGET_TYPES.has(action.type)) return null
    // ネクサスを戻すマジックは、戻せるネクサスが無ければ「すべて」でも使用できない（2026-10-29 ユーザー確認）
    if (action.type === "return" && action.to !== "tegamoto" && action.to !== "deckTopOrBottom" && action.to !== "trash" && action.to !== "excluded" && action.nexus === "only") {
        const both = action.anySide || (action.to === "hand" && action.side === "both")
        const sides: PlayerId[] = both ? [pid, opponentOf(pid)] : [opponentOf(pid)]
        return sides.every((side) => state.players[side].field.nexuses.length === 0)
    }
    const a =action as EffectAction & { all?: true; target?: string; costBudget?: unknown; countCounter?: unknown; filter?: { lastTarget?: unknown } }
    if ((a as { nexus?: string }).nexus === "only" && action.type !== "destroy" || a.all || a.target === "self" || a.target === "selfBrave" || a.target === "ownBrave" || a.costBudget !== undefined || a.countCounter !== undefined) return null
    // 「その〜」（前の効果の対象）は前の部分が対象を取れなければ何もしない
    if (a.filter?.lastTarget) return true
    if (action.type === "timedEffect" && action.content.every((c) => c.type === "playerRule" || c.type === "swapBattleBp" || c.type === "lifeLossDeckExcludeGuard")) return null
    // braveCostAs だけの節は後ろの破壊の補正で、単独では対象を要らない（sequence では後続の節が可否を決める）
    if (action.type === "timedEffect" && action.content.every((c) => c.type === "braveCostAs")) return true
    // 「ブロックしている自分のスピリット1体は〜」は指定ではない（フェザーバリアはブロック前にも使え、対象がいなければ何も起きない）
    if (action.type === "timedEffect" && action.content.every((c) => c.type === "immune")) return null
    // 「コスト合計○○まで好きなだけ破壊する」は0体も選べるので、選べる相手がいなくても使用できる（0体を選んだ扱い。CONFIRMED_RULES §11、2026-11-28 ユーザー確認）
    if (action.type === "destroy" && action.budget !== undefined) return null
    const one = "count" in action && typeof action.count === "number" ? ({ ...action, count: 1 } as EffectAction) : action
    return !canPayResolve(state, pid, null, one, colors, "magic")
}

// 疲労済みのスピリットも「疲労させる」の対象に選べる（回復も同じ。コアを置くは置くコアの数を問わない）（2026-10-22 ユーザー確認）
function anyStateMissing(state: GameState, pid: PlayerId, action: Extract<EffectAction, { type: "exhaust" | "refresh" | "placeCores" }>, card: CardData): boolean | null {
    const opp = opponentOf(pid)
    const colors = magicEffectiveColors(state, pid, card)
    let pids: PlayerId[]
    if (action.type === "exhaust") {
        if (action.all || action.target === "self" || action.nexus || action.nexusOnly || action.countFromBofu) return null
        // 数え方つき（「手札2枚につき1体」）は、数が0なら疲労させる対象を取れず使用できない
        if (action.countCounter !== undefined && countEffectCounter(state, pid, opp, null, action.countCounter) === 0) return true
        pids = action.anySide ? [pid, opp] : action.side === "own" ? [pid] : [opp]
    } else if (action.type === "refresh") {
        if (action.all || action.eventTargetOnly || action.countCounter !== undefined) return null
        pids = action.anySide ? [pid, opp] : [pid]
    } else {
        if (action.to !== "spirit" || (action.target ?? "one") !== "one" || action.anyField || (action.targets ?? 1) !== 1 || action.targetsCounter !== undefined) return null
        pids = [pid]
    }
    const filter = (action.filter ?? {}) as never
    const matches = (side: PlayerId) => (s: CardInstance) => matchesTarget(state, side, s, filter)
    const found = pids.some((side) =>
        side === pid
            ? state.players[side].field.spirits.some(matches(side))
            : pickEnemyCandidates(state, side, pid, Infinity, matches(side), colors, "magic", action.type === "exhaust" ? "exhaust" : "other").length > 0,
    )
    return !found
}

export function magicTargetMissing(state: GameState, pid: PlayerId, card: CardData, timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter", paidWithSoulCore?: boolean): boolean {
    const entries = magicEffectsOf(card, state, pid).filter((e) => e.timing === timing)
    if (entries.length === 0) return false
    const prev = state.currentEffectSource
    if (card.type !== "magic" && prev === undefined) {
        state.currentEffectSource = { pid, type: "magic", extraSourceTypes: [card.type], colors: magicEffectiveColors(state, pid, card), cardId: card.cardId }
    }
    try {
        return entries.every((e) => targetMissing(state, pid, e.action, card, paidWithSoulCore) === true)
    } finally {
        if (prev === undefined) delete state.currentEffectSource
        else state.currentEffectSource = prev
    }
}

// 煌臨元のマジックを破棄して発揮する効果（BS43-057-3）で選べるカード。
// いま発揮して効果を解決できるものだけ（対象が要るのに1体もいないマジックは候補に出さない）
export function kourinOriginResolvableMagicCandidates(state: GameState, pid: PlayerId, source: CardInstance): string[] {
    return kourinOriginFlashMagicCandidates(state, pid, source).filter((id) => !magicTargetMissing(state, pid, getCard(id), "flash"))
}
