// smoke パート1825（禁止・制限の一覧に、番号に「-」の無いプロモも入っている）
import { banlistForEra, checkRegulation } from "../../shared/rules/regulation"
import { assert, getCard } from "./helpers"

const LORO = "X015" // 放浪者ロロ（第14回で制限＜1＞）

console.log("=== プロモの制限カード ===")
{
    assert(getCard(LORO).name === "放浪者ロロ", "X015 は放浪者ロロ")
    for (const [era, names] of [
        [2, ["闇騎士トリスタン"]],
        [3, ["闇騎士トリスタン", "プリズモルフォ"]],
        [4, ["闇騎士トリスタン", "プリズモルフォ", "北斗七星龍ジーク・アポロドラゴン"]],
        [5, ["闇騎士トリスタン", "プリズモルフォ", "北斗七星龍ジーク・アポロドラゴン", "放浪者ロロ"]],
    ] as const) {
        for (const name of names) assert(banlistForEra(era)?.limit1.includes(name) === true, `${name}は時代${String(era)}で制限＜1＞`)
    }
    const rekka = { from: null, to: 5, banlist: true } as const
    assert(checkRegulation({ [LORO]: 2 }, rekka) !== null, "烈火伝編の制限ありで2枚は入れられない")
    assert(checkRegulation({ [LORO]: 1 }, rekka) === null, "1枚なら入れられる")
}

console.log("すべてのチェックに合格しました 🎉（part1825）")
