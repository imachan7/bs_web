// 一騎打（BS33。batspi Q969〜Q980）：相手のスタートステップに、相手が指定する相手のスピリット1体と
// BPを比べ、同じか低い方を破壊する。バトルではない（Q971）ので疲労せず（Q970）、フラッシュタイミングも
// 無い（Q976）。破壊はBP比べによる破壊で、相手の効果で破壊されたことにはならない（Q972・Q973）。
// 相手のスピリットだけを破壊したときの追加効果は action.then で受け取り、破壊の列に並べる
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { DestroyContext, GameState, PlayerId, ResumeFrame } from "../../type"
import { currentLevel, getCard, log } from "../GameState"
import { pickEnemyCandidates } from "../targeting"
import { pickTargets } from "../pickTargets"
import { destroyTargetsBatch } from "../removal"
import { destroyDenial } from "../destroyGate"
import { holdDerived } from "../derivedSettle"
import { runActionFrame } from "../choice"
import { effectiveBp, effectSources, instColors } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"

export function hasIkkidachiChooserSelf(state: GameState, ownerPid: PlayerId): boolean {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "ikkidachiChooserSelf") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && ownerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === state.turnPlayer) continue
            noteCoverage(effect, "ikkidachiChooserSelf")
            return true
        }
    }
    return false
}

const ikkidachiHandler: ActionHandler<"ikkidachi"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    if (!self) return
    // chooser:"self"＝【武士道】（Q1416〜Q1425。【一騎打】としては扱わないため ikkidachiChooserSelf・duringIkkidachi を読まない）
    // chooser:"opponent"＝【一騎打】（Q969〜Q980）
    const isBushido = action.chooser === "self"
    const kwLabel = isBushido ? "武士道" : "一騎打"
    const bpOpts = isBushido ? undefined : ({ duringIkkidachi: true } as const)
    // 指定できるのは相手のスピリットだけ（アルティメットは指定できない）。
    // 相手のスピリットの効果を受けないスピリットは指定できない（Q975・Q1422）ので、耐性判定は
    // 通常の対象候補と同じ pickEnemyCandidates を通す。疲労状態でも指定できる（Q978・Q1424・Q1425）
    const candidates = pickEnemyCandidates(state, opp, owner, Infinity, () => true, instColors(self), "spirit", "other")
    if (candidates.length === 0) {
        log(state, `${sourceName}：${kwLabel}で指定できる相手のスピリットがいなかった。`)
        return
    }
    const selfChooses = isBushido || hasIkkidachiChooserSelf(state, owner)
    let designatedId: string
    if (state.interactiveTargets) {
        const ids = pickTargets(ctx, action, {
            candidates: candidates.map((s) => s.instanceId),
            count: 1,
            upTo: false,
            prompt: selfChooses
                ? `${sourceName}：${kwLabel}でBPを比べる相手のスピリットを指定してください`
                : `${sourceName}：${kwLabel}でBPを比べる自分のスピリットを指定してください`,
            verb: "指定する",
            chooserPid: selfChooses ? owner : opp,
        })
        if (ids === null) return
        designatedId = ids[0]!
    } else if (selfChooses) {
        // 非対話（持ち主指定）：一方的に勝てる（BPが自分より低い）相手がいればその中でBP最大、いなければBP最小
        const myBp = effectiveBp(state, owner, self, bpOpts)
        const beatable = candidates.filter((s) => effectiveBp(state, opp, s, bpOpts) < myBp)
        const pool = beatable.length > 0 ? beatable : candidates
        designatedId = pool.reduce((a, b) => {
            const bpA = effectiveBp(state, opp, a, bpOpts)
            const bpB = effectiveBp(state, opp, b, bpOpts)
            return (beatable.length > 0 ? bpB > bpA : bpB < bpA) ? b : a
        }).instanceId
    } else {
        // 非対話：指定する相手にとって最も有利な、一騎打の間のBPが最大のスピリット
        designatedId = candidates.reduce((a, b) =>
            effectiveBp(state, opp, b, bpOpts) > effectiveBp(state, opp, a, bpOpts) ? b : a,
        ).instanceId
    }
    const designated = candidates.find((s) => s.instanceId === designatedId)
    if (!designated) return
    const selfBp = effectiveBp(state, owner, self, bpOpts)
    const oppBp = effectiveBp(state, opp, designated, bpOpts)
    log(state, `${sourceName}：${kwLabel}。${getCard(self.cardId).name}（BP${selfBp}）と${getCard(designated.cardId).name}（BP${oppBp}）のBPを比べた。`)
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
            ...(isBushido ? { byKeyword: "bushido" as const } : {}),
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
            key: `${owner}:${self.cardId}:${isBushido ? "bushidoThen" : "ikkidachiThen"}`,
            label: `${state.players[owner].name}の${getCard(self.cardId).name}（${kwLabel}）`,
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
