// blockCost spiritCoreToVoid（BS43-X02）／spiritCoreToTrash（CB02-018・019）のブロック宣言コストの支払い。
// 宣言の続き（destroyOwnSpirit の支払い）は GameEngine 側が持つため、払い終えたらそちらへ渡す
import { blockSpiritCoreMoveCandidates, blockSpiritCoreMoveTolls, type SpiritCoreMoveToll } from "../../../shared/block"
import { battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { removeCoresToTrash, removeCoresToVoid } from "./EffectModules"

// 自分のスピリットのコアを、合わせて必要な個数だけボイドかトラッシュに置く（1個ずつ from 番目から）。
// 払い終えたら destroyOwnSpirit の支払いへ。対話時は候補が2体以上ならブロックする側が選び、選択からは次の番号で戻ってくる
export function payBlockSpiritCoreMoveTolls(state: GameState, pid: PlayerId, blockerInstanceId: string, from: number, then: () => string | null): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid } = battleSides(state)
    const tolls = blockSpiritCoreMoveTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    for (let i = from; i < tolls.length; i++) {
        const toll = tolls[i]!
        const place = toll.to === "void" ? "ボイド" : "トラッシュ"
        const candidates = blockSpiritCoreMoveCandidates(state, pid, blockerInstanceId, toll)
        if (candidates.length === 0) break
        if (state.interactiveTargets && candidates.length > 1) {
            suspend(state, {
                pid,
                kind: "target",
                prompt: `ブロックのコストとして${place}に置くコアのスピリットを選んでください${tolls.length > 1 ? `（${String(i + 1)}/${String(tolls.length)}個目）` : ""}`,
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: blockerInstanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId, spiritCoreMoveTollIndex: i },
            })
            return null
        }
        payBlockSpiritCoreMoveToll(state, pid, candidates[0]!, toll)
    }
    return then()
}

// コア除去はアタッカー側の効果（相手によって置かれた扱い。Q7030・Q7031・Q12917・Q12918）。帰属は rec の発生源
export function payBlockSpiritCoreMoveToll(state: GameState, pid: PlayerId, sp: CardInstance, toll: SpiritCoreMoveToll): void {
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}のコア1個を${toll.to === "void" ? "ボイド" : "トラッシュ"}に置いた。`)
    const { rec } = toll
    const remove = toll.to === "void" ? removeCoresToVoid : removeCoresToTrash
    remove(state, pid, sp, 1, {
        kind: "effect",
        actorPid: rec.ownerPid,
        sourceType: rec.sourceType,
        sourceColors: rec.sourceColors,
        sourceInstanceId: rec.sourceInstanceId,
        sourceCardId: rec.sourceCardId,
        extraSourceTypes: undefined,
        scope: "area",
    })
}
