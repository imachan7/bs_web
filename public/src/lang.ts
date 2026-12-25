// 英語表示の選択と読み込み。日本語のときは何も取りに行かない
import { setLang, trText, type Lang, type LangData } from "../../shared/i18n"
import { assetUrl } from "./assetUrl"

const KEY = "bs_lang"

export function savedLang(): Lang {
    const asked = new URLSearchParams(location.search).get("lang")
    if (asked === "en" || asked === "ja") return asked
    try {
        return localStorage.getItem(KEY) === "en" ? "en" : "ja"
    } catch {
        return "ja"
    }
}

// 画面を描き始める前に待つ。取れなければ日本語で続ける
export async function loadLang(): Promise<void> {
    const want = savedLang()
    if (want === "ja") return
    try {
        const res = await fetch(assetUrl("/api/i18n/en"))
        if (!res.ok) return
        setLang(want, (await res.json()) as LangData)
    } catch {
        return
    }
    document.documentElement.lang = want
    const css = document.createElement("link")
    css.rel = "stylesheet"
    css.href = "/css/lang-en.css"
    document.head.appendChild(css)
    // HTML に直に書いた文字は、data-t を付けた要素だけを置き換える
    for (const el of document.querySelectorAll<HTMLElement>("[data-t]")) el.textContent = trText(el.textContent!.trim())
}
