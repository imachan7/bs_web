// スピリット・ネクサスの疲労処理
import { referencedNexuses } from "../../../../shared/rules/grandwalker"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { entryActive } from "../../../../shared/rules/effectStop"
import { trashCardEffectsDisabled, battlers, pierces, type Pierce } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardInstance, CardType, GameState, PlayerId } from "../../type"
import { currentLevel, getCard, log, opponentOf, requestTrashReturn } from "../GameState"
import { emitEvent } from "../EffectModules"
import { fireTrigger } from "../triggers"
import { preventExhaustByPay } from "./exhaustPrevent"
import { exhaustBoardResistance, exhaustCauseActor, exhaustDenial, type ExhaustCause } from "../exhaustGate"
import { heavyExhaustConversionSource } from "../../../../shared/rules/exhaustGate"
import { boardResistanceAgainst } from "../../../../shared/rules/resistance"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { collectExhaustedRebirths, collectOwnRefreshedRebirths, resolveWithRebirths } from "../rebirth"
import type { CollectedTrigger } from "../blockDeclared"
import { randomId } from "../../../../shared/randomId"
import { fireGrandwalkerRefreshed, isGrandwalkerInst, isNonTenshinGrandwalker } from "../grandwalker/refreshEvents"
import { effectSources, instAllCosts, instColors, instFamilies, instHasColor, refreshBlocked, refreshBlockedByMark } from "../../../../shared/rules"

// コアを置いた履歴を記録する（召喚時の維持コア配置は呼ばない Q11719）。
// 同ターン内に後から自分の効果で置かれても上書きされないよう、自分の効果以外（!byOwnEffect）のときだけターン番号を残す
export function recordCorePlaced(state: GameState, inst: CardInstance, byOwnEffect: boolean): void {
    if (!byOwnEffect) inst.corePlacedByNonOwnEffectTurn = state.turn
}

export function checkExhaustOnCoreChange(
    state: GameState,
    affectedPid: PlayerId,
    affectedInst: CardInstance,
    opts: { viaEffect: boolean; isRemoval: boolean } = { viaEffect: false, isRemoval: false },
): void {
    if (affectedInst.isRested) return
    // 発生源は「対象から見た相手」側が既定（夢魔の寝所／魔影街）。
    // scope:"any" の効果（ルビーの太陽Lv2＝陣営の指定が無い）は対象自身の陣営からも効く
    const sourcePids: PlayerId[] = [opponentOf(affectedPid), affectedPid]
    for (const sourcePid of sourcePids) {
        for (const source of effectSources(state, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "exhaustOnManualCoreAdd") continue
                if (!entryActive(state, sourcePid, source, effect, level)) continue
                if (sourcePid === affectedPid && effect.scope !== "any") continue
                if (effect.trigger === "nonSummon") {
                    // 召喚の維持コア配置は placeSummonedSpirit がこの検査を呼ばないため、ここへ来る置きはすべて「召喚のため以外」。
                    // カード記載の『相手のメインステップ』＝対象側がターンプレイヤーのメインステップだけ
                    if (opts.isRemoval) continue
                    if (state.phase !== "main" || state.turnPlayer !== affectedPid) continue
                } else {
                    const wantsEffect = effect.trigger === "effect"
                    if (wantsEffect !== opts.viaEffect) continue
                    if (opts.isRemoval && !effect.onRemove) continue
                    if (!opts.viaEffect && !effect.anyPhase && state.phase !== "main") continue
                }
                if (effect.colorFilter !== undefined && !instHasColor(affectedInst, effect.colorFilter)) continue
                // この疲労は発生源の効果なので、装甲系統・効果耐性を判定する（#1627。
                // 発生源の色を渡さないと【装甲】/【重装甲】/【超装甲】を判定できない）。
                // 自分の発生源（scope:"any"）は相手限定の耐性に当たらない
                const resisted = boardResistanceAgainst(state, affectedPid, affectedInst, {
                    op: "exhaust",
                    scope: "area",
                    actorPid: sourcePid,
                    sourceType: getCard(source.cardId).type,
                    sourceColors: instColors(source),
                    sourceInstanceId: source.instanceId,
                    sourceCardId: source.cardId,
                })
                if (resisted) {
                    log(
                        state,
                        `${getCard(affectedInst.cardId).name}は${getCard(source.cardId).name}の効果を受けなかった（${resisted.label}）。`,
                    )
                    continue
                }
                log(
                    state,
                    `${getCard(source.cardId).name}の効果で、${getCard(affectedInst.cardId).name}は疲労した。`,
                )
                noteCoverage(effect, "exhaustOnManualCoreAdd")
                exhaustSpirit(state, affectedPid, affectedInst, {
                    kind: "effect",
                    source: {
                        actorPid: sourcePid,
                        sourceType: getCard(source.cardId).type,
                        sourceColors: instColors(source),
                        sourceInstanceId: source.instanceId,
                        sourceCardId: source.cardId,
                        extraSourceTypes: undefined,
                        scope: "area",
                        pierce: null,
                    },
                })
                return
            }
        }
    }
}

// 疲労を止めるものがあるか（exhaustDenial・盤面耐性・コスト支払いによる疲労防止）。止まったら true
function exhaustBlocked(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): boolean {
    const denied = exhaustDenial(state, { ownerPid, target: inst, cause })
    if (denied) {
        log(state, `${getCard(inst.cardId).name}は疲労しなかった（${denied}）。`)
        return true
    }
    const resisted = exhaustBoardResistance(state, ownerPid, inst, cause)
    if (resisted) {
        log(state, `${getCard(inst.cardId).name}は効果を受けなかった（${resisted}）。`)
        return true
    }
    const { actorPid: causePid, sourceType: causeType } = exhaustCauseActor(cause)
    const bofu = cause.kind === "effect" ? cause.bofu : undefined
    if (
        cause.kind === "effect" &&
        !pierces(cause.source.pierce, null, getCard(inst.cardId).type) &&
        !cause.skipPrevention &&
        causeType !== undefined &&
        preventExhaustByPay(state, ownerPid, inst, {
            causePid,
            causeType,
            bofuSourcePid: bofu?.pid,
            bofuSourceInstanceId: bofu?.instanceId,
            sourceColors: cause.source.sourceColors,
            effectSourceInstanceId: cause.source.sourceInstanceId,
            sourceCardId: cause.source.sourceCardId,
            extraSourceTypes: cause.source.extraSourceTypes,
            scope: cause.source.scope,
        })
    )
        return true
    return false
}

// 疲労したことを知らせる（相手効果で疲労させたとき・疲労したときの誘発）
function notifySpiritExhausted(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): void {
    const { actorPid: causePid, sourceType: causeType } = exhaustCauseActor(cause)
    // 「自分のスピリット/ブレイヴの効果で相手のスピリットを疲労させたとき」（BS20-069）。効果1回の解決につき1回：
    // 選択待ちをまたいでも1回に数えるため、印は state に置き、一番外側の効果を解決し終えた時点で消す（EffectModules の resolveAction）
    if (
        cause.kind === "effect" &&
        (causeType === "spirit" || causeType === "brave" || causeType === "magic") &&
        ownerPid !== causePid &&
        state.enemyExhaustNotifiedPid !== causePid
    ) {
        state.enemyExhaustNotifiedPid = causePid
        // 「このスピリットの効果で疲労させたとき」（bySelfEffectOnly。P13-11）が原因の個体を見られるよう、解決中の効果の発生源を渡す
        const causeInstanceId = state.currentEffectSource?.pid === causePid ? state.currentEffectSource.instanceId : undefined
        fireFieldEventTriggers(state, causePid, "opponentSpiritExhaustedByOwnSpiritEffect", { pid: ownerPid, inst }, undefined, undefined, undefined, { causeType, ...(state.currentEffectSource?.pid === causePid && state.currentEffectSource.extraSourceTypes !== undefined ? { causeExtraTypes: state.currentEffectSource.extraSourceTypes } : {}), ...(causeInstanceId !== undefined ? { sourceInstanceId: causeInstanceId } : {}) })
    }
    fireExhaustedTriggers(state, ownerPid, inst, cause)
}

// スピリットを疲労させる唯一の入口。すでに疲労していれば何もしない（誘発も起きない）。
// 実際に疲労したときだけ「疲労したとき」のフィールドイベントを発火する。
// アタック宣言・ブロック宣言・効果による疲労のいずれもここを通す
// （疲労の代入が13箇所に散っていて誘発点が無かったのを 2026-08-07 に一元化）。
// 原因（ExhaustCause）は必須で、効果のときは入口で exhaustDenial と盤面耐性まで見る（#1641）
export function exhaustSpirit(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): boolean {
    // 破壊待機状態のカードは**疲労できない**（docs/design/TIMING_CHART.md §1.5）
    if (isTrashWaiting(inst)) return false
    if (inst.isRested) return false
    if (exhaustBlocked(state, ownerPid, inst, cause)) return false
    const bofu = cause.kind === "effect" ? cause.bofu : undefined
    // 「自分の効果で疲労する相手のスピリットすべてを、重疲労させる」（BSC32-003）の置換はこの入口1か所
    const heavySource = heavyExhaustConversionSource(state, ownerPid, inst, cause)
    inst.isRested = true
    if (heavySource !== null) {
        inst.heavyRested = true
        log(state, `${getCard(heavySource.cardId).name}の効果で、${getCard(inst.cardId).name}は疲労のかわりに重疲労した。`)
    }
    if (cause.kind === "effect") emitEvent(state, { type: "exhaust", pid: ownerPid, cardName: getCard(inst.cardId).name, instanceId: inst.instanceId })
    if (bofu !== undefined && ownerPid !== bofu.pid) {
        state.bofuExhaustedThisBattle.push({
            pid: ownerPid,
            instanceId: inst.instanceId,
            ...(bofu.instanceId !== undefined ? { bofuSourceInstanceId: bofu.instanceId } : {}),
        })
        fireFieldEventTriggers(state, bofu.pid, "ownBofuExhausted", { pid: ownerPid, inst })
    }
    notifySpiritExhausted(state, ownerPid, inst, cause)
    return true
}

// ネクサスを疲労させる入口（スピリットの exhaustSpirit に対応）。ネクサスの疲労は経路が散っていたので、
// 発火点（ownNexusExhausted。26RBS01-108「このネクサスが疲労した時」）をここに集めた
export function exhaustNexus(state: GameState, ownerPid: PlayerId, nexus: CardInstance, cause: ExhaustCause): boolean {
    if (nexus.isRested) return false
    const denied = exhaustDenial(state, { ownerPid, target: nexus, cause })
    if (denied) {
        log(state, `${getCard(nexus.cardId).name}は疲労しなかった（${denied}）。`)
        return false
    }
    const resisted = exhaustBoardResistance(state, ownerPid, nexus, cause)
    if (resisted) {
        log(state, `${getCard(nexus.cardId).name}は効果を受けなかった（${resisted}）。`)
        return false
    }
    nexus.isRested = true
    fireExhaustedTriggers(state, ownerPid, nexus, cause)
    return true
}

// 重疲労させる唯一の入口。回復状態からでも直接重疲労になる（疲労を経由するので「疲労したとき」の誘発は起きる。
// 2026-10-08 ユーザー確定）。すでに重疲労なら何もしない
export function heavyExhaustSpirit(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): void {
    if (isTrashWaiting(inst) || inst.heavyRested) return
    // 【転神】していない創界神ネクサスおよび通常ネクサス（F53B-7・BS53-X03）はネクサスの疲労として扱い、スピリットの疲労の誘発を起こさない
    const asNexus = isNonTenshinGrandwalker(state, ownerPid, inst) || (getCard(inst.cardId).type === "nexus" && inst.tenshin === undefined)
    const wasRested = inst.isRested
    if (!wasRested) (asNexus ? exhaustNexus : exhaustSpirit)(state, ownerPid, inst, cause)
    if (!inst.isRested) return
    const blocked = (): boolean =>
        asNexus
            ? (exhaustDenial(state, { ownerPid, target: inst, cause }) ?? exhaustBoardResistance(state, ownerPid, inst, cause)) !== null
            : exhaustBlocked(state, ownerPid, inst, cause)
    if (wasRested && blocked()) return
    inst.heavyRested = true
    if (wasRested) (asNexus ? fireExhaustedTriggers : notifySpiritExhausted)(state, ownerPid, inst, cause)
    if (asNexus) return
    const { actorPid: causePid, sourceType: causeType } = exhaustCauseActor(cause)
    if (cause.kind === "effect" && causeType !== undefined && causePid !== ownerPid) returnTrashOnHeavyExhaust(state, causePid)
}

// kind:"trashReturnOnOwnHeavyExhaust"（26RBS02-032）。〔重複不可〕なので1回の重疲労で戻るのは1枚だけ。
// 「手札に戻せる」は任意なので持ち主に確認する（2026-10-11 ユーザー確認）
function returnTrashOnHeavyExhaust(state: GameState, pid: PlayerId): void {
    if (state.turnPlayer !== pid) return
    const player = state.players[pid]
    const index = player.trashCards.findIndex((cardId) =>
        !trashCardEffectsDisabled(state, cardId, pid) &&
        getCard(cardId).effects.some(
            (e) =>
                e.kind === "trashReturnOnOwnHeavyExhaust" &&
                [...battlers(player), ...referencedNexuses(player)].some((i) => instFamilies(i).includes(e.familyFilter)),
        ),
    )
    if (index === -1) return
    requestTrashReturn(state, pid, player.trashCards[index]!)
}

// スピリットを回復させる唯一の入口。すでに回復状態なら何もしない（誘発も起きない）。
// 実際に回復したときだけ「このスピリットが回復したとき」（onRefreshed）を発火する。
// リフレッシュステップ・効果による回復・【強襲】のいずれもここを通す
// （疲労を exhaustSpirit に一元化したのと同じ理由で、2026-08-09 に11箇所から集約した。BS07）
export function refreshSpirit(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceType?: CardType,
    opts: { deferSideEvents?: true; pierce?: Pierce } = {},
): boolean {
    // 回復を止めるもの全部（判定は shared/rules/cantRefresh.ts の refreshBlocked が1か所で見る）
    if (refreshBlocked(state, ownerPid, inst, sourceType, opts.pierce)) return false
    if (!inst.isRested) return false
    // 重疲労は疲労状態へ1段戻るだけ（回復したことにはならないので誘発もしない）
    if (inst.heavyRested) {
        delete inst.heavyRested
        log(state, `${getCard(inst.cardId).name}は重疲労状態から疲労状態になった。`)
        return false
    }
    inst.isRested = false
    if (!isNonTenshinGrandwalker(state, ownerPid, inst)) fireTrigger(state, ownerPid, inst, "onRefreshed")
    if (opts.deferSideEvents !== true) {
        if (isGrandwalkerInst(state, ownerPid, inst)) fireGrandwalkerRefreshed(state, ownerPid, inst)
        fireRefreshedSideEvents(state, ownerPid, inst, sourceType)
    }
    return true
}

// 陣営で数える回復イベント。リフレッシュステップでは回復が同時なので、陣営ごとに1回だけ呼ぶ
// （2026-10-23 ユーザー確認。self は回復した最初の1体。効果による回復は1体ごとに呼ばれる）
export function fireRefreshedSideEvents(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceType?: CardType,
): void {
    // 【転神】していない創界神ネクサスは、スピリットの回復の出来事を起こさない（創界神ネクサスの回復は refreshSpirit が別に出す）
    if (isNonTenshinGrandwalker(state, ownerPid, inst)) return
    // フィールドイベント「自分のスピリットが回復したとき」（ownSpiritExhaustedの対。BS13-024武神獣ディアル・ユキムラLv2）
    // Q23098：リフレッシュステップ（sourceType なし）では《転醒》できない。ブロックか効果での回復だけ
    const rebirths: CollectedTrigger[] = []
    if (sourceType !== undefined) collectOwnRefreshedRebirths(state, ownerPid, inst, rebirths, `refresh:${inst.instanceId}:${randomId()}`)
    resolveWithRebirths(state, "ownSpiritRefreshed", rebirths, (collect) =>
        fireFieldEventTriggers(state, ownerPid, "ownSpiritRefreshed", { pid: ownerPid, inst }, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, collect))
    // 両陣営から見える版（anySpiritAttackedと同じ形。BS14-085賛美するパイプオルガンLv2：
    // 「スピリット/マジックの効果で回復した赤/緑/白/青のスピリットすべてを破壊する」＝両陣営が対象）
    const selfOverride = { pid: ownerPid, inst }
    const refreshEventInfo = sourceType === undefined ? {} : { refreshSourceType: sourceType, ...(state.currentEffectSource?.type === sourceType && state.currentEffectSource?.extraSourceTypes !== undefined ? { refreshExtraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}) }
    fireFieldEventTriggers(state, ownerPid, "anySpiritRefreshed", selfOverride, instColors(inst), undefined, undefined, refreshEventInfo)
    if (!state.winner) {
        fireFieldEventTriggers(
            state,
            opponentOf(ownerPid),
            "anySpiritRefreshed",
            selfOverride,
            instColors(inst),
            undefined,
            undefined,
            refreshEventInfo,
        )
    }
}

// 「スピリットが疲労したとき」のフィールドイベント発火。
// ownSpiritExhausted は持ち主のフィールドから、anySpiritExhausted は両者のフィールドから
// （anyNexusDestroyed / ownNexusDestroyed と同じ組み合わせ）。self には疲労したスピリットを渡す。
// アタック宣言の疲労だけは、アタッカーが効果で消滅したときの「バトル不成立」判定を既存のガードに
// 任せるため doAttack 側で明示的にこの関数を呼んでいる（exhaustSpirit は経由しない）
export function fireExhaustedTriggers(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): void {
    const colors = instColors(inst)
    const rebirths: CollectedTrigger[] = []
    collectExhaustedRebirths(state, ownerPid, inst, rebirths, `exhaust:${inst.instanceId}:${randomId()}`)
    resolveWithRebirths(state, "ownSpiritExhausted", rebirths, (collect) => {
        for (const ev of exhaustedEvents(ownerPid, inst, cause)) {
            if (state.winner) return
            fireFieldEventTriggers(state, ev.pid, ev.event, { pid: ownerPid, inst }, colors, undefined, undefined, ev.info, undefined, undefined, undefined, undefined, collect)
        }
    })
}

// 疲労で発火するフィールドイベントの一覧（発火する側・イベント・付帯情報）。アタック宣言はこれを同時発揮の列に積む（attackDeclared.ts）
export function exhaustedEvents(
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: ExhaustCause,
): { pid: PlayerId; event: "ownNexusExhausted" | "ownSpiritExhausted" | "anySpiritExhausted"; info: { costs: number[]; byOpponentEffect: boolean; causePid?: PlayerId; causeType?: CardType; causeExtraTypes?: CardType[]; cause?: "kyoshu"; sourceInstanceId?: string } }[] {
    const { actorPid: causePid, sourceType: causeType } = exhaustCauseActor(cause)
    const kyoshu = cause.kind !== "declaration" && cause.kind !== "rule" && cause.kyoshu ? ("kyoshu" as const) : undefined
    const sourceInstanceId = cause.kind === "effect" ? cause.source.sourceInstanceId : cause.kind === "cost" ? cause.sourceInstanceId : undefined
    // 疲労したスピリットのコスト（道化師クランの付与コストも含む）を costFilter 用に渡す。
    // byOpponentEffect：「相手の**スピリット/ブレイヴ/マジック**の効果」で疲労したときのみtrue
    // （ネクサスの効果による疲労は含まない。BS12-062白煙の大山脈）
    const info = {
        costs: instAllCosts(inst),
        byOpponentEffect:
            cause.kind === "effect" && causeType !== undefined && causeType !== "nexus" && causePid !== ownerPid,
        // causePid は効果・コストのときだけ載せる（宣言・ルール処理は載せない。
        // byAnyEffectOnly 等が「効果かどうか」を causePid の有無と種別で見る）
        ...(cause.kind === "effect" || cause.kind === "cost" ? { causePid } : {}),
        ...(causeType !== undefined ? { causeType } : {}),
        ...(kyoshu !== undefined ? { cause: kyoshu } : {}),
        ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
    }
    // ネクサスの【起動】コスト・効果の疲労も exhaustSpirit を通るので、ここで種別を見て足す。
    // スピリットとして扱われているネクサス（nexusAsSpiritThisStep）の ownSpiritExhausted は従来どおり発火させる
    return [
        ...(getCard(inst.cardId).type === "nexus" ? [{ pid: ownerPid, event: "ownNexusExhausted" as const, info }] : []),
        { pid: ownerPid, event: "ownSpiritExhausted" as const, info },
        { pid: ownerPid, event: "anySpiritExhausted" as const, info },
        { pid: opponentOf(ownerPid), event: "anySpiritExhausted" as const, info },
    ]
}

// スクルディア：相手のスピリットから「回復できない」と指定されていて、
// その指定元が**疲労状態で持ち主のフィールドにいる**間は回復しない
export function isRefreshBlockedByMark(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    return refreshBlockedByMark(state, pid, inst)
}

// BS09-063花の宮殿Lv2：発生源の持ち主から見た相手のネクサスは疲労させられない。
// 共有層（shared/rules/constraints.ts）の判定をそのまま再輸出する
export { canExhaustNexus } from "../../../../shared/rules/constraints"
