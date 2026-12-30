// 印刷された《煌臨》（kind:"kourin"）の値を、効果文と照らす。
// 型は「書き忘れ」を落とすが、「書いた値が効果文と違う」「条件が空」は通すので、ここで落とす（2026-12-24）
import type { CardData } from "../server/src/type"

// 《煌臨》／《神煌臨》／《檀黎斗神煌臨》／《超煌臨》する側の文だけを拾う（「《煌臨》でカードを重ねるとき」は重ねられる側の別の効果）
const PRINTED = /(メイン|フラッシュ)?《(檀黎斗神|神|超)?煌臨[：:]([^》]+)》(『[^』]*』)?\s*([^\n]*手札(?:から|にあるこのカードを)[^\n]*重ねる)/g

export function checkKourinText(c: CardData, add: (cardId: string, message: string) => void): void {
    const entries = c.effects.filter((e) => e.kind === "kourin")
    const printed = [...c.effect.matchAll(PRINTED)]
    if (entries.length !== printed.length) {
        add(c.cardId, `《煌臨》の数が効果文と違う（効果文 ${printed.length}・データ ${entries.length}）`)
        return
    }
    entries.forEach((e, i) => {
        const [, prefix = "", godMark = "", condition, heading = "", body = ""] = printed[i]!
        const want = {
            soul: godMark === "超" ? "toOwnSpirit" : body.includes("除外") ? "exclude" : "trash",
            onto: body.includes("対象の自分のスピリット/アルティメット") ? "spiritOrUltimate" : body.includes("対象の自分のアルティメット") ? "ultimate" : "spirit",
            turn: heading.includes("お互い") ? "both" : heading.includes("相手") ? "opponent" : "own",
            phase: heading.includes("メインステップ") ? "main" : heading.includes("ステップ") ? "attack" : "any", // 『自分のターン』はステップ不問（BS43-X01）
            timing: heading.includes("開始時") ? "stepStart" : prefix === "メイン" ? "main" : "flash",
        }
        const have = {
            soul: typeof e.soul === "object" ? "toOwnSpirit" : e.soul,
            onto: e.onto,
            turn: e.window.turn,
            phase: e.window.phase,
            timing: e.window.timing,
        }
        for (const k of ["soul", "onto", "turn", "phase", "timing"] as const) {
            if (want[k] !== have[k]) add(c.cardId, `${e.id}：《煌臨》の ${k} が効果文と違う（効果文 ${want[k]}・データ ${have[k]}）`)
        }
        if (godMark === "超") {
            if (e.kourinKind !== "super") {
                add(c.cardId, `${e.id}：効果文は《超煌臨》だが kourinKind が "super" ではない`)
            } else if (Object.keys(e.soul.toOwnSpirit).length === 0) {
                add(c.cardId, `${e.id}：《超煌臨》の soul.toOwnSpirit が空`)
            }
        } else if (godMark === "檀黎斗神") {
            const wantCoreTo = body.includes("自分のスピリットに置く") ? "ownSpirit" : body.includes("スピリットに置く") ? "anySpirit" : null
            if (e.kourinKind === "normal" || e.kourinKind === "super" || e.kourinKind.type !== "kuroto") {
                add(c.cardId, `${e.id}：効果文は《檀黎斗神煌臨》だが kourinKind.type が "kuroto" ではない`)
            } else if (wantCoreTo === null) {
                add(c.cardId, `${e.id}：《檀黎斗神煌臨》の効果文からコア置き先（スピリットに置く／自分のスピリットに置く）を読み取れない`)
            } else if (e.kourinKind.coreTo !== wantCoreTo) {
                add(c.cardId, `${e.id}：《檀黎斗神煌臨》の coreTo が効果文と違う（効果文 ${wantCoreTo}・データ ${e.kourinKind.coreTo}）`)
            }
        } else if (godMark === "神") {
            const wantCoreTo = body.includes("自分のスピリットに置く") ? "ownSpirit" : body.includes("スピリットに置く") ? "anySpirit" : null
            if (e.kourinKind === "normal" || e.kourinKind === "super" || e.kourinKind.type !== "god") {
                add(c.cardId, `${e.id}：効果文は《神煌臨》だが kourinKind.type が "god" ではない`)
            } else if (wantCoreTo === null) {
                add(c.cardId, `${e.id}：《神煌臨》の効果文からコア置き先（スピリットに置く／自分のスピリットに置く）を読み取れない`)
            } else if (e.kourinKind.coreTo !== wantCoreTo) {
                add(c.cardId, `${e.id}：《神煌臨》の coreTo が効果文と違う（効果文 ${wantCoreTo}・データ ${e.kourinKind.coreTo}）`)
            }
        } else if (e.kourinKind !== "normal") {
            add(c.cardId, `${e.id}：効果文は通常の《煌臨》だが kourinKind が "normal" ではない`)
        }
        if (Object.keys(e.filter).length === 0) add(c.cardId, `${e.id}：《煌臨》の条件（${condition}）が filter に書かれていない`)
        const wantFrom: ("hand" | "tegamoto" | "trash")[] = ["hand"]
        if (/手元からでも《(?:神|超)?煌臨》/.test(c.effect)) wantFrom.push("tegamoto")
        if (/トラッシュからでも《(?:神|超)?煌臨》|トラッシュにあるこのカードは[^。\n]*《(?:神|超)?煌臨》できる/.test(c.effect)) wantFrom.push("trash")
        const haveFrom = [...e.from].sort().join(",")
        const wantFromSorted = [...wantFrom].sort().join(",")
        if (haveFrom !== wantFromSorted) {
            add(c.cardId, `${e.id}：《煌臨》の from が効果文と違う（効果文 [${wantFrom.join(", ")}]・データ [${e.from.join(", ")}]）`)
        }
    })
}
