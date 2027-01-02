// GameState / PlayerState の状態生成・更新の土台
import { isOnlyColor } from "../../../shared/rules/level"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { attackingIds, battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import { takeFromTrash } from "./zones/trash"
import { deckFaceUpEntries, onDeckRemoveAt, onDeckRemoveTop } from "./zones/deckFaceUp"
import { recordEffectDraw } from "./effectDrawStreak"
import { keepSlotOnChoice, keepSlotOnFrame } from "./magic/slot"
import { isGrantedEffectStillActive } from "./keywords/souha"
import { isSelfEntryStillActive } from "./entryBinding"
import { currentRecordScope, newRecordScope, recordTargets } from "./record"
import { costRemovalAllowedOn, costSpendableOn } from "./coreGate"
import { summonConditionIgnoreNeedsSoulCore, summonConditionMet } from "./summonGate"
import { validateEndTurn } from "./RuleValidator"
import { trashSummonableIndices } from "./trashSummon"
import { trashDeployableIndices } from "./setNexus"
import { flashRebirthOptions } from "./rebirth"
import { notifyUnsealDraw } from "./creationStone/unseal"
import { computeHandUseDenials } from "./handUseDenials"
import { noteCoverage, noteInstance } from "../../../shared/coverage"
import { globalConstraintsOf } from "../../../shared/rules/summonGate"
import { japanMonthDay } from "../../../shared/rules/dateRange"
import { deckCopyLimit, MAX_COPIES } from "../../../shared/deckLimit"
import { cardPickViewFor } from "./cardPickView"
import { choiceEffectDefId, resolvingEffectDefId } from "./effectNotice"
import { finishAttackOwnSideBattle } from "./attackOwnSide"
import { countOf } from "./count"
import type {
    BattleState,
    CardData,
    CardInstance,
    CardPickView,
    CardType,
    Color,
    DeckSpec,
    GameState,
    GameView,
    OpponentPendingChoice,
    PendingChoice,
    PlayerId,
    PlayerState,
    PlayerView,
    ResumeFrame,
    TriggerRecollect,
    Viewer,
} from "../type"
import {
    DECK_MIN_SIZE,
    INITIAL_HAND,
    INITIAL_LIFE,
    INITIAL_RESERVE,
} from "../../../data/constants"
import { loadReleasedCards } from "../../../data/loadCards"
import { loadAllBanlists } from "../../../data/loadBanlists"
import { DECK_RECIPES, TEST_DECK_RECIPES } from "../../../data/constants"
// 注意（循環importについて）: EffectModules.ts は本ファイルの関数を多数importしているため、
// ここで EffectModules.ts から import すると相互参照になる。ただし双方とも関数宣言のみで
// トップレベルで呼び出し合うことはなく（呼び出しは対戦処理中＝両モジュールの読み込み完了後）、
// CommonJS の循環require（関数宣言はホイストされ、モジュール読み込み完了時点で exports に
// 反映されている）で安全に動作する。fireFieldEventTriggers（相手ドロー時の誘発）を draw() から
// 呼ぶために必要
import { revertAttackStepNexusAsSpirit } from "./PhaseManager"
import { emitEvent, fireFieldEventTriggers, fireTrigger, notifyHandGained, refreshLevelAsOverrides, resolveAction } from "./EffectModules"
// アタック時・ブロック時の集め直し（#1090）で、宣言時の収集をそのまま呼び直すため。
// 双方とも関数宣言のみの相互参照（EffectModules と同じ理由で安全）
import { collectAttackTriggers } from "./attackDeclared"
import { collectBlockTriggers } from "./blockDeclared"
import type { CollectedTrigger } from "./blockDeclared"
import { isTokenCard, setCardLookup } from "../../../shared/cardDb"
import { deckCardNameKey, isBackFace, splitDeckName } from "../../../shared/rules/cardFace"
import { checkRegulation, NO_REGULATION, setBanlists, type Regulation } from "../../../shared/rules/regulation"
import { startCoverageIfRequested } from "./coverageRecorder"
import { applyDeckPolicy } from "./deckPolicy"
import { drawHandTriggersSuppressedFor } from "../../../shared/rules/drawTriggerGate"
import { handGainCapRemaining, handGainDenial, recordEffectHandGain } from "./handGate"
import { opponentHandLimitFor } from "../../../shared/rules/handGate"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
// 共有ルール層（shared/）へ移設。currentLevel / countSymbols は本ファイル経由で多数 import されているため
// 再エクスポートで名前を残す
import { attackStepEndBlockedByEffect } from "../../../shared/rules/attackStepGate"
import { battlers, bravesOf, countSymbols, currentLevel, effectDrawCapFor, hasGlobalConstraint, timedPlayerRules } from "../../../shared/rules"
export { countSymbols, currentLevel }

// ---- カードマスターデータの読み込み ----

// 弾ごとに分割された data/cards/BS0N.json をまとめて読む（data/loadCards.ts 参照）。
// 読み込んだ時点で禁止・制限の適用ポリシー（deckPolicy.ts）を通す。データ側の
// limited / limitCount は Wiki 由来の事実なので消さず、実際に効かせるかはあちらで決める
export const ALL_CARDS: CardData[] = loadReleasedCards().map(applyDeckPolicy).map(splitDeckName)

export const CARD_DB: Map<string, CardData> = new Map(
    ALL_CARDS.map((c) => [c.cardId, c]),
)
const EFFECT_CARD: Map<string, string> = new Map(ALL_CARDS.flatMap((c) => c.effects.map((e) => [e.id, c.cardId] as const)))
startCoverageIfRequested(CARD_DB)

export function getCard(cardId: string): CardData {
    const card = CARD_DB.get(cardId)
    if (!card) throw new Error(`カードが見つかりません: ${cardId}`)
    return card
}

// 共有ルール層（shared/）へカードマスタ参照を注入する。
// shared/ は node:fs を使えないため、サーバー側の getCard をここで渡す
setCardLookup(getCard)

// 時代ごとの禁止・制限データ（#1292）。Worker では loadBanlists が GET /api/banlist への差し替えになる
setBanlists(loadAllBanlists())

// ---- ユーティリティ ----

let instanceSeq = 0

// instanceId と同じ通し番号を1つ進めて返す（ソウルコアが置かれた時点の刻印用。#1348）。
// 個体の生成と時点の刻印が同じ物差しで比べられるよう、採番をここに一本化する
export function nextInstanceSeq(): number {
    instanceSeq += 1
    return instanceSeq
}

export function createInstance(
    cardId: string,
    turn: number,
    cores: number,
    // この個体の召喚経路（CardInstance.summonedBy。"summon"=通常GameAction召喚／"fchange"=【Fチェンジ】／
    // "freeEffect"=その他の効果による無償召喚。未指定=記録なし）
    summonedBy?: string,
    summonedFrom?: CardInstance["summonedFrom"],
): CardInstance {
    noteInstance(cardId)
    instanceSeq += 1
    // self:true の summonExhausted はどの召喚経路でも効かせたいので、全経路が通るここで見る。
    // ⚠️ 召喚以外の createInstance（デバッグ配置等）でも疲労状態になる
    const exhaustedOnSummon = getCard(cardId).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "summonExhausted" && e.constraint.self === true)
    return {
        instanceId: `inst-${String(instanceSeq).padStart(6, "0")}`,
        cardId,
        cores,
        isRested: exhaustedOnSummon,
        summonedTurn: turn,
        ...(summonedBy !== undefined ? { summonedBy } : {}),
        ...(summonedFrom !== undefined ? { summonedFrom } : {}),
        tempBpBuff: 0,
        immuneToOpponentThisTurn: false,
        blockConstraintNegatedThisTurn: false,
        tempAlsoCosts: [],
        timedColors: [],
    }
}

export function shuffle<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const a = array[i] as T
        array[i] = array[j] as T
        array[j] = a
    }
    return array
}

// ---- デッキ検証・構築 ----

// カスタムデッキの内容を検証する。問題があれば日本語のエラーメッセージ、なければ null を返す
// 検証項目: cardId の実在 / 枚数が正の整数 / 合計40枚以上 /
// 同名（カード名で合算）min(3, limitCount)枚まで（制限カードはlimitCountで3枚未満に絞る） / 禁止カード不可 /
// 対戦の条件（from・to・banlist）は shared/rules/regulation.ts（#1292・#1483）。
// 既定は制限なしで、その経路は従来どおり（禁止はケルル・ベロスとトークンだけ。deckPolicy.ts）
export function validateDeckCards(cards: Record<string, number>, regulation: Regulation = NO_REGULATION): string | null {
    let total = 0
    const byName = new Map<string, number>()
    const displayByName = new Map<string, string>()
    const nameLimit = new Map<string, number>()
    for (const [cardId, count] of Object.entries(cards)) {
        const card = CARD_DB.get(cardId)
        if (!card) return `存在しないカードIDが含まれています: ${cardId}`
        if (isBackFace(card)) return `裏面のカードはデッキに入れられません: ${card.name}（${cardId}）`
        if (typeof count !== "number" || !Number.isInteger(count) || count < 1) {
            return `枚数が不正です: ${cardId} → ${String(count)}`
        }
        // banlist なしは範囲の指定があってもケルル・ベロスを禁止する（このサイトのふだんの禁止）。
        // banlist ありのときは改定の一覧だけが正（ケルル・ベロスも一覧に無ければ入る）。トークンは条件によらず不可
        if (card.limited && (!regulation.banlist || isTokenCard(cardId))) {
            return `禁止カードは入れられません: ${card.name}（${cardId}）`
        }
        total += count
        const key = deckCardNameKey(card)
        byName.set(key, (byName.get(key) ?? 0) + count)
        if (!displayByName.has(key)) displayByName.set(key, card.deckName ?? card.name)
        const limit = deckCopyLimit(card)
        nameLimit.set(key, Math.min(nameLimit.get(key) ?? Infinity, limit))
    }
    for (const [key, count] of byName) {
        const limit = nameLimit.get(key) ?? MAX_COPIES
        if (count > limit) {
            return `同名カードは${limit}枚までです: ${displayByName.get(key) ?? key}（${count}枚）`
        }
    }
    const regulationError = checkRegulation(cards, regulation)
    if (regulationError) return regulationError
    // デッキは**40枚以上**（ちょうど40枚ではない。2026-08-16 ユーザー指摘）。
    // 上限は設けない：構築済みデッキにも42枚のものがある（SD04 ジーク進化レボリューション）
    if (total < DECK_MIN_SIZE) {
        return `デッキは${DECK_MIN_SIZE}枚以上必要です（現在${total}枚）`
    }
    return null
}

// レシピのキーまたはカスタムカードリストからデッキ（cardId の配列）を構築する
export function buildDeck(spec: DeckSpec): string[] {
    let cards: Record<string, number>
    if (typeof spec === "string") {
        const recipe = DECK_RECIPES[spec] ?? TEST_DECK_RECIPES[spec]
        if (!recipe) throw new Error(`デッキレシピが見つかりません: ${spec}`)
        cards = recipe.cards
    } else {
        cards = spec
    }
    const deck: string[] = []
    for (const [cardId, count] of Object.entries(cards)) {
        getCard(cardId) // 存在チェック
        for (let i = 0; i < count; i++) deck.push(cardId)
    }
    return shuffle(deck)
}

// ---- ゲーム状態の生成 ----

function createPlayer(id: PlayerId, name: string, deckSpec: DeckSpec, soulCore = false): PlayerState {
    const deck = buildDeck(deckSpec)
    const hand = deck.splice(0, INITIAL_HAND)
    return {
        id,
        name,
        life: INITIAL_LIFE,
        reserve: INITIAL_RESERVE,
        trashCores: 0,
        deckSideCores: 0,
        count: 0,
        deck,
        hand,
        trashCards: [],
        excludedCards: [],
        tegamoto: [],
        tegamotoFaceDown: [],
        kimeraCards: [],
        field: { spirits: [], ultimates: [], nexuses: [], grandwalkers: [], creationStones: [], combinedBraves: [], magics: [] },
        turnVirtualInstances: [],
        battleVirtualInstances: [],
        gameVirtualInstances: [],
        burst: null,
        burstSet: false,
        oracleMode: "auto",
        burstSetThisTurn: false,
        // 2026-12-13 ユーザー決定：どちらかのデッキに効果文に「ソウルコア」を含むカードがあるときだけ有効（matchSetup で判定。「[ソウルコア]以外」とだけ書くカードは数えない）。
        // 有効にするときもリザーブ総数は INITIAL_RESERVE（4個）のまま、内訳が通常コア3個＋ソウルコア1個になる（SOULCORE.md §3）
        soulCore: soulCore ? { zone: "reserve" } : null,
    }
}

// first＝先攻。実対戦は index.ts の startGame がランダムに決めて渡す（テストは既定の p1）
export function createGame(
    gameId: string,
    names: Record<PlayerId, string>,
    decks: Record<PlayerId, DeckSpec>,
    first: PlayerId = "p1",
    options?: { soulCore?: boolean },
): GameState {
    const soulCore = options?.soulCore === true
    const state: GameState = {
        gameId,
        matchDate: japanMonthDay(),
        turn: 1,
        turnPlayer: first,
        phase: "start",
        priorityPlayer: first,
        isFlashTiming: false,
        flashCount: 0,
        battle: null,
        players: {
            p1: createPlayer("p1", names.p1, decks.p1, soulCore),
            p2: createPlayer("p2", names.p2, decks.p2, soulCore),
        },
        log: [],
        winner: null,
        endAttackStepAfterBattle: false,
        swappedStepsPid: null,
        timedEffects: [],
        endStepLocks: [],
        attacksThisTurn: 0,
        blocksThisTurn: 0,
        lastDestroyedNexus: null,
        lastBattleDestroyedCores: 0,
        lastBattleBlockerTrashCost: 0,
        lastBattleDestroyedLevel: 0,
        lastBattleDestroyedColors: [],
        lastBattleDestroyedFamilies: [],
        lastOpponentSpiritDestroyedFamilies: [],
        lastBattleDestroyedBp: 0,
        lastBattleDestroyedCost: 0,
        bofuExhaustedThisBattle: [],
        pendingChoice: null,
        resumeStack: [],
        resumeInsertAt: 0,
        drawStepSkipped: false,
        coreStepSkipped: false,
        interactiveTargets: false,
        events: [],
        eventSeq: 0,
        magicUsedThisTurn: { p1: 0, p2: 0 },
        accelUsedThisTurn: { p1: 0, p2: 0 },
        millCountThisTurn: { p1: 0, p2: 0 },
        coreGainCountThisTurn: { p1: 0, p2: 0 },
        coreGainCountByEffect: {},
        grandwalkerCoreGainThisTurn: {},
        millCountThisTurnMutual: { p1: 0, p2: 0 },
    }
    // 生成直後のフィールド（初期状態では通常空だが将来拡張に備えて）にもレベル置換を反映しておく
    refreshLevelAsOverrides(state)
    return state
}

// ---- 状態更新のヘルパー ----

export function opponentOf(pid: PlayerId): PlayerId {
    return pid === "p1" ? "p2" : "p1"
}

// 召喚中のスピリットの維持コアとして確保済みで、まだリザーブから引かれていない数（#771）。
// 確保額は doSummon が積む placeSummon フレームの reserveDelta そのものなので、
// 一時フィールドに写さず再開スタックから読む（フレームが消化されれば確保も消える）。
// 召喚を行っているプレイヤー以外の支払いには関係しない
export function committedSummonReserve(state: GameState, pid: PlayerId): number {
    let total = 0
    for (const frame of state.resumeStack) {
        if (frame.kind === "placeSummon" && frame.pid === pid) total += frame.reserveDelta
    }
    return total
}

export function log(state: GameState, message: string): void {
    state.log.push(message)
}

// コア数の不変条件（#2399）: リザーブ等が負になったら0に戻して対戦を続けられるようにする
// （負のまま残ると支払い表示まで壊れる）。本来は割る経路自体を直すのが正で、これは最後の網。
// 操作名は内部の言葉なので対戦者のログには出さず、console.error だけに残す。
// smoke（BS_DEBUG_CHECKS=1）では直すと負の値が隠れるので、直さず記録してテストを落とす
// （checkNoMutationAfterSuspend と同じ形。記録は helpers が集計する）
let negativeCoreProblems: string[] = []

export function takeNegativeCores(): string[] {
    const found = negativeCoreProblems
    negativeCoreProblems = []
    return found
}

// ソウルコアの不変条件（docs/design/SOULCORE.md 案B-inside）:
// 数値には[ソウルコア]が含まれるため、ポインタが指す場所の数値が1以上であること＋
// 個体の実在を検査する。
export function soulCoreMismatch(state: GameState): string | null {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        const soul = p.soulCore
        if (soul === null) continue
        if (soul.zone === "reserve") {
            if (p.reserve < 1) return `${pid}の[ソウルコア]がリザーブを指しているのにリザーブが空`
            continue
        }
        if (soul.zone === "trash") {
            if (p.trashCores < 1) return `${pid}の[ソウルコア]がトラッシュを指しているのにトラッシュコアが空`
            continue
        }
        // 除外（ソウルドライブ）はどのゾーンの数値にも含まれない
        if (soul.zone === "removed") continue
        // ライフ（【封印】Q988）はライフの数に含まれる
        if (soul.zone === "life") {
            if (p.life < 1) return `${pid}の[ソウルコア]がライフを指しているのにライフが空`
            continue
        }
        const insts = p.field
        const inst =
            insts.spirits.find((s) => s.instanceId === soul.instanceId) ??
            insts.ultimates.find((u) => u.instanceId === soul.instanceId) ??
            nexusInstances(p).find((n) => n.instanceId === soul.instanceId) ??
            insts.combinedBraves.find((b) => b.instanceId === soul.instanceId)
        if (!inst) return `${pid}のソウルコアが場にいない個体 ${soul.instanceId} を指している`
        if (inst.cores < 1) return `${pid}の[ソウルコア]が載った ${soul.instanceId} のコア数が0`
        // 個体ミラーの写し（soulCoreOn）はポインタと一致していなければならない（levelOfの真界放免除が読む）。
        // 逆方向（写しだけ立っている）は確認しない: 相手の[ソウルコア]が自分の個体に載る場合があるため
        if (inst.soulCoreOn !== true) return `${pid}の[ソウルコア]が載った ${soul.instanceId} に soulCoreOn が立っていない`
    }
    return null
}

// 操作の前は合っていた[ソウルコア]の所在が、操作の後にずれていたら落とす（盤面を手で組んだテストの、初めからのずれは数えない）
let soulCoreOkAtEntry = false

export function clampNegativeCores(state: GameState, actionType: string): void {
    const fix = (problem: string, apply: () => void): void => {
        console.error(`[core-invariant] ${problem}（操作: ${actionType}）`)
        if (DEBUG_CHECKS) negativeCoreProblems.push(`${problem}（操作: ${actionType}）`)
        else apply()
    }
    if (DEBUG_CHECKS && soulCoreOkAtEntry) {
        const mismatch = soulCoreMismatch(state)
        if (mismatch !== null) negativeCoreProblems.push(`${mismatch}（操作: ${actionType}）`)
    }
    for (const pid of ["p1", "p2"] as const) {
        const p = state.players[pid]
        const zones: [string, "reserve" | "trashCores" | "life"][] = [["リザーブ", "reserve"], ["トラッシュのコア", "trashCores"], ["ライフ", "life"]]
        for (const [name, key] of zones) {
            if (p[key] < 0) fix(`${pid}の${name}が${p[key]}になった`, () => { p[key] = 0 })
        }
        for (const inst of [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves]) {
            if (inst.cores < 0) fix(`${pid}の${inst.cardId}のコアが${inst.cores}になった`, () => { inst.cores = 0 })
        }
    }
}

// ── 中断と再開（docs/design/RESUME_STACK.md）──────────────────────────────
// 中断を開始する。**pendingChoice を立てる箇所はすべてここを通す**。
// ここが唯一の入口であることで、再開スタックの挿入境界（resumeInsertAt）のリセットを
// 1箇所に集約できる（各所で書き忘れると解決順が壊れる）
// 誘発1件を解決する間だけ GameState.waitingEvent を誘発の出来事に合わせ、終わったら戻す。
// 入れ子で起きた別の誘発は、自分の値で上書きする
export function withWaitingEvent<T>(state: GameState, event: string | undefined, run: () => T): T {
    const outer = state.waitingEvent
    setWaitingEvent(state, event)
    try {
        return run()
    } finally {
        setWaitingEvent(state, outer)
    }
}

export function setWaitingEvent(state: GameState, event: string | null | undefined): void {
    if (event) state.waitingEvent = event
    else delete state.waitingEvent
}

export function suspend(state: GameState, choice: PendingChoice): void {
    const src = state.currentEffectSource
    const withSource: PendingChoice =
        src !== undefined && choice.effectSource === undefined && (src.type !== undefined || src.colors !== undefined || src.instanceId !== undefined || src.usedVia !== undefined || src.paidWithSoulCore === true || src.soulCoreAtLeave === true || src.treatOwnLifeAs !== undefined || src.burstTrackId !== undefined || src.fromGrandwalkerSkill !== undefined || src.denyBurstEffect !== undefined || src.unpreventableByOpponent === true)
            ? { ...choice, effectSource: { ...(src.type !== undefined ? { type: src.type } : {}), ...(src.colors !== undefined ? { colors: src.colors } : {}), ...(src.instanceId !== undefined ? { instanceId: src.instanceId } : {}), ...(src.usedVia !== undefined ? { usedVia: src.usedVia } : {}), ...(src.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(src.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}), ...(src.treatOwnLifeAs !== undefined ? { treatOwnLifeAs: src.treatOwnLifeAs } : {}), ...(src.burstTrackId !== undefined ? { burstTrackId: src.burstTrackId } : {}), ...(src.fromGrandwalkerSkill !== undefined ? { fromGrandwalkerSkill: src.fromGrandwalkerSkill } : {}), ...(src.denyBurstEffect !== undefined ? { denyBurstEffect: src.denyBurstEffect } : {}), ...(src.unpreventableByOpponent === true ? { unpreventableByOpponent: true as const } : {}) } }
            : choice.effectSource !== undefined && ((src?.usedVia !== undefined && choice.effectSource.usedVia === undefined) || (src?.paidWithSoulCore === true && choice.effectSource.paidWithSoulCore === undefined) || (src?.soulCoreAtLeave === true && choice.effectSource.soulCoreAtLeave === undefined) || (src?.treatOwnLifeAs !== undefined && choice.effectSource.treatOwnLifeAs === undefined) || (src?.burstTrackId !== undefined && choice.effectSource.burstTrackId === undefined) || (src?.fromGrandwalkerSkill !== undefined && choice.effectSource.fromGrandwalkerSkill === undefined) || (src?.denyBurstEffect !== undefined && choice.effectSource.denyBurstEffect === undefined) || (src?.unpreventableByOpponent === true && choice.effectSource.unpreventableByOpponent === undefined))
              ? { ...choice, effectSource: { ...choice.effectSource, ...(src?.usedVia !== undefined && choice.effectSource.usedVia === undefined ? { usedVia: src.usedVia } : {}), ...(src?.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(src?.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}), ...(src?.treatOwnLifeAs !== undefined ? { treatOwnLifeAs: src.treatOwnLifeAs } : {}), ...(src?.burstTrackId !== undefined ? { burstTrackId: src.burstTrackId } : {}), ...(src?.fromGrandwalkerSkill !== undefined && choice.effectSource.fromGrandwalkerSkill === undefined ? { fromGrandwalkerSkill: src.fromGrandwalkerSkill } : {}), ...(src?.denyBurstEffect !== undefined && choice.effectSource.denyBurstEffect === undefined ? { denyBurstEffect: src.denyBurstEffect } : {}), ...(src?.unpreventableByOpponent === true ? { unpreventableByOpponent: true as const } : {}) } }
              : choice
    const withCard: PendingChoice = src?.cardId !== undefined && withSource.sourceCardId === undefined ? { ...withSource, sourceCardId: src.cardId } : withSource
    const withBurst: PendingChoice = src?.burst && src.cardId !== undefined && withCard.burst === undefined ? { ...withCard, burst: { pid: src.pid, cardId: src.cardId } } : withCard
    const withActivated: PendingChoice = src?.alreadyActivated === true ? { ...withBurst, alreadyActivated: true } : withBurst
    const withScope = state.recordScope !== undefined && withActivated.recordScope === undefined ? { ...withActivated, recordScope: state.recordScope } : withActivated
    const withLeave: PendingChoice = state.waitingEvent !== undefined && withScope.waitingEvent === undefined ? { ...withScope, waitingEvent: state.waitingEvent } : withScope
    const withEffect: PendingChoice = src?.effectId !== undefined && withLeave.effectId === undefined ? { ...withLeave, effectId: src.effectId } : withLeave
    const defId = withEffect.effectDefId ?? src?.effectDefId ?? state.resumeEffectDefId
    delete state.resumeEffectDefId
    const withDef: PendingChoice = defId !== undefined ? { ...withEffect, effectDefId: defId } : withEffect
    const withSlot = keepSlotOnChoice(state, withDef)
    state.pendingChoice = state.flashEffect && withSlot.flashEffect === undefined ? { ...withSlot, flashEffect: true } : withSlot
    // 新しい中断の始まり。ここから積まれるフレームは、既にスタックにある古いフレームより前に入る
    state.resumeInsertAt = 0
    if (DEBUG_CHECKS) suspendFingerprint = boardFingerprint(state)
}

// ── 中断中の盤面変更ガード（検査用。RESUME_STACK.md §5）──────────────────
// 「中断したのに処理を続けた」書き忘れを、静かな二重適用ではなく**赤にする**ための検査。
// 中断した時点の盤面を覚えておき、handleAction を抜ける時点でまだ中断中なら、
// その間に盤面が変わっていないことを確かめる（中断後は何も起きないのが契約）。
//
// 環境変数 BS_DEBUG_CHECKS=1 のときだけ働く（本番の対戦では計算しない）
const DEBUG_CHECKS = process.env.BS_DEBUG_CHECKS === "1"
let suspendFingerprint: string | null = null
let mutationAfterSuspend: string[] = []

// 盤面の要約。ゾーンの枚数とコア数だけを見る（並び順・インスタンスの中身までは追わない）
function boardFingerprint(state: GameState): string {
    const parts: string[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        parts.push(
            `${p.deck.length},${p.hand.length},${p.trashCards.length},${p.tegamoto.length},${p.tegamotoFaceDown.length},${p.kimeraCards.length}`,
            `${battlers(p).length},${nexusInstances(p).length}`,
            `${p.life},${p.reserve},${p.trashCores},${p.deckSideCores}`,
            [...battlers(p), ...nexusInstances(p)].map((i) => `${i.instanceId}:${i.cores}`).join("|"),
        )
    }
    parts.push(String(state.revealedCards?.cardIds.length ?? 0))
    return parts.join("/")
}

// handleAction の**入口**から呼ぶ。すでに中断中なら、そこを新しい基準にし直す。
// これで「handleAction を経由しない変更」（smoke が resolveAction を直接呼ぶ書き方）が
// 対象外になる。実対戦では選択待ち中に resolveChoice 以外は拒否されるので、
// エンジンの責任範囲は「1回の handleAction の中で中断後に動かないこと」に限られる
export function noteHandleActionEntry(state: GameState): void {
    if (!DEBUG_CHECKS) return
    suspendFingerprint = state.pendingChoice ? boardFingerprint(state) : null
    soulCoreOkAtEntry = soulCoreMismatch(state) === null
}

// handleAction の出口から呼ぶ。中断中に盤面が変わっていたら記録する
export function checkNoMutationAfterSuspend(state: GameState): void {
    if (!DEBUG_CHECKS) return
    if (state.pendingChoice && suspendFingerprint !== null) {
        const now = boardFingerprint(state)
        if (now !== suspendFingerprint) {
            mutationAfterSuspend.push(`中断後に盤面が変化した（${suspendFingerprint} → ${now}）`)
        }
    }
    if (!state.pendingChoice) suspendFingerprint = null
}

// 検査結果の取り出し（smoke のハーネスが集計に使う）
export function takeMutationAfterSuspend(): string[] {
    const found = mutationAfterSuspend
    mutationAfterSuspend = []
    return found
}

// 中断した残りの処理を再開スタックへ積む。
// **push でも unshift でもなく「今回の中断で積まれた領域の末尾」へ入れる**。
// 1回の中断では内側の層から外側の層へ順に積まれ、正しい実行順は
// 「内側 → 外側 → それ以前の中断の古いフレーム」であるため。RESUME_STACK.md §3
export function pushResumeFrames(state: GameState, frames: ResumeFrame[]): void {
    for (const frame of frames) state.resumeStack.splice(state.resumeInsertAt++, 0, stampResumeFrame(state, frame))
}

// フレームに、いま解決中の効果の情報（バースト・効果 id・待機の出来事など）を写す。スタックでなく選択待ちに持たせるフレームも、これを通す
export function stampResumeFrame(state: GameState, frame: ResumeFrame): ResumeFrame {
    const burst = state.currentEffectSource
    const f = frame.kind === "action" && frame.burst === undefined && burst?.burst && burst.cardId !== undefined ? { ...frame, burst: { pid: burst.pid, cardId: burst.cardId } } : frame
    const g0 = f.kind === "action" && f.waitingEvent === undefined && state.waitingEvent !== undefined ? { ...f, waitingEvent: state.waitingEvent } : f
    const g1 = g0.kind === "action" && g0.effectId === undefined && burst?.effectId !== undefined ? { ...g0, effectId: burst.effectId } : g0
    const g2 = g1.kind === "action" && g1.paidWithSoulCore === undefined && burst?.paidWithSoulCore === true ? { ...g1, paidWithSoulCore: true as const } : g1
    const g3 = g2.kind === "action" && g2.soulCoreAtLeave === undefined && burst?.soulCoreAtLeave === true ? { ...g2, soulCoreAtLeave: true as const } : g2
    const g4 = g3.kind === "action" && g3.selfInstanceId === null && g3.treatOwnLifeAs === undefined && burst?.treatOwnLifeAs !== undefined ? { ...g3, treatOwnLifeAs: burst.treatOwnLifeAs } : g3
    const g5 = g4.kind === "action" && g4.selfInstanceId === null && g4.burstTrackId === undefined && burst?.burstTrackId !== undefined ? { ...g4, burstTrackId: burst.burstTrackId } : g4
    const g6 = g5.kind === "action" && g5.fromGrandwalkerSkill === undefined && burst?.fromGrandwalkerSkill !== undefined ? { ...g5, fromGrandwalkerSkill: burst.fromGrandwalkerSkill } : g5
    const g7 = g6.kind === "action" && g6.denyBurstEffect === undefined && burst?.denyBurstEffect !== undefined ? { ...g6, denyBurstEffect: burst.denyBurstEffect } : g6
    const g8 = g7.kind === "action" && g7.selfInstanceId === null && g7.unpreventableByOpponent === undefined && burst?.unpreventableByOpponent === true ? { ...g7, unpreventableByOpponent: true as const } : g7
    const g = g8.kind === "action" && burst?.alreadyActivated === true ? { ...g8, alreadyActivated: true as const } : g8
    return keepSlotOnFrame(state, g.kind === "action" && g.effectDefId === undefined && burst?.effectDefId !== undefined ? { ...g, effectDefId: burst.effectDefId } : g)
}

// 同じ効果の続き（残りの回数・後段の手順）を積む入口。記録の枠（recordScope）を
// ここで引き継ぐので、続きが書く記録（recordMoved 等）を後段の cond.last 等が読める。
// 別の効果・手順（誘発の残り、summonSequence 等）は pushResumeFrames で積み、新しい枠で解決する。
// docs/design/RESUME_STACK.md・IF_UNIFY.md §6（#1358・#1360）
export function pushSameEffectContinuation(
    state: GameState,
    frames: Omit<Extract<ResumeFrame, { kind: "action" }>, "recordScope">[],
): void {
    // マジック・アクセルは個体が無い（selfInstanceId が null）ので、どのカードの・何色の・どう使った効果かを枠に写す。
    // 写さないと、2枚目以降を選ぶときに「何の効果か」も、耐性の判定に使う種類・色も消える（BS37-060）
    const src = state.currentEffectSource
    pushResumeFrames(state, frames.map((f) => ({
        ...(f.selfInstanceId === null && src !== undefined
            ? {
                  ...(src.cardId !== undefined ? { sourceCardId: src.cardId } : {}),
                  ...(src.type !== undefined ? { sourceType: src.type } : {}),
                  ...(src.colors !== undefined ? { sourceColors: src.colors } : {}),
                  ...(src.usedVia !== undefined ? { usedVia: src.usedVia } : {}),
              }
            : {}),
        ...f,
        recordScope: currentRecordScope(state),
    })))
}

// トラッシュのカードを「手札に戻せる」（任意）。持ち主に確認する（非対話なら戻す）。
// すでに別の選択待ちが立っているときは、その後に確認が来るよう再開スタックへ積む
export function requestTrashReturn(state: GameState, pid: PlayerId, cardId: string, onceEffectId?: string, prompt?: string): void {
    if (onceEffectId !== undefined && isOnceNameUsed(state, pid, cardId, onceEffectId)) return
    if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId })) return // 発揮されないので確認も出さない
    const base = { type: "trashReturnToHandInternal", cardId, ...(onceEffectId !== undefined ? { onceEffectId } : {}) } as const
    if (!state.interactiveTargets) {
        returnTrashCardToHand(state, pid, cardId, onceEffectId)
        return
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, action: { ...base, ask: true }, actorPid: pid }])
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: prompt ?? `トラッシュの${getCard(cardId).name}を手札に戻しますか？`,
        candidates: [],
        options: ["戻す"],
        optional: true,
        confirm: true,
        action: base,
        selfInstanceId: null,
    })
}

// 選択待ちをはさむ間にトラッシュから無くなっていたら何もしない
export function returnTrashCardToHand(state: GameState, pid: PlayerId, cardId: string, onceEffectId?: string): void {
    const player = state.players[pid]
    const index = player.trashCards.indexOf(cardId)
    if (index === -1) return
    if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId })) {
        log(state, `${getCard(cardId).name}は、効果によって手札が増やせないためトラッシュに残った。`)
        return
    }
    if (onceEffectId !== undefined) {
        if (isOnceNameUsed(state, pid, cardId, onceEffectId)) return
        markOnceNameUsed(state, pid, cardId, onceEffectId)
    }
    if (takeFromTrash(state, pid, index, { effectOf: pid, sourceCardId: cardId }) === null) return
    player.hand.push(cardId)
    log(state, `${getCard(cardId).name}はトラッシュから手札に戻った。`)
    notifyHandGained(state, pid, 1)
}

// 複数の効果／アクションを**順に解決する**共通形（docs/design/RESUME_STACK.md §9）。
//
// ⚠️ 自分でループを書かないこと。「ループの中で解決し、選択待ちが立ったら return する」形は、
// **同じイベントの残りが永久に失われる**（2026-08-17 に実バグ4件。灼熱の谷を2枚並べると
// 破棄が1枚しか起きない、ヴィクトリーファイアでネクサスが壊れない等）。
// このヘルパーは `frame` を**必須**にしてあるので、残りの積み忘れが起きない。
//
// - `skip`：解決の直前に呼ぶ。先に解決した効果で発生源が場を離れていたら飛ばす用
// - `resolve`：1件を解決する（選択待ちを立ててもよい）
// - `frame`：中断したときに**残りの各件**を再開スタックへ積むためのフレーム
export function resolveInOrder<T>(
    state: GameState,
    items: T[],
    handlers: {
        skip?: (item: T) => boolean
        resolve: (item: T) => void
        frame: (item: T) => ResumeFrame
        // 同時発揮の解決順をターンプレイヤーに選ばせるとき、その表示ラベルを返す
        // （docs/design/TIMING_CHART.md §0-3。**誘発だけに付ける**。
        // 1つの効果の中のアクション列＝chooseActionMode は「同時発揮」ではないので付けない）。
        // `key` は「同じ効果か」の判定用。**全部が同じ効果なら聞かない**
        // （同名ネクサスを2枚並べた場合など。解決順を入れ替えても結果が同じ＝対称なので、
        // 聞いても選ぶ意味がなく、ドローステップのたびに確認が出て煩雑になるだけ）
        askOrder?: { pid: PlayerId; label: (item: T) => string; key: (item: T) => string }
        // アタック時・ブロック時の列だけ付ける（#1090）：1つ解決するたびに集め直し、新しく
        // 条件を満たした効果を残りに足す。対話経路では data を triggerBatch フレームに載せて
        // resumeTriggerBatch が集め直し、非対話のループでは collectNew をその場で呼ぶ
        recollect?: { data: TriggerRecollect; collectNew: () => T[] }
    },
): void {
    // 2件以上が同時に発揮するなら、解決順はターンプレイヤーが決める。
    // 全部をフレーム化して誘発バッチに預け、あとは resumeTriggerBatch が1件ずつ聞いて解決する
    if (handlers.askOrder !== undefined && state.interactiveTargets) {
        const ask = handlers.askOrder
        const live = items.filter((item) => handlers.skip?.(item) !== true)
        // key（＝カード単位）でグループ化する。同じカードの複数エントリは1グループにまとめ、
        // 中は元の順（テキスト順）で解決する
        const groups: { key: string; label: string; frames: ResumeFrame[] }[] = []
        for (const item of live) {
            const key = ask.key(item)
            const found = groups.find((g) => g.key === key)
            if (found) found.frames.push(handlers.frame(item))
            else groups.push({ key, label: ask.label(item), frames: [handlers.frame(item)] })
        }
        if (groups.length >= 2) {
            // ⚠️ **積むだけにしないこと。** 再開スタックは act() の解決ループでしか消化されないので、
            // 積んだだけでは呼び出し元が「何も起きなかった」と見えてしまう
            // （pendingChoice が立たない＝中断として扱われず、誘発が放置される）。
            // resumeTriggerBatch がこの場で聞く（＝pendingChoice を立てる）ので、既存の中断フローに乗る
            resumeTriggerBatch(state, {
                kind: "triggerBatch",
                askPid: ask.pid,
                groups: groups.map((g, i) => ({ label: `${i + 1}. ${g.label}`, frames: g.frames })),
                ...(handlers.recollect !== undefined ? { recollect: handlers.recollect.data } : {}),
            })
            return
        }
    }
    const queue = [...items]
    for (let i = 0; i < queue.length; i++) {
        const item = queue[i]
        if (item === undefined) continue
        if (handlers.skip?.(item) === true) continue
        handlers.resolve(item)
        if (state.winner) return
        if (state.pendingChoice) {
            // 集め直しがある列は、残りの後ろに空のバッチ（集め直しの材料つき）を積む。
            // 残りを解決し終えた再開で集め直し、新しく条件を満たした効果を候補に入れる
            const restBatch: ResumeFrame[] =
                handlers.recollect !== undefined
                    ? [
                          {
                              kind: "triggerBatch",
                              askPid: handlers.askOrder?.pid ?? state.turnPlayer,
                              groups: [],
                              recollect: { ...handlers.recollect.data, afterResolve: true as const },
                          },
                      ]
                    : []
            pushResumeFrames(state, [...queue.slice(i + 1).map(handlers.frame), ...restBatch])
            return
        }
        // 1つ解決するたびに集め直す（#1090。2グループ以上の対話経路は resumeTriggerBatch が行う）
        if (handlers.recollect !== undefined) {
            const fresh = handlers.recollect.collectNew()
            if (fresh.length === 0) continue
            // 対話で、残り＋新しく出た分が2グループ以上になるなら、順番を聞くバッチへ移す
            // （1グループのままなら聞く必要が無いので、このループで続けて解決する。
            // バッチに預けても再開スタックは選択の応答でしか消化されず、放置されるため）
            if (state.interactiveTargets && handlers.askOrder !== undefined) {
                const ask = handlers.askOrder
                const rest = [...queue.slice(i + 1), ...fresh].filter((x) => handlers.skip?.(x) !== true)
                const groups: { key: string; label: string; frames: ResumeFrame[] }[] = []
                for (const x of rest) {
                    const key = ask.key(x)
                    const found = groups.find((g) => g.key === key)
                    if (found) found.frames.push(handlers.frame(x))
                    else groups.push({ key, label: ask.label(x), frames: [handlers.frame(x)] })
                }
                if (groups.length >= 2) {
                    resumeTriggerBatch(state, {
                        kind: "triggerBatch",
                        askPid: ask.pid,
                        groups: groups.map((g, gi) => ({ label: `${gi + 1}. ${g.label}`, frames: g.frames })),
                        recollect: { ...handlers.recollect.data, afterResolve: true as const },
                    })
                    return
                }
            }
            queue.push(...fresh)
        }
    }
}

// 誘発バッチの1グループから、画面に効果文を出すための発生源（カードと効果）を引く。
// 効果idは「カードid-e番号」の形なので、前半が実在カードならそれが発生源
function triggerOrderSourceCard(
    state: GameState,
    frames: ResumeFrame[],
): { cardId: string; effectId?: string; targetCardId?: string; ownerPid?: PlayerId } | null {
    const first = frames.find((f): f is Extract<ResumeFrame, { kind: "action" }> => f.kind === "action")
    if (!first) return null
    const src = triggerOrderSource(state, first)
    if (src === null) return null
    // 破壊の見張り先（「〜が破壊されたとき」「フィールドに残る」の対象のスピリット）が発生源と別なら、対象として添える。
    // 同じネクサスの効果が2体ぶん並ぶと、札が同じになり区別できなかった（2026-12-03 ユーザー指摘）
    const watched = first.requiresPendingDestructionOf !== undefined ? findInstanceAnywhere(state, first.requiresPendingDestructionOf) : undefined
    return watched && first.levelRecheck?.instanceId !== watched.instanceId && watched.cardId !== src.cardId ? { ...src, targetCardId: watched.cardId } : src
}

// 順番選択の札に「自分の／相手の」を出すための発生源の持ち主（2026-12-19 ユーザー指摘）
function instanceOwnerPid(state: GameState, instanceId: string | null | undefined): PlayerId | undefined {
    if (instanceId === null || instanceId === undefined) return undefined
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        if ([...f.spirits, ...f.ultimates, ...nexusInstances(state.players[pid]), ...f.combinedBraves, ...f.magics].some((x) => x.instanceId === instanceId)) return pid
    }
    return undefined
}

function triggerOrderSource(state: GameState, first: Extract<ResumeFrame, { kind: "action" }>): { cardId: string; effectId?: string; ownerPid?: PlayerId } | null {
    const ownerPid = instanceOwnerPid(state, first.levelRecheck?.instanceId) ?? instanceOwnerPid(state, first.selfInstanceId) ?? first.actorPid ?? first.burst?.pid
    const withOwner = <T extends { cardId: string; effectId?: string }>(src: T): T & { ownerPid?: PlayerId } =>
        ownerPid !== undefined ? { ...src, ownerPid } : src
    // 誘発のフレームは発生源（合体中のブレイヴならブレイヴ自身）と効果を levelRecheck に持っている
    if (first.levelRecheck !== undefined) {
        const src = findInstanceAnywhere(state, first.levelRecheck.instanceId)
        if (src) return withOwner({ cardId: src.cardId, effectId: first.levelRecheck.effectId })
    }
    // 破壊の列の項目（「フィールドに残る」・【不死】など）は、フレームの持ち主が破壊されたスピリットなので、アクションが持つ効果・カードを先に見る
    const a = first.action as { effectId?: unknown; entryId?: unknown; cardId?: unknown }
    const effectId = typeof a.effectId === "string" ? a.effectId : typeof a.entryId === "string" ? a.entryId : first.effectId
    if (effectId !== undefined) {
        const m = /^(.+)-e\d+$/.exec(effectId)
        if (m && CARD_DB.has(m[1]!)) return withOwner({ cardId: m[1]!, effectId })
    }
    if (typeof a.cardId === "string" && CARD_DB.has(a.cardId)) return withOwner({ cardId: a.cardId })
    const self = first.selfInstanceId !== null ? findInstanceAnywhere(state, first.selfInstanceId) : undefined
    // 破壊されたカード自身の『破壊時』『バトルで破壊されたとき』は、そのカードの該当する最初のエントリの文を出す
    const ownTrigger = first.action.type === "resolveOwnDestroyTriggers" ? "onDestroy" : first.action.type === "resolveOwnBattleLoseTriggers" ? "onBattleLose" : first.action.type === "resolveOwnVanishTriggers" ? "onVanish" : first.action.type === "resolveKourinTriggers" ? "onKourin" : undefined
    if (self && ownTrigger !== undefined) {
        const entry = getCard(self.cardId).effects.find((e) => "trigger" in e && e.trigger === ownTrigger)
        if (entry) return withOwner({ cardId: self.cardId, effectId: entry.id })
    }
    if (self) {
        // 《転醒》《神託》【根幻回帰】など、フレームに効果の番号が無いものは action から引く（無いと、札に効果の文が出ない）
        const defId = resolvingEffectDefId(self.cardId, first.action, undefined) ?? first.effectId
        return withOwner({ cardId: self.cardId, ...(defId !== undefined ? { effectId: defId } : {}) })
    }
    if (first.burst) return withOwner({ cardId: first.burst.cardId, ...(first.effectId !== undefined ? { effectId: first.effectId } : {}) })
    return null
}

// アタック時・ブロック時の列を集め直し、まだ出ていない効果だけを返す（#1090）。
// 先の効果で Lv が上がるなどして新しく条件を満たした効果がここで拾われる。
// 一度出た効果（firedKeys）は、Lv が下がって上がり直しても二度は出さない。
// アタッカー／ブロッカーが場を離れていたら集め直さない（その個体の『アタック時』等は
// 場にいなければ発揮できず、宣言の主体が居ない列を新たに作らないため）
export function recollectNewTriggers(state: GameState, recollect: TriggerRecollect): CollectedTrigger[] {
    if (state.winner) return []
    const attacker = findInstanceAnywhere(state, recollect.attackerInstanceId)
    const coAttackers = (recollect.coAttackerInstanceIds ?? [])
        .map((id) => findInstanceAnywhere(state, id))
        .filter((s): s is CardInstance => s !== undefined)
    if (attacker === undefined && coAttackers.length === 0) return []
    let items: CollectedTrigger[]
    if (recollect.kind === "attack") {
        const notExh = new Set(recollect.coAttackerNotExhaustedIds ?? [])
        items = collectAttackTriggers(
            state,
            recollect.attackerPid,
            attacker,
            recollect.directed,
            undefined,
            recollect.attackerNotExhausted !== true,
            coAttackers,
            coAttackers.filter((c) => !notExh.has(c.instanceId)).map((c) => c.instanceId),
        )
    } else {
        // 【連刃】ではブロッカーが2体いる。1体が場を離れても集め直しは止めない
        const blockerIds = recollect.blockerInstanceIds ?? (recollect.blockerInstanceId !== undefined ? [recollect.blockerInstanceId] : [])
        const blocker = blockerIds[0] !== undefined ? findInstanceAnywhere(state, blockerIds[0]) : undefined
        const coBlocker = blockerIds[1] !== undefined ? findInstanceAnywhere(state, blockerIds[1]) : undefined
        if (blockerIds.length > 0 && blocker === undefined && coBlocker === undefined) return []
        const exhausted = (recollect.exhaustedInstanceIds ?? []).flatMap((id) => {
            const inst = findInstanceAnywhere(state, id)
            return inst !== undefined ? [inst] : []
        })
        items = collectBlockTriggers(
            state,
            recollect.blockerPid ?? opponentOf(recollect.attackerPid),
            blocker,
            blockerIds[0] ?? "",
            recollect.directed,
            exhausted,
            undefined,
            coBlocker,
            blockerIds[1],
        )
    }
    const fresh: CollectedTrigger[] = []
    for (const item of items) {
        if (item.firedKey === undefined || recollect.firedKeys.includes(item.firedKey)) {
            item.unclaim?.()
            continue
        }
        // 宣言時点でフィールドに無かったカードの効果は足さない（宣言後に直接合体させた
        // ブレイヴや、入れ替えで場に出たカードの『アタック時』等。2026-12-12 裁定・Q13851/Q13852）
        const srcInst = item.sourceInstanceId !== undefined ? findInstanceAnywhere(state, item.sourceInstanceId) : undefined
        if (srcInst === undefined || !recollect.presentAtDeclare.includes(`${srcInst.instanceId}:${srcInst.cardId}`)) {
            item.unclaim?.()
            continue
        }
        // 出た時点で記録する（解決前に条件を満たさなくなって飛ばされても、二度は出さない）
        recollect.firedKeys.push(item.firedKey)
        if (item.skip?.() === true) continue
        fresh.push(item)
    }
    return fresh
}

// 誘発バッチの再開：残りが2件以上ならターンプレイヤーに解決順を聞き、
// 選ばれた1件を解決フレームとして積む。残りはまたバッチとして積み直すので、
// **1件解決するごとに聞き直す**（docs/design/TIMING_CHART.md §0-3）。
// ここでは効果を直接解決しない（resolveAction を呼ばずフレームを積むだけ）。
export function resumeTriggerBatch(
    state: GameState,
    frame: Extract<ResumeFrame, { kind: "triggerBatch" }>,
): void {
    const groups = [...frame.groups]
    // アタック時・ブロック時の列は、1グループ解決し終えるたびに集め直す（#1090）。
    // 新しく条件を満たした効果は残りと一緒に順番の候補に入る。順番を聞いた直後
    // （triggerOrderPick あり）はまだ何も解決していないので集め直さない
    // （選ばれた番号がずれるため）
    if (frame.recollect?.afterResolve === true && state.triggerOrderPick === undefined) {
        // 後から条件を満たした効果は、既存グループへ合流させず新しいグループとして足す
        for (const item of recollectNewTriggers(state, frame.recollect)) {
            groups.push({ label: item.label, frames: [item.frame] })
        }
        groups.forEach((g, i) => {
            g.label = `${i + 1}. ${g.label.replace(/^\d+\.\s*/, "")}`
        })
    }
    if (groups.length === 0) return
    let index = 0
    if (groups.length >= 2) {
        const pick = state.triggerOrderPick
        if (pick === undefined) {
            // まだ聞いていない：聞いてから、このバッチをそのまま積み直す。
            // ⚠️ 順番を逆にしない：suspend は積む位置を先頭へ戻すので、先に積むと、あとで外側が積む続き（破壊の確定・ライフの解決など）が
            // このバッチより前に入って追い越す（#437 R11B-2。RESUME_STACK.md §3「内側→外側」）
            const rawCards = groups.map((g) => triggerOrderSourceCard(state, g.frames))
            const hiddenFlags = groups.map((g, i) => {
                const first = g.frames.find((f): f is Extract<ResumeFrame, { kind: "action" }> => f.kind === "action")
                // 手札からの召喚は持ち主以外に隠す。トラッシュ／手元は公開情報なので隠さない（S10・BS51-021／BS50-011）
                if (first?.action.type === "resolveHandFreeSummon" && first.action.pid !== frame.askPid) return first.action.zone === undefined || first.action.zone === "hand"
                // オープン【アクセル】は宣言時点で公開されている（F47-27）。抜き済みでどのゾーンにも無いが隠さない
                if (first?.action.type === "resolveRevealedAccel") return false
                if (first?.action.type === "zeroCounterWindow") return true
                const src = rawCards[i]
                return src !== null && src !== undefined && !isCardVisibleTo(state, frame.askPid, src.cardId)
            })
            const options = groups.map((g, i) => (hiddenFlags[i] ? `${i + 1}. 手札の効果` : g.label))
            const cards = rawCards.map((c, i) => (hiddenFlags[i] ? null : c))
            suspend(state, {
                pid: frame.askPid,
                kind: "option",
                prompt: "同時に発揮する効果があります。どれから解決しますか？",
                candidates: [],
                options,
                optional: false, // 解決順は必ず決める（スキップさせない）
                triggerOrder: { count: groups.length, cards },
                action: { type: "noop" },
                selfInstanceId: null,
            })
            // 集め直しで足した効果も含めて積む（元の frame だと、足した分が答えたあとに消える）
            pushResumeFrames(state, [{ ...frame, groups }])
            return
        }
        delete state.triggerOrderPick
        index = pick < groups.length ? pick : 0
    }
    const picked = groups.splice(index, 1)[0]
    if (picked === undefined) return
    // 選ばれたグループ（中は元の順） → その後に残りのバッチ、の順で積む。
    // 集め直しがある列は、残りが空でもバッチを積む（解決後に集め直して、新しく条件を
    // 満たした効果があればそこで候補に入れるため。無ければそのまま終わる）
    const rest: ResumeFrame[] =
        groups.length > 0 || frame.recollect !== undefined
            ? [
                  {
                      kind: "triggerBatch",
                      askPid: frame.askPid,
                      groups,
                      ...(frame.recollect !== undefined
                          ? { recollect: { ...frame.recollect, afterResolve: true as const } }
                          : {}),
                  },
              ]
            : []
    pushResumeFrames(state, [...picked.frames, ...rest])
}

// 予約した効果エントリの識別子（発生源個体:効果エントリ）。atBattleEnd／atBattleResolve の
// 予約に持たせ、集め直し（collectMidBattleDeferred）が宣言時に予約済みのものを二重に出さないために読む
export function deferredKeyField(ctx: { state: GameState; self: CardInstance | null }): { deferredKey: string } | Record<string, never> {
    const src = ctx.state.currentEffectSource
    const instanceId = src?.instanceId ?? ctx.self?.instanceId
    if (instanceId === undefined || src?.effectDefId === undefined) return {}
    return { deferredKey: `${instanceId}:${src.effectDefId}` }
}

// 『このスピリットのアタック時』『ブロック時』で、バトル解決時／終了時という別のタイミングに
// 発揮する効果（CONFIRMED_RULES の③。公式Q&A《煌臨》編 Q38）は、アタック／ブロック宣言の
// あとに《煌臨》・入れ替え・合体などで参加者のカードが変わっても、そのタイミングで発揮する。
// 予約（atBattleEnd／atBattleResolve）は宣言時の誘発でしか作られないため、解決時／終了時の段で
// いまの参加者から、action が丸ごと予約だけのエントリを集め直して発揮させる（#2245）。
// 瞬間的な効果と混ざった形（指定アタックの then・【Uトリガー】の追加分・sequence 内の予約）は
// 宣言時にしか起きない部分と結び付いているので集めない。宣言時に予約済みのものと、
// 集め直しで一度出したものは deferredKey／deferredCollectedKeys で二重に出さない
function collectMidBattleDeferred(state: GameState, timing: "atBattleEnd" | "atBattleResolve"): void {
    const battle = state.battle
    if (!battle || state.winner || state.pendingChoice) return
    const collected = battle.deferredCollectedKeys ?? (battle.deferredCollectedKeys = [])
    const reservedKeys = new Set(
        [...(state.battleEndActions ?? []), ...(state.battleResolveActions ?? [])].flatMap((r) =>
            r.deferredKey !== undefined ? [r.deferredKey] : [],
        ),
    )
    const { attackerPid, defenderPid } = battleSides(state)
    const blockerPid = battle.blockerPid ?? defenderPid
    const participants: { pid: PlayerId; inst: CardInstance | undefined; role: "attacker" | "blocker" }[] = [
        { pid: attackerPid, inst: findCombatant(state.players[attackerPid], battle.attackerInstanceId), role: "attacker" },
        ...[battle.blockerInstanceId, battle.coBlockerInstanceId]
            .filter((id): id is string => id !== null && id !== undefined)
            .map((id) => ({ pid: blockerPid, inst: findCombatant(state.players[blockerPid], id), role: "blocker" as const })),
    ]
    for (const { pid, inst, role } of participants) {
        if (!inst) continue
        // 『アタック時』効果すべてが抑止されているアタッカー（BS20-072）は集め直しでも出さない
        if (role === "attacker" && battle.attackEffectsSuppressed === true) continue
        const ids: string[] = []
        for (const src of [inst, ...bravesOf(state.players[pid], inst)]) {
            for (const effect of getCard(src.cardId).effects) {
                if (effect.kind !== "triggered") continue
                if (effect.trigger !== "onAttack" && effect.trigger !== "onBlock") continue
                if (effect.action.type !== timing) continue
                const key = `${src.instanceId}:${effect.id}`
                if (collected.includes(key)) continue
                collected.push(key)
                if (!reservedKeys.has(key)) ids.push(effect.id)
            }
        }
        if (ids.length === 0) continue
        fireTrigger(
            state,
            pid,
            inst,
            role === "attacker" ? "onAttack" : "onBlock",
            role,
            role === "blocker" ? battle.attackerInstanceId : undefined,
            undefined,
            undefined,
            undefined,
            ids,
        )
        if (state.pendingChoice || state.winner) return
    }
}

// atBattleEnd の予約（BS24-103）を解決する。バトル終了時の効果は固定の順番
// （アタッカー→ブロッカー→この予約→印の破壊→【光芒】）。同時の列にしてターンプレイヤーが選ぶ形は未対応（別の作業）
export function resolveBattleEndActions(state: GameState): void {
    // 任意のバトル終了（fieldEvent:"battleEnded"）：参加者の onBattleEnd の後・atBattleEnd 予約の前。
    // バトル終了の全経路がここを通る（未ブロック・ブロックあり・離脱終了・endBattleNow・clearBattle）
    if (state.battle && !state.winner && state.battle.battleEndedFired !== 2) {
        const turn = state.turnPlayer
        if (!state.battle.battleEndedFired) {
            state.battle.battleEndedFired = 1
            fireFieldEventTriggers(state, turn, "battleEnded", undefined, [])
            if (state.pendingChoice || state.winner) return
        }
        if (state.battle && state.battle.battleEndedFired === 1) {
            state.battle.battleEndedFired = 2
            fireFieldEventTriggers(state, opponentOf(turn), "battleEnded", undefined, [])
            if (state.pendingChoice || state.winner) return
        }
    }
    // バトル途中で参加者のカードが変わった場合の『アタック時』バトル終了時効果の集め直し（#2245）
    collectMidBattleDeferred(state, "atBattleEnd")
    if (state.pendingChoice || state.winner) return
    const reserved = state.battleEndActions ?? []
    if (reserved.length === 0) return
    state.battleEndActions = []
    for (let i = 0; i < reserved.length; i++) {
        const r = reserved[i]!
        if (state.winner) break
        if (r.onlyIfBlocked && state.battle?.blockerInstanceId == null) continue
        if (r.grantSource !== undefined && !isGrantedEffectStillActive(state, r.ownerPid, r.selfInstanceId, r.grantSource)) continue
        if (r.selfEntrySource !== undefined && !isSelfEntryStillActive(state, r.ownerPid, r.selfEntrySource)) continue
        const selfInst = (r.selfInstanceId !== undefined ? findInstanceAnywhere(state, r.selfInstanceId) : undefined) ?? null
        // withLast の予約は、運んできた対象の並びを直前の対象として読み直せる形で解決する（CB10-064）。
        // 新しい記録の範囲で始めるので、解決が選択待ちで止まっても続きは同じ範囲を引き継ぐ
        if (r.lastInstanceIds !== undefined) {
            state.recordScope = newRecordScope()
            recordTargets(state, r.lastInstanceIds)
        }
        state.resumeAlreadyActivated = true
        resolveAction(state, r.ownerPid, selfInst, r.action, undefined, selfInst === null ? r.sourceColors : undefined, selfInst === null ? r.sourceType : undefined, undefined, undefined, r.sourceCardId)
        delete state.resumeAlreadyActivated
        // 予約の解決が選択待ちで止まったら（分離した分身にコアを置く選ぶなど）、残りは同じ段の続きで解決する
        if (state.pendingChoice) {
            const rest = reserved.slice(i + 1)
            if (rest.length > 0) state.battleEndActions = [...rest, ...(state.battleEndActions ?? [])]
            return
        }
    }
}

// atBattleResolve の予約（BS25-X05）を解決する。バトル解決の先頭（BP を比べる前・ライフを減らす前）に呼ぶ
export function resolveBattleResolveActions(state: GameState): void {
    // バトル途中で参加者のカードが変わった場合の『アタック時』バトル解決時効果の集め直し（#2245）
    collectMidBattleDeferred(state, "atBattleResolve")
    if (state.pendingChoice || state.winner) return
    const reserved = state.battleResolveActions ?? []
    if (reserved.length === 0) return
    state.battleResolveActions = []
    for (let i = 0; i < reserved.length; i++) {
        const r = reserved[i]!
        if (state.winner) break
        state.resumeAlreadyActivated = true
        resolveAction(state, r.ownerPid, null, r.action, undefined, undefined, undefined, undefined, undefined, r.sourceCardId)
        delete state.resumeAlreadyActivated
        // 予約の解決が選択待ちで止まったら、残りは同じ段の続きで解決する
        if (state.pendingChoice) {
            const rest = reserved.slice(i + 1)
            if (rest.length > 0) state.battleResolveActions = [...rest, ...(state.battleResolveActions ?? [])]
            return
        }
    }
}

// 「このバトルの間、効果でアタックステップを終了できない」は、バトル終了時に終わらせる予約も止める（Q8005）。
// 期間がバトルと一緒に消えるので、片付ける前にここで判定する
function dropPreventedAttackStepEnd(state: GameState): void {
    const reservations = state.endAttackStepReservations ?? []
    if (reservations.length === 0) return
    const rest = reservations.filter((r) => !attackStepEndBlockedByEffect(state, r.pid))
    if (rest.length === reservations.length) return
    if (rest.length > 0) {
        state.endAttackStepReservations = rest
        return
    }
    delete state.endAttackStepReservations
    state.endAttackStepAfterBattle = false
    log(state, "アタックステップを終了できない効果により、アタックステップは終了しない。")
}

// バトル状態を終了させる（GameEngine の通常解決・endBattle アクションの双方から使う共有ヘルパー）
export function clearBattle(state: GameState): void {
    // バトル終了時の段を通らずにバトルが終わる経路（endBattle アクションなど）で予約が残っていたら、
    // ここで解決する（残すと次のバトルに持ち越すため）
    resolveBattleEndActions(state)
    // atBattleResolve の予約は「バトル解決時」を待つ予約なので、解決を待たずにバトルが終わったときは
    // 発揮させずに捨てる（バトル解決の先頭で解決済みなら空になっている）
    state.battleResolveActions = []
    // until:"attack"（「ターンに1回だけブロックされない」）は、そのスピリットのアタックの解決（＝このバトルの終了）で使い切る。
    // ブロックされずライフに通った場合もここを通る
    const attackerIds = attackingIds(state)
    const attackOwnSideReturn = state.battle?.attackOwnSide
        ? { pid: battleSides(state).attackerPid, id: state.battle.attackerInstanceId, sourceName: state.battle.attackOwnSide.sourceName }
        : null
    dropPreventedAttackStepEnd(state)
    state.battle = null
    delete state.battleAttackerRef
    delete state.battleCoAttackerRefs
    state.timedEffects = state.timedEffects.filter(
        (r) => r.until !== "battle" && r.until !== "beforeBlock" && r.until !== "firstAttackBattle" && !(r.until === "attack" && r.target.kind === "instance" && attackerIds.includes(r.target.instanceId)),
    )
    revertAttackStepNexusAsSpirit(state, true)
    // 「このバトルの間」の【転神】もここで印を消す（docs/design/SAGA_BRAVE.md §3）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const gw of state.players[pid].field.grandwalkers) {
            if (gw.tenshin?.until === "battle") delete gw.tenshin
        }
    }
    refreshLevelAsOverrides(state)
    // 「このバトルの間」の貸与（lendSelfThisBattle）はここで切れる。同じターンの2回目のバトルには持ち越さない
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const lent = state.players[pid].battleVirtualInstances
        if (lent.length > 0) {
            for (const inst of lent) log(state, `${getCard(inst.cardId).name}の「このバトルの間」の効果が切れた。`)
            state.players[pid].battleVirtualInstances = []
        }
        // 「このバトルの間」のBP増減も同じ寿命（BS07ニードルショット）
        for (const inst of battlers(state.players[pid])) {
            delete inst.linedUpUntilAttackEnd // N9：並べられた状態はそのアタックの終わりまで
            // 「このバトルの間、BPを◯として扱う」（器J。BS12-037/058）も同じ寿命
            // 「このバトルの間、色を無いものとして扱う」（器S。BS13-011/015/052）も同じ寿命
        }
    }
    // 【暴風】で疲労させた相手の記録はバトル単位（BS06颶風高原Lv2）。次のバトルへ持ち越さない
    state.bofuExhaustedThisBattle = []
    // 〔バトル1回〕の発動済み記録も同じ寿命（activatedUsedBattle）
    state.activatedUsedBattle = {}
    state.isFlashTiming = false
    state.flashCount = 0
    state.priorityPlayer = state.turnPlayer
    // マジックミラーが参照する「直前に使用したマジック」はバトルごとにリセットする
    // （「このフラッシュタイミングで」の限定を、バトル単位で近似する簡略化。BS08マジックミラー）
    delete state.lastMagicCast
    if (attackOwnSideReturn) finishAttackOwnSideBattle(state, attackOwnSideReturn.pid, attackOwnSideReturn.id, attackOwnSideReturn.sourceName)
}

// ドローそのものを止める制約の理由（止まらなければ null）。draw の入口と「ドローすることで」のコストの判定が同じものを通す
export function drawDenial(state: GameState, pid: PlayerId, fromDrawStep: boolean, srcColors: Color[] | undefined, srcType?: CardType): string | null {
    // FTS-4（Q17255）：相手の効果では防げないバースト解決中のドローは、相手のドロー阻害を受けない
    if (!fromDrawStep && state.currentEffectSource?.unpreventableByOpponent === true && state.currentEffectSource.pid === pid) return null
    // BSC28-032（F4）：playerRule "noDraw"＝通常ドローも効果ドローも禁止（ドローステップ自体は飛ばさない）
    if (timedPlayerRules(state, pid).some((r) => r.type === "noDraw")) return "効果によりドローできない"
    // F31-5（BSC31-024-1）：効果ドローだけ禁止。通常ドロー（fromDrawStep）は通す
    if (!fromDrawStep && timedPlayerRules(state, pid).some((r) => r.type === "noEffectDraw")) return "効果によりドローできない"
    // BS11-065 満天の牧草地：『お互いのメインステップ』お互いドローできない
    if (state.phase === "main" && hasGlobalConstraint(state, "noDrawInMain")) return "効果によりメインステップにドローできない"
    if (fromDrawStep) return handGainDenial(state, { pid, from: "deck", cause: "rule" })
    if (hasGlobalConstraint(state, "noDrawOutsideDrawStep")) return "ドローステップ以外でドローできない"
    // handGainOnlyInDrawStep（BS19-103）：ドローも「手札を増やす」ので、ドローステップ以外では引けない
    if (hasGlobalConstraint(state, "handGainOnlyInDrawStep")) return "ドローステップ以外で手札を増やせない"
    if (handGainDenial(state, { pid, from: "deck", cause: "effect", srcColors })) return "効果によって手札が増やせない"
    // F45-9（BS45-024）：発生源の色・種別で絞るドロー禁止（手元で働く継続効果・バースト・創界神ネクサス含む。Q7332〜Q7334）
    const effType = srcType ?? state.currentEffectSource?.type
    if (effType !== undefined && srcColors !== undefined && srcColors.length > 0) {
        for (const p of ["p1", "p2"] as const) {
            for (const { effect: gc } of globalConstraintsOf(state, p, "noDrawByEffectSource", true)) {
                if (gc.constraint.sourceTypes.includes(effType) && srcColors.some((c) => gc.constraint.colors.includes(c))) {
                    noteCoverage(gc, "globalConstraint")
                    return "効果によりドローできない"
                }
            }
        }
    }
    // BS29-071：バースト効果の解決中は、青1色でないカードのドローを止める（青を含む多色も「青以外」。Q8271）。
    // バースト効果そのもの（currentEffectSource.burst）だけが対象。色は「色として扱う」を含む
    // （#877 の回答⑤）。thenPay のメイン/フラッシュ効果はバースト効果そのものではないので止めない。
    // 派生効果は別の効果なので止めない（#877 の回答③）
    if (state.currentEffectSource?.burst === true && hasGlobalConstraint(state, "noDrawInNonBlueBurst") && !isOnlyColor(state.currentEffectSource.colors ?? [], "blue")) {
        return "青以外のカードのバースト効果ではドローできない"
    }
    return null
}

// 引く側が全員「ドローできない」か。ドローだけの召喚時効果がこれで止まるときは、発揮したことにならない（Q7334。BS45-024）
export function drawActionDenied(state: GameState, owner: PlayerId, side: "own" | "opponent" | "both" | undefined, srcColors: Color[] | undefined, srcType: CardType | undefined): boolean {
    const pids = side === "both" ? [owner, opponentOf(owner)] : [side === "opponent" ? opponentOf(owner) : owner]
    return pids.every((pid) => drawDenial(state, pid, false, srcColors, srcType) !== null)
}

// デッキからドローする。引けない場合は相手の勝利（デッキアウト）
// fromDrawStep: PhaseManagerのドローステップからの呼び出しだけtrueを渡す。
// globalConstraint "noDrawOutsideDrawStep"（BS08豚人チョウハッカイ）は、この引数がfalseの
// すべてのドロー（効果によるドロー）をここで一律に無効化する（draw 等の共通経路）
// nth（2026-11-20）：デッキの上から nth 枚目を引く（上の nth-1 枚は残す）。デッキが nth 枚未満なら引かない
// fromBottom（BSC28-001・013）：デッキの下から引く（ドロー制限・誘発は共通経路を通す）
export function draw(state: GameState, pid: PlayerId, count: number, fromDrawStep?: boolean, nth?: number, burstForbiddenFor?: PlayerId | (() => PlayerId | undefined), sourceType?: CardType, extraSourceTypes?: readonly CardType[], fromBottom?: boolean): void {
    const denied = drawDenial(state, pid, fromDrawStep === true, state.currentEffectSource?.colors, sourceType ?? state.currentEffectSource?.type)
    if (denied !== null) {
        log(state, `${state.players[pid].name}は、${denied}ため、ドローしなかった。`)
        return
    }
    // BS29-068 翡翠の老木 Lv1･Lv2：相手が効果でドローするとき、1枚しかドローできない。
    // 「1回の発揮」は currentEffectSource.effectId が単位。ドローステップのドロー（effectId 無し）は対象外。
    // 2倍後の実際に引く枚数で切る（#877 の回答①。drawDouble は draw() を呼ぶ前に掛けてある）
    const effectId = state.currentEffectSource?.effectId
    const unpreventableOwnDraw = !fromDrawStep && state.currentEffectSource?.unpreventableByOpponent === true && state.currentEffectSource.pid === pid
    // この発揮でこれまでに引いた枚数（effectId ごと。派生効果は別の effectId なので、別の発揮のドローは混ざらない）
    const drawnBefore = effectId !== undefined ? (state.effectDrawnByUse?.drawnByEffect?.[effectId]?.[pid] ?? 0) : 0
    if (effectId !== undefined && !unpreventableOwnDraw) {
        const cap = effectDrawCapFor(state, pid, state.currentEffectSource?.colors)
        if (cap !== undefined) {
            if (drawnBefore >= cap) {
                log(state, `${state.players[pid].name}は、1回の効果の発揮で${cap}枚までしかドローできないため、ドローしなかった。`)
                return
            }
            count = Math.min(count, cap - drawnBefore)
        }
    }
    if (!fromDrawStep && !unpreventableOwnDraw) {
        const handCapRem = handGainCapRemaining(state, {
            pid,
            from: "deck",
            cause: "effect",
            srcType: sourceType ?? state.currentEffectSource?.type,
            extraSourceTypes,
        })
        if (handCapRem !== undefined) {
            if (handCapRem <= 0) {
                log(state, `${state.players[pid].name}は、1つの効果で手札を増やせる枚数の上限に達しているため、ドローしなかった。`)
                return
            }
            count = Math.min(count, handCapRem)
        }
    }
    const player = state.players[pid]
    // F44-11（BS44-030 Lv2-3）：手札枚数上限を超えない枚数までに丸める（4枚で2枚ドローなら1枚だけ引く）
    const handLimit = opponentHandLimitFor(state, pid)
    if (handLimit !== null) {
        count = Math.min(count, Math.max(0, handLimit.max - player.hand.length))
    }
    if (nth !== undefined && player.deck.length < nth) {
        log(state, `${player.name}はデッキが${nth}枚に満たないため、${nth}枚目を引けなかった。`)
        return
    }
    for (let i = 0; i < count; i++) {
        const cardId =
            nth !== undefined
                ? player.deck.splice(nth - 1, 1)[0]
                : fromBottom === true
                  ? player.deck.pop()
                  : player.deck.shift()
        // デッキが0枚なら引けないだけ（負けはスタートステップで判定する。PhaseManager.ts）。引けた枚数で後を続ける
        if (cardId === undefined) {
            log(state, `${player.name}はデッキが0枚のため、カードを${count - i}枚引けなかった。`)
            count = i
            break
        }
        if (nth !== undefined) onDeckRemoveAt(player, nth - 1, 1)
        else if (fromBottom === true) onDeckRemoveAt(player, player.deck.length, 1)
        else onDeckRemoveTop(player, 1)
        player.hand.push(cardId)
    }
    if (count === 0) return
    state.drawCount = { p1: 0, p2: 0, ...state.drawCount, [pid]: (state.drawCount?.[pid] ?? 0) + count }
    // 1回の発揮で引いた枚数を記録する（opponentEffectDrawCap の上限判定用。effectId ごとに数える）。
    // デッキ切れで実際に引けた枚数（count はループで切り詰め済み）で数える
    if (effectId !== undefined) {
        const byEffect = (state.effectDrawnByUse ??= { drawnByEffect: {} }).drawnByEffect
        byEffect[effectId] = { ...byEffect[effectId], [pid]: drawnBefore + count }
    }
    if (!fromDrawStep) {
        recordEffectHandGain(state, pid, count)
        recordEffectDraw(state, pid, count)
    }
    log(state, `${player.name}は${count}枚ドローした。`)
    emitEvent(state, { type: "draw", pid, count })
    // フィールドイベント誘発「相手がドローしたとき」：ドローしたpidの相手側（opponentOf(pid)）の
    // フィールドから発火する（シダフクロウ＝「相手がドローするとき、このスピリットは回復する」）。
    // 注意（無限ループ）: ここで発火するactionがdrawを含むカードがあると、
    // draw→誘発→draw→…と再帰する恐れがある。現対象カード（シダフクロウ）は refresh{target:"self"} のみのため
    // 安全。将来opponentDrewにdrawを組み合わせる場合は無限再帰が起きないか設計時に確認すること。
    // 対戦開始時の初期手札はdeck.spliceで直接配られdraw()を経由しないため、
    // フィールド未初期化での呼び出しは発生しない（createPlayerがfield.spirits/nexusesを
    // 同期的に初期化済みでもあり、fireFieldEventTriggersはフィールドが空でも安全に何もしない）。
    // eventCount=count：repeatPerCount指定のエントリが「ドローしたカード1枚につき」を表現できるようにする
    // （BS08マンゴース：相手がドローしたカード1枚につき系統「剣獣」を1体回復）
    const causeType = !fromDrawStep ? (sourceType ?? state.currentEffectSource?.type) : undefined
    const causeExtraTypes = !fromDrawStep ? (extraSourceTypes ?? (sourceType === undefined || state.currentEffectSource?.type === sourceType ? state.currentEffectSource?.extraSourceTypes : undefined)) : undefined
    const causePid = !fromDrawStep ? state.currentEffectSource?.pid : undefined
    // F5253-11（BS52-052 Lv2）：自分の青1色スピリットの効果ドロー時、相手の「ドローしたとき/手札が増えたとき」効果を発揮させない（バーストは止めない Q8233・耐性貫通 Q8234）
    const suppressedPid = !fromDrawStep ? drawHandTriggersSuppressedFor(state, causePid, causeType, causeExtraTypes, state.currentEffectSource?.colors) : undefined
    if (suppressedPid !== opponentOf(pid)) {
        fireFieldEventTriggers(state, opponentOf(pid), "opponentDrew", undefined, undefined, undefined, count)
    }
    // フィールドイベント誘発「自分がドローしたとき」（BS24-088万本槍の古戦場Lv2・BS41-X02黒龍神ゼオ・デュラム）。
    // eventCount=count：repeatPerCount 指定のエントリが「ドローしたカード1枚につき」を表現できるようにする
    // （repeatPerCount を書かない BS24-088 は1回のドローで複数枚引いても発火は1回。Q22566）。opponentDrew と同じ再帰注意がここにも当てはまる
    if (suppressedPid !== pid) {
        fireFieldEventTriggers(state, pid, "ownDrew", undefined, undefined, undefined, count)
    }
    // フィールドイベント誘発「相手が**効果で**ドローしたとき」（ドローステップの枚数増減は含まない。#26。BS13-067光導く巨塔Lv2・BS35-078）
    if (!fromDrawStep && suppressedPid !== opponentOf(pid)) {
        fireFieldEventTriggers(
            state,
            opponentOf(pid),
            "opponentDrewByEffect",
            undefined,
            undefined,
            undefined,
            count,
            causeType !== undefined ? { ...(causePid !== undefined ? { causePid } : {}), causeType, ...(causeExtraTypes !== undefined ? { causeExtraTypes: [...causeExtraTypes] } : {}) } : undefined,
        )
    }
    if (!fromDrawStep) notifyUnsealDraw(state)
    // フィールドイベント誘発「相手の手札にカードが加えられたとき」（犬人マードック／英雄の喪失）
    const resolvedBurstForbiddenFor = typeof burstForbiddenFor === "function" ? burstForbiddenFor() : burstForbiddenFor
    notifyHandGained(state, pid, count, undefined, resolvedBurstForbiddenFor, undefined, suppressedPid)
}

// コア数のみによる素のレベル判定（levelAsContinuous / levelOverrideThisTurn による上書きは無視する）。
// レベル置換効果（kind: "levelAs"）が自分自身の発動条件（sourceMinLevel）を判定する際など、
// currentLevel の再帰・自己参照を避けたい箇所で使う
export function rawLevel(inst: CardInstance): number {
    const master = getCard(inst.cardId)
    let level = 0
    for (const lv of master.levels) {
        if (inst.cores >= lv.cores && lv.level > level) level = lv.level
    }
    return level
}

// 現在のコア数からレベルとBPを求める（レベル未満なら level: 0）。
// levelOverrideThisTurn（このターンの上書き。皇帝アンプルール）または levelAsContinuous
// （継続的な「Lv◯として扱う」。ジャグリーン／トパーズの流星）が設定されていれば、
// 優先順位 levelOverrideThisTurn > levelAsContinuous でそのレベルのLevelDefを返す
// （該当レベルがカードに無ければ通常計算にフォールバック）


// 維持コア数。実体は共有層（shared/rules.ts）にある——クライアント側の召喚可否判定
// （canBattleSwapSummon）が同じ値を必要とするため。ここからの re-export は、
// サーバー側の既存 import（GameEngine / RuleValidator / battleFlow）をそのまま使い続けるためのもの
export { instMinLevelCores, minLevelCores, placedCoresForSummon, summonLevelCostBonus, summonLv1Lock, summonMinCores } from "../../../shared/rules"

// 召喚／配置でそのレベルにするために置くコア数。存在しないレベルを指定された場合は null を返す
// （呼び出し側＝RuleValidator が「そのカードに無いレベル」として弾く）
export function coresForLevel(card: CardData, level: number): number | null {
    const def = card.levels.find((l) => l.level === level)
    return def ? def.cores : null
}

// 軽減計算用：自分のフィールドにある指定色シンボルの数を数える。
// timedExtraSymbols（ダブルハート）は「持っているシンボルと同じ色を1つ追加」の簡略化として、
// そのインスタンスが元々colors該当のシンボルを持つ場合にのみ加算する

export function findSpirit(
    player: PlayerState,
    instanceId: string,
): CardInstance | undefined {
    return player.field.spirits.find((s) => s.instanceId === instanceId)
}

// 選ばれた対象の引き直しは findSpirit のまま（スピリットだけを引く）。アタッカー・ブロッカー・バトル参加者など「実体」を引く所だけこちら
export function findBattler(
    player: PlayerState,
    instanceId: string,
): CardInstance | undefined {
    return battlers(player).find((s) => s.instanceId === instanceId)
}

export function findNexus(
    player: PlayerState,
    instanceId: string,
): CardInstance | undefined {
    return nexusInstances(player).find((n) => n.instanceId === instanceId)
}

// pid のフィールド（スピリット/ネクサス/合体中ブレイヴ）にある instanceId の集合。
// バースト発動（docs/design/BURST.md）で「発動開始時点で場にいた発生源」を特定するための
// before/after 差分に使う（summon{from:"burst"}で新しく場に出た個体を ownBurstActivated の
// 発火対象から除くため）
export function fieldInstanceIdsOf(state: GameState, pid: PlayerId): Set<string> {
    const p = state.players[pid]
    return new Set([...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves, ...p.field.magics].map((s) => s.instanceId))
}

// 両プレイヤーのスピリット（ネクサスは含まない）から instanceId を検索する。
// pendingChoice.selfInstanceId の解決用（self は常にスピリットのため）
export function findInstanceAnywhere(
    state: GameState,
    instanceId: string,
): CardInstance | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        const hit =
            f.spirits.find((x) => x.instanceId === instanceId) ??
            f.ultimates.find((x) => x.instanceId === instanceId) ??
            nexusInstances(state.players[pid]).find((x) => x.instanceId === instanceId) ??
            f.combinedBraves.find((x) => x.instanceId === instanceId) ??
            f.magics.find((x) => x.instanceId === instanceId) ??
            state.players[pid].turnVirtualInstances.find((x) => x.lentSpiritHostId !== undefined && x.instanceId === instanceId)
        if (hit) return hit
    }
    if (DEBUG_CHECKS) noteLostLookup(state, instanceId)
    return undefined
}

// ── 見失いの検査（検査用。BS_DEBUG_CHECKS=1 のときだけ働く）──────────────
// 選択待ちからの再開・順番選択では発生源を instanceId で引き直す。ここで見失うと発生源の色や持ち主が落ち、
// 耐性判定が素通りする（2026-10-01 に竜騎集う円卓＋賢者の樹の実で【装甲：赤】が抜けた。当時はスピリットしか探しておらず、既存 smoke で14種のネクサスが23件見失っていた）。
// field の配列は上の探索とは独立に**全部**なめる。field に新しい置き場を足して探索に足し忘れたら、ここで落ちる
let lostLookups: string[] = []

function noteLostLookup(state: GameState, instanceId: string): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const [zone, list] of Object.entries(state.players[pid].field)) {
            if (!Array.isArray(list)) continue
            const inst = (list as CardInstance[]).find((x) => x.instanceId === instanceId)
            if (inst) lostLookups.push(`${pid}の field.${zone}「${getCard(inst.cardId).name}」を instanceId で引いたが見つからなかった`)
        }
    }
}

export function takeLostLookups(): string[] {
    const found = lostLookups
    lostLookups = []
    return found
}

// 「手札を破棄して効果を受けない」の聞き漏れの検査（検査用。BS_DEBUG_CHECKS=1 のときだけ働く）。
// 対話中は対象ごとに守る側へ聞いてから適用する規則（COST_MODEL.md §10）。答えが無いまま払いに来たら、
// その経路が askPayToNegateIfNeeded を通していない。払わずに効果を受けさせ、ここへ記録して smoke を落とす
let missedPayAsks: string[] = []

export function noteMissedPayAsk(message: string): void {
    if (DEBUG_CHECKS) missedPayAsks.push(message)
}

export function takeMissedPayAsks(): string[] {
    const found = missedPayAsks
    missedPayAsks = []
    return found
}

// ブレイヴ召喚の合体先選択の聞き漏れの検査（検査用。BS_DEBUG_CHECKS=1 のときだけ働く）。
// 効果で召喚するブレイヴは合体先を選べる（BRAVE.md §12.6）。合体先の選択を出した経路・
// 合体先が固定の経路・スピリット状態固定の経路・プレイヤー自身の召喚操作は
// noteBraveHostChoice で「選択を通った」ことを残し、場に出る入口（スピリット状態は
// summonPlacement、直接合体は brave.attachBrave の summoned 検査）がそれを消費する。
// 消費する印が無いまま合体先候補があるのに召喚されたら、その経路が選択を素通りしている
// （#1430・#1476）
const braveHostChoiceNotes = new Map<string, number>()
let missedBraveHostAsks: string[] = []

export function noteBraveHostChoice(pid: PlayerId, cardId: string): void {
    if (!DEBUG_CHECKS) return
    const key = `${pid}:${cardId}`
    braveHostChoiceNotes.set(key, (braveHostChoiceNotes.get(key) ?? 0) + 1)
}

export function consumeBraveHostChoice(pid: PlayerId, cardId: string): boolean {
    if (!DEBUG_CHECKS) return true
    const key = `${pid}:${cardId}`
    const n = braveHostChoiceNotes.get(key) ?? 0
    if (n === 0) return false
    if (n === 1) braveHostChoiceNotes.delete(key)
    else braveHostChoiceNotes.set(key, n - 1)
    return true
}

export function noteMissedBraveHostAsk(message: string): void {
    if (DEBUG_CHECKS) missedBraveHostAsks.push(message)
}

export function takeMissedBraveHostAsks(): string[] {
    const found = missedBraveHostAsks
    missedBraveHostAsks = []
    return found
}

// ---- クライアントへ送る公開ビュー ----

// ビューへ渡す1個体。**効果の発揮判定にだけ効くレベル置き換え**（levelAsEffectsOnly。
// BS03ウッド・ゴレム「相手のネクサスすべてのLv2効果は発揮されない」）はここで落とす。
// 効果を発揮するかどうかを決めるのはサーバーだけなので、クライアントへ渡す必要がなく、
// 渡すと画面のレベル表示が実際より低く出る（shared/rules.ts の displayLevel と同じ考え方）
function forView(inst: CardInstance, hideOwn: boolean): CardInstance {
    // 下のカードは裏向き。【毒刃】では持ち主も中身を知らないので、どちらの視点にも枚数だけ残す
    const base = { ...inst }
    if (base.underCards) {
        base.underCount = base.underCards.length
        delete base.underCards
    }
    if (hideOwn) {
        delete base.bunshinOf
        delete base.faceDownCardId
    }
    // 消滅の原因（発生源のカードなど）はサーバーの誘発だけが読む。手札などの非公開のカードのこともあるので送らない
    if (base.waiting?.kind === "vanish" && base.waiting.coreRemoval !== undefined) {
        const { coreRemoval: _cause, ...waiting } = base.waiting
        base.waiting = waiting
    }
    if (base.waiting !== undefined && "sourceCardId" in base.waiting) {
        const waiting = { ...base.waiting }
        delete waiting.sourceCardId
        base.waiting = waiting
    }
    if (!inst.levelAsEffectsOnly) return base
    const { levelAsContinuous: _lv, levelAsEffectsOnly: _flag, ...rest } = base
    return rest
}

// 発動を宣言したバーストは公開される（BURST.md §1.4）。宣言から場を離れるまで（効果の後の「コストを支払うことで」の確認の間も）表向き。
// 宣言済みの列・選択待ちの印から求める形は、thenPay の確認の間に伏せた表示へ戻った（2026-11-17 ローカルで確認）
// 相手の効果で表向きにし続ける形（BSC30-012）もここで合わせる。セットされたバーストのままで（Q12132）、
// そのスピリットが場を離れれば裏向きに戻る（Q12131）。印は持たず毎回求める
export function burstRevealedOf(state: GameState, pid: PlayerId): boolean {
    const player = state.players[pid]
    if (player.burst === null) return false
    if (player.burstRevealedCardId === player.burst) return true
    return hasGlobalConstraint(
        state,
        "burstFaceUp",
        (effect, sourcePid) => effect.constraint.type === "burstFaceUp" && effect.constraint.side === "opponent" && sourcePid !== pid,
    )
}

function fieldView(player: PlayerState, hideOwn: boolean): PlayerView["field"] {
    return {
        spirits: player.field.spirits.map((s) => forView(s, hideOwn)),
        ultimates: player.field.ultimates.map((s) => forView(s, hideOwn)),
        nexuses: player.field.nexuses.map((s) => forView(s, hideOwn)),
        grandwalkers: player.field.grandwalkers.map((s) => forView(s, hideOwn)),
        creationStones: player.field.creationStones.map((s) => forView(s, hideOwn)),
        combinedBraves: player.field.combinedBraves.map((s) => forView(s, hideOwn)),
        magics: player.field.magics.map((s) => forView(s, hideOwn)),
    }
}

// 誰に送ってもよい欄だけ。本人にだけ返す欄は ownPlayerFields に足す（観戦者・相手への隠し忘れを防ぐ。docs/design/SPECTATE.md）
function publicPlayerView(player: PlayerState, burstRevealed: boolean, count: number): PlayerView {
    const faceUp = deckFaceUpEntries(player)
    const deckTopFaceUpCardId = faceUp[0]?.index === 0 ? faceUp[0].cardId : undefined
    return {
        id: player.id,
        name: player.name,
        life: player.life,
        reserve: player.reserve,
        trashCores: player.trashCores,
        deckSideCores: player.deckSideCores + (player.deckSideToReserveCores ?? 0),
        count,
        deckCount: player.deck.length,
        ...(deckTopFaceUpCardId !== undefined ? { deckTopFaceUpCardId } : {}),
        ...(faceUp.length > 0 ? { deckFaceUpCards: faceUp } : {}),
        hand: null,
        handCount: player.hand.length,
        trashCards: [...player.trashCards],
        excludedCards: [...player.excludedCards],
        tegamoto: [...player.tegamoto],
        tegamotoFaceDown: null,
        tegamotoFaceDownCount: player.tegamotoFaceDown.length,
        kimeraCards: [...player.kimeraCards],
        field: fieldView(player, true),
        turnVirtualInstances: player.turnVirtualInstances.map((s) => ({ ...s })),
        battleVirtualInstances: player.battleVirtualInstances.map((s) => ({ ...s })),
        gameVirtualInstances: player.gameVirtualInstances.map((s) => ({ ...s })),
        // セット済みか否かは公開情報。中身は、発動を宣言するまで持ち主にだけ返す
        burst: burstRevealed ? player.burst : null,
        burstSet: player.burstSet,
        burstRevealed,
        ...(player.onceByNameUsed ? { onceByNameUsed: player.onceByNameUsed } : {}),
        ...(player.onceByNameUsedCount ? { onceByNameUsedCount: player.onceByNameUsedCount } : {}),
        ...(player.usedOncePerGameKeywords ? { usedOncePerGameKeywords: [...player.usedOncePerGameKeywords] } : {}),
        ...(player.usedOncePerGameNames ? { usedOncePerGameNames: [...player.usedOncePerGameNames] } : {}),
        ...(player.payAssistUsedThisTurn ? { payAssistUsedThisTurn: player.payAssistUsedThisTurn } : {}),
        burstSetThisTurn: player.burstSetThisTurn,
        // ソウルコアの居場所は公開情報（盤上で区別できる形で置かれる）
        soulCore: player.soulCore,
        ...(player.borrowedSymbolsContinuous ? { borrowedSymbolsContinuous: player.borrowedSymbolsContinuous.map((u) => [...u]) } : {}),
        ...(player.tegamotoSymbolBannedIdsContinuous ? { tegamotoSymbolBannedIdsContinuous: [...player.tegamotoSymbolBannedIdsContinuous] } : {}),
    }
}

// PlayerView のうち、本人にだけ返す欄
function ownPlayerFields(player: PlayerState, opponent: PlayerState): Partial<PlayerView> {
    return {
        hand: [...player.hand],
        tegamotoFaceDown: [...player.tegamotoFaceDown],
        field: fieldView(player, false),
        burst: player.burst,
        ...(player.tempHandKeywordGrants ? { tempHandKeywordGrants: [...player.tempHandKeywordGrants] } : {}),
        // 「手札を破棄して効果を受けない」の方針（UIのトグルの現在値）
        ...(player.payToNegate !== undefined ? { payToNegate: player.payToNegate } : {}),
        ...(player.peekedOpponentBurstCardId !== undefined && opponent.burst === player.peekedOpponentBurstCardId
            ? { peekedOpponentBurstCardId: player.peekedOpponentBurstCardId }
            : {}),
        ...(player.peekedOpponentDeckTop?.deckLength === opponent.deck.length && opponent.deck[0] === player.peekedOpponentDeckTop.cardId
            ? { peekedOpponentDeckTopCardId: player.peekedOpponentDeckTop.cardId }
            : {}),
        // 「相手の手札の内容を見た」記録（BS09-039探偵ペンタン）
        ...(player.peekedOpponentCardIds !== undefined ? { peekedOpponentCardIds: player.peekedOpponentCardIds } : {}),
    }
}

function playerViewFor(state: GameState, pid: PlayerId, viewer: Viewer): PlayerView {
    const player = state.players[pid]
    const view = publicPlayerView(player, burstRevealedOf(state, pid), countOf(state, pid))
    if (viewer.kind === "player") {
        return viewer.pid === pid ? { ...view, ...ownPlayerFields(player, state.players[pid === "p1" ? "p2" : "p1"]) } : view
    }
    return viewer.shownHands.includes(pid) ? { ...view, hand: [...player.hand] } : view
}

// 発生源のカードが公開の場所（場・トラッシュ・手元・除外・公開ゾーン・表向きのバースト・使用中のマジック等）にあるか。
// 手札・伏せたバースト・デッキにある非公開カードは false を返す
function isPublicSourceCard(state: GameState, cardId: string): boolean {
    if (state.revealedCards?.cardIds.includes(cardId)) return true
    if (state.pendingBraveKeeps?.some((b) => b.brave.cardId === cardId)) return true
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        const f = p.field
        if ([...f.spirits, ...f.ultimates, ...nexusInstances(p), ...f.combinedBraves, ...f.magics, ...p.turnVirtualInstances, ...p.battleVirtualInstances, ...p.gameVirtualInstances].some((i) => i.cardId === cardId)) return true
        if (p.trashCards.includes(cardId) || p.tegamoto.includes(cardId) || p.excludedCards.includes(cardId) || p.kimeraCards.includes(cardId)) return true
        if (burstRevealedOf(state, pid) && p.burst === cardId) return true
        if (state.magicIdsUsedThisTurn?.[pid]?.includes(cardId)) return true
        if (deckFaceUpEntries(p).some((e) => e.cardId === cardId)) return true
    }
    if (state.events.some((e) => (e.type === "magic" || e.type === "burst" || e.type === "burstMagicEffect") && e.cardId === cardId)) return true
    return false
}

// 見る人（viewer）から見て、そのカードが公開情報または自分の非公開領域（手札・裏向きの手元・バースト）にあるか
function isCardVisibleTo(state: GameState, viewer: PlayerId, cardId: string): boolean {
    if (isPublicSourceCard(state, cardId)) return true
    const me = state.players[viewer]
    return me.hand.includes(cardId) || me.tegamotoFaceDown.includes(cardId) || me.burst === cardId
}

// 盤面上の公開個体ならその instanceId を返し、それ以外は null
function publicFieldInstanceId(state: GameState, instanceId: string | null | undefined): string | null {
    if (!instanceId) return null
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        if ([...f.spirits, ...f.ultimates, ...nexusInstances(state.players[pid]), ...f.combinedBraves, ...f.magics].some((i) => i.instanceId === instanceId)) return instanceId
    }
    return null
}

// 断れば公開されない非公開発生源の確認待ち（手札・伏せたバースト・影武者・マジック使用選択など）か
function isHiddenOriginChoice(pc: PendingChoice): boolean {
    return (
        pc.burstActivate !== undefined ||
        pc.burstSetSummon !== undefined ||
        pc.kagemusha !== undefined ||
        pc.coreRemoveRedirect !== undefined ||
        pc.targetProtect !== undefined ||
        (pc.zeroCounter !== undefined && pc.zeroCounter.stage !== "order") ||
        pc.magicEntryChoice !== undefined ||
        pc.provocationUse !== undefined ||
        pc.summonTakeover !== undefined ||
        (pc.handFreeSummon !== undefined && pc.handFreeSummon.zone !== "trash") ||
        (pc.sokuFreeChoice !== undefined && !pc.sokuFreeChoice.fromTegamoto) ||
        (pc.magicFreeChoice !== undefined && !pc.magicFreeChoice.fromTegamoto)
    )
}

// 選ぶ本人以外（相手・観戦者）への pendingChoice 生成（allowlist 方式）：画面が他人の選択待ちで読む欄だけを列挙して返す。
// who は案内文の主語（対戦相手には「相手」、観戦者には選んでいる人の名前）。
// 発生源（sourceCardId）は公開の場所にあるときだけ送り、action や非公開の欄は一切送らない
function maskPendingChoiceForOpponent(state: GameState, pc: PendingChoice, who: string): OpponentPendingChoice {
    const isCard = pc.kind === "card"
    const selfInstId = publicFieldInstanceId(state, pc.selfInstanceId)
    const effectInstId = publicFieldInstanceId(state, pc.effectSource?.instanceId)
    const rawSourceCardId =
        pc.sourceCardId ??
        pc.fushiSummon?.cardId ??
        pc.trashFreeSummon?.cardId ??
        pc.spiritMillFreeSummon?.cardId ??
        pc.braveKeep?.cardId ??
        (selfInstId !== null ? findInstanceAnywhere(state, selfInstId)?.cardId : undefined)
    const sourceCardId =
        !isHiddenOriginChoice(pc) && rawSourceCardId !== undefined && isPublicSourceCard(state, rawSourceCardId)
            ? rawSourceCardId
            : undefined
    const effectDefId = sourceCardId !== undefined ? choiceEffectDefId(sourceCardId, pc) : undefined
    return {
        pid: pc.pid,
        kind: pc.kind,
        prompt: `${who}が${isCard ? "カード" : "対象"}を選択中…`,
        candidates: [],
        selfInstanceId: selfInstId,
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        ...(effectDefId !== undefined ? { effectDefId } : {}),
        ...(effectInstId !== null ? { effectSource: { instanceId: effectInstId } } : {}),
    }
}

// 選択待ちを直接立てる経路もあるので、送る時点で発生源のカードを補う
function withChoiceSourceCard(state: GameState, pc: NonNullable<GameState["pendingChoice"]>): NonNullable<GameState["pendingChoice"]> {
    const self = pc.selfInstanceId ? findInstanceAnywhere(state, pc.selfInstanceId) : undefined
    const cardId = pc.sourceCardId ?? pc.fushiSummon?.cardId ?? pc.burstActivate?.cardId ?? pc.burstSetSummon?.cardId ?? pc.effectCostPay?.sourceCardId ?? pc.handFreeSummon?.cardId ?? pc.trashFreeSummon?.cardId ?? pc.spiritMillFreeSummon?.cardId ?? pc.braveKeep?.cardId ?? pc.reviveDestination?.cardId ?? EFFECT_CARD.get(pc.effectDefId ?? "") ?? self?.cardId
    const deck = pc.cardZone === "deck" ? state.players[pc.cardOwner ?? pc.pid].deck : undefined
    const oppHand =
        pc.cardZone === "hand" && pc.cardOwner !== undefined && pc.cardOwner !== pc.pid
            ? state.players[pc.cardOwner].hand
            : undefined
    const zoneCards = deck ?? oppHand
    const { effectDefId: _raw, ...rest } = pc
    const effectDefId = cardId !== undefined ? choiceEffectDefId(cardId, pc) : undefined
    return {
        ...rest,
        ...(effectDefId !== undefined ? { effectDefId } : {}),
        ...(cardId !== undefined ? { sourceCardId: cardId } : {}),
        ...(zoneCards ? { cardIds: (pc.cardIndices ?? []).map((i) => zoneCards[i]!) } : {}),
    }
}

// GameView のうち、本人にだけ返す欄（いま自分が何をできるか）。欄を足すときは、公開情報でなければここへ足す
function ownGameFields(state: GameState, pid: PlayerId): Partial<GameView> {
    // validateEndTurn の戻り値そのままを理由として渡す（#926）。自分のターン以外では呼ばない
    const endTurnBlockedReason = state.turnPlayer === pid && !state.winner ? validateEndTurn(state, pid) : null
    const sc = state.players[pid].soulCore
    const soulPayable = sc !== null && sc.zone !== "trash" && sc.zone !== "removed"
    const reqSoul: string[] = []
    for (const id of state.players[pid].hand) {
        const c = getCard(id)
        if (c.summonCondition === undefined || summonConditionMet(state, pid, c)) continue
        if (soulPayable && summonConditionIgnoreNeedsSoulCore(state, pid, c, "hand", true)) {
            reqSoul.push(id)
        }
    }
    const denials = computeHandUseDenials(state, pid)
    const trashSummonable = trashSummonableIndices(state, pid)
    const trashDeployable = trashDeployableIndices(state, pid)
    const rebirthFlash = flashRebirthOptions(state, pid)
    const costSources = [...battlers(state.players[pid]), ...state.players[pid].field.nexuses]
    return {
        ...(endTurnBlockedReason !== null ? { endTurnBlockedReason } : {}),
        ...(denials !== undefined ? { handUseDenials: denials } : {}),
        ...(reqSoul.length > 0 ? { summonConditionRequiresSoulCore: reqSoul } : {}),
        ...(trashSummonable.length > 0 ? { trashSummonable } : {}),
        ...(trashDeployable.length > 0 ? { trashDeployable } : {}),
        ...(rebirthFlash.length > 0 ? { rebirthFlash } : {}),
        costSpendable: Object.fromEntries(costSources.map((i) => [i.instanceId, costSpendableOn(state, pid, i)])),
        costRemovalAllowed: Object.fromEntries(costSources.map((i) => [i.instanceId, costRemovalAllowedOn(state, pid, i)])),
    }
}

function pendingChoiceFor(state: GameState, viewer: Viewer): PendingChoice | null {
    const pc = state.pendingChoice
    if (!pc) return null
    if (viewer.kind === "player" && viewer.pid === pc.pid) return withChoiceSourceCard(state, pc)
    const who = viewer.kind === "player" ? "相手" : state.players[pc.pid].name
    return maskPendingChoiceForOpponent(state, pc, who) as unknown as PendingChoice
}

// 「カードから選ぶ欄」。非公開のカードから出た効果は、断れば公開されないので、見ているだけの人に発生源を送らない
// （【煌空蝉】の発生源は場のスピリットなので送ってよい）
function cardPickOf(state: GameState, viewer: Viewer): { cardPick?: CardPickView } {
    const pc = state.pendingChoice
    if (!pc) return {}
    const hidden = isHiddenOriginChoice(pc) && pc.kagemusha === undefined && pc.zeroCounter?.stage !== "order"
    const cardPick = cardPickViewFor(state, viewer.kind === "player" ? viewer.pid : null, withChoiceSourceCard(state, pc), (id) => !hidden && isPublicSourceCard(state, id))
    return cardPick ? { cardPick } : {}
}

// このバトルで使ったマジック（usedMagics）はサーバーが候補を作るときだけ読む記録なので送らない
// （確認待ちの間は手札のカードがまだ公開されておらず、相手と観戦者に中身が漏れる。part190 の非公開カードの点検）
function battleView(battle: BattleState): BattleState {
    const { usedMagics: _usedMagics, ...rest } = battle
    return rest
}

export function viewFor(state: GameState, viewer: Viewer): GameView {
    const ownPid = viewer.kind === "player" ? viewer.pid : null
    return {
        gameId: state.gameId,
        matchDate: state.matchDate,
        turn: state.turn,
        turnPlayer: state.turnPlayer,
        phase: state.phase,
        ...(state.attackStepSeq !== undefined ? { attackStepSeq: state.attackStepSeq } : {}),
        priorityPlayer: state.priorityPlayer,
        isFlashTiming: state.isFlashTiming,
        battle: state.battle ? battleView(state.battle) : null,
        players: {
            p1: playerViewFor(state, "p1", viewer),
            p2: playerViewFor(state, "p2", viewer),
        },
        log: state.log.slice(-60),
        logTotal: state.log.length,
        winner: state.winner,
        you: viewer.kind === "player" ? viewer.pid : viewer.bottom,
        ...(viewer.kind === "spectator" ? { spectating: true as const } : {}),
        ...(ownPid !== null ? ownGameFields(state, ownPid) : {}),
        awakenTaxPaidFor: state.awakenTaxPaidFor,
        timedEffects: state.timedEffects.map((r) =>
            r.target.kind === "player" && r.target.pid !== ownPid && r.content.some((c) => c.type === "playerRule" && c.rule.type === "handCostDeltaForPid" && c.rule.cardIds !== undefined)
                ? {
                      ...r,
                      content: r.content.map((c) =>
                          c.type === "playerRule" && c.rule.type === "handCostDeltaForPid" && c.rule.cardIds !== undefined
                              ? { ...c, rule: { ...c.rule, cardIds: [] } }
                              : c,
                      ),
                  }
                : r,
        ),
        ...(state.levelCostOrder?.length ? { levelCostOrder: state.levelCostOrder } : {}),
        ...(state.extraMainStep ? { extraMainStep: true as const } : {}),
        ...(state.gx08ExtraMain ? { gx08ExtraMain: true as const } : {}),
        ...(state.inExtraAttackStep ? { inExtraAttackStep: true as const } : {}),
        ...(state.swappedStepsPid !== null ? { swappedStepsPid: state.swappedStepsPid } : {}),
        ...(state.secondMainStep ? { secondMainStep: true as const } : {}),
        endStepLocks: state.endStepLocks.map((l) => ({ ...l, locks: [...l.locks] })),
        attacksThisTurn: state.attacksThisTurn,
        magicUsedThisTurn: { ...state.magicUsedThisTurn },
        accelUsedThisTurn: { ...state.accelUsedThisTurn },
        ...(state.lifeLostThisTurn ? { lifeLostThisTurn: state.lifeLostThisTurn } : {}),
        ...(state.spiritVanishedThisTurn ? { spiritVanishedThisTurn: state.spiritVanishedThisTurn } : {}),
        ...(state.handSwapKeywordUsedThisTurn ? { handSwapKeywordUsedThisTurn: state.handSwapKeywordUsedThisTurn } : {}),
        ...(state.handSwapKeywordLimitThisTurn ? { handSwapKeywordLimitThisTurn: state.handSwapKeywordLimitThisTurn } : {}),
        ...(state.magicIdsUsedThisTurn ? { magicIdsUsedThisTurn: state.magicIdsUsedThisTurn } : {}),
        ...(state.summonsThisTurn ? { summonsThisTurn: state.summonsThisTurn } : {}),
        ...(state.kourinsThisTurn ? { kourinsThisTurn: state.kourinsThisTurn } : {}),
        ...(state.oncePerStepMagicFreeUsed ? { oncePerStepMagicFreeUsed: [...state.oncePerStepMagicFreeUsed] } : {}),
        ...(state.keishoExcludedCardIds ? { keishoExcludedCardIds: [...state.keishoExcludedCardIds] } : {}),
        ...(state.waitingEvent !== undefined ? { waitingEvent: state.waitingEvent } : {}),
        ...(state.resolvingSummonTriggerPid !== undefined ? { resolvingSummonTriggerPid: state.resolvingSummonTriggerPid } : {}),
        ...(state.magicSideDecision !== undefined ? { magicSideDecision: { ...state.magicSideDecision } } : {}),
        ...(state.magicEffectsUsedByName ? { magicEffectsUsedByName: state.magicEffectsUsedByName } : {}),
        coreGainCountThisTurn: { ...state.coreGainCountThisTurn },
        coreGainCountByEffect: { ...state.coreGainCountByEffect },
        grandwalkerCoreGainThisTurn: { ...state.grandwalkerCoreGainThisTurn },
        ...(state.oppSpiritRemovedByEffectThisTurn ? { oppSpiritRemovedByEffectThisTurn: state.oppSpiritRemovedByEffectThisTurn } : {}),
        ...(state.ownSpiritDestroyedByOwnEffectColors ? { ownSpiritDestroyedByOwnEffectColors: state.ownSpiritDestroyedByOwnEffectColors } : {}),
        ...(state.selfSummonCostUsedNames ? { selfSummonCostUsedNames: state.selfSummonCostUsedNames } : {}),
        pendingChoice: pendingChoiceFor(state, viewer),
        ...cardPickOf(state, viewer),
        events: [...state.events],
        // 公開ゾーンは「オープンする」効果で両者に見える情報のためマスクしない
        ...(state.revealedCards ? { revealedCards: { pid: state.revealedCards.pid, cardIds: [...state.revealedCards.cardIds] } } : {}),
    }
}
