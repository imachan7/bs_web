// 裏向きの手元へデッキの上から置く処理（BS48・Q7700）と、手元（表向き＋裏向き）からゲームから除外する処理（BS49-037-3）
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import type { CardInstance, GameState, PlayerId } from "../../type"
import type { MoveCardsOtherAction } from "../../types/moveCardsAction"
import { getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { onDeckRemoveAt } from "../zones/deckFaceUp"
import { commitTegamotoDiscardOrExclude } from "../zones/tegamotoLeave"
import { excludeCardsFromHand } from "../zones/handExclude"
import { takeFromHand } from "../zones/hand"
import { takeFromTrash } from "../zones/trash"
import { zoneLabel, zoneOf } from "./moveCardsCandidates"
import { addToHand } from "../zones/hand"

export function moveDeckToTegamotoFaceDown(
    state: GameState,
    pid: PlayerId,
    countSpec: number | "all" | undefined,
    sourceName: string,
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const player = state.players[pid]
    // デッキが足りなければ置ける分だけ置く（「そうしたとき」の後半は、置いた枚数を呼び出し側の if が見る）
    const count = Math.min(typeof countSpec === "number" ? countSpec : player.deck.length, player.deck.length)
    if (count <= 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}のデッキにカードがないため置けなかった。`)
        return
    }
    const movedIds = player.deck.splice(0, count)
    onDeckRemoveAt(player, 0, movedIds.length)
    player.tegamotoFaceDown.push(...movedIds)
    recordMoved(state, movedIds)
    log(state, `${player.name}はデッキの上から${movedIds.length}枚を裏向きで手元に置いた。`)
}

// 裏向きの手元から破棄・除外する1枚を決めて取り出す共通入口。
// 選ぶ人が持ち主（chooserPid === holderPid）なら中身を見て指定名（非対話時は末尾）を取り、
// 相手が選ぶときは確定規則「内容を見ないで＝ランダム」（Math.random）で1枚を取る（Q657）
export function takeFaceDownTegamotoCard(
    state: GameState,
    holderPid: PlayerId,
    effectOwnerPid: PlayerId,
    chooserPid: PlayerId,
    chosenName?: string,
): string | undefined {
    if (tegamotoImmuneFor(state, holderPid, effectOwnerPid, { kind: "card", faceDown: true })) return undefined
    const pool = state.players[holderPid].tegamotoFaceDown
    if (pool.length === 0) return undefined
    let idx: number
    if (chooserPid !== holderPid) {
        idx = Math.floor(Math.random() * pool.length)
    } else if (chosenName !== undefined) {
        idx = pool.findIndex((id) => getCard(id).name === chosenName)
    } else {
        idx = pool.length - 1
    }
    if (idx < 0) return undefined
    return pool.splice(idx, 1)[0]
}

const FACE_DOWN_OPTION = "裏向きのカード"

export type FaceUpExcludeZone = "trash" | "hand" | "tegamoto"

// 表向きゾーン群（pick 適用済み）＋裏向き手元（pick 非適用）から合計 count 枚までゲームから除外する（BS49-037-3・WSB-3 BS49-028-1）。
// 裏向きは枚数があっても選択肢1つにまとめ、中身を出さない。除外したカードは表向きになる（Q652）
export function resolveExcludeWithFaceDown(
    state: GameState,
    owner: PlayerId,
    oppPid: PlayerId,
    self: CardInstance | null,
    action: MoveCardsOtherAction,
    chosenOption: string | undefined,
    sourceName: string,
    faceUpEntries: { zone: FaceUpExcludeZone; index: number; cardId: string }[],
    recordMoved: (state: GameState, ids: string[]) => void,
    resolveNext: (nextAction: MoveCardsOtherAction) => void,
    srcMeta?: { srcColors?: import("../../type").Color[]; srcType?: import("../../type").CardType },
): void {
    const zonePid = action.side === "opponent" ? oppPid : owner
    const player = state.players[zonePid]
    const done = action.done ?? []
    const remaining = action.count === "all" ? Infinity : (action.count ?? 1)
    // スキップ（resolveOnSkip で asked:true のまま chosenOption 無しで戻る）または残り0枚なら終了
    if ((action.asked && chosenOption === undefined) || remaining <= 0) {
        recordMoved(state, done)
        if (done.length === 0) log(state, `${sourceName}：${player.name}の除外対象を選ばなかった。`)
        return
    }
    const faceDownOk = player.tegamotoFaceDown.length > 0 && !tegamotoImmuneFor(state, zonePid, owner, { kind: "card", faceDown: true })
    const options = [
        ...faceUpEntries.map((e, i) => `${i + 1}. ${getCard(e.cardId).name}（${zoneLabel(e.zone)}）`),
        ...(faceDownOk ? [FACE_DOWN_OPTION] : []),
    ]
    if (options.length === 0) {
        recordMoved(state, done)
        if (done.length === 0) log(state, `${sourceName}：${player.name}の場に除外できるカードがなかった。`)
        return
    }
    if (chosenOption === undefined && state.interactiveTargets) {
        // 枚数指定は途中でやめられない（コストの「2枚除外する」を1枚で済ませない。BS50-026-2）
        const canStop = action.optional === true || action.upTo === true
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：ゲームから除外するカードを選んでください${canStop ? "（選ばない場合は終了します）" : ""}`,
            candidates: [],
            options,
            optionCards: [
                ...faceUpEntries.map((e) => ({ cardId: e.cardId, zone: e.zone })),
                ...(faceDownOk ? [null] : []),
            ],
            optional: canStop,
            ...(canStop ? { resolveOnSkip: true as const } : {}),
            action: canStop ? { ...action, asked: true as const } : action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const at = options.indexOf(chosenOption ?? options[0] ?? "")
    let committed: string[] = []
    if (at >= 0 && at < faceUpEntries.length) {
        const picked = faceUpEntries[at]!
        const cardId = picked.zone === "trash" ? takeFromTrash(state, zonePid, picked.index, { effectOf: owner, sourceCardId: self?.cardId ?? null }) : picked.zone === "hand" ? takeFromHand(state, zonePid, picked.index) : zoneOf(player, picked.zone).splice(picked.index, 1)[0]
        if (cardId != null) {
            if (picked.zone === "tegamoto") {
                const res = commitTegamotoDiscardOrExclude(state, zonePid, owner, "excluded", [{ cardId, faceDown: false }], sourceName, srcMeta)
                committed = res.committed
                if (res.committed.length > 0) log(state, `${sourceName}：${player.name}の手元の${getCard(cardId).name}をゲームから除外した。`)
            } else if (picked.zone === "hand") {
                excludeCardsFromHand(state, zonePid, owner, [cardId])
                committed = [cardId]
                log(state, `${sourceName}：${player.name}の${zoneLabel(picked.zone)}の${getCard(cardId).name}をゲームから除外した。`)
            } else {
                player.excludedCards.push(cardId)
                committed = [cardId]
                log(state, `${sourceName}：${player.name}の${zoneLabel(picked.zone)}の${getCard(cardId).name}をゲームから除外した。`)
            }
        }
    } else if (at >= faceUpEntries.length && faceDownOk) {
        const cardId = takeFaceDownTegamotoCard(state, zonePid, owner, owner)
        if (cardId !== undefined) {
            const res = commitTegamotoDiscardOrExclude(state, zonePid, owner, "excluded", [{ cardId, faceDown: true }], sourceName, srcMeta)
            committed = res.committed
            if (res.committed.length > 0) log(state, `${sourceName}：${player.name}の裏向きの手元の${getCard(cardId).name}をゲームから除外した。`)
        }
    }
    const nextDone = [...done, ...committed]
    const nextCount = action.count === "all" ? "all" : Math.max(0, remaining - 1)
    if (nextCount === "all" ? committed.length === 0 : nextCount <= 0) {
        recordMoved(state, nextDone)
        return
    }
    const { asked: _a, ...rest } = action
    const nextAction: MoveCardsOtherAction = { ...rest, count: nextCount, done: nextDone }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", actorPid: owner, selfInstanceId: self ? self.instanceId : null, action: nextAction }])
    } else {
        resolveNext(nextAction)
    }
}

// 裏向きの手元カードだけをゲームから除外する（BS49-CP01-2）。
// 持ち主自身が選ぶときは中身を見て選べる（相手には見えない。置き場 tegamotoFaceDown の見える人は cardPickView.ts）。
// 相手が選ぶときは中身を出さずランダムに1枚選ぶ。ログには除外後に表になったカード名だけを出す
export function resolveExcludeTegamotoFaceDownOnly(
    state: GameState,
    owner: PlayerId,
    oppPid: PlayerId,
    self: CardInstance | null,
    action: MoveCardsOtherAction,
    chosenOption: string | undefined,
    sourceName: string,
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const zonePid = action.side === "opponent" ? oppPid : owner
    const player = state.players[zonePid]
    const immune = tegamotoImmuneFor(state, zonePid, owner, { kind: "card", faceDown: true })
    if (immune || player.tegamotoFaceDown.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}の裏向きの手元に除外できるカードがなかった。`)
        return
    }
    const need = typeof action.count === "number" ? action.count : 1
    const selfChoose = zonePid === owner
    const options = selfChoose
        ? player.tegamotoFaceDown.map((id, i) => `${i + 1}. ${getCard(id).name}（裏向きの手元）`)
        : [FACE_DOWN_OPTION]
    if (chosenOption === undefined && state.interactiveTargets) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：ゲームから除外する裏向きの手元カードを選んでください`,
            candidates: [],
            options,
            optionCards: selfChoose
                ? player.tegamotoFaceDown.map((id) => ({ cardId: id, zone: "tegamotoFaceDown" as const }))
                : [null],
            optional: action.optional === true || action.upTo === true,
            action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    let cardId: string | undefined
    if (selfChoose) {
        const at = chosenOption !== undefined ? options.indexOf(chosenOption) : player.tegamotoFaceDown.length - 1
        cardId = at >= 0 && at < player.tegamotoFaceDown.length ? player.tegamotoFaceDown.splice(at, 1)[0] : undefined
    } else {
        cardId = takeFaceDownTegamotoCard(state, zonePid, owner, owner)
    }
    if (cardId === undefined) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}の裏向きの手元に除外できるカードがなかった。`)
        return
    }
    const res = commitTegamotoDiscardOrExclude(state, zonePid, owner, "excluded", [{ cardId, faceDown: true }], sourceName)
    if (res.committed.length > 0) {
        log(state, `${sourceName}：${player.name}の裏向きの手元の${getCard(cardId).name}をゲームから除外した。`)
    }
    // count 2以上（BS48-019 の残す体数分・BS48-X02 の4枚）は1枚ずつ選んで繰り返す
    if (need > 1 && res.committed.length > 0 && player.tegamotoFaceDown.length > 0) {
        const rest: string[] = []
        resolveExcludeTegamotoFaceDownOnly(state, owner, oppPid, self, { ...action, count: need - 1 }, undefined, sourceName, (_st, ids) => rest.push(...ids))
        recordMoved(state, [...res.committed, ...rest])
        return
    }
    recordMoved(state, res.committed)
}

// 自分の裏向きの手元を手札に戻す（BS50-026-3）。中身を見て1枚ずつ選ぶ。非対話は末尾
export function resolveReturnTegamotoFaceDown(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: MoveCardsOtherAction,
    chosenOption: string | undefined,
    sourceName: string,
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const player = state.players[owner]
    const done = action.done ?? []
    const remaining = typeof action.count === "number" ? action.count : player.tegamotoFaceDown.length + done.length
    const finish = (ids: string[]): void => {
        recordMoved(state, ids)
        if (ids.length === 0) log(state, `${sourceName}：裏向きの手元のカードを手札に戻さなかった。`)
    }
    const options = player.tegamotoFaceDown.map((id, i) => `${i + 1}. ${getCard(id).name}（裏向きの手元）`)
    // 選ばずに終えた（resolveOnSkip で asked のまま戻る）
    if ((action.asked && chosenOption === undefined) || remaining <= 0 || options.length === 0) return finish(done)
    if (chosenOption === undefined && state.interactiveTargets) {
        const canStop = action.optional === true || action.upTo === true
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：手札に戻す裏向きの手元カードを選んでください`,
            candidates: [],
            options,
            optionCards: player.tegamotoFaceDown.map((id) => ({ cardId: id, zone: "tegamotoFaceDown" as const })),
            optional: canStop,
            ...(canStop ? { resolveOnSkip: true as const } : {}),
            action: canStop ? { ...action, asked: true as const } : action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const at = chosenOption !== undefined ? options.indexOf(chosenOption) : options.length - 1
    const cardId = at >= 0 ? player.tegamotoFaceDown.splice(at, 1)[0] : undefined
    if (cardId === undefined) return finish(done)
    addToHand(state, owner, [cardId], { gate: "checked", recordEffectGain: true, beforeNotify: () => log(state, `${sourceName}：${player.name}は裏向きの手元の${getCard(cardId).name}を手札に戻した。`) })
    const { asked: _asked, ...rest } = action
    if (remaining > 1) {
        resolveReturnTegamotoFaceDown(state, owner, self, { ...rest, count: remaining - 1, done: [...done, cardId] }, undefined, sourceName, recordMoved)
    } else {
        finish([...done, cardId])
    }
}
