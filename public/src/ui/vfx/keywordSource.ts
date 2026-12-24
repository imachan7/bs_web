// ログの文から、キーワードの演出に出すカード名を取り出す。
// 「アキラは手札のXの【チェンジ】を使用した。」→ X／「Xの【突進】：…」→ X／「X：【不死】で…」→ X。
// カード名には「の」が入ることがあるので、「の」で切らず、前後の決まった言い回しだけを外す
export function keywordSourceName(line: string, playerNames: readonly string[]): string {
    const at = line.indexOf("【")
    if (at < 0) return ""
    const name = line
        .slice(0, at)
        .replace(/^.*の効果で/, "")
        .replace(/[：:の]\s*$/, "")
        .trim()
    // 「プレイヤー名は…」「プレイヤー名の…」の頭を外す
    const player = playerNames.find((n) => n !== "" && (name.startsWith(`${n}は`) || name.startsWith(`${n}の`) || name === n))
    const rest = player === undefined ? name : name.slice(player.length + 1)
    return rest.replace(/^(?:相手の)?(?:手札|トラッシュ|手元|フィールド|オープンした|破棄した)の?/, "").split("：")[0]!.trim()
}
