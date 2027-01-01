// BS55C 転醒関連アクション：
// - F55C-10 flipBackToFront：転醒後スピリットを転醒前ネクサスへ戻す（全コアをリザーブへ・coresProtected 貫通：Q23218。転醒ではないのでカウント増減・転醒時効果なし）
// - F55C-11 flipOwnFrontSpirit：条件一致する自分の転醒前スピリット1体を裏返す（pay のコストとしても使用可）
import type { CardInstance, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ActionHandler, ActionRegistry } from "./types"
import { matchesTarget } from "../../../../shared/rules"
import { isNexusFlipBlocked } from "../../../../shared/rules/rebirthBan"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { getCard, log } from "../GameState"
import { battleRoleOf, clearAttacker, clearBlockers } from "../battler"
import { separateBravesOfFlippedNexus } from "../braveConditionGate"
import { findFieldZone, flipCard, vanishNoteOf } from "../flip"
import { pickTargets } from "../pickTargets"
import { soulCoreLeavesField } from "../soulCore"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { refreshLevelAsOverrides } from "../state/continuous"

export function flipOwnFrontSpiritCandidates(
    state: GameState,
    owner: PlayerId,
    filter: ResolvedTargetFilter,
    selfInstanceId?: string,
): CardInstance[] {
    return state.players[owner].field.spirits.filter((inst) => {
        if (!canBeTargeted(state, inst)) return false
        if (getCard(inst.cardId).face !== "front") return false
        if (isNexusFlipBlocked(state, owner, inst)) return false
        return matchesTarget(state, owner, inst, filter, selfInstanceId)
    })
}

const flipBackToFrontHandler: ActionHandler<"flipBackToFront"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (state.winner || self === null) return
    const fromZone = findFieldZone(state, owner, self)
    if (fromZone === null) return
    const backCard = getCard(self.cardId)
    if (backCard.face !== "back") return
    const frontCard = getCard(backCard.frontFace)
    const player = state.players[owner]
    const f = player.field

    let toZone: CardInstance[]
    if (frontCard.type === "nexus") {
        toZone = frontCard.nexusKind === "grandwalker" ? f.grandwalkers : frontCard.nexusKind === "creationStone" ? f.creationStones : f.nexuses
    } else if (frontCard.type === "spirit") {
        toZone = f.spirits
    } else if (frontCard.type === "ultimate") {
        toZone = f.ultimates
    } else {
        throw new Error(`flipBackToFront: 未対応の表のカード種別 ${frontCard.cardId} (${frontCard.type})`)
    }

    // Q23218：「コアは取り除けない」効果を受けていても、置かれているコアすべてをリザーブに置いて転醒前ネクサスに戻す
    let soulToReserve = false
    if (action.cores === "allToReserve") {
        soulCoreLeavesField(player, self, "reserve", () => {
            soulToReserve = true
        })
        if (self.cores > 0) {
            player.reserve += self.cores
            self.cores = 0
        }
    }

    self.cardId = frontCard.cardId
    if (fromZone !== toZone) {
        const idx = fromZone.indexOf(self)
        if (idx !== -1) fromZone.splice(idx, 1)
        toZone.push(self)
    }

    log(state, `${player.name}の${backCard.name}は${frontCard.name}に戻った。`)

    if (frontCard.type === "nexus") {
        if (state.battle) {
            const role = battleRoleOf(state, self.instanceId)
            if (role === "attacker" || role === "coAttacker") clearAttacker(state.battle, self.instanceId)
            else if (role === "blocker" || role === "coBlocker") clearBlockers(state.battle)
        }
        separateBravesOfFlippedNexus(state, owner, self)
    }

    refreshLevelAsOverrides(state)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
}

const flipOwnFrontSpiritHandler: ActionHandler<"flipOwnFrontSpirit"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (state.winner) return
    const candidates = flipOwnFrontSpiritCandidates(state, owner, action.filter, self?.instanceId)
    if (candidates.length === 0) return

    let chosenId: string | undefined
    if (state.interactiveTargets) {
        const picked = pickTargets(ctx, action, {
            candidates: candidates.map((c) => c.instanceId),
            count: 1,
            upTo: false,
            prompt: `裏返すスピリットを選んでください${vanishNoteOf(state, owner, candidates)}`,
            verb: "裏返す",
        })
        if (picked === null) return
        chosenId = picked[0]
    } else {
        chosenId = candidates[0]?.instanceId
    }
    if (chosenId === undefined) return

    const target = state.players[owner].field.spirits.find((c) => c.instanceId === chosenId)
    if (!target) return
    flipCard(state, owner, target, { kind: "effect" })
}

const handlers: Pick<ActionRegistry, "flipBackToFront" | "flipOwnFrontSpirit"> = {
    flipBackToFront: flipBackToFrontHandler,
    flipOwnFrontSpirit: flipOwnFrontSpiritHandler,
}

export default handlers
