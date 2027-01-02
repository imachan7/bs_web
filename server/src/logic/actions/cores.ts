// コア操作系のアクションハンドラ（相手のコアを取り除く・自分のコアを払う／動かす）。コアを置く系は coreGain.ts、ライフは life.ts、【転召】は tensho.ts
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { battlers } from "../../../../shared/rules/level"
import { targetableSpirits } from "../targeting"
import { redirectReentryId, settleOne } from "../designation"
import { coreProtectionFloor, coreProtectionLeaveFloor, coreRemovalAllowed, planCoreRemovalTake } from "../coreGate"
import { lastTargetsOf } from "../record"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardType, CardInstance, Color, EffectAction, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import { draw, getCard, instMinLevelCores, log, opponentOf } from "../GameState"
import { moveSoulCore, normalCoresOn, normalReserveOf, normalTrashOf, soulCoreInclusionDecision, soulCoreOnInstance, stampSoulCorePlaced, wouldDeplete, soulCoreInReserve } from "../soulCore"
import { soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import {
    isResisted,
    askPayToNegateIfNeeded,
    gateTargetedApply,
    resistanceAgainst,
    checkExhaustOnCoreChange,
    recordCorePlaced,
    destroySpirit,
    findSpiritAny,
    millDeck,
    notifySpiritCoresRemovedByOpponent,
    pickAnySideByBp,
    pickAnySideCandidates,
    pickEnemyByBp,
    pickEnemyCandidates,
    canTakeCoresFrom,
    removeCores,
    removeCoresToTrash,
    removeCoresToVoid,
    requestCardChoice,
    requestChoice,
    tryInteractiveTargetChoice,
    recordTimed,
} from "../EffectModules"
import { canDiscardHand, coreIntakeRefused, effectiveBp, matchesFamilyFilter, matchesTarget } from "../../../../shared/rules"
import { attemptOf, coreCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { askCoreRemoveRedirect } from "../coreRemoveRedirect"
import { isVanishWaiting } from "../../../../shared/rules/waiting"
import { countedAmount } from "../counted"
import { kyokaBonus } from "../keywords/kyoka"

// bothSidesCoreToTrashHandlerと同じ「コアの多い個体から順に合計count個をトラッシュへ」の
// 単一プレイヤー版（維持コア割れの消滅処理を含む）。実際に移した枚数を返す
function moveRichestSpiritCoresToTrash(state: GameState, pid: PlayerId, count: number): number {
    const player = state.players[pid]
    let remaining = count
    let moved = 0
    while (remaining > 0) {
        const richest = battlers(player)
            .filter((s) => (soulCoreToTrashBlocked(state, pid) ? normalCoresOn(player, s) : s.cores) > 0 && coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: s.cores, cause: "cost", actorPid: pid }) > 0)
            .reduce<CardInstance | undefined>(
                (best, s) => (best === undefined || s.cores > best.cores ? s : best),
                undefined,
            )
        if (!richest) break
        const blocked = soulCoreToTrashBlocked(state, pid)
        const take = planCoreRemovalTake(state, { ownerPid: pid, target: richest, amount: blocked ? Math.min(remaining, normalCoresOn(player, richest)) : remaining, cause: "cost", actorPid: pid })
        if (take.total <= 0) break
        if (take.soul && !blocked) moveSoulCore(player, { zone: "trash" })
        richest.cores -= take.normal
        player.trashCores += take.normal
        remaining -= take.total
        moved += take.total
        if (wouldDeplete(state, pid, richest)) {
            destroySpirit(state, pid, richest.instanceId, "deplete")
        }
    }
    return moved
}

// 「自分のフィールド/リザーブのコアを自分のトラッシュに置く」の共通処理。
// **リザーブを優先**して場のスピリットを崩さない（SD02-014 魔法監視塔Lv1 と同じ方針）。
// 実際に置けた数を返す。維持コア割れになったスピリットは消滅する（moveRichestSpiritCoresToTrash）
export function payCoresFromFieldOrReserveToTrash(state: GameState, pid: PlayerId, count: number): number {
    const player = state.players[pid]
    // 通常コアを先に取り、足りなければ[ソウルコア]もトラッシュへ（数値だけ引くとポインタが残り、後の移動でリザーブが負になる #2399）
    const fromReserve = Math.min(count, normalReserveOf(player))
    player.reserve -= fromReserve
    player.trashCores += fromReserve
    let paid = fromReserve
    if (paid < count && soulCoreInReserve(player) && !soulCoreToTrashBlocked(state, pid)) {
        moveSoulCore(player, { zone: "trash" })
        paid += 1
    }
    return paid + moveRichestSpiritCoresToTrash(state, pid, count - paid)
}

// 「自分のフィールド/リザーブ」から払えるコアの総量
export function fieldOrReserveCores(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    if (soulCoreToTrashBlocked(state, pid)) return normalReserveOf(player) + battlers(player).reduce((n, sp) => n + normalCoresOn(player, sp), 0)
    return player.reserve + battlers(player).reduce((n, sp) => n + sp.cores, 0)
}

const coreDrainAllOthersHandler: ActionHandler<"coreDrainAllOthers"> = (ctx, action0) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        const action =
            action0.soulChoiceTarget !== undefined && chosenOption !== undefined
                ? {
                      ...action0,
                      soulAnswers: {
                          ...action0.soulAnswers,
                          [action0.soulChoiceTarget]: chosenOption.includes("[ソウルコア]を含める"),
                      },
                  }
                : action0
        // このスピリット（self）以外のすべてのスピリット上からコアを持ち主のリザーブへ。
        // ループ中に消滅でspirits配列が変化するため、対象instanceIdを先に集めてから処理する。
        if (!self) {
            log(state, `${sourceName}：コア吸収の発生源がいなかった。`)
            return
        }
        const targets: { pid: PlayerId; instanceId: string }[] = []
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            for (const inst of state.players[pid].field.spirits) {
                if (inst.instanceId === self.instanceId) continue
                targets.push({ pid, instanceId: inst.instanceId })
            }
        }
        if (targets.length === 0) {
            log(state, `${sourceName}：このスピリット以外に対象がいなかった。`)
            return
        }
        // BS47-033（F47-4）：「このスピリット以外のスピリットすべてのコア1個ずつ」はコア除去効果に当たるが
        // 対象は変更できず、召喚だけできる（Q7582 と同じ形）。召喚した個体も対象に入る
        if (action.coreRedirect === undefined) {
            const designatedIds = targets.filter((t) => t.pid === opp).map((t) => t.instanceId)
            if (askCoreRemoveRedirect(ctx, action, "summonOnly", designatedIds, targets.map((t) => t.instanceId))) return
        }
        // ソウルコアを含めるかの持ち主確認は、適用ループの前に全員ぶん揃えてから一括適用する
        const soulDecisions = new Map<string, boolean>()
        for (const { pid, instanceId } of targets) {
            const inst = state.players[pid].field.spirits.find((s) => s.instanceId === instanceId)
            if (!inst) continue
            if (resistanceAgainst(state, pid, inst, attemptOf(ctx, "coreRemove", "area"))) continue
            const amount = pid === opp ? (action.opponentCount ?? 1) : 1
            const player = state.players[pid]
            if (!soulCoreOnInstance(player, inst.instanceId)) continue
            if (amount > normalCoresOn(player, inst)) {
                soulDecisions.set(inst.instanceId, true)
                continue
            }
            const answered = action.soulAnswers?.[inst.instanceId]
            if (answered !== undefined) {
                soulDecisions.set(inst.instanceId, answered)
                continue
            }
            const dec = soulCoreInclusionDecision(state, owner, pid, { kind: "instance", inst }, "reserve", action, self, sourceName, undefined)
            if (dec === "asked") return
            soulDecisions.set(inst.instanceId, dec)
        }
        let destroyed = 0
        for (const { pid, instanceId } of targets) {
            const inst = state.players[pid].field.spirits.find(
                (s) => s.instanceId === instanceId,
            )
            if (!inst) continue // 途中の誘発等ですでにフィールドから消えている場合はスキップ
            const resisted = resistanceAgainst(state, pid, inst, attemptOf(ctx, "coreRemove", "area"))
            if (resisted) {
                log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                continue
            }
            const amount = pid === opp ? (action.opponentCount ?? 1) : 1
            const before = state.players[pid].field.spirits.length
            removeCores(state, pid, inst, amount, coreCauseOf(ctx, "area"), soulDecisions.get(inst.instanceId))
            // 効果の中の消滅は待機に入るだけで場に残るので、待機に入ったものも数える
            if (state.players[pid].field.spirits.length < before || isVanishWaiting(inst)) destroyed++
        }
        log(
            state,
            action.opponentCount !== undefined && action.opponentCount !== 1
                ? `${sourceName}：このスピリット以外の自分のスピリット上からコアを1個ずつ、相手のスピリット上からコアを${action.opponentCount}個ずつ持ち主のリザーブに置いた。`
                : `${sourceName}：このスピリット以外のすべてのスピリット上からコアを1個ずつ持ち主のリザーブに置いた。`,
        )
        if (destroyed > 0) {
            if (action.rewardDraw) {
                draw(state, owner, destroyed)
                log(
                    state,
                    `${sourceName}：この効果で${destroyed}体が消滅したため、自分はデッキから${destroyed}枚ドローした。`,
                )
            } else {
                ctx.resolve({ type: "placeCores", from: "void", to: "spirit", target: "self", count: destroyed })
            }
        }
        return
}

const linkNexusCoresChoiceHandler: ActionHandler<"linkNexusCoresChoice"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // クロスシザース：自分のネクサス1つを指定し、コア数をこのスピリットのコア数と同じものとして扱う
        // （selfがnullなら不発。requestChoiceが候補0件/1件/複数件を判定する）
        if (!self) return
        const designated = action.designated ?? targetInstanceId
        if (designated === undefined) {
            const candidates = state.players[owner].field.nexuses.map((n) => n.instanceId)
            // 指定は必須（2026-10-08 ユーザー確認）
            requestChoice(state, owner, "コア数をリンクするネクサスを選んでください", candidates, false, action, self)
            return
        }
        const nexus = state.players[owner].field.nexuses.find((n) => n.instanceId === designated)
        if (!nexus) return
        // 「同じとして扱うことができる」：指定したあと、扱うかを確かめる（断れば何もしない。2026-11-12 ユーザー確認）
        if (state.interactiveTargets && chosenOption === undefined) {
            requestChoice(state, owner, `${sourceName}：${getCard(nexus.cardId).name}のコア数を、このスピリットのコア数と同じとして扱いますか？`, [], true, { ...action, designated }, self, "option", ["同じとして扱う"])
            return
        }
        nexus.coresLinkedTo = self.instanceId
        log(
            state,
            `${sourceName}：${getCard(nexus.cardId).name}のコア数は、このスピリットのコア数と同じものとして扱われる。`,
        )
        return
}


// ブラッディレイン：相手のコア総量（フィールド＋トラッシュ＋リザーブ）に応じた個数をボイドへ置く。
// 「相手がその中から選ぶ」を、リザーブ→トラッシュ→フィールド（コアの多い個体から）の順で
// 機械的に取り除く決定的簡略化にしてある（相手の不利が最小になる順序）
// 取り先1つぶんの選択肢。ラベルは相手に見せる文字列で、**同名個体があっても一意になるよう連番を付ける**
// （resolveChoice はラベル文字列で返るため、重複すると取り先を特定できない）
interface CoreSource {
    label: string
    kind: "reserve" | "trash" | "spirit" | "nexus"
    instanceId?: string
}

// 取り先の候補を作る（リザーブ／トラッシュ／フィールドの各個体）。装甲・効果耐性で取れない個体は外す。
// **opponentCoresToVoidByTotal と coresDownToLimit が共有する**（コピーすると片方だけ直す事故になる）
function coreSourcesOf(
    state: GameState,
    targetPid: PlayerId,
    actorPid: PlayerId,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): CoreSource[] {
    const player = state.players[targetPid]
    const sources: CoreSource[] = []
    if (player.reserve > 0) sources.push({ label: "リザーブ", kind: "reserve" })
    if (player.trashCores > 0) sources.push({ label: "トラッシュ", kind: "trash" })
    const seen = new Map<string, number>()
    const labelFor = (name: string): string => {
        const n = (seen.get(name) ?? 0) + 1
        seen.set(name, n)
        return n === 1 ? name : `${name}（${n}体目）`
    }
    for (const sp of battlers(player)) {
        if (sp.cores <= 0) continue
        if (!canTakeCoresFrom(state, targetPid, sp, actorPid, srcColors, srcType)) continue
        sources.push({ label: labelFor(getCard(sp.cardId).name), kind: "spirit", instanceId: sp.instanceId })
    }
    for (const nx of player.field.nexuses) {
        if (nx.cores <= 0) continue
        sources.push({ label: labelFor(getCard(nx.cardId).name), kind: "nexus", instanceId: nx.instanceId })
    }
    return sources
}

// 非対話（テスト・AI）の決定的簡略化：リザーブ→トラッシュ→フィールド（コアの多い個体から）の順に
// count 個をボイドへ置く。**この順は2つのアクションで共有する**（規則を2つ持たないため）
function autoTakeCoresToVoid(
    state: GameState,
    targetPid: PlayerId,
    count: number,
    actorPid: PlayerId,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    sourceName: string,
): { fromReserve: number; fromTrash: number; fromField: number; remaining: number } {
    const player = state.players[targetPid]
    let remaining = count
    // 案B-inside: [ソウルコア]はボイドへ行けないため、リザーブ/トラッシュからは通常コアだけ取る
    const fromReserve = Math.min(remaining, normalReserveOf(player))
    player.reserve -= fromReserve
    remaining -= fromReserve
    const fromTrash = Math.min(remaining, normalTrashOf(player))
    player.trashCores -= fromTrash
    remaining -= fromTrash
    let fromField = 0
    const skip = new Set<string>() // 耐性・保護で取れなかった個体（無限ループ防止）
    while (remaining > 0) {
        let richest: CardInstance | undefined
        let richestKind: "spirit" | "nexus" | undefined
        for (const s of battlers(player)) {
            if (s.cores > 0 && !skip.has(s.instanceId) && (!richest || s.cores > richest.cores)) {
                richest = s
                richestKind = "spirit"
            }
        }
        for (const n of player.field.nexuses) {
            if (n.cores > 0 && !skip.has(n.instanceId) && (!richest || n.cores > richest.cores)) {
                richest = n
                richestKind = "nexus"
            }
        }
        if (!richest || !richestKind) break
        if (richestKind === "spirit") {
            if (!canTakeCoresFrom(state, targetPid, richest, actorPid, srcColors, srcType)) {
                log(state, `${getCard(richest.cardId).name}は${sourceName}の効果を受けなかった。`)
                skip.add(richest.instanceId)
                continue
            }
            const removed = removeCoresToVoid(state, targetPid, richest, Math.min(remaining, richest.cores), {
                kind: "effect",
                actorPid,
                sourceType: srcType,
                sourceColors: srcColors,
                sourceInstanceId: undefined,
                sourceCardId: undefined,
                extraSourceTypes: undefined,
                scope: "area",
            })
            if (removed === 0) {
                skip.add(richest.instanceId)
                continue
            }
            remaining -= removed
            fromField += removed
            continue
        }
        // 通常ネクサスも coreGate を通す（F3435-17・BSC35-020）
        const take = coreRemovalAllowed(state, { ownerPid: targetPid, target: richest, amount: remaining, cause: "effect", actorPid, sourceType: srcType, soulMode: "normalOnly" })
        if (take <= 0) {
            skip.add(richest.instanceId)
            continue
        }
        richest.cores -= take
        remaining -= take
        fromField += take
    }
    return { fromReserve, fromTrash, fromField, remaining }
}

// フィールド（スピリット＋ネクサス）＋トラッシュ＋リザーブのコア合計
function totalCoresOf(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    return (
        battlers(player).reduce((sum, s) => sum + s.cores, 0) +
        player.field.nexuses.reduce((sum, n) => sum + n.cores, 0) +
        player.trashCores +
        player.reserve
    )
}


// チェンジングコア：対象スピリットのコアを1個だけ残し、残りを同じフィールドの別のスピリットへ移す。
// 「別のスピリット」の指定はフィールドの先頭側（対象自身を除く）に固定した決定的簡略化
const moveCoresLeavingOneHandler: ActionHandler<"moveCoresLeavingOne"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const reentry = redirectReentryId(action)
    // selfTarget：対象を発生源自身に固定する（『このスピリット上のコアを』。BS01要塞龍ギガLv2）
    const found = action.selfTarget
        ? self
            ? { pid: owner, inst: self }
            : null
        : reentry !== undefined
        ? findSpiritAny(state, reentry)
        : targetInstanceId
        ? findSpiritAny(state, targetInstanceId)
        : action.anySide
          ? pickAnySideByBp(state, owner, opp, Infinity, () => true, srcColors, srcType, "other")
          : (() => {
                const t = pickEnemyByBp(state, opp, owner, Infinity, undefined, srcColors, srcType)
                return t ? { pid: opp, inst: t } : null
            })()
    if (!found) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const { pid } = found
    let inst = found.inst
    if (pid !== owner && !action.selfTarget) {
        const pool = action.anySide ? pickAnySideCandidates(state, owner, opp, () => true, srcColors, srcType, "other") : pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType)
        const to = settleOne(ctx, action, inst, pool.map((s) => s.instanceId), attemptOf(ctx, "coreRemove", "targeted"))
        if (to === null) return
        inst = to
    }
    if (pid !== owner) {
        const resisted = gateTargetedApply(state, pid, inst, attemptOf(ctx, "coreRemove", "targeted"), action, self, sourceName)
        if (resisted === "asked") return
        if (resisted) {
            log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
            return
        }
    }
    if (inst.cores <= 1) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}のコアは1個以下で移せなかった。`)
        return
    }
    // 移し先は同じフィールドの別のスピリット（先頭側）。allowNexusDest 指定時は、
    // スピリットがいなければ自分のネクサス（先頭側）にも置ける（要塞龍ギガ＝「他のスピリットかネクサスに」）
    const dest =
        state.players[pid].field.spirits.find((s) => s.instanceId !== inst.instanceId) ??
        (action.allowNexusDest ? state.players[pid].field.nexuses.find((n) => !coreIntakeRefused(n, self?.instanceId)) : undefined)
    if (!dest) {
        log(state, `${sourceName}：同じフィールドに移し先がいなかった。`)
        return
    }
    // 取り除けない系の禁止・下限（BS08聖なる柱状彫刻）は移動にも効くので、1個残す分と許される分の小さい方
    const take = planCoreRemovalTake(state, { ownerPid: pid, target: inst, amount: Math.max(0, inst.cores - 1), cause: "effect", actorPid: owner, sourceType: srcType })
    if (take.total <= 0) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}のコアは動かせない。`)
        return
    }
    if (take.soul) moveSoulCore(state.players[pid], { zone: "instance", instanceId: dest.instanceId }, inst)
    inst.cores -= take.normal
    dest.cores += take.normal
    recordCorePlaced(state, dest, owner === pid)
    log(
        state,
        `${sourceName}：${getCard(inst.cardId).name}のコア${take.total}個を${getCard(dest.cardId).name}へ移した。（移し先は簡略化）`,
    )
}

// 天使スローン・ハロウィン・フーリン：相手のスピリット（filter.kinds でアルティメットも可）2体の上のコアをすべて入れ替える。
// 入れ替えで維持コアを下回った側は消滅する。同数でもソウルコアの有無が違えば入れ替えてソウルコアを移す（Q17955）。
// 「コアを取り除くことができない」全止め保護が効いているときは同数でも入れ替えられない（Q17956）
const swapOpponentCoresHandler: ActionHandler<"swapOpponentCores"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, targetInstanceId } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    // 装甲・マジック/スピリット効果耐性で効果を受けない個体は対象から外す（Q17953）
    const candidates = targetableSpirits(
        state,
        opp,
        (s) =>
            matchesTarget(state, opp, s, filter, self?.instanceId) &&
            !isResisted(state, opp, s, attemptOf(ctx, "coreRemove", "targeted")),
        filter,
    )
    const what = filter.kinds?.includes("ultimate") ? "スピリット/アルティメット" : "スピリット"
    if (candidates.length < 2) {
        log(state, `${sourceName}：相手の${what}が2体未満で入れ替えられなかった。`)
        return
    }
    const swap = (a: CardInstance, b: CardInstance): void => {
        const oppPlayer = state.players[opp]
        const beforeA = a.cores
        const beforeB = b.cores
        const soulOnA = soulCoreOnInstance(oppPlayer, a.instanceId)
        const soulOnB = soulCoreOnInstance(oppPlayer, b.instanceId)
        if (beforeA === beforeB && soulOnA === soulOnB) {
            log(state, `${sourceName}：${getCard(a.cardId).name}と${getCard(b.cardId).name}のコアは同数だった。`)
            return
        }
        const extra = ctx.srcExtraTypes !== undefined ? { extraSourceTypes: ctx.srcExtraTypes } : {}
        // 「コアを取り除くことができない」（全止め保護）は同数・増える側でも入れ替えを止める（Q17956）
        const fullStop = (t: CardInstance): boolean => {
            if (t.cores <= 0) return false
            const attempt = { ownerPid: opp, target: t, amount: t.cores, cause: "effect" as const, actorPid: owner, sourceType: srcType, ...extra }
            return coreProtectionFloor(state, attempt) === t.cores && coreProtectionLeaveFloor(state, attempt) < t.cores
        }
        // コア下限（BS08聖なる柱状彫刻）は入れ替えにも効く。入れ替えは同時に起きる1つの動きなので、
        // どちらかが下限を割るなら**入れ替え自体を行わない**（片側だけ動かすとコアが増減してしまう）
        const gate = (t: CardInstance, before: number, after: number): boolean =>
            after >= before || coreRemovalAllowed(state, { ownerPid: opp, target: t, amount: before - after, cause: "effect", actorPid: owner, sourceType: srcType, ...extra }) >= before - after
        if (fullStop(a) || fullStop(b) || !gate(a, beforeA, beforeB) || !gate(b, beforeB, beforeA)) {
            log(state, `${sourceName}：コアを取り除けないか下限を下回るため入れ替えられなかった。`)
            return
        }
        a.cores = beforeB
        b.cores = beforeA
        if (soulOnA && !soulOnB) {
            delete a.soulCoreOn
            delete a.soulCorePlacedSeq
            b.soulCoreOn = true
            stampSoulCorePlaced(b)
            oppPlayer.soulCore = { zone: "instance", instanceId: b.instanceId }
        } else if (soulOnB && !soulOnA) {
            delete b.soulCoreOn
            delete b.soulCorePlacedSeq
            a.soulCoreOn = true
            stampSoulCorePlaced(a)
            oppPlayer.soulCore = { zone: "instance", instanceId: a.instanceId }
        }
        log(
            state,
            `${sourceName}：${getCard(a.cardId).name}（${beforeA}個→${beforeB}個）と${getCard(b.cardId).name}（${beforeB}個→${beforeA}個）のコアを入れ替えた。`,
        )
        // 相手の効果でコアが置かれた側（増えた側・ソウルコアが移った側）に履歴を残す
        if (beforeB > beforeA || (soulOnB && !soulOnA)) recordCorePlaced(state, a, false)
        if (beforeA > beforeB || (soulOnA && !soulOnB)) recordCorePlaced(state, b, false)
        // コアが減った側は「効果でコアを取り除かれた」扱いの誘発と、維持コア割れの消滅を処理する
        for (const [inst, before] of [
            [a, beforeA],
            [b, beforeB],
        ] as const) {
            if (inst.cores >= before) continue
            checkExhaustOnCoreChange(state, opp, inst, { viaEffect: true, isRemoval: true })
            if (wouldDeplete(state, opp, inst)) {
                destroySpirit(state, opp, inst.instanceId, "deplete")
            }
            notifySpiritCoresRemovedByOpponent(state, opp, 1)
        }
    }
    // 効果文は「相手のスピリット(/アルティメット)2体を**指定する**」なので、2体とも持ち主が選ぶ（2026-08-24）。
    // choosing が付いているときだけ targetInstanceId を選択結果として読む
    // （素の targetInstanceId は誘発が渡すイベント対象。part230 の refresh で踏んだのと同じ罠）
    if (action.choosing && targetInstanceId !== undefined) {
        const picked = candidates.find((s) => s.instanceId === targetInstanceId)
        if (!picked) {
            log(state, `${sourceName}：指定された${what}がいなかった。`)
            return
        }
        if (action.firstChosen === undefined) {
            // 1体目が決まった。残りから2体目を選ばせる
            const rest = candidates.filter((s) => s.instanceId !== picked.instanceId)
            if (
                tryInteractiveTargetChoice(
                    state,
                    owner,
                    self,
                    `${sourceName}：コアを入れ替える2体目を選んでください`,
                    rest,
                    { ...action, firstChosen: picked.instanceId },
                    null,
                )
            ) {
                return
            }
            // 残りが1体だけなら聞かずに確定する
            const only = rest[0]
            if (only) swap(picked, only)
            return
        }
        const first = candidates.find((s) => s.instanceId === action.firstChosen)
        if (!first) {
            log(state, `${sourceName}：指定された${what}がいなかった。`)
            return
        }
        swap(first, picked)
        return
    }
    if (
        tryInteractiveTargetChoice(
            state,
            owner,
            self,
            `${sourceName}：コアを入れ替える1体目を選んでください`,
            candidates,
            { ...action, choosing: true },
            null,
        )
    ) {
        return
    }
    // 非対話（テスト・自動解決）は従来どおり実効BP上位2体
    const sorted = [...candidates].sort((x, y) => effectiveBp(state, opp, y) - effectiveBp(state, opp, x))
    const a = sorted[0]
    const b = sorted[1]
    if (!a || !b) return
    swap(a, b)
}

// バブリーコンフューズ：直前の designate で指定した相手のスピリット／アルティメット2体のコアを、合計を変えずに置き換える。
// A（1体目）の新しい数を選ぶ（1..合計-1。同数可。Q25360）。非対話の既定は入れ替え（A が B の数を取る）。
// 減る側は coreRemovalAllowed で通し、足りなければ置き換え自体をしない（swapOpponentCores と同じ）。
// 維持コアを下回った側は消滅する（アルティメットは Lv の最低コア数を下回っても消滅。B6）
const redistributeCoresHandler: ActionHandler<"redistributeCores"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, chosenOption } = ctx
    const targets = lastTargetsOf(state)
        .map((id) => findSpiritAny(state, id))
        .filter((found): found is { pid: PlayerId; inst: CardInstance } => found !== null && found.pid === opp)
    if (targets.length < 2) {
        log(state, `${sourceName}：指定したスピリット／アルティメットが2体未満で置き換えられなかった。`)
        return
    }
    const a = targets[0]?.inst
    const b = targets[1]?.inst
    if (!a || !b) return
    const total = a.cores + b.cores
    if (total < 2) {
        log(state, `${sourceName}：コアの合計が1個以下で置き換えられなかった。`)
        return
    }
    const apply = (countA: number): void => {
        const beforeA = a.cores
        const beforeB = b.cores
        const afterA = countA
        const afterB = total - countA
        if (afterA === beforeA) {
            log(state, `${sourceName}：${getCard(a.cardId).name}と${getCard(b.cardId).name}のコアは変わらなかった。`)
            return
        }
        // コア下限（BS08聖なる柱状彫刻）は置き換えにも効く。減る側が下限を割るなら置き換え自体を行わない
        const gate = (t: CardInstance, before: number, after: number): boolean =>
            after >= before || coreRemovalAllowed(state, { ownerPid: opp, target: t, amount: before - after, cause: "effect", actorPid: owner, sourceType: srcType }) >= before - after
        if (!gate(a, beforeA, afterA) || !gate(b, beforeB, afterB)) {
            log(state, `${sourceName}：コアを取り除けないか下限を下回るため置き換えられなかった。`)
            return
        }
        a.cores = afterA
        b.cores = afterB
        log(
            state,
            `${sourceName}：${getCard(a.cardId).name}（${beforeA}個→${afterA}個）と${getCard(b.cardId).name}（${beforeB}個→${afterB}個）のコアを置き換えた。`,
        )
        // コアが減った側は「効果でコアを取り除かれた」扱いの誘発と、維持コア割れの消滅を処理する
        for (const [inst, before] of [
            [a, beforeA],
            [b, beforeB],
        ] as const) {
            if (inst.cores >= before) continue
            checkExhaustOnCoreChange(state, opp, inst, { viaEffect: true, isRemoval: true })
            if (wouldDeplete(state, opp, inst)) {
                destroySpirit(state, opp, inst.instanceId, "deplete")
            }
            notifySpiritCoresRemovedByOpponent(state, opp, 1)
        }
    }
    // 選択の再入：選ばれた「N個」から A の数を引く
    if (action.choosing && chosenOption !== undefined) {
        const countA = Number.parseInt(chosenOption, 10)
        if (Number.isNaN(countA) || countA < 1 || countA >= total) {
            log(state, `${sourceName}：置き換えるコア数が選ばれなかった。`)
            return
        }
        apply(countA)
        return
    }
    if (!state.interactiveTargets) {
        // 非対話（テスト・自動解決）は入れ替え（A が B の数を取る）
        apply(b.cores)
        return
    }
    requestChoice(
        state,
        owner,
        `${sourceName}：${getCard(a.cardId).name}のコアを何個にしますか`,
        [],
        false,
        { ...action, choosing: true },
        self,
        "option",
        Array.from({ length: total - 1 }, (_, i) => `${i + 1}個`),
    )
}

// C16B-14（CB16-068）：発生源（ネクサス等）上のコアすべてを filter 一致の自分のスピリットへ好きなように配分し、
// 1個以上コアを置いたスピリットすべてへ期間つき効果（unblockable 等）を付与する（Q23881：後に系統を失っても有効）
const distributeSelfCoresHandler: ActionHandler<"distributeSelfCores"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (!self) return
    const player = state.players[owner]
    const candidates = targetableSpirits(
        state,
        owner,
        (s) => s.instanceId !== self.instanceId && !coreIntakeRefused(s, self.instanceId) && matchesTarget(state, owner, s, action.filter, self.instanceId),
        { kinds: ["spirit"] },
    )
    const distributed = [...(action.distributedIds ?? [])]
    const finishGrant = (): void => {
        if (!action.grantToRecipients || distributed.length === 0) return
        const uniqueIds = [...new Set(distributed)]
        for (const id of uniqueIds) {
            recordTimed(state, {
                content: action.grantToRecipients.content,
                target: { kind: "instance", instanceId: id },
                until: action.grantToRecipients.duration,
                ownerPid: owner,
                sourceCardId: self.cardId,
                sourceInstanceId: self.instanceId,
            })
        }
    }
    const moveOneCore = (dest: CardInstance): void => {
        const moveSoul = soulCoreOnInstance(player, self.instanceId) && normalCoresOn(player, self) <= 0
        self.cores -= 1
        dest.cores += 1
        if (moveSoul) {
            moveSoulCore(player, { zone: "instance", instanceId: dest.instanceId })
            stampSoulCorePlaced(dest)
        }
        recordCorePlaced(state, dest, true)
        if (!distributed.includes(dest.instanceId)) distributed.push(dest.instanceId)
    }
    if (targetInstanceId !== undefined) {
        const dest = candidates.find((s) => s.instanceId === targetInstanceId)
        if (dest && self.cores > 0) {
            moveOneCore(dest)
            log(state, `${sourceName}：コア1個を${getCard(dest.cardId).name}に置いた。`)
        }
    }
    if (self.cores <= 0) {
        finishGrant()
        return
    }
    if (candidates.length === 0) {
        log(state, `${sourceName}：コアを置ける対象のスピリットがいなかった。`)
        finishGrant()
        return
    }
    if (!state.interactiveTargets || candidates.length === 1) {
        const dest = candidates[0]!
        const moved = self.cores
        while (self.cores > 0) moveOneCore(dest)
        log(state, `${sourceName}：コア${moved}個を${getCard(dest.cardId).name}に置いた。`)
        finishGrant()
        return
    }
    requestChoice(
        state,
        owner,
        `${sourceName}：コアを置くスピリットを選んでください（残り${self.cores}個）`,
        candidates.map((s) => s.instanceId),
        false,
        { ...action, distributedIds: distributed },
        self,
        "target",
    )
}

const handlers = {
    moveCoresLeavingOne: moveCoresLeavingOneHandler,
    distributeSelfCores: distributeSelfCoresHandler,
    swapOpponentCores: swapOpponentCoresHandler,
    redistributeCores: redistributeCoresHandler,
    coreDrainAllOthers: coreDrainAllOthersHandler,
    linkNexusCoresChoice: linkNexusCoresChoiceHandler,
} satisfies Partial<ActionRegistry>

export default handlers
