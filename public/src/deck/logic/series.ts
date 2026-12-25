// 弾（シリーズ）の判定と表示名
import { AFTER_ERA_INDEX, AFTER_ERA_LABEL, ERAS, eraIndexOfCardId, eraIndexOfSeries, OTHER_ERA_LABEL } from "../../../../shared/deckEra"
import { trText } from "../../../../shared/i18n"

// 公式サイトの弾の一覧（Q&A 検索のページ。2026-12-23 時点）から、まだ入れていない先の弾まで入れてある。弾を足しても、ここは触らなくてよい
export const SERIES_LABELS: Record<string, string> = {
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
    "BS40": "煌臨編 第1章 伝説ノ英雄",
    "BS41": "煌臨編 第2章 蒼キ海賊",
    "BS42": "煌臨編 第3章 革命ノ神器",
    "BS43": "煌臨編 第4章 選バレシ者",
    "BS44": "神煌臨編 第1章 創界神の鼓動",
    "BS45": "神煌臨編 第2章 蘇る究極神",
    "BS46": "神煌臨編 第3章 神々の運命",
    "BS47": "神煌臨編 第4章 神の帰還",
    "BS48": "超煌臨編 第1章 神話覚醒",
    "BS49": "超煌臨編 第2章 双刃乃神",
    "BS50": "超煌臨編 第3章 全知全能",
    "BS51": "超煌臨編 第4章 神攻勢力",
    "BS52": "転醒編 第1章 輪廻転生",
    "BS53": "転醒編 第2章 神出鬼没",
    "BS54": "転醒編 第3章 紫電一閃",
    "BS55": "転醒編 第4章 天地万象",
    "BS56": "真・転醒編 第1章 世界の真実",
    "BS57": "真・転醒編 第2章 究極の神醒",
    "BS58": "真・転醒編 第3章 始原の鼓動",
    "BS59": "真・転醒編 第4章 運命の変革",
    "BS60": "契約編 第1章 ファーストパートナー",
    "BS61": "契約編 第2章 リベレーションオブゴッド",
    "BS62": "契約編 第3章 ライズオブライバルズ",
    "BS63": "契約編 第4章 ビヨンドエボリューション",
    "BS64": "契約編:界 第1章 閃刃",
    "BS65": "契約編:界 第2章 極争",
    "BS66": "契約編:界 第3章 紡約",
    "BS67": "契約編:界 第4章 界導",
    "BS68": "契約編:真 第1章 神々の戦い",
    "BS69": "契約編:真 第2章 原初の襲来",
    "BS70": "契約編:真 第3章 全天の覇神",
    "BS71": "契約編:真 第4章 神王の帰還",
    "BS72": "契約編:環 第1章 廻帰再醒",
    "BS73": "契約編:環 第2章 天地転世",
    "BS74": "契約編:環 第3章 覇極来臨",
    "BS75": "契約編:環 第4章 英雄傑集",
    "BS76": "エターナルブースター 永皇の輝き",
    "BS77": "エターナルブースター 契約編:証 第2章 戦神の轟臨",
    "SD01": "紅蓮の稲妻／白銀の機神",
    "SD02": "轟天のヘヴンズドア",
    "SD03": "太陽の合体ドラゴン",
    "SD03C": "ブレイヴセンチュリオン",
    "SD04": "ジーク進化レボリューション／デスクロスブースト",
    "SD05": "武装機神ダイヤモンド",
    "SD06": "バーストヒーローズ",
    "SD07": "はじめてのバトルセット",
    "SD08": "究極のダブルノヴァデッキ",
    "SD09": "VS ハイランカー",
    "SD10": "シャイニングチャージ",
    "SD11": "ダークラッシュ",
    "SD12": "出撃！シャイニングソード",
    "SD13": "属性開眼【アメジスト】",
    "SD14": "属性開眼【エメラルド】",
    "SD15": "属性開眼【トパーズ】",
    "SD16": "属性開眼【サファイア】",
    "SD17": "ダークネスファング",
    "SD18": "バトスピやろうぜ！はじめてのソードアイズセット",
    "SD19": "灼熱のゼロ",
    "SD20": "白銀のゼロ",
    "SD21": "決めろ!アルティメットトリガー",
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
    "SD36": "獄炎のブラム・ザンド",
    "SD37": "煌臨スル神皇",
    "SD38": "煌臨スル龍皇",
    "SD39": "鉄壁ナル龍ト神",
    "SD40": "暁ノ忍法帳",
    "SD41": "双黒ノ龍皇",
    "SD42": "仮面ライダー ～リ・イマジネーション～",
    "SD43": "太陽と月の絆",
    "SD44": "光と闇の邂逅",
    "SD45": "デジモン 選ばれし子どもたち",
    "SD46": "灼熱の神皇",
    "SD47": "翡翠の神皇",
    "SD48": "開闢の剣",
    "SD49": "アイツのデッキ",
    "SD50": "アイカツ！始まりの学園",
    "SD51": "ダブルノヴァデッキX",
    "SD52": "ガンダム OPERATION SEED",
    "SD53": "ガンダム OPERATION 00",
    "SD54": "ガンダム OPERATION UC",
    "SD55": "創醒の書",
    "SD56": "覇王見斬",
    "SD57": "魔王災誕",
    "SD58": "学園演奏会",
    "SD59": "革命の竜騎士",
    "SD60": "紫翼の未来",
    "SD61": "白銀の記憶",
    "SD62": "エヴァンゲリオン 目醒めの刻",
    "SD63": "光主の共鳴",
    "SD64": "無限の絆",
    "SD65": "ニュージェネレーション",
    "SD66": "紅蓮の異世界",
    "SD67": "究極の新星",
    "SD68": "太陽神の顕現",
    "SD69": "豪炎の創世主",
    "SD70": "ペルソナ３ リロード",
    "BSC01": "Xレアパック 【龍皇ジークフリード】",
    "BSC02": "少年激覇カードバトラーズパック",
    "BSC03": "Xレアパック 【魔龍帝ジークフリード】",
    "BSC04": "少年激覇カードバトラーズパック ダブル",
    "BSC05": "太陽のブレイヴパック",
    "BSC06": "ハイランカーパック",
    "BSC07": "Xレアパック レジェンドエディション",
    "BSC08": "Xレアパック【超覚醒！ダブル ガイ・アスラ】",
    "BSC09": "ヒーローハイランカーパック",
    "BSC10": "Xレアパック【プレミアムエディション】",
    "BSC11": "星座編12宮ブースター【前編】",
    "BSC12": "星座編12宮ブースター【後編】",
    "BSC13": "ソードアイズ ライフカウンターセット",
    "BSC14": "Xレアパック【キングマスターエディション】",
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
    "BSC25": "ドリームブースター 炎と風の異魔神",
    "BSC26": "コラボブースター 怪獣王ノ咆哮",
    "BSC27": "オールキラブースター 究極再来",
    "BSC28": "ディーバブースター 詩姫学園",
    "BSC29": "ドリームブースター バトスピフェスティバル",
    "BSC30": "オールキラブースター 烈火伝承",
    "BSC31": "ディーバブースター 真夏の学園",
    "BSC32": "ドリームブースター 俺たちのキセキ",
    "BSC33": "ディーバブースター 学園神話",
    "BSC34": "オールキラブースター 神光の導き",
    "BSC35": "ディーバブースター ドリームアイドルフェスティバル！",
    "BSC37": "オールキラブースター プレミアムディーバセレクション",
    "BSC39": "ディーバブースター 詩姫の戦歌",
    "BSC40": "ディーバブースター 白黒幻奏",
    "BSC42": "ドラフトブースター 巡るキセキ",
    "BSC43": "ディーバブースター 10thパーティー",
    "BSC44": "テーマブースター AGE OF AVENGERS",
    "BSC45": "ドリームブースター 巡るヒカリ",
    "BSC46": "ディーバブースター 10thアフターパーティー",
    "BSC47": "テーマブースター REBIRTH OF LEGENDS",
    "BSC48": "アニメブースター バーニングレガシー",
    "BSC49": "ドリームブースター 巡る星々",
    "BSC50": "アニメブースター RESONATING STARS",
    "BSC51": "ディーバブースター メモリアルレコード",
}

// プロモ（P001・PX01・X003A 等）は「-」が無く番号まで cardId なので、数字より前を弾とする
export function seriesOf(cardId: string): string {
    return cardId.includes("-") ? cardId.split("-")[0]! : cardId.replace(/\d.*$/, "")
}

// 弾の絞り込みの値。BS・SD・BSC は弾そのもの、それ以外（P13・PX・SJ16 など）は「頭の英字@編の番号」（編ごとに分けて並べるため）
export function seriesGroupOf(cardId: string): string {
    const s = seriesOf(cardId)
    if (/^(BS|SD|BSC)\d/.test(s)) return s
    return `${/^[A-Z]+/.exec(s)?.[0] ?? s}@${eraIndexOfCardId(cardId) ?? ""}`
}

export function seriesLabel(series: string): string {
    if (series === "P" || series === "PX" || series === "X") return "プロモ"
    return SERIES_LABELS[series] ?? ""
}

export const SERIES_ROWS = ["通常弾", "デッキ", "BSC", "プロモ"] as const
export type SeriesRow = (typeof SERIES_ROWS)[number]
export interface SeriesEra { heading: string; items: { value: string; text: string; row: SeriesRow }[] }

// 表の最後の編より後のプロモは弾の名前を持たないので、編の名前をここに書く（PB14-X01 シーズグローリーだけ）
const LATE_PROMO_HEADING: Record<string, string> = { PB: "真・転醒編" }

function eraHeadingOf(value: string): string {
    const promo = /@(\d*)$/.exec(value)
    const idx = promo ? (promo[1] === "" ? null : Number(promo[1])) : eraIndexOfSeries(value)
    if (idx === null) return OTHER_ERA_LABEL
    if (idx !== AFTER_ERA_INDEX) return ERAS[idx]!.heading
    // deckEra.ts の表にまだ無い編は、弾の名前（「煌臨編 第1章」など）から分ける
    if (promo) return LATE_PROMO_HEADING[value.split("@")[0]!] ?? AFTER_ERA_LABEL
    return /^(.+?編)[: ]/.exec(SERIES_LABELS[value] ?? "")?.[1] ?? AFTER_ERA_LABEL
}

// 弾の絞り込みの並び：編 → 通常弾・デッキ・BSC・プロモ（2026-12-23 ユーザー）。空の編は出さない
export function seriesByEra(values: readonly string[]): SeriesEra[] {
    const groups = new Map<string, SeriesEra>()
    for (const heading of ERAS.map((e) => e.heading)) groups.set(heading, { heading, items: [] })
    const last: SeriesEra[] = [AFTER_ERA_LABEL, OTHER_ERA_LABEL].map((heading) => ({ heading, items: [] }))
    for (const value of [...values].sort()) {
        const row: SeriesRow = value.includes("@") ? "プロモ" : value.startsWith("BSC") ? "BSC" : value.startsWith("SD") ? "デッキ" : "通常弾"
        const text = row === "プロモ" ? value.split("@")[0]! : `${value} ${trText(seriesLabel(value))}`.trim()
        const heading = eraHeadingOf(value)
        const group = groups.get(heading) ?? last.find((g) => g.heading === heading) ?? { heading, items: [] }
        if (!last.includes(group)) groups.set(heading, group)
        group.items.push({ value, text, row })
    }
    const all = [...groups.values(), ...last]
    for (const g of all) g.items.sort((x, y) => SERIES_ROWS.indexOf(x.row) - SERIES_ROWS.indexOf(y.row))
    return all.filter((g) => g.items.length > 0)
}
