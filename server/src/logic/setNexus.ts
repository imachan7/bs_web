// ネクサスの通常配置（メインステップの「ネクサスの配置」。手札・トラッシュ共通）。効果による配置は actions の deployNexus。
import { noteCoverage } from "../../../shared/coverage"
import { placeNexusOnField } from "./nexusZone"
import { presentSoulCoreTrashedHandCards, resolveSoulCoreTrashedHandItems } from "./summonOnOpponentAction"
import type { GameState, PaySource, PlayerId } from "../type"
import { createInstance, getCard, log, placedCoresForSummon, pushResumeFrames, summonLevelCostBonus, summonLv1Lock } from "./GameState"
import { placeSoulCoreOnSummoned, reserveSoulCoreMustBePlaced, soulCoreInReserve } from "./soulCore"
import { autoPayPlan, fieldSoulToPlacedWhenFree, fireNexusDeployed, millDeck, payCostWithSoul } from "./EffectModules"
import { checkMainTiming, effectiveCost, validateSetNexus } from "./RuleValidator"
import { nexusMillPayAmount } from "./nexusPay"
import { nexusCostZone, nexusUseFrom, nexusZoneCards, type SetNexusSource } from "./nexusSource"
import { takeFromTrash } from "./zones/trash"
import { payHandCardUseTax } from "./effectTax"
import { takeFromHand } from "./zones/hand"

export function doSetNexus(
    state: GameState,
    pid: PlayerId,
    source: SetNexusSource,
    paySources?: PaySource[],
    level?: number,
    millPay?: number,
    paySoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]を配置コスト支払い1個ぶんとして使う
    placeSoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]を維持コアとして配置したネクサスに置く
    cores?: number,
    reserveOneCorePay?: boolean, // BS42-095：リザーブのコア1個をトラッシュに置いてコストを支払わずに配置
): string | null {
    const error = validateSetNexus(state, pid, source, paySources, level, millPay, paySoulCoreFromReserve, placeSoulCoreFromReserve, cores, reserveOneCorePay)
    if (error) return error

    const player = state.players[pid]
    const cardId = nexusZoneCards(player, source.from)[source.index]
    if (cardId === undefined) return "カードがありません"
    const card = getCard(cardId)
    const cost = effectiveCost(state, pid, card, false, [], false, true, false, nexusCostZone(source))
    // レベル指定があればそのレベルぶんのコアを置いて配置する（省略時はLv1。ネクサスのLv1は0コアが多い）。《真界放》の waiver 配置は doSummon と同じ
    const maintain = placedCoresForSummon(card, level, { placeSoulCoreFromReserve, cores, levelCostBonus: summonLevelCostBonus(state, pid, card), lv1Lock: summonLv1Lock(state, pid, card) })

    // 配置コストをデッキ破棄で支払う場合（コア払いとの併用はできないので全額かゼロ。枚数は validateSetNexus と同じ関数で出す）
    const millPaid = reserveOneCorePay === true ? 0 : nexusMillPayAmount(state, pid, cost, maintain, paySources, millPay)
    if (millPaid > 0) {
        millDeck(state, pid, millPaid)
        log(state, `${player.name}は配置コスト${millPaid}を、デッキ${millPaid}枚の破棄で支払った。`)
    }
    const payCost = reserveOneCorePay === true ? 1 : cost - millPaid
    paySources = fieldSoulToPlacedWhenFree(paySources, payCost)
    const { placedFromField, soulTrashed } = payCostWithSoul(state, pid, payCost, paySources, maintain, paySoulCoreFromReserve)
    // [ソウルコア]を維持コアとして置く（2026-10-06）
    const soulFromFieldToMaintainNexus = paySources?.some((s) => s.soulCoreToMaintain === true) === true
    // 自動配置（paySources未指定）も維持コアはソウルコア優先（doSummonと同じ・#1096）
    const autoPlaceSoulNexus = paySources === undefined && paySoulCoreFromReserve !== true && placeSoulCoreFromReserve === undefined // false＝使わない明示（#1715）
    const mustPlaceSoul = !soulFromFieldToMaintainNexus && reserveSoulCoreMustBePlaced(player, maintain - placedFromField)
    const placeSoulOnNexus = mustPlaceSoul || ((placeSoulCoreFromReserve === true || soulFromFieldToMaintainNexus || autoPlaceSoulNexus) && maintain >= 1 && soulCoreInReserve(player))
    // -1調整はリザーブ由来のときだけ（doSummonと同じ理由）
    player.reserve -= maintain - placedFromField - (placeSoulOnNexus && !soulFromFieldToMaintainNexus ? 1 : 0)
    const useFrom = nexusUseFrom(source, cardId)
    if (useFrom !== undefined) payHandCardUseTax(state, pid, useFrom, "normal")
    if (source.from === "trash") {
        const deployEff = card.effects.find((e) => e.kind === "deployFromTrash")
        if (deployEff) noteCoverage(deployEff, "deployFromTrash")
        takeFromTrash(state, pid, source.index, "rule")
    } else {
        if (source.from === "hand") takeFromHand(state, pid, source.index)
        else nexusZoneCards(player, source.from).splice(source.index, 1)
    }

    const nexusInst = createInstance(cardId, state.turn, maintain)
    placeNexusOnField(player, nexusInst)
    if (placeSoulOnNexus && placeSoulCoreOnSummoned(player, nexusInst)) {
        log(state, `${player.name}はリザーブの[ソウルコア]を${card.name}の維持コアとして置いた。`)
    }
    const soulWaiverNote = placeSoulCoreFromReserve === true && maintain === 1 && card.levels.some((l) => l.soulCoreRequired === true) ? "《真界放》で" : ""
    const levelNote = level !== undefined && level > 1 ? `Lv${level}で` : soulWaiverNote
    const fromNote = source.from === "trash" ? "トラッシュから" : ""
    log(state, `${player.name}は${fromNote}${card.name}を${levelNote}配置した。（コスト${cost}）`)
    // 『このネクサスの配置時』と「自分のネクサスが配置されたとき」を発火する。
    // 2026-08-28 発覚：以前はここで onSummon を発火しておらず、ネクサスの『配置時』効果が実戦で一度も発揮されなかった。
    // ownSpiritSummoned のフィールドイベントは field.spirits だけが対象でネクサスには意図的に効かないため、スピリットとは別の経路
    const presentedHand = soulTrashed ? presentSoulCoreTrashedHandCards(state, pid) : undefined
    fireNexusDeployed(state, pid, nexusInst, [], true, soulTrashed)
    if (soulTrashed && !state.winner) {
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: {
                        type: "resolveSoulCoreTrashedAfterEffect",
                        trashedPids: [pid],
                        effectId: "deploy",
                        settled: true,
                        ...(presentedHand !== undefined ? { presentedByPid: { [pid]: presentedHand } } : {}),
                    },
                },
            ])
        } else {
            resolveSoulCoreTrashedHandItems(state, [pid], presentedHand !== undefined ? { [pid]: presentedHand } : undefined)
        }
    }
    return null
}

// いまトラッシュから配置できるネクサスカードのインデックス列（GameView.trashDeployable。本人にだけ返す。F1012-22）
export function trashDeployableIndices(state: GameState, pid: PlayerId): number[] {
    if (state.winner || state.pendingChoice) return []
    if (checkMainTiming(state, pid) !== null) return []
    const player = state.players[pid]
    const result: number[] = []
    player.trashCards.forEach((cardId, i) => {
        const card = getCard(cardId)
        if (card.type !== "nexus" || !card.effects.some((e) => e.kind === "deployFromTrash")) return
        const src: SetNexusSource = { from: "trash", index: i }
        if (validateSetNexus(state, pid, src) === null) {
            result.push(i)
            return
        }
        const cost = effectiveCost(state, pid, card)
        const maintain = placedCoresForSummon(card, undefined, {
            levelCostBonus: summonLevelCostBonus(state, pid, card),
            lv1Lock: summonLv1Lock(state, pid, card),
        })
        const need = cost + maintain
        const plan = autoPayPlan(state, pid, need, false, "lv1", undefined, false)
        if (plan && plan.paySources.length > 0 && validateSetNexus(state, pid, src, plan.paySources) === null) {
            result.push(i)
            return
        }
        if (soulCoreInReserve(player)) {
            if (validateSetNexus(state, pid, src, undefined, undefined, undefined, true) === null) {
                result.push(i)
                return
            }
            const sPlan = autoPayPlan(state, pid, Math.max(0, need - 1), false, "lv1", undefined, false)
            if (sPlan && sPlan.paySources.length > 0 && validateSetNexus(state, pid, src, sPlan.paySources, undefined, undefined, true) === null) {
                result.push(i)
                return
            }
        }
        const soul = player.soulCore
        if (soul !== null && soul.zone === "instance") {
            const soulHost: PaySource = { instanceId: soul.instanceId, count: 1, includeSoulCore: true }
            if (validateSetNexus(state, pid, src, [soulHost]) === null) {
                result.push(i)
                return
            }
            const sPlan = autoPayPlan(state, pid, Math.max(0, need - 1), false, "lv1", undefined, false)
            if (sPlan) {
                const paySources = sPlan.paySources.map((s) => ({ ...s }))
                const existing = paySources.find((s) => s.instanceId === soul.instanceId)
                if (existing) {
                    existing.count += 1
                    existing.includeSoulCore = true
                } else {
                    paySources.push(soulHost)
                }
                if (validateSetNexus(state, pid, src, paySources) === null) {
                    result.push(i)
                    return
                }
            }
        }
        if (validateSetNexus(state, pid, src, undefined, undefined, undefined, undefined, undefined, undefined, true) === null) {
            result.push(i)
        }
    })
    return result
}
