// 神話ブレイヴの「合体条件：〜創界神ネクサス」の文から合体条件を作る。土台を作る new-unit-cards.ts と、照らす check-staging-fields.ts の両方が使う
export const COLOR_OF: Record<string, string> = { 赤: "red", 紫: "purple", 緑: "green", 白: "white", 黄: "yellow", 青: "blue" }

export function nexusBraveConditionOf(text: string): Record<string, unknown> {
    const named = text.match(/^「(.+)」$/)
    if (named) return { side: "own", name: named[1] }
    const pick: Record<string, unknown> = { side: "own" }
    for (const part of text.split("＆")) {
        const color = part.match(/^(赤|紫|緑|白|黄|青)(1色)?$/)
        const minColors = part.match(/^(\d+)色$/)
        if (color) Object.assign(pick, color[2] ? { onlyColor: [COLOR_OF[color[1]!]] } : { color: COLOR_OF[color[1]!] })
        else if (minColors) pick.minColors = Number(minColors[1])
        else if (part.startsWith("「")) pick.nameIncludes = part.slice(1, -1)
        else if (part.startsWith("カード名に")) {
            const included = part.match(/^カード名に「(.+)」を含む(創界神ネクサス)?$/)
            if (!included) throw new Error(`合体条件の文を読めません: ${text}`)
            pick.nameIncludes = included[1]
        }
        else if (part !== "創界神ネクサス") pick.family = part
    }
    return pick
}
