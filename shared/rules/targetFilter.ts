// 対象選択の絞り込み（TargetFilter）（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { nexusInstances } from "./grandwalker"
import { isAttacking } from "./battleSides"
import { noteCoverage, noteGrantedFrom } from "../coverage"

import type {
    CardData,
    CardInstance,
    PlayerId,
    ResolvedTargetFilter,
    SelfRelativeBpFilter,
    TriggerEvent,
    EffectDef } from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { effectiveBp, receivesBpMinus } from "./bp"
import { instanceHasSoulCore } from "./soulCore"
import { instIsKourin } from "./kourin"
import { activeConstraints, cantBlockEffectReason, hasTimedUnblockable, heavyArmorColorsOf, trashCardEffectsDisabled } from "./constraints"
import { isImajinBrave } from "./imajin"
import { isSagaBrave } from "./sagaBrave"
import { isTrashWaiting } from "./waiting"
import { cardHasFamily, familiesSuppressed, grantedSpiritSoulColors, matchesFamilyFilter, spiritHasFamily, spiritHasKeyword, spiritHasKeywordOrLabel, spiritHasKeywordNameContaining } from "./keywordState"
import { bravesOf, cardHasTeam, currentLevel, effectActiveAtLevel, instAllCosts, instBaseCost, instCostWithoutBraves, instColors, hasAtLeastColors, isOnlyColor, instHasColor, instFamilies, instHasNoEffectsExceptAccel, instHasTriggerEffect, instInShinkaihoState, instIsCombined, instIsVanilla, instKind, instTeams, selfHostOf, staticKeywordCount } from "./level"
import { instanceSymbolCount, reductionColorCount } from "./symbols"
import { headingRewritesOn } from "./effectHeading"
import { receivingKeywordImmunity } from "./immunity"
import { isTenshin, tenshinBattlers } from "./tenshin"

// ---- 対象選択の絞り込み（TargetFilter） ----

// 対象インスタンス1体が ResolvedTargetFilter の全条件を満たすかを判定する純粋な述語。
//
// **これが直交化の中核**: 従来は destroy / exhaust / refresh … の各ハンドラが
// 同じ軸（色・系統・コスト・レベル・キーワード・バニラ）を**それぞれ独自にインラインで**
// 判定していたため、新しい軸が必要になるたびにアクションごとの後付けフィールドが増えていた。
// 以後は軸をここへ足せば、filter を受け取る全アクションが自動的にその軸を扱える。
//
// 注意: BP の self 相対指定（"selfBp"）は selfInstanceId の個体の実効BPへここで解決する（場に無ければ不一致）。
// 装甲・免疫・untargetable の判定はここには含まない（対象の「絞り込み」ではなく
// 「そもそも対象に取れるか」の判定であり、pickEnemyCandidates 側の責務）
// kinds の省略時は spirit だけ。判定は置き場でなくカードの種別で行う（ネクサスなどスピリット以外は spirit の側に入る）
// anyOf があるときは子の中の kinds も見る（#1771。子の省略時は spirit。
// トップレベルに kinds があればそれと子の和集合の共通部分＝matchesTarget の
// 「トップの種別ゲート＋どれか1つの子に合う」と同じ読み）
// alsoKinds（targetKindsGrant）は pid 側の候補にだけ足す。pid を渡さない呼び出しは足さない
export type KindsFilter = {
    kinds?: ("spirit" | "ultimate")[]
    anyOf?: KindsFilter[]
    alsoKinds?: { pid: PlayerId; kinds: ("spirit" | "ultimate")[] }
}
export function filterKinds(filter: KindsFilter | undefined, pid?: PlayerId): ("spirit" | "ultimate")[] {
    let base: ("spirit" | "ultimate")[]
    if (filter?.anyOf !== undefined) {
        const sub = [...new Set(filter.anyOf.flatMap((f) => filterKinds(f)))]
        base = filter.kinds === undefined ? sub : filter.kinds.filter((k) => sub.includes(k))
    } else {
        base = filter?.kinds ?? ["spirit"]
    }
    return pid !== undefined && filter?.alsoKinds?.pid === pid ? [...new Set([...base, ...filter.alsoKinds.kinds])] : base
}

// アクセルを持つカードか（#1514）。handActivated で cost に pay を持つ節（【チェンジ】を除く）があるものだけ。
// cost: { discardSelf: true } の手札使用効果や【チェンジ】はアクセルではない。場の個体（matchesTarget）と
// ゾーンのカード（matchesPick）・手元置きの出来事（redirectUsedMagic）の判定はここ1か所
export function cardHasAccel(cardData: CardData): boolean {
    return cardData.effects.some((e) => e.kind === "handActivated" && "pay" in e.cost && e.action.type !== "change")
}

// 【チェンジ】の節か。コストを払って手札から使うが【アクセル】ではない（CB04 Q13063）
export function isChangeEntry(e: EffectDef): boolean {
    return e.kind === "handActivated" && e.action.type === "change"
}

// 【チェンジ】を持つカードか（SD42。CB04 Q13063：【アクセル】とは別枠）
export function cardHasChange(cardData: CardData): boolean {
    return cardData.effects.some(isChangeEntry)
}

// バトルの相手（勝者から見た敗者／敗者から見た勝者）の種別。カードの種別で判定する（matchesTarget の kinds と同じ読み）
export function battlerKind(inst: CardInstance): "spirit" | "ultimate" {
    return instKind(inst) === "ultimate" ? "ultimate" : "spirit"
}

// 「BPを比べ相手のスピリットだけを破壊したとき」系の既定判定（ULTIMATE_PLAN B1）：
// 効果文が「スピリット/アルティメット」と書かれたエントリだけが、相手がアルティメットでも発揮する。
// 種別の明示（condition.battleOpponentMatches／partnerFilter／battleWon の loserKinds）があるエントリは
// そちらの判定を優先するので、この関数は明示の無いエントリの既定と、loserKinds の受け口として使う
// 種別そのものの判定（破壊が起きた時点で決めた勝者の種別など、個体がもう場に無いときに使う）
export function battleKindMatches(kind: "spirit" | "ultimate", kinds?: ("spirit" | "ultimate")[]): boolean {
    return (kinds ?? ["spirit"]).includes(kind)
}

export function battlePartnerMatchesKinds(inst: CardInstance, kinds?: ("spirit" | "ultimate")[]): boolean {
    return battleKindMatches(battlerKind(inst), kinds)
}

// 対象の候補を場から集める共通の入口。kinds に ultimate があるときだけ field.ultimates も含める
// 並びの中で最も高い（低い）コスト。扱われているコスト（合体・増減・alsoCost 込み）で見る。空なら undefined
export function costEdge(pool: CardInstance[], highest: boolean): number | undefined {
    const costs = pool.flatMap(instAllCosts)
    return costs.length === 0 ? undefined : highest ? Math.max(...costs) : Math.min(...costs)
}

export function fieldCandidates(player: Board["players"][PlayerId], filter: KindsFilter | undefined): CardInstance[] {
    const kinds = filterKinds(filter, player.id)
    // 基本は置き場で集める。profileAsGrant で扱われている種別が変わった個体だけ、
    // 置き場所（field.ultimates は動かさない）でなく扱われている種別で入れる・外す
    const pool = [...(kinds.includes("spirit") ? player.field.spirits : []), ...(kinds.includes("ultimate") ? player.field.ultimates : [])]
    for (const inst of [...player.field.spirits, ...player.field.ultimates]) {
        if (inst.profileAsContinuous === undefined) continue
        const included = pool.includes(inst)
        if (kinds.includes(battlerKind(inst)) && !included) pool.push(inst)
        if (!kinds.includes(battlerKind(inst)) && included) pool.splice(pool.indexOf(inst), 1)
    }
    return pool
}

// 条件で数える・有無を見るとき用の fieldCandidates（【転神】中の創界神ネクサスもスピリットに数える。Q1176）。対象を選ぶ所では使わない（Q1173）
export function countedCandidates(player: Board["players"][PlayerId], filter: KindsFilter | undefined): CardInstance[] {
    const pool = fieldCandidates(player, filter)
    return filterKinds(filter, player.id).includes("spirit") ? [...pool, ...tenshinBattlers(player)] : pool
}

// ホストに現在シンボル数0のブレイヴが1つ以上合体しているか（BS36 F1。TargetFilter・AuraCondition・triggered・symbolAddGrant で共用）
export function isCombinedWithSymbollessBrave(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    return bravesOf(board.players[ownerPid], inst).some((b) => instanceSymbolCount(b) === 0)
}

export function matchesTarget(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    filter: ResolvedTargetFilter | SelfRelativeBpFilter | undefined,
    selfInstanceId?: string,
): boolean {
    if (!filter) return true
    if (filter.excludeInstanceIds?.includes(inst.instanceId)) return false
    if (!filterKinds(filter, ownerPid).includes(instKind(inst) === "ultimate" ? "ultimate" : "spirit")) return false
    if (filter.maxBp !== undefined) {
        const limit = resolveBpBound(board, filter.maxBp, selfInstanceId)
        const bp = effectiveBp(board, ownerPid, inst, filter.bpIgnoresBraves ? { ignoreBraveBp: true } : undefined)
        if (limit === undefined || (bp > limit && !(filter.orMinBp !== undefined && bp >= filter.orMinBp))) return false
    }
    if (filter.minBp !== undefined) {
        const limit = resolveBpBound(board, filter.minBp, selfInstanceId)
        if (limit === undefined || effectiveBp(board, ownerPid, inst) < limit) return false
    }
    if (filter.exactBp !== undefined) {
        const limit = resolveBpBound(board, filter.exactBp, selfInstanceId)
        if (limit === undefined || effectiveBp(board, ownerPid, inst) !== limit) return false
    }
    if (filter.color !== undefined && !(Array.isArray(filter.color) ? filter.color : [filter.color]).some((c) => instColors(inst).includes(c))) return false
    if (filter.colorExclude !== undefined && instColors(inst).includes(filter.colorExclude)) return false
    if (filter.notOnlyColor !== undefined && isOnlyColor(instColors(inst), filter.notOnlyColor)) return false
    if (filter.onlyColor !== undefined && !isOnlyColor(instColors(inst), filter.onlyColor)) return false
    if (filter.minColors !== undefined && !hasAtLeastColors(instColors(inst), filter.minColors)) return false
    if (filter.reductionColorsAtLeast !== undefined && reductionColorCount(inst.cardId) < filter.reductionColorsAtLeast) return false
    if (filter.reductionSymbol !== undefined && !card(inst.cardId).reduction.includes(filter.reductionSymbol)) return false
    if (filter.minCores !== undefined && inst.cores < filter.minCores) return false
    if (filter.originallyNexus && card(inst.cardId).type !== "nexus") return false
    if (filter.face !== undefined) {
        const f = card(inst.cardId).face
        switch (filter.face) {
            case "any":
                if (f !== "front" && f !== "back") return false
                break
            case "notBack":
                if (f === "back") return false
                break
            case "front":
            case "back":
                if (f !== filter.face) return false
                break
            default: {
                const _exhaustive: never = filter.face
                void _exhaustive
                return false
            }
        }
    }
    if (filter.hasBpMinus && !receivesBpMinus(board, ownerPid, inst)) return false
    if (filter.tenshinOnly === true && !isTenshin(inst)) return false
    if (filter.colorNotIn !== undefined && !instColors(inst).some((c) => !filter.colorNotIn!.includes(c))) return false
    if (filter.colorAny !== undefined && !filter.colorAny.some((c) => instColors(inst).includes(c))) return false
    if (filter.family !== undefined && !matchesFamilyFilter(board, ownerPid, inst, filter.family)) return false
    if (filter.familyExclude !== undefined && matchesFamilyFilter(board, ownerPid, inst, filter.familyExclude)) return false
    if (filter.originalFamily !== undefined && (familiesSuppressed(board, inst) || ![filter.originalFamily].flat().some((f) => instFamilies(inst).includes(f)))) return false
    // familyAll（AND版。BS13-061戴冠する活火山Lv2：系統「地竜」と系統「竜人」両方）
    if (filter.familyAll !== undefined && !filter.familyAll.every((f) => spiritHasFamily(board, ownerPid, inst, f))) return false
    // チーム所属（26系【チーム：X】）。カード静的な team 配列と grantTeams で付与されたチームの両方を見る（instTeams。ゾーンを問わない）
    if (filter.exSymbol !== undefined && !(card(inst.cardId).symbolEx === true && card(inst.cardId).symbol.includes(filter.exSymbol))) return false
    if (filter.team !== undefined && !instTeams(board, ownerPid, inst).includes(filter.team) && !cardHasTeam(card(inst.cardId), filter.team)) return false
    if (filter.teamExclude !== undefined && (instTeams(board, ownerPid, inst).includes(filter.teamExclude) || cardHasTeam(card(inst.cardId), filter.teamExclude))) return false
    if (filter.sameTeamAsSelf) {
        const selfRef = resolveSelfOnBoard(board, selfInstanceId)
        if (selfRef === undefined) return false
        const selfTeams = instTeams(board, selfRef.pid, selfRef.inst)
        if (selfTeams.length === 0) return false
        const targetTeams = instTeams(board, ownerPid, inst)
        if (!selfTeams.some((t) => targetTeams.includes(t)) && !card(inst.cardId).effects.some((e) => e.kind === "allTeams")) return false
    }
    // 場のスピリット/ネクサスのコストを条件にする判定なので、道化師クランの付与コストも見る
    // （instMatchesCostFilter。以前はcard本来のコストのみを見ており、汎用ターゲットフィルタ経由の
    // destroy/exhaust/refresh等すべてが付与コストを無視していた）
    if (filter.minPrintedCost !== undefined && card(inst.cardId).cost < filter.minPrintedCost) return false
    if (filter.maxPrintedCost !== undefined && card(inst.cardId).cost > filter.maxPrintedCost) return false
    if (filter.printedCostIn !== undefined && !filter.printedCostIn.includes(card(inst.cardId).cost)) return false
    if (filter.cost !== undefined && !instMatchesCostFilter(inst, filter.cost)) return false
    if (filter.cost?.notIn !== undefined && instAllCosts(inst).some((c) => filter.cost!.notIn!.includes(c))) return false
    // 合体ブレイヴのコストを0として数えたコストへの絞り込み（cost 軸とは独立の AND。F13①・F23）
    if (filter.costIgnoringBraves !== undefined) {
        const c = instCostWithoutBraves(inst)
        const v = filter.costIgnoringBraves
        if (typeof v === "number" ? c !== v : (v.max !== undefined && c > v.max) || (v.min !== undefined && c < v.min)) return false
    }
    if (filter.level !== undefined && !filter.level.includes(currentLevel(inst).level)) return false
    if (filter.maxLevelAsSelf) {
        const self = selfInstanceId === undefined ? undefined : findOnBoard(board, selfInstanceId)
        if (self === undefined || currentLevel(inst).level > currentLevel(self).level) return false
    }
    if (filter.sameLevelAsSelf) {
        const self = selfInstanceId === undefined ? undefined : findOnBoard(board, selfInstanceId)
        if (self === undefined || currentLevel(inst).level !== currentLevel(self).level) return false
    }
    // minLevel（BS13-023マウンテン・セイカイLv1-3：「Lv2以上の自分のスピリットすべて」。levelの完全一致とは別軸）
    if (filter.minLevel !== undefined && currentLevel(inst).level < filter.minLevel) return false
    if (filter.notMaxLevel) {
        const maxLevel = card(inst.cardId).levels.reduce((m, lv) => Math.max(m, lv.level), 0)
        if (currentLevel(inst).level >= maxLevel) return false
    }
    if (filter.isMaxLevel) {
        const maxLevel = card(inst.cardId).levels.reduce((m, lv) => Math.max(m, lv.level), 0)
        if (maxLevel === 0 || currentLevel(inst).level < maxLevel) return false
    }
    // 合体しているか（BS10。docs/design/BRAVE.md）。true=合体スピリット／false=合体していない
    if (filter.combined !== undefined && instIsCombined(inst) !== filter.combined) return false
    // 合体しているブレイヴの系統（ホスト自身の系統は見ない。BS22-067）
    if (filter.braveFamily !== undefined && !bravesOf(board.players[ownerPid], inst).some((b) => matchesFamilyFilter(board, ownerPid, b, filter.braveFamily!))) return false
    // 合体しているブレイヴのカード名（BSC16-023-2。名前扱い込みは cardNameIs）
    if (filter.braveName !== undefined && !bravesOf(board.players[ownerPid], inst).some((b) => cardNameIs(b, filter.braveName!))) return false
    if (filter.braveNameContains !== undefined) {
        const names = Array.isArray(filter.braveNameContains) ? filter.braveNameContains : [filter.braveNameContains]
        if (!bravesOf(board.players[ownerPid], inst).some((b) => names.some((n) => cardNameContains(b, n)))) return false
    }
    if (filter.combinedWithSymbollessBrave === true && !isCombinedWithSymbollessBrave(board, ownerPid, inst)) return false
    if (filter.combinedWithSagaBrave === true && !bravesOf(board.players[ownerPid], inst).some((b) => isSagaBrave(b.cardId))) return false
    if (filter.symbolless === true && instanceSymbolCount(inst) !== 0) return false
    // スピリット状態のブレイヴ＝カード種別がブレイヴで、合体していない個体。
    // 合体中のブレイヴは field.combinedBraves にいて field.spirits の走査に入らないので、
    // ここへ来る時点で「スピリット状態」だが、braveCombined でも二重に確かめておく
    if (filter.braveInSpiritState === true && !(card(inst.cardId).type === "brave" && !instIsCombined(inst))) return false
    if (filter.sagaOnly === true && !isSagaBrave(inst.cardId)) return false
    if (filter.imajinOnly === true && !isImajinBrave(inst.cardId)) return false
    // 印刷されているか、継続付与で得ているか（P16-13）
    if (filter.hasSpiritSoul === true && !card(inst.cardId).effect.includes("【スピリットソウル：") && grantedSpiritSoulColors(board, ownerPid, inst).length === 0) return false
    // keyword（参照判定）: ラベルキーワード（LABELED_KEYWORDS＝【増幅】/【水流】/【地鳴】/【操霊】）は
    // spiritHasLabeledKeyword で判定する（Lv2書きの【地鳴】はLv1では「持たない」＝Lv条件を尊重。
    // kind:"keyword" の宣言を持たないため spiritHasKeyword では引っかからない）。
    // 旧キーワード（kyoshu/soku等）は従来の spiritHasKeyword のまま
    if (filter.keyword !== undefined) {
        const wanted = Array.isArray(filter.keyword) ? filter.keyword : [filter.keyword]
        if (!wanted.some((k) => spiritHasKeywordOrLabel(board, ownerPid, inst, k))) return false
    }
    if (filter.keywordNameContains !== undefined && !spiritHasKeywordNameContaining(board, ownerPid, inst, filter.keywordNameContains)) return false
    if (filter.keywordNameExcludes !== undefined && spiritHasKeywordNameContaining(board, ownerPid, inst, filter.keywordNameExcludes)) return false
    // 配列の keyword との組み合わせは不一致扱い
    if (filter.keywordCount !== undefined && (typeof filter.keyword !== "string" || staticKeywordCount(inst, filter.keyword) !== filter.keywordCount)) return false
    // keyword の否定（BS07剣王獣ビャク・ガロウLv2＝【転召】を持たない相手）
    // unblockableOnly（BS09-049炎蜥蜴クトゥグマLv3）：「ブロックされない」効果を持つものだけ。
    // 継続的な制約（unblockableBy）と期間つき効果の両方を見る。どちらも「◯◯の相手から」の条件つきでも数える
    if (filter.unblockableOnly) {
        const hasUnblockable =
            hasTimedUnblockable(board, inst) ||
            activeConstraints(board, ownerPid, inst).some((c) => c.type === "unblockableBy")
        if (!hasUnblockable) return false
    }
    if (filter.hasCantBlock) {
        if (cantBlockEffectReason(board, ownerPid, inst, undefined, undefined, { matchAnyLowerBp: true }) === null) return false
    }
    // BS15共通器：BS15-051虚海獣エメヒドラルLv2。カード自身の効果文に「ブロックされない」（constraint宣言）を
    // 持てば条件成否を問わず対象（現在のレベルで有効な宣言だけ。Lv1のシェイロンは対象外）。加えて、他の効果で今ブロックされなくなっているスピリットも対象（OR）
    if (filter.hasUnblockableEffectOrActive) {
        const declaresUnblockable = card(inst.cardId).effects.some(
            (e) => e.kind === "constraint" && e.constraint.type === "unblockableBy" && effectActiveAtLevel(e.levels, currentLevel(inst).level),
        )
        const activelyUnblockable =
            hasTimedUnblockable(board, inst) ||
            activeConstraints(board, ownerPid, inst).some((c) => c.type === "unblockableBy")
        if (!declaresUnblockable && !activelyUnblockable) return false
    }
    // keywords（BS09-068ランドマイン＝覚醒/呪撃/神速/光芒/粉砕）：いずれか1つでも持てばよい
    if (filter.keywords !== undefined && !filter.keywords.some((k) => spiritHasKeyword(board, ownerPid, inst, k))) return false
    if (filter.keywordExclude !== undefined && spiritHasKeyword(board, ownerPid, inst, filter.keywordExclude)) return false
    if (filter.vanilla !== undefined && instIsVanilla(inst) !== filter.vanilla) return false
    // hasBurst：effectsに kind:"burst" を持つカードだけ（docs/design/BURST.md）。false指定時は持たないものだけ
    if (filter.hasBurst !== undefined) {
        const has = card(inst.cardId).effects.some((e) => e.kind === "burst")
        if (filter.hasBurst !== has) return false
    }
    if (filter.hasAccel === true && !cardHasAccel(card(inst.cardId))) return false
    if (filter.noEffectsExceptAccel === true && !instHasNoEffectsExceptAccel(inst)) return false
    if (filter.minSymbols !== undefined && instanceSymbolCount(inst) < filter.minSymbols) return false
    if (filter.symbolCount !== undefined && instanceSymbolCount(inst) !== filter.symbolCount) return false
    if (filter.excludeSelf && selfInstanceId !== undefined) {
        const excludeId = resolveSelfOnBoard(board, selfInstanceId)?.inst.instanceId ?? selfInstanceId
        if (inst.instanceId === excludeId) return false
    }
    if (filter.selfOnly) {
        if (selfInstanceId === undefined) return false
        const selfId = resolveSelfOnBoard(board, selfInstanceId)?.inst.instanceId ?? selfInstanceId
        if (inst.instanceId !== selfId) return false
    }
    if (filter.excludeInstanceId !== undefined && inst.instanceId === filter.excludeInstanceId) return false
    if (filter.onlyInstanceId !== undefined && inst.instanceId !== filter.onlyInstanceId) return false
    if (filter.cores !== undefined && inst.cores !== filter.cores) return false
    if (filter.maxCores !== undefined && inst.cores > filter.maxCores) return false
    // [ソウルコア]が置かれている/置かれていない（部品 B）。判定は soulCore.ts の1関数
    if (filter.hasSoulCore !== undefined && instanceHasSoulCore(board, inst) !== filter.hasSoulCore) return false
    // 【ソロパート】/【デュエットパート】等を受けている個体だけ（B35-5）。与え側 immunityGrant の掛かり具合で見る
    if (filter.receivingKeywordImmunity !== undefined && !receivingKeywordImmunity(board, ownerPid, inst, filter.receivingKeywordImmunity)) return false
    // 【煌臨中】/【煌臨中】ではない（F2。Q1041・Q1042）。判定は kourin.ts の instIsKourin のみ
    if (filter.kourin !== undefined && instIsKourin(inst) !== filter.kourin) return false
    if (filter.onKourinFiredThisTurn !== undefined && (inst.onKourinFiredTurn === board.turn) !== filter.onKourinFiredThisTurn) return false
    // 真界放状態（26系《真界放》のLv2に現在いるか。コアの内訳は問わない）
    if (filter.shinkaiho !== undefined && instInShinkaihoState(inst) !== filter.shinkaiho) return false
    // 召喚経路（26系「【Fチェンジ】で召喚されているか」等。CardInstance.summonedByと突合。未記録の個体はどの値とも一致しない）
    if (filter.summonedBy !== undefined && inst.summonedBy !== filter.summonedBy) return false
    if (filter.summonedThisTurn === true && inst.summonedTurn !== board.turn) return false
    if (filter.rested !== undefined && inst.isRested !== filter.rested) return false
    if (filter.refreshed !== undefined && inst.isRested === filter.refreshed) return false
    // BS11-X04：合体していないスピリットだけ（合体中のブレイヴ自身も「合体している」側）
    if (filter.uncombined === true && instIsCombined(inst)) return false
    if (filter.anyOf !== undefined && !filter.anyOf.some((f) => matchesTarget(board, ownerPid, inst, f as unknown as ResolvedTargetFilter, selfInstanceId))) return false
    // カード名の部分一致（BS04獣使いドヴェルグ＝「鎧装獣」／ニーベルングリング＝「ジーク」）。
    // 名前は master データの静的な値のみを見る（名前の付与・変更を行う効果は未実装）。
    // 配列指定はいずれかの文字列を含めばよい（OR。BS08ダークパワー：「ダーク」/「ブラック」）
    if (filter.rarity !== undefined && !card(inst.cardId).rarity.split(",").some((r) => filter.rarity!.includes(r.trim()))) return false
    if (filter.nameIs !== undefined && !cardNameIs(inst, filter.nameIs)) return false
    if (filter.nameContains !== undefined) {
        const names = Array.isArray(filter.nameContains) ? filter.nameContains : [filter.nameContains]
        if (!names.some((n) => cardNameContains(inst, n))) return false
    }
    // カード名の部分一致の否定（BS31-094-2）。配列はいずれも含まない（nameContains の OR の否定）
    if (filter.nameNotContains !== undefined) {
        const names = Array.isArray(filter.nameNotContains) ? filter.nameNotContains : [filter.nameNotContains]
        if (names.some((n) => cardNameContains(inst, n))) return false
    }
    // 「[カード名]以外の」：完全一致の除外（BS20-X01 Lv2・BS20-054）
    if (filter.nameExcludes !== undefined && filter.nameExcludes.some((n) => cardNameIs(inst, n))) return false
    // 「アタックしている」（BS07桜の妖精オウカ）：現在のバトルのアタッカーだけ。バトル外では対象なし
    if (filter.attackingOnly && !isAttacking(board, inst.instanceId)) return false
    if (filter.unblockedOnly && (!isAttacking(board, inst.instanceId) || battleBlockerIds(board.battle).length > 0)) return false
    if (filter.heavyRested && !inst.heavyRested) return false
    if (filter.notHeavyRested && inst.heavyRested) return false
    if (filter.notAttacking && isAttacking(board, inst.instanceId)) return false
    if (filter.notBlocking && battleBlockerIds(board.battle).includes(inst.instanceId)) return false
    if (filter.blocking && !battleBlockerIds(board.battle).includes(inst.instanceId)) return false
    if (filter.notInBattle && (isAttacking(board, inst.instanceId) || battleBlockerIds(board.battle).includes(inst.instanceId))) return false
    if (filter.attackedThisTurn && !inst.attackedThisTurn) return false
    if (filter.underCardsMin !== undefined && (inst.underCards?.length ?? inst.underCount ?? 0) < filter.underCardsMin) return false
    if (filter.inBattle && !isAttacking(board, inst.instanceId) && !battleBlockerIds(board.battle).includes(inst.instanceId)) return false
    // 指定トリガーの誘発効果を静的に持つものだけ（BS08プテラディア捕獲部隊：『召喚時』効果持ち）
    if (filter.bunshin && inst.bunshinOf === undefined) return false
    // 『召喚時』が『アタック時』に変更されているスピリットは召喚時効果を持たない扱いで、
    // その効果は『アタック時』効果として数える（SD36-004。Q19758）
    const summonToAttack = (filter.hasTrigger !== undefined || filter.notHasTrigger !== undefined) && headingRewritesOn(board, ownerPid, inst).summonToAttack
    const hasTrigger = (trigger: TriggerEvent): boolean =>
        trigger === "onSummon" && summonToAttack
            ? false
            : instHasTriggerEffect(inst, trigger) || (trigger === "onAttack" && summonToAttack && instHasTriggerEffect(inst, "onSummon"))
    if (filter.hasTrigger !== undefined) {
        const list = Array.isArray(filter.hasTrigger) ? filter.hasTrigger : [filter.hasTrigger]
        if (!list.some(hasTrigger)) return false
    }
    if (filter.notHasTrigger !== undefined && hasTrigger(filter.notHasTrigger)) return false
    // self の実効BPより低い（同じBPは含まない）。self が場に無ければ対象なし（BS26-008）
    if (filter.lowerBpThanSelf) {
        const self = selfInstanceId === undefined ? undefined : findOnBoardWithPid(board, selfInstanceId)
        if (self === undefined || effectiveBp(board, ownerPid, inst) >= effectiveBp(board, self.pid, self.inst)) return false
    }
    // いまのバトルの相手側（アタッカーならブロッカー、ブロッカーならアタッカー）が絞り込みに合う（BS26-019）
    if (filter.battleOpponentMatches !== undefined) {
        const battle = board.battle
        // 【連刃】ではバトルの相手が2体いる。どれか1体が絞り込みに合えばよい
        const otherIds = !battle ? [] : battle.attackerInstanceId === inst.instanceId ? battleBlockerIds(battle) : battleBlockerIds(battle).includes(inst.instanceId) ? [battle.attackerInstanceId] : []
        const others = otherIds.flatMap((id) => { const f = findOnBoardWithPid(board, id); return f === undefined ? [] : [f] })
        if (!others.some((other) => matchesTarget(board, other.pid, other.inst, filter.battleOpponentMatches as unknown as ResolvedTargetFilter, selfInstanceId))) return false
    }
    // ソウルコアの置き先への参照は normalizeFilter が解決済みである前提。残っていたら対象なし
    if (filter.maxBpOfPaidDestination || filter.paidDestination || filter.maxBpOfInstance !== undefined) return false
    if (filter.instanceIn !== undefined && !filter.instanceIn.includes(inst.instanceId)) return false
    if (filter.instanceIds !== undefined && !filter.instanceIds.includes(inst.instanceId)) return false
    // highestCost／lowestCost（BS35-X06-3・BS38-059-1・BS43-060-1）：
    // 同じ陣営の有効候補（破壊/消滅待機を除く）の扱われているコスト（合体・増減・alsoCost 込み）の最大値・最小値と一致するか
    if (filter.highestCost || filter.lowestCost) {
        const { highestCost: _hc, lowestCost: _lc, ...baseFilter } = filter
        const pool = fieldCandidates(board.players[ownerPid], baseFilter).filter(
            (s) => !isTrashWaiting(s) && matchesTarget(board, ownerPid, s, baseFilter, selfInstanceId),
        )
        const edge = costEdge(pool, filter.highestCost === true)
        if (edge === undefined || !instAllCosts(inst).includes(edge)) return false
    }
    if (filter.highestCores || filter.lowestCores) {
        const { highestCores: _hco, lowestCores: _lco, ...baseFilter } = filter
        const pool = fieldCandidates(board.players[ownerPid], baseFilter).filter(
            (s) => !isTrashWaiting(s) && matchesTarget(board, ownerPid, s, baseFilter, selfInstanceId),
        )
        if (pool.length === 0) return false
        const edgeCores = filter.highestCores ? Math.max(...pool.map((s) => s.cores)) : Math.min(...pool.map((s) => s.cores))
        if (inst.cores !== edgeCores) return false
    }
    return true
}

function resolveBpBound(board: Board, bound: number | "selfBp", selfInstanceId: string | undefined): number | undefined {
    if (typeof bound === "number") return bound
    if (bound !== "selfBp" || selfInstanceId === undefined) return undefined
    const self = findOnBoardWithPid(board, selfInstanceId)
    return self === undefined ? undefined : effectiveBp(board, self.pid, self.inst)
}

// 場の個体と持ち主を同時に引く（self 相対の比較で、self 側の持ち主のBPが要る軸のため）
function findOnBoardWithPid(board: Board, instanceId: string): { pid: PlayerId; inst: CardInstance } | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = board.players[pid].field
        const inst = [...f.spirits, ...nexusInstances(board.players[pid]), ...f.combinedBraves, ...f.ultimates].find((x) => x.instanceId === instanceId)
        if (inst) return { pid, inst }
    }
    return undefined
}

function findOnBoardWithOwner(board: Board, instanceId: string): { pid: PlayerId; inst: CardInstance } | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = board.players[pid].field
        const hit = [...f.spirits, ...nexusInstances(board.players[pid]), ...f.combinedBraves].find((x) => x.instanceId === instanceId)
        if (hit) return { pid, inst: hit }
    }
    return undefined
}

function findOnBoard(board: Board, instanceId: string): CardInstance | undefined {
    return findOnBoardWithOwner(board, instanceId)?.inst
}

// 合体中ブレイヴが基準のときはホストを「このスピリット」として扱う（Q20941・Q20943）
function resolveSelfOnBoard(board: Board, selfInstanceId: string | undefined): { pid: PlayerId; inst: CardInstance } | undefined {
    if (selfInstanceId === undefined) return undefined
    const hit = findOnBoardWithOwner(board, selfInstanceId)
    if (hit === undefined) return undefined
    return { pid: hit.pid, inst: selfHostOf(board.players[hit.pid], hit.inst) }
}

// maxCostAsSelf の上限（self の合計コスト＋plus）。normalizeFilter・resolveSelfRelative・filter.ts の3か所が読む
export function maxCostAsSelfLimit(self: CardInstance, v: true | { plus: number }): number {
    return Math.max(...instAllCosts(self)) + (typeof v === "object" ? v.plus : 0)
}

// self 相対の軸を、ActionCtx なしで self の個体から数値の軸へ解決する（block.ts／GameEngine 用。クライアントも通る）。
// コストは normalizeFilter（印刷コスト1個）と違い、付与コスト込みの総当たり：「どれかのコスト同士が条件を満たせば一致」
// （shared/block.ts の旧 costAtMostAttacker・GameEngine の旧 noRestWhenBlockingCost と同じ見方）
export function resolveSelfRelative(filter: ResolvedTargetFilter, self: CardInstance, board?: Board): ResolvedTargetFilter {
    const { maxCostAsSelf, maxCostAsSelfIgnoringBraves, sameCostAsSelf, costNotSameAsSelf, maxLevelAsSelf, sameHeavyArmorColorAs, ...rest } = filter
    const out: ResolvedTargetFilter = rest
    if (maxCostAsSelf) out.cost = { ...out.cost, max: maxCostAsSelfLimit(self, maxCostAsSelf) }
    if (maxCostAsSelfIgnoringBraves) out.costIgnoringBraves = { max: Math.max(...instAllCosts(self)) }
    if (sameCostAsSelf) out.cost = { ...out.cost, in: instAllCosts(self) }
    if (costNotSameAsSelf) out.cost = { ...out.cost, notIn: [...(out.cost?.notIn ?? []), ...instAllCosts(self)] }
    if (maxLevelAsSelf) out.level = Array.from({ length: currentLevel(self).level }, (_, i) => i + 1)
    if (sameHeavyArmorColorAs) out.colorAny = heavyArmorColorsOf(self, board)
    return out
}

// 末尾の［2］/[2] 等を除いたゲーム中の同名正規化カード名（Q14407・Q14420）
export function canonicalCardName(name: string): string {
    return name.replace(/\s*[［\[]\d+[］\]]$/, "")
}

// 場の個体の基本カード名（nameAsGrant の replace:true による置換が掛かっていればそちらを返す。F45-7・BS45-014 Lv2）
export function instPrimaryName(inst: CardInstance): string {
    return inst.nameReplacedContinuous ?? card(inst.cardId).name
}

// カード名に指定文字列を含むか。「カード名に『◯◯』と入っているスピリット」の共通判定。
// namesAsContinuous（「カード名に◯◯が入っているものとして扱う」の継続付与。
// refreshLevelAsOverrides が都度再構築する）も含めて判定する
export function cardNameContains(inst: CardInstance, text: string): boolean {
    if (instPrimaryName(inst).includes(text)) return true
    return (inst.namesAsContinuous ?? []).some((n) => n.includes(text))
}

// カード名の完全一致（部分一致しない）。「〜として扱う」名も一致とみなす
export function cardNameIs(inst: CardInstance, name: string): boolean {
    return instPrimaryName(inst) === name || (inst.namesAsContinuous ?? []).includes(name)
}

// トラッシュ（インスタンスを持たない、cardIdだけのゾーン）のカード名照合。cardNameContainsのトラッシュ版。
// kind:"trashNameAs"（トラッシュにある間だけ別名としても扱う。BS10-056蒼天大聖モンゴクウ）を持つカードは
// その名前でも一致する。トラッシュのカード名を照合する呼び出し側はすべてこれを通すこと
// （直接 getCard(cardId).name.includes(...) を書くと trashNameAs が無言ですり抜ける）
export function trashCardNameMatches(cardId: string, needle: string, board?: Board, exact?: boolean, pid?: PlayerId): boolean {
    const c = card(cardId)
    if (exact ? c.name === needle : c.name.includes(needle)) return true
    if (board !== undefined) {
        // C13B-14（CB13-079）：プレイヤー対象の期間つき名前付与（トラッシュのカードすべてが対象）
        for (const rec of board.timedEffects) {
            if (rec.target.kind !== "player") continue
            if (pid !== undefined && rec.target.pid !== pid) continue
            for (const item of rec.content) {
                if (item.type !== "nameContainsAs" || !item.zones.includes("trash")) continue
                if (!cardHasFamily(board, rec.target.pid, c, item.family)) continue
                if (exact ? item.nameContains === needle : item.nameContains.includes(needle)) return true
            }
        }
    }
    if (board !== undefined && trashCardEffectsDisabled(board, cardId)) return false
    const found = c.effects.find((e) => e.kind === "trashNameAs" && (exact ? e.name === needle : e.name.includes(needle)))
    if (found) noteCoverage(found, "trashNameAs")
    if (found !== undefined) return true
    // C13A-1（CB13-004(A)・Q14104）：カード状態のときだけ別名扱いする常時効果（トラッシュもカード状態）
    const cardStateName = c.effects.find((e) => e.kind === "cardStateNameAs" && (exact ? e.name === needle : e.name.includes(needle)))
    if (cardStateName) noteCoverage(cardStateName, "cardStateNameAs")
    if (cardStateName !== undefined) return true
    // F32（BSC19-014-1）：このスピリット/スピリットカード自身の名前扱いはトラッシュでも効く。
    const selfName = c.effects.find((e) => e.kind === "nameAsGrant" && e.target === "self" && e.selfInZones === true && (exact ? e.nameIncludes === needle : e.nameIncludes.includes(needle)))
    if (selfName) noteCoverage(selfName, "nameAsGrant")
    return selfName !== undefined
}

// コスト範囲の判定（TargetFilter.cost）。
// 従来 EffectModules 側にあった matchesCostFilter をここへ移し、matchesTarget から使う
export function matchesCostFilter(cost: number, costFilter?: { max?: number; min?: number; in?: number[] }): boolean {
    if (!costFilter) return true
    if (costFilter.in !== undefined && !costFilter.in.includes(cost)) return false
    if (costFilter.max !== undefined && cost > costFilter.max) return false
    if (costFilter.min !== undefined && cost < costFilter.min) return false
    return true
}

// フィールド上のインスタンスに対するコスト範囲の判定。実コストに加えて
// **「このターンの間、コストNとしても扱う」（tempAlsoCosts。道化師クラン）も見る**。
// 場のスピリットを絞る costFilter は必ずこちらを通すこと（instHasCost が単一コスト用なのと同じ理由）。
// 静的コストだけで判定すると、クラン下のリフレクションアーマー（コスト2のスピリットに装甲）が
// 無言で対象を取り落とす
export function instMatchesCostFilter(
    inst: CardInstance,
    costFilter?: { max?: number; min?: number; in?: number[] },
): boolean {
    if (!costFilter) return true
    // 実コストは instBaseCost 経由で見る（asSpiritThisTurn の置き換えと instCostDelta の増減を含む）
    if (matchesCostFilter(instBaseCost(inst), costFilter)) return true
    if (inst.tempAlsoCosts.some((c) => matchesCostFilter(c, costFilter))) return true
    const hit = (inst.alsoCostsContinuous ?? []).some((c) => matchesCostFilter(c, costFilter))
    if (hit) noteGrantedFrom(inst, "alsoCostGrant")
    return hit
}

// 「フィールドのコア」を取る効果で、スピリット・アルティメットを照らすときの絞り込み。kinds の省略は「スピリットだけ」だが、
// from:"field" はアルティメットのコアも含む（Q493）。ネクサスの判定は kinds の有無を見るので、元の filter のまま使う
export function battlerFilterForCores(from: readonly string[], filter: ResolvedTargetFilter): ResolvedTargetFilter {
    return from.includes("field") && filter.kinds === undefined ? { ...filter, kinds: ["spirit", "ultimate"] } : filter
}
