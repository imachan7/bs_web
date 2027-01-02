// 疲労・回復系のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { boardResistanceAgainst, hasNexusEffectImmunity } from "../../../../shared/rules/resistance"
import { heavyExhaustableGrandwalkers } from "../../../../shared/rules/grandwalker"
import { targetableSpirits, targetableNexuses } from "../targeting"
import { refreshGrandwalkersHandler } from "../grandwalker/refresh"
import { isReturnWaiting } from "../../../../shared/rules/waiting"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { redirectReentryId, settleList, settleOne } from "../designation"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, CardType, Color, EffectAction, GameState, Keyword, PlayerId, TargetFilter, TimedContent } from "../../type"
import { refreshLevelAsOverrides } from "../state/continuous"
import { currentLevel, getCard, log } from "../GameState"
import { resolveInOrder } from "../GameState"
import { currentRecordScope, lastMovedOf, lastTargetsOf, recordMoved, recordTargets } from "../record"
import { isOnceUsed, markOnceUsed } from "../oncePerTurn"
import {
    canExhaustNexus,
    bothSidesPids,
    countEffectCounter,
    destroySpirit,
    exhaustSpirit,
    exhaustNexus,
    heavyExhaustSpirit,
    refreshSpirit,
    findSpiritAny,
    isResisted,
    askPayToNegateIfNeeded,
    gateTargetedApply,
    resistanceAgainst,
    pickAnySideCandidates,
    pickEnemyByBp,
    pickEnemyCandidates,
    requestChoice,
    requestUpToChoice,
    returnSpiritToDeckTop,
    returnSpiritToHand,
    tryInteractiveTargetChoice,
    hasBofuChooserSelf,
    bofuCountFor,
    continuousKeywordGrantCount,
    recordTimed,
    recordBp,
} from "../EffectModules"
import { battlerOwnerOf, fieldCandidates, KEYWORDS, timedContentsOn, cardNameContains, effectActiveAtLevel, effectiveBp, hasArmorAgainst, hasFullEffectImmunity, hasMagicImmunity, instColors, instHasColor, instHasCost, isVanillaCard, matchesFamilyFilter, matchesTarget, pierces, spiritHasFamily, spiritHasKeyword, instMatchesCostFilter, instIsCombined, bravesOf } from "../../../../shared/rules"
import { attemptOf, effectivePierceFor, exhaustCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { detachBraveByEffect } from "../brave"
import { COLOR_LABELS } from "../../../../data/constants"
import { countedAmount } from "../counted"
import { exhaustWithinBudget } from "./exhaustBudget"
import { kyoshuLimitOf, kyoshuUsedOf } from "../keywords/kyoshu"
import { kyokaBonus } from "../keywords/kyoka"
import { grantedExhaustSwitch, KIND_SWITCH_ULTIMATE } from "../exhaustKindSwitch"

// 疲労させたときのログ。**どのカードの効果で疲労したのか**が対戦者に分かるように発生源を前に置く
// （2026-08-10 ユーザー要望。【暴風】由来のときはキーワード名まで出す＝颶風高原がどれを戻すのか追えるように）
function exhaustLog(sourceName: string, targetName: string, byBofu: boolean): string {
    return `${sourceName}${byBofu ? "の【暴風】" : ""}：${targetName}は疲労した。`
}

// count:"any" を解いたあとの形。本体は数値の count だけを扱う
type ExhaustNum = Omit<Extract<EffectAction, { type: "exhaust" }>, "count"> & { count: number }

// 「この効果で疲労した」の記録（lastMoved）。効果の解決前後で疲労状態に変わった個体を差分で取る。
// recordAppend を内側の action に載せて、選択の再入（spread で引き継がれる）では追記にする
let exhaustDepth = 0
const exhaustHandler: ActionHandler<"exhaust"> = (ctx, action) => {
    const { state } = ctx
    if (action.side !== "own") {
        const effPierce = effectivePierceFor(ctx, "exhaust", action.pierce)
        if (effPierce !== undefined) action = { ...action, pierce: effPierce }
    }
    // exhaustKindSwitch：相手への疲労効果（既定の対象はスピリット）ごとに、対象をアルティメットへ変えるかを持ち主に確認する
    if (action.kindSwitch === undefined && action.side === undefined && action.target === undefined && !action.nexus && !action.nexusOnly && !action.fieldMagicOnly && action.filter?.kinds === undefined && grantedExhaustSwitch(state, ctx.owner, ctx.self)) {
        requestChoice(state, ctx.owner, `${ctx.sourceName}：疲労させる対象をスピリットからアルティメットに変更しますか？`, [], false, { ...action, kindSwitch: "asked" }, ctx.self, "option", [KIND_SWITCH_ULTIMATE, "変更しない"])
        return
    }
    if (action.kindSwitch === "asked") {
        action = { ...action, kindSwitch: "done", ...(ctx.chosenOption === KIND_SWITCH_ULTIMATE ? { filter: { ...action.filter, kinds: ["ultimate" as const] } } : {}) }
    }
    const scope = currentRecordScope(state)
    const spirits = () => [...state.players.p1.field.spirits, ...state.players.p1.field.ultimates, ...state.players.p2.field.spirits, ...state.players.p2.field.ultimates]
    const before = new Set(spirits().filter((s) => s.isRested).map((s) => s.instanceId))
    exhaustDepth++
    try {
        exhaustBody(ctx, { ...action, recordAppend: true })
    } finally {
        exhaustDepth--
    }
    if (exhaustDepth > 0) return // 入れ子（残りを選び直す再入）の疲労は外側の差分に含まれる
    const ids = spirits().filter((s) => s.isRested && !before.has(s.instanceId)).map((s) => s.cardId)
    recordMoved(state, action.recordAppend ? [...lastMovedOf(state, scope), ...ids] : ids, scope)
}

const exhaustBody: ActionHandler<"exhaust"> = (ctx, action) => {
    if (action.budget) return exhaustWithinBudget(ctx, action)
    if (action.count !== "any") return exhaustCore(ctx, action as ExhaustNum)
    const { state, owner, opp, self, sourceName, srcType, targetInstanceId } = ctx
    // 好きなだけ（0体以上）。自分側は選ぶたびに残りの候補で聞き直し、非対話は候補すべて
    if (action.side === "own") {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}の疲労付与：BP参照元がいなかった。`)
            return
        }
        // 疲労状態も対象に選べる（確定規則298行目）。選んでも記録（実際に疲労させた分）には入らない
        const matches = (s: CardInstance) => matchesTarget(state, owner, s, filter, self?.instanceId) && !action.excludeIds?.includes(s.instanceId)
        const candidates = () => targetableSpirits(state, owner, matches, filter)
        const ask = (picked?: string) =>
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：疲労させる自分のスピリットを選んでください（好きなだけ）`,
                candidates().filter((s) => s.instanceId !== picked).map((s) => s.instanceId),
                { ...action, excludeIds: [...(action.excludeIds ?? []), ...(picked ? [picked] : [])] },
                self,
            )
        if (targetInstanceId !== undefined) {
            const found = candidates().find((s) => s.instanceId === targetInstanceId)
            if (!found) {
                log(state, `${sourceName}の疲労付与：対象がいなかった。`)
                return
            }
            // excludeIds は「この効果で疲労させた個体」だけを積む（選択の再入ごとに記録の枠が変わるため、記録の累積もここから作る）。
            // 疲労状態の個体は選べるが積まないので、聞き直しの候補に残る
            const sofar = action.excludeIds ?? []
            const exhaustedNow = !found.isRested
            if (exhaustedNow) {
                exhaustSpirit(state, owner, found, exhaustCauseOf(ctx, "targeted"))
                log(state, exhaustLog(sourceName, getCard(found.cardId).name, false))
                recordTargets(state, [...sofar, found.instanceId])
            } else {
                recordTargets(state, sofar)
                log(state, `${getCard(found.cardId).name}はすでに疲労している。`)
            }
            if (state.interactiveTargets) ask(exhaustedNow ? found.instanceId : undefined)
            return
        }
        if (state.interactiveTargets) {
            ask()
            return
        }
        const all = candidates().filter((s) => !s.isRested) // 非対話は実際に疲労する分だけ
        for (const s of all) {
            exhaustSpirit(state, owner, s, exhaustCauseOf(ctx, "area"))
            log(state, exhaustLog(sourceName, getCard(s.cardId).name, false))
        }
        if (all.length === 0) log(state, `${sourceName}の疲労付与：対象がいなかった。`)
        else recordTargets(state, all.map((s) => s.instanceId))
        return
    }
    // 相手側・anySide は「上限=その場のスピリット数」の upTo に畳む（絞り込みで候補が減る分は本体が見る）
    const n = state.players[opp].field.spirits.length + (action.anySide ? state.players[owner].field.spirits.length : 0)
    if (n === 0) {
        log(state, `${sourceName}の疲労付与：対象がいなかった。`)
        return
    }
    exhaustCore(ctx, { ...action, count: n, upTo: true, kyokaSettled: true }) // 場の数から算出した上限。【強化】の加算対象にしない
}

const exhaustCore = (ctx: ActionCtx, action: ExhaustNum): void => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 回復状態の体数から逆算した count で既存の経路に合流する
        if (action.untilRefreshedCount !== undefined) {
            const side = action.side === "own" ? owner : opp
            const readyCount = state.players[side].field.spirits.filter((s) => !s.isRested).length
            const n = Math.max(0, readyCount - action.untilRefreshedCount)
            const { untilRefreshedCount: _urc, ...rest } = action
            if (n === 0) {
                log(state, `${sourceName}：すでに条件を満たしているため疲労させなかった。`)
                return
            }
            action = { ...rest, count: n, kyokaSettled: true } // 場の数から算出。【強化】の加算対象にしない
        }
        if (action.fieldMagicOnly) {
            exhaustOwnFieldMagic(ctx, action)
            return
        }
        if (action.nexusOnly) {
            exhaustOwnNexus(ctx, action)
            return
        }
        if (action.nexus) {
            exhaustNexusOrSpirit(ctx, action)
            return
        }
        if (action.all) {
            exhaustAllTargets(ctx, action)
            return
        }
        // target:"self"：発生源自身（スピリット／ネクサス）を疲労させる。pay のコストもデータ由来の「このスピリットを疲労させる」も同じ経路。
        // fieldEvent で self が相手側のイベント対象のときだけ、持ち主と実行者が異なり耐性を見る
        if (action.target === "self") {
            if (!self) {
                log(state, `${sourceName}：疲労対象がいなかった。`)
                return
            }
            if (self.isRested) {
                log(state, `${getCard(self.cardId).name}はすでに疲労状態のため何もしなかった。`)
                return
            }
            const selfPid = findSpiritAny(state, self.instanceId)?.pid ?? owner
            const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
            if (selfPid !== owner && isResisted(state, selfPid, self, attemptOf(ctx, "exhaust", "area", pierceOpt))) {
                log(state, `${getCard(self.cardId).name}は${sourceName}の効果を受けないため疲労しなかった。`)
                return
            }
            exhaustSpirit(state, selfPid, self, exhaustCauseOf(ctx, "area", pierceOpt))
            log(state, exhaustLog(sourceName, getCard(self.cardId).name, false))
            return
        }
        // side:"own"（pay の cost 用）：相手ではなく自分のスピリットを疲労させる
        if (action.side === "own") {
            const filter = normalizeFilter(ctx, action)
            if (filter === SELF_REQUIRED) {
                log(state, `${sourceName}の疲労付与：BP参照元がいなかった。`)
                return
            }
            const matchesOwn = (s: CardInstance) => !s.isRested && matchesTarget(state, owner, s, filter, self?.instanceId)
            if (targetInstanceId !== undefined && !action.choosing && !action.picked) {
                const found = fieldCandidates(state.players[owner], filter).find((s) => s.instanceId === targetInstanceId)
                if (!found || !matchesOwn(found)) {
                    log(state, `${sourceName}の疲労付与：対象がいなかった。`)
                    return
                }
                exhaustSpirit(state, owner, found, exhaustCauseOf(ctx, "targeted"))
                log(state, exhaustLog(sourceName, getCard(found.cardId).name, false))
                recordTargets(state, [found.instanceId])
                return
            }
            // 複数は全部選んでから疲労させる（pickTargets.ts）。自動選択は実効BP最小（コストとして失う損が小さい方）。
            // autoPickMaxBp は疲労させた個体のBPがそのまま得になる効果（BP+(疲労させたスピリットのBP)）用で、BP最大を選ぶ
            const candidates = targetableSpirits(state, owner, matchesOwn, filter)
            let ids: string[] | null
            if (state.interactiveTargets) {
                ids = pickTargets(ctx, action, { candidates: candidates.map((s) => s.instanceId), count: action.count, upTo: action.upTo === true, prompt: `${sourceName}：疲労させる自分のスピリットを選んでください`, verb: "疲労させる" })
                if (ids === null) return
            } else {
                const better = (a: number, b: number) => (action.autoPickMaxBp ? a > b : a < b)
                ids = [...candidates]
                    .sort((x, y) => (better(effectiveBp(state, owner, x), effectiveBp(state, owner, y)) ? -1 : better(effectiveBp(state, owner, y), effectiveBp(state, owner, x)) ? 1 : 0))
                    .slice(0, action.count)
                    .map((s) => s.instanceId)
            }
            const exhausted: string[] = []
            for (const id of ids) {
                const target = fieldCandidates(state.players[owner], filter).find((s) => s.instanceId === id)
                if (!target || target.isRested) continue
                exhaustSpirit(state, owner, target, exhaustCauseOf(ctx, "targeted"))
                log(state, exhaustLog(sourceName, getCard(target.cardId).name, false))
                exhausted.push(target.instanceId)
            }
            if (exhausted.length === 0) log(state, `${sourceName}の疲労付与：対象がいなかった。`)
            recordTargets(state, exhausted)
            return
        }
        // countFromBofu（【暴風】の onBlocked エントリ）：カード側の固定 count ではなく、
        // 実効指定数（静的 count ＋ bofuCountBonus）で解決し直す。BS08ゲラン准将Lv2 の
        // 「自分のスピリットすべての【暴風】の指定数を+1する」はこの経路でだけ届く
        if (action.countFromBofu) {
            const bofu = self ? bofuCountFor(state, owner, self) : 0
            if (bofu === 0) {
                log(state, `${sourceName}：【暴風】を持たないため疲労させなかった。`)
                return
            }
            // フラグは**ここで落とす**。残したまま interactive の再入（count-1 の派生 action）へ
            // 引き継ぐと、再入のたびに実効指定数へ戻って疲労が止まらなくなる
            // bofuSource は落とさずに立てる：選択の再入（count-1 の派生 action や chooserIsTarget の
            // 差し替え）をまたいで「この疲労は【暴風】由来」を持ち回るため
            const { countFromBofu: _resolved, ...rest } = action
            action = { ...rest, count: bofu, bofuSourcePid: owner, kyokaSettled: true } // 【暴風】の指定数は体数でない。【強化】の加算対象にしない
        }
        // countCounter（BS10-029木星神龍ノブナガード・ゼウシス「自分の合体スピリット1体につき」）：
        // count×EffectCounterの値を疲労させる体数として使う（coreRemove.countCounterと同型）
        if (action.countCounter !== undefined) {
            const n = countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType)
            const { countCounter: _cc, ...restCc } = action
            if (n === 0) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            action = { ...restCc, count: n }
        }
        // 【強化】（緑）：相手のスピリットへの疲労効果の体数+n体（重疲労も含む：Q770。追加の対象も元の効果の絞り込みに従う）。
        // ここより上の分岐（【暴風】・untilRefreshedCount・好きだけ派生）は数値で書かれた体数ではないので効かない
        if (typeof action.count === "number" && action.kyokaSettled !== true && !action.anySide && action.side !== "own") {
            const n = kyokaBonus(state, owner, "exhaust", srcType)
            if (n > 0) action = { ...action, count: action.count + n, kyokaSettled: true }
        }
        // 絞り込みは共通の TargetFilter に一本化（level/cost の2軸）
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}の疲労付与：BP参照元がいなかった。`)
            return
        }
        // excludeTarget（BS01甲精ディース）：誘発から渡ってくる targetInstanceId（＝ブロッカー）は
        // 疲労させる対象ではなく**除外する**対象。以降の候補判定から外し、明示ターゲット扱いもしない
        const excludedId = action.excludeTarget ? targetInstanceId : undefined
        // BS07ワールウィンド：【暴風】で疲労させる対象を、疲労させられる側ではなく持ち主自身が選ぶ。
        // 以降は chooserIsTarget を落とした action として扱う（選択者と表示プロンプトが切り替わる）
        if (action.chooserIsTarget && hasBofuChooserSelf(state, owner)) {
            const { chooserIsTarget: _dropped, ...rest } = action
            log(state, `${sourceName}：【暴風】で疲労させる相手のスピリットを自分で指定する。`)
            // targetInstanceId（excludeTarget が除外に使うブロッカー）と発生源の色・種別は
            // 明示的に引き継ぐ（ctx.resolve は省略すると undefined を渡す設計のため）
            ctx.resolve(rest, { targetInstanceId })
            return
        }
        const matchesLevel = (s: CardInstance) =>
            s.instanceId !== excludedId && matchesTarget(state, opp, s, filter, self?.instanceId)
        // 未指定時（自動選択・対象choice共通）は対象が常に相手側（opp）のため、疲労免疫を無条件でフィルタする
        // 疲労耐性は候補列挙（pickEnemy*）へ op:"exhaust" を渡すことで効く
        const matchesCandidate = (s: CardInstance) => matchesLevel(s) && !action.excludeIds?.includes(s.instanceId) // 疲労状態も選べる（確定規則298行目）。「回復状態の〜」は filter.refreshed が絞る
        // highestLevel（SD13-005 連鎖「最もLvの高い相手のスピリット1体を疲労させる」）：候補の最大Lvへ
        // 絞る。同Lvが複数残れば候補全員が level に一致するので、対話時は対象選択に回る
        if (action.filter?.highestLevel) {
            const pool = pickEnemyCandidates(state, opp, owner, Infinity, matchesCandidate, srcColors, srcType, "exhaust", filter, action.pierce)
            if (pool.length > 0) filter.level = [pool.reduce((m, s) => Math.max(m, currentLevel(s).level), 0)]
        }
        const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
        // 対象指定時はその1体のみ処理（既に疲労済み・levelFilter不一致ならログを出して何もしない）
        if (targetInstanceId && !action.excludeTarget && !action.choosing && !action.picked) {
            const found0 = findSpiritAny(state, targetInstanceId)
            if (!found0) {
                log(state, `${sourceName}の疲労付与：対象がいなかった。`)
                return
            }
            const exhaustAttempt = attemptOf(ctx, "exhaust", "targeted", pierceOpt)
            // 付け替えの答えで再入すると picked が立つので、この分岐には来ない（汎用の選択経路が picked を読む）
            const moved = settleOne(ctx, action, found0.inst, pickEnemyCandidates(state, opp, owner, Infinity, matchesCandidate, srcColors, srcType, "exhaust", filter, action.pierce).map((s) => s.instanceId), exhaustAttempt)
            if (moved === null) return
            const found = findSpiritAny(state, moved.instanceId) ?? found0
            // excludeIds 付き＝count 体を1体ずつ選んでいる途中。この1体の処理が済んだら（受けなかった場合も含め）残りを選び直す
            const chainNext = (): void => {
                if (action.excludeIds === undefined || action.count <= 1) return
                ctx.resolve({ ...action, count: action.count - 1, excludeIds: [...action.excludeIds, found.inst.instanceId] })
            }
            // 「手札を破棄することで効果を受けない」は払うかを守る側に聞いてから判定する（BS08竜騎集う円卓Lv2）
            if (askPayToNegateIfNeeded(state, found.pid, found.inst, exhaustAttempt, action, self, sourceName)) return
            const resisted = resistanceAgainst(state, found.pid, found.inst, exhaustAttempt)
            if (resisted) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                chainNext()
                return
            }
            if (!matchesLevel(found.inst)) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の対象条件を満たさない。`)
                chainNext()
                return
            }
            if (found.inst.isRested) {
                log(
                    state,
                    `${getCard(found.inst.cardId).name}はすでに疲労している。`,
                )
                chainNext()
                return
            }
            exhaustSpirit(state, found.pid, found.inst, exhaustCauseOf(ctx, "targeted", { ...(action.bofuSourcePid !== undefined ? { bofu: { pid: action.bofuSourcePid, instanceId: self?.instanceId }, actorPid: action.bofuSourcePid, sourceType: "spirit" as const } : {}), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) }))
            log(state, exhaustLog(sourceName, getCard(found.inst.cardId).name, action.bofuSourcePid !== undefined))
            applyNoRefreshMarks(state, found.inst, action, owner, srcColors, srcType)
            chainNext()
            // upTo：1体処理するたびに残数で聞き直す（再開スタックには積まない。2026-09-28）
            if (action.upTo) {
                recordTargets(state, [found.inst.instanceId])
                const remaining = action.count - 1
                if (remaining > 0) {
                    const nextCandidates = (
                        action.anySide
                            ? pickAnySideCandidates(state, owner, opp, (sp) => matchesLevel(sp) && sp.instanceId !== found.inst.instanceId && !action.excludeIds?.includes(sp.instanceId), srcColors, srcType, "exhaust", filter, action.pierce)
                            : pickEnemyCandidates(state, opp, owner, Infinity, matchesCandidate, srcColors, srcType, "exhaust", filter, action.pierce)
                    ).map((s) => s.instanceId)
                    requestUpToChoice(
                        state,
                        owner,
                        action.anySide
                            ? `${sourceName}：疲労させるスピリットを選んでください（あと${remaining}体まで）`
                            : action.chooserIsTarget
                              ? `${sourceName}：疲労させる自分のスピリットを選んでください（あと${remaining}体まで）`
                              : `${sourceName}の疲労付与：対象を選んでください（あと${remaining}体まで）`,
                        nextCandidates,
                        { ...action, count: remaining, excludeIds: [...(action.excludeIds ?? []), found.inst.instanceId] },
                        self,
                        action.chooserIsTarget ? opp : undefined,
                    )
                }
            }
            return
        }
        // interactive の選択後に再入するときは excludeTarget を落とす。
        // 残したままだと、プレイヤーが選んだ instanceId を「除外する対象」と誤読して自動選択に落ちてしまう
        const { excludeTarget: _excludeTarget, ...actionForChoice } = action
        // 複数は全部選んでから疲労させる（2026-11-12 ユーザー決定。pickTargets.ts）。
        // anySide（BS03-104 運命分かつ岐路など）は自分側に疲労免疫・装甲を見ない（既存の anySide 系と同じ非対称ルール）。
        // chooserIsTarget（【暴風】）は疲労させられる側が選び、解決は発生源の持ち主の効果として行う
        const pool = action.anySide
            ? pickAnySideCandidates(state, owner, opp, (sp) => matchesLevel(sp) && !action.excludeIds?.includes(sp.instanceId), srcColors, srcType, "exhaust", filter, action.pierce)
            : pickEnemyCandidates(state, opp, owner, Infinity, matchesCandidate, srcColors, srcType, "exhaust", filter, action.pierce)
        let ids: string[] | null
        if (state.interactiveTargets) {
            ids = pickTargets(ctx, actionForChoice, {
                candidates: pool.map((sp) => sp.instanceId),
                count: action.count,
                upTo: action.upTo === true,
                prompt: action.anySide
                    ? `${sourceName}：疲労させるスピリットを選んでください`
                    : action.chooserIsTarget
                      ? `${sourceName}：疲労させる自分のスピリットを選んでください`
                      : `${sourceName}の疲労付与：対象を選んでください`,
                verb: "疲労させる",
                ...(action.chooserIsTarget ? { chooserPid: opp } : {}),
            })
            if (ids === null) return
        } else {
            // 自動は実効BP最大から count 体（両陣営は相手側→自分側の順で同値は先勝ち）
            ids = []
            for (let i = 0; i < action.count; i++) {
                // 非対話の自動選択は回復状態を先に（疲労済みは体数が余ったときだけ充てる）
                const target = action.anySide
                    ? pool.filter((sp) => !ids!.includes(sp.instanceId)).sort((a, b) => Number(a.isRested) - Number(b.isRested) || effectiveBp(state, owner, b) - effectiveBp(state, owner, a))[0]
                    : pickEnemyByBp(state, opp, owner, Infinity, (s) => matchesCandidate(s) && !s.isRested && !ids!.includes(s.instanceId), srcColors, srcType, "exhaust", filter, action.pierce) ??
                      pickEnemyByBp(state, opp, owner, Infinity, (s) => matchesCandidate(s) && !ids!.includes(s.instanceId), srcColors, srcType, "exhaust", filter, action.pierce) ??
                      undefined
                if (!target) break
                ids.push(target.instanceId)
            }
        }
        const passed = gatePickedTargets(
            ctx,
            actionForChoice,
            ids,
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "exhaust", "targeted", pierceOpt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => action.anySide === true && pid === owner,
        )
        if (passed === null) return
        let exhausted = 0
        const exhaustedIds: string[] = []
        for (const id of passed) {
            const found = findSpiritAny(state, id)
            if (!found || found.inst.isRested) continue
            exhaustedIds.push(id)
            exhaustSpirit(state, found.pid, found.inst, exhaustCauseOf(ctx, "targeted", { ...(action.bofuSourcePid !== undefined ? { bofu: { pid: action.bofuSourcePid, instanceId: self?.instanceId }, actorPid: action.bofuSourcePid, sourceType: "spirit" as const } : {}), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) }))
            exhausted += 1
            log(state, exhaustLog(sourceName, getCard(found.inst.cardId).name, action.bofuSourcePid !== undefined))
            applyNoRefreshMarks(state, found.inst, action, owner, srcColors, srcType)
        }
        if (exhausted === 0 && ids.length === 0) log(state, `${sourceName}の疲労付与：対象がいなかった。`)
        recordTargets(state, exhaustedIds)
}

// 疲労させた個体に回復不可の印を立てる（単体・複数・全体で共有）
function applyNoRefreshMarks(
    state: GameState,
    inst: CardInstance,
    action: { noRefreshUntilOwnEndSteps?: number; noRefreshUntilGameEnd?: true },
    actorPid: PlayerId,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): void {
    // noRefreshUntilOwnEndSteps（BS12-078カシオペアシール）：疲労させた「そのスピリット」に立てる
    if (action.noRefreshUntilOwnEndSteps !== undefined) {
        inst.noRefreshUntilOwnEndSteps = action.noRefreshUntilOwnEndSteps
        log(state, `${getCard(inst.cardId).name}：『自分のエンドステップ』を${action.noRefreshUntilOwnEndSteps}回行うまで回復できない。`)
    }
    // noRefreshUntilGameEnd（BS35-XX01 緑の起源龍ヴィリジオラス。Q5840・Q5842）
    if (action.noRefreshUntilGameEnd === true) {
        inst.noRefreshUntilGameEnd = [
            ...(inst.noRefreshUntilGameEnd ?? []),
            { actorPid, sourceColors: srcColors ? [...srcColors] : [], sourceType: srcType ?? "spirit" },
        ]
        log(state, `${getCard(inst.cardId).name}：ゲーム中回復できない。`)
    }
}

// 「すべて」の疲労は範囲の効果（attempt が "area"）。両陣営は bothSidesPids（封印された魔導書の片側への変更を見る）
function exhaustAllTargets(ctx: ActionCtx, action: ExhaustNum): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：条件の参照元がいなかった。`)
        return
    }
    const sides: PlayerId[] = action.anySide ? bothSidesPids(state, srcType) : [opp]
    const list: { pid: PlayerId; inst: CardInstance; instanceId: string }[] = []
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    for (const pid of sides) {
        for (const s of fieldCandidates(state.players[pid], filter)) {
            if (s.isRested) continue
            if (!matchesTarget(state, pid, s, filter, self?.instanceId)) continue
            if (boardResistanceAgainst(state, pid, s, attemptOf(ctx, "exhaust", "area", pierceOpt)) !== null) continue
            list.push({ pid, inst: s, instanceId: s.instanceId })
        }
    }
    const settled = settleList(ctx, action, list, attemptOf(ctx, "exhaust", "area", pierceOpt))
    if (settled === null) return
    let exhausted = 0
    const exhaustedIds: string[] = []
    for (const t of settled) {
        if (exhaustSpirit(state, t.pid, t.inst, exhaustCauseOf(ctx, "area", pierceOpt))) {
            applyNoRefreshMarks(state, t.inst, action, owner, srcColors, srcType)
            exhaustedIds.push(t.inst.instanceId)
            exhausted++
        }
    }
    recordTargets(state, exhaustedIds)
    log(state, `${sourceName}：条件を満たす${exhausted}体を疲労させた。`)
}

// 対話時はスピリットとネクサスを同じ候補一覧に並べて使用者が1つずつ選ぶ（2026-09-27 ユーザー決定）。
// ネクサスには疲労の耐性を持つカードが無いので耐性判定をしない
// 自分のネクサスを疲労させるコスト（pay の cost 用。BS42-070「自分のネクサス2つを疲労させることで」）。
// 候補が count より多いとき対話中は持ち主が選ぶ。非対話はコア数最少（同数はフィールドの先頭側）
// FW1-18（BS48-X05・Q7748）：自分のフィールドにあるマジックカード（field.magics）を疲労させる
function exhaustOwnFieldMagic(ctx: ActionCtx, action: ExhaustNum): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const filter = action.filter ? normalizeFilter(ctx, action) : undefined
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：疲労させる自分のマジックカードの参照元がいなかった。`)
        return
    }
    const candidates = state.players[owner].field.magics.filter(
        (m) => !m.isRested && (filter === undefined || matchesTarget(state, owner, m, filter, self?.instanceId)),
    )
    if (candidates.length === 0) {
        log(state, `${sourceName}：疲労させられる自分のフィールドのマジックカードがなかった。`)
        return
    }
    const count = Math.min(action.count, candidates.length)
    let ids: string[] | null
    if (count === 1 && candidates.length > 1 && targetInstanceId !== undefined && candidates.some((m) => m.instanceId === targetInstanceId)) {
        ids = [targetInstanceId]
    } else if (state.interactiveTargets && candidates.length > count) {
        ids = pickTargets(ctx, action, { candidates: candidates.map((m) => m.instanceId), count, upTo: action.upTo === true, prompt: `${sourceName}：疲労させる自分のフィールドのマジックカードを選んでください`, verb: "疲労させる" })
        if (ids === null) return
    } else {
        ids = candidates.slice(0, count).map((m) => m.instanceId)
    }
    const exhausted: string[] = []
    for (const id of ids) {
        const magic = candidates.find((m) => m.instanceId === id)
        if (!magic || magic.isRested) continue
        magic.isRested = true
        log(state, exhaustLog(sourceName, getCard(magic.cardId).name, false))
        exhausted.push(magic.instanceId)
    }
    recordTargets(state, exhausted)
}

function exhaustOwnNexus(ctx: ActionCtx, action: ExhaustNum): void {
    const { state, owner, self, sourceName, srcType, targetInstanceId } = ctx
    if (!canExhaustNexus(state, owner)) {
        log(state, `${sourceName}：ネクサスを疲労させられないため発動しなかった。`)
        return
    }
    const filter = action.filter ? normalizeFilter(ctx, action) : undefined
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：疲労させる自分のネクサスの参照元がいなかった。`)
        return
    }
    const baseCandidates = action.grandwalkerOnly
        ? []
        : targetableNexuses(state, owner, (n) => !n.isRested && (filter === undefined || matchesTarget(state, owner, n, filter, self?.instanceId)))
    const gwCandidates = action.includeGrandwalker || action.grandwalkerOnly
        ? state.players[owner].field.grandwalkers.filter((n) => !n.isRested && !action.excludeGrandwalkerIds?.includes(n.instanceId) && (filter === undefined || matchesTarget(state, owner, n, filter, self?.instanceId)))
        : []
    const candidates = gwCandidates.length === 0 ? baseCandidates : [...baseCandidates, ...gwCandidates]
    if (candidates.length === 0) {
        log(state, `${sourceName}：疲労させられる自分のネクサスがなかった。`)
        return
    }
    const count = Math.min(action.count, candidates.length)
    let ids: string[] | null
    if (count === 1 && candidates.length > 1 && targetInstanceId !== undefined && candidates.some((n) => n.instanceId === targetInstanceId)) {
        ids = [targetInstanceId]
    } else if (state.interactiveTargets && candidates.length > count) {
        const label = action.grandwalkerOnly ? "創界神ネクサス" : action.includeGrandwalker ? "ネクサス/創界神ネクサス" : "ネクサス"
        ids = pickTargets(ctx, action, { candidates: candidates.map((n) => n.instanceId), count, upTo: action.upTo === true, prompt: `${sourceName}：疲労させる自分の${label}を選んでください`, verb: "疲労させる" })
        if (ids === null) return
    } else {
        ids = [...candidates].sort((a, b) => a.cores - b.cores).slice(0, count).map((n) => n.instanceId)
    }
    const exhausted: string[] = []
    for (const id of ids) {
        const nexus = candidates.find((n) => n.instanceId === id)
        if (!nexus || nexus.isRested) continue
        exhaustNexus(state, owner, nexus, { kind: "cost", actorPid: owner, sourceType: srcType, sourceInstanceId: self?.instanceId, ...(action.viaKyoshu ? { kyoshu: true as const } : {}) })
        log(state, exhaustLog(sourceName, getCard(nexus.cardId).name, false))
        exhausted.push(nexus.instanceId)
    }
    recordTargets(state, exhausted)
}

function exhaustNexusOrSpirit(ctx: ActionCtx, action: ExhaustNum): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const oppField = state.players[opp].field
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    const nexusImmune = !pierces(action.pierce, null) && hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)
    // 絞り込みはスピリットにもネクサスにも掛かる（CB15-X03「コアの数以下の相手のスピリット/ネクサスすべて」）
    const filter = action.filter === undefined ? undefined : normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}の疲労付与：参照元がいなかった。`)
        return
    }
    const fits = (t: CardInstance): boolean => filter === undefined || matchesTarget(state, opp, t, filter, self?.instanceId)
    // 疲労状態のスピリット／ネクサスも選べる（確定規則298行目）。選んだ分は excludeIds で除く
    const nexusCandidates = () => (nexusImmune ? [] : oppField.nexuses.filter((n) => !action.excludeIds?.includes(n.instanceId) && fits(n)))
    const spiritCandidates = () =>
        action.nexus === "also"
            ? oppField.spirits.filter((s) => !action.excludeIds?.includes(s.instanceId) && fits(s) && !isResisted(state, opp, s, { ...attemptOf(ctx, "exhaust", action.all ? "area" : "targeted", pierceOpt), probing: true }))
            : []
    const label = action.nexus === "also" ? "スピリット/ネクサス" : "ネクサス"

    if (action.all) {
        let exhausted = 0
        const settled = settleList(ctx, action, [...spiritCandidates(), ...nexusCandidates()], attemptOf(ctx, "exhaust", "area", pierceOpt))
        if (settled === null) return
        for (const t of settled) {
            if (oppField.spirits.includes(t)) {
                if (exhaustSpirit(state, opp, t, exhaustCauseOf(ctx, "area", pierceOpt))) exhausted++
            } else if (exhaustNexus(state, opp, t, exhaustCauseOf(ctx, "area", pierceOpt))) exhausted++
        }
        log(state, `${sourceName}：相手の${label}${exhausted}個を疲労させた。`)
        return
    }

    const askNext = (remaining: number, pickedId?: string): void => {
        if (remaining <= 0) return
        requestUpToChoice(
            state,
            owner,
            `${sourceName}：疲労させる相手の${label}を選んでください（あと${remaining}つまで）`,
            [...spiritCandidates(), ...nexusCandidates()].map((c) => c.instanceId),
            { ...withoutPicked(action), count: remaining, excludeIds: [...(action.excludeIds ?? []), ...(pickedId ? [pickedId] : [])] },
            self,
        )
    }

    if (targetInstanceId !== undefined) {
        // 付け替えの答えで再入したら、選ばれていた元の1体を付け替える（ctx.targetInstanceId は付け替え先の答え）
        const reentry = redirectReentryId(action)
        const fromId = reentry ?? targetInstanceId
        const nexus = nexusCandidates().find((n) => n.instanceId === fromId)
        let spirit = nexus ? undefined : spiritCandidates().find((s) => s.instanceId === fromId)
        if (spirit) {
            const moved = settleOne(ctx, action, spirit, spiritCandidates().map((s) => s.instanceId), attemptOf(ctx, "exhaust", "targeted", pierceOpt))
            if (moved === null) return
            spirit = moved
            // 候補の列挙は数えるだけ（probing）。払う耐性の確認と判定は、適用するこの1体で行う
            const gate = gateTargetedApply(state, opp, spirit, attemptOf(ctx, "exhaust", "targeted", pierceOpt), action, self, sourceName)
            if (gate === "asked") return
            if (gate) {
                log(state, `${getCard(spirit.cardId).name}は${sourceName}の効果を受けなかった（${gate.label}）。`)
                askNext(action.count - 1, spirit.instanceId)
                return
            }
        }
        if (nexus) exhaustNexus(state, opp, nexus, exhaustCauseOf(ctx, "targeted", pierceOpt))
        else if (spirit) exhaustSpirit(state, opp, spirit, exhaustCauseOf(ctx, "targeted", pierceOpt))
        else {
            log(state, `${sourceName}の疲労付与：対象がいなかった。`)
            return
        }
        const picked = (nexus ?? spirit)!
        log(state, exhaustLog(sourceName, getCard(picked.cardId).name, false))
        recordTargets(state, [picked.instanceId])
        askNext(action.count - 1, picked.instanceId)
        return
    }

    const count = action.count
    if (state.interactiveTargets && action.upTo) {
        askNext(count)
        return
    }
    // 非対話：スピリットを実効BP最大から優先し、残り枠をネクサスへ場の並び順で充てる
    let remaining = count
    let exhausted = 0
    const handled = new Set<string>()
    while (remaining > 0) {
        const target = spiritCandidates().filter((s) => !handled.has(s.instanceId)).sort((a, b) => Number(a.isRested) - Number(b.isRested) || effectiveBp(state, opp, b) - effectiveBp(state, opp, a))[0]
        if (!target) break
        handled.add(target.instanceId)
        // 非対話では聞かない（払えるなら払う）ので "asked" は返らない
        const gate = gateTargetedApply(state, opp, target, attemptOf(ctx, "exhaust", "targeted", pierceOpt), action, self, sourceName)
        if (gate === "asked") return
        if (gate) {
            log(state, `${getCard(target.cardId).name}は${sourceName}の効果を受けなかった（${gate.label}）。`)
            remaining--
            continue
        }
        if (exhaustSpirit(state, opp, target, exhaustCauseOf(ctx, "targeted", pierceOpt))) exhausted++
        remaining--
    }
    for (const n of [...nexusCandidates()].sort((a, b) => Number(a.isRested) - Number(b.isRested))) {
        if (remaining <= 0) break
        if (exhaustNexus(state, opp, n, exhaustCauseOf(ctx, "targeted", pierceOpt))) exhausted++
        remaining--
    }
    if (exhausted === 0) {
        log(state, `${sourceName}：疲労させる対象がいなかった。`)
        return
    }
    log(state, `${sourceName}：相手の${label}${exhausted}個を疲労させた。`)
}

// 指定色のスピリットすべてを疲労させる（exhaustAllByColor の共通部分。自動選択・色choiceの双方から使う）
function exhaustSpiritsOfColor(ctx: ActionCtx, chosen: Color, side?: "opponent"): void {
    const { state, owner, opp, sourceName, srcColors, srcType } = ctx
    let exhausted = 0
    // side:"opponent" 指定時は相手のスピリットだけ（BS07大風車の丘。既定は両陣営）
    const pids: PlayerId[] = side === "opponent" ? [opp] : (["p1", "p2"] as PlayerId[])
    for (const pid of pids) {
        for (const s of [...state.players[pid].field.spirits]) {
            if (!instHasColor(s, chosen)) continue
            // 装甲・疲労免疫・範囲免疫は「相手の効果」を防ぐものなので、自分側のスピリットには適用しない
            if (isResisted(state, pid, s, attemptOf(ctx, "exhaust", "area"))) continue
            if (exhaustSpirit(state, pid, s, exhaustCauseOf(ctx, "area"))) exhausted++
        }
    }
    log(
        state,
        `${sourceName}：色「${COLOR_LABELS[chosen]}」を選び、${exhausted}体を疲労させた。`,
    )
}

// refresh の「own側・filter一致」の候補集め（all/eventTargetOnly/anySideは含まない、
// pay の then で使う既定経路のみ）。回復状態も選べる（確定規則298行目。「疲労状態の〜」は
// filter.rested が絞る）。pay の checker（pay.ts）とこのハンドラで共有する
export function refreshOneOwnCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    filter: import("../../type").ResolvedTargetFilter,
): CardInstance[] {
    return targetableSpirits(
        state,
        owner,
        (s) => matchesTarget(state, owner, s, filter, self?.instanceId),
        filter,
    )
}

// standard 版（26系）の語彙（types/standardAction.ts）
const refreshOwnNexusHandler: ActionHandler<"refreshOwnNexus"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcType, targetInstanceId } = ctx
    const candidates = targetableNexuses(state, owner, (n) => action.colors === undefined || action.colors.some((c) => instHasColor(n, c))) // 回復状態のネクサスも選べる
    if (candidates.length === 0) {
        log(state, `${sourceName}の回復：回復できる自分のネクサスがなかった。`)
        return
    }
    let nexus: CardInstance | undefined
    if (action.chosenByPlayer && targetInstanceId !== undefined) nexus = candidates.find((n) => n.instanceId === targetInstanceId)
    else if (state.interactiveTargets) {
        const prompt = `${sourceName}：回復させる自分のネクサスを選んでください`
        const ids = candidates.map((n) => n.instanceId)
        if (action.upTo) requestUpToChoice(state, owner, prompt, ids, { ...action, chosenByPlayer: true }, self)
        else requestChoice(state, owner, prompt, ids, false, { ...action, chosenByPlayer: true }, self)
        return
    } else nexus = [...candidates].sort((a, b) => Number(b.isRested) - Number(a.isRested) || b.cores - a.cores)[0]
    if (!nexus) return
    const wasRested = nexus.isRested
    nexus.isRested = false
    log(state, wasRested ? `${getCard(nexus.cardId).name}は回復した。` : `${getCard(nexus.cardId).name}はすでに回復している。`)
    recordTargets(state, [nexus.instanceId])
}

// standard 版（26系）の語彙（types/standardAction.ts）
const heavyExhaustHandler: ActionHandler<"heavyExhaust"> = (ctx, action) => {
    const effPierce = effectivePierceFor(ctx, "heavyExhaust", action.pierce)
    if (effPierce !== undefined) action = { ...action, pierce: effPierce }
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    if (!action.choosing && !action.picked && !action.started) recordTargets(state, [])
    if (action.countCounter !== undefined) {
        const { countCounter, ...rest } = action
        const n = countEffectCounter(state, owner, opp, self, countCounter, srcType)
        if (n <= 0) {
            log(state, `${sourceName}の重疲労：指定できる数が0だった。`)
            return
        }
        heavyExhaustHandler(ctx, { ...rest, count: n, started: true })
        return
    }
    // 【強化】（緑）：重疲労も疲労効果の体数に含める（Q770）。「すべて」は対象を選ばないので加算しない
    if (!action.all && action.kyokaSettled !== true) {
        const n = kyokaBonus(state, owner, "exhaust", srcType)
        if (n > 0) action = { ...action, count: (action.count ?? 1) + n, kyokaSettled: true }
    }
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    if (action.all) {
        const list: { pid: PlayerId; inst: CardInstance; instanceId: string }[] = []
        const extraAttempt = action.pierce !== null ? { pierce: action.pierce } : undefined
        const pids: PlayerId[] = action.anySide ? [owner, opp] : [opp]
        for (const pid of pids) {
            for (const s of fieldCandidates(state.players[pid], filter)) {
                if (s.heavyRested) continue
                if (!matchesTarget(state, pid, s, filter, self?.instanceId)) continue
                if (pid === opp && boardResistanceAgainst(state, opp, s, attemptOf(ctx, "exhaust", "area", extraAttempt)) !== null) continue
                list.push({ pid, inst: s, instanceId: s.instanceId })
            }
        }
        const settled = settleList(ctx, action, list, attemptOf(ctx, "exhaust", "area", extraAttempt))
        if (settled === null) return
        const hitIds: string[] = []
        const hitOppIds: string[] = []
        for (const t of settled) {
            if (action.escalate && !t.inst.isRested) {
                if (exhaustSpirit(state, t.pid, t.inst, exhaustCauseOf(ctx, "area", { pierce: action.pierce }))) {
                    hitIds.push(t.inst.instanceId)
                    if (t.pid === opp) hitOppIds.push(t.inst.instanceId)
                }
            } else {
                heavyExhaustSpirit(state, t.pid, t.inst, exhaustCauseOf(ctx, "area", { pierce: action.pierce }))
                if (t.inst.heavyRested) {
                    hitIds.push(t.inst.instanceId)
                    if (t.pid === opp) hitOppIds.push(t.inst.instanceId)
                }
            }
        }
        recordTargets(state, action.anySide ? hitOppIds : hitIds)
        log(state, `${sourceName}：条件を満たす${hitIds.length}体を重疲労させた。`)
        return
    }
    const count = action.count ?? 1
    const extraAttempt = action.pierce !== null ? { pierce: action.pierce } : undefined
    const isGrandwalker = (s: CardInstance): boolean => state.players[opp].field.grandwalkers.includes(s)
    const isNormalNexus = (s: CardInstance): boolean => state.players[opp].field.nexuses.includes(s)
    const allowAlreadyHeavy = action.lockUntil !== undefined && action.allowAlreadyHeavyExhausted
    const includeNexuses = action.lockUntil !== undefined && action.alsoNexuses
    const list: CardInstance[] = [
        ...pickEnemyCandidates(state, opp, owner, Infinity, (s) => (allowAlreadyHeavy || !s.heavyRested) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "exhaust", filter, action.pierce ?? undefined),
        ...(includeNexuses
            ? targetableNexuses(state, opp).filter(
                  (n) =>
                      (allowAlreadyHeavy || !n.heavyRested) &&
                      !isResisted(state, opp, n, { ...attemptOf(ctx, "exhaust", "targeted", extraAttempt), probing: true }),
              )
            : []),
        ...(action.alsoGrandwalkers
            ? heavyExhaustableGrandwalkers(state, opp, (g) => isResisted(state, opp, g, { ...attemptOf(ctx, "exhaust", "targeted", extraAttempt), probing: true }))
            : []),
    ]
    if (list.length === 0 && !action.picked) {
        log(state, `${sourceName}の重疲労：対象がいなかった。`)
        return
    }
    // 複数の対象は全部選んでから同時に適用する（CONFIRMED_RULES §2・pickTargets.ts）
    let ids: string[] | null
    if (state.interactiveTargets) {
        ids = pickTargets(ctx, action, {
            candidates: list.map((s) => s.instanceId),
            count,
            upTo: action.upTo === true,
            prompt: `${sourceName}：重疲労させる${action.chooserIsTarget ? "自分" : "相手"}の${includeNexuses ? "スピリット/アルティメット/ネクサス" : action.alsoGrandwalkers ? "スピリット/アルティメット/創界神ネクサス" : "スピリット"}を選んでください`,
            verb: "重疲労させる",
            ...(action.chooserIsTarget ? { chooserPid: opp } : {}),
        })
        if (ids === null) return
    } else {
        // 非対話：実効BP最大から count 体（相手が選ぶときは最小から）
        const sign = action.chooserIsTarget ? -1 : 1
        const ordered = [...list].sort((a, b) => sign * (effectiveBp(state, opp, b) - effectiveBp(state, opp, a)))
        ids = ordered.slice(0, count).map((s) => s.instanceId)
    }
    const findTarget = (id: string): { pid: PlayerId; inst: CardInstance } | undefined => {
        const sp = findSpiritAny(state, id)
        if (sp) return sp
        if (includeNexuses) {
            const nexus = state.players[opp].field.nexuses.find((n) => n.instanceId === id)
            if (nexus) return { pid: opp, inst: nexus }
        }
        if (action.alsoGrandwalkers) {
            const gw = state.players[opp].field.grandwalkers.find((g) => g.instanceId === id)
            if (gw) return { pid: opp, inst: gw }
        }
        return undefined
    }
    const passed = gatePickedTargets(
        ctx,
        action,
        ids,
        list.map((s) => s.instanceId),
        findTarget,
        attemptOf(ctx, "exhaust", "targeted", extraAttempt),
        (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
    )
    if (passed === null) return
    const hitIds: string[] = []
    for (const id of passed) {
        const found = findTarget(id)
        if (!found) continue
        const target = found.inst
        // 付け替え先が絞り込みの外なら重疲労しない（LM18-G07・Q26776。destroy と同じ再判定）
        if ((!allowAlreadyHeavy && target.heavyRested) || (!isGrandwalker(target) && !isNormalNexus(target) && !matchesTarget(state, opp, target, filter, self?.instanceId))) {
            log(state, `${getCard(target.cardId).name}は${sourceName}の重疲労の条件に合わなかった。`)
            continue
        }
        if (action.escalate && !target.isRested) {
            exhaustSpirit(state, opp, target, exhaustCauseOf(ctx, "targeted", { pierce: action.pierce }))
            log(state, exhaustLog(sourceName, getCard(target.cardId).name, false))
            continue
        }
        const wasHeavy = target.heavyRested === true
        if (!wasHeavy) {
            heavyExhaustSpirit(state, opp, target, exhaustCauseOf(ctx, "targeted", { pierce: action.pierce }))
        }
        if (target.heavyRested && !wasHeavy) {
            log(state, `${sourceName}の効果で、${getCard(target.cardId).name}は重疲労した。`)
        }
        // F53B-7（BS53-X03・Q8426・Q8427）：すでに重疲労の個体にも回復不可・効果すべて発揮不可を一体で付与する
        if (action.lockUntil !== undefined) {
            const lockContent: TimedContent[] = []
            for (const eff of action.lockEffects) {
                if (eff === "cantRefresh") {
                    lockContent.push({ type: "cantRefresh", cardType: isNormalNexus(target) ? "nexus" : "spirit" })
                } else if (eff === "effectsDisabled") {
                    lockContent.push({ type: "effectsDisabled" })
                }
            }
            if (lockContent.length > 0) {
                recordTimed(state, {
                    content: lockContent,
                    target: { kind: "instance", instanceId: target.instanceId },
                    until: action.lockUntil,
                    ownerPid: owner,
                    ...(self ? { sourceInstanceId: self.instanceId, sourceCardId: self.cardId } : ctx.sourceCardId ? { sourceCardId: ctx.sourceCardId } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                })
                refreshLevelAsOverrides(state)
                log(state, `${sourceName}の効果で、${getCard(target.cardId).name}は次の相手のエンドステップまで回復できず、効果すべては発揮されない。`)
            }
        }
        if (target.heavyRested || action.lockUntil !== undefined) {
            hitIds.push(target.instanceId)
        }
    }
    recordTargets(state, hitIds)
}

const refreshOneHandler = (ctx: ActionCtx, action: Extract<EffectAction, { type: "refresh" }>): void => {
    const { state, owner, self, sourceName , srcType, targetInstanceId } = ctx
        // countCounter：解決時点の数で count を決める（0体なら何もしない）
        if (action.countCounter !== undefined) {
            const { countCounter, ...rest } = action
            const n = countEffectCounter(state, owner, ctx.opp, self, countCounter, srcType)
            if (n <= 0) {
                log(state, `${sourceName}の回復：回復できる数が0だった。`)
                return
            }
            refreshOneHandler(ctx, { ...rest, count: n })
            return
        }
        // 【強化】（白）：自身以外への回復効果の体数+n体。「このスピリットを回復」（target:"self"）は別経路で増えない（Q762）
        if (action.kyokaSettled !== true && action.target !== "self" && !action.eventTargetOnly && !action.all) {
            const n = kyokaBonus(state, owner, "refresh", srcType)
            if (n > 0) action = { ...action, count: (action.count ?? 1) + n, kyokaSettled: true }
        }
        // eventTargetOnly（BS15-067雪の結晶樹Lv2）：誘発が渡すtargetInstanceIdだけを対象にする
        // （selfMode:"source"＋attackerAsTarget等でtargetを固定するfieldEvent用。選択の余地なし）
        if (action.eventTargetOnly) {
            const chosen = targetInstanceId !== undefined
                ? state.players[owner].field.spirits.find((s) => s.instanceId === targetInstanceId)
                : undefined
            if (!chosen || !chosen.isRested) {
                log(state, `${sourceName}の回復：対象がいなかった。`)
                return
            }
            refreshSpirit(state, owner, chosen, srcType)
            log(state, `${getCard(chosen.cardId).name}は回復した。`)
            return
        }
        // 絞り込みは共通の TargetFilter に一本化（keyword/color/vanilla/family/excludeSelf の5軸。
        // 旧フィールドは normalizeFilter が畳み込むためデータは無変更）
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}の回復：BP参照元がいなかった。`)
            return
        }
        // all 指定時は候補すべてを回復する（cantAttackThisTurnは付与しない。決闘台地Lv2）。
        // anySide は両陣営。封印された魔導書の片側への変更に従い、回復は得な効果として扱う（2026-09-24 ユーザー確認）
        if (action.all) {
            let refreshed = 0
            const ids: string[] = []
            for (const pid of action.anySide ? bothSidesPids(state, srcType, true) : [owner]) {
                for (const s of [...fieldCandidates(state.players[pid], filter)]) {
                    if (!s.isRested || !matchesTarget(state, pid, s, filter, self?.instanceId)) continue
                    // 回復は相手側には耐性を見ない（得な効果）。自分側だけ「自分の効果も受けない」を見る
                    if (pid === owner && isResisted(state, pid, s, attemptOf(ctx, "other", "area"))) continue
                    if (refreshSpirit(state, pid, s, srcType)) ids.push(s.instanceId)
                    refreshed++
                }
            }
            // 「この効果で回復したスピリットは〜」が target:"lastTargets" で引く
            recordTargets(state, ids)
            log(state, refreshed === 0 ? `${sourceName}の回復：対象がいなかった。` : `${sourceName}：条件を満たすスピリット${refreshed}体を回復させた。`)
            return
        }
        const refreshOnceKey = action.oncePerTargetPerTurn === true ? `refreshOnce:${self?.instanceId ?? ctx.sourceCardId ?? "effect"}` : undefined
        const candidates = refreshOneOwnCandidates(state, owner, self, filter).filter(
            (c) =>
                !action.excludeIds?.includes(c.instanceId) &&
                (refreshOnceKey === undefined || !isOnceUsed(state, owner, c, { id: refreshOnceKey }, "triggeredUsedTurn")),
        )
        if (candidates.length === 0) {
            // recordOnlyRefreshed のときは空を記録し、前の記録を「この効果で回復した」と誤読させない
            if (action.recordOnlyRefreshed) recordTargets(state, [])
            log(state, `${sourceName}の回復：対象がいなかった。`)
            return
        }
        // 戻り値は実際に状態が変わったか（疲労→回復・重疲労→疲労。recordOnlyRefreshed の記録判定）
        const applyOne = (chosen: CardInstance): boolean => {
            const wasRested = chosen.isRested
            const wasHeavy = chosen.heavyRested === true
            if (refreshOnceKey !== undefined) markOnceUsed(state, owner, chosen, { id: refreshOnceKey }, "triggeredUsedTurn")
            refreshSpirit(state, owner, chosen, srcType)
            if (action.thenLevelUpThisTurn) applyLevelUpThisTurn(state, chosen)
            applyBpIfCombined(state, owner, chosen, action.thenBpIfCombined)
            if (action.thenCantAttackThisTurn) {
                recordTimed(state, { content: [{ type: "cantAttack" }], target: { kind: "instance", instanceId: chosen.instanceId }, until: "turn", ownerPid: owner })
            }
            log(state, wasRested ? `${getCard(chosen.cardId).name}は回復した。` : `${getCard(chosen.cardId).name}はすでに回復している。`)
            return wasRested !== chosen.isRested || wasHeavy !== (chosen.heavyRested === true)
        }
        const recordPicked = (picked: { inst: CardInstance; changed: boolean }[]): void => {
            recordTargets(state, picked.filter((p) => !action.recordOnlyRefreshed || p.changed).map((p) => p.inst.instanceId))
        }
        // 選択の解決：選ばれた1体を回復し、残りは excludeIds で選んだ分を除いて聞き直す
        // （回復状態も候補なので、回復した個体が再び候補に入らないようにする）。
        // **chosenByPlayer が付いているときだけ** targetInstanceId を回復対象として読む
        // （素の targetInstanceId は誘発が渡すイベント対象）
        if (action.chosenByPlayer && targetInstanceId !== undefined) {
            const chosen = candidates.find((c) => c.instanceId === targetInstanceId)
            if (!chosen) {
                log(state, `${sourceName}の回復：対象がいなかった。`)
                return
            }
            recordPicked([{ inst: chosen, changed: applyOne(chosen) }])
            const remaining = (action.count ?? 1) - 1
            if (remaining > 0) {
                const nextAction = { ...action, count: remaining, excludeIds: [...(action.excludeIds ?? []), chosen.instanceId] }
                const nextCandidates = refreshOneOwnCandidates(state, owner, self, filter).filter((c) => !nextAction.excludeIds.includes(c.instanceId))
                if (nextCandidates.length > 0 && state.interactiveTargets) {
                    if (action.upTo) {
                        requestUpToChoice(state, owner, `${sourceName}：回復させるスピリットを選んでください（あと${remaining}体まで）`, nextCandidates.map((c) => c.instanceId), nextAction, self)
                    } else if (nextCandidates.length === 1) {
                        recordPicked([{ inst: nextCandidates[0]!, changed: applyOne(nextCandidates[0]!) }])
                    } else {
                        requestChoice(state, owner, `${sourceName}：回復させるスピリットを選んでください`, nextCandidates.map((c) => c.instanceId), false, nextAction, self)
                    }
                }
            }
            return
        }
        // 実対戦ではどれを回復させるかはプレイヤーが選ぶ（回復状態も候補。確定規則298行目）
        if (state.interactiveTargets && (candidates.length >= 2 || action.upTo)) {
            if (action.upTo) {
                requestUpToChoice(state, owner, `${sourceName}：回復させるスピリットを選んでください（あと${action.count ?? 1}体まで）`, candidates.map((c) => c.instanceId), { ...action, chosenByPlayer: true }, self)
            } else {
                requestChoice(state, owner, `${sourceName}：回復させるスピリットを選んでください`, candidates.map((c) => c.instanceId), false, { ...action, chosenByPlayer: true }, self)
            }
            return
        }
        // 非対話の自動選択は疲労状態を先に（回復状態は体数が余ったときだけ充てる）
        const ordered = [...candidates].sort((a, b) => Number(b.isRested) - Number(a.isRested) || effectiveBp(state, owner, b) - effectiveBp(state, owner, a))
        const picked = ordered.slice(0, action.count ?? 1)
        recordPicked(picked.map((c) => ({ inst: c, changed: applyOne(c) })))
        return
}

// refresh.thenBpIfCombined：回復した個体が合体スピリット（ブレイヴを持つ）のときだけ、このターンの間BPを足す
function applyBpIfCombined(state: GameState, owner: PlayerId, target: CardInstance, amount: number | undefined): void {
    if (amount === undefined || !instIsCombined(target)) return
    recordBp(state, owner, target, amount, "turn")
    log(state, `${getCard(target.cardId).name}をこのターンの間BP+${String(amount)}する。`)
}

// BS15共通器：refresh.thenLevelUpThisTurn用（BS15-084爆砕轟神掌）。levelUpThisTurnと同じ計算
function applyLevelUpThisTurn(state: GameState, target: CardInstance): void {
    const maxLevel = getCard(target.cardId).levels.reduce((max, lv) => Math.max(max, lv.level), 0)
    const nextLevel = Math.min(currentLevel(target).level + 1, maxLevel)
    recordTimed(state, { content: [{ type: "level", set: nextLevel }], target: { kind: "instance", instanceId: target.instanceId }, until: "turn", ownerPid: battlerOwnerOf(state, target) })
    log(state, `${getCard(target.cardId).name}のLvを、このターンの間${nextLevel}として扱う。`)
}

// 付け替えの答えを運ぶ picked を、次の選択へ持ち越さない
// 判別の枝（heavyExhaust の alsoGrandwalkers など）を保つため、union は枝ごとに Omit する
function withoutPicked<A extends { picked?: unknown }>(action: A): A extends unknown ? Omit<A, "picked"> : never {
    const { picked: _p, ...rest } = action
    return rest as A extends unknown ? Omit<A, "picked"> : never
}

const markNoRefreshTargetHandler: ActionHandler<"markNoRefreshTarget"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName , srcType } = ctx
        // スクルディア：このスピリットが疲労したとき、相手の疲労状態のスピリット1体を指定する。
        // 指定は発生源（self）に記録し、self が疲労状態で持ち主のフィールドにいる間だけ効く
        // （判定は EffectModules.isRefreshBlockedByMark。リフレッシュステップのみが見る）。
        // どれを指定するかは発生源の持ち主が選ぶ（2026-09-02。PROCEDURES_AUDIT §5 の一般則）。
        // 非対話（テスト・AI）と候補1体のときは実効BP最大を自動選択する
        if (!self) return
        const candidates = targetableSpirits(
            state,
            opp,
            (s) => s.isRested && !isResisted(state, opp, s, { ...attemptOf(ctx, "other", "targeted"), probing: true }),
        )
        if (candidates.length === 0) {
            log(state, `${sourceName}：相手に疲労状態のスピリットがいなかった。`)
            return
        }
        if (
            ctx.targetInstanceId === undefined &&
            redirectReentryId(action) === undefined &&
            tryInteractiveTargetChoice(
                state,
                owner,
                self,
                `${sourceName}：回復できなくするスピリットを選んでください`,
                candidates,
                action,
                null,
            )
        ) {
            return
        }
        // 付け替えの答えで再入したら、選ばれていた元の1体（ctx.targetInstanceId は付け替え先の答え）
        const reentry = redirectReentryId(action)
        const chosenId = reentry ?? ctx.targetInstanceId
        const from =
            (chosenId !== undefined
                ? candidates.find((s) => s.instanceId === chosenId)
                : undefined) ??
            candidates.reduce((best, s) => (effectiveBp(state, opp, s) > effectiveBp(state, opp, best) ? s : best))
        const target = settleOne(ctx, action, from, candidates.map((s) => s.instanceId), attemptOf(ctx, "other", "targeted"))
        if (target === null) return
        const gate = gateTargetedApply(state, opp, target, attemptOf(ctx, "other", "targeted"), action, self, sourceName)
        if (gate === "asked") return
        if (gate) {
            log(state, `${getCard(target.cardId).name}は${sourceName}の効果を受けなかった（${gate.label}）。`)
            return
        }
        self.noRefreshTargetInstanceId = target.instanceId
        log(
            state,
            `${sourceName}は${getCard(target.cardId).name}を指定した。（${sourceName}が疲労状態でフィールドにいる間、回復できない）`,
        )
        return
}

const refreshSelfHandler = (ctx: ActionCtx, action: Extract<EffectAction, { type: "refresh" }>): void => {
    const { state, owner, self, sourceName, srcType } = ctx
    // 「相手だけ破壊したとき、このスピリットは回復する」等のバトル勝利時効果
    // 自身を手札に戻すことで発動したときは、戻るのを待っている間に解決するので空振りする（BS32-X04 Q5473）
    if (!self || isReturnWaiting(self)) {
        if (action.recordOnlyRefreshed) recordTargets(state, [])
        log(state, `${sourceName}：回復対象がいなかった。`)
        return
    }
    if (!self.isRested) {
        if (action.recordOnlyRefreshed) recordTargets(state, [])
        log(state, `${getCard(self.cardId).name}はすでに回復状態のため何もしなかった。`)
        return
    }
    const wasRested = self.isRested
    const wasHeavy = self.heavyRested === true
    refreshSpirit(state, owner, self, srcType, action.pierce !== undefined ? { pierce: action.pierce } : {})
    const changed = wasRested !== self.isRested || wasHeavy !== (self.heavyRested === true)
    if (action.recordOnlyRefreshed) recordTargets(state, changed ? [self.instanceId] : [])
    log(state, `${getCard(self.cardId).name}は回復した。`)
    return
}

// 指定系統の疲労スピリットを最大count体回復させる（refreshByFamilyAuto の共通部分）。
// 回復させる個体の選択は実効BP降順の簡略化のまま（「3体」の内訳までは選ばせない）
function refreshSpiritsOfFamily(ctx: ActionCtx, count: number, family: string): void {
    const { state, owner, sourceName , srcType } = ctx
    const candidates = state.players[owner].field.spirits
        .filter((s) => s.isRested && spiritHasFamily(state, owner, s, family))
        .sort((a, b) => effectiveBp(state, owner, b) - effectiveBp(state, owner, a))
        .slice(0, count)
    for (const s of candidates) refreshSpirit(state, owner, s, srcType)
    log(
        state,
        `${sourceName}：系統「${family}」を選び、${candidates.length}体を回復させた。`,
    )
}

// 相手のスピリット1体を指定し、次の相手のリフレッシュステップで回復できなくする（BS11-055 ジャノメ・シールダー）。
// 「自分のネクサスを好きなだけ指定する。それらを疲労させる」。対話時は1つずつ選び直し（選ばずに終えられる）、非対話は回復状態のすべて
// standard 版（26系）の語彙（types/standardAction.ts）
const exhaustOwnNexusesHandler: ActionHandler<"exhaustOwnNexuses"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcType, targetInstanceId } = ctx
    if (!action.started) recordTargets(state, [])
    if (targetInstanceId !== undefined) {
        const picked = state.players[owner].field.nexuses.find((n) => n.instanceId === targetInstanceId && !n.isRested)
        if (picked) {
            exhaustNexus(state, owner, picked, exhaustCauseOf(ctx, "targeted"))
            log(state, exhaustLog(sourceName, getCard(picked.cardId).name, false))
            recordTargets(state, [...lastTargetsOf(state), picked.instanceId])
        }
    }
    if (!canExhaustNexus(state, owner)) return
    const open = targetableNexuses(state, owner, (n) => !n.isRested)
    if (state.interactiveTargets) {
        if (open.length > 0) requestUpToChoice(state, owner, `${sourceName}：疲労させる自分のネクサスを選んでください`, open.map((n) => n.instanceId), { ...action, started: true }, self)
        return
    }
    for (const n of open) {
        exhaustNexus(state, owner, n, exhaustCauseOf(ctx, "area"))
        log(state, exhaustLog(sourceName, getCard(n.cardId).name, false))
    }
    recordTargets(state, [...lastTargetsOf(state), ...open.map((n) => n.instanceId)])
}

const handlers = {
    exhaustOwnNexuses: exhaustOwnNexusesHandler,
    exhaust: exhaustHandler,
    refresh: (ctx, action) => (action.target === "self" ? refreshSelfHandler(ctx, action) : refreshOneHandler(ctx, action)),
    refreshOwnNexus: refreshOwnNexusHandler,
    refreshGrandwalkers: refreshGrandwalkersHandler,
    heavyExhaust: heavyExhaustHandler,
    markNoRefreshTarget: markNoRefreshTargetHandler,
} satisfies Partial<ActionRegistry>

export default handlers
