// 枠ごとに異なる絞り込みで同時にカードを選んで動かす処理（moveCards.picks。Q25449）
// picksOptional のときは枠ごとに「選ばない」も選べる（「1枚ずつ〜できる」。BS38-CP08 #1544）。
// その場合、前の枠で後の枠の候補を潰す選び方も許すので、最大枚数を保つ候補への絞り込みはしない。
// 両系統を持つカードはどちらの枠の候補にも入る（絞り込みは系統の有無で見るため）。同じカードの2枠使いは used で防ぐ
import type { ActionCtx } from "./types"
import type { CardPick, GameState, MoveCardsSummonAction, PlayerId } from "../../type"
import { getCard, log, opponentOf, pushSameEffectContinuation, suspend } from "../GameState"
import { flushSummonBatch, startSummonBatch } from "../summon"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../EffectModules"
import { recordMoved } from "../record"
import { summonExhaustedAfterMods } from "../keywords/keywordReveal"

// picks は召喚の枝だけの欄（#1466）
type MoveCards = MoveCardsSummonAction
type PickCandidateFn = (pick: CardPick) => number[]

function zoneOf(state: GameState, pid: PlayerId, from: MoveCards["from"]): string[] {
    const player = state.players[pid]
    return from === "hand" ? player.hand : from === "deck" ? player.deck : player.trashCards
}

// 枠 start..末尾 で重複なく割り当てられる最大枚数（二部最大マッチング）
function maxSlotMatch(slotCands: number[][], start: number, used: Set<number>): number {
    if (start >= slotCands.length) return 0
    let best = maxSlotMatch(slotCands, start + 1, used)
    for (const idx of slotCands[start]!) {
        if (used.has(idx)) continue
        used.add(idx)
        const v = 1 + maxSlotMatch(slotCands, start + 1, used)
        used.delete(idx)
        if (v > best) best = v
        if (best === slotCands.length - start) return best
    }
    return best
}

export function moveCardsPicksCandidates(picks: CardPick[], candsForPick: PickCandidateFn): number[] {
    const seen = new Set<number>()
    for (const p of picks) {
        for (const j of candsForPick(p)) seen.add(j)
    }
    return [...seen].sort((a, b) => a - b)
}

export function moveWithPicks(ctx: ActionCtx, action: MoveCards, candsForPick: PickCandidateFn): void {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const pid = action.side === "opponent" ? opponentOf(owner) : owner
    // pendingZone の "tegamoto" は手札行き等の枝だけの値で、召喚の枝には入らない（#1514）
    const from = action.pendingZone !== undefined && action.pendingZone !== "tegamoto" ? action.pendingZone : action.from
    const zone = zoneOf(state, pid, from)

    if (action.picksQueue !== undefined) {
        const queue = action.picksQueue
        const done = action.done ?? []
        if (queue.length === 0) {
            recordMoved(state, done)
            if (action.dest === "summon") flushSummonBatch(state, pid)
            return
        }
        const cardId = queue[0]!
        const restQueue = queue.slice(1)
        const j = zone.indexOf(cardId)
        if (j !== -1 && action.dest === "summon") {
            const opts = {
                surchargeBatch: true as const,
                ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
                ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
                ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
                ...(summonExhaustedAfterMods(state, owner, self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
            }
            if (from === "hand") summonFreeFromHandIndex(state, pid, sourceName, j, action.skipTensho, opts)
            else summonFreeFromTrashIndex(state, pid, sourceName, j, { ...opts, ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}) })
        }
        const next: MoveCards = { ...action, picksQueue: restQueue, done: j !== -1 ? [...done, cardId] : done }
        if (state.winner) return
        if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
        else ctx.resolve(next, { chosenCardIndex: undefined })
        return
    }

    const picks = action.picks ?? []
    const slotCands = picks.map((p) =>
        candsForPick(p).filter((j) => action.dest !== "summon" || canPayFreeSummonSurcharge(state, pid, getCard(zone[j]!), 0, true)),
    )
    const slotOptional = action.picksOptional === true
    let picked = action.slotPicked ?? []
    // slotAsking からの再開は、答えが無ければその枠を「選ばない」で確定する
    if (action.slotAsking) picked = [...picked, chosenCardIndex ?? null]
    else if (chosenCardIndex !== undefined) picked = [...picked, chosenCardIndex]

    while (picked.length < picks.length) {
        const i = picked.length
        const used = new Set(picked.filter((x): x is number => x !== null))
        // 自由に選べるのは対話ありのときだけ。自動選択は最大枚数を保つ候補から選ぶ（従来どおり）
        const freeChoice = slotOptional && state.interactiveTargets
        const bestRest = freeChoice ? 0 : maxSlotMatch(slotCands, i, used)
        const valid = slotCands[i]!.filter((j) => {
            if (used.has(j)) return false
            if (freeChoice) return true
            used.add(j)
            const v = 1 + maxSlotMatch(slotCands, i + 1, used)
            used.delete(j)
            return v === bestRest
        })
        if (valid.length === 0) {
            picked = [...picked, null]
            continue
        }
        // 枠ごとに断れる形では候補が1枚でも聞く（聞かないと「片方だけ」が選べない）
        if (state.interactiveTargets && (valid.length >= 2 || slotOptional)) {
            const chooser = action.chooserIsTarget ? pid : owner
            suspend(state, {
                pid: chooser,
                ...(chooser !== owner ? { actorPid: owner } : {}),
                kind: "card",
                prompt: `${sourceName}：召喚するカードを選んでください（${i + 1}/${picks.length}枠目）`,
                candidates: [],
                cardZone: from === "hand" ? "hand" : from === "deck" ? "deck" : "trash",
                cardOwner: pid,
                cardIndices: valid,
                optional: slotOptional,
                ...(slotOptional ? { resolveOnSkip: true as const } : {}),
                action: { ...action, slotPicked: picked, slotAsking: true as const },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        picked = [...picked, valid[0]!]
    }

    const selected = picked.filter((x): x is number => x !== null)
    if (selected.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：対象がなかった。`)
        return
    }
    const ids = selected.map((j) => zone[j]!)
    if (action.dest === "summon") {
        delete state.summonSurchargePaid
        if (ids.length >= 2) startSummonBatch(state)
        const { picks: _p, picksOptional: _po, slotPicked: _sp, slotAsking: _sa, ...rest } = action
        ctx.resolve({ ...rest, picksQueue: ids, done: [] }, { chosenCardIndex: undefined })
    }
}
