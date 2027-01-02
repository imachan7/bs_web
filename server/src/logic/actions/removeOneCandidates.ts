// removeOneOfAnyType の候補収集と耐性判定（ハンドラ本体 battleFlow.ts と
// 同時指定 simultaneousPickFirst.ts が同じ候補を見るための共有部）
import { battlers, effectiveBp, instColors, instFamilies } from "../../../../shared/rules"
import { instanceSymbolCount } from "../../../../shared/rules/symbols"
import { isImajinBrave } from "../../../../shared/rules/imajin"
import { nonGrandwalkerCombinedBraves } from "../../../../shared/rules/sagaBrave"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import type { CardInstance, EffectAction } from "../../type"
import { getCard, log } from "../GameState"
import { destroyCombinedBraves, destroyNexus, destroySpirit, resistanceAgainst } from "../EffectModules"
import { destroyGrandwalkerTargets, grandwalkerDestroyCandidates } from "../grandwalker/cores"
import { lastDestroyedCountOf, recordDestroyedCount } from "../record"
import { targetableNexuses, targetableSpirits } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionCtx } from "./types"

export type RemoveOneAction = Extract<EffectAction, { type: "removeOneOfAnyType" }>

export function removeOneResistance(
    ctx: ActionCtx,
    action: RemoveOneAction,
    chosen: CardInstance,
    braves: CardInstance[],
    scope: "targeted" | "area",
    probing: boolean,
) {
    const { state, opp } = ctx
    const op = action.mode === "destroy" ? "destroy" : "bounce"
    const hosts = braves.some((b) => b.instanceId === chosen.instanceId)
        ? battlers(state.players[opp]).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === chosen.instanceId))
        : []
    for (const h of hosts.length > 0 ? hosts : [chosen]) {
        const r = resistanceAgainst(state, opp, h, probing ? { ...attemptOf(ctx, op, scope), probing: true } : attemptOf(ctx, op, scope))
        if (r !== null) return r
    }
    return null
}

export function collectRemoveOneCandidates(
    ctx: ActionCtx,
    action: RemoveOneAction,
    scope: "targeted" | "area",
): { candidates: CardInstance[]; spirits: CardInstance[]; braves: CardInstance[]; nexuses: CardInstance[]; grandwalkers: CardInstance[] } {
    const { state, owner, opp, self } = ctx
    const oppPlayer = state.players[opp]
    const types: string[] = action.types ?? ["spirit", "brave", "nexus"]
    const op = action.mode === "destroy" ? "destroy" : "bounce"
    // types:["brave"]のみ（"spirit"を含まない）指定時は、field.spiritsのうち**ブレイヴカードだけ**
    // （スピリット状態のブレイヴ）を候補に含める。"spirit"も指定されていれば従来どおり全スピリットが
    // 候補になる（ブレイヴ型も自然に含まれるので二重管理にはならない。BS13-X06巨人勇者ペルセウス：
    // 「相手のスピリット状態のブレイヴ1体か、相手の合体スピリットのブレイヴ1つを破壊する」＝types:["brave"]のみ）。
    // "combinedBrave"は合体中のブレイヴだけを候補にする（BS41-015）
    const imajinMatch = (c: CardInstance): boolean => (action.imajinOnly !== true || isImajinBrave(c.cardId)) && (action.braveFamilyExclude === undefined || !instFamilies(c).includes(action.braveFamilyExclude))
    const spirits = (
        types.includes("spirit")
            ? targetableSpirits(state, opp)
            : types.includes("brave")
              ? targetableSpirits(state, opp, (sp) => getCard(sp.cardId).type === "brave")
              : []
    ).filter(imajinMatch)
    const ultimates = types.includes("ultimate") && action.imajinOnly !== true ? targetableSpirits(state, opp, undefined, { kinds: ["ultimate"] }) : []
    const braves = (types.includes("brave") || types.includes("combinedBrave") ? nonGrandwalkerCombinedBraves(oppPlayer) : []).filter(imajinMatch)
    const nexuses = types.includes("nexus") && action.imajinOnly !== true ? targetableNexuses(state, opp) : []
    const battlerCandidates = [...spirits, ...ultimates]
    let candidates: CardInstance[] = [...battlerCandidates, ...braves, ...nexuses]
    // sameColorAsEventSubject（BS43-078-1）：誘発時に colors へ解決された色集合と共通する色を持つ対象だけ
    if (action.colors !== undefined) {
        const wantColors = action.colors
        candidates = candidates.filter((c) => wantColors.some((col) => instColors(c).includes(col)))
    }
    // maxBpFromSelf（BS12-003鎧竜人ガストン）：selfの実効BP以下のみ（ネクサスはBPが無いので対象外になる）
    if (action.maxBpFromSelf && self) {
        const selfBp = effectiveBp(state, owner, self)
        const nexusIds = new Set(nexuses.map((n) => n.instanceId))
        candidates = candidates.filter(
            (c) => !nexusIds.has(c.instanceId) && effectiveBp(state, opp, c) <= selfBp,
        )
    }
    // symbolCount（CB16-009-e2）：現在のシンボル数がちょうど一致するもののみ
    if (action.symbolCount !== undefined) {
        candidates = candidates.filter((c) => instanceSymbolCount(c) === action.symbolCount)
    }
    // 【装甲】・「相手の効果を受けない」などで届かないものは候補にしない（2026-11-11 監査で発見。候補列挙では支払いを伴う耐性を聞かない）。
    // 合体中のブレイヴへの効果はホストの耐性を見る（CONFIRMED_RULES 233行目。左右合体中の異魔神は片方のホストでも耐性を持てば防ぐ）
    candidates = candidates.filter((c) => removeOneResistance(ctx, action, c, braves, scope, true) === null)
    // 創界神ネクサスは grandwalkerDestroyCandidates で耐性・待機・系統除外・【転神】を判定済み（通常のネクサス対象外チェックとは別経路）
    let grandwalkers: CardInstance[] = []
    if (types.includes("grandwalker") && action.mode === "destroy" && action.imajinOnly !== true && action.maxBpFromSelf !== true) {
        const sourceType = ctx.srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined)
        const sourceColors =
            state.currentEffectSource?.colors ??
            (ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined)
        const sourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
        const sourceInstanceId = self?.instanceId ?? state.currentEffectSource?.instanceId
        grandwalkers = grandwalkerDestroyCandidates(
            state,
            owner,
            { type: "destroyGrandwalker", side: "opponent", count: 1, filter: action.grandwalkerFilter ?? null },
            { type: sourceType, colors: sourceColors, cardId: sourceCardId, instanceId: sourceInstanceId },
        ).map((x) => x.m)
        if (action.colors !== undefined) {
            const wantColors = action.colors
            grandwalkers = grandwalkers.filter((c) => wantColors.some((col) => instColors(c).includes(col)))
        }
        candidates = [...candidates, ...grandwalkers]
    }
    // 破壊待機状態のカードは、そこからさらに破壊されない（TIMING_CHART §1.5）
    if (op === "destroy") candidates = candidates.filter((c) => !isTrashWaiting(c))
    return { candidates, spirits: battlerCandidates, braves, nexuses, grandwalkers }
}

// removeOneOfAnyType で選んだ創界神ネクサスを destroyGrandwalkerTargets 経由で破壊する
export function destroyRemoveOneGrandwalkers(ctx: ActionCtx, action: RemoveOneAction, gws: CardInstance[]): void {
    if (gws.length === 0) return
    const { state, owner, opp, self, sourceName } = ctx
    const sourceType = ctx.srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined)
    const sourceColors =
        state.currentEffectSource?.colors ??
        (ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined)
    const sourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
    const sourceInstanceId = self?.instanceId ?? state.currentEffectSource?.instanceId
    const sourceIsGrandwalker =
        ctx.usedVia === "grandwalkerSkill" ||
        ctx.fromGrandwalkerSkill !== undefined ||
        (ctx.sourceCardId !== undefined && getCard(ctx.sourceCardId).nexusKind === "grandwalker") ||
        (self !== null && getCard(self.cardId).nexusKind === "grandwalker")
    const piercesTenshinOnly =
        action.grandwalkerFilter !== undefined &&
        action.grandwalkerFilter !== null &&
        "piercesTenshinOnly" in action.grandwalkerFilter &&
        action.grandwalkerFilter.piercesTenshinOnly === true
    const destroyed = destroyGrandwalkerTargets(
        state,
        owner,
        gws.map((m) => ({ pid: opp, m })),
        sourceName,
        sourceIsGrandwalker,
        sourceType,
        sourceColors,
        sourceCardId,
        sourceInstanceId,
        piercesTenshinOnly,
    )
    if (destroyed > 0) recordDestroyedCount(state, lastDestroyedCountOf(state) + destroyed)
}

// removeOneOfAnyType の複数対象（all または複数選択）をまとめて同時に破壊する
export function destroyRemoveOneSimultaneous(
    ctx: ActionCtx,
    action: RemoveOneAction,
    chosenList: CardInstance[],
    spirits: CardInstance[],
    braves: CardInstance[],
    grandwalkers: CardInstance[],
    scope: "targeted" | "area",
): void {
    const { state, opp, sourceName, destroyContext } = ctx
    const oppPlayer = state.players[opp]
    const spiritIds = new Set(spirits.map((s) => s.instanceId))
    const braveIds = new Set(braves.map((b) => b.instanceId))
    const gwIds = new Set(grandwalkers.map((g) => g.instanceId))
    const passedBraves: { host: CardInstance; brave: CardInstance }[] = []
    const passedSpirits: CardInstance[] = []
    const passedNexuses: CardInstance[] = []
    const passedGrandwalkers: CardInstance[] = []
    for (const c of chosenList) {
        if (gwIds.has(c.instanceId)) {
            passedGrandwalkers.push(c)
            continue
        }
        const resisted = removeOneResistance(ctx, action, c, braves, scope, false)
        if (resisted) {
            log(state, `${sourceName}：${getCard(c.cardId).name}は${resisted.label}により効果を受けない。`)
            continue
        }
        if (spiritIds.has(c.instanceId)) passedSpirits.push(c)
        else if (braveIds.has(c.instanceId)) {
            const host = battlers(oppPlayer).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === c.instanceId))
            if (host) passedBraves.push({ host, brave: c })
        } else {
            passedNexuses.push(c)
        }
    }
    if (passedBraves.length > 0) destroyCombinedBraves(state, opp, passedBraves, destroyContext)
    for (const sp of passedSpirits) {
        const ok = destroySpirit(state, opp, sp.instanceId, "destroy", destroyContext)
        if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
    }
    for (const nx of passedNexuses) {
        const ok = destroyNexus(state, opp, nx.instanceId, destroyContext)
        if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
    }
    destroyRemoveOneGrandwalkers(ctx, action, passedGrandwalkers)
}
