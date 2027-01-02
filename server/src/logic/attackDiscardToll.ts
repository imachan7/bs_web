// F31-9：アタック／アタックするかわりの起動能力の宣言に要る手札破棄
// （globalConstraint "attackRequiresHandDiscard"。BSC31-052-1。Q23654・Q26951）の
// 選択待ちと破棄の解決。要求枚数と破棄候補の判定は shared の attackHandDiscardRequirement 1か所。
// ブロックの追加コスト（blockDiscardToll.ts）と同じ作法：対話時に選ぶ余地があれば聞き、
// 候補が必要枚数ちょうどなら聞かずに自動で詰める。非対話（smoke・AI）は先頭から自動で破棄する
import { attackHandDiscardRequirement } from "../../../shared/rules"
import type { CardInstance, GameState, PaySource, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { notifyHandDiscardedByEffect } from "./fieldEventTriggers"
import { takeFromHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

export interface AttackDiscardResume {
    mode: "attack" | "activate"
    effectId?: string
    coAttackerInstanceIds?: string[] | undefined
    targetSpiritInstanceId?: string | undefined
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    allowRested?: boolean
}

// 対話時に、破棄する手札を選ぶ余地があれば選択待ちを立てて true を返す。
// pickedHandIndices は既に選んだ分（再入で増えていく）。宣言自体はまだ成立していないので、
// 答えを持って doAttack／doActivateAbility をやり直しても二重に破棄しない
export function askAttackDiscardIfNeeded(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    resume: AttackDiscardResume,
    pickedHandIndices: number[],
    coInsts?: readonly CardInstance[],
): boolean {
    if (!state.interactiveTargets) return false
    const req = attackHandDiscardRequirement(state, pid, inst, coInsts)
    if (pickedHandIndices.length >= req.count) return false
    const candidates = req.eligibleHandIndices.filter((i) => !pickedHandIndices.includes(i))
    const need = req.count - pickedHandIndices.length
    if (candidates.length <= need) return false
    const prompt =
        req.count > 1
            ? `アタックのため破棄する手札を選んでください（${String(pickedHandIndices.length + 1)}/${String(req.count)}枚目）`
            : "アタックのため破棄する手札を選んでください"
    suspend(state, {
        pid,
        kind: "card",
        cardZone: "hand",
        cardOwner: pid,
        cardIndices: candidates,
        prompt,
        candidates: [],
        optional: false,
        attackDiscardPick: {
            attackerPid: pid,
            instanceId: inst.instanceId,
            ...(resume.coAttackerInstanceIds !== undefined && resume.coAttackerInstanceIds.length > 0 ? { coAttackerInstanceIds: resume.coAttackerInstanceIds } : {}),
            mode: resume.mode,
            ...(resume.effectId !== undefined ? { effectId: resume.effectId } : {}),
            ...(resume.targetSpiritInstanceId !== undefined ? { targetSpiritInstanceId: resume.targetSpiritInstanceId } : {}),
            ...(resume.paySources !== undefined ? { paySources: resume.paySources } : {}),
            ...(resume.paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve: resume.paySoulCoreFromReserve } : {}),
            ...(resume.allowRested !== undefined ? { allowRested: resume.allowRested } : {}),
            pickedHandIndices: [...pickedHandIndices],
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return true
}

// 選んだ（または非対話で自動決定した）手札をまとめて破棄する。
// 破棄は相手の効果によるものとして通知する（手札破棄で誘発する効果・手札減少の列）。
// 呼び出し側は宣言成立の直前（疲労・バトル作成・コスト支払いの前）に呼ぶこと
export function applyAttackDiscardToll(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    pickedHandIndices: number[] = [],
    coInsts?: readonly CardInstance[],
): void {
    const req = attackHandDiscardRequirement(state, pid, inst, coInsts)
    if (req.count === 0) return
    const player = state.players[pid]
    const indices = [...pickedHandIndices]
    for (const i of req.eligibleHandIndices) {
        if (indices.length >= req.count) break
        if (!indices.includes(i)) indices.push(i)
    }
    const valid = indices.filter((idx) => player.hand[idx] !== undefined)
    const discarded: string[] = []
    for (const idx of valid) {
        const cardId = player.hand[idx]!
        discarded.push(cardId)
        putToTrash(state, pid, cardId)
        log(state, `${player.name}はアタックのため手札の${getCard(cardId).name}を破棄した。`)
    }
    for (const idx of [...valid].sort((a, b) => b - a)) {
        takeFromHand(state, pid, idx)
    }
    if (discarded.length > 0) {
        notifyHandDiscardedByEffect(state, pid, discarded, null)
    }
}
