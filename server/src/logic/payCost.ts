// コスト支払い（payCost / payCostWithSoul / payAutoPlan）
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { battlers } from "../../../shared/rules"
import type { GameState, PaySource, PlayerId } from "../type"
import { findBattler, findNexus, getCard, log } from "./GameState"
import { destroySpirit, vanishNexus } from "./removal"
import { moveSoulCore, normalReserveOf, soulCoreInReserve, soulCoreOnInstance, wouldDeplete } from "./soulCore"

export function payCost(
    state: GameState,
    pid: PlayerId,
    cost: number,
    paySources?: PaySource[],
    maintain = 0,
    paySoulCoreFromReserve?: boolean,
): number {
    return payCostWithSoul(state, pid, cost, paySources, maintain, paySoulCoreFromReserve).placedFromField
}

// 払うコストが無い召喚・配置では、場の[ソウルコア]をコストに使う指定を「置くコアに使う」に読み替える。
// 自動の計画と AI の手は必ず includeSoulCore で送るため。読み替えないと数だけ引かれ、所在が元の個体に残る（part1387 種1159519472）
export function fieldSoulToPlacedWhenFree(paySources: PaySource[] | undefined, cost: number): PaySource[] | undefined {
    if (cost >= 1) return paySources
    return paySources?.map(({ includeSoulCore, ...s }) => (includeSoulCore === true ? { ...s, soulCoreToMaintain: true as const } : s))
}

export function payCostWithSoul(
    state: GameState,
    pid: PlayerId,
    cost: number,
    paySources?: PaySource[],
    maintain = 0,
    // リザーブの[ソウルコア]をコスト支払い1個ぶんとして使う（行き先はトラッシュ。docs/design/SOULCORE.md 部品3）。
    // リザーブから支払いが1個以上あるときだけ消費される（フィールドで全額賄えたなら使われない）
    paySoulCoreFromReserve?: boolean,
): { placedFromField: number; soulTrashed: boolean } {
    const player = state.players[pid]
    let takenFromField = 0
    let soulPaidFromField = 0 // フィールドの[ソウルコア]をコスト（→トラッシュ）に使った個数
    let soulPlacedFromField = 0 // フィールドの[ソウルコア]を維持コア（→新しい個体）に使った個数
    let soulTrashed = false
    if (paySources && paySources.length > 0) {
        for (const src of paySources) {
            const inst = findBattler(player, src.instanceId) ?? findNexus(player, src.instanceId)
            if (!inst) continue
            // [ソウルコア]の使い分け（2026-10-06 ユーザー確認）:
            //  - includeSoulCore → コストとしてトラッシュへ
            //  - soulCoreToMaintain → 維持コア（置くコア）として新しい個体の上へ。
            //    ここでは一旦リザーブへ移し、placeSummonedSpirit が placeSoulCoreOnSummoned で
            //    新しい個体へ移す（転召で中断しても不変条件が保たれる）
            const soulOnSrc = soulCoreOnInstance(player, src.instanceId)
            const soulToCost = soulPaidFromField === 0 && soulPlacedFromField === 0 && (src.includeSoulCore === true || (src.soulCoreToMaintain === true && maintain < 1)) && soulOnSrc && cost >= 1 ? 1 : 0
            const soulToMaintain = soulPaidFromField === 0 && soulPlacedFromField === 0 && src.soulCoreToMaintain === true && soulOnSrc && maintain >= 1 && !soulToCost ? 1 : 0
            const soulUnit = soulToCost + soulToMaintain
            const paid = Math.min(src.count, inst.cores)
            inst.cores -= paid - soulUnit
            if (soulToCost > 0) {
                if (moveSoulCore(player, { zone: "trash" }, inst)) soulTrashed = true
                log(state, `${player.name}は${getCard(inst.cardId).name}の[ソウルコア]をコストの支払いに使った。`)
            }
            if (soulToMaintain > 0) {
                moveSoulCore(player, { zone: "reserve" }, inst)
                log(state, `${player.name}は${getCard(inst.cardId).name}の[ソウルコア]を置くコアに使う。`)
            }
            soulPaidFromField += soulToCost
            soulPlacedFromField += soulToMaintain
            takenFromField += paid
        }
    }
    // フィールドから取ったコアはコスト優先で充当し、余りを置くコアへ（上限は maintain）。
    // 維持コア行きの[ソウルコア]（soulPlacedFromField）はコストに充当しない
    // リザーブの[ソウルコア]をコストに使う指定なら、コスト1個ぶんはそれに空けて、フィールドのぶんを置くコアへ回す。
    // 空けないと[ソウルコア]が使われず、置くコアとして所在の記録なしに引かれ、次の《煌臨》でリザーブが -1 になる（2026-12-28 報告）
    const soulCostSlot = paySoulCoreFromReserve === true && cost >= 1 && soulCoreInReserve(player) && takenFromField < cost + maintain ? 1 : 0
    const costFromField = Math.min(takenFromField - soulPlacedFromField, cost - soulCostSlot)
    const placedFromField = Math.min(takenFromField - costFromField, maintain)
    const costFromReserve = cost - costFromField
    // リザーブの[ソウルコア]は moveSoulCore が reserve-1/trash+1（コスト1個ぶん）を担当するので、下の2行はそのぶんを差し引いた通常コアの支払い
    // 指定が無くても、通常コアだけで足りなければ[ソウルコア]も払ったと記録する（手札のカードの使用にかかる税を先に払うと、残りの通常コアがコストに足りなくなる）
    const useSoulFromReserve = costFromReserve >= 1 && soulCoreInReserve(player) && (paySoulCoreFromReserve === true || costFromReserve > normalReserveOf(player))
    if (useSoulFromReserve) {
        if (moveSoulCore(player, { zone: "trash" })) soulTrashed = true
        log(state, `${player.name}はリザーブの[ソウルコア]をコストの支払いに使った。`)
    }
    player.reserve -= costFromReserve - (useSoulFromReserve ? 1 : 0)
    // [ソウルコア]（リザーブ由来・フィールド由来のどちらも）のぶんは moveSoulCore が trashCores に足しているため引く
    player.trashCores += costFromField + costFromReserve - (useSoulFromReserve ? 1 : 0) - soulPaidFromField
    // 置くコアに回りきらなかった余剰はリザーブへ戻す（validate 側で弾いているので通常は0）
    const surplus = takenFromField - costFromField - placedFromField
    if (surplus > 0) player.reserve += surplus
    if (takenFromField > 0) {
        const placedNote = placedFromField > 0 ? `（うち${placedFromField}個は置くコアに充当）` : ""
        log(state, `${player.name}はフィールドのコア${takenFromField}個を含めて支払った。${placedNote}`)
    }
    // 支払いがすべて終わってから維持コア割れを消滅させる（ネクサスもLvコスト上昇中は消滅する。自分の支払いなので原因は pid）
    if (paySources) {
        for (const src of paySources) {
            const inst = findBattler(player, src.instanceId)
            // 破壊待機の個体のコアを0個にしたら消滅待機に切り替える（CONFIRMED_RULES 19行目）
            if (inst && (!isTrashWaiting(inst) || inst.waiting?.kind === "destroy") && wouldDeplete(state, pid, inst)) {
                destroySpirit(state, pid, inst.instanceId, "deplete", { ownerAction: true })
                continue
            }
            const nx = findNexus(player, src.instanceId)
            if (nx && !isTrashWaiting(nx) && wouldDeplete(state, pid, nx)) {
                vanishNexus(state, pid, nx.instanceId, pid)
            }
        }
    }
    return { placedFromField, soulTrashed }
}

// 自動の計画（summonPayPlan 等）でコストと置くコアを払う共通の入口。
// 計画がリザーブの[ソウルコア]を使うとき、置くコア（maintain）が1個以上あれば
// コストとしてトラッシュへ送らず維持コアに回す（SOULCORE.md §2。呼び出し側は
// reserve から maintain - placedFromField - 1 を引き、召喚した個体へ
// placeSoulCoreOnSummoned で置く）。置くコアが無ければコストとしてトラッシュへ。
// 戻り値 placedFromField は置くコアのうちフィールドから賄えた数（payCost と同じ）
export function payAutoPlan(
    state: GameState,
    pid: PlayerId,
    cost: number,
    maintain: number,
    plan: { paySources: PaySource[]; soulFromReserve: boolean },
    soulForCost = false,
): { placedFromField: number; soulMaintain: boolean; soulTrashed: boolean } {
    // 計画がフィールドの[ソウルコア]を使うときも、置くコアがあれば維持コアに回す（リザーブのときと同じ。自動の計画は印を必ず includeSoulCore で付ける）。
    // payCost がいったんリザーブへ移すので、置くコアに数えたうちの1個はリザーブの[ソウルコア]として返す
    const soulFromField = !soulForCost && maintain >= 1 && plan.paySources.some((s) => s.includeSoulCore === true)
    const paySources = soulFromField
        ? plan.paySources.map(({ includeSoulCore, ...s }) => (includeSoulCore === true ? { ...s, soulCoreToMaintain: true as const } : s))
        : plan.paySources
    const soulMaintain = soulFromField || (!soulForCost && plan.soulFromReserve && maintain >= 1)
    const { placedFromField, soulTrashed } = payCostWithSoul(state, pid, cost, paySources, maintain, soulMaintain ? false : plan.soulFromReserve)
    return { placedFromField: placedFromField - (soulFromField ? 1 : 0), soulMaintain, soulTrashed }
}
