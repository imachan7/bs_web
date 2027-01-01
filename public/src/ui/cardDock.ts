// スマホの対戦画面で、押した自分のカード（場・手札）の絵と操作ボタンを出す画面下の固定欄
import { $, master } from "../renderer"
import { cardImageUrl } from "../cardArt"
import type { GameView } from "../../../server/src/type"
import type { UiState } from "../renderer"
import { tr, trMessage } from "../../../shared/i18n"
import { cardLargeShown, hideEffectTooltip, showCardLarge } from "./tooltip"
import { braveStackOf, dockActionsOf } from "./fieldCard"
import { handUsageOptions, handUseDenialReason, type HandUsageOption } from "../../../shared/rules/handUsage"
import { payableFieldCores } from "./paying"

// 場のカードの下に出すと、押しにくい（32×24px）うえ、場の行の高さが変わって画面が上下にずれる。
// 場のカードの操作は、スマホではカードに付けず fieldCard が渡す（dockActionsOf）。押したら main.ts の cardButtonAction に渡すので、押したときの動きは PC と同じ。
// 手札は、共有の handUsageOptions の一覧と、カードに付いたバーストセットバッジを並べる
// 読み込み時に window を触ると、ブラウザの無い smoke（renderer を読み込む part）が落ちるので、使う時点で判定する
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }
// 分離・交換は合体中のブレイヴごとにある。欄では「分離」「交換」を1つずつにまとめ、ブレイヴが2つ以上のときだけ押したあとにどれかを選ばせる
// （1行ずつ「分離：カード名」と並べると長い名前で欄が横にはみ出した。2026-11-24 ユーザー指摘）
const HAND_SOURCES = ":scope > .burst-set-badge"
function playLabel(type: "spirit" | "brave" | "nexus" | "magic" | "ultimate"): string {
    if (type === "nexus") return tr`配置`
    if (type === "magic") return tr`使用`
    return tr`召喚`
}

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
    // 手札の使い方（handUsageOptions）をドックから直接実行する（PC 用の確認欄を二重に出さない）
    usageOption?: { handIndex: number; cardId: string; option: HandUsageOption; chosen: boolean }
    closeOnly?: true
    // アタック宣言そのもの（【オンステージ】のようにアタックと起動能力が同時に出る個体で、欄から選べるようにする）
    attack?: true
}

let selected: Selection | null = null
// 最後に描いた盤面と操作の状態。main.ts を読み込むと renderer 経由で smoke（ブラウザ無し）に通信の初期化まで入るので、描画のたびに受け取って持つ
let view: GameView | null = null
let ui: UiState | null = null
// 欄のボタンが手札のカードを押し直すとき、手札の押下を拾う下の処理に二重に拾われないための印
let passing = false
// 場のカードの操作を押したときの処理（main.ts の cardButtonAction）
let onFieldAction: (btn: HTMLElement) => void = () => {}
// ドックから手札の使い方（handUsageOptions の1項目）を実行するときの処理
let onHandUsageAction: (handIndex: number, cardId: string, option: HandUsageOption, chosen: boolean) => void = () => {}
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
        // 自分のアタックステップで起動できる能力（【オンステージ】等）はアタック宣言と同時に出る。
        // 押すと即アタックになるとスマホでは起動に届かないので、欄に「アタックする」と並べて選ばせる
        const attack: Entry[] = card.classList.contains("clickable") && actions.some((a) => a.btn.classList.contains("activate-badge"))
            ? [{ label: tr`アタックする`, title: "", disabled: false, els: [card], attack: true }]
            : []
        return [...attack, ...plain, ...brave]
    }
    if (view?.spectating) return []
    // 手札は共有の handUsageOptions から操作ボタンを並べる。使えないカードも絵と名前だけは見せる
    const m = master(sel.id)
    const verb = playLabel(m.type)
    const short = card.dataset.short
    const handIndex = Number(card.dataset.handIndex)
    const badges: Entry[] = [...card.querySelectorAll<HTMLButtonElement>(HAND_SOURCES)].map((src) => ({
        els: [src],
        title: src.title,
        disabled: src.disabled,
        ...labelOf(src),
    }))
    const options = view
        ? handUsageOptions(view, view.you, handIndex, {
              fieldCores: payableFieldCores(view, sel.id),
              pendingChoice: !!view.pendingChoice,
          })
        : []
    const available = options.filter((o) => o.usable || o.usableField)
    // ほかの使い方だけ払えるとき、召喚がなぜ並ばないのかを足りないコアの数で出す（SD47-004。2026-12-27 ユーザー指摘）
    const summon = options.find((o) => o.kind === "summon" && o.denial === null && !o.usable && !o.usableField)
    const lack = view && summon ? summon.minNeed - view.players[view.you].reserve - payableFieldCores(view, sel.id) : 0
    const summonShort: Entry[] = lack > 0 ? [{ els: [card], title: "", disabled: true, label: tr`${verb}できない（コアがあと${lack}個）` }] : []
    const play: Entry[] = available.length > 0
        ? [...available.map((option) => ({
              els: [card],
              title: "",
              disabled: false,
              label: trMessage(option.label),
              usageOption: { handIndex, cardId: sel.id, option, chosen: available.length >= 2 },
          })), ...summonShort]
        : short !== undefined
          ? [{ els: [card], title: "", disabled: true, label: tr`${verb}できない（コアがあと${short}個）` }]
          : []
    return [...play, ...badges]
}

// 対象選択・支払いなどの途中は、手札・場のカードを押すとその場で何かが決まるので欄を挟まない（今までの動きのまま）。
// 場のカードにもこの判定が無く、効果で召喚するときのコアの支払いで自分のスピリットを押すと欄が開いて、コアを取れなかった（2026-11-24 ユーザー指摘）
function uiIsFree(): boolean {
    if (!view || !ui || view.pendingChoice) return false
    const u = ui
    // renderer.ts の anyMode（「対象選択をやめる」を出す条件）と同じ並び
    return [u.targeting, u.awakenTarget, u.awakenSoulPick, u.paying, u.directedAttack, u.coAttack, u.blockTarget, u.battleSwapSummon, u.braveSummonSelect, u.altSummonSelect, u.exReductionSelect, u.soulCoreOnlySelect, u.extraDiscardPick, u.magicConfirm, u.soulSwapSelect, u.burstResetConfirm, u.combineBrave, u.kourinSelect, u.abilitySelect, u.rebirthConfirm].every((m) => m === null)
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
    if (!selected || !card || entries.length === 0 && !hasStack && card.dataset.coreNote === undefined && selected.zone === "field" || !uiIsFree()) {
        selected = null
        picking = null
        dock.classList.add("hidden")
        return
    }
    card.classList.add("dock-selected")
    const nameEl = $("card-dock-name")
    nameEl.textContent = card.querySelector(".name")?.textContent ?? ""
    // 使えるものが1つも無いときは、コアの内訳より先に使えない理由を出す
    const denied = view && !view.spectating && selected.zone === "hand" && !entries.some((e) => e.usageOption !== undefined) ? handUseDenialReason(view, "hand", Number(card.dataset.handIndex)) : null
    const info = denied !== null ? trMessage(denied) : (selected.zone === "hand" ? card.dataset.payInfo : card.dataset.coreNote)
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
                    btn.textContent = tr`分離`
                    btn.title = entry.detachBtn.title
                    row.appendChild(btn)
                }
                if (entry.exchangeBtn) {
                    const btn = document.createElement("button")
                    btn.type = "button"
                    btn.dataset.exchange = entry.instanceId
                    btn.dataset.btnRole = "ghost"
                    btn.textContent = tr`交換`
                    btn.title = entry.exchangeBtn.title
                    row.appendChild(btn)
                }
                if (entry.combineBtn) {
                    const btn = document.createElement("button")
                    btn.type = "button"
                    btn.dataset.combine = entry.instanceId
                    btn.dataset.btnRole = "ghost"
                    btn.textContent = tr`合体`
                    btn.title = entry.combineBtn.title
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
            ? [...pick.names.map((name, j) => button(tr`${pick.label}：${name}`, { dockIndex: String(picking), dockPick: String(j) })), button(tr`戻る`, { dockBack: "" }, "", false, "ghost")]
            : entries.map((entry, i) => button(entry.label, { dockIndex: String(i) }, entry.title, entry.disabled, entry.role ?? "primary", entry.labelNodes, entry.className))),
    )
    dock.classList.remove("hidden")
}

export function installCardDock(
    fieldAction: (btn: HTMLElement) => void,
    handUsageAction: (handIndex: number, cardId: string, option: HandUsageOption, chosen: boolean) => void,
): void {
    onFieldAction = fieldAction
    onHandUsageAction = handUsageAction
    // 押せる状態のカード（アタック・ブロック・対象選択など。.clickable）は今までの動きを優先する。
    // その状態では欄は開かない（ボタンが要る起動・覚醒はアタックと同時に出ない）
    for (const id of ["my-spirits", "my-nexuses"]) {
        $(id).addEventListener("click", (e) => {
            if (!mobile.matches || !uiIsFree()) return
            if ((e.target as HTMLElement).closest("[data-kourin-origins], [data-kimera-material]")) return
            const card = (e.target as HTMLElement).closest<HTMLElement>(".card[data-instance-id]")
            if (!card || passing) return
            // アタックできる個体でも、起動能力（【オンステージ】等）が同時に出ているときは欄で選ばせる
            if (card.classList.contains("clickable") && !dockActionsOf(card).some((a) => a.btn.classList.contains("activate-badge"))) return
            if (dockActionsOf(card).length === 0 && braveStackOf(card).length < 3 && card.dataset.coreNote === undefined) return
            e.stopPropagation()
            select({ zone: "field", id: card.dataset.instanceId ?? "" })
        }, true)
    }
    // 相手の3つ以上合体したカードも、押したときに下の欄で合体中ブレイヴの一覧を見せる（#985）
    $("opp-spirits").addEventListener("click", (e) => {
        if (!mobile.matches || !uiIsFree()) return
        if ((e.target as HTMLElement).closest("[data-kourin-origins], [data-kimera-material]")) return
        const card = (e.target as HTMLElement).closest<HTMLElement>(".card[data-instance-id]")
        if (!card || card.classList.contains("clickable") || braveStackOf(card).length < 3) return
        e.stopPropagation()
        select({ zone: "field", id: card.dataset.instanceId ?? "" })
    }, true)
    $("card-dock-braves").addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-detach], [data-exchange], [data-combine]")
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
        if (entry.usageOption) {
            selected = null
            picking = null
            document.querySelectorAll(".dock-selected").forEach((el) => el.classList.remove("dock-selected"))
            renderCardDock()
            onHandUsageAction(entry.usageOption.handIndex, entry.usageOption.cardId, entry.usageOption.option, entry.usageOption.chosen)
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
        if (entry.attack) {
            selected = null
            document.querySelectorAll(".dock-selected").forEach((el2) => el2.classList.remove("dock-selected"))
            renderCardDock()
            passing = true
            card.click()
            passing = false
            return
        }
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
