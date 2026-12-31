// デッキからオープンされたカード自身の【アクセル】使用（F47-27。SD47-006。Q19781〜Q19785）。
// 宣言はオープン直後（召喚する対象を指定するのと同時。Q19783）に1枚ずつ取り、宣言した札は
// オープン中／召喚候補から抜いて、発揮をオープンした効果の派生の束（holdDerived）へ積む。
// 「この効果発揮後」の区切り（settleDerived）があればその前、無ければ効果の出口で、
// 召喚時効果などと同じ束に並びターンプレイヤーが順を決める。派生より先の列には入れない。
import { handAbilityEffectiveCost, hasMagicBanAll, oncePerTurnMagicLimitReached } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { accelNeedsCostDenial } from "../../../../shared/rules"
import { costPayPlan } from "../../../../shared/rules/coreGate"
import type { EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { ActionCtx, ActionHandler } from "../actions/types"
import { heldEffectId, holdDerived } from "../derivedSettle"
import { getCard, log, suspend } from "../GameState"
import { askCostPay } from "../summonSurcharge"
import { chargeEffectFlashUse } from "../flashUseTax"
import { notifyTrashGained } from "../rebirth"
import { findUsableAccelEntry, openAccelEntries, usableAccelEntries, runAccelUse, type HandActivatedDef } from "./accelUse"

export type DeclareRevealedAccelAction = Extract<EffectAction, { type: "declareRevealedAccel" }>
type AccelUseWhenRevealedEntry = Extract<EffectDef, { kind: "accelUseWhenRevealed" }>

function revealedAccelEntry(cardId: string): AccelUseWhenRevealedEntry | undefined {
    return getCard(cardId).effects.find(
        (e): e is AccelUseWhenRevealedEntry => e.kind === "accelUseWhenRevealed",
    )
}

// 宣言の選択肢。アクセルが複数あるカードはどれを使うかまで選ばせる（1つだけなら短い文言）
function declareOptionLabel(entry: HandActivatedDef, total: number): string {
    if (total === 1) return "【アクセル】を使用する"
    const timing = entry.timing === "flash" ? "フラッシュ" : entry.timing === "main" ? "メイン" : entry.timing
    return `【アクセル】を使用する（${timing}・コスト${"pay" in entry.cost ? entry.cost.pay : "?"}）`
}

// オープンしたカードのうち、この節と使用できる【アクセル】の両方を持つものだけ
export function revealedAccelCandidates<T extends { pid: PlayerId; cardId: string }>(state: GameState, opened: T[]): T[] {
    return opened.filter((o) => revealedAccelEntry(o.cardId) !== undefined && findUsableAccelEntry(state, o.pid, o.cardId) !== undefined)
}

// 宣言の入口。候補が無ければ何もしない（項目を並べない）。宣言の完了（発揮を束へ積む）と
// openBoth の続きは呼び出し側（revealAction）のハンドラが受け持つ
export function offerRevealedAccel(
    ctx: ActionCtx,
    action: DeclareRevealedAccelAction,
): { suspended: boolean; declared: { pid: PlayerId; cardId: string }[] } {
    return stepDeclareRevealedAccel(ctx, action)
}

export function stepDeclareRevealedAccel(
    ctx: ActionCtx,
    action: DeclareRevealedAccelAction,
): { suspended: boolean; declared: { pid: PlayerId; cardId: string }[] } {
    const { state, self, chosenOption } = ctx
    // 公開ゾーン経由は、先に解決した手札回収（addOpenedToHand）で位置がずれるため、
    // 宣言を始める時点でいまの公開ゾーンから候補を作り直す（同名複数枚は位置で特定する）
    let items: { pid: PlayerId; cardId: string; index?: number }[] = action.items
    if (action.source === "revealed" && action.started !== true) {
        const zone = state.revealedCards
        items = zone
            ? revealedAccelCandidates(state, zone.cardIds.map((cardId, index) => ({ pid: zone.pid, cardId, index })))
            : []
        action = { ...action, items: items as { pid: PlayerId; cardId: string; index: number }[], started: true }
    }
    const declared: { pid: PlayerId; cardId: string; index?: number; accelEffectId: string }[] = [...action.declared]
    if (action.cursor > 0 && chosenOption !== undefined && chosenOption !== "使用しない") {
        const prev = items[action.cursor - 1]
        if (prev !== undefined) {
            const entries = usableAccelEntries(state, prev.pid, prev.cardId)
            const chosen = entries.find((e) => declareOptionLabel(e, entries.length) === chosenOption) ?? entries[0]
            if (chosen !== undefined) declared.push({ ...prev, accelEffectId: chosen.id })
        }
    }
    const finish = (): { suspended: boolean; declared: { pid: PlayerId; cardId: string }[] } => {
        queueDeclaredAccels(ctx, action, declared)
        return { suspended: false, declared: declared.map((d) => ({ pid: d.pid, cardId: d.cardId })) }
    }
    if (!state.interactiveTargets) {
        // 非対話（AI・自動テスト）：宣言できるものはすべて宣言する（払えるかは発揮時点で見る。Q19785）
        for (let i = action.cursor; i < items.length; i++) {
            const accel = findUsableAccelEntry(state, items[i]!.pid, items[i]!.cardId)
            if (accel !== undefined) declared.push({ ...items[i]!, accelEffectId: accel.id })
        }
        return finish()
    }
    if (action.cursor >= items.length) return finish()
    const item = items[action.cursor]!
    const entries = usableAccelEntries(state, item.pid, item.cardId)
    const labels = entries.map((e) => declareOptionLabel(e, entries.length))
    suspend(state, {
        pid: item.pid,
        kind: "option",
        prompt: `${getCard(item.cardId).name}：デッキからオープンされたこのカードの【アクセル】を使用しますか？（使用を宣言すると、オープンした効果では召喚できません）`,
        candidates: [],
        options: [...labels, "使用しない"],
        optionCards: [
            ...labels.map((label) => ({ cardId: item.cardId, zone: "reveal" as const, note: label })),
            { cardId: item.cardId, zone: "reveal" as const, note: "使用しない" },
        ],
        optional: false,
        action:
            action.source === "revealed"
                ? {
                      ...action,
                      items: items as { pid: PlayerId; cardId: string; index: number }[],
                      cursor: action.cursor + 1,
                      declared: declared as { pid: PlayerId; cardId: string; index: number; accelEffectId: string }[],
                  }
                : {
                      ...action,
                      items: items.map((i) => ({ pid: i.pid, cardId: i.cardId })),
                      cursor: action.cursor + 1,
                      declared: declared.map((d) => ({ pid: d.pid, cardId: d.cardId, accelEffectId: d.accelEffectId })),
                  },
        selfInstanceId: self ? self.instanceId : null,
        sourceCardId: item.cardId,
    })
    return { suspended: true, declared: [] }
}

// 宣言した札をオープン中から抜き、発揮をオープンした効果の派生の束へ積む。
// フレームに outerEffectId は付けない（付けると【アクセル】本文の settleDerived が
// 外側の束の残りまで流してしまう。本文は新しい効果として解決する）
function queueDeclaredAccels(
    ctx: ActionCtx,
    action: DeclareRevealedAccelAction,
    declared: { pid: PlayerId; cardId: string; index?: number; accelEffectId: string }[],
): void {
    const { state } = ctx
    if (declared.length === 0) return
    if (action.source === "revealed") {
        const zone = state.revealedCards
        if (zone) {
            const indices = declared
                .map((d) => (d.index !== undefined && zone.cardIds[d.index] === d.cardId ? d.index : zone.cardIds.indexOf(d.cardId)))
                .filter((i) => i >= 0)
                .sort((a, b) => b - a)
            for (const i of indices) zone.cardIds.splice(i, 1)
        }
    }
    declared.forEach((d, n) => {
        const entry = revealedAccelEntry(d.cardId)
        if (entry === undefined) return
        log(state, `${state.players[d.pid].name}はオープンされた${getCard(d.cardId).name}の【アクセル】の使用を宣言した。`)
        const frame = {
            kind: "action" as const,
            selfInstanceId: null,
            actorPid: d.pid,
            action: { type: "resolveRevealedAccel" as const, pid: d.pid, cardId: d.cardId, entryId: entry.id, accelEffectId: d.accelEffectId },
            sourceCardId: d.cardId,
        }
        holdDerived(state, action.outerEffectId, [
            {
                key: `${d.pid}:${d.cardId}:revealedAccel:${action.outerEffectId}:${n}`,
                label: `${state.players[d.pid].name}の${getCard(d.cardId).name}【アクセル】`,
                frame,
                run: () => resolveRevealedAccel(state, d.pid, d.cardId, entry.id, d.accelEffectId),
            },
        ])
    })
}

// いま解決している効果の id を宣言の束の鍵として取る。取れない経路（効果の外）では
// 宣言自体を出さない（束が流れる出口が無いため）。通常は resolveAction の中なので必ず取れる
export function revealedAccelOuterEffectId(ctx: ActionCtx): string | undefined {
    return heldEffectId(ctx.state)
}

// 公開ゾーン（revealOpen）経由の宣言アクション。候補が無ければ null（項目を並べない）
export function makeRevealedAccelDeclareAction(
    ctx: ActionCtx,
    opened: { pid: PlayerId; cardId: string; index: number }[],
): DeclareRevealedAccelAction | null {
    const items = revealedAccelCandidates(ctx.state, opened)
    const outerEffectId = revealedAccelOuterEffectId(ctx)
    if (items.length === 0 || outerEffectId === undefined) return null
    return { type: "declareRevealedAccel", source: "revealed", items, cursor: 0, declared: [], outerEffectId }
}

type OpenBothAfter = Extract<DeclareRevealedAccelAction, { source: "openBoth" }>["after"]

// お互いのデッキを1枚ずつ開く経路（openBothSummon／openBothCompareCost）用の宣言アクション。
// 手札回収（anyDeckOpen）で移った札は候補から除く。候補が無ければ null
export function makeOpenBothAccelDeclareAction(
    ctx: ActionCtx,
    opened: { pid: PlayerId; cardId: string }[],
    after: OpenBothAfter,
    added: { pid: PlayerId; cardId: string }[],
): DeclareRevealedAccelAction | null {
    const items = revealedAccelCandidates(ctx.state, opened).filter(
        (o) => !added.some((a) => a.pid === o.pid && a.cardId === o.cardId),
    )
    const outerEffectId = revealedAccelOuterEffectId(ctx)
    if (items.length === 0 || outerEffectId === undefined) return null
    return { type: "declareRevealedAccel", source: "openBoth", items, cursor: 0, declared: [], added, after, outerEffectId }
}

function resolveRevealedAccel(
    state: ActionCtx["state"],
    pid: PlayerId,
    cardId: string,
    entryId: string,
    accelEffectId: string,
    paidCost?: number,
    flashTaxPaid = false,
    flashTaxDeclined = false,
): void {
    const card = getCard(cardId)
    const entry = revealedAccelEntry(cardId)
    const accel = openAccelEntries(cardId).find((e) => e.id === accelEffectId)
    const trash = (reason: string): void => {
        state.players[pid].trashCards.push(cardId)
        notifyTrashGained(state, pid, [cardId])
        log(state, `${card.name}：${reason}ため、【アクセル】は発揮されず、このカードは破棄された。`)
    }
    if (flashTaxDeclined) {
        trash("フラッシュ効果の代価を支払わなかった")
        return
    }
    if (entry === undefined || entry.id !== entryId || accel === undefined || !("pay" in accel.cost)) {
        trash("使用できる【アクセル】がなかった")
        return
    }
    if (paidCost === undefined) {
        if (oncePerTurnMagicLimitReached(state, pid, "accel")) {
            trash("このターンはすでにマジックカード/【アクセル】を使用していた")
            return
        }
        if (hasMagicBanAll(state, pid, "accel", false)) {
            trash("効果により【アクセル】を使用できなかった")
            return
        }
        // 軽減は発揮時点で見る（オープンする効果で召喚したスピリットでも軽減できる。Q19785）
        const cost = handAbilityEffectiveCost(state, pid, accel.cost.pay, accel.cost.reduction, card, "revealed")
        const needsCostError = accelNeedsCostDenial(card, cost)
        if (needsCostError) {
            trash(needsCostError)
            return
        }
        const plan = costPayPlan(state, pid, cost, undefined, false)
        if (plan === null) {
            trash("使用コストを支払えなかった")
            return
        }
        if (accel.timing === "flash") {
            const tax = chargeEffectFlashUse(state, pid, {
                paid: flashTaxPaid,
                again: { type: "resolveRevealedAccel", pid, cardId, entryId, accelEffectId, flashTaxPaid: true },
                onDecline: { type: "resolveRevealedAccel", pid, cardId, entryId, accelEffectId, flashTaxDeclined: true },
                selfInstanceId: null,
                sourceCardId: cardId,
                needAfterCores: cost,
            })
            if (tax === "asked") return
            if (tax === "cannot") {
                trash("フラッシュ効果の代価を支払えなかった")
                return
            }
        }
        // 対話ではどのコアから払うかを聞く（断る選択肢は無い。宣言済みのため）
        if (
            askCostPay(state, pid, cost, 0, `${card.name}：【アクセル】のコスト${cost}を支払ってください`, cardId, {
                type: "resolveRevealedAccel",
                pid,
                cardId,
                entryId,
                accelEffectId,
                paidCost: cost,
            })
        ) {
            return
        }
        noteCoverage(entry, "accelUseWhenRevealed")
        runAccelUse(
            state,
            pid,
            { from: "revealed", as: "use", pay: "printed", after: "asPrinted" },
            { cardId, effect: accel, paySources: plan.paySources, paySoulCoreFromReserve: plan.soulFromReserve },
        )
        return
    }
    noteCoverage(entry, "accelUseWhenRevealed")
    runAccelUse(
        state,
        pid,
        { from: "revealed", as: "use", pay: { prepaid: paidCost }, after: "asPrinted" },
        { cardId, effect: accel },
    )
}

const resolveRevealedAccelHandler: ActionHandler<"resolveRevealedAccel"> = (ctx, action) => {
    resolveRevealedAccel(ctx.state, action.pid, action.cardId, action.entryId, action.accelEffectId, action.paidCost, action.flashTaxPaid === true, action.flashTaxDeclined === true)
}

const handlers = {
    resolveRevealedAccel: resolveRevealedAccelHandler,
} satisfies Partial<import("../actions/types").ActionRegistry>

export default handlers
