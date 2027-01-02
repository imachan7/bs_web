// ブロック成立後のバトル解決（BP比較・破壊・ライフ減少）と、中断されたバトル解決の再開
import { battleRoleOf, setBattler } from "./battler"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage, noteKeyword } from "../../../shared/coverage"
import { addLifeDealt, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireOwnSpiritReducedLife } from "./handFreeSummon"
import { fireOpponentLifeLost, fireOwnLifeLost } from "./lifeReducedTriggers"
import { lifeCoresRedirectDest, needsLifeSoulChoice, takeLifeCores } from "./lifeCores"
import { attackLifeDamageGuardDecision, resolveAttackLifeDamageGuardChoice } from "./tegamotoLifeGuard"
import { requestChoice } from "./targeting"
import type { ActionHandler } from "./actions/types"
import { battleBlockerIds, type CardInstance, type DestroyContext, type GameState, type PlayerId, type ResumeFrame } from "../type"
import { clearBattle, currentLevel, findBattler, findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, resolveBattleEndActions, resolveBattleResolveActions, resolveInOrder } from "./GameState"
import type { CollectedTrigger } from "./blockDeclared"
import { destroyTargetsBatch } from "./removal"
import { fireQueuedDestroyBursts } from "./destroyedBursts"
import { leaveGrandwalkerToTrash } from "./grandwalker/cores"
import { notifyOwnGrandwalkerDestroyed } from "./grandwalkerDestroyedSummon"
import { findCombatant, isTenshin } from "../../../shared/rules/tenshin"
import { reserveBlockerDestroyByEntries } from "./battleEndDestroy"
import { destroyCombinedBrave } from "./brave"
import { destroyDenial } from "./destroyGate"
import { tryShoraiOnBattleEnd } from "./keywords/shorai"
import { collectSelfBattleEndRebirths, resolveWithRebirths } from "./rebirth"
import { tryTosshinChainBlock } from "./keywords/tosshin"
import { matchesPick } from "./actions/revealAction"
import type { EffectAttempt } from "../../../shared/rules"
import { attackingIds, instKind, battleSides, battlers, blockPaymentRequired, cantBlockReason, directAttackFilter, effectSources, isSpiritOnField, matchesFamilyFilter, spiritHasKeywordOrLabel, timedBattleContents, timedContentsFor, timedPlayerRules, boardResistanceAgainst, instEffectsSuppressed, instIsCombined, lifeDamageLimit, bravesOf, effectiveBp, instAllCosts } from "../../../shared/rules"
import { recordTimed } from "./state/continuous"
import { unblockableReason } from "../../../shared/block"
import { ALL_ARMOR_NAMES } from "../../../shared/rules/pierce"
import {
    activeConstraints,
    destroySpirit,
    effectActiveAtLevel,
    emitEvent,
    applyJugekiCoreToVoid,
    tryAttackEndedZoneFreeSummon,
    battleBp,
    bofuCountFor,
    fireEventBursts,
    fireFieldEventTriggers,
    fireTrigger,
    hasArmorAgainst,
    resistanceAgainst,
    findSpiritAny,
    hasJugekiOnBlockReplace,
    hasBofuOnBlock,
    hasKoboOnBlock,
    hasLifeDamageNegate,
    tryLifeDamageMillGuard,
    instanceSymbolCount,
    instColors,
    resolveAction,
    resolveKoboOnBattleEnd,
    applyDeclaredBursts,
} from "./EffectModules"
import { finishBlockDeclaration } from "./GameEngine"
import { startLifeDamageReplace } from "./lifeDamageReplace"

// Q4774「はい、その通りです。」：バトル中のスピリットが消滅・破壊されて、分離した分身が残ったら、
// その分身がそのバトルのアタック/ブロックを引き継ぐ。BP比較より前（フラッシュ中の効果）なら、
// 引き継いだ分身でBP比較まで進む。BP比較による破壊の後は、以後の段は battleResolve フレームが
// 破壊時の写しと共に進むので、ここで入れ替えても比べ直さない
export function takeOverBattle(state: GameState, pid: PlayerId, leavingInstanceId: string, successor: CardInstance): void {
    const battle = state.battle
    if (battle === null) return
    const role = battleRoleOf(state, leavingInstanceId)
    if (role) setBattler(state, pid, successor, role)
    if (battle.directedOpponents) {
        battle.directedOpponents = battle.directedOpponents.map((id) => (id === leavingInstanceId ? successor.instanceId : id))
    }
}

// ライフで受けることを宣言した場でライフダメージを解決する（doTakeLifeから直接呼ばれる）。
// フラッシュ①中に盤面が変わりうるため（アタッカー破壊・BP変化・ライフダメージ無効の付与等）、
// 解決時点の状態を読む
export function resolveLifeDamage(state: GameState, unblockedFired = false, resumeAttackerId?: string): void {
    if (!state.battle) return
    const { attackerPid } = battleSides(state)
    const attackers = attackingIds(state)
        .map((id) => findCombatant(state.players[attackerPid], id))
        .filter((s): s is CardInstance => s !== undefined)

    // フラッシュ中にアタッカーが破壊された等で場を離れていたら、ライフダメージなしでバトル終了
    if (attackers.length === 0) {
        log(state, "アタッカーが場を離れたため、ライフダメージは発生しなかった。")
        clearBattle(state)
        return
    }

    // 同時アタックで2体以上ともブロックされなかったとき：どのシンボルからライフを減らすかを
    // ターンプレイヤーが選び、続けて減らす（Q23001）。「ライフ減少後」のバーストは全員のあとに1回だけ（Q23006）
    if (attackers.length >= 2 && !unblockedFired && state.battle.coAttackLifeQueue === undefined) {
        state.battle.coAttackDeferredLifeBursts = []
        if (state.interactiveTargets) {
            const ids = attackers.map((a) => a.instanceId)
            requestChoice(
                state,
                attackerPid,
                "先に相手のライフを減らすスピリットを選んでください",
                ids,
                false,
                { type: "chooseCoAttackLifeOrderInternal", attackerPid, ids },
                attackers[0]!,
                "target",
                undefined,
                state.turnPlayer,
            )
            return
        }
        state.battle.coAttackLifeQueue = attackers.slice(1).map((a) => a.instanceId)
        resolveLifeDamageFor(state, attackerPid, attackers[0]!, false, false)
        return
    }

    const attacker =
        (resumeAttackerId !== undefined ? attackers.find((a) => a.instanceId === resumeAttackerId) : undefined) ??
        attackers[0]!
    resolveLifeDamageFor(state, attackerPid, attacker, unblockedFired, false)
}

// 同時アタックでブロックされなかった複数体のうち、先にライフを減らすスピリットを選んだあとの再開（BS49-X08・BS50-X03・Q23001）
export const chooseCoAttackLifeOrderInternalHandler: ActionHandler<"chooseCoAttackLifeOrderInternal"> = (ctx, action) => {
    const { state, targetInstanceId } = ctx
    if (!state.battle) return
    const firstId = targetInstanceId !== undefined && action.ids.includes(targetInstanceId) ? targetInstanceId : action.ids[0]!
    const restIds = action.ids.filter((id) => id !== firstId)
    const coOnly = action.coAttackerLifeOnly === true
    state.battle.coAttackLifeQueue = restIds
    const first = findCombatant(state.players[action.attackerPid], firstId)
    if (first) {
        resolveLifeDamageFor(state, action.attackerPid, first, false, coOnly)
        return
    }
    const aliveRest = restIds
        .map((id) => findCombatant(state.players[action.attackerPid], id))
        .filter((s): s is CardInstance => s !== undefined)
    state.battle.coAttackLifeQueue = aliveRest.slice(1).map((s) => s.instanceId)
    if (aliveRest[0]) {
        resolveLifeDamageFor(state, action.attackerPid, aliveRest[0], false, coOnly)
        return
    }
    if (coOnly) compareBattle(state)
    else clearBattle(state)
}

function resolveLifeDamageFor(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    unblockedFired: boolean,
    coAttackerLifeOnly: boolean,
): void {
    if (!state.battle) return
    const { defenderPid } = battleSides(state)
    const defender = state.players[defenderPid]
    const coFlag = coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}

    if (!unblockedFired) {
        // 「ブロックされなかったとき」（本人）と場の ownSpiritUnblocked（BSC34-X06-3）を1つの列にして解決する。
        // 解決の形はブロック宣言の列（blockDeclared.ts）と同じ。選択待ちの再開は下の step -1 が受け持つので二重には起きない
        const items: CollectedTrigger[] = []
        fireTrigger(state, attackerPid, attacker, "onUnblocked", "attacker", undefined, undefined, undefined, undefined, undefined, items)
        fireFieldEventTriggers(state, attackerPid, "ownSpiritUnblocked", { pid: attackerPid, inst: attacker }, instColors(attacker), undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
        if (items.length > 0) {
            resolveInOrder(state, items, {
                skip: (i) => i.skip?.() === true,
                resolve: (i) => i.run(),
                frame: (i) => i.frame,
                askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
            })
        }
        if (state.winner) return
        if (state.pendingChoice) {
            // step -1：onUnblocked の選択待ちのあと、ライフ減少の判定から続ける
            pushResumeFrames(state, [{ kind: "lifeDamageResolve", step: -1, attackerPid, defenderPid, attackerSnapshot: { ...attacker }, dealt: 0, lifeTriggers: false, ...coFlag }])
            return
        }
    }

    // このバトルはブロックされていないため、【地鳴】の減算記録（lastBattleBlockerTrashCost）は
    // 前のバトルの値を持ち越さず0にリセットする（1体ブロック時のもう1体のライフ減少では触らない）
    if (!coAttackerLifeOnly) {
        state.lastBattleBlockerTrashCost = 0

        // atBattleResolve の予約（BS25-X05）。ブロックされないアタックの「バトル解決時」はライフを減らす前
        resolveBattleResolveActions(state)
        if (state.winner) return
        if (state.pendingChoice) {
            // step -1：予約の選択待ちのあと、ライフ減少の判定から続ける
            pushResumeFrames(state, [{ kind: "lifeDamageResolve", step: -1, attackerPid, defenderPid, attackerSnapshot: { ...attacker }, dealt: 0, lifeTriggers: false, ...coFlag }])
            return
        }
    }

    // ライフが減る量の上限を**1回で求める**（shared/rules.lifeDamageLimit）。
    // 「減るか／減らないか」だった5つの門番（ダメージ打ち消し・コスト条件2種・BP条件・ターン上限）を
    // ここに集約してある。0 なら従来どおり「受けなかった」扱い（2026-08-16 ユーザー提案）
    const limit = lifeDamageLimit(state, defenderPid, attacker)
    // hasLifeDamageNegate だけは GameState 依存でまだ shared に移せていないので個別に見る
    if (limit.max === 0 || (limit.reduce > 0 && attackPlannedDamage(state, attackerPid, attacker, limit) === 0) || hasLifeDamageNegate(state, defenderPid, attackerPid, attacker)) {
        log(
            state,
            `${defender.name}は${getCard(attacker.cardId).name}のアタックによるライフダメージを受けなかった（効果）。`,
        )
        finishUnblockedBattle(state, attackerPid, attacker, coAttackerLifeOnly)
        return
    }

    // BS07六花の司書長サーガ：ライフが減る直前にデッキを1枚破棄し、条件に合えばライフが減らない
    if (tryLifeDamageMillGuard(state, defenderPid, attacker)) {
        log(
            state,
            `${defender.name}は${getCard(attacker.cardId).name}のアタックによるライフダメージを受けなかった（効果）。`,
        )
        finishUnblockedBattle(state, attackerPid, attacker, coAttackerLifeOnly)
        return
    }

    settleAttackLifeDamage(state, attackerPid, attacker, false, [], coAttackerLifeOnly)
}

// 持ち主が使える守り方を聞いてから、アタックのぶんライフを減らす。
// 手札のマジックを使ったら（BS41-091）、減る数と残りの守り方が変わるので、ここから聞き直す
function settleAttackLifeDamage(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    guardsAsked = false,
    usedExcludeRecordIds: readonly number[] = [],
    coAttackerLifeOnly = false,
): void {
    const { defenderPid } = battleSides(state)
    const defender = state.players[defenderPid]
    const limit = lifeDamageLimit(state, defenderPid, attacker)
    if (limit.max === 0 || (limit.reduce > 0 && attackPlannedDamage(state, attackerPid, attacker, limit) === 0)) {
        log(state, `${defender.name}は${getCard(attacker.cardId).name}のアタックによるライフダメージを受けなかった（効果）。`)
        finishUnblockedBattle(state, attackerPid, attacker, coAttackerLifeOnly)
        return
    }
    if (!guardsAsked && defender.life > 0) {
        const guard = attackLifeDamageGuardDecision(state, attackerPid, defenderPid, attacker, attackPlannedDamage(state, attackerPid, attacker, limit), usedExcludeRecordIds)
        if (guard.kind === "asked") return
        if (guard.kind === "guarded") {
            finishUnblockedBattle(state, attackerPid, attacker, coAttackerLifeOnly)
            return
        }
        if (guard.kind === "usedMagic") {
            afterAttackGuardMagic(state, attackerPid, attacker, guard.usedExcludeRecordIds, coAttackerLifeOnly)
            return
        }
    }
    // 持ち主の任意で、通常のライフ減少の代わりにコアを動かす（BS17-051・X06）。確認や解決が済んだら settle で続きを行う
    const replace = startLifeDamageReplace(state, attackerPid, attacker)
    if (replace) {
        const frame = coAttackerLifeOnly ? { ...replace.frame, coAttackerLifeOnly: true as const } : replace.frame
        if (replace.immediate) resumeLifeDamageResolution(state, frame)
        return
    }
    applyNormalLifeDamage(state, attackerPid, attacker, limit, coAttackerLifeOnly)
}

// マジックの解決が選択待ちで止まったら、その後に聞き直す
function afterAttackGuardMagic(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    usedExcludeRecordIds: readonly number[] = [],
    coAttackerLifeOnly = false,
): void {
    if (state.winner) return
    if (state.pendingChoice === null) {
        settleAttackLifeDamage(state, attackerPid, attacker, false, usedExcludeRecordIds, coAttackerLifeOnly)
        return
    }
    pushResumeFrames(state, [
        {
            kind: "action",
            actorPid: attackerPid,
            selfInstanceId: null,
            action: {
                type: "applyAttackLifeDamageGuardInternal",
                attackerPid,
                attackerInstanceId: attacker.instanceId,
                askAgain: true,
                ...(usedExcludeRecordIds.length > 0 ? { usedExcludeRecordIds: [...usedExcludeRecordIds] } : {}),
                ...(coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}),
            },
        },
    ])
}

function attackPlannedDamage(state: GameState, attackerPid: PlayerId, attacker: CardInstance, limit: { max: number; reduce: number }): number {
    const bonus = activeConstraints(state, attackerPid, attacker).reduce((n, c) => n + (c.type === "lifeDamageBonus" && (!c.ifOwnEffectVanishedOpponentSpirit || state.oppSpiritRemovedByEffectThisTurn?.[attackerPid]?.includes("vanish")) && (!c.ifOwnTrashAtLeast || state.players[attackerPid].trashCards.filter((id) => matchesPick(id, c.ifOwnTrashAtLeast!.pick)).length >= c.ifOwnTrashAtLeast.count) ? c.amount : 0), 0)
    return Math.min(Math.max(0, instanceSymbolCount(attacker) + bonus - limit.reduce), limit.max)
}

// BS42-092 コープバリア：シンボル数一致のブレイヴと合体したスピリットのアタックによるライフ減少を相手（アタッカー側）へ肩代わりさせる
function redirectAttackLifeDamageToAttacker(state: GameState, defenderPid: PlayerId, attackerPid: PlayerId, attacker: CardInstance): boolean {
    if (instKind(attacker) !== "spirit") return false
    const rules = timedPlayerRules(state, defenderPid)
    if (!rules.some((r) => r.type === "redirectAttackLifeDamageToOpponent")) return false
    const braves = bravesOf(state.players[attackerPid], attacker)
    return rules.some(
        (r) => r.type === "redirectAttackLifeDamageToOpponent" && braves.some((b) => instanceSymbolCount(b) === r.attackerBraveSymbols),
    )
}

function applyNormalLifeDamage(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    limit: { max: number; reduce: number },
    coAttackerLifeOnly = false,
): void {
    const { defenderPid } = battleSides(state)
    const redirected = redirectAttackLifeDamageToAttacker(state, defenderPid, attackerPid, attacker)
    const victimPid = redirected ? attackerPid : defenderPid
    const victim = state.players[victimPid]
    // ダメージ = アタックスピリットのシンボル数（instanceSymbolCount。tempExtraSymbols＝ダブルハート等も加味）。
    // ライフのコアは通常リザーブへ、ただしアタッカーが lifeDamageToVoid をレベル有効で持つ場合はボイドへ（スライミーLv3）
    // ダメージはアタッカーのシンボル数。**上限があればそこで切り下げる**
    //（ブリザードウォール＝1しか減らない）。ライフの残りも超えられない
    const damage = attackPlannedDamage(state, attackerPid, attacker, limit)
    const want = Math.min(damage, victim.life)
    const timedTo = redirected ? undefined : timedContentsFor(state, defenderPid).flatMap((c) => (c.type === "lifeDamageCoresTo" ? [c.to] : [])).at(-1)
    const redirectedDest = redirected ? null : lifeCoresRedirectDest(state, defenderPid, { pid: attackerPid, inst: attacker })
    const toVoid = !redirected && (redirectedDest === "redirectedVoid" || timedTo === "void")
    const toTrash = !redirected && !toVoid && (redirectedDest === "trash" || timedTo === "trash" || lifeDamageToTrashByOwnerSource(state, attackerPid, attacker))
    const dest: "reserve" | "trash" | "redirectedVoid" = toVoid ? "redirectedVoid" : toTrash ? "trash" : "reserve"
    if (needsLifeSoulChoice(state, victimPid, want, dest)) {
        const sourceName = getCard(attacker.cardId).name
        const options =
            dest === "redirectedVoid"
                ? ["[ソウルコア]は残す（通常コアをボイドへ）", "[ソウルコア]を含める（リザーブへ）"]
                : ["[ソウルコア]は残す", "[ソウルコア]を含める"]
        requestChoice(
            state,
            attackerPid,
            `${sourceName}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
            [],
            false,
            { type: "applyAttackLifeDamageInternal", attackerPid, attackerInstanceId: attacker.instanceId, damage: want, dest, ...(redirected ? { victimPid } : {}), ...(coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}) },
            attacker,
            "option",
            options,
            victimPid,
        )
        return
    }
    finishNormalLifeDamage(state, attackerPid, attacker, want, dest, false, redirected ? victimPid : undefined, coAttackerLifeOnly)
}

function finishNormalLifeDamage(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    want: number,
    dest: "reserve" | "trash" | "redirectedVoid",
    soulFromLife: boolean,
    victimPid?: PlayerId,
    coAttackerLifeOnly = false,
): void {
    const { defenderPid } = battleSides(state)
    const actualVictimPid = victimPid ?? defenderPid
    const redirected = actualVictimPid !== defenderPid
    const victim = state.players[actualVictimPid]
    const { taken: dealt, soulTaken, soulToReserve } = takeLifeCores(state, actualVictimPid, want, dest, { soulFromLife })
    recordLifeLoss(state, actualVictimPid, dealt, attacker, redirected ? "effect" : "attack", redirected ? defenderPid : attackerPid)
    if (dest === "redirectedVoid") {
        if (soulTaken) victim.reserve += 1
        const voidCount = dealt - (soulTaken ? 1 : 0)
        if (soulTaken && voidCount > 0) {
            log(
                state,
                `${victim.name}はライフで受けた。ライフ-${dealt}（残り${victim.life}）。[ソウルコア]はリザーブに置かれ、コア${voidCount}個はボイドへ消えた。`,
            )
        } else if (soulTaken) {
            log(
                state,
                `${victim.name}はライフで受けた。ライフ-${dealt}（残り${victim.life}）。[ソウルコア]はボイドに置けないためリザーブに置かれた。`,
            )
        } else {
            log(
                state,
                `${victim.name}はライフで受けた。ライフ-${dealt}（残り${victim.life}）。コアはボイドへ消えた。`,
            )
        }
    } else if (dest === "trash") {
        victim.trashCores += dealt
        log(
            state,
            `${victim.name}はライフで受けた。ライフ-${dealt}（残り${victim.life}）。コアはトラッシュに置かれた。`,
        )
    } else {
        victim.reserve += dealt
        log(
            state,
            redirected
                ? `効果によりかわりに${victim.name}のライフが減った。ライフ-${dealt}（残り${victim.life}）`
                : `${victim.name}はライフで受けた。ライフ-${dealt}（残り${victim.life}）`,
        )
    }
    afterLifeDamage(state, attackerPid, attacker, dealt, redirected ? actualVictimPid : undefined, coAttackerLifeOnly, soulToReserve)
}

// アタックによるライフ減少の[ソウルコア]選択からの再開専用（Q990・Q22728）
export const applyAttackLifeDamageInternalHandler: ActionHandler<"applyAttackLifeDamageInternal"> = (ctx, action) => {
    const attacker = findCombatant(ctx.state.players[action.attackerPid], action.attackerInstanceId) ?? ctx.self
    if (!attacker) {
        if (action.coAttackerLifeOnly) {
            if (!ctx.state.winner && ctx.state.battle) compareBattle(ctx.state)
            return
        }
        log(ctx.state, "アタッカーが場を離れたため、ライフダメージは発生しなかった。")
        clearBattle(ctx.state)
        return
    }
    const soulFromLife = ctx.chosenOption?.includes("[ソウルコア]を含める") === true
    finishNormalLifeDamage(ctx.state, action.attackerPid, attacker, action.damage, action.dest, soulFromLife, action.victimPid, action.coAttackerLifeOnly === true)
}

// アタックによるライフ減少のデッキ破棄置換（BS35-X04 等）の選択待ちからの再開専用
export const applyAttackLifeDamageGuardInternalHandler: ActionHandler<"applyAttackLifeDamageGuardInternal"> = (ctx, action) => {
    const attacker = findCombatant(ctx.state.players[action.attackerPid], action.attackerInstanceId)
    if (!attacker) {
        if (action.coAttackerLifeOnly) {
            if (!ctx.state.winner && ctx.state.battle) compareBattle(ctx.state)
            return
        }
        log(ctx.state, "アタッカーが場を離れたため、ライフダメージは発生しなかった。")
        clearBattle(ctx.state)
        return
    }
    const { defenderPid } = battleSides(ctx.state)
    const coOnly = action.coAttackerLifeOnly === true
    if (action.askAgain === true) {
        settleAttackLifeDamage(ctx.state, action.attackerPid, attacker, false, action.usedExcludeRecordIds ?? [], coOnly)
        return
    }
    const plannedLoss = attackPlannedDamage(ctx.state, action.attackerPid, attacker, lifeDamageLimit(ctx.state, defenderPid, attacker))
    const res = resolveAttackLifeDamageGuardChoice(ctx.state, action.attackerPid, defenderPid, attacker, ctx.chosenOption, plannedLoss, action.usedExcludeRecordIds ?? [])
    if (res.kind === "asked") return
    if (res.kind === "guarded") finishUnblockedBattle(ctx.state, action.attackerPid, attacker, coOnly)
    else if (res.kind === "usedMagic") afterAttackGuardMagic(ctx.state, action.attackerPid, attacker, res.usedExcludeRecordIds, coOnly)
    else settleAttackLifeDamage(ctx.state, action.attackerPid, attacker, true, [], coOnly)
}

// ライフが dealt だけ減ったあとの共通処理（通常のライフ減少・置換のどちらも通る）
function afterLifeDamage(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
    dealt: number,
    victimPid?: PlayerId,
    coAttackerLifeOnly = false,
    soulCoreToReserve = false,
): void {
    const { defenderPid } = battleSides(state)
    const loserPid = victimPid ?? defenderPid
    const loser = state.players[loserPid]
    if (dealt > 0) emitEvent(state, { type: "lifeDamage", pid: loserPid, amount: dealt })
    // event:"ownLifeDamaged"のバースト用の器（080）：このバトルでライフを減らしたスピリットを記録する
    if (dealt > 0 && state.battle && loserPid === defenderPid && loserPid !== attackerPid) (state.battle.lifeDamagers ??= []).push(attacker.instanceId)

    let lifeTriggers = false
    if (loser.life <= 0) {
        if (settleLifeZero(state, loserPid) !== "lost" && dealt > 0 && !state.winner) lifeTriggers = true
    } else if (dealt > 0) {
        lifeTriggers = true
    }
    driveLifeDamageResolution(state, {
        kind: "lifeDamageResolve",
        step: 0,
        attackerPid,
        defenderPid,
        attackerSnapshot: { ...attacker },
        dealt,
        lifeTriggers,
        ...(loserPid !== defenderPid ? { loserPid } : {}),
        ...(coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}),
        ...(soulCoreToReserve ? { soulCoreToReserve: true as const } : {}),
    })
}

// 発生源の持ち主（アタッカー側）の globalConstraint "ownLifeDamageToTrashByKeyword"／"ownLifeDamageToTrashByFamily" が、このアタッカーに効くか
function lifeDamageToTrashByOwnerSource(state: GameState, attackerPid: PlayerId, attacker: CardInstance): boolean {
    for (const source of effectSources(state, attackerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "ownLifeDamageToTrashByKeyword" && effect.constraint.type !== "ownLifeDamageToTrashByFamily") continue
            if (!entryActive(state, attackerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === attackerPid)) continue
            const matched =
                effect.constraint.type === "ownLifeDamageToTrashByKeyword"
                    ? spiritHasKeywordOrLabel(state, attackerPid, attacker, effect.constraint.keyword)
                    : isSpiritOnField(state, attackerPid, attacker.instanceId) && matchesFamilyFilter(state, attackerPid, attacker, effect.constraint.family)
            if (matched) {
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

type LifeDamageResolveFrame = Extract<ResumeFrame, { kind: "lifeDamageResolve" }>

// ライフが減ったあとの手順。1ステップ＝中断しうる呼び出し1つ（battleResolve と同じ形）
// 5=『バトル終了時』誘発（onBattleEnd）／6=atBattleEnd の予約／7=印の破壊と【光芒】／8=バトルの片付け
const LIFE_DAMAGE_LAST_STEP = 8
function driveLifeDamageResolution(state: GameState, frame: LifeDamageResolveFrame): void {
    for (let step = frame.step; step <= LIFE_DAMAGE_LAST_STEP; step++) {
        // ライフが減ったことで誘発する効果（0〜4）を解決しきったら、
        // - 1体ブロック時のもう1体（coAttackerLifeOnly）：宣言されたバーストを適用して compareBattle へ戻る（Q23002・Q23007）
        // - 2体ともブロックされなかったとき：残りの1体がキューにあれば先にそのライフ減少へ進み、
        //   両方終わった後に保留していた「ライフ減少後」バーストを1回だけ聞く（Q23001・Q23006）
        if (step === 5) {
            const coOnly = frame.coAttackerLifeOnly === true
            if ((state.battle?.coAttackLifeQueue?.length ?? 0) > 0) {
                const remainingIds = state.battle!.coAttackLifeQueue!
                state.battle!.coAttackLifeQueue = []
                if (!state.winner) {
                    const alive = remainingIds
                        .map((id) => findCombatant(state.players[frame.attackerPid], id))
                        .filter((s): s is CardInstance => s !== undefined)
                    if (alive.length >= 2 && state.interactiveTargets) {
                        const ids = alive.map((a) => a.instanceId)
                        requestChoice(
                            state,
                            frame.attackerPid,
                            "次に相手のライフを減らすスピリットを選んでください",
                            ids,
                            false,
                            { type: "chooseCoAttackLifeOrderInternal", attackerPid: frame.attackerPid, ids, ...(coOnly ? { coAttackerLifeOnly: true as const } : {}) },
                            alive[0]!,
                            "target",
                            undefined,
                            state.turnPlayer,
                        )
                        return
                    }
                    if (alive[0]) {
                        state.battle!.coAttackLifeQueue = alive.slice(1).map((a) => a.instanceId)
                        resolveLifeDamageFor(state, frame.attackerPid, alive[0], false, coOnly)
                        return
                    }
                }
            }
            if ((state.battle?.coAttackDeferredLifeBursts?.length ?? 0) > 0) {
                const rawChecks = state.battle!.coAttackDeferredLifeBursts!
                delete state.battle!.coAttackDeferredLifeBursts
                // Q23006: 複数体分のライフ減少後に「ライフ減少後」バーストを1回だけ確認する（同一 pid の減少量を合算）
                const merged: typeof rawChecks = []
                for (const c of rawChecks) {
                    const prev = merged.find((m) => m.pid === c.pid && m.event === c.event)
                    if (prev) {
                        const prevReduced = prev.info?.lifeReduced ?? 0
                        const nextReduced = c.info?.lifeReduced ?? 0
                        prev.info = { ...prev.info, lifeReduced: prevReduced + nextReduced }
                    } else {
                        merged.push({ ...c, ...(c.info ? { info: { ...c.info } } : {}) })
                    }
                }
                if (!state.winner) fireEventBursts(state, merged)
                if (state.pendingChoice) {
                    pushResumeFrames(state, [{ ...frame, step }])
                    return
                }
            }
            if (coOnly) {
                applyDeclaredBursts(state, true)
                if (state.pendingChoice) {
                    pushResumeFrames(state, [{ ...frame, step }])
                    return
                }
                if (!state.winner && state.battle) compareBattle(state)
                return
            }
            applyDeclaredBursts(state, true)
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ ...frame, step }])
                return
            }
        }
        runLifeDamageStep(state, frame, step)
        if (state.pendingChoice) {
            // step 6（atBattleEnd の予約）は、予約の残りがまだあるので同じ step から続ける
            pushResumeFrames(state, [{ ...frame, step: step === 6 ? step : step + 1 }])
            return
        }
    }
}

// 中断されていたライフ受けの続き（drainResumeStack から呼ぶ）
export function resumeLifeDamageResolution(state: GameState, frame: LifeDamageResolveFrame): void {
    if (frame.settle) {
        settleLifeDamageReplace(state, frame)
        return
    }
    if (frame.step === -1) {
        if (frame.coAttackerLifeOnly) {
            const attacker = findCombatant(state.players[frame.attackerPid], frame.attackerSnapshot.instanceId)
            if (attacker) resolveLifeDamageFor(state, frame.attackerPid, attacker, true, true)
            else if (!state.winner && state.battle) compareBattle(state)
            return
        }
        resolveLifeDamage(state, true, frame.attackerSnapshot.instanceId)
        return
    }
    driveLifeDamageResolution(state, frame)
}

// ライフ置換の確認・解決のあと：コアが動いていれば「ライフの減少」として後続へ、断った／効かなかったなら通常の減少
function settleLifeDamageReplace(state: GameState, frame: LifeDamageResolveFrame): void {
    const attackerPid = frame.attackerPid
    const defenderPid = frame.defenderPid ?? battleSides(state).defenderPid
    const defender = state.players[defenderPid]
    const attacker = findCombatant(state.players[attackerPid], frame.attackerSnapshot.instanceId)
    const coOnly = frame.coAttackerLifeOnly === true
    if (!attacker) {
        if (coOnly) {
            if (!state.winner && state.battle) compareBattle(state)
            return
        }
        log(state, "アタッカーが場を離れたため、ライフダメージは発生しなかった。")
        clearBattle(state)
        return
    }
    // ライフを動かさない置換（F12①）：実行したかは控えの executed だけで見る。実行したらライフは1つも減らない（Q5111）
    if (frame.settle?.noLifeReduction) {
        if (frame.settle.executed) {
            afterLifeDamage(state, attackerPid, attacker, 0, undefined, coOnly)
        } else {
            applyNormalLifeDamage(state, attackerPid, attacker, lifeDamageLimit(state, defenderPid, attacker), coOnly)
        }
        return
    }
    const reduced = frame.settle!.lifeBefore - defender.life
    if (reduced <= 0) {
        applyNormalLifeDamage(state, attackerPid, attacker, lifeDamageLimit(state, defenderPid, attacker), coOnly)
        return
    }
    addLifeDealt(attacker, defenderPid, reduced)
    afterLifeDamage(state, attackerPid, attacker, reduced, undefined, coOnly)
}

function runLifeDamageStep(state: GameState, f: LifeDamageResolveFrame, step: number): void {
    const attackerPid = f.attackerPid
    const defenderPid = f.defenderPid ?? battleSides(state).defenderPid
    const loserPid = f.loserPid ?? defenderPid
    const redirected = loserPid !== defenderPid
    const attacker = findCombatant(state.players[attackerPid], f.attackerSnapshot.instanceId) ?? f.attackerSnapshot
    const lossCause = redirected
        ? { pid: defenderPid, kind: "effect" as const, sourceType: "magic" as const, sourceInst: null }
        : { pid: attackerPid, kind: "attack" as const, sourceType: getCard(attacker.cardId).type, sourceInst: attacker }
    if (step === 0) {
        // フィールドイベント誘発「相手によって自分のライフが減らされたとき」（命の果実）とライフ減少後バースト。
        // targetInstanceIdにアタッカーを渡す（BS08竜騎集う円卓：BP5000以下のアタックによって減らされたとき、そのスピリットを破壊する）
        // 自分のスピリットのアタックによる自傷（BS48-X10・Q22983）では「相手によって」は発火しない
        if (f.lifeTriggers && lossCause.pid !== loserPid) fireFieldEventTriggers(state, loserPid, "ownLifeDamaged", undefined, undefined, redirected ? undefined : attacker.instanceId, undefined, { causeType: lossCause.sourceType, lifeReduced: f.dealt, lifeLossCause: lossCause }, undefined, undefined, undefined, true)
        if (f.lifeTriggers) {
            const deferCoAttackBurst = state.battle?.coAttackDeferredLifeBursts !== undefined
            fireOwnLifeLost(state, loserPid, { lifeReduced: f.dealt, ...(f.soulCoreToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: lossCause }, { skipBurst: deferCoAttackBurst })
            if (deferCoAttackBurst) {
                state.battle!.coAttackDeferredLifeBursts!.push({
                    pid: loserPid,
                    event: "ownLifeDamaged",
                    info: { lifeReduced: f.dealt },
                    ...(redirected ? {} : { targetInstanceId: attacker.instanceId }),
                })
            }
        }
    } else if (step === 1) {
        // 相手側は ownLifeLost の段（step 0）のあとの段で1回だけ（並びは従来どおり。#1895）
        if (f.lifeTriggers) fireOpponentLifeLost(state, loserPid, { lifeReduced: f.dealt, lifeLossCause: lossCause })
    } else if (step === 3) {
        // トリガー誘発「このスピリットのアタックによって相手のライフを減らしたとき」（老賢樹トレントン）。
        // アタッカー側で発火。勝敗が決まっていても発火して問題ない（コア獲得のみのため）
        if (!redirected && loserPid !== attackerPid && f.dealt > 0) fireTrigger(state, attackerPid, attacker, "onLifeDealt", "attacker")
    } else if (step === 4) {
        // フィールドイベント誘発「自分のスピリットのアタックによって相手のライフを減らしたとき」
        // （BS06-X22魔界七将ベルゼビート）。selfにはライフを減らしたスピリット（アタッカー）を渡す
        if (!redirected && loserPid !== attackerPid && f.dealt > 0 && !state.winner) {
            fireFieldEventTriggers(state, attackerPid, "ownSpiritDealtLife", { pid: attackerPid, inst: attacker }, instColors(attacker))
            // byAttack の印：ownSpiritReducedLife の byAttackOnly（BS29-X05）はこのアタックによる減少だけを見る
            if (!state.winner) fireOwnSpiritReducedLife(state, attackerPid, attacker, { colors: instColors(attacker) })
            if (!state.winner) fireTrigger(state, attackerPid, attacker, "onLifeReduced")
        }
    } else if (step === 5) {
        // ブロックされなかったアタックもバトル。バトル終了時はブロックされたときと同じ関数を通す
        const ids = state.battle ? attackingIds(state) : [f.attackerSnapshot.instanceId]
        const targetIds = ids.length > 0 ? ids : [f.attackerSnapshot.instanceId]
        for (const id of targetIds) {
            if (state.winner) break
            const surviving = findCombatant(state.players[attackerPid], id)
            if (surviving) fireBattleEndFor(state, attackerPid, surviving, "attacker")
        }
    } else if (step === 6) {
        // atBattleEnd の予約（BS24-103）。『バトル終了時』誘発の後、印の破壊と【光芒】の前
        resolveBattleEndActions(state)
    } else if (step === 7) {
        destroyMarkedAtBattleEnd(state)
        const ids = state.battle ? attackingIds(state) : [f.attackerSnapshot.instanceId]
        const seen = new Set<string>()
        for (const id of ids) {
            seen.add(id)
            const inst = findCombatant(state.players[attackerPid], id)
            if (inst) resolveKoboOnBattleEnd(state, attackerPid, inst)
        }
        if (!seen.has(attacker.instanceId)) resolveKoboOnBattleEnd(state, attackerPid, attacker)
    } else if (step === 8) {
        clearBattle(state)
    }
}

// バトル参加者のバトル終了時。ブロックの有無・ブロッカーが離れたかを問わず通す（アタックした時点でバトル。2026-11-27 ユーザー確認。TIMING_CHART §1.9）
function fireBattleEndFor(state: GameState, pid: PlayerId, inst: CardInstance, role: "attacker" | "blocker", opponentId?: string): void {
    const blockedByDirected = role === "attacker" && state.battle?.blockedByDirectedTarget === true
    const rebirths: CollectedTrigger[] = []
    collectSelfBattleEndRebirths(state, pid, inst, rebirths, `battleEnd:${inst.instanceId}`)
    resolveWithRebirths(state, "onBattleEnd", rebirths, (collect) =>
        fireTrigger(state, pid, inst, "onBattleEnd", role, opponentId, undefined, undefined, undefined, undefined, collect, undefined, undefined, undefined, undefined, undefined, role === "attacker", blockedByDirected))
    fireFieldEventTriggers(state, pid, "ownSpiritBattleEnded", { pid, inst }, instColors(inst), inst.instanceId)
    if (instIsCombined(inst)) {
        fireFieldEventTriggers(state, pid, "ownCombinedSpiritBattleEnded", { pid, inst }, instColors(inst), inst.instanceId)
    }
    // 【招雷】（BS25）：『バトル終了時』と同じ地点で、生き残っているときだけ発動する
    if (!state.winner) tryShoraiOnBattleEnd(state, pid, inst)
    if (!state.winner && role === "attacker") tryAttackEndedZoneFreeSummon(state, pid, inst)
    if (!state.winner && inst.destroyAtBattleEnd && findBattler(state.players[pid], inst.instanceId)) destroySpirit(state, pid, inst.instanceId)
}

// 印（destroyAtBattleEnd）を付けられたスピリットと合体中のブレイヴの、バトル終了時の破壊。
// 参加者は case 8/9 で破壊済みなので、残っている個体が対象。合体中のブレイヴ（X13-11）は field.spirits にいないので別に拾う
function destroyMarkedAtBattleEnd(state: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const sp of battlers(state.players[pid])) {
            if (!state.winner && sp.destroyAtBattleEnd) destroySpirit(state, pid, sp.instanceId)
        }
        for (const host of battlers(state.players[pid])) {
            for (const brave of bravesOf(state.players[pid], host)) {
                if (!state.winner && brave.destroyAtBattleEnd) destroyCombinedBrave(state, pid, host, brave)
            }
        }
    }
}

// ブロックされなかったバトル（ライフ受け・ライフダメージ無効化）の終了処理。
// driveLifeDamageResolution の step5以降を流用する（『バトル終了時』誘発→atBattleEnd の予約→印の破壊と【光芒】→片付け。
// 選択待ちが入っても続きが動くようにフレームで回す）
function finishUnblockedBattle(state: GameState, attackerPid: PlayerId, attacker: CardInstance, coAttackerLifeOnly = false): void {
    const frame: LifeDamageResolveFrame = {
        kind: "lifeDamageResolve",
        step: 5,
        attackerPid,
        defenderPid: battleSides(state).defenderPid,
        attackerSnapshot: { ...attacker },
        dealt: 0,
        lifeTriggers: false,
        ...(coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}),
    }
    if (state.pendingChoice !== null) {
        pushResumeFrames(state, [frame])
        return
    }
    driveLifeDamageResolution(state, frame)
}

// 指定アタック（canDirectAttack）で指定された相手スピリットを、正規のブロック宣言として
// 自動的に成立させる。validateBlock/doBlock を経由しないため**疲労状態でもブロックさせられる**
// （2026-09-06 ユーザー確認：指定された側は疲労のままブロック宣言する）。
// 指定先が場を離れた／耐性を得た／アタッカーが効果を失った場合は何もしない＝**通常のアタックに戻る**
// （このあと防御側の block/takeLife 待ちに落ちる。アタック宣言後のフラッシュタイミングは消さない）
export function resolveDirectedBlock(state: GameState): void {
    if (!state.battle) return
    const id = state.battle.directedTargetInstanceId
    const coId = state.battle.directedCoTargetInstanceId
    const minLevel = state.battle.directedMinLevel
    const leftEffectId = state.battle.directedOpponentLeftEffectId
    delete state.battle.directedTargetInstanceId
    delete state.battle.directedCoTargetInstanceId
    delete state.battle.directedMinLevel
    delete state.battle.directedOpponentLeftEffectId
    const { attackerPid, defenderPid } = battleSides(state)
    const attacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
    const mustTarget = state.battle.directedMustTarget
    delete state.battle.directedMustTarget
    const levelOk = attacker !== undefined && (minLevel === undefined || currentLevel(attacker).level >= minLevel)
    const isTargetValid = (targetId: string | undefined): targetId is string => {
        if (targetId === undefined || !attacker) return false
        const target = findBattler(state.players[defenderPid], targetId)
        if (!target) return false
        const daFilter = directAttackFilter(state, attackerPid, attacker)
        const resisted = boardResistanceAgainst(state, defenderPid, target, {
            actorPid: attackerPid,
            op: "other",
            scope: "targeted",
            sourceType: "spirit",
            sourceColors: instColors(attacker),
            ...(daFilter?.ignoresArmor ? { pierce: { notStoppedBy: ALL_ARMOR_NAMES } } : {}),
        })
        if (resisted) return false
        const mustTargetInvalid =
            mustTarget !== undefined &&
            ((mustTarget.maxBp !== undefined && effectiveBp(state, attackerPid, attacker) > mustTarget.maxBp) ||
                unblockableReason(state, defenderPid, target, attackerPid, attacker) !== null)
        if (mustTargetInvalid) return false
        const cantBlockInvalid =
            cantBlockReason(state, defenderPid, target, attackerPid, attacker, { ignoreRested: true }) !== null ||
            blockPaymentRequired(state, attackerPid, attacker, target)
        return !cantBlockInvalid
    }
    const validIds = [id, coId].filter(isTargetValid)
    if (validIds.length > 0 && attacker && !instEffectsSuppressed(attacker) && levelOk) {
        if (state.battle) state.battle.directedBlockerIds = [...validIds]
        // ブロックが成立した時点（ブロック宣言時の誘発より前）で記録する。誘発の中で指定先が
        // 破壊・消滅しても、バトル相手として数えられるように（#1343）
        if (leftEffectId !== undefined && state.battle) {
            state.battle.directedOpponents = [...validIds]
            state.battle.battleOpponentLeftTrigger = { sourceInstanceId: attacker.instanceId, effectId: leftEffectId }
        }
        // 【突進】：最初の指定ブロックが成立したので連鎖を有効化（Q5954）
        if (state.battle?.tosshin) state.battle.tosshin.active = true
        finishBlockDeclaration(state, defenderPid, validIds[0]!, true, validIds[1])
    } else if (state.battle?.tosshin) {
        // 指定先が離脱等して通常アタックに戻った場合は【突進】連鎖を行わない（Q5968）
        delete state.battle.tosshin
    }
    // アタッカーの『このスピリットのバトル時』は、指定アタックでは**ブロックが確定したこの時点**で
    // 発揮する（アタック宣言の時点ではまだ相手が決まっていないため。BS11-X02 滅神星龍ダークヴルム・ノヴァの
    // 「相手の合体スピリットとバトルしたとき」がブロッカーを見る）。通常のアタックでは doAttack の中で
    // 発揮するので、二重には発揮しない
    if (!state.winner && state.battle && attacker) {
        fireTrigger(state, attackerPid, attacker, "onBattleStart", "attacker")
        // 自分のアルティメットがバトルしたとき（BS24-053）。指定アタックも『バトル時』と同じ地点で発火する
        if (instKind(attacker) === "ultimate") {
            fireFieldEventTriggers(state, attackerPid, "ownUltimateBattled", { pid: attackerPid, inst: attacker }, instColors(attacker))
        }
    }
}

// 26系【地鳴】の減算記録: このバトルでブロックを宣言したカード（ブロック宣言時に
// GameEngine.finishBlockDeclaration が lastBattleBlockerCardId へ記録。スワップがあれば最後の
// ブロッカー）のうちスピリットカードのみを参照し、バトル終了時点で防御側のトラッシュに
// あればその印刷コストを lastBattleBlockerTrashCost へ置く（無ければ0）。
// トラッシュ内の同名カードは区別しない簡略化（先行して落ちている同名カードがあれば過大評価しうる）
function recordBlockerTrashCost(state: GameState, defenderPid: PlayerId): void {
    state.lastBattleBlockerTrashCost = 0
    const cardId = state.lastBattleBlockerCardId
    if (cardId === undefined) return
    const card = getCard(cardId)
    if (card.type !== "spirit") return
    if (state.players[defenderPid].trashCards.includes(zoneCardId({ cardId }))) state.lastBattleBlockerTrashCost = card.cost
}

// ブロック成立後のバトル解決：BP比較で敗者を破壊（同値は相打ち）
// ブロッカーが場を離れてバトルが不成立になったときの終わり方（resolveBattle の冒頭と、解決時の誘発の後で共有）
function endBattleWithoutBlocker(state: GameState, attackerPid: PlayerId, blockerPid: PlayerId, attacker: CardInstance | undefined): void {
    if (attacker && state.battle?.treatAsUnblocked?.includes("blockerDestroyed")) {
        resolveLifeDamage(state)
        return
    }
    // フラッシュ②の間にブロッカーが場を離れてバトルが不成立になった場合も、このバトルは
    // ここで終わる。生存しているアタッカーの『バトル終了時』誘発は発火する（26系【地鳴】。
    // 減算記録はこの時点で確定させる＝ブロッカーがトラッシュに無ければ減らない）
    if (attacker) {
        recordBlockerTrashCost(state, blockerPid)
        fireBattleEndFor(state, attackerPid, attacker, "attacker", state.battle?.blockerInstanceId ?? undefined)
    }
    resolveBattleEndActions(state)
    destroyMarkedAtBattleEnd(state)
    if (attacker) resolveKoboOnBattleEnd(state, attackerPid, attacker)
    clearBattle(state)
}

function battlersOf(state: GameState) {
    const battle = state.battle!
    const { attackerPid, defenderPid } = battleSides(state)
    const blockerPid = battle.blockerPid ?? defenderPid
    const attacker = findCombatant(state.players[attackerPid], battle.attackerInstanceId)
    // 【連刃】ではブロッカーが2体いる。解決時点で場に残っているものだけを比べる
    // （1体が離れていれば残り1体だけ、全員離れていればブロック成立のままライフは減らない）
    const blockers = [battle.blockerInstanceId, battle.coBlockerInstanceId]
        .filter((id): id is string => id !== null && id !== undefined)
        .flatMap((id) => {
            const found = findCombatant(state.players[blockerPid], id)
            return found !== undefined ? [found] : []
        })
    return { attackerPid, defenderPid, blockerPid, attacker, blocker: blockers[0], blockers }
}

// ブロックされなかった同時アタッカー全員（1〜2体）のライフ減少を開始する（true＝開始した）
function startCoAttackersLifeDamage(state: GameState, attackerPid: PlayerId, coAttackerLifeOnly: boolean): boolean {
    if (!state.battle || state.battle.coAttackerLifeDone) return false
    const coAttackers = (state.battle.coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(state.players[attackerPid], id))
        .filter((s): s is CardInstance => s !== undefined)
    if (coAttackers.length === 0) return false
    state.battle.coAttackerLifeDone = true
    if (coAttackers.length >= 2) {
        state.battle.coAttackDeferredLifeBursts = []
        if (state.interactiveTargets) {
            const ids = coAttackers.map((a) => a.instanceId)
            requestChoice(
                state,
                attackerPid,
                "先に相手のライフを減らすスピリットを選んでください",
                ids,
                false,
                { type: "chooseCoAttackLifeOrderInternal", attackerPid, ids, ...(coAttackerLifeOnly ? { coAttackerLifeOnly: true as const } : {}) },
                coAttackers[0]!,
                "target",
                undefined,
                state.turnPlayer,
            )
            return true
        }
        state.battle.coAttackLifeQueue = coAttackers.slice(1).map((a) => a.instanceId)
    }
    resolveLifeDamageFor(state, attackerPid, coAttackers[0]!, false, coAttackerLifeOnly)
    return true
}

// ブロック成立後のバトル解決：BP比較で敗者を破壊（同値は相打ち）
// 前半（ここ）は「バトル解決時」誘発（TIMING_CHART ＞５の前）まで。BP比較以降は compareBattle
export function resolveBattle(state: GameState): void {
    if (!state.battle) return
    const { attackerPid, defenderPid, blockerPid, attacker, blocker, blockers } = battlersOf(state)

    if (!attacker || !blocker) {
        // 同時アタックでブロックされた側（またはブロッカー）がフラッシュ中に場を離れても、
        // ブロックされなかった残りのアタッカーがいればその分のライフ減少は行う
        if (startCoAttackersLifeDamage(state, attackerPid, false)) return
        endBattleWithoutBlocker(state, attackerPid, blockerPid, attacker)
        return
    }

    // 直前のバトル解決の記録をリセット（魔界七将デストロード：coreGain countCounter "lastBattleDestroyedCores"）
    state.lastBattleDestroyedCores = 0
    // 直前のバトル解決の記録をリセット（魔界伯爵ヴィール：exhaust の filter.sameLevelAsBattleLoser）
    state.lastBattleDestroyedLevel = 0
    // 「BPを比べ相手のスピリットだけを破壊した」ときの破壊された側の色・系統
    // （TargetFilter.sameColorAsBattleLoser / sameFamilyAsBattleLoser。ドヴェルグ／ニーベルングリング）
    state.lastBattleDestroyedColors = []
    delete state.lastBattleDestroyedInstanceId
    delete state.lastBattleDestroyedCardId
    state.lastBattleDestroyedFamilies = []
    state.lastBattleDestroyedBp = 0
    state.lastBattleDestroyedCost = 0
    // 【地鳴】の減算記録も次のバトルに持ち越さない（onBattleEnd 発火の直前に値を確定させる）
    state.lastBattleBlockerTrashCost = 0

    // ブロッカーの疲労（と「ブロックしても疲労しない」の判定）はブロック宣言時に済んでいる（exhaustDeclaredBlocker）
    // 【暴風】を『このスピリットのブロック時』へ差し替える継続付与（BS07大風車の丘Lv2）。
    // 本来は「アタックしてブロックされたとき」だが、これがある間はブロックした側が発揮する。
    // 疲労させられるのはアタッカー側で、既に疲労しているアタッカー自身は除く（excludeTarget）
    if (blockerPid === defenderPid && hasBofuOnBlock(state, defenderPid)) {
        for (const b of blockers) {
            const count = bofuCountFor(state, defenderPid, b)
            if (count > 0) {
                resolveAction(
                    state,
                    defenderPid,
                    b,
                    { type: "exhaust", count, chooserIsTarget: true, excludeTarget: true },
                    attacker.instanceId,
                )
            }
        }
    }
    // 疲労誘発でアタッカー／ブロッカーが消滅したらバトルは成立しない（BS05藍紫の虚空Lv1のような
    // 「疲労したときコアを置く」効果は、ブロックの疲労でも発火してその場で消滅させうる）
    if (state.winner) return
    if (
        !findCombatant(state.players[attackerPid], attacker.instanceId) ||
        blockers.every((b) => !findCombatant(state.players[blockerPid], b.instanceId))
    ) {
        clearBattle(state)
        return
    }
    // 「バトル解決時」：BP比較の前に、バトルしている2体の誘発を1つの列にして解決する（同時発揮はターンプレイヤーが順を決める。
    // BP は解決時の値で見る＝フラッシュで下がっても発揮する。Q4805・Q16693）。ブロックされなかったアタックには来ない
    // （相手のスピリットが居ないので、バトル相手を条件にする効果はどれも発揮しない）
    const items: CollectedTrigger[] = []
    fireTrigger(state, attackerPid, attacker, "onBattleResolve", "attacker", blocker.instanceId, undefined, undefined, undefined, undefined, items)
    for (const b of blockers) {
        fireTrigger(state, blockerPid, b, "onBattleResolve", "blocker", attacker.instanceId, undefined, undefined, undefined, undefined, items)
    }
    // 「バトル解決時」のフィールド誘発（BS28-070）：onBattleResolve と同じ items に積み、順番はターンプレイヤーが決める。
    // ブロックされなかったアタックには流さない（ここはブロッカーがいる場合だけ）
    fireFieldEventTriggers(state, attackerPid, "ownSpiritBattleResolve", { pid: attackerPid, inst: attacker }, instColors(attacker), blocker.instanceId, undefined, undefined, undefined, undefined, undefined, undefined, items)
    for (const b of blockers) {
        fireFieldEventTriggers(state, blockerPid, "ownSpiritBattleResolve", { pid: blockerPid, inst: b }, instColors(b), attacker.instanceId, undefined, undefined, undefined, undefined, undefined, undefined, items)
    }
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "battleResolveStart" }])
        return
    }
    // atBattleResolve の予約（BS25-X05）。『バトル解決時』誘発の後、BP を比べる前に解決する（Q19168）。
    // 予約でブロッカーが場を離れたら、下の compareBattle がブロッカー不在の終わり方を拾う
    resolveBattleResolveActions(state)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "battleResolveStart" }])
        return
    }
    compareBattle(state)
}

// 「バトル解決時」誘発が中断したあとの続き（drainResumeStack から呼ぶ）。誘発で2体のどちらかが場を離れていたら BP を比べない
export function resumeBattleCompare(state: GameState): void {
    if (!state.battle) return
    // atBattleResolve の予約が残っていたら、続きを解決してから BP を比べる
    resolveBattleResolveActions(state)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "battleResolveStart" }])
        return
    }
    compareBattle(state)
}

function compareBattle(state: GameState): void {
    if (!state.battle) return
    const { attackerPid, defenderPid, blockerPid, attacker, blocker, blockers } = battlersOf(state)
    // 同時アタックで1体がブロックされたとき（Q23002・Q23007）：
    // ステップ5の中で「ブロックされなかった残りのアタッカーのライフ減少（および派生効果・バースト）」を先に解決し、
    // その結果のBPと場の残り方を見てからステップ6の破壊へ進む
    if (startCoAttackersLifeDamage(state, attackerPid, true)) return
    if (!attacker || !blocker) {
        if (!state.winner && state.battle.tosshin?.nextTargetId !== undefined) {
            fireQueuedDestroyBursts(state)
            applyDeclaredBursts(state, true)
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "battleResolveStart" }])
                return
            }
            if (!state.winner && tryTosshinChainBlock(state)) return
        }
        endBattleWithoutBlocker(state, attackerPid, blockerPid, attacker)
        return
    }
    const attackerColors = instColors(attacker)
    // 「BPを比べずブロックされなかったものとして扱う」＝ライフに通る。どちらも破壊されず、
    // ブロッカーは疲労したまま場に残る（BS09_PLAN.md §4。2026-08-14 ユーザー確認）。
    // 【連刃】ではバトル全体をブロックされなかったものとして扱う（どちらか1体で条件を満たせばよい）
    const unblockedFor = (b: CardInstance) =>
        (state.battle!.treatAsUnblocked ?? []).find(
            (when) =>
                when === "always" ||
                (when === "blockerLevel1" && currentLevel(b).level === 1) ||
                (when === "levelAtLeastBlocker" && currentLevel(attacker).level >= currentLevel(b).level) ||
                (typeof when === "object" &&
                    ("blockerMaxBp" in when
                        ? effectiveBp(state, blockerPid, b) <= when.blockerMaxBp
                        : "blockerMaxLevel" in when
                        ? currentLevel(b).level <= when.blockerMaxLevel
                        : "blockerMinCost" in when
                        ? instAllCosts(b).some((cost) => cost >= when.blockerMinCost)
                        : // 発生源が既に場にいなければ効かない（「このスピリットよりBPの低い」のこのスピリットがいないため）
                          (() => {
                              const src = findSpiritAny(state, when.selfInstanceId)
                              return src !== null && effectiveBp(state, blockerPid, b) < effectiveBp(state, src.pid, src.inst)
                          })())),
        )
    if (blockers.some((b) => unblockedFor(b) !== undefined)) {
        log(state, `${getCard(attacker.cardId).name}：BPを比べずブロックされなかったものとして扱う。`)
        resolveLifeDamage(state)
        return
    }
    for (const b of blockers) reserveBlockerDestroyByEntries(state, attackerPid, attacker, blockerPid, b)
    // 果て無き地平線Lv1：バトルのBP比較のときだけ、Lv1スピリットがLv2BPを使う（battleBp が差分を足す）
    const attackerBp = battleBp(state, attackerPid, attacker)
    // バトルによる破壊コンテキストに載せる「破壊した側（勝者）」のレベル（子供部屋 午前0時の
    // byBattleKillerLevel判定用）。命名はattackerColorと同じく歴史的なもので、実際は勝者側の値
    const attackerLevel = currentLevel(attacker).level

    // エンジェルボイス：バトル解決時、BPの代わりにLvを比較する（Lvが低い方が破壊される。同Lvは相打ち）
    const battleContents = timedBattleContents(state)
    const compareBy = (by: "level" | "cores" | "cost") => battleContents.some((c) => c.type === "compareBy" && c.by === by)
    // チェンジリング：指定した個体のBPを、その陣営のバトルしている個体のBPのかわりに比べる
    const bpStandIn = (pid: PlayerId): number | undefined => {
        for (const c of battleContents) {
            if (c.type !== "compareBy" || c.by !== "instanceBp" || c.forPid !== pid || c.instanceId === undefined) continue
            const found = findSpiritAny(state, c.instanceId)
            if (found) return battleBp(state, found.pid, found.inst)
        }
        return undefined
    }
    const compareByLevel = compareBy("level")
    if (compareByLevel) {
        log(state, "バトル解決：BPの代わりにLvを比較する。")
    }
    // イマジンフィールド：バトル解決時、BPの代わりにコアの数を比較する（コアが少ない方が破壊される。同数は相打ち）
    const compareByCores = compareBy("cores")
    if (compareByCores) {
        log(state, "バトル解決：BPの代わりにコアの数を比較する。")
    }
    // ノックアウト：バトル解決時、BPの代わりにコストを比較する（コストが低い方が破壊される。同コストは相打ち）
    const compareByCost = compareBy("cost")
    if (compareByCost) {
        log(state, "バトル解決：BPの代わりにコストを比較する。")
    }
    // swapBattleBp（BS17-082・BS35-097）：BPを比べるときだけ入れ替える。ログ・破壊記録の BP は実際の値のまま
    // バトルしている当事者のどちらかがこの効果を受けない耐性を持つ場合は入れ替え自体が不発（Q25483）
    const swapRecords = !compareByLevel && !compareByCores && !compareByCost
        ? state.timedEffects.filter((r) => r.target.kind === "battle" && r.content.some((c) => c.type === "swapBattleBp"))
        : []
    const timedInvert = battleContents.some((c) => c.type === "invertBattleWinner")
    const attackerInvert = activeConstraints(state, attackerPid, attacker).find((c) => c.type === "invertBattleWinner")
    const invert = timedInvert || attackerInvert !== undefined
    const invertSpiritsOnly = !timedInvert && attackerInvert?.spiritsOnly === true
    if (state.battle.skipBpCompare) {
        log(state, "バトル解決：BPを比べずにバトルを終了させる。")
    }

    // 【連刃】ではブロッカーごとに独立に比べる（Q934・Q935）。compareBy／swap／invert もペアごとに同じく効く
    const pairs = blockers.map((b) => {
        const blockerBp = battleBp(state, blockerPid, b)
        const blockerLevel = currentLevel(b).level
        log(
            state,
            `${getCard(b.cardId).name}（BP${blockerBp}）が${getCard(attacker.cardId).name}（BP${attackerBp}）をブロック！`,
        )
        const swapBp = swapRecords.some((r) => {
            const attempt: EffectAttempt = {
                op: "other",
                scope: "area",
                actorPid: r.ownerPid,
                sourceType: r.sourceType ?? "magic",
                ...(r.sourceColors !== undefined ? { sourceColors: r.sourceColors } : {}),
                ...(r.sourceCardId !== undefined ? { sourceCardId: r.sourceCardId } : {}),
            }
            const attResisted = resistanceAgainst(state, attackerPid, attacker, attempt)
            if (attResisted) {
                log(state, `${getCard(attacker.cardId).name}は効果を受けなかったためBPは入れ替わらなかった（${attResisted.label}）。`)
                return false
            }
            const blkResisted = resistanceAgainst(state, blockerPid, b, attempt)
            if (blkResisted) {
                log(state, `${getCard(b.cardId).name}は効果を受けなかったためBPは入れ替わらなかった（${blkResisted.label}）。`)
                return false
            }
            return true
        })
        const attackerValue = compareByLevel
            ? currentLevel(attacker).level
            : compareByCores
              ? attacker.cores
              : compareByCost
                ? getCard(attacker.cardId).cost
                : swapBp
                  ? blockerBp
                  : (bpStandIn(attackerPid) ?? attackerBp)
        const blockerValue = compareByLevel
            ? currentLevel(b).level
            : compareByCores
              ? b.cores
              : compareByCost
                ? getCard(b.cardId).cost
                : swapBp
                  ? attackerBp
                  : (bpStandIn(blockerPid) ?? blockerBp)
        // ＞５：BP比較で勝敗（＝どちらが破壊されるか）が確定する。『BPを比べ相手のスピリットだけを破壊したとき』は
        // ＞６の敗者の破壊待機の列で解決し、先に「フィールドに残る」が解決したら発揮しない（docs/design/TIMING_CHART.md §2）
        // 器AV：BS13-082ペガサスフラップ「BPを比べずにバトルを終了させる」。BP比較自体を飛ばし、
        // どちらも破壊されない（勝敗が付かない＝onBattleWin/onBattleLose/fireBattleWonTriggersも発火しない）
        const rawOutcome: BattleOutcome = state.battle!.skipBpCompare
            ? "none"
            : attackerValue > blockerValue
                ? "attackerWins"
                : attackerValue < blockerValue
                  ? "blockerWins"
                  : "mutual"
        // invertBattleWinner（P070カオティック・リクゴー／BSC22-044牛霊スモゥグ）＝勝敗を反転し、値が高い方を破壊する
        // spiritsOnly（Q11740・Q11741）：アルティメットは破壊されず、スピリット側だけが破壊される
        const outcome: BattleOutcome = (() => {
            if (!invert || rawOutcome === "none") return rawOutcome
            if (invertSpiritsOnly) {
                const destroyAttacker = attackerValue >= blockerValue && instKind(attacker) !== "ultimate"
                const destroyBlocker = blockerValue >= attackerValue && instKind(b) !== "ultimate"
                return destroyAttacker && destroyBlocker
                    ? "mutual"
                    : destroyBlocker
                      ? "attackerWins"
                      : destroyAttacker
                        ? "blockerWins"
                        : "none"
            }
            return rawOutcome === "attackerWins"
                ? "blockerWins"
                : rawOutcome === "blockerWins"
                  ? "attackerWins"
                  : rawOutcome
        })()
        return { inst: b, bp: blockerBp, level: blockerLevel, outcome }
    })
    const first = pairs[0]!
    const co = pairs[1]
    // 破壊直前の記録は、破壊された側が1体のときの従来どおり。【連刃】で複数破壊されるときは
    // 最初に破壊されたブロッカーの値を残す（記録は1体ぶんしか持てない）
    const destroyedBlocker = pairs.find((pair) => pair.outcome === "attackerWins")
    if (destroyedBlocker) {
        // BPを比べ相手のスピリットだけを破壊：破壊直前のブロッカーのコア数・Lvを記録（魔界七将デストロードLv2／魔界伯爵ヴィールLv3）
        state.lastBattleDestroyedCores = destroyedBlocker.inst.cores
        state.lastBattleDestroyedInstanceId = destroyedBlocker.inst.instanceId
        state.lastBattleDestroyedCardId = destroyedBlocker.inst.cardId
        state.lastBattleDestroyedLevel = destroyedBlocker.level
        state.lastBattleDestroyedColors = instColors(destroyedBlocker.inst)
        state.lastBattleDestroyedFamilies = [...getCard(destroyedBlocker.inst.cardId).family]
        // 破壊直前の実効BP（TargetFilter.sameBpAsBattleLoser。BS03熾烈極める最前線Lv2）
        state.lastBattleDestroyedBp = destroyedBlocker.bp
        // 破壊直前のコスト（mill の countCounter:"lastBattleDestroyedCost" が読む。BS06名誉ある御前試合）
        state.lastBattleDestroyedCost = getCard(destroyedBlocker.inst.cardId).cost
    } else if (pairs.some((pair) => pair.outcome === "blockerWins")) {
        // 破壊直前のアタッカーのコア数も同様に記録する（BS10ヘッジボルグ：role制限なしでattacker/blocker両方から発火する）
        state.lastBattleDestroyedCores = attacker.cores
        state.lastBattleDestroyedInstanceId = attacker.instanceId
        state.lastBattleDestroyedCardId = attacker.cardId
        state.lastBattleDestroyedLevel = attackerLevel
        state.lastBattleDestroyedColors = instColors(attacker)
        state.lastBattleDestroyedFamilies = [...getCard(attacker.cardId).family]
        state.lastBattleDestroyedBp = attackerBp
        state.lastBattleDestroyedCost = getCard(attacker.cardId).cost
    }

    driveBattleResolution(state, {
        kind: "battleResolve",
        step: 1,
        attackerPid,
        defenderPid,
        attackerInstanceId: attacker.instanceId,
        blockerInstanceId: first.inst.instanceId,
        ...(blockerPid !== defenderPid ? { blockerPid } : {}),
        outcome: first.outcome,
        attackerColors,
        blockerColors: instColors(first.inst),
        attackerLevel,
        blockerLevel: first.level,
        attackerJugeki: spiritHasKeywordOrLabel(state, attackerPid, attacker, "jugeki"),
        attackerBp,
        blockerBp: first.bp,
        // ＞６に入る直前の写し。破壊されると場から消えるが、『相手のスピリットに破壊されたとき』や
        // ログのカード名は破壊後にも参照する（destroySpirit と同じく、コア数は破壊直前の値）
        attackerSnapshot: { ...attacker, coresAtDestruction: attacker.cores },
        blockerSnapshot: { ...first.inst, coresAtDestruction: first.inst.cores },
        ...(co !== undefined
            ? {
                  coBlockerInstanceId: co.inst.instanceId,
                  coOutcome: co.outcome,
                  coBlockerColors: instColors(co.inst),
                  coBlockerLevel: co.level,
                  coBlockerBp: co.bp,
                  coBlockerSnapshot: { ...co.inst, coresAtDestruction: co.inst.cores },
              }
            : {}),
        ...(state.battle.renjin ? { renjin: true as const } : {}),
    })
}

type BattleOutcome = "attackerWins" | "blockerWins" | "mutual" | "none"
type BattleResolveFrame = Extract<ResumeFrame, { kind: "battleResolve" }>

// バトル解決の最終ステップ番号（runBattleStep の switch と対応）
const BATTLE_LAST_STEP = 14

// ＞６（破壊処理）〜＞７（バトル終了宣言）を1ステップずつ進める。
// **1ステップ＝中断しうる呼び出し1つ**にしてあるので、選択待ちが立ったら
// 次のステップ番号を battleResolve フレームに載せて抜ければよい
// （続きは drainResumeStack が resumeBattleResolution 経由で回す）。
// docs/design/TIMING_CHART.md ／ docs/design/RESUME_STACK.md §7
const BURST_STEP = 5
function driveBattleResolution(state: GameState, frame: BattleResolveFrame): void {
    for (let step = frame.step; step <= BATTLE_LAST_STEP; step++) {
        runBattleStep(state, frame, step)
        if (state.pendingChoice) {
            // step 5（バースト）と step 11（atBattleEnd の予約）は、途中で止まったら同じ step から続ける。
            // 先へ進めると、宣言したバーストの適用や予約の残りがバトル終了の後になる
            pushResumeFrames(state, [{ ...frame, step: step === BURST_STEP || step === 11 ? step : step + 1 }])
            return
        }
        // 【突進】（BS36-X06。Q5954・Q5966）：破壊処理と破壊後バーストをすべて解決した後、バトル終了より前にブロック宣言へ戻る
        if (step === BURST_STEP && !state.winner && tryTosshinChainBlock(state)) return
    }
}

// 中断されていたバトル解決の続き（drainResumeStack から呼ぶ）
export function resumeBattleResolution(state: GameState, frame: BattleResolveFrame): void {
    driveBattleResolution(state, frame)
}

// バトル解決の1ステップ。**中断（pendingChoice）は呼び出し元 driveBattleResolution が見る**ので、
// ここでは元の解決順にある `!state.winner` ガードだけを保つ
function runBattleStep(state: GameState, f: BattleResolveFrame, step: number): void {
    const attackerPid = f.attackerPid
    const defenderPid = f.defenderPid ?? battleSides(state).defenderPid
    // 強制ブロック（exhaustAndForceBlock）ではブロッカーがアタッカーと同じ陣営になる。
    // そのバトルは「相手のスピリット」との戦いではないので、相手を条件にする勝敗の誘発・呪撃は発揮しない（2026-10-23 ユーザー裁定）
    const blockerPid = f.blockerPid ?? defenderPid
    const sameSide = blockerPid === attackerPid
    // 破壊された個体は場から消えるので、生存していれば実体を、していなければ写しを使う
    const attacker =
        findCombatant(state.players[attackerPid], f.attackerInstanceId) ?? f.attackerSnapshot
    const blocker = findCombatant(state.players[blockerPid], f.blockerInstanceId) ?? f.blockerSnapshot
    const attackerContext: DestroyContext = {
        sourcePid: attackerPid,
        sourceType: "spirit",
        battle: {
            attackerColors: f.attackerColors,
            attackerLevel: f.attackerLevel,
            attackerBp: f.attackerBp,
            ...(instKind(attacker) === "ultimate" ? { byUltimate: true as const } : {}),
            ...(f.renjin ? { renjin: true as const } : {}),
        },
    }
    const blockerContext: DestroyContext = {
        sourcePid: blockerPid,
        sourceType: "spirit",
        battle: {
            attackerColors: f.blockerColors,
            attackerLevel: f.blockerLevel,
            attackerBp: f.blockerBp,
            ...(instKind(blocker) === "ultimate" ? { byUltimate: true as const } : {}),
        },
    }
    // 【連刃】のペア（アタッカー対ブロッカー）。2体目が無ければ1ペアで現行どおり
    const coBlocker =
        f.coBlockerInstanceId !== undefined
            ? (findCombatant(state.players[blockerPid], f.coBlockerInstanceId) ?? f.coBlockerSnapshot!)
            : undefined
    const pairs = [
        { instanceId: f.blockerInstanceId, inst: blocker, outcome: f.outcome, context: blockerContext, colors: f.blockerColors },
        ...(coBlocker !== undefined && f.coBlockerInstanceId !== undefined
            ? [{
                  instanceId: f.coBlockerInstanceId,
                  inst: coBlocker,
                  outcome: f.coOutcome ?? "none" as const,
                  colors: f.coBlockerColors ?? [],
                  context: {
                      sourcePid: blockerPid,
                      sourceType: "spirit" as const,
                      battle: {
                          attackerColors: f.coBlockerColors ?? [],
                          ...(f.coBlockerLevel !== undefined ? { attackerLevel: f.coBlockerLevel } : {}),
                          ...(f.coBlockerBp !== undefined ? { attackerBp: f.coBlockerBp } : {}),
                          ...(instKind(coBlocker) === "ultimate" ? { byUltimate: true as const } : {}),
                      },
                  } satisfies DestroyContext,
              }]
            : []),
    ]

    switch (step) {
        // ＞６：破壊処理。相打ちは**同時破壊**なので1つのバッチにまとめる
        // （復活の確認が2体に出るなら、バッチがターンプレイヤーに順番を聞く。TIMING_CHART.md §0-3）。
        // 破壊元は対象ごとに違う（ブロッカーを破壊したのはアタッカー、その逆も同様）ため context も対象ごとに渡す
        case 1: {
            if (pairs.every((pair) => pair.outcome === "none")) return
            // 26RBS03-036：BP比べでは破壊されない個体はバッチから外す（相打ちなら相手側だけ破壊）
            // 【転神】（Q1170・Q1175・Q1192）：創界神ネクサス以外とのBP比べでは破壊されず場に残る。創界神ネクサスどうしならBPの低い方（同じなら両方）が破壊される
            const guarded = (pid: PlayerId, id: string, opp: CardInstance): boolean => {
                const s = findCombatant(state.players[pid], id)
                if (s === undefined) return false
                if (isTenshin(s) && getCard(opp.cardId).nexusKind !== "grandwalker") return true
                return destroyDenial(state, { ownerPid: pid, target: s, cause: "bpCompare" }) !== null
            }
            // 【連刃】では最大3体（アタッカー＋ブロッカー2体）の同時破壊（Q934・Q935）。
            // アタッカーはどちらかに負けるか相打てば破壊され、ブロッカーは各自の比較で決まる
            const destroyedBlockers = pairs.filter(
                (pair) => (pair.outcome === "attackerWins" || pair.outcome === "mutual") && !guarded(blockerPid, pair.instanceId, attacker),
            )
            const beatingBlockers = pairs.filter((pair) => pair.outcome === "blockerWins" || pair.outcome === "mutual")
            const attackerDestroyed = beatingBlockers.some((pair) => !guarded(attackerPid, f.attackerInstanceId, pair.inst))
            const winningBlocker = pairs.find((pair) => pair.outcome === "blockerWins")
            const beatingBlocker = beatingBlockers.find((pair) => !guarded(attackerPid, f.attackerInstanceId, pair.inst)) ?? beatingBlockers[0]
            // 【転神】どうしのBP比べで破壊された創界神ネクサスは、destroyTargetsBatch ではなく創界神の破壊処理（コアはボイド、ソウルコアはリザーブ）を通す（Q1192）
            const destroyedTenshinBlockers = destroyedBlockers.filter((pair) => isTenshin(pair.inst))
            const destroyedBattlerBlockers = destroyedBlockers.filter((pair) => !isTenshin(pair.inst))
            // 【連刃】で破壊した相手スピリット（X01-3 の集計。アルティメットは数えない）
            const renjinDestroyedIds = destroyedBattlerBlockers
                .filter((pair) => instKind(pair.inst) === "spirit")
                .map((pair) => pair.instanceId)
            const batch: { pid: PlayerId; instanceId: string; context: DestroyContext }[] = destroyedBattlerBlockers.map((pair) => ({
                pid: blockerPid,
                instanceId: pair.instanceId,
                context: {
                    ...attackerContext,
                    ...(pair.outcome === "attackerWins" ? { battleLoser: true as const } : {}),
                    ...(sameSide
                        ? {}
                        : {
                              // アタッカー自身も破壊されるなら「だけを破壊したとき」は出さない（Q935）
                              ...(pair.outcome === "attackerWins" && !attackerDestroyed
                                  ? { battleWinner: { pid: attackerPid, instanceId: f.attackerInstanceId, role: "attacker" as const } }
                                  : {}),
                              battleOpponent: { pid: attackerPid, instanceId: f.attackerInstanceId },
                          }),
                    ...(f.renjin && renjinDestroyedIds.length > 0
                        ? { renjinDestroyed: { attackerPid, attackerInstanceId: f.attackerInstanceId, destroyedSpiritIds: renjinDestroyedIds } }
                        : {}),
                },
            }))
            const attackerIsTenshinDestroyed = attackerDestroyed && isTenshin(attacker)
            if (attackerDestroyed && !attackerIsTenshinDestroyed && beatingBlocker !== undefined) {
                batch.push({
                    pid: attackerPid,
                    instanceId: f.attackerInstanceId,
                    context: {
                        ...beatingBlocker.context,
                        ...(winningBlocker !== undefined ? { battleLoser: true as const } : {}),
                        ...(sameSide
                            ? {}
                            : {
                                  // 勝ったブロッカー側の「だけを破壊したとき」は、もう1体が破壊されていても出る（Q935）
                                  ...(winningBlocker !== undefined
                                      ? { battleWinner: { pid: blockerPid, instanceId: winningBlocker.instanceId, role: "blocker" as const } }
                                      : {}),
                                  battleOpponent: { pid: blockerPid, instanceId: beatingBlocker.instanceId },
                              }),
                    },
                })
            }
            for (const pair of destroyedTenshinBlockers) {
                if (leaveGrandwalkerToTrash(state, blockerPid, pair.inst, `${getCard(attacker.cardId).name}とのバトル`, false, !sameSide)) {
                    notifyOwnGrandwalkerDestroyed(state, blockerPid, pair.inst)
                }
            }
            if (attackerIsTenshinDestroyed && beatingBlocker !== undefined) {
                if (leaveGrandwalkerToTrash(state, attackerPid, attacker, `${getCard(beatingBlocker.inst.cardId).name}とのバトル`, false, !sameSide)) {
                    notifyOwnGrandwalkerDestroyed(state, attackerPid, attacker)
                }
            }
            if (batch.length > 0) destroyTargetsBatch(state, destroyedBattlerBlockers.length > 0 ? attackerPid : blockerPid, batch, undefined, undefined, true)
            return
        }
        // 勝敗を条件にする誘発（勝者側の「BPを比べ相手のスピリットだけを破壊したとき」、敗者側の「〜に破壊されたとき」）は、
        // step 1 の敗者の破壊待機の列で解決する（battleOutcomeTriggers.ts。2026-11-14 ユーザー確認。#554）
        case 3: {
            if (state.winner || sameSide) return
            const mutualPairs = pairs.filter((pair) => pair.outcome === "mutual")
            const attackerDestroyedBlocker = pairs.some((pair) => pair.outcome === "attackerWins" || pair.outcome === "mutual")
            const attackerWasDestroyed = pairs.some((pair) => pair.outcome === "blockerWins" || pair.outcome === "mutual")
            // 相打ちは同時破壊なので、どちらの onBattleDestroy も（破壊後の写しから）発揮する。
            // 【連刃】で勝ちと負けが混ざる場合も、アタッカー自身が破壊されていれば
            // 「だけを破壊したとき」の収集を通らないので、ここで onBattleDestroy を出す
            // 種別の既定判定（「相手のスピリットだけを破壊したとき」）のために、相手の id と写しも渡す
            // （この時点では相手は場から離れているので、id では引き直せない）
            if (attackerDestroyedBlocker && attackerWasDestroyed) {
                const partner = pairs.find((pair) => pair.outcome === "attackerWins" || pair.outcome === "mutual")!
                fireTrigger(state, attackerPid, attacker, "onBattleDestroy", "attacker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, partner.instanceId, partner.inst)
            }
            for (const pair of mutualPairs) {
                fireTrigger(state, blockerPid, pair.inst, "onBattleDestroy", "blocker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, f.attackerInstanceId, attacker)
            }
            return
        }
        // 破壊後バースト：バトルの破壊（step 1）に伴う解決（敗北側・勝利側のバトルの誘発）をすべて終えてから発動を確認する
        // （BURST.md §1.4「発動条件に伴う解決をすべて処理してから」。2026-11-14 ユーザー確認。#536）
        case 5: {
            fireQueuedDestroyBursts(state)
            applyDeclaredBursts(state, true)
            return
        }
        // ＞７：【呪撃】。アタッカーが現レベルで持つなら、ブロッカーが（BP比較の結果に関わらず）
        // まだフィールドにいる場合にバトル終了時に破壊する。ブロッカー側の呪撃は発動しない。
        // アタッカー自身がBP比較で破壊されていても発動する。
        // ＞６で「フィールドに残る」を使って生き残った個体もここでは対象になる（TIMING_CHART.md §2）
        case 6: {
            // BS06カウンターカース：【呪撃】の発揮タイミングを『ブロック時』へ**差し替える**。
            // 差し替えが効いている側はアタック時に発揮しなくなり、代わりにブロック時に発揮する
            const attackerJugekiReplaced = hasJugekiOnBlockReplace(state, attackerPid)
            if (sameSide || !(f.attackerJugeki ?? spiritHasKeywordOrLabel(state, attackerPid, attacker, "jugeki")) || attackerJugekiReplaced) return
            // 対象は「ブロックした相手のスピリット」。【連刃】では2体とも対象で、耐性はこの時点でそれぞれ判定する
            // （確定規則94行・155行。アルティメットがブロックしたときはその体には発揮しない。#981 確定、BSC15-002）
            const targets = pairs.flatMap((pair) => {
                const stillOnField = findBattler(state.players[blockerPid], pair.instanceId)
                if (!stillOnField || instKind(stillOnField) === "ultimate") return []
                if (hasArmorAgainst(state, stillOnField, f.attackerColors)) {
                    log(state, `${getCard(pair.inst.cardId).name}は装甲によって【呪撃】を防いだ。`)
                    return []
                }
                return [stillOnField]
            })
            if (targets.length === 0) return
            log(
                state,
                `${getCard(attacker.cardId).name}の【呪撃】：${targets.map((t) => getCard(t.cardId).name).join("・")}を破壊した。`,
            )
            const jugekiEntry = getCard(attacker.cardId).effects.find(
                (e) => e.kind === "keyword" && e.keyword === "jugeki" && effectActiveAtLevel(e.levels, f.attackerLevel),
            )
            if (jugekiEntry) noteCoverage(jugekiEntry, "keyword")
            // 合体中のブレイヴが【呪撃】を持つ場合は attacker.cardId の効果にエントリが無いので、
            // ブレイヴ側のエントリもここで記録する（BS19-069【合体中】【呪撃】）。
            // ＞６の破壊で合体がすでに解けていることがあるので、参照から実体を引き直す
            for (const ref of attacker.braveRefs ?? []) {
                const brave = findInstanceAnywhere(state, ref.instanceId)
                if (brave) noteKeyword(getCard(brave.cardId).effects, "jugeki")
            }
            // 魔影街Lv1：破壊の直前に、そのスピリット上のコアをボイドへ（リザーブに戻らなくなる）
            for (const target of targets) applyJugekiCoreToVoid(state, attackerPid, blockerPid, target)
            destroyTargetsBatch(state, attackerPid, targets.map((target) => ({
                pid: blockerPid,
                instanceId: target.instanceId,
                context: {
                    sourcePid: attackerPid,
                    sourceType: "spirit" as const,
                    battle: { attackerColors: f.attackerColors, attackerLevel: f.attackerLevel, jugekiBy: f.attackerInstanceId },
                },
            })))
            return
        }
        // BS06カウンターカース：差し替えが効いている側では、**ブロッカー**の【呪撃】が
        // バトルした相手（＝アタッカー）をバトル終了時に破壊する
        case 7: {
            if (sameSide || !hasJugekiOnBlockReplace(state, defenderPid)) return
            const attackerStill = findBattler(state.players[attackerPid], f.attackerInstanceId)
            if (!attackerStill) return
            if (instKind(attackerStill) === "ultimate") return // 対象はスピリットのみ（上と同じ）
            // 【連刃】ではブロッカーごとに判定し、どれか1体の【呪撃】が通ればアタッカーを破壊する
            for (const pair of pairs) {
                if (!spiritHasKeywordOrLabel(state, blockerPid, pair.inst, "jugeki")) continue
                if (hasArmorAgainst(state, attackerStill, pair.colors)) {
                    log(state, `${getCard(attacker.cardId).name}は装甲によって【呪撃】を防いだ。`)
                    continue
                }
                log(
                    state,
                    `${getCard(pair.inst.cardId).name}の【呪撃】（ブロック時）：${getCard(attacker.cardId).name}を破壊した。`,
                )
                applyJugekiCoreToVoid(state, defenderPid, attackerPid, attackerStill)
                destroyTargetsBatch(state, defenderPid, [
                    {
                        pid: attackerPid,
                        instanceId: f.attackerInstanceId,
                        context: {
                            sourcePid: defenderPid,
                            sourceType: "spirit",
                            battle: { attackerColors: pair.colors, attackerLevel: pair.instanceId === f.blockerInstanceId ? f.blockerLevel : (f.coBlockerLevel ?? f.blockerLevel), jugekiBy: pair.instanceId },
                        },
                    },
                ])
                return
            }
            return
        }
        // ＞７：「バトル終了後に破壊する」の予約（BattleState.endBattleDestroy）。
        // 【呪撃】と同じ＞７に置く（2026-08-16 ユーザー確認。BS01-104 千本槍の古戦場Lv2）。
        // 破壊は destroyTargetsBatch へまとめて渡す（1体ずつ復活の確認で中断しうるが、
        // バッチ自身が再開フレームを持つので途中の予約が落ちない）。
        // 発生源が既に場を離れていても予約は消えない（発揮はコストを払った時点で成立している）ので、
        // 装甲・効果耐性の判定には予約時に控えた色と種別を使う
        case 8: {
            const reservations = state.battle?.endBattleDestroy ?? []
            if (reservations.length === 0) return
            // 予約は一度きり。ここで消してから解決する（同じステップに戻ってきても二重に破壊しない）
            if (state.battle) delete state.battle.endBattleDestroy
            const batch: { pid: PlayerId; instanceId: string; context?: DestroyContext }[] = []
            for (const entry of reservations) {
                const found = findSpiritAny(state, entry.targetInstanceId)
                if (!found) continue
                const attempt: EffectAttempt = {
                    op: "destroy",
                    scope: "targeted",
                    actorPid: entry.sourcePid,
                    sourceType: entry.sourceType ?? "nexus",
                    sourceColors: entry.sourceColors,
                }
                const resisted = resistanceAgainst(state, found.pid, found.inst, attempt)
                if (resisted) {
                    log(
                        state,
                        `${getCard(found.inst.cardId).name}はバトル終了後の破壊を受けなかった（${resisted.label}）。`,
                    )
                    continue
                }
                batch.push({
                    pid: found.pid,
                    instanceId: found.inst.instanceId,
                    context: {
                        sourcePid: entry.sourcePid,
                        sourceType: entry.sourceType ?? "nexus",
                        sourceColors: entry.sourceColors,
                    },
                })
            }
            if (batch.length > 0) destroyTargetsBatch(state, attackerPid, batch)
            return
        }
        // onBattleEnd 誘発：バトル参加者（アタッカー・ブロッカー）のうち、まだフィールドに
        // 生存している個体それぞれに発火する（コリスタル：ブロックされても生き残れば自壊する）
        case 9: {
            // 【地鳴】の減算記録を『バトル終了時』誘発の発火直前に確定させる（この時点で
            // ブロッカーのカードが防御側のトラッシュにあればそのコスト。破壊後に手札へ
            // 戻されていたら減らない＝トラッシュに無ければ0）
            recordBlockerTrashCost(state, blockerPid)
            const survivingAttacker = findCombatant(state.players[attackerPid], f.attackerInstanceId)
            if (survivingAttacker) fireBattleEndFor(state, attackerPid, survivingAttacker, "attacker", f.blockerInstanceId)
            for (const coId of state.battle?.coAttackerInstanceIds ?? []) {
                if (state.winner || coId === f.attackerInstanceId) continue
                const survivingCo = findCombatant(state.players[attackerPid], coId)
                if (survivingCo) fireBattleEndFor(state, attackerPid, survivingCo, "attacker")
            }
            return
        }
        case 10: {
            if (state.winner) return
            for (const pair of pairs) {
                const survivingBlocker = findCombatant(state.players[blockerPid], pair.instanceId)
                if (survivingBlocker) fireBattleEndFor(state, blockerPid, survivingBlocker, "blocker", f.attackerInstanceId)
            }
            return
        }
        // atBattleEnd の予約（BS24-103）。ブロッカーの『バトル終了時』の後、印の破壊と【光芒】の前
        case 11: {
            resolveBattleEndActions(state)
            return
        }
        case 12: {
            destroyMarkedAtBattleEnd(state)
            resolveKoboOnBattleEnd(state, attackerPid, attacker)
            for (const coId of state.battle?.coAttackerInstanceIds ?? []) {
                if (coId === attacker.instanceId) continue
                const coInst = findCombatant(state.players[attackerPid], coId)
                if (coInst) resolveKoboOnBattleEnd(state, attackerPid, coInst)
            }
            return
        }
        // 星降る巡礼地Lv2：自分のスピリットの【光芒】は『ブロック時』にも発揮される。
        // ブロッカー側の使用マジックを、ブロッカーの持ち主基準でもう一度解決する
        case 13: {
            if (!sameSide && hasKoboOnBlock(state, defenderPid)) {
                for (const pair of pairs) resolveKoboOnBattleEnd(state, defenderPid, pair.inst)
            }
            return
        }
        case 14: {
            clearBattle(state)
            return
        }
    }
}

// 効果による「ただちにバトルを終了させる」（endBattle。Q26155・Q26158）：
// BP比較・破壊・ライフダメージを飛ばしてバトル終了（＞７：onBattleEnd 誘発→atBattleEnd 予約→印の破壊と【光芒】→片付け）へ進む
export function endBattleNow(state: GameState): void {
    const battle = state.battle
    if (!battle) return
    const { attackerPid, defenderPid } = battleSides(state)
    const attacker = findCombatant(state.players[attackerPid], battle.attackerInstanceId)
    const blockerIds = battleBlockerIds(battle)
    if (blockerIds.length === 0) {
        if (attacker) {
            finishUnblockedBattle(state, attackerPid, attacker)
        } else {
            resolveBattleEndActions(state)
            destroyMarkedAtBattleEnd(state)
            clearBattle(state)
        }
        return
    }
    const blockerPid = battle.blockerPid ?? defenderPid
    const blocker = findCombatant(state.players[blockerPid], blockerIds[0]!)
    const coBlocker = blockerIds[1] !== undefined ? findCombatant(state.players[blockerPid], blockerIds[1]) : undefined
    if (!attacker || !blocker) {
        if (attacker) fireBattleEndFor(state, attackerPid, attacker, "attacker", blockerIds[0])
        const coAttackers = (battle.coAttackerInstanceIds ?? [])
            .map((id) => findCombatant(state.players[attackerPid], id))
            .filter((s): s is CardInstance => s !== undefined)
        for (const coAttacker of coAttackers) {
            if (!state.winner) fireBattleEndFor(state, attackerPid, coAttacker, "attacker")
        }
        if (blocker && !state.winner) fireBattleEndFor(state, blockerPid, blocker, "blocker", battle.attackerInstanceId)
        if (coBlocker && !state.winner) fireBattleEndFor(state, blockerPid, coBlocker, "blocker", battle.attackerInstanceId)
        resolveBattleEndActions(state)
        destroyMarkedAtBattleEnd(state)
        resolveKoboOnBattleEnd(state, attackerPid, attacker)
        for (const coAttacker of coAttackers) resolveKoboOnBattleEnd(state, attackerPid, coAttacker)
        clearBattle(state)
        return
    }
    driveBattleResolution(state, {
        kind: "battleResolve",
        step: 9,
        attackerPid,
        defenderPid,
        attackerInstanceId: attacker.instanceId,
        blockerInstanceId: blocker.instanceId,
        ...(blockerPid !== defenderPid ? { blockerPid } : {}),
        outcome: "none",
        attackerColors: instColors(attacker),
        blockerColors: instColors(blocker),
        attackerLevel: currentLevel(attacker).level,
        blockerLevel: currentLevel(blocker).level,
        attackerBp: effectiveBp(state, attackerPid, attacker),
        blockerBp: effectiveBp(state, blockerPid, blocker),
        attackerSnapshot: { ...attacker },
        blockerSnapshot: { ...blocker },
        ...(coBlocker !== undefined
            ? {
                  coBlockerInstanceId: coBlocker.instanceId,
                  coOutcome: "none" as const,
                  coBlockerColors: instColors(coBlocker),
                  coBlockerLevel: currentLevel(coBlocker).level,
                  coBlockerBp: effectiveBp(state, blockerPid, coBlocker),
                  coBlockerSnapshot: { ...coBlocker },
              }
            : {}),
        ...(battle.renjin ? { renjin: true as const } : {}),
    })
}

// 指定アタック宣言時に、指定先に応じたバトル中 BP+ を付与する（BS39-004・BSC26-015）
export function applyDirectAttackTargetBonus(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    targetSpiritInstanceId: string,
): void {
    const oppPid = opponentOf(pid)
    const oppPlayer = state.players[oppPid]
    const target = findBattler(oppPlayer, targetSpiritInstanceId)
    if (!target) return
    const card = getCard(inst.cardId)
    const daFilter = directAttackFilter(state, pid, inst)
    const bpBonus = daFilter?.bpBonus
    if (bpBonus === undefined || bpBonus.amount <= 0) return
    let matched = false
    let reason = ""
    switch (bpBonus.when) {
        case "any":
            matched = true
            reason = "指定してアタックしたため"
            break
        case "ultimate":
            matched = instKind(target) === "ultimate"
            reason = "アルティメットを指定してアタックしたため"
            break
        case "highestBp":
            if (oppPlayer.field.spirits.some((s) => s.instanceId === target.instanceId)) {
                const maxBp = Math.max(...oppPlayer.field.spirits.map((s) => effectiveBp(state, oppPid, s)))
                matched = effectiveBp(state, oppPid, target) >= maxBp
                reason = "最もBPの高い相手のスピリットを指定してアタックしたため"
            }
            break
        default: {
            const _exhaustive: never = bpBonus.when
            const msg = `canDirectAttack.bpBonus.when が想定外: ${String(_exhaustive)}`
            if (process.env.NODE_ENV !== "production") throw new Error(msg)
            log(state, msg)
            return
        }
    }
    if (!matched) return
    recordTimed(state, {
        content: [{ type: "bp", amount: bpBonus.amount }],
        target: { kind: "instance", instanceId: inst.instanceId },
        until: "battle",
        ownerPid: pid,
        sourceInstanceId: inst.instanceId,
        sourceCardId: inst.cardId,
        sourceType: card.type,
    })
    log(state, `${card.name}は${reason}、このバトルの間、BP+${String(bpBonus.amount)}！`)
}

