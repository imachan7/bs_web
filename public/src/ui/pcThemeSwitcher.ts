// PC版デザイン比較用のテーマ切替UI（ロビー・バトル・デッキビルダー共通）
// URLパラメータ ?theme=3a|3b|3c|0（または tabletop / obsidian / light / legacy）と localStorage を同期する

export type PcThemeId = "tabletop" | "obsidian" | "light" | "legacy"

const STORAGE_KEY = "bs.pcThemeV2"

const THEMES: ReadonlyArray<{ id: PcThemeId; aliases: string[]; label: string }> = [
    { id: "tabletop", aliases: ["3", "3a", "1"], label: "案3A 実卓マット" },
    { id: "obsidian", aliases: ["3b", "2"], label: "案3B 黒檀×金" },
    { id: "light", aliases: ["3c", "4"], label: "案3C 白マット" },
    { id: "legacy", aliases: ["0"], label: "現行UI" },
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
    const initial: PcThemeId = fromUrl ?? readStoredTheme() ?? "tabletop"
    applyTheme(initial, false)

    if (document.getElementById("pc-theme-switcher")) return

    const bar = document.createElement("aside")
    bar.id = "pc-theme-switcher"
    bar.setAttribute("aria-label", "PCデザイン案の切替")

    const title = document.createElement("span")
    title.className = "pc-theme-title"
    title.textContent = "デザイン"
    bar.appendChild(title)

    for (const theme of THEMES) {
        const btn = document.createElement("button")
        btn.type = "button"
        btn.dataset.theme = theme.id
        btn.textContent = theme.label
        if (theme.id === initial) btn.classList.add("active")
        btn.addEventListener("click", () => applyTheme(theme.id, true))
        bar.appendChild(btn)
    }

    const foldBtn = document.createElement("button")
    foldBtn.type = "button"
    foldBtn.className = "pc-theme-fold"
    foldBtn.title = "切替バーを折りたたむ"
    foldBtn.textContent = "×"
    foldBtn.addEventListener("click", () => {
        const folded = bar.classList.toggle("folded")
        foldBtn.textContent = folded ? "案" : "×"
        foldBtn.title = folded ? "切替バーを開く" : "切替バーを折りたたむ"
    })
    bar.appendChild(foldBtn)

    document.body.appendChild(bar)
}
