// 弾（シリーズ）の判定と表示名
import { AFTER_ERA_INDEX, AFTER_ERA_LABEL, ERAS, eraIndexOfSeries } from "../../../../shared/deckEra"

const SERIES_LABELS: Record<string, string> = {
    "BS01": "第一弾",
    "BS02": "激翔",
    "BS03": "覇闘",
    "BS04": "龍帝",
    "BS05": "皇騎",
    "BS06": "爆神",
    "BS07": "天醒",
    "BS08": "戦嵐",
    "BS09": "超星",
    "BS10": "八星龍降臨",
    "BS11": "灼熱の太陽",
    "BS12": "月の咆哮",
    "BS13": "星空の王者",
    "BS14": "英雄龍の伝説",
    "BS15": "黄金の大地",
    "BS16": "爆烈の覇道",
    "BS17": "剣舞う世界",
    "BS18": "覇王大決戦",
    "BS19": "聖剣時代",
    "BS20": "乱剣戦記",
    "BS21": "光輝剣武",
    "BS22": "暗黒刃翼",
    "BS23": "剣刃神話",
    "BS24": "アルティメットバトル01",
    "BS25": "アルティメットバトル02",
    "BS26": "アルティメットバトル03",
    "BS27": "アルティメットバトル04",
    "BS28": "アルティメットバトル05",
    "BS29": "アルティメットバトル06",
    "BS30": "アルティメットバトル07",
    "BS31": "烈火伝 第1章",
    "BS32": "烈火伝 第2章",
    "BS33": "烈火伝 第3章",
    "BS34": "烈火伝 第4章",
    "BS35": "十二神皇編 第1章",
    "BS36": "十二神皇編 第2章",
    "BS37": "十二神皇編 第3章",
    "BS38": "十二神皇編 第4章",
    "BS39": "十二神皇編 第5章",
    "SD01": "紅蓮の稲妻／白銀の機神",
    "SD02": "轟天のヘヴンズドア",
    "SD03": "太陽の合体ドラゴン",
    "SD06": "バーストヒーローズ",
    "SD10": "シャイニングチャージ",
    "SD11": "ダークラッシュ",
    "SD13": "属性開眼【アメジスト】",
    "SD14": "属性開眼【エメラルド】",
    "SD15": "属性開眼【トパーズ】",
    "SD16": "属性開眼【サファイア】",
    "SD17": "ダークネスファング",
    "SD19": "灼熱のゼロ",
    "SD20": "白銀のゼロ",
    "SD22": "疾風のゼロ",
    "SD23": "明の明星のエリス",
    "SD24": "紺碧のゼロ",
    "SD25": "究極フルスロットル",
    "SD26": "新たなる太陽",
    "SD27": "12宮Xレアの輝き",
    "SD28": "深緑の大地",
    "SD29": "戦国紅蓮",
    "SD30": "烈火出陣",
    "SD31": "烈風忍者",
    "SD32": "魔王襲来",
    "SD33": "十二神皇降臨",
    "SD34": "異魔神襲来",
    "SD35": "神速封印",
    "BSC05": "太陽のブレイヴパック",
    "BSC15": "ドリームブースター バーストインパクト",
    "BSC16": "ディーバブースター【女神達の調べ】",
    "BSC17": "オールキラブースター 眩き究極の王者",
    "BSC18": "ディーバブースター【詩姫の交響曲】",
    "BSC19": "コラボブースター 東宝怪獣大決戦",
    "BSC20": "戦略ブースター 激闘！戦国15ノ陣",
    "BSC21": "オールキラブースター 名刀コレクション",
    "BSC22": "リバイバルブースター 龍皇再誕",
    "BSC23": "ディーバブースター【戦乱魂歌】",
    "BSC24": "コラボブースター【ウルトラ怪獣超決戦】",
}

// プロモ（P001・PX01・X003A 等）は「-」が無く番号まで cardId なので、数字より前を弾とする
export function seriesOf(cardId: string): string {
    return cardId.includes("-") ? cardId.split("-")[0]! : cardId.replace(/\d.*$/, "")
}

// 弾の絞り込み用の枠。BS・SD・BSC 以外（P13・PB12・EX13 など）は年代の数字で割らず、頭の英字ごとに1つにまとめる（seriesOf と画像の置き場は変えない）
export function seriesGroupOf(cardId: string): string {
    const s = seriesOf(cardId)
    if (/^(BS|SD|BSC)\d/.test(s)) return s
    return /^[A-Z]+/.exec(s)?.[0] ?? s
}

export const MERGED_SERIES_LABELS: Record<string, string> = { P: "プロモ（P）", SJ: "最強ジャンプ（SJ）", X: "その他", CP: "CP" }

export function seriesLabel(series: string): string {
    if (series === "P" || series === "PX" || series === "X") return "プロモ"
    return SERIES_LABELS[series] ?? ""
}

// 弾の絞り込みの見出し。編の定義は deckEra.ts と共用する（BSC とプロモは最後の枠）
export function seriesByEra(all: string[]): { heading: string; series: string[] }[] {
    const eraOf = (s: string): string => {
        // 弾絞り込みでは BSC は従来どおりコレクション枠（環境区分の判定とは分ける）
        if (s.startsWith("BSC")) return "コレクション"
        const idx = eraIndexOfSeries(s)
        if (idx === AFTER_ERA_INDEX) return AFTER_ERA_LABEL
        return idx !== null && idx < ERAS.length ? ERAS[idx]!.heading : "プロモ・その他"
    }
    return [...ERAS.map((e) => e.heading), AFTER_ERA_LABEL, "コレクション", "プロモ・その他"].map((heading) => ({ heading, series: all.filter((s) => eraOf(s) === heading) }))
}
