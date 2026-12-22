// PC版バトル演出システム（実装は ui/vfx/ 配下の節別モジュールに分割済み）
// ここでは外部（main.ts / renderer.ts 等）から import されている名前を re-export するのみ

export { installVfxTestPanel } from "./vfx/testPanel"
export { isPcVfxEnabled, isVfxQueueBusy, onVfxQueueIdle, stopVfxQueue } from "./vfx/queue"
export { syncBattleVfx } from "./vfx/sync"
