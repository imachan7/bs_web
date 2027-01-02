// 創界神ネクサスにコアを置く／取る処理（GRANDWALKER_PARTS.md §2.2）。
// 増やす所は必ず addGrandwalkerCores（上限 coreLimit を守り、「ボイドからコアを増やした」誘発は出さない。Q609・Q610・Q623）、
// 減らす所は必ず takeCoresFromGrandwalker の1か所に通す。
import { coreZoneChoiceId } from "../../../../shared/rules/activation"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { KAIHOU_AS_PLACED_OPT, KAIHOU_DECLINE_OPT, KAIHOU_NORMAL_OPT, kaihouCoreTreatedAsPaid, withKaihouVoidCount } from "../../../../shared/rules/kaihou"
import { grandwalkerCorePlacementBlocked, lifeLossAllowed } from "../../../../shared/rules/constraints"
import { coreRemovalAllowed, normalCoresOn, normalTrashOf } from "../../../../shared/rules/coreGate"
import { coreIntakeRefused } from "../../../../shared/rules/coreIntake"
import { grandwalkerCoreCapacity, grandwalkerPaySourcesAvailable, grandwalkerTakeableCores, grandwalkerVoidCoreGainBlocked, matchesGrandwalkerDestroyFilter, matchingGrandwalkers, reserveTakeableForGrandwalkerPay } from "../../../../shared/rules/grandwalker"
import { untargetableAgainst } from "../../../../shared/rules/resistance"
import { normalReserveOf, soulCoreInReserve, stampSoulCorePlaced } from "../soulCore"
import { fireSoulCorePlaced } from "../soulCorePlaced"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { notifyTrashGained } from "../rebirth"
import { notifyKaihouCoresPlaced } from "../kaihouCoreSummon"
import { notifyOwnGrandwalkerDestroyed } from "../grandwalkerDestroyedSummon"
import { effectSources, hostsOf, instKind } from "../../../../shared/rules/level"
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { isTenshin } from "../../../../shared/rules/tenshin"
import { pierces, type Pierce } from "../../../../shared/rules/pierce"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, CardType, Color, EffectAction, GameState, GrandwalkerCoreTo, PendingChoice, PlayerId, ResolvedTargetFilter } from "../../type"
import { takeCoresFromSpirit } from "../coreRemoval"
import { countedAmount } from "../counted"
import { destroyDenial } from "../destroyGate"
import { findGrandwalkerReviveSource } from "../nexusRevive"
import { emitEvent, placeCoresOnSpirit } from "../EffectModules"
import { refreshLevelAsOverrides } from "../state/continuous"
import { noteCoverage } from "../../../../shared/coverage"
import { findInstanceAnywhere, getCard, log, opponentOf, suspend } from "../GameState"
import { normalLifeOf, takeLifeCores } from "../lifeCores"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { lastBurstSummonedOf, recordGrandwalkerCores, recordMoved } from "../record"
import { requestActivationConfirm, requestChoice, targetableSpirits } from "../targeting"
import { addGrandwalkerCores } from "./oracle"
import { checkVoidCoreGainToDrawDirect, parseVoidCoreDrawOption, VOID_CORE_OPTION_CORE, voidCoreDrawOptionLabel, type VoidCoreGainToDrawMatch } from "../voidCoreGainToDraw"
import { coreGainAllowance, coreGainBlocked, takeCoreGainAllowance } from "../coreGainCap"
import { detachBravesOnLeave, flushBraveKeeps } from "../brave"

function destLabelOf(to: GrandwalkerCoreTo, destInst: CardInstance | null): string {
    switch (to) {
        case "void":
            return "ボイド"
        case "ownTrash":
            return "トラッシュ"
        case "ownerReserve":
            return "リザーブ"
        case "self":
        case "ownSpirit":
        case "lastSummonedBurstSelf":
            return destInst !== null ? getCard(destInst.cardId).name : "スピリット"
    }
}

// 創界神ネクサスからコアを減らす唯一の入口。[ソウルコア]はボイドに置けないので to:"void" では数えない（Q22727）
export function takeCoresFromGrandwalker(
    state: GameState,
    gwOwner: PlayerId,
    gw: CardInstance,
    count: number,
    to: GrandwalkerCoreTo,
    actorPid: PlayerId,
    destInst: CardInstance | null,
    sourceName: string,
    placeOpts?: { srcType?: CardType | undefined; srcExtraTypes?: CardType[] | undefined; destOwner?: PlayerId | undefined },
): number {
    const gwPlayer = state.players[gwOwner]
    const destOwner = placeOpts?.destOwner ?? actorPid
    const normals = normalCoresOn(gwPlayer, gw)
    const takeable = destOwner !== gwOwner && (to === "self" || to === "ownSpirit")
        ? Math.min(normals, grandwalkerTakeableCores(state, gwOwner, gw, to, actorPid, state.currentEffectSource))
        : grandwalkerTakeableCores(state, gwOwner, gw, to, actorPid, state.currentEffectSource)
    const actual = Math.min(count, takeable)
    if (actual <= 0) return 0
    const movesSoul = to !== "void" && destOwner === gwOwner && gwPlayer.soulCore?.zone === "instance" && gwPlayer.soulCore.instanceId === gw.instanceId && actual > normals
    gw.cores -= actual
    switch (to) {
        case "void":
            break
        case "ownerReserve":
            gwPlayer.reserve += actual
            if (movesSoul) gwPlayer.soulCore = { zone: "reserve" }
            break
        case "ownTrash":
            state.players[actorPid].trashCores += actual
            if (movesSoul && gwOwner === actorPid) gwPlayer.soulCore = { zone: "trash" }
            break
        case "self":
        case "ownSpirit":
        case "lastSummonedBurstSelf":
            if (destInst === null) throw new Error(`takeCoresFromGrandwalker: to="${to}" なのに置き先が無い`)
            if (movesSoul && gwOwner === actorPid) gwPlayer.soulCore = { zone: "instance", instanceId: destInst.instanceId }
            placeCoresOnSpirit(state, destInst, actual, destOwner, {
                from: "field",
                srcType: placeOpts?.srcType,
                srcExtraTypes: placeOpts?.srcExtraTypes,
                actorPid,
            })
            break
    }
    log(state, `${sourceName}：${getCard(gw.cardId).name}のコア${actual}個を${destLabelOf(to, destInst)}に置いた。（残り${gw.cores}個）`)
    if (to === "self" && destInst !== null) {
        emitEvent(state, { type: "coreFlow", pid: actorPid, reason: "kaihou", fromInstanceIds: [gw.instanceId], toInstanceId: destInst.instanceId, count: actual })
    }
    if (to === "void" && actorPid !== gwOwner && actual > 0) {
        fireFieldEventTriggers(state, gwOwner, "ownGrandwalkerCoresRemovedByOpponent", { pid: gwOwner, inst: gw }, undefined, undefined, actual)
    }
    if (to === "ownerReserve" && movesSoul) {
        resolveOwnSoulCoreToReserveHandItems(state, [gwOwner])
    }
    return actual
}

// G50-31（BS50-10thX03-4）：takeGrandwalkerCores の alsoFromReserve:true でリザーブからスピリットにコアを置く。
// [ソウルコア]の扱いは placeCores の from:"reserve" に揃える
function takeCoresFromReserveToSpirit(
    state: GameState,
    owner: PlayerId,
    count: number,
    destInst: CardInstance,
    sourceName: string,
    includeSoul: boolean,
    placeOpts: { srcType?: CardType | undefined; srcExtraTypes?: CardType[] | undefined },
    self: CardInstance | null,
): number {
    const player = state.players[owner]
    const actual = Math.min(count, player.reserve)
    if (actual <= 0) return 0
    const movesSoul = includeSoul && soulCoreInReserve(player)
    player.reserve -= actual
    placeCoresOnSpirit(state, destInst, actual, owner, {
        from: "reserve",
        srcType: placeOpts.srcType,
        srcExtraTypes: placeOpts.srcExtraTypes,
        actorPid: owner,
    })
    if (movesSoul) {
        player.soulCore = { zone: "instance", instanceId: destInst.instanceId }
        destInst.soulCoreOn = true
        stampSoulCorePlaced(destInst)
        fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: destInst.instanceId }, {
            by: "effect",
            effectPid: owner,
            ...(placeOpts.srcType !== undefined ? { effectType: placeOpts.srcType } : {}),
            ...(self ? { effectInstanceId: self.instanceId } : {}),
        })
    }
    log(state, `${sourceName}：リザーブのコア${actual}個を${getCard(destInst.cardId).name}に置いた。`)
    return actual
}

// 非対話で取る創界神を自動で選ぶ：取れるコア数が最も多いもの（同数は場の先頭側）
function pickAutoTakeTarget(state: GameState, cands: { pid: PlayerId; inst: CardInstance }[], to: GrandwalkerCoreTo, actorPid: PlayerId): { pid: PlayerId; inst: CardInstance } {
    return cands.reduce((best, cur) =>
        grandwalkerTakeableCores(state, cur.pid, cur.inst, to, actorPid, state.currentEffectSource) > grandwalkerTakeableCores(state, best.pid, best.inst, to, actorPid, state.currentEffectSource) ? cur : best,
    )
}

const takeGrandwalkerCoresHandler: ActionHandler<"takeGrandwalkerCores"> = (ctx, rawAction) => {
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    const action = withKaihouVoidCount(state, owner, self, rawAction)
    const takeableOf = (m: { pid: PlayerId; inst: CardInstance }): number => grandwalkerTakeableCores(state, m.pid, m.inst, action.to, owner, state.currentEffectSource)
    const { matches: rawMatches, reserveAvail } = grandwalkerPaySourcesAvailable(state, owner, action, self, state.currentEffectSource)
    const matches = rawMatches.filter((m) => takeableOf(m) > 0)
    // F5253-9（BS52-036 Lv2）：自分の【天照界放】/【天界放】の指定コアを自分のスピリットに置いたものとして発揮できる（コアは1つも動かさない。創界神ネクサスが無くても可。Q8218）
    if (action.spreadRemaining === undefined && (action.to === "self" || action.to === "ownSpirit" || action.to === "lastSummonedBurstSelf") && kaihouCoreTreatedAsPaid(state, owner, action)) {
        const resolvedChoice =
            action.asPlacedChoice ??
            (chosenOption === KAIHOU_AS_PLACED_OPT ? "asPlaced" : chosenOption === KAIHOU_NORMAL_OPT ? "normal" : chosenOption === KAIHOU_DECLINE_OPT ? "decline" : undefined)
        if (resolvedChoice === "decline") {
            recordGrandwalkerCores(state, 0)
            return
        }
        if (resolvedChoice === "asPlaced" || (resolvedChoice === undefined && !state.interactiveTargets)) {
            const treated = action.count as number
            recordGrandwalkerCores(state, treated)
            log(state, `${sourceName}：指定されたコア${treated}個を自分のスピリットに置いたものとして発揮した。（コアは移動しない）`)
            return
        }
        if (resolvedChoice === undefined && state.interactiveTargets) {
            const normalCount = matches.reduce((sum, m) => sum + takeableOf(m), 0) + reserveAvail
            const canNormal = normalCount >= (action.count as number)
            if (canNormal) {
                const options = action.optional === true ? [KAIHOU_AS_PLACED_OPT, KAIHOU_NORMAL_OPT, KAIHOU_DECLINE_OPT] : [KAIHOU_AS_PLACED_OPT, KAIHOU_NORMAL_OPT]
                requestChoice(state, owner, `${sourceName}：指定されたコアの扱いを選んでください`, [], false, { ...action, confirmed: true }, self, "option", options)
                return
            }
            if (action.optional === true && !action.confirmed) {
                recordGrandwalkerCores(state, 0)
                requestActivationConfirm(
                    state,
                    owner,
                    `${sourceName}：指定されたコア${action.count}個を自分のスピリットに置いたものとして発揮しますか？（コアは移動しません）`,
                    { ...action, confirmed: true, asPlacedChoice: "asPlaced" },
                    self,
                    undefined,
                    { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType, sourceColors: ctx.srcColors },
                    "発揮する",
                )
                return
            }
            const treated = action.count as number
            recordGrandwalkerCores(state, treated)
            log(state, `${sourceName}：指定されたコア${treated}個を自分のスピリットに置いたものとして発揮した。（コアは移動しない）`)
            return
        }
    }
    if (matches.length === 0 && reserveAvail <= 0) {
        recordGrandwalkerCores(state, action.movedSoFar ?? 0)
        return
    }

    let destInst: CardInstance | null = null
    if (action.to === "self") {
        if (self === null || findInstanceAnywhere(state, self.instanceId) === undefined || coreIntakeRefused(self, self.instanceId)) {
            recordGrandwalkerCores(state, action.movedSoFar ?? 0)
            return
        }
        destInst = self
    } else if (action.to === "lastSummonedBurstSelf") {
        const burstSummonedId = lastBurstSummonedOf(state)
        destInst = burstSummonedId === undefined ? null : (targetableSpirits(state, owner, (s) => s.instanceId === burstSummonedId && !coreIntakeRefused(s, self?.instanceId))[0] ?? null)
        if (destInst === null) {
            recordGrandwalkerCores(state, action.movedSoFar ?? 0)
            return
        }
    } else if (action.to === "ownSpirit") {
        const destFilter = action.destFilter as ResolvedTargetFilter | undefined
        const spirits = targetableSpirits(
            state,
            owner,
            (s) => !coreIntakeRefused(s, self?.instanceId) && (destFilter === undefined || matchesTarget(state, owner, s, destFilter, self?.instanceId)),
        )
        if (spirits.length === 0) {
            recordGrandwalkerCores(state, action.movedSoFar ?? 0)
            return
        }
    }

    if (action.optional === true && !action.confirmed && state.interactiveTargets) {
        recordGrandwalkerCores(state, 0)
        const prompt =
            action.to === "void"
                ? `${sourceName}：創界神ネクサスのコアをボイドに置きますか？`
                : `${sourceName}：創界神ネクサスのコアを置きますか？`
        requestActivationConfirm(
            state,
            owner,
            prompt,
            { ...action, confirmed: true },
            self,
            undefined,
            { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType, sourceColors: ctx.srcColors },
            "置く",
        )
        return
    }

    if (action.to === "ownSpirit") {
        const destFilter = action.destFilter as ResolvedTargetFilter | undefined
        const spirits = targetableSpirits(
            state,
            owner,
            (s) => !coreIntakeRefused(s, self?.instanceId) && (destFilter === undefined || matchesTarget(state, owner, s, destFilter, self?.instanceId)),
        )
        if (action.destSpiritId !== undefined) {
            destInst = spirits.find((s) => s.instanceId === action.destSpiritId) ?? null
        } else if (action.spreadRemaining === undefined && targetInstanceId !== undefined && spirits.some((s) => s.instanceId === targetInstanceId)) {
            destInst = spirits.find((s) => s.instanceId === targetInstanceId) ?? null
        } else if (spirits.length === 1) {
            destInst = spirits[0]!
        } else if (spirits.length > 1) {
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コアを置く自分のスピリットを選んでください`,
                    spirits.map((s) => s.instanceId),
                    false,
                    action,
                    self,
                    "target",
                )
                return
            }
            // 非対話：場の先頭のスピリット
            destInst = spirits[0]!
        }
        if (destInst === null) {
            recordGrandwalkerCores(state, action.movedSoFar ?? 0)
            return
        }
    }

    const withDest = destInst !== null && action.to === "ownSpirit" ? { ...action, destSpiritId: destInst.instanceId } : action

    let wanted: number | "all" =
        withDest.chosenAmount !== undefined
            ? withDest.chosenAmount
            : action.count === "all"
              ? "all"
              : action.countCounter !== undefined
                ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, ctx.srcType)
                : action.count

    let current = withDest
    if (action.upTo === true && current.chosenAmount === undefined) {
        if (chosenOption !== undefined) {
            const picked = Number(chosenOption)
            if (!Number.isFinite(picked) || picked <= 0) {
                recordGrandwalkerCores(state, 0)
                return
            }
            wanted = picked
            current = { ...current, chosenAmount: picked }
        } else {
            const maxByShare =
                action.share === "spread"
                    ? matches.reduce((sum, m) => sum + takeableOf(m), 0)
                    : Math.max(...matches.map(takeableOf))
            const cap = wanted === "all" ? maxByShare : Math.min(wanted, maxByShare)
            if (cap <= 0) {
                recordGrandwalkerCores(state, 0)
                return
            }
            if (state.interactiveTargets && cap > 1) {
                const options = Array.from({ length: cap }, (_, i) => String(i + 1))
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：創界神ネクサスから動かすコアの数を選んでください（最大${cap}個）`,
                    [],
                    false,
                    current,
                    self,
                    "option",
                    options,
                    undefined,
                    true,
                )
                return
            }
            // 非対話：上限まで最大数を選ぶ
            wanted = cap
            current = { ...current, chosenAmount: cap }
        }
    }

    if (typeof wanted === "number" && wanted <= 0) {
        recordGrandwalkerCores(state, current.movedSoFar ?? 0)
        return
    }

    const placeOpts = { srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes }
    const finishTake = (totalMoved: number, gwMoved: number): void => {
        recordGrandwalkerCores(state, totalMoved)
        if (gwMoved > 0 && action.to !== "void") {
            notifyKaihouCoresPlaced(state, owner, action.to, destInst, gwMoved)
        }
    }
    if (action.share === "each") {
        let total = 0
        for (const m of matches) {
            const n = wanted === "all" ? takeableOf(m) : wanted
            total += takeCoresFromGrandwalker(state, m.pid, m.inst, n, action.to, owner, destInst, sourceName, placeOpts)
        }
        finishTake(total, total)
        return
    }

    if (action.share === "one") {
        const enough = typeof wanted === "number" ? matches.filter((m) => takeableOf(m) >= wanted) : matches
        const cands = enough.length > 0 ? enough : matches
        let chosen: { pid: PlayerId; inst: CardInstance } | undefined
        if (targetInstanceId !== undefined && cands.some((c) => c.inst.instanceId === targetInstanceId)) {
            chosen = cands.find((c) => c.inst.instanceId === targetInstanceId)
        } else if (cands.length === 1) {
            chosen = cands[0]
        } else if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを使う創界神ネクサスを選んでください`,
                cands.map((c) => c.inst.instanceId),
                false,
                current,
                self,
                "target",
            )
            return
        } else {
            chosen = pickAutoTakeTarget(state, cands, action.to, owner)
        }
        if (chosen === undefined) {
            recordGrandwalkerCores(state, 0)
            return
        }
        const n = wanted === "all" ? takeableOf(chosen) : wanted
        const moved = takeCoresFromGrandwalker(state, chosen.pid, chosen.inst, n, action.to, owner, destInst, sourceName, placeOpts)
        finishTake(moved, moved)
        return
    }

    // share === "spread"
    if (wanted === "all") {
        let total = 0
        for (const m of matches) {
            total += takeCoresFromGrandwalker(state, m.pid, m.inst, takeableOf(m), action.to, owner, destInst, sourceName, placeOpts)
        }
        finishTake(total, total)
        return
    }

    const totalWanted = wanted
    const pickedRec: Record<string, number> = { ...(current.spreadPicked ?? {}) }
    const spreadTo: "void" | "trash" | "reserve" | "instance" =
        action.to === "void" ? "void" : action.to === "ownTrash" ? "trash" : action.to === "ownerReserve" ? "reserve" : "instance"
    const reserveId = coreZoneChoiceId("reserve", owner)
    const canAlsoReserve = action.alsoFromReserve === true && action.to === "ownSpirit"

    const remOf = (m: { pid: PlayerId; inst: CardInstance }): number => Math.max(0, takeableOf(m) - (pickedRec[m.inst.instanceId] ?? 0))
    const remReserve = (): number => (canAlsoReserve ? Math.max(0, reserveTakeableForGrandwalkerPay(state, owner, action.to) - (pickedRec[reserveId] ?? 0)) : 0)

    // 対話・非対話とも配分をすべて確定させてからまとめてコアを動かす（途中で盤面を変えない）
    const applyPlan = (reserveIncludeSoul?: boolean): void => {
        const resPlanned = pickedRec[reserveId] ?? 0
        if (reserveIncludeSoul === undefined && canAlsoReserve && destInst !== null && resPlanned > 0 && state.interactiveTargets) {
            const player = state.players[owner]
            const actual = Math.min(resPlanned, player.reserve)
            const hasSoul = soulCoreInReserve(player)
            const normalAvail = normalReserveOf(player)
            if (actual > 0 && hasSoul && normalAvail > 0 && actual <= normalAvail) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：リザーブからコアを置く際、[ソウルコア]を含めますか？`,
                    [],
                    false,
                    { ...current, spreadRemaining: 0, spreadPicked: pickedRec, reserveSoulTakeCount: actual },
                    self,
                    "option",
                    ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                )
                return
            }
        }
        let totalMoved = 0
        let gwMoved = 0
        const currentMatches = matchingGrandwalkers(state, owner, action.pick, self)
        for (const [id, count] of Object.entries(pickedRec)) {
            if (count <= 0) continue
            if (id === reserveId) {
                if (destInst === null) continue
                const player = state.players[owner]
                const actual = Math.min(count, player.reserve)
                if (actual <= 0) continue
                const includeSoul = reserveIncludeSoul ?? (soulCoreInReserve(player) && actual > normalReserveOf(player))
                totalMoved += takeCoresFromReserveToSpirit(state, owner, actual, destInst, sourceName, includeSoul, placeOpts, self)
                continue
            }
            const m = currentMatches.find((x) => x.inst.instanceId === id)
            if (m === undefined) continue
            const taken = takeCoresFromGrandwalker(state, m.pid, m.inst, count, action.to, owner, destInst, sourceName, placeOpts)
            totalMoved += taken
            gwMoved += taken
        }
        finishTake(totalMoved, gwMoved)
    }

    const step = (left: number): void => {
        if (state.winner || left <= 0) {
            applyPlan()
            return
        }
        const cands = matchingGrandwalkers(state, owner, action.pick, self).filter((m) => remOf(m) > 0)
        const resAvail = remReserve()
        const sourceCount = cands.length + (resAvail > 0 ? 1 : 0)
        if (sourceCount === 0) {
            applyPlan()
            return
        }
        const totalRemovable = cands.reduce((sum, c) => sum + remOf(c), 0) + resAvail
        // 候補が1通りしか無い（1か所のみ、または全候補から取れるだけ全部取るしかない）なら聞かない
        if (totalRemovable <= left) {
            for (const c of cands) {
                pickedRec[c.inst.instanceId] = (pickedRec[c.inst.instanceId] ?? 0) + remOf(c)
            }
            if (resAvail > 0) {
                pickedRec[reserveId] = (pickedRec[reserveId] ?? 0) + resAvail
            }
            applyPlan()
            return
        }
        if (sourceCount === 1) {
            if (cands.length === 1) {
                const take = Math.min(left, remOf(cands[0]!))
                pickedRec[cands[0]!.inst.instanceId] = (pickedRec[cands[0]!.inst.instanceId] ?? 0) + take
            } else {
                const take = Math.min(left, resAvail)
                pickedRec[reserveId] = (pickedRec[reserveId] ?? 0) + take
            }
            applyPlan()
            return
        }
        if (state.interactiveTargets) {
            const shownLeft = Math.min(left, totalRemovable)
            const candIds = [...cands.map((c) => c.inst.instanceId), ...(resAvail > 0 ? [reserveId] : [])]
            const caps = [
                ...cands.map((c) => ({ id: c.inst.instanceId, max: remOf(c) })),
                ...(resAvail > 0 ? [{ id: reserveId, max: resAvail }] : []),
            ]
            const spreadView: Partial<PendingChoice> =
                totalWanted === 1
                    ? {}
                    : {
                          coreSpread: {
                              total: totalWanted,
                              remaining: shownLeft,
                              to: spreadTo,
                              ...(spreadTo === "instance" && destInst !== null ? { toName: getCard(destInst.cardId).name } : {}),
                              picked: Object.entries(pickedRec)
                                  .filter(([, n]) => n > 0)
                                  .map(([id, count]) => ({ id, count })),
                              caps,
                              newBodyLimit: null,
                          },
                      }
            const promptTarget = canAlsoReserve ? "創界神ネクサス/リザーブ" : "創界神ネクサス"
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを使う${promptTarget}を選んでください${shownLeft > 1 ? `（あと${shownLeft}個）` : ""}`,
                candIds,
                false,
                { ...current, spreadRemaining: left, spreadPicked: pickedRec },
                self,
                "target",
                undefined,
                undefined,
                undefined,
                spreadView,
            )
            return
        }
        if (cands.length > 0) {
            const auto = pickAutoTakeTarget(state, cands, action.to, owner)
            pickedRec[auto.inst.instanceId] = (pickedRec[auto.inst.instanceId] ?? 0) + 1
            step(left - 1)
            return
        }
        pickedRec[reserveId] = (pickedRec[reserveId] ?? 0) + 1
        step(left - 1)
    }

    if (current.reserveSoulTakeCount !== undefined && chosenOption !== undefined && destInst !== null) {
        const includeSoul = chosenOption === "[ソウルコア]を含める"
        const nextCurrent = { ...current }
        delete nextCurrent.reserveSoulTakeCount
        current = nextCurrent
        applyPlan(includeSoul)
        return
    }

    if (current.spreadRemaining !== undefined && targetInstanceId !== undefined) {
        if (canAlsoReserve && targetInstanceId === reserveId && remReserve() > 0) {
            pickedRec[reserveId] = (pickedRec[reserveId] ?? 0) + 1
            step(current.spreadRemaining - 1)
            return
        }
        const chosen = matches.find((m) => m.inst.instanceId === targetInstanceId)
        if (chosen !== undefined && remOf(chosen) > 0) {
            pickedRec[chosen.inst.instanceId] = (pickedRec[chosen.inst.instanceId] ?? 0) + 1
            step(current.spreadRemaining - 1)
            return
        }
        step(current.spreadRemaining)
        return
    }

    step(totalWanted)
}

const placeGrandwalkerCoresHandler: ActionHandler<"placeGrandwalkerCores"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    let current = action
    let wanted =
        action.chosenAmount !== undefined
            ? action.chosenAmount
            : action.count === "all"
              ? Infinity
              : action.countCounter !== undefined
                ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, ctx.srcType)
                : action.count
    if (wanted <= 0) {
        recordGrandwalkerCores(state, action.movedSoFar ?? 0)
        return
    }

    const availableFrom = (forSelf: boolean): number => {
        switch (action.from) {
            case "void":
                return forSelf && coreGainBlocked(state, "void", self !== null && instKind(self) === "ultimate" ? "ultimate" : "spirit", ctx.srcColors, owner) !== null ? 0 : Infinity
            case "ownTrash":
                return Math.min(normalTrashOf(state.players[owner]), coreGainAllowance(state, owner, ctx.srcType, "trash", "field", ctx.srcColors))
            case "ownLife": {
                const p = state.players[owner]
                // Q19542：ライフの[ソウルコア]は創界神ネクサスには置けないが、このアルティメット自身には置ける
                const pool = forSelf ? p.life : normalLifeOf(state, owner)
                if (pool <= 0) return 0
                return Math.min(pool, lifeLossAllowed(state, { pid: owner, amount: pool, cause: "effect", actorPid: owner, sourceInstance: self ?? undefined }))
            }
            case "self": {
                if (self === null) return 0
                if (getCard(self.cardId).type === "nexus") {
                    if (state.players[owner].field.grandwalkers.some((g) => g.instanceId === self.instanceId)) {
                        return Math.min(normalCoresOn(state.players[owner], self), grandwalkerTakeableCores(state, owner, self, "self", owner, state.currentEffectSource))
                    }
                    return normalCoresOn(state.players[owner], self)
                }
                return coreRemovalAllowed(state, {
                    ownerPid: owner,
                    target: self,
                    amount: self.cores,
                    cause: "effect",
                    actorPid: owner,
                    sourceType: ctx.srcType,
                    soulMode: "normalOnly",
                })
            }
        }
    }

    const placeOnto = (gwOwner: PlayerId, gw: CardInstance, n: number): number => {
        const actual = Math.min(n, availableFrom(false), grandwalkerCoreCapacity(state, gwOwner, gw))
        if (actual <= 0) return 0
        switch (action.from) {
            case "void":
                break
            case "ownTrash": {
                const allowed = takeCoreGainAllowance(state, owner, ctx.srcType, "trash", "field", actual, ctx.srcColors)
                if (allowed <= 0) return 0
                state.players[owner].trashCores -= allowed
                return addGrandwalkerCores(state, gw, allowed, sourceName, null)
            }
            case "ownLife": {
                const { taken } = takeLifeCores(state, owner, actual, "instance", { toInstanceId: gw.instanceId })
                return addGrandwalkerCores(state, gw, taken, sourceName, null)
            }
            case "self": {
                if (self === null) return 0
                const isNexus = getCard(self.cardId).type === "nexus"
                if (isNexus) {
                    self.cores -= actual
                } else {
                    const taken = takeCoresFromSpirit(state, owner, self, actual, {
                        kind: "effect",
                        actorPid: owner,
                        sourceType: ctx.srcType,
                        sourceColors: ctx.srcColors,
                        sourceInstanceId: self.instanceId,
                        sourceCardId: self.cardId,
                        extraSourceTypes: undefined,
                        scope: "targeted",
                    })
                    return addGrandwalkerCores(state, gw, taken, sourceName, null)
                }
                break
            }
        }
        return addGrandwalkerCores(state, gw, actual, sourceName, action.from === "void" ? owner : null)
    }

    // 分けて置く途中で選択待ちを挟んでも、動かした総数（movedSoFar）をまとめてライフの減少とする
    const finish = (totalMoved: number): void => {
        recordGrandwalkerCores(state, totalMoved)
        if (action.from === "ownLife" && totalMoved > 0) {
            if (state.players[owner].life <= 0) {
                state.winner = opponentOf(owner)
                return
            }
            fireLifeLostTriggers(state, owner, { lifeReduced: totalMoved, lifeLossCause: { pid: owner, kind: "effect", sourceType: ctx.srcType, sourceInst: self } }, "ownFirst")
        }
    }

    const selfEligible = (): boolean =>
        action.orSelf === true &&
        action.from !== "self" &&
        self !== null &&
        findInstanceAnywhere(state, self.instanceId) !== null &&
        !coreIntakeRefused(self)

    type PlaceDest = { pid: PlayerId; inst: CardInstance; isSelf: boolean }
    const destinations = (): PlaceDest[] => [
        ...(selfEligible() && availableFrom(true) > 0 ? [{ pid: owner, inst: self!, isSelf: true }] : []),
        ...(availableFrom(false) > 0 && !grandwalkerCorePlacementBlocked(state)
            ? matchingGrandwalkers(state, owner, action.pick, self)
                  .filter((m) => grandwalkerCoreCapacity(state, m.pid, m.inst) > 0 && !(action.from === "void" && grandwalkerVoidCoreGainBlocked(state, m.pid, m.inst, owner)))
                  .map((m) => ({ ...m, isSelf: false }))
            : []),
    ]

    const selfVoidSource = {
        self,
        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        ...(ctx.srcColors !== undefined ? { srcColors: ctx.srcColors } : {}),
    }
    const selfVoidDecision = current.selfVoidDrawPending === true ? parseVoidCoreDrawOption(chosenOption) : undefined
    const askSelfVoidDraw = (resumeAction: typeof current, match: VoidCoreGainToDrawMatch): void => {
        requestChoice(
            state,
            owner,
            `${getCard(match.inst.cardId).name}：ボイドからコアを増やすかわりに、デッキから${match.effect.drawCount}枚ドローしますか？`,
            [],
            false,
            { ...resumeAction, selfVoidDrawPending: true },
            self,
            "option",
            [voidCoreDrawOptionLabel(match.effect.drawCount), VOID_CORE_OPTION_CORE],
            undefined,
            undefined,
            { sourceCardId: match.inst.cardId, effectDefId: match.effect.id },
        )
    }

    const placeOntoDest = (dest: PlaceDest, n: number): number => {
        if (!dest.isSelf) return placeOnto(dest.pid, dest.inst, n)
        const actual = Math.min(n, availableFrom(true))
        if (actual <= 0) return 0
        const placeOpts = { srcType: ctx.srcType, srcExtraTypes: state.currentEffectSource?.extraSourceTypes, actorPid: owner }
        switch (action.from) {
            case "void": {
                if (checkVoidCoreGainToDrawDirect(state, owner, selfVoidSource, selfVoidDecision).status === "replaced") {
                    return 0
                }
                const allowed = takeCoreGainAllowance(state, owner, ctx.srcType, "void", "field", actual, ctx.srcColors)
                if (allowed <= 0) return 0
                placeCoresOnSpirit(state, dest.inst, allowed, owner, { ...placeOpts, from: "void" })
                return allowed
            }
            case "ownTrash": {
                const allowed = takeCoreGainAllowance(state, owner, ctx.srcType, "trash", "field", actual, ctx.srcColors)
                if (allowed <= 0) return 0
                state.players[owner].trashCores -= allowed
                placeCoresOnSpirit(state, dest.inst, allowed, owner, { ...placeOpts, from: "trash" })
                return allowed
            }
            case "ownLife": {
                const { taken } = takeLifeCores(state, owner, actual, "instance", { toInstanceId: dest.inst.instanceId })
                if (taken > 0) placeCoresOnSpirit(state, dest.inst, taken, owner, { ...placeOpts, from: "life" })
                return taken
            }
            case "self":
                return 0
        }
    }

    const matches = destinations()
    if (matches.length === 0) {
        finish(action.movedSoFar ?? 0)
        return
    }
    if (action.optional === true && !action.confirmed && state.interactiveTargets) {
        requestActivationConfirm(
            state,
            owner,
            `${sourceName}：創界神ネクサスにコアを置きますか？`,
            { ...action, confirmed: true },
            self,
            undefined,
            { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType, sourceColors: ctx.srcColors },
            "置く",
        )
        return
    }

    const maxForDest = (d: PlaceDest): number => (d.isSelf ? availableFrom(true) : Math.min(availableFrom(false), grandwalkerCoreCapacity(state, d.pid, d.inst)))

    // G47-15（BS47-083）：upTo:"N個まで"は 1〜上限から選ぶ（対話時は選択肢提示、非対話時は上限）
    if (action.upTo === true && current.chosenAmount === undefined && current.spreadRemaining === undefined && current.selfVoidDrawPending !== true) {
        if (chosenOption !== undefined) {
            const picked = Number(chosenOption)
            if (!Number.isFinite(picked) || picked < 1) {
                finish(0)
                return
            }
            wanted = picked
            current = { ...current, chosenAmount: picked }
        } else {
            const maxByShare =
                action.share === "spread"
                    ? selfEligible()
                        ? availableFrom(true)
                        : Math.min(availableFrom(false), matches.reduce((sum, d) => sum + grandwalkerCoreCapacity(state, d.pid, d.inst), 0))
                    : Math.max(...matches.map(maxForDest))
            const cap = Math.min(wanted, maxByShare)
            if (cap <= 0) {
                finish(0)
                return
            }
            if (state.interactiveTargets && cap > 1) {
                const options = Array.from({ length: cap }, (_, i) => String(i + 1))
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：置くコアの数を選んでください（最大${cap}個）`,
                    [],
                    false,
                    current,
                    self,
                    "option",
                    options,
                    undefined,
                    true,
                )
                return
            }
            wanted = cap
            current = { ...current, chosenAmount: cap }
        }
    }

    if (action.share === "each") {
        const placeAll = (dests: PlaceDest[]): void => {
            if (action.from === "void" && wanted > 0 && availableFrom(true) > 0 && dests.some((d) => d.isSelf) && current.selfVoidDrawPending !== true) {
                const drawRes = checkVoidCoreGainToDrawDirect(state, owner, selfVoidSource)
                if (drawRes.status === "ask") {
                    askSelfVoidDraw({ ...current, chosenHosts: dests.map((d) => d.inst.instanceId) }, drawRes.match)
                    return
                }
            }
            let total = 0
            for (const m of dests) {
                total += placeOntoDest(m, wanted)
            }
            finish(total)
        }
        if (current.selfVoidDrawPending === true && current.chosenHosts !== undefined) {
            placeAll(matches.filter((m) => current.chosenHosts!.includes(m.inst.instanceId)))
            return
        }
        // hosts 以下なら聞かずに全部へ。上回るときは持ち主が置き先を1つずつ選び（同じものは選び直せない）、hosts 個を決めてから同時に置く
        const hosts = action.hosts
        if (hosts === undefined || matches.length <= hosts) {
            placeAll(matches)
            return
        }
        let chosen = (current.chosenHosts ?? []).filter((id) => matches.some((m) => m.inst.instanceId === id))
        if (targetInstanceId !== undefined && !chosen.includes(targetInstanceId) && matches.some((m) => m.inst.instanceId === targetInstanceId)) {
            chosen = [...chosen, targetInstanceId]
        }
        if (chosen.length < hosts) {
            const remaining = matches.filter((m) => !chosen.includes(m.inst.instanceId))
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コアを置く創界神ネクサスを選んでください（あと${hosts - chosen.length}つ）`,
                    remaining.map((m) => m.inst.instanceId),
                    false,
                    { ...current, chosenHosts: chosen },
                    self,
                    "target",
                )
                return
            }
            // 非対話：先頭から
            chosen = [...chosen, ...remaining.slice(0, hosts - chosen.length).map((m) => m.inst.instanceId)]
        }
        placeAll(matches.filter((m) => chosen.includes(m.inst.instanceId)))
        return
    }

    const promptTarget = action.orSelf === true ? "対象" : "創界神ネクサス"

    if (action.share === "one") {
        const enough = matches.filter((m) => maxForDest(m) >= wanted)
        const cands = enough.length > 0 ? enough : matches
        let chosen: PlaceDest | undefined
        if (current.selfVoidDrawPending === true && current.chosenHosts?.[0] !== undefined) {
            chosen = matches.find((m) => m.inst.instanceId === current.chosenHosts![0])
        } else if (targetInstanceId !== undefined && cands.some((m) => m.inst.instanceId === targetInstanceId)) {
            chosen = cands.find((m) => m.inst.instanceId === targetInstanceId)
        } else if (cands.length === 1) {
            chosen = cands[0]
        } else if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを置く${promptTarget}を選んでください`,
                cands.map((m) => m.inst.instanceId),
                false,
                current,
                self,
                "target",
            )
            return
        } else {
            // 非対話：先頭側
            chosen = cands[0]
        }
        if (chosen === undefined) {
            finish(0)
            return
        }
        if (chosen.isSelf && action.from === "void" && wanted > 0 && availableFrom(true) > 0 && current.selfVoidDrawPending !== true) {
            const drawRes = checkVoidCoreGainToDrawDirect(state, owner, selfVoidSource)
            if (drawRes.status === "ask") {
                askSelfVoidDraw({ ...current, chosenHosts: [chosen.inst.instanceId] }, drawRes.match)
                return
            }
        }
        const moved = placeOntoDest(chosen, wanted)
        finish(moved)
        return
    }

    // share === "spread"
    let movedSoFar = current.movedSoFar ?? 0
    const step = (left: number): void => {
        if (state.winner || left <= 0) {
            finish(movedSoFar)
            return
        }
        const cands = destinations()
        if (cands.length === 0) {
            finish(movedSoFar)
            return
        }
        if (cands.length === 1) {
            if (cands[0]!.isSelf && action.from === "void" && availableFrom(true) > 0 && current.selfVoidDrawPending !== true) {
                const drawRes = checkVoidCoreGainToDrawDirect(state, owner, selfVoidSource)
                if (drawRes.status === "ask") {
                    askSelfVoidDraw({ ...current, spreadRemaining: left, movedSoFar }, drawRes.match)
                    return
                }
            }
            const moved = placeOntoDest(cands[0]!, left)
            finish(movedSoFar + moved)
            return
        }
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを置く${promptTarget}を選んでください${left > 1 ? `（あと${left}個）` : ""}`,
                cands.map((c) => c.inst.instanceId),
                false,
                { ...current, spreadRemaining: left, movedSoFar },
                self,
                "target",
            )
            return
        }
        // 非対話：先頭側
        const moved = placeOntoDest(cands[0]!, 1)
        if (moved <= 0) {
            finish(movedSoFar)
            return
        }
        movedSoFar += moved
        step(left - moved)
    }

    if (current.selfVoidDrawPending === true && current.spreadRemaining !== undefined) {
        const chosen = current.chosenHosts?.[0] !== undefined ? matches.find((m) => m.inst.instanceId === current.chosenHosts![0]) : matches.find((m) => m.isSelf)
        const remaining = current.spreadRemaining
        const isSingle = current.chosenHosts === undefined
        const { selfVoidDrawPending: _omitPending, chosenHosts: _omitHosts, ...cleared } = current
        current = cleared
        if (chosen !== undefined) {
            const moved = placeOntoDest(chosen, isSingle ? remaining : 1)
            movedSoFar += moved
            if (isSingle) {
                finish(movedSoFar)
                return
            }
            step(remaining - (moved > 0 ? moved : 1))
            return
        }
        step(remaining)
        return
    }

    if (current.spreadRemaining !== undefined && targetInstanceId !== undefined) {
        const chosen = matches.find((m) => m.inst.instanceId === targetInstanceId)
        if (chosen !== undefined) {
            if (chosen.isSelf && action.from === "void" && availableFrom(true) > 0) {
                const drawRes = checkVoidCoreGainToDrawDirect(state, owner, selfVoidSource)
                if (drawRes.status === "ask") {
                    askSelfVoidDraw({ ...current, spreadRemaining: current.spreadRemaining, movedSoFar, chosenHosts: [chosen.inst.instanceId] }, drawRes.match)
                    return
                }
            }
            const moved = placeOntoDest(chosen, 1)
            movedSoFar += moved
            step(current.spreadRemaining - (moved > 0 ? moved : 1))
            return
        }
        step(current.spreadRemaining)
        return
    }

    step(wanted)
}

// 創界神ネクサスが破壊などでフィールドを離れてトラッシュへ置かれる共通処理（docs/design/GRANDWALKER.md 62・69行：通常コアはボイドへ、[ソウルコア]はリザーブへ。Q629・Q22727）
export function leaveGrandwalkerToTrash(
    state: GameState,
    gwOwner: PlayerId,
    gw: CardInstance,
    sourceName: string,
    deferKeeps = false,
    byOpponent = false,
    braveCantRemain = false,
): boolean {
    const gwPlayer = state.players[gwOwner]
    const idx = gwPlayer.field.grandwalkers.findIndex((g) => g.instanceId === gw.instanceId)
    if (idx < 0) return false
    gwPlayer.field.grandwalkers.splice(idx, 1)
    delete gw.tenshin
    const hasSoul = gwPlayer.soulCore?.zone === "instance" && gwPlayer.soulCore.instanceId === gw.instanceId
    const normalCount = normalCoresOn(gwPlayer, gw)
    if (hasSoul) {
        gwPlayer.soulCore = { zone: "reserve" }
        gwPlayer.reserve += 1
    }
    gw.cores = 0
    const gwZoneId = zoneCardId(gw)
    gwPlayer.trashCards.push(gwZoneId)
    notifyTrashGained(state, gwOwner, [gwZoneId])
    log(
        state,
        `${sourceName}：${gwPlayer.name}の${getCard(gw.cardId).name}を破壊した。` +
            (normalCount > 0 ? `（コア${normalCount}個はボイドへ` : "") +
            (hasSoul ? `${normalCount > 0 ? "、" : "（"}[ソウルコア]はリザーブへ` : "") +
            (normalCount > 0 || hasSoul ? "）" : ""),
    )
    detachBravesOnLeave(state, gwOwner, gw, deferKeeps, "trash", braveCantRemain, undefined, byOpponent)
    if (hasSoul) resolveOwnSoulCoreToReserveHandItems(state, [gwOwner])
    return true
}

// 創界神ネクサス1つを破壊する共通の入口（destroyGrandwalkerTargets と nexusDestroyGrandwalkerGrant で共用）
export function destroyOneGrandwalker(
    state: GameState,
    owner: PlayerId,
    pid: PlayerId,
    m: CardInstance,
    sourceName: string,
    sourceIsGrandwalker: boolean,
    sourceType: CardType | undefined,
    sourceColors: Color[] | undefined,
    piercesTenshinOnly: boolean,
    deferFlush = false,
    sourceCardId?: string,
    sourceInstanceId?: string,
    pierce?: Pierce,
    braveCantRemain = false,
    suppressOwnEffects = false,
): boolean {
    // Q1174・Q1185：【転神】中の創界神ネクサスは創界神ネクサス以外の効果では破壊されない（お互いの効果で防げない pierce は貫通）
    if (isTenshin(m) && !sourceIsGrandwalker && !piercesTenshinOnly && !pierces(pierce, null)) {
        log(state, `${sourceName}：${getCard(m.cardId).name}は【転神】中のため創界神ネクサス以外の効果では破壊されない。`)
        return false
    }
    const denial = destroyDenial(state, {
        ownerPid: pid,
        target: m,
        cause: "effect",
        actorPid: owner,
        ...(sourceType !== undefined ? { sourceType } : {}),
        ...(sourceColors !== undefined ? { sourceColors } : {}),
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
        ...(pierce !== undefined ? { pierce } : {}),
    })
    if (denial !== null) {
        log(state, `${sourceName}：${getCard(m.cardId).name}は${denial}のため破壊されない。`)
        return false
    }
    // C15B-13（CB15-071 衛星ゼア）：創界神ネクサスが破壊される代わりに同じ状態でフィールドに残る効果
    const gwRevive = findGrandwalkerReviveSource(state, pid, m, pid !== owner)
    if (gwRevive) {
        if (!state.interactiveTargets || !gwRevive.effect.optional) {
            noteCoverage(gwRevive.effect, "reviveOnDestroy")
            log(state, `${state.players[pid].name}の${getCard(m.cardId).name}は、${getCard(gwRevive.source.cardId).name}の効果で破壊される代わりに同じ状態でフィールドに残った。`)
            return false
        }
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${getCard(gwRevive.source.cardId).name}：${getCard(m.cardId).name}を破壊される代わりに同じ状態でフィールドに残しますか？`,
            candidates: [],
            options: ["フィールドに残す", "破壊する"],
            optional: false,
            action: {
                type: "grandwalkerReviveDecideInternal",
                gwOwnerPid: pid,
                gwInstanceId: m.instanceId,
                sourceInstanceId: gwRevive.source.instanceId,
                effectId: gwRevive.effect.id,
                destroySourceName: sourceName,
                byOpponent: pid !== owner,
                braveCantRemain,
                suppressOwnEffects,
            },
            selfInstanceId: gwRevive.source.instanceId,
            sourceCardId: gwRevive.source.cardId,
        })
        return false
    }
    // F55A-3（BS55-004）：破壊した創界神ネクサス自身の効果（破壊時・残存効果等）を発揮させない
    if (suppressOwnEffects) m.negatedDuringAction = true
    const ok = leaveGrandwalkerToTrash(state, pid, m, sourceName, true, pid !== owner, braveCantRemain)
    if (ok && !deferFlush) {
        refreshLevelAsOverrides(state)
        flushBraveKeeps(state)
        notifyOwnGrandwalkerDestroyed(state, pid, m)
    }
    return ok
}

export const grandwalkerReviveDecideInternalHandler: ActionHandler<"grandwalkerReviveDecideInternal"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    const gw = state.players[action.gwOwnerPid].field.grandwalkers.find((g) => g.instanceId === action.gwInstanceId)
    if (!gw) return
    const src = effectSources(state, action.gwOwnerPid).find((n) => n.instanceId === action.sourceInstanceId)
    if (chosenOption === "フィールドに残す") {
        const eff = src ? getCard(src.cardId).effects.find((e) => e.id === action.effectId) : undefined
        if (eff) noteCoverage(eff, "reviveOnDestroy")
        log(state, `${state.players[action.gwOwnerPid].name}の${getCard(gw.cardId).name}は、${src ? getCard(src.cardId).name : "効果"}の効果で破壊される代わりに同じ状態でフィールドに残った。`)
        return
    }
    if (action.suppressOwnEffects) gw.negatedDuringAction = true
    const ok = leaveGrandwalkerToTrash(state, action.gwOwnerPid, gw, action.destroySourceName, true, action.byOpponent, action.braveCantRemain)
    if (ok) {
        refreshLevelAsOverrides(state)
        flushBraveKeeps(state)
        notifyOwnGrandwalkerDestroyed(state, action.gwOwnerPid, gw)
    }
}

// 選んだ創界神ネクサスを破壊する共通の後始末（形①の残す選択の後・形②の選択の後・destroy{all,alsoGrandwalker} で同じものを通す）
export function destroyGrandwalkerTargets(
    state: GameState,
    owner: PlayerId,
    targets: { pid: PlayerId; m: CardInstance }[],
    sourceName: string,
    sourceIsGrandwalker: boolean,
    sourceType: CardType | undefined,
    sourceColors: Color[] | undefined,
    sourceCardId: string | undefined,
    sourceInstanceId: string | undefined,
    piercesTenshinOnly: boolean,
    pierce?: Pierce,
    braveCantRemain = false,
    suppressOwnEffects = false,
): number {
    const destroyed = targets.filter(({ pid, m }) =>
        destroyOneGrandwalker(state, owner, pid, m, sourceName, sourceIsGrandwalker, sourceType, sourceColors, piercesTenshinOnly, true, sourceCardId, sourceInstanceId, pierce, braveCantRemain, suppressOwnEffects),
    )
    if (destroyed.length > 0) {
        recordMoved(state, destroyed.map(({ m }) => m.cardId))
        refreshLevelAsOverrides(state)
        flushBraveKeeps(state)
        for (const { pid, m } of destroyed) notifyOwnGrandwalkerDestroyed(state, pid, m)
    }
    return destroyed.length
}

// destroyGrandwalker 形②の候補（filter に合い、この効果の対象に取れる創界神ネクサス）。
// simultaneous の draw＋destroyGrandwalker（F5253-24：ドロー前に指定する）も同じ候補を使う
export function grandwalkerDestroyCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "destroyGrandwalker"; count: number }>,
    source: { type: CardType | undefined; colors: Color[] | undefined; cardId: string | undefined; instanceId: string | undefined },
): { pid: PlayerId; m: CardInstance }[] {
    const targetPids: PlayerId[] = action.side === "opponent" ? [opponentOf(owner)] : action.side === "own" ? [owner] : ["p1", "p2"]
    const candidates: { pid: PlayerId; m: CardInstance }[] = []
    for (const pid of targetPids) {
        for (const gw of state.players[pid].field.grandwalkers) {
            if (!matchesGrandwalkerDestroyFilter(state, pid, gw, action.filter)) continue
            if (
                untargetableAgainst(state, pid, gw, {
                    op: "destroy",
                    scope: "targeted",
                    actorPid: owner,
                    ...(source.type !== undefined ? { sourceType: source.type } : {}),
                    ...(source.colors !== undefined ? { sourceColors: source.colors } : {}),
                    ...(source.cardId !== undefined ? { sourceCardId: source.cardId } : {}),
                    ...(source.instanceId !== undefined ? { sourceInstanceId: source.instanceId } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                }) !== null
            ) {
                continue
            }
            candidates.push({ pid, m: gw })
        }
    }
    return candidates
}

const destroyGrandwalkerHandler: ActionHandler<"destroyGrandwalker"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const sourceType = ctx.srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined)
    const sourceColors =
        state.currentEffectSource?.colors ??
        (ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined)
    const sourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
    const sourceInstanceId = self?.instanceId ?? state.currentEffectSource?.instanceId
    // Q1174・Q1185：発生源が創界神ネクサス（その【神技】・【神域】を含む）かどうか
    const hasSourceInfo =
        self !== null ||
        ctx.sourceCardId !== undefined ||
        ctx.srcType !== undefined ||
        ctx.usedVia !== undefined ||
        ctx.fromGrandwalkerSkill !== undefined
    const sourceIsGrandwalker =
        !hasSourceInfo ||
        ctx.usedVia === "grandwalkerSkill" ||
        ctx.fromGrandwalkerSkill !== undefined ||
        (ctx.sourceCardId !== undefined && getCard(ctx.sourceCardId).nexusKind === "grandwalker") ||
        (self !== null &&
            (getCard(self.cardId).nexusKind === "grandwalker" ||
                hostsOf(state.players[owner], self).some((h) => getCard(h.cardId).nexusKind === "grandwalker")))
    // 形④：pick に合う創界神ネクサスすべてを破壊する（F55C-3・BS55-X01）
    if (action.all === true) {
        const targets = matchingGrandwalkers(state, owner, action.pick, self).map(({ pid, inst }) => ({ pid, m: inst }))
        if (targets.length === 0) return
        destroyGrandwalkerTargets(state, owner, targets, sourceName, sourceIsGrandwalker, sourceType, sourceColors, sourceCardId, sourceInstanceId, false, undefined, false, action.suppressOwnEffects)
        return
    }
    const targetPids: PlayerId[] = action.side === "opponent" ? [opponentOf(owner)] : action.side === "own" ? [owner] : ["p1", "p2"]
    // 形②：候補から使った側が count 個を選んで破壊する（候補が count 以下なら聞かずに対象を確定する）
    if (action.count !== undefined) {
        const candidates = grandwalkerDestroyCandidates(state, owner, action, {
            type: sourceType,
            colors: sourceColors,
            cardId: sourceCardId,
            instanceId: sourceInstanceId,
        })
        const piercesTenshinOnly = action.filter !== null && "piercesTenshinOnly" in action.filter && action.filter.piercesTenshinOnly === true
        const suppressOwn = action.suppressOwnEffects === true
        if (candidates.length === 0) return
        if (candidates.length <= action.count) {
            destroyGrandwalkerTargets(state, owner, candidates, sourceName, sourceIsGrandwalker, sourceType, sourceColors, sourceCardId, sourceInstanceId, piercesTenshinOnly, undefined, false, suppressOwn)
            return
        }
        const pickedIds = [...(action.pickedIds ?? [])]
        if (targetInstanceId !== undefined && !pickedIds.includes(targetInstanceId) && candidates.some((c) => c.m.instanceId === targetInstanceId)) {
            pickedIds.push(targetInstanceId)
        }
        if (pickedIds.length < action.count) {
            const remaining = candidates.filter((c) => !pickedIds.includes(c.m.instanceId))
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    action.count > 1
                        ? `${sourceName}：破壊する創界神ネクサスを選んでください（${pickedIds.length + 1}/${action.count}）`
                        : `${sourceName}：破壊する創界神ネクサスを選んでください`,
                    remaining.map((c) => c.m.instanceId),
                    false,
                    { ...action, pickedIds },
                    self,
                    "target",
                )
                return
            }
            for (const c of remaining.slice(0, action.count - pickedIds.length)) {
                pickedIds.push(c.m.instanceId)
            }
        }
        const picked = candidates.filter((c) => pickedIds.includes(c.m.instanceId))
        destroyGrandwalkerTargets(state, owner, picked, sourceName, sourceIsGrandwalker, sourceType, sourceColors, sourceCardId, sourceInstanceId, piercesTenshinOnly, undefined, false, suppressOwn)
        return
    }
    // 形③：全体で keepTotal 個だけ残して残りを破壊する（F55A-19・BS55-033・BS55-TCP06裏）
    if (action.keepTotal !== undefined) {
        const all: { pid: PlayerId; m: CardInstance }[] = []
        for (const pid of targetPids) {
            for (const gw of state.players[pid].field.grandwalkers) {
                all.push({ pid, m: gw })
            }
        }
        if (all.length <= action.keepTotal) return
        if (action.optional && action.confirmed !== true && state.interactiveTargets) {
            requestActivationConfirm(
                state,
                owner,
                `${sourceName}：創界神ネクサスが${action.keepTotal}つだけになるように破壊しますか？`,
                { ...action, confirmed: true },
                self,
                undefined,
                undefined,
                "破壊する",
            )
            return
        }
        const keptIds = [...(action.keptIds ?? [])]
        if (targetInstanceId !== undefined && !keptIds.includes(targetInstanceId) && all.some((x) => x.m.instanceId === targetInstanceId)) {
            keptIds.push(targetInstanceId)
        }
        if (keptIds.length < action.keepTotal) {
            const remaining = all.filter((x) => !keptIds.includes(x.m.instanceId))
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    action.keepTotal > 1
                        ? `${sourceName}：場に残す創界神ネクサスを選んでください（${keptIds.length + 1}/${action.keepTotal}）`
                        : `${sourceName}：場に残す創界神ネクサスを選んでください`,
                    remaining.map((x) => x.m.instanceId),
                    false,
                    { ...action, confirmed: true, keptIds },
                    self,
                    "target",
                )
                return
            }
            for (const x of remaining.slice(0, action.keepTotal - keptIds.length)) {
                keptIds.push(x.m.instanceId)
            }
        }
        const targets = all.filter((x) => !keptIds.includes(x.m.instanceId))
        const destroyedCount = destroyGrandwalkerTargets(state, owner, targets, sourceName, sourceIsGrandwalker, sourceType, sourceColors, sourceCardId, sourceInstanceId, false, undefined, false, action.suppressOwnEffects === true)
        if (destroyedCount > 0 && action.thenOnDestroyed !== undefined) {
            ctx.resolve(action.thenOnDestroyed, ctx)
        }
        return
    }
    const groups: { pid: PlayerId; name: string; members: CardInstance[] }[] = []
    for (const pid of targetPids) {
        const byName = new Map<string, CardInstance[]>()
        for (const gw of state.players[pid].field.grandwalkers) {
            const name = getCard(gw.cardId).name
            const list = byName.get(name)
            if (list !== undefined) list.push(gw)
            else byName.set(name, [gw])
        }
        for (const [name, members] of byName) {
            if (members.length > action.keepPerName) groups.push({ pid, name, members })
        }
    }
    if (groups.length === 0) return
    if (action.optional && action.confirmed !== true && state.interactiveTargets) {
        requestActivationConfirm(
            state,
            owner,
            `${sourceName}：カード名が同じ創界神ネクサスを${action.keepPerName}つずつ残して破壊しますか？`,
            { ...action, confirmed: true },
            self,
            undefined,
            undefined,
            "破壊する",
        )
        return
    }
    const keptIds = [...(action.keptIds ?? [])]
    if (targetInstanceId !== undefined && !keptIds.includes(targetInstanceId)) keptIds.push(targetInstanceId)
    for (const group of groups) {
        const keptInGroup = group.members.filter((m) => keptIds.includes(m.instanceId))
        if (keptInGroup.length >= action.keepPerName) continue
        const remaining = group.members.filter((m) => !keptIds.includes(m.instanceId))
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：場に残す${group.name}を選んでください`,
                remaining.map((m) => m.instanceId),
                false,
                { ...action, confirmed: true, keptIds },
                self,
                "target",
            )
            return
        }
        for (const m of remaining.slice(0, action.keepPerName - keptInGroup.length)) {
            keptIds.push(m.instanceId)
        }
    }
    const targets: { pid: PlayerId; m: CardInstance }[] = []
    for (const group of groups) {
        for (const m of group.members) {
            if (!keptIds.includes(m.instanceId)) targets.push({ pid: group.pid, m })
        }
    }
    destroyGrandwalkerTargets(state, owner, targets, sourceName, sourceIsGrandwalker, sourceType, sourceColors, sourceCardId, sourceInstanceId, false)
}

const handlers = {
    placeGrandwalkerCores: placeGrandwalkerCoresHandler,
    takeGrandwalkerCores: takeGrandwalkerCoresHandler,
    destroyGrandwalker: destroyGrandwalkerHandler,
} satisfies Partial<ActionRegistry>

export default handlers
