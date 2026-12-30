// アタック宣言時の自己コア税の検証（attackRequiresCoreToll from:"self"・attackBlockSelfCoreToVoidToll）
import type { CardInstance, GameState, PlayerId } from "../type"
import { attackSelfCoreTollCheck, instSingleCoreCantAct, selfCoreToVoidToll } from "../../../shared/rules"
import { coreRemovalAllowed } from "./coreGate"
import { instMinLevelCores } from "./GameState"
import { normalCoresOn } from "./soulCore"

// アタックする個体1体ごとの自己コア税（トラッシュ置き・ボイド置き・消滅不可・コア1不可）を検証する
function validateOneAttackSelfCoreToll(state: GameState, pid: PlayerId, inst: CardInstance): string | null {
    const selfToll = attackSelfCoreTollCheck(state, pid, inst)
    if (selfToll.blocked) {
        return "効果を受けないためコアをトラッシュに置けずアタックできません"
    }
    if (selfToll.count > 0 && (inst.cores <= selfToll.count || coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: selfToll.count, cause: "cost", actorPid: pid }) < selfToll.count)) {
        return `自分のコアが${String(selfToll.count)}個置けないためアタックできません`
    }
    const voidToll = selfCoreToVoidToll(state, pid, inst)
    if (voidToll.blocked) {
        return "効果を受けないためコアをボイドに置けずアタックできません"
    }
    const totalVoidToll = selfToll.voidCount + voidToll.count
    if (totalVoidToll > 0 && (normalCoresOn(state.players[pid], inst) < totalVoidToll || inst.cores < selfToll.count + totalVoidToll || coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: totalVoidToll, cause: "cost", actorPid: pid, soulMode: "normalOnly" }) < totalVoidToll)) {
        return `ボイドに置けるコアが${String(totalVoidToll)}個ないためアタックできません`
    }
    // 支払い後に維持コアを割って消滅する個体・コア1になり singleCoreCantAct が届く個体は宣言不可（Q23614・Q23615）
    if ((selfToll.count > 0 || selfToll.voidCount > 0) && inst.cores - selfToll.count - totalVoidToll < instMinLevelCores(inst)) {
        return "コアを置くと消滅するためアタックできません"
    }
    if ((selfToll.count > 0 || totalVoidToll > 0) && instSingleCoreCantAct(state, pid, inst, inst.cores - selfToll.count - totalVoidToll)) {
        return "コア1個しか置いていないスピリットはアタックできません"
    }
    return null
}

// 同時アタックではアタックする全個体に対して自己コア税を検証する
export function validateAttackSelfCoreToll(state: GameState, pid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): string | null {
    const err = validateOneAttackSelfCoreToll(state, pid, inst)
    if (err) return err
    for (const co of coInsts ?? []) {
        const coErr = validateOneAttackSelfCoreToll(state, pid, co)
        if (coErr) return coErr
    }
    return null
}
