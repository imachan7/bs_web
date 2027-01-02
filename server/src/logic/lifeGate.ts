// ライフを減らす処理の入口。制限の判定本体は shared/rules/constraints.ts の lifeLossAllowed（クライアントのアタック判定と共有するため）
import type { CardInstance, GameState, PlayerId } from "../type"
import { effectSources, lifeLossAllowed, noteLifeGuardedDealt, noteLifeGuardTotal, ownFieldOnlySymbolColor } from "../../../shared/rules"
import { matchesPick } from "../../../shared/rules/cardPick"
import { zoneCardCostAs } from "../../../shared/cost"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { ownerPidOfInstance } from "./oncePerTurn"
import type { LifeLossQuery } from "../../../shared/rules"
import { recordLifeLost } from "./record"
import { currentLevel, getCard, log, opponentOf } from "./GameState"
import { tryOwnLifeFloorByCost } from "./EffectModules"
import { refreshLevelAsOverrides } from "./state/continuous"
import { onDeckRemoveTop } from "./zones/deckFaceUp"
import { handGainDenial } from "./handGate"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { addToHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

export { lifeLossAllowed }
export type { LifeLossQuery }

// コストは全部払えるときだけ払える（COST_MODEL §1）
export const canPayLife = (state: GameState, q: LifeLossQuery): boolean => lifeLossAllowed(state, q) >= q.amount

// 発生源の効果のコストでライフを払う問い合わせ。actorPid は効果の持ち主（相手のライフを払わせるときだけ pid と違う）
export const lifeCostQuery = (pid: PlayerId, amount: number, source: CardInstance | null, actorPid: PlayerId = pid): LifeLossQuery => ({
    pid,
    amount,
    cause: "cost",
    actorPid,
    sourceType: source ? getCard(source.cardId).type : undefined,
    sourceInstance: source ?? undefined,
})

// 減らしたあとの記録。「スピリット×減らされた側」の組ごとに累計する
// 呼ぶのはライフを減らした直後。cause は lifeGuard の total・per:"sourceWhileActive" が原因（アタック・効果・コスト）で当たりを分けるために要る
export function recordLifeLoss(state: GameState, pid: PlayerId, amount: number, sourceInstance: CardInstance | null | undefined, cause: LifeLossQuery["cause"], actorPidOverride?: PlayerId): void {
    recordLifeLost(state, pid, amount)
    const resolvedActorPid = actorPidOverride ?? (sourceInstance ? ownerPidOfInstance(state, sourceInstance) : undefined) ?? state.currentEffectSource?.pid ?? pid
    const sourceType = sourceInstance ? getCard(sourceInstance.cardId).type : state.currentEffectSource?.type
    noteLifeGuardTotal(
        state,
        {
            pid,
            amount,
            cause,
            actorPid: resolvedActorPid,
            sourceType,
            extraSourceTypes: state.currentEffectSource?.extraSourceTypes,
            sourceInstance: sourceInstance ?? undefined,
        },
        amount,
    )
    const actorPidForGuard = actorPidOverride ?? (sourceInstance ? ownerPidOfInstance(state, sourceInstance) : undefined) ?? state.currentEffectSource?.pid
    if (actorPidForGuard) noteLifeGuardedDealt(state, { pid, amount, cause, actorPid: actorPidForGuard, sourceType, sourceInstance: sourceInstance ?? undefined }, amount)
    if (!sourceInstance) return
    addLifeDealt(sourceInstance, pid, amount)
    // lifeGuard per:"spiritPerAttack" 用：このバトルでこのスピリットが減らした量（効果分も含む）
    if (state.battle && amount > 0) {
        const byInstance = (state.battle.lifeDealtByInstance ??= {})
        const byPlayer = (byInstance[sourceInstance.instanceId] ??= {})
        byPlayer[pid] = (byPlayer[pid] ?? 0) + amount
    }
}

// ライフ置換（コアが別の経路で動いた）のときだけ、グローバルな記録なしで累計だけ足す
export function addLifeDealt(source: CardInstance, pid: PlayerId, amount: number): void {
    if (amount <= 0) return
    const dealt = (source.lifeDealtThisTurn ??= {})
    dealt[pid] = (dealt[pid] ?? 0) + amount
}

// ライフが0になっても敗北しない継続効果（BS32-XX02-1。Q5484〜Q5488・Q12487）。
// Lv・無効化（entryActive）とシンボルの色（ownFieldOnlySymbolColor）を見る。待機中のカードはまだ場にいるので有効
export function hasNoDefeatAtZeroLife(state: GameState, pid: PlayerId): boolean {
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "noDefeatAtZeroLife") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.constraint.onlySymbolColor !== undefined && !ownFieldOnlySymbolColor(state, pid, effect.constraint.onlySymbolColor)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// ライフが0以下になったときの勝敗の確定。勝敗はここでだけ決める（各経路に散らばっていて、書き忘れた経路で負けにならなかった。#437 R10）。
// 王都（BS14-084：ネクサスをトラッシュに置いて0を回避）を払えれば "saved"。原因は問わない（2026-09-13 ユーザー判断）。
// ライフを減らした経路は直後にこれを呼ぶ。呼び忘れても handleAction の最後（settleAllLifeZero）が拾う
export function settleLifeZero(state: GameState, pid: PlayerId): "alive" | "saved" | "lost" {
    if (state.winner || state.players[pid].life > 0) return "alive"
    // 最新の盤面で継続効果の写し（シンボルの増減や無効化）を組み直してから敗北を判定する
    refreshLevelAsOverrides(state)
    if (hasNoDefeatAtZeroLife(state, pid)) return "alive"
    if (tryOwnLifeFloorByCost(state, pid)) return "saved"
    const winner = opponentOf(pid)
    state.winner = winner
    state.pendingChoice = null
    log(state, `${state.players[winner].name}の勝利！`)
    return "lost"
}

// 1つの操作の最後の網：ターンプレイヤーから順に見る
export function settleAllLifeZero(state: GameState): void {
    for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)]) settleLifeZero(state, pid)
}

// BS43-086 黄の聖遺物 Lv2（kind:"lifeLossReveal"）：相手によって自分のライフが減るとき、デッキ上1枚をオープンし、
// pick に合うカードなら自分のライフは減らない。成否を問わずオープンしたカードは手札に加える。
// noStack:true のため2つ以上あっても1度に1回しか発揮しない（Q22840）。自分の効果やコストによる減少では発揮しない。
export function tryLifeLossRevealGuard(state: GameState, targetPid: PlayerId, actorPid: PlayerId): boolean {
    if (actorPid === targetPid) return false
    const player = state.players[targetPid]
    for (const source of effectSources(state, targetPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "lifeLossReveal" || effect.noStack !== true) continue
            if (!entryActive(state, targetPid, source, effect, level)) continue
            noteCoverage(effect, "lifeLossReveal")
            if (player.deck.length === 0) return false
            const revealedId = player.deck.shift()!
            onDeckRemoveTop(player, 1)
            const revealedCard = getCard(revealedId)
            const matched = matchesPick(revealedId, effect.pick, zoneCardCostAs(state, targetPid, revealedCard, "revealed"), source.cardId, state, targetPid)
            const srcCard = getCard(source.cardId)
            // 手札を増やせない間はオープンしても加えられず、残ったカードとして破棄する（C-18・Q12304 の読み）
            if (handGainDenial(state, { pid: targetPid, from: "revealed", cause: "effect", srcColors: srcCard.colors })) {
                putToTrash(state, targetPid, revealedId)
                notifyCardsPutToTrashByEffect(state, targetPid, [{ cardId: revealedId, from: "revealed" }])
                log(
                    state,
                    `${srcCard.name}：デッキの上から「${revealedCard.name}」をオープンしたが、手札を増やせないため破棄した。${matched ? `${player.name}のライフは減らない。` : ""}`,
                )
                return matched
            }
            addToHand(state, targetPid, [revealedId], {
                gate: "checked",
                effectPid: targetPid,
                cause: { causePid: targetPid, causeType: srcCard.type, causeColors: srcCard.colors },
                beforeNotify: () =>
                    log(
                        state,
                        `${srcCard.name}：デッキの上から「${revealedCard.name}」をオープンし手札に加えた。${matched ? `${player.name}のライフは減らない。` : ""}`,
                    ),
            })
            return matched
        }
    }
    return false
}
