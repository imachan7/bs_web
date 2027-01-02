// ほかのカードの効果を、そのカード（または発生源自身）の効果として発揮するアクション（effectAction.ts の肥大化を抑えるため概念単位で切り出し）
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"
import type { LeaveCause } from "./leaveCause"

export type BorrowedEffectAction =
    // C16A-9（CB16-020-3）：発生源自身の『このスピリットの召喚時』効果を発揮する（Lv・条件は今の状態で判定）
    | { type: "fireOwnSummonTrigger" }
    // fieldEvent の leaveCause:"magic" 専用。このスピリットを消滅/破壊したマジックの同じ効果を、コストを支払わず発揮する。
    // cause は誘発を集めるときに入る（logic/leaveCause.ts）
    | { type: "repeatCauseMagicEffect"; cause?: Runtime<Extract<LeaveCause, { kind: "magic" }>> }
    // 直前に動かした（破棄・破壊した）カードや手元のカードが持つ『〜時』（trigger）効果1つを発揮する。Lv は見ない。
    // asSelf:true のときは発生源（このスピリット/このカード）自身の効果として発揮する（FCB08-14：CB08-051/053/070/X06）
    | {
          type: "fireLastMovedTrigger"
          trigger: "onAttack" | "onSummon" | ("onAttack" | "onSummon")[]
          source?: "lastMoved" | "lastDestroyed" | "tegamoto" | "trash" | "ownField" | "opponentTrash"
          pick?: CardPick
          asSelf?: true
          includeCompoundTriggers?: true
          allowFlashAttack?: true
          optional?: true
          cardId?: Runtime<string>
      }
