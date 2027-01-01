// 【根幻回帰】（転醒編5段目。docs/design/TENSEI.md §6・Q1369〜Q1372・Q31613・Q23120）。
// 相手の効果でフィールドを離れるとき、表のネクサスとしてコストを支払って配置できる。
// 「場に残る」・《転醒》（selfLeavesField）と同じ誘発の列に並べ、ターンプレイヤーが順番を決める（Q23120）。
// 解決時は元のスピリットを場から抜き（コアはリザーブ・下の裏向きカードはトラッシュ・合体ブレイヴは先にスピリット状態）、
// 新しい instanceId で表のネクサスを配置する（Q1369〜Q1372・Q31613）。
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import { bravesOf, cantSpiritStateBrave, instEffectsSuppressed, minLevelCores } from "../../../shared/rules"
import { effectStoppedFor } from "../../../shared/rules/effectStop"
import { resolveEffectPay } from "../../../shared/rules/effectPay"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { noteCoverage } from "../../../shared/coverage"
import { createInstance, currentLevel, findBattler, getCard, log, pushSameEffectContinuation, summonMinCores } from "./GameState"
import { emitEvent, payAutoPlan, payCost, requestChoice, resolveAction } from "./EffectModules"
import { askSummonCores, summonCoreOptions, summonPayPlan } from "./summonCores"
import { placeDenial } from "./summonGate"
import { payVoidToll } from "./summonSurcharge"
import { placeNexusOnField } from "./nexusZone"
import { fireNexusDeployed } from "./fieldEventTriggers"
import { leaveField } from "./leaveField"
import { detachBravesOnLeave } from "./brave"
import { battleRoleOf, clearAttacker, clearBlockers } from "./battler"
import { normalReserveOf, placeSoulCoreOnSummoned, soulCoreInReserve, soulCoreOnInstance } from "./soulCore"
import { takeKourinOrigins } from "./keywords/kourin"
import { notifyTrashGained } from "./rebirth"

export type KongenLeaveKind = "destroy" | "vanish" | "return"

const USE_KONGEN_KAIKI = "裏返して配置する（【根幻回帰】）"
const DECLINE_KONGEN_KAIKI = "使わない"

function findKongenEffect(card: CardData, level: number): Extract<CardData["effects"][number], { kind: "kongenKaiki" }> | undefined {
    if (card.face !== "back") return undefined
    return card.effects.find((e): e is Extract<CardData["effects"][number], { kind: "kongenKaiki" }> => e.kind === "kongenKaiki" && e.levels.includes(level))
}

function levelForKongen(inst: CardInstance, leaveKind: KongenLeaveKind): number {
    // 消滅待機中はすでにコアが0なので、消滅直前のLv（levelAtVanish）で判定する（rebirth.ts と同じ）
    if (leaveKind === "vanish" && inst.waiting?.kind === "vanish" && inst.waiting.levelAtVanish !== undefined) {
        return inst.waiting.levelAtVanish
    }
    return currentLevel(inst).level
}

// 元のスピリットが場から抜けてコアがリザーブへ戻った状態で、表のネクサスをコストを支払って配置できるか判定する（Q31613・Q1372）。
// 合体ブレイヴがある場合は、ブレイヴを残さない形とスピリット状態で残す形のどちらかで払えれば使える。
function canAffordKongenDeploy(state: GameState, pid: PlayerId, inst: CardInstance, frontCard: CardData): boolean {
    const player = state.players[pid]
    const zone = player.field.spirits.includes(inst) ? player.field.spirits : player.field.ultimates.includes(inst) ? player.field.ultimates : null
    if (zone === null) return false
    const idx = zone.indexOf(inst)
    const origReserve = player.reserve
    const origSoul = player.soulCore
    const hadSoul = soulCoreOnInstance(player, inst.instanceId)
    const braves = bravesOf(player, inst)
    const origBraveRefs = inst.braveRefs

    const checkCurrentBoard = (): boolean => {
        const resolved = resolveEffectPay(state, pid, frontCard, "cost", { fromHand: false, effectSummon: false, summonSuppression: undefined })
        return summonCoreOptions(state, pid, frontCard, resolved.cost).length > 0
    }

    // 1. 元のスピリットを場から仮に抜き、上のコア（ソウルコア含む）をリザーブへ戻した状態で判定（Q31613）
    zone.splice(idx, 1)
    delete inst.braveRefs
    player.reserve += inst.cores
    if (hadSoul) player.soulCore = { zone: "reserve" }
    try {
        if (checkCurrentBoard()) return true
        // 2. 合体ブレイヴを残してスピリット状態にすることで軽減が足りる場合（Q1372）も確かめる
        if (braves.length > 0 && !cantSpiritStateBrave(state, pid)) {
            const kept: { brave: CardInstance; need: number; origCores: number; origCombinedIdx: number }[] = []
            try {
                for (const brave of braves) {
                    const need = Math.max(1, minLevelCores(getCard(brave.cardId)))
                    if (player.reserve < need) continue
                    const origCombinedIdx = player.field.combinedBraves.indexOf(brave)
                    if (origCombinedIdx !== -1) player.field.combinedBraves.splice(origCombinedIdx, 1)
                    const origCores = brave.cores
                    player.reserve -= need
                    brave.cores = need
                    player.field.spirits.push(brave)
                    kept.push({ brave, need, origCores, origCombinedIdx })
                    if (checkCurrentBoard()) return true
                }
            } finally {
                for (let i = kept.length - 1; i >= 0; i--) {
                    const k = kept[i]!
                    const spIdx = player.field.spirits.indexOf(k.brave)
                    if (spIdx !== -1) player.field.spirits.splice(spIdx, 1)
                    k.brave.cores = k.origCores
                    player.reserve += k.need
                    if (k.origCombinedIdx !== -1) player.field.combinedBraves.splice(k.origCombinedIdx, 0, k.brave)
                }
            }
        }
        return false
    } finally {
        zone.splice(idx, 0, inst)
        if (origBraveRefs !== undefined) inst.braveRefs = origBraveRefs
        player.reserve = origReserve
        player.soulCore = origSoul
    }
}

function isKongenEligible(state: GameState, pid: PlayerId, inst: CardInstance, leaveKind: KongenLeaveKind): boolean {
    const backCard = getCard(inst.cardId)
    if (backCard.face !== "back") return false
    const frontCard = getCard(backCard.frontFace)
    if (frontCard.type !== "nexus") return false
    const level = levelForKongen(inst, leaveKind)
    const eff = findKongenEffect(backCard, level)
    if (!eff) return false
    // 効果を発揮できない状態では【根幻回帰】も使えない（Q1306 と同じ判定）
    if (instEffectsSuppressed(inst) || effectStoppedFor(state, pid, backCard, inst)) return false
    if (inst.waiting?.kind !== leaveKind) return false
    if (inst.waiting.kind === "return" && (inst.waiting.byOpponent !== true || inst.waiting.to === "burst" || inst.waiting.suppressLeaveEffects === true)) {
        return false
    }
    // 「配置できない」「コストを払って配置できない」の既存禁止判定
    if (placeDenial(frontCard.cardId, true) !== null) return false
    return canAffordKongenDeploy(state, pid, inst, frontCard)
}

function appendKongenItem(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    leaveKind: KongenLeaveKind,
    items: CollectedTrigger[],
    eventKey: string,
): void {
    const key = `kongenKaiki:${ownerPid}:${inst.instanceId}:${eventKey}`
    if (items.some((i) => i.key === key)) return
    const action: Extract<EffectAction, { type: "kongenKaikiInternal" }> = {
        type: "kongenKaikiInternal",
        instanceId: inst.instanceId,
        leaveKind,
        stage: "confirm",
    }
    items.push({
        key,
        firedKey: key,
        label: `${state.players[ownerPid].name}の${getCard(inst.cardId).name}（【根幻回帰】）`,
        frame: { kind: "action", selfInstanceId: inst.instanceId, actorPid: ownerPid, action },
        run: () => {
            const target = findBattler(state.players[ownerPid], inst.instanceId) ?? null
            resolveAction(state, ownerPid, target, action)
        },
    })
}

// スピリット/アルティメットの破壊・消滅の列へ【根幻回帰】を並べる（removal.ts から呼ぶ）。
// 相手の**効果**のみ（BP比べの負け・自分の効果・コストの支払い・転醒での最低Lv不足消滅は対象外。Q1284・Q29459）
export function collectSpiritLeaveKongenKaiki(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    opts: {
        byOpponentEffect: boolean
        byBattle: boolean
        bpCompare: boolean
        suppressOwnEffects: boolean
    },
    items: CollectedTrigger[],
    eventKey: string,
): void {
    if (opts.suppressOwnEffects) return
    const vanishWaiting = inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const isVanish = vanishWaiting !== undefined
    const byOppEffect = isVanish
        ? vanishWaiting.byOpponent === true || (vanishWaiting.coreRemoval !== undefined && vanishWaiting.coreRemoval.actorPid !== ownerPid)
        : opts.byOpponentEffect && !opts.byBattle && !opts.bpCompare
    if (!byOppEffect) return
    const leaveKind: KongenLeaveKind = isVanish ? "vanish" : "destroy"
    if (!isKongenEligible(state, ownerPid, inst, leaveKind)) return
    appendKongenItem(state, ownerPid, inst, leaveKind, items, eventKey)
}

// 手札・手元・デッキへの戻し／除外の列へ【根幻回帰】を並べる（bounce.ts から呼ぶ）
export function collectBounceLeaveKongenKaiki(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    items: CollectedTrigger[],
    eventKey: string,
): void {
    for (const { pid, inst } of fresh) {
        if (!isKongenEligible(state, pid, inst, "return")) continue
        appendKongenItem(state, pid, inst, "return", items, eventKey)
    }
}

// Stage 2：元のスピリットが場から抜けてブレイヴ分離が終わったあと、表のネクサスをコストを支払って配置する
function runKongenDeploy(
    ctx: Parameters<ActionHandler<"kongenKaikiInternal">>[0],
    action: Extract<EffectAction, { type: "kongenKaikiInternal" }>,
    frontCardId: string,
): void {
    const { state, owner: pid } = ctx
    if (state.winner) return
    const player = state.players[pid]
    // ブレイヴがバトルを引き継がなかった場合は、すでに存在しない元のスピリットをバトルから外す
    if (state.battle) {
        const role = battleRoleOf(state, action.instanceId)
        if (role === "attacker" || role === "coAttacker") clearAttacker(state.battle, action.instanceId)
        else if (role === "blocker" || role === "coBlocker") clearBlockers(state.battle)
    }
    const frontCard = getCard(frontCardId)
    if (frontCard.type !== "nexus" || placeDenial(frontCardId, true) !== null) {
        player.trashCards.push(frontCardId)
        notifyTrashGained(state, pid, [frontCardId])
        log(state, `${player.name}：【根幻回帰】で${frontCard.name}を配置できなかった。`)
        return
    }
    const resolved = resolveEffectPay(state, pid, frontCard, "cost", { fromHand: false, effectSummon: false, summonSuppression: undefined })
    const maintain = action.placeCores ?? summonMinCores(state, pid, frontCard)
    const fullCost = resolved.cost
    const cost = action.placeCores !== undefined ? 0 : fullCost
    // 対話ありでは支払いと置くコアの選択画面（effectCostPay）を通す（Q1369）
    if (action.placeCores === undefined && askSummonCores(state, pid, frontCard, fullCost, { ...action, stage: "deploy", frontCardId })) {
        return
    }
    const toll = summonVoidToll(state, frontCard, pid, undefined)
    const cannotPay =
        action.placeCores !== undefined
            ? player.reserve < maintain + toll
            : !voidTollPayable(state, pid, toll) || summonPayPlan(state, pid, cost + maintain + toll, false, false, undefined, maintain) === null
    if (cannotPay) {
        // ブレイヴを残すのにコアを使い切る等で払えなくなった場合、カードが消失しないようトラッシュへ置く
        player.trashCards.push(frontCardId)
        notifyTrashGained(state, pid, [frontCardId])
        log(state, `${player.name}：コアが足りず【根幻回帰】で${frontCard.name}を配置できなかった。`)
        return
    }
    payVoidToll(state, pid, frontCard, undefined)
    const autoPlan = action.placeCores === undefined && ctx.paySources === undefined ? summonPayPlan(state, pid, cost + maintain, false, false, undefined, maintain) : undefined
    let placedFromField = 0
    let soulMaintain = false
    if (autoPlan) {
        ;({ placedFromField, soulMaintain } = payAutoPlan(state, pid, cost, maintain, autoPlan))
    } else {
        placedFromField = payCost(state, pid, cost, action.placeCores === undefined ? ctx.paySources : undefined, maintain)
        soulMaintain = maintain >= 1 && soulCoreInReserve(player) && (action.placeSoulCore === true || maintain - placedFromField > normalReserveOf(player))
    }
    player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
    // 前の1枚とは別の1枚として新しい instanceId で配置する。受けていた効果・ターン1回・疲労は引き継がない（Q1369）
    const nexusInst = createInstance(frontCardId, state.turn, maintain)
    placeNexusOnField(player, nexusInst)
    if (soulMaintain) placeSoulCoreOnSummoned(player, nexusInst)
    log(state, `${player.name}は【根幻回帰】で${frontCard.name}をコスト${fullCost}を支払って配置した。`)
    const fromCardId = action.backCardId ?? (frontCard.face === "front" ? frontCard.backFace : frontCardId)
    emitEvent(state, {
        type: "kongenKaiki",
        pid,
        fromCardId,
        toCardId: frontCardId,
        cardName: frontCard.name,
        fromInstanceId: action.instanceId,
        toInstanceId: nexusInst.instanceId,
    })
    // 配置として扱う（配置時効果・配置したとき・《神託》が働き、カウントは増えず転醒時は働かない。Q1369）
    fireNexusDeployed(state, pid, nexusInst, [], false, action.paidWithSoulCore === true)
}

const kongenKaikiInternalHandler: ActionHandler<"kongenKaikiInternal"> = (ctx, action) => {
    const { state, owner: pid } = ctx
    if (state.winner) return
    const stage = action.stage ?? "confirm"

    if (stage === "deploy") {
        if (action.frontCardId === undefined) return
        runKongenDeploy(ctx, action, action.frontCardId)
        return
    }

    const player = state.players[pid]
    const inst = findBattler(player, action.instanceId)
    if (!inst) return
    if (!isKongenEligible(state, pid, inst, action.leaveKind)) return
    const backCard = getCard(inst.cardId)
    if (backCard.face !== "back") return
    const eff = findKongenEffect(backCard, levelForKongen(inst, action.leaveKind))
    if (!eff) return
    const frontCardId = backCard.frontFace
    const frontCard = getCard(frontCardId)

    // 1. 使うかどうかを持ち主が選ぶ
    if (ctx.chosenOption !== undefined) {
        if (ctx.chosenOption === DECLINE_KONGEN_KAIKI) return
        if (ctx.chosenOption !== USE_KONGEN_KAIKI) return
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            pid,
            `${backCard.name}：【根幻回帰】で${frontCard.name}をコストを支払って配置しますか？`,
            [],
            false,
            action,
            inst,
            "option",
            [USE_KONGEN_KAIKI, DECLINE_KONGEN_KAIKI],
            pid,
            undefined,
            { optionCards: [{ cardId: frontCardId, zone: "field", note: "配置する" }, null], sourceCardId: inst.cardId, effectDefId: eff.id },
        )
        return
    }

    noteCoverage(eff, "kongenKaiki")
    // 【根幻回帰】を解決する時点で元のスピリットは存在しなくなり、場を離れたことにもならない（Q1370・Q1371・Q31613）。
    // 待機を解くことで、列の残りの「破壊したとき」「離れるとき」効果と破壊後バーストを止める（Q1370・Q23120）
    delete inst.waiting
    // 元のスピリットを場から抜き、下の裏向きカードをトラッシュへ（Q1371）、上のコア（ソウルコア含む）をリザーブへ戻す
    leaveField(state, pid, inst, () => {}, true, "reserve")
    inst.cores = 0
    const kourinOrigins = takeKourinOrigins(inst)
    if (kourinOrigins.length > 0) {
        player.trashCards.push(...kourinOrigins)
        notifyTrashGained(state, pid, kourinOrigins)
    }

    // 2. 合体しているブレイヴを場に残すなら、配置より先にスピリット状態にする（そのシンボルは軽減に使える。Q1372）
    detachBravesOnLeave(state, pid, inst, false, "trash", false, undefined, true)
    const nextAction: Extract<EffectAction, { type: "kongenKaikiInternal" }> = {
        type: "kongenKaikiInternal",
        instanceId: action.instanceId,
        leaveKind: action.leaveKind,
        stage: "deploy",
        frontCardId,
        backCardId: inst.cardId,
    }
    if (state.pendingChoice && !state.winner) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: nextAction }])
        return
    }
    runKongenDeploy(ctx, nextAction, frontCardId)
}

const handlers = {
    kongenKaikiInternal: kongenKaikiInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
