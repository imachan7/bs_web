// ネクサスの種類（普通・創界神）が共通して持つ決まり。カードの効果ではなくルールなので、効果を無効にされても変わらない（Q632）。
// 種類を足すときはここに1行足す。カードの effects や個別の処理には書かない
import { isTenshin } from "./tenshin"
import type { CardInstance, EffectAction, EffectDef, FamilyFilter, GrandwalkerCoreTo, GrandwalkerEffectDef, GrandwalkerPick, GrandwalkerSkillDiscount, NexusKind, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer, EffectSourceContext } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { unknownCondition } from "../unknownCondition"
import { checkAuraCondition } from "./bp"
import { isSagaBrave } from "./sagaBrave"
import { countTegamotoCards } from "./cardPick"
import { coreRemovalAllowed, grandwalkerCoresProtected, normalCoresOn, normalReserveOf } from "./coreGate"
import { globalConstraintWindowOpen, hasGlobalConstraint, soulCoreToTrashBlocked, timedPlayerRules } from "./constraints"
import { entryActive } from "./effectStop"
import { matchesFamilyFilter } from "./keywordState"
import { battlers, bravesOf, currentLevel, effectSources, hasAtLeastColors, hostsOf, instColors, isOnlyColor, selfHostOf } from "./level"
import { cardNameContains, cardNameIs } from "./targetFilter"
import { canBeTargeted, isWaiting } from "./waiting"

export interface NexusKindRules {
    // 場の置き場。「ネクサス」を対象にする効果・【強襲】・コアの支払いは field.nexuses だけを見るので、
    // 別の置き場にあるカードには何も書かなくても届かない（Q599・Q602・Q607）
    zone: "nexuses" | "grandwalkers" | "creationStones"
    // 配置のときとメインステップにコアを置け、上のコアを移動・支払いに使え、「コア」を置く効果で置ける（Q605・Q607・Q630）
    coresMovable: boolean
    // 「ネクサス」「ネクサスのLv1コスト」と書いた効果を受ける（受けない種類は、いつでもコアを置かずに配置できる。Q599・Q601・Q606）
    takesNexusEffects: boolean
    // フィールドを離れるときの上のコアの行き先（Q629）
    coresOnLeave: "reserve" | "void"
}

const RULES: Record<NexusKind, NexusKindRules> = {
    normal: { zone: "nexuses", coresMovable: true, takesNexusEffects: true, coresOnLeave: "reserve" },
    grandwalker: { zone: "grandwalkers", coresMovable: false, takesNexusEffects: false, coresOnLeave: "void" },
    creationStone: { zone: "creationStones", coresMovable: false, takesNexusEffects: false, coresOnLeave: "void" },
}

// ネクサス以外（種類の欄が無い）には、種類による制限が無い
export function nexusKindRules(cardId: string): NexusKindRules {
    return RULES[card(cardId).nexusKind ?? "normal"]
}

type NexusZones<T> = { field: { nexuses: T[]; grandwalkers: T[]; creationStones: T[] } }

// 「自分のネクサスが3つ以上」「自分の白のネクサスがいる間」のように、数える・いる・あるで参照するときのネクサス（Q618・Q635・Q1391）。
// 効果の対象を選ぶときは使わない（創界神・創界石ネクサスは「ネクサス」を対象にした効果を受けない）
export function referencedNexuses<T = CardInstance>(player: NexusZones<T>): T[] {
    if (player.field.grandwalkers.length === 0 && player.field.creationStones.length === 0) return player.field.nexuses
    return [...player.field.nexuses, ...player.field.grandwalkers, ...player.field.creationStones]
}

// 場にいるネクサスの個体すべて。効果の発生源を回すとき・instanceId で個体を探すときに使う。
// 数えるときは referencedNexuses、対象を選ぶときは field.nexuses
export function nexusInstances<T = CardInstance>(player: NexusZones<T>): T[] {
    return referencedNexuses(player)
}

// 相手の増減（BS46-X08 Lv4：+3個、2体なら+6個／BS49-086 Lv2：赤/紫/白に+1個）を足した数。自分の変更（Set）より先に掛ける（Q19528・Q22990：【神技：4】→【神技：5/7】で【神技：1】化不可）
function skillCostAfterOpponent(board: Board, pid: PlayerId, self: CardInstance, printed: number, forTenshin = false): number {
    let cost = printed
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    for (const src of effectSources(board, opp)) {
        const srcLv = currentLevel(src).level
        for (const e of card(src.cardId).effects) {
            if (e.kind !== "grandwalkerSkillCostMod" || e.side !== "opponent") continue
            if (forTenshin && e.includeTenshin !== true) continue
            if (!entryActive(board, opp, src, e, srcLv)) continue
            if (e.name !== undefined && !cardNameIs(self, e.name)) continue
            if (e.colors !== undefined && !e.colors.some((c) => instColors(self).includes(c))) continue
            if (e.condition !== undefined && !checkAuraCondition(board, opp, e.condition, src)) continue
            if (e.phaseTurn !== undefined) {
                if (board.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && board.turnPlayer !== opp) continue
                if (e.phaseTurn.turn === "opponent" && board.turnPlayer === opp) continue
            }
            noteCoverage(e, "grandwalkerSkillCostMod")
            cost = Math.max(0, cost + e.delta)
        }
    }
    return cost
}

// grandwalkerSkillCostSet の一致一覧（G47-24：phaseTurn・oncePerTurn・selfOnly をここで一括判定する）
function matchingGrandwalkerSkillCostSets(
    board: Board,
    pid: PlayerId,
    self: CardInstance,
    printed: number,
    skillLevels?: number[] | null,
): { src: CardInstance; effect: Extract<ReturnType<typeof card>["effects"][number], { kind: "grandwalkerSkillCostSet" }> }[] {
    const out: { src: CardInstance; effect: Extract<ReturnType<typeof card>["effects"][number], { kind: "grandwalkerSkillCostSet" }> }[] = []
    const base = skillCostAfterOpponent(board, pid, self, printed)
    for (const src of effectSources(board, pid)) {
        const srcLv = currentLevel(src).level
        for (const e of card(src.cardId).effects) {
            if (e.kind !== "grandwalkerSkillCostSet") continue
            if (!entryActive(board, pid, src, e, srcLv)) continue
            if (e.selfOnly === true && src.instanceId !== self.instanceId) continue
            if (!cardNameIs(self, e.name)) continue
            if (e.from !== base) continue
            if (e.phaseTurn !== undefined) {
                if (board.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
                if (e.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
            }
            if (e.oncePerTurn === true && src.triggeredUsedTurn?.[e.id] === board.turn) continue
            if (skillLevels !== undefined) {
                if (skillLevels !== null && !skillLevels.includes(e.level)) continue
            } else {
                const matchingSkill = grandwalkerAbilities(board.players[pid], self, "skill")
                    .map((entry) => entry.effect)
                    .find(
                        (se): se is Extract<EffectDef, { kind: "activated" }> =>
                            se.kind === "activated" && printedSkillCount(se.action) === printed,
                    )
                if (matchingSkill !== undefined && matchingSkill.levels !== null && !matchingSkill.levels.includes(e.level)) continue
            }
            out.push({ src, effect: e })
        }
    }
    return out
}

// 【神技】の支払い時に消費すべき oncePerTurn つき grandwalkerSkillCostSet 一覧（G47-24・Q22946）
export function grandwalkerSkillCostSetOnceMatches(
    board: Board,
    pid: PlayerId,
    self: CardInstance,
    printed: number,
    skillLevels?: number[] | null,
): { src: CardInstance; effectId: string }[] {
    return matchingGrandwalkerSkillCostSets(board, pid, self, printed, skillLevels)
        .filter((m) => m.effect.oncePerTurn === true)
        .map((m) => ({ src: m.src, effectId: m.effect.id }))
}

// 【神技：N】/【転神：N】でボイドに置く数。printed は印刷された N。N を変える効果（BS44-075・BS45-090・BS46-X08・BS47-X07・BS49-086）と自身の割引（BS46-X11）はここで足す
export function grandwalkerSkillCost(
    board: Board,
    pid: PlayerId,
    self: CardInstance,
    printed: number,
    skillLevels?: number[] | null,
    discount?: GrandwalkerSkillDiscount,
    forTenshin = false,
): number {
    let cost = skillCostAfterOpponent(board, pid, self, printed, forTenshin)
    if (!forTenshin) {
        for (const { effect: e } of matchingGrandwalkerSkillCostSets(board, pid, self, printed, skillLevels)) {
            noteCoverage(e, "grandwalkerSkillCostSet")
            cost = e.to
        }
    }
    for (const src of effectSources(board, pid)) {
        const srcLv = currentLevel(src).level
        for (const e of card(src.cardId).effects) {
            if (e.kind !== "grandwalkerSkillCostMod" || e.side === "opponent") continue
            if (forTenshin && e.includeTenshin !== true) continue
            if (!entryActive(board, pid, src, e, srcLv)) continue
            if (e.name !== undefined && !cardNameIs(self, e.name)) continue
            if (e.colors !== undefined && !e.colors.some((c) => instColors(self).includes(c))) continue
            if (e.hostOnly && !hostsOf(board.players[pid], src).some((h) => h.instanceId === self.instanceId)) continue
            if (e.condition !== undefined && !checkAuraCondition(board, pid, e.condition, src)) continue
            if (e.phaseTurn !== undefined) {
                if (board.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
                if (e.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
            }
            noteCoverage(e, "grandwalkerSkillCostMod")
            cost = Math.max(Math.min(cost, e.min ?? 0), cost + e.delta)
        }
    }
    if (discount !== undefined) {
        if (discount.per !== "ownTegamoto") {
            const _exhaustive: never = discount.per
            throw new Error(`想定外の GrandwalkerSkillDiscount.per: ${String(_exhaustive)}`)
        }
        const matched = countTegamotoCards(board, pid, discount.pick)
        const reduce = Math.min(discount.max, matched * discount.amount)
        cost = Math.max(0, cost - reduce)
    }
    return cost
}

// 支払いに「このネクサスのコアN個をボイドに置く」を含む効果の、印刷された N。【神技】でなければ null
export function printedSkillCount(action: EffectAction): number | null {
    if (action.type === "pay") return printedSkillCount(action.cost)
    if (action.type === "grandwalkerCores") return action.count
    if (action.type !== "sequence") return null
    return action.actions.map(printedSkillCount).find((n) => n !== null) ?? null
}

// 支払いに「このネクサスのコアN個をボイドに置く」を含む効果の、自身の割引（G46-29）
export function printedSkillDiscount(action: EffectAction): GrandwalkerSkillDiscount | undefined {
    if (action.type === "pay") return printedSkillDiscount(action.cost)
    if (action.type === "grandwalkerCores") return action.discount
    if (action.type !== "sequence") return undefined
    return action.actions.map(printedSkillDiscount).find((d) => d !== undefined)
}

// この創界神ネクサスに効いている grandwalkerSkillCoreRedirect 一覧（WS-12・BS48-X07）。
// 合体中の神話ブレイヴの【ネクサス合体中】【神域】も含め、grandwalkerAbilities から1か所で集める
export function activeGrandwalkerSkillCoreRedirects(
    board: Board,
    pid: PlayerId,
    self: CardInstance,
): { src: CardInstance; effect: Extract<EffectDef, { kind: "grandwalkerSkillCoreRedirect" }> }[] {
    const out: { src: CardInstance; effect: Extract<EffectDef, { kind: "grandwalkerSkillCoreRedirect" }> }[] = []
    const selfLv = currentLevel(self).level
    for (const { source: src, effect: e } of grandwalkerAbilities(board.players[pid], self, "domain")) {
        if (e.kind !== "grandwalkerSkillCoreRedirect") continue
        if (!entryActive(board, pid, src, e, src.instanceId === self.instanceId ? selfLv : currentLevel(src).level, self)) continue
        if (e.phaseTurn !== undefined) {
            if (board.phase !== e.phaseTurn.phase) continue
            if (e.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
            if (e.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
        }
        if (e.condition?.grandwalkers !== undefined && matchingGrandwalkers(board, pid, e.condition.grandwalkers, self).length === 0) continue
        if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === board.turn) continue
        noteCoverage(e, "grandwalkerSkillCoreRedirect")
        out.push({ src, effect: e })
    }
    return out
}

// 【神技】/【転神】の支払いに使えるコア数。通常は[ソウルコア]を除く通常コアのみ（Q22727）だが、
// 自分のトラッシュへ振り替える効果（grandwalkerSkillCoreRedirect）が有効かつトラッシュ置きが禁止されていなければ[ソウルコア]も数える
export function grandwalkerSkillPayableCores(board: Board, pid: PlayerId, self: CardInstance): number {
    if (grandwalkerCoresProtected(board, pid, self, pid, "cost")) return 0
    const player = board.players[pid]
    const normals = normalCoresOn(player, self)
    const redirectMax = activeGrandwalkerSkillCoreRedirects(board, pid, self).reduce((sum, r) => sum + r.effect.maxCores, 0)
    if (redirectMax > 0 && !soulCoreToTrashBlocked(board, pid)) return self.cores
    return normals
}

// F55A-12（BS55-014）：条件に合う創界神ネクサスの【神技】を発揮するとき、持ち主のフィールド/リザーブからトラッシュへ追加で置くコア数（重複加算）。
// 【転神】には掛からない
export function grandwalkerSkillExtraCoreCount(board: Board, gwOwner: PlayerId, gw: CardInstance): number {
    let total = 0
    for (const srcPid of ["p1", "p2"] as PlayerId[]) {
        for (const src of effectSources(board, srcPid)) {
            const srcLv = currentLevel(src).level
            for (const e of card(src.cardId).effects) {
                if (e.kind !== "globalConstraint" || e.constraint.type !== "grandwalkerSkillExtraCost") continue
                if (!entryActive(board, srcPid, src, e, srcLv)) continue
                if (!globalConstraintWindowOpen(board, e, srcPid)) continue
                if (!matchesGrandwalker(board, gwOwner, gw, e.constraint.pick, null)) continue
                noteCoverage(e, "globalConstraint")
                total += e.constraint.count
            }
        }
    }
    return total
}

function fieldAndReservePayableToTrash(board: Board, pid: PlayerId): number {
    const player = board.players[pid]
    const soulBlocked = soulCoreToTrashBlocked(board, pid)
    let total = soulBlocked ? normalReserveOf(player) : player.reserve
    const soulMode = soulBlocked ? ("normalOnly" as const) : undefined
    for (const inst of [...battlers(player), ...player.field.nexuses]) {
        total += coreRemovalAllowed(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid, ...(soulMode ? { soulMode } : {}) })
    }
    return total
}

// [ソウルコア]はボイドに置けないので通常は数えない（Q22727）。exactPrintedCount=true のときは実効コストが印刷数と一致しなければ払えない（BS46-X09【神技：3/5】・Q19519・Q22989）
export function canPayGrandwalkerSkill(
    board: Board,
    pid: PlayerId,
    self: CardInstance,
    printed: number,
    discount?: GrandwalkerSkillDiscount,
    exactPrintedCount?: true,
    forTenshin = false,
): boolean {
    const player = board.players[pid]
    if (forTenshin && grandwalkerTenshinBlockedFor(board, pid)) return false
    const cost = grandwalkerSkillCost(board, pid, self, printed, undefined, discount, forTenshin)
    if (exactPrintedCount === true && cost !== printed) return false
    if (!player.field.grandwalkers.some((gw) => gw.instanceId === self.instanceId)) return false
    if (grandwalkerSkillPayableCores(board, pid, self) < cost) return false
    if (!forTenshin) {
        const extra = grandwalkerSkillExtraCoreCount(board, pid, self)
        if (extra > 0 && fieldAndReservePayableToTrash(board, pid) < extra) return false
    }
    return true
}

// 期間つき（BS50-094-2 の playerRule "grandwalkerTenshinCantActivateForPid"）：pid の創界神ネクサスすべてが【転神】を発揮できないか。
// 払えるかの判定（canPayGrandwalkerSkill の forTenshin）の1か所で見る
export function grandwalkerTenshinBlockedFor(board: Board, pid: PlayerId): boolean {
    return timedPlayerRules(board, pid).some((r) => r.type === "grandwalkerTenshinCantActivateForPid")
}

// この創界神ネクサスにまだ置けるコア数（上限 coreLimit を守る。Q22925）
export function grandwalkerCoreRoom(gw: CardInstance): number {
    const limit = card(gw.cardId).coreLimit
    return typeof limit === "number" ? Math.max(0, limit - gw.cores) : Infinity
}

// globalConstraint "grandwalkerCoreGainCap"（F5054-22・SD54-015-1）：
// この創界神ネクサスにこのターンまだ増やせるコア数の残り（制限が無ければ Infinity）。
// プレイヤー対象の制約なので、マジック等の効果を受けない創界神ネクサスにも掛かる（Q26657・Q26658）
export function grandwalkerCoreGainAllowance(board: Board, gwOwner: PlayerId, gw: CardInstance): number {
    let remaining = Infinity
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "grandwalkerCoreGainCap") continue
                if (!entryActive(board, sourcePid, source, effect, level)) continue
                if (!globalConstraintWindowOpen(board, effect, sourcePid)) continue
                if (effect.constraint.side !== "both" && sourcePid === gwOwner) continue
                noteCoverage(effect, "globalConstraint")
                const used = board.grandwalkerCoreGainThisTurn?.[gw.instanceId] ?? 0
                remaining = Math.min(remaining, Math.max(0, effect.constraint.max - used))
            }
        }
    }
    return remaining
}

// F5253-26（BS53-012・Q8311・Q29697）：actorPid が効果でボイドからこの創界神ネクサスにコアを増やせない状態か。
// プレイヤー対象の制約なので耐性では防げず、創界神へのコア+1（《神託》・効果配置）も含む
export function grandwalkerVoidCoreGainBlocked(board: Board, gwOwner: PlayerId, gw: CardInstance, actorPid: PlayerId): boolean {
    return hasGlobalConstraint(board, "noVoidCoreGainByEffect", (effect, srcPid) => {
        const c = effect.constraint
        if (c.type !== "noVoidCoreGainByEffect" || c.grandwalkerWithoutFamily === undefined) return false
        if (srcPid === actorPid) return false
        return !matchesFamilyFilter(board, gwOwner, gw, c.grandwalkerWithoutFamily)
    })
}

// この創界神ネクサスに今置けるコア数（カードの coreLimit と grandwalkerCoreGainCap の小さい方）
export function grandwalkerCoreCapacity(board: Board, gwOwner: PlayerId, gw: CardInstance): number {
    return Math.min(grandwalkerCoreRoom(gw), grandwalkerCoreGainAllowance(board, gwOwner, gw))
}

// G47-3（BS47-029 Lv2 floor:4／BS47-082 Lv5 floor:5）／W49-13（BS49-087 Lv1-2 floor:3）：
// pick に合う創界神ネクサスが、発生源の持ち主から見た相手の効果で下回れないコア下限
function grandwalkerCoreFloorByOpponent(board: Board, gwOwner: PlayerId, gw: CardInstance, actorPid: PlayerId): number {
    let maxFloor = 0
    for (const sourcePid of ["p1", "p2"] as const) {
        if (actorPid === sourcePid) continue
        for (const src of effectSources(board, sourcePid)) {
            const srcLv = currentLevel(src).level
            for (const e of card(src.cardId).effects) {
                if (e.kind !== "globalConstraint" || e.constraint.type !== "grandwalkerCoreFloorByOpponent") continue
                if (!entryActive(board, sourcePid, src, e, srcLv)) continue
                if (e.phase !== undefined && board.phase !== e.phase) continue
                if (e.turn === "own" && board.turnPlayer !== sourcePid) continue
                if (e.turn === "opponent" && board.turnPlayer === sourcePid) continue
                const pick = e.constraint.pick
                if (pick.side === "own" && gwOwner !== sourcePid) continue
                if (pick.side === "opponent" && gwOwner === sourcePid) continue
                if (!matchesGrandwalker(board, gwOwner, gw, pick, selfHostOf(board.players[sourcePid], src))) continue
                noteCoverage(e, "globalConstraint")
                if (e.constraint.floor > maxFloor) maxFloor = e.constraint.floor
            }
        }
    }
    return maxFloor
}

// この創界神ネクサスから to へ動かせるコア数。[ソウルコア]はボイドに置けないので数えない（Q22727）。
// 相手の効果による除去では grandwalkerCoreFloorByOpponent の下限を下回る分は取れない（G47-3）
export function grandwalkerTakeableCores(board: Board, gwOwner: PlayerId, gw: CardInstance, to: GrandwalkerCoreTo, actorPid: PlayerId, effectSource?: EffectSourceContext): number {
    if (grandwalkerCoresProtected(board, gwOwner, gw, actorPid, "effect", effectSource)) return 0
    const player = board.players[gwOwner]
    const base = to === "void" || (to === "ownTrash" && soulCoreToTrashBlocked(board, gwOwner)) ? normalCoresOn(player, gw) : gw.cores
    const floor = grandwalkerCoreFloorByOpponent(board, gwOwner, gw, actorPid)
    return floor > 0 ? Math.max(0, Math.min(base, gw.cores - floor)) : base
}

// takeGrandwalkerCores の alsoFromReserve:true で、リザーブから to へ動かせるコア数（G50-31・BS50-10thX03-4）。
// placeCores でリザーブからスピリットに置く既存の扱いと同じく、ボイド／ソウルコアトラッシュ禁止時以外は[ソウルコア]も含める
export function reserveTakeableForGrandwalkerPay(board: Board, owner: PlayerId, to: GrandwalkerCoreTo): number {
    const player = board.players[owner]
    if (to === "void" || (to === "ownTrash" && soulCoreToTrashBlocked(board, owner))) return normalReserveOf(player)
    return player.reserve
}

// takeGrandwalkerCores の支払い元ごとの取れるコア数と合計。起動可否の判定（payResolve）と実際の支払い（grandwalker/cores）が同じ関数を呼ぶ（G50-31）
export function grandwalkerPaySourcesAvailable(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "takeGrandwalkerCores" }>,
    self?: CardInstance | null,
    effectSource?: EffectSourceContext,
): { matches: { pid: PlayerId; inst: CardInstance }[]; takeables: number[]; reserveAvail: number; total: number } {
    const matches = matchingGrandwalkers(board, owner, action.pick, self)
    const takeables = matches.map((m) => grandwalkerTakeableCores(board, m.pid, m.inst, action.to, owner, effectSource))
    const reserveAvail = action.alsoFromReserve === true ? reserveTakeableForGrandwalkerPay(board, owner, action.to) : 0
    const total = takeables.reduce((a, b) => a + b, 0) + reserveAvail
    return { matches, takeables, reserveAvail, total }
}

// 創界神ネクサス1つが GrandwalkerPick に合うか。色・系統・カード名・Lv は場の今の値で見る。離れる待機中は外す
export function matchesGrandwalker(board: Board, gwPid: PlayerId, inst: CardInstance, pick: GrandwalkerPick, self?: CardInstance | null): boolean {
    if (isWaiting(inst)) return false
    // 「このネクサス」は、発生源が合体中のブレイヴなら合体先の創界神ネクサス（useGrandwalkerSkill の target:"self" と同じ読み方。BS52-CP07）
    const selfHost = self == null ? null : selfHostOf(board.players[gwPid], self)
    if (pick.self === true && (selfHost === null || inst.instanceId !== selfHost.instanceId)) return false
    if (pick.excludeSelf === true && selfHost !== null && inst.instanceId === selfHost.instanceId) return false
    if (pick.eventTarget === true) return false
    if (pick.tenshin === true && !isTenshin(inst)) return false
    if (pick.excludeName !== undefined && cardNameIs(inst, pick.excludeName)) return false
    if (pick.instanceIn !== undefined && !pick.instanceIn.includes(inst.instanceId)) return false
    const colors = instColors(inst)
    if (pick.color !== undefined) {
        const want = Array.isArray(pick.color) ? pick.color : [pick.color]
        if (!want.some((c) => colors.includes(c))) return false
    }
    if (pick.onlyColor !== undefined && !isOnlyColor(colors, pick.onlyColor)) return false
    if (pick.minColors !== undefined && !hasAtLeastColors(colors, pick.minColors)) return false
    if (pick.family !== undefined && !matchesFamilyFilter(board, gwPid, inst, pick.family)) return false
    if (pick.name !== undefined && !cardNameIs(inst, pick.name)) return false
    if (pick.nameIncludes !== undefined) {
        const needles = Array.isArray(pick.nameIncludes) ? pick.nameIncludes : [pick.nameIncludes]
        if (!needles.some((n) => cardNameContains(inst, n))) return false
    }
    if (pick.minCores !== undefined && inst.cores < pick.minCores) return false
    if (pick.maxCores !== undefined && inst.cores > pick.maxCores) return false
    if (pick.level !== undefined && currentLevel(inst).level !== pick.level) return false
    if (pick.combinedWithSagaBrave === true && !bravesOf(board.players[gwPid], inst).some((b) => isSagaBrave(b.cardId))) return false
    if (pick.uncombined === true && bravesOf(board.players[gwPid], inst).length > 0) return false
    return true
}

// 条件に合う創界神ネクサス上のコアの合計（EffectCounter と AuraCounter の grandwalkerCores 軸が共用する）
export function grandwalkerCoreTotal(board: Board, pid: PlayerId, pick: GrandwalkerPick): number {
    return matchingGrandwalkers(board, pid, pick).reduce((sum, m) => sum + m.inst.cores, 0)
}

// 「条件に合う創界神ネクサスがある間」（levelAs の condition）。発生源が合体中のブレイヴなら合体先を self にする（checkAuraCondition と同じ読み）
export function grandwalkersCondMet(board: Board, pid: PlayerId, source: CardInstance, pick: GrandwalkerPick): boolean {
    return matchingGrandwalkers(board, pid, pick, selfHostOf(board.players[pid], source)).length > 0
}

// 置く・使う・数える・いるの全部が読む共通の絞り込み
export function matchingGrandwalkers(board: Board, pid: PlayerId, pick: GrandwalkerPick, self?: CardInstance | null): { pid: PlayerId; inst: CardInstance }[] {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    const pids: PlayerId[] = pick.side === "own" ? [pid] : pick.side === "opponent" ? [opp] : [pid, opp]
    const out: { pid: PlayerId; inst: CardInstance }[] = []
    for (const p of pids) {
        for (const inst of board.players[p].field.grandwalkers) {
            if (matchesGrandwalker(board, p, inst, pick, self)) out.push({ pid: p, inst })
        }
    }
    return out
}

// heavyExhaust の alsoGrandwalkers の候補。疲労状態は対象にでき、重疲労状態は外す。
// 耐性の判定はサーバーと支払い判定で持つ情報が違うので呼び元が渡す
export function heavyExhaustableGrandwalkers(board: Board, pid: PlayerId, resisted: (gw: CardInstance) => boolean): CardInstance[] {
    return board.players[pid].field.grandwalkers.filter((g) => !g.heavyRested && canBeTargeted(board, g) && !resisted(g))
}

export interface GrandwalkerAbilityEntry {
    source: CardInstance
    host: CardInstance
    effect: EffectDef
    ability: "skill" | "domain" | null
}

// この創界神ネクサスが持つ【神技】／【神域】（自身の効果＋合体中の神話ブレイヴの【ネクサス合体中】効果）。
// ability を渡せばその種別だけに絞る。創界神ネクサスの ability を読む所はすべてここを通す（SAGA_BRAVE.md §6.1）
export function grandwalkerAbilities(
    player: BoardPlayer,
    gw: CardInstance,
    ability?: "skill" | "domain",
): GrandwalkerAbilityEntry[] {
    const out: GrandwalkerAbilityEntry[] = []
    for (const e of card(gw.cardId).effects) {
        const ab = ((e as GrandwalkerEffectDef).ability ?? null) as "skill" | "domain" | null
        if (ability !== undefined && ab !== ability) continue
        out.push({ source: gw, host: gw, effect: e, ability: ab })
    }
    if ((gw.braveRefs?.length ?? 0) === 0) return out
    for (const b of bravesOf(player, gw)) {
        for (const e of card(b.cardId).effects) {
            const wc = "whileCombined" in e ? e.whileCombined : undefined
            const hk = "hostKinds" in e ? e.hostKinds : undefined
            if (wc === undefined || !hk?.includes("grandwalker")) continue
            const ab = ((e as { ability?: "skill" | "domain" | null }).ability ?? null) as "skill" | "domain" | null
            if (ability !== undefined && ab !== ability) continue
            out.push({ source: b, host: gw, effect: e, ability: ab })
        }
    }
    return out
}

// host（創界神ネクサス）と発生源 source・effectId の組が【神技】か（自身または合体中の神話ブレイヴ）
export function isGrandwalkerSkillEntry(
    player: BoardPlayer,
    host: CardInstance,
    source: CardInstance,
    effectId: string,
): boolean {
    if (card(host.cardId).nexusKind !== "grandwalker") return false
    return grandwalkerAbilities(player, host, "skill").some(
        (x) => x.source.instanceId === source.instanceId && x.effect.id === effectId,
    )
}

// 解決中の効果が指定名の創界神ネクサスの【神技】か（G46-6・BS47-019／G47-9・BS47-041）。
// 合体中の神話ブレイヴが持つ【神技】も合体先の創界神ネクサスの【神技】として判定する
export function isGrandwalkerSkillEffect(
    board: Board,
    pid: PlayerId,
    cardId: string | undefined,
    effectDefId: string | undefined,
    gwName: string,
): boolean {
    if (cardId === undefined || effectDefId === undefined) return false
    const player = board.players[pid]
    for (const gw of player.field.grandwalkers) {
        if (card(gw.cardId).name !== gwName) continue
        if (grandwalkerAbilities(player, gw, "skill").some((x) => x.source.cardId === cardId && x.effect.id === effectDefId)) {
            return true
        }
    }
    // 解決の途中で創界神ネクサスが場を離れた場合のフォールバック（創界神自身の効果）
    const c = card(cardId)
    if (c.nexusKind !== "grandwalker" || c.name !== gwName) return false
    return c.effects.some((e) => e.id === effectDefId && e.kind === "activated" && (e as GrandwalkerEffectDef).ability === "skill")
}

// FW1-9（BS48-072）：pid の創界神ネクサスの【神技】が発揮できない状態か（【神域】・【転神】は止めない）。
// 継続効果（相手の globalConstraint "opponentGrandwalkerSkillCantActivate"）と
// 期間つき（B35-8・BSC35-039 の playerRule "grandwalkerSkillCantActivateForPid"）の両方をここ1か所で見る。
// すでに発揮している【神技】の持続効果は消えない（Q26222。発揮の入口だけを止める）。
// 画面のボタン（activation.ts）とサーバー検証（RuleValidator・useGrandwalkerSkill）が同じ判定を使う
export function grandwalkerSkillBlockedFor(board: Board, pid: PlayerId): boolean {
    if (timedPlayerRules(board, pid).some((r) => r.type === "grandwalkerSkillCantActivateForPid")) return true
    return hasGlobalConstraint(
        board,
        "opponentGrandwalkerSkillCantActivate",
        (effect, sourcePid) => sourcePid !== pid && globalConstraintWindowOpen(board, effect, sourcePid),
    )
}

// F55A-10（BS55-012(B)）：gw の【神域】が globalConstraint "grandwalkerDomainDisabled" で抑止されているか（【神技】【転神】《神託》は止めない）
export function grandwalkerDomainBlockedFor(board: Board, gwPid: PlayerId, gw: CardInstance): boolean {
    if (card(gw.cardId).nexusKind !== "grandwalker") return false
    return hasGlobalConstraint(
        board,
        "grandwalkerDomainDisabled",
        (effect, sourcePid, sourceInst) => {
            if (effect.constraint.type !== "grandwalkerDomainDisabled") return false
            if (!globalConstraintWindowOpen(board, effect, sourcePid)) return false
            return matchesGrandwalker(board, gwPid, gw, effect.constraint.pick, sourceInst)
        },
    )
}

// destroyGrandwalker 形② の候補絞り込み（payResolve と destroyGrandwalkerHandler の両方がここを通る）
export function matchesGrandwalkerDestroyFilter(
    board: Board,
    pid: PlayerId,
    gw: CardInstance,
    filter: null | { tenshinOnly: true } | { familyExclude: FamilyFilter } | { familyExclude: FamilyFilter; piercesTenshinOnly: true },
): boolean {
    if (filter === null) return true
    if ("tenshinOnly" in filter) return isTenshin(gw)
    if ("familyExclude" in filter) return !matchesFamilyFilter(board, pid, gw, filter.familyExclude)
    const _exhaustive: never = filter
    unknownCondition("destroyGrandwalker.filter", _exhaustive)
    return false
}
