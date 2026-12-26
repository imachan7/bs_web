// 相手のバーストの発動を、自分のスピリットを破壊することで無効にする（BS21-052。kind:"burstActivationNegate"）。
// 聞くのは発動の経路を問わずバースト効果の解決前。無効にしたバーストは効果もフラッシュ効果も解決せずトラッシュへ置く
import { noteCoverage } from "../../../shared/coverage"
import { effectiveBp, effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardInstance, EffectDef, PendingChoice, GameState, PlayerId } from "../type"
import { currentLevel, getCard, log, opponentOf, suspend } from "./GameState"
import { destroySpirit } from "./removal"
import { queueHandReduced } from "./fieldEventTriggers"
import { burstCardIgnoresEffects } from "./keywords/burst"
import { chosenExhaustPayer, findMagicNegateSource, magicNegateOptions, payMagicNegate } from "./magic/negate"

type NegateInfo = NonNullable<PendingChoice["burstNegate"]>

// 無効にできる発生源と、破壊するスピリットの候補。無ければ null（払えないなら聞かない：COST_MODEL §10）
function findBurstNegate(state: GameState, burstPid: PlayerId, burstCardId: string): { pid: PlayerId; effect: Extract<EffectDef, { kind: "burstActivationNegate" }>; candidates: CardInstance[] } | null {
    // 「発動を無効にする」はバーストに掛かる効果なので、効果を受けないバーストには効かない（Q7012・Q7167）
    const pid = opponentOf(burstPid)
    if (burstCardIgnoresEffects(state, burstPid, burstCardId, pid)) return null
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "burstActivationNegate") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            const candidates = state.players[pid].field.spirits.filter((s) => getCard(s.cardId).family.includes(effect.destroyFamily))
            if (candidates.length === 0) continue
            return { pid, effect, candidates }
        }
    }
    return null
}

function trashNegatedBurstCard(state: GameState, burstPid: PlayerId, cardId: string): void {
    const holder = state.players[burstPid]
    if (holder.burst === cardId) {
        holder.burst = null
        holder.burstSet = false
        holder.trashCards.push(cardId)
    } else {
        // 【Uハンド】で手札から発動したバースト：宣言の前はまだ手札にあるので、手札から抜いてトラッシュへ置く（Q5970・Q5971）
        // （スロットに同じカードが別コピーでセットされている場合は、スロット側には触れない）
        const index = holder.hand.indexOf(cardId)
        if (index !== -1) {
            holder.hand.splice(index, 1)
            holder.trashCards.push(cardId)
            queueHandReduced(state, burstPid, 1)
        }
    }
}

// バーストが発動する全経路（発動確認の承認・非対話の自動発動・効果でめくった／条件を無視した発動）が、効果の解決とバーストカードの公開の前に呼ぶ。
// 無効にした・確認を出して中断したなら true（呼び出し側は発動の解決をしない）。
// 非対話（AI・テスト）は払えるなら自動で無効にする（BS21-052＝実効BPの最も低い1体、BS36-XX01＝magicNegate のコスト支払い）
export function negateBurstActivation(state: GameState, burstPid: PlayerId, cardId: string, resume: NegateInfo["resume"]): boolean {
    const found = findBurstNegate(state, burstPid, cardId)
    if (found) {
        if (!state.interactiveTargets) {
            const pick = found.candidates.reduce((min, s) => (effectiveBp(state, found.pid, s) < effectiveBp(state, found.pid, min) ? s : min))
            applyBurstNegate(state, found.pid, pick.instanceId, { burstPid, cardId, resume })
            return true
        }
        suspend(state, {
            pid: found.pid,
            kind: "target",
            prompt: `相手が${getCard(cardId).name}のバーストを発動しました。${found.candidates.length === 1 ? "" : "破壊するスピリットを選ぶと、"}異合のスピリット1体を破壊して発動を無効にしますか？`,
            candidates: found.candidates.map((s) => s.instanceId),
            optional: true,
            action: { type: "noop" },
            selfInstanceId: null,
            burstNegate: { burstPid, cardId, resume },
        })
        return true
    }
    if (burstCardIgnoresEffects(state, burstPid, cardId, opponentOf(burstPid))) return false
    const magicNegate = findMagicNegateSource(state, burstPid, getCard(cardId), { forBurst: true })
    if (!magicNegate) return false
    if (!state.interactiveTargets) {
        payMagicNegate(state, magicNegate, getCard(cardId))
        trashNegatedBurstCard(state, burstPid, cardId)
        return true
    }
    suspend(state, {
        pid: magicNegate.pid,
        kind: "option",
        prompt: `${getCard(magicNegate.inst.cardId).name}：${getCard(cardId).name}のバースト効果を無効にしますか？`,
        candidates: [],
        options: magicNegateOptions(magicNegate),
        optional: true,
        confirm: true,
        action: { type: "noop" },
        selfInstanceId: magicNegate.inst.instanceId,
        burstNegate: { burstPid, cardId, resume, magicNegateSourceId: magicNegate.inst.instanceId },
    })
    return true
}

// magicNegate(alsoBurst:true) の確認で「無効にする」が選ばれたときの後処理。盤面変化で払えなくなっていたら false（呼び出し側が本来の発動を再開する）
export function applyMagicBurstNegateByChoice(state: GameState, info: NegateInfo, chosenOption?: string): boolean {
    const card = getCard(info.cardId)
    const found = findMagicNegateSource(state, info.burstPid, card, { forBurst: true })
    const exhaustPayer = found ? chosenExhaustPayer(found, chosenOption) : null
    if (!found || found.inst.instanceId !== info.magicNegateSourceId || exhaustPayer === null) return false
    payMagicNegate(state, found, card, exhaustPayer)
    trashNegatedBurstCard(state, info.burstPid, info.cardId)
    return true
}

// 破壊することを選んだ：スピリットを破壊し、バーストカードをトラッシュへ置く（発動の後始末や「バースト発動後」の誘発は起きない）
export function applyBurstNegate(state: GameState, pid: PlayerId, instanceId: string, info: NegateInfo): void {
    const found = findBurstNegate(state, info.burstPid, info.cardId)
    if (found) noteCoverage(found.effect, "burstActivationNegate")
    destroySpirit(state, pid, instanceId)
    trashNegatedBurstCard(state, info.burstPid, info.cardId)
    log(state, `${getCard(info.cardId).name}のバーストの発動は無効になり、破棄された。`)
}
