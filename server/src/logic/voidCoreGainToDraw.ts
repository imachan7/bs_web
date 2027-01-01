// kind:"voidCoreGainToDraw"（F52A-6：BS52-031-2 Q8209〜Q8213・BS53-TX03 Q23127〜Q23132）。
// 自分の効果でボイドからコアが増えるとき、コアを増やすかわりにデッキから drawCount 枚ドローする／できる。
// 創界神ネクサスへの配置・カウント増加は対象外（Q8210・Q23128・汎用Q1329）。
// 同効果を持つカードが複数あっても1つ目が解決した時点でコアを増やす効果ではなくなるため重複しない（Q8211・Q23127）。
// 増やす個数が2個以上でもかわりに drawCount 枚（1枚）ドローになる（Q8212・Q23129）。
import type { CardInstance, Color, EffectDef, FamilyFilter, GameState, PlayerId } from "../type"
import type { PlaceCoresAction } from "./actions/placeCores"
import type { ActionCtx } from "./actions/types"
import { draw, drawDenial, getCard, log } from "./GameState"
import { requestChoice } from "./targeting"
import { recordPlacedCores } from "./record"
import { countedAmount } from "./counted"
import { currentLevel, effectSources, instColors } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { matchesFamilyFilter } from "../../../shared/rules/keywordState"
import { noteCoverage } from "../../../shared/coverage"

export type VoidCoreGainToDrawDef = Extract<EffectDef, { kind: "voidCoreGainToDraw" }>

export interface VoidCoreGainSourceInfo {
    self?: CardInstance | null
    sourceCardId?: string
    srcColors?: Color[]
}

export interface VoidCoreGainToDrawMatch {
    inst: CardInstance
    effect: VoidCoreGainToDrawDef
}

function cardMatchesFamilyFilter(cardId: string, filter: FamilyFilter): boolean {
    const families = getCard(cardId).family
    if (Array.isArray(filter)) return filter.some((f) => families.includes(f))
    return families.includes(filter)
}

function sourceMatchesFilter(
    state: GameState,
    actorPid: PlayerId,
    replacerInst: CardInstance,
    effect: VoidCoreGainToDrawDef,
    source: VoidCoreGainSourceInfo,
): boolean {
    if (effect.excludeSelf === true && source.self !== undefined && source.self !== null && source.self.instanceId === replacerInst.instanceId) {
        return false
    }
    const filter = effect.sourceFilter
    if (filter === undefined) return true
    if (filter.color !== undefined) {
        const colors =
            source.srcColors ??
            (source.self !== undefined && source.self !== null
                ? instColors(source.self)
                : source.sourceCardId !== undefined
                  ? getCard(source.sourceCardId).colors
                  : [])
        if (!colors.includes(filter.color)) return false
    }
    if (filter.family !== undefined) {
        if (source.self !== undefined && source.self !== null) {
            if (!matchesFamilyFilter(state, actorPid, source.self, filter.family)) return false
        } else if (source.sourceCardId !== undefined) {
            if (!cardMatchesFamilyFilter(source.sourceCardId, filter.family)) return false
        } else {
            return false
        }
    }
    return true
}

// 自分の効果でボイドからコアが増えるときに適用できる voidCoreGainToDraw を1件返す。
// 強制（optional:false）が1つでもあれば強制を優先し、無ければ任意（optional:true）の先頭を返す。
export function findVoidCoreGainToDraw(
    state: GameState,
    actorPid: PlayerId,
    source: VoidCoreGainSourceInfo,
): VoidCoreGainToDrawMatch | null {
    let optionalMatch: VoidCoreGainToDrawMatch | null = null
    for (const inst of effectSources(state, actorPid)) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "voidCoreGainToDraw") continue
            if (!entryActive(state, actorPid, inst, effect, level)) continue
            if (!sourceMatchesFilter(state, actorPid, inst, effect, source)) continue
            if (effect.optional === false) return { inst, effect }
            if (optionalMatch === null) optionalMatch = { inst, effect }
        }
    }
    return optionalMatch
}

// ドロー置換がドロー制限で止められていないか（reviveOnDestroy の voidOneToSelf 支払い可否判定用）
export function canDrawForVoidCoreReplace(state: GameState, actorPid: PlayerId, match: VoidCoreGainToDrawMatch): boolean {
    const replacerCard = getCard(match.inst.cardId)
    return drawDenial(state, actorPid, false, instColors(match.inst), replacerCard.type) === null
}

// ボイドからのコア増加をかわりにドローへ置換して実行する
export function applyVoidCoreGainToDraw(state: GameState, actorPid: PlayerId, match: VoidCoreGainToDrawMatch): void {
    noteCoverage(match.effect, "voidCoreGainToDraw")
    const replacerCard = getCard(match.inst.cardId)
    log(state, `${replacerCard.name}：ボイドからコアを増やすかわりに、デッキから${match.effect.drawCount}枚ドローする。`)
    draw(state, actorPid, match.effect.drawCount, false, undefined, undefined, replacerCard.type)
}

export const VOID_CORE_OPTION_DRAW = "かわりに1枚ドローする"
export const VOID_CORE_OPTION_CORE = "コアを増やす"

export function voidCoreDrawOptionLabel(drawCount: number, willDeplete = false): string {
    const base = `かわりに${drawCount}枚ドローする`
    return willDeplete ? `${base}（消滅します）` : base
}

export function parseVoidCoreDrawOption(option: string | undefined): "draw" | "core" | undefined {
    if (option === undefined) return undefined
    if (option === VOID_CORE_OPTION_CORE) return "core"
    if (option.startsWith("かわりに")) return "draw"
    return undefined
}

function effectVoidCoreDrawKey(state: GameState, actorPid: PlayerId, customKey?: string): string | null {
    const eid = customKey ?? state.currentEffectSource?.effectId
    return eid !== undefined ? `${eid}:${actorPid}` : null
}

function getVoidCoreDrawDecision(state: GameState, actorPid: PlayerId, customKey?: string): "replaced" | "declined" | undefined {
    const key = effectVoidCoreDrawKey(state, actorPid, customKey)
    return key !== null ? state.voidCoreDrawByEffect?.[key] : undefined
}

function setVoidCoreDrawDecision(state: GameState, actorPid: PlayerId, decision: "replaced" | "declined", customKey?: string): void {
    const key = effectVoidCoreDrawKey(state, actorPid, customKey)
    if (key === null) return
    const map = (state.voidCoreDrawByEffect ??= {})
    map[key] = decision
}

// 効果1回の解決終了時・voidCoreEffectRepeat の2回目開始時にその効果の置換記録を消す（Q23131）
export function clearVoidCoreGainToDrawDecision(state: GameState, effectId?: string): void {
    const map = state.voidCoreDrawByEffect
    if (map === undefined) return
    if (effectId === undefined) {
        delete state.voidCoreDrawByEffect
        return
    }
    const prefix = `${effectId}:`
    for (const k of Object.keys(map)) {
        if (k.startsWith(prefix)) delete map[k]
    }
    if (Object.keys(map).length === 0) delete state.voidCoreDrawByEffect
}

export type VoidCoreDirectCheck =
    | { status: "replaced" }
    | { status: "continue" }
    | { status: "ask"; match: VoidCoreGainToDrawMatch }

// placeCores 以外の直接コア増加経路（revive の alsoVoidCoreToReserve / voidOneToLife / alsoVoidCoreToRevived、
// placeGrandwalkerCores の orSelf、rebirth の voidCore）の共通判定・適用入口。
// 1つの効果解決で既にドロー置換済み／辞退済みなら二度と聞かず、ドローも1枚だけにする（Q8211・Q8212・Q23127・Q23129）。
export function checkVoidCoreGainToDrawDirect(
    state: GameState,
    actorPid: PlayerId,
    source: VoidCoreGainSourceInfo,
    chosenDecision?: "draw" | "core",
    customKey?: string,
): VoidCoreDirectCheck {
    const prior = getVoidCoreDrawDecision(state, actorPid, customKey)
    if (chosenDecision === "core") {
        setVoidCoreDrawDecision(state, actorPid, "declined", customKey)
        return { status: "continue" }
    }
    if (chosenDecision === "draw") {
        if (prior === "replaced") return { status: "replaced" }
        const match = findVoidCoreGainToDraw(state, actorPid, source)
        if (match === null) return { status: "continue" }
        setVoidCoreDrawDecision(state, actorPid, "replaced", customKey)
        applyVoidCoreGainToDraw(state, actorPid, match)
        return { status: "replaced" }
    }
    if (prior === "replaced") return { status: "replaced" }
    if (prior === "declined") return { status: "continue" }
    const match = findVoidCoreGainToDraw(state, actorPid, source)
    if (match === null) return { status: "continue" }
    if (match.effect.optional === false || !state.interactiveTargets) {
        setVoidCoreDrawDecision(state, actorPid, "replaced", customKey)
        applyVoidCoreGainToDraw(state, actorPid, match)
        return { status: "replaced" }
    }
    return { status: "ask", match }
}

// 非対話・強制置換専用の簡易入口（対話確認を持つ経路は checkVoidCoreGainToDrawDirect を使う）
export function tryVoidCoreGainToDrawDirect(
    state: GameState,
    actorPid: PlayerId,
    source: VoidCoreGainSourceInfo,
): "replaced" | "continue" {
    const res = checkVoidCoreGainToDrawDirect(state, actorPid, source)
    return res.status === "replaced" ? "replaced" : "continue"
}

// placeCores（from:"void"）の入口で voidCoreGainToDraw を判定・適用する。
// replaced＝ドローに置換済み／asked＝任意の選択待ちを出した／declined＝任意を断った／continue＝対象外
export function tryVoidCoreGainToDrawInPlaceCores(
    ctx: ActionCtx,
    action: PlaceCoresAction,
    hasGainTarget: () => boolean,
): "replaced" | "asked" | "declined" | "continue" {
    if (action.from !== "void" || action.voidCoreDrawDeclined === true) return "continue"
    if (action.orGrandwalker !== undefined) return "continue"
    const { state, owner, opp, self, srcType } = ctx
    const wanted =
        action.countCounter !== undefined
            ? countedAmount(state, owner, opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType, action.countMax)
            : typeof action.count === "number"
              ? action.count
              : 1
    if (wanted <= 0) return "continue"
    if (action.to === "life" && action.maxLife !== undefined && state.players[owner].life >= action.maxLife) return "continue"
    if (!hasGainTarget()) return "continue"
    // 同じ効果の解決で既に判定済みなら、その結果を引き継ぐ（Q8211・Q8212：1効果1ドロー／任意は1回だけ聞く）
    const prior = getVoidCoreDrawDecision(state, owner)
    if (prior === "replaced") {
        recordPlacedCores(state, 0)
        return "replaced"
    }
    if (prior === "declined") return "declined"
    const match = findVoidCoreGainToDraw(state, owner, {
        self,
        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        ...(ctx.srcColors !== undefined ? { srcColors: ctx.srcColors } : {}),
    })
    if (match === null) return "continue"
    if (match.effect.optional === false) {
        setVoidCoreDrawDecision(state, owner, "replaced")
        applyVoidCoreGainToDraw(state, owner, match)
        recordPlacedCores(state, 0)
        return "replaced"
    }
    if (ctx.chosenOption === VOID_CORE_OPTION_CORE) {
        setVoidCoreDrawDecision(state, owner, "declined")
        return "declined"
    }
    if (parseVoidCoreDrawOption(ctx.chosenOption) === "draw" || !state.interactiveTargets) {
        setVoidCoreDrawDecision(state, owner, "replaced")
        applyVoidCoreGainToDraw(state, owner, match)
        recordPlacedCores(state, 0)
        return "replaced"
    }
    requestChoice(
        state,
        owner,
        `${getCard(match.inst.cardId).name}：ボイドからコアを増やすかわりに、デッキから${match.effect.drawCount}枚ドローしますか？`,
        [],
        false,
        action,
        self,
        "option",
        [voidCoreDrawOptionLabel(match.effect.drawCount), VOID_CORE_OPTION_CORE],
        undefined,
        undefined,
        { sourceCardId: match.inst.cardId, effectDefId: match.effect.id },
    )
    return "asked"
}
