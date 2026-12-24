// いま解決しているのがマジックのどの効果（メイン／フラッシュ／バースト等）かを、action の印で運ぶ。
// 印は resolveAction が currentEffectSource.magicSlot へ写し、入れ子はそれを引き継ぐ（stampKidoBurst と同じ運び方）
import type { EffectAction, GameState, PendingChoice, PlayerId, ResumeFrame } from "../../type"
import type { MagicSlot } from "../../types/leaveCause"

export function withMagicSlot(action: EffectAction, slot: MagicSlot): EffectAction {
    return { ...action, magicSlot: slot } as unknown as EffectAction
}

function slotOf(action: EffectAction): MagicSlot | undefined {
    return (action as { magicSlot?: MagicSlot }).magicSlot
}

export function magicSlotFor(state: GameState, owner: PlayerId, action: EffectAction, cardId: string | undefined): MagicSlot | undefined {
    const outer = state.currentEffectSource
    return slotOf(action) ?? (outer?.pid === owner && outer.cardId === cardId ? outer.magicSlot : undefined)
}

// 中断して積む選択待ち・再開フレームへ印を写す（再開では外側の効果が無いので引き継げない）
export function keepSlotOnChoice(state: GameState, choice: PendingChoice): PendingChoice {
    const src = state.currentEffectSource
    if (src?.magicSlot === undefined || choice.action === undefined || choice.sourceCardId !== src.cardId || slotOf(choice.action) !== undefined) return choice
    return { ...choice, action: withMagicSlot(choice.action, src.magicSlot) }
}

export function keepSlotOnFrame(state: GameState, frame: ResumeFrame): ResumeFrame {
    const src = state.currentEffectSource
    if (src?.magicSlot === undefined || frame.kind !== "action" || frame.selfInstanceId !== null) return frame
    if ((frame.sourceCardId ?? src.cardId) !== src.cardId || (frame.actorPid ?? src.pid) !== src.pid || slotOf(frame.action) !== undefined) return frame
    return { ...frame, action: withMagicSlot(frame.action, src.magicSlot) }
}
