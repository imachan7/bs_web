// BS55C 転醒関連アクション：
// - F55C-10 flipBackToFront：転醒後スピリットを転醒前ネクサスへ戻す（全コアをリザーブへ・coresProtected 貫通：Q23218。転醒ではないのでカウント増減・転醒時効果なし）
// - F55C-11 flipOwnFrontSpirit：条件一致する自分の転醒前スピリット1体を裏返す（pay のコストとしても使用可）
import type { CardInstance, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ActionHandler, ActionRegistry } from "./types"
import { bravesOf, instLevels, matchesTarget } from "../../../../shared/rules"
import { isNexusFlipBlocked } from "../../../../shared/rules/rebirthBan"
import { getCard, log, suspend } from "../GameState"
import { battleRoleOf, clearAttacker, clearBlockers } from "../battler"
import { separateBravesLostCondition, separateBravesOfFlippedNexus, separateBravesOverLimit } from "../braveConditionGate"
import { findFieldZone, flipCard, vanishNoteOf } from "../flip"
import { lastSummonedOf } from "../record"
import { destroySpirit } from "../removal"
import { targetableSpirits } from "../targeting"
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
    return targetableSpirits(state, owner, (inst) => getCard(inst.cardId).face === "front" && !isNexusFlipBlocked(state, owner, inst) && matchesTarget(state, owner, inst, filter, selfInstanceId), filter)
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
    // CB13-046（Q14200）：cores:"keep" のときはコアをそのまま残して転醒前スピリットに戻す
    let soulToReserve = false
    if (action.cores === "allToReserve") {
        soulCoreLeavesField(player, self, "reserve", () => {
            soulToReserve = true
        })
        if (self.cores > 0) {
            player.reserve += self.cores
            self.cores = 0
        }
    } else if (action.cores !== "keep") {
        const _never: never = action.cores
        throw new Error(`flipBackToFront: 未対応の cores: ${String(_never)}`)
    }

    self.cardId = frontCard.cardId
    if (fromZone !== toZone) {
        const idx = fromZone.indexOf(self)
        if (idx !== -1) fromZone.splice(idx, 1)
        toZone.push(self)
    }

    log(state, `${player.name}の${backCard.name}は${frontCard.name}に戻った。`)

    refreshLevelAsOverrides(state)
    if (frontCard.type === "nexus") {
        if (state.battle) {
            const role = battleRoleOf(state, self.instanceId)
            if (role === "attacker" || role === "coAttacker") clearAttacker(state.battle, self.instanceId)
            else if (role === "blocker" || role === "coBlocker") clearBlockers(state.battle)
        }
        separateBravesOfFlippedNexus(state, owner, self)
    } else {
        // 戻った後の表面スピリット／アルティメットで合体条件を満たさない・上限超過のブレイヴだけ分離する
        separateBravesLostCondition(state)
        if (!state.pendingChoice && !state.winner) separateBravesOverLimit(state)
        // 戻った面の最低Lv維持コアに満たなければ消滅
        const minCores = Math.min(...instLevels(self).map((lv) => lv.cores))
        if (self.cores < minCores) {
            destroySpirit(state, owner, self.instanceId, "deplete")
        }
    }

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

const flipSummonedRebirthBraveHandler: ActionHandler<"flipSummonedRebirthBrave"> = (ctx, action) => {
    const { state, owner } = ctx
    if (state.winner) return
    const summonedId = action.targetInstanceId ?? lastSummonedOf(state)[0]
    if (summonedId === undefined) return
    const player = state.players[owner]
    const target = player.field.spirits.find((c) => c.instanceId === summonedId)
        ?? player.field.spirits.flatMap((s) => bravesOf(player, s)).find((b) => b.instanceId === summonedId)
    if (!target) return
    const card = getCard(target.cardId)
    if (card.type !== "brave" || card.face !== "front") return
    if (isNexusFlipBlocked(state, owner, target)) return
    if (state.interactiveTargets && action.confirmed !== true) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `召喚した「${card.name}」をカウント条件を無視して転醒させますか？`,
            candidates: [],
            options: ["転醒させる"],
            optional: true,
            confirm: true,
            action: { type: "flipSummonedRebirthBrave", confirmed: true, targetInstanceId: target.instanceId },
            selfInstanceId: null,
        })
        return
    }
    flipCard(state, owner, target, { kind: "effect" })
}

const handlers: Pick<ActionRegistry, "flipBackToFront" | "flipOwnFrontSpirit" | "flipSummonedRebirthBrave"> = {
    flipBackToFront: flipBackToFrontHandler,
    flipOwnFrontSpirit: flipOwnFrontSpiritHandler,
    flipSummonedRebirthBrave: flipSummonedRebirthBraveHandler,
}

export default handlers
