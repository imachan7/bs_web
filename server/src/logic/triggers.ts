// 誘発の発火とマジックの解決（EffectModules.ts から分割。2026-08-10）
import { bindEntry } from "./entryBinding"
import { levelStillMet } from "./levelRecheck"
//
// EffectModules.ts が4640行まで肥大化し、読み書き（とくにサブエージェントへの委譲）の
// コストが上がっていたため、境界が明確だった「イベント発火」セクションを切り出したもの。
// **中身は移設しただけで、ロジックは一切変えていない。**
//
// ⚠️ EffectModules.ts とは相互 import の関係にある（こちらは destroySpirit / removeCores 等を、
// あちらは fireTrigger / resolveMagic 等を使う）。GameState.ts ↔ EffectModules.ts と同じ形で、
// CommonJS の循環require（関数宣言はホイストされ、呼び出しは対戦処理中＝読み込み完了後）で安全に動く。
// 呼び出し側の互換のため、EffectModules.ts がここの export を再エクスポートしている
import { noteCoverage } from "../../../shared/coverage"
import { markPays } from "./actions/pay"
import { wrapWithRepeat } from "./actions/combinedAttackRepeat"
import type {
    CardInstance, EffectAction, EffectDef, GameState, PlayerId,
    ResolvedTargetFilter, ResumeFrame, TimedContent,
    TriggerEvent
} from "../type"
import {
    currentLevel, findInstanceAnywhere,
    getCard,
    log, opponentOf, pushResumeFrames, withWaitingEvent
} from "./GameState"
import { canFireWhileWaiting, destroyContextOf, isLeaveRelatedTrigger, waitingEventFor, frameWaitingEvent } from "../../../shared/rules/waiting"
// 共有ルール層（shared/）へ移設した純粋述語。サーバー／クライアントで同一実装を使う。
// 外部から EffectModules 経由で import している箇所を壊さないため、再エクスポートで名前を残す
import type { KeywordInfo } from "../../../shared/rules"
import type { Keyword } from "../types/keyword"
import { combinedGateOk, entryActive } from "../../../shared/rules/effectStop"
import { instStaticKidoColors, kidoActionColors } from "../../../shared/rules/keywordState"
import { grantReaches } from "../../../shared/rules/lend"
import { isCombinedAttackEntry } from "../../../shared/rules/effectHeading"
import { isTriggerSuppressed, triggerStopped } from "../../../shared/rules/triggerSuppression"
export { isTriggerSuppressed }
import {
    activeConstraints,
    auraAmount, auraAppliesTo,
    braveBothSlotsMet,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp, effectSources,
    hasArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    hasMagicImmunity,
    hasBounceImmunity,
    instanceSymbolCount, instColors,
    instEffectsSuppressed,
    instNonContinuousEffectsSuppressed,
    nexusEffectsStopped,
    instHasColor,
    instHasCost,
    instHasTriggerEffect,
    isUntargetableByOpponent, isVirtualSource,
    cardNameContains,
    matchesTarget, fieldCandidates,
    battlePartnerMatchesKinds,
    battleKindMatches,
    timedContentsFor,
    timedContentsOn,
    KEYWORDS,
    instMatchesCostFilter, matchesFamilyFilter,
    firesAs,
    firesAt,
    headingRewritesOn,
    printedTrigger,
    sideOf,
    noSummonTriggerByCost,
    spiritHasFamily, spiritHasKeyword,
    spiritHasKeywordOrLabel, instHasStaticKeyword,
    effectActiveOn,
    isOnFieldAnyZone,
    instIsCombined,
    bravesOf,
    braveHostKindMatches,
    combinedBraveColorsOk, opponentFieldColorCount,
    ownFieldOnlyColor,
    ownAllHaveFamily,
    ownAllHaveTeam,
    ownTeamAtLeast,
    ownFamilyNameKindsAtLeast,
} from "../../../shared/rules"
export type { KeywordInfo }
export {
    activeConstraints,
    auraAmount,
    auraAppliesTo,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp,
    effectSources,
    hasArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    hasMagicImmunity,
    hasBounceImmunity,
    instanceSymbolCount,
    instColors,
    instHasColor,
    instHasCost,
    instHasTriggerEffect,
    isUntargetableByOpponent,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
}

import {
    findSpiritAny,
    requestActivationConfirm,
    resolveAction
} from "./EffectModules"
import { isOnceUsed, markOnceUsed, revertOnceUsed } from "./oncePerTurn"
import { finishSummonEffect } from "./keywords/burst"
import { keishoExcludedTeamAtLeast } from "./soulCore"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import type { CollectedTrigger } from "./blockDeclared"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { derivedHoldId, holdDerived } from "./derivedSettle"
export { resolveMagic } from "./magic/cast"
export { findMagicNegateSource, applyMagicNegateChoice, declineMagicNegateChoice } from "./magic/negate"
export { bothSidesPids, findBothSidesRedirectSource, bothSidesRedirectKeepPid, applyBothSidesRedirectToCandidates, BOTH_SIDES_REDIRECT_OPTIONS, applyMagicSideChoice } from "./magic/redirect"
export { resolveMagicEffects, MAGIC_REPEAT_OPTIONS, applyMagicRepeatChoice } from "./magic/resolve"

// ---- イベント発火 ----

// selfInstance が持つ、指定イベントの誘発効果を実行する。
// レベル条件を満たすものだけ発動する。
// battleRole はバトルの結果で起きる誘発のとき、selfInstance がアタッカーかブロッカーか。
// 見出し（heading）を持つエントリはその側で発揮するときだけ発火する（shared/rules/effectHeading.ts）。
// バーストの効果による、owner 側の召喚か（burstSummonOnly の判定。BS17-044）
export function summonedByBurst(state: GameState, owner: PlayerId): boolean {
    return state.currentEffectSource?.burst === true && state.currentEffectSource.pid === owner
}

// 『このスピリットの召喚時』効果の発火。解決中だけ GameState.resolvingSummonTriggerPid を立て、
// 「相手のスピリットの召喚時効果を受けない」（BS05リトルナイト・ランスロットLv3）が isEffectBlocked で判定できるようにする。
// 選択待ちで中断した場合はフラグを残し、handleAction の事後フックが選択の解決後にクリアする
export function fireSummonTrigger(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    byFushi = false,
    // 発揮する効果 id を絞る（fireEffect の「効果1つ」。付与された誘発は発揮しない）
    onlyEffectIds?: string[],
    // 召喚の時点の値を運ぶ（効果の出口へ回すと、解決時にはバーストの効果の中ではない）
    byBurst: boolean = summonedByBurst(state, owner),
    paidWithSoulCore?: boolean, // 召喚コストの支払いに[ソウルコア]を使った（部品 C。IfCond が読む）
): void {
    // globalConstraint "noSummonTriggerByCost"（BS08共鳴する音叉の塔）：コストが低いスピリットの
    // 『このスピリットの召喚時』効果は発揮されない
    if (noSummonTriggerByCost(state, selfInstance, owner)) {
        log(state, `${getCard(selfInstance.cardId).name}：コストが低いため、召喚時効果は発揮されなかった。`)
        return
    }
    // 召喚時効果の中で別のスピリットが召喚されたら積み重ねる。選択待ちで止まったら、handleAction の事後フックが内側から順に閉じる
    ;(state.summonEffectSources ??= []).push({ pid: owner, instanceId: selfInstance.instanceId, cardId: selfInstance.cardId, level: currentLevel(selfInstance).level, cost: getCard(selfInstance.cardId).cost, colors: instColors(selfInstance) })
    state.resolvingSummonTriggerPid = owner
    fireTrigger(state, owner, selfInstance, "onSummon", undefined, undefined, byFushi, undefined, undefined, onlyEffectIds, undefined, undefined, byBurst, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore)
    if (!state.pendingChoice) {
        delete state.resolvingSummonTriggerPid
        finishSummonEffect(state)
    }
}

// 付与された『召喚時』（継続付与・この個体への一時付与）があるか。効果の中の召喚で、誘発しない件を列に積まないための先読み
export function hasGrantedSummonTrigger(state: GameState, owner: PlayerId, inst: CardInstance): boolean {
    if (collectGrantedTriggerActions(state, owner, inst, "onSummon", undefined, undefined).length > 0) return true
    if (timedContentsOn(state, inst).some((g) => g.type === "grantTrigger" && firesAt(g, "onSummon", sideOf("onSummon", undefined), headingRewritesOn(state, owner, inst)))) return true
    // 別カードの誘発エントリを借りたもの（grantEntry。イリテバン #505）：fireTrigger の entries に
    // 入るので、ここで見ないと fireSummonSequence の else 分岐で効果の中でも即解決されてしまう（#885 C）
    return timedContentsOn(state, inst).some(
        (g) =>
            g.type === "grantEntry" &&
            "cardId" in g &&
            getCard(g.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon" && entryActive(state, owner, inst, e, currentLevel(inst).level)),
    )
}

// 「ターンに1回」の消費を戻す（発揮しなかったと分かったとき）。GameEngine の revertActivatedUse の誘発版
export function revertOncePerTurn(state: GameState, inst: CardInstance, effectId: string): void {
    revertOnceUsed(state, inst, effectId, "triggeredUsedTurn")
}

// 同時破壊グループの「使った」印を戻す（「〜できる」を断った・コストが払えず不発だったとき）。
// 次に破壊される1体でまた提示できるようにする（fix/destroyed-trigger-once）。
// キーが無い（グループが無効／perDestroyed で最初から印を付けていない）ときは何もしない
export function revertDestroyGroupUsage(state: GameState, instanceId: string, effectId: string): void {
    const g = state.destroyGroup
    if (!g) return
    const key = `${instanceId}:${effectId}`
    const at = g.used.findIndex((k) => k === key || k.endsWith(`|${key}`))
    if (at !== -1) g.used.splice(at, 1)
}

export function fireTrigger(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    event: TriggerEvent,
    battleRole?: "attacker" | "blocker",
    targetInstanceId?: string,
    byFushi?: boolean, // 【不死】の効果で召喚されたときの召喚か（onSummon限定。condition.selfSummonedByFushi の判定に使う。BS13-014 闇騎士アグラヴェイン）
    byOpponent?: boolean, // 相手によって破壊されたか（onDestroy限定。condition.selfDestroyedByOpponent の判定に使う。reviveOnDestroy.when.byOpponentと同じ判定＝相手の効果 または バトルのBP比較。BS13-010スカルザード）
    fromHand?: boolean, // 器BS16：onDeploy限定：手札から配置されたか（effect.fromHandOnly の判定に使う。BS16-062天下眺める絶景門）
    onlyEffectIds?: string[], // fireSummonTrigger と同じ
    collect?: CollectedTrigger[], // 渡されたら解決せず、同時発揮の1件ずつとして積んで返る（blockDeclared.ts）
    asCard?: { cardId: string; level: number }, // 別カードの効果エントリを selfInstance が発揮したものとして解く（replayOpponentSummonEffect）。Lv は記録した値、ブレイヴと付与分は見ない
    byBurst?: boolean, // onSummon限定：バーストの効果による召喚か（burstSummonOnly の判定）
    battleOpponentId?: string, // onBattleWin／onBattleDestroy／onBattleLose：バトルの相手（勝者側では敗者、敗者側では勝者）。grantTrigger の targetFilter と、種別の既定判定（battlePartnerMatchesKinds）が読む。action には渡さない（既存の効果が指定済みの対象と取り違えるため）
    battleOpponent?: CardInstance, // 相手が既に場から離れているとき（相打ちの解決後）に、相手の写しを直接渡す。種別の既定判定だけが読み、id で引けた場合はそちらを使わない
    battleOpponentKind?: "spirit" | "ultimate", // onBattleLose：破壊が起きた時点で決めた勝者の種別。渡されたら id からの引き直しよりこちらを優先する（解決時に勝者が場を離れていても判定できる）
    wasAttacker?: boolean, // onDestroy・onBattleEnd：この個体がアタッカーだったか。付与誘発の selfWasAttacker が読む（BS14-032・BS31-044）
    blockedByDirectedTarget?: boolean, // onBlocked：このブロックが指定アタックの指定先によるものか（condition.blockedByDirectedTarget の判定に使う。BS30-X01-2 後半）
    paidWithSoulCore?: boolean, // onSummon：召喚コストの支払いに[ソウルコア]を使った（部品 C）
    soulCoreAtLeave?: boolean, // onDestroy／onVanish：破壊／消滅の時点で[ソウルコア]が置かれていた（BS31-021-1）
): void {
    // 待機状態のカードは、場を離れることに関係する誘発しか発揮できない（PENDING_STATE.md §3 P4）
    if (!canFireWhileWaiting(selfInstance, event)) return
    const related = isLeaveRelatedTrigger(event)
    // 「持つ効果すべては発揮されない」を受けている個体（BS07ルナースラッシュ／BS03ゴーレムクラフトで
    // スピリット化されたネクサス）は誘発も出さない。期間つきの「誘発・起動・Uトリガーだけを発揮しない」
    // （BS28-082：exceptContinuous）も、fireTrigger は kind:"triggered" しか扱わないので同じく出さない
    if (instEffectsSuppressed(selfInstance) || instNonContinuousEffectsSuppressed(selfInstance) || nexusEffectsStopped(state, owner, selfInstance)) {
        log(state, `${getCard(selfInstance.cardId).name}の効果は発揮されなかった。`)
        return
    }
    const timed = timedContentsOn(state, selfInstance)
    // 「『〜時』効果は発揮されない」は、エントリごとに印刷された見出しで照合する（printedTrigger。書き換えで別の時に発揮しても止めない。Q24751）
    const stopped = (printed: TriggerEvent): boolean => triggerStopped(state, owner, selfInstance, printed)
    let anyStopped = false
    const card = getCard(asCard?.cardId ?? selfInstance.cardId)
    // 消滅待機の個体は、取り除き直前のLvでエントリの発揮判定をする（PENDING_STATE §1。fieldEventTriggers と同じ読み）
    const waitLevel = selfInstance.waiting?.kind === "vanish" ? selfInstance.waiting.levelAtVanish : undefined
    const level = asCard?.level ?? waitLevel ?? currentLevel(selfInstance).level
    // 見出しの書き換え（アタックシフト・ブレイブチャージ・ドラグノ近衛兵 等）は「追加」：元の時にも発揮する（shared/rules/effectHeading.ts）
    const rewrites = headingRewritesOn(state, owner, selfInstance)
    const side = sideOf(event, battleRole)
    // src は**その効果エントリを持っているカードの個体**。ホスト自身のこともあれば、
    // 合体しているブレイヴのこともある（下の entries を参照）。
    // レベル判定と【合体時】のゲートは src で行う（ブレイヴは合体状態のレベル表を引く）
    const matches = (effect: EffectDef, src: CardInstance = selfInstance): effect is Extract<EffectDef, { kind: "triggered" }> => {
        if (effect.kind !== "triggered") return false
        if (!firesAt(effect, event, side, rewrites)) return false
        if (onlyEffectIds !== undefined && !onlyEffectIds.includes(effect.id)) return false
        // 【合体時】＝合体しているときだけ発揮する（BRAVE.md §12.3）。
        // 『このスピリットの**合体アタック時**』もこの形で表す（＝ブレイヴが付いているときだけの『アタック時』。
        // 2026-08-25 ユーザー確認）
        if (!entryActive(state, owner, src, effect, src === selfInstance ? level : currentLevel(src).level, selfInstance)) return false
        // 『合体アタック時』は合体していないとそのタイミング自体が起きない。combinedEffectsUsable の
        // 付与（BS30-X08-4）で【合体時】ゲートが通っても発火しない（Q20532）
        if (isCombinedAttackEntry(effect) && !instIsCombined(selfInstance)) return false
        // 【合体時】の色条件（X008）。ホストは selfInstance 側（合体スピリットは1体）
        if (
            effect.kind === "triggered" &&
            !combinedBraveColorsOk(state.players[owner], selfInstance, effect.combinedBraveColors)
        ) {
            return false
        }
        // ブレイヴ側の hostKinds（合体先の種別が合うときだけ発揮。キーワード版と同じ意味。Q20486・#882）。
        // 判定は braveHostKindMatches の1か所。src が合体ブレイヴならそのホストで、『このブレイヴの
        // 召喚時』のように src 自身が主体の誘発でも src のホスト（直接合体した先）で判定する
        if (effect.hostKinds !== undefined && !braveHostKindMatches(state, owner, src, effect.hostKinds)) return false
        // 器BS16：fromHandOnly（trigger:"onDeploy"限定。BS16-062／BS16-064）
        if (effect.fromHandOnly && !fromHand) return false
        // trigger:"onSummon"限定：バースト効果そのものが起こした召喚のみ（BS17-044）
        if (effect.burstSummonOnly && byBurst !== true) return false
        // turn（BS13-010スカルザードLv2＝『相手のターン』）：発生源の持ち主基準でown/opponentを絞る
        if (effect.turn === "own" && owner !== state.turnPlayer) return false
        if (effect.turn === "opponent" && owner === state.turnPlayer) return false
        // 「この効果はターンに1回しか使えない」（発生源1体につき。BS11-032 天王神獣スレイ・ウラノス）
        if (effect.oncePerTurn === true && isOnceUsed(state, owner, src, effect, "triggeredUsedTurn")) return false
        // 〔ゲームに1回：同名〕（BS24-X01）。プレイヤーごとに、同じカード名で2回目以降は発揮しない
        if (effect.oncePerGameByName === true && (state.players[owner].usedOncePerGameNames ?? []).includes(getCard(src.cardId).name)) return false
        // 「BPを比べ相手のスピリットだけを破壊したとき／に破壊されたとき」の既定（ULTIMATE_PLAN B1）：
        // バトルの相手が渡っているとき、種別の明示（condition.battleOpponentMatches）が無いエントリは、
        // 相手がスピリットのときだけ発揮する。battleOpponentMatches があるエントリは下の条件判定に任せる。
        // grantTrigger の targetFilter は tempGranted 側で判定するので、ここでは見ない（そちらが優先）
        if (
            (event === "onBattleWin" || event === "onBattleDestroy" || event === "onBattleLose") &&
            (battleOpponentId !== undefined || battleOpponent !== undefined || battleOpponentKind !== undefined) &&
            !(effect.condition !== undefined && typeof effect.condition === "object" && "battleOpponentMatches" in effect.condition)
        ) {
            // 種別が action で運ばれてきたときはそれをそのまま使う（onBattleLose：破壊が起きた時点で決めたもの。
            // 解決時に id から引き直すと、先に解決した効果で相手が場を離れていた場合に発揮しなくなる）
            if (battleOpponentKind !== undefined) {
                if (!battleKindMatches(battleOpponentKind)) return false
            } else {
                const other = battleOpponentId !== undefined ? findSpiritAny(state, battleOpponentId)?.inst : undefined
                const otherInst = other ?? battleOpponent
                if (!otherInst || !battlePartnerMatchesKinds(otherInst)) return false
            }
        }
        if (effect.condition === "selfWasAttacker") {
            // 26系【地鳴】の『アタック中』窓: selfがこのバトルのアタッカーのときだけ発火
            if (state.battle?.attackerInstanceId !== selfInstance.instanceId) return false
        }
        // blockedByDirectedTarget（onBlocked 限定。BS30-X01-2 後半）は、ほかの軸と組み合わせても
        // 単独で書いても効くよう、条件の分岐の連なりより前に独立して判定する。
        // 指定先が場を離れて通常のアタックに戻った場合は directed が立たないので付かない
        if (
            effect.condition !== undefined &&
            typeof effect.condition === "object" &&
            "blockedByDirectedTarget" in effect.condition &&
            blockedByDirectedTarget !== true
        ) return false
        // selfHasSoulCore も単独・battleOpponentMatches との併記（BS34-038-2）のどちらでも効くよう、
        // 分岐の連なりより前で独立して判定する
        if (
            effect.condition !== undefined &&
            typeof effect.condition === "object" &&
            "selfHasSoulCore" in effect.condition &&
            !selfHasSoulCore(state, src)
        ) return false
        if (effect.condition && typeof effect.condition === "object") {
            if ("opponentNexusColorsAtLeast" in effect.condition) {
                // 溶海竜プレシオスLv3：持ち主から見て相手フィールドのネクサスの色数（重複除く）が
                // opponentNexusColorsAtLeast 以上のときのみ発火
                const oppNexuses = state.players[opponentOf(owner)].field.nexuses
                const colors = new Set(oppNexuses.flatMap((n) => instColors(n)))
                if (colors.size < effect.condition.opponentNexusColorsAtLeast) return false
            } else if ("ownSpiritMatches" in effect.condition) {
                const filter = effect.condition.ownSpiritMatches
                if (!fieldCandidates(state.players[owner], filter).some((s) => matchesTarget(state, owner, s, filter, src.instanceId))) return false
            } else if ("anySideSpiritMatches" in effect.condition) {
                const filter = effect.condition.anySideSpiritMatches
                const anySide = (["p1", "p2"] as PlayerId[]).some((p) => fieldCandidates(state.players[p], filter).some((s) => matchesTarget(state, owner, s, filter, src.instanceId)))
                if (!anySide) return false
            } else if ("ownFieldHasColorNexus" in effect.condition) {
                // 天使キュリオ：発生源の持ち主のフィールドに指定色のネクサスがあるときのみ発火
                const color = effect.condition.ownFieldHasColorNexus
                if (
                    !state.players[owner].field.nexuses.some((n) => instHasColor(n, color))
                ) {
                    return false
                }
            } else if ("targetSameLevelAsSelf" in effect.condition) {
                // 剣竜ステゴラーサウルス：ブロックしてきたスピリット（targetInstanceId）のLvが
                // selfのLvと同じときのみ発火（未指定/不在なら発火しない）
                if (targetInstanceId === undefined) return false
                const target = findInstanceAnywhere(state, targetInstanceId)
                if (!target) return false
                if (currentLevel(target).level !== level) return false
            } else if ("firstAttackOfTurn" in effect.condition) {
                // ダックル：そのターンの最初のアタックのときのみ発火（doAttackが宣言時に加算する）
                if (state.attacksThisTurn !== 1) return false
            } else if ("lastFunsaiHasNexus" in effect.condition) {
                // 伝説巨人ジュード：直前の【粉砕】で破棄したカードの中にネクサスカードがあったときのみ発火
                if ((state.lastFunsai?.nexuses ?? 0) === 0) return false
            } else if ("lastFunsaiHasSpirit" in effect.condition) {
                // 爆砕巨人ダグラスLv2-3：直前の【粉砕】で破棄したカードの中にスピリットカードがあったときのみ発火
                if ((state.lastFunsai?.spirits ?? 0) === 0) return false
            } else if ("targetMinBp" in effect.condition) {
                // 鍵鎚のヴァルグリンドLv2：ブロックしたスピリット（targetInstanceId）の実効BPがこれ以上のときのみ発火
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                if (effectiveBp(state, found.pid, found.inst) < effect.condition.targetMinBp) return false
            } else if ("targetBlockedMaxBp" in effect.condition) {
                // SD01-024 人馬機兵アトリーズLv2：ブロックしたスピリット（targetInstanceId）の実効BPが
                // これ以下のときのみ発火（targetMinBp の鏡）
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                if (effectiveBp(state, found.pid, found.inst) > effect.condition.targetBlockedMaxBp) return false
            } else if ("targetHasColor" in effect.condition) {
                // 鉄蠍竜スコルド・ゴランLv3：ブロックしたスピリット（targetInstanceId）がこの色を持つときのみ発火
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                if (!instHasColor(found.inst, effect.condition.targetHasColor)) return false
            } else if ("targetMaxCost" in effect.condition) {
                // 激神皇カタストロフドラゴンLv3：ブロックしたスピリット（targetInstanceId）のコストがこれ以下のときのみ発火
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                if (!instMatchesCostFilter(found.inst, { max: effect.condition.targetMaxCost })) return false
            } else if ("targetMinCost" in effect.condition) {
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                if (!instMatchesCostFilter(found.inst, { min: effect.condition.targetMinCost })) return false
            } else if ("targetNotMaxLevel" in effect.condition) {
                // BS07神帝獣スフィン・クロスLv3：ブロックしたスピリット（targetInstanceId）が
                // そのカードの最高Lvに達していないときのみ発火
                if (targetInstanceId === undefined) return false
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) return false
                const maxLevel = getCard(found.inst.cardId).levels.reduce(
                    (max, lv) => Math.max(max, lv.level),
                    0,
                )
                if (currentLevel(found.inst).level >= maxLevel) return false
            } else if ("battleLoserMaxCost" in effect.condition) {
                // BS07天刃の勇者ヴォルザLv2：直前のバトルで破壊した相手のコストがこれ以下のときのみ。
                // resolveBattle が onBattleWin を発火させるのは「BP比較で相手だけを破壊した」枝で、
                // その直前に lastBattleDestroyedCost を必ず記録している。よって値は常に有効で、
                // **0 を「未記録」と読み替えてはいけない**（コスト0のスピリットが実在する）
                if (state.lastBattleDestroyedCost > effect.condition.battleLoserMaxCost) return false
            } else if ("opponentHandAtLeast" in effect.condition) {
                // BS08ボクルガー：発生源の持ち主から見た相手の手札枚数がこれ以上のときのみ発火。
                // サーバー内部のstate.players[opp].handは常に実配列（隠匿マスクはviewFor変換時のみ）
                if (state.players[opponentOf(owner)].hand.length < effect.condition.opponentHandAtLeast) return false
            } else if ("ownHandAtLeast" in effect.condition) {
                if (state.players[owner].hand.length < effect.condition.ownHandAtLeast) return false
            } else if ("bothFieldsHaveMinBpSpirit" in effect.condition) {
                // BS11-008 爆竜ドラゴニックベアード：お互いのフィールドにBP10000以上のスピリットがいるとき
                const min = effect.condition.bothFieldsHaveMinBpSpirit
                const has = (p: PlayerId) =>
                    state.players[p].field.spirits.some((sp) => effectiveBp(state, p, sp) >= min)
                if (!has("p1") || !has("p2")) return false
            } else if ("battleOpponentMatches" in effect.condition) {
                const battle = state.battle
                if (!battle) return false
                const otherId =
                    battle.attackerInstanceId === src.instanceId
                        ? battle.blockerInstanceId
                        : battle.attackerInstanceId
                if (!otherId) return false
                const other = findSpiritAny(state, otherId)
                if (!other || !matchesTarget(state, other.pid, other.inst, effect.condition.battleOpponentMatches, src.instanceId)) return false
            } else if ("requirePrevAttackerCombined" in effect.condition) {
                // BS10-047赤ずきん妖精ルージュLv3：直前のアタック宣言が発生源の持ち主自身の
                // 合体スピリットによるものだったときのみ発火（doAttackがスライドさせるprevAttackerCombinedPid）
                if (state.prevAttackerCombinedPid !== owner) return false
            } else if ("ownLifeAtMost" in effect.condition) {
                // BS12-X05戦神乙女ヴィエルジェ：発生源の持ち主のライフがこの数以下のときのみ発火
                if (state.players[owner].life > effect.condition.ownLifeAtMost) return false
            } else if ("selfHasBraveNamed" in effect.condition) {
                const wanted = effect.condition.selfHasBraveNamed
                if (!bravesOf(state.players[owner], selfInstance).some((b) => getCard(b.cardId).name === wanted)) return false
            } else if ("selfHasBraveFamily" in effect.condition) {
                const f = effect.condition.selfHasBraveFamily
                const wanted = Array.isArray(f) ? f : [f]
                if (!bravesOf(state.players[owner], selfInstance).some((b) => getCard(b.cardId).family.some((x) => wanted.includes(x)))) return false
            } else if ("selfSummonedByFushi" in effect.condition) {
                // BS13-014闇騎士アグラヴェイン：その召喚が【不死】によるものだったときのみ発火
                if (byFushi !== true) return false
            } else if ("selfDestroyedByOwnEffect" in effect.condition) {
                const dc = destroyContextOf(selfInstance)
                const want = effect.condition.selfDestroyedByOwnEffect.sourceFamily
                const fams = dc?.sourceCardId !== undefined ? getCard(dc.sourceCardId).family : []
                if (dc === undefined || dc.battle !== undefined || dc.sourcePid !== owner || !(Array.isArray(want) ? want : [want]).some((f) => fams.includes(f))) return false
            } else if ("selfDestroyedByUltimate" in effect.condition) {
                const dc = destroyContextOf(selfInstance)
                if (dc?.sourcePid === undefined || dc.sourcePid === owner) return false
                if (!(dc.battle !== undefined ? dc.battle.byUltimate : dc.sourceType === "ultimate")) return false
            } else if ("selfDestroyedByOpponent" in effect.condition) {
                // BS13-010スカルザード：相手によって破壊されたときのみ発火
                if (byOpponent !== true) return false
            } else if ("selfVanishedByOpponent" in effect.condition) {
                // BS25-020フーガ：相手の効果でコアが0個になった消滅のときのみ発火（消滅待機の byOpponent で運ぶ）
                if (byOpponent !== true) return false
            } else if ("ownNameIncludesCountAtLeast" in effect.condition) {
                // BS07マカロニペンタン：持ち主のフィールドに[皇帝アンプルール]/[女帝ペンプレス]がいるときのみ発火
                const { names, count } = effect.condition.ownNameIncludesCountAtLeast
                const total = state.players[owner].field.spirits.filter((s) =>
                    names.some((n) => cardNameContains(s, n)),
                ).length
                if (total < count) return false
            } else if ("ownNexusNameKindsAtLeast" in effect.condition) {
                // 器BQ：カード名にnameContainsを含む自分のネクサスの「異なるカード名の種類数」（同名は1種類）
                // がcount以上のときのみ発火（BS13-048古代戦艦アルゴ・ゴレム：「古代戦艦」が4種類）
                const { nameContains, count } = effect.condition.ownNexusNameKindsAtLeast
                const kinds = new Set(
                    state.players[owner].field.nexuses
                        .filter((n) => cardNameContains(n, nameContains))
                        .map((n) => getCard(n.cardId).name),
                )
                if (kinds.size < count) return false
            } else if ("ownFamilyNameKindsAtLeast" in effect.condition) {
                // F14：指定系統の自分のスピリットの異なるカード名の種類数（BSC16-X01-3）
                if (!ownFamilyNameKindsAtLeast(state, owner, effect.condition.ownFamilyNameKindsAtLeast)) return false
            } else if ("ownBurstSet" in effect.condition) {
                // 発生源の持ち主が自分のバーストエリアにカードをセットしている間だけ発火（docs/design/BURST.md）。
                // false指定時は**セットしていない**間だけ発火（SD06-009キジ・トリアLv2）
                if (state.players[owner].burstSet !== effect.condition.ownBurstSet) return false
            } else if ("opponentBurstSet" in effect.condition) {
                if (state.players[opponentOf(owner)].burstSet !== effect.condition.opponentBurstSet) return false
            } else if ("opponentFieldColorsAtLeast" in effect.condition) {
                // BS15共通器：持ち主から見た相手フィールドの色の種類数がこれ以上のときのみ発火
                const { opponentFieldColorsAtLeast, spiritsOnly } = effect.condition
                if (opponentFieldColorCount(state, owner, spiritsOnly === true) < opponentFieldColorsAtLeast) return false
            } else if ("ownFieldOnlyColor" in effect.condition) {
                // BS15共通器：発生源の持ち主のフィールドが指定色1色だけのときのみ発火
                const { ownFieldOnlyColor: color, spiritsOnly } = effect.condition
                if (!ownFieldOnlyColor(state, owner, color, spiritsOnly === true)) return false
            } else if ("ownAllHaveTeam" in effect.condition) {
                // 26系「自分のスピリット/ネクサスすべてが【X】を持つなら」：
                // 1体以上いて全員が指定チーム（CardData.team）所属のときのみ発火。0体では不成立
                if (!ownAllHaveTeam(state, owner, effect.condition.ownAllHaveTeam)) return false
            } else if ("ownAllHaveFamily" in effect.condition) {
                if (!ownAllHaveFamily(state, owner, effect.condition.ownAllHaveFamily)) return false
            } else if ("ownTeamAtLeast" in effect.condition) {
                // 26系「【X】を持つ自分のスピリットがN体以上いるなら」：
                // AuraCondition.ownTeamAtLeastと同じ判定（restedOnly指定時は疲労状態の個体だけを数える）
                if (!ownTeamAtLeast(state, owner, effect.condition.ownTeamAtLeast, getCard(src.cardId).type)) return false
            } else if ("soulCoreIn" in effect.condition) {
                if (!soulCoreInZone(state, owner, effect.condition.soulCoreIn)) return false
            } else if ("ownKeishoExcludedTeamAtLeast" in effect.condition) {
                // 26系「この継召で【X】を持つカードをN枚以上除外していたなら」：
                // 直近の《継召》で除外したカード（keishoExcludedCardIds）で判定する
                if (!keishoExcludedTeamAtLeast(state, effect.condition.ownKeishoExcludedTeamAtLeast)) return false
            } else if ("summonedBy" in effect.condition) {
                // 26系「【Fチェンジ】で召喚していたなら」：発生源自身（src）の召喚経路が一致するときのみ発火
                if (src.summonedBy !== effect.condition.summonedBy) return false
            } else if ("braveBothSlots" in effect.condition) {
                if (!braveBothSlotsMet(state, owner, src, effect.condition.braveBothSlots)) return false
            }
        }
        if (stopped(printedTrigger(effect, side))) return noteStopped()
        return true
    }
    const noteStopped = (): false => {
        if (!anyStopped) log(state, `${getCard(selfInstance.cardId).name}の効果は発揮されなかった。`)
        anyStopped = true
        return false
    }
    // 付与された誘発効果（kind: "effectGrant"。アルカナビースト・ケン）：持ち主フィールドの発生源から
    // target/nameIncludes 一致でこのインスタンスに継続付与された誘発効果を、静的effectsの末尾に合成する
    // （grantedのlevelsは常に有効扱い。発生源自身もnameIncludes一致すれば対象に含む）
    // 加えて、timedEffect の grantTrigger でこの個体1体に直接付与された、このターン限りの
    // 誘発効果も同様に合成する（BS08メテオストーム）
    const tempGranted = timed
        .filter((g): g is Extract<TimedContent, { type: "grantTrigger" }> => g.type === "grantTrigger")
        .filter((g) => firesAt(g, event, side, rewrites) && (g.battleRole === undefined || g.battleRole === battleRole))
        .filter((g) => !stopped(printedTrigger(g, side)) || noteStopped())
        .filter((g) => {
            if (g.targetFilter === undefined) return true
            const otherId = targetInstanceId ?? battleOpponentId
            const other = otherId !== undefined ? findSpiritAny(state, otherId) : null
            return other != null && matchesTarget(state, other.pid, other.inst, g.targetFilter as unknown as ResolvedTargetFilter)
        })
        .map((g): EffectAction => (g.optional ? { type: "grantedTriggerAskInternal", action: g.action } : g.action))
    const grantedActions: { action: EffectAction; grantId?: string }[] = onlyEffectIds !== undefined || asCard !== undefined ? [] : [
        ...collectGrantedTriggerActions(state, owner, selfInstance, event, targetInstanceId, battleRole, wasAttacker, byOpponent).filter(() => !stopped(event) || noteStopped()),
        ...tempGranted.map((action) => ({ action })),
    ]

    // ⚠️ **合体しているブレイヴの誘発効果もここで発火させる**（docs/design/BRAVE.md §4）。
    // 継続効果は effectSources が拾うが、**誘発は個体ごとの fireTrigger を通る**ため、
    // ここで合流させないと【合体時】の『アタック時』『バトル時』などが一度も発火しない
    // （2026-08-25 に実カードで発覚。coverage:effects が「一度も適用されていない」と報告した）。
    //
    // **self はホストのまま**にする：合体スピリットは1体なので、効果文の「このスピリット」は
    // 合体スピリット＝ホスト側の個体を指す（refresh{target:"self"}・selfBuff などが正しく当たる）。
    // レベル判定だけはブレイヴ側の合体状態のレベル表を引く必要があるので、発生源を持ち回る
    if (event === "onAttack" || (event === "onBlock" && (rewrites.attackToBlock || rewrites.combinedAttackToBlock))) delete selfInstance.combinedAttackRepeated
    const entries: { effect: EffectDef; src: CardInstance }[] = [
        ...card.effects.map((e) => ({ effect: bindEntry(e, selfInstance), src: selfInstance })),
        ...(asCard !== undefined ? [] : bravesOf(state.players[owner], selfInstance)).flatMap((b) =>
            getCard(b.cardId).effects.map((e) => ({ effect: bindEntry(wrapWithRepeat(state, owner, selfInstance, b, e), b), src: b })),
        ),
        // このバトルの間与えられた別カードのエントリ（イリテバンが借りた結果連動型）。「このスピリット」は借りた側（#505）
        ...(asCard !== undefined ? [] : timed).flatMap((c) =>
            c.type === "grantEntry" && "cardId" in c ? getCard(c.cardId).effects.filter((e) => e.id === c.effectId).map((e) => ({ effect: bindEntry(e, selfInstance), src: selfInstance })) : [],
        ),
    ]
    const resolveEntry = (entry: { effect: EffectDef; src: CardInstance }): void => withWaitingEvent(state, waitingEventFor(related, selfInstance, state.waitingEvent), () => {
        const effect = entry.effect as Extract<EffectDef, { kind: "triggered" }>
        // ターン1回の消費は**発揮する直前**に記録する（解決中に中断が入っても再発揮させない）。
        // 実際には発揮しなかったとき（コストを払えず不発／確認を断った）は下で巻き戻す
        // （RULES_BATSPI_WIKI.md。2026-09-16 ユーザー確定）
        if (effect.oncePerTurn === true) {
            markOnceUsed(state, owner, entry.src, effect, "triggeredUsedTurn")
            delete state.effectFizzled
        }
        // 〔ゲームに1回：同名〕の消費も発揮する直前に記録する（巻き戻しは oncePerTurn と同じ条件で）
        if (effect.oncePerGameByName === true) {
            const name = getCard(entry.src.cardId).name
            const names = state.players[owner].usedOncePerGameNames ?? []
            if (!names.includes(name)) state.players[owner].usedOncePerGameNames = [...names, name]
            delete state.effectFizzled
        }
            const actOf = (a: EffectAction): EffectAction => (event === "onAttack" ? stampOnAttackMill(a) : a)
            // 「〜できる」（optional）は実対戦では発動可否をプレイヤーに確認する。
            // interactiveTargets=false（テスト）では従来どおり常に発動する
            if (effect.optional && state.interactiveTargets) {
                requestActivationConfirm(
                    state,
                    owner,
                    `${getCard(entry.src.cardId).name}の効果を発動しますか？`,
                    actOf(effect.action),
                    selfInstance,
                    effect.oncePerTurn === true ? { instanceId: entry.src.instanceId, effectId: effect.id } : undefined,
                    // 発生源のカードはエントリの持ち主（合体中のブレイヴならブレイヴ。self はホストのまま。#1099）
                    { targetInstanceId: effect.eventTarget === "ignore" ? undefined : targetInstanceId, sourceCardId: entry.src.cardId, sourceInstanceId: entry.src.instanceId, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
                )
            } else {
                // 中の pay が確認で止まると、下の effectFizzled による巻き戻しは再開前に通り過ぎる。断った／不発のときに戻せるよう pay に渡す
                const raw = actOf(effect.action)
                const action = effect.oncePerTurn === true ? markPays(raw, { onceRevert: { instanceId: entry.src.instanceId, effectId: effect.id } }) : raw
                // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
                resolveAction(state, owner, selfInstance, action, effect.eventTarget === "ignore" ? undefined : targetInstanceId, undefined, undefined, undefined, undefined, entry.src.cardId, undefined, undefined, entry.src.instanceId, undefined, paidWithSoulCore, soulCoreAtLeave)
            }
        // コストを払えないなどで何も起きなかったら、「ターンに1回」の消費を戻す
        if (effect.oncePerTurn === true && state.effectFizzled) {
            revertOncePerTurn(state, entry.src, effect.id)
            delete state.effectFizzled
        }
        if (effect.oncePerGameByName === true && state.effectFizzled) {
            const name = getCard(entry.src.cardId).name
            state.players[owner].usedOncePerGameNames = (state.players[owner].usedOncePerGameNames ?? []).filter((n) => n !== name)
            delete state.effectFizzled
        }
    })
    // 後で解決するエントリのフレーム。並べ替えの列（collect）と、選択待ちで中断した残り（下のループ）の両方がこれを使う
    // （#437 F3：以前は残りを効果の中身だけのフレームで積み、発動確認・誰の効果か・対象・ターン1回の記録・対象の付け替えが落ちた）。
    // 「ターンに1回」はフレームを作る時点で消費済みにする（run 経由の markOnceUsed は冪等。断った／不発なら pay の onceRevert が戻す）
    const entryFrame = (entry: { effect: EffectDef; src: CardInstance }): ResumeFrame => {
        const effect = entry.effect as Extract<EffectDef, { kind: "triggered" }>
        if (effect.oncePerTurn === true) markOnceUsed(state, owner, entry.src, effect, "triggeredUsedTurn")
        if (effect.oncePerGameByName === true) {
            const name = getCard(entry.src.cardId).name
            const names = state.players[owner].usedOncePerGameNames ?? []
            if (!names.includes(name)) state.players[owner].usedOncePerGameNames = [...names, name]
        }
        const target = effect.eventTarget === "ignore" ? undefined : targetInstanceId
        const raw = event === "onAttack" ? stampOnAttackMill(effect.action) : effect.action
        return {
            kind: "action",
            selfInstanceId: selfInstance.instanceId,
            action: effect.oncePerTurn === true ? markPays(raw, { onceRevert: { instanceId: entry.src.instanceId, effectId: effect.id } }) : raw,
            actorPid: owner,
            ...frameWaitingEvent(related, selfInstance),
            levelRecheck: { instanceId: entry.src.instanceId, effectId: effect.id },
            // 確認・対象選択の発生源カードはエントリの持ち主（合体中のブレイヴならブレイヴ。#1099）
            sourceCardId: entry.src.cardId,
            sourceInstanceId: entry.src.instanceId,
            ...(target !== undefined ? { targetInstanceId: target } : {}),
            ...(effect.optional && state.interactiveTargets ? { confirmPrompt: `${getCard(entry.src.cardId).name}の効果を発動しますか？` } : {}),
            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        }
    }
    // 付与された誘発の解決。oncePerTurn の付与（grantId 付き）は、エントリ側の resolveEntry と同じ作法で、
    // 解決時に受け手個体へ記録し、確認式（断ったら revertTriggered の作法で戻る）にして、不発なら戻す
    const resolveGranted = (g: { action: EffectAction; grantId?: string }): void => withWaitingEvent(state, waitingEventFor(related, selfInstance, state.waitingEvent), () => {
        const gAct = event === "onAttack" ? stampOnAttackMill(g.action) : g.action
        if (g.grantId === undefined) {
            resolveAction(state, owner, selfInstance, gAct, targetInstanceId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore, soulCoreAtLeave)
            return
        }
        markOnceUsed(state, owner, selfInstance, { id: g.grantId }, "triggeredUsedTurn")
        delete state.effectFizzled
        if (state.interactiveTargets) {
            requestActivationConfirm(
                state,
                owner,
                activationPrompt(selfInstance),
                gAct,
                selfInstance,
                { instanceId: selfInstance.instanceId, effectId: g.grantId },
                { targetInstanceId, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
            )
        } else {
            resolveAction(state, owner, selfInstance, gAct, targetInstanceId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore, soulCoreAtLeave)
        }
        if (state.effectFizzled) {
            revertOncePerTurn(state, selfInstance, g.grantId)
            delete state.effectFizzled
        }
    })
    const grantedFrame = (g: { action: EffectAction; grantId?: string }): ResumeFrame => {
        // フレームを作る時点で「ターンに1回」を消費済みにする（entryFrame と同じ作法。run 経由の記録は冪等）
        if (g.grantId !== undefined) markOnceUsed(state, owner, selfInstance, { id: g.grantId }, "triggeredUsedTurn")
        return {
            kind: "action",
            selfInstanceId: selfInstance.instanceId,
            action: event === "onAttack" ? stampOnAttackMill(g.action) : g.action,
            actorPid: owner,
            ...frameWaitingEvent(related, selfInstance),
            ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
            // 付与エントリの id をフレームに入れて運ぶ。再開側で確認を断ったとき、この id で
            // 「ターンに1回」の記録を戻す（受け手のカードデータには付与エントリが無いため引き直せない）
            ...(g.grantId !== undefined ? { grantId: g.grantId } : {}),
            ...(g.grantId !== undefined && state.interactiveTargets ? { confirmPrompt: activationPrompt(selfInstance) } : {}),
            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        }
    }
    // 効果の中の回復は、出来事の時点で誘発を集め、効果の出口でまとめて解決する（derivedSettle.ts）
    const holdFor = collect === undefined ? derivedHoldId(state, event) : undefined
    const sink = collect ?? (holdFor !== undefined ? [] : undefined)
    if (sink !== undefined) {
        const label = `${state.players[owner].name}の${card.name}`
        const key = `${owner}:${selfInstance.cardId}`
        for (const entry of entries) {
            if (!matches(entry.effect, entry.src)) continue
            // 合体中のブレイヴのエントリは別のカードの効果なので、ホストと別に発揮順を聞く（#545）
            const brave = entry.src !== selfInstance
            sink.push({
                key: brave ? `${owner}:${entry.src.cardId}` : key,
                firedKey: `${entry.src.instanceId}:${entry.effect.id}`,
                sourceInstanceId: entry.src.instanceId,
                label: brave ? `${state.players[owner].name}の${getCard(entry.src.cardId).name}` : label,
                run: () => resolveEntry(entry),
                skip: () => !levelStillMet(state, { instanceId: entry.src.instanceId, effectId: entry.effect.id }),
                frame: entryFrame(entry),
            })
        }
        for (const g of grantedActions) {
            sink.push({
                key,
                // 付与された誘発はエントリ id が無いことがあるので、grantId かアクションの中身で識別する
                firedKey: `${selfInstance.instanceId}:granted:${g.grantId ?? JSON.stringify(g.action)}`,
                sourceInstanceId: selfInstance.instanceId,
                label,
                run: () => resolveGranted(g),
                frame: grantedFrame(g),
            })
        }
        if (holdFor !== undefined) holdDerived(state, holdFor, sink)
        return
    }
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        const effect = entry?.effect
        if (!entry || !effect || !matches(effect, entry.src)) continue
        resolveEntry(entry)
        // 選択待ちが立ったら、残りの一致エントリ＋付与分をqueueに積んで中断する
        if (state.pendingChoice) {
            const remaining = entries.slice(i + 1).filter((x) => matches(x.effect, x.src))
            pushResumeFrames(state, [...remaining.map(entryFrame), ...grantedActions.map(grantedFrame)])
            return
        }
    }
    for (let i = 0; i < grantedActions.length; i++) {
        const grantedAction = grantedActions[i]
        if (!grantedAction) continue
        resolveGranted(grantedAction)
        if (state.pendingChoice) {
            const remaining = grantedActions.slice(i + 1)
            pushResumeFrames(state, remaining.map(grantedFrame))
            return
        }
    }
}

// アタッカー側の『このスピリットのバトル時』(trigger:"onBattleStart")効果のうち、バトル相手を
// 条件に持つもの（condition.battleOpponentMatches）の効果ID一覧。期間の無い BP+ は aura の heading:"battle" で書くのでここは通らない
// （本体＋合体ブレイヴ）。通常アタックでは onBattleStart はアタック宣言の時点
// （GameEngine.doAttack）で発火するが、その時点ではブロッカーが決まっていないため
// これらは条件不成立で見送られる。ブロック宣言でバトル相手が確定した時点
// （blockDeclared.resolveBlockDeclared）で改めて発火するために使う
export function battleOpponentConditionedOnBattleStartIds(state: GameState, owner: PlayerId, inst: CardInstance): string[] {
    const ids: string[] = []
    for (const src of [inst, ...bravesOf(state.players[owner], inst)]) {
        for (const e of getCard(src.cardId).effects) {
            if (
                e.kind === "triggered" &&
                e.trigger === "onBattleStart" &&
                e.condition !== undefined &&
                typeof e.condition === "object" &&
                "battleOpponentMatches" in e.condition
            ) {
                ids.push(e.id)
            }
        }
    }
    return ids
}

// BS13-007豹竜パンドランサー：「自分のスピリット状態のブレイヴ1体と合体できる。その後、このスピリットが持つ
// 『このスピリットの合体アタック時』効果を発揮させる」。fireTriggerの`entries`は呼び出し時点でのbravesOf
// スナップショットなので、その最中に新たに合体したブレイヴが持ち込む【合体時】onAttackエントリは自然には
// 拾われない。合体が実際に成立したときだけ、ここで改めてbravesOf(host)を取り直して発揮させる
// （合体しなかった／できなかったときは呼ばれないので発揮しない。2026-09-07ユーザー確認）
export function fireCombinedAttackTrigger(
    state: GameState,
    owner: PlayerId,
    host: CardInstance,
    event: TriggerEvent,
): void {
    // 海の主の大口（BS20-072）で抑止されたアタッカーの『アタック時』『バトル時』は、この経路でも撃たない
    if ((event === "onAttack" || event === "onBattleStart") && state.battle?.attackEffectsSuppressed === true && host.instanceId === state.battle.attackerInstanceId) return
    // 見出し（書き換えを足したもの）で選ぶ。結果連動型は、合体したブレイヴのエントリとして出来事のときに発揮する（#505）
    const rewrites = headingRewritesOn(state, owner, host)
    const entries = bravesOf(state.players[owner], host).flatMap((brave) =>
        getCard(brave.cardId)
            .effects.filter(
                (e): e is Extract<EffectDef, { kind: "triggered" }> =>
                    e.kind === "triggered" &&
                    firesAt(e, event, sideOf(event, "attacker"), rewrites) &&
                    e.whileCombined !== undefined &&
                    combinedGateOk(state, owner, brave, e, host) &&
                    (e.hostKinds === undefined || braveHostKindMatches(state, owner, brave, e.hostKinds)) &&
                    effectActiveAtLevel(e.levels, currentLevel(brave).level),
            )
            .map((effect) => ({ effect: wrapWithRepeat(state, owner, host, brave, effect) as typeof effect, src: brave })),
    )
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        if (!entry) continue
        const { effect } = entry
        if (effect.optional && state.interactiveTargets) {
            requestActivationConfirm(state, owner, `${getCard(entry.src.cardId).name}の効果を発動しますか？`, effect.action, host, undefined, { sourceCardId: entry.src.cardId, sourceInstanceId: entry.src.instanceId })
        } else {
            // self はホストでも発生源はブレイヴ（通知・名前は発生源で出す。#1113）
            resolveAction(state, owner, host, effect.action, undefined, undefined, undefined, undefined, undefined, entry.src.cardId, undefined, undefined, entry.src.instanceId)
        }
        if (state.pendingChoice) {
            const remaining = entries.slice(i + 1)
            pushResumeFrames(
                state,
                remaining.map((x) => ({ kind: "action" as const, selfInstanceId: host.instanceId, action: x.effect.action, sourceCardId: x.src.cardId, sourceInstanceId: x.src.instanceId })),
            )
            return
        }
    }
}

// 付与された誘発（継続の effectGrant と、このターン限りの grantTrigger）を持つか。破壊待機の列に「自身の誘発」を積むかの判定に使う
// wasAttacker は破壊が起きた時点で決めた「この個体がアタッカーだったか」（付与誘発の selfWasAttacker が読む。渡されないときは selfWasAttacker 付きの付与は数えない）
export function hasGrantedTrigger(state: GameState, owner: PlayerId, inst: CardInstance, event: TriggerEvent, wasAttacker?: boolean, byOpponent?: boolean): boolean {
    return collectGrantedTriggerActions(state, owner, inst, event, undefined, undefined, wasAttacker, byOpponent).length > 0 || timedContentsOn(state, inst).some((c) => c.type === "grantTrigger" && c.trigger === event)
}

// fireTrigger 用: 持ち主(owner)フィールドの kind:"effectGrant" 発生源から、selfInstance に
// 継続付与された誘発効果（trigger一致）のアクション一覧を集める（アルカナビースト・ケン）。
// grantId は granted.oncePerTurn の付与だけに付き、値は付与エントリの id（ターン1回の記録のキー）
function collectGrantedTriggerActions(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    event: TriggerEvent,
    targetInstanceId?: string,
    battleRole?: "attacker" | "blocker",
    wasAttacker?: boolean, // onDestroy・onBattleEnd：この個体がアタッカーだったか（resolveOwnDestroyTriggers／fireBattleEndFor から渡す。BS14-032・BS31-044）
    byOpponent?: boolean, // 相手によって破壊されたか（onDestroy限定。granted.condition の selfDestroyedByOpponent が読む。BS30-028-1）
): { action: EffectAction; grantId?: string }[] {
    // effectSources()：このターンだけの仮想発生源（マジックが貸した継続効果。BS03ブリッツ）も含める。
    // 破壊後に誘発する『バトル時』破壊されたとき等は、場を離れた直前の状態を見るので、誘発している個体自身も発生源に含める
    // ponytail: 同時に場を離れた別の発生源は拾わない。要るカードが出たら破壊直前の発生源を控える
    const fieldSources = effectSources(state, owner)
    const sources = fieldSources.includes(selfInstance) ? fieldSources : [...fieldSources, selfInstance]
    const actions: { action: EffectAction; grantId?: string }[] = []
    const grantedBodies = new Set<Keyword>()
    const grantedKidoColors = new Set<string>()
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "effectGrant") continue
            // 貸す効果（lendFrom）は、貸すエントリ自身の見出しで発揮の時を決める（下）
            if (effect.lendFrom === undefined && effect.granted.trigger !== event) continue
            if (!grantReaches(state, owner, source, effect, selfInstance)) continue
            // 付与された誘発の発火条件。selfWasAttacker（BS14-032）は targetInstanceId を要しないので別分岐にする。
            // 破壊時点で決めた wasAttacker が真のときだけ発火する。運ばれてこない経路（hasGrantedTrigger の
            // 持ち主確認や、ブレイヴだけの破壊）では発火しない。解決時に state.battle を読まない
            if (effect.granted.condition === "selfWasAttacker") {
                if (wasAttacker !== true) continue
            } else if (effect.granted.condition === "selfDestroyedByOpponent") {
                // 『相手によるこのスピリットの破壊時』（BS30-028-1）。破壊時点で決めた byOpponent が
                // 真のときだけ発火する（運ばれてこない経路では発火しない。selfWasAttacker と同じ筋）
                if (byOpponent !== true) continue
            } else if (effect.granted.condition !== undefined) {
                // BS07ライフセービング＝コスト3以下をブロックしたとき。fireTrigger が渡す
                // targetInstanceId（onBlock ならアタッカー）を見る
                if (targetInstanceId === undefined) continue
                const found = findSpiritAny(state, targetInstanceId)
                if (!found) continue
                if ("targetMaxCost" in effect.granted.condition) {
                    if (!instMatchesCostFilter(found.inst, { max: effect.granted.condition.targetMaxCost })) continue
                } else if (effectiveBp(state, found.pid, found.inst) > effect.granted.condition.targetMaxBp) continue
            }
            if (effect.lendFrom !== undefined) {
                const holders = effect.lendFrom === "self" ? [selfInstance] : bravesOf(state.players[owner], source)
                const lv = effect.lendFrom === "self" ? currentLevel(selfInstance).level : sourceLevel
                for (const holder of holders) {
                    for (const e of getCard(holder.cardId).effects) {
                        // 見出し（書き換えを足したもの）が『アタック時』の【合体時】エントリ。結果連動型も、その出来事のときに発揮する（#505）
                        const rewrites = headingRewritesOn(state, owner, selfInstance)
                        if (e.kind !== "triggered" || e.whileCombined === undefined || !firesAs(e, rewrites).includes("attack")) continue
                        if (!firesAt(e, event, sideOf(event, battleRole), rewrites)) continue
                        if (e.levels !== null && !e.levels.includes(lv)) continue
                        // 借りた側（selfInstance）で条件を見る（スピリット状態の 056 は 055 と合体していない）。
                        // ponytail: 読むのは selfHasBraveNamed だけ。ほかの条件付きエントリを貸すカードが出たら fireTrigger の条件判定を関数に切り出して使う
                        const cond = e.condition
                        if (typeof cond === "object" && "selfHasBraveNamed" in cond && !bravesOf(state.players[owner], selfInstance).some((b) => getCard(b.cardId).name === cond.selfHasBraveNamed)) continue
                        actions.push({ action: e.action })
                        noteCoverage(effect, "effectGrant")
                    }
                }
                continue
            }
            const body = effect.granted.keywordBody
            if (body === "kido") {
                const grantColors = kidoActionColors(effect.granted.action)
                const held = instStaticKidoColors(state, owner, selfInstance)
                if (grantColors.length > 0 && grantColors.every((c) => held.includes(c) || grantedKidoColors.has(c))) continue
                for (const c of grantColors) grantedKidoColors.add(c)
            } else if (body !== undefined) {
                if (grantedBodies.has(body) || instHasStaticKeyword(selfInstance, body)) continue
                grantedBodies.add(body)
            }
            if (effect.granted.oncePerTurn === true) {
                // 付与誘発のターン1回（BS29-X01。Q5189）：受け手個体ごとに、付与エントリの id をキーに記録する。
                // 使用済みなら候補に出さない（記録と巻き戻しは解決側＝fireTrigger の resolveGranted／grantedFrame）
                if (isOnceUsed(state, owner, selfInstance, { id: effect.id }, "triggeredUsedTurn")) continue
                actions.push({ action: effect.granted.action, grantId: effect.id })
            } else {
                actions.push({ action: effect.granted.action })
            }
        }
    }
    return actions
}

// 発動確認の文面（3種の誘発で同じ形を使う）
export function activationPrompt(inst: CardInstance): string {
    return `${getCard(inst.cardId).name}の効果を発動しますか？`
}

// optional な誘発の残りは、再開時も**発動確認から**始める（確認なしの自動発動を防ぐ）。
// exactOptionalPropertyTypes のため、付けないときはキー自体を出さない
export function confirmPromptIfOptional(
    state: GameState,
    inst: CardInstance,
    optional: boolean | undefined,
): { confirmPrompt?: string } {
    return optional === true && state.interactiveTargets ? { confirmPrompt: activationPrompt(inst) } : {}
}

// 発生源がまだ持ち主のフィールドに居るか（スピリット／ネクサスのどちらでも）。
// 「集めてから解決する」形では、先に解決した効果で発生源が破壊されうるので都度確かめる
export function isStillOnField(state: GameState, pid: PlayerId, instanceId: string): boolean {
    // 合体中のブレイヴも「場にいる」（効果の発生源になる。BRAVE.md §2.3）。
    // ここを spirits/nexuses だけにすると、【合体時】の fieldEvent が丸ごと飛ばされる
    return isOnFieldAnyZone(state.players[pid], instanceId)
}

// フィールドイベント誘発「自分のスピリット上のコアが相手の効果でリザーブ/トラッシュへ置かれたとき」
// （極光の大地）。spiritOwnerPid視点で発火し、affectedCount=影響を受けたスピリット数（従来どおりのeventCount）。
// removedCoreCount指定時は「取り除かれたコア数」も渡す（countMode:"cores"のエントリのみ使う。BS06希望の大灯台Lv1）。
// removeCores / removeCoresToTrash / removeCoresToVoid（actorPid !== ownerPidのとき）から呼ばれる
export function notifySpiritCoresRemovedByOpponent(
    state: GameState,
    spiritOwnerPid: PlayerId,
    affectedCount: number,
    removedCoreCount?: number,
): void {
    if (affectedCount < 1 || state.winner) return
    fireFieldEventTriggers(
        state,
        spiritOwnerPid,
        "ownSpiritCoresRemovedByOpponent",
        undefined,
        undefined,
        undefined,
        affectedCount,
        removedCoreCount !== undefined ? { coresRemoved: removedCoreCount } : undefined,
    )
}

// 『このスピリットのアタック時』から解決するアクション木の中のデッキ破棄に fromOnAttack を貼る
// （F21：pendingChoice で中断・再開しても印がアクションに残るよう state ではなく木に持たせる）
function stampOnAttackMill(a: EffectAction): EffectAction {
    if (a.type === "discard" && a.from === "deck") return { ...a, fromOnAttack: true }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map(stampOnAttackMill) }
    if (a.type === "if") {
        return { ...a, then: stampOnAttackMill(a.then), ...(a.else !== undefined ? { else: stampOnAttackMill(a.else) } : {}) }
    }
    if (a.type === "pay") {
        return { ...a, cost: stampOnAttackMill(a.cost), then: stampOnAttackMill(a.then) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map(stampOnAttackMill) })) }
    }
    return a
}

