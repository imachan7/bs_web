// 「先に対象を全部決めて、まとめて解決する」同時効果（組の列挙は simultaneousPickFirstMembers.ts）。
// BS52-X09「1枚ドローする。さらに、相手の創界神ネクサス1つを破壊する」は破壊対象を
// 引いたカードを見る前に指定する（Q29696）。SD56-RV010「相手のスピリット/アルティメット/
// ネクサス1つをデッキの下に戻す。さらに、系統：「起幻」を持たない相手の創界神ネクサス1つを
// 破壊し、このゲームの間〜」も同時で、戻す対象と破壊する創界神を先に両方指定してから解決する。
// 片方しか対象がいなくてももう片方は解決し、「このゲームの間〜」も同じ効果の一部として付く。
import type { EffectAction } from "../../type"
import { getCard, log, resolveInOrder } from "../GameState"
import { grandwalkerDestroyCandidates } from "../grandwalker/cores"
import { requestChoice } from "../targeting"
import { collectRemoveOneCandidates } from "./removeOneCandidates"
import { pickFirstMembers, type PickFirstMember } from "./simultaneousPickFirstMembers"
import type { ActionCtx } from "./types"

type SimultaneousAction = Extract<EffectAction, { type: "simultaneous" }>

const RETURN_TYPE_LABELS: Record<string, string> = { spirit: "スピリット", ultimate: "アルティメット", nexus: "ネクサス" }

export function simultaneousPickFirstHandler(ctx: ActionCtx, action: SimultaneousAction): void {
    const { state, owner, self, sourceName } = ctx
    const members = pickFirstMembers(action)
    if (members === null) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    // memberChosen は actions と同じ並びで、メンバーごとの指定済み対象 id。
    // choosingMember が付いている再入では ctx.targetInstanceId がそのメンバーの答え
    const memberChosen: string[][] = members.map((m) => [...(action.memberChosen?.[m.index] ?? [])])
    const answering = action.choosingMember
    if (answering !== undefined && ctx.targetInstanceId !== undefined) {
        const at = members.findIndex((m) => m.index === answering)
        if (at >= 0 && !memberChosen[at]!.includes(ctx.targetInstanceId)) memberChosen[at]!.push(ctx.targetInstanceId)
    }
    // 旧 draw＋destroyGrandwalker の指定引き継ぎ：対象指定で入ってきた創界神はそのまま指定済みにする。
    // 戻し＋破壊の組では targetInstanceId は誘発の主語（召喚されたスピリット等）であり得るので使わない
    if (answering === undefined && members.some((m) => m.kind === "draw") && ctx.targetInstanceId !== undefined) {
        const at = members.findIndex((m) => m.kind === "destroyGrandwalker")
        if (at >= 0 && memberChosen[at]!.length === 0) memberChosen[at]!.push(ctx.targetInstanceId)
    }

    const sourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
    const candidateIdsOf = (m: PickFirstMember): string[] => {
        if (m.kind === "destroyGrandwalker") {
            return grandwalkerDestroyCandidates(state, owner, m.action, {
                type: ctx.srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined),
                colors:
                    state.currentEffectSource?.colors ??
                    (sourceCardId !== undefined ? getCard(sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined),
                cardId: sourceCardId,
                instanceId: self?.instanceId ?? state.currentEffectSource?.instanceId,
            }).map((c) => c.m.instanceId)
        }
        if (m.kind === "removeOne") {
            return collectRemoveOneCandidates(ctx, m.action, "targeted").candidates.map((c) => c.instanceId)
        }
        return []
    }
    const pickCountOf = (m: PickFirstMember): number =>
        m.kind === "destroyGrandwalker" ? m.action.count : m.kind === "removeOne" ? 1 : 0
    const promptOf = (m: PickFirstMember, picked: number): string =>
        m.kind === "destroyGrandwalker"
            ? m.action.count > 1
                ? `${sourceName}：破壊する創界神ネクサスを選んでください（${picked + 1}/${m.action.count}）`
                : `${sourceName}：破壊する創界神ネクサスを選んでください`
            : `${sourceName}：デッキの下に戻す相手の${(m.kind === "removeOne" ? (m.action.types ?? []) : []).map((t) => RETURN_TYPE_LABELS[t]).join("/")}を選んでください`

    // 効果文の順に、選ぶメンバーを全部指定し終える。候補が指定数以下なら聞かずに確定し、
    // 候補が無ければそのメンバーは指定なし（解決時に空振り）で次へ進む
    for (let i = 0; i < members.length; i++) {
        const m = members[i]!
        const want = pickCountOf(m)
        if (want === 0) continue
        const candidates = candidateIdsOf(m)
        memberChosen[i] = memberChosen[i]!.filter((id) => candidates.includes(id))
        if (memberChosen[i]!.length >= want || candidates.length <= want) {
            if (memberChosen[i]!.length < want) memberChosen[i] = candidates.slice(0, want)
            continue
        }
        const remaining = candidates.filter((id) => !memberChosen[i]!.includes(id))
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                promptOf(m, memberChosen[i]!.length),
                remaining,
                false,
                { ...action, memberChosen: members.map((mm, j) => (j === i ? memberChosen[j]! : memberChosen[j] ?? [])), choosingMember: m.index },
                self,
                "target",
                undefined,
                undefined,
                undefined,
                self === null && ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : undefined,
            )
            return
        }
        memberChosen[i] = [...memberChosen[i]!, ...remaining.slice(0, want - memberChosen[i]!.length)]
    }

    // 指定が全部済んでから解決する。解決順は組の表（resolveOrder）どおり：
    // ドロー→創界神破壊→デッキ下戻し→「このゲームの間〜」。
    // 創界神破壊を戻しより先に解決するのは、戻すネクサスが創界神を「破壊されない」で
    // 守っているとき同時指定の時点では破壊できず、先に戻すと守りが消えてしまうため。
    // 指定が無かったメンバーは解決自体をしない（後から候補になったものを巻き込まない）
    const items: { action: EffectAction; targetInstanceId?: string }[] = []
    for (const [i, m] of [...members.entries()].sort((a, b) => a[1].resolveOrder - b[1].resolveOrder)) {
        const picked = memberChosen[i]!
        if (m.kind === "draw" || m.kind === "timedEffect" || m.kind === "removeAllBraves" || m.kind === "takeGrandwalkerCores") items.push({ action: m.action })
        else if (m.kind === "destroyGrandwalker") {
            if (picked.length > 0) items.push({ action: { ...m.action, pickedIds: picked } })
        } else if (picked.length > 0) {
            items.push({ action: m.action, targetInstanceId: picked[0]! })
        }
    }
    resolveInOrder(state, items, {
        resolve: (item) =>
            ctx.resolve(item.action, item.targetInstanceId !== undefined ? { targetInstanceId: item.targetInstanceId } : undefined),
        frame: (item) => ({
            kind: "action" as const,
            selfInstanceId: self ? self.instanceId : null,
            action: item.action,
            actorPid: owner,
            ...(item.targetInstanceId !== undefined ? { targetInstanceId: item.targetInstanceId } : {}),
            ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
            ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        }),
    })
}
