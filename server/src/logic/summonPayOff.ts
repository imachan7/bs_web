// 召喚コストの肩代わり（kind:"summonPayOff"）の実行部（GameEngine.ts から分離）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { GameState, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { summonPayOffOptions, type SummonPayOffOption } from "../../../shared/summonPayOff"
import { battlers } from "../../../shared/rules/level"
import { destroyCombinedBrave } from "./brave"
import { getCard, log } from "./GameState"
import { destroySpirit } from "./removal"
import { exhaustSpirit } from "./state/exhaust"

// validateSummon 向け：payOffInstanceId の妥当性検証と選択肢の解決
export function validateSummonPayOff(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    payOffInstanceId: string | undefined,
    blocked: boolean,
): { error: string } | { payOff: SummonPayOffOption | undefined } {
    if (payOffInstanceId === undefined) return { payOff: undefined }
    if (blocked) return { error: "この召喚では破壊による支払いは使えません" }
    const payOff = summonPayOffOptions(state, pid, cardId).find((o) => o.targetInstanceId === payOffInstanceId)
    if (payOff === undefined) return { error: "指定した個体を破壊して召喚コストを払うことはできません" }
    return { payOff }
}

// 破壊は召喚コストの支払いの一部（コスト計算は支払い前の盤面で済んでいる）。コアは通常の破壊どおりリザーブへ戻る
export function payOffDestroy(state: GameState, pid: PlayerId, option: SummonPayOffOption): void {
    const player = state.players[pid]
    const host = battlers(player).find((b) => b.instanceId === option.sourceInstanceId) ?? nexusInstances(player).find((n) => n.instanceId === option.sourceInstanceId)
    if (host === undefined) return
    noteCoverage(getCard(host.cardId).effects.find((e) => e.kind === "summonPayOff"), "summonPayOff")
    if (option.payBy === "exhaust") {
        log(state, `${player.name}は${getCard(host.cardId).name}を疲労させることで、召喚コストの軽減をすべて満たしたものとして扱った。`)
        exhaustSpirit(state, pid, host, { kind: "cost", actorPid: pid, sourceType: undefined })
        return
    }
    if (option.treatAs === "fullReduction") {
        log(state, `${player.name}は${getCard(host.cardId).name}を破壊することで、召喚コストの軽減をすべて満たしたものとして扱った。`)
        destroySpirit(state, pid, host.instanceId)
        return
    }
    const brave = player.field.combinedBraves.find((b) => b.instanceId === option.targetInstanceId)
    if (brave === undefined) return
    log(state, `${player.name}は${getCard(host.cardId).name}のブレイヴ「${getCard(brave.cardId).name}」を破壊することで、そのコストぶん召喚コストを支払ったものとして扱った。`)
    destroyCombinedBrave(state, pid, host, brave)
}
