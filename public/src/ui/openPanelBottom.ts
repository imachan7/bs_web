// 概念: オープン中・破棄したカードの欄の下端（CSS の --open-panel-bottom）。スマホで、通知と効果の札を欄の下に出すために使う。
// 札の数で欄が2段に伸びるので、高さを決め打ちにしない（2027-01-02 ユーザー指摘「オープンしたカードと手札に加えたとかの通知が被る」）
const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => update())

function update(): void {
    const bottoms = [...document.querySelectorAll("#reveal-panel, #mill-panel")].map((p) => p.getBoundingClientRect().bottom)
    if (bottoms.length > 0) document.documentElement.style.setProperty("--open-panel-bottom", `${Math.ceil(Math.max(...bottoms))}px`)
}

// 欄を画面に足したときに1回だけ呼ぶ
export function trackOpenPanel(panel: HTMLElement): void {
    observer?.observe(panel)
    update()
}
