// 「『〜時』効果は発揮されない」の判定。誘発（triggers.ts）と、見出しつきの常時効果（bp.ts の heading）が同じ照合を使う
import { matchingGrandwalkers } from "./grandwalker"
import { noteCoverage } from "../coverage"
import type { CardInstance, PlayerId, TriggerEvent } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectSources, hostsOf } from "./level"
import { entryActive } from "./effectStop"
import { ownColorSymbolsMet } from "./rensa"
import { noOpponentTriggerByColor, timedContentsFor, timedContentsOn } from "./constraints"
import { isAttacking } from "./battleSides"

// 止める対象のカテゴリ。『このスピリットの召喚時』『このブレイヴの召喚時』『このアルティメットの
// 召喚時』『このネクサスの配置時』はカテゴリが違う（SEMANTICS §3.17）ので、発揮する個体の種別で照らす
export type SuppressedKind = "spirit" | "brave" | "ultimate" | "nexus"

// 指定プレイヤーの指定トリガーが「発揮されない」状態か判定する。
// ①このターン限りの抑止（ユーサネイジア＝suppressTriggerThisTurn）
// ②フィールドの発生源による継続抑止（kind:"triggerSuppression"。古代闘技場Lv2）
// ②は既定では「発生源の持ち主から見た相手」にだけ効く。affectedSide:"both" の発生源は
// 両陣営に効く（BS30-015-2「お互いの『このスピリットの召喚時』効果は発揮されない」）。
// kinds がある発生源は、発揮する個体の種別が合うときだけ止める（kind が渡されなければ止めない）。
// condition（【連鎖】）はここで ownColorSymbolsMet で見る（entryActive は広げない。#935 論点2）
export function isTriggerSuppressed(board: Board, ownerPid: PlayerId, event: TriggerEvent, kind?: SuppressedKind): boolean {
    if (timedContentsFor(board, ownerPid).some((c) => c.type === "suppressTrigger" && c.trigger === event)) return true
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        const player = board.players[sourcePid]
        for (const inst of effectSources(board, sourcePid)) {
            const host = inst.braveCombined === true ? (hostsOf(player, inst)[0] ?? inst) : inst
            const level = currentLevel(host).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "triggerSuppression") continue
                if (effect.trigger !== event) continue
                if (effect.affectedSide !== "both" && (sourcePid === "p1" ? "p2" : "p1") !== ownerPid) continue
                if (effect.kinds !== undefined && (kind === undefined || !effect.kinds.includes(kind))) continue
                if (!entryActive(board, sourcePid, inst, effect, level, host)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
                if (effect.condition && "ownColorSymbolsAtLeast" in effect.condition && !ownColorSymbolsMet(board, sourcePid, inst, effect, effect.condition.ownColorSymbolsAtLeast)) continue
                if (effect.condition && "grandwalkers" in effect.condition && matchingGrandwalkers(board, sourcePid, effect.condition.grandwalkers, host).length === 0) continue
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
    const kind = card(inst.cardId).type as SuppressedKind
    return ((printed === "onAttack" || printed === "onBattleStart") && board.battle?.attackEffectsSuppressed === true && isAttacking(board, inst.instanceId)) ||
        isTriggerSuppressed(board, owner, printed, kind) ||
        // globalConstraint "noOpponentTriggerByColor"：封じられるのは『』でカテゴライズされた効果だけで、
        // ネクサスの常在効果による reviveOnDestroy は素通りする（docs/design/CONJUNCTION.md）
        noOpponentTriggerByColor(board, owner, inst, printed) ||
        // timedEffect の suppressTrigger（1体）：この個体1体だけの一時抑止（BS14-043月光姫マーニLv2）
        timedContentsOn(board, inst).some((c) => c.type === "suppressTrigger" && c.trigger === printed)
}
