// 場を離れる手順のうち、スピリット・アルティメットの置き場から抜く所。呼び出し側ごとに違う「その後」（行き先・合体していたブレイヴの扱い）は呼び出し側に残す
import type { CardInstance, GameState, PlayerId } from "../type"
import { soulCoreLeavesField, soulCoreOnInstance } from "./soulCore"
import { trashUnderCards } from "./zones/underCards"
import { separateStackedBunshin } from "./keywords/bunshin"
import { takeOverBattle } from "./battleResolve"

// 場にいなければ false（何も動かさない）
export function removeFromField(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    const f = state.players[pid].field
    for (const zone of [f.spirits, f.ultimates]) {
        const i = zone.findIndex((x) => x.instanceId === inst.instanceId)
        if (i === -1) continue
        zone.splice(i, 1)
        delete inst.deckSideCores // デッキの横のコアはボイドに戻る（Q12885）
        // 分身の上に分身を重ねている個体が場を離れたとき、重ねた分身は疲労状態で分離する（BS25-023）。
        // 分離した分身が待機に入っていなければ、離れた個体のバトルを引き継ぐ（Q4774）
        const separated = separateStackedBunshin(state, pid, inst)
        if (separated !== null && separated.waiting === undefined && zone.includes(separated)) takeOverBattle(state, pid, inst.instanceId, separated)
        return true
    }
    return false
}

// 抜く → 下のカードを破棄 → [ソウルコア]退避 → 乗っていたコアをリザーブ（coreDest:"trash" ならトラッシュ、オブジェクトなら trashCount 個をトラッシュ・残りをリザーブ）へ。この順は既存の各所と同じ。
// trashUnder=false は下のカードを破棄しない呼び出し（破壊待機の発生源を手札・デッキへ戻す経路など。従来から破棄していない）。
// onSoulToReserve は[ソウルコア]がリザーブへ移ったことを呼び出し側へ運ぶ必須コールバック（渡し忘れを型で止める。CB09-037-1）
export function leaveField(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    onSoulToReserve: () => void,
    trashUnder = true,
    coreDest: "reserve" | "trash" | { trashCount: number; soulToTrash: boolean } = "reserve",
): boolean {
    if (!removeFromField(state, pid, inst)) return false
    const player = state.players[pid]
    if (trashUnder) trashUnderCards(state, pid, inst)
    if (typeof coreDest === "object") {
        const toTrash = Math.min(inst.cores, Math.max(0, coreDest.trashCount))
        const toReserve = inst.cores - toTrash
        const soulDest: "reserve" | "trash" = coreDest.soulToTrash && toTrash > 0 ? "trash" : "reserve"
        const hadSoul = soulCoreOnInstance(player, inst.instanceId)
        soulCoreLeavesField(player, inst, soulDest, onSoulToReserve)
        player.trashCores += toTrash - (hadSoul && soulDest === "trash" ? 1 : 0)
        player.reserve += toReserve - (hadSoul && soulDest === "reserve" ? 1 : 0)
        return true
    }
    soulCoreLeavesField(player, inst, coreDest, onSoulToReserve)
    if (coreDest === "trash") player.trashCores += inst.cores
    else player.reserve += inst.cores
    return true
}
