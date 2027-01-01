// 手札とトラッシュのカードを1枚ずつ選び、まとめて同時に召喚する（simultaneous の moveCards 召喚メンバー）
import type { ActionHandler } from "./types"
import type { EffectAction, MoveCardsSummonAction } from "../../type"
import { getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../EffectModules"
import { moveCardCandidates } from "./moveCardsCandidates"
import { flushSummonBatch, startSummonBatch } from "../summon"
import { summonExhaustedAfterMods } from "../keywords/keywordReveal"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { recordMoved } from "../record"

// moveCards 召喚メンバーの simultaneous（BS39-X02【神軍】「手札とトラッシュにある…1枚ずつを…召喚できる」Q6285）。
// 書けるのは from:"hand"|"trash"・dest:"summon"・count:1 の単一召喚（picks・alsoFrom・combineToEach・side・chooserIsTarget・pay なし）。
// 各メンバーのカードを先に全部選び（optional なら枠ごとに「選ばない」も可）、選び終えてから startSummonBatch でまとめて同時召喚する。
// 選択途中の経過は memberChosen（枠ごとの選んだインデックス配列、空配列は「選ばない」確定）と choosingMember で持ち、
// 召喚実行キューは chosenIds（"<memberIdx>:<cardId>" の列）と memberChosen[0]（召喚済み cardId の列）で持つ
const isSupportedSimultaneousMoveSummon = (a: EffectAction): a is MoveCardsSummonAction =>
    a.type === "moveCards" &&
    a.dest === "summon" &&
    (a.from === "hand" || a.from === "trash") &&
    a.count === 1 &&
    a.picks === undefined &&
    a.alsoFrom === undefined &&
    a.combineToEach === undefined &&
    a.side === undefined &&
    a.chooserIsTarget !== true &&
    a.pay === "free"

export const simultaneousMoveSummonHandler: ActionHandler<"simultaneous"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    if (!action.actions.every(isSupportedSimultaneousMoveSummon)) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const members = action.actions as MoveCardsSummonAction[]
    const zoneOf = (from: "hand" | "trash"): string[] => (from === "hand" ? state.players[owner].hand : state.players[owner].trashCards)

    // 召喚キュー実行中（chosenIds が立っている）
    if (action.chosenIds !== undefined) {
        const queue = action.chosenIds
        const done = action.memberChosen?.[0] ?? []
        if (queue.length === 0) {
            recordMoved(state, done)
            flushSummonBatch(state, owner)
            return
        }
        const entry = queue[0]!
        const sep = entry.indexOf(":")
        const memberIdx = Number(entry.slice(0, sep))
        const cardId = entry.slice(sep + 1)
        const restQueue = queue.slice(1)
        const m = members[memberIdx]!
        const from = m.from as "hand" | "trash"
        const zone = zoneOf(from)
        const j = zone.indexOf(cardId)
        if (j !== -1) {
            const opts = {
                surchargeBatch: true as const,
                ...(m.skipOnSummon ? { skipOnSummon: true as const } : {}),
                ...(m.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
                ...(m.summonedBy !== undefined ? { summonedBy: m.summonedBy } : {}),
                ...(summonExhaustedAfterMods(state, owner, self, m.summonedBy, m.exhausted) ? { exhausted: true as const } : {}),
            }
            if (from === "hand") summonFreeFromHandIndex(state, owner, sourceName, j, m.skipTensho, opts)
            else summonFreeFromTrashIndex(state, owner, sourceName, j, { ...opts, ...(m.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}) })
        }
        const { choosingMember: _cm, ...baseAction } = action
        const next: Extract<EffectAction, { type: "simultaneous" }> = {
            ...baseAction,
            chosenIds: restQueue,
            memberChosen: [j !== -1 ? [...done, cardId] : done],
        }
        if (state.winner) return
        if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
        else ctx.resolve(next, { chosenCardIndex: undefined })
        return
    }

    // 選択フェーズ：メンバーを順に確定する（choosingMember からの再開は chosenCardIndex 無しなら「選ばない」で確定）
    const memberChosen: string[][] = (action.memberChosen ?? []).map((xs) => [...xs])
    if (action.choosingMember !== undefined) {
        memberChosen[action.choosingMember] = chosenCardIndex !== undefined ? [String(chosenCardIndex)] : []
    }
    const usedByZone: Record<"hand" | "trash", Set<number>> = { hand: new Set(), trash: new Set() }
    for (let k = 0; k < memberChosen.length; k++) {
        const from = members[k]!.from as "hand" | "trash"
        for (const s of memberChosen[k] ?? []) usedByZone[from].add(Number(s))
    }

    while (memberChosen.length < members.length) {
        const i = memberChosen.length
        const m = members[i]!
        const from = m.from as "hand" | "trash"
        const zone = zoneOf(from)
        const srcColors = ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
        const valid = moveCardCandidates(state, owner, ctx.opp, m, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId).filter(
            (j) => !usedByZone[from].has(j) && canPayFreeSummonSurcharge(state, owner, getCard(zone[j]!), 0, true, false, undefined, srcColors, suppressionContextFromEffect(owner, false, getCard(zone[j]!), undefined, state.currentEffectSource)),
        )
        if (valid.length === 0) {
            memberChosen.push([])
            continue
        }
        const optional = m.optional === true
        if (state.interactiveTargets && (valid.length >= 2 || optional)) {
            const zoneName = from === "hand" ? "手札" : "トラッシュ"
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `${sourceName}：${zoneName}から召喚するカードを選んでください（${i + 1}/${members.length}枠目）`,
                candidates: [],
                cardZone: from,
                cardOwner: owner,
                cardIndices: valid,
                optional,
                ...(optional ? { resolveOnSkip: true as const } : {}),
                action: { ...action, memberChosen, choosingMember: i },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        memberChosen.push([String(valid[0]!)])
        usedByZone[from].add(valid[0]!)
    }

    const queue: string[] = []
    for (let i = 0; i < members.length; i++) {
        const idxStr = memberChosen[i]?.[0]
        if (idxStr === undefined) continue
        const from = members[i]!.from as "hand" | "trash"
        const cardId = zoneOf(from)[Number(idxStr)]
        if (cardId !== undefined) queue.push(`${i}:${cardId}`)
    }
    if (queue.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：対象がなかった。`)
        return
    }
    delete state.summonSurchargePaid
    if (queue.length >= 2) startSummonBatch(state)
    const { choosingMember: _cm, ...baseAction } = action
    ctx.resolve({ ...baseAction, chosenIds: queue, memberChosen: [[]] }, { chosenCardIndex: undefined })
}
