// アタック可否の共有判定（サーバー validateAttack・画面 fieldCard.ts・アタック代替 attackInsteadDenial で共有）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { activeConstraints } from "./constraints"
import { isImajinBrave } from "./imajin"

// 異魔神ブレイヴのスピリット状態は効果ではなくルールなので、効果打ち消しでは無効にならない（Q571）
export function instCantAttack(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return isImajinBrave(inst.cardId) || activeConstraints(board, pid, inst).some((c) => c.type === "cantAttack")
}
