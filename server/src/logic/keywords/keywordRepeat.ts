// 【フレンド】【増食】を発揮させる（fireEffect keyword 枝。§4.2 G）と、
// 解決後にもう1度だけ発揮する継続効果（kind:"keywordRepeat"。§4.2 D）。
//
// 発揮は、そのスピリットが今のLvで持つラベル付きエントリ（triggered の keyword 一致）の
// action を誘発の種類を問わず解決する。今のLvで持たない・条件を満たせないなら発揮できない
// （Q12055・Q12059・Q12058）。アタック時／ブロック時の2エントリに分かれた同じキーワードは
// action が同じなので1回だけ解決する。
//
// もう1度は、キーワードの解決を keywordRepeatWrap で包み、末尾の keywordRepeatAfter で判定する。
// 包んだ列は「オープンできる」の確認の内側に入るので、断ったらもう1度は無い
// （2026-12-19 ユーザー確認）。召喚したスピリットの召喚時効果は召喚の手順の中で解決されるため、
// 末尾に置けばその後になる（Q12040）。2回目の発揮は包まないので、さらに繰り返さない。
import { noteCoverage } from "../../../../shared/coverage"
import { entryActive } from "../../../../shared/rules/effectStop"
import { bravesOf, currentLevel, effectSources, KEYWORDS } from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, EffectAction, EffectDef, GameState, Keyword, PlayerId } from "../../type"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { resolveAction } from "../EffectModules"
import { requestActivationConfirm } from "../targeting"
import { triggeredConditionMet } from "../triggeredCondition"

type Triggered = Extract<EffectDef, { kind: "triggered" }>
type KeywordRepeat = Extract<EffectDef, { kind: "keywordRepeat" }>

// もう1度の対象になるキーワード。ほかのラベル付きキーワードは解決の包み方（召喚したか等）が
// 違うので、ここに足すときは when の意味をそのキーワードでも確かめる
export function isRepeatableKeyword(keyword: Keyword | undefined): keyword is "friend" | "zoushoku" {
    return keyword === "friend" || keyword === "zoushoku"
}

function levelOf(inst: CardInstance): number {
    return inst.waiting?.kind === "vanish" && inst.waiting.levelAtVanish !== undefined ? inst.waiting.levelAtVanish : currentLevel(inst).level
}

// inst（合体中のブレイヴを含む）が今のLvで持つ、そのキーワードのラベル付きエントリ。
// 同じ action のエントリ（アタック時／ブロック時の2つ）は1つにまとめる
export function keywordEntries(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
): { effect: Triggered; src: CardInstance }[] {
    const seen = new Set<string>()
    const entries: { effect: Triggered; src: CardInstance }[] = []
    for (const src of [inst, ...bravesOf(state.players[owner], inst)]) {
        const level = src === inst ? levelOf(inst) : currentLevel(src).level
        for (const effect of getCard(src.cardId).effects) {
            if (effect.kind !== "triggered" || effect.keyword !== keyword) continue
            if (!entryActive(state, owner, src, effect, level, inst)) continue
            if (
                effect.condition !== undefined &&
                !triggeredConditionMet(state, owner, src, inst, level, effect.condition, {
                    targetInstanceId: undefined,
                    byFushi: undefined,
                    byOpponent: undefined,
                    blockedByDirectedTarget: undefined,
                })
            ) continue
            const key = JSON.stringify(effect.action)
            if (seen.has(key)) continue
            seen.add(key)
            entries.push({ effect, src })
        }
    }
    return entries
}

// キーワードの解決を「もう1度」の判定で包む。通常の誘発・fireEffect のどちらから発揮しても通す。
// isRepeat（2回目の発揮）では包まない
export function wrapKeywordAction(action: EffectAction, keyword: Keyword, inst: CardInstance, isRepeat = false): EffectAction {
    if (isRepeat || !isRepeatableKeyword(keyword)) return action
    return { type: "keywordRepeatWrap", keyword, instanceId: inst.instanceId, action }
}

// inst のキーワードを発揮する。confirm は「オープンできる」の確認をここで出すか
// （呼び出し側で任意確認を済ませた場合は false にして二重に聞かない）
export function fireKeyword(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
    sourceName: string,
    opts: { isRepeat?: boolean; confirm?: boolean; entryIds?: string[] } = {},
): boolean {
    const entries = keywordEntries(state, owner, inst, keyword).filter(
        (e) => opts.entryIds === undefined || opts.entryIds.includes(e.effect.id),
    )
    if (entries.length === 0) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}は【${KEYWORDS[keyword].label}】を発揮できなかった。`)
        return false
    }
    log(state, `${sourceName}：${getCard(inst.cardId).name}の【${KEYWORDS[keyword].label}】を発揮させる。`)
    for (const { effect, src } of entries) {
        noteCoverage(effect, "triggered")
        const action = wrapKeywordAction(effect.action, keyword, inst, opts.isRepeat === true)
        if (opts.confirm !== false && effect.optional && state.interactiveTargets) {
            requestActivationConfirm(state, owner, `${getCard(src.cardId).name}の効果を発動しますか？`, action, inst, undefined, {
                sourceCardId: src.cardId,
                sourceInstanceId: src.instanceId,
            })
        } else {
            resolveAction(state, owner, inst, action, undefined, undefined, undefined, undefined, undefined, src.cardId, undefined, undefined, src.instanceId)
        }
        if (state.pendingChoice || state.winner) break
    }
    return true
}

const keywordRepeatWrapHandler: ActionHandler<"keywordRepeatWrap"> = (ctx, action) => {
    const { state, owner } = ctx
    const beforeIds = state.players[owner].field.spirits.map((s) => s.instanceId)
    ctx.resolve({
        type: "sequence",
        keepScope: true,
        actions: [
            action.action,
            // 召喚したスピリットの召喚時効果は効果の出口（派生の列）で解決される。
            // 区切りを挟んで、それを解決してからもう1度を判定する（Q12040）
            { type: "settleDerived" },
            { type: "keywordRepeatAfter", keyword: action.keyword, instanceId: action.instanceId, beforeIds },
        ],
    })
}

type Repeater = { source: CardInstance; effect: KeywordRepeat; key: string }

// いま効いている keywordRepeat のうち、このキーワードの解決に当たるもの
function repeatersFor(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
    summoned: boolean,
): Repeater[] {
    const found: Repeater[] = []
    const noStackIds = new Set<string>()
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "keywordRepeat" || effect.keyword !== keyword) continue
            if (effect.sourceOnly && source.instanceId !== inst.instanceId) continue
            if (effect.when === "notSummoned" && summoned) continue
            if (!entryActive(state, owner, source, effect, level)) continue
            // 「この効果は重複しない」：同じエントリ（同名カードの複数体）は1回だけ
            if (effect.noStack) {
                if (noStackIds.has(effect.id)) continue
                noStackIds.add(effect.id)
            }
            found.push({ source, effect, key: `${source.instanceId}:${effect.id}` })
        }
    }
    return found
}

const keywordRepeatAfterHandler: ActionHandler<"keywordRepeatAfter"> = (ctx, action) => {
    const { state, owner } = ctx
    const player = state.players[owner]
    const inst = player.field.spirits.find((s) => s.instanceId === action.instanceId)
    if (!inst || state.winner) return
    // そのキーワードで召喚されたスピリットが場に残っているか。
    // 召喚時効果の中で場を離れた場合は数えられない（簡略化。PR本文に明記）
    const summoned =
        action.summoned ??
        player.field.spirits.some((s) => !action.beforeIds.includes(s.instanceId) && s.summonedBy === action.keyword)
    let repeaters = repeatersFor(state, owner, inst, action.keyword, summoned)
    if (action.repeaterKeys !== undefined) {
        repeaters = repeaters.filter((r) => action.repeaterKeys!.includes(r.key))
    }
    for (let i = 0; i < repeaters.length; i++) {
        const { source, effect } = repeaters[i]!
        noteCoverage(effect, "keywordRepeat")
        if (effect.optional && state.interactiveTargets) {
            // 「もう1度だけ発揮できる」の確認が、そのまま2回目の「オープンできる」の判断を兼ねる
            requestActivationConfirm(
                state,
                owner,
                `${getCard(source.cardId).name}：${getCard(inst.cardId).name}の【${KEYWORDS[action.keyword].label}】をもう1度発揮しますか？`,
                { type: "keywordRepeatFire", keyword: action.keyword, instanceId: inst.instanceId },
                source,
                undefined,
                { sourceCardId: source.cardId, sourceInstanceId: source.instanceId },
            )
        } else {
            fireKeyword(state, owner, inst, action.keyword, getCard(source.cardId).name, { isRepeat: true })
        }
        if (state.winner) return
        if (state.pendingChoice) {
            const rest = repeaters.slice(i + 1).map((r) => r.key)
            if (rest.length > 0) {
                pushSameEffectContinuation(state, [
                    {
                        kind: "action",
                        selfInstanceId: ctx.self ? ctx.self.instanceId : null,
                        actorPid: owner,
                        action: { ...action, summoned, repeaterKeys: rest },
                    },
                ])
            }
            return
        }
    }
}

const keywordRepeatFireHandler: ActionHandler<"keywordRepeatFire"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const inst = state.players[owner].field.spirits.find((s) => s.instanceId === action.instanceId)
    if (!inst) return
    fireKeyword(state, owner, inst, action.keyword, sourceName, { isRepeat: true, confirm: false })
}

const handlers = {
    keywordRepeatWrap: keywordRepeatWrapHandler,
    keywordRepeatAfter: keywordRepeatAfterHandler,
    keywordRepeatFire: keywordRepeatFireHandler,
} satisfies Partial<ActionRegistry>

export default handlers
