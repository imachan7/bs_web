// smoke パート2061（#2186：演出の列が終わった知らせの中で次の列が始まっても、途中で消されず、終わりの知らせが必ず届く）
import { assert } from "./helpers"

// 画面の部品を Node で動かすための最小の代役。時計は手で進める
let now = 0
let seq = 0
const timers = new Map<number, { at: number; fn: () => void }>()
const fakeWindow = {
    setTimeout: (fn: () => void, ms: number): number => {
        timers.set(++seq, { at: now + ms, fn })
        return seq
    },
    clearTimeout: (id: number): void => void timers.delete(id),
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    addEventListener: () => {},
}
const run = (ms: number): void => {
    const end = now + ms
    for (;;) {
        const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
        if (!next) break
        timers.delete(next[0])
        now = next[1].at
        next[1].fn()
    }
    now = end
}
Object.assign(globalThis, {
    window: fakeWindow,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, documentElement: { dataset: {} } },
})

async function main(): Promise<void> {
    const { enqueueVfxSteps, isVfxQueueBusy, onVfxQueueIdle } = await import("../../public/src/ui/vfx/queue.js")
    const step = (label: string, holdMs: number, played: string[]) => ({ badge: "", label, tone: "gold" as const, holdMs, noStretch: true, run: () => void played.push(label) })

    console.log("=== 1. 1本目が終わった知らせの中で、2.4秒より長い2本目を始める ===")
    const played: string[] = []
    let secondDone = false
    enqueueVfxSteps([step("アタック", 1000, played)])
    onVfxQueueIdle(() => {
        enqueueVfxSteps([step("煌臨", 1800, played), step("アタック時", 1300, played), step("オープン", 1000, played)])
        onVfxQueueIdle(() => (secondDone = true))
    })
    run(1000)
    assert(played.join() === "アタック,煌臨" && isVfxQueueBusy(), "2本目が始まっている")
    run(4100)
    assert(played.join() === "アタック,煌臨,アタック時,オープン", `2本目が途中で消されない（${played.join()}）`)
    assert(secondDone, "2本目の終わりの知らせが届く")

    console.log("=== 2. 演出の1つが例外で落ちても、次へ進み、終わりの知らせが届く ===")
    let done = false
    const after: string[] = []
    try {
        enqueueVfxSteps([{ ...step("落ちる", 500, after), run: () => { throw new Error("演出の例外") } }, step("次", 500, after)])
    } catch {
        // 例外はそのまま画面の受け口（window.onerror）へ出る
    }
    onVfxQueueIdle(() => (done = true))
    run(1000)
    assert(after.join() === "次" && done, "例外のあとも次の演出へ進み、終わりの知らせが届く")

    console.log("すべてのチェックに合格しました 🎉（part2061）")
}
main().catch((e) => {
    console.log(`  ❌ ${(e as Error).stack}`)
    process.exit(1)
})
