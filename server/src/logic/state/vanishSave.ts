// kind:"vanishSaveByPay"（BS24-038）：系統：「武装」を持つ自分のスピリットが、相手のアルティメット以外の効果で
// 消滅するとき、リザーブのコアを好きなだけそのスピリットに置くことで回復状態でフィールドに残る。
// payLifeOne は自分のライフのコア1個を置く形で、相手のアルティメットの効果にも使える（BS26-070）。
// 判定は coreRemoval.ts の取り除く瞬間（消滅が決まる直前）。対話の確認は removeCores アクション
// （actions/removeCores.ts の vanishPayFor）が取り除く前に出し、答えは action.vanishPayAnswers で運ぶ
import { entryActive } from "../../../../shared/rules/effectStop"
import { effectSources, matchesTarget } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardInstance, CardType, EffectDef, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import { currentLevel, getCard, log, instMinLevelCores, noteMissedPayAsk } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { takeLifeCores } from "../lifeCores"
import { moveSoulCore, normalReserveOf, soulCoreInReserve } from "../soulCore"

type VanishSaveEffect = Extract<EffectDef, { kind: "vanishSaveByPay" }>

// deficit＝維持コアまでの不足分。払える効果だけを返す（リザーブは不足分以上、ライフは1個で足りるとき）
function findVanishSaveEffect(state: GameState, ownerPid: PlayerId, inst: CardInstance, srcType: CardType, deficit: number): VanishSaveEffect | null {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "vanishSaveByPay") continue
            if (srcType === "ultimate" && effect.payLifeOne !== true) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (!matchesTarget(state, ownerPid, inst, effect.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
            const payable = effect.payLifeOne === true ? deficit <= 1 && state.players[ownerPid].life > 0 && canPayLife(state, lifeCostQuery(ownerPid, 1, inst)) : state.players[ownerPid].reserve >= deficit // [ソウルコア]もスピリットに置けるコア（行けないのはボイドとライフだけ）
            if (payable) return effect
        }
    }
    return null
}

// この個体へのこの除去に効く vanishSaveByPay（この除去で維持コアを割り、払えるもの）。removeCores アクションの確認に使う
export function vanishSaveApplicable(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    desired: number,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
): VanishSaveEffect | null {
    if (actorPid === undefined || actorPid === ownerPid || srcType === undefined) return null
    const deficit = instMinLevelCores(inst) - (inst.cores - desired)
    return deficit <= 0 ? null : findVanishSaveEffect(state, ownerPid, inst, srcType, deficit)
}

export type VanishPayAnswer = number | { count: number; soulFromLife?: boolean }

// 消滅の直前（coreRemoval.ts の wouldDeplete の地点）で呼ぶ。true＝コアを置いて回復状態で残る（消滅しない）
export function vanishSaveFor(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
    answer: VanishPayAnswer | undefined,
): boolean {
    if (actorPid === undefined || actorPid === ownerPid || srcType === undefined) return false
    const deficit = instMinLevelCores(inst) - inst.cores // wouldDeplete の地点なので1以上
    const effect = findVanishSaveEffect(state, ownerPid, inst, srcType, deficit)
    if (effect === null) return false
    if (state.interactiveTargets) {
        if (answer === undefined) {
            noteMissedPayAsk(`${getCard(inst.cardId).name}：相手のコア除去（vanishSaveByPay）が置く確認を通らず適用された`)
            return false
        }
        const count = typeof answer === "number" ? answer : answer.count
        const soulFromLife = typeof answer === "object" && answer.soulFromLife === true
        // 0＝消滅。不足分に満たない数でも維持コアに届かないので消滅
        if (count < deficit) return false
        placeAndRemain(state, ownerPid, inst, effect, effect.payLifeOne === true ? 1 : Math.min(count, state.players[ownerPid].reserve), soulFromLife)
        return true
    }
    // 非対話（テスト・自動解決）は置けるなら不足分だけ置いて残す
    placeAndRemain(state, ownerPid, inst, effect, deficit, false)
    return true
}

function placeAndRemain(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: VanishSaveEffect, n: number, soulFromLife: boolean): void {
    const player = state.players[ownerPid]
    const life = effect.payLifeOne === true
    const taken = life ? takeLifeCores(state, ownerPid, n, "instance", { toInstanceId: inst.instanceId, ...(soulFromLife ? { soulFromLife: true } : {}) }).taken : n
    if (life) {
        inst.cores += taken
    } else {
        // 通常コアを先に置き、足りない分だけ[ソウルコア]をそのスピリットへ（数値だけ引くと所在が残り、後の移動でリザーブが負になる #2399）
        const normal = Math.min(n, normalReserveOf(player))
        player.reserve -= normal
        inst.cores += normal
        if (n > normal && soulCoreInReserve(player)) moveSoulCore(player, { zone: "instance", instanceId: inst.instanceId })
    }
    inst.isRested = false
    noteCoverage(effect, "vanishSaveByPay")
    log(state, `${player.name}は${getCard(inst.cardId).name}に${life ? "ライフ" : "リザーブ"}のコア${taken}個を置き、回復状態でフィールドに残った。`)
    if (!life) return
    recordLifeLoss(state, ownerPid, taken, inst, "cost")
    if (settleLifeZero(state, ownerPid) !== "lost") fireLifeLostTriggers(state, ownerPid, { lifeReduced: taken, lifeLossCause: { pid: ownerPid, kind: "cost", sourceInst: inst } }, "ownFirst")
}
