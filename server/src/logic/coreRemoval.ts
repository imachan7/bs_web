// 効果によるコアの除去（取り除ける上限・下限・ボーナス）
import type { CardInstance, CardType, Color, GameState, PlayerId } from "../type"
import { currentLevel, findBattler, getCard, log, instMinLevelCores, opponentOf } from "./GameState"
import { wouldDeplete, soulCoreOnInstance, moveSoulCore, normalCoresOn } from "./soulCore"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import type { Pierce } from "../../../shared/rules"
import { instKind, battlers, bravesOf, coresToOpponentReserveGoToTrash, effectSources, matchesTarget, pierces, spiritHasKeywordOrLabel } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { noteCoverage } from "../../../shared/coverage"
import { isResisted, checkExhaustOnCoreChange, countEffectCounter } from "./EffectModules"
import { boardResistanceAgainst } from "../../../shared/rules/resistance"
import { coreRemovalAllowed, planCoreRemovalTake } from "./coreGate"
import { coreFloorPayFor } from "./state/coreFloorPay"
import { vanishSaveFor } from "./state/vanishSave"
import type { VanishPayAnswer } from "./state/vanishSave"
import { notifySpiritCoresRemovedByOpponent } from "./triggers"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { leavesNothingBehind } from "./keywords/bunshin"
import { destroySpirit } from "./removal"
import { lastVanishedOf, recordVanished } from "./record"

// removeCores の soulCore（#1608）の受け渡し。exclude＝[ソウルコア]はその場に残す／nonSoulTo＝通常コアだけ行き先を振り替える（[ソウルコア]は本来の行き先へ）
export interface SoulCoreRemovalOpts {
    exclude?: true
    nonSoulTo?: "reserve" | "trash" | "void"
}

// コアを取り除く原因（#1641）。効果による除去は発生源（種別・色・個体・範囲）を必須で持ち、
// 入口（removeCores 系）で盤面耐性を見る。自分の効果による移動は ownMove で、
// 相手限定の耐性を通さないことが型で明示される。コスト支払い・手動操作・ルール処理は
// この入口を通らない（直接代入の棚卸しは PR 本文）
export type CoreRemovalCause =
    | {
          kind: "effect"
          actorPid: PlayerId
          sourceType: CardType | undefined
          sourceColors: Color[] | undefined
          sourceInstanceId: string | undefined
          sourceCardId: string | undefined
          extraSourceTypes: CardType[] | undefined
          scope: "targeted" | "area"
          pierce?: Pierce
          suppressVanishedOwnEffects?: true // 消滅で発揮しない（BSC34-X02-2）。この原因のコア除去で消滅した個体自身の『消滅時』・『フィールドに残る』を出さない
      }
    | { kind: "ownMove"; actorPid: PlayerId }

// 消滅（deplete）の destroySpirit へ渡す文脈。この原因の消滅なら個体自身の効果を出さない印を、【影武者】の印と合わせて渡す
type VanishContext = Parameters<typeof destroySpirit>[4]
function vanishContextOf(cause: CoreRemovalCause, byKagemushaEffect: boolean | undefined): VanishContext {
    const suppress = cause.kind === "effect" && cause.suppressVanishedOwnEffects === true
    if (!suppress && byKagemushaEffect !== true) return undefined
    return { ...(byKagemushaEffect === true ? { byKagemushaEffect: true as const } : {}), ...(suppress ? { suppressOwnEffects: true as const } : {}) }
}

// 入口の最後の砦：相手の効果によるコア除去が盤面耐性で防がれるなら理由を返す。
// 候補側の絞り込み（canTakeCoresFrom 等）は残す（二重判定）。
// 迷彩・円卓の支払いは対象確定の関門の仕事で、ここでは resistanceAgainst を呼ばない
function coreRemovalResistance(state: GameState, ownerPid: PlayerId, inst: CardInstance, cause: CoreRemovalCause): string | null {
    if (cause.kind !== "effect" || cause.actorPid === ownerPid) return null
    const resisted = boardResistanceAgainst(state, ownerPid, inst, {
        op: "coreRemove",
        scope: cause.scope,
        actorPid: cause.actorPid,
        ...(cause.sourceType !== undefined ? { sourceType: cause.sourceType } : {}),
        ...(cause.extraSourceTypes !== undefined ? { extraSourceTypes: cause.extraSourceTypes } : {}),
        ...(cause.sourceColors !== undefined ? { sourceColors: cause.sourceColors } : {}),
        ...(cause.sourceInstanceId !== undefined ? { sourceInstanceId: cause.sourceInstanceId } : {}),
        ...(cause.sourceCardId !== undefined ? { sourceCardId: cause.sourceCardId } : {}),
        ...(cause.pierce !== undefined ? { pierce: cause.pierce } : {}),
    })
    return resisted ? resisted.label : null
}

// 相手のスピリットからコアを奪う効果が、そのスピリットに届くか（＝耐性で弾かれないか）。
// 範囲でまとめて奪う効果は候補を自前で走査するため pickEnemyByBp 等の経路を通らず、【装甲】を素通りしていた（2026-08-10 修正）。
// 現在は耐性の唯一の入口（resistanceAgainst）へ委譲している。新しく書くハンドラは resistanceAgainst を直接呼んでよい
export function canTakeCoresFrom(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    actorPid: PlayerId,
    srcColors?: Color[],
    srcType?: CardType,
    pierce?: Pierce,
): boolean {
    const srcInstId = state.currentEffectSource?.pid === actorPid ? state.currentEffectSource.instanceId : undefined
    return !isResisted(state, ownerPid, inst, {
        op: "coreRemove",
        scope: "area",
        actorPid,
        ...(srcInstId !== undefined ? { sourceInstanceId: srcInstId } : {}),
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
        ...(pierce !== undefined ? { pierce } : {}),
    })
}

// 効果で取り除ける上限（取り除けない系の禁止・バトル中の保護・下限をすべて見る）。actorPid 省略＝持ち主自身
// desired＝この除去で取り除こうとするコアの数（ボーナス込み）。coreFloorByPay（BS24-022）の床は、
// ほかの下限・保護だけで下回らないと判明しているときは払わせない（無駄な支払い）
function effectCoreCap(state: GameState, ownerPid: PlayerId, inst: CardInstance, actorPid: PlayerId | undefined, srcType: CardType | undefined, toReserve = false, desired = inst.cores, floorPayAnswer: boolean | undefined = undefined, pierce?: Pierce): number {
    const cap = coreRemovalAllowed(state, { ownerPid, target: inst, amount: inst.cores, cause: "effect", actorPid: actorPid ?? ownerPid, sourceType: srcType, ...(toReserve ? { toReserve: true as const } : {}), ...(pierce !== undefined ? { pierce } : {}) })
    if (pierces(pierce, null, getCard(inst.cardId).type)) return cap
    if (cap <= inst.cores - instMinLevelCores(inst)) return cap
    const payFloor = coreFloorPayFor(state, ownerPid, inst, desired, actorPid, srcType, floorPayAnswer)
    return payFloor > 0 ? Math.min(cap, Math.max(0, inst.cores - payFloor)) : cap
}

// コアを取り除き、維持コア（Lv1）を下回ったら消滅させる。
// actorPid: このコア除去を引き起こした実行者（省略時は通知なし）。actorPid !== ownerPid のときフィールドイベント「ownSpiritCoresRemovedByOpponent」を発火する
export function removeCores(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    count: number,
    cause: CoreRemovalCause,
    // §1.3の持ち主選択で[ソウルコア]を含める答えが戻ってきたとき（ソウルコア1個ぶんも移す。案A-outsideのため数値には含めない）
    includeSoul?: boolean,
    // 行き先がライフのとき（リザーブを経由するだけ）。「リザーブに置かれない」保護と opponentSpiritCoresToReserve の対象にしない
    viaLife?: boolean,
    // coreFloorByPay の確認（actions/removeCores.ts）への持ち主の答え。undefined＝確認を出せる地点を通らない経路
    floorPayAnswer?: boolean,
    // vanishSaveByPay（BS24-038）の確認（置くコアの数。0＝消滅）への持ち主の答え。undefined＝確認を出せる地点を通らない経路
    vanishPayAnswer?: VanishPayAnswer,
    byKagemushaEffect?: boolean,
    onSoulCoreTrashed?: (pid: PlayerId) => void,
    soulOpts?: SoulCoreRemovalOpts,
): number {
    // 戻り値＝**実際に取り除けた数**。バトル中の保護やコア下限で減る場合があるため、呼び出し側が残数を数えるときは必ずこれを使う
    const actorPid = cause.actorPid
    const srcType = cause.kind === "effect" ? cause.sourceType : undefined
    const pierce = cause.kind === "effect" ? cause.pierce : undefined
    const resisted = coreRemovalResistance(state, ownerPid, inst, cause)
    if (resisted) {
        log(state, `${getCard(inst.cardId).name}は効果を受けなかった（${resisted}）。`)
        return 0
    }
    const player = state.players[ownerPid]
    const levelBefore = currentLevel(inst).level
    // coreReturnBonus：効果でリザーブへ置かれるコアの数を+する（両陣営の発生源が効く）。元のコア数を超えては取れないので inst.cores で頭打ちにする
    const bonus = coreReturnBonusFor(state, ownerPid, false, cause)
    if (bonus > 0 && inst.cores > count) {
        log(state, `リザーブに置かれるコアが${Math.min(bonus, inst.cores - count)}個追加された。`)
    }
    // coreFloorByCost：有効なら、このカードのコストを下回るまでは取り除けない
    const allowed = effectCoreCap(state, ownerPid, inst, actorPid, srcType, !viaLife, count + bonus, floorPayAnswer, pierce)
    // リザーブ行きがトラッシュへ振り替わる場合は、opponentNoSoulCoreToTrash の間[ソウルコア]を除く
    const redirectSourceEarly =
        cause.kind === "effect"
            ? {
                  pid: cause.actorPid,
                  ...(cause.sourceInstanceId !== undefined ? { inst: findBattler(state.players[cause.actorPid], cause.sourceInstanceId) ?? null } : {}),
                  ...(cause.sourceInstanceId !== undefined ? { instanceId: cause.sourceInstanceId } : {}),
                  ...(cause.sourceCardId !== undefined ? { cardId: cause.sourceCardId } : {}),
                  ...(state.currentEffectSource?.effectDefId !== undefined ? { effectDefId: state.currentEffectSource.effectDefId } : {}),
              }
            : undefined
    const soulWouldTrash = coresToOpponentReserveGoToTrash(state, ownerPid, srcType, redirectSourceEarly) && soulCoreToTrashBlocked(state, ownerPid)
    // 通常コアの上限と[ソウルコア]の可否を1箇所（planCoreRemovalTake）で決める（BS41-031 の exceptSoulCore 対応）
    const take = planCoreRemovalTake(
        state,
        { ownerPid, target: inst, amount: count + bonus, cause: "effect", actorPid: actorPid ?? ownerPid, sourceType: srcType, ...(!viaLife ? { toReserve: true as const } : {}), ...(pierce !== undefined ? { pierce } : {}) },
        { includeSoul, excludeSoul: soulOpts?.exclude === true || viaLife === true || soulWouldTrash, maxTotal: allowed },
    )
    const includeSoulUnit = take.soul
    const soulUnits = includeSoulUnit ? 1 : 0
    const removed = take.total
    inst.cores -= take.normal
    // coresToOpponentReserveGoToTrash：本来リザーブへ置かれるはずのコアを、発生源の持ち主から見た相手（＝ownerPid）のトラッシュへ振り替える
    const coreRedirectSource =
        cause.kind === "effect"
            ? {
                  pid: cause.actorPid,
                  ...(cause.sourceInstanceId !== undefined ? { inst: findBattler(state.players[cause.actorPid], cause.sourceInstanceId) ?? null } : {}),
                  ...(cause.sourceInstanceId !== undefined ? { instanceId: cause.sourceInstanceId } : {}),
                  ...(cause.sourceCardId !== undefined ? { cardId: cause.sourceCardId } : {}),
                  ...(state.currentEffectSource?.effectDefId !== undefined ? { effectDefId: state.currentEffectSource.effectDefId } : {}),
              }
            : undefined
    const redirectToTrash = removed > 0 && coresToOpponentReserveGoToTrash(state, ownerPid, srcType, coreRedirectSource)
    if (includeSoulUnit && moveSoulCore(player, { zone: redirectToTrash ? "trash" : "reserve" })) {
        onSoulCoreTrashed?.(ownerPid)
    }
    if (soulOpts?.nonSoulTo !== undefined && !redirectToTrash) {
        // 通常コアだけ振り替え先へ（[ソウルコア]は上の moveSoulCore でリザーブへ済み）
        if (soulOpts.nonSoulTo === "trash") player.trashCores += removed - soulUnits
        else if (soulOpts.nonSoulTo === "reserve") player.reserve += removed - soulUnits
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}からコア${removed}個を取り除き、[ソウルコア]以外を${soulOpts.nonSoulTo === "void" ? "ボイド" : soulOpts.nonSoulTo === "trash" ? "トラッシュ" : "リザーブ"}に置いた。`,
        )
    } else if (redirectToTrash) {
        player.trashCores += removed - soulUnits
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}からコア${removed}個を取り除き、リザーブの代わりにトラッシュに置いた。`,
        )
    } else {
        player.reserve += removed - soulUnits
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}からコア${removed}個を取り除いた。`,
        )
    }
    if (removed > 0) checkExhaustOnCoreChange(state, ownerPid, inst, { viaEffect: true, isRemoval: true })
    if (wouldDeplete(state, ownerPid, inst)) {
        // vanishSaveByPay で残ったときは消滅待機にしない（コアの除去自体は起きているので、下の通知・発火はそのまま流す）
        if (!vanishSaveFor(state, ownerPid, inst, actorPid, srcType, vanishPayAnswer)) {
            destroySpirit(state, ownerPid, inst.instanceId, "deplete", vanishContextOf(cause, byKagemushaEffect), includeSoulUnit ? { soulCoreAtLeave: true } : undefined) // [ソウルコア]ごと取られた場合は待機の控えへ明示的に渡す（BS31-021-1。Q5284）
            markVanishByCoreRemoval(state, inst, actorPid, srcType, levelBefore)
        }
    }
    if (actorPid !== undefined && actorPid !== ownerPid && removed > 0) {
        notifySpiritCoresRemovedByOpponent(state, ownerPid, 1, removed)
    }
    // 取られたスピリットごとに発火する（1回の効果で複数体でも体数ぶん。「その相手のスピリットすべて」を疲労させるため）
    if (actorPid !== undefined && actorPid !== ownerPid && removed > 0 && !redirectToTrash && !viaLife && srcType !== undefined) {
        const extraSourceTypes = state.currentEffectSource?.pid === actorPid ? state.currentEffectSource.extraSourceTypes : undefined
        fireFieldEventTriggers(state, actorPid, "opponentSpiritCoresToReserve", { pid: ownerPid, inst }, undefined, undefined, undefined, {
            causeType: srcType,
            ...(extraSourceTypes !== undefined ? { causeExtraTypes: extraSourceTypes } : {}),
        })
    }
    if (includeSoulUnit && !redirectToTrash && !viaLife) {
        resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
    }
    return removed
}

// コアを取り除いて持ち主のトラッシュへ置き、維持コア（Lv1）を下回ったら消滅させる。actorPid の扱いは removeCores と同じ
export function removeCoresToTrash(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    count: number,
    cause: CoreRemovalCause,
    // §1.3の持ち主選択で[ソウルコア]を含める答えが戻ってきたとき（ソウルコア1個ぶんも移す。数値には含めない）
    includeSoul?: boolean,
    floorPayAnswer?: boolean,
    vanishPayAnswer?: VanishPayAnswer,
    byKagemushaEffect?: boolean,
    onSoulCoreTrashed?: (pid: PlayerId) => void,
    soulOpts?: SoulCoreRemovalOpts,
): number {
    // 戻り値＝**実際に取り除けた数**。バトル中の保護やコア下限で減る場合があるため、呼び出し側が残数を数えるときは必ずこれを使う
    const actorPid = cause.actorPid
    const srcType = cause.kind === "effect" ? cause.sourceType : undefined
    const pierce = cause.kind === "effect" ? cause.pierce : undefined
    const resisted = coreRemovalResistance(state, ownerPid, inst, cause)
    if (resisted) {
        log(state, `${getCard(inst.cardId).name}は効果を受けなかった（${resisted}）。`)
        return 0
    }
    const player = state.players[ownerPid]
    const levelBefore = currentLevel(inst).level
    // coreReturnBonus の includeTrash 版：トラッシュ行きにも加算する
    const bonus = coreReturnBonusFor(state, ownerPid, true, cause)
    if (bonus > 0 && inst.cores > count) {
        log(state, `トラッシュに置かれるコアが${Math.min(bonus, inst.cores - count)}個追加された。`)
    }
    const allowed = effectCoreCap(state, ownerPid, inst, actorPid, srcType, false, count + bonus, floorPayAnswer, pierce)
    const take = planCoreRemovalTake(
        state,
        { ownerPid, target: inst, amount: count + bonus, cause: "effect", actorPid: actorPid ?? ownerPid, sourceType: srcType, ...(pierce !== undefined ? { pierce } : {}) },
        { includeSoul, excludeSoul: soulOpts?.exclude === true || soulCoreToTrashBlocked(state, ownerPid), maxTotal: allowed },
    )
    const includeSoulUnit = take.soul
    const soulUnits = includeSoulUnit ? 1 : 0
    const removed = take.total
    inst.cores -= take.normal
    if (includeSoulUnit && moveSoulCore(player, { zone: "trash" })) onSoulCoreTrashed?.(ownerPid)
    if (soulOpts?.nonSoulTo !== undefined) {
        // 通常コアだけ振り替え先へ（BS38-RVX02《封印中》：[ソウルコア]はトラッシュ、それ以外はボイド）
        if (soulOpts.nonSoulTo === "trash") player.trashCores += removed - soulUnits
        else if (soulOpts.nonSoulTo === "reserve") player.reserve += removed - soulUnits
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}のコア${removed}個を取り除き、[ソウルコア]以外を${soulOpts.nonSoulTo === "void" ? "ボイド" : soulOpts.nonSoulTo === "trash" ? "トラッシュ" : "リザーブ"}に置いた。`,
        )
    } else {
        player.trashCores += removed - soulUnits
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}のコア${removed}個をトラッシュに置いた。`,
        )
    }
    if (removed > 0) checkExhaustOnCoreChange(state, ownerPid, inst, { viaEffect: true, isRemoval: true })
    if (wouldDeplete(state, ownerPid, inst)) {
        if (!vanishSaveFor(state, ownerPid, inst, actorPid, srcType, vanishPayAnswer)) {
            destroySpirit(state, ownerPid, inst.instanceId, "deplete", vanishContextOf(cause, byKagemushaEffect), includeSoulUnit ? { soulCoreAtLeave: true } : undefined) // [ソウルコア]ごと取られた場合は待機の控えへ明示的に渡す（BS31-021-1。Q5284）
            markVanishByCoreRemoval(state, inst, actorPid, srcType, levelBefore)
        }
    }
    if (actorPid !== undefined && actorPid !== ownerPid && removed > 0) {
        notifySpiritCoresRemovedByOpponent(state, ownerPid, 1, removed)
    }
    return removed
}

// スピリットからコアを取る共通部分（行き先への加算とログは呼び出し側）。自分の効果で動かすときも保護・下限を見る
// （2026-09-26 ユーザー確認）。removeCoresToVoid も同じ中身だがログの順が違うので、取り除く系の器を作るときにまとめる

// コア除去で維持コア割れしたとき、消滅待機に原因（誰の効果か）を載せる。opponentSpiritVanished が確定の時点まで運ぶ
// （actorPid が渡されていない＝効果によらない取り除きなら載せない）。levelBefore＝取り除き直前のLv（PENDING_STATE §1「消滅の待機は直前のLvで解決する」）
function markVanishByCoreRemoval(state: GameState, inst: CardInstance, actorPid: PlayerId | undefined, srcType: CardType | undefined, levelBefore: number): void {
    if (actorPid === undefined) return
    const w = inst.waiting
    if (w?.kind !== "vanish" || w.coreRemoval !== undefined) return
    const src = state.currentEffectSource?.pid === actorPid ? state.currentEffectSource : undefined
    const sourceInstanceId = src?.instanceId
    const extraSourceTypes = src?.extraSourceTypes
    const usedVia = src?.usedVia
    const sourceCardId = src?.cardId
    const sourceFamilies = src?.families
    w.coreRemoval = {
        actorPid,
        ...(srcType !== undefined ? { srcType } : {}),
        ...(extraSourceTypes !== undefined ? { extraSourceTypes } : {}),
        ...(usedVia !== undefined ? { usedVia } : {}),
        ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        ...(sourceFamilies !== undefined ? { sourceFamilies } : {}),
    }
    w.levelAtVanish = levelBefore
    recordVanished(state, [...lastVanishedOf(state), inst.instanceId])
}

export function takeCoresFromSpirit(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    count: number,
    cause: CoreRemovalCause,
    floorPayAnswer?: boolean,
    vanishPayAnswer?: VanishPayAnswer,
): number {
    const actorPid = cause.actorPid
    const srcType = cause.kind === "effect" ? cause.sourceType : undefined
    const pierce = cause.kind === "effect" ? cause.pierce : undefined
    const resisted = coreRemovalResistance(state, ownerPid, inst, cause)
    if (resisted) {
        log(state, `${getCard(inst.cardId).name}は効果を受けなかった（${resisted}）。`)
        return 0
    }
    const levelBefore = currentLevel(inst).level
    const allowed = effectCoreCap(state, ownerPid, inst, actorPid, srcType, false, count, floorPayAnswer, pierce)
    const removed = planCoreRemovalTake(
        state,
        { ownerPid, target: inst, amount: count, cause: "effect", actorPid: actorPid ?? ownerPid, sourceType: srcType, ...(pierce !== undefined ? { pierce } : {}) },
        { excludeSoul: true, maxTotal: allowed },
    ).normal
    inst.cores -= removed
    if (removed > 0) checkExhaustOnCoreChange(state, ownerPid, inst, { viaEffect: true, isRemoval: true })
    if (wouldDeplete(state, ownerPid, inst)) {
        if (!vanishSaveFor(state, ownerPid, inst, actorPid, srcType, vanishPayAnswer)) {
            destroySpirit(state, ownerPid, inst.instanceId, "deplete")
            markVanishByCoreRemoval(state, inst, actorPid, srcType, levelBefore)
        }
    }
    if (actorPid !== undefined && actorPid !== ownerPid && removed > 0) {
        notifySpiritCoresRemovedByOpponent(state, ownerPid, 1, removed)
    }
    return removed
}

// コアを取り除いてボイドへ送る（消滅させる。リザーブ・トラッシュどちらも増えない）。
// 維持コア（Lv1）を下回ったら消滅させる。actorPid の扱いは removeCores と同じ
export function removeCoresToVoid(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    count: number,
    cause: CoreRemovalCause,
    floorPayAnswer?: boolean,
    vanishPayAnswer?: VanishPayAnswer,
    byKagemushaEffect?: boolean,
): number {
    // 戻り値＝**実際に取り除けた数**。バトル中の保護やコア下限で減る場合があるため、呼び出し側が残数を数えるときは必ずこれを使う
    const actorPid = cause.actorPid
    const srcType = cause.kind === "effect" ? cause.sourceType : undefined
    const pierce = cause.kind === "effect" ? cause.pierce : undefined
    const resisted = coreRemovalResistance(state, ownerPid, inst, cause)
    if (resisted) {
        log(state, `${getCard(inst.cardId).name}は効果を受けなかった（${resisted}）。`)
        return 0
    }
    const player = state.players[ownerPid]
    const levelBefore = currentLevel(inst).level
    // ソウルコアはボイドへ行けない（SOULCORE.md §1・§4）。通常コアの上限（planCoreRemovalTake）で頭打ちにする
    const allowed = effectCoreCap(state, ownerPid, inst, actorPid, srcType, false, count, floorPayAnswer, pierce)
    const removed = planCoreRemovalTake(
        state,
        { ownerPid, target: inst, amount: count, cause: "effect", actorPid: actorPid ?? ownerPid, sourceType: srcType, ...(pierce !== undefined ? { pierce } : {}) },
        { excludeSoul: true, maxTotal: allowed },
    ).normal
    inst.cores -= removed
    // 0個しか取れなかったときは「コア0個をボイドに置いた」とは書かない（#857）
    if (removed > 0) {
        log(state, `${player.name}の${getCard(inst.cardId).name}のコア${removed}個をボイドに置いた。`)
    }
    if (removed > 0) checkExhaustOnCoreChange(state, ownerPid, inst, { viaEffect: true, isRemoval: true })
    if (wouldDeplete(state, ownerPid, inst)) {
        if (!vanishSaveFor(state, ownerPid, inst, actorPid, srcType, vanishPayAnswer)) {
            destroySpirit(state, ownerPid, inst.instanceId, "deplete", vanishContextOf(cause, byKagemushaEffect))
            markVanishByCoreRemoval(state, inst, actorPid, srcType, levelBefore)
        }
    }
    if (actorPid !== undefined && actorPid !== ownerPid && removed > 0) {
        notifySpiritCoresRemovedByOpponent(state, ownerPid, 1, removed)
    }
    return removed
}

// globalConstraint "coreFloorByCost"：有効な発生源があれば、スピリット上のコアはそのカードのコスト（Lv1コスト）を下回るまで取り除けない。
// ネクサスは対象外（効果文は「スピリットすべて」なので type==="spirit" のみに適用）。
// **コアの動かし方を問わず効く**（2026-08-24 ユーザー確認）。「少なくならない」は結果の状態を縛る
// 書き方なので、取り除く効果だけでなく**移動・入れ替え**でも下回れない。
// 取り除く系は removeCores/removeCoresToTrash/removeCoresToVoid が、
// 移動・入れ替え系（moveCoresLeavingOne／swapOpponentCores）は各ハンドラがこの関数を直接見る。
export function coreFloorFor(state: GameState, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    // トークンのスピリットも守る対象（「ソーディッシュ」）。ほかの下限は従来どおりカード種別が spirit のものだけ
    if (leavesNothingBehind(inst)) return coreFloorOwnNamedFor(state, inst, ownerPid, actorPid, pierce)
    const cardType = getCard(inst.cardId).type
    if (cardType === "ultimate") return coreFloorByCostFor(state, inst, ownerPid, actorPid, pierce)
    if (cardType !== "spirit") return 0
    return Math.max(
        coreFloorByCostFor(state, inst, ownerPid, actorPid, pierce),
        coreFloorBlockingKeywordFor(state, inst, pierce),
        coreFloorOwnNamedFor(state, inst, ownerPid, actorPid, pierce),
        opponentSpiritCoreFloorByOpponentFor(state, ownerPid, actorPid, pierce),
        allSpiritCoreFloorFor(state, ownerPid, pierce),
    )
}

// C16B-1（CB16-041 Lv2）：指定側のスピリットすべてのコアは、効果・コスト支払い・コア移動すべてで floor 個より少なくならない
function allSpiritCoreFloorFor(state: GameState, ownerPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined) return 0
    let floor = 0
    for (const controllerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, controllerPid)) {
            if (pierces(pierce, null, getCard(source.cardId).type)) continue
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "allSpiritCoreFloor") continue
                const s = effect.constraint.side
                if (s === "own" && ownerPid !== controllerPid) continue
                if (s === "opponent" && ownerPid === controllerPid) continue
                if (!entryActive(state, controllerPid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && controllerPid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && controllerPid === state.turnPlayer) continue
                noteCoverage(effect, "globalConstraint")
                floor = Math.max(floor, effect.constraint.floor)
            }
        }
    }
    return floor
}

// F55A-18（BS55-028）：発生源の持ち主から見た相手のスピリットのコアは、相手自身による操作で floor 個より少なくならない
function opponentSpiritCoreFloorByOpponentFor(state: GameState, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined || actorPid === undefined || actorPid !== ownerPid) return 0
    const controllerPid = opponentOf(ownerPid)
    let floor = 0
    for (const source of effectSources(state, controllerPid)) {
        if (pierces(pierce, null, getCard(source.cardId).type)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentSpiritCoreFloorByOpponent") continue
            if (!entryActive(state, controllerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && controllerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && controllerPid === state.turnPlayer) continue
            noteCoverage(effect, "globalConstraint")
            floor = Math.max(floor, effect.constraint.floor)
        }
    }
    return floor
}

// 「このスピリットと、自分の「X」すべてのコアは相手の効果では N 個より少なくならない」。actorPid が相手のときだけ
function coreFloorOwnNamedFor(state: GameState, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined || actorPid === undefined || actorPid === ownerPid) return 0
    let floor = 0
    for (const source of battlers(state.players[ownerPid])) {
        if (pierces(pierce, null, getCard(source.cardId).type)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreFloorOwnNamedByOpponent") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (source.instanceId !== inst.instanceId && !getCard(inst.cardId).name.includes(effect.constraint.nameContains)) continue
            floor = Math.max(floor, effect.constraint.floor)
        }
    }
    return floor
}

// 「〜をブロックしている相手のスピリットのコアは、N個より少なくならない」。ブロックしているのは今のバトルのブロッカーだけ
function coreFloorBlockingKeywordFor(state: GameState, inst: CardInstance, pierce?: Pierce): number {
    if (state.battle?.blockerInstanceId !== inst.instanceId) return 0
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const attacker = findBattler(state.players[pid], state.battle?.attackerInstanceId)
        if (!attacker || battlers(state.players[pid]).some((s) => s.instanceId === inst.instanceId)) continue
        for (const source of effectSources(state, pid)) {
            if (pierces(pierce, null, getCard(source.cardId).type)) continue
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreFloorWhileBlockingKeyword") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (!spiritHasKeywordOrLabel(state, pid, attacker, effect.constraint.keyword)) continue
                floor = Math.max(floor, effect.constraint.floor)
            }
        }
    }
    return floor
}

function coreFloorByCostFor(state: GameState, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    // ownOnly は発生源の持ち主のスピリットだけを守るので、どちらの発生源から来た制約かを見る必要がある
    const isUltimate = instKind(inst) === "ultimate"
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            if (pierces(pierce, null, getCard(source.cardId).type)) continue
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "coreFloorByCost") continue
                if (isUltimate && !effect.constraint.filter?.kinds?.includes("ultimate")) continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                if (effect.constraint.ownOnly && (ownerPid === undefined || ownerPid !== pid)) continue
                if (effect.constraint.selfOnly && inst.instanceId !== source.instanceId) continue
                // byOpponentOnly：減らす側が actorPid で、pid（守る側）と同じなら自分自身の減少なので床を張らない
                if (effect.constraint.byOpponentOnly && (actorPid === undefined || actorPid === pid)) continue
                if (!matchesTarget(state, ownerPid ?? pid, inst, effect.constraint.filter, source.instanceId)) continue
                // 「Lv1コスト」＝**Lv1に必要なコア数**（レベル表の「Lv1コスト：1」。2026-08-14 ユーザー確認）。以前はカードの召喚コストとして実装していた
                noteCoverage(effect, "globalConstraint")
                floor = Math.max(floor, effect.constraint.floor ?? instMinLevelCores(inst))
            }
        }
    }
    return floor
}

// 効果でスピリットからリザーブへ置かれるコアの追加数（coreReturnBonus）。
// 効果文が「お互いのスピリット上に置かれたコアが」と陣営を限定していないため、**両陣営の発生源**を見る。
// 走査は effectSources 経由＝このターンだけの仮想発生源（マジックが貸した継続効果）も含む
// targetOwnerPid＝コアを取り除かれるスピリットの持ち主。toTrash＝行き先がトラッシュか（既定はリザーブ）
function coreReturnBonusFor(state: GameState, targetOwnerPid: PlayerId, toTrash = false, cause?: CoreRemovalCause): number {
    let bonus = 0
    const causeSrcId = cause?.kind === "effect" ? cause.sourceInstanceId ?? state.currentEffectSource?.instanceId : undefined
    const causeActorPid = cause?.kind === "effect" ? cause.actorPid : undefined
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const e of getCard(source.cardId).effects) {
                if (e.kind !== "coreReturnBonus") continue
                if (!entryActive(state, pid, source, e, level)) continue
                // 既定はリザーブ行きだけ。includeTrash 指定時はトラッシュ行きにも効く
                if (toTrash && !e.includeTrash) continue
                // targetSide:"opponent"＝発生源の持ち主から見た相手のスピリットから取り除くときだけ
                if (e.targetSide === "opponent" && targetOwnerPid === pid) continue
                // ownBurstOnly＝発生源の持ち主のバースト効果を解決している間だけ
                if (e.ownBurstOnly && !(state.currentEffectSource?.burst && state.currentEffectSource.pid === pid)) continue
                // selfOnly＝この発生源（合体中のブレイヴを含む）の効果で取り除くときだけ（CB07-X02・FCB07-17）
                if (e.selfOnly) {
                    if (causeActorPid !== pid || causeSrcId === undefined) continue
                    const host =
                        source.instanceId === causeSrcId ||
                        bravesOf(state.players[pid], source).some((b) => b.instanceId === causeSrcId)
                    if (!host) continue
                }
                noteCoverage(e, "coreReturnBonus")
                bonus += "amountCounter" in e
                    ? countEffectCounter(state, pid, opponentOf(pid), source, e.amountCounter, getCard(source.cardId).type)
                    : e.amount
            }
        }
    }
    return bonus
}
