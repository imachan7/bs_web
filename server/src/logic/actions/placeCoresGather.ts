// placeCores のうち、取り元が複数（配列）・自分のスピリット／ライフ・行き先が発生源自身・個数が「好きなだけ」のもの。
// どこから何個取るかは持ち主が選ぶ（取り元1つ＋個数ごとに中断して再入する。gathered／gatherNeed／gatherPick が持ち回る内部状態）
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import type { ActionCtx } from "./types"
import type { CardInstance, PlaceCoresGatherAction } from "../../type"
import { findBattler, findNexus, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { fireFieldEventTriggers, placeCoresOnSpirit, requestChoice } from "../EffectModules"
import { moveSoulCore, normalCoresOn, normalReserveOf, normalTrashOf, soulCoreInTrash, soulCoreOnInstance, stampSoulCorePlaced } from "../soulCore"
import { fireSoulCorePlaced } from "../soulCorePlaced"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { checkNexusDeplete, destroySpirit, takeCoresFromSpirit } from "../removal"
import { matchesTarget } from "../../../../shared/rules"
import { coreRemovalAllowed } from "../../../../shared/rules/coreGate"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { needsLifeSoulChoice, normalLifeOf, takeLifeCores } from "../lifeCores"
import { soulCoreFromTrashBlocked, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { minLevelCores, battlers } from "../../../../shared/rules"
import { lastTargetsOf, recordPlacedCores } from "../record"
import { coreGainAllowance, lifeNonSoulCoreBlockedByEffect, takeCoreGainAllowance } from "../coreGainCap"
import { makeResumeLifeGainAction, tryReplaceOwnLifeGain } from "../replaceOwnLifeGain"

type WidePlaceCores = PlaceCoresGatherAction
type Single = Exclude<WidePlaceCores["from"], unknown[]>

interface Src {
    key: string
    label: string
    cap: number
    inst?: CardInstance
    isSoulCore?: true
    // 取っても消滅しない余裕（自動選択の優先順位用）
    spare: number
}

// to:"selfOrOwnNexus" の置き先候補（このスピリット／自分の通常ネクサス。創界神・創界石は除外：Q1380）
function selfOrOwnNexusDests(ctx: ActionCtx): CardInstance[] {
    const player = ctx.state.players[ctx.owner]
    const out: CardInstance[] = []
    if (ctx.self && battlers(player).includes(ctx.self)) out.push(ctx.self)
    for (const n of player.field.nexuses) {
        if (!out.includes(n)) out.push(n)
    }
    return out
}

function resolveDestInstance(ctx: ActionCtx, action: WidePlaceCores): CardInstance | null {
    const player = ctx.state.players[ctx.owner]
    if (action.to === "selfOrOwnNexus") {
        if (action.destInstanceId !== undefined) {
            return selfOrOwnNexusDests(ctx).find((d) => d.instanceId === action.destInstanceId) ?? null
        }
        return selfOrOwnNexusDests(ctx)[0] ?? null
    }
    if (action.to === "self") {
        return ctx.self && [...battlers(player), ...nexusInstances(player)].includes(ctx.self) ? ctx.self : null
    }
    return null
}

const fromsOf = (a: WidePlaceCores): Single[] => (Array.isArray(a.from) ? a.from : [a.from])

// destSelf：行き先が発生源自身のとき、自分から自分へは動かさない
function sourcesOf(ctx: ActionCtx, action: WidePlaceCores): Src[] {
    const { state, owner, self } = ctx
    const player = state.players[owner]
    const destSelf = action.to === "self" || action.to === "selfOrOwnNexus" ? resolveDestInstance(ctx, action) : null
    // 行き先がスピリット/ネクサスのとき filter は置き先の絞り込み（placeCores.ts の通常経路）。
    // それ以外（to:"life" 等）では取り元の絞り込みとして使う（BS24-064「自分のアルティメットのコア1個を自分のライフに」）
    const srcFilter =
        action.filter !== undefined && action.to !== "spirit" && action.to !== "nexus" ? normalizeFilter(ctx, action) : undefined
    const out: Src[] = []
    const addInst = (inst: CardInstance, label: string): void => {
        if (inst === destSelf || out.some((s) => s.key === inst.instanceId)) return
        if (srcFilter !== undefined && srcFilter !== SELF_REQUIRED && !matchesTarget(state, owner, inst, srcFilter, self?.instanceId)) return
        const isBattler = battlers(player).includes(inst)
        const cap = isBattler
            ? coreRemovalAllowed(state, {
                  ownerPid: owner,
                  target: inst,
                  amount: inst.cores,
                  cause: "effect",
                  actorPid: owner,
                  sourceType: ctx.srcType,
                  soulMode: "normalOnly",
              })
            : normalCoresOn(player, inst)
        if (cap > 0) out.push({ key: inst.instanceId, label, cap, inst, spare: isBattler ? Math.max(0, inst.cores - minLevelCores(getCard(inst.cardId))) : cap })
    }
    const addInstWithSoul = (inst: CardInstance, label: string): void => {
        if (inst === destSelf) return
        addInst(inst, label)
        if (action.excludeSoulCore !== true && soulCoreOnInstance(player, inst.instanceId)) {
            const isBattler = battlers(player).includes(inst)
            const soulCap = isBattler
                ? coreRemovalAllowed(state, {
                      ownerPid: owner,
                      target: inst,
                      amount: 1,
                      cause: "effect",
                      actorPid: owner,
                      sourceType: ctx.srcType,
                      soulMode: "soulOnly",
                  })
                : 1
            if (soulCap >= 1) {
                const spare = isBattler ? Math.max(0, inst.cores - minLevelCores(getCard(inst.cardId))) : 1
                out.push({ key: `${inst.instanceId}:soul`, label: `${label}（ソウルコア）`, cap: 1, inst, isSoulCore: true, spare })
            }
        }
    }
    for (const f of fromsOf(action)) {
        if (f === "reserve" && normalReserveOf(player) > 0) out.push({ key: "reserve", label: "リザーブ", cap: normalReserveOf(player), spare: Infinity })
        else if (f === "trash") {
            const toZone = action.to === "life" ? "life" : action.to === "reserve" ? "reserve" : action.to === "trash" ? "trash" : "field"
            const trashSoulBlocked = (toZone === "reserve" || toZone === "field") && soulCoreFromTrashBlocked(state, owner, toZone)
            const rawCap = action.count === "all" && action.to !== "life" && action.to !== "trash" && !trashSoulBlocked ? player.trashCores : normalTrashOf(player)
            const cap = Math.min(rawCap, coreGainAllowance(state, owner, ctx.srcType, "trash", toZone, ctx.srcColors))
            if (cap > 0) out.push({ key: "trash", label: "トラッシュ", cap, spare: Infinity })
        }
        else if (f === "life" && player.life > 0 && canPayLife(state, lifeCostQuery(owner, 1, self))) out.push({ key: "life", label: "ライフ", cap: action.to === "trash" && soulCoreToTrashBlocked(state, owner) ? normalLifeOf(state, owner) : player.life, spare: 0 })
        else if (f === "self" && self) addInst(self, `${getCard(self.cardId).name}`)
        else if (f === "ownSpirits") for (const s of player.field.spirits) addInst(s, getCard(s.cardId).name)
        else if (f === "field") for (const i of [...player.field.nexuses, ...(action.excludeUltimate ? player.field.spirits : battlers(player))]) addInst(i, getCard(i.cardId).name)
        else if (f === "ownField") for (const i of [...player.field.nexuses, ...(action.excludeUltimate ? player.field.spirits : battlers(player))]) addInstWithSoul(i, getCard(i.cardId).name)
    }
    // 同名が並ぶと選べないので番号を振る（並びは毎回同じ順なので、答えの文字列から引き直せる）
    const seen = new Map<string, number>()
    for (const s of out) {
        const n = (seen.get(s.label) ?? 0) + 1
        seen.set(s.label, n)
        if (out.filter((o) => o.label === s.label).length > 1) s.label = `${s.label}（${n}）`
    }
    for (const s of out) s.label = `${s.label}：コア${s.cap}個`
    return out
}

function take(ctx: ActionCtx, action: WidePlaceCores, src: Src, n: number, soulFromLife = false): number {
    const { state, owner } = ctx
    const player = state.players[owner]
    if (n <= 0) return 0
    if (src.key === "reserve") {
        const t = Math.min(n, normalReserveOf(player))
        player.reserve -= t
        return t
    }
    if (src.key === "trash") {
        const toZone = action.to === "life" ? "life" : action.to === "reserve" ? "reserve" : action.to === "trash" ? "trash" : "field"
        const trashSoulBlocked = (toZone === "reserve" || toZone === "field") && soulCoreFromTrashBlocked(state, owner, toZone)
        const avail = action.count === "all" && action.to !== "life" && action.to !== "trash" && !trashSoulBlocked ? player.trashCores : normalTrashOf(player)
        const t = takeCoreGainAllowance(state, owner, ctx.srcType, "trash", toZone, Math.min(n, avail), ctx.srcColors)
        player.trashCores -= t
        return t
    }
    if (src.key === "life") {
        const want = Math.min(n, action.to === "trash" && soulCoreToTrashBlocked(state, owner) ? normalLifeOf(state, owner) : player.life)
        // 払えばライフが0になる分は、床の効果があれば払えない（COST_MODEL §9）
        if (want <= 0 || !canPayLife(state, lifeCostQuery(owner, want, ctx.self))) return 0
        // ライフからライフへはデータに無い組み合わせなので触らない（#1498）。行き先は gatherPayable で self/reserve/trash/life に限られる
        let t = want
        if (action.to === "life") player.life -= want
        else if (action.to === "self") t = takeLifeCores(state, owner, want, "instance", { soulFromLife, toInstanceId: ctx.self!.instanceId }).taken
        else t = takeLifeCores(state, owner, want, action.to === "trash" ? "trash" : "reserve", { soulFromLife }).taken
        if (t <= 0) return 0
        recordLifeLoss(state, owner, t, ctx.self, "cost")
        settleLifeZero(state, owner)
        return t
    }
    const inst = src.inst
    if (!inst) return 0
    if (src.isSoulCore === true) {
        const destInst = resolveDestInstance(ctx, action)
        if (!destInst || !soulCoreOnInstance(player, inst.instanceId)) return 0
        const wasBattler = battlers(player).includes(inst)
        moveSoulCore(player, { zone: "instance", instanceId: destInst.instanceId })
        stampSoulCorePlaced(destInst)
        const soulCause = { by: "effect" as const, effectPid: owner, ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}), ...(ctx.self ? { effectInstanceId: ctx.self.instanceId } : {}) }
        fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: destInst.instanceId }, soulCause)
        if (wasBattler && inst.cores <= 0) {
            destroySpirit(state, owner, inst.instanceId, "deplete", { sourcePid: owner, ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}) })
        } else if (!wasBattler) {
            checkNexusDeplete(state, owner, inst, owner)
        }
        return 1
    }
    if (battlers(player).includes(inst)) return takeCoresFromSpirit(state, owner, inst, n, { kind: "ownMove", actorPid: owner })
    const t = Math.min(n, normalCoresOn(player, inst))
    inst.cores -= t
    checkNexusDeplete(state, owner, inst, owner)
    return t
}

// 非対話の自動選択：消滅しない取り方（スピリットの余裕）→リザーブ→その他→ライフ→消滅する取り方
function autoPick(srcs: Src[], left: number): { src: Src; n: number } {
    const rank = (s: Src): number => (s.key === "life" ? 3 : s.key === "reserve" ? 1 : s.inst && s.spare > 0 ? 0 : s.inst ? 4 : 2)
    const best = [...srcs].sort((a, b) => rank(a) - rank(b) || b.spare - a.spare)[0]!
    const n = best.inst && best.spare > 0 ? Math.min(left, best.spare) : Math.min(left, best.cap)
    return { src: best, n }
}

function destCurrent(ctx: ActionCtx, action: WidePlaceCores): number {
    const player = ctx.state.players[ctx.owner]
    if (action.to === "life") return player.life
    if (action.to === "reserve") return player.reserve
    if (action.to === "trash") return player.trashCores
    return resolveDestInstance(ctx, action)?.cores ?? 0
}

// pay の成立判定からも使う。行き先が成立し、取り元に count 個以上あるか（好きなだけ／fillTo は成立）
export function gatherPayable(ctx: ActionCtx, action: WidePlaceCores): boolean {
    const { state, owner, self } = ctx
    if (action.to === "self") {
        const p = state.players[owner]
        if (!self || ![...battlers(p), ...nexusInstances(p)].includes(self)) return false
    } else if (action.to === "selfOrOwnNexus") {
        if (selfOrOwnNexusDests(ctx).length === 0) return false
    } else if (action.to !== "life" && action.to !== "reserve" && action.to !== "trash") return false
    if (action.to === "life" && lifeNonSoulCoreBlockedByEffect(state, owner) !== null) return false
    if (typeof action.count !== "number") return true
    return sourcesOf(ctx, action).reduce((sum, s) => sum + s.cap, 0) >= action.count
}

export function placeCoresGather(inCtx: ActionCtx, action: WidePlaceCores): void {
    const resolvedSelf =
        inCtx.self ??
        (action.to === "self"
            ? (findBattler(inCtx.state.players[inCtx.owner], lastTargetsOf(inCtx.state)[0] ?? "") ??
               findNexus(inCtx.state.players[inCtx.owner], lastTargetsOf(inCtx.state)[0] ?? "") ??
               null)
            : null)
    const ctx = resolvedSelf === inCtx.self ? inCtx : { ...inCtx, self: resolvedSelf }
    const { state, owner, self, sourceName } = ctx
    let chosenOption = ctx.chosenOption
    const player = state.players[owner]
    if (!gatherPayable(ctx, { ...action, count: action.count === "all" || action.count === "any" ? action.count : 0 })) {
        log(state, `${sourceName}：コアを置けなかった。`)
        state.effectFizzled = true
        recordPlacedCores(state, 0)
        return
    }
    if (action.to === "selfOrOwnNexus" && action.destInstanceId === undefined) {
        const dests = selfOrOwnNexusDests(ctx).filter((d) => action.destDone?.includes(d.instanceId) !== true)
        if (dests.length === 1 || !state.interactiveTargets) {
            action = { ...action, destInstanceId: dests[0]!.instanceId }
        } else {
            const labels = dests.map((d, i) => `${getCard(d.cardId).name}${dests.filter((x) => getCard(x.cardId).name === getCard(d.cardId).name).length > 1 ? `（${i + 1}）` : ""}`)
            if (chosenOption !== undefined) {
                if (chosenOption === "やめる") {
                    recordPlacedCores(state, action.accumulatePlaced ?? 0)
                    return
                }
                const idx = labels.indexOf(chosenOption)
                if (idx === -1) return
                action = { ...action, destInstanceId: dests[idx]!.instanceId }
                chosenOption = undefined
            } else {
                const optionalDest = action.count === "any" || action.upTo === true
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コアを置く先を選んでください`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    [...labels, ...(optionalDest ? ["やめる"] : [])],
                    undefined,
                    undefined,
                    { optionCards: [...dests.map((d) => ({ cardId: d.cardId, zone: "field" as const })), ...(optionalDest ? [null] : [])] },
                )
                return
            }
        }
    }
    const total = (): number => sourcesOf(ctx, action).reduce((sum, s) => sum + s.cap, 0)
    // upTo:true＝「置くことができる」（0個でもよい）。count:"any" は「好きなだけ」
    const optional = action.count === "any" || action.upTo === true
    let gathered = action.gathered ?? 0
    let soulMovedCount = action.soulMovedCount ?? 0
    // ライフを取った事実の誘発（バーストの発動確認を含む）は、コアを置き終えてから1回だけ出す。取った直後に出すと、
    // 発動確認の中断中に置き先のコアが増える（中断後は盤面を動かさない規則）。選択待ちをまたぐので再開用のアクションに持たせる
    const lifeAtEntry = player.life
    const lifeTaken = (): boolean => action.lifeTaken === true || player.life < lifeAtEntry
    // 減ったライフの数（ownLifeLost の lifeReduced。BS31-089-1）。選択待ちをまたぐので action に持ち回る
    const lifeTakenCount = (): number => (action.lifeTakenCount ?? 0) + Math.max(0, lifeAtEntry - player.life)
    let need = action.gatherNeed
    if (need === undefined) {
        const cap = total()
        const fill = action.fillTo !== undefined ? action.fillTo - destCurrent(ctx, action) : Infinity
        const base = typeof action.count === "number" ? action.count : Infinity
        need = Math.min(base, fill, cap)
        if (!Number.isFinite(need) || need <= 0) {
            log(state, `${sourceName}：${action.fillTo !== undefined && fill <= 0 ? `すでに${action.fillTo}以上のため、` : ""}コアは置かれなかった。`)
            recordPlacedCores(state, action.accumulatePlaced ?? 0)
            return
        }
    }
    if (action.to === "life" && action.gathered === undefined && action.gatherPick === undefined) {
        const rep = tryReplaceOwnLifeGain(state, owner, {
            source: { actorPid: owner, inst: self, srcType: ctx.srcType },
            declinedIds: action.lifeGainReplaceDeclinedIds,
            makeDeclineAction: (nextDeclinedIds) =>
                makeResumeLifeGainAction(owner, owner, self, ctx.sourceCardId, ctx.srcType, {
                    ...action,
                    lifeGainReplaceDeclinedIds: nextDeclinedIds,
                }),
            runReplacement: (repAction, repSource) => {
                const repCard = getCard(repSource.cardId)
                ctx.resolve(repAction, { self: repSource, sourceCardId: repSource.cardId, sourceColors: [...repCard.colors], sourceType: repCard.type })
            },
        })
        if (rep !== "notReplaced") return
    }
    const { gatherPick: _drop, gatherLifeCount: _dropLife, soulChoiceTarget: _dropSoul, ...base } = action
    const next = (patch: Partial<WidePlaceCores> = {}): WidePlaceCores => ({ ...base, gathered, ...(soulMovedCount > 0 ? { soulMovedCount } : {}), gatherNeed: need, ...(lifeTaken() ? { lifeTaken: true as const, lifeTakenCount: lifeTakenCount() } : {}), ...patch })
    const pick = action.gatherPick
    // ライフから取る直前に[ソウルコア]を含めるか聞く。聞いたら true を返し、呼び出し側はただちに抜ける
    const takeOrAskLife = (src: Src, want: number): "asked" | number => {
        if (src.key === "life" && action.to !== "life") {
            const dest = action.to === "self" ? "instance" : action.to === "trash" ? "trash" : "reserve"
            if (!(action.to === "trash" && soulCoreToTrashBlocked(state, owner)) && needsLifeSoulChoice(state, owner, want, dest)) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
                    [],
                    false,
                    next({ gatherPick: "life", gatherLifeCount: want, soulChoiceTarget: "life" }),
                    self,
                    "option",
                    ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                )
                return "asked"
            }
        }
        return take(ctx, action, src, want)
    }

    // 直前の問いへの答え（ステッパーの「やめる」は optional のスキップ＝chosenOption なしで戻ってくる）
    if (chosenOption === undefined && pick !== undefined) return finish(ctx, { ...action, ...(soulMovedCount > 0 ? { soulMovedCount } : {}) }, gathered, lifeTakenCount())
    if (action.soulChoiceTarget === "life" && action.gatherLifeCount !== undefined && chosenOption !== undefined) {
        const src = sourcesOf(ctx, action).find((s) => s.key === "life")
        if (src) gathered += take(ctx, action, src, action.gatherLifeCount, chosenOption.includes("[ソウルコア]を含める"))
        if (optional && sourcesOf(ctx, action).length <= 1) return finish(ctx, { ...action, ...(soulMovedCount > 0 ? { soulMovedCount } : {}) }, gathered, lifeTakenCount())
    } else if (chosenOption !== undefined) {
        if (chosenOption === "やめる") return finish(ctx, { ...action, ...(soulMovedCount > 0 ? { soulMovedCount } : {}) }, gathered, lifeTakenCount())
        if (pick !== undefined) {
            const src = sourcesOf(ctx, action).find((s) => s.key === pick)
            if (src) {
                const res = takeOrAskLife(src, Math.min(Math.max(0, Number(chosenOption) || 0), src.cap, need - gathered))
                if (res === "asked") return
                gathered += res
                if (src.isSoulCore === true && res > 0) soulMovedCount += res
            }
            // 取り元が1つで「好きなだけ」なら、選んだ個数で終える（続けるかを聞き直さない）
            if (optional && sourcesOf(ctx, action).length <= 1) return finish(ctx, { ...action, ...(soulMovedCount > 0 ? { soulMovedCount } : {}) }, gathered, lifeTakenCount())
        } else {
            const src = sourcesOf(ctx, action).find((s) => s.label === chosenOption)
            if (src) {
                const max = Math.min(src.cap, need - gathered)
                if (max > 1) {
                    requestChoice(state, owner, `${sourceName}：${src.label.split("：")[0]}から置くコアの数を選んでください（最大${max}個）`, [], false, next({ gatherPick: src.key }), self, "option", Array.from({ length: max }, (_, i) => String(i + 1)), undefined, true)
                    return
                }
                const res = takeOrAskLife(src, max)
                if (res === "asked") return
                gathered += res
                if (src.isSoulCore === true && res > 0) soulMovedCount += res
            }
        }
    }

    while (gathered < need && !state.winner) {
        const srcs = sourcesOf(ctx, action)
        if (srcs.length === 0) break
        if (!state.interactiveTargets || action.count === "all" || (srcs.length === 1 && !optional && Math.min(srcs[0]!.cap, need - gathered) <= 1)) {
            // 「好きなだけ」の自動選択は、消滅する取り方・ライフには手を付けない（置きすぎて自壊させない）
            const usable = optional ? srcs.filter((x) => x.key !== "life" && (!x.inst || x.spare > 0)) : srcs
            if (usable.length === 0) break
            const { src, n } = autoPick(usable, need - gathered)
            const res = takeOrAskLife(src, n)
            if (res === "asked") return
            if (res <= 0) break
            gathered += res
            if (src.isSoulCore === true) soulMovedCount += res
            continue
        }
        // 取り元が1つだけなら、聞くのは個数だけ（「好きなだけ」の「やめる」はステッパーに混ぜずスキップボタンへ出す）
        if (srcs.length === 1) {
            const src = srcs[0]!
            const counts = Array.from({ length: Math.min(src.cap, need - gathered) }, (_, i) => String(i + 1))
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${src.label.split("：")[0]}から置くコアの数を選んでください（最大${Math.min(src.cap, need - gathered)}個）`,
                candidates: [],
                options: counts,
                optional,
                stepper: true,
                ...(optional ? { resolveOnSkip: true as const, skipLabel: "やめる" } : {}),
                action: next({ gatherPick: src.key }),
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        requestChoice(state, owner, `${sourceName}：コアを取る場所を選んでください（あと${need - gathered}個${optional ? "まで" : ""}）`, [], false, next(), self, "option", [...srcs.map((s) => s.label), ...(optional ? ["やめる"] : [])], undefined, undefined, {
            optionCards: [...srcs.map((s) => (s.inst ? { cardId: s.inst.cardId, zone: "field" as const, note: `コア${s.cap}個` } : null)), ...(optional ? [null] : [])],
        })
        return
    }
    finish(ctx, { ...action, ...(soulMovedCount > 0 ? { soulMovedCount } : {}) }, gathered, lifeTakenCount())
}

// 「このスピリット/自分のネクサスに好きなだけ置く」は、置き先を1つに決めなくてよい（CONFIRMED_RULES：置く先の数が書かれていなければ分けて置ける）。
// 1か所に置き終えたら、まだ選んでいない置き先があるかぎり続けて聞く。同じ置き先は2度選べないので必ず終わる
function askNextDest(ctx: ActionCtx, action: WidePlaceCores, gathered: number): boolean {
    const { state, owner, self } = ctx
    if (action.to !== "selfOrOwnNexus" || action.count !== "any" || !state.interactiveTargets || gathered <= 0 || state.winner) return false
    const destDone = [...(action.destDone ?? []), ...(action.destInstanceId !== undefined ? [action.destInstanceId] : [])]
    const { destInstanceId: _dest, gathered: _gathered, gatherNeed: _need, gatherPick: _pick, soulMovedCount: _soul, ...rest } = action
    const nextAction: WidePlaceCores = { ...rest, destDone, accumulatePlaced: (action.accumulatePlaced ?? 0) + gathered }
    if (selfOrOwnNexusDests(ctx).every((d) => destDone.includes(d.instanceId))) return false
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: self?.instanceId ?? null, actorPid: owner, action: nextAction }])
        return true
    }
    placeCoresGather({ ...ctx, chosenOption: undefined }, nextAction)
    return true
}

function finish(ctx: ActionCtx, action: WidePlaceCores, gathered: number, lifeTakenCount: number): void {
    place(ctx, action, gathered)
    recordPlacedCores(ctx.state, gathered + (action.accumulatePlaced ?? 0))
    if (askNextDest(ctx, action, gathered)) return
    if (lifeTakenCount <= 0 || ctx.state.winner) return
    fireLifeLostTriggers(ctx.state, ctx.owner, { lifeReduced: lifeTakenCount, lifeLossCause: { pid: ctx.owner, kind: "effect", sourceType: ctx.srcType, sourceInst: ctx.self }, ...(action.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}) }, "ownFirst")
}

function place(ctx: ActionCtx, action: WidePlaceCores, gathered: number): void {
    const { state, owner, self, sourceName } = ctx
    const player = state.players[owner]
    if (gathered <= 0) {
        log(state, `${sourceName}：コアを置かなかった。`)
        return
    }
    const trashSoulDest = action.to === "reserve" ? "reserve" : action.to !== "life" && action.to !== "trash" ? "field" : null
    const moveTrashSoulCore = action.count === "all" && fromsOf(action).includes("trash") && trashSoulDest !== null && !soulCoreFromTrashBlocked(state, owner, trashSoulDest) && soulCoreInTrash(player)
    const soulCause = { by: "effect" as const, effectPid: owner, ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}), ...(self ? { effectInstanceId: self.instanceId } : {}) }
    if (action.to === "life") player.life += gathered
    else if (action.to === "reserve") {
        player.reserve += gathered
        if (moveTrashSoulCore) {
            player.soulCore = { zone: "reserve" }
            fireSoulCorePlaced(state, owner, { zone: "reserve" }, soulCause)
        }
    } else if (action.to === "trash") player.trashCores += gathered
    else {
        const destInst = resolveDestInstance(ctx, action)
        const normalToPlace = Math.max(0, gathered - (action.soulMovedCount ?? 0))
        if (destInst) {
            if (normalToPlace > 0) {
                placeCoresOnSpirit(state, destInst, normalToPlace, owner, { from: "other", srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes })
            }
            if (moveTrashSoulCore) {
                player.soulCore = { zone: "instance", instanceId: destInst.instanceId }
                destInst.soulCoreOn = true
                stampSoulCorePlaced(destInst)
                fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: destInst.instanceId }, soulCause)
            }
        } else {
            // 取っている間に行き先が場を離れていた。コアは失わずリザーブへ
            if (normalToPlace > 0) player.reserve += normalToPlace
            if (moveTrashSoulCore) {
                player.soulCore = { zone: "reserve" }
                fireSoulCorePlaced(state, owner, { zone: "reserve" }, soulCause)
            }
            log(state, `${sourceName}：置き先が場にいないため、コア${normalToPlace}個はリザーブに置いた。`)
            return
        }
    }
    const destInstForLog = resolveDestInstance(ctx, action)
    const where = (action.to === "self" || action.to === "selfOrOwnNexus") && destInstForLog ? `${getCard(destInstForLog.cardId).name}に` : { life: "自分のライフに", reserve: "自分のリザーブに", trash: "自分のトラッシュに" }[action.to as "life" | "reserve" | "trash"]
    log(state, `${sourceName}：コア${gathered}個を${where}置いた。`)
}

