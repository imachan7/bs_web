// 継続効果を期間つきで置く（ACTION_VOCABULARY §3「期間つきの継続効果」）
import { targetableSpirits } from "../targeting"
import type { ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import type { AuraCounter, CardInstance, TimedRecord, CardType, Color, EffectAction, EffectCounter, GameState, PlayerId, ResolvedTargetFilter, SymbolMark } from "../../type"
import { currentLevel, getCard, log, nextInstanceSeq, suspend } from "../GameState"
import { applyMagicBuffBonus, gateTargetedApply, recordBp, findSpiritAny, pickAnySideByBp, pickAnySideCandidates, resistanceAgainst, pickEnemyByBp, pickEnemyCandidates, pickOwnKeywordTarget, recordTimed, refreshLevelAsOverrides, requestChoice, tryInteractiveTargetChoice } from "../EffectModules"
import { attackingIds, boardResistanceAgainst, cardIsType, KEYWORDS, activeBpAuraKeys, battlerOwnerOf, bravesOf, countAuraCounter, effectiveBp, fieldCandidates, imajinPartnerHost, isAttacking, symbolUnitsForInstance, symbolUnitToEntry, instBaseCost, instHasColor, isBpBuffSuppressed, matchesTarget, entryPrintedSides, battlers } from "../../../../shared/rules"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { grantedTargetKinds } from "../targetKindsGrant"
import { countedAmount } from "../counted"
import { bothSidesPids } from "../magic/redirect"
import { redirectedTargetId, redirectReentryId, settleList, settleOne, settleTargets } from "../designation"
import { pickTargets } from "../pickTargets"
import { COLOR_LABELS } from "../../../../data/constants"
import { burstStopEffectsBlocked, isBurstStopTimedContent } from "../../../../shared/rules/burstStop"
import { lastLeftCostOf, lastMovedOf, lastTargetsOf, recordTargets } from "../record"
import { bpMinusBonusTotal } from "../../../../shared/rules/kyoka"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { nexusRuleZone } from "../../../../shared/rules/constraints"
import { isAllowedRuleCounter } from "./timedEffectCombo"
import { registerZoneSpiritEffectTax } from "../effectTax"
import { placeNameContainsAs } from "../state/continuousConditions"
import { askRedirectOrKagemusha, tenmaKagemushaHandCandidates } from "../kagemusha"
import { separateBravesLostCondition } from "../braveConditionGate"
export { isAllowedRuleCounter, timedEffectComboError } from "./timedEffectCombo"

type TimedEffect = Extract<EffectAction, { type: "timedEffect" }>

// 期間 nextRefresh は ONLY_NEXT_REFRESH の内容にしか書けない（ハンドラの入口で落とす）
const ONLY_NEXT_REFRESH = ["cantRefresh", "trashCoreReturnCap", "trashCoreReturnMinus"] as const
const bpUntil = (action: TimedEffect): "turn" | "battle" => (action.duration === "battle" ? "battle" : "turn")
type Content = TimedEffect["content"][number]

// 一覧 state.timedEffects に記録する内容（docs/design/TIMED_EFFECTS.md。移し終えたものから増やす）
const RECORDED = ["cantAttack", "cantBlock", "mustAttack", "mustBlock", "onDestroyWhileBlocking", "opponentMustBlock", "canBlockWhileRested", "canBlockUnblockable", "blockableWhileRested", "suppressTrigger", "uTriggerSuppressed", "uTriggerHitReversed", "uTriggerDestroyBpBonus", "funsaiMillBonusPerSymbol", "kindSwitch", "attackStepEffectsDisabled", "effectsDisabled", "vanillaAs", "grantTrigger", "grantEntry", "keyword", "color", "level", "symbolAdd", "symbolSet", "symbolLoss", "cost", "alsoCost", "unblockable", "triggerSwap", "compareBy", "swapBattleBp", "invertBattleWinner", "noBpCompareDestroy", "battleLock", "playerRule", "bp", "blockCost", "bpAs", "bpSet", "immune", "cantRefresh", "untargetableByOpponentMagic", "colorless", "blockRequiresCount", "indestructible", "effectIndestructible", "effectUnbounceable", "levelCostUp", "grandwalkerDomainTargetCount", "attackOwnSide"] as const
const isRecorded = (c: Content): boolean => (RECORDED as readonly string[]).includes(c.type)
const symbolLabel = (s: SymbolMark | { anyOf: Color[] }): string =>
    typeof s !== "string"
        ? s.anyOf.length === 6 ? "6色" : s.anyOf.map((c) => COLOR_LABELS[c]).join("/")
        : s === "ultimate" ? "究極" : s === "god" ? "神" : COLOR_LABELS[s]

// 効果の期間つき記録は、発生源（種別・色）を必ず持たせる。相手の「すべて」の記録を【装甲】などで防ぐ判定（timedRecordsOn）が読むため
// （以前は多くの記録が持たず、色が分からないので防げなかった：バキュームシンボル。2026-11-12）
function recordFrom(ctx: Parameters<ActionHandler<"timedEffect">>[0], record: Parameters<typeof recordTimed>[1]): void {
    const srcCardId = ctx.state.currentEffectSource?.cardId ?? ctx.self?.cardId
    recordTimed(ctx.state, {
        ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
        ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
        ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
        ...record,
    })
}

// whileEntry つきの記録。同じエントリの同じ手の同じ種類の記録は1つだけ持つ（合体アタックの繰り返しなどで2回置かれても重ならない）。
// キーは発生源＋エントリ id＋手（slot）＋内容種別。同じエントリの別の手（BS29-048 の hit と hitBonus）は別の slot なので重なる（#888）
function recordWhileEntry(ctx: Parameters<ActionHandler<"timedEffect">>[0], record: Parameters<typeof recordTimed>[1] & { whileEntry: NonNullable<TimedRecord["whileEntry"]> }): void {
    const w = record.whileEntry
    const kind = record.content[0]?.type
    ctx.state.timedEffects = ctx.state.timedEffects.filter(
        (r) => !(r.whileEntry?.sourceInstanceId === w.sourceInstanceId && r.whileEntry.effectId === w.effectId && r.whileEntry.slot === w.slot && r.whileEntry.copyKey === w.copyKey && r.content[0]?.type === kind),
    )
    recordFrom(ctx, record)
}

function pushInstanceRecord(state: GameState, owner: PlayerId, inst: CardInstance, content: Content[], until: TimedEffect["duration"]): void {
    recordTimed(state, { content, target: { kind: "instance", instanceId: inst.instanceId }, until, ownerPid: owner })
}

// BP は重ねがけできるので「既に持つ」とは見ない
// 強制アタック・トリガー抑止は、既に掛かっている個体もそのまま選べる（2026-09-25 ユーザー確認）
function has(state: GameState, inst: CardInstance, action: TimedEffect): boolean {
    return action.content.every((c) => {
        if (c.type === "mustAttack" || c.type === "attackOwnSide" || c.type === "suppressTrigger" || c.type === "bp" || c.type === "bpAs" || c.type === "bpSet" || c.type === "grantEntry" || c.type === "levelCostUp" || c.type === "onDestroyWhileBlocking") return false
        if (!isRecorded(c)) return false
        return state.timedEffects.some(
            (r) => r.target.kind === "instance" && r.target.instanceId === inst.instanceId && r.until === action.duration && r.content.some((x) => x.type === c.type),
        )
    })
}

// src：blockCost の破壊は記録した側の効果として耐性を判定し、「その効果を発揮したスピリット」も誘発へ渡すので（ボーン・キャット。#682）、発生源を記録に残す
function apply(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    action: TimedEffect,
    src?: { sourceType?: CardType; sourceColors?: Color[]; sourceInstanceId?: string; sourceCardId?: string },
    self?: CardInstance | null,
): string {
    const recorded = action.content
        .filter(isRecorded)
        .flatMap((c): Content[] => {
            if (c.type === "mustAttack" && c.targetSelf === true) {
                return self ? [{ type: "mustAttack", targetInstanceId: self.instanceId }] : []
            }
            if (c.type === "bpSet") {
                const holderPid = battlerOwnerOf(state, inst)
                return [{
                    type: "bpSet",
                    amount: c.amount,
                    priorAuras: activeBpAuraKeys(state, holderPid, inst),
                    priorBraveIds: bravesOf(state.players[holderPid], inst).map((b) => b.instanceId),
                }]
            }
            return [c]
        })
    // Q26294（CB06-076）：バトル外（メインステップ等）で使った duration:"battle" のブロック強制／ブロック中破壊時効果は解決終了時に無効になる
    const expiredOutsideBattle =
        action.duration === "battle" &&
        !state.battle &&
        recorded.some((c) => c.type === "mustBlock" || c.type === "onDestroyWhileBlocking")
    if (expiredOutsideBattle) {
        return `${getCard(inst.cardId).name}を指定した（バトル外のため解決終了時に無効）。`
    }
    if (src && recorded.some((c) => c.type === "blockCost" || c.type === "onDestroyWhileBlocking")) {
        recordTimed(state, { content: recorded, target: { kind: "instance", instanceId: inst.instanceId }, until: action.duration, ownerPid: owner, ...src })
    } else if (recorded.length > 0) pushInstanceRecord(state, owner, inst, recorded, action.duration)
    if (action.duration === "nextRefresh") return `${getCard(inst.cardId).name}は、次のリフレッシュステップで${contentLabel(action)}。`
    if (action.duration === "nextOpponentRefreshEnd") return `${getCard(inst.cardId).name}は、次の『相手のリフレッシュステップ』が終了するまで${contentLabel(action)}。`
    if (action.duration === "nextOpponentAttackStep") return `${getCard(inst.cardId).name}は、次の相手のアタックステップ開始時まで${contentLabel(action)}。`
    if (action.duration === "nextOpponentEndStep") return `${getCard(inst.cardId).name}は、次の『相手のエンドステップ』まで${contentLabel(action)}。`
    if (action.duration === "nextOwnEndStep") return `${getCard(inst.cardId).name}は、次の『自分のエンドステップ』まで${contentLabel(action)}。`
    if (action.duration === "nextOpponentStart") return `${getCard(inst.cardId).name}は、次の『相手のスタートステップ』まで${contentLabel(action)}。`
    if (action.duration === "firstAttack") return `${getCard(inst.cardId).name}は、このステップの最初に${contentLabel(action)}。`
    const period = action.duration === "turn" ? "このターン" : action.duration === "step" ? "このステップ" : "このバトル"
    return `${getCard(inst.cardId).name}は、${period}の間${contentLabel(action)}。`
}

function contentLabel(action: TimedEffect): string {
    const cant = action.content.filter((c) => c.type === "cantAttack" || c.type === "cantBlock").map((c) => (c.type === "cantAttack" ? "アタック" : "ブロック"))
    const bp = action.content.flatMap((c) => (c.type === "bp" ? [`BP${c.amount >= 0 ? "+" : ""}${c.amount}${c.amountCounter !== undefined ? "（数に応じて）" : ""}`] : []))
    const must = action.content.flatMap((c) => (c.type === "mustAttack" ? [c.targetSelf ? "可能ならばこのスピリットにアタックする" : "可能ならば必ずアタックする"] : []))
    const suppress = action.content.some((c) => c.type === "suppressTrigger") ? ["効果が発揮されない"] : []
    const disabled = action.content.some((c) => c.type === "effectsDisabled") ? ["効果すべてを失い、新たに得ることもない"] : []
    const vanilla = action.content.some((c) => c.type === "vanillaAs") ? ["効果の記述を持たないスピリットとして扱う"] : []
    const stepOff = action.content.flatMap((c) => (c.type === "attackStepEffectsDisabled" ? [`『${c.turn === "own" ? "自分の" : "相手の"}アタックステップ』の効果が発揮されない`] : []))
    const rested = action.content.some((c) => c.type === "canBlockWhileRested") ? ["疲労状態でもブロックできる"] : []
    const blockableRested = action.content.some((c) => c.type === "blockableWhileRested") ? ["相手は疲労状態のスピリット/アルティメットでもブロックできる"] : []
    const mustBlock = action.content.some((c) => c.type === "mustBlock") ? ["可能ならばブロックしなければならない"] : []
    const granted = action.content.some((c) => c.type === "grantTrigger" || c.type === "grantEntry") ? ["効果を持つ"] : []
    const keywords = action.content.flatMap((c) => (c.type === "keyword" ? [`【${KEYWORDS[c.keyword].label}】を持つ`] : []))
    const bpAs = action.content.flatMap((c) => (c.type === "bpAs" ? [`Lv${c.levels.join("/")}のBPを${c.amount}として扱う`] : []))
    const bpSet = action.content.flatMap((c) => (c.type === "bpSet" ? [`BPを${c.amount}にする`] : []))
    const colorless = action.content.some((c) => c.type === "colorless") ? ["色を無いものとして扱う"] : []
    const blockCost = action.content.some((c) => c.type === "blockCost") ? ["ブロックするには支払いが要る"] : []
    const blockCount = action.content.flatMap((c) => (c.type === "blockRequiresCount" ? [`スピリット${c.spiritCount}体かアルティメット${c.ultimateCount}体でないとブロックできない`] : []))
    const skipRefresh = action.content.some((c) => c.type === "cantRefresh") ? ["回復できない"] : []
    const kindSwitch = action.content.some((c) => c.type === "kindSwitch") ? ["効果の対象をアルティメットに変更できる"] : []
    const untargetable = action.content.some((c) => c.type === "untargetableByOpponentMagic") ? ["相手のマジックの効果では指定されない"] : []
    const indestructible = action.content.some((c) => c.type === "indestructible") ? ["破壊されない"] : []
    const effectIndestructible = action.content.flatMap((c) => (c.type === "effectIndestructible" ? [c.by === "any" ? "効果で破壊されない" : "相手の効果で破壊されない"] : []))
    const effectUnbounceable = action.content.flatMap((c) => (c.type === "effectUnbounceable" ? [c.by === "any" ? "効果で手札/デッキに戻らない" : "相手の効果で手札/デッキに戻らない"] : []))
    const levelCostUp = action.content.flatMap((c) => (c.type === "levelCostUp" ? [`${c.nexus ? "ネクサスの" : ""}Lvコストが+${c.amount}される`] : []))
    const symbolAdd = action.content.flatMap((c) => (c.type === "symbolAdd" ? [c.liveCounter !== undefined ? `${symbolLabel(c.color)}のシンボルを追加する` : `${c.color !== undefined ? `${symbolLabel(c.color)}の` : ""}シンボルを${c.count ?? 1}つ追加する`] : c.type === "symbolAddFromOwn" ? ["自分のスピリットすべてのシンボルを得る"] : []))
    const reversed = action.content.some((c) => c.type === "uTriggerHitReversed") ? ["ヒット効果の「相手」が「自分」になる"] : []
    const funsaiBonus = action.content.flatMap((c) => (c.type === "funsaiMillBonusPerSymbol" ? [`【粉砕】で破棄するカードが${COLOR_LABELS[c.color]}のシンボル1つにつき+1枚される`] : []))
    const levelAs = action.content.flatMap((c) => (c.type === "level" ? [c.max ? "最高Lvとして扱われる" : c.min ? "最低Lvとして扱われる" : c.set !== undefined ? `Lv${c.set}として扱われる` : "Lvが上げられる"] : []))
    const immune = action.content.flatMap((c) => (c.type === "immune" ? [c.from === "any" ? "この効果以外を受けない" : "相手の効果を受けない"] : []))
    const attackOwn = action.content.some((c) => c.type === "attackOwnSide") ? ["疲労状態でも持ち主自身にアタックする"] : []
    return [...bp, ...bpSet, ...reversed, ...untargetable, ...indestructible, ...effectIndestructible, ...effectUnbounceable, ...levelCostUp, ...(cant.length > 0 ? [`${cant.join("と")}ができない`] : []), ...must, ...suppress, ...disabled, ...vanilla, ...stepOff, ...rested, ...blockableRested, ...mustBlock, ...granted, ...keywords, ...bpAs, ...blockCost, ...blockCount, ...skipRefresh, ...kindSwitch, ...symbolAdd, ...colorless, ...funsaiBonus, ...levelAs, ...immune, ...attackOwn].join("、")
}

// 1体指定モードの対象選択：battle中は対象を持つ battling 個体を優先し、無ければ先頭（旧 pickBpBuffTarget と同じ順序）
// 「すべて」をルールとして置くときの陣営。両陣営は封印された魔導書Lv1で片側に変わりうる（bothSidesPids）。
// 置いた時点の答えをルールに書き込むので、ターン中ずっとその側だけに効く（2026-08-16 ユーザー確認）
function rulePid(ctx: Parameters<ActionHandler<"timedEffect">>[0], side: TimedEffect["side"]): PlayerId | undefined {
    if (side === "both") {
        const sides = bothSidesPids(ctx.state, ctx.srcType)
        return sides.length === 1 ? sides[0] : undefined
    }
    return side === "own" ? ctx.owner : ctx.opp
}

function pickOwnBpTarget(state: GameState, owner: PlayerId, filter: ResolvedTargetFilter, selfInstanceId?: string): CardInstance | null {
    const mine = targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, selfInstanceId), filter)
    if (state.battle) {
        const battling = mine.find((s) => isAttacking(state, s.instanceId) || s.instanceId === state.battle?.blockerInstanceId)
        if (battling) return battling
    }
    return mine[0] ?? null
}

// matches＝その指定で取りえる相手側の候補の条件。再入（付け替えの答え）では picked の1体を元の対象にする
function settleOneTimed(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, target: CardInstance | undefined, matches: (s: CardInstance) => boolean): CardInstance | undefined | null {
    const { state, owner, opp, srcColors, srcType } = ctx
    const reentry = redirectReentryId(action)
    const from = reentry !== undefined ? findSpiritAny(state, reentry)?.inst : target
    if (!from) return target
    const candidates = pickEnemyCandidates(state, opp, owner, Infinity, matches, srcColors, srcType, "other", action.filter).map((s) => s.instanceId)
    return settleOne(ctx, action, from, candidates, attemptOf(ctx, "other", "targeted"))
}

// 1体を指定するBP変更。対象選択の優先順：
// 1.targetInstanceId指定 2.side:"both"/"own"/"opponent"かつ対話で候補2体以上ならプレイヤーが選ぶ 3.それ以外は自動選択（既定=相手は実効BP最大、own/bothの非対話フォールバックは自分の場から）
function placeBp(ctx: Parameters<ActionHandler<"timedEffect">>[0], inAction: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    // countCounter＝指定する体数を解決時に数える（「指定する体数を+1体する」26RBS02-012）。以降は count の固定値として扱う
    let action = inAction
    if (action.countCounter !== undefined) {
        const { countCounter, ...rest } = action
        const n = countedAmount(state, owner, opp, self, 1, countCounter, srcType)
        action = { ...rest, count: n }
        if (n <= 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
    }
    const content = action.content.find((c): c is Extract<Content, { type: "bp" }> => c.type === "bp")
    if (!content) return
    // 「BPを+する効果は発揮されない」（古代闘技場）は発揮する時点でだけ見る（2026-09-24 ユーザー確認）。全体ルール版と同じ判定
    if (content.amount > 0 && isBpBuffSuppressed(state, owner)) {
        log(state, `${sourceName}：BPを+する効果は発揮されなかった。`)
        return
    }
    // 「自分のスピリットN体（まで）を指定する。それらをBP+」：1体ずつ選ぶ（選んだ個体は chosenIds で除く）。
    // ponytail: 「まで」も常に N 体まで選ぶ（BP+ は減らす理由が無い）。途中で止めさせるなら skip 付きの選択にする
    if (action.side === "own" && typeof action.count === "number" && action.count > 1 && content.amountCounter === undefined) {
        const chosen = action.chosenIds ?? []
        const candidates = targetableSpirits(state, owner, (s) => !chosen.includes(s.instanceId) && matchesTarget(state, owner, s, filter, self?.instanceId), filter)
        if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：BPを増加するスピリットを選んでください（残り${action.count - chosen.length}体）`, candidates, action, null)) return
        const t = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : [...candidates].sort((a, b) => effectiveBp(state, owner, b) - effectiveBp(state, owner, a))[0]
        if (!t) {
            if (chosen.length === 0) log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        recordBp(state, owner, t, content.amount, bpUntil(action))
        log(state, `${getCard(t.cardId).name}はBP+${content.amount}（${action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
        if (chosen.length + 1 < action.count) ctx.resolve({ ...action, chosenIds: [...chosen, t.instanceId] })
        return
    }
    // 「相手のスピリットN体（まで）を指定する。それらをBP±」：own 側と同じく1体ずつ選ぶ（選んだ個体は chosenIds で除く）。
    // 【分散】で count が書き換わった BP の timedEffect（BS29-081）がここに来る。全データ走査で
    // count>=2 の BP の timedEffect は0件のため、書き換わり経由以外では発火しない
    if ((action.side === undefined || action.side === "opponent") && typeof action.count === "number" && action.count > 1 && content.amountCounter === undefined) {
        const chosen = action.chosenIds ?? []
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => !chosen.includes(s.instanceId) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
        if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：BPを${content.amount > 0 ? "増加" : "減少"}するスピリットを選んでください（残り${action.count - chosen.length}体）`, candidates, action, null)) return
        const t = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : [...candidates].sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a))[0]
        if (!t) {
            if (chosen.length === 0) log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        recordBp(state, owner, t, content.amount, bpUntil(action))
        log(state, `${getCard(t.cardId).name}はBP${content.amount >= 0 ? `+${content.amount}` : content.amount}（${action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
        if (chosen.length + 1 < action.count) ctx.resolve({ ...action, chosenIds: [...chosen, t.instanceId] })
        return
    }
    // 「そのスピリットが」の控えは今回のBP増加の結果でなければならない（直前の BP 増加の結果でなければ控えは残さない）
    delete state.lastBpBuffTargetId
    let target: CardInstance | null = null
    // 付け替えの答えでの再入では、targetInstanceId は付け替え先の答えなので、選んだ対象は picked から取る
    const attempt = attemptOf(ctx, "other", "targeted")
    const settleCandidateIds = (): string[] =>
        pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter).map((s) => s.instanceId)
    if (action.picked) {
        const ids = settleTargets(ctx, action, action.picked.ids, settleCandidateIds(), attempt)
        if (ids === null || ids.length === 0) return
        target = findSpiritAny(state, ids[0]!)?.inst ?? null
    } else if (targetInstanceId !== undefined) {
        const found = findSpiritAny(state, targetInstanceId)
        if (found && !found.inst.immuneToAllThisTurn && matchesTarget(state, found.pid, found.inst, filter, self?.instanceId)) target = found.inst
    } else if (action.side === "both" && state.interactiveTargets) {
        const candidates = pickAnySideCandidates(state, owner, opp, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
        if (candidates.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：BPを増加するスピリットを選んでください`,
                candidates.map((s) => s.instanceId),
                false,
                action,
                self,
            )
            return
        }
        target = candidates[0] ?? null
    } else if (action.side === "own" && state.interactiveTargets && !filter.lastTarget && !filter.lastBpBuffTarget) {
        // 自分のスピリットが2体以上なら選ばせる（移行で自動選択に落ちていた。2026-10-22 発見）
        const candidates = targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), filter)
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：BPを増加するスピリットを選んでください`, candidates, action, null)) return
    } else if (action.side === "opponent" && state.interactiveTargets && !filter.lastTarget && !filter.lastBpBuffTarget) {
        // 相手のスピリットが2体以上なら選ばせる（side:"own" と同じ形。2026-12-09 レビュー指摘。
        // 選ぶのは効果の持ち主。候補は自動選択（pickEnemyByBp）と同じ条件で集める）
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：BPを${content.amount > 0 ? "増加" : "減少"}するスピリットを選んでください`, candidates, action, null)) return
    }
    if (!target && targetInstanceId === undefined) {
        // side:"opponent" は相手の陣営から選ぶ（BS27-082 ディフェンスネビュラ。旧：自分の陣営から
        // 探していたため、【トリガーカウンター】のように対象を渡さない経路では「対象がいなかった」に
        // なっていた。side が無いときと同じく、相手の陣営から実効BP最大を選ぶ。kinds も渡す：
        // 省略すると fieldCandidates はスピリットだけになり、アルティメットだけの効果が対象を見失う）
        target =
            action.side === undefined || action.side === "opponent"
                ? pickEnemyByBp(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter.kinds !== undefined ? { kinds: filter.kinds } : undefined)
                : pickOwnBpTarget(state, owner, filter, self?.instanceId)
        // 自動で選ぶときは自分のスピリットを優先し、いなければ相手のスピリットから選ぶ
        if (!target && action.side === "both") {
            target = pickAnySideCandidates(state, owner, opp, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), srcColors, srcType, "other", filter)[0] ?? null
        }
    }
    if (!target) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    if (!action.picked) {
        const ids = settleTargets(ctx, action, [target.instanceId], settleCandidateIds(), attempt)
        if (ids === null) return
        target = (ids[0] !== undefined ? findSpiritAny(state, ids[0])?.inst : undefined) ?? target
    }
    state.lastBpBuffTargetId = target.instanceId
    // bp と同じ timedEffect に並んだ色つきシンボル追加は、BP を上げる個体と同じ個体に付く
    for (const c of action.content) {
        if (c.type !== "symbolAdd" || !c.color) continue
        recordFrom(ctx, { content: [c], target: { kind: "instance", instanceId: target.instanceId }, until: action.duration, ownerPid: owner })
        const countLabel = c.liveCounter !== undefined ? "" : `${c.count ?? 1}つ`
        log(state, `${getCard(target.cardId).name}は${symbolLabel(c.color)}のシンボルを${countLabel}追加した（${action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
    }
    const untilLabel = action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"
    // 「疲労させたスピリットのBP」（BSC16-035-1）：直前に記録した個体を置く時点で束縛し、BPの増減に追従させる
    // （placeSelfBp の lastTargetBp と同じ書き方。疲労させた個体自身に付ける場合は置く時点の値で固定する）
    const boundId = lastTargetsOf(state)[0] ?? ""
    const boundContent: typeof content = typeof content.amountCounter === "object" && "lastTargetBp" in content.amountCounter
        ? { ...content, amountCounter: { bpOfInstance: boundId }, ...(boundId === target.instanceId ? { countOnce: true as const } : {}) }
        : content
    if (boundContent.amountCounter === undefined) {
        recordBp(state, owner, target, boundContent.amount, bpUntil(action))
        log(state, `${getCard(target.cardId).name}はBP+${boundContent.amount}（${untilLabel}）。`)
        applyMagicBuffBonus(state, target, srcType, srcColors)
        return
    }
    // 解決時に数えて固定する：countOnce と、共有層で数えられない数え方（数え直せない）
    if (boundContent.countOnce || !isAllowedRuleCounter(boundContent.amountCounter)) {
        const amount = countedAmount(state, owner, opp, self, boundContent.amount, boundContent.amountCounter, srcType, undefined, target)
        if (amount === 0) {
            log(state, `${sourceName}：カウントが0のため増加しなかった。`)
            return
        }
        recordBp(state, owner, target, amount, bpUntil(action))
        log(state, `${getCard(target.cardId).name}はBP+${amount}（${untilLabel}）。`)
        applyMagicBuffBonus(state, target, srcType, srcColors)
        return
    }
    // 量が可変（amountCounter あり）：「1体につき」の数は計算のたびに数え直す（timedRuleBp。2026-09-24 ユーザー確認）。解決時に0でも置く
    recordFrom(ctx, { content: [boundContent], target: { kind: "instance", instanceId: target.instanceId }, until: action.duration, ownerPid: owner, ...(srcType ? { sourceType: srcType } : {}) })
    const preview = boundContent.amount * countAuraCounter(state, owner, boundContent.amountCounter as AuraCounter, target)
    log(state, `${getCard(target.cardId).name}はBP+${preview}（${untilLabel}、数に応じて増減）。`)
    applyMagicBuffBonus(state, target, srcType, srcColors)
}

// target:"self"：「このスピリット自身をBP+」（旧 selfBuff の置き換え。対象は常に発生源自身で、filter/side/count/targetInstanceIdは見ない）
function placeSelfBp(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName, srcType } = ctx
    const found = action.content.find((c): c is Extract<Content, { type: "bp" }> => c.type === "bp")
    if (!found || !self) return
    // 「指定した個体の BP」：指定（designate）した個体を、置くこの時点で amountCounter に束縛する。指定が無ければ 0 として扱う
    // 疲労させた個体が自分自身なら、自分の BP を自分の BP+ に数え直すと終わらないので、置く時点の値で固定する
    // 「左右に合体しているスピリットの BP を合計」：異魔神ブレイヴのもう片方の合体元を { bpOfInstance } に束縛する（PB16-DD01 光魔神）
    const bound = lastTargetsOf(state)[0] ?? ""
    let content: typeof found = found
    if (typeof found.amountCounter === "object" && "lastTargetBp" in found.amountCounter) {
        content = { ...found, amountCounter: { bpOfInstance: bound }, ...(bound === self.instanceId ? { countOnce: true as const } : {}) }
    } else if (found.amountCounter === "imajinPartnerBp") {
        const partner = imajinPartnerHost(state.players[owner], self)
        if (!partner) {
            log(state, `${sourceName}：もう片方に合体しているスピリットがいないためBPを合計しなかった。`)
            return
        }
        content = { ...found, amountCounter: { bpOfInstance: partner.instanceId } }
    }
    if (content.amount > 0 && isBpBuffSuppressed(state, owner)) {
        log(state, `${sourceName}：BPを+する効果は発揮されなかった。`)
        return
    }
    const untilLabel = action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"
    const entry = typeof action.whileEntry === "object" ? action.whileEntry : undefined
    const onSelf = { kind: "instance" as const, instanceId: self.instanceId }
    const addBp = (amount: number) =>
        entry ? recordWhileEntry(ctx, { content: [{ type: "bp", amount }], target: onSelf, until: action.duration, ownerPid: owner, whileEntry: entry }) : recordBp(state, owner, self, amount, bpUntil(action))
    if (content.amountCounter === undefined) {
        addBp(content.amount)
        log(state, `${getCard(self.cardId).name}はBP+${content.amount}（${untilLabel}）。`)
        return
    }
    // countOnce：解決時に固定する（lastFunsaiSpirits のように数え直すと意味が変わるカウンタ用。旧 selfBuff と同じ挙動）
    if (content.countOnce || !isAllowedRuleCounter(content.amountCounter)) {
        const amount = countedAmount(state, owner, opp, self, content.amount, content.amountCounter, srcType)
        if (amount === 0) {
            log(state, `${sourceName}：カウントが0のため増加しなかった。`)
            return
        }
        addBp(amount)
        log(state, `${getCard(self.cardId).name}はBP+${amount}（${untilLabel}）。`)
        return
    }
    // 可変：量は判定のたびに数え直す（2026-09-24 ユーザー確認）。解決時に0でも置く
    if (entry) recordWhileEntry(ctx, { content: [content], target: onSelf, until: action.duration, ownerPid: owner, whileEntry: entry })
    else recordFrom(ctx, { content: [content], target: onSelf, until: action.duration, ownerPid: owner })
    const preview = content.amount * countAuraCounter(state, owner, content.amountCounter as AuraCounter, self)
    log(state, `${getCard(self.cardId).name}はBP+${preview}（${untilLabel}、数に応じて増減）。`)
}

// 直前に BP を上げた個体へ足す。量は解決時に数えて固定する（lastCores は取り除いた直後にしか数えられない）
function placeLastBuffed(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName, srcType } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "bp" }> => c.type === "bp")
    const found = state.lastBpBuffTargetId !== undefined ? findSpiritAny(state, state.lastBpBuffTargetId) : null
    if (!content || !found) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const amount = content.amountCounter !== undefined ? countedAmount(state, owner, opp, self, content.amount, content.amountCounter, srcType, undefined, found.inst) : content.amount
    if (amount === 0) {
        log(state, `${sourceName}：カウントが0のため増加しなかった。`)
        return
    }
    recordBp(state, owner, found.inst, amount, bpUntil(action))
    log(state, `${getCard(found.inst.cardId).name}はさらにBP+${amount}（${action.duration === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`)
}

// target:"lastTargets"：直前の効果が実際に対象にした個体それぞれに置く（「この効果で回復したスピリットは〜」）。
// all と違ってルールにしないので、後から場に出たスピリットには効かない。filter はいま判定する。
// ただし種別（kinds）は直前の指定で既に確定しているので、filter に kinds が無ければ種別で弾かない
// （matchesTarget の既定 ["spirit"] をそのまま使うと、designate でアルティメットを指定した
// BS33-078 光翼之太刀などがここで落ちる。#1264）
function placeLastTargets(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, self, sourceName } = ctx
    // duration:"battle" はバトル外では記録を置かない（placeLevel の target:"self" と同じ扱い。BS28-083：
    // バトル外で使ったとき「このバトルの間、効果は発揮しない」だけが空振りする。置いた記録は次のバトルまで残ってしまうため）
    if (action.duration === "battle" && !state.battle) {
        log(state, `${sourceName}：バトル中ではないため発揮しなかった。`)
        return
    }
    const { lastTarget: _lt, ...rest } = action.filter ?? {}
    const filter = { kinds: ["spirit", "ultimate"] as const, ...rest } as unknown as ResolvedTargetFilter
    const findNormalNexus = (id: string): { pid: PlayerId; inst: CardInstance } | undefined => {
        for (const p of ["p1", "p2"] as const) {
            const n = state.players[p].field.nexuses.find((x) => x.instanceId === id && canBeTargeted(state, x))
            if (n) return { pid: p, inst: n }
        }
        return undefined
    }
    let n = 0
    for (const id of lastTargetsOf(state)) {
        const found = findSpiritAny(state, id) ?? findNormalNexus(id)
        if (!found || !matchesTarget(state, found.pid, found.inst, filter, self?.instanceId)) continue
        for (const c of action.content) {
            if (c.type === "bp") recordBp(state, owner, found.inst, c.amount, bpUntil(action))
            else recordFrom(ctx, { content: [c], target: { kind: "instance", instanceId: found.inst.instanceId }, until: action.duration, ownerPid: owner })
        }
        n++
        const label = contentLabel(action)
        if (label && (action.duration === "turn" || action.duration === "battle" || action.duration === "step")) log(state, `${sourceName}：${getCard(found.inst.cardId).name}は、${action.duration === "battle" ? "このバトル" : action.duration === "step" ? "このステップ" : "このターン"}の間${label}。`)
    }
    if (n === 0) log(state, `${sourceName}：対象がいなかった。`)
}

// all:true：個体を選ばず、条件をルールとして置く（判定は shared/rules.ts の cantActByTimedRule）
function placeRule(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName, srcType, srcColors } = ctx
    // 「このゲーム中、このとき〜している相手すべては回復できない」（P17-EXG03・Q18076）：
    // 後から出た個体には掛けず、解決時点で条件に合う個体にだけ until:"game" の個体記録を付ける（耐性は回復判定時にも見る）
    if (action.duration === "game" && action.content.every((c) => c.type === "cantRefresh")) {
        const pid = rulePid(ctx, action.side)
        const now = (pid === undefined ? uniquePids(owner, opp) : [pid]).flatMap((p) => targetableSpirits(state, p, (s) => matchesTarget(state, p, s, filter, self?.instanceId), filter))
        const settled = settleList(ctx, action, now, attemptOf(ctx, "other", "area"))
        if (settled === null) return
        for (const s of settled) {
            recordFrom(ctx, {
                content: action.content,
                target: { kind: "instance", instanceId: s.instanceId },
                until: "game",
                ownerPid: owner,
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
            })
            log(state, `${sourceName}：このゲーム中、${getCard(s.cardId).name}は回復できなくなった。`)
        }
        return
    }
    const skipOnly = action.duration === "nextRefresh" && action.content.every((c) => c.type === "cantRefresh")
    const nextOwnStartImmune = action.duration === "nextOwnStart" && action.content.every((c) => c.type === "immune")
    const nextOpponentStart = action.duration === "nextOpponentStart"
    // バトル期間のルールとして置けるのは Lv の置き換えと効果の無効化と BP（ほかの content は期間切れの扱いを確かめていない）。
    // BP は clearBattle が until:"battle" の記録を消し、timedRuleBp がルールを読み、continuous.ts の写しは
    // rule 記録を拾わないので、バトル終了で切れる（BS30-050-4。part1308 で期限切れを確かめる）
    if (action.duration !== "turn" && !skipOnly && !nextOwnStartImmune && !nextOpponentStart && !action.content.some((c) => c.type === "level" || c.type === "effectsDisabled" || c.type === "bp")) {
        log(state, `${sourceName}：「このバトルの間、〜すべて」は未対応のため発揮しなかった。`)
        return
    }
    for (const c of action.content) {
        if (c.type !== "bp") continue
        // BP を条件にした絞り込みは effectiveBp → matchesTarget → effectiveBp と循環する
        if (filter.maxBp !== undefined || filter.minBp !== undefined || filter.exactBp !== undefined) {
            log(state, `${sourceName}：BPを条件にしたBP変更は未対応のため発揮しなかった。`)
            return
        }
        if (c.amountCounter !== undefined && !isAllowedRuleCounter(c.amountCounter)) {
            log(state, `${sourceName}：この数え方は未対応のため発揮しなかった。`)
            return
        }
    }
    // 「BPを+する効果は発揮されない」（古代闘技場）は発揮する時点でだけ見る（2026-09-24 ユーザー確認）
    if (action.content.some((c) => c.type === "bp" && c.amount > 0) && isBpBuffSuppressed(state, owner)) {
        log(state, `${sourceName}：BPを+する効果は発揮されなかった。`)
        return
    }
    const pid = rulePid(ctx, action.side)
    // 寿命 nextRefresh の記録はプレイヤーごとのリフレッシュで使い切るので、お互いに掛けるものは置けない
    if (skipOnly && pid === undefined) {
        log(state, `${sourceName}：お互いの「次のリフレッシュステップで回復できない」は未対応のため発揮しなかった。`)
        return
    }
    // 使った時点の対象を付け替えられる。付け替えた後はその個体だけに効き、後から出たスピリットには効かない（2026-11-19 ユーザー確認）。
    // ネクサス対象のルール（nexus:true）以外は、置く時点で相手側の対象に「払って受けない」確認を通し、払った個体だけをこの期間つきルールから外す（Q13953・Q7598）
    const isNexusRule = nexusRuleZone(state.players[owner], action.content) !== undefined
    let ruleFilter: ResolvedTargetFilter = filter
    if (!isNexusRule && (action.content.every(isRecorded) || pid === undefined || pid === opp)) {
        const areaAttempt = attemptOf(ctx, "other", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
        const now = (pid === undefined ? uniquePids(owner, opp) : [pid]).flatMap((p) => targetableSpirits(state, p, (s) => matchesTarget(state, p, s, filter, self?.instanceId), filter))
        const settled = settleList(ctx, action, now, areaAttempt)
        if (settled === null) return
        // 付け替えたかは持ち主の答えで見る（該当が元から1体だけでも、付け替えたら後から出たものには効かない。
        // 付け替え先が条件不一致・耐性で受けられないときは settled が空になり誰にも効かない。Q956・Q957）
        if (action.content.every(isRecorded) && redirectedTargetId(ctx, action) !== undefined) {
            for (const s of settled) log(state, apply(state, owner, s, action, undefined, self))
            return
        }
        const settledIds = new Set(settled.map((s) => s.instanceId))
        const negatedIds = now
            .filter((s) => !settledIds.has(s.instanceId) && battlers(state.players[opp]).includes(s) && boardResistanceAgainst(state, opp, s, areaAttempt) === null)
            .map((s) => s.instanceId)
        if (negatedIds.length > 0) ruleFilter = { ...filter, excludeInstanceIds: negatedIds }
    }
    if (action.content.some((c) => c.type === "level")) {
        // 耐性は記録時でなく、計算し直すたびに判定する（state/continuous.ts の applyTimedCopies）。後から耐性を得た／失った個体も正しくなる
        recordFrom(ctx, {
            content: action.content,
            target: { kind: "rule", ...(pid !== undefined ? { pid } : {}), filter: ruleFilter, ...(self ? { selfInstanceId: self.instanceId } : {}) },
            until: bpUntil(action),
            ownerPid: owner,
            ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
            ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
        })
        const who = pid === undefined ? "お互いの" : `${state.players[pid].name}の`
        const lv = action.content.find((c): c is Extract<Content, { type: "level" }> => c.type === "level")!
        const whoAll = lv.nexus ? (filter.nameIs !== undefined ? `${who}「${filter.nameIs}」すべて` : `${who}ネクサスすべて`) : filter.kinds?.includes("ultimate") ? `${who}スピリット／アルティメットすべて` : `${who}スピリットすべて`
        log(state, `${sourceName}：${action.duration === "battle" ? "このバトルの間" : "このターンの間"}、${whoAll}を${lv.max ? "最高Lv" : lv.min ? "最低Lv" : `Lv${lv.set}`}として扱う。`)
        return
    }
    recordFrom(ctx, {
        content: action.content,
        target: { kind: "rule", ...(pid !== undefined ? { pid } : {}), filter: ruleFilter, ...(self ? { selfInstanceId: self.instanceId } : {}) },
        until: action.duration,
        ownerPid: owner,
        ...(ctx.srcType ? { sourceType: ctx.srcType } : {}),
        ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
    })
    // 全体対象のBP+マジックでも magicBuffBonus（「さらに対象をBP+」）は乗る（#1751）。
    // 対象は使った時点で条件に合う個体（ルール記録は後から出た個体にも効くが、ボーナスは使用時の対象だけ）
    if (action.content.some((c) => c.type === "bp" && c.amount > 0)) {
        for (const p of pid === undefined ? uniquePids(owner, opp) : [pid]) {
            for (const s of targetableSpirits(state, p, (x) => matchesTarget(state, p, x, filter, self?.instanceId), filter)) {
                applyMagicBuffBonus(state, s, srcType, srcColors)
            }
        }
    }
    const who = pid === undefined ? "" : `${state.players[pid].name}の`
    if (skipOnly) {
        log(state, `${sourceName}：${who}スピリットすべては、次のリフレッシュステップで回復できない。`)
        return
    }
    const period = action.duration === "battle" ? "このバトルの間" : action.duration === "nextOwnStart" ? "次の自分のスタートステップまで" : action.duration === "nextOpponentStart" ? "次の相手のスタートステップまで" : "このターンの間"
    log(state, `${sourceName}：${period}、条件に合う${who}スピリットすべては${contentLabel(action)}。`)
}

// 1体にキーワードを与える。対象の決め方は旧 grantKeyword と同じ（指定が無ければバトル中の自分のスピリット優先）
function placeKeyword(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "keyword" }> => c.type === "keyword")
    if (!content) return
    if (action.duration !== "turn") {
        log(state, `${sourceName}：「このバトルの間」キーワードを与える効果は未対応のため発揮しなかった。`)
        return
    }
    const target = pickOwnKeywordTarget(state, owner, targetInstanceId)
    if (!target) {
        log(state, `${sourceName}：対象のスピリットがいなかった。`)
        return
    }
    pushInstanceRecord(state, owner, target, [content], "turn")
    log(state, `${getCard(target.cardId).name}に【${KEYWORDS[content.keyword].label}】を付与した。`)
}

// 1体の Lv を「このターンの間」として扱う。自動選択は旧 type のまま2通り（set＝候補の先頭、up＝実効BP最大）
function placeLevel(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenOption } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "level" }> => c.type === "level")
    if (!content) return
    // 「このバトル中、Lv◯として扱う」(set) は期間を battle で記録する。上げる(up)も同じく battle で記録する（BS28-X08）
    if (action.duration !== "turn" && !(action.duration === "battle" && (content.set !== undefined || content.max === true || content.min === true || content.up !== undefined))) {
        log(state, `${sourceName}：「このバトルの間」Lvを変える効果は未対応のため発揮しなかった。`)
        return
    }
    const until = action.duration === "battle" ? "battle" : "turn"
    const maxLevelOf = (s: CardInstance) => getCard(s.cardId).levels.reduce((m, l) => Math.max(m, l.level), 1)
    const minLevelOf = (s: CardInstance) => getCard(s.cardId).levels.reduce((m, l) => Math.min(m, l.level), Number.POSITIVE_INFINITY)
    // 「LvをNつまで上のものとして扱う」(upTo) の2段階目：選んだ上げ幅を self（対象スピリット）に適用する
    if (chosenOption !== undefined && content.up !== undefined) {
        if (!self) return
        const m = /^(\d+)つ上げる/.exec(chosenOption)
        const delta = m ? Number(m[1]) : content.up
        const next = Math.min(currentLevel(self).level + delta, maxLevelOf(self))
        recordFrom(ctx, { content: [{ type: "level", set: next }], target: { kind: "instance", instanceId: self.instanceId }, until, ownerPid: owner })
        log(state, `${sourceName}：${getCard(self.cardId).name}のLvを、${until === "battle" ? "このバトルの間" : "このターンの間"}${next}として扱う。`)
        return
    }
    const applyLevelUp = (target: CardInstance): void => {
        const cur = currentLevel(target).level
        const up = content.up ?? 1
        const maxGain = Math.min(up, Math.max(0, maxLevelOf(target) - cur))
        if (content.upTo === true && state.interactiveTargets && maxGain >= 2) {
            const options = Array.from({ length: maxGain }, (_, i) => `${i + 1}つ上げる（Lv${cur + i + 1}）`)
            requestChoice(state, owner, `${sourceName}：${getCard(target.cardId).name}のLvをいくつ上げますか？`, [], false, action, target, "option", options)
            return
        }
        const next = Math.min(cur + up, maxLevelOf(target))
        recordFrom(ctx, { content: [{ type: "level", set: next }], target: { kind: "instance", instanceId: target.instanceId }, until, ownerPid: owner })
        log(state, `${sourceName}：${getCard(target.cardId).name}のLvを、${until === "battle" ? "このバトルの間" : "このターンの間"}${next}として扱う。`)
    }
    // 適用点は probing でなく判定し、手札を払って防ぐ耐性（円卓）の確認もここで出す。弾いた・確認を出したら true
    const gated = (inst: CardInstance, pid: PlayerId): boolean => {
        const r = gateTargetedApply(state, pid, inst, attemptOf(ctx, "other", "targeted"), action, self, sourceName)
        if (r === null) return false
        if (r !== "asked") log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`)
        return true
    }
    if (action.target === "self") {
        if (!self) return
        if (until === "battle" && !state.battle) return
        if (content.set !== undefined || content.max === true || content.min === true) {
            const level = content.max ? maxLevelOf(self) : content.min ? minLevelOf(self) : content.set!
            if (content.requireLevelExists && !getCard(self.cardId).levels.some((l) => l.level === level)) return
            recordFrom(ctx, { content: [{ type: "level", set: level }], target: { kind: "instance", instanceId: self.instanceId }, until, ownerPid: owner })
            log(state, `${sourceName}：${until === "battle" ? "このバトルの間" : "このターンの間"}、${getCard(self.cardId).name}をLv${level}として扱う。`)
            return
        }
        if (content.up !== undefined) {
            applyLevelUp(self)
            return
        }
    }
    if (content.set !== undefined || content.max === true || content.min === true) {
        // max／min＝そのスピリットのカードの最高／最低Lv。複数体（CB07-X06＝4体）は chosenIds で1体ずつ選ぶ
        const totalCount = action.countCounter !== undefined ? countedAmount(state, owner, opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType) : (typeof action.count === "number" ? action.count : 1)
        const chosen = action.chosenIds ?? []
        const remaining = totalCount - chosen.length
        if (remaining <= 0) return
        const levelOf = (s: CardInstance) => content.max ? maxLevelOf(s) : content.min ? minLevelOf(s) : content.set!
        const pids: PlayerId[] = action.side === "own" ? [owner] : action.side === "both" ? uniquePids(owner, opp) : [opp]
        const passes = (s: CardInstance, sPid: PlayerId) => !chosen.includes(s.instanceId) && canBeTargeted(state, s) && resistanceAgainst(state, sPid, s, { ...attemptOf(ctx, "other", "targeted"), probing: true as const }) === null && matchesTarget(state, sPid, s, filter, self?.instanceId) && (!content.requireLevelExists || getCard(s.cardId).levels.some((l) => l.level === levelOf(s)))
        const candidates = pids.flatMap((p) => targetableSpirits(state, p, (s) => passes(s, p)))
        const reentry = action.picked?.settled === true
        if (!reentry && targetInstanceId === undefined && candidates.length > remaining && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：${content.max ? "最高Lv" : content.min ? "最低Lv" : `Lv${content.set}`}として扱うスピリットを選んでください${totalCount > 1 ? `（残り${remaining}体）` : ""}`, candidates, action, null)) return
        let found = findSpiritAny(state, reentry ? action.picked!.ids[0]! : targetInstanceId ?? candidates[0]?.instanceId ?? "")
        if (!found) { if (chosen.length === 0) log(state, `${sourceName}：対象がいなかった。`); return }
        if (!passes(found.inst, found.pid)) { if (chosen.length === 0) log(state, `${sourceName}：対象が条件を満たさなかった。`); return }
        const moved = settleOneTimed(ctx, action, found.inst, (s) => passes(s, opp))
        if (moved === null) return
        found = (moved ? findSpiritAny(state, moved.instanceId) : undefined) ?? found
        if (gated(found.inst, found.pid)) return
        const level = levelOf(found.inst)
        recordFrom(ctx, { content: [{ type: "level", set: level }], target: { kind: "instance", instanceId: found.inst.instanceId }, until, ownerPid: owner })
        log(state, `${sourceName}：${getCard(found.inst.cardId).name}はこの${until === "battle" ? "バトル" : "ターン"}の間Lv${level}として扱われる。`)
        if (chosen.length + 1 < totalCount) { const { picked: _p, ...rest } = action; ctx.resolve({ ...rest, chosenIds: [...chosen, found.inst.instanceId] }) }
        return
    }
    const passesUp = (s: CardInstance, sPid: PlayerId): boolean =>
        canBeTargeted(state, s) &&
        (sPid === owner || resistanceAgainst(state, sPid, s, { ...attemptOf(ctx, "other", "targeted"), probing: true as const }) === null) &&
        matchesTarget(state, sPid, s, filter, self?.instanceId)
    let target: CardInstance | undefined
    if (action.picked?.settled === true || targetInstanceId !== undefined) {
        let found = findSpiritAny(state, action.picked?.settled === true ? action.picked.ids[0]! : targetInstanceId!)
        if (found && !passesUp(found.inst, found.pid)) {
            log(state, `${sourceName}：対象が条件を満たさなかった。`)
            return
        }
        const moved = settleOneTimed(ctx, action, found?.inst, (s) => passesUp(s, opp))
        if (moved === null) return
        found = (moved ? findSpiritAny(state, moved.instanceId) : undefined) ?? found
        if (found && gated(found.inst, found.pid)) return
        target = found?.inst
    } else {
        const candidates =
            action.side === "both"
                ? pickAnySideCandidates(state, owner, opp, (s) => matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? owner, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
                : targetableSpirits(state, owner, (s) => passesUp(s, owner))
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：Lvを上げるスピリットを選んでください`, candidates, action, null)) return
        target = candidates.reduce<CardInstance | undefined>(
            (best, s) => (!best || effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best),
            undefined,
        )
    }
    if (!target) {
        log(state, `${sourceName}：Lvを上げる対象がいなかった。`)
        return
    }
    applyLevelUp(target)
}

const ALL_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 1体に色を与える（「〜としても扱う」。個体の tempColors に書く）。色を使う人が選ぶときは、対象を選ぶ→色を選ぶ、の2段階で、
// 選ばれた対象は次の選択の self として持ち回る（選択の再開は targetInstanceId を渡さず chosenOption だけを渡すため）
function placeColor(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenOption } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "color" }> => c.type === "color")
    if (!content) return
    const give = (target: CardInstance, color: Color) => {
        recordFrom(ctx, { content: [{ type: "color", color }], target: { kind: "instance", instanceId: target.instanceId }, until: "turn", ownerPid: owner })
        log(state, `${getCard(target.cardId).name}に色「${COLOR_LABELS[color]}」が与えられた（ターン終了時まで）。`)
    }
    if (content.color !== undefined) {
        const target = pickOwnKeywordTarget(state, owner, targetInstanceId)
        if (!target) {
            log(state, `${sourceName}：対象のスピリットがいなかった。`)
            return
        }
        give(target, content.color)
        return
    }
    const askColor = (target: CardInstance) =>
        requestChoice(state, owner, "与える色を選んでください", [], false, action, target, "option", ALL_COLORS.map((c) => COLOR_LABELS[c]))
    if (chosenOption !== undefined) {
        const color = ALL_COLORS.find((c) => COLOR_LABELS[c] === chosenOption)
        if (self && color) give(self, color)
        return
    }
    if (action.target === "self") {
        if (!self) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        askColor(self)
        return
    }
    const reentry = action.picked?.settled === true
    if (targetInstanceId === undefined && !reentry) {
        const candidates = (
            action.side === "both"
                ? pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType)
                : action.side === "own"
                  ? state.players[owner].field.spirits
                  : pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType)
        ).map((s) => s.instanceId)
        if (candidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        requestChoice(state, owner, "色を与える対象のスピリットを選んでください", candidates, false, action, self)
        return
    }
    let found = findSpiritAny(state, reentry ? action.picked!.ids[0]! : targetInstanceId!)
    if (!found) return
    const moved = settleOneTimed(ctx, action, found.inst, () => true)
    if (moved === null) return
    found = (moved ? findSpiritAny(state, moved.instanceId) : undefined) ?? found
    const r = gateTargetedApply(state, found.pid, found.inst, attemptOf(ctx, "other", "targeted"), action, self, sourceName)
    if (r === "asked") return
    if (r) {
        log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`)
        return
    }
    askColor(found.inst)
}

// bannedColors:"last" を、直前に動いたカード（lastMovedOf）の色の和集合へ解決する
// （多色なら全色＝どれか1色でも一致すれば「同じ色」。記録が空なら null）
function resolvePlayerRuleContent(state: GameState, c: Extract<Content, { type: "playerRule" }>): Extract<Content, { type: "playerRule" }> | null {
    if (c.rule.type === "cantUseMagicForPid" && c.rule.colors === "event") {
        const colors = [...new Set(state.burstEventColors ?? [])]
        return colors.length === 0 ? null : { ...c, rule: { ...c.rule, colors } }
    }
    if (c.rule.type === "cantUseMagicForPid" && c.rule.colors === "paid") {
        throw new Error("cantUseMagicForPid: colors:\"paid\" が束縛されないまま timedEffect に渡された")
    }
    if (c.rule.type === "cantUseMagicForPid" && c.rule.maxCostFromLastDestroyedTarget === true) {
        const moved = lastMovedOf(state)
        if (moved.length === 0) return null
        const id = moved[0]!
        const maxCost = lastLeftCostOf(state, id) ?? getCard(id).cost
        const { maxCostFromLastDestroyedTarget: _drop, ...rest } = c.rule
        return { ...c, rule: { ...rest, maxCost } }
    }
    if (c.rule.type !== "cantUseHandCardsForPid" || c.rule.bannedColors !== "last") return c
    const colors = [...new Set(lastMovedOf(state).flatMap((id) => getCard(id).colors))]
    if (colors.length === 0) return null
    return { ...c, rule: { ...c.rule, bannedColors: colors } }
}

// プレイヤーに掛かる制約を置く（ライフが減らない・手札を使えない など）。効くプレイヤーは side（既定は相手）
function placePlayerRule(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, sourceName, self } = ctx
    if (action.duration !== "game" && action.duration !== "turn" && action.duration !== "battle" && action.duration !== "step" && action.duration !== "beforeBlock" && action.duration !== "nextOwnStart" && action.duration !== "nextOpponentTurn" && action.duration !== "nextOpponentEndStep" && !(action.duration === "nextRefresh" && action.content.every((c) => c.type === "playerRule" && (c.rule.type === "skipMainStep" || c.rule.type === "skipSteps")))) {
        log(state, `${sourceName}：この期間の制約は未対応のため発揮しなかった。`)
        return
    }
    // バトル外で置いた「このバトルの間」は次のバトルまで残ってしまう
    if (action.duration === "battle" && !state.battle) {
        log(state, `${sourceName}：バトル中ではないため発揮しなかった。`)
        return
    }
    const pids: PlayerId[] = action.side === "both" ? bothSidesPids(state, ctx.srcType) : [action.side === "own" ? owner : opp]
    const burstStopBlocked = burstStopEffectsBlocked(state)
    const rules = action.content
        .filter((c): c is Extract<Content, { type: "playerRule" }> => c.type === "playerRule")
        .filter((c) => !burstStopBlocked || !isBurstStopTimedContent(c))
        .map((c) => resolvePlayerRuleContent(state, c))
        .filter((c): c is Extract<Content, { type: "playerRule" }> => c !== null)
        .map((c) => (c.rule.type === "effectTaxForPid" && c.rule.source === undefined ? { ...c, rule: { ...c.rule, source: sourceName, ...(c.rule.on === "handOrTegamotoCard" && ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}) } } : c))
        .map((c) => (c.rule.type === "lifeGuard" && c.rule.sourceSelf === true && self ? { ...c, rule: { ...c.rule, sourceInstanceId: self.instanceId } } : c))
        .map((c) => (c.rule.type === "burstPreEffectForPid" && c.rule.source === undefined ? { ...c, rule: { ...c.rule, source: sourceName, ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}), ...(self ? { sourceInstanceId: self.instanceId } : {}), ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}), ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}) } } : c))
    if (rules.length === 0) return
    // F5558-15（BS52-045 Q17287）：相手のスピリット全体へ掛かる playerRule（symbolsZeroForPid）への【天魔・影武者】入口（【影武者】は聞かない）
    const hasSymbolsZeroSpirit = rules.some((c) => c.rule.type === "symbolsZeroForPid" && c.rule.targets.includes("spirit"))
    if (hasSymbolsZeroSpirit && action.picked?.settled !== true && action.side !== "own" && owner !== opp && state.interactiveTargets) {
        const areaAttempt = attemptOf(ctx, "other", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
        const affectedSpiritIds = state.players[opp].field.spirits
            .filter((s) => boardResistanceAgainst(state, opp, s, areaAttempt) === null)
            .map((s) => s.instanceId)
        const tenma = affectedSpiritIds.length > 0 ? tenmaKagemushaHandCandidates(state, opp, ctx.srcType, affectedSpiritIds, [], ctx.srcExtraTypes) : []
        if (tenma.length > 0) {
            askRedirectOrKagemusha(ctx, action, affectedSpiritIds, [], tenma, [], true)
            return
        }
    }
    const redirectedId = action.picked?.redirectedTo
    // 消費量（used）や解決時の手札（cardIds）を記録ごとに持つので、カードデータと両陣営で共有しない
    for (const pid of pids) {
        const perPid = rules.map((c) => {
            if (c.rule.type === "handCostDeltaForPid" && c.rule.cardIds === undefined) {
                const cardType = c.rule.cardType
                const cardIds = state.players[pid].hand.filter((id) => cardType === undefined || cardIsType(state, pid, getCard(id), cardType))
                return { ...c, rule: { ...c.rule, cardIds } }
            }
            if (c.rule.type === "symbolsZeroForPid" && redirectedId !== undefined) {
                return { ...c, rule: { ...c.rule, onlyInstanceId: redirectedId } }
            }
            return { ...c, rule: { ...c.rule } }
        })
        const record = {
            content: perPid,
            target: { kind: "player" as const, pid },
            until: action.duration,
            ownerPid: owner,
            ...(self ? { sourceInstanceId: self.instanceId } : {}),
            ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
        }
        // whileEntry：置いたエントリが有効（Lv・合体）な間だけ効く（BS26-045 の「Lv2・Lv3 で合体している間」）
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
    }
    if (hasSymbolsZeroSpirit) refreshLevelAsOverrides(state)
    const period = action.duration === "game" ? "ゲーム中" : action.duration === "battle" ? "このバトルの間" : action.duration === "step" ? "このステップの間" : action.duration === "beforeBlock" ? "ブロック前のフラッシュタイミングの間" : action.duration === "nextRefresh" ? "次のターンの間" : action.duration === "nextOwnStart" ? "次の自分のスタートステップまで" : action.duration === "nextOpponentTurn" ? "次の相手のターンの間" : action.duration === "nextOpponentEndStep" ? "次の相手のエンドステップまで" : "このターンの間"
    log(state, `${sourceName}：${period}、${pids.map((p) => state.players[p].name).join("と")}に効果が掛かった。`)
}

// 「ブロックされない」を置く。期間 battle で from なしは強者統べる大地の「ターンに1回」＝そのスピリットのアタックの終了で消える（until:"attack"）。
// すべて（all）は自分のスピリットすべてに掛かる記録。1体は自分のスピリットから選び、非対話は実効BP最大
function placeUnblockable(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const found = action.content.find((c): c is Extract<Content, { type: "unblockable" }> => c.type === "unblockable")
    if (!found) return
    const { fromMaxBpSelf, ...rest } = found
    if (fromMaxBpSelf && !self) return
    const content: typeof found = fromMaxBpSelf && self ? { ...rest, from: { ...rest.from, maxBp: effectiveBp(state, owner, self) } } : rest
    const extras = action.content.filter((c) => c !== found)
    const contents = [content, ...extras]
    const until = action.duration === "battle" && extras.length === 0 && content.from === undefined && !content.fromLowerLevelSelf && !content.fromMaxCostSelf && !content.fromMaxCoresSelf ? ("attack" as const) : action.duration
    const period = until === "attack" ? "このターン1回だけ" : action.duration === "turn" ? "このターンの間" : "このバトルの間"
    const fromLabel = content.from === undefined && !content.fromLowerLevelSelf && !content.fromMaxCostSelf && !content.fromMaxCoresSelf ? "相手のスピリット" : "条件に合う相手のスピリット"
    if (action.all) {
        const record = { content: contents, target: { kind: "rule" as const, pid: owner, filter, ...(self ? { selfInstanceId: self.instanceId } : {}) }, until, ownerPid: owner }
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
        const whoAll = filter.kinds?.includes("ultimate") ? "自分のスピリット／アルティメットすべて" : "自分のスピリットすべて"
        log(state, `${sourceName}：${period}、${whoAll}は${fromLabel}にブロックされない。`)
        return
    }
    if (action.target === "braveHost") {
        if (!self) return log(state, `${sourceName}：対象がいなかった。`)
        const record = { content: contents, target: { kind: "braveHost" as const, braveInstanceId: self.instanceId }, until, ownerPid: owner }
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
        return log(state, `${sourceName}：${period}、このブレイヴと合体しているスピリットは${fromLabel}にブロックされない。`)
    }
    const putOne = (t: CardInstance): void => {
        const record = { content: contents, target: { kind: "instance" as const, instanceId: t.instanceId }, until, ownerPid: owner }
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
        log(state, `${sourceName}：${getCard(t.cardId).name}は、${period}${fromLabel}にブロックされない。`)
    }
    if (action.target === "self") return self ? putOne(self) : undefined
    if (action.target === "battleAttacker") {
        const attackers = battlers(state.players[owner]).filter((s) => isAttacking(state, s.instanceId))
        if (attackers.length === 0) return log(state, `${sourceName}：対象がいなかった。`)
        if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：ブロックされない効果を与えるアタック中のスピリットを選んでください`, attackers, action, null)) return
        const attacker = (targetInstanceId !== undefined ? attackers.find((s) => s.instanceId === targetInstanceId) : undefined) ?? attackers[0]!
        return putOne(attacker)
    }
    const count = action.countCounter !== undefined ? countedAmount(state, owner, ctx.opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, ctx.srcType) : typeof action.count === "number" ? action.count : 1
    if (count <= 0) return log(state, `${sourceName}：対象がいなかった。`)
    const chosen = action.chosenIds ?? []
    const allCandidates = action.side === "both"
        ? pickAnySideCandidates(state, owner, ctx.opp, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), ctx.srcColors, ctx.srcType, "other", filter)
        : targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), filter)
    const candidates = allCandidates.filter((s) => !chosen.includes(s.instanceId))
    if (candidates.length === 0) return chosen.length === 0 ? log(state, `${sourceName}：条件に合うスピリットがいなかった。`) : undefined
    const remaining = count - chosen.length
    if (remaining <= 0) return
    const applyOne = (t: CardInstance): boolean => {
        let target = t
        if (!state.players[owner].field.spirits.includes(target)) {
            const moved = settleOneTimed(ctx, action, target, () => true)
            if (moved === null) return false
            target = moved ?? target
        }
        putOne(target)
        return true
    }
    if (targetInstanceId === undefined && state.interactiveTargets && candidates.length > remaining) {
        return requestChoice(state, owner, `${sourceName}：ブロックされないスピリットを選んでください${count > 1 ? `（残り${remaining}体）` : ""}`, candidates.map((s) => s.instanceId), false, action, self)
    }
    if (targetInstanceId !== undefined) {
        const picked = candidates.find((s) => s.instanceId === targetInstanceId)
        if (!picked) return log(state, `${sourceName}：指定されたスピリットは条件を満たさなかった。`)
        if (applyOne(picked) && chosen.length + 1 < count && candidates.length > 1) ctx.resolve({ ...action, chosenIds: [...chosen, picked.instanceId] })
        return
    }
    // 非対話（または候補数が残り必要数以下）：自分のスピリットを優先し、実効BP降順で remaining 体
    const sorted = [...candidates].sort((a, b) => {
        const aOwn = state.players[owner].field.spirits.includes(a) ? 0 : 1
        const bOwn = state.players[owner].field.spirits.includes(b) ? 0 : 1
        return aOwn !== bOwn ? aOwn - bOwn : effectiveBp(state, bOwn === 0 ? owner : ctx.opp, b) - effectiveBp(state, aOwn === 0 ? owner : ctx.opp, a)
    })
    for (const t of sorted.slice(0, remaining)) if (!applyOne(t)) return
}

// 指定ではなく「そのスピリット」で渡る対象（BS12-037 のアタッカー）なので範囲扱い。【装甲】などで防げる（2026-10-08 ユーザー確認）
function placeEventTargetBpAs(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const found = targetInstanceId === undefined ? undefined : findSpiritAny(state, targetInstanceId)
    if (!found) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const resisted = resistanceAgainst(state, found.pid, found.inst, {
        op: "other",
        scope: "area",
        actorPid: owner,
        ...(srcType ? { sourceType: srcType } : {}),
        ...(srcColors ? { sourceColors: srcColors } : {}),
    })
    if (resisted) {
        log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
        return
    }
    log(state, apply(state, owner, found.inst, action))
}

// 数える印は陣営を問わず1体に付く（スリーカード）。非対話で対象が渡らないときは実効BP最大（自動選択の簡略化）
function placeCountAs(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const reentry = action.picked?.settled === true
    if (!reentry && !targetInstanceId) {
        const candidates = pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType)
        if (tryInteractiveTargetChoice(state, owner, ctx.self, `${sourceName}：3体分として数えるスピリットを選んでください`, candidates, action, null)) return
    }
    let found = reentry ? findSpiritAny(state, action.picked!.ids[0]!) : targetInstanceId ? findSpiritAny(state, targetInstanceId) : pickAnySideByBp(state, owner, opp, Infinity, () => true, srcColors, srcType)
    const c = action.content.find((x): x is Extract<Content, { type: "countAs" }> => x.type === "countAs")
    if (found) {
        const moved = settleOneTimed(ctx, action, found.inst, () => true)
        if (moved === null) return
        found = (moved ? findSpiritAny(state, moved.instanceId) : undefined) ?? found
    }
    if (!found || !c) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    recordFrom(ctx, { content: [c], target: { kind: "instance", instanceId: found.inst.instanceId }, until: "turn", ownerPid: owner })
    log(state, `${sourceName}：このターンの間、${getCard(found.inst.cardId).name}は${state.players[owner].name}の効果で${c.count}体分として数えられる。`)
}

// このバトル／このターンの間／このターンの最初のアタックの間、プレイヤーに掛ける（フラッシュで手札を使えない／フラッシュ効果を使えない／マジックを使用できない／バーストを発動できない）。
// 「このターンの間」は lock:"magic" だけ（BS14-112 封渦斬。手札に限らない使用禁止なので手元・効果による使用も止める。#528）
function placeBattleLock(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, sourceName } = ctx
    const burstStopBlocked = burstStopEffectsBlocked(state)
    const locks = action.content
        .filter((c): c is Extract<Content, { type: "battleLock" }> => c.type === "battleLock")
        .filter((c) => !burstStopBlocked || !isBurstStopTimedContent(c))
    if (locks.length === 0) return
    const turnLong = action.duration === "turn" && locks.every((c) => c.lock === "magic")
    const firstAttackBattle = action.duration === "firstAttackBattle"
    if (!turnLong && !firstAttackBattle && !state.battle) {
        log(state, `${sourceName}：バトルが発生していないため使用できなかった。`)
        return
    }
    if ((action.duration !== "battle" && !turnLong && !firstAttackBattle) || action.side === "both") {
        log(state, `${sourceName}：この期間・陣営の指定は未対応のため発揮しなかった。`)
        return
    }
    const pid = action.side === "own" ? owner : opp
    const until = turnLong ? "turn" : firstAttackBattle ? "firstAttackBattle" : "battle"
    const period = turnLong ? "このターン" : firstAttackBattle ? "このターンの最初のアタック" : "このバトル"
    recordFrom(ctx, { content: locks, target: { kind: "player", pid }, until, ownerPid: owner })
    for (const c of locks) {
        if (c.lock === "allFlash") log(state, `${sourceName}：${period}の間、${state.players[pid].name}はフラッシュ効果を使えない。`)
        else if (c.lock === "flash") log(state, `${sourceName}：${period}の間、${state.players[pid].name}はフラッシュで手札のカードを使用できない。`)
        else if (c.lock === "flashMagic") log(state, `${sourceName}：${period}の間、${state.players[pid].name}はフラッシュでマジックカードを使用できない。`)
        else if (c.lock === "magic") log(state, `${sourceName}：${period}の間、${state.players[pid].name}はマジックカードを使用できない。`)
        else log(state, `${sourceName}：${period}の間、${state.players[pid].name}はバーストを発動できない。`)
    }
}

// 自分のスピリット1体に置く（疲労状態でもブロックできる・誘発効果を与える）。対話なら選ばせ、非対話は実効BP最大
function placeOwnOne(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if ((action.duration === "turn" || action.duration === "battle" || action.duration === "nextOwnStart" || action.duration === "nextOwnMainStep" || action.duration === "nextOpponentEndStep" || action.duration === "nextOwnEndStep") && action.target === "self") {
        if (!self) return
        pushInstanceRecord(state, owner, self, action.content.filter(isRecorded), action.duration)
        const periods = { turn: "このターンの間", battle: "このバトルの間", nextOwnStart: "次の自分のスタートステップまで", nextOwnMainStep: "次の自分のメインステップまで", nextOpponentEndStep: "次の『相手のエンドステップ』まで", nextOwnEndStep: "次の『自分のエンドステップ』まで" }
        const period = periods[action.duration]
        log(state, `${sourceName}：${period}、${getCard(self.cardId).name}に効果を付与した。`)
        return
    }
    // 相手のスピリット1体を「このバトル中、疲労状態でもブロックできる」にする（26RBS01-109/X01）。相手側は耐性を通す
    const enemy = action.side === undefined && action.content.every((c) => c.type === "canBlockWhileRested" || c.type === "mustBlock")
    const okDuration = action.duration === "turn" || (action.duration === "battle" && (enemy || action.content.some((c) => c.type === "canBlockWhileRested" || c.type === "grantTrigger" || c.type === "untargetableByOpponentMagic" || c.type === "immune" || c.type === "noBpCompareDestroy" || c.type === "colorless" || (c.type === "blockCost" && action.side === "own"))))
    if (!okDuration || (action.side !== "own" && !enemy)) {
        log(state, `${sourceName}：この期間・陣営の指定は未対応のため発揮しなかった。`)
        return
    }
    const candidates = enemy
        ? pickEnemyCandidates(state, ctx.opp, owner, Infinity, (s) => matchesTarget(state, ctx.opp, s, filter, self?.instanceId), ctx.srcColors, ctx.srcType, "other", filter)
        : targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), filter)
    if (candidates.length === 0) {
        log(state, `${sourceName}：対象のスピリットがいなかった。`)
        return
    }
    const prompt = action.content.some((c) => c.type === "grantTrigger" || c.type === "untargetableByOpponentMagic" || c.type === "noBpCompareDestroy" || c.type === "immune" || c.type === "colorless" || c.type === "funsaiMillBonusPerSymbol") ? "効果を付与する" : "疲労状態でブロックできるようにする"
    if (
        targetInstanceId === undefined &&
        tryInteractiveTargetChoice(state, owner, self, `${sourceName}：${prompt}スピリットを選んでください`, candidates, action, null)
    ) {
        return
    }
    // BP+ を含むときの自動選択は pickOwnBpTarget と同じくバトル中の個体を優先する
    const battling = action.content.some((c) => c.type === "bp")
        ? candidates.find((s) => isAttacking(state, s.instanceId) || s.instanceId === state.battle?.blockerInstanceId)
        : undefined
    const target =
        (targetInstanceId !== undefined && candidates.find((s) => s.instanceId === targetInstanceId)) ||
        battling ||
        candidates.reduce((best, s) => (effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best))
    const name = getCard(target.cardId).name
    pushInstanceRecord(state, owner, target, action.content.filter(isRecorded), action.duration)
    recordTargets(state, [target.instanceId])
    for (const c of action.content) {
        if (c.type === "canBlockWhileRested") log(state, `${sourceName}：${action.duration === "battle" ? "このバトルの間" : "このターンの間"}、${name}は疲労状態でもブロックできる。`)
        else if (c.type === "blockCost") log(state, `${sourceName}：${action.duration === "battle" ? "このバトルの間" : "このターンの間"}、${name}のアタックに対しブロックするには支払いが要る。`)
        else if (c.type === "mustBlock") log(state, `${sourceName}：このバトルの間、${name}は可能ならばブロックしなければならない。`)
        else if (c.type === "grantTrigger" || c.type === "untargetableByOpponentMagic" || c.type === "noBpCompareDestroy" || c.type === "immune" || c.type === "colorless" || c.type === "funsaiMillBonusPerSymbol") log(state, `${sourceName}：${action.duration === "battle" ? "このバトルの間" : "このターンの間"}、${name}に効果を付与した。`)
    }
}

// 陣営の指定トリガーすべてを発揮させない（そのプレイヤーに掛かる記録）。絞り込みは持たない
function placeTriggerSuppressionRule(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, sourceName } = ctx
    // duration:"battle"＝「このアタックの間」（BS25-006-2。アタック時の誘発の解決で置き、バトル終了で切れる）
    if ((action.duration !== "turn" && action.duration !== "battle") || action.filter !== undefined) {
        log(state, `${sourceName}：この期間・絞り込みの指定は未対応のため発揮しなかった。`)
        return
    }
    const pids: PlayerId[] = action.side === "both" ? bothSidesPids(state, ctx.srcType) : [action.side === "own" ? owner : opp]
    for (const pid of pids) recordFrom(ctx, { content: action.content, target: { kind: "player", pid }, until: action.duration, ownerPid: owner })
    const who = action.side === "both" ? "お互い" : state.players[pids[0]!].name
    log(state, `${sourceName}：この${action.duration === "battle" ? "バトル" : "ターン"}の間、${who}のスピリットの誘発効果は発揮されない。`)
}

// このバトルの解決方法を変える（一覧の target.kind:"battle"）
function placeBattleCompare(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, sourceName } = ctx
    // 「このターンの間、バトル解決時、〜を比べ」（BS16-082）はターンの印で、この後のバトルすべてに効く。バトルの外でも置ける
    const forTurn = action.duration === "turn"
    if (!state.battle && !forTurn) {
        log(state, `${sourceName}：バトル外のため不発。`)
        return
    }
    const usedInBattle = [...attackingIds(state), state.battle?.blockerInstanceId ?? null].some((id) => id !== null && battlers(state.players[owner]).some((sp) => sp.instanceId === id))
    // 比べる個体は直前の指定（designate）に束縛する。指定が無ければ置かない
    const boundId = lastTargetsOf(state)[0]
    const bound = (c: Content): Content => (c.type === "compareBy" && c.by === "instanceBp" ? { ...c, ...((c.instanceId ?? boundId) !== undefined ? { instanceId: (c.instanceId ?? boundId)! } : {}), forPid: owner } : c)
    const contents = action.content.map(bound).filter((c) => !(c.type === "compareBy" && c.by === "instanceBp" && c.instanceId === undefined)).filter((c) => c.type !== "swapBattleBp" || usedInBattle).filter((c) => c.type === "compareBy" || c.type === "swapBattleBp" || c.type === "invertBattleWinner" || c.type === "restedNexusEffectsDisabled" || c.type === "coresProtected" || c.type === "noFlashTiming")
    recordFrom(ctx, { content: contents, target: { kind: "battle" }, until: forTurn ? "turn" : "battle", ownerPid: owner })
    const label = { level: "Lv", cores: "コアの数", cost: "コスト" }
    for (const c of contents) {
        if (c.type === "compareBy" && c.by === "instanceBp") {
            log(state, `${sourceName}：このバトルの間、BPを比べるとき、指定した${getCard(findSpiritAny(state, c.instanceId!)?.inst.cardId ?? "")?.name ?? "個体"}のBPを比べる。`)
        } else if (c.type === "compareBy") {
            log(state, `${sourceName}：バトル解決時、BPの代わりに${label[c.by]}を比較する。`)
        } else if (c.type === "swapBattleBp") {
            log(state, `${sourceName}：このバトルの間、BPを比べるとき、バトルしている2体のBPを入れ替える。`)
        } else if (c.type === "restedNexusEffectsDisabled") {
            log(state, `${sourceName}：このバトルの間、疲労状態のネクサスすべての効果は発揮されない。`)
        } else if (c.type === "coresProtected") {
            log(state, `${sourceName}：このバトルの間、ブロックしたスピリット上のコアは取り除けない。`)
        } else if (c.type === "noFlashTiming") {
            log(state, `${sourceName}：このバトルの間、お互い、フラッシュタイミングを行えない。`)
        } else {
            log(state, `${sourceName}：バトル解決時、BPの高い方が破壊される。`)
        }
    }
}

// 自分の場の filter に合うスピリットすべてが持つシンボルを self へ一括追加する（PB16-DD01 光魔神）。
// 解決時点で盤面のシンボル内訳を集計し、色ごとの symbolAdd 記録へ展開して載せる。
function placeSymbolAddFromOwn(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, self, sourceName } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "symbolAddFromOwn" }> => c.type === "symbolAddFromOwn")
    // 形（target:"self"・content 1つ）は validate-cards が塞ぐ
    if (!content) return
    if (!self) {
        log(state, `${sourceName}：シンボルを追加する対象がいなかった。`)
        return
    }
    const filter = content.filter as unknown as ResolvedTargetFilter
    const counts = new Map<string, { color: SymbolMark | { anyOf: Color[] }; count: number }>()
    let total = 0
    for (const sp of fieldCandidates(state.players[owner], filter)) {
        if (!matchesTarget(state, owner, sp, filter, self.instanceId)) continue
        for (const unit of symbolUnitsForInstance(sp)) {
            const sym = symbolUnitToEntry(unit)
            const key = typeof sym === "string" ? sym : sym.anyOf.join(",")
            const prev = counts.get(key)
            if (prev) prev.count++
            else counts.set(key, { color: sym, count: 1 })
            total++
        }
    }
    if (total === 0) {
        log(state, `${sourceName}：追加するシンボルが無かった。`)
        return
    }
    const entries: Content[] = [...counts.values()].map(({ color, count }) => ({ type: "symbolAdd", color, count }))
    recordFrom(ctx, { content: entries, target: { kind: "instance", instanceId: self.instanceId }, until: action.duration, ownerPid: owner })
    const untilLabel = action.duration === "battle" ? "このバトルの間" : action.duration === "step" ? "このステップの間" : "このターンの間"
    log(state, `${sourceName}：${getCard(self.cardId).name}は、${untilLabel}シンボル${total}つを得た。`)
}

// 1体のシンボル・コストを変える。対象の決め方は旧 type のまま（symbolAdd＝陣営を問わず実効BP最大、cost＝自分のスピリットから、
// symbolSet＝side:"own" は自分の場、省略・side:"opponent" は相手の場）
function placeSymbolOrCost(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "symbolAdd" | "symbolSet" | "cost" }> =>
        c.type === "symbolAdd" || c.type === "symbolSet" || c.type === "cost")
    if (!content) return
    if (content.type === "symbolAdd" && content.color && (action.target === "self" || action.target === "battleAttacker")) {
        // 発生源自身（26RBS01-105）またはアタック中の自分のスピリット/アルティメット（CB06-036-e2）
        let fixed: CardInstance | null | undefined = self
        if (action.target === "battleAttacker") {
            const attackers = battlers(state.players[owner]).filter((s) => isAttacking(state, s.instanceId))
            if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを追加するアタック中のスピリットを選んでください`, attackers, action, null)) return
            fixed = (targetInstanceId !== undefined ? attackers.find((s) => s.instanceId === targetInstanceId) : undefined) ?? attackers[0]
        }
        if (!fixed) {
            log(state, `${sourceName}：シンボルを追加する対象がいなかった。`)
            return
        }
        const untilText = action.duration === "battle" ? "このバトルの間" : action.duration === "step" ? "このステップの間" : "このターンの間"
        if (content.liveCounter !== undefined) {
            const record = { content: [content], target: { kind: "instance" as const, instanceId: fixed.instanceId }, until: action.duration, ownerPid: owner }
            if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
            else recordFrom(ctx, record)
            log(state, `${sourceName}：${getCard(fixed.cardId).name}に、${untilText}${symbolLabel(content.color)}シンボルを追加する効果を付与した。`)
            return
        }
        const rawCount =
            content.countCounter !== undefined
                ? countedAmount(state, owner, opp, self, content.count ?? 1, content.countCounter, srcType)
                : (content.count ?? 1)
        const count = content.countCounter !== undefined && content.countMax !== undefined ? Math.min(rawCount, content.countMax) : rawCount
        if (count <= 0) {
            log(state, `${sourceName}：シンボルを追加しなかった。`)
            return
        }
        const record = { content: [{ type: "symbolAdd" as const, color: content.color, count, ...(content.activeWhile !== undefined ? { activeWhile: content.activeWhile } : {}) }], target: { kind: "instance" as const, instanceId: fixed.instanceId }, until: action.duration, ownerPid: owner }
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
        log(state, `${sourceName}：${getCard(fixed.cardId).name}に、${untilText}${symbolLabel(content.color)}シンボル${count}つを追加した。`)
        return
    }
    if (content.type === "symbolAdd" && content.color) {
        // count 体に1体ずつ（選んだ個体は chosenIds で除く）
        const total = typeof action.count === "number" ? action.count : 1
        const chosen = action.chosenIds ?? []
        const { lowestCost: useLowest, ...baseFilter } = filter
        const raw = action.side === "both"
            ? pickAnySideCandidates(state, owner, opp, (s) => !chosen.includes(s.instanceId) && matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? owner, s, baseFilter, self?.instanceId), srcColors, srcType, "other", baseFilter)
            : targetableSpirits(state, owner, (s) => !chosen.includes(s.instanceId) && matchesTarget(state, owner, s, filter, self?.instanceId), filter)
        const minC = action.side === "both" && useLowest && raw.length > 0 ? Math.min(...raw.map((s) => instBaseCost(s))) : undefined
        const candidates = minC !== undefined ? raw.filter((s) => instBaseCost(s) === minC) : raw
        const pickId = action.side === "both" && useLowest ? undefined : targetInstanceId
        if (pickId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを追加するスピリットを選んでください`, candidates, action, null)) return
        const target = pickId !== undefined ? candidates.find((s) => s.instanceId === pickId) : candidates[0]
        if (!target) {
            log(state, `${sourceName}：シンボルを追加する対象がいなかった。`)
            return
        }
        const untilText = action.duration === "battle" ? "このバトルの間" : action.duration === "step" ? "このステップの間" : "このターンの間"
        if (content.liveCounter !== undefined) {
            recordFrom(ctx, { content: [content], target: { kind: "instance", instanceId: target.instanceId }, until: action.duration, ownerPid: owner })
            log(state, `${sourceName}：${getCard(target.cardId).name}に、${untilText}${symbolLabel(content.color)}シンボルを追加する効果を付与した。`)
            if (chosen.length + 1 < total) ctx.resolve({ ...action, chosenIds: [...chosen, target.instanceId] })
            return
        }
        const rawCount =
            content.countCounter !== undefined
                ? countedAmount(state, owner, opp, self, content.count ?? 1, content.countCounter, srcType)
                : (content.count ?? 1)
        const count = content.countCounter !== undefined && content.countMax !== undefined ? Math.min(rawCount, content.countMax) : rawCount
        if (count <= 0) {
            log(state, `${sourceName}：シンボルを追加しなかった。`)
            return
        }
        recordFrom(ctx, { content: [{ type: "symbolAdd", color: content.color, count, ...(content.activeWhile !== undefined ? { activeWhile: content.activeWhile } : {}) }], target: { kind: "instance", instanceId: target.instanceId }, until: action.duration, ownerPid: owner })
        log(state, `${sourceName}：${getCard(target.cardId).name}に、${untilText}${symbolLabel(content.color)}シンボル${count}つを追加した。`)
        if (chosen.length + 1 < total) ctx.resolve({ ...action, chosenIds: [...chosen, target.instanceId] })
        return
    }
    if (content.type === "symbolAdd") {
        let target: CardInstance | undefined
        if (action.picked?.settled === true || targetInstanceId !== undefined) {
            target = findSpiritAny(state, action.picked?.settled === true ? action.picked.ids[0]! : targetInstanceId!)?.inst
            const moved = settleOneTimed(ctx, action, target, () => true)
            if (moved === null) return
            target = moved
        } else {
            const candidates =
                action.side === "both" ? pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType) : state.players[owner].field.spirits.slice()
            if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを追加するスピリットを選んでください`, candidates, action, null)) return
            target = candidates.reduce<CardInstance | undefined>(
                (best, s) => (!best || effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best),
                undefined,
            )
        }
        if (!target) {
            log(state, `${sourceName}：シンボルを追加する対象がいなかった。`)
            return
        }
        recordFrom(ctx, { content: [{ type: "symbolAdd" }], target: { kind: "instance", instanceId: target.instanceId }, until: "turn", ownerPid: owner })
        log(state, `${sourceName}：${getCard(target.cardId).name}に、このターンの間シンボル1つを追加した。`)
        return
    }
    if (content.type === "cost") {
        // target:"self"（【輝石封印】「このバトルの間、このスピリットをコスト6として扱う」。SJ18-02・03）は選ばず自身へ、期間も action どおり
        if (action.target === "self") {
            if (!self) {
                log(state, `${sourceName}：対象のスピリットがいなかった。`)
                return
            }
            recordFrom(ctx, { content: [content], target: { kind: "instance", instanceId: self.instanceId }, until: action.duration, ownerPid: owner })
            separateBravesLostCondition(state)
            const durLabel = action.duration === "battle" ? "このバトルの間" : action.duration === "effect" ? "この効果の間" : "このターンの間"
            log(state, `${getCard(self.cardId).name}は、${durLabel}コスト${content.setTo ?? instBaseCost(self)}として扱う。`)
            return
        }
        let target: CardInstance | null = null
        if (action.side === "opponent") {
            const mOpp = (s: CardInstance) => matchesTarget(state, opp, s, filter, self?.instanceId)
            const pool = pickEnemyCandidates(state, opp, owner, Infinity, mOpp, srcColors, srcType, "other", filter)
            if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：コストを変えるスピリットを選んでください`, pool, action, null)) return
            const raw = targetInstanceId !== undefined ? (pool.find((s) => s.instanceId === targetInstanceId) ?? null) : (pool[0] ?? null)
            if (raw) { const moved = settleOneTimed(ctx, action, raw, mOpp); if (moved === null) return; target = moved ?? null }
        } else {
            const own = state.players[owner].field
            const pool = content.setTo !== undefined ? [...own.spirits, ...own.ultimates].filter((s) => matchesTarget(state, owner, s, filter, self?.instanceId)) : own.spirits
            if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：コストを変えるスピリットを選んでください`, pool, action, null)) return
            target = content.setTo !== undefined ? (pool.find((s) => s.instanceId === targetInstanceId) ?? pool[0] ?? null) : pickOwnKeywordTarget(state, owner, targetInstanceId)
        }
        if (!target) {
            log(state, `${sourceName}：対象のスピリットがいなかった。`)
            return
        }
        recordFrom(ctx, { content: [content], target: { kind: "instance", instanceId: target.instanceId }, until: "turn", ownerPid: owner })
        separateBravesLostCondition(state)
        log(state, `${getCard(target.cardId).name}は、このターンの間コスト${instBaseCost(target)}になる。${content.setTo !== undefined ? "" : `（コスト${content.amount >= 0 ? "+" : ""}${content.amount}）`}`)
        return
    }
    let target: CardInstance | null = null
    const matchesFilter = (s: CardInstance, pid: PlayerId) => matchesTarget(state, pid, s, filter, self?.instanceId)
    if (action.target === "self") {
        target = self
    } else if (action.picked?.settled === true || targetInstanceId !== undefined) {
        const found = findSpiritAny(state, action.picked?.settled === true ? action.picked.ids[0]! : targetInstanceId!)
        if (found && matchesFilter(found.inst, found.pid)) {
            const moved = settleOneTimed(ctx, action, found.inst, (s) => matchesFilter(s, opp))
            if (moved === null) return
            target = moved ?? null
        }
    } else if (action.side === undefined || action.side === "opponent") {
        // side 省略も side:"opponent" 明示も相手の場から選ぶ（BS37-049・BS33-044。明示形が自分の場扱いに落ちていた。#1720）
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesFilter(s, opp), srcColors, srcType, "other", filter)
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを変えるスピリットを選んでください`, candidates, action, null)) return
        const best = pickEnemyByBp(state, opp, owner, Infinity, (s) => matchesFilter(s, opp), srcColors, srcType)
        if (best) {
            const moved = settleOneTimed(ctx, action, best, (s) => matchesFilter(s, opp))
            if (moved === null) return
            target = moved ?? null
        }
    } else if (action.side === "own") {
        // 自分の場の1体は使用者が選ぶ（SJ16-13「自分のアルティメット1体」）。非対話は従来の自動選択
        const candidates = targetableSpirits(state, owner, (s) => matchesFilter(s, owner), filter)
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを変えるスピリットを選んでください`, candidates, action, null)) return
        target = pickOwnBpTarget(state, owner, filter, self?.instanceId)
    } else if (action.side === "both") {
        // C16B-2（CB16-043 Lv2・Q14638）：お互いのフィールドで効果を受ける候補から選ぶ（lowestCost なら両陣営通して最小コストの1体）
        const { lowestCost: useLowestCost, ...baseFilter } = filter
        const raw = pickAnySideCandidates(state, owner, opp, (s) => matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? owner, s, baseFilter, self?.instanceId), srcColors, srcType, "other", baseFilter)
        const minCost = useLowestCost && raw.length > 0 ? Math.min(...raw.map((s) => instBaseCost(s))) : undefined
        const candidates = minCost !== undefined ? raw.filter((s) => instBaseCost(s) === minCost) : raw
        if (tryInteractiveTargetChoice(state, owner, self, `${sourceName}：シンボルを変えるスピリットを選んでください`, candidates, action, null)) return
        target = candidates[0] ?? null
    }
    else {
        // 想定外の side 指定は黙って自分の場扱いにしない
        log(state, `${sourceName}：この陣営の指定は未対応のため発揮しなかった。`)
        return
    }
    if (!target) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const symUntil = action.duration === "turn" ? "turn" : "battle"
    recordFrom(ctx, { content: [content], target: { kind: "instance", instanceId: target.instanceId }, until: symUntil, ownerPid: owner })
    log(state, `${getCard(target.cardId).name}は、${symUntil === "turn" ? "このターン" : "このバトル"}の間シンボルを${content.scope === "ultimate" ? "究極" : content.color ? COLOR_LABELS[content.color] : ""}${content.count}つとして扱う。`)
}

// 「色1色を指定できる」＝色を選ばずに終えられる（2026-10-11 ユーザー確認）。選ばなければ何もしない
const NO_COLOR = "指定しない"

// 「このターンの間、〜のスピリットすべては指定したシンボル1つを失う」。指定を使う人が選ぶときは選んでからルールを置く。
// anySymbol（BS33-009-2）は色6色に究極・神を加えて指定できる（Q5511）。非対話は対象に最も多いシンボル
function placeSymbolLossRule(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName, chosenOption } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "symbolLoss" }> => c.type === "symbolLoss")
    if (!content) return
    const pid = rulePid(ctx, action.side)
    const choices: SymbolMark[] = content.anySymbol ? [...ALL_COLORS, "ultimate", "god"] : [...ALL_COLORS]
    let symbol: SymbolMark | undefined = content.symbol ?? content.color
    if (symbol === undefined) {
        if (state.interactiveTargets) {
            if (chosenOption === undefined) {
                requestChoice(state, owner, content.anySymbol ? "指定するシンボルを選んでください" : "指定する色を選んでください", [], false, action, null, "option", [...choices.map(symbolLabel), ...(action.colorOptional ? [NO_COLOR] : [])])
                return
            }
            symbol = choices.find((c) => symbolLabel(c) === chosenOption)
            if (symbol === undefined) {
                if (chosenOption === NO_COLOR) log(state, `${sourceName}：色を指定しなかった。`)
                return
            }
        } else {
            const targets = (pid === undefined ? uniquePids(owner, opp) : [pid]).flatMap((p) => targetableSpirits(state, p, (sp) => matchesTarget(state, p, sp, filter, self?.instanceId), filter))
            const counts = choices.map((c) => [c, targets.filter((sp) => (c === "god" || c === "ultimate" ? getCard(sp.cardId).symbol.includes(c) : instHasColor(sp, c))).length] as const)
            symbol = counts.reduce((a, b) => (b[1] > a[1] ? b : a))[0]
        }
    }
    // 指定は action に焼き込む（付け替えの確認を挟んでも、再入で選び直さない）
    const settledContent: Extract<Content, { type: "symbolLoss" }> = { type: "symbolLoss", symbol, ...(content.anySymbol ? { anySymbol: true as const } : {}) }
    const settledAction: TimedEffect = { ...action, content: [settledContent] }
    const areaAttempt = attemptOf(ctx, "other", "area")
    const now = (pid === undefined ? uniquePids(owner, opp) : [pid]).flatMap((p) => targetableSpirits(state, p, (sp) => matchesTarget(state, p, sp, filter, self?.instanceId), filter))
    const settled = settleList(ctx, settledAction, now, areaAttempt)
    if (settled === null) return
    if (redirectedTargetId(ctx, settledAction) !== undefined) {
        const to = settled[0]
        if (to) {
            recordFrom(ctx, { content: [settledContent], target: { kind: "instance", instanceId: to.instanceId }, until: action.duration === "step" ? "step" : "turn", ownerPid: owner })
            log(state, `${sourceName}：シンボル「${symbolLabel(symbol)}」を指定した。${getCard(to.cardId).name}はそのシンボル1つを失う。`)
        }
        return
    }
    const settledIds = new Set(settled.map((s) => s.instanceId))
    const negatedIds = now
        .filter((s) => !settledIds.has(s.instanceId) && battlers(state.players[opp]).includes(s) && boardResistanceAgainst(state, opp, s, areaAttempt) === null)
        .map((s) => s.instanceId)
    const ruleFilter = negatedIds.length > 0 ? { ...filter, excludeInstanceIds: negatedIds } : filter
    recordFrom(ctx, {
        content: [settledContent],
        target: { kind: "rule", ...(pid !== undefined ? { pid } : {}), filter: ruleFilter, ...(self ? { selfInstanceId: self.instanceId } : {}) },
        until: action.duration === "step" ? "step" : "turn",
        ownerPid: owner,
    })
    const who = pid === undefined ? "お互いの" : `${state.players[pid].name}の`
    const kindLabel = filter.kinds?.includes("ultimate") ? "スピリット／アルティメットすべて" : "スピリットすべて"
    log(state, `${sourceName}：シンボル「${symbolLabel(symbol)}」を指定した。${action.duration === "step" ? "このステップ" : "このターン"}の間、${who}${kindLabel}はそのシンボル1つを失う。`)
}

// 「このターンの間、〜のスピリット/アルティメットすべてのシンボルを◯にする」（BS32-069-2）。
// 解決後に場に出た個体にも効くようルール記録で置き、付け替え時はその1体だけの記録にする
function placeSymbolSetRule(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, filter: ResolvedTargetFilter): void {
    const { state, owner, opp, self, sourceName } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "symbolSet" }> => c.type === "symbolSet")
    if (!content) return
    const pid = rulePid(ctx, action.side)
    const areaAttempt = attemptOf(ctx, "other", "area")
    const now = (pid === undefined ? uniquePids(owner, opp) : [pid]).flatMap((p) => targetableSpirits(state, p, (s) => matchesTarget(state, p, s, filter, self?.instanceId), filter))
    const settled = settleList(ctx, action, now, areaAttempt)
    if (settled === null) return
    const symUntil = action.duration === "battle" ? "battle" : action.duration === "step" ? "step" : action.duration === "nextOpponentStart" ? "nextOpponentStart" : "turn"
    const span = symUntil === "battle" ? "このバトルの間" : symUntil === "step" ? "このステップの間" : symUntil === "nextOpponentStart" ? "次の相手のスタートステップまで" : "このターンの間"
    if (redirectedTargetId(ctx, action) !== undefined) {
        const to = settled[0]
        if (to) {
            recordFrom(ctx, { content: action.content, target: { kind: "instance", instanceId: to.instanceId }, until: symUntil, ownerPid: owner })
            log(state, `${getCard(to.cardId).name}は、${span}シンボルを${content.scope === "ultimate" ? "究極" : content.color ? COLOR_LABELS[content.color] : ""}${content.count}つとして扱う。`)
        }
        return
    }
    const settledIds = new Set(settled.map((s) => s.instanceId))
    const negatedIds = now
        .filter((s) => !settledIds.has(s.instanceId) && battlers(state.players[opp]).includes(s) && boardResistanceAgainst(state, opp, s, areaAttempt) === null)
        .map((s) => s.instanceId)
    const ruleFilter = negatedIds.length > 0 ? { ...filter, excludeInstanceIds: negatedIds } : filter
    // symbolSet と一緒に書かれたほかの内容（effectIndestructible 等）も同じ対象・同じ付け替えで記録する
    recordFrom(ctx, {
        content: action.content,
        target: { kind: "rule", ...(pid !== undefined ? { pid } : {}), filter: ruleFilter, ...(self ? { selfInstanceId: self.instanceId } : {}) },
        until: symUntil,
        ownerPid: owner,
    })
    const who = pid === undefined ? "お互いの" : `${state.players[pid].name}の`
    const kindLabel = filter.kinds?.includes("ultimate") ? "スピリット／アルティメットすべて" : "スピリットすべて"
    log(state, `${sourceName}：${span}、条件に合う${who}${kindLabel}のシンボルを${content.scope === "ultimate" ? "究極" : content.color ? COLOR_LABELS[content.color] : ""}${content.count}にする。`)
}

// アタック時⇔ブロック時の効果の付け替え。「すべて」は置き場が判定のたびに見られるので後から出たスピリットにも効く
function placeTriggerSwap(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "triggerSwap" }> => c.type === "triggerSwap")
    if (!content) return
    const fromLabel = content.from === "onAttack" ? "アタック時" : "ブロック時"
    const toLabel = content.from === "onAttack" ? "ブロック時" : "アタック時"
    if (action.all) {
        if (content.from !== "onBlock") {
            log(state, `${sourceName}：この付け替えは未対応のため発揮しなかった。`)
            return
        }
        const pid = action.side === "both" ? rulePid(ctx, "both") : owner
        const filter = action.filter ? normalizeFilter(ctx, action) : {}
        if (filter === SELF_REQUIRED) return
        recordFrom(ctx, { content: [content], target: { kind: "rule", ...(pid !== undefined ? { pid } : {}), filter }, until: "turn", ownerPid: owner })
        const who = pid === undefined ? "お互いの" : `${state.players[owner].name}の`
        const kindLabel = filter.kinds?.includes("ultimate") ? "スピリット/アルティメット" : "スピリット"
        log(state, `${sourceName}：このターンの間、${who}${kindLabel}の『ブロック時』効果は『アタック時』に発揮される。`)
        return
    }
    // ブロック時→アタック時は『ブロック時』効果を持つスピリットだけが候補で、候補が2体以上なら選ばせる。
    // 『ブロック時』は印刷された見出しで見る（結果連動型も含む。合体中のブレイヴの効果も合体スピリットが持つ。#527）
    const player = state.players[owner]
    const mine =
        content.from === "onBlock"
            ? targetableSpirits(state, owner, (s) =>
                  [s, ...bravesOf(player, s)].some((src) => getCard(src.cardId).effects.some((e) => entryPrintedSides(e).includes("block"))),
              )
            : targetableSpirits(state, owner)
    if (
        content.from === "onBlock" &&
        targetInstanceId === undefined &&
        tryInteractiveTargetChoice(state, owner, self, `${sourceName}：『ブロック時』効果を『アタック時』に変えるスピリットを選んでください`, mine, action, null)
    ) {
        return
    }
    const target =
        targetInstanceId !== undefined
            ? mine.find((s) => s.instanceId === targetInstanceId)
            : mine.reduce<CardInstance | undefined>((best, s) => (!best || effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best), undefined)
    if (!target) {
        log(state, `${sourceName}：${content.from === "onBlock" ? "『ブロック時』効果を持つ" : "対象の"}自分のスピリットがいなかった。`)
        return
    }
    recordFrom(ctx, { content: [content], target: { kind: "instance", instanceId: target.instanceId }, until: "turn", ownerPid: owner })
    log(state, `${sourceName}：このターンの間、${getCard(target.cardId).name}の『${fromLabel}』効果は『${toLabel}』に発揮される。`)
}

// 「このバトルの間、破壊された相手のスピリットのコアは〜に置かれる」：プレイヤーに掛かる記録（既定は相手。読むのは removal.ts の確定処理）
function placeDestroyedCoresTo(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName } = ctx
    if (action.duration === "battle" && !state.battle) {
        log(state, `${sourceName}：バトル外のため不発。`)
        return
    }
    const content = action.content
        .filter((c) => c.type === "destroyedCoresTo" || c.type === "lifeDamageCoresTo" || c.type === "sourceEffectCoresToTrash")
        .map((c) =>
            c.type === "sourceEffectCoresToTrash"
                ? {
                      ...c,
                      ...(state.currentEffectSource?.effectDefId !== undefined
                          ? { sourceEffectId: state.currentEffectSource.effectDefId }
                          : self
                            ? { sourceInstanceId: self.instanceId }
                            : {}),
                  }
                : c,
        )
    const pids: PlayerId[] = action.side === "both" ? ["p1", "p2"] : [action.side === "own" ? owner : opp]
    const withSource = content.some((c) => c.type === "destroyedCoresTo" && c.renjinOnly) && self ? { sourceInstanceId: self.instanceId } : {}
    for (const pid of pids) {
        const record = { content, target: { kind: "player" as const, pid }, until: action.duration, ownerPid: owner, ...withSource }
        if (typeof action.whileEntry === "object") recordWhileEntry(ctx, { ...record, whileEntry: action.whileEntry })
        else recordFrom(ctx, record)
    }
    const names = pids.map((p) => state.players[p].name).join("と")
    const when = action.duration === "battle" ? "このバトルの間、" : action.duration === "turn" ? "このターンの間、" : ""
    for (const c of content) {
        if (c.type === "sourceEffectCoresToTrash") {
            log(state, `${sourceName}：${when}この効果で${names}のリザーブに置かれるコアすべてはトラッシュに置かれる。`)
            continue
        }
        const to = c.to === "void" ? "ボイド" : "トラッシュ"
        log(state, c.type === "destroyedCoresTo"
            ? `${sourceName}：${when}破壊された${names}のスピリット上のコアは${to}に置かれる。`
            : `${sourceName}：${when}${names}がライフで受けたコアは${to}に置かれる。`)
    }
}

// G51-21（BS51-10thX01-4）：期間中、お互いのスピリット/アルティメット/通常ネクサスすべてのコアを移動できない（創界神ネクサスは含めない）
function placeFieldCoresProtected(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName } = ctx
    const content = action.content.filter((c) => c.type === "coresProtected" && "scope" in c && (c.scope === "allField" || c.scope === "opponentFieldAndGrandwalkers"))
    if (content.length === 0) return
    const isOppGw = content.some((c) => c.type === "coresProtected" && "scope" in c && c.scope === "opponentFieldAndGrandwalkers")
    const pids: PlayerId[] = action.side === "both" ? ["p1", "p2"] : [action.side === "own" ? owner : opp]
    for (const pid of pids) {
        recordFrom(ctx, { content, target: { kind: "player", pid }, until: action.duration, ownerPid: owner, ...(self ? { sourceInstanceId: self.instanceId } : {}) })
    }
    const period = action.duration === "nextOwnStart" ? "次の自分のスタートステップまで" : action.duration === "nextOpponentEndStep" ? "次の相手のエンドステップまで" : action.duration === "battle" ? "このバトルの間" : "このターンの間"
    log(state, isOppGw ? `${sourceName}：${period}、相手は、相手のフィールド/創界神ネクサスの[ソウルコア]以外のコアを移動できない。` : `${sourceName}：${period}、スピリット/アルティメット/ネクサスすべてのコアは移動できない。`)
}

// G51-22（BS51-10thX02-4）：このターンの間、自分のマジックの効果発揮後、その効果をもう1度だけ発揮できる
function placeMagicRepeat(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, self, sourceName } = ctx
    const content = action.content.filter((c) => c.type === "magicRepeat")
    if (content.length === 0) return
    recordFrom(ctx, {
        content,
        target: { kind: "player", pid: owner },
        until: action.duration,
        ownerPid: owner,
        ...(self ? { sourceInstanceId: self.instanceId } : {}),
    })
    log(state, `${sourceName}：このターンの間、自分のマジックの効果発揮後、その効果をもう1度だけ発揮できる。`)
}

// 「次の相手のリフレッシュステップで、トラッシュのコアを◯個しか戻せない／◯個戻せない」：そのプレイヤーに掛かる記録
function placeTrashCoreReturnCap(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, sourceName } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "trashCoreReturnCap" | "trashCoreReturnMinus" }> => c.type === "trashCoreReturnCap" || c.type === "trashCoreReturnMinus")
    if (!content) return
    if (action.duration !== "nextRefresh") {
        log(state, `${sourceName}：この期間の指定は未対応のため発揮しなかった。`)
        return
    }
    const pids: PlayerId[] = action.side === "both" ? bothSidesPids(state, ctx.srcType) : [action.side === "own" ? owner : opp]
    for (const pid of pids) {
        recordFrom(ctx, { content: [content], target: { kind: "player", pid }, until: "nextRefresh", ownerPid: owner })
        log(state, content.type === "trashCoreReturnCap"
            ? `${sourceName}：次の${state.players[pid].name}のリフレッシュステップでは、トラッシュのコアは${content.max}個までしかリザーブに戻せない。`
            : `${sourceName}：次の${state.players[pid].name}のリフレッシュステップでは、トラッシュのコアを${content.amount}個リザーブに戻せない。`)
    }
}

// 「このターンの間、相手によって自分のライフが減るとき、デッキ上を除外して判定できる」記録（BSC33-056）。
// 持ち主（side:"own"）のプレイヤー記録として置き、候補列挙と判定は tegamotoLifeGuard.ts の1か所。
// sourceCardId は「その後、このカードをフィールドに置ける」の対象特定用に、置く時点の発生源へ束縛する
function placeLifeLossDeckExcludeGuard(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, sourceName, sourceCardId } = ctx
    const content = action.content.find((c): c is Extract<Content, { type: "lifeLossDeckExcludeGuard" }> => c.type === "lifeLossDeckExcludeGuard")
    if (!content) return
    if (action.duration !== "turn" || action.side !== "own") {
        log(state, `${sourceName}：この期間・陣営の指定は未対応のため発揮しなかった。`)
        return
    }
    const bound = { ...content, sourceCardId: sourceCardId ?? content.sourceCardId, recordId: nextInstanceSeq() }
    recordFrom(ctx, { content: [bound], target: { kind: "player", pid: owner }, until: "turn", ownerPid: owner })
    log(state, `${sourceName}：このターンの間、相手によって${state.players[owner].name}のライフが減るとき、デッキ上${content.count}枚をゲームから除外して判定できる。`)
}

// 合体スピリットのブレイヴ値を指定値として扱う記録。side の既定は相手（braveBpBonusZero）／両陣営（braveCostAs は side:"both"）
function placeBraveZero(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect): void {
    const { state, owner, opp, self, sourceName } = ctx
    const content = action.content.filter((c) => c.type === "braveBpBonusZero" || c.type === "braveCostAs")
    if (action.duration !== "turn" && action.duration !== "battle" && action.duration !== "effect") {
        log(state, `${sourceName}：この期間の指定は未対応のため発揮しなかった。`)
        return
    }
    const pids: PlayerId[] = action.side === "both" ? ["p1", "p2"] : [action.side === "own" ? owner : opp]
    for (const pid of pids) {
        recordFrom(ctx, { content, target: { kind: "player", pid }, until: action.duration, ownerPid: owner, ...(content.some((c) => c.type === "braveBpBonusZero") && self ? { sourceInstanceId: self.instanceId } : {}) })
    }
    const what = content.map((c) => (c.type === "braveBpBonusZero" ? "「合体時BP+」を0" : `ブレイヴのコストを${c.value}`)).join("と")
    log(state, `${sourceName}：${pids.map((p) => state.players[p].name).join("と")}の合体スピリットの${what}として扱う。`)
}

// whileTargetMatches：この効果が1体に置いた記録へ絞りを写す（置き方は中身ごとに分かれるので、置いた後にまとめて写す）。
// whileCondition：置いた記録すべてへ条件を写す（条件が成り立つ間だけ効く。BSC18-032-3）。
// 選択待ちで中断しても、再開は同じ action でここを通るので写し漏れない
const timedEffectHandler: ActionHandler<"timedEffect"> = (ctx, action) => {
    const filter = action.whileTargetMatches
    const condition = action.whileCondition
    const endsOnCardSwap = action.endsOnCardSwap
    if (filter === undefined && condition === undefined && endsOnCardSwap === undefined) return placeTimedEffect(ctx, action)
    const before = new Set(ctx.state.timedEffects)
    placeTimedEffect(ctx, action)
    const placed = ctx.state.timedEffects.filter((r) => !before.has(r))
    for (const r of placed) {
        if (filter !== undefined && r.target.kind === "instance") r.whileTargetMatches = filter
        if (condition !== undefined) r.whileCondition = condition
        if (endsOnCardSwap === true) r.endsOnCardSwap = true
    }
    if (placed.length > 0) refreshLevelAsOverrides(ctx.state)
}

const placeTimedEffect: ActionHandler<"timedEffect"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    // 【強化】（黄）：負の BP（BP-効果）は -1000×n だけ深くする（可変量の amountCounter には足さない）。
    // 置き方（指定・すべて・ルール）は下流の placement がそのまま使う
    if (action.kyokaSettled !== true) {
        const kyoka = bpMinusBonusTotal(state, owner, srcType)
        if (kyoka > 0 && action.content.some((c) => c.type === "bp" && c.amount < 0 && c.amountCounter === undefined)) {
            action = {
                ...action,
                kyokaSettled: true,
                content: action.content.map((c) => (c.type === "bp" && c.amount < 0 && c.amountCounter === undefined ? { ...c, amount: c.amount - kyoka } : c)),
            }
        }
    }
    // 「ゲーム中」はプレイヤーへの記録（noFuuinForPid）と個体への回復不可（P17-EXG03：解決時点で該当する個体だけ）に対応
    if (action.duration === "game" && !action.content.every((c) => c.type === "playerRule" || c.type === "cantRefresh")) {
        log(state, `${sourceName}：この期間と内容の組み合わせは未対応のため発揮しなかった。`)
        return
    }
    // cantRefresh は「このターンの間」「ゲーム中」等でも書ける（個体に付き、効果による回復も止める）。次のリフレッシュ専用の扱いは nextRefresh だけ
    const nextOnly = (c: Content): boolean => (ONLY_NEXT_REFRESH as readonly string[]).includes(c.type) && !(c.type === "cantRefresh" && (action.duration === "turn" || action.duration === "game" || action.duration === "nextOpponentRefreshEnd" || action.duration === "nextOpponentAttackStep" || action.duration === "nextOpponentEndStep"))
    const nextRefreshImmune = action.duration === "nextRefresh" && action.content.every((c) => c.type === "immune")
    if ((action.duration === "nextRefresh") !== (nextRefreshImmune || action.content.every((c) => nextOnly(c) || (c.type === "playerRule" && (c.rule.type === "skipMainStep" || c.rule.type === "skipSteps"))))) {
        log(state, `${sourceName}：この期間と内容の組み合わせは未対応のため発揮しなかった。`)
        return
    }
    // 「このステップ中」はシンボル喪失・シンボル追加のルール、プレイヤー制約（P045 導化姫ブラックスター）、持ち主自身への強制アタック（FW1-17・BS48-X10）に対応
    if (action.duration === "step" && !action.content.every((c) => c.type === "symbolLoss" || c.type === "symbolAdd" || c.type === "playerRule" || c.type === "attackOwnSide")) {
        log(state, `${sourceName}：この期間と内容の組み合わせは未対応のため発揮しなかった。`)
        return
    }
    // 下の振り分けは中身の種類ごとに1つの置き方へ進み、ほかの中身を捨てる。発生源自身に置くときは選択が無いので中身ごとに分けて置く
    // （BS23-064 で「シンボル追加＋ブロックされない」の後者が消えた）。対象を選ぶ形は1回の選択で全部を置く必要があるので分けない
    if (action.target === "self" && new Set(action.content.map((c) => c.type)).size > 1) {
        for (const c of action.content) placeTimedEffect(ctx, { ...action, content: [c] })
        return
    }
    if (action.grandwalkerTarget !== undefined) {
        const gwAttempt = attemptOf(ctx, "other", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
        const candidates = matchingGrandwalkers(state, owner, action.grandwalkerTarget, self)
            .filter((g) => g.pid === owner || resistanceAgainst(state, g.pid, g.inst, { ...gwAttempt, probing: true }) === null)
            .map((g) => g.inst)
        if (candidates.length === 0) {
            log(state, `${sourceName}：対象の創界神ネクサスがいなかった。`)
            return
        }
        let chosen: CardInstance | undefined
        if (action.choosing && ctx.targetInstanceId !== undefined) {
            chosen = candidates.find((g) => g.instanceId === ctx.targetInstanceId)
        } else if (state.interactiveTargets && candidates.length > 1) {
            requestChoice(state, owner, `${sourceName}：対象にする創界神ネクサスを選んでください`, candidates.map((g) => g.instanceId), false, { ...action, choosing: true }, self)
            return
        } else {
            chosen = candidates[0]
        }
        if (!chosen) return
        recordFrom(ctx, { content: action.content, target: { kind: "instance", instanceId: chosen.instanceId }, until: action.duration, ownerPid: owner })
        log(state, `${sourceName}：${getCard(chosen.cardId).name}に期間つき効果を付与した。`)
        return
    }
    if (
        action.filter?.lastTarget === true &&
        action.target !== "lastTargets" &&
        self !== null &&
        state.timedEffects.some(
            (r) => r.target.kind === "instance" && r.target.instanceId === self.instanceId && r.content.some((c) => c.type === "grandwalkerDomainTargetCount" && c.count > 1),
        )
    ) {
        placeLastTargets(ctx, action)
        return
    }
    if (action.target === "nextAttack") {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        recordFrom(ctx, { content: action.content, target: { kind: "nextAttack", pid: rulePid(ctx, action.side) ?? owner, filter }, until: action.duration, ownerPid: owner })
        log(state, `${sourceName}：次にアタックする対象に効果を付与する予約をした。`)
        return
    }
    if (action.content.some((c) => c.type === "braveBpBonusZero" || c.type === "braveCostAs")) {
        placeBraveZero(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "destroyedCoresTo" || c.type === "lifeDamageCoresTo" || c.type === "sourceEffectCoresToTrash")) {
        placeDestroyedCoresTo(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "coresProtected" && "scope" in c && (c.scope === "allField" || c.scope === "opponentFieldAndGrandwalkers"))) {
        placeFieldCoresProtected(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "magicRepeat")) {
        placeMagicRepeat(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "zoneSpiritEffectTax")) { registerZoneSpiritEffectTax(ctx.state, ctx.owner, ctx.opp, ctx.sourceName, action, (e) => recordFrom(ctx, e)); return }
    if (action.content.some((c) => c.type === "nameContainsAs")) { placeNameContainsAs(ctx.state, ctx.owner, ctx.opp, ctx.sourceName, action, (e) => recordFrom(ctx, e)); refreshLevelAsOverrides(ctx.state); return }
    if (action.content.some((c) => c.type === "trashCoreReturnCap" || c.type === "trashCoreReturnMinus")) {
        placeTrashCoreReturnCap(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "lifeLossDeckExcludeGuard")) {
        placeLifeLossDeckExcludeGuard(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "triggerSwap")) {
        placeTriggerSwap(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "symbolAddFromOwn")) {
        placeSymbolAddFromOwn(ctx, action)
        return
    }
    if (action.target !== "lastTargets" && !action.content.some((c) => c.type === "bp") && action.content.some((c) => c.type === "symbolAdd" || c.type === "symbolSet" || c.type === "cost" || c.type === "symbolLoss")) {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        if (action.all && action.content.some((c) => c.type === "symbolLoss")) placeSymbolLossRule(ctx, action, filter)
        else if (action.all && action.content.some((c) => c.type === "symbolSet")) placeSymbolSetRule(ctx, action, filter)
        else if (action.all && action.content.some((c) => c.type === "symbolAdd" || c.type === "cost")) placeRule(ctx, action, filter) // cost の all（LM14-06「自分のアルティメットすべてをコスト6として扱う」）もルール記録。読み側は timedCostSetTo
        else placeSymbolOrCost(ctx, action, filter)
        return
    }
    // 「このターン中、〜のスピリットすべてに“誘発”を与える」＝rule 記録（誘発の側が判定のたびに照合するので、後から出たスピリットにも付く）。
    // 見出しのステップ限定を持つ付与は effectGrant で書く
    if (action.all && action.content.some((c) => c.type === "grantTrigger")) {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        if (action.duration !== "turn" || action.side !== "own") {
            log(state, `${sourceName}：この期間・陣営の指定は未対応のため発揮しなかった。`)
            return
        }
        recordFrom(ctx, { content: action.content.filter((c) => c.type === "grantTrigger"), target: { kind: "rule", pid: owner, filter, ...(self ? { selfInstanceId: self.instanceId } : {}) }, until: "turn", ownerPid: owner })
        log(state, `${sourceName}：このターンの間、条件に合う自分のスピリットすべてに効果を付与した。`)
        return
    }
    if (action.target === "self" && action.content.some((c) => c.type === "opponentMustBlock")) {
        if (!self) return
        // targetKindsGrant：義務の掛かる相手にアルティメットも入れる
        const withUlt = grantedTargetKinds(state, owner, self) !== undefined
        pushInstanceRecord(state, owner, self, action.content.filter(isRecorded).map((c) => (c.type === "opponentMustBlock" && withUlt ? { ...c, includeUltimate: true as const } : c)), action.duration)
        log(state, `${sourceName}：このバトルの間、${getCard(self.cardId).name}のアタックに対し、相手は可能ならば必ずブロックする。`)
        return
    }
    if (!action.all && action.target !== "lastTargets" && action.target !== "event" && action.content.some((c) => c.type === "canBlockWhileRested" || c.type === "grantTrigger" || c.type === "untargetableByOpponentMagic" || (c.type === "immune" && action.side !== "opponent") || c.type === "funsaiMillBonusPerSymbol" || (c.type === "colorless" && action.side === "own") || (c.type === "noBpCompareDestroy" && action.target !== "self") || (c.type === "blockCost" && action.side === "own"))) {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        placeOwnOne(ctx, action, filter)
        return
    }
    if (action.all && action.content.some((c) => c.type === "suppressTrigger")) {
        placeTriggerSuppressionRule(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "compareBy" || c.type === "swapBattleBp" || c.type === "invertBattleWinner" || c.type === "restedNexusEffectsDisabled" || c.type === "noFlashTiming" || (c.type === "coresProtected" && c.battle === "blocker"))) {
        placeBattleCompare(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "countAs")) {
        placeCountAs(ctx, action)
        return
    }
    // 誘発がイベントの主語を対象として渡し、選ぶ数も「すべて」も無い＝「そのスピリット」（ベトール）。選ぶ形（count:1）は下の経路
    if (targetInstanceId !== undefined && action.count === undefined && !action.all && action.content.some((c) => c.type === "bpAs")) {
        placeEventTargetBpAs(ctx, action)
        return
    }
    if (action.content.some((c) => c.type === "battleLock")) {
        placeBattleLock(ctx, action)
        return
    }
    if (action.target !== "lastTargets" && action.content.some((c) => c.type === "unblockable")) {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        placeUnblockable(ctx, action, filter)
        return
    }
    if (action.content.some((c) => c.type === "playerRule")) {
        placePlayerRule(ctx, action)
        return
    }
    if (!action.all && action.target !== "lastTargets" && action.content.some((c) => c.type === "color")) {
        placeColor(ctx, action)
        return
    }
    if (!action.all && action.target !== "lastTargets" && action.content.some((c) => c.type === "level")) {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        placeLevel(ctx, action, filter)
        return
    }
    if (!action.all && action.target !== "lastTargets" && action.content.some((c) => c.type === "keyword")) {
        placeKeyword(ctx, action)
        return
    }
    if (action.target === "lastBuffed") {
        placeLastBuffed(ctx, action)
        return
    }
    if (action.target === "lastTargets") {
        placeLastTargets(ctx, action)
        return
    }
    // target:"event"（BS29-080-1）：解決中の出来事の主語（ヒットさせたアルティメット）に置く。
    // 主語は action.eventTargetInstanceId で運ぶ（withEventTarget が解決時に印を付ける。ctx.targetInstanceId
    // は if の中に入ると落ちるため、ctx だけでは読めない。直接 resolveAction された場合は ctx を使う）
    // 主語がいなければ発揮しない（対象を選ぶ形ではないので聞かない）
    if (action.target === "event") {
        const subjectId = action.eventTargetInstanceId ?? targetInstanceId
        const subject = subjectId !== undefined ? findSpiritAny(state, subjectId)?.inst : undefined
        if (subject === undefined) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        log(state, apply(state, owner, subject, action))
        return
    }
    // いまのバトルでアタックしている自分のスピリット/アルティメット。「このスピリット」と書いていない『アタック時』の
    // 「相手は〜しなければブロックできない」は、発揮したカードが場にいなくてもそのバトルに掛かる（Q23705）
    if (action.target === "battleAttacker") {
        const attackers = battlers(state.players[owner]).filter((s) => isAttacking(state, s.instanceId))
        if (attackers.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        if (targetInstanceId === undefined && tryInteractiveTargetChoice(state, owner, self, `${sourceName}：効果を与えるアタック中のスピリットを選んでください`, attackers, action, null)) return
        const attacker = (targetInstanceId !== undefined ? attackers.find((s) => s.instanceId === targetInstanceId) : undefined) ?? attackers[0]!
        log(state, apply(state, owner, attacker, action))
        return
    }
    if (action.target === "self" && !action.content.some((c) => c.type === "bp")) {
        if (!self) return
        log(state, apply(state, owner, self, action, { ...(ctx.srcInstanceId !== undefined ? { sourceInstanceId: ctx.srcInstanceId } : {}), ...(srcType ? { sourceType: srcType } : {}), ...(srcColors ? { sourceColors: srcColors } : {}) }))
        return
    }
    if (action.target === "self") {
        placeSelfBp(ctx, action)
        return
    }
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    if (action.all) {
        placeRule(ctx, action, filter)
        return
    }
    if (action.content.some((c) => c.type === "bp")) {
        placeBp(ctx, action, filter)
        return
    }
    const candidates = pickEnemyCandidates(
        state,
        opp,
        owner,
        Infinity,
        (s) => !has(state, s, action) && matchesTarget(state, opp, s, filter, self?.instanceId),
        srcColors,
        srcType,
        "other",
        filter,
    )
    if (action.count === "any") {
        placeAny(ctx, action, candidates)
        return
    }
    const srcCardId = state.currentEffectSource?.cardId ?? self?.cardId
    const srcInfo = {
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
        ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
    }
    // 呼び出し側が個体を直接渡してきたとき（選択の再開ではない）
    if (targetInstanceId !== undefined && !action.choosing && !action.picked) {
        const found = candidates.find((s) => s.instanceId === targetInstanceId)
        if (found) recordTargets(state, [found.instanceId])
        log(state, found ? apply(state, owner, found, action, srcInfo, self) : `${sourceName}：対象がいなかった。`)
        return
    }
    const count =
        action.countCounter !== undefined
            ? countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType)
            : (action.count ?? 1)
    if (count <= 0 || candidates.length === 0) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const { countCounter: _cc, ...rest } = action
    const candidateIds = candidates.map((s) => s.instanceId)
    let ids: string[] | null
    if (state.interactiveTargets) {
        ids = pickTargets(ctx, { ...rest, count }, {
            candidates: candidateIds,
            count,
            upTo: false,
            prompt: `${sourceName}：${contentLabel(action)}ようにする相手のスピリットを選んでください`,
            verb: "指定する",
        })
    } else {
        // 非対話時は実効BP最大から順に選ぶ
        ids = [...candidates].sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a)).slice(0, count).map((s) => s.instanceId)
    }
    if (ids === null) return
    const settled = settleTargets(ctx, { ...rest, count }, ids, candidateIds, attemptOf(ctx, "other", "targeted"))
    if (settled === null) return
    if (settled.length > 0) recordTargets(state, settled)
    for (const id of settled) {
        const s = candidates.find((c) => c.instanceId === id)
        if (s) log(state, apply(state, owner, s, action, srcInfo, self))
    }
}

// 「好きなだけ指定する」：候補を押すたびに選ぶ／外すを切り替え、確定で掛ける。非対話は候補すべてに掛ける
function placeAny(ctx: Parameters<ActionHandler<"timedEffect">>[0], action: TimedEffect, candidates: CardInstance[]): void {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    const ids = candidates.map((s) => s.instanceId)
    let chosen = (action.chosenIds ?? []).filter((id) => ids.includes(id))
    // anyMax：「N体まで」の上限（BS18-033）。上限に達したら、選んだものを外す操作だけ受け付ける
    const max = action.anyMax ?? Infinity
    // 付け替えの答えでの再入：選び終えた集合は picked が持つ（targetInstanceId は付け替え先の答え）
    if (action.picked) chosen = action.picked.ids
    else if (action.choosing && targetInstanceId !== undefined) {
        if (chosen.includes(targetInstanceId)) chosen = chosen.filter((id) => id !== targetInstanceId)
        else if (chosen.length < max) chosen = [...chosen, targetInstanceId]
    }
    if (action.picked) {
        // 確定済み
    } else if (!state.interactiveTargets) {
        // 非対話は実効BP最大から上限まで
        chosen = [...candidates].sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a)).slice(0, max).map((s) => s.instanceId)
    } else if (!(action.choosing && targetInstanceId === undefined) && candidates.length > 0) {
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：${contentLabel(action)}ようにする相手のスピリットを選んでください（${max === Infinity ? "" : `${max}体まで。`}選んだものをもう一度押すと外れます）`,
            candidates: ids,
            selectedIds: chosen,
            skipLabel: chosen.length > 0 ? `これで確定する（${chosen.length}体）` : "指定しない",
            optional: true,
            resolveOnSkip: true,
            action: { ...action, choosing: true, chosenIds: chosen },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    if (chosen.length === 0) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const settled = settleTargets(ctx, action, chosen, ids, attemptOf(ctx, "other", "targeted"))
    if (settled === null) return
    for (const id of settled) {
        const s = candidates.find((c) => c.instanceId === id)
        if (s) log(state, apply(state, owner, s, action, undefined, self))
    }
}

const handlers = {
    timedEffect: timedEffectHandler,
} satisfies Partial<ActionRegistry>

export default handlers
