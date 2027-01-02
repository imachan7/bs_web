// 効果1つ（エントリ）単位で「いま発揮されるか」を決める入口（docs/design/ENTRY_ACTIVE.md）。
import { grandwalkerDomainBlockedFor, nexusInstances, nexusKindRules } from "./grandwalker"
import type { BraveHostKind, CardInstance, Phase, PlayerId, ResolvedTargetFilter, TargetFilter, TimedRecord, WhileCombined } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { battlers, combinedBraveEntryOk, currentLevel, effectActiveAtLevel, effectSources, hostsOf, instAllCosts, instColors, instEffectsSuppressed, instIsCombined, nexusEffectsDisabledFor, nexusEffectsStopped, lentSideMatches } from "./level"
import { effectLevelMet } from "./ignoreEffectLevel"
import { braveBothSlotsMet } from "./imajin"
import { activeConstraints } from "./constraints"
import { ultimateAttackAsSpiritAllowed } from "./braveIgnore"
import type { AuraCondition } from "../../server/src/types/auraCondition"
import type { SoulCoreZoneCond } from "../../server/src/types/soulCoreCond"
import { checkAuraCondition } from "./bp"
import { rensaIgnoresCondition } from "./rensa"
import { instIsKourin } from "./kourin"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { inDateRange, type DateRange } from "./dateRange"
import { matchesTarget } from "./targetFilter"
import { matchesFamilyFilter } from "./keywordState"
import { continuousEffectReaches } from "./resistance"
import { noteCoverage } from "../coverage"
import type { CardData } from "../../server/src/type"

// kind:"effectStop"（BS43-036-3・BS43-059-1）：対象のカードの効果すべてが発揮されないか。
// 場の発生源を直接走査する（effectSources は止められた個体を外すため、ここで呼ぶと循環する）。
// 止める側自身が止められている・効果を失っている場合は効かない。再入は1段で止める
// （止める側の有効判定が entryActive 経由でここへ戻ってくる形を作らないため、
// 発生源の Lv・合体・【煌臨中】は effectActiveOnBoard で見る）
let checkingEffectStop = false
// effectStop を持つカードか（entryActive のたびに全発生源の effects を走査しないための控え）
const hasEffectStopCache = new Map<string, boolean>()
export function effectStoppedFor(
    board: Board,
    ownerPid: PlayerId,
    targetCard: CardData,
    targetInst?: CardInstance,
    isCombinedEffect = false,
): boolean {
    if (checkingEffectStop) return false
    // 止められるのはスピリット／アルティメット／ブレイヴ／ネクサス（創界神含む）／マジック
    if (targetCard.type !== "spirit" && targetCard.type !== "ultimate" && targetCard.type !== "brave" && targetCard.type !== "nexus" && targetCard.type !== "magic") return false
    const nexusKind = targetCard.type === "nexus" ? targetCard.nexusKind : undefined
    checkingEffectStop = true
    try {
        // F5558-3（SD56-CP01・Q24290・Q24291）：バースト発動後までコスト上限以下の相手スピリット/ネクサスすべての効果発揮を止める
        if (targetInst !== undefined && nexusKindRules(targetCard.cardId).takesNexusEffects && board.burstEffectSuppressions !== undefined && board.burstEffectSuppressions.length > 0 && (targetCard.type === "spirit" || targetCard.type === "nexus")) {
            for (const sup of board.burstEffectSuppressions) {
                if (ownerPid === sup.stopperPid) continue
                if (!sup.cardTypes.includes(targetCard.type)) continue
                if (!instAllCosts(targetInst).some((c) => c <= sup.maxCost)) continue
                if (
                    sup.source !== undefined &&
                    !continuousEffectReaches(board, ownerPid, targetInst, {
                        pid: sup.stopperPid,
                        type: sup.source.type,
                        colors: [...sup.source.colors],
                        ...(sup.source.instanceId !== undefined ? { instanceId: sup.source.instanceId } : {}),
                        cardId: sup.source.cardId,
                    })
                ) {
                    continue
                }
                return true
            }
        }
        for (const stopperPid of ["p1", "p2"] as PlayerId[]) {
            const player = board.players[stopperPid]
            // 配列を作らず直接走査する（entryActive から大量に呼ばれる）
            const fields = [
                player.field.spirits,
                player.field.ultimates,
                nexusInstances(player),
                player.field.combinedBraves,
                player.turnVirtualInstances,
                player.battleVirtualInstances,
                player.gameVirtualInstances,
                player.field.magics,
            ]
            for (const field of fields) for (const source of field) {
                if (targetInst !== undefined && source.instanceId === targetInst.instanceId) continue
                let has = hasEffectStopCache.get(source.cardId)
                if (has === undefined) {
                    has = card(source.cardId).effects.some((e) => e.kind === "effectStop")
                    hasEffectStopCache.set(source.cardId, has)
                }
                if (!has) continue
                if (instEffectsSuppressed(source)) continue
                if (nexusEffectsStopped(board, stopperPid, source)) continue
                const level = currentLevel(source).level
                for (const effect of card(source.cardId).effects) {
                    if (effect.kind !== "effectStop") continue
                    if (!effectActiveOnBoard(board, stopperPid, source, effect, level)) continue
                    if (effect.condition !== undefined && !checkAuraCondition(board, stopperPid, effect.condition, source)) continue
                    const stop = effect.stop
                    if (stop.side === "both" && "printedCostIn" in stop) {
                        // C13B-3（CB13-078・Q26317〜Q26322）：お互いの系統・本来のコスト一致の場のスピリット/ブレイヴ/ネクサスすべての効果を発揮させない
                        if (targetInst === undefined) continue
                        if (targetCard.type === "brave" && isCombinedEffect) continue
                        const targetKind: "spirit" | "brave" | "nexus" | null =
                            targetCard.type === "spirit"
                                ? "spirit"
                                : targetCard.type === "brave"
                                  ? "brave"
                                  : targetCard.type === "nexus" && nexusKind === "normal"
                                    ? "nexus"
                                    : null
                        if (targetKind === null || !stop.kinds.includes(targetKind)) continue
                        if (!stop.printedCostIn.includes(targetCard.cost)) continue
                        if (!matchesFamilyFilter(board, ownerPid, targetInst, stop.family)) continue
                        if (ownerPid !== stopperPid && !continuousEffectReaches(board, ownerPid, targetInst, { pid: stopperPid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                    } else if (stop.side === "both" && "kinds" in stop) {
                        // F54A-13（BS54-TX02・Q23196〜Q23203）：場の本来のコスト上限以下・minColors色以上の指定種別すべての効果を発揮させない
                        if (targetInst === undefined) continue
                        const targetKind: "spirit" | "ultimate" | "nexus" | "grandwalker" | null =
                            targetCard.type === "spirit"
                                ? "spirit"
                                : targetCard.type === "ultimate"
                                  ? "ultimate"
                                  : targetCard.type === "nexus"
                                    ? nexusKind === "grandwalker"
                                        ? "grandwalker"
                                        : nexusKind === "normal"
                                          ? "nexus"
                                          : null
                                    : null
                        if (targetKind === null || !(stop.kinds as readonly string[]).includes(targetKind)) continue
                        if (stop.maxPrintedCost !== undefined && targetCard.cost > stop.maxPrintedCost) continue
                        if (new Set(instColors(targetInst)).size < stop.minColors) continue
                        if (ownerPid !== stopperPid && !continuousEffectReaches(board, ownerPid, targetInst, { pid: stopperPid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                    } else if (stop.side === "both") {
                        // 場のカードを止めるのは「ネクサス」を対象にした効果（Q6935）。手札・手元で見るときは個体が無く、普通のネクサスカードとして止まる（Q604）
                        if (targetInst !== undefined && !nexusKindRules(targetCard.cardId).takesNexusEffects) continue
                        if (board.phase !== stop.phase) continue
                        if (!(stop.cardTypes as readonly string[]).includes(targetCard.type)) continue
                        if (targetCard.cost !== stop.cost) continue
                    } else if ("familyExclude" in stop) {
                        // C13B-3（CB13-045 Lv2）：場の相手ブレイヴ（系統除外）の効果を発揮させない。
                        // 場外のブレイヴカード（Q14196）や【合体中】効果（合体先スピリットの効果として発揮：Q26320）は止めない
                        if (ownerPid === stopperPid) continue
                        if (targetCard.type !== "brave" || targetInst === undefined || isCombinedEffect) continue
                        if (!inActivePeriod(board, stopperPid, stop.phaseTurn)) continue
                        if (matchesFamilyFilter(board, ownerPid, targetInst, stop.familyExclude)) continue
                        if (!continuousEffectReaches(board, ownerPid, targetInst, { pid: stopperPid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                    } else {
                        if (ownerPid === stopperPid) continue
                        if (targetCard.type !== "spirit" || targetInst === undefined) continue
                        if (!matchesTarget(board, ownerPid, targetInst, stop.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
                        // 【装甲】などで防げる相手には届かない（BS43-059-e1・BS31-067 と同じ扱い。
                        // continuous.ts の effectsDisabledContinuous 側と判定を揃える）
                        if (!continuousEffectReaches(board, ownerPid, targetInst, { pid: stopperPid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                    }
                    noteCoverage(effect, "effectStop")
                    return true
                }
            }
        }
        return false
    } finally {
        checkingEffectStop = false
    }
}

// condition の横断読み（#1523 表C-8・答え5で現状維持と決まった形）。
// kind を問わず軸名で読むのは次の5軸だけ：selfHasSoulCore（F1・F26）／soulCoreIn（F5）／
// selfLinedUp（N9）／braveBothSlots／dateRange（実世界の月日。誘発・ステップ・継続効果のどれでもここで止まる）。条件がこの1軸だけの kind 群（keyword・keywordGrant・
// effectGrant・bpEqualizeFamily・costDelta 等の { selfHasSoulCore } のみ、trashReturnAtStep 等の
// { soulCoreIn } のみ）は、判定をここ1か所が担う。3軸以上の条件を持つ kind は型ごとの判定関数が
// 別にあり、そちらでも同名軸を見るが、同じ判定の二重確認になるだけ。
// selfHasSoulCore だけ読みが他と違い、破壊・消滅待機中の soulCoreAtLeave（場を離れた時点で
// 置かれていたか）も見る。entryActive を通らない読み口（levelAs の sourceMinLevel／
// sourceLevels 指定時など）でこの軸を判定するときは、素の selfHasSoulCore ではなくここを通す
export function entryConditionMet(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    condition: unknown,
): boolean {
    if (condition === null || typeof condition !== "object") return true
    if ("selfHasSoulCore" in condition) {
        const has = selfHasSoulCore(board, source) || ((source.waiting?.kind === "destroy" || source.waiting?.kind === "vanish") && source.waiting.soulCoreAtLeave === true)
        if (has !== condition.selfHasSoulCore) return false
    }
    if ("soulCoreIn" in condition) {
        const spec = (condition as { soulCoreIn?: SoulCoreZoneCond }).soulCoreIn
        if (spec !== undefined && !soulCoreInZone(board, pid, spec)) return false
    }
    if ("dateRange" in condition) {
        const range = (condition as { dateRange?: DateRange }).dateRange
        if (range !== undefined && !inDateRange(board.matchDate, range)) return false
    }
    if ("selfLinedUp" in condition) {
        if (!source.linedUpUntilAttackEnd) return false
    }
    if ("braveBothSlots" in condition) {
        const filter = (condition as { braveBothSlots?: TargetFilter }).braveBothSlots
        if (filter !== undefined && !braveBothSlotsMet(board, pid, source, filter)) return false
    }
    return true
}

// effectActiveOn（Lv＋【合体時】）に、「持つ効果すべては発揮されない」個体でないこと、場のネクサスなら「個体ごと止められていない」「エントリ単位の停止（targetEffectLevels）に当たらない」を足す。
// effectSources も同じ個体を外しているが、場を直接走査する呼び出し元（cost.ts の magicRestriction など）はここでしか止まらない
export function entryActive(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    // kind/trigger は combinedBraveEntryOk（合体中のブレイヴは【合体時】だけ。onSummon の誘発は例外）が見る
    effect: {
        levels: number[] | null
        whileInTegamoto?: true
        whileInTrash?: true
        whileCombined?: WhileCombined
        hostKinds?: readonly BraveHostKind[]
        whileKourin?: true
        whileOwnBurstSet?: true
        kind?: string
        trigger?: string
        phaseTurn?: { phase?: Phase | "any"; turn?: TurnSide }
        phase?: Phase
        turn?: "own" | "opponent" | "both"
        step?: string
        aura?: { phaseTurn?: { phase?: Phase; turn?: TurnSide } }
        condition?: unknown
        keyword?: string
        immuneToOpponentEffect?: true
        ability?: string
    },
    level: number,
    host?: CardInstance,
): boolean {
    if (Boolean(effect.whileInTegamoto) !== (source.inTegamoto === true)) return false
    if (Boolean(effect.whileInTrash) !== (source.inTrash === true)) return false
    const lentHost = source.lentSpiritHostId !== undefined
        ? board.players[pid].field.spirits.find((s) => s.instanceId === source.lentSpiritHostId)
        : undefined
    if (source.lentSpiritHostId !== undefined && lentHost === undefined) return false
    const selfInst = lentHost ?? source
    if (!effectLevelMet(selfInst, effect.levels, level)) return false
    if (!combinedBraveEntryOk(source, effect)) return false
    if (!combinedGateOk(board, pid, source, effect, host ?? lentHost)) return false
    if (effect.whileKourin === true && !instIsKourin(selfInst)) return false
    if (effect.whileOwnBurstSet === true && !board.players[pid].burstSet) return false
    if (effect.phaseTurn && !inActivePeriod(board, pid, effect.phaseTurn)) return false
    if (effect.immuneToOpponentEffect !== true) {
        if (instEffectsSuppressed(source)) return false
        if (lentHost !== undefined) {
            if (instEffectsSuppressed(lentHost)) return false
            if (effectStoppedFor(board, pid, card(lentHost.cardId), lentHost)) return false
            if (lentHost.timedAttackStepEffectsDisabled?.some((t) => isAttackStepEntry(effect, t))) return false
            if (lentHost.timedEffectsDisabledExceptContinuous && isNonContinuousEntry(effect)) return false
        }
        const resolvedHost = host ?? (source.braveCombined === true ? hostsOf(board.players[pid], source)[0] : undefined)
        if (resolvedHost !== undefined && resolvedHost.instanceId !== source.instanceId && board.players[pid].field.grandwalkers.some((g) => g.instanceId === resolvedHost.instanceId) && instEffectsSuppressed(resolvedHost)) return false
        if (effect.ability === "domain" && grandwalkerDomainBlockedFor(board, pid, resolvedHost ?? selfInst)) return false
        if (effectStoppedFor(board, pid, card(source.cardId), source, source.braveCombined === true && effect.whileCombined !== undefined)) return false
        if (source.timedAttackStepEffectsDisabled?.some((t) => isAttackStepEntry(effect, t))) return false
        // 期間つきの「誘発・起動・Uトリガーだけを発揮しない」（BS28-082：TimedContent effectsDisabled の exceptContinuous）。
        // 継続効果は止めない（isNonContinuousEntry が偽の kind は通す）。前例 timedAttackStepEffectsDisabled と同じ形
        if (source.timedEffectsDisabledExceptContinuous && isNonContinuousEntry(effect)) return false
    }
    // globalConstraint の condition はここ1か所で見る（読み側ごとに見ていたため、見ない型では条件が素通りしていた。2026-11-18）。
    // ほかの kind の condition は型が別（誘発の条件など）なので見ない
    if (effect.kind === "globalConstraint" && effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, pid, selfInst)) && !checkAuraCondition(board, pid, effect.condition as AuraCondition, selfInst, undefined, { keyword: effect.keyword })) return false
    if (effect.kind === "keyword" && effect.condition !== undefined && typeof effect.condition === "object" && effect.condition !== null && "count" in effect.condition && !checkAuraCondition(board, pid, effect.condition as AuraCondition, selfInst)) return false
    if (!entryConditionMet(board, pid, selfInst, effect.condition)) return false
    if (!board.players[pid].field.nexuses.includes(source) && !board.players[pid].field.grandwalkers.includes(source)) return true
    return !nexusEffectsStopped(board, pid, source) && !nexusEffectsDisabledFor(board, pid, source, effect)
}


// N10（BSC23-034-2）：その個体について無効化された相手の継続効果か（発生源個体＋effectId で突合）
export function continuousNegatedFor(board: Board, inst: CardInstance, sourceInstanceId: string, effectId: string): boolean {
    const rec = inst.negatedOpponentContinuous
    return rec !== undefined && rec.turn === board.turn && rec.keys.includes(`${sourceInstanceId}:${effectId}`)
}

// 【合体時】（whileCombined）のゲート。合体していれば通る。合体していなくても、
// combinedEffectsUsable の付与を受けていれば通る（BS30-X08-4。Q20532：Lv は別に
// effectActiveAtLevel が見るので無視できず、instIsCombined は変えないので対象は
// 合体アルティメットとしては扱われない）。"left"/"right" は異魔神ブレイヴの左右合体時（Q566）。
// host が渡っていればそのホストの該当枠、無ければいずれかのホストの該当枠で合体しているかで判定する。
// 直接チェックを書く場所はここを通すこと
export interface BraveHostEffect {
    hostKinds?: readonly BraveHostKind[]
    trigger?: string
    heading?: string
    whileSelfAttacking?: true
    constraint?: { type: string; role?: string }
}

function isAttackEffect(effect: BraveHostEffect): boolean {
    return (
        effect.trigger === "onAttack" ||
        effect.heading === "attack" ||
        effect.whileSelfAttacking === true ||
        (effect.constraint?.type === "battleLockWhileBattling" && effect.constraint.role === "attacker")
    )
}

// 合体先の host が、ブレイヴの効果の hostKinds に当たるか。【転神】中の創界神ネクサスは spirit と grandwalker の
// 両方に当たり（Q1179・Q1205・Q20677）、ultimate には当たらない（Q1189）。
// ultimate 向けのアタック時効果は、ultimateAttackAsSpirit を持つスピリットにも当たる
export function braveHostAccepts(board: Board, pid: PlayerId, host: CardInstance, brave: CardInstance, effect: BraveHostEffect): boolean {
    const kinds = effect.hostKinds
    if (kinds === undefined) return true
    const field = board.players[pid].field
    if (field.grandwalkers.some((g) => g.instanceId === host.instanceId)) return kinds.includes("grandwalker") || (host.tenshin !== undefined && kinds.includes("spirit"))
    if (field.ultimates.some((u) => u.instanceId === host.instanceId)) return kinds.includes("ultimate")
    return kinds.includes("spirit") || (kinds.includes("ultimate") && isAttackEffect(effect) && ultimateAttackAsSpiritAllowed(board, pid, host, brave.cardId))
}

export function combinedGateOk(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    effect: BraveHostEffect & { whileCombined?: WhileCombined },
    host?: CardInstance,
): boolean {
    const wc = effect.whileCombined
    if (inst.lentImajinSide !== undefined) {
        if (!lentSideMatches(wc, inst.lentImajinSide)) return false
        return host === undefined || host.instanceId === inst.lentImajinHostId
    }
    if (inst.lentSpiritHostId !== undefined) {
        if (wc === undefined) return true
        const lentHost = host ?? board.players[pid].field.spirits.find((s) => s.instanceId === inst.lentSpiritHostId)
        if (lentHost === undefined) return false
        if (wc === "left" || wc === "right") {
            return (lentHost.braveRefs ?? []).some((r) => r.slot === wc)
        }
        return instIsCombined(lentHost) || hasCombinedEffectsUsable(board, pid, lentHost)
    }
    if (wc === undefined) return true
    if (effect.hostKinds !== undefined && card(inst.cardId).type === "brave") {
        const p = board.players[pid]
        const hostMatches = (h: CardInstance): boolean => braveHostAccepts(board, pid, h, inst, effect)
        if (host !== undefined && host.instanceId !== inst.instanceId) {
            if (!hostMatches(host)) return false
        } else {
            const hosts = hostsOf(p, inst)
            if (hosts.length > 0 && !hosts.some(hostMatches)) return false
        }
    }
    if (wc === "left" || wc === "right") {
        if (host !== undefined && host.instanceId !== inst.instanceId) {
            return (host.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId && r.slot === wc)
        }
        if (inst.braveCombined === true) {
            return battlers(board.players[pid]).some((h) =>
                (h.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId && r.slot === wc),
            )
        }
        return (inst.braveRefs ?? []).some((r) => r.slot === wc)
    }
    if (instIsCombined(inst)) return true
    return hasCombinedEffectsUsable(board, pid, inst)
}

// effectActiveOn（Lv＋【合体時】）の盤面版。effectActiveOn を直接呼ぶ場所はこちらへ寄せる。
// condition の横断読み（entryConditionMet）もここで見る：装甲系 keyword の静的判定など
// entryActive を通らない読み口で soulCoreIn／selfHasSoulCore が素通りしないため（#1553）
export function effectActiveOnBoard(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    effect: { levels: number[] | null; whileCombined?: WhileCombined; hostKinds?: readonly BraveHostKind[]; whileKourin?: true; kind?: string; trigger?: string; condition?: unknown },
    level: number,
    host?: CardInstance,
): boolean {
    const lentHost = inst.lentSpiritHostId !== undefined
        ? board.players[pid].field.spirits.find((s) => s.instanceId === inst.lentSpiritHostId)
        : undefined
    if (inst.lentSpiritHostId !== undefined && lentHost === undefined) return false
    const selfInst = lentHost ?? inst
    return effectLevelMet(selfInst, effect.levels, level) && combinedBraveEntryOk(inst, effect) && combinedGateOk(board, pid, inst, effect, host ?? lentHost) && (effect.whileKourin !== true || instIsKourin(selfInst)) && entryConditionMet(board, pid, selfInst, effect.condition) && !(effect.kind === "keyword" && effect.condition !== undefined && typeof effect.condition === "object" && effect.condition !== null && "count" in effect.condition && !checkAuraCondition(board, pid, effect.condition as AuraCondition, selfInst))
}

const combinedUsableInFlight = new Set<string>()

// inst が combinedEffectsUsable の付与（constraintGrant）を受けているか。
// 付与の走査そのものは activeConstraints に任せ、ここでは候補が場に無いときの
// 高い走査を避けるための下見と、付与元自身の【合体時】ゲートがここへ戻ってくる
// 循環の遮断だけを行う（合体していない者同士が互いに付与し合っても発揮しない）
export function hasCombinedEffectsUsable(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    if (combinedUsableInFlight.has(inst.instanceId)) return false
    // ガードは下見の走査より前に立てる。effectSources 自体が timedPlayerRules 経由で
    // whileEntryHolds → entryActive → ここへ戻ってくることがある（BS26-045 の火入れで発覚）
    combinedUsableInFlight.add(inst.instanceId)
    try {
        let candidate = false
        for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
            for (const source of effectSources(board, ownerPid)) {
                for (const e of card(source.cardId).effects) {
                    if (e.kind === "constraintGrant" && e.constraint.type === "combinedEffectsUsable") candidate = true
                    if (source.instanceId === inst.instanceId && e.kind === "constraint" && e.constraint.type === "combinedEffectsUsable") candidate = true
                }
            }
        }
        if (!candidate) return false
        return activeConstraints(board, pid, inst).some((c) => c.type === "combinedEffectsUsable")
    } finally {
        combinedUsableInFlight.delete(inst.instanceId)
    }
}

type TurnSide = "own" | "opponent" | "both"

// 「発揮する」エントリか：誘発・起動・Uトリガー（のエントリ）は真、継続効果・召喚ルートは偽。
// 真＝effectDefTrigger.ts の24種＋activated／handActivated／triggerCounterSummon／magic。
// 偽＝effectDefContinuous.ts（aura／globalConstraint／keyword 等）・effectDefCost.ts・keyword／trashImmunity・
// effectDef.ts の継続系（funsaiOnBlock 等）・召喚ルート（flashSummonFromHand／altSummonFromHand／battleSwapSummon）。
// kind が無い・未知の kind は偽（安全側：何も変えない）
const NON_CONTINUOUS_KINDS: ReadonlySet<string> = new Set([
    "triggered",
    "fieldEvent",
    "step",
    "battleWon",
    "burst",
    "reviveOnDestroy",
    "onMilledFromDeck",
    "kourinOriginEffect",
    "openedBy",
    "accelUseWhenRevealed",
    "milledMagicToTegamoto",
    "trashReturnAtStep",
    "trashReturnOnNameSummoned",
    "trashReturnOnOwnHeavyExhaust",
    "trashReturnOnOwnKeywordSpiritDestroyed",
    "trashReturnOnOwnSpiritDestroyed",
    "trashReturnOnShoraiSummon",
    "trashReturnOnOwnBurstActivated",
    "trashReturnOnBattleWon",
    "trashReturnOnEvent",
    "trashSummonAtStep",
    "trashSummonOnNameSummoned",
    "handDrawStepBonus",
    "handStartStepDiscard",
    "freeSummonFromHand",
    "freeSummonFromHandOnDiscarded",
    "freeSummonFromHandOnOwnDeckMill",
    "freeSummonFromHandOnOwnSummoned",
    "burstSetSummonOnAttack",
    "onHandDiscardedByOpponentEffect",
    "onHandDiscardedOrToTegamoto",
    "onSelfPutToTrashByEffect",
    "stackFromHandOnOwnKourin",
    "extraStepAfterAttackStep",
    "activated",
    "handActivated",
    "handSwapOnEvent",
    "triggerCounterSummon",
    "magic",
])

export function isNonContinuousEntry(effect: { kind?: string }): boolean {
    return effect.kind !== undefined && NON_CONTINUOUS_KINDS.has(effect.kind)
}

// 見出しの『自分のメインステップ』などの「有効な時間帯」（phaseTurn）。2026-11-02 にここへ集めた（ハンドラが見ていない器で素通りしていた。SEMANTICS_AUDIT §2.4）。
// 直下の phase/turn は読まない：【氷壁】の turn は「持っているか」の判定には効かず（アイスバーグで置き換えも効く）、
// globalConstraint の phase は時間帯の前に先回りして見る（可能ならアタックする義務をメインステップの終わりに見る）ため、意味が器ごとに違う
function inActivePeriod(board: Board, pid: PlayerId, t: { phase?: Phase | "any"; turn?: TurnSide }): boolean {
    if (t.phase !== undefined && t.phase !== "any" && t.phase !== board.phase) return false
    if (t.turn === "own") return board.turnPlayer === pid
    if (t.turn === "opponent") return board.turnPlayer !== pid
    return true
}

// 見出し『自分のアタックステップ』／『相手のアタックステップ』のエントリ。aura は aura.phaseTurn、そのほかの継続は phaseTurn、誘発・ステップ誘発は直下の phase/turn（step 誘発は step）で書かれている
function isAttackStepEntry(effect: { phaseTurn?: { phase?: Phase | "any"; turn?: TurnSide }; phase?: Phase; turn?: "own" | "opponent" | "both"; step?: string; aura?: { phaseTurn?: { phase?: Phase; turn?: TurnSide } } }, turn: "own" | "opponent"): boolean {
    const t = effect.phaseTurn ?? effect.aura?.phaseTurn
    if (t?.phase === "attack" && t.turn === turn) return true
    return (effect.phase === "attack" || effect.step === "attack") && effect.turn === turn
}

// whileEntry つきの記録（宣言時の処理に続く BP+ など）は、置いた誘発エントリが今も有効な間だけ効く。
// 発生源が場を離れた・Lv や合体が外れた・効果が止められたら、記録は残っていても効かない（戻れば効く）
export function whileEntryHolds(board: Board, r: Pick<TimedRecord, "ownerPid" | "whileEntry" | "target" | "whileTargetMatches">): boolean {
    if (!whileTargetHolds(board, r)) return false
    const w = r.whileEntry
    if (w === undefined) return true
    const source = effectSources(board, r.ownerPid).find((s) => s.instanceId === w.sourceInstanceId)
    const effect = source ? card(source.cardId).effects.find((e) => e.id === w.effectId) : undefined
    return source !== undefined && effect !== undefined && entryActive(board, r.ownerPid, source, effect as Parameters<typeof entryActive>[3], currentLevel(source).level)
}

// whileTargetMatches つきの記録は、対象の個体が今その絞りに合う間だけ効く（Q20910：指定した相手が BP6000以下でなくなったらブロックできる）。
// 絞りの BP を読むと実効BPの計算が期間つき記録をまた読むので、その読み直しの間はこの種類の記録を「効いている」とみなす。
// BP を変える中身（bp・bpAs など）にこの欄を書くと値が循環するので書かない
let checkingTarget = false
function whileTargetHolds(board: Board, r: Pick<TimedRecord, "target" | "whileTargetMatches">): boolean {
    const f = r.whileTargetMatches
    if (f === undefined || checkingTarget || r.target.kind !== "instance") return true
    const id = r.target.instanceId
    const pid = (["p1", "p2"] as const).find((p) => battlers(board.players[p]).some((s) => s.instanceId === id))
    const inst = pid === undefined ? undefined : battlers(board.players[pid]).find((s) => s.instanceId === id)
    if (pid === undefined || inst === undefined) return true
    checkingTarget = true
    try {
        return matchesTarget(board, pid, inst, f)
    } finally {
        checkingTarget = false
    }
}
