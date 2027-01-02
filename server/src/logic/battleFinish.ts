// 概念: 最後まで進まなかったバトルの終わり方（アタッカーやブロッカーが途中で場を離れた・効果で終わった）。
// ふつうに解決したとき（battleResolve の step 9〜14、ライフ受けの step 5〜8）と同じ手順・同じ順番を、途中で選択が挟まっても続きから進める：
//   ①残っている参加者の『バトル終了時』（アタッカー → ブロッカー。CONFIRMED_RULES 180〜182行）→ ②「バトル終了時」の予約
//   → ③「バトル終了時に破壊する」印 → ④【光芒】 → ⑤片付け
// 終わり方ごとに手順を書くと抜けが出る（2027-01-02：アタッカーが消滅したときだけ、③と⑤の後の「アタックステップを終了する」が抜けていた）。
// バトルを途中で終わらせる処理を足すときは、clearBattle を直接呼ばずにこれを呼ぶ
import { attackingIds, battleSides, findCombatant } from "../../../shared/rules"
import { battleBlockerIds, type CardInstance, type GameState, type ResumeFrame } from "../type"
import { destroyMarkedAtBattleEnd, fireBattleEndFor, resumeBattleCompare, resumeBattleResolution, resumeLifeDamageResolution } from "./battleResolve"
import { clearBattle, pushResumeFrames, resolveBattleEndActions } from "./GameState"
import { resolveKoboOnBattleEnd } from "./keywords/kobo"

export type BattleFinishFrame = Extract<ResumeFrame, { kind: "battleFinish" }>

export function finishInterruptedBattle(state: GameState): void {
    const battle = state.battle
    if (!battle) return
    const { attackerPid, defenderPid } = battleSides(state)
    const attackers = attackingIds(state)
    const blockers = battleBlockerIds(battle)
    const blockerPid = battle.blockerPid ?? defenderPid
    const frame: BattleFinishFrame = {
        kind: "battleFinish",
        step: "participants",
        attackerPid,
        participants: [
            ...attackers.map((id) => ({ pid: attackerPid, id, role: "attacker" as const, ...(blockers[0] !== undefined ? { opponentId: blockers[0] } : {}) })),
            ...blockers.map((id) => ({ pid: blockerPid, id, role: "blocker" as const, opponentId: battle.attackerInstanceId })),
        ],
    }
    if (state.pendingChoice) pushResumeFrames(state, [frame])
    else resumeBattleFinish(state, frame)
}

// 中断していた終わり方の続き（drainResumeStack からも呼ぶ）
export function resumeBattleFinish(state: GameState, frame: BattleFinishFrame): void {
    const stopped = (next: BattleFinishFrame): boolean => {
        if (!state.pendingChoice) return false
        pushResumeFrames(state, [next])
        return true
    }
    let { step, participants } = frame
    if (step === "participants") {
        while (participants.length > 0) {
            const [p, ...rest] = participants
            participants = rest
            const inst = findCombatant(state.players[p!.pid], p!.id)
            if (inst && !state.winner) fireBattleEndFor(state, p!.pid, inst, p!.role, p!.opponentId)
            if (stopped({ ...frame, participants })) return
        }
        step = "reserved"
    }
    if (step === "reserved") {
        resolveBattleEndActions(state)
        // 予約の残りがまだあるので、同じ段から続ける
        if (stopped({ ...frame, step: "reserved", participants: [] })) return
        step = "marked"
    }
    if (step === "marked") {
        destroyMarkedAtBattleEnd(state)
        if (stopped({ ...frame, step: "kobo", participants: [] })) return
        step = "kobo"
    }
    if (step === "kobo") {
        // 場を離れたアタッカーの【光芒】も、控えておいた実体参照から読む（2026-08-23 ユーザー確認）
        const refs = [state.battleAttackerRef, ...(state.battleCoAttackerRefs ?? [])].filter((r): r is CardInstance => r !== undefined)
        for (const ref of refs) resolveKoboOnBattleEnd(state, frame.attackerPid, findCombatant(state.players[frame.attackerPid], ref.instanceId) ?? ref)
        if (stopped({ ...frame, step: "clear", participants: [] })) return
    }
    clearBattle(state)
}

// 中断していたバトルの続き（解決・ライフ受け・途中で終わるとき）。drainResumeStack がまとめてここへ渡す
const BATTLE_FRAMES = ["battleResolve", "battleResolveStart", "lifeDamageResolve", "battleFinish"] as const
type BattleFrame = Extract<ResumeFrame, { kind: (typeof BATTLE_FRAMES)[number] }>

export function isBattleFrame(frame: ResumeFrame): frame is BattleFrame {
    return (BATTLE_FRAMES as readonly string[]).includes(frame.kind)
}

export function resumeBattleFrame(state: GameState, frame: BattleFrame): void {
    switch (frame.kind) {
        case "battleResolve":
            return resumeBattleResolution(state, frame) // ＞６破壊処理〜＞７バトル終了の続きのステップから
        case "battleResolveStart":
            return resumeBattleCompare(state)
        case "lifeDamageResolve":
            return resumeLifeDamageResolution(state, frame)
        case "battleFinish":
            return resumeBattleFinish(state, frame)
    }
}
