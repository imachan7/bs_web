// 効果1つ（エントリ）単位で「いま発揮されるか」を決める入口（docs/design/ENTRY_ACTIVE.md）。
import type { CardInstance, Phase, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectActiveOn, effectSources, instEffectsSuppressed, nexusEffectsDisabledFor, nexusEffectsStopped } from "./level"
import type { AuraCondition } from "../../server/src/types/auraCondition"
import { checkAuraCondition } from "./bp"
import { rensaIgnoresCondition } from "./rensa"

// effectActiveOn（Lv＋【合体時】）に、「持つ効果すべては発揮されない」個体でないこと、場のネクサスなら「個体ごと止められていない」「エントリ単位の停止（targetEffectLevels）に当たらない」を足す。
// effectSources も同じ個体を外しているが、場を直接走査する呼び出し元（cost.ts の magicRestriction など）はここでしか止まらない
export function entryActive(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    // kind/trigger は combinedBraveEntryOk（合体中のブレイヴは【合体時】だけ。onSummon の誘発は例外）が見る
    effect: {
        levels: number[] | null
        whileCombined?: true
        kind?: string
        trigger?: string
        phaseTurn?: { phase?: Phase; turn?: TurnSide }
        phase?: Phase
        turn?: "own" | "opponent" | "both"
        step?: string
        aura?: { phaseTurn?: { phase?: Phase; turn?: TurnSide } }
        condition?: unknown
        keyword?: string
    },
    level: number,
): boolean {
    if (!effectActiveOn(source, effect, level)) return false
    if (effect.phaseTurn && !inActivePeriod(board, pid, effect.phaseTurn)) return false
    if (instEffectsSuppressed(source)) return false
    if (source.timedAttackStepEffectsDisabled && isOwnAttackStepEntry(effect)) return false
    // 期間つきの「誘発・起動・Uトリガーだけを発揮しない」（BS28-082：TimedContent effectsDisabled の exceptContinuous）。
    // 継続効果は止めない（isNonContinuousEntry が偽の kind は通す）。前例 timedAttackStepEffectsDisabled と同じ形
    if (source.timedEffectsDisabledExceptContinuous && isNonContinuousEntry(effect)) return false
    // globalConstraint の condition はここ1か所で見る（読み側ごとに見ていたため、見ない型では条件が素通りしていた。2026-11-18）。
    // ほかの kind の condition は型が別（誘発の条件など）なので見ない
    if (effect.kind === "globalConstraint" && effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, pid, source)) && !checkAuraCondition(board, pid, effect.condition as AuraCondition, source)) return false
    if (!board.players[pid].field.nexuses.includes(source)) return true
    return !nexusEffectsStopped(board, pid, source) && !nexusEffectsDisabledFor(board, pid, source, effect)
}

type TurnSide = "own" | "opponent" | "both"

// 「発揮する」エントリか：誘発・起動・Uトリガー（のエントリ）は真、継続効果・召喚ルートは偽。
// 真＝effectDefTrigger.ts の24種＋activated／handActivated／braveTriggerCounter／magic。
// 偽＝effectDefContinuous.ts（aura／globalConstraint／keyword 等）・effectDefCost.ts・keyword／trashImmunity・
// effectDef.ts の継続系（funsaiOnBlock 等）・召喚ルート（flashSummonFromHand／altSummonFromHand／battleSwapSummon）。
// kind が無い・未知の kind は偽（安全側：何も変えない）
const NON_CONTINUOUS_KINDS: ReadonlySet<string> = new Set([
    "triggered",
    "fieldEvent",
    "step",
    "battleWon",
    "burst",
    "reviveOnDestroy",
    "onMilledFromDeck",
    "milledMagicToTegamoto",
    "trashReturnAtEndStep",
    "trashReturnOnNameSummoned",
    "trashReturnOnOwnHeavyExhaust",
    "trashReturnOnOwnKeywordSpiritDestroyed",
    "trashReturnOnOwnSpiritDestroyed",
    "trashReturnOnShoraiSummon",
    "trashSummonAtEndStep",
    "trashSummonOnNameSummoned",
    "handDrawStepBonus",
    "freeSummonFromHand",
    "freeSummonFromHandOnDiscardedByOpponent",
    "freeSummonFromHandOnLifeDamaged",
    "freeSummonFromHandOnOwnDeckMill",
    "freeSummonFromHandOnOwnNexusDeployed",
    "freeSummonFromHandOnOwnSummoned",
    "extraStepAfterAttackStep",
    "activated",
    "handActivated",
    "braveTriggerCounter",
    "magic",
])

export function isNonContinuousEntry(effect: { kind?: string }): boolean {
    return effect.kind !== undefined && NON_CONTINUOUS_KINDS.has(effect.kind)
}

// 見出しの『自分のメインステップ』などの「有効な時間帯」（phaseTurn）。2026-11-02 にここへ集めた（ハンドラが見ていない器で素通りしていた。SEMANTICS_AUDIT §2.4）。
// 直下の phase/turn は読まない：【氷壁】の turn は「持っているか」の判定には効かず（アイスバーグで置き換えも効く）、
// globalConstraint の phase は時間帯の前に先回りして見る（可能ならアタックする義務をメインステップの終わりに見る）ため、意味が器ごとに違う
function inActivePeriod(board: Board, pid: PlayerId, t: { phase?: Phase; turn?: TurnSide }): boolean {
    if (t.phase !== undefined && t.phase !== board.phase) return false
    if (t.turn === "own") return board.turnPlayer === pid
    if (t.turn === "opponent") return board.turnPlayer !== pid
    return true
}

// 見出し『自分のアタックステップ』のエントリ。aura は aura.phaseTurn、そのほかの継続は phaseTurn、誘発・ステップ誘発は直下の phase/turn（step 誘発は step）で書かれている
function isOwnAttackStepEntry(effect: { phaseTurn?: { phase?: Phase; turn?: TurnSide }; phase?: Phase; turn?: "own" | "opponent" | "both"; step?: string; aura?: { phaseTurn?: { phase?: Phase; turn?: TurnSide } } }): boolean {
    const t = effect.phaseTurn ?? effect.aura?.phaseTurn
    if (t?.phase === "attack" && t.turn === "own") return true
    return (effect.phase === "attack" || effect.step === "attack") && effect.turn === "own"
}

// whileEntry つきの記録（宣言時の処理に続く BP+ など）は、置いた誘発エントリが今も有効な間だけ効く。
// 発生源が場を離れた・Lv や合体が外れた・効果が止められたら、記録は残っていても効かない（戻れば効く）
export function whileEntryHolds(board: Board, r: { ownerPid: PlayerId; whileEntry?: { sourceInstanceId: string; effectId: string } }): boolean {
    const w = r.whileEntry
    if (w === undefined) return true
    const source = effectSources(board, r.ownerPid).find((s) => s.instanceId === w.sourceInstanceId)
    const effect = source ? card(source.cardId).effects.find((e) => e.id === w.effectId) : undefined
    return source !== undefined && effect !== undefined && entryActive(board, r.ownerPid, source, effect as Parameters<typeof entryActive>[3], currentLevel(source).level)
}
