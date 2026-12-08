// マジック効果の解決と再発揮の付与
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardData, CardInstance, PendingChoice, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { MagicUsedDecision } from "../../types/choice"
import { currentLevel, findInstanceAnywhere, findSpirit, findBattler, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { isSelfInBattle, magicEffectiveColors } from "../../../../shared/cost"
import { magicConditionFailure } from "../../../../shared/magicCondition"
import { effectSources } from "../../../../shared/rules"
import { resolveAction } from "../EffectModules"
import { hasPendingFramesOfEffect, pushSettleDerivedAfterSeparation, settleDerived } from "../derivedSettle"
import { separateBravesLostCondition, separateBravesOverLimit } from "../braveConditionGate"
import { markPayConfirmed } from "../actions/pay"
import { decideMagicUsedTriggers, runMagicUsedTriggers } from "./usedTriggers"
import type { ActionHandler } from "../actions/types"
import { resolveMagic } from "./cast"
import { hasKeywordAtLevel } from "../keywords/kobo"
import { hasEffectTax, withEffectTax } from "../effectTax"
import { isOnceNameUsed, markOnceNameUsed } from "../oncePerTurn"
import { randomId } from "../../../../shared/randomId"
import { withCounterHitCost } from "../counterHitCost"

// マジックの効果本体の解決。resolveMagic から（無効化されなかったときに）呼ぶ。
// usedMagicCardIds への記録と emitEvent は resolveMagic 側で済ませてあるので、ここでは行わない
export function resolveMagicEffects(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter",
    targetInstanceId?: string,
    paidCost = true,
    // コストを払った時点で決めた「マジック使用時」の誘発。省略時（コストの無い経路）はここで決める
    triggers: MagicUsedDecision = decideMagicUsedTriggers(state, owner, getCard(cardId), timing === "triggerCounter" ? "flash" : timing, paidCost),
    hitCardId?: string,
): void {
    // BS07大天使イスフィール：使用者のフィールドに magicRepeatGrant が有効な発生源があれば、
    // 効果の並びをもう1周する。判定は1周目を始める前に固定する（1周目の結果で発生源が場を離れても
    // 「発揮後にもう1度」は約束どおり行う）
    const repeatSource = findMagicRepeatGrantSource(state, owner)
    runMagicActions(state, owner, cardId, timing, targetInstanceId, hitCardId)
    // 選択待ちで中断したら、残りのエントリ（runMagicActions が積んだ）の後に再発揮の確認と誘発を積む。
    // 積まないと選択のあるマジックで「マジックを使用したとき」が発火しなかった（BS09-X39 の報告。2026-11-11）
    if (state.pendingChoice) {
        pushMagicAfterEffects(state, owner, cardId, timing, targetInstanceId, paidCost, repeatSource, triggers, hitCardId)
        return
    }
    finishMagicEffects(state, owner, cardId, timing, targetInstanceId, paidCost, repeatSource, triggers, hitCardId)
}

function pushMagicAfterEffects(state: GameState, owner: PlayerId, cardId: string, timing: "main" | "flash" | "triggerCounter", targetInstanceId: string | undefined, paidCost: boolean, repeatSource: CardInstance | null, triggers: MagicUsedDecision, hitCardId?: string): void {
    pushResumeFrames(state, [
        {
            kind: "action",
            selfInstanceId: null,
            actorPid: owner,
            action: { type: "resumeMagicAfterEffects", cardId, timing, paidCost, triggers, ...(hitCardId !== undefined ? { hitCardId } : {}), ...(targetInstanceId !== undefined ? { targetInstanceId } : {}), ...(repeatSource ? { repeatSourceId: repeatSource.instanceId } : {}) },
        },
    ])
}

export const resumeMagicAfterEffectsHandler: ActionHandler<"resumeMagicAfterEffects"> = (ctx, action) => {
    const repeatSource = action.repeatSourceId !== undefined ? (findInstanceAnywhere(ctx.state, action.repeatSourceId) ?? null) : null
    finishMagicEffects(ctx.state, ctx.owner, action.cardId, action.timing, action.targetInstanceId, action.paidCost, repeatSource, action.triggers, action.hitCardId)
}

function finishMagicEffects(state: GameState, owner: PlayerId, cardId: string, timing: "main" | "flash" | "triggerCounter", targetInstanceId: string | undefined, paidCost: boolean, repeatSource: CardInstance | null, triggers: MagicUsedDecision, hitCardId?: string): void {
    if (repeatSource && !state.winner) {
        // 「もう1度だけ発揮**できる**」＝任意なので、1周目が解決しきってから聞く（2026-08-15 ユーザー確認）。
        // 非対話（テスト・自動解決）では従来どおり自動で2周目を走らせる
        if (state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${getCard(repeatSource.cardId).name}：${getCard(cardId).name}の効果をもう1度発揮しますか？`,
                candidates: [],
                options: MAGIC_REPEAT_OPTIONS,
                optional: true,
                magicRepeat: {
                    casterPid: owner,
                    cardId,
                    timing,
                    targetInstanceId,
                    sourceInstanceId: repeatSource.instanceId,
                    paidCost,
                    triggers,
                    ...(hitCardId !== undefined ? { hitCardId } : {}),
                },
                action: { type: "noop" },
                selfInstanceId: repeatSource.instanceId,
            })
            return
        }
        consumeMagicRepeatGrant(state, repeatSource)
        log(state, `${getCard(cardId).name}の効果をもう1度発揮する。`)
        runMagicActions(state, owner, cardId, timing, targetInstanceId, hitCardId)
        if (state.pendingChoice) {
            pushMagicAfterEffects(state, owner, cardId, timing, targetInstanceId, paidCost, null, triggers, hitCardId)
            return
        }
    }
    runMagicUsedTriggers(state, owner, getCard(cardId), triggers)
}

// 使用者pidのフィールドにある、kind:"magicRepeatGrant" の有効な発生源を返す（BS07大天使イスフィール）。
// **消費（oncePerBattle の記録）はここでは行わない**：再発揮は「もう1度発揮**できる**」＝任意で、
// 発揮しないことを選んだときは枠を使っていないので残す（2026-08-15 ユーザー確認）。
// 消費は実際に2周目を走らせる直前に consumeMagicRepeatGrant で行う
// （無償化側とは消費点が違うのでリストを分けている＝BattleState のコメント参照）
export function findMagicRepeatGrantSource(state: GameState, pid: PlayerId): CardInstance | null {
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "magicRepeatGrant") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.condition === "selfInBattle" && !isSelfInBattle(state, source.instanceId)) continue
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
        const attacker = findBattler(state.players[pid], state.battle.attackerInstanceId)
        if (attacker && hasKeywordAtLevel(state, pid, attacker, "makobo")) return attacker
    }
    return null
}

// 上で見つけた発生源を「このバトルで使い切った」として記録する（oncePerBattle のときだけ）
export function consumeMagicRepeatGrant(state: GameState, source: CardInstance): void {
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
    if (again) {
        const source = findInstanceAnywhere(state, info.sourceInstanceId)
        if (source) consumeMagicRepeatGrant(state, source)
        log(state, `${card.name}の効果をもう1度発揮する。`)
        runMagicActions(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.hitCardId)
        if (state.pendingChoice) {
            pushMagicAfterEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, null, info.triggers, info.hitCardId)
            return
        }
        if (state.winner) return
    } else {
        log(state, `${card.name}の効果をもう1度は発揮しなかった。`)
    }
    runMagicUsedTriggers(state, info.casterPid, card, info.triggers)
}

type MagicEntry = Extract<EffectDef, { kind: "magic" }>

// エントリを発揮しないか（使用条件・解決時の条件・ターンに1回）。発揮しないときはログを出す。ターンに1回は発揮する時点で使ったことにする
function magicEntryBlocked(state: GameState, owner: PlayerId, card: CardData, effect: MagicEntry): boolean {
    // 使用条件（手札以外から使う経路もあるので、解決の時点でも見る）と、解決時の条件
    const failure = [effect.useCondition, effect.condition].map((c) => (c ? magicConditionFailure(state, owner, c) : null)).find((f) => f !== null)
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
function runMagicEntryAction(state: GameState, owner: PlayerId, card: CardData, effect: MagicEntry, targetInstanceId?: string, hitCardId?: string): void {
    resolveAction(state, owner, null, markPayConfirmed(withCounterHitCost(effect.action, hitCardId === undefined ? undefined : getCard(hitCardId).cost, hitCardId)), targetInstanceId, magicEffectiveColors(state, owner, card), "magic", undefined, undefined, card.cardId)
}

// 選択待ちで止まったマジックの、残りのエントリ1つ（runMagicActions が積む内部専用）
export const resumeMagicEntryHandler: ActionHandler<"resumeMagicEntry"> = (ctx, action) => {
    const { state, owner } = ctx
    const card = getCard(action.cardId)
    const effect = card.effects.find((e): e is MagicEntry => e.kind === "magic" && e.id === action.effectId)
    if (!effect || magicEntryBlocked(state, owner, card, effect)) return
    runMagicEntryAction(state, owner, card, effect, undefined, action.hitCardId)
}

// マジックの効果エントリを1周ぶん解決する。resolveMagicEffects が1〜2回呼ぶ
// （「マジックの効果を使用したとき」の誘発は呼び出し側が最後に1回だけ発火させる）
export function runMagicActions(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter",
    targetInstanceId?: string,
    hitCardId?: string,
): void {
    const card = getCard(cardId)
    const matches = (effect: EffectDef): effect is Extract<EffectDef, { kind: "magic" }> =>
        effect.kind === "magic" && effect.timing === timing
    const effects = card.effects
    // 税を課されているときは、同じタイミングの効果をまとめて1回だけ払わせるため、集めてから解決する
    const taxed = hasEffectTax(state, owner, "magic")
    const collected: EffectAction[] = []
    // エントリは別々に解決するが、1枚のマジックの効果は1つ。破壊・戻すの派生は、全エントリを解決し終えてから解決する
    const effectId = randomId()
    const prevHold = state.holdDerivedFor
    state.holdDerivedFor = effectId
    try {
    for (let i = 0; i < effects.length; i++) {
        const effect = effects[i]
        if (!effect || !matches(effect)) continue
        if (magicEntryBlocked(state, owner, card, effect)) continue
        if (taxed) {
            collected.push(markPayConfirmed(effect.action))
            continue
        }
        state.resumeEffectId = effectId
        runMagicEntryAction(state, owner, card, effect, targetInstanceId, hitCardId)
        delete state.resumeEffectId
        if (state.pendingChoice) {
            // 残りのエントリは、解決時の条件・ターンに1回・色と種別の受け渡しも含めて、エントリごとに解決し直す
            // （以前は中身のアクションだけを積んでいて、2つ目の「〜とき」が再開で素通りしていた。BS13-080）
            const remaining = effects.slice(i + 1).filter(matches)
            pushResumeFrames(
                state,
                remaining.map((e) => ({ kind: "action" as const, selfInstanceId: null, action: { type: "resumeMagicEntry" as const, cardId, effectId: e.id, ...(hitCardId !== undefined ? { hitCardId } : {}) }, effectId })),
            )
            return
        }
    }
    if (collected.length > 0) {
        // 1つなら sequence で包まない：sequence は子へ対象（targetInstanceId）を渡さないので、対象つきマジックの対象が税の後で失われる
        resolveAction(state, owner, null, withEffectTax(state, owner, "magic", cardId, collected.length === 1 ? collected[0]! : { type: "sequence", actions: collected }), targetInstanceId, magicEffectiveColors(state, owner, card), "magic", undefined, undefined, card.cardId)
        if (state.pendingChoice) return
    }
    } finally {
        if (prevHold !== undefined) state.holdDerivedFor = prevHold
        else delete state.holdDerivedFor
    }
    if (!state.pendingChoice && !hasPendingFramesOfEffect(state, effectId)) {
        // マジックの効果を解決し終えた後・誘発の前に分離する（#885。resolveAction の出口と同じ時点）。
        // 効果の中で使うマジックは外側の効果が終わっていないので、currentEffectSource が残っている間は見送り、
        // 外側の効果の出口でまとめて行う。選択待ちで止まっている間は、再開したエントリの出口が受け持つ。
        // 税ありの経路は resolveAction の中で新しい effectId が発行され、その出口で分離・settleDerived が
        // 済んでいるため、ここは二重実行にならない（分離は条件を満たしたものが無ければ何もしない）
        if (state.currentEffectSource === undefined && !state.winner) {
            separateBravesLostCondition(state)
            separateBravesOverLimit(state)
        }
        // 分離の確認が立ってここで settleDerived が見送られる場合、答えの後に派生を
        // 「マジックを使用したとき」の誘発より先に解決するため、フレームとして積む
        // （PR #886 レビュー指摘。resolveAction の出口と同じ形。効果の中で使うマジックは
        // currentEffectSource が残っているのでここでは積まず、外側の出口が受け持つ）。
        // 外側の if でブロック入口の pendingChoice が無いことを確認済みのため、ここで立って
        // いる選択は分離呼び出しが立てたものに限る。resolveAction の出口のような直前の選択
        // との比較は不要
        if (state.currentEffectSource === undefined && state.pendingChoice && !state.winner) {
            pushSettleDerivedAfterSeparation(state, effectId, owner)
        }
        // 分離の確認が立ったら、誘発はその答えの後に回す（resolveAction の出口と同じ）
        // 効果の外で使うマジックのときだけ、確定の直後の分離も行う（separateAfterCommit）。
        // 効果の中で使うマジックは外側の効果が終わっていないので立てず、外側の出口でまとめて行う
        if (!state.pendingChoice) settleDerived(state, effectId, undefined, state.currentEffectSource === undefined)
    }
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
