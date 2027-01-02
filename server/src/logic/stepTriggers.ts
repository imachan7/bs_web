// ステップの開始・終了、バトルに勝ったとき、BP が達したときの誘発
import { matchingGrandwalkers, nexusInstances } from "../../../shared/rules/grandwalker"
import type { CollectedTrigger } from "./blockDeclared"
import { emitReservedNotice } from "./effectNotice"
import { levelStillMet } from "./levelRecheck"
import { noteCoverage } from "../../../shared/coverage"
import { entryActive } from "../../../shared/rules/effectStop"
import { markPays, unpayablePayReason } from "./actions/pay"
import type { CardData, CardInstance, EffectAction, EffectDef, EffectPay, GameState, KourinMode, Phase, PlayerId, ResumeFrame } from "../type"
import { currentLevel, getCard, log, opponentOf, resolveInOrder, withWaitingEvent } from "./GameState"
import { isWaiting, waitingEventFor } from "../../../shared/rules/waiting"
import { instKind, effectiveBp, effectSources, fieldCandidates, handCardBanned, hostsForWhileCombined, instColors, matchesTarget, nexusEffectsStopped, instHasColor, instIsVanilla, isVirtualSource, selfHostOf, selfHostsOf, cardNameContains, cardNameIs, matchesFamilyFilter, spiritHasKeyword, instIsCombined, ownFieldOnlyColor, checkAuraCondition, isTrashReturnAtStep, tegamotoCardsBanned, trashCardEffectsDisabled, zoneSpiritEffectsDisabled, battlers, battlePartnerMatchesKinds, braveHostKindMatches } from "../../../shared/rules"
import { summonDenial } from "./summonGate"
import { isEffectPayPaid } from "../../../shared/rules/effectPay"
import { unknownCondition } from "../../../shared/unknownCondition"
import { canUseOpponentAttackStartMagic, offerOpponentAttackStartMagic } from "./magic/cast"
import { applyDeclaredBursts, requestActivationConfirm, resolveAction } from "./EffectModules"
import { claimOnce, isOnceNameUsed, isOnceUsed, markOnceUsed, revertOnceUsed } from "./oncePerTurn"
import { soulCoreInZone } from "../../../shared/rules/soulCore"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { moveCardCandidates } from "./actions/moveCardsCandidates"
import { activationPrompt, confirmPromptIfOptional, isStillOnField } from "./triggers"
import { stepConditionMet } from "../../../shared/rules/stepCondition"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { offerKourinStepStart } from "./keywords/kourin"
import { countTrashCards } from "../../../shared/rules/cardPick"
import { wrapKeywordResolved } from "./keywords/keywordResolved"
import { canPayHandSummon, handSummonMinMaintain, mainStepStartFreeMagicItems, resolveHandFreeSummon, resolveHandKourin, resolveMainStepStartFreeMagicAsk } from "./handFreeSummon"
import { opponentEndStepHandKourinItems } from "./summonOnOpponentAction"
import { collectOpponentEndStepRebirths } from "./rebirth"

// バトルの勝者側プレイヤーのフィールド（ネクサス＋スピリット）を走査し、
// kind: "battleWon" かつ role 一致（role:"any"はどちらの役割でも一致）かつレベル条件を満たす効果を実行する
// （ネクサスのバトル結果誘発）。
// resolveAction には self として発生源（ネクサス／スピリット）ではなく、
// 「勝利したスピリット（winnerInst）」を渡す。refresh{target:"self"} 等が「勝ったスピリット」を回復させる
// ような効果文（例: 無限蟲の蟻塚「自分のブロックしたスピリットは回復する」）を、
// 発生源に関係なく素直に表現するための意図的な選択。selfMode:"source" 指定時は逆に
// 発生源インスタンス（ネクサス自身）を self に渡す（深緑の樹海：ネクサス自身にコアを置く）。
// turn:"own" 指定時は winnerPid が turnPlayer のときのみ、vanillaWinnerOnly 指定時は
// 勝利したスピリットがバニラのときのみ発火する。
// 勝敗が決着したら（state.winner が立ったら）残りは打ち切る。
function battleWonConditionMet(
    state: GameState,
    winnerPid: PlayerId,
    sourceInst: CardInstance,
    condition: NonNullable<Extract<EffectDef, { kind: "battleWon" }>["condition"]>,
): boolean {
    if ("count" in condition) return checkAuraCondition(state, winnerPid, condition, sourceInst)
    return ownFieldOnlyColor(state, winnerPid, condition.ownFieldOnlyColor, condition.spiritsOnly)
}

// battleWon の勝者側の絞り込み条件（winner* ほか）。
// 通常経路（stepTriggers.ts）と battleOutcomeTriggers.ts の3経路（perRenjinDestroyedSpirit・perBattleOpponentLeft・onBattleOpponentLeft）の
// 全4経路からここだけを呼ぶ（STAGE4 §3）
export function matchesBattleWinnerCondition(
    state: GameState,
    winnerPid: PlayerId,
    winnerInst: CardInstance,
    sourceInst: CardInstance,
    effect: Extract<EffectDef, { kind: "battleWon" }>,
): boolean {
    if (effect.condition !== undefined && !battleWonConditionMet(state, winnerPid, sourceInst, effect.condition)) return false
    if (effect.firstAttackOfTurn && state.attacksThisTurn !== 1) return false
    if (effect.vanillaWinnerOnly && !instIsVanilla(winnerInst)) return false
    if (effect.winnerName !== undefined && !cardNameIs(winnerInst, effect.winnerName)) return false
    if (effect.winnerNameContains !== undefined && !cardNameContains(winnerInst, effect.winnerNameContains)) return false
    if (effect.winnerFamilyFilter !== undefined && !matchesFamilyFilter(state, winnerPid, winnerInst, effect.winnerFamilyFilter)) return false
    if (effect.winnerMinCores !== undefined && winnerInst.cores < effect.winnerMinCores) return false
    if (effect.winnerIsLentBuffTarget && sourceInst.lentBuffTargetId !== winnerInst.instanceId) return false
    if (effect.winnerIsLentChoiceTarget && sourceInst.lentChoiceInstanceId !== winnerInst.instanceId) return false
    if (effect.winnerKeywordFilter !== undefined) {
        const needs = Array.isArray(effect.winnerKeywordFilter) ? effect.winnerKeywordFilter : [effect.winnerKeywordFilter]
        if (!needs.some((kw) => spiritHasKeyword(state, winnerPid, winnerInst, kw))) return false
    }
    if (effect.winnerExcludeSelf && winnerInst.instanceId === sourceInst.instanceId) return false
    if (effect.winnerCombinedOnly && !instIsCombined(winnerInst)) return false
    if (effect.winnerColorFilter !== undefined && !instHasColor(winnerInst, effect.winnerColorFilter)) return false
    return true
}

export function fireBattleWonTriggers(
    state: GameState,
    winnerPid: PlayerId,
    winnerInst: CardInstance,
    role: "attacker" | "blocker",
    loserInst?: CardInstance, // 敗者。渡されたら種別の既定判定（loserKinds。省略時はスピリットだけ）に使う
    collect?: CollectedTrigger[], // 渡されたら解決せず、同時発揮の1件ずつとして積んで返る（敗者の破壊待機の列。battleOutcomeTriggers.ts）
): void {
    // effectSources：このターンだけの仮想発生源（マジックが貸した継続効果。BS04ニーベルングリング）も含める
    const instances = effectSources(state, winnerPid)
    // ⚠️ **発火するものを先に全部集めてから順に解決する**（2026-08-17。fireStepTriggers と同じ形）。
    // 以前はループの中で直接解決し、選択待ちが立ったら `return` するだけだったため、
    // **同じバトルの残りの誘発が永久に失われていた**（太陽石の神殿を2枚並べると2枚目が発火しない）
    const firing: { inst: CardInstance; effect: Extract<EffectDef, { kind: "battleWon" }> }[] = []
    // uniqueByName（「この効果は重複しない」）の重複確認用。誘発が確定した候補だけを数える
    const noStackSeen = new Set<string>()
    for (const inst of instances) {
        const card = getCard(inst.cardId)
        const level = currentLevel(inst).level
        for (const effect of card.effects) {
            if (effect.kind !== "battleWon") continue
            // perRenjinDestroyedSpirit / perBattleOpponentLeft / onBattleOpponentLeft は別収集（battleOutcomeTriggers.ts）
            if (effect.perRenjinDestroyedSpirit || effect.perBattleOpponentLeft || effect.onBattleOpponentLeft) continue
            if (effect.role !== "any" && effect.role !== role) continue
            // 『このスピリットのバトル時』：発生源自身が勝利したときだけ発火する（BS01要塞龍ギガLv2）。
            // 同名の別個体が場にいても、勝っていない側では発火させない
            // 合体中のブレイヴの『このスピリットの合体アタック時』の「このスピリット」は合体先（ホスト）。ホストが勝ったときを自身の勝利とする（#757・#762・#763）
            if (effect.selfOnly && !selfHostsOf(state.players[winnerPid], inst).some((h) => h.instanceId === winnerInst.instanceId)) continue
            // lentOnly：仮想発生源からのみ有効（実在カードが同じエントリを持っても恒久化させない）
            if (effect.lentOnly && !isVirtualSource(inst)) continue
            if (!entryActive(state, winnerPid, inst, effect, level)) continue
            if (effect.turn === "own" && winnerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && winnerPid === state.turnPlayer) continue
            if (!matchesBattleWinnerCondition(state, winnerPid, winnerInst, inst, effect)) continue
            // 「BPを比べ相手のスピリットだけを破壊したとき」の既定（ULTIMATE_PLAN B1）：
            // 敗者の種別が loserKinds（省略時はスピリットだけ）に合わないときは発揮しない
            if (loserInst !== undefined && !battlePartnerMatchesKinds(loserInst, effect.loserKinds)) {
                continue
            }
            // BS13-050輝竜シャイン・ブレイザー【合体時】：敗北して破壊された側の実効BPがこれ以上のときのみ発火
            // （state.lastBattleDestroyedBpは破壊直前に測った実効BP。GameEngine.resolveBattleが記録する）
            if (effect.loserMinBp !== undefined && state.lastBattleDestroyedBp < effect.loserMinBp) {
                continue
            }
            // BS14-060ティンダロ・ハウンドLv2：破壊された側のコストがこれ以下のときのみ発火
            if (effect.loserCostAtMost !== undefined && state.lastBattleDestroyedCost > effect.loserCostAtMost) {
                continue
            }
            // 「この効果は重複しない」：同じ持ち主の同名の発生源の同じ効果idが、このバトルで既に候補に入っていたら出さない
            if (effect.uniqueByName) {
                const key = `${winnerPid}:${card.name}:${effect.id}`
                if (noStackSeen.has(key)) continue
                noStackSeen.add(key)
            }
            noteCoverage(effect, "battleWon")
            firing.push({ inst, effect })
        }
    }
    const selfOf = (e: (typeof firing)[number]): CardInstance =>
        e.effect.selfMode === "source" ? e.inst : winnerInst
    const handlers: Parameters<typeof resolveInOrder<(typeof firing)[number]>>[2] = {
        // 集めたあとに場を離れた発生源は発火させない（先に解決した効果で破壊されうる）。
        // 仮想発生源はフィールドに実体が無いので在否を見ない
        skip: (e) => (!isVirtualSource(e.inst) && !isStillOnField(state, winnerPid, e.inst.instanceId)) || !levelStillMet(state, { instanceId: e.inst.instanceId, effectId: e.effect.id }),
        resolve: (e) => withWaitingEvent(state, waitingEventFor(true, undefined, state.waitingEvent), () => {
            // 「〜できる」（optional）は実対戦では発動可否を確認する（step / triggered と同じ扱い）
            if (e.effect.optional && state.interactiveTargets) {
                requestActivationConfirm(state, winnerPid, activationPrompt(e.inst), e.effect.action, selfOf(e), undefined, { sourceCardId: e.inst.cardId, sourceInstanceId: e.inst.instanceId })
            } else {
                // self は勝者（ホスト）でも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。#1113）
                resolveAction(state, winnerPid, selfOf(e), e.effect.action, undefined, undefined, undefined, undefined, undefined, e.inst.cardId, undefined, undefined, e.inst.instanceId)
            }
        }),
        frame: (e) => ({
            kind: "action" as const,
            selfInstanceId: selfOf(e).instanceId,
            action: e.effect.action,
            actorPid: winnerPid,
            levelRecheck: { instanceId: e.inst.instanceId, effectId: e.effect.id },
            sourceCardId: e.inst.cardId,
            sourceInstanceId: e.inst.instanceId,
            effectDefId: e.effect.id,
            ...confirmPromptIfOptional(state, e.inst, e.effect.optional),
        }),
        // 同時発揮の解決順はターンプレイヤーが決める（TIMING_CHART.md §0-3）
        askOrder: {
            pid: state.turnPlayer,
            label: (e) => getCard(e.inst.cardId).name,
            // ⚠️ **カード単位**で見る（効果エントリ単位にしない）。同じカードの複数エントリは
            // 「ドロー後、〜する」のようにテキストで順序が決まっているので同時発揮ではなく、
            // 同名カードを2枚並べた場合は順序を入れ替えても結果が同じ（対称）
            key: (e) => e.inst.cardId,
        },
    }
    if (collect !== undefined) {
        for (const e of firing) {
            collect.push({
                // 列には両陣営の効果が並ぶので、持ち主込みにする
                key: `${winnerPid}:${e.inst.cardId}`,
                firedKey: `${e.inst.instanceId}:${e.effect.id}`,
                label: `${state.players[winnerPid].name}の${getCard(e.inst.cardId).name}`,
                frame: handlers.frame(e),
                skip: () => handlers.skip?.(e) === true,
                run: () => handlers.resolve(e),
            })
        }
        return
    }
    resolveInOrder(state, firing, handlers)
}

// ステップ誘発のログに出すステップ名。「どのステップの効果として発動したか」を示す
export const STEP_LABELS: Record<Phase, string> = {
    start: "スタートステップ",
    core: "コアステップ",
    draw: "ドローステップ",
    refresh: "リフレッシュステップ",
    main: "メインステップ",
    attack: "アタックステップ",
    end: "エンドステップ",
}

// 【進化】などキーワード付きのステップ誘発は、解決し終わったことを「【X】したとき」へ知らせる形で包む
function stepActionOf(e: { effect: Extract<EffectDef, { kind: "step" }>; inst: CardInstance }): EffectAction {
    return e.effect.keyword === undefined ? e.effect.action : wrapKeywordResolved(e.effect.action, e.effect.keyword, e.inst.instanceId)
}

// 指定ステップに到達したときの誘発（ネクサス・スピリット共通）を、
// ターンプレイヤー側 → 相手側の順に、各プレイヤー内ではスピリット→ネクサスの順で発火する。
// 1件実行するたびに勝敗をチェックし、決着していれば残りは発火させない。
// refreshedInstanceIds はリフレッシュステップで実際に回復（isRested: true → false）した
// インスタンスの集合（PhaseManagerが渡す）。selfWasRefreshedThisStep 条件の判定に使う（省略可）
// timing は「ステップ開始時（省略時＝"enter"）」と「ステップ終了時（"end"）」の呼び分け。
// データ側の effect.timing が未指定なら "enter" 扱いなので、既存の呼び出しは影響を受けない
export function fireStepTriggers(
    state: GameState,
    step: Phase,
    refreshedInstanceIds?: Set<string>,
    timing: "enter" | "end" = "enter",
    // ドローステップとコアステップは、本体の動き（ドロー／リザーブへのコア置き）の前後で
    // 2回に分けて呼ぶ（PhaseManager が区間を分けている）。
    // "before"＝本体の動き自体を支払いに使う効果（step.beforeStepAction）だけ、"after"＝それ以外。
    // 省略時（他のステップ）は全部発火する
    subStep: "before" | "after" | "all" = "all",
): void {
    const order: PlayerId[] = [
        state.turnPlayer,
        opponentOf(state.turnPlayer),
    ]
    // ⚠️ **発火するものを先に全部集めてから順に解決する**（2026-08-17）。
    // 以前はループの中で直接解決し、選択待ちが立ったら `return` するだけだったため、
    // **同じステップの残りの誘発が永久に失われていた**
    // （灼熱の谷を2枚並べると、1枚目の「手札1枚を破棄」で中断して2枚目が発火しなかった）。
    // 中断したら残りを再開スタックへ積む（fireTrigger と同じ形）。
    // 条件（handNotGreaterThanOpponent など）は**誘発した時点**で判定する
    // self＝効果の「このスピリット」。合体中のブレイヴはホスト（合体スピリット）になる
    const firing: StepFiring[] = []
    // 「この効果は重複しない」（uniqueByName）：同名の発生源の同じ効果idは1つのステップで1回だけ（Q4798。BS25-038-2）
    const noStackSeen = new Set<string>()
    for (const pid of order) {
        const player = state.players[pid]
        const instances = [...battlers(player), ...nexusInstances(player)]
        // フィールドに置いたマジック（CB07-057）・置かれたスピリットから得た仮想発生源（SJ19-02）も発生源
        const lentSources = effectSources(state, pid).filter((inst) => isVirtualSource(inst) || inst.lentSpiritHostId !== undefined || player.field.magics.includes(inst))
        // 合体中のブレイヴの【合体時】ステップ効果・マジックの貸し出しステップ効果（BS44-092 等）も発火させる
        for (const inst of [...instances, ...player.field.combinedBraves, ...lentSources]) {
            const card = getCard(inst.cardId)
            const level = currentLevel(inst).level
            if (nexusEffectsStopped(state, pid, inst)) continue
            // 待機状態のカードは、場を離れることに関係しないステップの誘発を発揮できない（PENDING_STATE.md §3 P4）
            if (isWaiting(inst)) continue
            for (const effect of card.effects) {
                if (effect.kind !== "step") continue
                if (effect.step !== step && effect.step !== "each") continue
                if ((effect.timing ?? "enter") !== timing) continue
                if (subStep === "before" && effect.beforeStepAction !== true) continue
                if (subStep === "after" && effect.beforeStepAction === true) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                // 【合体時】のゲート＋レベル判定（BS10-008 火星神龍アレス・ドラグーン）
                if (!entryActive(state, pid, inst, effect, level)) continue
                // ブレイヴ側の hostKinds（合体先の種別が合うときだけ発揮。triggered と同じ判定。#882）
                if (!braveHostKindMatches(state, pid, inst, effect)) continue
                // 「ターンに1回」（BS10-008：この効果自身が追加のエンドステップを生むため、無いと無限ループになる）
                if (effect.oncePerTurn === true && isOnceUsed(state, pid, inst, effect, "stepUsedTurn")) continue
                if (effect.oncePerGameByName === true && (player.usedOncePerGameNames ?? []).includes(card.name)) continue
                if (effect.condition !== undefined && !stepConditionMet(state, pid, inst, effect.condition, refreshedInstanceIds)) continue
                if (effect.uniqueByName === true) {
                    const key = `${pid}|${card.name}|${effect.id}`
                    if (noStackSeen.has(key)) continue
                    noStackSeen.add(key)
                }
                firing.push({ kind: "field", pid, inst, self: player.field.combinedBraves.includes(inst) ? (hostsForWhileCombined(player, inst, effect.whileCombined)[0] ?? inst) : selfHostOf(player, inst), effect })
            }
        }
    }
    if (step === "start" && timing === "enter") firing.push(...collectTrashReturns(state, "start"), ...collectTegamotoStepSummons(state, "start"), ...collectHandStartStepDiscards(state))
    if (step === "end" && timing === "enter") {
        firing.push(...collectTrashReturns(state, "end"), ...collectTrashSummons(state, "end"), ...collectTegamotoStepSummons(state, "end"), ...collectAtEndStepActions(state), ...opponentEndStepHandKourinItems(state).map((i) => ({ kind: "handKourinEndStep" as const, ...i })))
        // C16B-13（CB16-065(A)）：相手のエンドステップの【合体中】《零転醒》を同じ列へ
        const rebirthItems: CollectedTrigger[] = []
        collectOpponentEndStepRebirths(state, state.turnPlayer, rebirthItems, `endStep:${state.turn}`)
        for (const i of rebirthItems) {
            if (i.frame.kind === "action") firing.push({ kind: "rebirthBundle", pid: i.frame.actorPid ?? opponentOf(state.turnPlayer), action: i.frame.action, selfInstanceId: i.frame.selfInstanceId })
        }
    }
    if (step === "main" && timing === "enter") firing.push(...mainStepStartFreeMagicItems(state).map((i) => ({ kind: "mainStepStartFreeMagic" as const, ...i })))
    if (step === "attack" && timing === "enter") firing.push(...collectTrashReturns(state, "attack"), ...collectTrashSummons(state, "attack"), ...collectTegamotoStepSummons(state, "attack"), ...collectOpponentAttackStartMagics(state))
    if (timing === "enter") firing.push(...collectKourinStepStarts(state, step))
    // ドローステップのドローの前にだけ（Q4763。ドローの後の subStep:"after" には集めない）
    if (step === "draw" && timing === "enter" && subStep === "before") firing.push(...collectHandDrawBonuses(state))
    const restartsAtStart = state.gameRestartCount ?? 0
    resolveInOrder(state, firing, {
        // 集めたあとに場を離れた発生源は発火させない（先に解決した効果で破壊されうる）。ゲームが再開されたら残りはすべて飛ばす
        skip: (e) => (state.gameRestartCount ?? 0) !== restartsAtStart ? true : e.kind === "atEndStep" ? (e.selfInstanceId !== undefined && !isStillOnField(state, e.pid, e.selfInstanceId)) : e.kind === "trashReturn" ? !(state.players[e.pid].trashCards.some((id) => (e.matchByName ? getCard(id).name === getCard(e.cardId).name : id === e.cardId)) || (e.includeFieldMagics === true && state.players[e.pid].field.magics.some((m) => (e.matchByName ? getCard(m.cardId).name === getCard(e.cardId).name : m.cardId === e.cardId)))) : e.kind === "trashSummon" ? (!state.players[e.pid].trashCards.includes(e.cardId) || (e.onceEffectId !== undefined && isOnceNameUsed(state, e.pid, e.cardId, e.onceEffectId))) : e.kind === "tegamotoStepSummon" ? !(e.zone === "hand" ? state.players[e.pid].hand.includes(e.cardId) : state.players[e.pid].tegamoto.includes(e.cardId)) : e.kind === "rebirthBundle" ? false : e.kind === "handDrawBonus" || e.kind === "handStartStepDiscard" || e.kind === "opponentAttackStartMagic" || e.kind === "kourinStepStart" || e.kind === "handKourinEndStep" || e.kind === "mainStepStartFreeMagic" ? !state.players[e.pid].hand.includes(e.cardId) : (!isVirtualSource(e.inst) && (!isStillOnField(state, e.pid, e.inst.instanceId) || !levelStillMet(state, { instanceId: e.inst.instanceId, effectId: e.effect.id }))),
        resolve: (e) => withWaitingEvent(state, undefined, () => {
            if (e.kind === "trashReturn") {
                resolveTrashReturn(state, e)
                return
            }
            if (e.kind === "trashSummon") {
                resolveTrashSummon(state, e)
                return
            }
            if (e.kind === "tegamotoStepSummon") {
                resolveTegamotoStepSummon(state, e)
                return
            }
            if (e.kind === "handDrawBonus") {
                resolveHandDrawBonus(state, e)
                return
            }
            if (e.kind === "handStartStepDiscard") {
                resolveHandStartStepDiscard(state, e)
                return
            }
            if (e.kind === "opponentAttackStartMagic") {
                offerOpponentAttackStartMagic(state, e.pid, e.cardId)
                return
            }
            if (e.kind === "kourinStepStart") {
                offerKourinStepStart(state, e.pid, e.cardId)
                return
            }
            if (e.kind === "handKourinEndStep") {
                resolveHandKourin(state, e.pid, e.cardId, e.effectId, undefined, e.mode)
                return
            }
            if (e.kind === "mainStepStartFreeMagic") {
                resolveMainStepStartFreeMagicAsk(state, e.pid, e.cardId, e.effectId)
                return
            }
            if (e.kind === "rebirthBundle") {
                const selfInst = e.selfInstanceId !== null ? [...battlers(state.players[e.pid]), ...state.players[e.pid].field.combinedBraves].find((x) => x.instanceId === e.selfInstanceId) ?? null : null
                resolveAction(state, e.pid, selfInst, e.action)
                return
            }
            if (e.kind === "atEndStep") {
                const targetInst = e.selfInstanceId !== undefined ? battlers(state.players[e.pid]).find((s) => s.instanceId === e.selfInstanceId) ?? null : null
                if (e.selfInstanceId !== undefined && targetInst === null) return
                log(state, `${state.players[e.pid].name}の${e.sourceCardId ? getCard(e.sourceCardId).name : "効果"}の効果が発動した。（エンドステップ）`)
                emitReservedNotice(state, e.pid, e.sourceCardId, "エンドステップ")
                resolveAction(state, e.pid, targetInst, e.action, undefined, undefined, undefined, undefined, undefined, e.sourceCardId)
                return
            }
            // 「ゲームに1回：同名」の枠を解決の開始時点で取る（同名2枚目が同じステップで集まっていても2枚目は空振り）。
            // 発動確認で断った／払えなかったときは onceRevert で戻すので、使ったことにはならない（CB09-CP03）
            const gameOnceName = e.effect.oncePerGameByName === true ? getCard(e.inst.cardId).name : undefined
            if (gameOnceName !== undefined) {
                const names = state.players[e.pid].usedOncePerGameNames ?? []
                if (names.includes(gameOnceName)) return
                state.players[e.pid].usedOncePerGameNames = [...names, gameOnceName]
            }
            const gameOnceRevert = gameOnceName !== undefined ? { instanceId: e.inst.instanceId, effectId: e.effect.id, oncePerGameName: { pid: e.pid, name: gameOnceName } } : undefined
            // 「ターンに1回」の消費を記録する（BS10-008：発火が確定した時点で記録し、再入で二重発火しない）
            const byName = e.effect.onceScope === "name"
            if (byName) {
                if (!claimOnce(state, e.pid, e.inst, e.effect, "stepUsedTurn")) return
            } else if (e.effect.oncePerTurn === true) {
                markOnceUsed(state, e.pid, e.inst, e.effect, "stepUsedTurn")
            }
            // 動かせるカードが1枚も無いなら、発動の確認も出さない（requireCandidate。BS23-068）
            if (e.effect.optional && e.effect.action.type === "moveCards" && e.effect.action.requireCandidate === true && moveCardCandidates(state, e.pid, opponentOf(e.pid), e.effect.action, undefined, e.inst.cardId).length === 0) return
            const stepAction = stepActionOf(e)
            // 「〜できる」（optional）は実対戦では発動可否を確認する（triggered と同じ扱い）
            if (e.effect.optional && state.interactiveTargets) {
                requestActivationConfirm(state, e.pid, activationPrompt(e.inst), stepAction, e.self, gameOnceRevert ?? (byName ? { instanceId: e.inst.instanceId, effectId: e.effect.id } : undefined), { sourceCardId: e.inst.cardId, sourceInstanceId: e.inst.instanceId })
                return
            }
            // 効果の発生源をログに残す（2026-08-02 UI担当からの指摘）。
            // これが無いと「カードを2枚引いた」等の結果だけが残り、どのカードの効果か分からない。
            // カード名を含めることでUI側のホバー表示も効く
            log(
                state,
                `${state.players[e.pid].name}の${getCard(e.inst.cardId).name}の効果が発動した。（${STEP_LABELS[step]}${timing === "end" ? "終了時" : ""}）`,
            )
            // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
            if (!byName && gameOnceRevert === undefined) {
                resolveAction(state, e.pid, e.self, stepAction, undefined, undefined, undefined, undefined, undefined, e.inst.cardId, undefined, undefined, e.inst.instanceId)
                return
            }
            delete state.effectFizzled
            resolveAction(state, e.pid, e.self, markPays(stepAction, { onceRevert: gameOnceRevert ?? { instanceId: e.inst.instanceId, effectId: e.effect.id } }), undefined, undefined, undefined, undefined, undefined, e.inst.cardId, undefined, undefined, e.inst.instanceId)
            if (state.effectFizzled) {
                revertOnceUsed(state, e.inst, e.effect.id, "stepUsedTurn")
                if (gameOnceName !== undefined && state.players[e.pid].usedOncePerGameNames) {
                    state.players[e.pid].usedOncePerGameNames = state.players[e.pid].usedOncePerGameNames!.filter((n) => n !== gameOnceName)
                }
            }
            delete state.effectFizzled
        }),
        frame: (e) => e.kind === "rebirthBundle" ? ({ kind: "action" as const, selfInstanceId: e.selfInstanceId, action: e.action, actorPid: e.pid, waitingEvent: null }) : e.kind === "trashReturn" ? trashReturnFrame(state, e) : e.kind === "trashSummon" ? trashSummonFrame(state, e) : e.kind === "tegamotoStepSummon" ? tegamotoStepSummonFrame(state, e) : e.kind === "handDrawBonus" ? handDrawBonusFrame(state, e) : e.kind === "handStartStepDiscard" ? handStartStepDiscardFrame(state, e) : e.kind === "opponentAttackStartMagic" ? ({ kind: "opponentAttackStartMagic" as const, pid: e.pid, cardId: e.cardId }) : e.kind === "kourinStepStart" ? ({ kind: "action" as const, selfInstanceId: null, actorPid: e.pid, action: { type: "kourinStepStartInternal" as const, cardId: e.cardId } }) : e.kind === "handKourinEndStep" ? ({ kind: "action" as const, selfInstanceId: null, actorPid: e.pid, action: { type: "resolveHandKourin" as const, pid: e.pid, cardId: e.cardId, effectId: e.effectId, mode: e.mode } }) : e.kind === "mainStepStartFreeMagic" ? ({ kind: "action" as const, selfInstanceId: null, actorPid: e.pid, action: { type: "resolveMainStepStartFreeMagic" as const, pid: e.pid, cardId: e.cardId, effectId: e.effectId } }) : e.kind === "atEndStep" ? ({
            kind: "action" as const,
            selfInstanceId: e.selfInstanceId ?? null,
            action: e.action,
            actorPid: e.pid,
            waitingEvent: null,
            ...(e.sourceCardId !== undefined ? { sourceCardId: e.sourceCardId } : {}),
        }) : ({
            kind: "action" as const,
            selfInstanceId: e.self.instanceId,
            action: e.effect.onceScope === "name" || e.effect.oncePerGameByName === true ? markPays(stepActionOf(e), { onceRevert: { instanceId: e.inst.instanceId, effectId: e.effect.id, ...(e.effect.oncePerGameByName === true ? { oncePerGameName: { pid: e.pid, name: getCard(e.inst.cardId).name } } : {}) } }) : stepActionOf(e),
            actorPid: e.pid,
            waitingEvent: null,
            levelRecheck: { instanceId: e.inst.instanceId, effectId: e.effect.id },
            // 確認の発生源カードはエントリの持ち主（合体中のブレイヴならブレイヴ。self はホスト。#1099）
            sourceCardId: e.inst.cardId,
            sourceInstanceId: e.inst.instanceId,
            ...(e.effect.onceScope === "name" ? { onceClaim: { instanceId: e.inst.instanceId, effectId: e.effect.id } } : {}),
            ...(e.effect.oncePerGameByName === true ? { onceRevert: { instanceId: e.inst.instanceId, effectId: e.effect.id, oncePerGameName: { pid: e.pid, name: getCard(e.inst.cardId).name } } } : {}),
            logText: `${state.players[e.pid].name}の${getCard(e.inst.cardId).name}の効果が発動した。（${STEP_LABELS[step]}${timing === "end" ? "終了時" : ""}）`,
            effectDefId: e.effect.id,
            ...confirmPromptIfOptional(state, e.inst, e.effect.optional),
        }),
        // 同時発揮の解決順はターンプレイヤーが決める（TIMING_CHART.md §0-3）
        askOrder: {
            pid: state.turnPlayer,
            label: (e) => e.kind === "rebirthBundle" ? `${state.players[e.pid].name}の《零転醒》` : e.kind === "trashReturn" || e.kind === "trashSummon" || e.kind === "tegamotoStepSummon" || e.kind === "handDrawBonus" || e.kind === "handStartStepDiscard" || e.kind === "opponentAttackStartMagic" || e.kind === "kourinStepStart" || e.kind === "handKourinEndStep" || e.kind === "mainStepStartFreeMagic" ? `${state.players[e.pid].name}の${getCard(e.cardId).name}` : e.kind === "atEndStep" ? `${state.players[e.pid].name}の${e.sourceCardId ? getCard(e.sourceCardId).name : "効果"}` : `${state.players[e.pid].name}の${getCard(e.inst.cardId).name}`,
            // ⚠️ **カード単位**で見る（同じカードの複数エントリはテキスト順で決まっており同時発揮ではない）。
            // 持ち主が違えば別扱い（自分と相手の同名ネクサスは順序が結果を変えうる）
            key: (e) => e.kind === "rebirthBundle" ? `${e.pid}:rebirthBundle:${e.selfInstanceId ?? ""}` : e.kind === "kourinStepStart" || e.kind === "handKourinEndStep" || e.kind === "mainStepStartFreeMagic" ? `${e.pid}:${e.cardId}:${e.occurrence}` : e.kind === "trashReturn" || e.kind === "trashSummon" || e.kind === "tegamotoStepSummon" || e.kind === "handDrawBonus" || e.kind === "handStartStepDiscard" || e.kind === "opponentAttackStartMagic" ? `${e.pid}:${e.cardId}` : e.kind === "atEndStep" ? `${e.pid}:${e.sourceCardId ?? ""}` : `${e.pid}:${e.inst.cardId}`,
        },
    })
    // ステップの誘発を解決しきったら、次のステップへ進む前に、宣言されたバーストを適用する（効果の中から呼ばれたときは何もしない）
    applyDeclaredBursts(state)
}

// 同時発揮の列の要素。field＝場の誘発、trashReturn＝トラッシュのカードの『自分のエンドステップ』の手札戻し、
// atEndStep＝このターンのエンドステップに解決する記録（BS01-124。発生源が場を離れていても解決する）
type StepFiring =
    | { kind: "field"; pid: PlayerId; inst: CardInstance; self: CardInstance; effect: Extract<EffectDef, { kind: "step" }> }
    | { kind: "trashReturn"; pid: PlayerId; cardId: string; step: "start" | "end" | "attack"; onceEffectId?: string; matchByName?: true; includeFieldMagics?: true; optional?: true; then?: EffectAction; cost?: EffectAction }
    | { kind: "trashSummon"; pid: PlayerId; cardId: string; step: "end" | "attack"; pay: EffectPay; onceEffectId?: string }
    | { kind: "tegamotoStepSummon"; pid: PlayerId; cardId: string; zone: "hand" | "tegamoto"; pay: EffectPay; step: "start" | "attack" | "end" }
    | { kind: "handDrawBonus"; pid: PlayerId; cardId: string }
    | { kind: "handStartStepDiscard"; pid: PlayerId; cardId: string }
    | { kind: "opponentAttackStartMagic"; pid: PlayerId; cardId: string }
    | { kind: "kourinStepStart"; pid: PlayerId; cardId: string; occurrence: number }
    | { kind: "handKourinEndStep"; pid: PlayerId; cardId: string; effectId: string; mode: KourinMode; occurrence: number }
    | { kind: "mainStepStartFreeMagic"; pid: PlayerId; cardId: string; effectId: string; occurrence: number }
    | { kind: "atEndStep"; pid: PlayerId; action: EffectAction; sourceCardId?: string; selfInstanceId?: string }
    | { kind: "rebirthBundle"; pid: PlayerId; action: EffectAction; selfInstanceId: string | null }
type TrashReturn = Extract<StepFiring, { kind: "trashReturn" }>
type TrashSummon = Extract<StepFiring, { kind: "trashSummon" }>
type TegamotoStepSummon = Extract<StepFiring, { kind: "tegamotoStepSummon" }>
type HandDrawBonus = Extract<StepFiring, { kind: "handDrawBonus" }>
type HandStartStepDiscard = Extract<StepFiring, { kind: "handStartStepDiscard" }>

// 記録（GameState.turnEndActions のうち atEndStep の印が付いたもの）をエンドステップの列へ集める。
// 集めたら記録から外す（追加のエンドステップ（BS10-008）で二度解決しないため）
function collectAtEndStepActions(state: GameState): StepFiring[] {
    const records = state.turnEndActions ?? []
    const mine = records.filter((r) => r.atEndStep === true)
    if (mine.length === 0) return []
    state.turnEndActions = records.filter((r) => r.atEndStep !== true)
    return mine.map((r) => ({ kind: "atEndStep" as const, pid: r.ownerPid, action: r.action, ...(r.sourceCardId !== undefined ? { sourceCardId: r.sourceCardId } : {}), ...(r.selfInstanceId !== undefined ? { selfInstanceId: r.selfInstanceId } : {}) }))
}

function trashReturnConditionMet(
    state: GameState,
    pid: PlayerId,
    cond: NonNullable<Extract<EffectDef, { kind: "trashReturnAtStep" }>["condition"]>,
): boolean {
    if ("soulCoreIn" in cond) return soulCoreInZone(state, pid, cond.soulCoreIn)
    if ("ownSpiritMatches" in cond) {
        return fieldCandidates(state.players[pid], cond.ownSpiritMatches).some((s) => matchesTarget(state, pid, s, cond.ownSpiritMatches))
    }
    if ("count" in cond) return countTrashCards(state, pid, cond.count.ownTrashCards) >= cond.atLeast
    if ("grandwalkers" in cond) return matchingGrandwalkers(state, pid, cond.grandwalkers).length > 0
    const _exhaustive: never = cond
    return unknownCondition("trashReturnAtStep", _exhaustive)
}

// ターンプレイヤーの相手の手札から、相手のアタックステップ開始時に使用できるマジックを集める（usableAtOpponentAttackStart。BS35-094-2）
function collectOpponentAttackStartMagics(state: GameState): StepFiring[] {
    const holderPid = opponentOf(state.turnPlayer)
    return state.players[holderPid].hand
        .filter((cardId) => canUseOpponentAttackStartMagic(state, holderPid, cardId))
        .map((cardId) => ({ kind: "opponentAttackStartMagic" as const, pid: holderPid, cardId }))
}

// 両者の手札から、ステップ開始時の《煌臨》（BS43-010。window.timing:"stepStart"）を集める。
// 同じカードが2枚あれば1枚ずつ聞く（occurrence で列の要素を分ける）。
// 重ねられるかどうかは共通判定（kourinCheckCard の stepStart）で見る
function collectKourinStepStarts(state: GameState, step: Phase): StepFiring[] {
    const out: StepFiring[] = []
    for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]) {
        const seen = new Map<string, number>()
        for (const cardId of state.players[pid].hand) {
            const occurrence = seen.get(cardId) ?? 0
            seen.set(cardId, occurrence + 1)
            const effect = getCard(cardId).effects.find((e) => e.kind === "kourin")
            if (!effect || effect.kind !== "kourin") continue
            if (effect.window.timing !== "stepStart" || effect.window.phase !== step) continue
            const checked = kourinCheckCard(state, pid, cardId, { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "stepStart" })
            if (typeof checked === "string") continue
            out.push({ kind: "kourinStepStart", pid, cardId, occurrence })
        }
    }
    return out
}

// ターンプレイヤーのトラッシュから、指定ステップ開始時に手札へ戻るカードを集める（kind:"trashReturnAtStep"）。
// 同じカードは maxCount（無ければ無制限）枚まで（BS13-077 ブリーズライドは1枚まで）。
// oncePerTurnByName はカード名ごとにターン1回（BSC22-123・Q26143）
function collectTrashReturns(state: GameState, step: "start" | "end" | "attack"): TrashReturn[] {
    const out: TrashReturn[] = []
    for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]) {
        const player = state.players[pid]
        const trash = player.trashCards
        const counts = new Map<string, number>()
        const nameSeen = new Set<string>()
        const consider = (cardId: string, fromFieldMagic: boolean): void => {
            if (!isTrashReturnAtStep(cardId, step, pid === state.turnPlayer)) return
            if (!fromFieldMagic && trashCardEffectsDisabled(state, cardId, pid)) return
            const card = getCard(cardId)
            const eff = card.effects.find((x) => x.kind === "trashReturnAtStep" && x.step === step)
            if (eff?.kind !== "trashReturnAtStep") return
            if (fromFieldMagic && eff.includeFieldMagics !== true) return
            if (eff.condition !== undefined && !trashReturnConditionMet(state, pid, eff.condition)) return
            const extra = {
                ...(eff.optional ? { optional: true as const } : {}),
                ...(eff.then !== undefined ? { then: eff.then } : {}),
                ...(eff.cost !== undefined ? { cost: eff.cost } : {}),
                ...(eff.includeFieldMagics ? { includeFieldMagics: true as const } : {}),
            }
            if (eff.oncePerTurnByName === true) {
                if (isOnceNameUsed(state, pid, cardId, eff.id)) return
                if (nameSeen.has(card.name)) return
                nameSeen.add(card.name)
                out.push({ kind: "trashReturn", pid, cardId, step, onceEffectId: eff.id, matchByName: true, ...extra })
                return
            }
            const max = eff.maxCount ?? Infinity
            const n = counts.get(cardId) ?? 0
            if (n >= max) return
            counts.set(cardId, n + 1)
            out.push({ kind: "trashReturn", pid, cardId, step, ...extra })
        }
        for (let i = trash.length - 1; i >= 0; i--) {
            const cardId = trash[i]
            if (cardId !== undefined) consider(cardId, false)
        }
        for (const m of player.field.magics) {
            consider(m.cardId, true)
        }
    }
    return out
}

// 戻す効果の発生源は戻すカード自身（sourceCardId）。手札の増加の禁止・通知は returnTrashCardToHand / trashReturnToHandInternal に任せる。
// then があるときは「手札に戻すことで then」を pay として解決する（A も B も完全に解決できるときだけ発揮可。BS39-073）
function trashReturnAction(e: TrashReturn): EffectAction {
    if (e.then !== undefined) {
        const card = getCard(e.cardId)
        return {
            type: "pay",
            cost: { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: card.name } },
            then: e.then,
        }
    }
    if (e.cost !== undefined) {
        return {
            type: "pay",
            cost: e.cost,
            then: {
                type: "trashReturnToHandInternal",
                cardId: e.cardId,
                ...(e.onceEffectId !== undefined ? { onceEffectId: e.onceEffectId } : {}),
                ...(e.matchByName ? { matchByName: true as const } : {}),
                ...(e.includeFieldMagics ? { includeFieldMagics: true as const } : {}),
            },
        }
    }
    return {
        type: "trashReturnToHandInternal",
        cardId: e.cardId,
        ...(e.onceEffectId !== undefined ? { onceEffectId: e.onceEffectId } : {}),
        ...(e.matchByName ? { matchByName: true as const } : {}),
        ...(e.includeFieldMagics ? { includeFieldMagics: true as const } : {}),
        ...(e.optional ? { ask: true as const } : {}),
    }
}

function resolveTrashReturn(state: GameState, e: TrashReturn): void {
    const card = getCard(e.cardId)
    const effect = card.effects.find((x) => x.kind === "trashReturnAtStep" && x.step === e.step)
    noteCoverage(effect, "trashReturnAtStep")
    const action = trashReturnAction(e)
    if (action.type === "pay" && unpayablePayReason(state, e.pid, action, card, null) !== null) return
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`)
    if (effect !== undefined) state.resumeEffectDefId = effect.id
    resolveAction(state, e.pid, null, action, undefined, card.colors, card.type, undefined, undefined, e.cardId)
}

function trashReturnFrame(state: GameState, e: TrashReturn): ResumeFrame {
    const card = getCard(e.cardId)
    return {
        kind: "action",
        selfInstanceId: null,
        action: trashReturnAction(e),
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`,
    }
}

// トラッシュから、指定ステップ開始時に召喚できるカードを集める（kind:"trashSummonAtStep"）。
// turn:"own" はターンプレイヤーのみ、turn:"both" は両陣営（CB06-065・CB10-016）。
// ステップ開始時点でトラッシュにある枚数ぶん（Q4750：ステップの途中でトラッシュに来たものは集まらない）
function collectTrashSummons(state: GameState, step: "end" | "attack"): StepFiring[] {
    const out: TrashSummon[] = []
    for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]) {
        const nameSeen = new Set<string>()
        for (const cardId of state.players[pid].trashCards) {
            if (cardId === undefined || trashCardEffectsDisabled(state, cardId, pid)) continue
            const card = getCard(cardId)
            const def = card.effects.find((x) => x.kind === "trashSummonAtStep" && x.step === step && (x.turn === "both" || pid === state.turnPlayer))
            if (def?.kind !== "trashSummonAtStep") continue
            if (def.condition !== undefined && !checkAuraCondition(state, pid, def.condition)) continue
            const pay: EffectPay = def.pay ?? "cost"
            if (def.onceScope === "name") {
                if (isOnceNameUsed(state, pid, cardId, def.id)) continue
                if (nameSeen.has(card.name)) continue
            }
            if (summonDenial(state, { pid, cardId, from: "trash", cause: "effect", ...(isEffectPayPaid(pay) ? { paid: true as const } : {}) }) !== null) continue
            if (!canPayHandSummon(state, pid, card, "trash", pay, handSummonMinMaintain(state, pid, card))) continue
            if (def.onceScope === "name") nameSeen.add(card.name)
            out.push({ kind: "trashSummon", pid, cardId, step, pay, ...(def.onceScope === "name" ? { onceEffectId: def.id } : {}) })
        }
    }
    return out
}

function resolveTrashSummon(state: GameState, e: TrashSummon): void {
    const card = getCard(e.cardId)
    const def = card.effects.find((x) => x.kind === "trashSummonAtStep" && x.step === e.step)
    noteCoverage(def, "trashSummonAtStep")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`)
    resolveHandFreeSummon(state, e.pid, e.cardId, e.pay, undefined, undefined, "trash", undefined, undefined, undefined, undefined, undefined, undefined, e.onceEffectId)
}

function trashSummonFrame(state: GameState, e: TrashSummon): ResumeFrame {
    const card = getCard(e.cardId)
    const def = card.effects.find((x) => x.kind === "trashSummonAtStep" && x.step === e.step)
    noteCoverage(def, "trashSummonAtStep")
    return {
        kind: "action",
        selfInstanceId: null,
        action: {
            type: "resolveHandFreeSummon",
            pid: e.pid,
            cardId: e.cardId,
            zone: "trash",
            pay: e.pay,
            ...(e.onceEffectId !== undefined ? { onceEffectId: e.onceEffectId } : {}),
        },
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`,
    }
}

// 手元／手札から、指定ステップ開始時に条件を満たせば召喚できるカードを集める（kind:"tegamotoStepSummon"。FCB08-23・CB08-X01-2・F48-1・BS48-010-1）
function tegamotoStepSummonConditionMet(
    state: GameState,
    cond: NonNullable<Extract<EffectDef, { kind: "tegamotoStepSummon" }>["condition"]>,
): boolean {
    if ("anySpiritMatches" in cond) {
        return ([state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]).some((p) =>
            fieldCandidates(state.players[p], cond.anySpiritMatches).some((s) => matchesTarget(state, p, s, cond.anySpiritMatches)),
        )
    }
    if ("isExtraTurn" in cond) {
        return state.isExtraTurn === true
    }
    const _exhaustive: never = cond
    return unknownCondition("tegamotoStepSummon", _exhaustive)
}

function collectTegamotoStepSummons(state: GameState, step: "start" | "attack" | "end"): StepFiring[] {
    const out: TegamotoStepSummon[] = []
    for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]) {
        const sources: { zone: "tegamoto" | "hand"; cards: readonly string[] }[] = [
            ...(tegamotoCardsBanned(state, pid) ? [] : [{ zone: "tegamoto" as const, cards: state.players[pid].tegamoto }]),
            { zone: "hand" as const, cards: state.players[pid].hand },
        ]
        for (const { zone, cards } of sources) {
            for (const cardId of cards) {
                if (cardId === undefined || zoneSpiritEffectsDisabled(state, cardId)) continue
                if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
                const card = getCard(cardId)
                const eff = card.effects.find((x) => x.kind === "tegamotoStepSummon" && x.step === step)
                if (eff?.kind !== "tegamotoStepSummon") continue
                if (!eff.zones.includes(zone)) continue
                if (eff.turn === "own" && pid !== state.turnPlayer) continue
                if (eff.turn === "opponent" && pid === state.turnPlayer) continue
                if (eff.condition !== undefined && !tegamotoStepSummonConditionMet(state, eff.condition)) continue
                if (!canPayHandSummon(state, pid, card, zone, eff.pay, handSummonMinMaintain(state, pid, card))) continue
                out.push({ kind: "tegamotoStepSummon", pid, cardId, zone, pay: eff.pay, step })
            }
        }
    }
    return out
}

function tegamotoStepSummonAction(cardName: string, zone: "hand" | "tegamoto", pay: EffectPay): EffectAction {
    if (pay === "free") {
        return { type: "moveCards", from: zone, dest: "summon", pay: "free", count: 1, optional: true, pick: { name: cardName } }
    }
    return { type: "moveCards", from: zone, dest: "summon", pay, count: 1, optional: true, pick: { name: cardName } }
}

function resolveTegamotoStepSummon(state: GameState, e: TegamotoStepSummon): void {
    const card = getCard(e.cardId)
    noteCoverage(card.effects.find((x) => x.kind === "tegamotoStepSummon" && x.step === e.step), "tegamotoStepSummon")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`)
    resolveAction(state, e.pid, null, tegamotoStepSummonAction(card.name, e.zone, e.pay), undefined, card.colors, card.type, undefined, undefined, e.cardId)
}

function tegamotoStepSummonFrame(state: GameState, e: TegamotoStepSummon): ResumeFrame {
    const card = getCard(e.cardId)
    return {
        kind: "action",
        selfInstanceId: null,
        action: tegamotoStepSummonAction(card.name, e.zone, e.pay),
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`,
    }
}

// ターンプレイヤーの手札から、ドローステップのドローの前に破棄してドローを増やすカードを集める（kind:"handDrawStepBonus"）。
// 手札の枚数ぶんそれぞれ（Q4758）
function collectHandDrawBonuses(state: GameState): StepFiring[] {
    const pid = state.turnPlayer
    return state.players[pid].hand
        .map((cardId) => (cardId !== undefined && !zoneSpiritEffectsDisabled(state, cardId) && getCard(cardId).effects.some((x) => x.kind === "handDrawStepBonus") ? { kind: "handDrawBonus" as const, pid, cardId } : null))
        .filter((x): x is HandDrawBonus => x !== null)
}

// 破棄は pay のコスト（「破棄することで」）。ドローの本体の前に解決するので、結果としてそのステップのドローが1枚増える
function resolveHandDrawBonus(state: GameState, e: HandDrawBonus): void {
    const card = getCard(e.cardId)
    noteCoverage(card.effects.find((x) => x.kind === "handDrawStepBonus"), "handDrawStepBonus")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.draw}）`)
    resolveAction(state, e.pid, null, handDrawBonusAction(card), undefined, card.colors, card.type, undefined, undefined, e.cardId)
}

function handDrawBonusAction(card: CardData): EffectAction {
    const eff = card.effects.find((x): x is Extract<EffectDef, { kind: "handDrawStepBonus" }> => x.kind === "handDrawStepBonus")
    const dest = eff?.dest ?? "trash"
    const thenAction: EffectAction = eff?.asDrawStepBonus
        ? {
              type: "addDrawStepCount",
              amount: 1,
              ...(eff.discardAfter !== undefined ? { discardAfter: eff.discardAfter } : {}),
              ...(eff.discardMinHand !== undefined ? { discardMinHand: eff.discardMinHand } : {}),
          }
        : { type: "draw", count: 1 }
    return { type: "pay", cost: { type: "moveCards", from: "hand", dest, count: 1, pick: { name: card.name } }, then: thenAction }
}

function handDrawBonusFrame(state: GameState, e: HandDrawBonus): ResumeFrame {
    const card = getCard(e.cardId)
    return {
        kind: "action",
        selfInstanceId: null,
        action: handDrawBonusAction(card),
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.draw}）`,
    }
}

// F54A-15（BS54-X03）：自分のスタートステップに手札にあるこのカードを破棄することで解決する効果を集める
function collectHandStartStepDiscards(state: GameState): StepFiring[] {
    const pid = state.turnPlayer
    return state.players[pid].hand
        .map((cardId) =>
            cardId !== undefined && !zoneSpiritEffectsDisabled(state, cardId) && getCard(cardId).effects.some((x) => x.kind === "handStartStepDiscard")
                ? { kind: "handStartStepDiscard" as const, pid, cardId }
                : null,
        )
        .filter((x): x is HandStartStepDiscard => x !== null)
}

function handStartStepDiscardAction(card: CardData): EffectAction {
    const eff = card.effects.find((x): x is Extract<EffectDef, { kind: "handStartStepDiscard" }> => x.kind === "handStartStepDiscard")!
    return { type: "pay", confirmAtResolve: true, cost: { type: "moveCards", from: "hand", dest: "trash", count: 1, pick: { name: card.name } }, then: eff.action } // 「破棄することで」は任意なので必ず聞く
}

function resolveHandStartStepDiscard(state: GameState, e: HandStartStepDiscard): void {
    const card = getCard(e.cardId)
    noteCoverage(card.effects.find((x) => x.kind === "handStartStepDiscard"), "handStartStepDiscard")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.start}）`)
    resolveAction(state, e.pid, null, handStartStepDiscardAction(card), undefined, card.colors, card.type, undefined, undefined, e.cardId)
}

function handStartStepDiscardFrame(state: GameState, e: HandStartStepDiscard): ResumeFrame {
    const card = getCard(e.cardId)
    return {
        kind: "action",
        selfInstanceId: null,
        action: handStartStepDiscardAction(card),
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.start}）`,
    }
}

// BP0到達・BP到達の観測が要るカードが場にいるか（fireBpReachedTriggers と ensureBpSeen の共有判定）
export function bpWatched(state: GameState): boolean {
    return (["p1", "p2"] as PlayerId[]).some((pid) => effectSources(state, pid).some((inst) => getCard(inst.cardId).effects.some((e) => e.kind === "fieldEvent" && (e.event === "ownSpiritBpReached" || e.event === "opponentSpiritBpReachedZero"))))
}

// handleAction の実行前に呼ぶ：前回値がまだ無い（盤面を設定した直後の最初の操作）とき、
// 操作前の実効BPを前回値として記録する。最初の操作でBPが下がっても0到達を検出できるようにするため。
// 見張り役がいなくても記録する：その操作の中で見張り役が生まれ、同じ操作でBPが0になることがある（SD15-007）
export function ensureBpSeen(state: GameState): void {
    if (state.bpSeen !== undefined) return
    const next: Record<string, number> = {}
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of battlers(state.players[pid])) next[inst.instanceId] = effectiveBp(state, pid, inst)
    }
    state.bpSeen = next
}

// 「BPがN以上になった時」（event: "ownSpiritBpReached"）：handleAction が1操作を解決しきった地点で呼ぶ。
// 各スピリットの前回の実効BP（state.bpSeen）と今回を比べ、増減があったものだけ発火する（2026-10-11 ユーザー確認）。
// 新しく場に出た個体は前回値が無いので記録するだけ。発火は届いた個体を集めてから順に行い、選択待ちが立ったら残りは捨てる（同時に複数体が届くのは稀なので簡略化）
export function fireBpReachedTriggers(state: GameState): void {
    const pids = ["p1", "p2"] as PlayerId[]
    const watched = bpWatched(state)
    if (!watched) {
        delete state.bpSeen
        delete state.bpMinusSourceBy
        return
    }
    const prev = state.bpSeen ?? {}
    const next: Record<string, number> = {}
    const reached: { pid: PlayerId; inst: CardInstance; from: number; to: number }[] = []
    for (const pid of pids) {
        for (const inst of battlers(state.players[pid])) {
            const to = effectiveBp(state, pid, inst)
            next[inst.instanceId] = to
            const from = prev[inst.instanceId]
            if (from !== undefined && from !== to) reached.push({ pid, inst, from, to })
        }
    }
    state.bpSeen = next
    // 「BP0になったとき」は、同時に新しく BP0 になった体をまとめて1回だけ発動し、対象はその体だけ（TIMING_CHART「BP0になったとき」。2026-11-05 ユーザー確認）。
    // 「このスピリットの効果で」（bySelfEffectOnly）を見分けるため、BP- の発生源ごとにまとめる。
    // 対象は誘発の引数（eventTargetIds）で渡し、データは filter.eventTargets で引く
    const zeroGroups = new Map<string, { pid: PlayerId; source: string | undefined; insts: CardInstance[] }>()
    for (const r of reached) {
        if (!(r.to <= 0 && r.from > 0)) continue
        const source = state.bpMinusSourceBy?.[r.inst.instanceId]
        const key = `${r.pid}|${source ?? ""}`
        const g = zeroGroups.get(key) ?? { pid: r.pid, source, insts: [] }
        g.insts.push(r.inst)
        zeroGroups.set(key, g)
    }
    // 「今ターン初めて」は記録を書く前の値で決める（recordBp は見張りがいないときだけ書くので、同じ BP0 を二重に数えない）
    const firstZeroIds: string[] = []
    for (const g of zeroGroups.values()) {
        for (const inst of g.insts) {
            if (inst.bpZeroTurn !== state.turn) firstZeroIds.push(inst.instanceId)
            inst.bpZeroTurn = state.turn
        }
    }
    const fired = new Set<string>() // 発火済みのまとまりの体（中断で残りを戻すとき、もう一度 BP0 到達として拾わないように）
    for (const [i, r] of reached.entries()) {
        if (state.winner) return
        // 選択待ちで止まったら、残りは前回の値に戻しておき、次の操作の事後処理で拾い直す
        if (state.pendingChoice) {
            for (const rest of reached.slice(i)) if (!fired.has(rest.inst.instanceId)) next[rest.inst.instanceId] = rest.from
            return
        }
        fireFieldEventTriggers(state, r.pid, "ownSpiritBpReached", { pid: r.pid, inst: r.inst }, instColors(r.inst), undefined, undefined, { bpFrom: r.from, bpTo: r.to })
        // 「相手のスピリットがBP0になったとき」：減少して0に届いたときだけ（ownSpiritBpReached と同じ事後処理から）。
        // 実効BPは負の値まで下がるが、BPは0未満にならない（0として扱う）ので0以下を0とみなす。まとまりの先頭の体で1回だけ発火する
        const group = [...zeroGroups.values()].find((g) => g.insts[0] === r.inst)
        if (group && !state.pendingChoice) {
            for (const inst of group.insts) fired.add(inst.instanceId)
            fireFieldEventTriggers(state, opponentOf(group.pid), "opponentSpiritBpReachedZero", { pid: group.pid, inst: r.inst }, instColors(r.inst), undefined, undefined, {
                eventTargetIds: group.insts.map((x) => x.instanceId),
                firstZeroIds,
                ...(group.source === undefined ? {} : { sourceInstanceId: group.source }),
            })
        }
        // 原因の記録はこのBP変動の発火で使い切る（効果によらない下げ方で古い記録が残らないように）
        if (state.bpMinusSourceBy) delete state.bpMinusSourceBy[r.inst.instanceId]
    }
}

// 果て無き地平線Lv1（kind:"battleBpAsLevel"）：バトルのBP比較のときだけ、指定レベルのスピリットが
// 別のレベルのBPを使う。effectiveBp（バフ・オーラ込み）に「使うレベルのBP − 本来のレベルのBP」の差を足す形で
// 実装するので、BP増減の効果とは独立して働く。GameEngine.resolveBattle からのみ呼ぶ
// （効果の対象条件やオーラのBP判定には影響させない ＝「バトルでBPを比べるとき」の限定を守る）
export function battleBp(state: GameState, pid: PlayerId, inst: CardInstance): number {
    const base = effectiveBp(state, pid, inst, { duringBattleCompare: true })
    // battleBpAsLevel の文面は全件「スピリット」なので、アルティメットには効かせない（#1751 BS17-023）
    if (instKind(inst) !== "spirit") return base
    const level = currentLevel(inst).level
    // side:"both"（BS09-073オンザエッジ＝「スピリットすべては」）は相手の発生源からも効くので、
    // 対象の持ち主だけでなく両陣営の発生源を走査する
    const sourcePids: PlayerId[] = [pid, opponentOf(pid)]
    for (const sourcePid of sourcePids)
    for (const source of effectSources(state, sourcePid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "battleBpAsLevel") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            // 相手側の発生源は side:"both" のエントリだけが効く
            if (sourcePid !== pid && effect.side !== "both") continue
            if (!entryActive(state, sourcePid, source, effect, sourceLevel)) continue
            if (effect.fromLevel !== undefined && effect.fromLevel !== level) continue
            if (effect.maxCost !== undefined && getCard(inst.cardId).cost > effect.maxCost) continue
            // keywordFilter（BS06神葉樹の森Lv2）：指定キーワードを持つスピリットのみ対象
            if (effect.keywordFilter && !spiritHasKeyword(state, pid, inst, effect.keywordFilter)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && sourcePid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && sourcePid === state.turnPlayer) continue
            }
            const levels = getCard(inst.cardId).levels
            const from = levels.find((l) => l.level === level)
            const use =
                effect.useLevel === "max"
                    ? levels.reduce((best, l) => (l.level > best.level ? l : best), levels[0]!)
                    : levels.find((l) => l.level === effect.useLevel)
            if (!from || !use) continue
            noteCoverage(effect, "battleBpAsLevel")
            return base + (use.bp - from.bp)
        }
    }
    return base
}
