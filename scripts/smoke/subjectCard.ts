// 誘発の主体（「自分のスピリットが召喚されたとき」のその1体）に使うカードを、効果の絞り込みから選ぶ（part197・part2096）
import { loadAllCards } from "../../data/loadCards"
import { LABELED_KEYWORDS } from "../../shared/rules/keywordState"
import type { Keyword } from "../../server/src/type"

export interface CardRow {
    cardId: string
    name: string
    type?: string
    nexusKind?: string
    cost?: number
    colors?: string[]
    family?: string[]
    team?: string[]
    effects?: Record<string, unknown>[]
    levels?: { level?: number; cores: number; bp: number }[]
    braveCondition?: { minCost?: number }
    face?: "front" | "back"
}
export const CARDS = loadAllCards() as unknown as CardRow[]

// 誘発の**主体**（「自分のスピリットが召喚されたとき」のその1体）を、条件を満たすカードから選ぶ
export function pickSubjectCard(entry: Record<string, unknown>, exclude: string): CardRow | undefined {
    const sf = (entry["subjectFilter"] ?? {}) as Record<string, unknown>
    // anyOf があるときは各枝を順に試して最初に合う主体カードを返す（BS53-049-e4・BS53-RV002-e2 等）
    if (Array.isArray(sf["anyOf"]) && sf["anyOf"].length > 0) {
        const { anyOf: branches, ...baseSf } = sf
        for (const branch of branches as Record<string, unknown>[]) {
            const hit = pickSubjectCard({ ...entry, subjectFilter: { ...baseSf, ...branch } }, exclude)
            if (hit !== undefined) return hit
        }
    }
    const fam = sf["family"] ?? entry["familyFilter"]
    const wantFams = typeof fam === "string" ? [fam] : Array.isArray(fam) ? (fam as string[]) : []
    const wantFamsAll = Array.isArray(sf["familyAll"]) ? (sf["familyAll"] as string[]) : []
    const nm = sf["nameContains"] ?? entry["nameIncludes"]
    const wantNames = typeof nm === "string" ? [nm] : Array.isArray(nm) ? (nm as string[]) : []
    const wantExactName = sf["nameIs"] as string | undefined
    const col = sf["color"] ?? entry["colorFilter"]
    const wantColors = typeof col === "string" ? [col] : Array.isArray(col) ? (col as string[]) : []
    const onlyCol = sf["onlyColor"]
    const wantOnlyColors = typeof onlyCol === "string" ? [onlyCol] : Array.isArray(onlyCol) ? (onlyCol as string[]) : []
    const rawKw = sf["keyword"] ?? entry["keywordFilter"]
    const kw = (Array.isArray(rawKw) ? rawKw[0] : rawKw) as string | undefined
    const costFilter = (sf["cost"] ?? entry["costFilter"]) as Record<string, unknown> | undefined
    const maxCost = costFilter?.["max"] as number | undefined
    const actJson = JSON.stringify(entry["action"] ?? {})
    // ブレイヴ合体（combineOwnBrave）や合体ブレイヴ数参照（selfBraveCount）は合体条件を満たすコストの主体を選ぶ
    const minCost = (costFilter?.["min"] as number | undefined) ?? (actJson.includes('"type":"combineOwnBrave"') || actJson.includes('"selfBraveCount"') ? 4 : undefined)
    const inCosts = costFilter?.["in"] as number[] | undefined
    // team は直下か anyOf の枝（BSC28-037-e3「プリティアニマルズかアブソリューツ」）
    const wantTeams = [
        sf["team"] as string | undefined,
        ...((sf["anyOf"] as Record<string, unknown>[] | undefined) ?? []).map((b) => b["team"] as string | undefined),
    ].filter((x): x is string => x !== undefined)
    // subjectFilter.kinds がスピリットを含まないときは、その種別の札を主体にする（BS30-023-1 はアルティメット限定）
    const kinds = sf["kinds"] as string[] | undefined
    const imajinOnly = sf["imajinOnly"] === true
    const wantTypes = imajinOnly ? ["brave"] : kinds !== undefined && !kinds.includes("spirit") ? kinds : ["spirit"]
    // subjectFilter.maxBp があるときは Lv1 の BP がそれ以下の札を主体にする（置くコア数も Lv1 に合わせる）
    const maxBp = sf["maxBp"] as number | undefined
    const minColors = sf["minColors"] as number | undefined
    const wantFace = sf["face"] as "front" | "back" | "any" | "notBack" | undefined
    return CARDS.find(
        (c) =>
            wantTypes.includes(c.type ?? "") &&
            (!imajinOnly || (c as { braveSlots?: unknown }).braveSlots !== undefined) &&
            (maxBp === undefined || (c.levels?.[0]?.bp ?? 999999) <= maxBp) &&
            (minColors === undefined || (c.colors ?? []).length >= minColors) &&
            (wantFace === undefined || (wantFace === "any" ? c.face === "front" || c.face === "back" : wantFace === "notBack" ? c.face !== "back" : c.face === wantFace)) &&
            c.cardId !== exclude &&
            (wantFams.length === 0 || wantFams.some((f) => (c.family ?? []).includes(f))) &&
            (wantFamsAll.length === 0 || wantFamsAll.every((f) => (c.family ?? []).includes(f))) &&
            (wantNames.length === 0 || wantNames.some((n) => c.name.includes(n))) &&
            (wantExactName === undefined || c.name === wantExactName) &&
            (wantColors.length === 0 || wantColors.some((x) => (c.colors ?? []).includes(x))) &&
            (wantOnlyColors.length === 0 || ((c.colors ?? []).length > 0 && (c.colors ?? []).every((x) => wantOnlyColors.includes(x)))) &&
            // ラベルだけのキーワード（【連鎖】など）は、宣言でなく効果エントリの keyword ラベルで持つ
            (kw === undefined || (c.effects ?? []).some((e) => e["keyword"] === kw && (e["kind"] === "keyword" || LABELED_KEYWORDS.has(kw as Keyword)))) &&
            (maxCost === undefined || (c.cost ?? 99) <= maxCost) &&
            (minCost === undefined || (c.cost ?? 0) >= minCost) &&
            (inCosts === undefined || inCosts.includes(c.cost ?? -1)) &&
            (wantTeams.length === 0 || wantTeams.some((x) => (c.team ?? []).includes(x))),
    )
}

