// セット中のバーストを、バースト条件を無視して「ただちに」発動する（burst.immediateOn）。
// 通常のバーストと違い、出来事で誘発した効果の列より先に宣言・解決する（Q13128・Q13129）
import type { CardInstance, GameState, PlayerId } from "../../type"
import { matchesTarget } from "../../../../shared/rules"
import { getCard } from "../GameState"
import { resolveAction } from "../EffectModules"
import { burstActivationBlockedFor } from "./burst"

export function offerImmediateBurst(state: GameState, pid: PlayerId, attacker: CardInstance): void {
    const cardId = state.players[pid].burst
    if (cardId === null) return
    const card = getCard(cardId)
    const on = card.effects.find((e) => e.kind === "burst")?.immediateOn
    if (on === undefined || !matchesTarget(state, pid, attacker, on.subjectFilter)) return
    // 確認を出すとセットしているカードが分かるので、発動できないときは何も出さない
    if (burstActivationBlockedFor(state, pid, cardId)) return
    resolveAction(state, pid, null, { type: "activateBurstIgnoringCondition", from: "set", optional: true }, undefined, card.colors, card.type, undefined, undefined, cardId)
}
