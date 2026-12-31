// 「回復できない」の判定（globalConstraint／期間つき playerRule の cantRefresh）。
// リフレッシュステップ（PhaseManager）と効果による回復（refreshSpirit）が、経路つきでここを呼ぶ
import { nexusKindRules } from "./grandwalker"
import type { CantRefreshDef, CardInstance, CardType, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { hasGlobalConstraint, timedPlayerRules, timedRecordsOn } from "./constraints"
import { matchesTarget } from "./targetFilter"
import { battlers, hostsOf } from "./level"
import { boardResistanceAgainst, continuousEffectReaches } from "./resistance"
import { instColors } from "./level"
import { isTrashWaiting } from "./waiting"
import { pierces, type Pierce } from "./pierce"

export type RefreshPath = { by: "step" } | { by: "effect"; sourceType: CardType }

// side は呼び出し側が見る（globalConstraint だけが持つ）
function pathAndInstMatch(def: CantRefreshDef, board: Board, ownerPid: PlayerId, inst: CardInstance, path: RefreshPath): boolean {
    if (def.by !== undefined && def.by !== path.by) return false
    if (path.by === "effect" && def.effectSource?.types && !def.effectSource.types.includes(path.sourceType)) return false
    const isGrandwalker = !nexusKindRules(inst.cardId).takesNexusEffects
    if (def.cardType === "grandwalker") {
        if (!isGrandwalker) return false
    } else {
        if (isGrandwalker) return false
        if ((def.cardType ?? "spirit") !== (card(inst.cardId).type === "nexus" ? "nexus" : "spirit")) return false
    }
    return matchesTarget(board, ownerPid, inst, def.target)
}

export function refreshBlockedByRule(board: Board, ownerPid: PlayerId, inst: CardInstance, path: RefreshPath): boolean {
    const fromField = hasGlobalConstraint(board, "cantRefresh", (effect: Extract<EffectDef, { kind: "globalConstraint" }>, sourcePid, source) => {
        const c = effect.constraint
        if (c.type !== "cantRefresh") return false
        if (c.side === "opponent" && ownerPid === sourcePid) return false
        if (c.side === "own" && ownerPid !== sourcePid) return false
        // エントリ直下の phase/turn は hasGlobalConstraint が見ない軸なのでここで見る
        if (effect.phase !== undefined && effect.phase !== board.phase) return false
        if (effect.turn === "own" && board.turnPlayer !== sourcePid) return false
        if (effect.turn === "opponent" && board.turnPlayer === sourcePid) return false
        // 継続制約も相手の効果なので、装甲・耐性で受けない個体は回復できる（F47-32。Q12255・Q12256）。貫通（S1・BS49-RV005・Q7841）があれば耐性を抜ける
        if (source !== undefined && !continuousEffectReaches(board, ownerPid, inst, { pid: sourcePid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId, ...(c.pierce !== undefined ? { pierce: c.pierce } : {}) })) return false
        return pathAndInstMatch(c, board, ownerPid, inst, path)
    })
    // このターンの間・ゲーム中・次の相手リフレッシュステップ終了まで・次の相手アタックステップまで・次の相手のエンドステップまで、個体に付いた「回復できない」。
    // until:"nextRefresh" の記録はリフレッシュステップ専用なので含めない。until:"game" は耐性（【超装甲：緑】等）を得ている間は効かない（Q18076）
    const onInst = timedRecordsOn(board, inst, false, (r) =>
        (r.until === "turn" || r.until === "game" || r.until === "nextOpponentRefreshEnd" || r.until === "nextOpponentAttackStep" || r.until === "nextOpponentEndStep") &&
        r.content.some((c) => c.type === "cantRefresh"),
    ).some((r) =>
        r.content.some(
            (c) =>
                c.type === "cantRefresh" &&
                (r.until !== "game" ||
                    boardResistanceAgainst(board, ownerPid, inst, {
                        op: "other",
                        scope: "area",
                        actorPid: r.ownerPid,
                        ...(r.sourceType !== undefined ? { sourceType: r.sourceType } : {}),
                        ...(r.sourceColors !== undefined ? { sourceColors: r.sourceColors } : {}),
                        ...(c.pierce !== undefined ? { pierce: c.pierce } : {}),
                    }) === null) &&
                pathAndInstMatch(c, board, ownerPid, inst, path),
        ),
    )
    return fromField || onInst || timedPlayerRules(board, ownerPid).some((r) => r.type === "cantRefresh" && pathAndInstMatch(r, board, ownerPid, inst, path))
}

// スクルディアの指定：相手の疲労状態のスピリットから「回復できない」と指定されているか
export function refreshBlockedByMark(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    return battlers(board.players[opp]).some((s) => s.isRested && s.noRefreshTargetInstanceId === inst.instanceId)
}

// 回復そのものを止めるもの全部（refreshSpirit の入口と、起動条件の判定が同じものを見る）。
// sourceType が無い＝リフレッシュステップの回復で、cantRefresh は PhaseManager が経路つきで見るためここでは見ない
export function refreshBlocked(board: Board, ownerPid: PlayerId, inst: CardInstance, sourceType?: CardType, pierce?: Pierce): boolean {
    // 破壊待機状態のカードは回復できない（docs/design/TIMING_CHART.md §1.5）
    if (isTrashWaiting(inst)) return true
    // 【転神】で「回復しないスピリット」扱い（BS50-X12。Q23032：創界神ネクサスを回復させる効果やリフレッシュステップでも回復しない）
    if (inst.tenshin?.noRefresh === true) return true
    // ここから下は「回復できない」効果。防げない回復は貫く（Q7997）
    if (pierces(pierce, null)) return false
    // noRefreshUntilOwnEndSteps（BS12-078カシオペアシール）：残り回数がある間はリフレッシュステップ・効果のいずれでも回復しない
    if ((inst.noRefreshUntilOwnEndSteps ?? 0) > 0) return true
    // noRefreshUntilGameEnd（BS35-XX01 ヴィリジオラス。Q5840：発生源が場を離れてもゲーム中続く、
    // Q5842：発生源の色・種別に対する耐性を持つ間は回復できる）
    if (
        inst.noRefreshUntilGameEnd?.some(
            (m) =>
                boardResistanceAgainst(board, ownerPid, inst, {
                    op: "other",
                    scope: "targeted",
                    actorPid: m.actorPid,
                    sourceType: m.sourceType,
                    sourceColors: m.sourceColors,
                }) === null,
        )
    ) {
        return true
    }
    // スクルディアの指定は場面を限っていないので、効果による回復も止める
    if (refreshBlockedByMark(board, ownerPid, inst)) return true
    if (sourceType !== undefined && refreshBlockedByRule(board, ownerPid, inst, { by: "effect", sourceType })) return true
    return false
}

// 「〜することで、このスピリットは回復する」（【強襲】も同じ形）をいま使えるか。すでに回復状態か、回復できないときは発揮できない
// （Q6926・Q13095・Q13151。2026-12-25 ユーザー確認）。重疲労でも「1回の回復で疲労状態になる」ので使える
export function refreshByEffectDenial(board: Board, ownerPid: PlayerId, inst: CardInstance, sourceType: CardType | undefined, pierce?: Pierce): string | null {
    // 合体中のブレイヴの効果の「このスピリット」は合体スピリット（起動できるかの判定にはブレイヴの個体が渡る。BS32-061）
    const target = hostsOf(board.players[ownerPid], inst)[0] ?? inst
    if (!target.isRested) return "このスピリットはすでに回復状態です"
    if (refreshBlocked(board, ownerPid, target, sourceType, pierce)) return "このスピリットは効果で回復できません"
    return null
}
