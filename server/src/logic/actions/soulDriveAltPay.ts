// FP18-4（LM18-10 大牙 和巳）：【ソウルドライブ】の[ソウルコア]除外を代替支払いできる自分の場の効果（Q24483〜Q24485）
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { effectSources, matchesTarget } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { currentLevel, getCard, log } from "../GameState"
import { grandwalkerTakeableCores } from "../../../../shared/rules/grandwalker"

export type SoulDriveAltPayCandidate = {
    source: CardInstance
    effect: Extract<CardData["effects"][number], { kind: "soulDriveAltPay" }>
}

export function soulDriveAltPayCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
): SoulDriveAltPayCandidate[] {
    if (self === null || state.battle?.attackerInstanceId !== self.instanceId) return []
    const out: SoulDriveAltPayCandidate[] = []
    for (const src of effectSources(state, owner)) {
        const lv = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "soulDriveAltPay") continue
            if (!entryActive(state, owner, src, e, lv)) continue
            if (e.phase !== undefined && state.phase !== e.phase) continue
            if (e.turn === "own" && owner !== state.turnPlayer) continue
            if (e.turn === "opponent" && owner === state.turnPlayer) continue
            if (!matchesTarget(state, owner, self, e.attackerFilter)) continue
            if (e.cost === "allSelfCoresToVoid") {
                if (src.cores <= 0 || grandwalkerTakeableCores(state, owner, src, "void", owner) < src.cores) continue
            }
            out.push({ source: src, effect: e })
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
        `${getCard(a.source.cardId).name}の【神技：∞】（コア${a.source.cores}個すべてをボイド）で発揮する${sdAlts.length >= 2 ? ` #${idx + 1}` : ""}`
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
    const paid = alt.source.cores
    alt.source.cores = 0
    const skillSource = "ability" in alt.effect && alt.effect.ability === "skill" ? structuredClone(alt.source) : undefined
    log(state, `${state.players[owner].name}は${getCard(alt.source.cardId).name}の【神技：∞】でコア${paid}個すべてをボイドに置き、[ソウルコア]をゲームから除外したものとして【ソウルドライブ】を発揮した。`)
    return skillSource !== undefined ? { status: "paid", skillSource } : { status: "paid" }
}
