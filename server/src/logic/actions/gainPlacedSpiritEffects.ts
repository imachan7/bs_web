// フィールドに置かれた自分のスピリットカードのシンボルと効果すべてを、このターンの間得る（SJ19-02 カオティック・キマイラガン。Q18795〜Q18811）
import { currentLevel } from "../../../../shared/rules/level"
import { createInstance, getCard, log, suspend } from "../GameState"
import { recordTimed, refreshLevelAsOverrides } from "../state/continuous"
import type { ActionHandler, ActionRegistry } from "./types"

const gainPlacedSpiritEffectsHandler: ActionHandler<"gainPlacedSpiritEffects"> = (ctx, action) => {
    const { state, owner, self, chosenOption } = ctx
    if (!self) return
    const player = state.players[owner]
    if (!player.field.spirits.some((s) => s.instanceId === self.instanceId)) return
    const placed = player.kimeraCards
    if (placed.length === 0) return

    const want = Math.min(action.count, placed.length)
    const picked = [...(action.picked ?? [])]
    if (chosenOption !== undefined) {
        const idx = Number(chosenOption.split(":")[0]) - 1
        if (Number.isInteger(idx) && idx >= 0 && idx < placed.length && !picked.includes(idx)) {
            picked.push(idx)
        }
    }

    if (picked.length < want) {
        const remaining = placed.map((_, i) => i).filter((i) => !picked.includes(i))
        if (state.interactiveTargets && remaining.length > want - picked.length) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${getCard(self.cardId).name}：シンボルと効果を得るカードを選んでください（${picked.length + 1}/${want}枚目）`,
                candidates: [],
                options: remaining.map((idx) => `${idx + 1}: ${getCard(placed[idx]!).name}`),
                optionCards: remaining.map((idx) => ({ cardId: placed[idx]!, zone: "field" as const })),
                optional: false,
                action: { ...action, picked },
                selfInstanceId: self.instanceId,
                sourceCardId: ctx.sourceCardId ?? self.cardId,
                effectSource: {
                    ...(ctx.srcType !== undefined ? { type: ctx.srcType } : {}),
                    ...(ctx.srcColors !== undefined ? { colors: ctx.srcColors } : {}),
                    instanceId: self.instanceId,
                },
            })
            return
        }
        picked.push(...remaining.slice(0, want - picked.length))
    }

    const hostLevel = currentLevel(self).level
    const names: string[] = []
    for (const idx of picked) {
        const cardId = placed[idx]
        if (cardId === undefined) continue
        const c = getCard(cardId)
        names.push(c.name)
        const v = createInstance(cardId, state.turn, 0)
        v.lentSpiritHostId = self.instanceId
        v.lentHostLevel = hostLevel
        player.turnVirtualInstances.push(v)
        if (c.symbol.length > 0) {
            recordTimed(state, {
                ownerPid: owner,
                target: { kind: "instance", instanceId: self.instanceId },
                until: "turn",
                sourceCardId: ctx.sourceCardId ?? self.cardId,
                sourceInstanceId: v.instanceId,
                content: c.symbol.map((color) => ({ type: "symbolAdd" as const, color })),
            })
        }
    }
    if (names.length === 0) return
    log(state, `${player.name}の${getCard(self.cardId).name}は、このターンの間、${names.join("・")}のシンボルと効果すべてを得た。`)
    refreshLevelAsOverrides(state)
}

const handlers: Pick<ActionRegistry, "gainPlacedSpiritEffects"> = {
    gainPlacedSpiritEffects: gainPlacedSpiritEffectsHandler,
}

export default handlers
