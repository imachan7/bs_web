// 編（環境区分）の定義と、デッキの環境区分・ランダム選択の純粋関数。
// ロビー（ui/）とデッキ構築（deck/）の両方から使うため、どちらにも属さない場所に置く（#1277）

export interface EraDef {
    heading: string
    bs: [number, number]
    sd: [number, number]
    bsc: [number, number]
}

// BS・SD・BSC は番号の範囲で編に分ける（出典：バトルスピリッツ wiki「カードリスト/時期別」の期割り当て）。
// 新しい編が始まったらここに足す（足し忘れは smoke の part1388 が落とす）
export const ERAS: readonly EraDef[] = [
    { heading: "第一弾〜超星", bs: [1, 9], sd: [1, 2], bsc: [1, 4] },
    { heading: "星座編", bs: [10, 13], sd: [3, 5], bsc: [5, 8] },
    { heading: "覇王編", bs: [14, 18], sd: [6, 9], bsc: [9, 11] },
    { heading: "剣刃編", bs: [19, 23], sd: [10, 18], bsc: [12, 14] },
    { heading: "アルティメット編", bs: [24, 30], sd: [19, 28], bsc: [15, 19] },
    { heading: "烈火伝編", bs: [31, 34], sd: [29, 32], bsc: [20, 24] },
    { heading: "十二神皇編", bs: [35, 39], sd: [33, 36], bsc: [25, 29] },
    { heading: "煌臨編", bs: [40, 43], sd: [37, 42], bsc: [30, 31] },
    { heading: "神煌臨編", bs: [44, 47], sd: [43, 47], bsc: [32, 33] },
    { heading: "超煌臨編", bs: [48, 51], sd: [48, 54], bsc: [34, 35] },
    { heading: "転醒編", bs: [52, 55], sd: [55, 58], bsc: [36, 37] },
]

// 上の表の最後の編より後の弾。「〜○○編」の範囲には入らない
export const AFTER_ERA_INDEX = ERAS.length
export const AFTER_ERA_LABEL = `${ERAS[ERAS.length - 1]!.heading}より後`

// BS・SD が無いデッキの区分名
export const OTHER_ERA_LABEL = "その他"

// 通常弾以外の割り当て（出典：バトルスピリッツ wiki「カードリスト/時期別」の期ごとの商品一覧と
// プロモーションカードページのブロックアイコン、配布記録。#1277）
// 年つき番号：13系は剣刃編（PX13 は初出が2012年11月ショップバトル優勝記念品）、
// 14系はアルティメット編（ブロックアイコン<1>）、15系は烈火伝編（<2>）、16系は十二神皇編。
// PB14-X01 だけは真・転醒編（表の最後の編より後）で、年の機械的な寄せをしない
const PROMO_ERA: Record<string, number> = {
    CP13: 3, EX13: 3, LM13: 3, P13: 3, PX13: 3, SJ13: 3, X13: 3, PB13: 3,
    SJ12: 2, KA12: 2, KF: 2, PB12: 2, GX12: 2,
    P14: 4, CP14: 4, PX14: 4, LM14: 4, SJ14: 4,
    P15: 5, PX15: 5, SJ15: 5, PB15: 5, LM15: 5,
    P16: 6, PX16: 6, SJ16: 6, PB16: 6, LM16: 6, GX16: 6,
    P17: 7, PX17: 7, SJ17: 7, PB17: 7, LM17: 7, CB01: 7, CB02: 7, CB03: 7, CB04: 7,
    P18: 8, PX18: 8, SJ18: 8, PB18: 8, LM18: 8, CB05: 8, CB06: 8, CB07: 8, CB08: 8,
    P19: 9, PX19: 9, SJ19: 9, PB01: 9, PB02: 9, PB05: 9, LM19: 9, CB09: 9, CB10: 9, CB11: 9, CB12: 9,
    CB13: 10, CB14: 10, CB15: 10, CB16: 10, CB17: 10, // 転醒編（docs/design/TENSEI_ERA.md）
    PB14: AFTER_ERA_INDEX,
}

// 接頭辞だけでは期が決まらず、時期別ページに単体で載っているカード
const CARD_ERA: Record<string, number> = {
    "X13-09": 5, // 第7期プロモ欄（フィギュア初回特典）
    "SJ15-20": 6, // 第8期プロモ欄
}

// 年なし連番（P・PX・X・EX・GX）は配布時期順なので番号帯で分ける。境の根拠：
// P026=2010/8・P030=2010/11（ショップバトル参加記念品）、P049〜=2011/9プロモパックVol.1、P079〜084=MAX2012
// PX07=2010/6・PX08=2010/9・PX13=2011/8・PX14=2011/11・PX19=2012/8（ショップバトル優勝記念品）
// X004=2010/8・X005=2010/9・X011=2011/7・X014=2011/12・X021/022=BS18（2012/7）キャンペーン
// EX006=2010/5・EX007=2010/12・EX014=2011/7・EX015=2012/1・EX026=2012/7・EX027〜032=2012/10〜11
// GX02〜08=2010/5（コアの光主セット・CD封入GX08は2010/5/26）、GX01・09〜20=2011年、GX21〜26=2012年
const NUMBER_BANDS: Record<string, [number, number][]> = {
    // [その編の最後の番号, 編] を小さい順に
    P: [[26, 0], [48, 1], [84, 2]],
    PX: [[7, 0], [13, 1], [19, 2]],
    X: [[4, 0], [11, 1], [22, 2]],
    EX: [[6, 0], [14, 1], [26, 2], [32, 3]],
    GX: [[8, 0], [20, 1], [26, 2]], // GX01だけ2011年（チャンピオンシップ2011）で例外
}

function bandEra(prefix: string, n: number): number | null {
    const bands = NUMBER_BANDS[prefix]
    if (!bands) return null
    if (prefix === "GX" && n === 1) return 1
    for (const [hi, era] of bands) if (n <= hi) return era
    return null
}

// 弾コード（BS12・SD03・BSC15 等）が属する編の番号。判定できないものは null（その他）
export function eraIndexOfSeries(series: string): number | null {
    if (series in PROMO_ERA) return PROMO_ERA[series]!
    const m = /^(BS|SD|BSC)(\d+)$/.exec(series)
    if (!m) return null
    const n = Number(m[2])
    const idx = ERAS.findIndex((e) => {
        const [lo, hi] = m[1] === "BS" ? e.bs : m[1] === "SD" ? e.sd : e.bsc
        return n >= lo && n <= hi
    })
    if (idx >= 0) return idx
    // 範囲の上限を超えた弾は最後の編より後（BS55 等）
    const last = ERAS[ERAS.length - 1]!
    const hi = m[1] === "BS" ? last.bs[1] : m[1] === "SD" ? last.sd[1] : last.bsc[1]
    return n > hi ? AFTER_ERA_INDEX : null
}

// カードID（BS12-001・P049・PX08 等）が属する編の番号。判定できないものは null（その他）
export function eraIndexOfCardId(cardId: string): number | null {
    if (cardId in CARD_ERA) return CARD_ERA[cardId]!
    if (!cardId.includes("-")) {
        const m = /^([A-Z]+)(\d+)/.exec(cardId)
        if (m && m[1]! in NUMBER_BANDS) return bandEra(m[1]!, Number(m[2]))
    }
    const series = cardId.includes("-") ? cardId.split("-")[0]! : cardId.replace(/\d.*$/, "")
    return eraIndexOfSeries(series)
}

// デッキの環境区分 = 入っているカードのうち最も新しい編。判定できるカードが無ければ null（その他）
export function deckEraIndex(cards: Record<string, number>): number | null {
    let best: number | null = null
    for (const [cardId, count] of Object.entries(cards)) {
        if (count <= 0) continue
        const idx = eraIndexOfCardId(cardId)
        if (idx !== null && (best === null || idx > best)) best = idx
    }
    return best
}

export function eraLabel(eraIndex: number | null): string {
    if (eraIndex === null) return OTHER_ERA_LABEL
    return eraIndex === AFTER_ERA_INDEX ? AFTER_ERA_LABEL : ERAS[eraIndex]!.heading
}

// 編ごとの見出しで分ける。見出しは編の古い順、「その他」は最後。空の編は出さない
export function groupByEra<T>(items: readonly T[], eraOf: (item: T) => number | null): { eraIndex: number | null; heading: string; items: T[] }[] {
    const groups: { eraIndex: number | null; heading: string; items: T[] }[] = []
    for (let i = 0; i < ERAS.length; i++) {
        const inEra = items.filter((it) => eraOf(it) === i)
        if (inEra.length > 0) groups.push({ eraIndex: i, heading: ERAS[i]!.heading, items: inEra })
    }
    const after = items.filter((it) => eraOf(it) === AFTER_ERA_INDEX)
    if (after.length > 0) groups.push({ eraIndex: AFTER_ERA_INDEX, heading: AFTER_ERA_LABEL, items: after })
    const other = items.filter((it) => eraOf(it) === null)
    if (other.length > 0) groups.push({ eraIndex: null, heading: OTHER_ERA_LABEL, items: other })
    return groups
}

// ランダム選択の範囲。「全区分」「〜○○編（それ以前全部）」「○○編のみ」
export type EraRange = { kind: "all" } | { kind: "upTo"; eraIndex: number } | { kind: "only"; eraIndex: number }

export function eraRangeValue(range: EraRange): string {
    return range.kind === "all" ? "all" : `${range.kind}:${range.eraIndex}`
}

export function parseEraRange(value: string): EraRange {
    const m = /^(upTo|only):(\d+)$/.exec(value)
    if (!m) return { kind: "all" }
    const eraIndex = Number(m[2])
    if (eraIndex < 0 || eraIndex >= ERAS.length) return { kind: "all" }
    return { kind: m[1] as "upTo" | "only", eraIndex }
}

// 範囲セレクトの選択肢（値と表示名）。「その他」と「最後の編より後」は全区分にだけ含まれる
export function eraRangeOptions(): { value: string; label: string }[] {
    const options = [{ value: "all", label: "全区分" }]
    ERAS.forEach((era, i) => options.push({ value: eraRangeValue({ kind: "upTo", eraIndex: i }), label: `〜${era.heading}` }))
    ERAS.forEach((era, i) => options.push({ value: eraRangeValue({ kind: "only", eraIndex: i }), label: `${era.heading}のみ` }))
    return options
}

export function eraInRange(eraIndex: number | null, range: EraRange): boolean {
    if (range.kind === "all") return true
    if (eraIndex === null || eraIndex === AFTER_ERA_INDEX) return false
    return range.kind === "upTo" ? eraIndex <= range.eraIndex : eraIndex === range.eraIndex
}

// 範囲内の候補だけに絞る（「ランダム対戦する」の抽選で使う。#1281）
export function decksInEraRange<T extends { eraIndex: number | null }>(candidates: readonly T[], range: EraRange): T[] {
    return candidates.filter((c) => eraInRange(c.eraIndex, range))
}

// ランダム対戦の抽選範囲の指定（#1285）。
// 編ごとの範囲指定とは別に、「選択したデッキだけを相手にする」が ON のときは
// 選択集合だけが候補（構築済みやネタデッキは環境区分と関係ないため、編区分とは分ける）。
// OFF のときは編範囲が候補
export interface RandomScopeSettings {
    selectedOnly: boolean
    selectedValues: readonly string[]
}

export function randomCandidates<T extends { value: string; eraIndex: number | null }>(
    candidates: readonly T[],
    range: EraRange,
    scope: RandomScopeSettings,
): T[] {
    if (scope.selectedOnly) {
        const selected = new Set(scope.selectedValues)
        return candidates.filter((c) => selected.has(c.value))
    }
    return decksInEraRange(candidates, range)
}

// 範囲内の候補から1件選ぶ。候補が2件以上あれば現在のデッキを避ける。候補0件は null
export function pickRandomDeck<T extends { value: string; eraIndex: number | null }>(
    candidates: readonly T[],
    range: EraRange,
    currentValue: string,
    rand: () => number = Math.random,
): T | null {
    const inRange = decksInEraRange(candidates, range)
    if (inRange.length === 0) return null
    const pool = inRange.length >= 2 ? inRange.filter((c) => c.value !== currentValue) : inRange
    const usable = pool.length > 0 ? pool : inRange
    return usable[Math.min(usable.length - 1, Math.floor(rand() * usable.length))]!
}
