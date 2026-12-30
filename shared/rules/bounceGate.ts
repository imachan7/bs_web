// 戻すの問い合わせ：「手札に戻らない」を1か所に集める（EFFECT_GATE.md §4 の 5f）
//
// 「〜されない」は対象に取られることを防がない（10-30 の一般則）ので、戻す入口（markBounce）がここを聞く。
// 「手札に戻らない」はデッキへ戻すことを止めない（toDeck 付きの耐性だけデッキも止める）。
// 誰の効果かは解決中の効果の記録（EffectSourceContext）で見る。Board には無い一時状態なので引数で渡す（#1529）
import { entryActive } from "./effectStop"
import { cantBounceActive, hasBounceImmunity, timedPlayerRules } from "./constraints"
import { hasTimedEffectBounceImmunity } from "./immunity"
import { cardSelfCantReturnOrSwap } from "./cardSelfImmunity"
import { effectSources, currentLevel, instKind } from "./level"
import { noteCoverage } from "../coverage"
import { card } from "../cardDb"
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { pierces, type Pierce } from "./pierce"

export type BounceTo = "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "trash"

// asEffect：払えるかの判定（pay の成立判定）は効果の外で呼ばれるので、「効果による戻し」として聞く
export function bounceDenial(board: Board, ownerPid: PlayerId, target: CardInstance, to: BounceTo, asEffect = false, src?: EffectSourceContext, pierce?: Pierce): string | null {
    if (to === "burst" || to === "tegamoto" || to === "trash") return null
    const byEffect = asEffect || src !== undefined
    if (byEffect && cardSelfCantReturnOrSwap(target.cardId, "field", to === "hand" ? "hand" : "deck")) {
        return "効果で手札/デッキに戻らない"
    }
    if (pierces(pierce, null)) return null
    // B35-7（BSC35-038）：持ち主のスピリットすべての「戻らない」継続効果が無効化されている間は、
    // 持ち主側の発生源の継続分（cantBounce・immunityGrant against:"bounce"）だけを止める。
    // 破壊されない・効果を受けないは残し、すでに発揮している期間つき分（effectUnbounceable）と
    // 無効化不可の分（selfCantReturnOrSwap、上で判定済み）は止めない（Q26220）
    const bounceImmunityNegated =
        instKind(target) === "spirit" && timedPlayerRules(board, ownerPid).some((r) => r.type === "negateOwnBounceImmunityForPid")
    if (cantBounceActive(board, ownerPid, target, to === "hand" ? "hand" : "deck", byEffect, bounceImmunityNegated ? ownerPid : undefined)) {
        return to === "hand" ? "スピリットは手札に戻らない" : "効果では手札/デッキに戻らない"
    }
    if (to !== "hand" && to !== "deckTop" && to !== "deckBottom") return null
    if (!bounceImmunityNegated && src && src.pid !== ownerPid && hasBounceImmunity(board, ownerPid, target, src.type, to === "hand" ? "hand" : "deck")) {
        return to === "hand" ? "相手の効果では手札に戻らない" : "相手の効果では手札/デッキに戻らない"
    }
    if (byEffect && hasTimedEffectBounceImmunity(board, ownerPid, target, to === "hand" ? "hand" : "deck", src?.pid)) {
        return to === "hand" ? "相手の効果では手札に戻らない" : "相手の効果では手札/デッキに戻らない"
    }
    return null
}

// globalConstraint opponentBounceToDeckBottom（BS31-X04-3）：手札に戻る相手の
// スピリット/アルティメットは、戻る原因を問わずデッキの下に戻る。手札に戻る経路は
// すべてこの判定を呼ぶ。対象に取っていない効果なので、戻される側の装甲は見ない（Q5340）。
// 手札に戻らない個体・手札を増やせないときは、呼び出し側の既存判定が先に止める（Q5339・Q5341）
export function bounceRedirectToDeckBottom(board: Board, ownerPid: PlayerId, target: CardInstance): boolean {
    const type = card(target.cardId).type
    if (type !== "spirit" && type !== "ultimate") return false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (pid === ownerPid) continue
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentBounceToDeckBottom") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}
