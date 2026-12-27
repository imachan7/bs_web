// 【蹴撃】の判定
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { combinedGateOk, entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardInstance, GameState, PlayerId } from "../../type"
import { currentLevel, getCard } from "../GameState"
import { bravesOf, countSymbols, effectActiveAtLevel, effectSources, battlers, hostKindOf, timedKeywords } from "../../../../shared/rules"
import { continuousKeywordGrantCount } from "../EffectModules"

// 持ち主のフィールドに kyoshuOnBlock（BS07蹴撃の戦場跡Lv2）が有効な発生源があるか。
// hasFunsaiOnBlock と同型だが、phase 指定（相手のアタックステップ限定）を持つ
export function hasKyoshuOnBlock(state: GameState, ownerPid: PlayerId): boolean {
    const player = state.players[ownerPid]
    const sources = [...battlers(player), ...nexusInstances(player)]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "kyoshuOnBlock") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            noteCoverage(effect, "kyoshuOnBlock")
            return true
        }
    }
    return false
}

export type KyoshuKeyword = "kyoshu" | "daikyoshu"

// 【強襲：N】/【大強襲：N】の上限回数。合体しているブレイヴ側にだけ書かれている場合（BS10バズーカ・アームズ）と、
// 継続付与（keywordGrant）の両方を見て大きい方を採る。持たなければ 0
export function kyoshuLimitOf(state: GameState, owner: PlayerId, self: CardInstance, keyword: KyoshuKeyword = "kyoshu"): number {
    let staticLimit = 0
    for (const src of [self, ...bravesOf(state.players[owner], self)]) {
        const srcLevel = currentLevel(src).level
        const entry = getCard(src.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === keyword &&
                effectActiveAtLevel(e.levels, srcLevel) &&
                // 右合体時・左合体時は、その側に合体しているホストだけ（SJ16-12）
                (src === self || combinedGateOk(state, owner, src, e, self)) &&
                // ブレイヴ側の hostKinds は合体先の種別が合うときだけ数える（spiritHasKeyword の合流と同じ読み。Q20486）
                (src === self || e.hostKinds === undefined || e.hostKinds.includes(hostKindOf(state, owner, self))),
        )
        if (entry && entry.kind === "keyword") staticLimit = Math.max(staticLimit, entry.count ?? 1)
    }
    const timedLimit = Math.max(0, ...timedKeywords(state, self).filter((k) => k.keyword === keyword).map((k) => k.count ?? 1))
    return Math.max(staticLimit, timedLimit, continuousKeywordGrantCount(state, owner, self, keyword))
}

export function kyoshuUsedOf(state: GameState, self: CardInstance, keyword: KyoshuKeyword = "kyoshu"): number {
    if (self.kyoshuUsed?.turn !== state.turn) return 0
    return keyword === "kyoshu" ? self.kyoshuUsed.count : (self.kyoshuUsed.byKeyword?.[keyword] ?? 0)
}

export function setKyoshuUsed(state: GameState, self: CardInstance, keyword: KyoshuKeyword, count: number): void {
    const rec = self.kyoshuUsed?.turn === state.turn ? self.kyoshuUsed : { turn: state.turn, count: 0 }
    if (keyword === "kyoshu") rec.count = count
    else (rec.byKeyword ??= {})[keyword] = count
    self.kyoshuUsed = rec
}

// 【強襲】のコストの代替支払い（kind:"kyoshuAlternativePayGrant"）のうち今有効な付与。
// phaseTurn の turn は発生源の持ち主から見る（P055 は両者のアタックステップ、BS32-051-2 は自分のアタックステップ）。
// 代替 cost が今払えるかは pay.ts が canPayResolve（発生源を self として）で見る。ここでは有効かどうかだけ
export function kyoshuAlternativePays(
    state: GameState,
    ownerPid: PlayerId,
    keyword: "kyoshu" | "daikyoshu" | "chokyoshu",
): { source: CardInstance; effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "kyoshuAlternativePayGrant" }> }[] {
    const out: ReturnType<typeof kyoshuAlternativePays> = []
    for (const source of battlers(state.players[ownerPid])) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "kyoshuAlternativePayGrant") continue
            // 付与が対象にする効果名の範囲（BS43-RV028 は【超強襲】まで。Q7115）
            if (!effect.forKeywords.includes(keyword)) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            const pt = effect.phaseTurn
            if (pt && (state.phase !== pt.phase || (pt.turn !== "both" && (pt.turn === "own") !== (state.turnPlayer === ownerPid)))) continue
            noteCoverage(effect, "kyoshuAlternativePayGrant")
            out.push({ source, effect })
        }
    }
    return out
}

// このスピリットの【大強襲】で破棄する枚数への加算（kind:"daikyoshuMillBonus"。BS43-RV031-3）。
// funsaiBonusTotal と同じく effectSources 経由で貸与にも対応する
export function daikyoshuMillBonusTotal(state: GameState, ownerPid: PlayerId, spirit: CardInstance): number {
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "daikyoshuMillBonus") continue
            if (source.instanceId !== spirit.instanceId) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "daikyoshuMillBonus")
            total += countSymbols(state.players[ownerPid], [effect.amountPerSymbolColor])
        }
    }
    return total
}

// このスピリットの【強襲】/【大強襲】/【超強襲】で疲労させる対象に自分の創界神ネクサスも含めるか（kind:"kyoshuIncludeGrandwalker"。BS45-061 Lv2・BSC32-020 神域）。
// 複数枚が有効なときは「いずれかが許可する創界神」が対象なので、excludeSelf 付きが2枚以上あれば互いに許可し合って除外なしになる
export function kyoshuIncludesGrandwalker(
    state: GameState,
    ownerPid: PlayerId,
    spirit: CardInstance,
    keyword: "kyoshu" | "daikyoshu" | "chokyoshu",
): { excludeIds: string[] } | null {
    let allowAll = false
    const excludedSources = new Set<string>()
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "kyoshuIncludeGrandwalker") continue
            if (effect.scope === "self" && source.instanceId !== spirit.instanceId) continue
            if (!effect.forKeywords.includes(keyword)) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "kyoshuIncludeGrandwalker")
            if (effect.excludeSelf) excludedSources.add(source.instanceId)
            else allowAll = true
        }
    }
    if (allowAll || excludedSources.size >= 2) return { excludeIds: [] }
    if (excludedSources.size === 1) return { excludeIds: [...excludedSources] }
    return null
}
