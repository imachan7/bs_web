// 効果による召喚・配置で、置くコアの数（Lv）を選ばせる。選ぶのは支払いの時点（場に出す前。2026-11-11 ユーザー決定）
import { cardCoreIntakeSelfOnly } from "../../../shared/rules/coreIntake"
import type { CardData, CardInstance, EffectAction, GameState, PaySource, PlayerId } from "../type"
import { costPayPlan } from "./EffectModules"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"
import { suspend } from "./GameState"
import { summonLevels, summonMinCores } from "../../../shared/rules/summonLevelCost"
import { normalReserveOf, soulCoreInReserve } from "./soulCore"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { battlers, instLevels } from "../../../shared/rules/level"
import { onsokuFieldCoreCap } from "../../../shared/rules/flashSummon"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { costSpendableOn } from "./coreGate"

// 効果による召喚の「払えるか」と「おまかせの払い方」は、すべてこれを通す（選択肢・召喚できるかの判定・自動の支払いの基準を揃える。#437 R9-2）。
// 維持コアを残して払えればその払い方、払えなければ味方を0個にして消滅させる払い方（通常の召喚と同じ）。
// 以前は選択肢が消滅払いを数え、自動の支払いは数えなかったため、出した選択肢を自動では払えず止まった
// fieldCap＝フィールドのコアを使える上限（【音速】の置くコア＋余分コスト。onsokuFieldCoreCap。#2538）。省略時は上限なし
export function summonPayPlan(state: GameState, pid: PlayerId, need: number, reserveOnly = false, requireSoulForCost = false, sourceKeep?: SourceCoreKeep, maintainCores = 0, fieldCap?: number): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    if (requireSoulForCost) {
        // [ソウルコア]をコストとしてトラッシュに置く召喚は opponentNoSoulCoreToTrash（BS49-073・BS51-075）で止まる
        if (soulCoreToTrashBlocked(state, pid)) return null
        if (need < 1) return null
        const player = state.players[pid]
        if (soulCoreInReserve(player)) {
            const rest = summonPayPlan(state, pid, need - 1, reserveOnly, false, sourceKeep, 0, fieldCap)
            return rest ? { paySources: rest.paySources, soulFromReserve: true } : null
        }
        if (reserveOnly || (fieldCap !== undefined && fieldCap < 1) || player.soulCore === null || player.soulCore.zone !== "instance") return null
        const scId = player.soulCore.instanceId
        const scInst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === scId)
        if (sourceKeep !== undefined && scId === sourceKeep.instanceId && (scInst === undefined || scInst.cores - 1 < sourceKeep.keepCores)) return null
        const base = costPayPlan(state, pid, need, sourceKeep, false, fieldCap)
        if (!base) return null
        const hit = base.paySources.find((p) => p.instanceId === scId)
        if (hit) {
            return { paySources: base.paySources.map((p) => (p.instanceId === scId ? { ...p, includeSoulCore: true } : p)), soulFromReserve: false }
        }
        const rest = costPayPlan(state, pid, need - 1, sourceKeep !== undefined && scId === sourceKeep.instanceId ? { ...sourceKeep, keepCores: sourceKeep.keepCores + 1 } : sourceKeep, false, fieldCap === undefined ? undefined : fieldCap - 1)
        if (!rest) return null
        const exist = rest.paySources.find((p) => p.instanceId === scId)
        const paySources = exist
            ? rest.paySources.map((p) => (p.instanceId === scId ? { ...p, count: p.count + 1, includeSoulCore: true } : p))
            : [{ instanceId: scId, count: 1, includeSoulCore: true }, ...rest.paySources]
        return { paySources, soulFromReserve: false }
    }
    if (reserveOnly) {
        if (normalReserveOf(state.players[pid]) >= need) return { paySources: [], soulFromReserve: false }
        return soulCoreInReserve(state.players[pid]) && state.players[pid].reserve >= need && (maintainCores >= 1 || !soulCoreToTrashBlocked(state, pid)) ? { paySources: [], soulFromReserve: true } : null
    }
    return costPayPlan(state, pid, need, sourceKeep, maintainCores >= 1, fieldCap)
}

// 置けるコアの数の選択肢。ボイドの通行料（BS22-012）はリザーブから払うので、リザーブが足りなければ候補なし
// fieldCapSurcharge＝【音速】で置くコア以外にフィールドから使える数（余分コスト）。上限は置く数ごとに
// onsokuFieldCoreCap(置く数, fieldCapSurcharge) で決まる（置く数が増えれば上限も増える。Q1026・#2538）
export function summonCoreOptions(state: GameState, pid: PlayerId, card: CardData, cost: number, reserveOnly = false, requireSoulForCost = false, sourceKeep?: SourceCoreKeep, lv1CostZero = false, maxPlaceCores?: number, fieldCapSurcharge?: number): { level: number; cores: number }[] {
    if (requireSoulForCost && cost < 1) return []
    const toll = summonVoidToll(state, card, pid, undefined)
    if (!voidTollPayable(state, pid, toll)) return []
    // 置く数は Lv の境目に限らない。効果による召喚はアタックステップでも起き、後からコアを動かせないため（2026-11-12 ユーザー指摘）
    const levels = [...summonLevels(state, pid, card)].sort((a, b) => a.cores - b.cores)
    const min = lv1CostZero ? 0 : summonMinCores(state, pid, card)
    if (min > 0 && cardCoreIntakeSelfOnly(card.cardId)) return []
    const options: { level: number; cores: number }[] = []
    for (let n = min; (maxPlaceCores === undefined || n <= maxPlaceCores) && summonPayPlan(state, pid, cost + n + toll, reserveOnly, requireSoulForCost, sourceKeep, n, fieldCapSurcharge === undefined ? undefined : onsokuFieldCoreCap(n, fieldCapSurcharge)) !== null; n++) {
        options.push({ level: levels.filter((l) => l.cores <= n).at(-1)?.level ?? levels[0]!.level, cores: n })
        if (cardCoreIntakeSelfOnly(card.cardId)) break
    }
    return options
}

export function summonCoreLabel(o: { level: number; cores: number }): string {
    return `コア${o.cores}個（Lv${o.level}）`
}

// 置くコア・コストの出どころに選択が残っているか（場のコアを回せる／[ソウルコア]を充てられる）。
// 数が1択でも出どころは選べるので、近道で聞かずに進めてよいのは選択が何も残っていないときだけ（#2358）
function hasCoreSourceChoice(state: GameState, pid: PlayerId, reserveOnly: boolean, fieldCap?: number): boolean {
    const player = state.players[pid]
    const soul = player.soulCore
    if (soul !== null && (soul.zone === "reserve" || (!reserveOnly && fieldCap !== 0 && soul.zone === "instance"))) return true
    if (reserveOnly || fieldCap === 0) return false
    return [...battlers(player), ...player.field.nexuses].some((inst) => costSpendableOn(state, pid, inst) > 0)
}

// Lv が2つ以上選べる、またはリザーブだけでは足りないとき、支払い待ち（effectCostPay）を立てて true。
// 答えを受けた choice.ts が、選ばれた Lv のコア数を resume の placeCores に入れて再開する。非対話は立てない（維持コアだけ置く）
export function askSummonCores(state: GameState, pid: PlayerId, card: CardData, cost: number, resume: EffectAction, surcharge = false, reserveOnly = false, declinable = false, requireSoulForCost = false, sourceKeep?: SourceCoreKeep, forceAsk = false, lv1CostZero = false, maxPlaceCores?: number, fieldCapSurcharge?: number): boolean {
    if (!state.interactiveTargets) return false
    const options = summonCoreOptions(state, pid, card, cost, reserveOnly, requireSoulForCost, sourceKeep, lv1CostZero, maxPlaceCores, fieldCapSurcharge)
    const first = options[0]
    if (first === undefined) return false
    const toll = summonVoidToll(state, card, pid, undefined)
    const fieldCapOf = (cores: number) => fieldCapSurcharge === undefined ? undefined : onsokuFieldCoreCap(cores, fieldCapSurcharge)
    if (!forceAsk && !requireSoulForCost && options.length < 2 && normalReserveOf(state.players[pid]) >= cost + first.cores + toll && !(cost + first.cores + toll > 0 && hasCoreSourceChoice(state, pid, reserveOnly, fieldCapOf(first.cores)))) return false
    suspend(state, {
        pid,
        kind: "option",
        candidates: [],
        prompt: `${card.name}：置くコアの数を選んでください`,
        options: options.map(summonCoreLabel),
        stepper: true,
        optional: declinable,
        ...(declinable ? { skipLabel: card.type === "nexus" ? "配置しない" : "召喚しない" } : {}),
        action: resume,
        // 再開後も「この効果で召喚された」を判定できるよう、発生源を引き継ぐ
        selfInstanceId: state.currentEffectSource?.pid === pid ? state.currentEffectSource.instanceId ?? null : null,
        effectCostPay: { pid, need: cost, sourceCardId: card.cardId, keep: first.cores, keepByOption: options.map((o) => o.cores), suggestByOption: options.map((o) => summonPayPlan(state, pid, cost + o.cores + toll, reserveOnly, requireSoulForCost, sourceKeep, o.cores, fieldCapOf(o.cores))!.paySources), ...(toll > 0 ? { tollKeep: toll } : {}), ...(surcharge ? { surcharge: true as const } : {}), ...(reserveOnly ? { reserveOnly: true as const } : {}), ...(fieldCapSurcharge !== undefined ? { fieldCapByOption: options.map((o) => onsokuFieldCoreCap(o.cores, fieldCapSurcharge)) } : {}), ...(sourceKeep !== undefined ? { sourceKeep } : {}), ...(requireSoulForCost ? { requireSoulCore: true as const } : {}) },
    })
    return true
}

// summon / moveCards の sourceKeepLevel（発生源の維持 Lv）を、支払い計画が読む下限に解く。
// 発生源が場にいない・その Lv が無いときは下限なし（データの誤りは validate:cards 側で拾う）
export function sourceKeepOf(self: CardInstance | null, level: number | undefined): SourceCoreKeep | undefined {
    if (self === null || level === undefined) return undefined
    const keepCores = instLevels(self).find((l) => l.level === level)?.cores
    return keepCores === undefined ? undefined : { instanceId: self.instanceId, keepCores }
}
