// removeOneOfAnyType の候補収集と耐性判定（ハンドラ本体 battleFlow.ts と
// 同時指定 simultaneousPickFirst.ts が同じ候補を見るための共有部）
import { battlers, effectiveBp, instColors } from "../../../../shared/rules"
import { isImajinBrave } from "../../../../shared/rules/imajin"
import { nonGrandwalkerCombinedBraves } from "../../../../shared/rules/sagaBrave"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import type { CardInstance, EffectAction } from "../../type"
import { getCard } from "../GameState"
import { resistanceAgainst } from "../EffectModules"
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
): { candidates: CardInstance[]; spirits: CardInstance[]; braves: CardInstance[]; nexuses: CardInstance[] } {
    const { state, owner, opp, self } = ctx
    const oppPlayer = state.players[opp]
    const types = action.types ?? ["spirit", "brave", "nexus"]
    const op = action.mode === "destroy" ? "destroy" : "bounce"
    // types:["brave"]のみ（"spirit"を含まない）指定時は、field.spiritsのうち**ブレイヴカードだけ**
    // （スピリット状態のブレイヴ）を候補に含める。"spirit"も指定されていれば従来どおり全スピリットが
    // 候補になる（ブレイヴ型も自然に含まれるので二重管理にはならない。BS13-X06巨人勇者ペルセウス：
    // 「相手のスピリット状態のブレイヴ1体か、相手の合体スピリットのブレイヴ1つを破壊する」＝types:["brave"]のみ）。
    // "combinedBrave"は合体中のブレイヴだけを候補にする（BS41-015）
    const imajinMatch = (c: CardInstance): boolean => action.imajinOnly !== true || isImajinBrave(c.cardId)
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
    // 【装甲】・「相手の効果を受けない」などで届かないものは候補にしない（2026-11-11 監査で発見。候補列挙では支払いを伴う耐性を聞かない）。
    // 合体中のブレイヴへの効果はホストの耐性を見る（CONFIRMED_RULES 233行目。左右合体中の異魔神は片方のホストでも耐性を持てば防ぐ）
    candidates = candidates.filter((c) => removeOneResistance(ctx, action, c, braves, scope, true) === null)
    // 破壊待機状態のカードは、そこからさらに破壊されない（TIMING_CHART §1.5）
    if (op === "destroy") candidates = candidates.filter((c) => !isTrashWaiting(c))
    return { candidates, spirits: battlerCandidates, braves, nexuses }
}
