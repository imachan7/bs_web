// F53B-9（BS53-X05・Q8433）／F55C-13（BS55-X07・Q8723）：自分のライフが増えるときの汎用任意置換（かわりに action を発揮し、何体いても1回のみ置換）
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, matchesTarget } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardInstance, CardType, EffectAction, GameState, PlayerId } from "../type"
import { currentLevel, getCard, suspend } from "./GameState"

export type LifeGainSource = { actorPid: PlayerId; inst: CardInstance | null; srcType: CardType | undefined }
export type LifeGainReplaceResult = "notReplaced" | "replaced" | "asked"

// ライフ増加を行うアクションを、元の発生源情報を保ったまま「置き換えない」時の再開アクションへ包む
export function makeResumeLifeGainAction(
    lifePid: PlayerId,
    actorPid: PlayerId,
    self: CardInstance | null,
    sourceCardId: string | undefined,
    srcType: CardType | undefined,
    action: EffectAction,
): EffectAction {
    return {
        type: "completeLifeGainInternal",
        kind: "resumeAction",
        lifePid,
        actorPid,
        selfInstanceId: self ? self.instanceId : null,
        sourceCardId: sourceCardId ?? null,
        srcType: srcType ?? null,
        action,
    }
}

// 自分のライフが増える全経路の共通判定。
// - "asked": 対話確認待ちを立てた（元のライフ増加・コア移動は行わず中断）
// - "replaced": 置換を実行した（元のライフ増加・コア移動は行わない。同名2体目以降は発火しない。Q8433）
// - "notReplaced": 有効な置換効果がない（本来のライフ増加を続行する）
export function tryReplaceOwnLifeGain(
    state: GameState,
    lifePid: PlayerId,
    opts: {
        source: LifeGainSource | null
        declinedIds?: readonly string[] | undefined
        makeDeclineAction: (nextDeclinedIds: string[]) => EffectAction
        runReplacement: (action: EffectAction, source: CardInstance, effectId: string) => void
    },
): LifeGainReplaceResult {
    const declined = opts.declinedIds ?? []
    for (const source of effectSources(state, lifePid)) {
        if (declined.includes(source.instanceId)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "replaceOwnLifeGain" || !entryActive(state, lifePid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && lifePid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && lifePid === state.turnPlayer) continue
            }
            if (effect.sourceFilter !== null) {
                if (opts.source === null || opts.source.actorPid !== lifePid || opts.source.inst === null) continue
                if (opts.source.srcType !== undefined && opts.source.srcType !== "spirit") continue
                if (!matchesTarget(state, lifePid, opts.source.inst, effect.sourceFilter, source.instanceId)) continue
            }
            noteCoverage(effect, "replaceOwnLifeGain")
            if (effect.optional && state.interactiveTargets) {
                suspend(state, {
                    pid: lifePid,
                    kind: "option",
                    prompt: `${getCard(source.cardId).name}：自分のライフが増えるかわりに、効果を発揮しますか？`,
                    candidates: [],
                    options: ["置き換える"],
                    optional: true,
                    confirm: true,
                    action: effect.action,
                    declineAction: opts.makeDeclineAction([...declined, source.instanceId]),
                    selfInstanceId: source.instanceId,
                    sourceCardId: source.cardId,
                    effectDefId: effect.id,
                })
                return "asked"
            }
            opts.runReplacement(effect.action, source, effect.id)
            return "replaced"
        }
    }
    return "notReplaced"
}
