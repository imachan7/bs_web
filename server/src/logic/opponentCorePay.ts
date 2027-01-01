// F53B-6（BS53-X02・Q8419・Q8420）：条件を満たすとき相手のリザーブ／通常ネクサスの[ソウルコア]以外のコアも混ぜて支払い、相手のトラッシュへ送る
import { coreRemovalAllowed, normalCoresOn } from "../../../shared/rules/coreGate"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { OpponentCorePaySpec } from "../types/effectPay"
import { countOf } from "./count"
import { getCard, log, opponentOf, suspend } from "./GameState"

export type OpponentCorePool = {
    total: number
    reserve: number
    nexuses: { inst: CardInstance; max: number }[]
}

export function opponentPayableCores(state: GameState, owner: PlayerId, spec: OpponentCorePaySpec): OpponentCorePool {
    if (countOf(state, owner) < spec.ownCountAtLeast) {
        return { total: 0, reserve: 0, nexuses: [] }
    }
    const opp = opponentOf(owner)
    const oppPlayer = state.players[opp]
    const reserve = spec.from.includes("reserve")
        ? Math.max(0, oppPlayer.reserve - (oppPlayer.soulCore?.zone === "reserve" ? 1 : 0))
        : 0
    const nexuses: { inst: CardInstance; max: number }[] = []
    if (spec.from.includes("nexus")) {
        for (const n of oppPlayer.field.nexuses) {
            if (isTrashWaiting(n)) continue
            const raw = normalCoresOn(oppPlayer, n)
            if (raw <= 0) continue
            const allowed = coreRemovalAllowed(state, {
                ownerPid: opp,
                target: n,
                amount: raw,
                cause: "effect",
                actorPid: owner,
                soulMode: "normalOnly",
            })
            if (allowed > 0) nexuses.push({ inst: n, max: allowed })
        }
    }
    const total = reserve + nexuses.reduce((sum, x) => sum + x.max, 0)
    return { total, reserve, nexuses }
}

const OPT_OWN = "自分のコアで支払う"
const OPT_OPP_RESERVE = "相手のリザーブから1個支払う"
const nexusOptionLabel = (inst: CardInstance, index: number): string =>
    `相手のネクサス「${getCard(inst.cardId).name}」(${index + 1})から1個支払う`

export type OpponentCorePayOutcome =
    | { mode: "paid" }
    | { mode: "own" }
    | { mode: "asked" }

export function resolveOpponentCorePay(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    card: CardData,
    spec: OpponentCorePaySpec,
    opts: {
        choice?: "asked" | "own" | undefined
        chosenOption?: string | undefined
        canPayOwn: boolean
        makeResume: () => EffectAction
        selfInstanceId?: string | null | undefined
        sourceCardId?: string | undefined
        effectDefId?: string | undefined
    },
): OpponentCorePayOutcome {
    if (opts.choice === "own") return { mode: "own" }
    const opp = opponentOf(owner)
    const oppPlayer = state.players[opp]
    const pool = opponentPayableCores(state, owner, spec)

    const payFromReserve = (): boolean => {
        if (pool.reserve < spec.cost) return false
        oppPlayer.reserve -= spec.cost
        oppPlayer.trashCores += spec.cost
        log(state, `${state.players[owner].name}は${sourceName}の効果で、相手のリザーブのコア${spec.cost}個を相手のトラッシュに置いて${card.name}のコストを支払った。`)
        return true
    }

    const payFromNexus = (inst: CardInstance): boolean => {
        const entry = pool.nexuses.find((x) => x.inst.instanceId === inst.instanceId)
        if (!entry || entry.max < spec.cost) return false
        inst.cores -= spec.cost
        oppPlayer.trashCores += spec.cost
        log(state, `${state.players[owner].name}は${sourceName}の効果で、相手の${getCard(inst.cardId).name}のコア${spec.cost}個を相手のトラッシュに置いて${card.name}のコストを支払った。`)
        return true
    }

    if (opts.choice === "asked") {
        const picked = opts.chosenOption
        if (picked === OPT_OWN) return { mode: "own" }
        if (picked === OPT_OPP_RESERVE && payFromReserve()) return { mode: "paid" }
        const matchedIdx = pool.nexuses.findIndex((x, i) => nexusOptionLabel(x.inst, i) === picked)
        if (matchedIdx >= 0 && payFromNexus(pool.nexuses[matchedIdx]!.inst)) return { mode: "paid" }
        return { mode: "own" }
    }

    if (pool.total < spec.cost) return { mode: "own" }

    if (state.interactiveTargets) {
        const options: string[] = []
        if (pool.reserve >= spec.cost) options.push(OPT_OPP_RESERVE)
        pool.nexuses.forEach((x, i) => {
            if (x.max >= spec.cost) options.push(nexusOptionLabel(x.inst, i))
        })
        if (opts.canPayOwn) options.push(OPT_OWN)
        if (options.length > 0) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${card.name}のコスト${spec.cost}の支払い元を選んでください`,
                candidates: [],
                options,
                optional: false,
                action: opts.makeResume(),
                selfInstanceId: opts.selfInstanceId ?? null,
                ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
                ...(opts.effectDefId !== undefined ? { effectDefId: opts.effectDefId } : {}),
            })
            return { mode: "asked" }
        }
    }

    // 非対話（AI・テスト）：相手のネクサス→相手のリザーブの順で優先して支払う（Q8419・Q8420）
    const bestNexus = [...pool.nexuses].filter((x) => x.max >= spec.cost).sort((a, b) => b.max - a.max)[0]
    if (bestNexus && payFromNexus(bestNexus.inst)) return { mode: "paid" }
    if (payFromReserve()) return { mode: "paid" }
    return { mode: "own" }
}
