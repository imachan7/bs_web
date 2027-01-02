// 覚醒・起動能力・指定アタック・維持コア・フラッシュのロック・代替召喚（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { grandwalkerAbilities, grandwalkerSkillBlockedFor, grandwalkerTenshinBlockedFor, grandwalkerSkillCost, grandwalkerSkillPayableCores, grandwalkerTakeableCores, matchingGrandwalkers, nexusInstances, nexusKindRules, printedSkillCount, printedSkillDiscount } from "./grandwalker"
import { handIgnoresBan } from "./handImmunity"
import { isWaiting } from "./waiting"
import { coreIntakeRefused } from "./coreIntake"
import { isOnlyColor, battlers } from "./level"
import { sagaOnceHost } from "./sagaBrave"
import { combatants, containsTenshinAction } from "./tenshin"
import { activatedConditionsDenial } from "./activatedCondition"
import { canSwapWithFieldSpirit, swapWithHandCheck } from "./handSwap"
import { grantedZoneNames, matchesPick } from "./cardPick"
import { cardSelfCantReturnOrSwap } from "./cardSelfImmunity"
import { KEYWORD_REGISTRY } from "../keywords"
import { noteCoverage } from "../coverage"
import { attackingIds } from "./battleSides"
import { freeSummonPreludeSetCost } from "./summonPrelude"

import type {
    ConstraintDef,
    EffectAction,
    EffectDef,
    CardData,
    CardInstance,
    CardType,
    Color,
    FamilyFilter,
    IfCond,
    LevelDef,
    PlayerId,
    ResolvedTargetFilter,
} from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { effectiveCost } from "../cost"
import { braveCombineCandidates, combineOwnBraveCandidates } from "../summon"
import { summonVoidToll, voidTollPayable } from "./summonToll"
import { summonMinCores } from "./summonLevelCost"
import { uTriggerDestroyBpBonusOn, activeConstraints, activeConstraintsWithSource, cantCombineWithBrave, canDiscardHand, canExhaustNexus, cantBounceActive, costExhaustLocked, handCardBanned, soulCoreToTrashBlocked, hasGlobalConstraint, zoneSpiritEffectsDisabled, mustBeAttackTargetIds, timedFlashLocked, timedKeywords, timedPlayerRules } from "./constraints"
import { flashUseDenial } from "./flashUse"
import { cardFamilies, cardHasFamily, hasContinuousKeywordGrant, matchesFamilyFilter, spiritHasKeyword } from "./keywordState"
import type { Pierce } from "./pierce"
import { fieldCandidates, matchesTarget } from "./targetFilter"
import { destroyBpIgnoresSuperArmor, destroyBpThresholdBonusFor, destroyCostThresholdBonusFor } from "./targetCandidates"
import { instanceSymbolCount } from "./symbols"
import { boardResistanceAgainst, type EffectAttempt } from "./resistance"
import { effectActiveOnBoard, entryActive } from "./effectStop"
import { attackInsteadDenial } from "./onstage"
import { kourinOriginFlashMagicCandidates } from "./kourinOriginMagic"
import { costPayPlan, normalCoresOn } from "./coreGate"
import { effectCostDiscountNexusShared, judgePayShared, moveCardCandidatesShared, type PayJudgeContext } from "./payResolve"
import { summonFromHandFreeCandidateMatches, summonZoneCards, summonZones } from "./summonGate"
import { bravesOf, lentSpiritsOf, cardHasColor, cardMatchesSummonPick, currentLevel, effectActiveAtLevel, effectActiveOn, effectSources, hasKeyword, instColors, instEffectsSuppressed, instHasColor, isTrashCardProtected, keywordMatches, matchesBraveCondition } from "./level"

// ---- 覚醒・起動能力・指定アタック（UIハイライトとサーバー検証で共有する判定） ----

// 【覚醒】を現在レベルで持っているか。
// 静的キーワードは **effects の levels を尊重する**（「Lv2・Lv3【覚醒】」を Lv1 で使えないようにする）。
// 一時付与（スピリットリンク）・継続付与（ディラノス）はレベル指定を持たないためそのまま有効。
// なお spiritHasKeyword の静的分岐はレベルを見ないため、レベルを尊重したい呼び出しはこちらを使う
// 【神速】召喚のコスト支払いに使える、持ち主のフィールドのインスタンス集合。
//
// **基礎ルール: 神速召喚の支払いはリザーブからのみ**（通常召喚と違い、フィールドのコアは使えない）。
// kind:"sokuPaySourceGrant" が有効な発生源があるぶんだけ、フィールドからの支払いが許可される
// （BS04旋風渦巻く渓谷Lv2＝自分のフィールドすべて／BS04甲殻戦士ロングホーンLv2-3＝ロングホーン上のみ）。
// サーバー validateSummon とクライアントの支払いUIが共用する
export function sokuPayableInstanceIds(
    board: Board,
    pid: PlayerId,
    mode: "soku" | "shinsokuName",
): Set<string> {
    const allowed = new Set<string>()
    for (const source of effectSources(board, pid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "sokuPaySourceGrant") continue
            const match = effect.match
            switch (match) {
                case "soku":
                    if (mode !== "soku") continue
                    break
                case "shinsokuName":
                    break
                default: {
                    const exhaustive: never = match
                    throw new Error(`sokuPayableInstanceIds: 想定外の match: ${String(exhaustive)}`)
                }
            }
            if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            noteCoverage(effect, "sokuPaySourceGrant")
            if (effect.scope === "self") {
                allowed.add(source.instanceId)
                continue
            }
            const player = board.players[pid]
            for (const inst of [...battlers(player), ...player.field.nexuses]) {
                allowed.add(inst.instanceId)
            }
        }
    }
    return allowed
}

// kind:"payAssistByExhaust" を持つ、pidの自分フィールド（スピリット・ネクサス）の回復状態の発生源。
// summoning＝いま召喚しようとしているカードの cardId と、それが【神速】召喚かどうか。
// スピリットカードの召喚だけが対象（ブレイヴ・ネクサス・マジックは対象外）。
// サーバー validateSummon/doSummon とクライアントの支払いUIが共用する
export function payAssistCandidates(
    board: Board,
    pid: PlayerId,
    summoning: { cardId: string; flash: boolean },
): { instanceId: string; discount: number; oncePerTurn: boolean; onceScope?: "name"; effectId?: string; byRule?: true; exactPerCost?: true; byGrant?: true; grantMaxCount?: number; grantEffect?: { cardId: string; effectId: string } }[] {
    const result: { instanceId: string; discount: number; oncePerTurn: boolean; onceScope?: "name"; effectId?: string; byRule?: true; exactPerCost?: true; byGrant?: true; grantMaxCount?: number; grantEffect?: { cardId: string; effectId: string } }[] = []
    const player = board.players[pid]
    const summoned = card(summoning.cardId)
    const nexusExhaustable = canExhaustNexus(board, pid)
    // 効果のコストとしての疲労も止める（BS23-071。Q22553）。ネクサスの疲労は対象外
    const spiritsLocked = hasGlobalConstraint(board, "noExhaustByEffect")
    // summonPayByNexusExhaustForPid（BS23-084）：スピリット/ブレイヴの召喚で、回復状態のネクサスを1つ1コストとして疲労させられる
    if (nexusExhaustable && (summoned.type === "spirit" || summoned.type === "brave") && timedPlayerRules(board, pid).some((r) => r.type === "summonPayByNexusExhaustForPid")) {
        for (const nx of player.field.nexuses) if (!nx.isRested && !isWaiting(nx)) result.push({ instanceId: nx.instanceId, discount: 1, oncePerTurn: false, byRule: true, exactPerCost: true })
    }
    // kind:"summonPayByNexusExhaustGrant"（BS32-047-1）：発生源の継続効果で、特定カードの召喚時に回復状態の自分のネクサスを好きなだけ疲労させて1つにつき costPerNexus コストを支払った扱い。
    // 複数の発生源があっても同じネクサスは1回だけ候補に出す。BS23-084 の使い切りルールと重なる場合は継続効果側を優先し、使い切り枠を無駄に消費しない
    if (nexusExhaustable) {
        let grantCost: number | undefined
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "summonPayByNexusExhaustGrant") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.phaseTurn && (effect.phaseTurn.phase !== board.phase || (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) || (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer))) continue
                if (!cardMatchesSummonPick(summoned, effect.pick, board, pid)) continue
                grantCost = Math.max(grantCost ?? 0, effect.costPerNexus)
            }
        }
        if (grantCost !== undefined) {
            for (const nx of player.field.nexuses) {
                if (nx.isRested || isWaiting(nx)) continue
                const at = result.findIndex((r) => r.instanceId === nx.instanceId)
                if (at !== -1) result.splice(at, 1)
                result.push({ instanceId: nx.instanceId, discount: grantCost, oncePerTurn: false, exactPerCost: true, byGrant: true })
            }
        }
    }
    // F46-24（BS46-079）：発生源が場にありレベル有効の間、pick に合うカード（アルティメット含む）を召喚するとき、
    // 自分の回復状態のスピリット/アルティメット1体を疲労させて cost まで肩代わりできる（発生源1体につき1体まで）
    {
        let grantCount = 0
        let grantDiscount = 0
        let grantEffect: { cardId: string; effectId: string } | undefined
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "payAssistByExhaust" || effect.exhaustTarget !== "ownSpiritOrUltimate") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                if (!cardMatchesSummonPick(summoned, effect.pick, board, pid)) continue
                grantCount++
                if (effect.cost > grantDiscount) grantDiscount = effect.cost
                grantEffect ??= { cardId: source.cardId, effectId: effect.id }
            }
        }
        if (grantCount > 0 && grantEffect !== undefined) {
            for (const inst of [...player.field.spirits, ...player.field.ultimates]) {
                if (inst.isRested || isWaiting(inst)) continue
                if (spiritsLocked && player.field.spirits.includes(inst)) continue
                if (result.some((r) => r.instanceId === inst.instanceId)) continue
                result.push({ instanceId: inst.instanceId, discount: grantDiscount, oncePerTurn: false, grantMaxCount: grantCount, grantEffect })
            }
        }
    }
    if (summoned.type !== "spirit") return result
    const used = player.payAssistUsedThisTurn ?? []
    for (const inst of [...player.field.spirits, ...nexusInstances(player)]) {
        const isNexus = player.field.nexuses.includes(inst)
        if (inst.isRested || (spiritsLocked && player.field.spirits.includes(inst)) || (!nexusExhaustable && isNexus)) continue
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "payAssistByExhaust") continue
            if (effect.exhaustTarget !== undefined) continue
            if (effect.via === "magic") continue // マジック使用時専用（BS19-054）。召喚の肩代わりには使えない
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if ((effect.via ?? "shinsoku") === "shinsoku" && !summoning.flash) continue
            if (effect.minBaseCost !== undefined && summoned.cost < effect.minBaseCost) continue
            if (effect.summonedFamily !== undefined && !cardHasFamily(board, pid, summoned, effect.summonedFamily)) continue
            if (effect.summonedNameIncludes !== undefined) {
                const names = Array.isArray(effect.summonedNameIncludes) ? effect.summonedNameIncludes : [effect.summonedNameIncludes]
                if (!names.some((n) => summoned.name.includes(n) || grantedZoneNames(board, pid, summoned.cardId).some((g) => g.includes(n)))) continue
            }
            if (effect.oncePerTurn) {
                const usedOnce =
                    effect.onceScope === "name"
                        ? player.onceByNameUsed?.[card(inst.cardId).name + effect.id.slice(effect.id.lastIndexOf("-e"))] === board.turn
                        : used.includes(inst.instanceId)
                if (usedOnce) continue
            }
            // 同じネクサスが両方で候補になるときは、固有の肩代わり（payAssistByExhaust）を優先する
            const at = result.findIndex((r) => r.instanceId === inst.instanceId)
            if (at !== -1) result.splice(at, 1)
            result.push({
                instanceId: inst.instanceId,
                discount: effect.cost,
                oncePerTurn: effect.oncePerTurn === true,
                ...(effect.onceScope ? { onceScope: effect.onceScope, effectId: effect.id } : {}),
            })
            break
        }
    }
    return result
}

// kind:"payAssistByExhaust" via:"magic"（BS19-054）：持ち主がマジックカードを使用するときに
// 疲労させることで使用コストの一部を肩代わりできる発生源。サーバー doCastMagic が使う。
// 「疲労させることで」は任意だが、常に使う（コアを温存したくなる場面はこの弾に無い）簡略化
export function magicPayAssistCandidates(
    board: Board,
    pid: PlayerId,
): { instanceId: string; discount: number; oncePerTurn: boolean; onceScope?: "name"; effectId?: string }[] {
    const result: { instanceId: string; discount: number; oncePerTurn: boolean; onceScope?: "name"; effectId?: string }[] = []
    const player = board.players[pid]
    const used = player.payAssistUsedThisTurn ?? []
    // 効果のコストとしての疲労も止める（BS23-071。Q22553）。ネクサスの疲労は対象外
    const spiritsLocked = hasGlobalConstraint(board, "noExhaustByEffect")
    for (const inst of [...player.field.spirits, ...nexusInstances(player)]) {
        if (inst.isRested || (spiritsLocked && player.field.spirits.includes(inst))) continue
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "payAssistByExhaust" || effect.via !== "magic") continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.oncePerTurn) {
                const usedOnce =
                    effect.onceScope === "name"
                        ? player.onceByNameUsed?.[card(inst.cardId).name + effect.id.slice(effect.id.lastIndexOf("-e"))] === board.turn
                        : used.includes(inst.instanceId)
                if (usedOnce) continue
            }
            result.push({
                instanceId: inst.instanceId,
                discount: effect.cost,
                oncePerTurn: effect.oncePerTurn === true,
                ...(effect.onceScope ? { onceScope: effect.onceScope, effectId: effect.id } : {}),
            })
            break
        }
    }
    return result
}

// kind:"burstSetCost"（BS16-067氷聖女の塔Lv2）が課す、pidがバーストをセットするために必要な
// 「自分のリザーブのコアをトラッシュへ置く」個数の合計。発生源はpidの**相手**フィールドにある。
// サーバー validateSetBurst とクライアントの canSetBurst 表示が共用する
export function burstSetCoresRequired(board: Board, pid: PlayerId): number {
    const opp = pid === "p1" ? "p2" : "p1"
    let total = 0
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "burstSetCost") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && opp !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && opp === board.turnPlayer) continue
            }
            noteCoverage(effect, "burstSetCost")
            total += effect.reserveToTrash
        }
    }
    return total
}

// pendingChoice の候補に混ぜる「そのプレイヤーのリザーブ／トラッシュのコア」の番兵（removeCores で取り先を1個ずつ選ぶとき）。
// 通常の instanceId とは衝突しない。サーバーとクライアントで同じ文字列を使うためここに置く
export function coreZoneChoiceId(zone: "reserve" | "trash", pid: PlayerId): string {
    return `__${zone}__${pid}`
}

// pendingChoice の候補に混ぜる「そのプレイヤーのセット中のバースト」の番兵（return の順番選択にバーストを含めるとき）。
export function burstZoneChoiceId(pid: PlayerId): string {
    return `__burst__${pid}`
}

// GameAction awaken の fromInstanceId に渡すと「自分のリザーブから」の意味になる番兵。
// 通常の instanceId とは衝突しない固定文字列（BS05合成恐竜ディノゾールLv2）
export const AWAKEN_FROM_RESERVE = "reserve"

// 【覚醒】のコア移動元に自分のリザーブを使えるか（kind:"awakenFromReserve" が有効な発生源が
// 持ち主のフィールドにあるか。ディノゾールLv2が自分のスピリットすべての【覚醒】を書き換える）。
// サーバー validateAwaken とクライアントの覚醒UIが共用する
export function canAwakenFromReserve(board: Board, ownerPid: PlayerId, inst?: CardInstance): boolean {
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "awakenFromReserve") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            // superAwakenOnly（BS13-002鎧竜人アンキロングLv2）：【超覚醒】持ちにだけ有効。
            // 対象インスタンス未指定（inst省略）のときは広く判定する既存の呼び出し元向けの後方互換
            if (effect.superAwakenOnly && (!inst || !hasSuperAwaken(board, ownerPid, inst))) continue
            noteCoverage(effect, "awakenFromReserve")
            return true
        }
    }
    return false
}

// 【分身】で置くコアの出所をボイドに置き換えられるか（kind:"bunshinCoreFromVoid" が有効な発生源が
// 持ち主のフィールドにあるか。BS24-089）。サーバー keywords/bunshin.ts が置き換えの確認に使う
export function canBunshinFromVoid(board: Board, ownerPid: PlayerId): boolean {
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "bunshinCoreFromVoid") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "bunshinCoreFromVoid")
            return true
        }
    }
    return false
}

// この個体が【超覚醒】を持つか（＝コアを置いたあと回復するか）。
// 【覚醒】との違いはこの1点だけなので、判定もここに閉じる
export function hasSuperAwaken(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    return spiritHasKeyword(board, ownerPid, inst, "superAwaken")
}

export { isEndStepLocked } from "./endStepLock"

// globalConstraint "summonExhausted"（BS13緑バッチ 器AB）：お互い、条件を満たすカードを召喚するとき、
// 疲労状態で召喚する（BS13-065八分儀の祠Lv1-2／BS13-X03白羊樹神セフィロ・アリエスLv1-3）。
// **ダイレクトブレイヴでは合体先のスピリットが疲労する**（BS13_PLAN.md §1 #14。attachBraveの疲労合成が
// host.isRested||brave.isRestedで拾うため、召喚するインスタンス自身をここで疲労させれば自然に伝播する）。
// 「疲労する」であって「疲労状態になる」ではないため、この強制は ownSpiritExhausted を発火させない
// （呼び出し側がexhaustSpiritを経由せず直接isRestedを立てる。BS13_PLAN.md §1 #24）
export function summonExhausted(
    board: Board,
    summonedCard: { type: CardType; family: string[]; cost: number; colors?: Color[] },
    summoningPid?: PlayerId,
    summonByEffect?: { actorPid: PlayerId },
): boolean {
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, sourcePid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "summonExhausted") continue
                if (!entryActive(board, sourcePid, inst, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
                const { cardTypes, familyExclude, notOnlyColor, costFilter, opponentOnly, byEffectOnly } = effect.constraint
                if (effect.constraint.self || cardTypes === undefined) continue
                if (opponentOnly && (summoningPid === undefined || summoningPid === sourcePid)) continue
                if (byEffectOnly) {
                    if (summonByEffect === undefined) continue
                    // Q5795：自分の効果で相手が召喚する場合は回復状態のまま
                    if (opponentOnly && summonByEffect.actorPid === sourcePid) continue
                }
                if (!cardTypes.includes(summonedCard.type)) continue
                if (notOnlyColor !== undefined) {
                    const cols = summonedCard.colors ?? ("cardId" in summonedCard ? card((summonedCard as CardData).cardId).colors : [])
                    if (isOnlyColor(cols, notOnlyColor)) continue
                }
                const fams = summoningPid !== undefined && "cardId" in summonedCard ? cardFamilies(board, summoningPid, summonedCard as CardData) : summonedCard.family
                if (familyExclude && fams.some((f) => (Array.isArray(familyExclude) ? familyExclude.includes(f) : f === familyExclude))) continue
                if (costFilter?.max !== undefined && summonedCard.cost > costFilter.max) continue
                if (costFilter?.min !== undefined && summonedCard.cost < costFilter.min) continue
                return true
            }
        }
    }
    return false
}

export function canAwaken(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    if (flashUseDenial(board, ownerPid, inst.instanceId)) return false
    const level = currentLevel(inst).level
    // 【超覚醒】は【覚醒】を含む（KEYWORD_INCLUDES）。コアを集める操作自体は同じで、
    // 違うのは「置いたとき回復する」の1点だけ（GameEngine.doAwaken が見る）
    const staticAwaken = card(inst.cardId).effects.some(
        (e) => e.kind === "keyword" && keywordMatches(e.keyword, "awaken") && effectActiveOnBoard(board, ownerPid, inst, e, level),
    )
    if (staticAwaken) return true
    // 合体しているブレイヴの【合体時】【覚醒】・置かれたスピリットから得た【覚醒】はホストが持つ（BS11-049・SJ19-02）
    const braveAwaken = [...bravesOf(board.players[ownerPid], inst), ...lentSpiritsOf(board.players[ownerPid], inst)].some((b) =>
        card(b.cardId).effects.some(
            (e) => e.kind === "keyword" && keywordMatches(e.keyword, "awaken") && effectActiveOnBoard(board, ownerPid, b, e, currentLevel(b).level, inst),
        ),
    )
    if (braveAwaken) return true
    return timedKeywords(board, inst).some((k) => keywordMatches(k.keyword, "awaken"))
        || hasContinuousKeywordGrant(board, ownerPid, inst, "awaken")
}

// 起動能力（kind: "activated"）が今このスピリットで発動可能なら {effectId, costLabel} を返す。
// タイミング・（condition が要求するなら）self がバトル当事者・「ターンに1回」の残り・コスト支払い可能を
// すべて満たす必要がある。
// バトル当事者であることは condition:"selfInBattle" のときだけの条件で、
// 発動タイミングがバトル中（timing:"flashBattle"）であること自体とは別（BS07桜の妖精オウカは
// バトルに参加していなくてもアタック中の味方をBP+できる）。
//
// ⚠️ **RuleValidator.validateActivateAbility と同じ条件をここで判定する**。
// UIのボタン表示はこちら、サーバーの受理はあちらなので、片方だけ直すと
// 「ボタンが出るのにサーバーが弾く」ズレが出る（過去に実際に起きている）
// 発動可能な起動能力を**すべて**列挙する（合体ブレイヴのぶん＋ホスト自身のぶん）。
// 以前は1つしか返さず、合体ブレイヴに起動能力があるとホスト自身の起動能力が列挙されなかった（#772）
// FCB08-14（CB08-051・CB08-X06：Q13587・Q13655）：借りたフラッシュ『このスピリットのアタック時』起動能力の参照
export function borrowedFlashAttackEntry(
    board: Board,
    inst: CardInstance,
    effectId: string,
): { cardId: string; effect: Extract<EffectDef, { kind: "activated" }> } | undefined {
    if (!effectId.startsWith("borrowed:")) return undefined
    for (const r of board.timedEffects) {
        if (r.target.kind !== "instance" || r.target.instanceId !== inst.instanceId) continue
        for (const c of r.content) {
            if (c.type !== "borrowedFlashAttack") continue
            if (`borrowed:${c.cardId}:${c.effectId}` !== effectId) continue
            const found = card(c.cardId).effects.find(
                (e): e is Extract<EffectDef, { kind: "activated" }> => e.kind === "activated" && e.id === c.effectId,
            )
            if (found) return { cardId: c.cardId, effect: found }
        }
    }
    return undefined
}

export function activatableAbilities(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
): { effectId: string; costLabel: string; instanceId?: string }[] {
    const out: { effectId: string; costLabel: string; instanceId?: string }[] = []
    // 【合体時】の起動能力は**合体しているブレイヴ**が持つ（BS12-050 突機竜アーケランサー）。
    // バッジはホスト（合体スピリット）に出すので、ホストを見にきたらブレイヴのぶんも探し、
    // 起動対象としてブレイヴの instanceId を返す
    for (const brave of bravesOf(board.players[pid], inst)) {
        for (const found of activatableAbilitiesOf(board, pid, brave, inst, true)) out.push({ ...found, instanceId: brave.instanceId })
    }
    for (const lent of lentSpiritsOf(board.players[pid], inst)) {
        for (const found of activatableAbilitiesOf(board, pid, lent, inst, false)) out.push({ ...found, instanceId: lent.instanceId })
    }
    out.push(...activatableAbilitiesOf(board, pid, inst, inst, false))
    // 場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）も起動ボタン共用。
    // 判定はサーバー受理と同じ swapWithHandCheck 1か所
    for (const src of [inst, ...lentSpiritsOf(board.players[pid], inst)]) {
        for (const e of card(src.cardId).effects) {
            if (e.kind !== "swapWithHand") continue
            if (typeof swapWithHandCheck(board, pid, inst, e.id) !== "string") {
                const costLabel = e.keyword ? `【${KEYWORD_REGISTRY[e.keyword].label}】` : "手札のカードと入れ替える"
                out.push({ effectId: e.id, costLabel })
            }
        }
    }
    // FCB08-14：このバトル中、借りたフラッシュ『このスピリットのアタック時』効果（Lv無視・何回でも起動可）
    if (board.battle !== null && board.isFlashTiming && board.priorityPlayer === pid && flashUseDenial(board, pid) === null && !instEffectsSuppressed(inst)) {
        const seen = new Set<string>()
        for (const r of board.timedEffects) {
            if (r.target.kind !== "instance" || r.target.instanceId !== inst.instanceId) continue
            for (const c of r.content) {
                if (c.type !== "borrowedFlashAttack") continue
                const bid = `borrowed:${c.cardId}:${c.effectId}`
                if (seen.has(bid)) continue
                seen.add(bid)
                const found = card(c.cardId).effects.find(
                    (e): e is Extract<EffectDef, { kind: "activated" }> => e.kind === "activated" && e.id === c.effectId,
                )
                if (!found) continue
                if (activatedConditionsDenial(board, pid, inst, inst, found.condition) !== null) continue
                if ((found.cost !== undefined || found.action.type === "pay" || found.action.type === "swapSelfWithZone") && !activatedActionResolvable(board, pid, inst, found.action)) continue
                out.push({ effectId: bid, costLabel: `${card(c.cardId).name}の効果` })
            }
        }
    }
    return out
}

// 創界神ネクサスの【神技】【転神】のうち、今が使えるタイミングのもの。cost は実際に払う数、missing はあと何個コアがあれば使えるか（0 なら今使える）。
// 足りないものは「コアを足した姿」で activatableAbilitiesOf に聞く。コアで Lv も変わるので、足りない理由が支払いでも Lv でも同じ数になる。
// 合体中の神話ブレイヴが持つ【神技】も含め、操作に渡す instanceId と種別（kind）を返す（SAGA_BRAVE.md §6.1）
export function grandwalkerSkills(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
): { effectId: string; cost: number; missing: number; instanceId: string; kind: "skill" | "tenshin" }[] {
    const payable = grandwalkerSkillPayableCores(board, pid, inst)
    const usableBySource = new Map<string, ReturnType<typeof activatableAbilitiesOf>>()
    const usableFor = (source: CardInstance, host: CardInstance): ReturnType<typeof activatableAbilitiesOf> => {
        if (host === inst) {
            const cached = usableBySource.get(source.instanceId)
            if (cached !== undefined) return cached
            const res = activatableAbilitiesOf(board, pid, source, inst, false)
            usableBySource.set(source.instanceId, res)
            return res
        }
        return activatableAbilitiesOf(board, pid, source, host, false)
    }
    const candidates = [
        ...grandwalkerAbilities(board.players[pid], inst, "skill").map((x) => ({ ...x, kind: "skill" as const })),
        ...(grandwalkerTenshinBlockedFor(board, pid) ? [] : card(inst.cardId).effects).filter((e) => e.kind === "activated" && containsTenshinAction(e.action))
            .map((effect) => ({ source: inst, effect, kind: "tenshin" as const })),
    ]
    return candidates.flatMap(({ source, effect: e, kind }) => {
        if (e.kind !== "activated") return []
        const printed = printedSkillCount(e.action)
        if (printed === null) return []
        const cost = grandwalkerSkillCost(board, pid, inst, printed, e.levels, printedSkillDiscount(e.action), kind === "tenshin")
        if (usableFor(source, inst).some((a) => a.effectId === e.id)) return [{ effectId: e.id, cost, missing: 0, instanceId: source.instanceId, kind }]
        const levelCores = card(inst.cardId).levels.filter((l) => e.levels === null || e.levels.includes(l.level)).map((l) => l.cores)
        const missing = Math.max(cost - payable, Math.min(...levelCores) - inst.cores)
        if (missing <= 0) return []
        const filled = { ...inst, cores: inst.cores + missing }
        const filledSource = source.instanceId === inst.instanceId ? filled : source
        return usableFor(filledSource, filled).some((a) => a.effectId === e.id) ? [{ effectId: e.id, cost, missing, instanceId: source.instanceId, kind }] : []
    })
}

export function activatableAbility(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
): { effectId: string; costLabel: string; instanceId?: string } | null {
    return activatableAbilities(board, pid, inst)[0] ?? null
}

// activatableAbility の実体。source＝効果を持つカード、host＝レベル/バトル判定に使うカード
// （合体中のブレイヴは、レベルもバトル参加もホストのものを見る）
// 発生源（スピリット状態のイリテバン）に合体させられる自分のスピリット状態のブレイヴ。
// 合体条件は発生源をスピリットとして見る（コスト4。2026-10-16 ユーザー確認）
// 発生源のコアを配る効果（CB16-068）を使えない理由。使えれば null。サーバーと画面の両方で使う
export function distributeSelfCoresDenial(board: Board, pid: PlayerId, self: CardInstance, filter: ResolvedTargetFilter): string | null {
    if (self.cores <= 0) return "移動できるコアがありません"
    const hasTarget = board.players[pid].field.spirits.some(
        (s) => s.instanceId !== self.instanceId && !isWaiting(s) && !coreIntakeRefused(s, self.instanceId) && matchesTarget(board, pid, s, filter, self.instanceId),
    )
    return hasTarget ? null : "対象のスピリットがいません"
}

export function braveCombineOntoSelfCandidates(board: Board, pid: PlayerId, self: CardInstance, opts?: { alsoCombinedBraves?: true; braveFamily?: FamilyFilter }): CardInstance[] {
    if ((self.braveRefs ?? []).length > 0) return []
    // 候補の集め方（系統の絞り・スピリット状態＋alsoCombinedBraves なら合体中）は combineOwnBrave と同じ
    // （shared/summon.ts の combineOwnBraveCandidates。「塊」の除外もそちらが持つ）。
    // ここでは発生源自身を合体先として、合体条件でさらに絞る
    // （合体条件は付け替えでも無視できない＝Q5136。発生源自身の無視は matchesBraveCondition が読む）
    return combineOwnBraveCandidates(board, pid, opts ?? {}).filter(
        (sp) => sp.instanceId !== self.instanceId && !cantCombineWithBrave(board, pid, self, sp.cardId) && matchesBraveCondition(board, pid, self, sp.cardId),
    )
}

// 起動能力の「〜することで」の後半を解決できるか（COST_MODEL §1。2026-10-16 ユーザー確認：できないなら起動できない）。
// サーバーとクライアントの両方が同じ関数を呼ぶ。pay は shared/rules/payResolve.ts の共有判定（#1529 PR2）。
// pay 以外は destroy・スピリットに置く timedEffect・手札への付与だけを判定し、ほかの action は常に true（直接起動の従来判定を変えないため）
export function activatedActionResolvable(board: Board, pid: PlayerId, source: CardInstance, action: EffectAction, excludedId?: string, ctx?: PayJudgeContext, sourceCostOverride?: number, oppCostDelta = 0): boolean {
    // 「その後」で続く文も、ことで の後半としてすべて解決できなければならない（COST_MODEL）。if の中は条件しだいなので見ない。
    // sequence の中の pay は「払えなければそこだけ不発」で前の文は解決する（ウィンガルのランサー）ので、払えるかを見ない＝最上位の pay だけが起動可否を決める
    if (action.type === "sequence") {
        let nextCost = sourceCostOverride
        let nextOppCostDelta = oppCostDelta
        for (const a of action.actions) {
            if (a.type === "pay") continue
            if (!activatedActionResolvable(board, pid, source, a, excludedId, ctx, nextCost, nextOppCostDelta)) return false
            if (a.type === "timedEffect" && a.target === "self") {
                const setCost = a.content.find((c): c is Extract<typeof c, { type: "cost" }> => c.type === "cost" && c.setTo !== undefined)?.setTo
                if (setCost !== undefined) nextCost = setCost
            }
            if (a.type === "timedEffect" && a.side === "opponent" && a.all === true && a.filter === undefined) {
                for (const c of a.content) if (c.type === "cost" && c.amount !== undefined) nextOppCostDelta += c.amount
            }
        }
        return true
    }
    if (action.type === "chooseActionMode" && action.viableOnly) {
        return action.modes.some((m) => m.actions.every((a) => activatedActionResolvable(board, pid, source, a, excludedId, ctx)))
    }
    if (action.type === "pay") {
        const src = card(source.cardId)
        const colors = src.nexusKind === "grandwalker" ? instColors(source) : src.colors
        const excludedInstanceId = excludedId ?? (action.cost.type === "return" && action.cost.to === "hand" && action.cost.target === "self" ? source.instanceId : undefined)
        return judgePayShared(board, pid, source, action, colors, src.type, { ...ctx, ...(excludedInstanceId !== undefined ? { excludedInstanceId } : {}) }).reason === null
    }
    // 対象を見てからやめられる手札からの召喚の候補があるか。起動ボタンは候補が無くても出す（押すと不発で「ターンに1回」は戻る。2026-11-13 ユーザー確認）。
    // activatableAbility の判定には使わず、不発の起動を繰り返さないよう CPU だけが見る（#497）
    // ponytail: 候補の絞り込みは keywordFilter と payCost だけ見る（cancelable を使うのは帝竜騎の6枚だけ）。ほかの絞り込みと併せるカードが出たら server/src/logic/summon.ts の summonFromHandFreeCandidateMatches を共有層へ移す
    if (action.type === "summon" && action.from === "hand" && action.cancelable) {
        return (board.players[pid].hand ?? []).some((id) => {
            const c = card(id)
            return c !== null && c.type === "spirit" && (action.keywordFilter === undefined || hasKeyword(id, action.keywordFilter)) && (!action.payCost || handSummonCostPayable(board, pid, c))
        })
    }
    // 自分と手札/トラッシュのカードを入れ替える起動効果（CB09-022-e3・023-e3）：入れ替え先が
    // どちらにも無ければ起動できない（払えず不発なら「ターンに1回」を消費しない。候補の集め方は
    // サーバーの swapSelfWithZone と同じ判定を通す）
    if (action.type === "swapSelfWithZone") {
        const player = board.players[pid]
        return action.zones.some((zone) => {
            if (!canSwapWithFieldSpirit(board, pid, source, {}, { sourceCardId: source.cardId, isChange: false, oldDest: zone })) return false
            const list = zone === "hand" ? (player.hand ?? []) : (player.trashCards ?? [])
            return list.some(
                (cardId) =>
                    !(zone === "trash" && (isTrashCardProtected(cardId, board, pid, pid, source.cardId) || cardSelfCantReturnOrSwap(cardId, "trash", "swap"))) &&
                    matchesPick(cardId, action.pick, undefined, source.cardId, board, pid, zone === "hand" ? "hand" : "other"),
            )
        })
    }
    if (action.type === "timedEffect") return timedTargetsExist(board, pid, source, action)
    // 煌臨元のマジックを破棄することで発揮する効果（BS43-057-3）。破棄できるカードが無ければ起動できない（COST_MODEL §1）
    if (action.type === "castKourinOriginMagic") return kourinOriginFlashMagicCandidates(board, pid, source).length > 0
    if (action.type === "grantKeywordToHandCard") {
        return (board.players[pid].hand ?? []).some((id) => {
            const c = card(id)
            return c !== null && (action.cardType === undefined || c.type === action.cardType) && (action.familyFilter === undefined || cardHasFamily(board, pid, c, action.familyFilter))
        })
    }
    // 相手のスピリット1体以上を手札に戻す単純な形だけ。対象がいなければ起動できない（BS23-030 の合体スピリットだけがアタックしている場面）
    if (action.type === "return" && action.to === "hand" && typeof action.count === "number" && action.side === undefined && !action.anySide && !action.all && action.target === undefined && action.nexus === undefined && action.countCounter === undefined && action.budget === undefined && action.costBudget === undefined && !action.maxBpFromSelf && !action.countPerOpponentNexus && !action.battlingOnly && !action.braveCantRemain) {
        const rawFilter = (action.filter ?? {}) as unknown as NonNullable<Parameters<typeof matchesTarget>[3]>
        const returnFilter = oppCostDelta !== 0 && rawFilter.cost?.max !== undefined ? { ...rawFilter, cost: { ...rawFilter.cost, max: rawFilter.cost.max - oppCostDelta } } : rawFilter
        if ([returnFilter.maxBp, returnFilter.minBp, returnFilter.exactBp].some((v) => typeof v === "string")) return true
        const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
        const srcCard = card(source.cardId)
        const bounce: EffectAttempt = { op: "bounce", scope: "targeted", actorPid: pid, sourceType: srcCard.type, sourceColors: srcCard.colors, sourceCardId: source.cardId, sourceInstanceId: source.instanceId, ...(sourceCostOverride !== undefined ? { sourceCost: sourceCostOverride } : {}), probing: true, ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) }
        const need = action.upTo === true ? 1 : action.count
        return board.players[oppPid].field.spirits.filter((s) => !isWaiting(s) && matchesTarget(board, oppPid, s, returnFilter, source.instanceId) && boardResistanceAgainst(board, oppPid, s, bounce) === null).length >= need
    }
    // 自分のスピリットを回復する単純な形だけ（filter・kinds・all・target 付きは従来どおり true）
    if (action.type === "refresh" && action.target === undefined && typeof action.count === "number" && !action.all && action.filter === undefined && action.anySide !== true && action.countCounter === undefined && !action.eventTargetOnly) {
        return board.players[pid].field.spirits.filter((s) => !isWaiting(s) && s.instanceId !== excludedId).length >= action.count
    }
    // トラッシュのカードを条件に合う自分のスピリットの下に裏向きで置く起動効果（F51-13・BS51-030-2）：
    // 置くカードか置き先スピリットが1つも無ければ起動できない
    if (action.type === "placeUnderSelf" && action.from === "trash") {
        const player = board.players[pid]
        const hasTrash = (player.trashCards ?? []).some(
            (cardId) =>
                !isTrashCardProtected(cardId, board, pid, pid, source.cardId) &&
                (action.pick === undefined || matchesPick(cardId, action.pick, undefined, source.cardId, board, pid, "other")),
        )
        if (!hasTrash) return false
        if (action.hostFilter !== undefined) {
            return player.field.spirits.some((s) => !isWaiting(s) && matchesTarget(board, pid, s, action.hostFilter, source.instanceId))
        }
        return true
    }
    // 発生源自身を条件に合う自分のスピリットの下に煌臨元カードとして足す起動効果（BS41-X04-3）：足す先がいなければ起動できない
    if (action.type === "moveKourinOrigin" && action.source.from === "self" && action.dest.to === "kourinOrigin" && typeof action.dest.host === "object" && "choose" in action.dest.host) {
        const hostFilter = action.dest.host.choose
        const srcCard = card(source.cardId)
        const attempt: EffectAttempt = { op: "other", scope: "targeted", actorPid: pid, sourceType: srcCard.type, sourceColors: srcCard.colors, sourceCardId: source.cardId, sourceInstanceId: source.instanceId, probing: true }
        return board.players[pid].field.spirits.some(
            (s) => !isWaiting(s) && s.instanceId !== source.instanceId && matchesTarget(board, pid, s, hostFilter, source.instanceId) && boardResistanceAgainst(board, pid, s, attempt) === null,
        )
    }
    if (action.type !== "destroy" || action.nexus !== undefined || action.side === "own" || action.anySide || action.all || action.countCounter || action.countPerOpponentTrashMagicColors) return true
    const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
    if ([filter.maxBp, filter.minBp, filter.exactBp].some((v) => typeof v === "string")) return true
    // ソウルコアの置き先のBP以下（BS32-062-2）は置いた後の盤面で決まる。組の判定はサーバーの pay が行う
    if (filter.maxBpOfPaidDestination || filter.paidDestination || filter.maxBpOfInstance !== undefined) return true
    const srcKind = card(source.cardId).type
    let pierce: Pierce | undefined
    if (filter.maxBp !== undefined && (srcKind === "spirit" || srcKind === "ultimate" || srcKind === "nexus")) {
        const numeric = typeof action.filter?.maxBp === "number"
        filter.maxBp += destroyBpThresholdBonusFor(board, pid, srcKind, numeric, source.cardId, source)
        pierce = destroyBpIgnoresSuperArmor(board, pid, srcKind, numeric, source.cardId, source)
        // uTriggerDestroyBpBonus（期間つき。SJ14-27-3）も同じ条件で足す
        if ((srcKind === "ultimate" || srcKind === "spirit") && numeric) filter.maxBp += uTriggerDestroyBpBonusOn(board, source)
    }
    const hasNumericMaxCost = filter.cost?.max !== undefined && typeof action.filter?.cost?.max === "number"
    const hasNumericMaxCostIgBrave = typeof filter.costIgnoringBraves === "object" && filter.costIgnoringBraves.max !== undefined && typeof action.filter?.costIgnoringBraves === "object" && typeof action.filter.costIgnoringBraves.max === "number"
    if ((hasNumericMaxCost || hasNumericMaxCostIgBrave) && (srcKind === "spirit" || srcKind === "ultimate")) {
        const costBonus = destroyCostThresholdBonusFor(board, pid, srcKind, true, source.cardId, source)
        if (costBonus > 0 && hasNumericMaxCost && filter.cost?.max !== undefined) filter.cost = { ...filter.cost, max: filter.cost.max + costBonus }
        if (costBonus > 0 && hasNumericMaxCostIgBrave && typeof filter.costIgnoringBraves === "object" && filter.costIgnoringBraves.max !== undefined) {
            filter.costIgnoringBraves = { ...filter.costIgnoringBraves, max: filter.costIgnoringBraves.max + costBonus }
        }
    }
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    const src = card(source.cardId)
    const attempt: EffectAttempt = { op: "destroy", scope: "targeted", actorPid: pid, sourceType: src.type, sourceColors: src.colors, probing: true, ...(pierce !== undefined ? { pierce } : {}) }
    const n = fieldCandidates(board.players[opp], filter).filter((s) => matchesTarget(board, opp, s, filter, source.instanceId) && boardResistanceAgainst(board, opp, s, attempt) === null).length
    return n >= (action.keepOne ? 2 : action.upTo || action.count === "any" ? 1 : action.count)
}

// スピリットに置く timedEffect の対象がいるか。「すべて」も1体以上要る（COST_MODEL §1）。相手側は耐性・バウンス待機を除く
const TIMED_TARGETED = new Set(["bp", "bpAs", "level", "symbolAdd"])
function timedTargetsExist(board: Board, pid: PlayerId, source: CardInstance, action: Extract<EffectAction, { type: "timedEffect" }>): boolean {
    if (action.target !== undefined || !action.content.some((c) => TIMED_TARGETED.has(c.type))) return true
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    const src = card(source.cardId)
    const attempt: EffectAttempt = { op: "other", scope: "targeted", actorPid: pid, sourceType: src.type, sourceColors: src.colors, sourceInstanceId: source.instanceId, probing: true }
    const filter = action.filter as unknown as Parameters<typeof matchesTarget>[3]
    const pids: PlayerId[] = action.side === "own" ? [pid] : action.side === "both" ? [pid, opp] : [opp]
    const n = pids.flatMap((p) =>
        fieldCandidates(board.players[p], action.filter).filter((s) => matchesTarget(board, p, s, filter, source.instanceId) && ((p === pid || !isWaiting(s)) && boardResistanceAgainst(board, p, s, attempt) === null)),
    ).length
    return n >= (action.all || typeof action.count !== "number" ? 1 : action.count)
}

function activatableAbilitiesOf(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    host: CardInstance,
    whileCombinedOnly: boolean,
): { effectId: string; costLabel: string }[] {
    // バトル中のフラッシュ窓（優先権が要る）と、自分のメインステップ（バトル外）の2つがありうる
    const inBattleFlash = board.battle !== null && board.isFlashTiming && board.priorityPlayer === pid
    const inOwnMain = board.battle === null && board.turnPlayer === pid && board.phase === "main"
    const inAttackInstead = board.battle === null && board.turnPlayer === pid && board.phase === "attack"
    if (!inBattleFlash && !inOwnMain && !inAttackInstead) return []
    const out: { effectId: string; costLabel: string }[] = []
    const level = currentLevel(host).level
    for (const e of card(source.cardId).effects) {
        if (e.kind !== "activated") continue
        // FW1-9（BS48-072）：相手の効果で【神技】が発揮できない間はボタンも出さない（【神域】は止めない）
        if ((e as { ability?: string }).ability === "skill" && grandwalkerSkillBlockedFor(board, pid)) continue
        // 合体中ブレイヴは【合体時】の起動能力のみ。ホスト自身は両方拾う（whileCombined の合体判定は下の entryActive が見る）
        if (whileCombinedOnly && e.whileCombined === undefined) continue
        if (!entryActive(board, pid, source, e, level, host)) continue
        // 発動可能タイミング（validateActivateAbility と同じ切り分け）
        if (e.timing === "flashBattle" && !inBattleFlash) continue
        if (e.timing === "flash" && !inBattleFlash && !inOwnMain) continue
        if (inBattleFlash && (e.timing === "flash" || e.timing === "flashBattle") && flashUseDenial(board, pid) !== null) continue
        if (e.timing === "main" && !inOwnMain) continue
        if (e.timing === "attackInstead" && attackInsteadDenial(board, pid, host) !== null) continue
        if (e.timing !== "attackInstead" && !inBattleFlash && !inOwnMain) continue
        // ステップ・手番の明示（『自分のアタックステップ』等）。timing だけでは絞れないぶん。
        // **サーバーの validateActivateAbility にはこの判定があり、ここには無かった**ため、
        // 相手のアタックステップや自分のメインステップでもボタンが出て、押すとサーバーに
        // 拒否される状態だった（2026-09-13。SD06-005 ツインブレード・ドラゴンで発覚）
        if (e.ownTurnOnly === true && board.turnPlayer !== pid) continue
        if (e.phaseTurn) {
            if (board.phase !== e.phaseTurn.phase) continue
            const turnOk =
                e.phaseTurn.turn === "both" ||
                (e.phaseTurn.turn === "own") === (board.turnPlayer === pid)
            if (!turnOk) continue
        }
        // 発動条件は全12軸をサーバーと同じ判定で見る（#1529 PR3。以前は5軸だけの部分判定で、
        // 残り7軸は素通り＝ボタンが出てサーバーに拒否される形だった）
        if (activatedConditionsDenial(board, pid, source, host, e.condition) !== null) continue
        if (e.action.type === "combineOwnBrave" && e.action.hostSelf && braveCombineOntoSelfCandidates(board, pid, source, e.action).length === 0) continue
        if (e.action.type === "distributeSelfCores" && distributeSelfCoresDenial(board, pid, source, e.action.filter) !== null) continue
        if (
            e.action.type === "combineOwnBrave" &&
            e.action.selfBrave &&
            (activeConstraints(board, pid, host).some((c) => c.type === "cantSeparate") ||
                braveCombineCandidates(board, pid, source.cardId, { hostKinds: e.action.hostKinds, hostUncombinedOnly: e.action.hostUncombinedOnly }).filter((id) => id !== host.instanceId && id !== source.instanceId).length === 0)
        ) continue
        if ((e.cost !== undefined || e.action.type === "pay" || e.action.type === "castKourinOriginMagic" || e.action.type === "swapSelfWithZone" || (e.action.type === "chooseActionMode" && e.action.viableOnly)) && !activatedActionResolvable(board, pid, host, e.action)) continue
        // requireCandidate（validateActivateAbility と同じ深さ。sequence/if の中だけ）
        {
            const deep: EffectAction[] = []
            const walk = (a: EffectAction): void => {
                deep.push(a)
                if (a.type === "sequence") a.actions.forEach(walk)
                else if (a.type === "if") {
                    walk(a.then)
                    if (a.else) walk(a.else)
                }
            }
            walk(e.action)
            let requireOk = true
            for (const a of deep) {
                if (a.type === "moveCards" && a.requireCandidate === true && moveCardCandidatesShared(board, pid, a, undefined, source.cardId).length === 0) requireOk = false
                if (
                    a.type === "summon" &&
                    a.from === "hand" &&
                    a.requireCandidate === true &&
                    !summonZones(a).some((zone) => summonZoneCards(board, pid, zone).some((cardId) => summonFromHandFreeCandidateMatches(board, pid, source, a, cardId, zone)))
                ) requireOk = false
                if (a.type === "moveKourinOrigin" && a.source.from === "self" && !activatedActionResolvable(board, pid, source, a)) requireOk = false
            }
            if (!requireOk) continue
        }
        // 「ターンに1回」：既定は発生源1体につき1回。onceScope:"name" は同名で1回（キーは server/src/logic/oncePerTurn.ts の onceNameKey と同じ）
        if (e.oncePerTurn) {
            const used =
                e.onceScope === "name"
                    ? board.players[pid].onceByNameUsed?.[card(source.cardId).name + e.id.slice(e.id.lastIndexOf("-e"))]
                    : source.activatedUsedTurn?.[e.id]
            const sh = sagaOnceHost(board.players[pid], source, e.id)
            if (used === board.turn || (sh !== undefined && sh.host.activatedUsedTurn?.[sh.key] === board.turn)) continue
        }
        // 「ステップに1回」（oncePerAttackStep）：triggered と記録（triggeredUsedAttackStep）を共用する（F50-11・BS50-046）
        if (e.oncePerAttackStep === true && source.triggeredUsedAttackStep?.[e.id] === (board.attackStepSeq ?? 0)) continue
        // 「ターンにN回まで」（maxPerTurn）。onceScope:"name" はプレイヤーごと・カード名ごとに数える（キーは oncePerTurn と同じ）
        if (e.maxPerTurn !== undefined) {
            const used =
                e.onceScope === "name"
                    ? board.players[pid].onceByNameUsedCount?.[card(source.cardId).name + e.id.slice(e.id.lastIndexOf("-e"))]
                    : undefined
            if (used !== undefined && used.turn === board.turn && used.count >= e.maxPerTurn) continue
        }
        // ゲーム中に1回しか使えないキーワード能力（プレイヤーごと。【EXドライブ】Q18059・Q18060）
        if (e.oncePerGameByKeyword !== undefined && board.players[pid].usedOncePerGameKeywords?.includes(e.oncePerGameByKeyword)) {
            continue
        }
        // ゲーム中に1回しか使えない同名能力（プレイヤー・カード名ごと。SD54-014・Q24275）
        if (e.oncePerGameByName === true && board.players[pid].usedOncePerGameNames?.includes(card(source.cardId).name)) {
            continue
        }
        // chooseActionMode に選べる枝が無い場合は起動できない（回数制限・枝の cond を共通判定）
        if (e.action.type === "chooseActionMode" && !hasSelectableActionMode(board, pid, host, e.action)) {
            continue
        }
        // コスト省略時は追加コストなし（BS08帝竜騎サイクル）。ただし pay の中に支払いがある形は、
        // 同じカードの別の起動効果と選択肢で区別できるよう支払いの中身を文言に出す
        // （SD54-009 クシャトリヤのコア1個／3個、BS35-X01 の通常コア／[ソウルコア]）
        if (e.cost === undefined) {
            const payCost = e.action.type === "pay" ? e.action.cost : undefined
            const costLabel =
                payCost?.type === "moveSoulCore"
                    ? "[ソウルコア]を払って効果を発動"
                    : payCost?.type === "removeCores" && payCost.target === "self" && typeof payCost.count === "number"
                      ? `このスピリットのコア${payCost.count}個をトラッシュに置いて効果を発動`
                      : "効果を発動"
            out.push({ effectId: e.id, costLabel })
            continue
        }
        if ("exhaustSelf" in e.cost) {
            if (host.isRested || costExhaustLocked(board, pid, host)) continue
            out.push({ effectId: e.id, costLabel: "このスピリットを疲労させて効果を発動" })
            continue
        }
        if ("selfCoresToTrash" in e.cost) {
            // 発生源自身の上のコアを払う（BS11-067 白き楯の長城Lv2）。opponentNoSoulCoreToTrash 中は通常コアだけ
            const payable = soulCoreToTrashBlocked(board, pid) ? normalCoresOn(board.players[pid], host) : host.cores
            if (payable < e.cost.selfCoresToTrash) continue
            out.push({ effectId: e.id, costLabel: `このカードの上のコア${e.cost.selfCoresToTrash}個を払って効果を発動` })
            continue
        }
        if ("discardHandFamily" in e.cost) {
            if (!canDiscardHand(board, pid)) continue
            // 手札に指定系統のスピリットカードが無ければ発動できない（BS13-062光り輝く大銀河Lv2）
            const wanted = e.cost.discardHandFamily
            const hasCard = (board.players[pid].hand ?? []).some(
                (cardId) => card(cardId).type === "spirit" && cardHasFamily(board, pid, card(cardId), wanted),
            )
            if (!hasCard) continue
            out.push({ effectId: e.id, costLabel: "手札のカードを破棄して効果を発動" })
            continue
        }
        if ("exhaustOwnFamilyOne" in e.cost) {
            // 指定系統の回復状態スピリットが自分のフィールドに無ければ発動できない（BS14-051アルカナビーストクィーンLv2-3）
            const family = e.cost.exhaustOwnFamilyOne
            const hasCandidate = board.players[pid].field.spirits.some(
                (s) => !s.isRested && !costExhaustLocked(board, pid, s) && matchesFamilyFilter(board, pid, s, family),
            )
            if (!hasCandidate) continue
            out.push({ effectId: e.id, costLabel: "スピリットを疲労させて効果を発動" })
            continue
        }
        if ("discardHandOne" in e.cost) {
            if (!canDiscardHand(board, pid)) continue
            // BS15-003ファイアファンサウル：手札1枚を破棄し、このスピリットを疲労させることで
            if (host.isRested || costExhaustLocked(board, pid, host)) continue
            if ((board.players[pid].hand ?? []).length < 1) continue
            out.push({ effectId: e.id, costLabel: "手札を破棄しこのスピリットを疲労させて効果を発動" })
            continue
        }
        if ("discardHandKeyword" in e.cost) {
            if (!canDiscardHand(board, pid)) continue
            // BS15-017エンプレス・ヨウクィーン：指定キーワード持ちのスピリットカードが手札に無ければ発動できない
            const keyword = e.cost.discardHandKeyword
            const hasCard = (board.players[pid].hand ?? []).some(
                (cardId) => card(cardId).type === "spirit" && hasKeyword(cardId, keyword),
            )
            if (!hasCard) continue
            out.push({ effectId: e.id, costLabel: "手札のカードを破棄して効果を発動" })
            continue
        }
        if ("discardHandColor" in e.cost) {
            if (!canDiscardHand(board, pid)) continue
            // 器BS16：手札に指定色のカードが無ければ発動できない（BS16-005）
            const color = e.cost.discardHandColor
            const hasCard = (board.players[pid].hand ?? []).some((cardId) => cardHasColor(card(cardId), color, "hand"))
            if (!hasCard) continue
            out.push({ effectId: e.id, costLabel: "手札のカードを破棄して効果を発動" })
            continue
        }
        if (!("reserveToTrash" in e.cost)) continue
        if (e.cost.reserveOnly === true) {
            if (board.players[pid].reserve < e.cost.reserveToTrash) continue
        } else if (costPayPlan(board, pid, Math.max(0, e.cost.reserveToTrash - (effectCostDiscountNexusShared(board, pid, source.cardId)?.amount ?? 0)), undefined, false) === null) continue
        out.push({ effectId: e.id, costLabel: `コア${e.cost.reserveToTrash}個を払って効果を発動` })
    }
    return out
}

// 指定アタック（canDirectAttack）の対象条件（targetFilter状態条件＋targetMinBpのBP条件）
export interface DirectAttackFilter {
    targetFilter: "rested" | "singleCore" | "recovered" | "hasSummonTrigger" | "any"
    targetCombinedOnly?: true // 指定時は相手の合体スピリットしか指定できない（BS11-X02 滅神星龍ダークヴルム・ノヴァ）
    onlyInstanceIds?: string[] // 指定時はこの個体しか指定できない（constraint mustBeAttackTarget。canDirectAttack を持たないアタッカーにも付く）
    targetHighestBp?: true // 指定時は相手のフィールドで**実効BPが最大**のスピリットしか指定できない（同値が複数なら全部が候補。BS12-008 グランド・ドラグキャッスル）
    targetHighestCost?: true // 指定時は相手のフィールドで**コストが最大**のスピリットしか指定できない（同値が複数なら全部が候補。CB07-041 ヴィカラーラモン）
    targetLowestCost?: true // 指定時はブロックできない・効果を受けないスピリットを除いて**コストが最小**のスピリットしか指定できない（同値が複数なら全部が候補。FCB08-17・CB08-065・Q13619）
    targetMinBp?: number // 指定時は相手スピリットの実効BPがこれ以上のもののみ指定できる（BS05シンクロニシティ：BP4000以上）
    targetMaxBp?: number // 指定時は相手スピリットの実効BPがこれ以下のもののみ指定できる（targetMinBpの鏡。BS24-079）
    targetMinCores?: number // 指定時は相手スピリットのコアがこれ以上のもののみ指定できる（BS35-016：コア2個以上）
    targetMaxCores?: number
    targetMinCost?: number // 指定時は相手スピリットのコストがこれ以上のもののみ指定できる（BS05天焦がす大聖火Lv2：コスト5以上）
    targetMaxCost?: number // 指定時は相手スピリットのコストがこれ以下のもののみ指定できる（EX006輝星龍ジークヴルム・デネブ：コスト4以下）
    includeUltimate?: true // 指定時は相手のアルティメットも指定できる（省略時はスピリットだけ）
    ultimateOnly?: true // 指定時は相手のアルティメットしか指定できない（BS27-X06。includeUltimate も立つ）
    bpBonus?: { amount: number; when: "any" | "ultimate" | "highestBp" } // この効果で条件に合う相手を指定したとき、バトル中 BP+amount（SD48-007・P19-05・BS39-004・BSC26-015）
    mandatory?: true // 指定できる相手のスピリットがいる間は、指定せずにアタックできない（mandatoryDirectAttackTargetIds を参照。X13-13）
    noExhaust?: true
    ignoresArmor?: true // S5：「装甲」を含む効果では防げない
}

// canDirectAttack の定義から対象条件を組む。forced＝相手の効果で指定が決まっている個体（mustBeAttackTarget）
export function directAttackFilterOf(
    constraint: Extract<ConstraintDef, { type: "canDirectAttack" }>,
    forced: string[],
): DirectAttackFilter {
    const filter: DirectAttackFilter = { targetFilter: constraint.targetFilter }
    if (forced.length > 0) filter.onlyInstanceIds = forced
    if (constraint.targetMinBp !== undefined) filter.targetMinBp = constraint.targetMinBp
    if (constraint.targetMaxBp !== undefined) filter.targetMaxBp = constraint.targetMaxBp
    if (constraint.targetMinCores !== undefined) filter.targetMinCores = constraint.targetMinCores
    if (constraint.targetMaxCores !== undefined) filter.targetMaxCores = constraint.targetMaxCores
    if (constraint.targetMinCost !== undefined) filter.targetMinCost = constraint.targetMinCost
    if (constraint.targetMaxCost !== undefined) filter.targetMaxCost = constraint.targetMaxCost
    if (constraint.targetCombinedOnly) filter.targetCombinedOnly = true
    if (constraint.targetHighestBp) filter.targetHighestBp = true
    if (constraint.targetHighestCost) filter.targetHighestCost = true
    if (constraint.targetLowestCost) filter.targetLowestCost = true
    if (constraint.mandatory) filter.mandatory = true
    if (constraint.includeUltimate || constraint.ultimateOnly) filter.includeUltimate = true
    if (constraint.ultimateOnly) filter.ultimateOnly = true
    if (constraint.bpBonus !== undefined) filter.bpBonus = constraint.bpBonus
    if (constraint.noExhaust) filter.noExhaust = true
    if (constraint.ignoresArmor) filter.ignoresArmor = true
    return filter
}

// 指定アタック（canDirectAttack）を現在レベルで持っていれば、その対象条件を返す
export function directAttackFilter(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
): DirectAttackFilter | null {
    const forced = mustBeAttackTargetIds(board, pid, inst)
    const constraints = activeConstraints(board, pid, inst)
    const constraint = constraints.find((c) => c.type === "canDirectAttack")
    // 宣言前の判定なので、ターン最初のアタックはまだ 1 回も宣言されていない（attacksThisTurn は doAttack で加算）
    if (!constraint || constraint.type !== "canDirectAttack" || (constraint.firstAttackOfTurnOnly && board.attacksThisTurn > 0)) {
        return forced.length > 0 ? { targetFilter: "any", onlyInstanceIds: forced } : null
    }
    const filter = directAttackFilterOf(constraint, forced)
    if (constraints.some((c) => c.type === "directAttackIgnoresArmor")) filter.ignoresArmor = true
    return filter
}

// アタック宣言時に疲労せずにアタックできるか（noExhaustOnAttack。BS39-032 癸の獣戦艦キングオックス5世・BS46-CP02 烈火 幸村）。
// 宣言前の判定なので、ターンの最初のアタックは attacksThisTurn === 0（Q6249・Q6324）。
// oncePerTurn:true は発生源ごとにターン1回（triggeredUsedTurn で消費を管理。G46-19）
export function noExhaustOnAttackSource(board: Board, pid: PlayerId, inst: CardInstance): { sourceInstanceId: string; effectId: string } | "always" | null {
    const p = board.players[pid]
    for (const entry of activeConstraintsWithSource(board, pid, inst)) {
        const c = entry.constraint
        if (c.type !== "noExhaustOnAttack") continue
        if (c.firstAttackOfTurnOnly && board.attacksThisTurn > 0) continue
        if (c.summonedThisTurnOnly && inst.summonedTurn !== board.turn) continue
        if (c.oncePerTurn) {
            const eid = entry.effectId ?? "noExhaustOnAttack"
            const src = [...battlers(p), ...nexusInstances(p), ...p.field.combinedBraves].find((x) => x.instanceId === entry.sourceInstanceId)
            if (src && src.triggeredUsedTurn?.[eid] === board.turn) continue
            return { sourceInstanceId: entry.sourceInstanceId, effectId: eid }
        }
        return "always"
    }
    return null
}

export function noExhaustOnAttack(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return noExhaustOnAttackSource(board, pid, inst) !== null
}

// ---- 維持コア ----

// 維持コア数＝そのカードが持つ**最小レベル**の必要コア数。
// これを下回るとスピリットは消滅する（ネクサスはレベルが下がるだけ）。
// 現行カードはすべて Lv1 を持つため値は Lv1 のコア数と一致するが、Lv3 から始まるカード
// （アルティメット。ULTIMATE.md §4）では Lv1 が存在しないため、最小レベルを見る必要がある。
// 旧名 lv1Cores（2026-07-26 改名。挙動は不変）。
// サーバー側は server/src/logic/GameState.ts の re-export 経由で使う
// 効果で手札から召喚するとき、通常の召喚コスト（維持コア・ボイドの通行料込み）をリザーブとフィールドのコアで払えるか。paid＝払ったものとして扱うコスト
// fieldCores：払いに使える場のコアの数（コアの下限を除く。#743）。サーバーは coreGate.ts の costSpendableField を渡す。省略時は GameView.costSpendable で数える
export function handSummonCostPayable(board: Board, pid: PlayerId, cardData: CardData, paid = 0, fieldCores = viewCostSpendableField(board, pid), fullReduction = false, spiritStateOnly = false): boolean {
    const p = board.players[pid]
    const toll = summonVoidToll(board, cardData, pid, undefined)
    // 合体先候補があるブレイヴは合体召喚（維持コア0）で出せる（keywordRewritePayable と同じ形。#2529）
    const maintain = cardData.type === "brave" && !spiritStateOnly && braveCombineCandidates(board, pid, cardData.cardId).length > 0 ? 0 : summonMinCores(board, pid, cardData)
    const preludeCost = freeSummonPreludeSetCost(board, pid, cardData.cardId)
    return voidTollPayable(board, pid, toll) && p.reserve + fieldCores >= maintain + Math.max(0, effectiveCost(board, pid, cardData, false, [], false, true, fullReduction, undefined, preludeCost, undefined, true) - paid) + toll
}

// 画面側の「払いに使える場のコアの数」。サーバーが GameView.costRemovalAllowed（[ソウルコア]込みの
// 取り除ける合計）で渡す（下限の判定はサーバーにしか無い。#1279）。無ければ全部を数える
export function viewCostSpendableField(board: Board, pid: PlayerId): number {
    const p = board.players[pid]
    const view = board as { you?: PlayerId; costSpendable?: Record<string, number>; costRemovalAllowed?: Record<string, number> }
    const spendable = view.you === pid ? (view.costRemovalAllowed ?? view.costSpendable) : undefined
    return [...battlers(p), ...p.field.nexuses].reduce((sum, i) => sum + (spendable?.[i.instanceId] ?? i.cores), 0)
}

export function minLevelCores(cardData: CardData): number {
    return minLevelCoresOf(cardData.levels)
}

// レベル表から最小レベルの必要コア数を求める素の計算（minLevelCores / instMinLevelCores の共通実体）
export function minLevelCoresOf(levels: LevelDef[]): number {
    const min = levels.reduce<{ level: number; cores: number } | null>(
        (best, l) => (best === null || l.level < best.level ? l : best),
        null,
    )
    return min ? min.cores : 0
}

// 召喚/配置で置く維持コア数。サーバー（validateSummon/doSummon/validateSetNexus/doSetNexus）と
// クライアント（レベル選択・支払いモードの見せ方）の両方がこの1本で計算してズレないようにする
//
// 《真界放》のwaiver配置（2026-10-07 ユーザー裁定）: マーカー付き（soulCoreRequired）カードに
// [ソウルコア]を維持コアとして置く指定のときは「[ソウルコア]1個のみ」の置き方になる。
// レベル指定ではなく1コアを置き、levelOfがLv2を導出する。Lv1:0のマーカー付きネクサスでも
// この指定なら1コア置ける。マーカーなしのカードは従来どおり指定レベル（省略時は最小Lv）のコア数
export function placedCoresForSummon(
    cardData: CardData,
    level: number | undefined,
    opts?: { braveTarget?: boolean | undefined; placeSoulCoreFromReserve?: boolean | undefined; cores?: number | undefined; levelCostBonus?: number | undefined; lv1Lock?: number | undefined },
): number {
    if (opts?.braveTarget === true) return 0
    if (!nexusKindRules(cardData.cardId).coresMovable) return 0
    if (opts?.placeSoulCoreFromReserve === true && cardData.levels.some((l) => l.soulCoreRequired === true)) {
        return 1
    }
    // 召喚時に置くコアは最小Lvの維持コア以上なら何個でもよい（レベルは置いた数から決まる）。
    // 「Lvコスト+N」（summonLevelCostBonus）は素の Lv 表に足す。cores 指定は数そのまま（最小の検証側が bonus を足す）
    if (opts?.cores !== undefined) return opts.cores
    const bonus = opts?.levelCostBonus ?? 0
    const minCores = minLevelCores(cardData)
    const levelCores = level === undefined ? minCores : cardData.levels.find((l) => l.level === level)?.cores ?? minCores
    // Lv1固定（F7。summonLv1Lock）：最低Lvで出すときは固定値そのもの（他の増減では変わらない）。
    // 上のLvで出すときは通常どおり素の Lv 表＋bonus
    if (opts?.lv1Lock !== undefined && levelCores === minCores) return opts.lv1Lock
    return levelCores + bonus
}

// ---- フラッシュのロック ----

// pid がいま「フラッシュで手札のカードを使えない」状態か。
// ① 期間つき効果の battleLock（このバトルの間）
// ② 相手の継続効果 kind:"flashLockWhileAttackingFamily"（BS07ウィリアンスラッシュ）：
//    相手の指定系統スピリットがアタックしている間だけ効く
// cardType＝使おうとしている手札のカードの種別（cardType 指定のロックは、渡された種別と一致するときだけ掛かる）
export function isFlashLockedFor(board: Board, pid: PlayerId, cardType?: CardType, fromHand = true, cardId?: string, ignoreAllFlash = false): boolean {
    if (timedFlashLocked(board, pid, fromHand, cardId, ignoreAllFlash)) return true
    const attackerIdList = attackingIds(board)
    if (attackerIdList.length === 0) return false
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    const attackers = combatants(board.players[opp]).filter((s) => attackerIdList.includes(s.instanceId))
    if (attackers.length === 0) return false
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "flashLockWhileAttackingFamily") continue
            if (handIgnoresBan(board, pid, fromHand, opp, card(source.cardId).type, cardId)) continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (effect.cardType !== undefined && effect.cardType !== cardType) continue
            const matched = attackers.some((attacker) =>
                (effect.minSymbols === undefined || instanceSymbolCount(attacker) >= effect.minSymbols) &&
                (effect.familyFilter === undefined || matchesFamilyFilter(board, opp, attacker, effect.familyFilter)),
            )
            if (matched) {
                noteCoverage(effect, "flashLockWhileAttackingFamily")
                return true
            }
        }
    }
    return false
}

// ---- 代替召喚ルート（kind:"altSummonFromHand"。BS10-058水星神龍メルクリウス・サーペント） ----

export interface AltSummonFromHandOption {
    effectId: string
    color: Color
    count: number
    candidateNexusIds: string[] // 支払いに使える自分のネクサス（cost.returnOwnNexusToDeckBottom.color 一致）のinstanceId
}

// 判定の本体。**サーバー（RuleValidator.validateSummon）とクライアントUIの唯一の判定元**
// （battleSwapSummonCheck と同じ形）。戻り値は失敗理由（string）か成功時のオプション。
// 支払い元（altSummonNexusInstanceIds）の枚数・重複チェックはサーバー専用の検証が持つため、
// ここでは「この召喚方法を選べるか」と「候補ネクサス一覧」までを返す
export function altSummonFromHandCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
): AltSummonFromHandOption | string {
    const cardId = board.players[pid].hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const banned = handCardBanned(board, pid, cardId)
    if (banned) return banned
    const cardData = card(cardId)
    if (cardData.type !== "spirit") return "スピリットカードではありません"
    const alt = zoneSpiritEffectsDisabled(board, cardId) ? undefined : cardData.effects.find((e) => e.kind === "altSummonFromHand")
    if (!alt || alt.kind !== "altSummonFromHand") return "このカードはこの召喚方法を使えません"
    // timing:"main"＝自分のメインステップ中の任意のタイミング（バトル中は不可）
    if (board.turnPlayer !== pid || board.phase !== "main" || board.battle) {
        return "自分のメインステップではありません"
    }
    const { color, count } = alt.cost.returnOwnNexusToDeckBottom
    const candidates = board.players[pid].field.nexuses.filter((n) => instHasColor(n, color))
    if (candidates.length < count) return "コストにできる自分のネクサスが足りません"
    return {
        effectId: alt.id,
        color,
        count,
        candidateNexusIds: candidates.map((n) => n.instanceId),
    }
}

// chooseActionMode の枝の条件のうち、shared（Board）側で判定できるもの。
// 判定できない形は true を返し、解決時の ifCondMet に任せる
function actionModeCondMetShared(board: Board, pid: PlayerId, host: CardInstance, cond: IfCond): boolean {
    if ("count" in cond && typeof cond.count === "object" && "grandwalkerCores" in cond.count) {
        const total = matchingGrandwalkers(board, pid, cond.count.grandwalkerCores, host).reduce(
            (sum, m) => sum + grandwalkerTakeableCores(board, m.pid, m.inst, "self", pid),
            0,
        )
        return (cond.atLeast === undefined || total >= cond.atLeast) && (cond.atMost === undefined || total <= cond.atMost)
    }
    return true
}

// chooseActionMode に選べる枝が1つ以上あるか（UI の起動ボタンとサーバー検証の共通判定）
export function hasSelectableActionMode(
    board: Board,
    pid: PlayerId,
    host: CardInstance,
    action: Extract<EffectAction, { type: "chooseActionMode" }>,
): boolean {
    return action.modes.some(
        (m) =>
            (m.oncePerTurnInstance === undefined || host.usedOncePerTurnModes?.[m.oncePerTurnInstance] !== board.turn) &&
            (m.oncePerGameInstance === undefined || !host.usedOncePerGameModes?.includes(m.oncePerGameInstance)) &&
            (m.oncePerGameByName !== true || !(board.players[pid].usedOncePerGameNames ?? []).includes(card(host.cardId).name)) &&
            (m.cond === undefined || actionModeCondMetShared(board, pid, host, m.cond)),
    )
}

// UI向け：手札の handIndex 枚目がいま代替召喚できるなら候補ネクサスを返す（できなければ ok:false）
export function canAltSummonFromHand(
    board: Board,
    pid: PlayerId,
    handIndex: number,
): { ok: boolean; candidateNexusIds: string[] } {
    const result = altSummonFromHandCheck(board, pid, handIndex)
    return typeof result === "string" ? { ok: false, candidateNexusIds: [] } : { ok: true, candidateNexusIds: result.candidateNexusIds }
}
