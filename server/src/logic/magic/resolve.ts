// マジック効果の解決と再発揮の付与
import { FROM_HAND, type UseFrom } from "../../../../shared/rules/handCardTax"
import { flashEffectDenied, flashUseDenial } from "../../../../shared/rules/flashUse"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardData, CardInstance, PendingChoice, EffectAction, EffectDef, GameState, MagicEntryDef, PlayerId } from "../../type"
import type { MagicUsedDecision, PresentedHandCard } from "../../types/choice"
import { currentLevel, findInstanceAnywhere, findSpirit, findBattler, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { isSelfInBattle, magicEffectiveColors } from "../../../../shared/cost"
import { magicConditionFailure } from "../../../../shared/magicCondition"
import { attackingIds, effectSources, hostsForWhileCombined, magicEffectsOf, matchingGrandwalkers, timedRecordsFor } from "../../../../shared/rules"
import { matchesPick } from "../actions/revealAction"
import { resolveAction } from "../EffectModules"
import { hasDerivedForEffect, hasPendingFramesOfEffect, pushSettleDerivedAfterSeparation, settleDerived } from "../derivedSettle"
import { presentMagicUsedHandCards } from "../handFreeSummon"
import { presentSoulCoreTrashedHandCards } from "../summonOnOpponentAction"
import { settleRuleProcessing } from "../ruleProcessing"
import { markPayConfirmed } from "../actions/pay"
import { bindMagicUseId, decideMagicUsedTriggers, runMagicUsedTriggers } from "./usedTriggers"
import type { ActionHandler } from "../actions/types"
import { resolveMagic } from "./cast"
import { withMagicSlot } from "./slot"
import { applyBunsan } from "../keywords/bunsan"
import { hasKeywordAtLevel } from "../keywords/kobo"
import { hasEffectTax, withEffectTax } from "../effectTax"
import { isOnceNameUsed, markOnceNameUsed } from "../oncePerTurn"
import { randomId } from "../../../../shared/randomId"
import { withCounterHitCost, withEventTarget } from "../counterHitCost"

// マジックの効果本体の解決。resolveMagic から（無効化されなかったときに）呼ぶ。
// usedMagicCardIds への記録と emitEvent は resolveMagic 側で済ませてあるので、ここでは行わない
export function resolveMagicEffects(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter",
    targetInstanceId?: string,
    paidCost = true,
    // コストを払った時点で決めた「マジック使用時」の誘発。省略時（コストの無い経路）はここで決める
    triggers: MagicUsedDecision = decideMagicUsedTriggers(state, owner, getCard(cardId), timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter" ? "flash" : timing, paidCost),
    hitCardId?: string,
    // この解決が「マジックカードの使用」である印（【分散】用）。cast／effectUse から resolveMagic 経由でだけ立つ。
    // 再発揮（この関数の2周目）とミラーリピートは使用ではないので立たない
    isUse?: boolean,
    // 【トリガーカウンター】の出来事の主語（BS29-080-1）。targetInstanceId には混ぜない。
    // withEventTarget が timedEffect target:"event" へ印付けする（runMagicEntryAction）
    eventTargetInstanceId?: string,
    paidWithSoulCore?: boolean, // 使用コストの支払いに[ソウルコア]を使った（部品 C）
    // 使用を決めた時点で捕捉した効果エントリの一覧（自身＋magicAsGrant の仮想エントリ。
    // 同じタイミングで両方あるときは選んだ側だけ。BS32-X05-1・#1213）。
    // 渡されたら場を見直さずこれを使う（コスト支払い・解決途中で付与元が場を離れても効果は消えない）
    magicEntries?: MagicEntryDef[],
    soulCoreTrashed?: boolean, // 使用コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
    fromHand?: boolean, // 手札からの使用（Q5825：手札耐性でマジック使用税を免れる判定に使う）
    taxFrom?: UseFrom, // 手元からの使用（fromHand と別に、手元（表向き・裏向き）の場所を渡す）
    flashTimingUse = false,
): void {
    // BS07大天使イスフィール：使用者のフィールドに magicRepeatGrant が有効な発生源があれば、
    // 効果の並びをもう1周する。判定は1周目を始める前に固定する（1周目の結果で発生源が場を離れても
    // 「発揮後にもう1度」は約束どおり行う）
    const repeatSource = findMagicRepeatGrantSource(state, owner, cardId)
    const run = runMagicActions(state, owner, cardId, timing, targetInstanceId, hitCardId, isUse, eventTargetInstanceId, paidWithSoulCore, magicEntries, soulCoreTrashed, fromHand, taxFrom, flashTimingUse)
    const trashed = soulCoreTrashed === true || run.soulCoreTrashed === true
    // 選択待ちで中断したら、残りのエントリ（runMagicActions が積んだ）の後に再発揮の確認と誘発を積む。
    // 積まないと選択のあるマジックで「マジックを使用したとき」が発火しなかった（BS09-X39 の報告。2026-11-11）
    if (state.pendingChoice) {
        pushMagicAfterEffects(state, owner, cardId, timing, targetInstanceId, paidCost, repeatSource, triggers, hitCardId, eventTargetInstanceId, paidWithSoulCore, magicEntries, run.presentedHand, run.bodySuspended ? run.effectId : undefined, trashed, run.presentedOppSoulCoreHand, fromHand, taxFrom)
        return
    }
    finishMagicEffects(state, owner, cardId, timing, targetInstanceId, paidCost, repeatSource, triggers, hitCardId, eventTargetInstanceId, paidWithSoulCore, magicEntries, run.presentedHand, trashed, run.presentedOppSoulCoreHand, fromHand, taxFrom)
}

type RepeatSource = { instanceId: string; cardId: string }

function pushMagicAfterEffects(state: GameState, owner: PlayerId, cardId: string, timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter", targetInstanceId: string | undefined, paidCost: boolean, repeatSource: RepeatSource | null, triggers: MagicUsedDecision, hitCardId?: string, eventTargetInstanceId?: string, paidWithSoulCore?: boolean, magicEntries?: MagicEntryDef[], presentedHand?: PresentedHandCard[], settleEffectId?: string, soulCoreTrashed?: boolean, presentedOppSoulCoreHand?: PresentedHandCard[], fromHand?: boolean, taxFrom?: UseFrom): void {
    pushResumeFrames(state, [
        {
            kind: "action",
            selfInstanceId: null,
            actorPid: owner,
            ...(settleEffectId !== undefined ? { effectId: settleEffectId } : {}),
            action: { type: "resumeMagicAfterEffects", cardId, timing, paidCost, triggers, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}), ...(fromHand === true ? { fromHand: true as const } : {}), ...(taxFrom !== undefined ? { taxFrom } : {}), ...(hitCardId !== undefined ? { hitCardId } : {}), ...(targetInstanceId !== undefined ? { targetInstanceId } : {}), ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}), ...(repeatSource ? { repeatSourceId: repeatSource.instanceId, repeatSourceCardId: repeatSource.cardId } : {}), ...(magicEntries !== undefined ? { magicEntries } : {}), ...(presentedHand !== undefined ? { presentedHand } : {}), ...(presentedOppSoulCoreHand !== undefined ? { presentedOppSoulCoreHand } : {}), ...(settleEffectId !== undefined ? { settleEffectId } : {}) },
        },
    ])
}

export const resumeMagicAfterEffectsHandler: ActionHandler<"resumeMagicAfterEffects"> = (ctx, action) => {
    const { state, owner } = ctx
    const repeatSource: RepeatSource | null =
        action.repeatSourceId !== undefined
            ? (findInstanceAnywhere(state, action.repeatSourceId) ??
              (action.repeatSourceCardId !== undefined ? { instanceId: action.repeatSourceId, cardId: action.repeatSourceCardId } : null))
            : null
    const savedSource = state.currentEffectSource
    delete state.currentEffectSource
    try {
        let presentedHand = action.presentedHand
        let presentedOppSoulCoreHand = action.presentedOppSoulCoreHand
        if (action.settleEffectId !== undefined) {
            const settled = settleMagicBodyDerived(state, owner, getCard(action.cardId), action.settleEffectId, action.soulCoreTrashed, action.fromHand)
            presentedHand = settled.presentedHand
            presentedOppSoulCoreHand = settled.presentedOppSoulCoreHand
            if (state.pendingChoice) {
                pushMagicAfterEffects(state, owner, action.cardId, action.timing, action.targetInstanceId, action.paidCost, repeatSource, action.triggers, action.hitCardId, action.eventTargetInstanceId, action.paidWithSoulCore, action.magicEntries, presentedHand, undefined, action.soulCoreTrashed, presentedOppSoulCoreHand, action.fromHand, action.taxFrom)
                return
            }
        }
        finishMagicEffects(state, owner, action.cardId, action.timing, action.targetInstanceId, action.paidCost, repeatSource, action.triggers, action.hitCardId, action.eventTargetInstanceId, action.paidWithSoulCore, action.magicEntries, presentedHand, action.soulCoreTrashed, presentedOppSoulCoreHand, action.fromHand, action.taxFrom)
    } finally {
        if (savedSource !== undefined) state.currentEffectSource = savedSource
    }
}

function finishMagicEffects(state: GameState, owner: PlayerId, cardId: string, timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter", targetInstanceId: string | undefined, paidCost: boolean, repeatSource: RepeatSource | null, triggers: MagicUsedDecision, hitCardId?: string, eventTargetInstanceId?: string, paidWithSoulCore?: boolean, magicEntries?: MagicEntryDef[], presentedHand?: PresentedHandCard[], soulCoreTrashed?: boolean, presentedOppSoulCoreHand?: PresentedHandCard[], fromHand?: boolean, taxFrom?: UseFrom): void {
    if (repeatSource && !state.winner) {
        // 「もう1度だけ発揮**できる**」＝任意なので、1周目が解決しきってから聞く（2026-08-15 ユーザー確認）。
        // 非対話（テスト・自動解決）では従来どおり自動で2周目を走らせる
        if (state.interactiveTargets) {
            const sourceLabel = repeatSource.cardId ? getCard(repeatSource.cardId).name : "効果"
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceLabel}：${getCard(cardId).name}の効果をもう1度発揮しますか？`,
                candidates: [],
                options: MAGIC_REPEAT_OPTIONS,
                optional: false,
                magicRepeat: {
                    casterPid: owner,
                    cardId,
                    timing,
                    targetInstanceId,
                    ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}),
                    sourceInstanceId: repeatSource.instanceId,
                    ...(repeatSource.cardId ? { sourceCardId: repeatSource.cardId } : {}),
                    paidCost,
                    ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                    ...(fromHand === true ? { fromHand: true as const } : {}), ...(taxFrom !== undefined ? { taxFrom } : {}),
                    triggers,
                    ...(hitCardId !== undefined ? { hitCardId } : {}),
                    ...(magicEntries !== undefined ? { magicEntries } : {}),
                    ...(presentedHand !== undefined ? { presentedHand } : {}),
                    ...(presentedOppSoulCoreHand !== undefined ? { presentedOppSoulCoreHand } : {}),
                },
                action: { type: "noop" },
                selfInstanceId: repeatSource.instanceId || null,
            })
            return
        }
        consumeMagicRepeatGrant(state, repeatSource)
        log(state, `${getCard(cardId).name}の効果をもう1度発揮する。`)
        const run2 = runMagicActions(state, owner, cardId, timing, targetInstanceId, hitCardId, undefined, eventTargetInstanceId, paidWithSoulCore, magicEntries, soulCoreTrashed, fromHand, taxFrom)
        if (state.pendingChoice) {
            pushMagicAfterEffects(state, owner, cardId, timing, targetInstanceId, paidCost, null, triggers, hitCardId, eventTargetInstanceId, paidWithSoulCore, magicEntries, run2.presentedHand, run2.bodySuspended ? run2.effectId : undefined, soulCoreTrashed || run2.soulCoreTrashed, run2.presentedOppSoulCoreHand, fromHand, taxFrom)
            return
        }
        presentedHand = run2.presentedHand
        presentedOppSoulCoreHand = run2.presentedOppSoulCoreHand
    }
    runMagicUsedTriggers(state, owner, getCard(cardId), triggers, presentedHand, soulCoreTrashed, presentedOppSoulCoreHand, fromHand)
}

// 使用者pidのフィールドにある、kind:"magicRepeatGrant" の有効な発生源を返す（BS07大天使イスフィール）。
// 期間つきの magicRepeat（G51-22・BS51-10thX02-4）も同じ入口で拾う（2体・他再使用と重なっても合計2回。Q8161）。
// **消費（oncePerBattle の記録）はここでは行わない**：再発揮は「もう1度発揮**できる**」＝任意で、
// 発揮しないことを選んだときは枠を使っていないので残す（2026-08-15 ユーザー確認）。
// 消費は実際に2周目を走らせる直前に consumeMagicRepeatGrant で行う
// （無償化側とは消費点が違うのでリストを分けている＝BattleState のコメント参照）
export function findMagicRepeatGrantSource(state: GameState, pid: PlayerId, cardId: string): RepeatSource | null {
    const player = state.players[pid]
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "magicRepeatGrant") continue
            const host =
                effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                    ? hostsForWhileCombined(player, source, effect.whileCombined)[0]
                    : undefined
            if (!entryActive(state, pid, source, effect, level, host)) continue
            if (effect.phaseTurn !== undefined) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
                if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
            }
            if (effect.condition === "selfInBattle") {
                if (!isSelfInBattle(state, source.instanceId)) continue
            } else if (effect.condition !== undefined) {
                if (matchingGrandwalkers(state, pid, effect.condition.grandwalkers, host ?? source).length === 0) continue
            }
            if (effect.pick !== undefined && !matchesPick(cardId, effect.pick, undefined, source.cardId, state, pid)) continue
            if (effect.oncePerBattle) {
                if (!state.battle) continue // バトル外では消費を記録できないので成立させない
                if ((state.battle.oncePerBattleMagicRepeatUsed ?? []).includes(source.instanceId)) continue
            }
            noteCoverage(effect, "magicRepeatGrant")
            return source
        }
    }
    // 【魔光芒】：発生源が見つからないときだけ、バトル中のアタッカー自身を発生源にする
    // （「このスピリットのアタック時」＝pid側のアタッカーである間だけ。ブロッカー側では発揮しない）
    if (state.battle) {
        for (const atkId of attackingIds(state)) {
            const attacker = findBattler(state.players[pid], atkId)
            if (attacker && hasKeywordAtLevel(state, pid, attacker, "makobo")) return attacker
        }
    }
    // G51-22（BS51-10thX02-4）：期間つき記録（このターンの間、自分のマジックの効果発揮後、その効果をもう1度だけ発揮できる）
    for (const r of timedRecordsFor(state, pid)) {
        if (r.content.some((c) => c.type === "magicRepeat")) {
            return { instanceId: r.sourceInstanceId ?? "", cardId: r.sourceCardId ?? "" }
        }
    }
    return null
}

// 上で見つけた発生源を「このバトルで使い切った」として記録する（oncePerBattle のときだけ）
export function consumeMagicRepeatGrant(state: GameState, source: RepeatSource): void {
    if (!source.cardId || !source.instanceId) return
    const oncePerBattle = getCard(source.cardId).effects.some(
        (e) => e.kind === "magicRepeatGrant" && e.oncePerBattle,
    )
    if (!oncePerBattle || !state.battle) return
    const used = (state.battle.oncePerBattleMagicRepeatUsed ??= [])
    if (!used.includes(source.instanceId)) used.push(source.instanceId)
}

// 再発揮の確認の選択肢。**この並び順に GameEngine.doResolveChoice が依存する**（0=発揮する / 1=しない）
export const MAGIC_REPEAT_OPTIONS = ["もう1度発揮する", "発揮しない"]

// pendingChoice（再発揮の確認）の後処理。GameEngine.doResolveChoice から呼ぶ
export function applyMagicRepeatChoice(
    state: GameState,
    info: NonNullable<PendingChoice["magicRepeat"]>,
    again: boolean,
): void {
    const card = getCard(info.cardId)
    let presentedHand = info.presentedHand
    let presentedOppSoulCoreHand = info.presentedOppSoulCoreHand
    if (again) {
        const source = findInstanceAnywhere(state, info.sourceInstanceId)
        if (source) consumeMagicRepeatGrant(state, source)
        log(state, `${card.name}の効果をもう1度発揮する。`)
        const run2 = runMagicActions(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.hitCardId, undefined, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, info.soulCoreTrashed, info.fromHand, info.taxFrom)
        if (state.pendingChoice) {
            pushMagicAfterEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, null, info.triggers, info.hitCardId, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, run2.presentedHand, run2.bodySuspended ? run2.effectId : undefined, info.soulCoreTrashed || run2.soulCoreTrashed, run2.presentedOppSoulCoreHand, info.fromHand, info.taxFrom)
            return
        }
        if (state.winner) return
        presentedHand = run2.presentedHand
        presentedOppSoulCoreHand = run2.presentedOppSoulCoreHand
    } else {
        log(state, `${card.name}の効果をもう1度は発揮しなかった。`)
    }
    runMagicUsedTriggers(state, info.casterPid, card, info.triggers, presentedHand, info.soulCoreTrashed, presentedOppSoulCoreHand, info.fromHand)
}

type MagicEntry = Extract<EffectDef, { kind: "magic" }>

// 効果文の条件（condition）だけの失敗理由。「使用」ではない発揮（BS29-062-3）でも効果文の条件は
// 掛かるが、使用条件（useCondition）・ターンに1回（oncePerTurnByName）は掛からない
// （2026-12-09 ユーザー確認・#901。Q20479 と同じ線）
export function magicEffectConditionFailure(state: GameState, owner: PlayerId, effect: MagicEntry): string | null {
    return effect.condition ? magicConditionFailure(state, owner, effect.condition) : null
}

// エントリを発揮しないか（使用条件・解決時の条件・ターンに1回）。発揮しないときはログを出す。ターンに1回は発揮する時点で使ったことにする
function magicEntryBlocked(state: GameState, owner: PlayerId, card: CardData, effect: MagicEntry): boolean {
    // 使用条件（手札以外から使う経路もあるので、解決の時点でも見る）と、解決時の条件
    const failure = (effect.useCondition ? magicConditionFailure(state, owner, effect.useCondition) : null) ?? magicEffectConditionFailure(state, owner, effect)
    if (failure) {
        log(state, `${card.name}：${failure}ため発動しなかった。`)
        return true
    }
    // 「(この効果はターンに1回しか使えない)」＝使用者ごと・カード名ごとにそのターン1回だけ発揮する。
    // 判定はエントリ単位（同じカードの他の timing のエントリには影響させない）。
    // 2枚目は使用自体はできる（コストは払う）が、このエントリの効果だけが発揮されない（BS03-133 ハイエリクサー）
    if (effect.oncePerTurn) {
        if (isOnceNameUsed(state, owner, card.cardId, effect.id)) {
            log(state, `${card.name}：この効果はターンに1回しか使えないため、発揮されなかった。`)
            return true
        }
        markOnceNameUsed(state, owner, card.cardId, effect.id)
    }
    return false
}

// self が null（マジック）のため、装甲・マジック効果耐性判定用のカード色／種別／カードIDを明示的に渡す
// （sourceCardId: lendSelfThisTurnが仮想発生源を作るのに使う。TURN_EFFECT_SOURCES.md §3.3）。
// 色は magicEffectiveColors を通す（BS15-015吸血令嬢エサルフリーダ Lv1-3。BS15_PLAN.md §7.3）
// actionOverride＝【分散】で書き換えた action（省略時はエントリの action をそのまま使う）
// eventTargetInstanceId＝【トリガーカウンター】の出来事の主語。targetInstanceId には混ぜず、
// withEventTarget が timedEffect target:"event" へだけ印付けする（targetInstanceId は
// destroy 等の「既に選ばれた対象」として読まれるため、主語をそちらへ渡してはいけない）
function runMagicEntryAction(state: GameState, owner: PlayerId, card: CardData, effect: MagicEntry, targetInstanceId?: string, hitCardId?: string, actionOverride?: EffectAction, eventTargetInstanceId?: string, paidWithSoulCore?: boolean, onSoulCoreTrashed?: (pid: PlayerId) => void): void {
    const magicUseId = [...(state.magicsInUse ?? [])].reverse().find((e) => e.pid === owner && e.cardId === card.cardId && e.dest === undefined)?.id
    const body = bindMagicUseId(actionOverride ?? effect.action, magicUseId)
    state.resumeEffectDefId = effect.id // body は写しを作り直していて、カードのどの効果かを引けない
    resolveAction(state, owner, null, withMagicSlot(markPayConfirmed(withCounterHitCost(withEventTarget(body, eventTargetInstanceId), hitCardId === undefined ? undefined : getCard(hitCardId).cost, hitCardId)), effect.timing), targetInstanceId, magicEffectiveColors(state, owner, card), "magic", undefined, undefined, card.cardId, undefined, undefined, undefined, undefined, paidWithSoulCore, undefined, undefined, undefined, onSoulCoreTrashed)
}

// 選択待ちで止まったマジックの、残りのエントリ1つ（runMagicActions が積む内部専用）
export const resumeMagicEntryHandler: ActionHandler<"resumeMagicEntry"> = (ctx, action) => {
    const { state, owner } = ctx
    const card = getCard(action.cardId)
    const effect = action.magicEntry ?? magicEffectsOf(card, state, owner).find((e) => e.id === action.effectId)
    if (!effect || magicEntryBlocked(state, owner, card, effect)) return
    // 【分散】の値は再開時点のバトルで判定し直す（エントリの解決直前に掛ける作法と同じ）
    const entryAction = action.isUse === true && effect.keyword !== "rensa" ? applyBunsan(state, owner, effect.action, action.paidWithSoulCore) : effect.action
    runMagicEntryAction(state, owner, card, effect, undefined, action.hitCardId, entryAction, action.eventTargetInstanceId, action.paidWithSoulCore, ctx.notifySoulCoreTrashed)
}

function settleMagicBodyDerived(state: GameState, owner: PlayerId, card: CardData, effectId: string, soulCoreTrashed?: boolean, fromHand?: boolean): { presentedHand?: PresentedHandCard[]; presentedOppSoulCoreHand?: PresentedHandCard[] } {
    if (!state.winner) {
        settleRuleProcessing(state)
    }
    // 派生効果があるときは、派生効果の解決前に手札の該当カードを提示する（Q5582・Q19638・2026-12-14 ユーザー確認）
    const hasDerived = !state.winner && hasDerivedForEffect(state, effectId)
    const presentedHand = hasDerived ? presentMagicUsedHandCards(state, owner, card, fromHand) : undefined
    const presentedOppSoulCoreHand = hasDerived && soulCoreTrashed === true ? presentSoulCoreTrashedHandCards(state, owner) : undefined
    if (state.pendingChoice && !state.winner) {
        pushSettleDerivedAfterSeparation(state, effectId, owner)
    }
    if (!state.pendingChoice) settleDerived(state, effectId, undefined, true)
    return {
        ...(presentedHand !== undefined ? { presentedHand } : {}),
        ...(presentedOppSoulCoreHand !== undefined ? { presentedOppSoulCoreHand } : {}),
    }
}

// マジックの効果エントリを1周ぶん解決する。resolveMagicEffects が1〜2回呼ぶ
// （「マジックの効果を使用したとき」の誘発は呼び出し側が最後に1回だけ発火させる）
export function runMagicActions(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter",
    targetInstanceId?: string,
    hitCardId?: string,
    isUse?: boolean,
    eventTargetInstanceId?: string,
    paidWithSoulCore?: boolean,
    magicEntries?: MagicEntryDef[],
    soulCoreTrashed?: boolean,
    fromHand?: boolean,
    taxFrom?: UseFrom, // 手元からの使用の場所（省略時は fromHand が true なら手札）
    flashTimingUse = false,
): { effectId: string; bodySuspended: boolean; presentedHand?: PresentedHandCard[]; soulCoreTrashed?: boolean; presentedOppSoulCoreHand?: PresentedHandCard[] } {
    const card = getCard(cardId)
    const useTax: UseFrom | undefined = taxFrom ?? (fromHand ? FROM_HAND : undefined)
    const matches = (effect: MagicEntry): boolean => effect.timing === timing
    // 捕捉済みの一覧が渡されたら場を見直さず、その一覧だけを解決する
    // （BS32-X05-1。使った時点の効果で最後まで解決し、選ばなかった側は発揮しない）
    const effects = magicEntries !== undefined ? magicEntries : magicEffectsOf(card, state, owner)
    // 税を課されているときは、同じタイミングの効果をまとめて1回だけ払わせるため、集めてから解決する
    const taxed = hasEffectTax(state, owner, "magic", { from: useTax, flashTimingUse })
    const collected: EffectAction[] = []
    // エントリは別々に解決するが、1枚のマジックの効果は1つ。破壊・戻すの派生は、全エントリを解決し終えてから解決する
    const effectId = randomId()
    const prevHold = state.holdDerivedFor
    state.holdDerivedFor = effectId
    let ownerSoulTrashed = soulCoreTrashed === true
    const onSoulTrashed = (p: PlayerId) => {
        if (p === owner) ownerSoulTrashed = true
    }
    try {
    for (let i = 0; i < effects.length; i++) {
        const effect = effects[i]
        if (!effect || !matches(effect)) continue
        if (magicEntryBlocked(state, owner, card, effect)) continue
        // 【分散】：使用のときだけ、エントリの解決直前に今のバトルで値を判定して action を書き換える。
        // 【連鎖】の節には発揮しない（Q909）
        const entryAction = isUse === true && effect.keyword !== "rensa" ? applyBunsan(state, owner, effect.action, paidWithSoulCore) : effect.action
        if (taxed) {
            // 税の後も出来事の主語は withEventTarget で運ぶ（targetInstanceId には混ぜない）。
            // withCounterHitCost は従来どおりここでは掛けない（税経路の既存の作法）
            const magicUseId = [...(state.magicsInUse ?? [])].reverse().find((e) => e.pid === owner && e.cardId === card.cardId && e.dest === undefined)?.id
            collected.push(markPayConfirmed(withEventTarget(bindMagicUseId(entryAction, magicUseId), eventTargetInstanceId)))
            continue
        }
        state.resumeEffectId = effectId
        runMagicEntryAction(state, owner, card, effect, targetInstanceId, hitCardId, entryAction, eventTargetInstanceId, paidWithSoulCore, onSoulTrashed)
        delete state.resumeEffectId
        if (state.pendingChoice) {
            // 残りのエントリは、解決時の条件・ターンに1回・色と種別の受け渡しも含めて、エントリごとに解決し直す
            // （以前は中身のアクションだけを積んでいて、2つ目の「〜とき」が再開で素通りしていた。BS13-080）
            const remaining = effects.slice(i + 1).filter(matches)
            pushResumeFrames(
                state,
                // actorPid：割り込んだ確認（相手のバースト宣言など）に答えた側ではなく、使用者の効果として残りを解決する（#1590）
                remaining.map((e) => ({ kind: "action" as const, selfInstanceId: null, actorPid: owner, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), action: { type: "resumeMagicEntry" as const, cardId, effectId: e.id, ...(magicEntries !== undefined ? { magicEntry: e } : {}), ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(hitCardId !== undefined ? { hitCardId } : {}), ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}), ...(isUse === true ? { isUse: true as const } : {}) }, effectId })),
            )
            return { effectId, bodySuspended: true, ...(ownerSoulTrashed ? { soulCoreTrashed: true } : {}) }
        }
    }
    if (collected.length > 0) {
        // 1つなら sequence で包まない：sequence は子へ対象（targetInstanceId）を渡さないので、対象つきマジックの対象が税の後で失われる
        state.resumeEffectId = effectId
        resolveAction(state, owner, null, withMagicSlot(withEffectTax(state, owner, "magic", cardId, collected.length === 1 ? collected[0]! : { type: "sequence", actions: collected }, { from: useTax, flashTimingUse }), timing), targetInstanceId, magicEffectiveColors(state, owner, card), "magic", undefined, undefined, card.cardId, undefined, undefined, undefined, undefined, paidWithSoulCore, undefined, undefined, undefined, onSoulTrashed)
        delete state.resumeEffectId
        if (state.pendingChoice) return { effectId, bodySuspended: true, ...(ownerSoulTrashed ? { soulCoreTrashed: true } : {}) }
    }
    } finally {
        if (prevHold !== undefined) state.holdDerivedFor = prevHold
        else delete state.holdDerivedFor
    }
    if (!state.pendingChoice && !hasPendingFramesOfEffect(state, effectId)) {
        const settled = settleMagicBodyDerived(state, owner, card, effectId, ownerSoulTrashed, fromHand)
        return { effectId, bodySuspended: false, ...settled, ...(ownerSoulTrashed ? { soulCoreTrashed: true } : {}) }
    }
    return { effectId, bodySuspended: false, ...(ownerSoulTrashed ? { soulCoreTrashed: true } : {}) }
}

// このフラッシュタイミングで相手が直前に使用したマジックの効果を、自分が使用したものとして
// もう一度だけ発揮する（BS08マジックミラー）。[マジックミラー]自身は対象にできない
export const magicMirrorRepeatHandler: ActionHandler<"magicMirrorRepeat"> = (ctx, _action) => {
    const { state, owner, sourceName } = ctx
        const last = state.lastMagicCast
        if (!last || last.pid === owner) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        const lastCard = getCard(last.cardId)
        if (lastCard.name === "マジックミラー") {
            log(state, `${sourceName}：[マジックミラー]自身は対象にできない。`)
            return
        }
        if (flashEffectDenied(state, owner, last.timing)) {
            log(state, `${sourceName}：${flashUseDenial(state, owner)}。`)
            return
        }
        log(state, `${sourceName}：${lastCard.name}の効果をもう一度発揮する。`)
        state.lastMagicCast = {
            pid: owner,
            cardId: last.cardId,
            timing: last.timing,
            ...(last.targetInstanceId !== undefined ? { targetInstanceId: last.targetInstanceId } : {}),
        }
        // 使用者は「コストを支払って」いない＝BS11-X05のpaidCostOnlyから連鎖しない
        resolveMagic(state, owner, last.cardId, last.timing, last.targetInstanceId, false)
}
