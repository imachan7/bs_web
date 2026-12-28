// FP18-4（LM18-10 大牙 和巳）：【ソウルドライブ】の[ソウルコア]除外を代替支払いできる自分の場の効果（Q24483〜Q24485）
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { effectSources, hostsOf, matchesTarget } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { currentLevel, getCard, log } from "../GameState"
import { grandwalkerTakeableCores, isGrandwalkerSkillEntry } from "../../../../shared/rules/grandwalker"

export type SoulDriveAltPayCandidate = {
    source: CardInstance
    host: CardInstance
    effect: Extract<CardData["effects"][number], { kind: "soulDriveAltPay" }>
}

export function soulDriveAltPayCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
): SoulDriveAltPayCandidate[] {
    if (self === null || state.battle?.attackerInstanceId !== self.instanceId) return []
    const player = state.players[owner]
    const out: SoulDriveAltPayCandidate[] = []
    for (const src of effectSources(state, owner)) {
        const host = src.braveCombined === true ? (hostsOf(player, src)[0] ?? src) : src
        const lv = currentLevel(host).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "soulDriveAltPay") continue
            if (!entryActive(state, owner, src, e, lv, host)) continue
            if (e.phase !== undefined && state.phase !== e.phase) continue
            if (e.turn === "own" && owner !== state.turnPlayer) continue
            if (e.turn === "opponent" && owner === state.turnPlayer) continue
            if (!matchesTarget(state, owner, self, e.attackerFilter)) continue
            if (e.cost === "allSelfCoresToVoid") {
                if (host.cores <= 0 || grandwalkerTakeableCores(state, owner, host, "void", owner) < host.cores) continue
            }
            out.push({ source: src, host, effect: e })
        }
    }
    return out
}

export type SoulDriveAltResolveResult =
    | { status: "none" }
    | { status: "ask"; labels: string[] }
    | { status: "fizzle"; reason: string }
    | { status: "paid"; skillSource?: CardInstance }

export function resolveSoulDriveAltPay(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "pay" }>,
    soulCorePayable: boolean,
    chosenOption: string | undefined,
): SoulDriveAltResolveResult {
    const sdAlts = soulDriveAltPayCandidates(state, owner, self)
    const altLabel = (a: SoulDriveAltPayCandidate, idx: number): string =>
        `${getCard(a.host.cardId).name}の【神技：∞】（コア${a.host.cores}個すべてをボイド）で発揮する${sdAlts.length >= 2 ? ` #${idx + 1}` : ""}`
    let sdVia = action.soulDrivePayVia
    if (sdVia === undefined && chosenOption !== undefined) {
        if (chosenOption === "[ソウルコア]を除外して発揮する") {
            sdVia = "soulCore"
        } else {
            const hit = sdAlts.find((a, idx) => altLabel(a, idx) === chosenOption)
            if (hit !== undefined) sdVia = { instanceId: hit.source.instanceId }
        }
    }
    if (sdVia === undefined && sdAlts.length > 0) {
        const labels = [
            ...(soulCorePayable ? ["[ソウルコア]を除外して発揮する"] : []),
            ...sdAlts.map((a, idx) => altLabel(a, idx)),
        ]
        if (labels.length > 1 && state.interactiveTargets) return { status: "ask", labels }
        sdVia = soulCorePayable ? "soulCore" : { instanceId: sdAlts[0]!.source.instanceId }
    }
    if (sdVia === undefined || sdVia === "soulCore") return { status: "none" }
    const viaId = sdVia.instanceId
    const alt = sdAlts.find((a) => a.source.instanceId === viaId)
    if (alt === undefined) return { status: "fizzle", reason: "ソウルドライブの代替支払いが使えない" }
    noteCoverage(alt.effect, "soulDriveAltPay")
    const paid = alt.host.cores
    alt.host.cores = 0
    const skillSource = isGrandwalkerSkillEntry(state.players[owner], alt.host, alt.source, alt.effect.id) ? structuredClone(alt.host) : undefined
    log(state, `${state.players[owner].name}は${getCard(alt.host.cardId).name}の【神技：∞】でコア${paid}個すべてをボイドに置き、[ソウルコア]をゲームから除外したものとして【ソウルドライブ】を発揮した。`)
    return skillSource !== undefined ? { status: "paid", skillSource } : { status: "paid" }
}
