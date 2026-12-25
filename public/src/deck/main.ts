// デッキ構築ページのエントリ。Svelte の App を #deck-app へマウントする
import { mount } from "svelte"
import App from "./App.svelte"
import { installPcThemeSwitcher } from "../ui/pcThemeSwitcher"
import { loadLang } from "../lang"
import { tr } from "../../../shared/i18n"

installPcThemeSwitcher()
void loadLang().then(() => {
    const bugLink = document.getElementById("bugreport-link")
    if (bugLink) {
        const label = tr`バグ報告`
        bugLink.title = label
        bugLink.setAttribute("aria-label", label)
    }
    mount(App, { target: document.getElementById("deck-app")! })
})
