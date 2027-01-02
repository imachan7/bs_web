// 【フレンド】/【増食】/【共鳴】/【共鳴砲】でオープンされたカード自身の節（openedBy）と、オープン中のコストの扱い
// （keywordRevealCostAs）の判定（docs/design/TWELVE_GODS.md §4.2 A・B。#1563）。
// 判定する場所は revealOpen が keyword つきのエントリから呼ばれたとき（immediate）と、
// キーワードの召喚の選択（moveCards summonedBy が keyword と一致するとき。option・costAs）だけ。
// どのキーワードで開いたかは action（revealOpen.keyword / moveCards.summonedBy）で運ぶ
import { noteCoverage } from "../../../../shared/coverage"
import { zoneCardCostAs } from "../../../../shared/cost"
import { KEYWORD_REGISTRY } from "../../../../shared/keywords"
import { checkAuraCondition } from "../../../../shared/rules/bp"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { coreRemovalAllowed } from "../../../../shared/rules/coreGate"
import { soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { entryActive } from "../../../../shared/rules/effectStop"
import { battlers, cardHasTeam, effectSources, instTeams } from "../../../../shared/rules/level"
import type { CardInstance, EffectAction, EffectDef, GameState, Keyword, MoveCardsSummonAction, PlayerId } from "../../type"
import type { ActionCtx } from "../actions/types"
import { currentLevel, getCard, log, pushSameEffectContinuation, resolveInOrder, summonMinCores, suspend } from "../GameState"
import { costPayPlan, notifyHandGained, payAutoPlan, requestChoice, resolveAction } from "../EffectModules"
import { canPayRewrittenSoulCoreCost, selfSoulCoreToTrashRewriteOption, type SelfSoulCoreToTrashRewriteOption } from "../../../../shared/rules/soulCorePayRewrite"
import { placeDenial, summonDenial } from "../summonGate"
import { handGainDenial, recordEffectHandGain } from "../handGate"
import { checkNexusDeplete } from "../nexusVanish"
import { moveSoulCoreAllowed, soulCoreOnInstance } from "../soulCore"
import { resolveEffectPay } from "../../../../shared/rules/effectPay"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { braveCombineCandidates } from "../../../../shared/summon"
import { summonPayPlan } from "../summonCores"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { checkExhaustOnCoreChange } from "../state/exhaust"
import { matchesDeckEffectSource, type DeckEffectSourceInfo } from "../deckSourceMatch"
import { isOnceNameUsed, markOnceNameUsed } from "../oncePerTurn"
import { recordRevealedAddedToHand } from "../record"

// オープン召喚の選択（moveCards from:"revealed"）に、オープンされたカード自身の
// option 節を同じ場面の選択肢として足すキーワード。どのキーワードかは summonedBy で運ぶ。
// 【共鳴】/【共鳴砲】は召喚だけでなく配置もできる（dest:"summonOrPlace"。F5558-16）
export type OpenSummonKeyword = "friend" | "zoushoku" | "kyomei" | "kyomeihou"

export function openSummonKeyword(summonedBy: string | undefined): OpenSummonKeyword | undefined {
    switch (summonedBy) {
        case "friend":
        case "zoushoku":
        case "kyomei":
        case "kyomeihou":
            return summonedBy
        default:
            return undefined
    }
}

export type OpenedByEntry = Extract<EffectDef, { kind: "openedBy" }>
export type OpenedByKeywordEntry = Extract<OpenedByEntry, { keyword: Keyword }>
export type OpenedByKeywordLabelEntry = Extract<OpenedByEntry, { keywordLabelContains: string }>
export type OpenedBySourceEntry = Extract<OpenedByEntry, { sourceName: string }>
export type OpenedByAnyDeckOpenEntry = Extract<OpenedByEntry, { by: "anyDeckOpen" }>
export type OpenedBySourceDeckOpenActionEntry = Extract<OpenedByEntry, { by: "sourceDeckOpen"; action: EffectAction }>
export type OpenedByGrandwalkerSkillEntry = Extract<OpenedByEntry, { ownGrandwalkerSkill: string }>

// キーワードを発揮した側の材料。ownerPid＝キーワードの持ち主、zonePid＝オープンしたカードの持ち主、
// source＝発揮したスピリット（sameTeam・sourceOnly の判定に使う。無ければその条件は不成立に倒す）
export interface KeywordRevealContext {
    ownerPid: PlayerId
    zonePid: PlayerId
    source: CardInstance | null
}

function openedByMatches(state: GameState, entry: OpenedByKeywordEntry, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): boolean {
    if (entry.keyword !== keyword) return false
    if (entry.ownKeywordOnly === true && ctx.ownerPid !== ctx.zonePid) return false
    if (entry.sameTeam === true) {
        if (ctx.source === null) return false
        const teams = instTeams(state, ctx.ownerPid, ctx.source)
        if (!teams.some((t) => cardHasTeam(getCard(cardId), t))) return false
    }
    return true
}

// オープンしたカードが持つ openedBy のうち、このキーワード・持ち主・チームの条件を満たすもの
export function openedByEntries(state: GameState, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): OpenedByKeywordEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedByKeywordEntry => e.kind === "openedBy" && "keyword" in e && openedByMatches(state, e, cardId, keyword, ctx),
    )
}

// オープンしたカードが持つ openedBy のうち、発生源のカード名（namesAs を含む）・持ち主の条件を満たすもの（BS38-002・006。Q6095・Q6105）
export function openedBySourceEntries(cardId: string, sourceNames: readonly string[], ctx: KeywordRevealContext): OpenedBySourceEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedBySourceEntry =>
            e.kind === "openedBy" &&
            "sourceName" in e &&
            sourceNames.includes(e.sourceName) &&
            (e.ownSourceOnly !== true || ctx.ownerPid === ctx.zonePid),
    )
}

// オープンしたカードが持つ openedBy のうち、キーワード効果名に指定語を含むもの（BS40-005。Q6362）
export function openedByKeywordLabelEntries(cardId: string, keyword: Keyword): OpenedByKeywordLabelEntry[] {
    const label = KEYWORD_REGISTRY[keyword].label
    return getCard(cardId).effects.filter(
        (e): e is OpenedByKeywordLabelEntry =>
            e.kind === "openedBy" && "keywordLabelContains" in e && label.includes(e.keywordLabelContains),
    )
}

// オープンしたカードが持つ openedBy のうち、お互いのどの効果でデッキからオープンされたときでも反応するもの（F-SD2。SD40-004・SD40-X03。Q16887・Q16906）
export function openedByAnyDeckOpenEntries(cardId: string): OpenedByAnyDeckOpenEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedByAnyDeckOpenEntry => e.kind === "openedBy" && "by" in e && e.by === "anyDeckOpen",
    )
}

// 自分の指定名創界神ネクサスの【神技】でデッキからオープンされたカード自身の節（G47-4。BS47-030/032）
export function openedByGrandwalkerSkillEntries(cardId: string, gwName: string, ownerPid: PlayerId, zonePid: PlayerId): OpenedByGrandwalkerSkillEntry[] {
    if (ownerPid !== zonePid) return []
    return getCard(cardId).effects.filter(
        (e): e is OpenedByGrandwalkerSkillEntry => e.kind === "openedBy" && "ownGrandwalkerSkill" in e && e.ownGrandwalkerSkill === gwName,
    )
}

// FW1-6（BS48-065・BS47-034）：発生源絞り込みでデッキからオープンされたとき、カードを動かさずアクションだけを実行する節
export function openedBySourceDeckOpenActionEntries(
    state: GameState,
    cardId: string,
    zonePid: PlayerId,
    source: DeckEffectSourceInfo | undefined,
): OpenedBySourceDeckOpenActionEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedBySourceDeckOpenActionEntry =>
            e.kind === "openedBy" &&
            "by" in e &&
            e.by === "sourceDeckOpen" &&
            "action" in e &&
            e.action !== undefined &&
            matchesDeckEffectSource(state, zonePid, e.source, source),
    )
}

export type OpenerOpenedImmediateEntry = Extract<EffectDef, { kind: "openerOpenedImmediate" }>

// F5558-17（SD58-011-3。Q17309・Q17310）：オープンした側のスピリット自身が、自分の keyword の
// オープンで pick に合うカードを開いたときの節。合うカードが複数枚でも節ごとに1回だけ返す
export function openerOpenedImmediateEntries(
    state: GameState,
    ownerPid: PlayerId,
    self: CardInstance | null,
    keyword: Keyword,
    revealed: string[],
): OpenerOpenedImmediateEntry[] {
    if (self === null) return []
    const level = currentLevel(self).level
    return getCard(self.cardId).effects.filter(
        (e): e is OpenerOpenedImmediateEntry =>
            e.kind === "openerOpenedImmediate" &&
            e.keyword === keyword &&
            entryActive(state, ownerPid, self, e, level) &&
            revealed.some((cardId) => matchesPick(cardId, e.pick, undefined, self.cardId, state, ownerPid, "other")),
    )
}

// F23（BS40-005。Q6362・Q6363）：効果名に指定語を含むキーワード効果でオープンされたカードの
// 「オープンされたとき」の効果を、ライフ減少と同時（lifeCrush 解決時。ライフが減らない場合も
// moveCards で公開ゾーンが片付く前）に解決する。選択待ちを立てたとき true を返す
export function resolveOpenedWithLifeCrush(ctx: ActionCtx): boolean {
    const { state } = ctx
    const zone = state.revealedCards
    if (!zone || zone.openedKeyword === undefined || zone.withLifeCrushDone === true) return false
    zone.withLifeCrushDone = true
    const keyword = zone.openedKeyword
    const actions: { cardId: string; action: EffectAction }[] = []
    for (const cardId of zone.cardIds) {
        for (const entry of openedByKeywordLabelEntries(cardId, keyword)) {
            if (entry.timing !== "withLifeCrush") continue
            noteCoverage(entry, "openedBy")
            actions.push({ cardId, action: entry.action })
        }
    }
    if (actions.length === 0) return false
    resolveInOrder(state, actions, {
        resolve: (item) => {
            const card = getCard(item.cardId)
            ctx.resolve(item.action, {
                self: null,
                sourceColors: card.colors,
                sourceType: card.type,
            })
        },
        frame: (item) => {
            const card = getCard(item.cardId)
            return {
                kind: "action" as const,
                selfInstanceId: null,
                actorPid: zone.pid,
                action: item.action,
                sourceColors: card.colors,
                sourceType: card.type,
            }
        },
    })
    return state.pendingChoice !== null
}

// キーワードの条件（cost・costIn）の判定でだけ使う「扱うコスト」。無ければ undefined（印刷コストで判定する）。
// A（openedBy timing:"costAs"＝カード自身の節）と B（keywordRevealCostAs＝フィールドの継続効果）を
// 同じ関数で読む（判定を2か所に書かない）
export function keywordRevealCost(state: GameState, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): number | number[] | undefined {
    for (const entry of openedByEntries(state, cardId, keyword, ctx)) {
        if (entry.timing !== "costAs") continue
        noteCoverage(entry, "openedBy")
        return entry.alsoOriginalCost === true ? [entry.cost, getCard(cardId).cost] : entry.cost
    }
    for (const source of effectSources(state, ctx.ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "keywordRevealCostAs" || effect.keyword !== keyword) continue
            if (effect.sourceOnly === true && ctx.source?.instanceId !== source.instanceId) continue
            if (!entryActive(state, ctx.ownerPid, source, effect, level)) continue
            if (!matchesPick(cardId, effect.pick, undefined, source.cardId, state, ctx.zonePid)) continue
            noteCoverage(effect, "keywordRevealCostAs")
            return effect.cost
        }
    }
    // C16A-13（CB16-025-1）：デッキからオープンされている間だけのコスト扱い（costMod zones:["revealed"]）も同じ判定で読む
    return zoneCardCostAs(state, ctx.zonePid, getCard(cardId), "revealed")
}

// F31-4：発生源自身の【フレンド】のコスト条件の差し替え（BSC31-019-2）。
// moveCards の候補判定（candidatesForAsk・moveRevealed）が同じ関数で pick を差し替えて読む
export function friendCostOverridePick(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance | null,
    pick: import("../../type").CardPick | undefined,
): import("../../type").CardPick | undefined {
    if (source === null || pick?.costIn === undefined) return pick
    const level = currentLevel(source).level
    for (const effect of getCard(source.cardId).effects) {
        if (effect.kind !== "friendCostOverride") continue
        if (!entryActive(state, ownerPid, source, effect, level)) continue
        noteCoverage(effect, "friendCostOverride")
        return { ...pick, costIn: effect.costIn }
    }
    return pick
}

type KeywordRevealCostModEntry = Extract<EffectDef, { kind: "keywordRevealCostMod" }>

export interface KeywordRevealCostModResult {
    suspended: boolean
    action: MoveCardsSummonAction
    consumedOption: boolean
}

// N1（BSC28-051-3。Q23629・Q23630）：自分の【フレンド】等でオープンされたカードのコストを、
// 召喚判定の前に任意で自身の[ソウルコア]をトラッシュへ置くことで deltas（+1/-1 等）変更する。
// 既存の keywordRevealCostAs の近くに置き、オープン→召喚判定の間（moveCards）の1か所だけで呼ぶ
export function resolveKeywordRevealCostMod(
    ctx: ActionCtx,
    action: MoveCardsSummonAction,
    zone: { pid: PlayerId; cardIds: string[] },
    keyword: Keyword,
    revealCtx: KeywordRevealContext,
): KeywordRevealCostModResult {
    const { state } = ctx
    if (action.revealCostModDone === true) return { suspended: false, action, consumedOption: false }
    const { revealCostModAsking: asking, ...baseAction } = action
    const finish = (next: MoveCardsSummonAction, consumedOption: boolean): KeywordRevealCostModResult => ({
        suspended: false,
        action: { ...next, revealCostModDone: true },
        consumedOption,
    })
    if (revealCtx.ownerPid !== revealCtx.zonePid) {
        return asking === true ? finish(baseAction, true) : { suspended: false, action, consumedOption: false }
    }
    const player = state.players[revealCtx.ownerPid]
    // ソウルコアは1個のみのため、自身のソウルコアを払える発生源は最大1つ（書き換え効果があるスピリットも含む）
    let found: { source: CardInstance; effect: KeywordRevealCostModEntry; soulPayable: boolean; rewrite: SelfSoulCoreToTrashRewriteOption | null } | undefined
    for (const source of effectSources(state, revealCtx.ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "keywordRevealCostMod" || effect.keyword !== keyword) continue
            if (!entryActive(state, revealCtx.ownerPid, source, effect, level)) continue
            if (effect.cost !== "selfSoulCoreToTrash") continue
            const soulPayable =
                !soulCoreToTrashBlocked(state, revealCtx.ownerPid) &&
                soulCoreOnInstance(player, source.instanceId) &&
                moveSoulCoreAllowed(player.soulCore, "self", "trash", source.instanceId) &&
                !(
                    battlers(player).some((s) => s.instanceId === source.instanceId) &&
                    coreRemovalAllowed(state, {
                        ownerPid: revealCtx.ownerPid,
                        target: source,
                        amount: 1,
                        cause: "cost",
                        actorPid: revealCtx.ownerPid,
                        soulMode: "soulOnly",
                    }) < 1
                )
            const rewriteOpt = selfSoulCoreToTrashRewriteOption(state, revealCtx.ownerPid, source)
            const costPayable = rewriteOpt !== null && canPayRewrittenSoulCoreCost(state, revealCtx.ownerPid, rewriteOpt.payCost)
            if (!soulPayable && !costPayable) continue
            found = { source, effect, soulPayable, rewrite: costPayable ? rewriteOpt : null }
            break
        }
        if (found !== undefined) break
    }
    if (found === undefined) {
        return asking === true ? finish(baseAction, true) : { suspended: false, action, consumedOption: false }
    }
    const { source, effect, soulPayable, rewrite } = found
    const matching = zone.cardIds
        .map((cardId, index) => ({ cardId, index }))
        .filter((x) => matchesPick(x.cardId, effect.pick, undefined, source.cardId, state, revealCtx.zonePid))
    if (matching.length === 0) {
        return asking === true ? finish(baseAction, true) : { suspended: false, action, consumedOption: false }
    }
    type CostModChoice = { label: string; index: number; cardId: string; delta: number; payVia: "soulCore" | "cost" }
    const choices: CostModChoice[] = []
    for (const m of matching) {
        const cardName = getCard(m.cardId).name
        for (const delta of effect.deltas) {
            const sign = delta >= 0 ? `+${delta}` : `${delta}`
            if (soulPayable) {
                const suffix = rewrite !== null ? "（[ソウルコア]）" : ""
                choices.push({ label: `${cardName}のコストを${sign}する${suffix}`, index: m.index, cardId: m.cardId, delta, payVia: "soulCore" })
            }
            if (rewrite !== null) {
                const suffix = soulPayable ? `（${rewrite.payCost}コスト）` : ""
                choices.push({ label: `${cardName}のコストを${sign}する${suffix}`, index: m.index, cardId: m.cardId, delta, payVia: "cost" })
            }
        }
    }
    const seen = new Map<string, number>()
    for (const choice of choices) {
        const n = (seen.get(choice.label) ?? 0) + 1
        seen.set(choice.label, n)
        if (n >= 2) choice.label = `${choice.label}（${n}）`
    }
    const applyChoice = (choice: CostModChoice): Record<number, number> | undefined => {
        if (choice.payVia === "cost" && rewrite !== null) {
            noteCoverage(rewrite.effect, "selfSoulCoreToTrashRewrite")
            const plan = costPayPlan(state, revealCtx.ownerPid, rewrite.payCost, undefined, false)
            if (plan !== null) payAutoPlan(state, revealCtx.ownerPid, rewrite.payCost, 0, plan)
            noteCoverage(effect, "keywordRevealCostMod")
            const sign = choice.delta >= 0 ? `+${choice.delta}` : `${choice.delta}`
            log(state, `${getCard(rewrite.source.cardId).name}の効果で、${getCard(source.cardId).name}は${rewrite.payCost}コストを支払い、${getCard(choice.cardId).name}のコストを${sign}した。`)
            return { ...(baseAction.revealCostDeltas ?? {}), [choice.index]: choice.delta }
        }
        const moved = moveSoulCoreWithTrigger(
            state,
            revealCtx.ownerPid,
            { zone: "trash" },
            { by: "effect", effectPid: revealCtx.ownerPid, effectType: getCard(source.cardId).type, effectInstanceId: source.instanceId },
            source,
        )
        if (!moved) return undefined
        ctx.notifySoulCoreTrashed?.(revealCtx.ownerPid)
        noteCoverage(effect, "keywordRevealCostMod")
        const sign = choice.delta >= 0 ? `+${choice.delta}` : `${choice.delta}`
        log(state, `${getCard(source.cardId).name}：[ソウルコア]をトラッシュに置き、${getCard(choice.cardId).name}のコストを${sign}した。`)
        // Q23630：ソウルコアをトラッシュに置いて Lv1 に下がってもコスト変更は有効
        checkExhaustOnCoreChange(state, revealCtx.ownerPid, source, { viaEffect: true, isRemoval: true })
        checkNexusDeplete(state, revealCtx.ownerPid, source, revealCtx.ownerPid)
        return { ...(baseAction.revealCostDeltas ?? {}), [choice.index]: choice.delta }
    }
    if (asking === true) {
        if (ctx.chosenOption === undefined) return finish(baseAction, true)
        const picked = choices.find((c) => c.label === ctx.chosenOption)
        if (picked === undefined) {
            log(state, `${getCard(source.cardId).name}：コスト変更の選択を再現できなかった。`)
            return finish(baseAction, true)
        }
        const deltas = applyChoice(picked)
        return finish({ ...baseAction, ...(deltas !== undefined ? { revealCostDeltas: deltas } : {}) }, true)
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid: revealCtx.ownerPid,
            kind: "option",
            prompt: `${getCard(source.cardId).name}：[ソウルコア]をトラッシュに置いて、オープンしたカードのコストを変更しますか？`,
            candidates: [],
            options: choices.map((c) => c.label),
            optionCards: choices.map((c) => ({ cardId: c.cardId, zone: "reveal" as const, note: `コスト${c.delta >= 0 ? "+" : ""}${c.delta}` })),
            optional: true,
            resolveOnSkip: true,
            action: { ...baseAction, revealCostModAsking: true },
            selfInstanceId: revealCtx.source ? revealCtx.source.instanceId : null,
        })
        return { suspended: true, action, consumedOption: false }
    }
    // 非対話（AI・自動テスト）：そのままでは条件に合わないカードが変更で合うようになるときだけ払う
    const effectivePick = keyword === "friend" ? friendCostOverridePick(state, revealCtx.ownerPid, revealCtx.source, action.pick) : action.pick
    const helpful = choices.find((c) => {
        const base = keywordRevealCost(state, c.cardId, keyword, revealCtx) ?? getCard(c.cardId).cost
        if (matchesPick(c.cardId, effectivePick, base, ctx.sourceCardId, state, zone.pid)) return false
        const shifted = Array.isArray(base) ? base.map((n) => Math.max(0, n + c.delta)) : Math.max(0, base + c.delta)
        return matchesPick(c.cardId, effectivePick, shifted, ctx.sourceCardId, state, zone.pid)
    })
    if (helpful !== undefined) {
        const deltas = applyChoice(helpful)
        return finish({ ...baseAction, ...(deltas !== undefined ? { revealCostDeltas: deltas } : {}) }, false)
    }
    return finish(baseAction, false)
}

export type AddOpenedToHandAction = Extract<EffectAction, { type: "addOpenedToHand" }>
export type AnyDeckOpenItem = AddOpenedToHandAction["items"][number]

// デッキからオープンされたカードの「手札に加えられる」任意効果（SD40-004・SD40-X03。Q16887・Q16906）と
// 「コストを支払わずに配置できる」任意効果（BS43-083）の判定・確認・移動を1か所にまとめた共通関数。
// revealOpen / openBothCompareCost / openBothSummon はここを呼ぶだけ。
// 手札を増やせない／配置できない間は聞かずにオープンされたまま残し、元の効果の続きへ進む。
export function deckOpenSourceFromCtx(ctx: ActionCtx): DeckEffectSourceInfo {
    const { owner, self, srcColors, srcType, srcExtraTypes, sourceCardId, fromGrandwalkerSkill } = ctx
    return {
        actorPid: owner,
        instance: self,
        ...(sourceCardId !== undefined ? { cardId: sourceCardId } : self !== null ? { cardId: self.cardId } : {}),
        ...(srcColors !== undefined ? { colors: srcColors } : {}),
        ...(srcType !== undefined ? { type: srcType } : {}),
        ...(srcExtraTypes !== undefined ? { extraTypes: srcExtraTypes } : {}),
        ...(fromGrandwalkerSkill !== undefined ? { grandwalkerSkillName: fromGrandwalkerSkill } : {}),
    }
}

export function offerAnyDeckOpenToHand(
    ctx: ActionCtx,
    opened: { pid: PlayerId; cardId: string }[],
    after?: AddOpenedToHandAction["after"],
): { suspended: boolean; added: { pid: PlayerId; cardId: string }[] } {
    const items = anyDeckOpenItems(ctx.state, opened, deckOpenSourceFromCtx(ctx))
    if (items.length === 0) return { suspended: false, added: [] }
    return stepAnyDeckOpenToHand(ctx, { type: "addOpenedToHand", items, cursor: 0, ...(after !== undefined ? { after } : {}) })
}

function anyDeckOpenPlaceAvailable(state: GameState, pid: PlayerId, cardId: string, placePayFixed?: number): boolean {
    const card = getCard(cardId)
    const isPaid = placePayFixed !== undefined
    if (card.type !== "nexus" || placeDenial(cardId, isPaid) !== null) return false
    const maintain = summonMinCores(state, pid, card)
    const toll = summonVoidToll(state, card, pid, undefined)
    if (!voidTollPayable(state, pid, toll)) return false
    if (!isPaid) return state.players[pid].reserve >= maintain + toll
    const { cost } = resolveEffectPay(state, pid, card, { fixed: placePayFixed }, { fromHand: false, origin: "deck", effectSummon: false, summonSuppression: undefined })
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + maintain + toll, false, false, undefined, maintain) !== null
}

function anyDeckOpenSummonAvailable(state: GameState, pid: PlayerId, cardId: string, summonPay: "free" | "cost" | { fixed: number }): boolean {
    const card = getCard(cardId)
    if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") return false
    if (summonDenial(state, { pid, cardId, from: "revealed", cause: "effect", ...(summonPay !== "free" ? { paid: true as const } : {}) }) !== null) return false
    const suppCtx = suppressionContextFromEffect(pid, true, card, undefined, state.currentEffectSource)
    const { cost } = resolveEffectPay(state, pid, card, summonPay, {
        fromHand: false,
        origin: "deck",
        effectSummon: true,
        effectSourceColors: card.colors,
        summonSuppression: suppCtx,
    })
    const maintain = card.type === "brave" && braveCombineCandidates(state, pid, cardId).length > 0 ? 0 : summonMinCores(state, pid, card)
    const toll = summonVoidToll(state, card, pid, suppCtx)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + maintain + toll) !== null
}

function summonOptionLabel(pay: "free" | "cost" | { fixed: number }): string {
    return pay === "free" ? "コストを支払わずに召喚する" : pay === "cost" ? "コストを支払って召喚する" : `${pay.fixed}コスト支払って召喚する`
}

// いまその行き先へ移せるか（手札＝手札を増やせるか、配置＝無償/固定コスト配置の禁止と維持コア、召喚＝召喚禁止とコスト・維持コア）
function anyDeckOpenDestAvailable(state: GameState, item: AnyDeckOpenItem): boolean {
    if (Array.isArray(item.dest)) {
        return handGainDenial(state, { pid: item.pid, from: "deck", cause: "effect" }) === null || anyDeckOpenPlaceAvailable(state, item.pid, item.cardId, item.placePayFixed)
    }
    if (item.dest === "hand") return handGainDenial(state, { pid: item.pid, from: "deck", cause: "effect" }) === null
    if (item.dest === "placeNexus") return anyDeckOpenPlaceAvailable(state, item.pid, item.cardId, item.placePayFixed)
    if (item.dest === "tegamoto" || item.dest === "fieldMagic") return true
    if (item.dest === "summon") {
        if (item.summonPay === undefined) throw new Error(`anyDeckOpenDestAvailable: dest:"summon" に summonPay が無い (${item.cardId})`)
        return anyDeckOpenSummonAvailable(state, item.pid, item.cardId, item.summonPay)
    }
    throw new Error(`anyDeckOpenDestAvailable: 想定外の dest (${String(item.dest)})`)
}

// オープンしたカードのうち、この節を持ち、いま行き先へ移せるものだけ。addOpenedToHand の items は必ずこれで作る
// （絞らずに渡すと、オープンしたカードが全部手札に入る）
export function anyDeckOpenItems(
    state: GameState,
    opened: { pid: PlayerId; cardId: string }[],
    source?: DeckEffectSourceInfo,
): AnyDeckOpenItem[] {
    const items: AnyDeckOpenItem[] = []
    // F5558-18「この効果は重複しない」：同じオープンで同名の節が複数枚に当たっても、聞くのは1枚だけ
    const uniqueSeen = new Set<string>()
    for (const item of opened) {
        const entry = getCard(item.cardId).effects.find(
            (e): e is Extract<OpenedByEntry, { by: "anyDeckOpen" }> | Exclude<Extract<OpenedByEntry, { by: "sourceDeckOpen" }>, { action: EffectAction }> =>
                e.kind === "openedBy" &&
                (("by" in e && e.by === "anyDeckOpen") ||
                    ("by" in e && e.by === "sourceDeckOpen" && "dest" in e && e.dest !== undefined && matchesDeckEffectSource(state, item.pid, e.source, source))),
        )
        if (entry === undefined) continue
        if (entry.by === "anyDeckOpen" && entry.condition !== undefined && !checkAuraCondition(state, item.pid, entry.condition)) continue
        if (entry.by === "sourceDeckOpen") {
            // Q8071：手札枚数の上限はオープンされた時点で判定する
            if (entry.handAtMost !== undefined && state.players[item.pid].hand.length > entry.handAtMost) continue
            if (entry.oncePerTurnByName === true && isOnceNameUsed(state, item.pid, item.cardId, entry.id)) continue
        }
        if (entry.by === "sourceDeckOpen" && "uniquePerOpen" in entry && entry.uniquePerOpen === true) {
            const key = `${item.pid}:${entry.id}`
            if (uniqueSeen.has(key)) continue
            uniqueSeen.add(key)
        }
        const withDest: AnyDeckOpenItem = {
            ...item,
            dest: entry.dest,
            ...("placePay" in entry && entry.placePay !== undefined ? { placePayFixed: entry.placePay.fixed } : {}),
            ...(entry.dest === "summon" ? { summonPay: entry.pay } : {}),
            ...(entry.dest === "summon" && "exhausted" in entry && entry.exhausted === true ? { summonExhausted: true as const } : {}),
            ...(entry.by === "sourceDeckOpen" && entry.oncePerTurnByName === true ? { oncePerTurnByName: true as const } : {}),
            effectId: entry.id,
        }
        if (anyDeckOpenDestAvailable(state, withDest)) items.push(withDest)
    }
    return items
}

export function stepAnyDeckOpenToHand(
    ctx: ActionCtx,
    action: AddOpenedToHandAction,
): { suspended: boolean; added: { pid: PlayerId; cardId: string }[] } {
    const { state, owner, self, chosenOption } = ctx
    const added = [...(action.added ?? [])]
    const zone = state.revealedCards
    const isFromRevealed = action.after === undefined

    const moveOne = (item: AnyDeckOpenItem, chosenDest?: "hand" | "placeNexus" | "tegamoto" | "fieldMagic" | "summon"): { moved: boolean; pendingThen?: { pid: PlayerId; cardId: string; action: EffectAction } } => {
        const dest: "hand" | "placeNexus" | "tegamoto" | "fieldMagic" | "summon" = chosenDest ?? (Array.isArray(item.dest) ? "hand" : item.dest)
        const ok =
            dest === "hand"
                ? handGainDenial(state, { pid: item.pid, from: "deck", cause: "effect" }) === null
                : dest === "placeNexus"
                  ? anyDeckOpenPlaceAvailable(state, item.pid, item.cardId, item.placePayFixed)
                  : dest === "tegamoto" || dest === "fieldMagic"
                    ? true
                    : dest === "summon"
                      ? item.summonPay !== undefined && anyDeckOpenSummonAvailable(state, item.pid, item.cardId, item.summonPay)
                      : (() => {
                            throw new Error(`stepAnyDeckOpenToHand: 想定外の dest (${String(dest)})`)
                        })()
        if (!ok) {
            log(state, `${getCard(item.cardId).name}：${dest === "hand" ? "手札を増やせない" : dest === "placeNexus" ? "配置できない" : "召喚できない"}ため、オープンされたまま残った。`)
            return { moved: false }
        }
        const entry =
            item.effectId !== undefined
                ? getCard(item.cardId).effects.find((e) => e.kind === "openedBy" && e.id === item.effectId)
                : openedByAnyDeckOpenEntries(item.cardId)[0]
        if (entry !== undefined) noteCoverage(entry, "openedBy")
        if (item.oncePerTurnByName === true && item.effectId !== undefined) {
            markOnceNameUsed(state, item.pid, item.cardId, item.effectId)
        }
        const thenAction =
            entry !== undefined && entry.kind === "openedBy" && "by" in entry && entry.by === "sourceDeckOpen"
                ? entry.thenIfAdded
                : undefined
        if (dest === "summon") {
            // 召喚の手順（コスト支払い・置くコアの選択・召喚時誘発・相手の「召喚されたとき」）は revealApplyOne の summon に任せる。
            // 持ち主の場へ出すので owner はカードの持ち主にする
            const card = getCard(item.cardId)
            resolveAction(
                state,
                item.pid,
                null,
                {
                    type: "revealApplyOne",
                    cardId: item.cardId,
                    srcPid: item.pid,
                    dest: "summon",
                    ...(item.summonPay !== "free" ? { pay: item.summonPay! } : {}),
                    ...(item.summonExhausted === true ? { exhausted: true as const } : {}),
                    ...(isFromRevealed ? { fromRevealed: true as const } : {}),
                },
                undefined,
                card.colors,
                card.type,
                undefined,
                undefined,
                item.cardId,
            )
            added.push({ pid: item.pid, cardId: item.cardId })
            if (thenAction !== undefined) {
                if (state.pendingChoice) return { moved: true, pendingThen: { pid: item.pid, cardId: item.cardId, action: thenAction } }
                resolveAction(state, item.pid, null, thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            }
            return { moved: true }
        }
        if (dest === "placeNexus") {
            // 配置の手順（コスト支払い・置くコアの選択・配置時誘発）は revealApplyOne の placeNexus に任せる。
            // 持ち主の場へ置くので owner はカードの持ち主にする
            resolveAction(state, item.pid, null, {
                type: "revealApplyOne",
                cardId: item.cardId,
                srcPid: item.pid,
                dest: "placeNexus",
                ...(item.placePayFixed !== undefined ? { pay: { fixed: item.placePayFixed } } : {}),
                ...(isFromRevealed ? { fromRevealed: true as const } : {}),
            })
            added.push({ pid: item.pid, cardId: item.cardId })
            if (thenAction !== undefined) {
                if (state.pendingChoice) return { moved: true, pendingThen: { pid: item.pid, cardId: item.cardId, action: thenAction } }
                const card = getCard(item.cardId)
                resolveAction(state, item.pid, null, thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            }
            return { moved: true }
        }
        if (dest === "tegamoto" || dest === "fieldMagic") {
            const card = getCard(item.cardId)
            resolveAction(
                state,
                item.pid,
                null,
                {
                    type: "revealApplyOne",
                    cardId: item.cardId,
                    srcPid: item.pid,
                    dest,
                    ...(isFromRevealed ? { fromRevealed: true as const } : {}),
                },
                undefined,
                card.colors,
                card.type,
                undefined,
                undefined,
                item.cardId,
            )
            added.push({ pid: item.pid, cardId: item.cardId })
            if (thenAction !== undefined) {
                if (state.pendingChoice) return { moved: true, pendingThen: { pid: item.pid, cardId: item.cardId, action: thenAction } }
                resolveAction(state, item.pid, null, thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            }
            return { moved: true }
        }
        if (isFromRevealed) {
            if (!zone) return { moved: false }
            const idx = zone.cardIds.indexOf(item.cardId)
            if (idx < 0) return { moved: false }
            zone.cardIds.splice(idx, 1)
        }
        const zonePlayer = state.players[item.pid]
        const card = getCard(item.cardId)
        zonePlayer.hand.push(item.cardId)
        recordEffectHandGain(state, item.pid, 1)
        if (isFromRevealed) recordRevealedAddedToHand(state, "other") // オープンされたカード自身の効果（B35-1）
        notifyHandGained(state, item.pid, 1, owner)
        log(state, `${zonePlayer.name}はオープンされた${card.name}を手札に加えた。`)
        added.push({ pid: item.pid, cardId: item.cardId })
        if (thenAction !== undefined) {
            resolveAction(state, item.pid, null, thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
        }
        return { moved: true }
    }

    const pushAfterSuspend = (nextCursor: number, pendingThen?: { pid: PlayerId; cardId: string; action: EffectAction }): void => {
        const frames: Omit<Extract<import("../../type").ResumeFrame, { kind: "action" }>, "recordScope">[] = []
        if (pendingThen !== undefined) {
            const card = getCard(pendingThen.cardId)
            frames.push({
                kind: "action",
                selfInstanceId: null,
                actorPid: pendingThen.pid,
                action: pendingThen.action,
                sourceColors: card.colors,
                sourceType: card.type,
                sourceCardId: pendingThen.cardId,
            })
        }
        if (nextCursor < action.items.length || action.after !== undefined) {
            frames.push({
                kind: "action",
                selfInstanceId: self ? self.instanceId : null,
                action: {
                    type: "addOpenedToHand",
                    items: action.items,
                    cursor: nextCursor,
                    skipPrev: true,
                    ...(added.length > 0 ? { added } : {}),
                    ...(action.after !== undefined ? { after: action.after } : {}),
                },
                actorPid: owner,
            })
        }
        if (frames.length > 0) pushSameEffectContinuation(state, frames)
    }

    if (action.cursor > 0 && action.skipPrev !== true) {
        const prev = action.items[action.cursor - 1]
        if (prev !== undefined) {
            const chosenDest: "hand" | "placeNexus" | "tegamoto" | "fieldMagic" | "summon" | null = Array.isArray(prev.dest)
                ? chosenOption === "手札に加える"
                    ? "hand"
                    : chosenOption === `${prev.placePayFixed}コスト支払って配置する`
                      ? "placeNexus"
                      : null
                : prev.dest === "hand"
                  ? chosenOption === "手札に加える"
                      ? "hand"
                      : null
                  : prev.dest === "placeNexus"
                    ? chosenOption === "配置する"
                        ? "placeNexus"
                        : null
                    : prev.dest === "tegamoto"
                      ? chosenOption === "手元に置く"
                          ? "tegamoto"
                          : null
                      : prev.dest === "fieldMagic"
                        ? chosenOption === "フィールドに置く"
                            ? "fieldMagic"
                            : null
                      : prev.dest === "summon"
                        ? prev.summonPay !== undefined && chosenOption === summonOptionLabel(prev.summonPay)
                            ? "summon"
                            : null
                        : (() => {
                              throw new Error(`stepAnyDeckOpenToHand: 想定外の dest (${String(prev.dest)})`)
                          })()
            if (chosenDest !== null) {
                const res = moveOne(prev, chosenDest)
                if (state.pendingChoice) {
                    // 配置・召喚や thenIfAdded で選択待ちになったら、残りの確認はその後に回す
                    pushAfterSuspend(action.cursor, res.pendingThen)
                    return { suspended: true, added }
                }
            }
        }
    }

    for (let i = action.cursor; i < action.items.length; i++) {
        const item = action.items[i]!
        if (isFromRevealed && (!zone || !zone.cardIds.includes(item.cardId))) continue
        if (item.oncePerTurnByName === true && item.effectId !== undefined && isOnceNameUsed(state, item.pid, item.cardId, item.effectId)) continue
        if (Array.isArray(item.dest)) {
            const handOk = handGainDenial(state, { pid: item.pid, from: "deck", cause: "effect" }) === null
            const placeOk = anyDeckOpenPlaceAvailable(state, item.pid, item.cardId, item.placePayFixed)
            if (!handOk && !placeOk) {
                log(state, `${getCard(item.cardId).name}：手札を増やせず配置もできないため、オープンされたまま残った。`)
                continue
            }
            // Q28146：2コスト支払って配置できないときは強制で手札に加える（選択肢を出さない）
            if (!placeOk) {
                const res = moveOne(item, "hand")
                if (state.pendingChoice) {
                    pushAfterSuspend(i + 1, res.pendingThen)
                    return { suspended: true, added }
                }
                continue
            }
            if (state.interactiveTargets) {
                const payLabel = `${item.placePayFixed}コスト支払って配置する`
                requestChoice(
                    state,
                    owner,
                    `${getCard(item.cardId).name}：オープンされたこのカードを${item.placePayFixed}コスト支払って配置しますか？${handOk ? "（配置しない場合は手札に加えます）" : ""}`,
                    [],
                    false,
                    {
                        type: "addOpenedToHand",
                        items: action.items,
                        cursor: i + 1,
                        ...(added.length > 0 ? { added } : {}),
                        ...(action.after !== undefined ? { after: action.after } : {}),
                    },
                    self ?? null,
                    "option",
                    handOk ? [payLabel, "手札に加える"] : [payLabel, "配置しない"],
                    item.pid,
                    undefined,
                    action.after === undefined ? { sourceCardId: item.cardId } : undefined,
                )
                return { suspended: true, added }
            }
            const res = moveOne(item, "placeNexus")
            if (state.pendingChoice) {
                pushAfterSuspend(i + 1, res.pendingThen)
                return { suspended: true, added }
            }
            continue
        }
        // 移せない間は聞かずにオープンされたまま元の効果の続きへ進む
        if (!anyDeckOpenDestAvailable(state, item)) {
            log(state, `${getCard(item.cardId).name}：${item.dest === "hand" ? "手札を増やせない" : item.dest === "placeNexus" ? "配置できない" : "召喚できない"}ため、オープンされたまま残った。`)
            continue
        }
        if (state.interactiveTargets) {
            const prompt =
                item.dest === "hand"
                    ? `${getCard(item.cardId).name}：オープンされたこのカードを手札に加えますか？`
                    : item.dest === "placeNexus"
                      ? `${getCard(item.cardId).name}：オープンされたこのネクサスをコストを支払わずに配置しますか？`
                      : item.dest === "tegamoto"
                        ? `${getCard(item.cardId).name}：オープンされたこのカードを手元に置きますか？`
                        : item.dest === "fieldMagic"
                          ? `${getCard(item.cardId).name}：オープンされたこのカードを自分のフィールドに置きますか？`
                        : item.dest === "summon"
                          ? item.summonPay === "free"
                              ? `${getCard(item.cardId).name}：オープンされたこのカードをコストを支払わずに${item.summonExhausted === true ? "疲労状態で" : ""}召喚しますか？`
                              : item.summonPay === "cost"
                                ? `${getCard(item.cardId).name}：オープンされたこのカードをコストを支払って召喚しますか？`
                                : `${getCard(item.cardId).name}：オープンされたこのカードを${item.summonPay!.fixed}コスト支払って召喚しますか？`
                          : (() => {
                                throw new Error(`stepAnyDeckOpenToHand: 想定外の dest (${String(item.dest)})`)
                            })()
            const options =
                item.dest === "hand"
                    ? ["手札に加える", "手札に加えない"]
                    : item.dest === "placeNexus"
                      ? ["配置する", "配置しない"]
                      : item.dest === "tegamoto"
                        ? ["手元に置く", "置かない"]
                        : item.dest === "fieldMagic"
                          ? ["フィールドに置く", "置かない"]
                        : [summonOptionLabel(item.summonPay!), "召喚しない"]
            requestChoice(
                state,
                owner,
                prompt,
                [],
                false,
                {
                    type: "addOpenedToHand",
                    items: action.items,
                    cursor: i + 1,
                    ...(added.length > 0 ? { added } : {}),
                    ...(action.after !== undefined ? { after: action.after } : {}),
                },
                self ?? null,
                "option",
                options,
                item.pid,
                undefined,
                // 聞いているのはこのカード自身の効果。続き（after）はオープンした側の効果なので、そのときは発生源を変えない
                action.after === undefined ? { sourceCardId: item.cardId } : undefined,
            )
            return { suspended: true, added }
        }
        const res = moveOne(item)
        if (state.pendingChoice) {
            pushAfterSuspend(i + 1, res.pendingThen)
            return { suspended: true, added }
        }
    }
    return { suspended: false, added }
}
