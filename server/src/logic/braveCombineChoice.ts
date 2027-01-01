// ブレイヴ召喚の合体先選択の共通ゲート（#1476）。
// 効果で召喚するブレイヴは、対話あり・合体先候補ありなら必ず合体先を選べる
// （選ばなければスピリット状態。BRAVE.md §12.6）。召喚の入口（summonFreeFromHandIndex／
// summonFreeFromTrashIndex／revealApplyOne／openBothSummonStep／バースト召喚）は、
// 維持コア・コストの判定より前にここを通す。経路ごとに選択待ちを書くと聞き漏れる
// （バースト召喚が候補の先頭へ自動合体していたのが #1476）。
// 既に合体先が決まっている経路（moveCards・summon{from:"hand",bravesOnly}・
// プレイヤー自身の召喚操作・合体先固定の効果文）は BraveCombineChoice で
// 「spirit」／{hostId} を渡してゲートを素通りする。渡し忘れは聞き漏れ検査
// （summonPlacement.checkBraveHostAsk／brave.attachBrave の summoned 検査）が拾う。
import type { BraveCombineChoice, EffectAction, GameState, PlayerId } from "../type"
import { braveCombineCandidates } from "../../../shared/summon"
import { getCard, noteBraveHostChoice, suspend } from "./GameState"

// 合体先選択を出す。出した（中断した）ら true。
// ブレイヴでない／非対話／候補なしなら出さず false（呼び出し側はそのまま召喚する）。
// resumeAction は選択の答えを受けて同じ召喚を再開する action で、
// braveChoice:"asked" を載せてあること。再開側は resolveAskedBraveCombineChoice で
// 答え（targetInstanceId）を "spirit"／{hostId} に直して運び直す。
// canSpiritState=false はスピリット状態では召喚できない場合（維持コア不足等）で、
// 選ばない選択肢を出さない。
export function askBraveCombineChoice(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    resumeAction: EffectAction,
    selfInstanceId: string | null,
    opts?: { canSpiritState?: boolean; sourceName?: string; sourceCardId?: string; hosts?: string[]; spiritStatePrompt?: string },
): boolean {
    if (getCard(cardId).type !== "brave" || !state.interactiveTargets) return false
    const hosts = opts?.hosts ?? braveCombineCandidates(state, pid, cardId)
    if (hosts.length === 0) return false
    noteBraveHostChoice(pid, cardId)
    const canSpiritState = opts?.canSpiritState !== false
    const skipHint = opts?.spiritStatePrompt ?? "選ばない場合は単体で召喚します"
    suspend(state, {
        pid,
        kind: "target",
        prompt: `${opts?.sourceName !== undefined ? `${opts.sourceName}：` : ""}${getCard(cardId).name}を合体させるスピリットを選んでください${canSpiritState ? `（${skipHint}）` : ""}`,
        candidates: hosts,
        optional: canSpiritState,
        ...(canSpiritState ? { resolveOnSkip: true as const } : {}),
        action: resumeAction,
        selfInstanceId,
        ...(opts?.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
    })
    return true
}

// 選択待ちからの再開で、答えを運べる形に直す。選んだ合体先がもう候補でなければ
// （選択の間に盤面が動いた等）スピリット状態に倒す。
export function resolveAskedBraveCombineChoice(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    targetInstanceId: string | undefined,
): BraveCombineChoice {
    if (targetInstanceId !== undefined && braveCombineCandidates(state, pid, cardId).includes(targetInstanceId)) {
        return { hostId: targetInstanceId }
    }
    return "spirit"
}

export function braveChoiceHostId(choice: BraveCombineChoice | undefined): string | undefined {
    return choice !== undefined && choice !== "asked" && choice !== "spirit" ? choice.hostId : undefined
}
