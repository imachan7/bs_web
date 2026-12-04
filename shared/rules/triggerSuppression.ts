// 「『〜時』効果は発揮されない」の判定。誘発（triggers.ts）と、見出しつきの常時効果（bp.ts の heading）が同じ照合を使う
import { noteCoverage } from "../coverage"
import type { CardInstance, PlayerId, TriggerEvent } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { battlers, currentLevel } from "./level"
import { entryActive } from "./effectStop"
import { noOpponentTriggerByColor, timedContentsFor, timedContentsOn } from "./constraints"

// 指定プレイヤーのスピリットの指定トリガーが「発揮されない」状態か判定する。
// ①このターン限りの抑止（ユーサネイジア＝suppressTriggerThisTurn）
// ②フィールドの発生源による継続抑止（kind:"triggerSuppression"。古代闘技場Lv2）
// ②は「発生源の持ち主から見た相手」のスピリットに効くため、ownerPid が発生源の持ち主の相手であるものを探す
export function isTriggerSuppressed(board: Board, ownerPid: PlayerId, event: TriggerEvent): boolean {
    if (timedContentsFor(board, ownerPid).some((c) => c.type === "suppressTrigger" && c.trigger === event)) return true
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        if ((sourcePid === "p1" ? "p2" : "p1") !== ownerPid) continue
        const player = board.players[sourcePid]
        for (const inst of [...battlers(player), ...player.field.nexuses]) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "triggerSuppression") continue
                if (effect.trigger !== event) continue
                if (!entryActive(board, sourcePid, inst, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
                noteCoverage(effect, "triggerSuppression")
                return true
            }
        }
    }
    return false
}

// inst の、印刷された見出し（printed）の効果が止められているか
export function triggerStopped(board: Board, owner: PlayerId, inst: CardInstance, printed: TriggerEvent): boolean {
    // BS20-072 Lv2（attackEffectsToll）でコアを置かなかったアタッカー：このバトルの間、『アタック時』『バトル時』効果すべて
    // （合体中のブレイヴの『合体アタック時』も含む）。ブロッカーの『バトル時』は対象外
    return ((printed === "onAttack" || printed === "onBattleStart") && board.battle?.attackEffectsSuppressed === true && inst.instanceId === board.battle.attackerInstanceId) ||
        isTriggerSuppressed(board, owner, printed) ||
        // globalConstraint "noOpponentTriggerByColor"：封じられるのは『』でカテゴライズされた効果だけで、
        // ネクサスの常在効果による reviveOnDestroy は素通りする（docs/design/CONJUNCTION.md）
        noOpponentTriggerByColor(board, owner, inst, printed) ||
        // timedEffect の suppressTrigger（1体）：この個体1体だけの一時抑止（BS14-043月光姫マーニLv2）
        timedContentsOn(board, inst).some((c) => c.type === "suppressTrigger" && c.trigger === printed)
}
