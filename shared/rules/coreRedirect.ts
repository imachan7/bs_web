// 相手のリザーブに置かれるコアの行き先をトラッシュに変える効果
import { noteCoverage } from "../coverage"
import type { CardInstance, CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { matchesFamilyFilter } from "./keywordState"
import { bravesOf, currentLevel, effectSourcesWithTrash } from "./level"
import { entryActive } from "./effectStop"
import { timedRecordsFor } from "./constraints"
import { cardNameIs } from "./targetFilter"
import { checkAuraCondition } from "./bp"

// globalConstraint "coresToOpponentReserveGoToTrash"（BS12-X02魔羯邪神シュタイン・ボルグLv2-3）:
// 「スピリット/ブレイヴ/マジックの効果で相手のリザーブに置かれるコアすべては相手のトラッシュに置かれる」。
// targetPid は「コアが向かうプレイヤー」。targetPid から見て発生源が「相手」である側だけを見る（両陣営の発生源が効く＝主語なし）。
// sourceType（コア移動を引き起こした効果の種別）がspirit/brave/magicのいずれでもなければ判定するまでもなく false
// （ネクサスの効果・undefined＝バトル敗北や場を離れるとき等のルール処理は対象外）
export function coresToOpponentReserveGoToTrash(
    board: Board,
    targetPid: PlayerId,
    sourceType: CardType | undefined,
    source?: { pid?: PlayerId; inst?: CardInstance | null; cardId?: string; instanceId?: string; effectDefId?: string },
): boolean {
    if (sourceType !== "spirit" && sourceType !== "brave" && sourceType !== "magic") return false
    for (const r of timedRecordsFor(board, targetPid)) {
        if (source?.pid !== undefined && r.ownerPid !== source.pid) continue
        for (const c of r.content) {
            if (c.type !== "sourceEffectCoresToTrash") continue
            const sourceId = source?.instanceId ?? source?.inst?.instanceId
            if (c.sourceInstanceId !== undefined && sourceId !== c.sourceInstanceId) continue
            if (c.sourceEffectId !== undefined && source?.effectDefId !== c.sourceEffectId) continue
            if (c.sourceInstanceId !== undefined || c.sourceEffectId !== undefined) return true
        }
    }
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        if (owner === targetPid) continue
        for (const inst of effectSourcesWithTrash(board, owner, "globalConstraint:coresToOpponentReserveGoToTrash")) {
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "coresToOpponentReserveGoToTrash") continue
                if (!entryActive(board, owner, inst, effect, currentLevel(inst).level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === owner)) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, owner, effect.condition, inst, card(inst.cardId).type, { keyword: effect.keyword })) continue
                const src = effect.constraint.source
                if (src === "self") {
                    // 合体しているブレイヴの効果も「このスピリットの効果」（合体スピリットは1体）
                    const ids = [inst, ...bravesOf(board.players[owner], inst)].map((x) => x.instanceId)
                    const sourceId = source?.instanceId ?? source?.inst?.instanceId
                    if (sourceId === undefined || !ids.includes(sourceId)) continue
                } else if (src !== undefined && "cardName" in src) {
                    if (src.side === "own" && source?.pid !== owner) continue
                    if (source?.inst !== undefined && source.inst !== null) {
                        if (!cardNameIs(source.inst, src.cardName)) continue
                    } else if (source?.cardId !== undefined) {
                        if (card(source.cardId).name !== src.cardName) continue
                    } else {
                        continue
                    }
                } else if (src !== undefined) {
                    if (src.side === "own" && source?.pid !== owner) continue
                    if (sourceType !== src.type) continue
                    if (source?.inst !== undefined && source.inst !== null) {
                        if (!matchesFamilyFilter(board, owner, source.inst, src.family)) continue
                    } else if (source?.cardId !== undefined) {
                        if (!card(source.cardId).family.includes(src.family)) continue
                    } else {
                        continue
                    }
                }
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}
