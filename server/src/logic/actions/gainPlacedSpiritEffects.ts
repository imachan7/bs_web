// フィールドに置かれた自分のスピリットカードのシンボルと効果すべてを、このターンの間得る（SJ19-02 カオティック・キマイラガン。Q18795〜Q18811）
import { currentLevel, effectActiveAtLevel } from "../../../../shared/rules/level"
import type { CardData, CardInstance, GameState, PlayerId } from "../../type"
import { createInstance, getCard, log, suspend } from "../GameState"
import { recordTimed, refreshLevelAsOverrides } from "../state/continuous"
import type { ActionHandler, ActionRegistry } from "./types"

function formatLevels(lvs: number[]): string {
    if (lvs.length === 1) return `Lv${lvs[0]}`
    const contiguous = lvs.every((v, i) => i === 0 || v === lvs[i - 1]! + 1)
    return contiguous ? `Lv${lvs[0]}〜${lvs[lvs.length - 1]}` : lvs.map((v) => `Lv${v}`).join("・")
}

// フィールドで働く効果のうち、今の Lv では働かないものがあれば注意書きを返す（全部働くときは undefined）
function inactiveLevelNotes(card: CardData, hostLevel: number): { note: string; effectNote: string } | undefined {
    const inactive = new Set<number>()
    for (const e of card.effects) {
        if (!("levels" in e) || !Array.isArray(e.levels) || e.levels.length === 0) continue
        if (e.kind === "kourin") continue
        if (!effectActiveAtLevel(e.levels, hostLevel)) {
            for (const lv of e.levels) inactive.add(lv)
        }
    }
    if (inactive.size === 0) return undefined
    const lvLabel = formatLevels([...inactive].sort((a, b) => a - b))
    return {
        note: `${lvLabel} ✕`,
        effectNote: `${lvLabel}の効果は、今のLv${hostLevel}では働きません`,
    }
}

// スピリットカード1枚のシンボルと効果すべてを、このターンの間 host に得させる（画面点検の盤面 debugBoard も同じものを使う）
export function lendSpiritCard(state: GameState, owner: PlayerId, host: CardInstance, cardId: string, sourceCardId: string): void {
    const v = createInstance(cardId, state.turn, 0)
    v.lentSpiritHostId = host.instanceId
    v.lentHostLevel = currentLevel(host).level
    state.players[owner].turnVirtualInstances.push(v)
    const symbols = getCard(cardId).symbol
    if (symbols.length === 0) return
    recordTimed(state, {
        ownerPid: owner,
        target: { kind: "instance", instanceId: host.instanceId },
        until: "turn",
        sourceCardId,
        sourceInstanceId: v.instanceId,
        content: symbols.map((color) => ({ type: "symbolAdd" as const, color })),
    })
}

const gainPlacedSpiritEffectsHandler: ActionHandler<"gainPlacedSpiritEffects"> = (ctx, action) => {
    const { state, owner, self, chosenOption } = ctx
    if (!self) return
    const player = state.players[owner]
    if (!player.field.spirits.some((s) => s.instanceId === self.instanceId)) return
    const placed = player.kimeraCards
    if (placed.length === 0) return

    const hostLevel = currentLevel(self).level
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
                optionCards: remaining.map((idx) => {
                    const cardId = placed[idx]!
                    const notes = inactiveLevelNotes(getCard(cardId), hostLevel)
                    return { cardId, zone: "field" as const, ...(notes ?? {}) }
                }),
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

    const names: string[] = []
    for (const idx of picked) {
        const cardId = placed[idx]
        if (cardId === undefined) continue
        names.push(getCard(cardId).name)
        lendSpiritCard(state, owner, self, cardId, ctx.sourceCardId ?? self.cardId)
    }
    if (names.length === 0) return
    log(state, `${player.name}の${getCard(self.cardId).name}は、このターンの間、${names.join("・")}のシンボルと効果すべてを得た。`)
    refreshLevelAsOverrides(state)
}

const handlers: Pick<ActionRegistry, "gainPlacedSpiritEffects"> = {
    gainPlacedSpiritEffects: gainPlacedSpiritEffectsHandler,
}

export default handlers
