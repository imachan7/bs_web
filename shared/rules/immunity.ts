// 免疫付与（kind:"immunityGrant"）の読み取り（constraints.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { allBraveHosts } from "./sagaBrave"
import { nexusInstances } from "./grandwalker"
import { noteCoverage } from "../coverage"
import type { CardInstance, CardType, Keyword, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { hostsForWhileCombined } from "./imajin"
import { matchesFamilyFilter, spiritHasKeyword } from "./keywordState"
import { instAllCosts, instKind, battlers, currentLevel, effectSources, instHasColor, instIsCombined, instIsVanilla } from "./level"
import { entryActive } from "./effectStop"
import { immunityGrantConditionMet } from "./immunityCondition"
import { cardNameContains, matchesTarget } from "./targetFilter"
import { timedContentsOn, timedPlayerRules, timedRecordsOn } from "./constraints"
import { pierces, type Pierce } from "./pierce"

// ⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
// 効果が届くかを判定したい箇所は resistanceAgainst（サーバー）か boardResistanceAgainst を通すこと。
export function hasMagicImmunity(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    pierce?: Pierce,
): boolean {
    return hasImmunityAgainst(board, ownerPid, inst, "magic", undefined, undefined, undefined, undefined, undefined, undefined, pierce)
}

// B35-7（BSC35-038）：持ち主のスピリットすべての「相手の効果でフィールドから手札/デッキに
// 戻らない」継続効果が無効化されているか。対象はスピリットだけ（アルティメットは対象外）。
// すでに発揮している期間つき分（effectUnbounceable）は止めない（Q26220）ので、ここでは見ない。
// 無効化の後に発揮した期間つき分は、付ける時点で外す（recordTimed）
export function ownBounceImmunityNegated(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    return instKind(inst) === "spirit" && ownBounceImmunityNegatedForPid(board, ownerPid)
}

// 個体が決まっていない「すべて」形の期間つき記録を付ける時点の判定（対象はスピリットに限る前提で呼ぶ）
export function ownBounceImmunityNegatedForPid(board: Board, ownerPid: PlayerId): boolean {
    return timedPlayerRules(board, ownerPid).some((r) => r.type === "negateOwnBounceImmunityForPid")
}

// 発生源の持ち主の familyFilter/colorFilter 一致スピリットは、相手の効果によるバウンス
// （returnToHand/returnToHand{all}）を受けない（kind:"immunityGrant" against:"bounce"。BS06恐竜姫ジュラ）。
// 呼び出し側（bounce.tsのバウンスガード）は自分自身の効果には適用しない（対象の持ち主==効果の持ち主なら呼ばない）
// ⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
// 効果が届くかを判定したい箇所は resistanceAgainst（サーバー）か boardResistanceAgainst を通すこと。
export function hasBounceImmunity(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceType?: CardType,
    // "deck"＝デッキの上/下へ戻す効果への問い合わせ。toDeck 無しの耐性（手札限定）はここで弾かれる
    to?: "hand" | "deck",
): boolean {
    if (ownBounceImmunityNegated(board, ownerPid, inst)) return false
    return hasImmunityAgainst(board, ownerPid, inst, "bounce", sourceType, to)
}

// globalConstraint cantBounce。発生源の持ち主基準の phase/turn を見るので hasGlobalConstraint ではなく専用に走査する
export function cantBounceActive(
    board: Board,
    ownerPid: PlayerId,
    target: CardInstance,
    to: "hand" | "deck",
    byEffect: boolean,
    actorPid?: PlayerId,
): boolean {
    // B35-7：無効化されている間は持ち主側の発生源の分だけ飛ばす（相手側の発生源の分は残る）
    const negated = ownBounceImmunityNegated(board, ownerPid, target)
    const isCombinedBrave = board.players[ownerPid].field.combinedBraves.some((b) => b.instanceId === target.instanceId)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (negated && pid === ownerPid) continue
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "cantBounce") continue
                const c = effect.constraint
                if (c.side === "own" && pid !== ownerPid) continue
                // 自分のカードだけを守る指定（CB16-015）のときだけ、ブレイヴを含むかを見る。既存の「戻らない」は合体中のブレイヴにも働く（BS39-RV015）
                if (c.side === "own" && isCombinedBrave && c.includeBrave !== true) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                if (c.by === "effect" && !byEffect) continue
                if (c.by === "opponentEffect" && (!byEffect || actorPid === undefined || actorPid === ownerPid)) continue
                if (!(c.to ?? ["hand"]).includes(to)) continue
                if (c.target && !matchesTarget(board, ownerPid, target, c.target)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// 発生源のコスト一覧（場の個体は合体ブレイヴ込みの実効コスト、場外はカード印刷コスト。CB08-059・Q1214〜Q1218）
export function resolveSourceCosts(
    board: Board,
    sourceCost: number | undefined,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
): number[] | undefined {
    if (sourceCost !== undefined) return [sourceCost]
    if (sourceInstanceId !== undefined) {
        for (const p of [board.players.p1, board.players.p2]) {
            const onField = [...battlers(p), ...nexusInstances(p)].find((s) => s.instanceId === sourceInstanceId)
            if (onField) return instAllCosts(onField)
            const brave = p.field.combinedBraves.find((b) => b.instanceId === sourceInstanceId)
            if (brave) {
                const host = allBraveHosts(p).find((h) => h.braveRefs?.some((r) => r.instanceId === sourceInstanceId))
                return instAllCosts(host ?? brave)
            }
        }
    }
    if (sourceCardId !== undefined) return [card(sourceCardId).cost]
    return undefined
}

// 発生源の本来のコスト（印刷コスト）。【VPS装甲】用（Q1404〜Q1408）。
// 場のスピリット／ネクサスはコスト増減や合体ブレイヴのコスト加算を見ずカード本来のコストを返す。
// 合体中のブレイヴは『このブレイヴの召喚時』等（sourceType:"brave"）ならブレイヴ本来のコスト（Q1406）、
// 【合体中】効果（sourceType:"spirit" 等）なら合体先ホスト本来のコスト（Q1407）。
// 場外の【アクセル】（Q1405）・ミラージュ（Q1408）・マジック・バーストは sourceCardId の印刷コスト
export function resolveSourceOriginalCosts(
    board: Board,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
    sourceType: CardType | undefined,
): number[] | undefined {
    if (sourceInstanceId !== undefined) {
        for (const p of [board.players.p1, board.players.p2]) {
            const onField = [...battlers(p), ...nexusInstances(p)].find((s) => s.instanceId === sourceInstanceId)
            if (onField) return [card(onField.cardId).cost]
            const brave = p.field.combinedBraves.find((b) => b.instanceId === sourceInstanceId)
            if (brave) {
                if (sourceType === "brave") return [card(brave.cardId).cost]
                const host = allBraveHosts(p).find((h) => h.braveRefs?.some((r) => r.instanceId === sourceInstanceId))
                return [card((host ?? brave).cardId).cost]
            }
        }
    }
    if (sourceCardId !== undefined) return [card(sourceCardId).cost]
    return undefined
}

// 発生源のスピリットの現在Lv。【TP装甲】用（Q1362〜Q1364）。
// スピリットの効果（sourceType === "spirit"）だけ対象で、ブレイヴの召喚時効果等（Q1363）や場外のスピリット効果は undefined。
// 合体中ブレイヴがホストの【合体中】効果を発揮するときは、合体先スピリットの現在Lvを返す
export function resolveSourceSpiritLevel(
    board: Board,
    sourceInstanceId: string | undefined,
    sourceType: CardType | undefined,
): number | undefined {
    if (sourceType !== "spirit" || sourceInstanceId === undefined) return undefined
    for (const p of [board.players.p1, board.players.p2]) {
        const sp = p.field.spirits.find((s) => s.instanceId === sourceInstanceId)
        if (sp) return currentLevel(sp).level
        const brave = p.field.combinedBraves.find((b) => b.instanceId === sourceInstanceId)
        if (brave) {
            const host = p.field.spirits.find((h) => h.braveRefs?.some((r) => r.instanceId === sourceInstanceId))
            if (host) return currentLevel(host).level
        }
    }
    return undefined
}

// actorPid＝破壊する効果の持ち主（by:"opponent" は相手の効果だけ、by:"any" は自分の効果も防ぐ。F17）。
// opts.battleOnly＝バトルのBP比較の問い合わせで、alsoBattle の免疫だけが防ぐ（F47-34）
export function hasDestroyImmunity(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    sourceType: CardType | undefined,
    actorPid: PlayerId,
    opts?: { battleOnly?: true; sourceCost?: number; sourceInstanceId?: string; sourceCardId?: string; pierce?: Pierce },
): boolean {
    return hasImmunityAgainst(
        board,
        ownerPid,
        inst,
        "destroy",
        sourceType,
        undefined,
        actorPid,
        opts?.battleOnly,
        resolveSourceCosts(board, opts?.sourceCost, opts?.sourceInstanceId, opts?.sourceCardId),
        undefined,
        opts?.pierce,
    )
}

// 期間つき「効果で破壊されない」（TimedContent effectIndestructible。BS41-067）。
// by:"opponent" は相手の効果だけ、by:"any" は自分の効果も防ぐ。actor 不明は守らない側に倒す
export function hasTimedEffectDestroyImmunity(board: Board, ownerPid: PlayerId, inst: CardInstance, actorPid: PlayerId | undefined, pierce?: Pierce): boolean {
    return timedRecordsOn(board, inst).some(
        (r) =>
            !pierces(pierce, null, r.sourceType) &&
            r.content.some((c) => c.type === "effectIndestructible" && (c.by === "any" || (actorPid !== undefined && actorPid !== ownerPid))),
    )
}

// 期間つき「効果で手札/デッキに戻らない」（TimedContent effectUnbounceable。FCB07-11・CB07-050）。
export function hasTimedEffectBounceImmunity(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    to: "hand" | "deck",
    actorPid: PlayerId | undefined,
): boolean {
    return timedContentsOn(board, inst).some(
        (c) => c.type === "effectUnbounceable" && c.to.includes(to) && (c.by === "any" || (actorPid !== undefined && actorPid !== ownerPid)),
    )
}

// 指定キーワード（【ソロパート】/【デュエットパート】等）の immunityGrant を今受けているか（B35-5・BSC35-035）。
// 個体に印は書かず、与え側の immunityGrant が今その個体に掛かっているかで見る（与え側の[ソウルコア]が
// 無くなれば condition が外れて受けていない扱いになる）。against の種類は問わない
export function receivingKeywordImmunity(board: Board, ownerPid: PlayerId, inst: CardInstance, keywords: Keyword[]): boolean {
    return hasImmunityAgainst(board, ownerPid, inst, undefined, undefined, undefined, undefined, undefined, undefined, keywords)
}

// hasMagicImmunity / hasBounceImmunity / hasDestroyImmunity 共通の判定本体（kind:"immunityGrant" の against で分岐）。
// against が undefined のときは receivingKeywordImmunity 用に keywords の一致で見る
function hasImmunityAgainst(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    against: "magic" | "bounce" | "destroy" | undefined,
    sourceType?: CardType,
    to?: "hand" | "deck",
    actorPid?: PlayerId,
    battleOnly?: true,
    sourceCosts?: number[],
    keywords?: Keyword[],
    pierce?: Pierce,
): boolean {
    const player = board.players[ownerPid]
    // 合体中のブレイヴも発生源に含める（whileCombined でないエントリは entryActive の
    // combinedBraveEntryOk が落とすため、既存の免疫付与が合体後に効き始めることはない）
    const sources = [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player), ...player.field.magics]
    for (const source of sources) {
        if (pierces(pierce, null, card(source.cardId).type)) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "immunityGrant") continue
            if (against !== undefined && effect.against !== against) continue
            if (keywords !== undefined && (effect.keyword === undefined || !keywords.includes(effect.keyword))) continue
            if (effect.against === "destroy" && effect.by === "opponent" && actorPid === ownerPid) continue
            if (battleOnly === true && !(effect.against === "destroy" && effect.alsoBattle === true)) continue
            if (effect.against === "destroy" && effect.sourceMaxCost !== undefined) {
                if (sourceCosts === undefined || !sourceCosts.some((c) => c <= effect.sourceMaxCost!)) continue
            }
            if (to === "deck" && effect.toDeck !== true) continue
            if (effect.sourceTypes !== undefined && sourceType !== undefined && !effect.sourceTypes.includes(sourceType)) continue
            if (!entryActive(board, ownerPid, source, effect, sourceLevel)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && ownerPid === board.turnPlayer) continue
            }
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            // target:"self"＝**発生源自身だけ**（「このスピリットは〜受けない」。SD01-005 タルタルガー）。
            // whileCombined のブレイヴでは「このスピリット/アルティメット」＝合体先ホストに寄せる（BS30-055-3）
            if (effect.target === "self") {
                const selfTargets = effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                    ? hostsForWhileCombined(player, source, effect.whileCombined)
                    : [source]
                if (!selfTargets.some((t) => t.instanceId === inst.instanceId)) continue
            }
            if (effect.target === "ownAll" && !(effect.kinds ?? ["spirit"]).includes(instKind(inst) === "ultimate" ? "ultimate" : "spirit")) continue
            // familyFilter一致（配列＝OR。matchesFamilyFilterで判定） ‖ includeSelf指定時は発生源自身も対象
            // （BS05白亜の竜使いアルブス：自身は対象系統を持たないが対象に含む）
            if (effect.familyFilter !== undefined) {
                const familyOk = matchesFamilyFilter(board, ownerPid, inst, effect.familyFilter)
                const selfOk = effect.includeSelf === true && inst.instanceId === source.instanceId
                if (!familyOk && !selfOk) continue
            }
            if (effect.colorFilter && ![effect.colorFilter].flat().some((c) => instHasColor(inst, c))) continue
            // keywordFilter（BS09-055転生の谷Lv2＝【転召】持ち）
            if (effect.keywordFilter && !spiritHasKeyword(board, ownerPid, inst, effect.keywordFilter)) continue
            // combinedFilter（BS10-079そびえる机山群Lv2＝合体スピリットのみ）
            if (effect.combinedFilter === true && !instIsCombined(inst)) continue
            if (effect.filter !== undefined && !matchesTarget(board, ownerPid, inst, effect.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
            // vanillaFilter（BS12-071未完成の古代戦艦：帆＝効果の記述を持たないスピリットのみ）
            if (effect.vanillaFilter === true && !instIsVanilla(inst)) continue
            const selfIncluded = effect.includeSelf === true && inst.instanceId === source.instanceId
            if (effect.nameIncludes !== undefined && !effect.nameIncludes.some((n) => cardNameContains(inst, n)) && !selfIncluded) continue
            if (effect.condition && !immunityGrantConditionMet(board, ownerPid, source, effect.condition)) continue
            noteCoverage(effect, "immunityGrant")
            return true
        }
    }
    return false
}
