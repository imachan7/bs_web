// 「いま発動している効果」の文を1つだけ取り出す。選ぶ欄・確認の帯・同時誘発の札・発動の通知・マジックとバーストの演出は、すべてここを通す。
// どの効果か決まらないときは null を返し、カードの効果文の全体は返さない（全文に落ちると、番号の渡し忘れに気づけない。2027-01-01 ユーザー決定）。
// 渡し忘れは part190（全効果の火入れ）と part2414 が数えて落とす
import type { CardData } from "../../server/src/type"
import { parseEffectSections, sectionsOfEffectId } from "./effectSectionMatch"
import { effectSections } from "./effectSections"

export type MagicEffectTiming = "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"

export type ActiveEffectRef =
    | { by: "id"; effectId: string | undefined } // サーバーが渡す効果の番号（EffectDef.id・《転醒》は rebirthEffectId）
    | { by: "heading"; heading: string | undefined } // 通知の見出し。見出しは別に出すので、本文だけを返す
    | { by: "magic"; timing: MagicEffectTiming | undefined }
    | { by: "burst" }

const BURST_HEAD = /【S?バースト/
const BURST_END = /^(Lv\d(･Lv\d)*($|『|：|【)|【[^】]*】($|Lv|『)|『|メイン：|フラッシュ：)/

export function activeEffectText(card: CardData, ref: ActiveEffectRef): string | null {
    switch (ref.by) {
        case "id": {
            const hit = sectionsOfEffectId(card, ref.effectId, { stripReminders: true })
            if (hit.length > 0) return hit.map((s) => s.lines.join("\n")).join("\n")
            // 効果が1つしかないカードは、番号が無くても決まる
            return parseEffectSections(card.effect, { stripReminders: true }).length <= 1 ? card.effect : null
        }
        case "heading":
            return ref.heading === undefined ? null : bodyOfHeading(card.effect, ref.heading)
        case "magic":
            return ref.timing === undefined ? null : magicText(card.effect, ref.timing)
        case "burst": {
            const lines = card.effect.split("\n")
            const start = lines.findIndex((l) => BURST_HEAD.test(l))
            if (start === -1) return null
            let end = start + 1
            while (end < lines.length && !BURST_END.test(lines[end] ?? "")) end++
            return lines.slice(start, end).join("\n")
        }
    }
}

// 見出し行は Lv1･Lv2『…』／【合体時】Lv2『…』のように行頭が見出しの形。
// 節の頭に付いた【封印時】だけの行も本文の先頭に出す（見出しだけでは封印時と分からない。#1761）
function bodyOfHeading(effect: string, heading: string): string | null {
    for (const section of effectSections(effect)) {
        const start = section.findIndex((l) => l.startsWith(heading))
        if (start === -1) continue
        const rest = section[start]!.slice(heading.length).trim()
        return [...section.slice(0, start), rest, ...section.slice(start + 1)].filter((l) => l !== "").join("\n")
    }
    return null
}

function magicText(effect: string, timing: MagicEffectTiming): string | null {
    // 【トリガーカウンター】等で発揮するのは「■」の行だけ（フラッシュ効果は発揮しない）
    if (timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter") {
        return effect.match(/■([\s\S]*?)(?=(メイン|フラッシュ)：|$)/)?.[1]?.trim() ?? null
    }
    const head = timing === "flash" ? "フラッシュ" : "メイン"
    // 「フラッシュ【旋風:1】」（BS40-084）は、札も効果の文のうち
    const at = [effect.indexOf(`${head}：`), effect.indexOf(`${head}【`)].find((i) => i !== -1)
    if (at === undefined) return null
    const rest = effect.slice(at + head.length).replace(/^：/, "")
    const next = rest.search(/(メイン|フラッシュ)：/)
    return (next === -1 ? rest : rest.slice(0, next)).trim()
}
