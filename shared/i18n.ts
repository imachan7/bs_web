// 表示の言葉の切り替え（docs/design/LOCALIZATION.md）。訳すのは画面に出すときだけで、判定・選択の答え・保存には使わない。
// 原文の日本語をそのまま鍵にする：tr`あと${n}枚` の鍵は「あと{0}枚」。訳が無ければ日本語を出す

export type Lang = "ja" | "en"
export interface LangData {
    ui: Record<string, string>
    cards: Record<string, { name: string; effect: string }> // effect が "" なら英文が無い（日本語を出す）
}

let current: Lang = "ja"
let data: LangData | null = null

export function setLang(lang: Lang, loaded: LangData | null): void {
    current = loaded === null ? "ja" : lang
    data = current === "ja" ? null : loaded
}

export const lang = (): Lang => current

export const messageKey = (strings: readonly string[]): string => strings.reduce((key, s, i) => `${key}{${i - 1}}${s}`)

export function tr(strings: TemplateStringsArray, ...values: (string | number)[]): string {
    const fill = data?.ui[messageKey(strings)]
    if (fill === undefined) return strings.reduce((out, s, i) => out + String(values[i - 1]) + s)
    return fill.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)]))
}

// 表に入っている文字（色の名前など）を引く。検査は集められないので、表の側を MESSAGE_TABLES（scripts/i18n-check.ts）に載せる
export const trText = (text: string): string => data?.ui[text] ?? text

export const cardName = (card: { cardId: string; name: string }): string => data?.cards[card.cardId]?.name ?? card.name

export function cardText(card: { cardId: string; effect: string }): string {
    return data?.cards[card.cardId]?.effect || card.effect
}
