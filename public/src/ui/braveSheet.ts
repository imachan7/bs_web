// ブレイヴの合体シート（#1755）。ブレイヴ1枚につき入口は「合体」ボタン1つで、
// 枠（異魔神は左・右、通常は合体先1つ）を見ながら合体・外す・移す・左右入れ替えをする。
// 1回押すごとに既存の操作を1つ送り、シートは開いたまま新しい盤面で描き直す。
// 候補を選んでいる間はシートを畳んで細い帯だけを出す。操作の実行は main.ts の cardButtonAction。
import type { CardInstance, GameView } from "../../../server/src/type"
import { braveCombineCandidates, braveExchangeDenial, braveExchangeTargets, detachBraveDenial } from "../../../shared/summon"
import { battlers, imajinDualSwapHosts, imajinSwapDenial, isImajinBrave, minLevelCores } from "../../../shared/rules"
import { cardImageUrl } from "../cardArt"
import { $, master, type UiState } from "../renderer"

export interface BraveSheetState {
    braveInstanceId: string
    // 灰色の操作を押したときに出す理由1行（盤面が変わったら消す）
    reason: string | null
    // 開いたときのステップ。ステップが変わったら閉じる
    phase: string
    turn: number
}

interface Slot {
    key: "left" | "right" | "single"
    label: string
    host: CardInstance | null
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
}

function actionBtn(label: string, action: string, opts: { host?: string; slot?: string; reason?: string | null; title?: string } = {}): HTMLButtonElement {
    const btn = el("button", "brave-sheet-btn", label)
    btn.type = "button"
    btn.dataset.braveSheetAction = action
    if (opts.host !== undefined) btn.dataset.braveSheetHost = opts.host
    if (opts.slot !== undefined) btn.dataset.braveSheetSlot = opts.slot
    if (opts.title !== undefined) btn.title = opts.title
    // できない操作は消さずに灰色にし、押すと理由を1行出す（disabled にすると押せない）
    if (opts.reason) {
        btn.classList.add("is-denied")
        btn.setAttribute("aria-disabled", "true")
        btn.dataset.braveSheetReason = opts.reason
    }
    return btn
}

function smallArt(cardId: string, name: string): HTMLElement {
    const wrap = el("span", "brave-sheet-art")
    const img = el("img", "")
    img.alt = ""
    img.src = cardImageUrl(cardId, "sm")
    img.onerror = () => wrap.classList.add("no-art")
    wrap.appendChild(img)
    wrap.title = name
    return wrap
}

// シートを描く。候補選択中（combineBrave.fromSheet）は畳んで帯だけ、
// 選択待ち・支払い中は隠す（その画面を邪魔しない。終われば戻る）
export function renderBraveSheet(view: GameView, ui: UiState): void {
    const host = $("brave-sheet")
    const sheet = ui.braveSheet
    if (!sheet) {
        host.classList.add("hidden")
        host.replaceChildren()
        return
    }
    // ステップが変わったら閉じる
    if (view.phase !== sheet.phase || view.turn !== sheet.turn || view.turnPlayer !== view.you) {
        ui.braveSheet = null
        host.classList.add("hidden")
        host.replaceChildren()
        return
    }
    const me = view.players[view.you]
    const brave =
        me.field.combinedBraves.find((b) => b.instanceId === sheet.braveInstanceId) ??
        battlers(me).find((sp) => sp.instanceId === sheet.braveInstanceId && master(sp.cardId).type === "brave")
    if (!brave) {
        ui.braveSheet = null
        host.classList.add("hidden")
        host.replaceChildren()
        return
    }
    if (view.pendingChoice !== null || ui.paying !== null) {
        host.classList.add("hidden")
        return
    }
    const braveName = master(brave.cardId).name
    host.classList.remove("hidden")

    // 候補を選んでいる間：シートを畳んで細い帯＋やめる
    if (ui.combineBrave !== null && ui.combineBrave.fromSheet) {
        const band = el("div", "brave-sheet-band")
        band.appendChild(el("span", "brave-sheet-band-text", ui.combineBrave.exchange ? "移す先を選んでください" : "合体先を選んでください"))
        band.appendChild(actionBtn("やめる", "cancel-pick"))
        host.replaceChildren(band)
        return
    }

    const hosts = battlers(me).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))
    const imajin = isImajinBrave(brave.cardId)
    const hostOfSlot = (slot: "left" | "right"): CardInstance | null =>
        hosts.find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId && r.slot === slot)) ?? null
    const slots: Slot[] = imajin
        ? [
              { key: "left", label: "左の枠", host: hostOfSlot("left") },
              { key: "right", label: "右の枠", host: hostOfSlot("right") },
          ]
        : [{ key: "single", label: "合体先", host: hosts[0] ?? null }]

    const box = el("div", "brave-sheet-box")
    const head = el("div", "brave-sheet-head")
    head.append(smallArt(brave.cardId, braveName), el("span", "brave-sheet-title", `${braveName}の合体`))
    box.appendChild(head)

    const frames = el("div", "brave-sheet-frames")
    const slotEl = (slot: Slot): HTMLElement => {
        const frame = el("div", `brave-sheet-slot${slot.host ? "" : " is-empty"}`)
        frame.appendChild(el("div", "brave-sheet-slot-label", slot.label))
        if (slot.host) {
            const hostName = master(slot.host.cardId).name
            const who = el("div", "brave-sheet-host")
            who.append(smallArt(slot.host.cardId, hostName), el("span", "brave-sheet-host-name", hostName))
            frame.appendChild(who)
            const btns = el("div", "brave-sheet-slot-btns")
            // 外す：もう片方が残るならコア不要。最後のホストなら維持コアの支払い（main.ts）
            const detachReason = detachBraveDenial(view, view.you, brave.instanceId, slot.host.instanceId)
            const need = minLevelCores(master(brave.cardId))
            btns.appendChild(actionBtn("外す", "detach", {
                host: slot.host.instanceId,
                reason: detachReason,
                title: hosts.length > 1
                    ? `${hostName}からだけ外す（もう片方とは合体したまま）`
                    : `外してスピリット状態にする（コア${need}個が必要）`,
            }))
            // 移す：候補はその枠から移す分に絞る。左右合体では反対側のホストも候補に含める
            // （選ぶと右と左が入れ替わる。2026-12-21 ユーザー指定をシートでも保つ）
            const targets = braveExchangeTargets(view, view.you, brave.instanceId, slot.host.instanceId)
            const dual = imajinDualSwapHosts(view, view.you, brave.instanceId)
            const partner = dual === null ? null : dual.left.instanceId === slot.host.instanceId ? dual.right : dual.left
            const canMove = targets.length > 0 || partner !== null
            btns.appendChild(actionBtn("移す", "exchange", {
                host: slot.host.instanceId,
                reason: canMove ? null : braveExchangeDenial(view, view.you, brave.instanceId, slot.host.instanceId),
                title: `${hostName}から別のスピリットへ移す（コアは動かない）`,
            }))
            frame.appendChild(btns)
        } else {
            frame.appendChild(el("div", "brave-sheet-empty", "空き"))
            const candidates = braveCombineCandidates(view, view.you, brave.cardId, {
                braveInstanceId: brave.instanceId,
                ...(slot.key === "single" ? {} : { slot: slot.key }),
            })
            const btns = el("div", "brave-sheet-slot-btns")
            btns.appendChild(actionBtn("合体させる", "combine", {
                slot: slot.key,
                reason: candidates.length > 0 ? null : "合体できるスピリットがいません",
                title: "合体先のスピリットを選ぶ",
            }))
            frame.appendChild(btns)
        }
        return frame
    }
    if (imajin) {
        frames.appendChild(slotEl(slots[0]!))
        // 枠の間：異魔神そのものと、左右を入れ替えるボタン
        const middle = el("div", "brave-sheet-middle")
        middle.append(smallArt(brave.cardId, braveName), el("span", "brave-sheet-middle-name", braveName))
        if (hosts.length > 0) {
            middle.appendChild(actionBtn("左右を入れ替える", "swap", {
                reason: imajinSwapDenial(view, view.you, brave.instanceId),
                title: "左と右の合体を入れ替える（コアは動かない）",
            }))
        }
        frames.appendChild(middle)
        frames.appendChild(slotEl(slots[1]!))
    } else {
        frames.appendChild(slotEl(slots[0]!))
    }
    box.appendChild(frames)

    if (sheet.reason) box.appendChild(el("div", "brave-sheet-reason", sheet.reason))
    const close = actionBtn("閉じる", "close")
    close.classList.add("brave-sheet-close")
    box.appendChild(close)
    host.replaceChildren(box)
}
