// 枠ごとに異なる絞り込みで同時にカードを選んで動かす処理（moveCards.picks。Q25449）
// picksOptional のときは枠ごとに「選ばない」も選べる（「1枚ずつ〜できる」。BS38-CP08 #1544）。
// その場合、前の枠で後の枠の候補を潰す選び方も許すので、最大枚数を保つ候補への絞り込みはしない。
// 両系統を持つカードはどちらの枠の候補にも入る（絞り込みは系統の有無で見るため）。同じカードの2枠使いは used で防ぐ
import type { ActionCtx } from "./types"
import type { CardPick, GameState, MoveCardsOtherAction, MoveCardsSummonAction, PlayerId } from "../../type"
import { getCard, log, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import { flushSummonBatch, startSummonBatch } from "../summon"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { notifyHandGained, summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../EffectModules"
import { recordMoved } from "../record"
import { summonExhaustedAfterMods } from "../keywords/keywordReveal"
import { handGainDenial } from "../handGate"
import { pushHandFromTrashWithSummonOffer } from "../zones/trashToHandSummon"
import { destVerb } from "../destVerb"
import { isEffectPayPaid } from "../../../../shared/rules/effectPay"

// picks は召喚の枝と dest:"hand" の picks 枝の欄（#1466・BS36 F2）
type MoveCards = MoveCardsSummonAction | Extract<MoveCardsOtherAction, { dest: "hand"; picks: CardPick[] }>
type PickZone = "hand" | "trash" | "tegamoto" | "revealed"
type PickCandidateFn = (pick: CardPick, pendingZone?: "hand" | "trash" | "tegamoto") => number[]

function zoneLabel(z: "hand" | "trash" | "tegamoto"): string {
    return z === "hand" ? "手札" : z === "tegamoto" ? "手元" : "トラッシュ"
}

function zoneOf(state: GameState, pid: PlayerId, from: MoveCards["from"]): string[] {
    if (from === "revealed") return state.revealedCards?.cardIds ?? []
    const player = state.players[pid]
    if (from === "hand") return player.hand
    if (from === "deck") return player.deck
    if (from === "tegamoto") return player.tegamoto
    return player.trashCards
}

// 枠 start..末尾 で重複なく割り当てられる最大枚数（二部最大マッチング・文字列キー版）
function maxSlotMatchKeys(slotCands: string[][], start: number, used: Set<string>): number {
    if (start >= slotCands.length) return 0
    let best = maxSlotMatchKeys(slotCands, start + 1, used)
    for (const key of slotCands[start]!) {
        if (used.has(key)) continue
        used.add(key)
        const v = 1 + maxSlotMatchKeys(slotCands, start + 1, used)
        used.delete(key)
        if (v > best) best = v
        if (best === slotCands.length - start) return best
    }
    return best
}

// 枠 start..末尾 で重複なく割り当てられる最大枚数（二部最大マッチング）
function maxSlotMatch(slotCands: number[][], start: number, used: Set<number>): number {
    if (start >= slotCands.length) return 0
    let best = maxSlotMatch(slotCands, start + 1, used)
    for (const idx of slotCands[start]!) {
        if (used.has(idx)) continue
        used.add(idx)
        const v = 1 + maxSlotMatch(slotCands, start + 1, used)
        used.delete(idx)
        if (v > best) best = v
        if (best === slotCands.length - start) return best
    }
    return best
}

export function moveCardsPicksCandidates(picks: CardPick[], candsForPick: PickCandidateFn): number[] {
    const seen = new Set<number>()
    for (const p of picks) {
        for (const j of candsForPick(p)) seen.add(j)
    }
    return [...seen].sort((a, b) => a - b)
}

export function moveWithPicks(ctx: ActionCtx, action: MoveCards, candsForPick: PickCandidateFn): void {
    const { state, owner, opp, self, sourceName, chosenCardIndex } = ctx
    const pid = action.side === "opponent" ? opp : owner
    const from = action.pendingZone !== undefined && action.pendingZone !== "burst" ? action.pendingZone : action.from
    const zonePid = from === "revealed" ? (state.revealedCards?.pid ?? owner) : pid
    const zone = zoneOf(state, zonePid, from)

    if (action.picksQueue !== undefined) {
        const queue = action.picksQueue
        const queueZones = "picksQueueZones" in action ? action.picksQueueZones : undefined
        const done = action.done ?? []
        if (queue.length === 0) {
            recordMoved(state, done)
            if (action.dest === "summon") flushSummonBatch(state, pid)
            return
        }
        const cardId = queue[0]!
        const restQueue = queue.slice(1)
        const itemZone = queueZones?.[0] ?? from
        const restZones = queueZones?.slice(1)
        const itemZoneArr = zoneOf(state, itemZone === "revealed" ? (state.revealedCards?.pid ?? owner) : pid, itemZone)
        const j = itemZoneArr.indexOf(cardId)
        if (j !== -1 && action.dest === "summon") {
            const exhausted = summonExhaustedAfterMods(state, owner, self, action.summonedBy, action.exhausted)
            if (itemZone === "revealed") {
                ctx.resolve({
                    type: "revealApplyOne",
                    cardId,
                    srcPid: zonePid,
                    fromRevealed: true,
                    dest: "summon",
                    ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
                    ...(action.tensho !== undefined ? { tensho: action.tensho } : {}),
                    ...(action.noSummonEffects ? { noSummonEffects: true as const } : {}),
                    ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
                    ...(action.skipOracle ? { skipOracle: true as const } : {}),
                    ...(action.returnToDeckBottomAtEndStep ? { returnToDeckBottomAtEndStep: true as const } : {}),
                    ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
                    ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
                    ...(exhausted ? { exhausted: true as const } : {}),
                    ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
                    ...(isEffectPayPaid(action.pay) ? { pay: action.pay } : {}),
                    ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
                })
            } else if (itemZone === "hand" || itemZone === "trash") {
                const opts = {
                    surchargeBatch: true as const,
                    ...(isEffectPayPaid(action.pay) ? { payCost: true as const, effectPay: action.pay } : {}),
                    ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
                    ...(action.skipOracle ? { skipOracle: true as const } : {}),
                    ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
                    ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
                    ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
                    ...(exhausted ? { exhausted: true as const } : {}),
                }
                if (itemZone === "hand") summonFreeFromHandIndex(state, pid, sourceName, j, action.skipTensho, { ...opts, ...(pid !== owner ? { byEffectActorPid: owner } : {}) })
                else summonFreeFromTrashIndex(state, pid, sourceName, j, { ...opts, ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}), ...(pid !== owner ? { byEffectActorPid: owner } : {}) })
            } else {
                const msg = `moveWithPicks: dest:"summon" は from:"${itemZone}" に未対応（${sourceName}）`
                if (process.env.NODE_ENV !== "production") throw new Error(msg)
                log(state, msg)
            }
        }
        const next: MoveCards = {
            ...action,
            picksQueue: restQueue,
            ...(restZones !== undefined ? { picksQueueZones: restZones } : {}),
            done: j !== -1 ? [...done, cardId] : done,
        }
        if (state.winner) return
        if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
        else ctx.resolve(next, { chosenCardIndex: undefined })
        return
    }

    const picks = action.picks ?? []
    const srcColors = ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
    const requireAll = "requireAllPicks" in action && action.requireAllPicks === true

    // alsoFrom つき（例：手札/トラッシュにある〜LとRを1枚ずつ召喚。FCB08-9・CB08-039）
    if (action.dest === "summon" && action.alsoFrom !== undefined && action.alsoFrom !== "burst" && !Array.isArray(action.alsoFrom) && (from === "hand" || from === "trash" || from === "tegamoto")) {
        const primaryZ: "hand" | "trash" | "tegamoto" = from
        const alsoZ: "hand" | "trash" | "tegamoto" = action.alsoFrom
        const primaryArr = zoneOf(state, pid, primaryZ)
        const alsoArr = zoneOf(state, pid, alsoZ)
        const slotCandsMulti = picks.map((p) => {
            const pList = candsForPick(p)
                .filter((j) => canPayFreeSummonSurcharge(state, pid, getCard(primaryArr[j]!), 0, true, false, undefined, srcColors, suppressionContextFromEffect(pid, false, getCard(primaryArr[j]!), undefined, state.currentEffectSource)))
                .map((idx) => ({ zone: primaryZ, idx, key: `${primaryZ}:${idx}` }))
            const aList = candsForPick(p, alsoZ)
                .filter((j) => canPayFreeSummonSurcharge(state, pid, getCard(alsoArr[j]!), 0, true, false, undefined, srcColors, suppressionContextFromEffect(pid, false, getCard(alsoArr[j]!), undefined, state.currentEffectSource)))
                .map((idx) => ({ zone: alsoZ, idx, key: `${alsoZ}:${idx}` }))
            return [...pList, ...aList]
        })
        const slotKeys = slotCandsMulti.map((list) => list.map((c) => c.key))
        const slotOptional = action.picksOptional === true
        let picked = action.slotPicked ?? []
        let pickedZones: (PickZone | null)[] = action.slotZones ?? []
        if (action.slotAsking) {
            picked = [...picked, chosenCardIndex ?? null]
            pickedZones = [...pickedZones, chosenCardIndex !== undefined ? (action.slotZonePending ?? primaryZ) : null]
        } else if (chosenCardIndex !== undefined) {
            picked = [...picked, chosenCardIndex]
            pickedZones = [...pickedZones, action.slotZonePending ?? primaryZ]
        }
        if (requireAll && picked.length === 0 && maxSlotMatchKeys(slotKeys, 0, new Set()) < picks.length) {
            recordMoved(state, [])
            log(state, `${sourceName}：すべての枠の対象が揃わなかったため発動しなかった。`)
            return
        }
        let chosenZoneOverride: "hand" | "trash" | "tegamoto" | undefined =
            ctx.chosenOption === zoneLabel(primaryZ) ? primaryZ : ctx.chosenOption === zoneLabel(alsoZ) ? alsoZ : undefined
        while (picked.length < picks.length) {
            const i = picked.length
            const used = new Set<string>()
            for (let k = 0; k < picked.length; k++) {
                if (picked[k] !== null && pickedZones[k] !== null) used.add(`${pickedZones[k]}:${picked[k]}`)
            }
            const freeChoice = slotOptional && state.interactiveTargets
            const bestRest = freeChoice ? 0 : maxSlotMatchKeys(slotKeys, i, used)
            const validAll = slotCandsMulti[i]!.filter((c) => {
                if (used.has(c.key)) return false
                if (freeChoice) return true
                used.add(c.key)
                const v = 1 + maxSlotMatchKeys(slotKeys, i + 1, used)
                used.delete(c.key)
                return v === bestRest
            })
            if (validAll.length === 0) {
                picked = [...picked, null]
                pickedZones = [...pickedZones, null]
                chosenZoneOverride = undefined
                continue
            }
            const hasPrimary = validAll.some((c) => c.zone === primaryZ)
            const hasAlso = validAll.some((c) => c.zone === alsoZ)
            let activeZone: "hand" | "trash" | "tegamoto"
            if (chosenZoneOverride !== undefined) {
                activeZone = chosenZoneOverride
                chosenZoneOverride = undefined
            } else if (hasPrimary && hasAlso) {
                if (state.interactiveTargets) {
                    const chooser = action.chooserIsTarget ? pid : owner
                    const verb = destVerb(action.dest, action.from)
                    const { slotAsking: _sa, slotZonePending: _szp, ...baseAction } = action
                    suspend(state, {
                        pid: chooser,
                        ...(chooser !== owner ? { actorPid: owner } : {}),
                        kind: "option",
                        prompt: `${sourceName}：${verb}カードの置き場を選んでください（${i + 1}/${picks.length}枠目）`,
                        candidates: [],
                        options: [zoneLabel(primaryZ), zoneLabel(alsoZ)],
                        optional: slotOptional,
                        action: { ...baseAction, slotPicked: picked, slotZones: pickedZones },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                }
                activeZone = primaryZ
            } else {
                activeZone = hasPrimary ? primaryZ : alsoZ
            }
            const validInZone = validAll.filter((c) => c.zone === activeZone)
            if (state.interactiveTargets && (validInZone.length >= 2 || slotOptional)) {
                const chooser = action.chooserIsTarget ? pid : owner
                const verb = destVerb(action.dest, action.from)
                suspend(state, {
                    pid: chooser,
                    ...(chooser !== owner ? { actorPid: owner } : {}),
                    kind: "card",
                    prompt: `${sourceName}：${verb}カードを選んでください（${i + 1}/${picks.length}枠目）`,
                    candidates: [],
                    cardZone: activeZone,
                    cardOwner: pid,
                    cardIndices: validInZone.map((c) => c.idx),
                    optional: slotOptional,
                    ...(slotOptional ? { resolveOnSkip: true as const } : {}),
                    action: { ...action, slotPicked: picked, slotZones: pickedZones, slotZonePending: activeZone, slotAsking: true as const },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            picked = [...picked, validInZone[0]!.idx]
            pickedZones = [...pickedZones, activeZone]
        }
        const pairs: { id: string; zone: PickZone }[] = []
        for (let k = 0; k < picked.length; k++) {
            const idx = picked[k]
            const z = pickedZones[k]
            if (idx === undefined || idx === null || z === undefined || z === null) continue
            const arr = zoneOf(state, pid, z)
            if (arr[idx] !== undefined) pairs.push({ id: arr[idx]!, zone: z })
        }
        if (pairs.length === 0) {
            recordMoved(state, [])
            log(state, `${sourceName}：対象がなかった。`)
            return
        }
        delete state.summonSurchargePaid
        if (pairs.length >= 2) startSummonBatch(state)
        const { picks: _p, picksOptional: _po, requireAllPicks: _rap, slotPicked: _sp, slotZones: _sz, slotZonePending: _szp, slotAsking: _sa, ...rest } = action
        ctx.resolve({ ...rest, picksQueue: pairs.map((x) => x.id), picksQueueZones: pairs.map((x) => x.zone), done: [] }, { chosenCardIndex: undefined })
        return
    }

    const slotCands = picks.map((p) =>
        candsForPick(p).filter((j) => action.dest !== "summon" || canPayFreeSummonSurcharge(state, pid, getCard(zone[j]!), 0, true, false, undefined, srcColors, suppressionContextFromEffect(pid, false, getCard(zone[j]!), undefined, state.currentEffectSource))),
    )
    if (from === "revealed" && state.revealedCards && slotCands.every((c) => c.length === 0)) state.revealedCards.noMatch = true
    const slotOptional = action.picksOptional === true
    let picked = action.slotPicked ?? []
    // slotAsking からの再開は、答えが無ければその枠を「選ばない」で確定する
    if (action.slotAsking) picked = [...picked, chosenCardIndex ?? null]
    else if (chosenCardIndex !== undefined) picked = [...picked, chosenCardIndex]
    if (requireAll && picked.length === 0 && maxSlotMatch(slotCands, 0, new Set()) < picks.length) {
        recordMoved(state, [])
        log(state, `${sourceName}：すべての枠の対象が揃わなかったため発動しなかった。`)
        return
    }

    while (picked.length < picks.length) {
        const i = picked.length
        const used = new Set(picked.filter((x): x is number => x !== null))
        // 自由に選べるのは対話ありのときだけ。自動選択は最大枚数を保つ候補から選ぶ（従来どおり）
        const freeChoice = slotOptional && state.interactiveTargets
        const bestRest = freeChoice ? 0 : maxSlotMatch(slotCands, i, used)
        const valid = slotCands[i]!.filter((j) => {
            if (used.has(j)) return false
            if (freeChoice) return true
            used.add(j)
            const v = 1 + maxSlotMatch(slotCands, i + 1, used)
            used.delete(j)
            return v === bestRest
        })
        if (valid.length === 0) {
            picked = [...picked, null]
            continue
        }
        // 枠ごとに断れる形では候補が1枚でも聞く（聞かないと「片方だけ」が選べない）
        if (state.interactiveTargets && (valid.length >= 2 || slotOptional)) {
            const chooser = action.chooserIsTarget ? pid : owner
            const cardZone = from === "revealed" ? "reveal" : from === "fieldMagic" ? "trash" : from
            const verb = destVerb(action.dest, action.from)
            suspend(state, {
                pid: chooser,
                ...(chooser !== owner ? { actorPid: owner } : {}),
                kind: "card",
                prompt: `${sourceName}：${verb}カードを選んでください（${i + 1}/${picks.length}枠目）`,
                candidates: [],
                cardZone,
                cardOwner: zonePid,
                cardIndices: valid,
                optional: slotOptional,
                ...(slotOptional ? { resolveOnSkip: true as const } : {}),
                action: { ...action, slotPicked: picked, slotAsking: true as const },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        picked = [...picked, valid[0]!]
    }

    const selected = picked.filter((x): x is number => x !== null)
    if (selected.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：対象がなかった。`)
        return
    }
    const ids = selected.map((j) => zone[j]!)
    if (action.dest === "summon") {
        delete state.summonSurchargePaid
        if (ids.length >= 2) startSummonBatch(state)
        const { picks: _p, picksOptional: _po, requireAllPicks: _rap, slotPicked: _sp, slotAsking: _sa, ...rest } = action
        ctx.resolve({ ...rest, picksQueue: ids, done: [] }, { chosenCardIndex: undefined })
        return
    }
    if (action.dest === "hand") {
        if (from === "revealed") {
            const frames = ids.map((cardId) => ({
                type: "revealApplyOne" as const,
                cardId,
                srcPid: zonePid,
                fromRevealed: true as const,
                dest: "hand" as const,
                ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
            }))
            resolveInOrder(state, frames, {
                resolve: (a) => ctx.resolve(a),
                frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
            })
            recordMoved(state, ids)
            return
        }
        const denial = from === "trash" || from === "deck" || from === "tegamoto"
            ? handGainDenial(state, { pid: zonePid, ...(from === "trash" ? { from, cardId: null } : { from }), cause: "effect", actorPid: owner, srcColors: ctx.srcColors })
            : null
        if (denial) {
            recordMoved(state, [])
            log(state, `${sourceName}：${denial}ため発動しなかった。`)
            return
        }
        for (const j of [...selected].sort((a, b) => b - a)) zone.splice(j, 1)
        recordMoved(state, ids)
        if (from === "trash") {
            pushHandFromTrashWithSummonOffer(state, owner, ids, owner, ctx.srcColors)
            return
        }
        state.players[owner].hand.push(...ids)
        notifyHandGained(state, owner, ids.length)
        log(state, `${state.players[owner].name}は${sourceName}の効果で、${ids.map((id) => getCard(id).name).join("・")}を手札に加えた。`)
        return
    }
    const msg = `moveWithPicks: 未対応の dest "${action.dest}"`
    if (process.env.NODE_ENV === "production") log(state, msg)
    else throw new Error(msg)
}
