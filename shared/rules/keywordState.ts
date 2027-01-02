// 盤面の付与効果を考慮したキーワード・系統の判定（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { instKind } from "./level"
import { matchingGrandwalkers, referencedNexuses } from "./grandwalker"
import { combatants, countedSpirits } from "./tenshin"
import { isAttacking } from "./battleSides"
import { KEYWORD_REGISTRY } from "../keywords"
import { noteCoverage, noteKeyword } from "../coverage"

import type {
    CardData,
    CardInstance,
    EffectAction,
    EffectDef,
    FlashSummonCondition,
    Color,
    FamilyFilter,
    Keyword,
    PlayerId,
    ResolvedTargetFilter,
    WhileCombined,
} from "../../server/src/type"
import type { Board } from "../board"
import { boardCountOf } from "./count"
import { handSizeOf } from "./symbols"
import { card } from "../cardDb"
import { unknownCondition } from "../unknownCondition"
import { checkAuraCondition, countSpiritsWeighted, effectiveBp } from "./bp"
import { hostsForWhileCombined } from "./imajin"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { canDiscardHand, canExhaustNexus, timedContentsOn, timedKeywords, zoneSpiritEffectsDisabled } from "./constraints"
import { braveHostAccepts, combinedGateOk, continuousNegatedFor, effectActiveOnBoard, entryActive, type BraveHostEffect } from "./effectStop"
import { bravesOf, lentSpiritsOf, cardHasColor, cardHasKourin, combinedBraveColorsOk, combinedBraveEntryOk, hostsOf, ownAllHaveTeam, currentLevel, effectActiveAtLevel, effectActiveOn, effectSources, instColors, instEffectsSuppressed, instFamilies, instHasColor, instHasCost, instIsCombined, instIsVanilla, isVanillaCard, isVirtualSource, keywordMatches, battlers } from "./level"
import { fieldCandidates, instMatchesCostFilter, matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"
import { countTrashCards } from "./cardPick"

// ---- キーワード・系統の状態判定（盤面の付与効果を考慮する） ----

// 個体の種別（hostKinds 判定。創界神ネクサスは field.grandwalkers、アルティメットは field.ultimates にいる個体）
export function hostKindOf(board: Board, ownerPid: PlayerId, inst: CardInstance): import("../../server/src/type").BraveHostKind {
    if (board.players[ownerPid].field.grandwalkers.includes(inst)) return "grandwalker"
    return board.players[ownerPid].field.ultimates.includes(inst) ? "ultimate" : "spirit"
}

// ブレイヴ側の誘発エントリ（triggered・step）の hostKinds 判定（キーワード版と同じ意味。Q20486・#882）。
// src（エントリを持つ個体）からホストを引く。『このブレイヴの召喚時』のように src 自身が主体の誘発でも
// ホストで判定し（直接合体した先の種別）、ホストが居ない（合体していない）ときは偽
export function braveHostKindMatches(board: Board, ownerPid: PlayerId, src: CardInstance, effect: BraveHostEffect): boolean {
    if (effect.hostKinds === undefined) return true
    const host = hostsOf(board.players[ownerPid], src)[0]
    return host !== undefined && braveHostAccepts(board, ownerPid, host, src, effect)
}

// kind:"keyword" の condition 判定。selfHasSoulCore はホスト（inst）に置かれている間、
// soulCoreIn は【封印時】等の置き場所条件（#1553）
function keywordConditionMet(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "keyword" }>["condition"]>,
): boolean {
    if ("selfHasSoulCore" in cond) return selfHasSoulCore(board, inst)
    if ("soulCoreIn" in cond) return soulCoreInZone(board, ownerPid, cond.soulCoreIn)
    if ("count" in cond) return checkAuraCondition(board, ownerPid, cond, inst)
    const _exhaustive: never = cond
    return unknownCondition("keyword", _exhaustive)
}

// 状態を考慮したキーワード判定：カード静的 ‖ 一時付与（tempKeywords） ‖ 継続付与（keywordGrant）。
// フィールド上のスピリットを判定する箇所はすべてこちらを使う（手札の神速判定はカード静的な hasKeyword のまま）
export function spiritHasKeyword(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
): boolean {
    // 「持つ効果すべては発揮されない」を受けている個体は、静的キーワードも付与キーワードも発揮しない
    // （kind:"spiritEffectsDisabledGrant"。BS07ルナースラッシュ）
    if (instEffectsSuppressed(inst)) return false
    // 《煌臨》を持つ＝kind:"kourin" エントリを持つ（cardHasKourin が単一の判定。#1914 F1）
    if (keyword === "kourin") return cardHasKourin(inst.cardId)
    if (LABELED_KEYWORDS.has(keyword) && spiritHasLabeledKeyword(board, ownerPid, inst, keyword)) return true
    // カード静的なキーワード。**【合体時】のキーワードは合体しているときだけ**（BS10のブレイヴ：
    // 【合体時】【激突】など）。
    // **合体しているブレイヴのキーワードもホスト側でここに合流させる**（合体スピリットは1体として
    // 振る舞う。bravesOf(inst) は inst がホストでないとき空配列を返すので安全）。
    // 「持つ」＝現在のレベルで発揮できる状態（Lv表記のあるキーワードはそのLvのときだけ）。
    // 合体中のブレイヴのキーワードはレベルを見ず、合体していれば持つ（2026-10-08 ユーザー確認）
    if (
        card(inst.cardId).effects.some(
            (e) =>
                e.kind === "keyword" &&
                e.condition === undefined &&
                e.outsideFieldOnly !== true &&
                keywordMatches(e.keyword, keyword) &&
                (e.whileCombined === undefined || instIsCombined(inst)) &&
                combinedBraveEntryOk(inst, e) &&
                effectActiveAtLevel(e.levels, currentLevel(inst).level),
        )
    ) {
        return true
    }
    // 【合体時】キーワードは、合体していなくても combinedEffectsUsable の付与を受けていれば持つ（BS30-X08-4）
    if (
        card(inst.cardId).effects.some(
            (e) =>
                e.kind === "keyword" &&
                e.outsideFieldOnly !== true &&
                keywordMatches(e.keyword, keyword) &&
                combinedGateOk(board, ownerPid, inst, e) &&
                // condition つきキーワード（BS31-079-3）は条件を満たす間だけ持つ
                (e.condition === undefined || keywordConditionMet(board, ownerPid, inst, e.condition)) &&
                combinedBraveEntryOk(inst, e) &&
                effectActiveAtLevel(e.levels, currentLevel(inst).level),
        )
    ) {
        return true
    }
    if (
        [...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)].some((src) =>
            card(src.cardId).effects.some(
                (e) =>
                    e.kind === "keyword" &&
                    e.outsideFieldOnly !== true &&
                    keywordMatches(e.keyword, keyword) &&
                    // hostKinds があるエントリは合体先の種別が合うときだけ合流する（Q20486）
                    (e.hostKinds === undefined || e.hostKinds.includes(hostKindOf(board, ownerPid, inst))) &&
                    // condition つきキーワード（BS31-079-3）はホストにソウルコアがある間だけ合流する
                    (e.condition === undefined || keywordConditionMet(board, ownerPid, inst, e.condition)) &&
                    // 合体中のブレイヴのキーワードは【合体時】のものだけ（BRAVE.md §12 の #8）
                    combinedBraveEntryOk(src, e) &&
                    combinedGateOk(board, ownerPid, src, e, inst) &&
                    (src.lentSpiritHostId === undefined || effectActiveAtLevel(e.levels, currentLevel(src).level)),
            ),
        )
    ) {
        return true
    }
    if (timedKeywords(board, inst).some((k) => keywordMatches(k.keyword, keyword))) return true
    return hasContinuousKeywordGrant(board, ownerPid, inst, keyword)
}

// 計測用：inst が実際に持つ【keyword】のエントリを記録する。合体中のブレイヴ経由のキーワードは
// inst.cardId の効果には無いので、ブレイヴ側のエントリも拾う（self.cardId だけを引く計測点は合体では素通りする）
export function noteHeldKeyword(board: Board, ownerPid: PlayerId, inst: CardInstance, keyword: Keyword): void {
    noteKeyword(card(inst.cardId).effects, keyword, currentLevel(inst).level)
    for (const b of bravesOf(board.players[ownerPid], inst)) noteKeyword(card(b.cardId).effects, keyword)
    for (const v of lentSpiritsOf(board.players[ownerPid], inst)) noteKeyword(card(v.cardId).effects, keyword, currentLevel(v).level)
}

// ラベルキーワード（KEYWORD_REGISTRY で labeled:true の項目）。TargetFilter.keyword はこの集合を
// spiritHasLabeledKeyword（Lv条件を尊重）で解決し、旧キーワードは従来どおり spiritHasKeyword を使う
export const LABELED_KEYWORDS: ReadonlySet<Keyword> = new Set(
    (Object.keys(KEYWORD_REGISTRY) as Keyword[]).filter((k) => "labeled" in KEYWORD_REGISTRY[k] && KEYWORD_REGISTRY[k].labeled === true),
)

// mustBlockGrant が target に適用されるかの共通判定（RuleValidator.hasMustBlockAgainst と
// 【真・激突】の付与分保持判定の1か所化）
export function mustBlockGrantMatches(
    board: Board,
    ownerPid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "mustBlockGrant" }>,
    target: CardInstance,
    attacksThisTurn?: number,
): boolean {
    if (!entryActive(board, ownerPid, source, effect, currentLevel(source).level)) return false
    if (effect.phase !== undefined && board.phase !== effect.phase) return false
    if (effect.turn === "own" && ownerPid !== board.turnPlayer) return false
    if (effect.turn === "opponent" && ownerPid === board.turnPlayer) return false
    if (effect.kinds !== undefined && !effect.kinds.includes(instKind(target) === "ultimate" ? "ultimate" : "spirit")) return false
    if (effect.combinedBraveColors !== undefined && !combinedBraveColorsOk(board.players[ownerPid], target, effect.combinedBraveColors)) return false
    if (effect.firstAttackOnly && attacksThisTurn !== undefined && attacksThisTurn !== 1) return false
    if (effect.selfOnly === true && source.instanceId !== target.instanceId) return false
    if (effect.colorFilter !== undefined && !effect.colorFilter.some((c) => instColors(target).includes(c))) return false
    if (effect.familyFilter !== undefined && !matchesFamilyFilter(board, ownerPid, target, effect.familyFilter)) return false
    return true
}

function hasShinGekitotsuGrant(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    if (timedContentsOn(board, inst).some((c) => c.type === "opponentMustBlock" && c.shinGekitotsu === true)) return true
    for (const source of effectSources(board, ownerPid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "mustBlockGrant" || effect.shinGekitotsu !== true) continue
            if (mustBlockGrantMatches(board, ownerPid, source, effect, inst)) return true
        }
    }
    return false
}

// 効果レコードの keyword ラベル（triggered/activated の effect.keyword、kind:"keyword" の宣言レコード）に
// よるキーワード保持判定。【増幅】/【水流】のように挙動が起動効果そのもので kind:"keyword" の宣言
// エントリを持たない26系キーワード用（【激突】は宣言レコードを持つが、Lv条件を尊重するためこちらで判定）。
// spiritHasKeyword と違い**現在Lvを尊重する**（Lv2書きの【増幅】/【激突】はLv1では「持たない」）。
// 合体ブレイヴのラベルもホスト側へ合流させる（spiritHasKeyword と同じホスト合流パターン）。
// そのうえで一時付与（timedEffect の keyword＝「このターンの間【激突】を与える」等）も見る。
// 呼び出し側は LABELED_KEYWORDS のキーワードだけなので、旧キーワード（soku等）の挙動は不変
export function spiritHasLabeledKeyword(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
): boolean {
    if (instEffectsSuppressed(inst)) return false
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            // openedBy / keywordRevealCostAs / keywordRevealCostMod の keyword 欄は保持ラベルではない（#1563）
            if (effect.kind === "openedBy" || effect.kind === "keywordRevealCostAs" || effect.kind === "keywordRevealCostMod") continue
            // kind:"keyword" の宣言レコードも levels 付きで拾う（Lv2書きの宣言はLv1では「持たない」）
            // keywordRevealCount／Rest／SummonRefreshed の keyword は対象のキーワードで、保持ラベルではない（§4.2）
            if (effect.kind === "keywordRevealCount" || effect.kind === "keywordRevealRest" || effect.kind === "keywordSummonRefreshed") continue
            if ((effect as { keyword?: Keyword }).keyword !== keyword) continue
            if (!effectActiveAtLevel((effect as { levels?: number[] | null }).levels ?? null, level)) continue
            if (!combinedGateOk(board, ownerPid, src, effect as { whileCombined?: WhileCombined }, inst)) continue
            // 合体中のブレイヴ（src）のエントリは【合体時】のものだけ（BRAVE.md §12 の #8）
            if (!combinedBraveEntryOk(src, effect)) continue
            // Q6291：【封印時】の【雷神速】は、自分が《封印》していないときは持たない扱い
            if (effect.kind === "flashSummonFromHand" && effect.condition?.soulCoreIn !== undefined && !soulCoreInZone(board, ownerPid, effect.condition.soulCoreIn)) continue
            return true
        }
    }
    if (timedKeywords(board, inst).some((k) => keywordMatches(k.keyword, keyword))) return true
    if (keyword === "shinGekitotsu" && hasShinGekitotsuGrant(board, ownerPid, inst)) return true
    return false
}

// キーワードを「持つ」かの共通判定：26系ラベルキーワードは spiritHasLabeledKeyword、旧キーワードは spiritHasKeyword
export function spiritHasKeywordOrLabel(board: Board, ownerPid: PlayerId, inst: CardInstance, keyword: Keyword): boolean {
    // 「【X】を持つ」は効果で得たキーワードを含める（2026-09-25 ユーザー決定）。ラベル付きも継続の付与を見る
    if (!LABELED_KEYWORDS.has(keyword)) return spiritHasKeyword(board, ownerPid, inst, keyword)
    return spiritHasLabeledKeyword(board, ownerPid, inst, keyword) || (!instEffectsSuppressed(inst) && continuousKeywordGrantCount(board, ownerPid, inst, keyword) > 0)
}

// KEYWORD_REGISTRY 上のラベルとは別の派生効果名を持つエントリの表示名（《神速封印》等は keyword:"fuuin" だが効果名に「神速」を含む。Q6154・Q6171・Q6173）
export function derivedKeywordLabel(effect: EffectDef): string | undefined {
    if (effect.kind === "flashSummonFromHand" && effect.keyword === "fuuin") return "神速封印"
    if (effect.kind === "triggered" && effect.trigger === "onDeploy" && effect.keyword === "fuuin") return "星座封印"
    return undefined
}

// 効果名（キーワード名）に query を含む効果を持つか（BS38 F10：Q6154・Q6171・Q6173）。
// KEYWORD_REGISTRY の表示名一致（【神速】【ソウル神速】【烈神速】【雷神速】等、付与込み）と、
// fuuin 派生（《神速封印》等。通常《封印》とは区別）の両方を見る
export function spiritHasKeywordNameContaining(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    query: string,
): boolean {
    if (instEffectsSuppressed(inst) || query.length === 0) return false
    for (const k of Object.keys(KEYWORD_REGISTRY) as Keyword[]) {
        if (KEYWORD_REGISTRY[k].label.includes(query) && spiritHasKeywordOrLabel(board, ownerPid, inst, k)) return true
    }
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            const label = derivedKeywordLabel(effect)
            if (label === undefined || !label.includes(query)) continue
            if (!effectActiveAtLevel((effect as { levels?: number[] | null }).levels ?? null, level)) continue
            if (!combinedGateOk(board, ownerPid, src, effect as { whileCombined?: WhileCombined }, inst)) continue
            if (!combinedBraveEntryOk(src, effect)) continue
            if (effect.kind === "flashSummonFromHand" && effect.condition?.soulCoreIn !== undefined && !soulCoreInZone(board, ownerPid, effect.condition.soulCoreIn)) continue
            return true
        }
    }
    return false
}

// カード（手札・手元など場に出る前）が効果名に query を含む効果を持つか（Q6239：「神速」→【神速】【ソウル神速】【烈神速】【雷神速】《神速封印》等。BS39-023-1）
export function cardHasKeywordNameContaining(
    board: Board | undefined,
    pid: PlayerId | undefined,
    c: CardData,
    query: string,
): boolean {
    if (query.length === 0) return false
    for (const k of Object.keys(KEYWORD_REGISTRY) as Keyword[]) {
        if (!KEYWORD_REGISTRY[k].label.includes(query)) continue
        const staticHit = c.effects.some((e) => {
            if ((e as { keyword?: Keyword }).keyword !== k) return false
            if (e.kind === "flashSummonFromHand" && e.condition?.soulCoreIn !== undefined && board !== undefined && pid !== undefined && !soulCoreInZone(board, pid, e.condition.soulCoreIn)) return false
            return true
        })
        if (staticHit) return true
        if (board !== undefined && pid !== undefined) {
            if (hasHandKeywordGrant(board, pid, c, k)) return true
            if ((board.players[pid].tempHandKeywordGrants ?? []).some((g) => g.cardId === c.cardId && g.keyword === k)) return true
        }
    }
    for (const effect of c.effects) {
        const label = derivedKeywordLabel(effect)
        if (label === undefined || !label.includes(query)) continue
        if (effect.kind === "flashSummonFromHand" && effect.condition?.soulCoreIn !== undefined && board !== undefined && pid !== undefined && !soulCoreInZone(board, pid, effect.condition.soulCoreIn)) continue
        return true
    }
    return false
}

// 場の個体がカード静的にキーワードを持つか（付与は見ない）。Lv表記のあるキーワードは現在のレベルのときだけ。
// 付与を見ると自己参照になる箇所（継続効果の再構築中など）と、【氷壁】の発揮の判定が使う
export function instHasStaticKeyword(inst: CardInstance, keyword: Keyword): boolean {
    const level = currentLevel(inst).level
    return card(inst.cardId).effects.some(
        (e) =>
            e.kind === "keyword" &&
            e.outsideFieldOnly !== true &&
            keywordMatches(e.keyword, keyword) &&
            (e.whileCombined === undefined || instIsCombined(inst)) &&
            // inst 自身が合体中のブレイヴのときは【合体時】のものだけ（BRAVE.md §12 の #8）
            combinedBraveEntryOk(inst, e) &&
            effectActiveAtLevel(e.levels, level),
    )
}

// 【氷壁】の色（kind:"magicNegate"のcolors。BS08-032等）。同じカードの複数レベルに分かれていることがあるので
// 現在レベルで有効なエントリすべての色を合わせて返す（OR）。合体しているブレイヴの【氷壁】もホストへ合流させる
// （spiritHasKeywordと同じホスト合流パターン）。無効化されていても「持っている」扱いにするため
// magicNegate自体が発揮できるか（コスト等）は見ない＝levels一致だけで判定する（Q3703／Q25026〜Q25028）
export function iceWallColorsOf(board: Board, ownerPid: PlayerId, inst: CardInstance): Color[] {
    if (instEffectsSuppressed(inst)) return []
    const colors = new Set<Color>()
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "magicNegate") continue
            if (!entryActive(board, ownerPid, src, effect, level, inst)) continue
            for (const c of effect.colors ?? []) colors.add(c)
        }
    }
    return [...colors]
}

const ALL_KIDO_COLORS: readonly Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 【起導】のアクション（pay→activateBurstIgnoringCondition）から対象色を取り出す。色指定なしは全色
export function kidoActionColors(action: EffectAction): Color[] {
    const inner = action.type === "pay" ? action.then : action
    if (inner.type !== "activateBurstIgnoringCondition") return []
    const c = inner.filter?.color
    if (c === undefined) return [...ALL_KIDO_COLORS]
    return Array.isArray(c) ? [...c] : [c]
}

// 個体自身（合体中ブレイヴ含む）が素で持つ【起導】の色。現在Lvで有効なものだけ
export function instStaticKidoColors(board: Board, ownerPid: PlayerId, inst: CardInstance): Color[] {
    const colors = new Set<Color>()
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "triggered" || effect.keyword !== "kido") continue
            if (!effectActiveAtLevel(effect.levels, level)) continue
            if (!combinedGateOk(board, ownerPid, inst, effect)) continue
            if (!combinedBraveEntryOk(src, effect)) continue
            for (const c of kidoActionColors(effect.action)) colors.add(c)
        }
    }
    return [...colors]
}

// 盤面の継続付与（keywordGrant keyword:"kido"）を含めた【起導】の色（P15-20-1）
export function kidoColorsOf(board: Board, ownerPid: PlayerId, inst: CardInstance): Color[] {
    if (instEffectsSuppressed(inst)) return []
    const colors = new Set<Color>(instStaticKidoColors(board, ownerPid, inst))
    for (const source of effectSources(board, ownerPid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant" || effect.keyword !== "kido") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, ownerPid, source, effect, sourceLevel)) continue
            if (effect.onlyWhileSpiritState && instIsCombined(source)) continue
            if (effect.phase && board.phase !== effect.phase) continue
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            if (!keywordGrantTargetMatches(board, ownerPid, source, effect, inst)) continue
            noteCoverage(effect, "keywordGrant")
            for (const c of effect.colors ?? []) colors.add(c)
        }
    }
    return [...colors]
}

// 継続付与（keywordGrant keyword:"spiritSoul"）で得た【スピリットソウル】の色（P16-13）。
// 印刷分は kind:"symbolWhenSummoning" が別に数えるので、ここは付与分だけ。同色の重複付与は1つに数える
export function grantedSpiritSoulColors(board: Board, ownerPid: PlayerId, inst: CardInstance): Color[] {
    if (instEffectsSuppressed(inst)) return []
    const colors = new Set<Color>()
    for (const source of effectSources(board, ownerPid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant" || effect.keyword !== "spiritSoul") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, ownerPid, source, effect, sourceLevel)) continue
            if (effect.onlyWhileSpiritState && instIsCombined(source)) continue
            if (effect.phase && board.phase !== effect.phase) continue
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            if (!keywordGrantTargetMatches(board, ownerPid, source, effect, inst)) continue
            noteCoverage(effect, "keywordGrant")
            for (const c of effect.colors ?? []) colors.add(c)
        }
    }
    return [...colors]
}

// 器N（BS12-057ハイドランディア【合体時】/BS12-069定規山脈）：「相手のスピリット/ブレイヴ/マジックの
// 効果でコアが0個になったとき、最高Lvとして破壊される」を持つか。destroySpiritが cause:"deplete" の
// 直前にこれを見て、通常の維持コア割れ（消滅・onDestroy不発火）ではなく破壊（onDestroy誘発あり・最大Lv扱い）に切り替える
export function hasDestroyAsMaxLevelGrant(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
): boolean {
    if (instEffectsSuppressed(inst)) return false
    // target:"self"：発生源自身（【合体時】なら bravesOf で合体中ブレイヴの効果もホストへ合流させる。
    // spiritHasKeyword と同じホスト合流パターン。BS12-057）
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "destroyAsMaxLevelGrant" || effect.target !== "self") continue
            if (!entryActive(board, ownerPid, src, effect, currentLevel(src).level)) continue
            noteCoverage(effect, "destroyAsMaxLevelGrant")
            return true
        }
    }
    // target:"ownAll"：持ち主のフィールドの継続付与源から（BS12-069：ネクサスがスピリットすべてへ与える）
    for (const source of effectSources(board, ownerPid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "destroyAsMaxLevelGrant" || effect.target !== "ownAll") continue
            if (!entryActive(board, ownerPid, source, effect, currentLevel(source).level)) continue
            noteCoverage(effect, "destroyAsMaxLevelGrant")
            return true
        }
    }
    return false
}

// 継続付与（kind: "keywordGrant"）によるキーワード保持判定（暴双龍ディラノス）
export function hasContinuousKeywordGrant(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
): boolean {
    return continuousKeywordGrantCount(board, ownerPid, inst, keyword) > 0
}

// keywordGrant.minBp 用のBP参照。
// **相互再帰を切るためのガードを噛ませてある**：BPオーラは keywordFilter を持てるので
// 「キーワードを見る → BPを見る → BPオーラがキーワードを見る」で循環しうる。
// 再入したときはオーラ抜きの素のBP（レベル相当）で判定する
const bpForKeywordGrantInFlight = new Set<string>()
function bpForKeywordGrant(board: Board, ownerPid: PlayerId, inst: CardInstance): number {
    if (bpForKeywordGrantInFlight.has(inst.instanceId)) return currentLevel(inst).bp
    bpForKeywordGrantInFlight.add(inst.instanceId)
    try {
        return effectiveBp(board, ownerPid, inst)
    } finally {
        bpForKeywordGrantInFlight.delete(inst.instanceId)
    }
}

// 継続付与（kind: "keywordGrant"）で持つキーワードの指定数（【強襲】等、数値を伴うキーワード用。
// 一致するエントリのeffect.count（省略時1）を返す。該当なしは0（＝持たない）。
// hasContinuousKeywordGrant と同じ走査・絞り込みを共有する（BS08キマイラアサルト：付与する【強襲】はcount:1）
export function continuousKeywordGrantCount(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    keyword: Keyword,
    kyoka?: string, // keyword:"kyoka" の付与のうち、この種類（bpDestroy 等）だけを数える
    excludeExceptUltimate = false, // true のとき exceptUltimate の付与は数えない（アルティメットの効果に対する【強化】）
): number {
    const sources = effectSources(board, ownerPid)
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (effect.keyword !== keyword) continue
            if (kyoka !== undefined && effect.kyoka !== kyoka) continue
            if (excludeExceptUltimate && effect.exceptUltimate) continue
            // 【合体時】＝発生源自身が合体しているときだけ（BS13-005強暴竜ディラノ・レックス【合体時】Lv3）
            if (!entryActive(board, ownerPid, source, effect, sourceLevel)) continue
            // onlyWhileSpiritState＝whileCombinedの逆。発生源自身が合体しているときは発揮しない（BS13-056ホーク・ブレイカー）
            if (effect.onlyWhileSpiritState && instIsCombined(source)) continue
            if (effect.phase && board.phase !== effect.phase) continue
            // turn（BS07龍星皇メテオヴルムLv2-3：『自分のアタックステップ』）は phase と併用する
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            if (!keywordGrantTargetMatches(board, ownerPid, source, effect, inst)) continue
            noteCoverage(effect, "keywordGrant")
            return effect.count ?? 1
        }
    }
    return 0
}

// 対象インスタンス自身が持つ【装甲】の指定色数（静的keyword・期間つきの付与・継続付与armorColorsGrantedを
// 合算、重複除く）。AuraCounter "targetArmorColors"（アイシクルアサルト）専用。発生源ではなく**対象**基準の点に注意
export function targetArmorColorCount(board: Board, inst: CardInstance): number {
    const level = currentLevel(inst).level
    const colors = new Set<Color>()
    for (const e of card(inst.cardId).effects) {
        if (e.kind === "keyword" && e.keyword === "armor" && effectActiveAtLevel(e.levels, level)) {
            for (const c of e.colors ?? []) colors.add(c)
        }
    }
    for (const k of timedKeywords(board, inst)) {
        if (k.keyword === "armor") {
            for (const c of k.colors ?? []) colors.add(c)
        }
    }
    for (const c of inst.armorColorsGranted ?? []) colors.add(c)
    return colors.size
}

// 状態を考慮した系統判定：カード静的 ‖ 継続付与（kind: "familyGrant"。ポム／尖兵／音鳥クルーク）。
// 走査は effectSources 経由＝このターンだけの仮想発生源（lendSelfThisTurn で貸した継続効果）も含む
// 暗礁海域Lv1（kind:"familySuppression"）：条件に合うスピリットは系統をないものとして扱う。
// 両陣営のフィールドを走査する（発生源の持ち主を問わず「すべて」に効く）。
// ここでは系統を一切参照しないので、spiritHasFamily から呼んでも再帰しない
export function familiesSuppressed(board: Board, inst: CardInstance): boolean {
    // target:"opponentAll"（BS09-079キャラクターロスト）用に、対象の持ち主を割り出す
    const instPid: PlayerId | undefined = battlers(board.players.p1).some(
        (s) => s.instanceId === inst.instanceId,
    )
        ? "p1"
        : battlers(board.players.p2).some((s) => s.instanceId === inst.instanceId)
          ? "p2"
          : undefined
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "familySuppression") continue
                if (continuousNegatedFor(board, inst, source.instanceId, effect.id)) continue // N10
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.maxCores !== undefined && inst.cores > effect.maxCores) continue
                noteCoverage(effect, "familySuppression")
                // 「相手のスピリットすべて」＝発生源の持ち主のスピリットには効かない。
                // 対象の持ち主が分からないとき（場にいない個体）は効かせない側に倒す
                if (effect.target === "opponentAll" && (instPid === undefined || instPid === ownerPid)) continue
                return true
            }
        }
    }
    return false
}

// flashSummonFromHand.condition.count を Board 上で数える（F12・BSC28-X05-1）
function countFlashSummonCounter(
    board: Board,
    pid: PlayerId,
    counter: NonNullable<Extract<EffectDef, { kind: "flashSummonFromHand"; condition?: object }>["condition"]>["count"] & {},
): number | null {
    if ("ownTrashCards" in counter) return countTrashCards(board, pid, counter.ownTrashCards)
    switch (counter.side) {
        case "own":
        case "opponent":
        case "any": {
            const filter = counter.spirits
            const opp: PlayerId = pid === "p1" ? "p2" : "p1"
            const owners: PlayerId[] = counter.side === "own" ? [pid] : counter.side === "opponent" ? [opp] : [pid, opp]
            return owners.reduce(
                (n, owner) => n + countSpiritsWeighted(board, pid, owner, (s) => matchesTarget(board, owner, s, filter), undefined, filter),
                0,
            )
        }
        default: {
            const _exhaustive: never = counter.side
            unknownCondition("flashSummonFromHand.condition.count", _exhaustive)
            return null
        }
    }
}

// F54C-2（BS54-057）：flashSummonFromHand（payment:"returnOwnSpiritToHand"）で手札に戻せる自分のスピリット候補
export function flashSummonReturnSpiritCandidates(
    board: Board,
    pid: PlayerId,
    filter: ResolvedTargetFilter,
): CardInstance[] {
    return board.players[pid].field.spirits.filter((sp) => !isWaiting(sp) && matchesTarget(board, pid, sp, filter))
}

// C13A-8（CB13-031(A)）：flashSummonFromHand（payment:"freeExhaustOwnNexus"）で疲労させられる回復状態の自分のネクサス候補
export function flashSummonExhaustNexusCandidates(
    board: Board,
    pid: PlayerId,
    filter: { color: Color; family: string },
): CardInstance[] {
    // BS09-063 花の宮殿：疲労させられないネクサスでは払えない
    if (!canExhaustNexus(board, pid)) return []
    return board.players[pid].field.nexuses.filter(
        (n) => !n.isRested && !isWaiting(n) && instColors(n).includes(filter.color) && instFamilies(n).includes(filter.family),
    )
}

function flashSummonConditionMatches(board: Board, pid: PlayerId, c: FlashSummonCondition): boolean {
    const me = board.players[pid]
    if (c.ownLifeLostThisTurn && board.lifeLostThisTurn?.[pid] !== true) return false
    const color = c.ownTrashAllColor
    if (color !== undefined && !me.trashCards.every((id) => cardHasColor(card(id), color))) return false
    const family = c.ownTrashHasFamily
    if (family !== undefined && !me.trashCards.some((id) => cardHasFamily(board, pid, card(id), family))) return false
    if (c.ownAllHaveTeam !== undefined && !ownAllHaveTeam(board, pid, c.ownAllHaveTeam)) return false
    if (c.soulCoreIn && !soulCoreInZone(board, pid, c.soulCoreIn)) return false
    if (c.grandwalkers !== undefined && matchingGrandwalkers(board, pid, c.grandwalkers).length === 0) return false
    if (c.ownNexusHasFamily !== undefined && !referencedNexuses(me).some((n) => !isWaiting(n) && instFamilies(n).includes(c.ownNexusHasFamily!))) return false
    if (c.ownSixColorSpiritOrNexus && ![...me.field.spirits, ...referencedNexuses(me)].some((inst) => !isWaiting(inst) && new Set(instColors(inst)).size === 6)) return false
    if (c.opponentAttacker !== undefined) {
        const opp: PlayerId = pid === "p1" ? "p2" : "p1"
        const attackers = combatants(board.players[opp]).filter((s) => isAttacking(board, s.instanceId))
        if (!attackers.some((attacker) => matchesTarget(board, opp, attacker, c.opponentAttacker!))) return false
    }
    if (c.ownCount !== undefined) {
        const n = boardCountOf(board, pid)
        if (c.ownCount.atLeast !== undefined && n < c.ownCount.atLeast) return false
        if (c.ownCount.atMost !== undefined && n > c.ownCount.atMost) return false
    }
    if (c.count !== undefined) {
        const n = countFlashSummonCounter(board, pid, c.count)
        if (n === null || n < c.atLeast) return false
    }
    if (c.anyOf !== undefined && !c.anyOf.some((sub) => flashSummonConditionMatches(board, pid, sub))) return false
    return true
}

// kind:"flashSummonFromHand" の条件・ターン回数制限を満たすか（フラッシュ召喚・メインステップのリザーブ限定発揮の共通判定）
export function flashSummonFromHandConditionMet(
    board: Board,
    pid: PlayerId,
    cardId: string,
    e: Extract<EffectDef, { kind: "flashSummonFromHand" }>,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): boolean {
    const me = board.players[pid]
    if (e.onceScope === "name" && me.onceByNameUsed?.[card(cardId).name + e.id.slice(e.id.lastIndexOf("-e"))] === board.turn) return false
    if (e.payment === "free" && e.discardHandCost !== undefined && !canDiscardHand(board, pid)) return false
    if (e.payment === "returnOwnSpiritToHand" && flashSummonReturnSpiritCandidates(board, pid, e.returnOwnSpiritFilter).length === 0) return false
    if (e.payment === "freeExhaustOwnNexus" && flashSummonExhaustNexusCandidates(board, pid, e.exhaustOwnNexusFilter).length === 0) return false
    // 【トップガン】（CB16・Q1409・Q1414）：ブレイヴ以外の自分のスピリットがいないとき（スピリット状態のブレイヴ・ネクサスは数えない）
    if (e.keyword === "topGun" && e.noOwnNonBraveSpirits === true && me.field.spirits.some((sp) => !isWaiting(sp) && card(sp.cardId).type !== "brave")) return false
    if (e.payment === "normal" && "requireOtherHandAtLeast" in e && e.requireOtherHandAtLeast !== undefined) {
        const otherHand = zone === "hand" ? handSizeOf(me) - 1 : handSizeOf(me)
        if (otherHand < e.requireOtherHandAtLeast) return false
    }
    const c = e.condition
    if (c === undefined) return true
    return flashSummonConditionMatches(board, pid, c)
}

// kind:"flashSummonFromHand"（【雷神速】・【神速封印】・BS35-033・BS37-026・BS49-X02 等）：いまフラッシュタイミングで有効なエントリを返す
export function activeFlashSummonFromHand(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): Extract<EffectDef, { kind: "flashSummonFromHand" }> | undefined {
    if (zoneSpiritEffectsDisabled(board, cardId)) return undefined
    for (const e of card(cardId).effects) {
        if (e.kind !== "flashSummonFromHand") continue
        const from = e.from ?? "hand"
        const zoneOk =
            zone === "tegamotoFaceDown"
                ? from === "handOrTegamotoFaceDown"
                : zone === "hand"
                  ? from === "hand" || from === "handOrTrash" || from === "handOrTegamoto" || from === "handOrTegamotoFaceDown"
                  : from === "tegamoto" || from === "handOrTegamoto"
        if (!zoneOk) continue
        if (e.phaseTurn !== undefined) {
            if (board.phase !== e.phaseTurn.phase || !(e.phaseTurn.turn === "both" || (e.phaseTurn.turn === "own") === (pid === board.turnPlayer))) continue
        }
        if (!flashSummonFromHandConditionMet(board, pid, cardId, e, zone)) continue
        return e
    }
    return undefined
}

export function flashSummonFromHandNow(board: Board, pid: PlayerId, cardId: string, zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand"): boolean {
    return activeFlashSummonFromHand(board, pid, cardId, zone) !== undefined
}

// 緑芽吹く原野Lv2（kind:"handKeywordGrant"）：持ち主の手札にある条件一致のカードが
// 場の発生源からキーワードを得ているか。手札には書き込まず、判定のたびに場を見る
// （RuleValidator.validateSummon とクライアントの神速表示が同じ実装を使う）
export function hasHandKeywordGrant(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    keyword: Keyword,
): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "handKeywordGrant") continue
            if (effect.keyword !== keyword) continue
            noteCoverage(effect, "handKeywordGrant")
            if (!entryActive(board, pid, source, effect, level)) continue
            if (cardData.type !== (effect.cardType ?? "spirit")) continue
            if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            // vanillaFilter：手札のカードなので静的判定でよい（BS10-085浮遊する岩塊Lv2）
            if (effect.vanillaFilter === true && !isVanillaCard(cardData)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            return true
        }
    }
    return false
}

// kind:"familyGrant" の condition 判定（#1523 PR4）。末尾の網羅検査で、型に軸を足して
// 判定を書き忘れると型検査が落ちる。selfHasSoulCore は呼び出し側で先に通す entryActive が
// 判定済みのためここでは素通りする（待機中の soulCoreAtLeave を含む entryActive の読みを正とする）
function familyGrantConditionMet(
    board: Board,
    ownerPid: PlayerId,
    cond: NonNullable<Extract<EffectDef, { kind: "familyGrant" }>["condition"]>,
): boolean {
    const player = board.players[ownerPid]
    if ("ownColorTotalAtLeast" in cond) {
        // 「スピリットとネクサスが合計N以上」は**場に実在するもの**を数える（分類B。
        // 仮想発生源を混ぜてはいけないため sources ではなく field を見る。TURN_EFFECT_SOURCES.md §1）
        const { color, count } = cond.ownColorTotalAtLeast
        const onField = [...player.field.spirits, ...referencedNexuses(player)]
        return onField.filter((s) => instHasColor(s, color)).length >= count
    } else if ("ownSpiritMatches" in cond) {
        const condFilter = cond.ownSpiritMatches
        return fieldCandidates(player, condFilter).some((s) => matchesTarget(board, ownerPid, s, condFilter))
    } else if ("selfHasSoulCore" in cond) {
        // entryActive が判定済み（上のコメント参照）
        return true
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(board, ownerPid, cond.soulCoreIn)
    }
    const _exhaustive: never = cond
    return unknownCondition("familyGrant", _exhaustive)
}

// 場の外（手札・トラッシュ・デッキ・オープン・手元等）のカード状態での系統一覧（BS38-RV011 イグア・バギー：
// 《封印時》このスピリット/スピリットカードは系統：「十冠」を得る）。
// 対象カード自身が持つ familyGrant(target:"self", alsoOutsideField:true) の条件を満たす分を静的系統に加える
export function cardFamilies(board: Board, ownerPid: PlayerId, c: CardData): string[] {
    const base = c.family
    let extra: string[] | undefined
    let checkedDisabled = false
    for (const effect of c.effects) {
        if (effect.kind !== "familyGrant" || effect.target !== "self" || effect.alsoOutsideField !== true) continue
        if (effect.family === undefined) continue
        if (!checkedDisabled) {
            if (zoneSpiritEffectsDisabled(board, c.cardId)) return base
            checkedDisabled = true
        }
        if (effect.condition && !familyGrantConditionMet(board, ownerPid, effect.condition)) continue
        noteCoverage(effect, "familyGrant")
        if (!base.includes(effect.family)) {
            extra ??= [...base]
            if (!extra.includes(effect.family)) extra.push(effect.family)
        }
    }
    return extra ?? base
}

export function cardHasFamily(board: Board, ownerPid: PlayerId, c: CardData, filter: FamilyFilter): boolean {
    const fams = cardFamilies(board, ownerPid, c)
    return Array.isArray(filter) ? filter.some((f) => fams.includes(f)) : fams.includes(filter)
}

export function spiritHasFamily(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    family: string,
): boolean {
    // 暗礁海域Lv1：系統をないものとして扱う（静的な系統も、familyGrant による付与も持たない）
    if (familiesSuppressed(board, inst)) return false
    // asSpiritThisTurn（BS03ゴーレムクラフト＝系統「造兵」）は静的な系統の代わりに載る上書き。
    // ネクサスは系統を持たないので実質は追加だが、上書きとして扱っておけば
    // 「系統を持つネクサス」が将来出ても効果文どおりになる
    if (instFamilies(inst).includes(family)) return true
    const player = board.players[ownerPid]
    const sources = effectSources(board, ownerPid)
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "familyGrant") continue
            // 【合体時】は entryActive が見る（BS30-X08-4 の付与も通す）
            // target:"self"（器BH）：発生源自身にしか付与しない。合体中のブレイヴの「このスピリットに」はホスト（symbolAddGrant の BS23-066 と同じ。BSC18-036-3）
            if (effect.target === "self") {
                const toHost = effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                if (toHost ? !hostsForWhileCombined(player, source, effect.whileCombined).includes(inst) : source.instanceId !== inst.instanceId) continue
            }
            // 器BH：familiesFromOwnField＝持ち主のフィールドのスピリットが（カード静的に）持つ系統すべてを動的に付与する
            // （付与系統の再帰を避けるため getCard(...).family の静的系統だけを見る）
            if (effect.familiesFromOwnField) {
                if (!countedSpirits(player).some((s) => card(s.cardId).family.includes(family))) continue
            } else {
                // 付与する系統：固定（family）か、貸与時にプレイヤーが選んだもの（familyFromChoice。音鳥クルーク）
                const granted = effect.familyFromChoice ? source.lentChoiceFamily : effect.family
                if (granted !== family) continue
            }
            // lentOnly：仮想発生源からのみ有効（実在スピリットが同じエントリを持っても恒久化させない）
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, ownerPid, source, effect, sourceLevel)) continue
            // familyFilter は**カード静的な系統のみ**で判定する。ここで spiritHasFamily を呼ぶと
            // 「歌鳥持ちに歌鳥を与える」選択で自己再帰する（音鳥クルーク）。配列＝いずれかの系統でOR
            // （BS06無限なる軌道母艦：機人/動器のいずれかを持つスピリットに武装を付与）
            if (effect.familyFilter) {
                const wantedFamilies = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wantedFamilies.some((f) => instFamilies(inst).includes(f))) continue
            }
            // filter（keywordGrant と同じ統一軸）。付与した系統を family 軸で参照させないため、
            // ここを通るときは spiritHasFamily を介さない軸だけが対象
            if (effect.filter && !matchesTarget(board, ownerPid, inst, effect.filter, source.instanceId)) continue
            if (effect.colorFilter && !instHasColor(inst, effect.colorFilter)) {
                continue
            }
            if (
                effect.costFilter !== undefined &&
                !instHasCost(inst, effect.costFilter)
            ) {
                continue
            }
            if (effect.phase && board.phase !== effect.phase) continue
            // turn（BS07重刀竜ブレイガザウラーLv2-3：『自分のアタックステップ』）は phase と併用する
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            if (effect.condition && !familyGrantConditionMet(board, ownerPid, effect.condition)) continue
            noteCoverage(effect, "familyGrant")
            return true
        }
    }
    return false
}

// 指定系統以外の系統を1つでも持つか（SD39-012「系統：「武装」以外を持つスピリット」）。
// 候補系統を集めて spiritHasFamily で1つずつ検証する（付与・書き換え・系統なし扱いはそちらが見る）
export function hasFamilyOtherThan(board: Board, ownerPid: PlayerId, inst: CardInstance, family: string): boolean {
    if (familiesSuppressed(board, inst)) return false
    const candidates = new Set<string>([...instFamilies(inst), ...cardFamilies(board, ownerPid, card(inst.cardId))])
    for (const source of effectSources(board, ownerPid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "familyGrant") continue
            if (effect.familiesFromOwnField) {
                for (const s of board.players[ownerPid].field.spirits) {
                    for (const f of card(s.cardId).family) candidates.add(f)
                }
            } else {
                const granted = effect.familyFromChoice ? source.lentChoiceFamily : effect.family
                if (granted !== undefined) candidates.add(granted)
            }
        }
    }
    return [...candidates].some((f) => f !== family && spiritHasFamily(board, ownerPid, inst, f))
}

// FamilyFilter（string | string[]）共通の判定：配列指定時はいずれかの系統を持てばよい（OR）
export function matchesFamilyFilter(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    filter: FamilyFilter,
): boolean {
    if (Array.isArray(filter)) {
        return filter.some((f) => spiritHasFamily(board, ownerPid, inst, f))
    }
    return spiritHasFamily(board, ownerPid, inst, filter)
}

// 持ち主フィールドの bofuCountBonus（BS08ゲラン准将Lv2）合計：【暴風】の指定数に加算する。
// funsaiBonusTotal と同じ考え方（effectSources経由でlendSelfThisTurnによる貸与にも対応）
export function bofuCountBonusFor(board: Board, ownerPid: PlayerId): number {
    let total = 0
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "bofuCountBonus") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "bofuCountBonus")
            total += effect.amount
        }
    }
    return total
}

// このスピリットが持つ【暴風】の実効指定数（静的keywordのcount + bofuCountBonus合計）。
// 暴風を持たない（base=0）スピリットにはボーナスを加算しない。GameEngine.resolveBattleの
// hasBofuOnBlock分岐と、カウンタ targetBofuCount（スナイピングブラスト）の両方から参照する
// 【暴風】はホスト自身だけでなく、合体しているブレイヴの keyword エントリも見る
// （BS10千刀鳥カクレイン：ホストのカードには【暴風】が無く、ブレイヴ側にのみ書かれている）
export function bofuCountFor(board: Board, ownerPid: PlayerId, inst: CardInstance): number {
    let base = 0
    for (const src of [inst, ...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)]) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "keyword" || effect.keyword !== "bofu") continue
            if (!entryActive(board, ownerPid, src, effect, level)) continue
            base = effect.count ?? 1
            noteCoverage(effect, "keyword")
            break
        }
    }
    if (base === 0) return 0
    return base + bofuCountBonusFor(board, ownerPid)
}

// keywordGrant の付与先の絞り込み（装甲の色を組み直す continuous.ts もここを呼ぶ。2か所で欄の読み落としがあった）
export function keywordGrantTargetMatches(board: Board, ownerPid: PlayerId, source: CardInstance, effect: Extract<EffectDef, { kind: "keywordGrant" }>, inst: CardInstance): boolean {
    // combinedFilter（BS13-005）：対象（inst）自身が合体スピリットのときのみ
    if (effect.combinedFilter && !instIsCombined(inst)) return false
    if (effect.uncombinedFilter && instIsCombined(inst)) return false
    if (
        effect.familyFilter &&
        !matchesFamilyFilter(board, ownerPid, inst, effect.familyFilter)
    ) {
        return false
    }
    if (effect.colorFilter && !instHasColor(inst, effect.colorFilter)) return false
    // costFilter（BS02-101リフレクションアーマー：コスト2のスピリットのみ）。
    // 従来はここが未対応で、armorColorsGranted経由のhasArmorAgainst（refreshLevelAsOverridesが
    // costFilterを見て構築）は正しくコスト絞り込みできる一方、spiritHasKeyword経由のこちらは
    // costFilter を無視してすべてのスピリットにマッチしてしまっていた（2026-07-31 発見・修正）
    if (effect.costFilter && !instMatchesCostFilter(inst, effect.costFilter)) return false
    // filter（統一軸）。ラベル専用キーワード（【連鎖】等）の参照はここを通る（Q774：Lvで判定）。
    // filter の keyword 軸に旧キーワードを書くと spiritHasKeyword→この走査→matchesTarget と再帰するので書かない
    if (effect.filter && !matchesTarget(board, ownerPid, inst, effect.filter, source.instanceId)) return false
    // BS05黄道の虚空Lv2：転召持ちにのみ光芒を付与（対象が既に持つキーワードで絞る）
    if (effect.keywordFilter && !spiritHasKeyword(board, ownerPid, inst, effect.keywordFilter)) return false
    // keywordFilter の OR 版（BS12-068光の聖剣Lv1＝【装甲】/【重装甲】のいずれかを持つスピリットに【氷壁】を配る）
    if (
        effect.keywordFilterAny &&
        !effect.keywordFilterAny.some((k) => spiritHasKeyword(board, ownerPid, inst, k))
    ) {
        return false
    }
    if (effect.vanillaFilter && !instIsVanilla(inst)) return false
    // braveInSpiritState（BS10-083魔星輝く古戦場Lv2）：スピリット状態のブレイヴのみ
    // （TargetFilter.braveInSpiritStateと同じ判定＝カード種別がブレイヴで合体していない個体）
    if (effect.braveInSpiritState && !(card(inst.cardId).type === "brave" && !instIsCombined(inst))) return false
    // minBp（BS09-056星創られし場所＝BP8000以上に【激突】を与える）。
    // 実効BPで見るので、BPバフで届いた個体にも付く
    if (effect.minBp !== undefined && bpForKeywordGrant(board, ownerPid, inst) < effect.minBp) return false
    return true
}
