// 効果文を節（見出し行＋本文）に切り分ける。効果の通知・選択の欄・発動中の説明・
// 同時誘発の札など「その効果の節だけ」を出す表示は、すべてここを通す（#1761）。
// 以前は見出しの正規表現が表示ごとに写してあり、【封印時】だけの行を見出しとして
// 扱ったため、次の節を切り出すと【封印時】が抜け、いつでも発揮する効果に見えた。

// 節の見出しの行（Lv の指定・【キーワード】・『〜時』・メイン/フラッシュ〔《煌臨》《チェンジ》も〕・《転醒》・【バースト）
// 『〜』は、それだけの行のときだけ見出し。「『このスピリットの召喚時』効果を持つ相手の〜」のように続く行は本文（36枚）
const EFFECT_HEADING_LINE = /^(Lv\d([･・/]Lv\d)*($|『|：|【|《(?:六天|零)?転醒：)|《(?:六天|零)?転醒：|(【[^】]*】)+($|Lv|『|メイン|フラッシュ|《(?:六天|零)?転醒：)|『[^』]*』$|(メイン|フラッシュ)(：|【|『|《|$)|《(?:檀黎斗神|神|超)?煌臨：|【S?バースト)/

// 【封印時】のように、行に状態の札だけがある行。札の一覧は書かず形で判定する
const BADGE_ONLY_LINE = /^(【[^】]+】)+$/

export function isEffectHeadingLine(line: string): boolean {
    return EFFECT_HEADING_LINE.test(line)
}

export function isEffectBadgeOnlyLine(line: string): boolean {
    return BADGE_ONLY_LINE.test(line.trim())
}

// 【連鎖：条件…】は「下の効果を続けて発揮する」なので、独立した節にせず、直前の効果の節に続ける。
// 分けると、本体の効果文が消えて【連鎖】の行だけが出る（2026-12-27。175枚）
const RENSA_LINE = /^【連鎖[：:】]/

// 札だけの行は独立した節にせず、次の節の頭に付ける（【封印時】の次の Lv 見出し、
// 【召喚条件：…】の次の Lv 見出しなど）。札の次が本文なら、その札が見出しの節になる
// （【合体時】だけの行＋本文、【バースト：条件】だけの行＋本文）。
// 見出しの無い書き出し（本文から始まる効果文）は最初の節としてそのまま残す。
export function effectSections(effect: string): string[][] {
    const out: string[][] = []
    for (const line of effect.split("\n")) {
        const cur = out[out.length - 1]
        const badgeOnly = cur !== undefined && cur.every((l) => isEffectBadgeOnlyLine(l))
        if (cur === undefined || (EFFECT_HEADING_LINE.test(line) && !RENSA_LINE.test(line) && !badgeOnly)) {
            out.push([line])
        } else {
            cur.push(line)
        }
    }
    return out
}
