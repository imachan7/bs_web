// フラッシュタイミングの《転醒》：カードの「転醒」ボタンを押してから、転醒前と転醒後の効果を見て決めるまで
import { rerender, send, ui, view } from "../main"
import { onCardPickClick, rebirthFlashPick } from "./cardPickPanel"
import { startChoicePaying } from "./payInput"

// すぐには使わず、転醒前と転醒後の効果を見て決める欄を開く（2027-01-01 ユーザー指摘）
export function onRebirthFlashButton(t: HTMLElement): boolean {
    const btn = t.closest<HTMLElement>("[data-rebirth-flash]")
    if (!btn) return false
    ui.rebirthConfirm = String(btn.dataset.rebirthFlash)
    rerender()
    return true
}

// 決める欄が開いている間のクリック。開いていなければ何もしない
export function onRebirthConfirmClick(t: HTMLElement): boolean {
    if (!view || ui.rebirthConfirm === null) return false
    const instanceId = ui.rebirthConfirm
    const pick = rebirthFlashPick(view, instanceId)
    if (t.closest("[data-pick-confirm]")) {
        ui.rebirthConfirm = null
        send({ type: "rebirthFlash", instanceId })
    } else if (t.closest("[data-skip-choice]")) ui.rebirthConfirm = null
    else if (pick) onCardPickClick(t, { ...view, cardPick: pick }, send, startChoicePaying)
    rerender()
    return true
}
