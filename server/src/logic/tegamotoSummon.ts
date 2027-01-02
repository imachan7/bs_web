// 手元のスピリット/ブレイヴ/アルティメットを手札と同様に召喚する。手元のカードはどの効果で置いても手札と同様に使える（基本ルール。2026-11-29 ユーザー）。
// 手元のカードを手札の末尾へ一時的に写して通常の doSummon に通す。手元から抜くのは doSummon が手札から抜くのと同じ時点（引数で手元の位置を渡す）。拒否されれば手札の写しを消す。
// 【神速】無償の確認で止まったときは召喚がまだ始まっていないので手元へ戻し、答えが来たらここへ入り直す（手札に残さない）
import type { GameAction, GameState, PlayerId } from "../type"
import { tegamotoFaceDownUsageOptions, tegamotoUsageOptions } from "../../../shared/rules/handUsage"
import { summonModeAvailable } from "../../../shared/rules/summonModes"
import { doSummon } from "./GameEngine"
import type { SummonPreludeResolution } from "./summonPrelude"
import { noteHandleActionEntry } from "./GameState"
import { takeFromHand, addToHand } from "./zones/hand"

export function doSummonFromTegamoto(state: GameState, pid: PlayerId, action: Extract<GameAction, { type: "summon" }>, preludeResolution?: SummonPreludeResolution): string | null {
    const player = state.players[pid]
    const faceDown = action.fromTegamotoFaceDown === true
    const cardId = faceDown ? player.tegamotoFaceDown[action.handIndex] : player.tegamoto[action.handIndex]
    if (cardId === undefined) return "手元にカードがありません"
    if (faceDown) {
        // 裏向きの手元はコストを支払う通常召喚と、裏向き手元からのフラッシュ召喚（BS49-X02・Q7853）のみ（Q649・Q653・Q658）
        if (action.mode !== undefined && action.mode.kind !== "normal") {
            if (action.mode.kind !== "flashSummon" || !summonModeAvailable(state, pid, cardId, action.mode, "tegamotoFaceDown")) {
                return "裏向きの手元からは通常召喚しかできません"
            }
        }
        if (action.millDeckCount !== undefined && action.millDeckCount > 0) return "裏向きの手元からはこの軽減を使えません"
        const opt = tegamotoFaceDownUsageOptions(state, pid, action.handIndex).find((o) => o.kind === "summon" && o.mode.kind === (action.mode?.kind ?? "normal"))
        if (opt?.denial !== undefined && opt.denial !== null) return opt.denial
    } else {
        const opt = tegamotoUsageOptions(state, pid, action.handIndex).find((o) => o.kind === "summon" && o.mode.kind === (action.mode?.kind ?? "normal"))
        if (opt?.denial !== undefined && opt.denial !== null) return opt.denial
    }
    // 召喚コスト計算（Q6047・Q6050：自身の手元シンボルも軽減に使う）の間は手元に残したままにし、
    // doSummon がカードを移動する時点で手元からも抜く
    addToHand(state, pid, [cardId], { noGainReason: "tempProxy" })
    const source = { index: action.handIndex, taken: false, ...(faceDown ? { faceDown: true as const } : {}) }
    const error = doSummon(state, pid, player.hand.length - 1, action.paySources, action.level, action.substituteInstanceId, action.discardHandIndices, action.braveTargetInstanceId, action.altSummonNexusInstanceIds, action.shinsokuAssistInstanceIds, action.exReductionTrashIndices, action.paySoulCoreFromReserve, action.placeSoulCoreFromReserve, action.sokuFreeChoice, action.extraDiscardHandIndices, action.payOffInstanceId, true, action.cores, action.millDeckCount, source, action.oppReserveCores, action.useOptionalCost, action.mode, action.conditionExhaustSourceId, action, action.preludeTargets, preludeResolution, undefined, action.payAllCost, action.extraExcludeTrashIndices, action.grandwalkerPay, action.trashCoreToFieldPay, action.flashTrashExcludeIndices)
    const asking = error === null ? state.pendingChoice?.sokuFreeChoice : undefined
    // 召喚が始まらなかった（拒否・確認待ち）ときだけ写しを消す。手札の最後のカード名で見分けると、手札に同じカードがあるとき本物を消す
    if (!source.taken) {
        takeFromHand(state, pid, player.hand.length - 1, { noReduceReason: "tempProxy" })
        noteHandleActionEntry(state) // 写しを消すのは中断後の盤面の変化に数えない
        if (asking) {
            asking.handIndex = action.handIndex
            if (faceDown) asking.fromTegamotoFaceDown = true
            else asking.fromTegamoto = true
        }
    }
    return error
}
