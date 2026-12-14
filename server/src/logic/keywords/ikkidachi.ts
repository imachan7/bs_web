// 一騎打（BS33。batspi Q969〜Q980）：相手のスタートステップに、相手が指定する相手のスピリット1体と
// BPを比べ、同じか低い方を破壊する。バトルではない（Q971）ので疲労せず（Q970）、フラッシュタイミングも
// 無い（Q976）。破壊はBP比べによる破壊で、相手の効果で破壊されたことにはならない（Q972・Q973）。
// 相手のスピリットだけを破壊したときの追加効果は action.then で受け取り、破壊の列に並べる
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { DestroyContext, PlayerId, ResumeFrame } from "../../type"
import { getCard, log } from "../GameState"
import { pickEnemyCandidates } from "../targeting"
import { pickTargets } from "../pickTargets"
import { destroyTargetsBatch } from "../removal"
import { destroyDenial } from "../destroyGate"
import { holdDerived } from "../derivedSettle"
import { runActionFrame } from "../choice"
import { effectiveBp, instColors } from "../../../../shared/rules"

const ikkidachiHandler: ActionHandler<"ikkidachi"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    if (!self) return
    // 指定できるのは相手のスピリットだけ（アルティメットは指定できない）。
    // 相手のスピリットの効果を受けないスピリットは指定できない（Q975）ので、耐性判定は
    // 通常の対象候補と同じ pickEnemyCandidates を通す。疲労状態でも指定できる（Q978 の持ち主側と対）
    const candidates = pickEnemyCandidates(state, opp, Infinity, () => true, instColors(self), "spirit", "other")
    if (candidates.length === 0) {
        log(state, `${sourceName}：一騎打で指定できる相手のスピリットがいなかった。`)
        return
    }
    let designatedId: string
    if (state.interactiveTargets) {
        const ids = pickTargets(ctx, action, {
            candidates: candidates.map((s) => s.instanceId),
            count: 1,
            upTo: false,
            prompt: `${sourceName}：一騎打でBPを比べる自分のスピリットを指定してください`,
            verb: "指定する",
            chooserPid: opp,
        })
        if (ids === null) return
        designatedId = ids[0]!
    } else {
        // 非対話：指定する相手にとって最も有利な、一騎打の間のBPが最大のスピリット
        designatedId = candidates.reduce((a, b) =>
            effectiveBp(state, opp, b, { duringIkkidachi: true }) > effectiveBp(state, opp, a, { duringIkkidachi: true }) ? b : a,
        ).instanceId
    }
    const designated = candidates.find((s) => s.instanceId === designatedId)
    if (!designated) return
    const selfBp = effectiveBp(state, owner, self, { duringIkkidachi: true })
    const oppBp = effectiveBp(state, opp, designated, { duringIkkidachi: true })
    log(state, `${sourceName}：一騎打。${getCard(self.cardId).name}（BP${selfBp}）と${getCard(designated.cardId).name}（BP${oppBp}）のBPを比べた。`)
    // 同じか低い方が破壊される。BP比べでは破壊されない個体は残り、相手側の判定は通常どおり
    const losers: { pid: PlayerId; inst: typeof self; otherPid: PlayerId; other: typeof self }[] = []
    if (selfBp <= oppBp) losers.push({ pid: owner, inst: self, otherPid: opp, other: designated })
    if (oppBp <= selfBp) losers.push({ pid: opp, inst: designated, otherPid: owner, other: self })
    const destroyed = losers.filter((l) => destroyDenial(state, { ownerPid: l.pid, target: l.inst, cause: "bpCompare" }) === null)
    for (const l of losers) {
        if (!destroyed.includes(l)) log(state, `${getCard(l.inst.cardId).name}はBP比べでは破壊されなかった。`)
    }
    if (destroyed.length === 0) return
    const effectId = ctx.destroyContext.effectId
    const targets = destroyed.map((l) => {
        const context: DestroyContext = {
            ...(effectId !== undefined ? { effectId } : {}),
            bpCompare: true,
            sourcePid: l.otherPid,
            sourceInstanceId: l.other.instanceId,
            sourceCardId: l.other.cardId,
            sourceColors: instColors(l.other),
        }
        return { pid: l.pid, instanceId: l.inst.instanceId, context }
    })
    // 追加効果は、相手のスピリットだけが破壊され持ち主が残るときだけ、破壊の列に並べる。
    // 列の中で「フィールドに残る／戻る」が先に解決して破壊が無かったことになれば、
    // requiresPendingDestructionOf のガードで空振りする
    const onlyOpponentDestroyed = destroyed.length === 1 && destroyed[0]!.pid === opp
    if (onlyOpponentDestroyed && effectId !== undefined) {
        const frame: Extract<ResumeFrame, { kind: "action" }> = {
            kind: "action",
            selfInstanceId: self.instanceId,
            actorPid: owner,
            action: action.then,
            sourceInstanceId: self.instanceId,
            sourceCardId: self.cardId,
            sourceType: "spirit",
            requiresPendingDestructionOf: designated.instanceId,
        }
        holdDerived(state, effectId, [{
            key: `${owner}:${self.cardId}:ikkidachiThen`,
            label: `${state.players[owner].name}の${getCard(self.cardId).name}（一騎打）`,
            frame,
            run: () => runActionFrame(state, owner, frame),
        }])
    }
    destroyTargetsBatch(state, owner, targets, { ...(effectId !== undefined ? { effectId } : {}), bpCompare: true, sourcePid: owner, sourceInstanceId: self.instanceId })
    if (onlyOpponentDestroyed && effectId === undefined) {
        // 効果の外から直接解決された場合（通常は step 誘発の中なので effectId がある）
        ctx.resolve(action.then)
    }
}

const ikkidachi = { ikkidachi: ikkidachiHandler } satisfies Partial<ActionRegistry>
export default ikkidachi
