// デッキ破棄を止める制約（noDeckMill）の発生源による絞り込み（F5253-23）。
// 止めるかどうか自体の判定は constraints.ts の deckMillBlockedByRule が1か所で行う
import type { CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { nexusInstances } from "./grandwalker"
import { cardHasFamily, matchesFamilyFilter } from "./keywordState"

// デッキ破棄を起こす効果の発生源（F5253-23 の exceptSource 判定用）。種別が分からない経路
// （ネクサスの配置コスト支払い・AI の見積もり等）は渡さない。その場合 exceptSource の形は止めない
// （止めるのは指定系統を持たないスピリット／アルティメットの効果だと分かっているときだけ）
export interface DeckMillSource {
    type?: CardType
    extraTypes?: CardType[]
    cardId?: string
    instanceId?: string
    ownerPid?: PlayerId
}

// F5253-23：破棄を起こした効果が「指定系統を持たない types の効果」か。
// 系統は場の個体があれば付与込み（matchesFamilyFilter）、無ければカード自体（cardHasFamily）で見る
export function millSourceMatchesExcept(
    board: Board,
    except: { types: ("spirit" | "ultimate")[]; withoutFamily: string },
    millSource: DeckMillSource | undefined,
): boolean {
    if (millSource === undefined) return false
    const types = [millSource.type, ...(millSource.extraTypes ?? [])]
    if (!types.some((t) => t !== undefined && except.types.includes(t as "spirit" | "ultimate"))) return false
    if (millSource.instanceId !== undefined) {
        for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
            const f = board.players[ownerPid].field
            const inst = [...f.spirits, ...f.ultimates, ...nexusInstances(board.players[ownerPid]), ...f.combinedBraves, ...f.magics].find(
                (i) => i.instanceId === millSource.instanceId,
            )
            if (inst !== undefined) return !matchesFamilyFilter(board, ownerPid, inst, except.withoutFamily)
        }
    }
    if (millSource.cardId !== undefined) return !cardHasFamily(board, millSource.ownerPid ?? "p1", card(millSource.cardId), except.withoutFamily)
    return false
}
