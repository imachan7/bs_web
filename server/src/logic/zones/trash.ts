// トラッシュの出し入れの唯一の口（取り出し：#437 R4-4。入れ：帳簿統一）。
// 取り出し：トラッシュで「一切の効果を受けない」カード（kind:"trashImmunity"）と、トラッシュが効果を受けない間（trashFrozen）は、
// 効果では取り出さない。以前は候補を作る場所ごとに isTrashCardProtected を呼ぶ形で、呼び忘れた経路
// （ネクサスの配置・破棄されたマジックを手元へ・takeLast・【光芒】など）が保護を素通りした。
// 入れ：原則として毎回 notifyTrashGained を呼ぶ。呼ばない例外は noNotifyReason を明示する。
// trashCards を直接 splice / push しない（smoke part906・part2498 が server/src/logic 全体を grep して落とす）
import { isTrashCardProtected } from "../../../../shared/rules"
import type { GameState, PlayerId } from "../../type"
import { getCard, log } from "../GameState"

// { effectOf, sourceCardId }＝誰のどのカードの効果で動かすか（保護を見る）。rule＝効果の対象にしない動き（《継召》のコストとして除外する・使ったマジックを場に残す）
// beforeTrash＝トラッシュに置かれる前に発揮する効果（Q6491・Q25546）。トラッシュ凍結だけは受けない
export type TrashTakeBy = "rule" | { effectOf: PlayerId; sourceCardId: string | null; beforeTrash?: true }

// トラッシュに置いても「トラッシュが増えた」通知を出さない理由：
// - returnFromTrash：トラッシュから使用・解決のために一度抜いたカードを元のトラッシュへ戻すだけ
// - tempBypass：使用中マジックを「トラッシュに置かずに召喚」するための一時経由
// - afterWinner：勝敗決定後の片付け（効果は起きない）
// - defensive：通常は通らない防御経路
export type TrashNoNotifyReason = "returnFromTrash" | "tempBypass" | "afterWinner" | "defensive"

type TrashGainNotifier = (state: GameState, pid: PlayerId, cardIds: readonly string[]) => void
let trashGainNotifier: TrashGainNotifier | null = null

export function registerTrashGainNotifier(fn: TrashGainNotifier): void {
    trashGainNotifier = fn
}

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

// トラッシュにカードを入れる唯一の口。原則として毎回 notifyTrashGained を呼ぶ。
export function putToTrash(
    state: GameState,
    pid: PlayerId,
    cardIds: string | readonly string[],
    opts?: { noNotifyReason?: TrashNoNotifyReason; beforeNotify?: () => void },
): void {
    const list = typeof cardIds === "string" ? [cardIds] : cardIds
    if (list.length === 0) return
    state.players[pid].trashCards.push(...list)
    opts?.beforeNotify?.()
    if (opts?.noNotifyReason) return
    trashGainNotifier?.(state, pid, list)
}

// 盤面セットアップ・再起動専用のトラッシュ丸ごと設定
export function setTrashForSetup(state: GameState, pid: PlayerId, cardIds: readonly string[]): void {
    state.players[pid].trashCards = [...cardIds]
}
