// 【フレンド】【増食】を発揮させる（fireEffect keyword 枝。§4.2 G）と、
// 解決後にもう1度だけ発揮する継続効果（kind:"keywordRepeat"。§4.2 D）。
//
// 発揮は、そのスピリットが今のLvで持つラベル付きエントリ（triggered の keyword 一致）の
// action を誘発の種類を問わず解決する。今のLvで持たない・条件を満たせないなら発揮できない
// （Q12055・Q12059・Q12058）。アタック時／ブロック時の2エントリに分かれた同じキーワードは
// action が同じなので1回だけ解決する。
//
// もう1度は、キーワードの解決を keywordRepeatWrap で包み、解決後の keywordRepeatAfter で判定する。
// 包みは「オープンできる」の確認の内側に入るので、断ったらもう1度は無い
// （2026-12-19 ユーザー確認）。派生誘発（召喚時効果など）の区切り settleDerived は、
// もう1度が実際に起きると判定したときだけ挟む（Q12040。起きないときは従来どおり
// 効果全体の出口で解決する）。召喚が起きたかは召喚の完了点からの報告で判定し、
// 場に残っているかでは見ない。2回目の発揮は包まないので、さらに繰り返さない。
// 残りを手札に加えたときのもう1度（keywordRevealRest thenRepeat）も同じ判定を通るので、
// keywordRepeat と両方あってももう1度は1回だけ。
import { noteCoverage } from "../../../../shared/coverage"
import { entryActive } from "../../../../shared/rules/effectStop"
import { bravesOf, currentLevel, effectSources, KEYWORDS } from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, EffectAction, EffectDef, GameState, Keyword, PlayerId } from "../../type"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { resolveAction } from "../EffectModules"
import { requestActivationConfirm } from "../targeting"
import { triggeredConditionMet } from "../triggeredCondition"
import { beginKeywordWrap, endKeywordWrap, type KeywordWrapReport } from "./keywordSummonReport"
import { wrapKeywordResolved } from "./keywordResolved"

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
                    paidOriginalCost: undefined,
                    keyword: effect.keyword,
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

// もう1度の発揮の中では、残りの置き換え（keywordRevealRest thenRepeat）でも
// さらに繰り返さないよう、残りの moveCards に印を付ける（action で運ぶ）
function stampRepeatDone(action: EffectAction, keyword: Keyword): EffectAction {
    const cloned = structuredClone(action)
    const walk = (a: EffectAction): void => {
        if (a.type === "moveCards" && a.from === "revealed" && a.dest === "trash" && a.keyword === keyword) {
            a.repeatDone = true
        }
        if (a.type === "sequence") for (const child of a.actions) walk(child)
    }
    walk(cloned)
    return cloned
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
        // 解決完了の出来事（ownKeywordResolved。§4.2 F）はもう1度（keywordRepeat）の内側で包み、
        // 発揮1回ごとに起こす。2回目（isRepeat）も内側の包みは通る
        const action = wrapKeywordAction(
            wrapKeywordResolved(opts.isRepeat === true ? stampRepeatDone(effect.action, keyword) : effect.action, keyword, inst.instanceId),
            keyword,
            inst,
            opts.isRepeat === true,
        )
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
    // 解決中に起きたこと（召喚したか・残りを加えたか）の報告を受け、判定へ引数で渡す。
    // 選択待ちで止まったら判定は再開フレームに積み、以後の報告はその action へ書かれる
    const report: KeywordWrapReport = { owner, keyword: action.keyword, instanceId: action.instanceId, summoned: false }
    beginKeywordWrap(report)
    try {
        ctx.resolve(action.action)
    } finally {
        endKeywordWrap(report)
    }
    if (state.winner) return
    const after: EffectAction = {
        type: "keywordRepeatAfter",
        keyword: action.keyword,
        instanceId: action.instanceId,
        summoned: report.summoned,
        ...(report.thenRepeat !== undefined ? { thenRepeat: report.thenRepeat } : {}),
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            { kind: "action", selfInstanceId: ctx.self ? ctx.self.instanceId : null, actorPid: owner, action: after },
        ])
    } else {
        ctx.resolve(after)
    }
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
    // summoned は包みからの報告（召喚が実際に起きたか）。場に残っているかでは見ない
    let repeaters = repeatersFor(state, owner, inst, action.keyword, action.summoned)
    if (action.repeaterKeys !== undefined) {
        repeaters = repeaters.filter((r) => action.repeaterKeys!.includes(r.key))
    }
    if (action.settled !== true) {
        // もう1度が起きるときだけ、派生誘発（召喚時効果など）の区切りを挟んでから発揮する
        // （Q12040）。起きないときは何もせず、派生は効果全体の出口で解決される
        if (action.thenRepeat === undefined && repeaters.length === 0) return
        ctx.resolve({
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "settleDerived" },
                { ...action, settled: true, repeaterKeys: repeaters.map((r) => r.key) },
            ],
        })
        return
    }
    if (action.thenRepeat !== undefined) {
        // 残りを手札に加えたときのもう1度。keywordRepeat と両方あっても1回だけなので、
        // こちらを発揮して終わる（2回目の発揮の中ではさらに起きない）
        fireKeyword(state, owner, inst, action.keyword, getCard(action.thenRepeat.sourceCardId).name, { isRepeat: true })
        return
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
                        action: { ...action, repeaterKeys: rest },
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
