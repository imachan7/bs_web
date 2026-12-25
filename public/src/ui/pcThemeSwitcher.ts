// PC版デザイン比較用のテーマ切替UI（ロビー・バトル・デッキビルダー共通）
// URLパラメータ ?theme=arena|obsidian|legacy（または 1|2|0）と localStorage を同期する
import { tr, trText } from "../../../shared/i18n"

export type PcThemeId = "arena" | "obsidian" | "legacy"

const STORAGE_KEY = "bs.pcThemeV3"

export const PC_THEME_LABELS: Record<PcThemeId, string> = {
    arena: "新案A 実卓アリーナ",
    obsidian: "新案B 黒檀×金",
    legacy: "現行UI",
}

const THEMES: ReadonlyArray<{ id: PcThemeId; aliases: string[]; label: string }> = [
    { id: "arena", aliases: ["1", "3", "3a", "tabletop"], label: PC_THEME_LABELS.arena },
    { id: "obsidian", aliases: ["2", "3b"], label: PC_THEME_LABELS.obsidian },
    { id: "legacy", aliases: ["0"], label: PC_THEME_LABELS.legacy },
]

function normalizeTheme(raw: string | null): PcThemeId | null {
    if (!raw) return null
    const lower = raw.trim().toLowerCase()
    const hit = THEMES.find((t) => t.id === lower || t.aliases.includes(lower))
    return hit ? hit.id : null
}

function readStoredTheme(): PcThemeId | null {
    try {
        return normalizeTheme(localStorage.getItem(STORAGE_KEY))
    } catch {
        return null
    }
}

function writeStoredTheme(id: PcThemeId): void {
    try {
        localStorage.setItem(STORAGE_KEY, id)
    } catch {
        // 保存できない環境では現在のタブ内だけで適用する
    }
}

function applyTheme(id: PcThemeId, updateUrl: boolean): void {
    document.documentElement.dataset.pcTheme = id
    writeStoredTheme(id)
    for (const btn of document.querySelectorAll<HTMLButtonElement>("#pc-theme-switcher button[data-theme]")) {
        btn.classList.toggle("active", btn.dataset.theme === id)
    }
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="ui-theme"]')) {
        radio.checked = radio.value === id
    }
    if (updateUrl) {
        try {
            const url = new URL(location.href)
            url.searchParams.set("theme", id)
            history.replaceState(null, "", url.toString())
        } catch {
            // URL更新に失敗しても表示には影響しない
        }
    }
}

export function installPcThemeSwitcher(): void {
    const params = new URLSearchParams(location.search)
    const fromUrl = normalizeTheme(params.get("theme"))
    const initial: PcThemeId = fromUrl ?? readStoredTheme() ?? "arena"
    applyTheme(initial, false)

    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="ui-theme"]')) {
        radio.addEventListener("change", () => {
            const next = normalizeTheme(radio.value)
            if (next) applyTheme(next, true)
        })
    }

    // 案を見比べるための切替バーは手元の開発環境だけ（本番は「⚙ 表示」の画面デザインで選ぶ。2026-12-03 ユーザー指示）
    if (!isDevHost() || document.getElementById("pc-theme-switcher")) return

    const bar = document.createElement("aside")
    bar.id = "pc-theme-switcher"
    bar.setAttribute("aria-label", tr`PCデザイン切替`)

    const title = document.createElement("span")
    title.className = "pc-theme-title"
    title.setAttribute("data-t", "")
    title.textContent = tr`表示切替`
    bar.appendChild(title)

    for (const theme of THEMES) {
        const btn = document.createElement("button")
        btn.type = "button"
        btn.dataset.theme = theme.id
        btn.setAttribute("data-t", "")
        btn.textContent = trText(theme.label)
        if (theme.id === initial) btn.classList.add("active")
        btn.addEventListener("click", () => applyTheme(theme.id, true))
        bar.appendChild(btn)
    }

    const foldBtn = document.createElement("button")
    foldBtn.type = "button"
    foldBtn.className = "pc-theme-fold"
    foldBtn.title = tr`切替バーを折りたたむ`
    foldBtn.textContent = "×"
    foldBtn.addEventListener("click", () => {
        const folded = bar.classList.toggle("folded")
        foldBtn.textContent = folded ? tr`切替` : "×"
        foldBtn.title = folded ? tr`切替バーを開く` : tr`切替バーを折りたたむ`
    })
    bar.appendChild(foldBtn)

    document.body.appendChild(bar)
}

// 手元の開発環境（localhost）か。テスト用の部品を本番に出さないために見る
export function isDevHost(): boolean {
    return location.hostname === "localhost" || location.hostname === "127.0.0.1"
}
