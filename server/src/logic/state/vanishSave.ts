// kind:"vanishSaveByPay"（BS24-038）：系統：「武装」を持つ自分のスピリットが、相手のアルティメット以外の効果で
// 消滅するとき、リザーブのコアを好きなだけそのスピリットに置くことで回復状態でフィールドに残る。
// 判定は coreRemoval.ts の取り除く瞬間（消滅が決まる直前）。対話の確認は removeCores アクション
// （actions/removeCores.ts の vanishPayFor）が取り除く前に出し、答えは action.vanishPayAnswers で運ぶ
import { entryActive } from "../../../../shared/rules/effectStop"
import { effectSources, matchesTarget } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardInstance, CardType, EffectDef, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import { currentLevel, getCard, log, instMinLevelCores, noteMissedPayAsk } from "../GameState"

type VanishSaveEffect = Extract<EffectDef, { kind: "vanishSaveByPay" }>

function findVanishSaveEffect(state: GameState, ownerPid: PlayerId, inst: CardInstance): VanishSaveEffect | null {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "vanishSaveByPay") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (!matchesTarget(state, ownerPid, inst, effect.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
            return effect
        }
    }
    return null
}

// この個体へのこの除去に vanishSaveByPay が効くか（エントリが有効で、相手のアルティメット以外の効果で、
// この除去で維持コアを割り、リザーブのコアで救える）。removeCores アクションの確認と取り除く瞬間の両方で使う
export function vanishSaveApplicable(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    desired: number,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
): boolean {
    if (actorPid === undefined || actorPid === ownerPid) return false
    if (srcType === undefined || srcType === "ultimate") return false
    if (findVanishSaveEffect(state, ownerPid, inst) === null) return false
    if (desired <= inst.cores - instMinLevelCores(inst)) return false
    // 残るには維持コアまでの不足分をリザーブから置ける必要がある
    return state.players[ownerPid].reserve >= instMinLevelCores(inst) - (inst.cores - desired)
}

// 消滅の直前（coreRemoval.ts の wouldDeplete の地点）で呼ぶ。true＝コアを置いて回復状態で残る（消滅しない）
export function vanishSaveFor(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
    answer: number | undefined,
): boolean {
    if (actorPid === undefined || actorPid === ownerPid) return false
    if (srcType === undefined || srcType === "ultimate") return false
    const effect = findVanishSaveEffect(state, ownerPid, inst)
    if (effect === null) return false
    const player = state.players[ownerPid]
    const deficit = instMinLevelCores(inst) - inst.cores // wouldDeplete の地点なので1以上
    if (player.reserve < deficit) return false
    if (state.interactiveTargets) {
        if (answer === undefined) {
            noteMissedPayAsk(`${getCard(inst.cardId).name}：相手のコア除去（vanishSaveByPay）が置く確認を通らず適用された`)
            return false
        }
        // 0＝消滅。不足分に満たない数でも維持コアに届かないので消滅
        if (answer < deficit) return false
        placeAndRemain(state, ownerPid, inst, effect, Math.min(answer, player.reserve))
        return true
    }
    // 非対話（テスト・自動解決）は置けるなら不足分だけ置いて残す
    placeAndRemain(state, ownerPid, inst, effect, deficit)
    return true
}

function placeAndRemain(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: VanishSaveEffect, n: number): void {
    const player = state.players[ownerPid]
    player.reserve -= n
    inst.cores += n
    inst.isRested = false
    noteCoverage(effect, "vanishSaveByPay")
    log(state, `${player.name}は${getCard(inst.cardId).name}にリザーブのコア${n}個を置き、回復状態でフィールドに残った。`)
}
