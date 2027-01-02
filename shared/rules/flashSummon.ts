// フラッシュタイミングでの手札召喚（【神速】／【ソウル神速】／flashSummonFromHand）の共通判定。
// サーバー（RuleValidator・GameEngine）とクライアント（hand・play・paying・payStages・payInput）が同じ式を使う
import type { CardData, CardInstance, CardPick, Color, EffectDef, Keyword, PaySource, PlayerId } from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { sokuPayableInstanceIds } from "./activation"
import { isAttacking } from "./battleSides"
import { checkAuraCondition } from "./bp"
import { matchesPick } from "./cardPick"
import { globalConstraintWindowOpen, ownHandKeyword, trashCardEffectsDisabled, trashFrozen, zoneSpiritEffectsDisabled } from "./constraints"
import { normalCoresOn, normalTrashOf } from "./coreGate"
import { grandwalkerCoreCapacity, matchingGrandwalkers } from "./grandwalker"
import { activeFlashSummonFromHand, flashSummonFromHandConditionMet, hasHandKeywordGrant } from "./keywordState"
import { currentLevel, effectSources, hasKeyword } from "./level"
import { entryActive } from "./effectStop"
import { matchesTarget } from "./targetFilter"
import { combatants } from "./tenshin"

export type FlashHandSummonKind = "soku" | "soulSoku" | "flashEffect"

// 【ソウル神速】（Q16766）や flashSummonFromHand（【雷神速】Q6291・【神速封印】Q16829）は
// 【神速】として扱わないため、呼び出し側が支払い・誘発の分岐に使えるよう種別で返す
export function flashHandSummonKind(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): FlashHandSummonKind | null {
    if (!board.isFlashTiming) return null
    const c = card(cardId)
    if (c.type !== "spirit" && c.type !== "brave" && c.type !== "ultimate") return null
    if (zone === "tegamotoFaceDown") {
        return activeFlashSummonFromHand(board, pid, cardId, "tegamotoFaceDown") !== undefined ? "flashEffect" : null
    }
    const player = board.players[pid]
    const hasTempSoku = (player.tempHandKeywordGrants ?? []).some((g) => g.cardId === cardId && g.keyword === "soku")
    const hasFieldSoku = hasHandKeywordGrant(board, pid, c, "soku")
    const staticSoku = ownHandKeyword(board, cardId, "soku")
    const grantedSoku = (hasTempSoku || hasFieldSoku) && !zoneSpiritEffectsDisabled(board, cardId)
    if (staticSoku || grantedSoku) return "soku"
    if (board.phase === "attack" && ownHandKeyword(board, cardId, "soulSoku")) return "soulSoku"
    if (activeFlashSummonFromHand(board, pid, cardId, zone) !== undefined) return "flashEffect"
    return null
}

// flashSummonFromHand が効果名に「神速」を含む効果（《神速封印》等）か（Q22778）
export function isShinsokuNamedFlashSummon(cardId: string): boolean {
    return /フラッシュ\s*[【《][^】》]*神速[^】》]*[】》]/.test(card(cardId).effect)
}

// flashSummonFromHand のエントリがフラッシュ効果か（見出しに「フラッシュ」があるか）。
// サーバー判定（RuleValidator）と画面の一覧（handUsage）が同じ欄を読む。種類では決めない
// （BS53-X04 は見出しが無く「フラッシュタイミングで」だけなので、フラッシュ効果ではない。Q8430）
export function flashSummonEntryIsFlashEffect(cardId: string, effectId: string): boolean {
    const entry = card(cardId).effects.find((e) => e.kind === "flashSummonFromHand" && e.id === effectId)
    return entry?.kind === "flashSummonFromHand" ? entry.flashEffect : true
}

// 効果名に「神速」を含む効果（【神速】【ソウル神速】【烈神速】【雷神速】《神速封印》）を持つか（Q26205。効果文の本文中の言及は含めない）
export function hasShinsokuNamedEffect(cardId: string): boolean {
    return card(cardId).effects.some(
        (e) =>
            (e.kind === "keyword" && (e.keyword === "soku" || e.keyword === "soulSoku" || e.keyword === "resshinsoku")) ||
            (e.kind === "flashSummonFromHand" && (e.keyword === "fuuin" || e.keyword === "raishinsoku")),
    )
}

// メインステップで神速・神速封印を選んだとき、リザーブ扱いで支払えるフィールド個体IDの集合（BS39-062・Q22778）
export function mainStepReservePayableIds(
    board: Board,
    pid: PlayerId,
    modeKind: "soku" | "flashSummon",
    cardId: string,
): Set<string> {
    if (modeKind === "soku") return sokuPayableInstanceIds(board, pid, "soku")
    return isShinsokuNamedFlashSummon(cardId) ? sokuPayableInstanceIds(board, pid, "shinsokuName") : new Set()
}

// 【ソウル神速】の[ソウルコア]配置と支払い元チェック（sokuPaySourceGrant の shinsokuName 例外を含む。Q22778）
export function soulSokuPayError(
    board: Board,
    pid: PlayerId,
    paySources: PaySource[] | undefined,
    placeSoulCoreFromReserve?: boolean,
): string | null {
    const player = board.players[pid]
    const fromReserve = player.soulCore?.zone === "reserve"
    const aliasIds = sokuPayableInstanceIds(board, pid, "shinsokuName")
    const onAlias = player.soulCore?.zone === "instance" && aliasIds.has(player.soulCore.instanceId)
    if (!fromReserve && !onAlias) return "【ソウル神速】にはリザーブに[ソウルコア]が必要です"
    if (!fromReserve && !(paySources ?? []).some((s) => s.includeSoulCore === true && aliasIds.has(s.instanceId))) {
        return "【ソウル神速】の[ソウルコア]を支払い元に指定してください"
    }
    if (placeSoulCoreFromReserve === true || paySources?.some((s) => s.soulCoreToMaintain === true)) {
        return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
    }
    return null
}

// 【ソウル神速】で通常フィールド（shinsokuName リザーブ扱い個体を除く）から払うコア合計
export function soulSokuNonAliasFieldPay(board: Board, pid: PlayerId, paySources: PaySource[] | undefined): number {
    const aliasIds = sokuPayableInstanceIds(board, pid, "shinsokuName")
    return (paySources ?? []).filter((src) => !aliasIds.has(src.instanceId)).reduce((sum, src) => sum + src.count, 0)
}

// フラッシュ召喚時のフィールド支払い元制限。null＝制限なし、Set＝支払い元として使えるフィールド個体IDの集合（空集合＝リザーブ限定）
export function flashSummonPayableInstanceIds(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): Set<string> | null {
    const kind = flashHandSummonKind(board, pid, cardId, zone)
    if (kind === "soku") return sokuPayableInstanceIds(board, pid, "soku")
    if (kind === "flashEffect") {
        const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
        if (entry?.payment === "reserveOnly") {
            return isShinsokuNamedFlashSummon(cardId) ? sokuPayableInstanceIds(board, pid, "shinsokuName") : new Set()
        }
    }
    return null
}

// フラッシュ召喚（flashSummonFromHand）による総コスト置換（【雷神速】Q6287）。フラッシュ中のみ有効
export function flashSummonCostAs(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): number | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardData.cardId, zone)
    return entry !== undefined && "costAs" in entry ? entry.costAs : undefined
}

// フラッシュ召喚（flashSummonFromHand）による固定コスト支払い（軽減不可。BS45-058）。フラッシュ中のみ有効
export function flashSummonFixedCost(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): number | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry !== undefined && "fixedCost" in entry ? entry.fixedCost : undefined
}

// メインステップでも使える flashSummonFromHand（【トップガン】Q1415）を effectId 指定で引く
function activeMainStepFlashSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto",
    effectId: string | undefined,
): Extract<EffectDef, { kind: "flashSummonFromHand" }> | undefined {
    if (effectId === undefined || zone !== "hand") return undefined
    if (zoneSpiritEffectsDisabled(board, cardId)) return undefined
    const entry = card(cardId).effects.find((e) => e.kind === "flashSummonFromHand" && e.id === effectId && e.keyword === "topGun")
    if (entry === undefined || entry.kind !== "flashSummonFromHand") return undefined
    return flashSummonFromHandConditionMet(board, pid, cardId, entry, zone) ? entry : undefined
}

// flashSummonFromHand のエントリが payment:"reserveOnly" か（メインステップでのリザーブ限定判定をサーバーとUIで揃える）
export function flashSummonEntryIsReserveOnly(cardId: string, effectId: string): boolean {
    const entry = card(cardId).effects.find((e) => e.kind === "flashSummonFromHand" && e.id === effectId)
    return entry?.kind === "flashSummonFromHand" && entry.payment === "reserveOnly"
}

// フラッシュ召喚（flashSummonFromHand）による独自コスト＋軽減支払い（【武力介入】Q1235〜Q1239・【トップガン】Q1409〜Q1415）。
// フラッシュ中は常時、メインステップは effectId を明示した【トップガン】召喚時のみ有効
export function flashSummonOwnCost(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
    effectId?: string,
): { total: number; reduction: Color[] } | undefined {
    const entry = board.isFlashTiming
        ? activeFlashSummonFromHand(board, pid, cardId, zone)
        : activeMainStepFlashSummon(board, pid, cardId, zone, effectId)
    if (entry === undefined || (effectId !== undefined && entry.id !== effectId)) return undefined
    return "ownCost" in entry ? entry.ownCost : undefined
}

// C15A-8（CB15-025）：フラッシュ召喚（flashSummonFromHand）による軽減シンボル全充足。フラッシュ中のみ有効
export function flashSummonFullReduction(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): boolean {
    if (!board.isFlashTiming) return false
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry !== undefined && "fullReduction" in entry && entry.fullReduction === true
}

// F54C-10（BS54-X06・Q8556）：flashSummonFromHand の召喚時トラッシュ除外コスト軽減の仕様（フラッシュ中のみ有効）
export function flashSummonTrashExcludeCostMod(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): { pick: CardPick; max: number; amountPerCard: number } | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry !== undefined && "trashExcludeCostMod" in entry ? entry.trashExcludeCostMod : undefined
}

// F54C-10：トラッシュから除外してコストを変えられる候補のインデックス一覧
export function flashSummonTrashExcludeCandidates(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): number[] {
    const spec = flashSummonTrashExcludeCostMod(board, pid, cardId, zone)
    if (!spec) return []
    const trash = board.players[pid].trashCards
    const out: number[] = []
    for (let i = 0; i < trash.length; i++) {
        const cid = trash[i]!
        if (trashFrozen(board, pid, cid)) continue
        if (matchesPick(cid, spec.pick, undefined, cardId, board, pid, "trash")) out.push(i)
    }
    return out
}

// F54C-10：除外枚数ぶんの総コスト増減（軽減シンボル適用前に足す値。負の値でコスト減）
export function flashSummonTrashExcludeCostDelta(
    board: Board,
    pid: PlayerId,
    cardId: string,
    excludeCount: number,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): number {
    if (excludeCount <= 0) return 0
    const spec = flashSummonTrashExcludeCostMod(board, pid, cardId, zone)
    if (!spec) return 0
    return Math.min(excludeCount, spec.max) * spec.amountPerCard
}

// F54C-10（BS54-X06・Q8556）：フラッシュ召喚のトラッシュ除外指定を検証し、適用するコスト増減を返す
export function validateFlashTrashExcludeIndices(
    board: Board,
    pid: PlayerId,
    cardId: string,
    isFlashSummonMode: boolean,
    indices: number[],
    exReductionTrashIndices: number[] | undefined,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): { error: string } | { costDelta: number } {
    const mod = isFlashSummonMode ? flashSummonTrashExcludeCostMod(board, pid, cardId, zone) : undefined
    if (mod === undefined) return { error: "この召喚ではトラッシュのカードを除外してコストを下げられません" }
    if (indices.length > mod.max) return { error: `トラッシュから除外できる枚数は${mod.max}枚までです` }
    const candidates = flashSummonTrashExcludeCandidates(board, pid, cardId, zone)
    const seen = new Set<number>()
    for (const idx of indices) {
        if (!candidates.includes(idx)) return { error: "指定したトラッシュのカードはこの効果で除外できません" }
        if (seen.has(idx)) return { error: "同じカードを重複して指定しています" }
        if (exReductionTrashIndices?.includes(idx)) return { error: "同じトラッシュのカードを二重に除外できません" }
        seen.add(idx)
    }
    return { costDelta: indices.length * mod.amountPerCard }
}

// W49-5（BS49-025）：flashSummonFromHand の「かわりに創界神ネクサスからNコストをボイドに支払って召喚」に使える創界神ネクサス一覧
export function flashSummonGrandwalkerPaySources(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): { effectId: string; count: number; to: "void"; sources: CardInstance[] } | null {
    if (!board.isFlashTiming) return null
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    if (entry === undefined || !("orGrandwalkerCost" in entry)) return null
    const { pick, count, to } = entry.orGrandwalkerCost
    // ボイド送りなので[ソウルコア]は数えない（Q22727）。コストの支払いのため grandwalkerCoreFloorByOpponent は止めない
    const sources = matchingGrandwalkers(board, pid, pick)
        .filter((m) => normalCoresOn(board.players[m.pid], m.inst) >= count)
        .map((m) => m.inst)
    return { effectId: entry.id, count, to, sources }
}

// 【音速】（#2525・BS51-031・037・038）：召喚コストをリザーブか pick に合う創界神ネクサスのコア（ボイド行き）で支払う形。
// 操作（GameAction.grandwalkerPay）の検証・合計・候補はここ1か所で見る（サーバー・画面・召喚可否判定で共有）
export interface GrandwalkerPayEntry {
    instanceId: string
    count: number
}

export type ReserveOrGrandwalkerEffect = Extract<EffectDef, { kind: "flashSummonFromHand"; payment: "reserveOrGrandwalker" }>

// いま有効な【音速】のエントリ（無ければ undefined）
export function reserveOrGrandwalkerEffect(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): ReserveOrGrandwalkerEffect | undefined {
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry?.payment === "reserveOrGrandwalker" ? entry : undefined
}

// 創界神支払いの合計（RuleValidator・GameEngine・summonPrelude・画面が同じ式を使う）
export function grandwalkerPayTotal(pay: GrandwalkerPayEntry[] | undefined): number {
    return (pay ?? []).reduce((sum, e) => sum + e.count, 0)
}

// 【音速】でフィールドのコアを使える上限：置くコア（Q1026）と余分コスト（Q1028）まで。
// 召喚コストには使えない。判定（RuleValidator）と再支払い（summonPrelude）が同じ式を使う（#2538）
export function onsokuFieldCoreCap(maintainCores: number, surcharge: number): number {
    return maintainCores + surcharge
}

// pick に合う創界神ネクサスのうち、通常コアを持つもの（[ソウルコア]はボイドに置けないので数えない。Q22727）
export function grandwalkerPayCandidates(board: Board, pid: PlayerId, pick: ReserveOrGrandwalkerEffect["grandwalkerPay"]["pick"]): CardInstance[] {
    return matchingGrandwalkers(board, pid, pick)
        .filter((m) => normalCoresOn(board.players[m.pid], m.inst) > 0)
        .map((m) => m.inst)
}

// pick に合う創界神ネクサスから支払える通常コアの合計
export function grandwalkerPayCoresAvailable(board: Board, pid: PlayerId, pick: ReserveOrGrandwalkerEffect["grandwalkerPay"]["pick"]): number {
    return matchingGrandwalkers(board, pid, pick).reduce((sum, m) => sum + normalCoresOn(board.players[m.pid], m.inst), 0)
}

// 創界神支払いの指定の検証。cap＝余分コストを除く召喚コスト（Q1028：余分コストは創界神のコアで払えない）
export function validateGrandwalkerPay(
    board: Board,
    pid: PlayerId,
    pick: ReserveOrGrandwalkerEffect["grandwalkerPay"]["pick"],
    pay: GrandwalkerPayEntry[] | undefined,
    cap: number,
): string | null {
    if (pay === undefined || pay.length === 0) return null
    const candidates = new Map(matchingGrandwalkers(board, pid, pick).map((m) => [m.inst.instanceId, m]))
    const seen = new Set<string>()
    for (const entry of pay) {
        if (seen.has(entry.instanceId)) return "同じ創界神ネクサスを重複して指定しています"
        seen.add(entry.instanceId)
        if (!Number.isInteger(entry.count) || entry.count < 1) return "創界神ネクサスから支払うコア数が不正です"
        const cand = candidates.get(entry.instanceId)
        if (cand === undefined) return "指定した創界神ネクサスはこの召喚コストの支払いに使えません"
        if (entry.count > normalCoresOn(board.players[cand.pid], cand.inst)) return "創界神ネクサスのコアが足りません"
    }
    if (grandwalkerPayTotal(pay) > cap) return "創界神ネクサスのコアで支払えるのは召喚コストまでです（余分コストは支払えません）"
    return null
}

// 【絶対音速】（F5253-22・BS52-X03・Q8263）：通常の召喚コストの支払いに[ソウルコア]を含めるフラッシュ召喚。
// 【音速】としては扱わない
export type NormalWithSoulCoreEffect = Extract<EffectDef, { kind: "flashSummonFromHand"; payment: "normalWithSoulCore" }>

export function normalWithSoulCoreEffect(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): NormalWithSoulCoreEffect | undefined {
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry?.payment === "normalWithSoulCore" ? entry : undefined
}

// F5253-29（BS53-029-e1・Q8346〜Q8349）：【音速】/【絶対音速】を持つカードを召喚するとき、
// 召喚コストすべてを自分のトラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置いて支払える
export type SummonTrashCoreToFieldGrant = Extract<EffectDef, { kind: "summonTrashCoreToFieldGrant" }>

export interface TrashCoreToFieldPayEntry {
    instanceId: string
    count: number
}

// 「お互い、トラッシュのコアをフィールドに置くことができない」（BS21-013 Lv2）が掛かっているか。
// 原因を問わない禁止だけを見る。効果の種類で絞る上限（BS17-063・BS47-095）は、コストの支払いを対象にしない（2026-10-17 ユーザー確認）
function trashToFieldForbidden(board: Board, pid: PlayerId): boolean {
    for (const sourcePid of ["p1", "p2"] as const) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreGainCap") continue
                const c = effect.constraint
                if (c.max !== 0 || c.sourceTypes !== undefined || c.sourceColors !== undefined) continue
                if (!c.from.includes("trash") || !c.to.includes("field")) continue
                if (c.side !== "both" && sourcePid === pid) continue
                if (!entryActive(board, sourcePid, source, effect, level) || !globalConstraintWindowOpen(board, effect, sourcePid)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

export function activeSummonTrashCoreToFieldGrant(
    board: Board,
    pid: PlayerId,
    cardId: string,
): SummonTrashCoreToFieldGrant | undefined {
    if (trashToFieldForbidden(board, pid)) return undefined
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonTrashCoreToFieldGrant") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (board.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            if (!hasKeyword(cardId, effect.keywords)) continue
            noteCoverage(effect, "summonTrashCoreToFieldGrant")
            return effect
        }
    }
    return undefined
}

export function trashCoreToFieldPayTotal(pay: TrashCoreToFieldPayEntry[] | undefined): number {
    return (pay ?? []).reduce((sum, e) => sum + e.count, 0)
}

export function trashCoreToFieldCandidates(
    board: Board,
    pid: PlayerId,
    to: SummonTrashCoreToFieldGrant["to"],
): { inst: CardInstance; kind: "spirit" | "grandwalker"; capacity: number }[] {
    const player = board.players[pid]
    const out: { inst: CardInstance; kind: "spirit" | "grandwalker"; capacity: number }[] = []
    if (to.includes("spirit")) {
        for (const sp of player.field.spirits) out.push({ inst: sp, kind: "spirit", capacity: Infinity })
    }
    if (to.includes("grandwalker")) {
        for (const gw of player.field.grandwalkers) {
            const cap = grandwalkerCoreCapacity(board, pid, gw)
            if (cap > 0) out.push({ inst: gw, kind: "grandwalker", capacity: cap })
        }
    }
    return out
}

export function trashCoreToFieldCapacity(
    board: Board,
    pid: PlayerId,
    to: SummonTrashCoreToFieldGrant["to"],
): number {
    let total = 0
    for (const cand of trashCoreToFieldCandidates(board, pid, to)) {
        if (cand.capacity === Infinity) return Infinity
        total += cand.capacity
    }
    return total
}

// トラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置く支払いの検証（Q8346〜Q8349）。
// exactCost＝軽減後・余分コスト除外の召喚コスト（混ぜ払い不可・軽減必須）
export function validateTrashCoreToFieldPay(
    board: Board,
    pid: PlayerId,
    to: SummonTrashCoreToFieldGrant["to"],
    pay: TrashCoreToFieldPayEntry[] | undefined,
    exactCost: number,
): string | null {
    if (exactCost <= 0) {
        if (pay !== undefined && pay.length > 0) return "軽減後の召喚コストを超える数のコアは置けません"
        return null
    }
    if (normalTrashOf(board.players[pid]) < exactCost) {
        return "トラッシュに[ソウルコア]以外のコアが足りません"
    }
    if (pay === undefined || pay.length === 0) {
        return "トラッシュのコアの置き先（スピリット/創界神ネクサス）を指定してください"
    }
    const candidates = new Map(trashCoreToFieldCandidates(board, pid, to).map((c) => [c.inst.instanceId, c]))
    const seen = new Set<string>()
    for (const entry of pay) {
        if (seen.has(entry.instanceId)) return "同じ対象を重複して指定しています"
        seen.add(entry.instanceId)
        if (!Number.isInteger(entry.count) || entry.count < 1) return "トラッシュから置くコア数が不正です"
        const cand = candidates.get(entry.instanceId)
        if (cand === undefined) return "指定した対象にはトラッシュのコアを置けません"
        if (entry.count > cand.capacity) return "創界神ネクサスに置けるコアの上限を超えています"
    }
    const total = trashCoreToFieldPayTotal(pay)
    if (total < exactCost) return "トラッシュのコアだけで召喚コストすべてを支払う必要があります（ほかの支払い方法とは混ぜられません）"
    if (total > exactCost) return "軽減後の召喚コストを超える数のコアは置けません"
    return null
}

// F5253-29（BS53-029）：トラッシュコア払いの前提（方式・効果有効・混ぜ払い不可）をまとめて検査
export function trashCoreToFieldPrecheck(
    isTrashCoreToField: boolean,
    grant: SummonTrashCoreToFieldGrant | undefined,
    pay: TrashCoreToFieldPayEntry[] | undefined,
    hasOtherPayment: boolean,
): string | null {
    if (!isTrashCoreToField && pay !== undefined && pay.length > 0) {
        return "この召喚ではトラッシュのコアを置いて召喚コストを支払えません"
    }
    if (isTrashCoreToField && grant === undefined) {
        return "トラッシュのコアを置いて召喚コストを支払えません"
    }
    if (isTrashCoreToField && hasOtherPayment) {
        return "トラッシュのコアを置く支払い方ではほかの支払い方法と混ぜられません"
    }
    return null
}

// フラッシュ召喚（flashSummonFromHand）で使われているキーワード（【武力介入】・【トップガン】等）
export function flashSummonKeyword(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
    effectId?: string,
): Keyword | undefined {
    const entry = board.isFlashTiming
        ? activeFlashSummonFromHand(board, pid, cardId, zone)
        : activeMainStepFlashSummon(board, pid, cardId, zone, effectId)
    if (entry === undefined || (effectId !== undefined && entry.id !== effectId)) return undefined
    return entry.keyword
}

// フラッシュ召喚（flashSummonFromHand payment:"free" / "freeExhaustOwnNexus"）による無償召喚か（BS35-033・CB13-031(A)。余分コストは別に加算）
export function isFlashFreeSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): boolean {
    if (!board.isFlashTiming) return false
    const payment = activeFlashSummonFromHand(board, pid, cardId, zone)?.payment
    return payment === "free" || payment === "freeExhaustOwnNexus"
}

export function isFlashHandSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) !== null
}

export function isSokuHandSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) === "soku"
}

export function isSoulSokuSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) === "soulSoku"
}

// F1012-20（BSC20-006／CB04-034／CB10-067）：トラッシュにあるカード自身が持つフラッシュ召喚（kind:"flashSummonFromTrash"）の
// いま有効なエントリを返す。サーバー（trashSummon.ts）とクライアントUI（play.ts）が同じ関数を見る
export function activeFlashSummonFromTrash(
    board: Board,
    pid: PlayerId,
    cardId: string,
): Extract<EffectDef, { kind: "flashSummonFromTrash" }> | null {
    if (!board.isFlashTiming) return null
    if (board.battle && board.priorityPlayer !== pid) return null
    if (trashCardEffectsDisabled(board, cardId, pid)) return null
    const me = board.players[pid]
    for (const effect of card(cardId).effects) {
        if (effect.kind !== "flashSummonFromTrash") continue
        if (board.phase !== effect.phaseTurn.phase) continue
        if (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
        if (effect.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
        if (effect.payRequirement === "fixed") {
            const opp: PlayerId = pid === "p1" ? "p2" : "p1"
            const ok = board.players[opp].field.spirits.some((s) => matchesTarget(board, opp, s, effect.opponentSpiritFilter))
            if (!ok) continue
        }
        if (effect.condition !== undefined && !checkAuraCondition(board, pid, effect.condition)) continue
        if (effect.onceScope === "name" && me.onceByNameUsed?.[card(cardId).name + effect.id.slice(effect.id.lastIndexOf("-e"))] === board.turn) continue
        if (effect.ownBattler !== undefined) {
            if (!board.battle) continue
            const blockerIds = battleBlockerIds(board.battle)
            const battlerOk = combatants(me).some(
                (b) =>
                    (isAttacking(board, b.instanceId) || blockerIds.includes(b.instanceId)) &&
                    matchesTarget(board, pid, b, effect.ownBattler!),
            )
            if (!battlerOk) continue
        }
        return effect
    }
    return null
}

