// ステップの開始・終了、バトルに勝ったとき、BP が達したときの誘発
import type { CollectedTrigger } from "./blockDeclared"
import { emitReservedNotice } from "./effectNotice"
import { levelStillMet } from "./levelRecheck"
import { noteCoverage } from "../../../shared/coverage"
import { entryActive } from "../../../shared/rules/effectStop"
import { markPays } from "./actions/pay"
import type { CardInstance, EffectAction, EffectDef, GameState, Phase, PlayerId, ResumeFrame } from "../type"
import { currentLevel, getCard, log, opponentOf, resolveInOrder, withWaitingEvent } from "./GameState"
import { isWaiting, waitingEventFor } from "../../../shared/rules/waiting"
import { braveBothSlotsMet, countSpiritsWeighted, countSymbols, effectiveBp, effectSources, hostsForWhileCombined, hostsOf, instColors, nexusEffectsStopped, instHasColor, instIsVanilla, isVirtualSource, cardNameContains, instMatchesCostFilter, matchesFamilyFilter, spiritHasKeyword, effectActiveOn, instIsCombined, cardHasColor, ownFieldOnlyColor, ownAllHaveFamily, ownAllHaveTeam, ownTeamAtLeast, isTrashReturnAtStep, trashCardEffectsDisabled, zoneSpiritEffectsDisabled, battlers, battlePartnerMatchesKinds, braveHostKindMatches } from "../../../shared/rules"
import { applyDeclaredBursts, requestActivationConfirm, resolveAction } from "./EffectModules"
import { claimOnce, isOnceNameUsed, isOnceUsed, markOnceUsed, revertOnceUsed } from "./oncePerTurn"
import { keishoExcludedTeamAtLeast } from "./soulCore"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { moveCardCandidates } from "./actions/moveCards"
import { activationPrompt, confirmPromptIfOptional, isStillOnField } from "./triggers"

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
            if (effect.selfOnly && inst.instanceId !== winnerInst.instanceId && !hostsOf(state.players[winnerPid], inst).some((h) => h.instanceId === winnerInst.instanceId)) continue
            // lentOnly：仮想発生源からのみ有効（実在カードが同じエントリを持っても恒久化させない）
            if (effect.lentOnly && !isVirtualSource(inst)) continue
            if (!entryActive(state, winnerPid, inst, effect, level)) continue
            if (effect.turn === "own" && winnerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && winnerPid === state.turnPlayer) continue
            // そのターンの最初のアタックで勝利したときのみ（BS08太陽石の神殿）
            if (effect.firstAttackOfTurn && state.attacksThisTurn !== 1) continue
            if (effect.vanillaWinnerOnly && !instIsVanilla(winnerInst)) continue
            // 勝利したスピリットのカード名で絞る（BS04獣使いドヴェルグ＝「鎧装獣」／ニーベルングリング＝「ジーク」）
            if (
                effect.winnerNameContains !== undefined &&
                !cardNameContains(winnerInst, effect.winnerNameContains)
            ) {
                continue
            }
            // BS04ドラゴンズラッシュ：勝利したスピリットが指定系統を持つときのみ発火（配列＝OR）
            if (
                effect.winnerFamilyFilter !== undefined &&
                !matchesFamilyFilter(state, winnerPid, winnerInst, effect.winnerFamilyFilter)
            ) {
                continue
            }
            // BS02エメラルドに輝く鍾乳洞Lv2：勝利したスピリットのコアが指定数以上のときのみ発火
            if (effect.winnerMinCores !== undefined && winnerInst.cores < effect.winnerMinCores) {
                continue
            }
            // BS07ニードルショット：「**そのスピリットが**、BPを比べ〜」＝直前の文でBP増加した1体に限る。
            // 貸与のときに仮想発生源へ写した lentBuffTargetId と照合する
            if (effect.winnerIsLentBuffTarget && inst.lentBuffTargetId !== winnerInst.instanceId) {
                continue
            }
            // BS13-078ネバーギブアップ：targetChoiceLendThisTurnで選んだ1体に限る。
            // 貸与のときに仮想発生源へ写した lentChoiceInstanceId と照合する
            if (effect.winnerIsLentChoiceTarget && inst.lentChoiceInstanceId !== winnerInst.instanceId) {
                continue
            }
            // BS03熾烈極める最前線Lv2：勝利したスピリットが指定キーワードを持つときのみ発火（＝覚醒持ち）
            // 配列＝OR（どれか1つ持っていれば発火する。1回だけ）
            if (effect.winnerKeywordFilter !== undefined) {
                const needs = Array.isArray(effect.winnerKeywordFilter)
                    ? effect.winnerKeywordFilter
                    : [effect.winnerKeywordFilter]
                if (!needs.some((kw) => spiritHasKeyword(state, winnerPid, winnerInst, kw))) continue
            }
            if (effect.winnerExcludeSelf && winnerInst.instanceId === inst.instanceId) continue
            // BS11-062 オールトの竜巣Lv2：勝利したのが**合体スピリット**のときのみ発火
            if (effect.winnerCombinedOnly && !instIsCombined(winnerInst)) {
                continue
            }
            // BS15-005虚獣チャンプボンゴル：勝利したスピリットがこの色を持つときのみ発火
            if (effect.winnerColorFilter !== undefined && !instHasColor(winnerInst, effect.winnerColorFilter)) {
                continue
            }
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
            // BS15-066廃寺の無限階段：発生源の持ち主のフィールドが指定色1色だけのときのみ発火
            if (
                effect.condition?.ownFieldOnlyColor !== undefined &&
                !ownFieldOnlyColor(state, winnerPid, effect.condition.ownFieldOnlyColor, effect.condition.spiritsOnly)
            ) {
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

// ステップ誘発の condition を、発火元インスタンスの持ち主 pid 基準で判定する
export function checkStepCondition(
    state: GameState,
    pid: PlayerId,
    condition: "handNotGreaterThanOpponent",
): boolean {
    // 主無き古城Lv2：お互いの手札の枚数が同じか、相手の方が多いとき
    return state.players[pid].hand.length <= state.players[opponentOf(pid)].hand.length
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
        const instances = [...battlers(player), ...player.field.nexuses]
        // 合体中のブレイヴの【合体時】ステップ効果も発火させる（色・数の集計 instances には混ぜない）
        for (const inst of [...instances, ...player.field.combinedBraves]) {
            const card = getCard(inst.cardId)
            const level = currentLevel(inst).level
            if (nexusEffectsStopped(state, pid, inst)) continue
            // 待機状態のカードは、場を離れることに関係しないステップの誘発を発揮できない（PENDING_STATE.md §3 P4）
            if (isWaiting(inst)) continue
            for (const effect of card.effects) {
                if (effect.kind !== "step") continue
                if (effect.step !== step) continue
                if ((effect.timing ?? "enter") !== timing) continue
                if (subStep === "before" && effect.beforeStepAction !== true) continue
                if (subStep === "after" && effect.beforeStepAction === true) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                // 【合体時】のゲート＋レベル判定（BS10-008 火星神龍アレス・ドラグーン）
                if (!entryActive(state, pid, inst, effect, level)) continue
                // ブレイヴ側の hostKinds（合体先の種別が合うときだけ発揮。triggered と同じ判定。#882）
                if (effect.hostKinds !== undefined && !braveHostKindMatches(state, pid, inst, effect.hostKinds)) continue
                // 「ターンに1回」（BS10-008：この効果自身が追加のエンドステップを生むため、無いと無限ループになる）
                if (effect.oncePerTurn === true && isOnceUsed(state, pid, inst, effect, "stepUsedTurn")) continue
                if (effect.condition === "handNotGreaterThanOpponent" && !checkStepCondition(state, pid, effect.condition)) continue
                if (effect.condition === "selfWasRefreshedThisStep" && !refreshedInstanceIds?.has(inst.instanceId)) continue
                if (effect.condition && typeof effect.condition === "object" && "ownSymbolColorAtLeast" in effect.condition) {
                    // ハートレス・ティンLv2：自分のフィールドの指定色シンボルが count 個以上、かつ
                    // noAttacksThisTurn 指定時はこのターンまだ1度もアタックが行われていないときのみ発火
                    const { color, count } = effect.condition.ownSymbolColorAtLeast
                    // シンボルの数え方は countSymbols に一本化する（2026-08-20）。
                    // symbolFix による固定・バウンス待機の除外・「◯色としても扱う」で得た色も見る
                    if (countSymbols(player, [color]) < count) continue
                    if (effect.condition.noAttacksThisTurn && state.attacksThisTurn > 0) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownColorTotalAtLeast" in effect.condition) {
                    // 道化師クラン：自分のフィールドに指定色のスピリット+ネクサスが合計count以上あるときのみ発火
                    const { color, count } = effect.condition.ownColorTotalAtLeast
                    const total = instances.filter((s) => instHasColor(s, color)).length
                    if (total < count) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownFamilyCountAtLeast" in effect.condition) {
                    // 王蛇の住処：自分のフィールドに指定系統（配列＝OR）のスピリットがcount体以上いるときのみ発火
                    const { family, count } = effect.condition.ownFamilyCountAtLeast
                    const total = countSpiritsWeighted(
                        state,
                        pid,
                        pid,
                        (s) => matchesFamilyFilter(state, pid, s, family),
                        getCard(inst.cardId).type,
                    )
                    if (total < count) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownHandAtLeast" in effect.condition) {
                    // 水蛇シーサーペンタ：持ち主の手札が指定枚数以上のときのみ発火（Lvごとに閾値が変わる）
                    if (state.players[pid].hand.length < effect.condition.ownHandAtLeast) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "opponentDeckNotEmpty" in effect.condition) {
                    // BS09-058魔本収められし書架Lv2：相手のデッキが0枚のときは発揮しない
                    if (state.players[opponentOf(pid)].deck.length === 0) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownTrashOnlyColor" in effect.condition) {
                    // BS14-024ツチピッグLv1-2：トラッシュにあるカードが指定色だけのときのみ（0枚は満たさない）
                    const wantColor = effect.condition.ownTrashOnlyColor
                    const trash = state.players[pid].trashCards
                    if (trash.length === 0 || !trash.every((id) => cardHasColor(getCard(id), wantColor))) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownSpiritMinCost" in effect.condition) {
                    // BS09-032飛鋼獣ゲイル・フォッカー：コストが指定値以上の自分のスピリットが1体でもいるときのみ
                    const min = effect.condition.ownSpiritMinCost
                    if (!state.players[pid].field.spirits.some((s) => instMatchesCostFilter(s, { min }))) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownSpiritMinBp" in effect.condition) {
                    // BS09-015獄獣ガシャベルス：実効BPが指定値以上の自分のスピリットが1体でもいるときのみ発火
                    const min = effect.condition.ownSpiritMinBp
                    if (!state.players[pid].field.spirits.some((s) => effectiveBp(state, pid, s) >= min)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownRefreshedSpiritsAtLeast" in effect.condition) {
                    // 紫水晶の森Lv2：自分のフィールドに回復状態のスピリットが指定体数以上いるときのみ発火
                    const refreshed = countSpiritsWeighted(state, pid, pid, (s) => !s.isRested, getCard(inst.cardId).type)
                    if (refreshed < effect.condition.ownRefreshedSpiritsAtLeast) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownBurstSet" in effect.condition) {
                    // SD06-009キジ・トリアLv2：自分がバーストをセットしている／していない間だけ発火
                    if (state.players[pid].burstSet !== effect.condition.ownBurstSet) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "opponentBurstSet" in effect.condition) {
                    // BS15-065大河と絶壁Lv2：相手がバーストをセットしている／していない間だけ発火
                    if (state.players[opponentOf(pid)].burstSet !== effect.condition.opponentBurstSet) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "noAttacksThisTurn" in effect.condition) {
                    // BS15-067雪の結晶樹：このターンまだ1度もアタックが行われていないときのみ発火
                    if (state.attacksThisTurn > 0) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownNameIncludesCountAtLeast" in effect.condition) {
                    // 郵便ペンタン：カード名にいずれかの文字列を含む自分のスピリットが合計count体以上いるときのみ発火
                    const { names, count } = effect.condition.ownNameIncludesCountAtLeast
                    const total = countSpiritsWeighted(
                        state,
                        pid,
                        pid,
                        (s) => names.some((n) => cardNameContains(s, n)),
                        getCard(inst.cardId).type,
                    )
                    if (total < count) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownAllHaveTeam" in effect.condition) {
                    // 26系「自分のスピリット/ネクサスすべてが【X】を持つなら」（step軸。triggeredの条件判定と同じ）
                    if (!ownAllHaveTeam(state, pid, effect.condition.ownAllHaveTeam)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownAllHaveFamily" in effect.condition) {
                    if (!ownAllHaveFamily(state, pid, effect.condition.ownAllHaveFamily)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownTeamAtLeast" in effect.condition) {
                    // 26系「【X】を持つ自分のスピリットがN体以上いるなら」：
                    // AuraCondition.ownTeamAtLeastと同じ判定（発火元インスタンス自身も数に入る）
                    if (!ownTeamAtLeast(state, pid, effect.condition.ownTeamAtLeast, getCard(inst.cardId).type)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "selfHasSoulCore" in effect.condition) {
                    if (!selfHasSoulCore(state, inst)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "soulCoreIn" in effect.condition) {
                    if (!soulCoreInZone(state, pid, effect.condition.soulCoreIn)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownKeishoExcludedTeamAtLeast" in effect.condition) {
                    // 26系「この継召で【X】を持つカードをN枚以上除外していたなら」（step軸。triggeredの条件判定と同じ）
                    if (!keishoExcludedTeamAtLeast(state, effect.condition.ownKeishoExcludedTeamAtLeast)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "summonedBy" in effect.condition) {
                    // 26系「【Fチェンジ】で召喚されているか」など（step軸。triggeredの条件判定と同じ。発生源自身の召喚経路と突合）
                    if (inst.summonedBy !== effect.condition.summonedBy) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "ownFieldOnlyColor" in effect.condition) {
                    if (!ownFieldOnlyColor(state, pid, effect.condition.ownFieldOnlyColor, effect.condition.spiritsOnly === true)) continue
                }
                if (effect.condition && typeof effect.condition === "object" && "braveBothSlots" in effect.condition) {
                    if (!braveBothSlotsMet(state, pid, inst, effect.condition.braveBothSlots)) continue
                }
                if (effect.uniqueByName === true) {
                    const key = `${pid}|${card.name}|${effect.id}`
                    if (noStackSeen.has(key)) continue
                    noStackSeen.add(key)
                }
                firing.push({ kind: "field", pid, inst, self: player.field.combinedBraves.includes(inst) ? (hostsForWhileCombined(player, inst, effect.whileCombined)[0] ?? inst) : inst, effect })
            }
        }
    }
    if (step === "end" && timing === "enter") firing.push(...collectTrashReturns(state, "end"), ...collectTrashSummons(state), ...collectAtEndStepActions(state))
    if (step === "attack" && timing === "enter") firing.push(...collectTrashReturns(state, "attack"))
    // ドローステップのドローの前にだけ（Q4763。ドローの後の subStep:"after" には集めない）
    if (step === "draw" && timing === "enter" && subStep === "before") firing.push(...collectHandDrawBonuses(state))
    const restartsAtStart = state.gameRestartCount ?? 0
    resolveInOrder(state, firing, {
        // 集めたあとに場を離れた発生源は発火させない（先に解決した効果で破壊されうる）。ゲームが再開されたら残りはすべて飛ばす
        skip: (e) => (state.gameRestartCount ?? 0) !== restartsAtStart ? true : e.kind === "atEndStep" ? (e.selfInstanceId !== undefined && !isStillOnField(state, e.pid, e.selfInstanceId)) : e.kind === "trashReturn" || e.kind === "trashSummon" ? !state.players[e.pid].trashCards.includes(e.cardId) : e.kind === "handDrawBonus" ? !state.players[e.pid].hand.includes(e.cardId) : !isStillOnField(state, e.pid, e.inst.instanceId) || !levelStillMet(state, { instanceId: e.inst.instanceId, effectId: e.effect.id }),
        resolve: (e) => withWaitingEvent(state, undefined, () => {
            if (e.kind === "trashReturn") {
                resolveTrashReturn(state, e)
                return
            }
            if (e.kind === "trashSummon") {
                resolveTrashSummon(state, e)
                return
            }
            if (e.kind === "handDrawBonus") {
                resolveHandDrawBonus(state, e)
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
            // 「ターンに1回」の消費を記録する（BS10-008：発火が確定した時点で記録し、再入で二重発火しない）
            const byName = e.effect.onceScope === "name"
            if (byName) {
                if (!claimOnce(state, e.pid, e.inst, e.effect, "stepUsedTurn")) return
            } else if (e.effect.oncePerTurn === true) {
                markOnceUsed(state, e.pid, e.inst, e.effect, "stepUsedTurn")
            }
            // 動かせるカードが1枚も無いなら、発動の確認も出さない（requireCandidate。BS23-068）
            if (e.effect.optional && e.effect.action.type === "moveCards" && e.effect.action.requireCandidate === true && moveCardCandidates(state, e.pid, e.effect.action, undefined, e.inst.cardId).length === 0) return
            // 「〜できる」（optional）は実対戦では発動可否を確認する（triggered と同じ扱い）
            if (e.effect.optional && state.interactiveTargets) {
                requestActivationConfirm(state, e.pid, activationPrompt(e.inst), e.effect.action, e.self, byName ? { instanceId: e.inst.instanceId, effectId: e.effect.id } : undefined, { sourceCardId: e.inst.cardId, sourceInstanceId: e.inst.instanceId })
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
            if (!byName) {
                resolveAction(state, e.pid, e.self, e.effect.action, undefined, undefined, undefined, undefined, undefined, e.inst.cardId, undefined, undefined, e.inst.instanceId)
                return
            }
            delete state.effectFizzled
            resolveAction(state, e.pid, e.self, markPays(e.effect.action, { onceRevert: { instanceId: e.inst.instanceId, effectId: e.effect.id } }), undefined, undefined, undefined, undefined, undefined, e.inst.cardId, undefined, undefined, e.inst.instanceId)
            if (state.effectFizzled) revertOnceUsed(state, e.inst, e.effect.id, "stepUsedTurn")
            delete state.effectFizzled
        }),
        frame: (e) => e.kind === "trashReturn" ? trashReturnFrame(state, e) : e.kind === "trashSummon" ? trashSummonFrame(state, e) : e.kind === "handDrawBonus" ? handDrawBonusFrame(state, e) : e.kind === "atEndStep" ? ({
            kind: "action" as const,
            selfInstanceId: e.selfInstanceId ?? null,
            action: e.action,
            actorPid: e.pid,
            waitingEvent: null,
            ...(e.sourceCardId !== undefined ? { sourceCardId: e.sourceCardId } : {}),
        }) : ({
            kind: "action" as const,
            selfInstanceId: e.self.instanceId,
            action: e.effect.onceScope === "name" ? markPays(e.effect.action, { onceRevert: { instanceId: e.inst.instanceId, effectId: e.effect.id } }) : e.effect.action,
            actorPid: e.pid,
            waitingEvent: null,
            levelRecheck: { instanceId: e.inst.instanceId, effectId: e.effect.id },
            // 確認の発生源カードはエントリの持ち主（合体中のブレイヴならブレイヴ。self はホスト。#1099）
            sourceCardId: e.inst.cardId,
            sourceInstanceId: e.inst.instanceId,
            ...(e.effect.onceScope === "name" ? { onceClaim: { instanceId: e.inst.instanceId, effectId: e.effect.id } } : {}),
            logText: `${state.players[e.pid].name}の${getCard(e.inst.cardId).name}の効果が発動した。（${STEP_LABELS[step]}${timing === "end" ? "終了時" : ""}）`,
            ...confirmPromptIfOptional(state, e.inst, e.effect.optional),
        }),
        // 同時発揮の解決順はターンプレイヤーが決める（TIMING_CHART.md §0-3）
        askOrder: {
            pid: state.turnPlayer,
            label: (e) => e.kind === "trashReturn" || e.kind === "trashSummon" || e.kind === "handDrawBonus" ? `${state.players[e.pid].name}の${getCard(e.cardId).name}` : e.kind === "atEndStep" ? `${state.players[e.pid].name}の${e.sourceCardId ? getCard(e.sourceCardId).name : "効果"}` : `${state.players[e.pid].name}の${getCard(e.inst.cardId).name}`,
            // ⚠️ **カード単位**で見る（同じカードの複数エントリはテキスト順で決まっており同時発揮ではない）。
            // 持ち主が違えば別扱い（自分と相手の同名ネクサスは順序が結果を変えうる）
            key: (e) => e.kind === "trashReturn" || e.kind === "trashSummon" || e.kind === "handDrawBonus" ? `${e.pid}:${e.cardId}` : e.kind === "atEndStep" ? `${e.pid}:${e.sourceCardId ?? ""}` : `${e.pid}:${e.inst.cardId}`,
        },
    })
    // ステップの誘発を解決しきったら、次のステップへ進む前に、宣言されたバーストを適用する（効果の中から呼ばれたときは何もしない）
    applyDeclaredBursts(state)
}

// 同時発揮の列の要素。field＝場の誘発、trashReturn＝トラッシュのカードの『自分のエンドステップ』の手札戻し、
// atEndStep＝このターンのエンドステップに解決する記録（BS01-124。発生源が場を離れていても解決する）
type StepFiring =
    | { kind: "field"; pid: PlayerId; inst: CardInstance; self: CardInstance; effect: Extract<EffectDef, { kind: "step" }> }
    | { kind: "trashReturn"; pid: PlayerId; cardId: string; step: "end" | "attack"; onceEffectId?: string; matchByName?: true }
    | { kind: "trashSummon"; pid: PlayerId; cardId: string }
    | { kind: "handDrawBonus"; pid: PlayerId; cardId: string }
    | { kind: "atEndStep"; pid: PlayerId; action: EffectAction; sourceCardId?: string; selfInstanceId?: string }
type TrashReturn = Extract<StepFiring, { kind: "trashReturn" }>
type TrashSummon = Extract<StepFiring, { kind: "trashSummon" }>
type HandDrawBonus = Extract<StepFiring, { kind: "handDrawBonus" }>

// 記録（GameState.turnEndActions のうち atEndStep の印が付いたもの）をエンドステップの列へ集める。
// 集めたら記録から外す（追加のエンドステップ（BS10-008）で二度解決しないため）
function collectAtEndStepActions(state: GameState): StepFiring[] {
    const records = state.turnEndActions ?? []
    const mine = records.filter((r) => r.atEndStep === true)
    if (mine.length === 0) return []
    state.turnEndActions = records.filter((r) => r.atEndStep !== true)
    return mine.map((r) => ({ kind: "atEndStep" as const, pid: r.ownerPid, action: r.action, ...(r.sourceCardId !== undefined ? { sourceCardId: r.sourceCardId } : {}), ...(r.selfInstanceId !== undefined ? { selfInstanceId: r.selfInstanceId } : {}) }))
}

// ターンプレイヤーのトラッシュから、指定ステップ開始時に手札へ戻るカードを集める（kind:"trashReturnAtStep"）。
// 同じカードは maxCount（無ければ無制限）枚まで（BS13-077 ブリーズライドは1枚まで）。
// oncePerTurnByName はカード名ごとにターン1回（BSC22-123・Q26143）
function collectTrashReturns(state: GameState, step: "end" | "attack"): TrashReturn[] {
    const pid = state.turnPlayer
    const trash = state.players[pid].trashCards
    const counts = new Map<string, number>()
    const nameSeen = new Set<string>()
    const out: TrashReturn[] = []
    for (let i = trash.length - 1; i >= 0; i--) {
        const cardId = trash[i]
        if (cardId === undefined || !isTrashReturnAtStep(cardId, step) || trashCardEffectsDisabled(state, cardId)) continue
        const card = getCard(cardId)
        const eff = card.effects.find((x) => x.kind === "trashReturnAtStep" && x.step === step)
        if (eff?.kind !== "trashReturnAtStep") continue
        if (eff.condition?.soulCoreIn !== undefined && !soulCoreInZone(state, pid, eff.condition.soulCoreIn)) continue
        if (eff.oncePerTurnByName === true) {
            if (isOnceNameUsed(state, pid, cardId, eff.id)) continue
            if (nameSeen.has(card.name)) continue
            nameSeen.add(card.name)
            out.push({ kind: "trashReturn", pid, cardId, step, onceEffectId: eff.id, matchByName: true })
            continue
        }
        const max = eff.maxCount ?? Infinity
        const n = counts.get(cardId) ?? 0
        if (n >= max) continue
        counts.set(cardId, n + 1)
        out.push({ kind: "trashReturn", pid, cardId, step })
    }
    return out
}

// 戻す効果の発生源は戻すカード自身（sourceCardId）。手札の増加の禁止・通知は returnTrashCardToHand / trashReturnToHandInternal に任せる
function trashReturnAction(e: TrashReturn): Extract<EffectAction, { type: "trashReturnToHandInternal" }> {
    return {
        type: "trashReturnToHandInternal",
        cardId: e.cardId,
        ...(e.onceEffectId !== undefined ? { onceEffectId: e.onceEffectId } : {}),
        ...(e.matchByName ? { matchByName: true as const } : {}),
    }
}

function resolveTrashReturn(state: GameState, e: TrashReturn): void {
    const card = getCard(e.cardId)
    noteCoverage(card.effects.find((x) => x.kind === "trashReturnAtStep" && x.step === e.step), "trashReturnAtStep")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS[e.step]}）`)
    resolveAction(state, e.pid, null, trashReturnAction(e), undefined, card.colors, card.type, undefined, undefined, e.cardId)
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

// ターンプレイヤーのトラッシュから、『自分のエンドステップ』に召喚できるカードを集める（kind:"trashSummonAtEndStep"）。
// ステップ開始時点でトラッシュにある枚数ぶん（Q4750：エンドステップの途中でトラッシュに来たものは集まらない）
function collectTrashSummons(state: GameState): StepFiring[] {
    const pid = state.turnPlayer
    return state.players[pid].trashCards
        .map((cardId) => (cardId !== undefined && !trashCardEffectsDisabled(state, cardId) && getCard(cardId).effects.some((x) => x.kind === "trashSummonAtEndStep") ? { kind: "trashSummon" as const, pid, cardId } : null))
        .filter((x): x is TrashSummon => x !== null)
}

// 召喚の発生源はトラッシュのカード自身（sourceCardId）。通常のコストを払う（Q4749）ので moveCards pay:"cost" に任せる
function resolveTrashSummon(state: GameState, e: TrashSummon): void {
    const card = getCard(e.cardId)
    noteCoverage(card.effects.find((x) => x.kind === "trashSummonAtEndStep"), "trashSummonAtEndStep")
    log(state, `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.end}）`)
    resolveAction(state, e.pid, null, { type: "moveCards", from: "trash", dest: "summon", pay: "cost", count: 1, pick: { nameIncludes: card.name } }, undefined, card.colors, card.type, undefined, undefined, e.cardId)
}

function trashSummonFrame(state: GameState, e: TrashSummon): ResumeFrame {
    const card = getCard(e.cardId)
    return {
        kind: "action",
        selfInstanceId: null,
        action: { type: "moveCards", from: "trash", dest: "summon", pay: "cost", count: 1, pick: { nameIncludes: card.name } },
        actorPid: e.pid,
        waitingEvent: null,
        sourceType: card.type,
        sourceCardId: e.cardId,
        sourceColors: card.colors,
        logText: `${state.players[e.pid].name}の${card.name}の効果が発動した。（${STEP_LABELS.end}）`,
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

function handDrawBonusAction(card: { name: string }): EffectAction {
    return { type: "pay", cost: { type: "moveCards", from: "hand", dest: "trash", count: 1, pick: { nameIncludes: card.name } }, then: { type: "draw", count: 1 } }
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
