// 印刷された《煌臨》（kind:"kourin"）の値を、効果文と照らす。
// 型は「書き忘れ」を落とすが、「書いた値が効果文と違う」「条件が空」は通すので、ここで落とす（2026-12-24）
import type { CardData } from "../server/src/type"

// 《煌臨》する側の文だけを拾う（「《煌臨》でカードを重ねるとき」は重ねられる側の別の効果）
const PRINTED = /(メイン|フラッシュ)?《煌臨[：:]([^》]+)》(『[^』]*』)?\s*([^\n]*手札(?:から|にあるこのカードを)[^\n]*重ねる)/g

export function checkKourinText(c: CardData, add: (cardId: string, message: string) => void): void {
    const entries = c.effects.filter((e) => e.kind === "kourin")
    const printed = [...c.effect.matchAll(PRINTED)]
    if (entries.length !== printed.length) {
        add(c.cardId, `《煌臨》の数が効果文と違う（効果文 ${printed.length}・データ ${entries.length}）`)
        return
    }
    entries.forEach((e, i) => {
        const [, prefix = "", condition, heading = "", body = ""] = printed[i]!
        const want = {
            soul: body.includes("除外") ? "exclude" : "trash",
            onto: body.includes("対象の自分のアルティメット") ? "ultimate" : "spirit",
            turn: heading.includes("お互い") ? "both" : heading.includes("相手") ? "opponent" : "own",
            phase: heading.includes("メインステップ") ? "main" : heading.includes("ステップ") ? "attack" : "any", // 『自分のターン』はステップ不問（BS43-X01）
            timing: heading.includes("開始時") ? "stepStart" : prefix === "メイン" ? "main" : "flash",
        }
        const have = { soul: e.soul, onto: e.onto, turn: e.window.turn, phase: e.window.phase, timing: e.window.timing }
        for (const k of ["soul", "onto", "turn", "phase", "timing"] as const) {
            if (want[k] !== have[k]) add(c.cardId, `${e.id}：《煌臨》の ${k} が効果文と違う（効果文 ${want[k]}・データ ${have[k]}）`)
        }
        if (Object.keys(e.filter).length === 0) add(c.cardId, `${e.id}：《煌臨》の条件（${condition}）が filter に書かれていない`)
    })
}
