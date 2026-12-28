// 破壊／消滅の原因になった相手の個体・マジック（待機の控え WaitingState.leaveCause。CB01-008）
export type MagicSlot = "burst" | "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"

export type LeaveCause =
    | { kind: "battler"; instanceId: string } // 合体スピリットのブレイヴの効果が原因なら、その合体スピリット
    | { kind: "magic"; cardId: string; slot: MagicSlot } // カードがどこへ動いていてもよいので cardId で持つ
