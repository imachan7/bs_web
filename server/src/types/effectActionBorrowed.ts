// ほかのカードの効果を、そのカードの色・種別の効果として発揮するアクション（effectAction.ts の肥大化を抑えるため概念単位で切り出し）
import type { Runtime } from "./effectAction"
import type { LeaveCause } from "./leaveCause"

export type BorrowedEffectAction =
    // fieldEvent の leaveCause:"magic" 専用。このスピリットを消滅/破壊したマジックの同じ効果を、コストを支払わず発揮する。
    // cause は誘発を集めるときに入る（logic/leaveCause.ts）
    | { type: "repeatCauseMagicEffect"; cause?: Runtime<Extract<LeaveCause, { kind: "magic" }>> }
    // 直前に動かした（破棄した）カードが持つ『〜時』（trigger）効果1つを発揮する。Lv は見ない。
    // 場に個体はいないので、「このスピリット」を指す部分は不発になる
    | { type: "fireLastMovedTrigger"; trigger: "onAttack"; cardId?: Runtime<string> }
