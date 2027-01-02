// 《転醒》の発動（転醒編4段目。docs/design/TENSEI.md §3・§4・§7）。
// 既存の出来事の誘発列に、同じ持ち主の《転醒》を1項目へ束ねて並べる（Q1279：転醒は同時に使えない）。
// コア移動は既存のコア操作（moveSoulCore／placeCores／takeCoresFromSpirit／moveSoulCoreWithTrigger）を通し、
// 支払いは既存の pay を通す。裏返し本体は flip.ts の flipCard に任せる。
import { noteLedger } from "./zoneLedger"
import { registerTrashGainNotifier } from "./zones/trash"
import type { CardData, CardInstance, EffectAction, GameState, OptionCard, PlayerId, RebirthCores, RebirthDef, RebirthOptionInfo, RebirthPay, RebirthWhen, TargetFilter } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./actions/types"
import {
    battlers,
    bravesOf,
    cardNameIs,
    checkAuraCondition,
    effectSources,
    instColors,
    instFamilies,
    instEffectsSuppressed,
    instKind,
    instanceSymbolCount,
    matchesTarget,
    minLevelCores,
    rokutenSymbolColorCount,
} from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { matchesPick } from "./actions/revealAction"
import { notifyOwnTrashCardPlaced } from "./fieldEventTriggers"
import { coreGainBlocked, takeCoreGainAllowance } from "./coreGainCap"
import { checkVoidCoreGainToDrawDirect, parseVoidCoreDrawOption, VOID_CORE_OPTION_CORE, voidCoreDrawOptionLabel } from "./voidCoreGainToDraw"
import { effectStoppedFor, entryActive } from "../../../shared/rules/effectStop"
import { coreRemovalAllowed } from "../../../shared/rules/coreGate"
import { nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import { isNexusFlipBlocked } from "../../../shared/rules/rebirthBan"
import { effectLevelMet } from "../../../shared/rules/ignoreEffectLevel"
import { isTrashWaiting, isWaiting } from "../../../shared/rules/waiting"
import { randomId } from "../../../shared/randomId"
import { countOf } from "./count"
import { flipCard, previewFlip } from "./flip"
import { refreshSpirit } from "./state/exhaust"
import { beginMagicFlipToBrave, previewMagicFlipToBrave } from "./flipBrave"
import { beginMagicFlipToSpirit, previewMagicFlipToSpirit } from "./flipMagicToSpirit"
import type { MagicInUseEntry } from "./magic/inUse"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { currentLevel, findBattler, findNexus, getCard, log, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder } from "./GameState"
import { placeCoresOnSpirit, requestChoice, resolveAction } from "./EffectModules"
import { resolveCollected } from "./fieldEventTriggers"
import { COST_PAYMENT, derivedHoldId, heldEffectId, holdDerived } from "./derivedSettle"
import { unpayablePayReason } from "./actions/pay"
import { askCostPay } from "./summonSurcharge"
import { canPayLife, lifeCostQuery } from "./lifeGate"
import { moveSoulCore, moveSoulCoreAllowed, normalCoresOn, normalReserveOf, soulCoreInReserve, soulCoreOnInstance, wouldDeplete } from "./soulCore"
import { moveSoulCoreWithTrigger } from "./soulCorePlaced"
import { checkNexusDeplete, destroySpirit, takeCoresFromSpirit } from "./removal"
import { checkExhaustOnCoreChange, recordCorePlaced } from "./state/exhaust"
import { passFlashPriority } from "./GameEngine"

export type RebirthLeaveKind = "destroy" | "vanish" | "return"
export type RebirthFieldEntry = { instanceId: string; rebirthIndex: number; leaveKind?: RebirthLeaveKind; hostInstanceId?: string; magicUseId?: never; requireDestroyWaitingIds?: never }
export type RebirthMagicEntry = { magicUseId: string; rebirthIndex: number; requireDestroyWaitingIds: string[]; instanceId?: never; leaveKind?: never }
export type RebirthEntry = RebirthFieldEntry | RebirthMagicEntry

const DECLINE_REBIRTH = "転醒しない"
const DECLINE_OWN_CORE = "コアを置かない"

function findFieldInstance(state: GameState, pid: PlayerId, instanceId: string): CardInstance | undefined {
    const player = state.players[pid]
    return [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)].find((inst) => inst.instanceId === instanceId)
}

function allFieldInstances(state: GameState, pid: PlayerId): CardInstance[] {
    const player = state.players[pid]
    return [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]
}

// RebirthPay を既存の pay アクションの cost へ直す。支払いが要らないときは null
function rebirthPayCost(state: GameState, pid: PlayerId, pay: RebirthPay | null): EffectAction | null {
    if (pay === null) return null
    switch (pay.type) {
        case "cost":
            return { type: "removeCores", side: "own", from: ["field", "reserve"], target: "spread", to: "trash", count: pay.cost }
        case "excludeOwnTrash":
            return { type: "moveCards", from: "trash", dest: "excluded", count: pay.count, pick: pay.pick }
        case "opponentLifeIfSymbolColors":
            // 5色以上なら、かわりに相手のライフのコア1個をトラッシュに置く（SD57-TX01・Q24300）
            if (rokutenSymbolColorCount(state, pid) < pay.minColors) return null
            return { type: "lifeCrush", count: 1, dest: "trash" }
        case "discardOwnHand":
            return { type: "moveCards", from: "hand", dest: "trash", count: pay.count, pick: pay.pick }
        case "destroySpirit":
            return { type: "destroy", count: 1, anySide: pay.anySide, filter: { ...(pay.filter as unknown as TargetFilter), excludeSelf: pay.excludeSelf } }
        default: {
            const _never: never = pay
            throw new Error(`想定外の RebirthPay: ${JSON.stringify(_never)}`)
        }
    }
}

function canPayRebirth(state: GameState, pid: PlayerId, inst: CardInstance, pay: RebirthPay | null): boolean {
    const cost = rebirthPayCost(state, pid, pay)
    if (cost === null) return true
    const payAction: Extract<EffectAction, { type: "pay" }> = {
        type: "pay",
        cost,
        then: { type: "noop" },
        costOnly: true,
    }
    return unpayablePayReason(state, pid, payAction, getCard(inst.cardId), inst) === null
}

// C16A-2（CB16-004・CB16-016）：指定の自分のスピリットが《零転醒》を発揮するとき、自分のカウントを0として扱う。
// BS54-TX01 の「カウントを6として扱う」が発揮中でも、こちらが優先される（Q14547・Q14567）
function effectiveCountForRebirth(state: GameState, pid: PlayerId, inst: CardInstance, rebirth: RebirthDef): number {
    const instType = getCard(inst.cardId).type
    const isCombinedBrave = state.players[pid].field.combinedBraves.includes(inst)
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "treatCountAsZeroForRebirth") continue
            if (effect.zeroRebirthOnly === true && rebirth.name !== "零転醒") continue
            if (instType !== "spirit" && instType !== "brave") continue
            if (isCombinedBrave && effect.includeBrave !== true) continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (!matchesTarget(state, pid, inst, effect.filter, source.instanceId)) continue
            noteCoverage(effect, "treatCountAsZeroForRebirth")
            return 0
        }
    }
    return countOf(state, pid)
}

function isRebirthBasicEligible(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    rebirth: RebirthDef,
    leaveKind?: RebirthLeaveKind,
    hostInstanceId?: string,
): boolean {
    const card = getCard(inst.cardId)
    if (card.face !== "front") return false
    // C16B-13（CB16-065(A)）：【合体中】のみ発揮する《零転醒》は合体中ブレイヴだけ、それ以外は合体中ブレイヴでは発揮しない（Q21238）
    const isCombinedBrave = state.players[pid].field.combinedBraves.includes(inst)
    if (rebirth.whileCombined === true ? !isCombinedBrave : isCombinedBrave) return false
    if (isNexusFlipBlocked(state, pid, inst)) return false
    if (effectiveCountForRebirth(state, pid, inst, rebirth) > rebirth.countMax) return false
    // 消滅待機中はすでにコアが0なので、消滅直前のLv（levelAtVanish）で判定する（removal.ts と同じ）
    const level =
        leaveKind === "vanish" && inst.waiting?.kind === "vanish" && inst.waiting.levelAtVanish !== undefined
            ? inst.waiting.levelAtVanish
            : currentLevel(inst).level
    if (rebirth.levels !== null && !effectLevelMet(inst, rebirth.levels, level)) return false
    // 効果を発揮できない状態では《転醒》も使えない（Q1306）
    if (instEffectsSuppressed(inst) || effectStoppedFor(state, pid, card, inst)) return false
    if (leaveKind !== undefined) {
        // 合体先が場を離れるとき（hostInstanceId あり）は、待機は合体先側に付いている
        const leaving = hostInstanceId !== undefined ? findFieldInstance(state, pid, hostInstanceId) : inst
        if (leaving === undefined || leaving.waiting?.kind !== leaveKind) return false
        if (leaving.waiting.kind === "return" && leaving.waiting.suppressLeaveEffects === true) return false
    } else {
        if (isTrashWaiting(inst) || inst.waiting?.kind === "return") return false
    }
    return canPayRebirth(state, pid, inst, rebirth.pay)
}

// 自分のソウルコアを inst へ動かせるか（予測用・moveSoulCoreHandler と同じ判定）
function canMoveSoulCoreToSelf(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    const player = state.players[pid]
    const soul = player.soulCore
    if (soul === null || soulCoreOnInstance(player, inst.instanceId)) return false
    if (!moveSoulCoreAllowed(soul, ["field", "reserve", "trash", "life"], "instance", inst.instanceId)) return false
    if (soul.zone === "life") {
        return player.life >= 1 && canPayLife(state, lifeCostQuery(pid, 1, inst))
    }
    if (soul.zone === "instance") {
        const fromInst = findBattler(player, soul.instanceId) ?? findNexus(player, soul.instanceId)
        if (!fromInst) return false
        if (findBattler(player, fromInst.instanceId)) {
            return (
                coreRemovalAllowed(state, {
                    ownerPid: pid,
                    target: fromInst,
                    amount: 1,
                    cause: "effect",
                    actorPid: pid,
                    sourceType: getCard(inst.cardId).type,
                    soulMode: "soulOnly",
                }) >= 1
            )
        }
    }
    return true
}

interface OwnCoreSource {
    key: string
    label: string
    cardId?: string
    zone: "reserve" | "field"
    instanceId?: string
    isSoulCore: boolean
    spare: number
}

function ownCoreSources(state: GameState, pid: PlayerId, self: CardInstance): OwnCoreSource[] {
    const player = state.players[pid]
    const frontType = getCard(self.cardId).type
    const out: OwnCoreSource[] = []
    if (normalReserveOf(player) > 0) {
        out.push({ key: "reserve:normal", label: `リザーブ（通常コア${normalReserveOf(player)}個）`, zone: "reserve", isSoulCore: false, spare: Infinity })
    }
    if (soulCoreInReserve(player)) {
        out.push({ key: "reserve:soul", label: "リザーブ（ソウルコア）", zone: "reserve", isSoulCore: true, spare: Infinity })
    }
    const fieldSources = [
        ...nexusInstances(player).filter((inst) => nexusKindRules(inst.cardId).coresMovable),
        ...battlers(player),
    ].filter((inst) => inst.instanceId !== self.instanceId && !isTrashWaiting(inst))
    const nameCounts = new Map<string, number>()
    for (const src of fieldSources) {
        const name = getCard(src.cardId).name
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
    const nameSeen = new Map<string, number>()
    for (const src of fieldSources) {
        const card = getCard(src.cardId)
        const idx = (nameSeen.get(card.name) ?? 0) + 1
        nameSeen.set(card.name, idx)
        const baseName = (nameCounts.get(card.name) ?? 0) > 1 ? `${card.name}（${idx}）` : card.name
        const isBattler = battlers(player).includes(src)
        const spare = isBattler ? Math.max(0, src.cores - minLevelCores(card)) : src.cores
        const normalCap = isBattler
            ? coreRemovalAllowed(state, { ownerPid: pid, target: src, amount: 1, cause: "effect", actorPid: pid, sourceType: frontType, soulMode: "normalOnly" })
            : normalCoresOn(player, src)
        if (normalCap >= 1) {
            out.push({
                key: `field:${src.instanceId}:normal`,
                label: `${baseName}（通常コア）`,
                cardId: src.cardId,
                zone: "field",
                instanceId: src.instanceId,
                isSoulCore: false,
                spare,
            })
        }
        if (soulCoreOnInstance(player, src.instanceId)) {
            const soulCap = isBattler
                ? coreRemovalAllowed(state, { ownerPid: pid, target: src, amount: 1, cause: "effect", actorPid: pid, sourceType: frontType, soulMode: "soulOnly" })
                : src.cores
            if (soulCap >= 1) {
                out.push({
                    key: `field:${src.instanceId}:soul`,
                    label: `${baseName}（ソウルコア）`,
                    cardId: src.cardId,
                    zone: "field",
                    instanceId: src.instanceId,
                    isSoulCore: true,
                    spare,
                })
            }
        }
    }
    return out
}

function coresDescription(cores: RebirthCores): string {
    switch (cores.type) {
        case "none":
            return "コア移動なし"
        case "soulCore":
            return "ソウルコアを置く"
        case "ownCore":
            return "フィールド/リザーブのコア1個を置ける"
        case "voidCore":
            return "ボイドからコア1個を置く"
        case "allToReserve":
            return "置かれているコアすべてをリザーブへ"
        case "allToVoid":
            return "置かれているコアすべてをボイドへ"
        case "allButOneToVoid":
            return "1個残して残りのコアをボイドへ"
        case "ownSpiritOrReserveOnSpiritState":
            return "スピリット状態にするとき自分のスピリット/リザーブのコア1個を置く"
        case "ownFieldOrReserveAny":
            return "自分のフィールド/リザーブからコアを好きなだけ置く"
        default: {
            const _never: never = cores
            throw new Error(`想定外の RebirthCores: ${JSON.stringify(_never)}`)
        }
    }
}

function payDescription(state: GameState, pid: PlayerId, pay: RebirthPay | null): string | null {
    if (pay === null) return null
    switch (pay.type) {
        case "cost":
            return `${pay.cost}コスト支払う`
        case "excludeOwnTrash":
            return `トラッシュのカード${pay.count}枚を除外`
        case "discardOwnHand":
            return `手札のカード${pay.count}枚を破棄`
        case "destroySpirit":
            return `このスピリット以外の条件に合うスピリット1体を破壊`
        case "opponentLifeIfSymbolColors":
            return rokutenSymbolColorCount(state, pid) >= pay.minColors
                ? `相手のライフのコア1個をトラッシュへ（${pay.minColors}色以上）`
                : null
        default: {
            const _never: never = pay
            throw new Error(`想定外の RebirthPay: ${JSON.stringify(_never)}`)
        }
    }
}

function buildRebirthOptionInfo(state: GameState, pid: PlayerId, inst: CardInstance, rebirth: RebirthDef): RebirthOptionInfo {
    const frontCard = getCard(inst.cardId)
    if (frontCard.face !== "front") throw new Error(`裏返せないカードが転醒候補に入った: ${inst.cardId}`)
    const backCard = getCard(frontCard.backFace)
    let afterCores = inst.cores
    switch (rebirth.cores.type) {
        case "none":
            break
        case "soulCore":
            if (canMoveSoulCoreToSelf(state, pid, inst)) afterCores += 1
            break
        case "ownCore":
            if (ownCoreSources(state, pid, inst).length > 0) afterCores += 1
            break
        case "voidCore":
            if (!coreGainBlocked(state, "void", "field", instColors(inst), pid)) afterCores += 1
            break
        case "allToReserve":
        case "allToVoid":
            afterCores = 0
            break
        case "allButOneToVoid":
            afterCores = Math.min(1, inst.cores)
            break
        case "ownSpiritOrReserveOnSpiritState":
        case "ownFieldOrReserveAny":
            break
        default: {
            const _never: never = rebirth.cores
            throw new Error(`想定外の RebirthCores: ${JSON.stringify(_never)}`)
        }
    }
    const { level, bp, willDeplete } = previewFlip(state, pid, inst.instanceId, backCard, afterCores)
    return {
        backCardId: frontCard.backFace,
        rebirthName: rebirth.name,
        afterLevel: level,
        afterBp: bp,
        coresText: coresDescription(rebirth.cores),
        payText: payDescription(state, pid, rebirth.pay),
        willDeplete,
        instanceId: inst.instanceId,
    }
}

function buildMagicRebirthOptionInfo(state: GameState, pid: PlayerId, magicEntry: MagicInUseEntry, rebirth: RebirthDef): RebirthOptionInfo {
    const frontCard = getCard(magicEntry.cardId)
    if (frontCard.face !== "front") throw new Error(`裏返せないマジックが転醒候補に入った: ${magicEntry.cardId}`)
    const backCard = getCard(frontCard.backFace)
    const { level, bp, willDeplete } =
        backCard.type === "spirit"
            ? previewMagicFlipToSpirit(state, pid, backCard)
            : previewMagicFlipToBrave(state, pid, backCard, rebirth.cores.type === "ownSpiritOrReserveOnSpiritState")
    return {
        backCardId: frontCard.backFace,
        rebirthName: rebirth.name,
        afterLevel: level,
        afterBp: bp,
        coresText: coresDescription(rebirth.cores),
        payText: payDescription(state, pid, rebirth.pay),
        willDeplete,
        instanceId: magicEntry.id,
    }
}

// 同じ出来事・同じ持ち主の《転醒》を1項目へ束ねて列に入れる（Q1279）。
// すでに同じ eventKey の束が列にあれば候補を合流させる
function appendRebirthBundle(
    state: GameState,
    ownerPid: PlayerId,
    reason: string,
    matched: RebirthEntry[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    if (matched.length === 0) return
    const key = `rebirth:${ownerPid}:${eventKey}`
    const existing = items.find((i) => i.key === key)
    if (existing && existing.frame.kind === "action" && existing.frame.action.type === "rebirthBundleInternal") {
        const list = existing.frame.action.entries
        for (const e of matched) {
            if (e.magicUseId !== undefined) {
                const dup = list.find((x) => x.magicUseId === e.magicUseId && x.rebirthIndex === e.rebirthIndex)
                if (dup && dup.magicUseId !== undefined) {
                    for (const id of e.requireDestroyWaitingIds) {
                        if (!dup.requireDestroyWaitingIds.includes(id)) dup.requireDestroyWaitingIds.push(id)
                    }
                } else {
                    list.push({ ...e, requireDestroyWaitingIds: [...e.requireDestroyWaitingIds] })
                }
            } else if (!list.some((x) => x.instanceId === e.instanceId && x.rebirthIndex === e.rebirthIndex)) {
                list.push({ ...e })
            }
        }
        return
    }
    const action: Extract<EffectAction, { type: "rebirthBundleInternal" }> = {
        type: "rebirthBundleInternal",
        reason,
        entries: matched.map((e) => (e.magicUseId !== undefined ? { ...e, requireDestroyWaitingIds: [...e.requireDestroyWaitingIds] } : { ...e })),
    }
    const firstId = matched[0]!.instanceId ?? null
    items.push({
        key,
        firedKey: key,
        label: `${state.players[ownerPid].name}の《転醒》（${reason}）`,
        frame: { kind: "action", selfInstanceId: firstId, actorPid: ownerPid, action },
        run: () => {
            const first = firstId !== undefined && firstId !== null ? (findFieldInstance(state, ownerPid, firstId) ?? null) : null
            resolveAction(state, ownerPid, first, action)
        },
    })
}

// pid の場の表カードから、述語 pred を満たす《転醒》定義をすべて集める
function matchFieldRebirths(
    state: GameState,
    pid: PlayerId,
    pred: (inst: CardInstance, when: RebirthWhen, rebirth: RebirthDef) => boolean,
    opts?: { excludeIds?: Set<string>; leaveKind?: RebirthLeaveKind; allowSimultaneousDestroy?: true; onlyInstances?: CardInstance[]; hostInstanceId?: string },
): RebirthEntry[] {
    const out: RebirthEntry[] = []
    const pool = opts?.onlyInstances ?? allFieldInstances(state, pid)
    for (const inst of pool) {
        if (opts?.excludeIds?.has(inst.instanceId)) continue
        const card = getCard(inst.cardId)
        if (card.face !== "front") continue
        const effLeaveKind: RebirthLeaveKind | undefined =
            opts?.leaveKind ?? (opts?.allowSimultaneousDestroy === true && inst.waiting?.kind === "destroy" ? "destroy" : undefined)
        card.rebirth.forEach((rebirth, rebirthIndex) => {
            if (!isRebirthBasicEligible(state, pid, inst, rebirth, effLeaveKind, opts?.hostInstanceId)) return
            if (rebirth.when.some((w) => pred(inst, w, rebirth))) {
                out.push({ instanceId: inst.instanceId, rebirthIndex, ...(effLeaveKind !== undefined ? { leaveKind: effLeaveKind } : {}), ...(opts?.hostInstanceId !== undefined ? { hostInstanceId: opts.hostInstanceId } : {}) })
            }
        })
    }
    return out
}

// 今ある誘発（fire）と《転醒》（rebirths）を、同じ出来事として解決する。
// 《転醒》の候補が無ければ、今ある誘発を集めずにそのまま通す。集める形にすると、効果の途中で Lv が上がった誘発を拾う・
// 効果の中でもその場で解決する（onBattleEnd）といった、集めない形だけの決まりが外れるため（2027-01-01 #2636 の CI）
export function resolveWithRebirths(
    state: GameState,
    event: string,
    rebirths: CollectedTrigger[],
    fire: (collect?: CollectedTrigger[]) => void,
): void {
    if (rebirths.length === 0) {
        fire()
        return
    }
    const holdId = derivedHoldId(state, event)
    if (holdId !== undefined) {
        fire()
        holdDerived(state, holdId, rebirths)
        return
    }
    const items: CollectedTrigger[] = []
    fire(items)
    items.push(...rebirths)
    if (state.winner) return
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

// === 各きっかけからの収集入口（RebirthWhen の15種類） ===

// 1・2・3・9（アタック宣言）：selfAttacks / ownAttacks（spirit・grandwalker）/ アタック疲労（exhausted。Q8202）
export function collectAttackRebirths(
    state: GameState,
    attackerPid: PlayerId,
    attackers: CardInstance[],
    exhaustedAttackers: CardInstance[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const attackerIds = new Set(attackers.map((a) => a.instanceId))
    const ownMatched = matchFieldRebirths(state, attackerPid, (self, when) => {
        if (when.on === "selfAttacks") {
            return attackerIds.has(self.instanceId)
        }
        if (when.on === "ownAttacks") {
            return attackers.some((atk) => {
                if (when.kind === "spirit") {
                    return instKind(atk) === "spirit" && matchesTarget(state, attackerPid, atk, when.filter, self.instanceId)
                }
                const atkCard = getCard(atk.cardId)
                return atkCard.type === "nexus" && atkCard.nexusKind === "grandwalker" && cardNameIs(atk, when.name)
            })
        }
        if (when.on === "exhausted" && when.side === "own") {
            return exhaustedAttackers.some((ex) => matchesTarget(state, attackerPid, ex, when.filter, self.instanceId))
        }
        return false
    })
    appendRebirthBundle(state, attackerPid, "アタックしたとき", ownMatched, items, eventKey)
    const hasSpiritAttacker = attackers.some((a) => instKind(a) === "spirit")
    if (hasSpiritAttacker || exhaustedAttackers.length > 0) {
        const oppPid = opponentOf(attackerPid)
        let byOppSpiritAttack = false
        const oppMatched = matchFieldRebirths(state, oppPid, (self, when) => {
            if (when.on === "opponentSpiritAttacksOrBlocks" && hasSpiritAttacker) {
                byOppSpiritAttack = true
                return true
            }
            if (when.on === "exhausted" && when.side === "opponent" && exhaustedAttackers.length > 0) {
                return exhaustedAttackers.some((ex) => matchesTarget(state, oppPid, ex, when.filter, self.instanceId))
            }
            return false
        })
        appendRebirthBundle(state, oppPid, byOppSpiritAttack ? "相手のスピリットがアタックしたとき" : "相手のスピリットが疲労したとき", oppMatched, items, eventKey)
    }
}

// 14・9（ブロック宣言）：selfBlockedBy / opponentSpiritAttacksOrBlocks / ブロック疲労（exhausted。Q8343）
export function collectBlockRebirths(
    state: GameState,
    blockerPid: PlayerId,
    attackerPid: PlayerId,
    attacker: CardInstance | undefined,
    blockers: CardInstance[],
    exhaustedBlockers: CardInstance[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const hasSpiritBlocker = blockers.some((b) => instKind(b) === "spirit")
    const attackerMatched = matchFieldRebirths(state, attackerPid, (self, when) => {
        if (when.on === "selfBlockedBy" && attacker !== undefined && self.instanceId === attacker.instanceId) {
            return blockers.some((b) => instKind(b) === "spirit" && b.cores >= when.minCores)
        }
        if (when.on === "opponentSpiritAttacksOrBlocks" && blockerPid !== attackerPid && hasSpiritBlocker) {
            return true
        }
        if (when.on === "exhausted" && when.side === "opponent" && blockerPid !== attackerPid) {
            return exhaustedBlockers.some((ex) => matchesTarget(state, attackerPid, ex, when.filter, self.instanceId))
        }
        return false
    })
    appendRebirthBundle(state, attackerPid, "ブロックされたとき", attackerMatched, items, eventKey)
    let byBlock = false // 見出しの言葉だけに使う（ブロックそのものがきっかけの転醒が1つでもあるか）
    const defenderMatched = matchFieldRebirths(state, blockerPid, (self, when) => {
        if (when.on === "selfBlocks") {
            const hit = blockers.some((b) => b.instanceId === self.instanceId)
            byBlock ||= hit
            return hit
        }
        if (when.on === "ownBlocksOrRefreshed") {
            const hit = blockers.some((b) => matchesTarget(state, blockerPid, b, when.filter, self.instanceId))
            byBlock ||= hit
            return hit
        }
        if (when.on === "exhausted" && when.side === "own" && exhaustedBlockers.length > 0) {
            return exhaustedBlockers.some((ex) => matchesTarget(state, blockerPid, ex, when.filter, self.instanceId))
        }
        return false
    })
    appendRebirthBundle(state, blockerPid, byBlock ? "ブロックしたとき" : "疲労したとき", defenderMatched, items, eventKey)
}

// 4（ライフ減少）：lifeReduced（own / opponent / both）および F55B-5 opponentLifeReducedByOwnSpirit
export function collectLifeReducedRebirths(
    state: GameState,
    loserPid: PlayerId,
    sidePid: PlayerId,
    items: CollectedTrigger[],
    eventKey: string,
    cause?: { pid: PlayerId; sourceType?: string | undefined; sourceInst?: CardInstance | null | undefined },
): void {
    const isOwn = sidePid === loserPid
    const causeInst = !isOwn && cause !== undefined && cause.pid === sidePid && cause.sourceType === "spirit" && cause.sourceInst != null
        ? findBattler(state.players[sidePid], cause.sourceInst.instanceId)
        : undefined
    const matched = matchFieldRebirths(state, sidePid, (self, when) => {
        if (when.on === "lifeReduced") {
            return when.side === "both" || (isOwn ? when.side === "own" : when.side === "opponent")
        }
        if (when.on === "opponentLifeReducedByOwnSpirit" && !isOwn && causeInst !== undefined) {
            return matchesTarget(state, sidePid, causeInst, when.filter, self.instanceId)
        }
        return false
    })
    appendRebirthBundle(state, sidePid, isOwn ? "自分のライフが減ったとき" : "相手のライフが減ったとき", matched, items, eventKey)
}

// 5（自分のライフ増加）：ownLifeIncreased（指定系統を持つ効果で増加）
export function collectOwnLifeIncreasedRebirths(
    state: GameState,
    gainerPid: PlayerId,
    sourceFamilies: readonly string[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    if (sourceFamilies.length === 0) return
    const matched = matchFieldRebirths(state, gainerPid, (_self, when) => {
        if (when.on !== "ownLifeIncreased") return false
        return sourceFamilies.includes(when.family)
    })
    appendRebirthBundle(state, gainerPid, "自分のライフが増えたとき", matched, items, eventKey)
}

// 6・7・8（スピリット/アルティメットの破壊・消滅）：selfLeavesField / opponentSpiritGone / ownDestroysOpponent
export function collectSpiritLeaveRebirths(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    opts: {
        byOpponentEffect: boolean
        byBattle: boolean
        bySpiritEffect: boolean
        bpCompare: boolean
        suppressOwnEffects: boolean
        killerPid?: PlayerId
        killerInstanceId?: string
        magicSourcePid?: PlayerId
        magicSourceCardId?: string
    },
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const vanishWaiting = inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const isVanish = vanishWaiting !== undefined
    const byOppEffect = isVanish
        ? vanishWaiting.byOpponent === true || (vanishWaiting.coreRemoval !== undefined && vanishWaiting.coreRemoval.actorPid !== ownerPid)
        : opts.byOpponentEffect && !opts.byBattle && !opts.bpCompare
    const byOpp = isVanish ? byOppEffect : opts.byOpponentEffect || opts.byBattle || opts.bpCompare
    const killerInst = opts.killerPid !== undefined && opts.killerInstanceId !== undefined ? findBattler(state.players[opts.killerPid], opts.killerInstanceId) : undefined
    const lateVanishOpp: CollectedTrigger[] | undefined =
        vanishWaiting !== undefined && vanishWaiting.ownerAction === true && vanishWaiting.effectId === undefined ? [] : undefined
    const leaveKind: RebirthLeaveKind = isVanish ? "vanish" : "destroy"
    if (!opts.suppressOwnEffects && (byOpp || byOppEffect)) {
        const selfMatched = matchFieldRebirths(
            state,
            ownerPid,
            (_self, when) => {
                if (when.on !== "selfLeavesField") return false
                return when.by === "opponent" ? byOpp : byOppEffect
            },
            { leaveKind, onlyInstances: [inst] },
        )
        appendRebirthBundle(state, ownerPid, isVanish ? "消滅でフィールドを離れるとき" : "破壊でフィールドを離れるとき", selfMatched, items, eventKey)
        // F55B-5（BS55-051(A)）：自分の指定条件スピリット（自身含む）が相手によって/相手の効果でフィールドを離れるとき
        if (instKind(inst) === "spirit") {
            const ownPred = (self: CardInstance, when: RebirthWhen) => {
                if (when.on !== "ownSpiritLeavesField") return false
                const byOk = when.by === "opponent" ? byOpp : byOppEffect
                return byOk && matchesTarget(state, ownerPid, inst, when.filter, self.instanceId)
            }
            const ownMatched = [
                ...matchFieldRebirths(state, ownerPid, ownPred, { leaveKind, onlyInstances: [inst] }),
                ...matchFieldRebirths(state, ownerPid, ownPred, { excludeIds: new Set([inst.instanceId]), allowSimultaneousDestroy: true }),
            ]
            const deduped = ownMatched.filter((m) => !selfMatched.some((s) => s.instanceId === m.instanceId && s.rebirthIndex === m.rebirthIndex))
            appendRebirthBundle(state, ownerPid, isVanish ? "自分のスピリットが消滅で離れるとき" : "自分のスピリットが破壊で離れるとき", deduped, items, eventKey)
        }
    }
    // C16B-13（CB16-065(A)）：合体先スピリットが相手によって場を離れるとき、合体中ブレイヴの《零転醒》
    if (!opts.suppressOwnEffects && byOpp) {
        const hostBraves = bravesOf(state.players[ownerPid], inst)
        if (hostBraves.length > 0) {
            const matched = matchFieldRebirths(state, ownerPid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind, onlyInstances: hostBraves, hostInstanceId: inst.instanceId })
            appendRebirthBundle(state, ownerPid, "合体スピリットがフィールドを離れるとき", matched, items, eventKey)
        }
    }
    const oppPid = opponentOf(ownerPid)
    const destroyedKind = instKind(inst)
    if (destroyedKind === "spirit") {
        const targetList = lateVanishOpp ?? items
        // デッドリィバランス等の同時破壊で自身も破壊待機中の場合も《転醒》で場に残れる（Q8318）
        const oppMatched = matchFieldRebirths(
            state,
            oppPid,
            (self, when) => {
                if (when.on === "opponentSpiritGone") return true
                if (when.on === "opponentDestroyed" && !isVanish && when.targetKinds.includes("spirit")) return true
                if (
                    when.on === "ownDestroysOpponent" &&
                    !isVanish &&
                    opts.killerPid === oppPid &&
                    killerInst !== undefined &&
                    instKind(killerInst) === "spirit" &&
                    (opts.byBattle || opts.bySpiritEffect)
                ) {
                    return matchesTarget(state, oppPid, killerInst, when.filter, self.instanceId)
                }
                return false
            },
            { allowSimultaneousDestroy: true },
        )
        appendRebirthBundle(state, oppPid, isVanish ? "相手のスピリットが消滅したとき" : "相手のスピリットが破壊されたとき", oppMatched, targetList, eventKey)
    }
    // 使用中のマジックの効果で相手のスピリット/アルティメットを破壊したとき（BS54-TX04・Q25788〜Q25792）。
    // トラッシュで効果だけ発揮したときは magicsInUse に無いので発火せず、トラッシュから「使用」したときは magicsInUse にあるので発火する
    if (
        !isVanish &&
        (destroyedKind === "spirit" || destroyedKind === "ultimate") &&
        opts.magicSourcePid === oppPid &&
        opts.magicSourceCardId !== undefined &&
        state.magicsInUse !== undefined
    ) {
        let activeMagic: MagicInUseEntry | undefined
        for (let i = state.magicsInUse.length - 1; i >= 0; i -= 1) {
            const m = state.magicsInUse[i]!
            if (m.pid === oppPid && m.cardId === opts.magicSourceCardId && m.dest === undefined) {
                activeMagic = m
                break
            }
        }
        if (activeMagic !== undefined) {
            const frontCard = getCard(activeMagic.cardId)
            if (frontCard.face === "front") {
                const magicMatched: RebirthMagicEntry[] = []
                for (let rebirthIndex = 0; rebirthIndex < frontCard.rebirth.length; rebirthIndex += 1) {
                    const rebirth = frontCard.rebirth[rebirthIndex]!
                    if (countOf(state, oppPid) > rebirth.countMax) continue
                    if (rebirth.when.some((w) => w.on === "selfMagicDestroysOpponent" && w.kinds.includes(destroyedKind))) {
                        magicMatched.push({ magicUseId: activeMagic.id, rebirthIndex, requireDestroyWaitingIds: [inst.instanceId] })
                    }
                }
                appendRebirthBundle(
                    state,
                    oppPid,
                    destroyedKind === "ultimate" ? "相手のアルティメットが破壊されたとき" : "相手のスピリットが破壊されたとき",
                    magicMatched,
                    items,
                    eventKey,
                )
            }
        }
    }
    if (lateVanishOpp !== undefined && lateVanishOpp.length > 0) holdDerived(state, COST_PAYMENT, lateVanishOpp)
}

// 6（ネクサスの破壊・消滅）：selfLeavesField / C15A-2（CB15-004(A)）：opponentDestroyed
export function collectNexusLeaveRebirths(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    leaveKind: "destroy" | "vanish",
    byOpponentEffect: boolean,
    suppressOwnEffects: boolean,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    if (byOpponentEffect && !suppressOwnEffects) {
        const matched = matchFieldRebirths(
            state,
            ownerPid,
            (_self, when) => when.on === "selfLeavesField",
            { leaveKind, onlyInstances: [inst] },
        )
        appendRebirthBundle(state, ownerPid, leaveKind === "vanish" ? "消滅でフィールドを離れるとき" : "破壊でフィールドを離れるとき", matched, items, eventKey)
    }
    if (leaveKind === "destroy") {
        const oppPid = opponentOf(ownerPid)
        const oppMatched = matchFieldRebirths(
            state,
            oppPid,
            (_self, when) => when.on === "opponentDestroyed" && when.targetKinds.includes("nexus"),
            { allowSimultaneousDestroy: true },
        )
        appendRebirthBundle(state, oppPid, "相手のネクサスが破壊されたとき", oppMatched, items, eventKey)
    }
}

// C15A-4（CB15-033(A)）：自分の【チェンジ】の効果発揮後（宣言時点で場にいた個体のみ。Q14441・Q14442）
export function collectOwnChangeResolvedRebirths(
    state: GameState,
    userPid: PlayerId,
    cardId: string,
    presentAtChangeIds: string[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    if (presentAtChangeIds.length === 0) return
    const allowed = new Set(presentAtChangeIds)
    const matched = matchFieldRebirths(
        state,
        userPid,
        (self, when) =>
            when.on === "ownChangeResolved" &&
            allowed.has(self.instanceId) &&
            matchesPick(cardId, when.cardPick, undefined, self.cardId, state, userPid, self, "trash"),
    )
    appendRebirthBundle(state, userPid, "自分の【チェンジ】の効果発揮後", matched, items, eventKey)
}

// 6（手札・手元・デッキへの戻し／除外）：selfLeavesField（Q23094）
export function collectBounceLeaveRebirths(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const targets = fresh
            .filter((f) => f.pid === pid && f.inst.waiting?.kind === "return" && f.inst.waiting.byOpponent === true && f.inst.waiting.to !== "burst" && f.inst.waiting.suppressLeaveEffects !== true)
            .map((f) => f.inst)
        if (targets.length === 0) continue
        const matched = matchFieldRebirths(
            state,
            pid,
            (_self, when) => when.on === "selfLeavesField",
            { leaveKind: "return", onlyInstances: targets },
        )
        appendRebirthBundle(state, pid, "フィールドを離れるとき", matched, items, eventKey)
        // C16B-13：合体中ブレイヴ自身が戻しで離れるとき
        for (const brave of targets.filter((t) => state.players[pid].field.combinedBraves.includes(t))) {
            const m = matchFieldRebirths(state, pid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind: "return", onlyInstances: [brave] })
            appendRebirthBundle(state, pid, "このブレイヴがフィールドを離れるとき", m, items, eventKey)
        }
        // C16B-13：合体先が戻しで離れるときの合体中ブレイヴ
        for (const host of targets) {
            const hostBraves = bravesOf(state.players[pid], host)
            if (hostBraves.length === 0) continue
            const m = matchFieldRebirths(state, pid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind: "return", onlyInstances: hostBraves, hostInstanceId: host.instanceId })
            appendRebirthBundle(state, pid, "合体スピリットがフィールドを離れるとき", m, items, eventKey)
        }
        // F55B-5（BS55-051(A)）：戻しで離れる自分のスピリット
        const spiritTargets = targets.filter((t) => instKind(t) === "spirit")
        if (spiritTargets.length > 0) {
            const spiritTargetIds = new Set(spiritTargets.map((t) => t.instanceId))
            const ownPred = (self: CardInstance, when: RebirthWhen) => {
                if (when.on !== "ownSpiritLeavesField") return false
                return spiritTargets.some((t) => matchesTarget(state, pid, t, when.filter, self.instanceId))
            }
            const ownMatched = [
                ...matchFieldRebirths(state, pid, ownPred, { leaveKind: "return", onlyInstances: spiritTargets }),
                ...matchFieldRebirths(state, pid, ownPred, { excludeIds: spiritTargetIds, allowSimultaneousDestroy: true }),
            ]
            const deduped = ownMatched.filter((m) => !matched.some((s) => s.instanceId === m.instanceId && s.rebirthIndex === m.rebirthIndex))
            appendRebirthBundle(state, pid, "自分のスピリットがフィールドを離れるとき", deduped, items, eventKey)
        }
    }
}

// 9（効果・コストでの疲労）：exhausted
export function collectExhaustedRebirths(
    state: GameState,
    exhaustedOwnerPid: PlayerId,
    inst: CardInstance,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const ownMatched = matchFieldRebirths(state, exhaustedOwnerPid, (self, when) => {
        if (when.on !== "exhausted" || when.side !== "own") return false
        return matchesTarget(state, exhaustedOwnerPid, inst, when.filter, self.instanceId)
    })
    appendRebirthBundle(state, exhaustedOwnerPid, "疲労したとき", ownMatched, items, eventKey)
    const oppPid = opponentOf(exhaustedOwnerPid)
    const oppMatched = matchFieldRebirths(state, oppPid, (self, when) => {
        if (when.on !== "exhausted" || when.side !== "opponent") return false
        return matchesTarget(state, oppPid, inst, when.filter, self.instanceId)
    })
    appendRebirthBundle(state, oppPid, "相手のスピリットが疲労したとき", oppMatched, items, eventKey)
}

// 10（回復。リフレッシュステップは除く Q23098）：ownBlocksOrRefreshed
export function collectOwnRefreshedRebirths(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const matched = matchFieldRebirths(state, ownerPid, (self, when) => {
        if (when.on !== "ownBlocksOrRefreshed") return false
        return matchesTarget(state, ownerPid, inst, when.filter, self.instanceId)
    })
    appendRebirthBundle(state, ownerPid, "自分のスピリットが回復したとき", matched, items, eventKey)
}

// 10c（ボイドからコア増加。F54A-7・BS54-024・Q8502・Q1385・Q1397）：ownVoidCoreGained
export function notifyOwnVoidCoreGainedRebirths(state: GameState): void {
    if (state.winner) return
    const src = state.currentEffectSource
    if (src === undefined || src.burst === true || src.usedVia === "accel" || src.usedVia === "change" || src.instanceId === undefined) return
    const player = state.players[src.pid]
    const directSpirit = player.field.spirits.find((s) => s.instanceId === src.instanceId)
    const combinedBrave = directSpirit === undefined ? player.field.combinedBraves.find((b) => b.instanceId === src.instanceId) : undefined
    const srcInst = directSpirit ?? combinedBrave
    if (srcInst === undefined) return
    const isBrave = getCard(srcInst.cardId).type === "brave"
    const matched = matchFieldRebirths(state, src.pid, (self, when) => {
        if (when.on !== "ownVoidCoreGained") return false
        if (isBrave && !when.includeBrave) return false
        if (when.excludeSelf && srcInst.instanceId === self.instanceId) return false
        return matchesTarget(state, src.pid, srcInst, when.filter, self.instanceId)
    })
    if (matched.length === 0) return
    const items: CollectedTrigger[] = []
    appendRebirthBundle(state, src.pid, "ボイドからコアが増えたとき", matched, items, `voidCore:${srcInst.instanceId}:${randomId()}`)
    const held = heldEffectId(state)
    if (held !== undefined) {
        holdDerived(state, held, items)
    } else if (state.pendingChoice) {
        pushResumeFrames(state, items.map((i) => i.frame))
    } else {
        resolveCollected(state, items)
    }
}

// 11（バースト発動後）：ownBurstActivated
export function collectOwnBurstActivatedRebirths(
    state: GameState,
    pid: PlayerId,
    items: CollectedTrigger[],
    eventKey: string,
    excludeIds?: Set<string>,
): void {
    const matched = matchFieldRebirths(
        state,
        pid,
        (_self, when) => when.on === "ownBurstActivated",
        excludeIds !== undefined ? { excludeIds } : undefined,
    )
    appendRebirthBundle(state, pid, "自分のバースト発動後", matched, items, eventKey)
}

// F55C-7（BS55-TX02(A)）：このスピリットが効果でスピリットを召喚したとき
export function collectSelfSummonedSpiritRebirths(
    state: GameState,
    pid: PlayerId,
    summonedInst: CardInstance,
): CollectedTrigger[] {
    if (instKind(summonedInst) !== "spirit") return []
    const srcId = summonedInst.summonedByEffectSourceId ?? state.currentEffectSource?.instanceId
    const srcPid = summonedInst.summonedByEffectActor ?? state.currentEffectSource?.pid
    if (srcId === undefined || srcPid !== pid) return []
    const matched = matchFieldRebirths(
        state,
        pid,
        (self, when) => when.on === "selfSummonedSpiritByEffect" && self.instanceId === srcId,
    )
    const items: CollectedTrigger[] = []
    appendRebirthBundle(state, pid, "効果でスピリットを召喚したとき", matched, items, `selfSummon:${summonedInst.instanceId}`)
    return items
}

// F55C-8（BS55-TX03(A)）：相手がマジックカード/【アクセル】を使用したとき（破壊待機中など離脱待機時は発火しない：Q8741）
export function collectOpponentUsedMagicOrAccelRebirths(
    state: GameState,
    actorPid: PlayerId,
): CollectedTrigger[] {
    const opp = opponentOf(actorPid)
    const matched = matchFieldRebirths(
        state,
        opp,
        (_self, when) => when.on === "opponentUsedMagicOrAccel",
    )
    const items: CollectedTrigger[] = []
    appendRebirthBundle(state, opp, "相手がマジック/【アクセル】を使用したとき", matched, items, `oppMagicOrAccel:${randomId()}`)
    return items
}

// 12（トラッシュにカードが増えた）：trashGained
export function notifyTrashGained(state: GameState, pid: PlayerId, cardIds: readonly string[]): void {
    if (cardIds.length === 0 || state.winner) return
    noteLedger("trashGained", pid, cardIds.length)
    notifyOwnTrashCardPlaced(state, pid, cardIds)
    if (state.winner) return
    const matched = matchFieldRebirths(state, pid, (self, when) => {
        if (when.on !== "trashGained") return false
        return cardIds.some((cardId) => matchesPick(cardId, when.pick, undefined, self.cardId, state, pid, self, "trash"))
    })
    if (matched.length === 0) return
    const items: CollectedTrigger[] = []
    appendRebirthBundle(state, pid, "トラッシュにカードが増えたとき", matched, items, `trash:${randomId()}`)
    const held = heldEffectId(state)
    if (held !== undefined) {
        holdDerived(state, held, items)
    } else if (state.pendingChoice) {
        pushResumeFrames(state, items.map((i) => i.frame))
    } else {
        resolveCollected(state, items)
    }
}

// 13（自分のアタックステップで相手のデッキからカードが破棄/除外された）：opponentDeckDiscarded
export function collectOpponentDeckDiscardedRebirths(
    state: GameState,
    deckOwnerPid: PlayerId,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const actorPid = opponentOf(deckOwnerPid)
    if (state.phase !== "attack" || state.turnPlayer !== actorPid) return
    const matched = matchFieldRebirths(state, actorPid, (_self, when) => when.on === "opponentDeckDiscarded")
    appendRebirthBundle(state, actorPid, "相手のデッキが破棄/除外されたとき", matched, items, eventKey)
}

// 14（このスピリットのバトル終了時）：selfBattleEnd
export function collectSelfBattleEndRebirths(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const matched = matchFieldRebirths(
        state,
        pid,
        (_self, when) => when.on === "selfBattleEnd",
        { onlyInstances: [inst] },
    )
    appendRebirthBundle(state, pid, "バトル終了時", matched, items, eventKey)
}

// 16（このネクサスのコアが指定個以上になったとき）：ownCoresReached（創界石ネクサスの《転醒》。TENSEI_LATTER.md §1・Q1389）
// 各創界石の《解封》が別々にコアを置くため、2つの創界石が同じ召喚で達しても別々の出来事になり両方《転醒》できる
export function notifyOwnCoresReached(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (state.winner) return
    const matched = matchFieldRebirths(
        state,
        pid,
        (self, when) => when.on === "ownCoresReached" && self.cores >= when.count,
        { onlyInstances: [inst] },
    )
    if (matched.length === 0) return
    const items: CollectedTrigger[] = []
    appendRebirthBundle(state, pid, "コアが規定数以上になったとき", matched, items, `ownCoresReached:${inst.instanceId}:${randomId()}`)
    const held = heldEffectId(state)
    if (held !== undefined) {
        holdDerived(state, held, items)
    } else if (state.pendingChoice) {
        pushResumeFrames(state, items.map((i) => i.frame))
    } else {
        resolveCollected(state, items)
    }
}

function flashRebirthWhenMatches(state: GameState, pid: PlayerId, when: Extract<RebirthWhen, { on: "flashTiming" }>): boolean {
    if (when.turn === "own" && state.turnPlayer !== pid) return false
    if (when.condition !== null) {
        if ("ownNexusHasFamily" in when.condition) {
            const family = when.condition.ownNexusHasFamily
            if (!nexusInstances(state.players[pid]).some((n) => !isWaiting(n) && instFamilies(n).includes(family))) return false
        } else {
            const minSym = when.condition.anyFieldSpiritMinSymbols
            const hasMatch = [...state.players.p1.field.spirits, ...state.players.p2.field.spirits].some(
                (s) => !isWaiting(s) && instanceSymbolCount(s) >= minSym,
            )
            if (!hasMatch) return false
        }
    }
    return true
}

// 15（フラッシュタイミングの起動《転醒》。フラッシュ効果ではないのでフラッシュ効果使用禁止では止まらない）
export function validateRebirthFlash(state: GameState, pid: PlayerId, instanceId: string): string | null {
    if (state.winner) return "ゲームは終了しています"
    if (state.pendingChoice) return "他の効果の解決中です"
    if (state.phase !== "attack" || !state.isFlashTiming || !state.battle) return "アタックステップのフラッシュタイミングではありません"
    if (state.priorityPlayer !== pid) return "優先権がありません"
    const inst = findFieldInstance(state, pid, instanceId)
    if (!inst) return "対象のカードがフィールドにありません"
    const card = getCard(inst.cardId)
    if (card.face !== "front") return "表の転醒カードではありません"
    const idx = card.rebirth.findIndex((r) => r.when.some((w) => w.on === "flashTiming" && flashRebirthWhenMatches(state, pid, w)))
    if (idx === -1) return "フラッシュタイミングで使える《転醒》がありません"
    if (!isRebirthBasicEligible(state, pid, inst, card.rebirth[idx]!)) return "《転醒》の条件を満たしていません"
    return null
}

export function flashRebirthCandidates(state: GameState, pid: PlayerId): CardInstance[] {
    if (state.winner || state.pendingChoice || state.phase !== "attack" || !state.isFlashTiming || !state.battle || state.priorityPlayer !== pid) {
        return []
    }
    return allFieldInstances(state, pid).filter((inst) => validateRebirthFlash(state, pid, inst.instanceId) === null)
}

// 画面へ送る候補。使うかを決める前に、裏返した後の Lv・BP・コア・支払いを見せる
export function flashRebirthOptions(state: GameState, pid: PlayerId): { cardId: string; rebirth: RebirthOptionInfo }[] {
    return flashRebirthCandidates(state, pid).flatMap((inst) => {
        const card = getCard(inst.cardId)
        const rebirth = card.face === "front" ? card.rebirth.find((r) => r.when.some((w) => w.on === "flashTiming" && flashRebirthWhenMatches(state, pid, w))) : undefined
        return rebirth === undefined ? [] : [{ cardId: inst.cardId, rebirth: buildRebirthOptionInfo(state, pid, inst, rebirth) }]
    })
}

export function doRebirthFlash(state: GameState, pid: PlayerId, instanceId: string): string | null {
    const err = validateRebirthFlash(state, pid, instanceId)
    if (err) return err
    const inst = findFieldInstance(state, pid, instanceId)!
    const card = getCard(inst.cardId)
    if (card.face !== "front") return "表の転醒カードではありません"
    const rebirthIndex = card.rebirth.findIndex((r) => r.when.some((w) => w.on === "flashTiming" && flashRebirthWhenMatches(state, pid, w)))
    const entry: RebirthEntry = { instanceId: inst.instanceId, rebirthIndex }
    resolveAction(state, pid, inst, {
        type: "rebirthBundleInternal",
        reason: "フラッシュタイミング",
        entries: [entry],
        chosen: entry,
        stage: "pay",
        fromFlash: true,
    })
    passFlashPriority(state, pid)
    return null
}

// === コア移動の実行（§4：既存のコア処理を呼ぶ） ===

function placeOneCoreOnInstance(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (findBattler(state.players[pid], inst.instanceId)) {
        placeCoresOnSpirit(state, inst, 1, pid)
    } else {
        inst.cores += 1
        recordCorePlaced(state, inst, true)
    }
}

function executeOwnCoreMove(state: GameState, pid: PlayerId, inst: CardInstance, src: OwnCoreSource): void {
    const player = state.players[pid]
    const frontCard = getCard(inst.cardId)
    if (src.isSoulCore) {
        const fromInst = src.instanceId !== undefined ? (findBattler(player, src.instanceId) ?? findNexus(player, src.instanceId)) : undefined
        moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: inst.instanceId }, {
            by: "effect",
            effectPid: pid,
            effectType: frontCard.type,
            effectInstanceId: inst.instanceId,
        })
        recordCorePlaced(state, inst, true)
        checkExhaustOnCoreChange(state, pid, inst)
        log(state, `${frontCard.name}：${src.label}を置いた。`)
        if (fromInst) {
            checkExhaustOnCoreChange(state, pid, fromInst, { viaEffect: true, isRemoval: true })
            if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, pid, fromInst)) {
                destroySpirit(state, pid, fromInst.instanceId, "deplete")
            } else {
                checkNexusDeplete(state, pid, fromInst, pid)
            }
        }
        return
    }
    if (src.zone === "reserve") {
        if (normalReserveOf(player) < 1) return
        player.reserve -= 1
        placeOneCoreOnInstance(state, pid, inst)
        log(state, `${frontCard.name}：リザーブからコア1個を置いた。`)
        return
    }
    const fromInst = src.instanceId !== undefined ? (findBattler(player, src.instanceId) ?? findNexus(player, src.instanceId)) : undefined
    if (!fromInst) return
    if (findBattler(player, fromInst.instanceId)) {
        const taken = takeCoresFromSpirit(state, pid, fromInst, 1, {
            kind: "effect",
            actorPid: pid,
            sourceType: frontCard.type,
            sourceColors: instColors(inst),
            sourceInstanceId: inst.instanceId,
            sourceCardId: inst.cardId,
            extraSourceTypes: undefined,
            scope: "targeted",
        })
        if (taken < 1) return
        placeOneCoreOnInstance(state, pid, inst)
        log(state, `${frontCard.name}：${getCard(fromInst.cardId).name}からコア1個を置いた。`)
    } else if (normalCoresOn(player, fromInst) >= 1) {
        fromInst.cores -= 1
        placeOneCoreOnInstance(state, pid, inst)
        log(state, `${frontCard.name}：${getCard(fromInst.cardId).name}からコア1個を置いた。`)
        checkNexusDeplete(state, pid, fromInst, pid)
    }
}

function executeAllToReserve(state: GameState, pid: PlayerId, inst: CardInstance): void {
    const player = state.players[pid]
    if (inst.cores <= 0) return
    const total = inst.cores
    // Q8277：「コアは取り除けない」を受けていてもすべてリザーブへ戻す
    const soulMoved = soulCoreOnInstance(player, inst.instanceId)
    if (soulMoved) moveSoulCore(player, { zone: "reserve" })
    if (inst.cores > 0) {
        player.reserve += inst.cores
        inst.cores = 0
    }
    log(state, `${getCard(inst.cardId).name}のコア${total}個をリザーブに置いた。`)
    // 裏返し終えてから聞く（効果の中なので、出口まで遅れて並ぶ。CB09-037）
    if (soulMoved) resolveOwnSoulCoreToReserveHandItems(state, [pid])
}

function executeAllToVoid(state: GameState, pid: PlayerId, inst: CardInstance, leaveOne: boolean): void {
    const player = state.players[pid]
    const keep = leaveOne && inst.cores > 0 ? 1 : 0
    const toVoid = inst.cores - keep
    if (toVoid <= 0) return
    let soulToReserve = false
    if (soulCoreOnInstance(player, inst.instanceId) && !leaveOne) {
        moveSoulCore(player, { zone: "reserve" })
        soulToReserve = true
    }
    const actualVoid = Math.min(toVoid, inst.cores - keep)
    if (actualVoid > 0) {
        inst.cores -= actualVoid
        log(state, `${getCard(inst.cardId).name}のコア${actualVoid}個をボイドに置いた。`)
    }
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
}

// === 束ねた《転醒》の解決ハンドラ ===

function candidateOptionLabels(valid: { cardId: string; rebirth: RebirthDef }[]): string[] {
    const counts = new Map<string, number>()
    for (const v of valid) {
        const name = getCard(v.cardId).name
        counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const seen = new Map<string, number>()
    return valid.map((v) => {
        const name = getCard(v.cardId).name
        const idx = (seen.get(name) ?? 0) + 1
        seen.set(name, idx)
        const verb = v.rebirth.name === "零転醒" ? "零転醒" : "転醒"
        return (counts.get(name) ?? 0) > 1 ? `${name}（${idx}）を${verb}` : `${name}を${verb}`
    })
}

const rebirthBundleInternalHandler: ActionHandler<"rebirthBundleInternal"> = (ctx, action) => {
    const { state, owner: pid } = ctx
    if (state.winner) return
    const stage = action.stage ?? "pick"

    if (stage === "pick") {
        // 解決する時点で条件を満たす候補だけを残す（Q1279：場を離れた・カウント超過・裏返り済み・支払い不可を除外）
        type ValidItem =
            | { kind: "field"; entry: RebirthFieldEntry; inst: CardInstance; cardId: string; rebirth: RebirthDef }
            | { kind: "magic"; entry: RebirthMagicEntry; magicEntry: MagicInUseEntry; cardId: string; rebirth: RebirthDef }
        const valid: ValidItem[] = []
        const opp = opponentOf(pid)
        for (const entry of action.entries) {
            if (entry.magicUseId !== undefined) {
                const magicEntry = state.magicsInUse?.find((m) => m.id === entry.magicUseId && m.pid === pid && m.dest === undefined)
                if (!magicEntry) continue
                const card = getCard(magicEntry.cardId)
                if (card.face !== "front") continue
                const rebirth = card.rebirth[entry.rebirthIndex]
                if (!rebirth) continue
                if (countOf(state, pid) > rebirth.countMax) continue
                // Q25791：破壊を「フィールドに残る」「手札に戻す」で免れて破壊待機が消えていたら転醒できない
                // 【覇導】（hadouSucceeded）は相手が「場に残す」等で打ち消しても転醒できる（Q25749・Q25755・Q25761・Q25768・Q25775）
                const isHadou = rebirth.when.some((w) => w.on === "hadouSucceeded")
                if (!isHadou) {
                    const stillDestroyed = entry.requireDestroyWaitingIds.some((id) => {
                        const t = findBattler(state.players[opp], id)
                        return t !== undefined && t.waiting?.kind === "destroy" && t.waiting.redirectToHand === undefined
                    })
                    if (!stillDestroyed) continue
                }
                valid.push({ kind: "magic", entry, magicEntry, cardId: magicEntry.cardId, rebirth })
                continue
            }
            const inst = findFieldInstance(state, pid, entry.instanceId)
            if (!inst) continue
            const card = getCard(inst.cardId)
            if (card.face !== "front") continue
            const rebirth = card.rebirth[entry.rebirthIndex]
            if (!rebirth) continue
            if (!isRebirthBasicEligible(state, pid, inst, rebirth, entry.leaveKind, entry.hostInstanceId)) continue
            // 同タイミングのアタック時効果でバーストをセットしたり手札・ネクサス条件を満たしてから転醒できるよう
            // （SD56-TX01・BS54-055 等）、selfAttacks の condition は解決時点で判定する
            const selfAtkCond =
                action.reason === "アタックしたとき" && !rebirth.when.some((w) => w.on !== "selfAttacks")
                    ? rebirth.when.find((w): w is Extract<RebirthWhen, { on: "selfAttacks" }> => w.on === "selfAttacks" && w.condition !== null)?.condition
                    : undefined
            if (selfAtkCond !== undefined && selfAtkCond !== null && !checkAuraCondition(state, pid, selfAtkCond, inst)) {
                continue
            }
            valid.push({ kind: "field", entry, inst, cardId: inst.cardId, rebirth })
        }
        if (valid.length === 0) return

        const labels = candidateOptionLabels(valid)
        let chosenItem: ValidItem | undefined
        if (ctx.chosenOption !== undefined) {
            if (ctx.chosenOption === DECLINE_REBIRTH) return
            const idx = labels.indexOf(ctx.chosenOption)
            if (idx === -1) return
            chosenItem = valid[idx]
        } else if (state.interactiveTargets) {
            const optionCards: (OptionCard | null)[] = valid.map((v) => {
                const info =
                    v.kind === "magic"
                        ? buildMagicRebirthOptionInfo(state, pid, v.magicEntry, v.rebirth)
                        : buildRebirthOptionInfo(state, pid, v.inst, v.rebirth)
                const backName = getCard(info.backCardId).name
                const bpPart = info.afterBp !== null ? ` / BP${info.afterBp}` : ""
                const note = info.willDeplete ? `Lv0 / 消滅` : `Lv${info.afterLevel}${bpPart}`
                const payPart = info.payText !== null ? ` / ${info.payText}` : ""
                const depletePart = info.willDeplete ? "（コア不足で消滅）" : ""
                return {
                    cardId: v.cardId,
                    zone: "field",
                    note,
                    effectNote: `裏：${backName} / ${info.coresText}${payPart}${depletePart}`,
                    rebirth: info,
                }
            })
            const firstSelf = valid[0]!.kind === "field" ? valid[0]!.inst : null
            const verb = valid.every((v) => v.rebirth.name === "零転醒") ? "零転醒" : "転醒"
            requestChoice(
                state,
                pid,
                `${action.reason}：${verb}するカードを選んでください（転醒は同時に使えません）`,
                [],
                false,
                action,
                firstSelf,
                "option",
                [...labels, DECLINE_REBIRTH],
                pid,
                undefined,
                { optionCards: [...optionCards, null], sourceCardId: valid[0]!.cardId },
            )
            return
        } else {
            chosenItem = valid[0]
        }
        if (!chosenItem) return
        rebirthBundleInternalHandler(
            { ...ctx, chosenOption: undefined, self: chosenItem.kind === "field" ? chosenItem.inst : null },
            { ...action, chosen: chosenItem.entry, stage: "pay" },
        )
        return
    }

    const chosen = action.chosen
    if (!chosen) return

    if (chosen.magicUseId !== undefined) {
        const magicEntry = state.magicsInUse?.find((m) => m.id === chosen.magicUseId && m.pid === pid && m.dest === undefined)
        if (!magicEntry) return
        const frontCard = getCard(magicEntry.cardId)
        if (frontCard.face !== "front") return
        const rebirth = frontCard.rebirth[chosen.rebirthIndex]
        if (!rebirth) return

        if (stage === "pay") {
            const payCost = rebirthPayCost(state, pid, rebirth.pay)
            if (payCost !== null) {
                const nextAction: Extract<EffectAction, { type: "rebirthBundleInternal" }> = { ...action, stage: "cores" }
                if (
                    rebirth.pay?.type === "cost" &&
                    askCostPay(state, pid, rebirth.pay.cost, 0, `${frontCard.name}：《転醒》の${rebirth.pay.cost}コストを支払ってください`, magicEntry.cardId, nextAction, { declineLabel: DECLINE_REBIRTH })
                ) {
                    return
                }
                ctx.resolve(
                    { type: "pay", cost: payCost, then: nextAction, costOnly: true, confirmed: true },
                    { self: null, sourceCardId: magicEntry.cardId, sourceType: frontCard.type, sourceColors: frontCard.colors },
                )
                return
            }
            rebirthBundleInternalHandler({ ...ctx, chosenOption: undefined, self: null }, { ...action, stage: "cores" })
            return
        }

        if (stage === "cores") {
            rebirthBundleInternalHandler({ ...ctx, chosenOption: undefined, self: null }, { ...action, stage: "flip" })
            return
        }

        if (stage === "flip") {
            const backCard = getCard(frontCard.backFace)
            if (backCard.type === "spirit") {
                beginMagicFlipToSpirit(state, pid, magicEntry.id, chosen.rebirthIndex, { kind: "rebirth", name: rebirth.name })
                return
            }
            beginMagicFlipToBrave(
                state,
                pid,
                magicEntry.id,
                rebirth.cores.type === "ownSpiritOrReserveOnSpiritState",
                { kind: "rebirth", name: rebirth.name },
            )
            return
        }

        const _never: never = stage
        throw new Error(`想定外の rebirth stage: ${String(_never)}`)
    }

    const inst = findFieldInstance(state, pid, chosen.instanceId)
    if (!inst) return
    const frontCard = getCard(inst.cardId)
    if (frontCard.face !== "front") return
    const rebirth = frontCard.rebirth[chosen.rebirthIndex]
    if (!rebirth) return

    if (stage === "pay") {
        const payCost = rebirthPayCost(state, pid, rebirth.pay)
        if (payCost !== null) {
            const nextAction: Extract<EffectAction, { type: "rebirthBundleInternal" }> = { ...action, stage: "cores" }
            // 「Nコスト支払う」は召喚などと同じ支払い画面を通す（COST_MODEL §12）。ここでやめると転醒しない。
            // フラッシュのボタンは、画面で前後の効果を見て決めてから送ってくるので、支払いではやめられない（やめると、何もせずに優先権だけ移る）
            if (
                rebirth.pay?.type === "cost" &&
                askCostPay(state, pid, rebirth.pay.cost, 0, `${frontCard.name}：《転醒》の${rebirth.pay.cost}コストを支払ってください`, inst.cardId, nextAction, action.fromFlash === true ? {} : { declineLabel: DECLINE_REBIRTH })
            ) {
                return
            }
            // 使うことは選び終えているので、もう一度「発動しますか」とは聞かない
            ctx.resolve(
                { type: "pay", cost: payCost, then: nextAction, costOnly: true, confirmed: true },
                { self: inst, sourceCardId: inst.cardId, sourceType: frontCard.type, sourceColors: instColors(inst) },
            )
            return
        }
        rebirthBundleInternalHandler({ ...ctx, chosenOption: undefined, self: inst }, { ...action, stage: "cores" })
        return
    }

    if (stage === "cores") {
        // フィールドを離れるとき（selfLeavesField）：裏返すことが決まったので待機を解き、離脱を取り消す（Q1299）
        if (chosen.hostInstanceId === undefined && chosen.leaveKind !== undefined && inst.waiting?.kind === chosen.leaveKind) {
            delete inst.waiting
        }
        const nextFlip: Extract<EffectAction, { type: "rebirthBundleInternal" }> = { ...action, stage: "flip" }
        const queueFlipIfSuspended = (): boolean => {
            if (state.winner) return true
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: nextFlip }])
                return true
            }
            return false
        }
        switch (rebirth.cores.type) {
            case "none":
            case "ownSpiritOrReserveOnSpiritState":
            case "ownFieldOrReserveAny":
                break
            case "soulCore": {
                if (!soulCoreOnInstance(state.players[pid], inst.instanceId)) {
                    ctx.resolve(
                        { type: "moveSoulCore", from: ["field", "reserve", "trash", "life"], to: "instance", target: "self" },
                        { self: inst, sourceCardId: inst.cardId, sourceType: frontCard.type, sourceColors: instColors(inst) },
                    )
                    if (queueFlipIfSuspended()) return
                }
                break
            }
            case "ownCore": {
                const sources = ownCoreSources(state, pid, inst)
                if (sources.length > 0) {
                    if (ctx.chosenOption !== undefined) {
                        if (ctx.chosenOption !== DECLINE_OWN_CORE) {
                            const picked = sources.find((s) => s.label === ctx.chosenOption)
                            if (picked) executeOwnCoreMove(state, pid, inst, picked)
                        }
                    } else if (state.interactiveTargets) {
                        requestChoice(
                            state,
                            pid,
                            `${frontCard.name}：転醒後カードに置くコア1個の取り元を選んでください`,
                            [],
                            false,
                            action,
                            inst,
                            "option",
                            [...sources.map((s) => s.label), DECLINE_OWN_CORE],
                            pid,
                            undefined,
                            {
                                optionCards: [
                                    ...sources.map((s) => (s.cardId !== undefined ? { cardId: s.cardId, zone: "field" as const, note: s.isSoulCore ? "ソウルコア" : "通常コア" } : null)),
                                    null,
                                ],
                                sourceCardId: inst.cardId,
                            },
                        )
                        return
                    } else {
                        // 非対話では消滅を起こさない取り元（リザーブ優先→余りのある個体）を選ぶ
                        const preferred = sources.find((s) => s.spare >= 1) ?? sources[0]!
                        executeOwnCoreMove(state, pid, inst, preferred)
                    }
                    if (queueFlipIfSuspended()) return
                }
                break
            }
            case "voidCore": {
                const chosenDecision = parseVoidCoreDrawOption(ctx.chosenOption)
                const drawRes = checkVoidCoreGainToDrawDirect(state, pid, { self: inst, sourceCardId: inst.cardId, srcColors: instColors(inst) }, chosenDecision)
                if (drawRes.status === "replaced") {
                    break
                }
                if (drawRes.status === "ask") {
                    const backCard = getCard(frontCard.backFace)
                    const willDeplete = previewFlip(state, pid, inst.instanceId, backCard, inst.cores).willDeplete
                    const drawLabel = voidCoreDrawOptionLabel(drawRes.match.effect.drawCount, willDeplete)
                    requestChoice(
                        state,
                        pid,
                        `${getCard(drawRes.match.inst.cardId).name}：ボイドからコアを増やすかわりに、デッキから${drawRes.match.effect.drawCount}枚ドローしますか？`,
                        [],
                        false,
                        action,
                        inst,
                        "option",
                        [drawLabel, VOID_CORE_OPTION_CORE],
                        pid,
                        undefined,
                        { sourceCardId: drawRes.match.inst.cardId, effectDefId: drawRes.match.effect.id },
                    )
                    return
                }
                const allowed = takeCoreGainAllowance(state, pid, frontCard.type, "void", "field", 1, instColors(inst))
                if (allowed >= 1) {
                    placeOneCoreOnInstance(state, pid, inst)
                    log(state, `${frontCard.name}：ボイドからコア1個を置いた。`)
                }
                break
            }
            case "allToReserve": {
                executeAllToReserve(state, pid, inst)
                if (queueFlipIfSuspended()) return
                break
            }
            case "allToVoid": {
                executeAllToVoid(state, pid, inst, false)
                if (queueFlipIfSuspended()) return
                break
            }
            case "allButOneToVoid": {
                executeAllToVoid(state, pid, inst, true)
                if (queueFlipIfSuspended()) return
                break
            }
            default: {
                const _never: never = rebirth.cores
                throw new Error(`想定外の RebirthCores: ${JSON.stringify(_never)}`)
            }
        }
        rebirthBundleInternalHandler({ ...ctx, chosenOption: undefined, self: inst }, nextFlip)
        return
    }

    if (stage === "flip") {
        // コア移動の途中で自身が場を離れていたら裏返せない
        if (!findFieldInstance(state, pid, inst.instanceId)) return
        if (getCard(inst.cardId).face !== "front") return
        if (rebirth.refreshOnFlip === true) refreshSpirit(state, pid, inst, getCard(inst.cardId).type)
        flipCard(state, pid, inst, { kind: "rebirth", name: rebirth.name }, rebirth.forceSpiritState === true ? { forceSpiritState: true } : undefined)
        return
    }

    const _never: never = stage
    throw new Error(`想定外の rebirth stage: ${String(_never)}`)
}

const handlers: Pick<ActionRegistry, "rebirthBundleInternal"> = {
    rebirthBundleInternal: rebirthBundleInternalHandler,
}

export default handlers

registerTrashGainNotifier(notifyTrashGained)
// C16B-13（CB16-065(A)）：相手のエンドステップ。turnPid の相手側（非ターンプレイヤー）の【合体中】《零転醒》
export function collectOpponentEndStepRebirths(state: GameState, turnPid: PlayerId, items: CollectedTrigger[], eventKey: string): void {
    const pid = opponentOf(turnPid)
    const matched = matchFieldRebirths(state, pid, (_self, when) => when.on === "opponentEndStep")
    appendRebirthBundle(state, pid, "相手のエンドステップ", matched, items, eventKey)
}

// C16B-13：合体中ブレイヴ自身が相手によって破壊されるとき（brave.ts の破壊の列から呼ぶ。待機はブレイヴ自身に付いている）
export function collectCombinedBraveLeaveRebirths(state: GameState, ownerPid: PlayerId, braves: CardInstance[], items: CollectedTrigger[], eventKey: string): void {
    const matched = matchFieldRebirths(state, ownerPid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind: "destroy", onlyInstances: braves })
    appendRebirthBundle(state, ownerPid, "このブレイヴがフィールドを離れるとき", matched, items, eventKey)
}

// C16B-13：合体中ブレイヴ自身が相手によって戻されるとき（brave.ts が待機を付けてから呼ぶ）
export function collectCombinedBraveReturnRebirths(state: GameState, ownerPid: PlayerId, brave: CardInstance, items: CollectedTrigger[], eventKey: string): void {
    const matched = matchFieldRebirths(state, ownerPid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind: "return", onlyInstances: [brave] })
    appendRebirthBundle(state, ownerPid, "このブレイヴがフィールドを離れるとき", matched, items, eventKey)
}

// C16B-13：合体中ブレイヴ自身の戻しで《零転醒》候補があるか（brave.ts が待機を付けてから聞く）
export function hasCombinedBraveReturnRebirth(state: GameState, ownerPid: PlayerId, brave: CardInstance): boolean {
    return matchFieldRebirths(state, ownerPid, (_self, when) => when.on === "selfOrHostLeavesField", { leaveKind: "return", onlyInstances: [brave] }).length > 0
}
