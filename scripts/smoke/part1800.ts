// smoke パート1800（効果文の【…】の札の種類分け：effectBadgeKind・effectLineSegments・effectInlineHtml）
import { assert, getCard } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { effectBadgeKind, effectInlineHtml, effectLineSegments, type EffectBadgeKind } from "../../public/src/effectText"

console.log("=== 1. effectBadgeKind の全分類ルール ===")
{
    const cases: [string, EffectBadgeKind][] = [
        // seal：「：」より前に「封印」を含む
        ["封印", "seal"],
        ["封印時", "seal"],
        ["超封印", "seal"],
        ["星座封印", "seal"],
        ["神速封印", "seal"],
        ["バースト封印", "seal"],
        ["バースト封印：自分のライフ減少後", "seal"],
        // brave：合体時／合体中／左右合体時／左右合体中（「/」で並ぶものも）
        ["合体時", "brave"],
        ["合体中", "brave"],
        ["左合体時", "brave"],
        ["右合体時", "brave"],
        ["左合体中", "brave"],
        ["右合体中", "brave"],
        ["左合体中/右合体中", "brave"],
        ["左合体時/右合体時", "brave"],
        // sburst / burst
        ["Sバースト：相手の『このスピリットの召喚時』発揮後", "sburst"],
        ["バースト：自分のライフ減少後", "burst"],
        ["バースト転召：自分のライフ減少後", "keyword"],
        // utrigger
        ["Uトリガー", "utrigger"],
        ["WUトリガー", "utrigger"],
        ["XUトリガー", "utrigger"],
        ["トリガーカウンター", "keyword"],
        // condition / accel
        ["召喚条件：自分の赤スピリット1体以上", "condition"],
        ["アクセル：コスト4(2)", "accel"],
        ["アクセル", "accel"],
        // それ以外は keyword（「：」の後ろに「封印」があっても seal にしない）
        ["神速", "keyword"],
        ["激突", "keyword"],
        ["飛翔", "keyword"],
        ["連鎖：封印条件", "keyword"],
    ]
    for (const [label, expected] of cases) {
        const actual = effectBadgeKind(label)
        assert(actual === expected, `【${label}】は ${expected}（実際: ${actual}）`)
    }
}

console.log("=== 1b. 《神託》の札と条件の帯 ===")
{
    const line = effectLineSegments("《神託》〔妖蛇/界渡/化神＆コスト3以上〕")[0]!
    assert(line.length === 2 && line[0]!.badge === "oracle" && line[0]!.text === "神託" && line[1]!.badge === "oracle-cond" && line[1]!.text === "〔妖蛇/界渡/化神＆コスト3以上〕", "《神託》は札、〔条件〕は帯になる")
    const two = effectLineSegments("《神託》〔星竜/界渡＆コスト3以上〕〔ブレイヴ〕")[0]!
    assert(two.length === 2 && two[1]!.badge === "oracle-cond" && two[1]!.text === "〔星竜/界渡＆コスト3以上〕〔ブレイヴ〕", "条件が2つ並んでも、両方が帯に入る（SD43-CP01）")
    const plain = effectLineSegments("このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、")[0]!
    assert(plain.every((x) => x.badge === undefined), "《》の無い「神託」は札にしない")
    const mention = effectLineSegments("自分の《神託》でコアが置かれたとき")[0]!
    assert(mention.filter((x) => x.badge === "oracle").length === 1 && mention.every((x) => x.badge !== "oracle-cond"), "条件の無い《神託》は札だけ")
    const skill = effectLineSegments("〔このネクサスのコア2個をボイドに置く〕相手のスピリット")[0]!
    assert(skill.every((x) => x.badge === undefined), "【神技】のコストの〔〕は帯にしない")
}

console.log("=== 2. 実在カードの効果文から8種類すべてが正しく切り出される ===")
{
    const badgeSet = (cardId: string): Set<EffectBadgeKind> => {
        const out = new Set<EffectBadgeKind>()
        for (const line of effectLineSegments(getCard(cardId).effect)) {
            for (const s of line) {
                if (s.badge !== undefined) out.add(s.badge)
            }
        }
        return out
    }
    const all = new Set<EffectBadgeKind>()
    for (const [id, expected] of [
        ["BS24-065", ["condition", "keyword", "utrigger"]],
        ["BS37-059", ["accel", "seal"]],
        ["BS37-X06", ["sburst", "accel"]],
        ["BS17-056", ["burst", "brave"]],
        ["BS36-057", ["brave"]],
    ] as const) {
        const got = badgeSet(id)
        for (const k of expected) {
            assert(got.has(k), `${id}（${getCard(id).name}）に ${k} が含まれる`)
            all.add(k)
        }
    }
    assert(all.size === 8, `5枚で8種類すべてが揃う（実際: ${all.size}）`)
}

console.log("=== 3. effectInlineHtml がエスケープと種別クラスを両立する ===")
{
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    const html = effectInlineHtml("【封印時】<script>＆【合体時】", esc)
    assert(
        html === '<span class="kwb kwb-seal">封印時</span>&lt;script&gt;＆<span class="kwb kwb-brave">合体時</span>',
        `HTMLエスケープと札クラスが一致する（実際: ${html}）`,
    )
}

console.log("=== 4. 【アクセル】は札・コスト・軽減シンボルに分ける ===")
{
    const syms = (cardId: string) => effectLineSegments(getCard(cardId).effect, getCard(cardId).colors).flat().find((s) => s.symbols !== undefined)?.symbols?.join()
    assert(syms("BS37-059") === "yellow,blue", `(黄1青1) は黄・青（実際: ${syms("BS37-059")}）`)
    assert(syms("BS37-017") === "purple,purple,purple", `(3) はカードの色を3つ（実際: ${syms("BS37-017")}）`)
    assert(effectLineSegments("【アクセル：コスト4(2)】")[0]!.length === 1, "色が分からなければ (2) の文字のまま札に残す")
    // 全カード：軽減の書かれた【アクセル】が、1枚も文字のまま残らない
    const left = loadAllCards().filter((c) => effectLineSegments(c.effect, c.colors).flat().some((s) => s.badge === "accel" && s.text !== "アクセル"))
    assert(left.length === 0, `文字のまま残るカードは無い（${left.map((c) => c.cardId).join()}）`)
}

console.log("=== 《》で書かれる《煌臨》《封印》系 ===")
{
    const shape = (t: string) => effectLineSegments(t).flat().map((x) => (x.badge !== undefined ? `<${x.badge}:${x.text}>` : x.text)).join("")
    assert(shape("フラッシュ《煌臨：赤＆コスト5以上》『お互い") === "フラッシュ<kourin:煌臨><kourin-cond:赤＆コスト5以上>『お互い", "《煌臨：条件》は札と条件の2つ")
    assert(shape("Lv1《転醒：自分のカウント5以下》(転醒は同時に使えない)\nコスト5以上") === "Lv1<rebirth:転醒><rebirth-cond:自分のカウント5以下(転醒は同時に使えない)>コスト5以上", "《転醒：条件》は札と、注釈まで入った帯の2つ")
    assert(shape("《解封》〔自分か相手のライフが減ったとき〕\n◆解封条件を満たしたとき") === "<oracle:解封><oracle-cond:〔自分か相手のライフが減ったとき〕>◆解封条件を満たしたとき", "《解封》は《神託》と同じ札と帯（印刷が同じ）")
    assert(shape("自分の【六天連鎖】/《六天転醒》の条件") === "自分の<keyword:六天連鎖>/<rebirth:六天転醒>の条件", "条件の無い《六天転醒》は札だけ")
    assert(shape("《煌臨》を持つ") === "<kourin:煌臨>を持つ", "条件の無い《煌臨》は札だけ")
    assert(shape("フラッシュ：\n【チェンジ：コスト3[赤][白]】").endsWith("<change:チェンジ><change-cost:コスト3>"), "【チェンジ：コスト】は札とコストの帯の2つ")
    assert(shape("【チェンジ】を持つ") === "<change:チェンジ>を持つ", "コストの無い【チェンジ】は札だけ")
    const changeText = loadAllCards().filter((c) => /チェンジ/.test(effectLineSegments(c.effect ?? "").flat().filter((x) => x.badge !== "change").map((x) => x.text).join("")) && /【チェンジ/.test(c.effect ?? ""))
    assert(changeText.length === 0, `全カードで文字のまま残る【チェンジ】は無い（${changeText.map((c) => c.cardId).join()}）`)
    assert(shape("【煌臨中】Lv2") === "<keyword:煌臨中>Lv2", "【煌臨中】はふつうの札")
    assert(shape("《封印時》Lv1") === "<seal:封印時>Lv1" && shape("《封印中》") === "<seal:封印中>", "《封印時》《封印中》は封印の札")
    assert(shape("《赤シンボル》を《コスト3以上＆Lv1以上》にできる") === "《赤シンボル》を《コスト3以上＆Lv1以上》にできる", "ほかの《》は文字のまま")
    const left = loadAllCards().filter((c) => /《(煌臨|[^》]*封印)/.test(effectLineSegments(c.effect ?? "").flat().filter((x) => x.badge === undefined).map((x) => x.text).join("")))
    assert(left.length === 0, `全カードで文字のまま残る《煌臨》《封印》は無い（${left.map((c) => c.cardId).join()}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1800）")
