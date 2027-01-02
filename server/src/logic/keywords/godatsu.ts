// 【強奪】（BS39-X06・BS39-065。Q6299〜Q6304・Q22783）：
// 相手の手札すべてを見てマジックカード1枚（godatsuAllowAccel 適用時は【アクセル】持ちのスピリットカードも可）を破棄し、
// そのメイン/フラッシュ効果（または【アクセル】）を自分の効果としてコストを支払わずにただちに発揮できる。
// カードはトラッシュから移動せず（Q6304）、トラッシュのカードの効果を使えない効果が働いているときは発揮できない（Q6300）。

import { flashEffectDenied } from "../../../../shared/rules/flashUse"
import { chargeEffectFlashUse } from "../flashUseTax"
import { magicEffectiveColors } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { cardHasAccel, currentLevel, effectActiveAtLevel, effectSources, handImmuneFor, isMagicCard, soulCoreInZone, trashCardEffectsDisabled } from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { EffectAction, EffectDef, GameState, MagicEntryDef, PlayerId } from "../../type"
import { getCard, log, opponentOf } from "../GameState"
import { resolveAction } from "../EffectModules"
import { notifyHandDiscardedByEffect, queueHandReduced } from "../fieldEventTriggers"
import { recordMoved } from "../record"
import { requestCardChoice, requestChoice } from "../targeting"
import { takeFromHand, takeAllFromHand, addToHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

// 自分の場に有効な godatsuAllowAccel（BS39-065 Lv2）があるか。
// 結果は action の引数（godatsuResume.allowAccel）で運び、state の一時欄には置かない
export function hasGodatsuAllowAccel(state: GameState, owner: PlayerId): boolean {
    for (const inst of effectSources(state, owner)) {
        const level = currentLevel(inst).level
        for (const e of getCard(inst.cardId).effects) {
            if (e.kind !== "godatsuAllowAccel") continue
            if (!effectActiveAtLevel(e.levels, level)) continue
            if (e.phaseTurn !== undefined) {
                if (state.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && state.turnPlayer !== owner) continue
                if (e.phaseTurn.turn === "opponent" && state.turnPlayer === owner) continue
            }
            if (e.condition?.soulCoreIn !== undefined && !soulCoreInZone(state, owner, e.condition.soulCoreIn)) continue
            noteCoverage(e, "godatsuAllowAccel")
            return true
        }
    }
    return false
}

function isGodatsuTarget(state: GameState, opp: PlayerId, cardId: string, allowAccel: boolean): boolean {
    const card = getCard(cardId)
    if (isMagicCard(card, "hand", state, opp)) return true
    if (!allowAccel) return false
    return card.type === "spirit" && cardHasAccel(card)
}

// Q6304・BS39-065：強奪やフィールドマジックの効果発揮ではカードを移動させない。
// フィールドに置く（placeSelfOnField）や手元置き（redirectUsedMagic）を無操作に差し替える
export function stripMoveFromTrash(action: EffectAction): EffectAction {
    if (action.type === "placeSelfOnField" || action.type === "redirectUsedMagic") return { type: "noop" }
    if (action.type === "sequence") return { ...action, actions: action.actions.map(stripMoveFromTrash) }
    if (action.type === "if") {
        return {
            ...action,
            then: stripMoveFromTrash(action.then),
            ...(action.else !== undefined ? { else: stripMoveFromTrash(action.else) } : {}),
        }
    }
    if (action.type === "pay") return { ...action, then: stripMoveFromTrash(action.then) }
    return action
}

export interface CastChoice {
    label: string
    isFlash?: boolean
    run: (state: GameState, owner: PlayerId) => void
}

export function collectCastChoices(state: GameState, owner: PlayerId, cardId: string, allowAccel: boolean, sourceLabel = "【強奪】"): CastChoice[] {
    const card = getCard(cardId)
    const choices: CastChoice[] = []
    if (isMagicCard(card)) {
        const mainEntries = card.effects.filter((e): e is MagicEntryDef => e.kind === "magic" && e.timing === "main")
        const flashEntries = card.effects.filter((e): e is MagicEntryDef => e.kind === "magic" && e.timing === "flash" && !flashEffectDenied(state, owner, e.timing))
        const runMagic = (entries: MagicEntryDef[], timingLabel: string) => (state: GameState, owner: PlayerId) => {
            const colors = magicEffectiveColors(state, owner, card)
            log(state, `${state.players[owner].name}は${sourceLabel}で「${card.name}」の${timingLabel}効果をコストを支払わずに発揮した。`)
            const actions = entries.map((e) => stripMoveFromTrash(e.action))
            const body: EffectAction = actions.length === 1 ? actions[0]! : { type: "sequence", actions }
            // Q6303：自分のマジック効果としてそのカードの色で解決する（相手の【装甲】等で判定される）
            resolveAction(state, owner, null, body, undefined, colors, "magic", undefined, undefined, card.cardId)
        }
        if (mainEntries.length > 0) choices.push({ label: "メイン効果を発揮する", run: runMagic(mainEntries, "メイン") })
        if (flashEntries.length > 0) choices.push({ label: "フラッシュ効果を発揮する", isFlash: true, run: runMagic(flashEntries, "フラッシュ") })
        return choices
    }
    if (allowAccel && card.type === "spirit") {
        // Q22783：メイン効果の【アクセル】もフラッシュ効果の【アクセル】も発揮できる
        const accelEntries = card.effects.filter((e): e is HandActivatedDef => e.kind === "handActivated" && "pay" in e.cost && !flashEffectDenied(state, owner, e.timing))
        accelEntries.forEach((entry, i) => {
            const suffix = accelEntries.length > 1 ? `(${i + 1})` : ""
            const timingLabel = entry.timing === "main" ? "メイン" : "フラッシュ"
            choices.push({
                label: `【アクセル】（${timingLabel}）を発揮する${suffix}`,
                isFlash: entry.timing === "flash",
                run: (state, owner) => {
                    const srcType = entry.asSpiritEffect ? "spirit" : card.type
                    log(state, `${state.players[owner].name}は【強奪】で「${card.name}」の【アクセル】をコストを支払わずに発揮した。`)
                    resolveAction(state, owner, null, stripMoveFromTrash(entry.action), undefined, card.colors, srcType, undefined, undefined, card.cardId)
                },
            })
        })
    }
    return choices
}

function proceedToCast(
    state: GameState,
    owner: PlayerId,
    self: Parameters<ActionHandler<"godatsu">>[0]["self"],
    cardId: string,
    allowAccel: boolean,
    chosenOption?: string,
    flashTaxPaid = false,
): void {
    const card = getCard(cardId)
    // Q6300：トラッシュにあるカードの効果を使えない効果が働いていれば発揮できない
    if (trashCardEffectsDisabled(state, cardId, opponentOf(owner))) {
        log(state, `【強奪】：トラッシュのカードの効果を使えないため「${card.name}」の効果を発揮できなかった。`)
        return
    }
    const choices = collectCastChoices(state, owner, cardId, allowAccel)
    if (choices.length === 0) return

    if (chosenOption === undefined && state.interactiveTargets) {
        const options = [...choices.map((c) => c.label), "発揮しない"]
        requestChoice(
            state,
            owner,
            `【強奪】：「${card.name}」の効果をコストを支払わずに発揮しますか？`,
            [],
            true,
            { type: "godatsuResume", stage: "cast", cardId, ...(allowAccel ? { allowAccel: true as const } : {}) },
            self,
            "option",
            options,
        )
        return
    }
    if (chosenOption === "発揮しない") {
        log(state, `${state.players[owner].name}は【強奪】で「${card.name}」の効果を発揮しなかった。`)
        return
    }
    const picked = chosenOption !== undefined ? choices.find((c) => c.label === chosenOption) : choices[0]
    if (!picked) return
    if (picked.isFlash) {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: flashTaxPaid,
            again: {
                type: "godatsuResume",
                stage: "cast",
                cardId,
                ...(allowAccel ? { allowAccel: true as const } : {}),
                flashTaxPaid: true,
                flashTaxOption: picked.label,
            },
            selfInstanceId: self ? self.instanceId : null,
        })
        if (tax !== "go") return
    }
    picked.run(state, owner)
}

const godatsuHandler: ActionHandler<"godatsu"> = (ctx) => {
    const { state, owner, self, sourceName, srcType } = ctx
    const opp = opponentOf(owner)
    const oppPlayer = state.players[opp]
    if (oppPlayer.hand.length === 0) {
        log(state, `${sourceName}の【強奪】：相手の手札がないため破棄しなかった。`)
        return
    }
    if (handImmuneFor(state, opp, srcType)) {
        log(state, `${sourceName}の【強奪】：${oppPlayer.name}の手札は効果を受けなかった。`)
        return
    }
    const allowAccel = hasGodatsuAllowAccel(state, owner)
    const eligible: number[] = []
    oppPlayer.hand.forEach((id, i) => {
        if (isGodatsuTarget(state, opp, id, allowAccel)) eligible.push(i)
    })
    log(state, `${sourceName}の【強奪】：${oppPlayer.name}の手札すべてを見た「${oppPlayer.hand.map((id) => getCard(id).name).join("、")}」。`)
    if (eligible.length === 0) {
        log(state, `${sourceName}の【強奪】：破棄できる対象カードがなかった。`)
        return
    }

    if (state.interactiveTargets) {
        // 手札から公開ゾーンへ移して全公開（コピーではなく移動して保存則を保つ）
        state.revealedCards = { pid: opp, cardIds: takeAllFromHand(state, opp, { noReduceReason: "revealToInspect" }), fromHand: true }
        const targetLabel = allowAccel ? "マジックまたは【アクセル】を持つスピリットカード" : "マジックカード"
        requestCardChoice(
            state,
            owner,
            `${sourceName}の【強奪】：破棄する相手の${targetLabel}を1枚選んでください`,
            "reveal",
            eligible,
            false,
            { type: "godatsuResume", stage: "pick", ...(allowAccel ? { allowAccel: true as const } : {}) },
            self,
            true,
        )
        return
    }

    const pickIdx = eligible[0]!
    const cardId = takeFromHand(state, opp, pickIdx) ?? undefined
    if (cardId === undefined) return
    putToTrash(state, opp, cardId)
    recordMoved(state, [cardId])
    log(state, `${sourceName}の【強奪】：${oppPlayer.name}の手札「${getCard(cardId).name}」を破棄した。`)
    notifyHandDiscardedByEffect(state, opp, [cardId], owner, self?.instanceId)
    proceedToCast(state, owner, self, cardId, allowAccel)
}

const godatsuResumeHandler: ActionHandler<"godatsuResume"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const allowAccel = action.allowAccel === true
    if (action.stage === "pick") {
        const opp = opponentOf(owner)
        const oppPlayer = state.players[opp]
        const revealed = state.revealedCards
        if (!revealed) return
        const idx = chosenCardIndex
        const cardId = idx !== undefined ? revealed.cardIds[idx] : undefined
        const rest = idx !== undefined ? revealed.cardIds.filter((_, i) => i !== idx) : [...revealed.cardIds]
        delete state.revealedCards
        addToHand(state, opp, rest, { noGainReason: "restoreRevealed" })
        if (cardId === undefined) return
        putToTrash(state, opp, cardId)
        recordMoved(state, [cardId])
        log(state, `${sourceName}の【強奪】：${oppPlayer.name}の手札「${getCard(cardId).name}」を破棄した。`)
        queueHandReduced(state, opp, 1)
        notifyHandDiscardedByEffect(state, opp, [cardId], owner, self?.instanceId)
        proceedToCast(state, owner, self, cardId, allowAccel)
        return
    }
    if (action.stage === "cast") {
        if (action.cardId === undefined) return
        proceedToCast(state, owner, self, action.cardId, allowAccel, chosenOption ?? action.flashTaxOption, action.flashTaxPaid === true)
    }
}

const handlers = {
    godatsu: godatsuHandler,
    godatsuResume: godatsuResumeHandler,
} satisfies Partial<ActionRegistry>

export default handlers
