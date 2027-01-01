// 場に残るマジック（BS19-099 等）の配置と破棄。置き場所は PlayerState.field.magics、
// 中身の継続効果・fieldEvent は effectSources() がこの配列を返すことで効く（shared/rules/level.ts）
import { takeFromTrash } from "./trash"
import { inUseOf, redirectMagicInUse } from "../magic/inUse"
import type { ActionCtx, ActionRegistry, ResolveOpts } from "../actions/types"
import type { CardInstance, EffectAction, GameState, PlayerId, PlayerState } from "../../type"
import { createInstance, getCard, log, opponentOf, suspend } from "../GameState"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { matchesPick } from "../actions/revealAction"
import { handGainDenial } from "../handGate"
import { notifyHandGained } from "../fieldEventTriggers"
import { recordMoved } from "../record"
import { notifyOwnFieldMagicPlaced } from "../handFreeSummon"
import { cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { notifyTrashGained } from "../rebirth"
import { vacateBurst } from "../burstSlot"

type MoveCards = Extract<EffectAction, { type: "moveCards" }>

// フィールドのマジックから instanceId で1枚を探す（F3435-11 の《煌臨》先・ソウルコア移動元）
export function findFieldMagic(player: PlayerState, instanceId: string): CardInstance | undefined {
    return player.field.magics.find((m) => m.instanceId === instanceId)
}

// フィールドのマジックに《煌臨》で重ねたあと、field.magics から抜く（置き先の field.spirits 等への追加は呼び出し側）
export function takeFieldMagicForKourin(state: GameState, pid: PlayerId, target: CardInstance): boolean {
    const magics = state.players[pid].field.magics
    const idx = magics.indexOf(target)
    if (idx < 0) return false
    magics.splice(idx, 1)
    return true
}

// フィールドのマジック1枚に自分のリザーブのコアを count 個置く（F3435-11・BSC34-X05・Q12348）。
// 通常コアを優先し、通常コアが足りない分だけ[ソウルコア]を移す
export function placeReserveCoresOnFieldMagic(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    count: number,
): void {
    const player = state.players[pid]
    const n = Math.min(count, player.reserve)
    if (n <= 0) return
    const soulInReserve = player.soulCore?.zone === "reserve"
    const normalAvailable = player.reserve - (soulInReserve ? 1 : 0)
    const normalToMove = Math.min(n, normalAvailable)
    const moveSoul = soulInReserve && n > normalAvailable
    if (normalToMove > 0) {
        player.reserve -= normalToMove
        target.cores += normalToMove
    }
    if (moveSoul) {
        moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: target.instanceId }, { by: "effect", effectPid: pid })
    }
    log(state, `${player.name}はリザーブのコア${n}個をフィールドの${getCard(target.cardId).name}に置いた。`)
}

// フィールドに置いてあるマジック1枚を持ち主のトラッシュへ破棄する（破棄条件の fieldEvent・moveFromFieldMagic から呼ぶ）
export function trashFieldMagic(state: GameState, ownerPid: PlayerId, inst: CardInstance, effectOwnerPid?: PlayerId): void {
    if (effectOwnerPid !== undefined && cardSelfImmuneInZone(state, ownerPid, inst.cardId, "fieldMagic", effectOwnerPid)) {
        log(state, `${getCard(inst.cardId).name}は効果で破棄されない。`)
        return
    }
    const player = state.players[ownerPid]
    const index = player.field.magics.findIndex((m) => m.instanceId === inst.instanceId)
    if (index === -1) return
    player.field.magics.splice(index, 1)
    const zid = zoneCardId(inst)
    player.trashCards.push(zid)
    notifyTrashGained(state, ownerPid, [zid])
    log(state, `${getCard(inst.cardId).name}は破棄され、${player.name}のトラッシュへ置かれた。`)
}

// moveCards（alsoFrom:"fieldMagic"＋dest:"trash"）で選んだフィールドマジック1枚を破棄し、残り枚数で続行する
export function trashFieldMagicStep(ctx: ActionCtx, zonePid: PlayerId, instId: string | undefined, cardId: string | undefined, restAction: MoveCards, carryCtx: ResolveOpts): boolean {
    const inst = ctx.state.players[zonePid].field.magics.find((m) => m.instanceId === instId && (cardId === undefined || m.cardId === cardId))
    if (!inst) return false
    trashFieldMagic(ctx.state, zonePid, inst)
    const done = restAction.done ?? []
    const doneFrom = [...(restAction.doneFrom ?? done.map(() => restAction.from)), "fieldMagic" as const]
    const nextCount = restAction.count === "all" || restAction.count === undefined ? "all" : restAction.count - 1
    ctx.resolve({ ...restAction, count: nextCount, done: [...done, inst.cardId], doneFrom } as MoveCards, { ...carryCtx, chosenOption: undefined, chosenCardIndex: undefined })
    return true
}

// moveCards from:"fieldMagic" の候補：ゾーンの持ち主（side）のフィールドに残っているマジックで pick に合うもの（BSC18-008・026）
export function fieldMagicCandidates(state: GameState, owner: PlayerId, action: MoveCards, selfCardId?: string): CardInstance[] {
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    return state.players[zonePid].field.magics.filter(
        (m) =>
            matchesPick(m.cardId, action.pick, undefined, selfCardId, state, zonePid) &&
            !(action.dest === "trash" && cardSelfImmuneInZone(state, zonePid, m.cardId, "fieldMagic", owner)),
    )
}

// moveCards（alsoFrom:"fieldMagic"）の候補一覧を共通エントリ形式へ絞る
export function fieldMagicUnifiedEntries(
    state: GameState,
    owner: PlayerId,
    action: MoveCards,
    selfCardId: string | undefined,
    done: readonly string[],
    fits: (cardId: string) => boolean,
): { zone: "fieldMagic"; index: number; instanceId: string; cardId: string }[] {
    return fieldMagicCandidates(state, owner, action, selfCardId)
        .filter((m) => fits(m.cardId) && (action.pick?.distinctNames !== true || !done.some((d) => getCard(d).name === getCard(m.cardId).name)) && (action.pick?.sameCost !== true || done.length === 0 || getCard(m.cardId).cost === getCard(done[0]!).cost))
        .map((m) => ({ zone: "fieldMagic" as const, index: -1, instanceId: m.instanceId, cardId: m.cardId }))
}

// フィールドに置いてあるマジック1枚を持ち主の手札へ戻す（moveFromFieldMagic・invokeFieldMagicEffect で共用）
export function returnFieldMagicToHand(state: GameState, zonePid: PlayerId, inst: CardInstance, sourceName: string): boolean {
    const denied = handGainDenial(state, { pid: zonePid, from: "fieldMagic", cause: "effect" })
    if (denied !== null) {
        log(state, `${sourceName}：${denied}。`)
        return false
    }
    const player = state.players[zonePid]
    const before = player.field.magics.length
    player.field.magics = player.field.magics.filter((m) => m.instanceId !== inst.instanceId)
    if (player.field.magics.length === before) return false
    player.hand.push(zoneCardId(inst))
    log(state, `${getCard(inst.cardId).name}は${player.name}の手札に戻った。`)
    notifyHandGained(state, zonePid, 1)
    return true
}

// moveCards from:"fieldMagic"：フィールドのマジックを1枚ずつ選んで dest（"trash"＝破棄／"hand"）へ送る。
// 選ぶのは効果の持ち主（場の個体なので kind:"target"。選んだ個体は targetInstanceId で戻る）。
// asked＝選択を出したあとの再入（targetInstanceId が無ければ選ばずに終えた）。動いたカードは lastMoved に書く
export function moveFromFieldMagic(ctx: ActionCtx, action: MoveCards): void {
    const { state, owner, self, sourceName } = ctx
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    const done = action.done ?? []
    const left = action.count === "all" ? Infinity : (action.count ?? 1) - done.length
    const finish = (): void => recordMoved(state, done)
    if (action.dest !== "trash" && action.dest !== "hand") {
        log(state, `${sourceName}：フィールドのマジックをその行き先へは動かせない。`)
        finish()
        return
    }
    const cands = fieldMagicCandidates(state, owner, action, ctx.sourceCardId ?? self?.cardId)
    const send = (inst: CardInstance): void => {
        if (action.dest === "hand") {
            if (!returnFieldMagicToHand(state, zonePid, inst, sourceName)) return
        } else {
            trashFieldMagic(state, zonePid, inst, owner)
        }
        const { asked: _a, ...rest } = action
        ctx.resolve({ ...rest, done: [...done, inst.cardId] })
    }
    if (action.asked) {
        const chosen = cands.find((m) => m.instanceId === ctx.targetInstanceId)
        if (chosen === undefined) {
            finish()
            return
        }
        send(chosen)
        return
    }
    if (left <= 0 || cands.length === 0) {
        if (done.length === 0) log(state, `${sourceName}：対象になるマジックがなかった。`)
        finish()
        return
    }
    const optional = action.optional === true || action.upTo === true
    if (state.interactiveTargets && (cands.length >= 2 || optional)) {
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：${action.dest === "hand" ? "手札に戻す" : "破棄する"}マジックを選んでください${optional ? "（選ばない場合は終了します）" : ""}`,
            candidates: cands.map((m) => m.instanceId),
            optional,
            ...(optional ? { resolveOnSkip: true } : {}),
            action: { ...action, asked: true },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    // 自動（テスト・AI）：コスト最大、同コストは後から置かれた方
    const best = cands.reduce((b, m) => (getCard(m.cardId).cost >= getCard(b.cardId).cost ? m : b))
    send(best)
}

// このカード（マジック）を自分のフィールドに置く。使用中・バーストエリア・トラッシュのどこにあるかで抜き方が違う。
// 置けたら true、どこにも無ければ false（ログは出さない。出すかどうかは呼び出し側）
// placeSelfOnField と、ライフ減少ガードの「その後、このカードをフィールドに置ける」（tegamotoLifeGuard.ts）が共用する
export function placeMagicCardOnField(state: GameState, owner: PlayerId, sourceCardId: string): boolean {
    const player = state.players[owner]
    const cardName = getCard(sourceCardId).name
    const placed = createInstance(sourceCardId, state.turn, 0)
    if (redirectMagicInUse(state, owner, sourceCardId, "field", placed.instanceId)) {
        player.field.magics.push(placed)
        log(state, `${cardName}は${player.name}のフィールドに置かれた。`)
        notifyOwnFieldMagicPlaced(state, owner, sourceCardId)
        return true
    }
    // バーストの thenPay から発揮されたマジックはバーストエリアに残っている（finishBurstActivation で二重にトラッシュへ送らないようここで抜く）
    if (player.burst === sourceCardId) {
        vacateBurst(player)
        player.field.magics.push(placed)
        log(state, `${cardName}は${player.name}のフィールドに置かれた。`)
        notifyOwnFieldMagicPlaced(state, owner, sourceCardId)
        return true
    }
    const index = player.trashCards.lastIndexOf(sourceCardId)
    if (index === -1) return false
    takeFromTrash(state, owner, index, "rule")
    player.field.magics.push(createInstance(sourceCardId, state.turn, 0))
    log(state, `${cardName}は${player.name}のフィールドに置かれた。`)
    notifyOwnFieldMagicPlaced(state, owner, sourceCardId)
    return true
}

// デッキから破棄/除外される前に抜き取ったマジック1枚をそのままフィールドに置く（F49-7・onMilledFromDeck の toFieldMagic 用）
export function placeDetachedMagicOnField(state: GameState, owner: PlayerId, cardId: string): void {
    const player = state.players[owner]
    const placed = createInstance(cardId, state.turn, 0)
    player.field.magics.push(placed)
    log(state, `${getCard(cardId).name}は${player.name}のフィールドに置かれた。`)
    notifyOwnFieldMagicPlaced(state, owner, cardId)
}

const handlers = {
    // 解決中（使用中）のこのマジックをフィールドへ置く（解決し終えてもトラッシュへ行かない。magic/inUse.ts）
    placeSelfOnField: (ctx, action) => {
        const { state, owner, self, sourceCardId, sourceName } = ctx
        if (sourceCardId === undefined) {
            log(state, `${sourceName}：フィールドに置くカードが特定できなかった。`)
            return
        }
        const player = state.players[owner]
        // マジックは self が無く sourceName が「効果」になるので、表示はカード名で出す
        const cardName = getCard(sourceCardId).name
        // ask（「〜置くことができる」）：置く前に1回だけ聞く。確認を済ませた action（ask を外したもの）が再入する（return.ask と同じ作法）。
        // 使用中・バーストエリア（thenPay 経由）・トラッシュのどこにも無ければ聞かない
        if (action.ask === true && state.interactiveTargets && (inUseOf(state, owner, sourceCardId) || player.burst === sourceCardId || player.trashCards.includes(sourceCardId))) {
            const { ask: _ask, ...confirmed } = action
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${cardName}：このマジックカードを自分のフィールドに置きますか？`,
                candidates: [],
                options: ["置く"],
                optional: true,
                confirm: true,
                action: confirmed,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        if (!placeMagicCardOnField(state, owner, sourceCardId)) {
            log(state, `${cardName}：トラッシュにこのカードが見つからなかった。`)
        }
    },
    trashSelfFromField: (ctx, _action) => {
        const { state, owner, self } = ctx
        if (!self) return
        trashFieldMagic(state, owner, self)
    },
    returnSelfFromField: (ctx, _action) => {
        const { state, owner, self, sourceName } = ctx
        if (!self) return
        if (returnFieldMagicToHand(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
    },
} satisfies Partial<ActionRegistry>

export default handlers
