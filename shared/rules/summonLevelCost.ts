// levelCostMod（BS09-017・BS15-X02・BS15-015）が、これから出すカードの置くコアに足す数。
// 場の個体への加算は continuous.ts（levelCostBonusContinuous）が行うので、召喚・配置で置く数もここで同じ判定に揃える
// （揃えないと、置いた瞬間に維持コアが足りず消滅する。2026-11-24 ユーザー報告）
import { nexusKindRules } from "./grandwalker"
import type { CardData, CardInstance, LevelDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { adjustedLevels, currentLevel, effectSources } from "./level"
import { grantedZoneNames } from "./cardPick"
import { cardHasFamily } from "./keywordState"
import { entryActive } from "./effectStop"
import { minLevelCores, minLevelCoresOf } from "./activation"
import { continuousEffectReaches } from "./resistance"
import { fieldLevelCostKey, recordLevelCostKey, sumAfter, type LevelCostAdd } from "./levelCostOrder"

function provisionalInstance(cardData: CardData): CardInstance {
    return {
        instanceId: "provisional",
        cardId: cardData.cardId,
        cores: minLevelCores(cardData),
        isRested: false,
        summonedTurn: 0,
        tempBpBuff: 0,
        immuneToOpponentThisTurn: false,
        blockConstraintNegatedThisTurn: false,
        tempAlsoCosts: [],
        timedColors: [],
    }
}

// levelCostMod の costIn（対象コストの絞り込み。BS32-X02-2）の述語。場の個体への加算（continuous.ts）と
// 召喚・配置で置くコア数（このファイル）の両方がここを通る。costs は場なら instAllCosts、召喚時なら印刷コスト1つ
export function levelCostModCostIn(costIn: number[] | undefined, costs: number[]): boolean {
    return costIn === undefined || costs.some((c) => costIn.includes(c))
}

function levelCostModNameContains(board: Board, pid: PlayerId, cardData: CardData, nameContains: string | undefined): boolean {
    if (nameContains === undefined) return true
    if (cardData.name.includes(nameContains)) return true
    return grantedZoneNames(board, pid, cardData.cardId).some((n) => n.includes(nameContains))
}

function levelCostModNameExcluded(board: Board, pid: PlayerId, cardData: CardData, nameExcludes: string[] | undefined): boolean {
    if (nameExcludes === undefined || nameExcludes.length === 0) return false
    if (nameExcludes.includes(cardData.name)) return true
    return grantedZoneNames(board, pid, cardData.cardId).some((n) => nameExcludes.includes(n))
}

function levelCostModMatchesCardKind(effectKinds: ("spirit" | "ultimate")[] | undefined, cardType: CardData["type"]): boolean {
    const kinds = effectKinds ?? ["spirit"]
    if (cardType === "ultimate") return kinds.includes("ultimate")
    return (cardType === "spirit" || cardType === "brave") && kinds.includes("spirit")
}

function levelCostModMatchesColor(
    effect: { color?: CardData["colors"][number]; onlyColor?: CardData["colors"][number] },
    colors: readonly CardData["colors"][number][],
): boolean {
    if (effect.color !== undefined && !colors.includes(effect.color)) return false
    if (effect.onlyColor !== undefined && (colors.length !== 1 || colors[0] !== effect.onlyColor)) return false
    return true
}

export function summonLevelCostBonus(board: Board, pid: PlayerId, cardData: CardData): number {
    return summonLevelCostAdds(board, pid, cardData).reduce((sum, a) => sum + a.amount, 0)
}

// 置くコアに足す数を、働き始めた順番つきで返す（並びにまだ無い発生源は、いちばん後とみなす）
function summonLevelCostAdds(board: Board, pid: PlayerId, cardData: CardData): LevelCostAdd[] {
    if (!nexusKindRules(cardData.cardId).takesNexusEffects) return []
    // ブレイヴ単体は field.spirits に載るのでスピリット扱い
    const nexus = cardData.type === "nexus"
    if (cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate" && !nexus) return []
    const adds: LevelCostAdd[] = []
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, owner)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "levelCostMod" || effect.target === "self" || effect.target === "ownGrandwalkers") continue
                if (!entryActive(board, owner, source, effect, currentLevel(source).level)) continue
                // familyFilter（F7）：これから出すカードの系統で見る（場の外での系統付与も含む）
                if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
                // costIn（BS32-X02-2）：これから出すカードは印刷コストで見る（場に出た後は continuous.ts が instAllCosts で見る）
                if (!levelCostModCostIn(effect.costIn, [cardData.cost])) continue
                if (!levelCostModMatchesColor(effect, cardData.colors)) continue
                if (!levelCostModNameContains(board, pid, cardData, effect.nameContains)) continue
                if (levelCostModNameExcluded(board, pid, cardData, effect.nameExcludes)) continue
                const hitsPid =
                    effect.target === "opponentNexusesAll"
                        ? owner !== pid && nexus
                        : !nexus && levelCostModMatchesCardKind(effect.kinds, cardData.type) && (effect.target === "opponentAll" ? owner !== pid : owner === pid)
                if (hitsPid && effect.amount !== undefined && effect.targetLevels === "all") adds.push({ order: orderOf(board, fieldLevelCostKey(source.instanceId, effect.id)), amount: effect.amount })
            }
        }
    }
    // 期間つき（levelCostUp）。これから出すスピリットの【装甲】は、同じ判定（continuousEffectReaches）に仮の個体を通して見る。
    // 簡略化：他の継続効果が付与する装甲（armorColorsGranted）は仮の個体に載らないので防げない
    if (cardData.type !== "ultimate") {
        for (const r of board.timedEffects) {
            if (r.target.kind !== "rule" || (r.target.pid !== undefined && r.target.pid !== pid)) continue
            for (const c of r.content) {
                if (c.type !== "levelCostUp" || (c.nexus === true) !== nexus) continue
                if (!nexus && !continuousEffectReaches(board, pid, provisionalInstance(cardData), { pid: r.ownerPid, type: r.sourceType, colors: r.sourceColors, ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}) })) continue
                adds.push({ order: r.levelCostSeq === undefined ? Infinity : orderOf(board, recordLevelCostKey(r.levelCostSeq)), amount: c.amount })
            }
        }
    }
    return adds
}

function orderOf(board: Board, key: string): number {
    const i = board.levelCostOrder?.indexOf(key) ?? -1
    return i >= 0 ? i : Infinity
}

// 特定Lvだけの Lvコスト増減（F21。BS40-068-2）が、これから出すカードに効くときの増減と下限
function summonLevelCostByLevel(board: Board, pid: PlayerId, cardData: CardData): { bonus: Record<number, number>; min: Record<number, number>; minLvAdds: LevelCostAdd[] } {
    const minLvAdds: LevelCostAdd[] = []
    const bonus: Record<number, number> = {}
    const min: Record<number, number> = {}
    if (!nexusKindRules(cardData.cardId).takesNexusEffects) return { bonus, min, minLvAdds }
    const nexus = cardData.type === "nexus"
    if (cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate" && !nexus) return { bonus, min, minLvAdds }
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, owner)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "levelCostMod" || effect.target === "self" || effect.target === "ownGrandwalkers" || effect.amount === undefined || !Array.isArray(effect.targetLevels)) continue
                if (!entryActive(board, owner, source, effect, currentLevel(source).level)) continue
                if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
                if (!levelCostModCostIn(effect.costIn, [cardData.cost])) continue
                if (!levelCostModMatchesColor(effect, cardData.colors)) continue
                if (!levelCostModNameContains(board, pid, cardData, effect.nameContains)) continue
                if (levelCostModNameExcluded(board, pid, cardData, effect.nameExcludes)) continue
                const hitsPid =
                    effect.target === "opponentNexusesAll"
                        ? owner !== pid && nexus
                        : !nexus && levelCostModMatchesCardKind(effect.kinds, cardData.type) && (effect.target === "opponentAll" ? owner !== pid : owner === pid)
                if (!hitsPid) continue
                const minLv = cardData.levels[0]?.level
                if (minLv !== undefined && effect.targetLevels.includes(minLv)) minLvAdds.push({ order: orderOf(board, fieldLevelCostKey(source.instanceId, effect.id)), amount: effect.amount })
                for (const lv of effect.targetLevels) {
                    bonus[lv] = (bonus[lv] ?? 0) + effect.amount
                    if (effect.minCost !== undefined) {
                        min[lv] = min[lv] === undefined ? effect.minCost : Math.max(min[lv]!, effect.minCost)
                    }
                }
            }
        }
    }
    return { bonus, min, minLvAdds }
}

// 「Lv1コストを◯にする。この効果以外でLv1コストは変更されない」（F7。BSC17-X02-3）が
// これから出すカードに効くときの固定値。効かなければ undefined。
// 場の個体への反映は continuous.ts（levelCostLv1LockContinuous）で、ここは召喚・配置で置く数の判定
export function summonLv1Lock(board: Board, pid: PlayerId, cardData: CardData): number | undefined {
    // スピリット状態のブレイヴも対象（Q19620）。ネクサスには効かない
    if (cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate") return undefined
    let lock: number | undefined
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, owner)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "levelCostMod" || effect.setLv1 === undefined) continue
                if (!entryActive(board, owner, source, effect, currentLevel(source).level)) continue
                if (!levelCostModMatchesCardKind(effect.kinds, cardData.type)) continue
                const hitsPid = effect.target === "opponentAll" ? owner !== pid : effect.target === "ownAll" ? owner === pid : false
                if (!hitsPid) continue
                if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
                if (!levelCostModMatchesColor(effect, cardData.colors)) continue
                if (!levelCostModCostIn(effect.costIn, [cardData.cost])) continue
                if (!levelCostModNameContains(board, pid, cardData, effect.nameContains)) continue
                if (levelCostModNameExcluded(board, pid, cardData, effect.nameExcludes)) continue
                lock = lock === undefined ? effect.setLv1.value : Math.min(lock, effect.setLv1.value)
            }
        }
    }
    return lock
}

// これから場に出すカード（召喚・配置・入れ替え・【不死】・トークンなど）の置くコアの最小。
// 場にいる個体は instMinLevelCores を使う。Lv1固定（F7）が効くときは他の増減を見ず固定値そのもの
export function summonMinCores(board: Board, pid: PlayerId, cardData: CardData): number {
    const lock = summonLv1Lock(board, pid, cardData)
    if (lock !== undefined) return lock
    if (cardData.levels.length === 0) return minLevelCores(cardData) + summonLevelCostBonus(board, pid, cardData)
    return minLevelCoresOf(summonLevels(board, pid, cardData))
}

// 「Lv◯コストを◯にする」（P16-06-2）が、これから出すカードに効くときの値
function summonLevelSet(board: Board, pid: PlayerId, cardData: CardData): { level: number; value: number; order: number } | undefined {
    if (cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate") return undefined
    let set: { level: number; value: number; order: number } | undefined
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, owner)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "levelCostMod" || effect.setLevel === undefined) continue
                if (!entryActive(board, owner, source, effect, currentLevel(source).level)) continue
                if (!levelCostModMatchesCardKind(effect.kinds, cardData.type)) continue
                if (effect.target === "opponentAll" ? owner === pid : effect.target === "ownAll" ? owner !== pid : true) continue
                if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
                if (!levelCostModMatchesColor(effect, cardData.colors)) continue
                if (!levelCostModCostIn(effect.costIn, [cardData.cost])) continue
                if (!levelCostModNameContains(board, pid, cardData, effect.nameContains)) continue
                if (levelCostModNameExcluded(board, pid, cardData, effect.nameExcludes)) continue
                const order = orderOf(board, fieldLevelCostKey(source.instanceId, effect.id))
                if (set !== undefined && set.level === effect.setLevel.level && set.order > order) continue
                set = { ...effect.setLevel, order }
            }
        }
    }
    return set
}

// これから出すカードのレベル表（Lvコストの増減を反映したもの）。置く数から Lv を求めるときに使う
export function summonLevels(board: Board, pid: PlayerId, cardData: CardData): LevelDef[] {
    const byLevel = summonLevelCostByLevel(board, pid, cardData)
    // 出すときにコアを置けない種類は、コア0で届く Lv だけ
    const levels = nexusKindRules(cardData.cardId).coresMovable ? cardData.levels : cardData.levels.filter((l) => l.cores === 0)
    const adds = summonLevelCostAdds(board, pid, cardData)
    const set = summonLevelSet(board, pid, cardData)
    return adjustedLevels(levels, {
        bonus: adds.reduce((sum, a) => sum + a.amount, 0),
        lv1Lock: summonLv1Lock(board, pid, cardData),
        set: set && { ...set, after: sumAfter([...adds, ...byLevel.minLvAdds], set.order) },
        bonusByLevel: byLevel.bonus,
        minByLevel: byLevel.min,
    })
}
