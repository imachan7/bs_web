// 画面上部のステップバー表示。共有層の stepOrderFor に従いチップの並びと active を更新する
import type { GameView } from "../../../server/src/type"
import { stepOrderFor } from "../../../shared/rules/stepOrder"

export function renderPhaseBar(view: GameView): void {
    const phaseBar = document.getElementById("phase-bar")
    if (phaseBar) {
        const order = stepOrderFor(view)
        const current = Array.from(phaseBar.children).map((el) => (el as HTMLElement).dataset.phase)
        if (order.length === current.length && order.some((p, i) => current[i] !== p)) {
            for (const p of order) {
                const el = phaseBar.querySelector(`.phase-step[data-phase="${p}"]`)
                if (el) phaseBar.appendChild(el)
            }
        }
    }
    document.querySelectorAll(".phase-step").forEach((el) => {
        el.classList.remove("active")
        if ((el as HTMLElement).dataset.phase === view.phase) {
            el.classList.add("active")
        }
    })
    // 第2メインステップはアタックの後の専用チップで示す（phaseは"main"を使い回すため、
    // activeだけをメインチップから第2メインチップへ付け替える）
    if (view.secondMainStep) {
        document.querySelector('.phase-step[data-phase="main"]')?.classList.remove("active")
        document.querySelector('.phase-step[data-phase="second-main"]')?.classList.add("active")
    }
}
