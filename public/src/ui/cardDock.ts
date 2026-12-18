// スマホの対戦画面で、押した自分のカード（場・手札）の絵と操作ボタンを出す画面下の固定欄
import { $, master } from "../renderer"
import { cardImageUrl } from "../cardArt"
import type { GameView } from "../../../server/src/type"
import type { UiState } from "../renderer"
import { cardLargeShown, hideEffectTooltip, showCardLarge } from "./tooltip"
import { braveStackOf, dockActionsOf, highlightImajinPair } from "./fieldCard"
import { magicTimingChoosable } from "../../../shared/magicTiming"
import { isMagicCard } from "../../../shared/rules"

// 場のカードの下に出すと、押しにくい（32×24px）うえ、場の行の高さが変わって画面が上下にずれる。
// 場のカードの操作は、スマホではカードに付けず fieldCard が渡す（dockActionsOf）。押したら main.ts の cardButtonAction に渡すので、押したときの動きは PC と同じ。
// 手札は、カード本体を押し直す（召喚・配置・使用）ボタンと、カードに付いたバッジのボタンを並べる
// 読み込み時に window を触ると、ブラウザの無い smoke（renderer を読み込む part）が落ちるので、使う時点で判定する
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }
// 分離・交換は合体中のブレイヴごとにある。欄では「分離」「交換」を1つずつにまとめ、ブレイヴが2つ以上のときだけ押したあとにどれかを選ばせる
// （1行ずつ「分離：カード名」と並べると長い名前で欄が横にはみ出した。2026-11-24 ユーザー指摘）
const HAND_SOURCES = ":scope > .burst-set-badge, :scope > .hand-ability-badge"
const PLAY_LABEL = { spirit: "召喚", brave: "召喚", nexus: "配置", magic: "使用", ultimate: "召喚" } as const

interface Selection { zone: "field" | "hand"; id: string }
// els が2つ以上なら、押したときにどのブレイヴかを選ぶ（names は els と同じ順のブレイヴ名）
interface Entry {
    label: string
    // 元のボタンが画像を含むとき（ソウルコアの置き／戻し等。§8.4 で文字ではなく画像＋記号）の子ノード複製。
    // label は textContent なので画像が落ち、ただの「＋」「−」になって通常コアと見分けがつかなかった
    labelNodes?: Node[]
    // Lvショートカットボタンの色クラス（lv-color-N）だけ写す
    className?: string | undefined
    title: string
    disabled: boolean
    els: HTMLElement[]
    names?: string[]
    role?: "primary" | "ghost"
    // マジックはドック自体が確認欄を兼ねるため、押したら直接 startMagic へ渡す（PC 用の確認欄を二重に出さない）
    magic?: { handIndex: number; cardId: string; timing?: "main" | "flash" }
    // マジックとしても扱うスピリット等（magicAs）をドックから直接召喚するときに使う
    summon?: { handIndex: number; cardId: string }
    closeOnly?: true
}

let selected: Selection | null = null
// 最後に描いた盤面と操作の状態。main.ts を読み込むと renderer 経由で smoke（ブラウザ無し）に通信の初期化まで入るので、描画のたびに受け取って持つ
let view: GameView | null = null
let ui: UiState | null = null
// 欄のボタンが手札のカードを押し直すとき、手札の押下を拾う下の処理に二重に拾われないための印
let passing = false
// 場のカードの操作を押したときの処理（main.ts の cardButtonAction）
let onFieldAction: (btn: HTMLElement) => void = () => {}
// ドックからマジックを使用するときの処理（main.ts の startMagic 経由）
let onMagicAction: (handIndex: number, cardId: string, timing?: "main" | "flash") => void = () => {}
// ドックから直接召喚するときの処理（magicAs カード用）
let onSummonAction: (handIndex: number, cardId: string) => void = () => {}
// 分離・交換でどのブレイヴかを選んでいる途中なら、その項目の番号
let picking: number | null = null

function findCard(sel: Selection): HTMLElement | null {
    return sel.zone === "hand"
        ? document.querySelector<HTMLElement>(`#hand .card[data-card-id="${sel.id}"]`)
        : document.querySelector<HTMLElement>(
            `#my-spirits .card[data-instance-id="${sel.id}"], #my-nexuses .card[data-instance-id="${sel.id}"], #opp-spirits .card[data-instance-id="${sel.id}"]`,
        )
}

// 元のボタンの見た目をそのまま写す。画像を含むボタンは子ノードを複製し、文字だけのボタンは label で足りる
function labelOf(btn: HTMLButtonElement): Pick<Entry, "label" | "labelNodes"> {
    const label = btn.textContent ?? ""
    return btn.querySelector("img")
        ? { label, labelNodes: [...btn.childNodes].map((n) => n.cloneNode(true)) }
        : { label }
}

function entriesOf(sel: Selection, card: HTMLElement): Entry[] {
    if (sel.zone === "field") {
        const actions = dockActionsOf(card)
        const plain: Entry[] = actions.filter((a) => a.brave === undefined).map(({ btn }) => ({ els: [btn], title: btn.title, disabled: btn.disabled, className: [...btn.classList].find((c) => c.startsWith("lv-color-")), ...labelOf(btn) }))
        const groups = new Map<string, { btn: HTMLButtonElement; brave: string }[]>()
        for (const a of actions) {
            if (a.brave === undefined) continue
            const label = a.btn.textContent ?? ""
            groups.set(label, [...(groups.get(label) ?? []), { btn: a.btn, brave: a.brave }])
        }
        const brave: Entry[] = [...groups].map(([label, list]) => ({
            label,
            els: list.map((a) => a.btn),
            title: list.length === 1 ? (list[0]?.btn.title ?? "") : "",
            disabled: false,
            names: list.map((a) => a.brave),
        }))
        return [...plain, ...brave]
    }
    // .clickable は召喚・使用できるカード。できないカードも絵と名前だけは見せる
    const m = master(sel.id)
    const verb = PLAY_LABEL[m.type]
    const short = card.dataset.short
    const badges = [...card.querySelectorAll<HTMLButtonElement>(HAND_SOURCES)].map((src) => ({ els: [src], title: src.title, disabled: src.disabled, ...labelOf(src) }))
    const isMagic = view ? isMagicCard(m, "hand", view, view.you) : m.type === "magic"
    if (m.type === "magic" && card.classList.contains("clickable")) {
        const handIndex = Number(card.dataset.handIndex)
        const inFlash = !!view?.battle && view.isFlashTiming && view.priorityPlayer === view.you
        // メイン＋フラッシュ両方使えるマジックはドック内でタイミングを選ばせ、確認を二度出さない
        const play: Entry[] = !inFlash && magicTimingChoosable(m, view ?? undefined, view?.you)
            ? [
                { els: [card], title: "", disabled: false, label: "メイン効果を使う", magic: { handIndex, cardId: sel.id, timing: "main" } },
                { els: [card], title: "", disabled: false, label: "フラッシュ効果を使う", magic: { handIndex, cardId: sel.id, timing: "flash" } },
            ]
            : [{ els: [card], title: "", disabled: false, label: "使う", magic: { handIndex, cardId: sel.id } }]
        // 閉じる操作は右上の × ボタンに一本化する（「やめる」を並べると二重になる）
        return [...play, ...badges]
    }
    if (m.type !== "magic" && isMagic && card.classList.contains("clickable")) {
        const handIndex = Number(card.dataset.handIndex)
        const inFlash = !!view?.battle && view.isFlashTiming && view.priorityPlayer === view.you
        const canSummon = card.dataset.summonUsable === "1"
        const canMagic = card.dataset.magicUsable === "1"
        const play: Entry[] = []
        if (canSummon) {
            play.push({ els: [card], title: "", disabled: false, label: verb, summon: { handIndex, cardId: sel.id } })
        }
        if (canMagic) {
            if (!inFlash && magicTimingChoosable(m, view ?? undefined, view?.you)) {
                play.push(
                    { els: [card], title: "", disabled: false, label: "メイン効果を使う", magic: { handIndex, cardId: sel.id, timing: "main" } },
                    { els: [card], title: "", disabled: false, label: "フラッシュ効果を使う", magic: { handIndex, cardId: sel.id, timing: "flash" } },
                )
            } else {
                play.push({
                    els: [card],
                    title: "",
                    disabled: false,
                    label: inFlash ? "フラッシュ効果を使う" : "マジックとして使う",
                    magic: { handIndex, cardId: sel.id, ...(inFlash ? { timing: "flash" as const } : {}) },
                })
            }
        }
        return [...play, ...badges]
    }
    const play: Entry[] = card.classList.contains("clickable")
        ? [{ els: [card], title: "", disabled: false, label: verb }]
        : short !== undefined
          ? [{ els: [card], title: "", disabled: true, label: `${verb}できない（コアがあと${short}個）` }]
          : []
    return [...play, ...badges]
}

// 対象選択・支払いなどの途中は、手札・場のカードを押すとその場で何かが決まるので欄を挟まない（今までの動きのまま）。
// 場のカードにもこの判定が無く、効果で召喚するときのコアの支払いで自分のスピリットを押すと欄が開いて、コアを取れなかった（2026-11-24 ユーザー指摘）
function uiIsFree(): boolean {
    if (!view || !ui || view.pendingChoice) return false
    const u = ui
    // renderer.ts の anyMode（「対象選択をやめる」を出す条件）と同じ並び
    return [u.targeting, u.awakenTarget, u.paying, u.directedAttack, u.battleSwapSummon, u.braveSummonSelect, u.altSummonSelect, u.exReductionSelect, u.soulCoreOnlySelect, u.magicConfirm, u.soulSwapSelect, u.burstResetConfirm, u.combineBrave].every((m) => m === null)
}

function select(sel: Selection): void {
    selected = selected?.zone === sel.zone && selected.id === sel.id ? null : sel
    picking = null
    document.querySelectorAll(".dock-selected").forEach((el) => el.classList.remove("dock-selected"))
    renderCardDock()
}

// 盤面を描き直すたびに呼ぶ。描き直しでカードもボタンも作り直されるので、欄の中身も作り直す。
// 選んだカードが場・手札を離れた・押せるボタンが無くなった（支払い中など別の操作に入った）ときは閉じる
export function renderCardDock(v?: GameView, u?: UiState): void {
    if (v) view = v
    if (u) ui = u
    const dock = $("card-dock")
    const card = selected !== null && mobile.matches ? findCard(selected) : null
    const entries = selected && card ? entriesOf(selected, card) : []
    const stack = selected?.zone === "field" && card ? braveStackOf(card) : []
    const hasStack = stack.length >= 3
    // 場のカードも、支払いなど別の操作に入ったら閉じる（分離の支払いのシートの上に欄が残っていた。2026-11-25）
    if (!selected || !card || entries.length === 0 && !hasStack && selected.zone === "field" || !uiIsFree()) {
        selected = null
        picking = null
        dock.classList.add("hidden")
        highlightImajinPair(null)
        return
    }
    card.classList.add("dock-selected")
    highlightImajinPair(selected.zone === "field" ? (card.dataset.imajinBrave ?? null) : null)
    const nameEl = $("card-dock-name")
    nameEl.textContent = card.querySelector(".name")?.textContent ?? ""
    const info = selected.zone === "hand" ? card.dataset.payInfo : undefined
    if (info !== undefined) {
        const line = document.createElement("span")
        line.className = "dock-pay-info"
        line.textContent = info
        nameEl.append(line)
    }
    // 3つ以上合体したブレイヴは色の印＋名前で一覧に出し、分離・交換の操作も各行に置く（#985）
    const bravesEl = $("card-dock-braves")
    if (hasStack) {
        bravesEl.hidden = false
        bravesEl.replaceChildren(
            ...stack.map((entry) => {
                const row = document.createElement("div")
                row.className = "dock-brave-row"
                const dots = document.createElement("span")
                dots.className = "brave-stack-dots"
                for (const c of entry.colors) {
                    const dot = document.createElement("span")
                    dot.className = `brave-color-dot bg-dot-${c}`
                    dots.appendChild(dot)
                }
                const label = document.createElement("span")
                label.className = "dock-brave-name"
                label.textContent = entry.name
                // 行（分離・交換のボタン以外）を押すと、そのブレイヴを手札の長押しと同じ大きな表示で出す（2026-12-11 ユーザー案）
                row.dataset.braveLarge = ""
                row.dataset.cardId = entry.cardId
                row.append(dots, label)
                if (entry.detachBtn) {
                    const btn = document.createElement("button")
                    btn.type = "button"
                    btn.dataset.detach = entry.instanceId
                    btn.dataset.btnRole = "primary"
                    btn.textContent = "分離"
                    btn.title = entry.detachBtn.title
                    row.appendChild(btn)
                }
                if (entry.exchangeBtn) {
                    const btn = document.createElement("button")
                    btn.type = "button"
                    btn.dataset.exchange = entry.instanceId
                    btn.dataset.btnRole = "ghost"
                    btn.textContent = "交換"
                    btn.title = entry.exchangeBtn.title
                    row.appendChild(btn)
                }
                return row
            }),
        )
    } else {
        bravesEl.hidden = true
        bravesEl.replaceChildren()
    }
    // 絵は押すと大きく出す（長押しと同じ表示。2026-11-25 ユーザー案）。押せることは右下の「拡大」の札で示す
    const zoom = $("card-dock-zoom")
    const art = $("card-dock-art") as HTMLImageElement
    const url = selected.zone === "hand" ? cardImageUrl(selected.id, "lg") : null
    zoom.hidden = url === null
    art.onerror = () => { zoom.hidden = true }
    if (url !== null) art.src = url
    const pick = picking !== null ? entries[picking] : undefined
    if (pick?.names === undefined || pick.els.length < 2) picking = null
    const button = (label: string, data: Record<string, string>, title = "", disabled = false, role: "primary" | "ghost" = "primary", labelNodes?: Node[], className?: string): HTMLButtonElement => {
        const btn = document.createElement("button")
        if (className) btn.className = className
        Object.assign(btn.dataset, data)
        btn.dataset.btnRole = role
        // 画像を含むラベルは子ノード複製で出す（cloneNode はイベントハンドラを写さないので二重発火しない）
        if (labelNodes) btn.replaceChildren(...labelNodes.map((n) => n.cloneNode(true)))
        else btn.textContent = label
        btn.title = title
        btn.disabled = disabled
        return btn
    }
    $("card-dock-buttons").replaceChildren(
        ...(picking !== null && pick?.names
            ? [...pick.names.map((name, j) => button(`${pick.label}：${name}`, { dockIndex: String(picking), dockPick: String(j) })), button("戻る", { dockBack: "" }, "", false, "ghost")]
            : entries.map((entry, i) => button(entry.label, { dockIndex: String(i) }, entry.title, entry.disabled, entry.role ?? "primary", entry.labelNodes, entry.className))),
    )
    dock.classList.remove("hidden")
}

export function installCardDock(
    fieldAction: (btn: HTMLElement) => void,
    magicAction: (handIndex: number, cardId: string, timing?: "main" | "flash") => void,
    summonAction: (handIndex: number, cardId: string) => void = () => {},
): void {
    onFieldAction = fieldAction
    onMagicAction = magicAction
    onSummonAction = summonAction
    // 押せる状態のカード（アタック・ブロック・対象選択など。.clickable）は今までの動きを優先する。
    // その状態では欄は開かない（ボタンが要る起動・覚醒はアタックと同時に出ない）
    for (const id of ["my-spirits", "my-nexuses"]) {
        $(id).addEventListener("click", (e) => {
            if (!mobile.matches || !uiIsFree()) return
            const card = (e.target as HTMLElement).closest<HTMLElement>(".card[data-instance-id]")
            if (!card || card.classList.contains("clickable")) return
            if (dockActionsOf(card).length === 0 && braveStackOf(card).length < 3) return
            e.stopPropagation()
            select({ zone: "field", id: card.dataset.instanceId ?? "" })
        }, true)
    }
    // 相手の3つ以上合体したカードも、押したときに下の欄で合体中ブレイヴの一覧を見せる（#985）
    $("opp-spirits").addEventListener("click", (e) => {
        if (!mobile.matches || !uiIsFree()) return
        const card = (e.target as HTMLElement).closest<HTMLElement>(".card[data-instance-id]")
        if (!card || card.classList.contains("clickable") || braveStackOf(card).length < 3) return
        e.stopPropagation()
        select({ zone: "field", id: card.dataset.instanceId ?? "" })
    }, true)
    $("card-dock-braves").addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-detach], [data-exchange]")
        if (!btn) {
            const row = (e.target as HTMLElement).closest<HTMLElement>("[data-brave-large]")
            if (row) showCardLarge(row)
            return
        }
        onFieldAction(btn)
        renderCardDock()
    })
    $("hand").addEventListener("click", (e) => {
        if (!mobile.matches || passing || !uiIsFree()) return
        const card = (e.target as HTMLElement).closest<HTMLElement>(".card[data-card-id]")
        if (!card) return
        e.stopPropagation()
        select({ zone: "hand", id: card.dataset.cardId ?? "" })
    }, true)
    const close = (): void => {
        selected = null
        picking = null
        document.querySelectorAll(".dock-selected").forEach((el) => el.classList.remove("dock-selected"))
        renderCardDock()
    }
    $("card-dock-close").addEventListener("click", close)
    // もう一度押すと閉じる（2026-11-25 ユーザー案）。指で触れた時点で吹き出しは閉じる（ui/tooltip.ts）ので、開いていたかは触れたときに見ておく
    let wasLarge = false
    $("card-dock-zoom").addEventListener("pointerdown", () => { wasLarge = cardLargeShown() })
    $("card-dock-zoom").addEventListener("click", () => {
        const card = selected ? findCard(selected) : null
        if (wasLarge || cardLargeShown()) hideEffectTooltip()
        else if (card) showCardLarge(card)
        wasLarge = false
    })
    // 欄の外を押したら閉じる（効果の吹き出しと同じ。2026-11-25 ユーザー案）。カードを押したときは上の取り込みで止めて選び直すので、ここへは来ない
    // 押した時点の経路で見る。欄のボタンは押すと欄ごと描き直され、ここに届くときには外れているので closest では欄の外に見えた
    const dock = $("card-dock")
    document.addEventListener("click", (e) => {
        if (selected !== null && !e.composedPath().includes(dock)) close()
    })
    $("card-dock-buttons").addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-dock-back]")) {
            picking = null
            renderCardDock()
            return
        }
        const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-dock-index]")
        const sel = selected
        const card = sel ? findCard(sel) : null
        if (!btn || !sel || !card) return
        const index = Number(btn.dataset.dockIndex)
        const entry = entriesOf(sel, card)[index]
        if (!entry) return
        if (entry.closeOnly) {
            close()
            return
        }
        if (entry.magic) {
            selected = null
            picking = null
            document.querySelectorAll(".dock-selected").forEach((el) => el.classList.remove("dock-selected"))
            renderCardDock()
            onMagicAction(entry.magic.handIndex, entry.magic.cardId, entry.magic.timing)
            return
        }
        if (entry.summon) {
            selected = null
            picking = null
            document.querySelectorAll(".dock-selected").forEach((el) => el.classList.remove("dock-selected"))
            renderCardDock()
            onSummonAction(entry.summon.handIndex, entry.summon.cardId)
            return
        }
        // ブレイヴが2つ以上の分離・交換は、まずどれかを選ばせる
        if (entry.els.length > 1 && btn.dataset.dockPick === undefined) {
            picking = index
            renderCardDock()
            return
        }
        const el = entry.els[Number(btn.dataset.dockPick ?? 0)]
        picking = null
        // 手札は押した時点で召喚・使用の流れに入る（途中の画面は元の画面に出る）ので欄を閉じる
        if (sel.zone === "hand") selected = null
        if (!el) return
        if (sel.zone === "field") onFieldAction(el)
        else {
            passing = true
            el.click()
            passing = false
        }
        renderCardDock()
    })
}
