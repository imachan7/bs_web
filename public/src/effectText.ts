// 効果文の表示用の補足。カードデータ（印刷どおりの文面）は書き換えず、画面に出すときだけ補う

// 節の切り出しはサーバー側の通知（見出しの特定）とも共有するため shared に置き、ここから出す
export { effectSections, isEffectBadgeOnlyLine } from "../../shared/rules/effectSections"

export type EffectSegment =
    | { text: string; note?: undefined; keyword?: undefined }
    | { text: string; note: true; keyword?: undefined }
    | { text: string; keyword: true; note?: undefined }

const BURST_HEAD = /^【バースト/
const NEXT_BLOCK = /^(Lv[1-5]|フラッシュ|メイン|【)/
const SUMMON_OR_DEPLOY = /(召喚|配置)する/g
const KEYWORD_BADGE = /【([^】]+)】/g

function splitKeywords(text: string): EffectSegment[] {
    const out: EffectSegment[] = []
    let last = 0
    for (const m of text.matchAll(KEYWORD_BADGE)) {
        if (m.index > last) out.push({ text: text.slice(last, m.index) })
        out.push({ text: m[1]!, keyword: true })
        last = m.index + m[0].length
    }
    if (last < text.length) out.push({ text: text.slice(last) })
    return out
}

// バースト効果の「召喚する／配置する」は、「コストを支払わずに」と書かれていなくても無償
// （ブロックアイコン《1》までのカード。いま実装しているカードはすべて該当。docs/design/BURST.md。2026-09-28 ユーザー確認）
export function effectLineSegments(effect: string): EffectSegment[][] {
    let inBurst = false
    return effect.split("\n").map((line) => {
        if (BURST_HEAD.test(line)) {
            inBurst = true
            return splitKeywords(line)
        }
        if (NEXT_BLOCK.test(line)) inBurst = false
        if (!inBurst || line.includes("コストを支払わずに")) return splitKeywords(line)
        const out: EffectSegment[] = []
        let last = 0
        for (const m of line.matchAll(SUMMON_OR_DEPLOY)) {
            out.push(...splitKeywords(line.slice(last, m.index)), { text: "コストを支払わずに", note: true })
            last = m.index
        }
        out.push(...splitKeywords(line.slice(last)))
        return out
    })
}
