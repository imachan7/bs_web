// 召喚・配置の支払いを「①コスト → ②置くコア」の2段で見せる画面と、その入力。
// 状態は PayingState の step／costAssigned／costReserve／placeReserve に持つ。①②は画面の上で分けて数えるだけで、
// サーバーへ送る形（assigned の合計＝paySources）は変えない。リザーブの取り分はサーバーが残りから取るので送らない
import { nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import type { CardInstance, GameView } from "../../../server/src/type"
import { battlers, flashHandSummonKind, flashSummonPayableInstanceIds, grandwalkerPayCandidates, isSoulSokuSummon, minLevelCores, sokuPayableInstanceIds, summonLevels, summonMinCores, trashCoreToFieldCandidates } from "../../../shared/rules"
import { payAssistCandidates } from "../../../shared/rules/activation"
import { instBaseCost } from "../../../shared/rules/level"
import { isWaiting } from "../../../shared/rules/waiting"
import { isChangeEntry } from "../../../shared/rules/targetFilter"
import { preludeCoreAllocationsOf, preludeTargetOf } from "../../../shared/rules/summonPrelude"
import { summonPayOffOptions } from "../../../shared/summonPayOff"
import { soulCorePaymentChoosable, summonSurcharge } from "../../../shared/cost"
import { master } from "../renderer"
import type { UiState } from "../renderer"
import { cardName, tr, trMessage } from "../../../shared/i18n"
import { payableFieldCores, payingBlockFieldSatisfied, payingCardId, payingMillDeckCountAffordable, payingMillDeckMax, payingOnsokuEntry, payingOppReserveMax, payingPreludeDestroyIds, payingPreludeError, payingPreludeReturnedCores, payingPreludeSpecs, payingShinsokuAssistCandidates, payingSoulCoreError, payingStageFilled, payingStageNeeds, payingTrashCoreToFieldGrant, paySourceSplitOf, type PayingState, extraCostExcludes } from "./paying"

// 本体（main.ts）の状態と操作は起動時に受け取る。ここから main.ts や payInput.ts を読み込むと、
// renderer 経由でブラウザの無い smoke に通信の初期化まで入って落ちる
interface PayStageDeps { view: () => GameView | null; ui: UiState; rerender: () => void; submitPaying: () => void }
let deps: PayStageDeps | null = null
export function installPayStages(d: PayStageDeps): void {
    deps = d
}
const ui = (): UiState => {
    if (!deps) throw new Error("installPayStages が呼ばれていない")
    return deps.ui
}

type Stage = "cost" | "place"
type Inst = CardInstance

const sum = (r: Record<string, number>): number => Object.values(r).reduce((a, b) => a + b, 0)

function fieldInsts(v: GameView): Inst[] {
    const p = v.players[v.you]
    return [...battlers(p), ...p.field.nexuses]
}

// 【音速】（#2525）の上限：創界神ネクサスのコアは召喚コスト（余分コストを除く）まで、
// フィールドのコアは①では余分コストまで（Q1026・Q1028）
function onsokuCaps(v: GameView, pay: PayingState): { candidateIds: Set<string>; surcharge: number; grandwalkerCap: number } | null {
    const entry = payingOnsokuEntry(v, pay)
    if (entry === undefined) return null
    const cardId = payingCardId(v, pay)
    if (cardId === undefined) return null
    const surcharge = summonSurcharge(v, v.you, master(cardId), false, [], undefined)
    return {
        candidateIds: new Set(grandwalkerPayCandidates(v, v.you, entry.grandwalkerPay.pick).map((i) => i.instanceId)),
        surcharge,
        grandwalkerCap: Math.max(0, payingStageNeeds(v, pay).cost - surcharge),
    }
}

// F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて召喚コストすべてを払う上限
function trashCoreToFieldCaps(v: GameView, pay: PayingState): { candidateCap: Map<string, number>; surcharge: number; trashCoreCap: number } | null {
    const grant = payingTrashCoreToFieldGrant(v, pay)
    if (grant === undefined) return null
    const cardId = payingCardId(v, pay)
    if (cardId === undefined) return null
    const surcharge = summonSurcharge(v, v.you, master(cardId), false, [], undefined)
    return {
        candidateCap: new Map(trashCoreToFieldCandidates(v, v.you, grant.to).map((c) => [c.inst.instanceId, c.capacity])),
        surcharge,
        trashCoreCap: Math.max(0, payingStageNeeds(v, pay).cost - surcharge),
    }
}

// 支払い元として押せる個体（【音速】・BS53-029 では候補の創界神ネクサスも含む）
function payInsts(v: GameView, pay: PayingState): Inst[] {
    const tc = trashCoreToFieldCaps(v, pay)
    if (tc !== null) {
        return [...fieldInsts(v), ...v.players[v.you].field.grandwalkers.filter((g) => tc.candidateCap.has(g.instanceId))]
    }
    const caps = onsokuCaps(v, pay)
    if (caps === null) return fieldInsts(v)
    return [...fieldInsts(v), ...v.players[v.you].field.grandwalkers.filter((g) => caps.candidateIds.has(g.instanceId))]
}

// 通常コアのリザーブ（[ソウルコア]は専用の選び方があるので数えない。summonPrelude の破壊で戻る通常コアも使える）
function reservePool(v: GameView, pay?: PayingState): number {
    const p = v.players[v.you]
    const base = p.reserve - (p.soulCore?.zone === "reserve" ? 1 : 0)
    // 状態が壊れてリザーブが負でも支払い表示が -1 から始まらないよう下限で止める（#2399）
    return Math.max(0, pay ? base + payingPreludeReturnedCores(v, pay).normal : base)
}

// ①コスト段でリザーブ（＋リザーブの[ソウルコア]）から払える上限。
// ブロックの fieldCoreToTrash 分（BS25-015）と、BS53-029 のトラッシュコア置き払い分はリザーブで払えない（Q8347）
function blockReserveCap(v: GameView, pay: PayingState): number {
    const tc = trashCoreToFieldCaps(v, pay)
    if (tc !== null) return tc.surcharge
    if (pay.forBlock === undefined) return Infinity
    return Math.max(0, pay.forBlock.need - (pay.forBlock.fieldNeed ?? 0))
}

// 1個体から取れる通常コア数。【神速】召喚は sokuPaySourceGrant が許した個体だけ（サーバー validateSummon と同じ共有実装）
// 支払い元として1個体から取れる通常コアの数（【神速】・リザーブ限定のフラッシュ召喚などの支払い元の制限込み）。場の描画（fieldCard）もこれで光らせる
export function usableOn(v: GameView, pay: PayingState, inst: Inst): number {
    if (pay.reserveOnlySummon === true) return 0
    if (payingPreludeDestroyIds(v, pay).has(inst.instanceId)) return 0
    const soul = v.players[v.you].soulCore
    const soulHere = soul?.zone === "instance" && soul.instanceId === inst.instanceId ? 1 : 0
    const cardId = payingCardId(v, pay)
    if (pay.forMeisai === undefined && pay.asMagic !== true && pay.forHandAbility === undefined && pay.fromTegamotoFaceDown !== true && cardId !== undefined) {
        const zone = pay.fromTegamoto === true ? "tegamoto" : "hand"
        const flashKind = flashHandSummonKind(v, v.you, cardId, zone)
        const payableIds = flashSummonPayableInstanceIds(v, v.you, cardId, zone)
        if (payableIds !== null && !payableIds.has(inst.instanceId)) return 0
        if (flashKind === "soulSoku" && (pay.step === "place" || summonSurcharge(v, v.you, master(cardId), false, [], undefined) === 0)) {
            if (!sokuPayableInstanceIds(v, v.you, "shinsokuName").has(inst.instanceId)) return 0
        }
    }
    // コアの下限で取れないぶんは除く（GameView.costSpendable。#743）
    let normals = Math.min(inst.cores - soulHere, v.costSpendable?.[inst.instanceId] ?? Infinity)
    // ブロック／アタックの追加コストは、宣言する個体自身の維持コア（Lv1）を割れない
    if ((pay.forBlock !== undefined && inst.instanceId === pay.forBlock.instanceId) || (pay.forAttack !== undefined && inst.instanceId === pay.forAttack.instanceId)) {
        normals = Math.min(normals, Math.max(0, inst.cores - minLevelCores(master(inst.cardId))))
    }
    // 発生源の Lv 維持の下限（effectCostPay.sourceKeep。BSC18-028）
    const keep = v.pendingChoice?.effectCostPay?.sourceKeep
    if (keep !== undefined && keep.instanceId === inst.instanceId) {
        normals = Math.min(normals, Math.max(0, inst.cores - keep.keepCores))
    }
    // F5253-29（BS53-029）：①コスト段では候補スピリット/創界神ネクサスにトラッシュのコアを割り当て（合計 trashCoreCap まで）、
    // ②置くコア段では創界神からは取れず、スピリットからは通常のコアを取る（①の割り当て分はトラッシュ由来なので減らない）
    const tc = trashCoreToFieldCaps(v, pay)
    if (tc !== null) {
        const assignedHere = pay.assigned[inst.instanceId] ?? 0
        const costHere = pay.costAssigned?.[inst.instanceId] ?? 0
        const placeHere = assignedHere - costHere
        const cap = tc.candidateCap.get(inst.instanceId)
        const isGw = v.players[v.you].field.grandwalkers.some((g) => g.instanceId === inst.instanceId)
        if (pay.step === "cost") {
            if (cap !== undefined) {
                const tcTotal = Object.entries(pay.costAssigned ?? {}).filter(([id]) => tc.candidateCap.has(id)).reduce((a, [, n]) => a + n, 0)
                return placeHere + Math.min(cap, costHere + Math.max(0, tc.trashCoreCap - tcTotal))
            }
            if (isGw) return assignedHere
            const fieldCostTotal = Object.entries(pay.costAssigned ?? {}).filter(([id]) => !tc.candidateCap.has(id)).reduce((a, [, n]) => a + n, 0)
            return placeHere + Math.min(Math.max(0, normals - placeHere), costHere + Math.max(0, tc.surcharge - fieldCostTotal))
        }
        if (isGw) return costHere
        return costHere + normals
    }
    // 【音速】（#2525）：創界神ネクサスは①で召喚コスト分まで、フィールドは①で余分コスト分まで。
    // 割り当て済みぶんを含めた上限を返す（押せる表示と実際の割り当て上限をそろえる）
    const caps = onsokuCaps(v, pay)
    if (caps !== null) {
        const assignedHere = pay.assigned[inst.instanceId] ?? 0
        const costHere = pay.costAssigned?.[inst.instanceId] ?? 0
        if (caps.candidateIds.has(inst.instanceId)) {
            if (pay.step !== "cost") return assignedHere
            const gwTotal = Object.entries(pay.costAssigned ?? {}).filter(([id]) => caps.candidateIds.has(id)).reduce((a, [, n]) => a + n, 0)
            return Math.min(inst.cores - soulHere, assignedHere + Math.max(0, caps.grandwalkerCap - gwTotal))
        }
        if (pay.step === "cost") {
            const fieldCostTotal = Object.entries(pay.costAssigned ?? {}).filter(([id]) => !caps.candidateIds.has(id)).reduce((a, [, n]) => a + n, 0)
            const placeHere = assignedHere - costHere
            return placeHere + Math.min(Math.max(0, normals - placeHere), costHere + Math.max(0, caps.surcharge - fieldCostTotal))
        }
    } else if (v.players[v.you].field.grandwalkers.some((g) => g.instanceId === inst.instanceId)) {
        return 0
    }
    // 【音速】の再支払い（effectCostPay.fieldCapByOption。#2538）：フィールドは合計で上限まで、
    // ①コスト段では余分コスト分（上限−置くコア）までしか選べない
    const cp = v.pendingChoice?.effectCostPay
    const capIndex = pay.forMeisai?.optionIndex ?? 0
    const fieldCap = cp?.fieldCapByOption?.[capIndex]
    if (fieldCap !== undefined) {
        const assignedHere = pay.assigned[inst.instanceId] ?? 0
        const costHere = pay.costAssigned?.[inst.instanceId] ?? 0
        if (pay.step === "cost") {
            const placeCores = cp?.keepByOption?.[capIndex] ?? cp?.keep ?? 0
            const fieldCostTotal = Object.values(pay.costAssigned ?? {}).reduce((a, n) => a + n, 0)
            const placeHere = assignedHere - costHere
            return placeHere + Math.min(Math.max(0, normals - placeHere), costHere + Math.max(0, fieldCap - placeCores - fieldCostTotal))
        }
        const fieldTotal = Object.values(pay.assigned).reduce((a, n) => a + n, 0)
        return Math.min(normals, assignedHere + Math.max(0, fieldCap - fieldTotal))
    }
    return normals
}

// すべての手動支払いを支払いシート（pay-sheet）で開くための初期化
export function initStagedPay(v: GameView, pay: PayingState, opts: { forceCostStage?: boolean; levelChoosable?: boolean; empty?: boolean } = {}): void {
    const cardId = payingCardId(v, pay)
    const isSoulSoku = pay.forMeisai === undefined && pay.asMagic !== true && pay.forHandAbility === undefined && cardId !== undefined && isSoulSokuSummon(v, v.you, cardId)
    const isSoulCoreToTrash = pay.forMeisai === undefined && pay.asMagic !== true && pay.forHandAbility === undefined && pay.mode?.kind === "soulCoreToTrash"
    if (isSoulSoku && v.players[v.you].soulCore?.zone === "reserve") pay.useSoulCore = true
    if (isSoulCoreToTrash) {
        const soul = v.players[v.you].soulCore
        if (soul?.zone === "reserve") pay.useSoulCore = true
        else if (soul?.zone === "instance") {
            pay.soulPayInstanceId = soul.instanceId
            pay.soulPayMode = "cost"
        }
    }
    const needs = payingStageNeeds(v, pay)
    pay.step = (isSoulSoku || isSoulCoreToTrash ? needs.cost > 1 : needs.cost > 0) || opts.forceCostStage === true ? "cost" : "place"
    pay.costAssigned = {}
    pay.costReserve = 0
    pay.placeReserve = 0
    if (opts.levelChoosable === true) pay.levelChoosable = true
    if (opts.empty !== true) fillReserve(v, pay)
}

// 初期描画（mat.ts / infoPanels.ts）と部分更新（updatePayUi）で共有するリザーブの支払い可否判定
export function reservePayableNow(v: GameView, pay: PayingState): boolean {
    if (pay.step === undefined) return false
    return canTakeMore(v, pay, pay.step) && paySourceSplitOf(pay, "reserve").normal < reservePool(v, pay) && (pay.step !== "cost" || (pay.costReserve ?? 0) + (pay.useSoulCore === true ? 1 : 0) < blockReserveCap(v, pay))
}

// その個体の[ソウルコア]を支払いで取り除けるか。割り当て済みの通常コアとの合計が、
// サーバーが渡す取り除ける合計（GameView.costRemovalAllowed、コアの下限込み）を超えないこと。
// 通常コア用の上限（costSpendable、[ソウルコア]を除く数）で見ると、ソウルコアのみの個体で
// ソウルコア自体が選べなくなった（#1279）
export function soulCoreRemovableOn(v: GameView, pay: PayingState, source: string): boolean {
    const keep = v.pendingChoice?.effectCostPay?.sourceKeep
    if (keep !== undefined && keep.instanceId === source) {
        const inst = fieldInsts(v).find((i) => i.instanceId === source)
        if (inst === undefined || inst.cores - (pay.assigned[source] ?? 0) - 1 < keep.keepCores) return false
    }
    return (v.costRemovalAllowed?.[source] ?? Infinity) > (pay.assigned[source] ?? 0)
}

// 支払い元のソウルコアが、この段で札として選んでよい状態か（§8.4：選べるときだけ表示する）。
// 必要数まで取った後も出す（押すと通常コア1個と入れ替わる。2026-12-13 ユーザー決定）
export function soulCoreSelectableOn(v: GameView, pay: PayingState, source: "reserve" | string): boolean {
    const stage = pay.step
    if (stage === undefined || payReducing(v, pay)) return false
    const soul = v.players[v.you].soulCore
    if (source === "reserve") {
        if (soul?.zone !== "reserve" && !payingPreludeReturnedCores(v, pay).soul) return false
        const usedHere = stage === "cost" ? pay.useSoulCore === true : pay.placeSoulCore === true
        if (usedHere) return true
        const usedOther = stage === "cost" ? pay.placeSoulCore === true : pay.useSoulCore === true
        if (usedOther) return false
        // ブロックでリザーブから払える分が無い（fieldCoreToTrash だけ）ときはリザーブの[ソウルコア]も使えない
        if (stage === "cost" && blockReserveCap(v, pay) <= 0) return false
        return canTakeMore(v, pay, stage) || payingStageNeeds(v, pay)[stage] >= 1
    }
    if (pay.reserveOnlySummon === true) return false
    if (payingPreludeDestroyIds(v, pay).has(source)) return false
    if (soul?.zone !== "instance" || soul.instanceId !== source) return false
    const inst = fieldInsts(v).find((i) => i.instanceId === source)
    if (!inst) return false
    const usedHere = pay.soulPayInstanceId === source && ((stage === "cost" && pay.soulPayMode !== "maintain") || (stage === "place" && pay.soulPayMode === "maintain"))
    if (usedHere) return true
    const usedOther = pay.soulPayInstanceId === source && !usedHere
    if (usedOther) return false
    // 【神速】やアタック／ブロック宣言自身の維持コア制限で取れない個体は除外
    const cardId = payingCardId(v, pay)
    if (pay.forMeisai === undefined && pay.forBraveKeep === undefined && pay.forDetachBraveInstanceId === undefined && pay.forChoiceCardIndex === undefined && pay.asMagic !== true && pay.forHandAbility === undefined && pay.fromTegamotoFaceDown !== true && cardId !== undefined) {
        const zone = pay.fromTegamoto === true ? "tegamoto" : "hand"
        const flashKind = flashHandSummonKind(v, v.you, cardId, zone)
        const payableIds = flashSummonPayableInstanceIds(v, v.you, cardId, zone)
        if (payableIds !== null && !payableIds.has(source)) return false
        if (flashKind === "soulSoku" && (stage === "place" || summonSurcharge(v, v.you, master(cardId), false, [], undefined) === 0)) {
            if (!sokuPayableInstanceIds(v, v.you, "shinsokuName").has(source)) return false
        }
    }
    if ((pay.forBlock !== undefined && source === pay.forBlock.instanceId) || (pay.forAttack !== undefined && source === pay.forAttack.instanceId)) {
        if (inst.cores <= minLevelCores(master(inst.cardId))) return false
    }
    if (!soulCoreRemovableOn(v, pay, source)) return false
    // 【音速】（#2525）・BS53-029（F5253-29）：フィールドの[ソウルコア]も①では余分コストにしか使えない
    const tc = trashCoreToFieldCaps(v, pay)
    if (tc !== null && stage === "cost" && tc.surcharge === 0) return false
    const caps = onsokuCaps(v, pay)
    if (caps !== null && stage === "cost" && caps.surcharge === 0) return false
    // 【音速】の再支払い（#2538）でも同じ：①で使えるのは余分コスト分まで
    const cp = v.pendingChoice?.effectCostPay
    const capIndex = pay.forMeisai?.optionIndex ?? 0
    const fieldCap = cp?.fieldCapByOption?.[capIndex]
    if (fieldCap !== undefined && stage === "cost" && fieldCap - (cp?.keepByOption?.[capIndex] ?? cp?.keep ?? 0) <= 0) return false
    return canTakeMore(v, pay, stage) || payingStageNeeds(v, pay)[stage] >= 1
}

function stageField(pay: PayingState, stage: Stage): Record<string, number> {
    const cost = pay.costAssigned ?? {}
    if (stage === "cost") return { ...cost }
    const out: Record<string, number> = {}
    for (const [id, n] of Object.entries(pay.assigned)) if (n - (cost[id] ?? 0) > 0) out[id] = n - (cost[id] ?? 0)
    return out
}

function resetStage(pay: PayingState, stage: Stage): void {
    if (stage === "cost") {
        pay.assigned = stageField(pay, "place")
        pay.costAssigned = {}
        pay.costReserve = 0
        pay.oppReserveCores = 0
        pay.useSoulCore = false
        if (pay.soulPayInstanceId !== undefined && pay.soulPayMode !== "maintain") {
            pay.soulPayInstanceId = undefined
            pay.soulPayMode = undefined
        }
    } else {
        pay.assigned = { ...(pay.costAssigned ?? {}) }
        pay.placeReserve = 0
        pay.placeSoulCore = false
        if (pay.soulPayInstanceId !== undefined && pay.soulPayMode === "maintain") {
            pay.soulPayInstanceId = undefined
            pay.soulPayMode = undefined
        }
    }
}

// 置く数が変わると②で数えたものが合わなくなるので、②だけやり直す
function changePlace(pay: PayingState, change: () => void): void {
    change()
    resetStage(pay, "place")
}

// 効果による召喚の「置く数」を選び直す（PendingChoice の options の位置。need はその位置の置くコアに合わせる）
function setMeisaiOption(v: GameView, pay: PayingState, index: number): void {
    const pc = v.pendingChoice
    const m = pay.forMeisai
    const opt = pc?.options?.[index]
    if (!pc?.effectCostPay || !m || opt === undefined) return
    m.optionIndex = index
    m.option = opt
    m.need = pc.effectCostPay.need + (pc.effectCostPay.keepByOption?.[index] ?? pc.effectCostPay.keep ?? 0)
}

// 効果による召喚・配置の支払いを2段の画面で開く。②の置く数は index 番目から始める
// 効果による召喚・配置の置くコアを、支払いのシートで払っているところか（openEffectSummonPay で開いたもの）
export function effectSummonSheet(v: GameView, pay: PayingState | null): boolean {
    return pay?.forMeisai?.placing === true && v.pendingChoice?.effectCostPay !== undefined
}

export function openEffectSummonPay(v: GameView, index = 0): void {
    const pc = v.pendingChoice
    const cp = pc?.effectCostPay
    if (!pc || !cp || cp.keepByOption === undefined) return
    const opt = pc.options?.[index]
    if (opt === undefined) return
    const need = cp.need + (cp.keepByOption[index] ?? cp.keep ?? 0)
    ui().targeting = null
    ui().awakenTarget = null
    ui().combineBrave = null
    ui().kourinSelect = null
    ui().paying = {
        handIndex: -1,
        forMeisai: { option: opt, optionIndex: index, cardId: cp.sourceCardId, need, costNeed: cp.need, effectCost: true, placing: true },
        step: cp.need > 0 ? "cost" : "place",
        ...(cp.requireSoulCore ? { requiresSoulCore: true as const } : {}),
        assigned: {},
        costAssigned: {},
        costReserve: 0,
        placeReserve: 0,
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
    }
}

// 効果による召喚・配置で置く数を聞かれたら、−／＋ だけの画面でなく、手札からの召喚と同じ支払いの画面で開く
// （−／＋ の画面にはリザーブの数が出ず、手札から出すときと見比べられなかった。2026-11-25 ユーザー指摘）。
// リザーブだけで最小の置き方まで払えるなら、手札からの召喚と同じくリザーブで埋めて②から始める
export function openEffectSummonScreen(v: GameView): void {
    const pc = v.pendingChoice
    const cp = pc?.effectCostPay
    if (pc?.pid !== v.you || !cp || cp.keepByOption === undefined || cp.reserveOnly) return
    openEffectSummonPay(v)
    const pay = ui().paying
    const min = cp.keepByOption[0] ?? 0
    // ソウルコアで払うかで効果が変わるカードは①から開く（#1489。埋めて②から始めるとソウルコアをコストに選べない）
    const soulChoosable = soulCorePaymentChoosable(master(cp.sourceCardId), cp.need)
    if (!pay) return
    if (!cp.requireSoulCore && !soulChoosable && ui().payMode === "auto" && reservePool(v, pay) >= cp.need + min) fillFromReserve(v, pay)
    else fillReserve(v, pay)
}

// 通常の召喚・配置：②で Lv／置く数を選べるか
export function summonLevelChoosable(v: GameView, pay: PayingState): boolean {
    const cardId = payingCardId(v, pay)
    return pay.levelChoosable === true && pay.forMeisai === undefined && cardId !== undefined && nexusKindRules(cardId).coresMovable
}

// ---- リザーブで埋める ----

// 欄を開いた時点で、リザーブの通常コアで払える分を入れておく（2026-12-23 ユーザー決定。「おまかせ」ボタンは廃止し、
// 場のどのカードから取るかは必ず本人が選ぶ）。全部選び直すときは「やり直す」で空になる
export function fillReserve(v: GameView, pay: PayingState): void {
    const needs = payingStageNeeds(v, pay)
    const soulCost = (pay.useSoulCore === true ? 1 : 0) + (pay.soulPayInstanceId !== undefined && pay.soulPayMode !== "maintain" ? 1 : 0)
    const soulPlace = (pay.placeSoulCore === true ? 1 : 0) + (pay.soulPayInstanceId !== undefined && pay.soulPayMode === "maintain" ? 1 : 0)
    const costT = Math.max(0, needs.cost - soulCost - (pay.oppReserveCores ?? 0))
    const placeT = Math.max(0, needs.place - soulPlace)
    const pool = reservePool(v, pay)
    const r1 = Math.min(costT, pool, Math.max(0, blockReserveCap(v, pay) - (pay.useSoulCore === true ? 1 : 0)))
    pay.costAssigned = {}
    pay.assigned = {}
    pay.costReserve = r1
    pay.placeReserve = Math.min(placeT, pool - r1)
    // 足りない分を場のコアで払えるときだけ、スマホでは最初から細い帯（たたんだ形）で開いて場を押せるようにする。
    // 場で足りないとき（場が空で[ソウルコア]を使うしかない等）は、押すものが欄の中にあるので広げて開く（2026-12-23 ユーザー指摘）
    if (pay.folded === undefined) {
        const short = Math.max(0, needs.cost - payingStageFilled(pay, "cost")) + Math.max(0, needs.place - payingStageFilled(pay, "place"))
        const fieldCores = payInsts(v, pay).reduce((sum, inst) => sum + usableOn(v, pay, inst), 0)
        if (!payingBlockFieldSatisfied(pay) || (short > 0 && fieldCores >= short)) pay.folded = true
    }
}

// ブレイヴを残す（BRAVE.md §6.3）・分離（§6.4）の置くコアも、召喚と同じ支払いの画面で払う（コストが無いので②だけ）。
// 以前は場のカードを押して割り当てる古い支払いで、リザーブの数も出なかった（2026-11-25 ユーザー案）。使えるリザーブは先に入れておく
export function openBravePay(v: GameView, target: Pick<PayingState, "forBraveKeep"> | Pick<PayingState, "forDetachBraveInstanceId">): void {
    const u = ui()
    u.targeting = null
    u.awakenTarget = null
    u.combineBrave = null
    u.kourinSelect = null
    const pay: PayingState = { handIndex: -1, ...target, step: "place", assigned: {}, costAssigned: {}, costReserve: 0, placeReserve: 0, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
    u.paying = pay
    fillFromReserve(v, pay)
}

// 自動でリザーブだけで払えるときに、最小の置き方までリザーブで埋めて②から始める（play.tryPlay から）
export function fillFromReserve(v: GameView, pay: PayingState): void {
    fillReserve(v, pay)
    pay.step = "place"
}

// 2段の支払いシートで[ソウルコア]の使い方を切り替えたとき、①・②の超過・不足をリザーブ（超過時は場も）で直す
function trimStage(pay: PayingState, stage: Stage, excess: number): void {
    if (excess <= 0) return
    const key = stage === "cost" ? "costReserve" : "placeReserve"
    const r = pay[key] ?? 0
    const dropR = Math.min(r, excess)
    pay[key] = r - dropR
    let left = excess - dropR
    if (left <= 0) return
    if (stage === "cost" && (pay.oppReserveCores ?? 0) > 0) {
        const dropOpp = Math.min(pay.oppReserveCores ?? 0, left)
        pay.oppReserveCores = (pay.oppReserveCores ?? 0) - dropOpp
        left -= dropOpp
        if (left <= 0) return
    }
    for (const [id, n] of Object.entries(stageField(pay, stage))) {
        if (left <= 0) break
        const drop = Math.min(n, left)
        const nextTotal = (pay.assigned[id] ?? 0) - drop
        if (nextTotal > 0) pay.assigned[id] = nextTotal
        else delete pay.assigned[id]
        if (stage === "cost" && pay.costAssigned) {
            const nextCost = (pay.costAssigned[id] ?? 0) - drop
            if (nextCost > 0) pay.costAssigned[id] = nextCost
            else delete pay.costAssigned[id]
        }
        left -= drop
    }
}

export function onPaySoulCoreToggle(v: GameView, pay: PayingState): void {
    if (pay.step === undefined) return
    const needs = payingStageNeeds(v, pay)
    // 先に超過を削ってリザーブ枠を空けてから、足りない段へリザーブを補う
    const costOver = payingStageFilled(pay, "cost") - needs.cost
    if (costOver > 0) trimStage(pay, "cost", costOver)
    if (!placeFollowsSources(v, pay)) {
        const placeOver = payingStageFilled(pay, "place") - needs.place
        if (placeOver > 0) trimStage(pay, "place", placeOver)
    }
    const freeReserve = () => Math.max(0, reservePool(v, pay) - (pay.costReserve ?? 0) - (pay.placeReserve ?? 0))
    const costShort = needs.cost - payingStageFilled(pay, "cost")
    if (costShort > 0) pay.costReserve = (pay.costReserve ?? 0) + Math.min(costShort, freeReserve(), Math.max(0, blockReserveCap(v, pay) - (pay.costReserve ?? 0) - (pay.useSoulCore === true ? 1 : 0)))
    const placeShort = needs.place - payingStageFilled(pay, "place")
    if (placeShort > 0) pay.placeReserve = (pay.placeReserve ?? 0) + Math.min(placeShort, freeReserve())
    syncPlaceToSources(v, pay)
}

// 召喚・配置の②は置く数を先に決めない。取ったコアの数がそのまま置く数になる（最小は Lv1 の維持コア。2026-11-25 ユーザー案）。効果による召喚・配置も同じ
// リザーブの[ソウルコア]を維持コアに置く選び方でも同じ（選んだ順序で通常コアを追加できるかが変わらないように。#1431）。
// 例外は《真界放》の waiver 配置だけ：[ソウルコア]1個固定で置く数が決まっている（placedCoresForSummon）
// 効果による召喚・配置は、サーバーが出した置く数の候補（小さい順に1つずつ）の中で決まる
function effectKeeps(v: GameView, pay: PayingState): number[] | undefined {
    return pay.forMeisai?.placing === true ? v.pendingChoice?.effectCostPay?.keepByOption : undefined
}
function waiverPlace(v: GameView, pay: PayingState): boolean {
    if (pay.placeSoulCore !== true || !summonLevelChoosable(v, pay)) return false
    const id = payingCardId(v, pay)
    return id !== undefined && master(id).levels.some((l) => l.soulCoreRequired === true)
}
function placeFollowsSources(v: GameView, pay: PayingState): boolean {
    return pay.step === "place" && !waiverPlace(v, pay) && (summonLevelChoosable(v, pay) || (effectKeeps(v, pay)?.length ?? 0) >= 2)
}
// 召喚の前に使うかを決める、コストを減らす効果（kind:"summonPrelude"・デッキ破棄で軽減）があるか
function hasReduceChoice(v: GameView, pay: PayingState): boolean {
    return payingPreludeSpecs(v, pay).length > 0 || payingMillDeckMax(v, pay) > 0
}
// その「使う／使わない」を決めている間か。決めるまで支払いは始めない（同時に出すと、減る前のコストで払い始められて分かりにくい。2027-01-02 ユーザー決定）
export function payReducing(v: GameView, pay: PayingState): boolean {
    return pay.step === "cost" && pay.reduceDone !== true && hasReduceChoice(v, pay)
}
function reduceUsed(v: GameView, pay: PayingState): boolean {
    return (pay.millDeckCount ?? 0) > 0 || payingPreludeSpecs(v, pay).some((s) => preludeTargetOf(s, pay.preludeTargets).length > 0 || preludeCoreAllocationsOf(s, pay.preludeTargets).length > 0)
}
// 使わずに払えるか。手札以外の肩代わり（相手のリザーブ・疲労・破壊払い）があるときは、払えるものとして支払いの欄に任せる
function reduceSkippable(v: GameView, pay: PayingState): boolean {
    const plain: PayingState = { ...pay, preludeTargets: [], millDeckCount: 0 }
    const cardId = payingCardId(v, pay)
    if (cardId === undefined) return true
    if (payingMillDeckMax(v, pay) > 0 && !payingMillDeckCountAffordable(v, plain, 0)) return false
    if (payingOppReserveMax(v, plain) > 0 || payingShinsokuAssistCandidates(v, plain).length > 0 || summonPayOffOptions(v, v.you, cardId).length > 0) return true
    const needs = payingStageNeeds(v, plain)
    const cores = v.players[v.you].reserve + payableFieldCores(v, cardId, pay.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : pay.fromTegamoto === true ? "tegamoto" : "hand")
    return cores >= needs.cost + needs.place
}
// 使うかが決まった。払うコストが無くなったら②へ進む
function finishReduce(v: GameView, pay: PayingState): void {
    pay.reduceDone = true
    const needs = payingStageNeeds(v, pay)
    const over = payingStageFilled(pay, "cost") - needs.cost
    if (over > 0) trimStage(pay, "cost", over)
    if (needs.cost === 0 && needs.place > 0) pay.step = "place"
}
// この段でまだコアを取れるか。置く数が取った数で決まるときは、効果による召喚・配置だけ候補の最大で止める
function canTakeMore(v: GameView, pay: PayingState, stage: "cost" | "place"): boolean {
    if (payReducing(v, pay)) return false
    const filled = payingStageFilled(pay, stage)
    if (filled < payingStageNeeds(v, pay)[stage]) return true
    if (!placeFollowsSources(v, pay)) return false
    const keeps = effectKeeps(v, pay)
    return keeps === undefined || filled < (keeps.at(-1) ?? 0)
}
// ソウルコアを選んで取れる数を超えたぶんの通常コアを外す（ソウルコアとの入れ替え）
function dropExcess(v: GameView, pay: PayingState, stage: Stage): void {
    const max = stage === "place" && placeFollowsSources(v, pay) ? (effectKeeps(v, pay)?.at(-1) ?? Infinity) : payingStageNeeds(v, pay)[stage]
    trimStage(pay, stage, payingStageFilled(pay, stage) - max)
}
function syncPlaceToSources(v: GameView, pay: PayingState): void {
    const id = payingCardId(v, pay)
    if (id === undefined || !placeFollowsSources(v, pay)) return
    const filled = payingStageFilled(pay, "place")
    const keeps = effectKeeps(v, pay)
    if (keeps !== undefined) {
        const want = Math.min(Math.max(filled, keeps[0] ?? 0), keeps.at(-1) ?? 0)
        setMeisaiOption(v, pay, Math.max(0, keeps.indexOf(want)))
        return
    }
    pay.cores = Math.max(summonMinCores(v, v.you, master(id)), filled)
    delete pay.level
}

// ---- 部分更新（クリックごとに画面全体を再描画せず、支払い欄と盤面のバッジだけを更新する） ----

function cardActionsOf(el: HTMLElement): HTMLElement {
    let row = el.querySelector<HTMLElement>(":scope > .card-actions")
    if (!row) {
        row = document.createElement("div")
        row.className = "card-actions"
        el.appendChild(row)
    }
    return row
}

const mobileMq = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }
const soulInlineHtml = (): string => `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">`

// 支払い元のコア増減表示（スマホ: .spread-core-delta「→N」＋ソウルコア絵 / PC: 場は .pay-badge、リザーブは .pay-take-badge）を
// 初回描画（fieldCard.ts・mat.ts）と部分更新（updatePayUi）で共有する
export function syncPayDelta(
    el: HTMLElement,
    deltaParent: HTMLElement | null,
    baseCores: number,
    split: { normal: number; soul: number },
    kind: "field" | "reserve",
): void {
    const isMobile = mobileMq.matches
    if (isMobile && deltaParent) {
        const existingDelta = deltaParent.querySelector<HTMLElement>(":scope > .spread-core-delta")
        if (split.normal > 0 || split.soul > 0) {
            const delta = existingDelta ?? document.createElement("span")
            delta.className = "spread-core-delta"
            const after = Math.max(0, baseCores - split.normal - (kind === "field" ? split.soul : 0))
            if (split.soul > 0) delta.innerHTML = `→${after}${soulInlineHtml()}`
            else delta.textContent = `→${after}`
            if (!existingDelta) deltaParent.appendChild(delta)
        } else if (existingDelta) {
            existingDelta.remove()
        }
        return
    }
    if (kind === "field") {
        const existing = el.querySelector<HTMLElement>(":scope > .card-actions > .pay-badge")
        if (split.normal > 0 || split.soul > 0) {
            const badge = existing ?? document.createElement("div")
            badge.className = "pay-badge"
            badge.innerHTML =
                split.soul > 0
                    ? split.normal > 0
                        ? `−${split.normal}＋${soulInlineHtml()}`
                        : `${soulInlineHtml()}−1`
                    : `−${split.normal}`
            if (!existing) cardActionsOf(el).appendChild(badge)
        } else if (existing) {
            const parent = existing.parentElement
            existing.remove()
            if (parent?.classList.contains("card-actions") && parent.childElementCount === 0) parent.remove()
        }
        return
    }
    const existing = el.querySelector<HTMLElement>(":scope > .pay-take-badge")
    if (split.normal > 0) {
        const badge = existing ?? document.createElement("span")
        badge.className = "pay-take-badge"
        badge.textContent = `−${split.normal}`
        if (!existing) el.appendChild(badge)
    } else if (existing) {
        existing.remove()
    }
}

export function updatePayUi(v: GameView, pay: PayingState): void {
    const stage = pay.step
    if (stage === undefined) return
    // 1. 支払いシート（#choice-options）だけ再描画
    const choiceHost = document.getElementById("choice-options")
    if (choiceHost) {
        choiceHost.innerHTML = ""
        renderPayStageSheet(v, pay, choiceHost)
        choiceHost.classList.remove("hidden")
    }
    // 2. 見出し（代替コスト等のボタンが中に入っていないときだけ1行見出しを更新）
    const infoEl = document.getElementById("targeting-info")
    if (infoEl && !infoEl.querySelector("button")) {
        infoEl.textContent = payStageHeading(v, pay)
    }
    // 3. 場のスピリット／ネクサスは既存 DOM 要素のまま、クラスとコア増減表示だけ更新
    const instMap = new Map(payInsts(v, pay).map((i) => [i.instanceId, i]))
    const canMore = canTakeMore(v, pay, stage)
    const preludeSpecsNow = stage === "cost" ? payingPreludeSpecs(v, pay) : []
    const reducing = payReducing(v, pay)
    const preludeSelectedOwn = new Set<string>()
    const preludeTargetableOwn = new Set<string>()
    const preludeSelectedOpp = new Set<string>()
    const preludeTargetableOpp = new Set<string>()
    for (const spec of preludeSpecsNow) {
        const chosen = preludeTargetOf(spec, pay.preludeTargets)
        const chosenSet = new Set(chosen)
        const canAdd = chosen.length < spec.maxCount || spec.maxCount === 1
        for (const cid of spec.candidateIds) {
            if (spec.side === "own") {
                if (chosenSet.has(cid)) preludeSelectedOwn.add(cid)
                if (reducing && (chosenSet.has(cid) || canAdd)) preludeTargetableOwn.add(cid)
            } else {
                if (chosenSet.has(cid)) preludeSelectedOpp.add(cid)
                if (reducing && (chosenSet.has(cid) || canAdd)) preludeTargetableOpp.add(cid)
            }
        }
    }
    const syncPreludeMark = (el: HTMLElement, selected: boolean): void => {
        el.classList.toggle("choice-selected", selected)
        const existingBadge = el.querySelector<HTMLElement>(":scope > .choice-selected-badge")
        if (selected) {
            if (!existingBadge) {
                const badge = document.createElement("div")
                badge.className = "choice-selected-badge"
                badge.textContent = "✓"
                badge.setAttribute("aria-label", tr`選択中`)
                el.appendChild(badge)
            }
        } else if (existingBadge) {
            existingBadge.remove()
        }
    }
    for (const zoneId of ["my-spirits", "my-nexuses"]) {
        const zone = document.getElementById(zoneId)
        if (!zone) continue
        for (const el of zone.querySelectorAll<HTMLElement>(".card[data-instance-id]")) {
            const id = String(el.dataset.instanceId)
            const inst = instMap.get(id)
            const split = paySourceSplitOf(pay, id)
            const canTake = inst !== undefined && canMore && split.normal < usableOn(v, pay, inst)
            const isPreludeTarget = preludeTargetableOwn.has(id)
            const isPreludeSelected = preludeSelectedOwn.has(id)
            el.classList.toggle("targetable", canTake || isPreludeTarget)
            el.classList.toggle("clickable", canTake || isPreludeTarget)
            syncPreludeMark(el, isPreludeSelected)
            syncPayDelta(el, el.querySelector<HTMLElement>(".cores"), inst?.cores ?? 0, inst !== undefined ? split : { normal: 0, soul: 0 }, "field")
            // 盤面カード上のソウルコア札をこの段の可否・選択状態に同期する
            const existingSoul = el.querySelector<HTMLButtonElement>(":scope > .soul-pay-badge")
            if (inst !== undefined && soulCoreSelectableOn(v, pay, id)) {
                const soulBtn = existingSoul ?? document.createElement("button")
                soulBtn.className = "soul-pay-badge"
                soulBtn.dataset.soulpay = id
                const usedHere = pay.soulPayInstanceId === id && ((stage === "cost" && pay.soulPayMode !== "maintain") || (stage === "place" && pay.soulPayMode === "maintain"))
                if (usedHere) {
                    soulBtn.classList.add("active")
                    if (stage === "place") soulBtn.classList.add("maintain")
                    soulBtn.innerHTML = `${soulInlineHtml()}${stage === "place" ? tr`置く` : tr`使う`}`
                } else {
                    soulBtn.innerHTML = `${soulInlineHtml()}${tr`使わない`}`
                }
                if (!existingSoul) el.appendChild(soulBtn)
            } else if (existingSoul) {
                existingSoul.remove()
            }
        }
    }
    const oppSpiritsZone = document.getElementById("opp-spirits")
    if (oppSpiritsZone) {
        for (const el of oppSpiritsZone.querySelectorAll<HTMLElement>(".card[data-instance-id]")) {
            const id = String(el.dataset.instanceId)
            const isTarget = preludeTargetableOpp.has(id)
            const isSelected = preludeSelectedOpp.has(id)
            el.classList.toggle("targetable", isTarget)
            el.classList.toggle("clickable", isTarget)
            syncPreludeMark(el, isSelected)
        }
    }
    // 4. 自分のリザーブ（盤面マット・情報欄）のバッジとハイライトだけ更新
    const resSplit = paySourceSplitOf(pay, "reserve")
    const canRes = canMore && resSplit.normal < reservePool(v, pay) && (stage !== "cost" || (pay.costReserve ?? 0) + (pay.useSoulCore === true ? 1 : 0) < blockReserveCap(v, pay))
    const reserveTargets: HTMLElement[] = []
    const matRes = document.getElementById("mat-reserve-self")
    if (matRes) reserveTargets.push(matRes)
    const infoRes = document.querySelector<HTMLElement>('#my-info [data-reserve="self"]')
    if (infoRes) reserveTargets.push(infoRes)
    for (const el of reserveTargets) {
        el.classList.toggle("targetable", canRes)
        el.classList.toggle("clickable", canRes)
        el.classList.toggle("pay-source-active", resSplit.normal > 0 || resSplit.soul > 0)
        syncPayDelta(el, el === matRes ? el.querySelector<HTMLElement>(".mat-n") : null, reservePool(v), resSplit, "reserve")
    }
    // リザーブマット上のソウルコア札を同期する
    if (matRes) {
        const existingMatSoul = matRes.querySelector<HTMLButtonElement>(":scope > .mat-soul-pay-badge")
        if (soulCoreSelectableOn(v, pay, "reserve")) {
            const soulBtn = existingMatSoul ?? document.createElement("button")
            soulBtn.className = "soul-pay-badge mat-soul-pay-badge"
            soulBtn.dataset.soulReserve = "1"
            const usedHere = stage === "cost" ? pay.useSoulCore === true : pay.placeSoulCore === true
            if (usedHere) {
                soulBtn.classList.add("active")
                if (stage === "place") soulBtn.classList.add("maintain")
                soulBtn.innerHTML = `${soulInlineHtml()}${stage === "place" ? tr`置く` : tr`使う`}`
            } else {
                soulBtn.innerHTML = `${soulInlineHtml()}${tr`使わない`}`
            }
            if (!existingMatSoul) matRes.appendChild(soulBtn)
        } else if (existingMatSoul) {
            existingMatSoul.remove()
        }
    }
}

// ---- 入力 ----

// 2段支払いシート中：リザーブのソウルコアを現在の段で使う／使わない切り替え（mat.ts・シート共通）
export function togglePayReserveSoulCore(): void {
    const v = deps?.view()
    const pay = ui().paying
    if (!v || !pay || pay.step === undefined) return
    const stage = pay.step
    if (stage === "cost") {
        if (pay.useSoulCore === true) {
            pay.useSoulCore = false
        } else {
            if (!soulCoreSelectableOn(v, pay, "reserve")) return
            pay.useSoulCore = true
            pay.placeSoulCore = false
            dropExcess(v, pay, "cost")
        }
    } else {
        if (pay.placeSoulCore === true) {
            pay.placeSoulCore = false
        } else {
            if (!soulCoreSelectableOn(v, pay, "reserve")) return
            pay.placeSoulCore = true
            pay.useSoulCore = false
            dropExcess(v, pay, "place")
        }
    }
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
}

// 2段支払いシート中：盤面カードのソウルコアを現在の段で使う／使わない切り替え
export function togglePayFieldSoulCore(instanceId: string): void {
    const v = deps?.view()
    const pay = ui().paying
    if (!v || !pay || pay.step === undefined) return
    const stage = pay.step
    const usedHere = pay.soulPayInstanceId === instanceId && ((stage === "cost" && pay.soulPayMode !== "maintain") || (stage === "place" && pay.soulPayMode === "maintain"))
    if (usedHere) {
        pay.soulPayInstanceId = undefined
        pay.soulPayMode = undefined
    } else {
        if (!soulCoreSelectableOn(v, pay, instanceId)) return
        pay.soulPayInstanceId = instanceId
        pay.soulPayMode = stage === "cost" ? "cost" : "maintain"
        dropExcess(v, pay, stage)
    }
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
}

function assignStagedCore(v: GameView, pay: PayingState, instanceId: string): void {
    const stage = pay.step
    if (stage === undefined) return
    const inst = payInsts(v, pay).find((i) => i.instanceId === instanceId)
    if (!inst) return
    if (!canTakeMore(v, pay, stage)) return
    const already = pay.assigned[instanceId] ?? 0
    if (already >= usableOn(v, pay, inst)) return
    pay.assigned[instanceId] = already + 1
    if (stage === "cost") (pay.costAssigned ??= {})[instanceId] = (pay.costAssigned?.[instanceId] ?? 0) + 1
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
}

// 盤面のリザーブをクリックしたときの入口（main.ts から呼ぶ）
export function assignPayReserve(): void {
    const v = deps?.view()
    const pay = ui().paying
    if (!v || !pay || pay.step === undefined) return
    const stage = pay.step
    if (!canTakeMore(v, pay, stage)) return
    if (paySourceSplitOf(pay, "reserve").normal >= reservePool(v, pay)) return
    if (stage === "cost" && (pay.costReserve ?? 0) + (pay.useSoulCore === true ? 1 : 0) >= blockReserveCap(v, pay)) return
    const key = stage === "cost" ? "costReserve" : "placeReserve"
    pay[key] = (pay[key] ?? 0) + 1
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
}

// フィールドの個体を押したときの入口（payInput.assignPayCore から呼ぶ）
export function assignPayStageCore(instanceId: string): void {
    const v = deps?.view()
    const pay = ui().paying
    if (v && pay) assignStagedCore(v, pay, instanceId)
}

function togglePreludeSelection(v: GameView, pay: PayingState, effectId: string, sourceInstanceId: string | null, instanceId: string): boolean {
    const spec = payingPreludeSpecs(v, pay).find((s) => s.effectId === effectId && s.sourceInstanceId === sourceInstanceId)
    if (!spec || !spec.candidateIds.includes(instanceId)) return false
    const list = (pay.preludeTargets ??= [])
    let entry = list.find((t) => t.effectId === effectId && (t.sourceInstanceId ?? null) === sourceInstanceId)
    if (!entry) {
        entry = { effectId, ...(sourceInstanceId !== null ? { sourceInstanceId } : {}), instanceIds: [] }
        list.push(entry)
    }
    const at = entry.instanceIds.indexOf(instanceId)
    if (at !== -1) {
        entry.instanceIds.splice(at, 1)
    } else if (spec.maxCount === 1) {
        entry.instanceIds = [instanceId]
    } else if (entry.instanceIds.length < spec.maxCount) {
        entry.instanceIds.push(instanceId)
    } else {
        return false
    }
    // 破壊対象に選んだスピリットは支払い元にできないので、割り当て済みコアを取り消す
    const destroyIds = payingPreludeDestroyIds(v, pay)
    for (const did of destroyIds) {
        delete pay.assigned[did]
        if (pay.costAssigned) delete pay.costAssigned[did]
        if (pay.soulPayInstanceId === did) {
            pay.soulPayInstanceId = undefined
            pay.soulPayMode = undefined
        }
    }
    // 破壊解除でソウルコアやリザーブ上限が減った場合の超過を戻す
    const returned = payingPreludeReturnedCores(v, pay)
    if (v.players[v.you].soulCore?.zone !== "reserve" && !returned.soul) {
        pay.useSoulCore = false
        pay.placeSoulCore = false
    }
    const maxRes = reservePool(v, pay)
    const totalRes = (pay.costReserve ?? 0) + (pay.placeReserve ?? 0)
    if (totalRes > maxRes) {
        let drop = totalRes - maxRes
        const dPlace = Math.min(pay.placeReserve ?? 0, drop)
        pay.placeReserve = (pay.placeReserve ?? 0) - dPlace
        drop -= dPlace
        const dCost = Math.min(pay.costReserve ?? 0, drop)
        pay.costReserve = (pay.costReserve ?? 0) - dCost
    }
    const newNeeds = payingStageNeeds(v, pay)
    const costOver = payingStageFilled(pay, "cost") - newNeeds.cost
    if (costOver > 0) trimStage(pay, "cost", costOver)
    return true
}

function adjustPreludeCoreAllocation(
    v: GameView,
    pay: PayingState,
    effectId: string,
    sourceInstanceId: string | null,
    instanceId: string,
    delta: number,
): boolean {
    const spec = payingPreludeSpecs(v, pay).find((s) => s.effectId === effectId && s.sourceInstanceId === sourceInstanceId)
    if (!spec || spec.op !== "takeGrandwalkerCores") return false
    const maxForInst = spec.takeableById?.[instanceId] ?? 0
    const req = spec.requiredCores ?? 0
    if (maxForInst <= 0 || req <= 0) return false
    const list = (pay.preludeTargets ??= [])
    let entry = list.find((t) => t.effectId === effectId && (t.sourceInstanceId ?? null) === sourceInstanceId)
    if (!entry) {
        entry = { effectId, ...(sourceInstanceId !== null ? { sourceInstanceId } : {}), instanceIds: [], coreAllocations: [] }
        list.push(entry)
    }
    const allocs = (entry.coreAllocations ??= [])
    const existing = allocs.find((a) => a.instanceId === instanceId)
    const cur = existing?.count ?? 0
    const total = allocs.reduce((sum, a) => sum + a.count, 0)
    const next = Math.max(0, Math.min(maxForInst, cur + delta, cur + (req - total)))
    if (next === cur) return false
    if (next === 0) {
        entry.coreAllocations = allocs.filter((a) => a.instanceId !== instanceId)
    } else if (existing) {
        existing.count = next
    } else {
        allocs.push({ instanceId, count: next })
    }
    const newNeeds = payingStageNeeds(v, pay)
    const costOver = payingStageFilled(pay, "cost") - newNeeds.cost
    if (costOver > 0) trimStage(pay, "cost", costOver)
    return true
}

// 盤面のスピリットをクリックしたときの summonPrelude 選択切り替え（play.ts から呼ぶ）
export function togglePayPreludeByInstance(instanceId: string, side: "own" | "opponent"): boolean {
    const v = deps?.view()
    const pay = ui().paying
    if (!v || !pay || !payReducing(v, pay)) return false
    const spec = payingPreludeSpecs(v, pay).find((s) => s.side === side && s.candidateIds.includes(instanceId))
    if (!spec) return false
    if (spec.op === "takeGrandwalkerCores") {
        const allocs = preludeCoreAllocationsOf(spec, pay.preludeTargets)
        const cur = allocs.find((a) => a.instanceId === instanceId)?.count ?? 0
        const total = allocs.reduce((sum, a) => sum + a.count, 0)
        const maxForInst = spec.takeableById?.[instanceId] ?? 0
        const req = spec.requiredCores ?? 0
        const delta = cur < maxForInst && total < req ? 1 : -cur
        if (delta === 0 || !adjustPreludeCoreAllocation(v, pay, spec.effectId, spec.sourceInstanceId, instanceId, delta)) return false
        syncPlaceToSources(v, pay)
        updatePayUi(v, pay)
        return true
    }
    if (!togglePreludeSelection(v, pay, spec.effectId, spec.sourceInstanceId, instanceId)) return false
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
    return true
}

export function onPayStageClick(e: Event): void {
    const t = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-ps]")
    const pay = ui().paying
    const v = deps?.view()
    if (!t || !v || !pay || pay.step === undefined || (t as HTMLButtonElement).disabled) return
    const stage = pay.step
    const needs = payingStageNeeds(v, pay)
    const key = stage === "cost" ? "costReserve" : "placeReserve"
    switch (t.dataset.ps) {
        case "res+":
            if (canTakeMore(v, pay, stage) && paySourceSplitOf(pay, "reserve").normal < reservePool(v, pay) && (stage !== "cost" || (pay.costReserve ?? 0) + (pay.useSoulCore === true ? 1 : 0) < blockReserveCap(v, pay))) pay[key] = (pay[key] ?? 0) + 1
            break
        case "opp+":
            if (stage === "cost" && canTakeMore(v, pay, stage) && (pay.oppReserveCores ?? 0) < payingOppReserveMax(v, pay)) pay.oppReserveCores = (pay.oppReserveCores ?? 0) + 1
            break
        case "opp-":
            pay.oppReserveCores = Math.max(0, (pay.oppReserveCores ?? 0) - 1)
            break
        case "res-":
            pay[key] = Math.max(0, (pay[key] ?? 0) - 1)
            break
        case "soul-res":
            togglePayReserveSoulCore()
            return
        case "soul-fld-":
            if (pay.soulPayInstanceId !== undefined) togglePayFieldSoulCore(pay.soulPayInstanceId)
            return
        case "fld+":
            assignStagedCore(v, pay, String(t.dataset.id))
            return
        case "fld-": {
            const id = String(t.dataset.id)
            if ((stageField(pay, stage)[id] ?? 0) <= 0) break
            const left = (pay.assigned[id] ?? 0) - 1
            if (left > 0) pay.assigned[id] = left
            else delete pay.assigned[id]
            if (stage === "cost" && pay.costAssigned) {
                const c = (pay.costAssigned[id] ?? 0) - 1
                if (c > 0) pay.costAssigned[id] = c
                else delete pay.costAssigned[id]
            }
            break
        }
        case "reset":
            // ①では置くコアも空にする（残すと、リザーブを全部コストに使って置くコアを場から取る選び方ができない）
            if (stage === "cost") resetStage(pay, "place")
            resetStage(pay, stage)
            break
        case "toggle":
            pay.folded = !pay.folded
            break
        case "cancel":
            ui().paying = null
            deps?.rerender()
            return
        case "next":
            if (!payReducing(v, pay) && payingStageFilled(pay, "cost") === needs.cost && payingSoulCoreError(v, pay) === null && payingPreludeError(v, pay) === null && payingBlockFieldSatisfied(pay)) pay.step = "place"
            break
        case "back":
            if (stage === "cost" || needs.cost === 0) pay.reduceDone = false
            pay.step = "cost"
            break
        case "reduce-use":
            if (reduceUsed(v, pay) && payingPreludeError(v, pay) === null) finishReduce(v, pay)
            break
        case "reduce-skip":
            if (!reduceSkippable(v, pay)) break
            pay.preludeTargets = []
            pay.millDeckCount = 0
            finishReduce(v, pay)
            break
        case "submit":
            if (!payReducing(v, pay) && payingStageFilled(pay, "cost") === needs.cost && payingStageFilled(pay, "place") === needs.place && payingSoulCoreError(v, pay) === null && payingPreludeError(v, pay) === null && payingBlockFieldSatisfied(pay)) deps?.submitPaying()
            return
        case "prelude": {
            const effectId = String(t.dataset.effectId ?? "")
            const sourceInstanceId = t.dataset.sourceId ? String(t.dataset.sourceId) : null
            const id = String(t.dataset.id ?? "")
            togglePreludeSelection(v, pay, effectId, sourceInstanceId, id)
            break
        }
        case "prelude-core+":
        case "prelude-core-": {
            const effectId = String(t.dataset.effectId ?? "")
            const sourceInstanceId = t.dataset.sourceId ? String(t.dataset.sourceId) : null
            const id = String(t.dataset.id ?? "")
            adjustPreludeCoreAllocation(v, pay, effectId, sourceInstanceId, id, t.dataset.ps === "prelude-core+" ? 1 : -1)
            break
        }
        case "waiver":
            changePlace(pay, () => {
                delete pay.level
                delete pay.cores
                pay.placeSoulCore = true
                pay.useSoulCore = false
            })
            break
        case "mill": {
            const count = Number(t.dataset.mill)
            if (!Number.isInteger(count) || !payingMillDeckCountAffordable(v, pay, count)) return
            pay.millDeckCount = count
            const newNeeds = payingStageNeeds(v, pay)
            const costOver = payingStageFilled(pay, "cost") - newNeeds.cost
            if (costOver > 0) trimStage(pay, "cost", costOver)
            break
        }
    }
    syncPlaceToSources(v, pay)
    updatePayUi(v, pay)
}

// ---- 描画 ----

function btn(label: string, ps: string, opts: { id?: string; disabled?: boolean; on?: boolean; role?: "primary" | "ghost" } = {}): HTMLButtonElement {
    const b = document.createElement("button")
    b.dataset.ps = ps
    b.textContent = label
    if (opts.id !== undefined) b.dataset.id = opts.id
    if (opts.disabled) b.disabled = true
    if (opts.on) b.classList.add("selected")
    if (opts.role) b.dataset.btnRole = opts.role
    return b
}

function stepRow(minus: HTMLButtonElement, text: string, plus: HTMLButtonElement): HTMLElement {
    const row = document.createElement("div")
    row.className = "stepper-row"
    const readout = document.createElement("span")
    readout.className = "stepper-value"
    readout.textContent = text
    row.append(minus, readout, plus)
    return row
}

function div(cls: string, text?: string): HTMLDivElement {
    const d = document.createElement("div")
    d.className = cls
    if (text !== undefined) d.textContent = text
    return d
}

// ②の置き方の選択。《真界放》の置き方だけ（数は取ったコアで決まる。効果による召喚・配置も同じ）
function levelControls(v: GameView, pay: PayingState, needs: { cost: number; place: number }): HTMLElement[] {
    const out: HTMLElement[] = []
    const m = pay.forMeisai
    if (m?.placing === true) return out
    const cardId = payingCardId(v, pay)
    if (!summonLevelChoosable(v, pay) || cardId === undefined) return out
    const card = master(cardId)
    const reserve = v.players[v.you].reserve
    const field = payableFieldCores(v, cardId, pay.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : pay.fromTegamoto === true ? "tegamoto" : "hand")
    // Lv ごとのボタンは置かない（置く数と同じことを二重に出していた。2026-11-25 ユーザー指摘）
    // 《真界放》：[ソウルコア]1個だけで Lv2 にする置き方（2026-10-07 ユーザー裁定）は増減では選べないので残す
    if (card.levels.some((l) => l.soulCoreRequired === true) && v.players[v.you].soulCore?.zone === "reserve" && reserve + field >= needs.cost + 1) {
        const lvRow = div("pay-levels")
        lvRow.append(btn(tr`Lv2を[ソウルコア]で置く（1コア）`, "waiver", { on: pay.placeSoulCore === true && needs.place === 1 }))
        out.push(lvRow)
    }
    return out
}

function levelFor(v: GameView, pay: PayingState, placed: number): number {
    const card = master(payingCardId(v, pay)!)
    return [...summonLevels(v, v.you, card)].sort((a, b) => a.cores - b.cores).filter((l) => l.cores <= placed).at(-1)?.level ?? card.levels[0]?.level ?? 1
}

function vanishingNote(v: GameView, assigned: Record<string, number>): string {
    const names = battlers(v.players[v.you])
        .filter((sp) => !isWaiting(sp) && (assigned[sp.instanceId] ?? 0) > 0 && sp.cores - (assigned[sp.instanceId] ?? 0) < minLevelCores(master(sp.cardId)))
        .map((sp) => cardName(master(sp.cardId)))
    return names.length > 0 ? tr`⚠️ ${names.join("、")}が消滅します` : ""
}

// 見出し（#targeting-info に出す1行）
// 確定のボタンの文言（見出しにも使う）
function payVerb(v: GameView, pay: PayingState): string {
    if (pay.forBraveKeep !== undefined) return tr`残す`
    if (pay.forDetachBraveInstanceId !== undefined) return tr`分離`
    if (pay.forBlock !== undefined || pay.forAttack !== undefined || pay.forHandBurst === true || pay.forHandAbility !== undefined) return tr`決定`
    if (pay.forMeisai !== undefined && pay.forMeisai.placing !== true) return tr`決定`
    const id = payingCardId(v, pay)
    if (id === undefined) return tr`決定`
    const t = master(id).type
    if (t === "nexus") return tr`配置`
    if (t === "magic") return tr`決定`
    return tr`召喚`
}

export function payStageHeading(v: GameView, pay: PayingState): string {
    const id = payingCardId(v, pay)
    if (id === undefined) return ""
    const name = cardName(master(id))
    if (pay.forBraveKeep !== undefined) return tr`ブレイヴを残す：${name}`
    if (pay.forBlock !== undefined) return tr`ブロックのコスト：${name}`
    if (pay.forAttack !== undefined) return tr`アタックのコスト：${name}`
    if (pay.forHandBurst === true) return tr`バースト効果のコスト：${name}`
    if (pay.forHandAbility !== undefined) {
        const effectId = pay.forHandAbility.effectId
        return master(id).effects.some((e) => e.id === effectId && isChangeEntry(e)) ? tr`チェンジ：${name}` : tr`アクセル：${name}`
    }
    if (pay.forMeisai !== undefined && pay.forMeisai.placing !== true) return pay.forMeisai.effectCost ? tr`効果のコスト：${name}` : tr`【迷彩】のコスト：${name}`
    if (pay.fromTrash === true) return pay.asMagic === true ? tr`トラッシュから使用：${name}` : master(id).type === "nexus" ? tr`トラッシュから配置：${name}` : tr`トラッシュから召喚：${name}`
    if (pay.asMagic === true || master(id).type === "magic") return tr`マジック使用：${name}`
    return tr`${payVerb(v, pay)}：${name}`
}

// 支払いの前に、コストを減らす効果を使うかどうかと、その中身を決める欄。決めた後のコストで支払いの欄を開く
function renderReduceSheet(v: GameView, pay: PayingState, host: HTMLElement): void {
    const sheet = div("pay-sheet pay-reduce")
    const preludeSpecs = payingPreludeSpecs(v, pay)
    const preludeErr = payingPreludeError(v, pay)
    const millMax = payingMillDeckMax(v, pay)
    sheet.append(div("pay-stage-title", tr`コストを減らす効果を使いますか？`))
    // kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：召喚前に破壊・疲労させる対象を選ぶ
    if (preludeSpecs.length > 0) {
        const oppPid = v.you === "p1" ? "p2" : "p1"
        for (const spec of preludeSpecs) {
            const box = div("pay-mill-deck pay-prelude")
            box.append(div("pay-mill-label", trMessage(spec.prompt)))
            const row = div("pay-mill-row")
            if (spec.op === "takeGrandwalkerCores") {
                const allocs = preludeCoreAllocationsOf(spec, pay.preludeTargets)
                const total = allocs.reduce((sum, a) => sum + a.count, 0)
                const req = spec.requiredCores ?? 0
                const gws = v.players[oppPid].field.grandwalkers
                for (const cid of spec.candidateIds) {
                    const gw = gws.find((g) => g.instanceId === cid)
                    const name = gw ? cardName(master(gw.cardId)) : cid
                    const maxForInst = spec.takeableById?.[cid] ?? 0
                    const cur = allocs.find((a) => a.instanceId === cid)?.count ?? 0
                    const minus = btn("−", "prelude-core-", { id: cid, disabled: cur <= 0 })
                    const plus = btn("＋", "prelude-core+", { id: cid, disabled: cur >= maxForInst || total >= req })
                    minus.dataset.effectId = spec.effectId
                    plus.dataset.effectId = spec.effectId
                    if (spec.sourceInstanceId !== null) {
                        minus.dataset.sourceId = spec.sourceInstanceId
                        plus.dataset.sourceId = spec.sourceInstanceId
                    }
                    // 名前の下に −／＋ を並べる。名前と横に並べると、長い名前や2柱以上で＋が枠の外へ押し出された（2027-01-02 ユーザー指摘）
                    const stepper = div("stepper-row")
                    const value = document.createElement("span")
                    value.className = "stepper-value"
                    value.textContent = `${cur}／${maxForInst}`
                    stepper.append(minus, value, plus)
                    const item = div("pay-prelude-gw")
                    item.append(div("pay-prelude-gw-name", name), stepper)
                    row.append(item)
                }
                row.className = "pay-prelude-gws"
                box.append(row)
                if (total > 0 && total < req) {
                    box.append(div("pay-warn", tr`あと${req - total}個選んでください（使わない場合は0個に戻す）`))
                }
                sheet.append(box)
                continue
            }
            const chosen = preludeTargetOf(spec, pay.preludeTargets)
            const targetPid = spec.side === "own" ? v.you : oppPid
            const nexuses = nexusInstances(v.players[targetPid])
            const spirits = v.players[targetPid].field.spirits
            for (const cid of spec.candidateIds) {
                const inst = spirits.find((s) => s.instanceId === cid) ?? nexuses.find((n) => n.instanceId === cid)
                const trashCardId = spec.op === "moveCards" ? v.players[v.you].trashCards[Number(cid.slice("trash:".length))] : undefined
                const handCardId = spec.op === "discard" ? v.players[v.you].hand?.[Number(cid.slice("hand:".length))] : undefined
                const action = spec.effect.action
                const name = inst
                    ? cardName(master(inst.cardId))
                    : trashCardId !== undefined
                      ? cardName(master(trashCardId))
                      : handCardId !== undefined
                        ? cardName(master(handCardId))
                        : spec.op === "placeCores" && action?.type === "placeCores" && typeof action.count === "number"
                          ? tr`ライフのコア${action.count}個をトラッシュへ`
                          : cid
                const on = chosen.includes(cid)
                const detail =
                    spec.op === "fillAllReduction"
                        ? ""
                        : spec.reduceBy.kind === "targetCost" && inst
                        ? inst.isRested ? tr`(${instBaseCost(inst)}・疲)` : `(${instBaseCost(inst)})`
                        : inst
                          ? `(${inst.cores})`
                          : ""
                const disabled = !on && spec.maxCount > 1 && chosen.length >= spec.maxCount
                const b = btn(`${on ? "☑" : "☐"}${name}${detail}`, "prelude", { id: cid, on, disabled })
                b.style.padding = "0 6px"
                b.title = inst
                    ? spec.op === "fillAllReduction"
                        ? name
                        : spec.reduceBy.kind === "targetCost"
                        ? inst.isRested ? tr`${name}（コスト${instBaseCost(inst)}・疲労済）` : tr`${name}（コスト${instBaseCost(inst)}）`
                        : tr`${name}（コア${inst.cores}）`
                    : name
                b.dataset.effectId = spec.effectId
                if (spec.sourceInstanceId !== null) b.dataset.sourceId = spec.sourceInstanceId
                row.append(b)
            }
            box.append(row)
            sheet.append(box)
        }
    }

    // F12（BS33-019-1）：デッキ破棄でコスト軽減（0〜max、召喚できない枚数は選べない：Q5530）
    if (millMax > 0) {
        const millBox = div("pay-mill-deck")
        millBox.append(div("pay-mill-label", tr`デッキ破棄でコスト軽減（0〜${millMax}枚）`))
        const millRow = div("pay-mill-row")
        const currentMill = pay.millDeckCount ?? 0
        for (let n = 0; n <= millMax; n++) {
            const affordable = payingMillDeckCountAffordable(v, pay, n)
            const b = btn(n === 0 ? tr`0枚` : tr`${n}枚(-${n})`, "mill", { on: currentMill === n, disabled: !affordable })
            b.dataset.mill = String(n)
            millRow.append(b)
        }
        millBox.append(millRow)
        sheet.append(millBox)
    }
    if (preludeErr !== null) sheet.append(div("pay-hint pay-reason", trMessage(preludeErr)))
    sheet.append(div("pay-hint pay-reason pay-reduce-cost", tr`この選び方での支払い：${payingStageNeeds(v, pay).cost}個`))
    const skippable = reduceSkippable(v, pay)
    if (!skippable) sheet.append(div("pay-hint pay-reason", tr`使わないとコアが足りません`))
    const nav = div("pay-nav")
    const subNav = div("pay-sub-nav")
    subNav.append(btn(tr`やめる`, "cancel", { role: "ghost" }), btn(tr`使わない`, "reduce-skip", { disabled: !skippable, role: "ghost" }))
    nav.append(subNav, btn(tr`使って支払いへ`, "reduce-use", { disabled: !reduceUsed(v, pay) || preludeErr !== null, role: "primary" }))
    sheet.append(nav)
    host.append(sheet)
}

export function renderPayStageSheet(v: GameView, pay: PayingState, host: HTMLElement): void {
    const stage = pay.step
    if (stage === undefined) return
    if (payReducing(v, pay)) {
        renderReduceSheet(v, pay, host)
        return
    }
    const needs = payingStageNeeds(v, pay)
    const need = needs[stage]
    const filled = payingStageFilled(pay, stage)
    const costFilled = payingStageFilled(pay, "cost")
    const placeFilled = payingStageFilled(pay, "place")
    const verb = payVerb(v, pay)
    const millMax = payingMillDeckMax(v, pay)
    const preludeSpecs = payingPreludeSpecs(v, pay)
    const preludeErr = payingPreludeError(v, pay)
    const hasCostStage = needs.cost > 0 || millMax > 0 || preludeSpecs.length > 0
    const hasPlaceStage = needs.place > 0
    const mobile = mobileMq.matches
    const open = pay.folded !== true || !mobile
    const sheet = div(open ? "pay-sheet" : "pay-sheet pay-folded")
    const soulErr = payingSoulCoreError(v, pay)
    const follows = placeFollowsSources(v, pay)
    const placeText = follows && placeFilled >= needs.place
        ? tr`置くコア ${placeFilled}（Lv${levelFor(v, pay, placeFilled)}）`
        : tr`置くコア ${placeFilled}／${needs.place}`
    const ok = filled === need && soulErr === null && preludeErr === null && payingBlockFieldSatisfied(pay)
    const allOk = costFilled === needs.cost && placeFilled === needs.place && soulErr === null && preludeErr === null && payingBlockFieldSatisfied(pay)

    // スマホでたたんだときは1行の帯（左に数と短い不足理由、右に主ボタンと▴）。ソウルコア案内・補助ボタンは出さない
    if (!open) {
        const bar = div("pay-bar")
        const info = div("pay-bar-info")
        const counts = div("pay-bar-counts")
        if (hasCostStage || !hasPlaceStage) {
            const c = document.createElement("span")
            c.className = stage === "cost" ? "pay-bar-count active" : "pay-bar-count sub"
            c.textContent = tr`支払い ${costFilled}／${needs.cost}`
            counts.append(c)
        }
        if (hasPlaceStage) {
            const p = document.createElement("span")
            p.className = stage === "place" ? "pay-bar-count active" : "pay-bar-count sub"
            p.textContent = placeText
            counts.append(p)
        }
        info.append(counts)
        let noteText: string | null = null
        if (soulErr !== null) {
            noteText = soulErr
        } else if (preludeErr !== null) {
            noteText = preludeErr
        } else if (!payingBlockFieldSatisfied(pay)) {
            const fLack = (pay.forBlock?.fieldNeed ?? 0) - (sum(pay.assigned) + (pay.soulPayInstanceId !== undefined ? 1 : 0))
            noteText = tr`あと${fLack}個：場のカードを押す`
        } else if (stage === "cost") {
            if (costFilled < needs.cost) noteText = tr`あと${needs.cost - costFilled}個：場のカードを押す`
            else if (costFilled > needs.cost) noteText = tr`${costFilled - needs.cost}個多い`
        } else {
            if (placeFilled < needs.place) noteText = tr`あと${needs.place - placeFilled}個：場のカードを押す`
            else if (placeFilled > needs.place) noteText = tr`${placeFilled - needs.place}個多い`
            else if (costFilled < needs.cost) noteText = tr`支払いあと${needs.cost - costFilled}個`
            else if (costFilled > needs.cost) noteText = tr`支払い${costFilled - needs.cost}個多い`
        }
        if (noteText !== null) info.append(div("pay-bar-note", noteText))
        const actions = div("pay-bar-actions")
        if (stage === "cost" && hasPlaceStage) {
            actions.append(btn(tr`次へ`, "next", { disabled: !ok, role: "primary" }))
        } else {
            actions.append(btn(verb, "submit", { disabled: !allOk, role: "primary" }))
        }
        const expand = btn("▴", "toggle")
        expand.className = "pay-sheet-toggle"
        expand.setAttribute("aria-label", tr`広げる`)
        actions.append(expand)
        bar.append(info, actions)
        sheet.append(bar)
        host.append(sheet)
        return
    }

    // §8.4：自動支払いではソウルコアを使わないことを明示し、通常コアだけでは足りないがソウルコアで払える盤面では注意を出して手動選択へ誘う
    const soulSlot = div("pay-soul-slot")
    const pSoul = v.players[v.you].soulCore
    const normalTotal = reservePool(v, pay) + payInsts(v, pay).reduce((a, i) => a + usableOn(v, pay, i), 0)
    const soulCanHelp =
        pSoul?.zone === "reserve" || (pSoul?.zone === "instance" && fieldInsts(v).some((i) => i.instanceId === pSoul.instanceId))
    const totalNeed = needs.cost + needs.place
    if (pay.requiresSoulCore === true) {
        if (soulErr !== null) {
            soulSlot.classList.add("warn")
            soulSlot.innerHTML = `${soulInlineHtml()} ${soulErr}`
        } else {
            soulSlot.classList.add("info")
            soulSlot.innerHTML = `${soulInlineHtml()} ${tr`[ソウルコア]を支払いに含めています`}`
        }
    } else if (soulCanHelp && normalTotal < totalNeed && normalTotal + 1 >= totalNeed) {
        soulSlot.classList.add("warn")
        soulSlot.innerHTML = `${soulInlineHtml()} ${tr`通常コアだけでは足りません（自動支払いはソウルコア不使用）。ソウルコア札を選んで手動で支払ってください。`}`
    } else if (soulCanHelp) {
        soulSlot.classList.add("info")
        soulSlot.innerHTML = `${soulInlineHtml()} ${tr`自動支払いではソウルコアを使いません`}`
    } else {
        soulSlot.hidden = true
    }
    sheet.append(soulSlot)

    // 上部のサマリー：「支払い X／コスト」（召喚など置くコアが必要なときは「置くコア Y／N」も並べる）
    const summary = div("pay-summary")
    const toggle = btn(open ? tr`▾ たたむ` : tr`▴ 広げる`, "toggle")
    toggle.className = "pay-sheet-toggle"
    let togglePlaced = false
    const addMeter = (label: string, active: boolean): void => {
        const meter = div(active ? "pay-meter active" : "pay-meter sub")
        const title = document.createElement("span")
        title.className = "pay-stage-title"
        title.textContent = label
        meter.append(title)
        if (!togglePlaced) {
            meter.append(toggle)
            togglePlaced = true
        }
        summary.append(meter)
    }
    if (hasCostStage || !hasPlaceStage) {
        addMeter(tr`支払い ${costFilled}／${needs.cost}`, stage === "cost")
    }
    if (hasPlaceStage) {
        addMeter(placeText, stage === "place")
    }
    sheet.append(summary)

    if (open) {
        if (stage === "place") for (const c of levelControls(v, pay, needs)) sheet.append(c)

        const fields = stageField(pay, stage)
        const reserveTaken = (stage === "cost" ? pay.costReserve : pay.placeReserve) ?? 0
        const fieldTaken = sum(fields)
        const resSplit = paySourceSplitOf(pay, "reserve")
        const canTakeReserve = canTakeMore(v, pay, stage) && resSplit.normal < reservePool(v, pay) && (stage !== "cost" || (pay.costReserve ?? 0) + (pay.useSoulCore === true ? 1 : 0) < blockReserveCap(v, pay))
        // 「リザーブ 使う数／使える数」。使える数はもう一方の段で使った分を除く
        const reserveUsable = reservePool(v, pay) - ((stage === "cost" ? pay.placeReserve : pay.costReserve) ?? 0)
        // 使えるリザーブが無いときは −／＋ を出さない
        if (reserveUsable > 0) sheet.append(stepRow(btn("−", "res-", { disabled: reserveTaken <= 0 }), tr`リザーブ ${reserveTaken}／${reserveUsable}`, btn("＋", "res+", { disabled: !canTakeReserve })))
        else sheet.append(div("pay-hint pay-no-reserve", tr`リザーブ 0（使えるコアなし）`))
        // 手札などへ動くのを待っているカード（【超進化】で戻すスピリット）のコアは、場を押さなくてもここで取れる。
        // スマホでは広げた欄が自分の場を隠し、リザーブの分しか置けないように見えていた（2026-12-28 報告）
        const waitingInsts = fieldInsts(v).filter((i) => isWaiting(i) && usableOn(v, pay, i) > 0)
        for (const inst of waitingInsts) {
            const taken = fields[inst.instanceId] ?? 0
            const max = usableOn(v, pay, inst) - (paySourceSplitOf(pay, inst.instanceId).normal - taken)
            sheet.append(stepRow(
                btn("−", "fld-", { id: inst.instanceId, disabled: taken <= 0 }),
                tr`${cardName(master(inst.cardId))} ${taken}／${max}`,
                btn("＋", "fld+", { id: inst.instanceId, disabled: !canTakeMore(v, pay, stage) || taken >= max }),
            ))
        }
        // 相手リザーブ払い（BS36-016-2）：①で充当数を選ぶ。自分のコアを温存する選択もここでする
        const oppMax = stage === "cost" ? payingOppReserveMax(v, pay) : 0
        if (oppMax > 0) {
            const oppTaken = pay.oppReserveCores ?? 0
            sheet.append(stepRow(btn("−", "opp-", { disabled: oppTaken <= 0 }), tr`相手のリザーブ ${oppTaken}／${oppMax}`, btn("＋", "opp+", { disabled: !canTakeMore(v, pay, stage) || oppTaken >= oppMax })))
        }
        if (stage === "cost" && (pay.forBlock?.fieldNeed ?? 0) > 0) {
            sheet.append(div("pay-hint pay-reason", tr`うち ${pay.forBlock!.fieldNeed!} 個はフィールドのコアをトラッシュに置く（リザーブでは払えません）`))
        }
        // §8.4：リザーブのソウルコアを通常コアとは別の札として出し、選べるときだけ表示する
        if (soulCoreSelectableOn(v, pay, "reserve")) {
            const usedHere = stage === "cost" ? pay.useSoulCore === true : pay.placeSoulCore === true
            const chip = document.createElement("button")
            chip.className = "pay-soul-chip"
            chip.dataset.ps = "soul-res"
            if (usedHere) {
                chip.classList.add("selected")
                if (stage === "place") chip.classList.add("maintain")
            }
            // PC の幅で1行に収める（2026-12-18 ユーザー指摘で「使う（選択中）」をやめ、選択中は ✓ で示す）
            const stateLabel = `${usedHere ? "✓ " : ""}${stage === "place" ? tr`維持コアに置く` : tr`支払いに使う`}`
            chip.innerHTML = `${soulInlineHtml()} ${tr`リザーブのソウルコア：${stateLabel}`}`
            sheet.append(chip)
        }
        const list = div("pay-fields")
        for (const [id, n] of Object.entries(fields)) {
            const inst = payInsts(v, pay).find((i) => i.instanceId === id)
            if (!inst || waitingInsts.includes(inst)) continue
            const total = paySourceSplitOf(pay, id).normal
            const row = div("pay-field-row")
            const label = document.createElement("span")
            label.textContent = tr`${cardName(master(inst.cardId))}　−${n}（残 ${inst.cores - total}）`
            row.append(label, btn("−", "fld-", { id }))
            list.append(row)
        }
        // 盤面カードのソウルコアがこの段で選択中なら支払い元一覧に出す
        const soulFieldUsedHere =
            pay.soulPayInstanceId !== undefined &&
            ((stage === "cost" && pay.soulPayMode !== "maintain") || (stage === "place" && pay.soulPayMode === "maintain"))
        if (soulFieldUsedHere) {
            const sInst = fieldInsts(v).find((i) => i.instanceId === pay.soulPayInstanceId)
            if (sInst) {
                const row = div("pay-field-row")
                const label = document.createElement("span")
                label.innerHTML = `${soulInlineHtml()} ${tr`${cardName(master(sInst.cardId))}のソウルコア　−1`}`
                row.append(label, btn("−", "soul-fld-"))
                list.append(row)
            }
        }
        if (fieldTaken === 0 && !soulFieldUsedHere && canTakeMore(v, pay, stage)) list.append(div("pay-hint", tr`盤面を押してコアを選択`))
        sheet.append(list)
        const note = vanishingNote(v, pay.assigned)
        if (note) sheet.append(div("pay-warn", note))

        // 先に決めた「コストを減らす効果」を1行で出す（変えるときは「戻る」）
        if (stage === "cost" && hasReduceChoice(v, pay)) {
            sheet.append(div("pay-hint pay-reason pay-reduce-note", reduceUsed(v, pay) ? tr`コストを減らす効果：使う` : tr`コストを減らす効果：使わない`))
        }

        const discardNames = (pay.extraDiscardHandIndices ?? []).flatMap((i) => v.players[v.you].hand?.[i] ?? []).map((id) => cardName(master(id)))
        if (discardNames.length > 0) sheet.append(div("pay-hint pay-reason", extraCostExcludes(master(payingCardId(v, pay)!)) ? tr`追加コスト：${discardNames.join("・")}をゲームから除外` : tr`追加コスト：${discardNames.join("・")}を破棄`))
        if ((pay.extraExcludeTrashIndices ?? []).length > 0) {
            sheet.append(div("pay-hint pay-reason", tr`追加コスト：トラッシュのカード${pay.extraExcludeTrashIndices!.length}枚をゲームから除外`))
        }
        const payDiscardNames = pay.discardHandIndices.flatMap((i) => v.players[v.you].hand?.[i] ?? []).map((id) => cardName(master(id)))
        if (payDiscardNames.length > 0) sheet.append(div("pay-hint pay-reason", tr`手札破棄で支払い：${payDiscardNames.join("・")}を破棄（-${payDiscardNames.length}）`))

        // スマホのみ：【神速】疲労肩代わり（data-shinsokuassist）と破壊払い（data-payoff）を広げた支払い欄の中に出す（#targeting-info には出さない）
        if (mobile && stage === "cost") {
            const shinsokuCandidates = payingShinsokuAssistCandidates(v, pay)
            const payingCardIdNow = payingCardId(v, pay)
            const payOffOptions = payingCardIdNow === undefined || pay.payAllCost !== undefined ? [] : summonPayOffOptions(v, v.you, payingCardIdNow)
            if (shinsokuCandidates.length > 0 || payOffOptions.length > 0) {
                const assistList = div("pay-assist-list")
                const p = v.players[v.you]
                if (shinsokuCandidates.length > 0) {
                    const exactIds = new Set(
                        payingCardIdNow === undefined
                            ? []
                            : payAssistCandidates(v, v.you, { cardId: payingCardIdNow, flash: v.isFlashTiming })
                                  .filter((x) => x.exactPerCost === true)
                                  .map((x) => x.instanceId),
                    )
                    for (const c of shinsokuCandidates) {
                        const inst = fieldInsts(v).find((s) => s.instanceId === c.instanceId)
                        const name = inst ? cardName(master(inst.cardId)) : c.instanceId
                        const on = (pay.shinsokuAssistInstanceIds ?? []).includes(c.instanceId)
                        const over = !on && exactIds.has(c.instanceId) && needs.cost <= 0
                        const b = document.createElement("button")
                        b.dataset.shinsokuassist = c.instanceId
                        b.disabled = over
                        b.textContent = `${on ? "☑" : "☐"} ${tr`${name}を疲労させてコスト${c.discount}までを肩代わり`}`
                        assistList.append(b)
                    }
                }
                for (const o of payOffOptions) {
                    const inst = [...battlers(p), ...p.field.combinedBraves].find((s) => s.instanceId === o.targetInstanceId)
                    const name = inst ? cardName(master(inst.cardId)) : o.targetInstanceId
                    const on = pay.payOffInstanceId === o.targetInstanceId
                    const desc = o.payBy === "exhaust"
                        ? (o.treatAs === "fullReduction" ? tr`${name}を疲労させて軽減をすべて満たしたものとして扱う` : tr`${name}を疲労させてそのコストぶん支払ったものとして扱う`)
                        : (o.treatAs === "fullReduction" ? tr`${name}を破壊して軽減をすべて満たしたものとして扱う` : tr`${name}を破壊してそのコストぶん支払ったものとして扱う`)
                    const b = document.createElement("button")
                    b.dataset.payoff = o.targetInstanceId
                    b.textContent = `${on ? "☑" : "☐"} ${desc}`
                    assistList.append(b)
                }
                sheet.append(assistList)
            }
        }

        const reasons: string[] = []
        if (stage === "cost") {
            if (costFilled < needs.cost) reasons.push(tr`支払い：あと ${needs.cost - costFilled} 個`)
            else if (costFilled > needs.cost) reasons.push(tr`支払い：${costFilled - needs.cost} 個多い`)
        } else {
            if (costFilled < needs.cost) reasons.push(tr`支払い：あと ${needs.cost - costFilled} 個（「戻る」で調整）`)
            else if (costFilled > needs.cost) reasons.push(tr`支払い：${costFilled - needs.cost} 個多い（「戻る」で調整）`)
            if (placeFilled < needs.place) reasons.push(tr`置くコア：あと ${needs.place - placeFilled} 個`)
            else if (placeFilled > needs.place) reasons.push(tr`置くコア：${placeFilled - needs.place} 個多い`)
        }
        if (preludeErr !== null) reasons.push(trMessage(preludeErr))
        if (!payingBlockFieldSatisfied(pay)) reasons.push(tr`フィールドのコア：あと ${(pay.forBlock?.fieldNeed ?? 0) - (sum(pay.assigned) + (pay.soulPayInstanceId !== undefined ? 1 : 0))} 個（盤面を押して選択）`)
        for (const r of reasons) sheet.append(div("pay-hint pay-reason", r))
    }

    const nav = div("pay-nav")
    const pc = v.pendingChoice
    const inEffectSummon = effectSummonSheet(v, pay)
    const inEffectCostPay = pc?.pid === v.you && pc.effectCostPay !== undefined && pay.forMeisai !== undefined
    const appendDeclineOrCancel = (subNav: HTMLElement): void => {
        if (inEffectCostPay) {
            if (pc.optional === true) {
                const decline = document.createElement("button")
                decline.dataset.skipChoice = "1"
                decline.dataset.btnRole = "ghost"
                decline.textContent = pc.skipLabel !== undefined ? trMessage(pc.skipLabel) : (inEffectSummon ? tr`召喚しない` : tr`発動しない`)
                subNav.append(decline)
            }
        } else {
            subNav.append(btn(tr`やめる`, "cancel", { role: "ghost" }))
        }
    }
    if (mobile) {
        // スマホ（#962）：上の行に補助操作を横並び、下の行に決定（主ボタン）を全幅1つ。たたんだ間は主ボタンだけ
        if (open) {
            const subNav = div("pay-sub-nav")
            subNav.append(btn(tr`やり直す`, "reset", { role: "ghost" }))
            if (stage === "place" ? hasCostStage : hasReduceChoice(v, pay)) subNav.append(btn(tr`戻る`, "back", { role: "ghost" }))
            appendDeclineOrCancel(subNav)
            if (subNav.childElementCount > 0) nav.append(subNav)
        }
        if (stage === "cost" && hasPlaceStage) {
            nav.append(btn(tr`次へ`, "next", { disabled: !ok, role: "primary" }))
        } else {
            nav.append(btn(verb, "submit", { disabled: !allOk, role: "primary" }))
        }
    } else {
        // PC でも「やめる」「戻る」を決定ボタンと同じ欄の中に並べる（右下に離さない）
        const subNav = div("pay-sub-nav")
        subNav.append(btn(tr`やり直す`, "reset", { role: "ghost" }))
        if (stage === "place" ? hasCostStage : hasReduceChoice(v, pay)) subNav.append(btn(tr`戻る`, "back", { role: "ghost" }))
        appendDeclineOrCancel(subNav)
        if (subNav.childElementCount > 0) nav.append(subNav)
        if (stage === "cost" && hasPlaceStage) {
            nav.append(btn(tr`次へ`, "next", { disabled: !ok, role: "primary" }))
        } else {
            nav.append(btn(verb, "submit", { disabled: !allOk, role: "primary" }))
        }
    }
    sheet.append(nav)
    host.append(sheet)
}

// BS08ビクティム（handDiscard）：支払いの欄を開く前に破棄する手札を選ぶ帯（0枚可。PC・スマホ共通）
export function renderHandPickBar(pickedCount: number, maxCount: number, host: HTMLElement): void {
    const bar = div("hand-pick-bar pay-bar")
    const info = div("pay-bar-info")
    const counts = div("pay-bar-counts")
    const span = document.createElement("span")
    span.className = "pay-bar-count active"
    span.textContent = tr`破棄する手札 ${pickedCount}／${maxCount}`
    counts.append(span)
    info.append(counts, div("pay-bar-note", tr`手札を押して選ぶ（0枚可）`))
    const actions = div("pay-bar-actions")
    const done = document.createElement("button")
    done.dataset.extraDiscardDone = "1"
    done.dataset.btnRole = "primary"
    done.textContent = tr`この枚数で支払いへ`
    const cancel = document.createElement("button")
    cancel.dataset.extraDiscardCancel = "1"
    cancel.dataset.btnRole = "ghost"
    cancel.textContent = tr`やめる`
    actions.append(done, cancel)
    bar.append(info, actions)
    host.append(bar)
}
