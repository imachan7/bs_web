// 手元とフィールドの該当カードを、1つの一覧から1枚選んで持ち主のデッキの下に戻す（CB07-034 Q13479。FCB07-5）
import { tegamotoReturnToDeckBottomCandidates } from "../../../../shared/rules/targetCandidates"
import type { CardInstance, EffectAction, PlayerId } from "../../type"
import { flushBounces, markBounce } from "../bounce"
import { findSpiritAny } from "../EffectModules"
import { getCard, log, opponentOf, suspend } from "../GameState"
import { gatePickedTargets } from "../pickTargets"
import { recordMoved } from "../record"
import { pushDeckBottomWithTegamotoOffer } from "../zones/deckBottomToTegamoto"
import { attemptOf } from "./filter"
import type { ActionCtx } from "./types"

type TegamotoOrFieldReturn = Extract<EffectAction, { type: "return"; to: "deckBottom"; alsoFrom?: "tegamoto" }>

export function returnFromTegamotoOrField(ctx: ActionCtx, action: TegamotoOrFieldReturn, pool: CardInstance[]): void {
    const { state, owner, self, srcColors, sourceName } = ctx
    const opp = opponentOf(owner)
    const returnOneTegamoto = (pid: PlayerId, index: number, cardId: string): void => {
        const targetPlayer = state.players[pid]
        if (targetPlayer.tegamoto[index] !== cardId) {
            log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
            return
        }
        targetPlayer.tegamoto.splice(index, 1)
        const toDeckIds = pushDeckBottomWithTegamotoOffer(state, pid, [cardId], owner, srcColors, "tegamoto")
        if (toDeckIds.length > 0) {
            log(state, `${targetPlayer.name}は手元の「${getCard(cardId).name}」をデッキの下に戻した。`)
        }
        recordMoved(state, [cardId])
    }
    const returnOneField = (instId: string): void => {
        const found = findSpiritAny(state, instId)
        if (!found) {
            log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
            return
        }
        const passedOne = gatePickedTargets(
            ctx,
            action,
            [instId],
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "bounce", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner,
        )
        if (passedOne === null) return
        const movedOne: string[] = []
        for (const id of passedOne) {
            const f = findSpiritAny(state, id)
            if (!f) continue
            if (markBounce(state, f.pid, f.inst, "deckBottom", sourceName, action.pierce !== undefined ? { pierce: action.pierce } : undefined)) movedOne.push(f.inst.cardId)
        }
        flushBounces(state, passedOne)
        recordMoved(state, movedOne)
    }
    if (ctx.chosenOption !== undefined && action.alsoFromCandidateKeys !== undefined) {
        const n = Number(/^(\d+)\./.exec(ctx.chosenOption)?.[1] ?? "0")
        const key = action.alsoFromCandidateKeys[n - 1]
        const parts = key?.split(":") ?? []
        if (parts[0] === "tegamoto") {
            returnOneTegamoto(parts[1] as PlayerId, Number(parts[2]), parts[3]!)
            return
        }
        if (parts[0] === "field") {
            returnOneField(parts[1]!)
            return
        }
        log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
        return
    }
    type MixedEntry =
        | { kind: "tegamoto"; pid: PlayerId; index: number; cardId: string; label: string; key: string }
        | { kind: "field"; pid: PlayerId; instanceId: string; cardId: string; label: string; key: string }
    const tegamotoEntries: MixedEntry[] = tegamotoReturnToDeckBottomCandidates(state, owner, action).map((t) => ({
        kind: "tegamoto",
        pid: t.pid,
        index: t.index,
        cardId: t.cardId,
        label: `${getCard(t.cardId).name}（${t.pid === owner ? "自分の手元" : "相手の手元"}）`,
        key: `tegamoto:${t.pid}:${t.index}:${t.cardId}`,
    }))
    const fieldEntries: MixedEntry[] = pool.map((s) => {
        const pid = findSpiritAny(state, s.instanceId)?.pid ?? opp
        return {
            kind: "field",
            pid,
            instanceId: s.instanceId,
            cardId: s.cardId,
            label: `${getCard(s.cardId).name}（${pid === owner ? "自分のフィールド" : "相手のフィールド"}）`,
            key: `field:${s.instanceId}`,
        }
    })
    const entries: MixedEntry[] = [...tegamotoEntries, ...fieldEntries]
    if (entries.length === 0) {
        log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
        return
    }
    if (state.interactiveTargets && entries.length >= 2) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：デッキの下に戻すカードを選んでください`,
            candidates: [],
            options: entries.map((e, i) => `${i + 1}. ${e.label}`),
            optionCards: entries.map((e) => ({ cardId: e.cardId, zone: e.kind })),
            optional: action.upTo === true,
            action: { ...action, alsoFromCandidateKeys: entries.map((e) => e.key) },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const first = entries[0]!
    if (first.kind === "tegamoto") returnOneTegamoto(first.pid, first.index, first.cardId)
    else returnOneField(first.instanceId)
}
