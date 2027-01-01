// effectGrant（貸す・付与する効果）が、いま特定の個体に届いているか。
// 誘発の借用（triggers.ts）と、見出しつきの常時効果の借用（bp.ts の eachBpAura）が同じ判定を通る
import type { CardInstance, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { currentLevel, instColors, instHasColor, instIsCombined, isVirtualSource } from "./level"
import { card } from "../cardDb"
import { checkAuraCondition } from "./bp"
import { entryActive } from "./effectStop"
import { matchesFamilyFilter, spiritHasKeyword } from "./keywordState"
import { continuousEffectReaches } from "./resistance"
import { isGrandwalkerHost } from "./sagaBrave"
import { cardNameContains, matchesTarget } from "./targetFilter"
import { isTenshin } from "./tenshin"

type Grant = Extract<EffectDef, { kind: "effectGrant" }>

// granted.condition（発火したイベントの相手を見る条件）は含まない。誘発の側だけが見る
export function grantReaches(board: Board, owner: PlayerId, source: CardInstance, effect: Grant, target: CardInstance): boolean {
    if (effect.lentOnly && !isVirtualSource(source)) return false
    if (!entryActive(board, owner, source, effect, currentLevel(source).level)) return false
    if (effect.condition !== undefined && !checkAuraCondition(board, owner, effect.condition, source)) return false
    // 【転神】していない創界神ネクサスはスピリットとして扱わないので、スピリット向けの効果付与は届かない（SD48-004・Q17046）
    if (isGrandwalkerHost(board.players[owner], target) && !isTenshin(target)) return false
    const isIncludedSelf = effect.includeSelf === true && source.instanceId === target.instanceId
    if (!isIncludedSelf) {
        if (effect.nameIncludes && !cardNameContains(target, effect.nameIncludes)) return false
        if (effect.colorFilter && !instHasColor(target, effect.colorFilter)) return false
        if (effect.familyFilter && !matchesFamilyFilter(board, owner, target, effect.familyFilter)) return false
        if (effect.keywordFilter && !spiritHasKeyword(board, owner, target, effect.keywordFilter)) return false
        if (effect.filter && !matchesTarget(board, owner, target, effect.filter, source.instanceId)) return false
    }
    if (effect.phaseTurn) {
        if (board.phase !== effect.phaseTurn.phase) return false
        if (effect.phaseTurn.turn === "own" && owner !== board.turnPlayer) return false
        if (effect.phaseTurn.turn === "opponent" && owner === board.turnPlayer) return false
    }
    if (!continuousEffectReaches(board, owner, target, { pid: owner, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) return false
    return true
}
