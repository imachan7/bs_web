// マウスを載せたカードの横に浮かべる文字だけの欄。詳細カラムの hoverCard（250ms 遅れ）とは独立
export const tip = $state({ cardId: "", left: 0, top: 0, right: 0, bottom: 0, listLeft: 8, listRight: 0 })

// 一覧を横切っただけで出ないよう、詳細カラム（250ms）より少し長い遅れを入れる
const TIP_DELAY_MS = 350
let tipTimer: ReturnType<typeof setTimeout> | undefined

export function showTip(e: PointerEvent, cardId: string, scope: "list" | "viewport" = "list"): void {
    if (e.pointerType !== "mouse") return
    clearTimeout(tipTimer)
    const el = e.currentTarget as HTMLElement
    const r = el.getBoundingClientRect()
    // プールは一覧（左の欄）の中に収める。デッキ欄は狭いので画面全体の中でカードの横に出す
    const list = scope === "list" ? el.parentElement?.getBoundingClientRect() : null
    const next = { cardId, left: r.left, top: r.top, right: r.right, bottom: r.bottom, listLeft: list?.left ?? 8, listRight: list?.right ?? window.innerWidth }
    tipTimer = setTimeout(() => {
        tipTimer = undefined
        Object.assign(tip, next)
    }, TIP_DELAY_MS)
}

export function hideTip(): void {
    clearTimeout(tipTimer)
    tipTimer = undefined
    tip.cardId = ""
}
