// 煌臨元カードのマジックを破棄してフラッシュ効果を発揮する（BS43-057-3。Q6980〜Q6983）。
// 破棄できるのは、フラッシュ効果を持つマジックカード（マジックカードとしても扱うスピリットカードを含む）だけ。
// 発揮後、そのカードがスピリットカードならコストを支払わずに召喚できる（トラッシュにある間だけ。
// 巨顔石の森などでトラッシュのカードを使えないときは召喚できない。Q6983）
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { resolveMagicEffects } from "../magic/resolve"
import { kourinOriginResolvableMagicCandidates } from "../magic/targetRequirement"
import { summonFreeFromTrashIndex } from "../summon"
import { summonDenial } from "../summonGate"
import { notifyTrashGained } from "../rebirth"

const castKourinOriginMagicHandler: ActionHandler<"castKourinOriginMagic"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const player = state.players[owner]
    if (!self) return
    const candidates = kourinOriginResolvableMagicCandidates(state, owner, self)
    if (candidates.length === 0) {
        log(state, `${sourceName}：煌臨元にフラッシュ効果を持つマジックカードが無いため発揮しなかった。`)
        return
    }
    if (state.interactiveTargets && chosenOption === undefined) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：破棄してフラッシュ効果を発揮する煌臨元のマジックカードを選んでください`,
            candidates: [],
            options: [...candidates.map((id, i) => `${i + 1}. ${getCard(id).name}`), "発揮しない"],
            optionCards: [...candidates.map((cardId) => ({ cardId, zone: "kourinOrigin" as const })), null],
            optional: false,
            action,
            selfInstanceId: self.instanceId,
        })
        return
    }
    const pickedIdx = chosenOption !== undefined ? parseInt(chosenOption, 10) - 1 : 0
    const cardId = candidates[pickedIdx]
    if (cardId === undefined) {
        log(state, `${sourceName}：発揮しなかった。`)
        return
    }
    const origins = self.kourinOrigins ?? []
    origins.splice(origins.indexOf(cardId), 1)
    player.trashCards.push(cardId)
    notifyTrashGained(state, owner, [cardId])
    const trashIndex = player.trashCards.length - 1
    log(state, `${player.name}は${sourceName}の煌臨元の${getCard(cardId).name}を破棄し、そのフラッシュ効果をコストを支払わずに発揮した。`)
    state.keishoExcludedCardIds = []
    resolveMagicEffects(state, owner, cardId, "flash", undefined, false)
    if (state.winner) return
    if (state.pendingChoice) {
        // フラッシュ効果の選択が終わってから、スピリットカードなら召喚する段へ進む
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                actorPid: owner,
                selfInstanceId: self.instanceId,
                action: { type: "castKourinOriginMagicInternal", stage: "summon", cardId, trashIndex },
            },
        ])
        return
    }
    summonAfterCast(state, owner, sourceName, cardId, trashIndex, undefined)
}

function summonAfterCast(
    state: Parameters<typeof summonFreeFromTrashIndex>[0],
    owner: Parameters<typeof summonFreeFromTrashIndex>[1],
    sourceName: string,
    cardId: string,
    trashIndex: number,
    chosenOption: string | undefined,
): void {
    const player = state.players[owner]
    if (getCard(cardId).type !== "spirit") return
    if (player.trashCards[trashIndex] !== cardId) return
    if (summonDenial(state, { pid: owner, cardId, from: "trash", cause: "effect" }) !== null) {
        log(state, `${sourceName}：${getCard(cardId).name}は召喚できなかった。`)
        return
    }
    if (state.interactiveTargets && chosenOption === undefined) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${getCard(cardId).name}をコストを支払わずに召喚しますか？`,
            candidates: [],
            options: ["召喚する", "召喚しない"],
            optional: false,
            action: { type: "castKourinOriginMagicInternal", stage: "summon", cardId, trashIndex },
            selfInstanceId: null,
        })
        return
    }
    if (chosenOption === "召喚しない") {
        log(state, `${getCard(cardId).name}は召喚しなかった。`)
        return
    }
    summonFreeFromTrashIndex(state, owner, sourceName, trashIndex, { effectSourceColors: getCard(cardId).colors })
}

const castKourinOriginMagicInternalHandler: ActionHandler<"castKourinOriginMagicInternal"> = (ctx, action) => {
    summonAfterCast(ctx.state, ctx.owner, ctx.sourceName, action.cardId, action.trashIndex, ctx.chosenOption)
}

const handlers = {
    castKourinOriginMagic: castKourinOriginMagicHandler,
    castKourinOriginMagicInternal: castKourinOriginMagicInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
