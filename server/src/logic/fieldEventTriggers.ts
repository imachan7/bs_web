// 盤面の出来事（fieldEvent）で起きる誘発の収集と解決。手札を得た・ネクサスを配置したときの通知もここ
import { bindEventTargetCostPick, bindEventSubjectTeamPick, bindEventSubjectFamilyPick, bindEventSubjectColorFilter } from "./bindEventPick"
import { emitEffectNoticeFor } from "./effectNotice"
import { canFireWhileWaiting, isDestroyWaiting, isLeaveRelatedTrigger, isReturnWaiting, isTrashWaiting, isVanishWaiting, waitingEventFor, frameWaitingEvent } from "../../../shared/rules/waiting"
import { levelStillMet } from "./levelRecheck"
import { instKind, battlers, combatants, effectSourceTypeMatches, findCombatant, findCombatantAny, isAttacking, timedContentsOn } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { unknownCondition } from "../../../shared/unknownCondition"
import { noSummonTriggerByCost } from "../../../shared/rules/constraints"
import { matchesOwnHeavyArmorColor } from "../../../shared/rules/armor"
import { checkSummonEffectLifeToll } from "./lifeToll"
import { lifeReducedHandItems } from "./handFreeSummon"
import { nexusDeployedHandItems, opponentDeployTriggerNexusBeforeItems } from "./handSummonOnNexusDeploy"
import { attackLifeLostHandItems, countIncreasedHandItems, opponentHandAddedHandItems, opponentLifeLostHandItems } from "./tenseiHandSummon"
import { ownSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { opponentKourinEffectResolvedHandItems, ownBurstDiscardedHandItems, ownLifeLostByOpponentHandMagicItems } from "./summonOnOpponentAction"
import { opponentSummonEffectResolvedHadouItems, ownLifeLostByOpponentHadouItems } from "./hadou"
import { anyChangeResolvedHandItems } from "./changeFreeSummon"
import { handDiscardedOpponentEffectItems } from "./handDiscardedAction"
import { handDiscardedOrToTegamotoItems, type HandDiscardSourceMeta } from "./handDiscardSelf"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { collectOracle, oracleDeployItems } from "./grandwalker/oracle"
import { markPays } from "./actions/pay"
import { presentedCardNameMatches } from "./actions/keywordPresent"
import { matchesPick } from "./actions/revealAction"
import { withBurstCost, withEventCards, withEventSubjectCost, withFieldEventCount, withLifeReducedCount, withOpenedCostTotal } from "./eventCards"
import type { CardInstance, CardPick, CardType, Color, EffectAction, EffectDef, EventBurstCheck, FieldEvent, GameState, Keyword, PlayerId, ResolvedTargetFilter } from "../type"
import type { SummonedFrom } from "../types/cardInstance"
import { battleBlockerIds } from "../type"
import { currentLevel, findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, resolveInOrder, withWaitingEvent } from "./GameState"
import { effectiveBp, receivesBpPlus, effectSources, instColors, instFamilies, instTeams, isVirtualSource, instMatchesCostFilter, matchesCostFilter, spiritHasKeywordOrLabel, combinedBraveColorsOk, hostsOf, selfHostOf, selfHostsOf, bravesOf, matchesTarget, battlePartnerMatchesKinds, instNonContinuousEffectsSuppressed } from "../../../shared/rules"
import { effectActiveOnBoard, effectStoppedFor, isNonContinuousEntry } from "../../../shared/rules/effectStop"
import { isGrandwalkerSkillEntry } from "../../../shared/rules/grandwalker"
import { findSpiritAny, requestActivationConfirm, resolveAction } from "./EffectModules"
import { claimOnce, isOnceUsed, markOnceUsed, markUsedOnceThisTurn, usedCountThisTurn } from "./oncePerTurn"
import { eventBurstsFrame, fireEventBursts } from "./keywords/burst"
import type { CollectedTrigger } from "./blockDeclared"
import { revertOncePerTurn, revertDestroyGroupUsage, fireTrigger, activationPrompt, confirmPromptIfOptional, isStillOnField } from "./triggers"
import { derivedHoldId, heldEffectId, holdDerived } from "./derivedSettle"
import { bindEntry } from "./entryBinding"
import { bindCauseMagic, causeBattlerId, leaveCauseOn } from "./leaveCause"
import { fieldEventConditionMet } from "./fieldEventCondition"

// 主体がアルティメット自身の出来事（主体の既定がスピリットでも止めない）
// 主体（selfOverride）がアルティメットでも、subjectFilter 無しのエントリを発揮するイベント。
// 《煌臨》の2つは重ね先がアルティメットのこともある（「自分が《煌臨》で〜重ねるとき」は重ね先の種別を問わない）
export const ULTIMATE_SUBJECT_EVENTS: ReadonlySet<FieldEvent> = new Set<FieldEvent>(["ownUTriggerHit", "ownUTriggerGuarded", "ownUTriggered", "ownUltimateBattled", "opponentUltimateAttacked", "ownUltimateAttacked", "ownKourinStacking", "ownKourinStacked", "ownFlipped"])

function treeHasEndAttackStep(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(treeHasEndAttackStep)
    if (!node || typeof node !== "object") return false
    const type = (node as { type?: unknown }).type
    if (type === "endAttackStep" || type === "endAttackStepAfterBattle") return true
    return Object.values(node).some(treeHasEndAttackStep)
}
// 使ったタイミング（メイン／フラッシュ）の効果だけを見る。条件で不発だった場合までは見ない（選択式のマジックで終了を持つものはプールに無い）
function cardHasEndAttackStep(cardId: string, timing: string | undefined): boolean {
    return getCard(cardId).effects.some((e) => (timing === undefined || (e as { timing?: string }).timing === timing) && treeHasEndAttackStep(e))
}

// フィールドイベント誘発：「フィールド上の他の何かに起きたこと」に対してネクサス／スピリットが反応する。
//   ownLifeDamaged: pid のライフが（相手によって）減らされたとき
//   ownSpiritDestroyed: pid のスピリットが破壊（または消滅）されたとき
//   anySpiritAttacked: どちらかのスピリットがアタックを宣言したとき（発生源の持ち主を問わず両フィールドから呼ぶ）
// pid のフィールド（スピリット→ネクサスの順、既存の走査順に合わせる）から
// kind:"fieldEvent" かつ event 一致かつレベル・phase・turn 条件を満たす効果を実行する。
// self には発生源インスタンス（効果を持つネクサス／スピリット自身）を渡す。
// selfOverride を指定すると、resolveAction に渡す self とその持ち主を差し替える
// （anySpiritAttacked では「アタックしたスピリット」に効果を作用させるため。
// fireBattleWonTriggers が勝利スピリットを self に渡すのと同じ考え方）。既存呼び出しには影響しない。
// eventColor を指定すると、colorFilter 付きの効果（event: "ownSpiritDestroyed" 限定）は
// この色と一致する場合のみ発火する（祝福されし大聖堂）。他イベントでは colorFilter を持つ
// データが無いため未指定のままでよい。
// 1件実行するたびに勝敗をチェックし、決着していれば残りは発火させない。
// 注意（再入）: ここで実行される action が destroySpirit を呼ぶと、本関数を呼び出した
// destroySpirit 自身への再入となる。現対象カードの action は draw / coreGain のみで
// destroySpirit を呼ばないため安全だが、将来 destroy 系アクションを組み合わせる場合は
// 無限ループ（破壊→誘発→破壊→…）が起きないよう設計時に確認すること。
// ライフ減少の原因：pid＝減らした側（コスト・自分の効果では持ち主）、sourceType＝減らしたカードの種別（相手のスピリットによるものかの判定に使う）。コストと、自分のライフを自分の効果で減らすもの（種別を使わない）は持たない
export type LifeLossCause =
    | { pid: PlayerId; kind: "attack"; sourceType: CardType }
    | { pid: PlayerId; kind: "effect"; sourceType: CardType | undefined; sourceInst: CardInstance | null }
    | { pid: PlayerId; kind: "cost"; sourceInst: CardInstance | null }

// 上の extraItems の1件分。fieldEvent の誘発と同じ列に並ぶ
export interface FieldEventExtraItem {
    key: string // 「同じ効果か」の判定用（askOrder.key と同じ役目）
    label: string // 選択肢の表示
    action: EffectAction // 解決するアクション（内部専用アクションを渡す）
    selfInstanceId: string | null
    actorPid: PlayerId
    requiresPendingDestructionOf?: string // このフレームのガード
    requiresPendingLeaveOf?: string // 場を離れる待機（破壊・消滅・戻し）のどれかでなければ空振り（BS52-X05-1：先に「残る」が解決したら発揮しない）
    // 同時破壊につき1回だけ解決する項目の鍵（destroyGroup.used）。当てはまる破壊誘発元ごとに項目を作り、解決する時点で消費する
    groupOnce?: string
    // 非対話（テスト・AI）で順番を聞かないときの既定位置。true なら fieldEvent の誘発より前に置く。
    // 実対戦では askOrder が並べ替えるので効かない。**従来の解決順を変えないため**に要る
    // （破壊されたカード自身の『破壊時』は、もともと他カードの誘発より先だった）
    first?: true
}

// 個体の疲労状態が g.rested と一致するか（解決する時点で見る。見つからなければ一致しない）
export function restStateHolds(state: GameState, g: { instanceId: string; rested: boolean }): boolean {
    const inst = findInstanceAnywhere(state, g.instanceId)
    return inst != null && (inst.isRested === true) === g.rested
}

// opponentSpiritVanished：解決する時点で、同時に消滅したグループ（vanishEvent）の消滅待機が1体でも場に残っているか。
// 効果で場に戻るなどして全員の待機が解けていたら発揮しない（CONFIRMED_RULES 2026-11-26）
export function vanishWaitingHolds(state: GameState, eventInfo: { vanishEvent?: string } | undefined): boolean {
    if (eventInfo?.vanishEvent === undefined) return false
    for (const pid of ["p1", "p2"] as const) {
        for (const inst of [...state.players[pid].field.spirits, ...state.players[pid].field.ultimates]) {
            if (inst.waiting?.kind === "vanish" && inst.waiting.event === eventInfo.vanishEvent) return true
        }
    }
    return false
}

// 同時破壊につき1回の項目（groupOnce）が、この同時破壊で既に解決されたか
export function groupOnceUsed(state: GameState, key: string | undefined): boolean {
    return key !== undefined && state.destroyGroup?.used.includes(key) === true
}

export function claimGroupOnce(state: GameState, key: string | undefined): void {
    if (key !== undefined && state.destroyGroup && !state.destroyGroup.used.includes(key)) state.destroyGroup.used.push(key)
}

// 個体が場に出た（重ねた）ことを見る誘発
const ARRIVAL_EVENTS: ReadonlySet<FieldEvent> = new Set<FieldEvent>(["ownSpiritSummoned", "anySpiritSummoned", "anyBraveSummoned", "ownKourinStacked"])

// 「消滅/破壊されたとき」（または消滅だけ）と書いてある fieldEvent か
function firesOnVanish(effect: Extract<EffectDef, { kind: "fieldEvent" }>): boolean {
    return (
        effect.alsoOnVanish === true ||
        effect.alsoOnVanishByOpponent === true ||
        effect.byOpponentVanishOnly === true ||
        effect.removedByEffectSourceTypes !== undefined ||
        effect.byKagemushaEffect === true
    )
}

// F55B-10（BS55-068・Q25732）：破壊した自分のスピリットが解決時点でも場にいて条件を満たすか再確認する
export function killerMatchesOnField(
    state: GameState,
    pid: PlayerId,
    killerInstanceId: string,
    filter: ResolvedTargetFilter,
    sourceInstanceId?: string,
): boolean {
    const rawKiller = findInstanceAnywhere(state, killerInstanceId)
    if (rawKiller === undefined) return false
    const killer = selfHostOf(state.players[pid], rawKiller)
    if (!isStillOnField(state, pid, killer.instanceId)) return false
    if (killer.waiting !== undefined) return false
    return matchesTarget(state, pid, killer, filter, sourceInstanceId)
}

export function fireFieldEventTriggers(
    state: GameState,
    pid: PlayerId,
    event: FieldEvent,
    selfOverride?: { pid: PlayerId; inst: CardInstance },
    eventColors?: Color[],
    targetInstanceId?: string,
    eventCount?: number,
    eventInfo?: {
        // その誘発のまとまりの体（「BP0になったスピリットすべて」など）。効果の filter.eventTargets をこの一覧に置き換えてから解決する
        eventTargetIds?: string[]
        // event: "opponentSpiritDestroyed" 限定：イベントの主体が離れる直前に下にあったカードの枚数（013-1「下にカードがある」軸。消滅も含む）
        underCardsAtLeave?: number
        // event: "opponentSpiritBpReachedZero" 限定：今ターン初めて BP0 になった個体（firstZeroOfSpiritThisTurn の判定に使う）
        firstZeroIds?: string[]
        vanilla?: boolean
        byBattle?: boolean
        // バトルの相手（partnerFilter が読む）。targetInstanceId は効果の対象にもなるので、対象を決めない出来事ではこちらで渡す
        battlePartnerId?: string
        // バトルでないBP比べ（一騎打）による破壊。相手起因だが相手の効果ではない（Q972）
        byBpCompare?: boolean
        // event: "ownSpiritDestroyed" 限定：破壊されたスピリットがそのバトルのアタッカーだったか（attackerOnly の判定に使う）
        wasAttacker?: boolean
        // event: "ownSpiritDestroyed" 限定：破壊されたスピリットの実効BP（破壊直前の近似値。kind:"burst".destroyedMinBpの判定に使う。BS15-034ミブロック・ジーナス）
        destroyedBp?: number
        // event: "ownNexusDestroyed" 限定：**相手の**スピリット/ネクサス/マジックの効果による破壊か
        // （destroyNexus が DestroyContext から求めて渡す。byOpponentEffectOnly の判定に使う）
        // event: "ownSpiritExhausted" 限定：**相手の**スピリット/ブレイヴ/マジックの効果による疲労か
        // （ネクサスの効果による疲労は含まない。fireExhaustedTriggers が計算する。BS12-062白煙の大山脈）
        byOpponentEffect?: boolean
        // event: "ownNexusDestroyed" 限定：破壊でなく消滅（Lv1維持コア割れ）による発火か。alsoOnVanishByOpponent 指定のエントリだけが拾う（BS32-046-1）
        vanished?: boolean
        // event: "opponentSpiritDestroyed" 限定：破壊した側（発火する側）の効果による破壊か（バトル破壊では立たない。
        // removal.ts が DestroyContext から求める。destroyedByOwnEffect の sourceType 省略時の判定に使う。BS29-X08）
        byOwnEffect?: boolean
        // event: "opponentSpiritDestroyed" 限定：【武士道】等のキーワードによる破壊（C16B-5・CB16-045）
        byKeyword?: Keyword
        // event: "ownSpiritReducedLife" 限定：アタックによるライフ減少か（battleResolve のライフダメージの段だけが載せる。
        // byAttackOnly の判定に使う。効果による減少の発火点は載せない。BS29-X05）
        byAttack?: boolean
        // event: "coresGainedFromVoid" | "lifeCorePlaced" | "anyHandAdded" 限定：コア／手札が増えた側（subjectSide はこの陣営で判定する）
        gainerPid?: PlayerId
        // event: "anyChangeResolved" 限定：【チェンジ】を使った側（subjectSide はこの陣営で判定する）
        changeUserPid?: PlayerId
        // event: "anyChangeResolved" 限定：使った【チェンジ】のカード（changePick の判定に使う）
        changeCardId?: string
        // event: "coresGainedFromVoid" 限定：《神託》によってコアが増えたときの印（alsoOracle: true を持つ誘発だけ発火する）
        byOracle?: true
        // event: "ownNexusDeployed" 限定：配置されたネクサスの種類（nexusKind:"grandwalker" の絞り込みに使う）
        nexusKind?: "normal" | "grandwalker" | "creationStone"
        // event: "anyHandAdded" 限定：手札が増えた直後の手札枚数（handCountAtLeast の判定に使う。N3・BS35-X06）
        handCountAfter?: number
        // event: "ownCountIncreased" 限定：カウントが増えた直後のカウント数（alsoOnOwnCountAtLeast の判定に使う。Q8181）
        countAfter?: number
        // event: "anyEffectDrewAtLeastTwo" 限定：2枚以上引かせた効果の持ち主（returnFieldAndHandToDeckBottom へ結ぶ）
        effectOwnerPid?: PlayerId
        // この出来事をきっかけに条件を満たすバーストの発動を止める対象陣営（F10）
        burstForbiddenFor?: PlayerId
        // F5253-11（BS52-052 Lv2）：フィールドイベント誘発だけを発揮させず、バースト条件の判定はそのまま通す（Q8233）
        suppressFieldTriggers?: boolean
        // この出来事をきっかけに条件を満たすバーストの効果発揮だけを止める対象陣営（CB12-018 Q14058）
        burstEffectDeniedFor?: PlayerId | "both"
        // 疲労イベント限定：疲労させた効果の実行者と発生源種別（効果によらない疲労＝アタック宣言等では undefined。causedByOwnEffect の判定に使う）
        causePid?: PlayerId
        causeType?: CardType
        // event: "opponentHandAdded" 限定：手札を増やした効果の発生源の色。確定の後に遅れて出す出来事
        // （BS33-028-2）では currentEffectSource が原因を指していないため、控えた原因で判定する
        causeColors?: Color[]
        causeExtraTypes?: CardType[]
        causeCardId?: string
        causeUsedVia?: string
        refreshExtraSourceTypes?: CardType[]
        cause?: "kyoshu"
        // event: "anySpiritVanished" 限定：消滅した個体の持ち主自身の行動による消滅か（vanishedBy:"ownerAction"）／【覚醒】による消滅か（vanishedBy:"awaken"）
        ownerAction?: boolean
        byAwaken?: boolean
        // event: "opponentSpiritVanished" | "anySpiritVanished" 限定：同時に消滅したグループの待機の出来事の id。
        // 解決する時点でこの待機が1体でも残っていれば発揮する（CONFIRMED_RULES 2026-11-26）
        vanishEvent?: string
        // event: "opponentSpiritDestroyed" 限定：破壊した側（発火する側）の効果による破壊のときの、その発生源の種別とカードID（destroyedByOwnEffect の判定に使う）
        ownEffectSourceType?: CardType
        ownEffectExtraSourceTypes?: CardType[] // 同上：スピリットカードをマジックとして使用した効果の元の種別（BS32-X05 C）
        ownEffectUsedVia?: string // 同上：効果の発揮経路（"accel"＝【アクセル】等。BS37-016）
        ownEffectSourceCardId?: string
        ownEffectSourceFamilies?: string[]
        // destroyedByOwnEffect.sourceKeyword の判定に使う発生源の個体（場にいなければ sourceKeyword は不成立）
        ownEffectSourceInstanceId?: string
        // event: "opponentSpiritDestroyed" 限定：破壊した側の個体（バトル＝battleOpponent、効果＝sourceInstanceId。killerFilter が読む。F3）
        killerPid?: PlayerId
        killerInstanceId?: string
        // event: "ownSpiritDestroyed" 限定：**相手のスピリットの**効果による破壊か（byOpponentSpiritEffectOnly の判定に使う）
        bySpiritEffect?: boolean
        // event: "opponentDeckMilled" 限定：その破棄が自分のUトリガーのヒット効果の破棄だったか
        // （discard の fromUTriggerHit が millDeck の原因を経てここへ届く。BS24-095）
        byUTriggerHit?: boolean
        // event: "opponentDeckMilled" 限定：その破棄が『このスピリットのアタック時』（【粉砕】を含む）の破棄だったか（F21）
        byOnAttackEffect?: boolean
        // event: "opponentDeckMilled" 限定：その破棄でトラッシュに置かれたカードの cardId 一覧（milledPick が読む。F21）
        milledCardIds?: string[]
        // event: "ownKourinStacking"／"ownKourinStacked" 限定：《煌臨》で重ねる／重ねたカード（stackedPick が読む。#1914）
        kourinCardId?: string
        // event: "ownKourinStacking"／"ownKourinStacked" 限定：《神煌臨》か通常の《煌臨》か（kourinKind が読む。C-15・BSC33-040）
        kourinKind?: "normal" | "god"
        // event: "ownSoutenCombined" 限定：【装填】で合体したブレイヴの個体ID（soutenBraveIsSelf が読む。F30-10）
        soutenBraveInstanceId?: string
        // event: "ownKeywordPresented" 限定：提示したカードのID（F0911-27）
        presentedCardId?: string
        // event: "ownSpiritDestroyed" 限定：破壊した効果の発生源の種別（opponentEffectSourceTypes の判定に使う）
        destroySourceType?: CardType
        destroyExtraSourceTypes?: CardType[]
        // event: "ownSpiritReturned" 限定：戻した効果の発生源の種別
        returnSourceType?: CardType
        returnExtraSourceTypes?: CardType[]
        // F49-16（BS49-RV004）：return.suppressLeaveEffects で戻る個体自身（合体ブレイヴ含む）の誘発を止める
        suppressSelfInstanceId?: string
        // F49-18（BS49-046）：opponentSpiritReturned で戻った相手スピリットごとの行き先とブロック中だったか
        returnedTargets?: { to: "hand" | "deck"; whileBlocking: boolean }[]
        // 同上：その効果を発揮したスピリットのインスタンスID（byOpponentSpiritEffectOnly 指定時の対象決定に使う。BS10-012/BS10-014）。
        // event: "ownSpiritSummoned" 限定：**召喚されたスピリット自身**のインスタンスID（summonedSpiritAsTarget が読む。BS13-053モクバオー）
        sourceInstanceId?: string
        // event: "ownSpiritSummoned" 限定：この召喚を起こした効果の発生源の個体ID（bySelfEffectOnly が読む。BS45-008-3）
        effectSourceInstanceId?: string
        families?: string[]
        // event: "opponentSpiritLeftByOwnSpirit" 限定：原因の自分のスピリットの系統（causeFamilies が読む）
        causeFamilies?: string[]
        magicCost?: number
        magicTiming?: "main" | "flash"
        // event: "ownTensho" 限定：【転召】の犠牲になったスピリットのカード名（nameIncludesの判定に使う。BS08魔界七将アスモディオス）
        names?: string[]
        // 対象スピリットが「扱われている」コストの一覧（instAllCosts）。本来のコストに加え、
        // 道化師クランの付与コストも含めた複数値になりうるため、配列で受け取りいずれかが
        // costFilter を満たせばよい（instMatchesCostFilterと同じOR意味論）
        costs?: number[]
        // event: "ownSpiritCoresRemovedByOpponent" 限定：実際に取り除かれたコア数。
        // effect.countMode === "cores" のエントリのみ repeatPerCount の繰り返し回数として使う（BS06希望の大灯台Lv1）
        coresRemoved?: number
        // event: "ownLifeDamaged"／"ownLifeLost"／"opponentLifeLost"：その出来事で減ったライフの数。draw の countCounter:"lifeReducedThisEvent" の count へ書き換える（BS24-090・BS31-089-1）。ownLifeLost／opponentLifeLost の発火点（lifeReducedTriggers.ts）は全部この数を載せる
        lifeReduced?: number
        // event: "ownSpiritSummoned" 限定：その召喚が【不死】によるものだったか（fushiSummonOnly の判定に使う。BS09-013ミミズクロ）
        byFushi?: boolean
        // 同上：そのターンの最初の召喚だったか（firstSummonOfTurn の判定に使う。BS31-091-1）
        firstSummonOfTurn?: boolean
        // 同上：その召喚が【神速】によるものだったか（sokuSummonOnly の判定に使う。BS11-065 満天の牧草地Lv2）
        bySoku?: boolean
        // 同上：《継召》で召喚されたか（keishoSummonOnly の判定に使う。26RBS02-079）
        byKeisho?: boolean
        // 同上：召喚の由来（CardInstance.summonedBy。【招雷】は "shorai"。summonedBy の判定に使う。BS25-X02。#1567）
        summonedBy?: string | undefined
        // event: "ownSpiritDestroyed" 限定：消滅（維持コア割れ）で、その原因が相手の効果だったか（byOpponentVanishOnly の判定に使う。26RBS02-079）
        vanishedByOpponent?: boolean
        // event: "ownSpiritDestroyed" 限定：相手の効果で手札・手元・デッキに戻る／除外されるときの発火か（alsoOnReturnByOpponent 指定のエントリだけが拾う。BS41-074-1・RV003-3・BS51-020 Q8051）
        returnedByOpponent?: boolean
        // 同上：戻しの出来事 ID（同時に2体以上戻っても1回だけ発揮するための groupOnce 鍵に使う）
        returnEvent?: string
        // 戻しの列に「フィールドに残る」の項目が並んでいる（F3435-32・#2607②）。先頭の主体が残れば
        // その項目は空振りし、次の主体の項目が発揮するので、同時1回の消費は解決時点まで遅らせる
        returnStayQueued?: true
        // event: "ownSpiritDestroyed" 限定：【影武者】によって対象になった効果そのもので消滅/破壊されたか（byKagemushaEffect の判定に使う）
        byKagemushaEffect?: boolean
        // 同上：手札からの召喚だったか（fromHandOnly の判定に使う。BS11-X05 魔導双神ジェミナイズ）
        fromHand?: boolean
        summonedFrom?: SummonedFrom | undefined
        // event: "ownMagicUsed" 限定：そのマジックが「コストを支払って」使用されたか（paidCostOnly の判定に使う。BS11-X05 魔導双神ジェミナイズ Lv2-3）
        paidCost?: boolean
        // event: "anyBraveSummoned" 限定：効果によって召喚されたか（byEffectOnly の判定に使う。F7・BS39-RV002）
        byEffect?: true | undefined
        // 召喚／マジック使用のコスト支払いに[ソウルコア]を使った（部品 C。誘発の解決へ引数で渡し IfCond が読む）
        paidWithSoulCore?: boolean | undefined
        // 同上：使用したマジックの cardId（magicPick の判定に使う）
        magicCardId?: string
        // event: "ownFieldMagicPlaced" 限定：自分のフィールドに置かれたマジックカードの cardId（placedMagicPick の判定に使う。F47-41）
        placedMagicCardId?: string
        // event: "ownUTriggerHit" 限定：ヒットした札の cardId（hitCardPick の判定に使う）
        uTriggerHitCardIds?: string[]
        // event: "opponentUTriggerPlaced" 限定：相手のUトリガーで自分のデッキからトラッシュに置かれた札の cardId（placedPick の判定と、moveCards.onlyEventCard の候補に使う）
        uTriggerPlacedCardIds?: string[]
        // event: "ownTrashCardPlaced" 限定：自分のトラッシュに置かれた札の cardId（C15A-10・CB15-017。placedPick の判定に使う）
        trashPlacedCardIds?: readonly string[]
        // event: "ownBurstDiscardedByOpponent" 限定：破棄されたバーストの cardId（activateBurstIgnoringCondition の from:"discarded" へ bindEventAction が結ぶ。BS28-040）。
        // event: "ownHandDiscardedByEffect" では破棄された手札の cardId 一覧（discardedPick が読む。BS43-064-2）
        discardedCardIds?: string[]
        // event: "ownHandOrTegamotoLostByOpponentEffect" 限定：相手の効果で破棄/除外された手札・手元の cardId 一覧（lostPick が読む。G50-11・BS50-044）
        lostCardIds?: string[]
        // event: "ownSpiritDestroyed" / "opponentSpiritDestroyed" 限定：この同時破壊グループで破壊された個体すべての instanceId
        // （target:"destroyedGroup" の return へ bindEventAction が結ぶ。BS29-070。state には書かず、発火時の引数で運ぶ）
        destroyedGroupIds?: string[]
        // 集める時点（collect）ではなく、frame を処理する時点で「ターンに1回」を消費する（マジック使用時の誘発。決めたあとに不発になった分の枠を使わないため）
        claimOnceAtResolve?: true
        // event: "ownBurstActivated" 限定：発動したバーストのカードのコスト（docs/design/BURST.md）
        burstCost?: number
        // event: "ownBurstActivated"／"opponentBurstActivated" 限定：発動したバーストのカードの色（多色は全色。BS33-002-2・025-2）
        burstColors?: Color[]
        // event: "ownBurstActivated" 限定：発動経路（起導）と発揮した発生源の種別（BS34-065-1）
        burstActivatedVia?: "kido"
        burstActivatedByType?: CardType
        // event: "opponentSummonEffectResolved" 限定：発揮されていた『召喚時』効果の発生源の種別（BSC17-006-2。F6）
        summonSourceType?: CardType
        // event: "opponentSummonEffectResolved" 限定：『煌臨時』効果の発揮後（BS44 S3。burst の alsoOnKourin:true のみ反応）
        fromKourin?: true
        // event: "anySpiritRefreshed" 限定：回復させた効果の発生源種別（refreshSpiritのsourceType引数をそのまま渡す。
        // undefined＝リフレッシュステップ・ネクサスの効果由来。refreshSourceTypeFilterの判定に使う。BS14-085賛美するパイプオルガン）
        refreshSourceType?: CardType
        // event: "ownKeywordActivated" 限定：発揮されたキーワード（【増幅】/【水流】等のラベルID）
        // event: "ownKeywordResolved" でも同じ欄で解決したキーワードを運ぶ（keywordActivatedFilter が読む。#1567）
        keyword?: Keyword
        // event: "ownKeywordActivated"（keyword:"accel" 等）限定：使ったカードの cardId（cardPick と summon/moveCards.onlyEventCard が読む。BS42_PARTS.md §1）
        keywordCardId?: string
        // event: "ownKeywordResolved" 限定：その解決でスピリットが召喚されたか（summonedOnly が読む。#1567）
        keywordSummoned?: boolean
        // event: "ownKeywordResolved" 限定：その解決で相手のライフが減ったか（lifeNotReduced が読む。BS37-X01）
        keywordLifeReduced?: boolean
        // event: "ownKeywordResolved" 限定：その解決でオープンしたカードの cardId 一覧（召喚された札・トラッシュ／手札へ行った札。#1567）
        openedCardIds?: string[]
        // event: "ownKeywordResolved" 限定：その解決でトラッシュに置かれたカードの cardId 一覧（moveCards.onlyEventCard の候補に使う。#1567）
        keywordTrashedCardIds?: string[]
        // event: "ownOraclePlaced" 限定：《神託》でデッキの上からトラッシュに置いた札
        oraclePlacedCardIds?: string[]
        // event: "ownKeywordResolved" 限定：オープンしたカードの印刷コスト合計（Q5919。filter.maxCostAsOpenedTotal と countCounter:"openedCostTotal" へ bindEventAction が結ぶ。#1567）
        openedCostTotal?: number
        // extraSources で渡した場を離れた個体は、「このスピリットが〜したとき」（eventTargetIsSelf）の
        // 節だけ拾う（呼び出し元が決める。BSC23-013-3）
        extraSourcesSelfOnly?: true
        // event: "ownKeywordActivated" + keyword:"rensa" 限定：発揮した【連鎖】の色と、その節の中でドローしたか
        rensaColor?: Color
        rensaDrew?: boolean
        // event: "ownKeywordActivated" + keyword:"myUnit" 限定：【マイユニット】で並べたスピリットの instanceId（並べた側は selfOverride）
        myUnitPartners?: string[]
        // event: "ownSpiritBpReached" 限定：前回観測したBPと今回のBP（bpReachedAt の判定に使う）
        bpFrom?: number
        bpTo?: number
        // event: "ownLifeLost" 限定：noOwnBurst 付きの placeCores（BS21_PLAN §3 N14）で減ったライフか。
        // その減少をきっかけにしたバーストの発動確認は、ライフが減った本人に対しては出さない
        lifeLossByNoOwnBurst?: boolean
        // event: "ownLifeLost"／"ownLifeDamaged"／"opponentLifeLost" 限定：ライフ減少の原因の持ち主と種別（byOpponentEffectOnly・byAttackOnly が読む）
        lifeLossCause?: LifeLossCause
        // event: "ownLifeLost" 限定：このライフ減少で[ソウルコア]がリザーブへ置かれた（CB09-037-1）
        soulCoreToReserve?: true
        // event: "soulCorePlaced" 限定：[ソウルコア]の持ち主・置き先・原因（部品 G）。
        // subjectSide は持ち主で判定し、効果の持ち主・種別は causePid／causeType、発生源個体は sourceInstanceId で運ぶ
        soulCoreOwnerPid?: PlayerId
        soulCoreTo?: "instance" | "reserve" | "trash" | "life"
        soulCoreBy?: "awaken" | "effect" | "manual"
        // ネクサスの破壊の列：この instanceId が解決時に破壊待機状態でなければ発揮しない（「残す／戻す」が先に解決したとき。#553）。
        // スピリットの破壊は selfOverride から求める
        pendingDestructionOf?: string
    },
    // 場から離れた発生源を走査に加える（「**自分のネクサスが破壊されたとき**」を、
    // 破壊されたネクサス自身が持っている場合。effectSources はもう場にいないものを返さないため、
    // これが無いと自分自身の破壊では無言で発火しない。BS07の各色ネクサス6枚。2026-08-10 修正）
    extraSources?: CardInstance[],
    // 誘発した効果を1列に並べるための外部項目（docs/design/TIMING_CHART.md）。
    // ownSpiritDestroyed から、破壊されたカード自身の『破壊時』と「フィールドに残る／戻る」を、
    // ownKourinStacked から重ねたカード自身の『煌臨時』を、**同じ列**に混ぜて
    // ターンプレイヤーに順番を選ばせるために使う
    extraItems?: FieldEventExtraItem[],
    // 発生源から除外する instanceId（docs/design/BURST.md）。ownBurstActivated が
    // 「発動開始時点で場にいた発生源にだけ発火させる」ために、summon{from:"burst"}で新しく場に出た
    // 個体をここで除く
    excludeInstanceIds?: string[],
    // BS16バッチ0：破壊後バースト（kind:"burst".event:"ownSpiritDestroyed"）は、破壊待機中のこの走査では
    // 判定しない（トラッシュ行き確定の後に fireQueuedDestroyBursts が1回だけ判定する。TIMING_CHART.md ＞６）。
    // trueのときはこの関数末尾のバースト走査を丸ごと飛ばす。誘発を出口まで遅らせるかどうか
    // （holdFor）には影響しない（#887 指摘で2役を分けた。lifeCrush の ownLifeDamaged は
    // バーストを聞かずに遅らせる）
    skipBurst?: true,
    // 渡されたら解決せずに各件を積んで返る。末尾のバースト判定も呼ばない（呼び出し側が解決後に行う）
    collect?: CollectedTrigger[],
    // true のとき、フレームへ requiresVanishWaitingOf を付けない。バッチの後に解決する遅らせた
    // 誘発（COST_PAYMENT hold。BS27-071 ジュデッカ）のように、解決する時点で消滅待機が
    // 当然もう無いものは、遅らせる側がこの欄を付けない。runActionFrame は付いていれば無条件に見る
    skipVanishGuard?: true,
): void {
    delete state.flashTaxSettled
    const player = state.players[pid]
    // effectSources()：このターンだけの仮想発生源（マジックが貸した継続効果。lendSelfThisTurn。
    // BS05ソウルクラッシュ）も含める。「誰が誘発効果を出しているか」を問うA分類の走査
    // （TURN_EFFECT_SOURCES.md §1）
    // extraSources は場を離れた個体を拾うためのもの。破壊処理の途中ではその個体がまだ field.spirits に居るので、
    // instanceId で重複を除く（除かないと fieldEvent＋selfOnly が2回解決される。BS13-010スカルザード。smoke part341）
    const baseSources = effectSources(state, pid)
    const instances = extraSources && extraSources.length > 0
        ? [...baseSources, ...extraSources.filter((x) => !baseSources.some((b) => b.instanceId === x.instanceId))]
        : baseSources
    // ⚠️ **発火するものを先に全部集めてから順に解決する**（2026-08-17。fireStepTriggers と同じ形）。
    // 以前はループの中で直接解決し、選択待ちが立ったら `return` するだけだったため、
    // **同じイベントの残りの誘発が永久に失われていた**
    // （共鳴する音叉の塔を2枚並べると、1枚目の確認で中断して2枚目が発火しなかった）。
    // 条件は**誘発した時点**で判定する（repeatTimes もここで確定させる）
    const firing: {
        inst: CardInstance
        effect: Extract<EffectDef, { kind: "fieldEvent" }>
        repeatTimes: number
        groupOnce?: string
        lateLevel?: true
        claimed?: true // 集めた時点で「ターンに1回」を記録した
    }[] = []
    // uniqueByName（「この効果は重複しない」）の重複確認用。誘発が確定した候補だけを数える
    const noStackSeen = new Set<string>()
    for (const inst of instances) {
        if (excludeInstanceIds?.includes(inst.instanceId)) continue
        // extraSources で渡された場を離れた個体は、「このスピリットが〜したとき」（eventTargetIsSelf）の
        // 節だけを拾う。場にいない個体の他の誘発が発揮しないようにする（BSC23-013-3）
        const leftFieldSource = !baseSources.some((b) => b.instanceId === inst.instanceId)
        // 待機状態のカードは、場を離れることに関係する誘発しか発揮できない（PENDING_STATE.md §3 P4。part699 R6）
        if (!canFireWhileWaiting(inst, event)) continue
        // F49-16（BS49-RV004）：suppressLeaveEffects で戻る個体自身（合体中ブレイヴ含む）の誘発は発揮させない
        if (
            eventInfo?.suppressSelfInstanceId !== undefined &&
            (inst.instanceId === eventInfo.suppressSelfInstanceId ||
                selfHostsOf(player, inst).some((h) => h.instanceId === eventInfo.suppressSelfInstanceId))
        ) {
            continue
        }
        const card = getCard(inst.cardId)
        // extraSources で渡された離脱待機個体も、効果発揮停止（F5558-3・Q24291 等）に掛かっていれば誘発しない
        if (effectStoppedFor(state, pid, card, inst)) continue
        // 消滅待機の個体は、取り除き直前のLvでエントリの発揮判定をする（PENDING_STATE §1「消滅の待機は直前のLvで解決する」）
        const waitLevel = inst.waiting?.kind === "vanish" ? inst.waiting.levelAtVanish : undefined
        const level = waitLevel ?? currentLevel(inst).level
        const grantedEntries = timedContentsOn(state, inst).flatMap((c) =>
            c.type === "grantEntry" ? ("entry" in c ? [c.entry] : getCard(c.cardId).effects.filter((e) => e.id === c.effectId)) : [],
        )
        for (const effect of [...card.effects, ...grantedEntries]) {
            if (effect.kind !== "fieldEvent") continue
            if (leftFieldSource && eventInfo?.extraSourcesSelfOnly === true && effect.eventTargetIsSelf !== true) continue
            if (effect.event !== event || (event === "ownTensho" && inst.noOnSummon)) continue
            if (event === "opponentSummonEffectResolved" && eventInfo?.fromKourin === true) continue
            // lentOnly：仮想発生源からのみ有効（実在カードが同じエントリを持っても恒久化させない）
            if (effect.lentOnly && !isVirtualSource(inst)) continue
            // selfOnly：イベントの主体が発生源自身のときだけ（BS13-010 スカルザード・SJ14-14）。
            // 発生源が合体中のブレイヴなら「自身」はホスト（合体スピリットは1体。eventTargetIsSelf と同じ寄せ方。BS29-064）
            if (effect.selfOnly) {
                const selfTarget = selfHostOf(player, inst)
                const subjectId = selfOverride?.inst.instanceId ?? eventInfo?.pendingDestructionOf
                if (selfTarget.instanceId !== subjectId) continue
            }
            if (effect.causeFamilies !== undefined && !effect.causeFamilies.some((f) => eventInfo?.causeFamilies?.includes(f))) continue
            // soutenBraveIsSelf：このブレイヴ自身が【装填】で合体したときだけ（F30-10。ホストでなくブレイヴ個体同士を比べる）
            if (effect.soutenBraveIsSelf && (eventInfo?.soutenBraveInstanceId === undefined || inst.instanceId !== eventInfo.soutenBraveInstanceId)) continue
            // 自分自身が召喚された／《煌臨》したときは発揮しない。すでに場にいるときに発揮する効果のため
            // （Q6745・Q6960・CONFIRMED_RULES 2026-12-03）。「このスピリット自身が」と書かれた節は selfOnly／eventTargetIsSelf を持つ
            if (ARRIVAL_EVENTS.has(event) && selfOverride?.inst.instanceId === inst.instanceId && effect.selfOnly !== true && effect.eventTargetIsSelf !== true) continue
            // 集めた時点で Lv だけが足りない項目の印。取り出す時点でまだ足りなければログ無しで落とし、
            // 「ターンに1回」と coverage の記録は解決する時点まで遅らせる（#2415 レビュー）
            let lateLevel: true | undefined
            if (!effectActiveOnBoard(state, pid, inst, effect, level)) {
                // 効果の中で起きて出口まで遅らせる出来事は、Lvだけ解決する時点で見る（frame の levelRecheck）。
                // 同じ効果の解決中にコアが増えてLvが上がれば、上がったLvの効果も発揮できる（Q7756・Q17059）。
                // Lv以外の理由（合体条件・条件など）で働かないものは、ここで落とす
                const levelOnly = effect.levels !== null && effect.levels.length > 0 && effectActiveOnBoard(state, pid, inst, effect, effect.levels[0]!)
                if (!(levelOnly && collect === undefined && derivedHoldId(state, event) !== undefined)) continue
                lateLevel = true
            }
            // 期間つきの「誘発・起動・Uトリガーだけを発揮しない」（BS28-082：exceptContinuous）。
            // fieldEvent は誘発なので止める。継続効果は止めない（isNonContinuousEntry）。
            // entryActive はここでは呼ばない（phaseTurn 等の判定がこのループに無いため）
            if (instNonContinuousEffectsSuppressed(inst) && isNonContinuousEntry(effect)) continue
            // 個体ごとの枠は集める時点で取る。名前スコープ・主体ごとの枠は resolve の直前に取る（同名の1体目が不発なら2体目が使える／2体同時誘発で片方を断っても戻せる）
            const onceSubjectId = selfOverride?.inst.instanceId ?? (event === "ownLifeLost" && eventInfo?.lifeLossCause?.kind !== "attack" ? eventInfo?.lifeLossCause?.sourceInst?.instanceId : undefined)
            const onceKey = effect.oncePerTurnPerSubject && onceSubjectId !== undefined ? `${effect.id}@${onceSubjectId}` : effect.id
            if ((effect.oncePerTurn === true || effect.oncePerTurnPerSubject === true) && isOnceUsed(state, pid, inst, { id: onceKey, ...(effect.onceScope ? { onceScope: effect.onceScope } : {}) }, "triggeredUsedTurn")) continue
            if (effect.oncePerGameByName === true && (state.players[pid].usedOncePerGameNames ?? []).includes(getCard(inst.cardId).name)) continue
            if (effect.maxPerTurn !== undefined && usedCountThisTurn(state, inst, effect.id) >= effect.maxPerTurn) continue
            // 【合体時】の色条件（X008）
            if (!combinedBraveColorsOk(state.players[pid], inst, effect.combinedBraveColors)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            // 「ドローステップ以外で」（BS08ダークアンキラーザウルス）：指定ステップでは発火しない
            if (effect.excludePhase !== undefined && state.phase === effect.excludePhase) continue
            if (effect.turn === "own" && pid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && pid === state.turnPlayer) continue
            // ownOnly（BS06冥騎士アンドラー／冥府の深淵）：発生源の持ち主（pid）のスピリットがアタックしたときのみ
            // （selfOverride.pidが発生源の持ち主と一致するときだけ通す。「自分のスピリットが」の限定）
            if (effect.ownOnly && selfOverride?.pid !== pid) continue
            if (effect.directedByEffectId !== undefined) {
                if (!state.battle?.directedByEffectIds?.includes(effect.directedByEffectId)) continue
                if (selfOverride?.inst.instanceId !== state.battle.attackerInstanceId) continue
            }
            if (effect.onlyIfBlocked === true && state.battle?.blockerInstanceId == null) continue
            // subjectSide：**イベントの主体がどちら側か**で絞る（turn＝誰のターンか、とは別軸）。
            // 「**相手の**スピリットが疲労したとき」のように、any…系のイベントで
            // 主体の陣営だけを条件にしたいときに使う（SD01-028 呪われし神殿Lv2）
            // 主体・相手役の絞り込み。判定は matchesTarget に一本化（色・系統・バニラ・コストは付与込みで、場を離れる直前の個体を見る）
            // 主体の種別の既定はスピリット（ULTIMATE_PLAN B1・B9）。アルティメットを含めるなら subjectFilter.kinds に書く
            if (effect.subjectFilter === undefined && !ULTIMATE_SUBJECT_EVENTS.has(event) && selfOverride !== undefined && instKind(selfOverride.inst) === "ultimate") continue
            // event: "ownFlipped" の種別絞り込みは、裏返る前の面（selfOverride.inst）のカード種別で見る（Q8267・Q8417・Q8436）
            if (effect.flippedTypes !== undefined) {
                if (selfOverride === undefined) continue
                const subjectType = getCard(selfOverride.inst.cardId).type
                if (!effect.flippedTypes.includes(subjectType as "spirit" | "nexus" | "ultimate" | "brave")) continue
            }
            if (effect.subjectFilter !== undefined) {
                if (selfOverride === undefined) continue
                if (!matchesTarget(state, selfOverride.pid, selfOverride.inst, effect.subjectFilter, inst.instanceId)) continue
            }
            if (effect.partnerFilter !== undefined) {
                const partnerId = eventInfo?.battlePartnerId ?? targetInstanceId
                const partner = partnerId === undefined ? undefined : findSpiritAny(state, partnerId)
                // maxBp:"subjectBp"＝イベント主体（selfOverride）の実効BP以下。主体が居ないイベントでは不成立
                const pf = effect.partnerFilter
                let partnerFilter: ResolvedTargetFilter
                if (pf.maxBp === "subjectBp") {
                    if (selfOverride === undefined) continue
                    partnerFilter = { ...pf, maxBp: effectiveBp(state, selfOverride.pid, selfOverride.inst) }
                } else {
                    partnerFilter = pf
                }
                if (!partner || !matchesTarget(state, partner.pid, partner.inst, partnerFilter, inst.instanceId)) continue
            }
            // 「BPを比べ相手のスピリットだけを破壊したとき／だけに破壊されたとき」の既定（ULTIMATE_PLAN B1）：
            // partnerFilter の明示が無いエントリは、バトルの相手がスピリットのときだけ発揮する
            if (
                (event === "ownSpiritBattleWon" || event === "ownSpiritBattleLost") &&
                effect.partnerFilter === undefined &&
                targetInstanceId !== undefined
            ) {
                const partner = findSpiritAny(state, targetInstanceId)
                if (!partner || !battlePartnerMatchesKinds(partner.inst)) continue
            }
            // コア／手札増加イベントの主体は「増えた側」、【チェンジ】は「使った側」（selfOverride を持たない）
            const gainerEvent = event === "coresGainedFromVoid" || event === "lifeCorePlaced" || event === "soulCorePlaced" || event === "anyHandAdded" || event === "anyChangeResolved"
            if (gainerEvent) {
                const subjectPid = event === "soulCorePlaced" ? eventInfo?.soulCoreOwnerPid : event === "anyChangeResolved" ? eventInfo?.changeUserPid : eventInfo?.gainerPid
                if (effect.subjectSide === "own" && subjectPid !== pid) continue
                if (effect.subjectSide === "opponent" && subjectPid === pid) continue
            } else if (effect.subjectSide === "own" && selfOverride?.pid !== pid) continue
            if (
                !gainerEvent &&
                effect.subjectSide === "opponent" &&
                (selfOverride === undefined || selfOverride.pid === pid)
            ) {
                continue
            }
            if (effect.colorFilter !== undefined && !(eventColors ?? []).includes(effect.colorFilter)) continue
            // sourceColorFilter：「**相手の**この色のスピリット/ネクサス/マジックの**効果によって**起きたとき」
            // だけ発火する（SD01-029 蠢く地下墓地Lv1＝緑／SD01-031 朝焼け岬Lv1＝紫）。
            // colorFilter がイベント**対象**の色を見るのに対し、こちらは効果の**発生源**の色を見る。
            // currentEffectSource が無い＝効果によらない動き（ドローステップのドロー・コアステップのコア置き）
            // なので発火させない。docs/design/EFFECT_SOURCE_CONTEXT.md
            if (effect.sourceColorFilter !== undefined) {
                // 遅れて出す手札増加（BS33-028-2）は控えた原因（causePid/causeColors）で判定する
                const cause = event === "opponentHandAdded" && eventInfo?.causeColors !== undefined ? { pid: eventInfo.causePid, colors: eventInfo.causeColors } : undefined
                const src = cause ?? state.currentEffectSource
                if (!src) continue
                if (src.pid === pid && effect.causedByOwnEffect === undefined) continue // causedByOwnEffect を書いたエントリは自分の効果も対象（BS22-014）
                if (!(src.colors ?? []).includes(effect.sourceColorFilter)) continue
            }
            // sourceTypes（event:"opponentHandAdded" と opponentSpiritExhaustedByOwnSpiritEffect）：
            // opponentHandAdded＝「相手のスピリット/マジックの効果で相手の手札が増えた」の発生源種別の絞り込み。
            // currentEffectSource が無い＝効果によらない増加（ドローステップ等）では発火しない。
            // opponentSpiritExhaustedByOwnSpiritEffect＝疲労させた効果の種別（eventInfo.causeType）の絞り込み。
            // 省略時はスピリット/ブレイヴの効果だけ（マジックで疲労させても発火しない）
            if (effect.sourceTypes !== undefined && event !== "opponentSpiritExhaustedByOwnSpiritEffect" && event !== "opponentSpiritCoresEmptied" && event !== "opponentSpiritCoresToReserve" && event !== "ownLifeDamaged" && event !== "opponentDrewByEffect") {
                // 遅れて出す手札増加（BS33-028-2）は控えた原因（causePid/causeType）で判定する。
                // 確定時点の currentEffectSource は破壊した側の効果を指しているため、そのままでは誤判定になる
                if (event === "opponentHandAdded" && eventInfo?.causeType !== undefined) {
                    if ((effect.byAnyEffectOnly !== true && eventInfo.causePid === pid) || !effectSourceTypeMatches(effect.sourceTypes, eventInfo.causeType, eventInfo.causeExtraTypes)) continue
                } else {
                    const src = state.currentEffectSource
                    if (!src || (effect.byAnyEffectOnly !== true && src.pid === pid) || !effectSourceTypeMatches(effect.sourceTypes, src.type, src.extraSourceTypes)) continue
                }
            }
            if (effect.byAnyEffectOnly && eventInfo?.causePid === undefined) continue
            if (effect.excludeSourceCardName !== undefined) {
                const causeCardId = eventInfo?.causeCardId ?? state.currentEffectSource?.cardId
                if (causeCardId !== undefined && getCard(causeCardId).name === effect.excludeSourceCardName) continue
            }
            if (effect.sourceMaxOriginalCost !== undefined) {
                const causePid = eventInfo?.causePid ?? state.currentEffectSource?.pid
                const causeCardId = eventInfo?.causeCardId ?? state.currentEffectSource?.cardId
                if (causePid === undefined || causePid === pid || causeCardId === undefined || getCard(causeCardId).cost > effect.sourceMaxOriginalCost) continue
            }
            if (effect.handCountAtLeast !== undefined && (eventInfo?.handCountAfter === undefined || eventInfo.handCountAfter < effect.handCountAtLeast)) continue
            // ownLifeDamaged・opponentDrewByEffect：発生源の種別（eventInfo.causeType）で絞る。種別が取れなければ発火しない
            if ((event === "ownLifeDamaged" || event === "opponentDrewByEffect") && effect.sourceTypes !== undefined) {
                if (!effectSourceTypeMatches(effect.sourceTypes, eventInfo?.causeType, eventInfo?.causeExtraTypes)) continue
            }
            if (event === "opponentSpiritExhaustedByOwnSpiritEffect" || event === "opponentSpiritCoresEmptied" || event === "opponentSpiritCoresToReserve") {
                const causeType = eventInfo?.causeType
                if (effect.sourceTypes !== undefined) {
                    if (!effectSourceTypeMatches(effect.sourceTypes, causeType, eventInfo?.causeExtraTypes)) continue
                } else if (!effectSourceTypeMatches(["spirit", "brave"], causeType, eventInfo?.causeExtraTypes)) continue
            }
            // bySelfEffectOnly（event:"opponentSpiritBpReachedZero"・"opponentDeckMilled"）：
            // 出来事の原因がこの発生源自身の効果だったか。合体スピリットは1体なので、
            // 発生源が合体中のブレイヴならホストの効果も「このスピリットの効果」であり、
            // その逆（発生源がホストでブレイヴの効果）も同じ（BS21_PLAN §2 の8）
            if (effect.bySelfEffectOnly) {
                const causeId = event === "ownSpiritSummoned" ? eventInfo?.effectSourceInstanceId : eventInfo?.sourceInstanceId
                if (causeId === undefined) continue
                const host = selfHostOf(player, inst)
                const ownEffectIds = new Set([host.instanceId, ...bravesOf(player, host).map((b) => b.instanceId)])
                if (!ownEffectIds.has(causeId)) continue
            }
            if (effect.event === "opponentSpiritReturned") {
                if (effect.source.kind === "self") {
                    if (eventInfo?.byOwnEffect !== true) continue
                    const causeId = eventInfo?.sourceInstanceId
                    if (causeId === undefined) continue
                    const host = selfHostOf(player, inst)
                    const ownEffectIds = new Set([host.instanceId, ...bravesOf(player, host).map((b) => b.instanceId)])
                    if (!ownEffectIds.has(causeId)) continue
                } else if (effect.source.kind === "ownSpirit") {
                    if (eventInfo?.byOwnEffect !== true) continue
                    if (!effectSourceTypeMatches(["spirit"], eventInfo?.returnSourceType, eventInfo?.returnExtraSourceTypes)) continue
                } else if (effect.source.kind === "any") {
                    // 発生源を問わない（相手自身の効果で戻っても当たる。F49-18・BS49-046・Q7813）
                } else {
                    unknownCondition("fieldEventTriggers.opponentSpiritReturned.source", effect.source)
                    continue
                }
                if (effect.to !== undefined || effect.whileBlocking === true) {
                    const targets = eventInfo?.returnedTargets ?? []
                    const matched = targets.some(
                        (t) =>
                            (effect.to === undefined || t.to === effect.to) &&
                            (effect.whileBlocking !== true || t.whileBlocking),
                    )
                    if (!matched) continue
                }
            }
            if (effect.byOwnEffectOnly && eventInfo?.byOwnEffect !== true) continue
            if (effect.millSourceOnAttackOnly && eventInfo?.byOnAttackEffect !== true) continue
            if (effect.milledPick !== undefined && !(eventInfo?.milledCardIds ?? []).some((id) => matchesPick(id, effect.milledPick!, undefined, inst.cardId, state, pid))) continue
            if (effect.discardedPick !== undefined && !(eventInfo?.discardedCardIds ?? []).some((id) => matchesPick(id, effect.discardedPick!, undefined, inst.cardId, state, pid))) continue
            if (effect.event === "ownHandDiscardedOrPlacedToTegamotoOrTrash" && !(eventInfo?.discardedCardIds ?? []).some((id) => matchesPick(id, effect.handPlacedPick, undefined, inst.cardId, state, pid))) continue
            const lostMatchedCount =
                effect.lostPick !== undefined
                    ? (eventInfo?.lostCardIds ?? []).filter((id) => matchesPick(id, effect.lostPick!, undefined, inst.cardId, state, pid)).length
                    : undefined
            if (lostMatchedCount !== undefined && lostMatchedCount === 0) continue
            if (effect.stackedPick !== undefined && (eventInfo?.kourinCardId === undefined || !matchesPick(eventInfo.kourinCardId, effect.stackedPick, undefined, inst.cardId, state, pid))) continue
            if (effect.kourinKind !== undefined && eventInfo?.kourinKind !== effect.kourinKind) continue
            if (effect.millSourceFilter !== undefined) {
                const causeId = eventInfo?.sourceInstanceId
                if (causeId === undefined) continue
                const combinedBrave = player.field.combinedBraves.find((b) => b.instanceId === causeId)
                const srcInst =
                    findCombatant(player, causeId) ??
                    (combinedBrave ? hostsOf(player, combinedBrave)[0] : undefined)
                if (!srcInst || !matchesTarget(state, pid, srcInst, effect.millSourceFilter, inst.instanceId)) continue
            }
            if (effect.subjectMinCost !== undefined) {
                if (selfOverride === undefined || !instMatchesCostFilter(selfOverride.inst, { min: effect.subjectMinCost })) continue
            }
            if (effect.subjectUnderCardsMin !== undefined) {
                if (selfOverride === undefined || (eventInfo?.underCardsAtLeave ?? 0) < effect.subjectUnderCardsMin) continue
            }
            if (effect.subjectReceivesBpPlus && (selfOverride === undefined || !receivesBpPlus(state, selfOverride.pid, selfOverride.inst))) continue
            if (effect.bpReachedAt !== undefined && !(eventInfo?.bpFrom !== undefined && eventInfo.bpTo !== undefined && eventInfo.bpFrom < effect.bpReachedAt && effect.bpReachedAt <= eventInfo.bpTo)) continue
            if (effect.blockerMaxBp !== undefined) {
                const blocker = targetInstanceId === undefined ? undefined : findCombatantAny(state, targetInstanceId)
                if (!blocker || effectiveBp(state, blocker.pid, blocker.inst) > effect.blockerMaxBp) continue
            }
            if (effect.blockerMatchesOwnHeavyArmor) {
                const blocker = targetInstanceId === undefined ? undefined : findCombatantAny(state, targetInstanceId)
                if (selfOverride === undefined || !blocker || !matchesOwnHeavyArmorColor(state, selfOverride.inst, instColors(blocker.inst))) continue
            }
            if (effect.subjectMinBp !== undefined && (selfOverride === undefined || effectiveBp(state, selfOverride.pid, selfOverride.inst) < effect.subjectMinBp)) continue
            if (effect.subjectRefreshed && (selfOverride === undefined || selfOverride.inst.isRested)) continue
            // 本来はネクサスの主体（スピリットとして扱われているネクサス。26RBS02-X16）
            if (effect.subjectOriginalNexus && (selfOverride === undefined || getCard(selfOverride.inst.cardId).type !== "nexus")) continue
            if (effect.subjectDifferentNameFromSelf && (selfOverride === undefined || getCard(selfOverride.inst.cardId).name === getCard(inst.cardId).name)) continue
            if (effect.subjectTeamFilter !== undefined) {
                if (selfOverride === undefined || !(getCard(selfOverride.inst.cardId).team ?? []).includes(effect.subjectTeamFilter)) continue
            }
            // この2つの出来事は消滅でも届く。「破壊されたとき」だけの効果が、コアを取り除いた消滅で働いていた（2026-12-27）。
            // 消滅は破壊ではないので、「消滅」と書いてある効果（消滅の欄を持つもの）だけを通す
            if ((event === "ownSpiritDestroyed" || event === "opponentSpiritDestroyed") && selfOverride !== undefined && isVanishWaiting(selfOverride.inst) && !firesOnVanish(effect)) continue
            if (effect.destroyedByOwnEffect) {
                const want = effect.destroyedByOwnEffect
                if (eventInfo === undefined) continue
                // 消滅（opponentSpiritVanished）の原因種別は causeType に載る。破壊の ownEffectSourceType と同じ軸で見る
                const ownType = event === "opponentSpiritVanished" ? eventInfo.causeType : eventInfo.ownEffectSourceType
                const ownExtra = event === "opponentSpiritVanished" ? eventInfo.causeExtraTypes : eventInfo.ownEffectExtraSourceTypes
                const ownUsedVia = event === "opponentSpiritVanished" ? eventInfo.causeUsedVia : eventInfo.ownEffectUsedVia
                const wantTypes = want.sourceTypes ?? (want.sourceType !== undefined ? [want.sourceType] : undefined)
                if (wantTypes !== undefined) {
                    const wantCardTypes = wantTypes.filter((t): t is CardType => t !== "accel")
                    const matched =
                        (wantTypes.includes("accel") && ownUsedVia === "accel") ||
                        (wantCardTypes.length > 0 && effectSourceTypeMatches(wantCardTypes, ownType, ownExtra))
                    if (!matched) continue
                } else if (event === "opponentSpiritVanished" ? eventInfo.causeType === undefined : eventInfo.byOwnEffect !== true) {
                    // sourceType／sourceTypes 省略＝種別を問わない「自分の効果で」。破壊は byOwnEffect の印、消滅は causeType の有無だけを見る
                    continue
                }
                if (want.sourceFamily !== undefined) {
                    const fams = eventInfo.ownEffectSourceFamilies ?? (eventInfo.ownEffectSourceCardId !== undefined ? getCard(eventInfo.ownEffectSourceCardId).family : [])
                    if (!(Array.isArray(want.sourceFamily) ? want.sourceFamily : [want.sourceFamily]).some((f) => fams.includes(f))) continue
                }
                // sourceKeyword（SD10-013「【強化】を持つ自分のスピリットが破壊したとき」）：発生源の個体が
                // その場でキーワードを持つか（Lv・合体条件込み）。マジック等の発生源は個体が無いので不成立
                if (want.sourceKeyword !== undefined) {
                    const src = eventInfo.ownEffectSourceInstanceId !== undefined ? findSpiritAny(state, eventInfo.ownEffectSourceInstanceId) : undefined
                    if (!src || !spiritHasKeywordOrLabel(state, src.pid, src.inst, want.sourceKeyword)) continue
                }
            }
            if (effect.destroyedByOwn && (selfOverride === undefined || isVanishWaiting(selfOverride.inst) || !eventInfo?.byOpponentEffect)) continue
            if (effect.byKeyword !== undefined && eventInfo?.byKeyword !== effect.byKeyword) continue
            if (effect.killerFilter !== undefined) {
                if (selfOverride === undefined) continue
                if (isVanishWaiting(selfOverride.inst) && !firesOnVanish(effect)) continue
                if (eventInfo?.killerPid !== pid || eventInfo.killerInstanceId === undefined) continue
                const rawKiller = findInstanceAnywhere(state, eventInfo.killerInstanceId)
                const killer = rawKiller !== undefined ? selfHostOf(player, rawKiller) : undefined
                if (killer === undefined || !matchesTarget(state, pid, killer, effect.killerFilter, inst.instanceId)) continue
            }
            if (effect.bySelfEffectOrBattle) {
                const host = selfHostOf(player, inst)
                const ownIds = new Set([host.instanceId, ...bravesOf(player, host).map((b) => b.instanceId)])
                if (event === "opponentSpiritDestroyed") {
                    if (eventInfo?.killerPid !== pid || eventInfo.killerInstanceId === undefined || !ownIds.has(eventInfo.killerInstanceId)) continue
                } else if (event === "anySpiritVanished" || event === "opponentSpiritVanished") {
                    if (eventInfo?.sourceInstanceId === undefined || !ownIds.has(eventInfo.sourceInstanceId)) continue
                } else {
                    const msg = `想定外のイベントに対する bySelfEffectOrBattle: ${event}`
                    if (process.env.NODE_ENV === "production") {
                        log(state, msg)
                        continue
                    }
                    throw new Error(msg)
                }
            }
            if (effect.killerIsSelf) {
                if (selfOverride === undefined || isVanishWaiting(selfOverride.inst)) continue
                const host = selfHostOf(player, inst)
                const ownKillerIds = new Set([host.instanceId, ...bravesOf(player, host).map((b) => b.instanceId)])
                if (event === "ownSpiritDestroyed") {
                    // 自分のスピリットを自分の効果で破壊した場合（BSC24-010-2）。破壊の発生源個体は
                    // eventInfo.sourceInstanceId で渡る。バトルによる破壊は除く
                    if (eventInfo?.byBattle || eventInfo?.sourceInstanceId === undefined) continue
                    if (!ownKillerIds.has(eventInfo.sourceInstanceId)) continue
                } else {
                    if (eventInfo?.killerPid !== pid || eventInfo.killerInstanceId === undefined) continue
                    if (!ownKillerIds.has(eventInfo.killerInstanceId)) continue
                }
            }
            if (effect.bySelfCombinedBraveWhileCombinedEffect) {
                const host = selfHostOf(player, inst)
                const combinedBraveIds = new Set(bravesOf(player, host).map((b) => b.instanceId))
                if (event === "opponentSpiritVanished") {
                    if (eventInfo?.causeType === undefined || eventInfo.sourceInstanceId === undefined) continue
                    if (!combinedBraveIds.has(eventInfo.sourceInstanceId)) continue
                } else if (event === "opponentSpiritDestroyed") {
                    // バトル破壊は除外し（byOwnEffect 必須）、合体中ブレイヴの【合体時】効果による破壊だけ（SD34-008 Q16808）
                    if (selfOverride === undefined || isVanishWaiting(selfOverride.inst)) continue
                    if (eventInfo?.byOwnEffect !== true || eventInfo.ownEffectSourceInstanceId === undefined) continue
                    if (!combinedBraveIds.has(eventInfo.ownEffectSourceInstanceId)) continue
                } else {
                    const msg = `想定外のイベントに対する bySelfCombinedBraveWhileCombinedEffect: ${event}`
                    if (process.env.NODE_ENV === "production") {
                        log(state, msg)
                        continue
                    }
                    throw new Error(msg)
                }
            }
            if (effect.vanishedBy === "ownerAction" && eventInfo?.ownerAction !== true) continue
            if (effect.vanishedBy === "awaken" && eventInfo?.byAwaken !== true) continue
            if (effect.vanishedBy === "opponentEffect" && eventInfo?.vanishedByOpponent !== true) continue
            // 下のカード1枚につき繰り返す効果は、下のカードが無い消滅では出さない（repeatTimes の既定は1回）
            if (event === "anySpiritVanished" && effect.repeatPerCount && !eventCount) continue
            if (effect.destroyedMaxBp !== undefined && !(eventInfo?.destroyedBp !== undefined && eventInfo.destroyedBp <= effect.destroyedMaxBp)) continue
            if (effect.byBattleOnly && !eventInfo?.byBattle) continue
            // 「相手のスピリットのアタックによって自分のライフが減るまで」（BS19-103・110・112）：
            // アタックによるライフ減少は targetInstanceId にアタッカーが渡り、効果による減少（lifeCrush 等）は渡らない。
            // ownSpiritReducedLife は主体（減らしたスピリット）が self に渡る形なので、アタック側の発火点が載せる byAttack の印で区別する。
            // opponentLifeLost は原因（lifeLossCause）がアタックのときだけ（BS39-019「このスピリットのアタックによって」。
            // duringSelfAttack と合わせて発生源自身のアタックに絞る。コスト・効果で減ったときは働かない。#1895）
            if (effect.byAttackOnly) {
                const byAttack =
                    event === "ownLifeDamaged" ? targetInstanceId !== undefined
                    : event === "ownSpiritReducedLife" ? eventInfo?.byAttack === true
                    : event === "opponentLifeLost" ? eventInfo?.lifeLossCause?.kind === "attack"
                    : false
                if (!byAttack) continue
            }
            // 「アタックした自分のスピリットが破壊されるたび」（BS06ベリアルドロー）：
            // ブロッカーとして破壊された場合は発火させない
            if (effect.attackerOnly && !eventInfo?.wasAttacker) continue
            // 「このスピリットのアタック時」限定（BS16-027）：発生源自身が現在のバトルのアタッカーであるときだけ。
            // 合体中のブレイヴが発生源ならアタッカーはホスト（合体スピリットは1体）
            if (effect.firstZeroOfSpiritThisTurn) {
                const ids = eventInfo?.eventTargetIds ?? (selfOverride ? [selfOverride.inst.instanceId] : [])
                if (!ids.some((id) => eventInfo?.firstZeroIds?.includes(id))) continue
            }
            if (effect.duringSelfAttack) {
                const selfAttacker = selfHostOf(player, inst)
                if (!isAttacking(state, selfAttacker.instanceId)) continue
            }
            // 「相手のスピリット/ネクサス/マジックの効果で破壊されたとき」（BS07の各色ネクサス6枚・BS12-023ウドウ）：
            // 自分の効果による破壊・発生源が不明な破壊・バトルでの破壊では発火しない（「相手によって」は byOpponentOnly）
            if (event === "ownNexusDestroyed" && eventInfo?.vanished === true && effect.alsoOnVanishByOpponent !== true) continue
            if (event === "ownSpiritDestroyed" && eventInfo?.returnedByOpponent === true && effect.alsoOnReturnByOpponent !== true) continue
            if (effect.lifeLossSourceFilter !== undefined) {
                const cause = eventInfo?.lifeLossCause
                if (cause === undefined || cause.kind === "attack" || cause.pid !== pid || cause.sourceInst === null) continue
                const onField = combatants(state.players[pid]).find((b) => b.instanceId === cause.sourceInst!.instanceId)
                if (onField === undefined || !matchesTarget(state, pid, onField, effect.lifeLossSourceFilter, inst.instanceId)) continue
            }
            if (effect.byOpponentEffectOnly) {
                if (event === "ownLifeLost" || event === "ownLifeDamaged") {
                    if (!(eventInfo?.lifeLossCause !== undefined && eventInfo.lifeLossCause.pid !== pid && eventInfo.lifeLossCause.kind === "effect")) continue
                } else if (
                    !(
                        (eventInfo?.byOpponentEffect && !eventInfo.byBattle && !eventInfo.byBpCompare) ||
                        (event === "ownSpiritDestroyed" && effect.alsoOnVanishByOpponent === true && eventInfo?.vanishedByOpponent === true)
                    )
                ) continue
            }
            if (effect.opponentEffectSourceTypes && event !== "ownSpiritReturned" && !effectSourceTypeMatches(effect.opponentEffectSourceTypes, eventInfo?.destroySourceType, eventInfo?.destroyExtraSourceTypes)) continue
            // 「スピリット/アルティメットの効果で消滅/破壊されたとき」（BS25-002 Q4733）：両陣営の効果で、バトルは含まない。
            // 破壊は待機の context.sourceType、消滅は coreRemoval.srcType を見る。原因が分からないときは発火しない側に倒す
            if (effect.removedByEffectSourceTypes !== undefined && event === "ownSpiritDestroyed") {
                const subj = selfOverride?.inst
                const w = subj?.waiting
                const srcType = w?.kind === "destroy" ? w.context?.sourceType : w?.kind === "vanish" ? w.coreRemoval?.srcType : undefined
                const srcExtra = w?.kind === "destroy" ? w.context?.extraSourceTypes : w?.kind === "vanish" ? w.coreRemoval?.extraSourceTypes : undefined
                if (w === undefined || !effectSourceTypeMatches(effect.removedByEffectSourceTypes, srcType, srcExtra)) continue
                if (w.kind === "destroy" && w.context?.battle !== undefined) continue
            }
            if (effect.leaveCause !== undefined && leaveCauseOn(selfOverride?.inst)?.kind !== effect.leaveCause) continue
            if (event === "ownSpiritReturned" && effect.opponentEffectSourceTypes && !effectSourceTypeMatches(effect.opponentEffectSourceTypes, eventInfo?.returnSourceType, eventInfo?.returnExtraSourceTypes)) continue
            // 「相手の〜の効果で増えたとき」：効果の持ち主が発生源の持ち主でないことも見る
            if (event === "coresGainedFromVoid" && effect.opponentEffectSourceTypes && eventInfo?.causePid === pid) continue
            // 《神託》で増えたコアは、alsoOracle: true を持つ coresGainedFromVoid だけで受ける（既存カードは発火しない）
            if (event === "coresGainedFromVoid" && eventInfo?.byOracle === true && effect.alsoOracle !== true) continue
            if (effect.nexusKind !== undefined && eventInfo?.nexusKind !== effect.nexusKind) continue
            if (effect.exhaustedBy !== undefined && eventInfo?.cause !== effect.exhaustedBy) continue
            // soulCorePlaced の置き先・原因の絞り込み（部品 G）
            if (effect.soulCorePlacedTo !== undefined && eventInfo?.soulCoreTo !== effect.soulCorePlacedTo) continue
            if (effect.soulCorePlacedBy !== undefined && eventInfo?.soulCoreBy !== effect.soulCorePlacedBy) continue
            if (effect.causedByOpponent && !(eventInfo?.causePid !== undefined && eventInfo.causePid !== pid)) continue
            if (effect.causedByOwnEffect !== undefined) {
                if (eventInfo?.causePid !== pid) continue
                if (eventInfo.byOracle === true) {
                    if (effect.alsoOracle !== true || effect.causedByOwnEffect === "spirit") continue
                } else {
                    if (eventInfo.causeType === undefined) continue
                    if (effect.causedByOwnEffect === "spirit" && !effectSourceTypeMatches(["spirit"], eventInfo.causeType, eventInfo.causeExtraTypes)) continue
                }
            }
            // 「相手によって破壊されたとき」（BS15-061幼竜の揺り籠Lv2）：相手の効果による破壊 **または**
            // 相手とのバトルのBP比較による破壊（byOpponentEffect には byBattle && sourcePid !== ownerPid が含まれる。自陣同士の相打ちは含めない）
            if (
                effect.byOpponentOnly &&
                !(
                    eventInfo?.byOpponentEffect ||
                    (event === "ownSpiritDestroyed" && effect.alsoOnVanishByOpponent === true && eventInfo?.vanishedByOpponent === true)
                )
            )
                continue
            // 「相手のスピリットの効果で破壊されたとき」（BS10-012アントイーター/BS10-014闇騎士マリス）
            if (effect.byOpponentSpiritEffectOnly && !eventInfo?.bySpiritEffect) continue
            // event: "anySpiritRefreshed" 限定：回復させた効果の発生源種別で絞る（BS14-085賛美するパイプオルガン：
            // 「スピリット/マジックの効果で回復した」＝ネクサスの効果・リフレッシュステップ由来（sourceType未指定）は対象外）
            if (
                effect.refreshSourceTypeFilter !== undefined &&
                !effectSourceTypeMatches(effect.refreshSourceTypeFilter, eventInfo?.refreshSourceType, eventInfo?.refreshExtraSourceTypes)
            ) {
                continue
            }
            // event: "ownKeywordActivated" / "ownKeywordResolved" / "beforeKeywordPay" / "ownKeywordPresented" 限定：発揮されたキーワードで絞る（配列＝OR）
            if (effect.keywordActivatedFilter !== undefined) {
                const wanted = Array.isArray(effect.keywordActivatedFilter) ? effect.keywordActivatedFilter : [effect.keywordActivatedFilter]
                if (eventInfo?.keyword === undefined || !wanted.includes(eventInfo.keyword)) continue
            }
            // event: "ownKeywordPresented" 限定：提示したカードのカード名が完全一致（F0911-27）
            if (effect.presentedName !== undefined && (eventInfo?.presentedCardId === undefined || !presentedCardNameMatches(state, pid, eventInfo.presentedCardId, effect.presentedName))) {
                continue
            }
            // event: "ownKeywordActivated"（keyword:"accel" 等）限定：使ったカードを印刷の色・系統等で絞る（Q6714）
            if (effect.cardPick !== undefined && (eventInfo?.keywordCardId === undefined || !matchesPick(eventInfo.keywordCardId, effect.cardPick, undefined, inst.cardId, state, pid))) {
                continue
            }
            if (effect.rensaColor !== undefined && eventInfo?.rensaColor !== effect.rensaColor) continue
            if (effect.rensaDrew && eventInfo?.rensaDrew !== true) continue
            if (effect.myUnitPartnerIsSelf && !(eventInfo?.myUnitPartners ?? []).includes(inst.instanceId)) continue
            if (effect.myUnitPartnerFilter !== undefined) {
                const pick = effect.myUnitPartnerFilter
                if (!(eventInfo?.myUnitPartners ?? []).some((id) => { const p = findInstanceAnywhere(state, id); return p != null && matchesPick(p.cardId, pick) })) continue
            }
            // 破壊/消滅したスピリットのコストで絞る（BS05天使クレイオ：コスト2）。
            // 道化師クランの付与コストも見るため、eventInfo.costsのいずれかが条件を満たせばよい
            if (
                effect.costFilter !== undefined &&
                !(eventInfo?.costs ?? []).some((c) => matchesCostFilter(c, effect.costFilter))
            ) {
                continue
            }
            // 「一度に◯枚以上破棄したとき」（アリゲイド）：eventCount が閾値以上のときのみ
            if (effect.minEventCount !== undefined && (eventCount ?? 0) < effect.minEventCount) continue
            // 「◯枚以下しか破棄されなかったとき」（BS24-095）：eventCount が閾値以下のときのみ
            if (effect.maxEventCount !== undefined && (eventCount ?? 0) > effect.maxEventCount) continue
            // 「自分のUトリガーのヒット効果の破棄」（BS24-095）：【粉砕】など通常の破棄では発火しない
            if (effect.byOwnUTriggerHitOnly && eventInfo?.byUTriggerHit !== true) continue
            // 相手のマジック使用（氷の女神フリッグ）：コスト／タイミングの一致で絞る
            if (effect.magicCostEquals !== undefined && eventInfo?.magicCost !== effect.magicCostEquals) continue
            if (effect.magicTiming !== undefined && eventInfo?.magicTiming !== effect.magicTiming) continue
            // 「アタックステップを終了する」効果を持つマジックか（BS25-011。効果の中身まで見るので magicCostEquals 等の別軸）
            if (effect.magicHasEndAttackStep && !(eventInfo?.magicCardId !== undefined && cardHasEndAttackStep(eventInfo.magicCardId, eventInfo.magicTiming))) continue
            // 「このスピリットが疲労したとき」（スクルディア）：イベント対象が発生源自身のときだけ
            // eventTargetIsSelf：「このスピリットが」＝inst自身が対象のとき。inst が合体中のブレイヴ自身なら
            // 「このスピリット」はホスト（合体スピリット。1体として振る舞う）を指す（selfMode:"source"と同じ考え方。
            // BS14-068ストラスト【合体時】：「このスピリットが疲労したとき」＝ホストが疲労したとき）
            if (effect.eventTargetIsSelf) {
                const selfTarget = selfHostOf(player, inst)
                if (selfOverride?.inst.instanceId !== selfTarget.instanceId) continue
            }
            // ownTensho は主体（犠牲になったスピリット）が場に居ないので、subjectFilter でなく eventInfo.names で見る
            if (effect.nameIncludes !== undefined) {
                if (!effect.nameIncludes.some((n) => eventInfo?.names?.some((name) => name.includes(n)))) continue
            }
            // targetInstanceId のスピリットのLvがイベント対象と同じときだけ
            // （BS05ペンタン帝国Lv2：同じLvの相手のスピリットにブロックされたとき）
            if (effect.targetSameLevelAsSelf) {
                const target = targetInstanceId ? findInstanceAnywhere(state, targetInstanceId) : null
                if (!target || !selfOverride) continue
                if (currentLevel(target).level !== currentLevel(selfOverride.inst).level) continue
            }
            // ownTensho 限定（主体が場に居ないので eventInfo.families）
            if (effect.familyFilter !== undefined) {
                const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wanted.some((f) => eventInfo?.families?.includes(f))) continue
            }
            // 【不死】の効果で召喚されたときのみ（BS09-013ミミズクロ）。通常の召喚では発火しない
            if (effect.fushiSummonOnly && eventInfo?.byFushi !== true) continue
            if (effect.firstSummonOfTurn && eventInfo?.firstSummonOfTurn !== true) continue
            if (effect.sokuSummonOnly && eventInfo?.bySoku !== true) continue
            if (effect.subjectNotInBattle && (selfOverride === undefined || isAttacking(state, selfOverride.inst.instanceId) || battleBlockerIds(state.battle).includes(selfOverride.inst.instanceId))) continue
            // subjectBlockingSelf（SD29-X01-3）：主体が、発生源自身がアタッカーの今のバトルのブロッカーであるときだけ。
            // 合体中のブレイヴが発生源ならアタッカーはホスト。ブロック後のフラッシュでブロッカーが消滅しても当たる（Q16752）
            if (effect.subjectBlockingSelf) {
                const selfAttacker = selfHostOf(player, inst)
                if (
                    selfOverride === undefined ||
                    state.battle?.attackerInstanceId !== selfAttacker.instanceId ||
                    !battleBlockerIds(state.battle).includes(selfOverride.inst.instanceId)
                ) {
                    continue
                }
            }
            if (effect.keishoSummonOnly && eventInfo?.byKeisho !== true) continue
            // 召喚の由来で絞る（【招雷】で召喚されたときのみ＝BS25-X02-2。【フレンド】【増食】で召喚したとき＝#1567）
            if (effect.summonedBy !== undefined && eventInfo?.summonedBy !== effect.summonedBy) continue
            // その解決で召喚したときのみ（BS36-X05「【増食】でスピリットを召喚したとき」。#1567）
            if (effect.summonedOnly && eventInfo?.keywordSummoned !== true) continue
            // その解決で相手のライフが減らなかったときのみ（BS37-X01「自分の【砲撃】で相手のライフが減らなかったとき」）
            if (effect.lifeNotReduced && eventInfo?.keywordLifeReduced === true) continue
            if (effect.byOpponentVanishOnly && eventInfo?.vanishedByOpponent !== true) continue
            if (effect.byKagemushaEffect && eventInfo?.byKagemushaEffect !== true) continue
            if (effect.fromHandOnly && eventInfo?.fromHand !== true) continue
            if (effect.summonedFrom !== undefined && eventInfo?.summonedFrom !== effect.summonedFrom) continue
            // 「コストを支払って」使用されたときのみ（BS11-X05 魔導双神ジェミナイズLv2-3）。
            // このカード自身の無償使用（paidCost:false）からは連鎖しない
            if (effect.paidCostOnly && eventInfo?.paidCost !== true) continue
            if (effect.freeSummonOnly && eventInfo?.paidCost !== false) continue
            if (effect.byEffectOnly && (event === "anySpiritRefreshed" ? eventInfo?.refreshSourceType === undefined : eventInfo?.byEffect !== true)) continue
            if (effect.hitCardPick && !eventInfo?.uTriggerHitCardIds?.some((id) => matchesPick(id, effect.hitCardPick!))) continue
            if (effect.placedPick && !(eventInfo?.uTriggerPlacedCardIds ?? eventInfo?.oraclePlacedCardIds ?? eventInfo?.trashPlacedCardIds)?.some((id) => matchesPick(id, effect.placedPick!, undefined, undefined, state, pid))) continue
            if (effect.changePick && !(eventInfo?.changeCardId && matchesPick(eventInfo.changeCardId, effect.changePick))) continue
            if (effect.magicPick && !(eventInfo?.magicCardId && matchesPick(eventInfo.magicCardId, effect.magicPick))) continue
            if (effect.placedMagicPick && !(eventInfo?.placedMagicCardId && matchesPick(eventInfo.placedMagicCardId, effect.placedMagicPick))) continue
            // 「ターンに2回しか使えない」：実際に無償使用した回数（confirmで断った・候補が無かった場合は含まない）で絞る
            if (effect.magicFreeUseMaxPerTurn !== undefined) {
                const usedSoFar = inst.magicFreeUseTurn === state.turn ? (inst.magicFreeUseCount ?? 0) : 0
                if (usedSoFar >= effect.magicFreeUseMaxPerTurn) continue
            }
            if (
                effect.condition !== undefined &&
                !fieldEventConditionMet(state, pid, inst, effect.condition, {
                    burstColors: eventInfo?.burstColors,
                    burstActivatedVia: eventInfo?.burstActivatedVia,
                    burstActivatedByType: eventInfo?.burstActivatedByType,
                    burstCost: eventInfo?.burstCost,
                    lifeReduced: eventInfo?.lifeReduced,
                    whileCombined: effect.whileCombined,
                })
            ) continue
            // repeatPerN（F18。BS39-044「破棄されたカード3枚につき」）：商（切り捨て）回ぶん繰り返す。0回なら発火しない
            // repeatPerCount（バラン・バラン「置かれるたび」）：実カウント数ぶんアクションを繰り返す。
            // countMode:"cores"（希望の大灯台Lv1）指定時は、影響を受けたスピリット数(eventCount)ではなく
            // 取り除かれたコア数(eventInfo.coresRemoved)を繰り返し回数にする（省略時は従来どおりeventCount）
            let repeatTimes = 1
            if (effect.repeatPerN !== undefined) {
                if (!Number.isInteger(effect.repeatPerN) || effect.repeatPerN <= 0) {
                    throw new Error(`fieldEvent repeatPerN は正の整数である必要があります: ${effect.id} (${effect.repeatPerN})`)
                }
                repeatTimes = Math.floor((eventCount ?? 0) / effect.repeatPerN)
                if (repeatTimes <= 0) continue
            } else if (effect.repeatPerCount) {
                repeatTimes =
                    lostMatchedCount !== undefined
                        ? lostMatchedCount
                        : effect.countMode === "cores" && eventInfo?.coresRemoved !== undefined
                          ? eventInfo.coresRemoved
                          : effect.countMode === "funsaiSpirits"
                            ? (state.lastFunsai?.spirits ?? 0)
                            : eventCount
                              ? eventCount
                              : 1
            }
            // 同時破壊グループ：2体以上が同時に破壊されても、他カードの「破壊されたとき」は
            // グループにつき1回だけ（perDestroyed 指定は対象外。公式Q&A Q22359。fix/destroyed-trigger-once）。
            // 当てはまる破壊誘発元ごとに項目を作り、解決する時点で消費する（使用済みなら空振り）。先頭の破壊誘発元が
            // 「残る」で待機でなくなっても、次の破壊誘発元の項目が発揮する。断った／不発なら revertDestroyGroupUsage で戻す
            // 消滅の待機はグループが出来る前（コアが0になった時点）に入るので waiting.event は個体ごとのid。
            // 同時消滅の単位は derivedSettle が作るグループ（CONFIRMED_RULES 26行）なので、メンバーはグループのidで鍵を立てる。
            // 破壊の主体は待機に入るとき既にグループが立っているので waiting.event がグループidだが、
            // 消滅の主体は個体idのままなので、破壊イベント（own/opponentSpiritDestroyed）でもメンバーはグループidで鍵を立てる。
            // こうしないと、同時消滅2体が opponentSpiritDestroyed を2回発火させてしまう（013-1）。
            const onceEventOf =
                state.destroyGroup !== undefined && state.destroyGroup.memberIds.includes(selfOverride?.inst.instanceId ?? "")
                    ? state.destroyGroup.id
                    : selfOverride?.inst.waiting?.event ?? ""
            const groupOnce =
                (event === "ownSpiritDestroyed" || event === "opponentSpiritDestroyed" || event === "opponentSpiritVanished" || event === "anySpiritVanished" || event === "opponentSpiritLeftField") && state.destroyGroup && effect.perDestroyed !== true
                    ? `${onceEventOf}|${inst.instanceId}:${effect.id}` // 出来事ごとに1回（効果の出口で別の出来事が1本の列に並ぶ）
                    : ((event === "ownSpiritDestroyed" && eventInfo?.returnedByOpponent === true) || event === "opponentSpiritLeftField") && eventInfo?.returnEvent !== undefined && effect.perDestroyed !== true
                      ? `returnLeave:${eventInfo.returnEvent}|${inst.instanceId}:${effect.id}`
                      : undefined
            // 「この効果は重複しない」：同じ持ち主の同名の発生源の同じ効果idが、この出来事で既に候補に入っていたら出さない
            if (effect.uniqueByName) {
                const key = `${pid}:${card.name}:${effect.id}`
                if (noStackSeen.has(key)) continue
                noStackSeen.add(key)
            }
            // 発揮しなかったときは解決後に巻き戻す（triggered と同型。2026-09-16）
            // 同時破壊の列の項目（groupOnce）は、発揮する時点で「ターンに1回」を記録する（下の claimsAtResolve）。集める時点で記録すると、
            // 先頭の破壊誘発元が「残る」で待機でなくなったとき、ほかのスピリットが破壊されても発揮できない（2026-11-15 ユーザー確認）
            const claimed = effect.oncePerTurn === true && effect.onceScope !== "name" && groupOnce === undefined && eventInfo?.claimOnceAtResolve !== true && lateLevel !== true && !((event === "opponentSpiritLeftField" || (event === "ownSpiritDestroyed" && eventInfo?.returnedByOpponent === true && eventInfo.returnStayQueued === true)) && eventInfo?.returnEvent !== undefined)
            if (claimed) markOnceUsed(state, pid, inst, effect, "triggeredUsedTurn")
            if (effect.maxPerTurn !== undefined && lateLevel !== true) markUsedOnceThisTurn(state, inst, effect.id)
            if (lateLevel !== true) noteCoverage(effect, "fieldEvent")
            const costBound = bindEventTargetCostPick(effect.action, eventInfo?.costs?.[0] ?? 0)
            const actionAfterCost = costBound ?? effect.action
            const subjectTeams = selfOverride !== undefined ? instTeams(state, selfOverride.pid, selfOverride.inst) : []
            const teamBound = bindEventSubjectTeamPick(actionAfterCost, subjectTeams)
            const actionAfterTeam = teamBound ?? actionAfterCost
            const subjectFamilies = eventInfo?.families ?? (selfOverride !== undefined ? instFamilies(selfOverride.inst) : [])
            const familyBound = bindEventSubjectFamilyPick(actionAfterTeam, subjectFamilies)
            const actionAfterFamily = familyBound ?? actionAfterTeam
            const subjectColors = selfOverride !== undefined ? instColors(selfOverride.inst) : []
            const colorBound = bindEventSubjectColorFilter(actionAfterFamily, subjectColors)
            const boundEffect = colorBound !== undefined || familyBound !== undefined || teamBound !== undefined || costBound !== undefined ? { ...effect, action: colorBound ?? actionAfterFamily } : effect
            firing.push({ inst, effect: bindEntry(bindCauseMagic(boundEffect, selfOverride?.inst), inst), repeatTimes, ...(groupOnce !== undefined ? { groupOnce } : {}), ...(lateLevel === true ? { lateLevel } : {}), ...(claimed ? { claimed } : {}) })
        }
    }

    // 集めたものを順に解決する。`remaining` は「この誘発の残り回数」（repeatPerCount のぶん）
    const queue: { inst: CardInstance; effect: Extract<EffectDef, { kind: "fieldEvent" }>; groupOnce?: string; lateLevel?: true; claimed?: true }[] = []
    for (const e of firing) for (let i = 0; i < e.repeatTimes; i++) queue.push({ inst: e.inst, effect: e.effect, ...(e.groupOnce !== undefined ? { groupOnce: e.groupOnce } : {}), ...(e.lateLevel === true ? { lateLevel: e.lateLevel } : {}), ...(e.claimed === true ? { claimed: e.claimed } : {}) })

    // 1件ぶんの解決に必要な文脈（再開スタックへ積むときも同じ組み合わせを使う）
    const contextOf = (inst: CardInstance, effect: Extract<EffectDef, { kind: "fieldEvent" }>) => {
        // selfMode:"source" 指定時は、イベント対象ではなく発生源自身を self にする
        // （BS04鎧装獣ヘイズ・ルーン：相手のコスト1以下がアタックしたとき「このスピリットは回復する」）
        // ignoreEventTarget：イベント対象を効果の対象にしない（SD01-029 蠢く地下墓地Lv2）
        // byOpponentSpiritEffectOnly：対象をイベント対象ではなく「その効果を発揮したスピリット」にする
        // （eventInfo.sourceInstanceId。BS10-012アントイーター/BS10-014闇騎士マリス）
        // opponentDeckMilled では合体中ブレイヴの効果でも発生源は合体スピリット（ホスト）として扱う（BS31-X06 など）
        const resolvedEventSourceId = (() => {
            const id = eventInfo?.sourceInstanceId
            if (id === undefined || event !== "opponentDeckMilled") return id
            const combinedBrave = player.field.combinedBraves.find((b) => b.instanceId === id)
            return combinedBrave ? (hostsOf(player, combinedBrave)[0]?.instanceId ?? id) : id
        })()
        const actionTargetId = effect.byOpponentSpiritEffectOnly || effect.summonedSpiritAsTarget || effect.eventSourceAsTarget
            ? resolvedEventSourceId
            : effect.leaveCause === "battler"
              ? causeBattlerId(selfOverride?.inst)
              : effect.attackerAsTarget
                ? selfOverride?.inst.instanceId
                : effect.ignoreEventTarget
                  ? undefined
                  : targetInstanceId
        // inst が合体中のブレイヴ自身のときは、self はホスト（＝合体スピリット。1体として振る舞う）にする
        // （BS10鎧馬アルファズル・BS12-053オオヅツナナフシ：refresh{target:"self"} はホストの isRested を操作する必要がある）
        const src = selfHostOf(player, inst)
        if (effect.selfMode === "source") {
            // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
            return { actionPid: pid, actionSelf: src, actionTargetId, srcColors: undefined, srcType: undefined, srcCardId: inst.cardId, srcInstanceId: inst.instanceId }
        }
        if (selfOverride) {
            // self はイベント対象（召喚されたスピリット等。filter の self 相対BPが参照する）だが、
            // **効果の発生源はこのエントリを持つカード（inst）**。装甲・マジック効果耐性の判定に使う
            // 色と種別は発生源のものを明示的に渡す（渡さないと self から導出され、
            // 「召喚されたスピリットの色で装甲を判定する」誤りになる。BS04七龍帝の玉座／鋼葉の樹林）
            // 「そのスピリットを破壊する／疲労させる」は発生源の持ち主の効果（2026-09-30 ユーザー確認）。
            // イベント対象が相手側でも実行者は発生源の持ち主にする（装甲などの耐性と「相手の効果で〜」の判定に効く）。
            // 「相手の〜とき」（event 名が opponent で始まる）は発生源の持ち主の効果なので、アクション全般の実行者も発生源の持ち主。
            // イベント対象の持ち主（相手）のまま解決すると、効果の「相手」「自分」が逆になる（BS19-079・BS29-X08・BS29-067 で1つずつ
            // 例外を足し、「BP0になったとき」が漏れて BS28-044・BS33-CP02 が動かなかった。2026-12-23）。
            // cardPlacedUnderOpponent（置かれた先の相手のフィールドで発火）も同じ。
            // 他のイベント（アタック誘発のコア除去など）は従来どおりイベント対象の持ち主が実行者
            const opponentEvent = event.startsWith("opponent") || event === "cardPlacedUnderOpponent"
            const actsOnEventSubject = (effect.action.type === "destroy" && effect.action.target === "self") || (effect.action.type === "exhaust" && effect.action.target === "self")
            const colorTypeSource = src !== inst && player.field.grandwalkers.some((g) => g.instanceId === src.instanceId) ? src : inst
            return {
                actionPid: actsOnEventSubject || (opponentEvent && selfOverride.pid !== pid) ? pid : selfOverride.pid,
                actionSelf: selfOverride.inst,
                actionTargetId,
                srcColors: instColors(colorTypeSource),
                srcInstanceId: inst.instanceId,
                srcType: getCard(colorTypeSource.cardId).type,
                // self（イベントの主語）と発生源が違うので、発生源のカードも明示的に渡す（名前・召喚時効果の印・「〜の効果で」の記録）
                srcCardId: inst.cardId,
            }
        }
        // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
        return { actionPid: pid, actionSelf: src, actionTargetId, srcColors: undefined, srcType: undefined, srcCardId: inst.cardId, srcInstanceId: inst.instanceId }
    }

    // extraItems（破壊で誘発した効果の列）を同じプールに混ぜる。
    // 混ぜることで「自身の『破壊時』→他カードの誘発→フィールドに残る」の順番を
    // ターンプレイヤーが1つずつ選べるようになる（docs/design/TIMING_CHART.md）
    type PoolItem =
        | { extra?: undefined; inst: CardInstance; effect: Extract<EffectDef, { kind: "fieldEvent" }>; groupOnce?: string; lateLevel?: true; claimed?: true }
        | { extra: FieldEventExtraItem }
    // 手札の「自分のライフが減ったとき召喚できる」は、ownLifeLost の列に同じ項目として並ぶ（2026-12-23 ユーザー確認）。
    // 手札の「相手の『このスピリットの煌臨時』効果が発揮したとき召喚できる」（BS45-040-1・Q7356）は、
    // S3（opponentSummonEffectResolved の fromKourin:true）と同じ時点の列に並ぶ
    const extras =
        event === "ownLifeLost"
            ? [...(extraItems ?? []), ...lifeReducedHandItems(state, pid, eventInfo?.lifeLossCause), ...ownLifeLostByOpponentHandMagicItems(state, pid, eventInfo?.lifeLossCause), ...ownLifeLostByOpponentHadouItems(state, pid, eventInfo?.lifeLossCause), ...(eventInfo?.soulCoreToReserve === true ? ownSoulCoreToReserveHandItems(state, pid) : []), ...attackLifeLostHandItems(state, pid, eventInfo?.lifeLossCause)]
            : event === "opponentSummonEffectResolved" && eventInfo?.fromKourin === true && eventInfo?.summonSourceType === "spirit"
              ? [...(extraItems ?? []), ...opponentKourinEffectResolvedHandItems(state, pid)]
              : event === "opponentSummonEffectResolved"
                ? [...(extraItems ?? []), ...opponentSummonEffectResolvedHadouItems(state, pid, eventInfo)]
                : event === "anyChangeResolved"
                ? [...(extraItems ?? []), ...anyChangeResolvedHandItems(state, pid)]
                : event === "ownBurstDiscardedByOpponent"
                  ? [...(extraItems ?? []), ...ownBurstDiscardedHandItems(state, pid, eventInfo?.discardedCardIds ?? [])]
                  : event === "ownCountIncreased" ? [...(extraItems ?? []), ...countIncreasedHandItems(state, pid, eventInfo?.countAfter ?? 0)]
                  : event === "opponentLifeLost" ? [...(extraItems ?? []), ...opponentLifeLostHandItems(state, pid), ...attackLifeLostHandItems(state, pid, eventInfo?.lifeLossCause)]
                  : event === "opponentHandAdded" ? [...(extraItems ?? []), ...opponentHandAddedHandItems(state, pid, eventInfo)] : (extraItems ?? [])
    // 「ゲーム中に1回」（oncePerGameByName）の枠は、解決に入れるこの入口1か所で取る。
    // 使用済みの同名は入れない（同名2体が同時に集まっても2体目は入らない）。
    // 不発・発動確認の断り・後で飛ばされても戻さない（triggered の entryFrame が
    // フレームを作る時点で記録するのと同じ扱い。SD36-X02）
    const pool: PoolItem[] = (eventInfo?.suppressFieldTriggers === true
        ? []
        : [
              ...extras.filter((e) => e.first === true).map((extra) => ({ extra })),
              ...queue,
              ...extras.filter((e) => e.first !== true).map((extra) => ({ extra })),
          ]
    ).filter((e: PoolItem) => {
        if (e.extra !== undefined || e.effect.oncePerGameByName !== true) return true
        const name = getCard(e.inst.cardId).name
        const names = state.players[pid].usedOncePerGameNames ?? []
        if (names.includes(name)) return false
        state.players[pid].usedOncePerGameNames = [...names, name]
        return true
    })

    // 「〜が破壊されたとき」は、同じ列の「フィールドに残る」が先に解決して破壊が無かったことになれば発揮しない
    // （RESUME_STACK.md §7 ①。破壊されたカード自身の『破壊時』と同じガード）。消滅待機から始まる発火は vanishEvent 側で見る
    const destroyGuard =
        (event === "ownSpiritDestroyed" || event === "opponentSpiritDestroyed" || event === "opponentSpiritLeftField") && selfOverride !== undefined && isDestroyWaiting(selfOverride.inst)
            ? selfOverride.inst.instanceId
            : eventInfo?.pendingDestructionOf
    // 「疲労したとき」は、解決する時点で主語のスピリットが疲労状態でなくなっていれば発揮しない（同じ列で先に回復を解決したとき。
    // 公式Q230「参照先がその状態でなくなったら『〜したとき』効果は発揮されない」。2026-11-14 ユーザー確認。#537）
    // 『回復したとき』も対称に、回復状態でなくなっていれば発揮しない（2026-11-15 ユーザー裁定。#567）
    const restGuard: { instanceId: string; rested: boolean } | undefined =
        selfOverride === undefined ? undefined
        : event === "anySpiritExhausted" || event === "ownSpiritExhausted" || event === "opponentSpiritExhaustedByOwnSpiritEffect" ? { instanceId: selfOverride.inst.instanceId, rested: true }
        : event === "ownSpiritRefreshed" || event === "anySpiritRefreshed" ? { instanceId: selfOverride.inst.instanceId, rested: false }
        : undefined
    // 「手札に戻るとき／戻ったとき」は、解決する時点で主語のスピリットが戻す待機でなくなっていれば発揮しない
    // （同じ列で先に解決した効果に破壊されて、待機が変わった。PENDING_STATE §3 P6・C4）
    const returnGuard =
        (event === "ownSpiritReturnedToHand" || event === "ownSpiritReturned" || event === "anySpiritReturnedToHand" || event === "opponentSpiritLeftField" || (event === "ownSpiritDestroyed" && eventInfo?.returnedByOpponent === true)) && selfOverride !== undefined && isReturnWaiting(selfOverride.inst)
            ? selfOverride.inst.instanceId
            : undefined
    // 戻し経路の「相手のスピリット/アルティメットがフィールドを離れるとき」（F3435-32）は、同時に戻る
    // グループにつき1回。破壊の列と違って destroyGroup が無いので、消費は解決時点の claim（onceClaim の
    // 合成キー）で数える。先頭の主体が「残る」で戻し待機でなくなれば、その項目は returnGuard で空振りし、
    // 次の主体の項目が発揮する（集める時点で1件に束ねると、この形が壊れる）
    const returnLeaveClaim = (event === "opponentSpiritLeftField" || (event === "ownSpiritDestroyed" && eventInfo?.returnedByOpponent === true && eventInfo.returnStayQueued === true)) && eventInfo?.returnEvent !== undefined
    const related = isLeaveRelatedTrigger(event)
    const groupOnceOf = (e: PoolItem): string | undefined => (e.extra !== undefined ? e.extra.groupOnce : e.groupOnce)
    // この項目が見ているカード（待機の出来事を引く）。破壊の列の項目は見張り先、fieldEvent は破壊の見張り先か主語
    const subjectOf = (e: PoolItem): CardInstance | undefined =>
        e.extra !== undefined
            ? ((e.extra.requiresPendingDestructionOf ?? e.extra.selfInstanceId) !== null && (e.extra.requiresPendingDestructionOf ?? e.extra.selfInstanceId) !== undefined
                  ? findInstanceAnywhere(state, (e.extra.requiresPendingDestructionOf ?? e.extra.selfInstanceId)!) ?? undefined
                  : undefined)
            : destroyGuard !== undefined
              ? findInstanceAnywhere(state, destroyGuard) ?? undefined
              : selfOverride?.inst
    // 「ターンに1回」を、集める時点ではなく発揮する時点で記録するか（同名で1回・主体ごとに1回の効果と、同時破壊の列の項目）
    const onceSubjectId = selfOverride?.inst.instanceId ?? (event === "ownLifeLost" && eventInfo?.lifeLossCause?.kind !== "attack" ? eventInfo?.lifeLossCause?.sourceInst?.instanceId : undefined)
    const onceKeyOf = (effect: Extract<EffectDef, { kind: "fieldEvent" }>): string =>
        returnLeaveClaim ? `${effect.id}@returnLeave:${eventInfo!.returnEvent}` : effect.oncePerTurnPerSubject && onceSubjectId !== undefined ? `${effect.id}@${onceSubjectId}` : effect.id
    const claimsAtResolve = (e: Extract<PoolItem, { extra?: undefined }>): boolean =>
        returnLeaveClaim || e.effect.onceScope === "name" || e.effect.oncePerTurnPerSubject === true || (e.effect.oncePerTurn === true && (e.groupOnce !== undefined || eventInfo?.claimOnceAtResolve === true || e.lateLevel === true))
    // 疲労した本人を「その誘発のまとまりの体」として渡す（同時疲労の束は derivedSettle が mergeKey で束ねるとき広げる）
    const bindInfo = (event === "ownSpiritExhausted" || event === "anySpiritExhausted") && selfOverride !== undefined && eventInfo?.eventTargetIds === undefined
        ? { ...eventInfo, eventTargetIds: [selfOverride.inst.instanceId] }
        : eventInfo
    // 支払いの印は出来事の引数に加え、貸与した仮想発生源に写した分も運ぶ（BS31-105-1。
    // 読むのは if の paidWithSoulCore 条件だけ）
    const paidOf = (e: PoolItem): boolean =>
        eventInfo?.paidWithSoulCore === true || (e.extra === undefined && e.inst.lentPaidWithSoulCore === true)
    const handlers: Parameters<typeof resolveInOrder<PoolItem>>[2] = {
        // 集めたあとに場を離れた発生源は発火させない（先に解決した効果で破壊されうる）。
        // 仮想発生源はフィールドに実体が無いので在否を見ない
        skip: (e) =>
            groupOnceUsed(state, groupOnceOf(e)) ||
            (e.extra === undefined && returnLeaveClaim && isOnceUsed(state, pid, e.inst, { id: onceKeyOf(e.effect) }, "triggeredUsedTurn")) ||
            (e.extra !== undefined && e.extra.requiresPendingDestructionOf !== undefined && !isDestroyWaiting(findInstanceAnywhere(state, e.extra.requiresPendingDestructionOf))) ||
            (e.extra !== undefined && e.extra.requiresPendingLeaveOf !== undefined && findInstanceAnywhere(state, e.extra.requiresPendingLeaveOf)?.waiting === undefined) ||
            (e.extra === undefined && !isVirtualSource(e.inst) && !extraSources?.some((x) => x.instanceId === e.inst.instanceId) && !isStillOnField(state, pid, e.inst.instanceId)) ||
            (e.extra === undefined && destroyGuard !== undefined && !(event === "ownNexusDestroyed" && e.effect.alsoOnVanishByOpponent === true) && !(e.effect.alsoOnVanishByOpponent === true ? isTrashWaiting(findInstanceAnywhere(state, destroyGuard)) : isDestroyWaiting(findInstanceAnywhere(state, destroyGuard)))) ||
            (e.extra === undefined && event === "ownNexusDestroyed" && e.effect.alsoOnVanishByOpponent === true && isTrashWaiting(e.inst)) ||
            (e.extra === undefined && restGuard !== undefined && !restStateHolds(state, restGuard)) ||
            (e.extra === undefined && returnGuard !== undefined && !isReturnWaiting(findInstanceAnywhere(state, returnGuard))) ||
            (e.extra === undefined && (event === "opponentSpiritVanished" || event === "anySpiritVanished" || eventInfo?.vanishEvent !== undefined) && !vanishWaitingHolds(state, eventInfo)) ||
            (e.extra === undefined && !levelStillMet(state, { instanceId: e.inst.instanceId, effectId: e.effect.id })) ||
            (e.extra === undefined && e.effect.recheckKillerAtResolve === true && e.effect.killerFilter !== undefined && (eventInfo?.killerInstanceId === undefined || !killerMatchesOnField(state, pid, eventInfo.killerInstanceId, e.effect.killerFilter, e.inst.instanceId))),
        resolve: (e) => withWaitingEvent(state, waitingEventFor(related || e.extra !== undefined, subjectOf(e), state.waitingEvent), () => {
            claimGroupOnce(state, groupOnceOf(e))
            if (e.extra !== undefined) {
                resolveAction(state, e.extra.actorPid, e.extra.selfInstanceId ? findInstanceAnywhere(state, e.extra.selfInstanceId) ?? null : null, e.extra.action)
                return
            }
            const onceKey = onceKeyOf(e.effect)
            if (claimsAtResolve(e) && !claimOnce(state, pid, e.inst, { id: onceKey, ...(e.effect.onceScope ? { onceScope: e.effect.onceScope } : {}) }, "triggeredUsedTurn")) return
            const c = contextOf(e.inst, e.effect)
            // 「〜できる」（optional）は実対戦では発動可否を確認する（triggered/step/battleWonと同じ扱い。
            // interactiveTargets=false（テスト）では従来どおり常に発動する。BS08聖なる柱状彫刻Lv2）
            if (e.effect.optional && state.interactiveTargets) {
                emitEffectNoticeFor(state, c.actionPid, e.inst, e.effect)
                state.resumeEffectDefId = e.effect.id
                requestActivationConfirm(
                    state,
                    c.actionPid,
                    activationPrompt(e.inst),
                    bindEventAction(e.effect, bindInfo, event === "anyHandAdded" ? eventInfo?.gainerPid : undefined, state, c.actionPid, eventCount),
                    c.actionSelf,
                    // oncePerTurn／oncePerTurnPerSubject／同時破壊グループの仮消費どれも、断ったときにここで戻す
                    // （revertDestroyGroupUsageは対象キーが無ければ何もしないので常に渡してよい）
                    { instanceId: e.inst.instanceId, effectId: onceKey },
                    // 発生源のカードはエントリの持ち主（合体中のブレイヴならブレイヴ。actionSelf はホスト。#1099）
                    { targetInstanceId: c.actionTargetId, sourceColors: c.srcColors, sourceType: c.srcType, sourceCardId: e.inst.cardId, sourceInstanceId: c.srcInstanceId, ...(paidOf(e) ? { paidWithSoulCore: true as const } : {}) },
                )
            } else {
                delete state.effectFizzled
                // 中の pay が確認で止まったとき、断った／不発で消費を戻せるよう渡す（triggered と同じ）
                const action = markPays(bindEventAction(e.effect, bindInfo, event === "anyHandAdded" ? eventInfo?.gainerPid : undefined, state, c.actionPid, eventCount), { onceRevert: { instanceId: e.inst.instanceId, effectId: onceKey } })
                emitEffectNoticeFor(state, c.actionPid, e.inst, e.effect)
                state.resumeEffectDefId = e.effect.id
                const skillHost = selfHostOf(state.players[pid], e.inst)
                const skillUsedVia = isGrandwalkerSkillEntry(state.players[pid], skillHost, e.inst, e.effect.id) ? "grandwalkerSkill" : undefined
                state.resumeEffectDefId = e.effect.id
                resolveAction(state, c.actionPid, c.actionSelf, action, c.actionTargetId, c.srcColors, c.srcType, undefined, undefined, c.srcCardId, undefined, undefined, c.srcInstanceId, skillUsedVia, paidOf(e) ? true : undefined)
                // コストを払えないなどで何も起きなかったら、「ターンに1回」／同時破壊グループの消費を戻す（2026-09-16／fix/destroyed-trigger-once）
                if (state.effectFizzled) {
                    if (e.effect.oncePerTurn || e.effect.oncePerTurnPerSubject || returnLeaveClaim) revertOncePerTurn(state, e.inst, onceKey)
                    if (e.effect.maxPerTurn !== undefined) {
                        const rec = e.inst.triggeredUsedCount?.[e.effect.id]
                        if (rec !== undefined && rec.turn === state.turn && rec.count > 0) rec.count -= 1
                    }
                    revertDestroyGroupUsage(state, e.inst.instanceId, e.effect.id)
                }
                delete state.effectFizzled
            }
        }),
        frame: (e) => {
            if (e.extra !== undefined) {
                return {
                    kind: "action" as const,
                    selfInstanceId: e.extra.selfInstanceId,
                    action: e.extra.action,
                    actorPid: e.extra.actorPid,
                    ...frameWaitingEvent(true, subjectOf(e)),
                    ...(e.extra.groupOnce !== undefined ? { groupOnce: e.extra.groupOnce } : {}),
                    ...(e.extra.requiresPendingDestructionOf !== undefined
                        ? { requiresPendingDestructionOf: e.extra.requiresPendingDestructionOf }
                        : {}),
                    ...(e.extra.requiresPendingLeaveOf !== undefined ? { requiresPendingLeaveOf: e.extra.requiresPendingLeaveOf } : {}),
                }
            }
            const c = contextOf(e.inst, e.effect)
            const onceKey = onceKeyOf(e.effect)
            return {
                kind: "action" as const,
                selfInstanceId: c.actionSelf.instanceId,
                ...frameWaitingEvent(related, subjectOf(e)),
                action: claimsAtResolve(e) ? markPays(bindEventAction(e.effect, bindInfo, event === "anyHandAdded" ? eventInfo?.gainerPid : undefined, state, c.actionPid, eventCount), { onceRevert: { instanceId: e.inst.instanceId, effectId: onceKey } }) : bindEventAction(e.effect, bindInfo, event === "anyHandAdded" ? eventInfo?.gainerPid : undefined, state, c.actionPid, eventCount),
                actorPid: c.actionPid,
                levelRecheck: { instanceId: e.inst.instanceId, effectId: e.effect.id, ...(e.lateLevel === true ? { lateLevel: true as const } : {}) },
                ...(e.effect.recheckKillerAtResolve === true && e.effect.killerFilter !== undefined && eventInfo?.killerInstanceId !== undefined ? { killerRecheck: { pid, killerInstanceId: eventInfo.killerInstanceId, filter: e.effect.killerFilter, sourceInstanceId: e.inst.instanceId } } : {}),
                ...(claimsAtResolve(e) ? { onceClaim: { instanceId: e.inst.instanceId, effectId: e.effect.id, ...(onceKey !== e.effect.id ? { key: onceKey } : {}) } } : {}),
                ...(destroyGuard !== undefined && !(event === "ownNexusDestroyed" && e.effect.alsoOnVanishByOpponent === true) ? { requiresPendingDestructionOf: destroyGuard } : {}),
                ...(e.groupOnce !== undefined ? { groupOnce: e.groupOnce } : {}),
                ...(restGuard !== undefined ? { requiresRestStateOf: restGuard } : {}),
                ...(returnGuard !== undefined ? { requiresReturnWaitingOf: returnGuard } : {}),
                ...(eventInfo?.vanishEvent !== undefined && skipVanishGuard !== true ? { requiresVanishWaitingOf: eventInfo.vanishEvent } : {}),
                ...(c.actionTargetId !== undefined ? { targetInstanceId: c.actionTargetId } : {}),
                ...(c.srcColors !== undefined ? { sourceColors: c.srcColors } : {}),
                ...(c.srcInstanceId !== undefined ? { sourceInstanceId: c.srcInstanceId } : {}),
                ...(c.srcType !== undefined ? { sourceType: c.srcType } : {}),
                // 確認・対象選択の発生源カードはエントリの持ち主（合体中のブレイヴならブレイヴ。#1099）
                sourceCardId: e.inst.cardId,
                effectDefId: e.effect.id, // 列の後ろで解決しても、画面がどの効果かを出せるようにする
                ...confirmPromptIfOptional(state, e.inst, e.effect.optional),
                ...(isGrandwalkerSkillEntry(state.players[pid], selfHostOf(state.players[pid], e.inst), e.inst, e.effect.id) ? { usedVia: "grandwalkerSkill" } : {}),
                ...(paidOf(e) ? { paidWithSoulCore: true as const } : {}),
            }
        },
        // 同時発揮の解決順はターンプレイヤーが決める（TIMING_CHART.md §0-3）
        askOrder: {
            pid: state.turnPlayer,
            label: (e) => (e.extra !== undefined ? e.extra.label : `${state.players[pid].name}の${getCard(e.inst.cardId).name}`),
            // ⚠️ **持ち主込みのカード単位**で見る。相手の同名ネクサスと混ざらないように pid を入れる
            // （step 版と同じ形。2026-09-08 に効果エントリ単位＋pid無しから直した）
            key: (e) => (e.extra !== undefined ? e.extra.key : `${pid}:${e.inst.cardId}`),
        },
    }
    // 【自分のライフ減少後】は原因を問わず減少1回につき1回、ownLifeLost の側で聞く。
    // バトルの経路も効果の経路（lifeCrush）も、ownLifeDamaged は skipBurst で呼ぶ
    // （同じ減少で2回聞かないため。断ると宣言済みの重複防止が効かないので、2回目は出てしまう。
    // #887 指摘）。ownLifeDamaged の誘発はそれでも出口まで遅らせる（下の holdFor は
    // skipBurst とは無関係に HELD_EVENTS＋効果の中で決める）
    const mergedBurstEffectDeniedFor = (): PlayerId | "both" | undefined => {
        const a = eventInfo?.burstEffectDeniedFor
        const b = state.currentEffectSource?.denyBurstEffect
        if (a === undefined) return b
        if (b === undefined || a === b) return a
        return "both"
    }
    const burstCheck = (): EventBurstCheck => {
        const deniedFor = mergedBurstEffectDeniedFor()
        const withDenied = (base: EventBurstCheck["info"]): EventBurstCheck["info"] =>
            deniedFor !== undefined ? { ...base, burstEffectDeniedFor: deniedFor } : base
        if (event === "ownLifeLost") {
            const info = withDenied(eventInfo)
            return { pid, event: "ownLifeDamaged", ...(info !== undefined ? { info } : {}) }
        }
        const info = withDenied(
            event === "opponentHandAdded"
                ? { ...eventInfo, ...(eventCount !== undefined ? { count: eventCount } : {}), byOpponentEffect: eventInfo?.byOpponentEffect ?? (state.currentEffectSource !== undefined && state.currentEffectSource.pid !== pid) }
                : eventInfo,
        )
        return {
            pid,
            event,
            ...(selfOverride ? { subject: { pid: selfOverride.pid, cardId: selfOverride.inst.cardId } } : {}),
            ...(eventColors !== undefined ? { colors: eventColors } : {}),
            ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
            ...(info !== undefined ? { info } : {}),
        }
    }
    // 効果の中の出来事は、出来事の時点で誘発を集め、効果の出口でまとめて解決する（derivedSettle.ts）。
    // skipBurst は末尾のバースト判定だけを飛ばす印で、遅らせるかどうかとは無関係にする
    // （#887 指摘：lifeCrush の ownLifeDamaged はバーストを聞かずに遅らせる必要がある。
    // 兼ねていた2役を分ける。skipBurst 付きの呼び出しで collect が無いものは lifeCrush の
    // ownLifeDamaged だけで、removal.ts の2か所は collect 付きなのでこの変更の影響を受けない）
    const holdFor = collect === undefined ? (event === "ownNexusDestroyed" && eventInfo?.vanished === true ? heldEffectId(state) : derivedHoldId(state, event)) : undefined
    const sink = collect ?? (holdFor !== undefined ? [] : undefined)
    if (sink !== undefined) {
        const ask = handlers.askOrder
        if (ask === undefined) return
        for (const e of pool) {
            sink.push({
                key: ask.key(e),
                firedKey: e.extra !== undefined ? `extra:${e.extra.key}:${e.extra.action.type}` : `${pid}:${e.inst.instanceId}:${e.effect.id}`,
                ...(e.extra !== undefined
                    ? e.extra.selfInstanceId !== null
                        ? { sourceInstanceId: e.extra.selfInstanceId }
                        : {}
                    : { sourceInstanceId: e.inst.instanceId }),
                label: ask.label(e),
                frame: handlers.frame(e),
                ...(e.extra === undefined && e.lateLevel === true ? { lateLevel: true as const } : {}),
                skip: () => handlers.skip?.(e) === true,
                ...(e.extra === undefined && e.claimed === true ? { unclaim: () => revertOncePerTurn(state, e.inst, e.effect.id) } : {}),
                run: () => handlers.resolve(e),
                // 疲労の出来事（Q22561）：1回の効果の解決で同じ効果エントリが2体ぶん積まれても、
                // 束の中では1項目にまとめる（oncePerSimultaneousExhaust の効果だけ）
                ...((event === "ownSpiritExhausted" || event === "anySpiritExhausted") && e.extra === undefined && e.effect.oncePerSimultaneousExhaust === true
                    ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}`, ...(bindInfo?.eventTargetIds !== undefined ? { subjectIds: bindInfo.eventTargetIds } : {}) }
                    : {}),
                // 1つの効果で創界神ネクサスを2つ以上回復させても1回（BS50-045-3）
                ...(event === "ownGrandwalkerRefreshed" && e.extra === undefined ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}` } : {}),
                // 同時に離れた分は1回
                ...(event === "opponentSpiritLeftByOwnSpirit" && e.extra === undefined ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}` } : {}),
                // 1回の支払いで2体以上が消滅しても1回（効果の外の支払いは destroyGroup が無い）
                ...(event === "anySpiritVanished" && e.extra === undefined && e.effect.perDestroyed !== true ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}` } : {}),
                // 同上：コスト支払いの消滅で遅らせた「相手の〜がフィールドを離れるとき」も同時消滅で1回
                // （解決する時点で消滅待機は無く、「残る」との順番競合も無いので束ねてよい）
                ...(event === "opponentSpiritLeftField" && e.extra === undefined && skipVanishGuard === true && e.effect.perDestroyed !== true ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}` } : {}),
                // 自分のネクサス／スピリットの同時破壊／消滅（BS32-046-1・BS34-068-1）、および
                // waitingEventSubjects で同時破壊／消滅の体数を1回で数える opponentSpiritDestroyed（CB12-028-e2）：1項目に束ね、subjectIds に個体IDを集める
                // 「1体につき」（perDestroyed）は束ねない（BS36-X02 の同時破壊・同時消滅）
                ...(e.extra === undefined &&
                e.effect.perDestroyed !== true &&
                (((event === "ownNexusDestroyed" || event === "ownSpiritDestroyed") && e.effect.alsoOnVanishByOpponent === true) ||
                    (event === "opponentSpiritDestroyed" && e.effect.alsoOnVanish === true && hasWaitingEventSubjects(e.effect.action)))
                    ? { mergeKey: `${pid}:${e.inst.instanceId}:${e.effect.id}`, ...(bindInfo?.eventTargetIds !== undefined ? { subjectIds: bindInfo.eventTargetIds } : {}) }
                    : {}),
            })
        }
        if (holdFor === undefined) return
        holdDerived(state, holdFor, sink)
    } else {
        resolveInOrder(state, pool, handlers)
    }

    // バースト（docs/design/BURST.md）：effectSources() には入れないため、上のフィールド発生源の
    // 走査とは別に、ここで両プレイヤーのバーストエリアを見る。上の解決で選択待ちが残っている間は割り込まない。
    // skipBurst指定時（破壊待機中のownSpiritDestroyed走査）はここで判定しない（BS16バッチ0：呼び出し元が
    // トラッシュ行き確定後にfireQueuedDestroyBursts経由でfireBurstOnEventを直接呼ぶ）
    if (skipBurst) return
    declareEventBurst(state, burstCheck())
}

// 出来事のバーストを宣言する（適用は applyDeclaredBursts。BURST.md §1.4）。その出来事の場の誘発を解決したあとに呼ぶ。
// 効果の中では誘発が出口まで遅れるので、宣言は出来事の時点になる
export function declareEventBurst(state: GameState, check0: EventBurstCheck): void {
    const { pid, event } = check0
    // W49-14（BS49-091・094）：suppressOpponentBurst(afterPay) の解決中に起きた相手バースト判定は、
    // 後段の支払い確認まで derivedItems に保留する（支払えば取り消し、支払わなければ解放して判定）
    if (
        state.currentEffectSource?.deferOpponentBursts === true &&
        state.currentEffectSource.effectId !== undefined &&
        pid !== state.currentEffectSource.pid
    ) {
        const effectId = state.currentEffectSource.effectId
        const check = eventBurstsFrame(state, [check0]).checks[0]!
        const seq = state.derivedItems?.find((d) => d.effectId === effectId)?.items.length ?? 0
        holdDerived(state, effectId, [{
            key: `deferredBurst:${pid}:${event}:${seq}`,
            label: "バースト",
            frame: { kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "deferredEventBurstInternal", check } },
            run: () => fireEventBursts(state, [check]),
        }])
        return
    }
    // 上の誘発が選択待ちを立てていたら、捨てずに後ろへ回し、誘発を解決し終えてから判定する
    // （#437 F2：以前はここで return してバーストの確認ごと消え、ライフ減少後のバーストが二度と聞かれなかった）
    if (state.pendingChoice) {
        pushResumeFrames(state, [eventBurstsFrame(state, [check0])])
        return
    }
    fireEventBursts(state, [check0])
}

// フィールドイベント誘発「持ち主から見て相手の手札にカードが加えられたとき」：
// 手札を得たプレイヤー(gainerPid)の相手側フィールドから発火する（犬人マードック／英雄の喪失）。
// ドロー・トラッシュ回収・deckReveal・バウンス（ネクサス／スピリット）・reviveOnDestroy の
// toHand など、初期手札配布を除く手札加入箇所すべてから呼ぶ。count省略時/0以下・勝敗確定後は何もしない
// effectPid：手札を増やした効果の持ち主。戻す待機の移動は効果の解決の後に行われ currentEffectSource が無いので、待機に控えた値を渡す
export function notifyHandGained(
    state: GameState,
    gainerPid: PlayerId,
    count: number,
    effectPid?: PlayerId,
    burstForbiddenFor?: PlayerId,
    // 手札を増やした効果の発生源を控えて運ぶ場合（破壊の確定の後に遅れて出す BS33-028-2 やバウンス待機の確定）。
    // sourceTypes／sourceColorFilter／byAnyEffectOnly の判定が currentEffectSource でなくこちらを見る
    cause?: { causePid: PlayerId; causeType?: CardType; causeExtraTypes?: CardType[]; causeColors?: Color[]; causeCardId?: string },
    // F5253-11：このプレイヤーの「手札が増えたとき」フィールド誘発だけを発揮させない（バーストは止めない）
    suppressFieldTriggersFor?: PlayerId,
): void {
    if (count < 1 || state.winner) return
    const resolvedCausePid = cause?.causePid ?? effectPid ?? state.currentEffectSource?.pid
    const resolvedCauseType = cause?.causeType ?? (cause === undefined && effectPid === undefined ? state.currentEffectSource?.type : undefined)
    const resolvedCauseExtraTypes = cause?.causeExtraTypes ?? (cause === undefined && effectPid === undefined ? state.currentEffectSource?.extraSourceTypes : undefined)
    const resolvedCauseCardId = cause?.causeCardId ?? (cause === undefined && effectPid === undefined ? state.currentEffectSource?.cardId : undefined)
    const suppressOppHand = suppressFieldTriggersFor === opponentOf(gainerPid)
    const info =
        effectPid !== undefined || burstForbiddenFor !== undefined || cause !== undefined || resolvedCausePid !== undefined || resolvedCauseCardId !== undefined || suppressOppHand
            ? {
                  ...(resolvedCausePid !== undefined ? { byOpponentEffect: resolvedCausePid === gainerPid } : {}),
                  ...(burstForbiddenFor !== undefined ? { burstForbiddenFor } : {}),
                  ...(resolvedCausePid !== undefined ? { causePid: resolvedCausePid } : {}),
                  ...(resolvedCauseType !== undefined ? { causeType: resolvedCauseType } : {}),
                  ...(resolvedCauseExtraTypes !== undefined ? { causeExtraTypes: resolvedCauseExtraTypes } : {}),
                  ...(resolvedCauseCardId !== undefined ? { causeCardId: resolvedCauseCardId } : {}),
                  ...(cause?.causeColors !== undefined ? { causeColors: cause.causeColors } : {}),
                  ...(suppressOppHand ? { suppressFieldTriggers: true } : {}),
              }
            : undefined
    const handCountAfter = state.players[gainerPid].hand.length
    fireFieldEventTriggers(state, opponentOf(gainerPid), "opponentHandAdded", undefined, undefined, undefined, count, info)
    // N3（BS35-X06-2）：お互いの手札が増えた出来事（ドローステップ含む・増えた後の手札枚数と対象 pid を引数で渡す）
    const anyHandInfo = {
        ...(info ?? {}),
        gainerPid,
        handCountAfter,
    }
    const anyHandItems: CollectedTrigger[] = []
    for (const fieldPid of [state.turnPlayer, opponentOf(state.turnPlayer)] as PlayerId[]) {
        if (state.winner) break
        if (fieldPid === suppressFieldTriggersFor) continue
        fireFieldEventTriggers(state, fieldPid, "anyHandAdded", undefined, undefined, undefined, count, anyHandInfo, undefined, undefined, undefined, true, anyHandItems)
    }
    if (anyHandItems.length > 0 && !state.winner) {
        const holdFor = derivedHoldId(state, "anyHandAdded")
        if (holdFor !== undefined) {
            holdDerived(state, holdFor, anyHandItems)
        } else if (state.pendingChoice) {
            pushResumeFrames(state, anyHandItems.map((i) => i.frame))
        } else {
            resolveInOrder(state, anyHandItems, {
                skip: (i) => i.skip?.() === true,
                resolve: (i) => i.run(),
                frame: (i) => i.frame,
                askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
            })
        }
    }
}

// 相手の効果で自分の手札/手元（裏向きを含む）のカードが破棄または除外されたとき（G50-11・BS50-044）。
// 1回の解決につき1度起こし、対象カードの一覧を引数で渡す
export function notifyHandOrTegamotoLostByOpponentEffect(state: GameState, pid: PlayerId, lostCardIds: string[]): void {
    if (lostCardIds.length < 1 || state.winner) return
    fireFieldEventTriggers(
        state,
        pid,
        "ownHandOrTegamotoLostByOpponentEffect",
        undefined,
        undefined,
        undefined,
        lostCardIds.length,
        { lostCardIds },
    )
}

// お互いの効果によって自分の手札が破棄されたとき（BS38-065）。
// 破棄の経路（drawDiscard／moveCards の dest:"trash"／起動コスト／強奪 等）から呼ぶ。手札の使用・召喚・配置等は含まない
// effectOwnerPid は必須（効果の持ち主がいないコスト支払い等は null を明示）。相手の効果なら ownHandOrTegamotoLostByOpponentEffect も起こす。
// 破棄したカードと発生源は引数で渡す（state に書いて後で読む形にしない。BS43-064-2 の
// discardedPick／bySelfEffectOnly が読む。発生源が分からない経路は undefined で、bySelfEffectOnly は不発に倒す）
export function notifyHandDiscardedByEffect(
    state: GameState,
    pid: PlayerId,
    discardedCardIds: string[],
    effectOwnerPid: PlayerId | null,
    sourceInstanceId?: string,
    putToTrashCardIds?: string[],
    sourceMeta?: HandDiscardSourceMeta,
): void {
    if (discardedCardIds.length < 1 || state.winner) return
    // F47-28：破棄されたカード自身の「効果によって手札からトラッシュに置かれたとき」も同じ入口で拾う
    const trashedIds = putToTrashCardIds ?? discardedCardIds
    if (trashedIds.length > 0) {
        notifyCardsPutToTrashByEffect(state, pid, trashedIds.map((cardId) => ({ cardId, from: "hand" as const })))
    }
    // トラッシュのかわりに手元に置かれても「手札から破棄された」ことに変わりはない（Q8403・Q8405）。トラッシュに置かれた分は上で知らせている
    if (trashedIds.length < discardedCardIds.length) {
        const rest = [...discardedCardIds]
        for (const id of trashedIds) rest.splice(rest.indexOf(id), 1)
        notifyHandPlacedToTegamotoOrTrash(state, pid, rest)
    }
    const extraItems = [
        ...handDiscardedOpponentEffectItems(state, pid, discardedCardIds),
        ...handDiscardedOrToTegamotoItems(state, pid, discardedCardIds, effectOwnerPid, sourceInstanceId, sourceMeta),
    ]
    fireFieldEventTriggers(
        state,
        pid,
        "ownHandDiscardedByEffect",
        undefined,
        undefined,
        undefined,
        discardedCardIds.length,
        {
            discardedCardIds,
            ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
        },
        undefined,
        extraItems.length > 0 ? extraItems : undefined,
    )
    if (effectOwnerPid !== null && effectOwnerPid !== pid) {
        notifyHandOrTegamotoLostByOpponentEffect(state, pid, discardedCardIds)
    }
}

// F5253-32（BS53-056 Q8397/Q8398/Q8400）：自分のカードが手札から破棄されたか手元/トラッシュに置かれたときの共通通知入口
export function notifyHandPlacedToTegamotoOrTrash(state: GameState, pid: PlayerId, cardIds: string[]): void {
    if (cardIds.length < 1 || state.winner) return
    fireFieldEventTriggers(state, pid, "ownHandDiscardedOrPlacedToTegamotoOrTrash", undefined, undefined, undefined, cardIds.length, { discardedCardIds: cardIds })
}

// 自分のトラッシュにカードが置かれた出来事（C15A-10・CB15-017）。notifyTrashGained から呼ぶ
export function notifyOwnTrashCardPlaced(state: GameState, pid: PlayerId, cardIds: readonly string[]): void {
    if (cardIds.length < 1 || state.winner) return
    fireFieldEventTriggers(state, pid, "ownTrashCardPlaced", undefined, undefined, undefined, cardIds.length, { trashPlacedCardIds: cardIds })
}

// 手札からカードが離れたプレイヤー(pid)の相手側フィールドから発火する内部関数（BS39-X06 Lv3）。
// 各所からは直接呼ばず queueHandReduced で積み、fireQueuedHandReduced からここへ渡す
function notifyHandReduced(state: GameState, pid: PlayerId, count = 1): void {
    if (count < 1 || state.winner) return
    fireFieldEventTriggers(state, opponentOf(pid), "opponentHandReduced", undefined, undefined, undefined, count)
}

// 手札からカードが離れた出来事（BS39-X06 Lv3）を列へ積む。
// 破棄・使用・召喚・配置・デッキ戻し・手元置き・カードの下置き等、手札が減る経路すべてから無条件に呼ぶ。
// 同じ効果の中でドロー後に破棄して結果的に枚数が減っていなくても、手札から離れた時点で積む（Q6301・Q6302）
export function queueHandReduced(state: GameState, pid: PlayerId, count = 1): void {
    if (count < 1 || state.winner) return
    ;(state.pendingHandReducedQueue ??= []).push({ pid, count })
}

// 積まれた「手札が減った」出来事を出す。ガードは fireQueuedHandGained・破壊後バーストと同じ
// （選択待ち・ブレイヴの残す/残さない・コアの行き先選びが決着するまで待つ）。
// 同じ持ち主の分は枚数を合計して1回の出来事にまとめる
export function fireQueuedHandReduced(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    if ((state.pendingBraveKeeps?.length ?? 0) > 0 || (state.pendingCoreDestinations?.length ?? 0) > 0) return
    const queue = state.pendingHandReducedQueue
    if (!queue || queue.length === 0) return
    delete state.pendingHandReducedQueue
    const merged: typeof queue = []
    for (const e of queue) {
        const kept = merged.find((m) => m.pid === e.pid)
        if (kept) kept.count += e.count
        else merged.push({ ...e })
    }
    for (const e of merged) {
        if (state.pendingChoice || state.winner) {
            ;(state.pendingHandReducedQueue ??= []).push(e) // 誘発で選択待ちが立ったら残りは次の地点へ
            continue
        }
        notifyHandReduced(state, e.pid, e.count)
    }
}

// 破壊の確定で手札に加わった分（BS33-028-2）の「手札が増えた」出来事を列へ積む。
// 確定の途中で割り込ませず、破壊の列を確定し終えた地点（fireQueuedDestroyBursts の入口）で
// fireQueuedHandGained が notifyHandGained へ渡す。cause* は手札を増やした効果の発生源
export function queueHandGained(state: GameState, pid: PlayerId, cause: { causePid: PlayerId; causeType: CardType; causeColors: Color[] }): void {
    ;(state.pendingHandGainedQueue ??= []).push({ pid, count: 1, ...cause })
}

// 積まれた「手札が増えた」出来事を出す。ガードは破壊後バーストと同じ（選択待ち・ブレイヴの残す/残さない・
// コアの行き先選びが決着するまで待つ）。同じ持ち主・同じ原因の分は枚数をまとめて1回の出来事にする
// （同時破壊で分身2体なら2枚増えた扱い）
export function fireQueuedHandGained(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    if ((state.pendingBraveKeeps?.length ?? 0) > 0 || (state.pendingCoreDestinations?.length ?? 0) > 0) return
    const queue = state.pendingHandGainedQueue
    if (!queue || queue.length === 0) return
    delete state.pendingHandGainedQueue
    const merged: typeof queue = []
    for (const e of queue) {
        const kept = merged.find((m) => m.pid === e.pid && m.causePid === e.causePid && m.causeType === e.causeType)
        if (kept) kept.count += e.count
        else merged.push({ ...e })
    }
    for (const e of merged) {
        if (state.pendingChoice || state.winner) {
            ;(state.pendingHandGainedQueue ??= []).push(e) // 誘発で選択待ちが立ったら残りは次の地点へ
            continue
        }
        notifyHandGained(state, e.pid, e.count, e.causePid, undefined, { causePid: e.causePid, causeType: e.causeType, causeColors: e.causeColors })
    }
}

// フィールドイベント誘発「自分のフィールドにネクサスが配置されたとき」（BS04栄光の表彰台Lv2）。
// 通常の配置（setNexus.doSetNexus）・効果による配置（deployNexus）・破壊されたネクサスの復活の
// いずれからも呼ぶ。ネクサスを1つ置くたびに1回発火する（「配置されるたび」）
export function notifyNexusDeployed(state: GameState, ownerPid: PlayerId, inst?: CardInstance): void {
    if (state.winner) return
    const info = inst ? { nexusKind: getCard(inst.cardId).nexusKind ?? ("normal" as const), eventTargetIds: [inst.instanceId] } : undefined
    fireFieldEventTriggers(state, ownerPid, "ownNexusDeployed", undefined, undefined, undefined, undefined, info, undefined, nexusDeployedHandItems(state, ownerPid, inst))
}

// ネクサスが「配置」されたときの発火をまとめたもの。通知は2種類あり別物:
//   ・fireSummonTrigger    … 置かれたネクサス自身の『このネクサスの配置時』（trigger:"onSummon"）
//   ・notifyNexusDeployed  … 他カードの「自分のフィールドにネクサスが配置されたとき」
// ⚠️ 2026-08-28 まで、前者を呼んでいたのは手札からの通常配置だけで、効果による配置
// （トラッシュから／コストを支払わずに／デッキ破棄から）では自身の『配置時』が黙って消えていた。
// 経路ごとに2行書くと同じ呼び忘れが再発するので、配置の経路はすべてこの1本を通す。
// **破壊されたネクサスの復活（destroy.ts）とスピリット化の解除（PhaseManager）は「配置」ではない**ので、
// ここは通さず notifyNexusDeployed だけを呼ぶ（2026-08-28 ユーザー判断）
// placedTogether＝この配置と同時に配置したネクサスの instanceId（inst 自身を含めてもよい。1枚だけの配置なら空）
export function fireNexusDeployed(state: GameState, ownerPid: PlayerId, inst: CardInstance, placedTogether: string[], fromHand?: boolean, paidWithSoulCore?: boolean, skipLifeToll = false, skipBeforeDeploy = false): void {
    // ネクサスの『このネクサスの配置時』は `onDeploy`。スピリットの『召喚時』（onSummon）とは
    // **別のカテゴリ**なので分けている（SEMANTICS_AUDIT.md §3.17）。
    // `fireSummonTrigger` を通さないのは、そこで見ている noSummonTriggerByCost（コストの低い
    // **スピリット**の召喚時効果を止める）も resolvingSummonTriggerPid（「相手の**スピリット**の
    // 召喚時効果を受けない」）も、どちらもスピリット限定の規則だから
    // 器BS16：fromHand（手札から配置したときのみ発火する条件。effect.fromHandOnly）
    if (noSummonTriggerByCost(state, inst, ownerPid, true)) {
        log(state, `${getCard(inst.cardId).name}：配置時効果は発揮されなかった。`)
        fireDeployColumn(state, ownerPid, inst, placedTogether, null)
        return
    }
    const level = currentLevel(inst).level
    const hasActiveDeploy =
        !instNonContinuousEffectsSuppressed(inst) &&
        getCard(inst.cardId).effects.some(
            (e) =>
                e.kind === "triggered" &&
                e.trigger === "onDeploy" &&
                effectActiveOnBoard(state, ownerPid, inst, e, level) &&
                (!e.fromHandOnly || fromHand === true),
        )
    // F55B-6（BS55-052・Q8671）：相手が『このネクサスの配置時』効果を持つネクサスを配置したとき、配置時効果より先に手札召喚を解決する
    if (!skipBeforeDeploy && hasActiveDeploy) {
        const beforeItems = opponentDeployTriggerNexusBeforeItems(state, ownerPid, inst)
        if (beforeItems.length > 0) {
            const resumeAction: EffectAction = {
                type: "nexusDeployBeforeResumeInternal",
                instanceId: inst.instanceId,
                ownerPid,
                placedTogether,
                ...(fromHand === true ? { fromHand: true as const } : {}),
                ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                ...(skipLifeToll ? { skipLifeToll: true as const } : {}),
            }
            const resumeFrame = { kind: "action" as const, selfInstanceId: inst.instanceId, actorPid: ownerPid, action: resumeAction }
            const beforeCollected: CollectedTrigger[] = beforeItems.map((it) => ({
                key: it.key,
                label: it.label,
                frame: { kind: "action" as const, selfInstanceId: it.selfInstanceId, actorPid: it.actorPid, action: it.action },
                run: () => resolveAction(state, it.actorPid, null, it.action),
            }))
            resolveInOrder(state, beforeCollected, {
                skip: (i) => i.skip?.() === true,
                resolve: (i) => i.run(),
                frame: (i) => i.frame,
                askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
            })
            if (state.pendingChoice) {
                pushResumeFrames(state, [resumeFrame])
            } else if (!state.winner) {
                fireNexusDeployed(state, ownerPid, inst, placedTogether, fromHand, paidWithSoulCore, skipLifeToll, true)
            }
            return
        }
    }
    if (!skipLifeToll && hasActiveDeploy) {
        const resumeAction: EffectAction = {
            type: "nexusDeployLifeTollResume",
            instanceId: inst.instanceId,
            placedTogether,
            ...(fromHand === true ? { fromHand: true as const } : {}),
            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        }
        const gate = checkSummonEffectLifeToll(state, ownerPid, inst, true, resumeAction)
        if (gate === "blocked") {
            fireDeployColumn(state, ownerPid, inst, placedTogether, null)
            return
        }
        if (gate === "suspended") return
    }
    fireDeployColumn(state, ownerPid, inst, placedTogether, { fromHand: fromHand === true, paidWithSoulCore: paidWithSoulCore === true })
}

// 配置の誘発を発火する。onDeploy が null なら『配置時』効果は発揮しない（《神託》と「配置されたとき」は止まらない）。
// 《神託》があるときだけ、『配置時』・《神託》・「配置されたとき」を1つの列に並べてターンプレイヤーが順番を決める（Q24312）。
// 無いときは従来どおり『配置時』を先に解決する
export function fireDeployColumn(state: GameState, ownerPid: PlayerId, inst: CardInstance, placedTogether: string[], onDeploy: { fromHand: boolean; paidWithSoulCore: boolean } | null): void {
    const oracle = collectOracle(state, oracleDeployItems(state, ownerPid, inst, placedTogether))
    const items: CollectedTrigger[] | undefined = oracle.length > 0 ? [] : undefined
    if (onDeploy !== null) {
        fireTrigger(state, ownerPid, inst, "onDeploy", undefined, undefined, undefined, undefined, onDeploy.fromHand, undefined, items, undefined, undefined, undefined, undefined, undefined, undefined, undefined, onDeploy.paidWithSoulCore ? true : undefined)
    }
    if (items === undefined) {
        notifyNexusDeployed(state, ownerPid, inst)
        return
    }
    items.push(...oracle)
    if (state.winner) return
    const deployInfo = { nexusKind: getCard(inst.cardId).nexusKind ?? ("normal" as const), eventTargetIds: [inst.instanceId] }
    fireFieldEventTriggers(state, ownerPid, "ownNexusDeployed", undefined, undefined, undefined, undefined, deployInfo, undefined, nexusDeployedHandItems(state, ownerPid, inst), undefined, undefined, items)
    resolveCollected(state, items)
}

// 集めた列を解決する。効果の中なら、その効果の出口の列へ積む
export function resolveCollected(state: GameState, items: CollectedTrigger[]): void {
    const holdId = heldEffectId(state)
    if (holdId !== undefined) {
        holdDerived(state, holdId, items)
        return
    }
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

// filter.eventTargets（「その誘発のまとまりの体」）を、発火元が渡した一覧（instanceIn）に置き換えた action を返す。
// action に入れるので、確認の中断や後回しのフレームを挟んでも対象が一緒に運ばれる（CLAUDE.md 設計の3原則の3）
function bindEventAction(
    effect: { action: EffectAction; placedPick?: CardPick },
    eventInfo: { eventTargetIds?: string[]; vanished?: boolean; uTriggerPlacedCardIds?: string[]; oraclePlacedCardIds?: string[]; trashPlacedCardIds?: readonly string[]; discardedCardIds?: string[]; destroyedGroupIds?: string[]; lifeReduced?: number; costs?: number[]; effectOwnerPid?: PlayerId; burstColors?: Color[]; burstCost?: number; openedCostTotal?: number; keywordTrashedCardIds?: string[]; keywordCardId?: string } | undefined,
    handGainerPid?: PlayerId,
    state?: GameState,
    pid?: PlayerId,
    eventCount?: number,
): EffectAction {
    const bound = withFieldEventCount(withBurstCost(withHandGainerPid(withBurstColor(withEffectOwnerPid(
        withDestroyedGroupIds(
            withDiscardedCard(
                withEventSubjectCost(
                    withLifeReducedCount(bindEventTargets(effect.action, eventInfo?.eventTargetIds, eventInfo?.vanished), eventInfo?.lifeReduced),
                    eventInfo?.costs?.[0],
                ),
                eventInfo?.discardedCardIds?.[0],
            ),
            eventInfo?.destroyedGroupIds,
        ),
        eventInfo?.effectOwnerPid,
    ), eventInfo?.burstColors), handGainerPid), eventInfo?.burstCost), eventCount)
    const action = withOpenedCostTotal(bound, eventInfo?.openedCostTotal)
    const placed = eventInfo?.uTriggerPlacedCardIds ?? eventInfo?.oraclePlacedCardIds ?? eventInfo?.trashPlacedCardIds
    if (placed !== undefined) return withEventCards(action, placed.filter((id) => matchesPick(id, effect.placedPick ?? {}, undefined, undefined, state, pid)))
    // その【増食】でトラッシュに置かれたカードすべて（BS36-X05。#1567）
    const trashed = eventInfo?.keywordTrashedCardIds
    if (trashed !== undefined) return withEventCards(action, trashed)
    // 使用した【アクセル】のカード自身（BS42-023-3）
    const kwCard = eventInfo?.keywordCardId
    return kwCard === undefined ? action : withEventCards(action, [kwCard])
}

// anyHandAdded（N3・BS35-X06-2）限定：手札が増えた側の pid を、discard(from:"hand", side:"both") の
// forcedTargetPid へ結んで運ぶ（中断や後回しのフレームを挟んでも対象プレイヤーが失われない）
function withHandGainerPid(action: EffectAction, pid: PlayerId | undefined): EffectAction {
    if (pid === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        if (out.type === "discard" && out.from === "hand" && out.side === "both" && out.forcedTargetPid === undefined) out.forcedTargetPid = pid
        return out
    }
    return bind(action) as EffectAction
}

// if の条件 { burstColor }（「発動したバーストが赤のカードだったら」。BS33-025-2）を、
// 発火時に渡された色で真偽（allOf:[]／anyOf:[]）へ解決した action を返す。
// action に入れるので、確認の中断や後回しのフレームを挟んでも一緒に運ばれる（設計の3原則の3）
export function withBurstColor(action: EffectAction, colors: Color[] | undefined): EffectAction {
    if (colors === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        // __eid は coverage:effects が条件オブジェクトにも刻む計測用の印（bunsan.ts と同じ扱い）
        if (typeof o.burstColor === "string" && Object.keys(o).every((k) => k === "burstColor" || k === "__eid")) {
            const bound = colors.includes(o.burstColor as Color) ? { allOf: [] as unknown[] } : { anyOf: [] as unknown[] }
            return o.__eid !== undefined ? { ...bound, __eid: o.__eid } : bound
        }
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        return out
    }
    return bind(action) as EffectAction
}

function withEffectOwnerPid(action: EffectAction, pid: PlayerId | undefined): EffectAction {
    if (pid === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        if (out.type === "returnFieldAndHandToDeckBottom" && out.targetPid === undefined) out.targetPid = pid
        return out
    }
    return bind(action) as EffectAction
}

// 同時破壊グループの個体 id を、target:"destroyedGroup" の return（to:"hand"）へ結ぶ（BS29-070）。
// 出来事で動いた材料を action に入れて渡す形は withDiscardedCard と同じ（中断・フレームを挟んでも一緒に運ばれる）
function withDestroyedGroupIds(action: EffectAction, ids: string[] | undefined): EffectAction {
    if (ids === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        if (out.type === "return" && out.to === "hand" && out.target === "destroyedGroup") out.destroyedGroupIds = ids
        return out
    }
    return bind(action) as EffectAction
}

// 破棄されたバーストの cardId を、activateBurstIgnoringCondition（from:"discarded"）へ結ぶ（BS28-040-1）。
// 出来事で動いた札を action に入れて渡す形は withEventCards と同じ（中断・フレームを挟んでも一緒に運ばれる）
function withDiscardedCard(action: EffectAction, cardId: string | undefined): EffectAction {
    if (cardId === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        if (out.type === "activateBurstIgnoringCondition" && out.from === "discarded") out.cardId = cardId
        return out
    }
    return bind(action) as EffectAction
}

function hasWaitingEventSubjects(v: unknown): boolean {
    if (v === null || typeof v !== "object") return false
    if (Array.isArray(v)) return v.some(hasWaitingEventSubjects)
    const o = v as Record<string, unknown>
    const cc = o.countCounter as Record<string, unknown> | undefined
    if (cc && cc.waitingEventSubjects !== undefined) return true
    return Object.values(o).some(hasWaitingEventSubjects)
}

export function bindEventTargets(action: EffectAction, ids: string[] | undefined, vanished?: boolean): EffectAction {
    if (ids === undefined) return action
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        const f = out.filter as Record<string, unknown> | undefined
        if (f && f.eventTargets === true) {
            const { eventTargets: _e, ...rest } = f
            out.filter = { ...rest, instanceIn: ids }
        }
        const p = out.pick as Record<string, unknown> | undefined
        if (p && p.eventTarget === true) {
            const { eventTarget: _e, ...rest } = p
            out.pick = { ...rest, instanceIn: ids }
        }
        const cc = out.countCounter as Record<string, unknown> | undefined
        if (cc && cc.waitingEventSubjects === true) {
            out.countCounter = { waitingEventSubjects: ids, ...(vanished === true ? { vanished: true } : {}) }
        }
        if (out.type === "stayEventSubjectsOnField") {
            out.instanceIn = ids
        }
        return out
    }
    return bind(action) as EffectAction
}
