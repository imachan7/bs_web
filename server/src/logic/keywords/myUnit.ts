// 【マイユニット：N】（BSC18）。pay のコスト lineUp で回復状態の自分のスピリットを発生源の隣に並べ、B を解いた後に
// 「【マイユニット】で並べたとき」（ownKeywordActivated keyword:"myUnit"）を発火する
import type { CardInstance, EffectAction, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { matchesTarget } from "../../../../shared/rules"
import { getCard, log, resolveInOrder, suspend } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { targetableSpirits } from "../targeting"

type LineUp = Extract<EffectAction, { type: "lineUp" }>

// 並べられる自分のスピリット（アルティメットと発生源自身は入らない）
export function lineUpCandidates(state: GameState, owner: PlayerId, self: CardInstance | null, action: LineUp, exclude: string[] = []): CardInstance[] {
    if (self === null) return []
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    return targetableSpirits(state, owner, (s) => s.instanceId !== self.instanceId && !exclude.includes(s.instanceId) && matchesTarget(state, owner, s, filter, self.instanceId), { kinds: ["spirit"] })
}

export function canLineUp(state: GameState, owner: PlayerId, self: CardInstance | null, action: LineUp): boolean {
    return self !== null && state.players[owner].field.spirits.some((s) => s.instanceId === self.instanceId) && lineUpCandidates(state, owner, self, action).length >= action.count
}

// 1体なら [発生源, 右]、2体なら [左, 発生源, 右] の順に field.spirits を並べ替える（発生源の位置を基準にする）
function placeBeside(state: GameState, owner: PlayerId, self: CardInstance, partners: CardInstance[]): void {
    const ids = new Set(partners.map((p) => p.instanceId))
    const rest = state.players[owner].field.spirits.filter((s) => !ids.has(s.instanceId))
    const at = rest.findIndex((s) => s.instanceId === self.instanceId)
    const [left, right] = partners.length === 2 ? partners : [undefined, partners[0]]
    rest.splice(at, 1, ...(left ? [left] : []), self, ...(right ? [right] : []))
    state.players[owner].field.spirits = rest
}

const lineUpHandler: ActionHandler<"lineUp"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcColors, srcType } = ctx
    const chosen = [...(action.chosenIds ?? [])]
    if (action.choosing && ctx.targetInstanceId !== undefined) chosen.push(ctx.targetInstanceId)
    if (self === null || !state.players[owner].field.spirits.some((s) => s.instanceId === self.instanceId)) {
        log(state, `${sourceName}：並べるスピリットがフィールドにいないため、効果を発揮できなかった。`)
        state.effectFizzled = true
        return
    }
    while (chosen.length < action.count) {
        const cands = lineUpCandidates(state, owner, self, action, chosen)
        if (cands.length < action.count - chosen.length) {
            log(state, `${sourceName}：並べられるスピリットが足りないため、効果を発揮できなかった。`)
            state.effectFizzled = true
            return
        }
        // 候補が1体なら聞かない。2体並べるときは1体目が左隣、2体目が右隣（持ち主がどちらを左右にするか選ぶ）
        if (cands.length >= 2 && state.interactiveTargets) {
            const side = action.count === 2 && chosen.length === 0 ? "左隣" : "右隣"
            const leftName = action.count === 2 && chosen[0] !== undefined ? `（左隣：${getCard(state.players[owner].field.spirits.find((s) => s.instanceId === chosen[0])!.cardId).name}）` : ""
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：このスピリットの${side}に並べるスピリットを選んでください${leftName}`,
                candidates: cands.map((c) => c.instanceId),
                optional: false,
                action: { ...action, chosenIds: chosen, choosing: true },
                selfInstanceId: self.instanceId,
                counter: { label: "並べる", current: chosen.length, max: action.count },
            })
            return
        }
        chosen.push(cands[0]!.instanceId)
    }
    const partners = chosen.map((id) => state.players[owner].field.spirits.find((s) => s.instanceId === id)).filter((p): p is CardInstance => p !== undefined)
    if (partners.length !== action.count) {
        log(state, `${sourceName}：並べるスピリットがいなくなったため、効果を発揮できなかった。`)
        state.effectFizzled = true
        return
    }
    placeBeside(state, owner, self, partners)
    // N9：並べられた側の印。そのアタックが終わるまで（clearBattle で消える）
    for (const p of partners) p.linedUpUntilAttackEnd = true
    const names = partners.map((p) => getCard(p.cardId).name)
    log(state, partners.length === 2
        ? `${sourceName}：【マイユニット】で${names[0]}を左隣、${names[1]}を右隣に並べた。`
        : `${sourceName}：【マイユニット】で${names[0]}を右隣に並べた。`)
    // B（andThen）を解き終えてから「並べたとき」を発火する。B が選択待ちで止まっても、フレームが続きを運ぶ
    const done: EffectAction = { type: "myUnitActivated", partnerIds: partners.map((p) => p.instanceId) }
    const steps = action.andThen !== undefined ? [action.andThen, done] : [done]
    const scope = state.recordScope
    const targetOf = (a: EffectAction): string | undefined => (a === action.andThen ? action.eventTargetId : undefined)
    resolveInOrder(state, steps, {
        resolve: (a) => {
            if (scope !== undefined) state.recordScope = scope
            const target = targetOf(a)
            ctx.resolve(a, { ...(target !== undefined ? { targetInstanceId: target } : {}) })
        },
        frame: (a) => ({
            kind: "action" as const,
            selfInstanceId: self.instanceId,
            action: a,
            actorPid: owner,
            ...(scope !== undefined ? { recordScope: scope } : {}),
            ...(targetOf(a) !== undefined ? { targetInstanceId: targetOf(a)! } : {}),
            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
        }),
    })
}

const myUnitActivatedHandler: ActionHandler<"myUnitActivated"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (self === null) return
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", { pid: owner, inst: self }, undefined, undefined, undefined, {
        keyword: "myUnit",
        myUnitPartners: action.partnerIds,
    })
}

const handlers = { lineUp: lineUpHandler, myUnitActivated: myUnitActivatedHandler } satisfies Partial<ActionRegistry>

export default handlers
