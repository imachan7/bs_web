// kind:"coreFloorByPay"（BS24-022）：発生源自身のコアが相手の効果で取り除かれ、その除去でLv1コストを下回るとき、
// 持ち主がコスト（手札のアルティメットカード1枚を見せる等）を払ってコアの数をLv1コストで止められる。
// 対話の確認は removeCores アクション（actions/removeCores.ts の floorPayFor）が取り除く前に出し、
// ここは取り除く瞬間（removal.ts の removeCores 系）に1回の除去につき1回だけ床を張る
import { entryActive } from "../../../../shared/rules/effectStop"
import type { CardInstance, CardType, EffectDef, GameState, PlayerId } from "../../type"
import { currentLevel, getCard, log, instMinLevelCores, noteMissedPayAsk } from "../GameState"
import { canPayResolve } from "../actions/pay"
import { resolveAction } from "../EffectModules"
import { recordMoved } from "../record"
import { noteCoverage } from "../../../../shared/coverage"

type FloorPayEffect = Extract<EffectDef, { kind: "coreFloorByPay" }>

function findFloorPayEffect(state: GameState, ownerPid: PlayerId, inst: CardInstance): FloorPayEffect | null {
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "coreFloorByPay") continue
        if (!entryActive(state, ownerPid, inst, effect, currentLevel(inst).level)) continue
        return effect
    }
    return null
}

// この個体へのこの除去に coreFloorByPay が効くか（エントリが有効で、払えて、この除去でLv1コストを下回る）。
// removeCores アクションの確認（actions/removeCores.ts の floorPayFor）と取り除く瞬間の両方で使う
export function coreFloorPayApplicable(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    desired: number,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
): boolean {
    if (actorPid === undefined || actorPid === ownerPid) return false
    const effect = findFloorPayEffect(state, ownerPid, inst)
    if (effect === null) return false
    if (desired <= inst.cores - instMinLevelCores(inst)) return false
    return canPayResolve(state, ownerPid, inst, effect.cost, undefined, srcType)
}

// 見せるコストの支払い（手札の1枚を見せる。移さず lastMoved に載せる）。revealHandCard ハンドラと同じ中身
export function revealFloorPayCard(state: GameState, pid: PlayerId, cardId: string): void {
    const player = state.players[pid]
    const i = player.hand.indexOf(cardId)
    if (i < 0) return
    log(state, `${player.name}は手札の${getCard(cardId).name}を相手に見せた。`)
    recordMoved(state, [cardId])
}

// 床の値（Lv1コスト）を返す。対話の確認（removeCores アクション）を通った答えは answer で受け取る。
// 非対話は今どおり払えるならここで払う。対話で answer が true のときはアクション側で支払い済みなので床だけ張る。
// 対話で answer が true でなければ床を張らない（undefined＝確認を出せる地点を通らない直接呼び出しの経路。聞けなかったことを記録する）
export function coreFloorPayFor(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    desired: number,
    actorPid: PlayerId | undefined,
    srcType: CardType | undefined,
    answer: boolean | undefined,
): number {
    if (actorPid === undefined || actorPid === ownerPid) return 0
    const effect = findFloorPayEffect(state, ownerPid, inst)
    if (effect === null) return 0
    const floor = instMinLevelCores(inst)
    if (desired <= inst.cores - floor) return 0
    if (!canPayResolve(state, ownerPid, inst, effect.cost, undefined, srcType)) return 0
    if (state.interactiveTargets) {
        if (answer !== true) {
            if (answer === undefined) {
                noteMissedPayAsk(`${getCard(inst.cardId).name}：相手のコア除去（coreFloorByPay）が払う確認を通らず適用された`)
            }
            return 0
        }
        noteCoverage(effect, "coreFloorByPay")
        log(state, `${getCard(inst.cardId).name}のコアの数はLv1コストより少なくならなかった。`)
        return floor
    }
    resolveAction(state, ownerPid, inst, effect.cost, undefined, undefined, srcType)
    noteCoverage(effect, "coreFloorByPay")
    log(state, `${getCard(inst.cardId).name}：コストを支払い、コアの数はLv1コストより少なくならなかった。`)
    return floor
}
