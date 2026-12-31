// フラッシュタイミングでの手札召喚（【神速】／【ソウル神速】／flashSummonFromHand）の共通判定。
// サーバー（RuleValidator・GameEngine）とクライアント（hand・play・paying・payStages・payInput）が同じ式を使う
import type { CardData, CardInstance, Color, EffectDef, Keyword, PaySource, PlayerId } from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { sokuPayableInstanceIds } from "./activation"
import { isAttacking } from "./battleSides"
import { ownHandKeyword, trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "./constraints"
import { normalCoresOn } from "./coreGate"
import { matchingGrandwalkers } from "./grandwalker"
import { activeFlashSummonFromHand, hasHandKeywordGrant } from "./keywordState"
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

// フラッシュ召喚（flashSummonFromHand）による独自コスト＋軽減支払い（【武力介入】Q1235〜Q1239）。フラッシュ中のみ有効
export function flashSummonOwnCost(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
): { total: number; reduction: Color[] } | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry !== undefined && "ownCost" in entry ? entry.ownCost : undefined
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

// フラッシュ召喚（flashSummonFromHand）で使われているキーワード（【武力介入】等）。フラッシュ中のみ有効
export function flashSummonKeyword(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
): Keyword | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
    return entry !== undefined ? entry.keyword : undefined
}

// フラッシュ召喚（flashSummonFromHand payment:"free"）による無償召喚か（BS35-033。余分コストは別に加算）
export function isFlashFreeSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): boolean {
    if (!board.isFlashTiming) return false
    return activeFlashSummonFromHand(board, pid, cardId, zone)?.payment === "free"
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

