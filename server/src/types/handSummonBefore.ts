// 手札から誘発して召喚する効果（転醒編 F52B-4・16・21／F53B-5）の、召喚前に付く処理・条件。
// カードデータ側は種類だけを書き、出来事の個体は解決時の引数（HandSummonBeforeResolved）で運ぶ。
// 「無い」ことも kind:"none" と明示し、省略時の既定値を作らない
import type { CardPick } from "./cardPick"

export type HandSummonBefore =
    | { kind: "none" }
    | { kind: "returnOpponentSpiritToDeckBottom" } // 相手のスピリット1体をデッキの下に戻し、戻せなければ召喚もできない（BS52-X05-1）
    | { kind: "eventSpiritStillOnField" } // きっかけのスピリットがまだ場にいなければ発揮できない（BS52-058-1・Q8245）
    | { kind: "notSummonedNameContainsThisTurn"; nameContains: string } // このターン、カード名に nameContains を含むスピリットを召喚していなければ（BS52-XX01〜03-1）
    | { kind: "returnAllDestroyedBravesToHand" } // 相手によって破壊された対象系統の自分のブレイヴすべてを手札に戻すことで召喚する（C13B-18・CB13-XX01）

export type HandSummonBeforeResolved =
    | { kind: "none" }
    | { kind: "returnOpponentSpiritToDeckBottom" }
    | { kind: "eventSpiritStillOnField"; ownerPid: "p1" | "p2"; instanceId: string }
    | { kind: "notSummonedNameContainsThisTurn"; nameContains: string }
    | { kind: "returnAllDestroyedBravesToHand"; ownerPid: "p1" | "p2"; family: string; event: string }
    | { kind: "returnOwnTrashToDeckBottom"; pick: CardPick; count: number; remaining?: number } // C16A-5（CB16-009）：自分のトラッシュから pick に合うカード count 枚をデッキの下に戻すことで召喚する
