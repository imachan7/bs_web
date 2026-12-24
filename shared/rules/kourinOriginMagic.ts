// 煌臨元カードのマジックを破棄してフラッシュ効果を発揮する効果（BS43-057-3）の候補。
// 起動ボタンの表示（activation.ts）とサーバーの解決（kourinOriginMagic.ts）が同じ一覧を見る。
// 対象が要るのにいないマジックの除外（magicTargetMissing）はサーバー側の判定なので、
// ここでは「フラッシュ効果を持つマジックカード（マジックとしても扱うスピリットカードを含む）」までを返す
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { isMagicCard } from "./magicAs"

export function kourinOriginFlashMagicCandidates(board: Board, pid: PlayerId, source: CardInstance): string[] {
    return (source.kourinOrigins ?? []).filter((id) => {
        const c = card(id)
        return isMagicCard(c, "trash", board, pid) && c.effects.some((e) => e.kind === "magic" && e.timing === "flash")
    })
}
