// トラッシュからカードを取り出す唯一の口（#437 R4-4。2026-11-12）。
// トラッシュで「一切の効果を受けない」カード（kind:"trashImmunity"）と、トラッシュが効果を受けない間（trashFrozen）は、
// 効果では取り出さない。以前は候補を作る場所ごとに isTrashCardProtected を呼ぶ形で、呼び忘れた経路
// （ネクサスの配置・破棄されたマジックを手元へ・takeLast・【光芒】など）が保護を素通りした。
// trashCards を直接 splice しない（smoke part906 が server/src/logic 全体を grep して落とす）
import { isTrashCardProtected } from "../../../../shared/rules"
import type { GameState, PlayerId } from "../../type"
import { getCard, log } from "../GameState"

// { effectOf, sourceCardId }＝誰のどのカードの効果で動かすか（保護を見る）。rule＝効果の対象にしない動き（《継召》のコストとして除外する・使ったマジックを場に残す）
// beforeTrash＝トラッシュに置かれる前に発揮する効果（Q6491・Q25546）。トラッシュ凍結だけは受けない
export type TrashTakeBy = "rule" | { effectOf: PlayerId; sourceCardId: string | null; beforeTrash?: true }

// 効果がトラッシュから動かせるカードか（候補を作るときに使う。選ばせてから取り出せない、を避けるため）
// effectOwnerPid で from:"opponent" のカード自身耐性（BS46-028・Q7459）も、sourceCardId で同名除外のゲーム中耐性（BS51-XX01）も判定する
export function trashTakeableByEffect(
    state: GameState,
    cardId: string,
    trashOwnerPid: PlayerId,
    effectOwnerPid: PlayerId,
    sourceCardId: string | null,
    beforeTrash?: true,
): boolean {
    return !isTrashCardProtected(cardId, state, trashOwnerPid, effectOwnerPid, sourceCardId, beforeTrash)
}

// index のカードを取り出して返す。無い・保護されていて取り出せないときは null（トラッシュはそのまま。保護のときはログを出す）
export function takeFromTrash(state: GameState, pid: PlayerId, index: number, by: TrashTakeBy): string | null {
    const trash = state.players[pid].trashCards
    const cardId = trash[index]
    if (cardId === undefined) return null
    if (by !== "rule" && !trashTakeableByEffect(state, cardId, pid, by.effectOf, by.sourceCardId, by.beforeTrash)) {
        log(state, `${getCard(cardId).name}はトラッシュで効果を受けないため、動かなかった。`)
        return null
    }
    trash.splice(index, 1)
    return cardId
}
