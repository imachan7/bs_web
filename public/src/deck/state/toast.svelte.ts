// 画面下の通知。同時に1件だけ出し、次が来たら置き換える
export interface ToastAction {
    label: string
    onClick: () => void
}

export const toast = $state<{ message: string; action: ToastAction | null }>({ message: "", action: null })
let timer: ReturnType<typeof setTimeout> | null = null

export function showToast(message: string, action?: ToastAction): void {
    toast.message = message
    toast.action = action ?? null
    if (timer) clearTimeout(timer)
    const ms = action ? 5000 : 2500
    timer = setTimeout(() => {
        toast.message = ""
        toast.action = null
    }, ms)
}

export function hideToast(): void {
    if (timer) clearTimeout(timer)
    timer = null
    toast.message = ""
    toast.action = null
}
