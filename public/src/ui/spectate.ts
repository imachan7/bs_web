// 対戦中の卓の観戦（docs/design/SPECTATE.md）の画面側。
// 前半は観戦している人の画面、後半は対戦している人の画面に出す「観戦 N人」の表示
import { battleSides } from "../../../shared/rules/battleSides"
import type { GameView, PlayerId } from "../../../server/src/type"
import { PHASE_LABELS } from "../../../data/constants"
import { cardName, tr, trText } from "../../../shared/i18n"
import { attachCardArt } from "../cardArt"
import { $, master, showToast } from "../renderer"
import { stopVfxQueue } from "./battleVfx"

// ---- 観戦している人の画面 ----

// いま描いている盤面（観戦中だけ）。演出・通知の言葉は描画と別のタイミングで作られるので、描くたびに控える
let watching: GameView | null = null

export function noteSpectatedView(view: GameView): void {
    watching = view.spectating ? view : null
    $("game").classList.toggle("spectating", watching !== null)
}

// 画面に出す「あなた／自分」と「相手」。観戦中はどちらも対戦者の名前にする。
// mine は「下側に出ているほう」で、観戦中も向き（場所・色）の意味ではそのまま使える
export function sideWord(mine: boolean, self: string, other = tr`相手`): string {
    if (!watching) return mine ? self : other
    return watching.players[mine ? watching.you : watching.you === "p1" ? "p2" : "p1"].name
}

export function isSpectating(): boolean {
    return watching !== null
}

// 中央の案内。バトル中は battle-info の側に出すので null
export function spectateStepText(view: GameView): string | null {
    return view.battle ? null : tr`${view.players[view.turnPlayer].name}の${trText(PHASE_LABELS[view.phase])}ステップ`
}

export function spectateBattleText(view: GameView, attackerText: string, blockerText: string): string {
    const defender = battleSides(view).defenderPid
    const head = view.battle?.blockerInstanceId ? tr`${attackerText}はブロックされました。${blockerText}` : tr`${attackerText}がアタック中。`
    if (view.pendingChoice) return tr`${head}${view.players[view.pendingChoice.pid].name}が選択しています…`
    if (view.isFlashTiming && view.priorityPlayer) return tr`${head}${view.players[view.priorityPlayer].name}がフラッシュタイミングを検討中…`
    return tr`${head}${view.players[defender].name}の対応を待っています…`
}

// 対戦の操作のボタンを消し、観戦のボタンだけを出す。描画がボタンを出し終えたあとに呼ぶ
export function renderSpectateButtons(view: GameView): void {
    for (const btn of document.querySelectorAll("#action-buttons > .spectate-btn")) btn.classList.toggle("hidden", !view.spectating)
    if (!view.spectating) return
    for (const el of document.querySelectorAll("#action-buttons > :not(.spectate-btn), #btn-pay-mode, #btn-surrender, #lbl-pay-to-negate")) el.classList.add("hidden")
}

// 観戦中の下側の手札。見せていない対戦者の分は中身が届かないので、枚数だけ裏向きで並べる
export function spectatedHandEls(hand: readonly string[] | null, count: number): HTMLElement[] {
    if (!hand) {
        return Array.from({ length: count }, () => Object.assign(document.createElement("div"), { className: "card hand-back" }))
    }
    const counts = new Map<string, number>()
    for (const id of hand) counts.set(id, (counts.get(id) ?? 0) + 1)
    return [...counts].map(([cardId, n]) => {
        const m = master(cardId)
        const el = document.createElement("div")
        el.className = "card"
        el.dataset.cardId = cardId
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        attachCardArt(el, cardId, cardName(m))
        el.append(
            Object.assign(document.createElement("div"), { className: `cost-badge cost-${m.type}`, textContent: String(m.cost) }),
            Object.assign(document.createElement("div"), { className: "name", textContent: cardName(m) }),
        )
        if (n > 1) el.append(Object.assign(document.createElement("div"), { className: "count-badge", textContent: `x${n}` }))
        return el
    })
}

export interface SpectateTableRow {
    roomId: string
    names: Record<PlayerId, string>
    turn: number
    spectators: number
}

// 「いまのロビー」の一覧に、公開ルームと並べて出す行
export function spectateRow(t: SpectateTableRow): HTMLLIElement {
    const li = document.createElement("li")
    const info = Object.assign(document.createElement("div"), { className: "lobby-room-info" })
    info.append(
        // 名前は利用者の入力なので textContent で入れる
        Object.assign(document.createElement("span"), { className: "lobby-room-name", textContent: tr`${t.names.p1} 対 ${t.names.p2}` }),
        Object.assign(document.createElement("span"), { className: "lobby-room-cond", textContent: t.spectators > 0 ? tr`ターン ${t.turn}・観戦 ${t.spectators}人` : tr`ターン ${t.turn}` }),
    )
    const btn = Object.assign(document.createElement("button"), { textContent: tr`観戦する` })
    btn.addEventListener("click", () => startSpectate(t.roomId, btn))
    li.append(info, btn)
    return li
}

interface SpectateHost {
    emit: (event: string, payload?: unknown) => void
    on: (event: string, handler: (payload: any) => void) => void
    // つないでから実行する。先に、相手待ちをやめる
    connect: (button: HTMLElement, action: () => void) => void
    view: () => GameView | null
}
let host: SpectateHost | null = null
// 入ろうとしている、または観戦中の卓。観戦が終わったら null
let spectatedRoom: string | null = null

function startSpectate(roomId: string, button: HTMLElement): void {
    host?.connect(button, () => {
        spectatedRoom = roomId
        host?.emit("spectate", { roomId })
    })
}

// 入れた合言葉の部屋が対戦中だったときの案内（合言葉の欄の下）。null で消す
let offeredRoom: string | null = null
export function offerSpectate(roomId: string | null): void {
    offeredRoom = roomId
    $("spectate-offer").classList.toggle("hidden", roomId === null)
}

export function installSpectate(h: SpectateHost): void {
    host = h
    $("spectate-offer-btn").addEventListener("click", () => {
        if (offeredRoom !== null) startSpectate(offeredRoom, $("spectate-offer-btn"))
    })
    $("btn-swap-side").addEventListener("click", () => {
        stopVfxQueue() // 再生待ちの演出は、入れ替える前の向きで作られている
        h.emit("swapSide")
    })
    $("btn-stop-spectate").addEventListener("click", () => {
        h.emit("stopSpectate")
        location.reload() // 接続も切れて、ロビーに戻る
    })
    h.on("spectateNotice", (message: string) => showToast(message))
    // message が null なのは決着のあと。結果の画面を出したままにして、接続だけが切れる
    h.on("spectateEnded", ({ message }: { message: string | null }) => {
        spectatedRoom = null
        if (message === null) return
        showToast(message)
        if (!h.view()?.spectating) return
        $("result-message").textContent = tr`観戦終了`
        $("result-overlay").classList.remove("hidden")
    })
    // 回線が切れて繋ぎ直したとき、同じ卓・同じ向きに戻る（最初の接続では、まだ盤面が無いので何もしない）
    h.on("connect", () => {
        const v = h.view()
        if (spectatedRoom === null || !v?.spectating) return
        h.emit("spectate", { roomId: spectatedRoom })
        if (v.you === "p2") h.emit("swapSide")
    })
    installSpectatorsBadge(h)
}

// ---- 対戦している人の画面：相手の情報の行に出す「観戦 N人・手札 …」 ----

const SHOW_HAND_KEY = "bs.showHandToSpectators"
function savedShowHand(): boolean | null {
    try {
        const v = localStorage.getItem(SHOW_HAND_KEY)
        return v === null ? null : v === "1"
    } catch {
        return null
    }
}

let badge: HTMLButtonElement | null = null
// 相手の情報の行は描くたびに中身を作り直すので、同じ要素を差し直してもらう（ui/infoPanels.ts）
export function spectatorsBadge(): HTMLElement | null {
    return badge
}

function installSpectatorsBadge(h: SpectateHost): void {
    const menu = $("spectators-menu")
    const close = (): void => {
        menu.classList.add("hidden")
        badge?.setAttribute("aria-expanded", "false")
    }
    const open = (): void => {
        if (!badge) return
        menu.classList.remove("hidden")
        badge.setAttribute("aria-expanded", "true")
        const r = badge.getBoundingClientRect()
        menu.style.top = `${r.bottom + 4}px`
        menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`
    }
    const answer = (show: boolean): void => {
        try {
            localStorage.setItem(SHOW_HAND_KEY, show ? "1" : "0")
        } catch {
            // 覚えられない環境では、この対戦の間だけ効く
        }
        h.emit("showHandToSpectators", show)
        close()
    }
    $("btn-show-hand").addEventListener("click", () => answer(true))
    $("btn-hide-hand").addEventListener("click", () => answer(false))
    // 盤面のカードは click を途中で止めるので、触れた時点で見る
    document.addEventListener("pointerdown", (e) => {
        const t = e.target as Node
        if (!menu.contains(t) && !badge?.contains(t)) close()
    }, true)
    window.addEventListener("resize", close)

    h.on("spectators", ({ count, showing }: { count: number; showing: boolean }) => {
        if (count === 0) {
            badge?.remove()
            badge = null
            close()
            return
        }
        const saved = savedShowHand()
        if (saved !== null && saved !== showing) h.emit("showHandToSpectators", saved)
        if (!badge) {
            badge = Object.assign(document.createElement("button"), { id: "spectators-badge", type: "button" })
            badge.setAttribute("aria-haspopup", "true")
            badge.addEventListener("click", () => (menu.classList.contains("hidden") ? open() : close()))
            $("opp-info").append(badge)
        }
        const asking = saved === null
        badge.classList.toggle("asking", asking)
        badge.replaceChildren(
            Object.assign(document.createElement("span"), { textContent: tr`観戦 ${count}人` }),
            Object.assign(document.createElement("span"), { textContent: asking ? tr`手札を見せる？` : (saved ?? showing) ? tr`手札 見せている` : tr`手札 見せていない` }),
        )
    })
}
