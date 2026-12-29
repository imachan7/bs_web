// kind:"lifeDamageReplace"：アタックが相手のライフを減らすとき、通常の減少の代わりに action を解決する
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import { currentLevel, findInstanceAnywhere, getCard, pushResumeFrames } from "./GameState"
import { matchesFamilyFilter, resolveAction } from "./EffectModules"
import { battleSides, effectSources } from "../../../shared/rules"
import { requestActivationConfirm } from "./targeting"

type LifeFrame = Extract<ResumeFrame, { kind: "lifeDamageResolve" }>

interface Candidate {
    source: CardInstance
    effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageReplace" }>
}

// 置き換え先の removeCores（相手ライフ）には印を付け、ライフ減少の誘発を二重に発火させない。
// 誘発は settle の afterLifeDamage がアタックによる減少として1回だけ発火する（#1886）
function withLifeTriggersByCaller(action: EffectAction): EffectAction {
    if (action.type === "removeCores") return { ...action, lifeTriggersByCaller: true }
    if (action.type === "if") {
        return {
            ...action,
            then: withLifeTriggersByCaller(action.then),
            ...(action.else !== undefined ? { else: withLifeTriggersByCaller(action.else) } : {}),
        }
    }
    if (action.type === "sequence" || action.type === "simultaneous") {
        return { ...action, actions: action.actions.map(withLifeTriggersByCaller) }
    }
    return action
}

function candidatesFor(state: GameState, attackerPid: PlayerId, attacker: CardInstance): Candidate[] {
    const found: Candidate[] = []
    for (const source of effectSources(state, attackerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "lifeDamageReplace") continue
            if (!entryActive(state, attackerPid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && attackerPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && attackerPid === state.turnPlayer) continue
            }
            if (effect.target === "self" ? source.instanceId !== attacker.instanceId : effect.familyFilter !== undefined && !matchesFamilyFilter(state, attackerPid, attacker, effect.familyFilter)) continue
            found.push({ source, effect })
        }
    }
    return found
}

// 複製した盤面で試し、相手のライフが何個減るかを数える（action の形に依存せず「効かない」を判定するため）
function reductionOf(state: GameState, attackerPid: PlayerId, c: Candidate): number {
    const sim = structuredClone(state)
    sim.interactiveTargets = false
    sim.pendingChoice = null
    const { defenderPid } = battleSides(state)
    resolveAction(sim, attackerPid, findInstanceAnywhere(sim, c.source.instanceId) ?? null, c.effect.action)
    return state.players[defenderPid].life - sim.players[defenderPid].life
}

// ライフ以外の盤面の写し（ライフを動かさない置換の「効くか」の判定に使う。ログや選択待ちは含めない）
function boardFingerprint(state: GameState): string {
    return JSON.stringify(state.players, (key, value) => (key === "life" ? undefined : value))
}

// ライフを動かさない置換（noLifeReduction）の提示条件は、ライフ減少量でなく action 自身の成立で見る。
// draw は自分のデッキが count 枚以上あること（Q5110「実際にライフを減らすときに選ぶ」）。
// それ以外の形は、複製盤面で試してライフ以外の盤面が変われば成立とみなす
function markedApplies(state: GameState, attackerPid: PlayerId, c: Candidate): boolean {
    const action = c.effect.action
    if (action.type === "draw") {
        const count = typeof action.count === "number" ? action.count : 1
        return state.players[attackerPid].deck.length >= count
    }
    const sim = structuredClone(state)
    sim.interactiveTargets = false
    sim.pendingChoice = null
    const before = boardFingerprint(sim)
    resolveAction(sim, attackerPid, findInstanceAnywhere(sim, c.source.instanceId) ?? null, action)
    return boardFingerprint(sim) !== before
}

// 置換が成立しうるなら引き取る。複数当たるときは減るコアが最も多い1つだけを提示する
// （どれか1つしか使えないが、候補どうしの選択は聞かない。現行の2枚は同じ段階表）。
// ライフを動かさない置換は減少量0として扱うので、ライフを減らす置換が同居すればそちらが優先する
// immediate=true は非対話でその場で解決済み（呼び出し側が settle を続ける）、false は確認待ちで再開スタックに積んだ
// 確認文とボタンの文字は組で作る（別々に条件を並べるとずれる。#2185）
function lifeDamageReplaceConfirmText(
    source: CardInstance,
    effect: Candidate["effect"],
): { prompt: string; accept: string } {
    const name = getCard(source.cardId).name
    if (!effect.noLifeReduction) {
        return { prompt: `${name}：ライフを減らす代わりに、相手のライフのコアをリザーブに置きますか？`, accept: "置く" }
    }
    if (effect.action.type === "draw") {
        return {
            prompt: `${name}：ライフを減らす代わりに、デッキから${typeof effect.action.count === "number" ? effect.action.count : 1}枚ドローしますか？`,
            accept: "ドローする",
        }
    }
    return { prompt: `${name}：ライフを減らす代わりに、この効果を発揮しますか？`, accept: "発動する" }
}

export function startLifeDamageReplace(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
): { frame: LifeFrame; immediate: boolean } | null {
    let best: { c: Candidate; n: number } | null = null
    let marked: Candidate | null = null
    for (const c of candidatesFor(state, attackerPid, attacker)) {
        if (c.effect.noLifeReduction) {
            if (marked === null && markedApplies(state, attackerPid, c)) marked = c
            continue
        }
        const n = reductionOf(state, attackerPid, c)
        if (n > 0 && (!best || n > best.n)) best = { c, n }
    }
    const chosen = best?.c ?? marked
    if (!chosen) return null
    const { source, effect } = chosen
    noteCoverage(effect, "lifeDamageReplace")
    const { defenderPid } = battleSides(state)
    const frame: LifeFrame = {
        kind: "lifeDamageResolve",
        step: 0,
        attackerPid,
        defenderPid,
        attackerSnapshot: { ...attacker },
        dealt: 0,
        lifeTriggers: false,
        settle: { lifeBefore: state.players[defenderPid].life, ...(effect.noLifeReduction ? { noLifeReduction: true as const } : {}) },
    }
    if (state.interactiveTargets) {
        const { prompt, accept } = lifeDamageReplaceConfirmText(source, effect)
        requestActivationConfirm(state, attackerPid, prompt, withLifeTriggersByCaller(effect.action), source, undefined, undefined, accept)
        // 確認の答え（実行したか）を締めが読めるよう、確認そのものに印を付ける（choice.ts が settle.executed へ載せる）
        if (effect.noLifeReduction && state.pendingChoice?.confirm === true && state.pendingChoice.selfInstanceId === source.instanceId) {
            state.pendingChoice.lifeDamageReplace = true
        }
        pushResumeFrames(state, [frame])
        return { frame, immediate: false }
    }
    resolveAction(state, attackerPid, source, withLifeTriggersByCaller(effect.action))
    // 非対話は確認なしで実行する（既存の置換と同じ）。実行したことを控えへ明示的に載せる
    if (frame.settle?.noLifeReduction) frame.settle.executed = true
    return { frame, immediate: true }
}
