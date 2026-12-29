// 制約 blockSpiritAllCoresToTrash（BS37-X02）のブロック宣言コストの支払い。
// 宣言の続き（destroyOwnSpirit の支払い）は GameEngine 側が持つため、払い終えたらそちらへ渡す
import { blockSpiritCoreCandidates, blockSpiritCoreTolls } from "../../../shared/block"
import { battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import type { CardInstance, GameState, PlayerId } from "../type"
import { findBattler, getCard, log, suspend } from "./GameState"
import { instColors, removeCoresToTrash } from "./EffectModules"

// 制約 blockSpiritAllCoresToTrash：自分のスピリット1体のコアすべてをトラッシュに置く支払いを、発生源ごとに1回ずつ払う（from 番目から）。
// 払い終えたら destroyOwnSpirit の支払いへ。対話時は候補が2体以上ならブロックする側が選び、選択からは次の番号で戻ってくる
export function payBlockSpiritCoreTolls(state: GameState, pid: PlayerId, blockerInstanceId: string, from: number, then: () => string | null): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid } = battleSides(state)
    const tolls = blockSpiritCoreTolls(state, attackerPid, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    for (let i = from; i < tolls.length; i++) {
        const toll = tolls[i]!
        const candidates = blockSpiritCoreCandidates(state, pid, blockerInstanceId, attackerPid, toll)
        if (candidates.length === 0) break
        if (state.interactiveTargets && candidates.length > 1) {
            const coreLabel = toll.count !== undefined ? `コア${String(toll.count)}個` : "コアすべて"
            suspend(state, {
                pid,
                kind: "target",
                prompt: tolls.length > 1 ? `ブロックのコストとして${coreLabel}をトラッシュに置くスピリットを選んでください（${String(i + 1)}/${String(tolls.length)}体目）` : `ブロックのコストとして${coreLabel}をトラッシュに置くスピリットを選んでください`,
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: blockerInstanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId, spiritCoreTollIndex: i },
            })
            return null
        }
        payBlockSpiritCoreToll(state, pid, candidates[0]!, toll)
    }
    return then()
}

// コア除去はアタッカー側の効果（相手によってコアを取り除かれた扱い。Q6066・Q16810・Q16811）。帰属は toll の発生源
export function payBlockSpiritCoreToll(state: GameState, pid: PlayerId, sp: CardInstance, toll: { sourceInstanceId: string; count?: number }): void {
    const { attackerPid } = battleSides(state)
    const source = findBattler(state.players[attackerPid], toll.sourceInstanceId)
    const amount = toll.count ?? sp.cores
    const coreLabel = toll.count !== undefined ? `コア${String(toll.count)}個` : "コアすべて"
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}の${coreLabel}をトラッシュに置いた。`)
    removeCoresToTrash(state, pid, sp, amount, {
        kind: "effect",
        actorPid: attackerPid,
        sourceType: source !== undefined ? getCard(source.cardId).type : undefined,
        sourceColors: source !== undefined ? instColors(source) : undefined,
        sourceInstanceId: toll.sourceInstanceId,
        sourceCardId: source?.cardId,
        extraSourceTypes: undefined,
        scope: "area",
    })
}

