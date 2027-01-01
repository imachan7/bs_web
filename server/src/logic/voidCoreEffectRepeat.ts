// 自分の指定色（緑）の効果でボイドからコアが増えたとき、その効果発揮後、
// 同じ効果をもう1度だけ発揮できる継続効果（kind:"voidCoreEffectRepeat"、BS42-XX02-2。BS42_PARTS.md §8.1）。
//
// 【フレンド】【増食】の keywordRepeat と同じ形：
// 1. 一番外側の resolveAction に入るとき、場に持つカードがあれば効果全体を voidCoreEffectRepeatInternal(stage:"wrap") で包む
//    （Lv は後で見る：Q29692。持つカードが場にいなければ何もしない）。
// 2. 解決中に fireCoreGainEvents がボイドからの純増を検出したら noteVoidCoreGained で包みへ報告する。
// 3. 解決後（選択待ちを挟んだら再開スタック経由）に stage:"after" で、
//    持つカードが今 Lv2 以上か・ボイドからコアが増えたか・発生源が今もその効果を持っているか（Q6832・Q6833）を確かめ、
//    満たせば「もう1度発揮しますか？」と聞く（〔重複不可〕なので何体いても1回）。
// 4. 2回目（stage:"fire"）は効果全体を最初から解決する。
//    2回目は包まない・【連鎖】のシンボルは解決時に見直す（Q6836）・paidWithSoulCore は渡さない（Q6837・Q6838）。
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { noteCoverage } from "../../../shared/coverage"
import { entryActive } from "../../../shared/rules/effectStop"
import { battlers, currentLevel, effectSources, instColors, instEffectsSuppressed, timedContentsOn } from "../../../shared/rules"
import { isDestroyWaiting, isWaiting } from "../../../shared/rules/waiting"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { CardInstance, CardType, Color, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import { findInstanceAnywhere, getCard, log, pushSameEffectContinuation } from "./GameState"
import { resolveAction } from "./EffectModules"
import { requestActivationConfirm } from "./targeting"
import { ownerPidOfInstance } from "./oncePerTurn"
import { markPayConfirmed } from "./actions/pay"
import { clearVoidCoreGainToDrawDecision } from "./voidCoreGainToDraw"

type VoidCoreEffectRepeat = Extract<EffectDef, { kind: "voidCoreEffectRepeat" }>
type RepeatInternal = Extract<EffectAction, { type: "voidCoreEffectRepeatInternal" }>

// 対象とする発生源のカード種別（スピリット／アルティメット／ブレイヴ／ネクサス／マジック。
// バースト・ミラージュ・創界神ネクサス等は対象外：Q6834・Q6840・Q28731）
const REPEATABLE_SOURCE_TYPES = new Set<CardType>(["spirit", "ultimate", "brave", "nexus", "magic"])

// 効果の実行そのものではない内部アクション（包まない）
const NON_EFFECT_INTERNAL_TYPES = new Set<string>([
    "summonSequence",
    "voidCoreEffectRepeatInternal",
    "millInterruptUse",
    "resumeFunsaiAfterInterrupt",
    "settleDerived",
    "resolveSoulCoreTrashedAfterEffect",
    "resolveOwnSoulCoreToReserve",
    "voidKaihouPlacedCoresInternal",
    "resumeMagicAfterEffects",
    "resumeMagicEntry",
    "finishMagicUse",
    "useMagicCard",
    "noop",
])

interface VoidCoreRepeatReport {
    owner: PlayerId
    gained: boolean
    // 直下の子 resolveAction で1回だけ coreSnapshot を取るための1回限りの印
    captureChildSnapshot: boolean
}

const activeWraps: VoidCoreRepeatReport[] = []

export function consumeVoidCoreWrapSnapshotCapture(): boolean {
    for (let i = activeWraps.length - 1; i >= 0; i--) {
        const r = activeWraps[i]!
        if (r.captureChildSnapshot) {
            r.captureChildSnapshot = false
            return true
        }
    }
    return false
}

// 場に kind:"voidCoreEffectRepeat" を持つカードがあるか（Lv は見ない。Q29692）。
export function hasVoidCoreEffectRepeatCard(state: GameState): boolean {
    for (const pid of ["p1", "p2"] as const) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
            if (getCard(inst.cardId).effects.some((e) => e.kind === "voidCoreEffectRepeat")) return true
        }
    }
    return false
}

function repeaterColorsOnField(state: GameState, owner: PlayerId): Color[] {
    const colors: Color[] = []
    const player = state.players[owner]
    for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
        for (const e of getCard(inst.cardId).effects) {
            if (e.kind === "voidCoreEffectRepeat" && !colors.includes(e.color)) colors.push(e.color)
        }
    }
    return colors
}

// fireCoreGainEvents から呼ばれる：owner のコアがボイドから1個以上増えたことの報告
export function noteVoidCoreGained(state: GameState, owner: PlayerId): void {
    for (let i = activeWraps.length - 1; i >= 0; i--) {
        const report = activeWraps[i]!
        if (report.owner === owner) {
            report.gained = true
            break
        }
    }
    for (const frame of state.resumeStack) {
        if (frame.kind !== "action" || frame.actorPid !== owner) continue
        if (frame.action.type === "voidCoreEffectRepeatInternal" && frame.action.stage === "after") {
            frame.action.gained = true
        }
    }
}

// ランタイムの包み・一時印を外した構造でカードデータのエントリ action と照合するための正規化
const RUNTIME_STRIP_KEYS = new Set([
    "__eid",
    "confirmed",
    "onceRevert",
    "stackedOnto",
    "eventTarget",
    "counterHitCost",
    "counterHitCardId",
    "rensaSymbolSnapshot",
    "onAttackMill",
    "repeatDone",
])

function stripForMatch(node: unknown): unknown {
    if (Array.isArray(node)) return node.map(stripForMatch)
    if (node === null || typeof node !== "object") return node
    const obj = node as Record<string, unknown>
    if (obj["type"] === "keywordRepeatWrap" || obj["type"] === "keywordResolvedWrap") {
        return stripForMatch(obj["action"])
    }
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(obj).sort()) {
        if (RUNTIME_STRIP_KEYS.has(key)) continue
        const v = obj[key]
        if (v !== undefined) out[key] = stripForMatch(v)
    }
    return out
}

// 2回目の解決用：rensaSymbolSnapshot を消して【連鎖】条件を見直せるようにする（Q6836）
function prepareRepeatAction(action: EffectAction): EffectAction {
    const walk = (node: unknown): unknown => {
        if (Array.isArray(node)) return node.map(walk)
        if (node === null || typeof node !== "object") return node
        const obj = node as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(obj)) {
            if (k === "rensaSymbolSnapshot") continue
            out[k] = walk(v)
        }
        return out
    }
    return markPayConfirmed(walk(action) as EffectAction)
}

function actionOfEntry(effect: EffectDef): EffectAction | undefined {
    if ("action" in effect && effect.action !== undefined && typeof effect.action === "object") {
        return effect.action as EffectAction
    }
    if ("then" in effect && effect.then !== undefined && typeof effect.then === "object") {
        return effect.then as EffectAction
    }
    return undefined
}

function isOnceOrUniqueEffect(effect: EffectDef): boolean {
    if ("oncePerTurn" in effect && effect.oncePerTurn === true) return true
    if ("oncePerTurnByName" in effect && effect.oncePerTurnByName === true) return true
    if ("oncePerGameByName" in effect && effect.oncePerGameByName === true) return true
    if ("oncePerTurnPerSubject" in effect && effect.oncePerTurnPerSubject === true) return true
    if ("uniqueByName" in effect && effect.uniqueByName === true) return true
    if ("noStack" in effect && effect.noStack === true) return true
    return false
}

function actionHasOncePerTurn(action: EffectAction): boolean {
    if (action.type === "pay" && action.oncePerTurn === true) return true
    if (action.type === "if" && action.oncePerTurn !== undefined) return true
    return false
}

function candidateEffectsOf(state: GameState, srcCardId: string, srcInst: CardInstance | null): EffectDef[] {
    const base = getCard(srcCardId).effects
    if (!srcInst) return base
    const granted = timedContentsOn(state, srcInst).flatMap((c) =>
        c.type === "grantEntry" ? ("entry" in c ? [c.entry] : getCard(c.cardId).effects.filter((e) => e.id === c.effectId)) : [],
    )
    return granted.length > 0 ? [...base, ...granted] : base
}

function findMatchingEffect(
    state: GameState,
    owner: PlayerId,
    srcCardId: string,
    srcInst: CardInstance | null,
    host: CardInstance | null,
    action: EffectAction,
): EffectDef | undefined {
    const effects = candidateEffectsOf(state, srcCardId, srcInst)
    const direct = effects.filter((e) => actionOfEntry(e) === action)
    const matches =
        direct.length > 0
            ? direct
            : (() => {
                  const sig = JSON.stringify(stripForMatch(action))
                  return effects.filter((e) => {
                      const ea = actionOfEntry(e)
                      return ea !== undefined && JSON.stringify(stripForMatch(ea)) === sig
                  })
              })()
    if (matches.length <= 1) return matches[0]
    if (srcInst) {
        const level =
            srcInst.waiting?.kind === "vanish" && srcInst.waiting.levelAtVanish !== undefined
                ? srcInst.waiting.levelAtVanish
                : currentLevel(srcInst).level
        const active = matches.find((e) => "levels" in e && entryActive(state, owner, srcInst, e, level, host ?? undefined))
        if (active) return active
    }
    return matches[0]
}

export interface VoidCoreWrapInput {
    state: GameState
    owner: PlayerId
    self: CardInstance | null
    action: EffectAction
    effectId: string
    targetInstanceId?: string | undefined
    sourceColors?: Color[] | undefined
    sourceType?: CardType | undefined
    sourceCardId?: string | undefined
    sourceInstanceId?: string | undefined
    inBurst: boolean
    usedVia?: string | undefined
    isResume: boolean
}

// 一番外側の resolveAction の入口で呼ぶ。包む条件を満たせば voidCoreEffectRepeatInternal(stage:"wrap") を返す。
// 場に持つカードがいなければ即 null を返し、既存の処理を変えない
export function maybeWrapVoidCoreEffectRepeat(input: VoidCoreWrapInput): RepeatInternal | null {
    const { state, owner, self, action, effectId, targetInstanceId, sourceColors, sourceType, sourceCardId, sourceInstanceId, inBurst, usedVia, isResume } = input
    // 自分のターンかつ場に持つカードがあるときだけ
    if (state.turnPlayer !== owner) return null
    const watchedColors = repeaterColorsOnField(state, owner)
    if (watchedColors.length === 0) return null
    if (NON_EFFECT_INTERNAL_TYPES.has(action.type)) return null
    // バースト（Q6834）は対象外
    if (inBurst || usedVia === "burst") return null
    // 選択待ちからの再開や、すでに同じ effectId で包み済みの続きは二重に包まない
    if (isResume) return null
    if (state.resumeStack.some((f) => f.kind === "action" && f.effectId === effectId && f.action.type === "voidCoreEffectRepeatInternal" && f.action.stage === "after")) return null

    const srcInst = sourceInstanceId !== undefined ? findInstanceAnywhere(state, sourceInstanceId) ?? null : self
    const srcCardId = sourceCardId ?? srcInst?.cardId
    if (srcCardId === undefined) return null

    const srcType: CardType | undefined = sourceType ?? (srcInst ? getCard(srcInst.cardId).type : getCard(srcCardId).type)
    if (srcType === undefined || !REPEATABLE_SOURCE_TYPES.has(srcType)) return null

    // マジック・【アクセル】以外は場のカードの効果に限る（トラッシュ・デッキからの効果は対象外）
    if (srcType !== "magic" && usedVia !== "accel") {
        if (!srcInst || ownerPidOfInstance(state, srcInst) !== owner) return null
    }

    const colors: Color[] = sourceColors ?? (srcInst ? instColors(srcInst) : getCard(srcCardId).colors)
    if (!watchedColors.some((c) => colors.includes(c))) return null

    // ターンに1回・重複しない効果は対象外（Q6839）
    const matched = findMatchingEffect(state, owner, srcCardId, srcInst, self, action)
    if (matched && isOnceOrUniqueEffect(matched)) return null
    if (actionHasOncePerTurn(action)) return null

    const startedDestroyWaiting = srcInst !== null && isDestroyWaiting(srcInst)
    const startedVanishWaiting = srcInst !== null && srcInst.waiting?.kind === "vanish"

    return {
        type: "voidCoreEffectRepeatInternal",
        stage: "wrap",
        action,
        repeatAction: action,
        sourceCardId: srcCardId,
        sourceType: srcType,
        sourceColors: colors,
        ...(srcInst ? { sourceInstanceId: srcInst.instanceId } : {}),
        selfInstanceId: self ? self.instanceId : null,
        ...(matched ? { effectId: matched.id } : {}),
        ...(targetInstanceId !== undefined && srcType !== "magic" ? { targetInstanceId } : {}),
        ...(usedVia !== undefined ? { usedVia } : {}),
        ...(startedDestroyWaiting ? { startedDestroyWaiting: true as const } : {}),
        ...(startedVanishWaiting ? { startedVanishWaiting: true as const } : {}),
    }
}

function findActiveRepeater(state: GameState, owner: PlayerId, sourceColors: Color[]): { source: CardInstance; effect: VoidCoreEffectRepeat } | null {
    if (state.turnPlayer !== owner) return null
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "voidCoreEffectRepeat") continue
            if (!sourceColors.includes(effect.color)) continue
            if (!entryActive(state, owner, source, effect, level)) continue
            return { source, effect }
        }
    }
    return null
}

// 発生源が今もその効果を持っているか（Q6832・Q6833）
function sourceStillValid(state: GameState, owner: PlayerId, info: RepeatInternal): boolean {
    if (info.sourceType === "magic" || info.usedVia === "accel") return true
    if (info.sourceInstanceId === undefined) return false
    const src = findInstanceAnywhere(state, info.sourceInstanceId)
    if (!src || ownerPidOfInstance(state, src) !== owner) return false
    if (info.startedDestroyWaiting) {
        // 破壊時効果：まだ破壊待機中なら可。残る効果を発揮した・場を離れたら不可（Q6833）
        if (!isDestroyWaiting(src)) return false
    } else if (info.startedVanishWaiting) {
        // 消滅時効果：まだ消滅待機中なら可（Q6833）
        if (src.waiting?.kind !== "vanish") return false
    } else {
        // 通常の効果：解決後に破壊・消滅・バウンス待機に入っていたら不可（Q6832）
        if (isWaiting(src)) return false
    }
    if (instEffectsSuppressed(src)) return false
    const host = info.selfInstanceId !== null ? findInstanceAnywhere(state, info.selfInstanceId) ?? undefined : undefined
    const level =
        src.waiting?.kind === "vanish" && src.waiting.levelAtVanish !== undefined
            ? src.waiting.levelAtVanish
            : currentLevel(src).level
    if (info.effectId !== undefined) {
        const effect = candidateEffectsOf(state, info.sourceCardId, src).find((e) => e.id === info.effectId)
        if (!effect) return false
        if ("levels" in effect && !entryActive(state, owner, src, effect, level, host)) return false
    }
    return true
}

function fireRepeatedEffect(state: GameState, owner: PlayerId, info: RepeatInternal, repeaterName: string): void {
    if (!sourceStillValid(state, owner, info)) return
    const self = info.selfInstanceId !== null ? findInstanceAnywhere(state, info.selfInstanceId) ?? null : null
    const srcName = getCard(info.sourceCardId).name
    log(state, `${repeaterName}：${srcName}の効果をもう1度発揮する。`)
    // 2回目は別の1回の発揮として voidCoreGainToDraw の置換判定をやり直す（Q23131・Q23132）
    clearVoidCoreGainToDrawDecision(state, state.currentEffectSource?.effectId)
    // 2回目は包まない（skipVoidCoreRepeat: true）・paidWithSoulCore は渡さない（Q6837・Q6838）・
    // 【連鎖】のシンボルは解決時に見直す（Q6836）
    resolveAction(
        state,
        owner,
        self,
        prepareRepeatAction(info.repeatAction),
        info.targetInstanceId,
        info.sourceColors,
        info.sourceType,
        undefined,
        undefined,
        info.sourceCardId,
        undefined,
        undefined,
        info.sourceInstanceId,
        info.usedVia,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
    )
}

const voidCoreEffectRepeatInternalHandler: ActionHandler<"voidCoreEffectRepeatInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    if (action.stage === "wrap") {
        if (action.action === undefined) return
        const report: VoidCoreRepeatReport = { owner, gained: false, captureChildSnapshot: true }
        activeWraps.push(report)
        try {
            ctx.resolve(action.action)
        } finally {
            const i = activeWraps.lastIndexOf(report)
            if (i >= 0) activeWraps.splice(i, 1)
        }
        if (state.winner) return
        const { action: _drop, ...base } = action
        const after: RepeatInternal = { ...base, stage: "after", gained: report.gained }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [
                { kind: "action", selfInstanceId: action.selfInstanceId, actorPid: owner, action: after },
            ])
        } else {
            ctx.resolve(after)
        }
        return
    }
    if (action.stage === "after") {
        if (state.winner || action.gained !== true) return
        const repeater = findActiveRepeater(state, owner, action.sourceColors)
        if (!repeater) return
        if (!sourceStillValid(state, owner, action)) return
        noteCoverage(repeater.effect, "voidCoreEffectRepeat")
        const repeaterName = getCard(repeater.source.cardId).name
        const srcName = getCard(action.sourceCardId).name
        if (state.interactiveTargets) {
            const fireAction: RepeatInternal = { ...action, stage: "fire" }
            requestActivationConfirm(
                state,
                owner,
                `${repeaterName}：${srcName}の効果をもう1度発揮しますか？`,
                fireAction,
                repeater.source,
                undefined,
                { sourceCardId: repeater.source.cardId, sourceInstanceId: repeater.source.instanceId },
            )
        } else {
            fireRepeatedEffect(state, owner, action, repeaterName)
        }
        return
    }
    if (state.winner) return
    fireRepeatedEffect(state, owner, action, ctx.sourceName)
}

const handlers = {
    voidCoreEffectRepeatInternal: voidCoreEffectRepeatInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
