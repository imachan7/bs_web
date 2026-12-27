// 他カード（直前に動かした・破壊したカードや手元のカード）が持つ『〜時』効果1つを発揮する（CB01-051・FCB08-14）。
// - 既定（CB01-051）：そのカードの色・種別の効果として発揮し、場に個体はいない（self なし）。Lv は見ない（Q23704・Q23706）
// - asSelf:true（CB08-051・053・070・X06）：このスピリット（またはこのカード）自身の効果として発揮する（色・種別・合体中・煌臨中・条件は発揮する側で判定。Lv 無視）。
//   allowFlashAttack:true のとき、フラッシュ『このスピリットのアタック時』起動効果は timedContent "borrowedFlashAttack" としてバトル中付与する（Q13587・Q13655）
import { isCombinedAttackEntry } from "../../../../shared/rules/effectHeading"
import { currentLevel, instColors, instIsCombined, trashCardEffectsDisabled } from "../../../../shared/rules"
import type { CardInstance, EffectAction, EffectDef } from "../../type"
import { getCard, log } from "../GameState"
import { requestChoice } from "../EffectModules"
import { lastMovedOf } from "../record"
import { stampOnAttackMill } from "../triggers"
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

const fireLastMovedTriggerHandler: ActionHandler<"fireLastMovedTrigger"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (chosenOption === SKIP_LABEL) {
        log(state, `${sourceName}：効果を発揮しなかった。`)
        return
    }
    const source = action.source ?? "lastMoved"
    const rawIds: string[] =
        action.cardId !== undefined
            ? [action.cardId]
            : source === "tegamoto"
              ? state.players[owner].tegamoto.filter((id) => matchesPick(id, action.pick, undefined, ctx.sourceCardId, state, owner, self))
              : lastMovedOf(state)
    const cardIds = [...new Set(rawIds)]
    if (cardIds.length === 0) return

    const choices: BorrowChoice[] = []
    const multiCard = cardIds.length > 1
    const condInst: CardInstance = self ?? ({ instanceId: "", cardId: ctx.sourceCardId ?? cardIds[0]!, cores: 0, isRested: false } as CardInstance)
    const condLevel = self ? currentLevel(self).level : 1

    for (const cardId of cardIds) {
        const card = getCard(cardId)
        // トラッシュにあるカードの効果が使えない間は発揮できない（Q23706。asSelf の CB08 勢は対象カード自身の効果ではなく自分の効果として発揮するため除外：Q21026・Q13654）
        if (!action.asSelf && trashCardEffectsDisabled(state, cardId, owner)) {
            log(state, `${sourceName}：${card.name}の効果は発揮できない。`)
            continue
        }
        const entries = card.effects.filter((e): e is Triggered => {
            if (e.kind !== "triggered" || e.trigger !== action.trigger) return false
            if (!action.includeCompoundTriggers) {
                if (e.whileCombined !== undefined || e.whileKourin === true || isCombinedAttackEntry(e)) return false
                return true
            }
            // Q13584 / Q13591 / Q21024 / Q13653：合体中・煌臨中・条件は発揮する側（self / owner）で判定する
            if (e.whileCombined !== undefined && (!self || !instIsCombined(self))) return false
            if (e.whileKourin === true && (!self || (self.kourinOrigins?.length ?? 0) === 0)) return false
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
        for (const g of groupEffects(entries)) {
            const groupEntries = entries.filter((e) => g.ids.includes(e.id))
            choices.push({
                kind: "triggered",
                cardId,
                entries: groupEntries,
                label: multiCard ? `${card.name}：${g.label}` : g.label,
            })
        }
        if (action.allowFlashAttack && self !== null) {
            const flashEntries = card.effects.filter(
                (e): e is Activated =>
                    e.kind === "activated" &&
                    e.timing === "flashBattle" &&
                    e.condition === "selfAttacking" &&
                    (e.whileCombined === undefined || instIsCombined(self)) &&
                    (e.whileKourin !== true || (self.kourinOrigins?.length ?? 0) > 0),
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
    const actions = chosen.entries.map((e): EffectAction => {
        const body = action.trigger === "onAttack" ? stampOnAttackMill(e.action) : e.action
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

export default { fireLastMovedTrigger: fireLastMovedTriggerHandler } satisfies Partial<ActionRegistry>
