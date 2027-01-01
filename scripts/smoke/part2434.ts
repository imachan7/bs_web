// デッキビルダーのテーマ絞り込みと「創界神ネクサス」分類の確認
import assert from "node:assert/strict"
import { assert as countPass } from "./helpers"
import { loadAllCards, loadReleasedCards } from "../../data/loadCards"
import { activeChipCount, hasActiveFilter, matchesTypeFilter, type FilterType } from "../../public/src/deck/logic/filterState"
import { seriesLabel, seriesOf } from "../../public/src/deck/logic/series"
import { THEMES, THEME_SERIES, themesOf, type Theme } from "../../public/src/deck/logic/theme"

const allCards = loadAllCards()
const frontCards = allCards.filter((c) => c.face !== "back")
const byId = new Map(frontCards.map((c) => [c.cardId, c]))

// 1. 5テーマそれぞれの枚数と代表カードの所属（他テーマへ漏れないこと）
const counts: Record<Theme, number> = {
    diva: 0,
    godzilla: 0,
    digimon: 0,
    kamenRider: 0,
    gundam: 0,
}
for (const c of frontCards) {
    for (const t of themesOf(c)) counts[t]++
}
for (const { id, label } of THEMES) {
    assert.ok(counts[id] > 0, `テーマ「${label}」の該当カードが0枚`)
}
console.log(
    "✅ 5テーマの枚数: " + THEMES.map(({ id, label }) => `${label}=${counts[id]}枚`).join(" / "),
)

// 代表パック・プロモカードの所属と非漏れ
const samples: { theme: Theme; ids: string[] }[] = [
    { theme: "diva", ids: ["BSC16-001", "BSC33-001", "BSC35-001", "P19-22"] },
    { theme: "godzilla", ids: ["BSC19-001", "BSC26-001", "P14-43", "LM18-G07", "PB02-G09"] },
    { theme: "digimon", ids: ["CB02-001", "CB03-CP01", "CB05-001", "CB07-001", "CB11-001", "SD45-001", "P17-12"] },
    { theme: "kamenRider", ids: ["CB04-001", "CB06-001", "CB08-001", "CB09-001", "CB10-001", "CB12-001", "SD42-001", "P17-24", "P19-20"] },
    { theme: "gundam", ids: ["SD52-001", "SD53-001", "SD54-001"] },
]
for (const { theme, ids } of samples) {
    for (const id of ids) {
        const c = byId.get(id)
        assert.ok(c, `代表カード ${id} が収録されている`)
        const got = themesOf(c)
        assert.deepEqual(got, [theme], `${id}（${c.name}）は ${theme} のみに属する（実際: ${got.join(",")}）`)
    }
}
// コラボでも5テーマ外（CB01 ウルトラマン・BSC24 ウルトラ怪獣・通常弾）はどれにも入らない
for (const id of ["CB01-001", "BSC24-001", "BS01-001"]) {
    const c = byId.get(id)
    assert.ok(c, `非該当確認カード ${id} が収録されている`)
    assert.deepEqual(themesOf(c), [], `${id}（${c.name}）は5テーマのどれにも入らない`)
}
console.log("✅ 代表パック・プロモの所属と他テーマへの非漏れを確認")

// 2. 系統「詩姫」を持つカードは収録弾を問わずすべてディーバに属する
const shikiCards = frontCards.filter((c) => c.family.includes("詩姫"))
assert.ok(shikiCards.length >= 400, `系統「詩姫」のカード数（${shikiCards.length}枚）`)
const missedShiki = shikiCards.filter((c) => !themesOf(c).includes("diva"))
assert.deepEqual(missedShiki.map((c) => c.cardId), [], "系統「詩姫」なのにディーバに含まれないカードがある")
// ディーバパック外の詩姫（通常弾・プロモ）も拾えていること
const nonPackShiki = shikiCards.filter((c) => !THEME_SERIES.diva.includes(seriesOf(c.cardId)))
assert.ok(nonPackShiki.length > 0, "ディーバパック外の系統「詩姫」カードも存在する")
console.log(`✅ 系統「詩姫」全${shikiCards.length}枚（うちパック外${nonPackShiki.length}枚）がディーバに属する`)

// 3. 「ネクサス」と「創界神ネクサス」が全ネクサスを重複なく漏れなく分割する
const onlyNexus = new Set<FilterType>(["nexus"])
const onlyGw = new Set<FilterType>(["grandwalker"])
const bothNexus = new Set<FilterType>(["nexus", "grandwalker"])
const onlySpirit = new Set<FilterType>(["spirit"])

const allNexuses = frontCards.filter((c) => c.type === "nexus")
const normalNexuses = allNexuses.filter((c) => matchesTypeFilter(c, onlyNexus))
const gwNexuses = allNexuses.filter((c) => matchesTypeFilter(c, onlyGw))
const unionNexuses = allNexuses.filter((c) => matchesTypeFilter(c, bothNexus))
const overlap = allNexuses.filter((c) => matchesTypeFilter(c, onlyNexus) && matchesTypeFilter(c, onlyGw))

assert.ok(normalNexuses.length > 0 && gwNexuses.length > 0, `通常ネクサス(${normalNexuses.length})・創界神(${gwNexuses.length})とも1枚以上ある`)
assert.deepEqual(overlap.map((c) => c.cardId), [], "通常ネクサスと創界神ネクサスが重複しない")
assert.equal(normalNexuses.length + gwNexuses.length, allNexuses.length, "通常ネクサスと創界神ネクサスで全ネクサスを漏れなく分割する")
assert.equal(unionNexuses.length, allNexuses.length, "両方選べば全ネクサスに一致する")
assert.ok(gwNexuses.every((c) => c.nexusKind === "grandwalker"), "創界神ネクサス絞り込みは grandwalker のみ")
assert.ok(normalNexuses.every((c) => c.nexusKind !== "grandwalker"), "ネクサス絞り込みは grandwalker 以外のみ")

// 両面カードは裏の種別（創界神ネクサスなど）ではなく、表の種別で分類される
const backById = new Map(allCards.filter((c) => c.face === "back").map((c) => [c.cardId, c]))
const dfFronts = frontCards.filter((c) => c.face === "front" && c.backFace && backById.has(c.backFace))
assert.ok(dfFronts.length > 0, "両面カードが収録されている")
for (const c of dfFronts) {
    const frontKey: FilterType = c.type === "nexus" && c.nexusKind === "grandwalker" ? "grandwalker" : c.type
    const back = backById.get(c.backFace!)!
    const backKey: FilterType = back.type === "nexus" && back.nexusKind === "grandwalker" ? "grandwalker" : back.type
    assert.ok(matchesTypeFilter(c, new Set([frontKey])), `${c.cardId} は表（${frontKey}）で一致`)
    if (backKey !== frontKey) {
        assert.ok(!matchesTypeFilter(c, new Set([backKey])), `${c.cardId} は裏（${backKey}）だけでは一致しない`)
    }
}
// 表スピリット・裏創界神ネクサス（BS52-TCP01〜03 相当）の表判定も明示的に確認
const frontSpiritSample = { type: "spirit" as const }
assert.ok(matchesTypeFilter(frontSpiritSample, onlySpirit), "表スピリットはスピリットに一致")
assert.ok(!matchesTypeFilter(frontSpiritSample, onlyGw), "表スピリットは創界神ネクサスに一致しない")
assert.ok(!matchesTypeFilter(frontSpiritSample, onlyNexus), "表スピリットは通常ネクサスに一致しない")
console.log(`✅ ネクサス(${normalNexuses.length}枚)と創界神ネクサス(${gwNexuses.length}枚)が全${allNexuses.length}枚を完全分割・両面(${dfFronts.length}枚)も表判定 OK`)

// 4. filterState の件数集計に themes が含まれる
const empty = { search: "", colors: 0, types: 0, costs: 0, flags: 0, themes: 0, series: 0, keywords: 0, families: 0, notes: 0, favorites: 0 }
assert.equal(activeChipCount({ ...empty, themes: 2 }), 2, "テーマ選択数がチップ件数に加算される")
assert.equal(hasActiveFilter({ ...empty, themes: 1 }), true, "テーマ選択だけで絞り込み中扱いになる")

// 5. 本番で見える弾のうち、名前が「コラボ」「ディーバ」で始まるのに5テーマに含まれない弾を一覧表示（落とさない）
const coveredSeries = new Set(Object.values(THEME_SERIES).flat())
const releasedSeries = [...new Set(loadReleasedCards(true).map((c) => seriesOf(c.cardId)))].sort()
const uncovered = releasedSeries
    .filter((s) => !coveredSeries.has(s))
    .map((s) => ({ s, label: seriesLabel(s) }))
    .filter(({ label }) => /^(コラボ|ディーバ)/.test(label))
console.log(
    "ℹ️ 本番で見える「コラボ／ディーバ」系で5テーマ外の弾: "
    + (uncovered.length > 0 ? uncovered.map(({ s, label }) => `${s}（${label}）`).join("、") : "なし"),
)

countPass(true, "part2434 の確認を全部通った")
console.log("すべてのチェックに合格しました 🎉（part2434）")
