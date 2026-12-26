// カードプールのルール（時代・商品・禁止・制限）の判定。デッキビルダーの一覧・札・デッキ欄がすべてここを読む
import { card } from "../cardDb"
import { ERAS, eraIndexOfCardId } from "../deckEra"
import { banlistForEra, isNoRegulation, type Regulation } from "./regulation"

export interface CardPoolRule {
    regulation: Regulation
    sets: string[] | null // null＝すべて
    banned: string[] // カード名
    limits: { name: string; max: 1 | 2 }[]
}

export type CardPoolMark = "out" | "banned" | "limit1" | "limit2" | "limit20"

// 弾の絞り込み（seriesGroupOf）と同じ商品キー。BS・SD・BSC は弾そのもの、それ以外は「頭の英字@編の番号」
export function cardSetKey(cardId: string): string {
    const s = cardId.includes("-") ? cardId.split("-")[0]! : cardId.replace(/\d.*$/, "")
    if (/^(BS|SD|BSC)\d/.test(s)) return s
    return `${/^[A-Z]+/.exec(s)?.[0] ?? s}@${eraIndexOfCardId(cardId) ?? ""}`
}

export function isEmptyCardPoolRule(rule: CardPoolRule): boolean {
    return isNoRegulation(rule.regulation) && rule.sets === null && rule.banned.length === 0 && rule.limits.length === 0
}

function strictestLimit(a: number | null, b: number | null): number | null {
    if (a === null) return b
    if (b === null) return a
    return Math.min(a, b)
}

function eraLimitOf(name: string, rule: CardPoolRule): number | null {
    if (!rule.regulation.banlist || rule.regulation.to === null) return null
    const banlist = banlistForEra(rule.regulation.to)
    if (!banlist) return null
    if (banlist.banned.includes(name)) return 0
    if (banlist.limit1.includes(name)) return 1
    if (banlist.limit20.includes(name)) return 20
    return null
}

function customLimitOf(name: string, rule: CardPoolRule): number | null {
    if (rule.banned.includes(name)) return 0
    let best: number | null = null
    for (const entry of rule.limits) {
        if (entry.name === name) best = strictestLimit(best, entry.max)
    }
    return best
}

function limitToMark(limit: number | null): CardPoolMark | null {
    if (limit === 0) return "banned"
    if (limit === 1) return "limit1"
    if (limit === 2) return "limit2"
    if (limit === 20) return "limit20"
    return null
}

// カード1枚に付ける札（使えない時代・商品は "out"、禁止・制限は時代の改定と重なったら厳しいほう）
export function cardPoolMark(cardId: string, rule: CardPoolRule): CardPoolMark | null {
    if (isEmptyCardPoolRule(rule)) return null
    const { from, to } = rule.regulation
    if (from !== null || to !== null) {
        const eraIndex = eraIndexOfCardId(cardId)
        if (eraIndex === null) return "out"
        if (from !== null && eraIndex < from) return "out"
        if (to !== null && eraIndex > to) return "out"
    }
    if (rule.sets !== null && !rule.sets.includes(cardSetKey(cardId))) return "out"
    let name: string
    try {
        name = card(cardId).name
    } catch {
        return null
    }
    return limitToMark(strictestLimit(eraLimitOf(name, rule), customLimitOf(name, rule)))
}

// デッキがカードプールのルールを通るか。問題をすべて配列で返す（問題がなければ空配列）
export function cardPoolProblems(cards: Record<string, number>, rule: CardPoolRule): string[] {
    if (isEmptyCardPoolRule(rule)) return []
    const { from, to, banlist: useBanlist } = rule.regulation
    const fromHeading = from === null ? null : ERAS[from]?.heading
    const toHeading = to === null ? null : ERAS[to]?.heading
    if ((from !== null && fromHeading === undefined) || (to !== null && toHeading === undefined)) {
        return ["禁止・制限の指定が不正です"]
    }
    if (from !== null && to !== null && from > to) {
        return ["禁止・制限の指定が不正です"]
    }
    const eraBan = useBanlist && to !== null ? banlistForEra(to) : undefined
    if (useBanlist && !eraBan) return [`${toHeading}の禁止・制限データがありません`]

    const eraBanned = new Set(eraBan?.banned ?? [])
    const eraLimit1 = new Set(eraBan?.limit1 ?? [])
    const eraLimit20 = new Set(eraBan?.limit20 ?? [])
    const ruleBanned = new Set(rule.banned)
    const ruleLimits = new Map<string, 1 | 2>()
    for (const entry of rule.limits) {
        const prev = ruleLimits.get(entry.name)
        if (prev === undefined || entry.max < prev) ruleLimits.set(entry.name, entry.max)
    }
    const allowedSets = rule.sets === null ? null : new Set(rule.sets)

    const problems: string[] = []
    const reportedBanned = new Set<string>()
    const byName = new Map<string, number>()

    for (const [cardId, count] of Object.entries(cards)) {
        if (count <= 0) continue
        let name: string
        try {
            name = card(cardId).name
        } catch {
            problems.push(`存在しないカードIDが含まれています: ${cardId}`)
            continue
        }
        if (from !== null || to !== null) {
            const eraIndex = eraIndexOfCardId(cardId)
            if (eraIndex === null) {
                problems.push(
                    toHeading !== null
                        ? `${name}は${toHeading}の時代区分に入らないカードです`
                        : `${name}は時代区分に入らないカードです（${fromHeading}からの対戦では使えません）`,
                )
                continue
            }
            if (from !== null && eraIndex < from) {
                problems.push(`${name}は${fromHeading}より前のカードです`)
                continue
            }
            if (to !== null && eraIndex > to) {
                problems.push(`${name}は${toHeading}より後のカードです`)
                continue
            }
        }
        if (allowedSets !== null && !allowedSets.has(cardSetKey(cardId))) {
            problems.push(`${name}は使えない商品のカードです`)
            continue
        }
        const isEraBanned = eraBanned.has(name)
        const isRuleBanned = ruleBanned.has(name)
        if (isEraBanned || isRuleBanned) {
            if (!reportedBanned.has(name)) {
                reportedBanned.add(name)
                problems.push(
                    isEraBanned
                        ? `${name}は${toHeading}の禁止カードです`
                        : `${name}はこのルールの禁止カードです`,
                )
            }
            continue
        }
        byName.set(name, (byName.get(name) ?? 0) + count)
    }

    for (const [name, count] of byName) {
        const eraMax = eraLimit1.has(name) ? 1 : eraLimit20.has(name) ? 20 : null
        const ruleMax = ruleLimits.get(name) ?? null
        const max = strictestLimit(eraMax, ruleMax)
        if (max === null || count <= max) continue
        if (eraMax !== null && (ruleMax === null || eraMax <= ruleMax)) {
            problems.push(`${name}は${toHeading}の制限カード＜${eraMax}＞です（${eraMax}枚まで、現在${count}枚）`)
        } else {
            problems.push(`${name}はこのルールの制限カード＜${max}＞です（${max}枚まで、現在${count}枚）`)
        }
    }

    return problems
}
