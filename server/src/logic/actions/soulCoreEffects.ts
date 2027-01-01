// [ソウルコア]を移す効果アクション moveSoulCore（docs/design/SOULCORE.md §8.1 部品 D）。
// from（省略＝どこにあっても）→ to（リザーブ／トラッシュ／自分のスピリット・ネクサス1体／ゲームからの除外／自分のライフ【封印】）。
// pay の cost にも書ける（「コア2個か、ソウルコア1個」は chooseOne で並べる）。
// 位置を書き換えるのは soulCore.ts の moveSoulCore だけ。個体へ置いたときは
// soulCorePlaced の出来事（部品 G）とコア増加の誘発を通し、個体から取ったときは
// コア減少の誘発と、維持コアを下回ったときの消滅を通す。
import type { ActionCtx, ActionRegistry, ActionHandler } from "./types"
import type { CardInstance, EffectAction, GameState, PlayerId, PlayerState, ResolvedTargetFilter, TargetFilter } from "../../type"
import { findBattler, findNexus, getCard, log } from "../GameState"
import { recordTargets } from "../record"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { fieldCandidates, matchesTarget, removableCoresAt } from "../../../../shared/rules"
import { hasNexusEffectImmunity } from "../../../../shared/rules/resistance"
import { coreRemovalCapacity } from "../coreGate"
import { canTakeCoresFrom, removeCoresToTrash } from "../coreRemoval"
import { coreRemovalAllowed } from "../../../../shared/rules/coreGate"
import { soulCoreFromTrashBlocked, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { requestChoice, requestUpToChoice } from "../targeting"
import { checkExhaustOnCoreChange, recordCorePlaced } from "../state/exhaust"
import { moveSoulCore, moveSoulCoreAllowed, wouldDeplete } from "../soulCore"
import { fireSoulCorePlaced, moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { checkNexusDeplete, destroySpirit } from "../removal"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { applyFuuin, applyNazoFuuin, fuuinDenial } from "../keywords/fuuinGate"
import { takeCoreGainAllowance } from "../coreGainCap"

// [ソウルコア]が載っている場の個体のうち fromFilter（省略時は場のスピリット／アルティメット／ネクサス）に合うものを返す
export function moveSoulCoreSourceInstance(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    fromFilter: TargetFilter | undefined,
): CardInstance | undefined {
    const player = state.players[owner]
    const soul = player.soulCore
    if (soul === null || soul.zone !== "instance") return undefined
    if (!fromFilter) return findBattler(player, soul.instanceId) ?? findNexus(player, soul.instanceId)
    const resolved = fromFilter as unknown as ResolvedTargetFilter
    const pool: CardInstance[] = fieldCandidates(player, resolved)
    const fromInst = pool.find((inst) => inst.instanceId === soul.instanceId)
    if (!fromInst) return undefined
    return matchesTarget(state, owner, fromInst, resolved, self?.instanceId) ? fromInst : undefined
}

// fromFilter 指定時、[ソウルコア]が載っている場の個体が条件を満たすかを見る（ULTIMATE_PLAN B1: kinds 未指定はスピリットのみ）。
// from に "reserve" 等と "field" を並べたとき、場の個体以外に載っている分は moveSoulCoreAllowed で既に判定済みなので通す
export function moveSoulCoreFromFilterOk(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    fromFilter: TargetFilter | undefined,
): boolean {
    if (!fromFilter) return true
    const soul = state.players[owner].soulCore
    if (soul !== null && soul.zone !== "instance") return true
    return moveSoulCoreSourceInstance(state, owner, self, fromFilter) !== undefined
}

// to:"instance" の置き先候補。target:"self"＝効果発生源自身、それ以外は destKind の種別で
// 母集団を決めてから filter で絞る（destKind:"spirit" はネクサスを含めない。#1620）。
// アルティメットは候補に入らない（既存の候補の出し方そのまま）。
// 既にソウルコアが載っている個体は置き先にならない（移動にならないため）。
// ハンドラ・pay の成立判定・pay の置き先と後半の組の判定が同じ候補を見るための共通の入口
export function moveSoulCoreDestinationCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "moveSoulCore" }>,
): CardInstance[] {
    const player = state.players[owner]
    const soul = player.soulCore
    if (soul === null) return []
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    if (action.target === "self") {
        return (self ? [self] : []).filter((inst) => !(soul.zone === "instance" && soul.instanceId === inst.instanceId))
    }
    const ownInstances: CardInstance[] =
        action.destKind === "spiritOrNexus" ? [...player.field.spirits, ...player.field.nexuses] : [...player.field.spirits]
    return ownInstances
        .filter((inst) => matchesTarget(state, owner, inst, filter, self?.instanceId))
        .filter((inst) => !(soul.zone === "instance" && soul.instanceId === inst.instanceId))
}

// 相手の[ソウルコア]を相手のトラッシュへ。守り・耐性は通常のコア除去と同じ判定を通し、取れなければ何もしない。
// 創界神ネクサスのコアは「フィールドのコア」に数えない
function trashOpponentSoulCore(ctx: ActionCtx, action: Extract<EffectAction, { type: "moveSoulCore"; side: "opponent" }>): void {
    const { state, owner, opp, sourceName, srcType } = ctx
    const player = state.players[opp]
    const soul = player.soulCore
    if (!moveSoulCoreAllowed(soul, action.from, action.to, undefined)) {
        log(state, `${sourceName}：移せる相手の[ソウルコア]がなかった。`)
        return
    }
    const blocked = (): void => log(state, `${sourceName}：相手の[ソウルコア]をトラッシュに置けなかった。`)
    if (soulCoreToTrashBlocked(state, opp)) return blocked()
    const cause = {
        by: "effect" as const,
        effectPid: owner,
        ...(srcType !== undefined ? { effectType: srcType } : {}),
        ...(ctx.srcInstanceId !== undefined ? { effectInstanceId: ctx.srcInstanceId } : {}),
    }
    const move = (): void => {
        if (moveSoulCoreWithTrigger(state, opp, { zone: "trash" }, cause)) ctx.notifySoulCoreTrashed?.(opp)
        log(state, `${sourceName}：相手の[ソウルコア]をトラッシュに置いた。`)
    }
    if (soul!.zone !== "instance") {
        if (removableCoresAt(state, opp, { kind: "reserve" }, "trash") < 1) return blocked()
        return move()
    }
    const holderId = soul!.instanceId
    const attempt = { ownerPid: opp, amount: 1, cause: "effect" as const, actorPid: owner, sourceType: srcType }
    const battler = findBattler(player, holderId)
    if (battler) {
        if (coreRemovalAllowed(state, { ...attempt, target: battler, soulMode: "soulOnly" }, state.currentEffectSource) < 1) return blocked()
        removeCoresToTrash(
            state, opp, battler, 1,
            { kind: "effect", actorPid: owner, sourceType: srcType, sourceColors: ctx.srcColors, sourceInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, extraSourceTypes: state.currentEffectSource?.extraSourceTypes, scope: "area" },
            true, undefined, undefined, undefined, ctx.notifySoulCoreTrashed,
        )
        return
    }
    const nexus = player.field.nexuses.find((n) => n.instanceId === holderId)
    if (!nexus) return blocked()
    if (
        hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst) ||
        !canTakeCoresFrom(state, opp, nexus, owner, ctx.srcColors, srcType) ||
        !coreRemovalCapacity(state, { ...attempt, target: nexus }).soul
    ) {
        return blocked()
    }
    move()
    checkNexusDeplete(state, opp, nexus, owner)
}

const moveSoulCoreHandler: ActionHandler<"moveSoulCore"> = (ctx, action) => {
    if (action.side === "opponent") return trashOpponentSoulCore(ctx, action)
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    // 置かれた原因（部品 G）。pay の cost（起導・連刃等）も含め効果による移動として出来事を出す
    const cause = {
        by: "effect" as const,
        effectPid: owner,
        ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}),
        ...(ctx.srcInstanceId !== undefined ? { effectInstanceId: ctx.srcInstanceId } : {}),
    }
    const player = state.players[owner]
    const soul = player.soulCore
    if (!moveSoulCoreAllowed(soul, action.from, action.to, self?.instanceId) || !moveSoulCoreFromFilterOk(state, owner, self, action.fromFilter)) {
        log(state, `${sourceName}：移せる[ソウルコア]がなかった。`)
        return
    }
    if (action.to === "trash" && soulCoreToTrashBlocked(state, owner)) {
        log(state, `${sourceName}：[ソウルコア]をトラッシュに置けなかった。`)
        return
    }
    if (
        soul!.zone === "trash" &&
        ((action.to === "reserve" && soulCoreFromTrashBlocked(state, owner, "reserve")) ||
            (action.to === "instance" && soulCoreFromTrashBlocked(state, owner, "field")))
    ) {
        log(state, `${sourceName}：効果によりトラッシュの[ソウルコア]を置けなかった。`)
        return
    }
    if (soul!.zone === "trash" && (action.to === "reserve" || action.to === "instance" || action.to === "life")) {
        const toZone = action.to === "instance" ? "field" : action.to
        if (takeCoreGainAllowance(state, owner, ctx.srcType, "trash", toZone, 1, ctx.srcColors) < 1) {
            log(state, `${sourceName}：効果によりトラッシュの[ソウルコア]を置けなかった。`)
            return
        }
    }
    const fromLife = soul!.zone === "life"
    if (fromLife && (player.life < 1 || !canPayLife(state, lifeCostQuery(owner, 1, self)))) {
        log(state, `${sourceName}：ライフから[ソウルコア]を移せなかった。`)
        return
    }
    const fromInst =
        soul!.zone === "instance" ? (findBattler(player, soul!.instanceId) ?? findNexus(player, soul!.instanceId)) : undefined
    if (
        fromInst !== undefined &&
        findBattler(player, fromInst.instanceId) !== undefined &&
        coreRemovalAllowed(state, {
            ownerPid: owner,
            target: fromInst,
            amount: 1,
            cause: "effect",
            actorPid: owner,
            sourceType: ctx.srcType,
            soulMode: "soulOnly",
        }) < 1
    ) {
        log(state, `${sourceName}：コアを取り除けないため、[ソウルコア]を移せなかった。`)
        return
    }
    const afterLeave = (): void => {
        // ライフから移したときはライフ減少として扱う（Q6216：ライフ減少の誘発・バースト可）
        if (fromLife) {
            recordLifeLoss(state, owner, 1, self, "effect")
            if (settleLifeZero(state, owner) !== "lost") {
                fireLifeLostTriggers(state, owner, {
                    lifeReduced: 1,
                    lifeLossCause: { pid: owner, kind: "effect", sourceType: ctx.srcType, sourceInst: self },
                }, "ownFirst")
            }
            return
        }
        if (!fromInst) return
        checkExhaustOnCoreChange(state, owner, fromInst, { viaEffect: true, isRemoval: true })
        if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, owner, fromInst)) {
            destroySpirit(state, owner, fromInst.instanceId, "deplete")
        } else {
            checkNexusDeplete(state, owner, fromInst, owner)
        }
    }
    if (action.to === "life") {
        // 《封印》の禁止（F33）は置くかどうかを聞く前に見る。禁止されていたら聞かずに置かない
        const denial = fuuinDenial(state, owner)
        if (denial !== null) {
            log(state, `${sourceName}：${denial}。`)
            return
        }
        // 【封印】は「置くことができる」（Q988）。optional のときは置く前に確認し、断ったら動かさない。
        // 答えは選択の再入で chosenOption に載って戻る（新しい欄は作らない。#1503）
        if (action.optional === true && state.interactiveTargets) {
            if (chosenOption === "【封印】しない") {
                log(state, `${sourceName}：[ソウルコア]をライフに置かなかった。`)
                return
            }
            if (chosenOption !== "【封印】する") {
                requestChoice(state, owner, `${sourceName}：[ソウルコア]を自分のライフに置きますか？`, [], false, action, self, "option", ["【封印】する", "【封印】しない"])
                return
            }
        }
        // ライフへ移す→元の個体の消滅→「《封印》したとき」は共通関数（【煌封印】も同じ。§6）。
        // 主体は移した元の個体、無ければ発生源の個体。どちらも無い書き方では起こさない
        applyFuuin(state, owner, fromInst ?? self, sourceName, (a) => ctx.resolve(a), {
            ...(ctx.srcType !== undefined ? { srcType: ctx.srcType } : {}),
            ...(ctx.srcInstanceId !== undefined ? { srcInstanceId: ctx.srcInstanceId } : {}),
        })
        return
    }
    if (action.to !== "instance") {
        const moved = moveSoulCoreWithTrigger(state, owner, { zone: action.to }, cause)
        if (moved && action.to === "trash") ctx.notifySoulCoreTrashed?.(owner)
        log(state, action.to === "removed" ? `${sourceName}：[ソウルコア]をゲームから除外した。` : `${sourceName}：[ソウルコア]を${action.to === "trash" ? "トラッシュ" : "リザーブ"}に置いた。`)
        afterLeave()
        return
    }
    const candidates = moveSoulCoreDestinationCandidates(state, owner, self, action)
    if (candidates.length === 0) {
        log(state, `${sourceName}：[ソウルコア]を置く対象がいなかった。`)
        return
    }
    let chosen: CardInstance | undefined
    if (action.target === "self") {
        chosen = candidates[0]
    } else if (targetInstanceId !== undefined) {
        chosen = candidates.find((inst) => inst.instanceId === targetInstanceId)
    } else if (state.interactiveTargets && (candidates.length >= 2 || action.optional === true)) {
        // 複数候補なら選ばせる（選択の再入は targetInstanceId で戻る）。
        // 「移動できる」（optional）は候補1体でも選ばずに終えられる確認を出す。
        // requestChoice は候補1件を自動解決してしまうので optional は requestUpToChoice
        if (action.optional === true) {
            requestUpToChoice(state, owner, `${sourceName}：[ソウルコア]を置く対象を選んでください`, candidates.map((c) => c.instanceId), action, self)
        } else {
            requestChoice(state, owner, `${sourceName}：[ソウルコア]を置く対象を選んでください`, candidates.map((c) => c.instanceId), false, action, self)
        }
        return
    } else {
        chosen = candidates[0]
    }
    if (!chosen) {
        log(state, `${sourceName}：[ソウルコア]を置く対象がいなかった。`)
        return
    }
    moveSoulCoreWithTrigger(state, owner, { zone: "instance", instanceId: chosen.instanceId }, cause)
    // 置き先を直前の対象として記録する（「そうしたとき、[ソウルコア]が置かれたスピリットを〜」が filter.lastTarget で読む。SJ16-06）
    recordTargets(state, [chosen.instanceId])
    log(state, `${sourceName}：${getCard(chosen.cardId).name}に[ソウルコア]を置いた。`)
    // [ソウルコア]もコアとして置かれたため、コア増加の誘発（夢魔の寝所）を通す
    recordCorePlaced(state, chosen, true)
    checkExhaustOnCoreChange(state, owner, chosen)
    afterLeave()
}

// 自分のライフの[ソウルコア]と発生源スピリットのコア1個を入れ替えられるか（BS39-034。Q6252・Q6253）。
// ライフに[ソウルコア]が実在し（通常コアでの代用不可）、発生源が場にいてコア1個以上を持つこと
export function swapLifeSoulCoreWithSelfCoreAllowed(player: PlayerState, self: CardInstance | null): boolean {
    if (player.soulCore === null || player.soulCore.zone !== "life") return false
    if (player.life < 1) return false
    if (self === null || self.cores < 1) return false
    return findBattler(player, self.instanceId) !== undefined
}

const swapLifeSoulCoreWithSelfCoreHandler: ActionHandler<"swapLifeSoulCoreWithSelfCore"> = (ctx) => {
    const { state, owner, self, sourceName } = ctx
    const player = state.players[owner]
    if (!swapLifeSoulCoreWithSelfCoreAllowed(player, self)) {
        log(state, `${sourceName}：ライフの[ソウルコア]と入れ替えられるコアがなかった。`)
        return
    }
    // ライフの増減・バースト・消滅・敗北を起こさないため（Q6252・Q6253）、ライフ減少やコア除去を通さず、
    // ライフ数・個体のコア数を変えない同時交換として moveSoulCore にポインタ移行だけを担わせる
    player.life += 1
    self!.cores -= 1
    moveSoulCore(player, { zone: "instance", instanceId: self!.instanceId })
    log(state, `${sourceName}：自分のライフの[ソウルコア]と${getCard(self!.cardId).name}のコア1個を入れ替えた。`)
    fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: self!.instanceId }, {
        by: "effect",
        effectPid: owner,
        ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}),
        ...(ctx.srcInstanceId !== undefined ? { effectInstanceId: ctx.srcInstanceId } : {}),
    })
}

const swapReserveSoulCoreWithLifeCoreHandler: ActionHandler<"swapReserveSoulCoreWithLifeCore"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const player = state.players[owner]
    if (player.soulCore === null || player.soulCore.zone !== "reserve" || player.life < 1) {
        log(state, `${sourceName}：リザーブの[ソウルコア]と入れ替えられるライフのコアがなかった。`)
        return
    }
    const denial = fuuinDenial(state, owner)
    if (denial !== null) {
        log(state, `${sourceName}：${denial}。`)
        return
    }
    if (action.optional === true && state.interactiveTargets) {
        if (chosenOption === "【謎封印】しない") {
            log(state, `${sourceName}：[ソウルコア]とライフのコアを入れ替えなかった。`)
            return
        }
        if (chosenOption !== "【謎封印】する") {
            requestChoice(state, owner, `${sourceName}：自分のリザーブの[ソウルコア]と自分のライフのコア1個を入れ替えますか？`, [], false, action, self, "option", ["【謎封印】する", "【謎封印】しない"])
            return
        }
    }
    applyNazoFuuin(state, owner, self, sourceName, (a) => ctx.resolve(a), {
        ...(ctx.srcType !== undefined ? { srcType: ctx.srcType } : {}),
        ...(ctx.srcInstanceId !== undefined ? { srcInstanceId: ctx.srcInstanceId } : {}),
    })
}

const handlers = {
    moveSoulCore: moveSoulCoreHandler,
    swapLifeSoulCoreWithSelfCore: swapLifeSoulCoreWithSelfCoreHandler,
    swapReserveSoulCoreWithLifeCore: swapReserveSoulCoreWithLifeCoreHandler,
} satisfies Partial<ActionRegistry>

export default handlers
