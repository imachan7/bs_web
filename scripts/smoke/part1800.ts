// smoke パート1800（効果文の【…】の札の種類分け：effectBadgeKind・effectLineSegments・effectInlineHtml）
import { assert, getCard } from "./helpers"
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

console.log("すべてのチェックに合格しました 🎉（part1800）")
