// デッキ構築ページのエントリ。Svelte の App を #deck-app へマウントする
import { mount } from "svelte"
import App from "./App.svelte"
import { installPcThemeSwitcher } from "../ui/pcThemeSwitcher"
import { loadLang } from "../lang"

installPcThemeSwitcher()
void loadLang().then(() => mount(App, { target: document.getElementById("deck-app")! }))
