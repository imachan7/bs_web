// ほかのカードの効果を、そのカード（または発生源自身）の効果として発揮するアクション（effectAction.ts の肥大化を抑えるため概念単位で切り出し）
import type { CardPick } from "./cardPick"
import type { EffectAction, Runtime } from "./effectAction"
import type { TargetFilter } from "./targetFilter"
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
    // C15B-10（CB15-064 仮面ライダーサウザー）：相手のスピリット/ブレイヴ1つの『このスピリット/ブレイヴの召喚時』効果1つをこのスピリットの効果として発揮し、バースト召喚時はその対象を破壊する
    | {
          type: "borrowOpponentSummonEffect"
          optional?: true
          destroyIfBurstSummoned?: true
          confirmed?: Runtime<true>
          burstSummoned?: Runtime<boolean>
          borrowInstanceId?: Runtime<string>
      }
    // C15B-14（CB15-074 サバイブ）：自分の条件一致スピリット1体を手札に戻すことで、手札にある「戻したスピリットの正規化カード名」と summonAlsoIncludes の両方をカード名に含むスピリット1枚を無償召喚する（Q26348〜Q26351）
    | {
          type: "returnSpiritAndSummonByName"
          returnFilter: TargetFilter
          summonAlsoIncludes: string
          optional?: true
          confirmed?: Runtime<true>
      }
    // C15B-15（CB15-079 ストライクウィザード）：条件に合う自分のスピリット（合体ブレイヴ含む）の色の中から1色を指定し、このマジックの色をその1色のみとして扱って then を解決する（Q26355・Q26356）
    | {
          type: "withChosenSpiritColor"
          filter: TargetFilter
          then: EffectAction
      }
