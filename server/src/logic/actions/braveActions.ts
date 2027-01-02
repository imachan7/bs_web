// 概念: ブレイヴの合体・分離・破壊と、合体時効果の借用のアクション（battleFlow.ts から切り出し）
import { allBraveHosts } from "../../../../shared/rules/sagaBrave"
import { attackingIds } from "../../../../shared/rules/battleSides"
import { restedByKind } from "../../../../shared/rules/braveKind"
import { requestUpToChoice, targetableSpirits } from "../targeting"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import type { ActionHandler } from "./types"
import { uniquePids } from "./types"
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import { getCard, log, opponentOf, pushSameEffectContinuation, suspend } from "../GameState"
import { attachBrave, destroyCombinedBrave, destroyCombinedBraves, detachBraveByEffect, detachBraveByOwnerChoice, fireCombinedAttackTrigger, instanceSymbolCount, refreshSpirit, requestChoice, requestActivationConfirm, resolveAction, recordTimed } from "../EffectModules"
import { activeConstraints, cantCombineWithBrave, bravesOf, currentLevel, effectActiveAtLevel, hostAvailableImajinSlots, hostsOf, IMAJIN_SLOT_LEFT, IMAJIN_SLOT_RIGHT, instIsCombined, instKind, isImajinBrave, isInBattle, matchesBraveCondition, matchingImajinSlots, matchesTarget, braveCombineOntoSelfCandidates, firesAs, headingRewritesOn, printedSides, battlers } from "../../../../shared/rules"
import { detachImajinOneSideByEffect, flushBraveKeeps, maybeAskBattleContinue } from "../brave"
import { braveCombineCandidates, canCombineBraveCount, combineLimitFor, combineOwnBraveCandidates } from "../../../../shared/summon"
import { isCombineBanned } from "../../../../shared/rules/combineBan"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { affectableBraves, destroyBraveHostCandidates, destroyableBravesOfHost, gateBraveTargets } from "../braveTargetGate"
import { currentRecordScope, lastDestroyedCountOf, lastTargetsOf, recordDestroyedCount, recordTargets, lastSummonedOf } from "../record"
import { checkExhaustOnCoreChange, recordCorePlaced } from "../state/exhaust"
import type { ActionRegistry } from "./types"
import { opponentBraveHosts } from "./bounce"

// 相手の合体スピリットの**ブレイヴだけ**を破壊する（BRAVE.md §6.5。BS11-014／BS11-016）。
// ホストは無傷で場に残る。どのホストのブレイヴを壊すかは**効果の使用者**が選ぶ
const destroyBraveHandler: ActionHandler<"destroyBrave"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, destroyContext } = ctx
    // side:"own"（X07「このブレイヴを破壊することで」の支払い）：発生源＝合体スピリット（self はホスト）に
    // 合体している、カードID一致のブレイヴ1つだけを破壊する。ホストは残る（BRAVE.md §6.5）
    if (action.side === "own") {
        if (!self) {
            log(state, `${sourceName}：発揮する対象がいなかった。`)
            return
        }
        const brave = bravesOf(state.players[owner], self).find((b) => b.cardId === action.cardId)
        if (!brave) {
            log(state, `${sourceName}：破壊するブレイヴが合体していなかった。`)
            return
        }
        destroyCombinedBrave(state, owner, self, brave, destroyContext)
        return
    }
    const oppPlayer = state.players[opp]
    // recordHost（BS28-083）で then が読むのは、このハンドラに入ったときの枠（pay の枠）。
    // 選択の中断で recordScope が変わる場合があるため、入り口の枠を控えておく
    const entryScope = currentRecordScope(state)
    recordDestroyedCount(state, 0)
    const scope = action.allHosts ? "area" : "targeted"
    const braveFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    if (braveFilter === SELF_REQUIRED) return
    // side:"both"（BS25-016「合体スピリットのブレイヴすべて」）は allHosts と併用する
    const pids: PlayerId[] = action.side === "both" ? uniquePids(owner, opp) : [opp]
    const candidates = (host: CardInstance, pid: PlayerId): CardInstance[] => destroyableBravesOfHost(ctx, host, scope, braveFilter, pid)
    const hosts = destroyBraveHostCandidates(ctx, scope, braveFilter, undefined, action.hostKinds)
    if (hosts.length === 0 && (action.side !== "both" || destroyBraveHostCandidates(ctx, scope, braveFilter, owner, action.hostKinds).length === 0)) {
        log(state, `${sourceName}：ブレイヴを破壊できる相手の合体スピリットがいなかった。`)
        return
    }
    // allHosts（BS11-016 邪眼皇ゼナス＝「合体スピリットすべてのブレイヴ1つずつ」）
    if (action.allHosts) {
        // 1つの効果で破壊するので同時破壊（PENDING_STATE §3 C8）
        const targets: { pid: PlayerId; host: CardInstance; brave: CardInstance }[] = []
        for (const pid of pids) {
            for (const host of destroyBraveHostCandidates(ctx, scope, braveFilter, pid, action.hostKinds)) {
                const picked = action.allBraves ? candidates(host, pid) : candidates(host, pid).slice(0, 1)
                const passed = picked.length > 0 ? gateBraveTargets(ctx, pid, host, picked, "destroy", scope, action) : []
                if (state.pendingChoice || state.winner) return
                for (const brave of passed ?? []) targets.push({ pid, host, brave })
            }
        }
        for (const pid of pids) {
            destroyCombinedBraves(state, pid, targets.filter((t) => t.pid === pid).map(({ host, brave }) => ({ host, brave })), destroyContext)
        }
        return
    }
    // 対象指定（選択の再開）→ そのホストのブレイヴを壊す。手札を払って受けない確認から戻るときはブレイヴの id が来ることもある
    if (action.side === "both") {
        log(state, `${sourceName}：両陣営から1体選ぶブレイヴの破壊は未対応のため発揮しなかった。`)
        return
    }
    const chosen = targetInstanceId !== undefined ? hosts.find((h) => h.instanceId === targetInstanceId || bravesOf(oppPlayer, h).some((b) => b.instanceId === targetInstanceId)) : undefined
    if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：ブレイヴを破壊する相手の合体スピリットを選んでください`,
            hosts.map((h) => h.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const host = chosen ?? hosts[0]
    if (!host) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const options = candidates(host, opp)
    // allBraves（BS28-008／BS28-013「合体スピリット1体のブレイヴすべて」）：
    // ブレイヴを選ばせず、そのホストの破壊できるブレイヴすべてを1回の破壊で同時に壊す
    if (action.allBraves) {
        const passed = options.length > 0 ? gateBraveTargets(ctx, opp, host, options, "destroy", scope, action) : []
        if (state.pendingChoice || state.winner) return
        if (passed && passed.length > 0) {
            destroyCombinedBraves(state, opp, passed.map((brave) => ({ host, brave })), destroyContext)
        } else {
            log(state, `${sourceName}：対象がいなかった。`)
        }
        return
    }
    // 対象にできるブレイヴが2つ以上なら使用者が選ぶ。再開時は targetInstanceId がそのブレイヴ
    const picked = options.find((b) => b.instanceId === targetInstanceId)
    if (picked === undefined && options.length >= 2 && state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：破壊するブレイヴを選んでください`, options.map((b) => b.instanceId), false, action, self)
        return
    }
    const brave = picked ?? options[0]
    if (!brave) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const passed = gateBraveTargets(ctx, opp, host, [brave], "destroy", scope, action)
    if (passed?.[0]) {
        destroyCombinedBrave(state, opp, host, passed[0], destroyContext)
        // recordHost（BS28-083）：破壊が成立したときだけ、そのホストを recordTargets に残す。then 側は timedEffect target:"lastTargets" で読む。
        // 選択の中断で recordScope が変わっている場合があるため、破壊数とホストを入り口の枠へ書き直す（pay の then が読むのは入り口の枠）
        if (action.recordHost === true && lastDestroyedCountOf(state) >= 1) {
            recordDestroyedCount(state, lastDestroyedCountOf(state), entryScope)
            recordTargets(state, [host.instanceId], entryScope)
        }
    }
}

// 効果による合体（BRAVE.md §12.5.2。BS11-078 ブレイヴフラッシュ）。
// スピリット状態のブレイヴを選び、合体先のスピリットを選んで合体させる。
// メインステップの任意合体（GameAction "combineBrave"）とは別の入口で、タイミング制限はマジック側が持つ
// 器AG：【神速】を持つ自分のスピリットが召喚されたとき、バトルしていないスピリット状態のこのブレイヴ（self）を
// 回復させ、その召喚されたスピリット（targetInstanceId＝fieldEventのイベント対象）に合体できる。
// **回復と合体はセット**（BS13_PLAN.md §1 #16）：合体できないならselfは回復もしない
const refreshSelfBraveThenCombineHandler: ActionHandler<"refreshSelfBraveThenCombine"> = (ctx) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (!self) {
        log(state, `${sourceName}：発揮する対象がいなかった。`)
        return
    }
    const player = state.players[owner]
    // selfがスピリット状態（field.spiritsにいる）でなければ対象外（既に合体済み等）
    if (!player.field.spirits.some((sp) => sp.instanceId === self.instanceId)) return
    if (isInBattle(state, self)) return
    const host = targetInstanceId !== undefined ? battlers(player).find((sp) => sp.instanceId === targetInstanceId) : undefined
    if (!host || !braveCombineCandidates(state, owner, self.cardId).includes(host.instanceId)) {
        return
    }
    // 「回復させ、合体できる」は両方か、どちらもしない（CONJUNCTION。2026-10-16）
    if (self.isRested && !refreshSpirit(state, owner, self, "brave")) {
        log(state, `${sourceName}：回復できないため合体しなかった。`)
        return
    }
    attachBrave(state, owner, host, self)
}

// 付け替えの下準備：合体中のブレイヴを元のホストから外し、combinedBraves から抜く。
// 分離ではないのでスピリット状態には戻さない（元のホストの状態も変えない）。
// inheritRested：元のホストが疲労していれば合体先も疲労する効果（Q20923）では、元のホストの疲労状態をブレイヴへ写してから attachBrave の疲労合成へ渡す
function unlinkCombinedBrave(
    state: Parameters<ActionHandler<"combineOwnBrave">>[0]["state"],
    owner: PlayerId,
    brave: CardInstance,
    inheritRested = false,
): void {
    const player = state.players[owner]
    const host = allBraveHosts(player).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))
    if (host) {
        if (inheritRested) brave.isRested = restedByKind(brave.cardId, host.isRested)
        host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        if (host.braveRefs.length === 0) delete host.braveRefs
    }
    const idx = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
    if (idx >= 0) player.field.combinedBraves.splice(idx, 1)
}

// combineOwnBrave のブレイヴ候補（braveFromLastTarget 指定時は直前の recordTargets の個体だけ。BS35-087-1）
export function combineOwnBraveFilteredCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "combineOwnBrave" }>,
): CardInstance[] {
    const base = combineOwnBraveCandidates(state, owner, action)
    if (action.braveFromLastTarget !== true) return base
    const lastIds = new Set(action.braveFromLastTargetIds ?? lastTargetsOf(state))
    return base.filter((sp) => lastIds.has(sp.instanceId))
}

// combineOwnBrave の合体先候補（hostFilter 指定時は TargetFilter で絞る。BS35-087-1）
export function combineOwnBraveHostIds(
    state: GameState,
    owner: PlayerId,
    brave: CardInstance,
    action: Extract<EffectAction, { type: "combineOwnBrave" }>,
    self: CardInstance | null,
): string[] {
    const hostOpts = {
        hostKinds: action.hostKinds,
        hostUncombinedOnly: action.hostUncombinedOnly,
        ...(action.imajinEmptySlotOnly === true ? { braveInstanceId: brave.instanceId } : {}),
    }
    const raw = braveCombineCandidates(state, owner, brave.cardId, hostOpts).filter((id) => id !== brave.instanceId)
    if (action.hostFilter === undefined) return raw
    const resolved = normalizeFilter({ state, owner, self } as Parameters<typeof normalizeFilter>[0], { filter: action.hostFilter })
    if (resolved === SELF_REQUIRED) return []
    const player = state.players[owner]
    return raw.filter((id) => {
        const host = battlers(player).find((sp) => sp.instanceId === id)
        return host !== undefined && matchesTarget(state, owner, host, resolved, self?.instanceId)
    })
}

const combineOwnBraveHandler: ActionHandler<"combineOwnBrave"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]

    // hostTarget:"event"：合体先をイベント対象（召喚された個体など）に固定し、最大 count つまで合体させる（BSC23-X01-2）
    if (action.hostTarget !== undefined) {
        // "lastSummoned"：直前にこの効果で召喚したスピリット。ブレイヴを召喚したときは「そのスピリット」がいない（BS54-069・Q25718）
        const hostId = action.hostInstanceId ?? (action.hostTarget === "lastSummoned" ? lastSummonedOf(state)[0] : targetInstanceId)
        const found = hostId !== undefined ? battlers(player).find((sp) => sp.instanceId === hostId) : undefined
        const host = action.hostTarget === "lastSummoned" && found !== undefined && instKind(found) !== "spirit" ? undefined : found
        if (!host) {
            log(state, `${sourceName}：合体先がいなかった。`)
            return
        }
        const remaining = action.remaining ?? action.count ?? 1
        if (remaining <= 0) return
        const bravesForHost = (): CardInstance[] => {
            const attached = new Set((host.braveRefs ?? []).map((r) => r.instanceId))
            // C16B-13（CB16-065(B)）：発生源ブレイヴ自身だけを合体させる（スピリット状態・合体中どちらからでも）
            const pool = action.braveSelf === true
                ? [...player.field.spirits, ...player.field.combinedBraves].filter((b) => b.instanceId === (ctx.srcInstanceId ?? self?.instanceId))
                : combineOwnBraveCandidates(state, owner, action)
            return pool.filter(
                (b) =>
                    !cantCombineWithBrave(state, owner, host, b.cardId) &&
                    b.instanceId !== host.instanceId &&
                    !attached.has(b.instanceId) &&
                    canCombineBraveCount(state, owner, host, b.cardId) &&
                    !isCombineBanned(state, owner, host, b.cardId, b, false) &&
                    matchesBraveCondition(state, owner, host, b.cardId) &&
                    (b.braveCombined === true || canBeTargeted(state, b)),
            )
        }
        const attachOne = (brave: CardInstance): void => {
            if (brave.braveCombined === true) unlinkCombinedBrave(state, owner, brave)
            attachBrave(state, owner, host, brave)
            const nextRemaining = remaining - 1
            if (nextRemaining > 0) {
                const nextAction: EffectAction = { ...action, hostInstanceId: host.instanceId, remaining: nextRemaining }
                if (state.pendingChoice) {
                    pushSameEffectContinuation(state, [{ kind: "action", actorPid: owner, selfInstanceId: self?.instanceId ?? null, action: nextAction }])
                } else {
                    ctx.resolve(nextAction)
                }
            }
        }
        // 選択待ちからの再開：targetInstanceId が選ばれたブレイヴ
        if (action.hostInstanceId !== undefined && targetInstanceId !== undefined) {
            const brave = bravesForHost().find((b) => b.instanceId === targetInstanceId)
            if (brave) attachOne(brave)
            return
        }
        const braves = bravesForHost()
        if (braves.length === 0) {
            if (action.hostInstanceId === undefined) log(state, `${sourceName}：合体できるブレイヴがいなかった。`)
            return
        }
        const resumeAction: EffectAction = { ...action, hostInstanceId: host.instanceId, remaining }
        if (state.interactiveTargets) {
            const prompt = `${sourceName}：${getCard(host.cardId).name}に合体させるブレイヴを選んでください`
            if (action.upTo === true) {
                requestUpToChoice(state, owner, prompt, braves.map((b) => b.instanceId), resumeAction, self)
                return
            }
            if (braves.length >= 2) {
                requestChoice(state, owner, prompt, braves.map((b) => b.instanceId), false, resumeAction, self)
                return
            }
        }
        attachOne(braves[0]!)
        return
    }

    // hostSelf：合体先を発生源自身に固定する（BS13-007豹竜パンドランサー：「自分のスピリット状態の
    // ブレイヴ1体と合体できる」）。host選択を省き、発生源に合体できるブレイヴだけを選ばせる
    if (action.hostSelf) {
        if (!self) {
            log(state, `${sourceName}：合体先がいなかった。`)
            return
        }
        const braves = braveCombineOntoSelfCandidates(state, owner, self, action).filter((b) => canBeTargeted(state, b))
        if (braves.length === 0) {
            log(state, `${sourceName}：合体できるブレイヴがいなかった。`)
            return
        }
        const brave =
            (targetInstanceId !== undefined ? braves.find((b) => b.instanceId === targetInstanceId) : undefined) ??
            (state.interactiveTargets && braves.length >= 2
                ? undefined
                : braves[0]!)
        if (!brave) {
            requestChoice(
                state,
                owner,
                `${sourceName}：合体させるブレイヴを選んでください`,
                braves.map((b) => b.instanceId),
                false,
                action,
                self,
            )
            return
        }
        // 合体中のブレイヴは付け替え（元のホストから外してから付ける。ブレイヴと合体先が確定した後でのみ外す）
        if (brave.braveCombined === true) unlinkCombinedBrave(state, owner, brave)
        attachBrave(state, owner, self, brave)
        if (action.thenFireWhileCombinedTrigger && !state.pendingChoice) {
            fireCombinedAttackTrigger(state, owner, self, action.thenFireWhileCombinedTrigger)
        }
        return
    }

    // 合体先の選択から再開（ブレイヴは既に選んである）
    if (action.chosenBraveInstanceId !== undefined) {
        const brave =
            player.field.spirits.find((sp) => sp.instanceId === action.chosenBraveInstanceId) ??
            player.field.combinedBraves.find((sp) => sp.instanceId === action.chosenBraveInstanceId)
        const host = battlers(player).find((sp) => sp.instanceId === targetInstanceId)
        if (brave && host) {
            if (brave.braveCombined === true && action.imajinEmptySlotOnly !== true) unlinkCombinedBrave(state, owner, brave, action.selfBrave === true)
            attachBrave(state, owner, host, brave)
            recordTargets(state, [host.instanceId])
        }
        return
    }

    // selfBrave：合体中の発生源ブレイヴ自身を、現在のホスト以外の自分のスピリットへ合体し直す（BSC21-007-2。Q20923）
    if (action.selfBrave) {
        const brave = ctx.srcInstanceId !== undefined ? player.field.combinedBraves.find((b) => b.instanceId === ctx.srcInstanceId) : undefined
        if (!self || !brave) {
            log(state, `${sourceName}：合体させられるブレイヴがいなかった。`)
            return
        }
        if (activeConstraints(state, owner, self).some((c) => c.type === "cantSeparate")) {
            log(state, `${sourceName}：分離できないため合体できなかった。`)
            return
        }
        const hostOpts = { hostKinds: action.hostKinds, hostUncombinedOnly: action.hostUncombinedOnly }
        const open = new Set(
            targetableSpirits(state, owner, () => true, action.hostKinds?.includes("ultimate") ? { kinds: ["spirit", "ultimate"] } : undefined).map((s) => s.instanceId),
        )
        const hosts = braveCombineCandidates(state, owner, brave.cardId, hostOpts).filter(
            (id) => id !== self.instanceId && id !== brave.instanceId && open.has(id),
        )
        if (hosts.length === 0) {
            log(state, `${sourceName}：合体させられるスピリットがいなかった。`)
            return
        }
        if (state.interactiveTargets && hosts.length >= 2 && targetInstanceId === undefined) {
            requestChoice(
                state,
                owner,
                `${sourceName}：${getCard(brave.cardId).name}を合体させる他の自分のスピリットを選んでください`,
                hosts,
                false,
                { ...action, chosenBraveInstanceId: brave.instanceId },
                self,
            )
            return
        }
        const hostId = targetInstanceId !== undefined && hosts.includes(targetInstanceId) ? targetInstanceId : hosts[0]
        const host = battlers(player).find((sp) => sp.instanceId === hostId)
        if (!host) {
            log(state, `${sourceName}：合体させられるスピリットがいなかった。`)
            return
        }
        unlinkCombinedBrave(state, owner, brave, true)
        attachBrave(state, owner, host, brave)
        return
    }

    // 合体させられるブレイヴの候補（スピリット状態＋alsoCombinedBraves のときは合体中も＝付け替え）。
    // 候補の作り方は pay の CHECKER と同じ（combineOwnBraveFilteredCandidates／combineOwnBraveHostIds）。
    // 合体先の候補が1つも無いブレイヴは選ばせない。スピリット状態のものは対象にならない個体も除く
    const targetable = new Set(targetableSpirits(state, owner, () => true).map((s) => s.instanceId))
    const open = new Set(
        targetableSpirits(state, owner, () => true, action.hostKinds?.includes("ultimate") ? { kinds: ["spirit", "ultimate"] } : undefined).map((s) => s.instanceId),
    )
    const braves = combineOwnBraveFilteredCandidates(state, owner, action).filter(
        (sp) =>
            combineOwnBraveHostIds(state, owner, sp, action, self).some((id) => open.has(id)) &&
            (sp.braveCombined === true || targetable.has(sp.instanceId)),
    )
    if (braves.length === 0) {
        log(state, `${sourceName}：合体させられるブレイヴがいなかった。`)
        return
    }
    if (state.interactiveTargets && braves.length >= 2 && targetInstanceId === undefined) {
        requestChoice(
            state,
            owner,
            `${sourceName}：合体させるブレイヴを選んでください`,
            braves.map((b) => b.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const brave = (targetInstanceId !== undefined ? braves.find((b) => b.instanceId === targetInstanceId) : undefined) ?? braves[0]!
    // スピリット状態のブレイヴは他のブレイヴの合体先にもなれる（BS13-049イリテバン）ので、
    // 候補には自分自身が混ざる。自分自身とは合体できないので外す。
    // 合体先として開く種別は hostKinds に従う："ultimate" があるときだけアルティメットも開き、
    // 無いときは従来どおりスピリットだけ（BS11-078 ブレイヴフラッシュは「自分のスピリット1体に合体させる」）
    const hosts = combineOwnBraveHostIds(state, owner, brave, action, self).filter((id) => open.has(id))
    if (state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(brave.cardId).name}を合体させるスピリット/アルティメットを選んでください`,
            hosts,
            false,
            { ...action, chosenBraveInstanceId: brave.instanceId },
            self,
        )
        return
    }
    const host = battlers(player).find((sp) => sp.instanceId === hosts[0])
    if (!host) {
        log(state, `${sourceName}：合体させられるスピリット/アルティメットがいなかった。`)
        return
    }
    if (brave.braveCombined === true && action.imajinEmptySlotOnly !== true) unlinkCombinedBrave(state, owner, brave)
    attachBrave(state, owner, host, brave)
    recordTargets(state, [host.instanceId])
}

// 器G：自分のスピリット状態のブレイヴ／自分の合体スピリットのブレイヴ（発生源自身を含む）が持つ
// 『このスピリットの合体アタック時』効果を、カード1枚単位で借りて発揮する（BS13-049イリテバン【合体時】）。
// 借りるエントリは triggered（『アタック時』）と constraint（canDirectAttack。BS20-058 等の指定アタック）。
// 「このスピリット」は発揮する側（self）を指すため、借りた効果はselfのレベルで判定しselfへ渡す
// （docs/design/BRAVE.md §12。2026-09-07/08 ユーザー確認）

// BSC24-032-2：相手スピリット1体の『このスピリットのアタック時』効果1つを、このスピリットの効果として発揮する。
// 資格は参照元の現在Lvで判定し、参照元・このスピリットのどちらかが合体していれば発揮できない（Q11909・Q11910）。
// 『アタック/ブロック時』は相手ターンでは『ブロック時』扱いなので借りられない（Q11912）。
// 封印時効果を持つカードは現プールに無いため、封印の資格判定は未対応
const borrowOpponentAttackEffectHandler: ActionHandler<"borrowOpponentAttackEffect"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, sourceCardId, targetInstanceId, chosenOption } = ctx
    if (!self) {
        log(state, `${sourceName}：発揮する対象がいなかった。`)
        return
    }
    if (instIsCombined(self)) {
        log(state, `${sourceName}：合体しているため、相手の効果を借りて発揮できなかった。`)
        return
    }
    type Entry = Extract<EffectDef, { kind: "triggered" }>
    const candidates: { inst: CardInstance; entry: Entry }[] = []
    for (const inst of state.players[opp].field.spirits) {
        if (instIsCombined(inst)) continue
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "triggered" || effect.trigger !== "onAttack") continue
            if (effect.whileCombined !== undefined) continue
            const sides = printedSides(effect)
            if (sides.length !== 1 || sides[0] !== "attack") continue
            if (!effectActiveAtLevel(effect.levels, level)) continue
            if (effect.action.type === "borrowOpponentAttackEffect") continue
            candidates.push({ inst, entry: effect })
        }
    }
    if (candidates.length === 0) {
        log(state, `${sourceName}：借りられる相手の『アタック時』効果がなかった。`)
        return
    }
    if (state.interactiveTargets && !action.confirmed) {
        requestActivationConfirm(state, owner, `${sourceName}：相手の『アタック時』効果を借りて発揮しますか？`, { type: "borrowOpponentAttackEffect", confirmed: true }, self, undefined, { sourceCardId })
        return
    }
    const fire = (chosen: { inst: CardInstance; entry: Entry }): void => {
        log(state, `${state.players[owner].name}は${sourceName}の効果として、${getCard(chosen.inst.cardId).name}の『アタック時』効果を借りて発揮した。`)
        resolveAction(state, owner, self, chosen.entry.action)
    }
    // 参照元の選択（候補の個体が複数なら聞く）
    const uniqueIds = [...new Set(candidates.map((c) => c.inst.instanceId))]
    if (targetInstanceId === undefined && action.borrowInstanceId === undefined && state.interactiveTargets && uniqueIds.length >= 2) {
        requestChoice(state, owner, `${sourceName}：借りる『アタック時』効果を持つ相手のスピリットを選んでください`, uniqueIds, false, { type: "borrowOpponentAttackEffect", confirmed: true }, self)
        return
    }
    const pickedId = targetInstanceId ?? action.borrowInstanceId ?? uniqueIds[0]!
    const mine = candidates.filter((c) => c.inst.instanceId === pickedId)
    if (mine.length === 0) return
    if (mine.length === 1) {
        fire(mine[0]!)
        return
    }
    // 同じ個体に『アタック時』効果が複数あるときは、どれを借りるか選ぶ
    const labels = mine.map((c, i) => `効果${i + 1}`)
    if (chosenOption !== undefined) {
        const picked = mine[labels.indexOf(chosenOption)]
        if (picked) fire(picked)
        return
    }
    if (state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：${getCard(mine[0]!.inst.cardId).name}のどの『アタック時』効果を借りますか？`, [], false, { type: "borrowOpponentAttackEffect", confirmed: true, borrowInstanceId: pickedId }, self, "option", labels)
        return
    }
    fire(mine[0]!)
}

const borrowCombinedAttackEffectHandler: ActionHandler<"borrowCombinedAttackEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, targetInstanceId, chosenOption } = ctx
    if (!self) {
        log(state, `${sourceName}：発揮する対象がいなかった。`)
        return
    }
    const player = state.players[owner]
    const level = currentLevel(self).level
    type BorrowEntry = Extract<EffectDef, { kind: "triggered" }> | Extract<EffectDef, { kind: "constraint" }>
    // 借りる元のカード1枚の、『』の見出し1つ（separateEffect で区切ったグループ）と、そのグループが持つ借りるエントリ（effects の順）
    type Candidate = { inst: CardInstance; effects: BorrowEntry[] }
    const isSeparateEffect = (effect: EffectDef): boolean => (effect.kind === "triggered" || effect.kind === "constraint") && effect.separateEffect === true
    const candidates: Candidate[] = []
    const isBorrowable = (effect: EffectDef, rewrites: ReturnType<typeof headingRewritesOn>): effect is BorrowEntry => {
        if (effect.kind === "triggered") {
            return effect.whileCombined !== undefined && firesAs(effect, rewrites).includes("attack")
        }
        return effect.kind === "constraint" && effect.whileCombined !== undefined && effect.constraint.type === "canDirectAttack"
    }
    // 見出し（書き換えを足したもの）が『アタック時』の【合体時】エントリ。結果連動型（BPを比べ破壊したとき 等）も含む（#505）。
    // 書き換えは持っている個体（スピリット状態のブレイヴ自身／合体先のホスト）に掛かっているものを見る
    // 見出しごとに区切ってから借りる。区切りの外側にある効果（別の見出しのエントリ）は、同じカードでも別の候補になる
    const collect = (inst: CardInstance, holder: CardInstance): void => {
        const rewrites = headingRewritesOn(state, owner, holder)
        const groups: EffectDef[][] = []
        getCard(inst.cardId).effects.forEach((effect, i) => {
            if (i === 0 || isSeparateEffect(effect)) groups.push([])
            groups[groups.length - 1]!.push(effect)
        })
        for (const group of groups) {
            const effects: BorrowEntry[] = []
            for (const effect of group) {
                if (!isBorrowable(effect, rewrites)) continue
                if (!effectActiveAtLevel(effect.levels, level)) continue
                effects.push(effect)
            }
            if (effects.length > 0) candidates.push({ inst, effects })
        }
    }
    // 自分のスピリット状態のブレイヴ
    for (const sp of player.field.spirits) {
        if (getCard(sp.cardId).type === "brave") collect(sp, sp)
    }
    // 自分の合体スピリットのブレイヴ（発生源自身が合体しているホストも含むため、
    // イリテバン自身がここで拾われる＝2026-09-07 ユーザー確認）
    for (const host of battlers(player)) {
        for (const brave of bravesOf(player, host)) collect(brave, host)
    }
    // 「自身を選ぶ」＝候補の中に、この借用アクション自身と同じ種類（type:"borrowCombinedAttackEffect"）の
    // エントリを持つカードが含まれる場合（イリテバン自身がこの効果のエントリを持つため候補に入る）。
    // 選ぶと同じ効果がもう1回発揮される（2026-09-08ユーザー確認）が、**2回まで**で止める
    // （再帰的にまた自身を選べてしまうと無限に連鎖するため。BS13-049）
    const isSelfBorrow = (c: Candidate): boolean => c.effects.some((e) => e.kind === "triggered" && e.action.type === "borrowCombinedAttackEffect")
    const effectiveCandidates = self.borrowedAttackEffectOnce
        ? candidates.filter((c) => !isSelfBorrow(c))
        : candidates
    if (effectiveCandidates.length === 0) {
        log(state, `${sourceName}：借りられる『合体アタック時』効果がなかった。`)
        return
    }
    // 「発揮できる」は確認式（SEMANTICS_AUDIT §3 の一般則）。借りる元があるときだけ、選ぶ前に1回聞く
    // 自身しか候補が無い（借りても何も起きない）ときは聞かない
    if (state.interactiveTargets && !action.confirmed && effectiveCandidates.some((c) => !isSelfBorrow(c))) {
        requestActivationConfirm(state, owner, `${sourceName}：『合体アタック時』効果を借りて発揮しますか？`, { type: "borrowCombinedAttackEffect", confirmed: true }, self, undefined, { sourceCardId })
        return
    }
    const fire = (chosen: Candidate): void => {
        log(state, `${player.name}は${sourceName}の効果として、${getCard(chosen.inst.cardId).name}の効果を借りて発揮した。`)
        const wasSelfBorrow = isSelfBorrow(chosen)
        if (wasSelfBorrow) self.borrowedAttackEffectOnce = true
        const actions: EffectAction[] = []
        for (const entry of chosen.effects) {
            if (entry.kind === "constraint") {
                if (entry.constraint.type !== "canDirectAttack") continue
                actions.push({ type: "directAttack", constraint: entry.constraint, ...(entry.condition !== undefined ? { condition: entry.condition } : {}) })
                continue
            }
            // 結果連動型（アタック宣言の後に起きる出来事で発揮する）は、このバトルの間エントリごと与え、出来事が起きたら発揮する
            // （2026-11-13 ユーザー確認。BRAVE.md §12.4。#505）
            if (!wasSelfBorrow && entry.trigger !== "onAttack" && entry.trigger !== "onBlock") {
                recordTimed(state, { content: [{ type: "grantEntry", cardId: chosen.inst.cardId, effectId: entry.id }], target: { kind: "instance", instanceId: self.instanceId }, until: "battle", ownerPid: owner })
                continue
            }
            // 自身を選んだ2回目は同じ発揮の連鎖なので、確認は聞き直さない
            actions.push(wasSelfBorrow ? { type: "borrowCombinedAttackEffect", confirmed: true } : entry.action)
        }
        // 複数あるときは effects の順に並べる（途中で選択待ちになっても残りは再開スタックで続く）
        if (actions.length === 1) resolveAction(state, owner, self, actions[0]!)
        else if (actions.length > 1) resolveAction(state, owner, self, { type: "sequence", actions })
        if (wasSelfBorrow) delete self.borrowedAttackEffectOnce
    }
    // 借りる元のカード：選ばれた答え（targetInstanceId＝カード選択の再入、borrowInstanceId＝見出し選択の再入）を優先し、
    // 無ければ対話では聞く（候補が1枚なら聞かない）
    const uniqueIds = [...new Set(effectiveCandidates.map((c) => c.inst.instanceId))]
    if (targetInstanceId === undefined && action.borrowInstanceId === undefined && state.interactiveTargets && uniqueIds.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：借りる『合体アタック時』効果を選んでください`,
            uniqueIds,
            false,
            { type: "borrowCombinedAttackEffect", confirmed: true },
            self,
        )
        return
    }
    const pickedId = targetInstanceId ?? action.borrowInstanceId ?? uniqueIds[0]!
    const groups = effectiveCandidates.filter((c) => c.inst.instanceId === pickedId)
    if (groups.length === 0) return
    if (groups.length === 1) {
        fire(groups[0]!)
        return
    }
    // 1枚に見出しが2つ以上あるとき（BS23-060 日輪丸）は、どの見出しを借りるかを選ぶ
    const labels = borrowOptionLabels(getCard(groups[0]!.inst.cardId).effect ?? "", groups.length)
    if (chosenOption !== undefined) {
        const picked = groups[labels.indexOf(chosenOption)]
        if (picked) fire(picked)
        return
    }
    if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(groups[0]!.inst.cardId).name}のどの効果を借りますか？`,
            [],
            false,
            { type: "borrowCombinedAttackEffect", confirmed: true, borrowInstanceId: pickedId },
            self,
            "option",
            labels,
        )
        return
    }
    fire(groups[0]!)
}

// 「どの見出しを借りるか」の選択肢の表示。見出しに『アタック時』を含むブロックを順に取り、本文の先頭1行（25字まで）にする。
// 数が候補のグループ数と合わない・重複するときは「効果N」にする（ラベルは選ぶ答えとして戻ってくるので一意であること）
const borrowOptionLabels = (effectText: string, count: number): string[] => {
    const parts = effectText.split(/『([^』]*)』/)
    const bodies: string[] = []
    for (let i = 1; i + 1 < parts.length; i += 2) {
        if (!parts[i]!.includes("アタック時")) continue
        bodies.push((parts[i + 1]!.trim().split("\n")[0] ?? "").slice(0, 25))
    }
    if (bodies.length === count && new Set(bodies).size === count && bodies.every((b) => b !== "")) return bodies
    return Array.from({ length: count }, (_, k) => `効果${k + 1}`)
}

// 指定した個体の instanceId を、続く action 内の空の instanceIds へ書き換えて運ぶ（入れ子の directAttack は触らない）
export function withDesignatedInstanceIds(node: unknown, ids: string[]): unknown {
    if (Array.isArray(node)) return node.map((x) => withDesignatedInstanceIds(x, ids))
    if (node === null || typeof node !== "object") return node
    const obj = node as Record<string, unknown>
    if (obj["type"] === "directAttack") return obj
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
        out[k] = k === "instanceIds" && Array.isArray(v) && v.length === 0 ? ids : withDesignatedInstanceIds(v, ids)
    }
    return out
}
// 相手の合体スピリットを**分離させる**（BRAVE.md §12.5.1。BS11-015／BS11-034）。
// 分離そのものは効果の使用者が起こすが、**コアの移動はブレイヴの持ち主が行う**ので
// 「場を離れるとき」と同じ pendingBraveKeeps に乗せる（持ち主に残すかどうかを聞く）
const detachOpponentBraveHandler: ActionHandler<"detachOpponentBrave"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    // battlingOnly（BS12-019くノ一ジョロウ：「バトルしている相手の合体スピリット」）：
    // 現在成立しているバトルの参加者（アタッカー/ブロッカー）のうち相手側のものだけに絞る
    const battlingIds = state.battle
        ? [...attackingIds(state), state.battle.blockerInstanceId, state.battle.coBlockerInstanceId].filter(
              (id): id is string => id !== null && id !== undefined,
          )
        : []
    // side:"both"（BS22-018・068）：ターンプレイヤー側から。分離のコアの移動は各ブレイヴの持ち主が行う
    const hostFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    const braveFilter = action.braveFilter === undefined ? undefined : normalizeFilter(ctx, { filter: action.braveFilter })
    if (hostFilter === SELF_REQUIRED || braveFilter === SELF_REQUIRED) return
    const sides = action.side === "both" ? [state.turnPlayer, opponentOf(state.turnPlayer)] : [opp]
    const matchedHosts = sides.flatMap((pid) => {
        const player = state.players[pid]
        // hostKinds（BSC18-045「合体スピリット/合体アルティメット」）：省略時はスピリットだけ（return と同じ）
        return opponentBraveHosts(player, action.hostKinds)
            .filter(
                (sp) =>
                    bravesOf(player, sp).length > 0 &&
                    (action.minSymbols === undefined || instanceSymbolCount(sp) >= action.minSymbols) &&
                    (!action.battlingOnly || battlingIds.includes(sp.instanceId)) &&
                    (hostFilter === undefined || matchesTarget(state, pid, sp, hostFilter, self?.instanceId)),
            )
            .map((host) => ({ pid, host }))
    })
    // 分離の前にブレイヴの対象を確定する（分離で合体スピリットのコストが変わるため）
    const scope = action.allHosts ? "area" : "targeted"
    const detachPlan = matchedHosts.map(({ pid, host }) => ({
        pid,
        host,
        braves: affectableBraves(ctx, pid, host, "other", scope, bravesOf(state.players[pid], host).filter((b) => braveFilter === undefined || matchesTarget(state, pid, b, braveFilter, self?.instanceId))),
    })).filter((p) => p.braves.length > 0)
    if (detachPlan.length === 0) {
        log(state, `${sourceName}：分離させられる合体スピリットがいなかった。`)
        return
    }
    if (action.allHosts) {
        for (const { pid, host, braves } of detachPlan) {
            for (const brave of gateBraveTargets(ctx, pid, host, braves, "other", scope, action) ?? []) detachBraveByOwnerChoice(state, pid, host, brave, true)
        }
        flushBraveKeeps(state)
        return
    }
    const hosts = detachPlan.map((p) => p.host)
    // 手札を払って受けない確認から戻るときはブレイヴの id が来ることもある
    const chosen = targetInstanceId !== undefined ? detachPlan.find((p) => p.host.instanceId === targetInstanceId || p.braves.some((b) => b.instanceId === targetInstanceId))?.host : undefined
    if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：分離させる相手の合体スピリットを選んでください`,
            hosts.map((h) => h.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const plan = (chosen ? detachPlan.find((p) => p.host === chosen) : undefined) ?? detachPlan[0]
    if (!plan) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const passed = gateBraveTargets(ctx, plan.pid, plan.host, plan.braves, "other", scope, action)
    if (passed === null) return
    for (const brave of passed) detachBraveByOwnerChoice(state, plan.pid, plan.host, brave, true)
    flushBraveKeeps(state)
}

// 効果によるブレイヴの分離（BRAVE.md §12.5・§12.7）。分離元ホストの決定：
// ctx.targetInstanceIdが指定されていればそれ（fieldEvent等が渡す。BS10-086巨星望む大樹Lv2＝
// 「自分の合体スピリットがバトルしたとき」のその個体）、無ければ「自分の合体スピリット1体」から
// 選ぶ（候補2体以上ならinteractiveTargetsで選択、非対話は先頭を自動選択。BS10-027若武者ウンピョル）
const detachBraveHandler: ActionHandler<"detachBrave"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId, srcType } = ctx
    const player = state.players[owner]

    // many（SD39-014）：自分の合体しているブレイヴを好きなだけ分離する。候補はブレイヴ個体
    // （異魔神は1候補で両ホストから外れる）。分離数は recordTargets に累積し後続が数える
    if (action.many === true) {
        const detachedIds = action.detachedIds ?? []
        if (action.detachedIds === undefined) recordTargets(state, [])
        const candidates = (): CardInstance[] => {
            const seen = new Set<string>()
            const list: CardInstance[] = []
            const hosts = targetableSpirits(state, owner, (sp) => (sp.braveRefs ?? []).length > 0, { kinds: ["spirit", "ultimate"] })
            for (const host of hosts) {
                for (const brave of bravesOf(player, host)) {
                    if (seen.has(brave.instanceId) || detachedIds.includes(brave.instanceId)) continue
                    seen.add(brave.instanceId)
                    // cantSeparate のホストに付くブレイヴは選んでも外れないので候補に出さない
                    if (hostsOf(player, brave).some((h) => activeConstraints(state, owner, h).some((c) => c.type === "cantSeparate"))) continue
                    list.push(brave)
                }
            }
            return list
        }
        const detachOne = (brave: CardInstance): boolean => {
            const host = hostsOf(player, brave)[0]
            if (!host) return false
            detachBraveByEffect(state, owner, host, brave)
            return !player.field.combinedBraves.some((b) => b.instanceId === brave.instanceId)
        }
        if (action.detachedIds !== undefined && targetInstanceId !== undefined) {
            const brave = candidates().find((b) => b.instanceId === targetInstanceId)
            const nextIds = brave && detachOne(brave) ? [...detachedIds, brave.instanceId] : detachedIds
            recordTargets(state, nextIds)
            if (state.interactiveTargets) {
                const rest = candidates().filter((b) => !nextIds.includes(b.instanceId))
                if (rest.length > 0) {
                    requestUpToChoice(state, owner, `${sourceName}：分離する自分の合体ブレイヴを選んでください（好きなだけ）`, rest.map((b) => b.instanceId), { ...action, detachedIds: nextIds }, self)
                }
            }
            return
        }
        if (state.interactiveTargets) {
            const list = candidates()
            if (list.length > 0) {
                requestUpToChoice(state, owner, `${sourceName}：分離する自分の合体ブレイヴを選んでください（好きなだけ）`, list.map((b) => b.instanceId), { ...action, detachedIds: [] }, self)
            }
            return
        }
        // 非対話は候補すべて分離する（exhaust count:"any" 自分側と同じ自動選択）
        const done: string[] = []
        for (const brave of candidates()) {
            if (detachOne(brave)) done.push(brave.instanceId)
        }
        recordTargets(state, done)
        return
    }

    // 合体先選択の中断から再開（027：「自分のスピリット1体に合体できる」の応答）
    if (action.detachedBraveInstanceId !== undefined) {
        const brave =
            player.field.spirits.find((sp) => sp.instanceId === action.detachedBraveInstanceId) ??
            player.field.combinedBraves.find((b) => b.instanceId === action.detachedBraveInstanceId)
        if (!brave) return
        if (targetInstanceId !== undefined) {
            const host = battlers(player).find((sp) => sp.instanceId === targetInstanceId)
            if (host) attachBrave(state, owner, host, brave)
        }
        return
    }

    let host: CardInstance | undefined
    if (targetInstanceId !== undefined) {
        host = battlers(player).find((sp) => sp.instanceId === targetInstanceId && (sp.braveRefs ?? []).length > 0)
    } else {
        const hostCandidates = targetableSpirits(state, owner, (sp) => (sp.braveRefs ?? []).length > 0)
        if (hostCandidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        if (state.interactiveTargets && hostCandidates.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：ブレイヴを分離させる自分の合体スピリットを選んでください`,
                hostCandidates.map((h) => h.instanceId),
                false,
                action,
                self,
            )
            return
        }
        host = hostCandidates[0]
    }
    if (!host) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const brave = bravesOf(player, host)[0]
    if (!brave) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const oneSideImajin =
        action.combineToChosenSpirit === true && isImajinBrave(brave.cardId) && hostsOf(player, brave).length >= 2
    if (oneSideImajin) {
        if (!detachImajinOneSideByEffect(state, owner, host, brave)) return
    } else {
        detachBraveByEffect(state, owner, host, brave)
        if ((host.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)) return
    }

    if (action.combineToChosenSpirit) {
        const combineCandidates = braveCombineCandidates(state, owner, brave.cardId, { braveInstanceId: brave.instanceId })
        if (combineCandidates.length > 0 && state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: oneSideImajin
                    ? `${sourceName}：分離した${getCard(brave.cardId).name}を合体させるスピリットを選んでください（選ばない場合は分離したままにします）`
                    : `${sourceName}：分離した${getCard(brave.cardId).name}を合体させるスピリットを選んでください（選ばない場合はスピリット状態のままにします）`,
                candidates: combineCandidates,
                optional: true,
                resolveOnSkip: true,
                action: { ...action, detachedBraveInstanceId: brave.instanceId },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        // 非対話：合体先を選ばせず、分離したままにする（bravesOnly召喚の非対話フォールバックと同じ簡略化）
    }
    if (action.thenRefreshHost) {
        refreshSpirit(state, owner, host, srcType)
    }
}

// 「どちらでバトルを継続しますか」を再開スタックから聞く（内部専用）。
// 残した直後に別の選択待ちが立っていたため maybeAskBattleContinue が積んだもの。
// 再開時に条件を改めて確認する（maybeAskBattleContinue がバトルの継続・場に残る候補・2つ以上を確かめる）
const askBraveBattleContinueInternalHandler: ActionHandler<"askBraveBattleContinueInternal"> = (ctx, action) => {
    const { state } = ctx
    maybeAskBattleContinue(state, { pid: action.pid, wasAttacker: action.role === "attacker", wasBlocker: action.role === "blocker", wasCoBlocker: action.role === "coBlocker", hostInstanceId: action.hostInstanceId, keptIds: action.keptIds }, false)
}

const attachImajinSlotInternalHandler: ActionHandler<"attachImajinSlotInternal"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    let slot: "left" | "right"
    if (chosenOption === IMAJIN_SLOT_LEFT) slot = "left"
    else if (chosenOption === IMAJIN_SLOT_RIGHT) slot = "right"
    else throw new Error(`attachImajinSlotInternal: 想定外の選択肢: ${String(chosenOption)}`)
    const player = state.players[action.pid]
    const host = battlers(player).find((sp) => sp.instanceId === action.hostInstanceId)
    const brave =
        action.braveInst ??
        player.field.spirits.find((sp) => sp.instanceId === action.braveInstanceId) ??
        player.field.combinedBraves.find((b) => b.instanceId === action.braveInstanceId)
    if (!host || !brave) return
    const moved = brave.cores
    attachBrave(state, action.pid, host, brave, { slot })
    if (action.afterCombine) {
        if (moved > 0) {
            recordCorePlaced(state, host, false)
            checkExhaustOnCoreChange(state, action.pid, host)
        }
        log(state, `${player.name}は${getCard(brave.cardId).name}を${getCard(host.cardId).name}に合体させた。`)
    }
}

// 合体元交換（N3・BS36-020。CONFIRMED_RULES 2026-12-20）：
// 自分の合体スピリット1体のブレイヴの合体先をこのスピリット（self）へ付け替える。
// コア・疲労状態は各スピリットに残し、合体条件を満たすブレイヴだけが対象。
// 異魔神ブレイヴは交換した片側の合体元だけを入れ替える。
const swapCombinedHostHandler: ActionHandler<"swapCombinedHost"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]
    if (!self || !player.field.spirits.some((s) => s.instanceId === self.instanceId) || !canBeTargeted(state, self)) {
        log(state, `${sourceName}：交換する対象のスピリットが場にいなかった。`)
        return
    }
    // cantCombine はブレイヴごとに見る（onlySagaBrave は神話ブレイヴだけ通す）ので、ここでは一括で止めない
    const canTakeHostBraves = (host: CardInstance): boolean => {
        const refs = host.braveRefs ?? []
        if (refs.length === 0) return false
        if (activeConstraints(state, owner, host).some((c) => c.type === "cantSeparate")) return false
        const selfCurrent = (self.braveRefs ?? []).length
        if (selfCurrent + refs.length > combineLimitFor(state, owner, self)) return false
        for (const ref of refs) {
            const brave = player.field.combinedBraves.find((b) => b.instanceId === ref.instanceId)
            if (!brave) return false
            if (cantCombineWithBrave(state, owner, self, brave.cardId)) return false
            if (!canCombineBraveCount(state, owner, self, brave.cardId)) return false
            if (isImajinBrave(brave.cardId)) {
                if (ref.slot !== "left" && ref.slot !== "right") return false
                if ((self.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)) return false
                if (!hostAvailableImajinSlots(self, [ref.slot]).includes(ref.slot)) return false
                if (matchingImajinSlots(state, owner, self, brave.cardId, [ref.slot]).length === 0) return false
            } else {
                if (!matchesBraveCondition(state, owner, self, brave.cardId)) return false
            }
        }
        return true
    }
    const hosts = targetableSpirits(
        state,
        owner,
        (sp) => sp.instanceId !== self.instanceId && canTakeHostBraves(sp),
    )
    if (hosts.length === 0) {
        log(state, `${sourceName}：交換できる自分の合体スピリットがいなかった。`)
        return
    }
    const chosen =
        (targetInstanceId !== undefined ? hosts.find((h) => h.instanceId === targetInstanceId) : undefined) ??
        (state.interactiveTargets && hosts.length >= 2 ? undefined : hosts[0]!)
    if (!chosen) {
        requestChoice(
            state,
            owner,
            `${sourceName}：交換する自分の合体スピリットを選んでください`,
            hosts.map((h) => h.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const movedRefs = [...(chosen.braveRefs ?? [])]
    // 元のホストから参照だけを外し、combinedBraves の実体は残すことで
    // コア・疲労状態を各スピリットに残したまま付け替える（異魔神のもう片方の合体元も保つ）
    delete chosen.braveRefs
    for (const ref of movedRefs) {
        const brave = player.field.combinedBraves.find((b) => b.instanceId === ref.instanceId)
        if (!brave) continue
        attachBrave(state, owner, self, brave, { slot: ref.slot })
    }
    log(state, `${player.name}は${getCard(self.cardId).name}と${getCard(chosen.cardId).name}を交換した。`)
}

// 【超進化】などで召喚されたスピリットへ、元の合体スピリット（手札戻り待機中）のブレイヴをそのまま合体させる（FC2-1c・CB03-CP01-2。Q20986〜Q20988）
function executeFollowBraveOnChoshinka(
    state: GameState,
    owner: PlayerId,
    host: CardInstance,
    oldHost: CardInstance,
    brave: CardInstance,
    refreshOnFollow: boolean,
): void {
    const player = state.players[owner]
    const refs = oldHost.braveRefs ?? []
    const ref = refs.find((r) => r.instanceId === brave.instanceId)
    if (!ref) return
    const nextRefs = refs.filter((r) => r.instanceId !== brave.instanceId)
    if (nextRefs.length > 0) oldHost.braveRefs = nextRefs
    else delete oldHost.braveRefs
    if (refreshOnFollow) brave.isRested = false
    attachBrave(state, owner, host, brave, { slot: ref.slot })
    if (refreshOnFollow && host.isRested) {
        refreshSpirit(state, owner, host, "brave")
    }
    log(state, `${player.name}は${getCard(brave.cardId).name}の効果で、${getCard(brave.cardId).name}を${getCard(host.cardId).name}に合体させた。`)
}

export function applyFollowBraveOnKeywordSummon(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    summonedBy: string,
): void {
    const player = state.players[owner]
    for (const oldHost of battlers(player)) {
        if (oldHost.instanceId === inst.instanceId) continue
        if (oldHost.waiting?.kind !== "return") continue
        if (activeConstraints(state, owner, oldHost).some((c) => c.type === "cantSeparate")) continue
        for (const ref of [...(oldHost.braveRefs ?? [])]) {
            const brave = player.field.combinedBraves.find((b) => b.instanceId === ref.instanceId)
            if (!brave) continue
            const card = getCard(brave.cardId)
            const followEffect = card.effects.find(
                (e) =>
                    e.kind === "followBraveOnKeywordSummon" &&
                    e.keyword === summonedBy &&
                    entryActive(state, owner, brave, e, currentLevel(brave).level, oldHost),
            )
            if (!followEffect || followEffect.kind !== "followBraveOnKeywordSummon") continue
            if (cantCombineWithBrave(state, owner, inst, brave.cardId)) continue
            if (isCombineBanned(state, owner, inst, brave.cardId)) continue
            if ((inst.braveRefs ?? []).length >= combineLimitFor(state, owner, inst)) continue
            if (!canCombineBraveCount(state, owner, inst, brave.cardId)) continue
            if (!matchesBraveCondition(state, owner, inst, brave.cardId)) continue
            noteCoverage(followEffect, "followBraveOnKeywordSummon")
            if (state.interactiveTargets && followEffect.optional) {
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${card.name}を${getCard(inst.cardId).name}に合体させますか？`,
                    candidates: [],
                    options: ["合体させる", "合体させない"],
                    optional: false,
                    selfInstanceId: inst.instanceId,
                    sourceCardId: brave.cardId,
                    action: {
                        type: "followBraveOnChoshinkaInternal",
                        hostInstanceId: inst.instanceId,
                        oldHostInstanceId: oldHost.instanceId,
                        braveInstanceId: brave.instanceId,
                        effectId: followEffect.id,
                        ...(followEffect.refreshOnFollow ? { refreshOnFollow: true as const } : {}),
                    },
                })
                return
            }
            executeFollowBraveOnChoshinka(state, owner, inst, oldHost, brave, followEffect.refreshOnFollow === true)
        }
    }
}

const followBraveOnChoshinkaInternalHandler: ActionHandler<"followBraveOnChoshinkaInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption === "合体させない") {
        const declinedBrave = state.players[owner].field.combinedBraves.find((b) => b.instanceId === action.braveInstanceId)
        log(state, `${declinedBrave ? getCard(declinedBrave.cardId).name : "ブレイヴ"}：合体しなかった。`)
        return
    }
    if (chosenOption !== "合体させる") {
        throw new Error(`followBraveOnChoshinkaInternal: 想定外の選択肢: ${String(chosenOption)}`)
    }
    const player = state.players[owner]
    const host = battlers(player).find((sp) => sp.instanceId === action.hostInstanceId)
    const oldHost = battlers(player).find((sp) => sp.instanceId === action.oldHostInstanceId)
    const brave = player.field.combinedBraves.find((b) => b.instanceId === action.braveInstanceId)
    if (!host || !oldHost || !brave) return
    executeFollowBraveOnChoshinka(state, owner, host, oldHost, brave, action.refreshOnFollow === true)
}

// WS-13（BS49-XX01・SD48-X01）：自分の創界神ネクサス／スピリットに合体しているブレイヴ1つを
// スピリット状態にせず分離して、発生源自身（self）に直接合体させる（コアは動かさない。Q17050）。
// 候補は分離できるブレイヴ全部（cantSeparate は除く）。合体条件を満たさない／発生源が既合体で
// 合体できないブレイヴも選べる（Q17051）。その場合は detachBraveByOwnerChoice で持ち主が
// 「Lv1コスト以上のコアを置いてスピリット状態にする／置かずに破棄する」を決め、then は実行しない
const transferGrandwalkerBraveToSelfHandler: ActionHandler<"transferGrandwalkerBraveToSelf"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]
    if (!self || !player.field.spirits.some((sp) => sp.instanceId === self.instanceId)) {
        log(state, `${sourceName}：合体先がいなかった。`)
        return
    }
    const sourceHosts: CardInstance[] = [
        ...(action.hostKinds.includes("spirit") ? player.field.spirits : []),
        ...(action.hostKinds.includes("grandwalker") ? player.field.grandwalkers : []),
    ].filter(
        (host) =>
            host.instanceId !== self.instanceId &&
            !activeConstraints(state, owner, host).some((c) => c.type === "cantSeparate"),
    )
    const seen = new Set<string>()
    const candidates: { host: CardInstance; brave: CardInstance }[] = []
    for (const host of sourceHosts) {
        for (const brave of bravesOf(player, host)) {
            if (seen.has(brave.instanceId)) continue
            seen.add(brave.instanceId)
            candidates.push({ host, brave })
        }
    }
    if (candidates.length === 0) {
        log(state, `${sourceName}：分離できるブレイヴがいなかった。`)
        return
    }
    let chosen = targetInstanceId !== undefined ? candidates.find((c) => c.brave.instanceId === targetInstanceId) : undefined
    if (!chosen) {
        if (state.interactiveTargets && action.optional === true) {
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：このスピリットに合体させるブレイヴを選んでください`,
                candidates.map((c) => c.brave.instanceId),
                action,
                self,
            )
            return
        }
        if (state.interactiveTargets && candidates.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：このスピリットに合体させるブレイヴを選んでください`,
                candidates.map((c) => c.brave.instanceId),
                false,
                action,
                self,
            )
            return
        }
        chosen = candidates[0]!
    }
    if (!braveCombineCandidates(state, owner, chosen.brave.cardId, { braveInstanceId: chosen.brave.instanceId }).includes(self.instanceId)) {
        detachBraveByOwnerChoice(state, owner, chosen.host, chosen.brave)
        return
    }
    unlinkCombinedBrave(state, owner, chosen.brave)
    attachBrave(state, owner, self, chosen.brave)
    if (action.then !== undefined) {
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", actorPid: owner, selfInstanceId: self.instanceId, action: action.then }])
        } else {
            ctx.resolve(action.then)
        }
    }
}

const handlers = {
    destroyBrave: destroyBraveHandler,
    combineOwnBrave: combineOwnBraveHandler,
    transferGrandwalkerBraveToSelf: transferGrandwalkerBraveToSelfHandler,
    refreshSelfBraveThenCombine: refreshSelfBraveThenCombineHandler,
    swapCombinedHost: swapCombinedHostHandler,
    borrowCombinedAttackEffect: borrowCombinedAttackEffectHandler,
    borrowOpponentAttackEffect: borrowOpponentAttackEffectHandler,
    detachBrave: detachBraveHandler,
    detachOpponentBrave: detachOpponentBraveHandler,
    askBraveBattleContinueInternal: askBraveBattleContinueInternalHandler,
    attachImajinSlotInternal: attachImajinSlotInternalHandler,
    followBraveOnChoshinkaInternal: followBraveOnChoshinkaInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
