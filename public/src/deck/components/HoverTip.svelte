<script lang="ts">
    import { cardStore } from "../state/cards.svelte"
    import { tip, hideTip } from "../state/hoverTip.svelte"
    import CardText from "./CardText.svelte"

    const W = 280
    const card = $derived(tip.cardId ? cardStore.cards.find((c) => c.cardId === tip.cardId) : undefined)
    let h = $state(0)

    // 範囲（プールは一覧内、デッキ欄は画面全体）の中で右に置けるなら右、入らなければ左。どちらも入らなければ下（入らなければ上）に出し、カード自身には重ねない
    const pos = $derived.by(() => {
        const leftBound = Math.max(8, tip.listLeft)
        const rightBound = Math.min(tip.listRight, window.innerWidth - 8)
        const bottomBound = window.innerHeight - 8

        let left = tip.right + 8
        let top = Math.max(8, Math.min(tip.top, bottomBound - h))
        if (left + W <= rightBound) return { left, top }
        left = tip.left - W - 8
        if (left >= leftBound) return { left, top }

        left = Math.max(leftBound, Math.min(tip.left, rightBound - W))
        if (tip.bottom + 8 + h <= bottomBound) {
            top = tip.bottom + 8
        } else if (tip.top - 8 - h >= 8) {
            top = tip.top - 8 - h
        } else {
            const belowSpace = bottomBound - (tip.bottom + 8)
            const aboveSpace = tip.top - 8 - 8
            top = belowSpace >= aboveSpace ? tip.bottom + 8 : Math.max(8, tip.top - 8 - h)
        }
        return { left, top }
    })

    // scroll は伝播しないので capture で受ける。スクロールで下のカードが入れ替わっても pointerleave は飛ばない
    $effect(() => {
        window.addEventListener("scroll", hideTip, { capture: true, passive: true })
        return () => window.removeEventListener("scroll", hideTip, { capture: true })
    })
</script>

{#if card}
    <div class="tip" style:left="{pos.left}px" style:top="{pos.top}px" bind:clientHeight={h}>
        <CardText {card} />
    </div>
{/if}

<style>
    .tip { position: fixed; z-index: 30; width: 280px; max-height: calc(100vh - 16px); overflow: hidden; box-sizing: border-box; padding: 10px; background: #1f2230; border: 1px solid #555; border-radius: 8px; box-shadow: 0 8px 28px #000a; pointer-events: none; }
    /* 浮かぶ欄は一覧の上に重なるので、詳細カラムより一回り小さい字にする（2026-11-24 ユーザー） */
    .tip :global(.text) { gap: 5px; font-size: 12px; }
    .tip :global(.meta), .tip :global(.note) { font-size: 10px; }
    .tip :global(.effect) { font-size: 11px; line-height: 1.55; padding: 6px 8px; }
</style>
