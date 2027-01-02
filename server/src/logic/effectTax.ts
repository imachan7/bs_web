// 概念: 効果税（「〜しなければ、その効果を発揮できない」）。マジックの使用・バーストの発動は成立し、
// 効果の解決の直前だけに関門を置く。払う・払わないを選ぶのは課された側（使用者・発動者）
import { instIsKourin } from "../../../shared/rules/kourin"
import { reservePayableToTrash } from "../../../shared/rules/soulCoreTrashBlock"
import { costPayPlan } from "../../../shared/rules/coreGate"
import { entryActive } from "../../../shared/rules/effectStop"
import { FROM_HAND, handCardUseTax, zoneSpiritEffectTaxFor, type HandCardTaxUsage, type UseFrom } from "../../../shared/rules/handCardTax"
import { tegamotoImmuneFor } from "../../../shared/rules/tegamotoImmunity"
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, isAttacking, timedPlayerRules } from "../../../shared/rules"
import { checkAuraCondition } from "../../../shared/rules/bp"
import { handImmuneFor } from "../../../shared/rules/handImmunity"
import { hostsForWhileCombined } from "../../../shared/rules/imajin"
import type { CardType, Color, EffectAction, GameState, PaySource, PlayerId } from "../type"
import { currentLevel, findBattler, findNexus, getCard, log, opponentOf } from "./GameState"
import { canPayResolve } from "./actions/pay"
import { payAutoPlan } from "./payCost"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { normalCoresOn, normalReserveOf, payCoresToTrash, wouldDeplete } from "./soulCore"
import { moveSoulCoreWithTrigger } from "./soulCorePlaced"
import { checkExhaustOnCoreChange } from "./state/exhaust"
import { checkNexusDeplete, destroySpirit } from "./removal"
import { recordLifeLoss, settleLifeZero } from "./lifeGate"
import { takeLifeCores } from "./lifeCores"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"

type Tax = {
    cost: EffectAction
    source: string
    sourceColors?: Color[]
    sourceType?: CardType
    blocksUse?: true
    isCostPay?: true
}
type TaxOn = "magic" | "burst" | "deckMill" | "accel"
// from：マジック・【アクセル】を使うカードの場所。手札・手元（表向き・裏向き）以外（トラッシュ等）は undefined（今までどおり手札税は掛からない）
// flashTimingUse：フラッシュタイミングの通常使用である印（F54C-12：BS54-X07・Q8561。効果による使用やカウンターには付けない）
export type EffectTaxOpts = { from?: UseFrom | undefined; cardType?: CardType | undefined; flashTimingUse?: boolean | undefined }

function taxCosts(state: GameState, payer: PlayerId, on: TaxOn, opts?: EffectTaxOpts): Tax[] {
    const costs: Tax[] = []
    // G50-22（BS50-072）：スピリットカードのバースト／手札・手元の【アクセル】に対する2コスト支払い（プレイヤー対象・重複しない）
    if (opts?.cardType === "spirit" && (on === "burst" || (on === "accel" && opts.from !== undefined))) {
        const zoneTax = zoneSpiritEffectTaxFor(state, payer)
        if (zoneTax.cost > 0) {
            costs.push({
                cost: { type: "removeCores", side: "own", from: ["field", "reserve"], to: "trash", target: "spread", count: zoneTax.cost },
                source: zoneTax.sources[0] ?? "効果",
                ...(on === "accel" ? { blocksUse: true as const } : {}),
                isCostPay: true,
            })
        }
    }
    for (const r of timedPlayerRules(state, payer)) {
        if (r.type !== "effectTaxForPid") continue
        const matchesOn =
            r.on === on ||
            (r.on === "magicOrAccel" && (on === "magic" || on === "accel")) ||
            (r.on === "handOrTegamotoCard" && opts?.from !== undefined && opts.from.zone !== "trash" && (on === "magic" || on === "accel"))
        if (!matchesOn) continue
        // Q25624・Q17226：手札が相手の効果を受けない状態では、その手札のマジック/アクセルに期間税は掛からない
        if ((on === "magic" || on === "accel") && opts?.from?.zone === "hand" && handImmuneFor(state, payer, r.on === "handOrTegamotoCard" ? r.sourceType : "magic")) continue
        if (r.on === "handOrTegamotoCard" && opts?.from !== undefined && opts.from.zone !== "hand") {
            const faceDown = opts.from.zone === "tegamotoFaceDown"
            if (tegamotoImmuneFor(state, payer, opponentOf(payer), faceDown ? { kind: "card", faceDown: true } : { kind: "card", cardId: opts.from.cardId ?? "", faceDown: false })) continue
        }
        costs.push({ cost: r.cost, source: r.source ?? "効果", ...(r.blocksUse ? { blocksUse: true as const } : {}) })
    }
    const opp = opponentOf(payer)
    for (const source of effectSources(state, opp)) {
        const card = getCard(source.cardId)
        const level = currentLevel(source).level
        for (const e of card.effects) {
            if (e.kind !== "effectTax") continue
            if (e.flashTimingOnly === true && opts?.flashTimingUse !== true) continue
            const fromUse = opts?.from
            const matchesOn =
                e.on === on ||
                (e.on === "magicOrAccel" && (on === "magic" || on === "accel")) ||
                (e.on === "handCard" && fromUse !== undefined && (on === "magic" || on === "accel") && (fromUse.zone === "hand" || e.alsoTegamoto === true))
            if (!matchesOn || !entryActive(state, opp, source, e, level)) continue
            // 手元から使うときは、手札向けの税（handCard）も alsoTegamoto のものだけ・耐性は tegamotoImmuneFor で見る
            if (e.on === "handCard" && fromUse !== undefined && fromUse.zone !== "hand" && tegamotoImmuneFor(state, payer, opp, fromUse.zone === "tegamotoFaceDown" ? { kind: "card", faceDown: true } : { kind: "card", cardId: fromUse.cardId ?? "", faceDown: false })) continue
            if (e.phaseTurn) {
                if (state.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && opp !== state.turnPlayer) continue
                if (e.phaseTurn.turn === "opponent" && opp === state.turnPlayer) continue
            }
            if (e.heading === "attack") {
                const battleTargets = source.braveCombined === true
                    ? hostsForWhileCombined(state.players[opp], source, e.whileCombined)
                    : [source]
                if (!battleTargets.some((t) => isAttacking(state, t.instanceId))) continue
            }
            if (e.condition && !checkAuraCondition(state, opp, e.condition, source, card.type)) continue
            // Q5825：手札からマジックカード／【アクセル】を使用するとき、手札が相手の効果を受けないなら使用税は掛からない
            if ((on === "magic" || on === "accel") && opts?.from?.zone === "hand" && handImmuneFor(state, payer, card.type)) continue
            let taxCost = e.cost
            if (e.whileKourinCost !== undefined) {
                const hosts = source.braveCombined === true
                    ? hostsForWhileCombined(state.players[opp], source, e.whileCombined)
                    : [source]
                if (hosts.some(instIsKourin)) {
                    taxCost = e.whileKourinCost
                }
            }
            noteCoverage(e, "effectTax")
            costs.push({
                cost: taxCost,
                source: card.name,
                sourceColors: card.colors,
                sourceType: card.type,
                ...(e.blocksUse ? { blocksUse: true as const } : {}),
            })
        }
    }
    return costs
}

export const hasEffectTax = (state: GameState, payer: PlayerId, on: TaxOn, opts?: EffectTaxOpts): boolean => taxCosts(state, payer, on, opts).length > 0

// atLeastTaxedCost は払う時点まで税の対象カードを覚えておく場所が要らないよう、ここで印刷コストの下限に置き換える。
// taxSource は Q5826（税の発生源の色・種別で耐性を見る）を removeCores へ渡す
function bindTaxedCost(cost: EffectAction, printedCost: number, taxSource?: { colors: Color[]; type: CardType }): EffectAction {
    const walk = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(walk)
        if (v === null || typeof v !== "object") return v
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(v)) out[k] = walk(x)
        if (out["atLeastTaxedCost"] === true) {
            delete out["atLeastTaxedCost"]
            out["cost"] = { min: printedCost }
        }
        if (taxSource !== undefined && out["type"] === "removeCores") {
            out["taxSource"] = taxSource
        }
        return out
    }
    return walk(cost) as EffectAction
}

// 確認文の「〜しなければ」「〜しますか」にあたる語句。cost の書き方ごとに足す（知らない形は汎用の言い方）
function describeTaxCost(cost: EffectAction, printed: number, isCostPay?: true): { phrase: string; verb: { prompt: string; accept: string } } {
    if (isCostPay === true && cost.type === "removeCores" && typeof cost.count === "number") {
        return { phrase: `${cost.count}コストを支払わ`, verb: { prompt: "支払い", accept: "支払う" } }
    }
    if (cost.type === "moveCards" && cost.from === "hand" && cost.dest === "trash" && typeof cost.count === "number") {
        const min = cost.pick?.atLeastTaxedCost ? `コスト${printed}以上の` : ""
        return { phrase: `手札の${min}カード${cost.count}枚を破棄し`, verb: { prompt: "破棄し", accept: "破棄する" } }
    }
    if (cost.type === "removeCores" && cost.from?.length === 1 && cost.from[0] === "reserve" && cost.to === "trash" && typeof cost.count === "number") {
        return { phrase: `リザーブのコア${cost.count}個をトラッシュに置か`, verb: { prompt: "置き", accept: "置く" } }
    }
    if (cost.type === "removeCores" && cost.from?.length === 1 && cost.from[0] === "life" && cost.to === "reserve" && typeof cost.count === "number") {
        return { phrase: `ライフのコア${cost.count}個をリザーブに置か`, verb: { prompt: "置き", accept: "置く" } }
    }
    if (cost.type === "removeCores" && cost.from?.length === 1 && cost.from[0] === "life" && cost.to === "trash" && typeof cost.count === "number") {
        return { phrase: `ライフのコア${cost.count}個をトラッシュに置か`, verb: { prompt: "置き", accept: "置く" } }
    }
    if (cost.type === "removeCores" && cost.from?.length === 1 && cost.from[0] === "spirit" && cost.to === "void" && typeof cost.count === "number") {
        return { phrase: `自分のスピリットのコア${cost.count}個をボイドに置か`, verb: { prompt: "置き", accept: "置く" } }
    }
    if (cost.type === "moveSoulCore" && cost.to === "trash") {
        return { phrase: "[ソウルコア]をトラッシュに置か", verb: { prompt: "置き", accept: "置く" } }
    }
    if (cost.type === "return" && cost.to === "deckBottom" && cost.side === "own" && typeof cost.count === "number") {
        return { phrase: `自分のスピリット${cost.count}体をデッキの下に戻さ`, verb: { prompt: "戻し", accept: "戻す" } }
    }
    return { phrase: "コストを支払わ", verb: { prompt: "支払い", accept: "支払う" } }
}

// blocksUse なマジック使用税（BS35-X02-1・BS42-077-2）：払えなければマジックカード自体を使用できない
export function magicUseTaxDenial(state: GameState, pid: PlayerId, from: UseFrom | undefined, flashTimingUse = false): string | null {
    for (const t of taxCosts(state, pid, "magic", { from, flashTimingUse })) {
        if (!t.blocksUse) continue
        const taxSource = t.sourceColors !== undefined && t.sourceType !== undefined ? { colors: t.sourceColors, type: t.sourceType } : undefined
        const bound = bindTaxedCost(t.cost, 0, taxSource)
        if (!canPayResolve(state, pid, null, bound, t.sourceColors, t.sourceType)) {
            return `${t.source}の効果により、コストを支払えないためマジックカードを使用できません`
        }
    }
    return null
}

// blocksUse な【アクセル】使用税（BS42-077-2・Q20628）：払えなければ【アクセル】自体を使用できない
export function accelUseTaxDenial(state: GameState, pid: PlayerId, from: UseFrom | undefined, flashTimingUse = false): string | null {
    for (const t of taxCosts(state, pid, "accel", { from, flashTimingUse })) {
        if (!t.blocksUse) continue
        const taxSource = t.sourceColors !== undefined && t.sourceType !== undefined ? { colors: t.sourceColors, type: t.sourceType } : undefined
        const bound = bindTaxedCost(t.cost, 0, taxSource)
        if (!canPayResolve(state, pid, null, bound, t.sourceColors, t.sourceType)) {
            return `${t.source}の効果により、コストを支払えないため【アクセル】を使用できません`
        }
    }
    return null
}

// blocksUse なリザーブ→トラッシュ課税（BS42-077-2）の合計コア数。カード自身の使用コストと合算して払えるか検証する
export function blocksUseReserveTaxCount(state: GameState, pid: PlayerId, on: "magic" | "accel", from: UseFrom | undefined, flashTimingUse = false): number {
    let total = 0
    for (const t of taxCosts(state, pid, on, { from, flashTimingUse })) {
        if (!t.blocksUse || t.isCostPay === true) continue
        if (
            t.cost.type === "removeCores" &&
            t.cost.from?.length === 1 &&
            t.cost.from[0] === "reserve" &&
            t.cost.to === "trash" &&
            typeof t.cost.count === "number"
        ) {
            total += t.cost.count
        }
    }
    return total
}

// blocksUse な[ソウルコア]→トラッシュ課税（F0911-19。CB09-064）があるか
function hasBlocksUseSoulCoreTax(state: GameState, pid: PlayerId, on: "magic" | "accel", from: UseFrom | undefined, flashTimingUse = false): boolean {
    return taxCosts(state, pid, on, { from, flashTimingUse }).some(
        (t) => t.blocksUse === true && t.cost.type === "moveSoulCore" && t.cost.side === undefined && t.cost.to === "trash",
    )
}

// blocksUse なリザーブ→トラッシュ課税・[ソウルコア]→トラッシュ課税を使用コストと合算して検証する（Q20628・Q13782）
export function reserveTaxPayDenial(
    state: GameState,
    pid: PlayerId,
    on: "magic" | "accel",
    from: UseFrom | undefined,
    cost: number,
    paySources?: PaySource[],
    useSoulCoreOnly?: boolean,
    paySoulCoreFromReserve?: boolean,
    flashTimingUse = false,
): string | null {
    const reserveTax = blocksUseReserveTaxCount(state, pid, on, from, flashTimingUse)
    const soulCoreTax = hasBlocksUseSoulCoreTax(state, pid, on, from, flashTimingUse)
    if (reserveTax <= 0 && !soulCoreTax) return null
    const player = state.players[pid]
    const label = on === "accel" ? "【アクセル】" : "マジックカード"
    if (soulCoreTax) {
        if (
            useSoulCoreOnly === true ||
            paySoulCoreFromReserve === true ||
            (paySources ?? []).some((s) => s.includeSoulCore === true || s.soulCoreToMaintain === true)
        ) {
            return `効果により、[ソウルコア]をトラッシュに置くため、[ソウルコア]をコストの支払いに二重には使えません`
        }
        if (player.soulCore?.zone === "instance" && paySources) {
            const hostId = player.soulCore.instanceId
            const host = findBattler(player, hostId) ?? findNexus(player, hostId)
            if (host) {
                const fromHost = paySources.filter((s) => s.instanceId === hostId).reduce((sum, s) => sum + s.count, 0)
                if (fromHost > normalCoresOn(player, host)) {
                    return `効果により、[ソウルコア]をトラッシュに置くため、その個体のコアが足りません`
                }
            }
        }
    }
    const fieldPaid = (paySources ?? []).reduce((sum, s) => sum + s.count, 0)
    const reserveUsed = useSoulCoreOnly
        ? (player.soulCore?.zone === "reserve" ? 1 : 0)
        : Math.max(0, cost - fieldPaid)
    const soulInReserve = soulCoreTax && player.soulCore?.zone === "reserve" ? 1 : 0
    if (soulInReserve > 0 && normalReserveOf(player) < reserveUsed) {
        return `効果により、[ソウルコア]をトラッシュに置くとリザーブのコアが足りないため${label}を使用できません`
    }
    if (reserveTax > 0) {
        const payableReserve = (soulCoreToTrashBlocked(state, pid) ? normalReserveOf(player) : player.reserve) - soulInReserve
        if (payableReserve - reserveUsed < reserveTax) {
            return `効果により、リザーブのコアが足りないため${label}を使用できません`
        }
    }
    return null
}

// 払わせる必要がある税の分だけ pay で包んだ action を返す（無ければ元のまま）。
// pay は costOnly：包まれる効果の種類は問わず、払えない・断られたら then ごと飛ぶ。
// tax：外側の発動確認（markPays）では確認済みにならない。確認済みのバースト発動でも払うかは別に聞くため。
// blocksUse な税は使用宣言の時点で支払いが必須なので confirmed: true を付けて任意に断れないようにする
export function withEffectTax(state: GameState, payer: PlayerId, on: TaxOn, cardId: string, action: EffectAction, opts?: EffectTaxOpts): EffectAction {
    const card = getCard(cardId)
    const taxes = taxCosts(state, payer, on, { ...opts, cardType: card.type })
    if (on === "burst") state.burstTaxUnpaid = action.type === "noop" ? 0 : taxes.length
    if (action.type === "noop") return action
    let wrapped = action
    for (const { cost, source, sourceColors, sourceType, blocksUse, isCostPay } of taxes.reverse()) {
        const { phrase, verb } = describeTaxCost(cost, card.cost, isCostPay)
        const taxSource = sourceColors !== undefined && sourceType !== undefined ? { colors: sourceColors, type: sourceType } : undefined
        wrapped = {
            type: "pay",
            cost: bindTaxedCost(cost, card.cost, taxSource),
            then: wrapped,
            costOnly: true,
            ...(blocksUse ? { confirmed: true as const } : {}),
            tax: { source, target: card.name, phrase, verb },
        }
    }
    return wrapped
}

// デッキ破棄への税（on:"deckMill"）。破棄する側（payer）が相手のデッキを破棄する action を pay で包む。
// deckOwnerName は破棄されるデッキの持ち主（確認文に出す）。呼び出し側は action に再入印を付けて二重課税を避める
export function withDeckMillTax(state: GameState, payer: PlayerId, deckOwnerName: string, action: EffectAction): EffectAction {
    const taxes = taxCosts(state, payer, "deckMill")
    if (action.type === "noop") return action
    let wrapped = action
    for (const { cost, source } of taxes.reverse()) {
        const { phrase, verb } = describeTaxCost(cost, 0)
        wrapped = { type: "pay", cost, then: wrapped, costOnly: true, tax: { source, target: `${deckOwnerName}のデッキ破棄`, phrase, verb } }
    }
    return wrapped
}

export const hasDeckMillTax = (state: GameState, payer: PlayerId): boolean => taxCosts(state, payer, "deckMill").length > 0

// G50-22（BS50-072）：手札・手元のスピリットカードの効果発揮に対するコスト支払い（フィールドのコアからも払える）。
// reserveKeep・paySources はカード自身の使用コスト・維持コアに使う分。支払い元を決める間だけ除いて、同じコアを二重に使わせない
export function payZoneSpiritEffectTax(state: GameState, pid: PlayerId, cost: number, sources: string[], reserveKeep = 0, paySources?: PaySource[]): void {
    if (cost <= 0) return
    const player = state.players[pid]
    const held = structuredClone(player)
    const normalKeep = Math.min(normalReserveOf(player), reserveKeep)
    const soulKeep = reserveKeep > normalKeep && player.soulCore?.zone === "reserve"
    held.reserve -= normalKeep + (soulKeep ? 1 : 0)
    if (soulKeep) held.soulCore = null
    for (const src of paySources ?? []) {
        const inst = findBattler(held, src.instanceId) ?? findNexus(held, src.instanceId)
        if (inst) inst.cores = Math.max(0, inst.cores - src.count)
    }
    const heldState = { ...state, players: { ...state.players, [pid]: held } }
    const plan = costPayPlan(heldState, pid, cost, undefined, false) ?? costPayPlan(state, pid, cost, undefined, false)
    if (plan === null) return
    payAutoPlan(state, pid, cost, 0, plan)
    log(state, `${player.name}は${sources.join("・")}の効果により、${cost}コストを支払った。`)
}

// F0911-19（CB09-064）：手札/手元のカードを使用するときの[ソウルコア]→トラッシュの代価を払う。
// コストの支払いではない（Q13782）。リザーブ・フィールド・ライフから動かし、ライフ減少や維持コア割れの消滅は既存の moveSoulCore と同じ
function paySoulCoreHandTax(state: GameState, pid: PlayerId, sources: string[]): void {
    const player = state.players[pid]
    const soul = player.soulCore
    if (soul === null || (soul.zone !== "reserve" && soul.zone !== "instance" && soul.zone !== "life")) return
    if (soulCoreToTrashBlocked(state, pid)) return
    const fromLife = soul.zone === "life"
    const fromInst = soul.zone === "instance" ? (findBattler(player, soul.instanceId) ?? findNexus(player, soul.instanceId)) : undefined
    const moved = moveSoulCoreWithTrigger(state, pid, { zone: "trash" }, { by: "effect", effectPid: pid })
    if (!moved) return
    log(state, `${player.name}は${sources.join("・")}の効果により、[ソウルコア]をトラッシュに置いた。`)
    if (fromLife) {
        recordLifeLoss(state, pid, 1, null, "effect")
        if (settleLifeZero(state, pid) !== "lost") {
            fireLifeLostTriggers(
                state,
                pid,
                {
                    lifeReduced: 1,
                    lifeLossCause: { pid, kind: "effect", sourceType: undefined, sourceInst: null },
                },
                "ownFirst",
            )
        }
        return
    }
    if (!fromInst) return
    checkExhaustOnCoreChange(state, pid, fromInst, { viaEffect: true, isRemoval: true })
    if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, pid, fromInst)) {
        destroySpirit(state, pid, fromInst.instanceId, "deplete")
    } else {
        checkNexusDeplete(state, pid, fromInst, pid)
    }
}

// F5558-2（SD55-008）：手札/手元のカードを使用するときのライフ→トラッシュの代価を払う
function payLifeToTrashHandTax(state: GameState, pid: PlayerId, count: number, sources: string[]): void {
    const player = state.players[pid]
    const availLife = soulCoreToTrashBlocked(state, pid) && player.soulCore?.zone === "life" ? Math.max(0, player.life - 1) : player.life
    const n = Math.min(count, availLife)
    if (n <= 0) return
    const { taken, soulToReserve } = takeLifeCores(state, pid, n, "trash", { soulFromLife: false })
    if (taken <= 0) return
    player.trashCores += taken
    log(state, `${player.name}は${sources.join("・")}の効果により、ライフのコア${taken}個をトラッシュに置いた。`)
    recordLifeLoss(state, pid, taken, null, "cost")
    if (settleLifeZero(state, pid) !== "lost") {
        fireLifeLostTriggers(
            state,
            pid,
            {
                lifeReduced: taken,
                ...(soulToReserve ? { soulCoreToReserve: true as const } : {}),
                lifeLossCause: { pid, kind: "cost", sourceInst: null },
            },
            "ownFirst",
        )
    }
}

// 手札のカード使用税（effectTax on:"handCard", blocksUse:true。FP18-12・PB18-U06・CB09-064）および
// 期間つきスピリットカード効果税（zoneSpiritEffectTax。BS50-072）および
// 期間つき手札/手元カード使用税（effectTaxForPid on:"handOrTegamotoCard"。F5558-2・SD55-008）を支払う。
// マジックと【アクセル】は withEffectTax 経由で支払うため、それ以外（召喚・配置・チェンジ・煌臨・手札効果・入れ替え・手札バースト）が呼ぶ
export function payHandCardUseTax(state: GameState, pid: PlayerId, from: UseFrom, usage: HandCardTaxUsage, reserveKeep = 0, paySources?: PaySource[]): void {
    const { total, costTotal, soulCore, lifeToTrash, sources, costSources, lifeSources } = handCardUseTax(state, pid, from, usage)
    if (soulCore) {
        paySoulCoreHandTax(state, pid, sources)
    }
    if (lifeToTrash > 0) {
        payLifeToTrashHandTax(state, pid, lifeToTrash, lifeSources)
    }
    if (total > 0) {
        const player = state.players[pid]
        const paid = Math.min(reservePayableToTrash(state, pid), total)
        if (paid > 0) {
            payCoresToTrash(player, paid)
            log(state, `${player.name}は${sources.join("・")}の効果により、リザーブのコア${paid}個をトラッシュに置いた。`)
        }
    }
    if (costTotal > 0) {
        payZoneSpiritEffectTax(state, pid, costTotal, costSources, reserveKeep, paySources)
    }
}

// G50-22（BS50-072：Q7971・Q7972）：期間つきスピリットカード効果税をプレイヤー対象で登録する
export function registerZoneSpiritEffectTax(
    state: GameState,
    owner: PlayerId,
    opp: PlayerId,
    sourceName: string,
    action: Extract<EffectAction, { type: "timedEffect" }>,
    record: (entry: { content: Extract<EffectAction, { type: "timedEffect" }>["content"]; target: { kind: "player"; pid: PlayerId }; until: Extract<EffectAction, { type: "timedEffect" }>["duration"]; ownerPid: PlayerId }) => void,
): void {
    const content = action.content.filter((c) => c.type === "zoneSpiritEffectTax")
    if (content.length === 0) return
    const pids: PlayerId[] = action.side === "both" ? ["p1", "p2"] : [action.side === "own" ? owner : opp]
    for (const pid of pids) {
        record({ content, target: { kind: "player", pid }, until: action.duration, ownerPid: owner })
    }
    const cost = content[0]!.type === "zoneSpiritEffectTax" ? content[0]!.cost : 0
    log(state, `${sourceName}：このターンの間、${pids.map((p) => state.players[p].name).join("と")}が手札/手元/バーストのスピリットカードの効果を発揮するとき、${cost}コスト支払わなければ発揮できない。`)
}


