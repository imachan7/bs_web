// 効果文を節（見出し行＋本文）に切り分ける。効果の通知・選択の欄・発動中の説明・
// 同時誘発の札など「その効果の節だけ」を出す表示は、すべてここを通す（#1761）。
// 以前は見出しの正規表現が表示ごとに写してあり、【封印時】だけの行を見出しとして
// 扱ったため、次の節を切り出すと【封印時】が抜け、いつでも発揮する効果に見えた。

// 節の見出しの行（Lv の指定・【キーワード】・『〜時』・メイン/フラッシュ・【バースト）
const EFFECT_HEADING_LINE = /^(Lv\d([･・/]Lv\d)*($|『|：|【)|(【[^】]*】)+($|Lv|『|メイン|フラッシュ)|『|(メイン|フラッシュ)(：|【|『|$)|【S?バースト)/

// 【封印時】のように、行に状態の札だけがある行。札の一覧は書かず形で判定する
const BADGE_ONLY_LINE = /^(【[^】]+】)+$/

export function isEffectHeadingLine(line: string): boolean {
    return EFFECT_HEADING_LINE.test(line)
}

export function isEffectBadgeOnlyLine(line: string): boolean {
    return BADGE_ONLY_LINE.test(line.trim())
}

// 札だけの行は独立した節にせず、次の節の頭に付ける（【封印時】の次の Lv 見出し、
// 【召喚条件：…】の次の Lv 見出しなど）。札の次が本文なら、その札が見出しの節になる
// （【合体時】だけの行＋本文、【バースト：条件】だけの行＋本文）。
// 見出しの無い書き出し（本文から始まる効果文）は最初の節としてそのまま残す。
export function effectSections(effect: string): string[][] {
    const out: string[][] = []
    for (const line of effect.split("\n")) {
        const cur = out[out.length - 1]
        const badgeOnly = cur !== undefined && cur.every((l) => isEffectBadgeOnlyLine(l))
        if (cur === undefined || (EFFECT_HEADING_LINE.test(line) && !badgeOnly)) {
            out.push([line])
        } else {
            cur.push(line)
        }
    }
    return out
}
