// F5054-10（SD52-012 キラ・ヤマト）：このスピリット（または合体中ブレイヴの合体先）が破壊した相手のスピリット/アルティメットの
// 行き先を、破壊時・離れる効果の解決後にトラッシュのかわりにデッキの下へ変える継続効果（globalConstraint "destroyedBySelfToDeckBottom"）の判定。
// 対象を取らない行き先変更なので効果を受けない・デッキに戻らない効果では防げず、破壊後バーストも発動しない（Q21655〜Q21657）。
import { bravesOf, globalConstraintWindowOpen, hasGlobalConstraint, hostsOf, instKind } from "../../../shared/rules"
import type { CardInstance, GameState, PlayerId } from "../type"
import { battleRoleOf } from "./battler"

// 破壊待機に入る時点で、破壊した側（destroyerPid / destroyerInstId）の発生源が
// destroyedBySelfToDeckBottom を発揮しているかを判定する。
// 相打ちで破壊した側が先に場を離れる場合でも正しく振り替えられるよう、破壊成立時に判定して waiting に控える。
export function destroyedBySelfGoesToDeckBottom(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    destroyerPid: PlayerId | undefined,
    destroyerInstId: string | undefined,
): boolean {
    if (destroyerPid === undefined || destroyerPid === ownerPid || destroyerInstId === undefined) return false
    const targetKind: "spirit" | "ultimate" = instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    return hasGlobalConstraint(state, "destroyedBySelfToDeckBottom", (effect, sourcePid, sourceInst) => {
        if (effect.constraint.type !== "destroyedBySelfToDeckBottom") return false
        if (sourcePid !== destroyerPid || !globalConstraintWindowOpen(state, effect, sourcePid)) return false
        if (!effect.constraint.targetKinds.includes(targetKind)) return false
        const hosts = sourceInst.braveCombined === true ? hostsOf(state.players[sourcePid], sourceInst) : [sourceInst]
        const matchedHost = hosts.find(
            (h) => h.instanceId === destroyerInstId || bravesOf(state.players[sourcePid], h).some((b) => b.instanceId === destroyerInstId),
        )
        if (!matchedHost) return false
        if (effect.constraint.whileBattling && battleRoleOf(state, matchedHost.instanceId) === null) return false
        return true
    })
}
