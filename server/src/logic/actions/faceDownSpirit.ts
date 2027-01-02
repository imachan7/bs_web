// F5253-41（BS53-CP01）：デッキの上から裏向きのまま別プロフィールのスピリットとしてフィールドに置く処理。
// 召喚ではない（Q8469）ため召喚時効果・召喚制限は関わらない。
// 1枚ごとにトラッシュの[ソウルコア]以外のコアを置く（coreGainCap のトラッシュ移動制限も通す）。
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, GameState, PlayerId } from "../../type"
import { createInstance, log } from "../GameState"
import { requestChoice } from "../EffectModules"
import { coreGainAllowed, takeCoreGainAllowance } from "../coreGainCap"
import { normalReserveOf, normalTrashOf, soulCoreInReserve } from "../../../../shared/rules/coreGate"
import { moveSoulCore } from "../soulCore"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { takeKourinOrigins } from "../keywords/kourin"
import { notifyTrashGained } from "../rebirth"
import { placeCardsExcludedByDestroyedVanished } from "../destroyedExcluded"

// 破壊・消滅確定時の裏向きスピリット本体と煌臨元カードの行き先解決（Q8466）。トラッシュへ置いたとき true
export function commitFaceDownSpiritDestroy(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    toExcluded: boolean,
    excludedSources: Parameters<typeof placeCardsExcludedByDestroyedVanished>[3],
): boolean {
    const faceDownCardId = inst.faceDownCardId!
    const kourinOrigins = takeKourinOrigins(inst)
    if (toExcluded) {
        placeCardsExcludedByDestroyedVanished(state, ownerPid, [...kourinOrigins, faceDownCardId], excludedSources)
        return false
    }
    const trashed = [...kourinOrigins, faceDownCardId]
    state.players[ownerPid].trashCards.push(...trashed)
    notifyTrashGained(state, ownerPid, trashed)
    return true
}

const placeDeckFaceDownAsSpiritHandler: ActionHandler<"placeDeckFaceDownAsSpirit"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption, srcType, srcColors } = ctx
    const player = state.players[owner]
    if (action.coreFrom === "reserve") {
        // C16A-16（CB16-036・Q14618〜Q14625）：裏向きスピリット非存在確認・リザーブから1個以上任意配置
        if (action.requireNoFaceDownSpirit === true && player.field.spirits.some((s) => s.faceDownCardId !== undefined || s.bunshinOf !== undefined)) {
            log(state, `${sourceName}：自分の裏向きのスピリットが既にいるため置けない。`)
            return
        }
        if (player.deck.length < 1 || player.reserve < action.minCores) {
            log(state, `${sourceName}：裏向きでフィールドに置けるカードまたはリザーブのコアがなかった。`)
            return
        }
        let n: number
        let includeSoul = action.includeSoulCore === true
        if (action.chosenCores !== undefined) {
            n = Math.min(player.reserve, action.chosenCores)
            if (chosenOption !== undefined) includeSoul = chosenOption.includes("[ソウルコア]を含める")
        } else if (chosenOption !== undefined) {
            n = Math.max(0, Math.min(player.reserve, Number(chosenOption) || 0))
        } else if (state.interactiveTargets) {
            const opts = ["0", ...Array.from({ length: player.reserve - action.minCores + 1 }, (_, i) => String(i + action.minCores))]
            requestChoice(
                state,
                owner,
                `${sourceName}：裏向きのスピリットに置くリザーブのコアの数を選んでください（0＝置かない）`,
                [],
                false,
                action,
                self,
                "option",
                opts,
                undefined,
                true,
            )
            return
        } else {
            n = action.minCores
        }
        if (n < action.minCores) {
            log(state, `${sourceName}：${player.name}は裏向きでフィールドに置かなかった。`)
            return
        }
        if (
            action.chosenCores === undefined &&
            action.includeSoulCore === undefined &&
            state.interactiveTargets &&
            soulCoreInReserve(player) &&
            n <= normalReserveOf(player) &&
            n < player.reserve
        ) {
            requestChoice(
                state,
                owner,
                `${sourceName}：リザーブから置くコアに[ソウルコア]を含めますか？`,
                [],
                false,
                { ...action, chosenCores: n },
                self,
                "option",
                ["[ソウルコア]は残す", "[ソウルコア]を含める"],
            )
            return
        }
        const takeSoul = (includeSoul || n > normalReserveOf(player)) && soulCoreInReserve(player)
        const normal = n - (takeSoul ? 1 : 0)
        const original = player.deck.shift()!
        onDeckRemoveTop(player, 1)
        player.reserve -= normal
        const inst = createInstance(action.profileCardId, state.turn, normal)
        inst.faceDownCardId = original
        if (action.cantCombine) inst.faceDownCantCombine = true
        if (action.returnToHandAtEachEndStep) inst.faceDownReturnAtEachEndStep = true
        if (action.faceDownReturnRules) inst.faceDownReturnRules = true
        player.field.spirits.push(inst)
        if (takeSoul) moveSoulCore(player, { zone: "instance", instanceId: inst.instanceId })
        log(state, `${sourceName}：${player.name}はデッキの上から1枚を裏向きのスピリットとしてフィールドに置き、リザーブのコア${n}個を置いた。`)
        return
    }
    const perCard = action.coresPerCard
    const deckCap = Math.min(action.max, player.deck.length)
    const trashCap = Math.floor(normalTrashOf(player) / perCard)
    const maxNeed = Math.min(deckCap, trashCap) * perCard
    const allowedCores =
        maxNeed > 0
            ? coreGainAllowed(state, { pid: owner, from: action.coreFrom, to: "field", count: maxNeed, srcType, srcColors })
            : 0
    const cap = Math.min(deckCap, trashCap, Math.floor(allowedCores / perCard))
    if (cap <= 0) {
        log(state, `${sourceName}：裏向きでフィールドに置けるカードまたはトラッシュのコアがなかった。`)
        return
    }
    if (chosenOption === undefined && state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：デッキの上から裏向きでフィールドに置く枚数を選んでください（最大${cap}枚）`,
            [],
            false,
            action,
            self,
            "option",
            Array.from({ length: cap + 1 }, (_, i) => String(i)),
            undefined,
            true,
        )
        return
    }
    const want = chosenOption !== undefined ? Math.max(0, Math.min(cap, Number(chosenOption) || 0)) : cap
    if (want <= 0) {
        log(state, `${sourceName}：${player.name}は裏向きでフィールドに置かなかった。`)
        return
    }
    const taken = takeCoreGainAllowance(state, owner, srcType, action.coreFrom, "field", want * perCard, srcColors)
    const count = Math.min(want, Math.floor(taken / perCard))
    if (count <= 0) {
        log(state, `${sourceName}：効果によりトラッシュのコアを移動できなかった。`)
        return
    }
    for (let i = 0; i < count; i++) {
        const original = player.deck.shift()!
        onDeckRemoveTop(player, 1)
        player.trashCores -= perCard
        const inst = createInstance(action.profileCardId, state.turn, perCard)
        inst.faceDownCardId = original
        player.field.spirits.push(inst)
    }
    log(state, `${sourceName}：${player.name}はデッキの上から${count}枚を裏向きのスピリットとしてフィールドに置いた。`)
}

const handlers = {
    placeDeckFaceDownAsSpirit: placeDeckFaceDownAsSpiritHandler,
} satisfies Partial<ActionRegistry>

export default handlers
