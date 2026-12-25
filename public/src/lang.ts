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

// 言葉を切り替えるリンク（トップページとデッキビルダーの上）。対戦中は出ない場所に置いてあるので、読み直すだけでよい
function wireSwitch(current: Lang): void {
    const other: Lang = current === "en" ? "ja" : "en"
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a.lang-switch")) {
        link.textContent = other === "en" ? "English" : "日本語"
        link.lang = other
        link.href = `?lang=${other}`
        link.onclick = (e) => {
            try {
                localStorage.setItem(KEY, other)
            } catch {
                return // 覚えられない環境では、リンクの ?lang= で開く
            }
            e.preventDefault()
            const url = new URL(location.href)
            url.searchParams.delete("lang")
            location.replace(url)
        }
    }
}

// 画面を描き始める前に待つ。取れなければ日本語で続ける
export async function loadLang(): Promise<void> {
    const want = savedLang()
    wireSwitch(want)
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
