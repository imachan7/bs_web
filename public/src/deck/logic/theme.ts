// デッキビルダーのテーマ絞り込み（コラボ作品・ディーバ）
import type { CardData } from "../../../../server/src/type"
import { seriesOf } from "./series"

export type Theme = "diva" | "godzilla" | "digimon" | "kamenRider" | "gundam"

export interface ThemeDef {
    readonly id: Theme
    readonly label: string
}

export const THEMES: readonly ThemeDef[] = [
    { id: "diva", label: "ディーバ" },
    { id: "godzilla", label: "ゴジラ" },
    { id: "digimon", label: "デジモン" },
    { id: "kamenRider", label: "仮面ライダー" },
    { id: "gundam", label: "ガンダム" },
]

export const THEME_LABELS: Record<Theme, string> = Object.fromEntries(
    THEMES.map((t) => [t.id, t.label]),
) as Record<Theme, string>

// テーマに属する弾（未収録の将来弾も含め、収録されたら自動で拾えるように並べておく）
export const THEME_SERIES: Record<Theme, readonly string[]> = {
    diva: [
        "BSC16", "BSC18", "BSC23", "BSC28", "BSC31", "BSC33", "BSC35", "SD58",
        "BSC37", "BSC39", "BSC40", "BSC43", "BSC46", "BSC51",
    ],
    godzilla: ["BSC19", "BSC26", "CB28"],
    digimon: ["CB02", "CB03", "CB05", "CB07", "CB11", "SD45"],
    kamenRider: [
        "CB04", "CB06", "CB08", "CB09", "CB10", "CB12", "SD42",
        "CB15", "CB17", "CB19", "CB20", "CB24", "CB30", "CB31", "CB34",
    ],
    gundam: ["SD52", "SD53", "SD54", "CB13", "CB16", "CB25", "CB27", "CB29", "CBX01"],
}

// 収録弾に関係なくテーマに含める系統（両面カードは表の系統で見る）
export const THEME_FAMILIES: Record<Theme, readonly string[]> = {
    diva: ["詩姫"],
    godzilla: [],
    digimon: [],
    kamenRider: [],
    gundam: [],
}

// プロモ・PB・LM など、パック外の単発カードで間違いなくテーマに属するもの
export const THEME_CARDS: Record<Theme, readonly string[]> = {
    diva: [
        "P19-22", // フィニッシングダンス（【タイプ：歌】・詩姫/プロデューサー支援）
    ],
    godzilla: [
        "P14-43", "P14-44", "SJ14-29",
        "LM18-G01", "LM18-G02", "LM18-G03", "LM18-G04", "LM18-G05", "LM18-G06", "LM18-G07",
        "PB02-G01", "PB02-G02", "PB02-G03", "PB02-G04", "PB02-G05",
        "PB02-G06", "PB02-G07", "PB02-G08", "PB02-G09", "PB02-G10",
    ],
    digimon: [
        "P17-12", "P17-13", "P18-03", "P18-04",
    ],
    kamenRider: [
        "P17-24", "P18-01", "P18-06", "P19-09", "P19-10", "P19-20",
    ],
    gundam: [],
}

interface ThemeMatcher {
    readonly id: Theme
    readonly series: ReadonlySet<string>
    readonly families: ReadonlySet<string>
    readonly cards: ReadonlySet<string>
}

const MATCHERS: readonly ThemeMatcher[] = THEMES.map(({ id }) => ({
    id,
    series: new Set(THEME_SERIES[id]),
    families: new Set(THEME_FAMILIES[id]),
    cards: new Set(THEME_CARDS[id]),
}))

/** カードが属するテーマ一覧を返す（両面カードは表の情報を渡す前提） */
export function themesOf(card: Pick<CardData, "cardId" | "family">): Theme[] {
    const series = seriesOf(card.cardId)
    const out: Theme[] = []
    for (const m of MATCHERS) {
        if (m.series.has(series) || m.cards.has(card.cardId) || card.family.some((f) => m.families.has(f))) {
            out.push(m.id)
        }
    }
    return out
}
