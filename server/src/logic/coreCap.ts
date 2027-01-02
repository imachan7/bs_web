// 継続効果 coreCap（【虚空域】BS43-X02。Q7025〜Q7026・Q7032・Q30234）：
// 対象のスピリット上のコアが上限 max を超えているとき、max 個になるまで持ち主のリザーブへ戻す。
// ルール処理（settleRuleProcessing）から1か所だけ呼ぶ（コアを置く個別の経路には書かない）。
// [ソウルコア]が乗っているときだけ、残すかどうかを持ち主に聞く（CHOOSER_RULES）。
import { noteCoverage } from "../../../shared/coverage"
import { battlers, boardResistanceAgainst, currentLevel, effectSources, instColors, matchesTarget, resolveSelfRelative } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { isWaiting } from "../../../shared/rules/waiting"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { getCard, log, opponentOf, suspend } from "./GameState"
import { moveSoulCore, soulCoreOnInstance } from "./soulCore"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { refreshLevelAsOverrides } from "./state/continuous"

type CoreCapEffect = Extract<EffectDef, { kind: "coreCap" }>

// 継続効果 coreCap による超過コアをリザーブへ戻す。
// 1体ごとに継続効果を組み直し、変化が無くなるまで繰り返す（選択待ちが立ったら回答後の settleRuleProcessing で続きを見る）
export function enforceCoreCaps(state: GameState): void {
    for (let guard = 0; guard < 20; guard++) {
        if (state.winner || state.pendingChoice) return
        const hit = findCoreCapExcess(state)
        if (!hit) return
        const { targetPid, inst, max, effect } = hit
        noteCoverage(effect, "coreCap")
        const player = state.players[targetPid]
        if (state.interactiveTargets && max >= 1 && soulCoreOnInstance(player, inst.instanceId)) {
            suspend(state, {
                pid: targetPid,
                kind: "option",
                prompt: `${getCard(inst.cardId).name}のコアを${String(max)}個にします。[ソウルコア]を残しますか？`,
                candidates: [],
                options: ["[ソウルコア]を残す", "[ソウルコア]をリザーブに置く"],
                optional: false,
                action: { type: "noop" },
                selfInstanceId: inst.instanceId,
                coreCapSoulPick: { ownerPid: targetPid, instanceId: inst.instanceId, max },
            })
            return
        }
        applyCoreCapExcess(state, targetPid, inst, max, max >= 1)
    }
}

// C15A-14（CB15-024・Q14424）：対象スピリットに掛かっている coreCap の最小上限（掛かっていなければ null）
export function coreCapMaxForSpirit(state: GameState, targetPid: PlayerId, inst: CardInstance): { max: number; effect: CoreCapEffect } | null {
    if (isWaiting(inst)) return null
    const oppPid = opponentOf(targetPid)
    const sources = effectSources(state, oppPid)
    let best: { max: number; effect: CoreCapEffect } | null = null
    for (const src of sources) {
        const level = currentLevel(src).level
        const srcType = getCard(src.cardId).type
        const srcColors = instColors(src)
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "coreCap") continue
            if (e.side !== "opponent") continue
            if (!entryActive(state, oppPid, src, e, level)) continue
            if (!matchesTarget(state, targetPid, inst, resolveSelfRelative(e.filter, src), src.instanceId)) continue
            if (
                boardResistanceAgainst(state, targetPid, inst, {
                    op: "coreRemove",
                    scope: "area",
                    actorPid: oppPid,
                    sourceType: srcType,
                    sourceColors: srcColors,
                    sourceInstanceId: src.instanceId,
                    sourceCardId: src.cardId,
                }) !== null
            ) {
                continue
            }
            if (best === null || e.max < best.max) best = { max: e.max, effect: e }
        }
    }
    return best
}

function findCoreCapExcess(state: GameState): { targetPid: PlayerId; inst: CardInstance; max: number; effect: CoreCapEffect } | null {
    for (const targetPid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of battlers(state.players[targetPid])) {
            const best = coreCapMaxForSpirit(state, targetPid, inst)
            if (best !== null && inst.cores > best.max) return { targetPid, inst, max: best.max, effect: best.effect }
        }
    }
    return null
}

// 超過したコアを持ち主のリザーブへ戻す（トラッシュではない）。[ソウルコア]の残し方は keepSoulCore で決める
export function applyCoreCapExcess(state: GameState, ownerPid: PlayerId, inst: CardInstance, max: number, keepSoulCore: boolean): void {
    const excess = inst.cores - max
    if (excess <= 0) return
    const player = state.players[ownerPid]
    const moveSoul = soulCoreOnInstance(player, inst.instanceId) && (!keepSoulCore || max === 0)
    if (moveSoul) moveSoulCore(player, { zone: "reserve" }, inst)
    const normalExcess = excess - (moveSoul ? 1 : 0)
    if (normalExcess > 0) {
        inst.cores -= normalExcess
        player.reserve += normalExcess
    }
    log(state, `${player.name}の${getCard(inst.cardId).name}のコア${String(excess)}個をリザーブに置いた（コア上限${String(max)}個）。`)
    refreshLevelAsOverrides(state)
    if (moveSoul) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}
