// 受け取った状態をDOMへ反映する描画処理
import { trackOpenPanel } from "./ui/openPanelBottom"
import { nexusInstances } from "../../shared/rules/grandwalker"
import { attackingIds, battleSides } from "../../shared/rules/battleSides"
import { findCombatant } from "../../shared/rules/tenshin"
import { isWaiting } from "../../shared/rules/waiting"
import { nextStep } from "../../shared/rules/stepOrder"
import { renderPhaseBar } from "./ui/phaseBar"
import { effectSectionChoiceText } from "../../shared/rules/effectSectionMatch"
import { hasUsableTrashAccel, hasUsableTrashKourin, hasUsableTrashMagic, type HandUsageOption } from "../../shared/rules/handUsage"
import { onlyColors } from "../../shared/rules/symbols"
import { battlers } from "../../shared/rules/level"
import { summonPayOffOptions } from "../../shared/summonPayOff"
import type {
    CardData,
    CardInstance, GameEvent,
    GameView, PlayerId
} from "../../server/src/type"
import { CARD_TYPE_LABELS } from "../../data/constants"
import { attachCardArt, cardImageSrcset, cardImageUrl, preserveImages } from "./cardArt"
import { holdDeferredStat, setDeferredStatsListener } from "./ui/deferredStats"
import { startMillCount } from "./ui/millCount"
import { setCardLookup } from "../../shared/cardDb"
import { choiceCounterView } from "./choiceCounter"
import { renderLeadOptionsChoice, type ChoiceFilterUi } from "./ui/choiceList"
import { highlightActiveEffectSource, renderPendingChoiceBanner } from "./ui/choiceBanner"
import { rebirthFlashPick, renderCardPick, renderCardPickWatch } from "./ui/cardPickPanel"
import { effectiveCost } from "../../shared/cost"
import { minLevelCores, payAssistCandidates } from "../../shared/rules/activation"
import { flashSummonOwnCost } from "../../shared/rules/flashSummon"
import { summonLevelCostBonus, summonMinCores } from "../../shared/rules/summonLevelCost"
import { extraExcludeDisplayCount, extraExcludeSatisfies } from "../../shared/rules/summonExtraExclude"
import { canBlock, matchesDirectedAttackFilter as sharedMatchesDirectedAttackFilter } from "../../shared/block"
// ルール判定はサーバーと同一の実装を共有する（二重実装によるズレを防ぐ）
import {
    activeConstraints,
    cantActByTimed,
    currentLevel, effectiveBp,
    hasArmorAgainst,
    hasGlobalConstraint, hasKeyword,
    hasMagicImmunity,
    isUntargetableByOpponent,
    activatableAbility as sharedActivatableAbility,
    activatableAbilities as sharedActivatableAbilities,
    AWAKEN_FROM_RESERVE,
    canAwaken as sharedCanAwaken, canAwakenFromReserve,
    directAttackFilter,
    instHasColor,
    instHasCost, matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword, type DirectAttackFilter, attackStepUnavailable
} from "../../shared/rules"
import { currentHoverCard, hideEffectTooltip, suppressEffectTooltip } from "./ui/tooltip"
import { renderPayStageSheet, renderHandPickBar, payStageHeading, effectSummonSheet } from "./ui/payStages"
import { declineLabelOf } from "./ui/declineLabel"
import { renderCoreAllocSheet, type CoreAlloc } from "./ui/coreAllocSheet"
import { renderCoreSpreadDock } from "./ui/coreSpreadDock"
import { payableFieldCores, payingIsCostOnly, payingNeed, payingRemaining, payingStageNeeds, PayingState, exReductionSymbolsFor, ExReductionGroup, exReductionPickedIndices, payingCardId, payingAltPay, payingShinsokuAssistCandidates, extraCostExcludes } from "./ui/paying"
import { renderField } from "./ui/fieldCard"
import { renderCardDock } from "./ui/cardDock"
import { showsInSpiritZone } from "./ui/grandwalkerCard"
import { layoutSpirits, revealBattlingSpirits, revealTenshinCards, saveSpiritScroll } from "./ui/spiritLayout"
import { syncEffectNotice, enqueueNotices, type NoticeInput } from "./ui/effectNotice"
import { isPcVfxEnabled, onVfxQueueIdle, syncBattleVfx } from "./ui/battleVfx"
import { renderHand } from "./ui/hand"
import { renderOrderPick } from "./ui/orderPick"
import { isSpectating, noteSpectatedView, renderSpectateButtons, sideWord, spectateStepText } from "./ui/spectate"
export { toggleOrderPick, takeOrderPicks } from "./ui/orderPick"
import { renderInfo, renderBurst, renderBattle, flashBurstReveal, blockObligationReason } from "./ui/infoPanels"
import { activeEffectHtml, activeEffectPlain, activeEffectThumb } from "./ui/activeEffect"
import { effectInlineHtml } from "./effectText"
import { cardName, lang, tr, trMessage, trText } from "../../shared/i18n"
export { activeConstraints, cantActByTimed, hasArmorAgainst, hasGlobalConstraint, hasKeyword, instHasCost, instHasColor, isUntargetableByOpponent }

// ---- カードマスターデータ（起動時に /api/cards から取得。実体は data/cards/BS0N.json） ----

// エンドステップを数える封印（ルナティックシール）の表示ラベル
function lockLabel(key: string): string {
    if (key === "attackStep") return tr`アタックステップ不可`
    if (key === "deckMill") return tr`デッキ破棄されない`
    if (key === "lifeChargeFromVoidOrReserve") return tr`ボイド/リザーブからライフにコアを置けない`
    return key
}

let DB = new Map<string, CardData>()

let cardNameRegex: RegExp | null = null
const cardNameMap = new Map<string, CardData>()

export function setCardDb(cards: CardData[]): void {
    DB = new Map(cards.map((c) => [c.cardId, c]))
    // 共有ルール層（shared/）へカードマスタ参照を注入する（サーバーは GameState.getCard を注入）
    setCardLookup(master)

    const uniqueNames = Array.from(new Set(cards.map((c) => c.name))).sort((a, b) => b.length - a.length)
    const escapedNames = uniqueNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    cardNameRegex = new RegExp(`(${escapedNames.join('|')})`, 'g')
    
    for (const card of cards) {
        if (!cardNameMap.has(card.name)) {
            cardNameMap.set(card.name, card)
        }
    }
}

export const cardByName = (name: string): CardData | undefined => cardNameMap.get(name)

export function master(cardId: string): CardData {
    const card = DB.get(cardId)
    if (!card) throw new Error(`カードが見つかりません: ${cardId}`)
    return card
}

export function registerDebugCards(cards: CardData[]): void {
    for (const c of cards) DB.set(c.cardId, c)
}

export const COLOR_SYMBOLS: Record<string, string> = {
    red: "🔥",
    purple: "💀",
    green: "🌿",
    white: "◇",
    yellow: "⭐",
    blue: "💧"
}

// ---- ルール計算は shared/ の共有実装を使う（従来はここにサーバーのミラーを持っていた） ----

// main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.currentLevel）
export const levelOf = currentLevel

// オーラ計算・実効BPはサーバーと同一の共有実装（shared/rules）を使う。
// main.ts など既存の呼び出しを壊さないため effectiveBp の名前はここから再エクスポートする
export { effectiveBp }



// main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.spiritHasKeyword）
export const spiritHasKeywordView = spiritHasKeyword

// main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.instHasColor）
export const instHasColorView = instHasColor

// main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.spiritHasFamily）
export const spiritHasFamilyView = spiritHasFamily

// 実体は shared/rules.matchesFamilyFilter（配列＝OR判定）
const matchesFamilyFilterView = matchesFamilyFilter






// ブロック可能ハイライト用: blocker が attacker をブロックできるか。
// 判定はサーバー validateBlock と同一の共有実装（優先権・疲労・レベル等の前提条件は呼び出し側でチェック済み）
export function canBlockAttacker(
    view: GameView,
    blockerPid: PlayerId,
    blockerInst: CardInstance,
    attackerPid: PlayerId,
    attackerInst: CardInstance,
    opts?: { ignoreRested?: boolean },
): boolean {
    // 判定はサーバーの validateBlock と同一の共有実装（shared/block.canBlock）
    return canBlock(view, blockerPid, blockerInst, attackerPid, attackerInst, opts) === null
}

// main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.hasMagicImmunity）
export const hasMagicImmunityView = hasMagicImmunity

// コスト計算はサーバーと同一の共有実装（shared/cost）を使う。
// main.ts が effectiveCost を import しているため、ここから再エクスポートする
export { effectiveCost }

// マジックが対象を必要とするか（"opponent" = 相手スピリット、"self" = 自分スピリット）
export type TargetSide = "self" | "opponent"

// 【覚醒】を現在レベルで持っているか（判定はサーバー validateAwaken と同一の共有実装）
export function canAwaken(view: GameView, inst: CardInstance): boolean {
    return sharedCanAwaken(view, view.you, inst)
}

// 起動能力が今このスピリットで発動可能なら {effectId, costLabel} を返す
// （判定はサーバー validateActivateAbility と同一の共有実装）
export function activatableAbility(
    view: GameView,
    you: PlayerId,
    inst: CardInstance,
): { effectId: string; costLabel: string; instanceId?: string } | null {
    return sharedActivatableAbility(view, you, inst)
}

// 発動可能な起動能力をすべて列挙する（合体ブレイヴのぶん＋ホスト自身のぶん。#772）
export function activatableAbilities(
    view: GameView,
    you: PlayerId,
    inst: CardInstance,
): { effectId: string; costLabel: string; instanceId?: string }[] {
    return sharedActivatableAbilities(view, you, inst)
}

export interface UiState extends ChoiceFilterUi {
    // コアの支払い方式。"manual" だとリザーブで足りても支払いモードへ入り、確定ボタンを押すまで送信しない
    payMode: "auto" | "manual"
    targeting: { handIndex: number; side: TargetSide } | null
    // 覚醒モード：コアの移動先（覚醒持ちスピリット）の instanceId
    awakenTarget: string | null
    // 覚醒で移動元に[ソウルコア]と通常コアの両方があるとき、どちらを動かすかを選ぶ待ち
    awakenSoulPick: { instanceId: string; fromInstanceId: string } | null
    paying: PayingState | null
    // 指定アタックモード：対象選択中のアタッカーと、選べる相手の条件
    directedAttack: { attackerInstanceId: string; filter: DirectAttackFilter } | null
    // 同時アタック（BS49-X08・BS50-X03）：1枚目を決めた後、一緒にアタックする2枚目以降を選んでいる
    coAttack: { attackerInstanceId: string; coAttackerInstanceIds: string[]; targetSpiritInstanceId?: string; candidateIds: string[] } | null
    // 2体同時アタックを受けて、選んだブロッカーでどちらをブロックするかを選んでいる
    blockTarget: { blockerInstanceId: string; attackerIds: string[] } | null
    // 《継召》(kind:"exTrashReduction") と、召喚の追加コスト除外(kind:"summonExtraExclude"：CB06-041)で共用するトラッシュ除外カード選択モード
    exReductionSelect:
        | { kind: "exReduction"; handIndex: number; fromTegamoto?: true; fromTegamotoFaceDown?: true; cardId: string; targetInstanceId?: string; phase: "ask" | "select"; groups: ExReductionGroup[] }
        | { kind: "extraExclude"; handIndex: number; fromTegamoto?: true; fromTegamotoFaceDown?: true; cardId: string; requiredCount: number; groups: ExReductionGroup[]; resume: (picked: number[]) => void }
        | { kind: "flashTrashExclude"; handIndex: number; fromTegamoto?: true; fromTegamotoFaceDown?: true; cardId: string; maxCount: number; groups: ExReductionGroup[]; resume: (picked: number[]) => void }
        | null
    // 《ソウルマジック》（kind:"soulCoreOnlyCast"）の選択モード:「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」
    // 召喚の追加コスト（summonExtraDiscard）で破棄する手札を選ぶ段。選び終えると resume で支払いへ進む
    extraDiscardPick: { handIndex: number; fromTegamoto?: true; fromTegamotoFaceDown?: true; cardId: string; eligible: number[]; count: number; picked: number[]; optional?: true; resume: (picked: number[]) => void } | null
    soulCoreOnlySelect: { handIndex: number; fromTegamoto?: true; fromTegamotoFaceDown?: true; cardId: string; targetInstanceId?: string } | null
    // 起動能力が複数発動可能な合体スピリットで「起動」を押したときの選択モード（#772）。
    // 対象はホストの instanceId。候補は表示のたびに activatableAbilities で引き直す
    abilitySelect: { hostInstanceId: string } | null
    // 手札のマジックを使う前の確認待ち（メイン＋フラッシュ両方使えるときはタイミング選択も同じ欄にまとめる）
    magicConfirm: {
        handIndex: number
        cardId: string
        choosable: boolean
        inFlash: boolean
        summonable?: true
        fromTegamoto?: true
        fromTegamotoFaceDown?: true
        denial?: string
        options?: HandUsageOption[]
    } | null
    magicTiming: "main" | "flash" | null
    // [ソウルコア]の1:1交換モード（メインステップ・§1.4）: fromInstanceId＝[ソウルコア]が載った自分の個体。
    // 次にクリックした通常コア1個以上の自分の個体と交換する
    soulSwapSelect: { fromInstanceId: string } | null
    // 入れ替え召喚モード：手札に戻す対象（自分のスピリット）を選択中
    battleSwapSummon: { handIndex: number; substituteInstanceIds: string[] } | null
    // ブレイヴの召喚方法を選択中。ブレイヴは「スピリット状態で単体召喚」と
    // 「合体した状態で召喚（ダイレクトブレイヴ）」のどちらかを毎回選ぶ（2026-08-28 ユーザー指示）。
    // candidateIds は合体先に選べる自分のスピリット（空でも単体召喚の選択肢は出す）
    braveSummonSelect: { handIndex: number; cardId: string; candidateIds: string[]; mode?: import("../../shared/rules/summonModes").SummonMode; fromTegamoto?: true; fromTegamotoFaceDown?: true } | null
    // 代替召喚（kind:"altSummonFromHand"）の方法を選択中。通常召喚と、
    // 支払いに使えるネクサスごとの選択肢を出す（BS10-058 水星神龍メルクリウス・サーペント）
    altSummonSelect: { handIndex: number; cardId: string; candidateNexusIds: string[] } | null
    // 任意合体モード（BRAVE.md §6.4）：合体させるスピリット状態のブレイヴを選んだ状態。
    // candidateIds は合体先に選べる自分のスピリット（braveCombineCandidates と同じ判定）
    combineBrave: { braveInstanceId: string; candidateIds: string[]; exchange?: true; fromHostInstanceId?: string; selfSwapHostId?: string } | null // exchange＝合体中のブレイヴの交換（§6.4.1）。fromHostInstanceId＝異魔神の左右合体で外す側。selfSwapHostId＝片方だけ合体中の異魔神で、自身をもう一度押すと左右入れ替えになるホスト
    // 《煌臨》の相手選択モード（KOURIN.md）：煌臨元のスピリットを選ぶ状態
    kourinSelect: { handIndex: number; cardId: string; candidateIds: string[]; fromTegamoto?: true; fromTrash?: true; payLifeToVoid?: true; payTargetCore?: true } | null
    // 増減式の選択（PendingChoice.stepper）でいま表示している数。選択が変わったら null に戻す
    stepper: number | null
    // 【烈神速】の配分画面で、置き先に移した数（ui/coreAllocSheet.ts）
    coreAlloc: CoreAlloc | null
    coreAllocOpen: boolean // 配分画面を広げているか（たたむと場のカードを隠さない）
    // コア取り除き spread 選択のドックでためている「これから取る予定」（ui/coreSpreadDock.ts）。
    // key は選択の同一性（発生源カード＋全体個数＋行き先）。選択が切り替わったら null に戻す
    coreSpreadPlan: { key: string; counts: Record<string, number>; order: string[] } | null
    coreSpreadAuto: boolean // 「確定する」を押して、予定をサーバーの選択へ自動で送っている途中か
    coreSpreadOpen: boolean // spread の帯で一覧を開いているか（最初は帯だけ）
    // バーストを再セットするときの確認待ち（既存のバーストはトラッシュへ送られるため確認をはさむ）
    burstResetConfirm: { handIndex: number; fromTegamoto?: true } | null
    rebirthConfirm: string | null // フラッシュの「転醒」ボタンを押したカードの instanceId。前後の効果を見て、使うかを決めている
}

// 指定アタック（canDirectAttack）を現在レベルで持っていれば対象条件を返す（共有実装）
export function canDirectAttack(
    view: GameView,
    pid: PlayerId,
    inst: CardInstance,
): DirectAttackFilter | null {
    return directAttackFilter(view, pid, inst)
}

// 指定アタックの対象条件に相手スピリットが合致するか（判定はサーバーと同一の共有実装）。
// targetPid は対象スピリットの持ち主（targetMinBp判定の実効BP計算に使う）
export function matchesDirectedAttackFilter(
    filter: DirectAttackFilter,
    target: CardInstance,
    view: GameView,
    targetPid: PlayerId,
    attacker?: { pid: PlayerId; inst: CardInstance },
): boolean {
    return sharedMatchesDirectedAttackFilter(filter, target, view, targetPid, attacker) === null
}

// ---- DOM ヘルパー ----

export function $(id: string): HTMLElement {
    const el = document.getElementById(id)
    if (!el) throw new Error(`要素が見つかりません: #${id}`)
    return el
}

function show(id: string, visible: boolean): void {
    $(id).classList.toggle("hidden", !visible)
}

// innerHTML に差し込む文字列のエスケープ（ツールチップの効果テキスト強調表示で使用）
export function escapeHtml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

// ---- 描画本体 ----

// イベント通知レイヤー：直前に処理済みのGameEvent.seq（初回は0で全件未処理扱い）
let lastEventSeq = 0

// バナー1件が画面に残る時間（CSSの event-banner-inout と合わせる）
const EVENT_BANNER_DURATION_MS = 3000

function evCardName(cardId: string | undefined, fallback: string): string {
    if (cardId === undefined) return fallback
    const c = DB.get(cardId)
    return c ? cardName(c) : fallback
}

function eventBannerText(ev: GameEvent, you: PlayerId): string | null {
    switch (ev.type) {
        case "summon":
            return tr`✨ ${trMessage(ev.cardName)} 召喚`
        case "destroy":
            return ev.vanish ? tr`💨 ${trMessage(ev.cardName)} 消滅` : tr`💥 ${trMessage(ev.cardName)} 破壊`
        case "magic": return tr`${evCardName(ev.cardId, trMessage(ev.cardName))} 使用`
        case "burst": return null // 詳しい表示（showDetailBanner）で出す
        case "burstMagicEffect": return null // 同上
        case "uTrigger": return null // 詳しい表示（showUTriggerBanner）で出す
        case "effect": return null // 解決中の効果の表示（ui/effectNotice.ts）で出す
        case "draw":
            // 自分のドローは手札の増加で分かるため表示しない。相手のドローのみ通知する
            return ev.pid === you && !isSpectating() ? null : tr`🃏 ${sideWord(ev.pid === you, tr`あなた`)}が${ev.count}枚ドロー`
        case "lifeDamage":
            return null // バナーは出さず、ライフ表示のシェイク演出のみ
        case "mill":
            return tr`🗑 ${sideWord(ev.pid === you, tr`あなた`)}のデッキを${ev.cardIds.length}枚破棄`
        case "returnToHand":
            return tr`💨 ${trMessage(ev.cardName)} 手札へ戻る`
        case "returnToDeck":
            return ev.position === "top" ? tr`🌪 ${trMessage(ev.cardName)} デッキ上へ戻る` : tr`🌪 ${trMessage(ev.cardName)} デッキ下へ戻る`
        case "reveal":
            return null // 詳しい表示（showDetailBanner）で出す
        case "braveRemained":
            return tr`${trMessage(ev.cardName)}を残した`
        case "coreFlow":
        case "exhaust":
            return null
        case "kourin":
        case "flip":
        case "countUp":
        case "kongenKaiki":
            return null
    }
}

// 【Uトリガー】の通知本文（VFXオフ時に統一通知キューへ流す）
function uTriggerNoticeBody(ev: Extract<GameEvent, { type: "uTrigger" }>): string {
    return ev.placed.map((p) => {
        const verdict = p.hit === "hit" ? tr`コスト${p.cost} ＜ ${ev.ultimateCost} ヒット` : p.hit === "guard" ? tr`コスト${p.cost} ガード` : tr`コスト${p.cost} ≧ ${ev.ultimateCost} ガード`
        return `${cardName(master(p.cardId))}：${verdict}`
    }).join("\n")
}

// 場を離れたカードの位置に、消えていく写しを重ねる（描き直す前に呼ぶ。急に消えたように見えないため）
// 写しは回転（疲労・相手側の向き）を残したまま、回転前の大きさで同じ中心に置く。getBoundingClientRect は回転後の外枠なので、
// それを幅・高さにすると疲労した札が横に伸び、消える動きの transform が回転を打ち消して画像の向きがずれた（2026-12-04 ユーザー指摘）
function placeCopy(copy: HTMLElement, el: HTMLElement, rect: DOMRect): void {
    const w = el.offsetWidth
    const h = el.offsetHeight
    copy.style.left = `${rect.left + (rect.width - w) / 2}px`
    copy.style.top = `${rect.top + (rect.height - h) / 2}px`
    copy.style.width = `${w}px`
    copy.style.height = `${h}px`
    const t = getComputedStyle(el).transform
    copy.style.setProperty("--base", t === "none" ? "rotate(0deg)" : t)
}

function showLeaveGhost(instanceId: string, kind: "vanish" | "destroy" | "bounce", source?: HTMLElement): void {
    const el = source ?? document.querySelector<HTMLElement>(`.card[data-instance-id="${CSS.escape(instanceId)}"]`)
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (kind === "destroy") showShatter(el, rect)
    const ghost = el.cloneNode(true) as HTMLElement
    ghost.classList.add("leave-ghost", `leave-${kind}`)
    ghost.removeAttribute("data-instance-id")
    placeCopy(ghost, el, rect)
    document.body.appendChild(ghost)
    setTimeout(() => ghost.remove(), LEAVE_MS)
    // 消えるまでは元の場所を空けておく（詰めると隣のカードが写しの下から出てくるように見えるため）
    if (source === undefined && keepLeavingSlot(instanceId, el)) {
        playingLeaves.add(instanceId)
        window.setTimeout(() => finishLeavingAnimation(instanceId), LEAVE_MS)
    }
}

// 演出の列があるときは、場を離れたカードを演出の番まで元の位置に止めて残す。先にカードが消えて、
// あとから空いた場所に破壊・消滅の演出が出ていた（2026-12-03 ユーザー指摘）。演出が始まったら（onLeaveVfx）消える動きに移る
const heldLeaves = new Map<string, { ghost: HTMLElement; kind: "vanish" | "destroy" | "bounce"; timer: number }>()
// 消える動き（LEAVE_MS）を再生中のカード。同時に複数離れるとき、全部が終わるまで席を詰めない（#1006）
const playingLeaves = new Set<string>()
// 演出が先に再生されたカード（破壊待機のまま誘発を解決している間など）。場を離れたら止めずにすぐ消す
const leaveVfxPlayed = new Set<string>()
const HOLD_LEAVE_MAX_MS = 12000

function holdLeavingCard(instanceId: string, kind: "vanish" | "destroy" | "bounce"): void {
    const el = document.querySelector<HTMLElement>(`.card[data-instance-id="${CSS.escape(instanceId)}"]`)
    if (!el) return
    if (!keepLeavingSlot(instanceId, el)) {
        showLeaveGhost(instanceId, kind)
        return
    }
    const ghost = el.cloneNode(true) as HTMLElement
    ghost.classList.remove("clickable", "targetable", "selected", "effect-source")
    ghost.classList.add("leave-hold")
    // 演出の番が来るまで元の欄の中に元の姿のまま残す（body へ出すと状態到着と同時に欄から消えた扱いになる。#1029）
    ghost.dataset.slot = instanceId
    // 演出が来ないまま（飛ばした・位置が取れず積まれなかった）残り続けないよう、演出の列が止んだら・一定時間で消す。
    // 演出の列はこの描画の最後に積まれるので、積み終えてから待つ
    const timer = window.setTimeout(() => onLeaveVfx(instanceId), HOLD_LEAVE_MAX_MS)
    heldLeaves.set(instanceId, { ghost, kind, timer })
    window.setTimeout(() => onVfxQueueIdle(() => onLeaveVfx(instanceId)), 0)
}

// 止めて残しているカードを疲労の向きにする（同じ更新で疲労してから離れるとき。vfx/sync.ts から呼ぶ）
export function restHeldLeave(instanceId: string): void {
    heldLeaves.get(instanceId)?.ghost.classList.add("rested")
}

// 場を離れる演出が始まった（vfx/sync.ts から呼ぶ）
export function onLeaveVfx(instanceId: string | undefined): void {
    if (instanceId === undefined) return
    const held = heldLeaves.get(instanceId)
    if (!held) {
        if (pendingLeaves.has(instanceId)) leaveVfxPlayed.add(instanceId)
        return
    }
    heldLeaves.delete(instanceId)
    clearTimeout(held.timer)
    playingLeaves.add(instanceId)
    showLeaveGhost(instanceId, held.kind, held.ghost)
    // 欄の中に残していた仮カードを同じ位置・同じ order の空き席（.leave-slot）へ差し替え、全部の演出が終わるまで並びを保つ（#1006・#1029）
    const slot = leavingSlots.get(instanceId)
    if (slot && held.ghost.parentElement) {
        const spacer = document.createElement("div")
        spacer.className = "leave-slot"
        spacer.dataset.slot = instanceId
        spacer.style.width = `${slot.width}px`
        spacer.style.height = `${slot.height}px`
        spacer.style.margin = "0"
        spacer.style.order = held.ghost.style.order
        if (held.ghost.style.marginLeft) spacer.style.marginLeft = held.ghost.style.marginLeft
        if (held.ghost.style.marginRight) spacer.style.marginRight = held.ghost.style.marginRight
        held.ghost.replaceWith(spacer)
    } else {
        held.ghost.remove()
    }
    // 席は同時に離れるカード全部の演出が終わるまで残し、終わってからまとめて詰める（#1006）
    window.setTimeout(() => finishLeavingAnimation(instanceId), LEAVE_MS)
}

function finishLeavingAnimation(instanceId: string): void {
    playingLeaves.delete(instanceId)
    if (heldLeaves.size > 0 || playingLeaves.size > 0) return
    releaseAllLeavingSlots()
}

const LEAVE_MS = 1200

// 破壊：カードを破片に割って飛び散らせ、爆発の光を重ねる（2026-11-13 ユーザー要望：破壊された感じがしない）。
// 破片は同じカードの写しを clip-path で切り抜いたもの。3×4 のマス目の角を少しずらして、ガラスが割れたような形にする
function showShatter(el: HTMLElement, rect: DOMRect): void {
    const cols = 3
    const rows = 4
    // マス目の交点（端は動かさず、内側だけずらす）
    const pt = (c: number, r: number): [number, number] => {
        const jitter = (edge: boolean) => (edge ? 0 : (Math.random() - 0.5) * 18)
        return [(c / cols) * 100 + jitter(c === 0 || c === cols), (r / rows) * 100 + jitter(r === 0 || r === rows)]
    }
    const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c) => pt(c, r)))
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const corners = [grid[r]![c]!, grid[r]![c + 1]!, grid[r + 1]![c + 1]!, grid[r + 1]![c]!]
            // 四角を対角線で2枚の三角に割る
            for (const tri of [[0, 1, 2], [0, 2, 3]]) {
                const pts = tri.map((i) => corners[i]!)
                const piece = el.cloneNode(true) as HTMLElement
                piece.removeAttribute("data-instance-id")
                piece.classList.add("shatter-piece")
                placeCopy(piece, el, rect)
                piece.style.clipPath = `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(",")})`
                // 中心から外へ飛ぶ向き（破片の重心の位置で決める）
                const cx = pts.reduce((a, p) => a + p[0], 0) / 3 - 50
                const cy = pts.reduce((a, p) => a + p[1], 0) / 3 - 50
                const power = 1.4 + Math.random() * 1.2
                piece.style.setProperty("--dx", `${cx * power * (rect.width / 100) + (Math.random() - 0.5) * 20}px`)
                piece.style.setProperty("--dy", `${cy * power * (rect.height / 100) + 30 + Math.random() * 30}px`)
                piece.style.setProperty("--rot", `${(Math.random() - 0.5) * 120}deg`)
                document.body.appendChild(piece)
                setTimeout(() => piece.remove(), 1000)
            }
        }
    }
    const burst = document.createElement("div")
    burst.className = "destroy-burst"
    const size = Math.max(rect.width, rect.height) * 1.2
    burst.style.left = `${rect.left + rect.width / 2 - size / 2}px`
    burst.style.top = `${rect.top + rect.height / 2 - size / 2}px`
    burst.style.width = `${size}px`
    burst.style.height = `${size}px`
    document.body.appendChild(burst)
    setTimeout(() => burst.remove(), 700)
}
const leavingSlots = new Map<string, { zoneId: string; index: number; width: number; height: number }>()

// 消えるカードの席を覚える。大きさは並びの中で取っている場所（回転前の大きさ＋余白）にする。
// 以前は getBoundingClientRect（回転後の外枠・余白なし）を使っていて、PC では余白の分だけ席が狭く隣が横にずれ、
// スマホでは疲労したカードの席の高さが変わって段の判定（spiritLayout の settled）が崩れ、残りのスピリットが別の段へ動いてガクガクした（2026-12-04 ユーザー指摘）。
// 余白は幅・高さに含めて席の余白は 0 にする（spiritLayout が並べ直すたびに各要素の余白を消すため）。
// 段の端に spiritLayout が足した余白は含めない（並べ直すときに席に対して付け直される）
function keepLeavingSlot(instanceId: string, el: HTMLElement): boolean {
    const zone = el.parentElement
    if (!zone?.id) return false
    const inlineLeft = el.style.marginLeft
    const inlineRight = el.style.marginRight
    el.style.marginLeft = ""
    el.style.marginRight = ""
    const cs = getComputedStyle(el)
    const px = (v: string): number => Number.parseFloat(v) || 0
    const width = el.getBoundingClientRect().width + px(cs.marginLeft) + px(cs.marginRight)
    const height = el.offsetHeight + px(cs.marginTop) + px(cs.marginBottom)
    el.style.marginLeft = inlineLeft
    el.style.marginRight = inlineRight
    const index = Array.from(zone.children).filter((c) => !c.classList.contains("sp-break")).indexOf(el)
    leavingSlots.set(instanceId, { zoneId: zone.id, index, width, height })
    return true
}

// 席をまとめて外して並べ直す（スマホは段の割り振りを席込みで決めているので、外したまま放っておくと段が崩れたまま残る）
function releaseAllLeavingSlots(): void {
    if (leavingSlots.size === 0) return
    leavingSlots.clear()
    const slots = document.querySelectorAll(".leave-slot")
    if (slots.length === 0) return
    for (const slot of slots) slot.remove()
    layoutSpirits()
}

// 場を描き直したあとに、消えている途中のカードの場所へ同じ大きさの空きを入れ直す
// 複数枚が同時に離れるとき、元の位置がずれないよう index の昇順で差し込む（#1006）
function restoreLeavingSlots(): void {
    const ordered = [...leavingSlots.entries()].sort((a, b) => a[1].index - b[1].index)
    for (const [id, slot] of ordered) {
        const zone = document.getElementById(slot.zoneId)
        if (!zone) continue
        const held = heldLeaves.get(id)
        if (held) {
            zone.insertBefore(held.ghost, zone.children[slot.index] ?? null)
            continue
        }
        const spacer = document.createElement("div")
        spacer.className = "leave-slot"
        spacer.dataset.slot = id
        spacer.style.width = `${slot.width}px`
        spacer.style.height = `${slot.height}px`
        spacer.style.margin = "0"
        zone.insertBefore(spacer, zone.children[slot.index] ?? null)
    }
}

// オープンしたカード：× で閉じるまで出す（時間で消すと、いつ消えるか分からない。2026-11-24 ユーザー指摘）。
// 選択待ちのあいだ（公開ゾーンが残っている間）は閉じても出し直す。カードの形で並べ、カーソルを合わせると効果文
let revealShown: { pid: PlayerId; cardIds: string[]; turn?: number } | null = null
// 自分がオープンしたカードから選ぶ場面を見せたか。選び終わったあとに同じカードを出し直すのは要らない（2026-11-24 ユーザー指摘）。
// 相手のオープンは、相手が選んだあとも何が出たかを見られるよう残す
let ownRevealChosen = false
function renderRevealPanel(view: GameView): void {
    let panel = document.getElementById("reveal-panel")
    const live = view.revealedCards
    if (live && live.cardIds.length > 0) {
        if (live.pid === view.you) ownRevealChosen = true
    } else if (ownRevealChosen) {
        ownRevealChosen = false
        revealShown = null
    }
    // 選び終えたオープンは、ターンが変わったら消す（× を押さないと残り続けた。2026-12-03 ユーザー指示）
    if (revealShown && revealShown.turn !== undefined && revealShown.turn !== view.turn && !(live && live.cardIds.length > 0)) revealShown = null
    const src = live && live.cardIds.length > 0 ? { pid: live.pid, cardIds: live.cardIds } : revealShown
    // 同じカードがカードから選ぶ欄にも並ぶので、二重に出さない
    if (!src || view.cardPick?.cards.some((c) => c.zone === "reveal" || c.zone === "handOpen")) {
        panel?.remove()
        return
    }
    if (!panel) {
        panel = document.createElement("div")
        panel.id = "reveal-panel"
        panel.addEventListener("click", (e) => {
            if ((e.target as HTMLElement).closest(".reveal-close")) {
                revealShown = null
                panel?.remove()
            }
        })
        document.getElementById("game")?.appendChild(panel)
        trackOpenPanel(panel)
    }
    panel.dataset.live = live && live.cardIds.length > 0 ? "1" : ""
    const head = document.createElement("div")
    head.className = "reveal-head"
    head.textContent = tr`🔍 ${sideWord(src.pid === view.you, tr`あなた`)}のカードをオープン中`
    const close = document.createElement("button")
    close.className = "reveal-close"
    close.textContent = "×"
    head.appendChild(close)
    const row = document.createElement("div")
    row.className = "reveal-row"
    for (const id of src.cardIds) row.appendChild(revealCardEl(id))
    const next = document.createElement("div")
    next.append(head, row)
    preserveImages(panel, next)
    panel.replaceChildren(...next.childNodes)
}

// PC はバーストの発動で、そのカードを画面の左に大きく出す（盤面のバーストの欄は 55×67 で、何が発動したかが見えにくかった。2026-11-25 ユーザー案）。
// 押すか、文字の通知と同じ時間で消える。スマホは画面が狭く、盤面のバーストの欄と文字の通知で足りるので作らない
function showBurstCard(cardId: string, mine: boolean): void {
    if (window.matchMedia("(max-width: 768px)").matches) return
    // 幅 220px で出すので、絵は大きい方（lg）を読む
    const c = revealCardEl(cardId, "lg")
    c.classList.add("burst-reveal-big")
    c.addEventListener("click", () => c.remove())
    document.body.appendChild(c)
    setTimeout(() => c.remove(), mine ? 4000 : 8000)
}

// オープン・破棄で見せるカード1枚（名前・種別・コスト。絵があれば重ねる。カーソルで効果文）
export function revealCardEl(id: string, artSize: "lg" | "md" = "md"): HTMLDivElement {
    const m = master(id)
    const c = document.createElement("div")
    c.className = "reveal-card tip-card"
    c.dataset.cardId = id
    const name = document.createElement("div")
    name.className = "reveal-name"
    name.textContent = cardName(m)
    const type = document.createElement("div")
    type.className = "reveal-type"
    type.textContent = tr`${trText(CARD_TYPE_LABELS[m.type])}・コスト${m.cost}`
    c.append(name, type)
    attachCardArt(c, id, m.name, artSize)
    return c
}

// view.events のうち前回描画より新しいものだけを処理する：
// マジック・バースト・効果・Uトリガーは統一通知キュー（effectNotice.ts）へ流し、画面のステップに同期させる
let effectNoticeEvents: GameEvent[] = []
function isVfxQueueHandlingEvents(): boolean {
    if (typeof document === "undefined") return false
    const mode = document.documentElement.dataset.vfx
    if (mode === "off") return false
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    return true
}

// 演出キューの順番が来るまで保留した数値・バースト差分が更新・解放されたとき、情報欄・マット・バースト欄を再描画する
let lastLogKey: string | null = null
let lastInfoView: GameView | null = null
let lastInfoUi: UiState | null = null
setDeferredStatsListener((releasedPid, key) => {
    if (!lastInfoView || !lastInfoUi) return
    const you = lastInfoView.you
    const opp: PlayerId = you === "p1" ? "p2" : "p1"
    renderInfo("opp-info", lastInfoView, lastInfoUi, opp, false, key === "life" && releasedPid === opp)
    renderInfo("my-info", lastInfoView, lastInfoUi, you, true, key === "life" && releasedPid === you)
    if (key === undefined || key === "burst" || key === "count") {
        renderBurst("opp-burst", lastInfoView, opp, false)
        renderBurst("my-burst", lastInfoView, you, true)
    }
    if (key === undefined || key === "hand") {
        renderHand(lastInfoView, lastInfoUi)
    }
})

function processNewEvents(view: GameView): Set<PlayerId> {
    const layer = document.getElementById("event-layer")
    const lifeDamagedPids = new Set<PlayerId>()
    const newEvents = view.events.filter((ev) => ev.seq > lastEventSeq)
    const vfxHandled = isVfxQueueHandlingEvents()
    const notices: NoticeInput[] = []
    for (const ev of newEvents) {
        if (ev.type === "countUp") {
            if (vfxHandled && ev.amount > 0) holdDeferredStat(ev.pid, "count", ev.amount)
            continue
        }
        if (ev.type === "lifeDamage") {
            if (vfxHandled && ev.amount > 0) {
                // 演出の順番（Uトリガー結果など）が終わって lifeDamage 演出が始まるまで減る前のライフを保つ（#1114）
                holdDeferredStat(ev.pid, "life", ev.amount)
            } else {
                lifeDamagedPids.add(ev.pid)
            }
            continue
        }
        // 枚数を1枚ずつ数える（バナーは下の通常の流れで出す）
        if (ev.type === "mill") startMillCount(ev.pid, ev.cardIds, ev.pid === view.you)
        if ((ev.type === "destroy" || ev.type === "returnToHand" || ev.type === "returnToDeck") && ev.instanceId !== undefined) {
            pendingLeaves.set(ev.instanceId, ev.type === "destroy" ? (ev.vanish ? "vanish" : "destroy") : "bounce")
        }
        const mine = ev.pid === view.you
        if (ev.type === "effect") {
            // 演出の列があるときは、効果の札（vfx/sync.ts）が結果の行まで見せるので、同じ内容の通知は出さない。
            // 「控えめ」では札を出さないので、通知で見せる
            if (!vfxHandled || document.documentElement.dataset.vfx === "minimal") {
                const name = evCardName(ev.cardId, trMessage(ev.cardName))
                const owner = sideWord(mine, tr`あなた`)
                const head = ev.heading !== undefined ? trMessage(ev.heading.slice(ev.heading.indexOf("『"))) : undefined
                const trig = ev.trigger !== undefined ? ` ${trMessage(ev.trigger)}` : ""
                const title = head !== undefined
                    ? `${tr`${owner}の ${name}`} ${head}${trig}`
                    : `${tr`${owner}の ${name}の効果`}${trig}`
                notices.push({
                    kind: "effect",
                    mine,
                    title,
                    body: "",
                    cardId: ev.cardId,
                    instanceId: ev.instanceId,
                    logAt: ev.logAt,
                    effectHeading: ev.heading,
                })
            }
            continue
        }
        if (ev.type === "uTrigger") {
            // VFXキュー有効時は中央の3D Uトリガー演出に一本化し、旧バナーとの二重表示を防ぐ
            if (!vfxHandled) {
                const owner = sideWord(mine, tr`あなた`)
                const uName = trMessage(ev.ultimateName)
                notices.push({
                    kind: "utrigger",
                    mine,
                    title: ev.guarded
                        ? tr`${owner}の ${uName} のUトリガー（コスト${ev.ultimateCost}）：ガード`
                        : tr`${owner}の ${uName} のUトリガー（コスト${ev.ultimateCost}）`,
                    body: uTriggerNoticeBody(ev),
                    logAt: ev.logAt,
                })
            }
            continue
        }
        if (ev.type === "magic") {
            const owner = sideWord(mine, tr`あなた`)
            const name = evCardName(ev.cardId, ev.cardName)
            notices.push({
                kind: "magic",
                mine,
                // 「メイン」はステップ名バッジと重複するため見出しには付けない
                title: ev.timing === "zeroCounter"
                    ? tr`${owner}が ${name} を【ゼロカウンター】で使用`
                    : ev.timing === "triggerCounter"
                      ? tr`${owner}が ${name} を【トリガーカウンター】で使用`
                    : ev.timing === "flash"
                      ? tr`${owner}が ${name} を使用（フラッシュ）`
                      : tr`${owner}が ${name} を使用`,
                body: ev.cardId !== undefined ? activeEffectPlain(master(ev.cardId), { by: "magic", timing: ev.timing }) : "",
                icon: ev.timing === "triggerCounter" || ev.timing === "zeroCounter" || ev.timing === "paidZeroCounter" ? "flash" : ev.timing,
                cardId: ev.cardId,
                logAt: ev.logAt,
                phaseOverride: ev.timing === "main" && !view.secondMainStep && !view.extraMainStep ? "main" : undefined,
            })
            continue
        }
        if (ev.type === "burst") {
            if (ev.cardId !== undefined) {
                flashBurstReveal(ev.pid, ev.cardId)
                if (!vfxHandled) showBurstCard(ev.cardId, mine)
            }
            notices.push({
                kind: "burst",
                mine,
                title: tr`${sideWord(mine, tr`あなた`)}の ${evCardName(ev.cardId, ev.cardName)} バースト発動`,
                body: ev.cardId !== undefined ? activeEffectPlain(master(ev.cardId), { by: "burst" }) : "",
                icon: "burst",
                cardId: ev.cardId,
                logAt: ev.logAt,
            })
            continue
        }
        // バーストのあとに発揮するメイン効果・フラッシュ効果。何の効果を発揮したかを出す
        if (ev.type === "burstMagicEffect") {
            const owner = sideWord(mine, tr`あなた`)
            const name = evCardName(ev.cardId, ev.cardName)
            notices.push({
                kind: "burst",
                mine,
                title: ev.timing === "flash"
                    ? tr`${owner}の ${name} のフラッシュ効果を発揮`
                    : tr`${owner}の ${name} のメイン効果を発揮`,
                body: activeEffectPlain(master(ev.cardId), { by: "magic", timing: ev.timing }),
                icon: ev.timing,
                cardId: ev.cardId,
                logAt: ev.logAt,
            })
            continue
        }
        if (ev.type === "reveal") {
            revealShown = { pid: ev.pid, cardIds: ev.cardIds, turn: view.turn }
            continue
        }
        // VFXキュー有効時は破壊・バウンス等の即時旧バナーを出さず、キューの順番どおり（例：UT判定完了→破壊）に再生する
        if (vfxHandled && (ev.type === "destroy" || ev.type === "returnToHand" || ev.type === "returnToDeck")) {
            continue
        }
        // 召喚・ドロー・デッキ破棄・ブレイヴ残留は演出の列に専用の演出があるので、左上の一言の札は出さない（相手のトラッシュの欄に重なった）
        if (vfxHandled && (ev.type === "summon" || ev.type === "draw" || ev.type === "mill" || ev.type === "braveRemained")) continue
        const text = eventBannerText(ev, view.you)
        if (text === null || !layer) continue
        const banner = document.createElement("div")
        banner.className = `event-banner event-${ev.type}`
        banner.textContent = text // サーバー由来の文字列（cardName等）を含むためtextContentで挿入
        layer.appendChild(banner)
        setTimeout(() => banner.remove(), EVENT_BANNER_DURATION_MS)
    }
    if (newEvents.length > 0) {
        lastEventSeq = newEvents.reduce((max, ev) => Math.max(max, ev.seq), lastEventSeq)
    }
    // 画面更新やVFX待ちで遅延させず、その時点の (turn, phase) を付けて即座に統一キューへ積む
    if (notices.length > 0) enqueueNotices(view, notices)
    flushPendingLeaves(view, vfxHandled)
    effectNoticeEvents = newEvents
    return lifeDamagedPids
}

// 場を離れるイベントを受けたカード。エフェクトは、そのカードが実際に場から無くなった描画で出す
// （破壊のイベントは破壊待機に入った時点で届き、誘発を解決し終えるまで場に残るため。待機から場に残ったら出さない。2026-11-13）
const pendingLeaves = new Map<string, "vanish" | "destroy" | "bounce">()
function flushPendingLeaves(view: GameView, vfxHandled: boolean): void {
    const onField = new Map<string, CardInstance>()
    for (const pid of ["p1", "p2"] as const) {
        const f = view.players[pid].field
        for (const inst of [...f.spirits, ...f.ultimates, ...nexusInstances(view.players[pid]), ...f.combinedBraves, ...(f.magics ?? [])]) onField.set(inst.instanceId, inst)
    }
    for (const [id, kind] of pendingLeaves) {
        const inst = onField.get(id)
        if (inst === undefined) {
            // 描き直す前なので、まだ元のカードの位置が取れる
            if (vfxHandled && !leaveVfxPlayed.has(id)) holdLeavingCard(id, kind)
            else showLeaveGhost(id, kind)
            leaveVfxPlayed.delete(id)
            pendingLeaves.delete(id)
        } else if (!isWaiting(inst)) {
            pendingLeaves.delete(id) // 「フィールドに残る」などで残った
            leaveVfxPlayed.delete(id)
        }
    }
}

// ターン終了が「必ずアタック」で拒否される間の、スマホのボタン内に入れる短い理由（#930 レビュー (a)）。
// validateEndTurn の文言を、2行に収まる短い形にする。知らない形の理由はそのまま返す（CSS の 2行クランプが受ける）。
function shortEndTurnBlockedReason(reason: string): string {
    const mustAttack = /^(.*)は必ずアタックしなければなりません$/.exec(reason)
    if (mustAttack) return tr`${mustAttack[1]!}はアタックが必要`
    if (reason === "このターンは、可能ならば1回以上アタックしなければなりません") return tr`このターンはアタックが1回必要`
    return reason
}

export function render(view: GameView, ui: UiState): void {
    // 支払いモード中はホバーの効果ツールチップを抑制する（上の effectTooltipSuppressed）
    suppressEffectTooltip(ui.paying !== null)
    noteSpectatedView(view)
    const lifeDamagedPids = processNewEvents(view)
    show("lobby", false)
    show("game", true)

    const you = view.you
    const opp: PlayerId = you === "p1" ? "p2" : "p1"
    const spectating = view.spectating === true
    const myTurn = view.turnPlayer === you
    const myMainFree = myTurn && view.phase === "main" && !view.battle
    const isDefender = !!view.battle && battleSides(view).defenderPid === you
    // フラッシュ中で自分が優先権を持つか
    const hasPriority = view.priorityPlayer === you && !spectating
    const inFlash = !!view.battle && view.isFlashTiming && hasPriority
    // 防御側の応答（ブロック・ライフ受け）が可能か：ブロック宣言はフラッシュタイミングの外
    // （フラッシュ①終了後）でのみ行える。優先権の有無は関係ない
    const canDefend = isDefender && !view.isFlashTiming

    // ステータスバー
    const hasRyukiEntaku = view.players[you].field.nexuses.some(n => n.cardId === "BS08-055")
    show("lbl-pay-to-negate", hasRyukiEntaku)
    if (hasRyukiEntaku) {
        ($("chk-pay-to-negate") as HTMLInputElement).checked = view.players[you].payToNegate ?? true
    }

    // エンドステップを数える封印（ルナティックシール）。カードは「デッキの横にコアを置く」と書くが、
    // 置かれたコアは以後どこからも参照されないので、**カウンターとして数だけ出す**
    const locks = view.endStepLocks ?? []
    show("end-step-lock", locks.length > 0)
    if (locks.length > 0) {
        $("end-step-lock").textContent = locks
            .map(l => {
                const whose = sideWord(l.pid === you, tr`自分`)
                const what = l.locks.map(k => lockLabel(k)).join("・")
                return tr`🔒 ${cardName(master(l.cardId))}：${whose}のエンドステップ残り${l.remaining}回（${what}）`
            })
            .join(" / ")
    }

    const turnInfo = $("turn-info")
    turnInfo.textContent = spectating
        ? tr`観戦中 ターン${view.turn}`
        : myTurn
          ? tr`ターン${view.turn}（あなた）`
          : tr`ターン${view.turn}（相手）`
    turnInfo.dataset.turn = myTurn ? "mine" : "opp"
    renderPhaseBar(view)

    // フラッシュ状態の表示（ボーダーとパルス）
    const board = $("board")
    const oppHasFlash = !!view.battle && view.isFlashTiming && !hasPriority
    if (inFlash) {
        board.classList.add("your-priority")
        board.classList.remove("opp-thinking")
        $("btn-pass").classList.add("pulse")
    } else if (oppHasFlash) {
        board.classList.remove("your-priority")
        board.classList.add("opp-thinking")
        $("btn-pass").classList.remove("pulse")
    } else {
        board.classList.remove("your-priority")
        board.classList.remove("opp-thinking")
        $("btn-pass").classList.remove("pulse")
    }

    // 効果解決中の選択待ち（サーバーがresolveChoice以外のアクションを全拒否するため、
    // 自分宛・相手宛を問わず通常の操作ボタンを隠す）
    const pendingChoiceActive = !!view.pendingChoice
    // 「ブレイヴを残す」を押して支払いモードへ入っている間は、選択肢ボタンを出さない
    // （出したままだと押し直して二重に入れてしまう。戻り道は「対象選択をやめる」）
    const payingForChoice = ui.paying?.forBraveKeep !== undefined || ui.paying?.forMeisai !== undefined
    const myPendingChoice =
        view.pendingChoice && view.pendingChoice.pid === view.you && !spectating && !payingForChoice ? view.pendingChoice : null
    const oppPendingChoice =
        view.pendingChoice && (view.pendingChoice.pid !== view.you || spectating) ? view.pendingChoice : null

    // 「お互い、アタックステップは行えず」（ルナティックシール）。サーバーも同じ判定で弾く
    // 先攻1ターン目と第2メインステップにはアタックステップが無い
    show("btn-attack-phase", myMainFree && !pendingChoiceActive && !attackStepUnavailable(view, view.you) && nextStep(view) === "attack")
    // ターン終了ボタンは「必ずアタック」で拒否される間も disabled で出したままにし、
    // サーバーからの理由（validateEndTurn の戻り値そのまま）を近くに一言出す（#926）。
    // title 属性だけにしない（スマホには hover が無い）。
    const endTurnBlockedReason = view.endTurnBlockedReason ?? null
    const showEndTurn = myTurn && !view.battle && (view.phase === "main" || view.phase === "attack") && !pendingChoiceActive
    show("btn-end-turn", showEndTurn)
    const endTurnButton = $("btn-end-turn") as HTMLButtonElement
    // 入れ替わりターンのアタックステップを終える操作は同じボタンを使い、名前だけ「メインへ」にする
    endTurnButton.textContent = view.phase === "attack" && nextStep(view) === "main" ? tr`メインへ` : tr`ターン終了`
    endTurnButton.disabled = endTurnBlockedReason !== null
    // スマホでは理由をボタンの下に足さない（#930 レビュー。375×553 で下端が切れた）。
    // 短い理由を data 属性に入れ、表示は battle-mobile.css の :disabled::after が担う（(a) 案）。
    // PC は従来どおり「ターン終了」＋下の一言。
    if (endTurnBlockedReason !== null) {
        endTurnButton.dataset.reasonShort = shortEndTurnBlockedReason(endTurnBlockedReason)
    } else {
        delete endTurnButton.dataset.reasonShort
    }
    show("end-turn-blocked-reason", showEndTurn && endTurnBlockedReason !== null)
    if (endTurnBlockedReason !== null) $("end-turn-blocked-reason").textContent = endTurnBlockedReason
    show(
        "btn-take-life",
        canDefend && !view.battle?.blockerInstanceId && !pendingChoiceActive && ui.blockTarget === null && blockObligationReason(view, view.you) === null,
    )
    const anyMode =
        ui.targeting !== null || ui.awakenTarget !== null || ui.awakenSoulPick !== null || ui.paying !== null || ui.directedAttack !== null || ui.coAttack !== null || ui.blockTarget !== null || ui.battleSwapSummon !== null || ui.braveSummonSelect !== null || ui.altSummonSelect !== null || ui.combineBrave !== null || ui.kourinSelect !== null || ui.exReductionSelect !== null || ui.soulCoreOnlySelect !== null || ui.extraDiscardPick !== null || ui.magicConfirm !== null || ui.soulSwapSelect !== null || ui.burstResetConfirm !== null || ui.abilitySelect !== null || ui.rebirthConfirm !== null
    // 画面側の選択の途中は出さない（選ぶボタンの隣に並び、押し間違えると優先権を失う）
    show("btn-pass", inFlash && !pendingChoiceActive && !anyMode)
    // 効果による召喚・配置の支払いのシートでは「対象選択をやめる」を出さない（押しても置く数の選択に戻るだけで、「召喚しない」と紛らわしい。#745）。
    // ui.burstResetConfirm（「いいえ」）・ui.abilitySelect（「やめる」）・ui.magicConfirm（「やめる」）も選択肢の中に断るボタンがあるため二重に出さない
    const inEffectSummonSheet = effectSummonSheet(view, ui.paying)
    const inPaySheet = ui.paying?.step !== undefined
    const hasInlineCancel = inEffectSummonSheet || inPaySheet || ui.rebirthConfirm !== null || ui.burstResetConfirm !== null || ui.abilitySelect !== null || ui.magicConfirm !== null || ui.awakenSoulPick !== null || ui.extraDiscardPick?.optional === true
    show("btn-cancel-target", anyMode && !hasInlineCancel)
    $("btn-cancel-target").textContent =
        ui.combineBrave !== null
            ? (ui.combineBrave.exchange ? tr`交換をやめる` : tr`合体をやめる`)
            : ui.kourinSelect !== null
              ? tr`煌臨をやめる`
              : ui.coAttack !== null || ui.blockTarget !== null
                ? tr`やめる`
                : tr`対象選択をやめる`
    // 支払いモードで、これ以上コアを足さなくても成立するときに出す確定ボタン。
    // 代替コスト（手札破棄／デッキ破棄）を「使わない」まま確定したいケースがあるので、
    // コアが足りていても支払いモードへ入る仕様（tryPlay）とセットで必要になる
    show("btn-confirm-pay", ui.paying !== null && ui.paying.step === undefined && payingRemaining(view, ui.paying) === 0)
    show("btn-attack-player", ui.coAttack !== null || (ui.directedAttack !== null && !ui.directedAttack.filter.onlyInstanceIds))
    $("btn-attack-player").textContent =
        ui.coAttack !== null
            ? ui.coAttack.coAttackerInstanceIds.length > 0
                ? tr`これでアタック`
                : tr`1枚でアタック`
            : tr`プレイヤーへアタック`
    // カードから選ぶ欄は、何の効果か・何をするかを自分の中に出すので、案内の帯は重ねない
    const rebirthConfirm = ui.rebirthConfirm !== null && !view.pendingChoice ? rebirthFlashPick(view, ui.rebirthConfirm) : null
    if (rebirthConfirm === null) ui.rebirthConfirm = null
    const cardPick = rebirthConfirm ?? (myPendingChoice && !inPaySheet ? view.cardPick : undefined)
    show("targeting-info", (anyMode && !rebirthConfirm) || (pendingChoiceActive && !cardPick))
    // 任意の召喚・配置の支払い（#743）は、支払いのシートを開いている間も「召喚しない」でやめられるようにする
    const skippable = myPendingChoice ?? (view.pendingChoice?.pid === view.you && view.pendingChoice.effectCostPay ? view.pendingChoice : null)
    // #choice-options に選択肢を出す任意選択（効果発動の確認・オープン/トラッシュ選択等）は、断るボタンを同じ欄の中に並べて外側の「選ばない」と離れないようにする
    const choiceOptionsHasSkip =
        !inPaySheet &&
        myPendingChoice?.optional === true &&
        !myPendingChoice.distributeCores &&
        !myPendingChoice.coreSpread &&
        (cardPick !== undefined ||
            myPendingChoice.kind === "option" ||
            myPendingChoice.renjinSecondBlocker !== undefined ||
            myPendingChoice.blockerDesignate !== undefined)
    const makeInlineSkip = (): HTMLButtonElement | null => {
        if (!choiceOptionsHasSkip || !myPendingChoice) return null
        const skip = document.createElement("button")
        skip.dataset.skipChoice = "1"
        skip.dataset.btnRole = "ghost"
        skip.textContent = trMessage(myPendingChoice.skipLabel ?? declineLabelOf(myPendingChoice))
        return skip
    }
    const appendInlineSkip = (): void => {
        const skip = makeInlineSkip()
        if (!skip) return
        // スマホの2列グリッドで、選択肢ボタン＋断るボタンが偶数個なら断るボタンも半幅にして等幅に並べる
        // （「発動する」半幅・「発動しない」全幅の不揃いを直す。奇数個なら従来どおり全幅で最後の行に置く）
        if ((choiceOptionsEl.querySelectorAll(":scope > button").length + 1) % 2 === 0) skip.classList.add("skip-half")
        choiceOptionsEl.appendChild(skip)
    }
    // シートや選択肢の欄の中に断るボタンを出すときは、外の「選ばない」は出さない（二重になる）
    const inEffectCostPaySheet = inPaySheet && view.pendingChoice?.pid === view.you && view.pendingChoice.effectCostPay !== undefined && ui.paying?.forMeisai !== undefined
    show("btn-skip-choice", skippable?.optional === true && !inEffectSummonSheet && !inEffectCostPaySheet && !choiceOptionsHasSkip)
    // トグル選択では、スキップは「中止」ではなく「これで確定」を意味する（PendingChoice.skipLabel）
    $("btn-skip-choice").textContent = trMessage(skippable?.skipLabel ?? declineLabelOf(skippable))
    const counterView = myPendingChoice?.counter ? choiceCounterView(myPendingChoice.counter) : null
    show("choice-counter", counterView !== null)
    if (counterView) {
        $("choice-counter").textContent = counterView.text
        $("choice-counter").classList.toggle("full", counterView.full)
    }
    // kind:"option"の選択肢ボタンを描画する（myPendingChoiceが自分宛かつoption式のときのみ）。
    // kind:"card"かつcardZone:"trash"のときも同じボタンUIでカード名を並べる
    // （cardZone:"hand"は手札のカード自体をクリックさせるためここには描画しない）
    const choiceOptionsEl = $("choice-options")
    choiceOptionsEl.innerHTML = ""
    choiceOptionsEl.classList.remove("has-choice-scroll")
    if (ui.paying?.step !== undefined) {
        // 召喚・配置の支払い（2段）。選択肢の列に、①コスト／②置くコアの画面を組む
        renderPayStageSheet(view, ui.paying, choiceOptionsEl)
        show("choice-options", true)
    } else if (cardPick) {
        show("choice-options", true) // 横送りの位置を戻すので、見える状態にしてから描く
        renderCardPick(choiceOptionsEl, cardPick)
    } else if (myPendingChoice?.orderPick) {
        // デッキへ戻す順番の選択（#1784）。orderPick があることが唯一の合図で、場・手札・公開ゾーン共通
        renderOrderPick(choiceOptionsEl, myPendingChoice.prompt, myPendingChoice.orderPick, master)
        appendInlineSkip()
        show("choice-options", true)
    } else if (myPendingChoice?.distributeCores) {
        renderCoreAllocSheet(myPendingChoice, ui.coreAlloc ?? {}, ui.coreAllocOpen || window.innerWidth > 768, choiceOptionsEl)
        show("choice-options", true)
    } else if (myPendingChoice?.coreSpread) {
        // コア取り除き spread の内訳ドック（#927。ui/coreSpreadDock.ts）
        renderCoreSpreadDock(view, myPendingChoice, ui, choiceOptionsEl)
        show("choice-options", true)
    } else if (myPendingChoice?.renjinSecondBlocker) {
        // 【連刃】2体目のブロッカー選択：場の候補カードを押して選び、1体で確定できるときは下に「1体でブロックする」を出す
        const first = battlers(view.players[myPendingChoice.renjinSecondBlocker.blockerPid]).find(
            (s) => s.instanceId === myPendingChoice.renjinSecondBlocker?.firstBlockerInstanceId,
        )
        const note = document.createElement("div")
        note.className = "target-choice-note"
        note.textContent = first
            ? tr`1体目：${cardName(master(first.cardId))}（2体目を自分の場から選択）`
            : tr`2体目のブロッカーを自分の場から選択`
        choiceOptionsEl.appendChild(note)
        appendInlineSkip()
        show("choice-options", true)
    } else if (myPendingChoice?.blockerDesignate) {
        // BS31-004-1 ブロッカー指定：相手の場の候補カードを押して選び、任意なら下に「指定しない」を出す
        const info = myPendingChoice.blockerDesignate
        const defBattlers = battlers(view.players[info.defenderPid])
        const pickedNames = info.pickedIds
            .map((id) => defBattlers.find((s) => s.instanceId === id))
            .filter((s): s is CardInstance => s !== undefined)
            .map((s) => cardName(master(s.cardId)))
        const note = document.createElement("div")
        note.className = "target-choice-note"
        note.textContent =
            pickedNames.length > 0
                ? tr`指定済み：${pickedNames.join("・")}（2体目を相手の場から選択）`
                : info.count > 1
                  ? tr`相手の場からブロッカーを指定（${info.count}体まで）`
                  : tr`相手の場からブロッカーを指定（${info.count}体）`
        choiceOptionsEl.appendChild(note)
        appendInlineSkip()
        show("choice-options", true)
    } else if (myPendingChoice && myPendingChoice.kind === "option" && myPendingChoice.stepper) {
        // 増減式（PendingChoice.stepper）：ボタンを options の数だけ並べる代わりに −／＋ で数を決める。
        // 「どれを選ぶか」に意味が無く候補数が多くなりうるもの（トラッシュに置くコアの数）に使う
        const opts = myPendingChoice.options ?? []
        const max = opts.length - 1
        if (ui.stepper === null || ui.stepper > max) ui.stepper = 0
        const value = ui.stepper
        const minus = document.createElement("button")
        minus.dataset.stepper = "-"
        minus.textContent = "−"
        minus.disabled = value <= 0
        const readout = document.createElement("span")
        readout.className = "stepper-value"
        // 数だけの選択肢は「その数 / 最大の数」、文面のある選択肢（置くコアの数など）はその文面を出す。
        // 選択肢が 1 から始まる（置く数を選ぶ）とき、並びの番号を出して1少なく見えていた（2026-12-03 ユーザー指摘：マ・グー）
        const label = opts[value] ?? ""
        readout.textContent = /^\d+$/.test(label) ? `${label} / ${opts[max] ?? ""}` : trMessage(label)
        const plus = document.createElement("button")
        plus.dataset.stepper = "+"
        plus.textContent = "＋"
        plus.disabled = value >= max
        const confirm = document.createElement("button")
        confirm.dataset.option = opts[value] ?? "0"
        confirm.dataset.btnRole = "primary"
        confirm.textContent = tr`決定`
        choiceOptionsEl.append(stepperRow(minus, readout, plus), confirm)
        appendInlineSkip()
        show("choice-options", true)
    } else if (
        myPendingChoice &&
        myPendingChoice.kind === "option" &&
        myPendingChoice.leadOptions !== undefined &&
        (myPendingChoice.options?.length ?? 0) > myPendingChoice.leadOptions
    ) {
        renderLeadOptionsChoice(choiceOptionsEl, myPendingChoice, ui, makeInlineSkip(), (t) => effectInlineHtml(t, escapeHtml))
        show("choice-options", true)
    } else if (myPendingChoice && myPendingChoice.kind === "option") {
        // バーストのあとにコストを払って発揮するかの確認では、発揮する効果の中身を一緒に出す（払うか決めるのに要る。2026-11-25 ユーザー指摘）
        const thenPay = myPendingChoice.burstThenPay
        if (thenPay) {
            const text = document.createElement("div")
            text.className = "choice-effect-text"
            text.innerHTML = effectInlineHtml(`${thenPay.timing === "flash" ? tr`フラッシュ` : tr`メイン`}：${activeEffectPlain(master(thenPay.cardId), { by: "magic", timing: thenPay.timing })}`, escapeHtml, master(thenPay.cardId).colors)
            choiceOptionsEl.appendChild(text)
            // 払えるか・場のコアまで使うことになるかを先に見せる（2026-12-03 ユーザー指摘）
            const reserve = view.players[view.you].reserve
            const pay = document.createElement("div")
            pay.className = "choice-effect-text"
            pay.textContent = reserve >= thenPay.cost
                ? tr`コスト${thenPay.cost}：リザーブのコア${reserve}個で払えます`
                : tr`コスト${thenPay.cost}：リザーブのコアは${reserve}個。足りない${thenPay.cost - reserve}個は場のコアから払います`
            choiceOptionsEl.appendChild(pay)
        }
        for (const [i, opt] of (myPendingChoice.options ?? []).entries()) {
            const b = document.createElement("button")
            b.dataset.option = opt
            // 同時誘発の解決順（triggerOrder）は、カード名だけではどの効果か分からないので
            // 絵・名前・効果文を並べた札にする（2026-11-27 ユーザー指摘）
            const src = myPendingChoice.triggerOrder?.cards?.[i]
            if (src) appendTriggerOrderCard(b, src, view.you)
            else b.innerHTML = effectInlineHtml(trMessage(opt), escapeHtml)
            choiceOptionsEl.appendChild(b)
        }
        appendInlineSkip()
        show("choice-options", true)
    } else if (ui.extraDiscardPick?.optional === true) {
        renderHandPickBar(ui.extraDiscardPick.picked.length, ui.extraDiscardPick.count, choiceOptionsEl)
        show("choice-options", true)
    } else if (ui.magicConfirm) {
        const card = master(ui.magicConfirm.cardId)
        const usageOptions = ui.magicConfirm.options
        const isMagic = card.type === "magic"
        const costOrigin = ui.magicConfirm.fromTegamotoFaceDown ? "tegamotoFaceDown" : ui.magicConfirm.fromTegamoto ? "tegamoto" : undefined
        const cost = effectiveCost(view, view.you, card, false, [], false, !(isMagic && costOrigin !== undefined), false, costOrigin, undefined, isMagic)
        const head = document.createElement("div")
        head.className = "magic-confirm-head"
        const title = document.createElement("div")
        title.className = "magic-confirm-name"
        title.textContent = cardName(card)
        const costEl = document.createElement("div")
        costEl.className = "magic-confirm-cost"
        const baseTotal = isMagic ? card.cost : (flashSummonOwnCost(view, view.you, card.cardId, costOrigin === "tegamoto" ? "tegamoto" : "hand")?.total ?? card.cost)
        if (usageOptions && usageOptions.length > 0) {
            const single = usageOptions.length === 1 ? usageOptions[0] : undefined
            costEl.textContent = single
                ? single.cost !== undefined
                    ? single.cost < baseTotal
                        ? tr`コスト ${single.cost}（軽減後・元 ${baseTotal}）`
                        : tr`コスト ${single.cost}`
                    : tr`手札破棄`
                : usageOptions
                      .map((o) => (o.cost !== undefined ? tr`${trMessage(o.label)}（コスト ${o.cost}）` : tr`${trMessage(o.label)}（手札破棄）`))
                      .join(" ／ ")
        } else {
            costEl.textContent = cost < baseTotal ? tr`コスト ${cost}（軽減後・元 ${baseTotal}）` : tr`コスト ${cost}`
        }
        head.append(title, costEl)
        choiceOptionsEl.appendChild(head)
        if (usageOptions && usageOptions.length > 0) {
            for (const [idx, opt] of usageOptions.entries()) {
                const btn = document.createElement("button")
                btn.dataset.magicConfirmOption = String(idx)
                btn.dataset.btnRole = "primary"
                btn.textContent = trMessage(opt.label)
                choiceOptionsEl.appendChild(btn)
            }
            const cancel = document.createElement("button")
            cancel.dataset.magicConfirm = "cancel"
            cancel.dataset.btnRole = "ghost"
            cancel.textContent = tr`やめる`
            choiceOptionsEl.appendChild(cancel)
        } else if (ui.magicConfirm.fromTegamotoFaceDown) {
            const cancel = document.createElement("button")
            cancel.dataset.magicConfirm = "cancel"
            cancel.dataset.btnRole = "ghost"
            cancel.textContent = tr`閉じる`
            choiceOptionsEl.appendChild(cancel)
        } else if (ui.magicConfirm.summonable) {
            const summon = document.createElement("button")
            summon.dataset.magicConfirm = "summon"
            summon.dataset.btnRole = "primary"
            summon.textContent = tr`召喚する`
            const use = document.createElement("button")
            use.dataset.magicConfirm = "use"
            use.dataset.btnRole = "primary"
            use.textContent = tr`マジックとして使う`
            const cancel = document.createElement("button")
            cancel.dataset.magicConfirm = "cancel"
            cancel.dataset.btnRole = "ghost"
            cancel.textContent = tr`やめる`
            choiceOptionsEl.append(summon, use, cancel)
        } else if (ui.magicConfirm.choosable) {
            const main = document.createElement("button")
            main.dataset.magicConfirm = "main"
            main.dataset.btnRole = "primary"
            main.textContent = tr`メイン効果を使う`
            const flash = document.createElement("button")
            flash.dataset.magicConfirm = "flash"
            flash.dataset.btnRole = "primary"
            flash.textContent = tr`フラッシュ効果を使う`
            const cancel = document.createElement("button")
            cancel.dataset.magicConfirm = "cancel"
            cancel.dataset.btnRole = "ghost"
            cancel.textContent = tr`やめる`
            choiceOptionsEl.append(main, flash, cancel)
        } else {
            const use = document.createElement("button")
            use.dataset.magicConfirm = "use"
            use.dataset.btnRole = "primary"
            use.textContent = tr`使う`
            const cancel = document.createElement("button")
            cancel.dataset.magicConfirm = "cancel"
            cancel.dataset.btnRole = "ghost"
            cancel.textContent = tr`やめる`
            choiceOptionsEl.append(use, cancel)
        }
        show("choice-options", true)
    } else if (ui.abilitySelect) {
        // 起動能力が複数ある個体：1効果1ボタン（#772）。同じカードに起動効果が2つあると
        // 「○○の効果（効果を発動）」が並んで区別できなかった（SD54-009 クシャトリヤ）ので、
        // ボタンに見出し（タイミング）と効果文の本文を出す。節が1つに決まらないものは従来の文言
        const host = [...battlers(view.players[view.you]), ...nexusInstances(view.players[view.you])].find((s) => s.instanceId === ui.abilitySelect?.hostInstanceId)
        if (host) {
            const abilities = activatableAbilities(view, view.you, host)
            const sourceOf = (a: (typeof abilities)[number]) =>
                [...battlers(view.players[view.you]), ...nexusInstances(view.players[view.you]), ...view.players[view.you].field.combinedBraves].find(
                    (s) => s.instanceId === (a.instanceId ?? host.instanceId),
                )
            // 英語の効果文は節の数が合わず別の節が出るため、節の文言は日本語のときだけ使う
            const sections = abilities.map((a) => (lang() === "en" ? null : effectSectionChoiceText(master(sourceOf(a)?.cardId ?? host.cardId), a.effectId)))
            const multiSource = new Set(abilities.map((a) => a.instanceId ?? host.instanceId)).size > 1
            for (const [i, ability] of abilities.entries()) {
                const sourceId = ability.instanceId ?? host.instanceId
                const source = sourceOf(ability)
                const section = sections[i]
                const b = document.createElement("button")
                b.className = "ability-choice"
                b.dataset.abilityPick = sourceId
                b.dataset.effect = ability.effectId
                b.title = trMessage(ability.costLabel)
                if (section === null || section === undefined) {
                    b.textContent = tr`${cardName(master(source?.cardId ?? host.cardId))}の効果（${trMessage(ability.costLabel)}）`
                } else {
                    const head = document.createElement("span")
                    head.className = "ability-choice-head"
                    head.textContent = (multiSource ? `${cardName(master(source?.cardId ?? host.cardId))}：` : "") + trText(section.heading)
                    const body = document.createElement("span")
                    body.className = "ability-choice-body"
                    body.textContent = trText(section.body)
                    b.append(head, body)
                    // 同じ節を指す2効果（BS35-X01：通常コア／[ソウルコア]で払う違いだけ）は支払いの文言で分ける
                    const duplicated = sections.some((s, j) => j !== i && s?.heading === section.heading && s?.body === section.body)
                    if (duplicated) {
                        const cost = document.createElement("span")
                        cost.className = "ability-choice-cost"
                        cost.textContent = trMessage(ability.costLabel)
                        b.appendChild(cost)
                    }
                }
                choiceOptionsEl.appendChild(b)
            }
            const cancel = document.createElement("button")
            cancel.dataset.abilityCancel = "1"
            cancel.textContent = tr`やめる`
            choiceOptionsEl.appendChild(cancel)
            show("choice-options", true)
        }
    } else if (ui.soulCoreOnlySelect) {
        // 《ソウルマジック》: [ソウルコア]だけで使用するか、通常どおり支払うかの2択
        const card = master(ui.soulCoreOnlySelect.cardId)
        const cost = effectiveCost(view, view.you, card)
        const yes = document.createElement("button")
        yes.dataset.soulonly = "yes"
        yes.textContent = tr`[ソウルコア]だけで使用する`
        const no = document.createElement("button")
        no.dataset.soulonly = "no"
        no.textContent = tr`通常どおり支払う（コスト${cost}）`
        choiceOptionsEl.append(yes, no)
        show("choice-options", true)
    } else if (ui.exReductionSelect) {
        const sel = ui.exReductionSelect
        const card = master(sel.cardId)
        if (sel.kind === "exReduction") {
            // 《継召》：まず「する／しない」の2択。するなら対象をカード単位で選ぶ。
            // 同一カードは1ボタンにまとめ、クリックで選ぶ枚数を 0→1→2→…→0 と回す
            const base = effectiveCost(view, view.you, card)
            if (sel.phase === "ask") {
                const yes = document.createElement("button")
                yes.dataset.exAsk = "yes"
                yes.textContent = tr`《継召》で軽減する`
                const no = document.createElement("button")
                no.dataset.exAsk = "no"
                no.textContent = tr`使わない（通常どおりコスト${base}）`
                choiceOptionsEl.append(yes, no)
            } else {
                const picked = exReductionPickedIndices(sel.groups)
                const reduced = effectiveCost(view, view.you, card, false, exReductionSymbolsFor(view, picked))
                for (const [i, g] of sel.groups.entries()) {
                    const b = document.createElement("button")
                    b.dataset.exGroup = String(i)
                    b.textContent = `${cardName(master(g.trashCardId))} `
                    // 選択枚数/トラッシュ内の枚数（手札の枚数バッジと同じ黄色の数字）
                    const countSpan = document.createElement("span")
                    countSpan.className = "ex-trash-count"
                    countSpan.textContent = `${String(g.count)}/${String(g.indices.length)}`
                    b.appendChild(countSpan)
                    if (g.count > 0) b.classList.add("selected")
                    choiceOptionsEl.appendChild(b)
                }
                const confirmEx = document.createElement("button")
                confirmEx.dataset.exConfirm = "1"
                confirmEx.textContent =
                    picked.length > 0 ? tr`決定（コスト${base}→${reduced}）` : tr`使わない（コスト${base}）`
                choiceOptionsEl.appendChild(confirmEx)
            }
        } else if (sel.kind === "flashTrashExclude") {
            // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュからゲームから除外してコストを下げる
            const picked = exReductionPickedIndices(sel.groups)
            const base = effectiveCost(view, view.you, card)
            const reduced = effectiveCost(view, view.you, card, false, undefined, false, true, false, undefined, undefined, false, false, 0, undefined, undefined, picked.length)
            for (const [i, g] of sel.groups.entries()) {
                const b = document.createElement("button")
                b.dataset.exGroup = String(i)
                b.textContent = `${cardName(master(g.trashCardId))} `
                const countSpan = document.createElement("span")
                countSpan.className = "ex-trash-count"
                countSpan.textContent = `${String(g.count)}/${String(g.indices.length)}`
                b.appendChild(countSpan)
                if (g.count > 0) b.classList.add("selected")
                choiceOptionsEl.appendChild(b)
            }
            const confirmEx = document.createElement("button")
            confirmEx.dataset.exConfirm = "1"
            confirmEx.textContent = picked.length > 0 ? tr`決定（${picked.length}/${sel.maxCount}枚・コスト${base}→${reduced}）` : tr`除外せずに召喚（コスト${base}）`
            choiceOptionsEl.appendChild(confirmEx)
        } else {
            // 召喚の追加コスト除外（kind:"summonExtraExclude"：CB06-041）
            const picked = exReductionPickedIndices(sel.groups)
            const pickedCount = extraExcludeDisplayCount(view, view.you, card, picked, sel.requiredCount)
            const satisfied = extraExcludeSatisfies(view, view.you, card, picked, sel.requiredCount)
            for (const [i, g] of sel.groups.entries()) {
                const b = document.createElement("button")
                b.dataset.exGroup = String(i)
                b.textContent = `${cardName(master(g.trashCardId))} `
                const countSpan = document.createElement("span")
                countSpan.className = "ex-trash-count"
                countSpan.textContent = `${String(g.count)}/${String(g.indices.length)}`
                b.appendChild(countSpan)
                if (g.count > 0) b.classList.add("selected")
                choiceOptionsEl.appendChild(b)
            }
            const confirmEx = document.createElement("button")
            confirmEx.dataset.exConfirm = "1"
            confirmEx.disabled = !satisfied
            confirmEx.textContent = tr`決定（${pickedCount}/${sel.requiredCount}枚）`
            choiceOptionsEl.appendChild(confirmEx)
        }
        show("choice-options", true)
    } else if (ui.braveSummonSelect) {
        // ブレイヴの召喚方法。単体（スピリット状態）と、合体先ごとのボタンを並べる
        const single = document.createElement("button")
        single.dataset.braveSummon = "single"
        single.textContent = tr`スピリット状態で召喚`
        choiceOptionsEl.appendChild(single)
        for (const hostId of ui.braveSummonSelect.candidateIds) {
            const host = battlers(view.players[view.you]).find((s) => s.instanceId === hostId)
            if (host === undefined) continue
            const b = document.createElement("button")
            b.dataset.braveSummon = hostId
            // ダイレクトブレイヴは維持コアを置かない（合体状態のLv1は0コア）
            b.textContent = tr`${cardName(master(host.cardId))} に合体`
            choiceOptionsEl.appendChild(b)
        }
        show("choice-options", true)
    } else if (ui.altSummonSelect) {
        // 代替召喚。通常どおり払う道と、ネクサスをデッキの下に戻して払う道を並べる
        const normal = document.createElement("button")
        normal.dataset.altSummon = "normal"
        normal.textContent = tr`通常どおり召喚（コスト${effectiveCost(view, view.you, master(ui.altSummonSelect.cardId))}）`
        choiceOptionsEl.appendChild(normal)
        for (const nexusId of ui.altSummonSelect.candidateNexusIds) {
            const nexus = view.players[view.you].field.nexuses.find((n) => n.instanceId === nexusId)
            if (nexus === undefined) continue
            const b = document.createElement("button")
            b.dataset.altSummon = nexusId
            b.textContent = tr`${cardName(master(nexus.cardId))} をデッキの下に戻して召喚（コストなし）`
            choiceOptionsEl.appendChild(b)
        }
        show("choice-options", true)
    } else if (ui.burstResetConfirm) {
        // すでにセットされているバーストを、新しいカードで上書きしていいかの確認
        const yes = document.createElement("button")
        yes.dataset.burstConfirm = "yes"
        yes.textContent = tr`はい（セットし直す）`
        const no = document.createElement("button")
        no.dataset.burstConfirm = "no"
        no.textContent = tr`いいえ`
        choiceOptionsEl.append(yes, no)
        show("choice-options", true)
    } else if (ui.awakenSoulPick) {
        const normalBtn = document.createElement("button")
        normalBtn.dataset.awakenSoul = "normal"
        normalBtn.textContent = tr`通常コアを動かす`
        const soulBtn = document.createElement("button")
        soulBtn.dataset.awakenSoul = "soul"
        soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}"> ${tr`[ソウルコア]を動かす`}`
        const cancelBtn = document.createElement("button")
        cancelBtn.dataset.awakenSoul = "cancel"
        cancelBtn.dataset.btnRole = "ghost"
        cancelBtn.textContent = tr`やめる`
        choiceOptionsEl.append(normalBtn, soulBtn, cancelBtn)
        show("choice-options", true)
    } else {
        show("choice-options", false)
    }
    // 選択待ちの解決として支払い中（起動効果の召喚コストをフィールドのコアから払う）のときは、
    // 選択待ちの文言ではなく支払いの案内を優先して出す（2026-08-23）
    if (myPendingChoice && ui.paying?.forChoiceCardIndex === undefined) {
        renderPendingChoiceBanner($("targeting-info"), view, myPendingChoice, false)
    } else if (oppPendingChoice) {
        renderPendingChoiceBanner($("targeting-info"), view, oppPendingChoice, true)
    } else if (ui.paying !== null) {
        const remaining = payingRemaining(view, ui.paying)
        // 2段の画面では、代替コスト・肩代わり・破壊払いは①（コスト）だけで選ぶ
        const staged = ui.paying.step !== undefined
        const costExtras = ui.paying.step !== "place"
        const alt = costExtras ? payingAltPay(view, ui.paying) : { kind: null, used: 0, max: 0 }
        // 任意分離（BRAVE.md §6.4）にはコストが無く、置くコアだけなので案内を分ける
        const base =
            staged
                ? payStageHeading(view, ui.paying)
                : ui.paying.forMeisai !== undefined
                ? ui.paying.forMeisai.effectCost
                    ? tr`効果のコスト：残り ${remaining} コア。フィールドのコアを割り当てられます（そのまま確定すればリザーブから払います）`
                    : tr`【迷彩】のコスト：残り ${remaining} コア。フィールドのコアを割り当てられます（そのまま確定すればリザーブから払います）`
                : ui.paying.forAttack !== undefined
                ? tr`アタックのコスト：残り ${remaining} コア。フィールドのコアを割り当てられます（そのまま確定すればリザーブから払います）`
                : ui.paying.forBlock !== undefined
                ? tr`ブロックのコスト：残り ${remaining} コア。フィールドのコアを割り当てられます（そのまま確定すればリザーブから払います）`
                : tr`コアの支払い：残り ${remaining} コア。フィールドのスピリット/アルティメット/ネクサス上のコアを割り当ててください（コストと置くコアのどちらにも使えます）`
        if (alt.kind === "mill" || alt.kind === "reserveOneCore") {
            const on = alt.used > 0
            const btn = alt.kind === "mill" ? tr`デッキを上から${alt.max}枚破棄して払う` : tr`リザーブのコア1個をトラッシュに置いて配置する`
            const note = alt.kind === "mill" ? tr`（コアは置くコアぶんだけ必要です）` : tr`（コストはリザーブ1個だけ必要です）`
            $("targeting-info").innerHTML = `${base}／${tr`配置コストの払い方：`}<button data-altpay="toggle">${on ? "☑" : "☐"} ${btn}</button>${on ? note : ""}`
        } else {
            $("targeting-info").textContent = base
        }
        // リザーブの[ソウルコア]をコスト支払いに使うかの選択（2026-10-05 ユーザー確認: 支払いでプレイヤーが選ぶ）。
        // 置くコアだけの支払い（ブレイヴを残す/分離）と選択待ちの解決では出さない
        const soulInReserve = view.players[view.you].soulCore?.zone === "reserve"
        const soulApplies = !staged && soulInReserve
        if (soulApplies) {
            const useCost = ui.paying.useSoulCore === true
            const useMaintain = ui.paying.placeSoulCore === true
            const need = payingNeed(view, ui.paying)
            const assignedTotal = Object.values(ui.paying.assigned).reduce((a, b) => a + b, 0)
            const reserve = view.players[view.you].reserve
            // 案B-inside: reserveには[ソウルコア]が含まれる。通常コア（reserve-1）だけで足りるかを見る
            const soulRequired = reserve - 1 + assignedTotal < need && reserve + assignedTotal >= need
            // 維持コアを置く支払い（マジック・ダイレクトブレイヴ以外）だけ「維持コアとして置く」を出す
            const payingId = payingCardId(view, ui.paying)
            const placesCores = !payingIsCostOnly(ui.paying) && ui.paying.braveTargetInstanceId === undefined && ui.paying.asMagic !== true && payingId !== undefined && master(payingId).type !== "magic"
            // 選択中のボタンは青い縁でハイライトする（2026-10-06 ユーザー要望）
            const sel = (on: boolean) => (on ? ' class="souluse-selected"' : "")
            const costBtn = `<button data-souluse="cost"${sel(useCost)}>${useCost ? "☑" : "☐"} ${tr`コスト支払いに使う（トラッシュへ）`}</button>`
            const maintainBtn = placesCores ? `<button data-souluse="maintain"${sel(useMaintain)}>${useMaintain ? "☑" : "☐"} ${tr`維持コアとして置く（場のカードの上）`}</button>` : ""
            const noneBtn = `<button data-souluse="none"${sel(!useCost && !useMaintain)}>${!useCost && !useMaintain ? "☑" : "☐"} ${tr`[ソウルコア]を使わない`}</button>`
            if (soulRequired) {
                // [ソウルコア]なしでは支払いが成立しないので「使いますか」とは聞かない。
                // 使う前提の注意表示にして、行き先（コスト/維持コア）だけ選ばせる（2026-10-06 ユーザー確認）
                $("targeting-info").innerHTML +=
                    `<br><b>${tr`[ソウルコア]を使います（通常コアだけでは足りません）:`}</b>` + costBtn + maintainBtn
            } else {
                $("targeting-info").innerHTML += `<br>` + noneBtn + costBtn + maintainBtn
            }
        }
        // kind:"payAssistByExhaust"（BS16-021）：【神速】召喚のとき、疲労させて肩代わりする候補があれば選ばせる（スマホのシート表示中は支払い欄の中に出す）
        const showAssistInInfo = !staged || window.innerWidth > 768
        const shinsokuCandidates = costExtras && showAssistInInfo ? payingShinsokuAssistCandidates(view, ui.paying) : []
        if (shinsokuCandidates.length > 0) {
            const remainCost = payingStageNeeds(view, ui.paying).cost
            const assistCard = payingCardId(view, ui.paying)
            const exactIds = new Set(
                assistCard === undefined
                    ? []
                    : payAssistCandidates(view, view.you, { cardId: assistCard, flash: view.isFlashTiming })
                          .filter((x) => x.exactPerCost === true)
                          .map((x) => x.instanceId),
            )
            const buttons = shinsokuCandidates
                .map((c) => {
                    const inst = [...battlers(view.players[view.you]), ...view.players[view.you].field.nexuses].find((s) => s.instanceId === c.instanceId)
                    const name = inst ? cardName(master(inst.cardId)) : c.instanceId
                    const on = (ui.paying!.shinsokuAssistInstanceIds ?? []).includes(c.instanceId)
                    const over = !on && exactIds.has(c.instanceId) && remainCost <= 0
                    return `<button data-shinsokuassist="${c.instanceId}"${over ? " disabled" : ""}>${on ? "☑" : "☐"} ${tr`${name}を疲労させてコスト${c.discount}までを肩代わり`}</button>`
                })
                .join(" ")
            $("targeting-info").innerHTML += `<br>${buttons}`
        }
        // kind:"summonPayOff"：破壊して召喚コストを払ったものとして扱える個体があれば選ばせる
        const payingCardIdNow = payingCardId(view, ui.paying)
        const payOffOptions = payingCardIdNow === undefined || !costExtras || !showAssistInInfo ? [] : summonPayOffOptions(view, view.you, payingCardIdNow)
        if (payOffOptions.length > 0) {
            const p = view.players[view.you]
            const buttons = payOffOptions
                .map((o) => {
                    const inst = [...battlers(p), ...p.field.combinedBraves].find((s) => s.instanceId === o.targetInstanceId)
                    const name = inst ? cardName(master(inst.cardId)) : o.targetInstanceId
                    const on = ui.paying!.payOffInstanceId === o.targetInstanceId
                    const label =
                        o.payBy === "exhaust"
                            ? o.treatAs === "fullReduction"
                                ? tr`${name}を疲労させて軽減をすべて満たしたものとして扱う`
                                : tr`${name}を疲労させてそのコストぶん支払ったものとして扱う`
                            : o.treatAs === "fullReduction"
                              ? tr`${name}を破壊して軽減をすべて満たしたものとして扱う`
                              : tr`${name}を破壊してそのコストぶん支払ったものとして扱う`
                    return `<button data-payoff="${o.targetInstanceId}">${on ? "☑" : "☐"} ${label}</button>`
                })
                .join(" ")
            $("targeting-info").innerHTML += `<br>${buttons}`
        }
        if (ui.payMode === "manual" && !staged) {
            const need = payingNeed(view, ui.paying)
            const fromField = Object.values(ui.paying.assigned).reduce((a, b) => a + b, 0)
            const fromReserve = Math.max(0, Math.min(view.players[view.you].reserve, need - fromField))
            $("targeting-info").innerHTML +=
                `<br>${tr`リザーブから${fromReserve}個／フィールドから${fromField}個`}` +
                (fromField > 0 ? ` <button data-payreset="1">${tr`割り当てをやり直す`}</button>` : "")
        }
    } else if (ui.awakenTarget !== null) {
        const awakenInst = view.players[view.you].field.spirits.find((s) => s.instanceId === ui.awakenTarget)
        const awakenName = awakenInst ? cardName(master(awakenInst.cardId)) : ""
        const fromReserve = canAwakenFromReserve(view, view.you, awakenInst)
        const head = awakenName ? tr`${awakenName}の【覚醒】` : tr`【覚醒】`
        $("targeting-info").textContent = fromReserve
            ? tr`${head}：コアの移動元にする自分のスピリットまたはリザーブを選んでください`
            : tr`${head}：コアの移動元にする自分のスピリットを選んでください`
    } else if (ui.extraDiscardPick !== null) {
        const { count, picked, cardId, optional } = ui.extraDiscardPick
        const name = cardName(master(cardId))
        $("targeting-info").textContent = optional === true
            ? tr`${name}の召喚：破棄してコストに充てる手札を選んでください（${picked.length}/${count}枚・0枚可）`
            : extraCostExcludes(master(cardId))
              ? tr`${name}の召喚：ゲームから除外する手札を選んでください（${picked.length}/${count}枚）`
              : count > 1
              ? tr`${name}の召喚：破棄する手札を選んでください（${picked.length}/${count}枚）`
              : tr`${name}の召喚：破棄する手札を選んでください`
    } else if (ui.awakenSoulPick !== null) {
        const awakenInst = view.players[view.you].field.spirits.find((s) => s.instanceId === ui.awakenSoulPick!.instanceId)
        const awakenName = awakenInst ? cardName(master(awakenInst.cardId)) : ""
        const fromName = ui.awakenSoulPick.fromInstanceId === AWAKEN_FROM_RESERVE
            ? tr`リザーブ`
            : (() => {
                const src = view.players[view.you].field.spirits.find((s) => s.instanceId === ui.awakenSoulPick!.fromInstanceId)
                return src ? cardName(master(src.cardId)) : tr`スピリット`
            })()
        const head = awakenName ? tr`${awakenName}の【覚醒】` : tr`【覚醒】`
        $("targeting-info").textContent = tr`${head}：${fromName}から動かすコアを選んでください`
    } else if (ui.coAttack !== null) {
        const first = findCombatant(view.players[view.you], ui.coAttack.attackerInstanceId)
        $("targeting-info").textContent = tr`${first ? cardName(master(first.cardId)) : ""}と同時にアタックするスピリットを選んでください`
    } else if (ui.blockTarget !== null) {
        const blocker = findCombatant(view.players[view.you], ui.blockTarget.blockerInstanceId)
        $("targeting-info").textContent = tr`${blocker ? cardName(master(blocker.cardId)) : ""}でブロックする相手を選んでください`
    } else if (ui.directedAttack !== null) {
        $("targeting-info").textContent =
            ui.directedAttack.filter.onlyInstanceIds
                ? tr`指定アタック：指定された相手スピリットを選んでください`
                : tr`指定アタック：アタック対象の相手スピリットを選んでください（またはプレイヤーへアタック）`
    } else if (ui.soulSwapSelect !== null) {
        $("targeting-info").textContent = tr`[ソウルコア]交換：交換相手の自分のスピリット/ネクサスを選んでください（通常コア1個以上が必要）`
    } else if (ui.magicConfirm) {
        const card = master(ui.magicConfirm.cardId)
        const costOrigin = ui.magicConfirm.fromTegamotoFaceDown ? "tegamotoFaceDown" : ui.magicConfirm.fromTegamoto ? "tegamoto" : undefined
        const cost = effectiveCost(view, view.you, card, false, [], false, !(card.type === "magic" && costOrigin !== undefined), false, costOrigin, undefined, card.type === "magic")
        const usageOptions = ui.magicConfirm.options
        $("targeting-info").textContent = usageOptions && usageOptions.length >= 2
            ? tr`${cardName(card)}：${usageOptions.map((o) => o.label).join("／")}から選んでください`
            : ui.magicConfirm.fromTegamotoFaceDown && (!usageOptions || usageOptions.length === 0)
                ? ui.magicConfirm.denial
                    ? tr`${cardName(card)}（コスト${cost}）：${trMessage(ui.magicConfirm.denial)}`
                    : tr`${cardName(card)}（コスト${cost}）：今は使えません`
                : ui.magicConfirm.choosable
                    ? tr`${cardName(card)}（コスト${cost}）：メイン効果とフラッシュ効果のどちらを使うか選んでください`
                    : tr`${cardName(card)}（コスト${cost}）を使いますか？`
    } else if (ui.abilitySelect) {
        $("targeting-info").textContent = tr`起動：使う効果を選んでください`
    } else if (ui.soulCoreOnlySelect) {
        $("targeting-info").textContent = tr`《ソウルマジック》：自分のフィールドに該当色のシンボルがあれば、[ソウルコア]1個だけで使用できます（リザーブ・自分のスピリット/ネクサスの上のどちらでも）`
    } else if (ui.exReductionSelect) {
        const sel = ui.exReductionSelect
        if (sel.kind === "exReduction") {
            $("targeting-info").textContent =
                sel.phase === "ask"
                    ? tr`《継召》：トラッシュのEXシンボルを除外して、コスト${effectiveCost(view, view.you, master(sel.cardId))}を軽減できます`
                    : tr`《継召》：除外するトラッシュのカードを選んでください（同じカードはまとめて1枚のボタンです）`
        } else if (sel.kind === "flashTrashExclude") {
            const card = master(sel.cardId)
            const pickedCount = exReductionPickedIndices(sel.groups).length
            $("targeting-info").textContent = tr`${cardName(card)}の召喚：コストを下げるために除外するトラッシュのカードを選んでください（${pickedCount}/${sel.maxCount}枚まで・0枚でも可）`
        } else {
            const card = master(sel.cardId)
            const pickedCount = extraExcludeDisplayCount(view, view.you, card, exReductionPickedIndices(sel.groups), sel.requiredCount)
            $("targeting-info").textContent = tr`${cardName(card)}の召喚：ゲームから除外するトラッシュのカードを選んでください（${pickedCount}/${sel.requiredCount}枚・押し直すと外せます）`
        }
    } else if (ui.battleSwapSummon) {
        $("targeting-info").textContent = tr`入れ替え召喚：手札に戻す自分のスピリットを選んでください`
    } else if (ui.braveSummonSelect) {
        const name = cardName(master(ui.braveSummonSelect.cardId))
        $("targeting-info").textContent = tr`${name}の召喚：召喚方法を選んでください（スピリット状態／合体した状態）`
    } else if (ui.altSummonSelect) {
        const name = cardName(master(ui.altSummonSelect.cardId))
        $("targeting-info").textContent = tr`${name}の召喚：召喚の方法を選んでください（コストを払う／ネクサスをデッキの下に戻す）`
    } else if (ui.burstResetConfirm) {
        $("targeting-info").textContent = tr`バーストのセット：すでにセットしてあるバーストはトラッシュに置かれます。セットし直しますか？`
    } else if (ui.combineBrave !== null) {
        if (ui.combineBrave.exchange && ui.combineBrave.selfSwapHostId !== undefined) {
            const host = battlers(view.players[view.you]).find((sp) => sp.instanceId === ui.combineBrave!.selfSwapHostId)
            const name = host ? cardName(master(host.cardId)) : ""
            $("targeting-info").textContent = name
                ? tr`交換：交換先のスピリットを選んでください（${name}をもう一度押すと、左右が入れ替わります）`
                : tr`交換：交換先の自分のスピリット／アルティメットを選んでください`
        } else {
            $("targeting-info").textContent = ui.combineBrave.exchange
                ? tr`交換：交換先の自分のスピリット／アルティメットを選んでください`
                : tr`合体：合体先の自分のスピリット／アルティメットを選んでください`
        }
    } else if (ui.kourinSelect !== null) {
        const name = cardName(master(ui.kourinSelect.cardId))
        $("targeting-info").textContent = tr`煌臨（${name}）：煌臨元の自分のスピリットを選んでください`
    } else if (ui.targeting) {
        const cardId = view.players[view.you].hand?.[ui.targeting.handIndex]
        const name = cardId ? cardName(master(cardId)) : ""
        $("targeting-info").textContent = name
            ? ui.targeting.side === "opponent"
                ? tr`${name}：対象にする相手のスピリットを選んでください`
                : tr`${name}：対象にする自分のスピリットを選んでください`
            : ui.targeting.side === "opponent"
              ? tr`対象にする相手のスピリットを選んでください`
              : tr`対象にする自分のスピリットを選んでください`
    } else if (spectating) {
        if (!pendingChoiceActive) {
            const step = spectateStepText(view)
            show("targeting-info", step !== null)
            $("targeting-info").textContent = step ?? ""
        }
    } else if (oppHasFlash) {
        show("targeting-info", true)
        $("targeting-info").textContent = tr`相手がフラッシュタイミングを検討中…`
    } else if (!myTurn && !view.battle && !pendingChoiceActive && !anyMode) {
        show("targeting-info", true)
        $("targeting-info").textContent = tr`相手のターン…`
    }

    // プレイヤー情報（演出待ちのライフ差分が解放されたときにここだけ再描画できるよう最後の状態を持つ）
    lastInfoView = view
    lastInfoUi = ui
    renderInfo("opp-info", view, ui, opp, false, lifeDamagedPids.has(opp))
    renderInfo("my-info", view, ui, you, true, lifeDamagedPids.has(you))

    // フィールド
    saveSpiritScroll()
    renderField("opp-spirits", "opp-nexuses", view, ui, opp, false)
    renderField("my-spirits", "my-nexuses", view, ui, you, !spectating)
    restoreLeavingSlots()
    layoutSpirits()
    revealBattlingSpirits([...attackingIds(view), view.battle?.blockerInstanceId])
    revealTenshinCards(
        [...view.players[opp].field.grandwalkers, ...view.players[you].field.grandwalkers]
            .filter(showsInSpiritZone)
            .map((g) => g.instanceId),
    )
    renderRevealPanel(view)
    renderCardPickWatch(view, () => (revealShown = null))

    // バーストエリア（docs/design/BURST.md）。相手のバーストは常に裏面のみ（cardIdは来ない）
    renderBurst("opp-burst", view, opp, false)
    renderBurst("my-burst", view, you, true)

    // 手札
    renderHand(view, ui)
    renderCardDock(view, ui)

    // 手元ボタン
    const myTegamotoCount = (view.players[you].tegamoto?.length ?? 0) + (view.players[you].tegamotoFaceDownCount ?? 0)
    const oppTegamotoCount = (view.players[opp].tegamoto?.length ?? 0) + (view.players[opp].tegamotoFaceDownCount ?? 0)
    $("btn-my-tegamoto").textContent = tr`手元(${myTegamotoCount})`
    show("btn-my-tegamoto", myTegamotoCount > 0)
    $("btn-opp-tegamoto").textContent = tr`${sideWord(false, "")}の手元(${oppTegamotoCount})`
    show("btn-opp-tegamoto", oppTegamotoCount > 0)

    // 自分のトラッシュのEXシンボル枚数（《継召》の素材）。黄色バッジでボタン右下に、色ごとの内訳も並べる
    const myTrashExCount = view.players[you].trashCards.filter((id) => master(id).symbolEx === true).length
    const trashBtn = $("btn-toggle-trash")
    trashBtn.classList.toggle(
        "usable",
        (view.trashSummonable?.length ?? 0) > 0 || (view.trashDeployable?.length ?? 0) > 0 || (!spectating && (hasUsableTrashAccel(view, you) || hasUsableTrashKourin(view, you) || hasUsableTrashMagic(view, you))),
    )
    const exBadge = trashBtn.querySelector<HTMLDivElement>(".count-badge.ex-badge")
    if (myTrashExCount > 0) {
        const badge = exBadge ?? document.createElement("div")
        badge.className = "count-badge ex-badge"
        badge.textContent = ""
        const total = document.createElement("span")
        total.className = "ex-total"
        total.textContent = `EX${String(myTrashExCount)}`
        badge.appendChild(total)
        // 色別の内訳: 赤紫緑白黄青の順。その色のシンボルを持つEXカードの枚数
        const exByColor = new Map<string, number>()
        for (const id of view.players[you].trashCards) {
            const m = master(id)
            if (m.symbolEx !== true) continue
            for (const c of new Set(onlyColors(m.symbol))) exByColor.set(c, (exByColor.get(c) ?? 0) + 1)
        }
        for (const color of ["red", "purple", "green", "white", "yellow", "blue"]) {
            const count = exByColor.get(color)
            if (count === undefined) continue
            const chip = document.createElement("span")
            chip.className = "ex-color-chip"
            const icon = document.createElement("span")
            icon.className = `sym-icon bg-${color}`
            chip.appendChild(icon)
            chip.appendChild(document.createTextNode(String(count)))
            badge.appendChild(chip)
        }
        if (!exBadge) trashBtn.appendChild(badge)
    } else if (exBadge) {
        exBadge.remove()
    }

    // バトル情報
    renderBattle(view)
    if (ui.blockTarget !== null) show("battle-info", false) // ブロックする相手を選ぶ案内だけにする
    renderSpectateButtons(view)

    // ログ（内容のヒューリスティックでクラスを付与し、視認性を上げる。サーバーの文字列自体は変更しない）
    // 内容が前回と同じなら作り直さない（コア移動のたびに全行を作り直すとちらつく。#1592）
    const logEl = $("log")
    const logKey = view.log.join("\n")
    if (logKey !== lastLogKey) {
        lastLogKey = logKey
        logEl.innerHTML = ""
        for (const line of view.log) {
            const div = document.createElement("div")
            if (lang() === "ja" && cardNameRegex && line.match(cardNameRegex)) {
                const parts = line.split(cardNameRegex)
                for (const part of parts) {
                    const card = cardNameMap.get(part)
                    if (card) {
                        const span = document.createElement("span")
                        span.className = "log-card-name"
                        span.dataset.cardId = card.cardId
                        span.textContent = part
                        div.appendChild(span)
                    } else {
                        div.appendChild(document.createTextNode(part))
                    }
                }
            } else {
                div.textContent = trMessage(line)
            }

            if (line.includes("ターン")) {
                div.className = "log-turn"
            } else if (line.includes("ステップ")) {
                div.className = "log-phase"
            } else if (line.includes("破壊") || line.includes("消滅") || line.includes("ダメージ") || line.includes("ライフ")) {
                div.className = "log-important"
            } else if (line.includes("：")) {
                div.className = "log-effect"
            }
            logEl.appendChild(div)
        }
        logEl.scrollTop = logEl.scrollHeight
    }

    // 勝敗
    if (view.winner) {
        scheduleResultOverlay(spectating ? tr`${view.players[view.winner].name}の勝利` : view.winner === you ? tr`勝利` : tr`敗北`)
    } else {
        cancelResultOverlay()
        show("result-overlay", false)
    }

    // 再描画でホバー中のカードがDOMから外れた場合、ツールチップを消す
    if (currentHoverCard !== null && !document.body.contains(currentHoverCard)) hideEffectTooltip()
    highlightActiveEffectSource(view)
    syncBattleVfx(view, effectNoticeEvents, anyMode || pendingChoiceActive)
    syncEffectNotice(view, effectNoticeEvents)
    effectNoticeEvents = []
}

// 決着の瞬間（最後のライフ減少など）を見せてから勝敗の画面へ移る（2026-12-04 ユーザー指摘：すぐ切り替わって微妙）。
// 演出を切っている設定のときは待たない
const RESULT_OVERLAY_DELAY_MS = 1200
let resultOverlayToken = 0
let resultOverlayPending = false
function cancelResultOverlay(): void {
    resultOverlayToken++
    resultOverlayPending = false
    // 暗転とフェードインのクラスは次の対戦に持ち越さない
    $("board").classList.remove("result-settling")
    $("result-overlay").classList.remove("result-fade-in")
}
function scheduleResultOverlay(message: string): void {
    const reveal = (fade: boolean): void => {
        $("result-overlay").classList.toggle("result-fade-in", fade)
        show("result-overlay", true)
        $("result-message").textContent = message
    }
    if (!isPcVfxEnabled()) return reveal(false)
    // render() は決着後も何度も呼ばれるので、予約済みなら積み直さない
    if (resultOverlayPending || !$("result-overlay").classList.contains("hidden")) return
    resultOverlayPending = true
    const token = ++resultOverlayToken
    // 決着のフレームの演出を再生し終えてから、さらに少し盤面を見せる。
    // 演出は render() の後ろの syncBattleVfx で積まれるので、待ち始めるのは render() が終わってから。
    // 待ちの間は盤面をゆっくり暗くして「決着した」ことを見せる（静止したままだと固まったように見える。2026-12-09 ユーザー指摘）
    window.setTimeout(() => onVfxQueueIdle(() => {
        if (token !== resultOverlayToken) return
        $("board").classList.add("result-settling")
        window.setTimeout(() => {
            if (token !== resultOverlayToken) return
            resultOverlayPending = false
            reveal(true)
        }, RESULT_OVERLAY_DELAY_MS)
    }), 0)
}

// 同時誘発の解決順の札：左にカードの絵、右にカード名（太字）とその効果の文
function appendTriggerOrderCard(
    b: HTMLButtonElement,
    src: { cardId: string; effectId?: string; targetCardId?: string; ownerPid?: PlayerId },
    you: PlayerId,
): void {
    const card = master(src.cardId)
    b.classList.add("trigger-order-card", "tip-card")
    b.dataset.cardId = src.cardId
    const thumb = activeEffectThumb(card, "trigger-order-thumb")
    if (thumb) b.appendChild(thumb)
    const body = document.createElement("span")
    body.className = "trigger-order-body"
    const name = document.createElement("span")
    name.className = "trigger-order-name"
    // どれが相手のスピリットの効果か分かるように、持ち主を名前の前に出す（2026-12-19 ユーザー指摘）
    if (src.ownerPid !== undefined) {
        const owner = document.createElement("span")
        const isOpp = src.ownerPid !== you
        owner.className = `trigger-order-owner${isOpp ? " is-opp" : ""}`
        owner.textContent = isOpp ? tr`相手` : tr`自分`
        name.append(owner, document.createTextNode(cardName(card)))
    } else {
        name.textContent = cardName(card)
    }
    const text = document.createElement("span")
    text.className = "trigger-order-text"
    text.innerHTML = activeEffectHtml(card, { by: "id", effectId: src.effectId })
    body.append(name)
    if (src.targetCardId !== undefined) {
        const target = document.createElement("span")
        target.className = "trigger-order-target"
        target.textContent = tr`対象：${cardName(master(src.targetCardId))}`
        body.append(target)
    }
    body.append(text)
    b.appendChild(body)
}

// ロビー側の表示制御
export function showWaiting(): void {
    show("waiting-message", true)
    // 待機中はボタンの文言を「参加を取り消す」に変えて残す
    const joinBtn = document.getElementById("join-btn")
    if (joinBtn) {
        joinBtn.textContent = tr`やめる`
        joinBtn.classList.add("cancel-mode")
    }
}

export function hideWaiting(): void {
    show("waiting-message", false)
    // ボタンの文言を元に戻す
    const joinBtn = document.getElementById("join-btn")
    if (joinBtn) {
        joinBtn.textContent = tr`入る`
        joinBtn.classList.remove("cancel-mode")
    }
}

export function showToast(message: string): void {
    const toast = $("toast")
    toast.textContent = trMessage(message)
    toast.classList.remove("hidden")
    window.setTimeout(() => toast.classList.add("hidden"), 2500)
}

// ---- 効果テキストのツールチップ（PC: ホバー / スマホ: 長押し） ----
// カード内の .effect-text は高さ制限で見切れるため、カード全体にカーソルを合わせると
// カード名＋効果全文をカードの上（入らなければ下）に重ねて表示する。
// カードは再描画のたびに作り直されるため、document への委譲で拾う。



// −・数・＋ を1行にまとめる。選択肢の列はボタンを1つずつ縦に積むので、ばらばらに入れるとスマホで−だけが見えて残りが画面の外に出た
function stepperRow(...items: HTMLElement[]): HTMLElement {
    const row = document.createElement("div")
    row.className = "stepper-row"
    row.append(...items)
    return row
}
