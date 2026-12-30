// G47-4（BS47-030・BS47-032。Q7575）：
// 自分の指定名創界神ネクサスの【神技】でデッキからオープンされたカード自身の
// 「Nコスト支払って召喚できる」（openedBy ownGrandwalkerSkill + timing:"withSkillSummon"）を、
// 【神技】側の召喚対象指定と同時に宣言（予約）し、予約した全員分のコスト＋置くコアを合わせて検算したうえで
// まとめて同時召喚する。召喚時効果・《神託》は全員が場に出てから解決する。
import { noteCoverage } from "../../../shared/coverage"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import type { CardType, Color, EffectAction, EffectPay, GameState, MoveCardsSummonAction, PlayerId } from "../type"
import type { ActionCtx, ActionHandler } from "./actions/types"
import { matchesPick } from "./actions/revealAction"
import { getCard, resolveInOrder, summonMinCores, suspend } from "./GameState"
import { openedByGrandwalkerSkillEntries, type OpenedByGrandwalkerSkillEntry } from "./keywords/openedBy"
import { startSummonBatch } from "./summon"
import { summonPayPlan } from "./summonCores"
import { summonDenial } from "./summonGate"
import { summonExhaustedAfterMods } from "./keywords/keywordReveal"

type WithSkillSummonEntry = Extract<OpenedByGrandwalkerSkillEntry, { timing: "withSkillSummon" }>

interface ReservedCostItem {
    cardId: string
    pay: EffectPay | undefined
    sourceColors: readonly Color[]
}

function requiredCoresForOne(state: GameState, owner: PlayerId, item: ReservedCostItem): number {
    const card = getCard(item.cardId)
    const minCores = summonMinCores(state, owner, card)
    const voidToll = summonVoidToll(state, card, owner, undefined)
    if (!isEffectPayPaid(item.pay)) return minCores + voidToll
    const { cost } = resolveEffectPay(state, owner, card, item.pay, {
        fromHand: false,
        origin: "deck",
        effectSummon: true,
        effectSourceColors: item.sourceColors,
        summonSuppression: undefined,
    })
    return minCores + cost + voidToll
}

// 予約した全員分（コスト＋置くコア＋ボイド通行料）を合わせた支払い検算
function canPayCombined(state: GameState, owner: PlayerId, items: ReservedCostItem[]): boolean {
    let totalNeed = 0
    let totalMaintain = 0
    let totalToll = 0
    for (const item of items) {
        totalNeed += requiredCoresForOne(state, owner, item)
        totalMaintain += summonMinCores(state, owner, getCard(item.cardId))
        totalToll += summonVoidToll(state, getCard(item.cardId), owner, undefined)
    }
    return voidTollPayable(state, owner, totalToll) && summonPayPlan(state, owner, totalNeed, false, false, undefined, totalMaintain) !== null
}

function skillSourceColors(ctx: ActionCtx): readonly Color[] {
    if (ctx.srcColors !== undefined) return ctx.srcColors
    if (ctx.self !== null) return getCard(ctx.self.cardId).colors
    if (ctx.sourceCardId !== undefined) return getCard(ctx.sourceCardId).colors
    return []
}

function payLabel(pay: Exclude<EffectPay, "free">): string {
    if (typeof pay === "object" && "fixed" in pay) return `${pay.fixed}コスト支払って`
    return "コストを支払って"
}

function withSkillSummonEntryOf(cardId: string, gwName: string, ownerPid: PlayerId, zonePid: PlayerId): WithSkillSummonEntry | undefined {
    return openedByGrandwalkerSkillEntries(cardId, gwName, ownerPid, zonePid).find(
        (e): e is WithSkillSummonEntry => e.timing === "withSkillSummon",
    )
}

// moveRevealed から呼ばれる入口。公開ゾーンに【神技】同時召喚（withSkillSummon）の対象が1枚以上あるときだけ引き取る
export function tryGrandwalkerSkillOpenSummon(
    ctx: ActionCtx,
    action: MoveCardsSummonAction,
    zone: NonNullable<GameState["revealedCards"]>,
): boolean {
    const gwInfo = zone.openedByGrandwalkerSkill
    if (gwInfo === undefined || gwInfo.ownerPid !== ctx.owner || zone.pid !== ctx.owner) return false
    const hasWithSkill = zone.cardIds.some((id) => withSkillSummonEntryOf(id, gwInfo.name, gwInfo.ownerPid, zone.pid) !== undefined)
    if (!hasWithSkill) return false
    stepGrandwalkerSkillOpenSummon(ctx, {
        type: "grandwalkerSkillOpenSummon",
        skillAction: action,
        phase: "pickSkill",
        skillPicked: [],
        selfCursor: 0,
        selfPicked: [],
    })
    return true
}

function stepGrandwalkerSkillOpenSummon(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "grandwalkerSkillOpenSummon" }>,
): void {
    const { state, owner, self, sourceName } = ctx
    const zone = state.revealedCards
    const gwInfo = zone?.openedByGrandwalkerSkill
    if (!zone || !gwInfo) return

    const skillAction = action.skillAction
    const skillColors = skillSourceColors(ctx)
    const reservedItems = (skillPicked: number[], selfPicked: { index: number; pay: Exclude<EffectPay, "free"> }[]): ReservedCostItem[] => [
        ...skillPicked.map((i) => ({ cardId: zone.cardIds[i]!, pay: skillAction.pay, sourceColors: skillColors })),
        ...selfPicked.map((p) => ({ cardId: zone.cardIds[p.index]!, pay: p.pay, sourceColors: getCard(zone.cardIds[p.index]!).colors })),
    ]

    if (action.phase === "pickSkill") {
        const skillMax = skillAction.count === "all" ? zone.cardIds.length : typeof skillAction.count === "number" ? skillAction.count : 1
        let skillPicked = [...action.skillPicked]
        if (action.askingSkill === true) {
            if (ctx.chosenCardIndex !== undefined) {
                if (!skillPicked.includes(ctx.chosenCardIndex)) skillPicked.push(ctx.chosenCardIndex)
            } else {
                // スキップ（召喚しない／これで決定）→ 自身効果の宣言フェーズへ進む
                stepGrandwalkerSkillOpenSummon(
                    { ...ctx, chosenCardIndex: undefined, chosenOption: undefined },
                    { type: "grandwalkerSkillOpenSummon", skillAction, phase: "pickSelf", skillPicked, selfCursor: 0, selfPicked: [] },
                )
                return
            }
        }
        const findEligibleSkillIndices = (currentPicked: number[]): number[] => {
            if (currentPicked.length >= skillMax) return []
            const base = reservedItems(currentPicked, [])
            const result: number[] = []
            for (let i = 0; i < zone.cardIds.length; i++) {
                if (currentPicked.includes(i)) continue
                const cardId = zone.cardIds[i]!
                const t = getCard(cardId).type
                if (skillAction.dest === "summon" && t !== "spirit" && t !== "brave" && t !== "ultimate") continue
                if (skillAction.dest === "summonOrPlace" && t === "magic") continue
                if (skillAction.pick !== undefined && !matchesPick(cardId, skillAction.pick, undefined, ctx.sourceCardId, state, zone.pid, self, "revealed")) continue
                if (
                    (t === "spirit" || t === "brave" || t === "ultimate") &&
                    summonDenial(state, {
                        pid: owner,
                        cardId,
                        from: "revealed",
                        cause: "effect",
                        ...(isEffectPayPaid(skillAction.pay) ? { paid: true as const } : {}),
                        ...(skillAction.ignoreSummonCondition ? { ignoreCondition: true as const } : {}),
                    }) !== null
                ) {
                    continue
                }
                if (!canPayCombined(state, owner, [...base, { cardId, pay: skillAction.pay, sourceColors: skillColors }])) continue
                result.push(i)
            }
            return result
        }

        if (state.interactiveTargets) {
            const eligible = findEligibleSkillIndices(skillPicked)
            if (eligible.length > 0 && skillPicked.length < skillMax) {
                const optional = skillAction.optional === true || skillAction.upTo === true || skillPicked.length > 0
                suspend(state, {
                    pid: owner,
                    kind: "card",
                    cardZone: "reveal",
                    cardIndices: eligible,
                    prompt: `${sourceName}：召喚するカードを選んでください`,
                    candidates: [],
                    optional,
                    ...(optional ? { resolveOnSkip: true as const, skipLabel: skillPicked.length > 0 ? "これで決定" : "召喚しない" } : {}),
                    action: {
                        type: "grandwalkerSkillOpenSummon",
                        skillAction,
                        phase: "pickSkill",
                        skillPicked,
                        selfCursor: 0,
                        selfPicked: [],
                        askingSkill: true,
                    },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
        } else {
            while (skillPicked.length < skillMax) {
                const eligible = findEligibleSkillIndices(skillPicked)
                if (eligible.length === 0) break
                skillPicked.push(eligible[0]!)
            }
        }

        stepGrandwalkerSkillOpenSummon(
            { ...ctx, chosenCardIndex: undefined, chosenOption: undefined },
            { type: "grandwalkerSkillOpenSummon", skillAction, phase: "pickSelf", skillPicked, selfCursor: 0, selfPicked: [] },
        )
        return
    }

    // phase === "pickSelf"：【神技】の対象に選ばれなかったカードのうち、自身の効果で同時召喚できるものを1枚ずつ宣言する
    const selfPicked = [...action.selfPicked]
    let cursor = action.selfCursor
    if (action.askingSelf === true) {
        if (ctx.chosenOption === "召喚する") {
            const cardId = zone.cardIds[cursor]
            const entry = cardId !== undefined ? withSkillSummonEntryOf(cardId, gwInfo.name, gwInfo.ownerPid, zone.pid) : undefined
            if (entry !== undefined) selfPicked.push({ index: cursor, pay: entry.pay, effectId: entry.id })
        }
        cursor += 1
    }

    while (cursor < zone.cardIds.length) {
        const idx = cursor
        cursor += 1
        // 【神技】側で選んだカードはもう一度自分の効果の候補に出さない
        if (action.skillPicked.includes(idx)) continue
        const cardId = zone.cardIds[idx]!
        const entry = withSkillSummonEntryOf(cardId, gwInfo.name, gwInfo.ownerPid, zone.pid)
        if (entry === undefined) continue
        if (summonDenial(state, { pid: owner, cardId, from: "revealed", cause: "effect", paid: true }) !== null) continue
        const base = reservedItems(action.skillPicked, selfPicked)
        if (!canPayCombined(state, owner, [...base, { cardId, pay: entry.pay, sourceColors: getCard(cardId).colors }])) continue

        if (state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${getCard(cardId).name}：${payLabel(entry.pay)}召喚しますか？`,
                candidates: [],
                options: ["召喚する", "召喚しない"],
                optional: false,
                action: {
                    type: "grandwalkerSkillOpenSummon",
                    skillAction,
                    phase: "pickSelf",
                    skillPicked: action.skillPicked,
                    selfCursor: idx,
                    selfPicked,
                    askingSelf: true,
                },
                selfInstanceId: self ? self.instanceId : null,
                sourceCardId: cardId,
            })
            return
        }
        selfPicked.push({ index: idx, pay: entry.pay, effectId: entry.id })
    }

    // 全員の予約が確定。まとめて同時召喚する
    const summonJobs: { action: EffectAction; sourceCardId?: string; sourceColors?: Color[]; sourceType?: CardType }[] = []
    for (const idx of action.skillPicked) {
        const cardId = zone.cardIds[idx]!
        summonJobs.push({
            action: {
                type: "revealApplyOne",
                cardId,
                srcPid: zone.pid,
                fromRevealed: true,
                dest: skillAction.dest === "summonOrPlace" ? "summonOrPlace" : "summon",
                ...(skillAction.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
                ...(skillAction.noSummonEffects ? { noSummonEffects: true as const } : {}),
                ...(skillAction.skipOnSummon ? { skipOnSummon: true as const } : {}),
                // 【神技】側の召喚では、元のアクションの skipOracle（《神託》不発）を引き継ぐ
                ...(skillAction.skipOracle ? { skipOracle: true as const } : {}),
                ...(summonExhaustedAfterMods(state, owner, self, skillAction.summonedBy, skillAction.exhausted) ? { exhausted: true as const } : {}),
                ...(isEffectPayPaid(skillAction.pay) ? { pay: skillAction.pay } : {}),
                ...(skillAction.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
            },
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
            ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
        })
    }
    for (const item of selfPicked) {
        const cardId = zone.cardIds[item.index]!
        const card = getCard(cardId)
        const entry = card.effects.find((e) => e.id === item.effectId)
        if (entry) noteCoverage(entry, "openedBy")
        // 自身の効果による召喚は「この効果で《神託》は発揮されない」の対象外のため skipOracle を付けない
        summonJobs.push({
            action: {
                type: "revealApplyOne",
                cardId,
                srcPid: zone.pid,
                fromRevealed: true,
                dest: "summon",
                pay: item.pay,
            },
            sourceCardId: cardId,
            sourceColors: [...card.colors],
            sourceType: card.type,
        })
    }

    if (summonJobs.length === 0) return
    const together = summonJobs.length >= 2
    if (together) startSummonBatch(state)
    if (together) summonJobs.push({ action: { type: "summonBatchFlush" } })
    resolveInOrder(state, summonJobs, {
        resolve: (job) =>
            ctx.resolve(job.action, {
                ...(job.sourceCardId !== undefined ? { sourceCardId: job.sourceCardId } : {}),
                ...(job.sourceColors !== undefined ? { sourceColors: job.sourceColors } : {}),
                ...(job.sourceType !== undefined ? { sourceType: job.sourceType } : {}),
            }),
        frame: (job) => ({
            kind: "action" as const,
            selfInstanceId: self ? self.instanceId : null,
            actorPid: owner,
            action: job.action,
            ...(job.sourceCardId !== undefined ? { sourceCardId: job.sourceCardId } : {}),
            ...(job.sourceColors !== undefined ? { sourceColors: job.sourceColors } : {}),
            ...(job.sourceType !== undefined ? { sourceType: job.sourceType } : {}),
        }),
    })
}

export const grandwalkerSkillOpenSummonHandler: ActionHandler<"grandwalkerSkillOpenSummon"> = (ctx, action) => {
    stepGrandwalkerSkillOpenSummon(ctx, action)
}
