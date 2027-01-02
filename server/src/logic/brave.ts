// ブレイヴの合体・分離と、ホストが場を離れるときにブレイヴを残すかの確認（docs/design/BRAVE.md §2.3・§6・§12.5）

import { restedByKind } from "../../../shared/rules/braveKind"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { canTakeBattleRole, setBattler } from "./battler"
import { coreRemovalAllowed } from "./coreGate"
import type { CardInstance, DestroyContext, EffectAction, GameState, PaySource, PlayerId, ResumeFrame } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { BraveLeaveDest } from "../types/gameState"
import { collectCombinedBraveLeaveRebirths, hasCombinedBraveReturnRebirth } from "./rebirth"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { onDeckInsertAt } from "./zones/deckFaceUp"
import { committedSummonReserve, consumeBraveHostChoice, findInstanceAnywhere, getCard, log, instMinLevelCores, noteMissedBraveHostAsk, opponentOf, pushResumeFrames, resolveInOrder, suspend } from "./GameState"
import { braveCombineCandidates } from "../../../shared/summon"

// removal.ts・triggers.ts・EffectModules.ts とは相互 import（CommonJS の循環 require で安全。removal.ts 冒頭の注記）
import { fireTrigger } from "./triggers"
import { flushBounces } from "./bounce"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { ownBraveDestroyedByOpponentHandItems, ownBraveOrNexusDestroyedByOpponentHandItems } from "./tenseiHandSummon"
import { resolveAction } from "./EffectModules"

import {
    instKind,
    activeConstraints,
    activeConstraintsWithSource,
    allBraveHosts,
    braveKeepCores,
    cantSpiritStateBrave,

    bravesOf,
    effectSources,
    hostsOf,
    IMAJIN_SLOT_LEFT,
    IMAJIN_SLOT_RIGHT,
    imajinFreeSlots,
    hostAvailableImajinSlots,
    imajinDualSwapHosts,
    imajinSwapTargetSlot,
    instColors,
    instFamilies,
    instHasColor,
    isGrandwalkerHost,
    isImajinBrave,
    matchesFamilyFilter,
    matchingImajinSlots,
} from "../../../shared/rules"
import { isWaiting } from "../../../shared/rules/waiting"
import { instanceHasSoulCore } from "../../../shared/rules/soulCore"
import { entryActive } from "../../../shared/rules/effectStop"
import { battlers } from "../../../shared/rules/level"
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel } from "./GameState"
import { recordDestroyedCount } from "./record"
import { braveMayGoToTegamoto } from "./braveLeaveReplace"
import { destroyedVanishedExcludedSources, placeCardsExcludedByDestroyedVanished } from "./destroyedExcluded"
import { leftByOpponent } from "./leaveCause"

import {
    emitEvent,
    payCost,
    refreshLevelAsOverrides,
} from "./EffectModules"
import { randomId } from "../../../shared/randomId"
import { removeFromField } from "./leaveField"
import { normalReserveOf, placeSoulCoreOnSummoned, soulCoreInReserve, soulCoreLeavesField, transferSoulCorePointer } from "./soulCore"
import { addToHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

// **合体処理の唯一の入口。** ブレイヴの実体を field.combinedBraves へ入れ、
// ホストが braveRefs で参照する（参照方式。§2.3）。かつては GameEngine.ts の
// placeSummonedSpirit と EffectModules.ts の summonFreeFromHandIndex に同じ処理が
// 2箇所書かれていた（2026-08-28、効果による再合体で3箇所目になる前にここへ寄せた）
export function attachBrave(
    state: GameState,
    pid: PlayerId,
    host: CardInstance,
    brave: CardInstance,
    opts?: { summoned?: true; slot?: "left" | "right" | "single"; afterCombine?: true },
): void {
    // スピリット状態のブレイヴは合体先にもなれる（BS13-049イリテバン）ため、候補の絞り込みを
    // 1か所でも忘れると「自分自身と合体した」壊れた盤面ができる。全入口の最終防波堤
    if (host.instanceId === brave.instanceId) return
    const player = state.players[pid]
    // 聞き漏れ検査（#1476）：召喚で直接合体する入口は summoned を付ける。合体先選択・
    // 合体先固定・プレイヤー操作の印（noteBraveHostChoice）が無いまま候補があるのに
    // 自動合体したら、その経路が選択を素通りしている（バースト召喚の先頭自動合体がこれ）。
    // 場にいるブレイヴの合体・付け替え（summoned なし）は召喚ではないので対象外
    if (opts?.slot === undefined) {
        const noted = consumeBraveHostChoice(pid, brave.cardId)
        if (opts?.summoned === true && state.interactiveTargets && !noted && braveCombineCandidates(state, pid, brave.cardId, { braveInstanceId: brave.instanceId }).length > 0) {
            noteMissedBraveHostAsk(`${getCard(brave.cardId).name}：合体先候補があるのに合体先選択を通らず直接合体で召喚された`)
        }
    }
    let slot: "left" | "right" | "single"
    if (opts?.slot !== undefined) {
        slot = opts.slot
    } else if (isImajinBrave(brave.cardId)) {
        // 異魔神ブレイヴ：1体目は条件に合う枠から選択（片方なら自動）、2体目は空いた枠へ自動（Q565・Q11853）
        if ((host.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)) return
        const freeSlots = hostAvailableImajinSlots(host, imajinFreeSlots(player, brave.instanceId))
        const matched = matchingImajinSlots(state, pid, host, brave.cardId, freeSlots)
        if (matched.length === 0) return
        if (matched.length === 2 && state.interactiveTargets) {
            const alreadyOnField =
                player.field.spirits.some((s) => s.instanceId === brave.instanceId) ||
                player.field.combinedBraves.some((b) => b.instanceId === brave.instanceId)
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(brave.cardId).name}を${getCard(host.cardId).name}の左右どちらに合体させるか選んでください`,
                candidates: [],
                options: [IMAJIN_SLOT_LEFT, IMAJIN_SLOT_RIGHT],
                optional: false,
                selfInstanceId: host.instanceId,
                sourceCardId: brave.cardId,
                action: {
                    type: "attachImajinSlotInternal",
                    pid,
                    hostInstanceId: host.instanceId,
                    braveInstanceId: brave.instanceId,
                    ...(alreadyOnField ? {} : { braveInst: brave }),
                    ...(opts?.afterCombine ? { afterCombine: true as const } : {}),
                },
            })
            return
        }
        slot = matched[0]!
    } else {
        slot = "single"
    }
    // 異魔神ブレイヴの2体目では実体が既に field.combinedBraves にあるため、追加・コア移動・疲労合成を繰り返さない
    const alreadyCombined = player.field.combinedBraves.some((b) => b.instanceId === brave.instanceId)
    const hostIsGrandwalker = isGrandwalkerHost(player, host)
    if (!alreadyCombined) {
        // 分離してスピリット状態で field.spirits にいるブレイヴを再合体させる経路（detachBrave.combineToChosenSpirit）
        // では、まずそこから抜く。ダイレクトブレイヴ・召喚直後のインスタンスはそもそも spirits にいないので no-op
        removeFromField(state, pid, brave)
        player.field.combinedBraves.push(brave)
        if (hostIsGrandwalker) {
            // Q1207：スピリット状態の神話ブレイヴを創界神ネクサスへ合体するとき、コアは全部自分のリザーブへ置く
            let soulToReserve = false
            soulCoreLeavesField(player, brave, "reserve", () => { soulToReserve = true })
            player.reserve += brave.cores
            brave.cores = 0
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        } else {
            // ブレイヴが載せていたコアは必ず一度ホストの上に置く（ブレイヴQ&A Q6。BRAVE.md §6 末尾）
            host.cores += brave.cores
            brave.cores = 0
            // スピリット状態のブレイヴに[ソウルコア]が載っていたら、コア数と一緒にホストへ移す
            // （数値は上で移っているので、ポインタと写しだけ。#1220）
            transferSoulCorePointer(player, brave, host)
        }
        // スピリット状態のブレイヴの下にあったカードは、合体したスピリットの下へ移す
        // （ルールQ&A【毒刃】編 Q890。分離してもホストの下に残り（Q891）、破壊されてもホストと一緒にトラッシュへ行く（Q892））
        if ((brave.underCards?.length ?? 0) > 0) {
            host.underCards = [...(host.underCards ?? []), ...brave.underCards!]
            delete brave.underCards
        }
        // 合体時の疲労合成：どちらかが疲労状態なら合体スピリット／合体した創界神ネクサスは疲労状態（§1.3・Q1211）。異魔神は疲労しないので寄与しない（Q569）
        host.isRested = host.isRested || restedByKind(brave.cardId, brave.isRested)
    }
    host.braveRefs = [...(host.braveRefs ?? []), { slot, instanceId: brave.instanceId }]
    // ブレイヴが足すコスト・色・シンボルをここで組み直す（このあとに出る召喚時効果等がコストや色を読むため）
    refreshLevelAsOverrides(state)
    // 「スピリットが合体したとき」（BS11-064 闇の聖剣Lv2）。合体の入口はここ1つなので、
    // 経路（召喚・効果・再合体）を問わず必ず1回だけ発火する。両フィールドから呼び、
    // 発生源側は subjectSide で自分/相手を絞る（創界神ネクサスはスピリットではないので発火しない）
    if (!hostIsGrandwalker) {
        fireFieldEventTriggers(state, pid, "anySpiritCombined", { pid, inst: host })
        fireFieldEventTriggers(state, opponentOf(pid), "anySpiritCombined", { pid, inst: host })
    }
}

// 効果によるブレイヴの分離（§12.5）。**コアは要らない**（「場を離れるときに残す」＝
// detachBravesOnLeave の Lv1維持コスト以上のコア支払いとは別の手順）。
// 分離したブレイヴはホストの疲労状態を引き継ぐ（§12.5：ルール改定で移動元が疲労していると移動先も疲労になる）
export function detachBraveByEffect(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance): void {
    const player = state.players[ownerPid]
    // 異魔神ブレイヴが別のスピリットとも合体しているときは、もう1体からも分離してスピリット状態にする（Q5791）
    const hosts = hostsOf(player, brave)
    // BS13-005強暴竜ディラノ・レックス：【超覚醒】を持つ自分の合体スピリットは分離できない（全入口共通の最終防波堤）
    if (hosts.some((h) => activeConstraints(state, ownerPid, h).some((c) => c.type === "cantSeparate"))) {
        log(state, `${getCard(host.cardId).name}は分離できなかった。`)
        return
    }
    for (const h of hosts) {
        h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        if (h.braveRefs.length === 0) delete h.braveRefs
    }
    const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
    if (at === -1) return
    player.field.combinedBraves.splice(at, 1)
    brave.isRested = restedByKind(brave.cardId, host.isRested)
    player.field.spirits.push(brave)
    refreshLevelAsOverrides(state)
    log(state, `${player.name}は${getCard(host.cardId).name}から${getCard(brave.cardId).name}を分離させた。`)
}

// 効果による2体合体異魔神の片側分離（Q6326）。選んだホストからだけ参照を外し、
// もう片方のホストとの合体は保ったままにする（combinedBraves の実体は残す）
export function detachImajinOneSideByEffect(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance): boolean {
    const player = state.players[ownerPid]
    if (activeConstraints(state, ownerPid, host).some((c) => c.type === "cantSeparate")) {
        log(state, `${getCard(host.cardId).name}は分離できなかった。`)
        return false
    }
    host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
    if (host.braveRefs.length === 0) delete host.braveRefs
    refreshLevelAsOverrides(state)
    log(state, `${player.name}は${getCard(host.cardId).name}から${getCard(brave.cardId).name}を分離させた。`)
    return true
}

// 相手の効果で分離させられるとき、**コアの移動はブレイヴの持ち主が行う**（BRAVE.md §12.5.1）。
// 「場を離れるとき」と同じ手順（§6.3）に乗せ、持ち主に「残すか・どのコアを置くか」を聞く。
// ⚠️ 自分の効果による分離（detachBraveByEffect。コア不要）とは別の手順。
// ホストはそのまま場に残るので、バトル中でもブレイヴがバトルを引き継ぐことはない
export function detachBraveByOwnerChoice(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, deferKeeps = false): void {
    const player = state.players[ownerPid]
    // BS13-005強暴竜ディラノ・レックス：【超覚醒】を持つ自分の合体スピリットは分離できない（相手の効果でも同じ）
    if (activeConstraints(state, ownerPid, host).some((c) => c.type === "cantSeparate")) {
        log(state, `${getCard(host.cardId).name}は分離できなかった。`)
        return
    }
    // 異魔神ブレイヴが別のスピリットとも合体しているときは、もう1体からも分離してスピリット状態にする（Q5791）。
    // 転醒でネクサスになった直後のホストも braveRefs を確実に落とす（Q1291）
    for (const h of new Set([host, ...hostsOf(player, brave)])) {
        h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        if (h.braveRefs.length === 0) delete h.braveRefs
    }
    const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
    if (at === -1) return
    player.field.combinedBraves.splice(at, 1)
    brave.isRested = restedByKind(brave.cardId, host.isRested) // 分離時に疲労状態を引き継ぐ（§12.5。異魔神は疲労しない）
    state.pendingBraveKeeps = [...(state.pendingBraveKeeps ?? []), { pid: ownerPid, brave, wasAttacker: false, wasBlocker: false }]
    log(state, `${player.name}の${getCard(host.cardId).name}は分離させられた。`)
    refreshLevelAsOverrides(state)
    if (!deferKeeps) flushBraveKeeps(state)
}

// 合体条件を外れた（上限を超えた）ブレイヴを host から外す。異魔神ブレイヴがもう1体とも合体していれば、
// 外すのは host の側だけで、もう1体とは合体したまま（Q1034・Q1035・Q1292。両方から外すのは「スピリット状態にする」効果：Q5791）
export function separateBraveFromHost(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance): void {
    const others = hostsOf(state.players[ownerPid], brave).filter((h) => h !== host)
    if (others.length === 0) {
        detachBraveByOwnerChoice(state, ownerPid, host, brave)
        return
    }
    if (activeConstraints(state, ownerPid, host).some((c) => c.type === "cantSeparate")) return
    host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
    if (host.braveRefs.length === 0) delete host.braveRefs
    log(state, `${state.players[ownerPid].name}の${getCard(host.cardId).name}から${getCard(brave.cardId).name}が分離した。`)
    refreshLevelAsOverrides(state)
}

// 下にカードがある相手スピリットの既合体の即時強制分離（Q5003〜Q5007）。
// 分離の対象は、発生源の付与が下のカード枚数を条件にした cantCombine だけに絞る（カード名では絞らない）。
// 「残す」はブレイヴの持ち主が選び、「残さない」はトラッシュへ（破壊ではない。『破壊時』は出ない）。
export function separateBravesCantCombine(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    let separated = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of battlers(player)) {
            if ((host.braveRefs ?? []).length === 0) continue
            // 待機状態の合体スピリットは合体したまま（separateBravesLostCondition と同じ）
            if (isWaiting(host)) continue
            // スピリットだけ（アルティメットは対象外。B1）
            if (instKind(host) !== "spirit") continue
            const cants = activeConstraintsWithSource(state, pid, host).filter((e) => e.constraint.type === "cantCombine")
            const shouldSeparate = cants.some(
                (e) =>
                    (e.constraint.type === "cantCombine" && e.constraint.separateExisting === true) ||
                    ((host.underCards?.length ?? 0) >= 1 && cantCombineFromUnderCardsGrant(state, e.sourceInstanceId)),
            )
            if (!shouldSeparate) continue
            const braves = bravesOf(player, host)
            for (const brave of braves) detachBraveByOwnerChoice(state, pid, host, brave, true)
            separated = true
            if (state.pendingChoice) return
        }
    }
    // 1体のホストのブレイヴは braveRefs の順に積み、最後に1回だけ決着させる（detachOpponentBrave の allHosts と同じ形）
    if (separated) flushBraveKeeps(state)
}

function cantCombineFromUnderCardsGrant(state: GameState, sourceInstanceId: string): boolean {
    const source = findInstanceAnywhere(state, sourceInstanceId)
    if (!source) return false
    return getCard(source.cardId).effects.some(
        (e) => e.kind === "constraintGrant" && e.constraint.type === "cantCombine" && e.filter?.underCardsMin !== undefined,
    )
}

// globalConstraint "combinedBraveIndestructible"（BS19-040【合体時】）：host 自身が
// 「このスピリットのブレイヴは破壊されない」を持っているか。発生源は host そのものなので
// host の効果だけを見る（detachBravesOnLeave の呼び出し時点で host は既に field から抜けているので
// 在籍判定はしない＝破壊される瞬間まで効果は働いている）
function combinedBraveIndestructibleFor(state: GameState, ownerPid: PlayerId, host: CardInstance): boolean {
    const level = currentLevel(host).level
    for (const effect of getCard(host.cardId).effects) {
        if (effect.kind !== "globalConstraint") continue
        if (effect.constraint.type !== "combinedBraveIndestructible") continue
        if (!entryActive(state, ownerPid, host, effect, level)) continue
        noteCoverage(effect, "globalConstraint")
        return true
    }
    return false
}

// globalConstraint "ownBraveIndestructibleByOpponent"：持ち主側の発生源が、相手の効果による破壊から守っているか
// isSpiritState:true のときは includeSpiritState:true の効果だけを見る（C16A-3：CB16-004）
export function ownBraveProtectedFromOpponent(
    state: GameState,
    ownerPid: PlayerId,
    brave: CardInstance,
    context?: DestroyContext,
    isSpiritState = false,
): boolean {
    if (context?.sourcePid === undefined || context.sourcePid === ownerPid) return false
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "ownBraveIndestructibleByOpponent") continue
            const c = effect.constraint
            if (isSpiritState && c.includeSpiritState !== true) continue
            if (c.color !== undefined && !instHasColor(brave, c.color)) continue
            if (c.family !== undefined && !matchesFamilyFilter(state, ownerPid, brave, c.family)) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// 合体中のブレイヴ**だけ**を破壊する（BRAVE.md §6.5。2026-09-02 ユーザー確認）。
// **スピリットは無傷で場に残る。** 合体中のブレイヴはコア0なので、リザーブへ戻るコアは無い。
// ⚠️ 合体中のブレイヴは field.spirits にいないので destroySpirit では届かない（専用の経路）
export function destroyCombinedBrave(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, context?: DestroyContext): void {
    destroyCombinedBraves(state, ownerPid, [{ host, brave }], context)
}

type BraveDestroyFrame = Extract<ResumeFrame, { kind: "braveDestroy" }>

// 1つの効果で破壊されるブレイヴは同時破壊（1つでも同じ手順。PENDING_STATE §3 C6〜C8。2026-11-16 ユーザー確認）。
// ブレイヴは破壊待機で combinedBraves に残り、誘発の列を解決し終えてからトラッシュへ行く。
// 待機に入った時点でスピリットとの参照と合体の印を切るので、スピリットへは何も与えない（P8）。
// 【合体時】『このスピリットの破壊時』は発揮しない（スピリットは破壊されていない。C5）。
// 発揮するのはブレイヴ自身の『破壊時』だけ（プールに該当カードが無く、テストは無い）。
// 選択待ちで止まったら braveDestroy フレームに続きを預けて返る
export function destroyCombinedBraves(state: GameState, ownerPid: PlayerId, targets: { host: CardInstance; brave: CardInstance }[], context?: DestroyContext): void {
    const player = state.players[ownerPid]
    const seenIds = new Set<string>()
    const uniqueTargets = targets.filter(({ brave }) => {
        if (seenIds.has(brave.instanceId)) return false
        seenIds.add(brave.instanceId)
        return true
    })
    const passed = uniqueTargets.filter(({ host, brave }) => {
        if (!combinedBraveIndestructibleFor(state, ownerPid, host) && !ownBraveProtectedFromOpponent(state, ownerPid, brave, context)) return true
        log(state, `${getCard(host.cardId).name}のブレイヴ「${getCard(brave.cardId).name}」は破壊されない。`)
        return false
    })
    recordDestroyedCount(state, passed.length)
    const first = passed[0]
    if (!first) return
    const event = passed.length === 1 ? first.brave.instanceId : randomId()
    for (const { host, brave } of passed) {
        // [ソウルコア]が置かれていたかは参照を切る前に控える（ホスト経由の解決が要る。BS31-021-1 と同じ控え）
        const soulCoreAtLeave = instanceHasSoulCore(state, brave)
        // 左右合体中の異魔神ブレイヴや創界神ネクサス上の神話ブレイヴも含め、すべてのホストから参照を外す
        for (const h of allBraveHosts(player)) {
            if (!(h.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)) continue
            h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
            if (h.braveRefs.length === 0) delete h.braveRefs
        }
        delete brave.braveCombined
        // 効果の中なら、列と確定は効果の出口（derivedSettle）。待機に入れる（スピリットとの参照・合体の印は今切る）
        const effectId = context?.effectId ?? state.currentEffectSource?.effectId
        brave.waiting = { kind: "destroy", event, ...(context !== undefined ? { context } : {}), ...(effectId !== undefined ? { effectId } : {}), ...(soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}) }
        const name = getCard(brave.cardId).name
        log(state, `${player.name}の${getCard(host.cardId).name}のブレイヴ「${name}」は破壊された。`)
        emitEvent(state, { type: "destroy", pid: ownerPid, cardName: name })
    }
    refreshLevelAsOverrides(state)
    if (first.brave.waiting?.kind === "destroy" && first.brave.waiting.effectId !== undefined) return
    resumeBraveDestroy(state, { kind: "braveDestroy", ownerPid, event, phase: "triggers" })
}

// 合体中のブレイヴの破壊で誘発するものを items へ集める（効果の出口では他の破壊の列と1本にするため、集める部分だけ分けてある）
// 「ブレイヴだけが破壊されたとき、そのブレイヴを〜」は同時破壊につき1回。主語には最初のブレイヴを渡し、
// 「そのブレイヴ」が同時に破壊された全部を指すことは、戻す側（returnDestroyedSelfToHand）が同じ出来事の待機で見る（C8）
export function collectBraveDestroyItems(state: GameState, ownerPid: PlayerId, braves: CardInstance[], items: CollectedTrigger[]): void {
    const subject = braves[0]
    for (const b of braves) fireTrigger(state, ownerPid, b, "onDestroy", undefined, undefined, undefined, undefined, undefined, undefined, items, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, b.waiting?.kind === "destroy" ? b.waiting.soulCoreAtLeave : undefined)
    if (subject) {
        const ctx = subject.waiting?.kind === "destroy" ? subject.waiting.context : undefined
        const byOpponentEffect = ctx?.sourcePid !== undefined && ctx.sourcePid !== ownerPid && ctx.battle === undefined && ctx.bpCompare !== true
        const extra = leftByOpponent(ownerPid, ctx)
            ? [
                  ...ownBraveDestroyedByOpponentHandItems(state, ownerPid, braves, subject.waiting?.kind === "destroy" ? subject.waiting.event : subject.instanceId),
                  ...ownBraveOrNexusDestroyedByOpponentHandItems(state, ownerPid, braves, subject.waiting?.kind === "destroy" ? subject.waiting.event : subject.instanceId),
              ]
            : undefined
        fireFieldEventTriggers(state, ownerPid, "ownBraveOnlyDestroyed", { pid: ownerPid, inst: subject }, instColors(subject), undefined, undefined, { byOpponentEffect }, undefined, extra, undefined, undefined, items)
        // C16B-13（CB16-065(A)）：合体中ブレイヴ自身が相手によって破壊されるときの《零転醒》
        if (leftByOpponent(ownerPid, ctx)) collectCombinedBraveLeaveRebirths(state, ownerPid, braves, items, `braveDestroy:${subject.instanceId}`)
    }
}

export function resumeBraveDestroy(state: GameState, frame: BraveDestroyFrame): void {
    const { ownerPid, event } = frame
    const player = state.players[ownerPid]
    const waiting = (): CardInstance[] => player.field.combinedBraves.filter((b) => b.waiting?.kind === "destroy" && b.waiting.event === event)
    if (frame.phase === "triggers") {
        const braves = waiting()
        // 「ブレイヴだけが破壊されたとき、そのブレイヴを〜」は同時破壊につき1回。主語には最初のブレイヴを渡し、
        // 「そのブレイヴ」が同時に破壊された全部を指すことは、戻す側（returnDestroyedSelfToHand）が同じ出来事の待機で見る（C8）
        const items: CollectedTrigger[] = []
        collectBraveDestroyItems(state, ownerPid, braves, items)
        resolveInOrder(state, items, {
            skip: (i) => i.skip?.() === true,
            resolve: (i) => i.run(),
            frame: (i) => i.frame,
            askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        })
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, [{ ...frame, phase: "commit" }])
            return
        }
    }
    // 待機が解かれたブレイヴ（手札に戻ったなど）は、解いた側が combinedBraves から抜いている
    let queued = false
    for (const b of waiting()) {
        player.field.combinedBraves.splice(player.field.combinedBraves.indexOf(b), 1)
        const context = b.waiting?.kind === "destroy" ? b.waiting.context : undefined
        delete b.waiting
        // F47-37（BSC32-034-1）：合体ブレイヴだけの破壊も、トラッシュではなく除外へ。
        // 手元に置く振り替え（braveLeaveReplace）があるときは、行き先の選択肢として除外を運ぶ
        const excludedSources = destroyedVanishedExcludedSources(state, ownerPid, "brave")
        if (leftByOpponent(ownerPid, context) && braveMayGoToTegamoto(state, ownerPid, b)) {
            queueBraveOnlyLeave(state, ownerPid, b, excludedSources.length > 0 ? "excluded" : "trash")
            queued = true
        } else if (excludedSources.length > 0) {
            placeCardsExcludedByDestroyedVanished(state, ownerPid, [zoneCardId(b)], excludedSources)
        } else {
            const zid = zoneCardId(b)
            const bCard = getCard(b.cardId)
            const byOpponentEffect = leftByOpponent(ownerPid, context)
            ;(state.pendingBurstDestroyQueue ??= []).push({
                pid: ownerPid,
                groupKey: event,
                cardId: b.cardId,
                name: b.nameReplacedContinuous ?? bCard.name,
                colors: instColors(b),
                families: [...bCard.family],
                hostCost: bCard.cost,
                braves: [],
                byOpponentEffect,
                destroyedBp: 0,
                setCardId: player.burst,
                trashCountBefore: player.trashCards.length,
            })
            putToTrash(state, ownerPid, zid)
        }
    }
    refreshLevelAsOverrides(state)
    if (queued) flushBraveKeeps(state)
}

// ブレイヴだけが相手によって離れるとき（合体元は残る）の「手元に置きますか？」。フィールドに残すことは選べないので noKeep
export function queueBraveOnlyLeave(state: GameState, pid: PlayerId, brave: CardInstance, dest: BraveLeaveDest): void {
    ;(state.pendingBraveKeeps ??= []).push({ pid, brave, wasAttacker: false, wasBlocker: false, noKeep: true, mayTegamoto: true, dest })
}

// 合体中のブレイヴ**だけ**を戻す3つの行き先の共通部分：合体を解いて場から抜く。
// 異魔神ブレイヴの左右合体も含めすべてのホストから参照を外し、既に抜けていれば true（呼び出し元で二重移動させない）
function takeCombinedBraveOut(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, dest: "hand" | "deckBottom" | "deckTop", byOpponent: boolean): boolean {
    const player = state.players[ownerPid]
    for (const h of new Set([host, ...allBraveHosts(player)])) {
        if (!(h.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)) continue
        h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        if (h.braveRefs.length === 0) delete h.braveRefs
    }
    const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
    if (at === -1) return true
    player.field.combinedBraves.splice(at, 1)
    delete brave.braveCombined
    if (!byOpponent || !braveMayGoToTegamoto(state, ownerPid, brave)) return false
    refreshLevelAsOverrides(state)
    queueBraveOnlyLeave(state, ownerPid, brave, dest)
    flushBraveKeeps(state)
    return true
}


// C16B-13：合体中ブレイヴ自身が相手によって戻されるとき、《零転醒》候補があれば戻す待機にして
// バウンスの列（flushBounces）へ渡す。候補が無ければ false（今までの即時移動のまま）
function holdCombinedBraveReturnForRebirth(state: GameState, ownerPid: PlayerId, brave: CardInstance, dest: "hand" | "deckBottom" | "deckTop", byOpponent: boolean): boolean {
    if (!byOpponent || brave.waiting !== undefined) return false
    brave.waiting = { kind: "return", event: brave.instanceId, to: dest, byOpponent: true }
    if (!hasCombinedBraveReturnRebirth(state, ownerPid, brave)) {
        delete brave.waiting
        return false
    }
    flushBounces(state)
    return true
}

// 合体中のブレイヴ**だけ**を手札へ戻す（destroyCombinedBrave のバウンス版。
// 「相手のスピリット/ブレイヴ/ネクサス、どれか1つを手札に戻す」の**ブレイヴ**が合体中だったとき。
// 2026-09-02 ユーザー確認：合体中もスピリット状態も「ブレイヴ」に含む）。ホストは無傷で場に残る
export function returnCombinedBraveToHand(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, byOpponent: boolean): void {
    if (holdCombinedBraveReturnForRebirth(state, ownerPid, brave, "hand", byOpponent)) return
    const player = state.players[ownerPid]
    if (takeCombinedBraveOut(state, ownerPid, host, brave, "hand", byOpponent)) return
    addToHand(state, ownerPid, [zoneCardId(brave)], { gate: "checked", beforeNotify: () => { refreshLevelAsOverrides(state); log(state, `${player.name}の${getCard(host.cardId).name}のブレイヴ「${getCard(brave.cardId).name}」は手札に戻った。`) } })
}

// 合体中のブレイヴ**だけ**をデッキの一番下へ戻す（returnCombinedBraveToHand のデッキ下版。
// 「相手のスピリット/ブレイヴ/ネクサス、どれか1つをデッキの下に戻す」の**ブレイヴ**が合体中だったとき。
// ホストは無傷で場に残る（returnCombinedBraveToHandと同じ方針。SD06-017甲竜封絶破）
export function returnCombinedBraveToDeckBottom(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, byOpponent: boolean): void {
    if (holdCombinedBraveReturnForRebirth(state, ownerPid, brave, "deckBottom", byOpponent)) return
    const player = state.players[ownerPid]
    if (takeCombinedBraveOut(state, ownerPid, host, brave, "deckBottom", byOpponent)) return
    player.deck.push(zoneCardId(brave))
    refreshLevelAsOverrides(state)
    const name = getCard(brave.cardId).name
    log(state, `${player.name}の${getCard(host.cardId).name}のブレイヴ「${name}」はデッキの一番下に戻った。`)
    emitEvent(state, { type: "returnToDeck", pid: ownerPid, cardName: name, position: "bottom" })
}

// 合体中のブレイヴ**だけ**をデッキの一番上へ戻す（returnCombinedBraveToDeckBottom のデッキ上版。BS24-039）
export function returnCombinedBraveToDeckTop(state: GameState, ownerPid: PlayerId, host: CardInstance, brave: CardInstance, byOpponent: boolean): void {
    if (holdCombinedBraveReturnForRebirth(state, ownerPid, brave, "deckTop", byOpponent)) return
    const player = state.players[ownerPid]
    if (takeCombinedBraveOut(state, ownerPid, host, brave, "deckTop", byOpponent)) return
    player.deck.unshift(zoneCardId(brave))
    onDeckInsertAt(player, 0, 1)
    refreshLevelAsOverrides(state)
    const name = getCard(brave.cardId).name
    log(state, `${player.name}の${getCard(host.cardId).name}のブレイヴ「${name}」はデッキの一番上に戻った。`)
    emitEvent(state, { type: "returnToDeck", pid: ownerPid, cardName: name, position: "top" })
}

// ブレイヴに置くコアをリザーブから引き、[ソウルコア]もブレイヴ上へ移す必要があるかを返す。
// 通常コアで足りなければ自動で[ソウルコア]も含める（明示の支払い指定があるときはその指定に従う）
function takeBraveReserveCores(
    player: GameState["players"][PlayerId],
    fromReserve: number,
    opts?: { auto?: boolean; placeSoulFromReserve?: boolean; soulFromField?: boolean },
): boolean {
    const soulFromField = opts?.soulFromField === true
    const autoNeedSoul = opts?.auto === true && normalReserveOf(player) < fromReserve
    const placeSoul = (opts?.placeSoulFromReserve === true || soulFromField || autoNeedSoul) && (fromReserve >= 1 || soulFromField) && soulCoreInReserve(player)
    player.reserve -= fromReserve - (placeSoul && !soulFromField ? 1 : 0)
    return placeSoul
}

// メインステップの任意分離（§6.4）。**効果による分離（detachBraveByEffect）とは別の手順**で、
// スピリット状態のLv1維持コスト以上のコアを置く必要がある。支払い可否は
// RuleValidator.validateDetachBrave が済ませている前提で、ここは実際にコアを動かすだけ。
// 支払いは召喚と同じ payCost に通す（フィールドのコアを使ったときの消滅処理まで共通になる）
export function detachBraveVoluntary(
    state: GameState,
    pid: PlayerId,
    host: CardInstance,
    brave: CardInstance,
    paySources?: PaySource[],
    hostOnly = false,
    placeSoulCoreFromReserve?: boolean,
): void {
    const player = state.players[pid]
    // 異魔神の左右合体で片方だけ外すときは、残りと合体したままなので参照を1本切るだけ（§11.6）
    if (hostOnly) {
        host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        if (host.braveRefs.length === 0) delete host.braveRefs
        refreshLevelAsOverrides(state)
        log(state, `${player.name}は${getCard(host.cardId).name}から${getCard(brave.cardId).name}を分離させた。`)
        return
    }
    const need = braveKeepCores(brave)
    // コストは0・置くコアが need。payCost の戻り値は「フィールドのコアから置くコアへ回った数」
    const placedFromField = payCost(state, pid, 0, paySources, need)
    const soulFromField = paySources?.some((s) => s.soulCoreToMaintain === true) === true
    const placeSoul = takeBraveReserveCores(player, need - placedFromField, {
        auto: paySources === undefined && placeSoulCoreFromReserve === undefined,
        placeSoulFromReserve: placeSoulCoreFromReserve === true,
        soulFromField,
    })
    detachBraveByEffect(state, pid, host, brave)
    brave.cores = need
    if (placeSoul) placeSoulCoreOnSummoned(player, brave)
    refreshLevelAsOverrides(state)
}

// ---- ブレイヴの分離（場を離れるとき。docs/design/BRAVE.md §6）----

// **ホストが場を離れるときに必ず1回だけ呼ぶ共通の入口。**
// 場を離れる経路は破壊だけではない（維持コア割れの消滅・手札へ戻る・デッキへ戻る・
// ターン終了でネクサスに戻る）。**入口ごとに書くと必ずどれかを忘れる**ので、
// `field.spirits` から個体を抜くすべての箇所がこれを通る（§6.1.1）。
//
// ⚠️ **呼ぶ位置は「ホストを場から抜いてコアを移した後」**（§6.3.1 の裁定）。
// ホストのコアがリザーブに入ってからブレイヴに置くのが正しい順で、
// 逆順にすると「残せるはずのブレイヴ」がトラッシュへ行く。
//
// ここでは合体を解いて**コアを乗せずに脇へ置く**だけで、残すかどうかは flushBraveKeeps が決める。
// 器AT：BS13-057ポッポール「この合体スピリットのブレイヴを回復状態でフィールドに残し、スピリットだけを
// 手札に戻す」。detachBravesOnLeave（コアを払って残すか確認する通常の「残す」フロー）とは違い、
// **無償・強制で・指定した状態のまま**フィールドへ残す（現在のコア数もそのまま。Lv1維持コアへリセットしない）
export function detachBravesOnLeaveFree(state: GameState, ownerPid: PlayerId, host: CardInstance, rested: boolean): void {
    const player = state.players[ownerPid]
    const braves = bravesOf(player, host)
    if (braves.length === 0) return
    delete host.braveRefs
    for (const brave of braves) {
        if (allBraveHosts(player).some((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))) {
            continue // まだ別のホストと合体している
        }
        const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
        if (at !== -1) player.field.combinedBraves.splice(at, 1)
        brave.isRested = restedByKind(brave.cardId, rested)
        player.field.spirits.push(brave)
        log(state, `${player.name}の${getCard(brave.cardId).name}は、${rested ? "疲労" : "回復"}状態でフィールドに残った。`)
    }
    refreshLevelAsOverrides(state)
}

// deferKeeps：残すかの確認（flushBraveKeeps）を呼び出し側に任せる。まとめて移す途中で確認の中断を立てないため（flushBounces）。
// dest：残さないときの行き先＝ホストの行き先（BRAVE.md §6.3.2）
// noKeep：効果が「ブレイヴはフィールドに残せない」を指定している。確認を出さず、ホストと同じ領域へ（BRAVE.md §6.3.2。BS22-016・062）
// remainedAction：破壊の確定でブレイヴがフィールドに残ったときにだけ解決するアクション（destroy の ifBraveRemained。破壊のコミット経路だけが渡す。複数のブレイヴが残っても1回だけ）
// byOpponent：相手によって離れた（手元に置く置換 braveLeaveReplace の条件）
export function detachBravesOnLeave(state: GameState, ownerPid: PlayerId, host: CardInstance, deferKeeps = false, dest: BraveLeaveDest = "trash", noKeep = false, remainedAction?: NonNullable<DestroyContext["braveRemainedAction"]>, byOpponent = false): void {
    const player = state.players[ownerPid]
    const braves = bravesOf(player, host)
    if (braves.length === 0) return
    // 「このスピリットのブレイヴは破壊されない」は合体中だけの効果なので、参照を切る前に判定する。
    // 煌臨元カードとして追加するときは破壊ではないので強制残置は適用しない
    const forcedKeep = typeof dest === "object" ? false : combinedBraveIndestructibleFor(state, ownerPid, host)
    // 先に参照を切る。異魔神ブレイヴ（実体1つ・参照2本）は、
    // **もう片方のホストがまだ生きていれば合体したまま**にする
    delete host.braveRefs
    const wasAttacker = state.battle?.attackerInstanceId === host.instanceId
    const wasCoAttacker = state.battle?.coAttackerInstanceIds?.includes(host.instanceId) === true
    const wasBlocker = state.battle?.blockerInstanceId === host.instanceId
    const wasCoBlocker = state.battle?.coBlockerInstanceId === host.instanceId // 【連刃】の2体目
    let carried = false
    for (const brave of braves) {
        if (allBraveHosts(player).some((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId))) {
            continue // まだ別のホストと合体している
        }
        const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
        if (at !== -1) player.field.combinedBraves.splice(at, 1)
        // 合体スピリットの疲労状態をそのまま引き継ぐ（合体中は1体なので状態を共有している。§1.3。異魔神は疲労しない）
        brave.isRested = restedByKind(brave.cardId, host.isRested)
        const mayTegamoto = byOpponent && typeof dest !== "object" && dest !== "tegamoto" && braveMayGoToTegamoto(state, ownerPid, brave)
        state.pendingBraveKeeps = [
            ...(state.pendingBraveKeeps ?? []),
            { pid: ownerPid, brave, wasAttacker, ...(wasCoAttacker ? { wasCoAttacker } : {}), wasBlocker, ...(wasCoBlocker ? { wasCoBlocker } : {}), hostInstanceId: host.instanceId, ...(forcedKeep ? { forced: true } : {}), ...(noKeep ? { noKeep: true as const } : {}), ...(mayTegamoto ? { mayTegamoto: true as const } : {}), ...(dest !== "trash" ? { dest } : {}), ...(remainedAction && !carried ? { remainedAction } : {}) },
        ]
        if (remainedAction) carried = true
    }
    refreshLevelAsOverrides(state)
    if (!deferKeeps) flushBraveKeeps(state)
}

// このプレイヤーがいま支払いに回せるコアの総数（リザーブ＋フィールドの取り除けるコア）。
// 「残す」を選べる状態かどうかの判定に使う（払えないなら確認を出さずトラッシュへ）
function payableCores(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    const onField = [...battlers(player), ...player.field.nexuses]
        .reduce((sum, inst) => sum + coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid }), 0)
    // 召喚中の維持コアとして確保済みのぶんは、まだリザーブに残って見えても使えない（#771）
    return player.reserve - committedSummonReserve(state, pid) + onField
}

// 脇に置いてあるブレイヴを1体ずつ決着させる。
// **非対話（テスト・AI）では従来どおりリザーブから自動で払って残す**（払えなければトラッシュ）。
// 対話では持ち主に「残しますか？」を聞いて中断する。**エントリは答えが返るまで消さない**ので、
// 確認が別の中断に上書きされても、次の flush で聞き直される
export function flushBraveKeeps(state: GameState): void {
    if (state.winner) {
        const rest = state.pendingBraveKeeps ?? []
        delete state.pendingBraveKeeps
        for (const entry of rest) {
            const p = state.players[entry.pid]
            const dest = entry.dest ?? "trash"
            const zoneId = zoneCardId(entry.brave)
            if (typeof dest === "object" && dest.kind === "kourinOrigin") {
                const destHost = battlers(p).find((s) => s.instanceId === dest.hostInstanceId)
                if (destHost) destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), zoneId]
                else putToTrash(state, entry.pid, zoneId, { noNotifyReason: "afterWinner" })
            } else if (dest === "hand") addToHand(state, entry.pid, [zoneId], { noGainReason: "setup" })
            else if (dest === "tegamoto") p.tegamoto.push(zoneId)
            else if (dest === "deckTop") {
                const at = entry.hostInstanceId === undefined ? 0 : Math.min(1, p.deck.length)
                p.deck.splice(at, 0, zoneId)
                onDeckInsertAt(p, at, 1)
            } else if (dest === "deckBottom") p.deck.push(zoneId)
            else if (dest === "excluded") p.excludedCards.push(zoneId)
            else putToTrash(state, entry.pid, zoneId, { noNotifyReason: "afterWinner" })
        }
        return
    }
    // ターンプレイヤー側から決める（両陣営にまたがるとき。同じ陣営の中は並び順のまま。BRAVE.md §6.3.2）
    state.pendingBraveKeeps?.sort((a, b) => Number(b.pid === state.turnPlayer) - Number(a.pid === state.turnPlayer))
    while (!state.pendingChoice && (state.pendingBraveKeeps?.length ?? 0) > 0) {
        const entry = state.pendingBraveKeeps![0]!
        if (entry.noKeep && !entry.forced && !entry.mayTegamoto) {
            state.pendingBraveKeeps!.shift()
            sendUnkeptBrave(state, entry, "残せないため")
            continue
        }
        if (state.interactiveTargets && !entry.picked && !entry.noKeep && askBraveKeepOrder(state, entry.pid)) return
        const player = state.players[entry.pid]
        const need = braveKeepCores(entry.brave)
        const name = getCard(entry.brave.cardId).name
        // BS11-X02 滅神星龍ダークヴルム・ノヴァLv3：この持ち主はブレイヴをスピリット状態にできない
        // ＝「残す」を選べない（確認を出さずトラッシュへ）
        const cantKeep = entry.noKeep === true || cantSpiritStateBrave(state, entry.pid)
        // forced（combinedBraveIndestructible）：ブレイヴは破壊されないので「残さない」を選べない。
        // 確認も出さず無条件で残す。リザーブが維持コアに足りなければ0コアで残す簡略化（コアを
        // 置けない理由が無いので通常はホストのコアがリザーブへ返って間に合う）
        const forced = entry.forced === true
        const canKeep = !cantKeep && payableCores(state, entry.pid) >= need
        if (!forced && state.interactiveTargets && (canKeep || entry.mayTegamoto)) {
            suspend(state, {
                pid: entry.pid,
                kind: "option",
                prompt: canKeep ? `${name}：コア${need}個を置いて、スピリット状態でフィールドに残しますか？` : `${name}：手元に置きますか？`,
                candidates: [],
                options: [...(canKeep ? ["残す"] : []), ...(entry.mayTegamoto ? [BRAVE_TO_TEGAMOTO] : [])],
                optional: true,
                confirm: true,
                skipLabel: typeof entry.dest === "object" ? "残さない（煌臨元カードにする）" : `${canKeep ? "残さない" : "置かない"}（${DEST_LABEL[entry.dest ?? "trash"]}へ）`,
                braveKeep: { pid: entry.pid, instanceId: entry.brave.instanceId, cardId: entry.brave.cardId, need },
                action: { type: "noop" },
                selfInstanceId: null,
            })
            return
        }
        state.pendingBraveKeeps!.shift()
        // 召喚中の維持コアとして確保済みのぶんは使えない（#771）。見かけのリザーブではなく確保分を引いた額で判定する
        const usableReserve = player.reserve - committedSummonReserve(state, entry.pid)
        if (!forced && (cantKeep || usableReserve < need)) {
            if (entry.mayTegamoto) {
                sendUnkeptBrave(state, { ...entry, dest: "tegamoto" }, "")
                continue
            }
            // 残せない → **合体元と同時に同じ領域へ**（§1.4・§6.3.2）
            sendUnkeptBrave(state, entry, "コアを置けないため合体元と一緒に")
            continue
        }
        if (forced && usableReserve < need) {
            keepBrave(state, entry, 0)
            continue
        }
        const placeSoul = takeBraveReserveCores(player, need, { auto: true })
        keepBrave(state, entry, need)
        if (placeSoul) placeSoulCoreOnSummoned(player, entry.brave)
    }
    if ((state.pendingBraveKeeps?.length ?? 0) === 0) delete state.pendingBraveKeeps
}

// コアを置いたブレイヴを、スピリット状態でフィールドへ戻す（支払いは呼び出し元が済ませてある）
function keepBrave(
    state: GameState,
    entry: { pid: PlayerId; brave: CardInstance; wasAttacker: boolean; wasCoAttacker?: boolean; wasBlocker: boolean; wasCoBlocker?: boolean; remainedAction?: NonNullable<DestroyContext["braveRemainedAction"]>; hostInstanceId?: string; keptIds?: string[] },
    need: number,
): void {
    const player = state.players[entry.pid]
    entry.brave.cores = need
    player.field.spirits.push(entry.brave)
    const braveName = getCard(entry.brave.cardId).name
    log(state, `${player.name}の${braveName}は、コア${need}個を置いてスピリット状態でフィールドに残った。`)
    emitEvent(state, { type: "braveRemained", pid: entry.pid, cardName: braveName, instanceId: entry.brave.instanceId })
    // 同じホストの残りのエントリに「残した」ことを伝える（バトル継続の質問の候補にするため。#869）。
    // エントリは pendingBraveKeeps の仕組みそのもので運ぶ（state の一時フィールドは使わない）
    if ((entry.wasAttacker || entry.wasCoAttacker || entry.wasBlocker || entry.wasCoBlocker) && entry.hostInstanceId !== undefined) {
        for (const e of state.pendingBraveKeeps ?? []) {
            if (e.hostInstanceId !== entry.hostInstanceId) continue
            e.keptIds = [...(e.keptIds ?? []), entry.brave.instanceId]
        }
    }
    // アタック中なら、ブレイヴがそのままバトルを引き継ぐ（§6.2 の5）。
    // **アタック宣言はやり直さない**＝アタック時効果は再発揮しない（2026-08-25 ユーザー確認。§12 の7）
    refreshLevelAsOverrides(state)
    const role = entry.wasAttacker ? "attacker" : entry.wasCoAttacker ? "coAttacker" : entry.wasBlocker ? "blocker" : entry.wasCoBlocker ? "coBlocker" : null
    if (role) setBattler(state, entry.pid, entry.brave, role)
    // 破壊した側の「ブレイヴをフィールドに残したとき」（destroy の ifBraveRemained。BS25-074）。
    // 発生源の種別・カードIDも渡す（BS25-074 のドローをマジックのドローとして扱い、BS24-094 の倍ドロー確認が出るように。#869）
    if (entry.remainedAction) resolveAction(state, entry.remainedAction.actorPid, null, entry.remainedAction.action, undefined, undefined, entry.remainedAction.sourceType, undefined, undefined, entry.remainedAction.sourceCardId)
    // 残すブレイヴが2つ以上なら、どれでバトルを継続するかを持ち主に聞く（#869）
    maybeAskBattleContinue(state, entry, true)
}

// 同じホストから残したブレイヴのうちバトルの役割を引き継げるものが2つ以上あり、
// バトルが続いているときだけ、全部の「残す／残さない」を決め終わった後に1回聞く（#869。Q19351・Q19352）。
// 非対話（AI同士・自動解決）は今のまま（最後に残したものが続ける）。
// 呼ぶのは keepBrave／sendUnkeptBrave の末尾だけ（＝1体の決着がついた直後）で、
// 同じホストの決着がまだ残っていれば聞かず、最後の1体の決着で聞く。
// 残した直後に別の選択待ち（keepBrave の remainedAction 等）が立っているときは、
// その選択が終わった後で聞くよう再開スタックへ積む（requestTrashReturn と同じ形）。
// brave は kept のときだけ使う。再開スタックからの呼び出しは kept=false で keptIds に含めて渡す
export function maybeAskBattleContinue(
    state: GameState,
    entry: { pid: PlayerId; brave?: CardInstance; wasAttacker: boolean; wasCoAttacker?: boolean; wasBlocker: boolean; wasCoBlocker?: boolean; hostInstanceId?: string; keptIds?: string[] },
    kept: boolean,
): void {
    if (!state.interactiveTargets) return
    if (!entry.wasAttacker && !entry.wasCoAttacker && !entry.wasBlocker && !entry.wasCoBlocker) return
    if (!state.battle) return
    const hostId = entry.hostInstanceId
    if (hostId === undefined) return
    // 同じホストの決着がまだ残っている（＝「残す／残さない」が未決のブレイヴがある）なら聞かない
    if ((state.pendingBraveKeeps ?? []).some((e) => e.hostInstanceId === hostId)) return
    const keptIds = [...(entry.keptIds ?? []), ...(kept && entry.brave !== undefined ? [entry.brave.instanceId] : [])]
    // 決着のあいだに場を離れたものは候補から外す（残っていなければバトルを継続できない）
    const role = entry.wasAttacker ? "attacker" : entry.wasCoAttacker ? "coAttacker" : entry.wasCoBlocker ? "coBlocker" : "blocker"
    const candidates = keptIds.filter((id) => state.players[entry.pid].field.spirits.some((sp) => sp.instanceId === id && canTakeBattleRole(state, entry.pid, sp, role)))
    if (candidates.length < 2) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, action: { type: "askBraveBattleContinueInternal", pid: entry.pid, hostInstanceId: hostId, keptIds, role }, actorPid: entry.pid }])
        return
    }
    suspend(state, {
        pid: entry.pid,
        kind: "option",
        prompt: "どちらでバトルを継続しますか",
        candidates: [],
        options: candidates.map((id, i) => `${i + 1}. ${getCard(state.players[entry.pid].field.spirits.find((sp) => sp.instanceId === id)!.cardId).name}`),
        optional: false,
        optionCards: candidates.map((id) => ({ cardId: state.players[entry.pid].field.spirits.find((sp) => sp.instanceId === id)!.cardId, zone: "field" as const })),
        braveBattleContinue: { pid: entry.pid, instanceIds: candidates, role },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

// 「残す」が選ばれた（doResolveChoice から呼ぶ）。支払いは召喚と同じ payCost に通す
// （フィールドのコアを使ったときの維持コア割れの処理まで共通になる）
export function applyBraveKeep(
    state: GameState,
    info: { pid: PlayerId; instanceId: string; need: number },
    paySources?: PaySource[],
    placeSoulCoreFromReserve?: boolean,
): void {
    const entry = takeBraveKeep(state, info.instanceId)
    if (!entry) return
    // 確認を出した時点では召喚中の維持コア確保分が見えていなかった場合に備え、払う直前にも支払い可能額で確かめる（#771）。
    // 足りなければ、コアを動かす前に「残せない」として合体元と同じ領域へ送る
    if (payableCores(state, info.pid) < info.need) {
        sendUnkeptBrave(state, entry, "コアを置けないため合体元と一緒に")
        return
    }
    // 支払い元の指定が無くリザーブが足りないとき（AI・自動応答）は、フィールドのコアから自動で補う。
    // 確認を出す時点で払えることは flushBraveKeeps が確かめてあるので、ここで不足することはない
    const sources = paySources ?? (placeSoulCoreFromReserve === undefined ? autoPaySources(state, info.pid, info.need) : [])
    const player = state.players[info.pid]
    const placedFromField = payCost(state, info.pid, 0, sources, info.need)
    const soulFromField = sources.some((s) => s.soulCoreToMaintain === true)
    const placeSoul = takeBraveReserveCores(player, info.need - placedFromField, {
        auto: paySources === undefined && placeSoulCoreFromReserve === undefined,
        placeSoulFromReserve: placeSoulCoreFromReserve === true,
        soulFromField,
    })
    keepBrave(state, entry, info.need)
    if (placeSoul) placeSoulCoreOnSummoned(player, entry.brave)
}

// リザーブで足りない分をフィールドのコアから自動で拾う（維持コアを割らない余剰コアを優先する）。
// 支払い元を選ばない応答（AI・自動応答）のための決定的なフォールバック
function autoPaySources(state: GameState, pid: PlayerId, need: number): PaySource[] {
    const player = state.players[pid]
    // 召喚中の維持コアとして確保済みのぶんはリザーブで使える額から除く（#771）
    let short = need - (player.reserve - committedSummonReserve(state, pid))
    if (short <= 0) return []
    const sources: PaySource[] = []
    const targets = [...battlers(player), ...player.field.nexuses]
    for (const surplusOnly of [true, false]) {
        for (const inst of targets) {
            if (short <= 0) break
            const already = sources.find((src) => src.instanceId === inst.instanceId)?.count ?? 0
            const floor = surplusOnly ? instMinLevelCores(inst) : 0
            const usable = Math.max(Math.min(inst.cores - floor, coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid, soulMode: "normalOnly" })) - already, 0)
            if (usable === 0) continue
            const take = Math.min(usable, short)
            if (already > 0) sources.find((src) => src.instanceId === inst.instanceId)!.count += take
            else sources.push({ instanceId: inst.instanceId, count: take })
            short -= take
        }
    }
    return sources
}

// 「残さない」が選ばれた（doResolveChoice から呼ぶ）。合体元と同じ領域へ
export function declineBraveKeep(state: GameState, info: { pid: PlayerId; instanceId: string }): void {
    const entry = takeBraveKeep(state, info.instanceId)
    if (!entry) return
    sendUnkeptBrave(state, entry, "残さず")
}

// 「手元に置く」が選ばれた（braveLeaveReplace）
export function applyBraveToTegamoto(state: GameState, info: { pid: PlayerId; instanceId: string }): void {
    const entry = takeBraveKeep(state, info.instanceId)
    if (entry) sendUnkeptBrave(state, { ...entry, dest: "tegamoto" }, "")
}

export const BRAVE_TO_TEGAMOTO = "手元に置く"

const DEST_LABEL: Record<Exclude<BraveLeaveDest, object>, string> = { trash: "トラッシュ", hand: "手札", deckTop: "デッキの上", deckBottom: "デッキの下", tegamoto: "手元", excluded: "除外" }

// 残さないブレイヴを、合体していたスピリットと同じ領域へ置く（デッキならホストのすぐ隣。BRAVE.md §6.3.2）
function sendUnkeptBrave(state: GameState, entry: { pid: PlayerId; brave: CardInstance; dest?: BraveLeaveDest; wasAttacker?: boolean; wasBlocker?: boolean; hostInstanceId?: string; keptIds?: string[] }, how: string): void {
    const player = state.players[entry.pid]
    const dest = entry.dest ?? "trash"
    const name = getCard(entry.brave.cardId).name
    const zoneId = zoneCardId(entry.brave)
    if (typeof dest === "object" && dest.kind === "kourinOrigin") {
        const destHost = battlers(player).find((s) => s.instanceId === dest.hostInstanceId)
        if (destHost) {
            destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), zoneId]
            refreshLevelAsOverrides(state)
            log(state, `${player.name}の${name}は、${how}${getCard(destHost.cardId).name}の煌臨元カードになった。`)
        } else {
            putToTrash(state, entry.pid, zoneId)
            log(state, `${player.name}の${name}は、${how}トラッシュに置かれた。`)
        }
    } else if (dest === "hand") {
        addToHand(state, entry.pid, [zoneId], { gate: "checked", beforeNotify: () => log(state, `${player.name}の${name}は、${how}${DEST_LABEL[dest]}に置かれた。`) })
    } else if (dest === "tegamoto") {
        player.tegamoto.push(zoneId)
        log(state, `${player.name}の${name}は、${how}オープンして${DEST_LABEL[dest]}に置かれた。`)
    } else if (dest === "deckTop") {
        const at = entry.hostInstanceId === undefined ? 0 : Math.min(1, player.deck.length) // ブレイヴだけが戻るときは一番上
        player.deck.splice(at, 0, zoneId)
        onDeckInsertAt(player, at, 1)
        log(state, `${player.name}の${name}は、${how}${DEST_LABEL[dest]}に置かれた。`)
    } else if (dest === "deckBottom") {
        player.deck.push(zoneId)
        log(state, `${player.name}の${name}は、${how}${DEST_LABEL[dest]}に置かれた。`)
    } else if (dest === "excluded") {
        // 行き先は「残す」確認の前に決まっている。誘発の発生源は置く時点で数え直す
        placeCardsExcludedByDestroyedVanished(state, entry.pid, [zoneId], destroyedVanishedExcludedSources(state, entry.pid, "brave"))
    } else {
        putToTrash(state, entry.pid, zoneId)
        log(state, `${player.name}の${name}は、${how}トラッシュに置かれた。`)
    }
    // 残したブレイヴが2つ以上なら、どれでバトルを継続するかを持ち主に聞く（#869）
    maybeAskBattleContinue(state, { ...entry, wasAttacker: entry.wasAttacker ?? false, wasBlocker: entry.wasBlocker ?? false }, false)
}

// 同じ持ち主の「残しますか？」待ちが2体以上なら、どれから決めるかを持ち主に聞く（BRAVE.md §6.3.2）。聞いたら true
function askBraveKeepOrder(state: GameState, pid: PlayerId): boolean {
    const asks = (state.pendingBraveKeeps ?? []).filter(
        (e) => e.pid === pid && !e.forced && !e.noKeep && !cantSpiritStateBrave(state, pid) && payableCores(state, pid) >= braveKeepCores(e.brave),
    )
    if (asks.length < 2) return false
    suspend(state, {
        pid,
        kind: "option",
        prompt: "合体元が場を離れたブレイヴが複数あります。どのブレイヴから、残すかを決めますか？",
        candidates: [],
        options: asks.map((e, i) => `${i + 1}. ${getCard(e.brave.cardId).name}`),
        optional: false,
        optionCards: asks.map((e) => ({ cardId: e.brave.cardId, zone: "field" as const })),
        braveKeepOrder: { pid, instanceIds: asks.map((e) => e.brave.instanceId) },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    return true
}

// 「これから決める」ブレイヴが選ばれた（doResolveChoice から呼ぶ）。その項目を先頭へ移す
export function pickBraveKeepOrder(state: GameState, instanceId: string): void {
    const list = state.pendingBraveKeeps ?? []
    const at = list.findIndex((e) => e.brave.instanceId === instanceId)
    if (at === -1) return
    const [entry] = list.splice(at, 1)
    entry!.picked = true
    list.unshift(entry!)
}

function takeBraveKeep(
    state: GameState,
    instanceId: string,
): { pid: PlayerId; brave: CardInstance; wasAttacker: boolean; wasBlocker: boolean; dest?: BraveLeaveDest; hostInstanceId?: string; keptIds?: string[] } | undefined {
    const list = state.pendingBraveKeeps ?? []
    const at = list.findIndex((e) => e.brave.instanceId === instanceId)
    if (at === -1) return undefined
    const [entry] = list.splice(at, 1)
    if (list.length === 0) delete state.pendingBraveKeeps
    return entry
}


// メインステップの異魔神ブレイヴ左右入れ替え（Q576）。スピリット状態にせず slot だけを切り替える
// （コア・疲労は動かさない）。2体合体中は左ホストと右ホストの枠を入れ替える（右と左の交換。
// 2026-12-21 ユーザー指定）。検証は呼び出し側（validateSwapImajinSlot）で済んでいる前提
export function swapImajinSlots(state: GameState, pid: PlayerId, braveInstanceId: string): string | null {
    const player = state.players[pid]
    const brave = player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!brave) return "対象のカードが見つかりません"
    const dual = imajinDualSwapHosts(state, pid, braveInstanceId)
    if (dual) {
        ;(dual.left.braveRefs ?? []).find((r) => r.instanceId === braveInstanceId)!.slot = "right"
        ;(dual.right.braveRefs ?? []).find((r) => r.instanceId === braveInstanceId)!.slot = "left"
        refreshLevelAsOverrides(state)
        log(state, `${player.name}は${getCard(brave.cardId).name}の左右を入れ替えた（${getCard(dual.right.cardId).name}が左、${getCard(dual.left.cardId).name}が右）。`)
        return null
    }
    const targetSlot = imajinSwapTargetSlot(state, pid, braveInstanceId)
    if (!targetSlot) return "このブレイヴの左右は入れ替えられません"
    const host = battlers(player).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
    const ref = host ? (host.braveRefs ?? []).find((r) => r.instanceId === braveInstanceId) : undefined
    if (!host || !ref) return "対象のカードが見つかりません"
    ref.slot = targetSlot
    refreshLevelAsOverrides(state)
    log(state, `${player.name}は${getCard(host.cardId).name}に合体している${getCard(brave.cardId).name}を${targetSlot === "left" ? "左" : "右"}合体に入れ替えた。`)
    return null
}
