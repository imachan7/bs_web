// 【烈神速】でトラッシュのコアを置く場所を、1画面でまとめて配分する（#740）。
// 最初は全部未配分で、場のカードを押すか、広げて −／＋ で置く数を決める。
// 召喚するカード自身は置き先に含まない（Q19299）
import type { PendingChoice } from "../../../server/src/type"
import { cardName, tr } from "../../../shared/i18n"
import { master } from "../renderer"

type Dist = NonNullable<PendingChoice["distributeCores"]>

// 置き先ごとの数。選択が変わったら null に戻す
export type CoreAlloc = Record<string, number>

const othersOf = (d: Dist): string[] => d.destinations.filter((x) => !x.endsWith("_all"))
const sumOf = (a: CoreAlloc): number => Object.values(a).reduce((x, y) => x + y, 0)

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
}

function restText(n: number): string {
    return tr`残り${n}個はリザーブへ`
}

function stepBtn(label: string, dest: string, delta: 1 | -1, disabled: boolean): HTMLButtonElement {
    const b = el("button", "", label)
    b.dataset.alloc = dest
    b.dataset.delta = String(delta)
    b.disabled = disabled
    return b
}

// 場のカードを押して、もう1個置けるか（置く数が残り全部に届いていなければ置ける）
export function coreAllocCanMove(pc: PendingChoice, alloc: CoreAlloc): boolean {
    const d = pc.distributeCores
    return d !== undefined && sumOf(alloc) < d.remaining
}

// open：広げているか。たたむと「置くコア n / m」と置くボタンだけになり、自分の場のカードを隠さない（スマホ。2026-11-28 ユーザー案）。
// 広げると置き先ごとの −／＋ で数を直せる（押して +1 したのを戻しにくかった）。どちらも画面の下に置く（片手で押すため）
export function renderCoreAllocSheet(pc: PendingChoice, alloc: CoreAlloc, open: boolean, host: HTMLElement): void {
    const d = pc.distributeCores
    if (!d) return
    const options = pc.options ?? []
    const moved = sumOf(alloc)
    const canMove = moved < d.remaining
    // スマホでたたんだときは支払い欄と同じ1行の帯（.pay-folded）を使う
    if (!open) {
        const sheet = el("div", "pay-sheet core-alloc pay-folded")
        const bar = el("div", "pay-bar")
        const info = el("div", "pay-bar-info")
        const counts = el("div", "pay-bar-counts")
        counts.append(el("span", "pay-bar-count active", tr`置くコア ${moved}／${d.remaining}`))
        info.append(counts)
        if (d.remaining - moved > 0) info.append(el("div", "pay-bar-note", restText(d.remaining - moved)))
        const actions = el("div", "pay-bar-actions")
        const ok = el("button", "", tr`この配分で置く`)
        ok.dataset.allocSubmit = "1"
        ok.dataset.btnRole = "primary"
        const toggle = el("button", "core-alloc-toggle pay-sheet-toggle", "▴")
        toggle.dataset.allocToggle = "1"
        toggle.setAttribute("aria-label", tr`広げる`)
        actions.append(ok, toggle)
        bar.append(info, actions)
        sheet.append(bar)
        host.append(sheet)
        return
    }
    const sheet = el("div", "pay-sheet core-alloc")
    // 「置くコア n / 置く数」。置く数はトラッシュのコアの残り全部
    const meter = el("div", "pay-meter")
    const toggle = el("button", "core-alloc-toggle pay-sheet-toggle", tr`▾ たたむ`)
    toggle.dataset.allocToggle = "1"
    meter.append(el("span", "pay-stage-title", tr`置くコア ${moved} / ${d.remaining}`), el("span", "pay-boxes", "■".repeat(moved) + "□".repeat(Math.max(d.remaining - moved, 0))), toggle)
    sheet.append(meter)
    sheet.append(el("div", "pay-warn", tr`${cardName(master(d.cardId))}：トラッシュのコア${d.remaining}個をフィールド／リザーブに置く（召喚するカード自身には置けない）`))

    if (open) {
        // リザーブはいつも出し、場のスピリット・アルティメット・ネクサスは置いたものだけ出す（全員ぶん並べるとスマホで溢れた）。場のカードを押すと +1 で行が増える
        const list = el("div", "pay-fields")
        for (const dest of othersOf(d)) {
            const n = alloc[dest] ?? 0
            if (dest !== "reserve" && n === 0) continue
            const label = dest === "reserve" ? tr`リザーブ` : (options[d.destinations.indexOf(dest)] ?? dest).replace(/に置く$/, "")
            const row = el("div", dest === "reserve" ? "stepper-row" : "stepper-row alloc-field-row")
            row.append(stepBtn("−", dest, -1, n <= 0), el("span", "stepper-value", `${label} +${n}`), stepBtn("＋", dest, 1, !canMove))
            list.append(row)
        }
        if (canMove && othersOf(d).some((x) => x !== "reserve")) list.append(el("div", "pay-hint", tr`場のスピリット／アルティメット／ネクサスを押すと、そこに1個置けます`))
        if (canMove) list.append(el("div", "pay-hint pay-reason", restText(d.remaining - moved)))
        sheet.append(list)
    }

    const nav = el("div", "pay-nav")
    const reset = el("button", "", tr`やり直す`)
    reset.dataset.allocReset = "1"
    reset.dataset.btnRole = "ghost"
    const ok = el("button", "", tr`この配分で置く`)
    ok.dataset.allocSubmit = "1"
    ok.dataset.btnRole = "primary"
    nav.append(reset, ok)
    sheet.append(nav)
    host.append(sheet)
}

// −／＋ を押したときの次の配分。押せない操作（合計が残り全部を超える・0未満）は今のまま返す
export function stepCoreAlloc(pc: PendingChoice, alloc: CoreAlloc, dest: string, delta: number): CoreAlloc {
    const d = pc.distributeCores
    if (!d || !othersOf(d).includes(dest)) return alloc
    const next = { ...alloc, [dest]: (alloc[dest] ?? 0) + delta }
    if ((next[dest] ?? 0) < 0 || sumOf(next) > d.remaining) return alloc
    return next
}

// サーバーへ送る形。場に置かなかった残りはリザーブへ（サーバーは全部置かないと断る。画面にも「残りn個はリザーブへ」と出す）
export function coreAllocAnswer(pc: PendingChoice, alloc: CoreAlloc): Record<string, number> {
    const rest = Math.max(0, (pc.distributeCores?.remaining ?? 0) - sumOf(alloc))
    return { ...alloc, reserve: (alloc["reserve"] ?? 0) + rest }
}
