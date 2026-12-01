// 効果文コンパイラ ⑤-期間（docs/design/EFFECT_COMPILER.md §6 単位D）
//
// 節の先頭の期間の言い回しを読む PhraseParser。読めたら DurationPhrase（手書きデータの
// timedEffect の duration 欄と同じ値）と残りの文字列を返す。
// 期間の語が書かれていないときは null でなく { kind: "unwritten" } を返す：『アタック時』効果で
// 期間の書かれていない BP 付与はバトルの間（TIMED_EFFECTS §4。#489 の間違いの元）だが、
// 見出しを知らないここでは決められないので、決めるのは lower に任せる。
// 読めない期間の語（「そのターンの間」＝手書きデータに duration 欄が無い、「次の『相手の
// リフレッシュステップ』で」＝節の頭でない）は null にする（推測しない）。
import type { Parsed, ParseContext, PhraseParser } from "../types"

// 手書きデータの timedEffect の duration 欄の形そのま（turn・battle）。
// { kind: "unwritten" } は欄が手書きデータに現れない方（下参照）
export type DurationPhrase = { duration: "turn" | "battle" } | { kind: "unwritten" }

// §4.5 の Rule 形
type Rule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    match(text: string, ctx: ParseContext): { value: DurationPhrase; consumed: number } | null
}

function rule(id: string, source: string, example: { cardId: string; text: string }, re: RegExp, duration: "turn" | "battle"): Rule {
    return {
        id,
        source,
        example,
        match(text) {
            const m = text.match(re)
            if (!m) return null
            return { value: { duration }, consumed: m[0].length }
        },
    }
}

const DURATION_RULES: Rule[] = [
    rule("duration.thisTurn", "TIMED_EFFECTS §4（ターン区切りの期間つき効果）。手書きデータの timedEffect の duration:\"turn\"。開発用の弾の 224枚中223枚（BS05-008 のみ battle）", { cardId: "BS01-055", text: "このターンの間、自分のスピリットすべてをBP+1000する。" }, /^このターンの間/, "turn"),
    rule("duration.thisTurnChu", "TIMED_EFFECTS §4。手書きデータの duration:\"turn\"。開発用の弾の「このターン中」9枚中9枚", { cardId: "BS01-145", text: "このターン中、ブロックしている自分のスピリットすべてをBP+3000する。" }, /^このターン中/, "turn"),
    rule("duration.thisBattle", "TIMED_EFFECTS §4（バトル区切りの期間つき効果）。手書きデータの duration:\"battle\"。開発用の弾の 9枚中9枚", { cardId: "BS07-074", text: "このバトルの間、系統：「剣獣」を持つ自分のスピリット1体をBP+2000する。" }, /^このバトルの間/, "battle"),
    rule("duration.thatBattle", "TIMED_EFFECTS §4。手書きデータの duration:\"battle\"。開発用の弾の 2枚中2枚", { cardId: "BS12-037", text: "そのバトルの間、そのスピリットのLv1/Lv2/Lv3BPを2000として扱う。" }, /^そのバトルの間/, "battle"),
]

export const DURATION_RULES_EXPORTED: Rule[] = DURATION_RULES

// 節の先頭の期間を読む。規則が2つ当たったら null（§4.3）。
// 期間の語が無ければ { kind: "unwritten" }（consumed 0）。節の頭に「の間」「ターン中」という
// 読めない期間の語があれば null にする（unwritten を返すと lower がバトル扱いにしかねないため）
export const parseDuration: PhraseParser<DurationPhrase> = (text: string, ctx: ParseContext): Parsed<DurationPhrase> | null => {
    const hits = DURATION_RULES.map((r) => ({ r, m: r.match(text, ctx) })).filter((h) => h.m !== null)
    if (hits.length > 1) return null
    if (hits.length === 1) {
        const { r, m } = hits[0]!
        // 期間の語の直後の読点は期間の終わりの印として読み飛ばす
        const rest = text.slice(m!.consumed).replace(/^、/, "")
        const consumed = text.length - rest.length
        return { value: m!.value, rest, consumed, rule: r.id }
    }
    // 節の頭（最初の読点・句点まで）に期間らしい語が残っているときは読めなかった方
    const head = text.slice(0, Math.max(text.indexOf("、"), text.indexOf("。")) + 1 || text.length)
    if (/の間|ターン中/.test(head)) return null
    return { value: { kind: "unwritten" }, rest: text, consumed: 0, rule: "duration.unwritten" }
}
