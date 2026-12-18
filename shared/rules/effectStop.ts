// 効果1つ（エントリ）単位で「いま発揮されるか」を決める入口（docs/design/ENTRY_ACTIVE.md）。
import type { CardInstance, Phase, PlayerId, TargetFilter, TimedRecord, WhileCombined } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { battlers, combinedBraveEntryOk, currentLevel, effectActiveAtLevel, effectSources, instEffectsSuppressed, instIsCombined, nexusEffectsDisabledFor, nexusEffectsStopped } from "./level"
import { braveBothSlotsMet } from "./imajin"
import { activeConstraints } from "./constraints"
import type { AuraCondition } from "../../server/src/types/auraCondition"
import type { SoulCoreZoneCond } from "../../server/src/types/soulCoreCond"
import { checkAuraCondition } from "./bp"
import { rensaIgnoresCondition } from "./rensa"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { matchesTarget } from "./targetFilter"

// effectActiveOn（Lv＋【合体時】）に、「持つ効果すべては発揮されない」個体でないこと、場のネクサスなら「個体ごと止められていない」「エントリ単位の停止（targetEffectLevels）に当たらない」を足す。
// effectSources も同じ個体を外しているが、場を直接走査する呼び出し元（cost.ts の magicRestriction など）はここでしか止まらない
export function entryActive(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    // kind/trigger は combinedBraveEntryOk（合体中のブレイヴは【合体時】だけ。onSummon の誘発は例外）が見る
    effect: {
        levels: number[] | null
        whileCombined?: WhileCombined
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
    host?: CardInstance,
): boolean {
    if (!effectActiveAtLevel(effect.levels, level)) return false
    if (!combinedBraveEntryOk(source, effect)) return false
    if (!combinedGateOk(board, pid, source, effect, host)) return false
    if (effect.phaseTurn && !inActivePeriod(board, pid, effect.phaseTurn)) return false
    if (instEffectsSuppressed(source)) return false
    if (source.timedAttackStepEffectsDisabled?.some((t) => isAttackStepEntry(effect, t))) return false
    // 期間つきの「誘発・起動・Uトリガーだけを発揮しない」（BS28-082：TimedContent effectsDisabled の exceptContinuous）。
    // 継続効果は止めない（isNonContinuousEntry が偽の kind は通す）。前例 timedAttackStepEffectsDisabled と同じ形
    if (source.timedEffectsDisabledExceptContinuous && isNonContinuousEntry(effect)) return false
    // globalConstraint の condition はここ1か所で見る（読み側ごとに見ていたため、見ない型では条件が素通りしていた。2026-11-18）。
    // ほかの kind の condition は型が別（誘発の条件など）なので見ない
    if (effect.kind === "globalConstraint" && effect.condition !== undefined && !(effect.keyword === "rensa" && rensaIgnoresCondition(board, pid, source)) && !checkAuraCondition(board, pid, effect.condition as AuraCondition, source)) return false
    // condition の { selfHasSoulCore } は kind を問わずここで読む（F1・F26。条件欄の無い継続の器にも
    // 同じ形で書けるようにし、後の単位は自分の kind の型に欄を足すだけでよい。誘発・起動の同名条件は
    // 各読み側でも見るが、同じ判定の二重確認になるだけ）
    if (
        effect.condition !== null &&
        typeof effect.condition === "object" &&
        "selfHasSoulCore" in effect.condition
    ) {
        const has = selfHasSoulCore(board, source) || ((source.waiting?.kind === "destroy" || source.waiting?.kind === "vanish") && source.waiting.soulCoreAtLeave === true)
        if (has !== effect.condition.selfHasSoulCore) return false
    }
    // condition の { soulCoreIn } も同じ形でここで読む（F5。継続の器 levelCostMod に条件欄を足すだけで
    // 済むようにする。誘発・起動・globalConstraint の同名条件は各読み側でも見るが二重確認になるだけ）
    if (effect.condition !== null && typeof effect.condition === "object" && "soulCoreIn" in effect.condition) {
        const spec = (effect.condition as { soulCoreIn?: SoulCoreZoneCond }).soulCoreIn
        if (spec !== undefined && !soulCoreInZone(board, pid, spec)) return false
    }
    // condition の { selfLinedUp } も同じ形でここで読む（N9。マイユニットで並べられている間だけ）
    if (effect.condition !== null && typeof effect.condition === "object" && "selfLinedUp" in effect.condition) {
        if (!source.linedUpUntilAttackEnd) return false
    }
    if (effect.condition !== null && typeof effect.condition === "object" && "braveBothSlots" in effect.condition) {
        const filter = (effect.condition as { braveBothSlots?: TargetFilter }).braveBothSlots
        if (filter !== undefined && !braveBothSlotsMet(board, pid, source, filter)) return false
    }
    if (!board.players[pid].field.nexuses.includes(source)) return true
    return !nexusEffectsStopped(board, pid, source) && !nexusEffectsDisabledFor(board, pid, source, effect)
}


// N10（BSC23-034-2）：その個体について無効化された相手の継続効果か（発生源個体＋effectId で突合）
export function continuousNegatedFor(board: Board, inst: CardInstance, sourceInstanceId: string, effectId: string): boolean {
    const rec = inst.negatedOpponentContinuous
    return rec !== undefined && rec.turn === board.turn && rec.keys.includes(`${sourceInstanceId}:${effectId}`)
}

// 【合体時】（whileCombined）のゲート。合体していれば通る。合体していなくても、
// combinedEffectsUsable の付与を受けていれば通る（BS30-X08-4。Q20532：Lv は別に
// effectActiveAtLevel が見るので無視できず、instIsCombined は変えないので対象は
// 合体アルティメットとしては扱われない）。"left"/"right" は異魔神ブレイヴの左右合体時（Q566）。
// host が渡っていればそのホストの該当枠、無ければいずれかのホストの該当枠で合体しているかで判定する。
// 直接チェックを書く場所はここを通すこと
export function combinedGateOk(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    effect: { whileCombined?: WhileCombined },
    host?: CardInstance,
): boolean {
    const wc = effect.whileCombined
    if (wc === undefined) return true
    if (wc === "left" || wc === "right") {
        if (host !== undefined && host.instanceId !== inst.instanceId) {
            return (host.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId && r.slot === wc)
        }
        if (inst.braveCombined === true) {
            return battlers(board.players[pid]).some((h) =>
                (h.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId && r.slot === wc),
            )
        }
        return (inst.braveRefs ?? []).some((r) => r.slot === wc)
    }
    if (instIsCombined(inst)) return true
    return hasCombinedEffectsUsable(board, pid, inst)
}

// effectActiveOn（Lv＋【合体時】）の盤面版。effectActiveOn を直接呼ぶ場所はこちらへ寄せる
export function effectActiveOnBoard(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    effect: { levels: number[] | null; whileCombined?: WhileCombined; kind?: string; trigger?: string },
    level: number,
    host?: CardInstance,
): boolean {
    return effectActiveAtLevel(effect.levels, level) && combinedBraveEntryOk(inst, effect) && combinedGateOk(board, pid, inst, effect, host)
}

const combinedUsableInFlight = new Set<string>()

// inst が combinedEffectsUsable の付与（constraintGrant）を受けているか。
// 付与の走査そのものは activeConstraints に任せ、ここでは候補が場に無いときの
// 高い走査を避けるための下見と、付与元自身の【合体時】ゲートがここへ戻ってくる
// 循環の遮断だけを行う（合体していない者同士が互いに付与し合っても発揮しない）
export function hasCombinedEffectsUsable(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    if (combinedUsableInFlight.has(inst.instanceId)) return false
    // ガードは下見の走査より前に立てる。effectSources 自体が timedPlayerRules 経由で
    // whileEntryHolds → entryActive → ここへ戻ってくることがある（BS26-045 の火入れで発覚）
    combinedUsableInFlight.add(inst.instanceId)
    try {
        let candidate = false
        for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
            for (const source of effectSources(board, ownerPid)) {
                for (const e of card(source.cardId).effects) {
                    if (e.kind === "constraintGrant" && e.constraint.type === "combinedEffectsUsable") candidate = true
                    if (source.instanceId === inst.instanceId && e.kind === "constraint" && e.constraint.type === "combinedEffectsUsable") candidate = true
                }
            }
        }
        if (!candidate) return false
        return activeConstraints(board, pid, inst).some((c) => c.type === "combinedEffectsUsable")
    } finally {
        combinedUsableInFlight.delete(inst.instanceId)
    }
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
    "trashReturnAtStep",
    "trashReturnOnNameSummoned",
    "trashReturnOnOwnHeavyExhaust",
    "trashReturnOnOwnKeywordSpiritDestroyed",
    "trashReturnOnOwnSpiritDestroyed",
    "trashReturnOnShoraiSummon",
    "trashReturnOnOwnBurstActivated",
    "trashSummonAtEndStep",
    "trashSummonOnNameSummoned",
    "handDrawStepBonus",
    "freeSummonFromHand",
    "freeSummonFromHandOnDiscardedByOpponent",
    "freeSummonFromHandOnLifeDamaged",
    "freeSummonFromHandOnOwnDeckMill",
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

// 見出し『自分のアタックステップ』／『相手のアタックステップ』のエントリ。aura は aura.phaseTurn、そのほかの継続は phaseTurn、誘発・ステップ誘発は直下の phase/turn（step 誘発は step）で書かれている
function isAttackStepEntry(effect: { phaseTurn?: { phase?: Phase; turn?: TurnSide }; phase?: Phase; turn?: "own" | "opponent" | "both"; step?: string; aura?: { phaseTurn?: { phase?: Phase; turn?: TurnSide } } }, turn: "own" | "opponent"): boolean {
    const t = effect.phaseTurn ?? effect.aura?.phaseTurn
    if (t?.phase === "attack" && t.turn === turn) return true
    return (effect.phase === "attack" || effect.step === "attack") && effect.turn === turn
}

// whileEntry つきの記録（宣言時の処理に続く BP+ など）は、置いた誘発エントリが今も有効な間だけ効く。
// 発生源が場を離れた・Lv や合体が外れた・効果が止められたら、記録は残っていても効かない（戻れば効く）
export function whileEntryHolds(board: Board, r: Pick<TimedRecord, "ownerPid" | "whileEntry" | "target" | "whileTargetMatches">): boolean {
    if (!whileTargetHolds(board, r)) return false
    const w = r.whileEntry
    if (w === undefined) return true
    const source = effectSources(board, r.ownerPid).find((s) => s.instanceId === w.sourceInstanceId)
    const effect = source ? card(source.cardId).effects.find((e) => e.id === w.effectId) : undefined
    return source !== undefined && effect !== undefined && entryActive(board, r.ownerPid, source, effect as Parameters<typeof entryActive>[3], currentLevel(source).level)
}

// whileTargetMatches つきの記録は、対象の個体が今その絞りに合う間だけ効く（Q20910：指定した相手が BP6000以下でなくなったらブロックできる）。
// 絞りの BP を読むと実効BPの計算が期間つき記録をまた読むので、その読み直しの間はこの種類の記録を「効いている」とみなす。
// BP を変える中身（bp・bpAs など）にこの欄を書くと値が循環するので書かない
let checkingTarget = false
function whileTargetHolds(board: Board, r: Pick<TimedRecord, "target" | "whileTargetMatches">): boolean {
    const f = r.whileTargetMatches
    if (f === undefined || checkingTarget || r.target.kind !== "instance") return true
    const id = r.target.instanceId
    const pid = (["p1", "p2"] as const).find((p) => battlers(board.players[p]).some((s) => s.instanceId === id))
    const inst = pid === undefined ? undefined : battlers(board.players[pid]).find((s) => s.instanceId === id)
    if (pid === undefined || inst === undefined) return true
    checkingTarget = true
    try {
        return matchesTarget(board, pid, inst, f)
    } finally {
        checkingTarget = false
    }
}
