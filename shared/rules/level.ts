// キーワードの定義・レベルと BP・ブレイヴの合成・盤面の位置（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { instIsKourin } from "./kourin"
import { sumAfter } from "./levelCostOrder"
import { matchingGrandwalkers, nexusInstances, referencedNexuses } from "./grandwalker"
import { KEYWORD_REGISTRY, type KeywordGrantForm } from "../keywords"
import { isTrashWaiting } from "./waiting"
import { combatants, countedSpirits } from "./tenshin"
import { noteCoverage, noteGrantedFrom } from "../coverage"

import type {
    BraveCondition,
    BraveConditionTerm,
    CardData,
    CardInstance,
    CardType,
    EffectDef,
    Color,
    Keyword,
    LevelDef,
    PlayerId,
    TimedRecord,
    TriggerEvent,
    WhileCombined,
} from "../../server/src/type"
import { deckCountOf, type Board, type BoardPlayer } from "../board"
import type { CardPick } from "../../server/src/types/effectAction"
import { card } from "../cardDb"
import { minLevelCoresOf } from "./activation"
import { activeConstraints, braveBpBonusZeroFor, braveExtraMinCostFor, hasGlobalConstraint, timedBattleContents, timedPlayerRules, timedPlayerRulesWithOwner, timedRecordsFor, timedRecordsOn, trashCardEffectsDisabled, trashFrozen } from "./constraints"
import { braveConditionIgnored } from "./braveIgnore"
import { tegamotoEffectsBanned } from "./tegamotoBan"
import { resolveSourceCosts } from "./immunity"
import { effectiveColorOverride, grantedColorsOf, instanceSymbolCount, instanceSymbolUnits } from "./symbols"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { LABELED_KEYWORDS, cardFamilies, cardHasKeywordNameContaining, spiritHasFamily, spiritHasKeyword } from "./keywordState"
import { cardNameContains, instMatchesCostFilter, matchesCostFilter, matchesTarget } from "./targetFilter"
import { selfHasSoulCore, soulCoreInZone } from "./soulCore"
import { extraCombineAllowed } from "./braveExtraCombine"
import { combinedGateOk, effectActiveOnBoard, effectStoppedFor, entryActive } from "./effectStop"
import { grantedZoneNames, matchesPick } from "./cardPick"
import { checkAuraCondition } from "./bp"

// ---- キーワード ----

// キーワードの存在と表示名（本体は shared/keywords.ts の KEYWORD_REGISTRY）
export interface KeywordInfo {
    id: Keyword
    label: string
}

export const KEYWORDS: Record<Keyword, KeywordInfo> = Object.fromEntries(
    (Object.keys(KEYWORD_REGISTRY) as Keyword[]).map((id) => [id, { id, label: KEYWORD_REGISTRY[id].label }]),
) as Record<Keyword, KeywordInfo>

export type { KeywordGrantForm }

// キーワード付与（kind:"keywordGrant"）の形（本体は shared/keywords.ts の KEYWORD_REGISTRY。validate-cards が検査）
export const KEYWORD_GRANT_FORMS: Record<Keyword, KeywordGrantForm> = Object.fromEntries(
    (Object.keys(KEYWORD_REGISTRY) as Keyword[]).map((id) => [id, KEYWORD_REGISTRY[id].grant]),
) as Record<Keyword, KeywordGrantForm>

// 期間つき付与（timedContent の type:"keyword"）で形が keywordGrant と違うものだけ上書きする。
// kyoshu は kyoshuLimitOf が期間付与の count を読むので単独で効く。
// shinGekitotsu は opponentMustBlock（shinGekitotsu:true）とペアで配る形が既存（BS25-072）
export const TIMED_KEYWORD_GRANT_FORMS: Partial<Record<Keyword, KeywordGrantForm>> = {
    kyoshu: "engine",
}

// キーワードの**包含関係**：左のキーワードを参照する効果は、右のキーワードを持つ個体にも当たる。
// 【超覚醒】は【覚醒】を含む（効果文が「覚醒」を含む以上、参照されるべき。2026-08-25 ユーザー確認）。
// 逆向きには効かない（「【超覚醒】を持つ〜」は【覚醒】だけの個体を拾わない）
const KEYWORD_INCLUDES: Partial<Record<Keyword, Keyword[]>> = {
    awaken: ["superAwaken"],
    tensho: ["burstTensho"],
}
export function keywordMatches(has: Keyword, asked: Keyword): boolean {
    return has === asked || (KEYWORD_INCLUDES[asked]?.includes(has) ?? false)
}

// 《煌臨》を持つカードか（kind:"kourin" エントリの有無。#1914 F1）。
// 手札・トラッシュ・煌臨元カードの絞り込み（CardPick.keyword:"kourin"）と場のスピリット
// （TargetFilter.keyword:"kourin"、keywordState.ts の spiritHasKeyword）が同じこの判定を読む
// （判定を経路ごとに書き足さない）。《煌臨》のエントリに Lv は無い（levels:null）ので Lv は見ない
export function cardHasKourin(cardId: string): boolean {
    return card(cardId).effects.some((e) => e.kind === "kourin")
}

// カード静的なキーワード保持判定（一時付与・継続付与は spiritHasKeyword を使うこと）。配列＝いずれかでOR
// ラベルだけのキーワード（【連鎖】など。宣言エントリを持たない）は、効果エントリの keyword ラベルでも持つとみなす
// （手札・トラッシュ・デッキのカードを「【連鎖】を持つ」で選ぶとき。BS19 の連鎖持ちは宣言を持たない）
export function hasKeyword(cardId: string, keyword: Keyword | Keyword[]): boolean {
    const wanted = Array.isArray(keyword) ? keyword : [keyword]
    if (wanted.includes("kourin") && cardHasKourin(cardId)) return true
    return card(cardId).effects.some((e) => {
        if (e.kind === "keyword") {
            if (!wanted.includes(e.keyword)) return false
            if (e.outsideFieldOnly) noteCoverage(e, "keyword")
            return true
        }
        // openedBy / keywordRevealCostAs の keyword 欄は「どのキーワードでオープンされたか」で、
        // そのキーワードを持つというラベルではない（#1563）。keywordRevealCount／Rest／SummonRefreshed の
        // keyword も対象のキーワードで、保持ラベルではない（§4.2）
        if (e.kind === "openedBy" || e.kind === "keywordRevealCostAs" || e.kind === "keywordRevealCostMod" || e.kind === "keywordRevealCount" || e.kind === "keywordRevealRest" || e.kind === "keywordSummonRefreshed") return false
        const label = (e as { keyword?: Keyword }).keyword
        return label !== undefined && LABELED_KEYWORDS.has(label) && wanted.includes(label)
    })
}

// 指定トリガーの誘発効果（kind:"triggered"）を現在のレベルで静的に持つか（TargetFilter.hasTrigger）。
// 継続付与された誘発効果（kind:"effectGrant"）や一時付与（tempGrantedTriggers）は見ない簡略化
// （BS08プテラディア捕獲部隊：『召喚時』効果を持つ相手のスピリット）
export function instHasTriggerEffect(inst: CardInstance, trigger: TriggerEvent): boolean {
    const level = currentLevel(inst).level
    return card(inst.cardId).effects.some(
        (e) => e.kind === "triggered" && e.trigger === trigger && (inst.ignoreEffectLevelContinuous === true || effectActiveAtLevel(e.levels, level)),
    )
}

// ---- レベル・基本述語 ----

// 効果の levels 指定が現在のレベルで有効か（null = レベル不問）
// カードに静的に書かれたキーワードエントリの指定数（【暴風：1】の1）。付与されたキーワードは指定数を持たないので見ない
export function staticKeywordCount(inst: CardInstance, keyword: Keyword): number | undefined {
    const level = currentLevel(inst).level
    for (const effect of card(inst.cardId).effects) {
        if (effect.kind !== "keyword" || effect.keyword !== keyword) continue
        if (inst.ignoreEffectLevelContinuous !== true && !effectActiveAtLevel(effect.levels, level)) continue
        return effect.count ?? 1
    }
    return undefined
}

export function effectActiveAtLevel(levels: number[] | null, level: number): boolean {
    return levels === null || levels.includes(level)
}

// このインスタンスが**合体しているか**（docs/design/BRAVE.md §12.3）。
// ホスト側のスピリット（ブレイヴを参照している）と、合体中のブレイヴ自身の両方で true。
// **盤面を見ない純粋な述語**なので、どの層からでも呼べる
export function instIsCombined(inst: CardInstance): boolean {
    return (inst.braveRefs?.length ?? 0) > 0 || inst.braveCombined === true
}

// 手元の異魔神ブレイヴから借りた側（left／right）で効く効果か。【左合体時/右合体時】（true）はどちらを選んでも含む。
// 【合体中】の効果も得られる（BS39-X04。Q29461）
export function lentSideMatches(wc: WhileCombined | undefined, side: "left" | "right"): boolean {
    return wc === true || wc === side
}

// 合体中のブレイヴのエントリは【合体時】のものだけが働く（docs/design/BRAVE.md §12 の表の #8。
// 2026-11-02 ユーザー確認）。Lv の書かれた効果・キーワードはスピリット状態のときだけ。
// 例外は『このブレイヴの召喚時』（kind:"triggered"＋trigger:"onSummon"）：ダイレクトブレイヴで
// 合体しながら召喚しても働く。ホスト（braveRefs を持つ側）はここでは無関係なので素通り
export function combinedBraveEntryOk(
    inst: CardInstance,
    effect: { whileCombined?: WhileCombined; kind?: string; trigger?: string },
): boolean {
    if (inst.lentImajinSide !== undefined) return lentSideMatches(effect.whileCombined, inst.lentImajinSide)
    if (inst.braveCombined !== true) return true
    if (effect.whileCombined !== undefined) return true
    if (effect.kind === "triggerCounterSummon") return true // 手札で使う効果。合体中も「【トリガーカウンター】を持つ」
    // 『このブレイヴの転醒時』はブレイヴの効果なので合体して転醒しても働く（Q23198）
    return effect.kind === "triggered" && (effect.trigger === "onSummon" || effect.trigger === "onFlip")
}

// 効果エントリが**いま発揮されているか**。レベル条件に加えて【合体時】のゲートも見る。
//
// ⚠️ `whileCombined` を宣言しているのは **keyword / triggered / aura / constraint / fieldEvent** の5 kind だけ
// （server/src/type.ts）。他の kind に書くと validate:cards の「型宣言の無いキー」検査が落ちるので、
// **ゲートを実装していない kind に 【合体時】 が無言で素通りすることはない**。
// 新しい kind に【合体時】が要るようになったら、型宣言と走査の両方を足すこと
export function effectActiveOn(
    inst: CardInstance,
    effect: { levels: number[] | null; whileCombined?: WhileCombined; kind?: string; trigger?: string },
    level: number,
): boolean {
    if (inst.ignoreEffectLevelContinuous !== true && !effectActiveAtLevel(effect.levels, level)) return false
    if (!combinedBraveEntryOk(inst, effect)) return false
    return effect.whileCombined === undefined || instIsCombined(inst)
}

// 【合体時】の色条件（X008 神星皇ストライク・アポロドラゴン＝「赤/紫/青のブレイヴとの合体時」）。
// 合体しているブレイヴの**いずれか1つ**が指定色のどれかを持てば成立する（多色ブレイヴは1色でも含めば該当。
// 2026-09-07 ユーザー確認）。色違いのブレイヴを両方付ければ、色違いの2つの効果が両方成立する。
// colors 未指定なら常に成立＝既存カードの挙動は変わらない
export function combinedBraveColorsOk(
    player: BoardPlayer,
    host: CardInstance,
    colors: Color[] | undefined,
): boolean {
    if (colors === undefined) return true
    return bravesOf(player, host).some((b) => colors.some((c) => instHasColor(b, c)))
}

// カードが指定チームを持つか（kind:"allTeams"＝「すべてのチームを持つ」は全チームに当たる。カード単体で見る場所用）
export function cardHasTeam(cardData: CardData, team: string): boolean {
    if ((cardData.team ?? []).includes(team)) return true
    const allTeams = cardData.effects.find((e) => e.kind === "allTeams")
    if (allTeams) noteCoverage(allTeams, "allTeams")
    return allTeams !== undefined
}

// カードに効果の記述を持たない（バニラ）か
export function isVanillaCard(cardData: CardData): boolean {
    return cardData.effect === ""
}

const checkingTrashImmunePids = new Set<PlayerId>()

// F1012-23（CB10-071 Lv2）：場の globalConstraint:"trashCardImmuneForPid" により、自分のトラッシュの条件に合うカードが相手の効果を受けないか
export function trashCardGrantedImmune(board: Board, trashOwnerPid: PlayerId, cardId: string, effectOwnerPid: PlayerId): boolean {
    if (effectOwnerPid === trashOwnerPid) return false
    if (checkingTrashImmunePids.has(trashOwnerPid)) return false
    checkingTrashImmunePids.add(trashOwnerPid)
    try {
        for (const source of effectSources(board, trashOwnerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "trashCardImmuneForPid") continue
                if (!entryActive(board, trashOwnerPid, source, effect, level)) continue
                if (!matchesPick(cardId, effect.constraint.pick, undefined, source.cardId, board, trashOwnerPid, "other")) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
        return false
    } finally {
        checkingTrashImmunePids.delete(trashOwnerPid)
    }
}

// トラッシュにあるこのカードが、効果を受けない（kind:"cardSelfImmunity" zones:["trash"] または trashCardImmuneForPid または trashFrozen）か。
// **トラッシュにあるカードを対象にする効果は、候補を絞り込む箇所でこれを1つ呼ぶこと**
// （noTrashRecoveryのように各ハンドラ冒頭へ個別に書くと、書き忘れの経路が残る。
// BS10-108ルナティックシール：from:"any"＝自分の効果からも守られる。BS46-028：from:"opponent"＝相手の効果だけ受けない・Q7459）
export function isTrashCardProtected(
    cardId: string,
    board: Board,
    trashOwnerPid: PlayerId,
    effectOwnerPid: PlayerId,
    sourceCardId: string | null,
    // トラッシュに置かれる前に発揮する効果（beforeTrash。Q6491・Q25546）は、トラッシュ凍結だけは受けない。
    // カード自身のトラッシュ耐性など、それ以外の保護は今までどおり受ける
    beforeTrash?: true,
): boolean {
    if (beforeTrash !== true && trashFrozen(board, trashOwnerPid, cardId)) return true
    if (
        timedPlayerRulesWithOwner(board, trashOwnerPid).some(({ rule: r, ownerPid }) => {
            if (r.type !== "trashCardsImmuneForPid") return false
            if (r.pick !== undefined) {
                if (!matchesPick(cardId, r.pick, undefined, undefined, board, trashOwnerPid, "other")) return false
                return !(effectOwnerPid === ownerPid && sourceCardId !== null && card(sourceCardId).name === r.exceptCardName)
            }
            return !(effectOwnerPid === trashOwnerPid && sourceCardId !== null && card(sourceCardId).name === r.exceptOwnCardName)
        })
    ) {
        return true
    }
    return cardSelfImmuneInZone(board, trashOwnerPid, cardId, "trash", effectOwnerPid) || trashCardGrantedImmune(board, trashOwnerPid, cardId, effectOwnerPid)
}

// トラッシュにあるこのカードが、持ち主の指定ステップ開始時に手札へ戻るか（kind:"trashReturnAtStep"）。
// isTrashCardProtectedと同じくカード静的なデータだけで判定する
// セットしているこのカードが効果を受けないか（kind:"burstSetImmunity"。BS43-071 Q7010〜Q7016・BS44-012 Q7167〜Q7172。S2）。
// 破棄・手札戻し・デッキ戻し・内容を見る・発動禁止など、セット中のバーストを触る全処理がここを通る。
// condition 指定時は持ち主のトラッシュを参照のみで見る（Q7171：trashFrozen 中でも有効）。
// trashCountLimit は破壊待機・同時破壊の宣言時点（Q7172・Q7181）でトラッシュに含めない末尾分を除く上限
export function isBurstSetImmune(
    board: Board,
    holderPid: PlayerId,
    cardId: string,
    effectOwnerPid: PlayerId,
    trashCountLimit?: number,
): boolean {
    const found = card(cardId).effects.find((e) => e.kind === "burstSetImmunity")
    if (found && found.kind === "burstSetImmunity") {
        let selfOk = true
        if (found.from === "opponent" && effectOwnerPid === holderPid) selfOk = false
        if (selfOk && found.condition !== undefined) {
            const trash = board.players[holderPid].trashCards
            const viewed = trashCountLimit !== undefined && trashCountLimit < trash.length ? trash.slice(0, trashCountLimit) : trash
            if (!viewed.some((cid) => matchesPick(cid, found.condition!, undefined, undefined, board, holderPid, "other"))) selfOk = false
        }
        if (selfOk && found.grandwalkers !== undefined && matchingGrandwalkers(board, holderPid, found.grandwalkers).length === 0) selfOk = false
        if (selfOk && found.ownDeckAtLeast !== undefined && deckCountOf(board.players[holderPid]) < found.ownDeckAtLeast) selfOk = false
        if (selfOk && found.auraCondition !== undefined && !checkAuraCondition(board, holderPid, found.auraCondition)) selfOk = false
        if (
            selfOk &&
            found.ownSpiritNameIncludes !== undefined &&
            !board.players[holderPid].field.spirits.some((s) => found.ownSpiritNameIncludes!.some((sub) => cardNameContains(s, sub)))
        ) {
            selfOk = false
        }
        if (selfOk) {
            noteCoverage(found, "burstSetImmunity")
            return true
        }
    }
    // F5558-7（SD56-RV007 Lv2）：場の発生源から系統指定の自分のセット中バーストへ相手効果への耐性を付与する
    const player = board.players[holderPid]
    const fams = cardFamilies(board, holderPid, card(cardId))
    for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "ownSetBurstImmune") continue
            if (effect.constraint.from === "opponent" && effectOwnerPid === holderPid) continue
            if (!entryActive(board, holderPid, inst, effect, level)) continue
            if (!effect.constraint.families.some((f) => fams.includes(f))) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// セットしているこのカードが相手によって破棄されないか（kind:"burstSetDiscardImmunity" または kind:"burstSetImmunity"）。
// isTrashCardProtected と同じくカード静的なデータ＋盤面の[ソウルコア]の場所だけで判定する（場の個体ではないため）
export function isBurstSetDiscardImmune(board: Board, pid: PlayerId, cardId: string): boolean {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    if (isBurstSetImmune(board, pid, cardId, opp)) return true
    const found = card(cardId).effects.find((e) => e.kind === "burstSetDiscardImmunity")
    if (!found || found.kind !== "burstSetDiscardImmunity") return false
    if (found.condition !== undefined && !soulCoreInZone(board, pid, found.condition.soulCoreIn)) return false
    noteCoverage(found, "burstSetDiscardImmunity")
    return true
}

// セットしているこのカードを自分で破棄するとき、オープンして手札に戻せるか（kind:"burstReturnToHandOnSelfDiscard"）
export function hasBurstReturnToHandOnSelfDiscard(cardId: string): boolean {
    const found = card(cardId).effects.find((e) => e.kind === "burstReturnToHandOnSelfDiscard")
    if (!found) return false
    noteCoverage(found, "burstReturnToHandOnSelfDiscard")
    return true
}

export function isTrashReturnAtStep(cardId: string, step: "start" | "end" | "attack" = "end", isTurnPlayer = true): boolean {
    return card(cardId).effects.some((e) => e.kind === "trashReturnAtStep" && e.step === step && (e.turn === "both" || isTurnPlayer))
}

// インスタンス単位のバニラ判定：カード静的（効果テキストが空）‖ 継続付与された「バニラとしても扱う」
// （kind:"vanillaAsGrant"。refreshLevelAsOverrides が CardInstance.treatedAsVanillaContinuous を都度再構築する）。
// **場のインスタンスを判定するときは必ずこちらを使う**（isVanillaCard を直接呼ぶと付与が無言で無視される）
export function instIsVanilla(inst: CardInstance, excludeCombinedBrave = false): boolean {
    if (inst.treatedAsVanillaContinuous === true || inst.timedVanillaAs === true) return true
    // このターンだけスピリットとして扱われているネクサスは「効果の記述なし」（BS03ゴーレムクラフト）
    if (inst.asSpiritThisTurn !== undefined) return true
    if (!excludeCombinedBrave && inst.hasCombinedBraveEffects === true) return false
    return isVanillaCard(card(inst.cardId))
}

// F46-18（BS46-060）：【アクセル】以外の効果を持たないスピリットか（Q7500：効果の記述を持たないスピリットも対象。
// 効果の記述を持つブレイヴと合体していたら対象外。別効果によるキーワード付与は影響しない）
export function instHasNoEffectsExceptAccel(inst: CardInstance): boolean {
    if (instIsVanilla(inst)) return true
    if (inst.hasCombinedBraveEffects === true) return false
    const c = card(inst.cardId)
    if (c.effects.length === 0) return true
    return c.effects.every((e) => e.kind === "handActivated" && "pay" in e.cost && e.action.type !== "change")
}

// この個体が「持つ効果すべてを発揮しない」状態か。判定軸は2つ:
// ① 継続付与の kind:"spiritEffectsDisabledGrant"（BS07ルナースラッシュ）
// ② このターンだけスピリットとして扱われているネクサス＝「ネクサスとしての効果を失い」（BS03ゴーレムクラフト）
// **発揮を止める箇所は必ずこの述語を通すこと**（effectSources / activeConstraints / spiritHasKeyword /
// EffectModules.fireTrigger の4か所。片方だけを直接見ると、もう一方の軸が無言ですり抜ける）
export function instEffectsSuppressed(inst: CardInstance): boolean {
    return inst.effectsDisabledContinuous === true || inst.timedEffectsDisabled === true || inst.negatedDuringAction === true || inst.asSpiritThisTurn !== undefined
}

// 「この効果は無効にされない」（unnegatable: true）は効果無効化に対してだけ残る。
// 変身（asSpiritThisTurn）は無効化ではないので残さない（P16-16-1・CB12-028 Q23822）
export function effectSurvivesSuppression(inst: CardInstance, effect: { unnegatable?: true }): boolean {
    if (!instEffectsSuppressed(inst)) return true
    return inst.asSpiritThisTurn === undefined && effect.unnegatable === true
}

// この個体が「誘発・起動・Uトリガーだけを発揮しない」状態か（TimedContent effectsDisabled の exceptContinuous：BS28-082）。
// 継続効果・キーワードは止めない。読むのは entryActive・fireTrigger・uTrigger・fieldEventTriggers だけ
// （effectSources／keywordState は読まない＝継続効果の発生源としては残る）
export function instNonContinuousEffectsSuppressed(inst: CardInstance): boolean {
    return inst.timedEffectsDisabledExceptContinuous === true
}

// 「効果の発生源」をすべて返す器。**フィールドに実在する発生源＋実在しないが効果を出す発生源**の両方を返す。
// 前者はスピリット・ネクサス。後者は現時点ではターン限定の仮想発生源（マジックが貸した継続効果。
// PlayerState.turnVirtualInstances）のみだが、**今後ここに種類が追加される想定**（例: 次弾以降の新カードタイプ
// 「ブレイヴ」＝スピリットに合体して1体として扱われるカード。合体中は field.spirits に置かず
// ホストの入れ子として持たせ、その【合体中】効果はここ経由で発揮させる設計になる）。
// 発生源の種類が増えたら下の配列に1行足すだけで済むよう、種類ごとに1行で並べておくこと。
//
// ⚠️ 「場に実在するカードを数える」用途には使わないこと。
//    軽減シンボル集計（countSymbols）・色ロック（ownFieldSymbolColors）は
//    物理的な存在を見る処理であり、意味的に発生源とは別物（TURN_EFFECT_SOURCES.md §1 の分類B）。
//    それらは player.field を直接見ること。この区別は将来ブレイヴが乗っても効く
//    （合体中のブレイヴを軽減シンボル集計に混ぜると、実在しないもう1体として数えてしまう事故になる）
// アタック・ブロック・維持コア・レベルなど「カード実体としての振る舞い」を問う走査用。
// この段ではまだ誰も呼ばない（docs/design/ULTIMATE.md §2.1。スピリットを数える・対象にする走査は field.spirits のまま）
export function battlers(player: BoardPlayer): CardInstance[] {
    return [...player.field.spirits, ...player.field.ultimates]
}

// 場の個体の種別を読む唯一の入口（#2125 C-8 の前段）。
// 場の個体について「スピリットか／アルティメットか」を聞く所は、印刷種別を直接読まずここを通す。
// まるごと置き換え（profileAsGrant）が入ったら、置換はここだけで見る
export function instKind(inst: CardInstance): CardType {
    return inst.profileAsContinuous?.kind ?? card(inst.cardId).type
}

const whileInTegamotoCache = new Map<string, boolean>()

function hasWhileInTegamotoEffect(cardId: string): boolean {
    const cached = whileInTegamotoCache.get(cardId)
    if (cached !== undefined) return cached
    const hit = card(cardId).effects.some((e) => "whileInTegamoto" in e && e.whileInTegamoto === true)
    whileInTegamotoCache.set(cardId, hit)
    return hit
}

export function effectSources(board: Board, pid: PlayerId): CardInstance[] {
    const player = board.players[pid]
    const tegamotoSources: CardInstance[] = []
    for (let idx = 0; idx < player.tegamoto.length; idx++) {
        const cardId = player.tegamoto[idx]!
        if (!hasWhileInTegamotoEffect(cardId)) continue
        if (tegamotoEffectsBanned(board, pid, cardId) !== null) continue
        tegamotoSources.push({
            instanceId: `tegamoto:${pid}:${idx}:${cardId}`,
            cardId,
            cores: 0,
            isRested: false,
            summonedTurn: 0,
            tempBpBuff: 0,
            immuneToOpponentThisTurn: false,
            blockConstraintNegatedThisTurn: false,
            tempAlsoCosts: [],
            timedColors: [],
            inTegamoto: true,
        })
    }
    return [
        // フィールドに実在するスピリット。「持つ効果すべては発揮されない」を受けている個体は外す
        // （kind:"spiritEffectsDisabledGrant"。BS07ルナースラッシュ）
        ...player.field.spirits.filter((s) => !instEffectsSuppressed(s)),
        // アルティメット。スピリットと同じ「持つ効果すべては発揮されない」を受ける
        ...player.field.ultimates.filter((s) => !instEffectsSuppressed(s)),
        // フィールドに実在するネクサス。相手が「相手のネクサスすべての効果は発揮されない」を出している間は外す
        // （targetLevels指定時はそのLvのネクサスだけ。BS16-041）。
        // さらに「**疲労状態の**ネクサスすべての効果は発揮されない」（BS10-074 きぐるみクマッター）は両陣営に効く
        ...player.field.nexuses.filter(
            (n) => !instEffectsSuppressed(n) && !nexusEffectsDisabledFor(board, pid, n) && !(restedNexusEffectsDisabled(board) && n.isRested) && !effectStoppedFor(board, pid, card(n.cardId), n),
        ),
        // 「ネクサスすべての効果は発揮されない」は受けない（Q599・Q1376）。includeGrandwalkers:true の期間効果だけ止まる（F55B-13・BS55-075・Q25740〜Q25742）。創界石自身への効果発揮不可は止まる（Q1399）
        ...player.field.grandwalkers.filter((g) => !nexusEffectsDisabledFor(board, pid, g)),
        ...player.field.creationStones.filter((c) => !instEffectsSuppressed(c)),
        // **合体中のブレイヴ**（BRAVE.md §4）。これで aura / constraint / keywordGrant / fieldEvent /
        // reviveOnDestroy / mustBlockGrant など走査すべてが【合体中】効果に対応する。
        // ⚠️ ホストが「持つ効果すべては発揮されない」を受けていたら、**合体中ブレイヴの効果も止まる**
        // （2026-08-25 ユーザー確認。§12 の1。合体スピリットは1体なので、その1体の効果が止まる）
        ...player.field.combinedBraves.filter(
            (b) =>
                !instEffectsSuppressed(b) &&
                hostsOf(player, b).some((h) => !instEffectsSuppressed(h)),
        ),
        ...player.turnVirtualInstances.filter((v) => {
            if (v.lentSpiritHostId === undefined) return true
            const host = player.field.spirits.find((s) => s.instanceId === v.lentSpiritHostId)
            return host !== undefined && !instEffectsSuppressed(host)
        }), // 実在しないが効果を出す発生源：このターン限定（マジックが貸した継続効果・置かれたスピリットから得た効果）
        ...player.battleVirtualInstances, // 同上のこのバトル限定版（lendSelfThisBattle。clearBattle で消える）
        ...player.gameVirtualInstances, // 同上のこのゲーム限定版（lendSelfThisGame。消えない）
        ...player.field.magics.filter((m) => !effectStoppedFor(board, pid, card(m.cardId), m)), // 場に残るマジック（BS19-099 等。中身の継続効果・fieldEvent がこの行だけで効く。手札/トラッシュでは発生源でない
        // 手元にある間だけ働く継続効果（whileInTegamoto:true。BS38-RV012 等）。entryActive が inTegamoto と排他に判定するため場の効果とは混ざらない
        ...tegamotoSources,
    ]
}

// カードごとの、トラッシュで働く継続効果の種類（"constraintGrant"・"aura:bp"・"globalConstraint:noBurstEffect" など）
const whileInTrashCache = new Map<string, ReadonlySet<string>>()
// トラッシュで働かせてよい種類。常時効果の判定は1手に何千回も通るので、ここに無い種類を調べるときはトラッシュを見ない。
// 新しい種類に whileInTrash を付けたら足す（足し忘れは、下の whileInTrashKinds が投げて分かる。part2500 が全カードで確かめる）
const WHILE_IN_TRASH_KINDS: ReadonlySet<string> = new Set([
    "constraintGrant",
    "aura:bp",
    "destroyBpThresholdBonus",
    "kaihouVoidCount",
    "globalConstraint:coresToOpponentReserveGoToTrash",
    "globalConstraint:noBurstEffect",
])

export function whileInTrashKinds(cardId: string): ReadonlySet<string> {
    const cached = whileInTrashCache.get(cardId)
    if (cached !== undefined) return cached
    const kinds = new Set<string>()
    for (const e of card(cardId).effects) {
        if (!("whileInTrash" in e) || e.whileInTrash !== true) continue
        if (e.kind === "globalConstraint") kinds.add(`globalConstraint:${e.constraint.type}`)
        else if (e.kind === "aura") kinds.add(`aura:${e.aura.type}`)
        else kinds.add(e.kind)
    }
    for (const k of kinds) if (!WHILE_IN_TRASH_KINDS.has(k)) throw new Error(`${cardId}：トラッシュで働く効果の種類「${k}」が WHILE_IN_TRASH_KINDS に無い`)
    whileInTrashCache.set(cardId, kinds)
    return kinds
}

// effectSources に、トラッシュにある間だけ働く継続効果（whileInTrash:true。G50-1・BS50-001等）の仮想発生源を足す。
// effectSources 自体は重くしないため変えず、whileInTrash を読む箇所（destroyBpThresholdBonus の読み口）だけがここを通る
// want＝呼び出し元が見る効果の種類（必須）。その種類をトラッシュで働かせるカードだけを調べる。
// 止められているかの判定（trashCardEffectsDisabled）は盤面全体を見るので重く、種類を問わず調べると常時効果の判定すべてが何十倍も遅くなる（2027-01-02）
export function effectSourcesWithTrash(board: Board, pid: PlayerId, want: string): CardInstance[] {
    if (!WHILE_IN_TRASH_KINDS.has(want)) return effectSources(board, pid)
    const player = board.players[pid]
    const trashSources: CardInstance[] = []
    for (let idx = 0; idx < player.trashCards.length; idx++) {
        const cardId = player.trashCards[idx]!
        if (!whileInTrashKinds(cardId).has(want)) continue
        if (trashCardEffectsDisabled(board, cardId, pid)) continue
        trashSources.push({
            instanceId: `trash:${pid}:${idx}:${cardId}`,
            cardId,
            cores: 0,
            isRested: false,
            summonedTurn: 0,
            tempBpBuff: 0,
            immuneToOpponentThisTurn: false,
            blockConstraintNegatedThisTurn: false,
            tempAlsoCosts: [],
            timedColors: [],
            inTrash: true,
        })
    }
    return trashSources.length === 0 ? effectSources(board, pid) : [...effectSources(board, pid), ...trashSources]
}

// 場のネクサス1つの効果が止められているか。常在効果は effectSources が外すが、誘発・ステップ効果は
// 場の配列を直接走査するので、その入口はこちらで止める（BS15-034 の雪の結晶樹のステップ効果など）
export function nexusEffectsStopped(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    if (board.players[pid].field.grandwalkers.includes(inst)) {
        return nexusEffectsDisabledFor(board, pid, inst) || effectStoppedFor(board, pid, card(inst.cardId), inst)
    }
    if (!board.players[pid].field.nexuses.includes(inst)) return false
    return nexusEffectsDisabledFor(board, pid, inst) || (restedNexusEffectsDisabled(board) && inst.isRested) || effectStoppedFor(board, pid, card(inst.cardId), inst)
}

// 「このバトルの間、疲労状態のネクサスすべての効果は発揮されない」（期間つき効果。BS10-074 きぐるみクマッター）。
// 判定する側のネクサスが疲労していれば、そのネクサス自身の効果も止まる（両陣営に効く）
function restedNexusEffectsDisabled(board: Board): boolean {
    return timedBattleContents(board).some((c) => c.type === "restedNexusEffectsDisabled")
}

// pid のネクサスの効果が、相手の kind:"nexusEffectsDisabled" によって発揮されない状態か
// （BS05ネクサスブロケイド）。
// ⚠️ ここで effectSources を呼ぶと無限再帰するので、相手側の配列を**直接**走査する。
// ネクサスが自分自身を無効化する形は現データに無いが、仮に書かれても
// 「無効化する側のネクサス」は下の走査に含まれるため一貫して効く
// nexus指定時：targetLevels／phase指定を持つ効果は、その条件がnexusの現在Lv・現在stateと一致するときだけ止める。
// 引数省略時（呼び出し互換用）はtargetLevels／phase指定の効果を無条件に無視する（判定できないので止めない側に倒す）
// entry 指定時は targetEffectLevels（止める対象のエントリの Lv 指定）を持つ効果をそのエントリについて判定する。
// entry 省略時は targetEffectLevels を持つ効果を無視する（個体丸ごとは止めない。エントリ単位は entryActive が見る）
// 自分の場のネクサス以外の発生源が constraintGrant(target:"ownAllNexuses", immuneToEffects) で
// ネクサスへ相手効果耐性を与えているか。nexusEffectsDisabledFor から呼ばれるため effectSources は使わない
function nexusImmuneToOpponentEffect(board: Board, pid: PlayerId, nexus: CardInstance, sourceType: CardType): boolean {
    const own = board.players[pid]
    const sources = [
        ...own.field.spirits.filter((s) => !instEffectsSuppressed(s)),
        ...own.field.ultimates.filter((s) => !instEffectsSuppressed(s)),
        ...own.field.combinedBraves.filter((b) => !instEffectsSuppressed(b) && hostsOf(own, b).some((h) => !instEffectsSuppressed(h))),
        ...own.turnVirtualInstances,
        ...own.battleVirtualInstances,
        ...own.gameVirtualInstances,
        ...own.field.magics,
    ]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "constraintGrant" || effect.target !== "ownAllNexuses") continue
            if (effect.constraint.type !== "immuneToEffects") continue
            if (effect.constraint.from === "own") continue
            if (effect.constraint.sourceTeam !== undefined || effect.constraint.sourceFamily !== undefined) continue
            const against = effect.constraint.against
            if (against !== undefined && !(Array.isArray(against) ? against.includes(sourceType) : against === sourceType)) continue
            if (!effectActiveOnBoard(board, pid, source, effect, level)) continue
            if (effect.filter && !matchesTarget(board, pid, nexus, effect.filter, source.instanceId)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && pid === board.turnPlayer) continue
            return true
        }
    }
    return false
}

// ネクサス自身が「このネクサス以外の効果を受けない」等の immuneToEffects や【弾幕】を持つか（effectSources を呼ばず直接見ることで再帰を避ける。F47-19・BS47-096・SD52-014・Q1232）
function nexusSelfImmuneTo(board: Board, nexus: CardInstance, source: CardInstance, byOpponent: boolean): boolean {
    const level = currentLevel(nexus).level
    for (const e of card(nexus.cardId).effects) {
        if (e.kind === "keyword" && e.keyword === "danmaku" && byOpponent && e.sourceMaxCost !== undefined) {
            if (!effectActiveAtLevel(e.levels, level)) continue
            const sourceCosts = resolveSourceCosts(board, undefined, source.instanceId, source.cardId)
            if (sourceCosts !== undefined && sourceCosts.some((c) => c <= e.sourceMaxCost!)) {
                noteCoverage(e, "keyword")
                return true
            }
            continue
        }
        if (e.kind !== "constraint" || e.constraint.type !== "immuneToEffects") continue
        if (!effectActiveAtLevel(e.levels, level)) continue
        const c = e.constraint
        if (c.exceptSelf && source.instanceId === nexus.instanceId) continue
        if (c.from === "any" || (c.from === "opponent" && byOpponent)) return true
    }
    return false
}

// 期間つき「ネクサス/創界神ネクサスすべての効果は発揮されない」（nexusEffectsDisabledForPid）に対する耐性判定。
// effectSources を呼ばず直接走査して無限再帰を避ける（F55B-13・BS55-075・Q25740）
function nexusImmuneToTimedDisable(board: Board, pid: PlayerId, nexus: CardInstance, record: TimedRecord): boolean {
    if (record.ownerPid === pid) return false
    if (nexus.immuneToOpponentThisTurn || nexus.immuneToAllThisTurn) return true
    const isGw = board.players[pid].field.grandwalkers.includes(nexus)
    if (!isGw && record.sourceType !== undefined && nexusImmuneToOpponentEffect(board, pid, nexus, record.sourceType)) return true
    const srcColors = record.sourceColors ?? []
    const srcType = record.sourceType
    const armorCovers = (colors: readonly Color[] | undefined): boolean =>
        colors !== undefined && colors.some((c) => srcColors.includes(c))
    const checkCardEffects = (cardId: string, level: number, combinedOnly: boolean): boolean => {
        for (const e of card(cardId).effects) {
            if (combinedOnly && !("whileCombined" in e && e.whileCombined !== undefined)) continue
            if (e.kind === "constraint" && e.constraint.type === "immuneToEffects") {
                if (!effectActiveAtLevel(e.levels, level)) continue
                const c = e.constraint
                if (c.from !== "any" && c.from !== "opponent") continue
                if (c.against !== undefined && (srcType === undefined || !(Array.isArray(c.against) ? c.against.includes(srcType) : c.against === srcType))) continue
                return true
            }
            if (e.kind === "keyword" && (e.keyword === "armor" || e.keyword === "heavyArmor" || e.keyword === "superArmor" || e.keyword === "superHeavyArmor")) {
                if (!effectActiveAtLevel(e.levels, level)) continue
                if (armorCovers(e.colors)) return true
            }
            if (e.kind === "keyword" && e.keyword === "danmaku" && e.sourceMaxCost !== undefined) {
                if (!effectActiveAtLevel(e.levels, level)) continue
                if (record.sourceCardId !== undefined && card(record.sourceCardId).cost <= e.sourceMaxCost) return true
            }
        }
        return false
    }
    const level = currentLevel(nexus).level
    if (checkCardEffects(nexus.cardId, level, false)) return true
    for (const brave of bravesOf(board.players[pid], nexus)) {
        if (checkCardEffects(brave.cardId, level, true)) return true
    }
    for (const r of timedRecordsOn(board, nexus)) {
        for (const c of r.content) {
            if (c.type === "immune" && (c.from === undefined || c.from === "opponent" || c.from === "any")) {
                if (c.against === undefined || (srcType !== undefined && c.against.includes(srcType))) return true
            }
            if (c.type === "keyword" && (c.keyword === "armor" || c.keyword === "heavyArmor" || c.keyword === "superArmor" || c.keyword === "superHeavyArmor") && armorCovers(c.colors)) return true
        }
    }
    return false
}

let checkingTimedDisable = false // 記録が有効かの確かめ（whileEntry）が effectSources を通ってここへ戻ってきたとき、もう一度は見ない
function nexusTimedDisabled(board: Board, pid: PlayerId, nexus: CardInstance | undefined, isGw: boolean): boolean {
    if (checkingTimedDisable) return false
    const hits = (c: TimedRecord["content"][number]): boolean =>
        c.type === "playerRule" && c.rule.type === "nexusEffectsDisabledForPid" && (!isGw || c.rule.includeGrandwalkers === true)
    checkingTimedDisable = true
    try {
        return timedRecordsFor(board, pid, false, undefined, (r) => r.content.some(hits)).some((r) => nexus === undefined || !nexusImmuneToTimedDisable(board, pid, nexus, r))
    } finally {
        checkingTimedDisable = false
    }
}

const checkingNexusDisabledEffects = new Set<EffectDef>()

export function nexusEffectsDisabledFor(
    board: Board,
    pid: PlayerId,
    nexus?: CardInstance,
    entry?: { levels: number[] | null },
): boolean {
    const isGw = nexus !== undefined && board.players[pid].field.grandwalkers.includes(nexus)
    const isStone = nexus !== undefined && board.players[pid].field.creationStones.includes(nexus)
    if (isStone) return false
    if (nexusTimedDisabled(board, pid, nexus, isGw)) return true
    if (isGw) return false
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    const opp = board.players[oppPid]
    const sources = [
        ...battlers(opp),
        ...nexusInstances(opp),
        ...opp.turnVirtualInstances,
        ...opp.battleVirtualInstances,
        ...opp.gameVirtualInstances,
    ]
    for (const source of sources) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "nexusEffectsDisabled") continue
            if (effect.target !== "opponentAll" && effect.target !== "bothAll") continue
            if (checkingNexusDisabledEffects.has(effect)) continue
            checkingNexusDisabledEffects.add(effect)
            try {
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (!effectActiveAtLevel(effect.levels, currentLevel(source).level)) continue
                if (effect.turn !== undefined && (effect.turn === "own") !== (board.turnPlayer === oppPid)) continue
                if (effect.condition !== undefined) {
                    if (typeof effect.condition === "object" && "ownFieldOnlyColor" in effect.condition) {
                        if (!ownFieldOnlyColor(board, oppPid, effect.condition.ownFieldOnlyColor, effect.condition.spiritsOnly)) continue
                    } else if (typeof effect.condition === "object" && "selfHasSoulCore" in effect.condition) {
                        if (!selfHasSoulCore(board, source)) continue
                    } else if (!checkAuraCondition(board, oppPid, effect.condition, source)) continue
                }
                if (effect.filter !== undefined && (!nexus || !matchesTarget(board, pid, nexus, effect.filter, source.instanceId))) continue
                if (effect.targetLevels && (!nexus || !effect.targetLevels.includes(currentLevel(nexus).level))) continue
                if (effect.targetEffectLevels && (!entry || (entry.levels !== null && !entry.levels.some((l) => effect.targetEffectLevels!.includes(l))))) continue
                if (effect.phase !== undefined && effect.phase !== board.phase) continue
                if (effect.coresBelowOpponentUnderCards && (!nexus || (nexus.coresOverride ?? nexus.cores) >= battlers(board.players[pid]).reduce((n, b) => n + (b.underCards?.length ?? b.underCount ?? 0), 0))) continue
                if (nexus !== undefined && nexusImmuneToOpponentEffect(board, pid, nexus, card(source.cardId).type)) continue
                if (nexus !== undefined && nexusSelfImmuneTo(board, nexus, source, true)) continue
                noteCoverage(effect, "nexusEffectsDisabled")
                return true
            } finally {
                checkingNexusDisabledEffects.delete(effect)
            }
        }
    }
    // target:"bothAll" は**自分の**ネクサスも止める（BS15-034：白しかない間、両陣営のネクサス効果が発揮されない）
    const own = board.players[pid]
    const ownSources = [
        ...battlers(own),
        ...nexusInstances(own),
        ...own.turnVirtualInstances,
        ...own.battleVirtualInstances,
        ...own.gameVirtualInstances,
    ]
    for (const source of ownSources) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "nexusEffectsDisabled") continue
            if (effect.target !== "bothAll") continue
            if (checkingNexusDisabledEffects.has(effect)) continue
            checkingNexusDisabledEffects.add(effect)
            try {
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (!effectActiveAtLevel(effect.levels, currentLevel(source).level)) continue
                if (nexus !== undefined && nexusSelfImmuneTo(board, nexus, source, false)) continue
                if (effect.targetLevels && (!nexus || !effect.targetLevels.includes(currentLevel(nexus).level))) continue
                if (effect.targetEffectLevels && (!entry || (entry.levels !== null && !entry.levels.some((l) => effect.targetEffectLevels!.includes(l))))) continue
                if (effect.phase !== undefined && effect.phase !== board.phase) continue
                if (effect.turn !== undefined && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                if (effect.condition !== undefined) {
                    if (typeof effect.condition === "object" && "ownFieldOnlyColor" in effect.condition) {
                        if (!ownFieldOnlyColor(board, pid, effect.condition.ownFieldOnlyColor, effect.condition.spiritsOnly)) continue
                    } else if (typeof effect.condition === "object" && "selfHasSoulCore" in effect.condition) {
                        if (!selfHasSoulCore(board, source)) continue
                    } else if (!checkAuraCondition(board, pid, effect.condition, source)) continue
                }
                if (effect.filter !== undefined && (!nexus || !matchesTarget(board, pid, nexus, effect.filter, source.instanceId))) continue
                noteCoverage(effect, "nexusEffectsDisabled")
                return true
            } finally {
                checkingNexusDisabledEffects.delete(effect)
            }
        }
    }
    return false
}

// このインスタンスがターン限定の仮想発生源（マジックが貸した継続効果）かどうか。
// 仮想発生源は場に実在しないため、self参照アクション（refresh{target:"self"}等）やaura target:"self"の対象にしてはいけない
// （TURN_EFFECT_SOURCES.md §4.1）
export function isVirtualSource(inst: CardInstance): boolean {
    return inst.instanceId.startsWith("virtual-") && inst.lentSpiritHostId === undefined
}

// 状態を考慮したコスト判定：カード本来のコスト ‖ 一時的に「コストとしても扱う」値（tempAlsoCosts） ‖
// 継続付与された「コストとしても扱う」値（alsoCostsContinuous＝kind:"alsoCostGrant"。道化師クラン）
export function instHasCost(inst: CardInstance, cost: number): boolean {
    if (instBaseCost(inst) === cost) return true
    if (inst.tempAlsoCosts.includes(cost)) return true
    const hit = (inst.alsoCostsContinuous ?? []).includes(cost)
    if (hit) noteGrantedFrom(inst, "alsoCostGrant")
    return hit
}

// このインスタンスに掛かっている**コストの増減の合計**（「このターンの間、コスト+3する」など）。
// **コストを読む処理はすべて instBaseCost を通るので、増減の種類が増えたらここに項を足せば全体へ効く**。
// いまは「このターンの間」の増減（timedCostDelta）だけだが、今後のブレイヴ（合体中はコストが加算される）の
// ような継続の増減もここへ足すこと。個別の判定側に足し算を散らさない
export function instCostDelta(inst: CardInstance): number {
    // 合体しているブレイヴのコストが加算される（BRAVE.md §1.1・§3.1）。
    // instBaseCost が唯一のコスト算出口なので、ここに1項足せば
    // 「コスト◯以下を破壊」「同じコストの相手を疲労」などコストを見る判定すべてに一度で効く
    return (inst.timedCostDelta ?? 0) + (inst.costDeltaContinuous ?? 0) + (inst.costAsIncludesBravesContinuous ? 0 : (inst.braveComposite?.cost ?? 0))
}

// このインスタンスの「本来のコスト」。asSpiritThisTurn（このターンだけスピリットとして扱われている
// ネクサス。BS03ゴーレムクラフト）が載っていれば、カード静的なコストではなくそちらの値を使う
// （上書きであって追加ではないので、元のネクサスのコストは残らない）。
// そのうえで instCostDelta の増減を足す（**増減は置き換えであって追加ではない**＝元のコストは残らない。
// 「コスト+3」したスピリットは、相手の「コスト3以下を破壊」にはもう当たらない。BS08グロウアップ）
export function instBaseCost(inst: CardInstance): number {
    // braveStatsAsContinuous（kind:"braveStatsAs"。BS10-X06）が asSpiritThisTurn より優先。
    // 両方が同時に載ることは現状ない（ネクサス限定 vs ブレイヴ限定）が、優先順位は明示しておく
    return Math.max(
        0,
        (inst.timedCostSetTo ?? inst.costAsContinuous ?? inst.braveStatsAsContinuous?.cost ?? inst.asSpiritThisTurn?.cost ?? card(inst.cardId).cost) +
            instCostDelta(inst),
    )
}

// 合体しているブレイヴのコストを除いた、ホスト自身のコスト（X06「合体条件をコスト7以上」の比較用。合体後も条件を満たしているか確かめ直すため）
export function instCostWithoutBraves(inst: CardInstance): number {
    return Math.max(0, instBaseCost(inst) - (inst.braveComposite?.cost ?? 0))
}

// このインスタンスの「カード側の系統」。braveStatsAsContinuous / asSpiritThisTurn があればその系統で置き換わる
// （付与効果による系統は含まない。それらは spiritHasFamily が別途見る）
export function instFamilies(inst: CardInstance): string[] {
    return inst.profileAsContinuous?.families ?? inst.braveStatsAsContinuous?.family ?? inst.asSpiritThisTurn?.family ?? card(inst.cardId).family
}

// インスタンスが「扱われている」コストの一覧（本来のコスト＋tempAlsoCosts＋alsoCostsContinuous）。
// 単一値の一致判定は instHasCost、範囲判定は instMatchesCostFilter を使えば足りるので、
// それらで表現できない判定（costCantAct のように「どのコストか」を都度渡す関数へORで橋渡しする、
// 2インスタンス間でコストを比較する、等）でのみ使うこと
export function instAllCosts(inst: CardInstance): number[] {
    return [instBaseCost(inst), ...inst.tempAlsoCosts, ...(inst.alsoCostsContinuous ?? [])]
}

// カード（手札・デッキ・トラッシュ＝インスタンスが無い経路）の色判定。
// **色の一致判定は必ずこの述語か instHasColor を通すこと**（`card.color === c` を直接書かない）。
// BS05 で多色カードが入ると CardData の色が配列になるため、直接比較は静かに壊れる（MULTICOLOR.md 参照）
// zone:"hand" を渡すと、手札で無色として扱うカード（handSelfColorless）を無色で見る
export function cardHasColor(cardData: CardData, color: Color, zone?: "hand" | "other"): boolean {
    return cardColorsInZone(cardData, zone).includes(color)
}

export function cardColorsInZone(cardData: CardData, zone?: "hand" | "other"): Color[] {
    if (zone === "hand") {
        const eff = cardData.effects.find((e) => e.kind === "handSelfColorless")
        if (eff) {
            noteCoverage(eff, "handSelfColorless")
            return []
        }
    }
    return cardData.colors
}

// 色数の下限（「N色以上」）と1色だけ（「赤1色」）の述語。場の個体（instColors）・
// ゾーンのカード（cardColorsInZone）・合体条件で同じ判定を使う（FP18-6・FP18-8）
export function hasAtLeastColors(colors: Color[], min: number): boolean {
    return colors.length >= min
}

export function isOnlyColor(colors: Color[], allowed: Color | Color[]): boolean {
    const list = Array.isArray(allowed) ? allowed : [allowed]
    return colors.length === 1 && list.includes(colors[0]!)
}

// 召喚するカードが pick（種別・系統・コスト・色・名前・チーム等）に合うか（カード静的な判定）。
// symbolWhenSummoning の pick（shared/cost.ts）と symbolFix の summonedPick（shared/rules/symbols.ts の
// 刻印の照合。BS30-068-1）が共用する。symbols.ts が既にこのファイルを読むので、ここに置いても
// import の循環は増えない（#937 論点1）
export function cardMatchesSummonPick(c: CardData, pick: CardPick, board?: Board, pid?: PlayerId): boolean {
    if (pick.cardType !== undefined && !([] as string[]).concat(pick.cardType).includes(c.type)) return false
    if (pick.nexusKind !== undefined && (c.type !== "nexus" || c.nexusKind !== pick.nexusKind)) return false
    if (pick.anyOf !== undefined && !pick.anyOf.some((sub) => cardMatchesSummonPick(c, sub, board, pid))) return false
    if (pick.family !== undefined || pick.familyAll !== undefined || pick.familyExclude !== undefined) {
        const fams = board !== undefined && pid !== undefined ? cardFamilies(board, pid, c) : (c.family ?? [])
        if (pick.family !== undefined && !([] as string[]).concat(pick.family).some((f) => fams.includes(f))) return false
        if (pick.familyAll !== undefined && !pick.familyAll.every((f) => fams.includes(f))) return false
        if (pick.familyExclude !== undefined && ([] as string[]).concat(pick.familyExclude).some((f) => fams.includes(f))) return false
    }
    if (pick.cost !== undefined && !matchesCostFilter(c.cost, typeof pick.cost === "number" ? { min: pick.cost, max: pick.cost } : pick.cost)) return false
    if (pick.color !== undefined && !([] as Color[]).concat(pick.color).some((col) => cardHasColor(c, col))) return false
    if (pick.minColors !== undefined && !hasAtLeastColors(cardColorsInZone(c), pick.minColors)) return false
    if (pick.onlyColor !== undefined && !isOnlyColor(cardColorsInZone(c), pick.onlyColor)) return false
    if (pick.allColors !== undefined && !pick.allColors.every((col) => cardColorsInZone(c).includes(col))) return false
    if (pick.name !== undefined && c.name !== pick.name) return false
    if (pick.nameIncludes !== undefined) {
        const granted = board !== undefined && pid !== undefined ? grantedZoneNames(board, pid, c.cardId) : []
        if (!([] as string[]).concat(pick.nameIncludes).some((n) => c.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.team !== undefined && !([] as string[]).concat(pick.team).some((t) => cardHasTeam(c, t))) return false
    if (pick.vanilla && !isVanillaCard(c)) return false
    if (pick.costIn !== undefined && !pick.costIn.includes(c.cost)) return false
    if (pick.costNotIn !== undefined && pick.costNotIn.includes(c.cost)) return false
    if (pick.keywordNameContains !== undefined && !cardHasKeywordNameContaining(board, pid, c, pick.keywordNameContains)) return false
    return true
}

// 状態を考慮した色判定：master色 ‖ 一時付与された色（timedColors。アディショナルカラー） ‖
// 継続的な色置換（colorsAsContinuous。百面相のフラットフェイス）
// ⚠️ colorless（色を無いものとして扱う写し）が立っている間は、
//    付与色も含めて常に無色（false）を返す
export function instHasColor(inst: CardInstance, color: Color): boolean {
    if (inst.colorless || inst.colorlessColorOnly) return false
    const ov = effectiveColorOverride(inst)
    if (ov !== undefined) return ov.includes(color)
    if (cardHasColor(card(inst.cardId), color)) return true
    if (inst.timedColors.includes(color)) return true
    if (grantedColorsOf(inst).includes(color)) return true
    if ((inst.colorOnlyAsContinuous ?? []).includes(color)) return true
    // 合体スピリットは合体しているブレイヴの色も持つ（BRAVE §12.2。色の絞り込みはすべて合成後の色。instColors と同じ）
    return (inst.braveComposite?.colors ?? []).includes(color)
}

// 状態を考慮した色の一覧。「発生源の色」を装甲判定などへまとめて渡すときに使う
// （多色カードは複数返る。付与色＝timedColors／colorsAsContinuous も含む）
// colorless が立っている間は常に空配列（instHasColorと同じ扱い）
export function instColors(inst: CardInstance): Color[] {
    if (inst.colorless || inst.colorlessColorOnly) return []
    const ov = effectiveColorOverride(inst)
    if (ov !== undefined) return [...ov]
    const colors = new Set<Color>(card(inst.cardId).colors)
    for (const c of grantedColorsOf(inst)) colors.add(c)
    for (const c of inst.colorOnlyAsContinuous ?? []) colors.add(c)
    // 合体しているブレイヴの色が加わり、合体スピリットは**混色扱い**になる
    // （BRAVE.md §12.2。2026-08-25 ユーザー確認）。装甲・軽減・「相手の〈色〉のスピリット」の
    // 絞り込みはすべてこの合成後の色で行う。
    // ⚠️ **colorsAsContinuous には入れないこと**。あちらは「◯色としても扱う」で、
    // countSymbols が「その色のシンボルとしても数える」ために読む枠。ブレイヴの色を混ぜると
    // ホストのシンボルまでブレイヴの色として数えられ、混色軽減バグと同じ二重計上になる
    for (const c of inst.braveComposite?.colors ?? []) colors.add(c)
    return [...colors]
}

// 合体しているブレイヴから与えられる色を除いた、合体元自身の今の色（F3435-28・SJ19-04）。
// Q21836：「合体元のスピリット」はブレイヴから与えられる色・【合体中】効果を無視して参照する。
// Q21837：合体元自身が色付与で2色以上なら1色の枝は発揮しない（自身への付与は数える）。
// instColors との違いは braveComposite（合体ブレイヴの印刷色と、ブレイヴ個体に付いた付与色）を読まないことだけ。
// 合体中ブレイヴの colorAs whileCombined がホストへ直接書く形は現プールに無い
// （SD48-X02-e2 は symbolOnly・創界神ホストのみ）ため、その形が来たら出どころの記録が要る
export function instColorsIgnoringBraves(inst: CardInstance): Color[] {
    if (inst.colorless || inst.colorlessColorOnly) return []
    const ov = effectiveColorOverride(inst)
    if (ov !== undefined) return [...ov]
    const colors = new Set<Color>(card(inst.cardId).colors)
    for (const c of inst.timedColors) colors.add(c)
    for (const c of inst.colorsAsContinuous ?? []) colors.add(c)
    for (const c of inst.colorOnlyAsContinuous ?? []) colors.add(c)
    return [...colors]
}

// 合体元自身がちょうどこの1色か（F3435-28）。triggered condition・if cond・magicFreeGrant の3か所が共用する
export function hostOnlyColorIgnoringBraves(inst: CardInstance, color: Color): boolean {
    return isOnlyColor(instColorsIgnoringBraves(inst), color)
}

// inst（pid のスピリット）が、継続の kind:"colorlessGrant"（期間の指定なしの「色を無いものとして扱う」）で
// 無色になるか。色とシンボルの両方を無色にする効果があれば "full"、色だけ無色（keepSymbolColor:true）なら "colorOnly"、該当なしは null。
// 「アタックしている」かどうかは見ない＝呼び出し側が attackerInstanceId で見る。
// 指定アタックは宣言の時点（まだ state.battle が無い）で判定するため、ここには混ぜない
// （2026-11-16 ユーザー確認。#579 解決順の誘発から継続へ移した理由・#582 指定アタックの装甲判定）
export function colorlessGrantKind(board: Board, pid: PlayerId, inst: CardInstance, role: "attacker" | "blocker" | "always" = "attacker"): "full" | "colorOnly" | null {
    const player = board.players[pid]
    let found: "full" | "colorOnly" | null = null
    for (const src of effectSources(board, pid)) {
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "colorlessGrant") continue
            // 常時無色（SD41-RVX01-3）は whileAttacking/whileBattling を持たないエントリだけ
            if (role === "always" && (effect.whileAttacking === true || effect.whileBattling === true)) continue
            // ブロック側が無色になるのは「バトルしている間」の書き方だけ（whileAttacking は宣言した側のみ）
            if (role === "blocker" && effect.whileBattling !== true) continue
            if (effect.phaseTurn && ((effect.phaseTurn.phase !== undefined && board.phase !== effect.phaseTurn.phase) || (effect.phaseTurn.turn !== "both" && (effect.phaseTurn.turn === "own") !== (pid === board.turnPlayer)))) continue
            if (effect.whileKourin === true && !instIsKourin(src)) continue
            if (!effectActiveAtLevel(effect.levels, currentLevel(src).level) || !combinedBraveEntryOk(src, effect) || !combinedGateOk(board, pid, src, effect)) continue
            // 合体中のブレイヴの「このスピリット」は合体スピリット（ホスト）
            const candidates = effect.subjectFilter?.kinds ? battlers(player) : player.field.spirits
            const hit =
                effect.target === "self"
                    ? src.instanceId === inst.instanceId || hostsOf(player, src).some((h) => h.instanceId === inst.instanceId)
                    : candidates.some((s) => s.instanceId === inst.instanceId) && matchesTarget(board, pid, inst, effect.subjectFilter, src.instanceId)
            if (!hit) continue
            noteCoverage(effect, "colorlessGrant")
            if (effect.keepSymbolColor !== true) return "full"
            found = "colorOnly"
        }
    }
    return found
}

export function colorlessWhenAttacking(board: Board, pid: PlayerId, inst: CardInstance, role: "attacker" | "blocker" | "always" = "attacker"): boolean {
    return colorlessGrantKind(board, pid, inst, role) !== null
}

// 持ち主から見た相手フィールド（スピリット+ネクサス）の色の種類数（重複除く）。
// 「相手のフィールドのスピリット/ネクサスの色1色につき」を表す共通器（BS15）。
// 多色カードは各色を数える。合体中のブレイヴの色は instColors（braveComposite.colors 経由）で
// 自動的に含まれる。colorless の個体は instColors が空配列を返すため自動的に除外される
export function opponentFieldColorCount(board: Board, pid: PlayerId, spiritsOnly = false, includeUltimates = false): number {
    return fieldColorCount(board, pid === "p1" ? "p2" : "p1", spiritsOnly, includeUltimates)
}

// 指定した陣営（side）のフィールドの色の種類数（重複除く）。自分側は side に持ち主を渡す（X13-16 バースト条件：自分のスピリットの色が2色以上）
export function fieldColorCount(board: Board, side: PlayerId, spiritsOnly = false, includeUltimates = false): number {
    const p = board.players[side]
    const insts = spiritsOnly
        ? includeUltimates ? combatants(p) : countedSpirits(p)
        : includeUltimates ? [...p.field.spirits, ...p.field.ultimates, ...referencedNexuses(p)] : [...p.field.spirits, ...referencedNexuses(p)]
    const colors = new Set<Color>()
    for (const inst of insts) for (const c of instColors(inst)) colors.add(c)
    return colors.size
}

// 自分のフィールド（スピリット+ネクサス）のカードがすべて指定色1色だけか。
// 「自分のフィールドに◯のスピリット/ネクサスしかない」を表す共通器（BS15）。
// 多色が1枚でもあれば不成立、0枚でも不成立（空虚な真にしない）
export function ownFieldOnlyColor(board: Board, pid: PlayerId, color: Color, spiritsOnly = false): boolean {
    const own = board.players[pid]
    const insts = spiritsOnly ? countedSpirits(own) : [...own.field.spirits, ...referencedNexuses(own)]
    if (insts.length === 0) return false
    return insts.every((inst) => {
        const colors = instColors(inst)
        return colors.length === 1 && colors[0] === color
    })
}

// 自分のスピリット/アルティメットが、発生源自身とカード名に nameContains を含むちょうど1体だけか
// 「このスピリットと「◯◯」1体以外のスピリット/アルティメットがいない」（PB16-D04-2・LM16-D04-2）。
// 発生源の名前が合っていても、発生源は「このスピリット」側に数える（もう1体の◯◯が要る）
export function ownFieldOnlySelfAndNamed(board: Board, pid: PlayerId, source: CardInstance, nameContains: string): boolean {
    const own = board.players[pid]
    const others = combatants(own).filter((i) => i.instanceId !== source.instanceId)
    const [only] = others
    return only !== undefined && others.length === 1 && cardNameContains(only, nameContains)
}

// 個体が所属するチーム（CardData.team の静的な所属＋grantTeams で付与されたもの）。
// instFamilies/instColors と同じく個体だけを見る（board/pid は使わないが、
// team を見る他の関数と同じ並びにするため引数に取る）
export function instTeams(board: Board, pid: PlayerId, inst: CardInstance): string[] {
    return [...(card(inst.cardId).team ?? []), ...(inst.teamsAsContinuous ?? [])]
}

// ---- スピリットの「数を数える」ときの重み ----
//
// 「このスピリットは◯体分として数える」（BS05シーサーズLv2＝2体分／BS05スリーカード＝このターン3体分）を
// **すべての数え上げに一元的に効かせる**ための重み。通常のスピリットは 1 を返すので、
// 該当カードが場にない限り従来と完全に同じ結果になる。
//
// countingPid ＝ 数えている効果の持ち主。カードの効果文は「**自分の**スピリット/マジック/ネクサスの効果で
// 数えるとき」と限定しているため、数える側が重みの持ち主でなければ 1 のまま。
//
// countingSourceType ＝ 数えている効果の**発生源の種別**。シーサーズは「スピリット/マジックの効果」
// （＝ネクサス除外）、スリーカードは「スピリット/ネクサスの効果」（＝マジック除外）と限定しているため、
// 一致しなければ重みを載せない。**渡されなかったときは限定しない**（従来どおり効く側に倒す）：
// 数える経路は多く、渡し漏れが「効かない」に倒れると発見しづらいため
export function spiritCountWeight(
    board: Board,
    countingPid: PlayerId,
    ownerPid: PlayerId,
    inst: CardInstance,
    countingSourceType?: CardType,
): number {
    const typeAllowed = (allowed?: readonly CardType[]): boolean =>
        allowed === undefined || countingSourceType === undefined || allowed.includes(countingSourceType)
    let weight = 1
    // シーサーズLv2：持ち主自身の効果で数えるときだけ N 体分
    if (countingPid === ownerPid) {
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "countAsMultiple") continue
            if (!effectActiveAtLevel(effect.levels, currentLevel(inst).level)) continue
            if (!typeAllowed(effect.sourceTypes)) continue
            noteCoverage(effect, "countAsMultiple")
            weight = Math.max(weight, effect.count)
        }
    }
    // スリーカード：このターンの間、印を付けた側の効果でだけ N 体分（相手のスピリットにも付けられる）
    if (
        inst.countAsThisTurn &&
        inst.countAsThisTurn.pid === countingPid &&
        typeAllowed(inst.countAsThisTurn.sourceTypes)
    ) {
        weight = Math.max(weight, inst.countAsThisTurn.count)
    }
    return weight
}

// 自分フィールドに指定チーム（CardData.team）所属のスピリットがcount体以上いるか。
// grantTeams で付与されたチームも数える（instTeams）
// 26系「【X】を持つ自分のスピリットがN体以上いるなら」。restedOnly指定時は疲労状態の個体だけを数える。
// AuraCondition.ownTeamAtLeast（オーラの発動条件）と、triggered/if/step/activated の
// 効果レベル条件がこの判定を共有する（片側だけ挙動が変わらないように一本化する）
export function ownTeamAtLeast(board: Board, pid: PlayerId, spec: { team: string; count: number; restedOnly?: true }, countingSourceType?: CardType): boolean {
    // F25：条件の数え方にも「2体と数える」重みを通す（countSpiritsWeighted と同じ重み）
    let n = 0
    for (const s of countedSpirits(board.players[pid])) {
        if (!instTeams(board, pid, s).includes(spec.team)) continue
        if (spec.restedOnly === true && !s.isRested) continue
        n += spiritCountWeight(board, pid, pid, s, countingSourceType)
    }
    return n >= spec.count
}

// チーム名が異なる自分のスピリット数（2026-12-16 確定・Q11846）。
// チームを持たないスピリットは数えず、2チーム持ちは異なるチーム数が最大になるよう1体につき最大1チームを割り当てる。
// 1体が複数チームにはならないため spiritCountWeight は掛けない
export function ownDistinctTeamSpiritCount(board: Board, pid: PlayerId): number {
    const units: string[][] = []
    for (const s of countedSpirits(board.players[pid])) {
        const teams = [...new Set(instTeams(board, pid, s))]
        if (teams.length > 0) units.push(teams)
    }
    const matchedBy = new Map<string, number>()
    const tryAssign = (idx: number, visited: Set<string>): boolean => {
        for (const team of units[idx]!) {
            if (visited.has(team)) continue
            visited.add(team)
            const prev = matchedBy.get(team)
            if (prev === undefined || tryAssign(prev, visited)) {
                matchedBy.set(team, idx)
                return true
            }
        }
        return false
    }
    let matched = 0
    for (let i = 0; i < units.length; i++) {
        if (tryAssign(i, new Set())) matched++
    }
    return matched
}

// 自分フィールドの指定系統スピリットの「異なるカード名の種類数」が count 以上か（F14。
// ownNexusNameKindsAtLeast のスピリット版。BSC16-X01-3「カード名の異なる系統：「衣装」を
// 持つ自分のスピリットが3体以上」）。同名は1種類。アルティメットは数えない
// （field.spirits のみ）。待機状態も数える（除外しない）。系統は付与込み（instFamilies）
export function ownFamilyNameKindsAtLeast(board: Board, pid: PlayerId, spec: { family: string; count: number }): boolean {
    const kinds = new Set(
        countedSpirits(board.players[pid])
            .filter((s) => instFamilies(s).includes(spec.family))
            .map((s) => card(s.cardId).name),
    )
    return kinds.size >= spec.count
}

// 自分のフィールドのスピリット/ネクサスが1体以上あり、そのすべてが指定チーム（CardData.team）に所属するか。
// grantTeams で付与されたチームも数える（instTeams）
// 26系「自分のスピリット/ネクサスすべてが【X】を持つなら」。0体では不成立とする簡略化
// （正式ルールでは空欄場で「すべてが〜」は空虚な真で成立するが、1体以上要求のほうが文言の趣旨に沿う）。
// 破壊・消滅の待機の個体は「破壊された」側なので判定から除く
// （破壊時効果の解決時点ではカードがフィールドに残っているが、残り場で判定する。part506が捕捉）
export function ownAllHaveTeam(board: Board, pid: PlayerId, team: string): boolean {
    const own = board.players[pid]
    const insts = [...own.field.spirits, ...referencedNexuses(own)].filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    return insts.every((inst) => instTeams(board, pid, inst).includes(team))
}

export function ownAllHaveFamily(board: Board, pid: PlayerId, family: string): boolean {
    const own = board.players[pid]
    const insts = [...own.field.spirits, ...referencedNexuses(own)].filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    return insts.every((inst) => instFamilies(inst).includes(family))
}

export function ownAllBattlersHaveFamily(board: Board, pid: PlayerId, family: string): boolean {
    const insts = combatants(board.players[pid]).filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    return insts.every((inst) => instFamilies(inst).includes(family))
}

export function ownAllBattlersNameIncludes(board: Board, pid: PlayerId, nameContains: string): boolean {
    const insts = combatants(board.players[pid]).filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    return insts.every((inst) => cardNameContains(inst, nameContains))
}

export function ownAllSpiritsHaveFamily(board: Board, pid: PlayerId, family: string | string[], costIn?: number[]): boolean {
    const insts = countedSpirits(board.players[pid]).filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    const families = Array.isArray(family) ? family : [family]
    return insts.every((inst) => instFamilies(inst).some((f) => families.includes(f)) && (costIn === undefined || instMatchesCostFilter(inst, { in: costIn })))
}

export function ownAllUltimatesHaveFamily(board: Board, pid: PlayerId, families: string[]): boolean {
    const insts = board.players[pid].field.ultimates.filter((inst) => !isTrashWaiting(inst))
    if (insts.length === 0) return false
    return insts.every((inst) => instFamilies(inst).some((f) => families.includes(f)))
}

export function ownAllNexusesHaveFamily(board: Board, pid: PlayerId, family: string): boolean {
    const insts = referencedNexuses(board.players[pid])
    if (insts.length === 0) return false
    return insts.every((inst) => instFamilies(inst).includes(family))
}

// 現在のレベルとBP。timedLevel（このターンの上書き）または levelAsContinuous（継続置換）が
// あればそちらを優先し、無ければコア数（coresOverride があればそれ）から判定する。
// BP には tempBpBuff と battleBpBuff を加算する（レベル0＝維持コア割れの場合は加算しない）。
// 両者の違いは寿命だけ：tempBpBuff はターン終了まで、battleBpBuff は clearBattle まで
export function currentLevel(inst: CardInstance): { level: number; bp: number } {
    return levelOf(inst, true)
}

// 「見た目・他のカードから見えるレベル」。**効果の発揮判定にだけ効く置き換え**
// （levelAsEffectsOnly。BS03ウッド・ゴレム「相手のネクサスすべてのLv2効果は発揮されない」）を無視する。
//
// ウッド・ゴレムは「Lv2効果を発揮させない」だけで、相手のネクサスをLv1にするわけではない。
// currentLevel（＝効果の発揮判定が通る道）に置き換えを載せると、**画面のレベル表示や
// 「Lv1のネクサスを破壊する」（BS03バスターランス）の判定にまで当たってしまう**。
// **他のカードから見えるレベルを読む処理はこちらを使うこと**（対象の絞り込み・表示）。
// 自分の効果を発揮するかどうかの判定は currentLevel のままでよい
export function displayLevel(inst: CardInstance): { level: number; bp: number } {
    return levelOf(inst, false)
}

function levelOf(inst: CardInstance, forEffects: boolean): { level: number; bp: number } {
    // 置かれたスピリットカードから得た仮想発生源は、ホストの現在Lvで効果のLv条件を判定する（Q18801）
    if (inst.lentHostLevel !== undefined) return { level: inst.lentHostLevel, bp: 0 }
    const buff = inst.tempBpBuff + (inst.battleBpBuff ?? 0)
    // asSpiritThisTurn（このターンだけスピリットとして扱われているネクサス。BS03ゴーレムクラフト）が
    // 載っていれば、カード静的な levels ではなく上書きされた levels で判定する。
    // ネクサスのLv1コア数は全カード0のため、これが無いとコア0でもLv1のまま消滅しない
    const levels = instLevels(inst)
    // 器N：破壊処理中、「最高Lvとして破壊される」判定のためLvをそのカードの最大Lvとして扱う
    // （destroySpiritがdestroyAsMaxLevel を立てる。BS12-057/069）
    if (inst.destroyAsMaxLevel) {
        const maxLv = levels.reduce((m, l) => (l.level > m.level ? l : m), levels[0] ?? { level: 0, cores: 0, bp: 0 })
        return { level: maxLv.level, bp: maxLv.bp + (maxLv.level > 0 ? buff : 0) }
    }
    // 効果の発揮判定にだけ効く置き換えは、他から見えるレベル（forEffects=false）では無視する
    const continuous = inst.levelAsEffectsOnly && !forEffects ? undefined : inst.levelAsContinuous
    const override = inst.timedLevel ?? continuous
    if (override !== undefined) {
        const lv = levels.find((l) => l.level === override)
        if (lv) {
            return { level: lv.level, bp: lv.bp + (lv.level > 0 ? buff : 0) }
        }
    }
    // coresOverride（クロスシザースのネクサスコア数リンク）があれば、レベル判定はそちらを使う
    const coreCount = inst.coresOverride ?? inst.cores
    let result = { level: 0, bp: 0 }
    for (const lv of levels) {
        // 《真界放》のLv（soulCoreRequired）は印刷コア数を満たさなくても[ソウルコア]1個で維持できる
        // （2026-10-07 ユーザー裁定。通常コアのみでも印刷数を満たせば通常どおりそのLvになる）
        const maintained = coreCount >= lv.cores || (lv.soulCoreRequired === true && inst.soulCoreOn === true)
        if (maintained && lv.level > result.level) {
            result = { level: lv.level, bp: lv.bp }
        }
    }
    return { level: result.level, bp: result.bp + (result.level > 0 ? buff : 0) }
}

// 真界放状態（26系《真界放》）: soulCoreRequired のLv（常にLv2）に現在いること。
// コアの内訳（[ソウルコア]か通常コアか）は問わない（2026-10-07 ユーザー裁定）。
// 「真界放状態の〜」「真界放していない〜」の対象絞り込み（TargetFilter.shinkaiho）が使う
export function instInShinkaihoState(inst: CardInstance): boolean {
    const levels = instLevels(inst)
    const marked = levels.find((l) => l.soulCoreRequired === true)
    if (marked === undefined) return false
    return currentLevel(inst).level >= marked.level
}

// ---- ブレイヴ（docs/design/BRAVE.md §2.3）----
//
// 合体中のブレイヴの実体は `field.combinedBraves` にあり、ホストは `braveRefs` で参照する。
// **参照の解決を各所に散らさないため、必ずこの3つを通すこと。**

// ホストに合体しているブレイヴの実体。参照が切れている（実体が既に無い）ぶんは黙って落とす
export function bravesOf(player: BoardPlayer, host: CardInstance): CardInstance[] {
    const refs = host.braveRefs
    if (refs === undefined || refs.length === 0) return []
    const found: CardInstance[] = []
    for (const r of refs) {
        const b = player.field.combinedBraves.find((x) => x.instanceId === r.instanceId)
        if (b !== undefined && !found.includes(b)) found.push(b)
    }
    return found
}

// ブレイヴが合体しているホスト。**異魔神ブレイヴは2体返す**（実体1つ・参照2本）。神話ブレイヴは創界神ネクサスも含む
export function hostsOf(player: BoardPlayer, brave: CardInstance): CardInstance[] {
    if (brave.lentImajinHostId !== undefined) {
        return battlers(player).filter((s) => s.instanceId === brave.lentImajinHostId)
    }
    const hosts = player.field.grandwalkers.length === 0 ? battlers(player) : [...battlers(player), ...player.field.grandwalkers]
    return hosts.filter((s) =>
        (s.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId),
    )
}

// ホストが置かれたスピリットカードから得ている仮想発生源の一覧（SJ19-02）
export function lentSpiritsOf(player: BoardPlayer, host: CardInstance): CardInstance[] {
    return player.turnVirtualInstances.filter((v) => v.lentSpiritHostId === host.instanceId)
}

// 効果文の「このスピリット」が指す実体の一覧。得たスピリット効果・合体中ブレイヴはホスト、それ以外は自身1体
export function selfHostsOf(player: BoardPlayer, inst: CardInstance): CardInstance[] {
    if (inst.lentSpiritHostId !== undefined) return player.field.spirits.filter((s) => s.instanceId === inst.lentSpiritHostId)
    return inst.braveCombined === true ? hostsOf(player, inst) : [inst]
}

// 効果文の「このスピリット」が指す代表1体（得た効果・合体中ブレイヴでホストが無ければ自身にフォールバック）
export function selfHostOf(player: BoardPlayer, inst: CardInstance): CardInstance {
    if (inst.lentSpiritHostId !== undefined) return player.field.spirits.find((s) => s.instanceId === inst.lentSpiritHostId) ?? inst
    return inst.braveCombined === true ? (hostsOf(player, inst)[0] ?? inst) : inst
}

// 個体を持つ側。スピリット・アルティメット・創界神ネクサスのどれにも無ければ "p2"（従来の直書き `spirits.includes(x) ? "p1" : "p2"` と同じ既定）
export function battlerOwnerOf(board: Board, inst: CardInstance): PlayerId {
    return battlers(board.players.p1).includes(inst) || board.players.p1.field.grandwalkers.includes(inst) ? "p1" : "p2"
}

// 合体状態のブレイヴのレベル。**合体スピリット上のコア数**（＝ホストのコア数）を
// ブレイヴの `braveLevels` で引く。合体状態の Lv1 は 0 コアなので、コア0でも Lv1 になる。
//
// ⚠️ ホストの `levelCostBonusContinuous`（バァラル型「Lvコストを+N」）は**足さない**
// （2026-08-25 ユーザー確認。BRAVE.md §12 の5。上がるのはホストのLvコストだけ）。
// そのため instLevels ではなくカード静的な braveLevels を直接引く
export function braveLevelOf(host: CardInstance, brave: CardInstance): number {
    const levels = card(brave.cardId).braveLevels
    if (levels === undefined || levels.length === 0) return 0
    const coreCount = host.coresOverride ?? host.cores
    let level = 0
    for (const lv of levels) {
        if (coreCount >= lv.cores && lv.level > level) level = lv.level
    }
    return level
}

// 合体しているブレイヴが足す「合体時BP+」の合計。**ホストのコア数で合体状態のレベルが変わる**ため、
// braveComposite（レベルに依らない値のキャッシュ）には入れず、ここで都度引く
export function braveBpBonus(board: Board, player: BoardPlayer, host: CardInstance, excludeBraveIds?: readonly string[]): number {
    // 創界神ネクサスには BP+ を足さない（Q1204）。【転神】中だけは足す（Q1179）
    if (player.field.grandwalkers.includes(host) && host.tenshin === undefined) return 0
    // BS14-090勇壮なる船上都市：両陣営の合体スピリットすべての「合体時BP+」を0にする
    if (braveBpBonusZeroFor(board, battlerOwnerOf(board, host))) return 0
    let total = 0
    for (const brave of bravesOf(player, host)) {
        if (excludeBraveIds?.includes(brave.instanceId)) continue
        // braveCombined が載っていれば currentLevel が合体状態のレベル表を引く（instLevels）。
        // まだ載っていない（refreshLevelAsOverrides 前）ときのために braveLevelOf でも引けるようにしておく
        if (brave.braveCombined === true) {
            total += currentLevel(brave).bp
            continue
        }
        const lv = card(brave.cardId).braveLevels?.find((l) => l.level === braveLevelOf(host, brave))
        if (lv !== undefined) total += lv.bp
    }
    return total
}

// スピリット状態のブレイヴを場に残すのに必要なコア数（＝**スピリット状態の**Lv1維持コスト。§1.4）。
// 合体状態の braveLevels ではなく通常の levels を引く
export function braveKeepCores(brave: CardInstance): number {
    // ⚠️ instMinLevelCores を通さないこと。合体中のブレイヴには braveCombined が載っていて、
    // instLevels が**合体状態**のレベル表（Lv1=0コア）を返すため、必要コアが常に0になってしまう
    // （2026-08-25 に実際に踏んだ）。ここが見たいのは**スピリット状態**のLv1維持コスト
    return minLevelCoresOf(card(brave.cardId).levels)
}

// 合体条件の項が受け付けるホストの種類。kind の省略はスピリットだけ（B13）
function braveTermKinds(t: BraveConditionTerm): ("spirit" | "ultimate")[] {
    return t.kind === undefined ? ["spirit"] : Array.isArray(t.kind) ? t.kind : [t.kind]
}
function braveKindTerms(cond: BraveCondition | undefined): BraveConditionTerm[] {
    return cond === undefined ? [] : Array.isArray(cond) ? cond : [cond]
}

function matchesBraveConditionDef(
    board: Board,
    hostOwnerPid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    cond: BraveCondition | undefined,
    excludeBraveCost = false,
    ignoreExtraMinCost = false,
): boolean {
    if (host.bunshinOf !== undefined) return false // 分身スピリットは合体できない（Q785）
    if (host.faceDownCardId !== undefined && host.faceDownCantCombine === true) return false // C16A-16（CB16-036・Q14622・Q14623）：裏向きスピリットの間は合体できない
    // B13：アルティメットには、合体条件に kind:"ultimate" を持つブレイヴだけが合体できる（ignoreBraveCondition・extraCombine でも通さない）
    const hostIsUltimate = board.players[hostOwnerPid].field.ultimates.includes(host)
    if (hostIsUltimate && !braveKindTerms(cond).some((t) => braveTermKinds(t).includes("ultimate"))) return false
    // 器BI：「合体条件を無視して合体できる」（BS13-X05麒麟星獣リーン）。braveConditionLocked のブレイヴには効かない（BS27-X07。Q20447）
    const ignored = braveConditionIgnored(board, hostOwnerPid, host, braveCardId) || extraCombineAllowed(board, hostOwnerPid, host, braveCardId)
    if (ignored) {
        const locked = card(braveCardId).effects.find((e) => e.kind === "braveConditionLocked")
        if (locked === undefined) return true
        noteCoverage(locked, "braveConditionLocked")
    }
    const extra = ignoreExtraMinCost ? null : braveExtraMinCostFor(board, hostOwnerPid, host, braveCardId)
    if (extra !== null && instCostWithoutBraves(host) < extra.minCost) return false
    if (cond === undefined) return false
    const terms = Array.isArray(cond) ? cond : [cond]
    if (terms.length === 0) return false
    const hostCost = excludeBraveCost ? instCostWithoutBraves(host) : instBaseCost(host)
    return terms.some((t) => {
        if (!braveTermKinds(t).includes(hostIsUltimate ? "ultimate" : "spirit")) return false
        if (t.family !== undefined && !spiritHasFamily(board, hostOwnerPid, host, t.family)) return false
        if (t.familyAll !== undefined && !t.familyAll.every((f) => spiritHasFamily(board, hostOwnerPid, host, f))) return false
        if (t.minCost !== undefined && hostCost < t.minCost) return false
        if (t.maxCost !== undefined && hostCost > t.maxCost) return false
        if (t.minSymbols !== undefined && instanceSymbolCount(host) < t.minSymbols) return false
        if (t.symbolColor !== undefined && !instanceSymbolUnits(host).some((u) => u.includes(t.symbolColor!))) return false
        if (t.color !== undefined && !instColors(host).includes(t.color)) return false
        if (t.onlyColor !== undefined && !isOnlyColor(instColors(host), t.onlyColor)) return false
        if (t.cardName !== undefined && !cardNameContains(host, t.cardName)) return false
        // 「合体条件：効果の記述を持たない」（BS10 の18枚中6枚）。
        // 継続付与の「バニラとしても扱う」（BS04スイッチヒッター）も見る instIsVanilla を通す
        if (t.vanilla === true && !instIsVanilla(host, excludeBraveCost)) return false
        if (t.keyword !== undefined && !spiritHasKeyword(board, hostOwnerPid, host, t.keyword)) return false
        return true
    })
}

// 異魔神ブレイヴの左右の枠のうち、対象ホストが合体条件を満たす枠を返す
export function matchingImajinSlots(
    board: Board,
    hostOwnerPid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    allowedSlots: readonly ("left" | "right")[] = ["left", "right"],
    excludeBraveCost = false,
    ignoreExtraMinCost = false,
): ("left" | "right")[] {
    const slots = card(braveCardId).braveSlots
    if (slots === undefined) return []
    return allowedSlots.filter((slot) =>
        matchesBraveConditionDef(board, hostOwnerPid, host, braveCardId, slots[slot], excludeBraveCost, ignoreExtraMinCost),
    )
}

// このブレイヴが対象のスピリットに合体できるか（合体条件。§1.2）。
// 条件の配列は OR（効果文の読点区切り）。ホスト側の「既にブレイヴが付いている」判定は
// 呼び出し側（RuleValidator）が見る
export function matchesBraveCondition(
    board: Board,
    hostOwnerPid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    excludeBraveCost = false,
    ignoreExtraMinCost = false,
): boolean {
    if (card(braveCardId).braveSlots !== undefined) {
        return matchingImajinSlots(board, hostOwnerPid, host, braveCardId, ["left", "right"], excludeBraveCost, ignoreExtraMinCost).length > 0
    }
    return matchesBraveConditionDef(board, hostOwnerPid, host, braveCardId, card(braveCardId).braveCondition, excludeBraveCost, ignoreExtraMinCost)
}

// このインスタンスが参照すべきレベル表。asSpiritThisTurn の上書きがあればそちらを使う
// （BS03ゴーレムクラフト＝Lv1コスト:1/Lv1BP:2000）。
// **レベル・BP・維持コアをインスタンスから求める処理は必ずこれを経由すること**
export function instLevels(inst: CardInstance): LevelDef[] {
    // 合体中のブレイヴは**合体状態のレベル表**を引く（BRAVE.md §4。Lv1は0コアなので
    // コアを持たなくても Lv1 が成立する）。判定に使うコア数は coresOverride に写した**ホストのコア数**
    // 合体していないときは braveStatsAsContinuous（kind:"braveStatsAs"。BS10-X06）→ asSpiritThisTurn の順に見る
    const levels =
        inst.profileAsContinuous?.levels ??
        (inst.braveCombined === true
            ? (card(inst.cardId).braveLevels ?? card(inst.cardId).levels)
            : (inst.braveStatsAsContinuous?.braveLevels ?? inst.asSpiritThisTurn?.levels ?? card(inst.cardId).levels))
    return adjustedLevels(levels, {
        bonus: inst.levelCostBonusContinuous ?? 0,
        lv1Lock: inst.levelCostLv1LockContinuous,
        set: inst.levelCostSetContinuous && {
            ...inst.levelCostSetContinuous,
            after: inst.levelCostSetContinuous.order === undefined ? 0 : sumAfter(inst.levelCostAddsContinuous, inst.levelCostSetContinuous.order),
        },
        bonusByLevel: inst.levelCostBonusByLevelContinuous,
        minByLevel: inst.levelCostMinByLevelContinuous,
    })
}

// Lvコストの増減をレベル表に反映する。場の個体（instLevels）と、これから出すカード（summonLevels）が共用する。
// - bonus＝「Lvコストを+Nする」（BS09-017蛇凰神バァラル）。**Lv1のコストも上がる**ので、維持コアも自然に引き上がる
// - bonusByLevel／minByLevel＝特定LvだけのLvコスト増減と下限（F21。BS40-068-2。Q22795・Q22796）
// - lv1Lock＝「Lv1コストを◯にする。この効果以外でLv1コストは変更されない」（F7。BSC17-X02-3）：最低Lvは固定値のまま、上のLvだけ bonus を足す
// - set＝「Lv2コストを2にする」（P16-06-2）：bonus では変わらない。ただし Lv1コストより小さくても、
//   Lv1コストを満たさなければ消滅するので、Lv1コストまで上げる（Q24386：Lv1コスト3なら、コア2個で消滅、3個でLv2）
export function adjustedLevels(
    levels: LevelDef[],
    mod: {
        bonus: number
        lv1Lock: number | undefined
        set: { level: number; value: number; after?: number } | undefined // after＝最低Lvを固定した後に働き始めた増減
        bonusByLevel?: Record<number, number> | undefined
        minByLevel?: Record<number, number> | undefined
    },
): LevelDef[] {
    const { bonus, lv1Lock, set, bonusByLevel, minByLevel } = mod
    const hasByLevel = bonusByLevel !== undefined && Object.keys(bonusByLevel).length > 0
    if (bonus === 0 && lv1Lock === undefined && set === undefined && !hasByLevel) return levels
    const minCores = Math.min(...levels.map((lv) => lv.cores))
    const calcCores = (lv: LevelDef): number => {
        const raw = lv.cores + bonus + (bonusByLevel?.[lv.level] ?? 0)
        const floor = minByLevel?.[lv.level]
        return floor !== undefined ? Math.max(floor, raw) : raw
    }
    const minLv = levels.find((lv) => lv.cores === minCores)
    const minSetValue = set === undefined ? 0 : Math.max(0, set.value + (set.after ?? 0))
    const lv1Cost =
        lv1Lock ??
        (set !== undefined && minLv !== undefined && set.level === minLv.level
            ? minSetValue
            : minLv !== undefined
              ? calcCores(minLv)
              : minCores + bonus)
    return levels.map((lv) => {
        if (lv1Lock !== undefined && lv.cores === minCores) return { ...lv, cores: lv1Lock }
        if (set !== undefined && lv.level === set.level) {
            return { ...lv, cores: minLv !== undefined && lv.level === minLv.level ? minSetValue : Math.max(set.value, lv1Cost) }
        }
        const c = calcCores(lv)
        return { ...lv, cores: lv.cores === minCores ? c : Math.max(c, lv1Cost) }
    })
}

// インスタンス単位の維持コア数（最小レベルに必要なコア数）。
// **場のインスタンスを判定するときは必ずこちらを使う**（minLevelCores にカードを直接渡すと
// asSpiritThisTurn の上書きが無視され、ネクサスのLv1コア0がそのまま効いて消滅しなくなる）。
// 手札のカードから求める場面（召喚・配置の維持コア計算）は minLevelCores のままでよい
export function instMinLevelCores(inst: CardInstance): number {
    return minLevelCoresOf(instLevels(inst))
}

// ---- 盤面の位置 ----

// 指定インスタンスがそのプレイヤーのフィールドにスピリットとして存在するか
export function isSpiritOnField(board: Board, pid: PlayerId, instanceId: string): boolean {
    return board.players[pid].field.spirits.some((s) => s.instanceId === instanceId)
}

// この個体が**まだ場にいるか**（スピリット／ネクサス／**合体中のブレイヴ**）。
// ⚠️ 合体中のブレイヴは field.spirits の走査には入らないが、カードとしては場に存在し、
// 効果の発生源にもなる（docs/design/BRAVE.md §2.3）。
// 「場を離れたら発火させない」種類の判定は**必ずこれを通すこと**：
// field.spirits だけを見ると、合体中のブレイヴの効果が丸ごと無言で消える
// （2026-08-25 に fireSummonSequence と fireFieldEventTriggers で実際に踏んだ）
export function isOnFieldAnyZone(player: BoardPlayer, instanceId: string): boolean {
    return fieldInstanceAnyZone(player, instanceId) !== undefined
}

export function fieldInstanceAnyZone(player: BoardPlayer, instanceId: string): CardInstance | undefined {
    const f = player.field
    return [...f.spirits, ...f.ultimates, ...nexusInstances(player), ...f.combinedBraves, ...f.magics].find((x) => x.instanceId === instanceId)
}

// 自分のフィールド（スピリット・アルティメット・ネクサス・合体中ブレイヴの上）＋リザーブ＋トラッシュのコア合計。
// ライフは含まない。ソウルコアは各ゾーンのコア数に1個として含まれる（BS14-X03・BS32-XX01）
export function ownCoresTotal(board: Board, pid: PlayerId): number {
    const player = board.players[pid]
    const fieldCores =
        battlers(player).reduce((n, i) => n + i.cores, 0) +
        player.field.nexuses.reduce((n, i) => n + i.cores, 0) +
        player.field.combinedBraves.reduce((n, i) => n + i.cores, 0)
    return fieldCores + player.reserve + player.trashCores
}
