// AI が「今この瞬間に打てる手」を列挙する。
//
// 可否の判定はすべて RuleValidator の validateXxx を通す。あれらは副作用のない検証関数なので、
// 候補を作っては捨てる用途にそのまま使える。**AI 専用の可否判定を書き起こさない**のが要点で、
// 「AIが打てるつもりの手をサーバーが弾く」種類のズレを構造的に防ぐ
// （クライアントUIが共有層の activatableAbility を通してボタンを出すのと同じ考え方）。
//
// ここは「合法かどうか」だけを見る。どれを選ぶかは evaluate.ts が決める。
import { allBraveHosts } from "../../../shared/rules/sagaBrave"
import { attackingIds, battleSides } from "../../../shared/rules/battleSides"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { combatants, findCombatant } from "../../../shared/rules/tenshin"
import { isImajinBrave } from "../../../shared/rules/imajin"
import { nextStep } from "../../../shared/rules/stepOrder"
import { validateAwaken } from "../logic/keywords/awaken"
import { flashRebirthCandidates } from "../logic/rebirth"
import { changeFreeCandidates } from "../logic/keywords/change"
import { ifCondMet } from "../logic/ifCond"
import { summonModesFor } from "../../../shared/rules/summonModes"
import { flashSummonTrashExcludeCandidates, flashSummonTrashExcludeCostMod } from "../../../shared/rules/flashSummon"
import { hasOwnAllNormalCorePay, kourinCheck, kourinWouldDeplete } from "../../../shared/rules/kourin"
import { defaultGrandwalkerCoreAllocations, summonPreludeExhaustEffective, summonPreludeSpecs, type SummonOrigin, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { instBaseCost } from "../../../shared/rules/level"
import type { ActionCtx } from "../logic/actions/types"
import type { CardData, EffectAction, GameAction, GameState, PaySource, PlayerId } from "../type"
import { autoPayPlan } from "../logic/EffectModules"
import { BRAVE_TO_TEGAMOTO } from "../logic/brave"
import { sourceKeepOf } from "../logic/summonCores"
import { normalReserveOf, soulCoreInReserve } from "../logic/soulCore"
import { summonConditionIgnoreNeedsSoulCore } from "../logic/summonGate"
import { committedSummonReserve, getCard } from "../logic/GameState"
import { trashSummonableIndices, trashSummonPayment } from "../logic/trashSummon"
import { trashDeployableIndices } from "../logic/setNexus"
import { trashMagicOptions } from "../../../shared/rules/handUsage"
import { counterCandidates, counterCardOf, counterEntryOf, magicCounterCost } from "../logic/uTriggerCounter"
import { cantSummonByCostDenial, currentSummonCost, effectiveCost, selfMillDeckSpec, summonSurcharge } from "../../../shared/cost"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { summonCostAllOptions } from "../../../shared/rules/summonCostAll"
import { magicTimingChoosable } from "../../../shared/magicTiming"
import { isMagicCard, minLevelCores, normalWithSoulCoreEffect } from "../../../shared/rules"
import { isEffectPayPaid, isValidEffectPay, resolveEffectPay } from "../../../shared/rules/effectPay"
import { validateActivateAbility, validateAttack, validateBlock, validateCastMagic, validateEndTurn, validatePass, validateSetBurst, validateSetNexus, validateSummon, validateTakeLife } from "../logic/RuleValidator"
import { validateMoveCore } from "../logic/manualCoreMove"
import { validateActivateSetBurst } from "../logic/flashBurstAction"
import { validateCombineBrave, validateExchangeBrave, validateSwapImajinSlot, validateDetachBrave } from "../logic/validateBrave"
import {
    activatableAbilities,
    attackStepUnavailable,
    
    activatedActionResolvable,
    battlers,
    bravesOf,
    canAwaken,
    currentLevel,
    instLevels,
    instMinLevelCores,
    mustBeAttackTargetIds,
} from "../../../shared/rules"
import { blockFieldCoreTollCount, blockPayCost, mandatoryDirectAttackTargetIds } from "../../../shared/block"
import { hasSummonSoulCoreAsTwo } from "../../../shared/cost"
import { braveCombineCandidates, braveExchangeMode, braveExchangeTargets } from "../../../shared/summon"
import { anyNode, burstRank, magicTags, tagsOfAction, type MoveTags } from "./moveTags"

// 1手の候補。reason は対戦ログとテストのために持つ（AIがなぜその手を選んだかを後から追えるように）
export interface AiMove {
    action: GameAction
    reason: string
    // マジック・起動能力だけが持つ。足切りと点数付けに使う（moveTags.ts）
    tags?: MoveTags | undefined
    // setBurst だけが持つ。burstRank の値
    burstRank?: number
    // バーストの発動確認で「発動」を選ぶ手のうち、効果が何もできないもの。新しい方針だけが避ける（policy.ts）
    futile?: true
    // 場のコアを払う手と、最低レベルの追加候補。旧の方針は使わない（policy.ts の OLD_POLICY）
    added?: true
}

function opponentOf(pid: PlayerId): PlayerId {
    return pid === "p1" ? "p2" : "p1"
}

// 条件判定だけに使う ActionCtx（resolve は呼ばれない）
function stubCtx(state: GameState, pid: PlayerId): ActionCtx {
    return { state, owner: pid, opp: pid === "p1" ? "p2" : "p1", self: null, sourceName: "", srcColors: undefined, srcType: "magic", srcExtraTypes: undefined, sourceCardId: undefined, srcInstanceId: undefined,
        destroyContext: {}, targetInstanceId: undefined, chosenOption: undefined, chosenCardIndex: undefined, paySources: undefined, usedVia: undefined, paidWithSoulCore: undefined, soulCoreAtLeave: undefined, resolve: () => {} }
}

// 発動確認を出しているバーストが、いま発動しても何も起きないか。
// 効果の頭が if で条件が成り立たない／相手の場に除去の的がいない。召喚するバーストなどはタグが unknown なので「意味あり」に倒す
function burstFutile(state: GameState, pid: PlayerId, cardId: string, event: unknown): boolean {
    const effect = getCard(cardId).effects.find((e) => e.kind === "burst" && e.event === event)
    if (effect?.kind !== "burst") return false
    const action = effect.action
    const head = action.type === "sequence" ? action.actions[0] : action
    if (head?.type === "if" && !ifCondMet(stubCtx(state, pid), head.cond)) return true
    const oppPlayer = state.players[opponentOf(pid)]
    const opp = oppPlayer.field
    return tagsOfAction([action]).tags.every((t) => t === "removal") && battlers(oppPlayer).length + opp.nexuses.length === 0
}

// トリガーカウンターの窓で、AI が支払いまで進める候補のラベルだけを残す。
// 窓の候補判定は「消滅させてでも払えるか」までしか見ないが、AI は支払い待ちで
// 場のスピリットを消滅させる払い方・リザーブのソウルコアを使う払い方を断る。
// 断るとカードは手札に戻って窓が再び開くため、そのまま選ぶと「発動する→断る」を
// 繰り返して進行不能になる（#1258）。払うつもりのある候補だけを手に出す。
// 窓でない選択・ヒットした札の選択（counterCardId あり）では何も絞らない
function counterWindowPayableOptions(state: GameState, pid: PlayerId, choice: NonNullable<GameState["pendingChoice"]>): Set<string> | null {
    const action = choice.action
    if (action?.type !== "uTrigger" || action.progress?.stage !== "window" || action.progress.counterCardId !== undefined) return null
    const hits = action.progress.placed.filter((p) => p.verdict === "hit").map((p) => p.cardId)
    const candidates = counterCandidates(state, pid, hits)
    const payable = new Set<string>(["使わない"])
    const seen = new Set<string>()
    for (const cardId of candidates) {
        // ラベルは候補が1枚なら「発動する」、複数ならカード名（uTrigger.ts の counterLabel）。
        // 同名が複数あるときエンジンは先頭の候補を選ぶので、ラベルごとに先頭だけを見る
        const label = candidates.length === 1 ? "発動する" : getCard(cardId).name
        if (seen.has(label)) continue
        seen.add(label)
        const card = counterCardOf(state, pid, cardId)
        if (counterEntryOf(card) === undefined) {
            // ブレイヴは候補判定でリザーブから召喚＋維持コアを払えることを見ている
            payable.add(label)
            continue
        }
        const plan = autoPayPlan(state, pid, magicCounterCost(state, pid, card), false, "lv1", undefined, false)
        if (plan && !plan.soulFromReserve) payable.add(label)
    }
    return payable
}

// 任意の効果召喚・配置で、場のスピリットを消滅させずに維持コア（とコスト・余分）を
// 賄えるカードだけを候補に残す。賄えないカードを選ぶと、コア配置の待ちで AI が
// 「召喚しない」を選び（vanishOnly）、同じカードが再び候補に出て選び直す無限ループになる
// （#1744 トゥルース・エデン）。判定はコア配置の待ちで kept を作る条件（autoPayPlan の
// Lv1 維持・リザーブのソウルコア不使用）と揃える
function summonCardPayableWithoutVanish(state: GameState, pid: PlayerId, choice: NonNullable<GameState["pendingChoice"]>, cardIndex: number): boolean {
    const act = choice.action as Record<string, unknown> | undefined
    if (!act) return true
    // 候補選択自体は必須でも、コア配置の待ちを「召喚しない」で断れる形
    // （declinable / upTo / cancelable / 支払い付き moveCards）では同じ回り方が起きる。
    // 断れない形（強制召喚）は消滅させてでも払うのが正しいので絞らない（#1949）
    const effectPay = isValidEffectPay(act.pay) ? act.pay : undefined
    const paymentDeclinable =
        act.declinable === true || act.upTo === true || act.cancelable === true || act.optional === true || act.ask === true || isEffectPayPaid(effectPay)
    if (!choice.optional && !paymentDeclinable) return true
    const isSummonPick =
        act.type === "summon" ||
        act.type === "deployNexus" ||
        (act.type === "moveCards" && (act.dest === "summon" || act.dest === "placeNexus" || act.dest === "summonOrPlace"))
    if (!isSummonPick) return true
    if (act.reserveOnly === true || act.payRequirement === "soulCore") return true
    const owner = choice.cardOwner ?? pid
    const zoneCards =
        choice.cardZone === "hand"
            ? state.players[owner].hand
            : choice.cardZone === "trash"
              ? state.players[owner].trashCards
              : choice.cardZone === "tegamoto"
                ? state.players[owner].tegamoto
                : choice.cardZone === "deck"
                  ? (choice.cardIds ?? [])
                  : (state.revealedCards?.cardIds ?? [])
    const cardId = choice.cardZone === "deck" ? zoneCards[(choice.cardIndices ?? []).indexOf(cardIndex)] : zoneCards[cardIndex]
    if (!cardId) return true
    const card = getCard(cardId)
    if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate" && card.type !== "nexus") return true
    const toll = summonVoidToll(state, card, pid, undefined)
    if (!voidTollPayable(state, pid, toll)) return false
    const self =
        choice.selfInstanceId === null
            ? null
            : ([...state.players.p1.field.spirits, ...state.players.p1.field.ultimates, ...nexusInstances(state.players.p1), ...state.players.p2.field.spirits, ...state.players.p2.field.ultimates, ...nexusInstances(state.players.p2)].find(
                  (inst) => inst.instanceId === choice.selfInstanceId,
              ) ?? null)
    const srcColors = choice.effectSource?.colors ?? (self ? getCard(self.cardId).colors : choice.sourceCardId ? getCard(choice.sourceCardId).colors : [])
    const paySpec = effectPay ?? (act.payCost === true ? "cost" : "free")
    const resolved = resolveEffectPay(state, pid, card, paySpec, { fromHand: choice.cardZone === "hand", effectSummon: true, effectSourceColors: srcColors, summonSuppression: undefined })
    const surcharge = resolved.paid || state.summonSurchargePaid === pid ? 0 : summonSurcharge(state, pid, card, true, srcColors, undefined)
    const need = summonMinCores(state, pid, card) + surcharge + toll + resolved.cost
    if (need <= 0) return true
    // 発生源の Lv を保つ召喚（sourceKeepLevel。BSC18-028）は、配置の待ちでも
    // sourceKeep 付きで kept を作る。ここでも同じ制限で数えないと、
    // 賄えるつもりで選んで待ちで断る形が残る（#1949）
    const sourceKeep = sourceKeepOf(self, typeof act.sourceKeepLevel === "number" ? act.sourceKeepLevel : undefined)
    const plan = autoPayPlan(state, pid, need, false, "lv1", sourceKeep, summonMinCores(state, pid, card) >= 1)
    return plan !== null && !plan.soulFromReserve
}

// 選択待ち（pendingChoice）への応答を列挙する。
// 候補は pendingChoice がすでに絞り込んで持っているので、ここでは形に変換するだけでよい
function choiceMoves(state: GameState, pid: PlayerId): AiMove[] {
    const choice = state.pendingChoice
    if (!choice || choice.pid !== pid) return []
    const moves: AiMove[] = []
    if (choice.orderPick) {
        // 順番選択は今の順のまま1回で答える（並べ替えの評価はしない）
        moves.push({ action: { type: "resolveChoice", order: [...choice.orderPick.keys] }, reason: "順番を選ぶ" })
    } else if (choice.kind === "target") {
        for (const instanceId of choice.candidates) {
            moves.push({ action: { type: "resolveChoice", instanceId }, reason: `選択：${instanceId}` })
        }
        if (choice.keepZonePick !== undefined) {
            for (const option of choice.options ?? []) {
                moves.push({ action: { type: "resolveChoice", option }, reason: `選択：${option}` })
            }
        }
    } else if (choice.kind === "option") {
        // confirm（「〜できる」の発動確認）でもラベルはそのまま送る。
        // 受け取り側が confirm を見てラベルを捨てるので、クライアントと同じ送り方でよい
        // バーストの「コストを払ってフラッシュ効果を発揮」：効果の頭が if で条件を満たさない（何も起きない）なら払わない（2026-11-20 ユーザー決定。対戦者には払う選択肢を出す）
        const head = choice.action?.type === "sequence" ? choice.action.actions[0] : choice.action
        const oppReady = battlers(state.players[opponentOf(pid)]).some((sp) => !sp.isRested)
        const wasteful =
            choice.burstThenPay !== undefined &&
            ((head?.type === "if" && !ifCondMet(stubCtx(state, pid), head.cond)) ||
                // 場のスピリットを消滅させないと払えないなら払わない（2026-11-22 ユーザー指示）
                autoPayPlan(state, pid, choice.burstThenPay.cost, false, "lv1", undefined, false) === null ||
                // アタックステップを終える効果は、相手にまだアタックできる回復状態のスピリットがいなければコアを温存する
                (!oppReady && anyNode(choice.action, (x) => x.type === "endAttackStepAfterBattle")))
        // コストの支払い待ちは、スピリットを Lv1 で残す払い方を付けて答え、そう払えない選択肢は出さない（2026-11-22 ユーザー指示：
        // 場のスピリットを消滅させて払わない）。何も残らないときは、断れるなら断り、断れなければサーバーのおまかせ（消滅させる払い方も含む）に任せる
        const pay = choice.effectCostPay
        const kept: AiMove[] = []
        if (pay && !pay.reserveOnly && !pay.requireSoulCore && !wasteful) {
            ;(choice.options ?? []).forEach((option, i) => {
                const plan = autoPayPlan(state, pid, pay.need + (pay.keepByOption?.[i] ?? pay.keep ?? 0) + (pay.tollKeep ?? 0), false, "lv1", pay.sourceKeep, (pay.keepByOption?.[i] ?? pay.keep ?? 0) >= 1)
                if (plan && !plan.soulFromReserve) kept.push({ action: { type: "resolveChoice", option, paySources: plan.paySources }, reason: `選択：${option}` })
            })
        }
        // ブレイヴを「残す」ために置くコアも同じ。煌臨したスピリットなど、場のスピリットの最後のコアを取って消滅させるくらいなら残さない（2027-01-02 ユーザー指示）
        const keepOption = choice.braveKeep === undefined ? undefined : choice.options?.find((option) => option !== BRAVE_TO_TEGAMOTO)
        const keepPlan = choice.braveKeep && autoPayPlan(state, pid, choice.braveKeep.need + committedSummonReserve(state, pid), false, "lv1", undefined, true)
        const keepVanishes = keepOption !== undefined && (!keepPlan || keepPlan.paySources.some((ps) => ps.includeSoulCore === true))
        moves.push(...kept)
        const vanishOnly = pay !== undefined && !pay.reserveOnly && !pay.requireSoulCore && kept.length === 0 && choice.optional === true
        // トリガーカウンターの窓では、支払いを断ることになる候補を選ばない（#1258。counterWindowPayableOptions）
        const counterPayable = counterWindowPayableOptions(state, pid, choice)
        const options = (choice.options ?? []).filter((option) => (counterPayable === null || counterPayable.has(option)) && !(keepVanishes && option === keepOption))
        for (const option of wasteful || kept.length > 0 || vanishOnly ? [] : options) {
            const ba = choice.burstActivate
            const futile = ba !== undefined && burstFutile(state, pid, ba.cardId, ba.event)
            const keepPay = option === keepOption && keepPlan && !keepPlan.soulFromReserve && keepPlan.paySources.length > 0 ? { paySources: keepPlan.paySources } : {}
            moves.push({ action: { type: "resolveChoice", option, ...keepPay }, reason: `選択：${option}`, ...(futile ? { futile: true as const } : {}) })
        }
    } else {
        // 選ばずに済ませられない選択では、払えないカードしか無くても候補を残す（全部外すと、サーバーが断る「スキップ」しか残らず対戦が固まる）
        const indices = choice.cardIndices ?? []
        const payable = indices.filter((i) => summonCardPayableWithoutVanish(state, pid, choice, i))
        for (const cardIndex of payable.length > 0 || choice.optional ? payable : indices) {
            moves.push({ action: { type: "resolveChoice", cardIndex }, reason: `カードを選択：${cardIndex}` })
        }
    }
    // スキップ可能なら「選ばない」も手のひとつ。
    // 候補が1つも無いときは optional でなくてもスキップを入れる（選べないまま止まらないための逃げ道）
    if (choice.optional || moves.length === 0) {
        moves.push({ action: { type: "resolveChoice" }, reason: "選択をスキップ" })
    }
    return moves
}


// 場のスピリット・ネクサスのコアも支払い元にして、check が通る最小の計画（リザーブ → いまのレベルを保つ余り → Lv1まで下げる、の順）。
// 場のコアは**そのスピリットが消滅しない限り使ってよい**（レベルが下がるのは構わない。2026-11-20 ユーザー指示）。
// 必要数は軽減・追加コストで変わるので、総数を1ずつ増やして最初に通るものを取る（通る最小の総数＝必要数ちょうど）
function fieldPaid(state: GameState, pid: PlayerId, check: (ps: PaySource[]) => string | null): PaySource[] | null {
    const reserve = normalReserveOf(state.players[pid])
    for (const keep of ["current", "lv1"] as const) {
        for (let n = reserve + 1; ; n++) {
            const plan = autoPayPlan(state, pid, n, false, keep, undefined, false)
            if (!plan || plan.soulFromReserve) break
            if (check(plan.paySources) === null) return plan.paySources
        }
    }
    return null
}

// 召喚・配置のレベルごとの候補。リザーブだけで払える最大レベル（従来の手）に加えて、
// 場のコアを使って届く最大レベルと、最低レベル（withLv1）を追加候補にする
function payLevels(
    state: GameState,
    pid: PlayerId,
    levelsDesc: number[],
    withLv1: boolean,
    check: (level: number, ps?: PaySource[]) => string | null,
): { level: number; paySources?: PaySource[]; added?: true }[] {
    const out: { level: number; paySources?: PaySource[]; added?: true }[] = []
    const reserveLv = levelsDesc.find((lv) => check(lv) === null)
    if (reserveLv !== undefined) out.push({ level: reserveLv })
    const lv1 = levelsDesc[levelsDesc.length - 1]!
    for (const lv of levelsDesc) {
        if (reserveLv !== undefined && lv <= reserveLv) break
        const ps = fieldPaid(state, pid, (p) => check(lv, p))
        if (ps) {
            out.push({ level: lv, paySources: ps, added: true })
            break
        }
    }
    if (withLv1 && !out.some((o) => o.level === lv1)) {
        if (check(lv1) === null) out.push({ level: lv1, added: true })
        else {
            const ps = fieldPaid(state, pid, (p) => check(lv1, p))
            if (ps) out.push({ level: lv1, paySources: ps, added: true })
        }
    }
    return out
}

// F12（BS33-019-1）：コストが最も下がる破棄枚数（同じ最小コストなら最小枚数）を返す
function bestMillDeckCount(state: GameState, pid: PlayerId, card: CardData, zone: "hand" | "tegamoto" = "hand"): number | undefined {
    const spec = selfMillDeckSpec(state, pid, card, false, zone)
    if (!spec) return undefined
    const costOrigin = zone === "tegamoto" ? "tegamoto" : undefined
    const maxMill = Math.min(spec.maxCount, state.players[pid].deck.length)
    let bestCount = 0
    let bestCost = effectiveCost(state, pid, card, false, [], false, true, false, costOrigin)
    for (let m = 1; m <= maxMill; m++) {
        if (cantSummonByCostDenial(state, pid, card, "hand", currentSummonCost(state, pid, card, "hand") + m * spec.per) !== null) continue
        const c = effectiveCost(state, pid, card, false, [], false, true, false, costOrigin, undefined, false, false, m)
        if (c < bestCost) {
            bestCost = c
            bestCount = m
        }
    }
    return bestCount > 0 ? bestCount : undefined
}

// 強制の summonPrelude（BS39-023：相手の疲労）の対象を選ぶ。回復状態のコスト降順、足りなければ疲労状態から補う
function mandatoryPreludeTargets(state: GameState, pid: PlayerId, cardId: string, origin?: SummonOrigin): SummonPreludeTarget[] {
    const oppPid = opponentOf(pid)
    const out: SummonPreludeTarget[] = []
    for (const spec of summonPreludeSpecs(state, pid, cardId, origin)) {
        if (spec.optional || spec.minCount <= 0) continue
        const targetPid = spec.side === "own" ? pid : oppPid
        const spirits = state.players[targetPid].field.spirits
        const ranked = [...spec.candidateIds].sort((a, b) => {
            const sa = spirits.find((s) => s.instanceId === a)
            const sb = spirits.find((s) => s.instanceId === b)
            const ra = sa && (spec.op !== "exhaust" || summonPreludeExhaustEffective(state, pid, spec, targetPid, sa)) ? 1 : 0
            const rb = sb && (spec.op !== "exhaust" || summonPreludeExhaustEffective(state, pid, spec, targetPid, sb)) ? 1 : 0
            if (ra !== rb) return rb - ra
            return (sb ? instBaseCost(sb) : 0) - (sa ? instBaseCost(sa) : 0)
        })
        out.push({
            effectId: spec.effectId,
            ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
            instanceIds: ranked.slice(0, spec.minCount),
        })
    }
    return out
}

// 任意の summonPrelude（BS39-040：漂精の破壊、CB13-070：全軽減充足など）の候補を順に返す。代償のない全軽減充足を先に試す
function optionalPreludeTargetSets(state: GameState, pid: PlayerId, cardId: string, base: SummonPreludeTarget[], origin?: SummonOrigin): SummonPreludeTarget[][] {
    const optSpecs = summonPreludeSpecs(state, pid, cardId, origin)
        .filter((s) => s.optional && s.maxCount > 0)
        .sort((a, b) => (a.op === "fillAllReduction" ? 0 : 1) - (b.op === "fillAllReduction" ? 0 : 1))
    if (optSpecs.length === 0) return []
    const sets: SummonPreludeTarget[][] = []
    for (const spec of optSpecs) {
        if (spec.op === "takeGrandwalkerCores") {
            const allocs = defaultGrandwalkerCoreAllocations(spec)
            if (allocs.length > 0) {
                sets.push([
                    ...base,
                    {
                        effectId: spec.effectId,
                        ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                        instanceIds: [],
                        coreAllocations: allocs,
                    },
                ])
            }
            continue
        }
        const targetPid = spec.side === "own" ? pid : opponentOf(pid)
        const spirits = state.players[targetPid].field.spirits
        const byLowCost = [...spec.candidateIds].sort((a, b) => {
            const sa = spirits.find((s) => s.instanceId === a)
            const sb = spirits.find((s) => s.instanceId === b)
            return (sa ? instBaseCost(sa) : 0) - (sb ? instBaseCost(sb) : 0)
        })
        for (let n = 1; n <= spec.maxCount; n++) {
            sets.push([
                ...base,
                {
                    effectId: spec.effectId,
                    ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                    instanceIds: byLowCost.slice(0, n),
                },
            ])
        }
    }
    return sets
}

// 手札／手元のスピリット・アルティメット・ブレイヴの召喚手を列挙する（handMoves から手札と手元の両方で呼ぶ）
function summonMovesForCard(state: GameState, pid: PlayerId, zone: "hand" | "tegamoto", index: number, moves: AiMove[]): void {
    const player = state.players[pid]
    const isTegamoto = zone === "tegamoto"
    const cardId = isTegamoto ? player.tegamoto[index] : player.hand[index]
    if (cardId === undefined) return
    const card = getCard(cardId)
    if (card.type !== "spirit" && card.type !== "ultimate" && card.type !== "brave") return
    // 召喚の方式（#1756）：フラッシュでは使える方式を明示する。メインは通常召喚に加え、通常支払いのフラッシュ召喚（【トップガン】）も列挙する
    const mode = state.isFlashTiming ? summonModesFor(state, pid, cardId, zone).find((d) => d.mode.kind !== "normal")?.mode : undefined
    const modesToTry = state.isFlashTiming
        ? [mode]
        : [
              undefined,
              ...summonModesFor(state, pid, cardId, zone)
                  .filter((d) => d.mode.kind === "flashSummon" && d.payment === "normal")
                  .map((d) => d.mode),
          ]
    const levelsDesc = card.levels.map((l) => l.level).sort((a, b) => b - a)
    // validateSummon は手元の召喚も「手札末尾へ一時的に写した添字 + fromTegamoto: true」で検証する（tegamotoSummon.ts と同じ形）
    if (isTegamoto) player.hand.push(cardId)
    const checkIndex = isTegamoto ? player.hand.length - 1 : index
    const summonOrigin: SummonOrigin = isTegamoto ? { zone: "tegamoto", index, handCopyIndex: checkIndex } : { zone: "hand", index }
    const fromTegamotoArg = isTegamoto ? true : undefined
    const tegamotoField = isTegamoto ? { fromTegamoto: true as const } : {}
    try {
        if (card.type === "spirit" || card.type === "ultimate") {
            const millDeckCount = bestMillDeckCount(state, pid, card, zone)
            const needSoulForCond = card.type === "ultimate" && summonConditionIgnoreNeedsSoulCore(state, pid, card, zone, true)
            const soulAsTwo = hasSummonSoulCoreAsTwo(state, pid, card)
            const basePrelude = mandatoryPreludeTargets(state, pid, cardId, summonOrigin)
            for (const curMode of modesToTry) {
            // 【絶対音速】（BS52-X03）：召喚コストに[ソウルコア]を含める。フィールドの個体の上にあるときは、その個体を消滅させない場合だけ使う
            const needSoulForFlash = curMode?.kind === "flashSummon" && normalWithSoulCoreEffect(state, pid, cardId, zone)?.id === curMode.effectId
            const soul = player.soulCore
            const soulHost = needSoulForFlash && soul?.zone === "instance" ? battlers(player).find((b) => b.instanceId === soul.instanceId && b.cores > minLevelCores(getCard(b.cardId))) : undefined
            const withSoul = (ps: PaySource[] | undefined): PaySource[] | undefined => {
                if (soulHost === undefined) return ps
                const own = ps?.find((e) => e.instanceId === soulHost.instanceId)
                return [...(ps ?? []).filter((e) => e !== own), { instanceId: soulHost.instanceId, count: Math.max(1, own?.count ?? 0), includeSoulCore: true }]
            }
            const paySoulRes = (needSoulForCond || soulAsTwo || needSoulForFlash) && soulCoreInReserve(player) ? (true as const) : undefined
            let chosenPrelude: SummonPreludeTarget[] | undefined = basePrelude.length > 0 ? basePrelude : undefined
            let chosenFlashTrashExclude: number[] | undefined
            const makeCheck = (pt: SummonPreludeTarget[] | undefined, fte?: number[]) => (lv: number, ps?: PaySource[]) =>
                validateSummon(state, pid, checkIndex, withSoul(ps), lv, undefined, undefined, undefined, undefined, undefined, undefined, paySoulRes, undefined, undefined, undefined, undefined, fromTegamotoArg, undefined, millDeckCount, undefined, undefined, curMode, pt, undefined, undefined, undefined, undefined, isTegamoto ? index : undefined, undefined, fte)
            let checkSummon = makeCheck(chosenPrelude)
            let summonOpts = payLevels(state, pid, levelsDesc, true, checkSummon)
            // F54C-10（BS54-X06）：トラッシュから除外してコストを下げられるなら、最小限の除外枚数で召喚できる手を探す
            if (summonOpts.length === 0 && curMode?.kind === "flashSummon") {
                const mod = flashSummonTrashExcludeCostMod(state, pid, cardId, zone)
                if (mod !== undefined) {
                    const cands = flashSummonTrashExcludeCandidates(state, pid, cardId, zone)
                    const limit = Math.min(mod.max, cands.length)
                    for (let k = 1; k <= limit; k++) {
                        const fte = cands.slice(0, k)
                        const tryCheck = makeCheck(chosenPrelude, fte)
                        const tryOpts = payLevels(state, pid, levelsDesc, true, tryCheck)
                        if (tryOpts.length > 0) {
                            chosenFlashTrashExclude = fte
                            checkSummon = tryCheck
                            summonOpts = tryOpts
                            break
                        }
                    }
                }
            }
            // 漂精を破壊しなくても払えるなら破壊しない。払えない場合のみ最小限の破壊を試す
            if (summonOpts.length === 0) {
                for (const pt of optionalPreludeTargetSets(state, pid, cardId, basePrelude, summonOrigin)) {
                    const tryCheck = makeCheck(pt)
                    const tryOpts = payLevels(state, pid, levelsDesc, true, tryCheck)
                    if (tryOpts.length > 0) {
                        chosenPrelude = pt
                        checkSummon = tryCheck
                        summonOpts = tryOpts
                        break
                    }
                }
            }
            if (levelsDesc.length >= 3) {
                const minLv = levelsDesc[levelsDesc.length - 1]!
                for (const midLv of levelsDesc) {
                    if (summonOpts.some((o) => o.level === midLv)) continue
                    const unlocksEffect = card.effects.some((e) => {
                        const lvls = (e as { levels?: number[] | null }).levels
                        return Array.isArray(lvls) && lvls.includes(midLv) && !lvls.includes(minLv)
                    })
                    if (!unlocksEffect) continue
                    if (checkSummon(midLv) === null) {
                        summonOpts.push({ level: midLv, added: true })
                    } else {
                        const ps = fieldPaid(state, pid, (p) => checkSummon(midLv, p))
                        if (ps) summonOpts.push({ level: midLv, paySources: ps, added: true })
                    }
                }
            }
            if (soulHost !== undefined) for (const o of summonOpts) o.paySources = withSoul(o.paySources)!
            for (const o of summonOpts) {
                moves.push({
                    action: { type: "summon", handIndex: index, ...tegamotoField, level: o.level, ...(curMode ? { mode: curMode } : {}), ...(o.paySources ? { paySources: o.paySources } : {}), ...(paySoulRes ? { paySoulCoreFromReserve: true as const } : {}), ...(millDeckCount ? { millDeckCount } : {}), ...(chosenPrelude ? { preludeTargets: chosenPrelude } : {}), ...(chosenFlashTrashExclude ? { flashTrashExcludeIndices: chosenFlashTrashExclude } : {}) },
                    reason: `${card.name}をLv${o.level}で召喚`,
                    ...(o.added || isTegamoto ? { added: true as const } : {}),
                })
            }
            }
            // F47-33：「payコストで召喚コストすべてを支払う」通常召喚（手札のみ。tegamotoUsageOptions と揃える）
            if (!isTegamoto && mode === undefined) {
                for (const opt of summonCostAllOptions(state, pid, card)) {
                    const check = (lv: number, ps?: PaySource[]) =>
                        validateSummon(state, pid, checkIndex, ps, lv, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, opt.pay)
                    for (const o of payLevels(state, pid, levelsDesc, true, check)) {
                        moves.push({
                            action: { type: "summon", handIndex: index, level: o.level, ...(o.paySources ? { paySources: o.paySources } : {}), payAllCost: opt.pay },
                            reason: `${card.name}を${opt.pay}コストで召喚コストすべてを支払ってLv${o.level}で召喚`,
                            ...(o.added ? { added: true as const } : {}),
                        })
                    }
                }
            }
        } else {
            const millDeckCount = bestMillDeckCount(state, pid, card, zone)
            const basePrelude = mandatoryPreludeTargets(state, pid, cardId, summonOrigin)
            const optPreludes = optionalPreludeTargetSets(state, pid, cardId, basePrelude, summonOrigin)
            const basePt = basePrelude.length > 0 ? basePrelude : undefined
            // ブレイヴは「スピリットとして単体で出す」手と「自分のスピリットに合体させて出す」手（ダイレクトブレイヴ）がある。
            const checkStandalone = (pt: SummonPreludeTarget[] | undefined) => (lv: number, ps?: PaySource[]) =>
                validateSummon(state, pid, checkIndex, ps, lv, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoArg, undefined, millDeckCount, undefined, undefined, mode, pt, undefined, undefined, undefined, undefined, isTegamoto ? index : undefined)
            let chosenStandalonePt = basePt
            let standaloneOpts = payLevels(state, pid, levelsDesc, true, checkStandalone(chosenStandalonePt))
            if (standaloneOpts.length === 0) {
                for (const pt of optPreludes) {
                    const tryOpts = payLevels(state, pid, levelsDesc, true, checkStandalone(pt))
                    if (tryOpts.length > 0) {
                        chosenStandalonePt = pt
                        standaloneOpts = tryOpts
                        break
                    }
                }
            }
            for (const o of standaloneOpts) {
                moves.push({
                    action: { type: "summon", handIndex: index, ...tegamotoField, level: o.level, ...(mode ? { mode } : {}), ...(o.paySources ? { paySources: o.paySources } : {}), ...(millDeckCount ? { millDeckCount } : {}), ...(chosenStandalonePt ? { preludeTargets: chosenStandalonePt } : {}) },
                    reason: `${card.name}をLv${o.level}で召喚`,
                    ...(o.added || isTegamoto ? { added: true as const } : {}),
                })
            }
            for (const hostId of braveCombineCandidates(state, pid, cardId, { fromHand: !isTegamoto })) {
                const hostName = getCard(allBraveHosts(player).find((h) => h.instanceId === hostId)!.cardId).name
                const checkDirect = (pt: SummonPreludeTarget[] | undefined) => (lv: number, ps?: PaySource[]) =>
                    validateSummon(state, pid, checkIndex, ps, lv, undefined, undefined, hostId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoArg, undefined, millDeckCount, undefined, undefined, mode, pt, undefined, undefined, undefined, undefined, isTegamoto ? index : undefined)
                let chosenDirectPt = basePt
                let directOpts = payLevels(state, pid, levelsDesc, false, checkDirect(chosenDirectPt))
                if (directOpts.length === 0) {
                    for (const pt of optPreludes) {
                        const tryOpts = payLevels(state, pid, levelsDesc, false, checkDirect(pt))
                        if (tryOpts.length > 0) {
                            chosenDirectPt = pt
                            directOpts = tryOpts
                            break
                        }
                    }
                }
                for (const o of directOpts) {
                    moves.push({
                        action: { type: "summon", handIndex: index, ...tegamotoField, level: o.level, ...(mode ? { mode } : {}), braveTargetInstanceId: hostId, ...(o.paySources ? { paySources: o.paySources } : {}), ...(millDeckCount ? { millDeckCount } : {}), ...(chosenDirectPt ? { preludeTargets: chosenDirectPt } : {}) },
                        reason: `${card.name}を${hostName}に合体させて召喚`,
                        ...(o.added || isTegamoto ? { added: true as const } : {}),
                    })
                }
            }
        }
    } finally {
        if (isTegamoto) player.hand.pop()
    }
}

// ネクサスの配置手を列挙する（手札・手元・裏向き手元で共有。#2544）
function nexusMovesForCard(state: GameState, pid: PlayerId, zone: "hand" | "tegamoto" | "tegamotoFaceDown", index: number, moves: AiMove[]): void {
    const player = state.players[pid]
    const cardId = zone === "tegamotoFaceDown" ? player.tegamotoFaceDown[index] : zone === "tegamoto" ? player.tegamoto[index] : player.hand[index]
    if (cardId === undefined) return
    const card = getCard(cardId)
    if (card.type !== "nexus") return
    const originField = zone === "tegamotoFaceDown" ? { fromTegamotoFaceDown: true as const } : zone === "tegamoto" ? { fromTegamoto: true as const } : {}
    const levelsDesc = card.levels.map((l) => l.level).sort((a, b) => b - a)
    for (const o of payLevels(state, pid, levelsDesc, true, (lv, ps) => validateSetNexus(state, pid, { from: zone, index }, ps, lv))) {
        moves.push({
            action: { type: "setNexus", handIndex: index, ...originField, level: o.level, ...(o.paySources ? { paySources: o.paySources } : {}) },
            reason: `${card.name}を${zone === "tegamotoFaceDown" ? "裏向きの手元から" : zone === "tegamoto" ? "手元から" : ""}Lv${o.level}で配置`,
            ...(o.added || zone !== "hand" ? { added: true as const } : {}),
        })
    }
    for (const o of payLevels(state, pid, levelsDesc, true, (lv, ps) => validateSetNexus(state, pid, { from: zone, index }, ps, lv, undefined, undefined, undefined, undefined, true))) {
        moves.push({
            action: { type: "setNexus", handIndex: index, ...originField, level: o.level, reserveOneCorePay: true, ...(o.paySources ? { paySources: o.paySources } : {}) },
            reason: `${card.name}をリザーブ1コアでLv${o.level}配置`,
            ...(o.added || zone !== "hand" ? { added: true as const } : {}),
        })
    }
}

// 手札からのカード使用（召喚・配置・マジック）。メインとフラッシュの両方から呼ぶ。
// 召喚と配置は、払える最大レベルと（召喚は）最低レベルだけを候補にする（全レベルを混ぜても評価が薄まるだけのため）
function handMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    const player = state.players[pid]
    player.hand.forEach((cardId, handIndex) => {
        const card = getCard(cardId)
        if (card.type === "spirit" || card.type === "ultimate" || card.type === "brave") {
            summonMovesForCard(state, pid, "hand", handIndex, moves)
        } else if (card.type === "nexus") {
            nexusMovesForCard(state, pid, "hand", handIndex, moves)
        }
        if (isMagicCard(card, "hand", state, pid)) {
            // 対象を取らない形で通るならそれを使う（対象が要る効果は解決中に選択待ちが立つ）。
            // 通らない場合だけ、盤面のスピリット・ネクサスを1つずつ対象に当ててみる。
            // リザーブだけで払えなければ場のコアも使う（fieldPaid）
            const cast = (check: (ps?: PaySource[]) => string | null): { paySources?: PaySource[] } | null => {
                if (check() === null) return {}
                const ps = fieldPaid(state, pid, check)
                return ps ? { paySources: ps } : null
            }
            const push = (o: { paySources?: PaySource[]; paySoulCoreFromReserve?: true; useSoulCoreOnly?: true }, extra: Record<string, unknown>, reason: string, timing: "main" | "flash"): void => {
                moves.push({ action: { type: "castMagic", handIndex, ...extra, ...(o.paySources ? { paySources: o.paySources } : {}), ...(o.paySoulCoreFromReserve ? { paySoulCoreFromReserve: true } : {}), ...(o.useSoulCoreOnly ? { useSoulCoreOnly: true } : {}) } as GameAction, reason, tags: magicTags(cardId, timing), ...(o.paySources ? { added: true as const } : {}) })
            }
            const soulOnlyCast = (target: string | undefined, timing?: "main" | "flash"): { useSoulCoreOnly: true } | null =>
                validateCastMagic(state, pid, handIndex, target, undefined, undefined, undefined, undefined, true, timing) === null ? { useSoulCoreOnly: true } : null
            // requiresSoulCorePayment（BS31-101-2）：[ソウルコア]を含む支払い方でも試す
            const soulCast = (target: string | undefined, timing?: "main" | "flash"): { paySources?: PaySource[]; paySoulCoreFromReserve?: true } | null => {
                if (!card.effects.some((e) => e.kind === "magic" && e.requiresSoulCorePayment === true)) return null
                if (validateCastMagic(state, pid, handIndex, target, undefined, undefined, undefined, true, undefined, timing) === null) return { paySoulCoreFromReserve: true }
                const soul = player.soulCore
                if (soul !== null && soul.zone === "instance") {
                    const host: PaySource = { instanceId: soul.instanceId, count: 1, includeSoulCore: true }
                    if (validateCastMagic(state, pid, handIndex, target, [host], undefined, undefined, undefined, undefined, timing) === null) return { paySources: [host] }
                    const ps = fieldPaid(state, pid, (p) => {
                        const merged = p.map((x) => ({ ...x }))
                        const h = merged.find((x) => x.instanceId === soul.instanceId)
                        if (h) { h.count += 1; h.includeSoulCore = true } else merged.push({ ...host })
                        return validateCastMagic(state, pid, handIndex, target, merged, undefined, undefined, undefined, undefined, timing)
                    })
                    if (ps) {
                        const merged = ps.map((x) => ({ ...x }))
                        const h = merged.find((x) => x.instanceId === soul.instanceId)
                        if (h) { h.count += 1; h.includeSoulCore = true } else merged.push({ ...host })
                        return { paySources: merged }
                    }
                }
                return null
            }
            const plain = cast((ps) => validateCastMagic(state, pid, handIndex, undefined, ps)) ?? soulCast(undefined) ?? soulOnlyCast(undefined)
            if (plain) {
                push(plain, {}, `${card.name}を使用`, state.battle ? "flash" : "main")
                // メインステップではフラッシュ効果も選べる（既定はメイン効果）
                if (!state.battle && magicTimingChoosable(card)) {
                    const flash = cast((ps) => validateCastMagic(state, pid, handIndex, undefined, ps, undefined, undefined, undefined, undefined, "flash")) ?? soulCast(undefined, "flash") ?? soulOnlyCast(undefined, "flash")
                    if (flash) push(flash, { timing: "flash" }, `${card.name}のフラッシュ効果を使用`, "flash")
                }
            } else {
                for (const side of ["p1", "p2"] as const) {
                    const field = state.players[side].field
                    for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {
                        const o = cast((ps) => validateCastMagic(state, pid, handIndex, inst.instanceId, ps)) ?? soulCast(inst.instanceId)
                        if (o) push(o, { targetInstanceId: inst.instanceId }, `${card.name}を${getCard(inst.cardId).name}に使用`, state.battle ? "flash" : "main")
                    }
                }
            }
        }
    })
    // 手元（tegamoto）にあるカードの召喚とマジック使用を列挙する（旧ポリシーとの互換のため added 扱い）
    player.tegamoto.forEach((cardId, tegamotoIndex) => {
        const card = getCard(cardId)
        if (card.type === "spirit" || card.type === "ultimate" || card.type === "brave") {
            summonMovesForCard(state, pid, "tegamoto", tegamotoIndex, moves)
        } else if (card.type === "nexus") {
            nexusMovesForCard(state, pid, "tegamoto", tegamotoIndex, moves)
        }
        if (!isMagicCard(card, "tegamoto", state, pid)) return
        const cast = (check: (ps?: PaySource[]) => string | null): { paySources?: PaySource[] } | null => {
            if (check() === null) return {}
            const ps = fieldPaid(state, pid, check)
            return ps ? { paySources: ps } : null
        }
        const push = (o: { paySources?: PaySource[] }, extra: Record<string, unknown>, reason: string, timing: "main" | "flash"): void => {
            moves.push({
                action: { type: "castMagic", handIndex: tegamotoIndex, fromTegamoto: true, ...extra, ...(o.paySources ? { paySources: o.paySources } : {}) } as GameAction,
                reason,
                tags: magicTags(cardId, timing),
                added: true,
            })
        }
        const plain = cast((ps) => validateCastMagic(state, pid, tegamotoIndex, undefined, ps, true))
        if (plain) {
            push(plain, {}, `${card.name}を使用`, state.battle ? "flash" : "main")
            if (!state.battle && magicTimingChoosable(card)) {
                const flash = cast((ps) => validateCastMagic(state, pid, tegamotoIndex, undefined, ps, true, undefined, undefined, undefined, "flash"))
                if (flash) push(flash, { timing: "flash" }, `${card.name}のフラッシュ効果を使用`, "flash")
            }
        } else {
            for (const side of ["p1", "p2"] as const) {
                const field = state.players[side].field
                for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {
                    const o = cast((ps) => validateCastMagic(state, pid, tegamotoIndex, inst.instanceId, ps, true))
                    if (o) push(o, { targetInstanceId: inst.instanceId }, `${card.name}を${getCard(inst.cardId).name}に使用`, state.battle ? "flash" : "main")
                }
            }
        }
    })
    // 自分の裏向きの手元（tegamotoFaceDown）：通常召喚・裏向き手元からのフラッシュ召喚（BS49-X02）と本来のマジック使用のみ列挙する（相手の裏向きは読まない。Q649・Q655）
    player.tegamotoFaceDown.forEach((cardId, faceDownIndex) => {
        const card = getCard(cardId)
        if (card.type === "spirit" || card.type === "ultimate" || card.type === "brave") {
            const levelsDesc = [...card.levels].map((l) => l.level).sort((a, b) => b - a)
            const fdMode = state.isFlashTiming ? summonModesFor(state, pid, cardId, "tegamotoFaceDown").find((d) => d.mode.kind === "flashSummon")?.mode : undefined
            player.hand.push(cardId)
            const tempIndex = player.hand.length - 1
            // 場の発生源の召喚前効果は裏向き手元からの召喚でも発動する（自身の効果は出ない。Q653）
            const fdPrelude = mandatoryPreludeTargets(state, pid, cardId, { zone: "tegamotoFaceDown", index: faceDownIndex, handCopyIndex: tempIndex })
            const fdPt = fdPrelude.length > 0 ? fdPrelude : undefined
            try {
                for (const o of payLevels(state, pid, levelsDesc, true, (lv, ps) =>
                    validateSummon(state, pid, tempIndex, ps, lv, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, undefined, undefined, undefined, undefined, fdMode, fdPt, undefined, undefined, true, undefined, faceDownIndex),
                )) {
                    moves.push({
                        action: { type: "summon", handIndex: faceDownIndex, fromTegamotoFaceDown: true, level: o.level, ...(fdMode ? { mode: fdMode } : {}), ...(o.paySources ? { paySources: o.paySources } : {}), ...(fdPt ? { preludeTargets: fdPt } : {}) },
                        reason: `${card.name}を裏向きの手元からLv${o.level}で${fdMode ? "フラッシュ" : ""}召喚`,
                        added: true,
                    })
                }
                if (card.type === "brave") {
                    for (const hostId of braveCombineCandidates(state, pid, cardId)) {
                        const hostName = getCard(allBraveHosts(player).find((h) => h.instanceId === hostId)!.cardId).name
                        for (const o of payLevels(state, pid, levelsDesc, false, (lv, ps) =>
                            validateSummon(state, pid, tempIndex, ps, lv, undefined, undefined, hostId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, undefined, undefined, undefined, undefined, undefined, fdPt, undefined, undefined, true, undefined, faceDownIndex),
                        )) {
                            moves.push({
                                action: { type: "summon", handIndex: faceDownIndex, fromTegamotoFaceDown: true, level: o.level, braveTargetInstanceId: hostId, ...(o.paySources ? { paySources: o.paySources } : {}), ...(fdPt ? { preludeTargets: fdPt } : {}) },
                                reason: `${card.name}を裏向きの手元から${hostName}に直接合体`,
                                added: true,
                            })
                        }
                    }
                }
            } finally {
                player.hand.pop()
            }
        }
        if (card.type === "nexus") {
            nexusMovesForCard(state, pid, "tegamotoFaceDown", faceDownIndex, moves)
        }
        if (card.type === "magic") {
            const cast = (check: (ps?: PaySource[]) => string | null): { paySources?: PaySource[] } | null => {
                if (check() === null) return {}
                const ps = fieldPaid(state, pid, check)
                return ps ? { paySources: ps } : null
            }
            const push = (o: { paySources?: PaySource[] }, extra: Record<string, unknown>, reason: string, timing: "main" | "flash"): void => {
                moves.push({
                    action: { type: "castMagic", handIndex: faceDownIndex, fromTegamotoFaceDown: true, ...extra, ...(o.paySources ? { paySources: o.paySources } : {}) } as GameAction,
                    reason,
                    tags: magicTags(cardId, timing),
                    added: true,
                })
            }
            const plain = cast((ps) => validateCastMagic(state, pid, faceDownIndex, undefined, ps, undefined, undefined, undefined, undefined, undefined, true))
            if (plain) {
                push(plain, {}, `${card.name}を裏向きの手元から使用`, state.battle ? "flash" : "main")
                if (!state.battle && magicTimingChoosable(card)) {
                    const flash = cast((ps) => validateCastMagic(state, pid, faceDownIndex, undefined, ps, undefined, undefined, undefined, undefined, "flash", true))
                    if (flash) push(flash, { timing: "flash" }, `${card.name}のフラッシュ効果を裏向きの手元から使用`, "flash")
                }
            } else {
                for (const side of ["p1", "p2"] as const) {
                    const field = state.players[side].field
                    for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {
                        const o = cast((ps) => validateCastMagic(state, pid, faceDownIndex, inst.instanceId, ps, undefined, undefined, undefined, undefined, undefined, true))
                        if (o) push(o, { targetInstanceId: inst.instanceId }, `${card.name}を裏向きの手元から${getCard(inst.cardId).name}に使用`, state.battle ? "flash" : "main")
                    }
                }
            }
        }
    })
    return moves
}

// バーストのセット。入れ替え（旧カードはトラッシュへ行く）は、いまより良いものがあるときだけ候補にする
function burstMoves(state: GameState, pid: PlayerId): AiMove[] {
    const player = state.players[pid]
    const current = player.burst ? burstRank(player.burst, player.life) : -1
    const moves: AiMove[] = []
    const seen = new Set<string>()
    player.hand.forEach((cardId, handIndex) => {
        if (seen.has(cardId) || validateSetBurst(state, pid, handIndex) !== null) return
        const rank = burstRank(cardId, player.life)
        if (rank <= current) return
        seen.add(cardId)
        moves.push({ action: { type: "setBurst", handIndex }, reason: `${getCard(cardId).name}をバーストにセット`, burstRank: rank })
    })
    player.tegamoto.forEach((cardId, handIndex) => {
        if (seen.has(`tegamoto:${cardId}`) || validateSetBurst(state, pid, handIndex, true) !== null) return
        const rank = burstRank(cardId, player.life)
        if (rank <= current) return
        seen.add(`tegamoto:${cardId}`)
        moves.push({ action: { type: "setBurst", handIndex, fromTegamoto: true }, reason: `手元の${getCard(cardId).name}をバーストにセット`, burstRank: rank })
    })
    return moves
}

// 起動能力。発動可否は共有層の activatableAbilities が一手に判定する（サーバーの受理条件と同じ実装）。
// 合体ブレイヴのぶんとホスト自身のぶんを**すべて**合法手にする（#772。以前は1つだけだった）
function abilityMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid])]) {
        for (const ability of activatableAbilities(state, pid, inst)) {
            // 起動対象は発生源（合体ブレイヴの起動能力ならブレイヴ自身）
            const sourceId = ability.instanceId ?? inst.instanceId
            if (validateActivateAbility(state, pid, sourceId, ability.effectId) !== null) continue
            // 候補の無い cancelable 召喚は押せても不発で盤面が変わらない。CPU が同じ起動を繰り返して手数上限で降参していた（#497）
            const effect = [inst, ...bravesOf(state.players[pid], inst)].flatMap((src) => getCard(src.cardId).effects).find((e) => e.id === ability.effectId)
            if (effect?.kind === "activated" && "cancelable" in effect.action && effect.action.cancelable === true && !activatedActionResolvable(state, pid, inst, effect.action)) continue
            // 使える【チェンジ】が無い起動も同じく空振りになる（CB04-X03-3）
            if (effect?.kind === "activated" && effect.action.type === "useChangeFree" && changeFreeCandidates(state, pid, inst, effect.action).length === 0) continue
            // 「このスピリットを疲労させる。そうしたとき〜」は、疲労済みなら何も起きない。フラッシュでは使うたびに相手へ手番が渡るので、
            // 相手がパスするたびに同じ起動を繰り返し、ステップが進まなくなっていた（2026-12-13 今関さん報告。BS30-037）
            if (effect?.kind === "activated" && inst.isRested && selfExhaustGated(effect.action)) continue
            const source = [inst, ...bravesOf(state.players[pid], inst)].find((src) => src.instanceId === sourceId)
            moves.push({
                action: { type: "activateAbility", instanceId: sourceId, effectId: ability.effectId },
                reason: `${getCard(source?.cardId ?? inst.cardId).name}の効果を発動`,
                tags: effect?.kind === "activated" ? tagsOfAction([effect.action]) : undefined,
            })
        }
    }
    return moves
}

// コアを置いてレベルを上げる手と、スピリットのコアをリザーブへ外す手（Lv1 を割らない範囲。消滅させる手は出さない）。
// 外す手は scoreMove が 0 点にするので点数だけで選ぶ方針は打たず、アタックの計画（attackPlan.ts の levelPick）がスピリット間の移し替えに使う
function coreMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    const field = state.players[pid].field
    for (const inst of [...battlers(state.players[pid]), ...field.nexuses]) {
        if (validateMoveCore(state, pid, inst.instanceId, "add") !== null) continue
        moves.push({
            action: { type: "moveCore", instanceId: inst.instanceId, direction: "add" },
            reason: `${getCard(inst.cardId).name}にコアを置く`,
        })
    }
    for (const inst of battlers(state.players[pid])) {
        if (validateMoveCore(state, pid, inst.instanceId, "remove") !== null) continue
        moves.push({
            action: { type: "moveCore", instanceId: inst.instanceId, direction: "remove" },
            reason: `${getCard(inst.cardId).name}のコアをリザーブへ外す`,
        })
    }
    for (const inst of field.nexuses) {
        if (validateMoveCore(state, pid, inst.instanceId, "remove") !== null) continue
        moves.push({
            action: { type: "moveCore", instanceId: inst.instanceId, direction: "remove" },
            reason: `${getCard(inst.cardId).name}のコアをリザーブへ外す`,
            added: true,
        })
    }
    return moves
}

// メインステップでのブレイヴ任意合体（旧ポリシーとの互換のため added 扱い）。
// スピリット状態のブレイヴに加え、1体と合体中の異魔神ブレイヴの2体目合体も挙げる（#1714。
// 空いた枠の条件への絞り込みは braveCombineCandidates の braveInstanceId が行う）
function combineBraveMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    const player = state.players[pid]
    const spiritState = player.field.spirits.filter(
        (inst) => getCard(inst.cardId).type === "brave" && (inst.braveRefs ?? []).length === 0,
    )
    const combinedImajin = player.field.combinedBraves.filter((inst) => isImajinBrave(inst.cardId))
    for (const inst of [...spiritState, ...combinedImajin]) {
        const card = getCard(inst.cardId)
        for (const hostId of braveCombineCandidates(state, pid, inst.cardId, { braveInstanceId: inst.instanceId })) {
            if (validateCombineBrave(state, pid, inst.instanceId, hostId) !== null) continue
            const host = battlers(player).find((sp) => sp.instanceId === hostId)
            const hostName = host ? getCard(host.cardId).name : hostId
            moves.push({
                action: { type: "combineBrave", braveInstanceId: inst.instanceId, hostInstanceId: hostId },
                reason: `${card.name}を${hostName}に合体`,
                added: true,
            })
        }
    }
    return moves
}

// メインステップでのブレイヴ分離・交換・異魔神の左右入れ替え（#1716。旧ポリシーとの互換のため added 扱い）。
// 分離のコアはリザーブから払える形だけ列挙する（フィールドのコアを支払い元にする形は出さない）。
// 入れ替え（swap）は両方向から同じ手になるので、ブレイヴの組ごとに1手だけ出す
function braveManipulationMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    const player = state.players[pid]
    const seenSwaps = new Set<string>()
    for (const brave of player.field.combinedBraves) {
        const card = getCard(brave.cardId)
        if (validateDetachBrave(state, pid, brave.instanceId) === null) {
            moves.push({
                action: { type: "detachBrave", braveInstanceId: brave.instanceId },
                reason: `${card.name}を分離`,
                added: true,
            })
        }
        // 異魔神の左右合体は片方だけ外して合体継続もできる（#1736）
        const hosts = battlers(player).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))
        if (hosts.length > 1) {
            for (const host of hosts) {
                if (validateDetachBrave(state, pid, brave.instanceId, undefined, host.instanceId) !== null) continue
                moves.push({
                    action: { type: "detachBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId },
                    reason: `${card.name}を${getCard(host.cardId).name}からだけ分離`,
                    added: true,
                })
            }
        }
        const exchangeFromHosts: (string | undefined)[] = hosts.length > 1 ? hosts.map((h) => h.instanceId) : [undefined]
        for (const fromHostId of exchangeFromHosts) for (const toId of braveExchangeTargets(state, pid, brave.instanceId, fromHostId)) {
            if (validateExchangeBrave(state, pid, brave.instanceId, toId, fromHostId) !== null) continue
            const to = allBraveHosts(player).find((sp) => sp.instanceId === toId)
            if (!to) continue
            if (braveExchangeMode(state, pid, brave.instanceId, toId, fromHostId) === "swap") {
                const otherId = (to.braveRefs ?? [])[0]?.instanceId ?? ""
                const key = [brave.instanceId, otherId].sort().join(":")
                if (seenSwaps.has(key)) continue
                seenSwaps.add(key)
            }
            moves.push({
                action: { type: "exchangeBrave", braveInstanceId: brave.instanceId, toInstanceId: toId, ...(fromHostId !== undefined ? { fromHostInstanceId: fromHostId } : {}) },
                reason: `${card.name}を${getCard(to.cardId).name}へ交換`,
                added: true,
            })
        }
        if (validateSwapImajinSlot(state, pid, brave.instanceId) === null) {
            moves.push({
                action: { type: "swapImajinSlot", braveInstanceId: brave.instanceId },
                reason: `${card.name}の左右を入れ替え`,
                added: true,
            })
        }
    }
    return moves
}

// 自分のメインステップ
// トラッシュから召喚（kind:"trashSummonGrant"。F8）：召喚できるカードごとに、[ソウルコア]を含む支払い方で1手
function trashSummonMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    for (const trashIndex of trashSummonableIndices(state, pid)) {
        const card = getCard(state.players[pid].trashCards[trashIndex]!)
        const levelsDesc = card.levels.map((l) => l.level).sort((a, b) => b - a)
        for (const level of levelsDesc) {
            const payment = trashSummonPayment(state, pid, trashIndex, level)
            if (payment === null) continue
            moves.push({
                action: { type: "summonFromTrash", trashIndex, level, ...(payment.paySources ? { paySources: payment.paySources } : {}), ...(payment.paySoulCoreFromReserve ? { paySoulCoreFromReserve: true } : {}) },
                reason: `トラッシュから${card.name}をLv${level}で召喚`,
            })
            break
        }
    }
    return moves
}

// トラッシュから配置（kind:"deployFromTrash"。F1012-22）：配置できるネクサスごとに配置手を列挙
function trashDeployMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    for (const trashIndex of trashDeployableIndices(state, pid)) {
        const card = getCard(state.players[pid].trashCards[trashIndex]!)
        const levelsDesc = card.levels.map((l) => l.level).sort((a, b) => b - a)
        for (const o of payLevels(state, pid, levelsDesc, true, (lv, ps) => validateSetNexus(state, pid, { from: "trash", index: trashIndex }, ps, lv))) {
            moves.push({
                action: { type: "setNexus", from: "trash", trashIndex, level: o.level, ...(o.paySources ? { paySources: o.paySources } : {}) },
                reason: `トラッシュから${card.name}をLv${o.level}で配置`,
                ...(o.added ? { added: true as const } : {}),
            })
        }
    }
    return moves
}

function mainStepMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves = [
        ...handMoves(state, pid),
        ...kourinMoves(state, pid),
        ...trashSummonMoves(state, pid),
        ...trashDeployMoves(state, pid),
        ...trashMagicMoves(state, pid),
        ...abilityMoves(state, pid),
        ...combineBraveMoves(state, pid),
        ...braveManipulationMoves(state, pid),
        ...coreMoves(state, pid),
        ...burstMoves(state, pid),
    ]
    // 第2メインステップ中と先攻1ターン目にはアタックステップが無い（サーバーに弾られるので候補に出さない）
    if (nextStep(state) === "attack" && !attackStepUnavailable(state, pid)) moves.push({ action: { type: "nextPhase" }, reason: "アタックステップへ進む" })
    if (validateEndTurn(state, pid) === null) {
        moves.push({ action: { type: "endTurn" }, reason: "ターンを終了する" })
    }
    return moves
}

// 自分のアタックステップ
function attackStepMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    for (const inst of combatants(state.players[pid])) {
        if (validateAttack(state, pid, inst.instanceId) === null) {
            moves.push({
                action: { type: "attack", instanceId: inst.instanceId },
                reason: `${getCard(inst.cardId).name}でアタック`,
            })
            continue
        }
        // 指定アタックを強いられている個体（mustBeAttackTarget）は、指定先ごとに手を出す
        // 必ず指定アタック（mandatory）の指定先も候補に入れる（指定なしのアタックは validateAttack が拒否する）
        for (const targetId of [...mustBeAttackTargetIds(state, pid, inst), ...mandatoryDirectAttackTargetIds(state, pid, inst)]) {
            if (validateAttack(state, pid, inst.instanceId, targetId) !== null) continue
            moves.push({
                action: { type: "attack", instanceId: inst.instanceId, targetSpiritInstanceId: targetId },
                reason: `${getCard(inst.cardId).name}で指定アタック`,
            })
        }
    }
    if (validateEndTurn(state, pid) === null) {
        moves.push({ action: { type: "endTurn" }, reason: "ターンを終了する" })
    }
    return moves
}

// フラッシュ中の【覚醒】（バトル中のLvアップ逆転用に、味方を消滅させない範囲の余剰コアから1段階分を列挙）
function awakenMoves(state: GameState, pid: PlayerId): AiMove[] {
    if (!state.battle) return []
    const moves: AiMove[] = []
    const player = state.players[pid]
    const units = battlers(player)
    for (const target of units) {
        if (!canAwaken(state, pid, target)) continue
        const curLv = currentLevel(target).level
        const nextLvDef = instLevels(target)
            .filter((l) => l.level > curLv && l.cores > target.cores)
            .sort((a, b) => a.level - b.level)[0]
        if (!nextLvDef) continue
        const need = nextLvDef.cores - target.cores
        if (need < 1) continue
        const donors = units
            .filter((d) => d.instanceId !== target.instanceId && d.cores - instMinLevelCores(d) >= need)
            .sort(
                (a, b) =>
                    Number(b.isRested) - Number(a.isRested) ||
                    b.cores - instMinLevelCores(b) - (a.cores - instMinLevelCores(a)),
            )
        let added = 0
        for (const donor of donors) {
            if (validateAwaken(state, pid, target.instanceId, donor.instanceId, need) !== null) continue
            moves.push({
                action: { type: "awaken", instanceId: target.instanceId, fromInstanceId: donor.instanceId, count: need },
                reason: `${getCard(donor.cardId).name}から${getCard(target.cardId).name}へ【覚醒】`,
                added: true,
            })
            added++
            if (added >= 2) break
        }
    }
    return moves
}

// 《煌臨》の候補を列挙する（手札＋手元＋トラッシュ）。維持コアが足りなくなって自滅する相手は選ばない
function kourinMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    for (const from of ["hand", "tegamoto", "trash"] as const) {
        const seen = new Set<string>()
        const zone =
            from === "tegamoto"
                ? state.players[pid].tegamoto
                : from === "trash"
                  ? state.players[pid].trashCards
                  : state.players[pid].hand
        for (let handIndex = 0; handIndex < zone.length; handIndex++) {
            const cardId = zone[handIndex]!
            if (seen.has(cardId)) continue
            seen.add(cardId)
            const checked = kourinCheck(state, pid, handIndex, undefined, from)
            if (typeof checked !== "string") {
                const cardName = getCard(cardId).name
                for (const cand of checked.candidates) {
                    if (kourinWouldDeplete(state, pid, cardId, cand, { from, soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" })) continue
                    moves.push({
                        action:
                            from === "trash"
                                ? { type: "kourin", handIndex, targetInstanceId: cand.instanceId, fromTrash: true }
                                : from === "tegamoto"
                                  ? { type: "kourin", handIndex, targetInstanceId: cand.instanceId, fromTegamoto: true }
                                  : { type: "kourin", handIndex, targetInstanceId: cand.instanceId },
                        reason: `${cardName}を${getCard(cand.cardId).name}に煌臨`,
                    })
                }
            }
            if (from === "hand" && state.players[pid].life > 1) {
                const checkedLife = kourinCheck(state, pid, handIndex, undefined, "hand", true)
                if (typeof checkedLife !== "string") {
                    const cardName = getCard(cardId).name
                    for (const cand of checkedLife.candidates) {
                        if (kourinWouldDeplete(state, pid, cardId, cand, { from: "hand", soul: "lifeToVoid", condition: "asPrinted", timing: "asPrinted" })) continue
                        moves.push({
                            action: { type: "kourin", handIndex, targetInstanceId: cand.instanceId, payLifeToVoid: true },
                            reason: `${cardName}をライフ1で${getCard(cand.cardId).name}に煌臨`,
                        })
                    }
                }
            }
            if (hasOwnAllNormalCorePay(state, pid, cardId)) {
                const checkedCore = kourinCheck(state, pid, handIndex, undefined, from, undefined, true)
                if (typeof checkedCore !== "string") {
                    const cardName = getCard(cardId).name
                    for (const cand of checkedCore.candidates) {
                        if (kourinWouldDeplete(state, pid, cardId, cand, { from, soul: "targetCoreToTrash", condition: "asPrinted", timing: "asPrinted" })) continue
                        moves.push({
                            action:
                                from === "trash"
                                    ? { type: "kourin", handIndex, targetInstanceId: cand.instanceId, fromTrash: true, payTargetCore: true }
                                    : from === "tegamoto"
                                      ? { type: "kourin", handIndex, targetInstanceId: cand.instanceId, fromTegamoto: true, payTargetCore: true }
                                      : { type: "kourin", handIndex, targetInstanceId: cand.instanceId, payTargetCore: true },
                            reason: `${cardName}をコア1で${getCard(cand.cardId).name}に煌臨`,
                        })
                    }
                }
            }
        }
    }
    return moves
}

// フラッシュタイミング（優先権を持っているとき）。パスは常に候補に入れる
// トラッシュから自身の効果でフラッシュ使用できるマジック（allowFromTrash。F1012-25・CB10-077）
function trashMagicMoves(state: GameState, pid: PlayerId): AiMove[] {
    const player = state.players[pid]
    const moves: AiMove[] = []
    const seen = new Set<string>()
    for (let i = 0; i < player.trashCards.length; i++) {
        const cardId = player.trashCards[i]!
        if (seen.has(cardId)) continue
        const opt = trashMagicOptions(state, pid, i).find((o) => o.usable || o.usableField)
        if (!opt) continue
        seen.add(cardId)
        const card = getCard(cardId)
        const cast = (check: (ps?: PaySource[]) => string | null): { paySources?: PaySource[] } | null => {
            if (check() === null) return {}
            const ps = fieldPaid(state, pid, check)
            return ps ? { paySources: ps } : null
        }
        const o = cast((ps) => validateCastMagic(state, pid, i, undefined, ps, undefined, undefined, undefined, undefined, "flash", undefined, true))
        if (o) {
            moves.push({
                action: { type: "castMagic", handIndex: i, fromTrash: true, timing: "flash", ...(o.paySources ? { paySources: o.paySources } : {}) },
                reason: `${card.name}をトラッシュから使用`,
                tags: magicTags(cardId, "flash"),
                added: true,
            })
        }
    }
    return moves
}

function flashMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves = [...handMoves(state, pid), ...kourinMoves(state, pid), ...trashSummonMoves(state, pid), ...trashMagicMoves(state, pid), ...abilityMoves(state, pid), ...awakenMoves(state, pid)]
    // セット中バーストのフラッシュ発動（flashActivate。G51-4）。可否はサーバー検証と同じ判定
    if (validateActivateSetBurst(state, pid) === null) {
        moves.push({ action: { type: "activateSetBurst" }, reason: "セット中バーストをフラッシュで発動" })
    }
    for (const inst of flashRebirthCandidates(state, pid)) {
        moves.push({ action: { type: "rebirthFlash", instanceId: inst.instanceId }, reason: `${getCard(inst.cardId).name}を《転醒》` })
    }
    if (validatePass(state, pid) === null) {
        moves.push({ action: { type: "pass" }, reason: "フラッシュをパス" })
    }
    return moves
}

// ブロックの追加コスト（blockPayCost＋fieldCoreToTrash）を払う paySources を組み立てる。
// fieldCoreToTrash 分はフィールドのコアでしか払えないので、その分以上を場から取る（#1715）。
// 余裕のある個体（ネクサス・維持コアを割らないスピリット）から先に取り、ブロッカー自身は最後
function blockPaySources(state: GameState, pid: PlayerId, blockerId: string, targetAttackerId?: string): PaySource[] | undefined {
    const { attackerPid } = battleSides(state)
    const attacker = state.battle ? findCombatant(state.players[attackerPid], targetAttackerId ?? state.battle.attackerInstanceId) : undefined
    const payNeed = blockPayCost(state, attackerPid, attacker)
    const fieldNeed = blockFieldCoreTollCount(state, attacker)
    if (payNeed + fieldNeed === 0) return undefined
    const player = state.players[pid]
    const fieldAmount = Math.max(fieldNeed, payNeed + fieldNeed - normalReserveOf(player))
    if (fieldAmount <= 0) return undefined
    const soul = player.soulCore
    const insts = [...battlers(player), ...player.field.nexuses].map((inst) => {
        const soulHere = soul?.zone === "instance" && soul.instanceId === inst.instanceId ? 1 : 0
        const normals = Math.max(0, inst.cores - soulHere)
        const safe = getCard(inst.cardId).type === "nexus" ? normals : Math.max(0, Math.min(normals, inst.cores - instMinLevelCores(inst)))
        return { inst, normals, safe }
    })
    const ordered = [...insts].sort((a, b) =>
        Number(a.inst.instanceId === blockerId) - Number(b.inst.instanceId === blockerId) ||
        Number(getCard(b.inst.cardId).type === "nexus") - Number(getCard(a.inst.cardId).type === "nexus") ||
        b.safe - a.safe,
    )
    const sources: PaySource[] = []
    let left = fieldAmount
    for (const pass of ["safe", "normals"] as const) {
        for (const { inst, safe, normals } of ordered) {
            if (left <= 0) break
            const already = sources.find((src) => src.instanceId === inst.instanceId)?.count ?? 0
            const cap = inst.instanceId === blockerId ? safe : pass === "safe" ? safe : normals
            const add = Math.min(left, Math.max(0, cap - already))
            if (add <= 0) continue
            const existing = sources.find((src) => src.instanceId === inst.instanceId)
            if (existing) existing.count += add
            else sources.push({ instanceId: inst.instanceId, count: add })
            left -= add
        }
    }
    return left <= 0 ? sources : undefined
}

// ブロック宣言（防御側・フラッシュ窓の外）
function blockMoves(state: GameState, pid: PlayerId): AiMove[] {
    const moves: AiMove[] = []
    const atkIds = attackingIds(state)
    const targets: (string | undefined)[] = atkIds.length >= 2 ? atkIds : [undefined]
    for (const targetAttackerInstanceId of targets) {
        for (const inst of combatants(state.players[pid])) {
            const paySources = blockPaySources(state, pid, inst.instanceId, targetAttackerInstanceId)
            if (validateBlock(state, pid, inst.instanceId, paySources, undefined, false, targetAttackerInstanceId) !== null) continue
            moves.push({
                action: {
                    type: "block",
                    instanceId: inst.instanceId,
                    ...(paySources ? { paySources } : {}),
                    ...(targetAttackerInstanceId !== undefined ? { targetAttackerInstanceId } : {}),
                },
                reason: `${getCard(inst.cardId).name}でブロック`,
            })
        }
    }
    if (validateTakeLife(state, pid) === null) {
        moves.push({ action: { type: "takeLife" }, reason: "ライフで受ける" })
    }
    return moves
}

// 今このプレイヤーが打てる手をすべて返す。空配列＝相手の手番待ち（AIは何もしない）
export function enumerateLegalMoves(state: GameState, pid: PlayerId): AiMove[] {
    if (state.winner) return []
    // 選択待ちがあるときは、それ以外のアクションはすべて拒否される（GameEngine の前提）
    if (state.pendingChoice) return choiceMoves(state, pid)

    if (state.battle) {
        // バトル中。フラッシュ窓なら優先権を持つ側、窓の外ならブロック宣言をする防御側が動ける
        if (state.isFlashTiming) {
            return state.priorityPlayer === pid ? flashMoves(state, pid) : []
        }
        if (pid === battleSides(state).defenderPid && !state.battle.blockerInstanceId) {
            return blockMoves(state, pid)
        }
        return []
    }

    if (state.turnPlayer !== pid) return []
    if (state.phase === "main") return mainStepMoves(state, pid)
    if (state.phase === "attack") return attackStepMoves(state, pid)
    return []
}

// 先頭で自分を疲労させ、残りがすべてその成否（lastMoved）で分かれる効果
function selfExhaustGated(a: EffectAction): boolean {
    if (a.type !== "sequence") return false
    const [head, ...rest] = a.actions
    return head?.type === "exhaust" && head.target === "self" && rest.every((t) => t.type === "if" && JSON.stringify(t.cond).includes("lastMoved"))
}
