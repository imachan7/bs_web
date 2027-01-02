// 手元（tegamoto）のマジックを使うアクションのハンドラ
import { flashUseDenial } from "../../../../shared/rules/flashUse"
import { chargeEffectFlashUse } from "../flashUseTax"
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, EffectAction, EffectDef, GameState, OptionCard, PlayerId } from "../../type"
import { getCard, log, opponentOf } from "../GameState"
import { emitEvent, requestCardChoice, requestChoice, resolveMagic } from "../EffectModules"
import { cardHasFamily, handCardBanned, handCardSelfImmune, handImmuneFor, instColors, isMagicCard, magicEffectsOf, tegamotoCardsBanned } from "../../../../shared/rules"
import { queueHandReduced } from "../fieldEventTriggers"
import { notifyHandPlacedToTegamotoByEffect } from "../handDiscardSelf"
import { effectMagicUseDenial, runAfterMagicUse, useMagicByEffect } from "../magic/effectUse"
import { resolveMagicBurstEffect } from "../handBurstEffect"
import { magicEffectConditionFailure } from "../magic/resolve"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "../magic/freeUseSurcharge"
import { currentRecordScope, recordMagicUse, recordMoved } from "../record"
import { matchesPick } from "./revealAction"
import { zoneCardCostAs } from "../../../../shared/cost"

// 使うタイミングは効果が決める（バトル中はフラッシュ、それ以外はメインがあればメイン）
function magicFreeUseTimingOf(state: GameState, owner: PlayerId, cardId: string): "main" | "flash" {
    return state.battle ? "flash" : magicEffectsOf(getCard(cardId), state, owner).some((e) => e.timing === "main") ? "main" : "flash"
}

export interface MagicFreeUseCandidate {
    id: string
    i: number
    zone: "hand" | "tegamoto" | "kourinOrigin"
    timings: ("main" | "flash")[]
}

// 手札/手元/煌臨元からコストを支払わずに使用できるマジックカードの候補（pay.ts の成立判定と共用）
export function magicFreeUseCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "magicFreeUseFromHandOrTegamoto" }>,
    self?: CardInstance | null,
): { hand: MagicFreeUseCandidate[]; tegamoto: MagicFreeUseCandidate[]; kourinOrigin: MagicFreeUseCandidate[]; all: MagicFreeUseCandidate[] } {
    const player = state.players[owner]
    // 「使用」なので使用の制限を受ける（magic/effectUse.ts。#526）
    const usableTimings = (id: string, zone: "hand" | "tegamoto" | "kourinOrigin"): ("main" | "flash")[] => {
        const card = getCard(id)
        const checkZone = zone === "kourinOrigin" ? "trash" : zone
        if (!isMagicCard(card, checkZone, state, owner)) return []
        if (!canPayMagicFreeUseSurcharge(state, owner, card)) return []
        if (action.colorFilter !== undefined && !card.colors.includes(action.colorFilter)) return []
        if (action.familyFilter !== undefined && !cardHasFamily(state, owner, card, action.familyFilter)) return []
        if (action.typeTag !== undefined && !(card.typeTags ?? []).includes(action.typeTag)) return []
        const fromHand = zone === "hand"
        if (action.maxCost !== undefined && (zoneCardCostAs(state, owner, card, zone === "kourinOrigin" ? "trash" : zone) ?? card.cost) > action.maxCost) return []
        const effects = magicEffectsOf(card, state, owner)
        // chooseTiming:"mainOrFlash"（F3435-12 BSC34-X05）：バトル中でもメイン/フラッシュ効果1つを選んで使用できる
        const wanted: ("main" | "flash")[] =
            action.chooseTiming === "mainOrFlash" ? ["main", "flash"] : [magicFreeUseTimingOf(state, owner, id)]
        return wanted.filter(
            (t) =>
                effects.some((e) => e.timing === t) &&
                effectMagicUseDenial(state, owner, card, t, undefined, fromHand, false, zone === "kourinOrigin" ? "trash" : zone) === null,
        )
    }
    const hand = player.hand
        .map((id, i) => ({ id, i, zone: "hand" as const, timings: handCardBanned(state, owner, id) === null ? usableTimings(id, "hand") : [] }))
        .filter((c) => c.timings.length > 0)
    // 手元のカードはどの効果で置いても手札と同様に使える（基本ルール。2026-11-29 ユーザー）
    // handOnly（「自分の手札にあるマジックカード」）のときは手元を候補に入れない（BS29-X01）
    const tegamoto =
        action.handOnly === true
            ? []
            : player.tegamoto
                  .map((id, i) => ({ id, i, zone: "tegamoto" as const, timings: tegamotoCardsBanned(state, owner, id) === null ? usableTimings(id, "tegamoto") : [] }))
                  .filter((c) => c.timings.length > 0)
    // alsoKourinOrigins（F3435-12 BSC34-X05）：このスピリットの煌臨元カードも候補に含める
    const kourinOrigin =
        action.alsoKourinOrigins === true && self
            ? (self.kourinOrigins ?? [])
                  .map((id, i) => ({ id, i, zone: "kourinOrigin" as const, timings: usableTimings(id, "kourinOrigin") }))
                  .filter((c) => c.timings.length > 0)
            : []
    return { hand, tegamoto, kourinOrigin, all: [...hand, ...tegamoto, ...kourinOrigin] }
}

// BS11-X05 魔導双神ジェミナイズLv2-3：自分の手札/手元(tegamoto)にあるマジックカード1枚を選び、
// コストを支払わずに使用する（任意。候補0なら不発）。「ターンに2回」の判定は
// fireFieldEventTriggers側（fieldEvent.magicFreeUseMaxPerTurn）が発火自体を止めるので、
// ここでは実際に使用したときだけ CardInstance.magicFreeUseCount を増やす
const magicFreeUseFromHandOrTegamotoHandler: ActionHandler<"magicFreeUseFromHandOrTegamoto"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (!self) return
    const scope = currentRecordScope(state)
    const player = state.players[owner]
    const { hand: handCandidates, tegamoto: tegamotoCandidates, kourinOrigin: kourinOriginCandidates, all } = magicFreeUseCandidates(state, owner, action, self)
    if (all.length === 0) {
        recordMoved(state, [], scope)
        log(state, `${sourceName}：コストを支払わずに使用できるマジックカードがなかった。`)
        return
    }

    const hasBurstEffect = (cardId: string): boolean => getCard(cardId).effects.some((e) => e.kind === "burst")
    const zoneLabelOf = (zone: "hand" | "tegamoto" | "kourinOrigin"): string =>
        zone === "hand" ? "手札" : zone === "tegamoto" ? "手元" : "煌臨元"

    const doUse = (zone: "hand" | "tegamoto" | "kourinOrigin", idx: number, cardId: string, timing: "main" | "flash", asBurst = false): void => {
        if (timing === "flash" && !asBurst) {
            const tax = chargeEffectFlashUse(state, owner, {
                paid: action.flashTaxPaid === true,
                again: { ...action, flashTaxPaid: true, flashTaxPicked: { zone, cardId, timing, asBurst } },
                selfInstanceId: self.instanceId,
                sourceCardId: cardId,
            })
            if (tax !== "go") return
        }
        if (zone === "hand") {
            player.hand.splice(idx, 1)
        } else if (zone === "tegamoto") {
            player.tegamoto.splice(idx, 1)
        } else {
            self.kourinOrigins?.splice(idx, 1)
        }
        recordMoved(state, [cardId], scope)
        const usedSoFar = self.magicFreeUseTurn === state.turn ? (self.magicFreeUseCount ?? 0) : 0
        self.magicFreeUseTurn = state.turn
        self.magicFreeUseCount = usedSoFar + 1
        const cardData = getCard(cardId)
        const fromHand = zone === "hand"
        const thenPart = action.then !== undefined ? { then: action.then } : {}
        const decline = {
            ...(zone !== "kourinOrigin" ? { magicReturn: { cardId, to: zone } } : {}),
            magicFreeUseInstanceId: self.instanceId,
        }
        if (asBurst) {
            log(
                state,
                `${player.name}は${sourceName}の効果で、${zoneLabelOf(zone)}の${cardData.name}をフラッシュ効果のかわりにバースト効果を発揮した。`,
            )
            const resume = { type: "useMagicCard" as const, cardId, timing, paidCost: false, asBurst: true as const, ...(fromHand ? { fromHand: true as const } : {}), ...thenPart }
            if (payMagicFreeUseSurcharge(state, owner, cardData, resume, decline) === "paid") {
                resolveMagicBurstEffect(state, owner, cardId)
                runAfterMagicUse(ctx, action.then)
            }
            return
        }
        const timingNote = action.chooseTiming === "mainOrFlash" ? `（${timing === "main" ? "メイン効果" : "フラッシュ効果"}）` : ""
        log(
            state,
            `${player.name}は${sourceName}の効果で、${zoneLabelOf(zone)}の${cardData.name}${timingNote}をコストを支払わずに使用した。`,
        )
        // paidCost=false：BS11-X05自身のpaidCostOnlyから連鎖しない。
        // usedVia="majutsu"：発生源が【魔述】の起動効果を持つ場合だけ（26系「【魔述】でこのカードを使用していたなら」）。
        // 同じアクションをBS11-X05も使うため、魔述持ちか静的に判定してから渡す
        const viaMajutsu = getCard(self.cardId).effects.some((e) => e.kind === "activated" && e.keyword === "majutsu")
        const repeatPart = action.repeatOptional === true && timing === "flash" ? { repeatOptional: true as const } : {}
        const resume = { type: "useMagicCard" as const, cardId, timing, paidCost: false, ...(viaMajutsu ? { usedVia: "majutsu" as const } : {}), ...(fromHand ? { fromHand: true as const } : {}), ...repeatPart, ...thenPart }
        // 余分を払えないカードは候補に出していない（usableTimings）
        if (payMagicFreeUseSurcharge(state, owner, cardData, resume, decline) === "paid") {
            useMagicByEffect(state, owner, cardId, timing, false, resume.usedVia, false, undefined, undefined, fromHand)
            const repeatAction = action.repeatOptional === true && timing === "flash" ? { type: "repeatMagicFlashOptionalInternal" as const, cardId, timing: "flash" as const } : undefined
            const combinedThen = repeatAction !== undefined
                ? (action.then !== undefined ? { type: "sequence" as const, actions: [repeatAction, action.then] } : repeatAction)
                : action.then
            runAfterMagicUse(ctx, combinedThen)
        }
    }

    if (action.flashTaxPicked !== undefined) {
        const picked = action.flashTaxPicked
        const list = picked.zone === "hand" ? player.hand : picked.zone === "tegamoto" ? player.tegamoto : (self.kourinOrigins ?? [])
        const idx = list.indexOf(picked.cardId)
        if (idx >= 0) doUse(picked.zone, idx, picked.cardId, picked.timing, picked.asBurst)
        return
    }
    if (chosenOption !== undefined) {
        const zone: "hand" | "tegamoto" | "kourinOrigin" =
            chosenOption.startsWith("手札：")
                ? "hand"
                : chosenOption.startsWith("煌臨元：")
                  ? "kourinOrigin"
                  : "tegamoto"
        const prefixLen = `${zoneLabelOf(zone)}：`.length
        const asBurst = action.allowBurstInsteadOfFlash === true && chosenOption.endsWith("（バースト効果）")
        const chosenTiming: "main" | "flash" | undefined =
            chosenOption.endsWith("（メイン効果）")
                ? "main"
                : chosenOption.endsWith("（フラッシュ効果）")
                  ? "flash"
                  : undefined
        const rawName = chosenOption.slice(prefixLen)
        const cardName = rawName.endsWith("（バースト効果）")
            ? rawName.slice(0, -"（バースト効果）".length)
            : rawName.endsWith("（メイン効果）")
              ? rawName.slice(0, -"（メイン効果）".length)
              : rawName.endsWith("（フラッシュ効果）")
                ? rawName.slice(0, -"（フラッシュ効果）".length)
                : rawName
        const pool = zone === "hand" ? handCandidates : zone === "tegamoto" ? tegamotoCandidates : kourinOriginCandidates
        const found = pool.find(({ id }) => getCard(id).name === cardName)
        if (!found) {
            recordMoved(state, [], scope)
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        const timing = chosenTiming !== undefined && found.timings.includes(chosenTiming) ? chosenTiming : found.timings[0]!
        doUse(zone, found.i, found.id, timing, asBurst)
        return
    }

    if (state.interactiveTargets) {
        const options: string[] = []
        const optionCards: OptionCard[] = []
        for (const { id, zone, timings } of all) {
            const label = `${zoneLabelOf(zone)}：${getCard(id).name}`
            if (action.chooseTiming === "mainOrFlash") {
                for (const t of timings) {
                    const note = t === "main" ? "メイン効果" : "フラッシュ効果"
                    options.push(`${label}（${note}）`)
                    optionCards.push({ cardId: id, zone, note })
                }
            } else if (action.allowBurstInsteadOfFlash === true && hasBurstEffect(id)) {
                options.push(`${label}（フラッシュ効果）`, `${label}（バースト効果）`)
                optionCards.push({ cardId: id, zone, note: "フラッシュ効果" }, { cardId: id, zone, note: "バースト効果" })
            } else {
                options.push(label)
                optionCards.push({ cardId: id, zone })
            }
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：コストを支払わずに使用するマジックカードを選んでください`,
            [],
            false,
            action,
            self,
            "option",
            options,
            undefined,
            undefined,
            { optionCards },
        )
        return
    }

    // 非対話：コストが最も高いものを自動選択（決定的簡略化。手札を優先。allowBurstInsteadOfFlash 時はバースト持ちならバースト効果を優先）
    let best = all[0]!
    for (const c of all) {
        if (getCard(c.id).cost > getCard(best.id).cost) best = c
    }
    doUse(best.zone, best.i, best.id, best.timings[0]!, action.allowBurstInsteadOfFlash === true && hasBurstEffect(best.id))
}

// N5（BS29-062-3）：手元のマジックのフラッシュ効果を「使用せずに」アルティメットの効果として発揮する。
// 候補は印刷コストが action.cost と一致し、フラッシュ効果を持つマジックだけ（承認回答1）。
// カードは手元に残し、コストを支払わず、useMagicByEffect・recordMagicUse・effectMagicUseDenial・
// applyBunsan を通らない（Q20477〜Q20479）。発生源は合体先（ctx.self＝ホスト）で種別はアルティメット
// （【重装甲：黄】は防げない。Q20478）
const fireMagicFlashFromTegamotoHandler: ActionHandler<"fireMagicFlashFromTegamoto"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (!self) return
    const denial = flashUseDenial(state, owner)
    if (denial) {
        log(state, `${sourceName}：${denial}。`)
        return
    }
    const player = state.players[owner]
    const candidates = player.tegamoto.filter((id) => {
        if (tegamotoCardsBanned(state, owner, id) !== null) return false
        const card = getCard(id)
        return isMagicCard(card, "tegamoto", state, owner) && card.cost === action.cost && magicEffectsOf(card, state, owner).some((e) => e.timing === "flash")
    })
    if (candidates.length === 0) {
        log(state, `${sourceName}：手元にコスト${action.cost}のフラッシュ効果を持つマジックカードがなかった。`)
        return
    }
    const fire = (cardId: string): void => {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: action.flashTaxPaid === true,
            again: { ...action, flashTaxPaid: true, flashTaxCardId: cardId },
            selfInstanceId: self.instanceId,
            sourceCardId: cardId,
        })
        if (tax !== "go") return
        const card = getCard(cardId)
        const flash = magicEffectsOf(card, state, owner).find((e) => e.timing === "flash")
        if (!flash) return
        // 効果文の条件は「使用」ではない発揮でも掛かる（magicEntryBlocked の condition と同じ判定。
        // useCondition・oncePerTurnByName は掛からない。2026-12-09 ユーザー確認・#901）
        const failure = magicEffectConditionFailure(state, owner, flash)
        if (failure) {
            log(state, `${card.name}：${failure}ため発動しなかった。`)
            return
        }
        log(state, `${player.name}は${sourceName}の効果で、手元の${card.name}のフラッシュ効果を発揮した。`)
        ctx.resolve(flash.action, { self, sourceColors: instColors(self), sourceType: "ultimate" })
    }
    if (action.flashTaxCardId !== undefined) {
        if (candidates.includes(action.flashTaxCardId)) fire(action.flashTaxCardId)
        return
    }
    if (chosenOption !== undefined) {
        const cardName = chosenOption.startsWith("手元：") ? chosenOption.slice(3) : chosenOption
        const found = candidates.find((id) => getCard(id).name === cardName)
        if (!found) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        fire(found)
        return
    }
    if (state.interactiveTargets) {
        const options = candidates.map((id) => `手元：${getCard(id).name}`)
        requestChoice(
            state,
            owner,
            `${sourceName}：フラッシュ効果を発揮する手元のマジックカードを選んでください`,
            [],
            false,
            action,
            self,
            "option",
            options,
            undefined,
            undefined,
            { optionCards: candidates.map((cardId) => ({ cardId, zone: "tegamoto" as const })) },
        )
        return
    }
    // 非対話：先頭の候補（全てコスト一致なので決定的）
    fire(candidates[0]!)
}

// 手札→手元。count:"any" は対話なら1枚ずつ任意で選び、スキップで終える（0枚も可）。非対話は条件に合う手札を上限まで末尾から置く。
// 置き終えてから lastMoved に書く（マジックブックの「置いた枚数ドロー」は pay の then が置き終えた後に読む。
// 1枚ごとに引くと引いたマジックをそのまま置けてしまう。2026-08-10 の不具合）
const toTegamotoHandler: ActionHandler<"toTegamoto"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, chosenCardIndex } = ctx
    if ("side" in action) {
        const targets: PlayerId[] = action.side === "both" ? [owner, opp] : [opp]
        const ownMovedIds: string[] = []
        const allMovedIds: string[] = []
        for (const tpid of targets) {
            const targetPlayer = state.players[tpid]
            const isOpp = tpid !== owner
            if (isOpp && handImmuneFor(state, tpid, ctx.srcType)) {
                log(state, `${sourceName}：${targetPlayer.name}の手札は効果を受けない。`)
                continue
            }
            const pool = targetPlayer.hand.map((_, i) => i)
            const isAll = action.count === "all"
            const picked: number[] = []
            if (isAll) {
                picked.push(...pool)
            } else {
                for (let i = 0; i < action.count && pool.length > 0; i++) {
                    const k = Math.floor(Math.random() * pool.length)
                    picked.push(pool.splice(k, 1)[0]!)
                }
            }
            const movedIds: string[] = []
            const revealedImmune: string[] = []
            for (const idx of picked.sort((a, b) => b - a)) {
                const cardId = targetPlayer.hand[idx]
                if (cardId === undefined) continue
                if (isOpp && handCardSelfImmune(state, tpid, cardId)) {
                    revealedImmune.push(cardId)
                    continue
                }
                targetPlayer.hand.splice(idx, 1)
                targetPlayer.tegamoto.push(cardId)
                movedIds.push(cardId)
            }
            if (revealedImmune.length > 0) {
                emitEvent(state, { type: "reveal", pid: tpid, cardIds: revealedImmune })
                log(state, `${sourceName}：${targetPlayer.name}の手札「${revealedImmune.map((id) => getCard(id).name).join("、")}」は効果を受けないため手札に残った。`)
            }
            if (movedIds.length === 0) {
                if (revealedImmune.length === 0) log(state, `${sourceName}：${targetPlayer.name}の手札がなかった。`)
                continue
            }
            if (isAll) emitEvent(state, { type: "reveal", pid: tpid, cardIds: [...movedIds] })
            log(state, `${sourceName}：${targetPlayer.name}の手札「${movedIds.map((id) => getCard(id).name).join("、")}」を${isAll ? "オープンして" : ""}${targetPlayer.name}の手元に置いた。`)
            queueHandReduced(state, tpid, movedIds.length)
            notifyHandPlacedToTegamotoByEffect(state, tpid, movedIds, owner, ctx.srcInstanceId, { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType })
            allMovedIds.push(...movedIds)
            if (!isOpp) ownMovedIds.push(...movedIds)
        }
        recordMoved(state, action.side === "both" ? ownMovedIds : allMovedIds)
        return
    }
    const player = state.players[owner]
    const placed = action.placed ?? []
    const optional = action.count === "any"
    const limit = Math.min(
        action.count === "any" ? Infinity : action.count,
        action.upTo ?? Infinity,
        action.anyMax ?? Infinity,
    )
    const finish = (ids: string[]): void => {
        recordMoved(state, ids)
        if (ids.length === 0) {
            log(state, `${sourceName}：手元に置かなかった。`)
            return
        }
        notifyHandPlacedToTegamotoByEffect(state, owner, ids, owner, ctx.srcInstanceId, { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType })
    }
    if (chosenCardIndex !== undefined) {
        const cardId = player.hand[chosenCardIndex]
        if (cardId === undefined || !matchesPick(cardId, action.pick, zoneCardCostAs(state, owner, getCard(cardId), "hand"), undefined, state, owner)) {
            finish(placed)
            return
        }
        player.hand.splice(chosenCardIndex, 1)
        player.tegamoto.push(cardId)
        if (action.open) emitEvent(state, { type: "reveal", pid: owner, cardIds: [cardId] })
        log(state, action.open ? `${player.name}は${getCard(cardId).name}をオープンして手元に置いた。` : `${player.name}は${getCard(cardId).name}を手元に置いた。`)
        const next = [...placed, cardId]
        if (next.length >= limit) {
            finish(next)
            return
        }
        const { awaitingSkip: _dropped, ...rest } = action
        ctx.resolve({ ...rest, placed: next })
        return
    }
    if (action.awaitingSkip || placed.length >= limit) {
        finish(placed)
        return
    }
    const indices = player.hand.map((_, i) => i).filter((i) => matchesPick(player.hand[i]!, action.pick, zoneCardCostAs(state, owner, getCard(player.hand[i]!), "hand"), undefined, state, owner))
    if (indices.length === 0) {
        finish(placed)
        return
    }
    if (state.interactiveTargets && (optional || indices.length >= 2)) {
        requestCardChoice(
            state,
            owner,
            optional
                ? `${sourceName}：手元に置くカードを選んでください（選ばなければ終了します）`
                : `${sourceName}：手元に置くカードを選んでください`,
            "hand",
            indices,
            optional,
            optional ? { ...action, placed, awaitingSkip: true } : { ...action, placed },
            self,
            optional,
            optional,
        )
        return
    }
    // 非対話：条件に合う手札を末尾から上限まで（決定的簡略化）
    const take = indices.slice(-Math.min(indices.length, limit - placed.length))
    const ids = take.map((i) => player.hand[i]!)
    player.hand = player.hand.filter((_, i) => !take.includes(i))
    player.tegamoto.push(...ids)
    if (action.open) emitEvent(state, { type: "reveal", pid: owner, cardIds: [...ids] })
    log(state, action.open ? `${player.name}は「${ids.map((id) => getCard(id).name).join("、")}」をオープンして手元に置いた。` : `${player.name}は手元に「${ids.map((id) => getCard(id).name).join("、")}」を置いた。`)
    finish([...placed, ...ids])
}

const handlers = {
    magicFreeUseFromHandOrTegamoto: magicFreeUseFromHandOrTegamotoHandler,
    fireMagicFlashFromTegamoto: fireMagicFlashFromTegamotoHandler,
    toTegamoto: toTegamotoHandler,
} satisfies Partial<ActionRegistry>

export default handlers
