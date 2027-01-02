// timedEffect の組み合わせ検査（ハンドラが受けられない形を validate:cards で落とす）と、
// 全体ルールのカウンタ許可表。timedEffect.ts の行数上限のため切り出した（振り分けと同じ判定をここ1か所に置く）
import type { AuraCounter, EffectCounter } from "../../type"

const ONLY_NEXT_REFRESH = ["cantRefresh", "trashCoreReturnCap", "trashCoreReturnMinus"] as const

// 全体ルールの「1体につき」は共有層（countAuraCounter）で計算のたびに数えるので、そこで数えられるものだけ受ける
// ponytail: 必要になったカウンタだけ並べている。足すときは countAuraCounter が数えられるか確かめてからここへ
const RULE_COUNTERS = [
    "ownExhausted",
    "ownLife",
    "ownCount",
    "opponentHand",
    "exhaustedEnemies",
    "targetSymbols",
    "targetBofuCount",
    "ownRestedNexuses",
    "targetSameFamilyOwn",
    "readyEnemies",
    "ownReserve",
    "ownNexuses",
    "allNexuses",
    "ownTrashCores",
    "opponentTrashCores",
    "ownBraveSpirits",
    "selfCores",
    "battlingOpponentSymbols",
    "battlingOpponentCombinedSymbols",
    "opponentFieldColors",
    "opponentFieldSpiritColors",
    "ownDistinctTeamSpirits",
] as const satisfies readonly (AuraCounter & EffectCounter)[]

// RULE_COUNTERS は文字列軸だけなので、オブジェクト形の軸（{ownFamily}等）はキー名で許可する
const RULE_COUNTER_KEYS = ["bpOfInstance", "ownFamily", "ownNameIncludes", "anyNameIncludes", "ownColor", "ownNexusColor", "ownKeyword", "enemyCost", "ownSpirits", "opponentSpirits", "ownDistinctNameSpirits"] as const

export function isAllowedRuleCounter(counter: EffectCounter): boolean {
    if (typeof counter === "string") return (RULE_COUNTERS as readonly string[]).includes(counter)
    return (RULE_COUNTER_KEYS as readonly string[]).some((k) => k in counter)
}

// ハンドラの振り分け（placeTimedEffect と各 place* の入口）が受けられない duration・target・all・side と
// content の組み合わせ。書くと無言で不発になるか期間が別のものに化けるので、validate:cards がここで落とす
// （#2125。BSC33-029・044 の target:"self"＋duration:"nextOwnStart" が placeOwnOne で無言不発だった）。
// 判別共用体で塞ぐには content ごとに型を割る大きな変更になるため、振り分けと同じ1か所の判定で塞ぐ
export function timedEffectComboError(action: {
    duration: string
    target?: string
    all?: boolean
    side?: string
    filter?: unknown
    count?: unknown
    countCounter?: unknown
    grandwalkerTarget?: unknown
    content: { type: string; battle?: string; scope?: string; lock?: string; rule?: { type: string }; set?: unknown; max?: unknown; min?: unknown; up?: unknown; upCounter?: unknown; color?: unknown; declared?: unknown }[]
}): string | null {
    const types = action.content.map((c) => c.type)
    const has = (...ts: string[]) => types.some((t) => ts.includes(t))
    const every = (...ts: string[]) => types.every((t) => ts.includes(t))
    const bad = (what: string) => `timedEffect の ${what} はハンドラが受けられない組み合わせ（無言で不発になる）`
    if (action.duration === "game" && !every("playerRule", "cantRefresh")) return bad(`duration:"game"＋content:${types.join("・")}`)
    const nextOnly = (c: { type: string; rule?: { type: string } }) =>
        (ONLY_NEXT_REFRESH as readonly string[]).includes(c.type) &&
        !(c.type === "cantRefresh" && ["turn", "game", "nextOpponentRefreshEnd", "nextOpponentAttackStep", "nextOpponentEndStep"].includes(action.duration))
    const nextRefreshImmune = action.duration === "nextRefresh" && every("immune")
    if ((action.duration === "nextRefresh") !== (nextRefreshImmune || action.content.every((c) => nextOnly(c) || (c.type === "playerRule" && (c.rule?.type === "skipMainStep" || c.rule?.type === "skipSteps"))))) {
        return bad(`duration:"${action.duration}"＋content:${types.join("・")}`)
    }
    if (action.duration === "step" && !every("symbolLoss", "symbolAdd", "playerRule", "attackOwnSide")) return bad(`duration:"step"＋content:${types.join("・")}`)
    if (has("funsaiMillBonusPerSymbol") && action.duration !== "turn") return bad(`duration:"${action.duration}"＋content:funsaiMillBonusPerSymbol（期間はターン固定）`)
    if (has("funsaiMillBonusPerSymbol") && has("braveBpBonusZero", "braveCostAs", "destroyedCoresTo", "lifeDamageCoresTo", "sourceEffectCoresToTrash", "magicRepeat", "trashCoreReturnCap", "trashCoreReturnMinus", "lifeLossDeckExcludeGuard", "triggerSwap", "symbolAddFromOwn", "compareBy", "swapBattleBp", "invertBattleWinner", "restedNexusEffectsDisabled", "coresProtected", "battleLock", "playerRule", "countAs")) return bad(`content:funsaiMillBonusPerSymbol と並べられない content:${types.join("・")}`)
    if (action.target === "lastTargets") {
        // placeLastTargets は内容をそのまま記録する。置くときに変換・選択が要る内容と、別の置き方へ振り分けられる内容は書けない
        if (has("braveBpBonusZero", "braveCostAs", "destroyedCoresTo", "lifeDamageCoresTo", "sourceEffectCoresToTrash", "magicRepeat", "trashCoreReturnCap", "trashCoreReturnMinus", "lifeLossDeckExcludeGuard", "triggerSwap", "symbolAddFromOwn", "compareBy", "swapBattleBp", "invertBattleWinner", "restedNexusEffectsDisabled", "battleLock", "playerRule", "countAs") || action.content.some((c) => c.type === "coresProtected" && (c.battle === "blocker" || c.scope === "allField"))) return bad(`target:"lastTargets"＋content:${types.join("・")}`)
        const lv = action.content.find((x) => x.type === "level")
        if (lv && lv.set === undefined && lv.max !== true && lv.min !== true) return bad(`target:"lastTargets"＋content:level（set／max／min だけ）`)
        if (action.content.some((x) => x.type === "color" && x.color === undefined)) return bad(`target:"lastTargets"＋色なし content:color`)
    }
    const ownOne = action.content.some((c) =>
        ["canBlockWhileRested", "grantTrigger", "untargetableByOpponentMagic", "funsaiMillBonusPerSymbol"].includes(c.type) ||
        (c.type === "immune" && action.side !== "opponent") ||
        (c.type === "colorless" && action.side === "own") ||
        (c.type === "noBpCompareDestroy" && action.target !== "self") ||
        (c.type === "blockCost" && action.side === "own"))
    if (action.count !== undefined || action.countCounter !== undefined) {
        const multiCount = action.countCounter !== undefined || (action.count !== undefined && action.count !== 1)
        if (action.all || action.grandwalkerTarget !== undefined || action.target !== undefined) return bad(`all/target＋count/countCounter`)
        if (has("braveBpBonusZero", "braveCostAs", "destroyedCoresTo", "lifeDamageCoresTo", "trashCoreReturnCap", "lifeLossDeckExcludeGuard", "triggerSwap", "symbolAddFromOwn", "compareBy", "swapBattleBp", "invertBattleWinner", "restedNexusEffectsDisabled", "coresProtected", "battleLock", "playerRule")) return bad(`count/countCounter＋content:${types.join("・")}`)
        if (multiCount && (has("countAs", "color", "keyword") || ownOne)) return bad(`複数 count/countCounter＋content:${types.join("・")}`)
        if (!has("bp") && has("symbolAdd", "symbolSet", "cost", "symbolLoss") && (action.countCounter !== undefined || action.count === "any")) return bad(`count:"any"/countCounter＋content:${types.join("・")}`)
        if (has("bp", "unblockable") && action.count === "any") return bad(`count:"any"＋content:${types.join("・")}`)
    }
    if (has("braveBpBonusZero", "braveCostAs")) {
        return ["turn", "battle", "effect"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋ブレイヴ値の content`)
    }
    if (has("triggerSwap")) return action.duration === "turn" ? null : bad(`duration:"${action.duration}"＋content:triggerSwap（期間はターン固定）`)
    if (has("lifeLossDeckExcludeGuard")) {
        const ok = action.duration === "turn" && action.side === "own" && !action.all && action.target === undefined && every("lifeLossDeckExcludeGuard")
        return ok ? null : bad(`content:lifeLossDeckExcludeGuard は duration:"turn"・side:"own" の単独だけ`)
    }
    if (has("magicRepeat")) {
        const ok = action.duration === "turn" && action.side === "own" && !action.all && action.target === undefined && every("magicRepeat")
        return ok ? null : bad(`content:magicRepeat は duration:"turn"・side:"own" の単独だけ`)
    }
    if (action.content.some((c) => c.type === "coresProtected" && c.scope === "allField")) {
        const ok = ["nextOwnStart", "turn", "battle"].includes(action.duration) && !action.all && action.target === undefined && every("coresProtected")
        return ok ? null : bad(`content:coresProtected(scope:"allField") は duration:"nextOwnStart"/"turn"/"battle"・all/target 無しの単独だけ`)
    }
    if (action.content.some((c) => c.type === "coresProtected" && c.scope === "opponentFieldAndGrandwalkers")) {
        const ok = action.duration === "nextOpponentEndStep" && action.side === "opponent" && !action.all && action.target === undefined && every("coresProtected")
        return ok ? null : bad(`content:coresProtected(scope:"opponentFieldAndGrandwalkers") は duration:"nextOpponentEndStep"・side:"opponent"・all/target 無しの単独だけ`)
    }
    if (action.target !== "lastTargets" && !has("bp") && has("symbolAdd", "symbolSet", "cost", "symbolLoss")) {
        if (action.all && has("symbolLoss")) return ["step", "turn"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋all＋content:symbolLoss`)
        if (action.all && has("symbolSet")) return ["battle", "step", "turn", "nextOpponentStart"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋all＋content:symbolSet`)
        if (action.all) return null // placeRule（下の all の判定へは進まない経路だが、記録は duration どおり置かれる）
        const c = action.content.find((x) => ["symbolAdd", "symbolSet", "cost"].includes(x.type))
        if (c?.type === "cost") return action.duration === "turn" || (action.target === "self" && (action.duration === "battle" || action.duration === "effect")) ? null : bad(`duration:"${action.duration}"＋content:cost（期間はターン固定。target:"self" のバトル中・効果中だけ可。SJ18-02・03・SD52-014）`)
        if (c?.type === "symbolAdd" && c.color === undefined && c.declared === undefined) return action.duration === "turn" ? null : bad(`duration:"${action.duration}"＋色なし content:symbolAdd（期間はターン固定）`)
        if (c?.type === "symbolSet") return ["turn", "battle"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋content:symbolSet`)
        return null
    }
    if (action.all && has("grantTrigger")) {
        return action.duration === "turn" && action.side === "own" ? null : bad(`all＋content:grantTrigger は duration:"turn"・side:"own" だけ`)
    }
    if (!action.all && action.target !== "lastTargets" && ownOne) {
        if (action.target === "self") {
            return ["turn", "battle", "nextOwnStart", "nextOwnMainStep", "nextOpponentEndStep", "nextOwnEndStep"].includes(action.duration) ? null : bad(`target:"self"＋duration:"${action.duration}"＋content:${types.join("・")}`)
        }
        if (action.target === "event" && every("immune") && ["turn", "battle", "nextRefresh"].includes(action.duration)) return null
        const enemy = action.side === undefined && every("canBlockWhileRested", "mustBlock")
        const okDuration = action.duration === "turn" ||
            (action.duration === "battle" && (enemy || has("canBlockWhileRested", "grantTrigger", "untargetableByOpponentMagic", "immune", "noBpCompareDestroy", "colorless") ||
                (has("blockCost") && action.side === "own")))
        return okDuration && (action.side === "own" || enemy) ? null : bad(`duration:"${action.duration}"・side:"${action.side ?? "なし"}"＋content:${types.join("・")}`)
    }
    if (action.all && has("suppressTrigger")) {
        return ["turn", "battle"].includes(action.duration) && action.filter === undefined ? null : bad(`all＋content:suppressTrigger＋duration:"${action.duration}"`)
    }
    if (has("compareBy", "swapBattleBp", "invertBattleWinner", "restedNexusEffectsDisabled") || action.content.some((c) => c.type === "coresProtected" && c.battle === "blocker")) {
        return ["turn", "battle"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋バトル解決の content`)
    }
    if (has("countAs")) return action.duration === "turn" ? null : bad(`duration:"${action.duration}"＋content:countAs（期間はターン固定）`)
    if (has("unblockable")) return null // placeUnblockable が duration どおり記録する
    if (has("battleLock")) {
        const ok = action.duration === "battle" || action.duration === "firstAttackBattle" ||
            (action.duration === "turn" && action.content.every((c) => c.type !== "battleLock" || c.lock === "magic"))
        return ok && action.side !== "both" ? null : bad(`duration:"${action.duration}"・side:"${action.side ?? "なし"}"＋content:battleLock`)
    }
    if (has("playerRule")) {
        const ok = ["game", "turn", "battle", "step", "beforeBlock", "nextOwnStart", "nextOpponentTurn", "nextOpponentEndStep"].includes(action.duration) ||
            (action.duration === "nextRefresh" && action.content.every((c) => c.type === "playerRule" && (c.rule?.type === "skipMainStep" || c.rule?.type === "skipSteps")))
        return ok ? null : bad(`duration:"${action.duration}"＋content:playerRule`)
    }
    if (!action.all && has("level")) {
        const c = action.content.find((x) => x.type === "level")!
        const ok = action.duration === "turn" ||
            (action.duration === "battle" && (c.set !== undefined || c.max === true || c.min === true || c.up !== undefined || c.upCounter !== undefined))
        return ok ? null : bad(`duration:"${action.duration}"＋content:level`)
    }
    if (!action.all && has("keyword")) return action.duration === "turn" ? null : bad(`duration:"${action.duration}"＋content:keyword（期間はターン固定）`)
    if (has("bp") && !action.all) {
        return ["turn", "battle"].includes(action.duration) ? null : bad(`duration:"${action.duration}"＋content:bp（期間はターン／バトルに化ける）`)
    }
    if (action.all) {
        if (has("level") && !["turn", "battle"].includes(action.duration)) return bad(`all＋duration:"${action.duration}"＋content:level（期間はターン／バトルに化ける）`)
        const ok = action.duration === "turn" ||
            action.duration === "nextOpponentStart" ||
            (action.duration === "game" && every("cantRefresh")) ||
            (action.duration === "nextRefresh" && every("cantRefresh")) ||
            (action.duration === "nextOwnStart" && every("immune")) ||
            has("level", "effectsDisabled", "bp")
        return ok ? null : bad(`all＋duration:"${action.duration}"＋content:${types.join("・")}`)
    }
    return null
}
