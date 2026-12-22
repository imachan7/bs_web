<script lang="ts">
    import { hideToast, toast } from "../state/toast.svelte"
</script>

{#if toast.message}
    <div class="toast" role="status">
        <span>{toast.message}</span>
        {#if toast.action}
            <button
                type="button"
                class="deck-btn-normal undo"
                onclick={() => {
                    const fn = toast.action?.onClick
                    hideToast()
                    fn?.()
                }}
            >{toast.action.label}</button>
        {/if}
    </div>
{/if}

<style>
    .toast { position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%); max-width: 90vw; padding: 8px 14px; border-radius: 8px; background: #000d; color: #fff; font-size: 13px; z-index: 50; display: inline-flex; align-items: center; gap: 10px; }
    .undo { min-height: 28px; padding: 0 10px; font-size: 12px; white-space: nowrap; }
</style>
