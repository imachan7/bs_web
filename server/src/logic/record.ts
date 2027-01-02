// 「直前のアクションで動いたカード」の記録（if の cond.last・カウンタ lastMoved/lastCost・sameCostAsLast が読む）。
// 効果ごとの枠（recordScope）に分けて持つ。中断しても、ステップの間に別の効果が挟まっても混ざらないため（IF_UNIFY.md §6）
import type { CardData, CardType, GameState, PlayerId } from "../type"
import { activeOncePerTurnMagicSources, type OncePerTurnMagicUseKind } from "../../../shared/cost"
import { randomId } from "../../../shared/randomId"

export function newRecordScope(): string {
    return randomId()
}

export function currentRecordScope(state: GameState): string {
    return state.recordScope ?? ""
}

// scope は書く側が**開始時に控えた**枠を渡す（途中の誘発が recordScope を変えても自分の枠に書くため）
export function recordMoved(state: GameState, cardIds: string[], scope: string = currentRecordScope(state)): void {
    state.lastMoved = { ...(state.lastMoved ?? {}), [scope]: cardIds }
}

// 効果で場から移すスピリットの、待機状態に入ったときのコスト（「この効果で〜を戻したとき」の続きは待機中に解決するので、
// 合体スピリットはブレイヴを残すかを選ぶ前＝ホスト＋ブレイヴの合計。2026-09-28 ユーザー確認。RESUME_STACK §271 の破壊と同じ）
export function recordLeftCost(state: GameState, cardId: string, cost: number, scope: string = currentRecordScope(state)): void {
    state.lastLeftCosts = { ...(state.lastLeftCosts ?? {}), [scope]: { ...(state.lastLeftCosts?.[scope] ?? {}), [cardId]: cost } }
}

export function lastLeftCostOf(state: GameState, cardId: string, scope: string = currentRecordScope(state)): number | undefined {
    return state.lastLeftCosts?.[scope]?.[cardId]
}

export function recordLeftBp(state: GameState, cardId: string, bp: number, scope: string = currentRecordScope(state)): void {
    state.lastLeftBps = { ...(state.lastLeftBps ?? {}), [scope]: { ...(state.lastLeftBps?.[scope] ?? {}), [cardId]: bp } }
}

export function lastLeftBpOf(state: GameState, cardId: string, scope: string = currentRecordScope(state)): number | undefined {
    return state.lastLeftBps?.[scope]?.[cardId]
}

export function recordLeftCombined(state: GameState, combined: boolean, scope: string = currentRecordScope(state)): void {
    state.lastLeftCombined = { ...(state.lastLeftCombined ?? {}), [scope]: combined }
}

export function lastLeftCombinedOf(state: GameState, scope: string = currentRecordScope(state)): boolean {
    return state.lastLeftCombined?.[scope] === true
}

export function lastMovedOf(state: GameState, scope: string = currentRecordScope(state)): string[] {
    return state.lastMoved?.[scope] ?? []
}

// pay が「好きなだけ払う」の上限を探すときだけ、カウンタ lastMoved／lastCores に仮の値を入れて then を判定する（COST_MODEL §1。2026-09-27 ユーザー確認：後半が解決しきれない数は選べない）
let probe: number | undefined
export function withMovedProbe<T>(n: number, f: () => T): T {
    probe = n
    try {
        return f()
    } finally {
        probe = undefined
    }
}

export function lastMovedCount(state: GameState): number {
    return probe ?? lastMovedOf(state).length
}

export function recordCores(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastCores = { ...(state.lastCores ?? {}), [scope]: n }
}

// placeCores が実際に置いたコアの数（BS25-X03-2「コアが1個以上置かれたら」・BS45-075「ライフに置ける。そうしたとき」）
export function recordPlacedCores(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastPlacedCores = { ...(state.lastPlacedCores ?? {}), [scope]: n }
}

export function lastPlacedCoresOf(state: GameState, scope: string = currentRecordScope(state)): number {
    return state.lastPlacedCores?.[scope] ?? 0
}

export function resetPlacedCoresByInstance(state: GameState, scope: string = currentRecordScope(state)): void {
    state.lastPlacedCoresByInstance = { ...(state.lastPlacedCoresByInstance ?? {}), [scope]: {} }
}

export function addPlacedCoresOnInstance(state: GameState, instanceId: string, added: number, scope: string = currentRecordScope(state)): void {
    if (added <= 0) return
    const prev = state.lastPlacedCoresByInstance?.[scope] ?? {}
    state.lastPlacedCoresByInstance = {
        ...(state.lastPlacedCoresByInstance ?? {}),
        [scope]: { ...prev, [instanceId]: (prev[instanceId] ?? 0) + added },
    }
}

export function lastPlacedCoresByInstanceOf(state: GameState, scope: string = currentRecordScope(state)): Record<string, number> {
    return state.lastPlacedCoresByInstance?.[scope] ?? {}
}

export function recordGrandwalkerCores(state: GameState, n: number): void {
    state.lastGrandwalkerCores = { ...(state.lastGrandwalkerCores ?? {}), [currentRecordScope(state)]: n }
}

export function lastGrandwalkerCoresOf(state: GameState): number {
    return probe ?? state.lastGrandwalkerCores?.[currentRecordScope(state)] ?? 0
}

export function recordEmptiedSpirits(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastEmptiedSpirits = { ...(state.lastEmptiedSpirits ?? {}), [scope]: n }
}

export function lastEmptiedSpiritsOf(state: GameState, scope: string = currentRecordScope(state)): number {
    return state.lastEmptiedSpirits?.[scope] ?? 0
}

export function recordMovedSoulCoreToTrash(state: GameState, moved: boolean, scope: string = currentRecordScope(state)): void {
    state.lastMovedSoulCoreToTrash = { ...(state.lastMovedSoulCoreToTrash ?? {}), [scope]: moved }
}

export function lastMovedSoulCoreToTrashOf(state: GameState, scope: string = currentRecordScope(state)): boolean {
    return state.lastMovedSoulCoreToTrash?.[scope] === true
}

export function recordAllTargetedDiscarded(state: GameState, ok: boolean, scope: string = currentRecordScope(state)): void {
    state.lastAllTargetedDiscarded = { ...(state.lastAllTargetedDiscarded ?? {}), [scope]: ok }
}

export function lastAllTargetedDiscardedOf(state: GameState, scope: string = currentRecordScope(state)): boolean {
    return state.lastAllTargetedDiscarded?.[scope] === true
}

// オープンしたカードの手札回収の記録。発生源を分ける（B35-1・BSC35-001 Q12355）：
// "thisEffect"＝この効果自身の moveCards／残りの手札行き。"other"＝オープンされたカード自身の
// openedBy・場の継続効果の追加回収・残りの行き先を置き換える継続効果。"reset"＝revealOpen の開始で両方消す
export function recordRevealedAddedToHand(state: GameState, source: "thisEffect" | "other" | "reset", scope: string = currentRecordScope(state)): void {
    if (source === "reset") {
        state.lastRevealedAddedToHand = { ...(state.lastRevealedAddedToHand ?? {}), [scope]: false }
        state.lastRevealedAddedToHandByThisEffect = { ...(state.lastRevealedAddedToHandByThisEffect ?? {}), [scope]: false }
        return
    }
    state.lastRevealedAddedToHand = { ...(state.lastRevealedAddedToHand ?? {}), [scope]: true }
    if (source === "thisEffect") {
        state.lastRevealedAddedToHandByThisEffect = { ...(state.lastRevealedAddedToHandByThisEffect ?? {}), [scope]: true }
    }
}

export function lastRevealedAddedToHandOf(state: GameState, source: "any" | "thisEffect", scope: string = currentRecordScope(state)): boolean {
    return source === "thisEffect"
        ? state.lastRevealedAddedToHandByThisEffect?.[scope] === true
        : state.lastRevealedAddedToHand?.[scope] === true
}

// 直前の removeCores で消滅待機になった個体。待機の間は場に居るので、後続のアクションが今の状態（コスト・種類）で絞り込める
export function recordVanished(state: GameState, ids: string[], scope: string = currentRecordScope(state)): void {
    state.lastVanished = { ...(state.lastVanished ?? {}), [scope]: ids }
}

export function lastVanishedOf(state: GameState, scope: string = currentRecordScope(state)): string[] {
    return state.lastVanished?.[scope] ?? []
}

export function recordDrawn(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastDrawn = { ...(state.lastDrawn ?? {}), [scope]: n }
}

export function recordNexusCost(state: GameState, cost: number, scope: string = currentRecordScope(state)): void {
    state.lastNexusCost = { ...(state.lastNexusCost ?? {}), [scope]: cost }
}

export function lastNexusCostOf(state: GameState): number {
    return state.lastNexusCost?.[currentRecordScope(state)] ?? 0
}

export function recordDestroyedCount(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastDestroyedCount = { ...(state.lastDestroyedCount ?? {}), [scope]: n }
}

export function lastDestroyedCountOf(state: GameState): number {
    return probe ?? state.lastDestroyedCount?.[currentRecordScope(state)] ?? 0
}

export function recordDestroyedSymbols(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastDestroyedSymbols = { ...(state.lastDestroyedSymbols ?? {}), [scope]: n }
}

export function lastDestroyedSymbolsOf(state: GameState): number {
    return probe ?? state.lastDestroyedSymbols?.[currentRecordScope(state)] ?? 0
}

export function recordDestroyedLevel(state: GameState, n: number, scope: string = currentRecordScope(state)): void {
    state.lastDestroyedLevel = { ...(state.lastDestroyedLevel ?? {}), [scope]: n }
}

export function lastDestroyedLevelOf(state: GameState): number {
    return probe ?? state.lastDestroyedLevel?.[currentRecordScope(state)] ?? 0
}

export function recordDestroyedFamilies(state: GameState, families: string[], scope: string = currentRecordScope(state)): void {
    state.lastDestroyedFamilies = { ...(state.lastDestroyedFamilies ?? {}), [scope]: [...new Set(families)] }
}

export function lastDestroyedFamiliesOf(state: GameState, scope: string = currentRecordScope(state)): string[] {
    return state.lastDestroyedFamilies?.[scope] ?? []
}

export function lastDrawnCount(state: GameState): number {
    return probe ?? state.lastDrawn?.[currentRecordScope(state)] ?? 0
}

export function lastCoresCount(state: GameState): number {
    return probe ?? state.lastCores?.[currentRecordScope(state)] ?? 0
}

// 直前に疲労させた個体（カードは動かないので lastMoved とは別に instanceId で持つ）
export function recordTargets(state: GameState, instanceIds: string[], scope: string = currentRecordScope(state)): void {
    state.lastTargets = { ...(state.lastTargets ?? {}), [scope]: instanceIds }
}

// このターンのマジック使用（回数は magicRestriction 用、カードIDは26系「このターンに【X】を持つマジックカードを使用していたなら」用）
// マジックの使用の記録（手札からの使用と、効果による使用が共有する）。直前の使用・使用回数・カード名ごとのターンに1回
export function recordOncePerTurnByName(state: GameState, pid: PlayerId, cardName: string, keySuffix: string): void {
    ;((state.magicEffectsUsedByName ??= {})[pid] ??= []).push(`${cardName}|${keySuffix}`)
}

export function recordMagicUse(state: GameState, pid: PlayerId, card: CardData, timing: "main" | "flash"): void {
    // 解決中の効果から returnLastUsedMagicToHand がこの使用自身を見えるように、使用の時点で記録する（BS19-102）
    state.lastMagicUsed = { pid, cardId: card.cardId }
    recordMagicUsed(state, pid, card.cardId)
    if (card.effects.some((e) => e.kind === "magic" && e.timing === timing && e.oncePerTurnByName)) {
        recordOncePerTurnByName(state, pid, card.name, timing)
    }
}

// 今有効な restriction:"oncePerTurnAll" の発生源の個体ごとに使用回数を1足す（Q1911・Q2055・Q3027）
function bumpOncePerTurnMagicCount(state: GameState, pid: PlayerId, useKind: OncePerTurnMagicUseKind): void {
    const seen = new Set<string>()
    for (const { source } of activeOncePerTurnMagicSources(state, useKind)) {
        if (seen.has(source.instanceId)) continue
        seen.add(source.instanceId)
        const prev = source.oncePerTurnMagicCount
        const next = prev !== undefined && prev.turn === state.turn ? { ...prev } : { turn: state.turn, p1: 0, p2: 0 }
        next[pid] += 1
        source.oncePerTurnMagicCount = next
    }
}

export function recordMagicUsed(state: GameState, pid: PlayerId, cardId: string): void {
    state.magicUsedThisTurn[pid] = (state.magicUsedThisTurn[pid] ?? 0) + 1
    state.magicIdsUsedThisTurn = { ...(state.magicIdsUsedThisTurn ?? {}), [pid]: [...(state.magicIdsUsedThisTurn?.[pid] ?? []), cardId] }
    if (state.battle !== null) {
        state.battle.usedMagics = [...(state.battle.usedMagics ?? []), { pid, cardId }]
    }
    bumpOncePerTurnMagicCount(state, pid, "magic")
}

// このターンの手札【アクセル】使用回数（F15。BS40-064 Lv2「お互い、ターンに1回しか手札の【アクセル】を使用できない」用）
export function recordAccelUsed(state: GameState, pid: PlayerId): void {
    state.accelUsedThisTurn[pid] = (state.accelUsedThisTurn[pid] ?? 0) + 1
    bumpOncePerTurnMagicCount(state, pid, "accel")
}

// マジックのバースト効果の発揮を countsBurst:true の発生源に記録する（Q3029・Q3030）
export function recordMagicBurstUsed(state: GameState, pid: PlayerId): void {
    bumpOncePerTurnMagicCount(state, pid, "magicBurst")
}

export function lastTargetsOf(state: GameState, scope: string = currentRecordScope(state)): string[] {
    return state.lastTargets?.[scope] ?? []
}

// 直前に効果で召喚した個体（instanceId。kourinByEffect target:"lastSummoned" 用。BS41-CP08）
export function recordSummoned(state: GameState, instanceIds: string[], scope: string = currentRecordScope(state)): void {
    state.lastSummoned = { ...(state.lastSummoned ?? {}), [scope]: instanceIds }
}

export function lastSummonedOf(state: GameState): string[] {
    return state.lastSummoned?.[currentRecordScope(state)] ?? []
}

// 同じ効果で召喚した発動中バーストのカード自身（C-16）。召喚しなかった効果では記録が無い
export function recordBurstSummoned(state: GameState, instanceId: string, scope: string = currentRecordScope(state)): void {
    state.lastBurstSummoned = { ...(state.lastBurstSummoned ?? {}), [scope]: instanceId }
}

export function lastBurstSummonedOf(state: GameState): string | undefined {
    return state.lastBurstSummoned?.[currentRecordScope(state)]
}

// 同時召喚した全員を lastSummoned に残す（C-16。配置だけの個体は召喚ではないので除く）
export function recordSummonedBatch(state: GameState, entries: { instanceId: string; only?: string }[]): void {
    recordSummoned(state, entries.filter((e) => e.only !== "deploy").map((e) => e.instanceId))
}

// 効果が解決しきったときに、直前効果の記録をまとめて消す（枠の無い効果どうしで読み合わないため）
export function clearEffectRecords(state: GameState): void {
    delete state.lastMoved
    delete state.lastCores
    delete state.lastDrawn
    delete state.lastTargets
    delete state.lastSummoned
    delete state.lastBurstSummoned
    delete state.recordScope
    delete state.waitingEvent
    delete state.lastLeftCosts
    delete state.lastLeftBps
    delete state.lastLeftCombined
    // 解決順の確認を挟んで再開スタックから解決した効果は、読み終えた不発の目印を消す所を通らない
    delete state.effectFizzled
    // 「自分のスピリットの効果で相手のスピリットを疲労させたとき」の効果1回につき1回の印もここで消す
    delete state.enemyExhaustNotifiedPid
}

export function recordLifeLost(state: GameState, pid: PlayerId, amount: number): void {
    if (amount > 0) state.lifeLostThisTurn = { ...(state.lifeLostThisTurn ?? {}), [pid]: true }
}

// deferMilledTriggers（SD39-X01 Q16872）：破棄されたカード自身の効果を後続アクションまで後回しにする記録
export function recordDeferredMilled(state: GameState, entry: { pid: PlayerId; cardIds: string[]; byOpponent: boolean; sourceType?: CardType; extraSourceTypes?: CardType[] }): void {
    state.deferredMilled = { ...(state.deferredMilled ?? {}), [currentRecordScope(state)]: entry }
}

export function takeDeferredMilled(state: GameState): { pid: PlayerId; cardIds: string[]; byOpponent: boolean; sourceType?: CardType; extraSourceTypes?: CardType[] } | undefined {
    const scope = currentRecordScope(state)
    const entry = state.deferredMilled?.[scope]
    if (entry !== undefined && state.deferredMilled) delete state.deferredMilled[scope]
    return entry
}
