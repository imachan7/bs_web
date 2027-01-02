// 他カード（直前に動かした・破壊したカードや手元のカード）が持つ『〜時』効果1つを発揮する（CB01-051・FCB08-14）。
// - 既定（CB01-051）：そのカードの色・種別の効果として発揮し、場に個体はいない（self なし）。Lv は見ない（Q23704・Q23706）
// - asSelf:true（CB08-051・053・070・X06）：このスピリット（またはこのカード）自身の効果として発揮する（色・種別・合体中・煌臨中・条件は発揮する側で判定。Lv 無視）。
//   allowFlashAttack:true のとき、フラッシュ『このスピリットのアタック時』起動効果は timedContent "borrowedFlashAttack" としてバトル中付与する（Q13587・Q13655）
import { instIsKourin } from "../../../../shared/rules/kourin"
import { isCombinedAttackEntry } from "../../../../shared/rules/effectHeading"
import { cardNameIs, currentLevel, instColors, instIsCombined, spiritHasFamily, trashCardEffectsDisabled } from "../../../../shared/rules"
import type { CardInstance, EffectAction, EffectDef } from "../../type"
import { getCard, log, opponentOf } from "../GameState"
import { noteCoverage } from "../../../../shared/coverage"
import { requestChoice } from "../EffectModules"
import { lastMovedOf } from "../record"
import { stampOnAttackMill } from "../triggers"
import { targetableSpirits } from "../targeting"
import { triggeredConditionMet } from "../triggeredCondition"
import { groupEffects } from "./fireEffect"
import { matchesPick } from "./revealAction"
import type { ActionHandler, ActionRegistry } from "./types"

type Triggered = Extract<EffectDef, { kind: "triggered" }>
type Activated = Extract<EffectDef, { kind: "activated" }>

type BorrowChoice =
    | { kind: "triggered"; cardId: string; entries: Triggered[]; label: string }
    | { kind: "flashAttack"; cardId: string; effectId: string; label: string }

const SKIP_LABEL = "発揮しない"

function triggerEntrySig(e: Triggered): string {
    return JSON.stringify([e.levels, e.condition ?? null, e.optional ?? false, e.whileCombined ?? false, e.whileKourin ?? false, e.action])
}

function collectTriggerChoices(
    entries: Triggered[],
    triggers: ("onAttack" | "onSummon")[],
    cardId: string,
    cardName: string,
    multiCard: boolean,
): BorrowChoice[] {
    const out: BorrowChoice[] = []
    if (triggers.length <= 1) {
        for (const g of groupEffects(entries)) {
            const groupEntries = entries.filter((e) => g.ids.includes(e.id))
            out.push({
                kind: "triggered",
                cardId,
                entries: groupEntries,
                label: multiCard ? `${cardName}：${g.label}` : g.label,
            })
        }
        return out
    }
    // 召喚時・アタック時の両方を対象にするときは、複合見出し（召喚/アタック時）の重複を1つにまとめ、
    // 別々の召喚時効果とアタック時効果は別々の選択肢として並べる（F0911-11・CB09-041）
    const attackEntries = entries.filter((e) => e.trigger === "onAttack")
    const summonEntries = entries.filter((e) => e.trigger === "onSummon")
    const attackSigs = new Set(attackEntries.map(triggerEntrySig))
    const summonSigs = new Set(summonEntries.map(triggerEntrySig))
    const summonOnly = summonEntries.filter((e) => !attackSigs.has(triggerEntrySig(e)))
    for (const g of groupEffects(summonOnly)) {
        const groupEntries = summonOnly.filter((e) => g.ids.includes(e.id))
        const label = `召喚時・${g.label}`
        out.push({ kind: "triggered", cardId, entries: groupEntries, label: multiCard ? `${cardName}：${label}` : label })
    }
    for (const g of groupEffects(attackEntries)) {
        const groupEntries = attackEntries.filter((e) => g.ids.includes(e.id))
        const isCompound = groupEntries.every((e) => summonSigs.has(triggerEntrySig(e)))
        const prefix = isCompound ? "召喚/アタック時・" : "アタック時・"
        const label = `${prefix}${g.label}`
        out.push({ kind: "triggered", cardId, entries: groupEntries, label: multiCard ? `${cardName}：${label}` : label })
    }
    return out
}

const fireLastMovedTriggerHandler: ActionHandler<"fireLastMovedTrigger"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (chosenOption === SKIP_LABEL) {
        log(state, `${sourceName}：効果を発揮しなかった。`)
        return
    }
    const source = action.source ?? "lastMoved"
    const triggers = Array.isArray(action.trigger) ? action.trigger : [action.trigger]
    const rawIds: string[] = (() => {
        if (action.cardId !== undefined) return [action.cardId]
        switch (source) {
            case "tegamoto":
                return state.players[owner].tegamoto.filter((id) => matchesPick(id, action.pick, undefined, ctx.sourceCardId, state, owner, self))
            case "trash":
                return state.players[owner].trashCards.filter((id) => matchesPick(id, action.pick, undefined, ctx.sourceCardId, state, owner, self))
            case "opponentTrash":
                return state.players[opponentOf(owner)].trashCards.filter((id) => matchesPick(id, action.pick, undefined, ctx.sourceCardId, state, owner, self))
            case "ownField":
                return targetableSpirits(state, owner, (sp) => {
                    const pick = action.pick
                    if (!pick) return true
                    if (pick.nameExcludes !== undefined && cardNameIs(sp, pick.nameExcludes)) return false
                    if (pick.family !== undefined) {
                        const wanted = Array.isArray(pick.family) ? pick.family : [pick.family]
                        if (!wanted.some((f) => spiritHasFamily(state, owner, sp, f))) return false
                    }
                    if (pick.familyAll !== undefined && !pick.familyAll.every((f) => spiritHasFamily(state, owner, sp, f))) return false
                    const { nameExcludes: _ne, family: _f, familyAll: _fa, ...rest } = pick
                    return matchesPick(sp.cardId, rest, undefined, ctx.sourceCardId, state, owner, self)
                }).map((sp) => sp.cardId)
            case "lastMoved":
            case "lastDestroyed":
                return lastMovedOf(state)
            default: {
                const _exhaustive: never = source
                throw new Error(`fireLastMovedTrigger: 想定外の source: ${JSON.stringify(_exhaustive)}`)
            }
        }
    })()
    const cardIds = [...new Set(rawIds)]
    if (cardIds.length === 0) return

    const choices: BorrowChoice[] = []
    const multiCard = cardIds.length > 1
    const condInst: CardInstance = self ?? ({ instanceId: "", cardId: ctx.sourceCardId ?? cardIds[0]!, cores: 0, isRested: false } as CardInstance)
    const condLevel = self ? currentLevel(self).level : 1
    const usedOnceNames = state.players[owner].usedOncePerGameNames ?? []

    for (const cardId of cardIds) {
        const card = getCard(cardId)
        // トラッシュにあるカードの効果が使えない間は発揮できない（Q23706。asSelf の CB08 勢は対象カード自身の効果ではなく自分の効果として発揮するため除外：Q21026・Q13654）
        if (!action.asSelf && trashCardEffectsDisabled(state, cardId, owner)) {
            log(state, `${sourceName}：${card.name}の効果は発揮できない。`)
            continue
        }
        const entries = card.effects.filter((e): e is Triggered => {
            if (e.kind !== "triggered" || !triggers.includes(e.trigger as "onAttack" | "onSummon")) return false
            // Q13799：すでに自分が発揮した「ゲーム中に1回しか使えない」効果は借りても発揮できない
            if (e.oncePerGameByName === true && usedOnceNames.includes(card.name)) return false
            if (!action.includeCompoundTriggers) {
                if (e.whileCombined !== undefined || e.whileKourin === true || isCombinedAttackEntry(e)) return false
                return true
            }
            // Q13584 / Q13591 / Q21024 / Q13653：合体中・煌臨中・条件は発揮する側（self / owner）で判定する
            if (e.whileCombined !== undefined && (!self || !instIsCombined(self))) return false
            if (e.whileKourin === true && (!self || !instIsKourin(self))) return false
            if (isCombinedAttackEntry(e) && (!self || !instIsCombined(self))) return false
            if (
                e.condition !== undefined &&
                !triggeredConditionMet(state, owner, condInst, condInst, condLevel, e.condition, {
                    targetInstanceId: undefined,
                    byFushi: false,
                    byOpponent: false,
                    blockedByDirectedTarget: false,
                    paidOriginalCost: false,
                })
            ) {
                return false
            }
            return true
        })
        if (!action.includeCompoundTriggers) {
            // 条件つきの『〜時』効果は「このスピリット」を見るものがあり、場にいないカードでは確かめられない
            const conditional = entries.find((e) => e.condition !== undefined)
            if (conditional !== undefined) throw new Error(`条件つきの効果は fireLastMovedTrigger で発揮できない: ${conditional.id}`)
        }
        choices.push(...collectTriggerChoices(entries, triggers, cardId, card.name, multiCard))
        if (action.allowFlashAttack && self !== null) {
            const flashEntries = card.effects.filter(
                (e): e is Activated =>
                    e.kind === "activated" &&
                    e.timing === "flashBattle" &&
                    e.condition === "selfAttacking" &&
                    !(e.oncePerGameByName === true && usedOnceNames.includes(card.name)) &&
                    (e.whileCombined === undefined || instIsCombined(self)) &&
                    (e.whileKourin !== true || instIsKourin(self)),
            )
            for (const fe of flashEntries) {
                choices.push({
                    kind: "flashAttack",
                    cardId,
                    effectId: fe.id,
                    label: `${card.name}：フラッシュ『アタック時』(${fe.id})`,
                })
            }
        }
    }

    if (choices.length === 0) {
        const names = cardIds.map((id) => getCard(id).name).join("・")
        log(state, `${sourceName}：${names}は発揮できる効果を持っていない。`)
        return
    }
    const needAsk = state.interactiveTargets && chosenOption === undefined && (choices.length > 1 || action.optional === true)
    if (needAsk) {
        const options = action.optional ? [...choices.map((c) => c.label), SKIP_LABEL] : choices.map((c) => c.label)
        const resumeAction = cardIds.length === 1 ? { ...action, cardId: cardIds[0]! } : action
        requestChoice(state, owner, `${sourceName}：発揮する効果を選んでください`, [], false, resumeAction, self, "option", options)
        return
    }
    const chosen = choices.find((c) => c.label === chosenOption) ?? choices[0]!
    const card = getCard(chosen.cardId)
    if (chosen.kind === "flashAttack") {
        if (!self) return
        state.timedEffects.push({
            content: [{ type: "borrowedFlashAttack", cardId: chosen.cardId, effectId: chosen.effectId }],
            target: { kind: "instance", instanceId: self.instanceId },
            until: "battle",
            ownerPid: owner,
            sourceCardId: ctx.sourceCardId ?? self.cardId,
            sourceInstanceId: self.instanceId,
            sourceType: "spirit",
            sourceColors: instColors(self),
        })
        log(state, `${sourceName}：このバトルの間、${card.name}のフラッシュ『アタック時』効果を得た。`)
        return
    }
    // Q13799：「ゲーム中に1回しか使えない」効果を借りて発揮したとき、元のカード名で使用済みとして記録する
    if (chosen.entries.some((e) => e.oncePerGameByName === true)) {
        const names = state.players[owner].usedOncePerGameNames ?? []
        if (!names.includes(card.name)) state.players[owner].usedOncePerGameNames = [...names, card.name]
    }
    const actions = chosen.entries.map((e): EffectAction => {
        const body = e.trigger === "onAttack" ? stampOnAttackMill(e.action) : e.action
        return e.optional ? { type: "grantedTriggerAskInternal", action: body } : body
    })
    log(state, `${sourceName}：${card.name}の効果を発揮する。`)
    const resolveOpts = action.asSelf
        ? {
              self,
              sourceColors: self ? instColors(self) : ctx.srcColors,
              sourceType: self ? getCard(self.cardId).type : ctx.srcType,
              sourceCardId: self ? self.cardId : ctx.sourceCardId,
          }
        : { self: null, sourceColors: card.colors, sourceType: card.type, sourceCardId: chosen.cardId }
    ctx.resolve(actions.length === 1 ? actions[0]! : { type: "sequence", actions }, resolveOpts)
}

// C16A-9（CB16-020-3）：発生源自身の『このスピリットの召喚時』効果を発揮する。
// Lv・条件は今の状態で判定し、任意の節は通常どおり確認を出す
const fireOwnSummonTriggerHandler: ActionHandler<"fireOwnSummonTrigger"> = (ctx) => {
    const { state, owner, self, sourceName } = ctx
    if (self === null) return
    const level = currentLevel(self).level
    const entries = getCard(self.cardId).effects.filter((e): e is Triggered => {
        if (e.kind !== "triggered" || e.trigger !== "onSummon") return false
        if (e.levels !== null && !e.levels.includes(level)) return false
        if (e.whileCombined !== undefined && !instIsCombined(self)) return false
        if (e.whileKourin === true && !instIsKourin(self)) return false
        if (
            e.condition !== undefined &&
            !triggeredConditionMet(state, owner, self, self, level, e.condition, {
                targetInstanceId: undefined,
                byFushi: false,
                byOpponent: false,
                blockedByDirectedTarget: false,
                paidOriginalCost: false,
            })
        ) {
            return false
        }
        return true
    })
    if (entries.length === 0) {
        log(state, `${sourceName}：発揮できる『このスピリットの召喚時』効果がありません。`)
        return
    }
    for (const e of entries) noteCoverage(e, "triggered")
    const actions = entries.map((e): EffectAction => (e.optional ? { type: "grantedTriggerAskInternal", action: e.action } : e.action))
    ctx.resolve(actions.length === 1 ? actions[0]! : { type: "sequence", actions })
}

export default { fireLastMovedTrigger: fireLastMovedTriggerHandler, fireOwnSummonTrigger: fireOwnSummonTriggerHandler } satisfies Partial<ActionRegistry>
