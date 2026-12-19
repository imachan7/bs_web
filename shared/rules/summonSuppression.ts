// BS36-041 ジャックオーランタン：「このスピリットカードが召喚されるとき、相手のスピリットすべては効果すべてを失う」
// （Q5913・2026-12-20 ユーザー確定）。
// 召喚宣言から召喚完了までの間だけ、相手のスピリット（合体スピリットのブレイヴ含む）が持つ
// 召喚コスト増加・軽減不可・通行料・召喚時効果封じ・疲労召喚付与を止める。
// 召喚自体の禁止（宣言できるかの判定）・ネクサス・アルティメット・召喚完了後の誘発は止めない
import { noteCoverage } from "../coverage"
import type { CardData, CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { hostsOf } from "./level"

export function suppressesOpponentSpiritsDuringSummon(cardData: CardData): boolean {
    const effect = cardData.effects.find((e) => e.kind === "suppressOpponentSpiritsDuringSummon")
    if (!effect) return false
    noteCoverage(effect, "suppressOpponentSpiritsDuringSummon")
    return true
}

// summonerPid が cardData を召喚する手続き中、sourceOwnerPid の source が効果を失う相手スピリットか
export function isOpponentSpiritSuppressedDuringSummon(
    board: Board,
    summonerPid: PlayerId,
    cardData: CardData,
    sourceOwnerPid: PlayerId,
    source: CardInstance,
): boolean {
    if (sourceOwnerPid === summonerPid) return false
    if (!suppressesOpponentSpiritsDuringSummon(cardData)) return false
    const oppField = board.players[sourceOwnerPid].field
    if (oppField.spirits.includes(source)) return true
    if (oppField.combinedBraves.includes(source)) {
        const hosts = hostsOf(board.players[sourceOwnerPid], source)
        return hosts.length > 0 && hosts.every((h) => oppField.spirits.includes(h))
    }
    return false
}
