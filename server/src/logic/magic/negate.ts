// マジックの無効化（magicNegate）
import { takeNexusOffField } from "../nexusZone"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { notifyTrashGained } from "../rebirth"
import { repeatAccelAfter, takeAccelGrants } from "../keywords/accel"
import { resolveAccelBody } from "../keywords/accelUse"
import { canDiscardHand, costExhaustLocked, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { normalCoresOn } from "../soulCore"
import { coreRemovalAllowed } from "../coreGate"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage, noteKeyword } from "../../../../shared/coverage"
import type { CardData, CardInstance, PendingChoice, EffectDef, GameState, PlayerId } from "../../type"
import { currentLevel, findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, suspend } from "../GameState"
import { grandwalkerAbilities, grandwalkerDomainBlockedFor, grandwalkerTakeableCores, nexusKindRules } from "../../../../shared/rules/grandwalker"
import { accelEffectiveColors, currentSummonCost, effectiveCost, findAccelFreeGrant, handAbilityEffectiveCost, magicEffectiveColors } from "../../../../shared/cost"
import { accelOf, effectSources, handCardBanned, instHasStaticKeyword, isAttacking, isMagicCard, isVirtualSource, selfHostOf, battlers, matchesTarget, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { kourinOriginPayable } from "../../../../shared/rules/kourinOrigin"
import { autoPayPlan, canExhaustNexus, costPayPlan, exhaustNexus, exhaustSpirit, payAutoPlan, resolveAction } from "../EffectModules"
import { fireFieldEventTriggers, queueHandReduced } from "../fieldEventTriggers"
import { applyMoveKourinOrigin, doKourinByMode } from "../keywords/kourin"
import { isMoveKourinOriginAdd, moveKourinOriginAddPayable } from "../keywords/kourinAdd"
import { kourinCheckCard } from "../../../../shared/rules/kourin"
import { beginMagicUse, finishMagicUseOrDefer } from "./inUse"
import { resolveMagicEffects } from "./resolve"
import { bindMagicUseId, runMagicUsedTriggers } from "./usedTriggers"
import { doSummon, passFlashPriority } from "../GameEngine"
import { applyHandFreeSummon } from "../handFreeSummon"
import { isOnceUsed, markOnceUsed } from "../oncePerTurn"
import { moveSoulCore, payCoresToTrash, moveSoulCoreAllowed, soulCoreLeavesField, wouldDeplete } from "../soulCore"
import { checkExhaustOnCoreChange } from "../state/exhaust"
import { destroySpirit } from "../removal"
import { millAllowed, millDeck } from "../zones/mill"
import { cardSelfProtectsMagicUse } from "../../../../shared/rules/cardSelfImmunity"
import { canPayRewrittenSoulCoreCost, selfSoulCoreToTrashRewriteOption, type SelfSoulCoreToTrashRewriteOption } from "../../../../shared/rules/soulCorePayRewrite"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { continueChangeUse } from "../keywords/change"
import { executeHandDiscardSelf } from "../handAbility"
import { summonFreeFromHandIndex } from "../summon"
import { notifyCardsPutToTrashByEffect } from "../zones/putToTrash"
import { askCostPay } from "../summonSurcharge"
import type { ActionHandler } from "../actions/types"

// マジックを無効にできる発生源（kind:"magicNegate"）を、使用者の相手側のフィールドから探す。
// 見つからない条件（レベル・色・ステップ・ターン・ターン1回・コストが払えない）はすべてここで弾くので、
// 呼び出し側は「見つかったら必ず無効化できる」前提で書ける
// 【氷壁】の支払いを肩代わりできる、持ち主の回復状態のネクサス（BS09-062ノルンの泉）。
// 無ければ null。ノルンの泉自身も対象に含む（除外の記述が無いため）
export function magicNegateNexusPayer(state: GameState, ownerPid: PlayerId): CardInstance | null {
    let granted = false
    for (const source of effectSources(state, ownerPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "magicNegatePayByNexusGrant") continue
            if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
            if (effect.turn === "own" && ownerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === state.turnPlayer) continue
            noteCoverage(effect, "magicNegatePayByNexusGrant")
            granted = true
        }
    }
    if (!granted) return null
    // BS09-063花の宮殿Lv2：相手がネクサスの疲労を禁じている間は肩代わりできない
    if (!canExhaustNexus(state, ownerPid)) return null
    return state.players[ownerPid].field.nexuses.find((n) => !n.isRested) ?? null
}

// 【氷壁】の発揮タイミングの置き換え（BS09-077アイスバーグ）。無ければ undefined
export function magicNegateTurnOverride(state: GameState, ownerPid: PlayerId): "own" | "opponent" | undefined {
    for (const source of effectSources(state, ownerPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "magicNegateTurnOverrideGrant") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
            noteCoverage(effect, "magicNegateTurnOverrideGrant")
            return effect.turn
        }
    }
    return undefined
}

// cost:{exhaustOwn} で疲労させられる自分のスピリット（絞り込みに合い、回復状態で、コスト疲労が止められていないもの）
export function magicNegateExhaustCandidates(
    state: GameState,
    pid: PlayerId,
    effect: Extract<EffectDef, { kind: "magicNegate" }>,
    selfInstanceId?: string,
): CardInstance[] {
    if (!("exhaustOwn" in effect.cost)) return []
    const filter = effect.cost.exhaustOwn
    return battlers(state.players[pid]).filter(
        (s) => !s.isRested && !costExhaustLocked(state, pid, s) && matchesTarget(state, pid, s, filter, selfInstanceId),
    )
}

// cost:{exhaustOwnGrandwalker}（BS50-X03）：指定名の回復状態の自分の創界神ネクサス（コスト疲労が止められていないもの）
export function magicNegateGrandwalkerCandidates(
    state: GameState,
    pid: PlayerId,
    name: string,
): CardInstance[] {
    return state.players[pid].field.grandwalkers.filter(
        (gw) => getCard(gw.cardId).name === name && !gw.isRested && !costExhaustLocked(state, pid, gw),
    )
}

export type GrandwalkerDomainNegateCandidate = {
    gw: CardInstance
    source: CardInstance
    gwEffect: Extract<EffectDef, { kind: "magicNegate" }>
}

// cost:{grandwalkerDomainCoresToTrash}（LM18-06・Q19012）：指定名の自分の創界神ネクサスからコアをトラッシュに置いたあとの Lv で、
// その創界神ネクサスの【神域】（magicNegate。合体中の神話ブレイヴ含む）がまだ未使用（元の magicNegateUsedTurn を共有）で発揮できるもの
function grandwalkerDomainNegateCandidates(
    state: GameState,
    defenderPid: PlayerId,
    name: string,
    count: number,
    handUseKind: HandUseNegateKind | "burst",
    useZone: "hand" | "tegamoto" | undefined,
    card: CardData,
    isFlash?: boolean,
): GrandwalkerDomainNegateCandidate[] {
    const out: GrandwalkerDomainNegateCandidate[] = []
    const player = state.players[defenderPid]
    for (const gw of player.field.grandwalkers) {
        const gwCard = getCard(gw.cardId)
        if (gwCard.name !== name) continue
        if (grandwalkerTakeableCores(state, defenderPid, gw, "ownTrash", defenderPid) < count) continue
        const afterGw: CardInstance = { ...gw, cores: Math.max(0, gw.cores - count) }
        const afterLv = currentLevel(afterGw).level
        if (grandwalkerDomainBlockedFor(state, defenderPid, afterGw)) continue
        for (const { source, effect: e } of grandwalkerAbilities(player, gw, "domain")) {
            if (e.kind !== "magicNegate") continue
            if (e.handUseNegate !== undefined) {
                if (!handUseNegateApplies(e.handUseNegate, useZone, card, isFlash, state, opponentOf(defenderPid)) || handUseKind === "burst") continue
            } else {
                if (handUseKind === "burst" && !e.alsoBurst) continue
                if (handUseKind === "accel" && !e.alsoAccel) continue
                if (handUseKind !== "magic" && handUseKind !== "burst" && handUseKind !== "accel") continue
            }
            const entrySource = source.instanceId === gw.instanceId ? afterGw : source
            if (!entryActive(state, defenderPid, entrySource, e, afterLv, afterGw)) continue
            if (e.phase !== undefined && state.phase !== e.phase) continue
            if (e.turn === "own" && defenderPid !== state.turnPlayer) continue
            if (e.turn === "opponent" && defenderPid === state.turnPlayer) continue
            // Q19012：元の【神域】のターン1回記録を共有する
            if (e.oncePerTurn && isOnceUsed(state, defenderPid, source, e, "magicNegateUsedTurn")) continue
            out.push({ gw, source, gwEffect: e })
            break
        }
    }
    return out
}

// handUseNegate の範囲判定（1か所に集約）：出どころ・印刷コスト上限（Q7867）・フラッシュ効果限定（BS50-X03）
export function handUseNegateApplies(
    scope: { zones: "hand" | "handOrTegamoto"; maxCardCost: number | null; flashOnly?: true; useCurrentCost?: true },
    useZone: "hand" | "tegamoto" | undefined,
    card: CardData,
    isFlash?: boolean,
    state?: GameState,
    casterPid?: PlayerId,
): boolean {
    if (useZone === undefined) return false
    if (scope.zones === "hand" && useZone !== "hand") return false
    if (scope.maxCardCost !== null) {
        const cardCost =
            scope.useCurrentCost === true && state !== undefined && casterPid !== undefined
                ? currentSummonCost(state, casterPid, card, useZone === "tegamoto" ? "other" : "hand")
                : card.cost
        if (cardCost > scope.maxCardCost) return false
    }
    if (scope.flashOnly === true && isFlash !== true) return false
    return true
}

// フィールドのマジックから count 枚選ぶ組み合わせ（持ち主が選ぶ。BS49-X05）
export function fieldMagicCombinations(candidates: CardInstance[], count: number): CardInstance[][] {
    if (count <= 0) return [[]]
    if (candidates.length < count) return []
    const [head, ...rest] = candidates as [CardInstance, ...CardInstance[]]
    return [
        ...fieldMagicCombinations(rest, count - 1).map((c) => [head, ...c]),
        ...fieldMagicCombinations(rest, count),
    ]
}

// 確認の選択肢。exhaustOwn のときは疲労させる1体ごとに分ける（持ち主が選ぶ）
export function magicNegateOptions(found: {
    effect: Extract<EffectDef, { kind: "magicNegate" }>
    exhaustCandidates?: CardInstance[]
    grandwalkerCandidates?: CardInstance[]
    domainCandidates?: GrandwalkerDomainNegateCandidate[]
    fieldMagicCandidates?: CardInstance[]
    soulRewrite?: { option: SelfSoulCoreToTrashRewriteOption; soulPayable: boolean }
}): string[] {
    if ("excludeOwnFieldMagics" in found.effect.cost && found.fieldMagicCandidates !== undefined) {
        return fieldMagicCombinations(found.fieldMagicCandidates, found.effect.cost.excludeOwnFieldMagics).map(
            (combo, i) => `${i + 1}. ${combo.map((c) => getCard(c.cardId).name).join("と")}を除外して無効にする`,
        )
    }
    if ("exhaustOwn" in found.effect.cost && found.exhaustCandidates !== undefined) {
        return found.exhaustCandidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}を疲労させて無効にする`)
    }
    if ("exhaustOwnGrandwalker" in found.effect.cost && found.grandwalkerCandidates !== undefined && found.grandwalkerCandidates.length >= 2) {
        return found.grandwalkerCandidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}（コア${c.cores}）を疲労させて無効にする`)
    }
    if ("grandwalkerDomainCoresToTrash" in found.effect.cost && found.domainCandidates !== undefined && found.domainCandidates.length >= 2) {
        return found.domainCandidates.map((c, i) => `${i + 1}. ${getCard(c.gw.cardId).name}（コア${c.gw.cores}）のコアを使って無効にする`)
    }
    if ("moveSoulCore" in found.effect.cost && found.soulRewrite !== undefined) {
        const costLabel = `${found.soulRewrite.option.payCost}コスト支払って無効にする`
        return found.soulRewrite.soulPayable ? ["[ソウルコア]をトラッシュに置いて無効にする", costLabel] : [costLabel]
    }
    return ["無効にする"]
}

export type HandUseNegateKind = "magic" | "accel" | "kourin" | "shinsoku" | "handFreeSummon" | "handDiscardEffect" | "change"

type MagicNegateFoundBase = {
    pid: PlayerId
    effect: Extract<EffectDef, { kind: "magicNegate" }>
    nexusPayer?: CardInstance
    exhaustCandidates?: CardInstance[]
    grandwalkerCandidates?: CardInstance[]
    domainCandidates?: GrandwalkerDomainNegateCandidate[]
    fieldMagicCandidates?: CardInstance[]
    soulRewrite?: { option: SelfSoulCoreToTrashRewriteOption; soulPayable: boolean }
}

export type MagicNegateFound =
    | (MagicNegateFoundBase & { from: "field"; inst: CardInstance })
    | (MagicNegateFoundBase & { from: "hand"; cardId: string; handIndex: number; selfCost?: number; selfCostPlan?: NonNullable<ReturnType<typeof costPayPlan>> })

export function magicNegateSourceName(found: MagicNegateFound): string {
    return getCard(found.from === "field" ? found.inst.cardId : found.cardId).name
}

export function magicNegateChoiceSource(found: MagicNegateFound): NonNullable<PendingChoice["magicNegate"]>["source"] {
    return found.from === "field"
        ? { from: "field", instanceId: found.inst.instanceId, effectId: found.effect.id }
        : { from: "handNegate", handIndex: found.handIndex, cardId: found.cardId, effectId: found.effect.id }
}

function magicNegateMatchesSource(
    found: MagicNegateFound,
    source: NonNullable<PendingChoice["magicNegate"]>["source"],
): boolean {
    if (found.from === "field" && source.from === "field") {
        return found.inst.instanceId === source.instanceId && found.effect.id === source.effectId
    }
    if (found.from === "hand" && source.from === "handNegate") {
        return found.cardId === source.cardId && found.effect.id === source.effectId
    }
    return false
}

// BS50-X03：手札から無効化したあと、自身を手札からコストを支払わずに召喚する
export function afterHandNegateSummon(state: GameState, found: MagicNegateFound): void {
    if (found.from !== "hand" || found.effect.fromHand === undefined || !("summonAfter" in found.effect.fromHand) || found.effect.fromHand.summonAfter !== "free") return
    const hand = state.players[found.pid].hand
    const idx = hand[found.handIndex] === found.cardId ? found.handIndex : hand.indexOf(found.cardId)
    if (idx < 0) return
    summonFreeFromHandIndex(state, found.pid, getCard(found.cardId).name, idx, undefined, { summonedBy: "handNegate" })
}

export function findMagicNegateSource(
    state: GameState,
    casterPid: PlayerId,
    card: CardData,
    opts?: { forBurst?: true; forAccel?: true; useZone?: "hand" | "tegamoto" | undefined; forHandUse?: HandUseNegateKind; isFlash?: boolean; declinedNegateKeys?: string[] | undefined },
): MagicNegateFound | null {
    const handUseKind: HandUseNegateKind | "burst" = opts?.forBurst ? "burst" : opts?.forHandUse ?? (opts?.forAccel ? "accel" : "magic")
    // マジック効果自体が相手の効果を受けないカード（BS45-051・Q7371）は無効化されない
    if (handUseKind === "magic" && cardSelfProtectsMagicUse(card.cardId)) return null
    const defenderPid = opponentOf(casterPid)
    // 【氷壁】限定の支払い代替・タイミング置換（BS09-062ノルンの泉／BS09-077アイスバーグ）
    const nexusPayer = magicNegateNexusPayer(state, defenderPid)
    const turnOverride = magicNegateTurnOverride(state, defenderPid)
    for (const inst of effectSources(state, defenderPid)) {
        const level = currentLevel(inst).level
        const isHyoheki = instHasStaticKeyword(inst, "hyoheki")
        // grantedMagicNegate（kind:"effectEntryGrant"。BS12-068光の聖剣Lv1）：継続付与された
        // magicNegateエントリもcard自身のeffectsと合わせて走査する（levelsは常に有効扱い）
        const entries: Extract<EffectDef, { kind: "magicNegate" }>[] = [
            ...getCard(inst.cardId).effects.filter(
                (e): e is Extract<EffectDef, { kind: "magicNegate" }> => e.kind === "magicNegate",
            ),
            ...(inst.grantedMagicNegate ?? []),
        ]
        for (const effect of entries) {
            if (effect.fromHand !== undefined) continue
            if (opts?.declinedNegateKeys?.includes(`${inst.instanceId}:${effect.id}`)) continue
            if (effect.handUseNegate !== undefined) {
                // BS47-X09／BS49-X05：相手が手札（BS49-X05 は手元も）のカードを使用したときのみ。トラッシュ・バースト/【Uハンド】は対象外
                if (!handUseNegateApplies(effect.handUseNegate, opts?.useZone, card, opts?.isFlash, state, casterPid) || handUseKind === "burst") continue
            } else {
                if (handUseKind === "burst" && !effect.alsoBurst) continue
                if (handUseKind === "accel" && !effect.alsoAccel) continue
                if (handUseKind !== "magic" && handUseKind !== "burst" && handUseKind !== "accel") continue
            }
            if (!entryActive(state, defenderPid, inst, effect, level)) continue
            // 『このスピリットのアタック時』見出しの下（BSC30-003）：このスピリットがアタックしている間だけ
            if (effect.during === "selfAttacking" && !isAttacking(state, selfHostOf(state.players[defenderPid], inst).instanceId)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            // 【氷壁】を持つスピリットだけ、発揮タイミングを置き換えられる
            const turn = isHyoheki && turnOverride !== undefined ? turnOverride : effect.turn
            if (turn === "own" && defenderPid !== state.turnPlayer) continue
            if (turn === "opponent" && defenderPid === state.turnPlayer) continue
            // 【氷壁：赤】＝赤のマジックのみ無効にできる。色はmagicEffectiveColorsを通す
            // （BS15-015吸血令嬢エサルフリーダ「自分が使用する紫のマジックカードの色を無いものとして扱う」が
            // 【氷壁】の色判定もすり抜ける。BS15_PLAN.md §7.3）
            if (
                effect.colors !== undefined &&
                !effect.colors.some((c) => (opts?.forBurst ? card.colors : opts?.forAccel ? accelEffectiveColors(state, casterPid, card) : magicEffectiveColors(state, casterPid, card)).includes(c))
            )
                continue
            if (effect.oncePerTurn && isOnceUsed(state, defenderPid, inst, effect, "magicNegateUsedTurn")) continue
            // コストを払えないなら発動できない。
            // 【氷壁】はネクサスの疲労で肩代わりできる（ノルンの泉）。**代替できるときはそちらを優先**して
            // スピリットを回復状態のまま残す（プレイヤー選択の決定的簡略化）
            const payer = isHyoheki && nexusPayer ? nexusPayer : null
            let exhaustCandidates: CardInstance[] | undefined
            let grandwalkerCandidates: CardInstance[] | undefined
            let domainCandidates: GrandwalkerDomainNegateCandidate[] | undefined
            let fieldMagicCandidates: CardInstance[] | undefined
            let soulRewrite: { option: SelfSoulCoreToTrashRewriteOption; soulPayable: boolean } | undefined
            if ("exhaustOwn" in effect.cost) {
                exhaustCandidates = magicNegateExhaustCandidates(state, defenderPid, effect, inst.instanceId)
                if (exhaustCandidates.length === 0) continue
            } else if ("exhaustOwnGrandwalker" in effect.cost) {
                grandwalkerCandidates = magicNegateGrandwalkerCandidates(state, defenderPid, effect.cost.exhaustOwnGrandwalker.name)
                if (grandwalkerCandidates.length === 0) continue
            } else if ("grandwalkerDomainCoresToTrash" in effect.cost) {
                const { name, count } = effect.cost.grandwalkerDomainCoresToTrash
                domainCandidates = grandwalkerDomainNegateCandidates(state, defenderPid, name, count, handUseKind, opts?.useZone, card, opts?.isFlash)
                if (domainCandidates.length === 0) continue
            } else if ("excludeOwnFieldMagics" in effect.cost) {
                fieldMagicCandidates = [...state.players[defenderPid].field.magics]
                if (fieldMagicCandidates.length < effect.cost.excludeOwnFieldMagics) continue
            } else if ("exhaustSelf" in effect.cost) {
                if (!payer && (inst.isRested || costExhaustLocked(state, defenderPid, inst))) continue
            } else if ("selfCoresToVoid" in effect.cost) {
                const need = effect.cost.selfCoresToVoid
                const payable = nexusKindRules(inst.cardId).coresMovable
                    ? Math.min(inst.cores, coreRemovalAllowed(state, { ownerPid: defenderPid, target: inst, amount: need, cause: "cost", actorPid: defenderPid }))
                    : grandwalkerTakeableCores(state, defenderPid, inst, "void", defenderPid)
                if (payable < need) continue
            } else if ("selfCoresToTrash" in effect.cost) {
                const payable = soulCoreToTrashBlocked(state, defenderPid) ? normalCoresOn(state.players[defenderPid], inst) : inst.cores
                if (payable < effect.cost.selfCoresToTrash || coreRemovalAllowed(state, { ownerPid: defenderPid, target: inst, amount: effect.cost.selfCoresToTrash, cause: "cost", actorPid: defenderPid }) < effect.cost.selfCoresToTrash) continue
            } else if ("moveSoulCore" in effect.cost) {
                const { from, to } = effect.cost.moveSoulCore
                const player = state.players[defenderPid]
                const soulInst =
                    from === "self"
                        ? inst
                        : player.field.spirits.find((s) => player.soulCore?.zone === "instance" && s.instanceId === player.soulCore.instanceId)
                const soulPayable =
                    !(to === "trash" && soulCoreToTrashBlocked(state, defenderPid)) &&
                    moveSoulCoreAllowed(player.soulCore, from === "self" ? "self" : "field", to, inst.instanceId) &&
                    soulInst !== undefined &&
                    coreRemovalAllowed(state, { ownerPid: defenderPid, target: soulInst, amount: 1, cause: "cost", actorPid: defenderPid }) >= 1
                const rewriteOpt = from === "self" && to === "trash" ? selfSoulCoreToTrashRewriteOption(state, defenderPid, inst) : null
                const costPayable = rewriteOpt !== null && canPayRewrittenSoulCoreCost(state, defenderPid, rewriteOpt.payCost)
                if (!soulPayable && !costPayable) continue
                if (costPayable && rewriteOpt !== null) soulRewrite = { option: rewriteOpt, soulPayable }
            } else if ("millSelfDeck" in effect.cost) {
                // COST_MODEL：デッキが指定枚数未満、または破棄制限で全量破棄できないなら使えない（BS36-XX01）
                const n = effect.cost.millSelfDeck
                if (state.players[defenderPid].deck.length < n) continue
                if (millAllowed(state, { pid: defenderPid, count: n, actorPid: defenderPid, sourceType: getCard(inst.cardId).type, sourceCardId: inst.cardId, sourceInstanceId: inst.instanceId }) < n) continue
            } else if ("excludeOwnTrash" in effect.cost) {
                // FW1-23（SD51-CP01）：自分のトラッシュの pick に合うカードが count 枚未満なら使えない
                const { pick, count } = effect.cost.excludeOwnTrash
                const matching = state.players[defenderPid].trashCards.filter((id) =>
                    matchesPick(id, pick, undefined, inst.cardId, state, defenderPid, "trash"),
                )
                if (matching.length < count) continue
            } else if ("discardOwnTegamoto" in effect.cost) {
                // C13B-15（CB13-X03）：自分の手元の pick に合うカードが count 枚未満なら使えない
                const { pick, count } = effect.cost.discardOwnTegamoto
                const matching = state.players[defenderPid].tegamoto.filter((id) =>
                    matchesPick(id, pick, undefined, inst.cardId, state, defenderPid, "other"),
                )
                if (matching.length < count) continue
            } else if ("moveKourinOrigin" in effect.cost) {
                const move = effect.cost.moveKourinOrigin
                if (isMoveKourinOriginAdd(move)) {
                    // 手札のカードを煌臨元カードとして追加するコスト（BS43-X01-2）。判定は pay のコストと同じ関数
                    if (!moveKourinOriginAddPayable(state, defenderPid, inst, move, getCard(inst.cardId).type, inst.instanceId, undefined)) continue
                } else if (!kourinOriginPayable(state, defenderPid, inst, undefined, move.source, move.dest, getCard(inst.cardId).type, inst.instanceId)) continue
            }
            // cost:{none} は支払い無し（SD02-014 魔法監視塔Lv2）。そのまま発動できる
            if (isHyoheki) noteKeyword(getCard(inst.cardId).effects, "hyoheki")
            return payer && "exhaustSelf" in effect.cost
                ? { from: "field", pid: defenderPid, inst, effect, nexusPayer: payer }
                : {
                      from: "field",
                      pid: defenderPid,
                      inst,
                      effect,
                      ...(exhaustCandidates !== undefined ? { exhaustCandidates } : {}),
                      ...(grandwalkerCandidates !== undefined ? { grandwalkerCandidates } : {}),
                      ...(domainCandidates !== undefined ? { domainCandidates } : {}),
                      ...(fieldMagicCandidates !== undefined ? { fieldMagicCandidates } : {}),
                      ...(soulRewrite !== undefined ? { soulRewrite } : {}),
                  }
        }
    }
    // 手札からの無効化（fromHand。BS50-X03）：防御側の手札も見る
    const defender = state.players[defenderPid]
    for (let handIndex = 0; handIndex < defender.hand.length; handIndex++) {
        const cardId = defender.hand[handIndex]!
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        if (handCardBanned(state, defenderPid, cardId) !== null) continue
        const handCard = getCard(cardId)
        for (const effect of handCard.effects) {
            if (effect.kind !== "magicNegate" || effect.fromHand === undefined) continue
            if (opts?.declinedNegateKeys?.includes(`hand:${handIndex}:${cardId}:${effect.id}`)) continue
            if (effect.handUseNegate !== undefined) {
                if (!handUseNegateApplies(effect.handUseNegate, opts?.useZone, card, opts?.isFlash, state, casterPid) || handUseKind === "burst") continue
            } else {
                if (handUseKind === "burst" && !effect.alsoBurst) continue
                if (handUseKind === "accel" && !effect.alsoAccel) continue
                if (handUseKind === "handDiscardEffect" && !(effect.alsoHandDiscardMagic && isMagicCard(card, opts?.useZone === "tegamoto" ? "tegamoto" : "hand", state, casterPid))) continue
                if (handUseKind !== "magic" && handUseKind !== "burst" && handUseKind !== "accel" && handUseKind !== "handDiscardEffect") continue
            }
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && defenderPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && defenderPid === state.turnPlayer) continue
            if (
                effect.colors !== undefined &&
                !effect.colors.some((c) => (opts?.forBurst ? card.colors : opts?.forAccel ? accelEffectiveColors(state, casterPid, card) : magicEffectiveColors(state, casterPid, card)).includes(c))
            )
                continue
            let grandwalkerCandidates: CardInstance[] | undefined
            let selfCost: number | undefined
            let selfCostPlan: NonNullable<ReturnType<typeof costPayPlan>> | undefined
            if ("paySelfCost" in effect.cost) {
                if (!canDiscardHand(state, defenderPid)) continue
                selfCost = effectiveCost(state, defenderPid, handCard, true)
                const plan = costPayPlan(state, defenderPid, selfCost, undefined, false)
                if (plan === null) continue
                selfCostPlan = plan
            } else if ("exhaustOwnGrandwalker" in effect.cost) {
                grandwalkerCandidates = magicNegateGrandwalkerCandidates(state, defenderPid, effect.cost.exhaustOwnGrandwalker.name)
                if (grandwalkerCandidates.length === 0) continue
            } else if (!("none" in effect.cost)) {
                continue
            }
            return {
                from: "hand",
                pid: defenderPid,
                cardId,
                handIndex,
                effect,
                ...(grandwalkerCandidates !== undefined ? { grandwalkerCandidates } : {}),
                ...(selfCost !== undefined && selfCostPlan !== undefined ? { selfCost, selfCostPlan } : {}),
            }
        }
    }
    return null
}

function discardHandPaySelfNegateCard(state: GameState, pid: PlayerId, cardId: string, handIndex: number): void {
    const hand = state.players[pid].hand
    const idx = hand[handIndex] === cardId ? handIndex : hand.indexOf(cardId)
    if (idx < 0) return
    hand.splice(idx, 1)
    state.players[pid].trashCards.push(cardId)
    queueHandReduced(state, pid, 1)
    notifyCardsPutToTrashByEffect(state, pid, [{ cardId, from: "hand" }])
}

// 無効化のコストを支払い、ログを残す。呼び出し側はこのあとマジックの効果を解決しない
export function payMagicNegate(
    state: GameState,
    found: MagicNegateFound,
    card: CardData,
    exhaustPayerInstanceId?: string,
    chosenOption?: string,
): void {
    const { pid, effect } = found
    const sourceName = magicNegateSourceName(found)
    noteCoverage(effect, "magicNegate")
    if (found.from === "hand") {
        if ("paySelfCost" in effect.cost) {
            const handCard = getCard(found.cardId)
            const selfCost = found.selfCost ?? effectiveCost(state, pid, handCard, true)
            const plan = found.selfCostPlan ?? costPayPlan(state, pid, selfCost, undefined, false)
            if (selfCost > 0 && plan !== null) payAutoPlan(state, pid, selfCost, 0, plan)
            discardHandPaySelfNegateCard(state, pid, found.cardId, found.handIndex)
            log(state, `${sourceName}：コスト${selfCost}を支払って手札から破棄した。`)
        } else if ("exhaustOwnGrandwalker" in effect.cost) {
            const candidates = found.grandwalkerCandidates ?? magicNegateGrandwalkerCandidates(state, pid, effect.cost.exhaustOwnGrandwalker.name)
            const payer = candidates.find((c) => c.instanceId === exhaustPayerInstanceId) ?? candidates[0]
            if (payer) {
                exhaustNexus(state, pid, payer, { kind: "cost", actorPid: pid, sourceType: undefined })
                log(state, `${sourceName}：${getCard(payer.cardId).name}を疲労させた。`)
            }
        }
        log(state, `${sourceName}の効果で、${card.name}の効果は無効になった。`)
        return
    }
    const { inst } = found
    if ("excludeOwnFieldMagics" in effect.cost) {
        const candidates = found.fieldMagicCandidates ?? [...state.players[pid].field.magics]
        const combos = fieldMagicCombinations(candidates, effect.cost.excludeOwnFieldMagics)
        const picked = combos[chosenOption !== undefined ? parseInt(chosenOption, 10) - 1 : 0] ?? combos[0] ?? []
        const player = state.players[pid]
        let soulToReserve = false
        for (const inst2 of picked) {
            const idx = player.field.magics.findIndex((m) => m.instanceId === inst2.instanceId)
            if (idx < 0) continue
            player.field.magics.splice(idx, 1)
            soulCoreLeavesField(player, inst2, "reserve", () => { soulToReserve = true })
            player.reserve += inst2.cores
            player.excludedCards.push(zoneCardId(inst2))
        }
        log(state, `${sourceName}：フィールドの${picked.map((c) => getCard(c.cardId).name).join("と")}をゲームから除外した。`)
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
    } else if ("exhaustOwn" in effect.cost) {
        const candidates = found.exhaustCandidates ?? magicNegateExhaustCandidates(state, pid, effect, inst.instanceId)
        const payer = candidates.find((c) => c.instanceId === exhaustPayerInstanceId) ?? candidates[0]
        if (payer) {
            exhaustSpirit(state, pid, payer, { kind: "cost", actorPid: pid, sourceType: undefined })
            log(state, `${sourceName}：${getCard(payer.cardId).name}を疲労させた。`)
        }
    } else if ("exhaustOwnGrandwalker" in effect.cost) {
        const candidates = found.grandwalkerCandidates ?? magicNegateGrandwalkerCandidates(state, pid, effect.cost.exhaustOwnGrandwalker.name)
        const payer = candidates.find((c) => c.instanceId === exhaustPayerInstanceId) ?? candidates[0]
        if (payer) {
            exhaustNexus(state, pid, payer, { kind: "cost", actorPid: pid, sourceType: undefined })
            log(state, `${sourceName}：${getCard(payer.cardId).name}を疲労させた。`)
        }
    } else if ("grandwalkerDomainCoresToTrash" in effect.cost) {
        const { name, count } = effect.cost.grandwalkerDomainCoresToTrash
        const candidates = found.domainCandidates ?? []
        const picked = candidates.find((c) => c.gw.instanceId === exhaustPayerInstanceId) ?? candidates[0]
        if (picked) {
            picked.gw.cores -= count
            state.players[pid].trashCores += count
            // Q19012：元の創界神ネクサスの【神域】のターン1回記録を消費する
            if (picked.gwEffect.oncePerTurn) markOnceUsed(state, pid, picked.source, picked.gwEffect, "magicNegateUsedTurn")
            log(state, `${getCard(inst.cardId).name}：${name}のコア${count}個をトラッシュに置き、【神域】をコアをボイドに置いたものとして発揮した。`)
        }
    } else if ("exhaustSelf" in effect.cost) {
        if (found.nexusPayer) {
            // ノルンの泉：スピリットの代わりにネクサス1つを疲労させる
            exhaustNexus(state, pid, found.nexusPayer, { kind: "cost", actorPid: pid, sourceType: undefined })
            log(state, `${getCard(found.nexusPayer.cardId).name}（ネクサス）を代わりに疲労させた。`)
        } else {
            exhaustSpirit(state, pid, inst, { kind: "cost", actorPid: pid, sourceType: undefined })
            // ownHyohekiUsed（BS12-032蹴激皇ヴィーザル）：【氷壁】を発揮して自身を疲労させた時点で発火する。
            // 無効化が実際に成功したかは問わない（2026-09-07 ユーザー確認）
            if (instHasStaticKeyword(inst, "hyoheki")) {
                fireFieldEventTriggers(state, pid, "ownHyohekiUsed", { pid, inst })
            }
        }
    } else if ("selfCoresToVoid" in effect.cost) {
        // ボイド行きなので、リザーブにもトラッシュにも戻らない
        inst.cores -= effect.cost.selfCoresToVoid
        log(
            state,
            `${getCard(inst.cardId).name}：コア${effect.cost.selfCoresToVoid}個をボイドに置いた。`,
        )
    } else if ("selfCoresToTrash" in effect.cost) {
        payCoresToTrash(state.players[pid], effect.cost.selfCoresToTrash, inst)
        log(
            state,
            `${getCard(inst.cardId).name}：コア${effect.cost.selfCoresToTrash}個を自分のトラッシュに置いた。`,
        )
    } else if ("moveSoulCore" in effect.cost) {
        const useCostRewrite =
            found.soulRewrite !== undefined &&
            (!found.soulRewrite.soulPayable || (chosenOption !== undefined && chosenOption.includes("コスト支払って無効にする")))
        if (useCostRewrite && found.soulRewrite !== undefined) {
            const { option } = found.soulRewrite
            noteCoverage(option.effect, "selfSoulCoreToTrashRewrite")
            const plan = costPayPlan(state, pid, option.payCost, undefined, false)
            if (plan !== null) payAutoPlan(state, pid, option.payCost, 0, plan)
            log(state, `${getCard(option.source.cardId).name}の効果で、${getCard(inst.cardId).name}の支払いを${option.payCost}コスト支払いに変更した。`)
            if (effect.oncePerTurn) markOnceUsed(state, pid, inst, effect, "magicNegateUsedTurn")
            log(state, `${getCard(inst.cardId).name}の効果で、${card.name}の効果は無効になった。`)
            return
        }
        const { from, to } = effect.cost.moveSoulCore
        const player = state.players[pid]
        const soulInst =
            from === "self"
                ? inst
                : player.field.spirits.find((s) => player.soulCore?.zone === "instance" && s.instanceId === player.soulCore.instanceId)
        if (soulInst && moveSoulCore(player, { zone: to }, soulInst)) {
            log(state, `${getCard(inst.cardId).name}：${getCard(soulInst.cardId).name}の[ソウルコア]を自分のトラッシュに置いた。`)
            checkExhaustOnCoreChange(state, pid, soulInst, { viaEffect: true, isRemoval: true })
            if (effect.oncePerTurn) markOnceUsed(state, pid, inst, effect, "magicNegateUsedTurn")
            log(state, `${getCard(inst.cardId).name}の効果で、${card.name}の効果は無効になった。`)
            if (battlers(player).some((s) => s.instanceId === soulInst.instanceId) && wouldDeplete(state, pid, soulInst)) {
                destroySpirit(state, pid, soulInst.instanceId, "deplete")
            }
            return
        }
    } else if ("millSelfDeck" in effect.cost) {
        const n = effect.cost.millSelfDeck
        millDeck(state, pid, n, pid, { sourceType: getCard(inst.cardId).type, sourceInstanceId: inst.instanceId })
        log(state, `${getCard(inst.cardId).name}：自分のデッキを上から${n}枚破棄した。`)
    } else if ("excludeOwnTrash" in effect.cost) {
        // FW1-23（SD51-CP01）：除外する count 枚は持ち主が選ぶ（moveCards の選択UIを共用。選択待ちになったら呼び出し側が続きを積む）
        const { pick, count } = effect.cost.excludeOwnTrash
        resolveAction(
            state,
            pid,
            inst,
            { type: "moveCards", from: "trash", dest: "excluded", count, pick, exact: true },
            undefined,
            undefined,
            getCard(inst.cardId).type,
            undefined,
            undefined,
            inst.cardId,
            undefined,
            undefined,
            inst.instanceId,
        )
        log(state, `${getCard(inst.cardId).name}：自分のトラッシュのカード${count}枚をゲームから除外した。`)
    } else if ("discardOwnTegamoto" in effect.cost) {
        // C13B-15（CB13-X03）：破棄する count 枚は持ち主が選ぶ（moveCards の選択UIを共用）
        const { pick, count } = effect.cost.discardOwnTegamoto
        resolveAction(
            state,
            pid,
            inst,
            { type: "moveCards", from: "tegamoto", dest: "trash", count, pick, exact: true },
            undefined,
            undefined,
            getCard(inst.cardId).type,
            undefined,
            undefined,
            inst.cardId,
            undefined,
            undefined,
            inst.instanceId,
        )
        log(state, `${getCard(inst.cardId).name}：自分の手元のカード${count}枚を破棄した。`)
    } else if ("moveKourinOrigin" in effect.cost) {
        const move = effect.cost.moveKourinOrigin
        if (isMoveKourinOriginAdd(move)) {
            // 手札のカードを選んで煌臨元カードとして追加する（BS43-X01-2）。選択待ちになったら呼び出し側が続きを積む
            resolveAction(state, pid, inst, { ...move, asCost: true }, undefined, undefined, getCard(inst.cardId).type, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId)
        } else {
            applyMoveKourinOrigin({
                state,
                owner: pid,
                self: inst,
                eventTargetId: undefined,
                action: move,
                sourceName: getCard(inst.cardId).name,
                srcType: getCard(inst.cardId).type,
                srcInstanceId: inst.instanceId,
                asCost: true,
            })
        }
    }
    if (effect.oncePerTurn) markOnceUsed(state, pid, inst, effect, "magicNegateUsedTurn")
    log(state, `${getCard(inst.cardId).name}の効果で、${card.name}の効果は無効になった。`)
    // afterNegate:"selfToDeckBottom"（SD02-014 魔法監視塔Lv2）：無効にした**後**、発生源をデッキの下へ。
    // 「その後」＝前後関係なので支払いではない（無効にしなければ戻らない）。2026-08-16 ユーザー確認
    if (effect.afterNegate === "selfToDeckBottom") {
        const player = state.players[pid]
        let soulToReserve = false
        // スピリットとして扱われている間は spirits にいる（離れるときのコアと[ソウルコア]の扱いは同じ）
        const asSpirit = player.field.spirits.findIndex((sp) => sp.instanceId === inst.instanceId)
        if (asSpirit >= 0) {
            soulCoreLeavesField(player, inst, "reserve", () => { soulToReserve = true })
            player.reserve += inst.cores
            player.field.spirits.splice(asSpirit, 1)
        }
        if (asSpirit >= 0 || takeNexusOffField(state, pid, inst.instanceId, () => { soulToReserve = true })) {
            player.deck.push(zoneCardId(inst))
            log(state, `${getCard(inst.cardId).name}はデッキの下に戻った。`)
        }
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
    }
}

export interface HandAccelMagicNegate {
    pid: PlayerId
    handIndex: number
    cardId: string
    card: CardData
    effect: Extract<EffectDef, { kind: "handActivated" }>
    cost: number
    plan: NonNullable<ReturnType<typeof autoPayPlan>>
}

// 相手がマジックを使用した効果発揮前に割り込める手札の【アクセル】（timing:"onOpponentMagicUse"、BS37-X03）を探す。
// Q6069：相手の手札耐性はマジック使用後の効果無効化を防げないため参照しない。
// Q6075：BS37-X05 ハヌマーリンの無償化が働いていれば handAbilityEffectiveCost が 0 を返す
export function findHandAccelMagicNegate(
    state: GameState,
    casterPid: PlayerId,
    preferred?: { handIndex: number; cardId: string; effectId: string },
): HandAccelMagicNegate | null {
    const defenderPid = opponentOf(casterPid)
    const player = state.players[defenderPid]
    const checkIndex = (handIndex: number): HandAccelMagicNegate | null => {
        const cardId = player.hand[handIndex]
        if (cardId === undefined) return null
        if (preferred !== undefined && cardId !== preferred.cardId) return null
        if (zoneSpiritEffectsDisabled(state, cardId)) return null
        if (handCardBanned(state, defenderPid, cardId) !== null) return null
        const card = getCard(cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "handActivated") continue
            if (effect.timing !== "onOpponentMagicUse") continue
            if (preferred !== undefined && effect.id !== preferred.effectId) continue
            if (!("pay" in effect.cost)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && defenderPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && defenderPid === state.turnPlayer) continue
            const cost = handAbilityEffectiveCost(state, defenderPid, effect.cost.pay, effect.cost.reduction, card)
            const plan = autoPayPlan(state, defenderPid, cost, false, undefined, undefined, false)
            if (plan === null) continue
            return { pid: defenderPid, handIndex, cardId, card, effect, cost, plan }
        }
        return null
    }
    if (preferred !== undefined) {
        const exact = checkIndex(preferred.handIndex)
        if (exact) return exact
    }
    for (let i = 0; i < player.hand.length; i++) {
        const hit = checkIndex(i)
        if (hit) return hit
    }
    return null
}

// 手札の割り込み【アクセル】でマジックを無効にし、カード自身を手元（またはハヌマーリン無償召喚）へ移す
export function executeHandAccelMagicNegate(
    state: GameState,
    found: HandAccelMagicNegate,
    negatedCard: CardData,
): void {
    const { pid, handIndex, cardId, card, effect, cost, plan } = found
    const player = state.players[pid]
    const accelFree = findAccelFreeGrant(state, pid, card)
    noteCoverage(effect, "handActivated")
    if (cost > 0) payAutoPlan(state, pid, cost, 0, plan)
    const repeatSource = takeAccelGrants(state, pid, card, accelFree)
    player.hand.splice(handIndex, 1)
    queueHandReduced(state, pid, 1)
    const magicUseId = beginMagicUse(state, pid, cardId)
    log(state, `${player.name}は手札の${card.name}の【アクセル】を使用し、${negatedCard.name}の効果を無効にした。（コスト${cost}）`)
    const boundAction = bindMagicUseId(effect.action, magicUseId, accelFree?.summonInsteadOfTegamoto ? true : undefined)
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    resolveAction(state, pid, null, boundAction, undefined, accelEffectiveColors(state, pid, card), srcType, undefined, undefined, cardId, undefined, undefined, undefined, "accel")
    finishMagicUseOrDefer(state, magicUseId)
    repeatAccelAfter(state, pid, cardId, effect.id, repeatSource)
}

export interface HandKourinMagicNegate {
    pid: PlayerId
    cardId: string
    card: CardData
    effect: Extract<EffectDef, { kind: "kourinFromHandOnEvent"; event: "opponentMagicUsed" }>
    candidates: CardInstance[]
}

// 相手がマジックカードを使用したとき、効果発揮前に手札から《煌臨》して無効にできるカード（BS43-RVX06-2）を探す。
// 重ねる先の候補が1体も無ければ出さない（[ソウルコア]の扱いは mode が決める）
export function findHandKourinMagicNegate(state: GameState, casterPid: PlayerId): HandKourinMagicNegate | null {
    const defenderPid = opponentOf(casterPid)
    const player = state.players[defenderPid]
    for (const cardId of player.hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        if (handCardBanned(state, defenderPid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find(
            (e): e is HandKourinMagicNegate["effect"] => e.kind === "kourinFromHandOnEvent" && e.event === "opponentMagicUsed",
        )
        if (!effect) continue
        const checked = kourinCheckCard(state, defenderPid, cardId, effect.mode)
        if (typeof checked === "string") continue
        return { pid: defenderPid, cardId, card, effect, candidates: checked.candidates }
    }
    return null
}

// 手札のカードを重ねてマジックを無効にする。重ねられなければ false（呼び出し側は通常どおり解決する）
export function executeHandKourinMagicNegate(
    state: GameState,
    found: HandKourinMagicNegate,
    targetInstanceId: string,
    negatedCard: CardData,
): boolean {
    const { pid, cardId, card, effect } = found
    if (!state.players[pid].hand.includes(cardId)) return false
    if (typeof kourinCheckCard(state, pid, cardId, effect.mode, targetInstanceId) === "string") return false
    noteCoverage(effect, "kourinFromHandOnEvent")
    log(state, `${card.name}の効果で、${negatedCard.name}の効果は無効になった。`)
    doKourinByMode(state, pid, cardId, targetInstanceId, effect.mode, () => {})
    return true
}

function resumeAccelEffect(state: GameState, info: NonNullable<PendingChoice["magicNegate"]>): void {
    const accel = info.accel
    if (!accel) return
    const card = getCard(info.cardId)
    const effect =
        card.effects.find(
            (e): e is Extract<EffectDef, { kind: "handActivated" }> => e.kind === "handActivated" && e.id === accel.effectId,
        ) ??
        accelOf(state, info.casterPid, info.cardId, "hand").find((e) => e.id === accel.effectId)
    if (!effect) {
        finishMagicUseOrDefer(state, accel.magicUseId)
        return
    }
    resolveAccelBody(state, info.casterPid, card, effect, {
        as: "use",
        after: "asPrinted",
        magicUseId: accel.magicUseId,
        ...(accel.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
    })
    const repeatSource = accel.repeatSourceId !== undefined ? findInstanceAnywhere(state, accel.repeatSourceId) ?? null : null
    repeatAccelAfter(state, info.casterPid, info.cardId, accel.effectId, repeatSource)
    if (effect.timing === "flash" && accel.passFlash) passFlashPriority(state, info.casterPid)
}

// 確認の答えから、exhaustOwn で疲労させる個体を引く。exhaustOwn でなければ undefined、
// 選んだ個体がもう候補に無ければ null（無効化せず通常どおり解決する）
export function chosenExhaustPayer(
    found: {
        effect: Extract<EffectDef, { kind: "magicNegate" }>
        exhaustCandidates?: CardInstance[]
        grandwalkerCandidates?: CardInstance[]
        domainCandidates?: GrandwalkerDomainNegateCandidate[]
    },
    chosenOption?: string,
): string | undefined | null {
    if ("exhaustOwnGrandwalker" in found.effect.cost) {
        const cands = found.grandwalkerCandidates ?? []
        if (cands.length === 0) return null
        if (cands.length === 1) return cands[0]?.instanceId ?? null
        const picked = chosenOption !== undefined ? cands[parseInt(chosenOption, 10) - 1] : undefined
        return picked?.instanceId ?? null
    }
    if ("grandwalkerDomainCoresToTrash" in found.effect.cost) {
        const cands = found.domainCandidates ?? []
        if (cands.length === 0) return null
        if (cands.length === 1) return cands[0]?.gw.instanceId ?? null
        const picked = chosenOption !== undefined ? cands[parseInt(chosenOption, 10) - 1] : undefined
        return picked?.gw.instanceId ?? null
    }
    if (!("exhaustOwn" in found.effect.cost)) return undefined
    const picked = chosenOption !== undefined ? found.exhaustCandidates?.[parseInt(chosenOption, 10) - 1] : undefined
    return picked?.instanceId ?? null
}

export type HandUseResume = NonNullable<NonNullable<PendingChoice["magicNegate"]>["handUse"]>

function handUseNegateKindOf(handUse: HandUseResume): HandUseNegateKind {
    switch (handUse.kind) {
        case "kourin":
            return "kourin"
        case "shinsoku":
            return "shinsoku"
        case "handFreeSummon":
            return "handFreeSummon"
        case "tegamotoLifeGuard":
            return "handDiscardEffect"
        case "handDiscardSelf":
            return "handDiscardEffect"
        case "change":
            return "change"
        default: {
            const _exhaustive: never = handUse
            throw new Error(`未知の handUse 種別: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

// Q22949・Q22956：無効にされた手札カードは手札に残らず、効果を発揮せずにトラッシュに置かれる
function discardNegatedHandCard(state: GameState, casterPid: PlayerId, cardId: string, preferredIndex?: number, useZone: "hand" | "tegamoto" = "hand"): void {
    const player = state.players[casterPid]
    const zoneCards = useZone === "tegamoto" ? player.tegamoto : player.hand
    const idx =
        preferredIndex !== undefined && zoneCards[preferredIndex] === cardId
            ? preferredIndex
            : zoneCards.indexOf(cardId)
    if (idx < 0) return
    zoneCards.splice(idx, 1)
    player.trashCards.push(cardId)
    notifyTrashGained(state, casterPid, [cardId])
    if (useZone === "hand") queueHandReduced(state, casterPid, 1)
    log(state, `${player.name}の${getCard(cardId).name}は効果を発揮せずにトラッシュに置かれた。`)
}

function resumeHandUseAfterDecline(state: GameState, casterPid: PlayerId, cardId: string, handUse: HandUseResume): void {
    switch (handUse.kind) {
        case "kourin": {
            const passFn = handUse.passFlash ? passFlashPriority : () => {}
            doKourinByMode(state, casterPid, cardId, handUse.targetInstanceId, handUse.mode, passFn, true)
            return
        }
        case "shinsoku": {
            doSummon(
                state,
                casterPid,
                handUse.handIndex,
                handUse.paySources,
                handUse.level,
                handUse.substituteInstanceId,
                handUse.discardHandIndices,
                handUse.braveTargetInstanceId,
                handUse.altSummonNexusInstanceIds,
                handUse.shinsokuAssistInstanceIds,
                handUse.exReductionTrashIndices,
                handUse.paySoulCoreFromReserve,
                handUse.placeSoulCoreFromReserve,
                handUse.sokuFreeChoice,
                handUse.extraDiscardHandIndices,
                handUse.payOffInstanceId,
                handUse.fromTegamoto,
                handUse.cores,
                handUse.millDeckCount,
                undefined,
                handUse.oppReserveCores,
                handUse.useOptionalCost,
                handUse.modeArg,
                undefined,
                undefined,
                undefined,
                undefined,
                true,
                undefined,
                handUse.extraExcludeTrashIndices,
                undefined,
                undefined,
                handUse.flashTrashExcludeIndices,
            )
            return
        }
        case "handFreeSummon": {
            applyHandFreeSummon(state, handUse.info, true)
            return
        }
        case "tegamotoLifeGuard": {
            state.handUseNegateDeclined = { pid: casterPid, cardId, label: handUse.candidateLabel }
            pushResumeHandLifeGuard(state, handUse)
            return
        }
        case "handDiscardSelf": {
            const card = getCard(cardId)
            const effect = card.effects.find(
                (e): e is Extract<EffectDef, { kind: "handActivated" }> => e.kind === "handActivated" && e.id === handUse.effectId,
            )
            if (!effect) return
            executeHandDiscardSelf(state, casterPid, cardId, effect, handUse.handIndex, handUse.passFlash ? passFlashPriority : undefined)
            return
        }
        case "change": {
            const card = getCard(cardId)
            const effect = card.effects.find(
                (e): e is Extract<EffectDef, { kind: "handActivated" }> => e.kind === "handActivated" && e.id === handUse.effectId,
            )
            if (!effect) {
                finishMagicUseOrDefer(state, handUse.magicUseId)
                return
            }
            continueChangeUse(state, casterPid, cardId, effect, handUse.from, handUse.swapMode, handUse.magicUseId, handUse.outerEffectId, handUse.passFlash ? passFlashPriority : undefined)
            return
        }
        default: {
            const _exhaustive: never = handUse
            throw new Error(`未知の handUse 種別: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

function pushResumeHandLifeGuard(state: GameState, handUse: Extract<HandUseResume, { kind: "tegamotoLifeGuard" }>): void {
    if (handUse.cause === "effect" && handUse.effectAction !== undefined && handUse.actorPid !== undefined) {
        const { tegamotoGuardDecided: _d, ...rest } = handUse.effectAction
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: handUse.actorPid,
                selfInstanceId: handUse.selfInstanceId ?? null,
                action: {
                    ...rest,
                    ...(handUse.usedExcludeRecordIds.length > 0 ? { lifeGuardUsedExcludeRecordIds: [...handUse.usedExcludeRecordIds] } : {}),
                } as typeof handUse.effectAction,
            },
        ])
    } else if (handUse.cause === "attack" && handUse.attackerPid !== undefined && handUse.attackerInstanceId !== undefined) {
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: handUse.attackerPid,
                selfInstanceId: null,
                action: {
                    type: "applyAttackLifeDamageGuardInternal",
                    attackerPid: handUse.attackerPid,
                    attackerInstanceId: handUse.attackerInstanceId,
                    ...(handUse.usedExcludeRecordIds.length > 0 ? { usedExcludeRecordIds: [...handUse.usedExcludeRecordIds] } : {}),
                },
            },
        ])
    }
}

// G47-26（BS47-X09 Lv1-2）：マジック・【アクセル】以外の手札使用（《煌臨》・【神速】・手札誘発召喚・手札破棄ライフガード）の
// 効果発揮前／コスト支払い前に割り込む共通入口。既存の magicNegate 確認口をそのまま使う
export function tryOfferHandUseNegate(
    state: GameState,
    casterPid: PlayerId,
    cardId: string,
    handUse: HandUseResume,
    isFlash: boolean,
    preferredHandIndex?: number,
    useZone: "hand" | "tegamoto" = "hand",
): "negated" | "asked" | "none" {
    const card = getCard(cardId)
    const negate = findMagicNegateSource(state, casterPid, card, { forHandUse: handUseNegateKindOf(handUse), useZone, isFlash })
    if (!negate) return "none"
    if (state.interactiveTargets) {
        suspend(state, {
            pid: negate.pid,
            kind: "option",
            prompt: `${magicNegateSourceName(negate)}：${card.name}の効果を無効にしますか？`,
            candidates: [],
            options: magicNegateOptions(negate),
            optional: true,
            confirm: true,
            magicNegate: {
                casterPid,
                cardId,
                timing: isFlash ? "flash" : "main",
                targetInstanceId: undefined,
                source: magicNegateChoiceSource(negate),
                paidCost: false,
                triggers: { own: [], opponent: [] },
                useZone,
                handUse,
            },
            action: { type: "noop" },
            selfInstanceId: negate.from === "field" ? negate.inst.instanceId : null,
        })
        return "asked"
    }
    payMagicNegate(state, negate, card)
    if (handUse.kind === "change") {
        // カードは使用中で手札/手元に無い。無効化でトラッシュへ（Q7858）、入れ替えは起きない
        finishMagicUseOrDefer(state, handUse.magicUseId, { negated: true })
        if (handUse.passFlash) passFlashPriority(state, casterPid)
    } else {
        discardNegatedHandCard(state, casterPid, cardId, preferredHandIndex, useZone)
        if (handUse.kind === "shinsoku") passFlashPriority(state, casterPid)
        if (handUse.kind === "kourin" && handUse.passFlash) passFlashPriority(state, casterPid)
        if (handUse.kind === "handDiscardSelf" && handUse.passFlash) passFlashPriority(state, casterPid)
    }
    afterHandNegateSummon(state, negate)
    return "negated"
}

// F5253-38（BS53-072）：手札のコスト支払い無効化で支払い元選択（effectCostPay）が必要なら待ちを立てて true。
// 支払い完了後に finishHandPaySelfMagicNegateHandler が手札破棄と無効化の後処理を続ける
function tryAskHandPaySelfMagicNegate(
    state: GameState,
    found: MagicNegateFound,
    card: CardData,
    info: NonNullable<PendingChoice["magicNegate"]>,
): boolean {
    if (found.from !== "hand" || !("paySelfCost" in found.effect.cost)) return false
    const handCard = getCard(found.cardId)
    const selfCost = found.selfCost ?? effectiveCost(state, found.pid, handCard, true)
    return askCostPay(
        state,
        found.pid,
        selfCost,
        0,
        `${handCard.name}：コスト${String(selfCost)}を支払って${card.name}の効果を無効にしますか？`,
        found.cardId,
        {
            type: "finishHandPaySelfMagicNegate",
            pid: found.pid,
            cardId: found.cardId,
            handIndex: found.handIndex,
            effectId: found.effect.id,
            info,
        },
        {
            declineLabel: "無効にしない",
            decline: { magicNegateDecline: info },
        },
    )
}

function finishMagicNegateAfterPay(
    state: GameState,
    info: NonNullable<PendingChoice["magicNegate"]>,
    found: MagicNegateFound | undefined,
): void {
    const card = getCard(info.cardId)
    if (info.handUse !== undefined) {
        if (info.handUse.kind === "change") {
            finishMagicUseOrDefer(state, info.handUse.magicUseId, { negated: true })
            if (info.handUse.passFlash) passFlashPriority(state, info.casterPid)
            if (found) afterHandNegateSummon(state, found)
            return
        }
        discardNegatedHandCard(
            state,
            info.casterPid,
            info.cardId,
            info.handUse.kind === "shinsoku" ? info.handUse.handIndex : undefined,
            info.useZone ?? "hand",
        )
        if (info.handUse.kind === "shinsoku") passFlashPriority(state, info.casterPid)
        else if (info.handUse.kind === "kourin" && info.handUse.passFlash) passFlashPriority(state, info.casterPid)
        else if (info.handUse.kind === "handDiscardSelf" && info.handUse.passFlash) passFlashPriority(state, info.casterPid)
        else if (info.handUse.kind === "tegamotoLifeGuard") pushResumeHandLifeGuard(state, info.handUse)
        if (found) afterHandNegateSummon(state, found)
        return
    }
    if (info.accel !== undefined) {
        // Q6617：無効にされた【アクセル】は手元に置かれず、トラッシュに置かれる
        finishMagicUseOrDefer(state, info.accel.magicUseId)
        if (info.timing === "flash" && info.accel.passFlash) passFlashPriority(state, info.casterPid)
        if (found) afterHandNegateSummon(state, found)
        return
    }
    if (found) afterHandNegateSummon(state, found)
    if (state.pendingChoice !== null) {
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: info.casterPid,
                selfInstanceId: null,
                action: {
                    type: "resumeMagicAfterEffects",
                    cardId: info.cardId,
                    timing: info.timing,
                    paidCost: info.paidCost,
                    triggers: info.triggers,
                    ...(info.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    ...(info.soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                    ...(info.useZone === "hand" ? { fromHand: true as const } : {}),
                    ...(info.taxFrom !== undefined ? { taxFrom: info.taxFrom } : {}),
                    ...(info.hitCardId !== undefined ? { hitCardId: info.hitCardId } : {}),
                    ...(info.magicEntries !== undefined ? { magicEntries: info.magicEntries } : {}),
                },
            },
        ])
        return
    }
    runMagicUsedTriggers(state, info.casterPid, card, info.triggers, undefined, info.soulCoreTrashed, undefined, info.useZone === "hand")
}

// 支払い待ち（effectCostPay）でコストを払い終えた後に手札から破棄して相手マジックを無効にする（BS53-072）
export const finishHandPaySelfMagicNegateHandler: ActionHandler<"finishHandPaySelfMagicNegate"> = (ctx, action) => {
    const { state } = ctx
    const { pid, cardId, handIndex, effectId, info } = action
    const handCard = getCard(cardId)
    const effect = handCard.effects.find((e) => e.id === effectId && e.kind === "magicNegate")
    if (effect) noteCoverage(effect, "magicNegate")
    discardHandPaySelfNegateCard(state, pid, cardId, handIndex)
    log(state, `${handCard.name}を手札から破棄し、${getCard(info.cardId).name}の効果を無効にした。`)
    finishMagicNegateAfterPay(state, info, undefined)
}

// pendingChoice（無効化の確認）で「無効にする」が選ばれたときの後処理。
// GameEngine.doResolveChoice から呼ぶ
export function applyMagicNegateChoice(
    state: GameState,
    info: NonNullable<PendingChoice["magicNegate"]>,
    chosenOption?: string,
): void {
    const card = getCard(info.cardId)
    if (info.handUse !== undefined) {
        const found = findMagicNegateSource(state, info.casterPid, card, {
            forHandUse: handUseNegateKindOf(info.handUse),
            useZone: info.useZone ?? "hand",
            isFlash: info.timing === "flash",
            declinedNegateKeys: info.declinedNegateKeys,
        })
        const exhaustPayer = found ? chosenExhaustPayer(found, chosenOption) : null
        if (!found || !magicNegateMatchesSource(found, info.source) || exhaustPayer === null) {
            resumeHandUseAfterDecline(state, info.casterPid, info.cardId, info.handUse)
            return
        }
        if (tryAskHandPaySelfMagicNegate(state, found, card, info)) return
        payMagicNegate(state, found, card, exhaustPayer, chosenOption)
        finishMagicNegateAfterPay(state, info, found)
        return
    }
    if (info.accel !== undefined) {
        const found = findMagicNegateSource(state, info.casterPid, card, { forAccel: true, useZone: info.useZone, isFlash: info.timing === "flash", declinedNegateKeys: info.declinedNegateKeys })
        const exhaustPayer = found ? chosenExhaustPayer(found, chosenOption) : null
        if (!found || !magicNegateMatchesSource(found, info.source) || exhaustPayer === null) {
            resumeAccelEffect(state, info)
            return
        }
        if (tryAskHandPaySelfMagicNegate(state, found, card, info)) return
        payMagicNegate(state, found, card, exhaustPayer, chosenOption)
        finishMagicNegateAfterPay(state, info, found)
        return
    }
    if (info.source.from === "handKourin") {
        const found = findHandKourinMagicNegate(state, info.casterPid)
        const picked = found && chosenOption !== undefined ? found.candidates[parseInt(chosenOption, 10) - 1] : undefined
        if (!found || !picked || found.cardId !== info.source.cardId || !executeHandKourinMagicNegate(state, found, picked.instanceId, card)) {
            resolveMagicEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, info.triggers, info.hitCardId, info.isUse, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, info.soulCoreTrashed, info.taxFrom?.zone === "hand", info.taxFrom)
            return
        }
        if (state.pendingChoice !== null) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    actorPid: info.casterPid,
                    selfInstanceId: null,
                    action: {
                        type: "resumeMagicAfterEffects",
                        cardId: info.cardId,
                        timing: info.timing,
                        paidCost: info.paidCost,
                        triggers: info.triggers,
                        ...(info.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                        ...(info.soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                        ...(info.hitCardId !== undefined ? { hitCardId: info.hitCardId } : {}),
                        ...(info.magicEntries !== undefined ? { magicEntries: info.magicEntries } : {}),
                    },
                },
            ])
            return
        }
        runMagicUsedTriggers(state, info.casterPid, card, info.triggers, undefined, info.soulCoreTrashed, undefined, info.useZone === "hand")
        return
    }
    if (info.source.from === "hand") {
        const found = findHandAccelMagicNegate(state, info.casterPid, info.source)
        if (!found) {
            resolveMagicEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, info.triggers, info.hitCardId, info.isUse, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, info.soulCoreTrashed, info.taxFrom?.zone === "hand", info.taxFrom)
            return
        }
        executeHandAccelMagicNegate(state, found, card)
        runMagicUsedTriggers(state, info.casterPid, card, info.triggers, undefined, info.soulCoreTrashed, undefined, info.useZone === "hand")
        return
    }
    const found = findMagicNegateSource(state, info.casterPid, card, { useZone: info.useZone, isFlash: info.timing === "flash", declinedNegateKeys: info.declinedNegateKeys })
    const exhaustPayer = found ? chosenExhaustPayer(found, chosenOption) : null
    // 確認を出したあとに盤面が変わってコストを払えなくなった場合は、無効化せず通常どおり解決する
    if (!found || !magicNegateMatchesSource(found, info.source) || exhaustPayer === null) {
        resolveMagicEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, info.triggers, info.hitCardId, info.isUse, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, info.soulCoreTrashed, info.taxFrom?.zone === "hand", info.taxFrom)
        return
    }
    if (tryAskHandPaySelfMagicNegate(state, found, card, info)) return
    payMagicNegate(state, found, card, exhaustPayer, chosenOption)
    finishMagicNegateAfterPay(state, info, found)
}

// pendingChoice（無効化の確認）で「無効にしない」が選ばれたときの後処理。中断していた解決を続ける
export function declineMagicNegateChoice(
    state: GameState,
    info: NonNullable<PendingChoice["magicNegate"]>,
): void {
    // 無効化が2種類とも使える場面では、1つ目を断ったら次の候補を聞く（二重無効・聞かれなくなる事態を避ける）
    if (info.source.from === "field" || info.source.from === "handNegate") {
        const declinedKey =
            info.source.from === "field"
                ? `${info.source.instanceId}:${info.source.effectId}`
                : `hand:${info.source.handIndex}:${info.source.cardId}:${info.source.effectId}`
        const declined = [...(info.declinedNegateKeys ?? []), declinedKey]
        const card = getCard(info.cardId)
        const next = findMagicNegateSource(state, info.casterPid, card, {
            ...(info.handUse !== undefined
                ? { forHandUse: handUseNegateKindOf(info.handUse) }
                : info.accel !== undefined
                  ? { forAccel: true as const }
                  : {}),
            useZone: info.useZone,
            isFlash: info.timing === "flash",
            declinedNegateKeys: declined,
        })
        if (next) {
            suspend(state, {
                pid: next.pid,
                kind: "option",
                prompt: `${magicNegateSourceName(next)}：${card.name}の効果を無効にしますか？`,
                candidates: [],
                options: magicNegateOptions(next),
                optional: true,
                confirm: true,
                magicNegate: {
                    ...info,
                    source: magicNegateChoiceSource(next),
                    declinedNegateKeys: declined,
                },
                action: { type: "noop" },
                selfInstanceId: next.from === "field" ? next.inst.instanceId : null,
            })
            return
        }
    }
    if (info.handUse !== undefined) {
        resumeHandUseAfterDecline(state, info.casterPid, info.cardId, info.handUse)
        return
    }
    if (info.accel !== undefined) {
        resumeAccelEffect(state, info)
        return
    }
    resolveMagicEffects(state, info.casterPid, info.cardId, info.timing, info.targetInstanceId, info.paidCost, info.triggers, info.hitCardId, info.isUse, info.eventTargetInstanceId, info.paidWithSoulCore, info.magicEntries, info.soulCoreTrashed, info.taxFrom?.zone === "hand", info.taxFrom)
}
