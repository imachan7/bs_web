// smoke パート1539（#639 PR1：デッキビルダーのキーワード絞り込み「持つ／効果で扱う」）
import { loadAllCards } from "../../data/loadCards"
import { buildMentionedKeywords, matchesKeywordFilter, ownedKeywordsOf } from "../../public/src/deck/logic/keywords"
import { colorGroupOf, compareByColorTypeCost, groupKeyOf, groupLabelOf, groupPoolCards } from "../../public/src/deck/logic/poolGroup"
import { activeChipCount, hasActiveFilter } from "../../public/src/deck/logic/filterState"
import { assert, getCard } from "./helpers"

const CLASH_GRANT = "BS09-056" // 星創られし場所（ネクサス・効果文で【激突】を付与）
const AWAKEN_REF = "BS04-001" // クナノミ（スピリット・効果文で【覚醒】を参照）
const TENSHO_OWN = "BS04-X13" // 魔龍帝ジークフリード（スピリット・【転召】を持つ）
const RENSA_OWN = "BS19-006" // ケファレダガー（スピリット・LABELED_KEYWORDS の【連鎖】を持つ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CLASH_GRANT).name === "星創られし場所" && getCard(CLASH_GRANT).type === "nexus", "CLASH_GRANTは星創られし場所")
    assert(getCard(AWAKEN_REF).name === "クナノミ" && getCard(AWAKEN_REF).type === "spirit", "AWAKEN_REFはクナノミ")
    assert(getCard(TENSHO_OWN).name === "魔龍帝ジークフリード" && getCard(TENSHO_OWN).type === "spirit", "TENSHO_OWNは魔龍帝ジークフリード")
    assert(getCard(RENSA_OWN).name === "ケファレダガー" && getCard(RENSA_OWN).type === "spirit", "RENSA_OWNはケファレダガー")
}

const allCards = loadAllCards()
const mentioned = buildMentionedKeywords(allCards)

console.log("=== 1. 効果文にだけキーワードを書いたカード（動く場面・動かない場面） ===")
{
    const grantCard = getCard(CLASH_GRANT)
    const refCard = getCard(AWAKEN_REF)
    assert(!ownedKeywordsOf(grantCard).has("clash"), "星創られし場所は【激突】を自身で持たない")
    assert(mentioned.get(CLASH_GRANT)?.has("clash") === true, "星創られし場所は【激突】を効果で扱う")
    assert(matchesKeywordFilter(grantCard, new Set(["clash"]), mentioned.get(CLASH_GRANT), false, true), "「効果で扱う」のみで【激突】付与が出る")
    assert(matchesKeywordFilter(grantCard, new Set(["clash"]), mentioned.get(CLASH_GRANT), true, true), "初期（両方オン）で【激突】付与が出る")
    assert(!matchesKeywordFilter(grantCard, new Set(["clash"]), mentioned.get(CLASH_GRANT), true, false), "「持つ」のみでは【激突】付与が出ない")
    assert(!matchesKeywordFilter(grantCard, new Set(["clash"]), mentioned.get(CLASH_GRANT), false, false), "両方オフ（持つ扱い）では【激突】付与が出ない")

    assert(!ownedKeywordsOf(refCard).has("awaken"), "クナノミは【覚醒】を自身で持たない")
    assert(mentioned.get(AWAKEN_REF)?.has("awaken") === true, "クナノミは【覚醒】を効果で扱う")
    assert(matchesKeywordFilter(refCard, new Set(["awaken"]), mentioned.get(AWAKEN_REF), false, true), "「効果で扱う」のみで【覚醒】参照が出る")
    assert(!matchesKeywordFilter(refCard, new Set(["awaken"]), mentioned.get(AWAKEN_REF), true, false), "「持つ」のみでは【覚醒】参照が出ない")
}

console.log("=== 2. キーワードを持つカード（kind:keyword と LABELED_KEYWORDS） ===")
{
    const tenshoCard = getCard(TENSHO_OWN)
    const rensaCard = getCard(RENSA_OWN)
    assert(ownedKeywordsOf(tenshoCard).has("tensho"), "魔龍帝ジークフリードは【転召】を持つ")
    assert(matchesKeywordFilter(tenshoCard, new Set(["tensho"]), mentioned.get(TENSHO_OWN), true, false), "「持つ」のみで【転召】持ちが出る")
    assert(matchesKeywordFilter(tenshoCard, new Set(["tensho"]), mentioned.get(TENSHO_OWN), true, true), "初期（両方オン）で【転召】持ちが出る")
    assert(!matchesKeywordFilter(tenshoCard, new Set(["tensho"]), mentioned.get(TENSHO_OWN), false, true), "「効果で扱う」のみでは【転召】を持つだけのカードは出ない")

    assert(ownedKeywordsOf(rensaCard).has("rensa"), "ケファレダガーは LABELED_KEYWORDS の【連鎖】を持つ")
    assert(matchesKeywordFilter(rensaCard, new Set(["rensa"]), mentioned.get(RENSA_OWN), true, false), "「持つ」のみで【連鎖】持ちが出る")
    assert(!matchesKeywordFilter(rensaCard, new Set(["rensa"]), mentioned.get(RENSA_OWN), false, true), "「効果で扱う」のみでは【連鎖】を持つだけのカードは出ない")
}

console.log("=== 3. 色→タイプ→コスト順の比較と見出し（B） ===")
{
    const redSpirit1 = getCard("BS04-001") // 赤・スピリット・コスト1
    const redSpirit4 = getCard("BS19-006") // 赤・スピリット・コスト4
    const redNexus = getCard("BS09-056") // 赤・ネクサス・コスト4
    const purpleSpirit = allCards.find((c) => c.colors.length === 1 && c.colors[0] === "purple" && c.type === "spirit")
    const multiCard = allCards.find((c) => c.colors.length > 1)
    assert(purpleSpirit !== undefined && multiCard !== undefined, "紫単色スピリットと多色カードが存在する")
    if (purpleSpirit && multiCard) {
        // 同色・同タイプならコスト昇順
        assert(compareByColorTypeCost(redSpirit1, redSpirit4) < 0, "赤スピリット内はコスト1がコスト4より先")
        // 同色ならスピリットがネクサスより先
        assert(compareByColorTypeCost(redSpirit4, redNexus) < 0, "同色内はスピリットがネクサスより先")
        // 色順：赤 < 紫 < 多色
        assert(compareByColorTypeCost(redNexus, purpleSpirit) < 0, "赤ネクサスは紫スピリットより先")
        assert(compareByColorTypeCost(purpleSpirit, multiCard) < 0, "単色（紫）は多色枠より先")
        assert(colorGroupOf(multiCard) === "multi", "多色カードは multi 枠に入る")
        assert(groupLabelOf(redSpirit1) === "赤・スピリット", "赤スピリットの見出しは「赤・スピリット」")
        assert(groupLabelOf(multiCard).startsWith("多色・"), "多色カードの見出しは「多色・」で始まる")
    }

    // 段階表示（200件→400件）で見出しだけが残る／同じ見出しが2回出る、が起きないこと
    const sorted = [...allCards].sort(compareByColorTypeCost)
    for (const limit of [200, 400]) {
        const shown = sorted.slice(0, limit)
        const groups = groupPoolCards(shown, sorted)
        const keys = groups.map((g) => g.key)
        assert(groups.length > 0, `先頭${limit}件で見出しグループが作られる`)
        assert(groups.every((g) => g.cards.length > 0), `先頭${limit}件で0枚の見出しが無い`)
        assert(new Set(keys).size === keys.length, `先頭${limit}件で同じ見出しが2回出ない`)
        const flatIds = groups.flatMap((g) => g.cards.map((c) => c.cardId))
        assert(flatIds.length === shown.length, `先頭${limit}件の全カードが過不足なくグループに収まる`)
        // 境界の1枚：200件目と201件目が同グループなら、400件でも1つのグループに統合されている
        if (limit === 400 && groupKeyOf(sorted[199]!) === groupKeyOf(sorted[200]!)) {
            const boundaryKey = groupKeyOf(sorted[199]!)
            assert(groups.filter((g) => g.key === boundaryKey).length === 1, "200件境界をまたぐグループも1見出しに統合される")
        }
    }
    assert(groupPoolCards([], sorted).length === 0, "0件のときは見出しも0件")
}

console.log("=== 4. 条件が空かの判定（C：検索主導線） ===")
{
    const empty = { search: "", colors: 0, types: 0, costs: 0, flags: 0, series: 0, keywords: 0, families: 0, notes: 0, favorites: 0 }
    assert(activeChipCount(empty) === 0 && !hasActiveFilter(empty), "すべて空なら条件なし（検索強調対象）")
    assert(!hasActiveFilter({ ...empty, search: "   " }), "空白だけの検索語は条件なし扱い")
    assert(hasActiveFilter({ ...empty, search: "破壊" }), "検索語が入れば条件あり")
    assert(activeChipCount({ ...empty, colors: 1, costs: 2 }) === 3 && hasActiveFilter({ ...empty, colors: 1, costs: 2 }), "チップ選択があれば条件あり・件数合算")
    assert(activeChipCount({ ...empty, favorites: 1 }) === 1 && hasActiveFilter({ ...empty, favorites: 1 }), "お気に入りリスト選択も条件あり")
}

console.log("すべてのチェックに合格しました 🎉（part1540）")
