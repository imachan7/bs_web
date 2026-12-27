// 相手の『召喚時』効果への割り込み（kind:"summonEffectTakeover"。P17-17）：発揮が決まってから解決するまでの間に
// 手札のカードを召喚し、その効果を無効にして、召喚したスピリットの召喚時効果として発揮する（PROMO17_PARTS.md F17-4）。
// どの効果かは fireTrigger が action に載せ（stampSummonEffect）、resolveAction の入口1か所（offerSummonEffectTakeover）で外して聞く
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import type { SummonEffectRef } from "../types/summonEffectRef"
import type { CollectedTrigger } from "./blockDeclared"
import { boardResistanceAgainst, handCardBanned, noSummonTriggerByCost, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { lifeTollRequirementsForSummon, lifeTollRequirementsForSummonEffect, lifeTollTotalCount } from "../../../shared/rules/lifeToll"
import { noteCoverage } from "../../../shared/coverage"
import { findInstanceAnywhere, getCard, log, opponentOf, stampResumeFrame, suspend } from "./GameState"
import { normalLifeOf } from "./lifeCores"
import { skipUnpayablePay } from "./actions/pay"
import { summonFreeFromHandIndex } from "./summon"
import { fireTrigger } from "./triggers"

type ActionFrame = Extract<ResumeFrame, { kind: "action" }>
type Stamped = EffectAction & { summonEffect?: SummonEffectRef; unstamped?: EffectAction }

// unstamped＝載せる前の action。効果の通知（effectNotice）とボイドの効果の繰り返し（voidCoreEffectRepeat）は、カードデータの action と同じ物かで効果を引くので、外すときに元の物へ戻す
export function stampSummonEffect(action: EffectAction, summonEffect: SummonEffectRef): EffectAction {
    return { ...action, summonEffect, unstamped: action } as Stamped
}

// 載せた後に欄が足されていたら（「払うと決めた」印など）、足された方を使う
function unstamp(stamped: Stamped): EffectAction {
    const { summonEffect: _s, unstamped, ...rest } = stamped
    const a = rest as Record<string, unknown>
    const b = (unstamped ?? {}) as Record<string, unknown>
    const same = Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k])
    return (same ? unstamped : rest) as EffectAction
}

function takeoverEntry(cardId: string, sourceType: CardType) {
    return getCard(cardId).effects.find((e) => e.kind === "summonEffectTakeover" && (e.sourceTypes as CardType[]).includes(sourceType))
}

function summonForTakeover(state: GameState, holder: PlayerId, cardId: string, ref: SummonEffectRef): void {
    summonFreeFromHandIndex(state, holder, getCard(cardId).name, state.players[holder].hand.indexOf(cardId), undefined, {
        payCost: true,
        summonedBy: "freeEffect",
        effectSourceColors: getCard(cardId).colors,
        lifeTollChoice: "paid", // ライフの代価は、割り込みの確認文でまとめて聞いている
        takeover: ref,
    })
}

const summonLifeToll = (state: GameState, holder: PlayerId, cardId: string): number =>
    lifeTollTotalCount(lifeTollRequirementsForSummon(state, holder, cardId, { from: "hand", cause: "effect" }))

// 召喚でき、かつ引き取った効果を自分が発揮できるか（Q18037・Q18044：発揮できないなら召喚もできない）。
// 盤面の写しで実際に召喚し、本番と同じ発火判定を通して見る。写しの summonBatch は「召喚されたとき」の誘発を止めるため
function canTakeOver(state: GameState, holder: PlayerId, cardId: string, ref: SummonEffectRef): boolean {
    if (handCardBanned(state, holder, cardId) !== null || zoneSpiritEffectsDisabled(state, cardId)) return false
    if (normalLifeOf(state, holder) < summonLifeToll(state, holder, cardId)) return false
    const sim = structuredClone(state)
    sim.interactiveTargets = false
    sim.summonBatch = []
    summonForTakeover(sim, holder, cardId, ref)
    const summoned = sim.summonBatch[0]
    const inst = summoned && findInstanceAnywhere(sim, summoned.instanceId)
    if (!inst || sim.winner || noSummonTriggerByCost(sim, inst, holder)) return false
    if (normalLifeOf(sim, holder) < lifeTollTotalCount(lifeTollRequirementsForSummonEffect(sim, holder, inst, false))) return false
    const items: CollectedTrigger[] = []
    fireTrigger(sim, holder, inst, "onSummon", undefined, undefined, false, undefined, undefined, [ref.effectId], items, ref, false, undefined, undefined, undefined, undefined, undefined, undefined, undefined, summoned.paidOriginalCost)
    const frame = items[0]?.frame
    return frame?.kind === "action" && !skipUnpayablePay(sim, holder, inst, frame.action, getCard(cardId).name)
}

export interface TakeoverSource {
    targetInstanceId: string | undefined
    sourceColors: Color[] | undefined
    sourceType: CardType | undefined
    sourceCardId: string | undefined
    sourceInstanceId: string | undefined
    paidWithSoulCore: boolean | undefined
}

// 戻り値：このまま解決する action（載せてあった印は外す）。null＝割り込みを聞いている、または引き取られたので解決しない
export function offerSummonEffectTakeover(state: GameState, owner: PlayerId, self: CardInstance | null, stamped: EffectAction, src: TakeoverSource): EffectAction | null {
    const ref = (stamped as Stamped).summonEffect
    if (ref === undefined) return stamped
    const action = unstamp(stamped)
    const holder = opponentOf(owner)
    const sourceType = getCard(src.sourceCardId ?? self?.cardId ?? ref.cardId).type
    const held = [...new Set(state.players[holder].hand)].filter((id) => takeoverEntry(id, sourceType) !== undefined)
    if (held.length === 0 || self === null) return action
    // 「〜することで」は、払うと決めるまで発揮していない（Q18036）。確認に答えた後にもう一度ここを通るので、印を残す
    if (action.type === "pay" && action.confirmed !== true) {
        if (state.interactiveTargets) return stamped
        if (skipUnpayablePay(structuredClone(state), owner, self, action, getCard(ref.cardId).name)) return action
    }
    const cardId = held.find(
        (id) =>
            // 無効にできない相手には使えない（Q18035）。効果の対象を選ぶわけではないので area で見る
            boardResistanceAgainst(state, owner, self, { op: "other", scope: "area", actorPid: holder, sourceType: getCard(id).type, sourceColors: getCard(id).colors, sourceCardId: id }) === null &&
            canTakeOver(state, holder, id, ref),
    )
    if (cardId === undefined) return action
    noteCoverage(takeoverEntry(cardId, sourceType), "summonEffectTakeover")
    if (!state.interactiveTargets) {
        applySummonEffectTakeover(state, holder, cardId, ref)
        return null
    }
    const original: ActionFrame = {
        kind: "action",
        selfInstanceId: self.instanceId,
        actorPid: owner,
        action,
        ...(src.targetInstanceId !== undefined ? { targetInstanceId: src.targetInstanceId } : {}),
        ...(src.sourceColors !== undefined ? { sourceColors: src.sourceColors, sourceColorsBound: true as const } : {}),
        ...(src.sourceType !== undefined ? { sourceType: src.sourceType } : {}),
        ...(src.sourceCardId !== undefined ? { sourceCardId: src.sourceCardId } : {}),
        ...(src.sourceInstanceId !== undefined ? { sourceInstanceId: src.sourceInstanceId } : {}),
        ...(src.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
    }
    const toll = summonLifeToll(state, holder, cardId)
    suspend(state, {
        pid: holder,
        kind: "option",
        // スマホの案内は発生源の名前を出さないので、文にもカード名を入れる
        prompt: `${getCard(cardId).name}：${getCard(self.cardId).name}の『召喚時』効果を、${getCard(cardId).name}の効果として発動しますか？（コストを支払って${toll > 0 ? `、ライフのコア${toll}個もボイドに置いて` : ""}召喚する）`,
        candidates: [],
        options: ["発動する"], // 断るボタンは画面が「発動しない」にする（declineLabel.ts）
        optional: true,
        confirm: true,
        action: { type: "noop" },
        selfInstanceId: null,
        sourceCardId: cardId,
        summonTakeover: { cardId, ref, original: stampResumeFrame(state, original) as ActionFrame },
    })
    return null
}

export function applySummonEffectTakeover(state: GameState, holder: PlayerId, cardId: string, ref: SummonEffectRef): void {
    log(state, `${state.players[holder].name}は${getCard(cardId).name}の効果で、相手の${getCard(ref.cardId).name}の『召喚時』効果を無効にし、自分の効果として発揮する。`)
    summonForTakeover(state, holder, cardId, ref)
}
