// smoke パート1539（#639 PR1：デッキビルダーのキーワード絞り込み「持つ／効果で扱う」）
import { loadAllCards } from "../../data/loadCards"
import { buildMentionedKeywords, matchesKeywordFilter, ownedKeywordsOf } from "../../public/src/deck/logic/keywords"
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

console.log("すべてのチェックに合格しました 🎉（part1540）")
