// ターン進行・フェーズ遷移の制御
import { nexusInstances, referencedNexuses } from "../../../shared/rules/grandwalker"
import { isAttacking } from "../../../shared/rules/battleSides"
import { clearAttacker } from "./battler"
import { noteCoverage } from "../../../shared/coverage"
import { unknownCondition } from "../../../shared/unknownCondition"
import type { CardInstance, Color, EffectDefTrigger, GameState, Phase, PlayerId, TimedRecord } from "../type"
import { fireGrandwalkerRefreshed, isGrandwalkerInst, isNonTenshinGrandwalker } from "./grandwalker/refreshEvents"
import { advanceTurnPlayer, extraTurnOrStepBlocked } from "./extraTurn"
import { moveSoulCore, normalTrashOf, soulCoreInTrash } from "./soulCore"
import { clearBattle, currentLevel, draw, getCard, log, opponentOf, pushResumeFrames, resolveInOrder, suspend } from "./GameState"
import { attackStepSkippedFor, attackStepUnavailable, cardNameContains, effectActiveOn, effectSources, instColors, instIsCombined, matchesTarget, refreshBlockedByRule, refreshRestrictionsFor, refreshTrashCoreReturnBlocked, refreshTrashCoreReturnMinusFor, battlers } from "../../../shared/rules"
import { soulCoreFromTrashBlocked, timedPlayerRules } from "../../../shared/rules/constraints"
import { nextStep } from "../../../shared/rules/stepOrder"
import { ownAllBattlersNameIncludes } from "../../../shared/rules/level"
import { effectActiveOnBoard } from "../../../shared/rules/effectStop"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { emitReservedNotice } from "./effectNotice"
import { applyDeclaredBursts, fireOpponentAttackStepStartBurst } from "./keywords/burst"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { activeConstraints, countEffectCounter, detachBravesOnLeave, drawStepBonusFor, fireStepTriggers, fireRefreshedSideEvents, refreshLevelAsOverrides, refreshSpirit, resolveAction, returnSpiritToDeckBottom } from "./EffectModules"
import { returnSpiritToHand } from "./bounce"
import { unpayablePayReason } from "./actions/pay"
import { runCoreStepGainOrReplace, tryRepeatCoreStep } from "./coreStepControl"
import { runPendingAttackOwnSide } from "./attackOwnSide"

import { validateEndTurn } from "./RuleValidator"

const SECOND_MAIN_STEP = false

// 器BJ：カード名条件・コア条件に合う自分のネクサスを、アタックステップの間だけスピリットとして扱う
// （BS13-048古代戦艦アルゴ・ゴレムLv2・BS36-XX02青の起源龍パンゲアLv2-3）。
// アタックステップ開始時（toAttackPhase）と継続再計算（refreshLevelAsOverrides）の双方から呼び、
// ステップ途中のLv低下・場離脱で発生源の効果が止まった瞬間にネクサスへ戻す（Q28703）
export function applyAttackStepNexusAsSpirit(state: GameState): void {
    if (state.phase !== "attack") return
    for (const pid of ["p1", "p2"] as const) {
        const player = state.players[pid]
        const activeEffects: Extract<import("../type").EffectDef, { kind: "nexusAsSpiritDuringAttackStep" }>[] = []
        for (const inst of effectSources(state, pid)) {
            const level = currentLevel(inst).level
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "nexusAsSpiritDuringAttackStep") continue
                if (!effectActiveOnBoard(state, pid, inst, effect, level)) continue
                activeEffects.push(effect)
            }
        }
        // 既に継続変換されていた個体のうち、有効な発生源が無くなったものを即座にネクサスへ戻す（Q28703）
        for (const inst of [...player.field.spirits]) {
            if (inst.asSpiritContinuousSource !== true) continue
            const stillActive = activeEffects.some((e) => e.nameContains === undefined || cardNameContains(inst, e.nameContains))
            if (stillActive) continue
            delete inst.asSpiritThisTurn
            delete inst.asSpiritAttackStepScoped
            delete inst.asSpiritContinuousSource
            delete inst.asSpiritCantCombine
            player.field.spirits.splice(player.field.spirits.indexOf(inst), 1)
            player.field.nexuses.push(inst)
            detachBravesOnLeave(state, pid, inst)
            // Q28703：アタック中に戻ったらアタック中スピリット無しの状態でバトル継続し、同一バトル中に再変換されてもアタッカーには戻らない
            if (state.battle && isAttacking(state, inst.instanceId)) {
                clearAttacker(state.battle, inst.instanceId)
            }
            log(state, `${player.name}の${getCard(inst.cardId).name}はネクサスに戻った。`)
        }
        for (const effect of activeEffects) {
            const minCores = effect.minCores ?? 1
            const targets = player.field.nexuses.filter(
                (n) =>
                    n.cores >= minCores &&
                    n.asSpiritThisTurn === undefined &&
                    (effect.nameContains === undefined || cardNameContains(n, effect.nameContains)),
            )
            if (targets.length === 0) continue
            noteCoverage(effect, "nexusAsSpiritDuringAttackStep")
            for (const nexus of targets) {
                player.field.nexuses.splice(player.field.nexuses.indexOf(nexus), 1)
                nexus.asSpiritThisTurn = {
                    cost: effect.cost,
                    family: [...effect.family],
                    levels: effect.spiritLevels.map((l) => ({ ...l })),
                }
                nexus.asSpiritAttackStepScoped = true
                nexus.asSpiritContinuousSource = true
                if (effect.cantCombine === true) nexus.asSpiritCantCombine = true
                player.field.spirits.push(nexus)
            }
            log(
                state,
                `${player.name}のネクサス${targets.length}つ（${targets.map((n) => getCard(n.cardId).name).join("・")}）は、アタックステップの間スピリットとして扱われる。`,
            )
        }
    }
}

// applyAttackStepNexusAsSpirit の戻し。asSpiritAttackStepScoped が付いた個体だけを field.nexuses へ戻す
// （通常のasSpiritThisTurn＝ターン限定はこの目印が無いのでここでは戻らず、endTurn側の既存ループが担当する）
// battleOnly＝バトルの終わり（clearBattle）の呼び出し。「このバトル中」の印（asSpiritBattleScoped）が付いた個体だけ戻す
export function revertAttackStepNexusAsSpirit(state: GameState, battleOnly = false): void {
    for (const pid of ["p1", "p2"] as const) {
        const field = state.players[pid].field
        for (const inst of [...field.spirits]) {
            if (inst.asSpiritAttackStepScoped !== true) continue
            if (battleOnly && inst.asSpiritBattleScoped !== true) continue
            delete inst.asSpiritThisTurn
            delete inst.asSpiritAttackStepScoped
            delete inst.asSpiritBattleScoped
            delete inst.asSpiritContinuousSource
            delete inst.asSpiritCantCombine
            field.spirits.splice(field.spirits.indexOf(inst), 1)
            field.nexuses.push(inst)
            detachBravesOnLeave(state, pid, inst)
            log(state, `${state.players[pid].name}の${getCard(inst.cardId).name}はネクサスに戻った。`)
        }
    }
}

// ステップの終わりの掃除。「このステップ中」の期間つき効果（until:"step"）を消し、ステップ限りでスピリット扱いにしたネクサスを戻す
// （効果で「このステップ中スピリットとして扱う」にしたもの。2026-10-11 ユーザー確認）。ステップが変わる箇所（toAttackPhase・endTurn）から呼ぶ
function endStepScoped(state: GameState): void {
    delete state.oncePerStepMagicFreeUsed
    revertAttackStepNexusAsSpirit(state)
    if (!state.timedEffects.some((r) => r.until === "step")) return
    state.timedEffects = state.timedEffects.filter((r) => r.until !== "step")
    refreshLevelAsOverrides(state)
}

// skipSteps の記録はメインステップの冒頭で消費するので、コア〜リフレッシュの区間では読むだけ
function stepSkippedByRule(state: GameState, pid: PlayerId, step: "core" | "draw" | "refresh" | "main"): boolean {
    if (step === "core" && state.skipCoreStepNow === true && pid === state.turnPlayer) return true
    return timedPlayerRules(state, pid).some((r) => r.type === "skipSteps" && r.steps.includes(step))
}

function isSkipStepsRecord(r: TimedRecord, pid: PlayerId): boolean {
    return r.until === "nextRefresh" && r.target.kind === "player" && r.target.pid === pid && r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")
}

// skipMainStep（BS18-054・BS28-065）は入れ替わりターンではリフレッシュより先にメインが来るため、
// refreshStepCore 経由ではなくメインステップ冒頭で直接判定して消費する
function isSkipMainStepRecord(r: TimedRecord, pid: PlayerId): boolean {
    return r.until === "nextRefresh" && r.target.kind === "player" && r.target.pid === pid && r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipMainStep")
}

// ドローステップのドロー本体（ターンプレイヤーと G47-22 の追加ドローステップで共有）
function runDrawStepGain(state: GameState, pid: PlayerId, extraCount = 0): void {
    const bonus = drawStepBonusFor(state, pid)
    const pendingDiscards = pid === state.turnPlayer ? (state.drawStepPendingDiscards ?? []) : []
    if (pid === state.turnPlayer) state.drawStepPendingDiscards = []
    draw(state, pid, 1 + bonus + extraCount, true)
    if (state.winner) return
    const handLen = state.players[pid].hand.length
    const totalDiscard = pendingDiscards.reduce(
        (sum, d) => sum + (d.minHandAfterDraw === undefined || handLen >= d.minHandAfterDraw ? d.count : 0),
        0,
    )
    if (totalDiscard > 0 && handLen > 0) {
        resolveAction(state, pid, null, { type: "moveCards", from: "hand", dest: "trash", count: Math.min(totalDiscard, handLen) })
    }
}

// G47-22（BS47-X04）：予約済みの相手ステップ再現を1ステップぶん消費する
function consumeMirrorOpponentStep(state: GameState, pid: PlayerId, step: "core" | "draw" | "refresh"): void {
    const entry = state.mirrorOpponentSteps?.[pid]
    if (!entry) return
    entry[step] = false
    if (!entry.core && !entry.draw && !entry.refresh) {
        delete state.mirrorOpponentSteps?.[pid]
        if (state.mirrorOpponentSteps && Object.keys(state.mirrorOpponentSteps).length === 0) {
            delete state.mirrorOpponentSteps
        }
    }
}

// リフレッシュステップの本体（N4・BS25-033-3）。ターンプレイヤーの通常の回復と、
// 「相手のリフレッシュステップに自分も行う」の追加の回復（BS25-033-3）で共有する。
// withStepRecords=false の追加の回復では「次のリフレッシュステップで」の記録（寿命 nextRefresh）を
// 使わない（Q4794：タイミングはあくまで『相手のリフレッシュステップ』）。ステップ誘発の発火は
// 呼び出し側（ターンプレイヤーの回復と追加の回復を済ませたあとに1回だけ）
function refreshStepCore(state: GameState, pid: PlayerId, withStepRecords: boolean, refreshedInstanceIds: Set<string>): void {
    const player = state.players[pid]
    // 「次のリフレッシュステップで」の記録（寿命 nextRefresh）は、このステップで読んで使い切る
    const nextRefresh = withStepRecords ? consumeNextRefreshRecords(state, pid) : []
    if (player.trashCores > 0) {
        const caps = nextRefresh.flatMap((r) => r.content.flatMap((c) => (c.type === "trashCoreReturnCap" ? [c.max] : [])))
        const trashReturnBlock = refreshTrashCoreReturnBlocked(state, pid)
        if (trashReturnBlock === "all") caps.push(0)
        const minus =
            nextRefresh.flatMap((r) => r.content.flatMap((c) => (c.type === "trashCoreReturnMinus" ? [c.amount] : []))).reduce((a, b) => a + b, 0) +
            refreshTrashCoreReturnMinusFor(state, pid)
        if (minus > 0) caps.push(Math.max(0, player.trashCores - minus))
        const cap = caps.length > 0 ? Math.min(...caps) : undefined
        // 案B-inside: トラッシュに[ソウルコア]があるときは、コアと一緒にリザーブへ戻す。
        // これを忘れると数値だけ戻って[ソウルコア]がただの通常コアに化けて消える（2026-10-06 修正）。
        // [ソウルコア]を戻せない効果（BS52-015_B の「リフレッシュステップで戻せない」／BS53-021 の「置けない」）のときは、通常コアだけを戻す
        const soulBlocked = soulCoreInTrash(player) && (trashReturnBlock === "soulCore" || soulCoreFromTrashBlocked(state, pid, "reserve"))
        const soulMoved = !soulBlocked && soulCoreInTrash(player) && (cap === undefined || cap >= 1)
        if (soulMoved) {
            moveSoulCore(player, { zone: "reserve" })
        }
        const movable = soulBlocked ? normalTrashOf(player) : player.trashCores
        const remainCap = cap !== undefined ? Math.max(0, cap - (soulMoved ? 1 : 0)) : undefined
        const moved = remainCap !== undefined ? Math.min(movable, remainCap) : movable
        player.reserve += moved
        player.trashCores -= moved
        const totalMoved = moved + (soulMoved ? 1 : 0)
        if (soulBlocked) {
            log(state, `トラッシュのコア${totalMoved}個をリザーブに戻した（効果により[ソウルコア]はトラッシュに残った）。`)
        } else if (cap !== undefined && player.trashCores > 0) {
            log(state, `トラッシュのコア${totalMoved}個をリザーブに戻した（制限により${player.trashCores}個は戻せなかった）。`)
        } else {
            log(state, `トラッシュのコア${totalMoved}個をリザーブに戻した。`)
        }
    }
    // リフレッシュステップの制限（BS11-X04 宝瓶神機アクア・エリシオン）
    const limits = refreshRestrictionsFor(state)
    // ループ中の回復で場が変わっても、ステップ開始時点の判定を使う
    const stepBlocked = new Set([...battlers(player), ...nexusInstances(player)].filter((i) => refreshBlockedByRule(state, pid, i, { by: "step" })).map((i) => i.instanceId))
    let firstRefreshed: CardInstance | undefined
    const refreshedGrandwalkers: CardInstance[] = []
    for (const inst of [...battlers(player), ...nexusInstances(player)]) {
        // noRefresh（スクルディア Lv1-2 の自分自身）を持つスピリットはこのステップで回復しない
        if (activeConstraints(state, pid, inst).some((c) => c.type === "noRefresh")) continue
        // 「次のリフレッシュステップで回復できない」（BS11-055）
        // all:true はルールとして置くので、発揮後に場に出たスピリットにも効く（SEMANTICS_AUDIT §3.12）
        if (nextRefresh.some((r) => r.content.some((c) => c.type === "cantRefresh") && ((r.target.kind === "instance" && r.target.instanceId === inst.instanceId) || (r.target.kind === "rule" && !nexusInstances(player).includes(inst) && matchesTarget(state, pid, inst, r.target.filter, r.target.selfInstanceId))))) continue
        const isNexus = nexusInstances(player).includes(inst)
        if (stepBlocked.has(inst.instanceId)) continue
        // 「合体していないスピリットは1体しか回復できない」ときは、ここでは回復させず
        // ステップ誘発のあとにまとめて1体だけ選ばせる（turnStartSegments の refresh）
        // 「合体していないスピリット」に当たるのはスピリットだけ（アルティメットは当たらない。ULTIMATE_PLAN B1。2026-11-29 ユーザー指摘）
        if (limits.onlyOneUncombined && !isNexus && !player.field.ultimates.includes(inst) && !instIsCombined(inst)) continue
        if (inst.isRested) refreshedInstanceIds.add(inst.instanceId)
        // 回復は refreshSpirit を通す（「このスピリットが回復したとき」＝onRefreshed を発火させる唯一の入口）
        if (refreshSpirit(state, pid, inst, undefined, { deferSideEvents: true })) {
            if (isGrandwalkerInst(state, pid, inst)) refreshedGrandwalkers.push(inst)
            if (!isNonTenshinGrandwalker(state, pid, inst) && !firstRefreshed) firstRefreshed = inst
        }
    }
    // フィールドにある疲労状態のマジックカードも自分のリフレッシュステップで回復する（Q7748）
    for (const magic of player.field.magics) {
        if (magic.isRested) {
            magic.isRested = false
            refreshedInstanceIds.add(magic.instanceId)
        }
    }
    if (firstRefreshed && !state.winner) fireRefreshedSideEvents(state, pid, firstRefreshed)
    for (const gw of refreshedGrandwalkers) if (!state.winner) fireGrandwalkerRefreshed(state, pid, gw)
}

// ターン開始処理のステップ列（start → core → draw → refresh → main）。
// 各ステップは内部で fireStepTriggers を呼ぶ。ステップ誘発が pendingChoice を立てた場合、
// driveTurnStart がそのステップの次から再開できるようステップ単位に分割してある。
// 各クロージャは state.turnPlayer が固定である前提で pid/player を捕捉する
// （ターン開始処理中にターンプレイヤーは変わらない。再開時は本関数を呼び直して捕捉し直す）。
function turnStartSegments(state: GameState): (() => void)[] {
    const pid = state.turnPlayer
    const player = state.players[pid]
    return [
        // スタートステップ
        () => {
            state.phase = "start"
            log(state, `―――― ターン${state.turn}：${player.name}のターン ――――`)
            // デッキ切れの敗北は「自分のスタートステップ開始時にデッキが0枚」のときだけ。0枚から引こうとしても負けにはならない
            // （公式マニュアル Eternal 版 VICTORY CONDITIONS・総合ルール 1-3-2-2。2026-11-12 ユーザー確認）
            if (player.deck.length === 0) {
                const winner = state.turnPlayer === "p1" ? "p2" : "p1"
                state.winner = winner
                log(state, `${player.name}のデッキが0枚のため、${state.players[winner].name}の勝利！`)
                return
            }
            // クロスシザースのコア数リンクは次の自分のスタートステップまで続く（2026-09-25 ユーザー確認）。指定し直す前に外す
            for (const nexus of player.field.nexuses) {
                delete nexus.coresLinkedTo
                delete nexus.coresOverride
            }
            // 「次の自分のスタートステップまで」の記録は、置いた側のスタートステップ開始時に切れる（BS39-RVX02）。
            // 「次の相手のスタートステップまで」の記録は、置いた側の相手のスタートステップ開始時に切れる（F47-18・BS47-075）
            state.timedEffects = state.timedEffects.filter(
                (r) => !(r.until === "nextOwnStart" && r.ownerPid === pid) && !(r.until === "nextOpponentStart" && r.ownerPid !== pid),
            )
            fireStepTriggers(state, "start")
        },
        // コアステップ①：コアを置くより前に発火する効果（「コアを置かないことで〜する」）。
        // ドローステップと同じ理由で区間を分けている（ここで選択待ちになると再開は次の区間＝コア置きから）。
        // 先攻1ターン目はコアステップ自体が存在しない（公式ルール）
        () => {
            state.phase = "core"
            state.coreStepSkipped = false
            if (state.turn === 1) return
            if (stepSkippedByRule(state, pid, "core")) return
            fireStepTriggers(state, "core", undefined, "enter", "before")
        },
        // コアステップ②：コア置き本体（coreStepReplace があれば置き換え確認／実行、無ければ coreStepBonus 込みで増加）
        () => {
            if (state.turn === 1) {
                log(state, `先攻1ターン目のためコアステップなし。`)
                return
            }
            if (stepSkippedByRule(state, pid, "core")) {
                log(state, `${player.name}はコアステップを行えない。`)
                return
            }
            if (state.coreStepSkipped) {
                log(state, `${player.name}は効果のコストとしてリザーブにコアを置かなかった。`)
            } else {
                runCoreStepGainOrReplace(state, pid)
            }
            // G47-22（BS47-X04）：次の相手のコアステップに自分も同じステップを行う（Q19553/Q19554）
            const other = opponentOf(pid)
            if (!state.pendingChoice && !state.winner && state.mirrorOpponentSteps?.[other]?.core) {
                consumeMirrorOpponentStep(state, other, "core")
                if (!extraTurnOrStepBlocked(state, other)) {
                    log(state, `${state.players[other].name}もコアステップを行った。`)
                    runCoreStepGainOrReplace(state, other)
                }
            }
        },
        // コアステップ③：コアを置いた後（または置き換えた後）に発火する効果
        () => {
            if (state.turn === 1 || stepSkippedByRule(state, pid, "core")) return
            const other = opponentOf(pid)
            if (state.mirrorOpponentSteps?.[other]?.core) {
                consumeMirrorOpponentStep(state, other, "core")
                if (!extraTurnOrStepBlocked(state, other)) {
                    log(state, `${state.players[other].name}もコアステップを行った。`)
                    runCoreStepGainOrReplace(state, other)
                    if (state.winner || state.pendingChoice) return
                }
            }
            fireStepTriggers(state, "core", undefined, "enter", "after")
        },
        // コアステップ④：2回目のコアステップの判定点（driveTurnStart が CORE_REPEAT_SEGMENT で処理）
        () => {
            delete state.skipCoreStepNow
        },
        // ドローステップ①：ドローより前に発火する効果（「ドローしないことで〜する」）。
        // ここで選択待ちになると、再開は**次の区間＝ドロー**からになるので、
        // 「発動を確認してからドローする／しない」が成立する（区間を分けているのはこのため）
        () => {
            state.phase = "draw"
            state.drawStepSkipped = false
            state.drawStepExtraCount = 0
            state.drawStepPendingDiscards = []
            if (stepSkippedByRule(state, pid, "draw")) return
            fireStepTriggers(state, "draw", undefined, "enter", "before")
        },
        // ドローステップ②：ドロー本体（先攻1ターン目も通常通りドローする。公式ルール）
        () => {
            if (stepSkippedByRule(state, pid, "draw")) {
                log(state, `${player.name}はドローステップを行えない。`)
                return
            }
            if (state.drawStepSkipped) {
                log(state, `${player.name}は効果のコストとしてドローしなかった。`)
            } else {
                runDrawStepGain(state, pid, state.drawStepExtraCount ?? 0)
            }
        },
        // ドローステップ③：ドロー後の破棄（CB08-X01）が選択待ちになっても、続きを飛ばさないように区間を分ける
        () => {
            if (stepSkippedByRule(state, pid, "draw")) return
            // G47-22（BS47-X04）：次の相手のドローステップに自分も同じステップを行う（Q19553/Q19554）
            const other = opponentOf(pid)
            if (state.mirrorOpponentSteps?.[other]?.draw) {
                consumeMirrorOpponentStep(state, other, "draw")
                if (!extraTurnOrStepBlocked(state, other)) {
                    log(state, `${state.players[other].name}もドローステップを行った。`)
                    runDrawStepGain(state, other)
                }
            }
        },
        // ドローステップ④：ドローの後に発火する効果
        () => {
            if (stepSkippedByRule(state, pid, "draw")) return
            fireStepTriggers(state, "draw", undefined, "enter", "after")
        },
        // ドローステップ⑤：追加ドローステップの判定点（driveTurnStart が DRAW_REPEAT_SEGMENT で処理。F47-8・BS47-038）
        () => {},
        // リフレッシュステップ①：コアを戻すより前に発火する効果（【呪縛】Q5939）。
        // コアステップ・ドローステップと同じく区間を分け、選択待ちなら再開はコア戻し本体から
        () => {
            state.phase = "refresh"
            if (stepSkippedByRule(state, pid, "refresh")) return
            fireStepTriggers(state, "refresh", undefined, "enter", "before")
        },
        // リフレッシュステップ②：トラッシュのコアをリザーブに戻し、全回復とコア戻し後のステップ誘発
        () => {
            if (stepSkippedByRule(state, pid, "refresh")) {
                log(state, `${player.name}はリフレッシュステップを行えない。`)
                return
            }
            const refreshedInstanceIds = new Set<string>()
            refreshStepCore(state, pid, true, refreshedInstanceIds)
            // BS25-033-3（N4）・G47-22（BS47-X04）：『相手のリフレッシュステップ』自分もリフレッシュステップを行う。
            // お互いの回復を済ませてからステップ誘発を1回だけ出す（2026-12-03 ユーザー確認の処理順）
            const other = opponentOf(pid)
            const mirroredRefresh = state.mirrorOpponentSteps?.[other]?.refresh === true
            if (mirroredRefresh) consumeMirrorOpponentStep(state, other, "refresh")
            const alsoRefresh = effectSources(state, other).some((source) => {
                const level = currentLevel(source).level
                return getCard(source.cardId).effects.some((effect) => {
                    if (effect.kind !== "alsoRefreshAtOpponentRefreshStep") return false
                    if (!effectActiveOnBoard(state, other, source, effect, level)) return false
                    noteCoverage(effect, "alsoRefreshAtOpponentRefreshStep")
                    return true
                })
            })
            if ((mirroredRefresh || alsoRefresh) && !extraTurnOrStepBlocked(state, other)) {
                log(state, `${state.players[other].name}もリフレッシュステップを行った。`)
                refreshStepCore(state, other, false, refreshedInstanceIds)
            }
            fireStepTriggers(state, "refresh", refreshedInstanceIds, "enter", "after")
            // 1体だけの回復は既存の refresh に委譲する（**どれを回復させるかはそのステップの
            // プレイヤーが選ぶ**。対話では選択待ちで中断し、非対話は実効BP最大を自動選択する。
            // ステップ誘発のあとに置くのは、中断するとこのステップの残りが走らなくなるため）
            if (refreshRestrictionsFor(state).onlyOneUncombined && !state.pendingChoice && !state.winner) {
                resolveAction(state, pid, null, { type: "refresh", filter: { uncombined: true } })
            }
        },
        // リフレッシュステップ終了時：ステップを行えたときだけ「次の『相手のリフレッシュステップ』が終了するまで」の記録を消す
        () => {
            if (!stepSkippedByRule(state, pid, "refresh")) {
                state.timedEffects = state.timedEffects.filter((r) => !(r.until === "nextOpponentRefreshEnd" && r.ownerPid !== pid))
            }
            endStepScoped(state)
        },
        // メインステップ
        () => {
            const skipMainByRecord = !state.extraMainStep && state.timedEffects.some((r) => isSkipMainStepRecord(r, pid))
            if (skipMainByRecord) state.timedEffects = state.timedEffects.filter((r) => !isSkipMainStepRecord(r, pid))
            const skipMain = state.skipMainStepNow === true || skipMainByRecord || stepSkippedByRule(state, pid, "main")
            const afterMain = nextStep({ ...state, phase: "main" })
            // 入れ替わりターンではメインの後にリフレッシュが控えるため skipSteps はリフレッシュ後まで残す。
            // 通常ターンではメインの時点でリフレッシュが済んでいるので、ここで使い切って消す（part1429）
            if (afterMain !== "refresh") {
                state.timedEffects = state.timedEffects.filter((r) => !isSkipStepsRecord(r, pid))
            }
            if (skipMain) {
                delete state.skipMainStepNow
                log(state, `${player.name}はメインステップを行えない。`)
                if (afterMain === "attack") {
                    if (attackStepUnavailable(state, pid)) endTurn(state)
                    else toAttackPhase(state)
                } else if (afterMain === "refresh") {
                    driveTurnStart(state, REFRESH_BEFORE_SEGMENT)
                } else if (afterMain === "end") {
                    endTurn(state)
                }
                return
            }
            state.phase = "main"
            state.priorityPlayer = pid
            state.isFlashTiming = false
            state.flashCount = 0
            // 「次の自分のメインステップまで」の記録は、置いた側のメインステップ開始時に切れる（F48-7・BS48-040）
            state.timedEffects = state.timedEffects.filter((r) => !(r.until === "nextOwnMainStep" && r.ownerPid === pid))
            fireStepTriggers(state, "main")
        },
    ]
}

export type AfterExtraStep = { mode: "attack" } | { mode: "continueExtraStep"; excludedKeys: string[] } | { mode: "resumeTurnStep"; nextStep: Phase }

// ターン開始処理のステップ列を fromIndex から順に実行する。
// ステップ処理後に pendingChoice が立っていたら（ステップ誘発が選択待ちを要求したら）、
// 次のステップ番号を**再開フレーム**に積んでそこで中断する（docs/design/RESUME_STACK.md）。
// 全ステップを完走したら levelAs を再計算する。
// until 指定時はその区間で止め、ドロー／リフレッシュならターン終了処理（または追加ステップの続き／追加アタック）へ戻る
export function driveTurnStart(state: GameState, fromIndex: number, until?: number, afterExtraStep?: AfterExtraStep): void {
    const canEndTurnNow = (): boolean =>
        state.endTurnPending === true && !state.winner && !state.pendingChoice && state.resumeStack.length === 0 && (state.declaredBursts?.length ?? 0) === 0
    // Q6081：ドローステップの通常ドロー（DRAW_GAIN_SEGMENT）の直前で予約されたときは通常ドローとその後の効果（DRAW_AFTER_SEGMENT）まで行ってから終了する
    if ((fromIndex < DRAW_GAIN_SEGMENT || fromIndex > DRAW_AFTER_SEGMENT) && canEndTurnNow()) {
        endTurnSkippingEndStep(state)
        return
    }
    const segments = turnStartSegments(state)
    const runSegment = (index: number): boolean => {
        segments[index]!()
        while (!state.winner && !state.pendingChoice && applyDeclaredBursts(state) > 0) {}
        if (state.winner) return false
        if (state.pendingChoice) {
            if (index === 0) state.startStepEndPending = true
            pushResumeFrames(state, [
                {
                    kind: "turnStart",
                    step: index + 1,
                    ...(until !== undefined ? { until } : {}),
                    ...(afterExtraStep !== undefined ? { afterExtraStep } : {}),
                },
            ])
            return false
        }
        if ((index < DRAW_BEFORE_SEGMENT || index >= DRAW_AFTER_SEGMENT) && canEndTurnNow()) {
            endTurnSkippingEndStep(state)
            return false
        }
        return true
    }
    // スタートステップ終了時の誘発と G47-25（BS47-X08）の追加アタックステップ移行。
    // 継続なら true、中断／勝敗／追加アタック移行なら false を返す
    const runStartStepEnd = (): boolean => {
        if (state.startStepEndPending === true || state.phase === "start") {
            delete state.startStepEndPending
            fireStepTriggers(state, "start", undefined, "end")
            while (!state.winner && !state.pendingChoice && applyDeclaredBursts(state) > 0) {}
            if (state.winner) return false
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "turnStart", step: CORE_BEFORE_SEGMENT }])
                return false
            }
            if (canEndTurnNow()) {
                endTurnSkippingEndStep(state)
                return false
            }
        }
        if (state.extraAttackStepAfterStartPending === true) {
            delete state.extraAttackStepAfterStartPending
            if (state.turn > 1 && !attackStepUnavailable(state, state.turnPlayer) && !extraTurnOrStepBlocked(state, state.turnPlayer)) {
                state.afterAttackResumeCore = true
                refreshLevelAsOverrides(state)
                toAttackPhase(state)
                return false
            }
        }
        return true
    }
    if (until === undefined && fromIndex === CORE_BEFORE_SEGMENT && (state.startStepEndPending === true || state.extraAttackStepAfterStartPending === true)) {
        if (!runStartStepEnd()) return
    }
    if (until !== undefined) {
        for (let i = fromIndex; i <= until; i++) {
            if (
                i === CORE_REPEAT_SEGMENT &&
                !stepSkippedByRule(state, state.turnPlayer, "core") &&
                tryRepeatCoreStep(state, state.turnPlayer)
            ) {
                i = CORE_BEFORE_SEGMENT - 1
                continue
            }
            if (
                i === DRAW_REPEAT_SEGMENT &&
                !stepSkippedByRule(state, state.turnPlayer, "draw") &&
                tryRepeatDrawStep(state, state.turnPlayer)
            ) {
                i = DRAW_BEFORE_SEGMENT - 1
                continue
            }
            if (!runSegment(i)) return
        }
    } else if (fromIndex <= MAIN_SEGMENT) {
        let step: TurnStartStep = stepOfSegment(fromIndex)
        let startIdx = fromIndex
        for (;;) {
            // FP18-16（PX18-02）：次の自分のターンのコア/メインステップがドローステップに変更されている場合、
            // 元のステップの代わりに通常のドローステップを丸ごと1回行い、終了後に本来の次ステップへ進む（Q18547/Q18549）
            if (startIdx === STEP_SEGMENT_RANGE[step][0]) {
                if (step === "core" && state.turn > 1 && state.stepsReplacedThisTurn?.core === "draw") {
                    const after = nextStep({ ...state, phase: "core" }) ?? "end"
                    log(state, `${state.players[state.turnPlayer].name}のコアステップはドローステップに変更された。`)
                    driveTurnStart(state, DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT, { mode: "resumeTurnStep", nextStep: after })
                    return
                }
                if (step === "main" && state.stepsReplacedThisTurn?.main === "draw") {
                    const after = nextStep({ ...state, phase: "main" }) ?? "end"
                    log(state, `${state.players[state.turnPlayer].name}のメインステップはドローステップに変更された。`)
                    driveTurnStart(state, DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT, { mode: "resumeTurnStep", nextStep: after })
                    return
                }
            }
            const [, stepEnd] = STEP_SEGMENT_RANGE[step]
            for (let i = startIdx; i <= stepEnd; i++) {
                if (
                    i === CORE_REPEAT_SEGMENT &&
                    !stepSkippedByRule(state, state.turnPlayer, "core") &&
                    tryRepeatCoreStep(state, state.turnPlayer)
                ) {
                    i = CORE_BEFORE_SEGMENT - 1
                    continue
                }
                if (
                    i === DRAW_REPEAT_SEGMENT &&
                    !stepSkippedByRule(state, state.turnPlayer, "draw") &&
                    tryRepeatDrawStep(state, state.turnPlayer)
                ) {
                    i = DRAW_BEFORE_SEGMENT - 1
                    continue
                }
                if (!runSegment(i)) return
            }
            if (step === "start" && !runStartStepEnd()) return
            if (step === "main") break
            const next = nextStep({ ...state, phase: step })
            if (next === "core" || next === "draw" || next === "refresh" || next === "main") {
                step = next
                startIdx = STEP_SEGMENT_RANGE[next][0]
                continue
            }
            if (next === "attack" && state.stepsReplacedThisTurn?.attack === "draw") {
                const afterAttack = nextStep({ ...state, phase: "attack" }) ?? "end"
                log(state, `${state.players[state.turnPlayer].name}のアタックステップはドローステップに変更された。`)
                driveTurnStart(state, DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT, { mode: "resumeTurnStep", nextStep: afterAttack })
                return
            }
            if (next === "attack" && attackStepUnavailable(state, state.turnPlayer)) {
                log(state, `${state.players[state.turnPlayer].name}は効果によりアタックステップを行えない。`)
                step = "main"
                startIdx = STEP_SEGMENT_RANGE.main[0]
                continue
            }
            refreshLevelAsOverrides(state)
            if (next === "attack") toAttackPhase(state)
            else if (next === "end") endTurn(state, "afterAttackEnd")
            return
        }
    }
    // 継続的なレベル置換（levelAs）をターン開始処理の最後に再計算する
    // （ジャグリーンのスピリット数条件・トパーズの流星のsourceMinLevelなど）
    refreshLevelAsOverrides(state)
    if (afterExtraStep?.mode === "attack") {
        state.endAttackStepAfterBattle = false
        delete state.endAttackStepReservations
        toAttackPhase(state)
        return
    }
    if (afterExtraStep?.mode === "continueExtraStep") {
        continueExtraStepAfterAttack(state, afterExtraStep.excludedKeys)
        return
    }
    if (afterExtraStep?.mode === "resumeTurnStep") {
        const next = afterExtraStep.nextStep
        if (next === "core" || next === "draw" || next === "refresh" || next === "main") {
            driveTurnStart(state, STEP_SEGMENT_RANGE[next][0])
            return
        }
        if (next === "attack") {
            if (state.stepsReplacedThisTurn?.attack === "draw") {
                const afterAttack = nextStep({ ...state, phase: "attack" }) ?? "end"
                log(state, `${state.players[state.turnPlayer].name}のアタックステップはドローステップに変更された。`)
                driveTurnStart(state, DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT, { mode: "resumeTurnStep", nextStep: afterAttack })
                return
            }
            if (attackStepUnavailable(state, state.turnPlayer)) {
                endTurn(state, "afterAttackEnd")
                return
            }
            toAttackPhase(state)
            return
        }
        if (next === "end") {
            endTurn(state, "afterAttackEnd")
            return
        }
    }
    // 追加のメインステップはプレイヤーに返す（ターン終了ボタンでエンドステップへ）
    if (until !== undefined && until !== MAIN_SEGMENT) endTurn(state)
}

// turnStartSegments の区間番号（BS15-X04 の追加ステップ・BS40-042 の2回目コアステップで使う）
type TurnStartStep = "start" | "core" | "draw" | "refresh" | "main"
const CORE_BEFORE_SEGMENT = 1
const CORE_REPEAT_SEGMENT = 4
const DRAW_BEFORE_SEGMENT = 5
const DRAW_GAIN_SEGMENT = 6
const DRAW_AFTER_SEGMENT = 8
const DRAW_REPEAT_SEGMENT = 9
const REFRESH_BEFORE_SEGMENT = 10
const REFRESH_END_SEGMENT = 12
const MAIN_SEGMENT = 13
const STEP_SEGMENT_RANGE: Record<TurnStartStep, readonly [number, number]> = {
    start: [0, 0],
    core: [CORE_BEFORE_SEGMENT, CORE_REPEAT_SEGMENT],
    draw: [DRAW_BEFORE_SEGMENT, DRAW_REPEAT_SEGMENT],
    refresh: [REFRESH_BEFORE_SEGMENT, REFRESH_END_SEGMENT],
    main: [MAIN_SEGMENT, MAIN_SEGMENT],
}
// ステップを途中で終えたときに、どの区間から続けるか。
// リフレッシュへは追加ドローステップの判定から、メインへは「リフレッシュステップ終了まで」の記録を消す区間から
export function firstSegmentOf(next: "core" | "draw" | "refresh" | "main"): number {
    return next === "refresh" ? DRAW_REPEAT_SEGMENT : next === "main" ? REFRESH_END_SEGMENT : STEP_SEGMENT_RANGE[next][0]
}
function stepOfSegment(index: number): TurnStartStep {
    if (index === 0) return "start"
    if (index <= CORE_REPEAT_SEGMENT) return "core"
    if (index <= DRAW_REPEAT_SEGMENT) return "draw"
    if (index <= REFRESH_END_SEGMENT) return "refresh"
    return "main"
}
const EXTRA_STEP_SEGMENTS = { コアステップ: [CORE_BEFORE_SEGMENT, CORE_REPEAT_SEGMENT - 1], ドローステップ: [DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT], リフレッシュステップ: [REFRESH_BEFORE_SEGMENT, REFRESH_END_SEGMENT], メインステップ: [MAIN_SEGMENT, MAIN_SEGMENT] } as const
const EXTRA_STEP_CHOICE_LABEL = { core: "コアステップ", draw: "ドローステップ", refresh: "リフレッシュステップ", main: "メインステップ" } as const

function tryRepeatDrawStep(state: GameState, pid: PlayerId): boolean {
    if (state.extraDrawStepDoneThisTurn === true) return false
    if (extraTurnOrStepBlocked(state, pid)) return false
    const player = state.players[pid]
    for (const inst of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "extraDrawStepAfterDrawStep") continue
            if (!effectActiveOnBoard(state, pid, inst, effect, level)) continue
            if (!ownAllBattlersNameIncludes(state, pid, effect.condition.ownAllBattlersNameIncludes)) continue
            noteCoverage(effect, "extraDrawStepAfterDrawStep")
            state.extraDrawStepDoneThisTurn = true
            log(state, `${getCard(inst.cardId).name}の効果で、${player.name}は追加でドローステップを1回行う。`)
            return true
        }
    }
    return false
}
export const EXTRA_STEP_OPTIONS = ["ドローステップ", "リフレッシュステップ", "メインステップ"] as const

// BS15-X04 Lv2・BSC23-024・BSC23-025・CB16-073：選んだステップを通常どおり丸ごと行う（そのステップの効果もすべて発揮する）
export function runExtraStep(state: GameState, option: string, afterExtraStep?: AfterExtraStep): void {
    if (option === "refreshAndAttack") {
        log(state, `${state.players[state.turnPlayer].name}は追加でリフレッシュステップとアタックステップを1回ずつ行う。`)
        driveTurnStart(state, EXTRA_STEP_SEGMENTS.リフレッシュステップ[0], EXTRA_STEP_SEGMENTS.リフレッシュステップ[1], { mode: "attack" })
        return
    }
    const range = EXTRA_STEP_SEGMENTS[option as keyof typeof EXTRA_STEP_SEGMENTS] ?? EXTRA_STEP_SEGMENTS.ドローステップ
    if (range[1] !== MAIN_SEGMENT) {
        const done = state.extraStepsDoneAfterAttack ?? []
        if (done.includes(option)) {
            log(state, `${state.players[state.turnPlayer].name}：${option}はこのアタックステップ終了後にすでに行われているため、重複して行えない。`)
            if (afterExtraStep?.mode === "continueExtraStep") continueExtraStepAfterAttack(state, afterExtraStep.excludedKeys)
            return
        }
        state.extraStepsDoneAfterAttack = [...done, option]
    }
    log(state, `${state.players[state.turnPlayer].name}は${option}を行う。`)
    if (range[1] === MAIN_SEGMENT) state.extraMainStep = true
    driveTurnStart(state, range[0], range[1], range[1] === MAIN_SEGMENT ? undefined : afterExtraStep)
}

// 自分の場のスピリット／アルティメット／ネクサスすべてが指定色1色だけか。
// 色は instColors（印刷色＋「◯色としても扱う」などの付与色）で見る。0体では不成立。
// ownFieldOnlyColor はアルティメットを見ないので、ここでは battlers＋nexuses で見る
function ownFieldStrictlyOnlyColor(state: GameState, pid: PlayerId, color: Color): boolean {
    const player = state.players[pid]
    const insts = [...battlers(player), ...referencedNexuses(player)]
    if (insts.length === 0) return false
    return insts.every((inst) => {
        const colors = instColors(inst)
        return colors.length === 1 && colors[0] === color
    })
}

// 自分の場のスピリット／アルティメット／ネクサスに指定したカード名がすべて揃っているか（完全一致）
function ownFieldHasNames(state: GameState, pid: PlayerId, names: string[]): boolean {
    const player = state.players[pid]
    const insts = [...battlers(player), ...referencedNexuses(player)]
    return names.every((name) => insts.some((inst) => getCard(inst.cardId).name === name))
}

type ExtraStepEffect = Extract<EffectDefTrigger, { kind: "extraStepAfterAttackStep" }>
type ExtraStepCandidate = { inst: CardInstance; effect: ExtraStepEffect; key: string }

export function extraStepKey(inst: CardInstance, effect: ExtraStepEffect): string {
    return effect.perInstance === true ? `${inst.instanceId}|${effect.id}` : `${getCard(inst.cardId).name}|${effect.id}`
}

function extraStepOptionsFor(effect: ExtraStepEffect): readonly string[] {
    if (effect.stepChoices !== undefined && effect.stepChoices.length > 0) {
        return effect.stepChoices.map((s) => EXTRA_STEP_CHOICE_LABEL[s])
    }
    return EXTRA_STEP_OPTIONS
}

function extraStepCostPayable(state: GameState, inst: CardInstance, effect: ExtraStepEffect): boolean {
    if (effect.cost === undefined) return true
    return unpayablePayReason(state, state.turnPlayer, { type: "pay", cost: effect.cost, then: { type: "noop" }, costOnly: true }, getCard(inst.cardId), inst) === null
}

function extraStepLabel(effect: ExtraStepEffect): string {
    if (effect.fixedStep === "refreshAndAttack") return "リフレッシュステップとアタックステップ"
    if (effect.fixedStep === "refresh") return "リフレッシュステップ"
    if (effect.fixedStep === "draw") return "ドローステップ"
    return "追加ステップ"
}

function extraStepConditionMet(state: GameState, inst: CardInstance, effect: ExtraStepEffect): boolean {
    if (!effect.condition) return true
    if ("ownFieldStrictlyOnlyColor" in effect.condition) return ownFieldStrictlyOnlyColor(state, state.turnPlayer, effect.condition.ownFieldStrictlyOnlyColor)
    if ("ownFieldHasNames" in effect.condition) return ownFieldHasNames(state, state.turnPlayer, effect.condition.ownFieldHasNames)
    if ("selfHasSoulCore" in effect.condition) return selfHasSoulCore(state, inst)
    if ("soulCoreIn" in effect.condition) return soulCoreInZone(state, state.turnPlayer, effect.condition.soulCoreIn)
    if ("count" in effect.condition) return countEffectCounter(state, state.turnPlayer, opponentOf(state.turnPlayer), inst, effect.condition.count) >= effect.condition.atLeast
    const _exhaustive: never = effect.condition
    return unknownCondition("extraStepAfterAttackStep", _exhaustive)
}

function extraStepLimitAvailable(state: GameState, inst: CardInstance, effect: ExtraStepEffect): boolean {
    const pid = state.turnPlayer
    if (effect.oncePerTurnByName === true) return !isOnceNameUsed(state, pid, inst.cardId, effect.id)
    if (effect.oncePerGameByName === true) return !(state.players[pid].usedOncePerGameNames ?? []).includes(getCard(inst.cardId).name)
    if (effect.noTurnLimit === true) return true
    return state.extraStepAfterAttackUsed !== true
}

function recordExtraStepUsage(state: GameState, inst: CardInstance, effect: ExtraStepEffect): void {
    const pid = state.turnPlayer
    if (effect.oncePerTurnByName === true) {
        markOnceNameUsed(state, pid, inst.cardId, effect.id)
        return
    }
    if (effect.oncePerGameByName === true) {
        const name = getCard(inst.cardId).name
        const names = state.players[pid].usedOncePerGameNames ?? []
        if (!names.includes(name)) state.players[pid].usedOncePerGameNames = [...names, name]
        return
    }
    if (effect.noTurnLimit !== true) state.extraStepAfterAttackUsed = true
}

// アタックステップ終了後の追加ステップ発生源をすべて集める（同名・同一効果は先頭1件にまとめる）
function extraStepSources(state: GameState, excludedKeys: readonly string[] = []): ExtraStepCandidate[] {
    if (extraTurnOrStepBlocked(state, state.turnPlayer)) return []
    const player = state.players[state.turnPlayer]
    const seen = new Set<string>(excludedKeys)
    const out: ExtraStepCandidate[] = []
    for (const inst of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "extraStepAfterAttackStep") continue
            if (!effectActiveOnBoard(state, state.turnPlayer, inst, effect, level)) continue
            const key = extraStepKey(inst, effect)
            if (seen.has(key)) continue
            if (!extraStepLimitAvailable(state, inst, effect)) continue
            if (!extraStepConditionMet(state, inst, effect)) continue
            if (!extraStepCostPayable(state, inst, effect)) continue
            seen.add(key)
            out.push({ inst, effect, key })
        }
    }
    return out
}

// 選んだ1件の extraStepAfterAttackStep を確認または実行する
export function executeExtraStepCandidate(
    state: GameState,
    inst: CardInstance,
    effect: ExtraStepEffect,
    excludedKeys: readonly string[],
    confirmed = false,
): void {
    const key = extraStepKey(inst, effect)
    const nextExcluded = excludedKeys.includes(key) ? [...excludedKeys] : [...excludedKeys, key]
    if (effect.optional === true && !confirmed && state.interactiveTargets) {
        suspend(state, {
            pid: state.turnPlayer,
            kind: "option",
            prompt: `${getCard(inst.cardId).name}：${extraStepLabel(effect)}を行いますか？`,
            candidates: [],
            options: ["行う", "行わない"],
            optional: true,
            extraStepChoice: {
                sourceInstanceId: inst.instanceId,
                effectId: effect.id,
                mode: "confirm",
                excludedKeys: [...excludedKeys],
            },
            action: { type: "noop" },
            selfInstanceId: inst.instanceId,
        })
        return
    }
    if (effect.cost !== undefined) {
        if (!extraStepCostPayable(state, inst, effect)) {
            continueExtraStepAfterAttack(state, nextExcluded)
            return
        }
        const srcCard = getCard(inst.cardId)
        resolveAction(state, state.turnPlayer, inst, effect.cost, undefined, srcCard.colors, srcCard.type, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId)
    }
    noteCoverage(effect, "extraStepAfterAttackStep")
    recordExtraStepUsage(state, inst, effect)
    if (effect.fixedStep === "refreshAndAttack") {
        runExtraStep(state, "refreshAndAttack")
        return
    }
    if (effect.fixedStep === "refresh") {
        runExtraStep(state, "リフレッシュステップ", { mode: "continueExtraStep", excludedKeys: nextExcluded })
        return
    }
    const choices = extraStepOptionsFor(effect)
    const done = state.extraStepsDoneAfterAttack ?? []
    const remainingChoices = choices.filter((c) => c === "メインステップ" || !done.includes(c))
    if (effect.fixedStep !== "draw" && remainingChoices.length === 0) {
        log(state, `${getCard(inst.cardId).name}：選べる追加ステップがすべて終了しているため、行えない。`)
        continueExtraStepAfterAttack(state, nextExcluded)
        return
    }
    if (effect.fixedStep === "draw" || !state.interactiveTargets) {
        const autoOption = effect.fixedStep === "draw" ? "ドローステップ" : (remainingChoices[0] ?? "ドローステップ")
        runExtraStep(state, autoOption, { mode: "continueExtraStep", excludedKeys: nextExcluded })
        return
    }
    suspend(state, {
        pid: state.turnPlayer,
        kind: "option",
        prompt: `${getCard(inst.cardId).name}：行うステップを選んでください`,
        candidates: [],
        options: [...remainingChoices],
        optional: false,
        extraStepChoice: {
            sourceInstanceId: inst.instanceId,
            effectId: effect.id,
            mode: "pickStep",
            excludedKeys: nextExcluded,
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
}

function runExtraStepAfterAttack(state: GameState, excludedKeys: readonly string[]): boolean {
    const candidates = extraStepSources(state, excludedKeys)
    if (candidates.length === 0) return false
    if (candidates.length === 1 || !state.interactiveTargets) {
        executeExtraStepCandidate(state, candidates[0]!.inst, candidates[0]!.effect, excludedKeys)
        return true
    }
    const orderCandidates = candidates.map((c) => ({
        sourceInstanceId: c.inst.instanceId,
        effectId: c.effect.id,
        key: c.key,
        label: `${getCard(c.inst.cardId).name}：${extraStepLabel(c.effect)}`,
    }))
    suspend(state, {
        pid: state.turnPlayer,
        kind: "option",
        prompt: "アタックステップ終了後：処理する効果を選んでください",
        candidates: [],
        options: orderCandidates.map((c) => c.label),
        optional: false,
        extraStepChoice: {
            sourceInstanceId: orderCandidates[0]!.sourceInstanceId,
            mode: "pickOrder",
            excludedKeys: [...excludedKeys],
            orderCandidates,
        },
        action: { type: "noop" },
        selfInstanceId: orderCandidates[0]!.sourceInstanceId,
    })
    return true
}

export function continueExtraStepAfterAttack(state: GameState, excludedKeys: readonly string[]): void {
    if (!runExtraStepAfterAttack(state, excludedKeys)) endTurn(state, "afterAttackEnd")
}

// ターン開始処理：start → core → draw → refresh を自動で進めて main で止める。
// 途中のステップ誘発が pendingChoice を立てた場合はそこで中断し、
// 再開フレーム（kind:"turnStart"）として再開スタックに載る
export function runTurnStart(state: GameState): void {
    const replaced = state.nextOwnStepsReplaced?.[state.turnPlayer]
    if (replaced) {
        state.stepsReplacedThisTurn = replaced
        delete state.nextOwnStepsReplaced![state.turnPlayer]
        if (Object.keys(state.nextOwnStepsReplaced!).length === 0) delete state.nextOwnStepsReplaced
    }
    driveTurnStart(state, 0)
}

// メインステップ → アタックステップ
export function toAttackPhase(state: GameState): void {
    // 先攻1ターン目はアタックステップが存在しない（公式ルール。2026-10-06 ユーザー指定）。
    // nextPhase / endTurn の通常経路ではここへ来ないが、forceEndMainStep 等の効果経由で来た場合は
    // メインステップの終了としてターン終了処理へ流す（endTurn 側もターン1を除外しているので再帰しない）
    if (state.turn === 1) {
        log(state, `先攻1ターン目のため、アタックステップは存在しない。`)
        endTurn(state)
        return
    }
    // アタックステップを経由した＝このターンには第2メインステップがまだ残っている（endTurn が消費する）。
    // 既に第2メインを行った後の再アタックステップ（BS10-008 アレス・ドラグーン）の後には第2メインを挟まない。
    // 旧カードの対戦には第2メインステップが無いので立てない（2026-10-15 ユーザー決定。standard 版から持ち込んだ仕組みは入口だけ閉じる）
    if (SECOND_MAIN_STEP && state.secondMainDone !== true) state.oweSecondMain = true
    delete state.gx08ExtraMain
    endStepScoped(state)
    state.phase = "attack"
    state.attackStepSeq = (state.attackStepSeq ?? 0) + 1
    // 「次の『相手のアタックステップ』開始時まで」は、記録を置いた側の相手がアタックステップに入った時点で切れる
    state.timedEffects = state.timedEffects.filter((r) => !(r.until === "nextOpponentAttackStep" && r.ownerPid !== state.turnPlayer))
    refreshLevelAsOverrides(state)
    log(state, `${state.players[state.turnPlayer].name}はアタックステップに移行した。`)
    // 器BJ：アタックステップ開始時に、対象のネクサスをスピリットとして扱う（BS13-048古代戦艦アルゴ・ゴレムLv2）
    applyAttackStepNexusAsSpirit(state)
    // F1012-34（CB12-X01・Q14088）：開始時効果を1つも解決する前に、相手のアタックステップ開始時バーストの宣言を聞く
    fireOpponentAttackStepStartBurst(state)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: state.turnPlayer, action: { type: "attackStepStartAfterBurst" } }])
        return
    }
    finishAttackStepStart(state)
}

export function finishAttackStepStart(state: GameState): void {
    fireStepTriggers(state, "attack")
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: state.turnPlayer, action: { type: "attackOwnSideTrigger" } }])
        return
    }
    runPendingAttackOwnSide(state)
}

// ターン終了処理：エンドステップを経て相手のターンを開始する
// ターン終了は区切りごとに進む。誘発が選択待ちを立てたら、そこで止めて「続きはここから」を再開スタックに積む
// （#437 F1：以前は終了時の誘発の選択待ちを無視して交代・相手のターン開始まで走り、選択と残りの誘発が相手のターンに解決された。
// 再開も頭からやり直していたので、エンドステップの誘発が2回出うる）
export type EndTurnStage = "start" | "afterAutoAttackEnter" | "afterAttackEnd" | "afterEndStep" | "afterTurnEndActions"
const END_TURN_STAGES: EndTurnStage[] = ["start", "afterAttackEnd", "afterEndStep", "afterTurnEndActions"]

export function endTurn(state: GameState, from: EndTurnStage = "start"): void {
    if (from === "afterAutoAttackEnter" && (state.battle ? state.battle.attackOwnSide !== undefined : validateEndTurn(state, state.turnPlayer) !== null)) return
    const at = from === "afterAutoAttackEnter" ? 0 : END_TURN_STAGES.indexOf(from)
    if (at < 1) {
        // 入れ替わりターンで BS15-X04 の追加メインステップを終えた：本来のメインステップへ進む
        if (state.phase === "main" && state.extraMainStep === true && state.afterAttackResumeMain === true) {
            endStepScoped(state)
            delete state.extraMainStep
            delete state.afterAttackResumeMain
            driveTurnStart(state, MAIN_SEGMENT)
            return
        }
        // 入れ替わりターンのメインステップ終了：リフレッシュステップ → エンドステップへ進む
        if (state.phase === "main" && nextStep(state) === "refresh") {
            endStepScoped(state)
            driveTurnStart(state, REFRESH_BEFORE_SEGMENT)
            return
        }
        // アタックする／しないに関わらず、アタックステップは必ず経由する（2026-09-17 ユーザー確認。smoke part343）。
        // メインステップから直接ターンを終了したときも、ここでアタックステップへ入って開始時の誘発を出してから
        // 終了時の誘発へ進む。「アタックステップは行えず」（BS10-108 ルナティックシール）のときだけ経由しない。
        // 開始時の誘発が選択待ちになったら、選択の解決後にこの関数をやり直す（そのときは phase が "attack"）
        // 第2メインステップ中と先攻1ターン目はアタックステップを経由しない（第2メイン→エンド、1ターン目はメイン→エンド）
        if (state.phase === "main" && nextStep(state) === "attack" && state.stepsReplacedThisTurn?.attack === "draw") {
            endStepScoped(state)
            const afterAttack = nextStep({ ...state, phase: "attack" }) ?? "end"
            log(state, `${state.players[state.turnPlayer].name}のアタックステップはドローステップに変更された。`)
            driveTurnStart(state, DRAW_BEFORE_SEGMENT, DRAW_AFTER_SEGMENT, { mode: "resumeTurnStep", nextStep: afterAttack })
            return
        }
        if (state.phase === "main" && nextStep(state) === "attack" && !attackStepUnavailable(state, state.turnPlayer)) {
            toAttackPhase(state)
            if (state.winner) return
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "endTurn", from: "afterAutoAttackEnter" }])
                return
            }
            if (state.battle ? state.battle.attackOwnSide !== undefined : validateEndTurn(state, state.turnPlayer) !== null) return
        }
        // 「アタックステップ終了時」の誘発（紫水晶の森Lv2）。エンドステップへ移る直前に、
        // まだ phase が "attack" のまま発火させる（『自分のアタックステップ』の turn/phase 判定を効かせるため）
        if (state.phase === "attack") fireStepTriggers(state, "attack", undefined, "end")
        if (state.winner) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "endTurn", from: "afterAttackEnd" }])
            return
        }
    }
    if (at < 2) {
        // 器BJ：アタックステップ終了時に、applyAttackStepNexusAsSpiritで変換したネクサスを元へ戻す
        // （extraAttackStepPendingでもう1回アタックステップへ戻る場合も、いったんここで戻してから
        // toAttackPhaseが改めて変換し直すので問題ない）
        endStepScoped(state)
        if (state.winner) return

        // アタックステップ終了後の効果（extraStepAfterAttackStep 等）より先にアタックステップを終え、
        // アタックステップ限定の効果（BS34-036 等）を無効にする（Q5681）
        const fromAttack = state.phase === "attack"
        const afterAttack = fromAttack ? nextStep(state) : null
        if (fromAttack) {
            delete state.inExtraAttackStep
            state.phase = afterAttack === "main" ? "main" : "end"
            refreshLevelAsOverrides(state)
        }
        if (fromAttack && afterAttack === "main") {
            state.afterAttackResumeMain = true
        }

        // GX08：アタックステップ終了後に、コア〜メインを順に行い、メインの後にもう1回アタックステップを行う。
        // 入れ替わりターンでも効果文の順（コア→ドロー→リフレッシュ→メイン→アタック）に行い、
        // そのアタック終了後に本来のメイン→リフレッシュ→エンドへ戻る
        if (fromAttack && state.extraTurnStepsPending === true) {
            delete state.extraTurnStepsPending
            if (!extraTurnOrStepBlocked(state, state.turnPlayer)) {
                delete state.afterAttackResumeMain
                state.gx08ExtraMain = true
                state.endAttackStepAfterBattle = false
                delete state.endAttackStepReservations
                log(state, `${state.players[state.turnPlayer].name}はコア・ドロー・リフレッシュ・メイン・アタックの各ステップを、もう1回ずつ行う。`)
                driveTurnStart(state, 1, MAIN_SEGMENT)
                return
            }
        }

        // BS15-X04 Lv2・BS34-032 Lv2・BSC23-024・BSC23-025：アタックステップ終了後・エンドステップの前に追加ステップを行う。
        // phase が attack＝アタックステップを経由したときだけ（行った後に戻ってきたときは draw/refresh/main）。
        // 複数候補があればターンプレイヤーが解決順を選び、1つを断ったりリフレッシュ後に戻ったときも残り候補を確認する
        if (fromAttack) {
            if (runExtraStepAfterAttack(state, [])) return
        }

        // G47-25（BS47-X08）：スタートステップ直後の追加アタックステップを終えたらコアステップへ進む
        if (state.afterAttackResumeCore === true) {
            delete state.afterAttackResumeCore
            state.endAttackStepAfterBattle = false
            delete state.endAttackStepReservations
            delete state.oweSecondMain
            refreshLevelAsOverrides(state)
            driveTurnStart(state, CORE_BEFORE_SEGMENT)
            return
        }

        // 入れ替わりターンのアタックステップ（および直後の追加ステップ）を終えたら本来のメインステップへ進む
        if (state.afterAttackResumeMain === true) {
            delete state.afterAttackResumeMain
            driveTurnStart(state, MAIN_SEGMENT)
            return
        }

        // 第2メインステップ（公式ルール。2026-10-06）: アタックステップの後にもう一度メインステップを行う。
        // toAttackPhase を通ったターンだけ（oweSecondMain）。先攻1ターン目はアタックステップ自体が無いため来ない。
        // BS15-X04 の追加ステップはこの前に終わる。移行したらターンプレイヤーへ返し、
        // 「ターン終了」で endTurn をやり直す（secondMainStep が立っているのでアタック経由はしない）
        if (state.oweSecondMain === true) {
            delete state.oweSecondMain
            state.secondMainStep = true
            state.secondMainDone = true
            state.phase = "main"
            state.priorityPlayer = state.turnPlayer
            state.isFlashTiming = false
            state.flashCount = 0
            state.timedEffects = state.timedEffects.filter((r) => !(r.until === "nextOwnMainStep" && r.ownerPid === state.turnPlayer))
            log(state, `${state.players[state.turnPlayer].name}は第2メインステップに移行した。`)
            fireStepTriggers(state, "main")
            return
        }

        state.phase = "end"
        const restartsBefore = state.gameRestartCount ?? 0
        fireStepTriggers(state, "end")
        if (state.winner) return
        if ((state.gameRestartCount ?? 0) !== restartsBefore) return // ゲームが再開された（新しい1ターン目は開始済み）。ターン終了の残りは行わない
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "endTurn", from: "afterEndStep" }])
            return
        }
    }
    if (at < 3) {

        // エンドステップを数える封印（BS10-108 ルナティックシール）を1つ減らす。
        // 「『自分のエンドステップ』に1個ずつボイドに置く」＝**発揮した側のエンドステップだけ**数える。
        // 0 になった封印は解ける。**ターン終了の一時状態リセットの対象ではない**（複数ターンにまたがる）
        if (state.endStepLocks.length > 0) {
            for (const lock of state.endStepLocks) {
                if (lock.pid !== state.turnPlayer) continue
                lock.remaining -= 1
                log(state, `${getCard(lock.cardId).name}：デッキの横のコアを1個ボイドに置いた。（残り${lock.remaining}個）`)
            }
            state.endStepLocks = state.endStepLocks.filter((l) => l.remaining > 0)
        }

        // デッキ横のコア（BS12-078カシオペアシール）：持ち主のエンドステップに1個ずつボイドへ戻す。
        // ボイドは残量を持たない無限の供給源なので、減らすだけでよい
        {
            const p = state.players[state.turnPlayer]
            if (p.deckSideCores > 0) {
                p.deckSideCores -= 1
                log(state, `${p.name}は、デッキの横のコア1個をボイドに置いた。（残り${p.deckSideCores}個）`)
            }
            if ((p.deckSideToReserveCores ?? 0) > 0) {
                p.deckSideToReserveCores = (p.deckSideToReserveCores ?? 0) - 1
                p.reserve += 1
                log(state, `${p.name}は、デッキの横のコア1個を自分のリザーブに置いた。（残り${p.deckSideToReserveCores}個）`)
            }
        }

        // noRefreshUntilOwnEndSteps（BS12-078カシオペアシール）：持ち主のエンドステップごとに1減らす
        for (const inst of battlers(state.players[state.turnPlayer])) {
            if ((inst.noRefreshUntilOwnEndSteps ?? 0) <= 0) continue
            inst.noRefreshUntilOwnEndSteps = (inst.noRefreshUntilOwnEndSteps ?? 0) - 1
        }

        // 「アタックステップとエンドステップを順番にもう1回ずつ行う」（BS10-008 火星神龍アレス・ドラグーン）。
        // ⚠️ **この位置でなければならない**：エンドステップの誘発を解決した直後で、
        // かつ下の一時状態のリセット群（tempBpBuff・turnVirtualInstances 等）より**前**。
        // 後ろに置くと、追加のアタックステップに入る前にこのターンの継続効果が消えてしまう。
        // ターンプレイヤーは交代せず、アタックステップへ戻して return する
        if (state.extraAttackStepPending === true && !attackStepSkippedFor(state, state.turnPlayer) && !extraTurnOrStepBlocked(state, state.turnPlayer)) {
            delete state.extraAttackStepPending
            // 第2メインステップから移行してきた場合はフラグを片付ける（ここはクリーンアップより前で return するため）
            delete state.secondMainStep
            // 前のアタックステップで立った「バトル終了時に畳む」フラグは役目を終えているので落とす
            // （残すと追加ステップの最初のバトルで即座に終了してしまう）
            state.endAttackStepAfterBattle = false
            delete state.endAttackStepReservations
            log(state, `${state.players[state.turnPlayer].name}はアタックステップとエンドステップを、もう1回ずつ行う。`)
            state.inExtraAttackStep = true
            toAttackPhase(state)
            return
        }

        // 「エンドステップに自分のデッキの下に戻す」（BS05トランスマイグレーションで召喚した個体）。
        // エンドステップの誘発効果からは見えている状態にしたいので、fireStepTriggers の**後**に処理する。
        // 戻す処理中に配列が変わるのでスナップショットを取ってから回す
        for (const pid of ["p1", "p2"] as const) {
            for (const inst of battlers(state.players[pid])) {
                if (inst.returnToDeckBottomAtEndStep) returnSpiritToDeckBottom(state, pid, inst)
                else if (inst.faceDownCardId !== undefined && inst.faceDownReturnAtEachEndStep) returnSpiritToHand(state, pid, inst)
            }
        }

        resetPerTurnPlayerState(state)
        // atTurnEnd（BS16-068）：エンドステップの誘発の後・このターンの期間つき効果を消す前に、
        // 記録した順で解決する（発生源が場を離れていても解決する。Q22394〜Q22396）
        if (state.turnEndActions && state.turnEndActions.length > 0) {
            // atEndStep の印つきはエンドステップの列で解決済み（stepTriggers）。ここでは扱わない
            const items = state.turnEndActions.filter((r) => r.atEndStep !== true)
            state.turnEndActions = []
            resolveInOrder(state, items, {
                resolve: (item) => {
                    emitReservedNotice(state, item.ownerPid, item.sourceCardId, "ターン終了時")
                    resolveAction(state, item.ownerPid, null, item.action, undefined, undefined, undefined, undefined, undefined, item.sourceCardId)
                },
                frame: (item) => ({ kind: "action", selfInstanceId: null, actorPid: item.ownerPid, action: item.action }),
            })
            if (state.winner) return
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "endTurn", from: "afterTurnEndActions" }])
                return
            }
        }
    }
    // 遅延アタックステップ終了フラグ（サイレントウォール）もリセット
    state.endAttackStepAfterBattle = false
    delete state.endAttackStepReservations
    delete state.endTurnPending
    // このターン限りの全体制約（ヘビィゲート）もリセット
    // バトル限定の記録も、バトルが成立しないまま終わる経路のためにここで消す
    // 「次のリフレッシュステップで」等の記録だけはターンをまたいで残す（ただしこのターンプレイヤーの skipSteps はターン終了で消費）
    state.timedEffects = state.timedEffects.filter((r) => !isSkipStepsRecord(r, state.turnPlayer) && (r.until === "game" || r.until === "nextRefresh" || r.until === "nextOpponentRefreshEnd" || r.until === "nextOpponentAttackStep" || r.until === "nextOwnStart" || r.until === "nextOwnMainStep" || r.until === "nextOpponentStart" || ((r.until === "nextOpponentTurn" || r.until === "nextOpponentEndStep") && r.ownerPid === state.turnPlayer) || (r.until === "nextOwnEndStep" && r.ownerPid !== state.turnPlayer)))
    refreshLevelAsOverrides(state)
    delete state.extraStepAfterAttackUsed
    delete state.extraStepsDoneAfterAttack
    delete state.stepsReplacedThisTurn
    delete state.extraDrawStepDoneThisTurn
    delete state.extraMainStep
    delete state.gx08ExtraMain
    delete state.inExtraAttackStep
    delete state.afterAttackResumeMain
    delete state.extraAttackStepAfterStartPending
    delete state.afterAttackResumeCore
    delete state.startStepEndPending
    delete state.secondMainStep
    delete state.oweSecondMain
    delete state.extraTurnStepsPending
    delete state.secondMainDone
    delete state.skipCoreStepNow
    delete state.skipMainStepNow
    // このターン限りのトリガー抑止（ユーサネイジア）もリセット
    // このターンのアタック回数（「最初のアタック」判定用）もリセット
    state.attacksThisTurn = 0
    state.blocksThisTurn = 0
    // BS10-047：「次にアタックした」はターンをまたがないので、直前のアタック宣言の記録もリセット
    delete state.lastAttackerCombinedPid
    delete state.prevAttackerCombinedPid
    // このターンの「ブロックされない」無視（レッドウォール）もリセット
    // このターンの「ブロック時→アタック時」の書き換え（アタックシフト）もリセット
    // このターンのマジック使用回数（作戦参謀フォクシンのoncePerTurnAll用）もリセット
    state.magicUsedThisTurn = { p1: 0, p2: 0 }
    state.accelUsedThisTurn = { p1: 0, p2: 0 }
    delete state.handSwapKeywordUsedThisTurn
    delete state.handSwapKeywordLimitThisTurn
    delete state.magicIdsUsedThisTurn
    delete state.lifeLostThisTurn
    delete state.summonsThisTurn
    delete state.kourinsThisTurn
    delete state.magicEffectsUsedByName
    delete state.ownSpiritDestroyedThisTurn
    delete state.ownSpiritDestroyedByBattleThisTurn
    delete state.spiritVanishedThisTurn
    delete state.oppSpiritRemovedByEffectThisTurn
    delete state.ownSpiritDestroyedByOwnEffectColors
    delete state.ownSpiritWithOnDestroyDestroyedByOwnEffect
    delete state.selfSummonCostUsedNames
    // このターンの相手効果によるミル累計（侵されざる聖域Lv2のmillCap perTurn用）もリセット
    state.millCountThisTurn = { p1: 0, p2: 0 }
    delete state.millCountThisTurnBrave
    state.coreGainCountThisTurn = { p1: 0, p2: 0 }
    state.coreGainCountByEffect = {}
    state.grandwalkerCoreGainThisTurn = {}
    state.millCountThisTurnMutual = { p1: 0, p2: 0 }

    // PX18 時統べる幻龍神アマテラス：atTurnEnd（ターン終了時効果）の解決で extraAttackStep が
    // 予約された場合の消費。BS10-008（ステップ誘発）の消費は上のエンドステップ誘発の直後で行うが、
    // atTurnEnd はさらにその後（上の atTurnEnd ブロック）で初めて解決されるため、そこで立った
    // 予約はここで消費する（公式Q&A Q18465：エンドステップの後にアタックステップとエンドステップを
    // 1回ずつ足す。Q18467：最初のエンドステップでターン中続く効果はすべて切れるので、
    // この位置＝一時状態のリセット群をまたいでからアタックステップへ戻す）
    if (state.extraAttackStepPending === true && !attackStepSkippedFor(state, state.turnPlayer) && !extraTurnOrStepBlocked(state, state.turnPlayer)) {
        delete state.extraAttackStepPending
        log(state, `${state.players[state.turnPlayer].name}はアタックステップとエンドステップを、もう1回ずつ行う。`)
        state.inExtraAttackStep = true
        toAttackPhase(state)
        return
    }

    log(state, `${state.players[state.turnPlayer].name}はターンを終了した。`)
    // 追加ターンの列に積みがあれば先頭の人、無ければ最後の通常ターンプレイヤーの反対へ渡す
    advanceTurnPlayer(state)
    state.turn += 1
    runTurnStart(state)
}

// ターン終了時に両プレイヤーの「このターンの間」の状態を片付ける共通処理（endTurn と endTurnSkippingEndStep の両方で使う）
function resetPerTurnPlayerState(state: GameState): void {
    for (const pid of ["p1", "p2"] as const) {
        state.players[pid].tempHandKeywordGrants = []
        delete state.players[pid].minAttackCostThisTurn
        delete state.players[pid].maxAttackSymbolsThisTurn
        // このターンだけの仮想発生源（マジックが貸した継続効果）もリセット（BS05リアニメイト。TURN_EFFECT_SOURCES.md §4.2）
        state.players[pid].turnVirtualInstances = []
        // 「ターンに1回、ブロックしても疲労しない」の消費記録（BS07ブリシンガメンの首飾りLv2）
        state.players[pid].noRestWhenBlockingUsedThisTurn = []
        state.players[pid].payAssistUsedThisTurn = []
        delete state.players[pid].lifeGuardTurnTotalUsed
        delete state.players[pid].turnEffectDrawBonuses
        delete state.players[pid].turnEffectDrawBonusUsedEffectIds
        // バーストのセットはターン1回（docs/design/BURST.md。setBurstFromHandはこの制限を受けない）
        state.players[pid].burstSetThisTurn = false
        // 「このバトルの間」の貸与は clearBattle で切れるのが本筋だが、バトルが成立しないまま
        // ターンが終わる経路のために念のためここでも空にする（lendSelfThisBattle）
        state.players[pid].battleVirtualInstances = []
        for (const inst of battlers(state.players[pid])) {
            delete inst.attackedThisTurn
            inst.blockConstraintNegatedThisTurn = false
            inst.tempAlsoCosts = []
            delete inst.lifeDealtThisTurn
            delete inst.lifeDealtGuardedThisTurn
        }
        for (const inst of nexusInstances(state.players[pid])) {
            delete inst.lifeDealtThisTurn
            delete inst.lifeDealtGuardedThisTurn
        }
        for (const gw of state.players[pid].field.grandwalkers) {
            delete gw.tenshin
            delete gw.attackedThisTurn
        }
    }
    for (const pid of ["p1", "p2"] as const) {
        const field = state.players[pid].field
        for (const inst of [...field.spirits]) {
            if (inst.asSpiritThisTurn === undefined) continue
            delete inst.asSpiritThisTurn
            delete inst.asSpiritAttackStepScoped
            field.spirits.splice(field.spirits.indexOf(inst), 1)
            field.nexuses.push(inst)
            detachBravesOnLeave(state, pid, inst)
            log(state, `${state.players[pid].name}の${getCard(inst.cardId).name}はネクサスに戻った。`)
        }
    }
}

// 効果で今のターンをただちに終了させる（BS37-X06 維持神ヴィシューテン。Q6077・Q6078：エンドステップを行わず終了する）
export function endTurnSkippingEndStep(state: GameState): void {
    delete state.endTurnPending
    if (state.battle) clearBattle(state)
    state.isFlashTiming = false
    state.flashCount = 0
    delete state.extraAttackStepPending
    delete state.turnEndActions
    endStepScoped(state)
    resetPerTurnPlayerState(state)
    endTurn(state, "afterTurnEndActions")
}

// pid の「次のリフレッシュステップで」の記録（寿命 nextRefresh）を一覧から取り除いて返す。
// 対象はそのプレイヤー自身か、そのプレイヤーのフィールドにいる個体。場を離れた個体への記録もここで捨てる
function consumeNextRefreshRecords(state: GameState, pid: PlayerId): TimedRecord[] {
    const onField = new Set([...battlers(state.players[pid]), ...nexusInstances(state.players[pid])].map((i) => i.instanceId))
    const anyField = new Set((["p1", "p2"] as PlayerId[]).flatMap((p) => [...battlers(state.players[p]), ...nexusInstances(state.players[p])].map((i) => i.instanceId)))
    const mine = (r: TimedRecord): boolean =>
        r.until === "nextRefresh" &&
        !(isSkipStepsRecord(r, pid) && r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps" && c.rule.steps.includes("main"))) &&
        !isSkipMainStepRecord(r, pid) &&
        ((r.target.kind === "player" && r.target.pid === pid) || (r.target.kind === "rule" && r.target.pid === pid) || (r.target.kind === "instance" && (onField.has(r.target.instanceId) || !anyField.has(r.target.instanceId))))
    const used = state.timedEffects.filter(mine)
    state.timedEffects = state.timedEffects.filter((r) => !mine(r))
    return used
}
